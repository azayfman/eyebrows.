// Geoint: the calculations, and the screen with made-up answers from the outside services.
import { serve, browser, context, open, checks, phone, SLOW } from './lib.mjs';
import { bearing, dms, mapLinks, ringArea, shadowTimes, sunDay, trackFacts, utm } from '../js/inv/geotools.js';
import { sun } from '../js/core/geo.js';
import { moment } from '../js/crime/time.js';
import zoneOf from '../vendor/tz-lookup.js';
import { zip } from '../js/inv/evidence.js';
const { check, done } = checks('geoint');

/* ---- calculations ---- */
check(
  'seconds never read 60',
  dms(40.99999999, 'N', 'S') === '41°0′0.0″N' && dms(-0.0166666, 'E', 'W') === '0°1′0.0″W',
  dms(40.99999999, 'N', 'S'),
);
check(
  'a grid reference is right to the metre',
  utm(48.858222, 2.2945) === 'Zone 31 north, 448252 m east, 5411935 m north',
  utm(48.858222, 2.2945),
);
check('there is no zone 61', /^Zone 1 /.test(utm(10, 180)), utm(10, 180));
check('Bergen is in the wide zone 32', utm(60, 5) === 'Zone 32 north, 276980 m east, 6658157 m north', utm(60, 5));
check('Svalbard has zones of its own', /^Zone 33 /.test(utm(78, 10)) && /^Zone 31 /.test(utm(78, 8)));
check('no grid reference at the poles', utm(85, 0) === null && utm(-81, 0) === null);
const L = Object.fromEntries(mapLinks(52.5, 13.4));
check('Yandex gets longitude first, and a pin', /ll=13\.4\d*,52\.5\d*&pt=13\.4\d*,52\.5/.test(L.Yandex), L.Yandex);
check('Google gets latitude first, and a pin', /query=52\.5\d*,13\.4/.test(L['Google Maps']), L['Google Maps']);
check('Bing shows a pin', /sp=point\.52\.5\d*_13\.4/.test(L.Bing), L.Bing);
{
  const at = s => Date.parse(s + ':00Z'),
    near = (a, b) => Math.abs(a - b) < 3 * 6e4;
  let d = sunDay(at('2026-06-21T12:00'), 52.52, 13.4);
  check(
    'sunrise and sunset in Berlin at midsummer',
    near(d.rise, at('2026-06-21T02:43')) && near(d.set, at('2026-06-21T19:33')),
    d,
  );
  d = sunDay(at('2026-06-21T12:00'), 69.65, 18.95);
  check('Tromsø has midnight sun', !d.rise && !d.set && d.low > 0, d);
  d = sunDay(at('2026-12-21T12:00'), 69.65, 18.95);
  check('and polar night', !d.rise && !d.set && d.high < 0, d);
  d = sunDay(at('2026-06-21T00:00'), -36.8, 174.7);
  check('sunrise in New Zealand is on the day before in UTC', new Date(d.rise).toISOString().startsWith('2026-06-20T19:3'), d);
  const t = at('2026-03-10T09:30'),
    s = sun(t, 48, 11),
    r = shadowTimes({ day: '2026-03-10', lat: 48, lon: 11, dir: (s.az + 180) % 360, len: 1 / Math.tan((s.alt * Math.PI) / 180) });
  check('a shadow gives its time back', r.length === 1 && r[0][0] <= t && r[0][1] >= t && r[0][1] - r[0][0] < 40 * 6e4, r);
}
/* Worked out with PyEphem 4 (its own theory of the Sun): place, zone, day, time there; height and direction of the Sun then;
   sunrise, sunset and highest point in UTC on that day of the clocks there. Horizon at -50′ for the middle of the Sun, no air. */
