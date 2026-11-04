/**
 * Where each landmark label goes, decided AFTER projection so that two labels
 * never share a space and none is drawn off the receptor.
 *
 * WHY A RULE AND NOT A SET OF OFFSETS. Every label used to carry a fixed side
 * and a fixed lift, chosen by looking at ONE projected configuration and then
 * carried into every other one. The projection moves the points; the offsets
 * did not move with them. So labels that read correctly at the neutral
 * position collided as soon as a student touched a slider — `1st MCP` and
 * `2nd MCP` printing as `2nd MCPMCP` on the hand, `L crest` over `L fem head`
 * on the pelvis, `Hum head` over `Acromion` on the shoulder, `Rad head` over
 * `Humero-ulnar` on the elbow.
 *
 * THAT IS NOT A DEFECT OF THE FOUR NEW PARTS. The same measurement against
 * `main` — what the class is using — found 65 of the chest's 136 states
 * drawing one label over another and 80 running a label off the film,
 * including `R SC` over `L SC` on the lateral chest with no slider touched at
 * all. Nudging the four offsets that were reported would have left all of
 * that, and would have failed again at the fifth state nobody listed.
 *
 * HOW IT WORKS. Each label proposes its declared placement first, then a list
 * of alternatives ordered by how far they move it: a vertical nudge of up to
 * three line heights, then the same side further out, then the other sides.
 * The first proposal that is inside the receptor and clear of everything
 * already placed wins. Three consequences are worth stating because they are
 * the whole argument for this shape:
 *
 *   1. A configuration that was already clean is UNCHANGED. Every label takes
 *      proposal zero, which is exactly the offset it declared. So the
 *      defaults, and every state that read correctly before, are untouched by
 *      construction rather than by inspection. Measured: of the 19 presets at
 *      neutral, the 6 that collided are now clear and the other 13 are
 *      byte-identical, and nothing moves outside the slider extremes.
 *   2. Where a proposal would be clipped by the edge of the film, it is slid
 *      the shortest distance that puts it back on — so a point near an edge
 *      does not run out of placements altogether.
 *   3. It cannot fail silently. Some states leave a label nowhere good: with
 *      the trail on, the chest's xiphoid can project INSIDE the movement
 *      panel, and then every proposal lands on the panel, on another label or
 *      off the film. It takes the one with the least overlap and reports it in
 *      `unplaced`, so giving up is a thing somebody is told about rather than
 *      a thing that quietly looks fine. tests/labelLayout.test.ts asserts
 *      `unplaced` stays empty over the state space it covers — which is labels
 *      against each other and against the fixed furniture, not against the
 *      panels, because only the component knows where those are. The browser
 *      sweep is what covers the panels.
 *
 * WHAT THIS FILE CANNOT DO, stated because it decides what the green in
 * tests/labelLayout.test.ts is worth: it reasons about ESTIMATED text boxes,
 * not glyphs. jsdom has no text metrics — every `getBBox` there is zero — so
 * no test in this repo measures a real letter. The estimate below is
 * calibrated against real glyphs in Chrome and errs wide.
 *
 * The oracle for whether real text overlaps is tools/labelSweep.mjs, which
 * drives the built app in a browser and is in the repository precisely so the
 * measurement can be re-run. Over 1,938 states — five parts, every preset,
 * three unit settings, the trail on and off, and the sixteen sign corners of
 * the four positioning controls — it measured, before this file existed, 828
 * states drawing one label over another, 273 drawing one over the scale bar,
 * an edge marker or a panel, and 552 running a label off the film with its own
 * dot still on it. Afterwards: 0, 0 and 0.
 */

