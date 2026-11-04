/**
 * Sizing for the movement-figures panel, so that it and every glyph in it
 * stay on the receptor whatever part is selected and whatever units are
 * chosen.
 *
 * WHY THIS IS NOT A LAYOUT TWEAK. The panel was written with a literal
 * `width={24}` when the chest was the only body part, and 24 image cm is
 * comfortable on a 35 x 43 chest film. The elbow and the hand use an 18 x 24
 * receptor, and the SVG viewBox IS the receptor, so the panel ran 6.6 cm past
 * the right edge — where it is not merely off the film but CLIPPED. Measured
 * in a browser: the elbow's heading rendered as "Movement on the image, not
 * through the", and the hand's row as "Right 5th metacarpophalangeal (MCP)"
 * with no figure at all.
 *
 * That is a correctness problem, not an aesthetic one. `movement.ts` states
 * the rule that a figure must never appear without `MOVEMENT_HEADING`,
 * because an image-space displacement read as a distance travelled is wrong
 * by a factor of five on this chest. A clipped heading breaks that rule on
 * the screen while both nodes still exist in the DOM, which is exactly the
 * shape of defect a DOM assertion cannot see.
 *
 * THE SIZE OF TEXT IN THIS FILE IS A FRACTION OF THE RECEPTOR, NOT A SIZE ON
 * SCREEN, and that is what makes the fix cheap. The two receptors are drawn
 * at the same size on screen, so one image cm on the 18 cm hand film is about
 * twice as big to the reader as one image cm on the 35 cm chest film.
 * Measured before any change: the hand's rows rendered at 17.8 screen px
 * against the chest's 8.8. Shrinking them to fit is not a legibility cost —
 * it brings the small parts back TOWARD the size the chest has always used.
 * `labelFontCm` in the component makes the same observation about landmark
 * labels and is the precedent for this.
 *
 * HOW IT FITS BY CONSTRUCTION, and the scope rule that goes with it:
 *
 *   1. the panel keeps the width it has always had, NARROWED only when the
 *      receptor cannot hold it. It never grows.
 *   2. the text is scaled to fit a panel the RECEPTOR has narrowed, and never
 *      scaled up. Where the panel is still its full width, nothing changes:
 *      `scale` is exactly 1 and the drawing is the old drawing.
 *
 * STEP 2 IS DELIBERATELY NOT APPLIED TO A FULL-WIDTH PANEL, and that is a
 * scope decision rather than an oversight. The estimate below is padded so it
 * errs wide, and a padded estimate says the chest's longest reachable row at
 * the `both` setting — "Right clavicle (midshaft): 27.9 cm · 11.0 in", 44
 * characters — needs 23.41 cm against 23.00 available. MEASURED, that row is
 * 22.61 cm at the widest advance real glyphs produce, so it fits and always
 * did. Shrinking the chest's text by 1.8% to satisfy a safety margin would be
 * changing the image a class is using in order to fix nothing. The margin
 * exists to make the RECEPTOR decision safe, which is the defect this file
 * was written for; it is not evidence that a full-width panel is too small.
 *
 * The consequence, stated rather than left to be discovered: a part with a
 * large receptor and rows longer than the chest's could put text past its own
 * dark backing while still being on the film. No registered part does — it is
 * asserted against measured advances in tests/movementPanel.test.ts — and the
 * guard there reds if one ever does, which is the point at which somebody has
 * to choose between a wider panel and smaller text.
 */

