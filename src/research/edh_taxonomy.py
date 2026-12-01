"""EDH error taxonomy and dilated-GT oracle."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import numpy as np
import torch

from evaluation.metrics import dice_score
from evaluation.volume_metrics import calculate_volume_ml
from research.detection import subtype_present
from research.io import case_id_from_name, find_nifti, load_ct, load_label
from research.morphology import binary_dilate, mean_distance_to_bone_mm
from research.protocol import load_protocol

EDH = 1
SDH = 2
OTHER = (3, 4, 5)


@dataclass
class EdhCaseReport:
    case_id: str
    gt_edh_ml: float
    pred_edh_ml: float
    edh_dice: float
    gt_present: bool
    pred_detected: bool
    miss_fraction: float
    swap_sdh_fraction: float
    swap_other_fraction: float
    tp_fraction: float
    mean_bone_distance_mm: float | None
    oracle_dice_r1: float
    oracle_dice_r2: float
    oracle_dice_r3: float
    tags: list[str]


def _binary_dice(pred: np.ndarray, target: np.ndarray) -> float:
    pred_t = torch.from_numpy(pred.astype(np.int64))
    tgt_t = torch.from_numpy(target.astype(np.int64))
    scores = dice_score(pred_t, tgt_t)
    if scores.numel() < 2:
        return float(scores[0].item()) if scores.numel() else 0.0
    return float(scores[1].item())


def _fractions(pred: np.ndarray, gt: np.ndarray) -> tuple[float, float, float, float]:
    gt_edh = gt == EDH
    n = int(gt_edh.sum())
    if n == 0:
        return 0.0, 0.0, 0.0, 0.0
    pred_on_gt = pred[gt_edh]
    tp = float((pred_on_gt == EDH).mean())
    miss = float((pred_on_gt == 0).mean())
    swap_sdh = float((pred_on_gt == SDH).mean())
    swap_other = float(np.isin(pred_on_gt, OTHER).mean())
    return tp, miss, swap_sdh, swap_other


def _relaxed_dice(pred: np.ndarray, gt: np.ndarray, radius: int) -> float:
    """Boundary-tolerant Dice: GT counts if within r of pred, and vice versa."""
    pred_bin = pred == EDH
    gt_bin = gt == EDH
    pred_d = binary_dilate(pred_bin, radius)
    gt_d = binary_dilate(gt_bin, radius)
    gt_sum = float(gt_bin.sum())
    pred_sum = float(pred_bin.sum())
    recall = float(np.logical_and(gt_bin, pred_d).sum()) / gt_sum if gt_sum else 0.0
    precision = float(np.logical_and(pred_bin, gt_d).sum()) / pred_sum if pred_sum else 0.0
    denom = precision + recall
    if denom == 0.0:
        return 0.0
    return 2.0 * precision * recall / denom


def classify_case(
    pred: np.ndarray,
    gt: np.ndarray,
    spacing: tuple[float, float, float],
    *,
    case_id: str,
    ct: np.ndarray | None,
    min_ml: float,
    skull_adjacent_mm: float,
    bone_hu_min: float,
) -> EdhCaseReport:
    gt_ml = calculate_volume_ml(gt, spacing, EDH)
    pred_ml = calculate_volume_ml(pred, spacing, EDH)
    gt_present = subtype_present(gt, spacing, EDH, min_ml)
    pred_detected = subtype_present(pred, spacing, EDH, min_ml)
    edh_dice = _binary_dice((pred == EDH).astype(np.int64), (gt == EDH).astype(np.int64))
    tp, miss, swap_sdh, swap_other = _fractions(pred, gt)
    bone_distance = None
    if ct is not None:
        bone_distance = mean_distance_to_bone_mm(
            gt == EDH, ct, spacing, hu_min=bone_hu_min
        )

    tags: list[str] = []
    if gt_present and not pred_detected and miss >= 0.5:
        tags.append("miss")
    if gt_present and pred_detected and edh_dice < 0.2:
        tags.append("shrink")
    if gt_present and swap_sdh >= 0.3:
        tags.append("swap_sdh")
    if gt_present and swap_other >= 0.3:
        tags.append("swap_other")
    if pred_detected and not gt_present:
        tags.append("false_positive")
    if bone_distance is not None and bone_distance < skull_adjacent_mm and gt_present:
        tags.append("skull_adjacent")
    if pred_detected and gt_present:
        tags.append("detected")

    return EdhCaseReport(
        case_id=case_id,
        gt_edh_ml=gt_ml,
        pred_edh_ml=pred_ml,
        edh_dice=edh_dice,
        gt_present=gt_present,
        pred_detected=pred_detected,
        miss_fraction=miss,
        swap_sdh_fraction=swap_sdh,
        swap_other_fraction=swap_other,
        tp_fraction=tp,
        mean_bone_distance_mm=bone_distance,
        oracle_dice_r1=_relaxed_dice(pred, gt, 1),
        oracle_dice_r2=_relaxed_dice(pred, gt, 2),
        oracle_dice_r3=_relaxed_dice(pred, gt, 3),
        tags=tags,
    )


def recommended_arm(reports: list[EdhCaseReport]) -> dict[str, Any]:
    """Map taxonomy majority to the single gated experiment arm."""
    counts: dict[str, int] = {}
    for report in reports:
        for tag in report.tags:
            if tag in {"detected"}:
                continue
            counts[tag] = counts.get(tag, 0) + 1
    if not counts:
        return {"arm": "stop_write_failure_paper", "reason": "no EDH tags", "counts": counts}

    dominant = max(counts, key=counts.get)
    n = max(len(reports), 1)
    majority = counts[dominant] >= max(2, int(0.4 * n))
    if not majority:
        return {
            "arm": "stop_write_failure_paper",
            "reason": "mixed tags, no majority",
            "dominant": dominant,
            "counts": counts,
        }
    if dominant in {"miss", "skull_adjacent"}:
        arm = "skull_distance_channel"
    elif dominant == "swap_sdh":
        arm = "edh_weighted_loss"
    elif dominant == "shrink":
        arm = "extra_axial_crop"
    else:
        arm = "stop_write_failure_paper"
    return {"arm": arm, "reason": f"dominant tag {dominant}", "counts": counts}


def run_taxonomy(
    *,
    pred_dir: Path,
    label_dir: Path,
    image_dir: Path | None = None,
    protocol: dict[str, Any] | None = None,
) -> dict[str, Any]:
    cfg = protocol or load_protocol()
    metrics = cfg["metrics"]
    reports: list[EdhCaseReport] = []
    skipped: list[str] = []

    pred_files = list(pred_dir.rglob("*")) if pred_dir.is_dir() else []
    case_ids = sorted(
        {
            case_id_from_name(path.name)
            for path in pred_files
            if path.is_file() and path.name.lower().endswith((".nii", ".nii.gz"))
        }
    )
    for case_id in case_ids:
        pred_path = find_nifti(pred_dir, case_id)
        gt_path = find_nifti(label_dir, case_id)
        if pred_path is None or gt_path is None:
            skipped.append(case_id)
            continue
        pred, _, _ = load_label(pred_path)
        gt, _, spacing = load_label(gt_path)
        if pred.shape != gt.shape:
            skipped.append(f"{case_id}:shape {pred.shape}!={gt.shape}")
            continue
        ct = None
        if image_dir is not None:
            ct_path = find_nifti(image_dir, case_id)
            if ct_path is not None:
                ct, _, _ = load_ct(ct_path)
        reports.append(
            classify_case(
                pred,
                gt,
                spacing,
                case_id=case_id,
                ct=ct,
                min_ml=float(metrics["detection_min_ml"]),
                skull_adjacent_mm=float(metrics["skull_adjacent_mm"]),
                bone_hu_min=float(metrics["bone_hu_min"]),
            )
        )

    rows = [asdict(item) for item in reports]
    return {
        "n_scored": len(reports),
        "n_skipped": len(skipped),
        "skipped": skipped,
        "cases": rows,
        "gate": recommended_arm(reports),
    }
