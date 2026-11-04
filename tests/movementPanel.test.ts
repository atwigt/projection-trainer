// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Radiograph2D } from "../src/components/Radiograph2D/Radiograph2D";
import {
  HEADING_CHAR_ADVANCE,
  MOVE_PANEL_BASE,
  ROW_CHAR_ADVANCE,
  SCALE_BAR,
  movementPanelBottomCm,
  movementPanelLayout,
  scaleBarBand,
} from "../src/components/Radiograph2D/movementPanelLayout";
import { bodyParts } from "../src/data/bodyParts";
import type { PositioningState } from "../src/data/types";
import { computeImage } from "../src/geometry/image";
import { MIN_VISIBLE_MOVEMENT_CM, MOVEMENT_HEADING, landmarkMovements, movementFigure } from "../src/geometry/movement";
import { UNIT_CHOICES, expandLengths, formatLength, type Units } from "../src/geometry/units";
import { useStore } from "../src/state/store";

/**
 * THE MOVEMENT PANEL STAYS ON THE RECEPTOR, ON EVERY PART.
 *
 * WHAT WENT WRONG AND WHY NOTHING CAUGHT IT. The panel carried a literal
 * `width={24}`, written when the chest was the only body part. The SVG
 * viewBox IS the receptor, so on the 18 cm elbow and hand films the panel ran
 * 6.6 cm past the edge and its text was CLIPPED: the heading rendered as
 * "Movement on the image, not through the" and a hand row as "Right 5th
 * metacarpophalangeal (MCP)" with no figure at all.
 *
 * `movement.ts` states the rule that a figure must never be printed without
 * `MOVEMENT_HEADING`, because an image displacement read as a distance
 * travelled is wrong by a factor of five. tests/movement.test.ts asserts that
 * pairing and PASSED throughout — both nodes existed in the DOM, and neither
 * was readable. That is the hole this file is for: a DOM assertion cannot see
 * a clipped glyph.
 *
 * WHAT THIS FILE CAN AND CANNOT CLAIM, stated because the difference decides
 * how much the green below is worth. jsdom has NO text metrics — every
 * `getBBox` is zero — so nothing here measures a glyph. What it checks is the
 * SIZING MODEL: that `movementPanelLayout` keeps the estimated text inside
 * the receptor for every part the registry carries, and that the component
 * draws what the model says. The estimate is calibrated to err wide, and the
 * glyphs themselves were measured in Chrome with real `getBBox` over all five
 * parts and all three unit settings — 0 of 15 off the film, against 6 of 15
 * before. That browser run is the evidence about glyphs; this file is the
 * guard that keeps the model honest as parts are added.
 *
 * IT IS KEYED TO THE REGISTRY, NOT TO TODAY'S FIVE PARTS. Every case below
 * iterates `bodyParts`, so a sixth part with a small receptor or a longer
 * landmark name reds this without anybody remembering to add a case.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ALL_UNITS: Units[] = UNIT_CHOICES.map((c) => c.id);
const PART_IDS = Object.keys(bodyParts);
const initial = useStore.getState();

/** Positioning states reachable with the sliders, per part. */
const SWEEP: Partial<PositioningState>[] = [
  {},
  { yawOffset: 25 },
  { yawOffset: -60 },
  { yawOffset: 60 },
  { lordotic: 40, tilt: -30 },
  { crAngle: 40, gapCm: 30 },
];

/**
 * Every movement row the app can actually draw for `partId` in `units`, taken
 * from REAL projections at reachable positions rather than from a worst-case
 * string somebody invented. The reference is the part's default pose, which
 * is what the Trail toggle sets.
 */
function reachableRows(partId: string, units: Units): string[] {
  const entry = bodyParts[partId];
  const b = entry.body;
  const base: PositioningState = {
    presetId: b.defaults.presetId,
    yawOffset: 0,
    lordotic: 0,
    tilt: 0,
    crAngle: 0,
    sidCm: b.defaults.sidCm,
    gapCm: b.defaults.gapCm,
    beam: "divergent",
  };
  const ref = computeImage(b, base);
  // Which landmarks get an arrow: the scenario's focus list when one is open,
  // the part's ray landmarks otherwise. Exactly the component's rule.
  const sets: readonly (readonly string[])[] = [
    b.rayLandmarks,
    ...entry.scenarios.map((s) => s.focus ?? b.rayLandmarks),
  ];
  const rows: string[] = [];
  for (const preset of b.presets)
    for (const st of SWEEP) {
      const now = computeImage(b, { ...base, presetId: preset.id, ...st });
      for (const ids of sets)
        for (const m of landmarkMovements(
          ids.filter((id) => b.landmarks.find((l) => l.id === id)?.hidden !== true),
          now,
          ref,
        )) {
          if (m.imageCm < MIN_VISIBLE_MOVEMENT_CM) continue;
          const lm = b.landmarks.find((l) => l.id === m.id)!;
          rows.push(`${lm.label}: ${expandLengths(movementFigure(m), units)}`);
        }
    }
  return rows;
}

