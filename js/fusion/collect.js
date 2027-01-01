import { FEEDS } from '../map/feed.js';
import { countryAt } from '../core/geo.js';
import { inOrder } from './words.js';
import { properNames } from './names.js';
import { OLD, SRC, keyBelow, keyOf, magOf, mergeQuakes, mergeSame, sureOf } from './read.js';
// Reads one source of the Fusion Center and brings its items into one shape. The screen (fusion.js) and the watch for the reader's words
// on all other screens (watch.js) both use it, so that they can never find different things.
const STRONG = 4.5; // smaller earthquakes are only shown to somebody who asks about a place

/** A short stand-in for a key, so that a list of seen items stays small. */
export const hash = s => {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ s.charCodeAt(i), 1597334677);
  }
  return ((a ^ (b >>> 15)) >>> 0).toString(36) + ((b ^ (a >>> 13)) >>> 0).toString(36);
};
/** The countries an item is about: as its source says, else by its place, else by its words. */
function where(x, land) {
  if (x.cc?.length) return [...new Set(x.cc.map(c => land.name(c)))];
  const said = [...new Set((x.about || []).flatMap(c => land.find(c)))]; // in the words of its source, and "World" is no country
  if (said.length) return said.slice(0, 4);
  if (x.lat != null) {
    const c = countryAt(x.lat, x.lon);
    if (c) return [land.name(c.a2 === '-99' ? c.n : c.a2)];
  }
  const t = land.find(x.title);
  return (t.length ? t : land.find(x.text || '')).slice(0, 4);
}
/**
 * The items of one source. land: see countryFinder(). Throws when the source does not answer or its answer cannot be read.
 * old: the time of an older copy, when there is only that. flown: see FEEDS.launches. rest: the keys of entries that the source holds
 * and that are not shown, so that one that comes up among the shown ones later is not called new.
 */
export async function collect(id, land) {
  const [, , src, c] = SRC.find(s => s[0] === id);
  let got;
  try {
    got = await (id === 'quakes' ? FEEDS.quakes(2.5) : FEEDS[id]());
  } catch (e) {
    // a fault in reading says nothing to anybody, and is the same to the reader as an answer that is none
    if (e instanceof TypeError && !/fetch|load|network|offline|reach/i.test(e.message))
      throw new Error('The answer came in a form this page does not understand', { cause: e });
    throw e;
  }
  const key = x => hash(keyOf(x)),
    shape = x => ({ ...x, at: +new Date(x.at), src: x.source || src, feed: id }),
    now = Date.now(),
    l = got.map(shape).filter(x => x.at);
  for (const x of l) {
    x.c = sureOf(x, c);
    x.id0 = key(x);
    const below = keyBelow(x);
    if (below) x.below = hash(below);
    x.cc = where(x, land);
    if (id === 'quakes' && magOf(x) < STRONG) x.back = 'small';
    else if (now - x.at > OLD) x.back = 'old';
  }
  return Object.assign(l, { old: got.old, flown: got.flown, rest: (got.rest || []).map(x => key(shape(x))) });
}
/** The items of all sources as one list: what is the same stands there once, and each item knows the names in it. */
export function together(lists, land) {
  const l = inOrder(mergeSame(mergeQuakes(lists.flat()))),
    w = properNames(l, land);
  l.forEach((x, i) => {
    x.w = w[i];
  });
  return l;
}
