// The night sky: space stations and comets, against numbers from JPL Horizons, and how the page shows them. Nothing outside is asked.
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { SLOW, browser, checks, context, open, phone, root, serve } from './lib.mjs';
import * as E from '../js/astro/ephem.js';
import * as C from '../js/astro/comets.js';
import * as P from '../js/astro/passes.js';
const { check, done } = checks('night'),
  utc = s => E.days(Date.parse(s + 'Z')),
  iso = d => new Date(E.time(d)).toISOString().slice(0, 19);

/* ---- space stations: the orbits of 29 December 2026 ---- */
const ORBITS = [
    [
      25544,
      'ISS (ZARYA)',
      '1998-067A',
      '2026-12-29T12:09:18.632160',
      15.50045149,
      0.000646,
      51.6327,
      53.3321,
      180.5311,
      179.5672,
      0.00011382,
    ],
    [
      48274,
      'CSS (TIANHE)',
      '2021-035A',
      '2026-12-29T13:44:39.234048',
      15.5951434,
      0.0006294,
      41.4679,
      214.6157,
      167.238,
      192.8619,
      0.000071589,
    ],
    [
      20580,
      'HST',
      '1990-037B',
      '2026-12-29T19:09:14.936256',
      15.32715184,
      0.000223,
      28.4714,
      181.6145,
      151.2132,
      208.8588,
      0.00010174,
    ],
  ].map(
    ([
      NORAD_CAT_ID,
      OBJECT_NAME,
      OBJECT_ID,
      EPOCH,
      MEAN_MOTION,
      ECCENTRICITY,
      INCLINATION,
      RA_OF_ASC_NODE,
      ARG_OF_PERICENTER,
      MEAN_ANOMALY,
      BSTAR,
    ]) => ({
      NORAD_CAT_ID,
      OBJECT_NAME,
      OBJECT_ID,
      EPOCH,
      MEAN_MOTION,
      ECCENTRICITY,
      INCLINATION,
      RA_OF_ASC_NODE,
      ARG_OF_PERICENTER,
      MEAN_ANOMALY,
      BSTAR,
      kind: 'Space station or visitor',
    }),
  ),
  stations = P.readStations(ORBITS),
  by = short => stations.find(s => s.short === short),
  NEW_YORK = { name: 'New York', lat: 40.71, lon: -74 },
  HONG_KONG = { name: 'Hong Kong', lat: 22.3, lon: 114.2 },
  SYDNEY = { name: 'Sydney', lat: -33.87, lon: 151.21 };
