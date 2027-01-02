// What each data job makes of its source's answer. The answers are small made-up ones in the real shape; nothing is downloaded.
import { readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { jobs } from '../scripts/build-data.mjs';
import { NAMES } from '../js/fusion/copies.js';
import { oneEach } from '../scripts/jobs/reference.mjs';
import { strayText } from '../scripts/jobs/surveillance.mjs';
import { lawless } from '../scripts/calls.mjs';
import { eventRows, kindOf } from '../scripts/events.mjs';
import { hotSpots, mergeSpots } from '../scripts/fires.mjs';
import { csvObjects, pace } from '../scripts/helpers.mjs';
import { kept, packed, quarter, yearRows } from '../scripts/lastyear.mjs';
import { FEEDS, newsItems, newsList, since } from '../scripts/news.mjs';
import { tagged } from '../scripts/osm.mjs';
import { countryFinder, fromOSM, fromWRI, fuelName, isOver, markShut, megawatts, mergePlants } from '../scripts/plants.mjs';
import { details, directions, lifeRow, plateGrid, plateRow, speller } from '../scripts/plates.mjs';
import { townFinder } from '../scripts/towns.mjs';
import { unpacked } from '../js/crime/more.js';
import { findClaims } from '../js/inv/claims.js';
import { unpack } from '../js/map/packed.js';
import { areasOf, byLand, outline, simpler } from '../scripts/warnings.mjs';
import { checks } from './lib.mjs';
const { check, done } = checks('data jobs');
pace.factor = 0; // no waiting between tries
const same = (what, got, want) => check(what, JSON.stringify(got) === JSON.stringify(want), got);

/** Answers questions about OpenStreetMap the way Postpass does. things: [[a word of the question, [{ id, lat, lon, tags }]], ...] */
const postpass = (things, timestamp = '2026-06-14T08:00:00Z') => [
  'postpass.geofabrik.de',
  (u, o) => ({
    postpass_properties: { generator: 'Postpass API 0.2', timestamp },
    result: things.find(([word]) => o.body.get('data').includes(word))?.[1] || [],
  }),
];
/* A job run against made-up answers: answers is [[part of the address, body or function], ...] */
const realFetch = globalThis.fetch;
async function run(id, answers, { prev = null, out } = {}) {
  const extra = {},
    asked = [],
    warn = console.warn;
  console.warn = () => {};
  globalThis.fetch = async (url, o = {}) => {
    const u = String(url) + (o.body ? ' ' + o.body : '');
    asked.push(u);
    const hit = answers.find(([k]) => u.includes(k));
    const body = typeof hit?.[1] === 'function' ? await hit[1](u, o) : hit?.[1];
    if (body === undefined) return new Response('', { status: 404 });
    if (body instanceof Response) return body;
    return new Response(typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body));
  };
  try {
    return { data: await jobs[id].run({ prev, extra, out }), extra, asked };
  } catch (e) {
    return { error: e.message, extra, asked };
  } finally {
    globalThis.fetch = realFetch;
    console.warn = warn;
  }
}
/** The smallest ZIP file that holds a text, not compressed. */
function zipped(text) {
  const body = Buffer.from(text),
    head = Buffer.alloc(30),
    list = Buffer.alloc(46),
    end = Buffer.alloc(22);
  head.writeUInt32LE(0x04034b50, 0);
  list.writeUInt32LE(0x02014b50, 0);
  list.writeUInt32LE(body.length, 20);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt32LE(head.length + body.length, 16);
  return Buffer.concat([head, body, list, end]);
}
const now = Date.parse('2026-06-15T12:00:00Z'),
  hoursAgo = h => new Date(Date.now() - h * 36e5).toISOString();

/* weather warnings */
{
  const now = Date.parse('2026-12-31T12:00:00Z'),
    entry = (title, area, where, more = '', until = '2027-01-01T06:00:00+01:00') =>
      `<entry>${where}<cap:areaDesc>${area}</cap:areaDesc><cap:expires>${until}</cap:expires><cap:onset>2026-12-31T20:00:00+00:00</cap:onset><cap:message_type>Alert</cap:message_type><cap:status>Actual</cap:status>${more}<title>${title}</title></entry>`,
    code = c => `<link href="https://meteoalarm.org?geocode=EMMA_ID:${c}" hreflang="en"/>`,
    own = '<cap:polygon>46.0,6.0 46.0,7.0 47.0,7.0 46.0,6.0</cap:polygon>',
    feed = (...l) => `<feed>${l.join('')}</feed>`,
    rows = areasOf(
      feed(
        entry('Yellow Rain-flood Warning issued for France - A &amp; B', 'A &amp; B', code('FR001')),
        entry('Red Wind Warning issued for France - A &amp; B', 'A &amp; B', code('FR001')),
        entry('Red Wind Warning issued for France - A &amp; B', 'A &amp; B', code('FR001')), // sent twice
        entry('Orange Fog Warning issued for France - C', 'C', own),
        entry('Green Fog Warning issued for France - D', 'D', code('FR002')),
        entry('Red Fog Warning issued for France - E', 'E', code('FR003'), '', '2026-12-31T11:00:00+00:00'),
        entry('Red Fog Warning issued for France - F', 'F', ''),
        entry('Yellow Fog Warning issued for France - G', 'G', code('FR004'), '', ''),
      ),
      'FR',
      now,
    );
  same('an area comes once with all its warnings, the strongest first, and nothing that is over or green', rows, [
    ['FR', 'A & B', 'FR001', [[4, 'Wind', '2026-12-31T20:00Z', '2027-01-01T05:00Z'], [2, 'Rain flood', '2026-12-31T20:00Z', '2027-01-01T05:00Z']]], // prettier-ignore
    ['FR', 'C', [[6, 46, 7, 46, 7, 47, 6, 46]], [[3, 'Fog', '2026-12-31T20:00Z', '2027-01-01T05:00Z']]],
    ['FR', 'G', 'FR004', [[2, 'Fog', '2026-12-31T20:00Z', '']]],
  ]);
  same(
    'the list of the WMO is counted by country and kind, and a warning without an end still holds',
    byLand(
      [
        { url: 'cn-cma-xx/1.xml', event: 'gale', s: 2, expires: '2027-01-01 00:00:00', areaDesc: 'One' },
        { capURL: 'cn-cma-xx/2.xml', event: 'Gale', s: 2, expires: '2027-01-02 00:00:00', areaDesc: 'Two' },
        { url: 'cn-cma-xx/3.xml', event: 'cold wave', s: 4, expires: '2027-01-01 00:00:00', areaDesc: '' },
        { url: 'cn-cma-xx/4.xml', event: 'old', s: 4, expires: '2026-12-31 11:00:00', areaDesc: '' },
        { url: 'de-dwd-en/5.xml', event: 'wind', s: 4, expires: '2027-01-01 00:00:00', areaDesc: '' },
        { url: 'cn-cma-xx/6.xml', event: 'gale', s: 2, expires: '', areaDesc: 'Three' },
        { url: 'hk-hko-en/7.xml', event: 'Fire Danger Warning', s: 3, expires: '', areaDesc: 'Hong Kong' },
        {
          url: 'kr-kma-en/8.xml',
          event: 'Fog',
          s: 1,
          expires: '',
          areaDesc: `North; South;${'Mountainous areas of '.repeat(4)}; ;East;West`,
        },
      ],
      new Set(['DE']),
      now,
    ),
    [
      ['CN', 4, 4, [[4, 'cold wave', 1, '2027-01-01T00:00Z', [], 0], [2, 'gale', 3, '2027-01-02T00:00Z', ['One', 'Two', 'Three'], 1]]],
      ['HK', 3, 1, [[3, 'Fire Danger Warning', 1, '', ['Hong Kong'], 1]]],
      ['KR', 1, 1, [[1, 'Fog', 1, '', ['North', 'South', 'Mountainous areas of Mountainous areas of Mountainous areas …', 'East'], 1]]],
    ], // prettier-ignore
  );
  const wavy = Array.from({ length: 101 }, (_, i) => [i / 100, i % 2 ? 0.001 : 0]);
  same('an outline loses only the corners that nobody can see', simpler([...wavy, [1, 1], [0, 1], [0, 0]], 0.01), [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]); // prettier-ignore
  const speck = [[5, 5], [5.02, 5], [5.02, 5.02], [5, 5]], // prettier-ignore
    square = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]; // prettier-ignore
  check('specks beside a large area are left out, a small area alone stays', outline([speck, square]).length === 1 && outline([speck]).length === 1); // prettier-ignore

  const list = [['repository/tree', [{ path: 'README.md' }, { path: 'MeteoAlarm_Geocodes_2025_08_12.json' }, { path: 'MeteoAlarm_Geocodes_2026_11_13.json' }]]], // prettier-ignore
    f = (code, type) => ({ properties: { code, type }, geometry: { type: 'Polygon', coordinates: [square] } }),
    a = await run('warnareas', [['2026_11_13', { features: [f('FR001', 'EMMA_ID'), f('X', 'NUTS3')] }], ...list]);
  same('the newest list of areas is read', a.data, { FR001: [[0, 0, 1, 0, 1, 1, 0, 1, 0, 0]] });

  const later = new Date(Date.now() + 864e5).toISOString(),
    answers = [
      ['atom-france', feed(entry('Red Wind Warning issued for France - A', 'A', code('FR001'), '', later))],
      ['atom-germany', '<html>down for repairs</html>'],
      ['atom-', feed()],
      [
        'wmo_all',
        { items: [{ url: 'cn-cma-xx/1.xml', event: 'gale', s: 1, expires: later.slice(0, 19).replace('T', ' '), areaDesc: '' }] },
      ],
    ],
    before = { updated: hoursAgo(2), data: { world: [], rows: [['DE', 'Old', 'DE001', []], ['FR', 'Old', 'FR009', []]] } }, // prettier-ignore
    w = await run('warnings', answers, { prev: before });
  check(
    'a country whose feed does not answer keeps its older warnings, and is named',
    w.data.rows.map(r => r.slice(0, 2).join()).sort().join(';') === 'DE,Old;FR,A' && w.extra.late.join() === 'DE' && w.data.world[0][0] === 'CN', // prettier-ignore
    w,
  );
}
/* the air in cities */
{
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hb-air-')),
    towns = [
      ['Big', 'AA', '', 10, 10, 9e6],
      ['Beside Big', 'AA', '', 10.3, 10.3, 5e6],
      ['Second', 'AA', '', 20, 20, 4e6],
      ['Small capital', 'BB', '', 40, 40, 2e4],
    ];
  await fs.writeFile(path.join(dir, 'cities.json'), JSON.stringify({ data: towns }));
  const hourly = v => ({ hourly: { time: [3600, 7200], pm2_5: v } }),
    a = await run('cityair', [['air-quality-api.open-meteo.com', [hourly([7.4, 8.6]), hourly([null, null]), hourly([1, null])]]], { out: dir }); // prettier-ignore
  check(
    'every country has a city, and none is asked for twice',
    /latitude=10,40,20&longitude=10,40,20&/.test(a.asked[0]),
    a.asked,
  );
  same('a city without a figure is left out', a.data, {
    from: 3600,
    rows: [
      ['Big', 'AA', 10, 10, [7, 9]],
      ['Second', 'AA', 20, 20, [1, null]],
    ],
  });
  await fs.rm(dir, { recursive: true });
}
/* fires */
{
  const head =
      'latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight\n',
    line = (la, lo, day, time, sure, mw) => `${la},${lo},300,0.4,0.4,${day},${time},1,${sure},2.0NRT,280,${mw},D\n`,
    spots = hotSpots(
      head +
        line(10.001, 20.001, '2026-06-15', '1100', 'nominal', 5) +
        line(10.002, 20.002, '2026-06-15', '1100', 'high', 7.5) +
        line(10.001, 20.001, '2026-06-14', '1159', 'high', 90) + // 24 hours and a minute old
        line(30, 40, '2026-06-15', '0030', 'low', 50) +
        line('', '', '2026-06-15', '0030', 'high', 50),
      'NOAA-20',
      now,
    );
  check('fires: only the last 24 hours, no uncertain ones, no blank places', spots.length === 2, spots);
  same(
    'fires: neighbours are one point',
    mergeSpots([...spots, ...spots.map(s => ({ ...s, satellite: 'NOAA-21', at: '2026-06-15T11:50Z', mw: 1 }))]),
    [[10.002, 20.002, 13, 95, '2026-06-15T11:50Z', 'NOAA-21', 'high', 4]],
  );
  const day = hoursAgo(1).slice(0, 10),
    time = hoursAgo(1).slice(11, 16).replace(':', ''),
    some = head + line(1, 2, day, time, 'high', 5),
    f = await run('fires', [
      ['suomi', head],
      ['noaa-20', some],
    ]);
  check(
    'fires: a satellite that delivered nothing is named',
    f.extra.note?.includes('Suomi NPP delivered nothing') && f.extra.late?.join() === 'NOAA-21' && f.data.length === 1,
    f,
  );
}

/* events in the news */
{
  const u = s => 'https://example.com/news/' + s;
  check('events: a house fire is not armed fighting', kindOf(19, u('house-fire-kills-two-in-ohio')) === null);
  check('events: a car crash is not violence', kindOf(18, u('two-killed-in-crash-on-highway')) === null);
  check('events: a murder is not a war', kindOf(19, u('police-charge-suspect-with-murder-after-shooting')) === 18);
  check('events: shelling is armed fighting', kindOf(19, u('russian-missiles-hit-power-plant-in-kharkiv')) === 19);
  check(
    'events: a protest',
    kindOf(14, u('thousands-protest-against-new-law')) === 14 && kindOf(14, u('mayor-opens-new-school-building')) === null,
  );
  check(
    'events: opinion and sport are left out',
    kindOf(19, 'https://example.com/opinion/the-war-in-ukraine-must-end') === null &&
      kindOf(19, u('football-coach-under-fire-after-war-of-words')) === null,
  );
  const line = (root, url, mentions, place = 'Kharkiv, Kharkiv, Ukraine', type = '4', main = '1') => {
    const c = Array(61).fill('');
    Object.assign(c, {
      6: 'MINIST',
      16: 'X',
      25: main,
      28: root,
      31: mentions,
      51: type,
      52: place,
      56: '49.99',
      57: '36.23',
      59: '20260615110000',
      60: url,
    });
    return c.join('\t');
  };
  const rows = eventRows([
    line('19', u('missiles-hit-homes-in-kharkiv-overnight'), 3),
    line('19', u('drone-attack-on-kharkiv-kills-three'), 9),
    line('19', u('missiles-hit-homes-in-odesa-overnight'), 9), // the address names another place
    line('14', u('workers-protest-over-unpaid-wages'), 2, 'Ukraine', '1'), // a whole country is no place
  ]);
  check(
    'events: one point for each kind and place, the most mentioned story',
    rows.length === 1 && rows[0][6].includes('drone') && rows[0][9] === 1,
    rows,
  );
  same('events: names of people are words', rows[0].slice(7, 9), ['Minister', '']);

  // files of a quarter of an hour each: all since the last copy are read, at most those of a day, and what is missing is told
  const at = t => new Date(t).toISOString().replace(/\D/g, '').slice(0, 14),
    end = Date.parse('2026-06-15T12:00:00Z'),
    quarter = 15 * 60e3,
    gdelt = async (prev, gone = []) => {
      const files = [];
      const x = await run(
        'gdelt',
        [
          ['lastupdate.txt', `1 a http://data.gdeltproject.org/gdeltv2/${at(end)}.export.CSV.zip`],
          [
            '.export.CSV.zip',
            u => {
              const t = u.match(/(\d{14})\.export/)[1];
              files.push(t);
              if (gone.includes(t)) return undefined;
              const place = `Town ${t}, Ukraine`,
                c = line(
                  '19',
                  u.includes(at(end)) ? 'https://a.example/x' : `https://a.example/drone-attack-in-ukraine-${t}`,
                  5,
                  place,
                ).split('\t');
              Object.assign(c, { 56: String(1 + files.length / 5), 59: t });
              return zipped(c.join('\t'));
            },
          ],
        ],
        { prev },
      );
      return { ...x, files };
    },
    whole = await gdelt(null),
    prev = hours => ({ updated: 'x', upTo: at(end - hours * 36e5), gaps: [], data: { kind: {}, rows: [] } });
  check(
    'conflict reports: a first copy reads a whole day',
    new Set(whole.files).size === 96 &&
      whole.data.rows.length === 95 &&
      !/Missing/.test(whole.extra.note) &&
      whole.extra.gaps.length === 0,
    [whole.files.length, whole.data?.rows.length, whole.extra, whole.error],
  );
  const ten = await gdelt(prev(10));
  check(
    'conflict reports: after ten hours without a run, all ten are read',
    ten.files.length === 40 && ten.files.includes(at(end - 9.75 * 36e5)),
    ten.files.length,
  );
  check(
    'conflict reports: a copy that does not know its holes is made anew',
    (await gdelt({ ...prev(1), gaps: undefined })).files.length === 96,
  );
  const holes = [at(end - 8 * quarter), at(end - 9 * quarter), at(end - 20 * quarter)],
    part = await gdelt(prev(10), holes);
  check(
    'conflict reports: what the source has not given is told by the hour',
    /Missing, because the source has not given them: 15 June 06:45 to 07:00 UTC, 15 June 09:30 to 10:00 UTC\.$/.test(
      part.extra.note,
    ) &&
      part.extra.gaps.length === 3 &&
      part.extra.upTo === at(end),
    part.extra,
  );
  const next = await gdelt({ ...prev(0), gaps: part.extra.gaps }, [holes[2]]);
  check(
    'conflict reports: only the missing ones are asked for again',
    next.files.length === 3 && next.data?.rows.length === 2 && next.extra.gaps.join() === holes[2],
    [next.files, next.extra, next.error],
  );
  check(
    'conflict reports: with most files missing the older copy stays',
    /could not be fetched/.test(
      (
        await gdelt(
          prev(1),
          [1, 2, 3].map(n => at(end - n * quarter)),
        )
      ).error || '',
    ),
  );
}

