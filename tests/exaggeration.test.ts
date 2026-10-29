/**
 * Decision 133, measured rather than asserted: an exaggerated image must not
 * reach anything that prints a figure.
 *
 * THE HARNESS, AND WHY IT IS NOT THE REPO'S USUAL ONE. tests/render.test.ts
 * records that under `renderToStaticMarkup` the zustand hook returns the
 * store's INITIAL state whatever `setState` has been called with, which is
 * true and is why that file can only render the default PA chest. The reason
 * is one line in zustand 4.5.7: `useStore` passes
 * `api.getServerState || api.getInitialState` as the server snapshot, and
 * `api` is a closure variable, so there is no handle on it from outside —
 * setting `useStore.getServerState` does nothing, which was measured before
 * this file was written rather than reasoned about.
 *
 * So the store MODULE is doubled instead, with `vi.mock`. The components, the
 * hooks they call, `computeImage`, `exaggerateImage` and every formatter are
 * the real ones; the only thing replaced is the delivery of state into them.
 * That bounds what this file can claim: a double that skips a branch cannot
 * testify about that branch, and this one skips no branch of anything under
 * test — it skips zustand's subscription machinery, which nothing here is
 * about. The store's own actions are tested in tests/storeExaggeration.test.ts
 * against the real store, because they cannot be exercised through a double.
 *
 * WHAT IS STILL OUT OF REACH: layout. Whether the marker is legible, whether
 * a label collides with a rib, whether an arrow runs off the receptor —
 * `renderToStaticMarkup` has no text metrics and no DOM, so none of that is
 * visible here and none of it is claimed.
 *
 * THE NEGATIVE CONTROLS ARE NOT OPTIONAL in a file whose main assertion is
 * that things are IDENTICAL: a harness that never turned exaggeration on
 * would pass every identity test below. They are the second describe block.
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
const { Measurements } = await import("../src/components/Controls/Measurements");
const { PositionBadge } = await import("../src/components/PositionBadge");
const { Radiograph2D } = await import("../src/components/Radiograph2D/Radiograph2D");
const { EXAGGERATION_FACTORS, exaggerateImage, neutralState } = await import(
  "../src/geometry/exaggerate"
);
const { geometryWarning } = await import("../src/geometry/geometryWarningText");
const { MOVEMENT_HEADING } = await import("../src/geometry/movement");
const { computeImage } = await import("../src/geometry/image");
const { runScenario } = await import("../src/learning/runScenario");
const { useStore } = await import("../src/state/store");

const chest = bodyParts.chest;
const BASE: AppState = useStore.getState();

/** Markup as a reader sees it: tags dropped, entities decoded, runs collapsed. */
const text = (markup: string) =>
  markup
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&#xA0;| /g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Every figure the markup prints, in order. */
const figures = (markup: string): string[] => text(markup).match(/-?\d+\.\d+\s*(?:cm|×)/g) ?? [];
/** The landmark dots and ghost rings, as drawn. */
const dots = (markup: string): string[] => markup.match(/<circle[^>]*>/g) ?? [];
/** Every drawn outline, as drawn. */
const outlines = (markup: string): string[] => markup.match(/points="[^"]*"/g) ?? [];
/**
 * The movement arrows, counted. It keys on the arrow line's own stroke width,
 * which is the only 0.16 in the file — a shape check, worth exactly that, and
 * it will need updating if that width ever changes.
 */
const arrows = (markup: string): string[] => markup.match(/stroke-width="0\.16"/g) ?? [];
/** The scale bar's label, which is the quantitative claim it makes. */
const SCALE_BAR = "5 cm at IR";
/**
 * The scale bar's three marks, counted. They carry no attributes of their own
 * — the stroke and its width sit on their group — so the group is found first
 * and the lines inside it are counted. A shape check keyed on that group's
 * attributes, worth exactly that and no more; it will need updating if they
 * change. It is here so that deleting the LABEL and keeping the ruler cannot
 * read as a pass.
 */
