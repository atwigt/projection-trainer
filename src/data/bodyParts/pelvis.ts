/**
 * Simplified adult pelvis built from geometric primitives (no external anatomy
 * models). Coordinates in cm; see ../types.ts for the axes.
 *
 * LOCAL FRAME. This part keeps the body convention unchanged, because the
 * pelvis is part of the trunk and its long axis is the patient's:
 *   +x = patient's LEFT, +y = SUPERIOR, +z = ANTERIOR.
 * ORIGIN = the AP pelvis centring point: on the midsagittal plane, midway
 * between the ASIS and the superior border of the symphysis pubis. So yaw,
 * tilt and the lordotic angle mean exactly what they mean for the chest, and
 * a yaw of 0 is an AP with the posterior pelvis against the receptor.
 *
 * Proportions are approximate and chosen for teaching, not measured from a
 * specific atlas. Landmarks are the basic set only; the brief is explicit that
 * they will be refined later, so a short honest list beats a long invented one.
 */
import type { Vec3 } from "../../geometry/vec";
import { roundedBox, roundedHull } from "../boneShapes";
import type { BodyPart, EllipsoidPrimitive, HullPrimitive, Joint, Landmark, Primitive } from "../types";

const BONE = "#ddd5c4";
const BONE_DARK = "#c9bfaa";

/** Mirrors a point across the midsagittal plane. +1 = patient's left. */
const mirror = (p: Vec3, side: 1 | -1): Vec3 => [p[0] * side, p[1], p[2]];

/** Right-side landmark positions, as the patient's LEFT (+x); mirrored for the right. */
const L = {
  iliacCrest: [13.0, 11.0, -0.5] as Vec3,
  asis: [12.0, 6.0, 4.5] as Vec3,
  femoralHead: [8.5, -2.0, 0.5] as Vec3,
  trochanter: [16.0, -4.5, -1.5] as Vec3,
  /** Posterior ilium where it meets the sacrum: the medial end of the wing. */
  siJoint: [3.5, 3.0, -5.0] as Vec3,
  /** Lateral flare of the iliac wing: its widest point on an AP. */
  wingLateral: [14.5, 4.0, 0.0] as Vec3,
  /**
   * Lesser trochanter: posteromedial, below the neck. Hidden behind the shaft
   * once the legs are internally rotated 15 to 20 degrees, in profile medially
   * when they are externally rotated (Martensen 6e ch. 7).
   */
  lesserTrochanter: [12.9, -7.8, -2.0] as Vec3,
  /** Centre of the knee, the lower end of the leg's axis of rotation. */
  knee: [9.5, -42.0, 0.0] as Vec3,
};
const SYMPHYSIS: Vec3 = [0, -6.0, 3.5];
/** Sacral promontory (S1) and coccyx: the posterior midline the symphysis lines up with. */
const SACRAL_PROMONTORY: Vec3 = [0, 8.0, -4.0];
const COCCYX: Vec3 = [0, -3.5, -4.0];

/**
 * `roundedBox` from ../boneShapes under the name every call here already used:
 * same centre, same extents, the corners rounded off. A hard box drew as a
 * hexagon from every angle, and that was most of why this part read as cut
 * out of card.
 */
const box = roundedBox;

// ------------------------------------------------------------- innominate
/**
 * How far the hip bone's corners are rounded, cm. The outline points are
 * kept, so the crest, the ASIS and the wing's lateral flare are where they
 * were; what goes is the straight run and sharp turn between them.
 */
const HIP_ROUNDING = 1.5;

/**
 * One hip bone as a single convex hull: iliac wing above, acetabulum and the
 * pubic/ischial ring below. Convex is a real simplification - the obturator
 * foramen cannot be a hole in a convex solid - but it keeps the outline and
 * the landmark positions honest, which is what the projection is teaching.
 */
