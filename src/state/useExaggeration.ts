/**
 * The exaggerated drawing, for the radiograph and for nothing else.
 *
 * It is a separate module from `useImage.ts` on purpose. `useImage()` is the
 * hook every readout in the app goes through — the measurements card, the
 * position badge, the geometry banner — so the cheapest wrong way to build
 * this feature is to exaggerate in there, where it would silently reach all
 * three. Keeping it out of that file means the diff that made that mistake
 * would have to edit `useImage()` itself, and `tests/exaggeration.test.ts`
 * renders those readouts with exaggeration on and off and requires the
 * figures to be identical.
 */
import { useMemo } from "react";
import { computeImage } from "../geometry/image";
import { type ExaggeratedOverlay, exaggerateImage, neutralState } from "../geometry/exaggerate";
import { body, useStore } from "./store";
import { useImage, useReferenceImage } from "./useImage";

export interface ExaggerationView {
  factor: number;
  /** Drawing positions for the live image. */
  current: ExaggeratedOverlay;
  /** Drawing positions for the ghost, or null when trail mode is off. */
  reference: ExaggeratedOverlay | null;
}

/** null whenever exaggeration is off, which is the default. */
export function useExaggeration(): ExaggerationView | null {
  const bodyId = useStore((s) => s.bodyId);
  const pos = useStore((s) => s.pos);
  const refPos = useStore((s) => s.reference);
  const factor = useStore((s) => s.exaggeration);
  const img = useImage();
  const ref = useReferenceImage();

  return useMemo(() => {
    if (factor === 1) return null;
    const b = body(bodyId);
    return {
      factor,
      current: exaggerateImage(img, computeImage(b, neutralState(pos)), factor),
      // The ghost is exaggerated against ITS OWN neutral, not against the live
      // one, because the two states can sit on different presets. Doing it any
      // other way would move the ghost by the live error and draw an arrow
      // between two points that are not the same landmark's two positions.
      reference:
        ref && refPos ? exaggerateImage(ref, computeImage(b, neutralState(refPos)), factor) : null,
    };
  }, [bodyId, pos, refPos, factor, img, ref]);
}
