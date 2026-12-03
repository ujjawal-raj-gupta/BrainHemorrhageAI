import type { Metadata } from "next";
import Link from "next/link";

import { Workspace } from "@/components/site/workspace";
import { RESEARCH_DISCLAIMER } from "@/lib/constants";

export const metadata: Metadata = { title: "Analyse a scan" };

export default function Page() {
  return (
    <section className="bp-paper">
      <div className="bp-pagehead">
        <div className="bp-shell">
          <h1>Choose a model. Run it.</h1>
          <p>The file comes from the upload page. MONAI is the short run. nnU-Net takes minutes on CPU.</p>
        </div>
      </div>
      <div className="bp-shell" style={{ paddingTop: 64, paddingBottom: 96 }}>
        <p className="bp-body" style={{ maxWidth: 640, marginBottom: 40 }}>{RESEARCH_DISCLAIMER}</p>
        <Workspace />
        <p style={{ marginTop: 32 }}>
          <Link className="bp-link" href="/upload">Change the uploaded file →</Link>
        </p>
      </div>
    </section>
  );
}
