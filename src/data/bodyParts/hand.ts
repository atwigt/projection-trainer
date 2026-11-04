/**
 * Simplified RIGHT hand, individualised to the digits. Coordinates in cm.
 *
 * LOCAL FRAME. The axes are still the shared ones -
 *   +x = patient's LEFT, +y = SUPERIOR, +z = ANTERIOR
 * - but see HOW THE HAND SITS IN THEM below, because what this part does with
 * them is different from the trunk parts, and that difference is deliberate.
 *
 * ORIGIN = the PA hand centring point: the 3rd metacarpophalangeal joint.
 * LONG AXIS = y. Palm against the receptor is a PA, which is yaw 180, exactly
 * as it is for a chest.
 *
 * HOW THE HAND SITS IN THEM. The anatomy below is written out in ANATOMICAL
 * POSITION - arm at the side, palm forward, digits hanging INFERIORLY - and
 * then rolled 180 degrees about the beam axis by `hung()`. That roll is how a
 * hand film is hung: digits UP the page. It is a roll in the plane of the
 * image, so it changes nothing about the projection - no magnification, no
 * foreshortening, no obliquity - it changes only which way up the anatomy is
 * drawn. The tilt slider reaches 30 degrees, so a student cannot get there
 * from the anatomical pose by hand, which is why it is baked in.
 *
 * TWO CONSEQUENCES, both of which the roll reverses:
 *   - In the anatomical table the thumb is at -x (for a right hand +x is
 *     MEDIAL/ulnar and -x is LATERAL/radial). After the roll the thumb is at
 *     +x and the little finger at -x.
 *   - After the roll the carpus is at -y and the fingertips at +y.
 * So in this file's FINAL coordinates, x no longer tracks the patient's left
 * and right at all. That is why `namesPatientSides` is false here and the
 * image carries no R/L marker: the claim would be unreadable, not merely
 * unhelpful. Where the thumb actually lands on the PA image is no longer a
 * property of this table and is pinned by a test that projects it, in
 * tests/bodyParts.test.ts - a guarantee that came from a modelling choice dies
 * the moment the choice is overridden.
 *
 * ONE SIDE ONLY. This is the patient's RIGHT hand and every label says so.
 *
 * Proportions are approximate and chosen for teaching. Basic landmarks only:
 * per digit the MCP, the PIP (the IP for the thumb), the DIP and the tip.
 */
import type { Vec3 } from "../../geometry/vec";
import { roundedBox, roundedShaft } from "../boneShapes";
import type { BodyPart, EllipsoidPrimitive, HullPrimitive, Landmark, Primitive } from "../types";

const BONE = "#ddd5c4";
const BONE_DARK = "#c9bfaa";

/**
 * The 180-degree roll about the beam axis (+z, anterior) described in the
 * header: a rotation about z negates x and y and leaves z alone. Every
 * coordinate in this file goes through it exactly once, so the anatomy stays
 * readable in anatomical terms and the roll is one auditable line rather than
 * a page of hand-negated literals.
 */
const hung = (p: Vec3): Vec3 => [-p[0], -p[1], p[2]];

/** `roundedBox` from ../boneShapes, with the centre as a point. */
const box = (c: Vec3, w: number, h: number, d: number): Vec3[] => roundedBox(c[0], c[1], c[2], w, h, d);

/**
 * Centre of the carpal block, written once.
 *
 * The bone is a box about this point and the `carpusCentre` landmark IS this
 * point, so the two must never be able to disagree. Both used to spell out
 * `hung([0.1, 5.4, 0.2])` separately, 130 lines apart — the shape of defect
 * that let the chest's manubrium be corrected while the landmarks naming it
 * stayed behind. `hung()` is applied here, once, so the roll is also not
 * duplicated.
 */
const CARPUS_CENTRE: Vec3 = hung([0.1, 5.4, 0.2]);

/**
 * A bone as a rounded shaft between two joint centres, `t` thick.
 *
 * It used to be three axis-aligned boxes - one stretched along the digit and a
 * small cube at each joint centre - which is why the digits read as blocky: a
 * box projects to a hexagon however many points are in it, and three of them
 * hull together into a bigger polygon, not a rounder one. It is now a single
 * capsule from `a` to `b`, so the drawn bone has a shaft and two rounded ends
 * and still reaches half a thickness past each joint centre, which is what the
 * end cubes were there for.
 */
function shaft(id: string, name: string, a: Vec3, b: Vec3, t: number, color = BONE): HullPrimitive {
  return { id, name, kind: "hull", layer: "bone", color, points: roundedShaft(a, b, t) };
}

/**
 * The five digits. Digit 1 is the thumb, which has an IP where the others have
 * a PIP and a DIP, so it is modelled with one fewer joint rather than given a
 * phantom one.
 */
