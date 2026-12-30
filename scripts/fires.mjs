// Fires seen by the VIIRS cameras on three weather satellites. Each sees the whole Earth twice a day at 375 m.
import { DAY, csvObjects, placed, r } from './helpers.mjs';

export const SATELLITES = {
  'Suomi NPP': 'suomi-npp-viirs-c2/csv/SUOMI_VIIRS_C2_Global_24h.csv',
  'NOAA-20': 'noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv',
  'NOAA-21': 'noaa-21-viirs-c2/csv/J2_VIIRS_C2_Global_24h.csv',
};
// NASA gives a word for VIIRS, no percentage. The number is a stand-in that keeps the same order.
const SURE = { nominal: ['medium', 60], high: ['high', 95] };
const SIDE = 0.05; // degrees, about 5 km

/** Reads one satellite's file: hot spots of the last 24 hours, without the uncertain ones (mostly sun glint and warm ground). */
export function hotSpots(text, satellite, now = Date.now()) {
  return csvObjects(text)
    .map(x => ({
      la: r(x.latitude),
      lo: r(x.longitude),
      mw: r(x.frp, 1),
      sure: SURE[x.confidence],
      at: `${x.acq_date}T${(x.acq_time || '').padStart(4, '0').replace(/(..)(..)/, '$1:$2')}Z`,
      satellite,
    }))
    .filter(x => x.sure && placed(x.la, x.lo) && now - Date.parse(x.at) <= DAY && Date.parse(x.at) <= now);
}
/**
 * One row for all spots within the same 5 km square, because a large fire fills hundreds of them:
 * [lat, lon, MW, certainty number, last seen, satellite, certainty word, spots].
 * The satellites see the same fire one after the other, so its power is that of the strongest pass, not the sum of all.
 */
export function mergeSpots(spots) {
  const squares = new Map();
  for (const s of spots) {
    const k = Math.floor(s.la / SIDE) + ',' + Math.floor(s.lo / SIDE),
      q = squares.get(k) || squares.set(k, { top: s, last: s, sure: s.sure, n: 0, pass: new Map() }).get(k);
    q.n++;
    if (s.mw > q.top.mw) q.top = s;
    if (s.at > q.last.at) q.last = s;
    if (s.sure[1] > q.sure[1]) q.sure = s.sure;
    const p = s.satellite + s.at.slice(0, 13); // the same hour: the same pass
    q.pass.set(p, (q.pass.get(p) || 0) + (s.mw || 0));
  }
  return [...squares.values()]
    .map(q => [
      q.top.la,
      q.top.lo,
      Math.round(Math.max(...q.pass.values())),
      q.sure[1],
      q.last.at,
      q.last.satellite,
      q.sure[0],
      q.n,
    ])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
