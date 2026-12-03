"use client";

import { animated, useSpring } from "@react-spring/web";

import { StepHeading } from "@/components/workspace/step-heading";
import { COHORT_LABEL, expectedRangeLabel, PUBLISHED_MODELS } from "@/content/registry";
import { API_MODEL_IDS, COMPARE_PRESETS, type ComparePresetId } from "@/features/workspace/compare-presets";
import { type ModelMode, useWorkspaceStore } from "@/stores/workspace-store";
import { restrained } from "@/lib/motion/physics";
import { cn } from "@/lib/utils";

const MODE_FOR_ID: Record<string, ModelMode> = {
  [API_MODEL_IDS.monai]: "monai",
  [API_MODEL_IDS.nnunet]: "nnunet",
  [API_MODEL_IDS.ssl]: "ssl",
  [API_MODEL_IDS.semi]: "semi",
};

function Radio({ checked }: { checked: boolean }) {
  const springs = useSpring({ scale: checked ? 1 : 0, config: restrained });
  return (
    <span
      aria-hidden
      className={cn(
        "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors",
        checked ? "border-primary" : "border-border-strong",
      )}
    >
      <animated.span
        className="size-2 rounded-full bg-primary"
        style={{ transform: springs.scale.to((scale) => `scale(${scale})`) }}
      />
    </span>
  );
}

export function ModelSelectSection() {
  const mode = useWorkspaceStore((s) => s.mode);
  const setMode = useWorkspaceStore((s) => s.setMode);
  const comparePreset = useWorkspaceStore((s) => s.comparePreset);
  const setComparePreset = useWorkspaceStore((s) => s.setComparePreset);
  const locked = useWorkspaceStore((s) => s.phase === "running");

  return (
    <div id="models" className="scroll-mt-28">
      <StepHeading step={2} title="Choose a Model" done />
      <div role="radiogroup" aria-label="Model" className="overflow-hidden rounded-lg border border-border bg-surface">
        {PUBLISHED_MODELS.map((model) => {
          const value = MODE_FOR_ID[model.id];
          const checked = mode === value;
          return (
            <button
              key={model.id}
              type="button"
              role="radio"
              aria-checked={checked}
              disabled={locked}
              onClick={() => setMode(value)}
              className={cn(
                "relative flex w-full gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-b-0 disabled:cursor-not-allowed disabled:opacity-60",
                checked ? "bg-primary-subtle/60" : "hover:bg-surface-muted/60",
              )}
            >
              {checked ? <span className="absolute inset-y-0 left-0 w-[3px] bg-primary" /> : null}
              <Radio checked={checked} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-sm font-semibold">{model.name}</span>
                  <span className="text-xs text-muted-foreground tabular">{expectedRangeLabel(model)}</span>
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{model.summary}</span>
                <span className="mt-1.5 block text-xs tabular">
                  Dice <span className="font-semibold">{model.macroDice.display}</span>
                  <span className="text-muted-foreground"> · {COHORT_LABEL[model.macroDice.cohort]}</span>
                  {model.trainingEmaDice ? (
                    <span className="block text-muted-foreground">
                      {model.trainingEmaDice.display} is the training EMA, not the published Dice
                    </span>
                  ) : null}
                </span>
              </span>
            </button>
          );
        })}

        <button
          type="button"
          role="radio"
          aria-checked={mode === "compare"}
          disabled={locked}
          onClick={() => setMode("compare")}
          className={cn(
            "relative flex w-full gap-3 px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
            mode === "compare" ? "bg-primary-subtle/60" : "hover:bg-surface-muted/60",
          )}
        >
          {mode === "compare" ? <span className="absolute inset-y-0 left-0 w-[3px] bg-primary" /> : null}
          <Radio checked={mode === "compare"} />
          <span>
            <span className="block text-sm font-semibold">Compare Several Models</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              Runs them one after another on the same scan. Expect the sum of their run times.
            </span>
          </span>
        </button>
      </div>

      {mode === "compare" ? (
        <ComparePicker
          comparePreset={comparePreset}
          locked={locked}
          onChange={setComparePreset}
        />
      ) : null}
    </div>
  );
}

function ComparePicker({
  comparePreset,
  locked,
  onChange,
}: {
  comparePreset: ComparePresetId;
  locked: boolean;
  onChange: (preset: ComparePresetId) => void;
}) {
  const springs = useSpring({ from: { opacity: 0, y: -6 }, to: { opacity: 1, y: 0 }, config: restrained });
  return (
    <animated.div
      style={{ opacity: springs.opacity, transform: springs.y.to((y) => `translate3d(0, ${y}px, 0)`) }}
    >
      <label htmlFor="compare-preset" className="mt-3 block text-xs font-medium">
        Models to Compare
      </label>
      <select
        id="compare-preset"
        name="compare-preset"
        autoComplete="off"
        value={comparePreset}
        disabled={locked}
        onChange={(e) => onChange(e.target.value as ComparePresetId)}
        className="mt-1 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {COMPARE_PRESETS.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.label}
          </option>
        ))}
      </select>
    </animated.div>
  );
}
