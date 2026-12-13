/**
 * Point clouds for bones that look like bones.
 *
 * WHY THIS EXISTS, because the obvious fix does nothing. Every hull primitive
 * is drawn on the radiograph as the 2D convex hull of its projected samples,
 * so the drawn OUTLINE is decided by the SHAPE CLASS of the cloud and not by
 * how many points are in it. A box projects to a hexagon however finely it is
 * subdivided - adding points to a box buys nothing at all. The elbow and the
 * hand were built entirely from axis-aligned boxes, and that is why they read
 * as blocky rather than as low-resolution.
 *
 * `roundedBox` is a drop-in replacement for the `box(cx, cy, cz, w, h, d)`
 * those files used: SAME CENTRE, SAME EXTENTS, same arguments in the same
 * order, so a bone keeps its place and its size exactly and only its corners
 * change. It samples a capsule - a sphere-swept segment - inscribed in the box
 * so that the capsule's bounding box IS the box:
 *
 *     the longest side becomes the capsule's axis;
 *     the two shorter half-sides become the cross-section's two radii;
 *     the rounding along the axis is the smaller of those two radii, and the
 *       straight part of the axis shrinks by twice that, so the total extent
 *       is unchanged.
 *
 * A cube therefore comes out as a sphere, which is what the epicondyles and
 * the radial head wanted anyway.
 *
 * COST. The hull of a cylinder's two end circles IS the cylinder, so no rings
 * are sampled along the straight part - they would be interior points and
 * would cost without changing any outline. What is sampled is the two end
 * rings, `capRings` rings per rounded cap, and the two poles:
 * `around * (2 + 2 * capRings) + 2` points.
 */
import type { Vec3 } from "../geometry/vec";

export interface RoundingOpts {
  /** Samples around the cross-section. */
  around?: number;
  /** Rings per rounded cap, not counting the pole. */
  capRings?: number;
  /**
   * Unit vector the `rv` radius is measured along; `rw` is then measured along
   * the axis perpendicular to both it and the segment. Defaults to an
   * arbitrary perpendicular, which is fine only when `rv === rw`.
   *
   * `roundedBox` passes it, and must: without it the two radii land on
   * whichever perpendiculars the fallback happened to produce, which for a
   * y-axis bone is z and x - the radii swapped. The extents test caught that,
   * and it was in the shipped elbow and hand until it did.
   */
  vAxis?: Vec3;
  /**
   * Unit vector along the capsule's own axis, used ONLY when `a` and `b`
   * coincide and the segment therefore names no direction. `roundedBox` passes
   * it for the cube case, where the two together are the whole frame.
   */
  axis?: Vec3;
}

/**
 * Chosen by looking at the elbow and the hand in a browser, not by taste in
 * the abstract. 8 around is enough because a bone is a few millimetres wide on
 * the image and the straight sides of a shaft are CORRECT - what reads as
 * blocky is the square ends, which is what `capRings` fixes.
 */
const DEFAULTS = { around: 8, capRings: 2 };

/** Any unit vector perpendicular to `u`. */
function perpendicularTo(u: Vec3): Vec3 {
  // Cross with whichever world axis `u` is least aligned to, so the cross
  // product is never near zero.
  const ax = Math.abs(u[0]);
  const ay = Math.abs(u[1]);
  const az = Math.abs(u[2]);
  const other: Vec3 = ax <= ay && ax <= az ? [1, 0, 0] : ay <= az ? [0, 1, 0] : [0, 0, 1];
  const c: Vec3 = [
    u[1] * other[2] - u[2] * other[1],
    u[2] * other[0] - u[0] * other[2],
    u[0] * other[1] - u[1] * other[0],
  ];
  const n = Math.hypot(c[0], c[1], c[2]);
  return [c[0] / n, c[1] / n, c[2] / n];
}

/**
 * Surface samples of a capsule: the segment `a`-`b` swept by an ellipse of
 * radii `rv` and `rw` across it, with half-ellipsoid caps of axial length
 * `capLen` beyond each end. Extents are `|b-a| + 2*capLen` along the axis and
 * `2*rv` by `2*rw` across it.
 *
 * `a` and `b` may coincide, and then the result is an ellipsoid about that
 * point - the frame falls back to the world axes, which is the only case where
 * the axis direction is not defined by the segment.
 */