/** The longest row by the layout module's own estimate. */
const widestRow = (rows: string[]) =>
  rows.reduce((a, r) => (r.length > a.length ? r : a), "");

describe("the sweep reaches what it claims to", () => {
  it("covers every registered part, and the registry is not empty", () => {
    expect(PART_IDS.length).toBeGreaterThan(0);
    expect(PART_IDS).toContain("chest");
    for (const id of PART_IDS) expect(bodyParts[id].body.ir.widthCm).toBeGreaterThan(0);
  });

  it("produces real rows for every part, in every unit", () => {
    // A sizing check fed an empty row list proves nothing and reads exactly
    // like a clean result.
    for (const id of PART_IDS)
      for (const u of ALL_UNITS) {
        const rows = reachableRows(id, u);
        expect(rows.length, `${id}/${u}: no reachable movement rows`).toBeGreaterThan(0);
        expect(widestRow(rows).length, `${id}/${u}: rows are suspiciously short`).toBeGreaterThan(10);
      }
  });

  it("includes at least one part that has to shrink, and one that must not", () => {
    // Without both, every assertion below could be passing on a mechanism
    // that never engages.
    const scales = PART_IDS.map((id) => {
      const rows = reachableRows(id, "both");
      return movementPanelLayout(bodyParts[id].body.ir.widthCm, MOVEMENT_HEADING, rows).scale;
    });
    expect(scales.some((s) => s < 1), "no part exercises the shrink path").toBe(true);
    expect(scales.some((s) => s === 1), "no part exercises the untouched path").toBe(true);
  });
});

describe("every line stays inside the receptor, on every part and unit", () => {
  it("the panel and its longest line are on the film", () => {
    for (const id of PART_IDS) {
      const W = bodyParts[id].body.ir.widthCm;
      const right = W / 2;
      for (const u of ALL_UNITS) {
        const rows = reachableRows(id, u);
        const L = movementPanelLayout(W, MOVEMENT_HEADING, rows);
        expect(L.xCm, `${id}/${u}: panel starts off the film`).toBeGreaterThanOrEqual(-right);
        expect(L.xCm + L.widthCm, `${id}/${u}: panel ends off the film`).toBeLessThanOrEqual(right);
        expect(L.textRightCm, `${id}/${u}: text ends off the film`).toBeLessThanOrEqual(right);
      }
    }
  });

  it("stays on its own dark backing, measured rather than padded", () => {
    // The OTHER half, and it asks a different question with a different
    // instrument. `textRightCm` above uses the module's padded advances,
    // which exist to make the RECEPTOR decision err wide; against them the
    // chest's longest `both` row appears to overrun its backing by 0.4 cm.
    // Measured, it does not — real glyphs at their widest observed advance
    // put that row at 22.61 cm against 23.00 available.
    //
    // So this re-asks it at the measured maxima, which is the question a
    // reader actually experiences: is the text over the dark panel, or over
    // the anatomy? It reds when a part is added whose rows genuinely do not
    // fit, which is the point at which somebody must choose between a wider
    // panel and smaller text. Neither is pre-empted here.
    const MEASURED_HEADING = 0.57;
    const MEASURED_ROW = 0.5410;
    for (const id of PART_IDS) {
      const W = bodyParts[id].body.ir.widthCm;
      for (const u of ALL_UNITS) {
        const rows = reachableRows(id, u);
        const L = movementPanelLayout(W, MOVEMENT_HEADING, rows);
        const realWidest = Math.max(
          MOVEMENT_HEADING.length * L.headingFontCm * MEASURED_HEADING,
          ...rows.map((r) => r.length * L.fontCm * MEASURED_ROW),
        );
        const usable = L.widthCm - MOVE_PANEL_BASE.textInsetCm - MOVE_PANEL_BASE.rightPadCm;
        expect(
          realWidest,
          `${id}/${u}: real glyphs overrun the panel backing by ${(realWidest - usable).toFixed(2)} cm`,
        ).toBeLessThanOrEqual(usable);
      }
    }
  });

  it("stays legible: no part's text is far smaller, on screen, than the chest's", () => {
    // A size in image cm is a FRACTION OF THE RECEPTOR, not a size on screen,
    // so the comparable quantity is font ÷ receptor width. Measured in Chrome:
    // before this change the hand drew its rows at 17.8 screen px against the
    // chest's 8.8 — small parts were TWICE the size, not half. After it, the
    // worst case is the hand in `both` at 7.3 px, which is 0.83 of the chest.
    //
    // The floor is 0.60 of the reference, which the worst real case clears
    // with room. It is here so that a part needing text 40% smaller than the
    // class's own reds instead of shipping unreadable.
    const REFERENCE_SHORT_CM = 35; // the trunk receptor the app sizes against
    const reference = MOVE_PANEL_BASE.fontCm / REFERENCE_SHORT_CM;
    const FLOOR = 0.6;
    for (const id of PART_IDS)
      for (const u of ALL_UNITS) {
        const W = bodyParts[id].body.ir.widthCm;
        const L = movementPanelLayout(W, MOVEMENT_HEADING, reachableRows(id, u));
        const ratio = L.fontCm / W / reference;
        expect(ratio, `${id}/${u}: text is ${(ratio * 100).toFixed(0)}% of the reference size`)
          .toBeGreaterThanOrEqual(FLOOR);
      }
  });
});

