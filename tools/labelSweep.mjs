/**
 * THE OVERLAP CHECK FOR LANDMARK LABELS, MEASURED IN A REAL BROWSER.
 *
 * Why this is in the repo rather than in somebody's scratch directory: the
 * comment on `labelDy` in src/data/types.ts used to say the two-row scheme for
 * the hand's MCP labels was "measured in a browser ... see the overlap check
 * in the shot script", and that script was nowhere. Nobody could re-run the
 * measurement that justified the constant, so when projection moved the points
 * the constant was carried into states it had never been checked against. An
 * instrument only as wide as the states somebody once enumerated is how the
 * collisions shipped.
 *
 * WHAT THIS MEASURES THAT THE SUITE CANNOT. `npm test` has
 * tests/labelLayout.test.ts, which runs the real placement rule over 180
 * control states per preset and asserts no two ESTIMATED boxes overlap. It
 * cannot measure a glyph: jsdom has no text metrics, so every `getBBox` there
 * is zero. This drives the built app in Chrome and compares
 * `getBoundingClientRect` boxes, which are VIEWPORT pixels and therefore
 * comparable across differently-transformed SVG groups.
 *
 *   getBBox IS NOT. It returns a box in each element's own local user space.
 *   Comparing those across groups reported two confident, specific, wholly
 *   false overlaps on this app before — the kind of false positive that is
 *   credible because it names real strings. If you measure overlap, measure it
 *   here or resolve to a common space yourself.
 *
 * It also separates two questions that look alike. A label whose box is off
 * the receptor while its own DOT is off too is clipped away entirely and is
 * not a defect; a label running off the film with its dot still on it is a
 * half-readable name, and is. The report counts them apart.
 *
 * USAGE
 *
 *   npm run build
 *   CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
 *   PLAYWRIGHT_MODULE=/path/to/playwright \
 *     node tools/labelSweep.mjs dist
 *
 *   node tools/labelSweep.mjs dist --metrics    # the width table for the test
 *   node tools/labelSweep.mjs dist --json out.json
 *
 * Playwright is NOT a dependency of this package, deliberately: it would be
 * installed by `npm ci` in the Pages workflow for every deploy, to run a check
 * that needs a browser the workflow does not have. Point PLAYWRIGHT_MODULE at
 * an installation, or install it alongside.
 *
 * EXIT CODES. 0 clean, 1 a defect was measured, 2 COULD NOT RUN. The third is
 * separate on purpose: a check that cannot run must not be reported as a check
 * that passed, and it must not be silently skipped either.
 */
