// Highbrow relay: a Cloudflare Worker that fetches a short list of public sources
// which do not let other websites read them directly. Nothing else can be fetched.
//
// Setup (about five minutes, a free account is enough):
//  1. dash.cloudflare.com > Compute (Workers) > Create > Worker. Give it a name and press Deploy.
//  2. Press "Edit code", replace everything with this file.
//  3. Put your site's address in ALLOW_ORIGIN below. Any form works: https://YOUR-NAME.github.io or the full page address.
//  4. Deploy. Then paste the worker's address (https://....workers.dev) into Highbrow > Settings > Relay and press "Test".
//  5. Recommended: in the worker's Settings > Variables, add a secret named RELAY_KEY with a long password, and enter the same
//     password in Highbrow. Without it, anyone who learns the address can use up your free allowance with a small script.

const ALLOW_ORIGIN = ['https://YOUR-NAME.github.io', 'http://localhost:8123'];
const ALLOW = {
  'api.adsb.lol':
    /^\/v2\/(mil|ladd|pia|hex\/[0-9a-f~,]+|callsign\/\w+|reg\/[\w-]+|type\/\w+|(lat\/-?[\d.]+\/lon\/-?[\d.]+\/dist\/\d+)|point\/-?[\d.]+\/-?[\d.]+\/\d+)$/i,
  // asked while adsb.lol gives no answer
  'opendata.adsb.fi': /^\/api\/(v2\/mil|v3\/lat\/-?[\d.]+\/lon\/-?[\d.]+\/dist\/\d+)$/,
  // what the California Highway Patrol is busy with right now
  'media.chp.ca.gov': /^\/sa_xml\/sa\.xml$/,
  'api.gdeltproject.org': /^\/api\/v2\/(doc|geo)\/(doc|geo)$/,
};
const MAX = 8e6; // bytes
const PER_MINUTE = 60; // requests from one visitor
// what a source says about its allowance, so that Highbrow can show how much is left today
const TOLD = ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'];

/* Only the part a browser sends as Origin counts: "https://you.github.io/page/" and "https://you.github.io" mean the same. */
const originOf = a => {
  try {
    return new URL(a).origin;
  } catch {
    return '';
  }
};
// A simple count in memory. Cloudflare may run several copies, so this slows a flood down rather than stopping it: use RELAY_KEY too.
const seen = new Map();
function tooMany(who, now = Date.now()) {
  if (seen.size > 5000) seen.clear();
  const s = seen.get(who);
  if (!s || now - s.t > 60000) {
    seen.set(who, { t: now, n: 1 });
    return false;
  }
  return ++s.n > PER_MINUTE;
}
const same = (a, b) => {
  // takes as long for a near miss as for a wild guess
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return d === 0;
};
/** Passes the answer on and stops when it grows past the limit, whatever size the source announced. */
function capped(body) {
  let n = 0;
  return body.pipeThrough(
    new TransformStream({
      transform(part, c) {
        n += part.byteLength;
        if (n > MAX) c.error(new Error('too large'));
        else c.enqueue(part);
      },
    }),
  );
}

export default {
  async fetch(req, env = {}) {
    const origin = req.headers.get('Origin') || '',
      ok = !!origin && ALLOW_ORIGIN.map(originOf).includes(origin);
    const head = { 'Access-Control-Allow-Origin': ok ? origin : 'null', Vary: 'Origin' };
    // A refusal holds no data, so any page may read it. That way Highbrow can show what is wrong.
    const no = (status, text) =>
      new Response(text, {
        status,
        headers: {
          Vary: 'Origin',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'X-Relay',
          'X-Relay': 'refused',
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    if (req.method === 'OPTIONS')
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin || '*',
          Vary: 'Origin',
          'Access-Control-Allow-Methods': 'GET',
          'Access-Control-Allow-Headers': 'X-Relay-Key',
          'Access-Control-Max-Age': '86400',
        },
      });
    if (!ok)
      return no(
        403,
        `it does not answer ${origin || 'requests without a site'}. Add that address to ALLOW_ORIGIN in the worker.`,
      );
    if (req.method !== 'GET') return no(405, 'only reading is allowed.');
    if (env.RELAY_KEY && !same(req.headers.get('X-Relay-Key') || '', env.RELAY_KEY))
      return no(401, 'the relay password is missing or wrong. Enter it in Settings.');
    if (tooMany(req.headers.get('CF-Connecting-IP') || 'unknown')) return no(429, 'too many requests, wait a minute.');
    const ask = new URL(req.url).searchParams;
    if (ask.has('ping'))
      return new Response(JSON.stringify({ ok: true, knows: Object.keys(ALLOW) }), {
        headers: { ...head, 'Content-Type': 'application/json' },
      });
    let u;
    try {
      u = new URL(ask.get('url'));
    } catch {
      return no(400, 'no address was given.');
    }
    if (
      u.protocol !== 'https:' ||
      u.port ||
      u.username ||
      !Object.hasOwn(ALLOW, u.hostname) ||
      !ALLOW[u.hostname].test(u.pathname)
    )
      return no(403, 'this source is not on its list.');
    try {
      // redirects are not followed, so an allowed host cannot send the relay elsewhere
      const r = await fetch(u, {
        redirect: 'manual',
        // anything will do as well: the Highway Patrol has only XML, and answers 406 to who wants nothing but JSON
        headers: { 'User-Agent': 'public-data-relay/1.0', Accept: 'application/json, */*;q=0.5' },
        cf: { cacheTtlByStatus: { '200-299': 15, '300-599': 0 }, cacheEverything: true },
        signal: AbortSignal.timeout(45000),
      });
      if (r.status >= 300 && r.status < 400) return no(502, 'the source has moved.');
      if (+r.headers.get('Content-Length') > MAX) return no(502, 'the answer is too large to pass on.');
      return new Response(r.body && capped(r.body), {
        status: r.status,
        headers: {
          ...head,
          'Content-Type': r.ok ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': r.ok ? 'max-age=15' : 'no-store',
          'Access-Control-Expose-Headers': TOLD.join(', '),
          ...Object.fromEntries(TOLD.filter(k => r.headers.has(k)).map(k => [k, r.headers.get(k)])),
        },
      });
    } catch {
      return no(504, 'the source did not answer in time.');
    }
  },
};