/**
 * Horizontal advance per character, per unit of font size, in image cm —
 * TWO of them, and the reason there are two is the first thing a reader
 * should know about this file.
 *
 * These are measured in Chrome with `getBBox`, over every string the panel
 * draws on all five parts at all three unit settings, not guessed:
 *
 *   heading, fontWeight 600 : 0.5694 … 0.5700   (n = 15)
 *   rows, normal weight     : 0.4591 … 0.5410   (n = 33)
 *
 * THE HEADING IS BOLD AND BOLD IS WIDER. A single constant for both is what
 * the first version of this file used, at the 0.52 the measurement readout
 * panel was calibrated with, and it under-estimated the heading by about a
 * tenth — enough that the elbow's heading still ran 0.42 cm off the film
 * after everything else fitted. The estimate has to err WIDE or the whole
 * construction below is worthless, so there is one constant per weight.
 *
 * AND SHORT STRINGS AVERAGE WIDER THAN LONG ONES. The readout panel's 0.52
 * came from 44- and 53-character strings and holds for those (measured again
 * here: 0.4888). The movement rows can be as short as "Symphysis pubis: 1.9
 * cm", 23 characters, which measures 0.5410 — a shorter string has less
 * averaging and its mix of letters matters more. That is why this file does
 * not reuse `READOUT.CHAR_CM`: the same physical quantity, calibrated on a
 * different population, and sharing it would make one of the two wrong.
 *
 * Both are the measured maximum rounded up with a few percent of margin, for
 * the font the browser actually resolves rather than the one we asked for.
 */
export const HEADING_CHAR_ADVANCE = 0.59;
export const ROW_CHAR_ADVANCE = 0.56;

/**
 * The panel as it has always been drawn on the chest. Every one of these is
 * the value that was in the component before it could be sized, so a part
 * that needs no shrinking reproduces the old drawing exactly.
 */
export const MOVE_PANEL_BASE = {
  /** Row text size. */
  fontCm: 0.95,
  /** Heading text size — deliberately smaller than the rows. */
  headingFontCm: 0.85,
  /** Height of the heading band, from the panel's top edge. */
  headCm: 1.6,
  /** Pitch between rows. */
  rowCm: 1.4,
  /** Space below the last row. */
  padCm: 0.5,
  /** Heading baseline, from the panel's top edge. */
  headingBaselineCm: 1.2,
  /** Row baseline offset back from the bottom of its row band. */
  rowBaselineCm: 0.35,
  /** Gap above the measurement panel when both are showing. */
  gapCm: 0.4,
  /** Panel inset from the left edge of the receptor. */
  insetCm: 0.6,
  /** Text inset from the left edge of the PANEL. */
  textInsetCm: 0.5,
  /** Space kept clear inside the panel's right edge. */
  rightPadCm: 0.5,
  /**
   * The width the panel has always had, and the floor it keeps. Without this
   * the chest's panel would shrink to fit its own text, which is a change to
   * the image a class is using and buys nothing.
   */
  minWidthCm: 24,
  /** Space kept clear inside the receptor's right edge. */
  receptorMarginCm: 0.6,
} as const;

/** Estimated width of `text` at `fontCm`, in image cm. Errs wide. */
export const textWidthCm = (text: string, fontCm: number, advance: number): number =>
  text.length * fontCm * advance;

export interface MovementPanelLayout {
  /** Panel width, image cm. Never wider than the receptor allows. */
  widthCm: number;
  /** Left edge of the panel, image cm. */
  xCm: number;
  /** Left edge of the text inside it. */
  textXCm: number;
  /** 1 when nothing had to shrink; below 1 when the longest line did not fit. */
  scale: number;
  fontCm: number;
  headingFontCm: number;
  headCm: number;
  rowCm: number;
  padCm: number;
  headingBaselineCm: number;
  rowBaselineCm: number;
  /** Total height for `rowCount` rows. */
  heightCm: number;
  /** Right edge of the longest line as it will be drawn. */
  textRightCm: number;
}

/**
 * Lay out the panel for one render.
 *
 * `lines` is every string the panel will draw — the heading and each row —
 * paired with the base font it is drawn at, because the heading is smaller
 * than the rows and sizing on character count alone would mis-rank them.
 */
