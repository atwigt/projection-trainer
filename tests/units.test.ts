import { describe, expect, it } from "vitest";
import { bodyParts } from "../src/data/bodyParts";
import { chestScenarios } from "../src/data/scenarios/chest";
import {
  CM_PER_INCH,
  DEFAULT_UNITS,
  UNIT_CHOICES,
  type Units,
  expandLengths,
  formatLength,
  hasLengthToken,
  lengthToken,
} from "../src/geometry/units";
import { runScenario } from "../src/learning/runScenario";

const ALL_UNITS: Units[] = ["cm", "in", "both"];

describe("length formatting", () => {
  it("writes a cm value in each unit, native unit first under both", () => {
    expect(formatLength(2.54, "cm", "cm")).toBe("2.5 cm");
    expect(formatLength(2.54, "cm", "in")).toBe("1.0 in");
    expect(formatLength(2.54, "cm", "both")).toBe("2.5 cm · 1.0 in");
  });

  it("writes an inch-native value without a round trip through cm", () => {
    // 72 inches is the chest SID. Under inches it must print the number the
    // author wrote, not 72.0-something recovered from 182.88 cm.
    expect(formatLength(72, "in", "in", 0)).toBe("72 in");
    expect(formatLength(72, "in", "cm", 0)).toBe("183 cm");
    expect(formatLength(72, "in", "both", 0)).toBe("72 in · 183 cm");
  });

  it("honours the requested number of decimals", () => {
    expect(formatLength(5, "cm", "cm", 0)).toBe("5 cm");
    expect(formatLength(5, "cm", "in", 2)).toBe("1.97 in");
  });

  it("marks a positive signed value in both halves, and never marks zero", () => {
    // The sign is the character that says a landmark changed sides, so a
    // `both` reading must not put it on only one of the two numbers.
    expect(formatLength(2.7, "cm", "both", 1, true)).toBe("+2.7 cm · +1.1 in");
    expect(formatLength(-2.7, "cm", "both", 1, true)).toBe("-2.7 cm · -1.1 in");
    expect(formatLength(0, "cm", "cm", 1, true)).toBe("0.0 cm");
  });

  it("keeps the mark on a positive value that ROUNDS to zero", () => {
    // Deliberate, and it is what the facts table did before this function
    // existed: 0.04 cm is a positive offset and the row says so. Deriving the
    // mark from the rounded text instead would drop it on exactly the
    // near-symmetric rows where the direction is the only information left.
    expect(formatLength(0.04, "cm", "cm", 1, true)).toBe("+0.0 cm");
  });

  it("converts by 2.54 and nothing else", () => {
    expect(CM_PER_INCH).toBe(2.54);
    for (const v of [0.1, 1, 2.54, 18, 182.88]) {
      const inches = Number(formatLength(v, "cm", "in", 4).replace(" in", ""));
      expect(inches).toBeCloseTo(v / 2.54, 4);
    }
  });
});

describe("length tokens", () => {
  it("expands to exactly what one round of toFixed would have printed", () => {
    // THE DEFAULT-UNCHANGED PROPERTY, derived rather than asserted string by
    // string. Every readout in the app used to be `value.toFixed(1) + " cm"`;
    // if expanding a token at "cm" reproduces that for any value, then the
    // default display cannot have moved.
    //
    // It is also the guard on the token's own precision. The token carries 6
    // decimals; carrying 3 would round twice and turn 1.2495 into "1.3" where
    // the app printed "1.2". That value is in the sweep below.
    const values = [
      0, 0.04, 0.05, 0.1, 1.2495, 1.25, 1.2449999, 2.699999, 2.7, 9.94, 15.680178,
      18, 72.5, 182.88, 1234.5678,
    ];
    for (const v of values)
      for (const sign of [1, -1]) {
        const expected = `${(sign * v).toFixed(1)} cm`;
        expect(expandLengths(lengthToken(sign * v), "cm"), `${sign * v}`).toBe(expected);
      }
  });

  it("leaves text with no token alone, in every unit", () => {
    const plain = "Rotation present: the midpoint sits toward the patient's left.";
    for (const u of ALL_UNITS) expect(expandLengths(plain, u)).toBe(plain);
  });

  it("expands every token in a string and leaves none behind", () => {
    const t = `from ${lengthToken(2.3)} to ${lengthToken(4.1)} and {72in:0}`;
    expect(hasLengthToken(t)).toBe(true);
    for (const u of ALL_UNITS) {
      const out = expandLengths(t, u);
      expect(hasLengthToken(out), u).toBe(false);
      expect(out, u).not.toContain("{");
    }
    expect(expandLengths(t, "cm")).toBe("from 2.3 cm to 4.1 cm and 183 cm");
    expect(expandLengths(t, "in")).toBe("from 0.9 in to 1.6 in and 72 in");
  });

  it("round-trips a hand-written token with and without a precision suffix", () => {
    expect(expandLengths("{3cm:0}", "cm")).toBe("3 cm");
    expect(expandLengths("{3cm}", "cm")).toBe("3.0 cm");
    expect(expandLengths("{-1.5cm}", "cm")).toBe("-1.5 cm");
  });

  it("does not let a stale lastIndex change the answer", () => {
    // `hasLengthToken` and `expandLengths` share a pattern. A single /g regex
    // would carry lastIndex between calls and make the second answer depend on
    // the first, so the module keeps two copies; this is what proves it.
    const t = lengthToken(1);
    for (let i = 0; i < 5; i++) {
      expect(hasLengthToken(t)).toBe(true);
      expect(expandLengths(t, "cm")).toBe("1.0 cm");
    }
  });
});