/** A rectangle in image cm, in DRAWN coordinates — y increases downward. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type LabelSide = "left" | "right" | "above" | "below";

/**
 * Text box estimate: width = fontCm * (characters * ADVANCE + PAD).
 *
 * TWO TERMS, NOT ONE, AND THE SECOND IS WHY. These labels are painted with a
 * `paint-order: stroke` outline of 0.25 * fontCm, which widens the box by a
 * FIXED amount whatever the string length — so a two-character label like
 * `AC` is proportionally much wider than a twelve-character one like
 * `Humero-ulnar`. A single advance per character, the way
 * `movementPanelLayout` does it, under-estimates the short ones by a third.
 * `AC` measures 0.7465 cm of width per character per unit font size against
 * `Humero-ulnar`'s 0.5345: the same font, the same weight, and no single
 * number covers both.
 *
 * Fitted as the pair with the smallest WORST-CASE looseness that still bounds
 * all 37 labels the five registered parts actually draw, measured in Chrome
 * with `getBoundingClientRect` at both font sizes the app uses (1.0 cm on the
 * trunk receptors, 0.5143 on the 18 x 24), then rounded up for margin.
 *
 * IT IS 32% LOOSE AT WORST AND THAT IS AS TIGHT AS THIS MODEL GETS. The
 * estimate is exact on `Hum head` and `Symph` and a third too wide on `Lat
 * epi` and `JN`, because a count of characters cannot tell narrow letters
 * from wide ones: seven of `Lat epi` really are narrower than eight of `Hum
 * head`. A per-character advance table would close that, and is deliberately
 * NOT used — it would have to be measured on one browser's font stack, and
 * the students are on iPads, where a different stack would make the estimate
 * too NARROW. Too wide moves a label that would just have fitted; too narrow
 * ships the overlap this file exists to remove. The error belongs on the wide
 * side, and the cost of that choice is measured in tests/labelLayout.test.ts
 * and in the before/after sweep rather than left as a claim.
 *
 * tests/labelLayout.test.ts pins both against those measurements, so a label
 * that outgrows the model reds rather than being discovered on a screen.
 */
export const LABEL_CHAR_ADVANCE = 0.58;
export const LABEL_WIDTH_PAD = 0.73;

/**
 * Ascent above and descent below the baseline, per unit of font size.
 * Measured in the same run: ascent 0.9350 … 1.0041, descent 0.1870 … 0.2491,
 * both including the stroke. Rounded up.
 */
export const LABEL_ASCENT = 1.02;
export const LABEL_DESCENT = 0.26;

/** Height of one label's box, and the step a vertical nudge moves by. */
export const labelLineCm = (fontCm: number) => (LABEL_ASCENT + LABEL_DESCENT) * fontCm;

/** Estimated width of a label, image cm. Errs wide. */
export const labelWidthCm = (text: string, fontCm: number) =>
  fontCm * (text.length * LABEL_CHAR_ADVANCE + LABEL_WIDTH_PAD);

/**
 * The box a label occupies, given where its anchor sits and which way the
 * text runs from there.
 *
 * The three anchors were checked against the browser rather than assumed:
 * over 37 labels the left edge sits at exactly 1.0, 0.0 and 0.5 of the width
 * back from the anchor for `end`, `start` and `middle`. No tolerance needed.
 */
export function labelBox(
  anchorX: number,
  baselineY: number,
  text: string,
  fontCm: number,
  anchor: "start" | "middle" | "end",
): Box {
  const w = labelWidthCm(text, fontCm);
  const x0 = anchor === "start" ? anchorX : anchor === "end" ? anchorX - w : anchorX - w / 2;
  return {
    x0,
    x1: x0 + w,
    y0: baselineY - LABEL_ASCENT * fontCm,
    y1: baselineY + LABEL_DESCENT * fontCm,
  };
}

export const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

export const boxInside = (a: Box, bounds: Box): boolean =>
  a.x0 >= bounds.x0 && a.x1 <= bounds.x1 && a.y0 >= bounds.y0 && a.y1 <= bounds.y1;

