import type { Metadata } from "next";
import Link from "next/link";

import { RESEARCH_DISCLAIMER } from "@/lib/constants";

export const metadata: Metadata = { title: "Terms and conditions" };

const SECTIONS = [
  {
    id: "01",
    title: "Research software",
    body: "BrainHemorrhageAI segments intracranial hemorrhage on a head CT and estimates volume. It is investigational. It is not a medical device, not a diagnosis, and not for triage or treatment.",
  },
  {
    id: "02",
    title: "Your file",
    body: "A volume you upload is processed on this machine so a model can draw a mask. Do not upload a scan you are not allowed to use. This page does not offer a clinical record.",
  },
  {
    id: "03",
    title: "Published numbers",
    body: "Dice, IoU, and volume error shown beside the models are published figures for models trained on 163 labeled BHSD scans, or README figures. They are not a score of the file you upload. 0.471 is a training EMA, not the SSL published Dice.",
  },
  {
    id: "04",
    title: "No warranty",
    body: "The masks and millilitres can be wrong, including on epidural hemorrhage. You use the output at your own risk. Nothing here replaces a qualified reader.",
  },
  {
    id: "05",
    title: "Sign-in",
    body: "The login page keeps an email in this browser tab only. It does not open an account, and the password is not stored.",
  },
] as const;

export default function Page() {
  return (
    <section className="bp-chapter">
      <header className="bp-pagehead">
        <div className="bp-shell">
          <h1>Terms and conditions.</h1>
          <p>These terms cover this local research build. They were written for 2 December 2026.</p>
        </div>
      </header>
      <div className="bp-shell bp-terms" style={{ paddingTop: 16, paddingBottom: 96 }}>
        {SECTIONS.map((section) => (
          <article key={section.id}>
            <p className="bp-caption">{section.id}</p>
            <h2>{section.title}</h2>
            <p className="bp-body">{section.body}</p>
          </article>
        ))}
        <p className="bp-small" style={{ marginTop: 32 }}>{RESEARCH_DISCLAIMER}</p>
        <p style={{ marginTop: 24 }}>
          <Link className="bp-link" href="/login">Go to login →</Link>
        </p>
      </div>
    </section>
  );
}
