/**
 * How far a landmark has moved ON THE IMAGE between two positioning states.
 *
 * This sits beside the geometry rather than in the component for the reason
 * `measurementText.ts` gives about its own figures: what the number means is a
 * property of the measurement, not of the view, and the wording that keeps it
 * honest has to live next to the arithmetic or the two drift apart.
 *
 * The honest-wording rule here is the one the feature was specified with: this
 * is an IMAGE-SPACE displacement, not a distance travelled. Rotating a patient
 * about their long axis swings a landmark a long way through the room while
 * moving it barely at all on the film — measured on this chest, the cardiac
 * apex at 30 degrees travels 6.7 cm through the room and 1.2 cm on the image.
 * A bare "1.2 cm" is read as the first of those, which is the picture a
 * student already has in their head and the wrong one.
 *
 * So the figure and the words that qualify it are exported together, and the
 * rule is that `movementFigure` is only ever printed under `MOVEMENT_HEADING`.
 * That is a rule a test can check — tests/movement.test.ts requires the
 * heading on any image that prints a figure — where "remember to write the
 * qualifier beside it" is not.
 *
 * The first version of this put the qualifier in a label on each arrow. It
 * was measured in a browser and it does not work: on this chest the three
 * arrows converge on the upper spine, and three fifteen-character labels land
 * on top of each other and on the landmark names underneath. The suite was
 * green throughout, because none of that is visible without looking.
 */
import type { ImageResult } from "./image";

/**
 * Displacement below which an arrow is not drawn, cm on the image.
 *
 * One constant rather than two: the same number decides whether an arrow is
 * worth drawing and whether its figure is worth printing, because a row
 * reading "0.0 cm" against an arrow with no visible length is two pieces of
 * furniture saying nothing.
 */
export const MIN_VISIBLE_MOVEMENT_CM = 0.25;

/**
 * The qualifier, printed once over the figures rather than once per figure.
 * See the header: a figure must not be printed without it.
 */
export const MOVEMENT_HEADING = "Movement on the image, not through the room";

export interface LandmarkMovement {
  id: string;
  /** Straight-line displacement on the displayed image, cm. */
  imageCm: number;
}

/**
 * Image-space displacement of each named landmark from `reference` to `now`.
 *
 * Ids the two images do not both carry are dropped rather than reported as
 * zero: a landmark that does not exist has not failed to move. Order follows
 * `ids`, so the caller decides which landmarks are worth an arrow — this
 * function does not reach for the focus list itself.
 */
export function landmarkMovements(
  ids: readonly string[],
  now: ImageResult,
  reference: ImageResult,
): LandmarkMovement[] {
  const out: LandmarkMovement[] = [];
  for (const id of ids) {
    const a = reference.landmarks[id]?.display;
    const b = now.landmarks[id]?.display;
    if (!a || !b) continue;
    out.push({ id, imageCm: Math.hypot(b[0] - a[0], b[1] - a[1]) });
  }
  return out;
}

/**
 * The figure for one row. One decimal, as every other readout in this app.
 * It carries no qualifier of its own; `MOVEMENT_HEADING` is the qualifier,
 * and the rule is that this never appears without it.
 */
export function movementFigure(m: LandmarkMovement): string {
  return `${m.imageCm.toFixed(1)} cm`;
}
