/* global S */ // the map, put on the page by start()
// The ground of the map: the photo, names, buildings, the scale and how far a search flies.
import zlib from 'node:zlib';
import { SLOW, checks, serve, browser, context, open, together } from './lib.mjs';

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
