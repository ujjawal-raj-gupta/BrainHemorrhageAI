"""NIfTI and case-id helpers for the research protocol."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Iterator

import nibabel as nib
import numpy as np

from research.protocol import PROJECT_ROOT, load_protocol

NIFTI_SUFFIXES = (".nii.gz", ".nii")
_PADDED_ID = re.compile(r"_0+(\d+)$")


def case_id_from_name(name: str) -> str:
    stem = Path(name).name
    for suffix in NIFTI_SUFFIXES:
        if stem.endswith(suffix):
            stem = stem[: -len(suffix)]
            break
    if stem.endswith("_0000"):
        stem = stem[: -len("_0000")]
    if stem.endswith("_pred"):
        stem = stem[: -len("_pred")]
    return stem


def normalize_case_id(case_id: str) -> str:
    """Map ``EDH_02`` → ``EDH_2`` so demo files and API uploads match."""
    return _PADDED_ID.sub(r"_\1", case_id)


def find_nifti(directory: Path, case_id: str) -> Path | None:
    if not directory.is_dir():
        return None
    for suffix in NIFTI_SUFFIXES:
        for candidate in (
            directory / f"{case_id}{suffix}",
            directory / f"{case_id}_pred{suffix}",
            directory / f"{case_id}_0000{suffix}",
        ):
            if candidate.is_file():
                return candidate
    wanted = {case_id, normalize_case_id(case_id)}
    matches = [
        path
        for path in directory.rglob("*")
        if path.is_file()
        and _is_nifti(path)
        and (
            case_id_from_name(path.name) in wanted
            or normalize_case_id(case_id_from_name(path.name)) in wanted
        )
    ]
    return matches[0] if matches else None


def _is_nifti(path: Path) -> bool:
    name = path.name.lower()
    return name.endswith(".nii.gz") or name.endswith(".nii")


def iter_nifti(directory: Path) -> Iterator[Path]:
    if not directory.is_dir():
        return
    seen: set[str] = set()
    for path in sorted(directory.rglob("*")):
        if not path.is_file() or not _is_nifti(path):
            continue
        case_id = case_id_from_name(path.name)
        if case_id in seen:
            continue
        seen.add(case_id)
        yield path


def load_label(path: Path) -> tuple[np.ndarray, np.ndarray, tuple[float, float, float]]:
    nii = nib.load(str(path))
    data = np.asarray(nii.get_fdata(), dtype=np.int16)
    spacing = tuple(float(v) for v in nii.header.get_zooms()[:3])
    return data, np.asarray(nii.affine), spacing


def load_ct(path: Path) -> tuple[np.ndarray, np.ndarray, tuple[float, float, float]]:
    nii = nib.load(str(path))
    data = np.asarray(nii.get_fdata(), dtype=np.float32)
    spacing = tuple(float(v) for v in nii.header.get_zooms()[:3])
    return data, np.asarray(nii.affine), spacing


def first_existing(candidates: list[str] | list[Path]) -> Path | None:
    for raw in candidates:
        path = Path(raw)
        if not path.is_absolute():
            path = PROJECT_ROOT / path
        if path.exists():
            return path
    return None


def labeled_dirs(protocol: dict | None = None) -> tuple[Path, Path]:
    cfg = protocol or load_protocol()
    images = PROJECT_ROOT / str(cfg["paths"]["labeled_images"])
    masks = PROJECT_ROOT / str(cfg["paths"]["labeled_masks"])
    return images, masks


def teacher_dir(protocol: dict | None = None) -> Path | None:
    cfg = protocol or load_protocol()
    return first_existing(list(cfg["paths"]["teacher_mask_candidates"]))


def demo_dirs(protocol: dict | None = None) -> tuple[Path, Path]:
    cfg = protocol or load_protocol()
    return (
        PROJECT_ROOT / str(cfg["paths"]["demo_images"]),
        PROJECT_ROOT / str(cfg["paths"]["demo_labels"]),
    )
