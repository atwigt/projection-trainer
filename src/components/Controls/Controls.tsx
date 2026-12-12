import type { ReactNode } from "react";
import type { MotionWords, PositioningState } from "../../data/types";
import { CM_PER_INCH, UNIT_CHOICES, formatLength } from "../../geometry/units";
import { body, useStore } from "../../state/store";

/**
 * UNITS, and the two readouts the setting deliberately does NOT govern.
 *
 * The unit option converts every length the app REPORTS: the measurements
 * table, the readout drawn on the image, landmark OIDs, the scale-bar caption,
 * the patient–IR gap, and the scenario facts and prose. Two things here are
 * left alone, and the reasons are different:
 *
 *  - The SID readout keeps its "72 in · 183 cm" dual form in every setting.
 *    This slider's VALUE AXIS is inches — integer inch steps from 30 to 80, so
 *    `pos.sidCm` only ever holds whole inches converted — and SID is the one
 *    quantity US radiography quotes in inches, which is why the scenarios are
 *    named for it ("PA 72″ erect vs AP 40″ supine"). It already shows both
 *    units, so it is never wrong in any setting, and converting it to cm-only
 *    under the default would change what a student sees today.
 *
 *  - The two sliders' end labels ("30 in"/"80 in", "against IR"/"30 cm") name
 *    each control's own calibration, not a measurement. Re-lettering "30 cm"
 *    as "11.8 in" would describe the axis in units it is not stepped in.
 *
 * The gap READOUT is converted; only its end label is not.
 */
const IN = CM_PER_INCH;

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  minLabel: string;
  maxLabel: string;
  readout: string;
  onChange: (v: number) => void;
  disabled?: boolean;
}

function Slider({ label, value, min, max, step = 1, minLabel, maxLabel, readout, onChange, disabled }: SliderProps) {
  return (
    <label className="slider">
      <div className="slider-head">
        <span>{label}</span>
        <output>{readout}</output>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(0 >= min && 0 <= max ? 0 : value)}
      />
      <div className="slider-ends">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </label>
  );
}

export function Card({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="card">
      <header>
        <h2>{title}</h2>
        {actions}
      </header>
      {children}
    </section>
  );
}

const signed = (v: number, pos: string, neg: string, zero = "neutral") => {
  const r = Math.round(v);
  return r === 0 ? `0° (${zero})` : `${r > 0 ? "+" : ""}${r}° ${r > 0 ? pos : neg}`;
};

/** The trunk wording every part used before parts could word their own. */
const TRUNK_ROTATION: MotionWords = {
  label: "Rotation about long axis",
  minLabel: "◀ R side posterior",
  maxLabel: "R side anterior ▶",
  positive: "R anterior",
  negative: "R posterior",
};
const TRUNK_LEAN: MotionWords = {
  label: "Lordotic angle",
  minLabel: "◀ lean forward",
  maxLabel: "lean back ▶",
  positive: "back",
  negative: "forward",
};
const TRUNK_TILT: MotionWords = {
  label: "Tilt (lateral lean)",
  minLabel: "◀ head toward pt's L",
  maxLabel: "head toward pt's R ▶",
  positive: "toward R",
  negative: "toward L",
};

/**
 * One slider per joint of the current part, for bending the part itself:
 * the whole-part sliders above turn it on the receptor, these move one piece
 * against another. Picking a standard view sets these too.
 */
export function JointControls() {
  const bodyId = useStore((s) => s.bodyId);
  const joints = useStore((s) => s.pos.joints);
  const setJoint = useStore((s) => s.setJoint);
  const locked = useStore((s) => s.session?.phase === "animating");
  const b = body(bodyId);
  if (!b.joints?.length) return null;
  return (
    <Card title="Joints">
      {b.joints.map((j) => {
        const v = joints?.[j.id] ?? 0;
        return (
          <Slider
            key={j.id}
            label={j.name}
            value={v}
            min={j.min}
            max={j.max}
            minLabel={`◀ ${j.negative}`}
            maxLabel={`${j.positive} ▶`}
            readout={signed(v, j.positive, j.negative)}
            onChange={(deg) => setJoint(j.id, deg)}
            disabled={locked}
          />
        );
      })}
    </Card>
  );
}

