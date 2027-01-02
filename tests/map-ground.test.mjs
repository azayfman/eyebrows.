/* global S */ // the map, put on the page by start()
// The ground of the map: the photo, names, buildings, the scale and how far a search flies.
import zlib from 'node:zlib';
import { SLOW, checks, serve, browser, context, open, phone, together } from './lib.mjs';

const { check, done } = checks('map ground');
const { base, close } = await serve();
const br = await browser({ maps: true });
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
/* A tile of heights, 16 squares wide, with one height everywhere: the colour says how many metres (Terrarium). */
const heights = m => {
  const part = (kind, data) => {
      const b = Buffer.concat([Buffer.from(kind), data]),
        out = Buffer.alloc(b.length + 8);
      out.writeUInt32BE(data.length, 0);
      b.copy(out, 4);
      out.writeUInt32BE(zlib.crc32(b), b.length + 4);
      return out;
    },
    head = Buffer.alloc(13),
    line = Buffer.from([0, ...Array.from({ length: 16 }, () => [(m + 32768) >> 8, (m + 32768) & 255, 0]).flat()]);
  head.writeUInt32BE(16, 0);
  head.writeUInt32BE(16, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    part('IHDR', head),
    part('IDAT', zlib.deflateSync(Buffer.concat(Array(16).fill(line)))),
    part('IEND', Buffer.alloc(0)),
  ]);
};
/* A square of the map (Mapbox vector tile) that is all water of one class, or has none in it. */
const water = kind => {
  const num = n => (n > 127 ? [(n & 127) | 128, ...num(n >> 7)] : [n]),
    part = (k, b) => [(k << 3) | 2, ...num(b.length), ...b],
    to = (x, y) => [x, y].flatMap(v => num(v < 0 ? -2 * v - 1 : 2 * v)),
    // a ring around the whole square: to one corner, three lines, back to the start
    ring = [9, ...to(0, 0), 26, ...to(4096, 0), ...to(0, 4096), ...to(-4096, 0), 15],
    text = s => [...Buffer.from(s)];
  if (!kind) return Buffer.alloc(0);
  return Buffer.from(
    part(3, [
      ...[0x78, 2], // version
      ...part(1, text('water')),
      ...part(2, [...part(2, [0, 0]), 0x18, 3, ...part(4, ring)]),
      ...part(3, text('class')),
      ...part(4, part(1, text(kind))),
      ...[0x28, ...num(4096)],
    ]),
  );
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = (p, f, arg, ms = 25000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 200 }).then(
    () => true,
    () => false,
  );
const step = u => +u.match(/tile\/(\d+)/)[1];
/* photo(url): whether the photo server has this square. Where it has none, its answer cannot be read by a page, as in reality. */
const start = async ({ photo = () => true, stored = {}, answers = {}, hash = '#/map/world', ...opts } = {}) => {
  const photos = [],
    ctx = await context(br, {
      answers: {
        'arcgisonline.com': url => (photos.push(url), photo(url) ? { status: 200, contentType: 'image/png', body: PNG } : null),
        ...answers,
      },
      ...opts,
    });
  await ctx.addInitScript(
    o => {
      for (const k in o) if (localStorage.getItem('hb.' + k) == null) localStorage.setItem('hb.' + k, JSON.stringify(o[k]));
    },
    { 'on.world': [], ...stored },
  );
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
    await S.ready;
  });
  return { ctx, photos, ...s };
};

