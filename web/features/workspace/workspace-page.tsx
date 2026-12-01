"use client";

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

export function WorkspacePage() {
  return (
    <div className="min-h-screen">
      <HeroSection />

      <section id="analyze" className="scroll-mt-28">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <h2 className="text-3xl">Analyse a scan</h2>
          <p className="prose-measure mt-2 text-muted-foreground">
            The scan goes to the local API on this machine. Nothing is uploaded elsewhere.
          </p>
          <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
            <div className="grid content-start gap-8">
              <UploadSection />
              <ModelSelectSection />
              <AnalyzeSection />
            </div>
            <div className="lg:sticky lg:top-28 lg:self-start">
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
