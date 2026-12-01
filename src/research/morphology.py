"""Small morphology helpers. Prefer SciPy when present; otherwise NumPy."""

from __future__ import annotations

import numpy as np

try:
    from scipy.ndimage import binary_dilation as _scipy_dilate
    from scipy.ndimage import distance_transform_edt as _scipy_edt

    _HAS_SCIPY = True
except ImportError:  # pragma: no cover - optional
    _HAS_SCIPY = False
    _scipy_dilate = None
    _scipy_edt = None


def binary_dilate(mask: np.ndarray, radius: int) -> np.ndarray:
    """Dilate a 3D boolean mask by ``radius`` 6-connected steps."""
    if radius <= 0:
        return mask.astype(bool, copy=True)
    binary = mask.astype(bool, copy=False)
    if _HAS_SCIPY:
        structure = np.ones((3, 3, 3), dtype=bool)
        return _scipy_dilate(binary, structure=structure, iterations=int(radius))

    out = binary
    for _ in range(int(radius)):
        padded = np.pad(out, 1, mode="constant", constant_values=False)
        out = (
            padded[1:-1, 1:-1, 1:-1]
            | padded[:-2, 1:-1, 1:-1]
            | padded[2:, 1:-1, 1:-1]
            | padded[1:-1, :-2, 1:-1]
            | padded[1:-1, 2:, 1:-1]
            | padded[1:-1, 1:-1, :-2]
            | padded[1:-1, 1:-1, 2:]
        )
    return out


def distance_transform_edt(mask: np.ndarray, sampling: tuple[float, float, float] | None = None):
    """Euclidean distance from False voxels into True voxels.

    Returns ``None`` if SciPy is not installed.
    """
    if not _HAS_SCIPY:
        return None
    return _scipy_edt(mask, sampling=sampling)


def bone_mask(ct: np.ndarray, hu_min: float) -> np.ndarray:
    return np.asarray(ct) >= float(hu_min)


def mean_distance_to_bone_mm(
    region: np.ndarray,
    ct: np.ndarray,
    spacing: tuple[float, float, float],
    hu_min: float,
) -> float | None:
    """Mean distance (mm) from region voxels to the nearest bone voxel."""
    selected = np.asarray(region, dtype=bool)
    if not np.any(selected):
        return None
    bone = bone_mask(ct, hu_min)
    if not np.any(bone):
        return None
    distances = distance_transform_edt(~bone, sampling=spacing)
    if distances is None:
        return None
    return float(distances[selected].mean())
