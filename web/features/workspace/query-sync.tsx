"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { COMPARE_PRESETS, type ComparePresetId } from "@/features/workspace/compare-presets";
import { type ModelMode, useWorkspaceStore } from "@/stores/workspace-store";

const MODES: readonly ModelMode[] = ["monai", "nnunet", "ssl", "semi", "compare"];

function isMode(value: string | null): value is ModelMode {
  return MODES.includes(value as ModelMode);
}

function isPreset(value: string | null): value is ComparePresetId {
  return COMPARE_PRESETS.some((preset) => preset.id === value);
}

/** Keep model choice in the query string so a link can reopen the same setup. */
export function WorkspaceQuerySync() {
  const params = useSearchParams();
  const mode = useWorkspaceStore((s) => s.mode);
  const comparePreset = useWorkspaceStore((s) => s.comparePreset);
  const setMode = useWorkspaceStore((s) => s.setMode);
  const setComparePreset = useWorkspaceStore((s) => s.setComparePreset);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const fromUrl = params.get("model");
    const preset = params.get("compare");
    if (isMode(fromUrl)) setMode(fromUrl);
    if (isPreset(preset)) setComparePreset(preset);
    setHydrated(true);
    // Read the URL once on entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const url = new URL(window.location.href);
    url.searchParams.set("model", mode);
    if (mode === "compare") url.searchParams.set("compare", comparePreset);
    else url.searchParams.delete("compare");
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) window.history.replaceState(null, "", next);
  }, [hydrated, mode, comparePreset]);

  return null;
}
