/**
 * Joints, for every registered part: the rules in src/geometry/articulate.ts
 * that keep a posed part a real, rigid piece of anatomy.
 */
import { describe, expect, it } from "vitest";
import { bodyParts } from "../src/data/bodyParts";
import type { PositioningState } from "../src/data/types";
import { nestingProblems, poseBody } from "../src/geometry/articulate";
import { computeImage } from "../src/geometry/image";
import { primitiveSamples } from "../src/geometry/shapes";

const ENTRIES = Object.entries(bodyParts);

const base = (presetId: string, joints?: Record<string, number>): PositioningState => ({
  presetId,
  yawOffset: 0,
  lordotic: 0,
  tilt: 0,
  crAngle: 0,
  sidCm: 100,
  gapCm: 1,
  beam: "divergent",
  ...(joints ? { joints } : {}),
});

describe.each(ENTRIES)("joints: %s", (_id, { body: b }) => {
  it("declares hinges that nest, around an anchor that exists", () => {
    expect(nestingProblems(b)).toEqual([]);
  });

  it("keeps every preset's joint angles inside each joint's range", () => {
    for (const p of b.presets)
      for (const [id, deg] of Object.entries(p.joints ?? {})) {
        const j = b.joints?.find((x) => x.id === id);
        expect(j, `${p.id} names joint ${id}`).toBeDefined();
        expect(deg).toBeGreaterThanOrEqual(j!.min);
        expect(deg).toBeLessThanOrEqual(j!.max);
      }
  });

  it("draws the same image with every joint at 0 as with no joints at all", () => {
    const zeros = Object.fromEntries((b.joints ?? []).map((j) => [j.id, 0]));
    const a = computeImage(b, base(b.defaults.presetId));
    const c = computeImage(b, base(b.defaults.presetId, zeros));
    expect(c.shapes.map((s) => s.points)).toEqual(a.shapes.map((s) => s.points));
  });

  it("moves each piece rigidly, and never the anchor", () => {
    for (const j of b.joints ?? [])
      for (const deg of [j.min, j.max]) {
        const pose = poseBody(b, { [j.id]: deg });
        for (const prim of b.primitives) {
          const pts = primitiveSamples(prim);
          const q = pts.map((p) => pose.point(prim.id, p));
          // Distances inside a piece are unchanged: it turned, it did not bend.
          for (const k of [1, Math.floor(pts.length / 2), pts.length - 1]) {
            const d0 = Math.hypot(pts[k][0] - pts[0][0], pts[k][1] - pts[0][1], pts[k][2] - pts[0][2]);
            const d1 = Math.hypot(q[k][0] - q[0][0], q[k][1] - q[0][1], q[k][2] - q[0][2]);
            expect(Math.abs(d1 - d0), `${prim.id} under ${j.id} ${deg}`).toBeLessThan(1e-9);
          }
          if (prim.id === b.anchor) {
            const moved = Math.max(...q.map((p, k) => Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1], p[2] - pts[k][2])));
            expect(moved, `${b.anchor} moved under ${j.id} ${deg}`).toBeLessThan(1e-9);
          }
        }
      }
  });

  it("names a moved joint in the position details", () => {
    for (const j of b.joints ?? []) {
      const img = computeImage(b, base(b.defaults.presetId, { [j.id]: j.max }));
      expect(img.position.details.join(" ")).toContain(j.positive);
    }
  });
});
