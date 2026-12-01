"""One prediction run, shared by the synchronous endpoint and the job queue."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Callable

from api.v1.dependencies import (
    list_existing_artifacts,
    prediction_dir,
    publish_input_ct,
    register_prediction,
    save_upload,
)
from api.v1.schemas.response import ClinicalResponse, PredictResponse
from clinical.clinical_pipeline import ClinicalPipeline
from deployment.inference.pipeline import UnifiedInferencePipeline
from deployment.model_registry import ModelRecord

logger = logging.getLogger(__name__)

StageCallback = Callable[[str], None]

# Stages the server can observe. Preprocessing, network inference, and
# artifact export happen inside one backend call, so they share a stage.
STAGES: tuple[tuple[str, str], ...] = (
    ("queued", "Waiting for the model worker"),
    ("loading_model", "Loading model weights"),
    ("running_model", "Preprocessing, segmenting, and exporting masks"),
    ("clinical_summary", "Computing volumes and the research summary"),
    ("complete", "Finished"),
)


def json_safe(value: Any) -> Any:
    """Convert numpy / Path values into JSON-serializable structures."""
    if isinstance(value, dict):
        return {str(k): json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_safe(v) for v in value]
    if isinstance(value, Path):
        return str(value)
    try:
        import numpy as np

        if isinstance(value, np.generic):
            return value.item()
        if isinstance(value, np.ndarray):
            return value.tolist()
    except Exception:  # noqa: BLE001
        pass
    return value


def stage_uploads(
    prediction_id: str,
    ct_name: str,
    ct_bytes: bytes,
    mask_name: str | None = None,
    mask_bytes: bytes | None = None,
) -> tuple[Path, Path, Path | None]:
    artifact_dir = prediction_dir(prediction_id)
    artifact_dir.mkdir(parents=True, exist_ok=True)
    input_path = save_upload(prediction_id, ct_name, ct_bytes)
    publish_input_ct(prediction_id, input_path)
    mask_path = save_upload(prediction_id, mask_name, mask_bytes) if mask_name and mask_bytes else None
    return artifact_dir, input_path, mask_path


def run_prediction(
    *,
    prediction_id: str,
    model: ModelRecord,
    input_path: Path,
    mask_path: Path | None,
    artifact_dir: Path,
    inference: UnifiedInferencePipeline,
    clinical: ClinicalPipeline,
    on_stage: StageCallback | None = None,
) -> PredictResponse:
    notify = on_stage or (lambda _stage: None)

    notify("loading_model")
    inference.factory.create(model.model_id).load_model()

    notify("running_model")
    inference_result = inference.run(
        input_path,
        model_id=model.model_id,
        mask_path=mask_path,
        output_dir=artifact_dir,
    )

    notify("clinical_summary")
    clinical_result = clinical.run(inference_result, output_dir=artifact_dir)

    clinical_report = Path(clinical_result.report_path)
    scan_name = str((inference_result.metadata or {}).get("scan_name") or input_path.stem)
    register_prediction(
        prediction_id,
        artifact_dir=artifact_dir,
        model_id=inference_result.model_id,
        scan_name=scan_name,
        clinical_report_path=clinical_report if clinical_report.is_file() else None,
        framework=inference_result.framework,
    )

    existing = list_existing_artifacts(artifact_dir)
    download_urls = {name: f"/api/v1/artifacts/{prediction_id}/{name}" for name in existing}

    clinical_payload = ClinicalResponse(
        severity_status=clinical_result.severity.status,
        severity_tier=clinical_result.severity.tier,
        hemorrhage_detected=clinical_result.severity.hemorrhage_detected,
        recommendations=list(clinical_result.recommendations),
        limitations=list(clinical_result.limitations),
        disclaimer=clinical_result.summary.disclaimer,
        severity=json_safe(clinical_result.severity.to_dict()),
        summary=json_safe(clinical_result.summary.to_dict()),
        clinical_report_path=str(clinical_report) if clinical_report.is_file() else None,
    )

    return PredictResponse(
        prediction_id=prediction_id,
        model_id=inference_result.model_id,
        framework=inference_result.framework,
        category=model.category,
        scan_name=scan_name,
        artifact_dir=str(artifact_dir),
        volumes=json_safe(inference_result.volumes),
        confidence=json_safe(inference_result.confidence),
        clinical=clinical_payload,
        artifacts={name: str(path) for name, path in existing.items()},
        download_urls=download_urls,
        report_url=f"/api/v1/report/{prediction_id}",
        artifacts_url=f"/api/v1/artifacts/{prediction_id}",
        metadata={
            "experiment_id": model.experiment_id,
            "checkpoint_path": (inference_result.metadata or {}).get("checkpoint_path"),
            "device": (inference_result.metadata or {}).get("device"),
            "processing_time_sec": (inference_result.metadata or {}).get("processing_time_sec"),
            "capabilities": model.capabilities.as_dict(),
            "cache_hit": False,
        },
    )