describe("the unit setting itself", () => {
  it("defaults to cm, which is what the class is already reading", () => {
    expect(DEFAULT_UNITS).toBe("cm");
  });

  it("offers exactly the three choices, each with a label", () => {
    expect(UNIT_CHOICES.map((c) => c.id)).toEqual(["cm", "in", "both"]);
    for (const c of UNIT_CHOICES) expect(c.label.trim().length).toBeGreaterThan(0);
  });
});

/**
 * THE RULE THAT KEEPS THE CONVERSION COMPLETE.
 *
 * A unit option that converts the readouts and leaves a centimetre buried in a
 * scenario sentence is half a fix, and the half left behind reads as current.
 * So rather than listing the sentences that were converted — a list that says
 * nothing about the next one somebody writes — this asserts the property: no
 * scenario string may state a length in centimetres except through a token.
 *
 * Scope, said plainly because a scan's scope is a claim: this reads the fixed
 * wording of every scenario AND the facts and explanations that `evaluate()`
 * builds from the projected images, which is where the computed numbers are.
 *
 * The inch marks (72″, 40″) are deliberately NOT tokenised and are therefore
 * not caught by this: see the UNITS note at the top of Controls.tsx for why
 * the one quantity radiography quotes in inches stays in inches.
 */
describe("no scenario states a length outside a token", () => {
  /** Every string a scenario can put in front of a reader, unexpanded. */
  const scenarioStrings = (): { where: string; text: string }[] => {
    const out: { where: string; text: string }[] = [];
    for (const [id, entry] of Object.entries(bodyParts))
      for (const sc of entry.scenarios) {
        const w = `${id}/${sc.id}`;
        out.push({ where: `${w} title`, text: sc.title });
        out.push({ where: `${w} prompt`, text: sc.prompt });
        out.push({ where: `${w} question`, text: sc.question });
        sc.choices.forEach((c, i) => out.push({ where: `${w} choice[${i}]`, text: c.text }));
        // The computed half. This is the expensive bit and the reason the
        // check is worth having: these sentences are built from measurements.
        const run = runScenario(entry.body, sc);
        run.evaluation.explanation.forEach((t, i) =>
          out.push({ where: `${w} explanation[${i}]`, text: t }),
        );
        run.evaluation.facts.forEach((f, i) =>
          out.push({ where: `${w} fact[${i}].label`, text: f.label }),
        );
      }
    return out;
  };

  it("reached the scenarios it is meant to vouch for", () => {
    // A sweep that reached nothing reports no offenders, which reads exactly
    // like a clean result. The chest is the only part with scenarios today.
    const all = scenarioStrings();
    expect(chestScenarios.length).toBeGreaterThan(0);
    expect(all.length).toBeGreaterThan(50);
    expect(all.filter((s) => s.where.includes("explanation")).length).toBeGreaterThan(0);
    expect(all.some((s) => hasLengthToken(s.text)), "no token found at all").toBe(true);
  });

  it("states no centimetre value except through a token", () => {
    const offenders: string[] = [];
    for (const { where, text } of scenarioStrings()) {
      // Remove the tokens first: a token legitimately contains digits followed
      // by "cm", so scanning the raw string would flag every correct one.
      const stripped = text.replace(/\{[+-]?\d+(?:\.\d+)?(?:cm|in)(?::\d+)?\}/g, "⟨len⟩");
      const bare = stripped.match(/-?\d+(?:\.\d+)?\s*(?:cm|centimet(?:re|er)s?)\b/gi);
      if (bare) offenders.push(`${where}: ${bare.join(", ")}`);
    }
    expect(offenders, "write the length with lengthToken() so the unit setting reaches it").toEqual(
      [],
    );
  });

  it("leaves no token unexpanded in any unit, and changes the text when asked", () => {
    const all = scenarioStrings();
    const withTokens = all.filter((s) => hasLengthToken(s.text));
    expect(withTokens.length, "premise: some scenario text carries a length").toBeGreaterThan(0);
    for (const u of ALL_UNITS)
      for (const { where, text } of all) {
        const out = expandLengths(text, u);
        expect(hasLengthToken(out), `${where} in ${u}`).toBe(false);
      }
    // And the setting actually does something: every tokenised string reads
    // differently in inches than in cm. Without this the whole feature could
    // be wired to a formatter that ignored its argument.
    for (const { where, text } of withTokens)
      expect(expandLengths(text, "in"), where).not.toBe(expandLengths(text, "cm"));
  });
});