const innominate = (side: 1 | -1): HullPrimitive => ({
  id: `innominate${side < 0 ? "R" : "L"}`,
  name: `${side < 0 ? "Right" : "Left"} hip bone`,
  kind: "hull",
  layer: "bone",
  color: BONE,
  // Rounded by HIP_ROUNDING: every point below stays on the surface, the
  // corners between them do not.
  points: roundedHull(
    (
      [
      L.iliacCrest, // iliac crest, highest point
      L.asis, // ASIS
      [6.5, 10.5, -4.5], // crest, posterior end near the SI joint
      L.siJoint, // posterior, at the sacrum
      L.wingLateral, // crest, lateral flare
      [10.5, -1.5, 1.5], // acetabular roof
      [6.5, -3.0, 2.0], // superior pubic ramus, medial
      [1.2, -6.0, 3.5], // pubis at the symphysis
      [1.2, -8.5, 2.0], // inferior pubic ramus
      [5.5, -9.0, -1.5], // ischial tuberosity
      [9.0, -4.0, -3.0], // ischial body, posterior
      ] as Vec3[]
    ).map((p) => mirror(p, side)),
    HIP_ROUNDING,
  ),
});

// ------------------------------------------------------------- sacrum
const sacrum: HullPrimitive = {
  id: "sacrum",
  name: "Sacrum & coccyx",
  kind: "hull",
  layer: "bone",
  color: BONE_DARK,
  points: [
    ...box(...SACRAL_PROMONTORY, 5.0, 1.5, 2.6), // S1 promontory
    ...box(0, 2.0, -5.0, 4.2, 1.5, 2.2),
    ...box(...COCCYX, 2.2, 1.5, 1.8), // coccyx
  ],
};

// ------------------------------------------------------------- femora
/** Proximal femur: head, neck and the greater trochanter, as one hull. */
const proximalFemur = (side: 1 | -1): HullPrimitive => ({
  id: `femur${side < 0 ? "R" : "L"}`,
  name: `${side < 0 ? "Right" : "Left"} proximal femur`,
  kind: "hull",
  layer: "bone",
  color: BONE,
  points: (
    [
      ...box(...L.femoralHead, 4.4, 4.4, 4.4), // head
      // Neck and trochanter sit a little posterior to the head: about 15
      // degrees of femoral anteversion, which is why an AP pelvis turns the
      // feet in 15 to 20 degrees to show the neck at full length.
      ...box(12.5, -4.0, -0.5, 3.0, 2.6, 3.0), // neck
      ...box(...L.trochanter, 3.6, 5.0, 3.6), // greater trochanter
      ...box(14.0, -12.0, -0.5, 3.4, 6.0, 3.4), // shaft, upper third
    ] as Vec3[]
  ).map((p) => mirror(p, side)),
});

const lesserTrochanter = (side: 1 | -1): HullPrimitive => ({
  id: `lesserTroch${side < 0 ? "R" : "L"}`,
  name: `${side < 0 ? "Right" : "Left"} lesser trochanter`,
  kind: "hull",
  layer: "bone",
  color: BONE_DARK,
  points: box(...mirror(L.lesserTrochanter, side), 1.8, 2.2, 1.8),
});

// ------------------------------------------------------------- soft tissue
const softTissue: EllipsoidPrimitive = {
  id: "pelvicSoft",
  name: "Soft tissue (pelvis)",
  kind: "ellipsoid",
  layer: "soft",
  color: "#c8b7a6",
  opacity: 0.1,
  center: [0, 0, 0],
  radii: [20, 15, 11],
};

/** Bladder, only so the image is not pure bone on soft tissue. */
const bladder: EllipsoidPrimitive = {
  id: "bladder",
  name: "Bladder",
  kind: "ellipsoid",
  layer: "organ",
  color: "#8d9db6",
  opacity: 0.4,
  density: 0.5,
  center: [0, -3.0, 3.0],
  radii: [4.5, 3.5, 3.0],
};

const primitives: Primitive[] = [
  softTissue,
  bladder,
  sacrum,
  innominate(-1),
  innominate(1),
  proximalFemur(-1),
  proximalFemur(1),
  lesserTrochanter(-1),
  lesserTrochanter(1),
];

/**
 * Each leg turns about its own axis, femoral head to knee. A positive angle
 * is INTERNAL rotation on both sides, so the two hinges are mirror images:
 * on the left (+x) the front of the leg turns toward -x, on the right toward
 * +x. The axis points down the left leg and up the right one, which is what
 * makes one angle mean the same movement on both.
 */