export function capsulePoints(
  a: Vec3,
  b: Vec3,
  rv: number,
  rw: number,
  capLen: number,
  opts: RoundingOpts = {},
): Vec3[] {
  const { around, capRings } = { ...DEFAULTS, ...opts };
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  const u: Vec3 = len < 1e-9 ? (opts.axis ?? [0, 1, 0]) : [d[0] / len, d[1] / len, d[2] / len];
  const v = opts.vAxis ?? perpendicularTo(u);
  const w: Vec3 = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];

  const out: Vec3[] = [];
  /** One ring: centre `c`, cross-section scaled by `s`. */
  const ring = (c: Vec3, s: number) => {
    for (let i = 0; i < around; i++) {
      const th = (i / around) * 2 * Math.PI;
      const cv = rv * s * Math.cos(th);
      const cw = rw * s * Math.sin(th);
      out.push([c[0] + cv * v[0] + cw * w[0], c[1] + cv * v[1] + cw * w[1], c[2] + cv * v[2] + cw * w[2]]);
    }
  };
  /** `p` offset by `t` along the axis. */
  const along = (p: Vec3, t: number): Vec3 => [p[0] + u[0] * t, p[1] + u[1] * t, p[2] + u[2] * t];

  ring(a, 1);
  ring(b, 1);
  for (const [end, dir] of [
    [a, -1],
    [b, 1],
  ] as const) {
    for (let k = 1; k <= capRings; k++) {
      // Quarter-turn split into capRings+1 steps, so no ring lands on the pole.
      const ph = (k / (capRings + 1)) * (Math.PI / 2);
      ring(along(end, dir * capLen * Math.sin(ph)), Math.cos(ph));
    }
    out.push(along(end, dir * capLen));
  }
  return out;
}

/**
 * The capsule inscribed in `box(cx, cy, cz, w, h, d)`, with the same centre
 * and the same extents. Argument-for-argument a replacement for that `box`.
 */
export function roundedBox(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  opts: RoundingOpts = {},
): Vec3[] {
  const half: [number, number, number] = [w / 2, h / 2, d / 2];
  // Longest side is the axis; ties go to the earlier axis, which only matters
  // for a cube, where every choice gives the same sphere.
  const axis = half[0] >= half[1] && half[0] >= half[2] ? 0 : half[1] >= half[2] ? 1 : 2;
  const cross = [0, 1, 2].filter((i) => i !== axis) as [number, number];
  const rv = half[cross[0]];
  const rw = half[cross[1]];
  const capLen = Math.min(rv, rw);
  // Shorten the straight part by the rounding at each end, so the capsule's
  // extent along the axis is exactly the box's.
  const straight = Math.max(0, half[axis] - capLen);
  const shift = (sign: -1 | 1): Vec3 => [
    cx + (axis === 0 ? sign * straight : 0),
    cy + (axis === 1 ? sign * straight : 0),
    cz + (axis === 2 ? sign * straight : 0),
  ];
  // The frame is stated rather than derived. `rv` is the half-extent along
  // world axis `cross[0]`, so the ring has to be told that - the default
  // perpendicular would put it on a different axis and silently swap the two
  // radii. And a cube has `straight === 0`, which leaves the segment with no
  // direction at all, so the axis has to be stated too.
  const unit = (i: number): Vec3 => [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0];
  return capsulePoints(shift(-1), shift(1), rv, rw, capLen, {
    ...opts,
    axis: unit(axis),
    vAxis: unit(cross[0]),
  });
}

/**
 * A bone as a rounded shaft between two joint centres, `t` thick: the capsule
 * from `a` to `b` with a circular cross-section of diameter `t` and caps that
 * reach half a thickness past each joint centre, so the joint is covered.
 */
export function roundedShaft(a: Vec3, b: Vec3, t: number, opts: RoundingOpts = {}): Vec3[] {
  return capsulePoints(a, b, t / 2, t / 2, t / 2, opts);
}

