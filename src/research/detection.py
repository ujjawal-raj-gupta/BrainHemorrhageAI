"""Subtype presence detection at a milliliter floor."""

from __future__ import annotations

from typing import Sequence

import numpy as np

from evaluation.volume_metrics import calculate_volume_ml


def subtype_present(
    mask: np.ndarray,
    spacing: Sequence[float],
    label: int,
    min_ml: float,
) -> bool:
    return calculate_volume_ml(mask, spacing, label) >= float(min_ml)


def detection_counts(
    pred_present: Sequence[bool],
    gt_present: Sequence[bool],
) -> dict[str, float | int]:
    pred = np.asarray(list(pred_present), dtype=bool)
    gt = np.asarray(list(gt_present), dtype=bool)
    if pred.shape != gt.shape:
        raise ValueError("pred_present and gt_present must be the same length.")
    tp = int(np.logical_and(pred, gt).sum())
    fp = int(np.logical_and(pred, np.logical_not(gt)).sum())
    fn = int(np.logical_and(np.logical_not(pred), gt).sum())
    tn = int(np.logical_and(np.logical_not(pred), np.logical_not(gt)).sum())
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "precision": precision,
        "recall": recall,
        "n_gt_positive": int(gt.sum()),
        "n_pred_positive": int(pred.sum()),
    }
