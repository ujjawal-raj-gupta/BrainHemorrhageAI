"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Download, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  buildFullReportHtml,
  downloadTextFile,
  fetchAsDataUrl,
  modeLabelFromResults,
} from "@/lib/report/build-full-report";
import { useWorkspaceStore } from "@/stores/workspace-store";

function safeBaseName(fileName: string | null) {
  const raw = (fileName ?? "scan").replace(/\.(nii\.gz|nii)$/i, "");
  return raw.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 64) || "scan";
}

export function DownloadsSection() {
  const phase = useWorkspaceStore((s) => s.phase);
  const results = useWorkspaceStore((s) => s.results);
  const fileName = useWorkspaceStore((s) => s.fileName);
  const originalPreviewUrl = useWorkspaceStore((s) => s.originalPreviewUrl);
  const [busy, setBusy] = useState(false);

  if (phase !== "complete" || results.length === 0) return null;

  const handleDownload = async () => {
    setBusy(true);
    try {
      const overlayDataUrls: Record<string, string> = {};
      await Promise.all(
        results.map(async (r) => {
          if (!r.overlaySrc) return;
          const data = await fetchAsDataUrl(r.overlaySrc);
          overlayDataUrls[r.modelId] = data;
          if (r.predictionId) overlayDataUrls[r.predictionId] = data;
        }),
      );

      const html = buildFullReportHtml({
        fileName,
        modeLabel: modeLabelFromResults(results),
        results,
        generatedAt: new Date(),
        originalDataUrl: originalPreviewUrl,
        overlayDataUrls,
      });

      const name = `BrainHemorrhageAI_report_${safeBaseName(fileName)}.html`;
      downloadTextFile(name, html, "text/html;charset=utf-8");
      toast.success("Report downloaded", {
        description: "Includes original CT preview and live API overlays.",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Download failed";
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="downloads" className="scroll-mt-28 border-t border-border">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:p-6"
        >
          <div className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary-subtle text-primary">
            <FileText className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-sans text-base font-semibold tracking-normal">Download the report</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              One HTML file with the CT preview, each model&apos;s overlay, volumes, timings, and the research
              disclaimer.
            </p>
          </div>
          <div className="shrink-0">
              <Button
                type="button"
                size="lg"
                className="w-full sm:w-auto"
                disabled={busy}
                onClick={handleDownload}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Download className="size-4" />
                )}
                {busy ? "Preparing…" : "Download full report"}
              </Button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
