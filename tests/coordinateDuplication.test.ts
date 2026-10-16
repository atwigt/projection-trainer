import { describe, expect, it } from "vitest";

/**
 * NO COORDINATE IS WRITTEN TWICE IN A BODY-PART FILE.
 *
 * The defect class: a landmark's position spelled out as a literal, and the
 * same numbers spelled out again in the primitive it names. Nothing goes wrong
 * until somebody corrects one of them — then the bone moves and the landmark
 * naming it stays behind, silently, because no test compares two literals that
 * were never connected. That is exactly what happened to the chest's
 * manubrium: it was half a vertebral pitch out, live in front of a class, with
 * `SC_JOINT`, `jn`, `xiphoid` and `rClavMid` all retyping coordinates from the
 * geometry.
 *
 * Closing it on one file fixes one file. This asserts the RULE, so a sixth
 * body part cannot arrive with the same shape of defect, and so the next
 * person to retype a coordinate finds out immediately rather than after
 * somebody edits one copy.
 *
 * The sweep found NINE duplications across four files when it was written —
 * four in pelvis.ts, three in elbow.ts, one in shoulder.ts and one in hand.ts
 * — against the two that had been reported by reading. That gap is the reason
 * it is a scan and not a checklist.
 *
 * SCOPE, stated because a sweep's scope is a claim. It reads the two forms a
 * coordinate is actually written in here: a bracketed `[x, y, z]` triple, and
 * the leading three arguments of `box(...)` / `roundedBox(...)`, which is a
 * centre. It does NOT see a coordinate assembled some third way — through
 * variables, arithmetic, or a helper it does not know about. What it does see
 * is every form currently in use, and `the extractor reaches every file` below
 * pins that it is reading all five of them rather than quietly matching
 * nothing. Comments are stripped first, so prose that quotes a coordinate —
 * including the comments explaining these very fixes — cannot trip it.
 */

const SOURCES = import.meta.glob("../src/data/bodyParts/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const name = (p: string) => p.split("/").pop()!;

/** `[x, y, z]`, the form a point literal takes. */
const BRACKET = /\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*[,\]]/g;
/** `box(cx, cy, cz, ...)` — a centre passed as three positional arguments. */
const BOXCALL = /\b(?:box|roundedBox)\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,/g;

/** Source with block and line comments removed. */
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((l) => l.replace(/\/\/.*$/, ""))
    .join("\n");
}

/** Every coordinate in `src`, as "x,y,z" -> the 1-based lines it appears on. */
function coordinates(src: string): Map<string, number[]> {
  const code = stripComments(src);
  const out = new Map<string, number[]>();
  for (const rx of [BRACKET, BOXCALL]) {
    rx.lastIndex = 0;
    for (let m = rx.exec(code); m !== null; m = rx.exec(code)) {
      const key = [m[1], m[2], m[3]].map(Number).join(",");
      const line = code.slice(0, m.index).split("\n").length;
      out.set(key, [...(out.get(key) ?? []), line]);
    }
  }
  return out;
}

const FILES = Object.entries(SOURCES).filter(([p]) => name(p) !== "index.ts");

describe("coordinate duplication in body-part data", () => {
  it("the extractor reaches every file, and finds coordinates in each", () => {
    // The premise. A sweep that matched nothing would report no duplicates and
    // read exactly like a clean bill of health.
    const names = FILES.map(([p]) => name(p)).sort();
    expect(names).toEqual(["chest.ts", "elbow.ts", "hand.ts", "pelvis.ts", "shoulder.ts"]);
    for (const [path, src] of FILES) {
      const n = [...coordinates(src).values()].reduce((a, v) => a + v.length, 0);
      expect(n, `${name(path)}: extractor found no coordinates at all`).toBeGreaterThan(5);
    }
  });

  it("catches a duplicate when there is one", () => {
    // The guard, watched failing. Without this the rule below is a check that
    // has only ever passed, which is the state the model was already in.
    const planted = `
      const SOMEWHERE: Vec3 = [1.5, -2.5, 3.5];
      const bone = { points: box(1.5, -2.5, 3.5, 1, 1, 1) };
      const other = { points: [[9, 9, 9], [1.5, -2.5, 3.5]] };
    `;
    const dupes = [...coordinates(planted)].filter(([, lines]) => new Set(lines).size > 1);
    expect(dupes.map(([k]) => k)).toEqual(["1.5,-2.5,3.5"]);
    // And it does not flag a coordinate that genuinely appears once.
    expect(dupes.map(([k]) => k)).not.toContain("9,9,9");
  });

  it("does not trip on a coordinate quoted in a comment", () => {
    // The comments added by these very fixes quote the coordinates they
    // removed. If stripping ever broke, every one of them would go red.
    const commented = `
      /** Both used to spell out [0.1, 5.4, 0.2] separately. */
      const CARPUS: Vec3 = [0.1, 5.4, 0.2]; // was box(0.1, 5.4, 0.2, ...)
    `;
    const dupes = [...coordinates(commented)].filter(([, l]) => new Set(l).size > 1);
    expect(dupes).toEqual([]);
  });

  it.each(FILES.map(([p, s]) => [name(p), s] as const))(
    "%s writes every coordinate once",
    (file, src) => {
      const offenders = [...coordinates(src)]
        .filter(([, lines]) => new Set(lines).size > 1)
        .map(([k, lines]) => `[${k}] on lines ${[...new Set(lines)].sort((a, b) => a - b).join(", ")}`);
      expect(
        offenders,
        `${file}: name the coordinate once and reference it from both places — ` +
          `a literal retyped in a primitive and a landmark is how a bone gets ` +
          `corrected while the landmark naming it stays behind`,
      ).toEqual([]);
    },
  );
});
