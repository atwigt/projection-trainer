/**
 * The foot against Martensen, Radiographic Image Analysis 6e, chapter 6.
 *
 * Every reading is measured on the drawn image (src/geometry/footCriteria.ts),
 * so these pin what a student SEES at each view, and what changes when the
 * foot is rotated off it. The bands are wide on purpose: the book gives
 * fractions and quarter-inches for real feet, and a teaching model that hits
 * them roughly and moves the right way under rotation is what is claimed.
 */
import { describe, expect, it } from "vitest";
import { foot } from "../src/data/bodyParts/foot";
import type { PositioningState } from "../src/data/types";
import { clearance, jointSpace, metatarsalBaseBand, overlapShare } from "../src/geometry/footCriteria";
import { computeImage } from "../src/geometry/image";

const at = (o: Partial<PositioningState>): PositioningState => {
  const preset = foot.presets.find((p) => p.id === (o.presetId ?? "AP"))!;
  return {
    presetId: preset.id,
    yawOffset: 0,
    lordotic: 0,
    tilt: 0,
    crAngle: preset.crAngle ?? 0,
    sidCm: 40 * 2.54,
    gapCm: 0,
    beam: "divergent",
    joints: { ...(preset.joints ?? {}) },
    ...o,
  };
};
const img = (o: Partial<PositioningState> = {}) => computeImage(foot, at(o));
const interMT = (o: Partial<PositioningState>, a: string, b: string) => {
  const i = img(o);
  return jointSpace(i, a, b, metatarsalBaseBand(i))!;
};

describe("AP foot (CR 10 degrees toward the heel)", () => {
  const ap = img();

  it("is centred on the 3rd metatarsal base, big toe on the viewer's left", () => {
    expect(Math.hypot(...ap.landmarks.mt3Base.display)).toBeLessThan(0.05);
    expect(ap.landmarks.mt5Tub.display[0]).toBeGreaterThan(ap.landmarks.mt3Base.display[0]);
    expect(ap.flipped).toBe(false);
    expect(ap.position.details).toContain("CR 10° toward heel");
  });

  it("shows the medial-intermediate cuneiform joint open", () => {
    expect(jointSpace(ap, "medCuneiform", "intCuneiform")!).toBeGreaterThan(0.05);
  });

  it("superimposes about a third of the talus on the calcaneus, with the calcaneus clear laterally", () => {
    const share = overlapShare(ap, "talus", "calcaneus");
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.45);
    // Martensen: about 0.75 inch (2 cm) of calcaneus without the talus over it.
    expect(clearance(ap, "calcaneus", "talus", 1)).toBeGreaterThan(1.5);
    expect(clearance(ap, "calcaneus", "talus", 1)).toBeLessThan(3);
  });

  it("slightly superimposes the 2nd to 5th metatarsal bases", () => {
    for (const [a, b] of [["mt2", "mt3"], ["mt3", "mt4"], ["mt4", "mt5"]]) {
      const s = interMT({}, a, b);
      expect(s, `${a}-${b}`).toBeLessThan(0);
      expect(s, `${a}-${b}`).toBeGreaterThan(-1);
    }
  });
});

describe("rotation off the AP reads the way the book says", () => {
  const lateral = { yawOffset: 15 };
  const medial = { yawOffset: -15 };

  it("closes the medial-intermediate cuneiform joint either way", () => {
    expect(jointSpace(img(lateral), "medCuneiform", "intCuneiform")!).toBeLessThan(0);
    expect(jointSpace(img(medial), "medCuneiform", "intCuneiform")!).toBeLessThan(0);
  });

  it("moves the talus over the calcaneus on lateral rotation and off it on medial", () => {
    const ap = overlapShare(img(), "talus", "calcaneus");
    expect(overlapShare(img(lateral), "talus", "calcaneus")).toBeGreaterThan(ap + 0.05);
    expect(overlapShare(img(medial), "talus", "calcaneus")).toBeLessThan(ap - 0.05);
  });

  it("increases metatarsal base superimposition on lateral rotation and decreases it on medial", () => {
    for (const [a, b] of [["mt3", "mt4"], ["mt4", "mt5"]]) {
      const ap = interMT({}, a, b);
      expect(interMT(lateral, a, b), `${a}-${b} lateral`).toBeLessThan(ap);
      expect(interMT(medial, a, b), `${a}-${b} medial`).toBeGreaterThan(ap);
    }
  });
});