/**
 * The offset from a point to its label, for one side and one lift.
 *
 * These four cases are the placement the component has always used and are
 * reproduced here unchanged, down to the asymmetry between `above` (0.9) and
 * `below` (1.6) — `below` has to clear the descenders of the line above it.
 * `lift` is the landmark's declared `labelDy` plus whatever this proposal
 * adds, and it pushes the label further along whichever direction `side`
 * chose. The gaps scale with the text so a smaller receptor gets a
 * proportionally smaller gap rather than a label adrift.
 */
export function sideOffset(
  side: LabelSide,
  lift: number,
  fontCm: number,
): { dx: number; dy: number; anchor: "start" | "middle" | "end" } {
  const g = fontCm;
  switch (side) {
    case "left":
      return { dx: -0.8 * g - lift, dy: 0.35 * g, anchor: "end" };
    case "right":
      return { dx: 0.8 * g + lift, dy: 0.35 * g, anchor: "start" };
    case "above":
      return { dx: 0, dy: -0.9 * g - lift, anchor: "middle" };
    case "below":
      return { dx: 0, dy: 1.6 * g + lift, anchor: "middle" };
  }
}

/**
 * The furniture that is on EVERY render of a part, whatever the student has
 * switched on: the scale bar with its caption, the two edge markers, and the
 * boxed lateral marker when the projection calls for one.
 *
 * It lives here, rather than in the component, so that the state-space check
 * in tests/labelLayout.test.ts reserves the same space the component does. A
 * second copy of these extents in the test would be a second copy that
 * eventually disagrees with the drawing, and a label-placement check that
 * reserves the wrong space is worse than none — it would pass while the
 * labels sat on the ruler.
 *
 * The panels are NOT here. The measurement readout, the movement panel and
 * the geometry banner each appear only in some states and are sized from
 * values only the component has; it appends those itself. The consequence,
 * stated rather than left to be found: the model check covers labels against
 * each other and against this fixed furniture, and the browser sweep in
 * tools/labelSweep.mjs is what covers them against the panels.
 *
 * Every extent is measured in Chrome rather than assumed. A marker letter at
 * the 2.2 cm marker font is at most 1.589 cm wide, 2.049 above its baseline
 * and 0.641 below it; the bar, its ticks and its caption reach down to 0.8 cm
 * from the bottom edge of the film and no further.
 */
export function fixedFurniture(opts: {
  receptorWidthCm: number;
  receptorHeightCm: number;
  /** Leftmost extent of the bar or its caption, from `scaleBarBand`. */
  scaleBarLeftCm: number;
  /** Top of the caption's box, from `scaleBarBand`. */
  scaleBarTopCm: number;
  /** The bar's centre, which its caption is centred on. */
  scaleBarCentreCm: number;
  hasLateralMarker: boolean;
}): Box[] {
  const { receptorWidthCm: W, receptorHeightCm: H } = opts;
  return [
    // Reflecting the measured left end about the bar's centre gives the right
    // end without a second width estimate that could disagree with the first.
    {
      x0: opts.scaleBarLeftCm,
      x1: 2 * opts.scaleBarCentreCm - opts.scaleBarLeftCm,
      y0: opts.scaleBarTopCm,
      y1: H / 2 - 0.8,
    },
    { x0: -W / 2 + 1.2, x1: -W / 2 + 1.2 + 1.7, y0: -H / 2 + 3 - 2.15, y1: -H / 2 + 3 + 0.7 },
    { x0: W / 2 - 1.2 - 1.7, x1: W / 2 - 1.2, y0: -H / 2 + 3 - 2.15, y1: -H / 2 + 3 + 0.7 },
    ...(opts.hasLateralMarker ? [{ x0: -1.6, x1: 1.6, y0: -H / 2 + 0.8, y1: -H / 2 + 3.8 }] : []),
  ];
}

/** The label-bearing landmarks of one render, in the order they are drawn. */
export interface LabelRequest {
  id: string;
  text: string;
  /** The projected point, in DRAWN coordinates: [x, -y] of the image position. */
  at: readonly [number, number];
  /** The part's declared side, or undefined to keep the away-from-midline default. */
  declaredSide?: LabelSide;
  /** The part's declared `labelDy`. */
  declaredLift: number;
}

