"""Contract for the observable prediction job queue (POST /predict/jobs, GET /jobs/{id})."""

from __future__ import annotations

import sys
import time
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

fastapi = pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402

from api.v1 import dependencies  # noqa: E402
from api.v1.jobs import JobManager, get_job_manager  # noqa: E402
from api.v1.routers import inference as inference_router  # noqa: E402
from api.v1.schemas.response import ClinicalResponse, PredictResponse  # noqa: E402


def _wait(manager: JobManager, job_id: str, timeout: float = 5.0) -> dict:
    deadline = time.time() + timeout
    while time.time() < deadline:
        snapshot = manager.snapshot(manager.get(job_id))
        if snapshot["status"] in ("complete", "failed"):
            return snapshot
        time.sleep(0.01)
    raise AssertionError("job did not finish")


def test_job_reports_each_stage_in_order_and_returns_the_result() -> None:
    manager = JobManager()

    def work(on_stage):
        for stage in ("loading_model", "running_model", "clinical_summary"):
            on_stage(stage)
        return {"ok": True}

    job = manager.submit(model_id="monai_best30h", scan_name="ct.nii.gz", work=work)
    snapshot = _wait(manager, job.job_id)
    assert snapshot["status"] == "complete"
    assert [s["stage"] for s in snapshot["stages"]] == [
        "queued",
        "loading_model",
        "running_model",
        "clinical_summary",
        "complete",
    ]
    assert all(s["ended_at"] is not None for s in snapshot["stages"])
    assert snapshot["result"] == {"ok": True}


def test_failed_job_names_the_stage_it_failed_in() -> None:
    manager = JobManager()

    def work(on_stage):
        on_stage("loading_model")
        on_stage("running_model")
        raise RuntimeError("out of memory")

    job = manager.submit(model_id="nnunet_fold0", scan_name="ct.nii", work=work)
    snapshot = _wait(manager, job.job_id)
    assert snapshot["status"] == "failed"
    assert snapshot["stage"] == "running_model"
    assert "segmenting" in snapshot["error"] and "out of memory" in snapshot["error"]
    assert snapshot["result"] is None


def _fake_response(model_id: str) -> PredictResponse:
    return PredictResponse(
        prediction_id="p1",
        model_id=model_id,
        framework="monai",
        scan_name="ct",
        artifact_dir="x",
        volumes={"total_volume_ml": 1.0},
        confidence={},
        clinical=ClinicalResponse(severity_status="ok", hemorrhage_detected=True, disclaimer="research only"),
        artifacts={},
        download_urls={},
        report_url="/r",
        artifacts_url="/a",
    )


@pytest.fixture()
def client(monkeypatch, tmp_path):
    from api.v1.app import create_app

    manager = JobManager()

    def fake_run_prediction(*, model, on_stage=None, **_kwargs):
        for stage in ("loading_model", "running_model", "clinical_summary"):
            if on_stage:
                on_stage(stage)
        return _fake_response(model.model_id)

    monkeypatch.setattr(inference_router, "run_prediction", fake_run_prediction)
    monkeypatch.setattr(
        inference_router,
        "stage_uploads",
        lambda *_args, **_kwargs: (tmp_path, tmp_path / "ct.nii.gz", None),
    )
    app = create_app()
    app.dependency_overrides[get_job_manager] = lambda: manager
    app.dependency_overrides[dependencies.get_inference_pipeline] = lambda: object()
    app.dependency_overrides[dependencies.get_clinical_pipeline] = lambda: object()
    return TestClient(app), manager


def test_job_endpoints_queue_then_return_the_predict_payload(client) -> None:
    http, _manager = client
    created = http.post(
        "/api/v1/predict/jobs",
        files={"file": ("ct.nii.gz", b"not-empty", "application/gzip")},
        data={"model_id": "monai_best30h"},
    )
    assert created.status_code == 202
    job_id = created.json()["job_id"]
    deadline = time.time() + 5
    body = {}
    while time.time() < deadline:
        body = http.get(f"/api/v1/jobs/{job_id}").json()
        if body["status"] == "complete":
            break
        time.sleep(0.01)
    assert body["status"] == "complete"
    assert body["result"]["model_id"] == "monai_best30h"
    assert body["stages"][-1]["stage"] == "complete"


def test_job_endpoint_rejects_non_nifti_and_unknown_jobs(client) -> None:
    http, _manager = client
    bad = http.post("/api/v1/predict/jobs", files={"file": ("scan.dcm", b"x", "application/octet-stream")})
    assert bad.status_code == 400
    assert http.get("/api/v1/jobs/does-not-exist").status_code == 404
