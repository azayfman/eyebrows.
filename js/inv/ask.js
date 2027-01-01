import { get, snap } from '../core/net.js';
import { words } from './kinds.js';
// What every lookup is built from.
export const Q = encodeURIComponent;
export const stopped = e => e?.name === 'AbortError';
const ONE = 12000, // the longest wait for one answer, in ms
  ALL = 20000; // and for all the answers of one lookup, which may have to ask one after the other
const REST = 5 * 6e4, // how long a source that did not answer is left alone, in ms
  down = new Map(); // source -> until when
/**
 * The tools one run of a lookup gets. A source that does not answer is kept in `failed`, so a gap never reads as "nothing
 * found". fresh: the lookup is done again on purpose, so an answer remembered from minutes ago will not do.
 * itself: the source is to be asked, not this site's copy of it. part(result): takes what has been found so far.
 */
export function tools({ signal, step, fresh, itself, part } = {}) {
  const failed = [],
    began = Date.now(),
    t = {
      signal,
      step,
      fresh,
      itself,
      /** Shows what has been found so far, for a lookup that asks many sources at once. */
      part: r => part?.({ ...r, failed: [...failed] }),
      failed,
      patience: ALL,
      /** How long this lookup has been running, in ms. */
      spent: () => Date.now() - began,
      /** Asks a source and gives its answer. */
      async ask(src, url, { ttl = 6e5, timeout = ONE, ...o } = {}) {
        const left = Math.max(t.patience, timeout) - t.spent();
        if (left < 300) throw new Error('No answer in time');
        return get(url, { src, ttl: fresh ? Math.min(ttl, 2000) : ttl, timeout: Math.min(timeout, left), signal, ...o });
      },
      fail(site, error) {
        if (!failed.some(f => f.site === site)) failed.push({ site, error: error?.message || String(error) });
      },
      /** For one of several sources: gives `or` when it does not answer, and remembers that. */
      async soft(site, p, or = null) {
        try {
          return await p;
        } catch (e) {
          if (stopped(e)) throw e;
          t.fail(site, e);
          return or;
        }
      },
      /**
       * Like soft(), for one of many sources that do not need each other. One that did not answer some minutes ago is left out at
       * once instead of holding up the rest again; "Try again" (fresh) asks it all the same.
       */
      async each(site, ask, or = null) {
        if (!fresh && down.get(site) > Date.now()) {
          t.fail(site, 'It did not answer some minutes ago, so it was left out this time');
          return or;
        }
        try {
          const r = await ask();
          down.delete(site);
          return r;
        } catch (e) {
          if (stopped(e)) throw e;
          // a refusal or "not found" is an answer; silence and faults of its own are not
          if ((!e.status || e.status >= 500) && navigator.onLine !== false) down.set(site, Date.now() + REST);
          t.fail(site, e);
          return or;
        }
      },
      /** Gives null when the source says it has no such thing. */
      async or404(p) {
        try {
          return await p;
        } catch (e) {
          if (e.status === 404) return null;
          throw e;
        }
      },
      /** One of the copies this site keeps. */
      async copy(id) {
        signal?.throwIfAborted();
        const s = await snap(id);
        signal?.throwIfAborted();
        return s;
      },
    };
  return t;
}
/**
 * Gives a test for whether a text names something: whole words only, accents and punctuation aside.
 * A single word typed with a capital must also have it in the text, so that Apple does not find apple pie.
 */
export function mentions(name) {
  const w = ' ' + words(name) + ' ',
    one = !/\s/.test(name.trim()) && /\p{Lu}/u.test(name),
    exact = one && new RegExp(`(?<![\\p{L}\\p{N}])${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u');
  return text => w.length > 2 && (' ' + words(text) + ' ').includes(w) && (!exact || exact.test(text));
}
/** Text from a source that sends HTML, without the HTML. */
export const plain = s => new DOMParser().parseFromString(s || '', 'text/html').body.textContent.trim();
export const list = (a, n = 5) => a.slice(0, n).join(', ') + (a.length > n ? ` and ${a.length - n} more` : '');
/** A long text ends after a whole word, with a sign that there is more: half a version number or amount would be a wrong one. */
export const short = (s, most = 200) => {
  if (!(s?.length > most)) return s;
  const at = s.slice(0, most + 1).replace(/(?:\s|[,;](?!\d|$))[\s,;]*\S*$/, '');
  // Chinese and Japanese have no spaces, so the last one can be far back; then only a number is not cut in two
  return (
    (at.length > most - 30 && at.length <= most
      ? at
      : s.slice(0, most).replace(/\d[\d.,]*$/, x => (/^[.,]?\d/.test(s.slice(most)) ? '' : x))) + ' …'
  );
};
