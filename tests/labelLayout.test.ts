import { describe, expect, it } from "vitest";
import { bodyParts } from "../src/data/bodyParts";
import type { Landmark, PositioningState } from "../src/data/types";
import { computeImage } from "../src/geometry/image";
import {
  type Box,
  LABEL_ASCENT,
  LABEL_CHAR_ADVANCE,
  LABEL_DESCENT,
  LABEL_WIDTH_PAD,
  type LabelRequest,
  boxesOverlap,
  boxInside,
  fixedFurniture,
  labelWidthCm,
  placeLabels,
  sideOffset,
} from "../src/components/Radiograph2D/labelLayout";
import { SCALE_BAR, scaleBarBand } from "../src/components/Radiograph2D/movementPanelLayout";
import { formatLength } from "../src/geometry/units";

/**
 * TWO LANDMARK LABELS NEVER SHARE A SPACE, AND NONE IS DRAWN OFF THE FILM.
 *
 * WHAT WENT WRONG. Every label carried a side and a lift chosen by looking at
 * one projected configuration. Projection moves the points and the offsets did
 * not move with them, so labels that read correctly at neutral collided as
 * soon as a slider moved: `1st MCP` and `2nd MCP` printing as `2nd MCPMCP`,
 * `L crest` over `L fem head`, `Hum head` over `Acromion`, `Rad head` over
 * `Humero-ulnar`. The suite was entirely green through all of it, and so was
 * the suite on `main`, where 65 of the chest's 136 reachable states had the
 * same defect on the site the class is using.
 *
 * WHAT THIS FILE CAN AND CANNOT CLAIM, stated because the difference is the
 * whole value of the green below.
 *
 * It checks the RULE, over the state space, under an ESTIMATED text box. It
 * does not measure a glyph and cannot: jsdom has no text metrics, so every
 * `getBBox` in this repo is zero. A green here means `placeLabels` resolves
 * every reachable arrangement of ESTIMATED boxes; it does not by itself mean
 * real letters do not touch.
 *
 * The thing that means real letters do not touch is tools/labelSweep.mjs,
 * which drives the built app in Chrome and compares `getBoundingClientRect`
 * boxes in one coordinate space. Measured there over 323 states: before,
 * 138 drew a label over another label, 19 drew one over the scale bar or an
 * edge marker, and 92 ran a label off the film; after, 0, 0 and 0.
 *
 * The seam between the two is the box estimate, so the first case below pins
 * it against those browser measurements, and the second asserts that every
 * label the registry can draw is in that measured set. Add a part with a new
 * label and the second case reds, which is the prompt to go and measure
 * rather than to trust a model calibrated on somebody else's strings.
 */

/**
 * Width of each label the five registered parts draw, divided by its font
 * size, measured in Chrome with `getBoundingClientRect` at both font sizes
 * the app uses. These include the 0.25 * fontCm paint-order stroke, because
 * that is painted and a student can see it.
 *
 * Produced by tools/labelSweep.mjs --metrics, not typed in by hand.
 */
const MEASURED_WIDTH_PER_FONT_CM: ReadonlyMap<string, number> = new Map([
  ["1st MCP", 4.2728],
  ["2nd MCP", 4.7138],
  ["3rd MCP", 4.5297],
  ["4th MCP", 4.518],
  ["5th MCP", 4.4945],
  ["AC", 1.493],
  ["Acromion", 5.002],
  ["Card apex", 5.3208],
  ["Carpus", 3.771],
  ["Coracoid", 4.7493],
  ["Glenoid", 4.0422],
  ["Hum head", 5.303],
  ["Humero-ulnar", 7.3539],
  ["Inf angle", 4.6251],
  ["JN", 1.4192],
  ["L apex", 3.4346],
  ["L ASIS", 3.4301],
  ["L crest", 3.6493],
  ["L fem head", 5.8157],
  ["L GT", 2.409],
  ["L SC", 2.4064],
  ["Lat epi", 3.6024],
  ["Med epi", 4.1678],
  ["Olecranon", 5.4114],
  ["R apex", 3.5287],
  ["R ASIS", 3.5251],
  ["R clav", 3.1739],
  ["R crest", 3.7428],
  ["R fem head", 5.9107],
  ["R GT", 2.5039],
  ["R SC", 2.5017],
  ["Rad head", 4.903],
  ["SC", 1.4755],
  ["Symph", 3.6054],
  ["T2 SP", 3.0689],
  ["T7 SP", 3.0315],
  ["Xiph", 2.3979],
]);

