"use client";

import { animated, useSpring } from "@react-spring/web";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { PUBLISHED_MODELS, SUBTYPES } from "@/content/registry";
import { RESEARCH_DISCLAIMER } from "@/lib/constants";
import { settle } from "@/lib/motion/physics";

/** Matches public/hero/meta.json (rendered from data/demo/01_all_classes). */
const HERO_SLICE = { index: 24, depth: 33, classes: [2, 4, 5] } as const;
function LightBox() {
  const [showLabels, setShowLabels] = useState(true);
  const present = SUBTYPES.filter((s) => (HERO_SLICE.classes as readonly number[]).includes(s.label));
  const mask = useSpring({
    scaleY: showLabels ? 1 : 0,
    opacity: showLabels ? 1 : 0,
    config: settle,
  });

  return (
    <figure className="w-full">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-film shadow-[0_18px_40px_-28px_rgba(0,0,0,0.7)] ring-1 ring-black/30">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/hero/ct.png"
          alt="Axial head CT slice from the BHSD demo case all_classes"
          className="absolute inset-0 size-full object-contain"
          width={512}
          height={512}
        />
        <animated.div
          className="absolute inset-0 origin-top"
          style={{
            opacity: mask.opacity,
            transform: mask.scaleY.to((scaleY) => `scaleY(${scaleY})`),
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/hero/mask.png" alt="" className="size-full object-contain [image-rendering:pixelated]" width={512} height={512} />
        </animated.div>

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
      <div className="mx-auto grid max-w-5xl items-center gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:py-10">
        <div>
          <h1 className="text-[2.1rem] leading-[1.1] sm:text-5xl">
            Segment Intracranial Hemorrhage on Head CT and Estimate Its Volume
          </h1>
          <p className="prose-measure mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Upload a NIfTI scan, run one of four trained models, and inspect the mask, the volume of each
            subtype, and the published Dice for that model. The models were trained on 163 labeled scans.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <a href="#analyze">Analyse a Scan</a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="#published">See Published Results</a>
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
              Highest macro Dice:{" "}
              <span className="font-semibold text-foreground tabular">{headline.macroDice.display}</span> ({headline.name}). Overlap on epidural hemorrhage stays low for every model that reports it.
            </p>
          ) : null}
        </div>

        <LightBox />
      </div>
    </section>
  );
}
