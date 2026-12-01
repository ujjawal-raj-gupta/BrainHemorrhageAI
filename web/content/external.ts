/**
 * Seg-CQ500 external check status. Numbers come only from
 * reports/external_dataset/seg_cq500/predictions/<model_id>/summary.json after
 * `evaluate_external_binary.py --aggregate`. Leave `binaryDice` null until then.
 */

import type { ApiModelId } from "@/content/registry";

export type ExternalStatus = "scoring" | "blocked" | "scored";

export type ExternalModelStatus = {
  id: ApiModelId;
  status: ExternalStatus;
  note: string;
  binaryDice: { mean: number; median: number; ciLow: number; ciHigh: number } | null;
};

export const SEG_CQ500 = {
  name: "Seg-CQ500",
  cases: 51,
  cohortLabel: "Seg-CQ500 external, 51 cases, all hemorrhage-positive",
  source: "CQ500 head CTs (Qure.ai) with binary hemorrhage masks from Karolinska (Spahr et al.)",
  role: "Secondary generalization check. The locked BHSD result remains the main result.",
  protocol: "reports/external_dataset/seg_cq500/PROTOCOL.md",
} as const;

export const EXTERNAL_STATUS: readonly ExternalModelStatus[] = [
  {
    id: "monai_best30h",
    status: "scoring",
    note: "Parity with stored BHSD predictions passed exactly. Scoring all 51 cases on CPU.",
    binaryDice: null,
  },
  {
    id: "nnunet_fold0",
    status: "blocked",
    note: "Parity gate blocked: the stored reference scored a different scan, and no valid per-case reference exists.",
    binaryDice: null,
  },
  {
    id: "nnunet_ssl_2fold",
    status: "blocked",
    note: "Waits on the nnU-Net parity gate.",
    binaryDice: null,
  },
  {
    id: "nnunet_dataset502_semi",
    status: "blocked",
    note: "Waits on the nnU-Net parity gate.",
    binaryDice: null,
  },
] as const;
