# Research execution status

**Not for clinical use. Not a medical device. Not a diagnosis.**  
Updated: 2026-11-28

## Data on disk

| Asset | Path | Status |
|---|---|---|
| BHSD labeled 192 | `data/raw/label_192/{images,ground truths}/` | **192/192 paired** |
| Split manifest | `data/metadata/splits.csv` | **Present.** 134 train / 29 validation / 29 test. SHA-256 `6e79c4a9408fd4a35fba847a38f29d394836f9e3269f8078b0bfc8b0a7355fa0`. nnU-Net `nnunet_splits_final.json` uses the same 134/29 and contains none of the 29 test ids |
| BHSD unlabeled | `data/raw/unlabeled/unlabel_2000/` | **1980** (562 anybleed + 1418 nobleed) |
| Seg-CQ500 | `data/raw/seg_cq500/` | **51** (binary ICH only; not primary) |
| Model checkpoints | `checkpoints/` | MONAI + nnU-Net fold0 + Ensemble + SSL present |
| `splits.csv` | `data/metadata/splits.csv` | **Present.** See the row above. Do not invent a second test list |
| Dataset502 teacher masks | `data/raw/unlabeled/teacher_masks` or nnU-Net `labelsTr` | **MISSING — SSL-QC blocker** |
| Locked-test prediction masks | `reports/evaluation/*/prediction_masks` | **MISSING — EDH taxonomy blocker** |

## Protocol stages

| Stage | Result | Notes |
|---|---|---|
| 0 Freeze | **ok** | `splits.csv` is present. SHA-256 `6e79c4a9408fd4a35fba847a38f29d394836f9e3269f8078b0bfc8b0a7355fa0`. Counts 134/29/29. The nnU-Net fold contains none of the 29 test ids |
| Smoke | **ok** | `reports/research/smoke/summary.json` |
| 1 SSL-QC | **blocked** | Teacher masks missing. Locked SSL claim stays registry 0.402 vs 0.455/0.489. |
| 2 EDH taxonomy | **blocked** | Needs scored prediction masks + preferably locked-29 list from splits. |
| Demo cohort | **blocked** | `IPH_2` blank split aborts until resolved from `splits.csv` (measurement integrity). Prior demo report on disk is historical. |
| 3 Gated EDH fix | **gated_not_started** | Do not train until Stages 1–2. Demo gate previously: `stop_write_failure_paper`. |
| 4 Locked table | **ok** | Registry baselines only (`reports/research/locked_table/`). |
| 5 Write | outline only | Waiting on Stages 1–2 evidence. |

## Locked baselines (registry — unchanged)

| Model | Locked macro Dice | Volume MAE | EDH Dice |
|---|---|---|---|
| MONAI | 0.257 | 19.5 mL | ~0.011 |
| nnU-Net fold 0 | 0.455 | **14.3 mL** | ~0.207 |
| Ensemble | **0.489** | 18.5 mL | — |
| SSL | **0.402** | — | 0.108 |

## Unblock checklist (in order)

1. Restore **`data/metadata/splits.csv`** (134 train / 29 val / 29 test from the original training machine or Kaggle). Also restore `nnunet_splits_5fold.json` / `nnunet_splits_final.json` if available (fingerprint `4714804f9f1cabd9`).
2. Restore **Dataset502 teacher masks** for the 163 train+val labeled cases (and/or unlabeled teacher set).
3. Re-run:
   ```powershell
   $env:PYTHONPATH = "src"
   python -m research.run --cohort demo
   python -m research.run --stage ssl-qc
   python -m evaluation.evaluate_nnunet --score-only --output-dir reports/evaluation/nnunet_dataset501_fold0_eval
   python -m research.run --stage edh-taxonomy --predictions-dir reports/evaluation/nnunet_dataset501_fold0_eval/prediction_masks
   python -m research.run --stage locked-table
   ```
4. Stage 3 GPU retrain on Kaggle **only if** taxonomy names one arm. Otherwise write the failure paper.

## Do not

- Guess `IPH_2` or invent a new 29-case test set.
- Treat Seg-CQ500 or unlabeled BHSD as the main result.
- Present SSL train EMA 0.471 as the locked test score.
