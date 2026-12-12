import { describe, expect, it } from "vitest";
import { pelvis } from "../src/data/bodyParts/pelvis";
import { bodyParts } from "../src/data/bodyParts";
import { pelvisScenarios } from "../src/data/scenarios/pelvis";
import { runScenario } from "../src/learning/runScenario";

const byId = (id: string) => {
  const s = pelvisScenarios.find((x) => x.id === id);
  if (!s) throw new Error(id);
  return s;
};
const fact = (run: ReturnType<typeof runScenario>, prefix: string) => {
  const f = run.evaluation.facts.find((x) => x.label.startsWith(prefix));
  if (!f) throw new Error(prefix);
  return f;
};

describe("pelvis scenarios are registered", () => {
  it("shows them in the Learn panel for the pelvis", () => {
    expect(bodyParts.pelvis.scenarios.map((s) => s.id)).toEqual(["ap-pelvis-rpo", "ap-pelvis-lpo"]);
  });

  it("only focuses landmarks the pelvis has", () => {
    const ids = new Set(pelvis.landmarks.map((l) => l.id));
    for (const s of pelvisScenarios) for (const id of s.focus) expect(ids.has(id), `${s.id}: ${id}`).toBe(true);
  });
});

/**
 * Martensen, Radiographic Image Analysis 6e, ch. 7 (AP pelvis): with the
 * patient's left side rotated away from the IR (RPO), "the sacrum and coccyx
 * would not be aligned with the pubis symphysis but would be rotated toward
 * the left hip; the right ilium is wider than the left". These tests pin the
 * model to that reading, so a change to the geometry that broke it would show.
 */
describe("AP pelvis, ≈ 10° RPO: sacrum and coccyx vs the symphysis", () => {
  const run = runScenario(pelvis, byId("ap-pelvis-rpo"));

  it("starts lined up and ends as ≈ 10° RPO", () => {
    expect(fact(run, "Sacral midline").before).toBeCloseTo(0, 6);
    expect(run.after.position.name).toBe("≈ 10° RPO");
  });

  it("swings the sacrum and coccyx toward the patient's left (elevated) hip", () => {
    const sacrum = fact(run, "Sacral midline");
    const coccyx = fact(run, "Coccyx →");
    expect(sacrum.signed).toBe(true);
    expect(sacrum.after).toBeGreaterThan(0.5);
    expect(coccyx.after).toBeGreaterThan(0.5);
    expect(run.evaluation.correct).toBe("left");
  });

  it("puts the posterior structures closer to the IR than the symphysis", () => {
    expect(run.after.landmarks.coccyx.oidCm).toBeLessThan(run.after.landmarks.symphysis.oidCm);
  });

  it("also makes the right iliac wing the wider one, as the book says", () => {
    const L = run.after.landmarks;
    const r = Math.abs(L.rWingLat.display[0] - L.rSIJoint.display[0]);
    const l = Math.abs(L.lWingLat.display[0] - L.lSIJoint.display[0]);
    expect(r).toBeGreaterThan(l);
  });

  it("says which hip in the explanation", () => {
    const text = run.evaluation.explanation.join(" ");
    expect(text).toContain("toward the patient's left hip");
  });
});

describe("AP pelvis, ≈ 10° LPO: iliac wing width", () => {
  const run = runScenario(pelvis, byId("ap-pelvis-lpo"));

  it("starts with equal wings and ends as ≈ 10° LPO", () => {
    expect(fact(run, "R iliac wing").before).toBeCloseTo(fact(run, "L iliac wing").before, 6);
    expect(run.after.position.name).toBe("≈ 10° LPO");
  });

  it("widens the left wing (down, toward the IR) and narrows the right", () => {
    const r = fact(run, "R iliac wing");
    const l = fact(run, "L iliac wing");
    expect(l.after).toBeGreaterThan(l.before);
    expect(r.after).toBeLessThan(r.before);
    expect(run.after.landmarks.lWingLat.oidCm).toBeLessThan(run.after.landmarks.rWingLat.oidCm);
    expect(run.evaluation.correct).toBe("left");
  });

  it("mirrors the RPO case: the coccyx swings toward the patient's right", () => {
    const L = run.after.landmarks;
    const leftDir = Math.sign(L.lFemHead.display[0] - L.rFemHead.display[0]);
    expect((L.coccyx.display[0] - L.symphysis.display[0]) * leftDir).toBeLessThan(-0.5);
  });
});
