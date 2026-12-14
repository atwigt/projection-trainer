# Projection Trainer

**Live: https://atwigt.github.io/projection-trainer/**

A single-page teaching app for radiologic technology students. It shows a
simplified 3D thorax, the X-ray tube, the central ray and the image receptor
on the left. On the right is the live 2D radiograph produced by projecting
that model.

Nothing on the image is scripted. Every landmark is projected from the focal
spot onto the IR plane (point source, divergent beam), or along the central
ray in parallel-beam mode. The scenario answers come from measuring those
projections.

## Run it

Requires Node 18+.

```bash
npm install
npm run dev        # open the printed URL (http://localhost:5173)
npm test           # projection-math and scenario tests
npm run build      # static site in dist/ (can be opened from any web server)
```

## Hosting

**GitHub Pages is the live host.** `.github/workflows/pages.yml` runs on every
push to `main`: it installs the locked dependencies, runs the tests, builds, and
only then publishes `dist/`. A commit that fails the tests or the type check
does not replace the live site.

`vite.config.ts` sets `base: "./"`, so the built site works from any subpath and
needs no Pages-specific rewrite.

### Railway (alternative, not currently used)

`railway.json` and `npm start` (a dependency-free static server, `server.mjs`)
are kept for Railway. In Railway: New Project → Deploy from GitHub repo → pick
this repository → Networking → Generate Domain. No root directory is needed; the
app is at the repository root. Railway builds with `npm run build`, starts with
`npm start` and listens on its `$PORT`.

## How the geometry works

| Frame | Axes |
|---|---|
| Body (data files) | +x patient's left, +y superior, +z anterior; cm; origin = centring point (≈ T7 for chest) |
| Room | IR is the plane Z = 0, tube on +Z, +Y up |

- **Pose:** rotation matrix = yaw (about the long axis) · lordotic lean · lateral tilt.
  - Yaw 0 = AP, +45 = LPO, +90 = left lateral, 180 = PA, −135 = RAO.
  - "+" on the rotation slider turns the patient's right side anteriorly.
- **Placement:** the body is positioned so its nearest surface is "Patient–IR gap" from the IR. The CR always passes through the centring point.
- **Central ray:** SID is measured along the CR. CR angulation tilts the tube while the IR stays flat and slides to stay centred.
- **Display:** AP, PA and obliques are shown in anatomical position (patient's right on the viewer's left). That means PA-type images are mirrored relative to the tube's view. Laterals are shown as seen from the tube side.

Code lives in `src/geometry/`. It does not depend on Three.js, so it can be
unit-tested on its own:

- `projection.ts`: pose, tube/IR setup, ray–plane projection, magnification
- `image.ts`: `computeImage()`, the one function both views use
- `positionName.ts`: names the position from the angles ("≈ 15° LPO")
- `articulate.ts`: joints. Bends and turns pieces of a part rigidly about hinges

## Joints

A part can declare `joints`, each with a range and one or more hinges (a
pivot, an axis and the pieces it moves). A positive angle turns by the
right-hand rule about the axis, and each joint names what positive and
negative mean ("flexion", "internal rotation"). Hinges are applied distal
first, so a finger's IP joint rides on its MCP, which rides on the wrist.
`anchor` names the piece that stays still; everything else moves relative to
it. A preset can set joint angles, and the Joints card shows one slider per
joint.

| Part | Joints | Anchor |
|---|---|---|
| Foot | ankle, subtalar, toes (MTP) | 3rd metatarsal |
| Hand | wrist flexion, wrist deviation, finger MCPs, finger IPs, thumb | carpus |
| Elbow | flexion, pronation | humerus |
| Shoulder | humeral rotation | scapula |
| Pelvis | hips (both legs, internal rotation positive) | sacrum |

The standard views and what they should show were checked against
Martensen, *Radiographic Image Analysis* 6e (ch. 4 to 7), and the tests named
`*Joints.test.ts` and `foot.test.ts` pin those criteria.

## Positioning quiz

Learn mode on the foot has a quiz: "Is this AP foot positioned correctly? If
not, which way is it rotated?" Each round shows one AP foot, either a true AP
or rotated 10 to 20 degrees medially or 15 to 25 degrees laterally, and the 3D view and the
position caption stay hidden until the student answers. The result names the
rotation, puts this image's medial-intermediate cuneiform joint, talus over
calcaneus and metatarsal base readings beside the true AP's, and can glide the
foot to the true AP and back.

The grade comes from measuring the image (`judge` in
`src/data/quizzes/apFoot.ts`), and `tests/footQuiz.test.ts` checks that every
rotation a round can draw is judged as the rotation it is. Smaller rotations
are left out because this model's cuneiform joint stays open from about 3
degrees medial to 11 degrees lateral, so the image would not show them.

To add a quiz for another view, write a `PositioningQuiz`
(`src/data/quizzes/types.ts`) and list it under `quizzes` in the part's
registry entry.

## Adding a body part

1. Create `src/data/bodyParts/<part>.ts` exporting a `BodyPart`. It contains:
   - primitives: `hull`, `ellipsoid` or `tube`
   - landmarks
   - measurements
   - presets
   - IR size
   - optionally joints, an anchor and `words` (the part's own names for its views and rotations)
2. Optionally add `src/data/scenarios/<part>.ts`. Each scenario's `evaluate()` receives the before/after images and returns the correct choice, the facts and the explanation.
3. Register it in `src/data/bodyParts/index.ts`.

The model's proportions are approximate teaching values built from simple
geometric shapes. They are not measured anatomy.