check(
  'all three are found',
  stations.length === 3,
  stations.map(s => s.short),
);
// time (UTC), direction and height that JPL Horizons gives for the place
for (const [s, place, rows] of [
  [
    'ISS',
    NEW_YORK,
    [
      ['2026-12-31T11:07:00', 262.17, 23.22],
      ['2026-12-31T11:08:00', 231.14, 29.42],
      ['2026-12-31T11:11:00', 163.09, 10.76],
    ],
  ],
  [
    'ISS',
    HONG_KONG,
    [
      ['2027-01-02T21:58:00', 343.8, 16.71],
      ['2027-01-02T22:00:00', 35.97, 38.7],
      ['2027-01-02T22:03:00', 116.88, 12.47],
    ],
  ],
  [
    'Hubble',
    SYDNEY,
    [
      ['2027-01-02T10:10:00', 325.19, 18.43],
      ['2027-01-02T10:12:00', 14.41, 27.88],
    ],
  ],
])
  for (const [t, to, high] of rows) {
    const q = P.look(by(s), utc(t), place),
      way = (h, z) => [Math.cos(h * E.RAD) * Math.cos(z * E.RAD), Math.cos(h * E.RAD) * Math.sin(z * E.RAD), Math.sin(h * E.RAD)],
      off = E.angle(way(q.high, q.to), way(high, to));
    // after four days a station is two seconds early or late
    check(`${s} over ${place.name} at ${t} stands where JPL says`, off < (place === NEW_YORK ? 0.4 : 1.6), [off, q.high, q.to]);
  }
{
  const from = utc('2026-12-31T00:00:00'),
    l = P.passes(by('ISS'), from, NEW_YORK, 10);
  check(
    'ISS over New York: the first pass is on the morning of 31 December',
    iso(l[0].top.d).startsWith('2026-12-31T11:08'),
    iso(l[0].top.d),
  );
  check(
    'it goes from the west to the south-south-east',
    Math.abs(l[0].from.to - 266) < 2 && Math.abs(l[0].to.to - 162) < 2,
    l[0],
  );
  check(
    'it ends at 10° above the horizon',
    Math.abs(l[0].to.high - 10) < 0.1 && iso(l[0].to.d).startsWith('2026-12-31T11:11'),
    iso(l[0].to.d),
  );
  check(
    'and is brighter than any star',
    l[0].mag < -2.5 && l[0].mag > -4.5 && P.bright(l[0].mag) === 'Brighter than any star',
    l[0].mag,
  );
  check(
    'the pass of 1 January comes out of the shadow high in the sky',
    l[1].from.high > 30 && !P.look(by('ISS'), l[1].from.d - 3e-4, NEW_YORK).lit,
  );
  for (const [n, place] of Object.entries({ NEW_YORK, HONG_KONG, SYDNEY }))
    for (const s of stations) {
      const all = P.passes(s, from, place, 10),
        fine = all.every(
          p =>
            [p.from, p.top, p.to].every(q => q.high > 9.9 && q.lit && q.dark < -4.9) &&
            p.from.d <= p.top.d &&
            p.top.d <= p.to.d &&
            p.to.d - p.from.d < 9 / 1440,
        );
      check(`${s.short} over ${n}: every pass is high enough, in the sunlight and in the dark`, fine, all.length);
      // looking every 20 seconds: whatever can be seen for a minute must be in the list
      const seen = t => {
        const q = P.look(s, t, place);
        return q.high > 11 && q.lit && q.dark < -6 && q.mag < 3.8;
      };
      let missed = 0;
      for (let t = from; t < from + 10; t += 1 / 4320)
        if (seen(t) && seen(t + 1 / 1440) && !all.some(p => t > p.from.d - 1e-3 && t < p.to.d + 1e-3)) missed++;
      check(`${s.short} over ${n}: none is left out`, missed === 0, missed);
    }
  check('Hubble is never seen from London', !P.passes(by('Hubble'), from, { lat: 51.5, lon: 0 }, 10).length);
  check(
    'there is no place long after the orbit was measured',
    P.stationAt(by('ISS'), from + 40) === null && !P.passes(by('ISS'), from + 40, NEW_YORK).length,
  );
}

/* ---- comets ---- */
const file = JSON.parse(zlib.gunzipSync(await fs.readFile(path.join(root, 'data/universe/small/comets.json.gz')))),
  comets = C.readComets(file),
  comet = id => comets.find(c => c.id === id);
// AU from the Sun as JPL Horizons gives it
for (const [id, rows] of [
  [
    '2P/Encke',
    [
      [9860.5, 0.6746, 0.6892, 0.1836],
      [10073.5, 1.7503, -1.8018, -0.1711],
    ],
  ],
  [
    'C/2026 O1 (PANSTARRS)',
    [
      [9860.5, 2.4019, -1.3369, -1.1545],
      [10073.5, -1.0907, -0.7502, -0.7295],
    ],
  ],
  [
    '45P/Honda-Mrkos-Pajdusakova',
    [
      [9860.5, -0.0067, -3.1273, -0.0091],
      [10073.5, 0.7778, -0.238, -0.0595],
    ],
  ],
  [
    'C/1995 O1 (Hale-Bopp)',
    [
      [-1036.5, 0.0264, -0.0702, 1.0647],
      [-883.5, -0.3183, 1.3639, -1.636],
    ],
  ],
])
  for (const [d, ...v] of rows) {
    const p = C.cometAt(comet(id), d),
      off = Math.hypot(...p.map((x, i) => x - v[i]));
    check(`${id} is where JPL says on day ${d}`, off < 0.025, off);
  }
