import { describe, expect, it } from "vitest";
import { capsulePoints, roundedBox, roundedShaft } from "../src/data/boneShapes";
import type { Vec3 } from "../src/geometry/vec";
import { convexHull } from "../src/geometry/shapes";

/**
 * `roundedBox` exists to replace an axis-aligned `box()` cloud argument for
 * argument, so the ONE property that has to hold is that the bone stays where
 * it was and the same size. Everything else about it is cosmetic; this is not.
 */
const bounds = (pts: Vec3[]) => ({
  min: [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]))),
  max: [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i]))),
});

/** The axis-aligned box cloud the three part files used to build. */
const box = (cx: number, cy: number, cz: number, w: number, h: number, d: number): Vec3[] => {
  const pts: Vec3[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) pts.push([cx + (sx * w) / 2, cy + (sy * h) / 2, cz + (sz * d) / 2]);
  return pts;
};

/** Every box actually used by the elbow and the hand, plus the awkward cases. */
const BOXES: [string, [number, number, number, number, number, number]][] = [
  ["humeral shaft", [0.2, 6.5, -0.3, 3.0, 9.0, 2.8]],
  ["epicondylar flare, widest axis is x", [0.2, 1.2, -0.4, 7.4, 2.6, 3.0]],
  ["trochlea + capitulum", [0.1, 0.3, 0.0, 4.6, 1.8, 2.6]],
  ["medial epicondyle, a cube", [3.2, 0.9, -0.4, 1.9, 1.9, 1.9]],
  ["ulnar shaft", [1.0, -8.0, -0.4, 2.0, 11.0, 2.0]],
  ["radial neck", [-2.0, -3.4, 0.2, 1.6, 2.0, 1.6]],
  ["carpus", [-0.1, -5.4, 0.2, 5.4, 3.4, 2.4]],
  ["distal ulna, deepest axis is z", [-1.6, -9.4, 0.0, 1.8, 1.8, 4.2]],
  ["a flat slab", [0, 0, 0, 6, 0.4, 6]],
];

describe("roundedBox keeps the bone where the box put it", () => {
  it.each(BOXES)("%s", (_name, [cx, cy, cz, w, h, d]) => {
    const was = bounds(box(cx, cy, cz, w, h, d));
    const now = bounds(roundedBox(cx, cy, cz, w, h, d));
    for (const i of [0, 1, 2]) {
      expect(now.min[i]).toBeCloseTo(was.min[i], 9);
      expect(now.max[i]).toBeCloseTo(was.max[i], 9);
    }
  });

  it("turns a cube into a sphere, which is what an epicondyle wanted", () => {
    const pts = roundedBox(3.2, 0.9, -0.4, 1.9, 1.9, 1.9);
    for (const p of pts) {
      const r = Math.hypot(p[0] - 3.2, p[1] - 0.9, p[2] + 0.4);
      expect(r).toBeCloseTo(0.95, 9);
    }
  });
});

describe("the point cloud is a capsule, not a box", () => {
  /**
   * THE WHOLE POINT, and it is why adding points to a box was never going to
   * help: a box's silhouette is a hexagon from any general direction, however
   * many samples it has, because every sample is at a corner. A capsule's is a
   * stadium. Counting the hull vertices of the projection separates them.
   */
  const project = (pts: Vec3[], dir: "xy" | "xz") =>
    convexHull(pts.map((p): [number, number] => (dir === "xy" ? [p[0], p[1]] : [p[0], p[2]])));

  it("has a rounder outline than the box it replaces, seen from the side", () => {
    const args: [number, number, number, number, number, number] = [0.2, 6.5, -0.3, 3.0, 9.0, 2.8];
    expect(project(box(...args), "xy").length).toBe(4); // a box, seen square on
    expect(project(roundedBox(...args), "xy").length).toBeGreaterThan(12);
  });

  it("costs around*(2 + 2*capRings) + 2 points, and nothing along the straight part", () => {
    // Rings along the shaft would be interior to the hull of the two end
    // rings, so they would cost without changing any outline.
    const n = (around: number, capRings: number) =>
      capsulePoints([0, 0, 0], [0, 5, 0], 1, 1, 1, { around, capRings }).length;
    expect(n(8, 2)).toBe(8 * (2 + 2 * 2) + 2);
    expect(n(12, 1)).toBe(12 * (2 + 2 * 1) + 2);
    // The default, which is what the elbow and the hand are costed at.
    expect(capsulePoints([0, 0, 0], [0, 5, 0], 1, 1, 1).length).toBe(50);
  });

  it("puts every sample on the surface it claims", () => {
    // Distance from the segment, for a circular cross-section, must be the
    // radius everywhere - on the caps too, which is what makes them round.
    const a: Vec3 = [1, 2, 3];
    const b: Vec3 = [1, 7, 3];
    for (const p of capsulePoints(a, b, 0.8, 0.8, 0.8)) {
      const t = Math.max(0, Math.min(1, (p[1] - a[1]) / (b[1] - a[1])));
      const q = [a[0], a[1] + t * (b[1] - a[1]), a[2]];
      expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])).toBeCloseTo(0.8, 9);
    }
  });
});

describe("roundedShaft spans the two joint centres it is given", () => {
  it("reaches half a thickness past each end, which is what the end cubes did", () => {
    const a: Vec3 = [0, 0, 0];
    const b: Vec3 = [0, -4, 0];
    const bb = bounds(roundedShaft(a, b, 1.0));
    expect(bb.max[1]).toBeCloseTo(0.5, 9);
    expect(bb.min[1]).toBeCloseTo(-4.5, 9);
    expect(bb.max[0]).toBeCloseTo(0.5, 9);
    expect(bb.min[0]).toBeCloseTo(-0.5, 9);
  });

  it("works on a digit that is not vertical", () => {
    // The thumb runs diagonally, which is the case the old three-box shaft was
    // built the way it was to cope with.
    const a: Vec3 = [4.6, -1.6, 1.2];
    const b: Vec3 = [6.0, 0.6, 1.6];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const pts = roundedShaft(a, b, 1.0);
    // Longest distance between any two samples is the capsule's length.
    let maxD = 0;
    for (const p of pts)
      for (const q of pts) maxD = Math.max(maxD, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    expect(maxD).toBeCloseTo(len + 1.0, 6);
  });
});
