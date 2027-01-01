import { plural, toast } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { borders, countries } from '../core/geo.js';
import { collect, together } from './collect.js';
import { countryFinder } from './names.js';
import { SRC } from './read.js';
import { canWatch, watched } from './words.js';
// The watch for the reader's own words. The Fusion Center looks itself while it is on screen; on every other screen main.js calls look()
// every 15 minutes. What was found and not yet seen is counted on the button of the Fusion Center.
/* What is remembered: { had: the keys of all matches that were there before, new: those nobody has looked at yet, at: last look } */
const KEY = 'fus.told',
  read = () => {
    const v = pref(KEY),
      l = x => (Array.isArray(x) ? x : []);
    return v && { had: l(v.had), new: l(v.new), at: +v.at || 0 };
  };
/** The keys of the matches that nobody has looked at yet. */
export const unseen = () => new Set(read()?.new);
/**
 * Takes note of what matches the words now, and gives those that were not there before.
 * l: the matches. seen: the reader has them on screen. quiet: the words have just changed, so what matches is no news.
 * whole: every source answered, so what is not among them is gone.
 */
export function note(l, { seen, quiet, whole } = {}) {
  const was = read(),
    had = new Set(was?.had),
    ids = new Set(l.map(x => x.id0)),
    last = pref('fus.seen')?.last || 0,
    // the first look of all: what has come since the last visit. A launch that lies ahead may have been known for weeks
    add = l.filter(x => (was ? !had.has(x.id0) : x.at > last && x.at <= Date.now())),
    open = seen ? [] : [...new Set([...(was?.new || []), ...(quiet ? [] : add.map(x => x.id0))])];
  put(KEY, {
    had: [...new Set([...ids, ...(was?.had || [])])].slice(0, 3000),
    new: whole || quiet ? open.filter(i => ids.has(i)) : open,
    at: quiet ? was?.at || 0 : Date.now(),
  });
  dispatchEvent(new Event('hb:alerts'));
  return seen || quiet ? [] : add;
}
/** Says so, with a way there. */
export const tell = (n, run) =>
  toast(`${plural(n, 'new alert')} for your watch words.`, undefined, {
    t: 'Show',
    run: run || (() => (location.hash = '#/fusion/alerts')),
  });
/** Asks the sources and tells what is new. */
export async function look() {
  const mine = pref('fus.words', []),
    words = (Array.isArray(mine) ? mine : []).filter(canWatch),
    off = new Set(pref('fus.off', []));
  if (!words.length) return;
  await borders().catch(() => {}); // tells in which country a place lies
  const land = countryFinder(await countries().catch(() => [])),
    got = await Promise.allSettled(SRC.filter(s => !off.has(s[0])).map(s => collect(s[0], land))),
    // what has no date of these days is only an alert for somebody who has seen the list before, see the Fusion Center
    l = together(
      got.filter(g => g.value).map(g => g.value),
      land,
    ).filter(x => !x.back);
  if (!got.some(g => g.value)) return;
  const n = note(watched(l, words, land), { whole: got.every(g => g.value) }).length;
  if (n) tell(n);
}