describe("the panel never lands on the scale bar", () => {
  // FOUND BY LOOKING, with every horizontal measurement already passing. The
  // panel and the bar sit in opposite bottom corners and never met on the
  // 35 cm chest film; on the 18 cm hand film the panel reaches most of the
  // way across and the bottom row was drawn straight through "5 cm at IR".
  // An extent check against the receptor cannot see two things sharing a
  // space INSIDE it, which is why this is its own property.
  const caption = (u: Units) => `${formatLength(SCALE_BAR.lengthCm, "cm", u, 0)} at IR`;

  it("clears the bar's band on every part and unit", () => {
    for (const id of PART_IDS) {
      const b = bodyParts[id].body;
      for (const u of ALL_UNITS) {
        const L = movementPanelLayout(b.ir.widthCm, MOVEMENT_HEADING, reachableRows(id, u));
        const bar = scaleBarBand(b.ir.widthCm, b.ir.heightCm, caption(u));
        const natural = b.ir.heightCm / 2 - 1.0;
        const bottom = movementPanelBottomCm(natural, L.xCm + L.widthCm, bar);
        const overlapsHorizontally = L.xCm + L.widthCm > bar.leftCm;
        if (overlapsHorizontally)
          expect(bottom, `${id}/${u}: panel bottom is inside the scale bar's band`)
            .toBeLessThanOrEqual(bar.topCm);
        else
          expect(bottom, `${id}/${u}: lifted when it did not need to be`).toBe(natural);
      }
    }
  });

  it("exercises both branches, so neither is asserted blind", () => {
    const seen = new Set<boolean>();
    for (const id of PART_IDS) {
      const b = bodyParts[id].body;
      for (const u of ALL_UNITS) {
        const L = movementPanelLayout(b.ir.widthCm, MOVEMENT_HEADING, reachableRows(id, u));
        seen.add(L.xCm + L.widthCm > scaleBarBand(b.ir.widthCm, b.ir.heightCm, caption(u)).leftCm);
      }
    }
    expect([...seen].sort(), "registry must contain a part that clashes and one that does not")
      .toEqual([false, true]);
  });
});

describe("the parts that already fitted are untouched", () => {
  it("the chest keeps its width, its fonts and its spacing exactly", () => {
    // The class is on the chest. This is the arithmetic half - the rendered
    // half was proved by diffing the built app's panel geometry against
    // cbf0c67 in Chrome, where all three unit settings came out identical
    // glyph for glyph.
    const W = bodyParts.chest.body.ir.widthCm;
    for (const u of ALL_UNITS) {
      const L = movementPanelLayout(W, MOVEMENT_HEADING, reachableRows("chest", u));
      expect(L.scale, `chest/${u}`).toBe(1);
      expect(L.widthCm, `chest/${u}`).toBe(MOVE_PANEL_BASE.minWidthCm);
      expect(L.fontCm).toBe(MOVE_PANEL_BASE.fontCm);
      expect(L.headingFontCm).toBe(MOVE_PANEL_BASE.headingFontCm);
      expect(L.headCm).toBe(MOVE_PANEL_BASE.headCm);
      expect(L.rowCm).toBe(MOVE_PANEL_BASE.rowCm);
      expect(L.padCm).toBe(MOVE_PANEL_BASE.padCm);
      expect(L.xCm).toBe(-W / 2 + MOVE_PANEL_BASE.insetCm);
    }
  });

  it("never scales text UP, however much room there is", () => {
    // The other direction. A part with a huge receptor and one short row has
    // room to spare, and growing into it would change a drawing nobody asked
    // to change.
    const L = movementPanelLayout(200, MOVEMENT_HEADING, ["R: 1.0 cm"]);
    expect(L.scale).toBe(1);
    expect(L.fontCm).toBe(MOVE_PANEL_BASE.fontCm);
  });
});

