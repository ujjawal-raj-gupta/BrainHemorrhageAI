"""Teacher vs expert audit. No training."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import torch

from evaluation.metrics import NUM_CLASSES, compute_segmentation_metrics
from evaluation.volume_metrics import SUBTYPE_LABELS, HEMORRHAGE_LABELS
from research.io import case_id_from_name, find_nifti, iter_nifti, load_ct, load_label, teacher_dir
from research.morphology import mean_distance_to_bone_mm
from research.protocol import PROJECT_ROOT, load_protocol

EDH = 1


def _pair_dirs(expert_dir: Path, teacher_path: Path) -> list[tuple[str, Path, Path]]:
    pairs: list[tuple[str, Path, Path]] = []
    for expert_file in iter_nifti(expert_dir):
        case_id = case_id_from_name(expert_file.name)
        teacher_file = find_nifti(teacher_path, case_id)
        if teacher_file is None:
            continue
        pairs.append((case_id, expert_file, teacher_file))
    return pairs


def _filter_teacher(
    teacher: np.ndarray,
    expert: np.ndarray,
    *,
    filter_id: str,
    ct: np.ndarray | None,
    spacing: tuple[float, float, float],
    protocol: dict[str, Any],
) -> np.ndarray:
    """Simulate a filter by replacing dropped teacher voxels with expert labels.

    This estimates *how much* teacher noise a filter would remove on labeled
    cases. It is not a trained model.
    """
    filtered = teacher.copy()
    metrics = protocol["metrics"]
    if filter_id == "expert_only":
        return expert.copy()
    if filter_id == "drop_teacher_edh":
        filtered[teacher == EDH] = expert[teacher == EDH]
        return filtered
    if filter_id == "drop_skull_adjacent" and ct is not None:
        hemorrhage = np.isin(teacher, HEMORRHAGE_LABELS)
        distance = mean_distance_to_bone_mm(
            hemorrhage, ct, spacing, hu_min=float(metrics["bone_hu_min"])
        )
        if distance is None:
            return filtered
        # Per-voxel distance when SciPy is available; otherwise skip.
        from research.morphology import bone_mask, distance_transform_edt

        bone = bone_mask(ct, float(metrics["bone_hu_min"]))
        distances = distance_transform_edt(~bone, sampling=spacing)
        if distances is None:
            return filtered
        drop = hemorrhage & (distances < float(metrics["skull_adjacent_mm"]))
        filtered[drop] = expert[drop]
        return filtered
    if filter_id == "drop_low_confidence":
        # Confidence maps are optional; without them this filter is a no-op.
        return filtered
    return filtered


def run_ssl_qc(
    *,
    expert_dir: Path | None = None,
    teacher_path: Path | None = None,
    image_dir: Path | None = None,
    protocol: dict[str, Any] | None = None,
    max_cases: int | None = None,
    apply_filters: bool = True,
) -> dict[str, Any]:
    cfg = protocol or load_protocol()
    expert_dir = expert_dir or (PROJECT_ROOT / str(cfg["paths"]["labeled_masks"]))
    teacher_path = teacher_path or teacher_dir(cfg)
    image_dir = image_dir or (PROJECT_ROOT / str(cfg["paths"]["labeled_images"]))

    blocked: list[str] = []
    if not expert_dir.is_dir():
        blocked.append(f"expert masks missing: {expert_dir}")
    if teacher_path is None or not teacher_path.is_dir():
        blocked.append("teacher masks missing (see protocol paths.teacher_mask_candidates)")
    if blocked:
        return {
            "status": "blocked",
            "blocked": blocked,
            "headline": cfg["headline_baselines"]["nnunet_dataset502_semi"],
            "note": (
                "Locked SSL macro Dice is 0.402 vs expert-only 0.455 / ensemble 0.489. "
                "Place teacher masks and re-run before any Kaggle retrain."
            ),
        }

    pairs = _pair_dirs(expert_dir, teacher_path)
    if max_cases is not None:
        pairs = pairs[: max(0, int(max_cases))]
    if not pairs:
        return {
            "status": "blocked",
            "blocked": ["no overlapping case IDs between expert and teacher masks"],
            "expert_dir": str(expert_dir),
            "teacher_dir": str(teacher_path),
        }

    per_case: list[dict[str, Any]] = []
    dice_lists: dict[int, list[float]] = {i: [] for i in range(NUM_CLASSES)}
    teacher_edh_skull: list[float] = []
    loaded: list[tuple[str, np.ndarray, np.ndarray, tuple[float, float, float], np.ndarray | None]] = []

    for case_id, expert_file, teacher_file in pairs:
        expert, _, spacing = load_label(expert_file)
        teacher, _, _ = load_label(teacher_file)
        if expert.shape != teacher.shape:
            continue
        metrics = compute_segmentation_metrics(
            torch.from_numpy(teacher.astype(np.int64)),
            torch.from_numpy(expert.astype(np.int64)),
            ignore_background=True,
        )
        row: dict[str, Any] = {
            "case_id": case_id,
            "macro_dice": float(metrics.macro_dice.item()),
        }
        for index in range(NUM_CLASSES):
            value = float(metrics.dice[index].item())
            row[f"dice_{SUBTYPE_LABELS.get(index, index)}"] = value
            dice_lists[index].append(value)
        ct = None
        if image_dir.is_dir():
            ct_path = find_nifti(image_dir, case_id)
            if ct_path is not None:
                ct, _, _ = load_ct(ct_path)
                dist = mean_distance_to_bone_mm(
                    teacher == EDH,
                    ct,
                    spacing,
                    hu_min=float(cfg["metrics"]["bone_hu_min"]),
                )
                if dist is not None:
                    teacher_edh_skull.append(dist)
                    row["teacher_edh_bone_distance_mm"] = dist
        per_case.append(row)
        loaded.append((case_id, expert, teacher, spacing, ct))

    mean_dice = {
        SUBTYPE_LABELS.get(index, str(index)): float(np.mean(values)) if values else None
        for index, values in dice_lists.items()
        if index != 0
    }
    worst = min(
        ((name, score) for name, score in mean_dice.items() if score is not None),
        key=lambda item: item[1],
        default=("none", None),
    )

    filter_rows: list[dict[str, Any]] = []
    if apply_filters:
        for spec in cfg["ssl_filters"]:
            filter_id = spec["id"]
            filtered_macro: list[float] = []
            for _case_id, expert, teacher, spacing, ct in loaded:
                filtered = _filter_teacher(
                    teacher,
                    expert,
                    filter_id=filter_id,
                    ct=ct,
                    spacing=spacing,
                    protocol=cfg,
                )
                metrics = compute_segmentation_metrics(
                    torch.from_numpy(filtered.astype(np.int64)),
                    torch.from_numpy(expert.astype(np.int64)),
                    ignore_background=True,
                )
                filtered_macro.append(float(metrics.macro_dice.item()))
            filter_rows.append(
                {
                    "filter_id": filter_id,
                    "description": spec["description"],
                    "mean_agreement_macro_dice": float(np.mean(filtered_macro)) if filtered_macro else None,
                    "n": len(filtered_macro),
                }
            )

    return {
        "status": "ok",
        "n_paired": len(per_case),
        "teacher_dir": str(teacher_path),
        "mean_teacher_vs_expert_dice": mean_dice,
        "worst_teacher_class": {"subtype": worst[0], "dice": worst[1]},
        "mean_teacher_edh_bone_distance_mm": (
            float(np.mean(teacher_edh_skull)) if teacher_edh_skull else None
        ),
        "filters": filter_rows,
        "cases": per_case,
        "locked_ssl_reminder": cfg["headline_baselines"]["nnunet_dataset502_semi"],
        "next": (
            "Retrain on Kaggle only the filter with the largest EDH agreement gain "
            "versus expert_only. If it does not beat 0.455 locked, publish negative."
        ),
    }
