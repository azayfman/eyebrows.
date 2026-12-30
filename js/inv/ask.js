import { get, snap } from '../core/net.js';
import { words } from './kinds.js';
// What every lookup is built from.
export const Q = encodeURIComponent;
export const stopped = e => e?.name === 'AbortError';
/**
 * The tools one run of a lookup gets. A source that does not answer is kept in `failed`, so a gap never reads as "nothing
 * found". fresh: the lookup is done again on purpose, so an answer remembered from minutes ago will not do.
 */
export function tools({ signal, step, fresh } = {}) {
  const failed = [],
    t = {
      signal,
      step,
      fresh,
      failed,
      /** Asks a source and gives its answer. */
      ask: (src, url, { ttl = 6e5, ...o } = {}) =>
        get(url, { src, ttl: fresh ? Math.min(ttl, 2000) : ttl, timeout: 20000, signal, ...o }),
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