check(
  'Encke stands where JPL says over Greenwich on 15 January 2027',
  (() => {
    const d = utc('2027-01-15T18:00:00'),
      e = E.earthAt(d),
      [h, z] = E.sky(d, { lat: 51.48, lon: 0 }).look(E.toEq(C.cometAt(comet('2P/Encke'), d).map((x, i) => x - e[i])));
    return Math.abs(h - 26.28) < 0.2 && Math.abs(z - 235.19) < 0.2;
  })(),
);
{
  const l = C.cometEvents(comets, Date.UTC(2027, 0, 1), Date.UTC(2028, 0, 1)),
    on = (title, day) => l.some(e => e.title === title && Math.abs(e.t - Date.parse(day)) < 1.5 * 864e5);
  check(
    'the calendar has Encke at the Sun on 10 February 2027',
    on('Comet Encke closest to the Sun', '2027-02-10T05:00Z'),
    l.map(e => e.title),
  );
  check(
    'and C/2026 O1 on 18 July 2027, 1.50 AU away',
    on('Comet C/2026 O1 (PANSTARRS) closest to the Sun', '2027-07-18T10:00Z') &&
      /1\.50 AU/.test(l.find(e => /O1.*Sun/.test(e.title)).note),
  );
  check(
    'and says when a comet stands too close to the Sun',
    /too close to the Sun/.test(l.find(e => /Encke/.test(e.title)).note),
  );
  check('there are only a few in a year', l.length > 3 && l.length < 15, l.length);
  check(
    'far away in time there are none, because the orbits are not known that well',
    !C.cometEvents(comets, Date.UTC(1700, 0), Date.UTC(1701, 0)).length,
  );
  const hale = C.brightOn(comets, utc('1997-04-01T00:00:00'));
  check(
    'Hale-Bopp was the brightest in April 1997',
    hale[0]?.[0].id === 'C/1995 O1 (Hale-Bopp)' && hale[0][1] < 1,
    hale.map(([c, m]) => c.id + ' ' + m),
  );
}

/* ---- in the page ---- */
const site = await serve(p =>
    p.endsWith('data/sats.json')
      ? JSON.stringify({ updated: '2026-12-30T00:00:00Z', source: 'CelesTrak', data: ORBITS })
      : undefined,
  ),
  br = await browser(),
  text = (p, s) => p.locator(s).first().innerText(),
  tab = (p, name) => p.click(`.picklist [role=tab]:text-is("${name}")`),
  fact = (p, name) =>
    p.evaluate(n => [...document.querySelectorAll('.chosen dt')].find(d => d.textContent === n)?.nextSibling.textContent, name),
  names = p => p.evaluate(() => [...document.querySelectorAll('.stage canvas')].find(c => c.names).names.map(n => n[5])),
  /** Waits until a part of the page holds these words. The check after it says what is there instead. */
  shows = (p, where, words) =>
    p
      .waitForFunction(
        ([s, r]) => [...document.querySelectorAll(s)].some(e => new RegExp(r).test(e.textContent)),
        [where, words.source],
        { timeout: 8000 * SLOW },
      )
      .catch(() => {}),
  /** The same for the first thing in the list. */
  first = (p, words) =>
    p
      .waitForFunction(r => new RegExp(r).test(document.querySelector('.picklist .item')?.textContent), words.source, {
        timeout: 8000 * SLOW,
      })
      .catch(() => {}),
  /** Waits until a name stands in the picture. */
  drawn = (p, name) =>
    p
      .waitForFunction(
        n => [...document.querySelectorAll('.stage canvas')].find(c => c.names)?.names.some(x => x[5].includes(n)),
        name,
        { timeout: 8000 * SLOW },
      )
      .catch(() => {}),
  ready = async (opts, state) => {
    const ctx = await context(br, { clock: '2026-12-31T09:00:00Z', ...opts });
    await ctx.addInitScript(s => {
      if (!localStorage.getItem('hb.home')) for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v));
    }, state);
    const x = await open(ctx, site.base, '#/astro');
    await x.p.waitForSelector('.dates .item >> nth=5');
    return { ctx, ...x };
  };
