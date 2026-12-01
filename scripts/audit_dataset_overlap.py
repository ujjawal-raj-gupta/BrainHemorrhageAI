"""Short fingerprint check: is any Seg-CQ500 CT also a BHSD label_192 image?

Not for clinical use. BHSD is the RSNA 2019 reconstruction (Wu et al.);
Seg-CQ500 is CQ500 (Spahr et al.). Different sources, so no match is
expected. This is a fingerprint, not a pixel-level contamination audit.

For every pair it compares shape, spacing, an exact voxel hash, and a
normalized HU histogram. Results are written into the CT rows of
data/external/Seg-CQ500/manifests/files.csv.
"""

from __future__ import annotations

import hashlib
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from research.external_eval import (  # noqa: E402
    BHSD_IMAGES,
    SEG_CQ500_MANIFEST,
    SEG_CQ500_VOLUMES,
    list_cases,
)

HIST_EDGES = np.linspace(-1024.0, 3072.0, 129)
HIST_L1_CANDIDATE = 0.05
SPACING_TOL_MM = 1e-3


def fingerprint(path: Path) -> dict:
    image = nib.load(str(path))
    data = np.asarray(image.dataobj)
    hu = data.astype(np.float32)
    hist, _ = np.histogram(hu, bins=HIST_EDGES)
    return {
        "shape": tuple(int(v) for v in data.shape[:3]),
        "spacing": np.asarray(image.header.get_zooms()[:3], dtype=np.float64),
        "voxel_sha256": hashlib.sha256(np.ascontiguousarray(data).tobytes()).hexdigest(),
        "hist": hist / max(hist.sum(), 1),
    }


def main() -> None:
    if not SEG_CQ500_MANIFEST.is_file():
        raise SystemExit("Run scripts/build_seg_cq500_manifest.py first.")
    bhsd_files = sorted(BHSD_IMAGES.glob("*.nii*"))
    print(f"Fingerprinting {len(bhsd_files)} BHSD images…")
    bhsd = {path.name: fingerprint(path) for path in bhsd_files}

    results: dict[str, dict] = {}
    for case_id in list_cases():
        cq = fingerprint(SEG_CQ500_VOLUMES / case_id / "CT.nii")
        exact = [name for name, fp in bhsd.items() if fp["voxel_sha256"] == cq["voxel_sha256"]]
        geometry = [
            name
            for name, fp in bhsd.items()
            if fp["shape"] == cq["shape"]
            and np.allclose(fp["spacing"], cq["spacing"], atol=SPACING_TOL_MM)
        ]
        distances = {name: float(np.abs(fp["hist"] - cq["hist"]).sum()) for name, fp in bhsd.items()}
        nearest = min(distances, key=distances.get)
        candidates = [name for name in geometry if distances[name] < HIST_L1_CANDIDATE]
        results[case_id] = {
            "bhsd_exact_voxel_match": ";".join(exact),
            "bhsd_same_shape_and_spacing": len(geometry),
            "bhsd_nearest_hist": nearest,
            "bhsd_nearest_hist_l1": round(distances[nearest], 4),
            "bhsd_overlap_candidate": ";".join(candidates),
        }
        flag = "MATCH" if exact or candidates else "none"
        print(
            f"{case_id}: shape {cq['shape']} geometry-equal={len(geometry)} "
            f"nearest-hist-L1={distances[nearest]:.3f} -> {flag}"
        )

    manifest = pd.read_csv(SEG_CQ500_MANIFEST, dtype=str)
    columns = list(next(iter(results.values())).keys())
    for column in columns:
        manifest[column] = ""
    for case_id, values in results.items():
        mask = (manifest["case_id"] == case_id) & (manifest["file_role"] == "CT")
        for column, value in values.items():
            manifest.loc[mask, column] = str(value)
    manifest.to_csv(SEG_CQ500_MANIFEST, index=False)

    matched = [c for c, v in results.items() if v["bhsd_exact_voxel_match"] or v["bhsd_overlap_candidate"]]
    print(f"\nOverlap candidates: {len(matched)} of {len(results)} {matched if matched else ''}")


if __name__ == "__main__":
    main()
