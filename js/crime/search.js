// Looks for reported crimes and emergency calls around a place. The search on screen is kept here, so that the board, the dots on the map
// and the list always show the same thing. A new search stops the one before.
import { ago, fold } from '../core/dom.js';
import { get as fetched } from '../core/net.js';
import { km, borders, countryAt } from '../core/geo.js';
import { question } from './ask.js';
import { SOURCES } from './sources.js';
import { gather, tally, tidy } from './tidy.js';
import { dated, there } from './time.js';

const DAY = 864e5,
  MOST = 5000, // reports from one publisher, so that a phone can still draw them
  WAIT = 40e3, // ms a request may take; some city servers think for half a minute
  EDGE = 0.1, // km asked for around the circle: rounding moves a dot by up to 70 m, and some publishers measure a little differently
  FRESH = 6e5; // ms after which reports are asked for again, also where those on screen hold all of the question
export const RADII = [0.5, 1, 2, 5],
  SPANS = [
    [1, '24 hours'],
    [7, '7 days'],
    [30, '30 days'],
    [90, '90 days'],
  ];

/* ---- which publishers look after a place ---- */
/** Whether some of the circle lies in the area of a source. Call borders() first. */
export function covers(s, at, r = 0) {
  if (s.box) {
    const la = r / 111,
      lo = la / Math.max(0.2, Math.cos((at.lat * Math.PI) / 180));
    if (at.lat < s.box[0] - la || at.lat > s.box[2] + la || at.lon < s.box[1] - lo || at.lon > s.box[3] + lo) return false;
    if (s.within && !s.within(at)) return false;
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
 * word, day and hour: shown are only reports with that word in them, of that day ("2026-12-21") or those days
 * ("2026-12-15/2026-12-21") and of that hour ("23"), on the clock there.
 * older: true once the reader has asked for older ones, because nothing was out yet of the time chosen.
 * A part: { s, came, all, rows, out, at, busy, err, … }. came is its last answer, just as it came, with the circle and the days it was
 * asked for; all is what of it lies in the circle of now, rows what is shown of that, and at when it came. Without at it is still waited for.
 */
export const now = { at: null, km: 1, days: 30, only: '', word: '', day: '', hour: '', parts: [] };
/** Who chooses the last 24 hours or 7 days wants recent reports, so older ones do not stand in for them unprompted. */
export const strict = () => now.days <= 7 && !now.older;
let stop = new AbortController(),
  tell = () => {};
/** Says who is told about every change: f(part) with the source that has something new. Only the newest listener is. */
export const listen = f => (tell = f);
const live = p => p.s.kind === 'live';

let outlines = false; // whether the outlines of the countries are there
/** Looks anew. next: any of at, km and days. What is there already and fits the new question stays in sight. */
export async function search(next) {
  Object.assign(now, { older: false }, next);
  stop.abort();
  const { signal } = (stop = new AbortController());
  if (!outlines) {
    now.parts = [];
    now.busy = true;
    tell();
    await borders().catch(() => {}); // without the outlines the boxes have to do
    if (signal.aborted) return;
    outlines = true;
  }
  const had = new Map(now.parts.map(p => [p.s, p]));
  now.parts = SOURCES.filter(s => covers(s, now.at, now.km)).map(s => carry(had.get(s), s));
  now.busy = false;
  await fallBack(signal);
  if (signal.aborted) return;
  tell();
  await Promise.all(now.parts.filter(p => p.busy).map(p => load(p, signal)));
}
/* The days a source is asked for: as much longer as it is late. */
const daysOf = s => (s.kind === 'live' ? hoursOf(s) / 24 : s.coarse === 'month' ? now.days : now.days + s.lag);
/* The circle a source is asked for, in km: an area whose middle lies outside may still reach into the one on screen. */
const circleOf = s => reachOf(s) + (s.slack || 0);
/*
 * What of an answer fits the question of now. When it holds all of that, its publisher is not asked again. The answer itself is kept whole,
 * or a larger circle chosen after a smaller one would show only the few reports of the small one.
 */
function carry(p, s) {
  const empty = { s, rows: [], busy: true },
    came = p?.came;
  if (!came) return empty;
  const { at } = now,
    far = circleOf(s),
    days = daysOf(s),
    moved = km(at.lat, at.lon, came.at.lat, came.at.lon),
    { found, lost } = came.raw,
    // put together anew, because an incident can have a part inside the circle and another outside
    { rows: all, out } = gather(
      s,
      { found: moved ? found.map(r => ({ ...r, k: km(at.lat, at.lon, r.lat, r.lon) })) : found, lost },
      far,
    ),
    whole =
      !came.cut &&
      !came.partly &&
      Date.now() - came.when < (s.kind === 'live' ? pause(s) : FRESH) &&
      moved + far <= came.far + 1e-6 &&
      // a list of months gives the newest months there are, and not those of a time
      (s.coarse === 'month' ? days === came.days : days <= came.days);
  return sift({ ...empty, came, all, ...(whole && { ...about(came), out, tried: came.when, busy: false }) });
}
/* What an answer says about itself. */
const about = ({ cut, partly, made, when }) => ({ cut, partly, made, at: when, err: null });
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
/* ms between two looks at a list of calls. */
const pause = s => ((s.every || (s.hours ? 30 : 2)) - 0.5) * 6e4;
/** Asks the live sources for what has happened since. What was there stays when one of them does not answer. */
export function refresh() {
  const due = p => live(p) && !p.busy && Date.now() - (p.tried || 0) > pause(p.s);
  return Promise.all(now.parts.filter(due).map(p => load(p, going())));
}

/** How far around the place a source is asked, in km. */
export const reachOf = s => Math.max(now.km, s.wide || 0);
/** The hours that calls are shown for. Some come in half a day late, and would hardly be seen within one day. */
export const hoursOf = s => (s.hours ? 48 : 24);
/**
 * The reports of the last days from one source, around a place. wait: ms that one request may take. What lies in the circle is decided
 * here, by the dot that is shown, and so it is the same whether the publisher is asked or a larger answer is there already.
 */
export async function ask(s, signal, days, { at, km } = { at: now.at, km: reachOf(s) }, wait = WAIT) {
  const get = ttl => (url, as, via) =>
      fetched(url, { as, via, signal, src: `${s.name}: ${s.kind === 'live' ? 'calls' : 'crimes'}`, timeout: wait, ttl }),
    q = question(s, {
      ...at,
      km: km + EDGE,
      days,
      limit: MOST,
      get: get(s.every ? s.every * 6e4 - 3e4 : s.kind === 'live' ? 0 : 6e5),
      look: get(DAY),
    }),
    got = tidy(s, await s.ask(q), at, km + (s.slack || 0)),
    rows = got.rows.slice(0, MOST);
  return { ...got, rows, cut: !!q.cut || got.rows.length > MOST, partly: !!q.partly, made: q.made, begins: q.begins };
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
/* Takes from all that came what the reader has asked for. */
function sift(p) {
  const { s } = p,
    monthly = s.coarse === 'month',
    days = live(p) ? hoursOf(s) / 24 : now.days;
  Object.assign(p, { rows: monthly ? p.all : within(p.all, days), moved: monthly ? 'late' : '', older: null });
  if (monthly && strict()) Object.assign(p, { older: p.all, rows: [] });
  else if (!live(p) && !p.rows.length) p.older = p.all;
  return p.out ? Object.assign(p, tally(p.out, monthly ? undefined : Date.now() - days * DAY)) : p;
}
/* Does something for a source, and notes how it went. */
async function load(p, signal, tries = 0) {
  const { s } = p,
    days = daysOf(s),
    far = circleOf(s),
    { at } = now;
  p.busy = true;
  p.tried = Date.now();
  if (p.err || !p.at) tell(p);
  try {
    const got = await ask(s, signal, days);
    if (signal.aborted) return;
    const came = { ...got, at, far, days, when: Date.now() };
    sift(Object.assign(p, about(came), { came, all: got.rows, out: got.out }));
  } catch (e) {
    if (signal.aborted) return;
    // the same question was asked by the search before, and stopped together with it
    if (e.name === 'AbortError' && !tries) return load(p, signal, 1);
    p.err = inWords(e, s);
    // what was there of an earlier, smaller question is no answer to this one
    if (!p.at) Object.assign(p, { rows: [], all: null, older: null });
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

/** When the newest report was that a publisher has sent, in ms, or 0. */
export const newestOf = p => (p.all || []).reduce((t, r) => Math.max(t, r.when), 0);
/**
 * How late a publisher is: by the newest report that it has just sent. As long as there is none, or where nothing may have happened for a
 * while, by what is known of it.
 */
export function lateness(p, before = 'published ') {
  const { s } = p,
    when = !live(p) && newestOf(p);
  if (!when) return before + s.late;
  if (s.coarse === 'month') return `the newest here is of ${dated({ when, only: 'month' }, s.tz)}`;
  const quiet = when < Date.now() - (s.lag + 2) * DAY;
  return `${quiet ? `${before}${s.late}, and ` : ''}the newest here is from ${dated({ when, only: 'day' }, s.tz)}, ${ago(when)}`;
}

/* ---- what is on screen ---- */
export const reports = () => now.parts.filter(p => !live(p)).flatMap(p => p.rows);
export const calls = () => now.parts.filter(live).flatMap(p => p.rows);
/* Of reports with the same date and distance, no kind comes first: publishers list them by kind, and the last ones drawn would cover the rest. */
const newestFirst = l => l.sort((a, b) => b.when - a.when || a.k - b.k || (a.mix < b.mix ? -1 : 1));
/** Whether a report belongs to what was chosen: a group that one of its offences is in, 'guns' or 'fires'. */
export const isOf = (r, only) => r.groups.includes(only) || ((only === 'guns' || only === 'fires') && r[only]);
/** The day and the hour of a report on the clock there, "2026-12-21" and "23". Without a time it has no hour. */
export const clocked = r => {
  r.there ??= there(r.when, r.s.tz);
  return { day: r.there.slice(0, 10), hour: r.only ? '' : r.there.slice(11, 13) };
};
/** Whether the words the reader typed are in a report. text: folded, see fold() in core/dom.js. */
export const says = (r, text) => {
  r.words ??= fold([r.what, r.detail, ...(r.also || []), r.where, r.state].filter(Boolean).join(' '));
  return text.split(/\s+/).every(w => r.words.includes(w));
};
/** Leaves only what fits the words, day and hour chosen. without: 'day' or 'hour', for a picture that shows all of those. */
export function filtered(l, without) {
  const text = fold(now.word),
    { hour } = now,
    day = without !== 'day' && now.day,
    [from, to = from] = (day || '').split('/');
  return l.filter(r => {
    if (text && !says(r, text)) return false;
    if (day && (r.only === 'month' || clocked(r).day < from || clocked(r).day > to)) return false;
    return !hour || without === 'hour' || clocked(r).hour === hour;
  });
}
/** Those of the chosen kind, from a list of reports. */
export const ofKind = l => l.filter(r => !now.only || isOf(r, now.only));
/** The rows of the chosen group. which: 'crime' or 'live'. */
export const shown = (which, without) =>
  newestFirst(filtered(which === 'live' ? (now.only === 'live' ? calls() : ofKind(calls())) : ofKind(reports()), without));
