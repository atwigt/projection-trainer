/**
 * What the radiograph and the position badge draw at states the repo's
 * default-state render cannot reach.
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
 * hooks they call, `computeImage` and every formatter are the real ones; the
 * only thing replaced is the delivery of state into them. That bounds what
 * this file can claim: a double that skips a branch cannot testify about that
 * branch, and this one skips no branch of anything under test — it skips
 * zustand's subscription machinery, which nothing here is about.
 *
 * WHAT IS STILL OUT OF REACH: layout. Whether a label collides with a rib,
 * whether an arrow runs off the receptor, whether the scale bar is legible —
 * `renderToStaticMarkup` has no text metrics and no DOM, so none of that is
 * visible here and none of it is claimed.
 *
 * THE SHAPE OF THIS FILE IS INHERITED RATHER THAN DESIGNED. It was written to
 * guard a drawing feature that was later taken out of the app, and what is
 * left is the three of its assertions that are about the app as it stands:
 * where a landmark is drawn, what angles the badge reports, and the scale bar.
 * `git log --follow` on this path is the record of the rest.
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
const { PositionBadge } = await import("../src/components/PositionBadge");
const { Radiograph2D } = await import("../src/components/Radiograph2D/Radiograph2D");
const { computeImage } = await import("../src/geometry/image");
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

/** Drawn circle centres, in document order, at full precision. */
const centres = (markup: string): [number, number][] =>
  [...markup.matchAll(/<circle cx="([-\d.e+]+)" cy="([-\d.e+]+)"/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);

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

function withState(pos: Partial<PositioningState>, patch: Partial<AppState> = {}) {
  h.state = { ...BASE, pos: { ...BASE.pos, ...pos }, ...patch };
}

const render = (c: Parameters<typeof createElement>[0]) =>
  renderToStaticMarkup(createElement(c));

/**
 * States chosen to reach different code paths rather than to be many: a
 * square chest, a small error, a large one, a compound lean, a lateral (where
 * the measurement overlay is off), a state whose SC joints have crossed the
 * midline, and one that fires the degenerate-geometry banner — confirmed by
 * measurement to fire, so the warning path is covered rather than hoped for.
 */
const STATES: { name: string; pos: Partial<PositioningState> }[] = [
  { name: "PA square (the default)", pos: {} },
  { name: "PA 3deg rotated", pos: { yawOffset: 3 } },
  { name: "PA 30deg rotated", pos: { yawOffset: 30 } },
  { name: "AP lordotic 25 + tilt -12", pos: { presetId: "AP", lordotic: 25, tilt: -12 } },
  { name: "left lateral, CR 15 cephalic", pos: { presetId: "LLAT", crAngle: 15 } },
  { name: "AP 40deg, SC joints crossed", pos: { presetId: "AP", yawOffset: 40 } },
  {
    name: "extreme magnification (fires the banner)",
    pos: { sidCm: 30 * 2.54, gapCm: 30, crAngle: 40 },
  },
];

describe("where a landmark is drawn", () => {
  it("is the projected position of the state that was dialled in", () => {
    // The trap the drawing path was specified against. A path that transforms
    // the projected coordinates on the way to the screen — scaling the error,
    // scaling the input angles, mirroring, offsetting — leaves every readout
    // in the app honest, because nothing that prints a figure goes through
    // the component, so no other test in the suite would notice. This one
    // pins the drawn coordinates to `computeImage`'s own output.
    //
    // ITS SCOPE, and it is narrow: `computeImage` is the function the
    // component uses, so this cannot say the projection is right — that is
    // tests/projection.test.ts. It says the drawing is of THAT projection and
    // not of something derived from it.
    //
    // Trail mode is off deliberately, so every circle in the markup is a
    // landmark dot in `b.landmarks` order; the ghost rings are drawn first
    // and filtered by focus, and pairing by index through them would be a
    // test of the filter rather than of the coordinates.
    for (const s of STATES) {
      withState(s.pos, { reference: null });
      const img = computeImage(chest.body, { ...BASE.pos, ...s.pos });
      const drawn = centres(render(Radiograph2D));
      expect(drawn.length, `${s.name}: premise, every landmark is drawn and nothing else`).toBe(
        chest.body.landmarks.length,
      );
      for (const [i, lm] of chest.body.landmarks.entries()) {
        const [x, y] = img.landmarks[lm.id].display;
        expect(drawn[i][0], `${s.name}: ${lm.id} cx`).toBeCloseTo(x, 9);
        // SVG y runs downward and image coordinates run upward.
        expect(drawn[i][1], `${s.name}: ${lm.id} cy`).toBeCloseTo(-y, 9);
      }
    }
  });

  it("moves when the positioning does, so the check above is not against a constant", () => {
    // Otherwise a component drawing every state in the same place would
    // satisfy the sweep above at one state and be compared against the same
    // expected coordinates at the other six.
    const seen = new Set<string>();
    for (const s of STATES) {
      withState(s.pos, { reference: null });
      seen.add(JSON.stringify(centres(render(Radiograph2D))));
    }
    expect(seen.size, "distinct drawings across the sweep").toBe(STATES.length);
  });
});

describe("the position badge", () => {
  it("reports the angles that were dialled in", () => {
    // The badge is the app's statement of what the projection IS, and the
    // numbers in it are the student's own slider values read back. Nothing
    // else in the suite renders `position.details` at all — the strings are
    // built in positionName.ts and this is the only check that they reach the
    // screen — so a badge that stopped printing them, or printed a derived
    // angle instead, would be invisible to everything else.
    withState({ presetId: "AP", lordotic: 25, tilt: -12 });
    const t = text(render(PositionBadge));
    expect(t, "premise: the badge printed details at all").toContain("·");
    expect(t).toContain("leaning back 25°");
    expect(t).toContain("tilted 12°");
  });

  it("prints no angle detail when there is no angle to report", () => {
    // The other direction: a badge that always printed "leaning back 0°"
    // would pass the test above.
    withState({});
    const t = text(render(PositionBadge));
    expect(t).not.toContain("leaning");
    expect(t).not.toContain("tilted");
  });
});

describe("the 5 cm scale bar", () => {
  it("is drawn, with its label and its three marks, in every state", () => {
    // The image's one quantitative claim that is not a measured figure. It is
    // a CONSTANT, which is why it went unwatched: an assertion comparing the
    // figures in two renders is green however wrong the bar is, because both
    // renders say "5 cm at IR". Only a test naming the bar can see it, and the
    // marks are counted separately because an unlabelled 5 cm bar is still a
    // 5 cm bar.
    //
    // Swept over every state rather than one, so a bar that appeared only on
    // a square PA chest would be caught.
    for (const s of STATES) {
      withState(s.pos);
      const markup = render(Radiograph2D);
      expect(text(markup), `${s.name}: label`).toContain(SCALE_BAR);
      expect(scaleMarks(markup), `${s.name}: marks`).toBe(3);
    }
  });
});