// ---------------------------------------------------------------- corners
//
// The capsules above suit a bone that IS a shaft or a knob. Two other kinds of
// bone were still drawn with sharp corners, and the corners were what made the
// foot's midfoot and the pelvis and shoulder read as cut-out cardboard:
//
//   - a tarsal or a metatarsal base, whose flat faces ARE the joints. A
//     capsule would round those faces away, and the joint spaces a foot is
//     judged by are the gaps between them. `roundedPrism` keeps every face
//     exactly where it was and rounds only the edges and corners between them.
//   - a bone given as a handful of outline points (the hip bone, the
//     scapula). `roundedHull` keeps every one of those points on the surface
//     and rounds the corners they make.
//
// Both work the same way: the hull of small spheres whose surfaces pass
// through the old corners is the old solid with its corners rounded. That is
// a Minkowski sum, and it is why no face moves: a sphere set back from two
// faces by its own radius touches both and crosses neither.

/** Samples around a sphere, set by `around` like the capsules' rings. */
function blob(c: Vec3, r: number, around: number, u?: Vec3, rn = r): Vec3[] {
  // u: a unit normal along which the radius is `rn` rather than `r`, for a
  // plate whose thickness is less than the rounding it wants in its own plane.
  const out: Vec3[] = [];
  const n = u ?? [0, 0, 1];
  const v = perpendicularTo(n);
  const w: Vec3 = [n[1] * v[2] - n[2] * v[1], n[2] * v[0] - n[0] * v[2], n[0] * v[1] - n[1] * v[0]];
  const rings = 3;
  for (let k = -rings; k <= rings; k++) {
    const ph = (k / (rings + 1)) * (Math.PI / 2);
    const along = rn * Math.sin(ph);
    const rad = r * Math.cos(ph);
    for (let i = 0; i < around; i++) {
      const th = (i / around) * 2 * Math.PI + (k % 2 ? Math.PI / around : 0);
      const a = rad * Math.cos(th);
      const b = rad * Math.sin(th);
      out.push([c[0] + n[0] * along + v[0] * a + w[0] * b, c[1] + n[1] * along + v[1] * a + w[1] * b, c[2] + n[2] * along + v[2] * a + w[2] * b]);
    }
  }
  out.push([c[0] + n[0] * rn, c[1] + n[1] * rn, c[2] + n[2] * rn], [c[0] - n[0] * rn, c[1] - n[1] * rn, c[2] - n[2] * rn]);
  return out;
}

/**
 * The centres of the corner circles of a convex polygon whose corners are
 * rounded by `r`: for each corner, the point `r[i]` in from both of the edges
 * that meet there. With one `r` for every corner that is simply the polygon
 * moved in by `r`. The polygon may be wound either way.
 */
export function insetPolygon(poly: readonly [number, number][], r: number | readonly number[]): [number, number][] {
  const ri = (i: number) => (typeof r === "number" ? r : r[i]);
  const n = poly.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % n];
    area += ax * by - bx * ay;
  }
  const s = area > 0 ? 1 : -1; // inward normal of a CCW edge is its left
  /** Edge i (from vertex i to i+1) moved in by `by`. */
  const line = (i: number, by: number) => {
    const p = poly[i];
    const q = poly[(i + 1) % n];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const len = Math.hypot(dx, dy);
    const nx = (-dy / len) * s;
    const ny = (dx / len) * s;
    return { p: [p[0] + nx * by, p[1] + ny * by] as [number, number], d: [dx, dy] as [number, number] };
  };
  return poly.map((_, i) => {
    // Corner i is where edge i-1 ends and edge i starts.
    const cur = line(i, ri(i));
    const prev = line((i + n - 1) % n, ri(i));
    // prev.p + t*prev.d = cur.p + u*cur.d
    const det = prev.d[0] * -cur.d[1] - prev.d[1] * -cur.d[0];
    if (Math.abs(det) < 1e-12) return cur.p;
    const ex = cur.p[0] - prev.p[0];
    const ey = cur.p[1] - prev.p[1];
    const t = (ex * -cur.d[1] - ey * -cur.d[0]) / det;
    return [prev.p[0] + prev.d[0] * t, prev.p[1] + prev.d[1] * t];
  });
}

