"""Read-only geometry inspection of Seg-CQ500.

Not for clinical use. Reads NIfTIs only; never resamples or writes them.
Outputs:
  reports/external_dataset/seg_cq500/seg_cq500_geometry_report.csv
  reports/external_dataset/seg_cq500/overlays/<case>.png  (largest ICH slice)
"""

from __future__ import annotations

import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import nibabel as nib  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from evaluation.volume_metrics import calculate_volume_ml  # noqa: E402
from research.external_eval import (  # noqa: E402
    SEG_CQ500_REPORTS,
    SEG_CQ500_VOLUMES,
    grid_corner_displacement_vox,
    list_cases,
    resample_nearest,
)

OUT_CSV = SEG_CQ500_REPORTS / "seg_cq500_geometry_report.csv"
OVERLAY_DIR = SEG_CQ500_REPORTS / "overlays"


def _fmt_matrix(matrix: np.ndarray) -> str:
    return ";".join(f"{v:.4f}" for v in np.asarray(matrix)[:3].ravel())


def _header_fields(prefix: str, image: nib.Nifti1Image) -> dict:
    header = image.header
    qform, qcode = image.get_qform(coded=True)
    sform, scode = image.get_sform(coded=True)
    units = header.get_xyzt_units()
    return {
        f"{prefix}_shape": "x".join(str(v) for v in image.shape[:3]),
        f"{prefix}_spacing_mm": ";".join(f"{v:.5f}" for v in header.get_zooms()[:3]),
        f"{prefix}_origin_mm": ";".join(f"{v:.3f}" for v in image.affine[:3, 3]),
        f"{prefix}_units": units[0],
        f"{prefix}_orientation": "".join(nib.aff2axcodes(image.affine)),
        f"{prefix}_qform_code": int(qcode) if qcode is not None else 0,
        f"{prefix}_sform_code": int(scode) if scode is not None else 0,
        f"{prefix}_qform": _fmt_matrix(qform) if qform is not None else "",
        f"{prefix}_sform": _fmt_matrix(sform) if sform is not None else "",
        f"{prefix}_scl_slope": float(header["scl_slope"]),
        f"{prefix}_scl_inter": float(header["scl_inter"]),
        f"{prefix}_dtype": str(header.get_data_dtype()),
    }


def _value_set(data: np.ndarray) -> tuple[str, str]:
    values, counts = np.unique(data, return_counts=True)
    return (
        ";".join(str(int(v)) for v in values),
        ";".join(f"{int(v)}:{int(c)}" for v, c in zip(values, counts)),
    )


def _overlay(case_id: str, ct: np.ndarray, ich: np.ndarray, brain: np.ndarray, out: Path) -> int:
    per_slice = ich.reshape(-1, ich.shape[2]).sum(axis=0)
    z = int(np.argmax(per_slice))
    window = np.clip((ct[:, :, z] + 40.0) / 160.0, 0.0, 1.0)
    fig, ax = plt.subplots(figsize=(5, 5), dpi=110)
    ax.imshow(np.rot90(window), cmap="gray", interpolation="nearest")
    if brain[:, :, z].any():
        ax.contour(np.rot90(brain[:, :, z]), levels=[0.5], colors=["#5DA9E9"], linewidths=0.8)
    if ich[:, :, z].any():
        ax.contour(np.rot90(ich[:, :, z]), levels=[0.5], colors=["#E4572E"], linewidths=1.0)
    ax.set_title(f"{case_id}  z={z}  (ICH red, brain mask blue)", fontsize=8)
    ax.axis("off")
    fig.tight_layout()
    fig.savefig(out)
    plt.close(fig)
    return z