export interface Placement {
  id: string;
  dx: number;
  dy: number;
  anchor: "start" | "middle" | "end";
  box: Box;
  /** False when nothing fitted and the declared placement was kept. */
  fitted: boolean;
}

export interface LabelLayout {
  byId: Map<string, Placement>;
  /** Ids whose label could not be placed clear and on the receptor. */
  unplaced: string[];
}

/**
 * How far from its declared spot each proposal moves the label, in line
 * heights, and therefore the order they are tried in.
 *
 * A VERTICAL NUDGE IS PREFERRED TO A SIDE CHANGE, which is a legibility
 * decision and not an arbitrary weighting. The label is tied to its dot by
 * colour alone, so the further it travels the harder it is to attribute —
 * and two labels that collide are almost always at the same HEIGHT on the
 * same side, which one line of vertical separation fixes while leaving the
 * label beside the point it names. Jumping to the far side moves it across
 * the dot and past other points, so it is worth two and a half nudges.
 */
const NUDGE_LINES = [0, 1, -1, 2, -2, 3, -3] as const;
const LIFT_LINES = [0, 1, 2] as const;
const SIDE_CHANGE_COST = 2.5;
const LIFT_COST = 2;

const OTHER_SIDES: Record<LabelSide, readonly LabelSide[]> = {
  left: ["right", "below", "above"],
  right: ["left", "below", "above"],
  above: ["below", "right", "left"],
  below: ["above", "right", "left"],
};

/**
 * Place every label of one render.
 *
 * `reserved` is the fixed furniture already on the image — the orientation
 * markers, the scale-bar caption, the panels. Labels are kept off it as well
 * as off each other, because a fix that only separated labels from labels
 * could clear one collision by moving a label onto the scale-bar caption,
 * which is the defect this branch already had once in the other direction.
 *
 * Order is the order the part declares its landmarks in, which is also the
 * order they are drawn: the first label of a colliding pair keeps its place
 * and the later one moves. Deterministic, and stable as long as the part is.
 */
