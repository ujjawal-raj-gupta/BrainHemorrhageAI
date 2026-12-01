"use client";

import { motion, useReducedMotion } from "framer-motion";

import { MetricInfo } from "@/components/ui/metric-info";
import { COHORT_LABEL, publishedModel, SUBTYPES } from "@/content/registry";
import { METRIC_TOOLTIPS } from "@/content/explainers";
import { type ModelResult, useWorkspaceStore } from "@/stores/workspace-store";
import { cn } from "@/lib/utils";

const COLOR_BY_CODE: Record<string, string> = Object.fromEntries(SUBTYPES.map((s) => [s.code, s.color]));

function Panel({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <figure className={cn("overflow-hidden rounded-lg bg-film ring-1 ring-black/30", className)}>
      <figcaption className="border-b border-white/10 px-3 py-2 text-xs text-film-foreground/80">{title}</figcaption>
      {children}
    </figure>
  );
}

function VolumeBar({ result }: { result: ModelResult }) {
  const reduce = useReducedMotion();
  if (result.subtypeVolumes.length === 0) return null;
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-sm bg-surface-muted" role="img" aria-label="Predicted volume by subtype">
        {result.subtypeVolumes.map((row, i) => (
          <motion.div
            key={row.code}
            className="h-full border-r border-surface last:border-r-0"
            style={{ backgroundColor: COLOR_BY_CODE[row.code] ?? "#888" }}
            initial={reduce ? false : { width: 0 }}
            animate={{ width: `${row.percent}%` }}
            transition={{ duration: 0.6, delay: 0.15 + i * 0.08, ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      </div>
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="py-1.5 font-medium">Subtype</th>
            <th className="py-1.5 text-right font-medium">Volume</th>
            <th className="py-1.5 text-right font-medium">Share</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {result.subtypeVolumes.map((row) => (
            <tr key={row.code} className="border-t border-border">
              <td className="py-2">
                <span className="inline-flex items-center gap-2">
                  <span
                    className="size-2.5 rounded-[2px] ring-1 ring-black/20"
                    style={{ backgroundColor: COLOR_BY_CODE[row.code] ?? "#888" }}
                  />
                  <span className="font-medium">{row.code}</span>
                  <span className="text-muted-foreground">{row.fullName}</span>
                  {row.isPrimary ? <span className="text-xs text-primary">largest</span> : null}
                </span>
              </td>
              <td className="py-2 text-right">{row.volumeMl.toFixed(2)} mL</td>
              <td className="py-2 text-right text-muted-foreground">{row.percent.toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResultCard({ result, originalSrc, index }: { result: ModelResult; originalSrc: string | null; index: number }) {
  const published = publishedModel(result.modelId);
  const ct = originalSrc || result.originalSrc;

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.08 }}
      className="rounded-xl border border-border bg-surface p-5 sm:p-6"
    >
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <h3 className="text-xl">{result.displayName}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {result.hemorrhageDetected === false || result.subtype === "None"
              ? "No hemorrhage predicted on this scan."
              : `Largest predicted subtype: ${result.subtypeFull}.`}
          </p>
        </div>
        {published ? (
          <p className="text-xs text-muted-foreground tabular sm:text-right">
            Published macro Dice {published.macroDice.display}
            <br />
            {COHORT_LABEL[published.macroDice.cohort]}
          </p>
        ) : null}
      </header>

      <div className="mt-5 grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
        <Panel title="Your CT, axial slice at 55% depth">
          <div className="flex aspect-square items-center justify-center">
            {ct ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ct} alt="Uploaded CT, axial slice" className="size-full object-contain" />
            ) : (
              <p className="px-6 text-center text-sm text-film-foreground/70">
                This browser could not decode the volume for a preview. The model run is unaffected.
              </p>
            )}
          </div>
        </Panel>
        <Panel title="Model output on the slice with the most predicted blood">
          <div className="flex min-h-48 items-center justify-center bg-white">
            {result.overlaySrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={result.overlaySrc} alt={`${result.displayName} prediction overlay`} className="h-auto w-full" />
            ) : (
              <p className="px-6 py-10 text-center text-sm text-neutral-600">
                The API returned no overlay image for this run.
              </p>
            )}
          </div>
        </Panel>
      </div>

      {result.overlay3dSrc ? (
        <Panel title="Orthogonal views and maximum-intensity projection" className="mt-3">
          <div className="bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={result.overlay3dSrc} alt={`${result.displayName} orthogonal views`} className="max-h-[420px] w-full object-contain" />
          </div>
        </Panel>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <dl className="grid grid-cols-2 content-start gap-x-4 gap-y-4 lg:grid-cols-1">
          <div>
            <dt className="flex items-center gap-1 text-xs text-muted-foreground">
              Total predicted volume
              <MetricInfo label="Volume" explanation={METRIC_TOOLTIPS.volume} />
            </dt>
            <dd className="mt-0.5 text-2xl font-semibold tabular">
              {result.volumeMl.toFixed(1)}
              <span className="ml-1 text-sm font-normal text-muted-foreground">mL</span>
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-muted-foreground">
              Model self-confidence
              <MetricInfo label="Confidence" explanation={METRIC_TOOLTIPS.confidence} />
            </dt>
            <dd className="mt-0.5 text-base tabular">
              {result.confidence == null ? "Not available for this model" : `${(result.confidence * 100).toFixed(0)}%`}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-muted-foreground">
              Server time
              <MetricInfo label="Processing time" explanation={METRIC_TOOLTIPS.processing_time} />
            </dt>
            <dd className="mt-0.5 text-base tabular">{result.processingSeconds.toFixed(1)} s</dd>
          </div>
        </dl>
        <VolumeBar result={result} />
      </div>
    </motion.article>
  );
}

export function ResultsSection() {
  const phase = useWorkspaceStore((s) => s.phase);
  const results = useWorkspaceStore((s) => s.results);
  const originalPreviewUrl = useWorkspaceStore((s) => s.originalPreviewUrl);

  if (results.length === 0 || (phase !== "complete" && phase !== "error")) return null;

  return (
    <section id="results" className="scroll-mt-28 border-t border-border bg-background">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="text-3xl">Results for this scan</h2>
        <p className="prose-measure mt-2 text-muted-foreground">
          Volumes and masks below describe this one scan. They are not accuracy figures; the published
          Dice beside each model comes from the locked BHSD test.
        </p>
        <div className="mt-8 grid gap-6">
          {results.map((r, i) => (
            <ResultCard key={r.predictionId ?? r.modelId} result={r} originalSrc={originalPreviewUrl} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
