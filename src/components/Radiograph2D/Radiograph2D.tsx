import { useMemo } from "react";
import type { Landmark } from "../../data/types";
import { geometryWarning } from "../../geometry/geometryWarningText";
import { type Shape2D, lineXAt } from "../../geometry/image";
import { offsetShort } from "../../geometry/measurementText";
import {
  MIN_VISIBLE_MOVEMENT_CM,
  MOVEMENT_HEADING,
  landmarkMovements,
  movementFigure,
} from "../../geometry/movement";
import { expandLengths, formatLength } from "../../geometry/units";
import {
  MOVE_PANEL_BASE,
  SCALE_BAR,
  movementPanelBottomCm,
  movementPanelLayout,
  scaleBarBand,
} from "./movementPanelLayout";
import { type Box, type Placement, fixedFurniture, placeLabels } from "./labelLayout";
import type { Vec2 } from "../../geometry/vec";
import { body, useStore } from "../../state/store";
import { useImage, useReferenceImage } from "../../state/useImage";
import { BONE_HIGHLIGHT } from "../highlight";

/** SVG y runs downward; image coordinates run upward. */
const pt = (p: Vec2) => `${p[0].toFixed(3)},${(-p[1]).toFixed(3)}`;
const path = (pts: Vec2[]) => pts.map(pt).join(" ");

const LAYER_STYLE: Record<Shape2D["layer"], { fill: string; opacity: number; stroke?: string }> = {
  soft: { fill: "#4b4b4b", opacity: 1 },
  air: { fill: "#0d0d0d", opacity: 0.85 },
  organ: { fill: "#5a5a5a", opacity: 0.9 },
  bone: { fill: "#f2f2f2", opacity: 0.38, stroke: "#f2f2f2" },
};

function ShapeView({ s }: { s: Shape2D }) {
  const st = LAYER_STYLE[s.layer];
  if (s.kind === "polyline")
    return (
      <polyline
        points={path(s.points)}
        fill="none"
        stroke={st.fill}
        strokeOpacity={(st.opacity + 0.12) * s.density}
        strokeWidth={s.width}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ mixBlendMode: "screen" }}
      />
    );
  return (
    <polygon
      points={path(s.points)}
      fill={st.fill}
      fillOpacity={st.opacity * s.density}
      style={s.layer === "bone" ? { mixBlendMode: "screen" } : undefined}
    />
  );
}

/**
 * A picked-out bone, drawn as an outline over the finished image.
 *
 * It is a SECOND PASS rather than a restyling of `ShapeView`, for two reasons.
 * The shapes above are drawn inside the `soften` blur, which is what makes the
 * image read as a radiograph and which would smear a highlight into a glow; and
 * a second pass that iterates the highlighted set renders exactly nothing when
 * the set is empty, so the default image is untouched by construction rather
 * than by a `highlighted ? a : b` on every attribute of every shape.
 *
 * Outline rather than fill: the point of comparison is where the bone's EDGE
 * falls against its neighbours, and filling it in would hide the superimposed
 * structures that are the whole subject of the exercise.
 */
