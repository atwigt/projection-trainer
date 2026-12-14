/**
 * AP foot quiz: is this AP foot positioned correctly, and if not, which way is
 * it rotated?
 *
 * Image analysis guideline (Martensen, Radiographic Image Analysis 6e, ch. 6):
 * on an accurately positioned AP foot the joint between the medial and
 * intermediate cuneiforms is open, about a third of the talus superimposes the
 * calcaneus, and the 2nd to 5th metatarsal bases are only slightly
 * superimposed. Rotation either way closes the cuneiform joint. Lateral
 * rotation puts more of the talus over the calcaneus and superimposes the
 * metatarsal bases more; medial rotation does the opposite.
 *
 * Every reading below is measured on the drawn image
 * (src/geometry/footCriteria.ts), the same readings tests/foot.test.ts pins.
 *
 * WHY THE ROTATIONS ARE 10 TO 20 DEGREES MEDIAL AND 15 TO 25 LATERAL. In this
 * model the cuneiform joint stays open from about 3 degrees medial to 11
 * degrees lateral, and at 12 to 14 degrees lateral it has only just closed
 * (measured). A smaller rotation would show a correct-looking cuneiform joint,
 * and the quiz would be asking the student to read a sign the image does not
 * show. In these ranges the two cuneiforms visibly overlap, by 0.05 cm or more
 * (tests/footQuiz.test.ts), and the talus reading has moved by an eighth or
 * more, so every rotated round can be told from the picture alone.
 */
import { foot } from "../bodyParts/foot";
import { jointSpace, metatarsalBaseBand, overlapShare } from "../../geometry/footCriteria";
import type { ImageResult } from "../../geometry/image";
import { lengthToken } from "../../geometry/units";
import type { Fact } from "../scenarios/types";
import type { PositioningState } from "../types";
import type { PositioningQuiz, QuizVerdict } from "./types";

const AP = foot.presets.find((p) => p.id === "AP")!;

export const AP_FOOT_STATE: PositioningState = {
  presetId: "AP",
  yawOffset: 0,
  lordotic: 0,
  tilt: 0,
  crAngle: AP.crAngle ?? 0,
  sidCm: foot.defaults.sidCm,
  gapCm: foot.defaults.gapCm,
  beam: "divergent",
  joints: { ...(AP.joints ?? {}) },
};

/** Smallest and largest rotation of a rotated round each way, degrees. */
export const ROTATION_RANGE: Record<"medial" | "lateral", [number, number]> = {
  medial: [10, 20],
  lateral: [15, 25],
};

/** Share of rounds that are positioned correctly. */
const CORRECT_SHARE = 1 / 3;

/**
 * A talus reading within this much of the correct AP's counts as the same.
 * Off by more, the foot is rotated even if the cuneiform joint looks open.
 */
const TALUS_SAME = 0.05;

export interface ApFootReadings {
  /** Medial-intermediate cuneiform joint, cm across the image; negative = overlapping. */
  cuneiformJoint: number;
  /** Share of the talus's outline over the calcaneus, 0 to 1. */
  talusOverCalcaneus: number;
  /** 3rd-4th metatarsal base joint, cm; negative = how far the bases overlap. */
  mt34: number;
}

export function readApFoot(img: ImageResult): ApFootReadings {
  return {
    cuneiformJoint: jointSpace(img, "medCuneiform", "intCuneiform") ?? 0,
    talusOverCalcaneus: overlapShare(img, "talus", "calcaneus"),
    mt34: jointSpace(img, "mt3", "mt4", metatarsalBaseBand(img)) ?? 0,
  };
}

/** What the image shows, from its readings and the correct AP's. */
export function verdictFor(r: ApFootReadings, correct: ApFootReadings): QuizVerdict {
  const shift = r.talusOverCalcaneus - correct.talusOverCalcaneus;
  if (r.cuneiformJoint > 0 && Math.abs(shift) <= TALUS_SAME) return "ok";
  return shift > 0 ? "lateral" : "medial";
}

/** A share in the words a reader uses for it. */
export function shareWords(f: number): string {
  const options: [number, string][] = [
    [0, "none"],
    [1 / 8, "about an eighth"],
    [1 / 4, "about a quarter"],
    [1 / 3, "about a third"],
    [1 / 2, "about half"],
    [2 / 3, "about two thirds"],
    [3 / 4, "about three quarters"],
  ];
  return options.reduce((best, o) => (Math.abs(o[0] - f) < Math.abs(best[0] - f) ? o : best))[1];
}

