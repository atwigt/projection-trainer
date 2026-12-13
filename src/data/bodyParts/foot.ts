/**
 * Simplified RIGHT foot and distal leg, with an ankle, a subtalar joint and
 * toes that move. Coordinates in cm.
 *
 * LOCAL FRAME. The foot lies on the receptor along its own length, so its axes
 * are the foot's, not the trunk's:
 *   +x = LATERAL (little-toe side), +y = DISTAL (toward the toes),
 *   +z = DORSAL (toward the tube on an AP).
 * That is a proper rotation of anatomical position (anatomical +x is the
 * patient's left, which is MEDIAL for a right foot), so nothing is mirrored:
 * the AP is seen from the tube, toes up the page, big toe on the viewer's left,
 * which is how an AP right foot is read. Because x tracks medial and lateral,
 * not the patient's left and right, `namesPatientSides` is false, exactly as
 * for the hand.
 *
 * What the shared sliders mean here follows from the frame, and `words` below
 * says it in the foot's own terms: yaw (+) turns the lateral side toward the
 * receptor (LATERAL rotation), yaw (-) the medial side (MEDIAL rotation, the AP
 * oblique); +90 is the mediolateral lateral. The CR angle is (+) toward the
 * toes and (-) toward the heel.
 *
 * ORIGIN = the centre of the 3rd metatarsal base, the AP and oblique centring
 * point. Every coordinate below is written in a design frame and shifted once
 * by `at()` so that point is the origin.
 *
 * THE ANCHOR is the 3rd metatarsal: the foot stays flat on the receptor and the
 * leg is what moves when the ankle flexes. See src/geometry/articulate.ts.
 *
 * CHECKED AGAINST Martensen, Radiographic Image Analysis 6e, chapter 6, and
 * pinned by tests/foot.test.ts, which measures the drawn outlines rather than
 * trusting these numbers:
 *   AP (CR 10 degrees toward the heel): the medial-intermediate cuneiform joint
 *     open, about a third of the talus over the calcaneus with the calcaneus
 *     clear of it laterally, the 2nd to 5th metatarsal bases slightly
 *     superimposed. Lateral rotation increases both superimpositions, medial
 *     rotation decreases them, and either closes the cuneiform joint.
 *   AP oblique, medial rotation 45 degrees (average arch): the lateral
 *     cuneiform-cuboid and navicular-cuboid joints and the 3rd-4th and 4th-5th
 *     intermetatarsal spaces open.
 *   Lateral: about half the cuboid (1.25 cm) behind the navicular, the distal
 *     fibula about 0.6 cm distal to the distal medial tibia.
 * Those joint spaces are why some cross-sections below are rolled: a joint
 * opens on a projection when the beam runs along it, so the cuboid's and the
 * lateral metatarsal bases' contact faces are set obliquely, as they are in the
 * transverse arch, and a straight box could not do it.
 *
 * NOT MODELLED: the talus is one solid, so the medial and lateral talar domes
 * a lateral is judged by are one dome here; the sesamoids; the lateral is
 * drawn toes up rather than in the usual horizontal hanging.
 */
import type { Vec3 } from "../../geometry/vec";
import { roundedBox, roundedPrism, roundedShaft } from "../boneShapes";
import type { BodyPart, Hinge, HullPrimitive, Joint, Landmark, Primitive } from "../types";

const BONE = "#ddd5c4";
const BONE_DARK = "#c9bfaa";
const SOFT = "#c8b7a6";
/**
 * How much the tarsals' and the metatarsal bases' edges are rounded, cm. See
 * `prism` below; each is capped per bone at a third of its thinnest width.
 *
 * CORNER rounds the rims of the two end faces, which is most of what the AP
 * shows. SECTION rounds the long edges, and less, because rotation closes a
 * joint by swinging those edges across each other: tests/foot.test.ts pins
 * that the medial-intermediate cuneiform joint closes on 15 degrees of either
 * rotation, and at 0.4 it no longer did.
 *
 * EDGE_JOINT is for the two edges that make the lateral cuneiform-cuboid
 * joint. The transverse arch rolls the two bones by different amounts, so they
 * meet edge to edge, and the oblique's reading of that joint (open at 45
 * degrees, closed again by 60) is the gap between those edges. Rounded like
 * the rest, it stayed open at every rotation; at 0.05 it closes by 60 again.
 */
