import { describe, expect, it } from "vitest";
import { bodyParts, defaultBodyPartId } from "../src/data/bodyParts";
import type { BodyPart, PositioningState } from "../src/data/types";
import { computeImage, yawOf } from "../src/geometry/image";

/**
 * Table-driven over the registry, so a new body part is covered by everything
 * below the moment it is registered and nobody has to remember to add it.
 *
 * What these pin is the class of defect a student cannot detect: a part whose
 * named right-side landmark projects onto the left of the image. Everything
 * else here is the premise that makes that check meaningful - that the presets
 * resolve, the defaults are reachable, the ids are unique and the anatomy is
 * actually on the receptor.
 */
const ENTRIES = Object.entries(bodyParts);

const stateFor = (b: BodyPart, presetId: string): PositioningState => ({
  presetId,
  yawOffset: 0,
  lordotic: 0,
  tilt: 0,
  crAngle: 0,
  sidCm: b.defaults.sidCm,
  gapCm: b.defaults.gapCm,
  beam: "divergent",
});

describe("body-part registry", () => {
  it("registers every part file, so a new one cannot be written and forgotten", () => {
    // The file set comes from Vite's glob rather than a list anyone maintains.
    const files = Object.keys(
      import.meta.glob("../src/data/bodyParts/*.ts", { eager: true }),
    )
      .map((p) => p.split("/").pop()!.replace(/\.ts$/, ""))
      .filter((n) => n !== "index");
    expect(files.length).toBeGreaterThan(0); // premise: the glob found something
    for (const f of files) expect(Object.keys(bodyParts), `${f}.ts is not registered`).toContain(f);
  });

  it("keys the registry by each part's own id", () => {
    for (const [key, entry] of ENTRIES) expect(entry.body.id, key).toBe(key);
  });

  it("defaults to the chest, and that is a requirement rather than a habit", () => {
    // There are students on this app mid-session. The page holds no state
    // across a reload, so whatever this constant says is where every reload
    // lands - and it has to be the part they already had. Adding a body part
    // must never move it.
    //
    // It was already pinned, but only incidentally: render.test.ts renders the
    // default and asserts chest numbers, so switching this would fail there
    // with a message about SC-joint distances. That names the symptom, not the
    // requirement, and it would unpin the moment that test changed.
    expect(defaultBodyPartId).toBe("chest");
    expect(Object.keys(bodyParts)).toContain(defaultBodyPartId);
  });
});

