"""Class-asymmetric teacher proxy for demo data.

This is not Dataset502. It exists so SSL-QC can run before teacher masks
are on disk. The proxy copies the failure the paper claims: EDH extra-axial
confusion, thin SAH drop.
"""

from __future__ import annotations

from pathlib import Path

import nibabel as nib
import numpy as np

from research.cohort import DemoCase
from research.io import load_label

EDH = 1
SDH = 2
SAH = 3


def make_proxy_teacher(expert: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    teacher = np.array(expert, copy=True, order="C")
    flat = teacher.reshape(-1)

    edh = np.flatnonzero(flat == EDH)
    if edh.size:
        n_swap = max(1, int(round(0.60 * edh.size)))
        flat[rng.choice(edh, size=n_swap, replace=False)] = SDH

    sah = np.flatnonzero(flat == SAH)
    if sah.size:
        n_drop = max(1, int(round(0.25 * sah.size)))
        flat[rng.choice(sah, size=n_drop, replace=False)] = 0

    return teacher


def write_proxy_teachers(cases: list[DemoCase], output_dir: Path, seed: int = 42) -> Path:
    """Write one noisy teacher mask per demo case. Returns the folder."""
    output_dir.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(seed)
    for case in cases:
        expert, affine, _spacing = load_label(case.gt_path)
        teacher = make_proxy_teacher(expert, rng)
        nib.save(
            nib.Nifti1Image(teacher.astype(np.int16), affine),
            str(output_dir / f"{case.case_id}.nii.gz"),
        )
    return output_dir