def inspect_case(case_id: str) -> dict:
    folder = SEG_CQ500_VOLUMES / case_id
    ct_img = nib.load(str(folder / "CT.nii"))
    ich_img = nib.load(str(folder / "ICH_mask.nii.gz"))
    brain_img = nib.load(str(folder / "brain.nii.gz"))
    ct = np.asarray(ct_img.get_fdata(dtype=np.float32))
    ich_raw = np.asarray(ich_img.dataobj)
    brain_raw = np.asarray(brain_img.dataobj)
    ich = ich_raw > 0
    brain = brain_raw > 0

    row: dict = {"case_id": case_id}
    row.update(_header_fields("ct", ct_img))
    row.update(_header_fields("ich", ich_img))
    row.update(_header_fields("brain", brain_img))

    ct_spacing = np.asarray(ct_img.header.get_zooms()[:3], dtype=np.float64)
    for prefix, image in (("ich", ich_img), ("brain", brain_img)):
        spacing = np.asarray(image.header.get_zooms()[:3], dtype=np.float64)
        row[f"{prefix}_shape_matches_ct"] = tuple(image.shape[:3]) == tuple(ct_img.shape[:3])
        row[f"{prefix}_spacing_diff_mm"] = float(np.max(np.abs(spacing - ct_spacing)))
        row[f"{prefix}_origin_diff_mm"] = float(np.linalg.norm(image.affine[:3, 3] - ct_img.affine[:3, 3]))
        row[f"{prefix}_corner_shift_ct_vox"] = grid_corner_displacement_vox(
            image.shape, image.affine, ct_img.affine
        )

    row["ich_values"], row["ich_value_counts"] = _value_set(ich_raw)
    row["brain_values"], row["brain_value_counts"] = _value_set(brain_raw)
    row["ct_min"] = float(ct.min())
    row["ct_max"] = float(ct.max())
    row["ct_mean"] = float(ct.mean())
    row["ich_positive_vox"] = int(ich.sum())
    row["brain_positive_vox"] = int(brain.sum())

    ich_spacing = ich_img.header.get_zooms()[:3]
    brain_spacing = brain_img.header.get_zooms()[:3]
    row["ich_volume_ml"] = calculate_volume_ml(ich.astype(np.uint8), ich_spacing, label=1)
    row["brain_volume_ml"] = calculate_volume_ml(brain.astype(np.uint8), brain_spacing, label=1)

    # Voxel-index correspondence with the CT. Where the ICH header disagrees
    # with the CT affine, the HU under the mask decides which one is right.
    same_shape = row["ich_shape_matches_ct"] and row["brain_shape_matches_ct"]
    row["ich_mean_hu"] = float(ct[ich].mean()) if row["ich_shape_matches_ct"] and ich.any() else float("nan")
    row["ich_mean_hu_via_ich_header"] = float("nan")
    if row["ich_corner_shift_ct_vox"] > 0.5 and ich.any():
        mapped = resample_nearest(ich.astype(np.uint8), ich_img.affine, ct.shape, ct_img.affine) > 0
        row["ich_mean_hu_via_ich_header"] = float(ct[mapped].mean()) if mapped.any() else float("nan")
    row["ich_header_note"] = (
        "tilt-approximated ICH header; voxel arrays align with CT"
        if row["ich_corner_shift_ct_vox"] > 0.5
        else ""
    )
    row["ich_inside_brain_fraction"] = (
        float((ich & brain).sum() / ich.sum()) if same_shape and ich.any() else float("nan")
    )

    if same_shape and ich.any():
        row["overlay_slice"] = _overlay(case_id, ct, ich, brain, OVERLAY_DIR / f"{case_id}.png")
    else:
        row["overlay_slice"] = -1
    return row


def main() -> None:
    cases = list_cases()
    if not cases:
        raise SystemExit(f"No */CT.nii under {SEG_CQ500_VOLUMES}")
    OVERLAY_DIR.mkdir(parents=True, exist_ok=True)
    rows = []
    for index, case_id in enumerate(cases, start=1):
        rows.append(inspect_case(case_id))
        print(f"[{index}/{len(cases)}] {case_id}")
    frame = pd.DataFrame(rows)
    OUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(OUT_CSV, index=False)

    print("\n== Shape mismatches vs CT ==")
    bad_shape = frame[~frame["ich_shape_matches_ct"] | ~frame["brain_shape_matches_ct"]]
    print(bad_shape[["case_id", "ct_shape", "ich_shape", "brain_shape"]].to_string(index=False) if len(bad_shape) else "none")

    print("\n== Corner shift above half a CT voxel ==")
    shifted = frame[(frame["ich_corner_shift_ct_vox"] > 0.5) | (frame["brain_corner_shift_ct_vox"] > 0.5)]
    print(
        shifted[
            ["case_id", "ich_corner_shift_ct_vox", "brain_corner_shift_ct_vox", "ich_mean_hu", "ich_mean_hu_via_ich_header"]
        ].to_string(index=False)
        if len(shifted)
        else "none"
    )

    print("\n== Mask value sets ==")
    print("ICH:", frame["ich_values"].value_counts().to_dict())
    print("brain:", frame["brain_values"].value_counts().to_dict())

    print("\n== ICH inside brain fraction ==")
    fractions = frame["ich_inside_brain_fraction"]
    print(fractions.describe().round(4).to_string())
    low = frame[fractions < 0.95][["case_id", "ich_inside_brain_fraction", "ich_volume_ml"]]
    print("cases below 0.95:\n" + (low.to_string(index=False) if len(low) else "none"))

    print("\n== CT z-spacing (mm) ==")
    z = frame["ct_spacing_mm"].str.split(";").str[2].astype(float)
    print(z.describe().round(3).to_string())
    print(f"\nWrote {OUT_CSV}")


if __name__ == "__main__":
    main()
