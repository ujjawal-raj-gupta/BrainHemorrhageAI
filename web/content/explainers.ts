/** Plain-language copy for tooltips and the methods accordion. No clinical advice. */

export const METRIC_TOOLTIPS = {
  dice:
    "Overlap between a model's mask and the expert mask, from 0 (none) to 1 (identical). Published values come from the locked BHSD test, not from your scan.",
  iou: "Shared area divided by combined area of the model's mask and the expert mask. Always lower than Dice for the same masks.",
  confidence:
    "How certain the model's own scores look on this scan. A research score, not a clinical probability, and not a measure of accuracy.",
  volume_error: "Average absolute difference between predicted and expert hemorrhage volume on the locked test. Lower is better.",
  inference_time: "Time the model needs to analyse one scan.",
  volume: "Predicted hemorrhage voxels multiplied by the scan's voxel size, in millilitres.",
  processing_time: "Server time from receiving the scan to writing the summary.",
} as const;

export const LEARN_ACCORDION = [
  {
    id: "hemorrhage-types",
    title: "Which hemorrhage types are segmented",
    body: "Five subtypes, each drawn in its own colour: epidural (EDH, red), subdural (SDH, yellow), subarachnoid (SAH, cyan), intraparenchymal (IPH, green), and intraventricular (IVH, magenta). The labels come from research datasets, not from a radiologist's report on your scan.",
  },
  {
    id: "models",
    title: "How the four models differ",
    body: "MONAI is a 2.5D U-Net that reads three neighbouring slices at a time; it finishes in about 20 seconds on CPU. nnU-Net is a 3D network configured automatically from the data; it takes about five minutes. The nnU-Net Ensemble averages two nnU-Net folds and takes about twice as long. SSL is an nnU-Net trained on 163 expert-labelled scans plus 800 masks produced by a teacher model.",
  },
  {
    id: "dice",
    title: "What Dice means here",
    body: "Dice compares two masks: twice the shared voxels divided by the total voxels in both. The published figure is macro Dice, the mean over the five subtypes, pooled over the 29 locked BHSD test cases. A scan you upload has no expert mask, so the page cannot compute Dice for it.",
  },
  {
    id: "ssl",
    title: "Why SSL's test Dice is 0.402, not the 0.471 training EMA",
    body: "0.402 is SSL's macro Dice on the locked BHSD test. 0.471 is an exponential moving average of validation Dice during training, which the training code logs to choose checkpoints. Only the locked-test figure measures performance on unseen data.",
  },
  {
    id: "edh",
    title: "Why epidural hemorrhage scores so low",
    body: "An epidural hemorrhage is usually a thin lens pressed against the skull, so a boundary error of a voxel or two removes much of the overlap. On the locked test MONAI reaches EDH Dice 0.011 and SSL 0.108. A planned experiment to address this is gated behind missing split and teacher-mask files, so nothing has been retrained.",
  },
  {
    id: "confidence",
    title: "What the confidence score is",
    body: "Confidence summarises the model's own probability scores across the predicted region. High confidence does not mean the mask is correct; models are often confidently wrong on unusual scans. It is unavailable when a model does not export probabilities, and no default value is substituted.",
  },
  {
    id: "volume",
    title: "How volume is calculated",
    body: "The number of voxels assigned to each subtype, multiplied by the voxel size from the scan header and converted to millilitres. Models often disagree by several millilitres on the same scan; on the locked test the mean absolute error ranges from 14.3 to 19.5 mL.",
  },
] as const;
