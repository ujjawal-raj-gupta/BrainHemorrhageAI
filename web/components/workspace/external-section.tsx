"use client";

import { Reveal } from "@/components/motion/reveal";

import { EXTERNAL_STATUS, type ExternalStatus, SEG_CQ500 } from "@/content/external";
import { publishedModel } from "@/content/registry";
import { formatScore } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<ExternalStatus, string> = {
  scoring: "Scoring",
  blocked: "Blocked",
  scored: "Scored",
};

function StatusMark({ status }: { status: ExternalStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium",
        status === "scored" && "text-success",
        status === "scoring" && "text-primary",
        status === "blocked" && "text-disclaimer-foreground dark:text-warning",
      )}
    >
      <span className="relative flex size-2">
        {status === "scoring" ? <span className="absolute inset-0 animate-ping rounded-full bg-primary/50 motion-reduce:hidden" /> : null}
        <span
          className={cn(
            "relative size-2 rounded-full",
            status === "scored" && "bg-success",
            status === "scoring" && "bg-primary",
            status === "blocked" && "bg-warning",
          )}
        />
      </span>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function ExternalSection() {
  return (
    <section id="external" className="scroll-mt-28 border-t border-border">
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-8 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div>
          <h2 className="text-3xl">External Check on {SEG_CQ500.name}</h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">{SEG_CQ500.role}</p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {SEG_CQ500.source}. Its masks mark hemorrhage without subtypes, so every model&apos;s five-class
            output is collapsed to hemorrhage versus background before scoring. Results will not be comparable
            with the BHSD subtype Dice above, or with the paper&apos;s cross-validated numbers.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            The protocol was written and frozen before any score existed.
          </p>
        </div>

        <ol className="overflow-hidden rounded-lg border border-border bg-surface">
          {EXTERNAL_STATUS.map((entry, i) => (
            <Reveal key={entry.id} delay={i * 40}>
            <li className="flex gap-4 border-b border-border px-4 py-4 last:border-b-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold">{publishedModel(entry.id)?.name ?? entry.id}</p>
                  <StatusMark status={entry.status} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{entry.note}</p>
                {entry.binaryDice ? (
                  <p className="mt-2 text-sm tabular">
                    Binary Dice mean <span className="font-semibold">{formatScore(entry.binaryDice.mean)}</span> (95% CI{" "}
                    {formatScore(entry.binaryDice.ciLow)}–{formatScore(entry.binaryDice.ciHigh)}), median{" "}
                    {formatScore(entry.binaryDice.median)}
                    <span className="block text-xs text-muted-foreground">{SEG_CQ500.cohortLabel}</span>
                  </p>
                ) : null}
              </div>
            </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
