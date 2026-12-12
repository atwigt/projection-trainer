import { describe, expect, it } from "vitest";
import { elbow } from "../src/data/bodyParts/elbow";
import { bodyParts } from "../src/data/bodyParts";
import { elbowScenarios } from "../src/data/scenarios/elbow";
import { computeImage } from "../src/geometry/image";
import { eighthsText, radialHeadOverUlna } from "../src/geometry/radialHeadOverlap";
import { runScenario } from "../src/learning/runScenario";
import type { PositioningState } from "../src/data/types";

const byId = (id: string) => {
  const s = elbowScenarios.find((x) => x.id === id);
  if (!s) throw new Error(id);
  return s;
};

const at = (o: Partial<PositioningState>): PositioningState => ({
  presetId: "AP",
  yawOffset: 0,
  lordotic: 0,
  tilt: 0,
  crAngle: 0,
  sidCm: 40 * 2.54,
  gapCm: 1.5,
  beam: "divergent",
  ...o,
});
const overlap = (o: Partial<PositioningState>) => {
  const r = radialHeadOverUlna(computeImage(elbow, at(o)));
  if (!r) throw new Error("no reading");
  return r.fraction;
};

describe("elbow scenarios are registered", () => {
  it("shows them in the Learn panel for the elbow", () => {
    expect(bodyParts.elbow.scenarios.map((s) => s.id)).toEqual([
      "ap-elbow-internal",
      "elbow-medial-oblique",
      "elbow-lateral-oblique",
    ]);
  });

  it("only focuses landmarks the elbow has", () => {
    const ids = new Set(elbow.landmarks.map((l) => l.id));
    for (const s of elbowScenarios) for (const id of s.focus) expect(ids.has(id), `${s.id}: ${id}`).toBe(true);
  });

  it("uses presets the elbow has", () => {
    const ids = new Set(elbow.presets.map((p) => p.id));
    for (const s of elbowScenarios) {
      expect(ids.has(s.start.presetId)).toBe(true);
      expect(ids.has(s.end.presetId)).toBe(true);
    }
  });
});

/**
 * Martensen, Radiographic Image Analysis 6e, ch. 4: on an AP elbow about 1/8
 * (0.25 inch) of the radial head superimposes the ulna, more with internal
 * rotation and less with external; a 45° medial oblique puts about 3/4 of it
 * over the ulna; a 45° lateral oblique leaves it free. These pin the model to
 * that reading, so a change to the bones that broke it would show.
 */
describe("radial head over the ulna, against the book", () => {
  it("is about 1/8 on the AP", () => {
    const f = overlap({});
    expect(f).toBeGreaterThan(1 / 16);
    expect(f).toBeLessThan(3 / 16);
    expect(eighthsText(f)).toBe("about 1/8");
  });

  it("is about 3/4 on a 45° medial oblique", () => {
    const f = overlap({ presetId: "OBL_INT" });
    expect(f).toBeGreaterThan(0.7);
    expect(f).toBeLessThan(0.8);
    expect(eighthsText(f)).toBe("about 3/4");
  });

  it("is clear of the ulna on a 45° lateral oblique", () => {
    expect(overlap({ presetId: "OBL_EXT" })).toBeLessThan(0.02);
  });

  it("grows steadily with internal rotation and shrinks with external", () => {
    let prev = -1;
    for (let yaw = -45; yaw <= 45; yaw += 5) {
      const f = overlap({ yawOffset: yaw });
      expect(f, `yaw ${yaw}`).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = f;
    }
    expect(overlap({ yawOffset: 10 })).toBeGreaterThan(overlap({}));
    expect(overlap({ yawOffset: -10 })).toBeLessThan(overlap({}));
  });

  it("gives no reading on a lateral, where the criterion does not apply", () => {
    expect(radialHeadOverUlna(computeImage(elbow, at({ presetId: "LAT" })))).toBeNull();
  });

  it("gives no reading for a part with no ulna", () => {
    expect(radialHeadOverUlna(computeImage(bodyParts.chest.body, { ...at({}), gapCm: 5 }))).toBeNull();
  });
});

describe("eighthsText", () => {
  it("names the fraction the way a radiographer would", () => {
    expect(eighthsText(0)).toBe("none");
    expect(eighthsText(0.03)).toBe("a sliver");
    expect(eighthsText(0.125)).toBe("about 1/8");
    expect(eighthsText(0.25)).toBe("about 1/4");
    expect(eighthsText(0.5)).toBe("about 1/2");
    expect(eighthsText(0.75)).toBe("about 3/4");
    expect(eighthsText(1)).toBe("all of it");
  });
});

describe("AP elbow turned 15° internally", () => {
  const run = runScenario(elbow, byId("ap-elbow-internal"));

  it("answers 'more than 1/8'", () => {
    expect(run.evaluation.correct).toBe("more");
  });

  it("reports the overlap before and after", () => {
    const f = run.evaluation.facts.find((x) => x.label === "Radial head over the ulna")!;
    expect(f.unit).toBe("%");
    expect(f.after).toBeGreaterThan(f.before);
  });

  it("names both directions in the explanation", () => {
    const text = run.evaluation.explanation.join(" ");
    expect(text).toContain("rotated internally");
    expect(text).toContain("externally");
  });
});

describe("45° medial and lateral obliques", () => {
  it("medial oblique answers 'about 3/4'", () => {
    expect(runScenario(elbow, byId("elbow-medial-oblique")).evaluation.correct).toBe("three-quarters");
  });

  it("lateral oblique answers 'clear of the ulna'", () => {
    expect(runScenario(elbow, byId("elbow-lateral-oblique")).evaluation.correct).toBe("clear");
  });

  it("every choice id the evaluation can pick is offered", () => {
    for (const s of elbowScenarios) {
      const run = runScenario(elbow, s);
      expect(s.choices.map((c) => c.id)).toContain(run.evaluation.correct);
    }
  });
});
