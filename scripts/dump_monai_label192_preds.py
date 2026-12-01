"""Dump MONAI predictions for all label_192 volumes (CPU).

Not for clinical use. Does not train. Does not invent splits.csv.
Outputs under reports/evaluation/monai_label192_preds/prediction_masks/.
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path

import nibabel as nib
import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from deployment.inference.factory import InferenceFactory  # noqa: E402

IMAGES = PROJECT_ROOT / "data" / "raw" / "label_192" / "images"
OUT = PROJECT_ROOT / "reports" / "evaluation" / "monai_label192_preds" / "prediction_masks"


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    if not IMAGES.is_dir():
        raise SystemExit(f"missing {IMAGES}")
    files = sorted(IMAGES.glob("*.nii.gz"))
    if not files:
        raise SystemExit(f"no nii.gz under {IMAGES}")
    OUT.mkdir(parents=True, exist_ok=True)
    factory = InferenceFactory(device="cpu")
    backend = factory.create("monai_best30h")
    backend.load_model()
    for i, path in enumerate(files, start=1):
        dest = OUT / path.name
        if dest.is_file():
            logging.info("[%s/%s] reuse %s", i, len(files), path.name)
            continue
        logging.info("[%s/%s] predict %s", i, len(files), path.name)
        result = backend.predict(path)
        mask = np.asarray(result.prediction_mask)
        affine = nib.load(str(path)).affine
        nib.save(nib.Nifti1Image(mask.astype(np.int16), affine), str(dest))
    logging.info("done: %s masks in %s", len(list(OUT.glob('*.nii.gz'))), OUT)


if __name__ == "__main__":
    main()
