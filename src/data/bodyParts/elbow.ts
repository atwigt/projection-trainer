/**
 * Simplified RIGHT elbow. Coordinates in cm; see ../types.ts.
 *
 * LOCAL FRAME. The axes are the patient's, unchanged, so the display mirror
 * and the R/L markers stay truthful:
 *   +x = patient's LEFT, +y = SUPERIOR, +z = ANTERIOR.
 * For a RIGHT elbow that means +x is MEDIAL and -x is LATERAL. So the medial
 * epicondyle sits at +x and the lateral epicondyle and the radial head at -x.
 * ORIGIN = the AP elbow centring point: the middle of the humero-ulnar joint
 * space, on the mid-epicondylar line.
 * LONG AXIS = +y, the patient's own: the part is modelled in ANATOMICAL
 * POSITION, arm at the side and forearm SUPINATED, which is what makes the
 * radius lateral and the AP projection the true AP. Humerus runs to +y,
 * forearm to -y, so yaw/tilt/lordotic keep their meaning and yaw 0 is an AP
 * with the posterior elbow against the receptor.
 *
 * ONE SIDE ONLY. This is the patient's RIGHT elbow and every label says so.
 *
 * Proportions are approximate and chosen for teaching. Basic landmarks only.
 */
import type { Vec3 } from "../../geometry/vec";
import { roundedBox as box } from "../boneShapes";
import type { BodyPart, EllipsoidPrimitive, HullPrimitive, Joint, Landmark, Primitive } from "../types";

const BONE = "#ddd5c4";
const BONE_DARK = "#c9bfaa";

// `box` here is `roundedBox` from ../boneShapes: same centre, same extents,
// same arguments as the axis-aligned box cloud it replaces, but sampled as a
// capsule inscribed in that box so the drawn outline has ends instead of
// corners. The coordinates below are unchanged and every bone is in the same
// place and the same size; see that file for why adding points to a box could
// never have helped.

const MED_EPI: Vec3 = [3.2, 0.9, -0.4];
const LAT_EPI: Vec3 = [-2.9, 0.9, -0.4];
const OLECRANON: Vec3 = [0.3, 1.3, -2.7];
/**
 * Exported because the radial-head readout (src/geometry/radialHeadOverlap.ts)
 * projects the head on its own: the radius is one hull, head to shaft, so the
 * head has no outline of its own on the image to measure. Both use these same
 * samples, so the readout measures exactly the head that is drawn.
 */
export const RADIAL_HEAD: Vec3 = [-2.1, -1.7, 0.2];
const JOINT_SPACE: Vec3 = [0, 0, 0];
/** Centre of the trochlea and capitulum: the elbow's flexion axis runs through it. */
const FLEXION_PIVOT: Vec3 = [0.1, 0.3, 0.0];

// ------------------------------------------------------------ distal humerus
const humerus: HullPrimitive = {
  id: "humerus",
  name: "Right distal humerus",
  kind: "hull",
  layer: "bone",
  color: BONE,
  points: [
    ...box(0.2, 6.5, -0.3, 3.0, 9.0, 2.8), // shaft
    ...box(0.2, 1.2, -0.4, 7.4, 2.6, 3.0), // epicondylar flare
    ...box(...FLEXION_PIVOT, 4.6, 1.8, 2.6), // trochlea + capitulum
  ],
};

const medialEpicondyle: HullPrimitive = {
  id: "medialEpicondyle",
  name: "Right medial epicondyle",
  kind: "hull",
  layer: "bone",
  color: BONE_DARK,
  points: box(...MED_EPI, 1.9, 1.9, 1.9),
};

const lateralEpicondyle: HullPrimitive = {
  id: "lateralEpicondyle",
  name: "Right lateral epicondyle",
  kind: "hull",
  layer: "bone",
  color: BONE_DARK,
  points: box(...LAT_EPI, 1.7, 1.7, 1.7),
};

/** The radial head's samples, shared by the radius hull and the readout. */
export const RADIAL_HEAD_SAMPLES: Vec3[] = box(...RADIAL_HEAD, 2.2, 1.6, 2.2);