/* power plants */
{
  same(
    'plants: sizes in every spelling',
    ['1,200 MW', '1 200 MW', '1.2 GW', '1200 MWe', '100.5 MW', '350000 kW', 'yes', ''].map(megawatts),
    [1200, 1200, 1200, 1200, 100.5, 350, null, null],
  );
  const osm = (name, lat, lon, mw, more) =>
    fromOSM({
      type: 'way',
      center: { lat, lon },
      tags: { name, 'plant:output:electricity': mw, 'plant:source': 'nuclear', ...more },
    });
  check(
    'plants: small ones and those without a size are left out',
    !osm('a', 1, 1, '99 MW') && !osm('a', 1, 1, 'yes') && !osm('a', undefined, 1, '200 MW'),
  );
  check(
    'plants: a name in Latin letters is preferred',
    osm('ЗАЭС', 1, 1, '200 MW', { 'name:en': 'Zaporizhzhia' }).name === 'Zaporizhzhia' &&
      osm('Olkiluoto', 1, 1, '200 MW', { 'name:en': 'X' }).name === 'Olkiluoto',
  );
  const wri = (name, la, lo) =>
      fromWRI({
        name,
        latitude: la,
        longitude: lo,
        capacity_mw: '1000',
        primary_fuel: 'Nuclear',
        owner: 'SociÃ©tÃ© A\\',
        country: 'USA',
      }),
    m = mergePlants(
      [osm('Now', 10, 10, '500 MW')],
      [{ la: 41.27, lo: -73.95 }],
      [wri('Same as now', 10.03, 10.01), wri('Indian Point', 41.27, -73.951), wri('Only old', 50, 5)],
      () => 'FRA',
    );
  same(
    'plants: closed ones are gone, those only in the old list carry its year',
    m.rows.map(x => [x[0], x[7]]),
    [
      ['Now', undefined],
      ['Only old', 2021],
    ],
  );
  same(
    'plants: kinds of fuel have one name each',
    ['coal;gas', 'waste_heat', 'Petcoke', 'natural gas', '', 'нефть'].map(fuelName),
    ['Coal', 'Waste heat', 'Petroleum coke', 'Gas', 'Not recorded', 'Other'],
  );
  same(
    'plants: sizes that hardly exist need the other list, and doubles are shown once',
    mergePlants(
      [
        osm('Village biogas', 51, 12, '1576 MW', { 'plant:source': 'biomass' }),
        osm('Roof', 46, 14, '3500 MW', { 'plant:source': 'solar' }),
        osm('Desert', 24, 54, '3500 MW', { 'plant:source': 'solar' }),
        osm('Big burner', 10, 10, '900 MW', { 'plant:source': 'biomass' }),
        osm('Twice', 40, 40, '200 MW'),
        osm('Twice', 40.001, 40, '200 MW'),
      ],
      [],
      [wri('Big burner', 10, 10)],
      () => 'FRA',
    ).rows.map(x => x[0]),
    ['Desert', 'Big burner', 'Twice'],
  );
  same(
    'plants: a plant is over when its tags say so, and a dam is not over when it was finished',
    [
      { power: 'plant', end_date: '2020-05' },
      { power: 'plant', disused: 'yes' },
      { power: 'plant', 'disused:power': 'plant' },
      { 'demolished:power': 'plant' },
      { power: 'plant', end_date: '2099' },
      { power: 'plant', end_date: '2003', 'plant:source': 'hydro' },
      { power: 'plant', 'demolished:power': 'generator' },
      { power: 'plant', end_date: 'unknown' },
    ].map(t => isOver(t)),
    [true, true, true, true, false, false, false, false],
  );
  const marked = mergePlants(
    markShut(
      [
        osm('Fukushima II', 37.317, 141.023, '4400 MW'),
        osm('Reactors over', 10, 10, '280 MW'),
        osm('One still runs', 20, 20, '2000 MW'),
        osm('Nothing known', 30, 30, '900 MW'),
      ],
      [
        { la: 10.01, lo: 10, over: true },
        { la: 20.01, lo: 20, over: true },
        { la: 20, lo: 20.01, over: false },
      ],
    ),
    [],
    [],
    () => 'JPN',
  );
  check(
    'plants: a nuclear plant that is shut has a remark, one with a running reactor has none',
    /since March 2011/.test(marked.rows[0][8]) &&
      marked.rows[0][7] === 0 &&
      /Shut down/.test(marked.rows[1][8]) &&
      marked.rows.slice(2).every(r => r.length === 7),
    marked.rows,
  );
  check('plants: kilowatts called megawatts are left out', !osm('a', 1, 1, '29961 MW', { 'plant:source': 'solar' }));
  check('plants: owners are readable', m.rows[1][6] === 'Société A', m.rows[1]);
  const at = countryFinder([
    {
      a3: 'AAA',
      t: 'Polygon',
      g: [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
          [0, 0],
        ],
        [
          [4, 4],
          [6, 4],
          [6, 6],
          [4, 6],
          [4, 4],
        ],
      ],
    },
    {
      a3: 'BBB',
      t: 'MultiPolygon',
      g: [
        [
          [
            [4, 4],
            [6, 4],
            [6, 6],
            [4, 6],
            [4, 4],
          ],
        ],
      ],
    },
  ]);
  same(
    'plants: the country is read off the map, with holes and the sea nearby',
    [at(1, 1), at(5, 5), at(10.5, 9.8), at(50, 50)],
    ['AAA', 'BBB', 'AAA', ''],
  );
}

/* plate readers */
{
  same(
    'readers: directions in every spelling',
    ['90', '-90', '450', 'NW', 'southwest', '10;190', '350-10', '45°', 'forward', undefined].map(directions),
    [[90], [270], [90], [315], [225], [10, 190], [0], [45], [], []],
  );
  const s = speller(['Flock Safety', 'Flock Safety', 'flock safety', 'Flock Safety, Inc.', 'Genetec', 'unknown']);
  same(
    'readers: one spelling for a name',
    ['flock safety', 'FLOCK SAFETY INC', 'genetec', 'unknown', undefined, 'New Firm'].map(s),
    ['Flock Safety', 'Flock Safety', 'Genetec', '', '', 'New Firm'],
  );
  const id = l => x => {
      if (!l.includes(x)) l.push(x);
      return l.indexOf(x);
    },
    brands = [],
    brand = id(brands),
    op = id([]);
  same(
    'readers: a plain one keeps its five fields',
    plateRow({ lat: 1.123456, lon: 2, tags: { direction: '-10', manufacturer: 'Flock Safety', operator: 'City' } }, brand, op),
    [1.12346, 2, 350, 0, 0],
  );
  same(
    'readers: details come last',
    plateRow(
      { lat: 1, lon: 2, tags: { direction: '10;20' } },
      brand,
      op,
      details({ model: ' Falcon ', start_date: '2024', 'operator:type': 'police' }),
    ),
    [1, 2, 10, 1, 1, [10, 20], { model: 'Falcon', type: 'police', start: '2024' }],
  );
  check('readers: one without a place is left out', plateRow({ tags: {} }, brand, op) === null);
  const node = tags => ({ id: 7, lat: 3, lon: 4, timestamp: '2026-02-03T00:00:00Z', tags }),
    gone = lifeRow(
      node({
        'removed:man_made': 'surveillance',
        'removed:surveillance:type': 'ALPR',
        'removed:direction': '90',
        'removed:manufacturer': 'Flock Safety',
      }),
      brand,
      op,
    ),
    plan = lifeRow(node({ 'proposed:man_made': 'surveillance', 'surveillance:type': 'ALPR' }), brand, op);
  check(
    'readers: removed ones keep direction and maker',
    gone.state === 'removed' &&
      gone.row[2] === 90 &&
      gone.row[3] === 0 &&
      gone.row[6].tag === 'removed' &&
      gone.row[6].noted === '2026-02-03',
    gone,
  );
  check(
    'readers: planned ones are found, ordinary cameras are not',
    plan.state === 'proposed' &&
      lifeRow(node({ 'removed:man_made': 'surveillance', 'surveillance:type': 'camera' }), brand, op) === null,
  );
  same(
    'readers: counts in squares',
    plateGrid({
      brand: ['Flock Safety', 'X'],
      rows: [
        [1.01, 2.01, 0, 0, 0],
        [1.09, 2.09, 0, 1, 0],
        [-0.01, 2.01, 0, 0, 0],
      ],
    }),
    {
      total: 3,
      rows: [
        [1.05, 2.05, 2, 1],
        [-0.05, 2.05, 1, 1],
      ],
    },
  );
  const reader = (id, tags, more) => ({ id, lat: 1, lon: 2, tags: { direction: '90', operator: 'City', ...tags }, ...more }),
    removed = node({ 'removed:man_made': 'surveillance', 'surveillance:type': 'ALPR', operator: 'A "B"\nC' }),
    answers = [
      ['removed:man_made', [removed]],
      ['a[ln]pr', [reader(1), reader(3), reader(2, { model: 'Falcon', 'camera:direction': '10' }, { lat: 5 })]],
    ],
    a = await run('alpr', [postpass(answers)]);
  check(
    'readers: twins at the same spot are one, and everything comes from OpenStreetMap',
    a.data?.rows.length === 2 &&
      a.data.rows.some(x => x[6]?.model === 'Falcon' && x[2] === 90) &&
      a.data.gone.length === 1 &&
      a.data.op[a.data.gone[0][4]] === 'A "B" C' &&
      !('noted' in a.data.gone[0][6]) &&
      a.data.planned.length === 0 &&
      a.asked.length === 2 &&
      a.asked.every(u => u.startsWith('https://postpass.geofabrik.de/')),
    a,
  );
  same('readers: dated by the day of the map they come from', a.extra.asOf, '2026-06-14');
  const undated = await run('alpr', [postpass(answers, null)]);
  check('readers: without that date the list still comes', undated.data?.rows.length === 2 && !undated.extra.asOf, undated);

  /* OpenStreetMap when it does not answer, or only half */
  const prev = {
      updated: hoursAgo(24),
      data: {
        brand: [''],
        op: ['Town', 'City'],
        rows: [[1.5, -90, 90, 0, 1]],
        gone: [[3, 4, 90, 0, 0, null, { tag: 'removed' }]],
      },
    },
    // the question about the removed ones is not answered
    part = [
      [
        'postpass.geofabrik.de',
        (u, o) =>
          o.body.get('data').includes('removed:man_made')
            ? '<html>too busy</html>'
            : { postpass_properties: {}, result: answers[1][1] },
      ],
    ],
    half1 = await run('alpr', part, { prev }),
    first = await run('alpr', part);
  check(
    'readers: removed ones stay from the older copy, and that is said',
    half1.data?.rows.length === 2 && half1.data.op[half1.data.gone[0][4]] === 'Town' && half1.extra.late?.length === 1,
    half1,
  );
  check(
    'readers: an unanswered question about removed ones is not an empty list',
    first.data && !('gone' in first.data) && !('planned' in first.data) && first.extra.late.length === 1,
    first,
  );
  const none = await run('alpr', [['postpass.geofabrik.de', '<html>too busy</html>']], { prev }),
    placeless = await run('alpr', [postpass([['a[ln]pr', [{ id: 1, lat: null, lon: null, tags: {} }]]])]);
  check('readers: without an answer the job fails, so that the older copy stays', !!none.error && !none.data, none);
  check('readers: an answer without places is a failure', /without their place/.test(placeless.error || ''), placeless);

  // the service does not say when something was last changed
  const past = (hours, gone) => ({ updated: hoursAgo(hours), data: { brand: [''], op: [''], rows: [], gone } }),
    was = (id, noted) => [[3, 4, 90, 0, 0, null, { tag: 'removed', id, noted }]],
    noted = async prev => (await run('alpr', [postpass(answers)], { prev })).data.gone[0][6].noted;
  same('readers: the day on which one was marked as removed stays', await noted(past(24, was('7', '2026-02-03'))), '2026-02-03');
  same(
    'readers: one that was not marked yesterday was marked today',
    await noted(past(24, was('8', '2026-02-03'))),
    '2026-06-14',
  );
  same('readers: after a long break nobody knows the day', await noted(past(240, was('8', '2026-02-03'))), undefined);
}

/* cameras and other devices: how many from far, and each of them in small files */
{
  const sql = [],
    world = [
      { i: 1, a: 1055001, o: -8999002, t: { 'surveillance:type': 'camera', operator: 'City' } },
      { i: 2, a: 1055001, o: -8999002, t: { 'surveillance:type': 'camera', 'camera:direction': '90' } },
      { i: 4, a: 1020000, o: -8999002, t: null },
      { i: 3, a: -1000, o: -1000, t: { 'surveillance:type': 'guard' } },
      { i: 9, a: 0, o: 0, t: {} }, // nowhere
    ],
    answer = (u, o) => {
      const q = o.body.get('data'),
        k = +/osm_id % 4 = (\d)/.exec(q)?.[1];
      sql.push(q);
      return postpass([['osm_id', world.filter(x => x.i % 4 === k)]])[1](u, o);
    },
    out = await fs.mkdtemp(path.join(os.tmpdir(), 'surv-')),
    half = await run('surv', [['postpass.geofabrik.de', '{"result" : [ {"i":105,"a":-900,"o":7}, {"i":10']], { out }),
    whole = await run('surv', [['postpass.geofabrik.de', answer]], { out }),
    read = f => JSON.parse(gunzipSync(readFileSync(path.join(out, 'surv', f))));
  check('cameras: an answer that breaks off is a failure', !half.data && /other than data/.test(half.error), half);
  check('cameras: a part that is empty is a failure', /a part of the cameras is missing/.test((await run('surv', [postpass([['osm_id', []]])], { out })).error || '')); // prettier-ignore
  const from = sql.length; // all questions so far
  check(
    'cameras: asked in four parts, without plate readers',
    from === 4 && sql.every((q, i) => q.includes('% 4 = ' + i) && /AND NOT tags @> '\{"surveillance:type":"ALPR"\}'/.test(q)),
    sql,
  );
  check(
    'cameras: counted in squares, and the count says which files belong to it',
    whole.data.rows.some(x => x.join() === '10.55,-89.95,2') && whole.data.tiles === JSON.parse(readFileSync(path.join(out, 'surv/made.json'))).at, // prettier-ignore
    whole.data,
  );
  const l = unpack(read('10_-90.json.gz'));
  same('cameras: one file for a whole degree holds each of them with what is known', l.map(x => [x.id, x.lat, x.lon, x.tags]), [
    [4, 10.2, -89.99002, {}],
    [1, 10.55001, -89.99002, { 'surveillance:type': 'camera', operator: 'City' }],
    [2, 10.55001, -89.99002, { 'surveillance:type': 'camera', 'camera:direction': '90' }],
  ]); // prettier-ignore
  await fs.writeFile(path.join(out, 'surv.json'), JSON.stringify({ data: whole.data }));
  check('cameras: with count and files of one moment nothing is missing', !(await jobs.surv.missing(out)));
  await fs.writeFile(path.join(out, 'surv.json'), JSON.stringify({ data: { ...whole.data, tiles: 'older' } }));
  check('cameras: files that belong to another count are made again', await jobs.surv.missing(out));
  await fs.rm(out, { recursive: true, force: true });
  // the other way to write it reads the whole world instead of an index
  check(
    'questions about the whole world use the index',
    tagged('name', "O'Hare") === `tags @> '{"name":"O''Hare"}'::jsonb`,
    tagged('name', "O'Hare"),
  );

  const kit = [
      { i: 1, a: 4000000, o: -9000000, t: { manufacturer: 'Flock Safety', name: 'Corner of 1st', 'surveillance:type': 'camera' } },
      { i: 2, a: 4100000, o: -9000000, t: { name: 'Flock Condor' } },
      { i: 3, a: 4200000, o: -9000000, t: { brand: 'Flock Safety', 'surveillance:type': 'ALPR' } },
    ],
    marked = [
      { i: 4, a: 5000000, o: 800000, t: { 'removed:man_made': 'surveillance', 'surveillance:type': 'camera' } },
      { i: 5, a: 5100000, o: 800000, t: { 'removed:man_made': 'surveillance', 'surveillance:type': 'ALPR' } },
    ],
    lists = await run('devices', [postpass([['flock', kit], ['removed:man_made', marked]])]); // prettier-ignore
  same('devices: Flock equipment without its plate readers, and no names that say something else', unpack(lists.data.flock).map(x => [x.id, x.tags]), [
    [1, { manufacturer: 'Flock Safety', 'surveillance:type': 'camera' }],
    [2, { name: 'Flock Condor' }],
  ]); // prettier-ignore
  same(
    'devices: of what is gone, plate readers have their own list',
    unpack(lists.data.marked).map(x => x.id),
    [4],
  );
  check('devices: without one of the lists the older copy stays', !!(await run('devices', [postpass([['flock', kit], ['removed:', []]])])).error); // prettier-ignore
}