for (const [name, lat, lon, zone, day, at, alt, az, rise, set, top] of [
  [
    'Paris',
    48.8583,
    2.2945,
    'Europe/Paris',
    '2026-06-21',
    '15:30',
    58.161,
    225.786,
    '06-21T03:47:10',
    '06-21T19:58:06',
    '06-21T11:52:38',
  ],
  [
    'Sydney',
    -33.8568,
    151.2153,
    'Australia/Sydney',
    '2026-12-21',
    '09:00',
    38.515,
    94.48,
    '12-20T18:40:39',
    '12-21T09:05:20',
    '12-21T01:52:59',
  ],
  [
    'Kathmandu',
    27.7172,
    85.324,
    'Asia/Kathmandu',
    '2019-03-10',
    '16:45',
    17.523,
    255.456,
    '03-10T00:34:27',
    '03-10T12:24:10',
    '03-10T06:29:06',
  ],
  // the clocks change that day
  [
    'New York',
    40.7128,
    -74.006,
    'America/New_York',
    '2026-03-08',
    '12:00',
    42.072,
    157.336,
    '03-08T11:18:52',
    '03-08T22:55:10',
    '03-08T17:06:42',
  ],
  // the Sun sets just after midnight and rises again
  [
    'Reykjavik',
    64.1466,
    -21.9426,
    'Atlantic/Reykjavik',
    '2026-06-21',
    '20:00',
    17.763,
    287.252,
    '06-21T02:55:12',
    '06-21T00:03:46',
    '06-21T13:29:36',
  ],
  [
    'Singapore',
    1.3521,
    103.8198,
    'Asia/Singapore',
    '2014-09-23',
    '18:00',
    14.275,
    269.53,
    '09-22T22:53:58',
    '09-23T11:00:26',
    '09-23T04:57:12',
  ],
  [
    'Ushuaia',
    -54.8019,
    -68.303,
    'America/Argentina/Ushuaia',
    '2026-06-21',
    '13:00',
    11.397,
    8.201,
    '06-21T12:58:51',
    '06-21T20:11:16',
    '06-21T16:35:04',
  ],
]) {
  const next = new Date(Date.parse(day) + 864e5).toISOString().slice(0, 10),
    t = moment(`${day}T${at}`, zone),
    s = sun(t, lat, lon),
    d = sunDay(t, lat, lon, [moment(day, zone), moment(next, zone)]),
    off = (a, b) => Math.abs(a - Date.parse(`${day.slice(0, 5)}${b}Z`)) / 6e4;
  check(`the Sun over ${name} stands where it should`, Math.abs(s.alt - alt) < 0.02 && Math.abs(s.az - az) < 0.03, s);
  check(
    `sunrise, sunset and noon in ${name} are right to a good minute`,
    off(d.rise, rise) < 1.2 && off(d.set, set) < 1.2 && off(d.top, top) < 1.2,
    d,
  );
  // Ushuaia lies at the border of Chile, where the small map of zones is off; on the screen Open-Meteo corrects that
  if (name !== 'Ushuaia')
    check(`the time zone of ${name} is found without asking anybody`, zoneOf(lat, lon) === zone, zoneOf(lat, lon));
}
{
  // two kilometres north in 20 minutes, 30 m up and 10 m down, with a metre of noise
  const at = i => Date.parse('2026-05-01T10:00:00Z') + i * 6e4,
    l = Array.from({ length: 21 }, (_, i) => [
      2,
      48 + (i * 0.1) / 111.195,
      i < 16 ? 100 + i * 2 + (i % 2) : 131 - (i - 15) * 2,
      at(i),
    ]),
    f = trackFacts([l]);
  check(
    'a track gives its speed, heights and climb',
    f.from === at(0) &&
      f.to === at(20) &&
      f.seconds === 1200 &&
      Math.abs(f.speed - 6) < 0.02 &&
      Math.abs(f.top - 6) < 0.02 &&
      f.low === 100 &&
      f.high === 131 &&
      Math.abs(f.up - 30) < 3 &&
      Math.abs(f.down - 10) < 3,
    f,
  );
  check('a track that only knows zeros has no heights', trackFacts([[[1, 1, 0, null], [1, 2, 0, null]]]) === null); // prettier-ignore
}
check('directions', Math.round(bearing([0, 0], [0, 1])) === 90 && Math.round(bearing([0, 179.5], [0, -179.5])) === 90);
check('an area', Math.abs(ringArea([[0, 0], [1, 0], [1, 1], [0, 1]]) - 12364) < 10); // prettier-ignore
check('an area round a pole', Math.abs(ringArea([[0, 60], [90, 60], [180, 60], [-90, 60]]) / 1e6 - 34.17) < 0.05); // prettier-ignore
check('a large area with straight sides', Math.abs(ringArea([[0, 0], [90, 0], [0, 90]]) / 1e6 - 40.59) < 0.05); // prettier-ignore

/* ---- the screen ---- */
const srv = await serve(),
  br = await browser({ maps: true }),
  asked = [],
  flown = [],
  // five versions of the satellite picture; at a spot only those of 2024 and 2018 really show another one
  way = Object.fromEntries(
    ['2014-02-20', '2018-06-27', '2022-02-28', '2024-10-10', '2026-12-17'].map((d, i) => [
      (i + 1) * 10,
      {
        itemTitle: `World Imagery (Wayback ${d})`,
        itemURL: `https://example.test/${(i + 1) * 10}/{level}/{row}/{col}`,
        metadataLayerUrl: `https://metadata.test/m${(i + 1) * 10}`,
      },
    ]),
  );
const told = [],
  spans = [];
let height = { elevation: [34] },
  mute = false, // no answer about when a picture was taken
  zone = null, // what Open-Meteo says about the time zone
  sky = false,
  past = null,
  wayback = null,
  photon = {
    features: [
      ['Springfield', 'Illinois', 39.8, -89.6],
      ['Springfield', 'Missouri', 37.2, -93.3],
    ].map(([name, state, lat, lon]) => ({
      properties: { name, state, country: 'United States', type: 'city', countrycode: 'US' },
      geometry: { coordinates: [lon, lat] },
    })),
  };
const answers = {
    'photon.komoot.io': () => photon,
    'nominatim.openstreetmap.org/search': () => (photon ? [] : null),
    'nominatim.openstreetmap.org/reverse': async u => {
      const lat = +new URL(u).searchParams.get('lat');
      if (lat === 10) await new Promise(r => setTimeout(r, 900)); // slow: the pin has moved on by then
      return lat === 0 ? { error: 'Unable to geocode' } : lat === 20 ? null : { display_name: `Street of ${lat}, Town, Land` };
    },
    'api.open-meteo.com/v1/elevation': () => height,
    waybackconfig: () => wayback,
    // which version put this picture there: 50 -> 40, 30 -> 20, and before that there was none
    'MapServer/tilemap/': u => {
      const id = +/tilemap\/(\d+)/.exec(u)[1];
      return id > 30
        ? { data: [1], select: [40], size: [900] }
        : id > 10
          ? { data: [1], select: [20], size: [800] }
          : { data: [0] };
    },
    'metadata.test/m': u => {
      const [, id, layer] = /m(\d+)\/(\d+)\/query/.exec(u);
      if (mute) return null;
      told.push(+layer);
      // the closest table is empty here, as it often is
      if (+layer < 6) return { features: [] };
      return {
        features: [
          {
            attributes:
              id === '20'
                ? {
                    SRC_DATE2: Date.parse('2018-05-06'),
                    NICE_DESC: 'Vantor',
                    SRC_DESC: 'WV03_VNIR',
                    SAMP_RES: 0.3,
                    SRC_ACC: 10.3,
                  }
                : { SRC_DATE2: Date.parse('2025-04-12'), NICE_DESC: 'Vantor', SRC_DESC: 'GE01', SAMP_RES: 0.3, SRC_ACC: 8.47 },
          },
        ],
      };
    },
    'api.open-meteo.com/v1/forecast': () => zone && { timezone: zone },
    'stac/v1/search': u => {
      const { searchParams: s } = new URL(u),
        radar = /sentinel-1/.test(s.get('collections')),
        shot = (id, day, cloud, lon = 1) => ({
          id,
          bbox: [lon - 1, 0, lon + 1, 2],
          properties: { datetime: `2026-12-${day}Z`, ...(!radar && { 'eo:cloud_cover': cloud }) },
        });
      flown.push(s.get('intersects'));
      spans.push(s.get('datetime'));
      if (past)
        return {
          features: past.map((d, i) => ({
            id: 'O' + i,
            bbox: [0, 0, 2, 2],
            properties: { datetime: d + 'T10:00:00Z', ...(!radar && { 'eo:cloud_cover': 5 }) },
          })),
        };
      if (!sky) return null;
      return {
        features: radar
          ? [shot('R1', '21T22:50:00')]
          : [shot('P1', '20T10:00:04', 71), shot('P1b', '20T10:00:19', 80), shot('P2', '17T10:00:00', 0.4)],
      };
    },
    'api/interpreter': (u, r) => {
      const far = +/around:(\d+)/.exec(decodeURIComponent(r.postData()))[1];
      asked.push(far);
      // 25 km holds more than fits; the closest is only in the small answer
      if (far > 9000)
        return {
          elements: Array.from({ length: 500 }, (_, i) => ({ type: 'node', id: i, lat: 1.1 + i / 1e5, lon: 1, tags: {} })),
        };
      return {
        elements: [
          { type: 'node', id: 9001, lat: 1.03, lon: 1, tags: { name: 'Far one' } },
          { type: 'node', id: 9000, lat: 1.001, lon: 1, tags: { name: 'Near one' } },
        ],
      };
    },
  },
  // without flying from place to place: a click while the map moves is no click
  ctx = await context(br, { answers, reducedMotion: 'reduce' }),
  { p, errs } = await open(ctx, srv.base, '#/investigate/geoint'),
  q = p.getByLabel('Coordinates, map link or place'),
  go = async t => {
    await q.fill(t);
    await q.press('Enter');
  },
  side = p.locator('.panel', { has: p.getByRole('heading', { name: 'Geolocation' }) }),
  sees = (l, re, ms = 6000) =>
    l
      .filter({ hasText: re })
      .first()
      .waitFor({ timeout: ms })
      .then(
        () => true,
        () => false,
      ),
  text = async l => (await l.innerText()).slice(0, 700);
