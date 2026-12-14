/**
 * The AP foot quiz: "Is this AP foot positioned correctly? If not, which way
 * is it rotated?"
 *
 * The quiz grades on what the image shows (`judge`, which measures the drawn
 * outlines), not on the rotation the round set up. So the first thing pinned
 * here is that the two agree for EVERY rotation a round can draw: a round
 * whose picture did not show its own rotation would grade the student against
 * something they could not see.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { foot } from "../src/data/bodyParts/foot";
import { apFootQuiz, readApFoot, ROTATION_RANGE, shareWords } from "../src/data/quizzes/apFoot";
import type { QuizRound } from "../src/data/quizzes/types";
import { computeImage } from "../src/geometry/image";
import { gradeAnswer } from "../src/learning/quiz";
import { quizzesFor, useStore } from "../src/state/store";

const correctImage = computeImage(foot, apFootQuiz.correct);
const roundAt = (deg: number): QuizRound => ({
  state: { ...apFootQuiz.correct, yawOffset: deg },
  rotationDeg: deg,
});
const judge = (deg: number) => {
  const round = roundAt(deg);
  return apFootQuiz.judge({ image: computeImage(foot, round.state), correct: correctImage, round });
};

const span = ([lo, hi]: [number, number]) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const ROTATED = [...span(ROTATION_RANGE.medial).map((d) => -d), ...span(ROTATION_RANGE.lateral)];
/** The rand values that make a round draw `deg`. */
const randFor = (deg: number): number[] => {
  if (deg === 0) return [0.1];
  const [lo, hi] = ROTATION_RANGE[deg < 0 ? "medial" : "lateral"];
  return [0.9, deg < 0 ? 0.2 : 0.8, (Math.abs(deg) - lo) / (hi - lo + 1) + 1e-9];
};

describe("every round's image shows the rotation it was set up with", () => {
  it("a true AP is judged positioned correctly", () => {
    expect(judge(0).verdict).toBe("ok");
  });

  it.each(ROTATED)("%i degrees is judged rotated, and the right way", (deg) => {
    expect(judge(deg).verdict).toBe(deg > 0 ? "lateral" : "medial");
  });

  it("visibly closes the medial-intermediate cuneiform joint on every rotated round", () => {
    // The book's sign that an AP foot is rotated at all. If a round could draw
    // a rotation that leaves it open, or closes it by a hair no eye could
    // see, the student would be marked wrong for trusting it.
    expect(readApFoot(correctImage).cuneiformJoint).toBeGreaterThan(0.05);
    for (const deg of ROTATED)
      expect(readApFoot(computeImage(foot, roundAt(deg).state)).cuneiformJoint, `${deg}°`).toBeLessThan(-0.05);
  });
});

describe("rounds", () => {
  /** A rand that returns the given values in turn. */
  const seq = (...v: number[]) => {
    let i = 0;
    return () => v[i++ % v.length];
  };

  it("draws a true AP, or a rotation in the quiz's range either way", () => {
    expect(apFootQuiz.makeRound(seq(0.1)).rotationDeg).toBe(0);
    expect(apFootQuiz.makeRound(seq(0.5, 0.2, 0)).rotationDeg).toBe(-ROTATION_RANGE.medial[0]);
    expect(apFootQuiz.makeRound(seq(0.5, 0.9, 0.999)).rotationDeg).toBe(ROTATION_RANGE.lateral[1]);
    for (let i = 0; i < 300; i++) {
      const r = apFootQuiz.makeRound(Math.random);
      expect(r.rotationDeg === 0 || ROTATED.includes(r.rotationDeg), `${r.rotationDeg}`).toBe(true);
      expect(r.state.yawOffset).toBe(r.rotationDeg);
      expect(r.state.presetId).toBe("AP");
      expect(r.state.crAngle).toBe(-10);
    }
  });

  it("is a foot quiz and only a foot quiz", () => {
    expect(quizzesFor("foot").map((q) => q.id)).toEqual([apFootQuiz.id]);
    expect(quizzesFor("chest")).toEqual([]);
  });
});

describe("the explanation names what to look at", () => {
  it("says which way and how to fix it, from the measured numbers", () => {
    const lat = judge(16).explanation.join(" ");
    expect(lat).toContain("closed");
    expect(lat).toContain("LATERAL rotation");
    expect(lat).toContain("roll the foot medially");
    const med = judge(-16).explanation.join(" ");
    expect(med).toContain("MEDIAL rotation");
    expect(med).toContain("roll the foot laterally");
    expect(judge(0).explanation.join(" ")).toContain("about a third");
  });

  it("puts this image's numbers beside the true AP's", () => {
    const f = judge(16).facts;
    const talus = f.find((x) => x.label === "Talus over the calcaneus")!;
    expect(talus.before).toBeGreaterThan(talus.after);
    expect(judge(-16).facts.find((x) => x.label === "Talus over the calcaneus")!.before).toBeLessThan(talus.after);
  });

  it("words shares the way a reader would", () => {
    expect(shareWords(0.366)).toBe("about a third");
    expect(shareWords(0.54)).toBe("about half");
    expect(shareWords(0.21)).toBe("about a quarter");
  });
});

