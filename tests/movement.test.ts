/**
 * Landmark movement vectors (A1): the figure, its wording, and which
 * landmarks get an arrow.
 *
 * The harness is the one tests/drawnImage.test.ts explains — the store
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
const { MIN_VISIBLE_MOVEMENT_CM, MOVEMENT_HEADING, landmarkMovements, movementFigure } =
  await import("../src/geometry/movement");
const { UNIT_CHOICES, expandLengths, hasLengthToken } = await import("../src/geometry/units");
const { useStore } = await import("../src/state/store");

const chest = bodyParts.chest;
const BASE: AppState = useStore.getState();
const pos = (patch: Partial<PositioningState>): PositioningState => ({ ...BASE.pos, ...patch });

const text = (markup: string) =>
  markup.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const render = () => renderToStaticMarkup(createElement(Radiograph2D));
/**
 * The movement panel's rows, by landmark. A landmark's FULL label appears
 * nowhere else on the radiograph — the dots carry `short` — so its presence
 * identifies a row exactly, without matching on panel coordinates.
 */
const rows = (markup: string): string[] => {
  const t = text(markup);
  return chest.body.landmarks.filter((lm) => t.includes(`${lm.label}:`)).map((lm) => lm.id);
};
/** Every movement row's figure, whatever unit it is written in. */
const figuresAnyUnit = (markup: string): string[] => {
  const t = text(markup);
  return chest.body.landmarks
    .map((lm) => t.match(new RegExp(`${lm.label.replace(/[()]/g, "\\$&")}: ([^A-Z]*?\\b(?:cm|in))`)))
    .flatMap((m) => (m ? [m[1]] : []));
};
/** Every movement figure the image prints. */
const figures = (markup: string): string[] => {
  const t = text(markup);
  return chest.body.landmarks
    .map((lm) => t.match(new RegExp(`${lm.label.replace(/[()]/g, "\\$&")}: (\\d+\\.\\d+ cm)`)))
    .flatMap((m) => (m ? [m[1]] : []));
};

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

describe("movementFigure", () => {
  // It returns a LENGTH TOKEN, which the view expands in the reader's chosen
  // units. Every assertion here is therefore on the expansion: the token is
  // the transport, and what a student reads is what is being pinned.
  const cm = (imageCm: number) => expandLengths(movementFigure({ id: "x", imageCm }), "cm");

  it("is a figure and nothing else, in every form it can produce", () => {
    for (const imageCm of [0, 0.04, 0.25, 1.449, 9.96, 37.5, 1234.5]) {
      expect(movementFigure({ id: "x", imageCm }), "a token, not a written length").toSatisfy(
        hasLengthToken,
      );
      expect(cm(imageCm)).toMatch(/^\d+\.\d+ cm$/);
    }
  });

  it("is written in whatever units the reader asked for", () => {
    // The defect this merge introduced and the reason the token exists: the
    // figures panel was the one length on the image still printing cm while
    // every other readout beside it honoured the setting.
    expect(expandLengths(movementFigure({ id: "x", imageCm: 2.54 }), "cm")).toBe("2.5 cm");
    expect(expandLengths(movementFigure({ id: "x", imageCm: 2.54 }), "in")).toBe("1.0 in");
    expect(expandLengths(movementFigure({ id: "x", imageCm: 2.54 }), "both")).toBe("2.5 cm · 1.0 in");
  });

  it("rounds once, not twice, on the way to inches", () => {
    // 1.27 cm is exactly 0.5 in. Rounding to one decimal in cm FIRST gives
    // 1.3 cm, which is 0.512 in and still prints "0.5" — so the cheap version
    // passes here. 0.0635 cm is the case that separates them: one round gives
    // "0.0 in", a cm round first gives 0.1 cm and then "0.0 in" as well, so
    // the value that actually discriminates is checked against a single
    // toFixed on the true inch value rather than against a literal.
    for (const imageCm of [0.0635, 1.27, 3.17, 9.96, 1234.5])
      expect(expandLengths(movementFigure({ id: "x", imageCm }), "in"), `${imageCm} cm`).toBe(
        `${(imageCm / 2.54).toFixed(1)} in`,
      );
  });

  it("rounds to one decimal, as the other readouts do", () => {
    expect(cm(1.449)).toBe("1.4 cm");
    expect(cm(1.451)).toBe("1.5 cm");
    // Written as 1.451 and not 1.45 on purpose, and this is the record of
    // why: the nearest double to 1.45 is 1.44999999999999995559, so
    // `toFixed(1)` gives "1.4" and a test asserting "1.5" for it would be
    // asserting arithmetic that does not happen. Pinned rather than hidden,
    // because the same is true of every one-decimal readout in this app.
    expect(cm(1.45)).toBe("1.4 cm");
  });

  it("says nothing on its own about what the figure measures", () => {
    // Deliberate, and the reason MOVEMENT_HEADING exists: the qualifier is
    // printed once over the rows rather than fifteen characters at a time on
    // every arrow, which was measured in a browser to be unreadable. The
    // test that the two always appear together is in the render block below.
    expect(cm(1.2)).not.toContain("image");
    expect(MOVEMENT_HEADING).toContain("on the image");
    expect(MOVEMENT_HEADING).toContain("not through the room");
  });
});

