// Highbrow relay: a Cloudflare Worker that fetches a short list of public sources
// which do not let other websites read them directly. Nothing else can be fetched.
//
// Setup: dash.cloudflare.com > Workers > Create > paste this file > Deploy.
// Put your site in ALLOW_ORIGIN, then paste the worker's address into Highbrow > Settings.

const ALLOW_ORIGIN = ['https://YOUR-NAME.github.io', 'http://localhost:8123'];
const ALLOW = {
  'api.adsb.lol':
    /^\/v2\/(mil|ladd|pia|hex\/[0-9a-f~,]+|callsign\/\w+|reg\/[\w-]+|type\/\w+|(lat\/-?[\d.]+\/lon\/-?[\d.]+\/dist\/\d+)|point\/-?[\d.]+\/-?[\d.]+\/\d+)$/i,
  'api.gdeltproject.org': /^\/api\/v2\/(doc|geo)\/(doc|geo)$/,
  'crt.sh': /^\/$/,
};
const MAX = 8e6;

export default {
  async fetch(req) {
    const origin = req.headers.get('Origin') || '',
      ok = ALLOW_ORIGIN.includes(origin);
    const head = { 'Access-Control-Allow-Origin': ok ? origin : 'null', Vary: 'Origin' };
    const no = (status, text) => new Response(text, { status, headers: head });
    if (!ok) return no(403, 'This relay only answers its own site. Add your address to ALLOW_ORIGIN.');
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...head, 'Access-Control-Allow-Methods': 'GET' } });
    if (req.method !== 'GET') return no(405, 'Only GET');
    let u;
    try {
      u = new URL(new URL(req.url).searchParams.get('url'));
    } catch {
      return no(400, 'No address given');
    }
    if (
      u.protocol !== 'https:' ||
      u.port ||
      u.username ||
      !Object.hasOwn(ALLOW, u.hostname) ||
      !ALLOW[u.hostname].test(u.pathname)
    )
      return no(403, 'This source is not on the list');
    try {
      // redirects are not followed, so an allowed host cannot send the relay elsewhere
      const r = await fetch(u, {
        redirect: 'manual',
        headers: { 'User-Agent': 'highbrow-relay/1.0', Accept: 'application/json' },
        cf: { cacheTtl: 15, cacheEverything: true },
        signal: AbortSignal.timeout(25000),
      });
      if (r.status >= 300 && r.status < 400) return no(502, 'The source moved');
      if (+r.headers.get('Content-Length') > MAX) return no(502, 'The answer is too large');
      return new Response(r.body, {
        status: r.status,
        headers: {
          ...head,
          'Content-Type': 'application/json; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'max-age=15',
        },
      });
    } catch {
      return no(504, 'The source did not answer');
    }
  },
};
