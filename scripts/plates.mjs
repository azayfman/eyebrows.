// Licence plate readers from OpenStreetMap: volunteers write the same thing in many ways, this file evens it out.
import { placed, r } from './helpers.mjs';

const WINDS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
/** "NW", "-90", "450", "10;190" or "80-100" to whole degrees, 0 to 359. A range gives its middle. */
export function directions(text) {
  const out = [];
  for (const part of String(text ?? '')
    .toUpperCase()
    .split(/[;,/]/)) {
    const s = part.trim().replace(/\s*(°|DEG(REES)?)$/, ''),
      wind = WINDS.indexOf(s.replace(/^(NORTH|SOUTH)?(EAST|WEST)?$/, m => m.replace(/(NORTH|SOUTH|EAST|WEST)/g, w => w[0]))),
      range = s.match(/^(\d{1,3}(?:\.\d+)?)\s*-\s*(\d{1,3}(?:\.\d+)?)$/);
    let d = NaN;
    if (s && wind >= 0) d = wind * 22.5;
    else if (range) d = +range[1] + ((+range[2] - +range[1] + 360) % 360) / 2;
    else if (/^[+-]?\d+(\.\d+)?$/.test(s)) d = +s;
    if (Number.isFinite(d)) out.push(((Math.round(d) % 360) + 360) % 360);
  }
  return [...new Set(out)];
}
const NOBODY = /^(unknown|unk\.?|none|n\/?a|not (recorded|specified|known)|unspecified|other|yes|no|\?+|-+)$/i,
  LEGAL = /[\s,]+(incorporated|inc|llc|l\.l\.c|ltd|limited|corp|corporation|gmbh|plc)\.?$/i;
/**
 * One spelling for names that differ only in capitals, dots or "Inc.": the commonest one. Real other names of the same firm
 * ("Vigilant" is now part of Motorola) are left to the page, which knows them.
 */
export function speller(list) {
  const key = s =>
      s
        .replace(LEGAL, '')
        .normalize('NFD')
        .replace(/[^\p{L}\p{N}]+/gu, '')
        .toLowerCase(),
    clean = s => (NOBODY.test((s || '').trim()) ? '' : (s || '').replace(/\s+/g, ' ').trim()),
    groups = new Map();
  for (const x of list) {
    const s = clean(x),
      k = key(s);
    if (!k) continue;
    const g = groups.get(k) || groups.set(k, new Map()).get(k);
    g.set(s, (g.get(s) || 0) + 1);
  }
  const best = new Map([...groups].map(([k, g]) => [k, [...g].sort((a, b) => b[1] - a[1])[0][0].replace(LEGAL, '')]));
  return x => best.get(key(clean(x))) || clean(x);
}
const short = s =>
  s &&
  String(s)
    .replace(/[_\s]+/g, ' ')
    .trim()
    .slice(0, 120);
/** What OpenStreetMap knows beyond maker, operator and direction. Only what is there, as plain texts. */
export function details(t) {
  const d = {
    model: t.model,
    ref: t.ref,
    type: t['operator:type'],
    mount: t['camera:mount'],
    // nearly all say "traffic", which every plate reader watches
    zone: t['surveillance:zone'] === 'traffic' ? '' : t['surveillance:zone'],
    start: t.start_date,
    end: t.end_date,
    checked: t.check_date,
  };
  return Object.fromEntries(
    Object.entries(d)
      .map(([k, v]) => [k, short(v)])
      .filter(x => x[1]),
  );
}
/** [lat, lon, first direction or -1, maker, operator, all directions if several, details] with as few fields as needed. */
export function plateRow(x, maker, operator, more = {}) {
  const t = x.tags || {},
    la = r(x.lat, 5),
    lo = r(x.lon, 5);
  if (!placed(la, lo)) return null;
  const dirs = directions(t.direction ?? t['camera:direction']),
    row = [la, lo, dirs[0] ?? -1, maker(t.manufacturer || t.brand), operator(t.operator)],
    has = Object.keys(more).length;
  if (dirs.length > 1 || has) row.push(dirs.length > 1 ? dirs : null);
  if (has) row.push(more);
  return row;
}
/** OpenStreetMap marks what is planned or gone by putting a word before the tag: "removed:man_made=surveillance". */
export const PLANNED = ['proposed', 'planned', 'construction'],
  GONE = ['removed', 'disused', 'demolished', 'abandoned', 'was', 'destroyed', 'razed'];
export function lifeRow(x, maker, operator) {
  const t = {};
  let state = '';
  for (const [k, v] of Object.entries(x.tags || {})) {
    const m = k.match(/^([a-z]+):(.+)$/),
      life = m && [...PLANNED, ...GONE].includes(m[1]);
    if (life && m[2] === 'man_made') state = m[1];
    if (!(k in t) || !life) t[life ? m[2] : k] = v;
  }
  const plate = /ALPR/i.test(t['surveillance:type']) || /\bflock\b/i.test(`${t.manufacturer} ${t.brand}`);
  if (!state || !plate) return null;
  const row = plateRow({ ...x, tags: t }, maker, operator, {
    ...details(t),
    tag: state,
    ...(x.timestamp && { noted: x.timestamp.slice(0, 10) }),
    id: String(x.id),
  });
  return row && { state, row };
}
/** Counts in 0.1 degree squares: [lat, lon, readers, of them made by Flock]. The point is the middle of the square. */
export function plateGrid({ rows, brand }) {
  const flock = new Set(brand.flatMap((b, i) => (/\bflock\b/i.test(b) ? [i] : []))),
    squares = new Map();
  for (const x of rows) {
    const k = Math.floor(x[0] * 10) + ',' + Math.floor(x[1] * 10),
      q = squares.get(k) || squares.set(k, [0, 0]).get(k);
    q[0]++;
    if (flock.has(x[3])) q[1]++;
  }
  return {
    total: rows.length,
    rows: [...squares].map(([k, q]) => {
      const [a, o] = k.split(',').map(Number);
      return [r((a + 0.5) / 10, 2), r((o + 0.5) / 10, 2), ...q];
    }),
  };
}
