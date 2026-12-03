"use client";

import Link from "next/link";

import { publishedModel } from "@/content/registry";
import { RESEARCH_DISCLAIMER } from "@/lib/constants";
import { formatMl, formatPercent, formatScore, formatSeconds } from "@/lib/format";
import { type ModelResult, useWorkspaceStore } from "@/stores/workspace-store";

const MARK: Record<string, string> = {
  EDH: "#ff0000",
  SDH: "#c4a000",
  SAH: "#0e8a8a",
  IPH: "#1f7a3a",
  IVH: "#9a3d8a",
};

const MARK_NAME: Record<string, string> = {
  EDH: "Epidural",
  SDH: "Subdural",
  SAH: "Subarachnoid",
  IPH: "Intraparenchymal",
  IVH: "Intraventricular",
};

export function ReportPage() {
  const results = useWorkspaceStore((s) => s.results);
  const fileName = useWorkspaceStore((s) => s.fileName);
  const elapsedMs = useWorkspaceStore((s) => s.elapsedMs);

  return (
    <section className="bp-paper">
      <header className="bp-pagehead">
        <div className="bp-shell">
          <h1>The report.</h1>
          <p>
            {fileName ? `${fileName}. ` : ""}
            {results.length
              ? `Written from ${results.length === 1 ? "one model" : `${results.length} models`} on this file. The colours and millilitres are predictions.`
              : "No result is stored in this tab yet."}
          </p>
        </div>
      </header>
      <div className="bp-shell" style={{ paddingTop: 56, paddingBottom: 96 }}>
        <p className="bp-body" style={{ maxWidth: 720 }}>{RESEARCH_DISCLAIMER}</p>
        {results.length === 0 ? (
          <p className="bp-body" style={{ marginTop: 28 }}>
            <Link className="bp-link" href="/analyse">Start a run →</Link>
          </p>
        ) : (
          results.map((result) => <ReportCard key={result.predictionId ?? result.modelId} result={result} elapsedMs={elapsedMs} />)
        )}
      </div>
    </section>
  );
}

