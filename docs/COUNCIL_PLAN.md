# Council plan

**Not for clinical use. Not a medical device. Not a diagnosis.**

This is the single plan from both councils and the measurement-integrity review. The website is the demo. The paper is **EDH failure + honest SSL** on the frozen BHSD test of **29** scans. Macro Dice above **0.489** is not the goal.

Historical scores stay in `config/experiments/registry.yaml`:

| Model | Locked pooled macro Dice | Volume MAE | Notes |
| --- | --- | --- | --- |
| MONAI | 0.257375 | 19.5 mL | EDH about 0.011 |
| nnU-Net fold 0 | 0.454723 | **14.3 mL** | Best milliliters |
| Ensemble | **0.488552** | 18.5 mL | Best overlap |
| SSL | **0.401539** | not scored | EDH 0.108. UI **0.471114** is train EMA |

---

## Standing rules

These came from both councils. They stay in force for every later step.

- Do not train during an audit. Do not invent metrics. Do not tune on the 29. Do not unfreeze the 29.
- Do not present **0.471** as the SSL test score.
- Do not replace `calculate_volume_ml`. Milliliters stay voxel count times header spacing, divided by 1000. `abs(det(affine))` is a side check only.
- Do not compute calibration (temperature scaling, ECE, reliability diagrams) from voxels or from fabricated one-hot probabilities.
- Do not treat a bootstrap of per-case Dice as the pooled registry Dice. Every interval names cohort, patient unit, estimand, `n`, `n_boot`, and seed.
- Do not use the 17 demo scans as the locked test. Do not relabel `split=test` rows as demo.
- Do not download RSNA, reconstruct it, or pretrain on it until a patient-level overlap list shows the locked 29 are absent. RSNA labels are classification tags, not voxel masks.
- Do not add INSTANCE, a new backbone, extra folds, or a cascade unless the locked EDH taxonomy says extra-axial misses dominate.
- One pre-specified EDH arm, one negative control, one locked run. If the gate is mixed, publish the failure. Do not keep the best of three locked numbers.

---

## Done

| Item | Where |
| --- | --- |
| Research protocol and gated EDH arms | `config/research/protocol.yaml`, `config/research/edh_gated_experiment.yaml`, `src/research/` |
| Demo MONAI run (17 scans, not the locked test) | `reports/research/demo_cohort/`. Macro Dice about 0.239. EDH tags mixed. Gate: do not train from this run. |
| Honest SSL numbers in the registry and the UI | Locked 0.401539 and EMA 0.471114 stay separate. The model card and comparison table show 0.402 as the locked-test Dice. |
| Missing probabilities | Confidence is null. `probabilities_available: false`. Prediction is kept. UI shows Unavailable. |
| Bootstrap metadata | Cohort, unit, estimand, seed |
| Demo / test separation in the loader | Three `split=test` ids are excluded. Blank `IPH_2` aborts the cohort. Manifest was not rewritten. |
| Geometry side check | Spacing product vs `abs(det(affine))`, volume formula unchanged |
| Registry freeze test | `tests/test_measurement_integrity.py` (10 passed) |
| Metric definitions | `docs/MEASUREMENT_INTEGRITY.md` |

The demo gate applies only to MONAI on 17 scans. It does not replace an nnU-Net or ensemble taxonomy on the locked 29.

---

## Do not do

Refused by the audit council. Still refused.

- Rewriting `src/evaluation/volume_metrics.py` onto `abs(det(affine))`.
- Temperature scaling, voxel ECE, or reliability diagrams as a deliverable.
- Per-class tables, Bland–Altman, or a 2,000-draw bootstrap presented as the locked result before the 29 volumes are on disk.
- Spending a CPU day re-running all four models on the 17 demos and calling that the audit. The MONAI demo pass already exists.
- The 181 GB RSNA ingest, 3D reconstruction, and classifier or encoder pretraining on this branch.
- Overwriting registry numbers to force a rescore to match.

---

## Next, in this order

### 1. Put the locked data on disk

Copy, do not invent:

