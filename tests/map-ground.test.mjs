/* global S */ // the map, put on the page by start()
// The ground of the map: the photo, names, buildings, the scale and how far a search flies.
import { SLOW, checks, serve, browser, context, open, together } from './lib.mjs';

const { check, done } = checks('map ground');
const { base, close } = await serve();
const br = await browser({ maps: true });
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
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
];
await together(jobs, e => check('a job broke off', false, String(e.stack || e)));
await br.close();
close();
done();