import { createReadStream, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const argv = process.argv.slice(2);
const distArg = argv.find((a) => !a.startsWith("--"));
const wantMetrics = argv.includes("--metrics");
const jsonOut = argv.includes("--json") ? argv[argv.indexOf("--json") + 1] : null;
const port = Number(process.env.PORT) || 4273;

const die = (code, msg) => {
  console.error(msg);
  process.exit(code);
};

if (!distArg) die(2, "usage: node tools/labelSweep.mjs <dist-dir> [--metrics] [--json out.json]");
const root = resolve(distArg);
try {
  if (!statSync(join(root, "index.html")).isFile()) throw new Error("no index.html");
} catch {
  die(2, `COULD NOT RUN: ${root} is not a built app — run \`npm run build\` first`);
}

const chromePath = process.env.CHROME_PATH;
if (!chromePath) die(2, "COULD NOT RUN: set CHROME_PATH to a Chrome or Chromium binary");

let chromium;
try {
  const mod = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
  chromium = (mod.default ?? mod).chromium;
  if (!chromium) throw new Error("no chromium export");
} catch (e) {
  die(2, `COULD NOT RUN: playwright is not resolvable (${e.message}). Set PLAYWRIGHT_MODULE.`);
}

// ---- static server, the same shape as the repo's server.mjs ---------------
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
};
const server = createServer((req, res) => {
  const rel = normalize(decodeURIComponent((req.url ?? "/").split("?")[0])).replace(/^([/\\]|\.\.)+/, "");
  let file = join(root, rel);
  try {
    if (!file.startsWith(root) || !statSync(file).isFile()) file = join(root, "index.html");
  } catch {
    file = join(root, "index.html");
  }
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-cache" });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(port, "127.0.0.1", r));

const browser = await chromium.launch({ executablePath: chromePath, headless: true });
// The viewport the class uses. The receptor is drawn to fit it, so the pixels
// per image cm — and therefore what counts as a readable gap — depend on it.
const page = await browser.newPage({ viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });

/**
 * Read the radiograph's text boxes, in viewport pixels.
 *
 * A LANDMARK LABEL IS IDENTIFIED FROM THE DRAWING, not from a class added for
 * this script: it is the only `<text>` that shares a `<g>` with the circle it
 * names. So this measures the markup that ships.
 */
const measure = () =>
  page.locator(".radiograph svg").evaluate((svg) => {
    // The FILM, not the SVG: the viewBox is padded by 1.5 cm all round, so the
    // SVG's own box is 3 cm wider than the receptor in each direction.
    //
    // AND NOT THE CLIP PATH EITHER. `#ir-clip rect` is the same geometry and
    // lives inside <defs>, which is not rendered — getBoundingClientRect on it
    // returns all zeros, every box falls "outside" it, and this script reported
    // 2516 off-film labels with a confident zero defects.
    const film = [...svg.querySelectorAll("rect")].find((r) => r.getAttribute("fill") === "#040404");
    if (!film) throw new Error("no film rect found");
    const fb = film.getBoundingClientRect();
    if (!(fb.width > 1 && fb.height > 1)) throw new Error(`film rect is degenerate: ${JSON.stringify(fb)}`);
    const pxPerCm = svg.getScreenCTM().a;

    const texts = [];
    for (const el of svg.querySelectorAll("text")) {
      const text = (el.textContent || "").trim();
      if (!text) continue;
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) continue;
      const circle = el.parentElement?.querySelector(":scope > circle");
      texts.push({
        text,
        kind: circle ? "label" : el.closest("g.orientation-markers") ? "marker" : "furniture",
        x: r.x, y: r.y, right: r.right, bottom: r.bottom,
        // In SVG, computed font-size is already in user units, which here ARE
        // image cm. Dividing it by pxPerCm — which the first version of this
        // did — is wrong by a factor of pxPerCm.
        fontCm: parseFloat(getComputedStyle(el).fontSize),
        widthCm: r.width / pxPerCm,
        dotOnFilm: circle
          ? (() => {
              const c = circle.getBoundingClientRect();
              return c.x >= fb.x && c.right <= fb.right && c.y >= fb.y && c.bottom <= fb.bottom;
            })()
          : null,
      });
    }

    const inFilm = (t, pad = 0.5) =>
      t.x >= fb.x - pad && t.right <= fb.right + pad && t.y >= fb.y - pad && t.bottom <= fb.bottom + pad;

    const overlaps = [];
    for (let i = 0; i < texts.length; i++)
      for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i], b = texts[j];
        const w = Math.min(a.right, b.right) - Math.max(a.x, b.x);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
        // More than a pixel in BOTH directions. A shared sliver at a corner is
        // not what makes text unreadable.
        if (w > 1 && h > 1)
          overlaps.push({ a: a.text, b: b.text, kinds: [a.kind, b.kind].sort().join("+"), areaPx: +(w * h).toFixed(1) });
      }

    return {
      labels: texts.filter((t) => t.kind === "label").map((t) => ({ text: t.text, fontCm: t.fontCm, widthCm: t.widthCm })),
      labelCount: texts.filter((t) => t.kind === "label").length,
      overlaps,
      // The defect: a label running off the film with its own dot still on it.
      clipped: texts.filter((t) => t.kind === "label" && t.dotOnFilm && !inFilm(t)).map((t) => t.text),
    };
  });

