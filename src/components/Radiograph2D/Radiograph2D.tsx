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
import type { Vec2 } from "../../geometry/vec";
import { body, useStore } from "../../state/store";
import { useExaggeration } from "../../state/useExaggeration";
import { useImage, useReferenceImage } from "../../state/useImage";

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
 * Layout of the degenerate-geometry banner, in image cm from the top edge of
 * the receptor. Kept together so the panel can be sized from the baselines.
 */
const BANNER = { offsetTop: 4.6, titleGap: 2.5, firstLineGap: 4.3, lineHeight: 1.25, padBottom: 0.6 };

/** Layout of the movement-figures panel, in image cm. */
const MOVE_PANEL = { head: 1.6, row: 1.4, pad: 0.5, gap: 0.4 };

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

function LandmarkDot({
  lm,
  p,
  dim,
  showLabel,
}: {
  lm: Landmark;
  /** Where to draw it: the projected position, exaggerated or not. */
  p: Vec2;
  dim: boolean;
  showLabel: boolean;
}) {
  const r = lm.hidden ? 0.22 : 0.45;
  const side = lm.labelSide ?? (p[0] < 0 ? "left" : "right");
  const [dx, dy, anchor] =
    side === "left" ? [-0.8, 0.35, "end"]
    : side === "right" ? [0.8, 0.35, "start"]
    : side === "above" ? [0, -0.9, "middle"]
    : [0, 1.6, "middle"];
  return (
    <g opacity={dim ? 0.3 : 1}>
      <circle cx={p[0]} cy={-p[1]} r={r} fill={lm.color} stroke="#fff" strokeWidth={lm.hidden ? 0.05 : 0.1} />
      {showLabel && !lm.hidden && (
        <text
          x={p[0] + dx}
          y={-p[1] + dy}
          fontSize={1.0}
          textAnchor={anchor}
          fill={lm.color}
          stroke="#000"
          strokeWidth={0.25}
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
  const focus = useStore((s) => s.focus);
  const img = useImage();
  const ref = useReferenceImage();
  const ex = useExaggeration();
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
          text: value ? offsetShort(value) : "–",
          crossed: value?.crossed ?? false,
        };
      }),
    [b, img],
  );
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
  //
  // It also goes while exaggeration is on, and that is the rule the whole
  // feature hangs off: nothing quantitative is drawn over an image that is
  // deliberately not to scale. The bar, the tick and the panel are a ruler
  // laid on the anatomy, and on an exaggerated drawing a 3 cm bar labelled
  // "1.2 cm" is worse than no bar — the honest figures are a glance away in
  // the Measurements card, which keeps printing them throughout.
  const measure = showMeasurements && !img.position.isLateral && !ex;
  const isFocus = (id: string) => !focus || focus.includes(id) || id.startsWith("spT");

  // Where to DRAW a landmark, which is the exaggerated position when the
  // student has asked for one. Every figure below still comes from `img`.
  const at = (id: string): Vec2 => ex?.current.landmarks[id] ?? img.landmarks[id].display;
  const refAt = (id: string): Vec2 =>
    ex?.reference?.landmarks[id] ?? ref?.landmarks[id].display ?? at(id);

  const lmById = useMemo(() => new Map(b.landmarks.map((lm) => [lm.id, lm])), [b]);
  // Movement arrows go on the FOCUSED landmarks only. With a scenario open
  // that is the scenario's own focus list; in explore mode, where focus is
  // null, it is the part's `rayLandmarks` — the same curated handful whose
  // rays are drawn in 3D, so the two views emphasise the same structures and
  // this feature adds no third notion of "the interesting ones". Drawing an
  // arrow per landmark instead gives this chest ten of them, which is the
  // state tests/movement.test.ts exists to keep it out of.
  const movements = useMemo(
    () =>
      ref
        ? landmarkMovements(
            (focus ?? b.rayLandmarks).filter((id) => lmById.get(id)?.hidden !== true),
            img,
            ref,
          )
        : [],
    [ref, focus, b, lmById, img],
  );

  // One pass for both the arrows and the panel rows, so the two cannot
  // disagree about which landmarks are shown. The threshold is applied to the
  // DRAWN length rather than to the honest one, which is what lets
  // exaggeration reveal a movement too small to draw at life size.
  const vectors = movements.flatMap((m) => {
    const lm = lmById.get(m.id);
    if (!lm) return [];
    const from = refAt(m.id);
    const to = at(m.id);
    const drawnCm = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return drawnCm < MIN_VISIBLE_MOVEMENT_CM ? [] : [{ m, lm, from, to }];
  });

  // Bottom edge of the measurement panel's stack, so the movement panel sits
  // above it when it is showing and takes its place when it is not. Derived
  // from the measurement panel's own layout rather than from a constant, so
  // adding a measurement cannot push one over the other.
  const measurePanelTop = H / 2 - 1.2 - 1.4 * measureLines.length;
  const movePanelBottom = measure ? measurePanelTop - MOVE_PANEL.gap : H / 2 - 1.0;
  const movePanelTop =
    movePanelBottom - (MOVE_PANEL.head + MOVE_PANEL.row * vectors.length + MOVE_PANEL.pad);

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
            {(ex?.current.shapes ?? img.shapes).map((s) => (
              <ShapeView key={s.id} s={s} />
            ))}
          </g>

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
              .filter((lm) => !lm.hidden && isFocus(lm.id))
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

          {b.landmarks.map((lm) => (
            <LandmarkDot
              key={lm.id}
              lm={lm}
              p={at(lm.id)}
              dim={!isFocus(lm.id)}
              showLabel={showLabels}
            />
          ))}
        </g>

        {/* orientation markers */}
        <g fontWeight={700} fontSize={2.2} fontFamily="Helvetica, Arial, sans-serif">
          <text x={-W / 2 + 1.2} y={-H / 2 + 3} fill="#f5f5f5">
            {img.markers.left}
          </text>
          <text x={W / 2 - 1.2} y={-H / 2 + 3} fill="#f5f5f5" textAnchor="end">
            {img.markers.right}
          </text>
          {img.markers.lateralSide && (
            <g>
              <rect x={-1.6} y={-H / 2 + 0.8} width={3.2} height={3} rx={0.3} fill="none" stroke="#f5f5f5" strokeWidth={0.15} />
              <text x={0} y={-H / 2 + 3.1} fill="#f5f5f5" textAnchor="middle">
                {img.markers.lateralSide}
              </text>
            </g>
          )}
        </g>

        {measure && (
          <g fontSize={0.95}>
            <rect x={-W / 2 + 0.6} y={H / 2 - 1.2 - 1.4 * measureLines.length} width={24} height={1.4 * measureLines.length + 0.5} rx={0.3} fill="#000" fillOpacity={0.55} />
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
            its place when it is not, so the two can never overlap. While
            exaggeration is on there are no figures at all, and the marker
            that replaces them occupies the same corner. */}
        {!ex && vectors.length > 0 && (
          <g fontSize={0.95}>
            <rect
              x={-W / 2 + 0.6}
              y={movePanelTop}
              width={24}
              height={MOVE_PANEL.head + MOVE_PANEL.row * vectors.length + MOVE_PANEL.pad}
              rx={0.3}
              fill="#000"
              fillOpacity={0.55}
            />
            <text x={-W / 2 + 1.1} y={movePanelTop + 1.2} fill="#c3ccd4" fontSize={0.85} fontWeight={600}>
              {MOVEMENT_HEADING}
            </text>
            {vectors.map((v, i) => (
              <text
                key={v.m.id}
                x={-W / 2 + 1.1}
                y={movePanelTop + MOVE_PANEL.head + MOVE_PANEL.row * (i + 1) - 0.35}
                fill={v.lm.color}
              >
                {`${v.lm.label}: ${movementFigure(v.m)}`}
              </text>
            ))}
          </g>
        )}

        {/* Exaggeration marker. Inside the SVG rather than beside it, so it
            is part of the image: a screenshot of an exaggerated radiograph
            cannot be separated from the statement that it is one. It stops
            well short of the right-hand edge rather than spanning the
            receptor. */}
        {ex && (
          <g fontFamily="Helvetica, Arial, sans-serif">
            <rect
              x={-W / 2 + 0.6}
              y={H / 2 - 5.0}
              width={24}
              height={3.2}
              rx={0.3}
              fill="#4a3000"
              fillOpacity={0.93}
              stroke="#e9c46a"
              strokeWidth={0.15}
            />
            {/* One template string rather than JSX children either side of
                `ex.factor`: two children can be rendered with a separator
                between them, and then the marker a test greps for is not the
                marker on screen. */}
            <text x={-W / 2 + 1.2} y={H / 2 - 3.5} fontSize={1.3} fontWeight={700} fill="#ffd97a">
              {`EXAGGERATED ×${ex.factor}`}
            </text>
            <text x={-W / 2 + 1.2} y={H / 2 - 2.2} fontSize={0.85} fill="#ffeec4">
              Not to scale — true figures in the Measurements panel
            </text>
          </g>
        )}

        {/* 5 cm scale bar, and it comes off under exaggeration for the same
            reason as the measurement overlay above: it is a ruler laid on a
            drawing that is deliberately not to scale.

            It survived that rule once, because it sits in a different corner
            and prints a CONSTANT rather than a measured figure — so no test
            comparing the exaggerated image's figures against the honest
            image's could ever see it (both print "5 cm at IR"). Found by
            audit.

            The bar is not simply false while exaggeration is on, which is
            what makes it worse than a wrong number: the outlines are
            TRANSLATED rather than resized, so it remains a true statement
            about the SIZE of a rib while the DISTANCE between two landmarks
            beside it is drawn 2–5× too large, and nothing on the image says
            which of the two it is for. "Not to scale" names the problem; it
            does not take the ruler away. */}
        {!ex && (
          <g>
            <g stroke="#bbb" strokeWidth={0.12}>
              <line x1={W / 2 - 6.2} y1={H / 2 - 1.2} x2={W / 2 - 1.2} y2={H / 2 - 1.2} />
              <line x1={W / 2 - 6.2} y1={H / 2 - 1.6} x2={W / 2 - 6.2} y2={H / 2 - 0.8} />
              <line x1={W / 2 - 1.2} y1={H / 2 - 1.6} x2={W / 2 - 1.2} y2={H / 2 - 0.8} />
            </g>
            <text x={W / 2 - 3.7} y={H / 2 - 1.7} fontSize={0.8} fill="#bbb" textAnchor="middle">
              5 cm at IR
            </text>
          </g>
        )}
      </svg>
      <div className="radiograph-caption">
        {img.convention}
        {/* What the arrows ARE, which the panel heading does not say and
            which is still true when the panel is gone under exaggeration.
            Deliberately not a second telling of the image-vs-room claim: one
            of those, in the panel, where the figures are. */}
        {vectors.length > 0 && " · Arrows run from where each landmark sat in the reference position."}
        {ex &&
          ` · Exaggerated ×${ex.factor}: displacement from the error-free projection is drawn` +
            " that much larger. The angles and every figure the app prints are life size."}
      </div>
    </div>
  );
}
