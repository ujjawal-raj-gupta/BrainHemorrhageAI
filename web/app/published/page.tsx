import type { Metadata } from "next";

import { COHORT_LABEL, PUBLISHED_MODELS, TRAINING_SET } from "@/content/registry";
import { DiceChart } from "@/components/site/marks";

export const metadata: Metadata = { title: "Published results" };

function chartModel(name: string) {
  if (name === "Ensemble") return PUBLISHED_MODELS.find((model) => model.id === "nnunet_ssl_2fold");
  if (name === "SSL") return PUBLISHED_MODELS.find((model) => model.id === "nnunet_dataset502_semi");
  if (name === "nnU-Net") return PUBLISHED_MODELS.find((model) => model.id === "nnunet_fold0");
  return PUBLISHED_MODELS.find((model) => model.id === "monai_best30h");
}

export default function Page() {
  return (
    <section className="bp-paper">
      <div className="bp-pagehead">
        <div className="bp-shell">
          <h1>Trained on {TRAINING_SET.cases}.</h1>
          <p>The models were trained on {TRAINING_SET.cases} labeled BHSD scans. Pooled macro Dice, classes 1–5. The last bar is the headline overlap.</p>
        </div>
      </div>
      <div className="bp-shell" style={{ paddingTop: 64, paddingBottom: 96 }}>
        <div className="bp-steps">
          {["MONAI", "SSL", "nnU-Net", "Ensemble"].map((name, index) => {
            const model = chartModel(name);
            return (
              <article className="bp-step" key={name}>
                <span className="dot" />
                <p className="period">{model?.macroDice.display}</p>
                <p className="bp-caption">{COHORT_LABEL[model?.macroDice.cohort ?? "locked-test"]}</p>
                <h3>{model?.name}</h3>
                <p className="bp-small">{model?.note}</p>
                {index === 3 ? <span className="bp-caption">Headline registry Dice</span> : null}
              </article>
            );
          })}
        </div>
        <div className="bp-chart-panel">
          <div>
            <h2 className="bp-heading-medium">Overlap, then millilitres.</h2>
            <p className="bp-small" style={{ marginTop: 16 }}>
              Ensemble leads Dice at 0.489. nnU-Net leads volume error at 14.3 mL. SSL’s published Dice is 0.402. 0.471 is the training EMA, not the published Dice.
            </p>
          </div>
          <DiceChart />
        </div>
        <div className="bp-rows" style={{ marginTop: 48 }}>
          {PUBLISHED_MODELS.map((model) => (
            <div className="bp-row" key={model.id}>
              <span>{model.name}</span>
              <span className="bp-small">
                Dice {model.macroDice.display} · IoU {model.iou.display}
                {model.iou.cohort === "readme-only" ? " †" : ""} · volume {model.volumeErrorMl.display} · EDH {model.edhDice.display}
              </span>
              <span className="bp-caption">{COHORT_LABEL[model.macroDice.cohort]}</span>
            </div>
          ))}
        </div>
        <p className="bp-caption" style={{ marginTop: 16 }}>† README figure; not in the experiment registry. The models were trained on {TRAINING_SET.cases} labeled scans.</p>
      </div>
    </section>
  );
}
