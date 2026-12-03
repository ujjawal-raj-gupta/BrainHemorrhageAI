import { toast } from "sonner";

import { publishedModel } from "@/content/registry";
import { modelIdForMode, mapPredictToResult } from "@/features/workspace/map-predict-result";
import { ApiError } from "@/lib/api";
import { runModel } from "@/lib/api/jobs";
import { fetchOverlayBlobUrl } from "@/lib/api/predict";
import { renderAxialPreview } from "@/lib/nifti/render-axial-slice";
import { type ModelResult, useWorkspaceStore } from "@/stores/workspace-store";
import type { JobResponse } from "@/types/predict";

let timer: ReturnType<typeof setInterval> | null = null;
let aborted = false;
let active: { index: number; start: number } | null = null;
let onComplete: (() => void) | null = null;

export function setRunCompleteHandler(handler: (() => void) | null) {
  onComplete = handler;
}

function clearTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}

function toRunStages(job: JobResponse) {
  return job.stages.map((stage) => ({
    stage: stage.stage,
    label: stage.label,
    seconds: stage.seconds,
    done: stage.ended_at != null,
  }));
}

export function isRunLive() {
  return timer != null;
}

export function startRun() {
  const store = useWorkspaceStore.getState();
  const file = store.file;
  if (!file || timer) return;

  const modelIds = modelIdForMode(store.mode, store.comparePreset);
  aborted = false;
  active = null;
  clearTimer();
  store.setError(null);
  store.clearResults();
  store.setPhase("running");
  store.setElapsedMs(0);
  store.setRuns(modelIds.map((modelId) => ({
    modelId,
    status: "waiting" as const,
    stage: null,
    stages: [],
    elapsedSec: 0,
    stagesReported: true,
    error: null,
  })));

  const started = Date.now();
  timer = setInterval(() => {
    const now = Date.now();
    const { setElapsedMs, updateRun } = useWorkspaceStore.getState();
    setElapsedMs(now - started);
    if (active) updateRun(active.index, { elapsedSec: (now - active.start) / 1000 });
  }, 250);

  active = { index: 0, start: started };
  useWorkspaceStore.getState().updateRun(0, { status: "running" });
  void execute(file, modelIds, started);
}

async function execute(file: File, modelIds: string[], started: number) {
  const { setOriginalPreviewUrl, updateRun, setElapsedMs, setResults, setError } = useWorkspaceStore.getState();
  let previewUrl: string | null = null;
  try {
    previewUrl = (await renderAxialPreview(file, 0.55)).dataUrl;
    setOriginalPreviewUrl(previewUrl);
  } catch {
    setOriginalPreviewUrl(null);
  }

  const collected: ModelResult[] = [];
  try {
    for (let index = 0; index < modelIds.length; index++) {
      if (aborted) return;
      active = { index, start: index === 0 ? started : Date.now() };
      useWorkspaceStore.getState().updateRun(index, {
        status: "running",
        elapsedSec: index === 0 ? (Date.now() - started) / 1000 : 0,
      });
      const model = publishedModel(modelIds[index]);
      const outcome = await runModel(file, modelIds[index], {
        pollMs: (model?.expectedCpuSeconds.high ?? 60) > 60 ? 2000 : 750,
        isCancelled: () => aborted,
        onJob: (job) => updateRun(index, { stage: job.stage, stages: toRunStages(job) }),
        onFallback: () => updateRun(index, { stagesReported: false }),
      });
      if (!outcome) return;
      const mapped = mapPredictToResult(outcome.response);
      mapped.originalSrc = previewUrl;
      try {
        const overlays = await fetchOverlayBlobUrl(outcome.response.download_urls);
        if (overlays.overlayUrl) mapped.overlaySrc = overlays.overlayUrl;
        if (overlays.overlay3dUrl) mapped.overlay3dSrc = overlays.overlay3dUrl;
      } catch (error) {
        toast.message("Overlay image could not be loaded", {
          description: error instanceof Error ? error.message : undefined,
        });
      }
      collected.push(mapped);
      updateRun(index, {
        status: "done",
        stage: "complete",
        elapsedSec: (Date.now() - active.start) / 1000,
      });
    }
    active = null;
    clearTimer();
    setElapsedMs(Date.now() - started);
    setResults(collected);
    toast.success(collected.length > 1 ? `${collected.length} models finished` : "Segmentation finished");
    onComplete?.();
  } catch (error) {
    const message = error instanceof ApiError ? error.message : error instanceof Error ? error.message : "The run failed.";
    if (active) updateRun(active.index, { status: "failed", error: message });
    active = null;
    clearTimer();
    setElapsedMs(Date.now() - started);
    setError(message);
    if (collected.length) {
      setResults(collected);
      onComplete?.();
    }
    toast.error("Run failed", { description: `${message} Check the file and run it again.` });
  }
}
