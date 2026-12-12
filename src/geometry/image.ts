/**
 * computeImage(): the single pure function that turns a body part + a
 * positioning state into everything both views need. The 3D scene uses
 * `setup`; the radiograph uses the projected shapes, landmarks and markers.
 */
import type { BodyPart, PositioningState, Primitive } from "../data/types";
import { type Pose, jointAngle, poseBody } from "./articulate";
import { describePosition, type PositionInfo } from "./positionName";
import {
  type Setup,
  buildSetup,
  magnificationAt,
  poseMatrix,
  projectWorld,
  toWorld,
} from "./projection";
import { convexHull, primitiveSamples } from "./shapes";
import { type Vec2, type Vec3, applyMat } from "./vec";

export interface ProjectedLandmark {
  id: string;
  /** Position on the displayed image, cm; +x = viewer's right, +y = up. */
  display: Vec2;
  world: Vec3;
  magnification: number;
  /** Object-to-image distance (perpendicular to the IR), cm. */
  oidCm: number;
}

export interface Shape2D {
  id: string;
  layer: Primitive["layer"];
  density: number;
  kind: "polygon" | "polyline";
  points: Vec2[];
  /** Stroke width for polylines (cm on the image). */
  width: number;
}

export interface MeasurementResult {
  id: string;
  label: string;
  /** Unsigned horizontal distance, cm on the image. */
  distance: number;
  /**
   * Signed horizontal offset of the point from the line, cm on the image,
   * with + toward the patient's LEFT. `distance` is its magnitude.
   *
   * The sign is the whole point: a point 1.2 cm past the line reads as 1.2 cm
   * short of it if only the magnitude is shown, which is the opposite picture.
   * null on laterals, where the image's horizontal axis is anterior/posterior
   * and there is no side to sign against. That is the only case: see the note
   * on patientLeftOnX in computeImage.
   */
  offset: number | null;
  /** Patient's side the point projects on. null whenever `offset` is null. */
  side: "R" | "L" | null;
  /**
   * True when the point projects on the opposite side of the line from the
   * side it occupies in the body: it has crossed the line.
   */
  crossed: boolean;
}

/**
 * Magnification above which the drawn image is called extreme.
 *
 * Measured over the reachable control space, not chosen by taste. 4x fires on
 * 3.8% of 83,200 sampled beam states, so it stays rare enough to be read as a
 * warning rather than as decoration, and it fires on nothing the app teaches:
 * the worst of the defaults and of all six scenarios is 1.73x, and a PA chest
 * at the app's own default is 1.15x. Clinically, diagnostic radiography keeps
 * magnification near 1.1-1.25x and deliberate macroradiography stops around
 * 2x, so 4x is roughly twice the largest magnification anyone does on purpose.
 * It also sits clear of the inversion boundary below, so the two warnings do
 * not compete for the same states.
 */
export const MAX_SANE_MAGNIFICATION = 4;

/**
 * Whether the drawn geometry is still a projection a student can read.
 * Measured over every sample that is actually drawn, not over the controls:
 * what matters is where the body ended up, not which sliders were moved.
 */
export interface GeometryCheck {
  /**
   * Smallest perpendicular source-to-object distance over the drawn samples,
   * cm. Infinity for a parallel beam, which has no focal spot to fall behind.
   */
  minSodCm: number;
  /** Largest magnification over the drawn samples. 1 for a parallel beam. */
  maxMagnification: number;
  /**
   * A drawn sample is at or behind the focal spot, so its ray reaches the IR
   * only after passing through the spot and the shape is projected inside out.
   * This is the one the warning exists for: the app was drawing it silently.
   */
  inverted: boolean;
  /** Magnification past `MAX_SANE_MAGNIFICATION`, and not already inverted. */
  extreme: boolean;
}

export interface ImageResult {
  setup: Setup;
  /**
   * Where the joints put each primitive and landmark, in body space. The
   * shapes and landmarks below are already posed; this is for anything that
   * projects part of a bone on its own (the radial-head readout) and for the
   * 3D view, which turns the meshes it already has.
   */
  pose: Pose;
  position: PositionInfo;
  /** True when the IR image is mirrored for display (e.g. PA positions). */
  flipped: boolean;
  convention: string;
  /**
   * Orientation labels at the viewer's left / right edge of the image
   * (R/L for AP/PA/obliques, A/P for laterals) plus, for laterals, the
   * lead marker of the side against the IR.
   *
   * null means "this image carries no marker at that edge", which is the case
   * for a part whose `namesPatientSides` is false on an AP/PA/oblique. The
   * laterals' A/P are anterior/posterior and so survive on every part.
   * `lateralSide` is a patient-side claim and is absent on those parts too.
   */
  markers: { left: string | null; right: string | null; lateralSide?: "R" | "L" };
  landmarks: Record<string, ProjectedLandmark>;
  shapes: Shape2D[];
  measurements: Record<string, MeasurementResult>;
  geometryCheck: GeometryCheck;
}

