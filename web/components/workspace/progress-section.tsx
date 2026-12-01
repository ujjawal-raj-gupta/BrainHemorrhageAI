"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, CircleAlert } from "lucide-react";

import { formatDuration, publishedModel } from "@/content/registry";
import { type ModelRun, useWorkspaceStore } from "@/stores/workspace-store";
import { cn } from "@/lib/utils";

const RAIL = [
  { stage: "queued", label: "Queued" },
  { stage: "loading_model", label: "Load weights" },
  { stage: "running_model", label: "Segment" },
  { stage: "clinical_summary", label: "Volumes" },
] as const;

function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function TimeBar({ run }: { run: ModelRun }) {
  const model = publishedModel(run.modelId);
  if (!model) return null;
  const { low, high } = model.expectedCpuSeconds;
  const span = Math.max(high * 1.25, run.elapsedSec * 1.08);
  const pct = (v: number) => `${Math.min(100, (v / span) * 100)}%`;
  const over = run.elapsedSec > high;

  return (
    <div>
      <div className="relative h-2 overflow-hidden rounded-full bg-surface-muted">
        <motion.div
          aria-hidden
          className="absolute inset-y-0 bg-primary/15"
          animate={{ left: pct(low), width: `calc(${pct(high)} - ${pct(low)})` }}
          transition={{ duration: 0.4 }}
        />
        <motion.div
          className={cn(
            "absolute inset-y-0 left-0 rounded-full",
            run.status === "failed" ? "bg-danger" : over ? "bg-warning" : "bg-primary",
          )}
          initial={false}
          animate={{ width: pct(run.elapsedSec) }}
          transition={{ duration: 0.25, ease: "linear" }}
        />
      </div>
      <p className="mt-1.5 flex justify-between text-[11px] text-muted-foreground tabular">
        <span>
          {clock(run.elapsedSec)} elapsed
          {over && run.status === "running" ? ", longer than the registry timing" : ""}
        </span>
        <span>expected {formatDuration(low)}–{formatDuration(high)}</span>
      </p>
    </div>
  );
}

function StageRail({ run }: { run: ModelRun }) {
  if (!run.stagesReported) {
    return (
      <p className="text-xs text-muted-foreground">
        This API version has no job endpoint, so stages are not reported. The request is still running.
      </p>
    );
  }
  const activeIndex = RAIL.findIndex((s) => s.stage === run.stage);
  const finished = run.status === "done";

  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Stages">
      {RAIL.map((step, index) => {
        const record = run.stages.find((s) => s.stage === step.stage);
        const done = finished || Boolean(record?.done) || (activeIndex >= 0 && index < activeIndex);
        const current = run.status === "running" && step.stage === run.stage;
        return (
          <li key={step.stage} className="min-w-0">
            <div className="relative h-1 overflow-hidden rounded-full bg-surface-muted">
              <motion.div
                className="absolute inset-0 origin-left bg-primary"
                initial={false}
                animate={{ scaleX: done ? 1 : 0 }}
                transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
              />
              {current ? <div className="absolute inset-y-0 w-2/5 animate-stage-sweep bg-primary/70" /> : null}
            </div>
            <p
              className={cn(
                "mt-1.5 truncate text-[11px]",
                current ? "font-medium text-foreground" : done ? "text-foreground" : "text-muted-foreground",
              )}
              aria-current={current ? "step" : undefined}
            >
              {step.label}
            </p>
            <p className="text-[11px] text-muted-foreground tabular">
              {done && record ? formatDuration(record.seconds) : current ? "now" : "\u00a0"}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function RunRow({ run }: { run: ModelRun }) {
  const model = publishedModel(run.modelId);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: run.status === "waiting" ? 0.55 : 1, y: 0 }}
      className="border-b border-border px-4 py-4 last:border-b-0"
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">{model?.name ?? run.modelId}</p>
        <span
          className={cn(
            "inline-flex items-center gap-1 text-xs",
            run.status === "done" && "text-success",
            run.status === "failed" && "text-danger",
            run.status === "running" && "text-primary",
            run.status === "waiting" && "text-muted-foreground",
          )}
        >
          {run.status === "done" ? <Check className="size-3.5" /> : null}
          {run.status === "failed" ? <CircleAlert className="size-3.5" /> : null}
          {run.status === "waiting"
            ? "Waiting"
            : run.status === "running"
              ? "Running"
              : run.status === "done"
                ? `Done in ${formatDuration(run.elapsedSec)}`
                : "Failed"}
        </span>
      </div>
      {run.status === "waiting" ? null : (
        <div className="space-y-3">
          <StageRail run={run} />
          <TimeBar run={run} />
          {run.error ? (
            <p className="rounded-md bg-danger/10 px-3 py-2 text-xs text-danger" role="alert">
              {run.error}
            </p>
          ) : null}
        </div>
      )}
    </motion.li>
  );
}

export function ProgressSection() {
  const runs = useWorkspaceStore((s) => s.runs);
  const phase = useWorkspaceStore((s) => s.phase);
  const elapsedMs = useWorkspaceStore((s) => s.elapsedMs);
  const errorMessage = useWorkspaceStore((s) => s.errorMessage);

  return (
    <div id="run-trace" className="scroll-mt-28" aria-live="polite">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="font-sans text-[0.95rem] font-semibold tracking-normal">Run trace</h3>
        {runs.length ? (
          <span className="text-xs text-muted-foreground tabular">total {clock(elapsedMs / 1000)}</span>
        ) : null}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {runs.length === 0 ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="rounded-lg border border-dashed border-border-strong px-5 py-8 text-sm text-muted-foreground"
          >
            <p className="font-medium text-foreground">Nothing has run yet.</p>
            <p className="mt-1">
              Each model reports its stage here as the server works: queued, loading weights, segmenting, and
              computing volumes. The bar compares elapsed time with the CPU timing recorded in the model
              registry.
            </p>
          </motion.div>
        ) : (
          <motion.ol
            key="runs"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="overflow-hidden rounded-lg border border-border bg-surface"
          >
            {runs.map((run) => (
              <RunRow key={run.modelId} run={run} />
            ))}
          </motion.ol>
        )}
      </AnimatePresence>
      {phase === "error" && errorMessage && !runs.some((r) => r.error) ? (
        <p className="mt-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
