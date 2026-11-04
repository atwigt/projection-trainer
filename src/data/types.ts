/**
 * Data model for body parts, landmarks, presets and scenarios.
 *
 * Body coordinates (all in cm), patient in anatomical position:
 *   +x = patient's LEFT, +y = SUPERIOR, +z = ANTERIOR.
 * The origin is the point the central ray is centred on (for the chest: the
 * midsagittal / midcoronal intersection at about T7). The patient rotates
 * about this point.
 */
import type { Vec3 } from "../geometry/vec";

interface PrimitiveBase {
  id: string;
  name: string;
  /** Colour in the 3D view. */
  color: string;
  /** 3D opacity (default 1). */
  opacity?: number;
  /**
   * How the structure is drawn on the radiograph:
   * soft = body outline, air = lungs (dark), organ = heart, bone = bright.
   */
  layer: "soft" | "air" | "organ" | "bone";
  /** Relative radiographic density within its layer (default 1). */
  density?: number;
}

/** Convex solid defined by its corner points (vertebral body, sternum, scapula…). */
export interface HullPrimitive extends PrimitiveBase {
  kind: "hull";
  points: Vec3[];
}

/** Ellipsoid (heart, lungs, soft-tissue envelope). */
export interface EllipsoidPrimitive extends PrimitiveBase {
  kind: "ellipsoid";
  center: Vec3;
  radii: Vec3;
  /** Euler rotation in degrees, applied X then Y then Z (R = Rz·Ry·Rx). */
  rotationDeg?: Vec3;
}

/** Tube along a smooth curve through `points` (ribs, clavicles). */
export interface TubePrimitive extends PrimitiveBase {
  kind: "tube";
  points: Vec3[];
  radius: number;
}

export type Primitive = HullPrimitive | EllipsoidPrimitive | TubePrimitive;

export interface Landmark {
  id: string;
  /** Full label, e.g. "Right SC joint". */
  label: string;
  /** Short label drawn next to the point, e.g. "R SC". */
  short: string;
  color: string;
  position: Vec3;
  /** Hidden landmarks are used for measurements but drawn small and unlabeled. */
  hidden?: boolean;
  /**
   * Where the label PREFERS to sit (default: away from the midline).
   *
   * A PREFERENCE, NOT A POSITION, and the difference is the whole of a bug
   * this app shipped. Both this and `labelDy` used to decide the placement
   * outright, and both were chosen by looking at one projected configuration;
   * projection moves the points and these did not move with them, so labels
   * that read correctly at neutral printed on top of each other as soon as a
   * slider moved. They are now the FIRST PROPOSAL that
   * src/components/Radiograph2D/labelLayout.ts tries, and it keeps them
   * whenever nothing collides - so a render that was already correct is
   * unchanged - and overrides them when something does.
   */
  labelSide?: "left" | "right" | "above" | "below";
  /**
   * Extra distance from the point to its label, image cm, in the direction
   * `labelSide` already chose. Default 0.
   *
   * It exists for a row of landmarks too close together for their text: the
   * five MCP joints sit about 2 cm apart on an 18 cm image and their labels
   * are about twice that wide, so no single row of them can be read. Lifting
   * alternate ones starts them on two rows.
   *
   * The measurement that justified the number is re-runnable:
   * `node tools/labelSweep.mjs dist`, which drives the built app in Chrome.
   * The previous version of this comment pointed at "the overlap check in the
   * shot script", and that script was in nobody's repository - so the
   * constant could not be re-checked when the thing it was measured against
   * changed, which is how it came to be carried into states it had never been
   * tested in.
   */
  labelDy?: number;
}

/**
 * Horizontal (image left-right) distance from a landmark to a line through
 * other landmarks, evaluated at the landmark's height on the image.
 * Used for "SC joint to spinous-process midline".
 */
export interface PointToLineMeasurement {
  id: string;
  label: string;
  kind: "pointToLine";
  point: string;
  line: string[];
}

export type MeasurementDef = PointToLineMeasurement;

export interface Preset {
  id: string;
  name: string;
  /**
   * Rotation about the patient's long axis, degrees. 0 = AP (back to IR),
   * +90 = left lateral (left side to IR), 180 = PA, -90 = right lateral.
   * Positive values turn the patient's right side anteriorly.
   */
  yaw: number;
  description: string;
}

export interface BodyPart {
  id: string;
  name: string;
  primitives: Primitive[];
  landmarks: Landmark[];
  measurements: MeasurementDef[];
  /** Landmarks whose rays are drawn in 3D when no scenario is active. */
  rayLandmarks: string[];
  /**
   * Whether the patient's LEFT and RIGHT are meaningful across this image, and
   * so whether it carries the R/L edge markers and a caption naming which edge
   * is which.
   *
   * True for the trunk, and for the shoulder GIRDLE, which spans the midline
   * and carries the SC joint on it. False for an isolated limb: a hand on a
   * receptor has a radial and an ulnar side, not a left and a right, and a lead
   * marker on a limb film names the LIMB, not an edge of the image. The part
   * still models one named side and every label still says which - see the
   * `single-sided parts` block in tests/bodyParts.test.ts - but nothing in the
   * image claims that a side of the IMAGE is a side of the patient.
   *
   * Required rather than optional on purpose. A default would let a new part
   * inherit a side claim nobody checked, and a wrong side letter is the one
   * thing on this image a student has no way of detecting.
   */
  namesPatientSides: boolean;
  presets: Preset[];
  defaults: {
    presetId: string;
    sidCm: number;
    gapCm: number;
  };
  /** Image receptor size (portrait), cm. */
  ir: { widthCm: number; heightCm: number };
}

/** Everything that determines the image. */
export interface PositioningState {
  presetId: string;
  /** Added to the preset's yaw. + = patient's right side rotated anteriorly. */
  yawOffset: number;
  /** + = upper body leans back (superior end moves posteriorly), degrees. */
  lordotic: number;
  /** + = superior end of the body tilts toward the patient's right, degrees. */
  tilt: number;
  /** Central-ray angle, + = cephalic, - = caudal, degrees. */
  crAngle: number;
  /** Source-to-image distance along the central ray, cm. */
  sidCm: number;
  /** Air gap between the body surface nearest the IR and the IR, cm. */
  gapCm: number;
  beam: "divergent" | "parallel";
}