const scaleMarks = (markup: string): number => {
  const g = markup.match(/<g stroke="#bbb" stroke-width="0\.12">([\s\S]*?)<\/g>/);
  return g ? (g[1].match(/<line /g) ?? []).length : 0;
};
/** Drawn circle centres, in document order, at full precision. */
const centres = (markup: string): [number, number][] =>
  [...markup.matchAll(/<circle cx="([-\d.e+]+)" cy="([-\d.e+]+)"/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);

function withState(pos: Partial<PositioningState>, patch: Partial<AppState> = {}) {
  h.state = { ...BASE, pos: { ...BASE.pos, ...pos }, ...patch };
}

const render = (c: Parameters<typeof createElement>[0]) =>
  renderToStaticMarkup(createElement(c));

/**
 * States chosen to reach different code paths rather than to be many: a
 * square chest, a small error (the case the feature exists for), a large one,
 * a compound lean, a lateral (where the measurement overlay is off anyway), a
 * state whose SC joints have crossed the midline, and one that fires the
 * degenerate-geometry banner — confirmed by measurement to fire, so the
 * warning path is covered rather than hoped for.
 */
const STATES: { name: string; pos: Partial<PositioningState> }[] = [
  { name: "PA square (the default)", pos: {} },
  { name: "PA 3deg rotated (the case the feature is for)", pos: { yawOffset: 3 } },
  { name: "PA 30deg rotated", pos: { yawOffset: 30 } },
  { name: "AP lordotic 25 + tilt -12", pos: { presetId: "AP", lordotic: 25, tilt: -12 } },
  { name: "left lateral, CR 15 cephalic", pos: { presetId: "LLAT", crAngle: 15 } },
  { name: "AP 40deg, SC joints crossed", pos: { presetId: "AP", yawOffset: 40 } },
  {
    name: "extreme magnification (fires the banner)",
    pos: { sidCm: 30 * 2.54, gapCm: 30, crAngle: 40 },
  },
];

/** Every state but the square default has a positioning error to exaggerate. */
const WITH_ERROR = STATES.filter((s) => !s.name.startsWith("PA square"));
const FACTORS = EXAGGERATION_FACTORS.filter((f) => f !== 1);

describe("exaggeration is kept out of every printed figure (decision 133)", () => {
  it("the factors under test include the off case and at least two on cases", () => {
    // The premise. Reduce the factor list to [1] and every identity test
    // below passes while measuring nothing, so it is stated here instead.
    expect(EXAGGERATION_FACTORS).toContain(1);
    expect(FACTORS.length).toBeGreaterThanOrEqual(2);
    expect(WITH_ERROR.length).toBeGreaterThanOrEqual(5);
  });

  it("the measurements card prints the same bytes at every factor", () => {
    for (const s of STATES) {
      withState(s.pos, { exaggeration: 1 });
      const honest = render(Measurements);
      expect(figures(honest).length, `${s.name}: nothing to compare`).toBeGreaterThan(0);
      for (const f of FACTORS) {
        withState(s.pos, { exaggeration: f });
        expect(render(Measurements), `${s.name} at x${f}`).toBe(honest);
      }
    }
  });

  it("the position badge prints the same bytes at every factor", () => {
    for (const s of STATES) {
      withState(s.pos, { exaggeration: 1 });
      const honest = render(PositionBadge);
      for (const f of FACTORS) {
        withState(s.pos, { exaggeration: f });
        expect(render(PositionBadge), `${s.name} at x${f}`).toBe(honest);
      }
    }
  });

  it("the angles the app reports are the angles that were dialled in", () => {
    // The specific thing exaggeration must not do. Scaling the inputs would
    // read as a bigger lean here, which is just rotating further.
    withState({ presetId: "AP", lordotic: 25, tilt: -12 }, { exaggeration: 5 });
    const t = text(render(PositionBadge));
    expect(t).toContain("leaning back 25°");
    expect(t).toContain("tilted 12°");
  });

  it("the degenerate-geometry banner says the same thing at every factor", () => {
    const degenerate = STATES.find((s) => s.name.startsWith("extreme"))!;
    const check = computeImage(chest.body, { ...BASE.pos, ...degenerate.pos }).geometryCheck;
    const warn = geometryWarning(check);
    expect(warn, "the banner premise: this state must warn").not.toBeNull();
    for (const f of [1, ...FACTORS]) {
      withState(degenerate.pos, { exaggeration: f });
      const t = text(render(Radiograph2D));
      expect(t, `banner title at x${f}`).toContain(warn!.title);
      for (const line of warn!.lines) expect(t, `banner line at x${f}`).toContain(line);
    }
  });

  it("the image prints no figure that the honest image did not print", () => {
    for (const s of STATES) {
      // Trail on, so the movement arrows and their figures are in the frame
      // too: the arrow label is the other place an exaggerated length could
      // reach the screen.
      const reference = { ...BASE.pos, ...s.pos, yawOffset: 0, lordotic: 0, tilt: 0 };
      withState(s.pos, { exaggeration: 1, reference });
      const honestFigures = figures(render(Radiograph2D));
      for (const f of FACTORS) {
        withState(s.pos, { exaggeration: f, reference });
        const introduced = figures(render(Radiograph2D)).filter(
          (x) => !honestFigures.includes(x),
        );
        expect(introduced, `${s.name} at x${f} printed a figure of its own`).toEqual([]);
      }
    }
  });

  it("the scenario evaluator returns the same numbers at every factor", () => {
    for (const sc of chest.scenarios) {
      withState({}, { exaggeration: 1 });
      const honest = JSON.stringify(runScenario(chest.body, sc).evaluation);
      expect(honest.length, `${sc.id}: nothing to compare`).toBeGreaterThan(50);
      for (const f of FACTORS) {
        withState({}, { exaggeration: f });
        expect(JSON.stringify(runScenario(chest.body, sc).evaluation), `${sc.id} at x${f}`).toBe(
          honest,
        );
      }
    }
  });
});

describe("the harness can see exaggeration at all (negative controls)", () => {
  it("the drawn landmarks and outlines move when exaggeration is turned on", () => {
    for (const s of WITH_ERROR) {
      withState(s.pos, { exaggeration: 1 });
      const honest = render(Radiograph2D);
      for (const f of FACTORS) {
        withState(s.pos, { exaggeration: f });
        const got = render(Radiograph2D);
        expect(dots(got), `${s.name} dots at x${f}`).not.toEqual(dots(honest));
        expect(outlines(got), `${s.name} outlines at x${f}`).not.toEqual(outlines(honest));
      }
    }
  });

  it("an error-free projection is drawn in the same place at every factor", () => {
    // The other direction, and it is the one that says the scaling is of the
    // error rather than of the image: with nothing to exaggerate, nothing
    // moves however high the factor goes.
    withState({}, { exaggeration: 1 });
    const honest = render(Radiograph2D);
    for (const f of FACTORS) {
      withState({}, { exaggeration: f });
      const got = render(Radiograph2D);
      expect(dots(got), `dots at x${f}`).toEqual(dots(honest));
      expect(text(got), `marker at x${f}`).toContain(`EXAGGERATED ×${f}`);
    }
  });

  it("the image says it is exaggerated, and only when it is", () => {
    withState({ yawOffset: 3 }, { exaggeration: 1 });
    expect(text(render(Radiograph2D))).not.toContain("EXAGGERATED");
    for (const f of FACTORS) {
      withState({ yawOffset: 3 }, { exaggeration: f });
      const t = text(render(Radiograph2D));
      expect(t, `marker at x${f}`).toContain(`EXAGGERATED ×${f}`);
      expect(t, `marker at x${f}`).toContain("Not to scale");
      expect(t, `caption at x${f}`).toContain(`Exaggerated ×${f}`);
    }
  });

  it("the movement arrows lose their figures and keep their arrows", () => {
    // The other half of the same rule as the measurement overlay below, and
    // it was an escape in the mutation run before this test existed: printing
    // the HONEST figure beside a 3x arrow breaks no identity assertion,
    // because the number is true. It is still wrong — it labels a drawing it
    // does not describe. The direction an arrow points is true at any factor,
    // so the arrows stay and only the figures go.
    const reference = { ...BASE.pos, yawOffset: 0 };
    withState({ yawOffset: 30 }, { exaggeration: 1, reference });
    const honest = render(Radiograph2D);
    expect(text(honest), "premise: the figures are showing").toContain(MOVEMENT_HEADING);
    expect(arrows(honest).length, "premise: three arrows").toBe(3);
    for (const f of FACTORS) {
      withState({ yawOffset: 30 }, { exaggeration: f, reference });
      const got = render(Radiograph2D);
      expect(text(got), `heading at x${f}`).not.toContain(MOVEMENT_HEADING);
      for (const lm of chest.body.landmarks)
        expect(text(got), `${lm.id} row at x${f}`).not.toContain(`${lm.label}:`);
      expect(arrows(got).length, `arrows at x${f}`).toBe(3);
    }
  });

  it("the measurement overlay comes off the image, and stays in the card", () => {
    withState({ yawOffset: 30 }, { exaggeration: 1 });
    expect(text(render(Radiograph2D)), "premise").toContain("spine midline");
    for (const f of FACTORS) {
      withState({ yawOffset: 30 }, { exaggeration: f });
      expect(text(render(Radiograph2D)), `overlay at x${f}`).not.toContain("spine midline");
      expect(text(render(Measurements)), `card at x${f}`).toContain("spine midline");
    }
  });

  it("the 5 cm scale bar comes off the exaggerated image", () => {
    // Found by Inspector's audit of 0d952ad, not by this suite, and the
    // reason it was missed is worth keeping: the bar prints a CONSTANT, so
    // "the image prints no figure that the honest image did not print" is
    // green with the bar in place — both renders say "5 cm at IR". Only a
    // test naming the bar can see it.
    //
    // Swept over every state rather than one, because the bar used to be
    // drawn unconditionally and a single case cannot tell a gate on `ex`
    // from a gate on something else that happens to be false there.
    for (const s of STATES) {
      withState(s.pos, { exaggeration: 1 });
      const honest = render(Radiograph2D);
      expect(text(honest), `${s.name}: premise, the bar is drawn at x1`).toContain(SCALE_BAR);
      expect(scaleMarks(honest), `${s.name}: premise, three marks at x1`).toBe(3);
      for (const f of FACTORS) {
        withState(s.pos, { exaggeration: f });
        const got = render(Radiograph2D);
        expect(text(got), `${s.name}: label at x${f}`).not.toContain(SCALE_BAR);
        expect(scaleMarks(got), `${s.name}: marks at x${f}`).toBe(0);
      }
    }
  });

  it("the dots on the image are at the exaggerated DISPLACEMENT, not at a larger angle", () => {
    // The trap the feature was specified against, and the one test that can
    // see it. Scaling the input angles instead of the image displacement
    // leaves every readout honest, so none of the identity tests above would
    // notice — and it is the wrong feature: it draws a 3 degree error as a 15
    // degree one, which is just moving the slider further.
    //
    // So the drawn coordinates are pinned to exaggerateImage()'s definition.
    // An angle-scaling drawing path puts the dots somewhere else and this
    // goes red; measured, it does.
    const patch = { presetId: "AP", yawOffset: 9, lordotic: 11 };
    const full: PositioningState = { ...BASE.pos, ...patch };
    const now = computeImage(chest.body, full);
    const neutral = computeImage(chest.body, neutralState(full));
    for (const f of FACTORS) {
      withState(patch, { exaggeration: f });
      const drawn = centres(render(Radiograph2D));
      const ex = exaggerateImage(now, neutral, f);
      expect(drawn.length, "premise: every landmark is drawn").toBe(
        chest.body.landmarks.length,
      );
      for (const [i, lm] of chest.body.landmarks.entries()) {
        const [x, y] = ex.landmarks[lm.id];
        expect(drawn[i][0], `${lm.id} cx at x${f}`).toBeCloseTo(x, 9);
        expect(drawn[i][1], `${lm.id} cy at x${f}`).toBeCloseTo(-y, 9);
      }
    }
  });

  it("a landmark is drawn exactly `factor` times further from its neutral position", () => {
    // The arithmetic, independently of the drawing. This is the claim the
    // feature makes; the renders above only show it reaches the screen.
    const pos: PositioningState = { ...BASE.pos, presetId: "AP", yawOffset: 9, lordotic: 11 };
    const now = computeImage(chest.body, pos);
    const neutral = computeImage(chest.body, neutralState(pos));
    let moved = 0;
    for (const f of FACTORS) {
      const ex = exaggerateImage(now, neutral, f);
      for (const lm of chest.body.landmarks) {
        const n = neutral.landmarks[lm.id].display;
        const c = now.landmarks[lm.id].display;
        const e = ex.landmarks[lm.id];
        const honestCm = Math.hypot(c[0] - n[0], c[1] - n[1]);
        if (honestCm > 0.1) moved++;
        expect(Math.hypot(e[0] - n[0], e[1] - n[1]), `${lm.id} at x${f}`).toBeCloseTo(
          f * honestCm,
          9,
        );
      }
    }
    // Otherwise every assertion above is 0 ≈ factor × 0.
    expect(moved, "landmarks with something to exaggerate").toBeGreaterThan(10);
  });
});

describe("the overlay type carries nothing printable", () => {
  it("has display geometry and no other field", () => {
    // The structural half of decision 133, pinned at runtime as well as by
    // tsc: adding a measurement, an oid or a magnification to this object —
    // which is what printing an exaggerated figure would require — turns this
    // red and names the field.
    const pos: PositioningState = { ...BASE.pos, yawOffset: 9 };
    const ex = exaggerateImage(
      computeImage(chest.body, pos),
      computeImage(chest.body, neutralState(pos)),
      3,
    );
    expect(Object.keys(ex).sort()).toEqual(["landmarks", "shapes"]);
    for (const s of ex.shapes)
      expect(Object.keys(s).sort(), s.id).toEqual([
        "density",
        "id",
        "kind",
        "layer",
        "points",
        "width",
      ]);
  });
});

describe("neutralState", () => {
  it("zeroes the four error axes and touches nothing else", () => {
    const s: PositioningState = {
      presetId: "LAO",
      yawOffset: 7,
      lordotic: -11,
      tilt: 4,
      crAngle: 22,
      sidCm: 123.4,
      gapCm: 9.5,
      beam: "parallel",
    };
    // SID, gap and beam are chosen settings, not errors: they read correctly
    // on their own controls and a student moving the tube is not making a
    // positioning mistake to be magnified. If that is reconsidered it should
    // fail here first rather than silently change what the feature scales.
    expect(neutralState(s)).toEqual({
      presetId: "LAO",
      yawOffset: 0,
      lordotic: 0,
      tilt: 0,
      crAngle: 0,
      sidCm: 123.4,
      gapCm: 9.5,
      beam: "parallel",
    });
  });
});

describe("exaggerateImage", () => {
  const pos: PositioningState = { ...BASE.pos, presetId: "AP", yawOffset: 12, tilt: -6 };

  it("is the identity at factor 1", () => {
    const now = computeImage(chest.body, pos);
    const ex = exaggerateImage(now, computeImage(chest.body, neutralState(pos)), 1);
    for (const lm of chest.body.landmarks)
      expect(ex.landmarks[lm.id], lm.id).toEqual(now.landmarks[lm.id].display);
    for (const [i, s] of ex.shapes.entries()) expect(s.points, s.id).toEqual(now.shapes[i].points);
  });

  it("does not touch the image everything else reads", () => {
    const now = computeImage(chest.body, pos);
    const before = JSON.stringify(now);
    exaggerateImage(now, computeImage(chest.body, neutralState(pos)), 5);
    expect(JSON.stringify(now)).toBe(before);
  });

  it("keeps every shape, its point count and its stroke width", () => {
    const now = computeImage(chest.body, pos);
    const ex = exaggerateImage(now, computeImage(chest.body, neutralState(pos)), 3);
    expect(ex.shapes.map((s) => s.id)).toEqual(now.shapes.map((s) => s.id));
    expect(ex.shapes.map((s) => s.points.length)).toEqual(now.shapes.map((s) => s.points.length));
    expect(ex.shapes.map((s) => s.width)).toEqual(now.shapes.map((s) => s.width));
  });

  it("passes through a shape the neutral image does not have", () => {
    // Not reachable from the app — both images are the same body part — but
    // the branch exists, and a branch that silently drops a bone is the kind
    // that ships.
    const now = computeImage(chest.body, pos);
    const neutral = computeImage(chest.body, neutralState(pos));
    const ex = exaggerateImage(now, { ...neutral, shapes: neutral.shapes.slice(1) }, 4);
    expect(ex.shapes[0].points, "no counterpart: drawn where it is").toEqual(now.shapes[0].points);
    expect(ex.shapes[1].points, "counterpart present: displaced").not.toEqual(
      now.shapes[1].points,
    );
  });
});
