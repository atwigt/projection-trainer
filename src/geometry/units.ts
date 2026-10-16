/**
 * Display units for lengths.
 *
 * The model is in centimetres everywhere and stays that way: every coordinate,
 * every projected position and every measurement in `image.ts` is cm, and this
 * module never touches them. All it does is decide how a length is WRITTEN.
 *
 * WHY TOKENS RATHER THAN A `units` ARGUMENT EVERYWHERE.
 *
 * A length reaches the screen from two kinds of place. Some are live readouts
 * rendered every frame (the measurements table, the readout drawn on the
 * image), and those could take the unit as an argument. But the scenario
 * explanations are built ONCE, by `evaluate()` inside `runScenario`, from the
 * projected images — and that happens when the scenario is opened, not when it
 * is rendered. Threading units into `evaluate` would mean re-running the whole
 * scenario whenever the unit setting changed, and then the facts table and the
 * prose would be two separately-computed sets of numbers that have to agree.
 *
 * So instead the text-producing code emits a TOKEN carrying the value and its
 * native unit — `{1.2cm}`, `{72in:0}` — and the components expand those tokens
 * at render time with `expandLengths`. One mechanism covers live readouts,
 * baked scenario prose and fixed scenario wording alike; a unit change is a
 * pure re-render of text built from numbers that were computed once.
 *
 * The property that makes this safe to merge toward a site a class is using:
 * `expandLengths(t, "cm")` reproduces, byte for byte, the string the app
 * printed before this module existed. The default is therefore unchanged by
 * construction rather than by inspection — see `tests/units.test.ts`.
 */

export type Units = "cm" | "in" | "both";

/** The unit a token's number is written in. */
export type NativeUnit = "cm" | "in";

export const UNIT_CHOICES: { id: Units; label: string }[] = [
  { id: "cm", label: "cm" },
  { id: "in", label: "inches" },
  { id: "both", label: "both" },
];

export const CM_PER_INCH = 2.54;

export const DEFAULT_UNITS: Units = "cm";

/** Separator between the two halves of a `both` reading. */
const BOTH_SEP = " · ";

/**
 * Write `value` (given in `native`) for the chosen display units.
 *
 * Under `both` the token's NATIVE unit leads. That is deliberate: a length the
 * app computes in cm reads "2.7 cm · 1.1 in", while an SID the app has always
 * quoted in inches reads "72 in · 183 cm" — the same order the SID readout
 * already used before there was a unit setting.
 *
 * `signed` forces a leading `+` on positive values, for a quantity whose
 * direction is the point. It is applied to BOTH halves of a `both` reading: a
 * sign on the first number only would read as a sign on the pair, and the
 * character it is there to deliver is the one saying a landmark changed sides.
 */
export function formatLength(
  value: number,
  native: NativeUnit,
  units: Units,
  digits = 1,
  signed = false,
): string {
  const cm = native === "cm" ? value : value * CM_PER_INCH;
  const inch = native === "cm" ? value / CM_PER_INCH : value;
  // Keyed on the sign of the VALUE, not of the rounded text. A value of 0.04
  // rounds to "0.0" and still earns its "+", which is what the facts table
  // printed before this function existed; deriving the mark from the text
  // instead would silently drop it on exactly those near-zero rows. Both
  // halves share one mark because cm and inches cannot differ in sign.
  const plus = signed && value > 0 ? "+" : "";
  const asCm = `${plus}${cm.toFixed(digits)} cm`;
  const asIn = `${plus}${inch.toFixed(digits)} in`;
  if (units === "cm") return asCm;
  if (units === "in") return asIn;
  return native === "cm" ? `${asCm}${BOTH_SEP}${asIn}` : `${asIn}${BOTH_SEP}${asCm}`;
}

/**
 * A length token for embedding in text that will be expanded later.
 *
 * `digits` is carried in the token rather than applied now, because the number
 * of decimals that reads well depends on the unit the reader ends up choosing
 * and on the quantity: a 5 cm scale bar wants none, an SC-joint offset wants
 * one.
 */
export function lengthToken(value: number, native: NativeUnit = "cm", digits = 1): string {
  // The number is written plainly rather than via toString(), which can produce
  // exponent forms, and at HIGHER precision than it will be displayed at. The
  // extra decimals are what stop the token from rounding twice: rounding to 3
  // places here and then to 1 at render turns 1.2495 into "1.3", where the one
  // rounding the app used to do gives "1.2". Six places is far past any
  // reachable value's significance, so expansion reproduces a single round of
  // toFixed() on the original number.
  return `{${value.toFixed(6)}${native}${digits === 1 ? "" : `:${digits}`}}`;
}

/**
 * Matches one length token: an optionally-signed decimal, `cm` or `in`, and an
 * optional `:<digits>` precision.
 *
 * Two copies on purpose. A `/g` regex carries `lastIndex` between calls, so a
 * shared instance would make `hasLengthToken` depend on who tested it last.
 */
const TOKEN_G = /\{([+-]?\d+(?:\.\d+)?)(cm|in)(?::(\d+))?\}/g;
const TOKEN_ONE = /\{([+-]?\d+(?:\.\d+)?)(cm|in)(?::(\d+))?\}/;

/** True if `text` still contains a length token. */
export const hasLengthToken = (text: string): boolean => TOKEN_ONE.test(text);

/**
 * Replace every length token in `text` with a reading in `units`.
 *
 * Text with no tokens is returned unchanged, so this is safe to apply to any
 * string a component is about to render.
 */
export function expandLengths(text: string, units: Units): string {
  return text.replace(TOKEN_G, (_all, num: string, native: string, digits?: string) =>
    formatLength(Number(num), native as NativeUnit, units, digits === undefined ? 1 : Number(digits)),
  );
}
