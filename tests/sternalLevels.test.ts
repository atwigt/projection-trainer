import { describe, expect, it } from "vitest";
import {
  CLAVICLE_MIDSHAFT,
  JUGULAR_NOTCH_Y,
  SC_JOINT,
  STERNAL_ANGLE_Y,
  XIPHOID_TIP_Y,
  chest,
  discY,
  vertebraY,
} from "../src/data/bodyParts/chest";
import type { BodyPart, HullPrimitive, PositioningState } from "../src/data/types";
import { computeImage, type ImageResult } from "../src/geometry/image";
import type { Vec3 } from "../src/geometry/vec";

/**
 * WHERE THE STERNUM SITS AGAINST THE SPINE.
 *
 * This is the file that did not exist while a 1.2 cm error was live in front
 * of a class. The sternal assembly was built with the jugular notch on the T2
 * body CENTRE and the sternal angle on the T4 body centre, where both belong
 * on the DISCS below them — so the whole thing sat exactly half a vertebral
 * pitch too superior, and every test in the suite stayed green.
 *
 * It stayed green because the existing jugular-notch tests assert midline
 * crossing and anterior-versus-posterior behaviour, and a purely VERTICAL
 * displacement preserves both. The lesson is in how this file is written: the
 * expected levels are DERIVED from `vertebraY` rather than restated as y
 * literals, so the test cannot be satisfied by being updated to agree with
 * whatever the model currently says. If the assembly moves half a pitch again
 * in either direction, this reds.
 *
 * Two layers, because a correct model can still draw wrong. Each primitive
 * renders as the 2D convex hull of its PROJECTED samples, at a magnification
 * that depends on depth — and the sternum is the most anterior bone in the
 * part, so it is the most magnified and the most displaced by the divergent
 * beam. The model levels are checked first and the projected overlap second.
 */

const DEFAULTS: PositioningState = {
  presetId: "PA",
  yawOffset: 0,
  lordotic: 0,
  tilt: 0,
  crAngle: 0,
  sidCm: chest.defaults.sidCm,
  gapCm: chest.defaults.gapCm,
  beam: "divergent",
};

const yOf = (p: Primitive_) => p.points.map((q) => q[1]);
type Primitive_ = HullPrimitive;
const hull = (body: BodyPart, id: string) =>
  body.primitives.find((p) => p.id === id) as HullPrimitive;
const span = (body: BodyPart, id: string) => {
  const ys = yOf(hull(body, id));
  return { top: Math.max(...ys), bottom: Math.min(...ys) };
};
const landmark = (body: BodyPart, id: string) =>
  body.landmarks.find((l) => l.id === id)!.position;

describe("the levels the sternum is hung from", () => {
  it("places the disc midpoints where the thoracic pitch puts them", () => {
    // The premise of everything below, and the thing that makes the rest a
    // test rather than a restatement: a DISC level is not a BODY level. If
    // these ever coincided, every assertion in this file would pass on the
    // defective model too.
    expect(discY(2)).toBeCloseTo((vertebraY(2) + vertebraY(3)) / 2, 10);
    expect(discY(2)).not.toBeCloseTo(vertebraY(2), 3);
    expect(discY(4)).not.toBeCloseTo(vertebraY(4), 3);
    // Half a pitch apart, which is the size of the error this file guards.
    expect(vertebraY(2) - discY(2)).toBeCloseTo(1.2, 10);
  });

  it("puts the jugular notch at the T2/T3 disc and the sternal angle at T4/T5", () => {
    expect(JUGULAR_NOTCH_Y).toBeCloseTo(discY(2), 10);
    expect(STERNAL_ANGLE_Y).toBeCloseTo(discY(4), 10);
  });

  it("spans the manubrium between exactly those two levels", () => {
    const { top, bottom } = span(chest, "manubrium");
    expect(top, "superior border = jugular notch").toBeCloseTo(discY(2), 6);
    expect(bottom, "inferior border = sternal angle").toBeCloseTo(discY(4), 6);
    // And it is still the same bone: one vertebral pitch is 2.4 cm, the
    // manubrium spans two of them less one disc gap.
    expect(top - bottom).toBeCloseTo(4.8, 6);
  });

  it("leaves the xiphoid tip where it already was, against the T9/T10 disc", () => {
    // The fixed end. The correction is NOT a rigid slide of the sternum, and
    // this is the assertion that says so.
    expect(XIPHOID_TIP_Y).toBe(-6.5);
    // It sits 0.1 cm below the T9/T10 disc and that was judged correct, so the
    // bound is written as the measured offset rather than as a round number:
    // it is well inside half a pitch, which is what this file is about, and a
    // tolerance tight enough to fail on 0.1 would be asserting a precision
    // this model does not claim.
    expect(Math.abs(XIPHOID_TIP_Y - discY(9))).toBeLessThan(0.15);
    expect(Math.abs(XIPHOID_TIP_Y - discY(9))).toBeLessThan((vertebraY(2) - discY(2)) / 2);
    expect(span(chest, "sternum-body").bottom).toBeCloseTo(XIPHOID_TIP_Y, 10);
    expect(landmark(chest, "xiphoid")[1]).toBeCloseTo(XIPHOID_TIP_Y, 10);
  });

  it("hangs the body of the sternum off the manubrium and absorbs the drop by shortening", () => {
    const body = span(chest, "sternum-body");
    const man = span(chest, "manubrium");
    expect(body.top, "top follows the manubrium's inferior edge").toBeLessThan(man.bottom);
    expect(man.bottom - body.top, "and keeps the gap it always had").toBeCloseTo(0.2, 6);
    // 11.9 cm, down from the 13.1 it was before the manubrium moved: the whole
    // 1.2 cm is taken out of this bone because the xiphoid end is pinned.
    expect(body.top - body.bottom).toBeCloseTo(11.9, 6);
  });
});

