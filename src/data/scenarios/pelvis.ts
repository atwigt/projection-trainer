/**
 * Pelvis scenarios: the two rotation checks an AP pelvis is read for.
 *
 * Image analysis guideline (Martensen, Radiographic Image Analysis 6e, ch. 7,
 * AP pelvis): the sacrum and coccyx are aligned with the symphysis pubis, and
 * the iliac wings and obturator foramina are uniform in size. When the patient
 * is rotated, the sacrum swings toward one hip and the iliac wings stop
 * matching. The model has no obturator foramen (a convex hip bone cannot have
 * a hole in it), so these scenarios use the other two signs.
 *
 * As with the chest, nothing here states which way anything moves. Each
 * `evaluate` measures the projected images and picks the matching choice.
 */
import { type ImageResult, lineXAt } from "../../geometry/image";
import { lengthToken } from "../../geometry/units";
import type { PositioningState } from "../types";
import type { EvalContext, Fact, Scenario } from "./types";

const IN = 2.54;
const base: PositioningState = {
  presetId: "AP",
  yawOffset: 0,
  lordotic: 0,
  tilt: 0,
  crAngle: 0,
  sidCm: 40 * IN,
  gapCm: 5,
  beam: "divergent",
};
const state = (o: Partial<PositioningState>): PositioningState => ({ ...base, ...o });

const len = (v: number) => lengthToken(v);
/** cm on the image: smaller differences count as "no change" / "equal". */
const TOL = 0.1;

/**
 * +1 when the patient's left is toward +x on the displayed image, -1 when it
 * is toward -x. Read off the femoral heads rather than assumed, so it stays
 * right whether or not the image is mirrored for display.
 */
const leftDir = (img: ImageResult) =>
  Math.sign(img.landmarks.lFemHead.display[0] - img.landmarks.rFemHead.display[0]);

/**
 * Where the sacral midline sits relative to the symphysis, cm on the image,
 * + = toward the patient's LEFT. The sacral midline is the line through the
 * promontory and the coccyx, read at the symphysis's height on the image.
 */
function sacrumOffset(img: ImageResult): number {
  const L = img.landmarks;
  const symph = L.symphysis.display;
  const lineX = lineXAt([L.promontory.display, L.coccyx.display], symph[1]);
  return (lineX - symph[0]) * leftDir(img);
}

/** Coccyx tip relative to the symphysis, cm on the image, + = toward the patient's left. */
const coccyxOffset = (img: ImageResult) =>
  (img.landmarks.coccyx.display[0] - img.landmarks.symphysis.display[0]) * leftDir(img);

/** Projected width of each iliac wing: medial (SI) end to lateral edge, cm on the image. */
const wings = (img: ImageResult) => ({
  r: Math.abs(img.landmarks.rWingLat.display[0] - img.landmarks.rSIJoint.display[0]),
  l: Math.abs(img.landmarks.lWingLat.display[0] - img.landmarks.lSIJoint.display[0]),
});

const sideOf = (v: number) => (v > 0 ? "left" : "right");

function sacrumFacts(ctx: EvalContext): Fact[] {
  return [
    {
      label: "Sacral midline → symphysis (+ = pt's left)",
      before: sacrumOffset(ctx.before),
      after: sacrumOffset(ctx.after),
      unit: "cm",
      signed: true,
    },
    {
      label: "Coccyx → symphysis (+ = pt's left)",
      before: coccyxOffset(ctx.before),
      after: coccyxOffset(ctx.after),
      unit: "cm",
      signed: true,
    },
    { label: "Coccyx OID", before: ctx.before.landmarks.coccyx.oidCm, after: ctx.after.landmarks.coccyx.oidCm, unit: "cm" },
    { label: "Symphysis OID", before: ctx.before.landmarks.symphysis.oidCm, after: ctx.after.landmarks.symphysis.oidCm, unit: "cm" },
  ];
}

function wingFacts(ctx: EvalContext): Fact[] {
  const b = wings(ctx.before);
  const a = wings(ctx.after);
  return [
    { label: "R iliac wing width on image", before: b.r, after: a.r, unit: "cm" },
    { label: "L iliac wing width on image", before: b.l, after: a.l, unit: "cm" },
    { label: "R wing lateral edge OID", before: ctx.before.landmarks.rWingLat.oidCm, after: ctx.after.landmarks.rWingLat.oidCm, unit: "cm" },
    { label: "L wing lateral edge OID", before: ctx.before.landmarks.lWingLat.oidCm, after: ctx.after.landmarks.lWingLat.oidCm, unit: "cm" },
  ];
}

