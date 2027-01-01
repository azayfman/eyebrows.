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
async function start(say, { layer = 'planes', hash = '#/map/world', module = 'world', answers = {}, zoom = 9.5 } = {}) {
  const asked = [],
    ctx = await context(br, {
      answers: {
        ...answers,
        'relay.test': url => {
          const u = new URL(url).searchParams;
          if (u.has('ping')) return say('ping');
          asked.push(u.get('url'));
          return say(u.get('url'));
        },
      },
    });
  await ctx.addInitScript(
    ([layer, module, zoom]) => {
      const put = (k, v) => localStorage.setItem('hb.' + k, JSON.stringify(v));
      put('relay', 'https://relay.test');
      put('on.' + module, [layer].flat());
      put('camera', { center: [-73.9, 40.7], zoom, pitch: 0, bearing: 0 });
    },
    [layer, module, zoom],
  );
  const { p, errs } = await open(ctx, base, hash);
  await p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
    window.L = await import(new URL('js/map/layers.js', document.baseURI).href);
  });
  return { ctx, p, errs, asked };
}
/* On a slow machine the question that comes every 45 seconds would be due in the middle of a job that counts the questions. */
const unhurried = p =>
  p.evaluate(() => void setInterval(() => S.state.planes?.viewAt && (S.state.planes.viewAt = Date.now()), 500));
const words = (p, name) => p.locator('.side.l .lay', { hasText: name }).first().locator('.sub').textContent();