export function PositionControls() {
  const bodyId = useStore((s) => s.bodyId);
  const pos = useStore((s) => s.pos);
  const setPos = useStore((s) => s.setPos);
  const applyPreset = useStore((s) => s.applyPreset);
  const locked = useStore((s) => s.session?.phase === "animating");
  const b = body(bodyId);
  const set = (p: Partial<PositioningState>) => setPos(p);
  const rot = b.words?.rotation ?? TRUNK_ROTATION;
  const lean = b.words?.lean ?? TRUNK_LEAN;
  const tilt = b.words?.tilt ?? TRUNK_TILT;

  return (
    <Card title="Patient position">
      <div className="preset-grid" role="group" aria-label="Position presets">
        {b.presets.map((p) => (
          <button
            key={p.id}
            className={`chip ${pos.presetId === p.id ? "active" : ""}`}
            onClick={() => applyPreset(p.id)}
            title={p.description}
            disabled={locked}
          >
            {p.name}
          </button>
        ))}
      </div>
      <Slider
        label={rot.label}
        value={pos.yawOffset}
        min={-60}
        max={60}
        minLabel={rot.minLabel}
        maxLabel={rot.maxLabel}
        readout={signed(pos.yawOffset, rot.positive, rot.negative, "preset")}
        onChange={(v) => set({ yawOffset: v })}
        disabled={locked}
      />
      <Slider
        label={lean.label}
        value={pos.lordotic}
        min={-30}
        max={40}
        minLabel={lean.minLabel}
        maxLabel={lean.maxLabel}
        readout={signed(pos.lordotic, lean.positive, lean.negative)}
        onChange={(v) => set({ lordotic: v })}
        disabled={locked}
      />
      <Slider
        label={tilt.label}
        value={pos.tilt}
        min={-30}
        max={30}
        minLabel={tilt.minLabel}
        maxLabel={tilt.maxLabel}
        readout={signed(pos.tilt, tilt.positive, tilt.negative)}
        onChange={(v) => set({ tilt: v })}
        disabled={locked}
      />
    </Card>
  );
}

export function BeamControls() {
  const pos = useStore((s) => s.pos);
  const bodyId = useStore((s) => s.bodyId);
  const crWords = body(bodyId).words?.cr ?? { positive: "cephalic", negative: "caudal" };
  const setPos = useStore((s) => s.setPos);
  const units = useStore((s) => s.units);
  const locked = useStore((s) => s.session?.phase === "animating");
  return (
    <Card title="Tube & receptor">
      <Slider
        label="Central ray angle"
        value={pos.crAngle}
        min={-40}
        max={40}
        minLabel={`◀ ${crWords.negative}`}
        maxLabel={`${crWords.positive} ▶`}
        readout={
          Math.round(pos.crAngle) === 0
            ? "0° (perpendicular)"
            : `${Math.abs(Math.round(pos.crAngle))}° ${pos.crAngle > 0 ? crWords.positive : crWords.negative}`
        }
        onChange={(v) => setPos({ crAngle: v })}
        disabled={locked}
      />
      <Slider
        label="SID"
        value={Math.round(pos.sidCm / IN)}
        min={30}
        max={80}
        minLabel="30 in"
        maxLabel="80 in"
        readout={`${Math.round(pos.sidCm / IN)} in · ${Math.round(pos.sidCm)} cm`}
        onChange={(v) => setPos({ sidCm: v * IN })}
        disabled={locked}
      />
      <Slider
        label="Patient–IR gap"
        value={pos.gapCm}
        min={0}
        max={30}
        step={0.5}
        minLabel="against IR"
        maxLabel="30 cm"
        readout={formatLength(pos.gapCm, "cm", units)}
        onChange={(v) => setPos({ gapCm: v })}
        disabled={locked}
      />
      <div className="segmented" role="group" aria-label="Beam geometry">
        {(["divergent", "parallel"] as const).map((beam) => (
          <button
            key={beam}
            className={pos.beam === beam ? "active" : ""}
            onClick={() => setPos({ beam })}
            disabled={locked}
          >
            {beam === "divergent" ? "Divergent beam (real)" : "Parallel beam (no magnification)"}
          </button>
        ))}
      </div>
    </Card>
  );
}

export function DisplayControls() {
  const s = useStore();
  return (
    <Card title="Display">
      <div className="toggles">
        <Toggle on={s.reference !== null} onChange={(on) => s.setTrail(on)} label="Trail (ghost + arrows)" />
        <Toggle on={s.showLabels} onChange={() => s.toggle("showLabels")} label="Landmark labels" />
        <Toggle on={s.showMeasurements} onChange={() => s.toggle("showMeasurements")} label="Measurements on image" />
        <Toggle on={s.showRays} onChange={() => s.toggle("showRays")} label="Rays in 3D" />
      </div>
      <div className="control-group">
        <span className="control-label">Units</span>
        <div className="segmented" role="group" aria-label="Units">
          {UNIT_CHOICES.map((u) => (
            <button
              key={u.id}
              className={s.units === u.id ? "active" : ""}
              aria-pressed={s.units === u.id}
              onClick={() => s.setUnits(u.id)}
            >
              {u.label}
            </button>
          ))}
        </div>
      </div>
      <div className="button-row">
        <button className="btn" onClick={s.setReferenceToCurrent}>
          Set ghost here
        </button>
        <button className="btn" onClick={s.resetPositioning}>
          Reset position
        </button>
        <button className="btn" onClick={() => s.setCameraView("overview")}>
          Reset 3D view
        </button>
      </div>
    </Card>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden />
      {label}
    </label>
  );
}
