/**
 * What the quiz puts on the screen, and what it keeps off it.
 *
 * Same harness as tests/drawnImage.test.ts, for the reason given there: under
 * renderToStaticMarkup zustand serves its initial state, so the store MODULE is
 * doubled and its state set by hand. The components, the quiz and the image
 * are the real ones.
 *
 * The point of the quiz is that the student judges the image alone, so the
 * first thing checked is that nothing else on the page names the rotation
 * while a round is open: not the position caption, and not the panel.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AppState, QuizSession } from "../src/state/store";

const h = vi.hoisted(() => ({ state: null as unknown as AppState }));

vi.mock("../src/state/store", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/state/store")>();
  if (h.state === null) h.state = real.useStore.getState();
  const useStore = (selector?: (s: AppState) => unknown) => (selector ? selector(h.state) : h.state);
  (useStore as { getState?: () => AppState }).getState = () => h.state;
  return { ...real, useStore: useStore as unknown as typeof real.useStore };
});

const { PositionBadge } = await import("../src/components/PositionBadge");
const { LearningPanel } = await import("../src/components/Learning/LearningPanel");
const { apFootQuiz } = await import("../src/data/quizzes/apFoot");
const { foot } = await import("../src/data/bodyParts/foot");
const { playRound, gradeAnswer } = await import("../src/learning/quiz");
const { useStore } = await import("../src/state/store");
const { ROTATION_RANGE } = await import("../src/data/quizzes/apFoot");

/** The rand values that make a round draw `deg`. */
const randFor = (deg: number): number[] => {
  if (deg === 0) return [0.1];
  const [lo, hi] = ROTATION_RANGE[deg < 0 ? "medial" : "lateral"];
  return [0.9, deg < 0 ? 0.2 : 0.8, (Math.abs(deg) - lo) / (hi - lo + 1) + 1e-9];
};

const BASE: AppState = useStore.getState();

const text = (markup: string) =>
  markup
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
const render = (c: Parameters<typeof createElement>[0]) => text(renderToStaticMarkup(createElement(c)));

/** A quiz session on a foot rotated `deg`, in `phase`. */
function withQuiz(deg: number, phase: QuizSession["phase"]) {
  const values = randFor(deg);
  let i = 0;
  const { round, judgement } = playRound(foot, apFootQuiz, () => values[i++ % values.length]);
  const answer = phase === "result" ? { positionedCorrectly: true } : null;
  h.state = {
    ...BASE,
    bodyId: "foot",
    mode: "learn",
    pos: round.state,
    quiz: {
      quizId: apFootQuiz.id,
      phase,
      round,
      judgement,
      answer,
      grade: answer ? gradeAnswer(answer, judgement, round) : null,
      showingCorrect: false,
      score: { right: 0, total: phase === "result" ? 1 : 0, streak: 0 },
    },
  };
}

describe("while a round is open", () => {
  it("the position caption does not name the rotation", () => {
    withQuiz(16, "judge");
    const t = render(PositionBadge);
    expect(t).toContain("judge the image");
    expect(t).not.toMatch(/oblique|rotation|16°/);
  });

  it("the panel asks the question and says nothing about the answer", () => {
    withQuiz(-16, "judge");
    const t = render(LearningPanel);
    expect(t).toContain("Is this AP foot positioned correctly?");
    expect(t).toContain("Yes, it's a true AP");
    expect(t).toContain("No, it's rotated");
    expect(t).not.toContain("Which way");
    expect(t).not.toMatch(/medial|lateral|16°/i);
  });

  it("asks which way after a no", () => {
    withQuiz(-16, "direction");
    const t = render(LearningPanel);
    expect(t).toContain("Which way is the foot rotated?");
    expect(t).toContain("Medially");
    expect(t).toContain("Laterally");
  });
});

describe("after the answer", () => {
  it("says which way it was rotated, with the numbers beside the true AP's", () => {
    withQuiz(16, "result");
    const t = render(LearningPanel);
    expect(t).toContain("Not quite: this foot is rotated laterally, about 16°.");
    expect(t).toContain("This image");
    expect(t).toContain("True AP");
    expect(t).toContain("Talus over the calcaneus");
    expect(t).toContain("Show the true AP");
    expect(t).toContain("Next foot");
    expect(t).not.toMatch(/\{-?[\d.]+cm\}/); // every length token written out
  });

  it("the caption is back once the round is graded", () => {
    withQuiz(16, "result");
    expect(render(PositionBadge)).toContain("16° lateral oblique");
  });
});

describe("the quiz list", () => {
  it("offers the foot quiz in Learn instead of the empty-scenarios note", () => {
    h.state = { ...BASE, bodyId: "foot", mode: "learn", quiz: null, session: null };
    const t = render(LearningPanel);
    expect(t).toContain("AP foot: positioned correctly?");
    expect(t).not.toContain("No scenarios for this part yet");
  });
});
