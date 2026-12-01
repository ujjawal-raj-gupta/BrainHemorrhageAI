# Paper outline (draft — evidence incomplete)

**Working title:** Epidural hemorrhage is the failure mode: a locked-test autopsy of 5-class ICH segmentation on BHSD, with a negative SSL result.

**Not for clinical use.**

## 1. Frozen protocol

- Dataset: BHSD 192 labeled + unlabeled pool (Wu et al.).
- Locked test: n = 29 from `splits.csv` (**file currently missing — do not invent**).
- Headline registry Dice stays fixed; n = 29 forbids SOTA claims above ensemble 0.489.

## 2. Models compared (locked registry)

| Model | Macro Dice | Volume MAE | Role |
|---|---|---|---|
| MONAI 2.5D | 0.257 | 19.5 mL | Fast baseline |
| nnU-Net fold 0 | 0.455 | **14.3 mL** | Best milliliters |
| 2-fold ensemble | **0.489** | 18.5 mL | Best overlap |
| SSL Dataset502 | **0.402** | — | Negative SSL result |

Claim: overlap winner ≠ volume winner.

## 3. SSL teacher QC (blocked until teacher masks)

Hypothesis: class-asymmetric teacher noise (EDH/extra-axial) explains the drop 0.455/0.489 → 0.402.

Needed: teacher vs expert on 163 train+val.

## 4. EDH taxonomy + dilated oracle (blocked until prediction masks)

Tags: miss / shrink / swap_sdh / swap_other / false_positive / skull_adjacent.

Gate: one fix arm or **stop and write failure paper**.

## 5. At most one gated fix (Kaggle)

Only if Stage 4 names a majority tag. Negative control required. One locked-test run.

## 6. Discussion

- EDH as scientific object (Dice, detection, volume).
- Honest negative SSL.
- Dice vs milliliters disagreement.

## Status

Smoke + locked table written. Stages 1–2 blocked on `splits.csv` + teacher masks + scored preds. See `EXECUTION_STATUS.md`.
