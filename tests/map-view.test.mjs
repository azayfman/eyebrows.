/* global S, L */ // the map and its layers, put on the page by start()
// The map screen itself: what is on it, what the panels say, and that nothing is left behind.
import fs from 'node:fs/promises';
import path from 'node:path';
import { SLOW, checks, serve, browser, context, open, phone, root, together } from './lib.mjs';

const { check, done } = checks('map view');
/* As the published site will be: with a small file of counts beside the large list of plate readers. */
const gets = [],
  grid = { id: 'alprgrid', updated: '2026-12-30T00:00:00Z', data: { total: 9, rows: [[33.75, -84.35, 9, 5]] } };
const { base, close } = await serve(async rel => {
  gets.push(rel);
  // these pieces exist only where the data script has run, so the test leaves them out everywhere
  if (rel.startsWith('data/cells/')) throw new Error('missing on purpose');
  if (rel === 'data/alprgrid.json') return JSON.stringify(grid);
  if (rel === 'data/milair.json')
    return JSON.stringify({
      updated: new Date(Date.now() - 72e5).toISOString(),
      source: 'adsb.lol',
      note: 'Many fly without.',
      hidden: 43,
      data: [
        ['a1', 'RCH1', '05-5140', 'C30J', 10, 10, 25000, 300, 90],
        ['a2', 'RCH2', '', 'H60', 14, 16, 0, 4, 45],
      ],
    });
  if (rel === 'data/manifest.json')
    return JSON.stringify({ ...JSON.parse(await fs.readFile(path.join(root, rel))), alprgrid: { updated: grid.updated } });
});
const br = await browser({ maps: true });
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }),
  sleep = ms => new Promise(r => setTimeout(r, ms)),
  now = Date.now();
const quake = (id, lat, lon, mag = 5) => ({
  id,
  properties: { mag, place: 'place ' + id, time: now - 36e5, url: 'https://earthquake.usgs.gov/x', tsunami: 0 },
  geometry: { type: 'Point', coordinates: [lon, lat, 10] },
});
let quakes = [quake('a', 10, 10), quake('b', 10, 10), quake('c', 40, 60)],
  quakesDown = false,
  pictures = 0;
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const answers = {
  'earthquake.usgs.gov': () => (quakesDown ? { status: 503, body: '' } : J({ features: quakes })),
  'open-meteo.com': async () => {
    await sleep(1500);
    return { status: 503, body: '' };
  },
  'api.worldbank.org': async url => {
    // population answers late, income at once
    if (url.includes('POP')) await sleep(1800);
    const v = url.includes('POP') ? 1e6 : 100;
    return J([
      { page: 1 },
      ['FR', 'DE', 'ES', 'IT', 'PL', 'SE', 'NO'].map((id, i) => ({
        country: { id },
        countryiso3code: 'X',
        date: '2024',
        value: v * (i + 1),
      })),
    ]);
  },
  'cam.test': () => (pictures++, { status: 200, contentType: 'image/png', body: PNG }),
};
/* A minute of silence, as a radio station would send it. */
const silence = (() => {
  const n = 480e3,
    b = Buffer.alloc(44 + n, 128);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); // plain samples
  b.writeUInt16LE(1, 22); // one channel
  b.writeUInt32LE(8000, 24); // samples a second
  b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32); // one byte a sample
  b.writeUInt16LE(8, 34);
  b.write('data', 36);
  b.writeUInt32LE(n, 40);
  return b;
})();
/* A map tile of the kind Panoramax makes, with one photo in its middle. */
const photoTile = (() => {
  const vi = n => (n > 127 ? [(n % 128) + 128, ...vi(Math.floor(n / 128))] : [n]),
    f = (id, v) => (typeof v === 'number' ? [...vi(id * 8), ...vi(v)] : [...vi(id * 8 + 2), ...vi(v.length), ...v]),
    text = t => [...Buffer.from(t)],
    props = Object.entries({ id: 'aaa-1', type: 'equirectangular', ts: '2025-06-01 07:42:17.9+00' }),
    feature = [
      ...f(
        2,
        props.flatMap((_, i) => [i, i]),
      ),
      ...f(3, 1),
      ...f(4, [9, ...vi(4096), ...vi(4096)]),
    ];
  return Buffer.from(
    f(3, [
      ...f(15, 2),
      ...f(1, text('pictures')),
      ...f(2, feature),
      ...props.flatMap(([k]) => f(3, text(k))),
      ...props.flatMap(([, v]) => f(4, f(1, text(v)))),
      ...f(5, 4096),
    ]),
  );
})();
const station = (stationuuid, geo_long, host = stationuuid) => ({
  stationuuid,
  name: 'Radio ' + stationuuid,
  url_resolved: `https://${host}.radio.test/live`,
  countrycode: 'FR',
  codec: 'MP3',
  geo_lat: 47,
  geo_long,
});
const heard = []; // what was asked of the stations and of their list
/* Waits until f gives something true inside the page. */
const until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false,
  );
const start = async (hash, opts = {}) => {
  const ctx = await context(br, { answers, ...opts });
  await ctx.addInitScript(o => {
    for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
  }, opts.stored || {});
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
    window.L = await import(new URL('js/map/layers.js', document.baseURI).href);
  });
  return { ctx, ...s };
};
const quiet = {
  'on.world': ['quakes'],
  'on.internet': [],
  'on.economy': [],
  'on.earth': [],
  camera: { center: [10, 10], zoom: 4, pitch: 0, bearing: 0 },
};

