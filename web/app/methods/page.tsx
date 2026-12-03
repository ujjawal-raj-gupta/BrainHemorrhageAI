import type { Metadata } from "next";

import { SUBTYPES, TRAINING_SET, expectedRangeLabel, publishedModel } from "@/content/registry";

export const metadata: Metadata = { title: "Methods" };

export default function Page() {
  const monai = publishedModel("monai_best30h");
  const nnunet = publishedModel("nnunet_fold0");
  const ensemble = publishedModel("nnunet_ssl_2fold");
  const ssl = publishedModel("nnunet_dataset502_semi");
  if (!monai || !nnunet || !ensemble || !ssl) return null;

  return (
    <section className="bp-chapter">
      <div className="bp-pagehead">
        <div className="bp-shell">
          <h1>How a number is made.</h1>
          <p>These definitions apply to the published table. They are not recomputed from the file you upload.</p>
        </div>
      </div>
      <div className="bp-shell" style={{ paddingTop: 64, paddingBottom: 96 }}>
        <div className="bp-note-row">
          <article className="bp-note">
            <p className="bp-caption">01 Dice</p>
            <p className="bp-small">
              Dice is the overlap of a predicted class with the expert mask: 2|A∩B| divided by |A|+|B|. A perfect overlap is 1. No shared voxels is 0. Higher is better.
            </p>
            <p className="bp-small">
              Macro Dice averages that score over classes 1–5 and leaves the background class out. One class with almost no overlap pulls the average down even if the others agree.
            </p>
            <p className="bp-small">
              The published macro Dice figures belong to models trained on {TRAINING_SET.cases} labeled BHSD scans. They are not a score of the file you upload.
            </p>
          </article>
          <article className="bp-note">
            <p className="bp-caption">02 Volume</p>
            <p className="bp-small">
              A class volume counts that class’s voxels and multiplies by the scan’s x, y, and z spacing. Divide by 1,000 and the unit is millilitres. The total is the sum of the five hemorrhage classes.
            </p>
            <p className="bp-small">
              Volume error is the absolute difference between the predicted total and the expert total, in millilitres. Lower is better. {nnunet.name} {nnunet.volumeErrorMl.display}. Ensemble {ensemble.volumeErrorMl.display}. {monai.name} {monai.volumeErrorMl.display}. {ssl.name} volume error was not scored.
            </p>
            <p className="bp-small">
              Millilitres in a report are this file only. They are not the published volume error.
            </p>
          </article>
          <article className="bp-note">
            <p className="bp-caption">03 SSL</p>
            <p className="bp-small">
              {ssl.summary}. {ssl.architecture}.
            </p>
            <p className="bp-small">
              Published macro Dice is {ssl.macroDice.display}. The training EMA {ssl.trainingEmaDice?.display} is the score tracked while training on the {TRAINING_SET.cases}. It is not the published Dice, and it is higher than that Dice.
            </p>
            <p className="bp-small">
              {ssl.note} The expert-only {nnunet.name} Dice is {nnunet.macroDice.display}.
            </p>
          </article>
        </div>
        <div className="bp-note-row">
          <article className="bp-note">
            <p className="bp-caption">04 Training</p>
            <p className="bp-small">
              BHSD (Wu et al., arXiv:2308.11298). The models were trained on {TRAINING_SET.cases} labeled scans. Macro Dice is pooled over classes 1–5 (EDH, SDH, SAH, IPH, IVH).
            </p>
            <p className="bp-small">
              {ensemble.name} {ensemble.macroDice.display} is the headline registry Dice. It overlaps more than {nnunet.name} ({nnunet.macroDice.display}) and has a worse volume error ({ensemble.volumeErrorMl.display} against {nnunet.volumeErrorMl.display}).
            </p>
            <p className="bp-small">
              {monai.name} is {monai.macroDice.display}. {monai.note} {monai.name} takes {expectedRangeLabel(monai)}. {nnunet.name} takes {expectedRangeLabel(nnunet)}. The ensemble is about twice the nnU-Net time.
            </p>
          </article>
          <article className="bp-note">
            <p className="bp-caption">05 This scan</p>
            <p className="bp-small">
              A report lists the largest marked class, that class’s share of the mark, the total marked volume, and any other class above zero. The colours are the model’s mask, not a radiologist’s contour.
            </p>
            <p className="bp-small">
              Study confidence is the model’s own score. It is not the chance that a person has a disease. A research severity label, when one is returned, is not a diagnosis.
            </p>
            <p className="bp-small">
              An empty mark is still a prediction. It can miss a bleed, especially an epidural one. The software is not a medical device and is not for clinical use.
            </p>
          </article>
          <article className="bp-note">
            <p className="bp-caption">06 What is not this Dice</p>
            <p className="bp-small">
              Classes: {SUBTYPES.map((item) => `${item.label} ${item.code} ${item.name}`).join(", ")}.
            </p>
            <p className="bp-small">
              IoU for {monai.name} is {monai.iou.display} and for {nnunet.name} is {nnunet.iou.display}. Both are README figures, not experiment-registry entries. Ensemble IoU is {ensemble.iou.display}. {ssl.name} IoU was not scored.
            </p>
            <p className="bp-small">
              EDH Dice: {monai.name} {monai.edhDice.display}, {nnunet.name} {nnunet.edhDice.display}, {ssl.name} {ssl.edhDice.display}. Ensemble EDH was not reported. Seg-CQ500 is a separate external check. It is not folded into these Dice figures.
            </p>
          </article>
        </div>
        <p className="bp-caption" style={{ marginTop: 28 }}>
          Chart order: MONAI {monai.macroDice.display}, SSL {ssl.macroDice.display}, nnU-Net {nnunet.macroDice.display}, nnU-Net Ensemble {ensemble.macroDice.display}.
        </p>
      </div>
    </section>
  );
}