/**
 * PREDICTED, NOT MEASURED: the foot's labels, until somebody runs
 * tools/labelSweep.mjs --metrics in Chrome and moves real rows into the map
 * above (then delete this one). There was no Chrome where the foot was built.
 *
 * How they were predicted: each string's advance width in Liberation Sans
 * Bold (metric-compatible with Arial), fitted against the 37 measured rows
 * above as measured = 1.125 * advance - 0.110. The fit's worst miss on those
 * 37 is 0.14, and that is added to every value here, so each is the fit plus
 * its largest error. The estimate is checked against these exactly as it is
 * against the measured rows.
 */
const PREDICTED_WIDTH_PER_FONT_CM: ReadonlyMap<string, number> = new Map([
  ["3rd MT base", 6.583],
  ["5th MT tuberosity", 9.395],
  ["Calc tuberosity", 8.146],
  ["Cuboid", 3.892],
  ["Med cuneiform", 8.02],
  ["Navicular", 5.083],
  ["Talar head", 5.646],
]);

/** Every label width the cases below check: measured, then the predicted ones. */
const KNOWN_WIDTH_PER_FONT_CM: ReadonlyMap<string, number> = new Map([
  ...MEASURED_WIDTH_PER_FONT_CM,
  ...PREDICTED_WIDTH_PER_FONT_CM,
]);

const PART_IDS = Object.keys(bodyParts);
const TRUNK_RECEPTOR_SHORT_CM = 35;
const labelFontCm = (shortCm: number) => Math.min(shortCm, TRUNK_RECEPTOR_SHORT_CM) / TRUNK_RECEPTOR_SHORT_CM;

/**
 * The corners of the four positioning controls, at the limits the UI actually
 * offers (src/components/Controls/Controls.tsx: rotation +-60, lordotic
 * -30..40, tilt +-30, central ray +-40), plus every midpoint of each axis on
 * its own. The extremes are where the defect lived; the midpoints are there
 * so a collision that only appears part-way is not missed by a check that
 * only ever visits the ends.
 */
const CORNERS: { yawOffset: number; lordotic: number; tilt: number; crAngle: number }[] = [];
for (const yawOffset of [-60, -30, 0, 30, 60])
  for (const lordotic of [-30, 0, 20, 40])
    for (const tilt of [-30, 0, 30])
      for (const crAngle of [-40, 0, 40]) CORNERS.push({ yawOffset, lordotic, tilt, crAngle });

/** The labelled landmarks of a part, in the order the component draws them. */
const labelledOf = (landmarks: readonly Landmark[]) => landmarks.filter((lm) => !lm.hidden);

function requestsFor(partId: string, pos: PositioningState): { reqs: LabelRequest[]; reserved: Box[]; receptor: Box; fontCm: number } {
  const b = bodyParts[partId].body;
  const img = computeImage(b, pos);
  const W = b.ir.widthCm;
  const H = b.ir.heightCm;
  // `units` only reaches the labels through the scale-bar caption's width, so
  // the widest caption is the one that reserves the most space.
  const barCaption = `${formatLength(SCALE_BAR.lengthCm, "cm", "both", 0)} at IR`;
  const bar = scaleBarBand(W, H, barCaption);
  return {
    receptor: { x0: -W / 2, x1: W / 2, y0: -H / 2, y1: H / 2 },
    fontCm: labelFontCm(Math.min(W, H)),
    reserved: fixedFurniture({
      receptorWidthCm: W,
      receptorHeightCm: H,
      scaleBarLeftCm: bar.leftCm,
      scaleBarTopCm: bar.topCm,
      scaleBarCentreCm: W / 2 - SCALE_BAR.insetCm - SCALE_BAR.lengthCm / 2,
      hasLateralMarker: !!img.markers.lateralSide,
    }),
    reqs: labelledOf(b.landmarks).map((lm) => {
      const q = img.landmarks[lm.id].display;
      return {
        id: lm.id,
        text: lm.short,
        at: [q[0], -q[1]] as const,
        declaredSide: lm.labelSide,
        declaredLift: lm.labelDy ?? 0,
      };
    }),
  };
}

