/**
 * Published figures shown in the UI. Every value names the cohort it comes
 * from. Sources: config/experiments/registry.yaml and
 * config/research/protocol.yaml.
 *
 * Do not edit a number here without changing its source first.
 * MONAI and nnU-Net IoU are not shown. Older README copies printed 0.163 and
 * 0.313 without an evaluation artifact. Ensemble IoU 0.343 is in the registry.
 */

export type Cohort =
  | "locked-test"
  | "training-ema"
  | "readme-only"
  | "not-scored"
  | "this-scan";

export const COHORT_LABEL: Record<Cohort, string> = {
  "locked-test": "Trained on 163 labeled scans",
  "training-ema": "Training EMA, not the published Dice",
  "readme-only": "README figure; not in the experiment registry",
  "not-scored": "Not scored",
  "this-scan": "This scan only",
};

export type Figure = {
  value: number | null;
  display: string;
  cohort: Cohort;
};

export type ApiModelId =
  | "monai_best30h"
  | "nnunet_fold0"
  | "nnunet_ssl_2fold"
  | "nnunet_dataset502_semi";

export type PublishedModel = {
  id: ApiModelId;
  name: string;
  summary: string;
  architecture: string;
  macroDice: Figure;
  iou: Figure;
  volumeErrorMl: Figure;
  edhDice: Figure;
  trainingEmaDice?: Figure;
  /** CPU wall-clock range for one scan, seconds, from the registry speed notes. */
  expectedCpuSeconds: { low: number; high: number; source: string };
  note: string;
};

const fig = (value: number | null, display: string, cohort: Cohort): Figure => ({
  value,
  display,
  cohort,
});

export const TRAINING_SET = {
  cases: 163,
  description: "Labeled BHSD scans the models were trained on",
} as const;

export const LOCKED_TEST = {
  dataset: "BHSD (Wu et al., arXiv:2308.11298)",
  estimand: "Pooled macro Dice over classes 1–5 (EDH, SDH, SAH, IPH, IVH)",
} as const;

export const PUBLISHED_MODELS: readonly PublishedModel[] = [
  {
    id: "monai_best30h",
    name: "MONAI",
    summary: "Fast 2.5D U-Net for interactive demos",
    architecture: "MONAI 2D U-Net, three adjacent slices as input",
    macroDice: fig(0.257375, "0.257", "locked-test"),
    iou: fig(null, "Not in registry", "not-scored"),
    volumeErrorMl: fig(19.533, "19.5 mL", "locked-test"),
    edhDice: fig(0.011, "0.011", "locked-test"),
    expectedCpuSeconds: { low: 19, high: 22, source: "registry: CPU API demos ~19–22 s/case" },
    note: "Weakest on epidural hemorrhage (EDH Dice about 0.011).",
  },
  {
    id: "nnunet_fold0",
    name: "nnU-Net",
    summary: "3D full-resolution V1 research comparator",
    architecture: "nnU-Net 3d_fullres, fold 0",
    macroDice: fig(0.454723, "0.455", "locked-test"),
    iou: fig(null, "Not in registry", "not-scored"),
    volumeErrorMl: fig(14.3178, "14.3 mL", "locked-test"),
    edhDice: fig(0.207, "0.207", "locked-test"),
    expectedCpuSeconds: { low: 300, high: 360, source: "registry: locked-test CPU mean 327.64 s/case" },
    note: "Lowest volume error of the four.",
  },
  {
    id: "nnunet_ssl_2fold",
    name: "nnU-Net Ensemble",
    summary: "Two nnU-Net folds with averaged softmax",
    architecture: "nnU-Net 3d_fullres, folds 0 and 1",
    macroDice: fig(0.488552, "0.489", "locked-test"),
    iou: fig(0.342806, "0.343", "locked-test"),
    volumeErrorMl: fig(18.5048, "18.5 mL", "locked-test"),
    edhDice: fig(null, "Not reported", "not-scored"),
    expectedCpuSeconds: { low: 600, high: 720, source: "registry: about 2× V1 nnU-Net" },
    note: "Headline registry Dice. Higher overlap than nnU-Net, worse volume error.",
  },
  {
    id: "nnunet_dataset502_semi",
    name: "SSL",
    summary: "Semi-supervised nnU-Net: 163 expert labels plus 800 teacher masks",
    architecture: "nnU-Net 3d_fullres, Dataset502",
    macroDice: fig(0.401539, "0.402", "locked-test"),
    iou: fig(null, "Not scored", "not-scored"),
    volumeErrorMl: fig(null, "Not scored", "not-scored"),
    edhDice: fig(0.108, "0.108", "locked-test"),
    trainingEmaDice: fig(0.471114, "0.471", "training-ema"),
    expectedCpuSeconds: { low: 300, high: 360, source: "registry: similar to V1 nnU-Net" },
    note: "Teacher masks lowered overlap below the expert-only nnU-Net.",
  },
] as const;

export const SUBTYPES = [
  { label: 1, code: "EDH", name: "Epidural", color: "#ff0000" },
  { label: 2, code: "SDH", name: "Subdural", color: "#ffff00" },
  { label: 3, code: "SAH", name: "Subarachnoid", color: "#00ffff" },
  { label: 4, code: "IPH", name: "Intraparenchymal", color: "#00ff00" },
  { label: 5, code: "IVH", name: "Intraventricular", color: "#ff00ff" },
] as const;

export function publishedModel(id: string): PublishedModel | undefined {
  return PUBLISHED_MODELS.find((model) => model.id === id);
}

export function formatDuration(seconds: number): string {
  if (seconds < 90) return `${Math.round(seconds)}\u00a0s`;
  const minutes = seconds / 60;
  return minutes < 10
    ? `${new Intl.NumberFormat("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(minutes)}\u00a0min`
    : `${Math.round(minutes)}\u00a0min`;
}

export function expectedRangeLabel(model: PublishedModel): string {
  const { low, high } = model.expectedCpuSeconds;
  return `${formatDuration(low)}–${formatDuration(high)} on CPU`;
}
