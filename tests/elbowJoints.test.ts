/**
 * The elbow's two joints move the right way: flexion swings the forearm
 * anteriorly, and pronation carries the distal radius anteriorly over the
 * ulna. Frame: +x medial (right elbow), +y superior, +z anterior.
 */
import { describe, expect, it } from "vitest";
import { elbow } from "../src/data/bodyParts/elbow";
import type { PositioningState } from "../src/data/types";
import { poseBody } from "../src/geometry/articulate";
import { computeImage } from "../src/geometry/image";
import { radialHeadOverUlna } from "../src/geometry/radialHeadOverlap";
import type { Vec3 } from "../src/geometry/vec";

const DISTAL_RADIUS: Vec3 = [-2.2, -14.0, 0.2];
const DISTAL_ULNA: Vec3 = [1.0, -13.5, -0.4];

describe("elbow joints", () => {
  it("flexion carries the forearm anteriorly and up", () => {
    const tip = poseBody(elbow, { flexion: 90 }).point("ulna", DISTAL_ULNA);
    expect(tip[2]).toBeGreaterThan(10);
    expect(Math.abs(tip[1])).toBeLessThan(2);
  });

  it("flexion leaves the humerus where it is", () => {
    const p: Vec3 = [0.2, 8, -0.3];
    expect(poseBody(elbow, { flexion: 120 }).point("humerus", p)).toEqual(p);
  });

  it("pronation carries the distal radius anteriorly, then across to the medial side", () => {
    const at = (deg: number) => poseBody(elbow, { pronation: deg }).point("radius", DISTAL_RADIUS);
    expect(at(30)[2]).toBeGreaterThan(DISTAL_RADIUS[2]);
    expect(at(90)[2]).toBeGreaterThan(DISTAL_RADIUS[2] + 2);
    expect(at(90)[0]).toBeGreaterThan(DISTAL_RADIUS[0] + 2);
  });

  it("pronation barely moves the radial head, which turns in place", () => {
    const head: Vec3 = [-2.1, -1.7, 0.2];
    const moved = poseBody(elbow, { pronation: 90 }).point("radius", head);
    expect(Math.hypot(moved[0] - head[0], moved[1] - head[1], moved[2] - head[2])).toBeLessThan(1e-6);
  });

  it("names the lateral as lateromedial, flexed 90 degrees", () => {
    const s: PositioningState = {
      presetId: "LAT", yawOffset: 0, lordotic: 0, tilt: 0, crAngle: 0,
      sidCm: 100, gapCm: 1.5, beam: "divergent", joints: { flexion: 90 },
    };
    const img = computeImage(elbow, s);
    expect(img.position.isLateral).toBe(true);
    expect(img.position.details.join(" ")).toContain("90° flexion");
  });

  it("keeps about 3/4 of the radial head over the ulna on the pronated medial oblique", () => {
    const s: PositioningState = {
      presetId: "OBL_INT", yawOffset: 0, lordotic: 0, tilt: 0, crAngle: 0,
      sidCm: 101.6, gapCm: 1.5, beam: "divergent", joints: { pronation: 90 },
    };
    const f = radialHeadOverUlna(computeImage(elbow, s))!.fraction;
    expect(f).toBeGreaterThan(0.68);
    expect(f).toBeLessThan(0.85);
  });
});
