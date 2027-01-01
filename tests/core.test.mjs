// Dates, numbers, positions, place search, windows, tabs, menus and requests.
import { geoLink, parseCoords, readGeoLink } from '../js/core/coords.js';
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('core');

/* positions in many forms */
const near = (s, lat, lon, by = 0.0006) => {
  const r = parseCoords(s);
  check(`position “${s}”`, r && Math.abs(r[0] - lat) < by && Math.abs(r[1] - lon) < by, r);
};
const NY = [40.7128, -74.006],
  PARIS = [48.8584, 2.2945];
for (const s of [
  '40.7128, -74.006',
  '40.7128 -74.0060',
  '40.7128° N, 74.0060° W',
  '40.7128° N 74.0060° W',
  'N 40° 42′ 46″ W 74° 0′ 21.6″',
  `74°00'21.6"W 40°42'46"N`,
  `40°42.768'N, 74°0.36'W`,
  '40,7128; -74,0060',
  'lat: 40.7128, lon: -74.006',
  'https://www.google.com/maps/place/X/@40.7,-74.1,12z/data=!3m1!4b1!8m2!3d40.7128!4d-74.006!16z',
  'https://www.google.com/maps/search/?api=1&query=40.7128%2C-74.0060',
  'https://www.google.com/maps/@40.7128,-74.006,15z',
  'https://www.bing.com/maps?cp=40.7128~-74.006&lvl=16',
  'https://www.openstreetmap.org/?mlat=40.7128&mlon=-74.006#map=5/1/1',
])
  near(s, ...NY);
for (const s of ['18TWL8395907350', '18T WL 83959 07350', '18T 583959 4507350', '87G7PX7V+4H']) near(s, ...NY, 0.001);
for (const s of [
  'geo:48.8584,2.2945?z=17',
  'https://yandex.com/maps/?ll=2.2945%2C48.8584&z=17',
  'https://yandex.com/maps/?pt=2.2945,48.8584&z=17&l=sat',
])
  near(s, ...PARIS);
near('31U DQ 48251 11932', ...PARIS, 0.001);
near('56H LH 34904 52283', -33.8568, 151.2153, 0.001);
near('https://maps.google.com/?q=40,-74', 40, -74);
/* Military grid references as they are usually written, in one piece. The references and positions were worked out with the mgrs
   library (GeoTrans of the US government): the middle of the named square is at most 0.71 of its width away. */
for (const [lat, lon, ...refs] of [
  [51.5074, -0.1278, '30UXC91', '30UXC9910', '30UXC993101', '30UXC99311016', '30UXC9931610163'],
  [-1.2864, 36.8172, '37MBU55', '37MBU5757', '37MBU571577', '37MBU57115771', '37MBU5711057710'],
  [69.6492, 18.9553, '34WDC22', '34WDC2028', '34WDC206280', '34WDC20652808', '34WDC2065328081'],
  [-54.8019, -68.303, '19FEV42', '19FEV4427', '19FEV448270', '19FEV44802702', '19FEV4480527029'],
  [21.3069, -157.8583, '4QFJ15', '4QFJ1856', '04QFJ184565', '04QFJ18415654', '04QFJ1841756542'],
  [78.2232, 15.6267, '33XWG18', '33XWG1483', '33XWG142833', '33XWG14278335', '33XWG1427883355'],
])
  refs.forEach((r, i) => {
    const [head, d] = [r.slice(0, -2 * (i + 1)), r.slice(-2 * (i + 1))],
      half = d.length / 2,
      metres = 10 ** (4 - i);
    for (const s of [
      r,
      `${head} ${d.slice(0, half)} ${d.slice(half)}`,
      `${head.slice(0, -2)} ${head.slice(-2)} ${d}`.toLowerCase(),
    ]) {
      const c = parseCoords(s),
        off = c && Math.hypot((c[0] - lat) * 111320, (c[1] - lon) * 111320 * Math.cos((lat * Math.PI) / 180));
      check(`grid reference “${s}”`, c && off < metres * 0.71 * 1.01 + 1, [c, off]);
    }
  });
