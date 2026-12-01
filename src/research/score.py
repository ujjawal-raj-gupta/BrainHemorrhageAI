"""Per-case overlap, volume, and detection scores."""

from __future__ import annotations

from typing import Any

import numpy as np
import torch

from evaluation.metrics import HEMORRHAGE_CLASSES, NUM_CLASSES, compute_segmentation_metrics
from evaluation.volume_metrics import (
    SUBTYPE_LABELS,
    absolute_volume_error_ml,
    per_subtype_volume_error,
    total_hemorrhage_volume_ml,
)
from research.detection import subtype_present
from research.protocol import load_protocol


def score_case(
    pred: np.ndarray,
    gt: np.ndarray,
    spacing: tuple[float, float, float],
    *,
    case_id: str,
    protocol: dict[str, Any] | None = None,
) -> dict[str, Any]:
    cfg = protocol or load_protocol()
    min_ml = float(cfg["metrics"]["detection_min_ml"])
    metrics = compute_segmentation_metrics(
        torch.from_numpy(pred.astype(np.int64)),
        torch.from_numpy(gt.astype(np.int64)),
        ignore_background=True,
    )
    volume_errors = per_subtype_volume_error(pred, gt, spacing)
    pred_total = total_hemorrhage_volume_ml(pred, spacing)
    gt_total = total_hemorrhage_volume_ml(gt, spacing)
    row: dict[str, Any] = {
        "case_id": case_id,
        "macro_dice": float(metrics.macro_dice.item()),
        "micro_dice": float(metrics.micro_dice.item()),
        "total_volume_error_ml": absolute_volume_error_ml(pred_total, gt_total),
        "pred_total_ml": pred_total,
        "gt_total_ml": gt_total,
    }
    for index in range(NUM_CLASSES):
        name = SUBTYPE_LABELS.get(index, f"class_{index}")
        row[f"dice_{name}"] = float(metrics.dice[index].item())
        row[f"iou_{name}"] = float(metrics.iou[index].item())
    for index in HEMORRHAGE_CLASSES:
        name = SUBTYPE_LABELS[index]
        row[f"gt_present_{name}"] = subtype_present(gt, spacing, index, min_ml)
        row[f"pred_present_{name}"] = subtype_present(pred, spacing, index, min_ml)
        err = volume_errors[index]
        row[f"vol_abs_error_{name}_ml"] = err["abs_error_ml"]
    return row