const CORNER = 0.4;
const SECTION = 0.2;
const EDGE_JOINT = 0.05;

/** Design frame -> part frame: the 3rd metatarsal base centre becomes the origin. */
const ORIGIN: Vec3 = [0, -0.4, 0.4];
const at = (p: Vec3): Vec3 => [p[0] - ORIGIN[0], p[1] - ORIGIN[1], p[2] - ORIGIN[2]];

/** `roundedBox` about a design-frame centre. */
const box = (c: Vec3, w: number, l: number, h: number): Vec3[] => {
  const p = at(c);
  return roundedBox(p[0], p[1], p[2], w, l, h);
};

/**
 * A rectangle in the x-z cross-section, centre (cx, cz), w wide and h tall,
 * rolled about the foot's long axis by `roll` degrees (+ = its lateral side
 * down), as the transverse arch rolls the lateral bones.
 */
function section(cx: number, cz: number, w: number, h: number, roll: number): [number, number][] {
  const c = Math.cos((roll * Math.PI) / 180);
  const s = Math.sin((roll * Math.PI) / 180);
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([dx, dz]): [number, number] => [cx + dx * c + dz * s, cz - dx * s + dz * c]);
}

/**
 * A cross-section swept along y, from `y0` to `y1` (design frame), with its
 * edges and corners rounded. Either end may be a function of x, for a joint
 * face that is not square to the foot.
 *
 * The faces stay exactly where the section and the two ends put them, because
 * they are the joints: the gaps the AP and oblique criteria read are the gaps
 * between these faces. Only the edges and corners between faces are rounded,
 * which is what took the midfoot from a stack of bricks to bones.
 */
const prism = (
  sec: [number, number][],
  y0: number | ((x: number) => number),
  y1: number | ((x: number) => number),
  sectionRadius: number | number[] = SECTION,
): Vec3[] => roundedPrism(sec, y0, y1, CORNER, at, { sectionRadius });

const hull = (id: string, name: string, points: Vec3[], color = BONE): HullPrimitive => ({
  id,
  name,
  kind: "hull",
  layer: "bone",
  color,
  points,
});

/** Points around an ellipse in the x-y plane at height z (design frame). */
function ringXY(cx: number, cy: number, z: number, rx: number, ry: number, n = 16): Vec3[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return at([cx + rx * Math.cos(a), cy + ry * Math.sin(a), z]);
  });
}

// ------------------------------------------------------------ leg (moves)
/** Centre of the tibial plafond, the top of the ankle joint. */
const PLAFOND: Vec3 = [-0.6, -9.3, 4.6];
/** Centre of the talar body under it: the ankle turns about this point. */
const TALAR_BODY: Vec3 = [-0.9, -9.2, 2.6];
/** Centre of the talar head, where it meets the navicular. */
const TALAR_HEAD: Vec3 = [-1.9, -5.9, 0.9];

const tibia = hull("tibia", "Right distal tibia", [
  ...roundedShaft(at(PLAFOND), at([-0.8, -9.8, 17]), 2.9),
  ...box(PLAFOND, 3.0, 3.0, 0.8), // plafond
  ...box([-2.3, -9.0, 3.0], 0.9, 1.5, 2.2), // medial malleolus, tip at z 1.9
]);
const fibula = hull("fibula", "Right distal fibula", [
  ...roundedShaft(at([1.5, -10.3, 4.0]), at([1.3, -10.8, 17]), 1.2),
  // Lateral malleolus: posterior to the medial one, and its tip (z 1.2) about
  // 0.6 cm distal to the medial malleolus tip (z 1.9).
  ...box([1.6, -9.9, 2.4], 0.9, 1.5, 2.4),
]);
const legSoft: HullPrimitive = {
  id: "legSoft",
  name: "Soft tissue (distal leg)",
  kind: "hull",
  layer: "soft",
  color: SOFT,
  opacity: 0.12,
  points: [...ringXY(-0.4, -9.6, 1.6, 3.3, 2.1), ...ringXY(-0.5, -10.1, 18, 3.8, 3.6)],
};

