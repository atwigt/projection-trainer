// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BoneControls } from "../src/components/Controls/Anatomy";
import { Measurements } from "../src/components/Controls/Measurements";
import { Radiograph2D } from "../src/components/Radiograph2D/Radiograph2D";
import { bodyParts } from "../src/data/bodyParts";
import type { PositioningState } from "../src/data/types";
import { useStore } from "../src/state/store";

/**
 * Picking out specific bones, and the scope of what this file can say.
 *
 * COVERED HERE, behaviourally: the radiograph half. The outline pass is real
 * SVG, so a jsdom render can say whether it is in the document, how many
 * shapes it drew, which ids they were, and that it draws NOTHING by default.
 *
 * NOT COVERED HERE, and not coverable by this harness: the 3D half. Scene3D
 * renders through @react-three/fiber into a WebGL canvas, which jsdom has not
 * got, so no DOM assertion can reach the material on a mesh. The last test in
 * this file is a TEXT SCAN of Scene3D.tsx and is worth exactly that - it
 * catches the wiring being deleted, not the highlight being wrong or
 * invisible. The 3D view was checked by rendering the built app in a browser
 * and looking at it; that is the only oracle for "the bone is visibly green",
 * and a green suite here is not evidence of it.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

function show(
  el: Parameters<typeof createElement>[0],
  opts: { bodyId?: string; pos?: Partial<PositioningState>; bones?: string[] } = {},
) {
  act(() => {
    useStore.setState((s) => ({
      bodyId: opts.bodyId ?? "chest",
      pos: { ...s.pos, ...(opts.pos ?? {}) },
      highlightedBones: opts.bones ?? [],
    }));
  });
  act(() => root.render(createElement(el as never)));
  return (host.textContent ?? "").replace(/\s+/g, " ").trim();
}

const bonesOf = (id: string) => bodyParts[id].body.primitives.filter((p) => p.layer === "bone");
const outlines = () => host.querySelectorAll(".bone-highlight > *").length;
/** Drawn shapes that are NOT part of the highlight pass. */
const nonHighlightShapes = () =>
  [...host.querySelectorAll("polygon, polyline")].filter((n) => !n.closest(".bone-highlight"))
    .length;

/**
 * Type into a controlled React input.
 *
 * Setting `.value` and firing `input` is not enough: React tracks the last
 * value it rendered and discards an event whose value it believes unchanged,
 * so the filter stayed at 66 rows and looked like a broken filter. Going
 * through the prototype's native setter is what makes React see the change.
 */
