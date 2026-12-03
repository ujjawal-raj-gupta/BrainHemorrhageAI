"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";

import { isRunLive } from "@/components/site/start-run";
import { publishedModel } from "@/content/registry";
import { RESEARCH_DISCLAIMER } from "@/lib/constants";
import { formatMl, formatPercent, formatSeconds } from "@/lib/format";
import { type ModelResult, useWorkspaceStore } from "@/stores/workspace-store";

const MARK: Record<string, string> = {
  EDH: "#ff0000",
  SDH: "#ffff00",
  SAH: "#00ffff",
  IPH: "#00ff00",
  IVH: "#ff00ff",
};

export function RunningPage() {
  const phase = useWorkspaceStore((s) => s.phase);
  const runs = useWorkspaceStore((s) => s.runs);
  const results = useWorkspaceStore((s) => s.results);
  const errorMessage = useWorkspaceStore((s) => s.errorMessage);
  const elapsedMs = useWorkspaceStore((s) => s.elapsedMs);
  const fileName = useWorkspaceStore((s) => s.fileName);
  const setError = useWorkspaceStore((s) => s.setError);
  const running = phase === "running" && isRunLive();
  const latest = results[0];

  useEffect(() => {
    if (phase === "running" && !isRunLive()) {
      setError("That run stopped when the page changed. Start it again.");
    }
  }, [phase, setError]);

  return (
    <section className="bp-hud">
      <ParticleWave />
      <div className="bp-hud-top">
        <p>
          {running ? (
            <>
              <span className="bp-hud-live">{publishedModel(runs.find((run) => run.status === "running")?.modelId ?? "")?.name ?? "Model"}</span>
              {" "}
              {runs.find((run) => run.status === "running")?.stage?.replaceAll("_", " ") ?? "working"}
              {" · "}
              {formatSeconds(Math.max(elapsedMs / 1000, runs.find((run) => run.status === "running")?.elapsedSec ?? 0))}
            </>
          ) : fileName ? (
            <>{fileName}. </>
          ) : (
            <>Upload a volume first. </>
          )}
          {!running ? <Link href="/analyse">Start a run →</Link> : null}
        </p>
        <p className="bp-hud-note">{RESEARCH_DISCLAIMER}</p>
        {errorMessage ? <p className="bp-alert" role="alert">{errorMessage}</p> : null}
      </div>

      <div className="bp-hud-stage">
        <span className="bp-cross a" aria-hidden />
        <span className="bp-cross b" aria-hidden />
        <HudCard className="bp-card-slices" label="Slices">
          <SliceStack src={latest?.originalSrc} />
        </HudCard>
        <HudCard className="bp-card-bars" label="Volume">
          <MiniBars result={latest} />
        </HudCard>
        <div className="bp-hub">
          <span className="bp-ring r1" aria-hidden />
          <span className="bp-ring r2" aria-hidden />
          <span className="bp-ring r3" aria-hidden />
          <span className="bp-arc" aria-hidden />
          {latest?.overlaySrc ? (
            <img className="bp-hub-scan" src={latest.overlaySrc} alt={`${latest.displayName} with the predicted hemorrhage in colour`} width={768} height={512} />
          ) : latest?.originalSrc ? (
            <img className="bp-hub-scan" src={latest.originalSrc} alt="Uploaded CT, axial slice, before marking" width={512} height={512} />
          ) : (
            <AxialDiagram />
          )}
        </div>
        <HudCard className="bp-card-cube" label="Volume model">
          <Cube />
        </HudCard>
        <HudCard className="bp-card-curve" label="Share">
          <Curve result={latest} />
        </HudCard>
        <HudCard className="bp-card-mini" label="Mark">
          {latest?.originalSrc ? (
            <img src={latest.overlaySrc || latest.originalSrc} alt="" width={120} height={120} />
          ) : (
            <MiniBrain />
          )}
        </HudCard>
      </div>

      {latest ? <ResultStrip result={latest} /> : null}
    </section>
  );
}

