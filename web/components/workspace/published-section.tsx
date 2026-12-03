"use client";

import { animated, useSpring } from "@react-spring/web";

import { MetricInfo } from "@/components/ui/metric-info";
import { METRIC_TOOLTIPS } from "@/content/explainers";
import { type Figure, formatDuration, PUBLISHED_MODELS, TRAINING_SET } from "@/content/registry";
import { formatScore } from "@/lib/format";
import { restrained } from "@/lib/motion/physics";
import { cn } from "@/lib/utils";

const AXIS_MAX = 0.6;
const TICKS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6];

function Value({ figure }: { figure: Figure }) {
  if (figure.cohort === "not-scored") {
    return <span className="text-muted-foreground">{figure.display}</span>;
  }
  return (
    <span className="tabular">
      {figure.display}
      {figure.cohort === "readme-only" ? (
        <sup className="ml-0.5 text-primary" aria-label="README figure, not in the experiment registry">
          †
        </sup>
      ) : null}
    </span>
  );
}

function ScoreMark({ name, value, index }: { name: string; value: number; index: number }) {
  const springs = useSpring({
    from: { opacity: 0, x: -10 },
    to: { opacity: 1, x: 0 },
    delay: index * 60,
    config: restrained,
  });
  return (
    <>
      <div
        aria-hidden
        className="absolute h-px bg-border-strong"
        style={{ width: `${(value / AXIS_MAX) * 100}%` }}
      />
      <animated.div
        className="absolute flex items-center"
        style={{
          left: `${(value / AXIS_MAX) * 100}%`,
          opacity: springs.opacity,
          transform: springs.x.to((x) => `translate3d(${x}px, 0, 0)`),
        }}
      >
        <span className="-ml-1.5 size-3 rounded-full border-2 border-surface bg-primary" />
        <span className="ml-2 whitespace-nowrap text-xs">
          <span className="font-medium">{name}</span>{" "}
          <span className="text-muted-foreground tabular">{formatScore(value)}</span>
        </span>
      </animated.div>
    </>
  );
}

function DotRow({
  label,
  hint,
  points,
}: {
  label: string;
  hint: string;
  points: { id: string; name: string; value: number | null }[];
}) {
  return (
    <div>
      <p className="text-sm font-medium">{label}</p>
      <p className="text-xs text-muted-foreground">{hint}</p>
      <div className="relative mt-3" style={{ height: `${points.length * 1.75}rem` }}>
        {TICKS.map((t) => (
          <div
            key={t}
            aria-hidden
            className="absolute inset-y-0 border-l border-dashed border-border"
            style={{ left: `${(t / AXIS_MAX) * 100}%` }}
          />
        ))}
        {points.map((point, i) => (
          <div key={point.id} className="absolute inset-x-0 flex h-7 items-center" style={{ top: `${i * 1.75}rem` }}>
            {point.value == null ? (
              <span className="relative z-10 bg-surface pr-2 text-xs text-muted-foreground">
                {point.name}: not reported
              </span>
            ) : (
              <ScoreMark name={point.name} value={point.value} index={i} />
            )}
          </div>
        ))}
      </div>
      <div className="relative mt-1 h-4 text-[11px] text-muted-foreground tabular" aria-hidden>
        {TICKS.map((t) => (
          <span key={t} className="absolute -translate-x-1/2" style={{ left: `${(t / AXIS_MAX) * 100}%` }}>
            {t.toFixed(1)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function PublishedSection() {
  const ssl = PUBLISHED_MODELS.find((m) => m.trainingEmaDice);

  return (
    <section id="published" className="scroll-mt-28 border-t border-border bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div>
            <h2 className="text-3xl">Published Results</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              The models were trained on {TRAINING_SET.cases} labeled scans. Metric: pooled macro Dice over classes 1–5 (EDH, SDH, SAH, IPH, IVH).
            </p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Epidural hemorrhage is the weak class for every model that reports it. These figures are not a score of the scan you upload.
            </p>
          </div>

          <div className="grid gap-8">
            <DotRow
              label="Macro Dice"
              hint="Higher is better. Mean overlap across the five subtypes."
              points={PUBLISHED_MODELS.map((m) => ({ id: m.id, name: m.name, value: m.macroDice.value }))}
            />
            <DotRow
              label="EDH Dice"
              hint="Overlap on epidural hemorrhage alone."
              points={PUBLISHED_MODELS.map((m) => ({ id: m.id, name: m.name, value: m.edhDice.value }))}
            />
          </div>
        </div>

        <div className="mt-12 overflow-x-auto rounded-lg border border-border bg-background">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Published metrics for each model</caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="px-4 py-3 font-medium">
                  <span className="inline-flex items-center gap-1">
                    Macro Dice <MetricInfo label="Dice" explanation={METRIC_TOOLTIPS.dice} />
                  </span>
                </th>
                <th className="px-4 py-3 font-medium">
                  <span className="inline-flex items-center gap-1">
                    IoU <MetricInfo label="IoU" explanation={METRIC_TOOLTIPS.iou} />
                  </span>
                </th>
                <th className="px-4 py-3 font-medium">
                  <span className="inline-flex items-center gap-1">
                    Volume error <MetricInfo label="Volume error" explanation={METRIC_TOOLTIPS.volume_error} />
                  </span>
                </th>
                <th className="px-4 py-3 font-medium">EDH Dice</th>
                <th className="px-4 py-3 font-medium">CPU time per scan</th>
              </tr>
            </thead>
            <tbody>
              {PUBLISHED_MODELS.map((m) => (
                <tr key={m.id} className="border-b border-border last:border-b-0 align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-muted-foreground">{m.architecture}</p>
                  </td>
                  <td className={cn("px-4 py-3", m.id === "nnunet_ssl_2fold" && "font-semibold")}>
                    <Value figure={m.macroDice} />
                  </td>
                  <td className="px-4 py-3">
                    <Value figure={m.iou} />
                  </td>
                  <td className="px-4 py-3">
                    <Value figure={m.volumeErrorMl} />
                  </td>
                  <td className="px-4 py-3">
                    <Value figure={m.edhDice} />
                  </td>
                  <td className="px-4 py-3 text-muted-foreground tabular">
                    {formatDuration(m.expectedCpuSeconds.low)}–{formatDuration(m.expectedCpuSeconds.high)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="space-y-1 border-t border-border px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            <p>The models were trained on {TRAINING_SET.cases} labeled scans. Values below are the published figures, unless marked.</p>
            <p>
              <span className="text-primary">†</span> README figure; not in the experiment registry.
            </p>
            {ssl?.trainingEmaDice ? (
              <p>
                {ssl.name}: {ssl.trainingEmaDice.display} is the training EMA of validation Dice, not the published Dice.
                The published Dice is {ssl.macroDice.display}.
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
