/**
 * Simplified RIGHT shoulder girdle. Coordinates in cm; see ../types.ts.
 *
 * LOCAL FRAME. The axes are the patient's, unchanged, because that is what
 * keeps the display mirror and the R/L markers truthful:
 *   +x = patient's LEFT, +y = SUPERIOR, +z = ANTERIOR.
 * For a RIGHT shoulder that means +x is MEDIAL (toward the midline) and -x is
 * LATERAL. The clavicle therefore runs from the SC joint at large +x out to
 * the acromion near x = 0, and the humerus hangs below at -x.
 * ORIGIN = the AP shoulder centring point: the glenohumeral joint.
 * LONG AXIS = +y, the patient's own, so yaw/tilt/lordotic keep their meaning
 * and yaw 0 is an AP with the posterior shoulder against the receptor.
 *
 * ONE SIDE ONLY. This part models the patient's RIGHT shoulder and every label
 * says so. There is no left/right toggle; a left shoulder would be its own
 * part, and that is a follow-up rather than a hidden mirror flag.
 *
 * The part is modelled in ANATOMICAL POSITION - arm at the side, palm forward.
 * Proportions are approximate and chosen for teaching. Basic landmarks only.
 */
import type { Vec3 } from "../../geometry/vec";
import { roundedBox, roundedHull } from "../boneShapes";
import type { BodyPart, EllipsoidPrimitive, HullPrimitive, Joint, Landmark, Primitive, TubePrimitive } from "../types";

const BONE = "#ddd5c4";
const BONE_DARK = "#c9bfaa";

/**
 * `roundedBox` from ../boneShapes under the name every call here already used:
 * same centre, same extents, the corners rounded off. A hard box drew as a
 * hexagon from every angle, and that was most of why this part read as cut
 * out of card.
 */
const box = roundedBox;

const HUMERAL_HEAD: Vec3 = [-1.0, 0.8, 0.0];
const GLENOID: Vec3 = [1.4, 0.0, -0.6];
const ACROMION: Vec3 = [-1.2, 4.6, -1.2];
const AC_JOINT: Vec3 = [0.6, 5.0, -0.6];
const CORACOID: Vec3 = [2.6, 3.0, 2.4];
const SC_JOINT: Vec3 = [15.5, 2.2, 5.5];
const INF_ANGLE: Vec3 = [5.0, -12.5, -5.2];
const SUP_ANGLE: Vec3 = [8.0, 4.0, -6.2];
const HUMERAL_SHAFT_CENTRE: Vec3 = [-1.8, -11.0, 0.0];

// ---------------------------------------------------------------- scapula
/** How far the blade's corners are rounded in its own plane, cm. */
const SCAPULA_ROUNDING = 1.0;
/** The blade's normal: across the plane of the glenoid and the inferior and superior angles. */
const SCAPULA_NORMAL: Vec3 = (() => {
  const a: Vec3 = [INF_ANGLE[0] - GLENOID[0], INF_ANGLE[1] - GLENOID[1], INF_ANGLE[2] - GLENOID[2]];
  const b: Vec3 = [SUP_ANGLE[0] - GLENOID[0], SUP_ANGLE[1] - GLENOID[1], SUP_ANGLE[2] - GLENOID[2]];
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
})();
const scapula: HullPrimitive = {
  id: "scapula",
  name: "Right scapula",
  kind: "hull",
  layer: "bone",
  color: BONE_DARK,
  density: 0.5,
  // The outline points stay on the surface and the corners between them are
  // rounded in the blade's own plane, so the plate is not made any thicker.
  points: roundedHull(
    [
      ACROMION,
      [-0.2, 4.2, -3.4], // spine of scapula, lateral end
      GLENOID,
      [2.2, -1.6, -2.2], // lateral border, upper
      INF_ANGLE,
      [8.5, -2.0, -6.0], // medial border
      SUP_ANGLE,
      CORACOID,
      // A second, slightly deeper copy so the hull is a solid, not a sheet:
      // ConvexGeometry needs non-coplanar points to build a mesh at all.
      [-1.2, 4.6, -2.0],
      [5.0, -12.5, -6.0],
      [8.5, -2.0, -6.8],
      [2.2, -1.6, -3.0],
    ],
    SCAPULA_ROUNDING,
    { normal: SCAPULA_NORMAL, normalRadius: 0.2 },
  ),
};