function HudCard({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  return (
    <div className={`bp-hud-card ${className}`}>
      <p>{label}</p>
      {children}
    </div>
  );
}

function ResultStrip({ result }: { result: ModelResult }) {
  const none = result.hemorrhageDetected === false || result.subtype === "None";
  return (
    <div className="bp-hud-strip">
      <p>
        {result.displayName}. {none ? "No hemorrhage predicted on this scan." : `${result.subtypeFull}, ${formatMl(result.volumeMl)}.`} The colour is this model’s prediction, not a diagnosis.
      </p>
      <ul className="bp-legend">
        {Object.entries(MARK).map(([code, color]) => (
          <li key={code}><i style={{ background: color }} />{code}</li>
        ))}
      </ul>
    </div>
  );
}

function AxialDiagram() {
  return (
    <svg className="bp-axial" viewBox="0 0 200 200" role="img" aria-label="Diagram of an axial head CT with one marked region. Not a patient scan.">
      <circle cx="100" cy="100" r="78" fill="#F5F6F3" stroke="#3D5A73" strokeWidth="1.4" />
      <ellipse cx="100" cy="102" rx="58" ry="62" fill="#DCE5EB" />
      <path d="M70 70c10 8 18 6 24 14M78 110c12 4 20 2 30 10M110 64c8 14 6 22 2 34M92 90c8 2 14 8 12 16" fill="none" stroke="#536F88" strokeWidth="1.2" />
      <path d="M128 108c8 2 16 10 14 18 6 2 8 10 2 14-8 6-20 2-24-6-2-8 0-16 8-26z" fill="#C17C5A" opacity="0.55" />
    </svg>
  );
}

function SliceStack({ src }: { src?: string | null }) {
  return (
    <svg viewBox="0 0 120 90" aria-hidden>
      {[0, 1, 2].map((index) => (
        <g key={index} transform={`translate(${8 + index * 6} ${8 + index * 14})`}>
          <rect width="88" height="36" rx="2" fill="#F5F6F3" stroke="#3D5A73" />
          {src && index === 2 ? null : <ellipse cx="44" cy="18" rx="22" ry="12" fill="none" stroke="#536F88" />}
        </g>
      ))}
      {src ? <image href={src} x="22" y="38" width="84" height="32" preserveAspectRatio="xMidYMid slice" /> : null}
    </svg>
  );
}

function MiniBars({ result }: { result?: ModelResult }) {
  const rows = result?.subtypeVolumes.length ? result.subtypeVolumes : [
    { code: "A", volumeMl: 8 },
    { code: "B", volumeMl: 14 },
    { code: "C", volumeMl: 6 },
    { code: "D", volumeMl: 11 },
  ];
  const max = Math.max(...rows.map((row) => row.volumeMl), 1);
  return (
    <svg viewBox="0 0 88 48" role="img" aria-label={result ? "Predicted volume by class" : "Example volume bars, not a result"}>
      {rows.slice(0, 5).map((row, index) => (
        <rect key={row.code} x={8 + index * 16} y={40 - (row.volumeMl / max) * 32} width="8" height={(row.volumeMl / max) * 32} fill={MARK[row.code] ?? (index === rows.length - 1 ? "#C17C5A" : "#3D5A73")} />
      ))}
    </svg>
  );
}

function Curve({ result }: { result?: ModelResult }) {
  return (
    <svg viewBox="0 0 88 48" role="img" aria-label={result ? `Marked volume ${formatMl(result.volumeMl)}` : "Example distribution, not a result"}>
      <path d="M6 40 C20 40 24 8 44 8 C64 8 68 40 82 40" fill="none" stroke="#3D5A73" strokeWidth="1.4" />
      <path d="M6 40 C20 40 24 8 44 8 C64 8 68 40 82 40 V44 H6 Z" fill="rgba(61,90,115,0.2)" />
    </svg>
  );
}

function Cube() {
  return (
    <svg viewBox="0 0 90 70" aria-hidden>
      <path d="M18 28 L40 16 L62 28 L40 40 Z" fill="none" stroke="#3D5A73" />
      <path d="M18 28 V46 L40 58 V40" fill="none" stroke="#3D5A73" />
      <path d="M62 28 V46 L40 58" fill="none" stroke="#3D5A73" />
      <path d="M48 22 L62 14 L76 22 L62 30 Z" fill="#C17C5A" stroke="#344B60" />
      <path d="M48 22 V34 L62 42 V30" fill="#536F88" stroke="#344B60" />
      <path d="M76 22 V34 L62 42" fill="#C17C5A" stroke="#344B60" />
    </svg>
  );
}

function MiniBrain() {
  return (
    <svg viewBox="0 0 64 48" aria-hidden>
      <path d="M20 10c6-6 16-2 16 6 6-2 12 4 8 10 4 6-2 12-8 10-2 6-12 8-16 2-6 2-12-4-10-10-6-2-6-12 0-16 0-6 6-8 10-2z" fill="none" stroke="#3D5A73" />
      <path d="M36 18c4 2 8 8 6 12" fill="#C17C5A" />
    </svg>
  );
}

function ParticleWave() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let raf = 0;

    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = canvas.offsetWidth;
      const height = canvas.offsetHeight;
      canvas.width = Math.max(1, Math.floor(width * ratio));
      canvas.height = Math.max(1, Math.floor(height * ratio));
      context.clearRect(0, 0, canvas.width, canvas.height);
      const cols = 90;
      const rows = 16;
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const wave = Math.sin(col * 0.16 + frame * 0.015 + row * 0.45) * height * 0.08 * ratio;
          const x = (col / (cols - 1)) * canvas.width;
          const y = canvas.height * 0.42 + row * (canvas.height * 0.03) + wave;
          context.fillStyle = `rgba(61, 90, 115, ${0.08 + (1 - row / rows) * 0.28})`;
          context.fillRect(x, y, 1.6 * ratio, 1.6 * ratio);
        }
      }
      if (!reduced) {
        frame += 1;
        raf = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="bp-wave" aria-hidden />;
}
