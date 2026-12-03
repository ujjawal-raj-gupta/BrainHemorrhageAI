# Seg-CQ500 external evaluation — frozen metric protocol

**Not for clinical use. Not a medical device. Not a diagnosis.**

Written and committed before any Seg-CQ500 score exists. A change to this
file after scoring starts must be recorded in the change log at the end,
with the reason, and must not be driven by the scores.

## Role of this evaluation

- The main result stays the locked BHSD 29-case test in
  `config/research/protocol.yaml` (macro Dice 0.257 / 0.455 / 0.489 / 0.402).
  Nothing here replaces, re-ranks, or adds to those numbers.
- Seg-CQ500 (51 CQ500 scans, binary ICH labels by Karolinska radiologists;
  Spahr et al. 2023) is a secondary generalization check under a change of
  source, scanner, and slice thickness.
- BHSD is the RSNA 2019 reconstruction (Wu et al.). CQ500 is a separate
  study. The overlap check is a short fingerprint
  (`scripts/audit_dataset_overlap.py`), and scoring does not wait for a
  pixel-level contamination audit.
- No Seg-CQ500 case is used for training, tuning, thresholds, or model
  selection.

## Models

The four entries in `config/models/registry.yaml`, loaded through
`src/deployment/inference/` without changes: `monai_best30h`,
`nnunet_fold0`, `nnunet_ssl_2fold` (the overlap reference), and
`nnunet_dataset502_semi`. Each backend applies its own preprocessing to the
native CT (MONAI: HU clip −40..120, slice-wise on the native grid; nnU-Net:
its plan resampling, with export back to the CT grid). nnU-Net runs with
the deployed settings: test-time mirroring off, tile step 0.5, Gaussian
weighting.

## Label mapping

Model output is a five-class argmax map using the labels in
`src/evaluation/volume_metrics.py`: 1 EDH, 2 SDH, 3 SAH, 4 IPH, 5 IVH.
For scoring it is collapsed to binary: P in {1, 2, 3, 4, 5} → 1, 0 → 0.
Seg-CQ500 `ICH_mask` values > 0 are ICH. Binary ground truth is never
expanded into five classes. The five-class prediction is kept only to
describe the predicted subtype mix.

## Grid

Scoring happens on the `ICH_mask.nii.gz` voxel grid. If a prediction's grid
differs, only the prediction is resampled onto the mask grid, using nearest
neighbour (`research.external_eval.resample_nearest`). Ground truth and CT
are never resampled or rewritten.

When the mask's shape equals the CT's (all 51 cases), the mask voxel grid
is the CT voxel grid. The CT affine defines its world geometry, and the
prediction is placed on it through the CT affine. The ICH header affine is
not used. In 8 cases (CQ500-CT-125, -173, -19, -488, -489, -61, -65, -75)
that header is a tilt-approximated rewrite: the CT stores a gantry-tilt
shear in sform code 2, while the mask stores a rotation (sform code 1,
qform code 2). The mask's grid corners then sit 17–78 CT voxels away from
the CT's. Voxel evidence shows the arrays align: mean HU inside ICH by
voxel index is 46–65 (blood), versus 27–226 when mapped through the mask
header; and 0.95–1.00 of ICH voxels fall inside the brain mask, which
shares the CT affine. Each row records `ich_header_corner_shift_ct_vox`.

## Primary endpoint

Per-case binary Dice after argmax collapse: Dice = 2TP / (2TP + FP + FN),
with no smoothing term.

## Secondary endpoints

- Per-case IoU = TP / (TP + FP + FN), sensitivity = TP / (TP + FN), and
  precision = TP / (TP + FP).
- Predicted and reference volume in mL (voxel count × header spacing
  product / 1000, as in `volume_metrics.py`) and the absolute volume error.
- Connected components (26-connectivity) in the prediction and reference.
- Predicted subtype mix: the share of predicted ICH voxels in each of the
  five classes.
- Brain-mask column: the same metrics after zeroing predicted ICH outside
  `brain.nii.gz`, outside the brain mask dilated by 5 mm, and outside it
  dilated by 10 mm (anisotropic distance in mm). Predicted voxels outside
  each region are also reported by predicted subtype. `brain.nii.gz` is a
  U-Net intracranial-cavity mask, not a hand label. It is an analysis
  region only, never ground truth.

## Aggregation