async function setSliders(c) {
  await page.evaluate((c) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    const labels = [...document.querySelectorAll("label.slider")];
    for (const [needle, value] of Object.entries(c)) {
      const label = labels.find((l) => (l.textContent || "").includes(needle));
      if (!label) throw new Error(`no slider labelled ${needle}`);
      const input = label.querySelector('input[type="range"]');
      setter.call(input, String(value));
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, c);
}

const parts = await page.evaluate(() =>
  [...document.querySelectorAll(".body-picker select option")].map((o) => o.value),
);
// A build with no part selector has exactly one part. Falling through with an
// EMPTY list is how this reported a clean zero for a build it never touched.
if (!parts.length) parts.push(null);

const UNITS = ["cm", "inches", "both"];
// The sign corners of the four positioning controls at the UI's own limits
// (src/components/Controls/Controls.tsx), plus neutral.
const CORNERS = [{ rot: 0, lord: 0, tilt: 0, cr: 0 }];
for (const rot of [-60, 60])
  for (const lord of [-30, 40])
    for (const tilt of [-30, 30])
      for (const cr of [-40, 40]) CORNERS.push({ rot, lord, tilt, cr });

const rows = [];
const widths = new Map();
let states = 0;

for (const part of parts) {
  if (part) await page.selectOption(".body-picker select", part);
  await page.waitForTimeout(60);
  const presets = await page.evaluate(() =>
    [...document.querySelectorAll(".preset-grid button")].map((b) => b.textContent.trim()),
  );
  const hasUnits = await page.evaluate(() => !!document.querySelector('[aria-label="Units"] button'));
  for (const units of hasUnits ? UNITS : ["cm"]) {
    if (hasUnits)
      await page.evaluate((u) => {
        const btn = [...document.querySelectorAll('[aria-label="Units"] button')].find((b) => b.textContent.trim() === u);
        if (!btn) throw new Error(`no units button ${u}`);
        btn.click();
      }, units);
    // The trail is what puts the movement panel on the image, and the panel is
    // furniture a label must stay off. Swept with it on as well as off, or the
    // state the panel exists in is never visited.
    for (const trail of [false, true]) {
      await page.evaluate((on) => {
        const t = [...document.querySelectorAll("label.toggle")].find((l) => /Trail/.test(l.textContent || ""));
        const input = t?.querySelector('input[type="checkbox"]');
        if (input && input.checked !== on) input.click();
      }, trail);
      for (const presetName of presets) {
        await page.evaluate((n) => {
          [...document.querySelectorAll(".preset-grid button")].find((b) => b.textContent.trim() === n).click();
        }, presetName);
        await page.waitForTimeout(25);
        for (const c of CORNERS) {
          await setSliders({
            "Rotation about long axis": c.rot,
            "Lordotic angle": c.lord,
            "Tilt (lateral lean)": c.tilt,
            "Central ray angle": c.cr,
          });
          await page.waitForTimeout(25);
          const m = await measure();
          states++;
          for (const l of m.labels) {
            const perFont = l.widthCm / l.fontCm;
            if (!(widths.get(l.text) >= perFont)) widths.set(l.text, perFont);
          }
          rows.push({
            tag: `${part ?? "chest"}|${units}|trail${trail ? "On" : "Off"}|${presetName}|r${c.rot}l${c.lord}t${c.tilt}c${c.cr}`,
            labelCount: m.labelCount,
            overlaps: m.overlaps,
            clipped: m.clipped,
          });
        }
      }
    }
  }
  process.stderr.write(`  ${part ?? "chest"}: ${states} states\n`);
}

await browser.close();
server.close();

// ---- premises. A sweep that visited nothing, or measured no label, reports
// no defect, and that reads exactly like a pass. -----------------------------
if (states === 0) die(2, "COULD NOT RUN: visited 0 states");
if (rows.every((r) => r.labelCount === 0)) die(2, "COULD NOT RUN: measured no label in any state");

if (wantMetrics) {
  console.log("// paste into MEASURED_WIDTH_PER_FONT_CM in tests/labelLayout.test.ts");
  for (const [text, perFont] of [...widths].sort((a, b) => a[0].localeCompare(b[0])))
    console.log(`  ["${text}", ${perFont.toFixed(4)}],`);
  console.log(`// n = ${widths.size}`);
}

const labelLabel = rows.filter((r) => r.overlaps.some((o) => o.kinds === "label+label"));
const labelOther = rows.filter((r) => r.overlaps.some((o) => o.kinds.includes("label") && o.kinds !== "label+label"));
const clipped = rows.filter((r) => r.clipped.length);
if (jsonOut) writeFileSync(resolve(jsonOut), JSON.stringify({ states, rows }, null, 1));

console.log(`\nstates swept: ${states}   distinct labels measured: ${widths.size}`);
console.log(`label over label        : ${labelLabel.length}`);
console.log(`label over furniture    : ${labelOther.length}`);
console.log(`label off the film      : ${clipped.length}`);
for (const r of [...labelLabel, ...labelOther].slice(0, 20))
  console.log(`  ${r.tag}  ${r.overlaps.filter((o) => o.kinds.includes("label")).map((o) => `"${o.a}"/"${o.b}" ${o.areaPx}px²`).join("  ")}`);
for (const r of clipped.slice(0, 20)) console.log(`  ${r.tag}  off the film: ${r.clipped.join(", ")}`);

const bad = labelLabel.length + labelOther.length + clipped.length;
if (bad) die(1, `\nFAIL: ${bad} states carry a label a student cannot read.`);
console.log("\nOK: no label overlaps another, the furniture, or the edge of the film.");