describe("grading", () => {
  const ok = judge(0);
  const lat = judge(15);
  it("a yes on a true AP is right, a no is wrong", () => {
    expect(gradeAnswer({ positionedCorrectly: true }, ok, roundAt(0)).right).toBe(true);
    expect(gradeAnswer({ positionedCorrectly: false, direction: "medial" }, ok, roundAt(0)).right).toBe(false);
  });

  it("a rotated foot needs a no AND the right direction, and every wrong pick says which way it was", () => {
    expect(gradeAnswer({ positionedCorrectly: false, direction: "lateral" }, lat, roundAt(15))).toEqual({
      right: true,
      headline: "Correct: it is rotated laterally, about 15°.",
    });
    const wrongWay = gradeAnswer({ positionedCorrectly: false, direction: "medial" }, lat, roundAt(15));
    expect(wrongWay.right).toBe(false);
    expect(wrongWay.headline).toContain("laterally, not medially");
    const saidYes = gradeAnswer({ positionedCorrectly: true }, lat, roundAt(15));
    expect(saidYes.right).toBe(false);
    expect(saidYes.headline).toContain("rotated laterally, about 15°");
  });
});

describe("the quiz in the store", () => {
  let frames: FrameRequestCallback[] = [];
  beforeAll(() => {
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    }) as unknown as typeof requestAnimationFrame;
    globalThis.performance = { now: () => 0 } as unknown as Performance;
  });
  beforeEach(() => {
    useStore.setState(useStore.getInitialState());
    frames = [];
    vi.restoreAllMocks();
  });
  /** Makes the next round a rotation of `deg`: lateral when positive. */
  const nextRoundIs = (deg: number) => {
    const values = randFor(deg);
    let i = 0;
    vi.spyOn(Math, "random").mockImplementation(() => values[i++ % values.length]);
  };
  const start = (deg: number) => {
    useStore.getState().setBody("foot");
    nextRoundIs(deg);
    useStore.getState().startQuiz(apFootQuiz.id);
  };

  it("puts the round's foot on the screen at once, with nothing to watch move", () => {
    start(18);
    const s = useStore.getState();
    expect(s.mode).toBe("learn");
    expect(s.quiz?.phase).toBe("judge");
    expect(s.quiz?.round.rotationDeg).toBe(18);
    expect(s.pos.yawOffset).toBe(18);
    expect(frames).toHaveLength(0);
  });

  it("asks which way after a no, then grades and scores", () => {
    start(-13);
    useStore.getState().answerQuiz(false);
    expect(useStore.getState().quiz?.phase).toBe("direction");
    useStore.getState().answerQuizDirection("medial");
    const q = useStore.getState().quiz!;
    expect(q.phase).toBe("result");
    expect(q.grade?.right).toBe(true);
    expect(q.score).toEqual({ right: 1, total: 1, streak: 1 });
  });

  it("grades a yes straight away", () => {
    start(0);
    useStore.getState().answerQuiz(true);
    const q = useStore.getState().quiz!;
    expect(q.phase).toBe("result");
    expect(q.grade?.right).toBe(true);
  });

  it("shows the true AP and back after the result, then deals the next foot", () => {
    start(18);
    useStore.getState().answerQuiz(true);
    expect(useStore.getState().quiz?.score).toEqual({ right: 0, total: 1, streak: 0 });
    useStore.getState().toggleQuizCompare();
    expect(useStore.getState().quiz?.showingCorrect).toBe(true);
    expect(frames.length).toBeGreaterThan(0);
    nextRoundIs(0);
    useStore.getState().nextQuizRound();
    const q = useStore.getState().quiz!;
    expect(q.phase).toBe("judge");
    expect(q.showingCorrect).toBe(false);
    expect(q.score.total).toBe(1);
    expect(useStore.getState().pos.yawOffset).toBe(0);
  });

  it("ignores answers out of turn", () => {
    start(15);
    useStore.getState().answerQuizDirection("lateral");
    expect(useStore.getState().quiz?.phase).toBe("judge");
    useStore.getState().toggleQuizCompare();
    expect(useStore.getState().quiz?.showingCorrect).toBe(false);
  });

  it("ends when the student leaves Learn, changes body part or opens a scenario", () => {
    start(0);
    useStore.getState().setMode("explore");
    expect(useStore.getState().quiz).toBeNull();
    start(0);
    useStore.getState().setBody("elbow");
    expect(useStore.getState().quiz).toBeNull();
  });
});
