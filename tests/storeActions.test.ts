/**
 * `resetPositioning` and `openScenario`, against the REAL store.
 *
 * WHY THIS FILE EXISTS. These two actions had no direct test. The coverage
 * they used to have went out with tests/storeExaggeration.test.ts, which
 * asserted one field of the state each of them sets; measured at 1860911,
 * twelve separate neuterings of the two actions left the whole suite green.
 * Nothing is doubled here — tests/drawnImage.test.ts and tests/movement.test.ts
 * replace the store MODULE to drive a render, and a double cannot testify
 * about the actions it replaced.
 *
 * THE ANIMATION IS DRIVEN, NOT STUBBED OUT, AND THAT IS THE POINT. The old
 * file installed a `requestAnimationFrame` that never called back, which left
 * the state exactly as the action had set it. That is a fine way to test the
 * state half and it is blind to the other half by construction: with no frame
 * ever delivered, an `openScenario` that started no animation at all, or
 * started one from the wrong pose, or never landed on the scenario's start,
 * is indistinguishable from the real one. So the fake here QUEUES callbacks
 * and the test pumps them with a timestamp it chooses, which makes the glide
 * deterministic and observable.
 *
 * EACH TEST BELOW SAYS WHICH HALF IT PROVES — "sets state" or "animates" —
 * because a test of the easy half reads exactly like a test of the property.
 *
 * WHAT IS NOT CLAIMED, and each of these was found by trying to test it.
 *
 * `resetPositioning` restores the defaults of the CURRENT body part
 * (`body(s.bodyId)`), and this repo ships one body part, so nothing here can
 * tell that apart from "restores the chest's defaults".
 *
 * TWO LINES OF `openScenario` ARE DEAD, in the sense that no assertion can
 * see them, and neither has a test here because a test of either would be
 * furniture. Both were measured, not reasoned about:
 *
 *   - the `stopAnimation()` call at the top. `animate()` increments the same
 *     counter one line later, so removing the call changes nothing.
 *   - the `onDone` callback `() => set({ pos: sc.start })`. It exists to put
 *     the pose exactly on the target in case the last interpolated frame
 *     misses it. It never misses. The evidence comes in two halves because
 *     the fields do, and the first version of this comment gave only the
 *     first half — which was caught in review, because the half it left out
 *     is the one that could have falsified the claim:
 *
 *       FIVE of the six sliders feed a field that is its own independent
 *       `l(x, y) = x + (y - x) * t`. Whether such a field lands exactly is a
 *       pure function of its own (from, to) and nothing else, and `to` is
 *       fixed by the scenario, so sweeping the slider covers every pair that
 *       can occur: 1,950 cases — every value of lordotic, tilt, CR, SID and
 *       gap against all six scenarios — 0 inexact.
 *
 *       `yawOffset` IS NOT THAT SHAPE. It is
 *       `l(yawOf(from), yawOf(to)) - endPreset.yaw`: two roundings rather
 *       than one, over the widest range in the app, and a function of the
 *       preset as well as the offset. It gets its own grid — 8 presets x 121
 *       offsets x 6 scenarios, 5,808 cases — 0 inexact.
 *
 *       `beam` and `presetId` are assigned from the target outright at t=1,
 *       with no arithmetic to round.
 *
 *     AND THE SWEEP WAS SHOWN TO GO RED, because a clean zero out of an
 *     instrument nobody has watched fail is not a result: clamping `t` to
 *     0.9999999 so the glide never quite arrives turns 5,793 of the 5,808
 *     and 1,935 of the 1,950 red, naming `yawOffset` first. The 15 survivors
 *     in each are the cases with nothing to travel — the pose already on the
 *     scenario's own value for that field.
 *
 *     So deleting `onDone` leaves "lands exactly on the scenario's start
 *     position" below green, and that test's pass is NOT evidence about
 *     `onDone`.
 *
 * The identity trick that would discriminate it — `onDone` assigns the
 * scenario's own `start` object, so `expect(pos).toBe(sc.start)` goes red
 * when it is removed — was deliberately not used. It pins which object the
 * store happens to hold rather than anything a student could observe, and a
 * red manufactured that way is worth less than a recorded gap.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { bodyParts, defaultBodyPartId } from "../src/data/bodyParts";
import type { PositioningState } from "../src/data/types";
import { yawOf } from "../src/geometry/image";
import { runScenario } from "../src/learning/runScenario";
import { scenariosFor, useStore } from "../src/state/store";

// ------------------------------------------------------------------ harness

/** Frames the store has asked for and not yet been given. */
let frames: FrameRequestCallback[] = [];
let requests = 0;
/**
 * The clock `animate()` reads, under the test's control.
 *
 * `performance.now()` is what the animation stamps its start with, and the
 * REAL clock makes the first frame inexact: the test cannot know the
 * microsecond animate() took its reading, so a frame the test means to be
 * t=0 lands a fraction either side and the eased position moves by that
 * fraction of the whole journey. Measured on a 220° sweep that was 0.003° —
 * harmless, and it would have had to be absorbed by a tolerance with no
 * derivation behind it, on a number that grows with how far the pose travels
 * and how slow the machine is. A frozen clock removes the question instead:
 * t is exactly 0, exactly 0.5, exactly 1.
 */
