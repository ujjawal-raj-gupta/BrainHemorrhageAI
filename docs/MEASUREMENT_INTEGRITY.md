# Measurement integrity

This note records the safeguards added after the evaluation audit. It does not rescore the locked test. The historical source of truth stays `config/experiments/registry.yaml`.

| Model | Locked-test macro Dice | What it is |
| --- | --- | --- |
| MONAI `experiment_best30h` | 0.257375 | Pooled test Dice, n=29 |
| nnU-Net fold 0 | 0.454723 | Pooled test Dice, n=29 |
| Ensemble `nnunet_ssl_2fold` | 0.488552 | Pooled test Dice, n=29 |
| SSL `nnunet_dataset502_semi` | 0.401539 | Pooled test Dice, n=29 |

SSL `0.471114` is `best_val_ema_pseudo_dice` (train EMA). It is not the locked-test score. The model card `macro_dice` field is 0.401539, the same value as `test_macro_dice`.

## Intensity preprocessing

These are two different pipelines. They are not a shared window.

| Path | What the files show |
| --- | --- |
| MONAI | `config/preprocessing.yaml`: clip HU to [−40, 120], then `(x − 40) / 80`, on the native grid |
| nnU-Net Dataset501 and Dataset502 | Plans field `normalization_schemes: CTNormalization`. Foreground HU minimum stored in both plans is −3024, outside [−40, 120] |

Dataset501 fold 0 percentiles stored in `reports/external_dataset/seg_cq500/parity/_direct/nnunet_fold0/plans.json`: 0.5th percentile 14 HU, 99.5th percentile 89 HU, mean 47.8915, standard deviation 18.5893.

Dataset502 percentiles in `config/models/nnunet_dataset502_semi/plans.json`: 0.5th percentile 15 HU, 99.5th percentile 92 HU, mean 54.2377, standard deviation 142.3283.

## Split manifest

`data/metadata/splits.csv` is present. SHA-256 `6e79c4a9408fd4a35fba847a38f29d394836f9e3269f8078b0bfc8b0a7355fa0`. Counts: 134 train, 29 validation, 29 test (192). `nnunet_splits_final.json` train and validation match those ids. The 29 test ids appear in neither nnU-Net list.

`split_config.json` records seed 42 and iterative multi-label stratification, generated 2026-07-05. The 163 figure used elsewhere is train plus validation, not a single training fold.

## IoU

Ensemble mean IoU 0.342806 is in `config/experiments/registry.yaml`. MONAI 0.163 and nnU-Net 0.313 were printed in README without an evaluation file. They are withdrawn from the comparison table. The registry fields `test_mean_iou_classes_1_5` for those two models are null.

## Class-wise Dice

Only SSL has a five-class row in the experiment registry: EDH 0.108, SDH 0.712, SAH 0.520, IPH 0.395, IVH 0.273. MONAI and nnU-Net have an approximate EDH figure only (0.011 and 0.207). Ensemble EDH was not stored. No complete four-model class table exists, and prediction masks for the locked test are still absent, so the table cannot be computed here.

## Seg-CQ500

No model has a finished external score. `web/content/external.ts` keeps `binaryDice` null. A partial MONAI file, `reports/external_dataset/seg_cq500/monai_best30h/per_case.csv`, has 8 scored cases of 51. That partial file is not an external result.

## Dataset502 training count

`config/models/nnunet_dataset502_semi/dataset.json` `numTraining` is 963: the documented 163 expert scans plus 800 teacher scans. The previous value 29 was the test-set size. `labelsTr` is not on disk, so 963 is the documented sum, not a file recount.

## Authors

Department, corresponding author, and contribution statements are not in the repository. They have to be supplied by the team. They are not inferred from email addresses.

## Two Dice estimands

Pooled macro Dice, the registry number, sums confusion counts across patients and then applies Dice on classes 1–5:

\[
D_{\text{pooled}} = \frac{2\sum TP}{2\sum TP+\sum FP+\sum FN}
\]

Mean per-case Dice averages each patient's own Dice:

\[
D_{\text{mean-case}} = \frac{1}{N}\sum_{i=1}^{N} D_i
\]

A bootstrap of per-case rows estimates \(D_{\text{mean-case}}\). It is not a confidence interval for the registry value. Every interval from `bootstrap_mean_ci` records `cohort`, `resampling_unit`, `estimand`, `n`, `n_boot`, and `seed`.

## Volume

Milliliters remain `voxel_count * header_spacing_x * header_spacing_y * header_spacing_z / 1000` in `calculate_volume_ml`. `geometry_diagnostics` logs the spacing product, `abs(det(affine))`, and whether they differ. The determinant does not enter the published milliliters.

## Confidence

If an nnU-Net probability file is missing, `evaluate_case` and `NnUNetBackend.predict_volume` leave `study_confidence` null and set `probabilities_available` false. The segmentation mask is kept. A probability tensor that a model actually exported is scored even when it is numerically one-hot. The UI prints "Unavailable" instead of 100% when that flag is false.

## Demo cohort

`data/demo/MANIFEST.csv` still marks these rows `split=test`:

- `four_classes_SDH_SAH_IPH_IVH_3`
- `SDH_2`
- `IVH_1`

`IPH_2` (`ID_eb39f236_ID_d7edccdb08.nii.gz`) has an empty split. `splits.csv` is not in this checkout, so the split was not guessed and was not rewritten.

`list_demo_cases` excludes the three test ids and raises `DemoCohortError` until `IPH_2` is resolved from the locked manifest. The website has no sample gallery and no route that serves `data/demo/`; those files are local only. Uploading one of them by hand would still run inference, because the UI accepts any NIfTI the operator chooses.

## Before and after

| Behavior | Before | After |
| --- | --- | --- |
| Missing nnU-Net probabilities | One-hot fill, confidence 1.0 | Confidence null, prediction kept, warning in the report |
| Bootstrap payload | `n`, `mean`, interval, `n_boot` | Also cohort, patient unit, estimand, seed |
| Demo loader | All 17 rows, including 3 test ids and a blank split | Test ids excluded; blank split aborts |
| Volume function | Spacing product | Unchanged; determinant is diagnostic only |
| Registry file | Read by the locked table | Still read-only; the four locked Dice values are unchanged |
