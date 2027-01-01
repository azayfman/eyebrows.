// The map as a picture: with the date, the layers, the scale and the credits, as a file and among the evidence of a case.
/* global S */ // the map, put on the page by start()
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { SLOW, browser, checks, context, open, phone, serve, together } from './lib.mjs';
import { barOf, looksFrom } from '../js/map/picture.js';

const { check, done } = checks('map picture');

/* ---- the scale bar and the words beside it ---- */
for (const [each, most, us, want] of [
  [20, 150, false, '3,000 km'],
  [0.0101, 150, false, '1 km'],
  [0.005, 150, false, '500 m'],
  [0.0002, 150, false, '30 m'],
  [0.01, 150, true, '0.5 mi'],
  [0.02, 150, true, '1 mi'],
  [0.005, 150, true, '2,000 ft'],
]) {
  const b = barOf(each, most, us),
    [n, unit] = [+b.text.replace(/[^\d.]/g, ''), b.text.split(' ')[1]],
    km = n * { km: 1, m: 0.001, mi: 1.609344, ft: 0.0003048 }[unit];
  check(
    `the bar for ${each} km a pixel`,
    b.text === want && b.px <= most + 1e-6 && Math.abs(b.px * each - km) < 1e-9 * km + 1e-12,
    b,
  );
}
check('which way is up', looksFrom(0, 0) === 'North is up.' && /90° to the left/.test(looksFrom(90, 0)) && /90° to the right/.test(looksFrom(270, 0)) && /angle/.test(looksFrom(0, 50)), [looksFrom(90, 0), looksFrom(270, 0)]); // prettier-ignore

const quakes = {
    type: 'FeatureCollection',
    metadata: { generated: Date.now() },
    features: [
      [-100, 40, 10],
      [-99, 41, 12],
      [30, 10, 30],
    ].map((c, i) => ({
      type: 'Feature',
      id: 'q' + i,
      properties: {
        mag: 5 + i,
        place: `${i + 3} km S of Smalltown`,
        time: Date.now() - 36e5,
        url: 'https://example.org/q',
        type: 'earthquake',
      },
      geometry: { type: 'Point', coordinates: c },
    })),
  },
  { base, close } = await serve(),
  br = await browser({ maps: true });
const until = (p, f, arg, ms = 30000 * Math.min(SLOW, 3)) =>
  p.waitForFunction(f, arg, { timeout: ms, polling: 150 }).then(
    () => true,
    () => false,
  );
