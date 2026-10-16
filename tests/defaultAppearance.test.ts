// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Measurements } from "../src/components/Controls/Measurements";
import { Radiograph2D } from "../src/components/Radiograph2D/Radiograph2D";
import { bodyParts } from "../src/data/bodyParts";
import { DEFAULT_UNITS } from "../src/geometry/units";
import { useStore } from "../src/state/store";

/**
 * THE MERGE CONTRACT: a student who never opens the three new controls must
 * see exactly what they see today.
 *
 * This branch merges toward a site a class is already using, so the three
 * features are additive or they are wrong. The two strings below are GOLDEN
 * VALUES, and the thing that makes them worth having is where they came from:
 * they were not copied out of this branch's own output. They were produced by
 * checking out the parent commit 7e46f69 into a clean `git archive`, rendering
 * these two components there, and dumping their text. Asserting against this
 * branch's own render would only have proved it agrees with itself.
 *
 * So what this pins is the real question - "is the default display the one the
 * class has" - rather than "has anybody edited these components". Explore mode
 * is the whole of it: `Measurements` is the sidebar card and `Radiograph2D` is
 * the image, and between them they carry every length, marker, label and
 * caption a student reads while positioning.
 *
 * MEASURED AND NOT PINNED HERE: Learn mode's scenario prose is NOT identical,
 * and deliberately. Four sentences used to share one trailing "cm" between two
 * numbers ("from 3.3 to 1.3 cm", "apex OID 9.5 → 19.5 cm"), which cannot be
 * written correctly when the reader asks for both units at once. Each number
 * now carries its own unit. Compared scenario by scenario against 7e46f69:
 * ap-lordotic is identical; ap-axial-cephalic, pa-oid and pa72-vs-ap40 each
 * differ by one "cm"; ap-right-anterior and pa-rao differ in the shared
 * landmark-coordinates parenthetical, which was reworded from "(Landmark
 * positions: R SC -0.8, 12.2, ... cm from image centre)" to put the unit on
 * each coordinate. That is the full extent of it, and it is the price of the
 * `both` setting being right.
 *
 * THE MANUBRIUM CORRECTION LANDED AFTER THESE STRINGS WERE CUT, AND THE DELTA
 * IS ZERO. Recorded because the provenance above would otherwise go stale: the
 * strings come from 7e46f69, and the chest model has deliberately changed
 * since. The sternal assembly moved down 1.2 cm — half a vertebral pitch —
 * taking the jugular notch, both SC joints and the clavicle midshaft with it,
 * and these strings carry exactly those landmarks' OIDs and magnifications.
 *
 * Every value in them is unchanged, measured by rendering the OID table from
 * the model before and after the correction: "Right SC joint 6.8 cm 1.039x",
 * "Left SC joint 6.8 cm 1.039x", "Jugular notch (manubrium) 6.7 cm 1.038x",
 * "Right clavicle (midshaft) 8.4 cm 1.048x" — identical row for row, and the
 * SC-to-midline measurements identical to four decimals (2.4927).
 *
 * The mechanism, so this is not read as a lucky escape: at the PA default
 * `lordotic` and `tilt` are both zero, so the pose is a pure rotation about
 * the y axis. y maps to y, and an OID is a DEPTH. A purely vertical move of a
 * landmark therefore cannot reach it. This does NOT generalise to a tilted or
 * lordotic state, where y does map into z — the ap-lordotic scenario's
 * clavicle OID moved 16.12 to 16.32 across the same correction. Nothing here
 * was re-cut and nothing was shaped to keep a string green; had any value
 * moved, the anatomy fix would have won and the golden would have been
 * recut from the fixed model.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Rendered at 7e46f69, the commit this branch is stacked on. */
const GOLDEN_MEASUREMENTS =
  "MeasurementsR SC joint → spine midline2.5 cm on pt's RL SC joint → spine midline2.5 cm" +
  " on pt's LSC joints equidistant from the spinous processes: no rotation evident." +
  "Landmarks: OID & magnificationLandmarkOIDMag.Right SC joint6.8 cm1.039×Left SC joint" +
  "6.8 cm1.039×Jugular notch (manubrium)6.7 cm1.038×Xiphoid tip4.4 cm1.025×Right clavicle" +
  " (midshaft)8.4 cm1.048×Right lung apex16.6 cm1.100×Left lung apex16.6 cm1.100×Cardiac" +
  " apex9.5 cm1.055×T2 spinous process tip20.5 cm1.126×T7 spinous process tip20.5 cm1.126×";

const GOLDEN_RADIOGRAPH =
  "R SCL SCJNXiphR clavR apexL apexCard apexT2 SPT7 SPRLR SC joint → spine midline: 2.5 cm" +
  " on pt's RL SC joint → spine midline: 2.5 cm on pt's L5 cm at IRAnatomical position:" +
  " patient's right on viewer's left";