describe.each(ENTRIES)("body part: %s", (key, entry) => {
  const b = entry.body;

  it("has a usable name and at least one preset", () => {
    expect(b.name.length).toBeGreaterThan(0);
    expect(b.presets.length).toBeGreaterThan(0);
  });

  it("has unique landmark and primitive ids", () => {
    const lm = b.landmarks.map((l) => l.id);
    expect(new Set(lm).size, `${key} landmark ids`).toBe(lm.length);
    const pr = b.primitives.map((p) => p.id);
    expect(new Set(pr).size, `${key} primitive ids`).toBe(pr.length);
    const ps = b.presets.map((p) => p.id);
    expect(new Set(ps).size, `${key} preset ids`).toBe(ps.length);
  });

  it("only refers to landmarks it actually has", () => {
    const ids = new Set(b.landmarks.map((l) => l.id));
    for (const r of b.rayLandmarks) expect(ids, `${key} rayLandmark`).toContain(r);
    for (const m of b.measurements) {
      expect(ids, `${key} measurement point`).toContain(m.point);
      for (const l of m.line) expect(ids, `${key} measurement line`).toContain(l);
    }
  });

  it("has defaults that resolve and are physically sane", () => {
    expect(b.presets.map((p) => p.id)).toContain(b.defaults.presetId);
    // 30-80 inches is the range the SID slider offers; a default outside it
    // would snap on first drag.
    expect(b.defaults.sidCm).toBeGreaterThanOrEqual(30 * 2.54);
    expect(b.defaults.sidCm).toBeLessThanOrEqual(80 * 2.54);
    expect(b.defaults.gapCm).toBeGreaterThanOrEqual(0);
    expect(b.defaults.gapCm).toBeLessThanOrEqual(30);
    expect(b.ir.widthCm).toBeGreaterThan(0);
    expect(b.ir.heightCm).toBeGreaterThan(0);
  });

  it("projects at every preset without a degenerate beam", () => {
    for (const p of b.presets) {
      const img = computeImage(b, stateFor(b, p.id));
      expect(yawOf(b, stateFor(b, p.id)), `${key}/${p.id}`).toBe(p.yaw);
      expect(img.geometryCheck.inverted, `${key}/${p.id} inverted`).toBe(false);
      expect(img.geometryCheck.extreme, `${key}/${p.id} extreme`).toBe(false);
      expect(img.shapes.length, `${key}/${p.id} shapes`).toBe(b.primitives.length);
      for (const l of b.landmarks)
        expect(Number.isFinite(img.landmarks[l.id].display[0]), `${key}/${p.id} ${l.id}`).toBe(true);
    }
  });

  it("puts its anatomy on the receptor at the default position", () => {
    const img = computeImage(b, stateFor(b, b.defaults.presetId));
    const halfW = b.ir.widthCm / 2;
    const halfH = b.ir.heightCm / 2;
    const off = b.landmarks.filter((l) => {
      const d = img.landmarks[l.id].display;
      return Math.abs(d[0]) > halfW || Math.abs(d[1]) > halfH;
    });
    expect(off.map((l) => l.id), `${key}: landmarks off the receptor`).toEqual([]);
  });

  it("projects every named side onto the correct side of the image", () => {
    // THE defect this file exists for. data/types.ts defines +x as the
    // patient's LEFT and the display puts the patient's right on the viewer's
    // left, so a landmark at -x must land at display x < 0 and the R marker
    // must be the edge it lands nearest. A part that gets this wrong teaches a
    // student to read the wrong side of a patient.
    //
    // Checked only at a SQUARE AP or PA, where the claim is exact: at yaw 0
    // world x is body x, at yaw 180 it is negated and the mirror negates it
    // back, so display x is body x times a positive magnification either way.
    // It is deliberately NOT checked on obliques, because there a landmark
    // genuinely can cross the image centre - an anterior structure near the
    // midline swings across it, which is the same real crossing the SC-joint
    // readout had to be signed for. Asserting it there would pin a defect.
    const square = b.presets.filter((p) => {
      const y = ((p.yaw % 360) + 360) % 360;
      return y === 0 || y === 180;
    });
    expect(square.length, `${key} has no square AP/PA preset to check sides at`).toBeGreaterThan(0);
    for (const p of square) {
      const img = computeImage(b, stateFor(b, p.id));
      expect(img.position.isLateral, `${key}/${p.id}`).toBe(false);
      // The marker is the part's own claim, so it is checked against the
      // part's declaration rather than against "R". The geometry below is
      // asserted either way: a part that draws no R marker still has to put
      // its right-sided anatomy on the viewer's left, because that is what
      // keeps it readable beside the parts that do.
      expect(img.markers.left, `${key}/${p.id}`).toBe(b.namesPatientSides ? "R" : null);
      for (const l of b.landmarks) {
        if (Math.abs(l.position[0]) < 0.5) continue; // midline: no side to get wrong
        const side = l.position[0] > 0 ? "L" : "R";
        const onViewerRight = img.landmarks[l.id].display[0] > 0;
        expect(onViewerRight, `${key}/${p.id} ${l.id} (body x ${l.position[0]}, patient's ${side})`).toBe(
          side === "L",
        );
      }
    }
  });
});

/**
 * `namesPatientSides`, swept over reachable states rather than read off one
 * default projection.
 *
 * The rule is absolute and that is why it is worth a sweep: a part that does
 * not name the patient's sides must make NO patient-side claim anywhere in its
 * image, in any state the sliders can reach - not an edge marker, not the
 * lateral lead marker, not the caption. Before this flag existed the elbow and
 * the hand printed a boxed lead "L" over a model of the patient's RIGHT limb in
 * 1,296 and 3,240 reachable states respectively, which is the defect this
 * pins, and it only appears on laterals - so the sweep asserts it reached
 * them.
 */
describe.each(ENTRIES)("side claims: %s", (key, entry) => {
  const b = entry.body;
  const YAW_OFFSETS = [-60, -45, -30, -15, 0, 15, 30, 45, 60];

  it("makes a patient-side claim only if it declares that it names sides", () => {
    let laterals = 0;
    let others = 0;
    for (const p of b.presets)
      for (const yawOffset of YAW_OFFSETS)
        for (const tilt of [-30, 0, 30]) {
          const img = computeImage(b, { ...stateFor(b, p.id), yawOffset, tilt });
          const where = `${key}/${p.id} yaw+${yawOffset} tilt${tilt}`;
          if (img.position.isLateral) laterals++;
          else others++;
          // A/P are anterior/posterior and belong on any part's lateral.
          const sideClaims = [img.markers.left, img.markers.right, img.markers.lateralSide]
            .filter((m) => m === "R" || m === "L");
          if (b.namesPatientSides) {
            expect(sideClaims.length, `${where}: expected side markers`).toBeGreaterThan(0);
          } else {
            expect(sideClaims, `${where}: side marker on a part that names no sides`).toEqual([]);
            expect(img.convention, where).not.toMatch(/\b(left|right)\b/i);
          }
        }
    // Premise, not decoration: the lead marker only exists on laterals, so a
    // sweep that reached none of them would pass while covering nothing.
    expect(others, `${key}: sweep reached no AP/PA/oblique state`).toBeGreaterThan(0);
    if (!b.namesPatientSides)
      expect(laterals, `${key}: sweep reached no lateral, so the lead marker went unchecked`).toBeGreaterThan(0);
  });
});

