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
      if (!r) throw new Error(e.name === 'TimeoutError' ? 'No answer in time' : 'Could not be reached');
    }
    if (!r.ok) {
      const e = new Error(
        r.status === 429
          ? 'Too many requests, try again in a minute'
          : r.status === 404
            ? 'Not found'
            : r.status === 401 || r.status === 403
              ? 'Access refused'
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
const snaps = new Map();
/** A file prepared by scripts/build-data.mjs: { updated, source, url, data } */
export function snap(id) {
  if (!snaps.has(id))
    snaps.set(
      id,
      get(`data/${id}.json`, { src: 'file:' + id, timeout: 60000 }).catch(e => {
        snaps.delete(id);
        throw e;
      }),
    );
  return snaps.get(id);
}
export const manifest = () => get('data/manifest.json', { ttl: 6e4 });
