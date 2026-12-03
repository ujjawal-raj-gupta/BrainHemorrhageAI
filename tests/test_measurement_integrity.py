"""Measurement-integrity invariants. Does not rescore models or rewrite volumes."""

from __future__ import annotations

from pathlib import Path

import nibabel as nib
import numpy as np
import pandas as pd
import torch
import yaml

from deployment.inference.common import compute_confidence
from deployment.inference.nnunet_backend import NnUNetBackend
from evaluation.confidence import study_confidence
from evaluation.evaluate_model import MetricAccumulator
from evaluation.evaluate_nnunet import evaluate_case, resolve_probability_volume
from evaluation.metrics import NUM_CLASSES, compute_segmentation_metrics
from evaluation.volume_metrics import calculate_volume_ml, geometry_diagnostics
from research.bootstrap import bootstrap_mean_ci
from research.cohort import (
    MANIFEST,
    DemoCase,
    DemoCohortError,
    list_demo_cases,
    partition_demo_table,
    validate_demo_cohort,
)
from research.locked_table import build_locked_table
from research.protocol import PROJECT_ROOT

REGISTRY = PROJECT_ROOT / "config" / "experiments" / "registry.yaml"
PUBLISHED = {
    "experiment_best30h": 0.257375,
    "nnunet_dataset501_fold0": 0.454723,
    "nnunet_ssl_2fold": 0.488552,
    "nnunet_dataset502_semi": 0.401539,
}
SSL_EMA = 0.471114