export const pelvisScenarios: Scenario[] = [
  {
    id: "ap-pelvis-rpo",
    title: "AP pelvis: left side lifted (RPO)",
    topic: "Rotation",
    prompt:
      "A patient on the table for an AP pelvis rolls slightly onto the right side, so the left side lifts off the table (≈ 10° RPO).",
    question: "Where do the sacrum and coccyx end up relative to the symphysis pubis?",
    choices: [
      { id: "left", text: "Shifted toward the patient's left hip" },
      { id: "right", text: "Shifted toward the patient's right hip" },
      { id: "aligned", text: "Still lined up with the symphysis" },
    ],
    start: state({}),
    end: state({ yawOffset: -10 }),
    focus: ["promontory", "coccyx", "symphysis"],
    evaluate(ctx) {
      const a = sacrumOffset(ctx.after);
      const b = sacrumOffset(ctx.before);
      const correct = Math.abs(a) <= TOL ? "aligned" : a > 0 ? "left" : "right";
      const symphOid = ctx.after.landmarks.symphysis.oidCm;
      const coccyxOid = ctx.after.landmarks.coccyx.oidCm;
      const par = ctx.compute({ ...ctx.end, beam: "parallel" });
      const pa = sacrumOffset(par);
      return {
        correct,
        facts: sacrumFacts(ctx),
        explanation: [
          `The patient is now ${ctx.after.position.name}. Before, the sacral midline ran ${len(Math.abs(b))} from the symphysis, which is lined up. Now it runs ${len(Math.abs(a))} to the patient's ${sideOf(a)} of it.`,
          `Why: the symphysis is at the front of the pelvis (OID ${len(symphOid)}) and the sacrum and coccyx are at the back, close to the IR (coccyx OID ${len(coccyxOid)}). Turning the pelvis about its long axis sweeps front and back structures sideways in opposite directions, so the two stop lining up.`,
          `So the sacrum and coccyx point toward the patient's ${sideOf(a)} hip, the hip that was lifted away from the table. That is the reading your image analysis book gives for an RPO: the sacrum is rotated toward the elevated side.`,
          `Check: with a parallel beam (no magnification) the offset is ${len(Math.abs(pa))} toward the patient's ${sideOf(pa)}, nearly the same. The shift comes from the rotation, not from beam divergence.`,
        ],
      };
    },
  },
  {
    id: "ap-pelvis-lpo",
    title: "AP pelvis: right side lifted (LPO)",
    topic: "Rotation",
    prompt:
      "This time the patient rolls slightly onto the left side, so the right side lifts off the table (≈ 10° LPO).",
    question: "Which iliac wing looks wider on the image?",
    choices: [
      { id: "right", text: "The right iliac wing" },
      { id: "left", text: "The left iliac wing" },
      { id: "equal", text: "Neither, they stay the same width" },
    ],
    start: state({}),
    end: state({ yawOffset: 10 }),
    focus: ["rSIJoint", "rWingLat", "lSIJoint", "lWingLat"],
    evaluate(ctx) {
      const b = wings(ctx.before);
      const a = wings(ctx.after);
      const correct = Math.abs(a.r - a.l) <= TOL ? "equal" : a.r > a.l ? "right" : "left";
      const widerSide = a.l > a.r ? "left" : "right";
      const narrowerSide = widerSide === "left" ? "right" : "left";
      const widerLm = ctx.after.landmarks[widerSide === "left" ? "lWingLat" : "rWingLat"];
      const narrowerLm = ctx.after.landmarks[narrowerSide === "left" ? "lWingLat" : "rWingLat"];
      return {
        correct,
        facts: wingFacts(ctx),
        explanation: [
          `The patient is now ${ctx.after.position.name}. Before, both iliac wings measured ${len(b.r)} across on the image. Now the ${widerSide} wing measures ${len(Math.max(a.r, a.l))} and the ${narrowerSide} wing ${len(Math.min(a.r, a.l))}.`,
          `Why: each iliac wing is a curved plate that faces forward and inward, not straight at the tube. On a straight AP it is already turned partly edge-on to the beam. The side that rolls toward the table turns its wing flatter to the IR, so it spreads out on the image. The side that lifts turns its wing more edge-on, so it narrows.`,
          `Here the ${widerSide} wing is on the side resting on the table (its lateral edge OID ${len(widerLm.oidCm)}, against ${len(narrowerLm.oidCm)} on the ${narrowerSide}). That matches your image analysis book: on an AP pelvis, the wider ilium is on the side rotated toward the IR.`,
        ],
      };
    },
  },
];