const jobs = [
  /* few questions, and aircraft that fly on */
  async () => {
    const { ctx, p, errs, asked } = await start(() => there(412));
    await unhurried(p);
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
  /* far out the answer never reaches the edges of the screen */
  async () => {
    let free = null,
      n = 0;
    const { ctx, p, errs, asked } = await start(() => (n++ < 2 ? there(412) : new Promise(r => (free = () => r(there(411))))));
    await until(p, () => S.viewData.planes?.n === 2);
    await p.evaluate(() => S.map.jumpTo({ center: [-73.9, 40.7], zoom: 5 }));
    for (let i = 0; i < 300 && asked.length < 2; i++) await p.waitForTimeout(100); // it asks a moment after the move
    await until(p, () => S.state.planes.got && !S.state.planes.asking);
    await p.waitForFunction(() => !S.map.isMoving() && S.map.loaded());
    // the area is drawn a moment after the answer
    await p.waitForFunction(() => {
      const area = [...document.querySelectorAll('.side.r .panel')].find(x => /In this area/.test(x.textContent));
      return area && !/Still loading/.test(area.textContent);
    });
    n = 2; // from now on the source takes its time
    const before = asked.length;
    await p.evaluate(() => {
      window.SAID = new Set();
      const area = [...document.querySelectorAll('.side.r .panel')].find(x => /In this area/.test(x.textContent));
      setInterval(() => window.SAID.add(/Still loading/.test(area.textContent)), 20);
      S.state.planes.viewAt = 1;
    });
    await until(p, () => S.state.planes.asking);
    const lacks = await p.evaluate(() => S.lacks('planes'));
    await p.waitForTimeout(400);
    free?.();
    await until(p, () => !S.state.planes.asking);
    const said = await p.evaluate(() => [...window.SAID]);
    check('far out, aircraft that are there are not called loading when they are asked for again', asked.length === before + 1 && !lacks && !said.includes(true), [asked.length - before, lacks, said]); // prettier-ignore
    check('no errors far out', !errs.length, errs);
    await ctx.close();
  },
  /* height in colours, the way so far, the usual route, and the edge of what is known */
  async () => {
    let n = 0;
    const AIR = (hex, more) => ({ ...FLIGHT, hex, ...more }),
      port = (name, iata_code, latitude, longitude) => ({ name, iata_code, latitude, longitude, country_name: 'United States' }),
      LA = port('Los Angeles', 'LAX', 33.94, -118.4),
      NY = port('New York', 'JFK', 40.64, -73.78),
      routes = [],
      { ctx, p, errs } = await start(
        () => {
          const on = n++ * 0.2;
          return there(412, {
            ac: [
              AIR('a1', { flight: 'AAL12   ', t: 'P28A', lon: -74.5 + on, gs: 100 }),
              AIR('a2', { flight: 'AAL34', lat: 40.9, alt_baro: 15000 }),
              AIR('a3', { flight: 'NOBODY', lat: 41.1, alt_baro: 800 }),
              { ...PARKED, lat: 41.3 },
              AIR('a5', { t: 'TWR', lat: 41.4 }),
              AIR('a6', { t: 'GND', lat: 41.4 }),
            ],
          });
        },
        {
          answers: {
            'api.adsbdb.com/v0/callsign': u => {
              routes.push(u.split('/').pop());
              const far = u.endsWith('34');
              return {
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ response: { flightroute: { airline: { name: 'Example Air' }, callsign_iata: 'EX12', origin: LA, destination: far ? { ...LA, latitude: 36 } : NY } } }), // prettier-ignore
              };
            },
          },
        },
      );
    await unhurried(p);
    await until(p, () => S.viewData.planes?.n && S.map.listImages().filter(i => /^plane#/.test(i)).length >= 4); // drawn when first needed
    const d = await p.evaluate(() => {
      const d = S.viewData.planes;
      return { n: d.n, colors: d.colors, key: L.LAYERS.planes.key.map(k => k[0]), images: S.map.listImages().filter(i => /^plane#/.test(i)), paths: d.paths.length }; // prettier-ignore
    });
    check('masts and vehicles on the ground are no aircraft', d.n === 4, d.n);
    check(
      'the colour of an aircraft tells how high it is',
      d.colors.join() === [d.key[0], d.key[2], d.key[3], d.key[4]].join() && d.colors.every(c => d.images.includes('plane' + c)),
      d,
    );
    const key = () => p.locator('.key[aria-label="Colours of Aircraft, live"] li').allTextContents(),
      metric = await key();
    check('each step of the key has its feet', metric[0] === 'Above 9 km (above 30,000 ft)' && metric[3] === 'Below 3 km (below 10,000 ft)', metric); // prettier-ignore
    const units = us => p.evaluate(async us => (await import(new URL('js/core/units.js', document.baseURI))).setUnits(us), us);
    await units(true);
    const feet = await key();
    check('with miles chosen the key counts in feet', feet[3] === 'Below 10,000 ft' && !feet.some(t => /km/.test(t)), feet);
    await units(false);
    check('a screen inside the circle of the feed needs no edge', d.paths === 0, d);
    await p.evaluate(() => S.choose('planes', S.viewData.planes.rows[0]));
    const text = () => p.locator('.panel:has(.seltitle)').innerText();
    check('a small plane has a name', /Piper Cherokee, small plane \(P28A\)/.test(await text()), await text());
    check('its height and speed are told in both measures', /9,144 m \(30,000 ft\)/.test(await text()) && /185 km\/h \(100 knots\)/.test(await text()), await text()); // prettier-ignore
    check(
      'an airline flight that is pressed gets its airline and its usual route',
      (await until(p, () => /Example Air/.test(document.querySelector('.seltitle').closest('.panel').innerText))) &&
        /Usually from\s+Los Angeles \(LAX\), United States/.test(await text()) &&
        /Usually to\s+New York \(JFK\)/.test(await text()) &&
        /volunteers/.test(await text()),
      await text(),
    );
    const way = id =>
      p.evaluate(id => (S.map.getStyle().sources[id]?.data.features || []).map(f => f.geometry.coordinates.length), id);
    check('the route is drawn', await until(p, () => S.map.getStyle().sources.usual?.data.features.length === 1), await way('usual')); // prettier-ignore
    check('nobody was asked about the others', routes.join() === 'AAL12', routes);
    const before = await way('flown').then(() => p.evaluate(() => S.sel.way().seen.length));
    await p.evaluate(() => S.map.jumpTo({ center: [-75.6, 40.7] })); // another part of the map, so a new answer
    await until(p, () => S.sel.way().seen.length === 2);
    const line = await p.evaluate(() => S.map.getStyle().sources.flown.data.features[0]?.geometry.coordinates); // prettier-ignore
    check('where it was heard so far is a line that ends where it is now', before === 1 && line?.length >= 3 && Math.abs(line[0][0] + 74.5) < 0.001 && line.at(-1)[0] > line[0][0] + 0.19, [before, line]); // prettier-ignore
    await p.evaluate(() => S.choose('planes', S.viewData.planes.rows[1]));
    check(
      'a route that leads somewhere else is not taken for the one of this flight',
      (await until(p, () => /does not fit/.test(document.querySelector('.seltitle').closest('.panel').innerText))) && !(await way('usual')).length, // prettier-ignore
      await text(),
    );
    await p.evaluate(() => S.choose('planes', S.viewData.planes.rows[2]));
    await p.waitForTimeout(300);
    check('a call sign that is no flight is sent to nobody', routes.join() === 'AAL12,AAL34', routes);
    await p.evaluate(() => S.select(null));
    check('nothing chosen, no lines', await until(p, () => !S.map.getStyle().sources.flown.data.features.length));
    await p.evaluate(() => S.map.jumpTo({ center: [-75, 40.7], zoom: 5 }));
    const wide = await p.evaluate(async () => {
      const t = Date.now();
      while (!S.viewData.planes?.paths.length && Date.now() - t < 20000) await new Promise(r => setTimeout(r, 200));
      const d = S.viewData.planes;
      return [d.paths.length, d.note(), !!S.map.getLayer('V-planes~-r'), d.paths[0]?.geometry.coordinates[0]];
    });
    check('from further out the edge of what the feed tells is drawn', wide[0] === 1 && wide[2] && /dashed circle/.test(wide[1]), wide); // prettier-ignore
    // the words on the edge: in one place, on free map and not under a panel, also after the map was moved
    const words = (past = '') =>
      p
        .waitForFunction(past => {
          const f = S.map.getStyle().sources['V-planes~~']?.data.features,
            at = f?.[0]?.geometry.coordinates.join();
          if (f?.length !== 1 || at === past || S.map.isMoving()) return;
          const q = S.map.project(f[0].geometry.coordinates),
            r = S.map.getCanvas().getBoundingClientRect();
          return [-118, 0, 118].every(x => document.elementFromPoint(r.left + q.x + x, r.top + q.y) === S.map.getCanvas()) && at;
        }, past)
        .then(h => h.jsonValue())
        .catch(() => '');
    const at = await words();
    check('what the edge means stands on the map, where nothing covers it', at);
    await p.evaluate(() => S.map.jumpTo({ center: [-75, 41.5], zoom: 5.3 }));
    const then = await words(at);
    check('and finds another place when the map was moved', then);
    // a panel that is opened over them
    await p.evaluate(() => {
      const q = S.map.project(S.map.getStyle().sources['V-planes~~'].data.features[0].geometry.coordinates),
        r = S.map.getCanvas().getBoundingClientRect();
      document.body.insertAdjacentHTML('beforeend', `<div id="over" style="position:fixed;z-index:99;left:${r.left + q.x - 20}px;top:${r.top + q.y - 20}px;width:40px;height:40px"></div>`); // prettier-ignore
    });
    check('and when a panel is opened over them', await words(then));
    await p.evaluate(() => document.getElementById('over').remove());
    await p.evaluate(() => S.map.jumpTo({ center: [-75, 41.5], zoom: 9 }));
    check('from closer by there is no edge and there are no words', await until(p, () => !S.map.getStyle().sources['V-planes~~'].data.features.length)); // prettier-ignore
    check('no errors with colours and routes', !errs.length, errs);
    await ctx.close();
  },
  /* who comes closer from far away: the aircraft are drawn after the words on the edge, and must not lie on them */
  async () => {
    const { ctx, p, errs } = await start(() => there(412), { layer: ['ports', 'planes'], zoom: 2.5 });
    const closer = () => p.evaluate(() => S.map.jumpTo({ center: [-73.9, 40.7], zoom: 5 })),
      /* What lies above the words and above the ring around what is chosen, once both the aircraft and the words are there. */
      above = id =>
        p
          .waitForFunction(id => {
            const l = S.map.getLayersOrder();
            if (!l.includes('V-planes-p') || !l.includes('L-ports-n') || !l.includes(id) || S.state.planes.asking) return;
            return { over: l.slice(l.indexOf(id) + 1).filter(x => /^[LV]-/.test(x)) };
          }, id)
          .then(h => h.jsonValue())
          .catch(() => 'not there');
    await until(p, () => S.data.ports?.n && S.map.getLayer('L-ports-n'));
    check('from far away there are no aircraft', await p.evaluate(() => !S.map.getLayer('V-planes-p')));
    await closer();
    const first = await above('V-planes~~-n');
    check('who comes closer reads the words on the edge: no aircraft and no number lies on them', first.over?.length === 0, first); // prettier-ignore
    // with something chosen there is a ring, which stays on the map
    await p.evaluate(() => S.choose('planes', S.viewData.planes.rows[0]));
    await until(p, () => S.map.getLayer('pin'));
    await p.evaluate(() => (S.select(null), S.map.jumpTo({ zoom: 2.5 })));
    check('far out they go again', await until(p, () => !S.map.getLayer('V-planes-p')));
    await closer();
    const again = await above('V-planes~~-n');
    check('nor when something was chosen before', again.over?.length === 0, again);
    const ring = await above('pin');
    check('and the ring around what is chosen lies above all of them', ring.over?.length === 0, ring);
    check('no errors on the way closer', !errs.length, errs);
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