export function placeLabels(
  requests: readonly LabelRequest[],
  opts: {
    receptor: Box;
    fontCm: number;
    reserved?: readonly Box[];
  },
): LabelLayout {
  const { receptor, fontCm } = opts;
  const line = labelLineCm(fontCm);
  const taken: Box[] = [...(opts.reserved ?? [])];
  const byId = new Map<string, Placement>();
  const unplaced: string[] = [];

  for (const req of requests) {
    const base: LabelSide = req.declaredSide ?? (req.at[0] < 0 ? "left" : "right");

    // A LANDMARK PROJECTED OFF THE FILM IS NOT DRAWN AT ALL — the whole image
    // group is clipped to the receptor — so there is nothing to place and
    // nothing to avoid. It keeps its declared offset, reserves no space, and
    // is not counted as a failure to place: requiring its label on the film
    // would mean drawing a name with no dot under it, which is worse than
    // either defect.
    if (!boxInside({ x0: req.at[0], x1: req.at[0], y0: req.at[1], y1: req.at[1] }, receptor)) {
      const off = sideOffset(base, req.declaredLift, fontCm);
      byId.set(req.id, {
        id: req.id,
        dx: off.dx,
        dy: off.dy,
        anchor: off.anchor,
        box: labelBox(req.at[0] + off.dx, req.at[1] + off.dy, req.text, fontCm, off.anchor),
        fitted: true,
      });
      continue;
    }
    const sides: LabelSide[] = [base, ...OTHER_SIDES[base]];

    // Build every proposal, cheapest first. The first one is always the
    // declared placement, at cost zero, which is what makes an already-clean
    // render come out unchanged.
    const proposals: { cost: number; dx: number; dy: number; anchor: "start" | "middle" | "end" }[] = [];
    for (const side of sides) {
      for (const liftLines of LIFT_LINES) {
        for (const nudgeLines of NUDGE_LINES) {
          const off = sideOffset(side, req.declaredLift + liftLines * line, fontCm);
          proposals.push({
            cost:
              Math.abs(nudgeLines) +
              LIFT_COST * liftLines +
              (side === base ? 0 : SIDE_CHANGE_COST),
            dx: off.dx,
            dy: off.dy + nudgeLines * line,
            anchor: off.anchor,
          });
        }
      }
    }
    proposals.sort((a, b) => a.cost - b.cost);

    /**
     * A proposal, SLID THE SHORTEST DISTANCE THAT PUTS IT ON THE FILM.
     *
     * Without this, a point close to an edge can have no proposal at all: a
     * label on the outward side runs off the film, and every inward one is
     * taken by a neighbour. Measured over the state space, `R clav` on the
     * AP chest at rotation -60 is exactly that case — all sixty proposals
     * rejected, which the first version of this file reported as `unplaced`
     * and then drew off the film anyway.
     *
     * The slide is minimal and only ever applied to a box that would have
     * been clipped, so a label that already fitted is not moved by it. It
     * does detach the text slightly from its dot, which is the lesser of the
     * two: a name 0.4 cm further from its point is still attributable by
     * colour, and half a name is not readable at all.
     */
    const boxOf = (p: { dx: number; dy: number; anchor: "start" | "middle" | "end" }) => {
      const raw = labelBox(req.at[0] + p.dx, req.at[1] + p.dy, req.text, fontCm, p.anchor);
      const slideX = Math.max(0, receptor.x0 - raw.x0) - Math.max(0, raw.x1 - receptor.x1);
      const slideY = Math.max(0, receptor.y0 - raw.y0) - Math.max(0, raw.y1 - receptor.y1);
      return {
        dx: p.dx + slideX,
        dy: p.dy + slideY,
        anchor: p.anchor,
        box: { x0: raw.x0 + slideX, x1: raw.x1 + slideX, y0: raw.y0 + slideY, y1: raw.y1 + slideY },
      };
    };

    const slid = proposals.map(boxOf);
    const fit = slid
      // Still checked after the slide: a label wider or taller than the
      // receptor itself cannot be brought on, and must not be reported as if
      // it had been.
      .find((p) => boxInside(p.box, receptor) && !taken.some((t) => boxesOverlap(p.box, t)));

    /**
     * WHEN NOTHING IS CLEAR, TAKE THE LEAST BAD, not the first.
     *
     * Some landmarks have nowhere to go: on the chest at rotation -60 with
     * the trail on, the xiphoid projects INSIDE the movement panel, so every
     * proposal for `Xiph` lands on the panel, on another label, or off the
     * film. Falling back to the declared placement then meant falling back to
     * whichever of those happened to be proposal zero — measured, it put
     * `Xiph` across the row reading "T2 spinous process tip: 6.6 cm".
     *
     * Choosing by overlap area instead gives up only as much legibility as
     * the state forces. It is still reported in `unplaced`, because a
     * least-bad placement is a thing somebody should be told about rather
     * than a success.
     */
    const leastBad = slid.reduce((best, p) => {
      const cost = (q: typeof p) =>
        (boxInside(q.box, receptor) ? 0 : 1e6) +
        taken.reduce((sum, t) => {
          const w = Math.min(q.box.x1, t.x1) - Math.max(q.box.x0, t.x0);
          const h = Math.min(q.box.y1, t.y1) - Math.max(q.box.y0, t.y0);
          return sum + (w > 0 && h > 0 ? w * h : 0);
        }, 0);
      return cost(p) < cost(best) ? p : best;
    }, slid[0]);

    const chosen = fit ?? leastBad;
    byId.set(req.id, { id: req.id, dx: chosen.dx, dy: chosen.dy, anchor: chosen.anchor, box: chosen.box, fitted: !!fit });
    if (!fit) unplaced.push(req.id);
    taken.push(chosen.box);
  }

  return { byId, unplaced };
}