describe("AP medial oblique, 45 degrees (average arch)", () => {
  const obl = img({ presetId: "AP_OBL" });

  it("is named for what it is", () => {
    expect(obl.position.name).toBe("≈ 45° medial oblique");
  });

  it("opens the lateral cuneiform-cuboid and navicular-cuboid joints", () => {
    expect(jointSpace(obl, "latCuneiform", "cuboid")!).toBeGreaterThan(0.05);
    expect(jointSpace(obl, "navicular", "cuboid")!).toBeGreaterThan(0.05);
  });

  it("opens the 3rd-4th and 4th-5th intermetatarsal joints at the bases", () => {
    expect(interMT({ presetId: "AP_OBL" }, "mt3", "mt4")).toBeGreaterThan(0.03);
    expect(interMT({ presetId: "AP_OBL" }, "mt4", "mt5")).toBeGreaterThan(0.03);
  });

  it("has those joints closed on the AP, so it is the obliquity that opens them", () => {
    const ap = img();
    expect(jointSpace(ap, "latCuneiform", "cuboid")!).toBeLessThan(0);
    expect(jointSpace(ap, "navicular", "cuboid")!).toBeLessThan(0);
  });

  it("closes the lateral cuneiform-cuboid joint again when overrotated to 60 degrees", () => {
    expect(jointSpace(img({ presetId: "AP_OBL", yawOffset: -15 }), "latCuneiform", "cuboid")!).toBeLessThan(0);
  });
});

describe("lateral foot (mediolateral)", () => {
  const lat = img({ presetId: "LAT" });
  const minY = (id: string) => Math.min(...lat.shapes.find((s) => s.id === id)!.points.map((p) => p[1]));

  it("is a lateral, edged dorsal and plantar", () => {
    expect(lat.position.isLateral).toBe(true);
    expect(lat.position.name).toBe("Mediolateral");
    expect([lat.markers.left, lat.markers.right].sort()).toEqual(["D", "Pl"]);
    expect(lat.markers.lateralSide).toBeUndefined();
  });

  it("shows about half (1.25 cm) of the cuboid posterior to the navicular", () => {
    const behind = minY("navicular") - minY("cuboid");
    expect(behind).toBeGreaterThan(0.9);
    expect(behind).toBeLessThan(1.6);
  });

  it("projects the distal fibula a little distal to the distal medial tibia", () => {
    // Distal along the leg is toward the sole, which is the "Pl" edge.
    const towardSole = lat.markers.left === "Pl" ? -1 : 1;
    const d = (lat.landmarks.latMalleolus.display[0] - lat.landmarks.medMalleolus.display[0]) * towardSole;
    // Martensen: about 0.25 inch (0.6 cm).
    expect(d).toBeGreaterThan(0.3);
    expect(d).toBeLessThan(1.2);
  });
});

describe("the joints move the foot the way their names say", () => {
  it("dorsiflexion tips the leg toward the toes; the foot stays on the IR", () => {
    const rest = img();
    const dorsi = img({ joints: { ankle: 20 } });
    // The anchored 3rd metatarsal does not move...
    expect(dorsi.landmarks.mt3Base.world).toEqual(rest.landmarks.mt3Base.world);
    // ...and the top of the leg leans toward the toes (+y in the foot's frame).
    const top = (i: typeof rest) => i.pose.point("tibia", [-0.8, -9.4, 16.6]);
    expect(top(dorsi)[1]).toBeGreaterThan(top(rest)[1] + 3);
  });

  it("inversion lifts the medial border relative to the talus", () => {
    const p = img({ joints: { subtalar: 20 } }).pose;
    // Relative to the talus, so the anchor does not matter.
    const rel = (id: string, q: readonly [number, number, number]) => {
      const T = p.of("talus");
      const w = p.point(id, q);
      // talus^-1 * w: R^T (w - t)
      const d = [w[0] - T.t[0], w[1] - T.t[1], w[2] - T.t[2]];
      return [0, 1, 2].map((i) => T.R[0][i] * d[0] + T.R[1][i] * d[1] + T.R[2][i] * d[2]);
    };
    const medial = rel("mt1", [-3.7, 5.7, -2.1]);
    const lateral = rel("mt5", [3.5, 5.0, -2.4]);
    const restDrop = -2.1 - -2.4;
    expect(medial[2] - lateral[2]).toBeGreaterThan(restDrop + 1);
  });

  it("toe flexion bends the toes toward the sole", () => {
    const rest = img().pose.point("t2Dist", [-2.0, 11.0, -2.6]);
    const flexed = img({ joints: { toes: 30 } }).pose.point("t2Dist", [-2.0, 11.0, -2.6]);
    expect(flexed[2]).toBeLessThan(rest[2] - 1);
  });

  it("every standard view is clear of the receptor and not extreme, at the ends of each joint's range", () => {
    for (const p of foot.presets)
      for (const j of foot.joints!)
        for (const deg of [j.min, j.max]) {
          const g = img({ presetId: p.id, joints: { [j.id]: deg } }).geometryCheck;
          expect(g.inverted, `${p.id} ${j.id} ${deg}`).toBe(false);
          expect(g.extreme, `${p.id} ${j.id} ${deg}`).toBe(false);
        }
  });
});
