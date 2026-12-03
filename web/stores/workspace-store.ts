"use client";

import { create } from "zustand";

import type { ComparePresetId } from "@/features/workspace/compare-presets";

export type ModelMode = "monai" | "nnunet" | "ssl" | "semi" | "compare";
export type { ComparePresetId };

export type RunPhase =
  | "idle"
  | "ready"
  | "running"
  | "complete"
  | "error";

export type SubtypeVolume = {
  code: string;
  fullName: string;
  volumeMl: number;
  percent: number;
  isPrimary: boolean;
};

export type ModelResult = {
  modelId: string;
  displayName: string;
  predictionId?: string;
  subtype: string;
  subtypeFull: string;
  volumeMl: number;
  confidence: number | null;
  inferenceSeconds: number;
  processingSeconds: number;
  hemorrhageDetected?: boolean;
  subtypeVolumes: SubtypeVolume[];
  narrative?: string | null;
  limitations?: string[];
  severityStatus?: string | null;
  overlaySrc: string;
  overlay3dSrc?: string | null;
  originalSrc?: string | null;
};

export type RunStage = { stage: string; label: string; seconds: number; done: boolean };

export type ModelRun = {
  modelId: string;
  status: "waiting" | "running" | "done" | "failed";
  stage: string | null;
  stages: RunStage[];
  elapsedSec: number;
  /** False when the API has no job endpoint and cannot report stages. */
  stagesReported: boolean;
  error: string | null;
};

type WorkspaceState = {
  file: File | null;
  fileName: string | null;
  fileSize: number | null;
  mode: ModelMode;
  comparePreset: ComparePresetId;
  phase: RunPhase;
  elapsedMs: number;
  errorMessage: string | null;
  results: ModelResult[];
  originalPreviewUrl: string | null;
  runs: ModelRun[];
  setRuns: (runs: ModelRun[]) => void;
  updateRun: (index: number, patch: Partial<ModelRun>) => void;
  setMode: (mode: ModelMode) => void;
  setComparePreset: (preset: ComparePresetId) => void;
  setFile: (file: File | null) => void;
  setPhase: (phase: RunPhase) => void;
  setElapsedMs: (ms: number) => void;
  setError: (message: string | null) => void;
  setResults: (results: ModelResult[]) => void;
  clearResults: () => void;
  setOriginalPreviewUrl: (url: string | null) => void;
};

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  file: null,
  fileName: null,
  fileSize: null,
  mode: "monai",
  comparePreset: "all",
  phase: "idle",
  elapsedMs: 0,
  errorMessage: null,
  results: [],
  originalPreviewUrl: null,
  runs: [],
  setRuns: (runs) => set({ runs }),
  updateRun: (index, patch) =>
    set((state) => ({
      runs: state.runs.map((run, i) => (i === index ? { ...run, ...patch } : run)),
    })),
  setMode: (mode) => set({ mode }),
  setComparePreset: (comparePreset) => set({ comparePreset }),
  setFile: (file) =>
    set({
      file,
      fileName: file?.name ?? null,
      fileSize: file?.size ?? null,
      phase: file ? "ready" : "idle",
      results: [],
      errorMessage: null,
      elapsedMs: 0,
      originalPreviewUrl: null,
      runs: [],
    }),
  setPhase: (phase) => set({ phase }),
  setElapsedMs: (elapsedMs) => set({ elapsedMs }),
  setError: (errorMessage) =>
    set({ errorMessage, phase: errorMessage ? "error" : "idle" }),
  setResults: (results) => set({ results, phase: "complete" }),
  clearResults: () => set({ results: [] }),
  setOriginalPreviewUrl: (originalPreviewUrl) => set({ originalPreviewUrl }),
}));