// ------------------------------------------------------------ hindfoot
const talus = hull("talus", "Right talus", [
  ...box(TALAR_BODY, 2.9, 3.2, 2.6), // body; dome top z 3.9
  ...box([-1.5, -7.2, 1.8], 1.8, 1.6, 1.6), // neck
  ...box(TALAR_HEAD, 2.2, 2.2, 2.0), // head, articulating with the navicular
]);
const calcaneus = hull("calcaneus", "Right calcaneus", [
  ...box([0.5, -12.6, -0.4], 2.8, 2.6, 4.0), // tuberosity
  ...box([0.9, -9.4, -0.6], 3.0, 3.4, 2.6), // body, under the talus
  ...box([-0.8, -8.4, 0.3], 1.0, 1.6, 0.8), // sustentaculum tali
  ...box([1.9, -6.85, -1.1], 2.2, 1.4, 2.0), // anterior process, meeting the cuboid
]);

// ------------------------------------------------------------ midfoot
// Cross-sections from the AP and oblique criteria in the header.
const MED_CUN = section(-3.0, 0.2, 1.5, 3.0, 0);
const INT_CUN = section(-1.5, 1.05, 1.1, 1.6, 0);
const LAT_CUN = section(0.05, 0.6, 1.5, 1.9, 20);
const CUBOID = section(2.1, -1.2, 2.3, 2.0, 10);
/** The navicular's lateral end stays on the medial side of the cuboid joint. */
const NAVICULAR: [number, number][] = [
  [-4.0, -0.2],
  [-3.6, 1.4],
  [-2.4, 2.0],
  [-0.6, 1.8],
  [0.7, 1.0],
  [1.1, 0.3],
  [0.5, -0.2],
  [-1.2, -0.4],
  [-3.0, -0.7],
];

const navicular = hull("navicular", "Right navicular", prism(NAVICULAR, -4.65, -3.45));
const medCuneiform = hull("medCuneiform", "Right medial cuneiform", prism(MED_CUN, -3.3, -1.05));
const intCuneiform = hull("intCuneiform", "Right intermediate cuneiform", prism(INT_CUN, -3.3, -1.75));
const latCuneiform = hull("latCuneiform", "Right lateral cuneiform", prism(LAT_CUN, -3.3, -1.15, [SECTION, EDGE_JOINT, EDGE_JOINT, SECTION]));
// The cuboid's distal face slants: the 5th metatarsal base sits more proximal
// than the 4th.
const cuboid = hull("cuboid", "Right cuboid", prism(CUBOID, -6.05, (x) => -1.75 - 0.25 * (x - 1.0), [EDGE_JOINT, SECTION, SECTION, EDGE_JOINT]), BONE_DARK);

// ------------------------------------------------------------ metatarsals
interface Ray {
  n: 1 | 2 | 3 | 4 | 5;
  ordinal: string;
  /** Base cross-section and its proximal and distal y. */
  base: [number, number][];
  baseY: [number, number];
  head: Vec3;
  /** Head width and height. */
  headSize: [number, number];
  /** Interphalangeal joint (PIP for 2-5, the hallux's single IP) and tip. */
  ip: Vec3;
  tip: Vec3;
  name: string;
}

