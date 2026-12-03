"""Shared helpers for the Seg-CQ500 external binary evaluation.

Not for clinical use. Seg-CQ500 is a secondary generalization check; the
locked BHSD result in ``config/research/protocol.yaml`` stays the main result.
Seg-CQ500 labels are binary ICH, so scoring collapses model predictions
(labels 1-5) to one class. Binary labels are never expanded to five classes.
"""

from __future__ import annotations

import hashlib
import subprocess
from pathlib import Path
from typing import Sequence

import numpy as np
import torch
from scipy import ndimage

from evaluation.metrics import binary_confusion
from evaluation.volume_metrics import HEMORRHAGE_LABELS, SUBTYPE_LABELS

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SEG_CQ500_ROOT = PROJECT_ROOT / "data" / "raw" / "seg_cq500" / "Seg-CQ500"
SEG_CQ500_VOLUMES = SEG_CQ500_ROOT / "data" / "volumes"
SEG_CQ500_INFO = SEG_CQ500_VOLUMES / "info.csv"
SEG_CQ500_META = PROJECT_ROOT / "data" / "external" / "Seg-CQ500"
SEG_CQ500_MANIFEST = SEG_CQ500_META / "manifests" / "files.csv"
SEG_CQ500_REPORTS = PROJECT_ROOT / "reports" / "external_dataset" / "seg_cq500"
BHSD_IMAGES = PROJECT_ROOT / "data" / "raw" / "label_192" / "images"
BHSD_MASKS = PROJECT_ROOT / "data" / "raw" / "label_192" / "ground truths"

CASE_FILES: tuple[str, ...] = ("CT.nii", "ICH_mask.nii.gz", "brain.nii.gz")
POSTPROCESSING = "none (nnU-Net largest-component postprocessing off; MONAI has none)"


def list_cases(volumes_dir: Path = SEG_CQ500_VOLUMES) -> list[str]:
    """Return Seg-CQ500 case ids that have a ``CT.nii`` (``.DS_Store`` is never globbed)."""
    return sorted(path.parent.name for path in volumes_dir.glob("*/CT.nii"))


def sha256_file(path: Path, chunk: int = 1 << 20) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        while block := handle.read(chunk):
            digest.update(block)
    return digest.hexdigest()


