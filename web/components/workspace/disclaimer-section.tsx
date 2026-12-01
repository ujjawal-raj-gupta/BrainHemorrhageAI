import { APP_NAME, RESEARCH_DISCLAIMER } from "@/lib/constants";

const POINTS = [
  ["Research software", "An investigational platform for studying segmentation models."],
  ["Not for clinical use", "Do not use outputs in patient-care workflows."],
  ["No diagnosis", "The models do not replace interpretation by a qualified clinician."],
  ["No treatment advice", "Never change therapy based on these results."],
] as const;

export function DisclaimerSection() {
  return (
    <footer id="disclaimer" className="border-t-4 border-disclaimer-border bg-disclaimer text-disclaimer-foreground">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="text-2xl">Research disclaimer</h2>
        <p className="prose-measure mt-3 leading-relaxed">{RESEARCH_DISCLAIMER}</p>
        <dl className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          {POINTS.map(([term, detail]) => (
            <div key={term} className="border-t border-disclaimer-border/60 pt-3">
              <dt className="font-semibold">{term}</dt>
              <dd className="mt-1 text-sm leading-relaxed opacity-90">{detail}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-10 text-xs opacity-80">
          {APP_NAME}. BHSD data: Wu et al., arXiv:2308.11298. Seg-CQ500 masks: Spahr et al., CC BY-NC-SA.
        </p>
      </div>
    </footer>
  );
}