const RAYS: Ray[] = [
  { n: 1, ordinal: "1st", name: "great toe", base: section(-3.0, 0.3, 1.7, 2.2, 0), baseY: [-0.95, 0.3], head: [-3.7, 5.3, -1.7], headSize: [2.0, 1.9], ip: [-4.0, 8.3, -1.9], tip: [-4.1, 10.6, -2.0] },
  { n: 2, ordinal: "2nd", name: "second toe", base: section(-1.5, 1.0, 1.4, 1.7, 0), baseY: [-1.6, -0.4], head: [-1.8, 6.6, -1.9], headSize: [1.1, 1.3], ip: [-1.9, 9.1, -1.9], tip: [-2.0, 11.0, -2.2] },
  { n: 3, ordinal: "3rd", name: "third toe", base: section(0.0, 0.4, 1.4, 1.7, 36), baseY: [-1.0, 0.2], head: [-0.2, 6.2, -2.0], headSize: [1.0, 1.2], ip: [-0.25, 8.5, -2.0], tip: [-0.3, 10.2, -2.2] },
  { n: 4, ordinal: "4th", name: "fourth toe", base: section(1.55, -0.6, 1.3, 1.5, 58), baseY: [-1.6, -0.5], head: [1.75, 5.6, -2.0], headSize: [1.0, 1.2], ip: [2.0, 7.7, -2.0], tip: [2.15, 9.3, -2.2] },
  { n: 5, ordinal: "5th", name: "little toe", base: section(2.9, -1.6, 1.4, 1.2, 45), baseY: [-2.2, -1.1], head: [3.5, 4.6, -2.0], headSize: [1.0, 1.1], ip: [3.85, 6.4, -2.0], tip: [4.1, 7.9, -2.2] },
];

/** Centre of a ray's base, design frame. */
const baseCentre = (r: Ray): Vec3 => {
  const xs = r.base.map((p) => p[0]);
  const zs = r.base.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (r.baseY[0] + r.baseY[1]) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
};

/** The 5th metatarsal's tuberosity, flaring lateral and proximal past the cuboid. */
const MT5_TUBEROSITY: Vec3 = [3.85, -2.3, -1.8];

const metatarsals: HullPrimitive[] = RAYS.map((r) => {
  const pts = [
    ...prism(r.base, r.baseY[0], r.baseY[1]),
    ...roundedShaft(at(baseCentre(r)), at(r.head), r.n === 1 ? 1.3 : 0.8),
    ...box(r.head, r.headSize[0], 1.6, r.headSize[1]),
  ];
  if (r.n === 5) pts.push(...box(MT5_TUBEROSITY, 1.2, 1.2, 1.1));
  return hull(`mt${r.n}`, `Right ${r.ordinal} metatarsal`, pts);
});

// ------------------------------------------------------------ toes
/** Proximal phalanx from the MT head to the IP joint, the rest of the toe beyond it. */
const phalanges: HullPrimitive[] = RAYS.flatMap((r) => {
  const toe = `Right ${r.ordinal} toe (${r.name})`;
  const t = r.n === 1 ? 1.4 : 0.8;
  // The head's own rounded end reaches the joint; start the phalanx just past it.
  const start: Vec3 = [r.head[0] + (r.ip[0] - r.head[0]) * 0.3, r.head[1] + 0.75, r.head[2]];
  return [
    hull(`t${r.n}Prox`, `${toe}, proximal phalanx`, roundedShaft(at(start), at(r.ip), t)),
    hull(
      `t${r.n}Dist`,
      // Toes 2-5 have middle and distal phalanges; at this scale they are one
      // piece, said so rather than drawn as a phantom joint.
      r.n === 1 ? `${toe}, distal phalanx` : `${toe}, middle and distal phalanges`,
      roundedShaft(at([r.ip[0], r.ip[1] + 0.25, r.ip[2]]), at([r.tip[0], r.tip[1] - 0.3, r.tip[2]]), t * 0.9),
      BONE_DARK,
    ),
  ];
});

const toeSoft: HullPrimitive[] = RAYS.map((r) => ({
  id: `t${r.n}Soft`,
  name: `Soft tissue (${r.ordinal} toe)`,
  kind: "hull",
  layer: "soft",
  color: SOFT,
  opacity: 0.12,
  points: roundedShaft(at([r.head[0], r.head[1] + 0.6, r.head[2] - 0.3]), at([r.tip[0], r.tip[1] + 0.1, r.tip[2] - 0.2]), r.n === 1 ? 2.4 : 1.6),
}));

