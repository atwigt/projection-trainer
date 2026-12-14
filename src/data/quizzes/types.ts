import type { ImageResult } from "../../geometry/image";
import type { Fact } from "../scenarios/types";
import type { PositioningState } from "../types";

/**
 * A positioning quiz: "is this view positioned correctly, and if not, which
 * way is it rotated?" The student sees only the image.
 *
 * Unlike a scenario, nothing moves before the answer. Each round is one
 * position, drawn at random from the quiz's own spread of rotations, and the
 * student judges the radiograph of it.
 *
 * MEASURED, NOT LOOKED UP, like the scenarios. `judge` reads the projected
 * image and says what the geometry shows. The round's own rotation is what
 * the quiz meant to set up, and a test checks that every rotation a round can
 * draw is judged as the rotation it is (tests/footQuiz.test.ts). The grade
 * comes from `judge`, so if the model and the setup ever disagree the student
 * is graded on what the picture shows.
 */

/** "ok" is a correctly positioned view. */
export type QuizVerdict = "ok" | "medial" | "lateral";

export interface QuizRound {
  /** The position the student judges. */
  state: PositioningState;
  /** The rotation the round set up, degrees from the correct view; + is lateral. */
  rotationDeg: number;
}

export interface QuizJudgement {
  verdict: QuizVerdict;
  /** "This image" against "correct view". */
  facts: Fact[];
  /** Plain-language reading of the image, built from the measured numbers. */
  explanation: string[];
}

export interface QuizJudgeContext {
  /** The image the student judged. */
  image: ImageResult;
  /** The same part correctly positioned, for comparison. */
  correct: ImageResult;
  round: QuizRound;
}

export interface PositioningQuiz {
  id: string;
  title: string;
  /** What the student is told before the first round. */
  intro: string;
  /** Asked of every image. */
  question: string;
  /** Asked after a "No". */
  directionQuestion: string;
  /** Button and column wording, in the view's own terms. */
  labels: {
    yes: string;
    no: string;
    /** Column heading and button wording for the correctly positioned view. */
    correctView: string;
    showCorrect: string;
    backToRound: string;
    next: string;
  };
  /** The choice text for each direction. */
  directions: { medial: string; lateral: string };
  /** The correctly positioned state, shown on "Show the correct view". */
  correct: PositioningState;
  /** Draws one round. `rand` returns [0, 1), like Math.random. */
  makeRound: (rand: () => number) => QuizRound;
  judge: (ctx: QuizJudgeContext) => QuizJudgement;
}