let host: HTMLDivElement;
let root: Root;
const initial = useStore.getState();

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** Renders with the store exactly as the app starts it, touching nothing. */
function renderAtStartup(el: Parameters<typeof createElement>[0]) {
  act(() => root.render(createElement(el as never)));
  return (host.textContent ?? "").replace(/\s+/g, " ").trim();
}

describe("the store starts the app where the class already is", () => {
  it("highlights no bone, hides no landmark, and reads in centimetres", () => {
    // Read off the store's OWN initial state, captured before any test in this
    // file ran, rather than from a state a `beforeEach` installed. All three
    // are the defaults Primus specified.
    expect(initial.highlightedBones, "no bone highlighted").toEqual([]);
    expect(initial.hiddenLandmarks, "every landmark visible").toEqual([]);
    expect(initial.units, "units cm").toBe("cm");
    expect(DEFAULT_UNITS).toBe("cm");
  });

  it("still starts on the chest, which is what a reload has to land on", () => {
    // Pinned in bodyParts.test.ts too. Repeated here because the golden
    // strings below are chest strings: if the default part moved, they would
    // fail with a message about SC-joint distances rather than about the part.
    expect(initial.bodyId).toBe("chest");
  });
});

describe("the default display is byte-identical to 7e46f69", () => {
  it("renders the measurements card exactly as the parent commit did", () => {
    expect(renderAtStartup(Measurements)).toBe(GOLDEN_MEASUREMENTS);
  });

  it("renders the radiograph exactly as the parent commit did", () => {
    expect(renderAtStartup(Radiograph2D)).toBe(GOLDEN_RADIOGRAPH);
  });

  it("draws no highlight group and every landmark dot", () => {
    // The structural half of the same claim, for the parts of the image that
    // carry no text and so cannot appear in the strings above.
    renderAtStartup(Radiograph2D);
    expect(host.querySelectorAll(".bone-highlight").length, "no highlight pass").toBe(0);
    expect(host.querySelectorAll("circle").length, "one dot per landmark").toBe(
      bodyParts.chest.body.landmarks.length,
    );
  });
});

/**
 * Found by LOOKING at the built app in a browser, not by this suite.
 *
 * jsdom has no text metrics - every getBBox is zero - so no test here can see
 * that a string is wider than the panel behind it. The overflow was measured
 * with getBBox in Chrome: 1.12 cm past the panel in `both`, against -2.35 cm
 * (i.e. comfortably inside) in cm. What a DOM test CAN see is the attribute
 * that was wrong, so that is what is pinned.
 */
describe("the readout panel grows for the longer `both` strings", () => {
  const panelWidth = () =>
    Number(host.querySelector(".measure-readout rect")?.getAttribute("width"));

  it("keeps the default width at exactly the 24 cm it has always been", () => {
    act(() => useStore.setState({ units: "cm" }));
    act(() => root.render(createElement(Radiograph2D)));
    expect(panelWidth()).toBe(24);
    act(() => useStore.setState({ units: "in" }));
    act(() => root.render(createElement(Radiograph2D)));
    expect(panelWidth(), "inches are shorter still").toBe(24);
  });

  it("widens in both, because those strings are about a fifth longer", () => {
    act(() => useStore.setState({ units: "both" }));
    act(() => root.render(createElement(Radiograph2D)));
    expect(panelWidth()).toBeGreaterThan(24);
    // And never wider than the receptor, which is what it is drawn on.
    expect(panelWidth()).toBeLessThanOrEqual(bodyParts.chest.body.ir.widthCm - 1.2);
    act(() => useStore.setState({ units: initial.units }));
  });
});

describe("the golden strings are load-bearing", () => {
  it("would fail if any of the three features leaked into the default", () => {
    // A golden string is only as good as its sensitivity, and a reader has no
    // way to tell a pinned string from a decorative one. So each feature is
    // switched on here and the render is required to CHANGE - if any of these
    // came out equal, the assertions above would be pinning something the
    // features cannot reach and would pass whatever the defaults became.
    const baseline = renderAtStartup(Measurements);
    expect(baseline).toBe(GOLDEN_MEASUREMENTS);

    act(() => useStore.setState({ units: "in" }));
    act(() => root.render(createElement(Measurements)));
    expect((host.textContent ?? "").replace(/\s+/g, " ").trim(), "units").not.toBe(baseline);

    act(() => useStore.setState({ units: initial.units, hiddenLandmarks: ["rSC"] }));
    act(() => root.render(createElement(Measurements)));
    expect((host.textContent ?? "").replace(/\s+/g, " ").trim(), "hidden").not.toBe(baseline);

    // The bone highlight carries no text, so its control is the radiograph's
    // highlight group rather than the measurements string.
    act(() => useStore.setState({ hiddenLandmarks: [], highlightedBones: ["rib1R"] }));
    act(() => root.render(createElement(Radiograph2D)));
    expect(host.querySelectorAll(".bone-highlight").length, "bones").toBe(1);

    act(() =>
      useStore.setState({
        units: initial.units,
        hiddenLandmarks: [],
        highlightedBones: [],
      }),
    );
  });
});
