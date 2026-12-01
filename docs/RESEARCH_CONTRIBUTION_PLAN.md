# Research contribution plan

**Not for clinical use. Not a medical device. Not a diagnosis.**

This is the council plan, turned into a protocol this repo can run. The website is the demo. The paper is **EDH failure + honest SSL**, on the frozen BHSD test of **29** scans.

Configs: `config/research/protocol.yaml`, `config/research/edh_gated_experiment.yaml`.  
Code: `python -m research.run` (from repo root, `PYTHONPATH=src`).

## What not to do

- Do not add UI, DICOM, or extra public datasets as the “research add.”
- Do not chase locked macro Dice above **0.489**. n = 29 cannot support that claim.
- Do not present SSL train EMA **0.471** as the test score. Honest locked SSL is **0.402**.
- Do not unfreeze the 29. Score them once per pre-specified experiment.
- Do not train a cascade unless the EDH taxonomy says extra-axial *misses* dominate.

## Locked baselines (already in the registry)

| Model | Locked macro Dice | Volume MAE | EDH Dice |
|---|---|---|---|
| MONAI | 0.257 | 19.5 mL | ~0.011 |
| nnU-Net fold 0 | 0.455 | **14.3 mL** | ~0.207 |
| Ensemble (2-fold) | **0.489** | 18.5 mL | (recompute in Stage 3) |
| SSL (800 teacher masks) | **0.402** | not scored | 0.108 |

Ensemble wins overlap. Single nnU-Net wins milliliters. SSL is a **negative** result. That is the evaluation chapter even if every training run fails.

---

## Stage 0 — Freeze (today)

1. Keep `data/metadata/splits.csv` as the split of record. Hash it (`evaluation.experiment_logger.compute_split_hash`).
2. Do not copy test IDs into Dataset502 teacher data.
3. Put full BHSD labeled volumes at `data/raw/label_192/{images,ground truths}/` and teacher masks in one of the candidate folders in the protocol YAML.

This demo checkout only has `data/demo/`. Analysis still runs in **smoke** mode on those 17 scans.

## Stage 1 — SSL teacher audit (this week, no GPU)

**Claim:** teacher noise is class-asymmetric (EDH/extra-axial), which is why 800 masks dropped locked Dice from 0.455/0.489 to 0.402.

```powershell
$env:PYTHONPATH = "src"
python -m research.run --stage ssl-qc
```

Needs: expert masks for the 163 labeled train+val cases **and** the matching teacher masks.

What it writes under `reports/research/ssl_qc/`:

- per-class teacher vs expert Dice
- EDH / SDH confusion of the teacher
- skull-adjacent teacher-EDH fraction
- simulated filters (`expert_only`, `drop_low_confidence`, `drop_teacher_edh`, `drop_skull_adjacent`)

**Then, on Kaggle, retrain only the winning filter vs expert-only.** If filtered SSL does not beat expert-only on the locked 29, **publish the negative result.**

## Stage 2 — EDH taxonomy + dilated-GT oracle (this week, no GPU)

**Claim:** EDH fails as thin extra-axial blood confused with SDH, skull, and partial volume — not because the backbone is weak.

```powershell
python -m research.run --stage edh-taxonomy --predictions-dir reports/evaluation/<model>/prediction_masks
```

Uses existing nnU-Net / ensemble / SSL predictions. Do not train anything.

Tags per locked case (0.1 mL detection floor):

| Tag | Meaning |
|---|---|
| `miss` | GT EDH present, model predicts almost no EDH |
| `shrink` | EDH detected but Dice &lt; 0.2 |
| `swap_sdh` | Most GT EDH voxels predicted as SDH |
| `swap_other` | Most GT EDH voxels predicted as SAH/IPH/IVH |
| `false_positive` | Pred EDH, no GT EDH |
| `skull_adjacent` | Mean GT-EDH distance to bone (&gt;400 HU) &lt; 2 mm |

Oracle: recompute EDH Dice against GT dilated by 1/2/3 voxels. A large jump means **label thickness / partial volume**, not a missing transformer.

**Gate:** if extra-axial misses dominate → one of `skull_distance_channel` or `extra_axial_crop`. If `swap_sdh` dominates → `edh_weighted_loss`. If mixed → **stop and write the failure paper.**

## Stage 3 — One gated EDH fix (Kaggle only)

File: `config/research/edh_gated_experiment.yaml`.

- Pick **one** arm from the gate above.
- Train on train/val only. Required **negative control** (noise channel, random crop, or up-weight IVH).
- **One** locked-test run after CV.
- Success = EDH Dice **and** EDH detection improve; macro Dice must not collapse.
- Forbidden: trying all three arms and keeping the best locked number.

## Stage 4 — Multi-metric locked table (thesis chapter)

```powershell
python -m research.run --stage locked-table
```

Fills SSL IoU / volume error if you have scored predictions; otherwise leaves them `null` on purpose. Adds case-level bootstrap 95% CIs (1000 resamples, seed 42).

Primary metrics for the paper: **EDH Dice, EDH detection, volume MAE**. Macro Dice is in the appendix.

## Stage 5 — Write

Working title: *Epidural hemorrhage is the failure mode: a locked-test autopsy of 5-class ICH segmentation on BHSD, with a negative SSL result.*

Structure:

1. Frozen protocol and why n = 29 forbids SOTA.
2. SSL teacher QC (class-asymmetric noise). Negative result allowed.
3. EDH taxonomy + dilated oracle (ambiguity vs model error).
4. At most one targeted fix, with negative control.
5. Dice vs milliliters (ensemble 0.489 vs nnU-Net 14.3 mL).

---

## Commands

Smoke test on `data/demo/` (no full BHSD required):

```powershell
cd C:\Users\UJJAWAL\Downloads\elsem3
$env:PYTHONPATH = "src"
python -m research.run --smoke
```

Full protocol on the 17 demo scans (MONAI, EDH taxonomy, SSL proxy, locked table). This is **not** n=29:

```powershell
python -m research.run --cohort demo
```

Full protocol when labeled data and predictions exist:

```powershell
python -m research.run --stage all --predictions-dir reports/evaluation/nnunet_ssl_2fold_eval/prediction_masks
```

To dump existing nnU-Net predictions for taxonomy, reuse the research adapter (does not train):

```powershell
python -m evaluation.evaluate_nnunet --score-only --output-dir reports/evaluation/nnunet_dataset501_fold0_eval
```

## Order of GPU hours

1. SSL filter retrain — only if Stage 1 names a filter that actually removes EDH teacher noise.  
2. The single EDH arm from Stage 2.  
3. Stop. Write.

No INSTANCE pretrain, no new backbone, no extra folds, unless Stages 1–2 fail to produce a claim and you still need an external binary ICH sanity check. That check is not the contribution.
