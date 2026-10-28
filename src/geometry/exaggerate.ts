/**
 * Visual exaggeration of a positioning error.
 *
 * The teaching problem it solves: a 3° rotation produces a real but small
 * change on the image, and a student who cannot see it cannot learn to look
 * for it. Exaggeration draws that change several times life size.
 *
 * WHAT IS SCALED, and it is the whole design. Not the input angles — scaling
 * those is just rotating further, which the sliders already do and which would
 * teach that 3° looks like 15°. What is scaled is each landmark's DISPLACEMENT
 * ON THE IMAGE away from where it would sit if the same projection had been
 * taken with no error: same preset, same SID, same gap, same beam, with the
 * four error axes zeroed. The angle the app reports stays the angle the
 * student dialled in.
 *
 * WHY THE ISOLATION IS STRUCTURAL. An exaggerated image must never reach a
 * printed figure, or the app teaches a number that is not true. That is not
 * enforced here by anyone remembering it:
 *
 *   - `computeImage()` is untouched and knows nothing about this module, so
 *     every measurement, position name, geometry check, magnification and
 *     scenario evaluation in the app is computed from the honest state by a
 *     function that has no exaggeration input to be given one.
 *   - `ExaggeratedOverlay` below carries display coordinates and nothing else.
 *     There is no MeasurementResult in it, no PositionInfo, no GeometryCheck,
 *     no oid and no magnification — so there is no field in it that could be
 *     formatted into a readout, a caption, a warning or a scenario fact, even
 *     by accident. Printing an exaggerated figure requires adding a field
 *     first, which is a visible change in a reviewed diff rather than a silent
 *     one in a component.
 *
 * `tests/exaggeration.test.ts` measures the first of those rather than
 * asserting it, and the type above is checked by `tsc --noEmit` in the gate.
 */
import type { PositioningState } from "../data/types";
import type { ImageResult, Shape2D } from "./image";
import type { Vec2 } from "./vec";

/** Selectable factors. 1 is off, and is the default. */
export const EXAGGERATION_FACTORS = [1, 2, 3, 5] as const;

/**
 * The same projection with the positioning error removed: the image the
 * student was aiming for.
 *
 * It is the current state, not the body part's defaults, because the error
 * being exaggerated is the error against the view being attempted. A 5°
 * rotation off a lateral is a 5° error; measured against the default PA it
 * would be a 95° one, and exaggerating that is meaningless.
 *
 * SID, gap and beam are deliberately left alone. They are not error axes —
 * they are chosen, they read correctly on their own sliders, and a student
 * moving the tube is not making a positioning mistake to be magnified.
 */
export function neutralState(s: PositioningState): PositioningState {
  return { ...s, yawOffset: 0, lordotic: 0, tilt: 0, crAngle: 0 };
}

/** Display geometry only. See the header for why it carries nothing else. */
export interface ExaggeratedOverlay {
  /** Display position per landmark id, cm on the image. */
  landmarks: Record<string, Vec2>;
  /** The same shapes, displaced. Point counts and widths are unchanged. */
  shapes: Shape2D[];
}

const centroid = (pts: readonly Vec2[]): Vec2 => {
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p[0];
    y += p[1];
  }
  return [x / pts.length, y / pts.length];
};

/**
 * `now`, with every landmark and shape pushed further from where `neutral`
 * put it by `factor`.
 *
 * Landmarks are scaled point by point: the ids correspond between the two
 * images, so pairing them is sound.
 *
 * Shapes are TRANSLATED by their own exaggerated centroid displacement rather
 * than scaled vertex by vertex, and that is a correctness constraint, not
 * economy. A hull primitive's outline comes out of `convexHull()`, which
 * selects and orders a subset of the projected samples, and the subset it
 * picks can differ between the two states — so pairing the two outlines by
 * index would pair points that are not the same point and tear the shape.
 * Translating by the centroid is index-free and needs no correspondence.
 *
 * The consequence, stated because it bounds what the feature shows: this
 * exaggerates how far structures MOVE, not how much they change shape. A
 * foreshortening is a change of shape, so it is drawn life size.
 */
export function exaggerateImage(
  now: ImageResult,
  neutral: ImageResult,
  factor: number,
): ExaggeratedOverlay {
  const k = factor - 1;

  const landmarks: Record<string, Vec2> = {};
  for (const [id, lm] of Object.entries(now.landmarks)) {
    const n = neutral.landmarks[id]?.display;
    landmarks[id] = n
      ? [lm.display[0] + k * (lm.display[0] - n[0]), lm.display[1] + k * (lm.display[1] - n[1])]
      : lm.display;
  }

  const neutralShapes = new Map(neutral.shapes.map((s) => [s.id, s]));
  const shapes = now.shapes.map((s) => {
    const n = neutralShapes.get(s.id);
    // A shape with no counterpart, or with no points to average, has no
    // displacement to exaggerate. Drawn where it is rather than dropped.
    if (!n || n.points.length === 0 || s.points.length === 0) return s;
    const c = centroid(s.points);
    const cn = centroid(n.points);
    const dx = k * (c[0] - cn[0]);
    const dy = k * (c[1] - cn[1]);
    return { ...s, points: s.points.map((p): Vec2 => [p[0] + dx, p[1] + dy]) };
  });

  return { landmarks, shapes };
}
