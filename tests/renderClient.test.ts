// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Measurements } from "../src/components/Controls/Measurements";
import { Radiograph2D } from "../src/components/Radiograph2D/Radiograph2D";
import { bodyParts } from "../src/data/bodyParts";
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

/**
 * `namesPatientSides`, asserted where a student meets it and against a policy
 * this file STATES rather than one it reads off the part under test.
 *
 * bodyParts.test.ts sweeps the same rule over far more states, but its
 * expected value IS `b.namesPatientSides`, so what it proves is that the image
 * agrees with the declaration - never that the declaration is the one we want.
 * Measured at 4d844ba rather than argued: flipping ONLY the elbow to true, or
 * ONLY the shoulder to false, left all 164 tests green. That is a limb free to
 * claim a side it has not got, and the shoulder free to stop claiming the side
 * it keeps.
 *
 * So the expectation lives in the table below and the actual comes out of a
 * rendered DOM. Two things that buys over a policy assertion comparing the
 * flag to a literal:
 *
 *  - it fails when the DECLARATION is wrong and when the renderer stops
 *    honouring a correct one. A flag-to-literal check can only see the first,
 *    and a `null` marker drawn as an empty <text> would satisfy it while
 *    showing a student nothing.
 *  - both directions sit in the same block, so each half is the other's
 *    control. The naming parts are why the non-naming ones are not satisfied
 *    by a renderer that draws no markers at all; the non-naming parts are why
 *    the naming ones are not satisfied by a renderer that draws R and L
 *    unconditionally.
 *
 * The table covers the whole registry and the first test pins that it does.
 * That is the part that outlives this round: it is how the elbow and the
 * shoulder came to be unguarded - cases were written for the two parts in
 * hand at the time - and a sixth part cannot now arrive without one.
 */
const SIDE_POLICY: Record<
  string,
  {
    namesSides: boolean;
    square: string;
    lateral?: Partial<PositioningState>;
    /** Caption on a square view of a part that names no sides; default below. */
    squareCaption?: string;
    /** Edge letters on a lateral; default A and P. */
    lateralEdges?: [string, string];
  }
> = {
  chest: { namesSides: true, square: "PA", lateral: { presetId: "LLAT" } },
  // No lateral row for the pelvis, and that is a fact about the sliders, not
  // an omission: its only preset is AP and the rotation slider stops at 60
  // degrees, 10 short of the 70 the display calls a lateral. Measured - AP at
  // yawOffset -60 still reports isLateral false.
  pelvis: { namesSides: true, square: "AP" },
  // Reached with the slider rather than with a preset. The shoulder has no
  // lateral preset either, but the Grashey (yaw -40) at -60 is yaw -100, and
  // that is a lateral.
  shoulder: { namesSides: true, square: "AP", lateral: { presetId: "GRASHEY", yawOffset: -60 } },
  elbow: { namesSides: false, square: "AP", lateral: { presetId: "LAT" } },
  hand: { namesSides: false, square: "PA", lateral: { presetId: "LAT" } },
  // The foot's +z is its dorsum, so its lateral edges are dorsal and plantar,
  // and its AP is seen from above the dorsum rather than "from the front".
  foot: {
    namesSides: false,
    square: "AP",
    lateral: { presetId: "LAT" },
    squareCaption: "Viewed from above the dorsum, toes up",
    lateralEdges: ["D", "Pl"],
  },
};

describe("which parts put a left and a right on the image", () => {
  const edgeMarkers = () =>
    [...host.querySelectorAll(".orientation-markers text")].map((n) => (n.textContent ?? "").trim());
  /** The lead marker is the only boxed thing in that group. */
  const leadBoxes = () => host.querySelectorAll(".orientation-markers rect").length;
  const caption = () => (host.querySelector(".radiograph-caption")?.textContent ?? "").trim();

  it("has a case for every registered part, and every case names a preset that exists", () => {
    // The premise the rest of the block rests on. Without it a part added
    // tomorrow gets no independent statement of whether it may name sides,
    // and the sweep in bodyParts.test.ts goes on agreeing with whatever that
    // part happens to declare.
    expect(Object.keys(SIDE_POLICY).sort()).toEqual(Object.keys(bodyParts).sort());
    // A preset id that stopped existing would not fail: yawOf() falls back to
    // presets[0], so the case would quietly start testing a different view.
    for (const [id, c] of Object.entries(SIDE_POLICY)) {
      const ids = bodyParts[id].body.presets.map((p) => p.id);
      expect(ids, `${id}: square preset`).toContain(c.square);
      if (c.lateral?.presetId) expect(ids, `${id}: lateral preset`).toContain(c.lateral.presetId);
    }
  });

  describe.each(Object.entries(SIDE_POLICY))("%s", (id, c) => {
    it(`${c.namesSides ? "draws R and L" : "draws no R or L"} on a square AP/PA`, () => {
      show(Radiograph2D, { presetId: c.square }, id);
      if (c.namesSides) {
        expect(edgeMarkers().sort()).toEqual(["L", "R"]);
        expect(caption()).toContain("patient's right on viewer's left");
      } else {
        expect(edgeMarkers()).toEqual([]);
        expect(caption()).toBe(c.squareCaption ?? "Viewed from the front, as in anatomical position");
      }
    });

    if (!c.lateral) return;

    it(`${c.namesSides ? "draws a lead marker" : "draws no lead marker"} on a lateral`, () => {
      // Where the defect that produced this flag actually lived: before it,
      // the hand and the elbow printed a boxed lead "L" over a model of the
      // patient's RIGHT limb, on every reachable lateral state.
      show(Radiograph2D, c.lateral!, id);
      // Every lateral has a front and a back edge: A and P, unless the part names
      // its own (the foot's dorsal and plantar).
      // Their presence is also the premise that this state IS a lateral: on
      // anything else the edges are R and L, or nothing.
      const [front, back] = c.lateralEdges ?? ["A", "P"];
      expect(edgeMarkers().filter((m) => m === front || m === back).sort()).toEqual([front, back].sort());
      const sideClaims = edgeMarkers().filter((m) => m === "R" || m === "L");
      if (c.namesSides) {
        // WHICH letter is the side against the IR is not asserted here;
        // projection.test.ts derives that from the pose for LLAT and RLAT.
        // What is asserted is that a patient-side claim is made at all.
        expect(sideClaims.length, "one lead marker").toBe(1);
        expect(leadBoxes(), "drawn boxed, the way a lead marker is").toBe(1);
        expect(caption()).toMatch(/(left|right) side against IR$/);
      } else {
        expect(sideClaims).toEqual([]);
        expect(leadBoxes()).toBe(0);
        expect(caption()).toBe("Lateral: viewed from the tube side");
      }
    });
  });
});