/* police technology: the sentence of one agency under the name of another */
{
  const list = [
      ['Arizona Counter Terrorism Information Center', 'Phoenix', 'The Boston Regional Intelligence Center is one of 79 fusion centers in the United States.'], // prettier-ignore
      ['Boston Regional Intelligence Center', 'Boston', 'The Boston Regional Intelligence Center is one of 79 fusion centers in the United States.'], // prettier-ignore
      ['Macedonia Police Department', 'Macedonia', 'The Mentor Police Department uses Flock Safety readers.'],
      ['Mentor Police Department', 'Mentor', 'The Mentor Police Department uses Flock Safety readers.'],
      // names written in two ways, and a sentence about several
      ['Hazleton Police Department', 'Hazleton', 'The Hazelton Police Department uses body cameras.'],
      ['Hazelton Police Department', 'Hazelton', ''],
      [
        'Maui Police Department',
        'Wailuku',
        'The Honolulu Police Department and the state began using it, and then all counties.',
      ],
      ['Honolulu Police Department', 'Honolulu', ''],
      ['Lake County Sheriff', 'Lakeport', 'Body cameras since 2020.'],
    ],
    stray = strayText(list.map(x => x[0]));
  same(
    'police technology: only a sentence about another agency is left out',
    list.filter(x => stray(...x)).map(x => x[0]),
    ['Arizona Counter Terrorism Information Center', 'Macedonia Police Department'],
  );
}

/* towns for police technology */
{
  const town = (name, st, la, lo, pop) => ['1', name, name, '', la, lo, 'P', 'PPL', 'US', '', st, '', '', '', pop].join('\t'),
    head = 'USPS|GEOID|NAME|INTPTLAT|INTPTLONG\n',
    at = townFinder({
      geonames: [
        town('Saint Paul', 'MN', 44.9, -93.1, 300000),
        town('Springfield', 'IL', 39.8, -89.6, 114000),
        town('Springfield', 'IL', 1, 1, 500),
      ].join('\n'),
      townships: head + 'NJ|1|Ocean Township|39.7|-74.2\nNJ|2|Union township|40.7|-74.3\nNJ|3|Union township|40.6|-75.0',
      counties: head + 'GA|1|Sumter County|32.0|-84.2\nNJ|2|Hunterdon County|40.5|-74.9',
    });
  same(
    'towns: other spellings, the larger of two, townships, counties',
    [
      at('St. Paul', '', 'MN'),
      at('Springfield', '', 'IL'),
      at('Ocean Township', '', 'NJ'),
      at('Nowhere', '', 'GA', "Sumter County Sheriff's Office"),
    ],
    [
      { la: 44.9, lo: -93.1 },
      { la: 39.8, lo: -89.6 },
      { la: 39.7, lo: -74.2 },
      { la: 32, lo: -84.2, county: true },
    ],
  );
  check(
    'towns: two townships of one name are not guessed',
    at('Union Township', 'Hunterdon', 'NJ')?.county === true && at('Union Township', '', 'NJ') === null,
  );
}

/* news */
{
  const item = (t, u, d = 'Text', at = 'Mon, 15 Jun 2026 10:00:00 GMT') =>
      `<item><title>${t}</title><link>${u}</link><description>${d}</description><pubDate>${at}</pubDate></item>`,
    feed = newsItems(
      item('One &amp;amp; two', 'https://a.example/news/1', 'Aid&amp;nbsp;now') +
        item('Match report', 'https://a.example/sports/2') +
        item('From the future', 'https://a.example/3', '', 'Tue, 16 Jun 2026 10:00:00 GMT') +
        item('Script', 'javascript:alert(1)') +
        item('No date', 'https://a.example/4', '', 'soon'),
      'A',
      'world',
      now,
    );
  check(
    'news: entities are read; sport, wrong dates and odd links are left out',
    feed.length === 1 && feed[0].t === 'One & two' && feed[0].d === 'Aid now',
    feed,
  );
  const l = newsList([
    { ...feed[0], s: 'UN News', k: 'world', u: 'https://un.example/x?utm=1' },
    { ...feed[0], s: 'UN humanitarian news', k: 'aid', u: 'https://un.example/x' },
  ]);
  check('news: a story in two feeds appears once, in the special list', l.length === 1 && l[0].k === 'aid', l);
  const no = newsItems(
    [
      'Friday news quiz: a strike, a pull-up record and a leader',
      'Latest news bulletin | December 31st, 2026 – Evening',
      'In photos: the year on the coast',
      'The December Daily: Test Yourself With Our Geolocation Challenge',
    ]
      .map((t, i) => item(t, 'https://a.example/n/' + i))
      .join('') +
      item('A match', 'https://a.example/5').replace('</item>', '<category><![CDATA[Sport]]></category></item>') +
      item('Bulletin on the harvest', 'https://a.example/6').replace('</item>', '<category>World</category></item>'),
    'A',
    'world',
    now,
  );
  check('news: quizzes, bulletins and sport are no world news', no.length === 1 && /harvest/.test(no[0].t), no);

  // the store: a feed holds only its newest headlines, the older ones stay for a week
  const row = (h, s = 'France 24') => ({
      s,
      k: FEEDS[s][1],
      t: `Story of ${h}`,
      d: '',
      u: 'https://f.example/' + h,
      at: hoursAgo(h),
    }),
    rss = hours =>
      hours.map(h => item(`Story of ${h}`, 'https://f.example/' + h, '', new Date(Date.now() - h * 36e5).toUTCString())).join(''),
    feeds = hours => Object.entries(FEEDS).map(([n, [u]]) => [u, n === 'France 24' ? rss(hours) : rss([])]),
    week = {
      updated: hoursAgo(1),
      from: { 'France 24': hoursAgo(80) },
      data: [row(3), row(5), row(80), row(24 * 8), { ...row(9), s: 'Closed Paper' }],
    };
  let j = await run('news', feeds([1, 2, 3, 5]), { prev: week });
  check(
    'news: what is no longer in the feed stays for a week',
    j.data?.map(x => x.t.slice(9)).join() === '1,2,3,5,80',
    j.error || j.data,
  );
  check('news: the count goes on without a gap', j.extra.from['France 24'] === week.from['France 24'], j.extra);
  j = await run('news', feeds([1, 2]), { prev: week });
  check(
    'news: after a gap the count starts again',
    Math.abs(Date.parse(j.extra.from['France 24']) - Date.now() + 72e5) < 6e4,
    j.extra,
  );
  j = await run('news', feeds([]), { prev: week });
  check('news: when no feed answers the older copy stays', /none of the sources/.test(j.error), j);
  const t = Array.from({ length: 20 }, (_, i) => ({ at: hoursAgo(i) }));
  check('news: one very old story in a feed does not count', since([...t, { at: hoursAgo(150) }], [], null) > hoursAgo(20));
  check('news: nothing is said about more than a week', since([{ at: hoursAgo(900) }], [], null) > hoursAgo(24 * 7 + 1));
}

/* contractors */
{
  const who = (id, name, recipient_level, amount) => ({ id: id + '-' + recipient_level, uei: id, name, recipient_level, amount }),
    all = [
      who('A', 'ALPHA INC', 'P', 5e9),
      who('A', 'ALPHA INC', 'C', 3e9),
      who('B', 'BETA LLC', 'R', 2.5e8),
      who('Z', 'NOTHING PAID', 'R', 0),
    ],
    c = await run('contractors', [
      ['/recipient/ {"award_type"', (u, o) => ({ results: JSON.parse(o.body).page === 1 ? all : all.slice(0, 1) })],
      [
        'awarding_agency/',
        {
          results: [
            { name: 'Big Office', amount: 2e9 },
            { name: 'Other Office', amount: 2e8 },
            { name: 'Small', amount: 1e6 },
          ],
        },
      ],
      [
        '"name":"Big Office"',
        {
          results: [
            { uei: 'A', amount: 1e9 },
            { uei: 'B', amount: 5 },
            { uei: 'Q', amount: 7 },
          ],
        },
      ],
      ['"name":"Other Office"', { results: [{ uei: 'A', amount: 2e9 }] }],
    ]);
  same('contractors: each once, the largest first, with the offices that pay it', c.data?.rows, [
    ['ALPHA INC', 'A', 'P', 5e9],
    [
      'ALPHA INC',
      'A',
      'C',
      3e9,
      [
        [1, 2e9],
        [0, 1e9],
      ],
    ],
    ['BETA LLC', 'B', 'R', 2.5e8, [[0, 5]]],
  ]);
  same('contractors: offices that pay little are left out', c.data?.offices, ['Big Office', 'Other Office']);
  const d = await run('contractors', [
    ['/recipient/ {"award_type"', { results: all }],
    ['awarding_agency/', { results: Array.from({ length: 5 }, (_, i) => ({ name: 'Office ' + i, amount: 2e8 })) }],
    ['"name":"Office 0"', () => undefined],
    ['"name":"Office', { results: [{ uei: 'A', amount: 1e9 }] }],
  ]);
  check('contractors: an office that does not answer is named', /missing: Office 0\.$/.test(d.extra.note), d);
}

/* large contracts in the European Union and the United Kingdom */
{
  const today = new Date().toISOString().slice(0, 10),
    ago = days => hoursAgo(24 * days).slice(0, 10),
    rates = "<Cube currency='PLN' rate='4'/><Cube currency='SEK' rate='10'/><Cube currency='DKK' rate='7.5'/>",
    notice = (id, sum, money, over = {}) => ({
      'publication-number': id,
      'publication-date': ago(3) + '+01:00',
      'notice-title': { deu: 'Polen – Funk – Zakup', eng: 'Poland – Radio telephones – Zakup &amp; dostawa\u200b' },
      'buyer-name': { pol: ['Policja', 'Policja'] },
      'buyer-country': ['POL'],
      'winner-name': { pol: ['Radio Sp. z o.o.', 'Radio Sp. z o.o.', 'Example AG'] },
      'total-value': sum,
      'total-value-cur': money,
      ...over,
    }),
    ted = [
      ['ecb.europa.eu', rates],
      ['"iterationNextToken":"two"', { notices: [notice('5-2026', 3e7, ['EUR'], { 'winner-name': { deu: [...Array.from({ length: 39 }, (_, i) => 'Firma ' + i), 'Erika Mustermann'].reverse() } })], iterationNextToken: null }], // prettier-ignore
      [
        'ted.europa.eu',
        {
          notices: [
            notice('1-2026', 4e8, ['PLN']),
            notice('2-2026', 7e13, ['EUR'], { 'publication-date': ago(2) + 'Z' }),
            notice('3-2026', 3e7, ['EUR', 'DKK']),
            notice('4-2026', 9e7, ['EUR'], { 'winner-name': undefined }),
            notice('6-2026', 9e7, ['XXX']),
          ],
          iterationNextToken: 'two',
        },
      ],
    ],
    a = await run('eucontracts', ted);
  check('EU contracts: in a long list of suppliers single people are counted, not named', !/Mustermann/.test(JSON.stringify(a.data)) && /28 more/.test(a.data?.rows[2][4]), a.data?.rows[2]); // prettier-ignore
  same('EU contracts: in euros, each name once, without the country in the title, the newest first', a.data?.rows, [
    ['2-2026', ago(2), null, 'Policja', 'Radio Sp. z o.o.; Example AG', 'Radio telephones – Zakup & dostawa', 'PL'],
    ['1-2026', ago(3), 1e8, 'Policja', 'Radio Sp. z o.o.; Example AG', 'Radio telephones – Zakup & dostawa', 'PL'],
    ['5-2026', ago(3), 3e7, 'Policja', Array.from({ length: 12 }, (_, i) => 'Firma ' + (38 - i)).join('; ') + '; and 28 more', 'Radio telephones – Zakup & dostawa', 'PL'], // prettier-ignore
  ]);
  check(
    'EU contracts: asked for a year, and each kind of money from the same worth on',
    a.asked[1]?.includes(`publication-date>=${ago(365).replaceAll('-', '')}`) &&
      a.asked[1].includes('(PLN) AND total-value>=80000000'),
    a.asked[1],
  );
  const old = { data: { to: ago(1), rows: [['9-2026', ago(20), 5e7, 'B', 'C', 'D', 'SE'], ['8-2025', ago(400), 5e7, 'B', 'C', 'D', 'SE'], ['1-2026', ago(3), 1, 'B', 'C', 'D', 'SE']] } }, // prettier-ignore
    b = await run('eucontracts', ted, { prev: old });
  check(
    'EU contracts: later only the last days are asked, and what is older than a year goes',
    b.asked[1]?.includes(`publication-date>=${ago(6).replaceAll('-', '')}`) &&
      b.data.rows.map(x => x[0]).join() === '2-2026,1-2026,5-2026,9-2026' &&
      b.data.rows[1][2] === 1e8,
    [b.asked[1], b.data?.rows],
  );
  const c = await run('eucontracts', [['ecb.europa.eu', '<html>']]);
  check('EU contracts: without exchange rates the older copy stays', /no exchange rates/.test(c.error), c);

  const uk = (id, over = {}) => ({
      item: { id, title: 'Roads &amp; paths', publishedDate: ago(4) + 'T10:00:00Z', awardedValue: 2e6, awardedSupplier: 'Example Ltd,Other &amp; Sons, Ltd', organisationName: 'A COUNCIL', ...over }, // prettier-ignore
    }),
    d = await run('ukcontracts', [
      ['contractsfinder', { hitCount: 5, noticeList: [uk('a'), uk('b', { awardedValue: 5e5 }), uk('c', { organisationName: 'a3b773bedbb680101b84a5305b961983', publishedDate: today + 'T01:00:00Z' }), uk('d', { publishedDate: ago(500) }), uk('e', { awardedSupplier: null })] }], // prettier-ignore
    ]);
  same('UK contracts: each once, with the sum, the buyer and the suppliers', d.data?.rows, [
    ['c', today, 2e6, '', 'Example Ltd; Other & Sons, Ltd', 'Roads & paths', 'GB'],
    ['a', ago(4), 2e6, 'A COUNCIL', 'Example Ltd; Other & Sons, Ltd', 'Roads & paths', 'GB'],
  ]);
  check('UK contracts: a year is asked for month by month', d.asked.length === 13, d.asked.length);
  const e = await run('ukcontracts', [['contractsfinder', { noticeList: [uk('a')] }]], { prev: { data: d.data } });
  check('UK contracts: later only the last days', e.asked.length === 1 && e.data.rows.length === 2, [e.asked, e.data]);
}

