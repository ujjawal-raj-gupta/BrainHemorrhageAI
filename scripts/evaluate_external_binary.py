"""External binary evaluation on Seg-CQ500 (Experiment A) plus the BHSD parity gate.

Not for clinical use. Protocol: reports/external_dataset/seg_cq500/PROTOCOL.md.
The locked BHSD result stays the main result; nothing here edits the registry.

  # parity gate first (must pass before external scoring)
  python scripts/evaluate_external_binary.py --parity --model-id monai_best30h
  python scripts/evaluate_external_binary.py --parity --model-id nnunet_fold0

  # Experiment A, resumable per case
  python scripts/evaluate_external_binary.py --model-id monai_best30h
  python scripts/evaluate_external_binary.py --aggregate
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
import time
from pathlib import Path
from typing import Any

import nibabel as nib
import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from deployment.inference.factory import InferenceFactory  # noqa: E402
from evaluation.volume_metrics import calculate_volume_ml  # noqa: E402
from research.bootstrap import bootstrap_mean_ci  # noqa: E402
from research.external_eval import (  # noqa: E402
    BHSD_IMAGES,
    BHSD_MASKS,
    POSTPROCESSING,
    SEG_CQ500_INFO,
    SEG_CQ500_REPORTS,
    SEG_CQ500_VOLUMES,
    align_probabilities_by_argmax,
    binary_case_metrics,
    collapse_to_binary,
    component_count,
    dilate_mm_multi,
    foreground_probability_histograms,
    git_sha,
    grid_corner_displacement_vox,
    list_cases,
    resample_nearest,
    sha256_file,
    subtype_voxel_counts,
)
LOG = logging.getLogger("external_eval")
MODEL_IDS = ("monai_best30h", "nnunet_fold0", "nnunet_ssl_2fold", "nnunet_dataset502_semi")
STORED_MONAI_PREDS = PROJECT_ROOT / "reports" / "evaluation" / "monai_label192_preds" / "prediction_masks"
WRAPPER_PARITY_CASE = PROJECT_ROOT / "data" / "demo" / "03_by_class" / "01_EDH" / "EDH_2.nii.gz"
BRAIN_RADII_MM = (5.0, 10.0)
THIN_SLICE_MAX_MM = 1.0
PARITY_TOL = 1e-6
COHORT = "Seg-CQ500 external, n=51, all hemorrhage-positive"
SUMMARY_METRICS = (
    "dice",
    "iou",
    "sensitivity",
    "precision",
    "abs_volume_error_ml",
    "dice_brain",
    "dice_brain_5mm",
    "dice_brain_10mm",
    "precision_brain",
    "precision_brain_5mm",
    "precision_brain_10mm",
    "pred_outside_brain_fraction",
    "fp_outside_brain_share",
)


# ---------------------------------------------------------------- provenance

def checkpoint_files(factory: InferenceFactory, model_id: str) -> list[Path]:
    info = factory.model_registry.deployment_info(model_id)
    checkpoint = Path(info["checkpoint_path"])
    if not checkpoint.is_absolute():
        checkpoint = PROJECT_ROOT / checkpoint
    backend = factory.create(model_id)
    folds = getattr(backend, "_use_folds", None)
    if folds and len(folds) > 1:
        root = checkpoint.parent.parent if checkpoint.parent.name.startswith("fold_") else checkpoint.parent
        return [root / f"fold_{fold}" / "checkpoint_best.pth" for fold in folds]
    return [checkpoint]


def checkpoint_hash(factory: InferenceFactory, model_id: str) -> str:
    return ";".join(sha256_file(path) for path in checkpoint_files(factory, model_id))


# ---------------------------------------------------------------- inference

def run_backend(factory: InferenceFactory, model_id: str, ct_path: Path) -> dict[str, Any]:
    """Return the five-class label map, its affine, and aligned softmax (or None)."""
    backend = factory.create(model_id)
    backend.load_model()
    t0 = time.perf_counter()
    labels, probabilities, geometry = backend.predict_volume(ct_path)
    seconds = time.perf_counter() - t0
    labels = np.asarray(labels).astype(np.uint8)
    affine = np.asarray(geometry["affine"], dtype=np.float64)

    backend_agreement = float("nan")
    aligned = None
    raw = None
    if backend.framework == "nnunet":
        npz = Path(geometry["pred_dir"]) / f"{geometry['scan_name']}.npz"
        if npz.is_file():
            with np.load(npz) as data:
                key = "probabilities" if "probabilities" in data else list(data.keys())[0]
                raw = np.asarray(data[key], dtype=np.float32)
    else:
        raw = probabilities
    if probabilities is not None:
        sample = np.asarray(probabilities)
        step = max(1, labels.size // 2_000_000)
        backend_agreement = float(
            np.mean(sample.reshape(sample.shape[0], -1)[:, ::step].argmax(axis=0) == labels.reshape(-1)[::step])
        )
    del probabilities
    alignment_note = "unavailable"
    if raw is not None:
        try:
            aligned = align_probabilities_by_argmax(raw, labels)
            alignment_note = "ok"
        except ValueError as error:
            alignment_note = f"failed: {error}"
            aligned = None
    return {
        "labels": labels,
        "affine": affine,
        "probabilities": aligned,
        "seconds": seconds,
        "backend_prob_argmax_agreement": backend_agreement,
        "prob_alignment": alignment_note,
        "device": str(getattr(backend, "_device", getattr(backend, "_device_arg", "cpu"))),
    }


# ---------------------------------------------------------------- parity gate

def parity_monai(factory: InferenceFactory, n_cases: int) -> pd.DataFrame:
    stored = sorted(STORED_MONAI_PREDS.glob("*.nii.gz"))[:n_cases]
    if not stored:
        raise SystemExit(f"No stored MONAI predictions in {STORED_MONAI_PREDS}")
    rows = []
    for path in stored:
        image = BHSD_IMAGES / path.name
        reference = nib.load(str(BHSD_MASKS / path.name))
        gt = np.asarray(reference.dataobj).astype(np.int64)
        result = run_backend(factory, "monai_best30h", image)
        fresh = resample_nearest(result["labels"], result["affine"], gt.shape, reference.affine)
        stored_pred = np.asarray(nib.load(str(path)).dataobj).astype(np.int64)
        fresh_dice = binary_case_metrics(collapse_to_binary(fresh), collapse_to_binary(gt))["dice"]
        stored_dice = binary_case_metrics(collapse_to_binary(stored_pred), collapse_to_binary(gt))["dice"]
        diff = abs(fresh_dice - stored_dice) if np.isfinite(fresh_dice) and np.isfinite(stored_dice) else (
            0.0 if np.isnan(fresh_dice) and np.isnan(stored_dice) else float("inf")
        )
        rows.append(
            {
                "model_id": "monai_best30h",
                "case_id": path.name,
                "reference": "stored internal MONAI prediction (monai_label192_preds)",
                "fresh_binary_dice": fresh_dice,
                "stored_binary_dice": stored_dice,
                "abs_diff": diff,
                "label_voxels_differing": int(np.sum(fresh != stored_pred)),
                "pass": diff <= PARITY_TOL,
            }
        )
        LOG.info("parity %s fresh=%.6f stored=%.6f", path.name, fresh_dice, stored_dice)
    return pd.DataFrame(rows)


def parity_nnunet(factory: InferenceFactory, model_id: str) -> pd.DataFrame:
    """Wrapper parity: the scorer's chain against a direct nnUNetPredictor call.

    Both use the same prepared model folder and predictor settings. This shows the
    scorer reproduces nnU-Net's own output; it does not show equivalence with the
    locked run, whose mirroring setting is unrecorded (see NNUNET_PARITY_FINDING.md).
    """
    import shutil

    import torch
    from nnunetv2.inference.predict_from_raw_data import nnUNetPredictor

    image = WRAPPER_PARITY_CASE
    reference = nib.load(str(image))
    result = run_backend(factory, model_id, image)
    via_scorer = resample_nearest(result["labels"], result["affine"], reference.shape[:3], reference.affine)

    backend = factory.create(model_id)
    out_dir = SEG_CQ500_REPORTS / "parity" / "_direct" / model_id
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True)
    predictor = nnUNetPredictor(
        tile_step_size=0.5,
        use_gaussian=True,
        use_mirroring=backend._use_mirroring,
        perform_everything_on_device=False,
        device=torch.device("cpu"),
        verbose=False,
        verbose_preprocessing=False,
        allow_tqdm=False,
    )
    predictor.initialize_from_trained_model_folder(
        str(backend._model_dir), use_folds=backend._use_folds, checkpoint_name="checkpoint_best.pth"
    )
    t0 = time.perf_counter()
    predictor.predict_from_files(
        [[str(image)]],
        [str(out_dir / "direct")],
        save_probabilities=False,
        overwrite=True,
        num_processes_preprocessing=1,
        num_processes_segmentation_export=1,
        folder_with_segs_from_prev_stage=None,
        num_parts=1,
        part_id=0,
    )
    LOG.info("direct nnUNetPredictor %s in %.1fs", model_id, time.perf_counter() - t0)
    direct_img = nib.load(str(out_dir / "direct.nii.gz"))
    direct = np.asarray(direct_img.dataobj).astype(np.uint8)

    spacing = tuple(float(v) for v in reference.header.get_zooms()[:3])
    differing = int(np.count_nonzero(direct != via_scorer)) if direct.shape == via_scorer.shape else -1
    affine_diff = float(np.abs(np.asarray(direct_img.affine) - np.asarray(reference.affine)).max())
    row = {
        "model_id": model_id,
        "case_id": image.name.replace(".nii.gz", ""),
        "reference": "direct nnUNetPredictor.predict_from_files, same model folder and settings",
        "scope": "wrapper parity only; not equivalence with the locked run (mirroring unrecorded)",
        "use_mirroring": backend._use_mirroring,
        "use_folds": ";".join(str(f) for f in backend._use_folds),
        "label_voxels_differing": differing,
        "direct_affine_max_abs_diff": affine_diff,
        "scorer_foreground_ml": _ml(np.count_nonzero(via_scorer), spacing),
        "direct_foreground_ml": _ml(np.count_nonzero(direct), spacing),
        "pass": differing == 0 and affine_diff < 1e-4,
    }
    LOG.info("wrapper parity %s: %d voxels differ, affine diff %.2e", model_id, differing, affine_diff)
    return pd.DataFrame([row])


# ---------------------------------------------------------------- per case

def _ml(voxels: float, spacing: tuple[float, float, float]) -> float:
    return float(voxels) * float(np.prod(spacing)) / 1000.0


def score_seg_cq500_case(
    factory: InferenceFactory,
    model_id: str,
    case_id: str,
    stamp: dict[str, str],
    out_dirs: dict[str, Path],
) -> dict[str, Any]:
    folder = SEG_CQ500_VOLUMES / case_id
    mask_img = nib.load(str(folder / "ICH_mask.nii.gz"))
    brain_img = nib.load(str(folder / "brain.nii.gz"))
    ct_img = nib.load(str(folder / "CT.nii"))
    gt = np.asarray(mask_img.dataobj) > 0
    if gt.shape != tuple(ct_img.shape[:3]):
        raise SystemExit(f"{case_id}: ICH mask shape {gt.shape} differs from CT {ct_img.shape}; protocol has no rule.")
    reference_affine = np.asarray(ct_img.affine, dtype=np.float64)
    brain = np.asarray(brain_img.dataobj) > 0
    if brain.shape != gt.shape:
        brain = resample_nearest(brain.astype(np.uint8), brain_img.affine, gt.shape, reference_affine) > 0
    spacing = tuple(float(v) for v in ct_img.header.get_zooms()[:3])
    z_spacing = spacing[2]

    result = run_backend(factory, model_id, folder / "CT.nii")
    labels = resample_nearest(result["labels"], result["affine"], gt.shape, reference_affine).astype(np.uint8)
    pred = collapse_to_binary(labels).astype(bool)

    nib.save(
        nib.Nifti1Image(labels, mask_img.affine),
        str(out_dirs["predictions"] / f"{case_id}.nii.gz"),
    )

    row: dict[str, Any] = {"case_id": case_id, **stamp}
    row["inference_seconds"] = round(result["seconds"], 2)
    row["device"] = result["device"]
    row["ct_z_spacing_mm"] = z_spacing
    row["slice_stratum"] = "thin" if z_spacing <= THIN_SLICE_MAX_MM else "thick"
    row["prediction_grid_resampled"] = not (
        result["labels"].shape == gt.shape and np.allclose(result["affine"], reference_affine, atol=1e-4)
    )
    row["ich_header_corner_shift_ct_vox"] = grid_corner_displacement_vox(gt.shape, mask_img.affine, reference_affine)
    row["reference_grid"] = "CT affine, ICH voxel correspondence"
    row.update(binary_case_metrics(pred, gt))
    row["gt_volume_ml"] = calculate_volume_ml(gt.astype(np.uint8), spacing, label=1)
    row["pred_volume_ml"] = calculate_volume_ml(pred.astype(np.uint8), spacing, label=1)
    row["abs_volume_error_ml"] = abs(row["pred_volume_ml"] - row["gt_volume_ml"])
    row["gt_components"] = component_count(gt)
    row["pred_components"] = component_count(pred)

    predicted_total = max(int(pred.sum()), 1)
    for name, count in subtype_voxel_counts(labels).items():
        row[f"pred_share_{name}"] = count / predicted_total if pred.any() else float("nan")
        row[f"pred_ml_{name}"] = _ml(count, spacing)

    regions = {"brain": brain, **{f"brain_{int(r)}mm": m for r, m in dilate_mm_multi(brain, spacing, BRAIN_RADII_MM).items()}}
    fp = pred & ~gt
    for region_name, region in regions.items():
        restricted = binary_case_metrics(pred & region, gt)
        for key in ("dice", "iou", "sensitivity", "precision"):
            row[f"{key}_{region_name}"] = restricted[key]
        outside = pred & ~region
        row[f"pred_outside_{region_name}_ml"] = _ml(outside.sum(), spacing)
        for name, count in subtype_voxel_counts(labels, outside).items():
            row[f"pred_outside_{region_name}_ml_{name}"] = _ml(count, spacing)
    row["gt_inside_brain_fraction"] = float((gt & brain).sum() / gt.sum()) if gt.any() else float("nan")
    row["pred_outside_brain_fraction"] = float((pred & ~brain).sum() / pred.sum()) if pred.any() else float("nan")
    row["fp_outside_brain_ml"] = _ml((fp & ~brain).sum(), spacing)
    row["fp_outside_brain_share"] = float((fp & ~brain).sum() / fp.sum()) if fp.any() else float("nan")

    row["backend_prob_argmax_agreement"] = result["backend_prob_argmax_agreement"]
    row["prob_alignment"] = result["prob_alignment"]
    if result["probabilities"] is not None:
        p_fg = 1.0 - result["probabilities"][0]
        p_fg = resample_nearest(p_fg, result["affine"], gt.shape, reference_affine)
        positive, negative = foreground_probability_histograms(p_fg, gt)
        np.savez_compressed(out_dirs["curves"] / f"{case_id}.npz", positive=positive, negative=negative)
    return row


def merge_info(frame: pd.DataFrame) -> pd.DataFrame:
    frame = frame.drop(columns=[c for c in frame.columns if c.startswith("info_")])
    if not SEG_CQ500_INFO.is_file():
        return frame
    info = pd.read_csv(SEG_CQ500_INFO)
    keep = ["name", "Category_New", "ICH", "IPH", "IVH", "SDH", "EDH", "SAH"]
    info = info[[c for c in keep if c in info.columns]].rename(
        columns={c: f"info_{c}" for c in keep if c != "name"}
    )
    return frame.merge(info, left_on="case_id", right_on="name", how="left").drop(columns=["name"])


def run_model(model_id: str, cases: list[str]) -> Path:
    factory = InferenceFactory(device="cpu")
    model_dir = SEG_CQ500_REPORTS / model_id
    out_dirs = {
        "predictions": SEG_CQ500_REPORTS / "predictions" / model_id,
        "curves": model_dir / "curves",
    }
    for path in (model_dir, *out_dirs.values()):
        path.mkdir(parents=True, exist_ok=True)
    per_case = model_dir / "per_case.csv"
    done = pd.read_csv(per_case) if per_case.is_file() else pd.DataFrame()
    finished = set(done["case_id"]) if not done.empty else set()

    stamp = {
        "model_id": model_id,
        "git_sha": git_sha(),
        "checkpoint_sha256": checkpoint_hash(factory, model_id),
        "postprocessing": POSTPROCESSING,
        "scored_on_grid": "ICH_mask",
    }
    rows = done.to_dict("records") if not done.empty else []
    for index, case_id in enumerate(cases, start=1):
        if case_id in finished and (out_dirs["predictions"] / f"{case_id}.nii.gz").is_file():
            continue
        LOG.info("[%s %d/%d] %s", model_id, index, len(cases), case_id)
        row = score_seg_cq500_case(factory, model_id, case_id, stamp, out_dirs)
        rows = [r for r in rows if r["case_id"] != case_id] + [row]
        pd.DataFrame(rows).to_csv(per_case, index=False)
        LOG.info(
            "  dice=%.4f sens=%.4f prec=%.4f  %.0fs",
            row["dice"], row["sensitivity"], row["precision"], row["inference_seconds"],
        )
    return per_case


# ---------------------------------------------------------------- aggregate

def describe(values: pd.Series, metric: str) -> dict[str, Any]:
    clean = pd.to_numeric(values, errors="coerce").dropna()
    boot = bootstrap_mean_ci(
        clean.tolist(),
        cohort=COHORT,
        resampling_unit="case",
        estimand=f"mean per-case binary {metric}",
    )
    return {
        "n": int(clean.size),
        "mean": float(clean.mean()) if clean.size else None,
        "median": float(clean.median()) if clean.size else None,
        "q1": float(clean.quantile(0.25)) if clean.size else None,
        "q3": float(clean.quantile(0.75)) if clean.size else None,
        "bootstrap": boot,
    }


def pooled_curve(curve_dir: Path) -> pd.DataFrame | None:
    files = sorted(curve_dir.glob("*.npz"))
    if not files:
        return None
    positive = negative = None
    for path in files:
        with np.load(path) as data:
            positive = data["positive"] if positive is None else positive + data["positive"]
            negative = data["negative"] if negative is None else negative + data["negative"]
    edges = np.linspace(0.0, 1.0, positive.size + 1)
    pos_above = positive[::-1].cumsum()[::-1]
    neg_above = negative[::-1].cumsum()[::-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        sensitivity = pos_above / max(positive.sum(), 1)
        precision = np.where(pos_above + neg_above > 0, pos_above / (pos_above + neg_above), np.nan)
    return pd.DataFrame(
        {"threshold": edges[:-1], "voxel_sensitivity": sensitivity, "voxel_precision": precision, "n_cases": len(files)}
    )


def aggregate() -> None:
    summaries: dict[str, Any] = {}
    for model_id in MODEL_IDS:
        per_case = SEG_CQ500_REPORTS / model_id / "per_case.csv"
        if not per_case.is_file():
            continue
        frame = merge_info(pd.read_csv(per_case))
        frame.to_csv(per_case, index=False)
        model_summary: dict[str, Any] = {
            "model_id": model_id,
            "n_cases_scored": int(len(frame)),
            "excluded_empty_empty": frame.loc[frame["excluded_empty_empty"].astype(bool), "case_id"].tolist(),
            "empty_prediction_cases": frame.loc[frame["pred_empty"].astype(bool), "case_id"].tolist(),
            "git_sha": sorted(frame["git_sha"].unique().tolist()),
            "checkpoint_sha256": sorted(frame["checkpoint_sha256"].unique().tolist()),
            "postprocessing": POSTPROCESSING,
            "complete": int(len(frame)) == len(list_cases()),
            "metrics": {},
            "by_slice_stratum": {},
        }
        for metric in SUMMARY_METRICS:
            if metric in frame.columns:
                model_summary["metrics"][metric] = describe(frame[metric], metric)
        for stratum, group in frame.groupby("slice_stratum"):
            model_summary["by_slice_stratum"][stratum] = {
                metric: describe(group[metric], metric) for metric in ("dice", "sensitivity", "precision")
            }
        curve = pooled_curve(SEG_CQ500_REPORTS / model_id / "curves")
        if curve is not None:
            curve.to_csv(SEG_CQ500_REPORTS / model_id / "foreground_curve.csv", index=False)
            model_summary["curve"] = "foreground_curve.csv (no operating point chosen; BHSD validation split missing)"
        (SEG_CQ500_REPORTS / model_id / "summary.json").write_text(json.dumps(model_summary, indent=2), encoding="utf-8")
        summaries[model_id] = model_summary
    write_summary_markdown(summaries)


def _cell(summary: dict[str, Any], metric: str) -> str:
    entry = summary["metrics"].get(metric)
    if not entry or entry["n"] == 0:
        return "—"
    b = entry["bootstrap"]
    return (
        f"{entry['median']:.3f} [{entry['q1']:.3f}–{entry['q3']:.3f}]; "
        f"mean {entry['mean']:.3f} ({b['ci_low']:.3f}–{b['ci_high']:.3f})"
    )


def write_summary_markdown(summaries: dict[str, Any]) -> None:
    lines = [
        "# Seg-CQ500 external binary evaluation — Experiment A",
        "",
        "**Not for clinical use.** Secondary generalization check. The main result stays the locked",
        "BHSD 29-case test (`config/research/protocol.yaml`). Protocol: `PROTOCOL.md`.",
        "",
        f"Cohort: {COHORT}. Cells: median [IQR]; mean (95% case bootstrap, 1000 resamples, seed 42).",
        "Estimand: mean per-case binary metric after collapsing labels 1–5 to ICH. Not the pooled",
        "registry Dice. No specificity is estimated (no hemorrhage-negative scans).",
        "",
        "| Model | Cases | Binary Dice | Sensitivity | Precision | Volume error (mL) |",
        "|---|---|---|---|---|---|",
    ]
    for model_id, s in summaries.items():
        n = f"{s['n_cases_scored']}/51" + ("" if s["complete"] else " (incomplete)")
        lines.append(
            f"| {model_id} | {n} | {_cell(s, 'dice')} | {_cell(s, 'sensitivity')} | "
            f"{_cell(s, 'precision')} | {_cell(s, 'abs_volume_error_ml')} |"
        )
    lines += [
        "",
        "## Brain-mask column",
        "",
        "Predicted ICH zeroed outside `brain.nii.gz` (a U-Net cavity mask, not a hand label), and outside",
        "that mask dilated by 5 mm and 10 mm.",
        "",
        "| Model | Dice (raw) | Dice in brain | Dice in brain+5 mm | Dice in brain+10 mm | Predicted ICH outside brain (share) | FP outside brain (share of FP) |",
        "|---|---|---|---|---|---|---|",
    ]
    for model_id, s in summaries.items():
        med = lambda m: (f"{s['metrics'][m]['median']:.3f}" if s["metrics"].get(m) and s["metrics"][m]["n"] else "—")  # noqa: E731
        lines.append(
            f"| {model_id} | {med('dice')} | {med('dice_brain')} | {med('dice_brain_5mm')} | "
            f"{med('dice_brain_10mm')} | {med('pred_outside_brain_fraction')} | {med('fp_outside_brain_share')} |"
        )
    lines += ["", "Values in the brain-mask table are medians.", "", "## By slice thickness (CT header z-spacing)", ""]
    lines += ["| Model | Stratum | n | Binary Dice median [IQR] |", "|---|---|---|---|"]
    for model_id, s in summaries.items():
        for stratum, metrics in s["by_slice_stratum"].items():
            d = metrics["dice"]
            if d["n"]:
                lines.append(f"| {model_id} | {stratum} | {d['n']} | {d['median']:.3f} [{d['q1']:.3f}–{d['q3']:.3f}] |")
    lines += [
        "",
        "## Exclusions and provenance",
        "",
    ]
    for model_id, s in summaries.items():
        lines.append(
            f"- `{model_id}`: empty-empty excluded {s['excluded_empty_empty'] or 'none'}; "
            f"empty predictions {s['empty_prediction_cases'] or 'none'}; git {', '.join(s['git_sha'])}; "
            f"postprocessing {s['postprocessing']}."
        )
    (SEG_CQ500_REPORTS / "SUMMARY.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    LOG.info("Wrote %s", SEG_CQ500_REPORTS / "SUMMARY.md")


# ---------------------------------------------------------------- cli

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model-id", choices=MODEL_IDS)
    parser.add_argument("--parity", action="store_true", help="Run the BHSD parity gate only.")
    parser.add_argument("--parity-cases", type=int, default=5)
    parser.add_argument("--cases", help="Comma-separated Seg-CQ500 case ids (default: all).")
    parser.add_argument("--limit", type=int)
    parser.add_argument("--aggregate", action="store_true", help="Aggregate existing per-case rows.")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")

    if args.aggregate:
        aggregate()
        return
    if not args.model_id:
        parser.error("--model-id is required unless --aggregate")

    parity_path = SEG_CQ500_REPORTS / "parity" / f"{args.model_id}.csv"
    if args.parity:
        factory = InferenceFactory(device="cpu")
        table = parity_monai(factory, args.parity_cases) if args.model_id == "monai_best30h" else parity_nnunet(factory, args.model_id)
        table["git_sha"] = git_sha()
        parity_path.parent.mkdir(parents=True, exist_ok=True)
        table.to_csv(parity_path, index=False)
        print(table.drop(columns=[c for c in ("diffs", "reference") if c in table.columns]).to_string(index=False))
        if not bool(table["pass"].all()):
            raise SystemExit(f"PARITY FAILED for {args.model_id}; external scoring must not run.")
        print(f"Parity passed for {args.model_id} -> {parity_path}")
        return

    gate_model = "monai_best30h" if args.model_id == "monai_best30h" else "nnunet_fold0"
    gate = SEG_CQ500_REPORTS / "parity" / f"{gate_model}.csv"
    if not gate.is_file() or not bool(pd.read_csv(gate)["pass"].all()):
        raise SystemExit(f"Parity gate {gate.name} missing or failed. Run --parity --model-id {gate_model} first.")

    cases = list_cases()
    if args.cases:
        wanted = [c.strip() for c in args.cases.split(",") if c.strip()]
        cases = [c for c in cases if c in wanted]
    if args.limit:
        cases = cases[: args.limit]
    run_model(args.model_id, cases)
    aggregate()


if __name__ == "__main__":
    main()
