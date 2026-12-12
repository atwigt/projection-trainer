/**
 * Elbow scenarios: the radial head against the ulna, which is how an AP elbow
 * and its two obliques are checked for rotation.
 *
 * Image analysis guideline (Martensen, Radiographic Image Analysis 6e, ch. 4):
 * on an AP about 1/8 of the radial head superimposes the ulna, more when the
 * elbow is rotated internally and less when it is rotated externally; a 45
 * degree medial oblique puts about 3/4 of the head over the ulna; a 45 degree
 * lateral oblique leaves the head clear of it.
 *
 * As with the chest and the pelvis, nothing here states the answer. Each
 * `evaluate` measures the projected images (src/geometry/radialHeadOverlap.ts)
 * and picks the matching choice.
 */
import { eighthsText, radialHeadOverUlna } from "../../geometry/radialHeadOverlap";
import type { ImageResult } from "../../geometry/image";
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
  gapCm: 1.5,
  beam: "divergent",
};
const state = (o: Partial<PositioningState>): PositioningState => ({ ...base, ...o });

const len = (v: number) => lengthToken(v);
const pct = (f: number) => `${Math.round(f * 100)}%`;

/** Share of the radial head's width over the ulna, 0-1. Every scenario state is an AP or an oblique. */
const over = (img: ImageResult) => radialHeadOverUlna(img)?.fraction ?? 0;

/** Within this much of the AP's own reading counts as "no change". */
const SAME = 0.03;

function facts(ctx: EvalContext): Fact[] {
  const b = radialHeadOverUlna(ctx.before);
  const a = radialHeadOverUlna(ctx.after);
  return [
    { label: "Radial head over the ulna", before: (b?.fraction ?? 0) * 100, after: (a?.fraction ?? 0) * 100, unit: "%" },
    { label: "Radial head width over the ulna", before: b?.overWidth ?? 0, after: a?.overWidth ?? 0, unit: "cm" },
    { label: "Radial head width on image", before: b?.headWidth ?? 0, after: a?.headWidth ?? 0, unit: "cm" },
  ];
}

/** The oblique choices, and the reading the book gives for each. */
const OBLIQUE_CHOICES = [
  { id: "three-quarters", text: "About 3/4 of it", target: 0.75 },
  { id: "eighth", text: "About 1/8, the same as the AP", target: 0.125 },
  { id: "clear", text: "None: the radial head is clear of the ulna", target: 0 },
];
const nearestOblique = (f: number) =>
  OBLIQUE_CHOICES.reduce((best, c) => (Math.abs(c.target - f) < Math.abs(best.target - f) ? c : best)).id;

export const elbowScenarios: Scenario[] = [
  {
    id: "ap-elbow-internal",
    title: "AP elbow: hand turned in a little",
    topic: "Rotation",
    prompt:
      "On a straight AP elbow the epicondyles are parallel with the IR. The patient lets the arm roll inward, so the elbow turns about 15° internally (medially).",
    question: "Compared with the 1/8 on a straight AP, how much of the radial head now lies over the ulna?",
    choices: [
      { id: "more", text: "More than 1/8" },
      { id: "less", text: "Less than 1/8" },
      { id: "same", text: "Still about 1/8" },
    ],
    start: state({}),
    end: state({ yawOffset: 15 }),
    focus: ["radialHead", "medEpicondyle", "latEpicondyle"],
    evaluate(ctx) {
      const b = over(ctx.before);
      const a = over(ctx.after);
      const correct = Math.abs(a - b) <= SAME ? "same" : a > b ? "more" : "less";
      const ext = over(ctx.compute({ ...ctx.end, yawOffset: -15 }));
      return {
        correct,
        facts: facts(ctx),
        explanation: [
          `On the straight AP, ${pct(b)} of the radial head's width lies over the ulna, ${eighthsText(b)}. Turned 15° internally it is ${pct(a)}, ${eighthsText(a)}.`,
          "Why: the radial head sits in front of the ulna and to its lateral side. Turning the elbow inward swings the front of the joint toward the medial side, so the radial head slides across the ulna.",
          `Turn it 15° the other way (externally) and the overlap drops to ${pct(ext)}. So more than 1/8 means the elbow was rotated internally, and less means externally. That is the reading your image analysis book gives for the AP elbow.`,
        ],
      };
    },
  },
  {
    id: "elbow-medial-oblique",
    title: "AP oblique elbow: 45° medial rotation",
    topic: "Rotation",
    prompt: "From the AP, the elbow is rotated internally until the epicondyles are at 45° to the IR (medial oblique).",
    question: "About how much of the radial head lies over the ulna now?",
    choices: OBLIQUE_CHOICES.map(({ id, text }) => ({ id, text })),
    start: state({}),
    end: state({ presetId: "OBL_INT" }),
    focus: ["radialHead", "medEpicondyle", "latEpicondyle"],
    evaluate(ctx) {
      const b = over(ctx.before);
      const a = over(ctx.after);
      const r = radialHeadOverUlna(ctx.after);
      const par = over(ctx.compute({ ...ctx.end, beam: "parallel" }));
      return {
        correct: nearestOblique(a),
        facts: facts(ctx),
        explanation: [
          `The overlap goes from ${pct(b)} on the AP to ${pct(a)} at 45° medial: ${len(r?.overWidth ?? 0)} of the head's ${len(r?.headWidth ?? 0)} width, ${eighthsText(a)}.`,
          "Why: the same inward turn as before, carried to 45°, slides most of the radial head behind the ulna. That is what puts the coronoid process in profile on this view.",
          `Your image analysis book gives about 3/4 for an accurate medial oblique. Less than that means the elbow is short of 45°, and more means it went past 45°.` +
            (a > 0.8
              ? ` This model's bones are approximate and read a little over 3/4 at exactly 45°, so take its number as "about 3/4", not as an exact target.`
              : ""),
          `Check: with a parallel beam (no magnification) it reads ${pct(par)}, nearly the same. The overlap comes from the rotation, not from beam divergence.`,
        ],
      };
    },
  },
  {
    id: "elbow-lateral-oblique",
    title: "AP oblique elbow: 45° lateral rotation",
    topic: "Rotation",
    prompt: "From the AP, the elbow is rotated externally until the epicondyles are at 45° to the IR (lateral oblique).",
    question: "About how much of the radial head lies over the ulna now?",
    choices: OBLIQUE_CHOICES.map(({ id, text }) => ({ id, text })),
    start: state({}),
    end: state({ presetId: "OBL_EXT" }),
    focus: ["radialHead", "medEpicondyle", "latEpicondyle"],
    evaluate(ctx) {
      const b = over(ctx.before);
      const a = over(ctx.after);
      const r = radialHeadOverUlna(ctx.after);
      const gapNote =
        a > 0.01
          ? `A sliver, ${len(r?.overWidth ?? 0)}, still lies over the ulna in this model.`
          : "None of it lies over the ulna.";
      return {
        correct: nearestOblique(a),
        facts: facts(ctx),
        explanation: [
          `The overlap goes from ${pct(b)} on the AP to ${pct(a)} at 45° lateral. ${gapNote}`,
          "Why: turning the elbow outward swings the front of the joint toward the lateral side, which carries the radial head away from the ulna instead of across it.",
          "Your image analysis book gives the same reading: on an accurate lateral oblique the radial head and tuberosity are free of the ulna. If part of the head still overlaps, the elbow is short of 45°.",
        ],
      };
    },
  },
];