let clock = 0;

beforeAll(() => {
  // A node environment has no requestAnimationFrame. This one records the
  // request instead of scheduling it, so a test decides when — and at what
  // timestamp — the next frame arrives.
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
    frames.push(cb);
    return ++requests;
  }) as unknown as typeof requestAnimationFrame;
  globalThis.performance = { now: () => clock } as unknown as Performance;
});

beforeEach(() => {
  useStore.setState(useStore.getInitialState());
  frames = [];
  clock = 0;
});

/** Deliver every pending frame, stamped `now`. Returns how many were sent. */
function pump(now: number): number {
  const due = frames;
  frames = [];
  for (const cb of due) cb(now);
  return due.length;
}

const st = () => useStore.getState();
const chest = bodyParts[defaultBodyPartId];
const CHEST = chest.body;

/**
 * A pose nothing else in this file produces: every axis off its default, a
 * different SID and gap, and the trail on. Used as "where the student was".
 */
const MESSY: Partial<PositioningState> = {
  yawOffset: 40,
  lordotic: 25,
  tilt: -12,
  crAngle: 30,
  sidCm: 101.6,
  gapCm: 20,
};

// --------------------------------------------------------- resetPositioning

describe("resetPositioning — sets state", () => {
  it("the harness really is driving the clock and the frames", () => {
    // The premise the exact timestamps below rest on. If a future node makes
    // `performance` read-only, the override stops taking, the first frame
    // stops being t=0 and the glide assertions start drifting by a fraction
    // of however far the pose travels. That must say so here rather than
    // show up as a flake somewhere else.
    clock = 4242;
    expect(performance.now()).toBe(4242);
    expect(performance.now(), "and it does not advance on its own").toBe(4242);
    clock = 0;
    expect(frames, "no frame is delivered unless a test pumps it").toEqual([]);
  });

  it("puts every positioning field back to where the app started", () => {
    st().setPos(MESSY);
    expect(st().pos, "premise: the pose moved").not.toEqual(useStore.getInitialState().pos);

    st().resetPositioning();

    // Asserted two ways on purpose. The first is the property a student
    // cares about and is independent of how defaultPos() is built; the
    // second states the policy in the test rather than reading it back out
    // of the thing under test, so a defaults table that quietly grew a
    // non-zero lean would fail here instead of being agreed with.
    expect(st().pos).toEqual(useStore.getInitialState().pos);
    expect(st().pos).toEqual({
      presetId: CHEST.defaults.presetId,
      yawOffset: 0,
      lordotic: 0,
      tilt: 0,
      crAngle: 0,
      sidCm: CHEST.defaults.sidCm,
      gapCm: CHEST.defaults.gapCm,
      beam: "divergent",
    });
  });

  it("turns the trail off", () => {
    st().setPos(MESSY);
    st().setReferenceToCurrent();
    expect(st().reference, "premise: there is a ghost to clear").not.toBeNull();

    st().resetPositioning();
    expect(st().reference).toBeNull();
  });

  it("is a positioning reset and nothing else", () => {
    // The scope of the button. It sits in the Display card beside "Set ghost
    // here", not in the scenario UI, and a student who has a scenario open
    // and wants the sliders back should not lose the scenario. Asserted
    // because the cheap implementation of "reset" is to clear everything.
    const [id] = scenariosFor(st().bodyId).map((s) => s.id);
    st().openScenario(id);
    st().toggle("showRays");
    st().setCameraView("side");
    const before = {
      mode: st().mode,
      session: st().session,
      focus: st().focus,
      showLabels: st().showLabels,
      showMeasurements: st().showMeasurements,
      showRays: st().showRays,
      camera: st().camera,
    };
    expect(before.session, "premise: a scenario is open").not.toBeNull();
    expect(before.showRays, "premise: a toggle is off its default").toBe(false);

    st().resetPositioning();

    expect(st().mode).toBe(before.mode);
    expect(st().session).toBe(before.session);
    expect(st().focus).toBe(before.focus);
    expect(st().showLabels).toBe(before.showLabels);
    expect(st().showMeasurements).toBe(before.showMeasurements);
    expect(st().showRays).toBe(before.showRays);
    expect(st().camera).toEqual(before.camera);
  });
});

