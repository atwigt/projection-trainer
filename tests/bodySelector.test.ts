import { beforeEach, describe, expect, it } from "vitest";
import { bodyParts, defaultBodyPartId } from "../src/data/bodyParts";
import { computeImage } from "../src/geometry/image";
import { body, useStore } from "../src/state/store";

/**
 * The selector, driven through the store.
 *
 * It is tested here and not in a render test for a measured reason: under
 * renderToStaticMarkup the zustand hook returns the store's INITIAL state
 * whatever setState has been called with, so a rendered component can only
 * ever show the default chest and would report a broken selector as working.
 * The store is the thing with the behaviour, so the store is what is driven.
 */
const reset = () => {
  useStore.setState({ bodyId: defaultBodyPartId });
  useStore.getState().resetPositioning();
};

beforeEach(reset);

describe("setBody", () => {
  it("switches the part and takes that part's own defaults with it", () => {
    for (const [id, entry] of Object.entries(bodyParts)) {
      reset();
      useStore.getState().setBody(id);
      const s = useStore.getState();
      expect(s.bodyId, id).toBe(id);
      // Not the chest's defaults, the new part's: a hand on a 72 inch chest
      // SID with a 3 cm gap is a different image from the one its file asks for.
      expect(s.pos.presetId, id).toBe(entry.body.defaults.presetId);
      expect(s.pos.sidCm, id).toBe(entry.body.defaults.sidCm);
      expect(s.pos.gapCm, id).toBe(entry.body.defaults.gapCm);
      expect(s.pos.yawOffset, id).toBe(0);
      expect(s.pos.lordotic, id).toBe(0);
      expect(s.pos.tilt, id).toBe(0);
      // A preset may carry its own CR angle (the AP foot's 10 degrees toward
      // the heel); otherwise the CR starts perpendicular.
      const preset = entry.body.presets.find((p) => p.id === entry.body.defaults.presetId);
      expect(s.pos.crAngle, id).toBe(preset?.crAngle ?? 0);
    }
  });

  it("drops state that belongs to the part being left behind", () => {
    // A ghost, a scenario session and a focus list all name landmarks and
    // presets of the OLD part. Carried across they would address ids the new
    // part does not have.
    useStore.setState({
      reference: { ...useStore.getState().pos, yawOffset: 20 },
      focus: ["rSC", "lSC"],
      session: { id: "ap-right-anterior", phase: "result", choice: "rCloser" } as never,
    });
    useStore.getState().setBody("hand");
    const s = useStore.getState();
    expect(s.reference).toBeNull();
    expect(s.focus).toBeNull();
    expect(s.session).toBeNull();
  });

  it("leaves the positioning alone when the same part is reselected", () => {
    useStore.getState().setPos({ yawOffset: 17, crAngle: 9 });
    useStore.getState().setBody(defaultBodyPartId);
    expect(useStore.getState().pos.yawOffset).toBe(17);
    expect(useStore.getState().pos.crAngle).toBe(9);
  });

  it("ignores an id that is not a registered part", () => {
    const before = useStore.getState();
    useStore.getState().setBody("femur");
    const after = useStore.getState();
    expect(after.bodyId).toBe(before.bodyId);
    expect(after.pos).toEqual(before.pos);
  });

  it("leaves every part in a state that actually projects", () => {
    // The point of the reset: whatever the store ends up holding has to be a
    // position the new part can be imaged in, not one inherited from the last.
    for (const id of Object.keys(bodyParts)) {
      reset();
      useStore.getState().setBody(id);
      const s = useStore.getState();
      const b = body(s.bodyId);
      expect(b.presets.map((p) => p.id), id).toContain(s.pos.presetId);
      const img = computeImage(b, s.pos);
      expect(img.geometryCheck.inverted, id).toBe(false);
      expect(img.geometryCheck.extreme, id).toBe(false);
      expect(Object.keys(img.landmarks).length, id).toBe(b.landmarks.length);
    }
  });

  it("survives switching between every pair of parts in both directions", () => {
    // Switching A->B->A is where leftover state shows up, and the pairs are
    // cheap enough to do exhaustively rather than sampling.
    const ids = Object.keys(bodyParts);
    for (const a of ids)
      for (const bId of ids) {
        reset();
        useStore.getState().setBody(a);
        useStore.getState().setPos({ yawOffset: 12 });
        useStore.getState().setBody(bId);
        const s = useStore.getState();
        expect(s.bodyId, `${a}->${bId}`).toBe(a === bId ? a : bId);
        const part = body(s.bodyId);
        expect(part.presets.map((p) => p.id), `${a}->${bId}`).toContain(s.pos.presetId);
        // The carried-over yaw must not survive a real switch.
        if (a !== bId) expect(s.pos.yawOffset, `${a}->${bId}`).toBe(0);
        expect(() => computeImage(part, s.pos)).not.toThrow();
      }
  });
});
