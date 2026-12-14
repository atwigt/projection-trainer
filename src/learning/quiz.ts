import type { PositioningQuiz, QuizJudgement, QuizRound, QuizVerdict } from "../data/quizzes/types";
import type { BodyPart } from "../data/types";
import { computeImage } from "../geometry/image";

export interface QuizAnswer {
  /** The student's yes/no: "is this positioned correctly?" */
  positionedCorrectly: boolean;
  /** After a "No", which way they think it is rotated. */
  direction?: "medial" | "lateral";
}

export interface QuizGrade {
  right: boolean;
  /** One line that says what they got right or wrong. */
  headline: string;
}

/** Draws a round and judges its image. */
export function playRound(
  body: BodyPart,
  quiz: PositioningQuiz,
  rand: () => number,
): { round: QuizRound; judgement: QuizJudgement } {
  const round = quiz.makeRound(rand);
  const judgement = quiz.judge({
    image: computeImage(body, round.state),
    correct: computeImage(body, quiz.correct),
    round,
  });
  return { round, judgement };
}

const rotationWords = (v: QuizVerdict, deg: number) =>
  `rotated ${v === "medial" ? "medially" : "laterally"}${deg ? `, about ${Math.abs(Math.round(deg))}°` : ""}`;

/**
 * The grade, from what the image shows (`judgement.verdict`), not from the
 * rotation the round set up. `round.rotationDeg` only adds the size of the
 * rotation to the wording.
 */
export function gradeAnswer(answer: QuizAnswer, judgement: QuizJudgement, round: QuizRound): QuizGrade {
  const v = judgement.verdict;
  const rot = rotationWords(v, round.rotationDeg);
  if (v === "ok") {
    return answer.positionedCorrectly
      ? { right: true, headline: "Correct: this is a true AP." }
      : { right: false, headline: "Not quite: this one is a true AP, not rotated." };
  }
  if (answer.positionedCorrectly) return { right: false, headline: `Not quite: this foot is ${rot}.` };
  if (answer.direction === v) return { right: true, headline: `Correct: it is ${rot}.` };
  return {
    right: false,
    headline: `Half right: it is rotated, but ${v === "medial" ? "medially" : "laterally"}, not ${v === "medial" ? "laterally" : "medially"}. This foot is ${rot}.`,
  };
}
