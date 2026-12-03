"use client";

import Link from "next/link";
import { useState } from "react";

import { RESEARCH_DISCLAIMER } from "@/lib/constants";
import { useWorkspaceStore } from "@/stores/workspace-store";

function isNifti(name: string) {
  const lower = name.toLowerCase();
  return lower.endsWith(".nii") || lower.endsWith(".nii.gz");
}

export function UploadPage() {
  const fileName = useWorkspaceStore((s) => s.fileName);
  const setFile = useWorkspaceStore((s) => s.setFile);
  const [over, setOver] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const take = (next: File | null) => {
    if (!next) return;
    if (!isNifti(next.name)) {
      setNotice(`${next.name} is not a NIfTI file. Choose a .nii or .nii.gz volume.`);
      return;
    }
    setNotice(null);
    setFile(next);
  };

  return (
    <section className="bp-upload">
      <div className="bp-pagehead">
        <div className="bp-shell">
          <h1>Place the volume here.</h1>
          <p>A head CT in NIfTI. It stays in this browser until you run a model. This page does not score the scan.</p>
        </div>
      </div>
      <div className="bp-shell" style={{ paddingTop: 8, paddingBottom: 96 }}>
        <label className={`bp-drop ${over ? "is-over" : ""}`}>
          <p className="bp-caption" style={{ color: "#536F88" }}>NIfTI · .nii or .nii.gz</p>
          <p className="title">{over ? "Release the file." : "Drop the CT."}</p>
          <p className="bp-small">Or click this sheet and choose a file.</p>
          <input
            type="file"
            name="ct-volume"
            accept=".nii,.nii.gz"
            autoComplete="off"
            onChange={(event) => take(event.target.files?.[0] ?? null)}
            onDragEnter={() => setOver(true)}
            onDragLeave={() => setOver(false)}
            onDrop={() => setOver(false)}
          />
        </label>
        {notice ? <p className="bp-alert" role="alert">{notice}</p> : null}
        <div className="bp-chosen">
          <div>
            <p className="bp-caption">Chosen volume</p>
            <p style={{ margin: "8px 0 0", fontFamily: "var(--font-cond), Roboto Condensed, Arial, sans-serif", fontSize: 36, lineHeight: 1, letterSpacing: "-0.03em" }}>
              {fileName ?? "None yet"}
            </p>
          </div>
          <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
            {fileName ? (
              <button type="button" className="bp-link" onClick={() => setFile(null)}>
                Remove
              </button>
            ) : null}
            {fileName ? (
              <Link className="bp-fill" href="/analyse">Analyse this scan</Link>
            ) : (
              <button type="button" className="bp-fill" disabled>Analyse this scan</button>
            )}
          </div>
        </div>
        <p className="bp-small" style={{ marginTop: 28, maxWidth: 640 }}>{RESEARCH_DISCLAIMER}</p>
      </div>
    </section>
  );
}
