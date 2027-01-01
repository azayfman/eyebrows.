import { get as pref, secret } from './store.js';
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
/* At most a few requests at a time to each host, so that "Run all" does not flood anyone. */
const lanes = new Map(),
  refused = new Set();
async function turn(host, stop) {
  let l = lanes.get(host);
  if (!l) lanes.set(host, (l = { busy: 0, wait: [] }));
  if (l.busy >= 6) await new Promise(ok => l.wait.push(ok));
  l.busy++;
  const free = () => {
    l.busy--;
    l.wait.shift()?.();
  };
  if (stop?.aborted) {
    free();
    throw new DOMException('Stopped', 'AbortError');
  }
  return free;
}
/* ---- the last answer ----
   A few sources are kept on this device with each good answer, so that there is something to read without a connection. */
const LAST = 'highbrow-last-1',
  AGED = 14 * 864e5, // older than this says nothing about today
  ages = new WeakMap(),
  lastAt = id => new URL('last/' + id, location.href.split('#')[0]).href;
/** When this answer was given, if it is an older one from this device. Otherwise undefined. */
export const oldAt = answer => ages.get(answer);
async function keepLast(id, v) {
  try {
    await (await caches.open(LAST)).put(lastAt(id), new Response(JSON.stringify({ at: Date.now(), v })));
  } catch {
    /* no room, or a private window: then there is no older answer to fall back on */
  }
}
/** The last good answer, or the error once more. */
async function older(id, e) {
  if (e.name === 'AbortError') throw e;
  let o;
  try {
    o = await (await (await caches.open(LAST)).match(lastAt(id)))?.json();
  } catch {
    /* as if there were none */
  }
  if (!o || Date.now() - o.at > AGED) throw e;
  ages.set(o.v, o.at);
  return o.v;
}
/* What a source says when it was asked too often. Some count by the day, and then a minute does not help. */
export const limitWords = said =>
  /\b(daily|per day|tomorrow|24 hours|this month|monthly)\b/i.test(said)
    ? 'Its free requests for today are used up, try again tomorrow'
    : /\b(hourly|per hour|next hour)\b/i.test(said)
      ? 'Too many requests, try again in an hour'
      : 'Too many requests, try again in a minute';
/** opts: signal (stops it), as json|text|buffer, ttl ms, timeout ms, src (name for the Sources table), via 'relay' for sources without CORS, last: a name under which the newest answer is kept on this device and given when there is no other (see oldAt), heads(headers) sees the headers of every answer, plus fetch options */
export async function get(url, { as = 'json', ttl = 0, timeout = 25000, src, via, last, heads, ...init } = {}) {
  const key = (init.method || 'GET') + url + (init.body || ''),
    hit = mem.get(key),
    stop = init.signal;
  // an answer that somebody has stopped waiting for will never come
  if (hit && Date.now() - hit.t < ttl && !hit.stop?.aborted) return last ? hit.p.catch(e => older(last, e)) : hit.p;
  if (mem.size > 300) for (const [k, v] of mem) if (Date.now() - v.t > 36e5 || mem.size > 600) mem.delete(k);
  const t = Date.now();
  const p = (async () => {
    let u = url;
    if (via === 'relay') {
      if (!relay()) throw new Error('This source needs a relay (see Settings)');
      u = relay() + '/?url=' + encodeURIComponent(url);
      if (secret.get('relay')) init.headers = { ...init.headers, 'X-Relay-Key': secret.get('relay') };
    }
    let r, late;
    const go = async () => {
      late = AbortSignal.timeout(timeout);
      const free = await turn(new URL(u, location.href).host, stop);
      try {
        return await fetch(u, { ...init, signal: stop && AbortSignal.any ? AbortSignal.any([stop, late]) : late });
      } finally {
        free();
      }
    };
    const t0 = Date.now();
    try {
      r = await go();
    } catch (e) {
      if (stop?.aborted) throw new DOMException('Stopped', 'AbortError');
      const slow = e.name === 'TimeoutError' || late?.aborted; // Safari calls a time-out by another name
      // one more try, only after a connection that broke: a site that refuses web pages fails at once, every time
      if (
        !slow &&
        (init.method || 'GET') === 'GET' &&
        navigator.onLine !== false &&
        Date.now() - t0 < 5000 && // a site that kept us waiting and then hung up will do it again
        !refused.has(new URL(u, location.href).host)
      ) {
        r = await new Promise(ok => setTimeout(ok, 1200)).then(go).catch(() => null);
        if (!r && Date.now() - t0 < 4000) refused.add(new URL(u, location.href).host);
      }
      if (stop?.aborted) throw new DOMException('Stopped', 'AbortError');
      if (!r)
        throw new Error(navigator.onLine === false ? 'You are offline' : slow ? 'No answer in time' : 'Could not be reached', {
          cause: e,
        });
    }
    heads?.(r.headers);
    if (!r.ok) {
      // the relay explains its own refusals; everything else gets a sentence by its number
      const own = via === 'relay' && r.headers.get('X-Relay') ? (await r.text().catch(() => '')).slice(0, 300) : '';
      const why = r.status === 429 ? limitWords(await r.text().catch(() => '')) : '';
      const e = new Error(
        own
          ? 'Relay: ' + own
          : r.status === 429
            ? why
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
    try {
      return await (as === 'text' ? r.text() : as === 'buffer' ? r.arrayBuffer() : r.json());
    } catch (e) {
      if (stop?.aborted) throw new DOMException('Stopped', 'AbortError');
      if (late.aborted) throw new Error('No answer in time', { cause: e });
      throw new Error(as === 'json' ? 'The source sent something other than data' : 'The answer broke off', { cause: e });
    }
  })();
  if (ttl) mem.set(key, { t, p, stop });
  try {
    const v = await p;
    mark(src, { ok: true, ms: Date.now() - t, error: null });
    if (last) keepLast(last, v);
    return v;
  } catch (e) {
    if (mem.get(key)?.p === p) mem.delete(key);
    if (e.name === 'AbortError') throw e; // the person pressed Stop: that says nothing about the source
    mark(src, { ok: e.status === 404 ? true : false, ms: Date.now() - t, error: e.message });
    if (last) return older(last, e);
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
