import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { EXTERNAL_STATUS } from "@/content/external";
import { COHORT_LABEL, type Figure, LOCKED_TEST, PUBLISHED_MODELS, publishedModel } from "@/content/registry";

const figures = (m: (typeof PUBLISHED_MODELS)[number]): [string, Figure][] => [
  ["macroDice", m.macroDice],
  ["iou", m.iou],
  ["volumeErrorMl", m.volumeErrorMl],
  ["edhDice", m.edhDice],
];

describe("published registry figures", () => {
  it("names a known cohort for every figure", () => {
    for (const model of PUBLISHED_MODELS) {
      for (const [name, figure] of figures(model)) {
        expect(COHORT_LABEL[figure.cohort], `${model.id}.${name}`).toBeTruthy();
      }
    }
  });

  it("keeps the locked macro Dice values", () => {
    const dice = Object.fromEntries(PUBLISHED_MODELS.map((m) => [m.id, m.macroDice.display]));
    expect(dice).toEqual({
      monai_best30h: "0.257",
      nnunet_fold0: "0.455",
      nnunet_ssl_2fold: "0.489",
      nnunet_dataset502_semi: "0.402",
    });
    expect(PUBLISHED_MODELS.every((m) => m.macroDice.cohort === "locked-test")).toBe(true);
    expect(LOCKED_TEST.estimand).toContain("classes 1–5");
  });

  it("shows SSL as 0.402 and labels 0.471 only as the training EMA", () => {
    const ssl = publishedModel("nnunet_dataset502_semi")!;
    expect(ssl.name).toBe("SSL");
    expect(ssl.macroDice.value).toBeCloseTo(0.401539, 6);
    expect(ssl.trainingEmaDice?.display).toBe("0.471");
    expect(ssl.trainingEmaDice?.cohort).toBe("training-ema");
    for (const [, figure] of figures(ssl)) expect(figure.display).not.toContain("0.471");
  });

  it("does not publish IoU values that have no registry entry", () => {
    expect(publishedModel("monai_best30h")!.iou.cohort).toBe("not-scored");
    expect(publishedModel("monai_best30h")!.iou.value).toBeNull();
    expect(publishedModel("nnunet_fold0")!.iou.cohort).toBe("not-scored");
    expect(publishedModel("nnunet_fold0")!.iou.value).toBeNull();
    expect(publishedModel("nnunet_ssl_2fold")!.iou.cohort).toBe("locked-test");
  });

  it("carries no value for unscored figures", () => {
    for (const model of PUBLISHED_MODELS) {
      for (const [name, figure] of figures(model)) {
        if (figure.cohort === "not-scored") expect(figure.value, `${model.id}.${name}`).toBeNull();
      }
    }
  });
});

describe("external check content", () => {
  it("shows no Seg-CQ500 score for a model that is not scored", () => {
    for (const entry of EXTERNAL_STATUS) {
      if (entry.status !== "scored") expect(entry.binaryDice, entry.id).toBeNull();
    }
  });
});

describe("rendered copy", () => {
  const sources: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(name) && !name.endsWith(".test.ts")) sources.push(path);
    }
  };
  for (const dir of ["components", "features", "content", "app"]) walk(join(__dirname, "..", dir));

  it("never presents 0.471 outside the training-EMA context", () => {
    for (const path of sources) {
      const text = readFileSync(path, "utf8");
      for (const line of text.split("\n")) {
        if (line.includes("0.471")) {
          expect(/EMA|training|ema/i.test(line), `${path}: ${line.trim()}`).toBe(true);
        }
      }
    }
  });
});
