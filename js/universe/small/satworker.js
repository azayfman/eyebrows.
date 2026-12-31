// Works out where 30,000 satellites are, away from the picture. It is asked for one moment after the other; the picture moves
// smoothly in between.
import { axes, follow, orbitOf } from './satellites.js';

let recs = [];
onmessage = ({ data }) => {
  if (data.rows) {
    recs = data.rows.map(r => {
      try {
        const rec = orbitOf(r);
        return rec.error ? null : rec;
      } catch {
        return null;
      }
    });
    return;
  }
  const date = new Date(data.t),
    m = axes(data.t),
    out = data.out || new Float32Array(recs.length * 6);
  for (let i = 0; i < recs.length; i++)
    if (recs[i]) follow(recs[i], date, m, out, 6 * i);
    else out.fill(0, 6 * i, 6 * i + 6);
  postMessage({ t: data.t, out }, [out.buffer]);
};