/* the smaller jobs */
{
  const v = await run(
    'volcanoes',
    [
      [
        'WeeklyVolcano',
        '<item><title>Kilauea (United States) - Report for 1 June-7 June 2026 - NEW</title><description>Within Kilauea?s crater.</description><georss:point>19.421 -155.287</georss:point></item><item><title>Blank (X) - Report</title><georss:point></georss:point></item>',
      ],
    ].map(([, b]) => ['volcano.si.edu', b]),
  );
  check(
    'volcanoes: lost apostrophes are put back, blank places left out',
    v.data?.length === 1 && v.data[0].d.includes('Kilauea’s'),
    v,
  );

  const sensor = (over = {}) => ({ device_urn: 'x', loc_lat: 1, loc_lon: 2, when_captured: hoursAgo(1), ...over }),
    rad = await run('radiation', [
      [
        'safecast',
        [
          sensor({ lnd_7318u: 33.4 }),
          sensor({ lnd_7128ec: 13 }),
          sensor({ lnd_712u: 0 }),
          sensor({ lnd_7318u: 30, when_captured: hoursAgo(24 * 9) }),
        ],
      ],
    ]);
  same(
    'radiation: a dose only for the tube whose factor is known, no zeros, no old ones',
    rad.data?.map(x => [x[4], x[7], x[8]]),
    [
      [33.4, 0.1, 'lnd_7318u'],
      [13, null, 'lnd_7128ec'],
    ],
  );

  const plane = over => ({ hex: 'a', lat: 1, lon: 2, ...over }),
    mil = await run('milair', [
      [
        'adsb.lol',
        {
          ac: [
            plane({ flight: 'RCH123 ', t: 'C17', r: '05-5140', alt_baro: 30000, gs: 400.4, track: 90.2 }),
            plane({ t: 'TWR' }),
            plane({ flight: 'N7909N', r: 'N7909N', t: 'C172' }),
            plane({ flight: '@@@@@@@@', t: 'H60', alt_baro: 'ground' }),
            plane({ t: 'H60', alt_baro: -1000 }),
            { hex: 'b', t: 'K35R', flight: 'HOBO12' },
            { hex: 'c', t: 'TWR' },
          ],
        },
      ],
    ]);
  same(
    'military aircraft: no masts, no private planes; unknown is blank, ground is 0',
    mil.data?.map(x => [x[1], x[6], x[7], x[8]]),
    [
      ['RCH123', 30000, 400, 90],
      ['', 0, null, null],
      ['', null, null, null],
    ],
  );

  check('those that do not send where they are are counted', mil.extra.hidden === 1, mil.extra);

  const claim = (victim, over = {}) => ({ victim, group: 'g', country: 'US', attackdate: '2026-06-01', ...over }),
    ran = await run('ransomware', [
      [
        'ransomware.live',
        [
          claim('Acme'),
          claim('Acme'),
          claim('Company #437'),
          claim('C******* C****'),
          claim('Bäcker', { country: '', domain: 'https://www.baecker.de/x' }),
          claim('Start', { country: '', domain: 'start.io' }),
        ],
      ],
    ]);
  same(
    'ransomware: no hidden names, no doubles, country from the web address and marked as such',
    ran.data?.map(x => [x[0], x[2], x[5], x[6]]),
    [
      ['Acme', 'US', '', undefined],
      ['Bäcker', 'DE', 'baecker.de', 'domain'],
      ['Start', '', 'start.io', undefined],
    ],
  );

  const post = (post_title, over = {}) => ({ post_title, group_name: 'g', country: 'US', published: '2023-10-27T10:00:00Z', description: 'text of a gang', post_url: 'http://x.onion/', ...over }), // prettier-ignore
    all = await run('claims', [
      ['data.ransomware.live', [post('The Acme Company'), post('Company #437'), post('T** G****'), post('Bäcker AG', { website: 'www.baecker.de', published: '2019-01-02T00:00:00Z' })]], // prettier-ignore
    ]),
    text = JSON.stringify(all.data);
  same('claims: counted without the hidden names', [all.data?.total, all.data?.from], [2, '2019-01-02']);
  check('claims: the index holds no name, no website and no text of a gang', !/acme|b(ä|ae)cker|onion|gang/i.test(text.replace('"gangs"', '')), text); // prettier-ignore
  same(
    'claims: but it knows them when asked',
    [['org', 'Acme'], ['org', 'Bäcker'], ['domain', 'baecker.de'], ['org', 'Acne']].map(([k, l]) => findClaims(all.data, k, l).map(x => [x.how, x.day, x.land, x.gang].join(' '))[0]), // prettier-ignore
    ['same 2023-10-27 US g', 'same 2019-01-02 US g', 'same 2019-01-02 US g', null],
  );

  const paid = (address, family, ...sums) => ({
      address,
      family,
      blockchain: 'bitcoin',
      createdAt: '2024-10-0' + (sums.length + 1),
      transactions: sums.map((amountUSD, i) => ({ time: 1590164903 + i * 864e2, amountUSD })),
    }),
    wal = await run('wallets', [
      [
        'ransomwhe.re',
        {
          result: [
            paid('1H2Spjde9d6YaoBfJ4LYmFWxDsgmxf92Ln', 'Netwalker', 10.4, 20),
            paid('3FvLioiqF2TrQgZ9zRMdd7QUfc2hTjKZfL', 'Unlabeled'),
            { ...paid('0x' + 'a'.repeat(40), 'Other', 5), blockchain: 'ethereum' },
            paid('not an address', 'Other'),
          ],
        },
      ],
    ]);
  same('ransom wallets: end of the address, family, sum, payments, last day', wal.data, {
    families: ['', 'Netwalker'],
    rows: [
      ['QUfc2hTjKZfL', 0],
      ['WxDsgmxf92Ln', 1, 30, 2, '2020-05-23'],
    ],
  });
  check('ransom wallets: dated by the newest report', wal.extra.asOf === '2024-10-03', wal.extra);

  const tool = (name, url, o) => ({
      name,
      type: 'url',
      url,
      status: 'live',
      pricing: 'free',
      opsec: 'passive',
      description: 'A tool.',
      ...o,
    }),
    fill = Array.from({ length: 600 }, (_, i) => tool(`Map ${i}`, `https://maps.example/${i}`)),
    names = (u, status = /nobody\./.test(u) ? 3 : /lost\d?\./.test(u) ? 2 : 0) => ({
      Status: status,
      Answer: status ? undefined : [{ type: 1, data: '192.0.2.1' }],
    }),
    page = title => () => new Response(`<html><title>${title}</title></html>`, { headers: { 'content-type': 'text/html' } }),
    there = [
      ['hush.example&', new Response('busy', { status: 503 })], // the name service itself has a fault
      ['dns.google', u => names(u)],
      ['cloudflare-dns.com', u => names(u)],
      ['g.example/', undefined], // a page that is not there
      ['sold.example', page('This domain is for sale')],
      ['drowsy.example', () => { throw new Error('no answer'); }], // prettier-ignore
      ['asleep.example', () => { throw new Error('no answer'); }], // prettier-ignore
      ['www.google.com/alerts', page('A tool')],
      ['.example/', page('A tool')],
    ],
    dir = await run(
      'tools',
      [
        [
          'OSINT-Framework',
          {
            name: 'OSINT Framework',
            children: [
              { name: 'Maps', children: fill },
              {
                name: 'Username',
                children: [
                  {
                    name: 'Search',
                    children: [
                      tool('Finder (T)', 'https://a.example/', {
                        localInstall: true,
                        registration: true,
                        opsec: 'active',
                        description: 'Finds  names.',
                      }),
                      tool('Finder again', 'https://a.example/'),
                      tool('Gone', 'https://b.example/', { status: 'down' }),
                      tool('A script', 'javascript:alert(1)'),
                      tool('Faces', 'https://pimeyes.com/en'),
                      tool('Nice name', 'https://c.example/', { description: 'A people search engine.' }),
                      tool('Costly', 'http://d.example/', { pricing: 'paid', status: 'degraded' }),
                      tool('Says nothing', 'https://h.example/', { description: '' }),
                      tool('Dialler', 'https://i.example/', { description: 'Finds who has a phone number.' }),
                      tool('Alerts', 'https://www.google.com/alerts', { description: undefined }),
                      tool('No such name', 'https://nobody.example/x'),
                      tool('No such page', 'https://g.example/old'),
                      tool('Sold', 'https://sold.example/'),
                      tool('Closed', 'https://www.binaryedge.io/'),
                      tool('Asleep', 'https://asleep.example/'),
                      tool('Drowsy', 'https://drowsy.example/'),
                      tool('Lost', 'https://lost.example/'),
                      tool('Lost for weeks', 'https://lost2.example/'),
                      tool('Not known', 'https://hush.example/'),
                      tool('Fill in', 'https://g.example/user/%3Cname%3E', { editUrl: true }),
                    ],
                  },
                ],
              },
              { name: 'Dating', children: [tool('Hearts', 'https://e.example/')] },
              { name: 'IP & MAC Address', children: [{ name: 'IP Loggers', children: [tool('Trap', 'https://f.example/')] }] },
              { name: 'Archives', children: [tool('Lost archive', 'https://nobody.example/y')] },
              { name: 'Training', children: [tool('Finder', 'http://www.a.example', { description: 'The same' })] },
            ],
          },
        ],
        ...there,
      ],
      { prev: { data: { silent: { 'https://asleep.example/': '2026-01-02', 'https://lost2.example/': '2026-01-02' } } } },
    );
  same('tool directory: dead, doubled and harmful entries stay out, and what to know is marked', dir.data?.rows.slice(600), [
    ['Finder', 'https://a.example/', 'Finds names.', 1, 'Search', 1 | 8 | 64, [[2, '']]], // under two subjects, and one row
    ['Costly', 'http://d.example/', 'A tool.', 1, 'Search', 2 | 32],
    ['Alerts', 'https://www.google.com/alerts', 'Sends a mail when Google finds something new for your words.', 1, 'Search', 0],
    ['Asleep', 'https://asleep.example/', 'A tool.', 1, 'Search', 128],
    ['Drowsy', 'https://drowsy.example/', 'A tool.', 1, 'Search', 0],
    ['Lost', 'https://lost.example/', 'A tool.', 1, 'Search', 128], // nobody can open it, which is said at once
    ['Not known', 'https://hush.example/', 'A tool.', 1, 'Search', 0],
    ['Fill in', 'https://g.example/user/%3Cname%3E', 'A tool.', 1, 'Search', 16],
  ]);
  check(
    'tool directory: says how many addresses no longer work',
    /and 6 whose address no longer works/.test(dir.extra.note),
    dir.extra,
  );
  const now = new Date().toISOString().slice(0, 10);
  same('tool directory: remembers since when a page is silent', dir.data?.silent, {
    'https://lost.example/': now,
    'https://lost2.example/': '2026-01-02', // stays away next month too
    'https://asleep.example/': '2026-01-02',
    'https://drowsy.example/': now,
    'https://hush.example/': now,
  });
  same('tool directory: a subject with nothing left is gone', dir.data?.groups, ['Maps', 'Username', 'Training']);
  const cut = await run(
    'tools',
    [
      ['OSINT-Framework', { name: 'x', children: [{ name: 'Maps', children: fill.map((t, i) => ({ ...t, url: `https://m${i}.example/` })) }] }], // prettier-ignore
      ['dns.google', () => { throw new Error('offline'); }], // prettier-ignore
      ['cloudflare-dns.com', () => { throw new Error('offline'); }], // prettier-ignore
    ],
    { prev: dir },
  );
  check('tool directory: when nothing answers the older copy stays', /fault must be on this side/.test(cut.error || ''), cut.error); // prettier-ignore
  const few = await run('tools', [['OSINT-Framework', { name: 'x', children: [{ name: 'Maps', children: fill.slice(0, 20) }] }]]);
  check('tool directory: a list that shrank is a fault', /Only 20 tools/.test(few.error || ''), few);

  {
    /* GPS interference and harm to civilians */
    const line = (hex, good, bad) => `${hex},${good},${bad}`,
      many = Array.from({ length: 6000 }, (_, i) => line('84' + (i + 4096).toString(16).padStart(6, '0') + 'fffffff', 9, 0)),
      csv = [
        'hex,count_good_aircraft,count_bad_aircraft',
        ...many,
        line('842c001ffffffff', 90, 10),
        line('842c003ffffffff', 95, 3),
        line('842c005ffffffff', 30, 1),
      ].join('\n'),
      days = '2026-12-28,false,1,x\n2026-12-29,false,1,x\n',
      jam = await run('jamming', [
        ['manifest.csv', days],
        ['2026-12-29-h3_4.csv', csv],
      ]);
    same(
      'GPS interference: the newest day, and one bad aircraft proves nothing',
      [jam.data?.date, jam.data?.all, jam.data?.rows.map(x => x.slice(0, 2))],
      [
        '2026-12-29',
        6003,
        [
          [90, 10],
          [95, 3],
        ],
      ],
    );
    const ring = jam.data?.rows[0][2] || [];
    check('GPS interference: an area is a closed outline', ring.length === 7 && ring[0].join() === ring[6].join(), ring);
    const again = await run('jamming', [['manifest.csv', days]], { prev: { data: jam.data } });
    check(
      'GPS interference: the same day is not fetched twice',
      again.data === jam.data && again.extra.asOf === '2026-12-29',
      again,
    );
    const thin = await run('jamming', [
      ['manifest.csv', days],
      ['h3_4.csv', csv.slice(0, 900)],
    ]);
    check('GPS interference: half a file is a fault', /only \d+ hexagons/.test(thin.error || ''), thin);
    const x = { id: 'A', date: '2024-01-02', latitude: 50, longitude: 30, location: 'Kyiv', description: 'A <b>house</b>', impact: ['Residential', 'Undefined'], weapon_system: ['Unknown'], sources: ['https://a.example/1', 'javascript:1'], graphic: true }, // prettier-ignore
      hurt = await run('harm', [
        ['timemap/api.json', [x, { ...x, id: 'B', date: '2025-01-02', graphic: false }, { ...x, latitude: null }]],
      ]);
    same('harm to civilians: newest first, only secure links, nothing without a place', hurt.data, [
      ['B', '2025-01-02', 50, 30, 'Kyiv', 'A house', 'Residential', '', ['https://a.example/1'], 0],
      ['A', '2024-01-02', 50, 30, 'Kyiv', 'A house', 'Residential', '', ['https://a.example/1'], 1],
    ]);
  }

  const bot = { ip_address: '192.0.2.1', port: 1, first_seen: '2026-01-02 10:00:00', last_online: '2026-03-04' },
    c2 = await run('c2', [['feodotracker', [bot]]]),
    none = await run('c2', [['feodotracker', []]], { prev: { data: Array(20).fill([]) } });
  check('botnet list: dated by its newest entry', c2.extra.asOf === '2026-03-04' && c2.extra.note, c2);
  check('botnet list: suddenly empty is a fault', /empty list/.test(none.error || ''), none);

  {
    /* police calls: what is over stays for a day, addresses are cut before they are stored */
    const ago = h => new Date(Date.now() - h * 36e5).toISOString().slice(0, 16),
      local = h => new Date(Date.now() - h * 36e5).toLocaleString('sv-SE', { timeZone: 'America/Chicago' }),
      log = (n, what, where, h = 2) => ({
        event_number: n,
        incident_type_desc_display: what,
        full_address: where,
        dispatch_date_time: local(h),
      }),
      old = (id, h) => ['rockford', id, ago(h) + 'Z', 'Shots Fired', 42.25, -89.05, '100 block of Main St'],
      calls = await run(
        'calls',
        [
          [
            'illinois-edp',
            [
              log('n1', 'Shots Fired', '1234 Main St'),
              log('n2', 'Welfare Check', '1 Elm St'),
              log('n3', 'Shots Fired', '9 Lost Rd'),
              log('n4', 'Shots Fired', '1234 Main St', 30),
              log('o1', 'Shots Fired', '99 Main St'),
            ],
          ],
          [
            'geocoding.geo.census.gov',
            '"n1","1234 Main St, Rockford, IL, ","Match","Exact","1234 MAIN ST","-89.05123,42.27123","1","L"\n"n3","9 Lost Rd, Rockford, IL, ","No_Match"\n',
          ],
          [
            'Shots_Fired_Last7Days',
            {
              features: [
                {
                  // this number means the clock there
                  attributes: {
                    Master_Incident_Number: 'p1',
                    Problem: 'Shooting (PFE)',
                    Response_Date: Date.parse(local(40) + 'Z'),
                  },
                  geometry: { x: -93.31234, y: 45.01234 },
                },
              ],
            },
          ],
          [
            'monroecounty',
            `<item><title>SEE/SMELL SMOKE at 740 CLIFFORD AVE ROC: @UNIT</title><pubDate>${new Date(Date.now() - 6e5).toUTCString()}</pubDate><guid>https://a.test/x?M1</guid><geo:lat>+43.1755</geo:lat><geo:long>-77.6034</geo:long></item>`,
          ],
          [
            'media.chp.ca.gov',
            `<State><Log ID = "h1"><LogTime>"${new Date(Date.now() - 12e5)
              .toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short' })
              .replace(/,/g, '')
              .replace(
                /\s+([AP]M)/,
                '$1',
              )}"</LogTime><LogType>"1182-Trfc Collision-No Inj"</LogType><Location>"11204 Sr89"</Location><Area>"Quincy"</Area><LATLON>"40047275:120979956"</LATLON><LogDetails></Log></State>`,
          ],
        ],
        {
          prev: {
            updated: ago(1) + 'Z',
            data: [old('o1', 5), old('o2', 25), ['orlando', 'x', ago(3) + 'Z', 'Robbery', 28.5, -81.3, '']],
          },
        },
      );
    same(
      'police calls: medical ones, old ones and those without a place are left out, and a list that fails keeps its last rows',
      calls.data?.map(x => [x[0], x[1], x[4], x[5], x[6]]),
      [
        ['monroe', 'M1', 43.175, -77.603, '700 block of Clifford Ave'],
        ['california', 'h1', 40.047, -120.98, '11200 block of SR 89, Quincy area'],
        ['rockford', 'n1', 42.271, -89.051, '1200 block of Main St'],
        ['orlando', 'x', 28.5, -81.3, ''],
        ['rockford', 'o1', 42.25, -89.05, '100 block of Main St'],
        ['minneapolis', 'p1', 45.012, -93.312, ''],
      ],
    );
    check('police calls: the lists that failed are named', calls.extra.late?.join() === 'nashville,orlando', calls.extra);

    // Minneapolis: renewed once a day, and often too busy
    let asked = 0;
    const row = ['minneapolis', 'p0', ago(2) + 'Z', 'Gunshots', 45, -93.3, ''],
      calm = hours => ({ prev: { updated: ago(1) + 'Z', data: [row], parts: { minneapolis: ago(hours) + 'Z' } } }),
      busy = [
        ['afSMGVsC7QlRK1kZ', () => (++asked < 4 ? { error: { message: 'Too many requests.' } } : { features: [] })],
        [
          'monroecounty',
          `<item><title>MVA at 740 CLIFFORD AVE ROC: @UNIT</title><pubDate>${new Date(Date.now() - 6e5).toUTCString()}</pubDate><guid>https://a.test/x?M2</guid><geo:lat>+43.1755</geo:lat><geo:long>-77.6034</geo:long></item>`,
        ],
      ],
      young = await run('calls', busy, calm(2));
    check(
      'police calls: a list that changes once a day is left alone while its copy is young, and keeps its date',
      asked === 0 && young.data?.length === 2 && young.extra.parts.minneapolis === calm(2).prev.parts.minneapolis,
      [asked, young],
    );
    const later = await run('calls', busy, calm(6));
    check(
      'police calls: a busy server is asked again in the same run',
      asked === 4 && !later.extra.late?.includes('minneapolis') && later.data?.length === 2,
      [asked, later.extra],
    );
  }

  {
    /* crimes with an address and no position */
    const day = 864e5,
      date = (d, tz) => new Date(Date.now() - d * day).toLocaleString('sv-SE', { timeZone: tz }).replace(' ', 'T'),
      LA = 'America/Los_Angeles',
      // finds what it knows, in the towns that have it
      census = known => [
        'geocoding.geo.census.gov',
        (_, o) =>
          o.body
            .get('addressFile')
            .text()
            .then(t => {
              asked.push(...t.split('\n').filter(Boolean));
              return t
                .split('\n')
                .filter(Boolean)
                .map(l => {
                  const [id, street, town] = l.split(',').map(x => x.replaceAll('"', '')),
                    at = known[`${street}, ${town}`];
                  return at ? `"${id}","x","Match","Exact","x","${at[1]},${at[0]}","1","L"` : `"${id}","x","No_Match"`;
                })
                .join('\n');
            }),
      ],
      asked = [],
      answers = [
        [
          'data.honolulu.gov',
          [
            { incidentnum: 'h1', type: 'BURGLARY', date: date(2, 'Pacific/Honolulu'), blockaddress: '980100 LIPOA PL' },
            { incidentnum: 'h2', type: 'ASSAULT', date: date(2, 'Pacific/Honolulu'), blockaddress: '1000 BISHOP ST' },
          ],
        ],
        [
          'data.sccgov.org',
          [
            {
              case_number: 's1',
              incident_type_primary: 'ROBBERY',
              incident_datetime: date(2, LA),
              address_1: '700 Block MAIN ST',
            },
            {
              case_number: 's2',
              incident_type_primary: 'ROBBERY',
              incident_datetime: date(2, LA),
              address_1: '700 Block OAK ST',
            },
            {
              case_number: 's3',
              incident_type_primary: 'WELFARE CHECK',
              incident_datetime: date(2, LA),
              address_1: '700 Block OAK ST',
            },
          ],
        ],
        [
          'data.auburnwa.gov',
          [
            { casenumber: 'a1', offense: 'Theft', reported: hoursAgo(50), address: '1234 A ST NE; #B315' },
            { casenumber: 'a2', offense: 'Verbal Domestic', reported: hoursAgo(50), address: '1234 A ST NE' },
            { casenumber: 'a3', reported: hoursAgo(50), address: '1234 A ST NE' },
          ],
        ],
        [
          'transparentrichmond',
          [
            ['r1', 'VANDALISM ($400 OR MORE)-FEL | 594(B)(1)', '100', 'ELM ST'],
            ['r1', 'ROBBERY/FIREARM | 211A', '100', 'ELM ST'],
            ['r1', 'PETTY THEFT (OTHER/NOT SPECIFICALLY CLASSIFIED)/484(A)', '9000', 'FAR AVE'],
            ['r2', 'MENTAL | 5150', '100', 'ELM ST'],
          ].map(([reportnumber, offensecode, streetblock, streetname]) => ({
            reportnumber,
            offensecode,
            offensedateutc: date(3, LA),
            streetblock,
            streetname,
            zipcode: '94801',
          })),
        ],
        census({
          '98-100 LIPOA PL, ': [21.39, -157.95],
          '700 MAIN ST, San Jose': [37.33, -121.89],
          '700 OAK ST, San Jose': [37.33, -121.89],
          '700 OAK ST, Los Altos': [37.38, -122.11],
          '1234 A ST NE, Auburn': [47.3123, -122.2281],
          '100 ELM ST, Richmond': [37.94, -122.35],
          '9000 FAR AVE, Richmond': [37.98, -122.33],
        }),
      ],
      old = (id, days, what = 'Theft', where = 'x') => ['honolulu', id, hoursAgo(days * 24), what, 21.3, -157.8, where],
      first = await run('reports', answers),
      short = l => l?.map(x => [x[0], x[1], x[3], x[4], x[5], x[6], ...(x[7] || [])].join('|')).sort();
    same('reports: places are looked up, and what may not be shown is not stored', short(first.data), [
      'auburn|a1|Theft|47.312|-122.228|1200 block of A St NE',
      'honolulu|h1|Burglary|21.39|-157.95|Lipoa Pl, block 98-100',
      'richmond|r1/2|Petty theft|37.98|-122.33|9000 block of Far Ave',
      'richmond|r1|Robbery / firearm|37.94|-122.35|100 block of Elm St|Vandalism ($400 or more)',
      'santa-clara|s1|Robbery|37.33|-121.89|700 block of Main St',
    ]);
    check(
      'reports: a street that several towns have is no place',
      !first.data?.some(x => x[1] === 's2') && asked.some(x => /OAK ST.*San Jose/.test(x)),
      asked,
    );
    check(
      'reports: the lists that failed are named',
      first.extra.late?.join() === 'charlottesville,norfolk,providence',
      first.extra,
    );
    check(
      'reports: names of officers are not asked for',
      first.asked.every(
        u => !/officer|name(?!%2C|,|&|%20|\+|$)/i.test(new URL(u.split(' ')[0]).search.replace(/streetname/gi, '')),
      ),
      first.asked,
    );
    asked.length = 0;
    const next = await run('reports', answers, {
      prev: {
        updated: hoursAgo(7),
        data: [old('o1', 20), old('o2', 31), old('o3', 5), old('h2', 2, 'Assault', '1000 block of Bishop St')],
      },
    });
    same(
      'reports: a place that is known is not looked up again, and what is older stays for a month',
      short(next.data).slice(1, 4),
      [
        'honolulu|h1|Burglary|21.39|-157.95|Lipoa Pl, block 98-100',
        'honolulu|h2|Assault|21.3|-157.8|1000 block of Bishop St',
        'honolulu|o1|Theft|21.3|-157.8|x',
      ],
    );
    check(
      'reports: only what is new goes to the census',
      !asked.some(x => /BISHOP/.test(x)) && asked.some(x => /LIPOA/.test(x)),
      asked,
    );
    check(
      'reports: numbers of laws are no words',
      lawless('BATTERY:SPOUSE/EX SPOUSE/DATE/ETC | 243(E)(1)') === 'DOMESTIC BATTERY',
    );
  }

  {
    /* two lists that the police empty on 1 January */
    const tz = 'America/Toronto',
      at = s => Date.parse(s),
      is = (now, from, running) => {
        const q = quarter(tz, at(now));
        return new Date(q.from).toISOString() === from && q.running === running;
      };
    check(
      'the last quarter: that of the running year from October on, and that of the year before until then',
      is('2026-10-02T00:00Z', '2026-10-01T04:00:00.000Z', true) &&
        is('2027-01-01T04:30Z', '2026-10-01T04:00:00.000Z', true) && // still New Year's Eve there
        is('2027-01-01T05:30Z', '2026-10-01T04:00:00.000Z', false) &&
        is('2027-08-01T00:00Z', '2026-10-01T04:00:00.000Z', false),
    );
    const day = s => Date.parse(s + 'T05:00Z'),
      row = (GO_Number, Offence_Category, date, more) => ({
        attributes: {
          GO_Number,
          Offence_Category,
          Offence_Summary: 'Crime Against Property',
          Reported_Date: day(date),
          Reported_Hour: 1500,
          Intersection: 'BANK ST, GLADSTONE AVE',
        },
        geometry: { x: -75.69312, y: 45.40912 },
        ...more,
      }),
      answers = (...rows) => [['CrimeMap_YTD', { features: rows }]],
      read = async (older, now, ...rows) => {
        const real = globalThis.fetch;
        globalThis.fetch = async () => new Response(JSON.stringify(answers(...rows)[0][1]));
        try {
          return await yearRows('ottawa', older, at(now));
        } finally {
          globalThis.fetch = real;
        }
      },
      short = l => l.map(x => [x.case, x.what, new Date(x.when).toISOString().slice(0, 16)].join(' ')),
      autumn = await read(
        [],
        '2026-12-20T12:00Z',
        row('20261', 'Mischief', '2026-12-18'),
        row('20261', 'Arson', '2026-12-18'),
        row('20262', 'Robbery', '2026-09-30'),
        row('20263', 'Robbery', '2026-12-18', { geometry: undefined }),
        row('20264', 'Mental health crisis', '2026-12-18'),
      );
    same('the last quarter: what is older, has no place or may not be shown is not kept', short(autumn), [
      '20261 Mischief 2026-12-18T20:00',
      '20261 Arson 2026-12-18T20:00',
    ]);
    const file = packed(autumn, quarter(tz, at('2026-12-20T12:00Z')).from);
    same(
      'the last quarter: the small file gives back what went in',
      short(unpacked(JSON.parse(JSON.stringify(file)))),
      short(autumn),
    );
    check(
      'the last quarter: with the place, in words and as a point',
      unpacked(file)[0].where === 'BANK ST / GLADSTONE AVE' && unpacked(file)[0].lat === 45.4091,
      unpacked(file)[0],
    );
    const prev = { data: { ottawa: file } };
    same(
      'the last quarter: it stays when the publisher has emptied its list',
      short(
        await read(kept('ottawa', prev, at('2027-01-03T12:00Z')), '2027-01-03T12:00Z', row('20271', 'Mischief', '2027-01-02')),
      ),
      short(autumn),
    );
    check('the last quarter: a year later it starts anew', !kept('ottawa', prev, at('2027-10-03T12:00Z')).length);
    same(
      'the last quarter: as long as the year runs, what the publisher takes back is gone here as well',
      short(await read(unpacked(file), '2026-12-21T12:00Z', row('20261', 'Arson', '2026-12-18'))),
      ['20261 Arson 2026-12-18T20:00'],
    );
    const down = await run('lastyear', [], { prev: { updated: hoursAgo(12), data: prev.data } });
    check('the last quarter: a job without any answer fails, and the older file stays', !!down.error, down);
  }

  const airport = (type, name, la, lo) => `${type},"${name}",${la},${lo},yes,AAA,AAAA,US,Town\n`,
    air = await run('airports', [
      [
        'ourairports',
        'type,name,latitude_deg,longitude_deg,scheduled_service,iata_code,icao_code,iso_country,municipality\n' +
          airport('large_airport', 'Real', 1, 2) +
          airport('large_airport', 'North Pole Santa Airport', 90, 0) +
          airport('large_airport', '(Duplicate)YEG', 5, 5) +
          airport('large_airport', 'Blank', '', ''),
      ],
    ]);
  same(
    'airports: no jokes, doubles or blanks',
    air.data?.map(x => x[0]),
    ['Real'],
  );
}