describe("resetPositioning — animates", () => {
  it("a glide in flight does keep writing pos, when nothing stops it", () => {
    // The control, and the premise for the test below. Without it, "pos did
    // not move after the reset" is satisfied by a harness that never
    // delivers a frame — which is exactly how this went untested before.
    const [id] = scenariosFor(st().bodyId).map((s) => s.id);
    st().setPos(MESSY);
    const before = st().pos;

    st().openScenario(id);
    expect(frames.length, "premise: a frame was requested").toBe(1);
    expect(pump(10_000), "premise: a frame was delivered").toBe(1);

    expect(st().pos, "the glide moved the pose").not.toEqual(before);
  });

  it("stops a glide already in flight, and the reset is what the student is left with", () => {
    // The hard half, and the only thing `stopAnimation()` in this action
    // does. Without it the queued frame lands AFTER the reset and drags the
    // pose back toward the scenario, so the button appears not to work.
    const [id] = scenariosFor(st().bodyId).map((s) => s.id);
    st().setPos(MESSY);
    st().openScenario(id);
    expect(frames.length, "premise: a glide is in flight").toBe(1);

    st().resetPositioning();
    const afterReset = st().pos;
    expect(afterReset).toEqual(useStore.getInitialState().pos);

    expect(pump(10_000), "premise: the pending frame was delivered").toBe(1);

    expect(st().pos, "the dead frame must not write").toEqual(afterReset);
    expect(frames.length, "and must not schedule another").toBe(0);
  });
});

// ------------------------------------------------------------- openScenario

describe("openScenario — sets state", () => {
  const SCENARIO = "ap-right-anterior";

  it("the scenario these assertions name still exists, with a focus list", () => {
    // A premise, because openScenario returns early on an unknown id: a
    // renamed scenario would otherwise turn every test below into one that
    // passes while doing nothing.
    const sc = scenariosFor(defaultBodyPartId).find((s) => s.id === SCENARIO);
    expect(sc, `scenario ${SCENARIO} is gone — pick another`).toBeDefined();
    expect(sc!.focus?.length ?? 0).toBeGreaterThan(0);
  });

  it("opens in learn mode, on the predict phase, with no answer chosen", () => {
    const sc = scenariosFor(defaultBodyPartId).find((s) => s.id === SCENARIO)!;
    st().openScenario(SCENARIO);

    expect(st().mode).toBe("learn");
    expect(st().session?.id).toBe(SCENARIO);
    expect(st().session?.phase).toBe("predict");
    expect(st().session?.choice).toBeNull();
    // The run is the scenario's own evaluation, compared against a separate
    // call rather than against itself.
    expect(JSON.stringify(st().session?.run.evaluation)).toBe(
      JSON.stringify(runScenario(CHEST, sc).evaluation),
    );
  });

  it("emphasises the scenario's landmarks and clears the trail", () => {
    const sc = scenariosFor(defaultBodyPartId).find((s) => s.id === SCENARIO)!;
    st().setReferenceToCurrent();
    expect(st().reference, "premise: a ghost is showing").not.toBeNull();

    st().openScenario(SCENARIO);

    expect(st().focus).toEqual(sc.focus);
    expect(st().reference, "a ghost from explore mode has no meaning here").toBeNull();
  });

  it("does nothing whatever on an id that is not a scenario", () => {
    st().setPos(MESSY);
    const before = JSON.stringify({
      pos: st().pos,
      mode: st().mode,
      session: st().session,
      focus: st().focus,
      reference: st().reference,
    });

    st().openScenario("not-a-scenario");

    expect(
      JSON.stringify({
        pos: st().pos,
        mode: st().mode,
        session: st().session,
        focus: st().focus,
        reference: st().reference,
      }),
    ).toBe(before);
    expect(frames.length, "and starts no animation").toBe(0);
  });
});

