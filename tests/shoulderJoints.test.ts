/**
 * Humeral rotation on the AP shoulder, against Martensen 6e ch. 5: external
 * rotation (epicondyles parallel with the IR) puts the greater tubercle in
 * profile laterally; internal rotation (epicondyles perpendicular) puts the
 * lesser tubercle in profile medially and the greater over the head.
 *
 * Every preset here is yaw 0, so the body's x is across the image: -x is
 * lateral and +x medial for this right shoulder. Measured on posed points.
 */
import { describe, expect, it } from "vitest";
import { shoulder } from "../src/data/bodyParts/shoulder";
import { poseBody } from "../src/geometry/articulate";
import { primitiveSamples } from "../src/geometry/shapes";

const prim = (id: string) => shoulder.primitives.find((p) => p.id === id)!;
const preset = (id: string) => shoulder.presets.find((p) => p.id === id)!;
/** [min, max] x of a primitive, posed for a preset's joints. */
const xRange = (presetId: string, id: string): [number, number] => {
  const pose = poseBody(shoulder, preset(presetId).joints);
  const xs = primitiveSamples(prim(id)).map((p) => pose.point(id, p)[0]);
  return [Math.min(...xs), Math.max(...xs)];
};

describe("shoulder: humeral rotation", () => {
  it("keeps the patient square for the AP, internal and external: the arm turns, not the body", () => {
    for (const id of ["AP", "AP_INT", "AP_EXT"]) expect(preset(id).yaw).toBe(0);
  });

  it("external rotation shows the greater tubercle in profile laterally", () => {
    expect(xRange("AP_EXT", "greaterTuberosity")[0]).toBeLessThan(xRange("AP_EXT", "humerus")[0]);
  });

  it("internal rotation shows the lesser tubercle in profile medially, the greater over the head", () => {
    expect(xRange("AP_INT", "lesserTuberosity")[1]).toBeGreaterThan(xRange("AP_INT", "humerus")[1]);
    const g = xRange("AP_INT", "greaterTuberosity");
    const h = xRange("AP_INT", "humerus");
    expect(g[0]).toBeGreaterThanOrEqual(h[0]);
    expect(g[1]).toBeLessThanOrEqual(h[1]);
  });

  it("hides the lesser tubercle over the humerus on the external rotation", () => {
    const l = xRange("AP_EXT", "lesserTuberosity");
    const h = xRange("AP_EXT", "humerus");
    expect(l[0]).toBeGreaterThan(h[0]);
    expect(l[1]).toBeLessThan(h[1]);
  });

  it("turns the patient toward the right shoulder for the Grashey", () => {
    expect(preset("GRASHEY").yaw).toBeLessThan(-30);
    expect(preset("GRASHEY").yaw).toBeGreaterThan(-50);
  });
});