const start = async (hash, { answers, stored, ...opts } = {}) => {
  const ctx = await context(br, {
    answers: { 'earthquake.usgs.gov': quakes, ...answers },
    kept: true,
    acceptDownloads: true,
    ...opts,
  });
  await ctx.addInitScript(o => {
    for (const k in o) localStorage['hb.' + k] ??= JSON.stringify(o[k]);
  }, stored);
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
    await window.S.ready;
  });
  return { ctx, ...s, box: s.p.locator('dialog[open]') };
};
/* Opens the window and waits for the picture in it. */
const take = async (p, box) => {
  await p.locator('.ctl-view').click();
  await box.getByRole('button', { name: 'Make a picture of it' }).click();
  await box.locator('.mappic').waitFor();
  await until(p, () => document.querySelector('.mappic')?.naturalWidth);
  return box.locator('.mappic').getAttribute('alt');
};
/* What is on it: its size, the share of the map that is not the ground around the globe, and whether there is light writing below. */
const read = p =>
  p.evaluate(() => {
    const img = document.querySelector('.mappic'),
      map = S.map.getCanvas(),
      c = document.createElement('canvas'),
      g = c.getContext('2d'),
      foot = Math.round((img.naturalWidth * map.height) / map.width);
    [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
    g.drawImage(img, 0, 0);
    const px = (y, k) => g.getImageData(0, y, c.width, k).data,
      share = (d, f) => {
        let n = 0;
        for (let i = 0; i < d.length; i += 4) n += f(d[i], d[i + 1], d[i + 2]);
        return n / (d.length / 4);
      };
    return {
      w: c.width,
      t: c.height,
      foot,
      map: share(px(0, foot), (r, g, b) => Math.abs(r - 11) + Math.abs(g - 9) + Math.abs(b - 16) > 12),
      orange: share(px(0, foot), (r, g, b) => r > 200 && g > 90 && g < 180 && b < 110),
      ground: share(px(foot + 1, c.height - foot - 1), (r, g, b) => r < 40 && g < 40 && b < 50),
      writing: share(px(foot + 1, c.height - foot - 1), (r, g, b) => r > 170 && g > 170 && b > 170),
    };
  });

const few = { 'on.world': ['quakes'], looks: { hills: false, b3d: false } };
const jobs = [false, true].map(small => async () => {
  const on = small ? 'phone: ' : '',
    { ctx, p, errs, box } = await start('#/map/world/@40,-100,5z', {
      stored: few,
      ...(small && { ...phone, viewport: { width: 390, height: 844 } }),
    });
  await until(p, () => S.data.quakes);
  const words = await take(p, box),
    x = await read(p);
  check(on + 'the map itself is on it', x.map > 0.9 && x.orange > 0.00005, x);
  check(on + 'and under it light writing on a dark ground', x.t - x.foot > 90 && x.writing > 0.002 && x.ground > 0.7, x);
  check(on + 'it tells the place, the time in world time, and the scale', /^United States\. .*\d{4}, \d\d:\d\d.*UTC.*Middle of the picture: 4\d\.\d*, -\d+\.\d*\. North is up\. Scale bar: [\d,]+ km/.test(words), words); // prettier-ignore
  /* the map keeps its centre between the panels, and the picture shows what is under them too */
  const mid = await p.evaluate(() => {
    const c = S.map.getCanvas(),
      { lat, lng } = S.map.unproject([c.clientWidth / 2, c.clientHeight / 2]);
    return [lat, lng];
  });
  const named = /picture: ([\d.-]+), ([\d.-]+)\. /.exec(words)?.slice(1).map(Number);
  check(
    on + 'the spot it names lies in its very middle',
    named?.every((x, i) => Math.abs(x - mid[i]) < 1e-4),
    [named, mid],
  );
  check(on + 'the layers, and whose they are', /On the map: Earthquakes, USGS/.test(words), words);
  const credits = await p.evaluate(() => document.querySelector('.maplibregl-ctrl-attrib-inner').textContent);
  check(on + 'all credits of the map', credits.length > 10 && credits.split(' | ').every(t => words.includes(t)), [
    credits,
    words,
  ]);
  check(on + 'what did not arrive is said', /Not in this picture: parts of the map that had not arrived yet|Not in this picture: .*photo/.test(words) && /Not in this picture/.test(await box.innerText()), words); // prettier-ignore
  const size = await p.evaluate(() => {
    const b = [...document.querySelectorAll('dialog[open] .btn')].map(x => x.getBoundingClientRect());
    return { wide: document.querySelector('dialog[open]').scrollWidth <= innerWidth, low: Math.min(...b.map(r => r.height)) };
  });
  check(on + 'the window fits', size.wide && (!small || size.low >= 36), size);

  /* as evidence, with the fingerprint of the very file */
  await box.getByRole('button', { name: 'Keep in the case' }).click();
  check(on + 'kept, with its fingerprint', await until(p, () => /Kept in .*fingerprint[^]*[0-9a-f]{64}/.test(document.querySelector('dialog[open]')?.innerText)), await box.innerText()); // prettier-ignore
  const sha = /[0-9a-f]{64}/.exec(await box.innerText())?.[0];
  if (!small) {
    const [file] = await Promise.all([p.waitForEvent('download'), box.getByRole('button', { name: 'Save picture' }).click()]),
      bytes = await fs.readFile(await file.path());
    check('the file is a picture named after the time and the place', /^map-\d{4}-\d\d-\d\d-\d\d-\d\d-United-States\.png$/.test(file.suggestedFilename()) && bytes.subarray(1, 4).toString() === 'PNG', file.suggestedFilename()); // prettier-ignore
    check('and its fingerprint is the one in the case', createHash('sha256').update(bytes).digest('hex') === sha, sha);
  }
  await box.getByRole('button', { name: 'See it there' }).click();
  check(on + 'it lies in the evidence room', await until(p, sha => location.hash === '#/investigate/evidence' && [...document.querySelectorAll('.name')].some(e => /^map-/.test(e.textContent)) && document.body.innerText.includes(sha.slice(0, 16)), sha), await p.locator('main').innerText()); // prettier-ignore
  const note = await p.getByLabel(/^Note on map-/).inputValue();
  check(on + 'with a note that says what it shows, and the way back to the view', /Earthquakes, USGS.*The same view in this app: #\/map\/world\/@40/.test(note), note); // prettier-ignore
  check(on + 'no errors', !errs.length, errs);
  await ctx.close();
});
/* where the reader is stays out of the words, and a layer that did not load is named */
jobs.push(async () => {
  const { ctx, p, errs, box } = await start('#/map/world/@40,-100,9z', {
    stored: { ...few, units: 'us' },
    answers: { 'earthquake.usgs.gov': () => ({ status: 503, body: '' }) },
  });
  await p.evaluate(() => S.go({ lat: 40, lon: -100, own: true, name: 'your location', zoom: 9 }, false));
  await until(p, () => !S.map.isMoving() && S.state.quakes?.err);
  // a line of the ruler is on the picture as well
  await p.getByRole('button', { name: 'Measure distance and area' }).click();
  for (const x of [-60, 60]) {
    const at = await p.evaluate(x => {
      const r = S.map.getCanvas().getBoundingClientRect(),
        m = S.map.project(S.map.getCenter());
      return [r.left + m.x + x, r.top + m.y + 40];
    }, x);
    await p.mouse.click(...at);
    await p.waitForTimeout(400); // two quick presses would zoom
  }
  const words = await take(p, box),
    told = await box.innerText();
  check('a layer that did not load is named as missing', /Not in this picture: .*Earthquakes \(it did not load\)/.test(words) && /Earthquakes \(it did not load\)/.test(told), words); // prettier-ignore
  check('what the ruler says stands there too', /Measured line, [\d.]+ mi, going east \((89|90|91)°\)/.test(words), words);
  check('the scale in miles', /Scale bar: [\d.,]+ (mi|ft)\./.test(words), words);
  check('it says that it shows where the reader is', /shows where you are/.test(told) && !/Your location/i.test(words), [
    told,
    words,
  ]);
  await box.getByRole('button', { name: 'Keep in the case' }).click();
  await until(p, () => /[0-9a-f]{64}/.test(document.querySelector('dialog[open]')?.innerText));
  await box.getByRole('button', { name: 'See it there' }).click();
  const note = await p.getByLabel(/^Note on map-/).inputValue();
  check('no address of it in the case', note.length > 50 && !/#\/map/.test(note), note);
  check('no errors then', !errs.length, errs);
  await ctx.close();
});
await together(jobs, e => check('a job ran to its end', false, e.stack));
await br.close();
close();
done();
