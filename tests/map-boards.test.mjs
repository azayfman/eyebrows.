// The boards under the map, the route planner first.
/* global S */ // the map, put on the page by start()
import { SLOW, checks, serve, browser, context, open, together } from './lib.mjs';
import { ioda } from './ioda.mjs';

const { check, done } = checks('map boards');
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }),
  sleep = ms => new Promise(r => setTimeout(r, ms));

/* A small made-up town: a straight road from A to B along latitude 40, and a detour to the north. */
const X = i => -100 + i / 1000,
  readers = [
    [40.0001, X(20), 90, 0, 0], // looks along the road
    [40.0001, X(40), -1, 0, 0], // nobody noted where it looks
    [40.0003, X(60), 0, 0, 0], // looks north, away from the road
    [41.0, X(50), 90, 0, 0], // far away
  ];
const alpr = JSON.stringify({
  id: 'alpr',
  updated: new Date().toISOString(),
  data: { brand: ['Flock'], op: ['City Police'], rows: readers },
});
/* Public cameras: a row of pictures along latitude 40, one of them with video, one with video further west, and two in parks. */
const cams = JSON.stringify({
    id: 'cams',
    updated: new Date().toISOString(),
    data: {
      by: ['City', 'State', 'Coast'],
      rows: [
        ...Array.from({ length: 14 }, (_, i) => [`Corner ${i}`, 40, -100 + i / 10, `https://cam.test/${i}.png`, 0]),
        ['Bridge', 40, -100.01, '', 1, 'https://cam.test/bridge.m3u8'],
        ['Pier', 45, -110.2, '', 2, 'https://cam.test/pier.m3u8'],
      ],
    },
  }),
  views = JSON.stringify({
    id: 'views',
    updated: new Date().toISOString(),
    data: {
      by: ['Parks'],
      rows: [
        ['Geyser', 44, -110, '', 0, 'abcdefghijk', 'https://park.test/geyser', 'Old Park'],
        ['Ended', 45, -110, '', 0, 'gonegonegon', 'https://park.test/ended', 'New Park'],
        ['Only its page', 44, -110, '', 0, '', 'https://park.test/page', 'Old Park'],
      ],
    },
  }),
  files = { 'data/alpr.json': alpr, 'data/cams.json': cams, 'data/views.json': views },
  PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const { base, close } = await serve(rel => files[rel]);
const br = await browser({ maps: true });
/* Google's polyline coding with six decimals, as Valhalla sends it */
const code = pts => {
  let a = 0,
    b = 0,
    s = '';
  const put = v => {
    v = v < 0 ? ~(v << 1) : v << 1;
    while (v >= 32) {
      s += String.fromCharCode((32 | (v & 31)) + 63);
      v >>= 5;
    }
    s += String.fromCharCode(v + 63);
  };
  for (const [x, y] of pts) {
    const la = Math.round(y * 1e6),
      lo = Math.round(x * 1e6);
    put(la - a);
    put(lo - b);
    a = la;
    b = lo;
  }
  return s;
};
const way = (pts, time) => ({
    legs: [
      {
        shape: code(pts),
        maneuvers: [
          { instruction: 'Drive east on County Road 7.', length: 9.9, begin_shape_index: 0 },
          { instruction: 'You have arrived at your destination.', length: 0, begin_shape_index: pts.length - 1 },
        ],
      },
    ],
    summary: { time, length: 10 },
  }),
  straight = [
    [X(0), 40],
    [X(50), 40],
    [X(100), 40],
  ],
  detour = [
    [X(0), 40],
    [X(10), 40.02],
    [X(90), 40.02],
    [X(100), 40],
  ];
const start = async (hash, answers, stored = {}, opts = {}) => {
  const ctx = await context(br, { answers, ...opts });
  await ctx.addInitScript(o => {
    for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
  }, stored);
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
  });
  return { ctx, ...s, board: s.p.locator('.board') };
};
const until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false,
  );