/** Heel, arch and forefoot as one envelope; the floor (sole) is z -3. */
const footSoft: HullPrimitive = {
  id: "footSoft",
  name: "Soft tissue (foot)",
  kind: "hull",
  layer: "soft",
  color: SOFT,
  opacity: 0.12,
  points: [
    ...roundedBox(...at([0.2, -12.9, -0.4]), 4.4, 3.8, 5.2), // heel pad
    ...roundedBox(...at([-0.4, -8.6, 1.0]), 5.6, 4.0, 6.4), // around the talus, below the malleoli
    ...roundedBox(...at([-0.2, -3.2, -0.3]), 8.6, 3.0, 5.4), // midfoot
    ...roundedBox(...at([-0.3, 5.0, -1.8]), 9.4, 3.4, 2.4), // ball of the foot
  ],
};

const primitives: Primitive[] = [
  legSoft,
  footSoft,
  ...toeSoft,
  tibia,
  fibula,
  talus,
  calcaneus,
  navicular,
  cuboid,
  medCuneiform,
  intCuneiform,
  latCuneiform,
  ...metatarsals,
  ...phalanges,
];

// ------------------------------------------------------------ landmarks
const mt3 = RAYS[2];
const landmarks: Landmark[] = [
  { id: "talarHead", label: "Right talar head", short: "Talar head", color: "#3a7bd5", position: at(TALAR_HEAD), labelSide: "left" },
  { id: "calcTuber", label: "Right calcaneal tuberosity", short: "Calc tuberosity", color: "#a0673a", position: at([0.2, -13.4, -0.6]), labelSide: "right" },
  { id: "navicularLm", label: "Right navicular", short: "Navicular", color: "#8e5cc2", position: at([-1.8, -4.05, 0.8]), labelSide: "left" },
  { id: "cuboidLm", label: "Right cuboid", short: "Cuboid", color: "#d9a400", position: at([2.1, -3.8, -1.2]), labelSide: "right" },
  { id: "medCunLm", label: "Right medial cuneiform", short: "Med cuneiform", color: "#17a589", position: at([-3.0, -2.2, 0.2]), labelSide: "left" },
  { id: "intCunLm", label: "Right intermediate cuneiform", short: "Int cuneiform", color: "#2e86ab", position: at([-1.5, -2.5, 1.05]), hidden: true },
  { id: "latCunLm", label: "Right lateral cuneiform", short: "Lat cuneiform", color: "#2e86ab", position: at([0.05, -2.2, 0.6]), hidden: true },
  { id: "mt3Base", label: "Right 3rd metatarsal base", short: "3rd MT base", color: "#e4572e", position: at(baseCentre(mt3)), labelSide: "right" },
  { id: "mt5Tub", label: "Right 5th metatarsal tuberosity", short: "5th MT tuberosity", color: "#c0392b", position: at(MT5_TUBEROSITY), labelSide: "right" },
  { id: "medMalleolus", label: "Right medial malleolus", short: "Med malleolus", color: "#5d6d7e", position: at([-2.3, -9.0, 2.1]), hidden: true },
  { id: "latMalleolus", label: "Right lateral malleolus", short: "Lat malleolus", color: "#5d6d7e", position: at([1.6, -9.9, 1.4]), hidden: true },
];

// ------------------------------------------------------------ joints
const LEG = ["tibia", "fibula", "legSoft", "medMalleolus", "latMalleolus"];
const TALUS = ["talus", "talarHead"];
const all = [...primitives.map((p) => p.id), ...landmarks.map((l) => l.id)];
/** Everything distal to the subtalar joint: the foot below the talus. */
const BELOW_TALUS = all.filter((id) => !LEG.includes(id) && !TALUS.includes(id));
/** Everything distal to the ankle: the talus and the foot. */
const BELOW_ANKLE = all.filter((id) => !LEG.includes(id));