describe("the box estimate is the one that was measured", () => {
  it("bounds every label the registered parts draw, and is not wildly loose", () => {
    const ratios: { text: string; ratio: number }[] = [];
    for (const [text, measuredPerFont] of KNOWN_WIDTH_PER_FONT_CM) {
      // Checked at both font sizes the app uses, because the estimate is
      // linear in fontCm and the measurement was taken at both.
      for (const fontCm of [1, 18 / 35]) {
        const est = labelWidthCm(text, fontCm);
        const measured = measuredPerFont * fontCm;
        expect(est, `${text} at fontCm ${fontCm}: estimate must not be narrower than the glyphs`).toBeGreaterThanOrEqual(measured);
        ratios.push({ text, ratio: est / measured });
      }
    }
    const worst = ratios.reduce((a, b) => (b.ratio > a.ratio ? b : a));
    // 1.35 is just above the 1.322 this two-parameter model cannot beat while
    // still bounding `Hum head`. It is here to catch the constants drifting
    // upward: a much wider estimate would move labels that fit, which is the
    // cost the tightening of this file was about.
    expect(worst.ratio, `widest over-estimate is ${worst.text} at ${worst.ratio.toFixed(3)}`).toBeLessThan(1.35);
  });

  it("covers every label string the registry can draw", () => {
    // THE PREMISE OF THE CASE ABOVE. It bounds the strings somebody measured;
    // without this, adding a part would leave its labels unmeasured and the
    // suite would still be green. A red here is not a regression - it is the
    // instruction to run `tools/labelSweep.mjs --metrics` and paste the rows.
    const missing: string[] = [];
    for (const id of PART_IDS)
      for (const lm of labelledOf(bodyParts[id].body.landmarks))
        if (!KNOWN_WIDTH_PER_FONT_CM.has(lm.short)) missing.push(`${id}:${lm.short}`);
    expect(missing, "labels with no measured width - re-run tools/labelSweep.mjs --metrics").toEqual([]);
  });

  it("pins the four constants the model is made of", () => {
    // Asserting a literal proves nothing about behaviour on its own; what
    // these are for is the DIRECTION of a future edit. Narrowing any of them
    // silently re-admits overlaps, so each is pinned against the measurement
    // that set it rather than against the number that happens to be here.
    expect(LABEL_CHAR_ADVANCE).toBeGreaterThanOrEqual(0.5775);
    expect(LABEL_WIDTH_PAD).toBeGreaterThanOrEqual(0.72);
    expect(LABEL_ASCENT).toBeGreaterThanOrEqual(1.0041);
    expect(LABEL_DESCENT).toBeGreaterThanOrEqual(0.2491);
  });
});

describe("no two labels share a space, on any part, in any reachable state", () => {
  // KEYED TO THE REGISTRY, NOT TO TODAY'S FIVE PARTS. A sixth part is swept
  // by this without anybody remembering to add a case.
  for (const partId of PART_IDS) {
    const b = bodyParts[partId].body;
    for (const preset of b.presets) {
      it(`${partId} / ${preset.name}: ${CORNERS.length} states, no overlap and nothing off the film`, () => {
        const failures: string[] = [];
        let statesChecked = 0;
        let labelsPlaced = 0;
        for (const c of CORNERS) {
          const pos: PositioningState = {
            presetId: preset.id,
            yawOffset: c.yawOffset,
            lordotic: c.lordotic,
            tilt: c.tilt,
            crAngle: c.crAngle,
            sidCm: 100,
            gapCm: 0,
            beam: "divergent",
          };
          const { reqs, reserved, receptor, fontCm } = requestsFor(partId, pos);
          const layout = placeLabels(reqs, { receptor, fontCm, reserved });
          statesChecked++;

          const tag = `${partId}/${preset.id} r${c.yawOffset} l${c.lordotic} t${c.tilt} cr${c.crAngle}`;
          if (layout.unplaced.length) failures.push(`${tag}: could not place ${layout.unplaced.join(",")}`);

          // Only the labels whose DOT is on the film are drawn at all - the
          // whole image group is clipped to the receptor - so those are the
          // ones that can be seen to overlap or to run off the edge.
          const visible = reqs
            .filter((r) => boxInside({ x0: r.at[0], x1: r.at[0], y0: r.at[1], y1: r.at[1] }, receptor))
            .map((r) => ({ r, p: layout.byId.get(r.id)! }));
          labelsPlaced += visible.length;

          for (const { r, p } of visible)
            if (!boxInside(p.box, receptor)) failures.push(`${tag}: "${r.text}" off the film`);
          for (let i = 0; i < visible.length; i++) {
            for (let j = i + 1; j < visible.length; j++)
              if (boxesOverlap(visible[i].p.box, visible[j].p.box))
                failures.push(`${tag}: "${visible[i].r.text}" over "${visible[j].r.text}"`);
            for (const res of reserved)
              if (boxesOverlap(visible[i].p.box, res)) failures.push(`${tag}: "${visible[i].r.text}" over fixed furniture`);
          }
        }
        // ASSERT THE PREMISE. A sweep that placed no label reports no
        // overlap, and that reads exactly like a pass.
        expect(statesChecked).toBe(CORNERS.length);
        expect(labelsPlaced, `${partId}/${preset.id} drew no label in any state`).toBeGreaterThan(0);
        expect(failures.slice(0, 20)).toEqual([]);
      });
    }
  }
});

