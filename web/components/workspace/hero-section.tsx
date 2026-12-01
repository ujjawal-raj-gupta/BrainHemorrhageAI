"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { LOCKED_TEST, PUBLISHED_MODELS, SUBTYPES } from "@/content/registry";
import { RESEARCH_DISCLAIMER } from "@/lib/constants";

/** Matches public/hero/meta.json (rendered from data/demo/01_all_classes). */
const HERO_SLICE = { index: 24, depth: 33, classes: [2, 4, 5] } as const;
const SWEEP_SECONDS = 2.4;

function LightBox() {
  const reduce = useReducedMotion();
  const [showLabels, setShowLabels] = useState(true);
  const present = SUBTYPES.filter((s) => (HERO_SLICE.classes as readonly number[]).includes(s.label));

  return (
    <figure className="w-full">
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-film ring-1 ring-black/40">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/hero/ct.png"
          alt="Axial head CT slice from the BHSD demo case all_classes"
          className="absolute inset-0 size-full object-contain"
          width={512}
          height={512}
        />
        <motion.div
          className="absolute inset-0"
          initial={reduce ? false : { clipPath: "inset(0 0 100% 0)" }}
          animate={{ clipPath: "inset(0 0 0% 0)", opacity: showLabels ? 1 : 0 }}
          transition={{
            clipPath: { duration: reduce ? 0 : SWEEP_SECONDS, ease: [0.4, 0, 0.2, 1], delay: 0.3 },
            opacity: { duration: 0.25 },
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/hero/mask.png" alt="" className="size-full object-contain [image-rendering:pixelated]" width={512} height={512} />
        </motion.div>
        {reduce ? null : (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 h-px bg-[#8fb4f0] shadow-[0_0_12px_2px_rgba(143,180,240,0.55)]"
            initial={{ top: "0%", opacity: 0 }}
            animate={{ top: ["0%", "100%"], opacity: [0, 1, 1, 0] }}
            transition={{ duration: SWEEP_SECONDS, ease: [0.4, 0, 0.2, 1], delay: 0.3, times: [0, 0.05, 0.9, 1] }}
          />
        )}

        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 text-[11px] leading-tight text-film-foreground/85 tabular">
          <div className="flex justify-between">
            <span>
              Window −40 to 120 HU
              <br />
              Slice {HERO_SLICE.index + 1} of {HERO_SLICE.depth}
            </span>
            <span className="text-right">
              BHSD demo case
              <br />
              all_classes
            </span>
          </div>
          <div className="flex items-end justify-between">
            <span>R</span>
            <span className="text-right">
              Expert labels
              <br />L
            </span>
          </div>
        </div>
      </div>

      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Subtypes on this slice">
          {present.map((subtype) => (
            <li key={subtype.code} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px] ring-1 ring-black/20" style={{ backgroundColor: subtype.color }} />
              {subtype.code} <span className="text-muted-foreground/80">{subtype.name.toLowerCase()}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setShowLabels((value) => !value)}
          className="rounded-md px-2 py-1 font-medium text-primary hover:bg-primary-subtle"
          aria-pressed={!showLabels}
        >
          {showLabels ? "Hide labels" : "Show labels"}
        </button>
      </figcaption>
      <p className="mt-1 text-xs text-muted-foreground">
        Expert mask, not a model prediction. This demo case is in the BHSD training split.
      </p>
    </figure>
  );
}

export function HeroSection() {
  const headline = PUBLISHED_MODELS.find((m) => m.id === "nnunet_ssl_2fold");

  return (
    <section id="top" className="border-b border-border">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:py-16">
        <div>
          <h1 className="text-[2.1rem] leading-[1.1] sm:text-5xl">
            Segment intracranial hemorrhage on head CT and estimate its volume
          </h1>
          <p className="prose-measure mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Upload a NIfTI scan, run one of four trained models, and inspect the mask, the volume of each
            subtype, and how that model scored on the locked {LOCKED_TEST.cases}-case BHSD test.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <a href="#analyze">Analyse a scan</a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="#published">See published results</a>
            </Button>
          </div>

          <div
            role="note"
            className="prose-measure mt-8 rounded-md border border-disclaimer-border/60 bg-disclaimer px-4 py-3 text-sm leading-relaxed text-disclaimer-foreground"
          >
            {RESEARCH_DISCLAIMER}
          </div>

          {headline ? (
            <p className="mt-5 text-sm text-muted-foreground">
              Highest locked-test macro Dice in the registry:{" "}
              <span className="font-semibold text-foreground tabular">{headline.macroDice.display}</span> ({headline.name},{" "}
              {LOCKED_TEST.cases} cases). Overlap on epidural hemorrhage stays low for every model that reports it.
            </p>
          ) : null}
        </div>

        <LightBox />
      </div>
    </section>
  );
}
