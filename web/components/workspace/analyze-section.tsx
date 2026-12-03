"use client";

import { animated } from "@react-spring/web";
import { Play } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";

import { usePressSpring } from "@/components/motion/reveal";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { StepHeading } from "@/components/workspace/step-heading";
import { formatDuration, publishedModel } from "@/content/registry";
import { mapPredictToResult, modelIdForMode } from "@/features/workspace/map-predict-result";
import { ApiError } from "@/lib/api";
import { runModel } from "@/lib/api/jobs";
import { fetchOverlayBlobUrl } from "@/lib/api/predict";
import { renderAxialPreview } from "@/lib/nifti/render-axial-slice";
import { type ModelResult, useWorkspaceStore } from "@/stores/workspace-store";
import type { JobResponse } from "@/types/predict";

function toRunStages(job: JobResponse) {
  return job.stages.map((s) => ({
    stage: s.stage,
    label: s.label,
    seconds: s.seconds,
    done: s.ended_at != null,
  }));
}

function expectedTotal(modelIds: string[]) {
  return modelIds.reduce(
    (acc, id) => {
      const model = publishedModel(id);
      return model
        ? { low: acc.low + model.expectedCpuSeconds.low, high: acc.high + model.expectedCpuSeconds.high }
        : acc;
    },
    { low: 0, high: 0 },
  );
}

export function AnalyzeSection() {
  const file = useWorkspaceStore((s) => s.file);
  const mode = useWorkspaceStore((s) => s.mode);
  const comparePreset = useWorkspaceStore((s) => s.comparePreset);
  const phase = useWorkspaceStore((s) => s.phase);
  const setPhase = useWorkspaceStore((s) => s.setPhase);
  const setElapsedMs = useWorkspaceStore((s) => s.setElapsedMs);
  const setResults = useWorkspaceStore((s) => s.setResults);
  const clearResults = useWorkspaceStore((s) => s.clearResults);
  const setError = useWorkspaceStore((s) => s.setError);
  const setOriginalPreviewUrl = useWorkspaceStore((s) => s.setOriginalPreviewUrl);
  const setRuns = useWorkspaceStore((s) => s.setRuns);
  const updateRun = useWorkspaceStore((s) => s.updateRun);

  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortRef = useRef(false);
  const active = useRef<{ index: number; start: number } | null>(null);

  const clearTick = useCallback(() => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
  }, []);

  useEffect(
    () => () => {
      abortRef.current = true;
      clearTick();
    },
    [clearTick],
  );

  useEffect(() => {
    if (phase !== "running") return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [phase]);

  const press = usePressSpring();

  const modelIds = modelIdForMode(mode, comparePreset);
  const expected = expectedTotal(modelIds);

  const run = async () => {
    if (!file) return;
    abortRef.current = false;
    clearTick();
    setError(null);
    clearResults();
    setPhase("running");
    setElapsedMs(0);
    setRuns(
      modelIds.map((modelId) => ({
        modelId,
        status: "waiting",
        stage: null,
        stages: [],
        elapsedSec: 0,
        stagesReported: true,
        error: null,
      })),
    );

    const start = Date.now();
    tick.current = setInterval(() => {
      const now = Date.now();
      setElapsedMs(now - start);
      if (active.current) updateRun(active.current.index, { elapsedSec: (now - active.current.start) / 1000 });
    }, 250);

    requestAnimationFrame(() =>
      document.getElementById("run-trace")?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    );

    let previewUrl: string | null = null;
    try {
      previewUrl = (await renderAxialPreview(file, 0.55)).dataUrl;
      setOriginalPreviewUrl(previewUrl);
    } catch {
      setOriginalPreviewUrl(null);
    }

    const results: ModelResult[] = [];
    try {
      for (let i = 0; i < modelIds.length; i++) {
        active.current = { index: i, start: Date.now() };
        updateRun(i, { status: "running" });
        const model = publishedModel(modelIds[i]);
        const outcome = await runModel(file, modelIds[i], {
          pollMs: (model?.expectedCpuSeconds.high ?? 60) > 60 ? 2000 : 750,
          isCancelled: () => abortRef.current,
          onJob: (job) => updateRun(i, { stage: job.stage, stages: toRunStages(job) }),
          onFallback: () => updateRun(i, { stagesReported: false }),
        });
        if (!outcome) return;

        const mapped = mapPredictToResult(outcome.response);
        mapped.originalSrc = previewUrl;
        try {
          const { overlayUrl, overlay3dUrl } = await fetchOverlayBlobUrl(outcome.response.download_urls);
          if (overlayUrl) mapped.overlaySrc = overlayUrl;
          if (overlay3dUrl) mapped.overlay3dSrc = overlay3dUrl;
        } catch (overlayErr) {
          toast.message("Overlay image could not be loaded", {
            description: overlayErr instanceof Error ? overlayErr.message : undefined,
          });
        }
        results.push(mapped);
        updateRun(i, {
          status: "done",
          stage: "complete",
          elapsedSec: (Date.now() - active.current.start) / 1000,
        });
      }

      active.current = null;
      clearTick();
      setElapsedMs(Date.now() - start);
      setResults(results);
      toast.success(results.length > 1 ? `${results.length} models finished` : "Segmentation finished");
      requestAnimationFrame(() =>
        document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : err instanceof Error ? err.message : "The run failed.";
      if (active.current) updateRun(active.current.index, { status: "failed", error: message });
      active.current = null;
      clearTick();
      setElapsedMs(Date.now() - start);
      setError(message);
      if (results.length) setResults(results);
      toast.error("Run failed", { description: message });
    }
  };

  const running = phase === "running";
  const label =
    modelIds.length > 1
      ? `Run ${modelIds.length} models`
      : `Run ${publishedModel(modelIds[0])?.name ?? modelIds[0]}`;

  return (
    <div>
      <StepHeading step={3} title="Run" done={phase === "complete"} />
      <div className="rounded-lg border border-border bg-surface px-4 py-4">
        <animated.div style={press.style} className="w-full">
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={!file || running}
            onClick={run}
            aria-busy={running}
            onPointerDown={press.onPointerDown}
            onPointerUp={press.onPointerUp}
            onPointerLeave={press.onPointerLeave}
          >
            <Play className="fill-current" aria-hidden />
            {running ? "Running…" : label}
          </Button>
        </animated.div>
        <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
          {!file
            ? "Choose a CT volume first."
            : `Expected ${formatDuration(expected.low)} to ${formatDuration(expected.high)} on this project's CPU timings. `}
          {file && expected.high > 120 ? "Keep this tab open; the page polls the server for each stage." : null}
        </p>
      </div>
    </div>
  );
}