const says = (p, re, ms) => until(p, r => new RegExp(r).test(document.querySelector('.board').innerText), re.source, ms);
const go = async (board, a, b) => {
  await board.getByLabel('From').fill(a);
  await board.getByLabel('To').fill(b);
  await board.getByRole('button', { name: 'Find the quietest way' }).click();
};
const A = '40.0, -100.0',
  B = '40.0, -99.9';

const jobs = [
  /* the planner finds a way around, and says what it did */
  async () => {
    const asked = [];
    const { ctx, p, errs, board } = await start('#/map/surveillance', {
      'valhalla1.openstreetmap.de': url => {
        const q = JSON.parse(new URL(url).searchParams.get('json'));
        asked.push(q);
        return J({ trip: q.exclude_locations?.length > 1 ? way(detour, 900) : way(straight, 600) });
      },
      'photon.komoot.io': () =>
        J({
          features: [
            {
              properties: { name: 'Smalltown', state: 'Nebraska', country: 'United States', type: 'city' },
              geometry: { coordinates: [-100, 40] },
            },
            {
              properties: { name: 'Smalltown', state: 'Ohio', country: 'United States', type: 'city' },
              geometry: { coordinates: [-82, 40] },
            },
          ],
        }),
    });
    await go(board, 'Smalltown xq', B);
    check('the quietest way is found', await says(p, /0 readers[\s\S]*Quietest way/), await board.innerText());
    const t = await board.innerText();
    check(
      'readers that look at the road or at an unknown side count, others do not',
      /2 readers\s*Fastest way/.test(t) && /2 readers fewer than on the fastest way, for 5 min more/.test(t),
      t,
    );
    /* the answer is in sight, not somewhere under the edge of the board */
    const inSight = sel =>
      until(
        p,
        sel => {
          const box = document.querySelector('.board').getBoundingClientRect(),
            r = document.querySelector(sel)?.getBoundingClientRect();
          return r && r.top >= box.top && r.bottom <= Math.min(box.bottom, innerHeight);
        },
        sel,
      );
    check('the answer is in sight without scrolling', await inSight('.board .ways'));
    /* on to the app that leads one on the road */
    const href = name => board.getByRole('link', { name }).getAttribute('href'),
      google = new URL(await href(/Google Maps/)),
      apple = new URL(await href(/Apple Maps/)),
      north = l => l.length > 0 && l.every(x => +x.split(',')[0] > 40.0005);
    check(
      'other apps are led over the quiet way, not only to its end',
      north((google.searchParams.get('waypoints') || '').split('|')) && north(apple.searchParams.getAll('waypoint')),
      [google.href, apple.href],
    );
    const [file] = await Promise.all([p.waitForEvent('download'), board.getByRole('button', { name: /GPX/ }).click()]);
    check('the way can be saved as a file', /Smalltown.*\.gpx$/.test(file.suggestedFilename()), file.suggestedFilename());
    check('the turns are listed', /Drive east on County Road 7/.test(await board.locator('.turns').textContent()));
    /* the fastest way can be chosen, and the quiet one again */
    const drawn = () =>
        p.evaluate(async () => (await S.map.getSource('route-quiet').getData()).features[0].geometry.coordinates.length),
      tile = name => board.locator('.ways .tile', { hasText: name });
    check('the quietest way is the chosen one', (await tile('Quietest way').getAttribute('aria-pressed')) === 'true');
    await tile('Fastest way').click();
    check(
      'pressing the fastest way chooses it',
      (await tile('Fastest way').getAttribute('aria-pressed')) === 'true' && (await drawn()) === straight.length,
      await board.innerText(),
    );
    await tile('Quietest way').click();
    check('and the quietest way comes back', (await drawn()) === detour.length, await drawn());
    check('it says which places it used', /A: Smalltown/.test(t) && /Nebraska/.test(t), t);
    check('it offers the other places of that name', /Or:/.test(t) && /Ohio/.test(t), t);
    check('the router is told which spots to keep off', asked.at(-1).exclude_locations.length === 2, asked.at(-1));
    check('both ways are drawn', await p.evaluate(() => !!S.map.getSource('route-fast') && !!S.map.getSource('route-quiet')));
    await p.evaluate(() => (location.hash = '#/map/economy'));
    check(
      'the ways leave the map with the section',
      await until(p, () => S.module === 'economy' && !S.map.getSource('route-quiet') && !S.map.getSource('route-fast')),
    );
    check('no errors while planning', !errs.length, errs);
    await ctx.close();
  },
  /* when the clever router is down, that is said */
  async () => {
    const { ctx, p, board } = await start('#/map/surveillance', {
      'valhalla1.openstreetmap.de': () => ({ status: 503, body: '' }),
      'router.project-osrm.org': () => J({ routes: [{ geometry: { coordinates: straight }, duration: 700, distance: 9e3 }] }),
    });
    await go(board, A, B);
    check(
      'without the clever router it says that it could not look for a way around',
      await says(p, /did not answer, so only ready-made ways were compared/),
      await board.innerText(),
    );
    await ctx.close();
  },
  /* leaving while it is still looking */
  async () => {
    const { ctx, p, board } = await start('#/map/surveillance', {
      'valhalla1.openstreetmap.de': async () => {
        await sleep(2500);
        return J({ trip: way(straight, 600) });
      },
    });
    await until(p, () => S.map.getLayer('slot-line'));
    await go(board, A, B);
    await sleep(600);
    await p.evaluate(() => (location.hash = '#/map/economy'));
    await sleep(3000);
    check(
      'a search that ends after leaving draws nothing',
      await p.evaluate(() => !S.map.getSource('route-quiet') && Math.abs(S.map.getCenter().lng + 32) < 1),
      await p.evaluate(() => S.map.getCenter()),
    );
    await ctx.close();
  },
  /* a long drive with more readers than fit in one question */
  async () => {
    const { ctx, p } = await start('#/astro', {
      'valhalla1.openstreetmap.de': url => {
        const q = JSON.parse(new URL(url).searchParams.get('json')),
          [a, b] = q.locations;
        const pt = (lo, la) => [lo, la];
        return J({
          trip: q.exclude_locations?.length
            ? way(
                [pt(a.lon, a.lat), pt(a.lon + 0.002, 40.02), pt(b.lon - 0.002, 40.02), pt(b.lon, b.lat)],
                500 * Math.abs(b.lon - a.lon) + 60,
              )
            : way([pt(a.lon, a.lat), pt((a.lon + b.lon) / 2, 40), pt(b.lon, b.lat)], 400 * Math.abs(b.lon - a.lon)),
        });
      },
    });
    const r = await p.evaluate(async () => {
      const m = await import(new URL('js/map/route.js', document.baseURI).href),
        rows = Array.from({ length: 80 }, (_, i) => [40.0001, -100 + 0.02 + (i + (i > 39 ? 4 : 0)) * 0.02, -1, 0, 0]),
        x = await m.quietest([-100, 40], [-98, 40], rows, {});
      return { fast: x.fast.counted.length, quiet: x.quiet.counted.length, limited: x.limited };
    });
    check('a long drive is cut into parts and readers are steered around on each', r.fast === 80 && r.quiet < 20, r);
    await ctx.close();
  },
  /* searches and failures on the other boards */
  async () => {
    let kev = 503;
    const outage = {
      down: true, // the question about one country
      gone: '', // a signal that does not load
      answer: ioda([
        { cc: 'LS', source: 'ping-slash24', ago: 30, hours: 10, deep: 63, alarm: 23 },
        { cc: 'BI', ago: 100, hours: 50, deep: 6 },
        // back after an hour, but IODA's list lets it go on
        { cc: 'EG', source: 'ping-slash24', ago: 250, hours: 250, deep: 24, real: 1 },
        { cc: 'PR', source: 'merit-nt', ago: 50, hours: 50, deep: 80 },
        { cc: 'MC', source: 'gtr', ago: 400, hours: 5, deep: 40 },
        { cc: 'IR', source: 'ping-slash24', ago: 400, hours: 20, deep: 97, alarm: 40 },
        ...['IR', ...Array.from({ length: 24 }, (_, i) => 'Z' + String.fromCharCode(65 + i))].map((cc, i) => ({
          cc,
          ago: 240,
          hours: 240,
          deep: 1 + i / 2,
        })),
      ]),
    };
    const { ctx, p, errs, board } = await start('#/map/internet', {
      'searchcomplete/data.json': () =>
        J({
          data: {
            categories: [
              {
                suggestions: [
                  { label: 'AS13335', value: 'AS13335', description: 'CLOUDFLARENET' },
                  { label: 'AS14789', value: 'AS14789', description: 'CLOUDFLARENET' },
                ],
              },
            ],
          },
        }),
      'as-overview/data.json': () => J({ data: { holder: 'CLOUDFLARENET' } }),
      'announced-prefixes/data.json': () => J({ data: { prefixes: [{ prefix: '10.0.0.0/8' }, { prefix: '10.1.0.0/16' }] } }),
      'asn-neighbours/data.json': () => J({ data: { neighbours: [] } }),
      'api.worldbank.org': async url => {
        if (url.includes('/country/US')) await sleep(2200);
        return J([{}, [{ date: '2024', value: url.includes('/country/US') ? 11 : 77 }]]);
      },
      known_exploited: () =>
        kev === 503
          ? { status: 503, body: '' }
          : J({
              vulnerabilities: [
                { cveID: 'CVE-2026-1', vendorProject: 'Fortinet', product: 'X', vulnerabilityName: 'Y', dateAdded: '2026-12-01' },
              ],
            }),
      'ioda.inetintel': url => {
        if ((outage.down && /entityCode=/.test(url)) || (outage.gone && url.includes('datasource=' + outage.gone)))
          return { status: 500, body: '' };
        try {
          return J(outage.answer(url));
        } catch (e) {
          return { status: 400, body: JSON.stringify({ error: e.message }) };
        }
      },
    });
    check(
      'a part of a board that did not load is named',
      await says(p, /The list of past drops did not load/),
      await board.innerText(),
    );
    check(
      'drops say how deep they were and how long they lasted in the period',
      await says(p, /last 7 days\s*Lesotho\s*Very large, 63%, 10 h\s*Burundi\s*Medium, 6%, 50 h[\s\S]*background traffic.*Puerto Rico/),
      await board.innerText(),
    ); // prettier-ignore
    const long = await p.evaluate(() => [...document.querySelectorAll('.board .bars .b')].map(b => parseFloat(b.style.width)));
    check('and their bars go up in steps', long.join() === '100,50', long);
    check('a drop that was over long ago is not among them', !/Egypt\s*(Small|Medium|Large|Very)/.test(await board.innerText()));
    check(
      'what very many countries have at one moment is not in the list, and that is told',
      await says(p, /Left out: 25 countries that fell by 1 to 13% together with many others/),
      await board.innerText(),
    );
    outage.down = false;
    outage.gone = 'gtr';
    await board.getByRole('button', { name: '90 days' }).click();
    check(
      'nor among the drops of one country',
      await says(p, /Started[\s\S]*20 h[\s\S]*97%[\s\S]*Very large[\s\S]*Left out: 1 drop that many countries had/),
      await board.innerText(),
    );
    check(
      'a signal that did not load is named',
      await says(p, /Drops seen in Google traffic are missing: the signal did not load/),
      await board.innerText(),
    );
    await board.getByRole('button', { name: '1 year' }).click();
    check(
      'the signals of a year are asked for in parts',
      (await says(p, /Past drops here, last year/)) &&
        /Routes announced/.test(await board.innerText()) &&
        !/signals did not load/.test(await board.innerText()),
      await board.innerText(),
    );
    check(
      'a longer period says how far back all countries can be compared',
      await says(p, /anywhere, last 28 days\s*IODA lists/),
    );
    await board.getByRole('tab', { name: 'Censorship' }).click();
    await says(p, /No end given/);
    const began = await p.evaluate(() =>
      [...document.querySelectorAll('.board tbody tr')].map(r => Date.parse(r.cells[0].textContent + ' UTC')),
    );
    check(
      'censorship cases: the one that began last comes first, and it is said of when it is',
      began.length > 20 && began.every((t, i) => !i || t <= began[i - 1]) && (await says(p, /The newest case began on \d/)),
      began.slice(0, 5),
    );
    check('a case without an end is not called open', !/\bOpen\b/.test(await board.innerText()));
    await board.getByRole('tab', { name: 'Networks' }).click();
    await board.locator('form input').fill('Cloudflare');
    await board.getByRole('button', { name: 'Look up' }).click();
    check('a network can be found by its name', await says(p, /AS14789/), await board.innerText());
    await board.locator('tr', { hasText: 'AS13335' }).click();
    check(
      'and opened from the list, with its addresses counted once',
      await says(p, /AS13335 +CLOUDFLARENET[\s\S]*16\.8M/),
      await board.innerText(),
    );

    await board.getByRole('tab', { name: 'Who is online' }).click();
    await until(p, () => document.querySelector('.board select'));
    await p.evaluate(() => {
      const s = document.querySelector('.board select');
      s.value = 'FR';
      s.dispatchEvent(new Event('change'));
    });
    await says(p, /77%/);
    await sleep(2300);
    check(
      'a slow answer for the country before does not replace the newer one',
      /77%/.test(await board.innerText()),
      await board.innerText(),
    );

    await board.getByRole('tab', { name: 'Devices' }).click();
    await board.getByRole('tab', { name: 'Security flaws' }).click();
    check(
      'a list that fails says so, with a way to try again',
      await says(p, /fault right now[\s\S]*Try again/),
      await board.innerText(),
    );
    kev = 200;
    await board.getByRole('button', { name: 'Try again' }).click();
    check('and Try again works', await says(p, /Fortinet/), await board.innerText());
    check('no errors on the internet boards', !errs.length, errs);
    await ctx.close();
  },
  async () => {
    const { ctx, p, errs, board } = await start('#/map/surveillance', {}, {}, { viewport: { width: 1000, height: 700 } });
    await board.getByRole('tab', { name: 'Police forces' }).click();
    await until(p, () => document.querySelector('.board table'));
    await board.locator('form input').fill('Texas');
    await board.getByRole('button', { name: 'Search' }).click();
    const n = await p.evaluate(() => +document.querySelector('.board .note').textContent.replace(/\D/g, ''));
    check('states are found by their name', n > 300, n);
    // a row whose place is not known still opens
    await p.evaluate(() => S.select({ title: 'Without a place', facts: [] }));
    check('something without a place still shows its details', (await p.locator('.seltitle').innerText()) === 'Without a place');
    await p.locator('.maplibregl-canvas').focus();
    const mark = await p.evaluate(() => {
      const m = S.map.project(S.map.getCenter()),
        c = document.querySelector('.cross').style;
      return [parseFloat(c.left) - m.x, parseFloat(c.top) - m.y, S.map.getContainer().clientHeight / 2 - m.y];
    });
    check(
      'the mark for the keyboard is at the real middle, also with a board open',
      Math.abs(mark[0]) < 1 && Math.abs(mark[1]) < 1 && mark[2] > 40,
      mark,
    );
    await board.getByRole('button', { name: 'Full screen' }).click();
    await board.locator('tbody tr td').first().click();
    check(
      'a row chosen on a full-size board brings the map back',
      !(await p.evaluate(() => document.querySelector('.board').classList.contains('full'))),
    );
    check('no errors on the surveillance boards', !errs.length, errs);
    await ctx.close();
  },
  /* the wall of public cameras */
  async () => {
    const asked = [],
      { ctx, p, errs, board } = await start(
        '#/map/surveillance',
        {
          'cam.test': u => (
            asked.push(u),
            u.includes('.png') ? { status: 200, contentType: 'image/png', body: PNG } : { status: 410, body: '' }
          ),
          // stands in for YouTube's player: once asked to listen it says what it plays
          'youtube-nocookie': u => ({
            status: 200,
            contentType: 'text/html',
            body: `<script>onmessage = e => e.source.postMessage(JSON.stringify(${JSON.stringify(
              u.includes('gonegonegon')
                ? { event: 'onError', info: 150 }
                : { event: 'infoDelivery', info: { videoData: { author: 'Park', isLive: true } } },
            )}), '*')</script>`,
          }),
        },
        {},
        { viewport: { width: 1000, height: 700 } },
      ),
      names = () => board.locator('.tile .t').allInnerTexts(),
      /* The mix puts places in daylight first, so these checks say what time it is, in UTC on a day in June */
      mixAt = async (...time) => {
        await p.evaluate(t => {
          window.realNow ||= Date.now;
          Date.now = () => Date.UTC(2026, 5, 21, ...t);
        }, time);
        await board.getByRole('tab', { name: 'Plan a route' }).click();
        await board.getByRole('tab', { name: 'Watch cameras' }).click();
        await until(p, () => document.querySelectorAll('.wall .tile').length);
        await p.evaluate(() => (Date.now = window.realNow));
        return names();
      };
    // the sun is up at the corners and the bridge, and not yet at the pier further west
    const dawn = await mixAt(11, 45);
    check(
      'cameras: places in daylight come before places in the dark',
      /^Corner/.test(dawn[0]) && dawn[1] === 'Bridge' && dawn[2] === 'Pier',
      dawn,
    );
    const mixed = await mixAt(19);
    check(
      'cameras: from far out there is a mix, one of each owner in turn, those with a picture first',
      mixed.length === 12 &&
        /^Corner/.test(mixed[0]) &&
        mixed.slice(1, 3).sort().join() === 'Bridge,Pier' &&
        mixed.slice(3).every(n => /^Corner/.test(n)),
      mixed,
    );
    await board.getByRole('button', { name: 'Show more' }).click();
    const last = (await names()).slice(-2).sort().join();
    check('cameras: those that only YouTube shows have no picture before they are pressed, so they come last', last === 'Ended,Geyser', last); // prettier-ignore
    check('cameras: one that can only be watched on its own page is not on the wall', !mixed.includes('Only its page'));
    await p.evaluate(() => S.map.jumpTo({ center: [-100, 40], zoom: 9 }));
    await until(p, () => /^Corner 0/.test(document.querySelector('.wall .t')?.innerText));
    const near = await names();
    check('cameras: from close up the nearest come first', near.slice(0, 4).join() === 'Corner 0,Bridge,Corner 1,Corner 2', near);
    const miles = us =>
        p.evaluate(async us => (await import(new URL('js/core/units.js', document.baseURI).href)).setUnits(us), us),
      far = () => p.locator('.wall .tile .s').allInnerTexts(),
      km = await far();
    await miles(true);
    const mi = await far();
    await miles(false);
    check(
      'cameras: how far away they are follows the choice of miles at once',
      km.length > 3 && km.some(t => / km away/.test(t)) && mi.some(t => / mi away/.test(t)) && !mi.some(t => /\d k?m\b/.test(t)),
      [km, mi],
    );
    const first = board.locator('.wall .tile').first();
    check(
      'cameras: the picture of a camera can be opened from its tile',
      /^https:/.test(await first.getByRole('link', { name: 'Open the picture: Corner 0' }).getAttribute('href')),
    );
    await first.getByRole('button', { name: 'Save to case' }).click();
    await until(p, () => /Saved/.test(document.querySelector('.wall .tile').innerText));
    const saved = await p.evaluate(async () => {
      const { M, sources } = await import(new URL('js/inv/model.js', document.baseURI).href);
      return M.c.nodes.map(n => [n.label, sources(n), n.lat, n.lon]).join();
    });
    check('cameras: and a camera can be saved to the case from there', saved === 'Corner 0,City,40,-100', saved);
    await board.getByRole('button', { name: 'Show more' }).click();
    check(
      'cameras: Show more adds the rest and goes away',
      (await names()).length === 18 && !(await board.getByRole('button', { name: 'Show more' }).count()),
    );
    await board.getByRole('button', { name: 'Watch live: Bridge' }).click();
    await until(p, () => /video is not coming/.test(document.querySelector('.wall').innerText), null, 40000);
    check(
      'cameras: a stream that does not answer says so and can be tried again',
      asked.some(u => u.includes('bridge.m3u8')) &&
        (await board.getByRole('button', { name: 'Watch live: Bridge' }).count()) === 1,
      asked.filter(u => u.includes('m3u8')),
    );
    await board.getByRole('searchbox').fill('old park');
    await until(p, () => document.querySelectorAll('.wall .tile').length === 1);
    await board.getByRole('button', { name: 'Watch the video: Geyser' }).click();
    const frame = await board
      .locator('.wall iframe')
      .evaluate(f => [f.src.startsWith('https://www.youtube-nocookie.com/embed/abcdefghijk?'), f.referrerPolicy]);
    check(
      'cameras: a video of a park is only loaded after pressing the button',
      frame.join() === 'true,strict-origin-when-cross-origin',
      frame,
    );
    check(
      'cameras: YouTube says that it is live',
      await until(p, () => /Live, shown by YouTube/.test(document.querySelector('.wall').innerText)),
    );
    await p.evaluate(() => S.map.jumpTo({ center: [-101, 40], zoom: 9 }));
    await until(p, () =>
      [...document.querySelectorAll('.board button')].some(b => /near the map/.test(b.innerText) && b.checkVisibility()),
    );
    check('cameras: moving the map does not stop a video that is playing', (await board.locator('.wall iframe').count()) === 1);
    await board.getByRole('button', { name: 'Stop the video: Geyser' }).click();
    check('cameras: Stop ends it', !(await board.locator('.wall iframe').count()));
    await board.getByRole('searchbox').fill('new park');
    await board.getByRole('button', { name: 'Watch the video: Ended' }).click();
    check(
      'cameras: a video that YouTube no longer has is said to be gone and not offered again',
      (await until(p, () => /no longer there/.test(document.querySelector('.wall').innerText))) &&
        !(await board.getByRole('button', { name: 'Watch the video: Ended' }).count()),
      await board.innerText(),
    );
    await board.getByRole('searchbox').fill('park');
    await until(p, () => /Geyser/.test(document.querySelector('.wall').innerText));
    check('cameras: nor does it take up room later', (await names()).join() === 'Geyser', await names());
    await board.locator('.tile .item').first().click();
    check('cameras: the name shows it on the map', (await p.locator('.seltitle').innerText()) === 'Geyser');
    await p.locator('.panel:has(.seltitle)').getByRole('button', { name: 'Watch the video: Geyser' }).click();
    await until(p, () => document.querySelector('.selvideo'));
    await p.getByRole('button', { name: 'Close', exact: true }).click();
    check('cameras: Close ends the video', !(await p.locator('.selvideo').count()));
    check('no errors on the camera wall', !errs.length, errs);
    await ctx.close();
  },
];
await together(jobs, e => check('a test ran to its end', false, e.message.slice(0, 400)));
await br.close();
close();
done();