/* jobs from several sources, and paging */
{
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'data-jobs-'));
  await fs.writeFile(path.join(tmp, 'countries.json'), JSON.stringify({ data: [{ a3: 'SGP', a2: 'SG' }] }));
  const port = i => ({
      attributes: {
        portname: 'P' + i,
        ISO3: i ? 'XXX' : 'SGP',
        lat: 1,
        lon: 2,
        vessel_count_total: i ? 5 : 3000,
        LOCODE: i ? 'NL RTM' : '',
      },
    }),
    ports = await run(
      'ports',
      [
        [
          'arcgis',
          u =>
            /resultOffset=0/.test(u)
              ? { exceededTransferLimit: true, features: Array.from({ length: 1000 }, (_, i) => port(i)) }
              : { features: [port(1000)] },
        ],
      ],
      { out: tmp },
    );
  check('ports: every page is read', ports.data?.length === 1001, ports.data?.length ?? ports);
  same(
    'ports: size and country',
    [ports.data?.[0].slice(3, 5), ports.data?.[1].slice(3, 7)],
    [
      [1, 'SG'],
      [4, 'NL', '', 'NLRTM'],
    ],
  );
  await fs.rm(tmp, { recursive: true });

  const nyc = { name: 'A St', isOnline: 'true', latitude: 40, longitude: -74, imageUrl: 'https://nyc.example/1' },
    prev = {
      updated: hoursAgo(24),
      data: {
        by: ['New York City DOT', 'Caltrans (California)', 'Transport for London'],
        rows: [
          ['Old London', 51, 0, 'https://l.example/1', 2],
          ['Old d4', 37, -122, 'https://cwwp2.dot.ca.gov/data/d4/cctv/x.jpg', 1],
          ['Old d7', 34, -118, 'https://cwwp2.dot.ca.gov/data/d7/cctv/x.jpg', 1],
        ],
      },
    },
    d7 = {
      data: [
        {
          cctv: {
            inService: 'true',
            location: { locationName: 'New d7', latitude: '34', longitude: '-118' },
            imageData: { static: { currentImageURL: 'https://cwwp2.dot.ca.gov/data/d7/cctv/new.jpg' } },
          },
        },
      ],
    },
    cams = await run(
      'cams',
      [
        ['nyctmc', [nyc]],
        ['cctvStatusD07', d7],
      ],
      { prev },
    );
  check(
    'cameras: a city that does not answer keeps its older cameras and is named',
    cams.data?.rows.some(x => x[0] === 'Old London') &&
      cams.data.rows.some(x => x[0] === 'Old d4') &&
      cams.extra.late.includes('Transport for London'),
    cams,
  );
  check(
    'cameras: a district that answered has only its new ones',
    cams.data?.rows.some(x => x[0] === 'New d7') && !cams.data.rows.some(x => x[0] === 'Old d7'),
    cams.data?.rows,
  );
}
{
  const { data } = await run('cams', [
    ['nyctmc', []],
    [
      'Traffic_Cameras_View',
      {
        features: [
          {
            attributes: {
              FID: 1,
              Desc_: 'I-80 East',
              ImageURL: 'https://ia.example/1.jpg',
              VideoURL: 'https://ia.example/1.m3u8',
              latitude: 41.5,
              longitude: -93.5,
            },
          },
          {
            attributes: {
              FID: 2,
              Desc_: 'Nothing to see',
              ImageURL: null,
              VideoURL: 'rtsp://ia.example/2',
              latitude: 41,
              longitude: -93,
            },
          },
        ],
      },
    ],
    [
      'getCameraMapDataJSON',
      {
        data: ['strmr1.sha.maryland.gov', 'elsewhere.example'].flatMap((cctvIp, i) => [
          { id: 'on' + i, name: 'US 50', lat: 39, lon: -76, opStatus: 'OK', commMode: 'ONLINE', cctvIp },
          { id: 'off' + i, name: 'US 51', lat: 39, lon: -76, opStatus: 'OK', commMode: 'OFFLINE', cctvIp },
        ]),
      },
    ],
    [
      'videocamera.json',
      {
        videoCameras: [
          {
            title: 'DE 1',
            lat: 39,
            lon: -75,
            enabled: true,
            status: 'Active',
            urls: { m3u8s: 'https://de.example:443/live/a.m3u8' },
          },
          {
            title: 'DE 2',
            lat: 39,
            lon: -75,
            enabled: false,
            status: 'Active',
            urls: { m3u8s: 'https://de.example:443/live/b.m3u8' },
          },
        ],
      },
    ],
    [
      'web.seattle.gov',
      {
        Features: [
          {
            PointCoordinate: [47.6, -122.3],
            Cameras: [
              { Type: 'sdot', ImageUrl: '1_Pike_EW.jpg', Description: '1st & Pike' },
              { Type: 'wsdot', ImageUrl: 'nw/005vc.jpg', Description: 'Of the state' },
            ],
          },
        ],
      },
    ],
    [
      'Traffic_Camera_Locations_En.xml',
      '<image-list><image><key>H1</key><description>Canal Road [H1]</description><latitude>22.28</latitude><longitude>114.18</longitude><url>https://hk.example/H1.JPG</url></image></image-list>',
    ],
    [
      'trafficnz.info',
      [false, true]
        .map(
          off =>
            `<camera><name>SH1 ${off}</name><offline>${off}</offline><underMaintenance>false</underMaintenance><latitude>-36.8</latitude><longitude>174.7</longitude><imageUrl>/camera/1.jpg</imageUrl><region><name>Auckland</name></region></camera>`,
        )
        .join(''),
    ],
  ]);
  const by = name => data?.rows.filter(x => data.by[x[4]] === name).map(x => [x[0], x[3], x[5]]);
  same('cameras: picture and live video are kept side by side, and one with neither is left out', by('Iowa DOT'), [
    ['I-80 East', 'https://ia.example/1.jpg', 'https://ia.example/1.m3u8'],
  ]);
  same('cameras: Maryland, only the ones that work and only from its own servers', by('Maryland CHART'), [
    ['US 50', '', 'https://strmr1.sha.maryland.gov/rtplive/on0/playlist.m3u8'],
  ]);
  same('cameras: Delaware, without the ones switched off', by('Delaware DOT'), [['DE 1', '', 'https://de.example/live/a.m3u8']]);
  same('cameras: Seattle, its own ones', by('Seattle DOT'), [
    [
      '1st & Pike',
      'https://www.seattle.gov/trafficcams/images/1_Pike_EW.jpg',
      'https://61e0c5d388c2e.streamlock.net/live/1_Pike_EW.stream/playlist.m3u8',
    ],
  ]);
  same(
    'cameras: Hong Kong and New Zealand are read from their lists',
    [by('Transport Department, Hong Kong'), by('NZ Transport Agency')],
    [[['Canal Road', 'https://hk.example/H1.JPG', null]], [['SH1 false', 'https://trafficnz.info/camera/1.jpg', null]]],
  );
}
{
  /* new states, and streams that are off */
  const wv = (id, on) =>
      `{"origin":"Camera-x","md5":"${id}","description":"<div id=\\"camDescription\\">[BER]I-81 @ ${id}</div> STREAMING:${on}","start_lat":"39.5","start_lng":"-77.8"}`,
    castle = {
      public: true,
      active: true,
      location: { latitude: 45, longitude: -93 },
    },
    see = (n, more) => ({
      type: 'WMP',
      name: n,
      url: `https://${n}.example/a.m3u8`,
      videoPreviewUrl: `https://${n}.example/a.jpg`,
      ...more,
    }),
    answers = [
      ['nyctmc', []],
      [
        'https://mntg.',
        [
          { ...castle, name: 'Two views', views: [see('north'), see('south', { imageTimestamp: Date.now() - 3 * 864e5 })] },
          {
            ...castle,
            name: 'Still',
            views: [{ type: 'STILL', url: 'https://still.example/b.jpg', imageTimestamp: Date.now() }],
          },
          { ...castle, name: 'Long gone', views: [{ type: 'STILL', url: 'https://still.example/c.jpg', imageTimestamp: 1 }] },
          { ...castle, name: 'Slipped', location: { latitude: 45, longitude: 93 }, views: [see('slip')] },
          { ...castle, name: 'Hidden', public: false, views: [see('hidden')] },
        ],
      ],
      ['buildCamerasJSONjs', `var x = [${wv('CAM1', 1)},${wv('CAM2', 1)},${wv('CAM3', 0)}]`],
      [
        'StreamingCams2',
        ['on', 'off'].map(n => ({ location: `Main_St_${n}`, x: -90, y: 38, html: `https://mo-${n}.example/a.m3u8` })),
      ],
      [
        'v4/Cameras',
        [
          {
            accessLevel: 'Public',
            location: {
              displayRouteDesignator: 'I-10',
              displayCrossStreet: 'Unknown',
              city: 'Mobile',
              latitude: 30.5,
              longitude: -88.2,
            },
            snapshotImageUrl: 'https://al.example/1.jpg',
          },
        ],
      ],
      ['camera-info-table', [{ name: 'Vilnius', x: 582700, y: 6061500, image: 'https://lt.example/1' }]],
      [
        'f1728008895657.csv',
        '\uFEFFSurveillanceDescription,PositionLat,PositionLon,VideoStreamURL\r\nHarbour,25.13,121.74,https://cctv.klcg.gov.tw:443/aaa\r\nGone,25.13,121.75,https://cctv.klcg.gov.tw/bbb',
      ],
      ['klcg.gov.tw/aaa', 'picture'],
      // which streams are on: both of Minnesota, one of West Virginia, one of Missouri
      ['north.example', '#EXTM3U'],
      ['south.example', '#EXTM3U'],
      ['CAM1/playlist', '#EXTM3U'],
      ['mo-on.example', '#EXTM3U'],
    ],
    { data } = await run('cams', answers),
    by = name => data?.rows.filter(x => data.by[x[4]] === name).map(x => [x[0], x[3], x[5], x[6]]);
  same('cameras: each view with video is a camera, old pictures and wrong places are left out', by('Minnesota DOT'), [
    ['north', 'https://north.example/a.jpg', 'https://north.example/a.m3u8', null],
    ['south', '', 'https://south.example/a.m3u8', null],
    ['Still', 'https://still.example/b.jpg', null, null],
  ]);
  same(
    'cameras: a stream that is off and sends no picture is left out',
    [by('West Virginia DOT').map(x => x[0]), by('Missouri DOT').map(x => x[0])],
    [['I-81 @ CAM1'], ['Main St on']],
  );
  same(
    'cameras: names without the words that say nothing',
    by('Alabama DOT').map(x => x[0]),
    ['I-10, Mobile'],
  );
  same('cameras: an old kind of stream is asked whether it is on, too', by('Keelung City Government (Taiwan)'), [
    ['Harbour', '', 'https://cctv.klcg.gov.tw/aaa', null],
  ]);
  check(
    'cameras: Lithuanian metres become degrees',
    data.rows.some(x => x[0] === 'Vilnius' && Math.abs(x[1] - 54.687) < 0.02 && Math.abs(x[2] - 25.28) < 0.02),
    data.rows.filter(x => x[0] === 'Vilnius'),
  );
  check(
    'cameras: every owner has an area, and every area a group',
    [data?.in, data?.land].every(l => l?.length === data.by.length && l.every(Boolean)),
    [data?.in, data?.land],
  );
}
{
  /* pictures that show nothing, names that are codes, and the lists of Canada */
  const png = n => {
      // as many bytes as a real picture of this size has: 20 by 15 points. Much fewer would be a drawn sign
      const b = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n\0\0\0\rIHDR', 'latin1'), Buffer.alloc(300 + n, n)]);
      b.writeUInt32BE(20, 16);
      b.writeUInt32BE(15, 20);
      return b;
    },
    ia = (n, more) => ({
      attributes: {
        FID: n,
        Desc_: 'Road ' + n,
        latitude: 41 + n / 10,
        longitude: -93,
        ImageURL: `https://ia.example/${n}.jpg`,
        ...more,
      },
    }),
    { data } = await run('cams', [
      ['nyctmc', []],
      [
        'Traffic_Cameras_View',
        {
          features: [
            ia(1),
            ia(2, { VideoURL: 'https://ia.example/2.m3u8' }),
            ia(3, { VideoURL: 'https://ia.example/3.m3u8' }),
            ia(4),
          ],
        },
      ],
      ['ia.example/1.jpg', png(1)],
      ['ia.example/2.m3u8', '#EXTM3U'],
      [
        'getCameraMapDataJSON',
        {
          data: [
            ['713023', 'I-70 E at EX 87 US 29'],
            ['US 50 at Main St', 'Something else'],
            ['C008', ''],
          ].map(([name, description], i) => ({
            ...{ id: 'x' + i, name, description, lat: 39 + i, lon: -76, opStatus: 'OK', commMode: 'ONLINE' },
            cctvIp: 'strmr1.sha.maryland.gov',
          })),
        },
      ],
      ['strmr1.sha.maryland.gov', '#EXTM3U'],
      [
        'TravelInfoCamerasWeather',
        {
          features: [
            'https://images.wsdot.wa.gov/a.jpg',
            'https://tripcheck.com/RoadCams/cams/b.jpg',
            'https://www.seattle.gov/trafficcams/images/c.jpg',
          ].map((ImageURL, i) => ({
            attributes: { CameraTitle: 'I-5 ' + i, ImageURL },
            geometry: { x: -122.6, y: 45.6 },
          })),
        },
      ],
      [
        'cctvinventory.js',
        `var cameras = ${JSON.stringify({
          features: [
            ['I-5 at CA Border (Siskiyou)', 42.00549, 'border.JPG'],
            ['I-5 California at Yreka', 41.73194, 'yreka.jpg'],
            ['US199 at South of Oregon State Line', 41.99402, 'line.JPG'],
            ['I-5  Washington - Vancouver  at Main Street', 45.65962, 'main.jpg'],
            ['Portland - 82nd Ave at Washington St', 45.51839, 'wash.JPG'],
          ].map(([title, latitude, filename]) => ({ attributes: { title, latitude, longitude: -122.6, filename } })),
        })};`,
      ],
      [
        'webcams.csv',
        '\uFEFFid,camName,links_imageURL,caption,credit,latitude,longitude\n' +
          '1,Pass,https://www.drivebc.ca/images/1.jpg,"Highway 1, looking east.",,50,-120\n' +
          '2,Other,https://www.drivebc.ca/images/2.jpg,Highway 2.,Image courtesy of Somebody,50,-121',
      ],
      [
        'web-cam-url-links',
        [{ name: 'Cambie and 12th', url: 'http://trafficcams.vancouver.ca/c12.htm', geo_point_2d: { lat: 49.26, lon: -123.11 } }],
      ],
      [
        'trafficcams.vancouver.ca/c12.htm',
        // the words for the blind in the second picture are those of the first, as at Main St and Terminal Av
        [
          ['North', 'c12north'],
          ['East', 'c12east'],
          ['West Exit', 'c12WestExit'],
          ['', 'c12south'],
        ]
          .map(
            ([over, file]) =>
              `${over && `<p><strong>${over}</strong></p>`}<img src="cameraimages/${file}.jpg" alt="Cambie and 12th - North" />`,
          )
          .join('\n<br>'),
      ],
    ]),
    by = name => data?.rows.filter(x => data.by[x[4]] === name).map(x => [x[0], x[3], x[5]]);
  same('cameras: one whose picture is missing stays only if its video plays', by('Iowa DOT'), [
    ['Road 1', 'https://ia.example/1.jpg', null],
    ['Road 2', '', 'https://ia.example/2.m3u8'],
  ]);
  same(
    'cameras: Maryland, the place instead of a number',
    by('Maryland CHART').map(x => x[0]),
    ['I-70 E at EX 87 US 29', 'US 50 at Main St', 'C008'],
  );
  same(
    'cameras: those of Oregon and Seattle are not listed once more under Washington',
    by('Washington State DOT').map(x => x[0]),
    ['I-5 0'],
  );
  same(
    'cameras: those of California and Washington are not listed once more under Oregon, whose copies may be old',
    by('Oregon DOT').map(x => x[0]),
    ['I-5 at CA Border (Siskiyou)', 'Portland - 82nd Ave at Washington St'],
  );
  same('cameras: British Columbia, only its own ones', by('DriveBC (British Columbia)'), [
    ['Highway 1, looking east', 'https://www.drivebc.ca/images/1.jpg', null],
  ]);
  same('cameras: Vancouver, one for each direction', by('City of Vancouver'), [
    ['Cambie and 12th, looking north', 'https://trafficcams.vancouver.ca/cameraimages/c12north.jpg', null],
    ['Cambie and 12th, looking east', 'https://trafficcams.vancouver.ca/cameraimages/c12east.jpg', null],
    ['Cambie and 12th, west exit', 'https://trafficcams.vancouver.ca/cameraimages/c12WestExit.jpg', null],
    ['Cambie and 12th, looking south', 'https://trafficcams.vancouver.ca/cameraimages/c12south.jpg', null],
  ]);
}
{
  /* one name, spelt in two ways by its owner: what the owner says about each, or where it stands, tells them apart */
  const mi = (road, at, county, la, lo, pic, direction = '') => ({
      route: road,
      location: ` @ ${at}`,
      county: `${county} County <a href="/MiDrive/map?cameras=true&lat=${la}&lon=${lo}&zoom=15">Go to</a>`,
      direction,
      image: `<img src="https://mi.example/thumbs/${pic}.flv.jpg?item=1">`,
    }),
    ca = (locationName, county, nearbyPlace, latitude, longitude, n) => ({
      cctv: {
        inService: 'true',
        location: { locationName, county, nearbyPlace, latitude, longitude, direction: 'South' },
        imageData: { static: { currentImageURL: `https://ca.example/${n}.jpg` } },
      },
    }),
    th = (title, latitude, stream) => ({
      title,
      latitude,
      longitude: 100,
      organization: 'กรมทางหลวง',
      hls_url: `https://th.example/${stream}.stream/playlist.m3u8`,
    }),
    { data } = await run('cams', [
      ['nyctmc', []],
      [
        'MiDrive/camera/list',
        [
          mi('US-131', 'I196', 'Kent', 42.9721, -85.6779, 'grand_052', 'View from median camera.'),
          mi('US-131', 'I-196', 'Kent', 42.97363, -85.67766, 'grand_101'),
          mi('I-94', 'US12', 'Berrien', 41.7994, -86.7083, 'internet_094', 'Traffic closest to camera is traveling west.'),
          mi('I-94', 'US 12', 'Washtenaw', 42.2319, -83.5789, 'internet_126', 'Traffic closest to camera is traveling west.'),
        ],
      ],
      [
        'cctvStatusD04',
        {
          data: [
            ca('TVE90 -- US-101 : AT SR-116', 'Sonoma', 'Petaluma', 38.2354, -122.6193, 1),
            ca('TV171 -- US-101 : SR-116', 'Sonoma', 'COTATI', 38.3316, -122.713, 2),
          ],
        },
      ],
      [
        'StreamingCams2',
        [
          {
            location: '141 AT I-44 EB RAMPS',
            x: -90.496,
            y: 38.5386,
            html: 'https://mo.example/Campbell_and_Primrose.stream/a.m3u8',
          },
          {
            location: '141 @ I-44 EB Ramps',
            x: -90.496,
            y: 38.5386,
            html: 'https://mo.example/141_@_I-44_EB_Ramps.stream/a.m3u8',
          },
          { location: 'Another', x: -90.4, y: 38.5, html: 'https://mo.example/x.stream/a.m3u8' },
        ],
      ],
      ['mo.example', '#EXTM3U'],
      [
        'camera.longdo.com/feed',
        [
          th('PER-11-010 ทิศทางมุ่งหน้ากรุงเทพ', 14, 'PER_11_010'),
          // the camera of this stream is not in the list today
          th('PER-11-016 ทิศทางมุ่งหน้ากรุงเทพ', 15, 'PER_11_008'),
        ],
      ],
      ['th.example', '#EXTM3U'],
      [
        'web-cam-url-links',
        [{ name: 'Arbutus and Lahb', url: 'http://v.example/al.htm', geo_point_2d: { lat: 49.25, lon: -123.15 } }],
      ],
      [
        'v.example/al.htm',
        [
          ['North', 'North'],
          ['East', 'South'],
          ['South', 'West'],
        ]
          .map(
            ([over, is]) =>
              `<p><strong>${over}</strong></p><img src="cameraimages/al${is}.jpg" alt="Arbutus and Lahb - ${is}" />`,
          )
          .join('\n'),
      ],
    ]),
    names = by => data?.rows.filter(x => data.by[x[4]].startsWith(by)).map(x => x[0]);
  same('cameras: Michigan, one crossing spelt in two ways, and one name in two counties', names('Michigan'), [
    'US-131 @ I196, middle of the road, the southern one',
    'US-131 @ I-196, the northern one',
    'I-94 @ US12, Berrien County',
    'I-94 @ US 12, Washtenaw County',
  ]);
  same('cameras: California, two places where the same roads meet', names('Caltrans'), [
    'US-101: at SR-116, near Petaluma',
    'US-101: SR-116, near Cotati',
  ]);
  same('cameras: Missouri, a camera that is entered twice is there once, with its own address', names('Missouri'), [
    '141 @ I-44 EB Ramps',
    'Another',
  ]);
  same('cameras: Thailand, a stream is never shown as that of another camera', names('Department of Highways, Thailand'), [
    'Camera PER-11-010, towards Bangkok',
  ]);
  same('cameras: Vancouver, where the words stand over the wrong pictures', names('City of Vancouver'), [
    'Arbutus and Lahb, looking north',
    'Arbutus and Lahb, looking south',
    'Arbutus and Lahb, looking west',
  ]);
}
{
  let n = 50; // each stands at a spot of its own
  const page = 'https://www.nps.gov/media/webcam/view.htm?id=',
    cam = (id, more) => ({
      title: 'Cam ' + id,
      url: page + id,
      status: 'Active',
      latitude: '44.' + n++,
      longitude: '-110.8',
      relatedParks: [{ parkCode: 'yell', fullName: 'Yellowstone National Park', states: 'WY,MT,ID' }],
      ...more,
    });
  const now = Date.now() / 1000;
  const { data } = await run('views', [
    [
      'v1/webcams',
      {
        data: [
          cam('still'),
          cam('live', { latitude: '', longitude: '' }),
          cam('closed'),
          cam('gone'),
          cam('film'),
          cam('test', { title: 'Test' }),
          cam('off', { status: 'Inactive' }),
          cam('quiz', { title: 'Question 3' }),
          cam('empty'),
          cam('over'),
          cam('player'),
          // the same one again, without its place
          cam('player2', { title: 'Cam player', latitude: '', longitude: '' }),
          cam('asks'),
          // their pages are empty, but the cameras are shown on another one, which for the first of them is gone by now
          cam('3E1AF082-BA97-587E-D15A79CF33A7F938', { title: 'Turntable' }),
          cam('4B50339E-FB5C-4549-8130-94C84466395A', { title: '24/7 Live Stream of the U.S.S. Arizona Memorial' }),
          // three of different names at one spot
          ...['Lake', 'Peak', 'Gate'].map(n => cam('spot' + n, { title: n, latitude: '44.1', longitude: '-110.1' })),
        ],
      },
    ],
    ['v1/parks', { data: [{ parkCode: 'yell', latitude: '44.6', longitude: '-110.5' }] }],
    ['id=still', '<img alt="" id="webcamRefreshImage" src="https&#x3a;&#x2f;&#x2f;www.nps.gov&#x2f;webcams-yell&#x2f;a.jpg" />'],
    ['id=live', '<iframe src="https://www.youtube.com/embed/abcdefghijk?rel=0"></iframe>'],
    ['id=closed', '<iframe src="https://www.youtube.com/embed/notallowed1"></iframe>'],
    ['watch?v=notallowed1', new Response('', { status: 401 })],
    ['id=over', '<iframe src="https://www.youtube.com/embed/nolonger901"></iframe>'],
    ...['empty', '3E1AF082', '4B50339E'].map(id => [
      'id=' + id,
      '<title>Webcam (U.S. National Park Service)</title><div class="Multimedia__Webcam"></div>',
    ]),
    ['nps.gov/stea/', new Response('', { status: 404 })],
    ['earthcam.com/usa/hawaii', '<title>Pearl Harbor Cam</title>'],
    [
      'id=player',
      '<div class="Multimedia__WebcamContainer"><script src=\'https://share.earthcam.net/embed/Yell/\'></script></div><div class="Multimedia__Content">',
    ],
    ['id=asks', '<img id="webcamRefreshImage" src="https://pixelcaster.com/yosemite/webcams/ahwahnee2.jpg" />'],
    ...['Lake', 'Peak', 'Gate'].map(n => ['id=spot' + n, `<img id="webcamRefreshImage" src="/webcams-yell/${n}.jpg" />`]),
    ['id=gone', '<iframe src="https://www.youtube.com/embed/ended567890"></iframe> Thanks to Explore.org'],
    ['id=film', '<iframe src="https://www.youtube.com/embed/bestof67890"></iframe>'],
    ['watch?v=abcdefghijk', { title: 'x' }],
    // of a video that has ended YouTube still says that all is well, only without its title
    ['watch?v=ended567890', { author_name: 'x' }],
    ['watch?v=bestof67890', { title: 'Highlights of the year' }],
    ['geonet.org.nz/volcano/cameras', '<a href="/volcano/cameras/raoulisland">Raoul Island</a>'],
    [
      'ashcam-api',
      {
        webcams: [
          ['Fresh', 'N', now - 600],
          ['Stale', 'N', now - 9 * 86400],
          ['Of the FAA', 'Y', now],
        ].map(([webcamName, faaInd, lastImageTimestamp]) => ({
          webcamName,
          faaInd,
          lastImageTimestamp,
          latitude: 19.4,
          longitude: -155.3,
          vName: 'Kilauea',
          currentImageUrl: 'https://v.example/a.jpg',
          externalUrl: 'https://v.example/',
        })),
      },
    ],
    [
      'buoycams.php',
      [
        { id: '41041', name: 'North', lat: 14.3, lng: -46, img: 'a.jpg' },
        { id: '1', name: 'Dark', lat: 14, lng: -46, img: null },
      ],
    ],
  ]);
  const yell = 'Yellowstone National Park';
  const rows = data?.rows.filter(x => !/^UC/.test(x[5])),
    channels = data?.rows.filter(x => /^UC/.test(x[5]));
  check(
    'live channels of public bodies follow, each with its own owner and page',
    channels?.length > 9 &&
      channels.every(
        x =>
          data.by[x[4]] &&
          x[4] > 3 &&
          data.in[x[8]] &&
          data.land[x[8]] &&
          x[5].length === 24 &&
          x[6] === 'https://www.youtube.com/channel/' + x[5],
      ),
    channels,
  );
  same('parks: the picture or the video of each camera is found on its page, and its place in the list of parks', rows, [
    ['Cam still', 44.5, -110.8, 'https://www.nps.gov/webcams-yell/a.jpg', 0, '', page + 'still', yell, 0],
    ['Cam closed', 44.52, -110.8, '', 0, '', page + 'closed', yell, 0],
    ['Cam gone', 44.53, -110.8, '', 0, '', 'https://explore.org/livecams', yell, 0],
    // one that can only be watched on its page, once, and one whose owner wants to be asked first
    ['Cam player', 44.6, -110.8, '', 0, '', page + 'player', yell, 0],
    ['Cam asks', 44.62, -110.8, '', 0, '', page + 'asks', yell, 0],
    ['USS Arizona Memorial', 44.64, -110.8, '', 0, '', 'https://www.earthcam.com/usa/hawaii/oahu/pearlharbor/', yell, 0],
    // without a place of its own: somewhere in this park
    ['Cam live', 44.6, -110.5, '', 0, 'abcdefghijk', page + 'live', yell, 0, '', 1],
    // the park gives one spot to cameras that stand apart
    ...['Lake', 'Peak', 'Gate'].map(n => [
      n,
      44.1,
      -110.1,
      `https://www.nps.gov/webcams-yell/${n}.jpg`,
      0,
      '',
      page + 'spot' + n,
      yell,
      0,
      '',
      1,
    ]),
    ['Fresh', 19.4, -155.3, 'https://v.example/a.jpg', 1, '', 'https://v.example/', 'Kilauea', 1],
    [
      'North',
      14.3,
      -46,
      'https://www.ndbc.noaa.gov/buoycam.php?station=41041',
      2,
      '',
      'https://www.ndbc.noaa.gov/station_page.php?station=41041',
      'Buoy 41041',
      2,
    ],
    [
      'Raoul Island',
      -29.2673,
      -177.9072,
      'https://images.geonet.org.nz/volcano/cameras/latest/raoulisland.jpg',
      3,
      '',
      'https://www.geonet.org.nz/volcano/cameras/raoulisland',
      'Raoul Island',
      3,
    ],
  ]);
  check(
    'parks: pages that show nothing are left out, and a pace is there for every owner of pictures',
    !rows.some(x => /empty|over/.test(x[6]) || x[0] === 'Turntable') &&
      data.pace.length === data.by.length &&
      data.pace.slice(0, 4).every(n => n >= 60),
    data.pace,
  );
  same(
    'parks: every camera belongs to a state, a country or the sea, and each of these to a group',
    [data.in.slice(0, 4), data.land.slice(0, 4)],
    [
      ['Wyoming', 'Hawaii', 'The open sea', 'New Zealand'],
      ['United States', 'United States', 'The open sea', 'Australia and New Zealand'],
    ],
  );
}

