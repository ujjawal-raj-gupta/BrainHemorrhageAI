import Link from "next/link";

import { COHORT_LABEL, PUBLISHED_MODELS, TRAINING_SET, type PublishedModel } from "@/content/registry";
import { APP_NAME } from "@/lib/constants";

const SCORE_ORDER = ["monai_best30h", "nnunet_dataset502_semi", "nnunet_fold0", "nnunet_ssl_2fold"] as const;

export function HomePage() {
  const scores = SCORE_ORDER.map((id) => PUBLISHED_MODELS.find((model) => model.id === id)).filter((model): model is PublishedModel => Boolean(model));

  return (
    <section className="bp-opening">
      <img className="bp-ground" src="/study-ground.png?v=6" alt="" />
      <div className="bp-opening-hero">
        <div>
          <p className="bp-kicker">{APP_NAME.replace(/\s+/g, "")}</p>
          <h1>Segment the bleed.<br />Measure the volume.</h1>
          <p className="bp-lede">
            Upload a head CT. Four models, trained on {TRAINING_SET.cases} labeled scans, draw the hemorrhage and estimate its millilitres.
          </p>
          <div className="bp-hero-actions">
            <Link className="bp-fill" href="/upload">Upload a scan</Link>
            <Link className="bp-quiet" href="/published">See the scores →</Link>
          </div>
        </div>
      </div>

      <div className="bp-locked">
        <div className="bp-locked-head">
          <div>
            <h2>Trained on {TRAINING_SET.cases}.</h2>
            <p>The models were trained on {TRAINING_SET.cases} labeled BHSD scans. Pooled macro Dice, classes 1–5. The last bar is the headline overlap.</p>
          </div>
        </div>
        <div className="bp-scores">
          {scores.map((model) => (
            <article key={model.id} className={model.id === "nnunet_ssl_2fold" ? "is-headline" : undefined}>
              <p className="num">{model.macroDice.display}</p>
              <p className="cohort">{COHORT_LABEL["locked-test"]}</p>
              <h3>{model.name}</h3>
              <p>{model.note}</p>
              {model.id === "nnunet_ssl_2fold" ? <p className="flag">Headline registry Dice</p> : null}
            </article>
          ))}
        </div>
      </div>
      <p className="bp-north" aria-hidden>N</p>
    </section>
  );
}
