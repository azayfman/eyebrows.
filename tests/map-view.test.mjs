/* global S, L */ // the map and its layers, put on the page by start()
// The map screen itself: what is on it, what the panels say, and that nothing is left behind.
import fs from 'node:fs/promises';
import path from 'node:path';
import { checks, serve, browser, context, open, phone, root, together } from './lib.mjs';

const { check, done } = checks('map view');
/* As the published site will be: with a small file of counts beside the large list of plate readers. */
const gets = [],
  grid = { id: 'alprgrid', updated: '2026-12-30T00:00:00Z', data: { total: 9, rows: [[33.75, -84.35, 9, 5]] } };
const { base, close } = await serve(async rel => {
  gets.push(rel);
  // these pieces exist only where the data script has run, so the test leaves them out everywhere
  if (rel.startsWith('data/cells/')) throw new Error('missing on purpose');
  if (rel === 'data/alprgrid.json') return JSON.stringify(grid);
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
/* Waits until f gives something true inside the page. */
const until = (p, f, arg, ms = 25000) =>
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
      'sources missing from Happening now are named',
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
    const leg = await p.locator('.legendbox').innerText();
    check(
      'a slow answer does not replace a newer choice',
      /Income per person/.test(leg) && (await p.evaluate(() => S.choro.M.id)) === 'NY.GDP.PCAP.CD',
      leg,
    );
    check(
      'the legend gives the limits of each colour and the year',
      /Under \$/.test(leg) && /or more/.test(leg) && /Figures of 2024/.test(leg),
      leg,
    );
    await p.getByRole('button', { name: 'Turn all off' }).click();
    check(
      'Turn all off takes the country colours away too',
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
  /* cameras, measuring, printing */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { stored: quiet });
    await until(p, () => S.data.quakes);
    await p.evaluate(() => {
      const real = Date.now;
      window.ahead = 0;
      Date.now = () => real() + window.ahead;
      S.select({ title: 'Cam', img: 'https://cam.test/a.png', liveImg: true }, [10, 10]);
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
    await p.getByRole('button', { name: 'Deselect', exact: true }).click();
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
      await until(p, () => S.viewData.alpr?.n > 1000, null, 15000),
      gets.filter(g => /alpr/.test(g)),
    );
    const readers = await row(/^License plate readers/);
    check('a count for the whole world does not say "here"', /\d{3},\d{3}/.test(readers) && !/\d here/.test(readers), readers);
    await until(p, () => S.state.cells?.viewErr);
    const cells = await row(/^Cell towers/);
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
      Object.assign(L.LAYERS.flockother.view, {
        load: async b => (asked++, { ...made, box: [b.getSouth() - 1, b.getWest() - 1, b.getNorth() + 1, b.getEast() + 1] }),
      });
      S.redraw('flockother');
      await new Promise(r => setTimeout(r, 500));
      S.map.panBy([40, 0], { duration: 0 });
      await new Promise(r => setTimeout(r, 1300));
      return asked;
    });
    check('a small move does not ask OpenStreetMap again', near === 1, near);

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
  /* on a phone */
  async () => {
    const { ctx, p, errs } = await start('#/map/world', { ...phone, stored: quiet });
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
    check('no errors on a phone', !errs.length, errs);
    await ctx.close();
  },
];
await together(jobs, e => check('a test ran to its end', false, e.message.slice(0, 400)));
await br.close();
close();
done();
