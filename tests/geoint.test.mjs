// Geoint: the calculations, and the screen with made-up answers from the outside services.
import { serve, browser, context, open, checks, phone } from './lib.mjs';
import { bearing, dms, mapLinks, ringArea, shadowTimes, sunDay, utm } from '../js/inv/geotools.js';
import { sun } from '../js/core/geo.js';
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
check('directions', Math.round(bearing([0, 0], [0, 1])) === 90 && Math.round(bearing([0, 179.5], [0, -179.5])) === 90);
check('an area', Math.abs(ringArea([[0, 0], [1, 0], [1, 1], [0, 1]]) - 12364) < 10); // prettier-ignore

/* ---- the screen ---- */
const srv = await serve(),
  br = await browser({ maps: true }),
  asked = [],
  flown = [],
  way = { itemTitle: 'World Imagery (Wayback 2020-01-08)', itemURL: 'https://example.test/{level}/{row}/{col}' };
let height = { elevation: [34] },
  sky = false,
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
    'stac/v1/search': u => {
      const { searchParams: s } = new URL(u),
        radar = /sentinel-1/.test(s.get('collections')),
        shot = (id, day, cloud, lon = 1) => ({
          id,
          bbox: [lon - 1, 0, lon + 1, 2],
          properties: { datetime: `2026-12-${day}Z`, ...(!radar && { 'eo:cloud_cover': cloud }) },
        });
      flown.push(s.get('intersects'));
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
  side = p.locator('.panel', { has: p.getByRole('heading', { name: 'Geoint' }) }),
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
check('missing older pictures are said, with another try', await sees(p.locator('.gbar'), /not available right now/));
wayback = { 1: way };
await p.locator('.gbar').getByRole('button', { name: 'Try again' }).click();
check('and they come back', await sees(p.locator('.gbar'), /Satellite picture published/));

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

/* Sun */
await side.getByRole('tab', { name: 'Sun and shadow' }).click();
await go('69.65, 18.95');
const time = side.getByLabel('Date and time in UTC');
await time.fill('2026-06-21T12:00');
await time.press('Tab');
check('midnight sun is said', await sees(side, /Sunrise\s*None, the Sun stays up all day/), await text(side));
check('true north is mentioned', /count from true north/.test(await side.innerText()));
await go('-36.8, 174.7');
check(
  'the chosen time stays, and sunrise shows its own date',
  await sees(side, /Sunrise\s*21 Jun 2026, 19:3\d UTC|Sunrise\s*20 Jun 2026, 19:3\d UTC/),
  await text(side),
);
await time.fill('');
await time.press('Tab');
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
check('one line has a length and a direction', await sees(m, /km, towards \d+° \(/), await text(m));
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
  await bar.getByRole('button', { name: 'Older' }).click();
  check('older ones are one press away', await sees(bar, /Photo, 2026-12-17, 10:00 UTC/), await text(bar));
  check(
    'the list marks the one shown, and there is nothing older',
    (await b.nth(1).getAttribute('aria-pressed')) === 'true' &&
      (await b.first().getAttribute('aria-pressed')) === 'false' &&
      (await bar.getByRole('button', { name: 'Older' }).isDisabled()),
  );
  await go('40.0, 40.0');
  check('a pin elsewhere takes the picture away', await bar.getByText('Photo,').waitFor({ state: 'detached', timeout: 5000 }).then(() => true, () => false)); // prettier-ignore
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
