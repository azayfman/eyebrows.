// The relay fetches only what is on its list.
import relay from '../relay/worker.js';
import { checks } from './lib.mjs';
const { check, done } = checks('relay');
const asked = [];
globalThis.fetch = async u => {
  asked.push(String(u));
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
  'not a url',
])
  check('refuses ' + u, (await rq(u)).status >= 400);
check('other site', (await rq('https://api.adsb.lol/v2/mil', 'https://evil.test')).status === 403);
check('no POST', (await rq('https://api.adsb.lol/v2/mil', undefined, 'POST')).status === 405);
check('nothing else was fetched', asked.length === 1);
done();
