import { get as pref } from './store.js';
// Every request goes through here so the Sources table can show what works.
export const health = new Map();
const mem = new Map();
export const relay = () => (pref('relay', '') || '').replace(/\/+$/, '');
export const hasRelay = () => !!relay();
function mark(src, o) {
  if (!src) return;
  health.set(src, { ...health.get(src), ...o, at: Date.now() });
  dispatchEvent(new CustomEvent('hb:health', { detail: src }));
}
/** opts: as json|text|buffer, ttl ms, timeout ms, src (name for the Sources table), via 'relay' for sources without CORS, plus fetch options */
export async function get(url, { as = 'json', ttl = 0, timeout = 25000, src, via, ...init } = {}) {
  const key = (init.method || 'GET') + url + (init.body || ''),
    hit = mem.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.p;
  const t = Date.now();
  const p = (async () => {
    let u = url;
    if (via === 'relay') {
      if (!relay()) throw new Error('This source needs a relay (see Settings)');
      u = relay() + '/?url=' + encodeURIComponent(url);
    }
    let r;
    const go = () => fetch(u, { ...init, signal: AbortSignal.timeout(timeout) });
    try {
      r = await go();
    } catch (e) {
      if (e.name !== 'TimeoutError' && (init.method || 'GET') === 'GET')
        r = await new Promise(ok => setTimeout(ok, 1200)).then(go).catch(() => null);
      if (!r) throw new Error(e.name === 'TimeoutError' ? 'No answer in time' : 'Could not be reached', { cause: e });
    }
    if (!r.ok) {
      const e = new Error(
        r.status === 429
          ? 'Too many requests, try again in a minute'
          : r.status === 404
            ? 'Not found'
            : r.status === 401 || r.status === 403
              ? 'Access refused'
              : r.status >= 500
                ? 'The source has a fault right now (' + r.status + ')'
                : 'Error ' + r.status,
      );
      e.status = r.status;
      throw e;
    }
    return as === 'text' ? r.text() : as === 'buffer' ? r.arrayBuffer() : r.json();
  })();
  if (ttl) mem.set(key, { t, p });
  try {
    const v = await p;
    mark(src, { ok: true, ms: Date.now() - t, error: null });
    return v;
  } catch (e) {
    mem.delete(key);
    mark(src, { ok: e.status === 404 ? true : false, ms: Date.now() - t, error: e.message });
    throw e;
  }
}
const snaps = new Map(); // id -> { p, at, v }
export const manifest = (ttl = 6e4) => get('data/manifest.json', { ttl, cache: 'no-cache' });
/**
 * A file prepared by scripts/build-data.mjs: { updated, source, url, data }.
 * Kept in memory. After 10 minutes the manifest is asked whether a newer copy has been published, and only then is it read again.
 */
export async function snap(id) {
  const had = snaps.get(id);
  let v = had?.v;
  if (had) {
    if (Date.now() - had.at < 6e5) return had.p;
    had.at = Date.now();
    const m = await manifest().catch(() => null);
    v = m?.[id]?.updated;
    if (!v || v === had.v) return had.p;
  }
  const rec = { at: Date.now(), v };
  // the address changes with the copy's date, so the browser can keep each copy for good
  rec.p = manifest(6e5)
    .catch(() => null)
    .then(m => {
      rec.v = v || m?.[id]?.updated;
      return get(`data/${id}.json${rec.v ? '?v=' + Date.parse(rec.v).toString(36) : ''}`, { src: 'file:' + id, timeout: 90000 });
    })
    .catch(e => {
      if (had) {
        snaps.set(id, had); // an older copy is better than none
        return had.p;
      }
      snaps.delete(id);
      throw e;
    });
  snaps.set(id, rec);
  return rec.p;
}
/** Looks for newly published copies now, for "Check now" buttons. */
export function recheck() {
  for (const r of snaps.values()) r.at = 0;
  mem.clear();
}