interface Digit {
  n: 1 | 2 | 3 | 4 | 5;
  /**
   * Ordinal, used in every label and every short label. arne asked outright
   * what `D1` meant - the first phalanx or the first MCP joint - so no label
   * here is ever a bare number: the ordinal always has the structure beside
   * it, as in "1st MCP" and "1st metacarpophalangeal (MCP) joint".
   */
  ordinal: string;
  /** Common name, so a digit is never only a number. */
  name: string;
  /** Metacarpal base, at the carpus. */
  base: Vec3;
  mcp: Vec3;
  /** PIP for digits 2-5; the thumb's single IP. */
  pip: Vec3;
  /** DIP for digits 2-5; the thumb has none. */
  dip: Vec3 | null;
  tip: Vec3;
}

/**
 * The joint centres AS WRITTEN IN ANATOMICAL POSITION - thumb at -x, digits
 * hanging at -y. Nothing reads this directly; `DIGITS` below is this table
 * rolled by `hung()`, and that is what the rest of the file uses.
 */
const ANATOMICAL_DIGITS: Digit[] = [
  { n: 1, ordinal: "1st", name: "thumb", base: [-2.6, 3.2, 0.8], mcp: [-4.6, 1.6, 1.2], pip: [-6.0, -0.6, 1.6], dip: null, tip: [-6.8, -2.2, 1.8] },
  { n: 2, ordinal: "2nd", name: "index finger", base: [-1.6, 3.4, 0.0], mcp: [-2.1, -0.2, 0.0], pip: [-2.5, -4.6, 0.0], dip: [-2.7, -7.2, 0.0], tip: [-2.8, -8.7, 0.0] },
  { n: 3, ordinal: "3rd", name: "middle finger", base: [-0.1, 3.5, 0.0], mcp: [0.0, 0.0, 0.0], pip: [0.1, -4.9, 0.0], dip: [0.2, -7.8, 0.0], tip: [0.2, -9.4, 0.0] },
  { n: 4, ordinal: "4th", name: "ring finger", base: [1.4, 3.4, 0.0], mcp: [2.0, -0.3, 0.0], pip: [2.4, -4.7, 0.0], dip: [2.7, -7.3, 0.0], tip: [2.8, -8.8, 0.0] },
  { n: 5, ordinal: "5th", name: "little finger", base: [2.7, 3.2, 0.0], mcp: [3.9, -1.0, 0.0], pip: [4.5, -4.4, 0.0], dip: [4.9, -6.5, 0.0], tip: [5.1, -7.7, 0.0] },
];

/** The same five digits, rolled so they hang the way the film is hung. */
const DIGITS: Digit[] = ANATOMICAL_DIGITS.map((d) => ({
  ...d,
  base: hung(d.base),
  mcp: hung(d.mcp),
  pip: hung(d.pip),
  dip: d.dip === null ? null : hung(d.dip),
  tip: hung(d.tip),
}));

// ------------------------------------------------------------------ carpus
/**
 * The carpus as ONE block, per the brief. The box primitives below are
 * symmetric about their centre, so rolling the centre rolls the whole box;
 * only the centres pass through `hung()`.
 */
const carpus: HullPrimitive = {
  id: "carpus",
  name: "Right carpus",
  kind: "hull",
  layer: "bone",
  color: BONE_DARK,
  points: box(CARPUS_CENTRE, 5.4, 3.4, 2.4),
};

/** Distal radius and ulna, so the carpus has something to articulate with. */
const radius: HullPrimitive = {
  id: "radius",
  name: "Right distal radius",
  kind: "hull",
  layer: "bone",
  color: BONE,
  points: box(hung([-1.3, 9.0, 0.2]), 2.6, 4.6, 2.2),
};
const ulna: HullPrimitive = {
  id: "ulna",
  name: "Right distal ulna",
  kind: "hull",
  layer: "bone",
  color: BONE,
  points: box(hung([1.6, 9.4, 0.0]), 1.8, 4.2, 1.8),
};

const softTissue: EllipsoidPrimitive = {
  id: "handSoft",
  name: "Soft tissue (hand)",
  kind: "ellipsoid",
  layer: "soft",
  color: "#c8b7a6",
  opacity: 0.12,
  // An axis-aligned ellipsoid is symmetric in x and y too, so the roll is the
  // centre again and the radii are untouched.
  center: hung([-0.4, 0.5, 0.2]),
  radii: [6.4, 9.6, 1.9],
};

const bones: Primitive[] = DIGITS.flatMap((d): Primitive[] => {
  // "Right 2nd metacarpal (index finger)": the ordinal is how the bone is
  // actually named, and the common name is there so the number is never alone.
  const of = (bone: string) => `Right ${d.ordinal} ${bone} (${d.name})`;
  const out: Primitive[] = [
    shaft(`d${d.n}Meta`, of("metacarpal"), d.base, d.mcp, 1.1),
    shaft(`d${d.n}Prox`, of("proximal phalanx"), d.mcp, d.pip, 1.0),
  ];
  if (d.dip) {
    out.push(shaft(`d${d.n}Mid`, of("middle phalanx"), d.pip, d.dip, 0.85));
    out.push(shaft(`d${d.n}Dist`, of("distal phalanx"), d.dip, d.tip, 0.75, BONE_DARK));
  } else {
    out.push(shaft(`d${d.n}Dist`, of("distal phalanx"), d.pip, d.tip, 0.9, BONE_DARK));
  }
  return out;
});

const primitives: Primitive[] = [softTissue, radius, ulna, carpus, ...bones];