/**
 * The extremity parts model ONE side - the patient's RIGHT - with no mirror
 * flag and no left variant. That is a decision, not an accident, so it is
 * asserted: every label has to say which side it is, because an unlabelled
 * extremity landmark is an invitation to read it as either.
 */
const SINGLE_SIDED = ["shoulder", "elbow", "hand", "foot"];

describe("single-sided parts", () => {
  it("are all registered, so the block below cannot quietly cover nothing", () => {
    // Without this the describe.each below would silently shrink to nothing if
    // a part were unregistered, and read as a pass.
    for (const id of SINGLE_SIDED) expect(Object.keys(bodyParts)).toContain(id);
  });
});

describe.each(SINGLE_SIDED)("single-sided part: %s", (id) => {
    const b = bodyParts[id].body;

    it("names the right side in its own name and in every landmark label", () => {
      expect(b.name.toLowerCase()).toContain("right");
      for (const l of b.landmarks) expect(l.label, `${id} ${l.id}`).toMatch(/^Right\b/);
    });

    it("models no left-side landmark at all", () => {
      // A stray +x landmark would not be wrong by itself - for a right limb
      // +x is MEDIAL - so what is checked is the label, not the coordinate:
      // nothing may claim to be on the patient's left.
      for (const l of b.landmarks) expect(l.label, `${id} ${l.id}`).not.toMatch(/\bLeft\b/);
    });
});

/**
 * Short labels have to name a structure.
 *
 * arne asked outright what `D1` meant - the first phalanx, or the first MCP
 * joint - and that question IS the defect: the label was a bare number and the
 * thing it named appeared nowhere on it. The elbow had the same shape of
 * problem the other way round, a bare `Joint` on a part with three of them.
 *
 * Three rules below. Two of them are derived and cannot rot; the middle one is
 * a BLOCKLIST and is therefore worth exactly its entries - said here rather
 * than left to read as coverage, because a new bare category word would walk
 * straight past it. The derived rules are what actually catch drift.
 */
const BARE_CATEGORY_WORDS = [
  "joint", "space", "apex", "tip", "head", "base", "angle",
  "process", "notch", "shaft", "crest", "body", "line", "border",
];

describe.each(ENTRIES)("short labels: %s", (key, entry) => {
  const b = entry.body;
  const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/i).filter(Boolean);

  it("has a short label on every landmark", () => {
    // Premise: the two rules below would both pass over an empty set.
    expect(b.landmarks.length, `${key} has no landmarks`).toBeGreaterThan(0);
    for (const l of b.landmarks) expect(l.short.trim().length, `${key} ${l.id}`).toBeGreaterThan(0);
  });

  it("never reduces a short label to a bare number", () => {
    // Derived, not a list: the content of the short cannot be only digits,
    // with or without a prefix letter. This is what `D1` failed.
    for (const l of b.landmarks)
      expect(l.short, `${key} ${l.id}`).not.toMatch(/^[A-Za-z]?\d+$/);
  });

  it("never reduces a short label to a bare category word", () => {
    for (const l of b.landmarks) {
      const w = words(l.short);
      expect(
        w.length === 1 && BARE_CATEGORY_WORDS.includes(w[0]),
        `${key} ${l.id}: short "${l.short}" is a category, not a structure`,
      ).toBe(false);
    }
  });

  it("never lets one short label be a word-subset of another on the same part", () => {
    // THE DERIVED AMBIGUITY RULE, and the one that found the chest's "Apex"
    // sitting beside "R apex" and "L apex". If every word of short A also
    // appears in short B, then A reads as the unqualified version of B and a
    // student cannot tell which structure it names.
    for (const a of b.landmarks)
      for (const c of b.landmarks) {
        if (a.id === c.id || a.short === c.short) continue;
        const wa = words(a.short);
        const wc = new Set(words(c.short));
        expect(
          wa.every((x) => wc.has(x)),
          `${key}: short "${a.short}" (${a.id}) is a word-subset of "${c.short}" (${c.id})`,
        ).toBe(false);
      }
  });
});