def git_sha(root: Path = PROJECT_ROOT) -> str:
    """Return ``HEAD`` with a ``-dirty`` suffix when tracked files differ."""
    try:
        sha = subprocess.run(
            ["git", "rev-parse", "HEAD"], cwd=root, capture_output=True, text=True, check=True
        ).stdout.strip()
        dirty = subprocess.run(
            ["git", "status", "--porcelain", "--untracked-files=no"],
            cwd=root,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return "unknown"
    return f"{sha}-dirty" if dirty else sha


def collapse_to_binary(labels: np.ndarray) -> np.ndarray:
    """Collapse a five-class argmax map to binary ICH: P in {1,2,3,4,5} -> 1, else 0."""
    return np.isin(np.asarray(labels), HEMORRHAGE_LABELS).astype(np.uint8)


def resample_nearest(
    source: np.ndarray,
    source_affine: np.ndarray,
    target_shape: Sequence[int],
    target_affine: np.ndarray,
) -> np.ndarray:
    """Nearest-neighbour resample of a label map onto a target voxel grid.

    Only predictions are resampled; ground truth stays on its own grid.
    Target voxels that fall outside the source grid become 0.
    """
    source = np.asarray(source)
    target_shape = tuple(int(v) for v in target_shape)
    source_affine = np.asarray(source_affine, dtype=np.float64)
    target_affine = np.asarray(target_affine, dtype=np.float64)
    if source.shape == target_shape and np.allclose(source_affine, target_affine, atol=1e-4):
        return source.copy()
    mapping = np.linalg.inv(source_affine) @ target_affine
    return ndimage.affine_transform(
        source,
        mapping[:3, :3],
        offset=mapping[:3, 3],
        output_shape=target_shape,
        order=0,
        mode="grid-constant",
        cval=0,
        prefilter=False,
    )


def grid_corner_displacement_vox(
    shape: Sequence[int],
    affine: np.ndarray,
    reference_affine: np.ndarray,
) -> float:
    """Max distance (reference voxels) between a grid's corners and the same indices on the reference grid."""
    extent = [int(v) - 1 for v in shape[:3]]
    corners = np.array(
        [[i, j, k, 1.0] for i in (0, extent[0]) for j in (0, extent[1]) for k in (0, extent[2])]
    ).T
    mapped = np.linalg.inv(np.asarray(reference_affine, dtype=np.float64)) @ (
        np.asarray(affine, dtype=np.float64) @ corners
    )
    return float(np.max(np.linalg.norm(mapped[:3] - corners[:3], axis=0)))


def binary_case_metrics(prediction: np.ndarray, target: np.ndarray) -> dict[str, float | bool]:
    """Per-case binary metrics with the external empty-case rules.

    ``evaluation.metrics.dice_score`` keeps smooth only in the denominator,
    so an empty prediction against an empty target scores 0. Here that pair
    is marked ``excluded`` with NaN metrics and dropped from means. An empty
    prediction against a positive target stays Dice 0.
    """
    confusion = binary_confusion(
        torch.from_numpy(np.asarray(prediction, dtype=bool)),
        torch.from_numpy(np.asarray(target, dtype=bool)),
    )
    tp, fp, fn = (float(confusion.tp), float(confusion.fp), float(confusion.fn))
    pred_empty = tp + fp == 0
    target_empty = tp + fn == 0
    excluded = pred_empty and target_empty
    nan = float("nan")
    return {
        "tp_vox": tp,
        "fp_vox": fp,
        "fn_vox": fn,
        "pred_empty": pred_empty,
        "gt_empty": target_empty,
        "excluded_empty_empty": excluded,
        "dice": nan if excluded else 2 * tp / (2 * tp + fp + fn),
        "iou": nan if excluded else tp / (tp + fp + fn),
        "sensitivity": nan if target_empty else tp / (tp + fn),
        "precision": nan if pred_empty else tp / (tp + fp),
    }


def component_count(mask: np.ndarray) -> int:
    """Count 26-connected components in a binary mask."""
    _, count = ndimage.label(np.asarray(mask, dtype=bool), structure=np.ones((3, 3, 3), dtype=bool))
    return int(count)


def dilate_mm_multi(
    mask: np.ndarray,
    spacing: Sequence[float],
    radii_mm: Sequence[float],
) -> dict[float, np.ndarray]:
    """Dilate a binary mask by each radius (mm) with one anisotropic distance transform.

    Work is limited to the mask bounding box padded by the largest radius,
    since no voxel further out can be within that distance.
    """
    mask = np.asarray(mask, dtype=bool)
    radii = [float(r) for r in radii_mm]
    if not mask.any() or not radii or max(radii) <= 0:
        return {r: mask.copy() for r in radii}
    spacing_arr = np.asarray(spacing, dtype=np.float64)
    pad = np.ceil(max(radii) / spacing_arr).astype(int) + 1
    coords = np.argwhere(mask)
    lo = np.maximum(coords.min(axis=0) - pad, 0)
    hi = np.minimum(coords.max(axis=0) + pad + 1, mask.shape)
    crop = tuple(slice(int(a), int(b)) for a, b in zip(lo, hi))
    distance = ndimage.distance_transform_edt(~mask[crop], sampling=spacing_arr)
    out: dict[float, np.ndarray] = {}
    for radius in radii:
        dilated = np.zeros_like(mask)
        dilated[crop] = distance <= radius
        out[radius] = dilated
    return out


def dilate_mm(mask: np.ndarray, spacing: Sequence[float], radius_mm: float) -> np.ndarray:
    """Dilate a binary mask by ``radius_mm`` using an anisotropic distance transform."""
    return dilate_mm_multi(mask, spacing, [radius_mm])[float(radius_mm)]


def subtype_voxel_counts(labels: np.ndarray, region: np.ndarray | None = None) -> dict[str, int]:
    """Voxel count per predicted subtype, optionally restricted to ``region``."""
    labels = np.asarray(labels)
    if region is not None:
        labels = labels[np.asarray(region, dtype=bool)]
    counts = np.bincount(labels.ravel().astype(np.int64), minlength=6)
    return {SUBTYPE_LABELS[label]: int(counts[label]) for label in HEMORRHAGE_LABELS}


def foreground_probability_histograms(
    p_foreground: np.ndarray,
    target: np.ndarray,
    bins: int = 100,
) -> tuple[np.ndarray, np.ndarray]:
    """Histogram ``1 - P(background)`` for GT-positive and GT-negative voxels on [0, 1]."""
    p = np.clip(np.asarray(p_foreground, dtype=np.float32), 0.0, 1.0)
    target = np.asarray(target, dtype=bool)
    edges = np.linspace(0.0, 1.0, bins + 1)
    positive, _ = np.histogram(p[target], bins=edges)
    negative, _ = np.histogram(p[~target], bins=edges)
    return positive.astype(np.int64), negative.astype(np.int64)


def align_probabilities_by_argmax(probabilities: np.ndarray, labels: np.ndarray) -> np.ndarray:
    """Pick the spatial axis order whose argmax best agrees with ``labels``.

    Shape alone is ambiguous for 512 x 512 slices, so every permutation with
    a matching shape is checked against the exported label map.
    """
    probabilities = np.asarray(probabilities)
    if probabilities.ndim != 4:
        raise ValueError(f"probabilities must be 4D (C, ...), got {probabilities.shape}")
    labels = np.asarray(labels)
    best: tuple[float, np.ndarray] | None = None
    for order in ((1, 2, 3), (3, 2, 1), (2, 3, 1), (1, 3, 2), (2, 1, 3), (3, 1, 2)):
        candidate = np.transpose(probabilities, (0, *order))
        if candidate.shape[1:] != labels.shape:
            continue
        step = max(1, labels.size // 2_000_000)
        flat_labels = labels.reshape(-1)[::step]
        flat_argmax = candidate.reshape(candidate.shape[0], -1)[:, ::step].argmax(axis=0)
        agreement = float(np.mean(flat_argmax == flat_labels))
        if best is None or agreement > best[0]:
            best = (agreement, candidate)
    if best is None:
        raise ValueError(f"cannot align {probabilities.shape} to labels {labels.shape}")
    if best[0] < 0.99:
        raise ValueError(f"best probability alignment agrees with labels on only {best[0]:.4f}")
    return best[1]
