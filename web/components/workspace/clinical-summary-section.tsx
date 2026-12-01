"use client";

import { motion } from "framer-motion";

import { COLOR_HINT } from "@/features/workspace/map-predict-result";
import { useWorkspaceStore, type ModelResult } from "@/stores/workspace-store";

function subtypeBlurb(result: ModelResult) {
  if (result.hemorrhageDetected === false || result.subtype === "None") {
    return "The model did not detect a hemorrhage pattern on this scan (research estimate only).";
  }
  const primary = result.subtypeVolumes.find((s) => s.isPrimary) ?? result.subtypeVolumes[0];
  if (!primary) {
    return "The model reported a hemorrhage finding. Review the overlay figure for details.";
  }
  const others = result.subtypeVolumes.filter((s) => !s.isPrimary);
  if (others.length === 0) {
    return `The only predicted subtype is ${primary.fullName} (${primary.code}) at ${primary.volumeMl.toFixed(2)} mL, drawn in ${(COLOR_HINT[primary.code] ?? "its legend colour").toLowerCase()} on the overlay.`;
  }
  const list = others
    .map((s) => `${s.code} ${s.volumeMl.toFixed(2)} mL`)
    .join(", ");
  return `The largest predicted subtype is ${primary.fullName} (${primary.code}) at ${primary.volumeMl.toFixed(2)} mL. The model also predicted ${list}. Overlay colours: red EDH, yellow SDH, cyan SAH, green IPH, magenta IVH.`;
}

function volumeBlurb(result: ModelResult) {
  return `Total predicted hemorrhage volume is about ${result.volumeMl.toFixed(1)} mL across all subtypes. Milliliters come from counting predicted voxels and converting with the scan’s spacing.`;
}

function confidenceBlurb(confidence: number | null) {
  if (confidence == null) {
    return "Confidence is unavailable because the model did not export probabilities. A score of 100% was not substituted.";
  }
  const pct = Math.round(confidence * 100);
  if (pct >= 90) {
    return `The model assigned a high self-confidence of ${pct}%. That reflects how consistent its internal scores look — it does not mean an expert would agree ${pct}% of the time.`;
  }
  if (pct >= 70) {
    return `The model assigned a moderate self-confidence of ${pct}%. Review the overlay closely before drawing conclusions from the numbers alone.`;
  }
  return `The model assigned a lower self-confidence of ${pct}%. Prefer cautious interpretation and check the overlay carefully.`;
}

function speedBlurb(result: ModelResult) {
  return `${result.displayName} took ${result.processingSeconds.toFixed(1)} s on the server for this scan.`;
}

function compareBlurb(results: ModelResult[]) {
  if (results.length < 2) return null;
  const names = results.map((r) => r.displayName);
  const span = (
    Math.max(...results.map((r) => r.volumeMl)) -
    Math.min(...results.map((r) => r.volumeMl))
  ).toFixed(1);
  const volumes = results
    .map((r) => `${r.displayName} ${r.volumeMl.toFixed(1)} mL`)
    .join("; ");
  const sameSubtype = results.every((r) => r.subtype === results[0].subtype);
  if (sameSubtype) {
    return `${names.join(" + ")} pointed to the same primary subtype (${results[0].subtype}). Total volume estimates span about ${span} mL (${volumes}).`;
  }
  const subtypes = results
    .map((r) => `${r.displayName}: ${r.subtype}`)
    .join("; ");
  return `The selected models disagreed on the largest subtype (${subtypes}). Compare their volumes and overlays; disagreement is a prompt for review, not a clinical decision.`;
}

export function ClinicalSummarySection() {
  const phase = useWorkspaceStore((s) => s.phase);
  const results = useWorkspaceStore((s) => s.results);
  const fileName = useWorkspaceStore((s) => s.fileName);

  if (phase !== "complete" || results.length === 0) return null;

  const compare = compareBlurb(results);

  return (
    <section id="clinical" className="scroll-mt-28 border-t border-border">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div>
            <h2 className="text-2xl">Reading the output</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {fileName ? `Plain-language notes for ${fileName}.` : "Plain-language notes for this scan."}
            </p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="prose-measure space-y-8"
          >
            {results.map((r) => (
              <div key={r.modelId} className="space-y-3 border-t border-border pt-6 first:border-t-0 first:pt-0">
                {results.length > 1 ? <h3 className="font-sans text-base font-semibold">{r.displayName}</h3> : null}
                <p className="leading-relaxed">{subtypeBlurb(r)}</p>
                <p className="leading-relaxed">{volumeBlurb(r)}</p>
                <p className="leading-relaxed">{confidenceBlurb(r.confidence)}</p>
                <p className="text-sm text-muted-foreground">{speedBlurb(r)}</p>
              </div>
            ))}

            {compare ? (
              <div className="border-t border-border pt-6">
                <h3 className="font-sans text-base font-semibold">Across the selected models</h3>
                <p className="mt-2 leading-relaxed">{compare}</p>
              </div>
            ) : null}

            <p className="rounded-md border border-disclaimer-border/60 bg-disclaimer px-4 py-3 text-sm text-disclaimer-foreground">
              Research software only. Not for diagnosis, triage, or treatment decisions.
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
