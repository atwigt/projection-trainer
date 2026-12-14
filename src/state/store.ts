import { create } from "zustand";
import { bodyParts, defaultBodyPartId } from "../data/bodyParts";
import type { BodyPart, PositioningState } from "../data/types";
import type { Scenario } from "../data/scenarios/types";
import { yawOf } from "../geometry/image";
import { DEFAULT_UNITS, type Units } from "../geometry/units";
import type { PositioningQuiz, QuizJudgement, QuizRound } from "../data/quizzes/types";
import { gradeAnswer, playRound, type QuizAnswer, type QuizGrade } from "../learning/quiz";
import { type ScenarioRun, runScenario } from "../learning/runScenario";

export type Mode = "explore" | "learn";
export type CameraView = "overview" | "patient" | "side";

export interface ScenarioSession {
  id: string;
  phase: "predict" | "animating" | "result";
  choice: string | null;
  run: ScenarioRun;
}

export interface QuizSession {
  quizId: string;
  /** judge: "positioned correctly?"; direction: "which way?"; result: graded. */
  phase: "judge" | "direction" | "result";
  round: QuizRound;
  judgement: QuizJudgement;
  answer: QuizAnswer | null;
  grade: QuizGrade | null;
  /** After the result, whether the views show the correct position for comparison. */
  showingCorrect: boolean;
  score: { right: number; total: number; streak: number };
}

export interface AppState {
  bodyId: string;
  pos: PositioningState;
  mode: Mode;
  /** Ghost/trail reference state, or null when trail mode is off. */
  reference: PositioningState | null;
  showLabels: boolean;
  showMeasurements: boolean;
  showRays: boolean;
  /**
   * Bone primitives picked out in both views, by primitive id. Empty = none
   * highlighted, which is the default and is what a student who never opens
   * the control sees.
   *
   * Part-scoped: the ids belong to the selected part, so `setBody` clears it
   * for the same reason it clears `focus`.
   */
  highlightedBones: string[];
  /**
   * Landmarks the user has switched off, by landmark id. Empty = every
   * landmark visible, the default.
   *
   * This is a DISPLAY set and nothing else reads it. It is deliberately not
   * passed to `computeImage`, so no measurement, projected position or marker
   * can depend on it — hiding a landmark cannot move a number. Distinct from
   * the `hidden` flag on `Landmark`, which is the part's own statement that a
   * landmark exists for a measurement and should be drawn small and unlabeled.
   */
  hiddenLandmarks: string[];
  /** Display units for every length the app reports. The model stays cm. */
  units: Units;
  /** Landmarks emphasised by the current scenario. */
  focus: string[] | null;
  session: ScenarioSession | null;
  /** The positioning quiz in progress, or null. */
  quiz: QuizSession | null;
  /** Camera preset for the 3D view; the key bumps on every request. */
  camera: { view: CameraView; key: number };

  setBody: (id: string) => void;
  setPos: (p: Partial<PositioningState>) => void;
  /** One joint's angle, degrees; the other joints keep theirs. */
  setJoint: (id: string, deg: number) => void;
  applyPreset: (presetId: string) => void;
  resetPositioning: () => void;
  setCameraView: (view: CameraView) => void;
  setMode: (m: Mode) => void;
  setTrail: (on: boolean) => void;
  setReferenceToCurrent: () => void;
  toggle: (key: "showLabels" | "showMeasurements" | "showRays") => void;
  toggleBone: (id: string) => void;
  setHighlightedBones: (ids: string[]) => void;
  toggleLandmarkVisible: (id: string) => void;
  setLandmarksVisible: (ids: string[], visible: boolean) => void;
  setUnits: (u: Units) => void;
  openScenario: (id: string) => void;
  choose: (choiceId: string) => void;
  submit: () => void;
  replay: () => void;
  closeScenario: () => void;
  startQuiz: (id: string) => void;
  /** The yes/no answer to "is this positioned correctly?". */
  answerQuiz: (positionedCorrectly: boolean) => void;
  answerQuizDirection: (direction: "medial" | "lateral") => void;
  /** After the result: glide to the correct position and back. */
  toggleQuizCompare: () => void;
  nextQuizRound: () => void;
  closeQuiz: () => void;
}