export function movementPanelLayout(
  receptorWidthCm: number,
  heading: string,
  rows: readonly string[],
): MovementPanelLayout {
  const B = MOVE_PANEL_BASE;
  const widest = Math.max(
    textWidthCm(heading, B.headingFontCm, HEADING_CHAR_ADVANCE),
    0,
    ...rows.map((r) => textWidthCm(r, B.fontCm, ROW_CHAR_ADVANCE)),
  );

  // Step 1: the panel. It keeps its historic width unless the receptor cannot
  // hold it; it never grows.
  const widthCm = Math.min(receptorWidthCm - 2 * B.insetCm, B.minWidthCm);
  const narrowedByReceptor = widthCm < B.minWidthCm;

  // Step 2: the text, and only when step 1 took room away. See the header for
  // why a full-width panel is left exactly as it was.
  const available = widthCm - B.textInsetCm - B.rightPadCm;
  const scale = narrowedByReceptor && widest > 0 ? Math.min(1, available / widest) : 1;

  const xCm = -receptorWidthCm / 2 + B.insetCm;
  return {
    widthCm,
    xCm,
    textXCm: xCm + B.textInsetCm,
    scale,
    fontCm: B.fontCm * scale,
    headingFontCm: B.headingFontCm * scale,
    headCm: B.headCm * scale,
    rowCm: B.rowCm * scale,
    padCm: B.padCm * scale,
    headingBaselineCm: B.headingBaselineCm * scale,
    rowBaselineCm: B.rowBaselineCm * scale,
    heightCm: (B.headCm + B.rowCm * rows.length + B.padCm) * scale,
    textRightCm: xCm + B.textInsetCm + widest * scale,
  };
}

/**
 * The region the 5 cm scale bar and its caption occupy, in image cm.
 *
 * It lives here rather than in the component because the movement panel has
 * to stay off it, and a second copy of this geometry next to the panel code
 * is a second copy that will eventually disagree with the bar that is
 * actually drawn.
 */
export const SCALE_BAR = {
  lengthCm: 5,
  /** Inset of the bar's right-hand end from the right edge of the receptor. */
  insetCm: 1.2,
  /** Caption baseline above the receptor's bottom edge. */
  captionDyCm: 1.7,
  captionFontCm: 0.8,
} as const;

export interface ScaleBarBand {
  /** Leftmost extent of the bar or its caption, whichever reaches further. */
  leftCm: number;
  /** Top of the caption's box. */
  topCm: number;
}

export function scaleBarBand(
  receptorWidthCm: number,
  receptorHeightCm: number,
  caption: string,
): ScaleBarBand {
  const right = receptorWidthCm / 2 - SCALE_BAR.insetCm;
  const left = right - SCALE_BAR.lengthCm;
  // The caption is centred on the bar and can be wider than it, so the band
  // to avoid is whichever of the two reaches further left.
  const captionHalf = textWidthCm(caption, SCALE_BAR.captionFontCm, ROW_CHAR_ADVANCE) / 2;
  return {
    leftCm: Math.min(left, (left + right) / 2 - captionHalf),
    // One font height above the baseline is the box top, which matches what
    // getBBox reports for it to the centimetre.
    topCm: receptorHeightCm / 2 - SCALE_BAR.captionDyCm - SCALE_BAR.captionFontCm,
  };
}

/**
 * Where the panel's bottom edge goes.
 *
 * `naturalBottomCm` is where it has always sat — above the measurement
 * readout when that is showing, at the bottom of the receptor when it is not.
 * The only thing added here is that it is LIFTED CLEAR OF THE SCALE BAR when,
 * and only when, the two would overlap.
 *
 * The condition matters as much as the lift. The panel and the bar sit in
 * opposite bottom corners and never met on a 35 cm chest film; on an 18 cm
 * one the panel reaches most of the way across and the bottom row is drawn
 * straight through "5 cm at IR". Lifting unconditionally would move the panel
 * on parts where there is nothing to fix, so the parts that already read
 * correctly are untouched by construction.
 */
export function movementPanelBottomCm(
  naturalBottomCm: number,
  panelRightCm: number,
  bar: ScaleBarBand,
  gapCm: number = MOVE_PANEL_BASE.gapCm,
): number {
  if (panelRightCm <= bar.leftCm) return naturalBottomCm;
  return Math.min(naturalBottomCm, bar.topCm - gapCm);
}
