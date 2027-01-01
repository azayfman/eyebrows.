// "Watch in the Universe" at the events of the calendar: where one stands and how time runs, in numbers and on the page.
import fs from 'node:fs';
import path from 'node:path';
import { SLOW, browser, checks, context, open, phone, root, serve, together } from './lib.mjs';
import * as E from '../js/astro/ephem.js';
import { events } from '../js/astro/events.js';
import { axesOf } from '../js/universe/look/bodies.js';
import { cross, dot, unit } from '../js/universe/route.js';
import { SOL, place } from '../js/universe/space.js';
import { plan, worth } from '../js/universe/watch.js';
const { check, done } = checks('watch');

/* ---- in numbers ---- */
const sum = (a, b, k = 1) => a.map((x, i) => x + b[i] * k),
  /** A rock that passes 38,000 km north-east of the Earth at 7 km a second. */
  T = E.days(Date.UTC(2029, 3, 13, 21, 46)),
  km = {
    sun: () => [0, 0, 0],
    earth: d => E.earthAt(d).map(x => x * E.AU),
    moon: d => sum(km.earth(d), E.moonVec(d), E.AU),
    rock: d => sum(sum(km.earth(d), [30000, 15000, 18000]), unit([-1, 2, 0]), 7 * 86400 * (d - T)),
  },
  at = (id, d) => place(SOL, (km[id] || (d => E.helio(E.byId(id), d).map(x => x * E.AU)))(d)),
  list = events(Date.UTC(2026, 7, 1), Date.UTC(2029, 0, 2)).filter(worth),
  named = (title, day) => list.find(e => e.title === title && new Date(e.t).toISOString().startsWith(day)),
  get = (title, day) => {
    const e = named(title, day),
      d = E.days(e.t);
    return { d, p: plan(e, d, at) };
  };
check(
  'eclipses and meetings of planets can be watched, the phases of the Moon cannot',
  list.every(e => e.ecl || e.pair) && list.length > 10,
  list.length,
);
{
  // the middle of the shadow was at 65.2 north, 25.2 west at that moment (NASA)
  const { d, p } = get('Total eclipse of the Sun', '2026-08-12'),
    a = axesOf('earth', d),
    lat = Math.asin(dot(p.from, a[2])) / E.RAD,
    lon = Math.atan2(dot(p.from, a[1]), dot(p.from, a[0])) / E.RAD;
  check(
    'an eclipse of the Sun is seen from above the shadow',
    p.id === 'earth' && Math.abs(lat - 65.2) < 20 && Math.abs(lon + 25.2) < 30,
    [lat, lon],
  );
  check("from before the Moon's shadow comes until it is gone", p.d0 < d - 1 / 12 && p.d1 > d + 1 / 12 && p.rate === 600, p);
}
{
  const { d, p } = get('Total eclipse of the Moon', '2028-12-31'),
    home = unit(sum(km.earth(d), km.moon(d), -1));
  check(
    'an eclipse of the Moon is seen from the side of the Earth',
    p.id === 'moon' && dot(p.from, home) > 0.95 && p.rate === 600,
    p,
  );
}
{
  const { d, p } = get('Venus and Saturn close together', '2027-05-07'),
    eye = sum(km.earth(d), p.from, p.far),
    off = id => Math.acos(dot(unit(sum(km.earth(d), eye, -1)), unit(sum(at(id, d).p, eye, -1)))) / E.RAD;
  check(
    'two planets stand above the Earth, not behind it',
    ['venus', 'saturn'].every(id => off(id) > 8 && off(id) < 18),
    [off('venus'), off('saturn'), p],
  );
  check(
    'a day passes every second then',
    p.rate === 86400 && /^Venus and Saturn close together, above the Earth\. A day passes every second\.$/.test(p.text),
    p.text,
  );
}
{
  const p = plan({ pass: 'rock' }, T, at),
    eye = d => sum(km.rock(d), p.from, 2),
    ahead = p.from.map(x => -x),
    side = unit(cross(ahead, p.up)),
    top = cross(side, ahead),
    look = d => {
      const v = unit(sum(km.earth(d), eye(d), -1));
      return [dot(v, side), dot(v, top)].map(x => Math.asin(x) / E.RAD);
    },
    mid = look(T),
    before = look(T - (p.d1 - T) / 2),
    after = look(T + (p.d1 - T) / 2);
  check('beside a rock that passes one sees the Earth above it', Math.abs(mid[0]) < 2 && Math.abs(mid[1] - 20) < 6, mid);
  check('and the Earth goes by from one side to the other', before[0] * after[0] < 0 && Math.abs(before[0]) > 15, [
    before,
    after,
  ]);
  check(
    'time runs so that it takes about half a minute',
    p.rate === 600 && ((p.d1 - p.d0) * 86400) / p.rate > 8 && ((p.d1 - p.d0) * 86400) / p.rate < 80,
    p,
  );
  check('the list of close passes knows it better', / 40,000 km /.test(plan({ pass: 'rock', km: 40123 }, T, at).text));
  check(
    'and the words say how close',
    /^rock passes the Earth, 38,000 km away at its closest\. Ten minutes pass every second\.$/.test(p.text),
    p.text,
  );
}