const pct = (f: number) => `${Math.round(f * 100)}%`;
const len = (v: number) => lengthToken(Math.abs(v));

function cuneiformSentence(cun: number): string {
  return cun > 0
    ? `The joint between the medial and intermediate cuneiforms is open, a ${len(cun)} gap.`
    : `The joint between the medial and intermediate cuneiforms is closed: their outlines overlap by ${len(cun)}.`;
}

export const apFootQuiz: PositioningQuiz = {
  id: "ap-foot-rotation",
  title: "AP foot: positioned correctly?",
  intro:
    "Each round shows one AP foot image, CR 10° toward the heel. Judge it from the image alone: the 3D view stays hidden until you answer.",
  question: "Is this AP foot positioned correctly?",
  directionQuestion: "Which way is the foot rotated?",
  labels: {
    yes: "Yes, it's a true AP",
    no: "No, it's rotated",
    correctView: "True AP",
    showCorrect: "Show the true AP",
    backToRound: "Back to this foot",
    next: "Next foot ▶",
  },
  directions: {
    medial: "Medially (medial side toward the IR)",
    lateral: "Laterally (lateral side toward the IR)",
  },
  correct: AP_FOOT_STATE,

  makeRound(rand) {
    if (rand() < CORRECT_SHARE) return { state: AP_FOOT_STATE, rotationDeg: 0 };
    const sign = rand() < 0.5 ? -1 : 1;
    const [lo, hi] = ROTATION_RANGE[sign < 0 ? "medial" : "lateral"];
    const deg = sign * (lo + Math.floor(rand() * (hi - lo + 1)));
    return { state: { ...AP_FOOT_STATE, yawOffset: deg }, rotationDeg: deg };
  },

  judge({ image, correct }) {
    const r = readApFoot(image);
    const c = readApFoot(correct);
    const verdict = verdictFor(r, c);

    const facts: Fact[] = [
      { label: "Medial-intermediate cuneiform joint", before: r.cuneiformJoint, after: c.cuneiformJoint, unit: "cm", signed: true },
      { label: "Talus over the calcaneus", before: r.talusOverCalcaneus * 100, after: c.talusOverCalcaneus * 100, unit: "%" },
      { label: "3rd-4th metatarsal bases overlap", before: Math.max(0, -r.mt34), after: Math.max(0, -c.mt34), unit: "cm" },
    ];

    const talus = `${pct(r.talusOverCalcaneus)} of the talus lies over the calcaneus, ${shareWords(r.talusOverCalcaneus)}`;
    const onAp = `${pct(c.talusOverCalcaneus)} on a true AP`;

    let explanation: string[];
    if (verdict === "ok") {
      explanation = [
        cuneiformSentence(r.cuneiformJoint),
        `${talus}, and the metatarsal bases only slightly overlap.`,
        "That is a true AP: the sole is flat on the IR.",
      ];
    } else if (verdict === "lateral") {
      explanation = [
        `${cuneiformSentence(r.cuneiformJoint)} On a true AP it is open, so the foot is rotated.`,
        `${talus}, more than the ${onAp}. The 3rd and 4th metatarsal bases overlap by ${len(Math.min(0, r.mt34))}, against ${len(Math.min(0, c.mt34))} on the AP.`,
        "More talus over the calcaneus and more overlap at the metatarsal bases mean LATERAL rotation. The talus sits above the calcaneus and medial to it, so when the lateral side of the foot rolls down toward the IR, the talus swings across the calcaneus.",
        "To correct it, roll the foot medially until the sole is flat on the IR.",
      ];
    } else {
      explanation = [
        `${cuneiformSentence(r.cuneiformJoint)} On a true AP it is open, so the foot is rotated.`,
        `${talus}, less than the ${onAp}. The 3rd and 4th metatarsal bases overlap by ${len(Math.min(0, r.mt34))}, against ${len(Math.min(0, c.mt34))} on the AP.`,
        "Less talus over the calcaneus and less overlap at the metatarsal bases mean MEDIAL rotation. When the medial side of the foot rolls down toward the IR, the talus, which sits above the calcaneus, swings off it toward the medial side.",
        "To correct it, roll the foot laterally until the sole is flat on the IR.",
      ];
    }
    return { verdict, facts, explanation };
  },
};
