// "Happening now": the calls of the last 24 hours from every service that can be asked for its whole area at once, wherever it is.
// Kept here, so that the list and the rings on the map always show the same thing.
import { ask, inWords, isOf } from './search.js';
import { SOURCES } from './sources.js';

const HOUR = 36e5,
  PAUSE = 5, // minutes between two looks at one service, where it does not ask for more
  PATIENCE = 30e3, // ms that a request may take here, where some fifty others are there already
  SLOW = 20e3; // ms after which an answer has kept everybody waiting
export const HOURS = [
  [1, 'Last hour'],
  [6, '6 hours'],
  [24, '24 hours'],
];
/**
 * on: whether this is what the map shows. only: a group, 'guns', 'fires', or '' for everything. parts: one for each service, with rests when
 * it was slow twice and is not asked again by itself.
 */
export const wide = { on: false, hours: 24, only: '', parts: [] };
let stop = new AbortController(),
  tell = () => {};

async function load(p, signal) {
  const { s } = p;
  p.busy = true;
  p.tried = Date.now();
  try {
    const got = await ask(s, signal, 1, { at: { lat: s.lat, lon: s.lon }, km: s.reach }, PATIENCE);
    if (signal.aborted) return;
    Object.assign(p, got, { err: null, at: Date.now() });
  } catch (e) {
    if (signal.aborted) return;
    p.err = inWords(e, s);
  }
  p.busy = false;
  p.slow = Date.now() - p.tried > SLOW ? (p.slow || 0) + 1 : 0;
  p.rests = p.slow > 1;
  tell(p);
}
/** Asks every service that has not been asked for a while. f(part) is told about each answer. */
export function look(f) {
  if (f) tell = f;
  if (stop.signal.aborted) stop = new AbortController();
  if (!wide.parts.length) wide.parts = SOURCES.filter(s => s.kind === 'live' && s.whole).map(s => ({ s, rows: [] }));
  // one that did not answer is asked again soon, also when it otherwise wants to be left alone for longer
  const due = p => !p.busy && !p.rests && Date.now() - (p.tried || 0) > (Math.max((!p.err && p.s.every) || 0, PAUSE) - 0.5) * 6e4;
  return Promise.all(wide.parts.filter(due).map(p => load(p, stop.signal)));
}
export const again = p => {
  Object.assign(p, { slow: 0, rests: false });
  return load(p, stop.signal);
};
/** Stops what is still on its way. */
export function leave() {
  stop.abort();
  tell = () => {};
  for (const p of wide.parts) if (p.busy) Object.assign(p, { busy: false, tried: 0 });
}
/** Those that have not answered yet, although they were asked more than ten seconds ago; before that it is only said how many are missing. */
export const LONG = 10e3;
export const missing = () => wide.parts.filter(p => p.busy && !p.at && !p.err && Date.now() - p.tried > LONG);
/** All rows of the hours chosen. */
export const recent = () => {
  const from = Date.now() - wide.hours * HOUR;
  return wide.parts.flatMap(p => p.rows).filter(r => r.when >= from);
};
/** Those of the chosen kind, newest first. */
export const chosen = () =>
  recent()
    .filter(r => !wide.only || isOf(r, wide.only))
    .sort((a, b) => b.when - a.when || (a.mix < b.mix ? -1 : 1));
