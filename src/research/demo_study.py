"""Run the research protocol on the active demo cohort.

Locked-test rows in the manifest are excluded. A blank split stops the run.
Not the locked 29. Not for clinical use.
"""

from __future__ import annotations

import json
import logging
from collections import Counter
from pathlib import Path
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import nibabel as nib
import numpy as np
import pandas as pd

from evaluation.plots import plot_per_class_dice
from evaluation.volume_metrics import SUBTYPE_LABELS
from research.bootstrap import bootstrap_mean_ci
from research.cohort import DemoCase, list_demo_cases
from research.detection import detection_counts
from research.edh_taxonomy import classify_case, recommended_arm
from research.io import find_nifti, load_ct, load_label, normalize_case_id
from research.locked_table import build_locked_table
from research.protocol import PROJECT_ROOT, load_edh_experiment, load_protocol
from research.score import score_case
from research.ssl_proxy import write_proxy_teachers
from research.ssl_teacher_qc import run_ssl_qc

logger = logging.getLogger(__name__)

STAGING_ROOT = PROJECT_ROOT / "reports" / "inference" / "_nnunet_staging"


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")


def _save_mask(path: Path, mask: np.ndarray, affine: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    nib.save(nib.Nifti1Image(mask.astype(np.int16), affine), str(path))


def harvest_nnunet_preds() -> dict[str, dict[str, Path]]:
    """Map demo case_id -> {model_id: pred_path} from leftover API staging."""
    found: dict[str, dict[str, Path]] = {}
    if not STAGING_ROOT.is_dir():
        return found
    for model_dir in STAGING_ROOT.iterdir():
        if not model_dir.is_dir():
            continue
        model_id = model_dir.name
        for pred in model_dir.glob("single_case/*/preds/*.nii.gz"):
            if pred.name.endswith("_0000.nii.gz"):
                continue
            case_id = normalize_case_id(pred.name.replace(".nii.gz", ""))
            found.setdefault(case_id, {})[model_id] = pred
    return found


def predict_monai(cases: list[DemoCase], pred_dir: Path) -> dict[str, Path]:
    from deployment.inference.factory import InferenceFactory

    pred_dir.mkdir(parents=True, exist_ok=True)
    factory = InferenceFactory(device="cpu")
    backend = factory.create("monai_best30h")
    backend.load_model()
    written: dict[str, Path] = {}
    for index, case in enumerate(cases, start=1):
        dest = pred_dir / f"{case.case_id}.nii.gz"
        if dest.is_file():
            logger.info("[%s/%s] reuse MONAI pred %s", index, len(cases), case.case_id)
            written[case.case_id] = dest
            continue
        logger.info("[%s/%s] MONAI predict %s", index, len(cases), case.case_id)
        prediction, _prob, geometry = backend.predict_volume(case.ct_path)
        affine = np.asarray(geometry["affine"])
        _save_mask(dest, prediction, affine)
        written[case.case_id] = dest
    return written


def _plot_tags(counts: Counter[str], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    labels = list(counts.keys())
    values = [counts[k] for k in labels]
    fig, axis = plt.subplots(figsize=(8, 4))
    axis.bar(labels, values, color="#c1121f")
    axis.set_ylabel("Cases")
    axis.set_title("EDH error tags (demo cohort)")
    fig.tight_layout()
    fig.savefig(path, dpi=140)
    plt.close(fig)


def _plot_dice_vs_volume(rows: list[dict[str, Any]], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fig, axis = plt.subplots(figsize=(6, 5))
    axis.scatter(
        [r["macro_dice"] for r in rows],
        [r["total_volume_error_ml"] for r in rows],
        c="#1d3557",
    )
    axis.set_xlabel("Macro Dice")
    axis.set_ylabel("Volume MAE (mL)")
    axis.set_title("Overlap vs milliliters (demo, MONAI)")
    fig.tight_layout()
    fig.savefig(path, dpi=140)
    plt.close(fig)


def _markdown(
    *,
    n: int,
    scores: list[dict[str, Any]],
    dice_ci: dict[str, Any],
    vol_ci: dict[str, Any],
    edh_ci: dict[str, Any],
    detection: dict[str, Any],
    gate: dict[str, Any],
    ssl: dict[str, Any],
    locked: dict[str, Any],
    mean_class: dict[str, float],
) -> str:
    lines = [
        "# Demo-cohort research run",
        "",
        "**Not for clinical use.** This is the **17-scan demo**, not the locked test of 29.",
        "Locked headlines stay in `config/experiments/registry.yaml`.",
        "",
        "## What was run",
        "",
        f"- MONAI 2.5D U-Net on **{n}** demo CTs with expert masks.",
        "- EDH taxonomy + dilated-GT oracle.",
        "- SSL teacher QC on a **class-asymmetric proxy teacher** (EDH→SDH 60%, SAH drop 25%). Not Dataset502.",
        "- Locked-test table from the published registry (n=29), shown for the paper structure.",
        "",
        "## Demo MONAI scores",
        "",
        f"- Macro Dice mean {dice_ci['mean']:.3f} (95% CI {dice_ci['ci_low']:.3f}–{dice_ci['ci_high']:.3f})",
        f"- Volume MAE mean {vol_ci['mean']:.2f} mL (95% CI {vol_ci['ci_low']:.2f}–{vol_ci['ci_high']:.2f})",
        f"- EDH Dice mean {edh_ci['mean']:.3f} (95% CI {edh_ci.get('ci_low') or 0:.3f}–{edh_ci.get('ci_high') or 0:.3f}) on cases with GT EDH",
        f"- EDH detection recall {detection['recall']:.3f}, precision {detection['precision']:.3f} "
        f"(n_gt={detection['n_gt_positive']})",
        "",
        "| Class | Mean Dice |",
        "|---|---|",
    ]
    for name in ("EDH", "SDH", "SAH", "IPH", "IVH"):
        lines.append(f"| {name} | {mean_class.get(name, float('nan')):.3f} |")
    lines.extend(
        [
            "",
            "## EDH gate",
            "",
            f"- Recommended arm: **{gate.get('arm')}**",
            f"- Reason: {gate.get('reason')}",
            f"- Tag counts: `{gate.get('counts')}`",
            "",
            "If the arm is `stop_write_failure_paper`, do not train. Write the failure chapter.",
            "",
            "## SSL proxy (demo only)",
            "",
            f"- Status: {ssl.get('status')}",
            f"- Worst teacher class: {ssl.get('worst_teacher_class')}",
            f"- Mean teacher vs expert Dice: {ssl.get('mean_teacher_vs_expert_dice')}",
            "",
            "Locked SSL (real 800 teachers) remains **0.402** vs expert-only **0.455** / ensemble **0.489**. "
            "Do not replace that with this proxy.",
            "",
            "## Locked n=29 (registry, not this run)",
            "",
            "| Experiment | Locked Dice | Volume MAE | Note |",
            "|---|---|---|---|",
        ]
    )
    for row in locked["rows"]:
        note = row.get("honest_ssl_note") or ""
        vol = row.get("volume_mae_ml")
        vol_s = "—" if vol is None else f"{vol:.2f}"
        lines.append(
            f"| {row['experiment_id']} | {row['locked_macro_dice']:.3f} | {vol_s} | {note} |"
        )
    lines.extend(
        [
            "",
            locked["dice_vs_volume"]["claim"],
            "",
            "## Next (full BHSD)",
            "",
            "1. Put `data/raw/label_192/` and Dataset502 teacher masks on disk.",
            "2. `python -m research.run --stage ssl-qc`",
            "3. Dump nnU-Net/ensemble locked-test masks, then `--stage edh-taxonomy`.",
            "4. One Kaggle arm from `config/research/edh_gated_experiment.yaml`.",
            "",
        ]
    )
    worst = sorted(scores, key=lambda r: r["macro_dice"])[:5]
    lines.append("## Worst demo Dice cases")
    lines.append("")
    for row in worst:
        lines.append(
            f"- `{row['case_id']}`: Dice {row['macro_dice']:.3f}, "
            f"volume error {row['total_volume_error_ml']:.1f} mL"
        )
    lines.append("")
    return "\n".join(lines)


def run_demo_study(output_dir: Path, *, skip_predict: bool = False) -> dict[str, Any]:
    protocol = load_protocol()
    cases = list_demo_cases()
    output_dir.mkdir(parents=True, exist_ok=True)
    pred_dir = output_dir / "monai_preds"
    plots_dir = output_dir / "plots"

    if skip_predict:
        written = {
            case.case_id: pred_dir / f"{case.case_id}.nii.gz"
            for case in cases
            if (pred_dir / f"{case.case_id}.nii.gz").is_file()
        }
        if not written:
            raise FileNotFoundError(f"No MONAI preds in {pred_dir}; run without --skip-predict.")
    else:
        written = predict_monai(cases, pred_dir)

    harvested = harvest_nnunet_preds()
    metrics_cfg = protocol["metrics"]
    score_rows: list[dict[str, Any]] = []
    taxonomy_reports = []
    edh_dice_present: list[float] = []

    for case in cases:
        pred_path = written.get(case.case_id)
        if pred_path is None or not pred_path.is_file():
            continue
        pred, _, _ = load_label(pred_path)
        gt, _, spacing = load_label(case.gt_path)
        if pred.shape != gt.shape:
            logger.warning("%s shape mismatch pred %s gt %s", case.case_id, pred.shape, gt.shape)
            continue
        ct = None
        if case.edh_ml >= float(metrics_cfg["detection_min_ml"]):
            ct, _, _ = load_ct(case.ct_path)
        row = score_case(pred, gt, spacing, case_id=case.case_id, protocol=protocol)
        row["split"] = case.split
        row["subtypes"] = case.subtypes
        score_rows.append(row)
        report = classify_case(
            pred,
            gt,
            spacing,
            case_id=case.case_id,
            ct=ct,
            min_ml=float(metrics_cfg["detection_min_ml"]),
            skull_adjacent_mm=float(metrics_cfg["skull_adjacent_mm"]),
            bone_hu_min=float(metrics_cfg["bone_hu_min"]),
        )
        taxonomy_reports.append(report)
        if report.gt_present:
            edh_dice_present.append(report.edh_dice)

    dice_ci = bootstrap_mean_ci(
        [r["macro_dice"] for r in score_rows],
        cohort="demo_active",
        resampling_unit="patient",
        estimand="mean_per_case_dice",
        n_boot=int(metrics_cfg["bootstrap_replicates"]),
        seed=int(metrics_cfg["bootstrap_seed"]),
        confidence=float(metrics_cfg["confidence_level"]),
    )
    vol_ci = bootstrap_mean_ci(
        [r["total_volume_error_ml"] for r in score_rows],
        cohort="demo_active",
        resampling_unit="patient",
        estimand="mean_per_case_total_volume_error_ml",
        n_boot=int(metrics_cfg["bootstrap_replicates"]),
        seed=int(metrics_cfg["bootstrap_seed"]),
        confidence=float(metrics_cfg["confidence_level"]),
    )
    edh_ci = bootstrap_mean_ci(
        edh_dice_present,
        cohort="demo_active_edh_positive",
        resampling_unit="patient",
        estimand="mean_per_case_edh_dice",
        n_boot=int(metrics_cfg["bootstrap_replicates"]),
        seed=int(metrics_cfg["bootstrap_seed"]),
        confidence=float(metrics_cfg["confidence_level"]),
    )
    detection = detection_counts(
        [r["pred_present_EDH"] for r in score_rows],
        [r["gt_present_EDH"] for r in score_rows],
    )
    mean_class = {
        name: float(np.mean([r[f"dice_{name}"] for r in score_rows]))
        for name in ("EDH", "SDH", "SAH", "IPH", "IVH")
    }
    gate = recommended_arm(taxonomy_reports)

    teacher_dir = write_proxy_teachers(cases, output_dir / "teacher_proxy")
    expert_flat = output_dir / "expert_masks"
    expert_flat.mkdir(parents=True, exist_ok=True)
    for case in cases:
        dest = expert_flat / f"{case.case_id}.nii.gz"
        if not dest.exists():
            dest.write_bytes(case.gt_path.read_bytes())
    ssl = run_ssl_qc(
        expert_dir=expert_flat,
        teacher_path=teacher_dir,
        image_dir=None,
        protocol=protocol,
        apply_filters=True,
    )
    if ssl.get("status") == "ok":
        ssl["proxy"] = True
        ssl["proxy_note"] = (
            "Synthetic teacher: 60% of EDH voxels swapped to SDH, 25% of SAH dropped. "
            "Not the 800 Dataset502 teachers."
        )

    locked = build_locked_table(protocol)
    experiment = load_edh_experiment()

    pd.DataFrame(score_rows).to_csv(output_dir / "per_case_scores.csv", index=False)
    tax_rows = [item.__dict__ for item in taxonomy_reports]
    for item in tax_rows:
        if isinstance(item.get("tags"), list):
            item["tags"] = "|".join(item["tags"])
    pd.DataFrame(tax_rows).to_csv(output_dir / "edh_taxonomy.csv", index=False)

    plot_per_class_dice(
        {i: mean_class[SUBTYPE_LABELS[i]] for i in (1, 2, 3, 4, 5)},
        output_path=plots_dir / "per_class_dice.png",
        title="Demo cohort MONAI per-class Dice",
    )
    tag_counts: Counter[str] = Counter()
    for report in taxonomy_reports:
        tag_counts.update(t for t in report.tags if t != "detected")
    _plot_tags(tag_counts, plots_dir / "edh_tags.png")
    _plot_dice_vs_volume(score_rows, plots_dir / "dice_vs_volume.png")

    nnunet_side: list[dict[str, Any]] = []
    for case in cases:
        for model_id, pred_path in harvested.get(case.case_id, {}).items():
            pred, _, _ = load_label(pred_path)
            gt, _, spacing = load_label(case.gt_path)
            if pred.shape != gt.shape:
                continue
            row = score_case(pred, gt, spacing, case_id=case.case_id, protocol=protocol)
            row["model_id"] = model_id
            nnunet_side.append(row)
    if nnunet_side:
        pd.DataFrame(nnunet_side).to_csv(output_dir / "harvested_nnunet_scores.csv", index=False)

    report_md = _markdown(
        n=len(score_rows),
        scores=score_rows,
        dice_ci=dice_ci,
        vol_ci=vol_ci,
        edh_ci=edh_ci,
        detection=detection,
        gate=gate,
        ssl=ssl,
        locked=locked,
        mean_class=mean_class,
    )
    (output_dir / "REPORT.md").write_text(report_md, encoding="utf-8")

    summary = {
        "status": "ok",
        "cohort": "demo_17_not_locked_29",
        "n_scored": len(score_rows),
        "macro_dice": dice_ci,
        "volume_mae_ml": vol_ci,
        "edh_dice": edh_ci,
        "edh_detection": detection,
        "per_class_dice": mean_class,
        "edh_gate": gate,
        "ssl_proxy_worst_class": ssl.get("worst_teacher_class"),
        "harvested_nnunet_cases": [r["case_id"] for r in nnunet_side],
        "gated_experiment_status": experiment.get("status"),
        "report": str(output_dir / "REPORT.md"),
    }
    _write_json(output_dir / "summary.json", summary)
    _write_json(output_dir / "ssl_qc.json", ssl)
    logger.info("Wrote %s", output_dir / "REPORT.md")
    return summary
