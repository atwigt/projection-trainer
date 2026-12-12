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
import type { BodyPart, EllipsoidPrimitive, HullPrimitive, Landmark, Primitive } from "../types";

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
    ...box(0.1, 0.3, 0.0, 4.6, 1.8, 2.6), // trochlea + capitulum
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

const softTissue: EllipsoidPrimitive = {
  id: "elbowSoft",
  name: "Soft tissue (elbow)",
  kind: "ellipsoid",
  layer: "soft",
  color: "#c8b7a6",
  opacity: 0.12,
  center: [0.2, -0.5, -0.3],
  radii: [5.6, 11.0, 4.4],
};

const primitives: Primitive[] = [
  softTissue,
  humerus,
  medialEpicondyle,
  lateralEpicondyle,
  ulna,
  radius,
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
  presets: [
    { id: "AP", name: "AP", yaw: 0, description: "Extended and supinated, posterior elbow against the IR" },
    { id: "LAT", name: "Lateral", yaw: -90, description: "Flexed 90 degrees, lateral surface against the IR" },
    { id: "OBL_EXT", name: "External oblique", yaw: -45, description: "Rotated laterally, radial head clear of the ulna" },
    { id: "OBL_INT", name: "Internal oblique", yaw: 45, description: "Rotated medially, coronoid process in profile" },
  ],
  // 18 x 24 cm: the standard small-bone receptor, and an elbow with enough
  // humerus and forearm either side of the joint fits it.
  ir: { widthCm: 18, heightCm: 24 },
  // 40" SID and the joint essentially on the receptor: a table-top elbow has
  // no grid, so the gap is the soft tissue and the sponge, not a Bucky.
  defaults: { presetId: "AP", sidCm: 40 * 2.54, gapCm: 1.5 },
};
