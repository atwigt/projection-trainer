import { expandLengths, formatLength, type Units } from "../../geometry/units";
import { quizzesFor, scenariosFor, useStore } from "../../state/store";
import { Card } from "../Controls/Controls";
import { QuizPanel } from "./QuizPanel";

/**
 * A fact-table cell.
 *
 * `unit` is the Fact's own unit string. "×" is a magnification — a ratio, not a
 * length — so it is passed through untouched by the unit setting; anything else
 * is a length in cm and is converted. A unit string that is neither would be a
 * new kind of quantity and is rendered as it always was rather than silently
 * treated as centimetres.
 */
const fmt = (v: number, unit: string, units: Units, signed = false) => {
  if (unit === "×") return `${v.toFixed(3)}×`;
  if (unit !== "cm") return `${signed && v > 0 ? "+" : ""}${v.toFixed(1)} ${unit}`;
  return formatLength(v, "cm", units, 1, signed);
};

export function LearningPanel() {
  const bodyId = useStore((s) => s.bodyId);
  const units = useStore((s) => s.units);
  const session = useStore((s) => s.session);
  const quizActive = useStore((s) => s.quiz !== null);
  const { openScenario, choose, submit, replay, closeScenario, setMode, startQuiz } = useStore.getState();
  const scenarios = scenariosFor(bodyId);
  const quizzes = quizzesFor(bodyId);
  // Scenario wording and explanations carry length tokens — both the fixed
  // text and the sentences `evaluate()` built from the projected images — and
  // this is the one place they are written out. Applied to every string from a
  // scenario, not only the ones known to contain a length, so a token added to
  // any of them later cannot reach the page unexpanded.
  const len = (t: string) => expandLengths(t, units);

  if (quizActive) return <QuizPanel />;

  if (!session) {
    return (
      <Card title="Scenarios">
        <p className="muted">
          Predict the result, then watch the patient move. Every answer comes from projecting the 3D model,
          not from a lookup table.
        </p>
        {quizzes.length > 0 && (
          <ol className="scenario-list">
            {quizzes.map((q) => (
              <li key={q.id}>
                <button className="scenario-item" onClick={() => startQuiz(q.id)}>
                  <span className="topic">Quiz</span>
                  <span className="title">{q.title}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
        {scenarios.length === 0 && quizzes.length === 0 && (
          <p className="muted">
            No scenarios for this part yet. Switch to Explore to position it and watch the
            image, or pick another body part.
          </p>
        )}
        <ol className="scenario-list">
          {scenarios.map((s) => (
            <li key={s.id}>
              <button className="scenario-item" onClick={() => openScenario(s.id)}>
                <span className="topic">{s.topic}</span>
                <span className="title">{len(s.title)}</span>
              </button>
            </li>
          ))}
        </ol>
      </Card>
    );
  }

  const idx = scenarios.findIndex((s) => s.id === session.id);
  const sc = scenarios[idx];
  const next = scenarios[idx + 1];
  const ev = session.run.evaluation;
  const done = session.phase === "result";

  return (
    <Card
      title={`${idx + 1}. ${len(sc.title)}`}
      actions={
        <button className="link" onClick={closeScenario}>
          All scenarios
        </button>
      }
    >
      <span className="topic">{sc.topic}</span>
      <p>{len(sc.prompt)}</p>
      <p className="question">{len(sc.question)}</p>
      <div className="choices" role="radiogroup">
        {sc.choices.map((c) => {
          const picked = session.choice === c.id;
          const state = !done ? "" : c.id === ev.correct ? "correct" : picked ? "wrong" : "";
          return (
            <button
              key={c.id}
              role="radio"
              aria-checked={picked}
              className={`choice ${picked ? "picked" : ""} ${state}`}
              disabled={session.phase !== "predict"}
              onClick={() => choose(c.id)}
            >
              {len(c.text)}
            </button>
          );
        })}
      </div>

      {session.phase === "predict" && (
        <button className="btn primary" disabled={!session.choice} onClick={submit}>
          Check my prediction ▶
        </button>
      )}
      {session.phase === "animating" && <p className="muted">Rotating the patient…</p>}

      {done && (
        <div className="result">
          <p className={`badge ${session.choice === ev.correct ? "ok" : "no"}`}>
            {session.choice === ev.correct ? "Correct:" : "Not quite. The geometry says:"}{" "}
            {len(sc.choices.find((c) => c.id === ev.correct)?.text ?? "")}
          </p>
          <table className="measure facts">
            <thead>
              <tr>
                <th />
                <th className="num">Before</th>
                <th className="num">After</th>
              </tr>
            </thead>
            <tbody>
              {ev.facts.map((f) => (
                <tr key={f.label}>
                  <td>{f.label}</td>
                  <td className="num">{fmt(f.before, f.unit, units, f.signed)}</td>
                  <td className="num">{fmt(f.after, f.unit, units, f.signed)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {ev.explanation.map((t, i) => (
            <p key={i} className="explain">
              {len(t)}
            </p>
          ))}
          <div className="button-row">
            <button className="btn" onClick={replay}>
              Replay
            </button>
            <button
              className="btn"
              onClick={() => {
                closeScenario();
                setMode("explore");
              }}
            >
              Explore from here
            </button>
            {next && (
              <button className="btn primary" onClick={() => openScenario(next.id)}>
                Next scenario ▶
              </button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