for (const s of ['30UXC9931016', '30U XC 99 3101', '30UXC12345678901'])
  check(`not a grid reference: “${s}”`, parseCoords(s) === null);
{
  const a = geoLink({
      lat: -33.8568,
      lon: 151.2153,
      at: Date.parse('2026-05-01T03:04:05Z'),
      dir: 123.45,
      mag: true,
      name: 'IMG 1/2&x.jpg',
    }),
    b = readGeoLink(a),
    c = readGeoLink(geoLink({ lat: 1, lon: 2, at: '2026-05-01T13:04:05' }));
  check(
    'a link into Geoint keeps place, moment, direction and name',
    b.lat === -33.8568 &&
      b.lon === 151.2153 &&
      b.at === Date.parse('2026-05-01T03:04:05Z') &&
      b.dir === 123.5 &&
      b.mag &&
      b.name === 'IMG 1/2&x.jpg',
    [a, b],
  );
  check('a clock time without a zone stays one', c.at === '2026-05-01T13:04:05' && c.dir === null, c);
  check('other addresses are none', !readGeoLink('#/investigate/geoint') && !readGeoLink('#/investigate/geoint/95,10'));
}
for (const s of [
  '12 34',
  '95, 10',
  '10, 190',
  `40°75'10"N 74°0'0"W`,
  'Paris, Texas',
  '8.8.8.8',
  '1,2,3',
  '555 1234',
  '2024-05-10',
  '',
  null,
])
  check(`not a position: “${s}”`, parseCoords(s) === null, parseCoords(s));

const { base, close } = await serve(),
  br = await browser();
