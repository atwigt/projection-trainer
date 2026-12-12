import { offsetShort, symmetryVerdict } from "../../geometry/measurementText";
import { eighthsText, radialHeadOverUlna } from "../../geometry/radialHeadOverlap";
import { expandLengths, formatLength } from "../../geometry/units";
import { body, useStore } from "../../state/store";
import { useImage } from "../../state/useImage";
import { Card } from "./Controls";

const SYMMETRY_TOL = 0.3; // cm

const SC_PAIR = {
  right: "rSC-mid",
  left: "lSC-mid",
  noun: "SC joints",
  from: "the spinous processes",
};

export function Measurements() {
  const bodyId = useStore((s) => s.bodyId);
  const units = useStore((s) => s.units);
  const hiddenLandmarks = useStore((s) => s.hiddenLandmarks);
  const img = useImage();
  const b = body(bodyId);
  // Every length below arrives as a token from the geometry layer and is
  // written out here, where the reader's choice of units is known.
  const len = (t: string) => expandLengths(t, units);

  // The SC-joint verdict is a chest criterion and says so about the chest's
  // own measurements. A part that does not define that pair gets no verdict -
  // without this check a hand was told that "SC-joint symmetry is judged on
  // AP/PA images, not laterals", which is true and has nothing to do with it.
  const hasScPair = !!img.measurements[SC_PAIR.right] && !!img.measurements[SC_PAIR.left];
  const verdict = !hasScPair
    ? null
    : img.position.isLateral
      ? "SC-joint symmetry is judged on AP/PA (and oblique) images, not laterals."
      : symmetryVerdict(img.measurements, SC_PAIR, SYMMETRY_TOL);

  // The elbow's rotation criterion. It is a reading of two drawn bones rather
  // than a point-to-line distance, so it has its own row and not an entry in
  // `b.measurements`. Laterals get a line saying where it applies instead.
  const radial = b.id === "elbow" ? radialHeadOverUlna(img) : null;

  return (
    <Card title="Measurements">
      {b.id === "elbow" && (
        <>
          <table className="measure">
            <tbody>
              <tr>
                <td>
                  <span className="dot" style={{ background: b.landmarks.find((x) => x.id === "radialHead")?.color }} />
                  Radial head over the ulna
                </td>
                <td className="num">
                  {radial === null ? "–" : `${Math.round(radial.fraction * 100)}% (${eighthsText(radial.fraction)})`}
                </td>
              </tr>
            </tbody>
          </table>
          <p className="verdict">
            {radial === null
              ? "Radial head overlap is judged on the AP and the obliques, not on laterals."
              : "Book: AP about 1/8, 45° medial oblique about 3/4, 45° lateral oblique none."}
          </p>
        </>
      )}
      {b.measurements.length > 0 && (
      <table className="measure">
        <tbody>
          {b.measurements.map((m) => {
            const color = b.landmarks.find((x) => x.id === m.point)?.color;
            const v = img.measurements[m.id];
            return (
              <tr key={m.id}>
                <td>
                  <span className="dot" style={{ background: color }} />
                  {m.label}
                </td>
                <td className={v?.crossed ? "num crossed" : "num"}>
                  {v === undefined ? "–" : len(offsetShort(v))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      )}
      {verdict && <p className="verdict">{len(verdict)}</p>}
      <details className="legend">
        <summary>Landmarks: OID & magnification</summary>
        <table className="measure">
          <thead>
            <tr>
              <th>Landmark</th>
              <th className="num">OID</th>
              <th className="num">Mag.</th>
            </tr>
          </thead>
          <tbody>
            {b.landmarks
              // Two independent reasons a landmark is not listed here, and the
              // table already honoured the first: `lm.hidden` is the part
              // saying this one exists for a measurement, and `hiddenLandmarks`
              // is the reader switching it off. Filtering on only one of them
              // would make "off" mean different things in this panel and on
              // the image. Dropping a ROW cannot move a measurement - the
              // measured values are the table above, and they come from
              // computeImage, which is never told about either flag.
              .filter((lm) => !lm.hidden && !hiddenLandmarks.includes(lm.id))
              .map((lm) => {
                const p = img.landmarks[lm.id];
                return (
                  <tr key={lm.id}>
                    <td>
                      <span className="dot" style={{ background: lm.color }} />
                      {lm.label}
                    </td>
                    <td className="num">{formatLength(p.oidCm, "cm", units)}</td>
                    <td className="num">{p.magnification.toFixed(3)}×</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </details>
    </Card>
  );
}
