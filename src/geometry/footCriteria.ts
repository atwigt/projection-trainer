/**
 * The readings an AP, oblique or lateral foot is judged by (Martensen,
 * Radiographic Image Analysis 6e, ch. 6), measured on the drawn image.
 *
 * MEASURED, NOT LOOKED UP, like the elbow's radial head reading: every number
 * here comes from the outlines on the screen, so a rotated foot reads
 * differently because the picture IS different, not because a table says so.
 *
 * Two kinds of reading:
 *  - `jointSpace`: the width of the space between two bones as a reader sees
 *    it, across the image. Positive is an open joint, negative is how far the
 *    two outlines overlap.
 *  - `overlapShare`: how much of one bone's outline lies over another's, as a
 *    share of the first bone's area ("a third of the talus superimposes the
 *    calcaneus").
 */
import type { ImageResult } from "./image";
import type { Vec2 } from "./vec";

/** [min, max] x where the horizontal line at height y crosses a convex polygon. */
function chordAt(poly: readonly Vec2[], y: number): [number, number] | null {
  const xs: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    if (p[1] === q[1]) {
      if (p[1] === y) xs.push(p[0], q[0]);
      continue;
    }
    if ((p[1] - y) * (q[1] - y) <= 0) xs.push(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
  }
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}

function shape(img: ImageResult, id: string): Vec2[] {
  const s = img.shapes.find((x) => x.id === id);
  if (!s || s.kind !== "polygon") throw new Error(`no polygon "${id}" on this image`);
  return s.points;
}

const centroidX = (poly: readonly Vec2[]) => poly.reduce((a, p) => a + p[0], 0) / poly.length;

/**
 * Narrowest horizontal space between two bones over the height they share on
 * the image, cm. Negative: the outlines overlap by that much at their most
 * overlapped height. null when the two do not share any height at all.
 *
 * `heights` narrows the reading to a band of image heights, for a joint that
 * is only part of the two bones' shared length: the intermetatarsal joints are
 * at the bases, and the shafts and heads beyond them are not those joints.
 */
export function jointSpace(
  img: ImageResult,
  idA: string,
  idB: string,
  heights?: [number, number],
  samples = 40,
): number | null {
  let a = shape(img, idA);
  let b = shape(img, idB);
  if (centroidX(a) > centroidX(b)) [a, b] = [b, a];
  let lo = Math.max(Math.min(...a.map((p) => p[1])), Math.min(...b.map((p) => p[1])));
  let hi = Math.min(Math.max(...a.map((p) => p[1])), Math.max(...b.map((p) => p[1])));
  if (heights) {
    lo = Math.max(lo, Math.min(...heights));
    hi = Math.min(hi, Math.max(...heights));
  }
  if (hi <= lo) return null;
  let best = Infinity;
  for (let i = 1; i < samples; i++) {
    const y = lo + ((hi - lo) * i) / samples;
    const ca = chordAt(a, y);
    const cb = chordAt(b, y);
    if (ca && cb) best = Math.min(best, cb[0] - ca[1]);
  }
  return Number.isFinite(best) ? best : null;
}

const area = (poly: readonly Vec2[]) => {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    s += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(s) / 2;
};

/** Sutherland-Hodgman: `subject` clipped to the convex polygon `clip`. */
function clipConvex(subject: readonly Vec2[], clip: readonly Vec2[]): Vec2[] {
  // Orientation of the clip polygon, so "inside" is the same side of every edge.
  let s = 0;
  for (let i = 0; i < clip.length; i++) {
    const p = clip[i];
    const q = clip[(i + 1) % clip.length];
    s += p[0] * q[1] - q[0] * p[1];
  }
  const sign = s >= 0 ? 1 : -1;
  let out: Vec2[] = [...subject];
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const inside = (p: Vec2) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >= 0;
    const cross = (p: Vec2, q: Vec2): Vec2 => {
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const t = (ex * (a[1] - p[1]) - ey * (a[0] - p[0])) / (ex * dy - ey * dx);
      return [p[0] + t * dx, p[1] + t * dy];
    };
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j];
      const q = input[(j + 1) % input.length];
      if (inside(q)) {
        if (!inside(p)) out.push(cross(p, q));
        out.push(q);
      } else if (inside(p)) out.push(cross(p, q));
    }
  }
  return out;
}

/** Share of bone A's drawn area that lies over bone B, 0 to 1. */
export function overlapShare(img: ImageResult, idA: string, idB: string): number {
  const a = shape(img, idA);
  const b = shape(img, idB);
  const whole = area(a);
  return whole > 0 ? area(clipConvex(a, b)) / whole : 0;
}

/**
 * The image band where the metatarsal bases and their joints are: from just
 * proximal to the 5th base to just distal to the 3rd, read off the 3rd base
 * landmark so it moves with the foot.
 */
export function metatarsalBaseBand(img: ImageResult): [number, number] {
  const y = img.landmarks.mt3Base.display[1];
  return [y - 1.0, y - 0.1];
}

/**
 * How far bone A's outline reaches past bone B's on one side, cm across the
 * image: "about 2 cm of the calcaneus is clear of the talus laterally". `side`
 * is the image side, +1 for the viewer's right.
 */
export function clearance(img: ImageResult, idA: string, idB: string, side: 1 | -1): number {
  const a = shape(img, idA).map((p) => p[0] * side);
  const b = shape(img, idB).map((p) => p[0] * side);
  return Math.max(...a) - Math.max(...b);
}