const toeHinges: Hinge[] = RAYS.map((r) => ({
  // About the metatarsal head; -x so that + bends the toe toward the sole.
  pivot: at(r.head),
  axis: [-1, 0, 0],
  moves: [`t${r.n}Prox`, `t${r.n}Dist`, `t${r.n}Soft`],
}));

const joints: Joint[] = [
  {
    id: "ankle",
    name: "Ankle (talocrural)",
    positive: "dorsiflexion",
    negative: "plantar flexion",
    min: -45,
    max: 20,
    // About the transverse axis through the talar dome; +x so that + lifts the
    // toes toward the leg. With the 3rd metatarsal anchored the leg is what the
    // room sees move.
    hinges: [{ pivot: at(TALAR_BODY), axis: [1, 0, 0], moves: BELOW_ANKLE }],
  },
  {
    id: "subtalar",
    name: "Subtalar (talocalcaneal)",
    positive: "inversion",
    negative: "eversion",
    min: -15,
    max: 25,
    // The subtalar axis runs from the heel's plantar-lateral side up, forward
    // and medially through the talar neck: about 42 degrees up from the sole
    // and 23 degrees medial to the foot's long axis. Turning about it is
    // inversion one way, which lifts the medial border and turns the toes in,
    // and eversion the other.
    hinges: [{ pivot: at([-0.2, -8.3, 1.2]), axis: [-0.29, 0.684, 0.669], moves: BELOW_TALUS }],
  },
  {
    id: "toes",
    name: "Toes (MTP joints)",
    positive: "flexion",
    negative: "extension",
    min: -60,
    max: 40,
    hinges: toeHinges,
  },
];

export const foot: BodyPart = {
  id: "foot",
  name: "Foot (right)",
  primitives,
  joints,
  anchor: "mt3",
  words: {
    rotation: {
      label: "Rotation of the foot",
      minLabel: "◀ medial rotation",
      maxLabel: "lateral rotation ▶",
      positive: "lateral rotation",
      negative: "medial rotation",
    },
    lean: {
      label: "Toes down / heel up",
      minLabel: "◀ heel down",
      maxLabel: "heel up ▶",
      positive: "heel up",
      negative: "heel down",
    },
    tilt: {
      label: "Toes turned in / out",
      minLabel: "◀ toes out",
      maxLabel: "toes in ▶",
      positive: "toes in",
      negative: "toes out",
    },
    cr: { positive: "toward toes", negative: "toward heel" },
    // An AP is seen from the tube, which is looking down on the dorsum; a PA is
    // mirrored to match, as every part's is.
    squareConvention: "Viewed from above the dorsum, toes up",
    // D and Pl: dorsal and plantar. Not A and P, because the dorsum is not
    // anterior, and not a bare P, which reads as posterior.
    lateralEdges: { front: "D", back: "Pl" },
    views: {
      square: "AP (dorsoplantar)",
      back: "PA (plantodorsal)",
      lateralPos: "Mediolateral",
      lateralNeg: "Lateromedial",
      obliquePos: "lateral oblique",
      obliqueNeg: "medial oblique",
    },
  },
  landmarks,
  measurements: [],
  rayLandmarks: ["mt3Base", "talarHead", "mt5Tub"],
  namesPatientSides: false,
  presets: [
    { id: "AP", name: "AP", yaw: 0, crAngle: -10, description: "Sole flat on the IR, CR 10 degrees toward the heel" },
    { id: "AP_OBL", name: "AP medial oblique", yaw: -45, crAngle: 0, description: "Rotated medially 45 degrees, for an average arch" },
    { id: "LAT", name: "Lateral", yaw: 90, crAngle: 0, description: "Mediolateral: lateral side against the IR, leg parallel with it" },
  ],
  // 24 x 30 cm, lengthwise, for an adult foot and the distal leg.
  ir: { widthCm: 24, heightCm: 30 },
  defaults: { presetId: "AP", sidCm: 40 * 2.54, gapCm: 0 },
};
