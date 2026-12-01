"""CLI for the frozen research protocol.

Not for clinical use. Does not train. Does not unfreeze the locked 29.
"""

from __future__ import annotations

import argparse
import json
import logging
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from research.bootstrap import bootstrap_mean_ci
from research.edh_taxonomy import classify_case, run_taxonomy
from research.io import demo_dirs, find_nifti, iter_nifti, labeled_dirs, load_ct, load_label
from research.locked_table import build_locked_table
from research.protocol import PROJECT_ROOT, load_edh_experiment, load_protocol, reports_root
from research.ssl_teacher_qc import run_ssl_qc

EDH = 1
SDH = 2


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")


def _write_csv(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if not rows:
        path.write_text("", encoding="utf-8")
        return
    flat = []
    for row in rows:
        item = dict(row)
        if isinstance(item.get("tags"), list):
            item["tags"] = "|".join(item["tags"])
        flat.append(item)
    pd.DataFrame(flat).to_csv(path, index=False)


def stage_ssl_qc(protocol: dict[str, Any], output_dir: Path) -> dict[str, Any]:
    result = run_ssl_qc(protocol=protocol)
    _write_json(output_dir / "ssl_qc" / "summary.json", result)
    if result.get("cases"):
        _write_csv(output_dir / "ssl_qc" / "per_case.csv", result["cases"])
    if result.get("filters"):
        _write_csv(output_dir / "ssl_qc" / "filters.csv", result["filters"])
    return result


def stage_edh_taxonomy(
    protocol: dict[str, Any],
    output_dir: Path,
    predictions_dir: Path | None,
) -> dict[str, Any]:
    images, labels = labeled_dirs(protocol)
    if predictions_dir is None:
        return {
            "status": "blocked",
            "blocked": [
                "Pass --predictions-dir to scored NIfTI masks "
                "(e.g. reports/evaluation/nnunet_ssl_2fold_eval/prediction_masks)."
            ],
        }
    if not labels.is_dir():
        return {
            "status": "blocked",
            "blocked": [f"expert labels missing: {labels}"],
            "hint": "Use --smoke to exercise taxonomy on data/demo/.",
        }
    result = run_taxonomy(
        pred_dir=predictions_dir,
        label_dir=labels,
        image_dir=images if images.is_dir() else None,
        protocol=protocol,
    )
    result["status"] = "ok" if result["n_scored"] else "blocked"
    _write_json(output_dir / "edh_taxonomy" / "summary.json", result)
    _write_csv(output_dir / "edh_taxonomy" / "per_case.csv", result.get("cases", []))
    return result


def stage_locked_table(protocol: dict[str, Any], output_dir: Path) -> dict[str, Any]:
    table = build_locked_table(protocol)
    _write_json(output_dir / "locked_table" / "comparison.json", table)
    slim = []
    for row in table["rows"]:
        slim.append(
            {
                "experiment_id": row["experiment_id"],
                "locked_macro_dice": row["locked_macro_dice"],
                "displayed_or_ui_dice": row["displayed_or_ui_dice"],
                "volume_mae_ml": row["volume_mae_ml"],
                "edh_dice": row["edh_dice"],
                "mean_iou": row["mean_iou"],
                "has_rescored_artifacts": row["has_rescored_artifacts"],
            }
        )
    _write_csv(output_dir / "locked_table" / "comparison.csv", slim)
    return table


def stage_gated_edh(output_dir: Path) -> dict[str, Any]:
    experiment = load_edh_experiment()
    payload = {
        "status": "gated_not_started",
        "experiment": experiment,
        "instruction": (
            "Do not train until ssl-qc and edh-taxonomy have run on real predictions. "
            "Pick one arm. One locked-test run. Publish negative if EDH does not move."
        ),
    }
    _write_json(output_dir / "gated_edh" / "experiment.json", payload)
    return payload


def run_smoke(protocol: dict[str, Any], output_dir: Path) -> dict[str, Any]:
    """Exercise metrics on demo EDH without the full BHSD dump."""
    logging.info("Smoke test on data/demo (not the locked 29).")
    images, labels = demo_dirs(protocol)
    gt_path = find_nifti(labels, "EDH_1") or find_nifti(labels, "all_classes")
    if gt_path is None:
        raise FileNotFoundError(f"No demo ground truth under {labels}")
    gt, _, spacing = load_label(gt_path)
    case_id = gt_path.name.split(".")[0]
    image_path = find_nifti(images, case_id)
    ct = load_ct(image_path)[0] if image_path is not None else None

    rng = np.random.default_rng(0)
    pred = np.array(gt, copy=True, order="C")
    edh_voxels = np.flatnonzero(pred == EDH)
    if edh_voxels.size:
        swap = rng.choice(edh_voxels, size=max(1, edh_voxels.size // 2), replace=False)
        pred.reshape(-1)[swap] = SDH

    metrics = protocol["metrics"]
    report = classify_case(
        pred,
        gt,
        spacing,
        case_id=case_id,
        ct=ct,
        min_ml=float(metrics["detection_min_ml"]),
        skull_adjacent_mm=float(metrics["skull_adjacent_mm"]),
        bone_hu_min=float(metrics["bone_hu_min"]),
    )
    ci = bootstrap_mean_ci(
        [report.edh_dice, 0.05, 0.12],
        cohort="smoke_synthetic",
        resampling_unit="patient",
        estimand="mean_per_case_edh_dice",
        n_boot=int(metrics["bootstrap_replicates"]),
        seed=int(metrics["bootstrap_seed"]),
        confidence=float(metrics["confidence_level"]),
    )
    table = build_locked_table(protocol)
    ssl = run_ssl_qc(
        expert_dir=labels,
        teacher_path=labels,
        image_dir=images,
        protocol=protocol,
        max_cases=1,
        apply_filters=False,
    )
    payload = {
        "status": "ok",
        "mode": "smoke",
        "case_id": case_id,
        "edh_taxonomy": report.__dict__,
        "bootstrap_demo": ci,
        "locked_table_dice_vs_volume": table["dice_vs_volume"],
        "ssl_qc_on_demo_expert_as_teacher": {
            "status": ssl.get("status"),
            "n_paired": ssl.get("n_paired"),
            "worst_teacher_class": ssl.get("worst_teacher_class"),
        },
        "n_demo_label_files": sum(1 for _ in iter_nifti(labels)),
        "next": "Point --predictions-dir at locked-test masks to run the real taxonomy.",
    }
    _write_json(output_dir / "smoke" / "summary.json", payload)
    return payload


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="BrainHemorrhageAI research protocol (no training, no clinical use)."
    )
    parser.add_argument(
        "--stage",
        choices=("ssl-qc", "edh-taxonomy", "locked-table", "gated-edh", "all"),
        default=None,
    )
    parser.add_argument("--smoke", action="store_true", help="Run demo-only sanity checks.")
    parser.add_argument(
        "--cohort",
        choices=("demo",),
        default=None,
        help="Run the full protocol on the 17-scan demo (not the locked 29).",
    )
    parser.add_argument(
        "--skip-predict",
        action="store_true",
        help="Reuse existing MONAI preds under the cohort output dir.",
    )
    parser.add_argument("--predictions-dir", type=Path, default=None)
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=None,
        help="Defaults to reports/research.",
    )
    return parser.parse_args()


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    args = parse_args()
    protocol = load_protocol()
    output_dir = args.output_dir or reports_root(protocol)
    if not output_dir.is_absolute():
        output_dir = PROJECT_ROOT / output_dir

    if args.smoke:
        payload = run_smoke(protocol, output_dir)
        print(json.dumps({"smoke": payload["status"], "case_id": payload["case_id"]}, indent=2))
        print(f"Wrote {output_dir / 'smoke' / 'summary.json'}")
        return

    if args.cohort == "demo":
        from research.demo_study import run_demo_study

        payload = run_demo_study(output_dir / "demo_cohort", skip_predict=bool(args.skip_predict))
        print(json.dumps(
            {
                "status": payload["status"],
                "n_scored": payload["n_scored"],
                "macro_dice": payload["macro_dice"],
                "edh_gate": payload["edh_gate"],
                "report": payload["report"],
            },
            indent=2,
            default=str,
        ))
        return

    if args.stage is None:
        raise SystemExit("Pass --stage ssl-qc|edh-taxonomy|locked-table|gated-edh|all or --smoke")

    stages = (
        ["ssl-qc", "edh-taxonomy", "locked-table", "gated-edh"]
        if args.stage == "all"
        else [args.stage]
    )
    summary: dict[str, Any] = {}
    for stage in stages:
        if stage == "ssl-qc":
            summary[stage] = stage_ssl_qc(protocol, output_dir)
        elif stage == "edh-taxonomy":
            summary[stage] = stage_edh_taxonomy(protocol, output_dir, args.predictions_dir)
        elif stage == "locked-table":
            summary[stage] = stage_locked_table(protocol, output_dir)
        elif stage == "gated-edh":
            summary[stage] = stage_gated_edh(output_dir)
    _write_json(output_dir / "status.json", {key: value.get("status", "ok") for key, value in summary.items()})
    printable = {key: value.get("status", value.get("n_scored", "ok")) for key, value in summary.items()}
    print(json.dumps(printable, indent=2, default=str))
    print(f"Wrote reports under {output_dir}")


if __name__ == "__main__":
    main()
