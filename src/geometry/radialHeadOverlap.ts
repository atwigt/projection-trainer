/**
 * How much of the radial head lies over the ulna on an elbow image.
 *
 * The reading an AP elbow and its two obliques are judged by (Martensen,
 * Radiographic Image Analysis 6e, ch. 4):
 *   AP: about 1/8 of the radial head superimposes the ulna. More means the
 *     elbow was rotated internally (medially), less means externally.
 *   45 degree medial (internal) oblique: about 3/4 superimposes the ulna.
 *   45 degree lateral (external) oblique: the radial head is clear of it.
 *
 * MEASURED, NOT LOOKED UP. The head is projected with the same samples the
 * radius hull is drawn from, and the ulna is the ulna's own drawn outline, so
 * the number is a property of the picture on the screen.
 *
 * WHAT "HOW MUCH" MEANS here: the share of the radial head's WIDTH that lies
 * over the ulna, read across the image at the height of the head's centre.
 * Width, not area, because that is how the book states it ("one-eighth
 * (0.25 inch) of the radial head") and how it is judged on a film.
 *
 * Laterals get no reading: the criterion is for the AP and the obliques, and
 * on a lateral the head sits behind the coronoid by design.
 */
import { RADIAL_HEAD, RADIAL_HEAD_SAMPLES } from "../data/bodyParts/elbow";
import type { ImageResult } from "./image";
import { projectWorld, toWorld } from "./projection";
import { convexHull } from "./shapes";
import type { Vec2, Vec3 } from "./vec";

export interface RadialHeadReading {
  /** Share of the radial head's width over the ulna, 0 to 1. */
  fraction: number;
  /** Width of the radial head on the image, cm. */
  headWidth: number;
  /** Width of the radial head that is over the ulna, cm. */
  overWidth: number;
}

/** [min, max] x where the horizontal line at height y crosses a polygon. */
function chordAt(poly: readonly Vec2[], y: number): [number, number] | null {
  const xs: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    if (p[1] === q[1]) {
      if (p[1] === y) xs.push(p[0], q[0]);
      continue;
    }
    if ((p[1] - y) * (q[1] - y) <= 0) xs.push(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
  }
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}

/** null on laterals, or when the image has no ulna (not an elbow). */
export function radialHeadOverUlna(img: ImageResult): RadialHeadReading | null {
  if (img.position.isLateral) return null;
  const ulna = img.shapes.find((s) => s.id === "ulna");
  if (!ulna) return null;
  const toDisplay = (uv: Vec2): Vec2 => (img.flipped ? [-uv[0], uv[1]] : uv);
  // The head moves with the radius: pronation turns it, flexion carries it.
  const at = (p: Vec3) => toWorld(img.setup, img.pose.point("radius", p));
  const head = convexHull(RADIAL_HEAD_SAMPLES.map((p) => toDisplay(projectWorld(img.setup, at(p)))));
  const y = projectWorld(img.setup, at(RADIAL_HEAD))[1];
  const h = chordAt(head, y);
  if (!h) return null;
  const headWidth = h[1] - h[0];
  const u = chordAt(ulna.points, y);
  const overWidth = u ? Math.max(0, Math.min(h[1], u[1]) - Math.max(h[0], u[0])) : 0;
  return { fraction: headWidth > 0 ? overWidth / headWidth : 0, headWidth, overWidth };
}

/** The fraction in words a radiographer would use: "about 1/8", "about 3/4", "none". */
export function eighthsText(fraction: number): string {
  const n = Math.round(fraction * 8);
  if (n <= 0) return fraction > 0.01 ? "a sliver" : "none";
  if (n >= 8) return "all of it";
  const g = n % 4 === 0 ? 4 : n % 2 === 0 ? 2 : 1;
  return `about ${n / g}/${8 / g}`;
}
