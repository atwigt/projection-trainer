import { useStore } from "../state/store";
import { useImage } from "../state/useImage";

/**
 * The position caption in the top bar: what the geometry says the projection
 * is, which is not necessarily the preset that was clicked.
 *
 * It lives in its own file rather than inside App.tsx so a test can render it
 * without pulling in Scene3D and the whole WebGL stack, and so the component
 * scan in tests/readoutSites.test.ts reaches it — it is one of the places the
 * app states a figure, and it was outside the scanned set while it sat in
 * App.tsx.
 */
export function PositionBadge() {
  const img = useImage();
  // During a quiz round the caption would name the rotation being asked about.
  const quizOpen = useStore((s) => s.quiz !== null && s.quiz.phase !== "result");
  if (quizOpen)
    return (
      <div className="position-badge" aria-live="polite">
        <strong>Quiz</strong>
        <span> · judge the image</span>
      </div>
    );
  return (
    <div className="position-badge" aria-live="polite">
      <strong>{img.position.name}</strong>
      {img.position.details.length > 0 && <span> · {img.position.details.join(" · ")}</span>}
      <span className="beam"> · {img.setup.beam === "divergent" ? "divergent" : "parallel"} beam</span>
    </div>
  );
}
