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
 * moving it barely at all on the film, and the reverse happens near the edge
 * of a divergent beam. A bare "1.4 cm" is read as the distance the body part
 * moved, which is the wrong picture and the one a student already has in their
 * head. So every form below names the image, and there is no form that does
 * not.
 */
import type { ImageResult } from "./image";

/**
 * Displacement below which an arrow is not drawn, cm on the image.
 *
 * One constant rather than two: the same number decides whether an arrow is
 * worth drawing and whether its figure is worth printing, because an arrow
 * with no visible length beside a label reading "0.0 cm on image" is two
 * pieces of furniture saying nothing.
 */
export const MIN_VISIBLE_MOVEMENT_CM = 0.25;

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

/** Label for an arrow drawn on the image. Names the image, always. */
export function movementShort(m: LandmarkMovement): string {
  return `${m.imageCm.toFixed(1)} cm on image`;
}
