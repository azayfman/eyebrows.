// Where aircraft lost their satellite navigation (GPSJam) and where civilians were harmed in Ukraine (Bellingcat).
// For the jobs "jamming" and "harm". Neither site lets another page read its files, so a copy is made here.
import { createRequire } from 'node:module';
import { get, placed, plain, r } from './helpers.mjs';

const h3 = createRequire(import.meta.url)('./vendor/h3.cjs'); // the numbering of hexagons that GPSJam uses

/* ---------- GPS interference ---------- */
const GPS = 'https://gpsjam.org/data/';
/** Share of aircraft with poor navigation, in percent, by GPSJam's own formula: one is taken off, because one alone proves nothing. */
export const badShare = (good, bad) => (100 * (bad - 1)) / (good + bad);
/** [[aircraft with good, with bad navigation, outline], ...] of the hexagons that GPSJam paints yellow or red (2 percent and more). */
export function jamRows(csv) {
  const rows = [];
  let all = 0;
  for (const line of csv.split('\n').slice(1)) {
    const [hex, good, bad] = line.trim().split(',');
    if (!/^[\da-f]{15}$/.test(hex) || !(+good + +bad > 0)) continue;
    all++;
    if (badShare(+good, +bad) < 2) continue;
    const ring = h3.cellToBoundary(hex, true).map(([lo, la]) => [r(lo, 2), r(la, 2)]);
    // across the date line the outline goes on past 180 degrees, or it would run around the whole world
    if (Math.max(...ring.map(p => p[0])) - Math.min(...ring.map(p => p[0])) > 180)
      for (const p of ring) if (p[0] < 0) p[0] = r(p[0] + 360, 2);
    rows.push([+good, +bad, ring]);
  }
  return { all, rows };
}
/** { date, all: how many hexagons had aircraft in them, rows }. There is one file for each day, made soon after midnight UTC. */
export async function jamming({ prev, extra }) {
  const list = await get(GPS + 'manifest.csv', { as: 'text' }),
    date = list
      .match(/^\d{4}-\d\d-\d\d(?=,)/gm)
      ?.sort()
      .at(-1);
  if (!date) throw new Error('gpsjam.org sent something other than its list of days');
  extra.asOf = date;
  if (prev?.data?.date === date) return prev.data;
  const { all, rows } = jamRows(await get(`${GPS}${date}-h3_4.csv`, { as: 'text' }));
  if (all < 5000) throw new Error(`gpsjam.org sent only ${all} hexagons for ${date}`);
  return { date, all, rows };
}

/* ---------- harm to civilians in Ukraine ---------- */
/** [[id, day, lat, lon, place, what happened, what was hit, weapon, sources, whether they show graphic pictures], ...], newest first */
export async function harm({ extra }) {
  const l = await get('https://bellingcat-embeds.ams3.cdn.digitaloceanspaces.com/production/ukr/timemap/api.json');
  if (!Array.isArray(l)) throw new Error('Bellingcat sent something other than its list');
  const known = t => (Array.isArray(t) ? t : []).filter(x => x && !/^(unknown|undefined)$/i.test(x)).join(', '),
    rows = l
      .filter(x => placed(x.latitude, x.longitude) && /^\d{4}-\d\d-\d\d$/.test(x.date))
      .map(x => [
        x.id,
        x.date,
        r(x.latitude, 4),
        r(x.longitude, 4),
        plain(x.location),
        plain(x.description),
        known(x.impact),
        known(x.weapon_system),
        (x.sources || []).filter(u => /^https:\/\//.test(u)).slice(0, 6),
        x.graphic ? 1 : 0,
      ])
      .sort((a, b) => (a[1] < b[1] ? 1 : -1));
  extra.asOf = rows[0]?.[1];
  return rows;
}