/* ---- on the page ---- */
const LAYERS = `export const LAYERS = [['planets', () => import('./layers/planets.js')], ['rocks', () => import('./layers/rocks.js')]];`,
  site = await serve(u => (u === 'js/universe/layers.js' ? LAYERS : undefined)),
  br = await browser({ maps: true });
/** With less motion one is there at once: the flight itself is tested in universe-flight. */
const page = opts => async () => {
  const ctx = await context(br, { clock: '2027-01-01T09:00:00Z', timezoneId: 'UTC', reducedMotion: 'reduce', ...opts });
  await ctx.addInitScript(() => localStorage.setItem('hb.universe.level', '"low"'));
  const { p, errs } = await open(ctx, site.base, '#/astro'),
    name = opts.isMobile ? 'phone' : 'computer',
    wait = (f, x) => p.waitForFunction(f, x, { timeout: 20000 * SLOW }),
    now = () =>
      p.evaluate(() => {
        const U = document.querySelector('canvas.space').universe;
        return {
          t: U.S.t,
          rate: U.S.rate,
          play: U.S.play,
          chosen: U.chosen?.name,
          told: document.querySelector('#toasts').innerText,
        };
      });
  await p.waitForSelector('.dates .item >> nth=5');
  await p.selectOption('.dates select', 'eclipses');
  await p.locator('.dates li', { hasText: 'Ring-shaped eclipse of the Sun' }).first().getByText('Watch in the Universe').click();
  await wait(
    () =>
      document.querySelector('canvas.space')?.universe?.S.play && document.querySelector('canvas.space').universe.S.rate === 600,
  );
  const a = await now(),
    mid = Date.UTC(2027, 1, 6, 15, 59);
  check(`${name}: an eclipse begins a little before its time`, a.t < mid && a.t > mid - 3 * 36e5 && a.chosen === 'Earth', a);
  // on to its end
  await p.evaluate(t => (document.querySelector('canvas.space').universe.S.t = t), mid + 2.3 * 36e5);
  await wait(() => document.querySelector('canvas.space').universe.S.rate === 1);
  const b = await now();
  check(
    `${name}: after its end time runs at its usual speed again, and one is told`,
    b.play && /usual speed again/.test(b.told),
    b,
  );
  check(`${name}: no page errors`, !errs.length, errs);
  await ctx.close();
};
/** A body of the list of close passes, on the day before the first pass in it: most of them were found a few days ago. */
const rock = async () => {
  const { orbits, near } = JSON.parse(fs.readFileSync(path.join(root, 'data/asteroids.json'))).data,
    x = near.find(x => x[0].startsWith('(') && orbits.some(o => o[0] === x[0])),
    ctx = await context(br, { clock: E.time(x[5] - 1), timezoneId: 'UTC', reducedMotion: 'reduce' });
  await ctx.addInitScript(() => localStorage.setItem('hb.universe.level', '"low"'));
  const { p, errs } = await open(ctx, site.base, '#/astro');
  await p.locator('.dates tr', { hasText: x[0] }).first().getByText('Watch').click();
  await p.waitForFunction(
    id => {
      const U = document.querySelector('canvas.space')?.universe;
      return U?.chosen?.id === id && U.S.play && U.S.rate > 1;
    },
    x[0],
    { timeout: 20000 * SLOW },
  );
  const s = await p.evaluate(() => {
    const U = document.querySelector('canvas.space').universe;
    return [U.S.t, U.S.rate];
  });
  check('a rock of the list is there, and time runs towards its closest point', s[0] < E.time(x[5]) && s[0] > E.time(x[5] - 41), [
    x[0],
    s,
  ]);
  check('a rock: no page errors', !errs.length, errs);
  await ctx.close();
};
await together([page({}), page(phone), rock], e => check('runs to the end', false, e.stack));
await br.close();
site.close();
done();
