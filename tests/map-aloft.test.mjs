/* global S, L */ // the map, put on the page by start()
// Live aircraft by way of a relay: few questions, aircraft that fly on in between, a second source, and how much is left today.
import { checks, serve, browser, context, open, together } from './lib.mjs';

const { check, done } = checks('map aloft');
const { base, close } = await serve(),
  br = await browser({ maps: true });
const until = (p, f, arg) =>
  p
    .waitForFunction(f, arg)
    .then(() => true)
    .catch(() => false);
const FLIGHT = { hex: 'a1b2c3', flight: 'TEST12', r: 'N1', t: 'A320', lat: 40.7, lon: -73.9, alt_baro: 30000, gs: 480, track: 90, seen_pos: 0 }, // prettier-ignore
  PARKED = { hex: 'a1b2c4', flight: '', r: 'N2', t: 'A320', lat: 40.8, lon: -73.8, alt_baro: 'ground', gs: 0 },
  there = (left, more) => ({
    status: 200,
    contentType: 'application/json',
    headers: {
      'x-ratelimit-limit': '500, 500;w=86400',
      'x-ratelimit-remaining': String(left),
      'x-ratelimit-reset': '7200',
      'access-control-expose-headers': 'X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset',
    },
    body: JSON.stringify({ ac: [FLIGHT, PARKED], ...more }),
  }),
  spent = { ...there(0), status: 429, body: 'Too many requests' };
/** A page with a relay of its own. say(address) is what the relay answers; the addresses it was asked for are in `asked`. */
async function start(say, { layer = 'planes', hash = '#/map/world', module = 'world' } = {}) {
  const asked = [],
    ctx = await context(br, {
      answers: {
        'relay.test': url => {
          const u = new URL(url).searchParams;
          if (u.has('ping')) return say('ping');
          asked.push(u.get('url'));
          return say(u.get('url'));
        },
      },
    });
  await ctx.addInitScript(
    ([layer, module]) => {
      const put = (k, v) => localStorage.setItem('hb.' + k, JSON.stringify(v));
      put('relay', 'https://relay.test');
      put('on.' + module, [layer]);
      put('camera', { center: [-73.9, 40.7], zoom: 9.5, pitch: 0, bearing: 0 });
    },
    [layer, module],
  );
  const { p, errs } = await open(ctx, base, hash);
  await p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
    window.L = await import(new URL('js/map/layers.js', document.baseURI).href);
  });
  return { ctx, p, errs, asked };
}
const words = (p, name) => p.locator('.side.l .lay', { hasText: name }).first().locator('.sub').textContent();