// ------------------------------------------------------------------- ulna
const ulna: HullPrimitive = {
  id: "ulna",
  name: "Right ulna",
  kind: "hull",
  layer: "bone",
  color: BONE,
  points: [
    ...box(0.3, 1.0, -2.0, 2.4, 2.8, 2.4), // olecranon (see the coronoid note)
    // Coronoid / trochlear notch. Placed against the radiographic criteria in
    // Martensen, Radiographic Image Analysis 6e, ch. 4, rather than by eye:
    // about 1/8 of the radial head over the ulna on the AP, about 3/4 on a 45
    // degree medial oblique, and the head clear of the ulna on a 45 degree
    // lateral oblique. Before (coronoid centred 0.6 medial, 0.6 posterior, 2.2
    // wide; olecranon 0.2 cm further back) the AP showed a gap between the
    // radial head and the ulna, which no AP elbow has, and a 45 degree medial
    // oblique read 7/8. Now: AP 12%, medial oblique 78%, lateral oblique 0%.
    // tests/elbowScenario.test.ts pins all three readings.
    ...box(-0.05, -1.2, -1.15, 2.6, 2.6, 2.4),
    ...box(1.0, -8.0, -0.4, 2.0, 11.0, 2.0), // shaft
  ],
};

// ------------------------------------------------------------------ radius
const radius: HullPrimitive = {
  id: "radius",
  name: "Right radius",
  kind: "hull",
  layer: "bone",
  color: BONE,
  points: [
    ...RADIAL_HEAD_SAMPLES, // head
    ...box(-2.0, -3.4, 0.2, 1.6, 2.0, 1.6), // neck
    ...box(-2.2, -4.6, 0.3, 2.4, 1.6, 2.0), // tuberosity
    ...box(-2.2, -9.5, 0.2, 1.8, 9.0, 1.8), // shaft
  ],
};

// Two soft-tissue pieces, arm and forearm, so the forearm's can bend with it.
// Together they cover what the single ellipsoid used to (centre y -0.5,
// half-length 11) and they overlap across the joint.
const armSoft: EllipsoidPrimitive = {
  id: "elbowSoft",
  name: "Soft tissue (arm)",
  kind: "ellipsoid",
  layer: "soft",
  color: "#c8b7a6",
  opacity: 0.12,
  center: [0.2, 4.2, -0.4],
  radii: [5.4, 6.6, 4.4],
};

const forearmSoft: EllipsoidPrimitive = {
  id: "forearmSoft",
  name: "Soft tissue (forearm)",
  kind: "ellipsoid",
  layer: "soft",
  color: "#c8b7a6",
  opacity: 0.12,
  center: [0.0, -5.6, -0.2],
  radii: [4.8, 7.0, 3.9],
};

const primitives: Primitive[] = [
  armSoft,
  forearmSoft,
  humerus,
  medialEpicondyle,
  lateralEpicondyle,
  ulna,
  radius,
];

/** Centre of the distal ulna (ulnar head), the far end of the pronation axis. */
const ULNAR_HEAD: Vec3 = [1.0, -13.5, -0.4];

const joints: Joint[] = [
  {
    // Hinge between the humerus and the forearm. The axis runs medial to
    // lateral (-x), so a positive angle swings the forearm anteriorly, which
    // is flexion. 0 is the fully extended elbow of the AP and obliques.
    id: "flexion",
    name: "Elbow (humero-ulnar)",
    positive: "flexion",
    negative: "extension",
    min: 0,
    max: 140,
    hinges: [
      { pivot: FLEXION_PIVOT, axis: [-1, 0, 0], moves: ["ulna", "radius", "forearmSoft", "radialHead"] },
    ],
  },
  {
    // The radius turns around the ulna on the line from the ulnar head to the
    // radial head. 0 is supination (anatomical position). Turning toward 90
    // carries the distal radius anteriorly over the ulna, which is pronation;
    // tests/joints.test.ts checks that sign.
    id: "pronation",
    name: "Forearm (radio-ulnar)",
    positive: "pronation",
    negative: "supination",
    min: 0,
    max: 90,
    hinges: [
      {
        pivot: RADIAL_HEAD,
        axis: [RADIAL_HEAD[0] - ULNAR_HEAD[0], RADIAL_HEAD[1] - ULNAR_HEAD[1], RADIAL_HEAD[2] - ULNAR_HEAD[2]],
        moves: ["radius", "radialHead"],
      },
    ],
  },
];

