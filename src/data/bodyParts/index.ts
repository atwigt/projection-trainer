/**
 * Body-part registry. To add a body part (hand, elbow, C-spine…), create a
 * data file exporting a `BodyPart` (and optionally scenarios) and add it
 * here.
 */
import { apFootQuiz } from "../quizzes/apFoot";
import type { PositioningQuiz } from "../quizzes/types";
import type { Scenario } from "../scenarios/types";
import { chestScenarios } from "../scenarios/chest";
import { elbowScenarios } from "../scenarios/elbow";
import { pelvisScenarios } from "../scenarios/pelvis";
import type { BodyPart } from "../types";
import { chest } from "./chest";
import { elbow } from "./elbow";
import { foot } from "./foot";
import { hand } from "./hand";
import { pelvis } from "./pelvis";
import { shoulder } from "./shoulder";

export interface BodyPartEntry {
  body: BodyPart;
  scenarios: Scenario[];
  /** "Is this positioned correctly?" quizzes. Optional: most parts have none yet. */
  quizzes?: PositioningQuiz[];
}

export const bodyParts: Record<string, BodyPartEntry> = {
  chest: { body: chest, scenarios: chestScenarios },
  pelvis: { body: pelvis, scenarios: pelvisScenarios },
  // Scenarios are per-part and the shoulder, hand and foot have none yet (the
  // foot has a positioning quiz instead); the learn panel
  // has to read an empty list without falling over.
  shoulder: { body: shoulder, scenarios: [] },
  elbow: { body: elbow, scenarios: elbowScenarios },
  hand: { body: hand, scenarios: [] },
  foot: { body: foot, scenarios: [], quizzes: [apFootQuiz] },
};

export const defaultBodyPartId = "chest";
