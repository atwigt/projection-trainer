/**
 * Leg rotation on the AP pelvis, against Martensen 6e ch. 7: with the legs
 * internally rotated 15 to 20 degrees the lesser trochanters hide behind the
 * femoral shafts; externally rotated, they come into profile medially. One
 * angle means the same movement on both legs.
 *
 * Yaw 0, so body x is across the image. Measured on posed points.
 */
import { describe, expect, it } from "vitest";
import { pelvis } from "../src/data/bodyParts/pelvis";
import { poseBody } from "../src/geometry/articulate";
import { primitiveSamples } from "../src/geometry/shapes";
import type { Vec3 } from "../src/geometry/vec";

const samples = (hips: number, id: string): Vec3[] => {
  const pose = poseBody(pelvis, { hips });
  const prim = pelvis.primitives.find((p) => p.id === id)!;
  return primitiveSamples(prim).map((p) => pose.point(id, p));
};

/** How far the lesser trochanter sticks out medially past its femoral shaft, cm. Negative is hidden. */
function lesserTrochanterProfile(hips: number, side: "L" | "R"): number {
  const inward = side === "L" ? 1 : -1; // medial is -x on the left, +x on the right
  const lt = samples(hips, `lesserTroch${side}`).map((p) => p[0] * inward);
  const shaft = samples(hips, `femur${side}`)
    .filter((p) => p[1] <= -9 && p[1] >= -15)
    .map((p) => p[0] * inward);
  return Math.min(...shaft) - Math.min(...lt);
}

describe("pelvis: leg rotation", () => {
  it("hides both lesser trochanters on the AP, legs turned in 15 degrees", () => {
    const ap = pelvis.presets.find((p) => p.id === "AP")!;
    expect(ap.joints?.hips).toBe(15);
    expect(lesserTrochanterProfile(15, "L")).toBeLessThan(0);
    expect(lesserTrochanterProfile(15, "R")).toBeLessThan(0);
  });

  it("shows both in profile medially with the legs turned out", () => {
    expect(lesserTrochanterProfile(-30, "L")).toBeGreaterThan(0.4);
    expect(lesserTrochanterProfile(-30, "R")).toBeGreaterThan(0.4);
  });

  it("turns both legs the same way anatomically: the greater trochanters both come forward on internal rotation", () => {
    // The front of the greater trochanter itself: the femur's samples lateral
    // to the neck and above the shaft. Measuring the front of the whole femur
    // stopped meaning this once the head was drawn as a ball, because the leg
    // turns about the head's centre and a ball turned about its centre does
    // not move, so the head's front edge stays the femur's front edge.
    const gt = (hips: number, id: string) =>
      samples(hips, id).filter((p) => Math.abs(p[0]) >= 14 && p[1] >= -7).map((p) => p[2]);
    const front = (id: string) => Math.max(...gt(15, id)) - Math.max(...gt(0, id));
    expect(front("femurL")).toBeGreaterThan(0);
    expect(front("femurR")).toBeGreaterThan(0);
  });
});
