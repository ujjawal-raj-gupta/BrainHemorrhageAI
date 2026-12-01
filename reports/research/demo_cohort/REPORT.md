# Demo-cohort research run

**Not for clinical use.** This is the **17-scan demo**, not the locked test of 29.
Locked headlines stay in `config/experiments/registry.yaml`.

## What was run

- MONAI 2.5D U-Net on **17** demo CTs with expert masks.
- EDH taxonomy + dilated-GT oracle.
- SSL teacher QC on a **class-asymmetric proxy teacher** (EDH→SDH 60%, SAH drop 25%). Not Dataset502.
- Locked-test table from the published registry (n=29), shown for the paper structure.

## Demo MONAI scores

- Macro Dice mean 0.239 (95% CI 0.178–0.303)
- Volume MAE mean 32.53 mL (95% CI 16.24–53.80)
- EDH Dice mean 0.210 (95% CI 0.039–0.401) on cases with GT EDH
- EDH detection recall 0.800, precision 0.444 (n_gt=5)

| Class | Mean Dice |
|---|---|
| EDH | 0.062 |
| SDH | 0.348 |
| SAH | 0.374 |
| IPH | 0.203 |
| IVH | 0.206 |

## EDH gate

- Recommended arm: **stop_write_failure_paper**
- Reason: mixed tags, no majority
- Tag counts: `{'swap_other': 1, 'false_positive': 5, 'shrink': 2, 'swap_sdh': 2}`

If the arm is `stop_write_failure_paper`, do not train. Write the failure chapter.

## SSL proxy (demo only)

- Status: ok
- Worst teacher class: {'subtype': 'EDH', 'dice': 0.16810130197430345}
- Mean teacher vs expert Dice: {'EDH': 0.16810130197430345, 'SDH': 0.563473152881498, 'SAH': 0.6554815715520761, 'IPH': 0.6470588235209163, 'IVH': 0.41176470588008873}

Locked SSL (real 800 teachers) remains **0.402** vs expert-only **0.455** / ensemble **0.489**. Do not replace that with this proxy.

## Locked n=29 (registry, not this run)

| Experiment | Locked Dice | Volume MAE | Note |
|---|---|---|---|
| experiment_best30h | 0.257 | 19.53 |  |
| nnunet_dataset501_fold0 | 0.455 | 14.32 |  |
| nnunet_ssl_2fold | 0.489 | 18.50 |  |
| nnunet_dataset502_semi | 0.402 | — | UI 0.471 is train EMA; locked test is 0.402 |

Do not pick a single 'best model'. Ensemble wins Dice; fold-0 nnU-Net wins milliliters. That is the evaluation chapter.

## Next (full BHSD)

1. Put `data/raw/label_192/` and Dataset502 teacher masks on disk.
2. `python -m research.run --stage ssl-qc`
3. Dump nnU-Net/ensemble locked-test masks, then `--stage edh-taxonomy`.
4. One Kaggle arm from `config/research/edh_gated_experiment.yaml`.

## Worst demo Dice cases

- `EDH_2`: Dice 0.012, volume error 1.9 mL
- `EDH_1`: Dice 0.080, volume error 24.0 mL
- `IPH_2`: Dice 0.122, volume error 16.8 mL
- `SAH_2`: Dice 0.135, volume error 2.8 mL
- `IVH_2`: Dice 0.149, volume error 29.4 mL