export const body = (id: string): BodyPart => bodyParts[id].body;
export const scenariosFor = (id: string): Scenario[] => bodyParts[id].scenarios;
export const quizzesFor = (id: string): PositioningQuiz[] => bodyParts[id].quizzes ?? [];

function defaultPos(b: BodyPart): PositioningState {
  const preset = b.presets.find((p) => p.id === b.defaults.presetId);
  const pos: PositioningState = {
    presetId: b.defaults.presetId,
    yawOffset: 0,
    lordotic: 0,
    tilt: 0,
    crAngle: preset?.crAngle ?? 0,
    sidCm: b.defaults.sidCm,
    gapCm: b.defaults.gapCm,
    beam: "divergent",
  };
  // Only a part that has joints carries the field, so every other part's
  // default state is the object it always was.
  if (b.joints?.length) pos.joints = { ...(preset?.joints ?? {}) };
  return pos;
}

/** Every joint angle either state names, interpolated; a missing angle is 0. */
function lerpJoints(
  from: PositioningState["joints"],
  to: PositioningState["joints"],
  t: number,
): PositioningState["joints"] {
  if (!from && !to) return undefined;
  const out: Record<string, number> = {};
  for (const id of new Set([...Object.keys(from ?? {}), ...Object.keys(to ?? {})])) {
    const a = from?.[id] ?? 0;
    const b = to?.[id] ?? 0;
    out[id] = a + (b - a) * t;
  }
  return out;
}

// ------------------------------------------------------------- animation
let animToken = 0;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** Interpolates every numeric positioning parameter (absolute yaw included). */
function lerpState(b: BodyPart, from: PositioningState, to: PositioningState, t: number): PositioningState {
  const l = (x: number, y: number) => x + (y - x) * t;
  const endPreset = b.presets.find((p) => p.id === to.presetId) ?? b.presets[0];
  const yaw = l(yawOf(b, from), yawOf(b, to));
  return {
    presetId: endPreset.id,
    yawOffset: yaw - endPreset.yaw,
    lordotic: l(from.lordotic, to.lordotic),
    tilt: l(from.tilt, to.tilt),
    crAngle: l(from.crAngle, to.crAngle),
    sidCm: l(from.sidCm, to.sidCm),
    gapCm: l(from.gapCm, to.gapCm),
    beam: t < 1 ? from.beam : to.beam,
    ...(from.joints || to.joints ? { joints: lerpJoints(from.joints, to.joints, t) } : {}),
  };
}

function animate(
  b: BodyPart,
  from: PositioningState,
  to: PositioningState,
  ms: number,
  onFrame: (s: PositioningState) => void,
  onDone: () => void,
) {
  const token = ++animToken;
  const t0 = performance.now();
  const step = (now: number) => {
    if (token !== animToken) return;
    const t = Math.min(1, (now - t0) / ms);
    onFrame(lerpState(b, from, to, ease(t)));
    if (t < 1) requestAnimationFrame(step);
    else onDone();
  };
  requestAnimationFrame(step);
}

const stopAnimation = () => {
  animToken++;
};