function type(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("every part has bones to offer", () => {
  it("finds bone primitives on all five parts, so no part gets an empty picker", () => {
    // The premise of the whole feature, and of every sweep below.
    for (const id of Object.keys(bodyParts))
      expect(bonesOf(id).length, `${id} has no bone-layer primitive`).toBeGreaterThan(0);
    // Measured, and the reason the picker has a filter: the chest is an order
    // of magnitude larger than the rest. If these numbers move, the comment in
    // Anatomy.tsx explaining the filter is describing something else.
    expect(bonesOf("chest").length).toBe(66);
    expect(bonesOf("hand").length).toBe(22);
    expect(bonesOf("shoulder").length).toBe(6);
    expect(bonesOf("elbow").length).toBe(5);
    expect(bonesOf("pelvis").length).toBe(5);
  });
});

describe("the default draws no highlight at all", () => {
  it("starts with nothing selected", () => {
    expect(initial.highlightedBones).toEqual([]);
  });

  it("puts no highlight group in the document for any part", () => {
    // Not "the group is empty" — the group is not there. That is what makes
    // the default image untouched by construction rather than by inspection.
    for (const id of Object.keys(bodyParts)) {
      show(Radiograph2D, { bodyId: id, pos: { presetId: bodyParts[id].body.defaults.presetId } });
      expect(host.querySelectorAll(".bone-highlight").length, id).toBe(0);
      expect(outlines(), id).toBe(0);
    }
  });

  it("adds nothing to the image outside its own group", () => {
    // Stated as "the rest of the image is unchanged" rather than as an
    // absolute count. The absolute count is NOT the number of primitives: the
    // chest draws 70 shapes plus the dashed spinous-process midline, which is
    // also a <polyline>, so a count of 71 there is correct and a test
    // asserting 70 was wrong about the component rather than finding a defect.
    for (const id of Object.keys(bodyParts)) {
      const pos = { presetId: bodyParts[id].body.defaults.presetId };
      show(Radiograph2D, { bodyId: id, pos, bones: [] });
      const plain = nonHighlightShapes();
      show(Radiograph2D, { bodyId: id, pos, bones: bonesOf(id).map((p) => p.id) });
      expect(nonHighlightShapes(), id).toBe(plain);
      // Premise: there were shapes to leave alone.
      expect(plain, id).toBeGreaterThanOrEqual(bodyParts[id].body.primitives.length);
    }
  });
});

describe("highlighting draws an outline over the image", () => {
  it("draws one outline per selected bone, on every part", () => {
    for (const id of Object.keys(bodyParts)) {
      const bones = bonesOf(id).slice(0, 3).map((p) => p.id);
      show(Radiograph2D, {
        bodyId: id,
        pos: { presetId: bodyParts[id].body.defaults.presetId },
        bones,
      });
      expect(outlines(), `${id}: ${bones.join(",")}`).toBe(bones.length);
    }
  });

  it("scales from one bone to every bone the part has", () => {
    const all = bonesOf("chest").map((p) => p.id);
    show(Radiograph2D, { bones: [all[0]] });
    expect(outlines()).toBe(1);
    show(Radiograph2D, { bones: all });
    expect(outlines()).toBe(all.length);
    expect(outlines()).toBe(66);
  });

  it("outlines a hull as a polygon and a tube as a polyline", () => {
    // Both kinds of primitive are highlighted, and they are drawn differently:
    // a vertebral body is a closed hull, a rib is a swept tube whose width is
    // its magnified diameter. A pass that handled only one would silently draw
    // nothing for the other, and the count above would still be right if the
    // element were simply absent — so this reads the element NAMES.
    const chest = bodyParts.chest.body;
    const hull = chest.primitives.find((p) => p.kind === "hull" && p.layer === "bone")!;
    const tube = chest.primitives.find((p) => p.kind === "tube" && p.layer === "bone")!;
    expect(hull, "premise: the chest models a bone as a hull").toBeDefined();
    expect(tube, "premise: the chest models a bone as a tube").toBeDefined();

    show(Radiograph2D, { bones: [hull.id] });
    expect(host.querySelectorAll(".bone-highlight > polygon").length).toBe(1);
    expect(host.querySelectorAll(".bone-highlight > polyline").length).toBe(0);

    show(Radiograph2D, { bones: [tube.id] });
    expect(host.querySelectorAll(".bone-highlight > polyline").length).toBe(1);
    expect(host.querySelectorAll(".bone-highlight > polygon").length).toBe(0);
  });

  it("ignores an id the part does not have, rather than drawing a stray shape", () => {
    show(Radiograph2D, { bones: ["not-a-bone", "rib1R"] });
    expect(outlines()).toBe(1);
  });

  it("moves the outline when the patient moves", () => {
    // The outline is the PROJECTED shape, not a decoration pinned to the
    // panel: it has to follow the same projection as the bone underneath.
    const points = () =>
      host.querySelector(".bone-highlight > *")?.getAttribute("points") ?? "";
    show(Radiograph2D, { bones: ["rib1R"], pos: { yawOffset: 0 } });
    const square = points();
    show(Radiograph2D, { bones: ["rib1R"], pos: { yawOffset: 40 } });
    expect(points()).not.toBe(square);
    expect(square.length, "premise: the outline has points at all").toBeGreaterThan(0);
  });
});

describe("highlighting cannot move a measurement", () => {
  it("leaves the measurements card identical with every bone highlighted", () => {
    // Same guarantee as the landmark set and for the same reason:
    // highlightedBones is never passed to computeImage. Swept over the parts
    // and a spread of reachable states.
    const STATES: Partial<PositioningState>[] = [
      {},
      { yawOffset: 15 },
      { lordotic: 20 },
      { crAngle: 20 },
      { gapCm: 20 },
    ];
    let nonEmpty = 0;
    for (const [id, entry] of Object.entries(bodyParts)) {
      const all = bonesOf(id).map((p) => p.id);
      for (const st of STATES) {
        const pos = { presetId: entry.body.defaults.presetId, ...st };
        const plain = show(Measurements, { bodyId: id, pos, bones: [] });
        const lit = show(Measurements, { bodyId: id, pos, bones: all });
        expect(lit, `${id} ${JSON.stringify(st)}`).toBe(plain);
        if (plain.length > 0) nonEmpty++;
      }
    }
    expect(nonEmpty, "nothing was actually compared").toBeGreaterThan(0);
  });
});

describe("the selection is scoped to the part", () => {
  it("is cleared when the body part changes", () => {
    act(() => useStore.setState({ bodyId: "chest", highlightedBones: ["rib1R", "manubrium"] }));
    act(() => useStore.getState().setBody("elbow"));
    expect(useStore.getState().highlightedBones).toEqual([]);
  });

  it("toggles and clears without duplicating entries", () => {
    const s = () => useStore.getState();
    act(() => useStore.setState({ highlightedBones: [] }));
    act(() => s().toggleBone("rib1R"));
    act(() => s().toggleBone("rib2R"));
    expect(s().highlightedBones).toEqual(["rib1R", "rib2R"]);
    act(() => s().toggleBone("rib1R"));
    expect(s().highlightedBones).toEqual(["rib2R"]);
    act(() => s().setHighlightedBones(["a", "b", "a", "b"]));
    expect(s().highlightedBones).toEqual(["a", "b"]);
    act(() => s().setHighlightedBones([]));
    expect(s().highlightedBones).toEqual([]);
  });
});

describe("the picker offers bones and only bones", () => {
  const rows = () =>
    [...host.querySelectorAll(".check-row")].map((n) => (n.textContent ?? "").trim());

  it("lists every bone of the part by name, and no soft tissue or organ", () => {
    for (const [id, entry] of Object.entries(bodyParts)) {
      act(() => useStore.setState({ bodyId: id, highlightedBones: [] }));
      act(() => root.render(createElement(BoneControls)));
      const listed = rows();
      expect(listed.length, `${id}: one row per bone`).toBe(bonesOf(id).length);
      for (const p of bonesOf(id)) expect(listed, `${id}/${p.id}`).toContain(p.name);
      // The negative half: a lung, a heart, a bladder or a soft-tissue
      // envelope must never be offered as a bone. Without this the list could
      // be `primitives` with the filter dropped and every count above would
      // still be satisfiable by a different number.
      for (const p of entry.body.primitives.filter((x) => x.layer !== "bone"))
        expect(listed, `${id}/${p.id} is layer "${p.layer}"`).not.toContain(p.name);
    }
  });

  it("filters the list by name, and the filter is what makes 66 usable", () => {
    act(() => useStore.setState({ bodyId: "chest", highlightedBones: [] }));
    act(() => root.render(createElement(BoneControls)));
    expect(rows().length).toBe(66);

    const search = host.querySelector("input[type=search]") as HTMLInputElement;
    expect(search, "the chest list must offer a filter").not.toBeNull();

    type(search, "rib");
    expect(rows().length, "12 rib pairs").toBe(24);
    type(search, "T7");
    expect(rows().length, "a vertebral body, an arch and a spinous process").toBe(3);
    type(search, "clavicle");
    expect(rows().length).toBe(2);
    type(search, "zzzz");
    expect(rows().length).toBe(0);
    type(search, "");
    expect(rows().length).toBe(66);
  });
});

/**
 * The 3D half, as a text scan, and worth exactly that.
 *
 * Scene3D renders into a WebGL canvas that jsdom has not got, so there is no
 * behavioural route to it from here. This catches the wiring being DELETED. It
 * cannot catch it being wrong, being invisible, or being disabled with
 * `highlighted && false` - the same limit readoutSites.test.ts records about
 * the degenerate-geometry banner, measured there rather than assumed.
 */
describe("the 3D view is wired to the same selection", () => {
  const SOURCES = import.meta.glob("../src/components/**/*", {
    query: "?raw",
    import: "default",
    eager: true,
  }) as Record<string, string>;
  const srcOf = (name: string) =>
    Object.entries(SOURCES).find(([p]) => p.endsWith(name))?.[1];

  it("reached the files it is meant to vouch for", () => {
    expect(srcOf("Scene3D/Scene3D.tsx"), "Scene3D.tsx not in the glob").toBeDefined();
    expect(srcOf("highlight.ts"), "highlight.ts not in the glob").toBeDefined();
  });

  it("reads highlightedBones and uses the shared highlight colour", () => {
    const src = srcOf("Scene3D/Scene3D.tsx")!;
    expect(src).toContain("highlightedBones");
    expect(src).toContain("BONE_HIGHLIGHT");
  });

  it("keeps one hue for both views, so the two cannot drift apart", () => {
    // Both renderers import the same module rather than carrying their own
    // literal. A second copy of a colour is invisible until one is edited.
    for (const name of ["Scene3D/Scene3D.tsx", "Radiograph2D/Radiograph2D.tsx"]) {
      const src = srcOf(name)!;
      expect(src, name).toContain('from "../highlight"');
      expect(src, `${name}: hard-coded highlight colour`).not.toMatch(/#35d07f|#2fbf71/i);
    }
  });
});
