import { useMemo, useState } from "react";
import { body, useStore } from "../../state/store";
import { Card } from "./Controls";

/**
 * The anatomy pickers. This file currently holds the landmark list; the bone
 * highlighter joins it in the next commit.
 *
 * The list is derived from the selected part rather than from a table anyone
 * maintains, so a sixth body part gets the feature the moment it is
 * registered. No new per-part field was needed, and
 * `src/data/bodyParts/chest.ts` is untouched.
 *
 * A FILTER RATHER THAN A PLAIN LIST: the chest and the hand both carry 20
 * landmarks, which is more than fits a panel without scrolling, and filtering
 * is what a reader wants from a list that long - "MCP" gives the five
 * metacarpophalangeal joints, "apex" gives the two lung apices.
 */

/** Above this many entries a list earns a filter box. */
const FILTER_FROM = 12;

function Filter({
  value,
  onChange,
  count,
  total,
}: {
  value: string;
  onChange: (v: string) => void;
  count: number;
  total: number;
}) {
  return (
    <div className="anatomy-filter">
      <input
        type="search"
        value={value}
        placeholder="Filter by name…"
        aria-label="Filter list by name"
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="muted">
        {count} of {total}
      </span>
    </div>
  );
}

export function LandmarkControls() {
  const bodyId = useStore((s) => s.bodyId);
  const hidden = useStore((s) => s.hiddenLandmarks);
  const toggleLandmarkVisible = useStore((s) => s.toggleLandmarkVisible);
  const setLandmarksVisible = useStore((s) => s.setLandmarksVisible);
  const showLabels = useStore((s) => s.showLabels);
  const [query, setQuery] = useState("");
  const b = body(bodyId);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return b.landmarks;
    return b.landmarks.filter(
      (l) =>
        l.label.toLowerCase().includes(q) ||
        l.short.toLowerCase().includes(q) ||
        l.id.toLowerCase().includes(q),
    );
  }, [b, query]);

  if (b.landmarks.length === 0) return null;

  const hiddenSet = new Set(hidden);
  const ids = shown.map((l) => l.id);

  return (
    <Card title="Landmarks">
      <p className="muted small">
        {/* Said here because the two controls are easy to confuse: the global
            toggle in Display turns the TEXT off and leaves every dot; this
            list removes a landmark from both views entirely. */}
        Switch individual landmarks off. The <em>Landmark labels</em> toggle in Display still
        controls the text on all of them{showLabels ? "" : " (currently off)"}.
      </p>
      {b.landmarks.length >= FILTER_FROM && (
        <Filter value={query} onChange={setQuery} count={shown.length} total={b.landmarks.length} />
      )}
      <div className="button-row">
        <button
          className="btn"
          onClick={() => setLandmarksVisible(ids, true)}
          disabled={ids.every((id) => !hiddenSet.has(id))}
        >
          Show {query.trim() ? "these" : "all"}
        </button>
        <button
          className="btn"
          onClick={() => setLandmarksVisible(ids, false)}
          disabled={ids.every((id) => hiddenSet.has(id))}
        >
          Hide {query.trim() ? "these" : "all"}
        </button>
      </div>
      <div className="check-list" role="group" aria-label="Landmarks to show">
        {shown.map((l) => (
          <label key={l.id} className="check-row">
            <input
              type="checkbox"
              checked={!hiddenSet.has(l.id)}
              onChange={() => toggleLandmarkVisible(l.id)}
            />
            <span className="dot" style={{ background: l.color }} />
            <span>
              {l.label}
              {/* The part's own `hidden` flag, surfaced so that unchecking one
                  of these and seeing almost nothing change is not a puzzle.
                  It is a different thing from this list: the part is saying
                  the landmark exists for a measurement and is drawn small and
                  unlabeled, not that the reader asked for it to go. */}
              {l.hidden && <span className="muted"> · measurement only</span>}
            </span>
          </label>
        ))}
        {shown.length === 0 && <p className="muted small">No landmark matches “{query}”.</p>}
      </div>
    </Card>
  );
}