// ---------------------------------------------------------------- clavicle
const clavicle: TubePrimitive = {
  id: "clavicle",
  name: "Right clavicle",
  kind: "tube",
  layer: "bone",
  color: BONE,
  radius: 0.75,
  points: [SC_JOINT, [11.5, 2.8, 5.0], [7.0, 3.8, 3.0], [3.0, 4.6, 0.6], AC_JOINT],
};

// ---------------------------------------------------------------- humerus
const humerus: HullPrimitive = {
  id: "humerus",
  name: "Right proximal humerus",
  kind: "hull",
  layer: "bone",
  color: BONE,
  points: [
    ...box(...HUMERAL_HEAD, 4.6, 4.6, 4.6), // head
    ...box(-1.6, -3.2, 0.0, 3.6, 3.0, 3.6), // surgical neck
    ...box(...HUMERAL_SHAFT_CENTRE, 3.0, 8.0, 3.0), // shaft, upper third
  ],
};

/** Greater tuberosity, the lateral bump an AP with the arm rotated shows off. */
const tuberosity: HullPrimitive = {
  id: "greaterTuberosity",
  name: "Right greater tuberosity",
  kind: "hull",
  layer: "bone",
  color: BONE_DARK,
  points: box(-3.0, 1.2, 0.2, 2.2, 2.6, 2.6),
};

/**
 * Lesser tuberosity: on the front of the proximal humerus, at right angles to
 * the greater. It is hidden over the head on an external-rotation AP and comes
 * into profile medially once the arm is internally rotated (Martensen 6e
 * ch. 5).
 */
const lesserTuberosity: HullPrimitive = {
  id: "lesserTuberosity",
  name: "Right lesser tuberosity",
  kind: "hull",
  layer: "bone",
  color: BONE_DARK,
  points: box(-1.4, 0.6, 2.0, 1.6, 2.0, 1.4),
};

// ---------------------------------------------------------------- ribs/soft
/** Two upper ribs, so the shoulder is not floating in nothing. */
const rib = (n: 1 | 2): TubePrimitive => ({
  id: `rib${n}`,
  name: `Right rib ${n}`,
  kind: "tube",
  layer: "bone",
  color: BONE_DARK,
  density: 0.6,
  radius: 0.4,
  points: [
    [16.5, 2.0 - 2.4 * (n - 1), -3.5],
    [12.0, 0.6 - 2.4 * (n - 1), -5.0],
    [7.0, -1.0 - 2.4 * (n - 1), -3.0],
    [4.5, -2.0 - 2.4 * (n - 1), 1.5],
    [8.0, -2.6 - 2.4 * (n - 1), 5.0],
    [14.0, -3.0 - 2.4 * (n - 1), 6.0],
  ],
});

const softTissue: EllipsoidPrimitive = {
  id: "shoulderSoft",
  name: "Soft tissue (shoulder)",
  kind: "ellipsoid",
  layer: "soft",
  color: "#c8b7a6",
  opacity: 0.1,
  center: [3.0, -2.0, 0],
  radii: [14, 13, 8],
};

const primitives: Primitive[] = [softTissue, rib(1), rib(2), scapula, clavicle, humerus, tuberosity, lesserTuberosity];

/** Middle of the humeral shaft's upper third: the lower end of its long axis. */
const HUMERAL_SHAFT = HUMERAL_SHAFT_CENTRE;

/**
 * The humerus turns about its own long axis, from the shaft up through the
 * head. A positive angle carries the front of the arm toward the midline
 * (+x), which is internal rotation. 0 is anatomical position, palm forward,
 * which is the humeral epicondyles parallel with the IR.
 */