describe("an arrangement that was already correct is left alone", () => {
  it("gives every label exactly its declared offset when nothing collides", () => {
    // THE PROPERTY THAT MAKES THIS FIX SAFE TO SHIP TO A CLASS. Proposal zero
    // is the declared placement, so a render with no collision comes out
    // unchanged by construction. Measured in the browser as well: of the 19
    // presets at neutral, the 6 that collided are now clear and the other 13
    // are byte-identical.
    const fontCm = 1;
    const reqs: LabelRequest[] = [
      { id: "a", text: "R SC", at: [-10, -10], declaredSide: "left", declaredLift: 0 },
      { id: "b", text: "L SC", at: [10, -10], declaredSide: "right", declaredLift: 0 },
      { id: "c", text: "Xiph", at: [0, 8], declaredSide: "below", declaredLift: 0 },
      { id: "d", text: "JN", at: [0, -2], declaredSide: "above", declaredLift: 1.6 },
    ];
    const layout = placeLabels(reqs, { receptor: { x0: -17.5, x1: 17.5, y0: -21.5, y1: 21.5 }, fontCm });
    expect(layout.unplaced).toEqual([]);
    for (const r of reqs) {
      const want = sideOffset(r.declaredSide!, r.declaredLift, fontCm);
      const got = layout.byId.get(r.id)!;
      expect({ id: r.id, dx: got.dx, dy: got.dy, anchor: got.anchor }).toEqual({ id: r.id, ...want });
    }
  });

  it("moves a label when, and only when, it would otherwise be unreadable", () => {
    // The negative control for the case above: the SAME two labels, moved on
    // top of each other. If the resolver did nothing this would pass the
    // "declared offset" test and fail here, and vice versa - neither case
    // alone can tell a working resolver from an inert one.
    const fontCm = 1;
    const reqs: LabelRequest[] = [
      { id: "a", text: "Hum head", at: [2, 0], declaredSide: "right", declaredLift: 0 },
      { id: "b", text: "Acromion", at: [2, 0.2], declaredSide: "right", declaredLift: 0 },
    ];
    const layout = placeLabels(reqs, { receptor: { x0: -21.5, x1: 21.5, y0: -17.5, y1: 17.5 }, fontCm });
    expect(layout.unplaced).toEqual([]);
    const a = layout.byId.get("a")!;
    const b = layout.byId.get("b")!;
    // The first keeps its place; the second is the one that moves.
    expect({ dx: a.dx, dy: a.dy }).toEqual({ dx: sideOffset("right", 0, fontCm).dx, dy: sideOffset("right", 0, fontCm).dy });
    expect({ dx: b.dx, dy: b.dy }).not.toEqual({ dx: a.dx, dy: a.dy });
    expect(boxesOverlap(a.box, b.box)).toBe(false);
  });

  it("steps off reserved furniture rather than onto it", () => {
    const fontCm = 1;
    const reqs: LabelRequest[] = [{ id: "a", text: "R clav", at: [0, 0], declaredSide: "right", declaredLift: 0 }];
    const furniture: Box = { x0: 0, x1: 8, y0: -2, y1: 2 };
    const bare = placeLabels(reqs, { receptor: { x0: -17.5, x1: 17.5, y0: -21.5, y1: 21.5 }, fontCm });
    const withFurniture = placeLabels(reqs, { receptor: { x0: -17.5, x1: 17.5, y0: -21.5, y1: 21.5 }, fontCm, reserved: [furniture] });
    // The control that makes the second assertion mean something: with no
    // furniture the declared placement IS on that rectangle, so the move
    // below is caused by the reservation and not by something else.
    expect(boxesOverlap(bare.byId.get("a")!.box, furniture)).toBe(true);
    expect(boxesOverlap(withFurniture.byId.get("a")!.box, furniture)).toBe(false);
    expect(withFurniture.unplaced).toEqual([]);
  });
});

