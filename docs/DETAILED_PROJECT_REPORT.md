# BrainHemorrhageAI — Detailed Project Report

**Version:** 1.1.0 (`product_final`)  
**Date of this report:** 26 November 2026  
**Workspace:** `c:\Users\UJJAWAL\Downloads\elsem3`  
**License:** MIT (software). Sample CTs are a small BHSD research subset.  

**Not for clinical use. Not a medical device. Not a diagnosis.**  
This system outlines hemorrhage on research head CTs and estimates volume. It must not be used for diagnosis, triage, or treatment.

---

## 1. Executive summary

BrainHemorrhageAI is a **research demo** for **5-class intracranial hemorrhage (ICH) segmentation** on non-contrast head CT from the public **BHSD** dataset (Wu et al., arXiv:2308.11298).

It delivers:

1. A **Next.js website** (localhost:3000) and **FastAPI** backend (localhost:8000).
2. **Four trained models**: MONAI 2.5D U-Net, nnU-Net 3D fold 0, 2-fold nnU-Net ensemble, and a semi-supervised (SSL) nnU-Net.
3. **Locked-test metrics** on **n = 29** held-out scans (never used for training).
4. A **research protocol** aimed at a paper/thesis contribution: EDH failure analysis + honest SSL post-mortem — **not** a claim of beating 0.489 macro Dice.

| Model (UI name) | Locked macro Dice (classes 1–5) | Volume MAE | Role |
|---|---|---|---|
| MONAI | **0.257** | 19.5 mL | Fast interactive demo (~20 s CPU) |
| nnU-Net | **0.455** | **14.3 mL** (best volume) | 3D research comparator |
| nnU-Net Ensemble | **0.489** (best overlap) | 18.5 mL | 2-fold softmax average |
| SSL | **0.402** locked / **0.471** UI (train EMA) | not scored | Labeled + 800 teacher masks |

**Key scientific reading:** Ensemble wins outline overlap; single nnU-Net wins milliliters; SSL on 800 teacher masks **hurt** locked Dice. **EDH** is the weakest subtype across models.

---

## 2. Problem and scope

### 2.1 Clinical / research problem

Intracranial hemorrhage subtypes matter for interpretation and management research. Pixel-level multi-class segmentation on CT is hard because:

- Bleeds are thin, low-contrast, or skull-adjacent.
- Classes are imbalanced (EDH especially rare and thin).
- Extra-axial blood (EDH vs SDH) is easy to confuse.

### 2.2 What this project does

- Segment **five hemorrhage subtypes** + background on 3D CT (NIfTI).
- Estimate **native-space volume (mL)** per subtype and total.
- Show **overlays**, **softmax confidence** (research statistic only), and downloadable reports.
- Compare models on a **frozen locked test**.

### 2.3 What this project does **not** do

- Diagnosis, triage, treatment advice.
- Severity grades (config exists but `status: not_configured`).
- Calibrated clinical probability.
- Ship the full BHSD training dump in git (only 17 demo scans).
- Claim SOTA on n = 29.

---

## 3. Dataset (BHSD)

### 3.1 Source

