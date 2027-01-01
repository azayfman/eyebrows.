// The relay fetches only what is on its list.
import relay from '../relay/worker.js';
import { checks } from './lib.mjs';
const { check, done } = checks('relay');
const asked = [];
globalThis.fetch = async (u, { headers } = {}) => {
  asked.push(String(u));
  // like the server of the Highway Patrol, which has only XML
  if (/chp/.test(u) && !/\*\/\*/.test(headers?.Accept)) return new Response('', { status: 406 });
  return new Response('{}', { status: 200 });
};
const rq = (url, origin = 'http://localhost:8123', method = 'GET') =>
  relay.fetch(new Request('https://relay.test/?url=' + encodeURIComponent(url), { method, headers: { Origin: origin } }));
check('listed source', (await rq('https://api.adsb.lol/v2/mil')).status === 200);
check('asked once', asked.length === 1);
for (const u of [
  'https://example.org/',
  'http://api.adsb.lol/v2/mil',
  'https://api.adsb.lol/admin',
  'https://api.adsb.lol.evil.test/v2/mil',
  'https://api.adsb.lol:8443/v2/mil',
  'https://user@api.adsb.lol/v2/mil',
  'https://169.254.169.254/',
  'https://constructor/',
  'https://crt.sh/', // lets web pages read it by now
  'not a url',
])
  check('refuses ' + u, (await rq(u)).status >= 400);
check('other site', (await rq('https://api.adsb.lol/v2/mil', 'https://evil.test')).status === 403);
check('no POST', (await rq('https://api.adsb.lol/v2/mil', undefined, 'POST')).status === 405);
check('nothing else was fetched', asked.length === 1);
check('the one list of the Highway Patrol', (await rq('https://media.chp.ca.gov/sa_xml/sa.xml')).status === 200);
check('but nothing else there', (await rq('https://media.chp.ca.gov/sa_xml/other.xml')).status === 403);
/* refusals can be read by the page, and hold no data */
{
  const r = await rq('https://api.adsb.lol/v2/mil', 'https://new-site.example');
  check(
    'a site that is not allowed is told why',
    r.headers.get('Access-Control-Allow-Origin') === '*' &&
      r.headers.get('X-Relay') &&
      (await r.text()).includes('https://new-site.example'),
  );
}
/* the size limit holds even when the source does not state a size */
{
  const part = new Uint8Array(1e6);
  let n = 0;
  globalThis.fetch = async () =>
    new Response(
      new ReadableStream({
        pull(c) {
          n++ < 20 ? c.enqueue(part) : c.close();
        },
      }),
      { status: 200 },
    );
  const r = await rq('https://api.adsb.lol/v2/mil');
  check(
    'an endless answer is cut off',
    await r.arrayBuffer().then(
      () => false,
      () => true,
    ),
  );
  globalThis.fetch = async () => new Response('busy', { status: 503 });
  const e = await rq('https://api.adsb.lol/v2/mil');
  check('faults are not stored', e.status === 503 && e.headers.get('Cache-Control') === 'no-store');
}
/* the second source of aircraft, and what the first one says about its allowance */
{
  globalThis.fetch = async () =>
    new Response('{}', { status: 200, headers: { 'x-ratelimit-limit': '500, 500;w=86400', 'x-ratelimit-remaining': '12' } });
  const ok = async u => (await rq('https://opendata.adsb.fi/api/' + u)).status === 200;
  check(
    'the second source of aircraft: near a point and the military ones',
    (await ok('v3/lat/40.70/lon/-73.90/dist/250')) &&
      (await ok('v2/mil')) &&
      !(await ok('v2/snapshot')) &&
      !(await ok('v2/mil/x')),
  );
  const h = (await rq('https://api.adsb.lol/v2/mil')).headers;
  check(
    'what is left of an allowance goes through, and a page may read it',
    h.get('X-RateLimit-Remaining') === '12' &&
      /Remaining/.test(h.get('Access-Control-Expose-Headers')) &&
      !h.has('X-RateLimit-Reset'),
  );
}
/* password, ping and the limit for one visitor */
{
  globalThis.fetch = async () => new Response('{}', { status: 200 });
  const ask = (q, h = {}, env = { RELAY_KEY: 'long secret' }) =>
    relay.fetch(new Request('https://relay.test/?' + q, { headers: { Origin: 'http://localhost:8123', ...h } }), env);
  check(
    'password: missing or wrong is refused',
    (await ask('ping')).status === 401 && (await ask('ping', { 'X-Relay-Key': 'long secreT' })).status === 401,
  );
  check('password: right is accepted', (await ask('ping', { 'X-Relay-Key': 'long secret' })).status === 200);
  const hi = await (await ask('ping', { 'X-Relay-Key': 'long secret' })).json();
  check('it says which sources it knows, so that an old one can be told', hi.ok && hi.knows.includes('opendata.adsb.fi'), hi);
  const pre = await relay.fetch(
    new Request('https://relay.test/', { method: 'OPTIONS', headers: { Origin: 'http://localhost:8123' } }),
  );
  check('browsers may send the password', /X-Relay-Key/.test(pre.headers.get('Access-Control-Allow-Headers')));
  let last;
  for (let i = 0; i < 61; i++) last = await ask('ping', { 'CF-Connecting-IP': '192.0.2.9' }, {});
  check(
    'one visitor cannot flood it',
    last.status === 429 && (await ask('ping', { 'CF-Connecting-IP': '192.0.2.10' }, {})).status === 200,
  );
  check(
    'it says whether it has a password',
    (await (await ask('ping', { 'CF-Connecting-IP': '192.0.2.11', 'X-Relay-Key': 'long secret' })).json()).password === true &&
      (await (await ask('ping', { 'CF-Connecting-IP': '192.0.2.11' }, {})).json()).password === false,
  );
  /* guessing the password */
  const guess = async (ip, n) => {
    const l = [];
    for (let i = 0; i < n; i++) l.push((await ask('ping', { 'CF-Connecting-IP': ip, 'X-Relay-Key': 'guess ' + i })).status);
    return l;
  };
  const real = Date.now;
  Date.now = () => 1e12;
  const tries = await guess('192.0.2.20', 1000);
  check(
    'after ten wrong passwords in a minute none is looked at any more',
    tries.filter(x => x === 401).length === 10 && tries.slice(10).every(x => x === 429),
    tries.slice(0, 14),
  );
  const right = ip => ask('ping', { 'CF-Connecting-IP': ip, 'X-Relay-Key': 'long secret' });
  check('not even the right one', (await right('192.0.2.20')).status === 429);
  check('everybody else is let in', (await right('192.0.2.21')).status === 200);
  Date.now = () => 1e12 + 61000;
  check('a minute later the right one counts again', (await right('192.0.2.20')).status === 200);
  check(
    'other addresses of the same line do not help',
    (await guess('2001:db8:1:2:aaaa::1', 10)).at(-1) === 401 &&
      (await guess('2001:db8:1:2:bbbb:0:0:7', 1)).join() === '429' &&
      (await guess('2001:0db8:0001:0002::9', 1)).join() === '429' &&
      (await guess('2001:db8:1:3::1', 1)).join() === '401',
  );
  let missing;
  for (let i = 0; i < 20; i++) missing = (await ask('ping', { 'CF-Connecting-IP': '192.0.2.30' })).status;
  check('no password at all is no guess', missing === 401 && (await right('192.0.2.30')).status === 200);
  Date.now = real;
}
done();
