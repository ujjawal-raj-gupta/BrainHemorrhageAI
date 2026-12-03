"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { COHORT_LABEL, formatDuration, publishedModel, PUBLISHED_MODELS } from "@/content/registry";
import { API_MODEL_IDS, COMPARE_PRESETS, type ComparePresetId } from "@/features/workspace/compare-presets";
import { modelIdForMode } from "@/features/workspace/map-predict-result";
import { formatSeconds } from "@/lib/format";
import { type ModelMode, useWorkspaceStore } from "@/stores/workspace-store";
import { startRun } from "@/components/site/start-run";

const MODE_FOR: Record<string, ModelMode> = {
  [API_MODEL_IDS.monai]: "monai",
  [API_MODEL_IDS.nnunet]: "nnunet",
  [API_MODEL_IDS.ssl]: "ssl",
  [API_MODEL_IDS.semi]: "semi",
};

export function Workspace() {
  const file = useWorkspaceStore((s) => s.file);
  const fileName = useWorkspaceStore((s) => s.fileName);
  const mode = useWorkspaceStore((s) => s.mode);
  const comparePreset = useWorkspaceStore((s) => s.comparePreset);
  const phase = useWorkspaceStore((s) => s.phase);
  const runs = useWorkspaceStore((s) => s.runs);
  const errorMessage = useWorkspaceStore((s) => s.errorMessage);
  const setMode = useWorkspaceStore((s) => s.setMode);
  const setComparePreset = useWorkspaceStore((s) => s.setComparePreset);
  const router = useRouter();
  const modelIds = modelIdForMode(mode, comparePreset);
  const running = phase === "running";

  const run = () => {
    if (!file || running) return;
    startRun();
    router.push("/running");
  };

  return (
    <div>
      <div className="bp-rows" role="radiogroup" aria-label="Model">
        {PUBLISHED_MODELS.map((model, index) => {
          const value = MODE_FOR[model.id];
          const checked = mode === value;
          return (
            <button
              key={model.id}
              type="button"
              role="radio"
              aria-checked={checked}
              disabled={running}
              onClick={() => setMode(value)}
              className="bp-row"
              style={{ width: "100%", textAlign: "left", background: "transparent", cursor: "pointer", color: "inherit", borderLeft: 0, borderRight: 0, borderTop: 0 }}
            >
              <span className="bp-caption" style={{ color: checked ? "var(--rust)" : undefined }}>{String(index + 1).padStart(2, "0")}</span>
              <span>
                <span style={{ display: "block", fontSize: 21, letterSpacing: "-0.01em" }}>{model.name}</span>
                <span className="bp-small">{model.summary}</span>
              </span>
              <span className="bp-caption" style={{ textAlign: "right" }}>
                Dice {model.macroDice.display}
                <br />
                {COHORT_LABEL[model.macroDice.cohort]}
                {model.trainingEmaDice ? <><br />{model.trainingEmaDice.display} training EMA, not the published Dice</> : null}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={mode === "compare"}
          disabled={running}
          onClick={() => setMode("compare")}
          className="bp-row"
          style={{ width: "100%", textAlign: "left", background: "transparent", cursor: "pointer", color: "inherit", borderLeft: 0, borderRight: 0, borderTop: 0 }}
        >
          <span className="bp-caption" style={{ color: mode === "compare" ? "var(--rust)" : undefined }}>05</span>
          <span>
            <span style={{ display: "block", fontSize: 21 }}>Compare several models</span>
            <span className="bp-small">Runs them one after another on the same scan.</span>
          </span>
          <span />
        </button>
      </div>

      {mode === "compare" ? (
        <label className="bp-caption" style={{ display: "block", marginTop: 24 }}>
          Models to compare
          <select
            className="bp-select"
            name="compare-preset"
            autoComplete="off"
            value={comparePreset}
            disabled={running}
            onChange={(event) => setComparePreset(event.target.value as ComparePresetId)}
          >
            {COMPARE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>{preset.label}</option>
            ))}
          </select>
        </label>
      ) : null}

      <div className="bp-row" style={{ marginTop: 32 }}>
        <span className="bp-caption" style={{ color: file ? undefined : "var(--rust)" }}>{file ? "Volume" : "No volume"}</span>
        <span>{fileName ?? "Upload a NIfTI file before this run can start."}</span>
        <Link className="bp-link" href="/upload">{file ? "Change file" : "Upload a scan"} →</Link>
      </div>
      {errorMessage ? <p className="bp-alert" role="alert">{errorMessage}</p> : null}

      <div style={{ display: "flex", gap: 24, alignItems: "center", marginTop: 32, flexWrap: "wrap" }}>
        <button type="button" className="bp-fill" disabled={!file || running} aria-busy={running} onClick={run}>
          {running ? "Running…" : "Run the model"}
        </button>
        <p className="bp-small" style={{ maxWidth: 420 }}>
          {file
            ? `Expected ${formatDuration(modelIds.reduce((sum, id) => sum + (publishedModel(id)?.expectedCpuSeconds.low ?? 0), 0))} to ${formatDuration(modelIds.reduce((sum, id) => sum + (publishedModel(id)?.expectedCpuSeconds.high ?? 0), 0))} on the recorded CPU timings. Keep this tab open.`
            : "Choose a CT volume first."}
        </p>
      </div>

      <div id="run-trace" aria-live="polite" style={{ marginTop: 48 }}>
        <p className="bp-caption">Run trace</p>
        {runs.length === 0 ? (
          <p className="bp-small">Nothing has run yet. Stages appear here as the server works.</p>
        ) : (
          <div className="bp-rows">
            {runs.map((runState) => (
              <div key={runState.modelId} className="bp-row">
                <span className="bp-caption" style={{ color: runState.status === "running" ? "var(--rust)" : undefined }}>{runState.status}</span>
                <span>{publishedModel(runState.modelId)?.name ?? runState.modelId}{runState.stage ? ` · ${runState.stage.replaceAll("_", " ")}` : ""}</span>
                <span className="bp-caption">{formatSeconds(runState.elapsedSec)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