function ReportCard({ result, elapsedMs }: { result: ModelResult; elapsedMs: number }) {
  const published = publishedModel(result.modelId);
  const none = result.hemorrhageDetected === false || result.subtype === "None" || result.volumeMl <= 0;
  const rows = result.subtypeVolumes;
  const primary = rows[0];
  const seconds = result.processingSeconds > 0 ? result.processingSeconds : elapsedMs / 1000;

  const confidence = result.confidence == null
    ? "Not returned"
    : result.confidence <= 1
      ? formatPercent(result.confidence * 100)
      : formatScore(result.confidence);

  return (
    <article className="bp-report">
      <h2>{result.displayName}</h2>
      <p className="bp-caption">{result.predictionId ? `Prediction ${result.predictionId}` : "This scan only"}</p>

      <h3>This scan</h3>
      <div className="bp-table-wrap">
        <table className="bp-table">
          <caption className="bp-sr">Measurements for this file</caption>
          <tbody>
            <tr>
              <th scope="row">Hemorrhage marked</th>
              <td>{none ? "No" : "Yes"}</td>
            </tr>
            <tr>
              <th scope="row">Largest class</th>
              <td>{none ? "None" : result.subtypeFull}</td>
            </tr>
            <tr>
              <th scope="row">Volume of that class</th>
              <td>{formatMl(none ? 0 : primary?.volumeMl ?? result.volumeMl)}</td>
            </tr>
            <tr>
              <th scope="row">Share of the mark</th>
              <td>{none ? formatPercent(0) : formatPercent(primary?.percent ?? 100)}</td>
            </tr>
            <tr>
              <th scope="row">Total marked volume</th>
              <td>{formatMl(result.volumeMl)}</td>
            </tr>
            <tr>
              <th scope="row">Study confidence</th>
              <td>
                {confidence}
                <span className="bp-table-note">The model’s own score, not the chance that a person has a disease.</span>
              </td>
            </tr>
            {result.severityStatus ? (
              <tr>
                <th scope="row">Research severity</th>
                <td>{result.severityStatus}</td>
              </tr>
            ) : null}
            <tr>
              <th scope="row">Time on this run</th>
              <td>{formatSeconds(seconds)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {none ? (
        <ul className="bp-points">
          <li>{result.displayName} did not mark a hemorrhage on this volume.</li>
          <li>An empty mark is still a prediction. It can miss a bleed, especially an epidural one.</li>
        </ul>
      ) : null}

      <h3>By class</h3>
      <p className="bp-small">Each row is predicted volume on this file. A class with no row was not given a volume above zero.</p>
      <div className="bp-table-wrap">
        <table className="bp-table">
          <caption className="bp-sr">Predicted volume by hemorrhage class</caption>
          <thead>
            <tr>
              <th scope="col">Class</th>
              <th scope="col" className="num">Volume</th>
              <th scope="col" className="num">Share</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td>None</td>
                <td className="num">{formatMl(0)}</td>
                <td className="num">{formatPercent(0)}</td>
              </tr>
            ) : rows.map((row) => (
              <tr key={row.code}>
                <td>
                  <i className="bp-swatch" style={{ background: MARK[row.code] ?? "#C17C5A" }} />
                  {row.code} {row.fullName}
                </td>
                <td className="num">{formatMl(row.volumeMl)}</td>
                <td className="num">{formatPercent(row.percent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>The slice</h3>
      <div className="bp-scan">
        {result.overlaySrc ? (
          <figure>
            <figcaption className="bp-caption">After · predicted hemorrhage in colour</figcaption>
            <img src={result.overlaySrc} alt={`${result.displayName} prediction with coloured hemorrhage`} width={1400} height={520} />
          </figure>
        ) : (
          <p className="bp-small">The API returned no colour overlay for this run.</p>
        )}
        {result.originalSrc && !result.overlaySrc ? (
          <figure>
            <figcaption className="bp-caption">Before · the CT</figcaption>
            <img src={result.originalSrc} alt="CT before marking, one axial slice" width={768} height={768} />
          </figure>
        ) : null}
      </div>
      <ul className="bp-legend">
        {Object.entries(MARK).map(([code, color]) => (
          <li key={code}><i style={{ background: color }} />{code} {MARK_NAME[code]}</li>
        ))}
      </ul>

      <h3>Volumes</h3>
      <p className="bp-small">The same class table, drawn as bars and as a share of the mark.</p>
      <VolumeChart result={result} />

      <details className="bp-fold">
        <summary>How to read</summary>
        <ul className="bp-points">
          <li>The left panel is one axial slice of the file you uploaded.</li>
          <li>The middle panel is that slice with the model’s mask painted on it.</li>
          <li>The right panel is the mask alone, on black. Unlabeled voxels stay black.</li>
          <li>Red is epidural. Yellow is subdural. Cyan is subarachnoid. Green is intraparenchymal. Magenta is intraventricular.</li>
          <li>A coloured patch is where the model placed that class. It is not a radiologist’s contour.</li>
          {published ? (
            <li>
              {published.name}: macro Dice {published.macroDice.display}. The models were trained on 163 labeled scans.
              {published.trainingEmaDice ? ` ${published.trainingEmaDice.display} is the training EMA, not the published Dice.` : ""} This figure was not recomputed from this file.
            </li>
          ) : null}
          {published ? <li>{published.note}</li> : null}
          {(result.narrative ?? "").split("\n").map((line) => line.trim()).filter(Boolean).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
      <details className="bp-fold">
        <summary>Limitations</summary>
        <ul className="bp-points">
          {result.limitations && result.limitations.length > 0 ? (
            result.limitations.map((item) => <li key={item}>{item}</li>)
          ) : (
            <li>No extra limits were recorded for this run. The mark is still a prediction, not a diagnosis.</li>
          )}
        </ul>
      </details>
      {result.overlay3dSrc ? (
        <p style={{ marginTop: 16 }}>
          <a className="bp-link" href={result.overlay3dSrc}>Open the 3D overlay →</a>
        </p>
      ) : null}
    </article>
  );
}

function VolumeChart({ result }: { result: ModelResult }) {
  const rows = result.subtypeVolumes.length
    ? result.subtypeVolumes
    : [{ code: "None", fullName: "None", volumeMl: 0, percent: 0, isPrimary: true }];
  const max = Math.max(...rows.map((row) => row.volumeMl), 0.1);
  let shareX = 8;
  return (
    <div className="bp-graphs">
      <svg viewBox="0 0 640 220" width="100%" role="img" aria-label="Predicted volume by hemorrhage class">
        {rows.map((row, index) => {
          const height = (row.volumeMl / max) * 140;
          const x = 48 + index * 110;
          return (
            <g key={row.code}>
              <rect x={x} y={170 - height} width="48" height={Math.max(height, row.volumeMl > 0 ? 2 : 0)} fill={MARK[row.code] ?? "#C17C5A"} stroke="#344B60" />
              <text x={x + 24} y="190" textAnchor="middle" fill="#536F88" fontFamily="IBM Plex Mono, monospace" fontSize="12">{row.code}</text>
              <text x={x + 24} y={162 - height} textAnchor="middle" fill="#344B60" fontFamily="Manrope, sans-serif" fontSize="12">{formatMl(row.volumeMl)}</text>
            </g>
          );
        })}
        <line x1="32" x2="600" y1="170" y2="170" stroke="#344B60" />
      </svg>
      <svg viewBox="0 0 360 180" width="100%" role="img" aria-label="Share of the marked volume">
        {rows.map((row) => {
          const width = Math.max((row.percent / 100) * 320, row.volumeMl > 0 ? 3 : 0);
          const x = shareX;
          shareX += width;
          return <rect key={row.code} x={x} y="24" width={width} height="28" fill={MARK[row.code] ?? "#C17C5A"} stroke="#344B60" />;
        })}
        {rows.map((row, index) => (
          <text key={row.code} x="8" y={78 + index * 18} fill="#536F88" fontFamily="IBM Plex Mono, monospace" fontSize="12">
            {row.code} {formatPercent(row.percent)} · {formatMl(row.volumeMl)}
          </text>
        ))}
      </svg>
    </div>
  );
}