export function yawOf(body: BodyPart, s: PositioningState): number {
  const preset = body.presets.find((p) => p.id === s.presetId) ?? body.presets[0];
  return preset.yaw + s.yawOffset;
}

/** Body origin depth: the body is placed so its nearest point is `gapCm` from the IR. */
function centerDepth(body: BodyPart, pose: Pose, R: Setup["R"], gapCm: number): number {
  let minZ = Infinity;
  for (const prim of body.primitives) {
    for (const p of primitiveSamples(prim)) minZ = Math.min(minZ, applyMat(R, pose.point(prim.id, p))[2]);
  }
  return gapCm - minZ;
}

/** "ankle 20° plantar flexion" for every joint away from rest, in declaration order. */
function jointDetails(body: BodyPart, s: PositioningState): string[] {
  const out: string[] = [];
  for (const j of body.joints ?? []) {
    const v = Math.round(jointAngle(body, s.joints, j.id));
    if (v === 0) continue;
    out.push(`${j.name.split(" (")[0].toLowerCase()} ${Math.abs(v)}° ${v > 0 ? j.positive : j.negative}`);
  }
  return out;
}

export function computeImage(body: BodyPart, s: PositioningState): ImageResult {
  const yaw = yawOf(body, s);
  const pose = poseBody(body, s.joints);
  const R = poseMatrix({ yaw, lordotic: s.lordotic, tilt: s.tilt });
  const setup = buildSetup({
    R,
    centerZ: centerDepth(body, pose, R, s.gapCm),
    sidCm: s.sidCm,
    crAngle: s.crAngle,
    beam: s.beam,
  });
  const position = describePosition(yaw, s.lordotic, s.tilt, s.crAngle, body.words);
  position.details.push(...jointDetails(body, s));

  // Display convention. AP/PA/obliques: anatomical position, as if the
  // viewer faces the patient (patient's right on viewer's left). In IR
  // coordinates seen from the tube, the patient's left points along world
  // +X for AP-type positions; when it points along -X (PA-type) we mirror.
  // Laterals are displayed as seen from the tube side (no mirroring).
  const leftWorld = applyMat(R, [1, 0, 0]);
  const flipped = !position.isLateral && leftWorld[0] < 0;
  const toDisplay = (uv: Vec2): Vec2 => (flipped ? [-uv[0], uv[1]] : uv);

  // Every patient-side claim on the image is gated on the part's own
  // `namesPatientSides`, so a part that has no left and right says nothing
  // about them anywhere - not at the edges, not on the lead marker, not in the
  // caption. The alternative, a branch on the part's id in the renderer, would
  // have put the decision where it cannot be read off the data.
  let markers: ImageResult["markers"];
  let convention: string;
  if (position.isLateral) {
    // A/P are anterior/posterior, which every part has, so they are not gated.
    // A part whose +z is not anterior (the foot's is its dorsum) names its own.
    const { front, back } = body.words?.lateralEdges ?? { front: "A", back: "P" };
    const anteriorRight = applyMat(R, [0, 0, 1])[0] > 0;
    const edges = anteriorRight ? { left: back, right: front } : { left: front, right: back };
    if (body.namesPatientSides) {
      const sideNearIR = leftWorld[2] < 0 ? "L" : "R";
      markers = { ...edges, lateralSide: sideNearIR };
      convention = `Lateral: viewed from the tube side; ${sideNearIR === "L" ? "left" : "right"} side against IR`;
    } else {
      markers = edges;
      convention = "Lateral: viewed from the tube side";
    }
  } else if (body.namesPatientSides) {
    markers = { left: "R", right: "L" };
    convention = "Anatomical position: patient's right on viewer's left";
  } else {
    // The mirror still runs on PA-type positions, so both an AP and a PA are
    // presented as if seen from the front. Saying "viewed from the tube side"
    // here - the laterals' wording - would be true of the AP and FALSE of the
    // PA, which is the whole reason the mirror exists.
    markers = { left: null, right: null };
    convention = body.words?.squareConvention ?? "Viewed from the front, as in anatomical position";
  }

  // Which way the patient's left ends up on the display x axis. The mirror
  // above is applied exactly when the patient's left points along world −X, so
  // for AP/PA/obliques this always comes out +1; deriving it instead of
  // writing +1 keeps the side naming tied to the mirror rule rather than to a
  // second, independent assumption about it.
  //
  // It is 0 on laterals, and ONLY there, because the branch above sets it so:
  // a lateral image's horizontal axis is anterior/posterior and has no side to
  // name. Math.sign cannot reach 0 by any other route. Measured over all
  // 1,563,491 integer (yaw, lordotic, tilt) combinations the sliders allow,
  // no non-lateral pose brings |leftWorld[0]| below 1.03e-2. The null checks
  // downstream are kept as a fail-closed guard, not because a non-lateral pose
  // can produce one.
  const patientLeftOnX = position.isLateral
    ? 0
    : Math.sign(flipped ? -leftWorld[0] : leftWorld[0]);

  // Degenerate-geometry check, accumulated over every point that is drawn —
  // the shape samples as well as the landmarks — because it is the drawing
  // that goes wrong, and a landmark inside the body can be healthy while the
  // torso's front surface is already behind the focal spot.
  let minSodCm = Infinity;
  let maxMagnification = 1;
  const checkPoint = (w: Vec3) => {
    if (setup.beam !== "divergent") return; // a parallel beam has no focal spot
    minSodCm = Math.min(minSodCm, setup.source[2] - w[2]);
    const m = magnificationAt(setup, w);
    // Past the focal spot the magnification is negative or infinite; those are
    // what `inverted` is for, and letting them into the maximum would hide it.
    if (Number.isFinite(m) && m > maxMagnification) maxMagnification = m;
  };

  const landmarks: Record<string, ProjectedLandmark> = {};
  for (const lm of body.landmarks) {
    const w = toWorld(setup, pose.point(lm.id, lm.position));
    checkPoint(w);
    landmarks[lm.id] = {
      id: lm.id,
      display: toDisplay(projectWorld(setup, w)),
      world: w,
      magnification: magnificationAt(setup, w),
      oidCm: w[2],
    };
  }

  const shapes: Shape2D[] = body.primitives.map((prim) => {
    const world = primitiveSamples(prim).map((p) => toWorld(setup, pose.point(prim.id, p)));
    for (const w of world) checkPoint(w);
    const pts = world.map((w) => toDisplay(projectWorld(setup, w)));
    if (prim.kind === "tube") {
      const mag = world.reduce((acc, w) => acc + magnificationAt(setup, w), 0) / world.length;
      return { id: prim.id, layer: prim.layer, density: prim.density ?? 1, kind: "polyline", points: pts, width: 2 * prim.radius * mag };
    }
    return { id: prim.id, layer: prim.layer, density: prim.density ?? 1, kind: "polygon", points: convexHull(pts), width: 0 };
  });

  const measurements: Record<string, MeasurementResult> = {};
  for (const m of body.measurements) {
    const p = landmarks[m.point]?.display;
    const line = m.line.map((id) => landmarks[id]?.display).filter((v): v is Vec2 => !!v);
    if (!p || line.length < 2) continue;
    const displayOffset = p[0] - lineXAt(line, p[1]);
    const offset = patientLeftOnX === 0 ? null : displayOffset * patientLeftOnX;
    const side = offset === null ? null : offset > 0 ? "L" : "R";
    // The side this point occupies in the body (+x = patient's left), so a
    // point that has swapped sides on the image can be told from one that has
    // merely moved. A midline point has no side and so can never cross.
    const bodyX = body.landmarks.find((lm) => lm.id === m.point)?.position[0] ?? 0;
    const ownSide = bodyX === 0 ? null : bodyX > 0 ? "L" : "R";
    measurements[m.id] = {
      id: m.id,
      label: m.label,
      distance: Math.abs(displayOffset),
      offset,
      side,
      crossed: side !== null && ownSide !== null && side !== ownSide,
    };
  }

  const inverted = minSodCm <= 0;
  const geometryCheck: GeometryCheck = {
    minSodCm,
    maxMagnification,
    inverted,
    extreme: !inverted && maxMagnification > MAX_SANE_MAGNIFICATION,
  };

  return {
    setup,
    pose,
    position,
    flipped,
    convention,
    markers,
    landmarks,
    shapes,
    measurements,
    geometryCheck,
  };
}

/** x of the polyline through `pts` at height y (linear, extrapolated at ends). */
export function lineXAt(pts: readonly Vec2[], y: number): number {
  const sorted = [...pts].sort((a, b) => a[1] - b[1]);
  let i = 0;
  while (i < sorted.length - 2 && y > sorted[i + 1][1]) i++;
  const [a, b] = [sorted[i], sorted[i + 1]];
  if (Math.abs(b[1] - a[1]) < 1e-9) return (a[0] + b[0]) / 2;
  return a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
}

/** Width / height of a projected shape on the image, cm. */
export function shapeExtent(img: ImageResult, id: string): { width: number; height: number } {
  const s = img.shapes.find((x) => x.id === id);
  if (!s) return { width: 0, height: 0 };
  const xs = s.points.map((p) => p[0]);
  const ys = s.points.map((p) => p[1]);
  return {
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
}