describe("the structures that hang off the manubrium came with it", () => {
  it("keeps the SC joint on the bone instead of floating it in air", () => {
    const man = span(chest, "manubrium");
    expect(SC_JOINT[1]).toBeLessThanOrEqual(man.top);
    expect(SC_JOINT[1]).toBeGreaterThanOrEqual(man.bottom);
    // Specifically on its upper part, where the clavicle meets it.
    expect(man.top - SC_JOINT[1]).toBeCloseTo(0.8, 6);
  });

  it("puts both SC landmarks exactly on the clavicles' medial ends", () => {
    // These were separate literals. Reading them off the bone is what stops
    // the next correction moving one and not the other.
    for (const [id, side] of [["lSC", 1], ["rSC", -1]] as const) {
      const clav = chest.primitives.find((p) => p.id === `clavicle${side < 0 ? "R" : "L"}`)!;
      const medial = (clav as { points: Vec3[] }).points[0];
      expect(landmark(chest, id), id).toEqual(medial);
    }
  });

  it("puts the midshaft landmark on the clavicle polyline, not beside it", () => {
    const clav = chest.primitives.find((p) => p.id === "clavicleR")!;
    const pts = (clav as { points: Vec3[] }).points;
    const lm = landmark(chest, "rClavMid");
    expect(
      pts.some((p) => p.every((v: number, i: number) => Math.abs(v - lm[i]) < 1e-9)),
      "rClavMid is a point of clavicleR",
    ).toBe(true);
    expect(lm[1]).toBeCloseTo(CLAVICLE_MIDSHAFT[1], 10);
  });

  it("tapers the correction along the clavicle instead of tearing it off the acromion", () => {
    const pts = (chest.primitives.find((p) => p.id === "clavicleL") as { points: Vec3[] }).points;
    const acromion = chest.primitives.find((p) => p.id === "scapulaL") as HullPrimitive;
    // The lateral end is UNMOVED - it articulates with the acromion, which is
    // not in scope - so it still reaches the scapula.
    expect(pts[pts.length - 1][1]).toBeCloseTo(13.4, 10);
    const scapTop = Math.max(...acromion.points.map((p) => p[1]));
    expect(Math.abs(pts[pts.length - 1][1] - scapTop)).toBeLessThan(1.0);
    // And the drop is monotonic from the medial end outward: no kink.
    const drops = pts.map((p, i) => [10.8, 11.3, 12.1, 13.0, 13.4][i] - p[1]);
    expect(drops[0]).toBeCloseTo(1.2, 6);
    expect(drops[drops.length - 1]).toBeCloseTo(0, 10);
    for (let i = 1; i < drops.length; i++) expect(drops[i]).toBeLessThan(drops[i - 1]);
  });

  it("moves the jugular-notch landmark with the bone it names", () => {
    expect(landmark(chest, "jn")[1]).toBeCloseTo(discY(2), 10);
    expect(landmark(chest, "jn")[1]).toBeCloseTo(span(chest, "manubrium").top, 10);
  });
});

/**
 * THE PROJECTED CHECK.
 *
 * A correct model can still draw wrong, so this measures the IMAGE: what
 * fraction of each vertebral body's projected height the manubrium's projected
 * outline covers, at the default SID and gap, on the two views the part is
 * centred for.
 *
 * The vertebrae it expects to be covered are DERIVED from the two disc levels
 * rather than written down as "T3 and T4", so the expectation moves with the
 * model's own definition of where the sternum hangs and cannot be quietly
 * updated to match a regression.
 */