def _write_nii(path: Path, data: np.ndarray, affine: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    nib.save(nib.Nifti1Image(data.astype(np.float32), affine), str(path))


def test_missing_nnunet_probabilities_leave_confidence_blank(tmp_path: Path) -> None:
    shape = (4, 4, 2)
    affine = np.eye(4)
    affine[0, 0] = affine[1, 1] = affine[2, 2] = 1.0
    prediction = np.zeros(shape, dtype=np.int64)
    prediction[0, 0, 0] = 1
    ground_truth = prediction.copy()
    case_id = "caseA"
    _write_nii(tmp_path / "preds" / f"{case_id}.nii.gz", prediction, affine)
    _write_nii(tmp_path / "labels" / f"{case_id}.nii.gz", ground_truth, affine)
    _write_nii(tmp_path / "images" / f"{case_id}.nii.gz", np.zeros(shape), affine)

    result = evaluate_case(
        case_id,
        tmp_path / "preds",
        tmp_path / "labels",
        tmp_path / "images",
        MetricAccumulator(),
    )
    assert result["prediction"].shape == shape
    assert result["probabilities_available"] is False
    assert result["probability_source"] == "missing"
    assert result["study_confidence"] is None
    assert result["macro_dice"] > 0


def test_missing_inference_probabilities_keep_the_prediction() -> None:
    mask = np.zeros((2, 2, 2), dtype=np.int64)
    mask[0, 0, 0] = 2
    confidence = compute_confidence(mask, None)
    backend = NnUNetBackend("nnunet_dataset501_fold0", Path("unused.pth"))
    via_backend = backend.calculate_confidence(mask, None)
    assert confidence["probabilities_available"] is False
    assert confidence["study_confidence"] is None
    assert confidence["confidence_histogram"] is None
    assert via_backend["study_confidence"] is None
    assert int(mask.max()) == 2


def test_genuine_one_hot_probabilities_are_not_rejected() -> None:
    prediction = np.zeros((2, 2, 2), dtype=np.int64)
    prediction[0, 0, 0] = 1
    eye = np.eye(NUM_CLASSES, dtype=np.float32)[prediction]
    probabilities = np.moveaxis(eye, -1, 0)
    resolved, available = resolve_probability_volume(probabilities, prediction)
    assert available is True
    assert resolved is not None
    score = study_confidence(
        torch.from_numpy(resolved),
        torch.from_numpy(prediction),
    )
    assert float(score) == 1.0
    reported = compute_confidence(prediction, resolved)
    assert reported["probabilities_available"] is True
    assert reported["probability_source"] == "file"
    assert reported["study_confidence"] == 1.0
    missing, missing_flag = resolve_probability_volume(None, prediction)
    assert missing is None
    assert missing_flag is False


def test_real_manifest_holds_out_locked_ids_and_blocks_on_blank_split() -> None:
    table = pd.read_csv(MANIFEST)
    parts = partition_demo_table(table)
    assert parts["locked_test"] == [
        "four_classes_SDH_SAH_IPH_IVH_3",
        "SDH_2",
        "IVH_1",
    ]
    assert parts["unresolved"] == ["IPH_2"]
    raw = MANIFEST.read_text(encoding="utf-8")
    assert ",test," in raw
    iph = table.loc[table["filename"].astype(str).str.startswith("IPH_2")]
    assert iph["split"].isna().all() or (iph["split"].astype(str).str.strip() == "").all()
    try:
        list_demo_cases()
    except DemoCohortError as exc:
        message = str(exc)
    else:
        raise AssertionError("blank split IPH_2 must stop the demo cohort")
    assert "IPH_2" in message
    assert "four_classes_SDH_SAH_IPH_IVH_3" in message


def test_validation_fails_when_a_cohort_contains_a_locked_test_id(tmp_path: Path) -> None:
    frame = pd.DataFrame(
        [
            {
                "filename": "keep.nii.gz",
                "split": "train",
                "folder": "a",
                "subtypes": "EDH",
                "EDH_mL": 1.0,
                "total_mL": 1.0,
            },
            {
                "filename": "secret.nii.gz",
                "split": "test",
                "folder": "a",
                "subtypes": "SDH",
                "EDH_mL": 0.0,
                "total_mL": 2.0,
            },
        ]
    )
    path = tmp_path / "MANIFEST.csv"
    frame.to_csv(path, index=False)
    cases = list_demo_cases(path)
    assert [case.case_id for case in cases] == ["keep"]
    try:
        validate_demo_cohort(
            [
                DemoCase(
                    case_id="secret",
                    ct_path=tmp_path / "secret.nii.gz",
                    gt_path=tmp_path / "secret_gt.nii.gz",
                    split="test",
                    subtypes="SDH",
                    edh_ml=0.0,
                    total_ml=2.0,
                )
            ]
        )
    except DemoCohortError as exc:
        assert "secret" in str(exc)
    else:
        raise AssertionError("split=test must fail cohort validation")


def test_validation_fails_on_a_blank_split(tmp_path: Path) -> None:
    frame = pd.DataFrame(
        [
            {
                "filename": "unknown.nii.gz",
                "split": "",
                "folder": "a",
                "subtypes": "IPH",
                "EDH_mL": 0.0,
                "total_mL": 1.0,
            }
        ]
    )
    path = tmp_path / "MANIFEST.csv"
    frame.to_csv(path, index=False)
    try:
        list_demo_cases(path)
    except DemoCohortError as exc:
        assert "unknown" in str(exc)
    else:
        raise AssertionError("blank split must fail until it is resolved")


def test_bootstrap_records_cohort_unit_estimand_and_seed() -> None:
    interval = bootstrap_mean_ci(
        [0.2, 0.4],
        cohort="locked_29",
        resampling_unit="patient",
        estimand="mean_per_case_dice",
        n_boot=20,
        seed=42,
    )
    assert interval["cohort"] == "locked_29"
    assert interval["resampling_unit"] == "patient"
    assert interval["estimand"] == "mean_per_case_dice"
    assert interval["n"] == 2
    assert interval["n_boot"] == 20
    assert interval["seed"] == 42
    assert interval["ci_low"] is not None
    assert abs(float(interval["mean"]) - 0.3) < 1e-12


def test_pooled_dice_matches_accumulated_counts_and_differs_from_the_case_mean() -> None:
    large = torch.ones((10, 10), dtype=torch.int64)
    small_gt = torch.zeros((2, 2), dtype=torch.int64)
    small_gt[0, 0] = 1
    small_pred = torch.zeros_like(small_gt)
    accumulator = MetricAccumulator()
    for prediction, target in ((large, large), (small_pred, small_gt)):
        accumulator.update_batch(
            prediction,
            target,
            torch.nn.functional.one_hot(prediction, NUM_CLASSES).permute(2, 0, 1).float(),
            20,
        )
    tp = float(accumulator.tp[1])
    fp = float(accumulator.fp[1])
    fn = float(accumulator.fn[1])
    class_dice = (2 * tp) / (2 * tp + fp + fn + 1e-7)
    pooled = accumulator.macro_dice()
    per_case = [
        float(compute_segmentation_metrics(prediction, target, ignore_background=True).macro_dice)
        for prediction, target in ((large, large), (small_pred, small_gt))
    ]
    mean_case = float(np.mean(per_case))
    assert abs(class_dice - (2 * 100) / (2 * 100 + 0 + 1)) < 1e-6
    assert abs(pooled - class_dice / 5) < 1e-5
    assert abs(mean_case - pooled) > 0.01


def test_volume_stays_on_header_spacing_when_the_determinant_disagrees() -> None:
    mask = np.zeros((2, 2, 2), dtype=np.int64)
    mask[0, 0, 0] = 1
    spacing = (1.0, 2.0, 3.0)
    volume = calculate_volume_ml(mask, spacing, 1)
    assert abs(volume - 0.006) < 1e-12
    affine = np.eye(4)
    affine[0, 1] = 5.0
    diagnostics = geometry_diagnostics(spacing, affine)
    assert diagnostics["historical_volume_uses"] == "spacing_product"
    assert diagnostics["spacing_product_mm3"] == 6.0
    assert diagnostics["discrepancy"] is True
    assert calculate_volume_ml(mask, spacing, 1) == volume


def test_registry_values_survive_the_locked_table() -> None:
    before = REGISTRY.read_bytes()
    table = build_locked_table()
    assert REGISTRY.read_bytes() == before
    registry = yaml.safe_load(REGISTRY.read_text(encoding="utf-8"))
    by_id = {row["experiment_id"]: row for row in registry["experiments"]}
    for experiment_id, dice in PUBLISHED.items():
        assert by_id[experiment_id]["metrics"]["test_macro_dice"] == dice
        assert table["rows"][list(PUBLISHED).index(experiment_id)]["locked_macro_dice"] == dice
    ssl = by_id["nnunet_dataset502_semi"]["metrics"]
    assert ssl["best_val_ema_pseudo_dice"] == SSL_EMA
    assert ssl["test_macro_dice"] != SSL_EMA
    model_registry = yaml.safe_load(
        (REGISTRY.parent.parent / "models" / "registry.yaml").read_text(encoding="utf-8")
    )
    ssl_card = next(row for row in model_registry["models"] if row["model_id"] == "nnunet_dataset502_semi")
    assert ssl_card["macro_dice"] == ssl["test_macro_dice"]
    assert ssl_card["training_ema_pseudo_dice"] == SSL_EMA
    ssl_row = next(row for row in table["rows"] if row["experiment_id"] == "nnunet_dataset502_semi")
    assert ssl_row["displayed_or_ui_dice"] == ssl["test_macro_dice"]
