// Looks for reported crimes and live calls around a place. The search on screen is kept here, so that the board, the dots on the map
// and the list always show the same thing. A new search stops the one before.
import { get as fetched } from '../core/net.js';
import { km, countries, countryAt } from '../core/geo.js';
import { groupOf } from './groups.js';
import { SOURCES } from './sources.js';
import { there } from './time.js';

const DAY = 864e5,
  MOST = 5000, // reports from one publisher, so that a phone can still draw them
  WAIT = 30e3; // ms a request may take
export const RADII = [0.5, 1, 2, 5],
  SPANS = [
    [1, '24 hours'],
    [7, '7 days'],
    [30, '30 days'],
    [90, '90 days'],
  ];

/* ---- texts as they come, made readable and no more exact than a street block ---- */
const calm = (t, name) => {
  const s = String(t ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  if (/\p{Ll}/u.test(s)) return s; // it has small letters already
  return name
    ? s
        .toLowerCase()
        .replace(/(^|[\s/&(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
        .replace(/\b(Ne|Nw|Se|Sw)\b/g, x => x.toUpperCase())
    : s.charAt(0) + s.slice(1).toLowerCase();
};
/** "045XX N KENNETH AVE" and "4512 N Kenneth Ave" both become "4500 block of N Kenneth Ave". exact: it had a house number in it. */
export function block(text) {
  const t = String(text ?? '')
      .replace(/\s+/g, ' ')
      .trim(),
    m = /^0*(\d*)(\d\d|XX)(?:-\d+)?[A-Z]?(?:\s+block)?(?:\s+of)?\s+(?=\S*[\p{L}\d])/iu.exec(t),
    small = /^\d(?:-\d+)?\s+(?=\p{L})/u.exec(t);
  // "7th Ave / Cherry St" and "12 / Main" are crossings and stay as they are
  if (small) return { where: '1 block of ' + calm(t.slice(small[0].length), true), exact: true };
  if (!m || /^\d+(st|nd|rd|th)\b/i.test(t)) return { where: calm(t, true), exact: false };
  const had = /\d\d/.test(m[2]) && m[2] !== '00' && !/block/i.test(m[0]);
  return { where: `${m[1] ? m[1] + '00' : '1'} block of ${calm(t.slice(m[0].length), true)}`, exact: had };
}

/* ---- which publishers look after a place ---- */
/** Whether some of the circle lies in the area of a source. Call countries() first. */
export function covers(s, at, r = 0) {
  if (s.box) {
    const la = r / 111,
      lo = la / Math.max(0.2, Math.cos((at.lat * Math.PI) / 180));
    if (at.lat < s.box[0] - la || at.lat > s.box[2] + la || at.lon < s.box[1] - lo || at.lon > s.box[3] + lo) return false;
  } else if (km(at.lat, at.lon, s.lat, s.lon) > s.reach + r) return false;
  // the outlines of countries are coarse, so a spot that seems to be in the sea may still be on the coast
  const c = s.cc && countryAt(at.lat, at.lon);
  return !c || c.a2 === s.cc;
}
/** The sources nearest to a place, one for each area: [{ s, k }]. */
export const nearest = (at, n = 3) =>
  [...new Map(SOURCES.map(s => [s.area, s])).values()]
    .map(s => ({ s, k: km(at.lat, at.lon, s.lat, s.lon) }))
    .sort((a, b) => a.k - b.k)
    .slice(0, n);

/* ---- the search ---- */
/** at: { name, lat, lon }. parts: one for each source that covers it. only: the group to show, 'live', or '' for everything. */
export const now = { at: null, km: 1, days: 30, only: '', parts: [] };
let stop = new AbortController(),
  tell = () => {};
/** Says who is told about every change: f(part) with the source that has something new. Only the newest listener is. */
export const listen = f => (tell = f);
const live = p => p.s.kind === 'live';

/** Looks anew. next: any of at, km and days. */
export async function search(next) {
  Object.assign(now, next);
  stop.abort();
  const me = (stop = new AbortController());
  now.parts = [];
  now.busy = true;
  tell();
  await countries().catch(() => {}); // without the outlines the boxes have to do
  if (me.signal.aborted) return;
  now.parts = SOURCES.filter(s => covers(s, now.at, now.km)).map(s => ({ s, rows: [], busy: true }));
  now.busy = false;
  tell();
  await Promise.all(now.parts.map(p => load(p, me.signal)));
}
/** Stops what is still on its way, for when the reader leaves. */
export const halt = () => stop.abort();
/* The signal of the search on screen; a new one after halt(). */
const going = () => (stop.signal.aborted ? (stop = new AbortController()) : stop).signal;
/** Asks one source again after it failed. */
export const again = p => load(p, going());
/** After coming back: asks those again that were stopped. */
export function resume() {
  if (!now.at || (!now.busy && !now.parts.some(p => p.busy))) return;
  if (now.busy) return search({});
  for (const p of now.parts) if (p.busy) load(p, going());
}
/** Asks the live sources for what has happened since. What was there stays when one of them does not answer. */
export function refresh() {
  return Promise.all(now.parts.filter(p => live(p) && !p.busy).map(p => load(p, going())));
}

async function load(p, signal, tries = 0) {
  const { s } = p,
    { lat, lon } = now.at,
    get = url => fetched(url, { signal, src: `${s.owner} (${s.name})`, timeout: WAIT, ttl: live(p) ? 0 : 6e5 }),
    ask = days => s.ask({ lat, lon, km: now.km, days, limit: MOST, get });
  p.busy = true;
  if (p.err || !p.at) tell(p);
  try {
    const got = live(p) ? await ask(1) : await reported(s, ask);
    if (signal.aborted) return;
    Object.assign(p, tidy(s, got.rows || got), {
      moved: got.moved,
      cut: (got.rows || got).length >= MOST,
      err: null,
      at: Date.now(),
    });
  } catch (e) {
    if (signal.aborted) return;
    // the same question was asked by the search before, and stopped together with it
    if (e.name === 'AbortError' && !tries) return load(p, signal, 1);
    if (/^(Type|Reference|Range|Syntax)Error$/.test(e.name)) console.warn(s.id, e);
    p.err = /^(Type|Reference|Range|Syntax)Error$/.test(e.name)
      ? 'The answer came in a form this page does not understand'
      : e.message;
  }
  p.busy = false;
  tell(p);
}
/**
 * Reports of the time asked for. Every publisher is some days or months late. When nothing of that time is out yet, or nothing happened,
 * it gives the newest there is instead, over just as long a time, and says so: moved is 'late' or 'quiet'.
 */
async function reported(s, ask) {
  const { days } = now;
  if (s.coarse === 'month') return { rows: await ask(days), moved: 'late' };
  let all = await ask(days + (s.lag || 0));
  const from = Date.now() - days * DAY,
    // a report with only a date may have happened at any hour of it
    rows = all.filter(r => r.when + (r.only === 'day' ? DAY : 0) >= from);
  if (rows.length) return { rows };
  const late = days <= (s.lag || 0);
  if (!all.length) all = await ask(400);
  const newest = Math.max(...all.map(r => r.when));
  return { rows: all.filter(r => r.when > newest - days * DAY), moved: all.length ? (late ? 'late' : 'quiet') : undefined };
}
/* The same form for all: readable words, a group, the distance, and no exact addresses. */
function tidy(s, got) {
  const seen = new Set(),
    rows = [];
  let lost = 0;
  for (const r of got) {
    const id = s.id + ':' + (r.id ?? `${r.when},${r.lat},${r.lon},${r.what}`);
    if (seen.has(id)) continue;
    seen.add(id);
    // some publishers write 0, 0 for "not known"
    if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon) || (!r.lat && !r.lon) || !Number.isFinite(r.when)) {
      lost++;
      continue;
    }
    const { where, exact } = block(r.where),
      // a house number says which home it was, so the dot moves to within some hundred metres as well
      [lat, lon] = exact ? [+r.lat.toFixed(3), +r.lon.toFixed(3)] : [r.lat, r.lon],
      k = km(now.at.lat, now.at.lon, lat, lon);
    if (k > now.km + 0.1) continue;
    const what = calm(r.what) || 'No description',
      detail = calm(r.detail);
    rows.push({
      id,
      mix: [...id].reverse().join(''),
      s,
      what,
      detail: detail === what ? '' : detail,
      group: groupOf(what, detail),
      when: r.when,
      // midnight sharp is what many systems write when nobody noted the time
      only: r.only || s.coarse || (s.kind === 'crime' && there(r.when, s.tz).endsWith('T00:00:00') ? 'day' : undefined),
      lat,
      lon,
      k,
      where,
      exact,
      state: calm(r.state),
    });
  }
  rows.sort((a, b) => b.when - a.when);
  return { rows, lost };
}

/* ---- what is on screen ---- */
export const reports = () => now.parts.filter(p => !live(p)).flatMap(p => p.rows);
export const calls = () => now.parts.filter(live).flatMap(p => p.rows);
/* Of reports with the same date and distance, no kind comes first: publishers list them by kind, and the last ones drawn would cover the rest. */
const newestFirst = l => l.sort((a, b) => b.when - a.when || a.k - b.k || (a.mix < b.mix ? -1 : 1));
/** The rows of the chosen group. which: 'crime' or 'live'. */
export const shown = which =>
  newestFirst(
    which === 'live'
      ? now.only && now.only !== 'live'
        ? []
        : calls()
      : reports().filter(r => !now.only || r.group === now.only),
  );