const joints: Joint[] = [
  {
    id: "humeralRotation",
    name: "Shoulder (humeral rotation)",
    positive: "internal rotation",
    negative: "external rotation",
    min: -10,
    max: 90,
    hinges: [
      {
        pivot: HUMERAL_HEAD,
        axis: [HUMERAL_HEAD[0] - HUMERAL_SHAFT[0], HUMERAL_HEAD[1] - HUMERAL_SHAFT[1], HUMERAL_HEAD[2] - HUMERAL_SHAFT[2]],
        moves: ["humerus", "greaterTuberosity", "lesserTuberosity", "humeralHead"],
      },
    ],
  },
];

// ---------------------------------------------------------------- landmarks
const landmarks: Landmark[] = [
  { id: "humeralHead", label: "Right humeral head", short: "Hum head", color: "#e4572e", position: HUMERAL_HEAD },
  { id: "glenoid", label: "Right glenoid", short: "Glenoid", color: "#3a7bd5", position: GLENOID },
  { id: "acromion", label: "Right acromion", short: "Acromion", color: "#d9a400", position: ACROMION },
  { id: "acJoint", label: "Right AC joint", short: "AC", color: "#8e5cc2", position: AC_JOINT, labelSide: "above" },
  { id: "coracoid", label: "Right coracoid process", short: "Coracoid", color: "#17a589", position: CORACOID },
  { id: "scJoint", label: "Right SC joint", short: "SC", color: "#a0673a", position: SC_JOINT },
  { id: "infAngle", label: "Right inferior angle of scapula", short: "Inf angle", color: "#d16ba5", position: INF_ANGLE, labelSide: "below" },
];

export const shoulder: BodyPart = {
  id: "shoulder",
  name: "Shoulder girdle (right)",
  primitives,
  landmarks,
  measurements: [],
  rayLandmarks: ["humeralHead", "glenoid", "acromion"],
  // A GIRDLE, not a limb: the field reaches the midline and the SC joint sits
  // on it, so which edge of the image is the patient's right is a real
  // question with a real answer here. This is the one single-sided part that
  // keeps the R/L markers, and it keeps them for that reason.
  namesPatientSides: true,
  joints,
  // The girdle stays put; only the arm turns.
  anchor: "scapula",
  // The arm is rotated at the shoulder, not the patient turned: Martensen 6e
  // ch. 5 sets each AP by where the humeral epicondyles point. Neutral is 45
  // degrees to the IR, external is parallel (greater tubercle in profile
  // laterally), internal is perpendicular (lesser tubercle in profile
  // medially). Before joints these three were the whole patient turned by
  // 35 to 40 degrees, which is a different projection. That turn is the
  // Grashey, which now has its own preset.
  presets: [
    { id: "AP", name: "AP (neutral)", yaw: 0, joints: { humeralRotation: 45 }, description: "Neutral: humeral epicondyles 45 degrees to the IR" },
    { id: "AP_INT", name: "AP internal", yaw: 0, joints: { humeralRotation: 90 }, description: "Epicondyles perpendicular to the IR, lesser tubercle in profile medially" },
    { id: "AP_EXT", name: "AP external", yaw: 0, joints: { humeralRotation: 0 }, description: "Epicondyles parallel with the IR, greater tubercle in profile laterally" },
    { id: "GRASHEY", name: "AP oblique (Grashey)", yaw: -40, joints: { humeralRotation: 45 }, description: "Turned 35 to 45 degrees toward the right shoulder, glenoid cavity in profile" },
  ],
  // 43 x 35 cm turned landscape. This is the shoulder GIRDLE, not an AP
  // shoulder joint: the field has to reach the SC joint medially and the
  // inferior angle of the scapula inferiorly, which is about 25 cm of anatomy
  // across. A 24 x 30 shoulder field is the realistic one for the joint alone,
  // and measured, it puts the SC joint and the inferior angle off the receptor
  // entirely - the two landmarks the brief asks for by name.
  ir: { widthCm: 43, heightCm: 35 },
  // 40" SID, 4 cm gap: an erect AP shoulder against an upright Bucky.
  defaults: { presetId: "AP", sidCm: 40 * 2.54, gapCm: 4 },
};
