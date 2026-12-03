"use client";

import { Suspense } from "react";

import { AnalyzeSection } from "@/components/workspace/analyze-section";
import { ClinicalSummarySection } from "@/components/workspace/clinical-summary-section";
import { DisclaimerSection } from "@/components/workspace/disclaimer-section";
import { DownloadsSection } from "@/components/workspace/downloads-section";
import { ExternalSection } from "@/components/workspace/external-section";
import { HeroSection } from "@/components/workspace/hero-section";
import { LearnSection } from "@/components/workspace/learn-section";
import { ModelSelectSection } from "@/components/workspace/model-select-section";
import { ProgressSection } from "@/components/workspace/progress-section";
import { PublishedSection } from "@/components/workspace/published-section";
import { ResultsSection } from "@/components/workspace/results-section";
import { UploadSection } from "@/components/workspace/upload-section";
import { WorkspaceQuerySync } from "@/features/workspace/query-sync";

export function WorkspacePage() {
  return (
    <div className="min-h-screen">
      <Suspense fallback={null}>
        <WorkspaceQuerySync />
      </Suspense>
      <HeroSection />

      <section id="analyze">
        <div className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
          <h2 className="text-3xl">Analyse a Scan</h2>
          <p className="prose-measure mt-2 text-muted-foreground">
            The scan goes to the local API on this machine. Nothing is uploaded elsewhere.
          </p>
          <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
            <div className="grid content-start gap-8">
              <UploadSection />
              <ModelSelectSection />
              <AnalyzeSection />
            </div>
            <div className="lg:sticky lg:top-6 lg:self-start">
              <ProgressSection />
            </div>
          </div>
        </div>
      </section>

      <ResultsSection />
      <ClinicalSummarySection />
      <DownloadsSection />
      <PublishedSection />
      <ExternalSection />
      <LearnSection />
      <DisclaimerSection />
    </div>
  );
}
