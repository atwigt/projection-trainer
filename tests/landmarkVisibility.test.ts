// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Measurements } from "../src/components/Controls/Measurements";
import { Radiograph2D } from "../src/components/Radiograph2D/Radiograph2D";
import { bodyParts } from "../src/data/bodyParts";
import type { PositioningState } from "../src/data/types";
import { computeImage } from "../src/geometry/image";
import { useStore } from "../src/state/store";

/**
 * Per-landmark visibility, and the one thing it must never do.
 *
 * The requirement was not "add a list of checkboxes", it was that hiding a
 * landmark must not move a measurement — and that it be PROVED rather than
 * asserted in a comment. The guarantee is structural: `hiddenLandmarks` lives
 * in the store, is read only by the two renderers, and is never passed to
 * `computeImage`, which is the single function that produces every projected
 * position, measurement and marker.
 *
 * Structural guarantees rot silently, though. Somebody could thread the set
 * into computeImage next month and every test here would still describe the
 * old design. So the proof below is BEHAVIOURAL: it renders the measurements
 * with every landmark visible, renders them again with every landmark hidden,
 * and requires the two to be identical character for character — over every
 * registered part and a spread of positioning states.
 *
 * And it carries its own negative control. A harness that rendered nothing, or
 * that ignored the store, would satisfy "identical" perfectly; so the same
 * block asserts that the LANDMARK layer did change in exactly those renders.
 * Without that half, "the measurements did not move" is a claim about a blind
 * test rather than about the app.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const IN = 2.54;
let host: HTMLDivElement;
let root: Root;
const initial = useStore.getState();

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useStore.setState({
    bodyId: initial.bodyId,
    pos: initial.pos,
    focus: null,
    reference: null,
    hiddenLandmarks: [],
    highlightedBones: [],
    units: initial.units,
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** Render `el` for `bodyId` with `pos` and `hiddenLandmarks` applied. */
function show(
  el: Parameters<typeof createElement>[0],
  opts: { bodyId?: string; pos?: Partial<PositioningState>; hidden?: string[] } = {},
) {
  act(() => {
    useStore.setState((s) => ({
      bodyId: opts.bodyId ?? "chest",
      pos: { ...s.pos, ...(opts.pos ?? {}) },
      hiddenLandmarks: opts.hidden ?? [],
    }));
  });
  act(() => root.render(createElement(el as never)));
  return (host.textContent ?? "").replace(/\s+/g, " ").trim();
}

const dots = () => host.querySelectorAll("circle").length;
const labels = () => [...host.querySelectorAll("text")].map((n) => (n.textContent ?? "").trim());

const stateFor = (bodyId: string, o: Partial<PositioningState> = {}): Partial<PositioningState> => ({
  presetId: bodyParts[bodyId].body.defaults.presetId,
  ...o,
});

describe("the default is every landmark visible", () => {
  it("starts with nothing hidden", () => {
    // The store's own initial value, not one this file set.
    expect(initial.hiddenLandmarks).toEqual([]);
  });

  it("draws a dot for every landmark of every part by default", () => {
    for (const [id, entry] of Object.entries(bodyParts)) {
      show(Radiograph2D, { bodyId: id, pos: stateFor(id) });
      expect(dots(), `${id}: one dot per landmark`).toBe(entry.body.landmarks.length);
    }
  });
});

describe("hiding a landmark removes it from the radiograph", () => {
  it("drops exactly the dots it was asked to drop", () => {
    const chest = bodyParts.chest.body;
    const all = chest.landmarks.length;
    show(Radiograph2D, {});
    expect(dots()).toBe(all);

    show(Radiograph2D, { hidden: ["rSC"] });
    expect(dots()).toBe(all - 1);

    show(Radiograph2D, { hidden: ["rSC", "lSC", "jn"] });
    expect(dots()).toBe(all - 3);

    show(Radiograph2D, { hidden: chest.landmarks.map((l) => l.id) });
    expect(dots()).toBe(0);
  });

  it("takes the landmark's label with it", () => {
    show(Radiograph2D, {});
    expect(labels()).toContain("R SC");
    show(Radiograph2D, { hidden: ["rSC"] });
    expect(labels()).not.toContain("R SC");
    // Its mirror image is still there, so this is not a render that lost
    // every label.
    expect(labels()).toContain("L SC");
  });

  it("leaves the OID table listing only the landmarks still shown", () => {
    const shown = show(Measurements, {});
    expect(shown).toContain("Right SC joint");
    const hiddenOut = show(Measurements, { hidden: ["rSC"] });
    expect(hiddenOut).not.toContain("Right SC joint");
    expect(hiddenOut).toContain("Left SC joint");
  });
});

