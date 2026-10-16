/**
 * How a picked-out bone is drawn, in one place because it is drawn in two.
 *
 * The 3D view and the radiograph are different media — a lit material against
 * a pale background, and a bright shape against a near-black receptor — so
 * they cannot share a single colour value. What they must share is the HUE, or
 * a student cannot tell that the green thing in the model is the green thing
 * on the image. Keeping both here is what stops them drifting apart.
 *
 * Green, specifically. Measured against what the app already draws rather than
 * chosen by taste: the beam, its edges and the central-ray crosshair are amber
 * (#d4a017, #e9c46a), and the chest's eight landmark colours are two reds, a
 * gold, a blue, a cyan, a purple, a brown and a pink. Green is the one
 * conspicuous hue nothing else in either view uses, so a highlight cannot be
 * mistaken for a ray or for a landmark dot.
 */
export const BONE_HIGHLIGHT = {
  /** Material colour for a highlighted mesh in the 3D view. */
  color3d: "#2fbf71",
  /** Emissive tint, so a highlighted bone reads inside the translucent torso. */
  emissive: "#0b3d24",
  emissiveIntensity: 0.45,
  /** Outline colour on the radiograph. */
  image: "#35d07f",
  /** Outline width on the radiograph, image cm. */
  imageStrokeCm: 0.22,
} as const;