await p.locator('.gwrap .maplibregl-map').waitFor();
await side.getByText('Drop a pin first.').waitFor();
check('older pictures wait for a pin', await sees(p.locator('.gbar'), /Older satellite pictures: set a pin first/));

await go('Springfield');
check(
  'the place that was used is named',
  await sees(p.locator('.gsaid'), /Shown: Springfield, .*United States/),
  await text(p.locator('.gsaid')),
);
const other = p.locator('.gsaid').getByRole('button', { name: /Illinois/ });
check('other places of that name are offered', await sees(p.locator('.gsaid .btn'), /Illinois/), await text(p.locator('.gsaid')));
await other.click({ timeout: 2000 }).catch(() => {});
check(
  'and can be chosen',
  (await sees(side, /39\.\d+, -89\.\d+/)) && /Shown: Springfield, Illinois/.test(await text(p.locator('.gsaid'))),
  await text(p.locator('.gsaid')),
);
check(
  'the other parts of the app can start at the place that was searched',
  await p.evaluate(async () => {
    const x = (await import(new URL('js/core/here.js', document.baseURI))).here();
    return x.by === 'geoint' && x.name === 'Springfield' && Math.round(x.lat) === 40;
  }),
);
check('missing older pictures are said, with another try', await sees(p.locator('.gbar'), /not available right now/));
wayback = way;
await p.locator('.gbar').getByRole('button', { name: 'Try again' }).click();
const TAKEN = /Taken 12 Apr 2025 by GeoEye-1, 30 cm a dot, position good to about 8 m\./;
check(
  'and they come back, with the day the newest was taken',
  await sees(p.locator('.gbar'), TAKEN),
  await text(p.locator('.gbar')),
);
check(
  'the same stands in the list of the spot',
  await sees(side, /Satellite picture\s*Taken 12 Apr 2025 by GeoEye-1/),
  await text(side),
);
photon = { features: [] };
await go('Qzxqzx Vfwvfw II');
check('nothing found is said', await sees(p.locator('.gsaid'), /No place called/), await text(p.locator('.gsaid')));
photon = null;
await go('Qzxqzx Vfwvfw III');
check(
  'a search that failed is not "nothing found"',
  await sees(p.locator('.gsaid'), /place search gave no answer/),
  await text(p.locator('.gsaid')),
);

await go('10, 20');
await p.waitForTimeout(250);
await go('30, 40');
await sees(side, /Street of 30/);
await p.waitForTimeout(1000);
check(
  'a slow answer about the last pin is dropped',
  /Street of 30/.test(await text(side)) && !/Street of 10/.test(await text(side)),
  await text(side),
);
const names = () =>
  p.evaluate(async () => [...(await import(new URL('js/inv/model.js', document.baseURI))).M.c.nodes.map(n => n.label)]);
await go('0, -30');
check('the sea has no address', await sees(side, /No address here/), await text(side));
await side.getByRole('button', { name: 'Add to graph' }).click();
height = null;
await go('20, 21');
check(
  'a failed source is said in plain words, with another try',
  (await sees(side, /Address\s*No answer from the source\./)) && (await sees(side, /Height\s*No answer from the source\./)),
  await text(side),
);
await side.getByRole('button', { name: 'Add to graph' }).click();
check(
  'an error text never becomes the name of a place',
  (n => n.length === 2 && n.every(x => /^-?\d+\.\d+, -?\d+\.\d+$/.test(x)))(await names()),
  await names(),
);

