/**
 * Joints: turns a part's rest-pose geometry into the pose its joint sliders
 * describe.
 *
 * Every segment moves RIGIDLY, so a pose is one rotation-plus-translation per
 * primitive and per landmark. Nothing here re-samples or re-shapes a bone; a
 * flexed elbow is the extended elbow's own forearm, turned about the elbow.
 * That is what keeps the 3D view and the radiograph identical: the 3D view
 * applies the same transform to the mesh it already had, and computeImage
 * applies it to the sample points it already had.
 *
 * HOW HINGES COMPOSE. Each hinge is written in the REST pose (its pivot and
 * axis are where they are with every joint at 0) and lists every id it
 * carries, distal pieces included. A point is moved by every hinge that
 * carries it, the most distal first: the toe turns about the MTP joint, and
 * then the whole foot, toe included, turns about the ankle. Because hinges are
 * declared proximal to distal, "most distal first" is "latest declared first",
 * and that is only correct if two hinges that share an id are nested - the
 * later one carrying a subset of what the earlier one carries.
 * `nestingProblems` checks exactly that, and tests/joints.test.ts runs it over
 * every registered part.
 *
 * THE ANCHOR. Anatomically the ankle moves the foot on the leg. On a
 * radiograph it is the other way round: the foot is on the receptor and the
 * central ray is centred on it, so the LEG is what moves. A part names the
 * primitive that stays still (`BodyPart.anchor`), and every transform is taken
 * relative to it. Joint signs keep their anatomical meaning either way - the
 * relative motion is the same - only which piece the room sees move changes.
 */
import type { BodyPart, Hinge, PositioningState } from "../data/types";
import { DEG, IDENTITY, type Mat3, type Vec3, add, applyMat, mulMat, sub } from "./vec";

/** p -> R p + t. */
export interface Rigid {
  R: Mat3;
  t: Vec3;
}

export const RIGID_IDENTITY: Rigid = { R: IDENTITY, t: [0, 0, 0] };

export function applyRigid(T: Rigid, p: Vec3): Vec3 {
  return add(applyMat(T.R, p), T.t);
}

/** a ∘ b: apply b, then a. */
export function composeRigid(a: Rigid, b: Rigid): Rigid {
  return { R: mulMat(a.R, b.R), t: add(applyMat(a.R, b.t), a.t) };
}

function transpose(m: Mat3): Mat3 {
  return [
    [m[0][0], m[1][0], m[2][0]],
    [m[0][1], m[1][1], m[2][1]],
    [m[0][2], m[1][2], m[2][2]],
  ];
}

export function invertRigid(T: Rigid): Rigid {
  const Rt = transpose(T.R);
  const t = applyMat(Rt, T.t);
  return { R: Rt, t: [-t[0], -t[1], -t[2]] };
}

