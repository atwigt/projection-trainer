/**
 * The hand's joints move the right way, and its oblique and lateral turn the
 * way Martensen 6e ch. 4 describes. Final frame of hand.ts: +y distal, +z
 * palmar, +x the thumb side.
 */
import { describe, expect, it } from "vitest";
import { hand } from "../src/data/bodyParts/hand";
import type { PositioningState } from "../src/data/types";
import { poseBody } from "../src/geometry/articulate";
import { computeImage } from "../src/geometry/image";
import { toWorld } from "../src/geometry/projection";

const lm = (id: string) => hand.landmarks.find((l) => l.id === id)!.position;
const posed = (joints: Record<string, number>, id: string) => poseBody(hand, joints).point(id, lm(id));
/**
 * A point on the distal radius. The carpus is the anchor, so the wrist's
 * joints move the forearm and not the hand: seen from the hand, flexion
 * swings the forearm toward the palm (the angle between them closes on the
 * palmar side), and radial deviation swings it toward the thumb side.
 */
const RADIUS_PT: [number, number, number] = [1.3, -9.0, 0.2];
const forearm = (joints: Record<string, number>) => poseBody(hand, joints).point("radius", RADIUS_PT);
const state = (presetId: string): PositioningState => ({
  presetId, yawOffset: 0, lordotic: 0, tilt: 0, crAngle: 0, sidCm: 101.6, gapCm: 0.5, beam: "divergent",
});
/** Height above the IR of a landmark, in the preset's position. */
const heightAt = (presetId: string, id: string) => {
  const img = computeImage(hand, state(presetId));
  return toWorld(img.setup, lm(id))[2];
};

describe("hand joints", () => {
  it("wrist flexion closes the angle between hand and forearm on the palmar side", () => {
    expect(forearm({ wrist: 40 })[2]).toBeGreaterThan(RADIUS_PT[2] + 1);
  });

  it("radial deviation closes the angle on the thumb side", () => {
    expect(forearm({ deviation: 15 })[0]).toBeGreaterThan(RADIUS_PT[0] + 0.3);
  });

  it("MCP and IP flexion curl the fingers toward the palm", () => {
    expect(posed({ mcp: 60 }, "d3Tip")[2]).toBeGreaterThan(lm("d3Tip")[2] + 5);
    expect(posed({ ip: 60 }, "d3Tip")[2]).toBeGreaterThan(lm("d3Tip")[2] + 2);
    // The PIP bends, the MCP stays put.
    const mcp = posed({ ip: 60 }, "d3MCP");
    for (let i = 0; i < 3; i++) expect(Math.abs(mcp[i] - lm("d3MCP")[i])).toBeLessThan(1e-9);
  });

  it("thumb flexion carries the thumb tip across the palm, toward the little finger", () => {
    expect(posed({ thumb: 45 }, "d1Tip")[0]).toBeLessThan(lm("d1Tip")[0] - 2);
  });

  it("keeps the carpus still while the wrist bends, so the forearm moves instead", () => {
    const pose = poseBody(hand, { wrist: 40, deviation: -20 });
    const c = pose.point("carpusCentre", lm("carpusCentre"));
    for (let i = 0; i < 3; i++) expect(Math.abs(c[i] - lm("carpusCentre")[i])).toBeLessThan(1e-9);
    expect(pose.point("radius", RADIUS_PT)).not.toEqual(RADIUS_PT);
  });
});

describe("hand presets, Martensen 6e ch. 4", () => {
  it("PA oblique is a lateral rotation: the fifth finger stays near the IR, the thumb side comes up", () => {
    expect(heightAt("PA_OBL", "d5MCP")).toBeLessThan(heightAt("PA_OBL", "d2MCP"));
    expect(heightAt("PA_OBL", "d2MCP")).toBeLessThan(heightAt("PA_OBL", "d1MCP"));
  });

  it("the lateral is lateromedial: little finger side against the IR", () => {
    expect(heightAt("LAT", "d5MCP")).toBeLessThan(heightAt("LAT", "d2MCP"));
    expect(computeImage(hand, state("LAT")).position.name).toBe("Lateral (lateromedial)");
  });
});
