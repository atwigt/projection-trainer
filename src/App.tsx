import { BoneControls, LandmarkControls } from "./components/Controls/Anatomy";
import { BeamControls, DisplayControls, JointControls, PositionControls } from "./components/Controls/Controls";
import { Measurements } from "./components/Controls/Measurements";
import { LearningPanel } from "./components/Learning/LearningPanel";
import { PositionBadge } from "./components/PositionBadge";
import { Radiograph2D } from "./components/Radiograph2D/Radiograph2D";
import { Scene3D } from "./components/Scene3D/Scene3D";
import { bodyParts } from "./data/bodyParts";
import { useStore } from "./state/store";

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

/*
 * `PositionBadge` used to be inline here. It moved to its own file on `main`
 * so a test could render it without pulling in Scene3D and the whole WebGL
 * stack, and so the component scan in tests/readoutSites.test.ts reaches it —
 * it is one of the places the app states a figure. The extracted one is kept
 * and the copy that was here is gone.
 *
 * `main`'s brand line also printed the body part's name beside the title.
 * `BodyPartPicker` above both names the part and switches it, so that line
 * and the `body` import feeding it are gone with it.
 */

export default function App() {
  const mode = useStore((s) => s.mode);
  // While a quiz round is open the 3D view and the measurements would give the
  // answer away, so the student judges the image alone.
  const quizOpen = useStore((s) => s.quiz !== null && s.quiz.phase !== "result");
  const quizActive = useStore((s) => s.quiz !== null);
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
          {quizOpen && (
            <div className="quiz-cover" role="note">
              Hidden during the quiz. Judge the image, then answer.
            </div>
          )}
        </section>
        <section className="view view-2d" aria-label="Radiograph">
          <div className="view-title">Image <span className="muted">as displayed for viewing</span></div>
          <Radiograph2D />
        </section>
        <aside className="sidebar">
          {mode === "learn" ? (
            <>
              <LearningPanel />
              {!quizActive && <Measurements />}
            </>
          ) : (
            <>
              <PositionControls />
              <JointControls />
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
