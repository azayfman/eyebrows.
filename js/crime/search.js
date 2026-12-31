// Looks for reported crimes and emergency calls around a place. The search on screen is kept here, so that the board, the dots on the map
// and the list always show the same thing. A new search stops the one before.
import { ago } from '../core/dom.js';
import { get as fetched } from '../core/net.js';
import { km, countries, countryAt } from '../core/geo.js';
import { question } from './ask.js';
import { SOURCES } from './sources.js';
import { tidy } from './tidy.js';

const DAY = 864e5,
  MOST = 5000, // reports from one publisher, so that a phone can still draw them
  WAIT = 40e3; // ms a request may take; some city servers think for half a minute
export const RADII = [0.5, 1, 2, 5],
  SPANS = [
    [1, '24 hours'],
    [7, '7 days'],
    [30, '30 days'],
    [90, '90 days'],
  ];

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
/** Whether a source knows of crimes or of all calls to the police, and not only of fires or crashes. */
export const isFull = s => !s.about;
/**
 * One source for each area that is a place to look at: a list for all of the United States has no middle that says anything.
 * fits(s): only those.
 */
export const placesOf = (fits = () => true) => [
  ...new Map(SOURCES.filter(s => fits(s) && !(s.reach > 3000)).map(s => [s.area, s])).values(),
];
/** The sources nearest to a place that know of crimes, one for each area: [{ s, k }]. */
export const nearest = (at, n = 3) =>
  placesOf(isFull)
    .map(s => ({ s, k: km(at.lat, at.lon, s.lat, s.lon) }))
    .sort((a, b) => a.k - b.k)
    .slice(0, n);

/* ---- the search ---- */
/**
 * at: { name, lat, lon }. parts: one for each source that covers it. only: the group to show, 'guns', 'fires', 'live', or '' for everything.
 * older: true once the reader has asked for older ones, because nothing was out yet of the time chosen.
 */
export const now = { at: null, km: 1, days: 30, only: '', parts: [] };
/** Who chooses the last 24 hours or 7 days wants recent reports, so older ones do not stand in for them unprompted. */
export const strict = () => now.days <= 7 && !now.older;
let stop = new AbortController(),
  tell = () => {};
/** Says who is told about every change: f(part) with the source that has something new. Only the newest listener is. */
export const listen = f => (tell = f);
const live = p => p.s.kind === 'live';

/** Looks anew. next: any of at, km and days. */
export async function search(next) {
  Object.assign(now, { older: false }, next);
  stop.abort();
  const { signal } = (stop = new AbortController());
  now.parts = [];
  now.busy = true;
  tell();
  await countries().catch(() => {}); // without the outlines the boxes have to do
  if (signal.aborted) return;
  now.parts = SOURCES.filter(s => covers(s, now.at, now.km)).map(s => ({ s, rows: [], busy: true }));
  now.busy = false;
  tell();
  await Promise.all(now.parts.map(p => load(p, signal)));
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
  const due = p => live(p) && !p.busy && Date.now() - (p.tried || 0) > ((p.s.every || (p.s.hours ? 30 : 2)) - 0.5) * 6e4;
  return Promise.all(now.parts.filter(due).map(p => load(p, going())));
}

/** How far around the place a source is asked, in km. */
export const reachOf = s => Math.max(now.km, s.wide || 0);
/** The hours that calls are shown for. Some come in half a day late, and would hardly be seen within one day. */
export const hoursOf = s => (s.hours ? 48 : 24);
/** The reports of the last days from one source, around a place. wait: ms that one request may take. */
export async function ask(s, signal, days, { at, km } = { at: now.at, km: reachOf(s) }, wait = WAIT) {
  const get = ttl => (url, as) =>
      fetched(url, { as, signal, src: `${s.name}: ${s.kind === 'live' ? 'calls' : 'crimes'}`, timeout: wait, ttl }),
    q = question(s, {
      ...at,
      km,
      days,
      limit: MOST,
      get: get(s.every ? s.every * 6e4 - 3e4 : s.kind === 'live' ? 0 : 6e5),
      look: get(DAY),
    }),
    got = tidy(s, await s.ask(q), at, km + (s.slack || 0)),
    rows = got.rows.slice(0, MOST);
  return { ...got, rows, cut: q.cut || got.rows.length > MOST, partly: q.partly, made: q.made };
}
const within = (rows, days) => {
  const from = Date.now() - days * DAY;
  // a report with only a date may have happened at any hour of it
  return rows.filter(r => r.when + (r.only === 'day' ? DAY : 0) >= from);
};
/**
 * Some lists reach this page only as a copy (more.js). When it is hours old, that is said, because the newest calls are not in it and
 * the place would look quieter than it is.
 */
