// Whether the pages of the tool directory are still there. Each address is looked up and opened once a month, a few at a time.
import { sleep, stopSign } from './helpers.mjs';

/* Something still answers at these addresses, but not the tool: seen by hand in December 2026. */
const CLOSED =
  /(^|\.)(spyse\.com|binaryedge\.io|liveleak\.com|yasiv\.com|travelbydrone\.com|izito\.com|bitcoinabuse\.com|zeustracker\.abuse\.ch|meerkatapp\.co|screenshots\.com|cymon\.io|findthedata\.com|theosintion\.com|entitycube\.research\.microsoft\.com|nsrl\.hashsets\.com|vurldissect\.co\.uk|sanctions-tool\.ec\.europa\.eu|orbisdirectory\.bvdinfo\.com)$/i;
/** The title of a page that stands where a site used to be. */
const EMPTY =
  /domain (name )?(is |may be |has )?(for sale|expired|parked)|buy this domain|\bis for sale\b|page not found|^\s*(error )?404\b|account (has been )?suspended|website (has )?expired/i;
const AT_ONCE = 16, // different sites that are asked at the same time
  PATIENCE = 15000,
  AGAIN = 5000; // before whatever failed is tried a second time

/** Does work(x) for every x, at most `n` at a time, and never two of the same `lane` at once. */
async function each(list, n, lane, work) {
  const queue = [...list],
    busy = new Set(),
    out = new Map();
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (queue.length) {
        stopSign()?.throwIfAborted();
        const i = queue.findIndex(x => !busy.has(lane(x)));
        if (i < 0) {
          await sleep(100);
          await new Promise(ok => setImmediate(ok));
          continue;
        }
        const [x] = queue.splice(i, 1);
        busy.add(lane(x));
        out.set(x, await work(x));
        busy.delete(lane(x));
      }
    }),
  );
  return out;
}
const ask = (url, o = {}) => {
  const late = AbortSignal.timeout(PATIENCE),
    stop = stopSign();
  return fetch(url, { ...o, signal: stop ? AbortSignal.any([stop, late]) : late });
};
/** 'here', 'gone' (nobody has this name any more) or 'silent' (no usable answer). dns: the address of a name service. */
async function named(host, dns) {
  try {
    for (const type of ['A', 'AAAA']) {
      const r = await (await ask(`${dns}?name=${host}&type=${type}`, { headers: { accept: 'application/dns-json' } })).json();
      if (r.Status === 3) return 'gone';
      if (r.Status) return 'silent';
      if (r.Answer?.some(a => a.type === 1 || a.type === 28)) return 'here';
    }
    return 'gone';
  } catch {
    stopSign()?.throwIfAborted();
    return 'silent';
  }
}
async function opened(url) {
  try {
    const r = await ask(url, { headers: { 'user-agent': 'Mozilla/5.0', accept: 'text/html,*/*' } }),
      // other refusals mean that somebody is there, who does not like programs
      bad = r.status === 404 || r.status === 410 ? 'gone' : r.status >= 500 ? 'silent' : '';
    if (bad || !/html/.test(r.headers.get('content-type') || '')) {
      await r.body?.cancel();
      return bad || 'here';
    }
    let text = '';
    for await (const part of r.body.pipeThrough(new TextDecoderStream())) {
      text += part;
      if (text.length > 60000 || /<\/title>/i.test(text)) break; // leaving the loop ends the download
    }
    return EMPTY.test(/<title[^>]*>([^<]*)/i.exec(text)?.[1] || '') ? 'gone' : 'here';
  } catch {
    stopSign()?.throwIfAborted();
    return 'silent';
  }
}
/** Two tries for everything, the second only for what failed: { x -> 'here' | 'gone' | 'silent' }, 'gone' only when both say so. */
async function twice(list, lane, first, second = first) {
  const out = await each(list, AT_ONCE, lane, first),
    failed = list.filter(x => out.get(x) !== 'here');
  if (!failed.length) return out;
  await sleep(AGAIN);
  for (const [x, v] of await each(failed, AT_ONCE, lane, second)) out.set(x, v === 'here' ? v : v === out.get(x) ? v : 'silent');
  return out;
}
/**
 * urls: the addresses. byHost: those that stand for many pages ("…/photo.php?id=ID-HERE"), where only the site is looked up.
 * Gives { gone: Set, silent: Set }, or null when so much failed that the fault must be on this side. A silent one may only
 * dislike programs, so that alone is no reason to leave it out.
 */
export async function checkTools(urls, byHost = new Set()) {
  const host = u => new URL(u).hostname,
    blank = u => byHost.has(u) || /%3C|[<{]/i.test(u), // "…/search?q=<name>"
    all = [...new Set(urls)],
    hosts = [...new Set(all.map(host))].filter(h => !CLOSED.test(h)),
    dns = await twice(
      hosts,
      h => h,
      h => named(h, 'https://dns.google/resolve'),
      h => named(h, 'https://cloudflare-dns.com/dns-query'),
    ),
    pages = await twice(
      all.filter(u => dns.get(host(u)) === 'here' && !blank(u)),
      host,
      opened,
    ),
    state = u => (CLOSED.test(host(u)) ? 'gone' : pages.get(u) || dns.get(host(u))),
    of = s => new Set(all.filter(u => state(u) === s)),
    silent = of('silent');
  return silent.size > all.length * 0.35 ? null : { gone: of('gone'), silent };
}