- For every per-case metric: mean, median, and interquartile range.
- A case-level bootstrap of the mean with `research.bootstrap.bootstrap_mean_ci`
  (1000 resamples, seed 42, 95%). The output records cohort
  `Seg-CQ500 external, n=51, all hemorrhage-positive`, resampling unit
  `case`, and estimand `mean per-case binary <metric>`. This is not the
  pooled registry Dice used for the BHSD locked table.
- Stratified by slice thickness. `info.csv` has no slice-thickness column,
  so the stratum comes from the CT header z-spacing: thin ≤ 1.0 mm, thick
  > 1.0 mm. The paper reports 41 cases at about 0.625 mm and 10 at 3–5 mm.

## Empty cases

- Empty prediction and empty reference: excluded from all means, and listed.
  `src/evaluation/metrics.py` keeps smoothing only in the denominator, so
  it would score this pair 0. That function is not changed; the external
  scorer handles the exception.
- Empty prediction with positive reference: Dice 0, IoU 0, sensitivity 0,
  precision undefined (NaN, excluded from the precision mean only).
- All 51 Seg-CQ500 references are expected to be positive. This run does
  not estimate specificity or scan-level false-positive rate.

## Secondary curve

- Voxel-level score: 1 − P(background), taken from each backend's softmax.
- Per case, store 100-bin histograms of that score for reference-positive
  and reference-negative voxels on the mask grid. Pool them into a
  sensitivity/precision curve.
- The operating point must be chosen on BHSD validation data, never on
  these 51 cases. `data/metadata/splits.csv` is missing
  (`reports/research/EXECUTION_STATUS.md`), so no BHSD validation split
  exists. The curve is reported without a chosen operating point. Argmax is
  the only operating point scored.
- If a backend's probabilities cannot be aligned to its label map
  (argmax agreement < 0.99), the curve is left blank for that model.

## Postprocessing

None. nnU-Net largest-component postprocessing is off: `predict_from_files`
does not apply `postprocessing.pkl`, and the backends do not call it.
MONAI has no postprocessing. Every row records this in `postprocessing`.

## Provenance on every row

`git_sha` (with `-dirty` when tracked files differ), `model_id`,
`checkpoint_sha256` (SHA-256 of every checkpoint file the backend loads,
joined in fold order), `postprocessing`, and `scored_on_grid=ICH_mask`.

## Parity gate

Before any Seg-CQ500 scoring, `scripts/evaluate_external_binary.py
--parity` runs the same code path on BHSD `label_192` cases that already
have stored internal MONAI predictions
(`reports/evaluation/monai_label192_preds/prediction_masks/`). The fresh
binary Dice must match the binary collapse of the stored prediction against
the BHSD five-class reference to within 1e-6 on every case. If it doesn't,
external scoring stops.

nnU-Net parity is wrapper parity (amended 2026-12-01, see change log). The
scorer predicts the demo case `EDH_2` through its full chain (API backend,
label loading, affine, nearest-neighbour resampling) and the same image is
predicted by a separately constructed `nnUNetPredictor` with the backend's
model folder and settings. Every label voxel must match and the output affine
must match the input to within 1e-4. This shows the scorer reproduces
nnU-Net's own output. It does not show equivalence with the locked BHSD run:
no per-case locked outputs exist and that run's mirroring setting is
unrecorded. Results from nnU-Net models carry that caveat.

## Comparison to the Seg-CQ500 paper

Spahr et al. report a mean volume Dice with ε = 1 in both numerator and
denominator, from 5-fold cross-validation inside Seg-CQ500. Neither choice
matches this protocol, so their numbers are cited for context only. A
5-fold fit inside Seg-CQ500, if one is run later, is labelled internal
cross-validation, not external performance.

## Change log

- 2026-12-01, before any Seg-CQ500 score: the grid rule now uses
  CT-affine voxel correspondence when the mask and CT shapes match,
  instead of the ICH header affine. Reason: read-only geometry inspection
  (`seg_cq500_geometry_report.csv`) found tilt-approximated ICH headers in
  8 cases. Mapping through those headers would misplace the reference by
  up to 78 voxels. Only the MONAI parity gate on BHSD had been run when
  this change was made; it does not touch Seg-CQ500.
- 2026-12-01, before any nnU-Net Seg-CQ500 score, by decision of the
  project owner: nnU-Net parity changed from the harvested demo-cohort
  scores to wrapper parity. Reason: the harvested "EDH_2" row was computed
  from the `EDH_02` staging prediction, a different scan
  (`parity/NNUNET_PARITY_FINDING.md`), and no other per-case nnU-Net
  reference exists. The weaker gate is stated on every parity row and must
  be stated wherever nnU-Net Seg-CQ500 results are reported.
