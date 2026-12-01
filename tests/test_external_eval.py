"""Contracts for the Seg-CQ500 external binary scorer (research.external_eval)."""

from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
import pytest
import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from evaluation.metrics import dice_score  # noqa: E402
from research.external_eval import (  # noqa: E402
    align_probabilities_by_argmax,
    binary_case_metrics,
    collapse_to_binary,
    dilate_mm,
    grid_corner_displacement_vox,
    resample_nearest,
)


def test_argmax_collapse_maps_every_subtype_to_one_and_background_to_zero() -> None:
    labels = np.array([0, 1, 2, 3, 4, 5, 0], dtype=np.int64)
    assert collapse_to_binary(labels).tolist() == [0, 1, 1, 1, 1, 1, 0]


def test_argmax_collapse_ignores_labels_outside_one_to_five() -> None:
    assert collapse_to_binary(np.array([6, 255, -1])).tolist() == [0, 0, 0]


def test_empty_prediction_and_empty_reference_is_excluded_not_zero() -> None:
    empty = np.zeros((4, 4, 4), dtype=bool)
    row = binary_case_metrics(empty, empty)
    assert row["excluded_empty_empty"] is True
    assert math.isnan(row["dice"]) and math.isnan(row["iou"])


def test_shared_dice_still_scores_a_class_absent_from_both_as_zero() -> None:
    # Smooth sits only in the denominator, which is why the external scorer
    # handles the empty-empty case itself instead of changing this function.
    labels = torch.tensor([0, 2], dtype=torch.int64)
    assert float(dice_score(labels, labels)[1]) == 0.0


def test_empty_prediction_with_positive_reference_stays_zero() -> None:
    target = np.zeros((4, 4, 4), dtype=bool)
    target[1, 1, 1] = True
    row = binary_case_metrics(np.zeros_like(target), target)
    assert row["excluded_empty_empty"] is False
    assert row["dice"] == 0.0 and row["iou"] == 0.0 and row["sensitivity"] == 0.0
    assert math.isnan(row["precision"])


def test_binary_metrics_match_hand_counts() -> None:
    pred = np.array([1, 1, 1, 0, 0], dtype=bool)
    target = np.array([1, 1, 0, 1, 0], dtype=bool)
    row = binary_case_metrics(pred, target)
    assert (row["tp_vox"], row["fp_vox"], row["fn_vox"]) == (2.0, 1.0, 1.0)
    assert row["dice"] == pytest.approx(4 / 6)
    assert row["iou"] == pytest.approx(2 / 4)
    assert row["sensitivity"] == pytest.approx(2 / 3)
    assert row["precision"] == pytest.approx(2 / 3)


def test_resample_identity_grid_returns_an_equal_copy() -> None:
    labels = np.random.default_rng(0).integers(0, 6, size=(5, 6, 7)).astype(np.uint8)
    affine = np.diag([0.5, 0.5, 2.0, 1.0])
    out = resample_nearest(labels, affine, labels.shape, affine)
    assert np.array_equal(out, labels) and out is not labels


def test_resample_nearest_onto_finer_mask_grid_keeps_label_values() -> None:
    coarse = np.zeros((2, 2, 2), dtype=np.uint8)
    coarse[1, 1, 1] = 3
    coarse[0, 0, 0] = 5
    coarse_affine = np.diag([2.0, 2.0, 2.0, 1.0])
    coarse_affine[:3, 3] = 0.5  # coarse voxel i spans fine voxels 2i and 2i + 1
    fine_affine = np.eye(4)
    fine = resample_nearest(coarse, coarse_affine, (4, 4, 4), fine_affine)
    assert set(np.unique(fine).tolist()) == {0, 3, 5}
    assert np.all(fine[:2, :2, :2] == 5)
    assert np.all(fine[2:, 2:, 2:] == 3)
    assert int((fine == 3).sum()) == int((fine == 5).sum()) == 8


def test_resample_keeps_the_outer_half_voxel_of_the_source() -> None:
    source = np.full((3, 1, 1), 4, dtype=np.uint8)
    target_affine = np.diag([0.5, 1.0, 1.0, 1.0])
    target_affine[0, 3] = -0.25
    out = resample_nearest(source, np.eye(4), (6, 1, 1), target_affine)
    assert out.ravel().tolist() == [4, 4, 4, 4, 4, 4]


def test_resample_handles_origin_shift_and_zero_fills_outside() -> None:
    source = np.zeros((4, 4, 4), dtype=np.uint8)
    source[0, 0, 0] = 2
    source_affine = np.eye(4)
    target_affine = np.eye(4)
    target_affine[:3, 3] = [-1.0, 0.0, 0.0]
    out = resample_nearest(source, source_affine, (4, 4, 4), target_affine)
    assert out[1, 0, 0] == 2
    assert out[0].max() == 0


def test_corner_displacement_is_zero_on_the_same_grid_and_counts_voxels_when_shifted() -> None:
    affine = np.diag([0.5, 0.5, 0.6, 1.0])
    assert grid_corner_displacement_vox((10, 10, 10), affine, affine) == pytest.approx(0.0)
    shifted = affine.copy()
    shifted[0, 3] = 0.5
    assert grid_corner_displacement_vox((10, 10, 10), shifted, affine) == pytest.approx(1.0)


def test_dilation_is_measured_in_millimetres_not_voxels() -> None:
    mask = np.zeros((1, 1, 41), dtype=bool)
    mask[0, 0, 20] = True
    dilated = dilate_mm(mask, (1.0, 1.0, 0.5), radius_mm=5.0)
    assert int(dilated.sum()) == 21


def test_probability_alignment_picks_the_axis_order_that_matches_labels() -> None:
    rng = np.random.default_rng(1)
    labels = rng.integers(0, 3, size=(6, 6, 4))
    one_hot = np.eye(3, dtype=np.float32)[labels]
    exported = np.transpose(one_hot, (3, 2, 1, 0))
    aligned = align_probabilities_by_argmax(exported, labels)
    assert np.array_equal(aligned.argmax(axis=0), labels)