/* no-fly zones and airport delays */
{
  const point = (la, lo) => `<Avx><geoLat>${la}</geoLat><geoLong>${lo}</geoLong></Avx>`,
    zone = (name, points, times = '') =>
      `<TFRAreaGroup><aseTFRArea><txtName>${name}</txtName><codeDistVerUpper>ALT</codeDistVerUpper><valDistVerUpper>180</valDistVerUpper><uomDistVerUpper>FL</uomDistVerUpper><codeDistVerLower>HEI</codeDistVerLower><valDistVerLower>0</valDistVerLower><uomDistVerLower>FT</uomDistVerLower>${times}</aseTFRArea><abdMergedArea>${points}</abdMergedArea></TFRAreaGroup>`,
    notice = zones =>
      `<Not><dateEffective>2026-12-31T01:30:00</dateEffective><dateExpire>2027-01-02T22:00:00</dateExpire><TfrNot>${zones}</TfrNot></Not>`,
    square = point('39.10N', '084.70W') + point('39.20N', '084.70W') + point('39.20N', '084.60W') + point('39.20N', '084.60W'),
    list = [
      {
        notam_id: '6/5448',
        type: 'VIP',
        description: 'CINCINNATI, OH, Thursday, December 31, 2026 through Friday, January 1, 2027 UTC',
        mod_abs_time: '1',
      },
      { notam_id: '6/0001', type: 'SECURITY', description: 'Everywhere', mod_abs_time: '1' },
      { notam_id: '6/0002', type: 'HAZARDS', description: 'Beale AFB, CA', mod_abs_time: '1' },
      { notam_id: '6/0003', type: 'HAZARDS', description: 'Reno, NV', mod_abs_time: '1' },
    ],
    times =
      '<ScheduleGroup><dateEffective>2026-12-31T01:30:00</dateEffective><dateExpire>2026-12-31T02:45:00</dateExpire></ScheduleGroup>',
    answers = [
      ['getTfrList', () => list],
      ['detail_6_5448', notice(zone('Area A', square, times) + zone('Area B', square))],
      ['detail_6_0001', notice(zone('', ''))],
      ['detail_6_0002', notice(zone('Area A', square))],
    ],
    a = await run('nofly', answers),
    row = a.data?.rows.find(r => r[0] === '6/5448');
  same('a no-fly zone keeps its place without the days written behind it', row?.slice(1, 5), [
    'VIP',
    'Cincinnati, OH',
    '2026-12-31T01:30Z',
    '2027-01-02T22:00Z',
  ]);
  same('its outline is closed, west is negative, and no corner comes twice', row?.[5][0], {
    name: 'Area A',
    low: [0, 'FT', 'HEI'],
    high: [180, 'FL', 'ALT'],
    times: [['2026-12-31T01:30Z', '2026-12-31T02:45Z']],
    ring: [
      [-84.7, 39.1],
      [-84.7, 39.2],
      [-84.6, 39.2],
      [-84.7, 39.1],
    ],
  });
  check(
    'notices without an outline and those that did not come are both counted',
    a.data.bare.join() === '6/0001' && a.data.lost === 1 && a.data.rows.length === 2,
    a.data,
  );
  list[2].mod_abs_time = '2';
  const b = await run('nofly', answers, { prev: { data: a.data } });
  check(
    'only notices that are new or changed are asked for again',
    b.asked.filter(u => /detail_/.test(u)).length === 2 && b.data.rows.length === 2 && b.data.bare.length === 1,
    b.asked,
  );
  const c = await run('nofly', answers.slice(0, 2));
  check('when most notices stay away, the copy before is kept', /did not send 3 of 4/.test(c.error), c);

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hb-faa-'));
  await fs.writeFile(
    path.join(dir, 'airports.json'),
    JSON.stringify({ data: [['Newark Airport', 40.69, -74.17, 'EWR', 'KEWR', 'US']] }),
  );
  const group = (name, x) => `<Delay_type><Name>${name}</Name>${x}</Delay_type>`,
    status = more =>
      `<AIRPORT_STATUS_INFORMATION>${group('Ground Delay Programs', '<Ground_Delay_List><Ground_Delay><ARPT>EWR</ARPT><Reason>wind</Reason><Avg>1 hour</Avg><Max>2 hours</Max></Ground_Delay></Ground_Delay_List>')}${group('Airport Closures', '<Airport_Closure_List><Airport><ARPT>EWR</ARPT><Reason>!EWR 12/001 EWR AD AP CLSD TO NON SKED GA ACFT 2612301000-2701112200</Reason></Airport><Airport><ARPT>XQZ</ARPT><Reason>!XQZ 12/001 XQZ AD AP CLSD 2612301000-2701112200EST</Reason></Airport></Airport_Closure_List>')}${more}</AIRPORT_STATUS_INFORMATION>`,
    csv = 'name,latitude_deg,longitude_deg,iso_country,iata_code,local_code\nSmall Field,41,-75,US,,XQZ\nFar Field,1,1,FR,XQZ,\n',
    d = await run(
      'delays',
      [
        ['nasstatus', status('')],
        ['airports.csv', csv],
      ],
      { out: dir },
    );
  same('an airport can have several kinds of delay, and being closed to some aircraft is one of its own', d.data?.rows[0], [
    'EWR',
    'Newark Airport',
    40.69,
    -74.17,
    [
      { k: 'held', why: 'wind', time: '1 hour', most: '2 hours' },
      { k: 'part', why: 'AD AP CLSD TO NON SKED GA ACFT', from: '2026-12-30T10:00Z', to: '2027-01-11T22:00Z' },
    ],
  ]);
  check(
    'a small airport is looked up in the full list, in the right country',
    d.data?.rows[1]?.[1] === 'Small Field' && d.data.rows[1][4][0].k === 'closed',
    d.data?.rows[1],
  );
  const e = await run('delays', [['nasstatus', status('')]], { out: dir, prev: { data: d.data } });
  check('and remembered, so the large list is read once', e.data.rows.length === 2 && e.asked.length === 1, e.asked);
  const f = await run('delays', [['nasstatus', status('')]], { out: dir });
  check('an airport that nobody can place is named', f.data.unplaced.join() === 'XQZ', f.data);
  const g = await run('delays', [['nasstatus', '<html>Sorry</html>']], { out: dir });
  check('a page of another kind is not a day without delays', /something other/.test(g.error), g);
  await fs.rm(dir, { recursive: true });
}