describe("the estimate errs wide, which is what the model rests on", () => {
  it("keeps the advances above what the browser measured", () => {
    // Provenance, not arithmetic: these two numbers came out of
    // .scratch/flashcard-verify/panel.mjs driving the built bundle over all
    // five parts and all three units, reading getBBox on every glyph. If
    // somebody trims the constants to make text bigger, this says what they
    // are trading away.
    const MEASURED_MAX_HEADING = 0.57; // fontWeight 600, n = 15
    const MEASURED_MAX_ROW = 0.5410; // normal weight, n = 33
    expect(HEADING_CHAR_ADVANCE).toBeGreaterThan(MEASURED_MAX_HEADING);
    expect(ROW_CHAR_ADVANCE).toBeGreaterThan(MEASURED_MAX_ROW);
    // The heading is bold and bold is wider. A single shared constant is the
    // bug this replaced.
    expect(HEADING_CHAR_ADVANCE).toBeGreaterThan(ROW_CHAR_ADVANCE);
  });
});

describe("the component draws what the model says", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  /** Render `partId` with the trail on, so the panel is drawn. */
  const render = (partId: string, units: Units) => {
    const b = bodyParts[partId].body;
    const base: PositioningState = {
      ...initial.pos,
      presetId: b.defaults.presetId,
      sidCm: b.defaults.sidCm,
      gapCm: b.defaults.gapCm,
      yawOffset: 0,
      lordotic: 0,
      tilt: 0,
      crAngle: 0,
    };
    act(() =>
      useStore.setState({
        bodyId: partId,
        pos: { ...base, yawOffset: 25 },
        reference: base,
        hiddenLandmarks: [],
        highlightedBones: [],
        focus: null,
        units,
      }),
    );
    act(() => root.render(createElement(Radiograph2D)));
    const head = [...host.querySelectorAll("text")].find((t) =>
      (t.textContent ?? "").startsWith(MOVEMENT_HEADING),
    );
    return head ? (head.parentElement as unknown as SVGGElement) : null;
  };

  it("emits the model's width, x and font sizes rather than its own numbers", () => {
    // The SIDE_POLICY shape: the expectation comes from the module, the
    // actual comes out of a rendered DOM. A component that drifted back to a
    // literal would pass every assertion above and fail here.
    let checked = 0;
    for (const id of PART_IDS)
      for (const u of ALL_UNITS) {
        const g = render(id, u);
        expect(g, `${id}/${u}: no movement panel rendered`).not.toBeNull();
        const rows = [...g!.querySelectorAll("text")]
          .map((t) => (t.textContent ?? "").trim())
          .filter((t) => !t.startsWith(MOVEMENT_HEADING));
        const L = movementPanelLayout(bodyParts[id].body.ir.widthCm, MOVEMENT_HEADING, rows);
        const rect = g!.querySelector("rect")!;
        expect(Number(rect.getAttribute("width")), `${id}/${u} width`).toBeCloseTo(L.widthCm, 9);
        expect(Number(rect.getAttribute("x")), `${id}/${u} x`).toBeCloseTo(L.xCm, 9);
        expect(Number(g!.getAttribute("font-size")), `${id}/${u} row font`).toBeCloseTo(L.fontCm, 9);
        const headEl = [...g!.querySelectorAll("text")].find((t) =>
          (t.textContent ?? "").startsWith(MOVEMENT_HEADING),
        )!;
        expect(Number(headEl.getAttribute("font-size")), `${id}/${u} heading font`).toBeCloseTo(
          L.headingFontCm,
          9,
        );
        checked++;
      }
    expect(checked, "premise: every part/unit pair was rendered").toBe(
      PART_IDS.length * ALL_UNITS.length,
    );
  });
});