- 192 labeled volumes at `data/raw/label_192/images` and `data/raw/label_192/ground truths`
- `data/metadata/splits.csv` (163 train+val, 29 test)
- The 800 Dataset502 teacher masks, in one path listed in `config/research/protocol.yaml`

Hash `splits.csv`. Confirm the 29 test IDs. Resolve `IPH_2` (`ID_eb39f236_ID_d7edccdb08.nii.gz`) from that file. Leave the three demo rows marked `split=test`. Do not guess `IPH_2` is train.

Until this exists, `--cohort demo` stays blocked and Stages 2–4 below cannot be the paper.

### 2. One evaluation path through the existing code

Score the 29 with the current scripts. Do not add a second metric stack.

- Pooled Dice, smooth `1e-7`, empty class scores about 0, classes 1–5.
- Volume from header zooms. Log the affine determinant beside it.
- If nnU-Net resampled internally, confirm the saved mask is back on the original grid before Dice or milliliters are compared. A shape mismatch already aborts the case.

Write the result next to the registry. If a number differs, record the discrepancy. Do not edit the registry to hide it. The UI already labels SSL **0.402** as the locked-test Dice and **0.471** as the training EMA.

### 3. Paper analyses on the locked masks

```powershell
$env:PYTHONPATH = "src"
python -m research.run --stage ssl-qc
python -m research.run --stage edh-taxonomy --predictions-dir reports/evaluation/<model>/prediction_masks
python -m research.run --stage locked-table
```

SSL QC needs the real 800 teacher masks, not the synthetic demo proxy (60% EDH relabeled SDH).

EDH taxonomy on nnU-Net, the ensemble, and SSL, not only MONAI-on-demo. Tags: miss, shrink, swap_sdh, swap_other, false_positive, skull_adjacent. Oracle radii 1, 2, and 3 voxels. Detection floor 0.1 mL.

The locked table is the evaluation chapter: ensemble wins overlap (**0.489**), fold-0 nnU-Net wins milliliters (**14.3 mL**). Bootstrap, when per-case files exist, is mean-per-case and must say so. Fill SSL IoU and volume only if those predictions are actually scored. Leave them null otherwise.

### 4. At most one training run

Only after step 3, and only on train/val. File: `config/research/edh_gated_experiment.yaml` (`gated_not_started`).

| Dominant locked tag | One arm | Negative control |
| --- | --- | --- |
| Skull-adjacent or extra-axial miss | `skull_distance_channel` or `extra_axial_crop` | Noise channel, or a random crop of the same fraction |
| `swap_sdh` | `edh_weighted_loss` | Up-weight IVH by the same factor |
| Mixed, no majority | Stop. Write the failure paper. | Do not train |

Success means EDH Dice and EDH detection both improve, and macro Dice does not collapse. One locked scoring after selection. Publish a negative if EDH does not move.

SSL retrain is allowed only if teacher QC names one filter (`expert_only`, drop low-confidence teacher voxels, drop teacher EDH, or drop skull-adjacent teacher EDH) that actually removes class-asymmetric noise. Compare that filter with expert-only. If it does not beat locked **0.455**, publish the negative.

GPU order: the SSL filter if QC names one, then the single EDH arm, then stop.

### 5. RSNA only as a leakage gate

After the 29 IDs are hashed, build an overlap list against RSNA before any of those scans are used. No training, no 3D reconstruction, and no treating slice labels as masks in that step. A separate classification project can exist only after the overlap list is clean.

### 6. Write

Working title: *Epidural hemorrhage is the failure mode: a locked-test autopsy of 5-class ICH segmentation on BHSD, with a negative SSL result.*

1. Frozen protocol, and why n = 29 forbids a SOTA chase.
2. SSL teacher QC. Negative result allowed. **0.402** vs **0.455** / **0.489**.
3. EDH taxonomy and the dilated-label oracle.
4. At most one targeted fix, with its negative control.
5. Dice versus milliliters.

Primary reported metrics: EDH Dice, EDH detection, volume MAE. Macro Dice is secondary.

---

## What this plan is not

It is not a model-architecture project, a new public dataset, or a metric rewrite. The next evidence is the locked 29 on disk, scored once by the code that already exists.