const jobs = [
  /* a copy of the military aircraft: where they were, not where they are */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', {
      stored: { ...quiet, 'on.world': ['mil'], camera: { ...quiet.camera, zoom: 3 } },
    });
    check('aircraft from a copy are drawn', await until(p, () => S.data.mil?.n && S.map.getLayer('L-mil-p')));
    const row = i => p.evaluate(i => S.choose('mil', S.data.mil.rows[i]), i),
      circle = () =>
        p.evaluate(() =>
          S.map
            .getSource('reach')
            ?.serialize()
            .data.features.map(f => f.geometry.coordinates[0]),
        );
    check('and fainter than live ones', (await p.evaluate(() => S.map.getPaintProperty('L-mil-p', 'icon-opacity'))) === 0.5);
    await row(0);
    const ring = (await circle())?.[0];
    check(
      'a circle shows how far a chosen one can be by now: 300 knots for two hours',
      ring?.length === 73 && Math.abs(Math.max(...ring.map(c => c[1])) - 20) < 0.2,
      ring,
    );
    check('the panel says when it was there', /Was here\s+\d.*2 h ago/.test(await p.locator('.side.r').innerText()));
    if (process.env.PICTURES) await p.screenshot({ path: process.env.PICTURES + '/mil.png' });
    await row(1);
    check('one on the ground has none', (await circle())?.length === 0, await circle());
    await row(0);
    await p.keyboard.press('Escape');
    check(
      'the circle goes when nothing is chosen',
      await until(p, () => !S.map.getSource('reach').serialize().data.features.length),
    );
    check('aircraft: no errors on the page', !errs.length, errs);
    await ctx.close();
  },
  /* refreshing, keyboard, lists */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { stored: quiet });
    check(
      'earthquakes are drawn',
      await until(
        p,
        () =>
          S.data.quakes?.n === 3 &&
          S.map.getLayer('L-quakes-p') &&
          S.map.queryRenderedFeatures({ layers: ['L-quakes-p'] }).length > 1,
      ),
    );
    await p.locator('.maplibregl-canvas').focus();
    await p.keyboard.press('Enter');
    check(
      'Enter tells what is in the middle of the map',
      await until(p, () => /place a|place b/.test(document.querySelector('.seltitle')?.textContent)),
    );
    check('things on top of each other can all be reached', await until(p, () => document.querySelector('.atspot button')));
    const first = await p.locator('.seltitle').innerText();
    await p.locator('.atspot button').first().click();
    check('the other one at the spot opens', (await p.locator('.seltitle').innerText()) !== first);
    const said = () => p.locator('.mapview > [aria-live]').innerText();
    check('a selection is announced', /Selected: M 5\.0/.test(await said()), await said());
    await p.locator('.maplibregl-canvas').focus();
    await p.evaluate(() => S.map.panBy([1, 0], { animate: false }));
    await p.keyboard.press('Enter');
    await p.waitForTimeout(600);
    check('and not talked over by the map that has just stopped', /Selected: /.test(await said()), await said());
    await p.locator('.maplibregl-canvas').focus();
    await p.keyboard.press('n');
    check(
      'N lists what is nearest and moves there',
      await until(p, () => document.activeElement?.closest('.item')?.textContent.includes('from the middle')),
    );
    await p.keyboard.press('Enter');
    check('an item of the list opens with the keyboard', /place [ab]/.test(await p.locator('.seltitle').innerText()));

    // a refresh that fails leaves the old points, and says so
    quakesDown = true;
    await p.evaluate(async () => {
      const { recheck } = await import(new URL('js/core/net.js', document.baseURI).href);
      recheck?.();
      const real = Date.now;
      Date.now = () => real() + 11 * 6e4;
    });
    check(
      'a failed refresh is told, and the old points stay',
      (await until(p, () => /Could not refresh/.test(document.querySelector('.side.l').textContent), null, 15000)) &&
        (await p.evaluate(() => S.data.quakes.n === 3 && !!S.map.getSource('L-quakes'))),
      await p.locator('.side.l').innerText(),
    );
    quakesDown = false;

    // failed lists of the news panel are named
    check(
      'sources missing from News and alerts are named',
      await until(p, () => /Did not load, so missing.*GDACS/.test(document.querySelector('.side.r').textContent)),
    );
    check('no errors while working with the map', !errs.length, errs);
    await ctx.close();
  },
  /* country colours: newest choice wins, legend, turning off */
  async () => {
    const { ctx, p, errs } = await start('#/map/economy', { stored: { ...quiet, 'measure.economy': 'SP.POP.TOTL' } });
    await until(p, () => document.querySelector('.side.l select'));
    await p.evaluate(() => {
      const s = document.querySelector('.side.l select');
      s.value = 'NY.GDP.PCAP.CD';
      s.dispatchEvent(new Event('change'));
    });
    await until(p, () => S.choro);
    await sleep(2300);
    await p.locator('.legendbox.folded .keystrip').click(); // on a map of this size only a strip of it is shown
    const leg = await p.locator('.legendbox').innerText();
    check(
      'a slow answer does not replace a newer choice',
      /Economic output per person \(GDP\)/.test(leg) && (await p.evaluate(() => S.choro.M.id)) === 'NY.GDP.PCAP.CD',
      leg,
    );
    check(
      'the legend gives the limits of each colour and the year',
      /Under \$/.test(leg) && /or more/.test(leg) && /Figures of 2024/.test(leg),
      leg,
    );
    await p.locator('.side.l').getByRole('button', { name: 'Hide all', exact: true }).click();
    check(
      'Hide all takes the country colours away too',
      await until(p, () => !S.map.getLayer('choro') && document.querySelector('.legendbox').hidden),
    );
    check('no errors with country colours', !errs.length, errs);
    await ctx.close();
  },
  /* changing screens quickly */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', {
      stored: { ...quiet, 'on.internet': ['cables'], 'on.earth': ['volc'] },
    });
    await p.evaluate(() => {
      location.hash = '#/map/internet';
      setTimeout(() => (location.hash = '#/map/earth'), 60);
    });
    check('the newest section loads its layers', await until(p, () => S.module === 'earth' && S.map.getSource('L-volc')));
    await sleep(1200);
    check(
      'layers of the sections passed through do not stay',
      await p.evaluate(() => !S.map.getSource('L-cables') && !S.map.getSource('L-quakes')),
      await p.evaluate(() => Object.keys(S.map.getStyle().sources)),
    );
    await p.evaluate(() => (location.hash = '#/map/internet'));
    await until(p, () => S.map.getSource('L-cables'));
    await p.evaluate(() => (location.hash = '#/map/earth'));
    check('going back brings the layers back', await until(p, () => S.map.getSource('L-volc') && !S.map.getSource('L-cables')));

    // a layer with an unchanged picture is not drawn again
    const n = await p.evaluate(async () => {
      const real = L.LAYERS.rain.load;
      let loads = 0,
        made = 0;
      L.LAYERS.rain.load = async () => (
        loads++,
        {
          type: 'raster',
          n: 1,
          tiles: ['https://x.test/{z}/{x}/{y}.png'],
          frame: 'same',
          opacity: 1,
          maxzoom: 7,
          mode: 'live',
          updated: Date.now(),
        }
      );
      const add = S.map.addSource.bind(S.map);
      S.map.addSource = (id, s) => (id === 'L-rain' && made++, add(id, s));
      await S.redraw('rain');
      await S.redraw('rain');
      await S.redraw('rain');
      L.LAYERS.rain.load = real;
      return [loads, made];
    });
    check('an unchanged radar picture is not drawn again', n[0] === 3 && n[1] === 1, n);
    check('no errors while changing sections', !errs.length, errs);
    await ctx.close();
  },
  /* kilometres or miles, chosen anew while the map is open */
  async () => {
    const far = J({
      features: quakes.map(q => ({ ...q, properties: { ...q.properties, place: '144 km S of ' + q.properties.place } })),
    });
    const { ctx, p, errs } = await start('#/map/world', { stored: quiet, answers: { ...answers, 'earthquake.usgs.gov': far } }),
      scale = () => p.textContent('.maplibregl-ctrl-scale'),
      card = () => p.textContent('.panel:has(.seltitle)');
    await until(p, () => S.data.quakes);
    await p.evaluate(() => S.choose('quakes', S.data.quakes.rows[2]));
    await until(p, () => /Depth/.test(document.querySelector('.panel:has(.seltitle)')?.textContent));
    const was = [await scale(), await card()],
      // the list is fetched first, and drawn anew a moment after the units were chosen
      news = async unit => {
        const box = p.locator('.panel', { has: p.getByRole('heading', { name: 'News and alerts' }) }),
          fits = new RegExp(` [\\d.]+ ${unit} [NSEW]`);
        for (let i = 0; i < 250 && !fits.test(await box.innerText()); i++) await sleep(100);
        return box.innerText();
      };
    const list = [await news('km')];
    check('a map in kilometres', /\sk?m$/.test(was[0]) && /10 km/.test(was[1]), was);
    await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(true));
    const is = [await scale(), await card()];
    list.push(await news('mi'));
    check('the news do so as well', / \d+ km [NSEW]/.test(list[0]) && / [\d.]+ mi [NSEW]/.test(list[1]) && !/ \d+ km [NSEW]/.test(list[1]), list); // prettier-ignore
    check('the scale bar and what is selected change to miles at once', /\s(mi|ft)$/.test(is[0]) && /6\.2 mi/.test(is[1]), is);
    await p.getByRole('button', { name: 'Measure distance and area' }).click();
    for (const x of [600, 700]) await p.locator('.maplibregl-canvas').click({ position: { x, y: 400 } });
    check(
      'the ruler measures in miles',
      await until(p, () => / mi$/.test(document.querySelector('.measurebox .big')?.textContent)),
    );
    await p.evaluate(async () => (await import('./js/core/units.js')).setUnits(false));
    check('and in kilometres again', / km$/.test(await p.textContent('.measurebox .big')));
    check('no errors when the units change', !errs.length, errs);
    await ctx.close();
  },
  /* cameras, measuring, printing */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { stored: quiet });
    await until(p, () => S.data.quakes);
    await p.evaluate(() => {
      const real = Date.now;
      window.ahead = 0;
      Date.now = () => real() + window.ahead;
      S.select({ title: 'Cam', img: 'https://cam.test/a.png', liveImg: true, pace: 20 }, [10, 10]);
    });
    await until(p, () => document.querySelector('.camimg')?.naturalWidth);
    const n1 = pictures;
    await p.evaluate(() => (window.ahead += 25e3));
    for (let i = 0; i < 200 && pictures === n1; i++) await sleep(100); // it looks every few seconds
    const n2 = pictures;
    check('a camera picture is refreshed while it is on screen', n2 > n1, [n1, n2]);
    await p.evaluate(() => (location.hash = '#/astro'));
    await until(p, () => !document.querySelector('.mapview'));
    await p.evaluate(() => (window.ahead += 60e3));
    await sleep(5600);
    check('and not after leaving the map', pictures === n2, [n2, pictures]);
    await p.evaluate(() => (location.hash = '#/map/world'));
    await until(p, () => document.querySelector('.mapview'));
    await p.getByRole('button', { name: 'Close', exact: true }).click();
    const n3 = pictures; // coming back to the map may have asked for one more
    await p.evaluate(() => (window.ahead += 60e3));
    await sleep(5600);
    check('nor after the selection is cleared', pictures === n3, [n3, pictures]);

    const map = p.locator('.maplibregl-canvas');
    await p.getByRole('button', { name: 'Measure distance and area' }).click();
    for (const [x, y] of [
      [600, 300],
      [700, 300],
      [700, 400],
    ])
      await map.click({ position: { x, y } });
    const box = p.locator('.measurebox');
    check(
      'measuring gives a length and an area',
      /km/.test(await box.innerText()) && /Area inside/.test(await box.innerText()),
      await box.innerText(),
    );
    const three = await box.innerText();
    await box.getByRole('button', { name: 'Undo' }).click();
    check('Undo takes back one point', !/Area inside/.test(await box.innerText()) && (await box.innerText()) !== three);
    await map.press('Enter');
    check('measuring works with the keyboard', /Area inside/.test(await box.innerText()));
    await box.getByRole('button', { name: 'Done' }).click();
    check(
      'measuring leaves nothing on the map',
      await p.evaluate(() => !S.map.getSource('measure')._data?.features?.length && document.querySelector('.measurebox').hidden),
    );

    // paper gets a picture of the map
    const paper = await p.evaluate(() => {
      dispatchEvent(new Event('beforeprint'));
      const c = document.querySelector('.paper');
      if (!c) return null;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let lit = 0;
      for (let i = 3; i < d.length; i += 400) if (d[i]) lit++;
      dispatchEvent(new Event('afterprint'));
      return [lit, !!document.querySelector('.paper')];
    });
    check('the map is there on paper', paper?.[0] > 100 && !paper[1], paper);
    check('no errors with cameras and measuring', !errs.length, errs);
    await ctx.close();
  },
  /* big files wait, moving things are followed, missing pieces are told */
  async () => {
    const { ctx, p, errs } = await start('#/map/surveillance', { stored: { ...quiet, 'on.surveillance': ['alpr', 'cells'] } });
    const row = name => p.locator('.lay', { hasText: name }).innerText();
    check('far away, counts of plate readers are enough', await until(p, () => S.data.alpr?.total === 9));
    check('the large list is not fetched for that', !gets.includes('data/alpr.json'));
    await p.evaluate(() => S.map.jumpTo({ center: [-84.4, 33.75], zoom: 12.2 }));
    check(
      'from close up each reader is there',
      await until(p, () => S.viewData.alpr?.n > 1000),
      gets.filter(g => /alpr/.test(g)),
    );
    const readers = await row(/^License plate readers/);
    check('a count for the whole world does not say "here"', /\d{3},\d{3}/.test(readers) && !/\d here/.test(readers), readers);
    await until(p, () => S.state.cells?.viewErr);
    const cells = await row(/^Phone cells/);
    check(
      'a missing piece of the map is told and not taken for an empty place',
      /failed/.test(cells) && /not on this site/.test(cells),
      cells,
    );
    const near = await p.evaluate(async () => {
      const made = L.points(
        [[1, 1]],
        r => r[0],
        r => r[1],
        () => ({ title: 'Far' }),
        { whole: false },
      );
      let asked = 0;
      Object.assign(L.LAYERS.surv.view, {
        from: 5,
        load: async b => (asked++, { ...made, box: [b.getSouth() - 1, b.getWest() - 1, b.getNorth() + 1, b.getEast() + 1] }),
      });
      S.redraw('surv');
      await new Promise(r => setTimeout(r, 500));
      S.map.panBy([40, 0], { duration: 0 });
      await new Promise(r => setTimeout(r, 1300));
      return asked;
    });
    check('a small move does not ask OpenStreetMap again', near === 1, near);
    /* the map leans, so the box around the view holds much more than one sees */
    await p.evaluate(async () => {
      Object.assign(L.LAYERS.surv.view, {
        from: 5,
        load: async b => {
          const at = (a, z, i) => a + ((z - a) * (i + 0.5)) / 40,
            rows = Array.from({ length: 1600 }, (_, i) => [
              at(b.getSouth(), b.getNorth(), i % 40),
              at(b.getWest(), b.getEast(), Math.floor(i / 40)),
            ]);
          return {
            ...L.points(
              rows,
              r => r[0],
              r => r[1],
              () => ({ title: 'One' }),
            ),
            total: 3200, // two at each place
            many: l => l.length * 2,
          };
        },
      });
      S.viewData.surv.box = null; // so that the part in view is asked for again
      S.map.jumpTo({ pitch: 60, zoom: 14 });
    });
    const sameNumber = () =>
      until(p, () => {
        const of = (q, k) =>
            [...document.querySelectorAll(q)].find(e => /Security cameras/.test(e.textContent))?.querySelector(k),
          n = ['.pill', '.lay', '.side.r .row.nowrap'].map(
            (q, i) => +of(q, ['.c', '.c', 'b'][i])?.textContent.replace(/\D/g, ''),
          );
        window.told = n.join();
        return S.viewData.surv?.n === 1600 && n[0] > 0 && n[0] < 3200 && n[1] === n[0] && n[2] === n[0];
      });
    check('the button, the list and the panel count what is in view, not the box around it', await sameNumber(), await p.evaluate(() => window.told)); // prettier-ignore
    const first = await p.evaluate(() => window.told);
    await p.evaluate(() => {
      S.viewData.surv.whole = false;
      S.viewData.surv.box = [-90, -360, 90, 360]; // nothing new is loaded, so only the counting can change it
      S.map.jumpTo({ zoom: 15.5 });
    });
    check(
      'and they count again after every move',
      await until(
        p,
        was => {
          const c = [...document.querySelectorAll('.pill')].find(e => /Security cameras/.test(e.textContent)).querySelector('.c');
          return +c.textContent.replace(/\D/g, '') < +was.split(',')[0];
        },
        first,
      ),
      first,
    );

    const moved = await p.evaluate(async () => {
      let lat = 10;
      L.LAYERS.sats.load = async () => ({
        ...L.points(
          [['ISS']],
          () => lat,
          () => 20,
          () => ({ title: 'ISS', sub: 'at ' + lat }),
          { mode: 'live', updated: Date.now() },
        ),
        id: () => 25544,
        moves: true,
      });
      await S.redraw('sats');
      const pin = () => S.map.getSource('pin')?.serialize().data.features[0]?.geometry.coordinates[1];
      S.select({ title: 'ISS', sub: 'at 10' }, [20, 10], { from: { layer: 'sats', key: 25544 } });
      await new Promise(r => setTimeout(r, 50));
      const a = pin();
      lat = 14;
      await S.redraw('sats');
      await new Promise(r => setTimeout(r, 50));
      return [a, pin(), document.querySelector('.seltitle + .note').textContent];
    });
    check('the ring stays with a satellite that moves', moved.join() === '10,14,at 14', moved);
    check('live aircraft say what they need', /Needs a relay/.test(await p.evaluate(() => L.LAYERS.planes.needs())));
    check('no errors close up', !errs.length, errs);
    await ctx.close();
  },
  /* radio: sound only after a press, one station at a time, on in every part of the app until it is stopped */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', {
      stored: { ...quiet, 'on.world': ['radio'], camera: { center: [2, 47], zoom: 8, pitch: 0, bearing: 0 } },
      answers: {
        ...answers,
        'radio-browser.info/json/servers': () => J([{ name: 'de1.api.radio-browser.info' }]),
        'json/stations/search': () => J([station('one', 2), station('two', 2.3), station('mute', 1.7)]),
        'json/url/': url => (heard.push(url.split('/').at(-1)), J({ ok: true })),
        'mute.radio.test': () => (heard.push('try mute'), { status: 503, body: '' }),
        'radio.test': url => (
          heard.push('try ' + new URL(url).host[0]),
          { status: 200, contentType: 'audio/wav', body: silence }
        ),
      },
    });
    check('stations are drawn', await until(p, () => S.viewData.radio?.n === 3 && S.map.getLayer('V-radio-p')));
    // what the browser says when a sound breaks off, for the message of a check that fails
    await p.evaluate(() => addEventListener('error', e => e.target.error && (window.broke = e.target.error.message), true));
    const pick = i => p.evaluate(i => S.choose('radio', S.viewData.radio.rows[i]), i),
      listen = () => p.locator('.radio .btn', { hasText: 'Listen' }).click(),
      says = t => until(p, t => document.querySelector('.radio p')?.textContent.includes(t), t),
      off = () => p.evaluate(() => window.A.paused && !window.A.getAttribute('src'));
    await pick(0);
    await sleep(300);
    check('nothing is played or asked before the reader wants it', !heard.length && !(await p.locator('audio').count()), heard);
    await listen();
    check('a station plays', (await says('Playing now')) && heard[0] === 'try o', [heard, await p.locator('.radio').innerText(), await p.evaluate(() => window.broke)]); // prettier-ignore
    check('its list is told that somebody listens', heard.includes('one'), heard);
    await p.evaluate(() => (window.A = document.querySelector('audio')));
    const bar = p.getByRole('region', { name: 'Radio', exact: true }),
      plays = () => p.evaluate(() => !window.A.paused && !!window.A.getAttribute('src'));
    check('a bar names it and has the button that stops it', /one/i.test(await bar.innerText()) && (await bar.getByRole('button', { name: 'Stop the radio' }).count()) === 1, await bar.innerText()); // prettier-ignore
    const clear = () =>
      p.evaluate(() => {
        const r = e => document.querySelector(e).getBoundingClientRect(),
          [b, m, t] = ['.radiobar', 'main', '#top'].map(r);
        return (
          b.height >= 40 &&
          b.bottom <= innerHeight + 1 &&
          (b.top >= m.bottom - 1 || (b.bottom <= m.top + 1 && b.top >= t.bottom - 1))
        );
      });
    check('the bar covers nothing', await clear());
    const size = p.viewportSize();
    await p.setViewportSize({ width: 390, height: 780 });
    check(
      'a page that measures itself by the window knows how much room the bar takes',
      await p.evaluate(() => parseFloat(getComputedStyle(document.body).getPropertyValue('--radio')) === document.querySelector('.radiobar').offsetHeight), // prettier-ignore
    );
    check('nor on a phone', (await clear()) && (await bar.getByRole('button', { name: 'Stop the radio' }).isVisible()));
    await p.setViewportSize(size);
    await pick(1);
    check('opening another item leaves it on, and offers that one', (await plays()) && (await p.locator('.radio .btn', { hasText: 'Listen' }).count()) === 1); // prettier-ignore
    await p.evaluate(() => (location.hash = '#/fusion'));
    check(
      'it goes on in other parts of the app',
      (await until(p, () => !document.querySelector('.mapview')?.offsetParent)) && (await plays()) && (await bar.isVisible()),
    );
    await bar.getByRole('button', { name: /one/i }).click();
    check(
      'its name in the bar leads back to it on the map',
      await until(p, () => /one/i.test(document.querySelector('.seltitle')?.textContent) && /Playing now/.test(document.querySelector('.radio p')?.textContent)), // prettier-ignore
      await p.evaluate(() => [
        location.hash,
        document.querySelector('.seltitle')?.textContent,
        document.querySelector('.radio')?.innerText,
      ]),
    );
    await pick(1);
    await listen();
    await says('Playing now');
    check('another station takes its place', (await off()) && (await p.locator('audio').count()) === 1);
    await p.evaluate(() => (window.A = document.querySelector('audio')));
    await p.locator('.radio .btn', { hasText: 'Stop' }).click();
    check(
      'so does the stop button, which leaves the button to start again',
      (await off()) && (await p.locator('.radio .btn', { hasText: 'Listen' }).count()) === 1,
    );
    await pick(2);
    await listen();
    check('a station that does not answer says so', await says('This station is not answering'));
    check('and is not counted as heard', heard.includes('try mute') && !heard.includes('mute'), heard);
    await pick(0);
    await listen();
    await says('Playing now');
    await p.evaluate(() => ((window.A = document.querySelector('audio')), S.map.jumpTo({ center: [2.01, 47] })));
    check('moving the map does not end the sound', await p.evaluate(() => !window.A.paused));
    await p.locator('.lay', { hasText: 'Radio stations' }).locator('input').uncheck();
    check('nor does switching the layer off', await plays());
    await bar.getByRole('button', { name: 'Stop the radio' }).click();
    check(
      'the button in the bar does, and the bar goes',
      (await off()) && !(await p.locator('audio').count()) && !(await bar.isVisible()),
    );
    check('no errors with the radio', !errs.length, errs);
    await ctx.close();
  },
  /* small areas from far away, credit on the map, photos out of the tiles of their source */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', {
      stored: { ...quiet, 'on.world': ['nofly', 'trains'], camera: { center: [-90, 38], zoom: 4, pitch: 0, bearing: 0 } },
      answers: {
        ...answers,
        'amtraker.com': () =>
          J({
            1: [
              {
                trainID: '1-30',
                trainNum: '1',
                routeName: 'Line',
                provider: 'Amtrak',
                lat: 38,
                lon: -89,
                lastValTS: new Date().toISOString(),
              },
            ],
          }),
        'panoramax.xyz/api/map': () => ({ status: 200, contentType: 'application/x-protobuf', body: photoTile }),
        'panoramax.xyz/api/search': () =>
          J({
            features: [
              {
                providers: [{ name: 'A Walker' }],
                properties: { license: 'CC-BY-SA-4.0' },
                links: [{ rel: 'license', href: 'https://creativecommons.org/licenses/by-sa/4.0/' }],
              },
            ],
          }),
        'pictures/aaa-1/sd': () => ({ status: 200, contentType: 'image/png', body: PNG }),
      },
    });
    check(
      'a no-fly zone has a dot from far away',
      await until(
        p,
        () =>
          S.map.getLayer('L-nofly-p') &&
          S.map.queryRenderedFeatures({ layers: ['L-nofly-p'] }).some(f => f.geometry.type === 'Point'),
      ),
    );
    const zones = await p.evaluate(() => {
      const f = S.map.queryRenderedFeatures({ layers: ['L-nofly-p'] })[0],
        c = f.geometry.coordinates;
      S.map.jumpTo({ center: c, zoom: 8.5 });
      return { n: S.data.nofly.n, drawn: S.map.getSource('L-nofly').serialize().data.features.length };
    });
    check('and is counted once', zones.drawn === 2 * zones.n, zones);
    await p.locator('.maplibregl-canvas').focus();
    await until(p, () => S.map.loaded(), null, 8000);
    await p.keyboard.press('Enter');
    check(
      'a zone opens with its times and heights',
      await until(
        p,
        () =>
          /No-fly zone|Flight limits/.test(document.querySelector('.side.r').textContent) &&
          /Up to/.test(document.querySelector('.side.r').textContent),
      ),
      await p.locator('.side.r').innerText(),
    );
    check(
      'the sources of the trains are named on the map',
      await until(p, () => /Amtraker.*Fintraffic/.test(document.querySelector('.maplibregl-ctrl-attrib')?.textContent)),
    );
    const mid = await p.evaluate(async () => {
      const n = 2 ** 15,
        lon = (9650.5 / n) * 360 - 180,
        lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * 12315.5) / n))) * 180) / Math.PI;
      S.map.jumpTo({ center: [lon, lat], zoom: 10, pitch: 0 });
      await S.redraw('photos');
      return [lon, lat];
    });
    check(
      'photos ask to come closer',
      await until(p, () => S.state.photos?.far && /Move closer/.test(document.querySelector('.side.l').textContent)),
    );
    await p.evaluate(c => S.map.jumpTo({ center: c, zoom: 16.5, pitch: 0 }), mid);
    check(
      'a photo of a tile is drawn',
      await until(p, () => S.map.getLayer('V-photos-p') && S.map.queryRenderedFeatures({ layers: ['V-photos-p'] }).length > 0),
    );
    await p.locator('.maplibregl-canvas').focus();
    await p.keyboard.press('Enter');
    check('and opens', await until(p, () => document.querySelector('.seltitle')?.textContent === '360° photo'));
    check(
      'with who took it and under which licence',
      await until(p, () =>
        /Photo by A Walker, Panoramax\. Licence: CC BY-SA 4\.0/.test(document.querySelector('.cam')?.textContent),
      ),
      await p.locator('.side.r').innerText(),
    );
    check(
      'a photo that does not load says so',
      await until(p, () => /did not load/.test(document.querySelector('.cam')?.textContent)),
    );
    await p.locator('.cam .btn', { hasText: 'Show everything around' }).click();
    check(
      'the whole 360° photo is laid out flat, and says so',
      await until(
        p,
        () => document.querySelector('.pano img') && /laid out flat/.test(document.querySelector('.cam').textContent),
      ),
    );
    check('no errors with zones and photos', !errs.length, errs);
    await ctx.close();
  },
  /* groups, warmth, glow and pictures */
  async () => {
    const sensor = (id, latitude, longitude, value) => ({
        location: { id, latitude: String(latitude), longitude: String(longitude), country: 'DE' },
        sensordatavalues: [{ value_type: 'P2', value: String(value) }],
      }),
      asked = [];
    const { ctx, p, errs } = await start('#/map/world', {
      stored: { ...quiet, 'on.world': ['air', 'gdelt', 'fires', 'aurora', 'meteosat'], camera: { center: [10, 20], zoom: 2, pitch: 0, bearing: 0 } }, // prettier-ignore
      answers: {
        ...answers,
        'sensor.community': () =>
          J(Array.from({ length: 130 }, (_, i) => sensor(i, 10 + (i % 10) / 50, 10 + i / 500, i % 2 ? 38 : 42))),
        'ovation_aurora': () =>
          J({ 'Forecast Time': '2026-12-31T22:17:00Z', coordinates: Array.from({ length: 360 }, (_, x) => [[x, 65, 31], [x, 66, 14]]).flat() }), // prettier-ignore
        'planetary-k-index': () => J([{ time_tag: '2026-12-31T18:00:00', Kp: 5.33 }]),
        'request=GetCapabilities': () => ({ status: 200, contentType: 'text/xml', headers: { 'access-control-allow-origin': '*' }, body: '<Dimension name="time" default="2026-12-31T21:20:00Z" units="ISO8601">' }), // prettier-ignore
        'request=GetMap': url => (asked.push(url), { status: 200, contentType: 'image/png', body: PNG }),
      },
    });
    const group = () =>
      p.evaluate(async () => {
        const { groupWords } = await import(new URL('js/map/draw.js', document.baseURI).href),
          f = S.map.getLayer('L-air-c') && S.map.queryRenderedFeatures({ layers: ['L-air-c'] })[0];
        return f && [groupWords('air', S.data.air, f.properties), String(f.layer.paint['circle-color'])];
      });
    await until(p, () => S.data.air && S.map.getLayer('L-air-c') && S.map.queryRenderedFeatures({ layers: ['L-air-c'] }).length);
    const air = await group();
    check(
      'a group of air sensors has the colour of its average, and says it',
      /^130 air quality sensors, on average 40 µg/.test(air?.[0]) && /255, ?152, ?0/.test(air[1]),
      air,
    );
    await p.evaluate(async () => {
      const d = await L.LAYERS.air.load();
      L.LAYERS.air.load = async () => ({ ...d, mean: { ...d.mean, of: d.mean.of.map((_, i) => (i % 2 ? 9.6 : 9.9)) } });
      await S.redraw('air');
    });
    check(
      'an average of 9.75 is written as 10, so it has the colour of 10',
      await until(p, () => {
        const f = S.map.getLayer('L-air-c') && S.map.queryRenderedFeatures({ layers: ['L-air-c'] })[0];
        return f && /255, ?213, ?79/.test(String(f.layer.paint['circle-color']));
      }),
      await group(),
    );
    check(
      'a group of several kinds has a ring divided by share',
      await until(p, () => S.data.gdelt?.n > 120 && S.map.getLayer('L-gdelt-n') && S.map.listImages().some(x => /^ring(\|#[0-9a-f]{6}=\d+){5}$/.test(x))), // prettier-ignore
      await p.evaluate(() => S.map.listImages()),
    );
    check(
      'and says what is in it',
      await p.evaluate(async () => {
        const { groupWords } = await import(new URL('js/map/draw.js', document.baseURI).href);
        return groupWords('gdelt', S.data.gdelt, { point_count: 12, k0: 9, k1: 3 });
      }) === '12 world events in the news: 9 about protests; 3 about possible arrests or seizures', // prettier-ignore
    );
    check(
      'in words that fit any number',
      await p.evaluate(async () => {
        const { groupWords } = await import(new URL('js/map/draw.js', document.baseURI).href),
          cams = { colors: ['#c6ff4d', '#4fc3f7'] };
        return [[10, 0, 10], [3, 1, 2]].map(([point_count, k0, k1]) => groupWords('cams', cams, { point_count, k0, k1 })).join(' | '); // prettier-ignore
      }) === '10 live traffic cameras, all with pictures only | 3 live traffic cameras: 2 with pictures only; 1 with video', // prettier-ignore
    );
    check(
      'fires are a warmth from far away, with dots for strong ones only',
      await until(p, () => {
        const l = S.map.getLayer('L-fires-h') && S.map.queryRenderedFeatures({ layers: ['L-fires-p'] });
        return l?.length && l.every(f => S.data.fires.rows[f.properties.i][2] >= 100);
      }),
    );
    const all = await p.evaluate(() => S.data.fires.n);
    await p.locator('.only', { hasText: 'Only strong fires' }).locator('input').check();
    check(
      'only strong fires can be shown',
      await until(p, n => S.data.fires.n < n && S.data.fires.rows.every(r => r[2] >= 100), all),
      all,
    );
    check(
      'the board of fires counts all of them still',
      (await p.evaluate(async () => (await L.LAYERS.fires.load({ all: true })).n)) === all,
    );
    await p.locator('.only input').uncheck();
    check('and all come back', await until(p, n => S.data.fires.n === n, all));
    check(
      'the aurora is a glow, and its button says how likely it is at best',
      (await until(p, () => S.map.getLayer('L-aurora~')?.type === 'raster')) &&
        /Aurora forecast\s*up to 31%/.test(await p.locator('.strip').innerText()),
      await p.locator('.strip').innerText(),
    );
    check('with the Kp of now', /Kp now 5\.3/.test(await p.locator('.side.l').innerText()));
    const glow = await p.evaluate(async () => {
      const { shade, chanceAt } = await import(new URL('js/map/glow.js', document.baseURI).href),
        at = chanceAt([[359, 65, 20], [0, 65, 40]]); // prettier-ignore
      return [at(65, -0.5), at(65, 0), at(65.5, 0), shade(1)[3], shade(10)[3] < shade(30)[3] && shade(30)[3] < shade(80)[3]];
    });
    check('its strength follows the chance, also across Greenwich', glow.join() === '30,40,20,0,true', glow);
    check(
      'the clouds of Europe and Africa are asked for by the time of their newest picture',
      asked.length > 0 && asked.every(u => u.includes('time=2026-12-31T21:20:00Z') && /bbox=-?\d/.test(u)),
      asked[0],
    );
    await p.locator('.strip .pill', { hasText: 'Aurora' }).click();
    check('a glow goes with its layer', await until(p, () => !S.map.getSource('L-aurora~')));
    check('no errors with groups and glow', !errs.length, errs);
    await ctx.close();
  },
  /* on a phone */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', {
      ...phone,
      stored: quiet,
      answers: {
        ...answers,
        'json/url/': () => J({ ok: true }),
        'radio.test': { status: 200, contentType: 'audio/wav', body: silence },
      },
    });
    await until(p, () => S.data.quakes);
    await p.evaluate(() => S.map.jumpTo({ center: [-30, 30], zoom: 4 }));
    await p.locator('.maplibregl-canvas').tap({ position: { x: 190, y: 200 } });
    check('touching the map opens a small card', await until(p, () => S.el.dataset.sheet === 'item'));
    await p.locator('.mobtabs button', { hasText: 'Map' }).tap();
    await sleep(2400); // the weather answers in the meantime
    check('the card does not come back by itself', (await p.evaluate(() => S.el.dataset.sheet)) === '');
    check(
      'a weather report that failed is told',
      /WeatherDid not load/.test(await p.evaluate(() => document.querySelector('.side.r').textContent)),
    );
    /* fingers need larger buttons: the two lines of the radio's bar still have to fit */
    await p.evaluate(
      async s => (await import(new URL('js/map/radiobar.js', document.baseURI))).playRadio(s, 'Radio one', 'United Kingdom'),
      station('one', 2),
    );
    await until(p, () => /Playing|United Kingdom/.test(document.querySelector('.radiobar')?.textContent));
    const bar = await p.evaluate(() => {
      const r = e => document.querySelector(e).getBoundingClientRect(),
        [b, n, t, press] = ['.radiobar', '.rname', '.rplace', '.rwhat'].map(r);
      return [b.top, n.top, n.bottom, t.top, t.bottom, b.bottom, press.height].map(Math.round);
    });
    check(
      'a phone shows the name of the station and its place inside the bar, one right under the other',
      bar[1] >= bar[0] && bar[3] >= bar[2] - 1 && bar[3] - bar[2] <= 4 && bar[4] <= bar[5] && bar[6] >= 40,
      bar,
    );
    check('no errors on a phone', !errs.length, errs);
    await ctx.close();
  },
];
await together(jobs, e => check('a test ran to its end', false, e.message.slice(0, 400)));
await br.close();
close();
done();