export function oldCopies(parts) {
  const l = parts.filter(p => p.made && !p.err && Date.now() - p.made > 1.5 * 36e5);
  return (
    l.length > 0 &&
    `Copies, not live: ${l.map(p => `${p.s.area} (from ${ago(p.made)})`).join(', ')}. Calls that came in since then are missing here.`
  );
}
/* Does something for a source, and notes how it went. */
async function load(p, signal, tries = 0) {
  const { s } = p;
  p.busy = true;
  p.tried = Date.now();
  if (p.err || !p.at) tell(p);
  try {
    const got = await ask(s, signal, live(p) ? hoursOf(s) / 24 : s.coarse === 'month' ? now.days : now.days + s.lag);
    if (signal.aborted) return;
    Object.assign(p, got, { moved: s.coarse === 'month' ? 'late' : '', older: null, err: null, at: Date.now() });
    if (s.coarse === 'month' && strict()) {
      p.older = p.rows;
      p.rows = [];
    }
    if (!s.coarse || s.coarse === 'day') {
      const all = p.rows;
      p.rows = within(all, live(p) ? hoursOf(s) / 24 : now.days);
      if (!live(p) && !p.rows.length) p.older = all;
    }
  } catch (e) {
    if (signal.aborted) return;
    // the same question was asked by the search before, and stopped together with it
    if (e.name === 'AbortError' && !tries) return load(p, signal, 1);
    p.err = inWords(e, s);
  }
  p.busy = false;
  await fallBack(signal);
  if (!signal.aborted) tell(p);
}
/** What went wrong, for the reader. */
export const inWords = (e, s) => {
  if (!/^(Type|Reference|Range|Syntax)Error$/.test(e.name)) return e.message;
  console.warn(s.id, e);
  return 'The answer came in a form this page does not understand';
};
/**
 * Every publisher is some days late, and in quiet places nothing happens for weeks. When none of them has anything of the time asked
 * for, they give the newest they have instead, over just as long a time, and say so: moved is 'late' or 'quiet'.
 */
async function fallBack(signal) {
  const parts = now.parts.filter(p => !live(p));
  if (strict() || parts.some(p => p.busy || p.rows.length)) return;
  await standIn(parts, signal);
}
/** Shows the newest there is of those that have nothing of the time chosen, at the reader's wish. */
export function older() {
  now.older = true;
  return standIn(
    now.parts.filter(p => !live(p) && !p.busy),
    going(),
  );
}
async function standIn(parts, signal) {
  await Promise.all(
    parts
      .filter(p => p.older && !p.err)
      .map(async p => {
        p.busy = true;
        if (!p.older.length) tell(p);
        try {
          const all = p.older.length ? p.older : (await ask(p.s, signal, 400)).rows,
            newest = Math.max(...all.map(r => r.when));
          if (signal.aborted) return;
          p.rows = all.filter(r => r.when > newest - now.days * DAY);
          p.moved = now.days <= p.s.lag ? 'late' : 'quiet';
          p.older = null;
        } catch (e) {
          if (signal.aborted) return;
          p.err = inWords(e, p.s);
        }
        p.busy = false;
        tell(p);
      }),
  );
}

/* ---- what is on screen ---- */
export const reports = () => now.parts.filter(p => !live(p)).flatMap(p => p.rows);
export const calls = () => now.parts.filter(live).flatMap(p => p.rows);
/* Of reports with the same date and distance, no kind comes first: publishers list them by kind, and the last ones drawn would cover the rest. */
const newestFirst = l => l.sort((a, b) => b.when - a.when || a.k - b.k || (a.mix < b.mix ? -1 : 1));
/** Whether a report belongs to what was chosen: a group that one of its offences is in, 'guns' or 'fires'. */
export const isOf = (r, only) => r.groups.includes(only) || ((only === 'guns' || only === 'fires') && r[only]);
/** The rows of the chosen group. which: 'crime' or 'live'. */
export const shown = which =>
  newestFirst(
    which === 'live'
      ? calls().filter(r => !now.only || now.only === 'live' || isOf(r, now.only))
      : reports().filter(r => !now.only || isOf(r, now.only)),
  );
