"""Multi-metric locked-test table with bootstrap CIs when per-case files exist."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pandas as pd
import yaml

from research.bootstrap import bootstrap_mean_ci
from research.protocol import PROJECT_ROOT, load_protocol

MODEL_ORDER = (
    "experiment_best30h",
    "nnunet_dataset501_fold0",
    "nnunet_ssl_2fold",
    "nnunet_dataset502_semi",
)


def _eval_dir(experiment_id: str, protocol: dict[str, Any]) -> Path:
    root = PROJECT_ROOT / str(protocol["paths"]["evaluation_reports"])
    return root / f"{experiment_id}_eval"


def _bootstrap_from_csv(path: Path, column: str, protocol: dict[str, Any]) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    table = pd.read_csv(path)
    if column not in table.columns:
        return None
    metrics = protocol["metrics"]
    estimand = (
        "mean_per_case_dice"
        if column == "macro_dice"
        else "mean_per_case_total_volume_error_ml"
    )
    interval = bootstrap_mean_ci(
        table[column].tolist(),
        cohort="locked_29",
        resampling_unit="patient",
        estimand=estimand,
        n_boot=int(metrics["bootstrap_replicates"]),
        seed=int(metrics["bootstrap_seed"]),
        confidence=float(metrics["confidence_level"]),
    )
    interval["comparable_to_pooled_registry_dice"] = False
    return interval


def build_locked_table(protocol: dict[str, Any] | None = None) -> dict[str, Any]:
    cfg = protocol or load_protocol()
    registry_path = PROJECT_ROOT / "config" / "experiments" / "registry.yaml"
    registry = yaml.safe_load(registry_path.read_text(encoding="utf-8"))
    by_id = {row["experiment_id"]: row for row in registry["experiments"]}

    rows: list[dict[str, Any]] = []
    for experiment_id in MODEL_ORDER:
        experiment = by_id[experiment_id]
        published = experiment.get("metrics", {})
        eval_dir = _eval_dir(experiment_id, cfg)
        metrics_json = eval_dir / "metrics.json"
        scored = None
        if metrics_json.is_file():
            scored = json.loads(metrics_json.read_text(encoding="utf-8"))

        per_class = None
        if scored and "global_metrics" in scored:
            per_class = scored["global_metrics"].get("per_class")
        elif "per_class_dice" in published:
            per_class = {
                "1": {"dice": published["per_class_dice"].get("EDH")},
            }

        edh_dice = None
        if per_class and "1" in per_class:
            edh_dice = per_class["1"].get("dice")

        dice_ci = _bootstrap_from_csv(eval_dir / "prediction_summary.csv", "macro_dice", cfg)
        vol_ci = _bootstrap_from_csv(
            eval_dir / "prediction_summary.csv", "total_volume_error_ml", cfg
        )

        locked_dice = published.get("test_macro_dice")
        if experiment_id == "nnunet_dataset502_semi":
            displayed = published.get("best_val_ema_pseudo_dice")
        else:
            displayed = locked_dice

        rows.append(
            {
                "experiment_id": experiment_id,
                "locked_macro_dice": locked_dice,
                "displayed_or_ui_dice": displayed,
                "locked_micro_dice": published.get("test_micro_dice"),
                "mean_iou": published.get("test_mean_iou_classes_1_5"),
                "volume_mae_ml": published.get("test_volume_error_mean_ml"),
                "edh_dice": edh_dice,
                "macro_dice_bootstrap": dice_ci,
                "volume_mae_bootstrap": vol_ci,
                "honest_ssl_note": (
                    "UI 0.471 is train EMA; locked test is 0.402"
                    if experiment_id == "nnunet_dataset502_semi"
                    else None
                ),
                "has_rescored_artifacts": metrics_json.is_file(),
            }
        )

    ensemble = next(row for row in rows if row["experiment_id"] == "nnunet_ssl_2fold")
    fold0 = next(row for row in rows if row["experiment_id"] == "nnunet_dataset501_fold0")
    disagreement = {
        "overlap_winner": "nnunet_ssl_2fold",
        "overlap_macro_dice": ensemble["locked_macro_dice"],
        "volume_winner": "nnunet_dataset501_fold0",
        "volume_mae_ml": fold0["volume_mae_ml"],
        "claim": (
            "Do not pick a single 'best model'. Ensemble wins Dice; "
            "fold-0 nnU-Net wins milliliters. That is the evaluation chapter."
        ),
    }
    return {
        "n_locked": cfg["locked_test"]["n"],
        "rows": rows,
        "dice_vs_volume": disagreement,
        "primary_metrics": cfg["metrics"]["primary"],
        "secondary_metrics": cfg["metrics"]["secondary"],
    }