/* radio stations */
{
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hb-radio-'));
  await fs.writeFile(path.join(dir, 'cities.json'), JSON.stringify({ data: [['Paris', 'FR', '', 48.857, 2.352, 2e6]] }));
  const st = (geo_lat, geo_long, more = {}) => ({
      url_resolved: 'https://x.test/a.mp3',
      geo_lat,
      geo_long,
      codec: 'MP3',
      ...more,
    }),
    many = (n, ...a) => Array.from({ length: n }, () => st(...a)),
    l = [
      ...many(12, 48.8566, 2.3522), // a town: this many can be in one
      ...many(12, 46.6034, 1.8883), // the middle of France
      ...many(3, 44.1, 5.2),
      st(44.1, 5.2, { url_resolved: 'http://x.test/a.mp3' }),
      st(44.1, 5.2, { ssl_error: 1 }),
      st(44.1, 5.2, { codec: 'AAC,H.264' }),
      st(null, null),
    ],
    one = [['json/servers', [{ name: 'de1.api.radio-browser.info' }, { name: 'evil.test' }]]],
    a = await run('radio', [...one, ['//fi1.api.radio-browser.info/json/stations', l]], { out: dir });
  check('when one server is silent the next one is asked', a.data?.total === 27, a);
  check('only servers of the Radio Browser are asked', !a.asked.some(u => /evil/.test(u)), a.asked);
  same('stations a page cannot play are not counted', a.data?.rows.find(r => r[0] === 44.25)?.[2], 3);
  same('the middle of a country is told from a town with many stations', a.data?.rough, [[46.603, 1.888, 12]]);
  check(
    'and the copy says how many stand there',
    /^Of 12 only the state or the country is known/.test(a.extra.note),
    a.extra.note,
  );
  await fs.rm(dir, { recursive: true });
}

/* ---- undersea cables, each with its own page ---- */
{
  const line = (id, x) => ({ properties: { id, name: id.toUpperCase(), color: '#123456' }, geometry: { coordinates: [[[x, 1], [x + 1, 2]]] } }), // prettier-ignore
    spot = id => ({ properties: { id, name: id + ', Land' }, geometry: { coordinates: [5, 6] } }),
    page = (id, at) => ({ id, length: '6,605 km', rfs_year: 2018, is_planned: id === 'c', owners: 'One, Two', suppliers: 'Maker', landing_points: at.map(id => ({ id })) }), // prettier-ignore
    world = (spots, down) => [
      ['cable-geo.json', { features: ['a', 'b', 'c', 'd'].map(line) }],
      ['landing-point-geo.json', { features: spots.map(spot) }],
      ['cable/', u => (down ? new Response('', { status: 404 }) : page(/cable\/(\w)/.exec(u)[1], ['east', 'west', 'nowhere']))],
    ],
    first = await run('cables', world(['west', 'mid', 'east']));
  same('cables: length, year, owners and the places where it comes ashore', first.data.cables[0], {
    id: 'a',
    n: 'A',
    c: '#123456',
    g: [[[0, 1], [1, 2]]], // prettier-ignore
    km: 6605,
    y: 2018,
    o: 'One, Two',
    m: 'Maker',
    at: [2, 0],
    t: Math.floor(Date.now() / 864e5),
  });
  check('cables: one that is only planned says so', first.data.cables[2].p === 1 && !('p' in first.data.cables[0]));
  check(
    'cables: a landing point keeps its address',
    first.data.landings[1].join() === 'mid, Land,6,5,mid',
    first.data.landings[1],
  );
  const again = await run('cables', world(['new', 'east', 'west']), { prev: { data: first.data } });
  check('cables: the next time only a quarter of them is read again', again.asked.length === 3, again.asked);
  check('cables: what was read before still points at the right places', again.data.cables[3].at.join() === '1,2', again.data.cables[3]); // prettier-ignore
  const dark = await run('cables', world(['west', 'east'], true));
  check('cables: without those pages the lines are still there', dark.data.cables.length === 4 && !dark.data.cables[0].at, dark);
}

/* ---- rocket launches for the calendar ---- */
{
  const l = (name, net, id, place) => ({
    name,
    net,
    net_precision: id == null ? null : { id },
    pad: place && { location: { name: place } },
  });
  const { data, asked } = await run('launches', [
    [
      'll.thespacedevs.com',
      {
        results: [
          l('Falcon 9 | Cargo', '2027-01-07T23:59:00Z', 1, 'Cape Canaveral'),
          l('Long March | Moon', '2027-01-16T14:00:00Z', 2, 'Wenchang'),
          l('Electron | Aspera', '2027-01-29T00:00:00Z', 5, null),
          l('Ariane | Some month', '2027-02-28T00:00:00Z', 7, 'Kourou'),
          l('Nobody knows when', '2027-02-28T00:00:00Z', null, 'Kourou'),
          l('Broken', 'soon', 1, 'Kourou'),
        ],
      },
    ],
  ]);
  same('launches: those with a known day, and how sure the time is', data, [
    ['Falcon 9: Cargo', '2027-01-07T23:59Z', 'minute', 'Cape Canaveral'],
    ['Long March: Moon', '2027-01-16T14:00Z', 'hour', 'Wenchang'],
    ['Electron: Aspera', '2027-01-29T00:00Z', 'day', ''],
  ]);
  check('launches: one question is enough', asked.length === 1, asked);
}