describe("hand: individualised to the digits", () => {
  const b = bodyParts.hand.body;
  const DIGITS = [
    { n: 1, ordinal: "1st", name: "thumb", joints: ["MCP", "IP", "Tip"] },
    { n: 2, ordinal: "2nd", name: "index finger", joints: ["MCP", "PIP", "DIP", "Tip"] },
    { n: 3, ordinal: "3rd", name: "middle finger", joints: ["MCP", "PIP", "DIP", "Tip"] },
    { n: 4, ordinal: "4th", name: "ring finger", joints: ["MCP", "PIP", "DIP", "Tip"] },
    { n: 5, ordinal: "5th", name: "little finger", joints: ["MCP", "PIP", "DIP", "Tip"] },
  ];
  /** Spelled-out term each abbreviation has to appear beside, once. */
  const TERM: Record<string, string> = {
    MCP: "metacarpophalangeal (MCP) joint",
    PIP: "proximal interphalangeal (PIP) joint",
    DIP: "distal interphalangeal (DIP) joint",
    IP: "interphalangeal (IP) joint",
    Tip: "distal tip",
  };

  it("gives every digit its own landmarks, each named by ordinal and by digit", () => {
    for (const d of DIGITS)
      for (const j of d.joints) {
        const lm = b.landmarks.find((l) => l.id === `d${d.n}${j}`);
        expect(lm, `missing d${d.n}${j}`).toBeDefined();
        // The full label spells the term once, carries the abbreviation, and
        // ends with the common name so the ordinal is never travelling alone.
        expect(lm!.label, `d${d.n}${j} label`).toBe(`Right ${d.ordinal} ${TERM[j]}, ${d.name}`);
        // The short is the ordinal plus the joint. Neither half alone is
        // enough: "MCP" is one of five, "1st" names no structure.
        expect(lm!.short, `d${d.n}${j} short`).toBe(`${d.ordinal} ${j === "Tip" ? "tip" : j}`);
      }
    // 5 digits, 19 joint landmarks, plus the carpus.
    expect(b.landmarks.length).toBe(20);
  });

  it("gives the thumb an IP and no PIP or DIP, because it has two phalanges", () => {
    const ids = b.landmarks.map((l) => l.id);
    expect(ids).toContain("d1IP");
    expect(ids).not.toContain("d1PIP");
    expect(ids).not.toContain("d1DIP");
  });

  /**
   * REPLACES a by-construction check, it does not follow one.
   *
   * Until the part was rolled upright, the thumb's side was a property of the
   * coordinate table: the table was written in anatomical position, so the
   * thumb sat at -x and "-x is lateral on a right hand" made the whole claim.
   * The roll overrode that modelling choice - the thumb is now at +x and x no
   * longer tracks the patient's left and right on this part at all - so the
   * old assertion would have been pinning the table rather than the hand. The
   * question that still matters to a student is where the thumb comes out ON
   * THE IMAGE, which is here derived through computeImage rather than read off
   * the data.
   *
   * On a PA (yaw 180) the mirror makes display x track body x, so the +x thumb
   * lands on the viewer's RIGHT. That follows the app's display convention,
   * which is the chest's: AP and PA are both presented as seen from the front,
   * and for a hand the front is the palm. It is not a free choice this file
   * makes - it is what the shared mirror rule produces - so if the convention
   * for limbs should instead be "as the beam saw it", that is a change to the
   * mirror and this test is where it would show up.
   */
  it("projects the digits across the image in order, thumb to little finger", () => {
    const img = computeImage(b, stateFor(b, "PA"));
    expect(img.position.isLateral).toBe(false);
    const mcpX = DIGITS.map((d) => img.landmarks[`d${d.n}MCP`].display[0]);
    // Strictly ordered across the image: thumb at one end, little at the other.
    // If this ever inverts, the image is a left hand wearing right-hand labels,
    // which is the one mistake on a hand film that matters.
    for (let i = 1; i < mcpX.length; i++)
      expect(mcpX[i], `d${DIGITS[i].n} vs d${DIGITS[i - 1].n}`).toBeLessThan(mcpX[i - 1]);
    expect(mcpX[0], "thumb MCP").toBeGreaterThan(0); // viewer's right
    expect(mcpX[4], "little-finger MCP").toBeLessThan(0); // viewer's left
  });

  it("points the digits up the page, which is how a hand film is hung", () => {
    // The roll in hand.ts, asserted on the IMAGE rather than on the table, so
    // it cannot be satisfied by a table that is upright for some other reason.
    // Anatomically the digits are INFERIOR to the carpus; what is pinned here
    // is the hang, and the comment says which.
    const img = computeImage(b, stateFor(b, "PA"));
    const carpusY = img.landmarks.carpusCentre.display[1];
    for (const d of DIGITS)
      expect(img.landmarks[`d${d.n}Tip`].display[1], `d${d.n} tip`).toBeGreaterThan(carpusY);
  });
});
