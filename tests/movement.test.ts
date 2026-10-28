/**
 * Landmark movement vectors (A1): the figure, its wording, and which
 * landmarks get an arrow.
 *
 * The harness is the one tests/exaggeration.test.ts explains — the store
 * module is doubled so the render can be driven to a reference state and a
 * focus list, neither of which the repo's default-state render can reach.
 * What it cannot see is layout: whether a label overlaps a rib or runs off the
 * receptor is invisible to `renderToStaticMarkup` and is not claimed here.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PositioningState } from "../src/data/types";
import type { AppState } from "../src/state/store";

const h = vi.hoisted(() => ({ state: null as unknown as AppState }));

vi.mock("../src/state/store", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/state/store")>();
  if (h.state === null) h.state = real.useStore.getState();
  const useStore = (selector?: (s: AppState) => unknown) =>
    selector ? selector(h.state) : h.state;
  (useStore as { getState?: () => AppState }).getState = () => h.state;
  return { ...real, useStore: useStore as unknown as typeof real.useStore };
});

const { bodyParts } = await import("../src/data/bodyParts");
const { Radiograph2D } = await import("../src/components/Radiograph2D/Radiograph2D");
const { computeImage } = await import("../src/geometry/image");
const { MIN_VISIBLE_MOVEMENT_CM, landmarkMovements, movementShort } = await import(
  "../src/geometry/movement"
);
const { useStore } = await import("../src/state/store");

const chest = bodyParts.chest;
const BASE: AppState = useStore.getState();
const pos = (patch: Partial<PositioningState>): PositioningState => ({ ...BASE.pos, ...patch });

const text = (markup: string) =>
  markup.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const render = () => renderToStaticMarkup(createElement(Radiograph2D));
const labels = (markup: string): string[] => text(markup).match(/\d+\.\d+ cm on image/g) ?? [];

describe("landmarkMovements", () => {
  it("measures the displacement on the image, not in the room", () => {
    // Derived from the projected display coordinates independently of the
    // function under test, over every landmark and several errors.
    for (const patch of [{ yawOffset: 3 }, { yawOffset: 30 }, { lordotic: 25, tilt: -12 }]) {
      const ref = computeImage(chest.body, pos({}));
      const now = computeImage(chest.body, pos(patch));
      const ids = chest.body.landmarks.map((l) => l.id);
      const got = landmarkMovements(ids, now, ref);
      expect(got.map((m) => m.id)).toEqual(ids);
      for (const m of got) {
        const a = ref.landmarks[m.id].display;
        const b = now.landmarks[m.id].display;
        expect(m.imageCm, `${m.id} ${JSON.stringify(patch)}`).toBeCloseTo(
          Math.hypot(b[0] - a[0], b[1] - a[1]),
          12,
        );
      }
    }
  });

  it("is not the distance the landmark travelled, and the gap is large", () => {
    // The reason every form of this figure names the image. Rotating a chest
    // 30 degrees swings the cardiac apex most of a hand's breadth through the
    // room and moves it barely a centimetre on the film. A reader given a
    // bare "1.2 cm" pictures the first number.
    const ref = computeImage(chest.body, pos({}));
    const now = computeImage(chest.body, pos({ yawOffset: 30 }));
    const [m] = landmarkMovements(["heartApex"], now, ref);
    const a = ref.landmarks.heartApex.world;
    const b = now.landmarks.heartApex.world;
    const roomCm = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    expect(m.imageCm).toBeLessThan(1.5);
    expect(roomCm).toBeGreaterThan(6);
    expect(roomCm / m.imageCm).toBeGreaterThan(4);
  });

  it("keeps the caller's order and drops ids the images do not both carry", () => {
    const ref = computeImage(chest.body, pos({}));
    const now = computeImage(chest.body, pos({ yawOffset: 9 }));
    const got = landmarkMovements(["lSC", "nosuchlandmark", "rSC"], now, ref);
    expect(got.map((m) => m.id)).toEqual(["lSC", "rSC"]);
  });

  it("reports zero rather than nothing when a landmark has not moved", () => {
    // A landmark that did not move is a finding; the view decides whether an
    // arrow that short is worth drawing, and MIN_VISIBLE_MOVEMENT_CM is that
    // decision. Filtering here would take it away from the view.
    const same = computeImage(chest.body, pos({}));
    const got = landmarkMovements(["rSC"], same, same);
    expect(got).toEqual([{ id: "rSC", imageCm: 0 }]);
  });
});

describe("movementShort", () => {
  it("names the image in every form it can produce", () => {
    for (const imageCm of [0, 0.04, 0.25, 1.449, 9.96, 37.5, 1234.5])
      expect(movementShort({ id: "x", imageCm })).toMatch(/^\d+\.\d+ cm on image$/);
  });

  it("rounds to one decimal, as the other readouts do", () => {
    expect(movementShort({ id: "x", imageCm: 1.449 })).toBe("1.4 cm on image");
    expect(movementShort({ id: "x", imageCm: 1.451 })).toBe("1.5 cm on image");
    // Written as 1.451 and not 1.45 on purpose, and this is the record of
    // why: the nearest double to 1.45 is 1.44999999999999995559, so
    // `toFixed(1)` gives "1.4" and a test asserting "1.5" for it would be
    // asserting arithmetic that does not happen. Pinned rather than hidden,
    // because the same is true of every one-decimal readout in this app.
    expect(movementShort({ id: "x", imageCm: 1.45 })).toBe("1.4 cm on image");
  });
});

describe("the arrows as drawn", () => {
  const withTrail = (patch: Partial<PositioningState>, extra: Partial<AppState> = {}) => {
    h.state = { ...BASE, pos: pos(patch), reference: pos({}), ...extra };
  };

  it("draws none at all when trail mode is off", () => {
    h.state = { ...BASE, pos: pos({ yawOffset: 30 }), reference: null };
    expect(labels(render())).toEqual([]);
  });

  it("draws one per ray landmark in explore mode, not one per landmark", () => {
    // The design call: arrows go on the focused landmarks only. In explore
    // mode there is no focus list, so it is the part's rayLandmarks — the same
    // handful whose rays are drawn in 3D. One per landmark is ten overlapping
    // arrows on this chest, which is the state this guard exists to prevent.
    withTrail({ yawOffset: 30 });
    const shown = labels(render());
    const shownOnChest = chest.body.landmarks.filter((l) => !l.hidden).length;
    expect(chest.body.rayLandmarks.length).toBe(3);
    expect(shown.length).toBe(3);
    expect(shown.length).toBeLessThan(shownOnChest);
  });

  it("follows a scenario's focus list when one is open", () => {
    withTrail({ yawOffset: 30 }, { focus: ["heartApex"] });
    expect(labels(render()).length).toBe(1);
    withTrail({ yawOffset: 30 }, { focus: ["rSC", "lSC", "jn", "xiphoid"] });
    expect(labels(render()).length).toBe(4);
  });

  it("prints the figure the geometry says, for the landmarks it draws", () => {
    withTrail({ yawOffset: 30 });
    const ref = computeImage(chest.body, pos({}));
    const now = computeImage(chest.body, pos({ yawOffset: 30 }));
    const expected = landmarkMovements(chest.body.rayLandmarks, now, ref).map(movementShort);
    expect(expected.length, "premise: all three move far enough to draw").toBe(3);
    for (const e of expected) expect(labels(render())).toContain(e);
  });

  it("draws no arrow and prints no figure for a movement under the threshold", () => {
    // A tenth of a degree. Measured below the threshold rather than assumed,
    // so this is a test of the rule and not of a number that happens to work.
    const tiny = { yawOffset: 0.1 };
    const movements = landmarkMovements(
      chest.body.rayLandmarks,
      computeImage(chest.body, pos(tiny)),
      computeImage(chest.body, pos({})),
    );
    expect(Math.max(...movements.map((m) => m.imageCm))).toBeLessThan(MIN_VISIBLE_MOVEMENT_CM);
    withTrail(tiny);
    expect(labels(render())).toEqual([]);
    // And the ghost rings are still there, so the trail has not been turned
    // off — only the arrows that would have had no length.
    expect(render()).toContain("stroke-dasharray");
  });

  it("says in the caption that the figure is an image displacement", () => {
    withTrail({ yawOffset: 30 });
    expect(text(render())).toContain("moved on the image, not through the room");
    h.state = { ...BASE, pos: pos({ yawOffset: 30 }), reference: null };
    expect(text(render())).not.toContain("moved on the image");
  });
});
