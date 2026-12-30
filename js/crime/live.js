// "Happening now": the calls of the last 24 hours from every service that can be asked for its whole area at once, wherever it is.
// Kept here, so that the list and the rings on the map always show the same thing.
import { ask, inWords, isOf } from './search.js';
import { SOURCES } from './sources.js';

const HOUR = 36e5,
  PAUSE = 5; // minutes between two looks at one service, where it does not ask for more
export const HOURS = [
  [1, 'Last hour'],
  [6, '6 hours'],
  [24, '24 hours'],
];
/** on: whether this is what the map shows. only: a group, 'guns', 'fires', or '' for everything. parts: one for each service. */
export const wide = { on: false, hours: 24, only: '', parts: [] };
let stop = new AbortController(),
  tell = () => {};

async function load(p, signal) {
  const { s } = p;
  p.busy = true;
  p.tried = Date.now();
  try {
    const got = await ask(s, signal, 1, { at: { lat: s.lat, lon: s.lon }, km: s.reach });
    if (signal.aborted) return;
    Object.assign(p, got, { err: null, at: Date.now() });
  } catch (e) {
    if (signal.aborted) return;
    p.err = inWords(e, s);
  }
  p.busy = false;
  tell(p);
}
/** Asks every service that has not been asked for a while. f(part) is told about each answer. */
export function look(f) {
  if (f) tell = f;
  if (stop.signal.aborted) stop = new AbortController();
  if (!wide.parts.length) wide.parts = SOURCES.filter(s => s.kind === 'live' && s.whole).map(s => ({ s, rows: [] }));
  // one that did not answer is asked again soon, also when it otherwise wants to be left alone for longer
  const due = p => !p.busy && Date.now() - (p.tried || 0) > (Math.max((!p.err && p.s.every) || 0, PAUSE) - 0.5) * 6e4;
  return Promise.all(wide.parts.filter(due).map(p => load(p, stop.signal)));
}
export const again = p => load(p, stop.signal);
/** Stops what is still on its way. */
export function leave() {
  stop.abort();
  tell = () => {};
  for (const p of wide.parts) if (p.busy) Object.assign(p, { busy: false, tried: 0 });
}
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