const landmarks: Landmark[] = [
  { id: "medEpicondyle", label: "Right medial epicondyle", short: "Med epi", color: "#3a7bd5", position: MED_EPI },
  { id: "latEpicondyle", label: "Right lateral epicondyle", short: "Lat epi", color: "#e4572e", position: LAT_EPI },
  { id: "olecranon", label: "Right olecranon", short: "Olecranon", color: "#d9a400", position: OLECRANON, labelSide: "above" },
  { id: "radialHead", label: "Right radial head", short: "Rad head", color: "#17a589", position: RADIAL_HEAD },
  // "Joint" said nothing: an elbow has three of them, and this is the one the
  // AP is centred on. The full label was already correct.
  { id: "jointSpace", label: "Right humero-ulnar joint space", short: "Humero-ulnar", color: "#8e5cc2", position: JOINT_SPACE, labelSide: "below" },
];

export const elbow: BodyPart = {
  id: "elbow",
  name: "Elbow (right)",
  primitives,
  landmarks,
  measurements: [],
  rayLandmarks: ["medEpicondyle", "latEpicondyle", "radialHead"],
  // An isolated limb. It has a medial and a lateral side, not a left and a
  // right, so no edge of this image is the patient's right. Measured on the
  // version before this flag existed: 1,296 of the 13,608 reachable states
  // printed a boxed lead "L" over a model of the patient's RIGHT elbow.
  namesPatientSides: false,
  joints,
  // The humerus stays put while the forearm bends and turns.
  anchor: "humerus",
  // Words for an isolated limb. Yaw (+) turns the medial side (+x) toward the
  // receptor, which is medial (internal) rotation of the arm.
  words: {
    rotation: {
      label: "Rotation of the arm",
      minLabel: "◀ lateral rotation",
      maxLabel: "medial rotation ▶",
      positive: "medial rotation",
      negative: "lateral rotation",
    },
    views: {
      square: "AP",
      back: "PA",
      lateralPos: "Lateral (lateromedial)",
      lateralNeg: "Lateral (mediolateral)",
      obliquePos: "medial oblique",
      obliqueNeg: "lateral oblique",
    },
  },
  presets: [
    { id: "AP", name: "AP", yaw: 0, description: "Extended and supinated, posterior elbow against the IR" },
    // Lateromedial: the medial side of the elbow (+x) against the IR, the
    // beam entering laterally, elbow flexed 90 degrees with the thumb up
    // (Martensen 6e ch. 4; Bontrager calls it lateromedial). Flexion is a
    // joint now, so the preset bends it.
    { id: "LAT", name: "Lateral", yaw: 90, joints: { flexion: 90 }, description: "Flexed 90 degrees, thumb up, medial side against the IR" },
    { id: "OBL_EXT", name: "External oblique", yaw: -45, description: "Rotated laterally, radial head clear of the ulna" },
    { id: "OBL_INT", name: "Internal oblique", yaw: 45, joints: { pronation: 90 }, description: "Hand pronated, arm rotated medially 45 degrees, coronoid process in profile" },
  ],
  // 18 x 24 cm: the standard small-bone receptor, and an elbow with enough
  // humerus and forearm either side of the joint fits it.
  ir: { widthCm: 18, heightCm: 24 },
  // 40" SID and the joint essentially on the receptor: a table-top elbow has
  // no grid, so the gap is the soft tissue and the sponge, not a Bucky.
  defaults: { presetId: "AP", sidCm: 40 * 2.54, gapCm: 1.5 },
};