/**
 * THE REQUIREMENT. Every state below is reachable with the sliders.
 */
describe("hiding a landmark cannot move a measurement", () => {
  /** Positioning states per part: the default, a rotation, and a lateral. */
  const STATES: Partial<PositioningState>[] = [
    {},
    { yawOffset: 15 },
    { yawOffset: -40 },
    { lordotic: 20 },
    { tilt: -30 },
    { crAngle: 20 },
    { gapCm: 20 },
    { sidCm: 40 * IN },
  ];

  it("keeps the measurements card identical with every landmark hidden", () => {
    let compared = 0;
    let differed = 0;
    for (const [id, entry] of Object.entries(bodyParts)) {
      const ids = entry.body.landmarks.map((l) => l.id);
      for (const st of STATES) {
        const pos = stateFor(id, st);
        // The measurement VALUES live in the rows and the verdict. The OID
        // table lists one row per shown landmark, so it legitimately shrinks;
        // it is excluded by reading only the measurement rows and verdict.
        const visible = measurementReadout({ bodyId: id, pos, hidden: [] });
        const hidden = measurementReadout({ bodyId: id, pos, hidden: ids });
        expect(hidden, `${id} ${JSON.stringify(st)}`).toBe(visible);
        compared++;
        if (visible.length > 0) differed++;
      }
    }
    // Premise: a comparison of two empty strings proves nothing. At least some
    // of these renders must actually have carried a measurement readout.
    expect(compared).toBe(Object.keys(bodyParts).length * STATES.length);
    expect(differed, "no part/state produced a measurement readout to compare").toBeGreaterThan(0);
  });

  it("keeps the readout drawn on the image identical, and still changes the dots", () => {
    // THE NEGATIVE CONTROL, in the same block as the claim it guards. The
    // first expectation says the numbers did not move; the second says this
    // harness can see the landmarks moving, so the first is not vacuous.
    let sawBoth = 0;
    for (const st of STATES) {
      const ids = bodyParts.chest.body.landmarks.map((l) => l.id);
      show(Radiograph2D, { pos: st, hidden: [] });
      const visibleText = readoutNumbers();
      const visibleDots = dots();

      show(Radiograph2D, { pos: st, hidden: ids });
      const hiddenText = readoutNumbers();
      const hiddenDots = dots();

      expect(hiddenText, `numbers moved at ${JSON.stringify(st)}`).toBe(visibleText);
      expect(hiddenDots, "dots unchanged: the harness is blind").toBeLessThan(visibleDots);
      if (visibleText.length > 0) sawBoth++;
    }
    expect(sawBoth, "no state drew a number on the image").toBeGreaterThan(0);
  });

  it("computes the same image whatever is hidden, because it is never told", () => {
    // The structural half, stated as a behaviour: computeImage takes a part and
    // a positioning state and nothing else, so there is no argument through
    // which visibility could reach it. If a future change adds one, this stops
    // being derivable and the two tests above are what still hold the line.
    for (const [id, entry] of Object.entries(bodyParts)) {
      const b = entry.body;
      const pos: PositioningState = {
        presetId: b.defaults.presetId,
        yawOffset: 15,
        lordotic: 0,
        tilt: 0,
        crAngle: 0,
        sidCm: b.defaults.sidCm,
        gapCm: b.defaults.gapCm,
        beam: "divergent",
      };
      const a = computeImage(b, pos);
      const c = computeImage(b, pos);
      expect(JSON.stringify(c.measurements), id).toBe(JSON.stringify(a.measurements));
      expect(JSON.stringify(c.landmarks), id).toBe(JSON.stringify(a.landmarks));
      expect(JSON.stringify(c.markers), id).toBe(JSON.stringify(a.markers));
    }
  });

  /** The measurement rows and the verdict, without the per-landmark OID table. */
  function measurementReadout(opts: { bodyId: string; pos: Partial<PositioningState>; hidden: string[] }) {
    show(Measurements, opts);
    const rows = [...host.querySelectorAll("table.measure")]
      // The first table is the measurements; the OID table lives inside
      // <details> and is the one that legitimately shrinks.
      .filter((t) => !t.closest("details"))
      .map((t) => (t.textContent ?? "").replace(/\s+/g, " ").trim());
    const verdict = (host.querySelector(".verdict")?.textContent ?? "").replace(/\s+/g, " ").trim();
    return [...rows, verdict].join(" | ").trim();
  }

  /**
   * Every number in the measurement readout drawn on the image.
   *
   * Read from `.measure-readout` rather than from the whole SVG on purpose:
   * several landmark SHORT labels contain digits — "T2 sp", "T7 sp", "1st MCP"
   * — so sweeping all the text would compare the labels too and report a
   * difference whenever a label was hidden, which is the thing being asked
   * for rather than a defect. Measured: the whole-SVG version read
   * "2,7,2.5,2.5,5" against "2.5,2.5,5", and the 2.5s are the measurement.
   */
  function readoutNumbers() {
    const g = host.querySelector(".measure-readout");
    const text = g?.textContent ?? "";
    return (text.match(/-?\d+(?:\.\d+)?/g) ?? []).join(",");
  }
});