const jobs = [
  /* few questions, and aircraft that fly on */
  async () => {
    const { ctx, p, errs, asked } = await start(() => there(412));
    check('aircraft in view are there', await until(p, () => S.viewData.planes?.n === 2));
    const at = () => p.evaluate(() => [...S.viewData.planes.lon]),
      first = await at();
    await p.evaluate(() => S.choose('planes', S.viewData.planes.rows[0]));
    check('between two answers a flying one goes on', await until(p, x => S.viewData.planes.lon[0] > x + 0.004, first[0]));
    const now = await p.evaluate(() => ({
      lat: S.viewData.planes.lat[0],
      parked: S.viewData.planes.lon[1],
      drawn: S.map.getStyle().sources['V-planes'].data.features?.[0].geometry.coordinates[0],
      lon: S.viewData.planes.lon[0],
      at: S.at[0],
    }));
    check('the way it was heading, while a parked one stays', Math.abs(now.lat - 40.7) < 0.001 && now.parked === -73.8, now);
    check('the map and the ring around the chosen one go with it', now.drawn > first[0] && now.at > first[0], now);
    check('and nobody is asked for that', asked.length === 1, asked);
    await p.evaluate(() => S.map.panBy([40, 30], { duration: 0 }));
    await until(p, () => !S.map.isMoving() && S.map.loaded());
    check('a small move needs no new question', asked.length === 1, asked);
    await p.evaluate(() => S.map.jumpTo({ center: [-80, 40.7] }));
    check('another place does', await until(p, () => +S.viewData.planes?.box?.[1] < -79) && asked.length === 2, asked); // prettier-ignore
    const t = await p.evaluate(() => ({
      every: L.LAYERS.planes.view.every,
      note: S.viewData.planes.note(),
      mil: L.LAYERS.mil.every,
    }));
    check('the layer says how much is left today', t.note === '412 of 500 free questions to adsb.lol are left today', t);
    check('asks every 45 seconds, and for the military ones every minute', t.every === 45e3 && t.mil === 6e4, t);
    await p.evaluate(() => localStorage.setItem('hb.aircraft.left', JSON.stringify({ left: 60, of: 500, at: Date.now(), until: Date.now() + 1e6 }))); // prettier-ignore
    check('and half as often when little is left', (await p.evaluate(() => L.LAYERS.planes.view.every)) === 9e4);
    check('no errors while they fly', !errs.length, errs);
    await ctx.close();
  },
  /* nothing is asked while the tab is hidden */
  async () => {
    const { ctx, p, asked } = await start(() => there(300));
    await until(p, () => S.viewData.planes?.n === 2);
    await p.evaluate(() => {
      window.away = true;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.away });
      S.state.planes.viewAt = Date.now() - 1e6; // the next question is long due
      window.t0 = Date.now();
    });
    const n = asked.length;
    await until(p, () => Date.now() - window.t0 > 6500); // it looks every five seconds
    check('nothing is asked while the tab is hidden', asked.length === n, asked);
    await p.evaluate(() => {
      window.away = false;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    check('and at once when it is back', await until(p, t => S.state.planes.viewAt > t, await p.evaluate(() => window.t0)));
    await ctx.close();
  },
  /* the first source has given all its answers */
  async () => {
    const { ctx, p, errs, asked } = await start(u =>
      u.includes('adsb.lol')
        ? spent
        : u.includes('adsb.fi')
          ? { ac: [FLIGHT] }
          : '{"ok":true,"password":true,"knows":["opendata.adsb.fi"]}',
    );
    check('when the first source refuses, the second is asked', await until(p, () => S.viewData.planes?.n === 1), asked);
    check(
      'about the same place',
      asked[0].match(/v2\/point\/(40\.7\d\/-73\.90\/\d+)$/)?.[1] ===
        asked[1].replace(/^.*\/v3\/lat\//, '').replace(/(lon|dist)\//g, ''),
      asked,
    );
    const d = await p.evaluate(() => ({
      source: S.viewData.planes.source,
      url: S.viewData.planes.url,
      note: S.viewData.planes.note(),
      link: S.viewData.planes.get(0).links[0],
    }));
    check(
      'it is named, with a link to it',
      d.source === 'adsb.fi' && d.url === 'https://adsb.fi/' && /adsb\.fi/.test(d.link[1]),
      d,
    );
    check(
      'and the layer says why, and until when',
      /^From adsb\.fi, because adsb\.lol gives no answer until .*\d:\d\d/.test(d.note),
      d,
    );
    await p.evaluate(() => S.map.jumpTo({ center: [-80, 40.7] }));
    await until(p, () => +S.viewData.planes?.box?.[1] < -79);
    check('the first is left alone until its next day', asked.filter(u => u.includes('adsb.lol')).length === 1, asked);
    await p.getByRole('button', { name: 'Settings', exact: true }).first().click();
    const box = p.locator('dialog[open]');
    await box.getByRole('button', { name: 'Test the relay' }).click();
    const said = box.locator('p[role=status]', { hasText: 'The relay works' });
    await said.waitFor();
    check(
      'Settings say how much is left',
      (await said.textContent()) ===
        'The relay works, and only with its password. 0 of 500 free questions for live aircraft are left today.',
      await said.textContent(),
    );
    check('no errors with the second source', !errs.length, errs);
    await ctx.close();
  },
  /* a relay from before the second source */
  async () => {
    const { ctx, p } = await start(u =>
      u === 'ping'
        ? '{"ok":true}'
        : u.includes('adsb.lol')
          ? spent
          : {
              status: 403,
              contentType: 'text/plain',
              headers: { 'x-relay': 'refused', 'access-control-expose-headers': 'X-Relay' },
              body: 'this source is not on its list.',
            },
    );
    check('with an old relay the layer says what to do', await until(p, () => /newest relay\/worker\.js/.test(S.state.planes?.viewErr)), await words(p, 'Aircraft')); // prettier-ignore
    await p.getByRole('button', { name: 'Settings', exact: true }).first().click();
    const box = p.locator('dialog[open]');
    await box.getByRole('button', { name: 'Test the relay' }).click();
    const said = box.locator('p[role=status]', { hasText: 'The relay works' });
    await said.waitFor();
    check('and Settings say that it is an older one', /older one.*second source/.test(await said.textContent()), await said.textContent()); // prettier-ignore
    await ctx.close();
  },
];
await together(jobs);
await br.close();
close();
done();