/* the copies in the repository */
{
  const read = async f => JSON.parse(await fs.readFile(new URL('../data/' + f, import.meta.url), 'utf8')),
    manifest = await read('manifest.json');
  for (const [id, j] of Object.entries(jobs)) {
    const f = await read(id + '.json').catch(() => null);
    check(
      `${id}: the repository holds a copy in the shape this code expects`,
      f && (f.v || manifest[id]?.v || 1) === (j.v || 1) && manifest[id]?.updated === f.updated,
      [f?.updated, manifest[id]?.updated, manifest[id]?.v],
    );
    check(`${id}: the list of sources has a plain name for it (NAMES in js/fusion/copies.js)`, !!NAMES[id]);
  }
  const bad = [],
    last = (await read('lastyear.json')).data;
  for (const [id, i, rows] of [
    ['fires', 0],
    ['cityair', 2, 'rows'],
    ['airports', 1],
    ['ports', 1],
    ['cities', 3],
    ['radiation', 2],
    ['milair', 4],
    ['alpr', 0, 'rows'],
    ['plants', 1, 'rows'],
    ['cams', 1, 'rows'],
    ['views', 1, 'rows'],
    ['gdelt', 2, 'rows'],
    ['calls', 4],
    ['reports', 4],
    ['surv', 0, 'rows'],
    ['delays', 2, 'rows'],
    ['radio', 0, 'rows'],
    ['radio', 0, 'rough'],
  ]) {
    const d = (await read(id + '.json')).data;
    for (const x of rows ? d[rows] : d)
      if (!(Math.abs(x[i]) <= 90 && Math.abs(x[i + 1]) <= 180) || (!x[i] && !x[i + 1])) bad.push([id, x]);
  }
  for (const x of ['toronto', 'ottawa'].flatMap(k => unpacked(last[k])))
    if (!(Math.abs(x.lat - 44.5) < 2 && Math.abs(x.lon + 77.5) < 3 && x.what && x.when > 0)) bad.push(['lastyear', x]);
  const sky = (await read('orbiting.json')).data.rows,
    silent = sky.filter(q => !q[11] && !/DEB|R\/B/.test(q[1])),
    missing =
      'VANGUARD 1,VANGUARD 2,VANGUARD 3,ENVISAT,LANDSAT 1,COBE,SYNCOM 3,TOPEX/POSEIDON,TERRA,ALOUETTE 1,DFH 1,PROSPERO,SPOT 1,SPOT 2,HIMAWARI-1,TELSTAR 1,HIPPARCOS'
        .split(',')
        .filter(n => !sky.some(q => q[1].startsWith(n)));
  check('the copy of what circles the Earth has the famous silent satellites', !missing.length, missing);
  check(
    'and most kinds of them, not only Soviet ones',
    silent.filter(q => !q[1].startsWith('COSMOS')).length > 1500,
    silent.length,
  );
  check('every point in the copies is a place on Earth', !bad.length, bad.slice(0, 5));
  const zones = (await read('nofly.json')).data.rows.flatMap(r => r[5]);
  check(
    'every no-fly zone in the copy is a closed outline on Earth',
    zones.length &&
      zones.every(
        z =>
          z.ring.length > 3 &&
          z.ring[0].join() === z.ring.at(-1).join() &&
          z.ring.every(([x, y]) => Math.abs(x) <= 180 && Math.abs(y) <= 90),
      ),
    zones.length,
  );
}
/* what circles the Earth */
{
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 19),
    orbit = (NORAD_CAT_ID, OBJECT_NAME, OBJECT_ID, age = 1) => ({
      NORAD_CAT_ID, OBJECT_NAME, OBJECT_ID, EPOCH: day(age), MEAN_MOTION: 15, ECCENTRICITY: 0.001, INCLINATION: 98,
      RA_OF_ASC_NODE: 1, ARG_OF_PERICENTER: 2, MEAN_ANOMALY: 3, BSTAR: 0.0001,
    }), // prettier-ignore
    cat =
      'OBJECT_NAME,OBJECT_ID,NORAD_CAT_ID,OBJECT_TYPE,OPS_STATUS_CODE,OWNER,LAUNCH_DATE,DECAY_DATE,ORBIT_CENTER,DATA_STATUS_CODE\n' +
      'ISS (ZARYA),1998-067A,25544,PAY,+,ISS,1998-11-20,,EA,\n' +
      'ENVISAT,2002-009A,27386,PAY,-,ESA,2002-03-01,,EA,\n' +
      'VANGUARD 1,1958-002B,5,PAY,-,US,1958-03-17,,EA,\n' +
      'TV RING 1,1999-001A,30001,PAY,+,US,1999-01-01,,EA,\n' +
      Array.from({ length: 40 }, (_, i) => `QUIET ${i},1970-0${10 + i}A,${40000 + i},PAY,-,US,1970-01-01,,EA,\n`).join('') +
      'GONE,1980-001A,11111,PAY,-,US,1980-01-01,1990-01-01,EA,\n' +
      'USA 1,1981-001A,11112,PAY,-,US,1981-01-01,,EA,NEA\nUSA 2,1981-002A,11113,PAY,+,US,1981-01-01,,EA,NEA\n' +
      'AT THE MOON,2009-031A,35315,PAY,+,US,2009-06-18,,MO,\n',
    all = [
      ['satcat.csv', cat],
      ['GROUP=active', [orbit(25544, 'ISS (ZARYA)', '1998-067A')]],
      ['NAME=DEB', []],
      ['NAME=R/B', []],
      ['NAME=COSMOS', [orbit(13, 'COSMOS 13', '1963-006A')]],
      ['SPECIAL=GPZ-PLUS', [orbit(30001, 'TV RING 1', '1999-001A')]],
      ['NAME=SAT', [orbit(27386, 'ENVISAT', '2002-009A')]],
      ['CATNR=5&', [orbit(5, 'VANGUARD 1', '1958-002B')]],
      ['CATNR=4000', u => [orbit(+u.match(/CATNR=(\d+)/)[1], 'QUIET', '1970-010A')]],
    ],
    first = await run('orbiting', all),
    has = (r, id) => r.data?.rows.find(q => q[0] === id);
  check(
    'orbiting: silent satellites of all countries are asked for, also one by one',
    [27386, 5, 13].every(id => has(first, id)?.[11] === 0) && has(first, 25544)?.[11] === 1,
    first.error || first.data.rows.map(q => q[1]),
  );
  check('orbiting: one that is only in the ring list still works when the catalogue says so', has(first, 30001)?.[11] === 1);
  check(
    'orbiting: what has fallen down, circles the Moon or has no published orbit is not asked for',
    !first.asked.some(u => /CATNR=(1111|35315)/.test(u)) && first.asked.filter(u => /CATNR=/.test(u)).length < 30,
    first.asked.filter(u => /CATNR=/.test(u)).length,
  );
  const second = await run(
    'orbiting',
    all.filter(([k]) => !/CATNR|NAME=SAT/.test(k)),
    { prev: { data: first.data } },
  );
  check(
    'orbiting: those that are not asked for in the next run stay',
    [27386, 5, 13, 30001].every(id => has(second, id)) && second.asked.length < first.asked.length,
    second.error || [second.data.rows.map(q => q[1]), second.asked.length, first.asked.length],
  );
  const blind = await run(
    'orbiting',
    all.filter(([k]) => !/CATNR|NAME=SAT|satcat/.test(k)),
    { prev: { data: first.data } },
  );
  check(
    'orbiting: without the catalogue nothing is lost, and what worked still does',
    blind.data?.rows.length === first.data.rows.length && has(blind, 30001)?.[11] === 1 && has(blind, 27386)?.[11] === 0,
    blind.error || [blind.data.rows.length, first.data.rows.length],
  );
  const aged = days => ({
      prev: { data: { ...first.data, rows: first.data.rows.map(q => (q[0] === 5 ? q.with(3, q[3] - days) : q)) } },
    }),
    quiet = all.filter(([k]) => !/CATNR/.test(k)),
    month = await run('orbiting', quiet, aged(30)),
    older = await run('orbiting', quiet, aged(45));
  check('orbiting: a silent satellite is still there when its last orbit is a month old', has(month, 5)?.[11] === 0, month.error);
  check('orbiting: but not when it is much older', older.data && !has(older, 5), older.error);
  const stale = await run(
    'orbiting',
    [
      ['satcat.csv', cat],
      ['raw.githubusercontent.com', [orbit(25544, 'ISS (ZARYA)', '1998-067A', 15)]],
      ['CATNR=', []],
    ],
    { prev: { data: first.data } },
  );
  check(
    'orbiting: when only an older copy of the working ones answers, the newer orbit stays and nobody is asked for one by one',
    has(stale, 25544)?.[3] === has(first, 25544)[3] && !stale.asked.some(u => /CATNR/.test(u)),
    stale.error || stale.asked.filter(u => /CATNR/.test(u)).length,
  );
  check(
    'orbiting: it is said how many have no published orbit',
    / 2 satellites are missing because nobody publishes their orbits/.test(first.extra.note),
    first.extra.note,
  );
}
/* two months of it, two runs a day: who is silent must not come and go */
{
  const start = Date.parse('2027-03-01T05:00:00Z'),
    clock = Date.now,
    DAY = 864e5,
    // half of them have a name that a list brings, the others are asked for one by one. Number 7 never has an orbit
    silent = Array.from({ length: 520 }, (_, i) => [50000 + i, i % 2 ? `QUIET ${i}` : `SAT ${i}`, i % 97 === 7]),
    later = Array.from({ length: 60 }, (_, i) => [60000 + i, `LATE ${i}`, false]),
    json = l =>
      l.map(([id, n]) => ({
        NORAD_CAT_ID: id, OBJECT_NAME: n, OBJECT_ID: '1970-010A', EPOCH: new Date(Date.now() - DAY).toISOString().slice(0, 19),
        MEAN_MOTION: 15, ECCENTRICITY: 0.001, INCLINATION: 98, RA_OF_ASC_NODE: 1, ARG_OF_PERICENTER: 2, MEAN_ANOMALY: 3, BSTAR: 0,
      })), // prettier-ignore
    gone = new Map(), // number -> in how many runs it was missing
    most = [];
  let copy = null;
  try {
    for (let i = 0; i < 124; i++) {
      // now and then a run does not happen, and for two days CelesTrak is silent
      if (i % 11 === 5) continue;
      Date.now = () => start + (i * DAY) / 2;
      const shut = i >= 60 && i < 64,
        // one stops working every day, so the list of those to ask for never stays the same
        now = [...silent, ...later.slice(0, i >> 1)],
        open = now.filter(x => !x[2]),
        got = await run(
          'orbiting',
          shut
            ? []
            : [
                [
                  'satcat.csv',
                  'OBJECT_NAME,OBJECT_ID,NORAD_CAT_ID,OBJECT_TYPE,OPS_STATUS_CODE,OWNER,LAUNCH_DATE,DECAY_DATE,ORBIT_CENTER,DATA_STATUS_CODE\n' +
                    now.map(([id, n]) => `${n},1970-010A,${id},PAY,-,US,1970-01-01,,EA,`).join('\n'),
                ],
                ['GROUP=active', json([[25544, 'ISS (ZARYA)']])],
                ['NAME=SAT', () => json(open.filter(x => x[1].startsWith('SAT')))],
                ['CATNR=', u => json(open.filter(x => x[0] === +u.match(/CATNR=(\d+)/)[1]))],
                ['gp.php', []],
              ],
          { prev: copy && { data: copy } },
        );
      if (!got.data) throw new Error(got.error);
      copy = got.data;
      most.push(got.asked.length);
      const have = new Set(copy.rows.map(q => q[0]));
      if (i > 32) for (const [id] of silent.filter(x => !x[2])) if (!have.has(id)) gone.set(id, (gone.get(id) || 0) + 1);
      if (i === 123) {
        const late = later.slice(0, 50).filter(x => !have.has(x[0]));
        check('orbiting: what fell silent meanwhile is there too', !late.length, late.length);
      }
    }
  } finally {
    Date.now = clock;
  }
  check('orbiting: for two months no silent satellite comes and goes', !gone.size, [gone.size, [...gone].slice(0, 5)]);
  check('orbiting: and CelesTrak is asked for little each time', Math.max(...most.slice(1)) < 40, Math.max(...most.slice(1)));
}
{
  const land = (n, a2, pop, x) => ({ n, a2, pop, x, t: 'Polygon', g: [[[x, 0]]] }),
    l = oneEach([land('Islands', 'AU', 5, 1), land('Australia', 'AU', 9e6, 2), land('A', '-99', 1, 3), land('B', '-99', 1, 4)]);
  same(
    'borders: islands under the code of a country are part of it, areas without a code stay apart',
    l.map(c => [c.n, c.t, c.x, c.g.length]),
    [
      ['Australia', 'MultiPolygon', 2, 2],
      ['A', 'Polygon', 3, 1],
      ['B', 'Polygon', 4, 1],
    ],
  );
}
check(
  'csvObjects reads quotes, commas and line breaks inside a field',
  csvObjects('a,b\n"x, ""y""\nz",2\n')[0].a === 'x, "y"\nz',
);
/* towns: what GeoNames has in the wrong place is corrected by number, and a copy made with other corrections is made anew */
{
  const town = (id, name, lat, lon, cc, pop) =>
      [id, name, '', '', lat, lon, 'P', 'PPL', cc, '', '', '', '', '', pop, ''].join('\t'),
    { data, extra } = await run('cities', [
      [
        'cities15000.zip',
        zipped(
          [
            town(202061, 'Kigali', -1.94995, 30.05885, 'RW', 1132686),
            town(1854255, 'Ōkubo-naka', 34.4045, 135.34087, 'JP', 43763),
            town(1, 'Example', 10.1234, 20.5678, 'TD', 20000),
            // in the sea there, and the old town of Gwangyang, which is no second Gwangyang; and a town that it has twice
            town(2262912, 'Sintra', 38.4757, -9.38833, 'PT', 26193),
            town(1841775, 'Kwangyang', 34.97528, 127.58917, 'KR', 89281),
            town(1711082, 'Iligan City', 8.25, 124.4, 'PH', 312323),
            town(1711084, 'Iligan', 8.2289, 124.24344, 'PH', 342618),
            // two towns on one island, which are both where they are
            town(13608003, 'Chongming', 31.61852, 121.69621, 'CN', 637921),
            town(1814915, 'Chengqiao', 31.63082, 121.39252, 'CN', 113442),
          ].join('\n'),
        ),
      ],
    ]),
    out = await fs.mkdtemp(path.join(os.tmpdir(), 'hb-cities-')),
    due = async copy => {
      await fs.writeFile(path.join(out, 'cities.json'), JSON.stringify({ data, ...copy }));
      return !!(await jobs.cities.missing(out));
    };
  same('towns: each is where its centre is, and not in the middle of its area', data, [
    ['Kigali', 'RW', '', -1.95, 30.059, 1132686],
    ['Chongming', 'CN', '', 31.619, 121.696, 637921],
    ['Iligan', 'PH', '', 8.229, 124.243, 342618],
    ['Chengqiao', 'CN', '', 31.631, 121.393, 113442],
    ['Kwangyang', 'KR', '', 34.975, 127.589, 89281],
    ['Kumatori', 'JP', '', 34.401, 135.356, 43763],
    ['Sintra', 'PT', '', 38.798, -9.388, 26193],
    ['Example', 'TD', '', 10.123, 20.568, 20000],
  ]);
  check('towns: a copy with the corrections of today stays', !(await due(extra)) && /^\w{12}$/.test(extra.corrected), extra);
  check('towns: one with others is made anew', (await due({})) && (await due({ corrected: 'older' })));
  await fs.rm(out, { recursive: true, force: true });
}

/* orbits: the newest from any place, and who lent it is named */
{
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 23),
    sat = (id, days) => ({ OBJECT_NAME: 'SAT ' + id, NORAD_CAT_ID: id, EPOCH: day(days), MEAN_MOTION: 15.5, INCLINATION: 51.6 }),
    now = new Date(),
    dayOfYear = (Date.now() - Date.UTC(now.getUTCFullYear(), 0, 1)) / 864e5 + 1,
    epoch = String(now.getUTCFullYear() % 100).padStart(2, '0') + dayOfYear.toFixed(8).padStart(12, '0'),
    tle = [
      `1 00002U 98067A   ${epoch}  .00006057  00000-0  11382-3 0  9990`,
      '2 00002  51.6327  53.3321 0006460 180.5311 179.5672 15.50045149602030',
    ],
    group = l => [
      ['GROUP=stations', l],
      ['GROUP=', []],
    ],
    lent = [['db.satnogs.org', [{ norad_cat_id: 2, tle0: '0 SAT 2', tle1: tle[0], tle2: tle[1] }]]];
  const a = await run('sats', [...group([sat(1, 0.5), sat(2, 1)]), ...lent]);
  check('orbits a day old: nobody else is asked', a.data?.length === 2 && !a.asked.some(u => /satnogs/.test(u)), a);
  check('and nobody else is named', !/SatNOGS/.test(a.extra.note), a.extra.note);
  const b = await run('sats', [...group([sat(1, 0.5), sat(2, 6)]), ...lent]),
    two = b.data?.find(o => o.NORAD_CAT_ID === 2);
  check(
    'a newer orbit from SatNOGS takes the place of an old one',
    two?.by === 'SatNOGS DB' && two.kind === 'Space station or visitor',
    b,
  );
  check('and SatNOGS is named with its licence', /SatNOGS DB .*CC BY-SA 4\.0/.test(b.extra.note), b.extra.note);
}

done();
