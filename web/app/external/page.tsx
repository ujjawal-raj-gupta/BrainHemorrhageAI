import type { Metadata } from "next";

import { EXTERNAL_STATUS, SEG_CQ500 } from "@/content/external";
import { PUBLISHED_MODELS } from "@/content/registry";
import { formatScore } from "@/lib/format";

export const metadata: Metadata = { title: "External check" };

export default function Page() {
  return (
    <section className="bp-chapter">
      <div className="bp-pagehead">
        <div className="bp-shell">
          <h1>A second set, still separate.</h1>
          <p>{SEG_CQ500.role}</p>
        </div>
      </div>
      <div className="bp-shell" style={{ paddingTop: 64, paddingBottom: 96 }}>
        <p className="bp-body" style={{ maxWidth: 640, marginBottom: 40 }}>{SEG_CQ500.source}. {SEG_CQ500.cases} cases. {SEG_CQ500.cohortLabel}.</p>
        <div className="bp-rows">
          {EXTERNAL_STATUS.map((entry, index) => (
            <div className="bp-row" key={entry.id}>
              <span className="bp-caption">{String(index + 1).padStart(2, "0")} {entry.status}</span>
              <span>
                <span style={{ display: "block" }}>{PUBLISHED_MODELS.find((model) => model.id === entry.id)?.name}</span>
                <span className="bp-small">{entry.note}</span>
              </span>
              <span className="bp-caption">{entry.binaryDice ? formatScore(entry.binaryDice.mean) : "Not scored"}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