const yRange = (img: ImageResult, id: string) => {
  const s = img.shapes.find((x) => x.id === id)!;
  const ys = s.points.map((p) => p[1]);
  return { lo: Math.min(...ys), hi: Math.max(...ys) };
};

/** Fraction of each T-body's projected height covered by the manubrium's. */
function coverage(body: BodyPart, presetId: string): Record<number, number> {
  const img = computeImage(body, { ...DEFAULTS, presetId });
  const man = yRange(img, "manubrium");
  const out: Record<number, number> = {};
  for (let n = 1; n <= 6; n++) {
    const v = yRange(img, `T${n}-body`);
    out[n] = Math.max(0, Math.min(v.hi, man.hi) - Math.max(v.lo, man.lo)) / (v.hi - v.lo);
  }
  return out;
}

const LEVELS = [1, 2, 3, 4, 5, 6];

/**
 * THE POLICY, stated here rather than read off the model.
 *
 * A manubrium running from the T2/T3 disc to the T4/T5 disc spans the bodies
 * of T3 and T4 and no others. These two lists say that in vertebra numbers —
 * the anatomical claim — and are deliberately NOT derived from
 * `JUGULAR_NOTCH_Y` / `STERNAL_ANGLE_Y`.
 *
 * The distinction matters and it is the one I got wrong first. A sweep whose
 * expected set is computed FROM the levels under test is a consistency check:
 * move the levels and the expectation moves with them, so the image sweep goes
 * on passing while the bone sits over the wrong vertebrae. Measured — with the
 * expectation derived, raising the manubrium back to its old levels left both
 * `AP` and `PA` image assertions GREEN. Stating the policy independently is
 * what makes them red.
 */
const EXPECTED_COVERED = [3, 4];
const EXPECTED_CLEAR = LEVELS.filter((n) => !EXPECTED_COVERED.includes(n));

/** The same set, derived from the model's own levels, for the premise below. */
const DERIVED_COVERED = LEVELS.filter(
  (n) => vertebraY(n) < JUGULAR_NOTCH_Y && vertebraY(n) > STERNAL_ANGLE_Y,
);

describe("what the manubrium actually covers on the image", () => {
  it("agrees with the model about which vertebrae those levels span", () => {
    // The two halves meeting: the policy above and the geometry in chest.ts.
    // This is the assertion that catches the LEVELS moving; the sweeps below
    // catch the IMAGE moving. Neither alone covers both.
    expect(DERIVED_COVERED).toEqual(EXPECTED_COVERED);
  });

  for (const presetId of ["AP", "PA"]) {
    it(`covers T3 and T4, and leaves the rest clear, on a ${presetId}`, () => {
      const c = coverage(chest, presetId);
      for (const n of EXPECTED_COVERED)
        expect(c[n], `${presetId}: T${n} should be largely covered`).toBeGreaterThan(0.8);
      for (const n of EXPECTED_CLEAR)
        expect(c[n], `${presetId}: T${n} should be largely clear`).toBeLessThan(0.3);
    });
  }

  /**
   * THE NEGATIVE CONTROL, and the reason this file is worth having.
   *
   * It rebuilds the defect — the manubrium alone, raised back by the half
   * pitch it was wrong by — and requires the check above to REJECT it. Only
   * the manubrium is moved, which isolates the thing being guarded. Without
   * this, "the coverage is fine" is a claim about a test that has never been
   * seen to fail, and that is exactly the state this model was already in.
   */
  it("rejects the model it was corrected from, in both views", () => {
    const raised: BodyPart = {
      ...chest,
      primitives: chest.primitives.map((p) =>
        p.id === "manubrium"
          ? {
              ...p,
              points: (p as HullPrimitive).points.map(
                ([x, y, z]): Vec3 => [x, y + (vertebraY(2) - discY(2)), z],
              ),
            }
          : p,
      ),
    };
    for (const presetId of ["AP", "PA"]) {
      const c = coverage(raised, presetId);
      const coveredOk = EXPECTED_COVERED.every((n) => c[n] > 0.8);
      const clearOk = EXPECTED_CLEAR.every((n) => c[n] < 0.3);
      expect(
        coveredOk && clearOk,
        `${presetId}: the half-pitch-high manubrium passed the check — ` +
          `coverage ${JSON.stringify(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, +v.toFixed(3)])))}`,
      ).toBe(false);
    }
  });
});