function HighlightShape({ s }: { s: Shape2D }) {
  if (s.kind === "polyline")
    return (
      <polyline
        points={path(s.points)}
        fill="none"
        stroke={BONE_HIGHLIGHT.image}
        strokeWidth={s.width}
        strokeOpacity={0.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  return (
    <polygon
      points={path(s.points)}
      fill={BONE_HIGHLIGHT.image}
      fillOpacity={0.14}
      stroke={BONE_HIGHLIGHT.image}
      strokeWidth={BONE_HIGHLIGHT.imageStrokeCm}
      strokeLinejoin="round"
    />
  );
}

/**
 * Layout of the degenerate-geometry banner, in image cm from the top edge of
 * the receptor. Kept together so the panel can be sized from the baselines.
 */
const BANNER = { offsetTop: 4.6, titleGap: 2.5, firstLineGap: 4.3, lineHeight: 1.25, padBottom: 0.6 };

// The scale bar's geometry lives in ./movementPanelLayout.ts, because the
// movement panel has to stay off it and a second copy here would be a second
// copy that drifts. The bar is DRAWN from those numbers and its caption is
// WRITTEN from them, so the two cannot disagree: it used to be a 5 in the
// caption against a 6.2-minus-1.2 in the lines.

/**
 * The measurement readout drawn at the bottom-left of the image, and the
 * sizing of the dark panel behind it.
 *
 * The panel used to be a flat `width={24}`, which fitted the strings that
 * existed when it was written. It does not fit "2.5 cm · 1.0 in": measured in
 * a browser with getBBox, the `both` unit setting makes these strings about a
 * fifth longer and they overran the panel by 1.12 cm, printing white text over
 * bright anatomy. (They stay on the receptor — this is legibility, not a label
 * off the film.)
 *
 * So the width is estimated from the longest line instead. `CHAR_CM` is the
 * per-character advance at `FONT_CM`, measured from that same browser run
 * rather than guessed: 21.15 cm over 44 characters in cm, 24.62 over 53 in
 * both, i.e. 0.48–0.49, rounded up to 0.52 so the estimate errs wide.
 *
 * `Math.max(MIN_W, …)` keeps the default EXACTLY as it was: in cm and in
 * inches the estimate comes out under 24, so the panel a student sees today is
 * unchanged and only the longer `both` strings grow it.
 */
const READOUT = { FONT_CM: 0.95, CHAR_CM: 0.52, PAD_CM: 1, MIN_W: 24 };

// The movement panel's sizing lives in ./movementPanelLayout.ts, because it
// has to be computed from the receptor and the strings rather than written
// down, and because a test has to be able to call it.

function Arrow({ from, to, color }: { from: Vec2; to: Vec2; color: string }) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  // Degenerate only. Whether an arrow is worth drawing at all is the caller's
  // decision and it uses MIN_VISIBLE_MOVEMENT_CM, so that threshold is not
  // also written here where it would be a second, quietly disagreeing copy.
  if (len < 1e-6) return null;
  const ux = dx / len;
  const uy = dy / len;
  const h = Math.min(0.9, len * 0.45);
  const base: Vec2 = [to[0] - ux * h, to[1] - uy * h];
  const left: Vec2 = [base[0] - uy * h * 0.45, base[1] + ux * h * 0.45];
  const right: Vec2 = [base[0] + uy * h * 0.45, base[1] - ux * h * 0.45];
  return (
    <g>
      <line x1={from[0]} y1={-from[1]} x2={base[0]} y2={-base[1]} stroke={color} strokeWidth={0.16} />
      <polygon points={path([to, left, right])} fill={color} />
    </g>
  );
}

/**
 * Landmark label size, image cm, for a receptor whose short side is `shortCm`.
 *
 * The SVG viewBox is the receptor, so a size written in image cm is a FRACTION
 * of the receptor and not a size on screen: 1.0 cm of text on an 18 cm hand
 * film renders about twice as large, relative to the image, as the same 1.0 cm
 * on the 35 cm chest film. That is why five `1st MCP` labels could not be made
 * to fit across a hand whatever was done with their positions - they were
 * being drawn at roughly double scale.
 *
 * Tying the size to the receptor's short side keeps a label the same size on
 * screen whatever part is selected. The reference is 35 cm, which is the short
 * side of every trunk receptor in the app - 35 x 43 for the chest and 43 x 35
 * for the pelvis and shoulder - so all three come out at exactly 1.0 and are
 * unchanged by construction. The 18 x 24 small-bone receptor used by the elbow
 * and the hand is the only one that moves.
 */
const TRUNK_RECEPTOR_SHORT_CM = 35;
const labelFontCm = (shortCm: number) => Math.min(shortCm, TRUNK_RECEPTOR_SHORT_CM) / TRUNK_RECEPTOR_SHORT_CM;

function LandmarkDot({
  lm,
  p,
  dim,
  showLabel,
  fontCm,
  placement,
}: {
  lm: Landmark;
  /** Where to draw it: the landmark's projected position on the image. */
  p: Vec2;
  dim: boolean;
  showLabel: boolean;
  fontCm: number;
  /**
   * Where this label goes, decided for the whole render at once so that two
   * labels cannot be given the same space — see ./labelLayout.ts. The
   * component no longer derives an offset itself: a per-label decision cannot
   * see the other labels, which is exactly how the collisions got in.
   */
  placement: Placement | undefined;
}) {
  const r = lm.hidden ? 0.22 : 0.45;
  return (
    <g opacity={dim ? 0.3 : 1}>
      <circle cx={p[0]} cy={-p[1]} r={r} fill={lm.color} stroke="#fff" strokeWidth={lm.hidden ? 0.05 : 0.1} />
      {showLabel && !lm.hidden && placement && (
        <text
          x={p[0] + placement.dx}
          y={-p[1] + placement.dy}
          fontSize={fontCm}
          textAnchor={placement.anchor}
          fill={lm.color}
          stroke="#000"
          strokeWidth={0.25 * fontCm}
          paintOrder="stroke"
          fontWeight={600}
        >
          {lm.short}
        </text>
      )}
    </g>
  );
}

export function Radiograph2D() {
  const bodyId = useStore((s) => s.bodyId);
  const showLabels = useStore((s) => s.showLabels);
  const showMeasurements = useStore((s) => s.showMeasurements);
  const units = useStore((s) => s.units);
  const hiddenLandmarks = useStore((s) => s.hiddenLandmarks);
  const highlightedBones = useStore((s) => s.highlightedBones);
  const focus = useStore((s) => s.focus);
  const img = useImage();
  const ref = useReferenceImage();
  const b = body(bodyId);
  const W = b.ir.widthCm;
  const H = b.ir.heightCm;
  const pad = 1.5;

  const measureLines = useMemo(
    () =>
      b.measurements.map((m) => {
        const p = img.landmarks[m.point].display;
        const line = m.line.map((id) => img.landmarks[id].display);
        const color = b.landmarks.find((l) => l.id === m.point)?.color ?? "#fff";
        const value = img.measurements[m.id];
        return {
          id: m.id,
          p,
          x: lineXAt(line, p[1]),
          line,
          color,
          // `units` is a dependency of this memo, not just of the render: the
          // readout text is built here, so leaving it out would redraw the
          // image in new units with the old numbers still written on it.
          text: value ? expandLengths(offsetShort(value), units) : "–",
          crossed: value?.crossed ?? false,
        };
      }),
    [b, img, units],
  );
  // Projected shapes for the highlighted bones, in the order the part declares
  // them rather than the order they were clicked, so two bones always stack the
  // same way on the image.
  const highlightShapes = useMemo(
    () => img.shapes.filter((s) => highlightedBones.includes(s.id)),
    [img, highlightedBones],
  );
  // Sized from the longest line actually being drawn, and never wider than the
  // receptor it sits on.
  const readoutPanelW = Math.min(
    W - 1.2,
    Math.max(
      READOUT.MIN_W,
      Math.max(
        0,
        ...measureLines.map(
          (m, i) => `${b.measurements[i].label}: ${m.text}`.length * READOUT.FONT_CM * READOUT.CHAR_CM,
        ),
      ) + READOUT.PAD_CM,
    ),
  );
  const barRight = W / 2 - SCALE_BAR.insetCm;
  const barLeft = barRight - SCALE_BAR.lengthCm;
  const warning = geometryWarning(img.geometryCheck);
  const banner = {
    top: -H / 2 + BANNER.offsetTop,
    titleY: -H / 2 + BANNER.offsetTop + BANNER.titleGap,
    firstLineY: -H / 2 + BANNER.offsetTop + BANNER.firstLineGap,
    lineHeight: BANNER.lineHeight,
  };
  const bannerHeight = (lines: number) =>
    BANNER.firstLineGap + BANNER.lineHeight * (lines - 1) + BANNER.padBottom;
  const midlinePts = measureLines[0]?.line ?? [];
  // SC-joint symmetry is an AP/PA criterion; hide it on laterals.
  const measure = showMeasurements && !img.position.isLateral;
  const isFocus = (id: string) => !focus || focus.includes(id) || id.startsWith("spT");
  /**
   * Per-landmark visibility. It governs the DOT, its LABEL and its ghost, and
   * nothing else.
   *
   * It deliberately does not reach the measurement overlay above - the dashed
   * midline, the tick and the readout - which is governed by its own
   * `Measurements on image` toggle. Hiding the spinous-process landmarks must
   * not silently remove the line they define or change what it reads, and the
   * guarantee is structural: `img` comes from computeImage(), which is never
   * given this set.
   */
  const isShown = (id: string) => !hiddenLandmarks.includes(id);

  // Where to DRAW a landmark: the projected position of the state the student
  // dialled in, which is also where every figure below is measured from.
  const at = (id: string): Vec2 => img.landmarks[id].display;
  const refAt = (id: string): Vec2 => ref?.landmarks[id].display ?? at(id);

  const lmById = useMemo(() => new Map(b.landmarks.map((lm) => [lm.id, lm])), [b]);
  // Movement arrows go on the FOCUSED landmarks only. With a scenario open
  // that is the scenario's own focus list; in explore mode, where focus is
  // null, it is the part's `rayLandmarks` — the same curated handful whose
  // rays are drawn in 3D, so the two views emphasise the same structures and
  // this feature adds no third notion of "the interesting ones". Drawing an
  // arrow per landmark instead gives this chest ten of them, which is the
  // state tests/movement.test.ts exists to keep it out of.
  //
  // TWO DIFFERENT "HIDDEN"S GATE THIS, and both have to. `lm.hidden` is the
  // PART's declaration that a landmark is a minor point — drawn small, never
  // labelled — and it was always checked here. `hiddenLandmarks` is the
  // STUDENT's own per-landmark switch, which arrived on this branch after the
  // arrows were written on `main`, so nothing connected the two. Without it a
  // landmark switched off keeps its arrow and its figure row: no dot, no
  // ghost ring, and an arrow pointing at nothing with the full name of the
  // thing that is not there printed underneath.
  const movements = useMemo(
    () =>
      ref
        ? landmarkMovements(
            (focus ?? b.rayLandmarks).filter(
              (id) => lmById.get(id)?.hidden !== true && !hiddenLandmarks.includes(id),
            ),
            img,
            ref,
          )
        : [],
    [ref, focus, b, lmById, img, hiddenLandmarks],
  );

  // One pass for both the arrows and the panel rows, so the two cannot
  // disagree about which landmarks are shown, and one threshold decision for
  // both: a row reading "0.0 cm" beside an arrow with no visible length is two
  // pieces of furniture saying nothing. The length tested is the one the row
  // prints, so the panel cannot list a landmark that has no arrow.
  const vectors = movements.flatMap((m) => {
    const lm = lmById.get(m.id);
    if (!lm) return [];
    if (m.imageCm < MIN_VISIBLE_MOVEMENT_CM) return [];
    return [{ m, lm, from: refAt(m.id), to: at(m.id) }];
  });

  // Bottom edge of the measurement panel's stack, so the movement panel sits
  // above it when it is showing and takes its place when it is not. Derived
  // from the measurement panel's own layout rather than from a constant, so
  // adding a measurement cannot push one over the other.
  const measurePanelTop = H / 2 - 1.2 - 1.4 * measureLines.length;
  // The rows are built before the panel is laid out, because the panel is
  // sized from them: the strings decide the width and the text scale, not the
  // other way round.
  const moveRows = vectors.map(
    (v) => `${v.lm.label}: ${expandLengths(movementFigure(v.m), units)}`,
  );
  const movePanel = movementPanelLayout(W, MOVEMENT_HEADING, moveRows);

  // KEEPING THE PANEL OFF THE SCALE BAR, and only when it would land on it.
  //
  // The two live in opposite bottom corners, which is why they never met on
  // the chest. On an 18 cm receptor the panel reaches most of the way across
  // and the bottom row is drawn straight through "5 cm at IR" — found by
  // looking at the built app, with every horizontal measurement already
  // passing, because an extent check against the receptor cannot see two
  // things sharing a space inside it.
  //
  // Lifting the panel unconditionally would move it on the chest, where
  // there is no collision to fix. So the lift is conditional on the two
  // actually overlapping, which makes the parts that already read correctly
  // unchanged by construction rather than by inspection.
  const barCaption = `${formatLength(SCALE_BAR.lengthCm, "cm", units, 0)} at IR`;
  const naturalBottom = measure ? measurePanelTop - MOVE_PANEL_BASE.gapCm : H / 2 - 1.0;
  const movePanelBottom = movementPanelBottomCm(
    naturalBottom,
    movePanel.xCm + movePanel.widthCm,
    scaleBarBand(W, H, barCaption),
  );
  const movePanelTop = movePanelBottom - movePanel.heightCm;

  /**
   * WHERE THE LANDMARK LABELS GO, decided for the whole image at once.
   *
   * This has to happen here rather than inside `LandmarkDot` because the
   * decision is not about one label: it is about whether a label shares a
   * space with another one. A component that can only see its own landmark
   * cannot answer that, which is why the fixed per-landmark offsets collided
   * as soon as projection moved the points — see ./labelLayout.ts for the
   * measurements and for the shape of the rule.
   *
   * THE FURNITURE IS PASSED IN AS RESERVED SPACE, not left for a later
   * discovery. The labels are about to be allowed to move, and the cheapest
   * way for a label to escape another label is to step onto the scale-bar
   * caption or into a panel — the same collision this branch already fixed
   * once in the other direction. Every box below is the rect the component
   * itself draws a few lines further down, read from the same variable, so
   * the two cannot disagree about where the furniture is.
   *
   * EACH ONE IS THE MEASURED EXTENT, NOT A GENEROUS GUESS, and that matters
   * more than it looks. A reserved box bigger than the thing it stands for
   * pushes labels out of space that was never occupied — the first version of
   * this list gave each edge marker a box 2.75x the width of the letter in it
   * and let the scale bar claim the whole bottom-right corner, and it moved a
   * label in 50 of the chest's 60 already-correct states, including one at a
   * preset with no slider touched. Measured instead, with every extent read
   * out of Chrome, the same sweep moves nothing in any of the 19 presets at
   * neutral and nothing outside the slider extremes.
   */
  const labelFont = labelFontCm(Math.min(W, H));
  const receptorBox = { x0: -W / 2, x1: W / 2, y0: -H / 2, y1: H / 2 };
  const bar = scaleBarBand(W, H, barCaption);
  // The bar's centre, which its caption is centred on. `scaleBarBand` gives
  // the leftmost of the two; reflecting that about the centre gives the
  // rightmost without a second width estimate that could disagree with it.
  const barCentre = W / 2 - SCALE_BAR.insetCm - SCALE_BAR.lengthCm / 2;
  const reserved: Box[] = [
    // The scale bar, the two edge markers and the lateral marker. Shared with
    // the state-space check rather than restated here — see ./labelLayout.ts.
    ...fixedFurniture({
      receptorWidthCm: W,
      receptorHeightCm: H,
      scaleBarLeftCm: bar.leftCm,
      scaleBarTopCm: bar.topCm,
      scaleBarCentreCm: barCentre,
      hasLateralMarker: !!img.markers.lateralSide,
    }),
    // The panels, which only exist in some states and are sized from values
    // only this component has.
    ...(measure && measureLines.length > 0
      ? [{ x0: -W / 2 + 0.6, x1: -W / 2 + 0.6 + readoutPanelW, y0: measurePanelTop, y1: measurePanelTop + 1.4 * measureLines.length + 0.5 }]
      : []),
    // THE MOVEMENT PANEL IS RESERVED TO ITS TEXT, NOT TO ITS RECT.
    // ./movementPanelLayout.ts deliberately does not shrink a full-width
    // panel to fit its own rows, and says so in its header: on the chest at
    // the `both` unit setting the longest row runs slightly past the dark
    // backing while still being on the film. The rect alone would therefore
    // under-state where the panel's text is.
    //
    // It is NOT what fixed the seven states where `Xiph` was drawn across
    // "T2 spinous process tip: 6.6 cm" — reserving the text instead of the
    // rect changed none of them, and measuring rather than reasoning is what
    // found the real cause: the xiphoid PROJECTS INSIDE the panel in those
    // states, so no placement was clear and the resolver fell back. That is
    // fixed in ./labelLayout.ts by choosing the least-overlapping fallback.
    // This box is still the right one; it just was not the bug.
    ...(vectors.length > 0
      ? [
          {
            x0: movePanel.xCm,
            x1: Math.max(movePanel.xCm + movePanel.widthCm, movePanel.textRightCm),
            y0: movePanelTop,
            y1: movePanelTop + movePanel.heightCm,
          },
        ]
      : []),
    ...(warning
      ? [{ x0: -W / 2 + 1, x1: W / 2 - 1, y0: banner.top, y1: banner.top + bannerHeight(warning.lines.length) }]
      : []),
  ];
  const labelled = b.landmarks.filter((lm) => isShown(lm.id) && !lm.hidden);
  const labelLayout = placeLabels(
    labelled.map((lm) => {
      const q = at(lm.id);
      return {
        id: lm.id,
        text: lm.short,
        at: [q[0], -q[1]] as const,
        declaredSide: lm.labelSide,
        declaredLift: lm.labelDy ?? 0,
      };
    }),
    { receptor: receptorBox, fontCm: labelFont, reserved },
  );

  return (
    <div className="radiograph">
      <svg
        viewBox={`${-W / 2 - pad} ${-H / 2 - pad} ${W + 2 * pad} ${H + 2 * pad}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Simulated radiograph"
      >
        <defs>
          <clipPath id="ir-clip">
            <rect x={-W / 2} y={-H / 2} width={W} height={H} />
          </clipPath>
          <filter id="soften" x="-5%" y="-5%" width="110%" height="110%">
            <feGaussianBlur stdDeviation="0.12" />
          </filter>
        </defs>

        <rect x={-W / 2} y={-H / 2} width={W} height={H} fill="#040404" />
        <g clipPath="url(#ir-clip)">
          <g filter="url(#soften)">
            {img.shapes.map((s) => (
              <ShapeView key={s.id} s={s} />
            ))}
          </g>

          {/* Picked-out bones, over the softened image and unblurred. Renders
              nothing at all when nothing is selected, which is the default. */}
          {highlightShapes.length > 0 && (
            <g className="bone-highlight">
              {highlightShapes.map((s) => (
                <HighlightShape key={s.id} s={s} />
              ))}
            </g>
          )}

          {/* central-ray crosshair */}
          <g stroke="#e9c46a" strokeWidth={0.08} opacity={0.6}>
            <line x1={-0.8} y1={0} x2={0.8} y2={0} />
            <line x1={0} y1={-0.8} x2={0} y2={0.8} />
          </g>

          {measure && midlinePts.length > 1 && (
            <g>
              <polyline
                points={path([...midlinePts].sort((a, c) => a[1] - c[1]))}
                fill="none"
                stroke="#17a589"
                strokeWidth={0.1}
                strokeDasharray="0.4 0.3"
              />
              {measureLines.map((m) => (
                <g key={m.id}>
                  <line x1={m.p[0]} y1={-m.p[1]} x2={m.x} y2={-m.p[1]} stroke={m.color} strokeWidth={0.14} />
                  <line x1={m.x} y1={-m.p[1] - 0.4} x2={m.x} y2={-m.p[1] + 0.4} stroke={m.color} strokeWidth={0.1} />
                </g>
              ))}
            </g>
          )}

          {/* Ghost rings: where every shown landmark sat in the reference
              state. Unchanged — they are the cheap "it was here" and cost
              nothing even on the ones with no arrow. */}
          {ref &&
            b.landmarks
              .filter((lm) => !lm.hidden && isFocus(lm.id) && isShown(lm.id))
              .map((lm) => {
                const g = refAt(lm.id);
                return (
                  <circle
                    key={`ghost-${lm.id}`}
                    cx={g[0]}
                    cy={-g[1]}
                    r={0.45}
                    fill="none"
                    stroke={lm.color}
                    strokeWidth={0.1}
                    strokeDasharray="0.25 0.18"
                  />
                );
              })}

          {/* Movement vectors: reference position -> now. The figures are in
              the panel below rather than on the arrows; three labels on this
              chest converge on the upper spine and land on top of each other
              and on the landmark names, which a browser showed and no test
              could. Each arrow is the colour of its landmark, which is how
              the existing measurement panel attributes its rows too. */}
          {vectors.map((v) => (
            <Arrow key={`move-${v.m.id}`} from={v.from} to={v.to} color={v.lm.color} />
          ))}

          {b.landmarks.filter((lm) => isShown(lm.id)).map((lm) => (
            <LandmarkDot
              key={lm.id}
              lm={lm}
              // `main` changed this prop from the whole `ImageResult` to the
              // one position, and the component resolves nothing itself now.
              p={at(lm.id)}
              dim={!isFocus(lm.id)}
              showLabel={showLabels}
              fontCm={labelFont}
              placement={labelLayout.byId.get(lm.id)}
            />
          ))}
        </g>

        {/* Orientation markers. A null edge means the part makes no claim
            about that edge (see `namesPatientSides` in data/types.ts); the
            decision is the part's, so all the renderer does is not draw an
            empty label. */}
        <g className="orientation-markers" fontWeight={700} fontSize={2.2} fontFamily="Helvetica, Arial, sans-serif">
          {img.markers.left && (
            <text x={-W / 2 + 1.2} y={-H / 2 + 3} fill="#f5f5f5">
              {img.markers.left}
            </text>
          )}
          {img.markers.right && (
            <text x={W / 2 - 1.2} y={-H / 2 + 3} fill="#f5f5f5" textAnchor="end">
              {img.markers.right}
            </text>
          )}
          {img.markers.lateralSide && (
            <g>
              <rect x={-1.6} y={-H / 2 + 0.8} width={3.2} height={3} rx={0.3} fill="none" stroke="#f5f5f5" strokeWidth={0.15} />
              <text x={0} y={-H / 2 + 3.1} fill="#f5f5f5" textAnchor="middle">
                {img.markers.lateralSide}
              </text>
            </g>
          )}
        </g>

        {/* `measure-readout` is named so a test can read the measured numbers
            off the image without also sweeping up the landmark labels, several
            of which contain digits ("T2 sp", "1st MCP"). Same reason
            `.orientation-markers` and `.radiograph-caption` are named. */}
        {measure && measureLines.length > 0 && (
          <g className="measure-readout" fontSize={READOUT.FONT_CM}>
            <rect x={-W / 2 + 0.6} y={H / 2 - 1.2 - 1.4 * measureLines.length} width={readoutPanelW} height={1.4 * measureLines.length + 0.5} rx={0.3} fill="#000" fillOpacity={0.55} />
            {measureLines.map((m, i) => (
              <text
                key={m.id}
                x={-W / 2 + 1.1}
                y={H / 2 - 1.4 * (measureLines.length - i) + 0.2}
                fill={m.color}
                fontWeight={m.crossed ? 700 : 400}
              >
                {b.measurements[i].label}: {m.text}
              </text>
            ))}
          </g>
        )}

        {/* Degenerate geometry. Drawn over the image, not beside it: the
            shapes underneath are the thing being disowned. */}
        {warning && (
          <g>
            {/* The panel is sized from the text baselines rather than from a
                constant, so adding a line cannot push it outside the box. */}
            <rect
              x={-W / 2 + 1}
              y={banner.top}
              width={W - 2}
              height={bannerHeight(warning.lines.length)}
              rx={0.4}
              fill="#7a0d0d"
              fillOpacity={0.92}
              stroke="#ffb3b3"
              strokeWidth={0.18}
            />
            <text
              x={0}
              y={banner.titleY}
              textAnchor="middle"
              fontSize={1.5}
              fontWeight={700}
              fill="#fff"
              fontFamily="Helvetica, Arial, sans-serif"
            >
              {warning.title}
            </text>
            {warning.lines.map((line, i) => (
              <text
                key={line}
                x={0}
                y={banner.firstLineY + banner.lineHeight * i}
                textAnchor="middle"
                fontSize={1.05}
                fill="#ffe3e3"
                fontFamily="Helvetica, Arial, sans-serif"
              >
                {line}
              </text>
            ))}
          </g>
        )}

        {/* Movement figures. One heading over them rather than a qualifier on
            every row: the figure is an image displacement and must never be
            read as a distance travelled, and saying so once where it is read
            is both shorter and checkable — see src/geometry/movement.ts.

            It sits above the measurement panel when that is showing and in
            its place when it is not, so the two can never overlap. */}
        {vectors.length > 0 && (
          <g fontSize={movePanel.fontCm}>
            <rect
              x={movePanel.xCm}
              y={movePanelTop}
              width={movePanel.widthCm}
              height={movePanel.heightCm}
              rx={0.3}
              fill="#000"
              fillOpacity={0.55}
            />
            <text
              x={movePanel.textXCm}
              y={movePanelTop + movePanel.headingBaselineCm}
              fill="#c3ccd4"
              fontSize={movePanel.headingFontCm}
              fontWeight={600}
            >
              {MOVEMENT_HEADING}
            </text>
            {vectors.map((v, i) => (
              <text
                key={v.m.id}
                x={movePanel.textXCm}
                y={
                  movePanelTop +
                  movePanel.headCm +
                  movePanel.rowCm * (i + 1) -
                  movePanel.rowBaselineCm
                }
                fill={v.lm.color}
              >
                {moveRows[i]}
              </text>
            ))}
          </g>
        )}

        {/* Scale bar, and the two sides of this merge each knew something
            about it.

            From `main`: it is the image's one quantitative claim that is not
            a measured figure — a CONSTANT — so an assertion comparing one
            render's figures against another's cannot see it, and it went
            unwatched for exactly that reason until an audit found it. The
            test that names it also counts these three marks, because
            deleting the label and keeping the ruler is still a ruler.

            From this branch: the geometry and the caption are both derived
            from one place (see ./movementPanelLayout.ts), which `main`'s
            literals were not — a 5 in
            the caption against a 6.2-minus-1.2 in the lines agreed only as
            long as nobody touched either. And the BAR stays 5 cm whatever
            the units, because it is a fixed distance at the receptor and
            redrawing it to a round number of inches would change the
            picture rather than the label; only the caption converts, at 0
            decimals so the default still reads "5 cm" exactly as it did. */}
        <g stroke="#bbb" strokeWidth={0.12}>
          <line x1={barLeft} y1={H / 2 - 1.2} x2={barRight} y2={H / 2 - 1.2} />
          <line x1={barLeft} y1={H / 2 - 1.6} x2={barLeft} y2={H / 2 - 0.8} />
          <line x1={barRight} y1={H / 2 - 1.6} x2={barRight} y2={H / 2 - 0.8} />
        </g>
        <text
          x={(barLeft + barRight) / 2}
          y={H / 2 - SCALE_BAR.captionDyCm}
          fontSize={SCALE_BAR.captionFontCm}
          fill="#bbb"
          textAnchor="middle"
        >
          {barCaption}
        </text>
      </svg>
      <div className="radiograph-caption">
        {img.convention}
        {/* What the arrows ARE, which the panel heading does not say.
            Deliberately not a second telling of the image-vs-room claim: one
            of those, in the panel, where the figures are. */}
        {vectors.length > 0 && " · Arrows run from where each landmark sat in the reference position."}
      </div>
    </div>
  );
}
