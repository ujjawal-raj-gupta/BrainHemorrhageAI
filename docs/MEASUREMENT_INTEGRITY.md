# Measurement integrity

This note records the safeguards added after the evaluation audit. It does not rescore the locked test. The historical source of truth stays `config/experiments/registry.yaml`.

| Model | Locked-test macro Dice | What it is |
| --- | --- | --- |
| MONAI `experiment_best30h` | 0.257375 | Pooled test Dice, n=29 |
| nnU-Net fold 0 | 0.454723 | Pooled test Dice, n=29 |
| Ensemble `nnunet_ssl_2fold` | 0.488552 | Pooled test Dice, n=29 |
| SSL `nnunet_dataset502_semi` | 0.401539 | Pooled test Dice, n=29 |

SSL `0.471114` is `best_val_ema_pseudo_dice` (train EMA). It is not the locked-test score.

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
