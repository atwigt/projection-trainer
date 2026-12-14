import { formatLength, expandLengths, type Units } from "../../geometry/units";
import { quizzesFor, useStore } from "../../state/store";
import { Card } from "../Controls/Controls";

/** A fact-table cell: a length converts to the reader's units, a share does not. */
const fmt = (v: number, unit: string, units: Units, signed = false) =>
  unit === "cm" ? formatLength(v, "cm", units, 1, signed) : `${v.toFixed(0)}${unit === "%" ? "%" : ` ${unit}`}`;

/**
 * "Is this positioned correctly? If not, which way is it rotated?"
 *
 * The student answers from the image alone: while a round is open the 3D view
 * is covered and the position caption is hidden (see App.tsx and
 * PositionBadge.tsx), because both name the rotation.
 */
export function QuizPanel() {
  const bodyId = useStore((s) => s.bodyId);
  const units = useStore((s) => s.units);
  const q = useStore((s) => s.quiz);
  const { answerQuiz, answerQuizDirection, toggleQuizCompare, nextQuizRound, closeQuiz } = useStore.getState();
  const quiz = quizzesFor(bodyId).find((x) => x.id === q?.quizId);
  if (!q || !quiz) return null;
  const len = (t: string) => expandLengths(t, units);
  const done = q.phase === "result";
  const v = q.judgement.verdict;

  /** A choice button's state once the round is graded. */
  const mark = (isTruth: boolean, picked: boolean) => (!done ? "" : isTruth ? "correct" : picked ? "wrong" : "");

  return (
    <Card
      title={quiz.title}
      actions={
        <button className="link" onClick={closeQuiz}>
          All scenarios
        </button>
      }
    >
      <p className="quiz-score muted" aria-live="polite">
        Score {q.score.right} / {q.score.total}
        {q.score.streak >= 2 && ` · ${q.score.streak} in a row`}
      </p>
      {q.score.total === 0 && q.phase === "judge" && <p className="muted">{quiz.intro}</p>}

      <p className="question">{quiz.question}</p>
      <div className="choices" role="radiogroup" aria-label={quiz.question}>
        <button
          role="radio"
          aria-checked={q.answer?.positionedCorrectly === true}
          className={`choice ${q.answer?.positionedCorrectly === true ? "picked" : ""} ${mark(v === "ok", q.answer?.positionedCorrectly === true)}`}
          disabled={q.phase !== "judge"}
          onClick={() => answerQuiz(true)}
        >
          {quiz.labels.yes}
        </button>
        <button
          role="radio"
          aria-checked={q.answer?.positionedCorrectly === false}
          className={`choice ${q.answer?.positionedCorrectly === false ? "picked" : ""} ${mark(v !== "ok", q.answer?.positionedCorrectly === false)}`}
          disabled={q.phase !== "judge"}
          onClick={() => answerQuiz(false)}
        >
          {quiz.labels.no}
        </button>
      </div>

      {(q.phase === "direction" || (done && q.answer?.positionedCorrectly === false)) && (
        <>
          <p className="question">{quiz.directionQuestion}</p>
          <div className="choices" role="radiogroup" aria-label={quiz.directionQuestion}>
            {(["medial", "lateral"] as const).map((d) => (
              <button
                key={d}
                role="radio"
                aria-checked={q.answer?.direction === d}
                className={`choice ${q.answer?.direction === d ? "picked" : ""} ${mark(v === d, q.answer?.direction === d)}`}
                disabled={q.phase !== "direction"}
                onClick={() => answerQuizDirection(d)}
              >
                {quiz.directions[d]}
              </button>
            ))}
          </div>
        </>
      )}

      {done && q.grade && (
        <div className="result">
          <p className={`badge ${q.grade.right ? "ok" : "no"}`}>{q.grade.headline}</p>
          <table className="measure facts">
            <thead>
              <tr>
                <th />
                <th className="num">This image</th>
                <th className="num">{quiz.labels.correctView}</th>
              </tr>
            </thead>
            <tbody>
              {q.judgement.facts.map((f) => (
                <tr key={f.label}>
                  <td>{f.label}</td>
                  <td className="num">{fmt(f.before, f.unit, units, f.signed)}</td>
                  <td className="num">{fmt(f.after, f.unit, units, f.signed)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {q.judgement.explanation.map((t, i) => (
            <p key={i} className="explain">
              {len(t)}
            </p>
          ))}
          <div className="button-row">
            {v !== "ok" && (
              <button className="btn" onClick={toggleQuizCompare}>
                {q.showingCorrect ? quiz.labels.backToRound : quiz.labels.showCorrect}
              </button>
            )}
            <button className="btn primary" onClick={nextQuizRound}>
              {quiz.labels.next}
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