const jobs = [
  /* where there is no photo from this close */
  async () => {
    let up = true;
    const { ctx, p, photos, errs } = await start({
      photo: u => up && step(u) <= 15,
      stored: { looks: { hills: false }, camera: { center: [23.7, 23.7], zoom: 17.5 } },
    });
    for (let i = 0; i < 250 && !photos.some(u => step(u) === 15); i++) await sleep(100);
    await sleep(800);
    check(
      'the photo server is asked not to send grey squares',
      photos.length > 0 && photos.every(u => u.endsWith('?blankTile=false')),
      photos[0],
    );
    check(
      'without a photo from this close, the map takes the closest one there is',
      photos.some(u => step(u) === 15),
    );
    check(
      'and does not say that photos are not arriving',
      !(await p.evaluate(() => /satellite photo/.test(document.querySelector('.mapnote').textContent))),
    );
    up = false;
    await p.evaluate(() => S.map.jumpTo({ center: [-60, -10], zoom: 16.4 }));
    check(
      'a photo server that is really away is told',
      await until(p, () => /not arriving: .*satellite photo/.test(document.querySelector('.mapnote:not([hidden])')?.textContent)),
    );
    check('no errors without photos', !errs.length, errs);
    await ctx.close();
  },
  /* mountains: sharper heights where they exist, and the ones for the whole world elsewhere */
  async () => {
    const asked = [],
      { ctx, p, errs } = await start({
        // as on the server: for the south of the world there is nothing closer than step 12
        answers: {
          'mapterhorn.com': url => {
            const [z, , y] = url
                .match(/(\d+)\/(\d+)\/(\d+)\.webp/)
                .slice(1)
                .map(Number),
              there = z <= 12 || y < 2 ** (z - 1);
            asked.push([z, there]);
            return there
              ? { status: 200, contentType: 'image/png', body: heights(z > 12 ? 1300 : 1000) }
              : { status: 404, body: '' };
          },
        },
        stored: { looks: { hills: true }, camera: { center: [7.66, 45.97], zoom: 14.6, pitch: 60 } },
      }),
      height = () => until(p, m => Math.abs((S.map.queryTerrainElevation(S.map.getCenter()) ?? 0) - m) < 2, 1300),
      low = () => until(p, m => Math.abs((S.map.queryTerrainElevation(S.map.getCenter()) ?? 0) - m) < 2, 1000);
    check(
      'up close the mountains come from sharper height maps, at their true height',
      (await height()) && asked.some(([z]) => z > 12),
      [asked.slice(0, 20), await p.evaluate(() => [S.map.queryTerrainElevation(S.map.getCenter()), S.map.getTerrain()])],
    );
    await p.evaluate(() => S.map.jumpTo({ center: [-70.01, -32.65], zoom: 14.6, pitch: 60 }));
    check(
      'where there are none, the ones for the whole world stay, without a hole',
      (await low()) && asked.some(([z, there]) => z > 12 && !there),
      [asked.slice(-20), await p.evaluate(() => S.map.queryTerrainElevation(S.map.getCenter()))],
    );
    check(
      'and nothing is said to be missing',
      !(await p.evaluate(() => /not arriving: .*mountain/i.test(document.querySelector('.mapnote').textContent))),
    );
    check('no errors with mountains', !errs.filter(e => !/^missing .*mapterhorn/.test(e)).length, errs);
    await ctx.close();
  },
  /* what a spot is called: the squares of the map know where water is, better than the outlines of the countries */
  async () => {
    const lands = [
        [14.242, 40.5505, ''], // Capri
        [-40, 40, ''], // a rock that no list has
        [6.6, 46.48, 'lake'], // Lake Geneva
        [-122.9714, 48.789], // Patos Island, which no outline has
      ],
      {
        ctx,
        p: page,
        errs,
      } = await start({
        answers: {
          'openfreemap.org/planet': url => {
            const at = url.match(/(\d+)\/(\d+)\/(\d+)\.pbf/)?.slice(1).map(Number); // prettier-ignore
            if (!at) return { tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 };
            const [z, x, y] = at,
              lon = ((x + 0.5) / 2 ** z) * 360 - 180,
              lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z))) * 180) / Math.PI,
              side = 360 / 2 ** z,
              land =
                z > 9
                  ? lands.find(l => Math.hypot(l[0] - lon, l[1] - lat) < 0.06)
                  : z > 4 && Math.abs(lon + 40) < side / 2 && Math.abs(lat - 43) < side / 2 && lands[1]; // an island that is seen from far away
            return { status: 200, contentType: 'application/x-protobuf', body: water(land ? land[2] : 'ocean') };
          },
        },
      });
    const press = async (lat, lon, zoom) => {
      await page.evaluate(
        ([lat, lon, zoom]) => {
          S.select(null);
          const still = new Promise(ok => S.map.once('idle', ok));
          S.map.jumpTo({ center: [lon, lat], zoom });
          return still;
        },
        [lat, lon, zoom],
      );
      await page.evaluate(() => S.near());
      await until(page, () => S.sel);
      return page.evaluate(() => [S.sel.title, ...S.sel.facts.filter(f => f[0] === 'Nearest coast').map(f => f[1])].join(' | '));
    };
    const told = {};
    for (const [k, ...at] of [
      ['Capri', 40.5505, 14.242, 12],
      ['Capri from far away', 40.5505, 14.242, 6],
      ['beside Capri', 40.48, 14.2, 12],
      ['beside Rome', 41.6, 12.07, 12],
      ['off Portugal', 38.6, -11.6, 12],
      ['Lake Geneva', 46.48, 6.6, 12],
      ['a rock in the Atlantic', 40, -40, 12],
      ['an island from far away', 43, -40, 6],
      ['Pyongyang', 39.03, 125.75, 6],
      ['the Strait of Juan de Fuca', 48.379, -124.35, 8],
      ['the sea south of the Öresund', 55.35184, 12.64519, 8],
      ['the lighthouse of Patos Island', 48.789, -122.9714, 12],
      ['a reef that three claim', 15.17, 117.76, 8],
      ['off Korea', 38.55, 128.7, 12],
    ])
      told[k] = await press(...at);
    for (const [k, v] of Object.entries({
      Capri: 'Italy',
      'Capri from far away': 'Italy',
      'beside Capri': 'Sea near Italy | Italy, less than 10 km',
      'beside Rome': 'Sea near Italy | Italy, about 25 km',
      'off Portugal': 'Open water | Portugal, about 190 km',
      'Lake Geneva': 'Switzerland',
      Pyongyang: 'North Korea',
      'off Korea': 'Sea near South Korea | South Korea, about 25 km',
      'the lighthouse of Patos Island': 'United States',
    }))
      check(`a spot is called what it is: ${k}`, told[k] === v, told[k]);
    // the line between the waters of two countries does not make the sea a part of either, far from both their coasts
    check('a strait lies between its two coasts', /^Sea between (the United States and Canada|Canada and the United States) \| /.test(told['the Strait of Juan de Fuca']), told); // prettier-ignore
    check('a reef far out that is claimed keeps its name', /^Scarborough Shoal/.test(told['a reef that three claim']), told);
    check('and so does the sea south of the Öresund', /^Sea (near|between) /.test(told['the sea south of the Öresund']), told);
    check('and no country is made up for a rock', /^A small island \| Portugal, about \d+ km$/.test(told['a rock in the Atlantic']), told); // prettier-ignore
    check(
      'an island that is seen from far away is no open water',
      /^A small island \| /.test(told['an island from far away']),
      told,
    );
    const card = await page.evaluate(() => S.sel.facts.find(f => f[0] === 'Nearest city')?.[1]);
    check('a card has one name for a country', /\(South Korea\)/.test(card), card);
    const country = await page.evaluate(async () => {
      const { localPlaces } = await import(new URL('js/core/geo.js', document.baseURI).href);
      S.go((await localPlaces('North Korea', 3)).find(x => x.country));
      return [S.sel.title, S.sel.send.join()];
    });
    check('a country that was searched for has that name too', country.join() === 'North Korea,country,North Korea', country);
    check('no errors when spots are pressed', !errs.length, errs);
    await ctx.close();
  },
  /* a press while the relief is on its way: until all of it is there, the way back from a spot misses by some pixels, or by a hundred */
  async () => {
    const { ctx, p, errs } = await start({
      stored: { looks: { hills: false }, camera: { center: [7.66, 45.97], zoom: 12, pitch: 50 } },
    });
    await until(p, () => S.map.isStyleLoaded() && !S.map.isMoving());
    const free = () =>
      p.evaluate(() => {
        const { left, top } = S.map.getCanvas().getBoundingClientRect(),
          q = S.map.project(S.map.getCenter());
        return [left + q.x + 40, top + q.y + 40];
      });
    await p.evaluate(() => {
      const real = S.map.project.bind(S.map);
      S.map.project = at => {
        const q = real(at);
        q.y += 110;
        return q;
      };
      window.right = () => delete S.map.project;
    });
    await p.mouse.click(...(await free()).map((v, i) => v - (i ? 110 : 0)));
    check('a press on the ground is answered while the relief is on its way', await until(p, () => S.sel), await free());
    await p.evaluate(() => (S.select(null), S.map.jumpTo({ center: [20, 15], zoom: 0.5, pitch: 0 })));
    await p.mouse.click(330, 400);
    await p.evaluate(() => new Promise(requestAnimationFrame));
    check('one beside the globe still is not', !(await p.evaluate(() => S.sel)));
    /* Without relief the way back tells exactly what is beside the globe: the sum from how the map is held has to agree. */
    const other = await p.evaluate(async () => {
      window.right();
      const { onGlobe } = await import(new URL('js/map/room.js', document.baseURI).href),
        { map } = S,
        out = [];
      for (const view of [
        { center: [20, 15], zoom: 0.5, pitch: 0 },
        { center: [20, 50], zoom: 3, pitch: 0 },
        { center: [7.66, 75], zoom: 2, pitch: 60 },
        { center: [7.66, 45.97], zoom: 6, pitch: 80 },
      ]) {
        map.setTerrain(null);
        map.fire('pitchstart', { originalEvent: {} }); // as if tilted by hand, or the map leans as it likes
        map.jumpTo(view);
        const { clientWidth: w, clientHeight: h } = map.getContainer(),
          pad = map.getPadding(),
          eye = h / 2 / Math.tan((map.getVerticalFieldOfView() * Math.PI) / 360),
          held = { zoom: map.getZoom(), lat: map.getCenter().lat, pitch: map.getPitch(), eye };
        const off = [],
          there = (x, y) => {
            const q = map.project(map.unproject([x, y]));
            return Math.hypot(q.x - x, q.y - y) < 3;
          };
        let [n, beside] = [0, 0];
        for (let x = 7; x < w; x += 23)
          for (let y = 5; y < h; y += 19) {
            const on = there(x, y);
            // not at the very edge, where a pixel more or less decides
            if ([[-4, 0], [4, 0], [0, -4], [0, 4]].some(([a, b]) => there(x + a, y + b) !== on)) continue; // prettier-ignore
            n++;
            beside += !on;
            if (onGlobe(x - (w + pad.left - pad.right) / 2, y - (h + pad.top - pad.bottom) / 2, held) !== on) off.push([x, y]);
          }
        out.push([n, beside, off]);
      }
      return out;
    });
    check('what is beside the globe is worked out right', other.every(([n, beside, off]) => n > 500 && beside > 50 && !off.length), other); // prettier-ignore
    check('no errors while the relief is on its way', !errs.length, errs);
    await ctx.close();
  },
  /* on a phone a sheet opens over the map, which moves it: what was chosen stays the last thing that is said */
  async () => {
    const { ctx, p, errs } = await start({
        ...phone,
        stored: { camera: { center: [15, 20], zoom: 5 } },
      }),
      said = () => p.locator('.mapview > [aria-live]').innerText();
    await until(p, () => S.map.isStyleLoaded() && !S.map.isMoving());
    await p.evaluate(() => {
      window.moves = 0;
      S.map.on('moveend', () => window.moves++);
    });
    await p.locator('.maplibregl-canvas').focus();
    await p.keyboard.press('Enter');
    check('on a phone a spot is told', await until(p, () => /^Selected: /.test(document.querySelector('.mapview > [aria-live]').textContent)), await said()); // prettier-ignore
    check('and its card moves the map', await until(p, () => window.moves > 0 && !S.map.isMoving()), await said());
    await p.locator('.maplibregl-canvas').focus();
    await sleep(1200); // what is in the middle is told a little after the map has stopped
    check('which is not talked about', /^Selected: /.test(await said()), await said());
    await p.keyboard.press('ArrowRight');
    check('until the reader moves it', await until(p, () => /^Middle of the map: [A-Z]\w+, /.test(document.querySelector('.mapview > [aria-live]').textContent)), await said()); // prettier-ignore
    check('no errors on the phone', !errs.length, errs);
    await ctx.close();
  },
  /* a slow device: somebody goes on to a place before the map can hold anything. Without movement a flight ends at once. */
  async () => {
    const ctx = await context(br, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => {
      // the style of the map is taken up with the next picture of the screen, which is held back here
      const real = window.requestAnimationFrame.bind(window),
        held = [];
      let free = false;
      window.requestAnimationFrame = f => (free ? real(f) : held.push(f));
      window.letGo = () => {
        free = true;
        held.forEach(real);
      };
    });
    const { p, errs } = await open(ctx, base, '#/map/crime/41.8781,-87.6298,Chicago');
    const there = await until(p, () => document.querySelector('.board .crimefind, .board .err'));
    check(
      'a place that is opened before the map is ready has its board',
      there && !(await p.locator('.board .err').count()),
      await p.evaluate(() => document.querySelector('.board')?.innerText.slice(0, 300)),
    );
    const steep = async () => {
        const { map } = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
        return map.getZoom() > 8.5 && !!map.getTerrain();
      },
      found = () =>
        p.evaluate(async () => {
          const { map } = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
          return [map.getZoom(), map.getTerrain(), document.querySelector('.boot')?.innerText];
        });
    await p.evaluate(() => window.letGo());
    check('and the mountains there come as soon as it is', await until(p, steep), await found());
    // the same with an address that holds a view and a place
    await p.goto('about:blank');
    await p.goto(base + '#/map/world/@45.97,7.66,15z?on=&place=45.97,7.66,Zermatt');
    check(
      'an address with a view opens before the map is ready',
      await until(p, () => document.querySelector('.seltitle')?.textContent === 'Zermatt'),
      await p.evaluate(() => document.querySelector('#view').innerText.slice(0, 300)),
    );
    await p.evaluate(() => window.letGo());
    check('with its mountains too', await until(p, steep), await found());
    check('no errors on the slow device', !errs.length, errs);
    await ctx.close();
  },
];
await together(jobs, e => check('a job broke off', false, String(e.stack || e)));
await br.close();
close();
done();