/* older satellite pictures */
{
  const bar = p.locator('.gbar'),
    pick = bar.getByLabel('Satellite picture'),
    older = bar.getByRole('button', { name: '‹ Older' });
  await bar.getByRole('button', { name: 'Older satellite pictures' }).click();
  check(
    'only versions that show another picture are offered',
    await sees(bar, /2 different pictures since 2014/),
    await text(bar),
  );
  await p.waitForFunction(() => /6 May 2018/.test(document.querySelector('.gbar select')?.textContent));
  check(
    'each with the day it was taken',
    (await pick.locator('option').allTextContents()).join('|') === 'Newest, taken 12 Apr 2025|taken 6 May 2018',
    await pick.locator('option').allTextContents(),
  );
  const loads = p.waitForRequest(/example\.test\/20\//, { timeout: 8000 }).then(() => true, () => false); // prettier-ignore
  await older.click();
  check(
    'the older one comes with its own words',
    await sees(bar, /Taken 6 May 2018 by WorldView-3, 30 cm a dot, position good to about 10 m\./),
    await text(bar),
  );
  const follows = re =>
    side
      .getByRole('tab', { name: 'Spot' })
      .click()
      .then(() => sees(side, re));
  check(
    'the list beside the map speaks of the picture on the map too',
    await follows(/Satellite picture\s*Taken 6 May 2018 by WorldView-3.*This is an older picture, chosen above the map\./),
    await text(side),
  );
  check('and is put on the map', await loads);
  check('there is nothing older', (await older.isDisabled()) && (await bar.getByRole('button', { name: 'Newer ›' }).isEnabled()));
  await bar.getByRole('button', { name: 'Side by side' }).click();
  await p.locator('.swipe canvas').waitFor();
  check(
    'two of them can be compared, the older one on the left',
    (await p.locator('.twonames .tag').allInnerTexts()).join('|') === 'taken 6 May 2018|Newest, taken 12 Apr 2025',
    await p.locator('.twonames .tag').allInnerTexts(),
  );
  check(
    'and both are dated',
    (await sees(bar, /Left: taken 6 May 2018 by WorldView-3.* Right: taken 12 Apr 2025 by GeoEye-1/)) &&
      (await sees(side, /Two pictures side by side\. Left: taken 6 May 2018/)),
    [await text(bar), await text(side)],
  );
  const line = p.getByLabel('Move the line between the two pictures');
  await line.focus();
  await line.press('Home');
  check(
    'the line between them can be pushed, also with the keys',
    /inset\(0(px)? 100% 0(px)? 0(px)?\)/.test(await p.locator('.swipe').evaluate(e => e.style.clipPath)),
  );
  await bar.getByRole('button', { name: 'One picture' }).click();
  await p.locator('.swipe').waitFor({ state: 'detached' });
  await bar.getByRole('button', { name: 'Newer ›' }).click();
  await sees(bar, TAKEN);
  check(
    'back at the newest, the list says so again',
    (await sees(side, TAKEN)) && !/older picture|side by side/.test(await text(side)),
    await text(side),
  );
  mute = true;
  await go('41.88, -87.63');
  const silent = /When it was taken could not be asked\./;
  check(
    'without an answer about the day, both say that, and nothing of the place before',
    (await sees(bar, silent, 20000)) && (await sees(side, silent)) && !/12 Apr 2025 by|Asking/.test(await side.innerText()),
    [await text(bar), await text(side)],
  );
  mute = false;
  await bar.getByRole('button', { name: 'Try again' }).first().click();
  check('asked again, the answer comes', (await sees(bar, TAKEN)) && (await sees(side, TAKEN)), await text(bar));
}

/* Sun */
await side.getByRole('tab', { name: 'Sun and shadow' }).click();
await go('69.65, 18.95');
const time = side.getByLabel('Date and time'),
  clock = side.getByLabel('Which clock'),
  set = async t => {
    await time.fill(t);
    await time.press('Tab');
  };
await set('2026-06-21T12:00');
check('midnight sun is said', await sees(side, /Sunrise\s*None, the Sun stays up all day/), await text(side));
check('true north is mentioned', /count from true north/.test(await side.innerText()));
await go('-36.8, 174.7');
check(
  'the chosen time stays, on the clock of the new place',
  (await sees(side, /Sunrise\s*07:3\d \(19:3\d UTC on 20 Jun 2026\)/)) && (await time.inputValue()) === '2026-06-21T12:00',
  await text(side),
);
await go('48.8583, 2.2945');
await set('2026-06-21T15:30');
check(
  'the Sun over Paris is told in the time of Paris, with UTC beside it',
  (await sees(side, /Sunrise\s*05:47 \(03:47 UTC\)/)) &&
    /13:30 UTC on 21 Jun 2026[\s\S]*Sun height\s*58\.2°[\s\S]*Highest\s*13:5[23] \(11:5[23] UTC\), 65°[\s\S]*Sunset\s*21:58 \(19:58 UTC\)/.test(
      await side.innerText(),
    ),
  await text(side),
);
check(
  'the clock that is meant is named',
  /Local time, UTC\+2 \(Europe\/Paris\)/.test(await clock.locator('option').first().innerText()),
  await clock.innerText(),
);
await clock.selectOption('utc');
check('the same moment on another clock', (await time.inputValue()) === '2026-06-21T13:30', await time.inputValue());
check('and all answers follow', await sees(side, /Sunrise\s*03:47 UTC/), await text(side));
await clock.selectOption('place');
await set('2026-03-29T02:30');
check(
  'an hour that was skipped is named',
  await sees(side, /set forward that night, so 02:30 did not exist there/),
  await text(side),
);
await set('2026-10-25T02:30');
check('and one that came twice', await sees(side, /showed this time twice\. This is the first time/), await text(side));
await side.getByRole('button', { name: 'Use the second' }).click();
check(
  'of which the second can be chosen',
  await sees(side, /01:30 UTC on 25 Oct 2026[\s\S]*This is the second time/),
  await text(side),
);
{
  // the shadow of an upright stick at 15:30 on that day, from the reference above
  await set('2026-06-21T15:30');
  const dir = side.getByLabel('Direction the shadow points in degrees'),
    len = side.getByLabel('Shadow length divided by the height of the object'),
    work = side.getByRole('button', { name: 'Work out the time' });
  await dir.fill('45.8');
  await len.fill('0.62');
  await work.click();
  check(
    'a shadow gives the time back, for the day chosen above',
    await sees(side, /On 21 Jun 2026:\s*Between 15:2\d \(13:2\d UTC\) and 15:3\d \(13:3\d UTC\)/),
    await text(side),
  );
  await set('2026-12-31T12:00');
  check('an answer for another day does not stay', !/Between/.test(await side.innerText()));
  await work.click();
  check('where nothing fits, the day is named', await sees(side, /No time on 31 Dec 2026 fits/), await text(side));
  await dir.fill('');
  await len.fill('');
}
zone = 'Europe/Madrid';
await go('43.35, -1.78'); // at the border of France and Spain
check('Open-Meteo corrects the zone at a border', await sees(clock, /Europe\/Madrid/), await clock.innerText());
zone = null;
await set('');
check(
  'an empty date asks for one',
  (await sees(side, /Choose a date and a time/)) && !/NaN|Invalid/.test(await side.innerText()),
);
await side.getByLabel('Direction the shadow points in degrees').fill('500');
await side.getByRole('button', { name: 'Work out the time' }).click();
check('an impossible direction is refused', await sees(side, /between 0 and 360 degrees/));

/* Nearby */
await side.getByRole('tab', { name: 'Nearby' }).click();
await go('1, 1');
await side.getByLabel('How far').selectOption('25');
await side.getByRole('button', { name: 'Find' }).click();
check(
  'too many results: the closest are asked for',
  (await sees(side, /only the closest are shown/)) && /Near one[\s\S]*Far one/.test(await side.innerText()),
  [asked, await text(side)],
);
check('with smaller and smaller circles', asked.length === 2 && asked[1] < asked[0], asked);
{
  const bubble = p.locator('.gname'),
    at = () => side.locator('[role=status]').filter({ hasText: 'earlier pin' });
  await side.locator('tr.pick').filter({ hasText: 'Near one' }).click();
  check(
    'a line of the list names its dot on the map',
    await sees(bubble, /Near one\s*Security camera\s*111 m north of the pin/),
    await text(bubble),
  );
  await bubble.getByRole('button', { name: 'Close popup' }).click();
  await p.waitForTimeout(400);
  const b = await p.locator('.gmap').boundingBox();
  await p.mouse.click(b.x + b.width / 2 + 5, b.y + b.height / 2 + 4); // beside the middle of the dot
  check('and a press on the dot does too, without moving the pin', (await sees(bubble, /Near one/)) && !(await at().count()));
  await p.mouse.click(b.x + b.width / 2 + 200, b.y + b.height / 2 + 150);
  check(
    'a new pin keeps the results and says whose they are',
    await sees(side, /These are around the earlier pin, .* from here\. Search around the new pin/),
    await text(side),
  );
  check(
    'with the list and the choice',
    /Near one[\s\S]*Far one/.test(await side.innerText()) && (await side.getByLabel('How far').inputValue()) === '25',
  );
  await side.getByRole('tab', { name: 'Spot' }).click();
  await side.getByRole('tab', { name: 'Nearby' }).click();
  check('also after looking at another tab', /Near one/.test(await side.innerText()));
}
answers['api/interpreter'] = () => null;
await side.getByLabel('What to find').selectOption({ index: 3 });
await side.getByRole('button', { name: 'Find' }).click();
check(
  'no answer is not "0 results"',
  (await sees(side, /did not answer, so nothing was checked/, 9000)) && !/0 results/.test(await side.innerText()),
  await text(side),
);

/* Files */
await side.getByRole('tab', { name: 'Import' }).click();
const load = async (name, body) => {
    const [c] = await Promise.all([p.waitForEvent('filechooser'), side.getByRole('button', { name: 'Choose a file' }).click()]);
    await c.setFiles({ name, mimeType: '', buffer: Buffer.from(body) });
  },
  imported = async (name, body, re) => {
    await load(name, body);
    const ok = await sees(side, re);
    return ok || (await text(side));
  },
  line = [[1, 1, 100], [1, 2, 120], [1, 3, 90]], // prettier-ignore
  geo = (...g) =>
    JSON.stringify({ type: 'FeatureCollection', features: g.map(geometry => ({ type: 'Feature', geometry, properties: {} })) });
let r = await imported(
  'heights.geojson',
  geo({ type: 'LineString', coordinates: line }, null, { type: 'Point', coordinates: [] }),
  /heights\.geojson\s*Shapes\s*1\s*Points\s*3\s*Length\s*222 km/,
);
check('heights are not read as positions, and empty shapes are left out', r === true, r);
r = await imported(
  'group.geojson',
  JSON.stringify({
    type: 'GeometryCollection',
    geometries: [
      { type: 'MultiLineString', coordinates: [line, line] },
      { type: 'Point', coordinates: [5, 95] },
    ],
  }),
  /group\.geojson\s*Shapes\s*1\s*Points\s*6\s*Length\s*445 km[\s\S]*1 point left out/,
);
check('grouped shapes, their length, and a point that is not on Earth', r === true, r);
const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2"><Document>
<Placemark><name>Yard</name><Polygon><outerBoundaryIs><LinearRing><coordinates>0,0,0 1,0,0 1,1,0 0,1,0 0,0,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
<Placemark><name>Two</name><MultiGeometry><Point><coordinates>3,3</coordinates></Point><Point><coordinates>4,4</coordinates></Point></MultiGeometry></Placemark>
<Placemark><gx:Track><gx:coord>5 5 0</gx:coord><gx:coord>5 6 0</gx:coord></gx:Track></Placemark></Document></kml>`;
r = await imported('a.kml', kml, /a\.kml\s*Shapes\s*4\s*Points\s*9\s*Length\s*111 km\s*Area\s*12,36\d km²/);
check('KML areas, groups and tracks', r === true, r);
r = await imported('b.kmz', new Uint8Array(await (await zip([['doc.kml', kml]])).arrayBuffer()), /b\.kmz\s*Shapes\s*4/);
check('KMZ', r === true, r);
r = await imported(
  'c.gpx',
  '<gpx xmlns="http://www.topografix.com/GPX/1/1"><wpt lat="1" lon="2"><name>Hut</name></wpt><trk><name>Walk</name><trkseg><trkpt lat="1" lon="1"/><trkpt lat="1.01" lon="1"/></trkseg></trk></gpx>',
  /c\.gpx\s*Shapes\s*2\s*Points\s*3\s*Length\s*1\.11 km/,
);
check('GPX', r === true, r);
r = await imported(
  'walk.gpx',
  `<gpx xmlns="http://www.topografix.com/GPX/1/1"><wpt lat="48.8583" lon="2.2945"><ele>35</ele><time>2026-05-01T10:02:00Z</time><name>Meeting point</name></wpt><wpt lat="48.86" lon="2.30"/>
<trk><name>Walk</name><trkseg>${Array.from({ length: 11 }, (_, i) => `<trkpt lat="${48.85 + i * 0.001}" lon="2.29"><ele>${40 + i * 4}</ele><time>2026-05-01T10:${String(i).padStart(2, '0')}:00Z</time></trkpt>`).join('')}</trkseg></trk></gpx>`,
  /walk\.gpx[\s\S]*Start\s*1 May 2026, 12:00 \(10:00 UTC\)\s*End\s*12:10 \(10:10 UTC\)\s*Time taken\s*10 minutes\s*Speed\s*6\.7 km\/h on average, up to 6\.7 km\/h\s*Heights\s*40 m to 80 m, 40 m up and 0 m down\s*Clock\s*Europe\/Paris, UTC\+2/,
);
check('a track says when it was, how fast and how high', r === true, r);
{
  const place = side.getByRole('button', { name: /Meeting point/ }),
    bubble = p.locator('.gname');
  check(
    'its places are listed with their times',
    /1 May 2026, 12:02 \(10:02 UTC\)/.test(await place.innerText()),
    await place.innerText(),
  );
  check('one without a name gets a number', await side.getByRole('button', { name: 'Place 2' }).isVisible());
  await place.click();
  check(
    'a press goes there and names it',
    await sees(bubble, /Meeting point\s*walk\.gpx\s*1 May 2026, 12:02 \(10:02 UTC\)\s*35 m high/),
    await text(bubble),
  );
  await bubble.getByRole('button', { name: 'Close popup' }).click();
}
await side.getByRole('button', { name: 'Remove walk.gpx from the map' }).click();
for (const [name, body, re] of [
  ['x.geojson', '{"type":"FeatureCollection","features":[{"type":"Feature","geometry":null}]}', /no positions in this file/],
  ['y.geojson', geo({ type: 'Point', coordinates: [500000, 5400000] }), /not latitude and longitude in degrees/],
  ['z.gpx', '<gpx><trk>', /damaged or is not a GPX/],
  ['w.json', '{"type":', /not complete GeoJSON/],
  ['v.kmz', await (await zip([['a.txt', 'x']])).arrayBuffer().then(b => new Uint8Array(b)), /no KML file inside/],
]) {
  await load(name, body);
  check(`${name} is refused with a sentence`, await sees(p.locator('#toasts'), re), await p.locator('#toasts').allInnerTexts());
}
await side.getByRole('button', { name: 'Remove c.gpx from the map' }).click();
check('a file can be removed again', !/c\.gpx/.test(await side.innerText()) && /b\.kmz/.test(await side.innerText()));
await side.getByRole('tab', { name: 'Spot' }).click();
await side.getByRole('tab', { name: 'Import' }).click();
check('the list of files stays', /b\.kmz/.test(await side.innerText()));

/* Measuring */
await p.waitForFunction(() => !document.querySelector('#toasts').childElementCount); // a message can lie over the map
await p.getByRole('button', { name: 'Measure' }).click();
const box = await p.locator('.gwrap canvas').boundingBox(),
  hit = (x, y) => p.mouse.click(box.x + box.width * x, box.y + box.height * y),
  m = p.locator('.gmeas');
await hit(0.4, 0.5);
check('the first point is confirmed', await sees(m, /the next point/), await text(m));
await hit(0.6, 0.5);
await p.waitForTimeout(350); // two quick clicks would zoom
check('one line has a length and a direction', await sees(m, /\d k?m, towards \d+° \(/), await text(m));
await hit(0.6, 0.7);
check('three points have parts and an area', await sees(m, /Total .* last part .* towards 180° .*area inside/), await text(m));
await p.getByRole('button', { name: 'Undo' }).click();
check('the last point can be taken back', !/Total/.test(await text(m)), await text(m));
await p.getByRole('button', { name: 'Stop measuring' }).click();
await side.getByRole('tab', { name: 'Spot' }).click();
await side.getByRole('button', { name: 'Pin the middle of the map' }).click();
check('a pin can be set without a mouse', await sees(side, /Coordinates\s*-?\d/));
check(
  'it is said what is sent to whom',
  /photon\.komoot\.io[\s\S]*Open-Meteo/.test(
    await side
      .locator('details')
      .last()
      .evaluate(e => e.textContent),
  ),
);

/* ---- pictures of the last weeks ---- */
{
  const bar = p.locator('.gbar');
  await go('1.0, 1.0');
  await side.getByRole('tab', { name: 'New pictures' }).click();
  check('new pictures that cannot be listed are said, with another try', await sees(side, /No pictures: /));
  sky = true;
  for (let i = 2; i--;) await side.getByRole('button', { name: 'Try again' }).first().click();
  const b = side.locator('[data-pic]');
  await b.nth(2).waitFor();
  check(
    'the newest pictures of the spot are listed, one of each flight, with their clouds',
    (await b.allInnerTexts()).join('|').replace(/\s+/g, ' ') === '20 Dec 71% cloud|17 Dec 0% cloud|21 Dec' &&
      flown.at(-1).includes('[1,1]'),
    [await b.allInnerTexts(), flown.at(-1)],
  );
  check(
    'a cloudy one stands back',
    (await b.first().getAttribute('data-dull')) != null && (await b.nth(1).getAttribute('data-dull')) == null,
  );
  await b.first().click();
  check('one can be put on the map, with its date', await sees(bar, /Photo, 2026-12-20, 10:00 UTC/), await text(bar));
  await bar.getByRole('button', { name: 'Older', exact: true }).click();
  check('older ones are one press away', await sees(bar, /Photo, 2026-12-17, 10:00 UTC/), await text(bar));
  check(
    'the list marks the one shown, and there is nothing older',
    (await b.nth(1).getAttribute('aria-pressed')) === 'true' &&
      (await b.first().getAttribute('aria-pressed')) === 'false' &&
      (await bar.getByRole('button', { name: 'Older', exact: true }).isDisabled()),
  );
  // around a day in the past
  const day = side.getByLabel('Around this day'),
    show = side.getByRole('button', { name: 'Show', exact: true });
  past = ['2016-06-02', '2016-06-19', '2016-07-08'];
  await day.fill('2016-06-20');
  await show.click();
  check(
    'pictures of a day long ago can be asked for, and the closest is marked',
    (await sees(side, /19 Jun 2016 5% cloud closest/)) && /2016-05-21T00:00:00Z\/2016-07-21T00:00:00Z/.test(spans.at(-1)),
    [await text(side), spans.at(-1)],
  );
  await day.fill('2014-12-01');
  await show.click();
  check('before the first photo that is said', await sees(side, /The first ones are from 1 Jul 2015/), await text(side));
  past = null;
  await side.getByRole('button', { name: 'Newest' }).click();
  check('and the way back leads to the newest', await sees(side, /20 Dec\s*71% cloud/), await text(side));
  await go('40.0, 40.0');
  check('a pin elsewhere takes the picture away', await bar.getByText('Photo,').waitFor({ state: 'detached', timeout: 5000 }).then(() => true, () => false)); // prettier-ignore
}
/* ---- from other parts of the app ---- */
{
  const to = hash => p.evaluate(h => (location.hash = h), hash);
  await to('#/investigate/media');
  await p.locator('.drop:visible').first().waitFor();
  await to('#/investigate/geoint/48.858300,2.294500/t=2026-06-21T15%3A30%3A00&dir=60&mag=1&name=IMG_7.jpg');
  check(
    'a photo opens with its place, its time there and where the camera pointed',
    (await sees(side, /Time and direction from IMG_7\.jpg/)) &&
      (await sees(side, /Sun height\s*58\.2°[\s\S]*Camera pointed\s*60° \(\w+-east\), from magnetic north/)) &&
      (await time.inputValue()) === '2026-06-21T15:30',
    await text(side),
  );
  check(
    'and says where the Sun was for the camera',
    /The Sun was behind the camera, so it lit what the picture shows/.test(await side.innerText()),
    await text(side),
  );
  {
    // the lines, measured on the screen itself: direction from the pin and length
    await p.evaluate(async () => {
      const { maplibregl } = await import(new URL('js/map/map.js', document.baseURI)),
        was = maplibregl.Map.prototype.getZoom;
      maplibregl.Map.prototype.getZoom = function () {
        if (this.getContainer().classList.contains('gmap')) window.geoMap = this;
        return was.call(this);
      };
    });
    const lines = async zoom => {
      if (zoom) await p.evaluate(z => window.geoMap.jumpTo({ zoom: z }), zoom);
      // the map has arrived, and the lines are drawn for the height it has now
      return p
        .waitForFunction(
          () => {
            const m = window.geoMap;
            if (!m || m.isMoving() || !m.getSource('sun')) return null;
            const s = m.getSource('sun').serialize().data,
              l = (s.features || []).map(f => {
                const [a, b] = f.geometry.coordinates.map(c => m.project(c)),
                  [x, y] = [b.x - a.x, b.y - a.y];
                return [
                  (((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360).toFixed(1),
                  Math.round(Math.hypot(x, y)),
                  Math.round(m.getZoom()),
                ];
              });
            return l.length === 3 && l.every(x => x[1] > 60 && x[1] < 200) ? l : null;
          },
          null,
          { timeout: 20000 * SLOW },
        )
        .then(h => h.jsonValue())
        .catch(() => null);
    };
    // Sun at 225.8 degrees at 15:30 in Paris (PyEphem), its shadow opposite, the camera at 60
    const right = l =>
      l && Math.abs(l[0][0] - 225.8) < 0.3 && Math.abs(Math.abs(l[0][0] - l[1][0]) - 180) < 0.2 && Math.abs(l[2][0] - 60) < 0.2;
    await time.press('Tab');
    await p.evaluate(() => window.dispatchEvent(new Event('hb:units'))); // draws the panel anew, so that the map is found
    let l = await lines();
    check('the lines at the pin point where they should after the flight', right(l) && l[0][2] === 16, l);
    l = await lines(5);
    check('from far away too', right(l) && l[0][2] === 5, l);
    l = await lines(20);
    check('and from close by, as long as before', right(l) && l[0][2] === 20, l);

    // far apart, the ruler follows the globe: Seattle, Los Angeles and Miami. On a straight line to Miami 99° west is at 29.9° north
    await p.evaluate(() => window.geoMap.jumpTo({ center: [-100, 38], zoom: 2 }));
    await p.getByRole('button', { name: 'Measure' }).click();
    for (const [at, said] of [
      [[-122.33, 47.61], /the next point/],
      [[-118.24, 34.05], /towards \d+°/],
      [[-80.19, 25.76], /area inside/],
    ]) {
      // the line of text above the map makes it lower, and the map follows a moment later
      const spot = await p.waitForFunction(at => {
        const m = window.geoMap,
          [a, b] = [m.getCanvas(), m.getContainer()].map(e => e.getBoundingClientRect());
        if (Math.abs(a.height - b.height) > 1) return null;
        const q = m.project(at);
        return [q.x + a.x, q.y + a.y];
      }, at);
      const [x, y] = await spot.jsonValue();
      await p.mouse.click(x, y);
      await sees(p.locator('.gmeas'), said);
      await p.waitForTimeout(350); // two quick clicks would zoom
    }
    const said = await text(p.locator('.gmeas')),
      inside = +/area inside ([\d,]+) km/.exec(said)?.[1].replace(/,/g, '');
    check('the area between three far towns is that on the globe', Math.abs(inside / 2.93e6 - 1) < 0.03, said);
    const way = await p.evaluate(() => {
      const f = window.geoMap
        .getSource('ruler')
        .serialize()
        .data.features.find(f => f.geometry.type === 'LineString');
      return f.geometry.coordinates;
    });
    check(
      'and the line between two of them is the shortest way, a curve',
      way.length > 30 && way.some(([x, y]) => x > -101 && x < -97 && y > 31),
      way.length,
    );
    await p.getByRole('button', { name: 'Stop measuring' }).click();
    // and so does a line of a file, here from London to Tokyo, which is shown whole
    await side.getByRole('tab', { name: 'Import' }).click();
    await load('far.geojson', geo({ type: 'LineString', coordinates: [[-0.13, 51.51], [139.69, 35.69]] })); // prettier-ignore
    await sees(side, /far\.geojson/);
    check(
      'a far line of a file is a curve too, and all of it is in view',
      await p
        .waitForFunction(
          () => {
            const m = window.geoMap,
              b = m.getBounds();
            return !m.isMoving() && b.getNorth() > 71 && b.getSouth() < 35 && b.getWest() < 0 && b.getEast() > 139;
          },
          null,
          { timeout: 15000 * SLOW },
        )
        .then(
          () => true,
          () => false,
        ),
      await p.evaluate(() => window.geoMap.getBounds().toArray()),
    );
    await side.getByRole('button', { name: 'Remove far.geojson from the map' }).click();
    await side.getByRole('tab', { name: 'Sun and shadow' }).click();
  }
  await time.fill('2026-06-21T17:00');
  await time.press('Tab');
  check(
    'a time typed over it is no longer called that of the photo',
    (await sees(side, /Direction from IMG_7\.jpg/)) && !/Time and direction from/.test(await side.innerText()),
    await text(side),
  );
  await side.getByRole('tab', { name: 'Spot' }).click();
  check('at the right spot', await sees(side, /48\.858300, 2\.294500/));
  await p.getByLabel('Coordinates, map link or place').fill('41.88, -87.63');
  await p.getByLabel('Coordinates, map link or place').press('Enter');
  await sees(side, /41\.880000, -87\.630000/);
  await side.getByRole('tab', { name: 'Sun and shadow' }).click();
  check(
    'where the camera pointed is dropped when the pin goes to another town',
    (await sees(side, /Sun height/)) && !/Camera pointed|IMG_7/.test(await side.innerText()),
    await text(side),
  );
  await p.getByLabel('Coordinates, map link or place').fill('48.8583, 2.2945');
  await p.getByLabel('Coordinates, map link or place').press('Enter');
  await side.getByRole('tab', { name: 'Spot' }).click();
  await sees(side, /48\.858300, 2\.294500/);
  await to('#/investigate/media');
  await p.evaluate(async () =>
    (await import(new URL('js/core/here.js', document.baseURI))).goHere({ lat: 41.88, lon: -87.63, name: 'Chicago' }, 'map'),
  );
  await to('#/investigate/geoint');
  check(
    'a place chosen on another screen afterwards is where Geoint goes on',
    (await sees(p.locator('.gsaid'), /Shown: Chicago, from another part of the app/)) &&
      (await sees(side, /41\.880000, -87\.630000/)),
    await text(p.locator('.gsaid')),
  );
  await p.getByRole('button', { name: 'Back to the earlier pin' }).click();
  check('and the earlier pin is one press away', await sees(side, /48\.858300, 2\.294500/));
  await to('#/investigate/media');
  await to('#/investigate/geoint');
  await p.waitForTimeout(300);
  check('it is not taken away again', /48\.858300, 2\.294500/.test(await side.innerText()), await text(side));
}
/* from the graph and from the world map */
{
  await p.evaluate(async () => {
    const G = await import(new URL('js/inv/model.js', document.baseURI)),
      n = G.add('place', 'Old mill', { by: 'You' });
    Object.assign(n, { lat: 51.4826, lon: -0.0077 });
    G.changed();
    G.pick([n.id]);
    location.hash = '#/investigate/graph';
  });
  const a = p.getByRole('link', { name: 'Open in Geolocation' });
  await a.click();
  check('a place on the graph opens in Geoint', await sees(side, /51\.482600, -0\.007700/), await text(side));
  await p.evaluate(async () => {
    location.hash = '#/map/world';
    const S = (await import(new URL('js/map/map.js', document.baseURI))).worldView();
    for (let i = 0; i < 100 && !document.querySelector('.mapview canvas'); i++) await new Promise(r => setTimeout(r, 100));
    S.select({ title: 'A harbour', facts: [] }, [4.1, 51.95]);
  });
  await p.locator('.mapview').getByRole('button', { name: 'Open in Geolocation' }).click();
  check('and so does what was chosen on the world map', await sees(side, /51\.950000, 4\.100000/), await text(side));
}
check('no page errors', !errs.length, errs);
await ctx.close();

{
  const c = await context(br, { ...phone, answers }),
    { p } = await open(c, srv.base, '#/investigate/geoint');
  await p.locator('.gwrap .maplibregl-map').waitFor();
  const top = l =>
    p
      .locator(l)
      .first()
      .evaluate(e => e.getBoundingClientRect().top);
  check(
    'on a phone the search stands above the map',
    (await top('.gfind input')) < (await top('.gwrap .maplibregl-map')) && (await top('.gfind input')) < 300,
  );
  check(
    'and the words say tap',
    /Tap the map/.test(await p.locator('.panel').filter({ hasText: 'drop a pin' }).first().innerText()),
  );
  check('it fits a phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await c.close();
}
{
  const c = await context(br, { answers });
  await c.addInitScript(() => {
    const was = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) {
      return /webgl/.test(t) ? null : was.call(this, t, ...a);
    };
  });
  const { p, errs } = await open(c, srv.base, '#/investigate/geoint');
  await p.getByText(/cannot draw the map/).waitFor();
  await p.locator('.gfind input').fill('48.8584, 2.2945');
  await p.keyboard.press('Enter');
  check(
    'without WebGL the page says so and the rest still works',
    await p
      .getByText('48.8584', { exact: false })
      .first()
      .waitFor({ timeout: 5000 })
      .then(
        () => true,
        () => false,
      ),
    errs,
  );
  check('and there are no errors', !errs.length, errs);
  await c.close();
}
await br.close();
srv.close();
done();