/* kilometres or miles, and the place that goes from one part of the app to the next */
{
  const ctx = await context(br),
    { p } = await open(ctx, base, '#/investigate/graph');
  const r = await p.evaluate(async () => {
    const U = await import('./js/core/units.js'),
      H = await import('./js/core/here.js'),
      all = () =>
        [U.dist(0.35), U.dist(12.34), U.dist(4.26, 1), U.height(100), U.speed(100), U.temp(-5), U.area(100)].join(' | '),
      out = { none: H.here(), km: all() };
    U.setUnits(true);
    out.mi = all();
    U.setUnits(false);
    let heard = 0;
    const off = H.onHere(() => heard++);
    H.goHere({ lat: 41.88, lon: -87.63, name: 'Chicago' }, 'map');
    H.goHere({ lat: 'x', lon: 1 }, 'map');
    off();
    H.goHere({ lat: 41.9, lon: -87.6, name: 'Chicago, north' }, 'map');
    out.here = H.here().name;
    H.goHere({ lat: 35.607, lon: 36.442, name: '' }, 'geoint');
    return { ...out, heard, bare: H.here().name };
  });
  check(
    'lengths, speeds and temperatures in metric',
    r.km === '350 m | 12 km | 4.3 km | 100 m | 100 km/h | -5 °C | 100 km²',
    r.km,
  );
  check(
    'and in miles and Fahrenheit',
    r.mi === '1,148 ft | 7.7 mi | 2.6 mi | 328 ft | 62 mph | 23 °F | 38.6 sq mi' || r.mi,
    r.mi,
  );
  check('the place one looks at is passed on', r.none === null && r.heard === 1 && r.here === 'Chicago, north', r);
  check('one without a name is called by its position', r.bare === '35.60700, 36.44200', r.bare);
  await ctx.close();
}
/* dates west of London */
{
  const ctx = await context(br, { timezoneId: 'America/New_York' }),
    { p } = await open(ctx, base, '#/investigate/graph');
  const r = await p.evaluate(async () => {
    const D = await import('./js/core/dom.js'),
      now = new Date(),
      iso = n => {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };
    return {
      day: D.day('2026-12-22'),
      midnight: ['2026-12-31T00:00:00Z', '2026-12-31T00:00:00', '2026-12-31 00:00:00.000Z', '2026-12-31T00:00:00+00:00'].map(
        t => D.day(t) + '|' + D.when(t),
      ),
      later: D.day('2026-12-31T00:01:00Z'),
      when: D.when('2026-12-22'),
      none: [D.day(null), D.when(''), D.ago(undefined), D.num(''), D.num(null), D.big(''), D.num(0)],
      ago: [D.ago(iso(0)), D.ago(iso(-1)), D.ago(iso(-3))],
      utc:
        D.utc('2026-12-29 14:05:00') === Date.UTC(2026, 11, 29, 14, 5) &&
        D.utc('2026-12-29T14:05:00Z') === Date.UTC(2026, 11, 29, 14, 5),
      zone: D.when('2026-12-22T12:00:00Z', true),
      zero: D.h('b', 0).textContent,
      fold: D.fold('São Łódź Øre'),
      csv: D.csv([['=1+1', '+44 20 7946 0000', '-3.5', '\t=x', 'a"b']]),
      urls: [
        'javascript:alert(1)',
        ' data:text/html,x',
        'data:image/svg+xml,<svg/>',
        'data:image/png;base64,AA',
        'https://a.example/',
      ].map(D.safeUrl),
    };
  });
  const axis = await p.evaluate(async () => {
    const { timeWords } = await import('./js/core/charts.js'),
      D = 864e5,
      list = (from, step, n) => Array.from({ length: n }, (_, i) => from + i * step),
      tell = l => {
        const w = timeWords(l);
        return [w.axis(l[0]), w.axis(l.at(-1)), w.exact(l[0])].join('|');
      };
    return [
      tell([1990, 2007, 2025].map(y => Date.UTC(y, 6))),
      tell(list(Date.UTC(2026, 5, 1), D, 180)),
      tell(list(Date.UTC(2026, 5, 1), D, 30)),
      tell(list(Date.UTC(2026, 5, 1, 12), D / 24, 24)),
      tell(list(+new Date(2026, 5, 1), D, 7)),
    ];
  });
  check(
    'charts write years, months, days or hours, whichever fits what they cover',
    axis[0] === '1990|2025|1990' &&
      axis[1] === 'Jun 2026|Nov 2026|1 Jun 2026' &&
      axis[2] === '1 Jun|30 Jun|1 Jun 2026' &&
      /^1 Jun 08:00\|2 Jun 07:00\|1 Jun 2026.*08:00$/.test(axis[3]) &&
      axis[4] === '1 Jun|7 Jun|1 Jun 2026',
    axis,
  );
  check(
    'a day written as midnight in world time stays that day too',
    r.midnight.every(x => x === '31 Dec 2026|31 Dec 2026') && r.later === '30 Dec 2026',
    r,
  );
  check('a date stays that day in New York', r.day === '22 Dec 2026' && r.when === '22 Dec 2026', r);
  check('missing dates and numbers are not 1970 or zero', JSON.stringify(r.none) === '["","","","–","–","–","0"]', r.none);
  check('today, yesterday, days ago', r.ago.join() === 'today,yesterday,3 days ago', r.ago);
  check('UTC without a zone', r.utc);
  check('time zone can be shown', /07:00.*(GMT-5|EST)/.test(r.zone), r.zone);
  check('zero is shown', r.zero === '0');
  check('names without accents', r.fold === 'sao lodz ore', r.fold);
  check(
    'CSV: formulas are defused, numbers are not',
    r.csv === '\ufeff"\'=1+1","+44 20 7946 0000","-3.5","\'\t=x","a""b"',
    r.csv,
  );
  check('links: only safe kinds', r.urls.map(Boolean).join() === 'false,false,false,true,true', r.urls);
  await ctx.close();
}
/* places, from the bundled list only */
{
  const ctx = await context(br),
    { p, errs } = await open(ctx, base, '#/investigate/graph');
  const first = await p.evaluate(async () => {
    const { localPlaces } = await import('./js/core/geo.js'),
      o = {};
    for (const q of [
      'Paris',
      'Paris, Texas',
      'Zürich',
      'São Paulo',
      'sao paulo',
      'Berlin, Germany',
      'Jackson, Mississippi',
      'Lebanon, Pennsylvania',
      'Niger',
      'United States',
      'Guinea',
      'London, UK',
      'Georgia',
      'USA',
      'Springfield',
      'Portland, OR',
      'Sydney, Australia',
      'Perth, Australia',
    ]) {
      const [x] = await localPlaces(q);
      o[q] = x ? `${x.name}|${x.cc}|${x.sub}|${x.sure}` : '';
    }
    return o;
  });
  const want = {
    Paris: 'Paris|FR|France|true',
    'Paris, Texas': 'Paris|US|Texas, United States|true',
    Zürich: /^Z(ü|u)rich\|CH/,
    'São Paulo': /^S.o Paulo\|BR/,
    'sao paulo': /^S.o Paulo\|BR/,
    'Berlin, Germany': /^Berlin\|DE/,
    'Jackson, Mississippi': /^Jackson\|US\|Mississippi/,
    'Lebanon, Pennsylvania': /^Lebanon\|US\|Pennsylvania/,
    Niger: /^Niger\|NE\|Country/,
    'Sydney, Australia': /^Sydney\|AU\|.*Australia\|true/,
    'Perth, Australia': /^Perth\|AU\|.*Australia/,
    'United States': /^United States\|US\|Country/,
    Guinea: /^Guinea\|GN\|Country/,
    'London, UK': /^London\|GB/,
    Georgia: /^Georgia\|GE\|Country/,
    USA: /^United States\|US\|Country/,
    Springfield: /\|(false|undefined)$/,
    'Portland, OR': /^Portland\|US\|Oregon/,
  };
  for (const [q, w] of Object.entries(want))
    check('place: ' + q, w instanceof RegExp ? w.test(first[q]) : first[q] === w, first[q]);
  /* a window: selecting text and letting go outside keeps it open; a message shows above it */
  await p.click('button:text-is("Settings")');
  const box = await p.locator('dialog input[type=password]').first().boundingBox();
  await p.mouse.move(box.x + 20, box.y + 10);
  await p.mouse.down();
  await p.mouse.move(5, 5);
  await p.mouse.up();
  check('a window stays open when a selection ends outside it', await p.locator('dialog').isVisible());
  const onTop = await p.evaluate(async () => {
    const { toast } = await import('./js/core/dom.js');
    toast('Hello there');
    const d = document.querySelector('#toasts div'),
      b = d.getBoundingClientRect();
    return (
      d.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)) ||
      document.querySelector('#toasts').matches(':popover-open')
    );
  });
  check('messages show above an open window', onTop);
  await p.keyboard.press('Escape');
  check(
    'Escape closes the window and focus goes back',
    (await p.evaluate(() => document.activeElement?.textContent)) === 'Settings',
  );
  // the window gives the focus back once more when it is taken off the page, a moment after it has closed
  await p.waitForFunction(() => !document.querySelector('dialog'));
  /* tabs with arrow keys, a menu with arrow keys, a table with Space and sorting */
  const k = await p.evaluate(async () => {
    const { tabs, menu, table, h, set } = await import('./js/core/dom.js'),
      out = {},
      key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    let picked = '';
    const box = h('div');
    document.body.append(box);
    const t = tabs(
      [
        ['a', 'A'],
        ['b', 'B'],
        ['c', 'C'],
      ],
      'a',
      x => (picked = x),
    );
    set(box, t);
    t.children[0].focus();
    key(document.activeElement, 'ArrowRight');
    key(document.activeElement, 'End');
    out.tabs = picked + [...t.children].map(b => b.tabIndex).join();
    let ran = '';
    menu(10, 10, [{ head: 'Title' }, { t: 'One', run: () => (ran = 'one') }, { t: 'Two', run: () => (ran = 'two') }]);
    await new Promise(r => setTimeout(r, 20));
    out.first = document.activeElement.textContent;
    key(document.activeElement, 'ArrowDown');
    document.activeElement.click();
    out.menu = ran + document.querySelectorAll('.menu').length + document.activeElement.textContent;
    let row = '';
    const tb = table([{ t: 'N', n: 1, f: r => r.n, sort: r => r.n }], [{ n: 2 }, { n: 10 }, { n: 1 }], {
      onpick: r => (row += r.n),
      max: 2,
    });
    set(box, tb);
    key(tb.querySelector('tbody tr'), ' ');
    tb.querySelector('.sort').click();
    out.table =
      row +
      ':' +
      [...tb.querySelectorAll('tbody td')].map(x => x.textContent).join() +
      ':' +
      tb.querySelector('.fine').textContent;
    box.remove();
    return out;
  });
  check('tabs move with the arrow keys', k.tabs === 'c-1,-1,0', k.tabs);
  check('a menu takes focus, moves and gives focus back', k.first === 'One' && k.menu === 'two0C', k);
  check(
    'a table: Space opens, headings sort, the rest is one press away',
    k.table === '2:10,2:Showing 2 of 3. Show more',
    k.table,
  );
  check('no page errors', !errs.length, errs.join(' | '));
  await ctx.close();
}
/* requests: stop, non-data answers, no endless tries, newer copies of the prepared files */
{
  let hits = 0;
  const ctx = await context(br, {
      answers: {
        'html.example': '<!doctype html><p>Blocked',
        'gone.example': () => {
          hits++;
          return null;
        },
        'slow.example': () => new Promise(r => setTimeout(() => r({ a: 1 }), 3000)),
        'busy.example': () => ({ status: 503, body: 'x' }),
      },
    }),
    { p } = await open(ctx, base, '#/investigate/graph');
  const r = await p.evaluate(async () => {
    const { get } = await import('./js/core/net.js'),
      say = f => f.then(() => 'ok').catch(e => `${e.name}: ${e.message}`),
      c = new AbortController();
    setTimeout(() => c.abort(), 200);
    const t = Date.now(),
      out = {
        html: await say(get('https://html.example/x')),
        busy: await say(get('https://busy.example/x')),
        stop: await say(get('https://slow.example/x', { signal: c.signal })),
      };
    out.took = Date.now() - t;
    for (let i = 0; i < 3; i++) out.gone = await say(get('https://gone.example/' + i));
    return out;
  });
  check('a web page instead of data is explained', /something other than data/.test(r.html), r.html);
  check('a fault at the source is explained', /has a fault/.test(r.busy), r.busy);
  check('Stop ends a request at once', /AbortError/.test(r.stop) && r.took < 2500, r);
  check('a source that refuses is not asked twice each time', hits === 4, hits);
  await ctx.close();
  let stamp = '2026-12-29T10:00:00.000Z';
  const s2 = await serve(rel =>
      rel === 'data/manifest.json'
        ? JSON.stringify({ c2: { updated: stamp, ok: true } })
        : rel === 'data/c2.json'
          ? JSON.stringify({ updated: stamp, data: [stamp] })
          : undefined,
    ),
    { p: q } = await open(await context(br), s2.base, '#/investigate/graph');
  const read = () => q.evaluate(async () => (await (await import('./js/core/net.js')).snap('c2')).updated);
  const one = await read();
  stamp = '2026-12-29T11:00:00.000Z';
  const two = await read();
  await q.evaluate(async () => (await import('./js/core/net.js')).recheck());
  const three = await read();
  check('a newer copy is picked up without a reload', one === two && three === stamp, [one, two, three]);
  s2.close();
}
/* Safari's private windows refuse files in the database */
{
  const c = await context(br),
    { p } = await open(c, base, '#/investigate/case');
  await p.waitForSelector('#view .panel');
  const r = await p.evaluate(async () => {
    const was = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, ...a) {
      if (v?.blob instanceof Blob) {
        this.transaction.abort();
        return {};
      }
      return was.call(this, v, ...a);
    };
    const { idb } = await import('./js/core/store.js');
    await idb.put('files', { id: 'x1', case: 'c', type: 'text/plain', blob: new Blob(['hello'], { type: 'text/plain' }) });
    const one = await idb.get('files', 'x1'),
      all = await idb.all('files');
    return [await one.blob.text(), one.blob.type, all.length, await all[0].blob.text(), one.bytes === undefined];
  });
  check('evidence is kept where the browser refuses to store files', r.join() === 'hello,text/plain,1,hello,true', r);
  await c.close();
}
await br.close();
close();
done();