const hipHinge = (side: 1 | -1) => {
  const head = mirror(L.femoralHead, side);
  const knee = mirror(L.knee, side);
  const s = side < 0 ? "R" : "L";
  const down: Vec3 = [knee[0] - head[0], knee[1] - head[1], knee[2] - head[2]];
  return {
    pivot: head,
    axis: (side > 0 ? down : [-down[0], -down[1], -down[2]]) as Vec3,
    moves: [`femur${s}`, `lesserTroch${s}`, `${s.toLowerCase()}FemHead`, `${s.toLowerCase()}Trochanter`],
  };
};

const joints: Joint[] = [
  {
    id: "hips",
    name: "Hips (leg rotation, both legs)",
    positive: "internal rotation",
    negative: "external rotation",
    min: -45,
    max: 30,
    hinges: [hipHinge(-1), hipHinge(1)],
  },
];

// ------------------------------------------------------------- landmarks
const sided = (
  id: string,
  label: string,
  short: string,
  color: string,
  p: Vec3,
  labelSide?: Landmark["labelSide"],
  hidden?: boolean,
): Landmark[] =>
  ([-1, 1] as const).map((side) => ({
    id: `${side < 0 ? "r" : "l"}${id}`,
    label: `${side < 0 ? "Right" : "Left"} ${label}`,
    short: `${side < 0 ? "R" : "L"} ${short}`,
    color,
    position: mirror(p, side),
    labelSide,
    ...(hidden ? { hidden } : {}),
  }));

const landmarks: Landmark[] = [
  ...sided("IliacCrest", "iliac crest", "crest", "#e4572e", L.iliacCrest),
  ...sided("ASIS", "ASIS", "ASIS", "#d9a400", L.asis),
  ...sided("FemHead", "femoral head", "fem head", "#3a7bd5", L.femoralHead),
  // Widest pair on the part: an outward label runs off the receptor edge.
  ...sided("Trochanter", "greater trochanter", "GT", "#a0673a", L.trochanter, "below"),
  {
    id: "symphysis",
    label: "Symphysis pubis",
    short: "Symph",
    color: "#17a589",
    position: SYMPHYSIS,
    labelSide: "below",
  },
  // Measuring points for the rotation scenarios (src/data/scenarios/pelvis.ts).
  // Hidden: drawn small and unlabelled, so they add no labels to lay out.
  // The ilium's medial and lateral ends give the projected width of each
  // iliac wing; the promontory and coccyx give the sacral midline the
  // symphysis should sit on.
  ...sided("SIJoint", "SI joint (posterior ilium)", "SI jt", "#8e5cc2", L.siJoint, undefined, true),
  ...sided("WingLat", "iliac wing, lateral edge", "ala edge", "#d16ba5", L.wingLateral, undefined, true),
  {
    id: "promontory",
    label: "Sacral promontory (S1)",
    short: "Promontory",
    color: "#6c757d",
    position: SACRAL_PROMONTORY,
    hidden: true,
  },
  {
    id: "coccyx",
    label: "Coccyx",
    short: "Coccyx",
    color: "#6c757d",
    position: COCCYX,
    hidden: true,
  },
];

export const pelvis: BodyPart = {
  id: "pelvis",
  name: "Pelvis",
  primitives,
  landmarks,
  measurements: [],
  rayLandmarks: ["rFemHead", "lFemHead", "symphysis"],
  // The trunk: both hip bones and the symphysis on the midline between them.
  namesPatientSides: true,
  joints,
  anchor: "sacrum",
  presets: [
    { id: "AP", name: "AP", yaw: 0, joints: { hips: 15 }, description: "Supine, legs internally rotated 15 degrees, posterior pelvis against the IR" },
  ],
  // 35 x 43 cm receptor turned landscape: an AP pelvis is taken crosswise so
  // both iliac crests and both proximal femora fit on one image.
  ir: { widthCm: 43, heightCm: 35 },
  // 40" SID and a 5 cm gap: the table-top-plus-grid distance for a supine
  // pelvis on a Bucky, which is what a department actually uses here.
  defaults: { presetId: "AP", sidCm: 40 * 2.54, gapCm: 5 },
};
