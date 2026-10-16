import { BoneControls, LandmarkControls } from "./components/Controls/Anatomy";
import { BeamControls, DisplayControls, PositionControls } from "./components/Controls/Controls";
import { Measurements } from "./components/Controls/Measurements";
import { LearningPanel } from "./components/Learning/LearningPanel";
import { Radiograph2D } from "./components/Radiograph2D/Radiograph2D";
import { Scene3D } from "./components/Scene3D/Scene3D";
import { bodyParts } from "./data/bodyParts";
import { useStore } from "./state/store";
import { useImage } from "./state/useImage";

function BodyPartPicker() {
  const bodyId = useStore((s) => s.bodyId);
  const setBody = useStore((s) => s.setBody);
  return (
    <label className="body-picker">
      <span className="muted">Body part</span>
      <select value={bodyId} onChange={(e) => setBody(e.target.value)}>
        {Object.entries(bodyParts).map(([id, entry]) => (
          <option key={id} value={id}>
            {entry.body.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function PositionBadge() {
  const img = useImage();
  return (
    <div className="position-badge" aria-live="polite">
      <strong>{img.position.name}</strong>
      {img.position.details.length > 0 && <span> · {img.position.details.join(" · ")}</span>}
      <span className="beam"> · {img.setup.beam === "divergent" ? "divergent" : "parallel"} beam</span>
    </div>
  );
}

export default function App() {
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden>
            ◐
          </span>
          Projection Trainer
        </div>
        <BodyPartPicker />
        <PositionBadge />
        <nav className="segmented mode" aria-label="Mode">
          <button className={mode === "explore" ? "active" : ""} onClick={() => setMode("explore")}>
            Explore
          </button>
          <button className={mode === "learn" ? "active" : ""} onClick={() => setMode("learn")}>
            Learn
          </button>
        </nav>
      </header>

      <main className="layout">
        <section className="view view-3d" aria-label="3D positioning view">
          <div className="view-title">3D setup <span className="muted">drag to orbit · scroll to zoom</span></div>
          <Scene3D />
        </section>
        <section className="view view-2d" aria-label="Radiograph">
          <div className="view-title">Image <span className="muted">as displayed for viewing</span></div>
          <Radiograph2D />
        </section>
        <aside className="sidebar">
          {mode === "learn" ? (
            <>
              <LearningPanel />
              <Measurements />
            </>
          ) : (
            <>
              <PositionControls />
              <BeamControls />
              <Measurements />
              <DisplayControls />
              {/* Explore only, deliberately. Learn mode runs a scripted
                  sequence that dims everything outside the scenario's focus,
                  and a reader who had also hidden half the landmarks by hand
                  would be looking at two overlapping rules for the same dots
                  with no way to tell them apart. */}
              <LandmarkControls />
              <BoneControls />
            </>
          )}
        </aside>
      </main>
    </div>
  );
}
