"""In-process prediction job queue with observable stages.

One worker thread runs jobs in order, so two CPU-bound models never compete
for the same cores. Jobs live in memory; a restart drops them.
"""

from __future__ import annotations

import logging
import threading
import time
import uuid
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any, Callable

from api.v1.prediction_service import STAGES

logger = logging.getLogger(__name__)

MAX_RETAINED_JOBS = 100
STAGE_LABELS = dict(STAGES)


@dataclass
class StageEvent:
    stage: str
    started_at: float
    ended_at: float | None = None


@dataclass
class Job:
    job_id: str
    model_id: str
    scan_name: str
    created_at: float
    status: str = "queued"
    stage: str = "queued"
    started_at: float | None = None
    finished_at: float | None = None
    stages: list[StageEvent] = field(default_factory=list)
    result: Any = None
    error: str | None = None


class JobManager:
    def __init__(self) -> None:
        self._jobs: "OrderedDict[str, Job]" = OrderedDict()
        self._lock = threading.Lock()
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="predict-job")

    def submit(self, *, model_id: str, scan_name: str, work: Callable[[Callable[[str], None]], Any]) -> Job:
        now = time.time()
        job = Job(
            job_id=uuid.uuid4().hex,
            model_id=model_id,
            scan_name=scan_name,
            created_at=now,
            stages=[StageEvent("queued", now)],
        )
        with self._lock:
            self._jobs[job.job_id] = job
            while len(self._jobs) > MAX_RETAINED_JOBS:
                oldest_id, oldest = next(iter(self._jobs.items()))
                if oldest.status in ("queued", "running"):
                    break
                self._jobs.pop(oldest_id)
        self._executor.submit(self._run, job, work)
        return job

    def _set_stage(self, job: Job, stage: str) -> None:
        now = time.time()
        with self._lock:
            if job.stages and job.stages[-1].ended_at is None:
                job.stages[-1].ended_at = now
            job.stages.append(StageEvent(stage, now, now if stage == "complete" else None))
            job.stage = stage

    def _run(self, job: Job, work: Callable[[Callable[[str], None]], Any]) -> None:
        with self._lock:
            job.status = "running"
            job.started_at = time.time()
        try:
            result = work(lambda stage: self._set_stage(job, stage))
        except Exception as error:  # noqa: BLE001
            logger.exception("Prediction job %s failed", job.job_id)
            now = time.time()
            with self._lock:
                if job.stages and job.stages[-1].ended_at is None:
                    job.stages[-1].ended_at = now
                job.status = "failed"
                job.error = f"Prediction failed during {STAGE_LABELS.get(job.stage, job.stage).lower()}: {error}"
                job.finished_at = now
            return
        self._set_stage(job, "complete")
        with self._lock:
            job.status = "complete"
            job.result = result
            job.finished_at = time.time()

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def queue_position(self, job_id: str) -> int:
        with self._lock:
            waiting = [j.job_id for j in self._jobs.values() if j.status == "queued"]
        return waiting.index(job_id) + 1 if job_id in waiting else 0

    def snapshot(self, job: Job) -> dict[str, Any]:
        now = time.time()
        with self._lock:
            return {
                "job_id": job.job_id,
                "model_id": job.model_id,
                "scan_name": job.scan_name,
                "status": job.status,
                "stage": job.stage,
                "stage_label": STAGE_LABELS.get(job.stage, job.stage),
                "stages": [
                    {
                        "stage": event.stage,
                        "label": STAGE_LABELS.get(event.stage, event.stage),
                        "started_at": event.started_at,
                        "ended_at": event.ended_at,
                        "seconds": round((event.ended_at or now) - event.started_at, 2),
                    }
                    for event in job.stages
                ],
                "created_at": job.created_at,
                "started_at": job.started_at,
                "finished_at": job.finished_at,
                "elapsed_sec": round((job.finished_at or now) - job.created_at, 2),
                "error": job.error,
                "result": job.result,
            }


_manager: JobManager | None = None
_manager_lock = threading.Lock()


def get_job_manager() -> JobManager:
    global _manager
    if _manager is None:
        with _manager_lock:
            if _manager is None:
                _manager = JobManager()
    return _manager
