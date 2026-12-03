# nnU-Net parity gate: original reference invalid

Date: 2026-12-01. Original status: blocked. Resolution, same day, by the project
owner: use wrapper parity (scorer chain vs a direct `nnUNetPredictor` call with the
same model folder and settings), labelled as not proving equivalence with the
locked run. See the change log in `../PROTOCOL.md`. The collector bug below was
fixed in `src/research/demo_study.py`; the existing demo-cohort report was not
regenerated.

## What ran

`scripts/evaluate_external_binary.py --model-id nnunet_fold0 --parity` predicted the demo
case EDH_2 with the API backend and compared it with
`reports/research/demo_cohort/harvested_nnunet_scores.csv`. Result: `pred_total_ml`
differed by 38.89 mL; every per-class Dice was 0 in both. The gate failed and stopped.

## Why the reference is invalid

`src/research/demo_study.py::harvest_nnunet_preds` scrapes leftover API staging under
`reports/inference/_nnunet_staging/<model>/single_case/<name>/preds/` and keys each file by
`normalize_case_id(name)`. Both `EDH_02` and `EDH_2` normalize to `EDH_2`, so the harvested
"EDH_2" score was computed from a different scan.

| Staging folder | Input voxel SHA-256 (first 12) | Predicted on | Pred volume vs EDH_2 GT | Binary Dice vs EDH_2 GT |
|---|---|---|---|---|
| `nnunet_fold0/.../EDH_02` | `71615bf39bc8` | 2026-10-30 | 4.118 mL | 0.000 |
| `nnunet_fold0/.../EDH_2` (this run) | `31d293d3beb9` (= `data/demo/.../EDH_2.nii.gz`) | 2026-12-01 | 43.01 mL | 0.8815 |
| `nnunet_ssl_2fold/.../EDH_02` | `71615bf39bc8` | 2026-10-30 | 3.677 mL | 0.000 |

The harvested rows for both nnU-Net models match the `EDH_02` predictions, not EDH_2.
The fresh prediction agrees with itself (43.01 mL, binary Dice 0.8815 in both the staging
file and the scorer). GT volume is 38.58 mL. All fresh foreground carries a non-EDH label,
so per-class Dice is 0 even though binary Dice is 0.88.

## Why no valid reference exists

- No per-case nnU-Net scores or prediction masks for BHSD exist in the repository
  (`reports/research/locked_table/comparison.csv` holds aggregates only).
- No file records whether the locked nnU-Net run used test-time mirroring.
  `evaluate_nnunet.py` takes it as a flag; the API backend uses `use_mirroring=False`.
  Other predictor settings match (tile step 0.5, Gaussian, `checkpoint_best.pth`, same folds).

## Consequences

- `harvested_nnunet_scores.csv` and anything derived from it in `reports/research/demo_cohort/`
  pair a prediction with the wrong scan. Not regenerated here; flagged for the owner.
- External scoring of `nnunet_fold0`, `nnunet_ssl_2fold`, and `nnunet_dataset502_semi`
  stays blocked until a reference is chosen. Options need the project owner's decision:
  regenerate locked per-case outputs with recorded settings, or accept a weaker
  "wrapper parity" gate (API backend vs a direct `nnUNetPredictor` call, same settings),
  labelled as not proving equivalence with the locked run.