// ------------------------------------------------------------- store
export const useStore = create<AppState>((set, get) => {
  const initialBody = body(defaultBodyPartId);
  /** Grades the round and moves the quiz to its result. */
  const finishQuizRound = (answer: QuizAnswer) => {
    const q = get().quiz;
    if (!q) return;
    const grade = gradeAnswer(answer, q.judgement, q.round);
    set({
      quiz: {
        ...q,
        phase: "result",
        answer,
        grade,
        score: {
          right: q.score.right + (grade.right ? 1 : 0),
          total: q.score.total + 1,
          streak: grade.right ? q.score.streak + 1 : 0,
        },
      },
    });
  };
  return {
    bodyId: defaultBodyPartId,
    pos: defaultPos(initialBody),
    mode: "explore",
    reference: null,
    showLabels: true,
    showMeasurements: true,
    showRays: true,
    highlightedBones: [],
    hiddenLandmarks: [],
    units: DEFAULT_UNITS,
    focus: null,
    session: null,
    quiz: null,
    camera: { view: "overview", key: 0 },

    setBody: (id) => {
      if (!bodyParts[id] || id === get().bodyId) return;
      // Everything downstream is keyed to the part: the positioning, the
      // ghost, the scenario and its focus all describe landmarks and presets
      // that may not exist on the new one. Reset rather than carry them over.
      //
      // The bone highlight and the hidden-landmark set are part-scoped for the
      // same reason and are cleared with them: a chest rib id means nothing on
      // a hand, and a stale id left in either list would be a selection the
      // student cannot see and cannot clear. `units` is NOT reset — it is a
      // display preference about the reader, not about the part.
      stopAnimation();
      set({
        bodyId: id,
        pos: defaultPos(body(id)),
        reference: null,
        session: null,
        quiz: null,
        focus: null,
        highlightedBones: [],
        hiddenLandmarks: [],
      });
    },
    setPos: (p) => {
      if (get().session?.phase === "animating") return;
      set((s) => ({ pos: { ...s.pos, ...p } }));
    },
    setJoint: (id, deg) => {
      if (get().session?.phase === "animating") return;
      set((s) => ({ pos: { ...s.pos, joints: { ...(s.pos.joints ?? {}), [id]: deg } } }));
    },
    applyPreset: (presetId) =>
      set((s) => {
        const b = body(s.bodyId);
        const preset = b.presets.find((p) => p.id === presetId);
        const pos: PositioningState = { ...s.pos, presetId, yawOffset: 0, lordotic: 0, tilt: 0 };
        // A standard view is a whole position: its joints, and its CR angle
        // when it names one. A part with no joints gets no joints field.
        if (b.joints?.length) pos.joints = { ...(preset?.joints ?? {}) };
        if (preset?.crAngle !== undefined) pos.crAngle = preset.crAngle;
        return { pos };
      }),
    resetPositioning: () => {
      stopAnimation();
      set((s) => ({ pos: defaultPos(body(s.bodyId)), reference: null }));
    },
    setCameraView: (view) => set((s) => ({ camera: { view, key: s.camera.key + 1 } })),
    setMode: (mode) => {
      if (mode === "explore") {
        get().closeScenario();
        get().closeQuiz();
      }
      set({ mode });
    },
    setTrail: (on) => set((s) => ({ reference: on ? s.pos : null })),
    setReferenceToCurrent: () => set((s) => ({ reference: s.pos })),
    toggle: (key) => set((s) => ({ [key]: !s[key] }) as Partial<AppState>),

    toggleBone: (id) =>
      set((s) => ({
        highlightedBones: s.highlightedBones.includes(id)
          ? s.highlightedBones.filter((x) => x !== id)
          : [...s.highlightedBones, id],
      })),
    setHighlightedBones: (ids) => set({ highlightedBones: [...new Set(ids)] }),
    toggleLandmarkVisible: (id) =>
      set((s) => ({
        hiddenLandmarks: s.hiddenLandmarks.includes(id)
          ? s.hiddenLandmarks.filter((x) => x !== id)
          : [...s.hiddenLandmarks, id],
      })),
    setLandmarksVisible: (ids, visible) =>
      set((s) => {
        const touched = new Set(ids);
        const kept = s.hiddenLandmarks.filter((x) => !touched.has(x));
        return { hiddenLandmarks: visible ? kept : [...new Set([...kept, ...ids])] };
      }),
    setUnits: (units) => set({ units }),

    openScenario: (id) => {
      const s = get();
      const b = body(s.bodyId);
      const sc = scenariosFor(s.bodyId).find((x) => x.id === id);
      if (!sc) return;
      stopAnimation();
      set({
        mode: "learn",
        quiz: null,
        session: { id, phase: "predict", choice: null, run: runScenario(b, sc) },
        focus: sc.focus,
        reference: null,
      });
      // Glide from wherever we are to the scenario's starting position.
      animate(b, s.pos, sc.start, 700, (pos) => set({ pos }), () => set({ pos: sc.start }));
    },
    choose: (choiceId) =>
      set((s) => (s.session?.phase === "predict" ? { session: { ...s.session, choice: choiceId } } : {})),
    submit: () => {
      const s = get();
      if (!s.session || !s.session.choice) return;
      get().replay();
    },
    replay: () => {
      const s = get();
      const sess = s.session;
      if (!sess) return;
      const sc = scenariosFor(s.bodyId).find((x) => x.id === sess.id);
      if (!sc) return;
      const b = body(s.bodyId);
      set({ pos: sc.start, reference: sc.start, session: { ...sess, phase: "animating" } });
      animate(
        b,
        sc.start,
        sc.end,
        1800,
        (pos) => set({ pos }),
        () => set((st) => ({ pos: sc.end, session: st.session && { ...st.session, phase: "result" } })),
      );
    },
    closeScenario: () => {
      stopAnimation();
      set({ session: null, focus: null });
    },

    startQuiz: (id) => {
      const s = get();
      const quiz = quizzesFor(s.bodyId).find((q) => q.id === id);
      if (!quiz) return;
      stopAnimation();
      const { round, judgement } = playRound(body(s.bodyId), quiz, Math.random);
      // Straight to the round's position, with no glide: watching the image
      // move from the last one would show which way the foot turned.
      set({
        mode: "learn",
        session: null,
        focus: null,
        reference: null,
        pos: round.state,
        quiz: {
          quizId: id,
          phase: "judge",
          round,
          judgement,
          answer: null,
          grade: null,
          showingCorrect: false,
          score: { right: 0, total: 0, streak: 0 },
        },
      });
    },
    answerQuiz: (positionedCorrectly) => {
      const q = get().quiz;
      if (!q || q.phase !== "judge") return;
      if (!positionedCorrectly) {
        set({ quiz: { ...q, phase: "direction", answer: { positionedCorrectly } } });
        return;
      }
      finishQuizRound({ positionedCorrectly });
    },
    answerQuizDirection: (direction) => {
      const q = get().quiz;
      if (!q || q.phase !== "direction") return;
      finishQuizRound({ positionedCorrectly: false, direction });
    },
    toggleQuizCompare: () => {
      const s = get();
      const q = s.quiz;
      if (!q || q.phase !== "result") return;
      const quiz = quizzesFor(s.bodyId).find((x) => x.id === q.quizId);
      if (!quiz) return;
      const to = q.showingCorrect ? q.round.state : quiz.correct;
      set({ quiz: { ...q, showingCorrect: !q.showingCorrect }, reference: q.showingCorrect ? null : q.round.state });
      animate(body(s.bodyId), s.pos, to, 1200, (pos) => set({ pos }), () => set({ pos: to }));
    },
    nextQuizRound: () => {
      const s = get();
      const q = s.quiz;
      if (!q) return;
      const quiz = quizzesFor(s.bodyId).find((x) => x.id === q.quizId);
      if (!quiz) return;
      stopAnimation();
      const { round, judgement } = playRound(body(s.bodyId), quiz, Math.random);
      set({
        reference: null,
        pos: round.state,
        quiz: { ...q, phase: "judge", round, judgement, answer: null, grade: null, showingCorrect: false },
      });
    },
    closeQuiz: () => {
      if (!get().quiz) return;
      stopAnimation();
      set({ quiz: null, reference: null });
    },
  };
});