| Item | Detail |
|---|---|
| Name | Brain Hemorrhage Segmentation Dataset (BHSD) |
| Paper | Wu et al., MLMI 2023 (MICCAI workshop), [arXiv:2308.11298](https://arxiv.org/abs/2308.11298) |
| Code / data | [github.com/White65534/BHSD](https://github.com/White65534/BHSD), [Hugging Face WuBiao/BHSD](https://huggingface.co/datasets/WuBiao/BHSD) |
| Origin | Reconstructed RSNA head CTs |

### 3.2 Public BHSD contents

| Part | Count | Role in this project |
|---|---|---|
| Pixel-level labeled CTs | **192** | Supervised train/val + locked test pool |
| Extra CTs (slice-level / unlabeled for SSL) | **~2,000** | Source of **800 teacher masks** for Dataset502 |
| Typical volume | 24–40 slices × 512×512 | Native spacing preserved for mL |

### 3.3 Project split of the 192 labeled scans

| Split | Count | Rule |
|---|---|---|
| Train + validation | **163** | Models may train / validate |
| Locked test | **29** | Never for training; all headline metrics |
| Demo subset in repo | **17** | `data/demo/` for UI and research smoke runs |

**Important:** Full volumes live outside git under paths gitignored as `data/raw/`, `data/metadata/`, `data/nnunet/`. This checkout currently has **only** `data/demo/`. Training historically used `data/raw/label_192/{images,ground truths}/` and `data/metadata/splits.csv`.

### 3.4 Label map

| Index | Code | Name |
|---|---|---|
| 0 | BG | Background |
| 1 | EDH | Epidural |
| 2 | SDH | Subdural |
| 3 | SAH | Subarachnoid |
| 4 | IPH | Intraparenchymal |
| 5 | IVH | Intraventricular |

### 3.5 Intensity preprocessing (locked for all models)

From BHSD Section 3.0.2 / `config/preprocessing.yaml`:

1. Clip HU to **[−40, 120]**.
2. Normalize as **(HU − 40) / 80** (mean 40, std 80).
3. **No spatial resampling** in the project pipeline — original spacing/shape/affine kept for volume (mL).

---

## 4. System architecture

```
Browser (Next.js 15, localhost:3000)
        │  REST
        ▼
FastAPI v1 (localhost:8000)
        │
        ├─ ModelRegistry / ExperimentRegistry (YAML)
        ├─ InferenceFactory
        │     ├─ MonaiBackend  → InferencePipeline (2.5D slices)
        │     └─ NnUNetBackend → nnUNetPredictor (3d_fullres; folds 0 or 0+1)
        ├─ Overlay + volume + confidence artifacts
        └─ Clinical text engine (severity not_configured)

Shared libraries under src/:
  preprocessing · dataset · models · evaluation · deployment · clinical · research
```

### 4.1 Frontend (`web/`)

- **Next.js 15** workspace: upload → model select → analyze → progress → results → comparison → clinical summary → downloads → learn → disclaimer.
- State: `web/stores/workspace-store.ts`.
- Models selectable: MONAI / nnU-Net / Ensemble / SSL / Compare.
- Explainers for Dice, IoU, volume (research language).

### 4.2 API (`src/api/v1/`)

| Area | Location |
|---|---|
| App | `src/api/v1/app.py` |
| Health | `/api/v1/health` |
| Models | `/api/v1/models` |
| Predict | `/api/v1/predict` (`.nii` / `.nii.gz`) |
| Reports | reports router |
| Schemas | `src/api/v1/schemas/` |

### 4.3 Deployment / inference

| Piece | Path |
|---|---|
| Factory | `src/deployment/inference/factory.py` |
| MONAI backend | `src/deployment/inference/monai_backend.py` |
| nnU-Net backend | `src/deployment/inference/nnunet_backend.py` |
| Model registry | `config/models/registry.yaml` |
| Experiment registry | `config/experiments/registry.yaml` |

### 4.4 Docker / local run

```powershell
docker compose up --build
# Site http://localhost:3000 · API http://localhost:8000
```

First start downloads weights from GitHub Releases if `checkpoints/` is empty:

- **v1.1.0** — MONAI + nnU-Net fold 0 + Ensemble (~1 GB)
- **v1.2.0** — SSL Dataset502 (~332 MB)

Docker shm raised to **2 GB** for nnU-Net workers. Local CPU-only inference is supported; training was on **Kaggle GPU**.

### 4.5 Python stack

| Package | Role |
|---|---|
| Python ≥ 3.10 (tested 3.13) | Runtime |
| PyTorch ≥ 2.2 | Training / inference |
| MONAI ≥ 1.3 | 2.5D U-Net |
| nnunetv2 ≥ 2.4 (optional extra) | 3D fullres |
| nibabel, SimpleITK, NumPy, Pandas, PyYAML, Matplotlib | I/O / metrics / plots |
| FastAPI + Uvicorn | API |

Package name: `brain-hemorrhage-ai` (`pyproject.toml`).

---

## 5. Models — technical detail

### 5.1 MONAI 2.5D U-Net (`monai_best30h`)

| Field | Value |
|---|---|
| Architecture | MONAI `UNet`, `spatial_dims=2` |
| Input | **3** channels (neighboring axial slices) |
| Output | **6** classes |
| Channels | `[32, 64, 128, 256]`, strides `[2, 2, 2]` |
| Norm / act | InstanceNorm, PReLU |
| Dataset | `BHSD_label_192` |
| Training | up to 45 epochs, early stop patience 10; best **epoch 24**, stop ~34 |
| Checkpoint | `checkpoints/experiment_best30h/best_model.pt` |
| Config | `config/model.yaml`, `config/experiments/experiment_best30h.yaml` |

**Locked test (n=29):** macro Dice **0.257375**, micro **0.385548**, volume MAE **19.533 mL**, median **4.909 mL**, mean study confidence **0.8107**, ~**19–22 s**/case CPU.  
**EDH Dice ~0.011** (near floor).

### 5.2 nnU-Net 3D fullres fold 0 (`nnunet_fold0`)

| Field | Value |
|---|---|
| Framework | nnU-Net v2 |
| Config | `3d_fullres`, Dataset **501** `BHSD` |
| Fold | 0 |
| Training | **196** epochs; best val EMA pseudo-Dice **0.4791** after epoch **184** |
| Split holdout | `nnunet_splits_final.json` (test out) |
| Checkpoint | `checkpoints/nnunet_dataset501_fold0/checkpoint_best.pth` |

**Locked test:** macro Dice **0.454723**, micro **0.551281**, volume MAE **14.3178 mL** (best), median **3.7331 mL**, confidence **0.9936**, mean CPU ~**327.6 s**/case.  
**EDH Dice ~0.207**.

### 5.3 nnU-Net Ensemble (`nnunet_ssl_2fold`)

| Field | Value |
|---|---|
| Mechanism | Softmax average of **fold 0 + fold 1** |
| Splits | 5-fold JSON fingerprint `4714804f9f1cabd9`; test never in folds |
| Train size | **163** labeled |
| Checkpoints | `checkpoints/nnunet_ssl_2fold/fold_{0,1}/checkpoint_best.pth` |
| API model_id | `nnunet_ssl_2fold` (historical name; UI shows “Ensemble”) |

**Locked test:** ensemble macro Dice **0.488552**, micro **0.544718**, mean IoU **0.342806**, volume MAE **18.5048 mL**.  
Fold 0 alone 0.480201; fold 1 alone **0.496525** (best single fold; product still serves 2-fold average).  
**Note:** Better Dice than fold 0 alone, **worse** mean volume error (18.5 vs 14.3 mL).

### 5.4 SSL Dataset502 (`nnunet_dataset502_semi`)

| Field | Value |
|---|---|
| Dataset | **502** `BHSD_semi` |
| Train | **163** expert + **800** teacher pseudo-labels |
| Epochs | **438** |
| Checkpoint | `checkpoints/nnunet_dataset502_semi/checkpoint_best.pth` |
| Sidecars | `config/models/nnunet_dataset502_semi/` (`dataset.json`, plans) |

**Two scores (do not conflate):**

| Score | Value | Meaning |
|---|---|---|
| UI / displayed | **0.471114** | Best-checkpoint **train EMA** |
| Locked test | **0.401539** | Honest n=29 macro Dice — **below** expert-only nnU-Net |

**Locked per-class Dice (SSL):** EDH 0.108 · SDH 0.712 · SAH 0.520 · IPH 0.395 · IVH 0.273.  
IoU and volume error **not scored** for this experiment in the registry.

---

## 6. Evaluation protocol

### 6.1 Locked-test rules

- Split of record: `data/metadata/splits.csv` (hash via `evaluation.experiment_logger.compute_split_hash`).
- Macro Dice: mean of Dice over classes **1–5** (ignore background).
- Volumes: native spacing from NIfTI headers → mL.
- Metrics modules: `src/evaluation/metrics.py`, `volume_metrics.py`, `confidence.py`, `evaluate_model.py`, `evaluate_nnunet.py`.
- Experiment numbers only from `config/experiments/registry.yaml` — **do not invent**.

### 6.2 Side-by-side (product table)

| Model | Dice | IoU | Volume error | CPU wait |
|---|---|---|---|---|
| MONAI | 0.257 | not in registry | 19.5 mL | ~20 s |
| nnU-Net | 0.455 | not in registry | **14.3 mL** | ~5+ min |
| Ensemble | **0.489** | **0.343** | 18.5 mL | ~2× nnU-Net |
| SSL | 0.471 *display* / **0.402 locked** | — | — | ~5+ min |

### 6.3 Clinical / severity layer

`config/clinical/severity_rules.yaml`: **`status: not_configured`**.  
Recommendations list empty. Confidence is **max-softmax**, not disease probability. Report text is research summary only.

---

## 7. Research contribution track (post-demo)

### 7.1 Why the website is not the paper

BHSD already published supervised and SSL baselines. n=29 forbids SOTA chasing. A strong contribution is a **falsifiable claim** about **EDH failure** and **class-asymmetric teacher noise**, plus the **Dice vs milliliters** disagreement.

### 7.2 Frozen protocol files

| File | Role |
|---|---|
| `docs/RESEARCH_CONTRIBUTION_PLAN.md` | Human plan |
| `config/research/protocol.yaml` | Metrics, paths, stages, SSL filters |
| `config/research/edh_gated_experiment.yaml` | One pre-specified Kaggle arm + negative controls |
| `src/research/` | Runnable analysis package |

### 7.3 Planned stages

| Stage | GPU? | Status |
|---|---|---|
| Freeze locked 29 | No | Rule encoded |
| SSL teacher QC (real 800 masks) | No | **Blocked** — full BHSD/teachers not on disk |
| EDH taxonomy + dilated-GT oracle on locked preds | No | **Blocked** — need n=29 predictions |
| One gated EDH fix on Kaggle | Yes | **Not started** |
| Multi-metric locked table + bootstrap CIs | No | Registry table runnable; full CIs need per-case files |
| Write paper/thesis | No | Not started |

### 7.4 EDH taxonomy tags

`miss` · `shrink` · `swap_sdh` · `swap_other` · `false_positive` · `skull_adjacent`  
Oracle: relaxed Dice at dilation radii 1/2/3 voxels.  
**Gate:** majority tag → one arm (`skull_distance_channel` / `extra_axial_crop` / `edh_weighted_loss`); mixed → **stop and write failure paper**.

### 7.5 Demo-cohort run already completed (17 scans, not n=29)

Command: `python -m research.run --cohort demo`  
Artifacts: `reports/research/demo_cohort/`

| Metric | Result |
|---|---|
| Macro Dice (MONAI) | **0.239** (95% CI 0.178–0.303) |
| Volume MAE | **32.5 mL** |
| EDH Dice (all 17) | **0.062** |
| EDH Dice (5 with GT EDH) | **0.210** |
| EDH detection | recall 0.80, precision 0.44 |
| Gate | **stop_write_failure_paper** (mixed tags) |
| SSL proxy worst class | EDH (teacher–expert Dice **0.17**) — synthetic proxy, not Dataset502 |

This proves the analysis pipeline. It does **not** authorize a Kaggle EDH fix.

---

## 8. Repository map

```
elsem3/
├── config/
│   ├── preprocessing.yaml, model.yaml, training.yaml, evaluation.yaml, nnunet.yaml
│   ├── models/registry.yaml (+ nnunet_dataset502_semi sidecars)
│   ├── experiments/registry.yaml (+ per-experiment YAMLs)
│   ├── clinical/severity_rules.yaml
│   └── research/protocol.yaml, edh_gated_experiment.yaml
├── src/
│   ├── api/v1/           # FastAPI
│   ├── clinical/         # research text; no treatment
│   ├── dataset/          # BHSD loaders, 2.5D slices, cache
│   ├── deployment/       # registries + inference backends
│   ├── evaluation/       # Dice, volume, nnU-Net eval adapter
│   ├── inference/        # overlays, reports (MONAI path)
│   ├── models/           # MONAI U-Net factory
│   ├── preprocessing/    # HU window + normalize
│   ├── training/         # config/seed helpers
│   └── research/         # contribution protocol CLI
├── web/                  # Next.js UI
├── notebooks/            # 01 label prep, 02 SSL prep (demo data)
├── data/demo/            # 17 sample CTs + GT (only data shipped)
├── checkpoints/          # weights (downloaded / local)
├── reports/              # API preds + research outputs
├── docs/                 # this report, billing summary, research plan
├── docker/               # API entrypoint, compose
└── README.md
```

### 8.1 What is gitignored (why full BHSD looks “missing”)

`data/raw/`, `data/processed/`, `data/nnunet/`, `data/metadata/`, `checkpoints/`, `reports/` — so medical volumes and large weights are not in the public branch. Training used those paths; the demo branch only ships **17** samples.

---

## 9. How to run (operator cheat sheet)

### 9.1 Product demo

```powershell
docker compose up --build
# open http://localhost:3000
# sample: data/demo/01_all_classes/all_classes.nii.gz
```

### 9.2 Research CLI

```powershell
cd C:\Users\UJJAWAL\Downloads\elsem3
$env:PYTHONPATH = "src"
.\.venv\Scripts\python.exe -m research.run --smoke
.\.venv\Scripts\python.exe -m research.run --cohort demo --skip-predict
.\.venv\Scripts\python.exe -m research.run --stage locked-table
```

When full BHSD + teachers + locked preds exist:

```powershell
.\.venv\Scripts\python.exe -m research.run --stage ssl-qc
.\.venv\Scripts\python.exe -m research.run --stage edh-taxonomy --predictions-dir <prediction_masks>
```

---

## 10. Status dashboard

| Workstream | Status |
|---|---|
| Product UI + API + Docker | **Done** |
| Four models trained + weights on disk | **Done** |
| Locked-test registry metrics | **Done** |
| Demo 17-scan research pipeline run | **Done** |
| Full BHSD on this machine | **Missing** (not in demo branch) |
| Real SSL teacher QC (800 masks) | **Blocked** |
| EDH taxonomy on locked n=29 | **Blocked** |
| Gated Kaggle EDH experiment | **Not started** |
| Paper / thesis write-up | **Not started** |
| Severity / clinical cutoffs | **Intentionally not configured** |

---

## 11. Risks, limits, and honest claims

1. **n = 29** — any locked improvement must be pre-specified; chasing 0.52 macro Dice is noise.
2. **EDH** — systemic weakness (MONAI ~0.01, nnU-Net ~0.21, SSL 0.108).
3. **SSL UI 0.471 ≠ test** — locked SSL is **0.402**; document both.
4. **Dice ≠ volume** — Ensemble 0.489 vs nnU-Net 14.3 mL; do not pick one “best” model blindly.
5. **Confidence** — uncalibrated softmax; not clinical risk.
6. **CPU** — nnU-Net paths are minutes per case; MONAI is the interactive path.
7. **No clinical use** — severity and recommendations stay empty until literature gates exist.

---

## 12. Recommended next steps (priority order)

1. Restore BHSD to `data/raw/label_192/` + `data/metadata/splits.csv` + teacher masks.
2. Dump locked-test predictions for fold 0 / ensemble / SSL.
3. Run `--stage ssl-qc` and `--stage edh-taxonomy`.
4. Follow the **gate**: one Kaggle arm **or** write the failure paper if tags are mixed.
5. Publish locked multi-metric table with bootstrap CIs; keep macro Dice secondary to **EDH Dice + detection + volume MAE**.

---

## 13. References (project-facing)

1. Wu et al., *BHSD: A 3D Multi-class Brain Hemorrhage Segmentation Dataset*, arXiv:2308.11298, MLMI 2023.  
2. Isensee et al., *nnU-Net*, Nature Methods 2021.  
3. Chilamkurthy et al., RSNA ICH / brain window literature (preprocessing reference).  
4. Internal registries: `config/experiments/registry.yaml`, `config/models/registry.yaml`.  
5. Research plan: `docs/RESEARCH_CONTRIBUTION_PLAN.md`.  
6. Demo research report: `reports/research/demo_cohort/REPORT.md`.  
7. Billing / delivery summary: `docs/PROJECT_SUMMARY_AND_BILLING.md`.

---

*End of report.*