async function sky() {
  const { ctx, p, errs } = await ready({ timezoneId: 'America/New_York' }, { 'hb.home': NEW_YORK, 'hb.astro.mode': 'sky' }),
    pass = p.locator('.dates .item').first();
  await p.waitForSelector('.dates h3:text("Space stations over New York")');
  await p.waitForFunction(() => /Space Station/.test(document.querySelector('.dates .item')?.textContent));
  const t = await pass.innerText();
  check(
    'the next pass over New York stands on top, on the clock of the device',
    /31 Dec 2026, 06:06/.test(t) && /for 4 min/.test(t),
    t,
  );
  check(
    'with its way across the sky and its brightness',
    /in the west, highest 30° high in the south-west, sets in the south/.test(t) && /Brighter than any star/.test(t),
    t,
  );
  await pass.click();
  await shows(p, '.clock', /06:08/);
  await drawn(p, 'ISS');
  check('a press goes to that moment', /31 Dec 2026, 06:08/.test(await text(p, '.clock')), await text(p, '.clock'));
  check('and shows the station in the sky', (await names(p)).includes('ISS'), await names(p));
  check(
    'with facts about it',
    /30° high in the south-west/.test(await fact(p, 'From New York')) && /km a second/.test(await fact(p, 'Speed')),
    await text(p, '.chosen'),
  );
  await shows(p, '.picklist', /Tiangong[^]*Hubble|Hubble[^]*Tiangong/);
  check(
    'the list has the three',
    (await text(p, '.picklist')).includes('Tiangong') && (await text(p, '.picklist')).includes('Hubble'),
  );
  // comets
  await tab(p, 'Comets');
  await first(p, /Encke[^]*Magnitude/);
  check(
    'Encke is the first in the list of comets',
    /2P\/Encke[^]*Magnitude about 1\d/.test(await text(p, '.picklist .item')),
    await text(p, '.picklist .item'),
  );
  await p.fill('.picklist input[type=search]', 'atlas 2025 n1');
  await first(p, /3I/);
  check('3I/ATLAS is found by its other name', /3I\/ATLAS/.test(await text(p, '.picklist .item')), await text(p, '.picklist'));
  await p.fill('.picklist input[type=search]', 'hale');
  await first(p, /Hale-Bopp/);
  await p.locator('.picklist .item').first().click();
  await shows(p, '.chosen', /1997/);
  check(
    'Hale-Bopp has its facts',
    /1997/.test(await fact(p, 'Closest to the Sun')) && /60 km/.test(await fact(p, 'Size')),
    await text(p, '.chosen'),
  );
  await p.selectOption('.dates select', 'comets');
  await p.waitForFunction(() => /Encke closest to the Sun/.test(document.querySelector('.dates').textContent), null, {
    timeout: 8000 * SLOW,
  });
  await p.click('.dates .item:has-text("Encke closest to the Sun")');
  await shows(p, '.clock', /10 Feb 2027/);
  check(
    'a date of a comet goes to that day and to the comet',
    /10 Feb 2027/.test(await text(p, '.clock')) && /Encke/.test(await text(p, '.chosen h3')),
    await text(p, '.clock'),
  );
  await p.evaluate(() => {
    const i = document.querySelector('.skytools input[type=datetime-local]');
    i.focus();
    i.value = '2027-04-01T10:00';
  });
  await p.click('.skytools >> text="Go to date"');
  await p.waitForSelector('.dates :text("Their orbit is only known"), .dates :text("Its orbit is only known")');
  await shows(p, '.dates', /only known from/); // the list is drawn once more when it is complete
  check(
    'far from the day of the orbits the page says so',
    /only known from 15 Dec 2026 to 12 Jan 2027/.test(await text(p, '.dates')),
    (await text(p, '.dates')).slice(0, 200),
  );
  check('no page errors', !errs.length, errs);
  await ctx.close();
}
async function solar() {
  const { ctx, p, errs } = await ready({ ...phone }, { 'hb.home': NEW_YORK });
  await tab(p, 'Comets');
  await p.locator('.picklist .item').first().click();
  await drawn(p, 'Encke');
  check(
    'on a phone a comet is shown in the solar system',
    (await names(p)).some(n => /Encke/.test(n)),
    await names(p),
  );
  check('the page is not wider than the phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  check('no page errors on the phone', !errs.length, errs);
  await ctx.close();
}
/** The Milky Way, the face of the Moon and the planets, on a summer night. */
async function look() {
  const ctx = await context(br, { clock: '2026-08-20T22:00:00Z', timezoneId: 'UTC' });
  await ctx.addInitScript(() => localStorage.setItem('hb.home', '{"name":"Madrid","lat":40.4,"lon":-3.7}'));
  const { p, errs } = await open(ctx, site.base, '#/astro/sky'),
    there = part =>
      p.waitForFunction(async k => (await import(new URL('js/astro/night.js', document.baseURI).href)).painted()[k], part, {
        timeout: 8000 * SLOW,
      }),
    /** Mean light of the left and of the right half of the sky above the ground. */
    light = () =>
      p.evaluate(() => {
        const c = [...document.querySelectorAll('.stage canvas')].find(c => c.names),
          g = c.getContext('2d'),
          half = x => {
            const a = g.getImageData(x, c.height * 0.1, c.width / 3, c.height * 0.5).data;
            let s = 0;
            for (let i = 0; i < a.length; i += 4) s += a[i] + a[i + 1] + a[i + 2];
            return s / (a.length / 4);
          };
        return { left: half(0), right: half(Math.floor((c.width * 2) / 3) - 1) };
      }),
    frames = () => p.evaluate(() => +[...document.querySelectorAll('.stage canvas')].find(c => c.names).dataset.frames);
  await drawn(p, 'Altair');
  await there('band');
  await there('moon');
  check(
    'the famous star clusters have their names in the wide view',
    (await names(p)).includes('Butterfly Cluster'),
    await names(p),
  );
  const on = await light(),
    n = await frames();
  await p.click('label:has-text("Milky Way")');
  await p.waitForFunction(n => +[...document.querySelectorAll('.stage canvas')].find(c => c.names).dataset.frames > n, n);
  // that picture may have been on its way before the press
  let off = await light();
  for (let i = 0; i < 20 * SLOW && !(on.right > off.right * 1.15); i++) (await p.waitForTimeout(150), (off = await light()));
  check('the Milky Way shines on the right, where Sagittarius is, and can be switched off', on.right > off.right * 1.15, [
    on,
    off,
  ]);
  await p.click('label:has-text("Milky Way")');
  // the Moon in the middle of the picture, close up: the lit side is on the right, and it has dark seas
  await p.locator('.picklist .item', { hasText: 'Moon' }).first().click();
  for (let i = 0; i < 12; i++) await p.click('[aria-label="Closer"]');
  await shows(p, '.chosen', /Moon/);
  const face = await p.evaluate(async () => {
    await new Promise(r => setTimeout(r, 300));
    const c = [...document.querySelectorAll('.stage canvas')].find(c => c.names),
      g = c.getContext('2d'),
      row = [],
      r = 0.13 * Math.min(c.width, c.height); // half of the Moon, as the picture shows two degrees now
    for (let x = -8; x <= 8; x++) {
      const a = g.getImageData(c.width / 2 + (x / 10) * r, c.height / 2, 1, 1).data;
      row.push(Math.round((a[0] + a[1] + a[2]) / 3));
    }
    return row;
  });
  check(
    'the Moon is lit from the side where the Sun went down',
    Math.min(...face.slice(11)) > 60 && Math.max(...face.slice(0, 5)) < 40,
    face,
  );
  check('and has dark seas', Math.min(...face.slice(11)) < 0.8 * Math.max(...face.slice(11)), face);
  await tab(p, 'Planets');
  await p.locator('.picklist .item', { hasText: 'Venus' }).first().click();
  check(
    'Venus says how bright it is',
    /Magnitude −4\.\d, brighter than every star/.test(await fact(p, 'Brightness')),
    await text(p, '.chosen'),
  );
  check('no page errors with the Milky Way', !errs.length, errs);
  await ctx.close();
}
try {
  await Promise.all([sky(), solar(), look()]);
} catch (e) {
  check('the test ran to its end', false, e.stack);
}
await br.close();
site.close();
done();