describe("openScenario — animates", () => {
  // Deliberately NOT opened from the default pose. Every chest scenario's
  // `start` is the default positioning on one preset or the other, so opening
  // one from a fresh store gives the glide nothing to travel: `from` and `to`
  // are the same pose, every frame writes the same values, and a glide that
  // started at the wrong end would be indistinguishable from the real one.
  // The fixture has to reach the code before a test of it means anything.
  const SCENARIO = "ap-right-anterior";

  const openFromAMessyPose = () => {
    st().setPos(MESSY);
    const before = st().pos;
    const sc = scenariosFor(defaultBodyPartId).find((s) => s.id === SCENARIO)!;
    expect(before, "premise: the student's pose is not the scenario's start").not.toEqual(sc.start);
    // The clock is frozen, so the animation's own t0 is this value exactly.
    const t0 = clock;
    st().openScenario(SCENARIO);
    return { before, sc, t0 };
  };

  it("opening does not move the pose — the glide does", () => {
    // The two halves, separated. The state above is set synchronously; the
    // pose is not touched until a frame is delivered. An implementation that
    // set `pos` outright would pass every "sets state" test and fail here.
    const { before } = openFromAMessyPose();
    expect(st().pos, "still where the student left it").toEqual(before);
    expect(frames.length, "a frame has been asked for").toBe(1);
  });

  it("starts the glide from where the student was, not from the scenario", () => {
    // `animate(b, s.pos, sc.start, ...)` — the first frame is the live pose,
    // re-expressed on the scenario's preset. Asserted on the absolute yaw and
    // the angles rather than on the object, because lerpState rewrites
    // presetId and yawOffset at every t including 0 and they are the same
    // pose stated differently.
    const { before, t0 } = openFromAMessyPose();

    // Stamped at the animation's own start, so t is exactly 0.
    expect(pump(t0)).toBe(1);

    expect(yawOf(CHEST, st().pos), "same absolute yaw").toBeCloseTo(yawOf(CHEST, before), 3);
    expect(st().pos.lordotic).toBeCloseTo(before.lordotic, 3);
    expect(st().pos.tilt).toBeCloseTo(before.tilt, 3);
    expect(st().pos.crAngle).toBeCloseTo(before.crAngle, 3);
    expect(st().pos.sidCm).toBeCloseTo(before.sidCm, 3);
    expect(st().pos.gapCm).toBeCloseTo(before.gapCm, 3);
  });

  it("passes through the middle rather than jumping", () => {
    // Strictly between the two poses on the axis with the largest gap, which
    // is what makes it a glide and not a cut.
    const { before, sc, t0 } = openFromAMessyPose();
    expect(pump(t0 + 350)).toBe(1);

    const mid = st().pos.lordotic;
    const lo = Math.min(before.lordotic, sc.start.lordotic);
    const hi = Math.max(before.lordotic, sc.start.lordotic);
    expect(hi - lo, "premise: lordotic has somewhere to travel").toBeGreaterThan(1);
    expect(mid).toBeGreaterThan(lo);
    expect(mid).toBeLessThan(hi);
  });

  it("lands exactly on the scenario's start position", () => {
    // What this proves is that the glide ENDS on the scenario's start rather
    // than somewhere near it, and that it stops. It is NOT evidence about the
    // `onDone` callback that nominally puts it there: the final interpolated
    // frame already lands exactly, over all six sliders including the awkward
    // one, so removing `onDone` leaves this green. The header has the sweep
    // and the control that shows the sweep can fail.
    const { sc, t0 } = openFromAMessyPose();
    expect(pump(t0 + 10_000), "premise: the final frame was delivered").toBe(1);

    expect(st().pos).toEqual(sc.start);
    expect(frames.length, "and the glide is over").toBe(0);
  });
});