/** Rotation by `rad` about unit-normalised `axis` (Rodrigues), right-handed. */
export function axisAngle(axis: Vec3, rad: number): Mat3 {
  const n = Math.hypot(axis[0], axis[1], axis[2]);
  const [x, y, z] = [axis[0] / n, axis[1] / n, axis[2] / n];
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const C = 1 - c;
  return [
    [c + x * x * C, x * y * C - z * s, x * z * C + y * s],
    [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
    [z * x * C - y * s, z * y * C + x * s, c + z * z * C],
  ];
}

/** The rigid motion of one hinge turned `deg` degrees. */
export function hingeRigid(h: Hinge, deg: number): Rigid {
  const R = axisAngle(h.axis, deg * (h.ratio ?? 1) * DEG);
  return { R, t: sub(h.pivot, applyMat(R, h.pivot)) };
}

/** Where every primitive and landmark of a part goes in one pose. */
export interface Pose {
  /** False when every joint is at rest: every transform is the identity. */
  moved: boolean;
  /** The transform for a primitive or landmark id (identity if unknown). */
  of(id: string): Rigid;
  /** A rest-pose point belonging to `id`, posed. */
  point(id: string, p: Vec3): Vec3;
}

const REST_POSE: Pose = {
  moved: false,
  of: () => RIGID_IDENTITY,
  point: (_id, p) => p,
};

/** The angle a state gives a joint, clamped to the joint's own range. */
export function jointAngle(body: BodyPart, joints: PositioningState["joints"], id: string): number {
  const j = body.joints?.find((x) => x.id === id);
  if (!j) return 0;
  const v = joints?.[id] ?? 0;
  return Math.min(j.max, Math.max(j.min, v));
}

export function poseBody(body: BodyPart, joints: PositioningState["joints"]): Pose {
  const defs = body.joints ?? [];
  // Hinges in declaration order (proximal to distal), with their angles.
  const active: { h: Hinge; T: Rigid }[] = [];
  for (const j of defs) {
    const deg = jointAngle(body, joints, j.id);
    if (deg === 0) continue;
    for (const h of j.hinges) active.push({ h, T: hingeRigid(h, deg) });
  }
  if (active.length === 0) return REST_POSE;

  const cache = new Map<string, Rigid>();
  /** Composite of every active hinge that carries `id`, distal applied first. */
  const raw = (id: string): Rigid => {
    let T = RIGID_IDENTITY;
    // Declaration order composed left to right: T = H_proximal ∘ … ∘ H_distal,
    // so the distal hinge acts on the point first.
    for (const a of active) if (a.h.moves.includes(id)) T = composeRigid(T, a.T);
    return T;
  };
  const anchorInv = body.anchor ? invertRigid(raw(body.anchor)) : RIGID_IDENTITY;
  const of = (id: string): Rigid => {
    const hit = cache.get(id);
    if (hit) return hit;
    const T = composeRigid(anchorInv, raw(id));
    cache.set(id, T);
    return T;
  };
  return { moved: true, of, point: (id, p) => applyRigid(of(id), p) };
}

/**
 * Everything that would make `poseBody` compose a part wrongly, as readable
 * strings; empty means the part's joints are well formed.
 */
export function nestingProblems(body: BodyPart): string[] {
  const out: string[] = [];
  const ids = new Set([...body.primitives.map((p) => p.id), ...body.landmarks.map((l) => l.id)]);
  if (body.anchor && !body.primitives.some((p) => p.id === body.anchor))
    out.push(`anchor ${body.anchor} is not a primitive`);
  const hinges: { name: string; h: Hinge }[] = [];
  const jointIds = new Set<string>();
  for (const j of body.joints ?? []) {
    if (jointIds.has(j.id)) out.push(`joint id ${j.id} repeated`);
    jointIds.add(j.id);
    if (!(j.min < 0 || j.min === 0) || !(j.max > 0 || j.max === 0) || j.min >= j.max)
      out.push(`joint ${j.id}: range ${j.min}..${j.max} must contain 0`);
    j.hinges.forEach((h, i) => {
      for (const id of h.moves) if (!ids.has(id)) out.push(`joint ${j.id} hinge ${i}: unknown id ${id}`);
      if (Math.hypot(...h.axis) < 1e-9) out.push(`joint ${j.id} hinge ${i}: zero axis`);
      hinges.push({ name: `${j.id}#${i}`, h });
    });
  }
  for (let a = 0; a < hinges.length; a++)
    for (let b = a + 1; b < hinges.length; b++) {
      const A = new Set(hinges[a].h.moves);
      const shared = hinges[b].h.moves.filter((id) => A.has(id));
      if (shared.length === 0) continue;
      const loose = hinges[b].h.moves.filter((id) => !A.has(id));
      if (loose.length > 0)
        out.push(`${hinges[b].name} shares ${shared[0]} with ${hinges[a].name} but also carries ${loose.join(", ")}, which it does not`);
    }
  return out;
}