/** The largest rounding a convex section of this size can take: a third of its thinnest width. */
function maxRoundingFor(poly: readonly [number, number][]): number {
  let thinnest = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const nx = -(q[1] - p[1]) / len;
    const ny = (q[0] - p[0]) / len;
    const ds = poly.map((o) => (o[0] - p[0]) * nx + (o[1] - p[1]) * ny);
    thinnest = Math.min(thinnest, Math.max(...ds) - Math.min(...ds));
  }
  return thinnest / 3;
}

/**
 * A convex cross-section in the x-z plane, swept along y from `y0` to `y1`,
 * with its edges and corners rounded by `r` and every face left in place.
 * Either end may be a function of x, for a joint face that is not square to
 * the bone's length. `to` maps each point into the caller's frame.
 *
 * `r` is capped at a third of the section's thinnest width and a third of its
 * length, so a thin bone is never rounded into something narrower than it is.
 */
export function roundedPrism(
  section: readonly [number, number][],
  y0: number | ((x: number) => number),
  y1: number | ((x: number) => number),
  r: number,
  to: (p: Vec3) => Vec3 = (p) => p,
  opts: RoundingOpts & { sectionRadius?: number | readonly number[] } = {},
): Vec3[] {
  const f = (y: number | ((x: number) => number), x: number) => (typeof y === "number" ? y : y(x));
  const lengths = section.map(([x]) => f(y1, x) - f(y0, x));
  // Along the bone (`r`, rounding the rims of the two end faces) and across it
  // (`sectionRadius`, rounding the long edges, one per corner of the section
  // if need be). They differ where a joint is made by a long EDGE rather than
  // a face: rounding that edge would open a joint the book says is closed.
  // See the lateral cuneiform and the cuboid in foot.ts.
  const ry = Math.min(r, Math.min(...lengths) / 3);
  const cap = maxRoundingFor(section);
  const want = opts.sectionRadius ?? r;
  const rs = section.map((_, i) => Math.min(typeof want === "number" ? want : want[i], cap));
  const inner = insetPolygon(section, rs);
  const around = opts.around ?? DEFAULTS.around;
  const Y: Vec3 = [0, 1, 0];
  return inner.flatMap(([x, z], i) =>
    [...blob([x, f(y0, x) + ry, z], rs[i], around, Y, ry), ...blob([x, f(y1, x) - ry, z], rs[i], around, Y, ry)].map(to),
  );
}

/**
 * The convex hull of `points` with its corners rounded by `r`. Every given
 * point stays on the surface: each becomes a sphere whose centre is set back
 * by `r` toward the middle of the bone and whose surface passes through it.
 *
 * For a plate (the scapula), give its `normal` and a smaller `normalRadius`,
 * and the rounding happens in the plate's own plane without making it thicker.
 */
export function roundedHull(
  points: readonly Vec3[],
  r: number,
  opts: RoundingOpts & { normal?: Vec3; normalRadius?: number } = {},
): Vec3[] {
  const c = points.reduce<Vec3>((a, p) => [a[0] + p[0] / points.length, a[1] + p[1] / points.length, a[2] + p[2] / points.length], [0, 0, 0]);
  const n = opts.normal;
  const nn = n ? Math.hypot(n[0], n[1], n[2]) : 1;
  const u: Vec3 | undefined = n ? [n[0] / nn, n[1] / nn, n[2] / nn] : undefined;
  const around = opts.around ?? DEFAULTS.around;
  return points.flatMap((p) => {
    let d: Vec3 = [c[0] - p[0], c[1] - p[1], c[2] - p[2]];
    if (u) {
      const k = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
      d = [d[0] - k * u[0], d[1] - k * u[1], d[2] - k * u[2]];
    }
    const len = Math.hypot(d[0], d[1], d[2]);
    const t = Math.min(r, len) / (len || 1);
    const centre: Vec3 = [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
    return blob(centre, Math.min(r, len), around, u, u ? (opts.normalRadius ?? r) : Math.min(r, len));
  });
}
