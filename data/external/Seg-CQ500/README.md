# Seg-CQ500 (external evaluation only)

**Not for clinical use. Not a medical device. Not a diagnosis.**

This folder holds metadata only. The volumes stay where they are, at
`data/raw/seg_cq500/Seg-CQ500/data/volumes/`, and are marked read-only by
`scripts/build_seg_cq500_manifest.py`. Nothing is copied here.

## Sources

| Dataset | Origin | Labels | Role here |
|---|---|---|---|
| BHSD (`data/raw/label_192/`) | RSNA 2019 ICH challenge scans, voxel labels by Wu et al. (arXiv:2308.11298) | Five classes: 1 EDH, 2 SDH, 3 SAH, 4 IPH, 5 IVH | Training and the locked 29-case test. The main result. |
| Seg-CQ500 (51 scans) | CQ500 (Chilamkurthy et al., qure.ai), voxel labels by Spahr et al., Front. Neuroimaging 2023, doi:10.3389/fnimg.2023.1157565 | Binary ICH, drawn by trained radiologists at Karolinska Institutet | Secondary generalization check. Evaluation only. |

- CQ500 is licensed CC BY-NC-SA 4.0. The Seg-CQ500 repository's code is MIT. In this project the scans are used for non-commercial evaluation only. They are never used for training, tuning, or operating-point selection.
- `brain.nii.gz` is an intracranial-cavity mask predicted by the Seg-CQ500 authors' U-Net. It is not a hand label. It is used only as an analysis region (the brain-mask column), never as ground truth or as a training target.
- `ICH_mask.nii.gz` is binary. It is never converted into five-class ground truth.
- All 51 scans are hemorrhage-positive, so no specificity estimate comes from this set.

## Files

- `manifests/files.csv` — case id, relative path, size, and SHA-256 for every `CT.nii`, `ICH_mask.nii.gz`, and `brain.nii.gz`. CT rows also carry the BHSD fingerprint result from `scripts/audit_dataset_overlap.py` (exact voxel hash, same shape and spacing, nearest HU histogram).

## Overlap fingerprint

BHSD and CQ500 come from different source studies, so no overlap is expected.
The audit is a short fingerprint (shape, spacing, voxel hash, HU histogram),
not a pixel-level contamination audit, and scoring does not wait on it.

## Reproduce

```powershell
$env:PYTHONPATH = "src"
python scripts/build_seg_cq500_manifest.py
python scripts/audit_dataset_overlap.py
python scripts/inspect_seg_cq500.py
```
