// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Measurements } from "../src/components/Controls/Measurements";
import { Radiograph2D } from "../src/components/Radiograph2D/Radiograph2D";
import type { PositioningState } from "../src/data/types";
import { useStore } from "../src/state/store";

/**
 * The components rendered as a CLIENT, with store state driven from the test.
 *
 * This is the file the earlier rounds could not write. tests/render.test.ts
 * renders the same components with react-dom/server, which needs no DOM and no
 * dependency, and its measured limit is that under `renderToStaticMarkup` the
 * zustand hook returns the store's INITIAL state whatever `useStore.setState`
 * has been called with - so every assertion there is about the default PA
 * chest, and a crossed landmark and both degenerate-geometry banners were out
 * of reach of any test at all.
 *
 * What that cost, measured with the mutation harness rather than guessed at:
 * making the banner unreachable with `{warning && (` -> `{false && (` left the
 * whole suite GREEN, because the only thing watching it was a text scan in
 * readoutSites.test.ts and a scan catches a banner being DELETED, not
 * DISABLED. That mutation is this file's reason to exist, and the mutation is
 * re-run against it below in the commit message.
 *
 * The cost of closing it is a devDependency, `jsdom`, which `npm ci` installs
 * on the deploy path. That was a dependency decision and it was taken by
 * Primus, not here.
 *
 * SCOPE, so this does not get read as more than it is: a jsdom render is a DOM
 * tree, not a picture. It can say the banner is in the document and what it
 * says; it cannot say whether the text fits inside its panel, whether two
 * labels overlap, or whether anything is legible. Those were checked in a real
 * browser with screenshots and with getBBox() measurements, and they still
 * have to be.
 */

const IN = 2.54;
// React 18 wants this before `act` is used outside a test renderer.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

/** The store's own starting point, so each test begins from the default. */
const initial = useStore.getState();

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useStore.setState({ bodyId: initial.bodyId, pos: initial.pos, focus: null, reference: null });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** Render `el` into the DOM with the store already set to `state`. */
function show(el: Parameters<typeof createElement>[0], state: Partial<PositioningState>, bodyId = "chest") {
  act(() => {
    useStore.setState((s) => ({ bodyId, pos: { ...s.pos, ...state } }));
  });
  act(() => root.render(createElement(el as never)));
  return (host.textContent ?? "").replace(/\s+/g, " ").trim();
}

describe("the client render actually sees the state it is given", () => {
  it("renders a non-default state, which react-dom/server could not", () => {
    // THE PREMISE OF EVERY TEST BELOW. If this stops holding, the rest of the
    // file silently goes back to asserting things about the default PA chest
    // and keeps passing, which is exactly the failure this file exists to end.
    const pa = show(Measurements, {});
    const rao = show(Measurements, { presetId: "RAO" });
    expect(pa).not.toBe(rao);
    expect(rao).toContain("PAST");
  });
});

describe("the degenerate-geometry banner reaches the screen", () => {
  // Both states are reachable with the sliders and are the ones pinned in
  // geometryCheck.test.ts, so the words are tested there and their ARRIVAL on
  // the image is tested here.
  const INVERTED: Partial<PositioningState> = { presetId: "LLAT", sidCm: 30 * IN, gapCm: 30, crAngle: 40 };
  const EXTREME: Partial<PositioningState> = { presetId: "LLAT", sidCm: 30 * IN, gapCm: 20, lordotic: 40, tilt: -30 };

  it("draws the impossible-geometry banner on an inverted projection", () => {
    const t = show(Radiograph2D, INVERTED);
    expect(t).toContain("IMPOSSIBLE GEOMETRY");
    expect(t).toContain("drawn inside out");
  });

  it("draws the extreme-magnification banner, with the number in it", () => {
    const t = show(Radiograph2D, EXTREME);
    expect(t).toContain("EXTREME MAGNIFICATION");
    expect(t).toMatch(/Up to \d+\.\d+x/);
  });

  it("draws neither over an ordinary projection", () => {
    // The negative half. A banner that fired on a textbook PA chest would be
    // worse than no banner, and without this the two above would pass on a
    // component that drew the banner unconditionally.
    const t = show(Radiograph2D, {});
    expect(t).not.toContain("IMPOSSIBLE GEOMETRY");
    expect(t).not.toContain("EXTREME MAGNIFICATION");
  });
});

describe("a crossed landmark reads as crossed, in both places", () => {
  // At RAO 45 the right SC joint projects past the spinous-process midline and
  // onto the patient's LEFT. The unsigned distance alone reads as 8.9 cm short
  // of the line instead of 8.9 cm past it, which is the opposite picture.
  it("says PAST and names the side on the card and on the image", () => {
    for (const [where, el] of [
      ["measurements card", Measurements],
      ["radiograph", Radiograph2D],
    ] as const) {
      const t = show(el, { presetId: "RAO" });
      expect(t, where).toContain("PAST");
      expect(t, where).toContain("on pt's L");
    }
  });

  it("marks the crossed row and not the uncrossed one", () => {
    show(Measurements, { presetId: "RAO" });
    const crossed = [...host.querySelectorAll("td.crossed")].map((n) => n.textContent ?? "");
    expect(crossed.length).toBe(1);
    expect(crossed[0]).toContain("PAST");
  });
});

describe("a limb part puts no left or right on its image", () => {
  /**
   * `namesPatientSides` asserted where a student meets it. bodyParts.test.ts
   * sweeps the computed markers over the reachable states; what it cannot see
   * is whether the renderer draws them, and a `null` marker rendered as an
   * empty <text> would pass there and show nothing here either - so the chest
   * case below is what makes this a real check rather than an absence.
   */
  const edgeMarkers = () =>
    [...host.querySelectorAll(".orientation-markers text")].map((n) => (n.textContent ?? "").trim());

  it("draws no R or L anywhere on a PA hand", () => {
    const t = show(Radiograph2D, { presetId: "PA" }, "hand");
    expect(edgeMarkers()).toEqual([]);
    expect(t).toContain("Viewed from the front");
    expect(t).not.toContain("patient's right on viewer's left");
  });

  it("draws no lead marker on a lateral hand, where it used to draw an L", () => {
    show(Radiograph2D, { presetId: "LAT" }, "hand");
    // A and P are anterior and posterior and belong on any part's lateral.
    expect(edgeMarkers().filter((x) => x === "R" || x === "L")).toEqual([]);
    expect(edgeMarkers().sort()).toEqual(["A", "P"]);
  });

  it("still draws R and L on the chest", () => {
    // The control. Without it the two above pass on a renderer that draws no
    // markers at all.
    const t = show(Radiograph2D, { presetId: "PA" }, "chest");
    expect(edgeMarkers().sort()).toEqual(["L", "R"]);
    expect(t).toContain("patient's right on viewer's left");
  });
});
