import { useMemo, useState } from "react";
import type { Primitive } from "../../data/types";
import { body, useStore } from "../../state/store";
import { Card } from "./Controls";

/**
 * The two anatomy pickers: which bones are highlighted, and which landmarks
 * are drawn.
 *
 * Both lists are derived from the selected part rather than from a table
 * anyone maintains, so a sixth body part gets both features the moment it is
 * registered. The bone list is every primitive whose `layer` is "bone", which
 * is the part's own statement about what a structure IS - no new per-part
 * field was needed for either feature, and `src/data/bodyParts/chest.ts` is
 * untouched.
 *
 * A FILTER RATHER THAN A HAND-WRITTEN GROUPING, and the measurement that
 * decided it: the chest has SIXTY-SIX bone primitives, not the handful the
 * other parts have - T1 to T12 as a body, an arch and a spinous process each
 * (36), twelve rib pairs (24), two sternal pieces, two clavicles and two
 * scapulae. The hand has 22, the shoulder 7, the pelvis 7 and the elbow 5. A
 * flat list of 66 checkboxes is unusable on an iPad, and a nested grouping
 * would have meant inventing per-part group data for presentation only -
 * which is also the one thing that would have forced an edit to chest.ts.
 * Filtering is what a reader wants from a list that long: "rib" gives the 24
 * ribs, "T7" gives that vertebra's three pieces. The list's ORDER is the part
 * file's own, which already clusters the vertebrae, then the ribs, then the
 * sternum, so scrolling works as well.
 */

/** Above this many entries a list earns a filter box. */
const FILTER_FROM = 12;

const isBone = (p: Primitive) => p.layer === "bone";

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

export function BoneControls() {
  const bodyId = useStore((s) => s.bodyId);
  const highlighted = useStore((s) => s.highlightedBones);
  const toggleBone = useStore((s) => s.toggleBone);
  const setHighlightedBones = useStore((s) => s.setHighlightedBones);
  const [query, setQuery] = useState("");
  const b = body(bodyId);

  const bones = useMemo(() => b.primitives.filter(isBone), [b]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bones;
    return bones.filter((p) => p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q));
  }, [bones, query]);

  if (bones.length === 0) return null;

  const selected = new Set(highlighted);
  // "Select all" acts on what is ON SCREEN, not on the whole part: with a
  // filter applied, the visible list is the user's current intent. It ADDS to
  // the selection rather than replacing it, so filtering twice and selecting
  // twice builds up a set rather than discarding the first half.
  const addShown = () => setHighlightedBones([...highlighted, ...shown.map((p) => p.id)]);

  return (
    <Card title="Highlight bones">
      <p className="muted small">
        Picked-out bones are drawn in colour in the 3D view and outlined on the radiograph.
      </p>
      {bones.length >= FILTER_FROM && (
        <Filter value={query} onChange={setQuery} count={shown.length} total={bones.length} />
      )}
      <div className="button-row">
        <button className="btn" onClick={addShown} disabled={shown.length === 0}>
          {query.trim() ? `Add these ${shown.length}` : "Select all"}
        </button>
        <button className="btn" onClick={() => setHighlightedBones([])} disabled={selected.size === 0}>
          Clear {selected.size > 0 ? `(${selected.size})` : ""}
        </button>
      </div>
      <div className="check-list" role="group" aria-label="Bones to highlight">
        {shown.map((p) => (
          <label key={p.id} className="check-row">
            <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggleBone(p.id)} />
            <span>{p.name}</span>
          </label>
        ))}
        {shown.length === 0 && <p className="muted small">No bone matches “{query}”.</p>}
      </div>
    </Card>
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
