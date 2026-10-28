/**
 * The store's own handling of the exaggeration factor, against the real store.
 *
 * It is a separate file from tests/exaggeration.test.ts because that file
 * doubles the store module to get arbitrary state into a render, and a double
 * cannot testify about the actions it replaced. Nothing is doubled here.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { scenariosFor, useStore } from "../src/state/store";

beforeAll(() => {
  // openScenario() glides the model to the scenario's start position, and the
  // glide is driven by requestAnimationFrame, which a node environment has
  // not got. A no-op that never calls back leaves the state exactly as the
  // action set it, which is what these assertions are about — and it is the
  // animation, not the action, that is being stubbed out.
  globalThis.requestAnimationFrame = (() => 0) as unknown as typeof requestAnimationFrame;
});

beforeEach(() => useStore.setState(useStore.getInitialState()));

describe("the exaggeration factor in the store", () => {
  it("starts off", () => {
    expect(useStore.getState().exaggeration).toBe(1);
  });

  it("is set by setExaggeration", () => {
    useStore.getState().setExaggeration(3);
    expect(useStore.getState().exaggeration).toBe(3);
  });

  it("goes off when the position is reset", () => {
    useStore.getState().setExaggeration(5);
    useStore.getState().resetPositioning();
    expect(useStore.getState().exaggeration).toBe(1);
  });

  it("goes off when a scenario is opened", () => {
    // A scenario asks the student to judge an image and then grades the
    // answer. Exaggeration cannot reach the grading — tests/exaggeration.
    // test.ts measures that — but it can reach the image being judged, and a
    // prediction made off a 5x drawing would be marked against a life-size
    // one. So opening a scenario turns it off.
    //
    // The id is read out of the data rather than written here, because
    // openScenario() returns early on an unknown id: a renamed scenario would
    // otherwise turn this into a test that passes while doing nothing.
    const [id] = scenariosFor(useStore.getState().bodyId).map((s) => s.id);
    expect(id, "premise: the default body part has a scenario").toBeTruthy();

    useStore.getState().setExaggeration(5);
    expect(useStore.getState().exaggeration, "premise: it was on").toBe(5);

    useStore.getState().openScenario(id);
    expect(useStore.getState().session?.id, "premise: the scenario opened").toBe(id);
    expect(useStore.getState().exaggeration).toBe(1);
  });
});