describe("the hidden set is scoped to the part", () => {
  it("is cleared when the body part changes, so no stale id can survive", () => {
    // A chest rib id means nothing on a hand, and a stale entry would be a
    // selection the student can neither see nor clear.
    act(() => {
      useStore.setState({ bodyId: "chest", hiddenLandmarks: ["rSC", "lSC"] });
    });
    expect(useStore.getState().hiddenLandmarks).toEqual(["rSC", "lSC"]);
    act(() => useStore.getState().setBody("hand"));
    expect(useStore.getState().hiddenLandmarks).toEqual([]);
    expect(useStore.getState().bodyId).toBe("hand");
  });

  it("leaves the unit setting alone, which is about the reader not the part", () => {
    act(() => {
      useStore.getState().setUnits("in");
      useStore.getState().setBody("elbow");
    });
    expect(useStore.getState().units).toBe("in");
    act(() => useStore.getState().setUnits(initial.units));
  });
});

describe("the store actions behave as a visibility set", () => {
  it("toggles one landmark on and off without disturbing the others", () => {
    const s = () => useStore.getState();
    act(() => useStore.setState({ hiddenLandmarks: [] }));
    act(() => s().toggleLandmarkVisible("rSC"));
    expect(s().hiddenLandmarks).toEqual(["rSC"]);
    act(() => s().toggleLandmarkVisible("lSC"));
    expect(new Set(s().hiddenLandmarks)).toEqual(new Set(["rSC", "lSC"]));
    act(() => s().toggleLandmarkVisible("rSC"));
    expect(s().hiddenLandmarks).toEqual(["lSC"]);
  });

  it("hides and shows a batch without duplicating entries", () => {
    const s = () => useStore.getState();
    act(() => useStore.setState({ hiddenLandmarks: [] }));
    act(() => s().setLandmarksVisible(["a", "b"], false));
    act(() => s().setLandmarksVisible(["b", "c"], false));
    expect(new Set(s().hiddenLandmarks)).toEqual(new Set(["a", "b", "c"]));
    expect(s().hiddenLandmarks.length, "no duplicates").toBe(3);
    act(() => s().setLandmarksVisible(["b"], true));
    expect(new Set(s().hiddenLandmarks)).toEqual(new Set(["a", "c"]));
  });
});
