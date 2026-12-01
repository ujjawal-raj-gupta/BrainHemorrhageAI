"""Prediction endpoints — synchronous ``/predict`` plus an observable job queue."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from api.v1.dependencies import (
    get_clinical_pipeline,
    get_inference_pipeline,
    get_model_registry,
    new_prediction_id,
)
from api.v1.jobs import JobManager, get_job_manager
from api.v1.prediction_service import STAGES, run_prediction, stage_uploads
from api.v1.schemas.response import JobResponse, PredictResponse
from clinical.clinical_pipeline import ClinicalPipeline
from deployment.inference.pipeline import UnifiedInferencePipeline
from deployment.model_registry import ModelRecord, ModelRegistry

logger = logging.getLogger(__name__)

router = APIRouter(tags=["inference"])


def _validate_nifti_filename(filename: str) -> None:
    lower = filename.lower()
    if not (lower.endswith(".nii") or lower.endswith(".nii.gz")):
        raise HTTPException(status_code=400, detail="Only .nii or .nii.gz files are supported.")


async def _read_inputs(
    file: UploadFile,
    mask: UploadFile | None,
) -> tuple[str, bytes, str | None, bytes | None]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Uploaded CT filename is required.")
    _validate_nifti_filename(file.filename)
    ct_bytes = await file.read()
    if not ct_bytes:
        raise HTTPException(status_code=400, detail="Uploaded CT file is empty.")
    mask_name: str | None = None
    mask_bytes: bytes | None = None
    if mask is not None and mask.filename:
        _validate_nifti_filename(mask.filename)
        mask_bytes = await mask.read() or None
        mask_name = mask.filename if mask_bytes else None
    return file.filename, ct_bytes, mask_name, mask_bytes


def _resolve_model(registry: ModelRegistry, model_id: str | None) -> ModelRecord:
    resolved_id = model_id.strip() if model_id and model_id.strip() else None
    try:
        return registry.get(resolved_id) if resolved_id else registry.get_default()
    except KeyError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@router.post("/predict", response_model=PredictResponse)
async def predict(
    file: UploadFile = File(..., description="CT volume (.nii / .nii.gz)"),
    model_id: str | None = Form(default=None),
    mask: UploadFile | None = File(default=None),
    registry: ModelRegistry = Depends(get_model_registry),
    inference: UnifiedInferencePipeline = Depends(get_inference_pipeline),
    clinical: ClinicalPipeline = Depends(get_clinical_pipeline),
) -> PredictResponse:
    ct_name, ct_bytes, mask_name, mask_bytes = await _read_inputs(file, mask)
    model = _resolve_model(registry, model_id)
    prediction_id = new_prediction_id()
    artifact_dir, input_path, mask_path = stage_uploads(prediction_id, ct_name, ct_bytes, mask_name, mask_bytes)
    try:
        return run_prediction(
            prediction_id=prediction_id,
            model=model,
            input_path=input_path,
            mask_path=mask_path,
            artifact_dir=artifact_dir,
            inference=inference,
            clinical=clinical,
        )
    except FileNotFoundError as error:
        raise HTTPException(status_code=500, detail=str(error)) from error
    except Exception as error:
        logger.exception("API v1 prediction failed")
        raise HTTPException(status_code=500, detail=f"Prediction failed: {error}") from error


@router.post("/predict/jobs", response_model=JobResponse, status_code=202)
async def create_prediction_job(
    file: UploadFile = File(..., description="CT volume (.nii / .nii.gz)"),
    model_id: str | None = Form(default=None),
    mask: UploadFile | None = File(default=None),
    registry: ModelRegistry = Depends(get_model_registry),
    inference: UnifiedInferencePipeline = Depends(get_inference_pipeline),
    clinical: ClinicalPipeline = Depends(get_clinical_pipeline),
    jobs: JobManager = Depends(get_job_manager),
) -> JobResponse:
    """Queue a prediction and return at once. Poll ``GET /jobs/{job_id}`` for its stage."""
    ct_name, ct_bytes, mask_name, mask_bytes = await _read_inputs(file, mask)
    model = _resolve_model(registry, model_id)
    prediction_id = new_prediction_id()
    artifact_dir, input_path, mask_path = stage_uploads(prediction_id, ct_name, ct_bytes, mask_name, mask_bytes)

    def work(on_stage):
        return run_prediction(
            prediction_id=prediction_id,
            model=model,
            input_path=input_path,
            mask_path=mask_path,
            artifact_dir=artifact_dir,
            inference=inference,
            clinical=clinical,
            on_stage=on_stage,
        )

    job = jobs.submit(model_id=model.model_id, scan_name=ct_name, work=work)
    return JobResponse(**jobs.snapshot(job), queue_position=jobs.queue_position(job.job_id))


@router.get("/jobs/{job_id}", response_model=JobResponse)
def get_prediction_job(job_id: str, jobs: JobManager = Depends(get_job_manager)) -> JobResponse:
    job = jobs.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail=f"Unknown job '{job_id}'. Jobs are kept in memory and reset when the API restarts.")
    return JobResponse(**jobs.snapshot(job), queue_position=jobs.queue_position(job_id))


@router.get("/jobs-stages")
def list_job_stages() -> list[dict[str, str]]:
    """The stages a job can report, in order."""
    return [{"stage": stage, "label": label} for stage, label in STAGES]


__all__ = ["router"]