describe("it cannot fail quietly", () => {
  it("reports a label it could not place instead of drawing it anyway", () => {
    // `unplaced` is the only way this module can say it gave up, and the
    // state-space check above asserts it stays empty. A flag nobody has
    // watched go non-empty is decoration, so here is the case that fills it:
    // a receptor far too small to hold the text at all.
    const fontCm = 1;
    const layout = placeLabels(
      [{ id: "a", text: "Humero-ulnar", at: [0, 0], declaredSide: "right", declaredLift: 0 }],
      { receptor: { x0: -2, x1: 2, y0: -2, y1: 2 }, fontCm },
    );
    expect(layout.unplaced).toEqual(["a"]);
    // And it still returns a placement, so the label is drawn where it always
    // was rather than vanishing.
    expect(layout.byId.get("a")!.fitted).toBe(false);
    expect(layout.byId.get("a")).toBeDefined();
  });

  it("takes the least-bad placement when every one of them is bad", () => {
    // THE REAL CASE THIS EXISTS FOR. With the trail on, the chest's xiphoid
    // can project inside the movement panel; then every proposal lands on the
    // panel, on another label, or off the film. Falling back to proposal zero
    // meant falling back to whichever of those it happened to be, and it put
    // `Xiph` across the row reading "T2 spinous process tip: 6.6 cm".
    //
    // Modelled as two reserved slabs with a gap between them narrower than
    // the label, deep enough that no vertical nudge can clear them. Every
    // proposal overlaps something, so there is no clear answer at all - but
    // the ones centred in the gap overlap LESS than the ones hugging a slab,
    // and that difference is what this asserts.
    const fontCm = 1;
    const receptor: Box = { x0: -17.5, x1: 17.5, y0: -21.5, y1: 21.5 };
    const slabs: Box[] = [
      { x0: -17.5, x1: -0.5, y0: -10, y1: 10 },
      { x0: 0.5, x1: 17.5, y0: -10, y1: 10 },
    ];
    const overlapArea = (b: Box) =>
      slabs.reduce((sum, s) => {
        const w = Math.min(b.x1, s.x1) - Math.max(b.x0, s.x0);
        const h = Math.min(b.y1, s.y1) - Math.max(b.y0, s.y0);
        return sum + (w > 0 && h > 0 ? w * h : 0);
      }, 0);

    const layout = placeLabels(
      [{ id: "x", text: "Xiph", at: [0, 0], declaredSide: "left", declaredLift: 0 }],
      { receptor, fontCm, reserved: slabs },
    );
    const p = layout.byId.get("x")!;

    // It says so rather than looking fine.
    expect(layout.unplaced).toEqual(["x"]);
    expect(p.fitted).toBe(false);

    // THE CONTROL. Proposal zero is the declared placement; work out its box
    // independently of the resolver and show the chosen one overlaps strictly
    // less. Without this the assertion above passes for an inert resolver
    // that always returns proposal zero.
    const declared = sideOffset("left", 0, fontCm);
    const w = labelWidthCm("Xiph", fontCm);
    const declaredBox: Box = {
      x0: declared.dx - w,
      x1: declared.dx,
      y0: declared.dy - LABEL_ASCENT * fontCm,
      y1: declared.dy + LABEL_DESCENT * fontCm,
    };
    expect(overlapArea(declaredBox)).toBeGreaterThan(0);
    expect(overlapArea(p.box)).toBeLessThan(overlapArea(declaredBox));
    // And it is still on the film, which is the one thing it never trades.
    expect(boxInside(p.box, receptor)).toBe(true);
  });

  it("does not count a landmark projected off the film as a failure", () => {
    // Its dot is clipped away with it, so there is nothing to read and
    // nothing to avoid. Requiring its label on the film would mean drawing a
    // name with no point under it.
    const layout = placeLabels(
      [{ id: "a", text: "R apex", at: [100, 100], declaredSide: "right", declaredLift: 0 }],
      { receptor: { x0: -17.5, x1: 17.5, y0: -21.5, y1: 21.5 }, fontCm: 1 },
    );
    expect(layout.unplaced).toEqual([]);
    expect(layout.byId.get("a")!.dx).toBe(sideOffset("right", 0, 1).dx);
  });

  it("does not reserve space for a label that is not drawn", () => {
    // The off-film one above must not push an on-film label around.
    const fontCm = 1;
    const onFilm: LabelRequest = { id: "b", text: "R SC", at: [0, 0], declaredSide: "right", declaredLift: 0 };
    const alone = placeLabels([onFilm], { receptor: { x0: -17.5, x1: 17.5, y0: -21.5, y1: 21.5 }, fontCm });
    const withGhost = placeLabels(
      [{ id: "a", text: "R apex", at: [100, 0], declaredSide: "left", declaredLift: 0 }, onFilm],
      { receptor: { x0: -17.5, x1: 17.5, y0: -21.5, y1: 21.5 }, fontCm },
    );
    expect(withGhost.byId.get("b")).toEqual(alone.byId.get("b"));
  });
});