// --------------------------------------------------------------- landmarks
const DIGIT_COLOR: Record<number, string> = {
  1: "#e4572e",
  2: "#d9a400",
  3: "#17a589",
  4: "#3a7bd5",
  5: "#8e5cc2",
};

/**
 * One set per digit.
 *
 * NAMING, and it is the whole point of this block. arne asked what `D1` meant
 * - the first phalanx or the first MCP joint - which is the defect: the label
 * was a bare number, and the thing it named was nowhere on it. So:
 *   - the SHORT is the ordinal plus the joint, "1st MCP", never a bare number
 *     and never a bare "MCP" among five of them;
 *   - the FULL label spells the term out once and carries the abbreviation,
 *     "Right 1st metacarpophalangeal (MCP) joint, thumb", and ends with the
 *     common name so the number is never travelling alone;
 *   - the thumb has an IP, not a PIP and a DIP, and is given one rather than a
 *     phantom pair.
 */
/** How far the even digits' MCP labels are lifted onto a second row, image cm. */
const MCP_LABEL_LIFT = 1.6;

const landmarks: Landmark[] = DIGITS.flatMap((d): Landmark[] => {
  const color = DIGIT_COLOR[d.n];
  /**
   * `hidden` draws the point but not its text. Only the MCPs are labelled:
   * 19 labels on an 18 x 24 cm image is solid text, and every one of these is
   * still a real landmark that measurements and tests can address by id.
   */
  const mk = (
    suffix: string,
    /** Full term as it reads in the label, e.g. "proximal interphalangeal (PIP) joint". */
    term: string,
    /** How it reads in the short label, e.g. "PIP". */
    abbr: string,
    position: Vec3,
    hidden = true,
  ): Landmark => ({
    id: `d${d.n}${suffix}`,
    label: `Right ${d.ordinal} ${term}, ${d.name}`,
    short: `${d.ordinal} ${abbr}`,
    color,
    position,
    hidden,
    // The MCPs sit in a row about 2 cm apart, so their text goes ABOVE them
    // rather than out to the side: side-placed labels overlapped each other
    // across the middle of the hand and the thumb's ran off the receptor.
    labelSide: "above",
    // And "1st MCP" is about twice as wide as that 2 cm spacing, so one row of
    // five cannot be read whatever is done to it - the first build of these
    // labels put three of them on top of each other. Even digits START on a
    // second row.
    //
    // THIS IS THE OPENING PROPOSAL, NOT THE GUARANTEE. Two rows tuned to the
    // 2 cm neutral spread collapse when projection pulls the points together:
    // at rotation -60 the two rows met and `1st MCP` and `2nd MCP` printed as
    // `2nd MCPMCP`. What keeps them apart in every state is the placement
    // rule in src/components/Radiograph2D/labelLayout.ts; this lift is what it
    // tries first, and is why the neutral hand is drawn exactly as it was.
    labelDy: d.n % 2 === 0 ? MCP_LABEL_LIFT : 0,
  });
  const out: Landmark[] = [mk("MCP", "metacarpophalangeal (MCP) joint", "MCP", d.mcp, false)];
  if (d.dip) {
    out.push(mk("PIP", "proximal interphalangeal (PIP) joint", "PIP", d.pip));
    out.push(mk("DIP", "distal interphalangeal (DIP) joint", "DIP", d.dip));
  } else {
    // The thumb has two phalanges, so ONE interphalangeal joint. Giving it a
    // PIP and a DIP would be inventing a joint it does not have.
    out.push(mk("IP", "interphalangeal (IP) joint", "IP", d.pip));
  }
  // Not a joint: the soft-tissue tip of the digit, so no abbreviation to carry.
  out.push(mk("Tip", "distal tip", "tip", d.tip));
  return out;
});

export const hand: BodyPart = {
  id: "hand",
  name: "Hand (right)",
  primitives,
  landmarks: [
    ...landmarks,
    { id: "carpusCentre", label: "Right carpus (centre)", short: "Carpus", color: "#a0673a", position: CARPUS_CENTRE, labelSide: "right" },
  ],
  measurements: [],
  rayLandmarks: ["d3MCP", "d1MCP", "d5MCP"],
  // An isolated limb: radial and ulnar sides, not left and right. Measured on
  // the version before this flag existed: every one of the 3,240 reachable
  // lateral states printed a boxed lead "L" over a model of the RIGHT hand.
  namesPatientSides: false,
  presets: [
    { id: "PA", name: "PA", yaw: 180, description: "Palm against the IR" },
    { id: "PA_OBL", name: "PA oblique", yaw: 135, description: "Palm down, hand rotated 45 degrees off the IR" },
    { id: "LAT", name: "Lateral", yaw: 90, description: "Ulnar (medial) side against the IR" },
  ],
  // 18 x 24 cm: the small-bone receptor a hand is taken on.
  ir: { widthCm: 18, heightCm: 24 },
  // 40" SID and the hand flat on the receptor: a table-top hand has no grid,
  // so the gap is soft tissue only.
  defaults: { presetId: "PA", sidCm: 40 * 2.54, gapCm: 0.5 },
};