describe("the arrows as drawn", () => {
  const withTrail = (patch: Partial<PositioningState>, extra: Partial<AppState> = {}) => {
    h.state = { ...BASE, pos: pos(patch), reference: pos({}), ...extra };
  };

  it("draws none at all when trail mode is off", () => {
    h.state = { ...BASE, pos: pos({ yawOffset: 30 }), reference: null };
    expect(rows(render())).toEqual([]);
    expect(text(render())).not.toContain(MOVEMENT_HEADING);
  });

  it("draws one per ray landmark in explore mode, not one per landmark", () => {
    // The design call: arrows go on the focused landmarks only. In explore
    // mode there is no focus list, so it is the part's rayLandmarks — the same
    // handful whose rays are drawn in 3D. One per landmark is ten overlapping
    // arrows on this chest, which is the state this guard exists to prevent.
    withTrail({ yawOffset: 30 });
    expect(chest.body.rayLandmarks.length).toBe(3);
    expect(rows(render()).sort()).toEqual([...chest.body.rayLandmarks].sort());
    expect(rows(render()).length).toBeLessThan(
      chest.body.landmarks.filter((l) => !l.hidden).length,
    );
  });

  it("follows a scenario's focus list when one is open", () => {
    withTrail({ yawOffset: 30 }, { focus: ["heartApex"] });
    expect(rows(render())).toEqual(["heartApex"]);
    withTrail({ yawOffset: 30 }, { focus: ["rSC", "lSC", "jn", "xiphoid"] });
    expect(rows(render()).sort()).toEqual(["jn", "lSC", "rSC", "xiphoid"]);
  });

  it("prints the figure the geometry says, for the landmarks it draws", () => {
    withTrail({ yawOffset: 30 });
    const ref = computeImage(chest.body, pos({}));
    const now = computeImage(chest.body, pos({ yawOffset: 30 }));
    const moves = landmarkMovements(chest.body.rayLandmarks, now, ref);
    expect(moves.length, "premise: all three move far enough to draw").toBe(3);
    const markup = render();
    for (const m of moves) {
      const lm = chest.body.landmarks.find((l) => l.id === m.id)!;
      expect(text(markup)).toContain(`${lm.label}: ${expandLengths(movementFigure(m), "cm")}`);
    }
  });

  it("never prints a figure without the heading that says what it measures", () => {
    // The rule the module header states, checked rather than remembered. A
    // figure on its own reads as the distance the body part travelled, which
    // on this chest is up to five times the number shown.
    for (const patch of [{ yawOffset: 3 }, { yawOffset: 30 }, { lordotic: 25, tilt: -12 }])
      for (const focus of [null, ["heartApex"], ["rSC", "lSC"]]) {
        withTrail(patch, { focus });
        const markup = render();
        if (figures(markup).length > 0)
          expect(text(markup), `${JSON.stringify(patch)} ${focus}`).toContain(MOVEMENT_HEADING);
      }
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
    expect(rows(render())).toEqual([]);
    expect(text(render())).not.toContain(MOVEMENT_HEADING);
    // And the ghost rings are still there, so the trail has not been turned
    // off — only the arrows that would have had no length.
    expect(render()).toContain("stroke-dasharray");
  });

  it("prints its figures in the units the reader chose", () => {
    // THE MERGE DEFECT. The figures panel arrived on `main` after this branch
    // was cut, so it was the one length on the image still written in cm
    // while the measurement overlay and the scale bar beside it honoured the
    // setting. A student reading inches was shown centimetres, unlabelled as
    // such, in a teaching app.
    const ref = computeImage(chest.body, pos({}));
    const now = computeImage(chest.body, pos({ yawOffset: 30 }));
    const moves = landmarkMovements(chest.body.rayLandmarks, now, ref);
    expect(moves.length, "premise: three landmarks move far enough to print").toBe(3);

    for (const u of UNIT_CHOICES.map((c) => c.id)) {
      withTrail({ yawOffset: 30 }, { units: u });
      const t = text(render());
      for (const m of moves) {
        const lm = chest.body.landmarks.find((l) => l.id === m.id)!;
        // The expected string is built from the geometry and the formatter,
        // not read back out of the render.
        expect(t, `${lm.id} in ${u}`).toContain(
          `${lm.label}: ${expandLengths(movementFigure(m), u)}`,
        );
      }
      expect(t, `heading in ${u}`).toContain(MOVEMENT_HEADING);
    }
  });

  it("is unchanged in centimetres, which is what the class is reading", () => {
    // The merge contract: a student who never opens the units control sees
    // exactly what they saw. Compared against the OLD implementation written
    // out here — `imageCm.toFixed(1)` plus " cm" — rather than against this
    // branch's own output.
    const ref = computeImage(chest.body, pos({}));
    const now = computeImage(chest.body, pos({ yawOffset: 30 }));
    withTrail({ yawOffset: 30 }, { units: "cm" });
    const t = text(render());
    for (const m of landmarkMovements(chest.body.rayLandmarks, now, ref)) {
      const lm = chest.body.landmarks.find((l) => l.id === m.id)!;
      expect(t, lm.id).toContain(`${lm.label}: ${m.imageCm.toFixed(1)} cm`);
    }
  });

  it("leaves no length anywhere on the image in the unit that was not asked for", () => {
    // The class check rather than the instance. The figures panel was the
    // member that was wrong; this fails on the NEXT on-image readout that
    // forgets the setting, which is the failure mode that produced this one.
    for (const [u, forbidden, why] of [
      ["in", /\d\s*cm\b/, "centimetres on an inches image"],
      ["cm", /\d\s*in\b/, "inches on a centimetres image"],
    ] as const) {
      withTrail({ yawOffset: 30 }, { units: u });
      const t = text(render());
      expect(figuresAnyUnit(render()).length, `premise: ${u} render prints figures at all`)
        .toBeGreaterThan(0);
      expect(t.match(forbidden), `${why}: ${t}`).toBeNull();
    }
    // And `both` really does print both, so the two rules above are not
    // passing because the image stopped printing lengths.
    withTrail({ yawOffset: 30 }, { units: "both" });
    const t = text(render());
    expect(t).toMatch(/\d\s*cm\b/);
    expect(t).toMatch(/\d\s*in\b/);
  });

  it("says in the caption what the arrows are, without restating the figure's claim", () => {
    // The caption names the arrows; the panel heading qualifies the figures.
    // Two different facts on two surfaces, rather than the same sentence
    // twice. Both appear with the arrows and both go when the arrows do.
    withTrail({ yawOffset: 30 });
    expect(text(render())).toContain("Arrows run from where each landmark sat");
    expect(text(render())).toContain(MOVEMENT_HEADING);
    h.state = { ...BASE, pos: pos({ yawOffset: 30 }), reference: null };
    expect(text(render())).not.toContain("Arrows run from");
    expect(text(render())).not.toContain(MOVEMENT_HEADING);
  });
});
