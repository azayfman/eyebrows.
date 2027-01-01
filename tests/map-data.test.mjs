// What the map's layers make of their sources: right places, right times, and a word about what is missing.
import zlib from 'node:zlib';
import { checks, serve, browser, context, open } from './lib.mjs';
import { ioda } from './ioda.mjs';
import { pack } from '../js/map/packed.js';

const { check, done } = checks('map data');
const files = {}, // copies made up for this test
  { base, close } = await serve(rel => {
    // whoever built the data here has real copies of the cameras as well
    if (rel.startsWith('data/surv/') && !files[rel]) throw new Error('not in this test');
    return files[rel];
  });
const br = await browser();
const now = Date.now(),
  iso = ms => new Date(ms).toISOString(),
  bare = ms => iso(ms).slice(0, 19), // UTC without saying so, as GDACS writes it
  H = 36e5;
const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
const event = (id, level, toHours, more = {}) => ({
  geometry: { type: 'Point', coordinates: [100, 10] },
  properties: {
    eventtype: 'FL',
    eventid: id,
    name: 'Flood ' + id,
    alertlevel: level,
    iscurrent: 'false',
    fromdate: bare(now - 400 * H),
    todate: bare(now + toHours * H),
    datemodified: bare(now - 13 * H),
    country: 'X',
    ...more,
  },
});
const storm = (name, id) => {
  const e = event(id, 'Green', 48, { eventtype: 'TC', name, iscurrent: 'true' });
  e.properties.url = {
    geometry: `https://www.gdacs.org/gdacsapi/api/polygons/getgeometry?eventtype=TC&eventid=${id}&episodeid=1`,
  };
  return e;
};
/* A drought that was looked at again an hour ago, and things whose strength GDACS writes in its own way. */
const of = (eventtype, id, toHours, severity, severitytext, more) =>
    event(id, 'Green', toHours, { eventtype, severitydata: { severity, severitytext }, datemodified: bare(now - H), ...more }),
  strong = [
    of('DR', 31, -50, 24432, 'Minor impact for agricultural drought in 24432 km2', {
      name: 'Drought in Colombia, , Ecuador',
      country: 'Colombia, , Ecuador',
    }),
    of('FL', 35, -80, 0, 'Magnitude 0 ', { datemodified: bare(now - 79 * H) }),
    of('EQ', 32, -5, 4.7, 'Magnitude 4.7M, Depth:10km', { name: 'Earthquake in Greece', fromdate: bare(now - 5 * H) }),
    of('WF', 33, -5, 8197, 'Green impact for forestfire in 8197 ha', { name: 'Forest fires in Brazil' }),
    of('TC', 34, -5, 157.4064, 'Tropical Storm (maximum wind speed of 157 km/h)', { name: 'Old-26' }),
  ];
const warn = (id, areaDesc, geometry) => ({
  geometry,
  properties: {
    id: 'urn:oid:2.49.0.1.840.0.' + id,
    areaDesc,
    event: 'Gale Warning',
    severity: 'Moderate',
    expires: iso(now + H),
  },
});
const box = {
  type: 'Polygon',
  coordinates: [
    [
      [-100, 40],
      [-99, 40],
      [-99, 41],
      [-100, 40],
    ],
  ],
};
const wb = (id, a3, value) => ({ country: { id }, countryiso3code: a3, date: '2024', value });
const plan = (id, name, codes, sum = 5e6) => ({
  id,
  planVersion: { name },
  locations: codes.map(iso3 => ({ iso3, name: iso3 })),
  revisedRequirements: sum,
  origRequirements: sum,
  years: [{ year: '2026' }],
});
const appeal = { atype: 1, amount_requested: '9000', amount_funded: '900', end_date: '2099-01-01' };
const sky = { asked: [], full: false }; // the source of the wind
let noIx = true;
const asked = [],
  pics = {
    ask: [],
    list: [],
    photos: [{ id: 'S2X', bbox: [1, 1, 3, 3], properties: { datetime: iso(now - 72 * H), 'eo:cloud_cover': 3 } }],
  };
const outages = ioda([
  { cc: 'IR', ago: 30, hours: 12, deep: 97, alarm: 40 },
  { cc: 'IR', source: 'gtr', ago: 20, hours: 1, deep: 30 },
  { cc: 'KM', source: 'ping-slash24', ago: 100, hours: 10, deep: 45, alarm: 21 },
  { cc: 'PF', source: 'ping-slash24', ago: 240, hours: 240, deep: 26, real: 1 }, // back after an hour, but IODA's list lets it go on
  { cc: 'PR', source: 'merit-nt', ago: 5, hours: 4, deep: 90 },
  { cc: 'CO', source: 'gtr', ago: 8, hours: 3, deep: 40 },
  ...['AD', 'AG', 'BB', 'BT', 'CF', 'CV', 'DJ', 'DM', 'ER', 'FJ', 'FM', 'GD', 'GY', 'KI', 'KN', 'KP', 'LC', 'LS', 'MC', 'MH', 'PW', 'TO', 'TV', 'VA'] // prettier-ignore
    .map((cc, i) => ({ cc, ago: 240, hours: 240, deep: 1 + i / 2 })),
]);
const answers = {
  'mosaic/register': (url, r) => (pics.ask.push(JSON.parse(r.postData())), J({ searchid: 'abc123' })),
  'stac/v1/search': url => {
    pics.list.push(Object.fromEntries(new URL(url).searchParams));
    return pics.photos ? J({ features: pics.photos }) : { status: 503, body: '' };
  },
  'eventlist=EQ;TC': () => J({ features: [event(1, 'Red', -20), event(2, 'Orange', -200), event(3, 'Orange', 48)] }),
  EVENTS4APP: () =>
    J({ features: [event(3, 'Orange', 48), event(4, 'Green', -1), storm('Found-26', 8), storm('Lost-26', 9), ...strong] }),
  'getgeometry?eventtype=TC&eventid=9': () => ({ status: 503, body: '' }),
  'getgeometry?eventtype=TC&eventid=8': () => {
    const part = (Class, geometry, more) => ({
        geometry,
        properties: { Class, fromdate: '2026-12-28T12:00:00', polygondate: '2026-12-31T18:00:00', ...more },
      }),
      around = { type: 'Polygon', coordinates: [[[10, 20], [12, 20], [12, 22], [10, 22], [10, 20]]] }, // prettier-ignore
      line = { type: 'LineString', coordinates: [[8, 18], [9, 19]] }; // prettier-ignore
    return J({
      features: [
        part('Point_Centroid', { type: 'Point', coordinates: [9, 19] }),
        part('Poly_Green', around, { polygonlabel: '60 km/h' }),
        part('Line_Line_0', line, { forecast: false }),
        part('Line_Line_1', line, { forecast: true }),
        part('Point_Polygon_Point_0', around, { polygonlabel: '31/12 06:00 UTC' }),
        part('Point_Polygon_Point_1', around, { polygonlabel: '01/01 06:00 UTC' }),
        part('Poly_Cones', around, { polygonlabel: 'Uncertainty Cones' }),
      ],
    });
  },
  diseaseoutbreaknews: url => {
    asked.push(url);
    return J({
      value: [
        ['Ebola disease - Democratic Republic of the Congo', 1],
        ['Cholera - Nigeria and South Sudan', 2],
        ['Measles - Somalia, Romania', 3],
        ['Mpox - Global', 4],
        ['Yellow fever - WHO African Region', 5, 'In Burkina Faso, Ghana and Togo. Not the Sudan virus.'],
      ].map(([Title, d, sum = 'Hello']) => ({
        Title,
        PublicationDate: iso(now - d * 24 * H),
        ItemDefaultUrl: '/x' + d,
        DonId: 'D' + d,
        Summary: `<p>${sum}</p>`,
      })),
    });
  },
  'peeringdb.com/api/fac?': () =>
    J({ data: [1, 2, 3].map(id => ({ id, name: 'House ' + id, latitude: id, longitude: 5, country: 'NL', city: 'Town', net_count: 9, org_name: 'Owner' })) }), // prettier-ignore
  'peeringdb.com/api/ix?': () => J({ data: [{ id: 7, name: 'SMALL-IX', net_count: 3 }, { id: 8, name: 'BIG-IX', net_count: 900 }] }), // prettier-ignore
  'peeringdb.com/api/ixfac': () => (noIx ? { status: 503, body: '' } : J({ data: [[7, 1], [8, 1], [8, 3]].map(([ix_id, fac_id]) => ({ ix_id, fac_id })) })), // prettier-ignore
  'll.thespacedevs.com': () =>
    J({
      results: [
        ['m', '2027-01-31T00:00:00Z', 7, 2],
        ['d', '2027-01-29T00:00:00Z', 5, 8],
        ['q', '2027-03-31T00:00:00Z', 8, 2],
        ['h', '2027-01-16T14:05:00Z', 1, 1],
        ['y', '2027-12-31T00:00:00Z', 14, 2],
      ].map(([id, net, sure, state]) => ({
        id,
        name: 'Rocket ' + id,
        net,
        net_precision: { id: sure },
        status: { id: state, name: 'To Be Determined', abbrev: 'TBD' },
        pad: { name: 'Pad 1', latitude: 5, longitude: -52, location: { name: 'Kourou' } },
      })),
    }),
  'VC.IHR.PSRC.P5': () =>
    J([
      { page: 1 },
      [wb('FR', 'FRA', 1.3), { ...wb('SY', 'SYR', 2.1), date: '2010' }, { ...wb('TH', 'THA', 4.8), date: '2016' }],
    ]),
  'api.worldbank.org': url =>
    // an answer that their server does not let a page read looks like a lost connection
    /FP\.CPI.*per_page=400/.test(url)
      ? null
      : J([
          { page: 1 },
          [wb('1W', 'WLD', 8.2e9), wb('1A', 'ARB', 4e8), wb('FR', 'FRA', 6.8e7), wb('XK', 'XKX', 1.6e6), wb('DE', 'DEU', 8.3e7)],
        ]),
  // an older figure stands in for a year that is not there yet, and says so in the last column
  'energy-mix.csv?metric=per_capita': () => ({
    status: 200,
    contentType: 'text/csv',
    headers: { 'access-control-allow-origin': '*' },
    body: 'Entity,Code,Year,Total energy supply,Original Year\nChad,TCD,2025,383.3,2024\nIceland,ISL,2025,206917,\n',
  }),
  'ourworldindata.org/grapher/energy-mix.csv': () => ({
    status: 200,
    contentType: 'text/csv',
    headers: { 'access-control-allow-origin': '*' },
    body:
      'Entity,Code,Year,Total energy supply,Total energy supply (Original Year)\n' +
      'Albania,ALB,2025,25.593603,2024\n"Bonaire, Sint Eustatius and Saba",BES,2025,1.5,\nGermany,DEU,2025,2789.883,\n' +
      'Europe,,2025,20000,\nWorld,OWID_WRL,2025,170000,\nNowhere,NOW,2025,,\n',
  }),
  'event/mini/': url =>
    J({
      results: /id=77\b/.test(url)
        ? [{ countries_for_preview: [{ iso: 'EG' }, { iso: null, name: 'MENA Region' }, { iso: 'JO' }] }]
        : [{ countries_for_preview: [] }],
    }),
  'v2/event/?': url =>
    /id=88\b/.test(url) ? J({ results: [{ countries: [{ iso: 'CD' }, { iso: 'UG' }] }] }) : { status: 503, body: '' },
  'goadmin.ifrc.org': () =>
    J({
      results: [
        { ...appeal, name: 'Ukraine and impacted countries crisis', country: { iso: 'HU', name: 'Hungary' }, event: 5 },
        { ...appeal, name: 'Middle East Crisis', country: { iso: 'LB', name: 'Lebanon' }, event: 77 },
        { ...appeal, name: 'EVD Regional Appeal', country: { iso: 'UG', name: 'Uganda' }, event: 88 },
        { ...appeal, name: 'Regional Response', country: { iso: 'PA', name: 'Panama' }, event: 99 },
        {
          name: 'Kenya floods',
          amount_requested: '3000000',
          amount_funded: '1200000',
          country: { iso: 'KE', name: 'Kenya' },
          end_date: '2099-01-01',
        },
        { name: 'Two countries', amount_requested: '1000', amount_funded: '0', country: null, end_date: '2099-01-01' },
      ],
    }),
  'fts/flow': url =>
    J({
      data: {
        report3: {
          fundingTotals: {
            objects: [
              {
                singleFundingObjects: [
                  { name: 'Not specified', totalFunding: 7 },
                  { id: 2, totalFunding: url.includes(`year=${new Date().getFullYear()}`) ? 1e6 : 5e5 },
                ],
              },
            ],
          },
        },
      },
    }),
  'api.unhcr.org': url => {
    const k = url.includes('coo_all') ? 'coo_iso' : 'coa_iso',
      row = (iso, refugees, oip) => ({ [k]: iso, refugees, oip });
    return J({
      items: [
        row('UKR', 5224131, '-'),
        row('VEN', 417010, 6042706),
        row('COL', 1464, '2810778'),
        row('AAA', '0', '0'),
        row('FRA', '1020000', '0'),
        row('DEU', '5000', '0'),
        ...Array.from({ length: 20 }, (_, i) => row('X' + i, '5', '0')),
      ],
    });
  },
  'hpc.tools': url =>
    J({
      data: url.endsWith(String(new Date().getFullYear()))
        ? [plan(1, 'Sudan emergency', ['TCD', 'EGY']), plan(2, 'Chad plan', ['TCD'])]
        : [plan(3, 'Older plan', ['HTI'])],
    }),
  'api.weather.gov': () =>
    J({
      features: [
        warn('a.1', 'Here', box),
        warn('b.1', 'Lake Erie', null),
        warn('c.1', 'Named only', null),
        warn('d.1', 'Nowhere', null),
      ],
    }),
  NWS_Watches: () =>
    J({
      features: [
        { geometry: box, properties: { Uid: 'b.1', Affected: 'x' } },
        { geometry: box, properties: { Uid: 'z', Affected: 'Named only' } },
      ],
    }),
  'sensor.community': () =>
    J([
      {
        id: 1,
        location: { latitude: '50', longitude: '10', country: 'DE' },
        sensor: { id: 7 },
        sensordatavalues: [{ value_type: 'P2', value: '260' }],
      },
    ]),
  'ioda.inetintel': url => {
    asked.push(url);
    return J(outages(url));
  },
  'open-meteo.com': url => {
    asked.push(url);
    const l = new URL(url).searchParams.get('latitude').split(',');
    sky.asked.push(l.length);
    if (sky.full)
      return { ...J({ error: true, reason: 'Daily API request limit exceeded. Please try again tomorrow.' }), status: 429 };
    return J(
      l.map(() => ({ current: { time: '2026-12-30T10:00', wind_speed_10m: 9, wind_direction_10m: 90, wind_gusts_10m: 12 } })),
    );
  },
  overpass: (url, req) => {
    const q = decodeURIComponent(req.postData().replace(/\+/g, ' '));
    asked.push(q);
    if (osmDown.left-- > 0) return { status: 504, body: '' };
    if (/node\(77\)/.test(q)) return J({ elements: [] });
    if (/node\(\d+\)/.test(q))
      return J({
        elements: [{ type: 'node', id: 76, tags: { man_made: 'surveillance', note: 'Seen in May', operator: 'New owner' } }],
      });
    return J({
      elements: Array.from({ length: 3 }, (_, i) => ({
        type: 'node',
        id: i + 1,
        lat: 40,
        lon: -99 + i / 100,
        tags: { 'surveillance:type': 'camera', manufacturer: 'Flock Safety' },
      })),
    });
  },
};
/* trains, volcanoes, no-fly zones, radio */
const net = { america: true, finland: true, first: true, radio: [], asked: [], alerts: 1, california: true, odinAge: 36e5 }; // what answers, and what was asked
const train = (id, more = {}) => ({
    trainID: id,
    trainNum: id.split('-')[0],
    routeName: 'Coast Line',
    lat: 40,
    lon: -100,
    provider: 'Amtrak',
    trainState: 'Active',
    velocity: 50,
    origName: 'Here',
    destName: 'There',
    lastValTS: iso(now - 6e4),
    stations: [
      { name: 'Here', status: 'Departed', arr: iso(now - 2 * H), schArr: iso(now - 2 * H) },
      { name: 'Midway', status: 'Enroute', arr: iso(now + H), schArr: iso(now + H - 45 * 6e4), tz: 'UTC' },
    ],
    alerts: [],
    ...more,
  }),
  zone = (name, times, x) => ({
    name,
    low: [0, 'FT', 'HEI'],
    high: [180, 'FL', 'ALT'],
    times,
    ring: [
      [x, 40],
      [x + 1, 40],
      [x + 1, 41],
      [x, 40],
    ],
  }),
  from = (a, b) => [iso(now + a * H), iso(now + b * H)];
/* Cameras one by one, in a file for each whole degree, and the two short lists of devices */
const osmDown = { left: 0 }, // how many questions to OpenStreetMap go unanswered
  cam = (id, lat, lon, tags) => ({ id, lat, lon, tags: { 'surveillance:type': 'camera', ...tags } }),
  zip = l => zlib.gzipSync(JSON.stringify(pack(l)));
files['data/surv.json'] = JSON.stringify({
  updated: iso(now),
  asOf: '2026-12-30',
  source: 'OpenStreetMap',
  data: {
    total: 5,
    noalpr: true,
    tiles: 'now',
    rows: [[40.05, -99.95, 1], [51.55, -0.05, 3], [51.55, 0.05, 1]], // prettier-ignore
  },
});
files['data/surv/51_-1.json.gz'] = zip([
  cam(76, 51.5, -0.1, { operator: 'City of London', 'camera:direction': '90' }),
  cam(77, 51.52, -0.05, {}),
  cam(78, 51.9, -0.9, {}), // in the same file, but out of view
]);
files['data/surv/51_0.json.gz'] = zip([cam(79, 51.5, 0.05, { 'surveillance:type': 'guard' })]);
files['data/devices.json'] = JSON.stringify({
  updated: iso(now),
  source: 'OpenStreetMap',
  data: {
    total: 3,
    flock: pack([
      cam(1, 40, -99, { manufacturer: 'Flock Safety' }),
      cam(2, 41, -99, { brand: 'Flock Safety', 'surveillance:type': 'gunshot_detector' }),
    ]),
    marked: pack([{ id: 3, lat: 50, lon: 8, tags: { 'removed:man_made': 'surveillance', 'removed:surveillance:type': 'camera' } }]), // prettier-ignore
  },
});
files['data/c2.json'] = JSON.stringify({
  updated: iso(now),
  source: 'abuse.ch',
  asOf: '2026-03-12',
  data: [
    ['192.0.2.1', 443, 'online', 'Example', 'US', 'QakBot', '2025-12-30 13:56:31', '2026-03-12'],
    ['192.0.2.2', 443, 'offline', 'Example', 'US', 'Emotet', '2025-12-30 13:56:31', '2026-03-01'],
    ['192.0.2.3', 443, 'online', 'Example', 'JP', 'Emotet', iso(now - 48 * H), iso(now - H).slice(0, 10)],
  ],
});
files['data/nofly.json'] = JSON.stringify({
  updated: iso(now - H),
  source: 'FAA',
  data: {
    rows: [
      [
        '6/0001',
        'VIP',
        'Cincinnati, OH',
        ...from(-2, 9),
        [zone('Area A', [from(-1, 1)], -84), zone('Area B', [from(2, 3), from(5, 6)], -90)],
      ],
      ['6/0002', 'HAZARDS', 'Reno, NV', ...from(-9, -1), [zone('', [], -119)]],
      ['6/0003', 'SECURITY', 'Washington, DC., USA', '', '', [zone('Area', [], -77)]],
    ],
    bare: ['6/0009'],
    lost: 1,
    read: {},
  },
});
files['data/jamming.json'] = JSON.stringify({
  updated: iso(now - H),
  source: 'GPSJam',
  asOf: '2026-12-29',
  data: {
    date: '2026-12-29',
    all: 40000,
    rows: [80, 95].map((good, i) => [good, [20, 4][i], [[i, 0], [i + 1, 0], [i, 1], [i, 0]]]), // prettier-ignore
  },
});
files['data/harm.json'] = JSON.stringify({
  updated: iso(now - H),
  source: 'Bellingcat',
  data: [['A', '2024-01-02', 50, 30, 'Kyiv', 'A house', 'Residential', '', ['https://www.a.example/1'], 1]],
});
files['data/delays.json'] = JSON.stringify({
  updated: iso(now - H),
  source: 'FAA',
  data: {
    rows: [
      [
        'EWR',
        'Newark',
        40.7,
        -74.2,
        [
          { k: 'part', why: 'CLSD TO GA', to: iso(now + H) },
          { k: 'held', why: 'low ceilings', time: '1 hour', most: '2 hours' },
        ],
      ],
      ['XYZ', 'Over', 41, -75, [{ k: 'closed', why: 'CLSD', to: iso(now - H) }]],
    ],
    unplaced: ['QQQ'],
  },
});
const outline = properties => ({
  type: 'Feature',
  geometry: { type: 'Polygon', coordinates: [[[-100, 40], [-99, 40], [-100, 41], [-100, 40]]] }, // prettier-ignore
  properties,
});
const gauge = a => ({ attributes: { units: 'ft', state: 'FL', obstime: '2026-12-31 08:30:00', latitude: 30, longitude: -84, url: 'https://water.noaa.gov/gauges/a', ...a } }); // prettier-ignore
const blackout = a => ({
  attributes: { StartDate: now - H, EstimatedRestoreDate: now + H, County: 'KERN', OutageType: 'Not Planned', ...a },
  geometry: { x: -119, y: 35 },
});
const mirta = (SITENAME, SITEREPORTINGCOMPONENT, STATENAMECODE) => ({
  geometry: { type: 'Point', coordinates: [-100, 40] },
  properties: { SITENAME, SITEREPORTINGCOMPONENT, STATENAMECODE, SITEOPERATIONALSTATUS: 'act', ISJOINTBASE: 'N/A' },
});
const station = (stationuuid, geo_lat, geo_long, more = {}) => ({
  stationuuid,
  name: 'Radio ' + stationuuid,
  url_resolved: `https://${stationuuid}.test/live`,
  tags: 'hls,news,talk',
  language: 'fra,french',
  countrycode: 'FR',
  state: '',
  codec: 'MP3',
  bitrate: 128,
  geo_lat,
  geo_long,
  ...more,
});
/* Weather warnings: a list for Europe with areas, and only numbers for the other countries */
/* Phone cells: [lat, lon, kind, country, network, area, number, reach, reports, day] */
const CELLS = [
  [1.5, 2.5, 2, 234, 10, 7, 256 * 9 + 1, 900, 40, 20000],
  [1.5004, 2.5, 2, 234, 10, 7, 256 * 9 + 2, 900, 30, 20010], // the same station by its number
  [1.503, 2.5, 2, 234, 10, 7, 256 * 9 + 3, 900, 5, 20000], // too, though 300 m off
  [1.5002, 2.5001, 0, 234, 10, 7, 4711, 5000, 20, 19000], // another kind at the same spot
  [1.5, 2.5, 2, 234, 15, 7, 256 * 9 + 1, 900, 40, 20000], // another network there
  [1.51, 2.51, 1, 234, 10, 7, 12, 900, 9, 20000], // the same network a kilometre away
  [1.52, 2.52, 1, 234, 10, 7, 13, 900, 2, 20000], // heard only twice
];
{
  const b = Buffer.alloc(CELLS.length * 30);
  CELLS.forEach(([la, lo, ...v], i) => {
    b.writeUInt16LE(Math.round((la - 1) * 65535), i * 30);
    b.writeUInt16LE(Math.round((lo - 2) * 65535), i * 30 + 2);
    b.writeUInt8(v[0], i * 30 + 4);
    b.writeUInt16LE(v[1], i * 30 + 6);
    b.writeUInt16LE(v[2], i * 30 + 8);
    b.writeUInt32LE(v[3], i * 30 + 10);
    b.writeDoubleLE(v[4], i * 30 + 14);
    b.writeUInt32LE(v[5], i * 30 + 22);
    b.writeUInt16LE(v[6], i * 30 + 26);
    b.writeUInt16LE(v[7], i * 30 + 28);
  });
  files['data/cells/1_2.bin.gz'] = zlib.gzipSync(b);
  files['data/cells.json'] = JSON.stringify({ updated: iso(now), source: 'OpenCelliD', data: { total: 7, rows: [[1.6, 2.6, 7]] } }); // prettier-ignore
}
files['data/warnareas.json'] = JSON.stringify({
  updated: iso(now),
  source: 'MeteoAlarm',
  data: { FR001: [[0, 45, 1, 45, 1, 46, 0, 45]] },
});
{
  const at = h => iso(now + h * H);
  files['data/warnings.json'] = JSON.stringify({
    updated: iso(now - H),
    source: 'MeteoAlarm',
    data: {
      rows: [
        ['FR', 'Rhône', 'FR001', [[4, 'wind', at(-2), at(5)], [2, 'Coastalevent', at(3), '']]],
        ['CH', 'Oron', [[6, 46, 7, 46, 7, 47, 6, 46], [8, 46, 9, 46, 9, 47, 8, 46]], [[2, 'snow ice', at(-9), at(-1)], [2, 'thunderstorms', at(1), at(2)]]],
        ['FR', 'Over', 'FR001', [[3, 'fog', at(-9), at(-1)]]],
        ['PL', 'Unknown', 'PL999', [[2, 'fog', at(-9), at(1)]]],
      ], // prettier-ignore
      world: [
        ['CN', 4, 30, [[4, 'rain storm', 2, at(4), ['Chongren', 'Julu']], [3, 'cold wave', 5, at(-1), []], [1, 'gale', 20, at(6), []]]],
        ['AR', 2, 7, [[2, 'Viento', 7, at(-1), []]]],
        ['HK', 3, 5, [[3, 'HeavySnow Advisory', 1, '', ['Peak'], 1], [2, 'FROST', 4, at(-1), [], 3]]],
      ], // prettier-ignore
    },
  });
}
files['data/cityair.json'] = JSON.stringify({
  updated: iso(now - 2 * H),
  source: 'Copernicus',
  data: {
    from: Math.floor(now / H) * 3600 - 7200,
    rows: [['Delhi', 'IN', 28.6, 77.2, [90, 120, 180, 200]], ['Quito', 'EC', -0.2, -78.5, [3, 4, 6, 9]], ['Nowhere', 'XX', 1, 1, [1, 1, null, 1]]], // prettier-ignore
  },
});
/* 90 minutes ago: a transport at 300 knots, one on the ground, one very fast, one that sent no speed */
files['data/milair.json'] = JSON.stringify({
  updated: iso(now - 1.5 * H),
  source: 'adsb.lol',
  url: 'https://adsb.lol/',
  note: 'Many fly without.',
  hidden: 43,
  data: [
    ['a1', 'RCH1', '05-5140', 'C30J', 10, 20, 25000, 300, 90],
    ['a2', 'RCH2', '', 'H60', 11, 21, 0, 4, null],
    ['a3', '', '', 'XYZ1', 12, 22, 40000, 1500, 10],
    ['a4', '', '', '', 13, 23, null, null, null],
  ],
});
files['data/radio.json'] = JSON.stringify({
  updated: iso(now - H),
  source: 'Radio Browser',
  data: { total: 15, rows: [[48.75, 2.25, 3], [46.75, 1.75, 12]], rough: [[46.603, 1.888, 10]] }, // prettier-ignore
});
Object.assign(answers, {
  'deepstatemap.live/api': () => ({
    id: 1798405417,
    map: {
      type: 'FeatureCollection',
      features: ['#a52714', '#0f9d58', '#ff5252'].map(fill => ({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [[[37, 48, 0], [38, 48, 0], [37, 49, 0], [37, 48, 0]]] }, // prettier-ignore
        properties: { fill, name: 'Окуповано /// Occupied /// x' },
      })),
    },
  }),
  'amtraker.com': () =>
    net.america
      ? J({
          1: [train('1-30')],
          2: [train('2-30', { lastValTS: iso(now - 5 * H) })],
          3: [train('3-30', { trainState: 'Completed' })],
          4: [train('4-30', { provider: 'Brightline', velocity: undefined, stations: [] })],
        })
      : { status: 503, body: '' },
  'train-locations/latest': () =>
    net.finland
      ? J([{ trainNumber: 7, departureDate: '2026-01-01', timestamp: iso(now), speed: 90, location: { coordinates: [25, 60] } }])
      : { status: 503, body: '' },
  'graphql/graphql': () =>
    J({
      data: {
        currentlyRunningTrains: [
          {
            trainNumber: 7,
            departureDate: '2026-01-01',
            commuterLineid: '',
            operator: { name: 'VR' },
            trainType: { name: 'IC' },
            timeTableRows: [
              { type: 'DEPARTURE', scheduledTime: iso(now - H), actualTime: iso(now - H), station: { name: 'Helsinki asema' } },
              { type: 'ARRIVAL', scheduledTime: iso(now + H), differenceInMinutes: 3, station: { name: 'Oulu asema' } },
            ],
          },
        ],
      },
    }),
  getElevatedVolcanoes: () =>
    J(
      net.alerts
        ? [
            {
              vnum: '1',
              volcano_name: 'Great Sitkin',
              alert_level: 'WATCH',
              color_code: 'ORANGE',
              sent_utc: '2026-12-25 19:49:00',
            },
            {
              vnum: '2',
              volcano_name: 'Ahyi',
              alert_level: 'ADVISORY',
              color_code: 'YELLOW',
              sent_utc: '2026-12-25 19:49:00',
            },
            {
              vnum: '9',
              volcano_name: 'New one',
              alert_level: 'ADVISORY',
              color_code: 'YELLOW',
              sent_utc: '2026-12-25 19:49:00',
            },
          ]
        : [],
    ),
  WFIGS_Interagency: () =>
    J({
      features: [
        outline({ poly_IncidentName: 'SMALL', poly_GISAcres: 12, attr_POOState: 'US-OK', attr_POOCounty: 'Osage' }),
        outline({ attr_IncidentName: 'BIG CREEK FIRE', attr_IncidentSize: 10000, attr_PercentContained: 40, attr_FireCause: 'Natural', attr_ICS209ReportDateTime: now - H }), // prettier-ignore
        outline({ attr_IncidentName: 'Done', attr_IncidentSize: 500, attr_PercentContained: 100 }),
        { ...outline({ attr_IncidentName: 'Lost' }), geometry: null },
      ],
    }),
  riv_gauges: () =>
    J({
      features: [
        gauge({ gaugelid: 'A', status: 'minor', waterbody: 'Example River', location: 'O&#039;Town (in NAVD88)', observed: '10', flood: '9', moderate: '12', major: '0' }), // prettier-ignore
        gauge({
          gaugelid: 'B',
          status: 'major',
          waterbody: 'Large River',
          location: 'City',
          observed: '90',
          units: 'kcfs',
          flood: '50',
        }),
        // a lake with levels that stand for none, and a sensor on a street whose small levels are meant
        gauge({ gaugelid: 'C', status: 'major', waterbody: 'Example Lake', location: 'Shore', observed: '49.7', flood: '0.1', moderate: '0.2', major: '0.3' }), // prettier-ignore
        gauge({ gaugelid: 'D', status: 'minor', waterbody: 'Street', location: 'Corner', observed: '0.9', flood: '0.75', moderate: '1.75', major: '2.75' }), // prettier-ignore
      ],
    }),
  'Power_Outages_(View)': () =>
    net.california
      ? J({
          features: [
            blackout({ IncidentId: '1', UtilityCompany: 'PGE', Cause: 'REPAIR WIRE DWN', ImpactedCustomers: 1500 }),
            blackout({ IncidentId: '2', UtilityCompany: 'SDGE', Cause: null, ImpactedCustomers: 1, OutageType: 'Planned', StartDate: now + 9e10 }), // prettier-ignore
            { attributes: { IncidentId: '3', StartDate: now } },
          ],
        })
      : { status: 500, body: '' },
  'odin-real-time-outages-county': () =>
    J(
      [
        ['Ada', 'Idaho', 30],
        ['Ada', 'Idaho', 12],
        ['Kern', 'California', 99],
      ].map(([county, state, metersaffected], i) => ({
        county,
        state,
        metersaffected,
        communitydescriptor: county,
        name: 'EXAMPLE POWER CO,123',
        reportedstarttime: iso(now - net.odinAge - i * H),
        cause: 'Wind',
        centroid: { lat: 43, lon: -116 },
      })),
    ),
  'ukpn-live-faults': () =>
    J({
      results: [
        { incidentreference: 'U1', powercuttype: 'Unplanned', nocustomeraffected: 197, creationdatetime: '2026-06-01T05:27:15.887', geopoint: { lat: 51, lon: 0 }, postcodesaffected: 'BN8 4;TN22 3', incidentcategorycustomerfriendlydescription: 'We are looking at a line. Thank you.' }, // prettier-ignore
        { incidentreference: 'U2', powercuttype: 'Restored', geopoint: { lat: 51, lon: 0 } },
        { incidentreference: 'U3', powercuttype: 'Unplanned', geopoint: null },
      ],
    }),
  getUSVolcanoes: () =>
    J([
      { vnum: '1', latitude: 52, longitude: -176, region: 'Alaska', elevation_meters: 1740 },
      { vnum: '2', latitude: 20.4, longitude: 145, region: 'Mariana Islands', elevation_meters: -55 },
    ]),
  'ais/v1/locations': () =>
    J({
      features: [1, 2, 3, 4, 5, 6].map(mmsi => ({
        mmsi,
        geometry: { coordinates: [20 + mmsi, 59] },
        properties: { mmsi, sog: 10, cog: 90, heading: 90, navStat: 0, timestampExternal: now - 6e4 },
      })),
    }),
  'ais/v1/vessels': () =>
    J(
      ['SEVVK', 'FI KTK>PLGDN', 'FIHEL <=> SEVVK', 'GAETA', 'FOR ORDERS', 'PLGDN VIA NOK'].map((destination, i) => ({
        mmsi: i + 1,
        name: 'SHIP ' + (i + 1),
        destination,
        shipType: 80,
        draught: 61,
      })),
    ),
  'port-call/v1/ports': url => {
    asked.push(url);
    const at = (locode, locationName) => ({ locode, properties: { locode, locationName } });
    return J({
      ssnLocations: {
        features: [at('SEVVK', 'Vastervik'), at('FIKTK', 'Kotka'), at('PLGDN', 'Gdansk (ex Danzig)'), at('FIHEL', 'Helsinki (Helsingfors)'), at('EEVAN', 'Vanasadam'), at('RULED', 'Saint Petersburg (ex Leningrad)'), at('GAETA', 'Somewhere'), at('ITGAE', 'Gaeta')], // prettier-ignore
      },
    });
  },
  'mirta/FeatureServer/0/query': () =>
    J({ features: [mirta('NG Camp', 'armyNationalGuard', 'mn'), mirta('Pier', 'usn', 'gu'), mirta('What', 'new', '')] }),
  'mirta/FeatureServer/0?f=json': () => J({ editingInfo: { dataLastEditDate: Date.UTC(2025, 8, 3) } }),
  'all.api.radio-browser.info': () => J([{ name: 'de1.api.radio-browser.info' }, { name: 'evil.test' }]),
  'api.radio-browser.info/json/stations': url => {
    net.asked.push(url);
    return new URL(url).host.startsWith('de1') && !net.first ? { status: 502, body: '' } : J(net.radio);
  },
});
const ctx = await context(br, { answers });
const { p, errs } = await open(ctx, base, '#/map/world');
/* The modules of the map, inside the page. */
const mods = await p.evaluateHandle(async () => {
  const load = n => import(new URL('js/' + n, document.baseURI).href),
    [layers, names, feed, net] = await Promise.all(['map/layers.js', 'map/names.js', 'map/feed.js', 'core/net.js'].map(load));
  const all = async id => {
    const d = await layers.LAYERS[id].load();
    return {
      n: d.n,
      left: d.left,
      part: d.part,
      note: d.note,
      asOf: d.asOf,
      items: Array.from({ length: d.n }, (_, i) => d.get(i)),
    };
  };
  return { ...layers, ...names, ...feed, ...net, all, load };
});
const inPage = f => p.evaluate(f, mods);
try {
  await p.waitForSelector('.lay', { state: 'attached' });
} catch {
  /* the checks below will say so */
}

/* right countries */
const who = await inPage(async m => (await m.all('who')).items.map(x => x.title).sort());
check(
  'an outbreak is only put on the countries it names',
  who.join() ===
    ['Burkina Faso', 'Democratic Republic of the Congo', 'Ghana', 'Nigeria', 'Romania', 'Somalia', 'South Sudan', 'Togo'].join(),
  who,
);
const who2 = await inPage(async m => {
  const d = await m.all('who');
  return [d.left, (await m.FEEDS.who()).map(x => x.title + '|' + x.cc + (x.lat == null ? '|no place' : ''))];
});
check('an outbreak notice without a country is counted as such', who2[0] === 1, who2[0]);
const notices = await inPage(async m => {
  const d = await m.LAYERS.who.load(),
    every = Array.from({ length: d.n }, (_, i) => i);
  return [d.total, d.many(every), every.reduce((n, i) => n + d.weight[i], 0)];
});
check(
  'a notice that names several countries is counted once in the area in view, as in the list of layers',
  notices[0] === notices[1] && notices[2] > notices[1],
  notices,
);
check(
  'the outbreak feed has one entry for each notice',
  who2[1].length === 5 && /Nigeria,South Sudan$/.test(who2[1][1]),
  who2[1],
);
check(
  'a notice about a region takes its countries from the summary, and stands on no single one of them',
  /\|Burkina Faso,Ghana,Togo\|no place$/.test(who2[1][4]),
  who2[1][4],
);
check('the WHO question is asked once and shared', asked.filter(u => /diseaseoutbreak/.test(u)).length === 1);
const words = await inPage(async m => {
  const b = await (await m.load('core/geo.js')).byCode(),
    f = t =>
      m
        .countriesIn(t, b)
        .map(c => c.a2)
        .join();
  return [
    f('Papua New Guinea'),
    f('Niger and Nigeria'),
    f('South Korea; Guinea-Bissau'),
    f('Dominican Republic'),
    f('Omanyte in Romania'),
    f('Sudan virus disease in Uganda'),
    f('United Kingdom of Great Britain and Northern Ireland'),
  ];
});
/* codes: islands that carry the code of their country must not take its place */
const codes = await inPage(async m => {
  const g = await m.load('core/geo.js'),
    b = await g.byCode(),
    l = await g.countries(),
    two = l.map(c => c.a2).filter(c => /^[A-Z]{2}$/.test(c));
  return {
    names: 'AU AUS US USA GB FR FRA NO NL DK CN NZ PT ES IN BR ZA UA IL FI'.split(' ').map(c => b.get(c)?.n),
    twice: two.filter((c, i) => two.indexOf(c) !== i),
    none: [b.get('-99')?.n, b.get('-9')?.n].join(''),
  };
});
check(
  'every code leads to the country people expect',
  codes.names.join() ===
    'Australia,Australia,United States,United States,United Kingdom,France,France,Norway,Netherlands,Denmark,China,New Zealand,Portugal,Spain,India,Brazil,South Africa,Ukraine,Israel,Finland',
  codes.names,
);
check('no code stands for two countries', !codes.twice.length && !codes.none, codes);
check('country names inside other names are not mistaken', words.join(' ') === 'PG NE,NG KR,GW DO RO UG GB', words);

/* disasters */
const dis = await inPage(async m => {
  const d = await m.all('gdacs');
  return [d.items.map(x => x.title).sort(), d.items[0].at, (await m.FEEDS.gdacs()).map(x => x.level)];
});
const big = await inPage(async m => {
  const l = (await m.all('gdacs')).items,
    d = await m.LAYERS.gdacs.load(),
    f = id => Object.fromEntries(l.find(x => x.id === id).facts);
  return {
    dry: f('DR31'),
    quake: f('EQ32'),
    fire: f('WF33'),
    storm: f('TC34'),
    flood: f('FL35'),
    title: l.find(x => x.id === 'DR31').title,
    twin: l.map((x, i) => [x.id, d.twin.is(i)]).filter(x => x[1]).map(x => x[0]), // prettier-ignore
  };
});
check('a drought that is looked at every day goes on', /^Going on, last assessed \d/.test(big.dry.Until), big.dry);
check('a flood that ended is over', /^\d+ \w+ \d{4}$/.test(big.flood.Until), big.flood);
check('a gap in a list of countries is closed', big.dry.Countries === 'Colombia, Ecuador' && big.title === 'Drought in Colombia, Ecuador', big); // prettier-ignore
check(
  'how strong a disaster is stands there in plain words',
  [big.dry, big.quake, big.fire, big.storm].map(x => x.Strength).join('|') ===
    'Fields in about 24,432 km² are too dry|Magnitude 4.7, 10 km deep|About 82 km² burnt|Winds up to 157 km/h' &&
    !big.flood.Strength,
  big,
);
check('an earthquake has one moment, no beginning and end', !!big.quake.When && !big.quake.From, big.quake);
check('only small earthquakes are left to the layer of earthquakes', big.twin.join() === 'EQ32', big.twin);
const now5 = await inPage(m => {
  const at = Date.now(),
    of = (source, n, from, more = {}) => Array.from({ length: n }, (_, i) => ({ title: source + i, source, at: at - (from + i) * 36e5, ...more })), // prettier-ignore
    l = [
      ...of('ABC', 20, 0),
      ...of('BBC', 6, 1),
      ...of('USGS', 1, 30, { mag: 7.4 }),
      ...of('USGS', 1, 3, { mag: 5.1 }),
      ...of('USGS', 1, 90, { mag: 8 }),
      ...of('GDACS', 4, 6, { level: 'Orange', from: at - 400 * 864e5 }),
      ...of('GDACS flood', 1, 20, { level: 'Red', from: at - 864e5, source: 'GDACS' }),
    ].sort((a, b) => b.at - a.at),
    out = m.mixed(l),
    first = out.slice(0, 8).map(x => x.source);
  return { n: out.length, all: l.length, top: out.slice(0, 2), first, most: Math.max(...['ABC', 'BBC', 'GDACS'].map(s => first.filter(x => x === s).length)), alone: m.mixed(of('ABC', 9, 0)).map(x => x.title).join() }; // prettier-ignore
});
check(
  'what happens now starts with the strongest quake of two days and the disaster that began last',
  now5.top[0].mag === 7.4 && /Strongest/.test(now5.top[0].why) && now5.top[1].title === 'GDACS flood0',
  now5.top,
);
check('no source has more than two of the first eight lines, and nothing is lost', now5.most <= 2 && now5.n === now5.all, now5);
check('a source that is alone keeps its order', now5.alone === 'ABC0,ABC1,ABC2,ABC3,ABC4,ABC5,ABC6,ABC7,ABC8', now5.alone);
const cells = await inPage(async m => {
  const b = { getSouth: () => 1.4, getNorth: () => 1.6, getWest: () => 2.4, getEast: () => 2.6 },
    d = await m.LAYERS.cells.view.load(b);
  return { n: d.n, total: d.total, here: d.here([0, 1, 2]), items: Array.from({ length: d.n }, (_, i) => [d.get(i).title, d.get(i).sub, d.get(i).facts.length, d.brief(i).kind]) }; // prettier-ignore
});
check(
  'cells of one network at one spot are one mast with a list, and what was heard twice is left out',
  cells.n === 3 && cells.total === 6 && cells.here === '6 at 3 places' &&
    cells.items[0].slice(0, 2).join() === 'O2 UK,4 phone cells: 3 × 4G, 1 × 2G', // prettier-ignore
  cells,
);
check(
  'networks that share a spot stay apart',
  cells.items.map(x => x[0]).sort().join() === 'O2 UK,O2 UK,Vodafone UK', // prettier-ignore
  cells.items,
);
check(
  'disaster alerts leave out what ended long ago',
  dis[0].join() ===
    'Drought in Colombia, Ecuador,Earthquake in Greece,Flood 1,Flood 3,Flood 35,Flood 4,Forest fires in Brazil,Found-26,Lost-26,Old-26',
  dis[0],
);
const cyclones = await inPage(async m => {
  const d = await m.LAYERS.gdacs.load(),
    i = Array.from({ length: d.n }, (_, k) => d.get(k)).findIndex(x => x.kind === 'Tropical cyclone');
  return { i, paths: d.paths.map(f => [f.properties.i, f.properties.part]), time: d.paths.find(f => f.properties.part === 'time'), part: d.part }; // prettier-ignore
});
check(
  'a tropical storm that goes on has its path, the way ahead and the area it may reach',
  cyclones.i >= 0 &&
    cyclones.paths.every(x => x[0] === cyclones.i) &&
    cyclones.paths.map(x => x[1]).join() === 'past,ahead,time,cone',
  cyclones,
);
check(
  'the expected position stands in the middle of its circle, with its time read as UTC',
  cyclones.time?.geometry.coordinates.join() === '11,21' && cyclones.time.properties.t === Date.UTC(2027, 0, 1, 6),
  cyclones.time,
);
check('a path that did not load is told', /The path of Lost-26 did not load/.test(cyclones.part), cyclones.part);
check('disaster times are read as UTC', Math.abs(dis[1] - (now - 13 * H)) < 2000, (dis[1] - now) / H);
check('the news list has only the serious disasters', dis[2].length === 2 && !dis[2].includes('Green'), dis[2]);

/* pictures of the last days */
const near = (id, lat = 2, lon = 2) =>
    p.evaluate(
      async ([m, id, lat, lon]) => {
        const c = { lat, lng: lon, wrap: () => c },
          d = await m.LAYERS[id].view.load({ getCenter: () => c }, 11, {});
        return JSON.parse(JSON.stringify(d));
      },
      [mods, id, lat, lon],
    ),
  wants = q => q.filter.args.map(a => `${a.args[0].property} ${a.op} ${a.args[1]}`);
{
  const d = await near('fresh'),
    [q] = pics.ask,
    [l] = pics.list;
  check(
    'the newest clear photos are asked for',
    q.collections.join() === 'sentinel-2-l2a' && wants(q).includes('eo:cloud_cover <= 15') && q.sortby[0].direction === 'desc',
    q,
  );
  check(
    'and drawn from close up, with the day they were taken',
    /mosaic\/abc123\/tiles\/.*\{z\}\/\{x\}\/\{y\}@[12]x\?collection=sentinel-2-l2a&/.test(d.tiles[0]) &&
      d.minzoom === 9 &&
      d.text === new Date(now - 72 * H).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) &&
      /Copernicus Sentinel/.test(d.attribution),
    d,
  );
  check('the day is that of a clear photo here', /"lte":15/.test(l.query) && /\[2,2\]/.test(l.intersects) && l.limit === '1', l);
  pics.photos = [];
  check('a place without a clear photo is told', /None in 120 days/.test((await near('fresh', 5)).text));
  pics.photos = null;
  const r = await near('radar', 6);
  check(
    'radar does not mind clouds, and shows without a date if the list fails',
    pics.ask[1].collections.join() === 'sentinel-1-rtc' &&
      !wants(pics.ask[1]).some(w => /cloud/.test(w)) &&
      r.text === 'Date not known',
    [pics.ask[1], r.text],
  );
  await near('fresh', 7);
  check('the map of all pictures is asked for once', pics.ask.length === 2, pics.ask.length);
}

/* country colours */
const pop = await inPage(async m => {
  const v = await m.MEASURES.find(x => x.id === 'SP.POP.TOTL').load();
  return [[...v], v.years];
});
check(
  'World Bank regions and the world are not countries',
  pop[0]
    .map(x => x[0])
    .sort()
    .join() === 'DEU,FRA,XK',
  pop[0],
);
check('a measure says which year it is from', pop[1] === '2024', pop[1]);
check(
  'an answer of the World Bank that a page may not read is asked for in other words',
  (await inPage(async m => (await m.MEASURES.find(x => x.id === 'FP.CPI.TOTL.ZG').load()).size)) === 3,
);
const energy = await inPage(async m => {
  const v = await m.MEASURES.find(x => x.id === 'energy').load();
  return [[...v], v.years];
});
check(
  'energy: every country with a figure, and the real years of the figures',
  JSON.stringify(energy) === '[[["ALB",25.593603],["BES",1.5],["DEU",2789.883]],"2024 to 2025"]',
  energy,
);

const heads = await inPage(async m => {
  const M = id => m.MEASURES.find(x => x.id === id),
    l = async id => [...(await M(id).load())].map(([c, v]) => c + ' ' + M(id).fmt(v)).join('|');
  return {
    energy: await l('energyhead'),
    fled: await l('refohead'),
    names: [M('NY.GDP.PCAP.CD').name, M('NY.GNP.PCAP.PP.CD').name],
  };
});
check('energy for each person is there as well', heads.energy === 'TCD 380 kWh|ISL 210,000 kWh', heads.energy);
check(
  'people who fled are also counted for every 1,000 inhabitants, where both numbers are known',
  heads.fled === 'FRA 15|DEU 0.06',
  heads.fled,
);
check(
  'what a country makes is not called the income of its people',
  /^Economic output.*GDP/.test(heads.names[0]) && /^Income per person/.test(heads.names[1]),
  heads.names,
);

const old = await inPage(async m => {
  const M = m.MEASURES.find(x => x.id === 'VC.IHR.PSRC.P5'),
    v = await M.load();
  return { all: [...v], years: v.years, of: [...v.of], old: ['FRA', 'THA', 'SYR'].map(v.old), gone: [...v.gone], warm: M.warm };
});
check(
  'a figure from long ago is left out, an older one is marked, and each has its year',
  JSON.stringify([old.all, old.years, old.of, old.old, old.gone]) ===
    '[[["FRA",1.3],["THA",4.8]],"2016 to 2024",[["FRA",2024],["THA",2016]],[false,true,false],[["SYR",[2.1,2010]]]]',
  old,
);
check('what is bad has the warm colours', old.warm === true, old.warm);

/* data centres and exchanges */
const houses = () =>
  inPage(async m => {
    const d = await m.LAYERS.dcs.load();
    return {
      part: d.part,
      l: [0, 1, 2].map(i => [d.get(i).kind, d.get(i).facts.find(f => /Exchange/.test(f[0]))?.[1], d.colors[i]]),
    };
  });
let dc = await houses();
check('without the list of exchanges the buildings still stand, and it says so', dc.l.length === 3 && /exchanges did not load/.test(dc.part), dc); // prettier-ignore
noIx = false;
dc = await houses();
check(
  'a building names the exchanges inside, the largest first',
  dc.l[0][1] === 'BIG-IX (900 networks), SMALL-IX (3 networks)' && !dc.l[1][1] && dc.l[0][2] === dc.l[2][2] && dc.l[0][2] !== dc.l[1][2] && !dc.part, // prettier-ignore
  dc,
);

/* rocket launches */
const flights = await inPage(async m => {
  const d = await m.all('launches'),
    { forCase } = await m.load('map/send.js'),
    { launchSort } = await m.load('map/launch.js');
  return {
    l: d.items.map(x => [x.said, x.facts[0][1], x.status, x.loose]),
    kept: (await Promise.all(d.items.map(x => forCase(x, [-52, 5])))).map(x => x.facts.Date),
    order: [['a', '2027-01-31T00:00:00Z', 7], ['b', '2027-01-31T00:00:00Z', 1], ['c', '2027-01-02T00:00:00Z', 5]] // prettier-ignore
      .map(([id, net, k]) => ({ id, net, net_precision: { id: k } }))
      .sort((a, b) => (launchSort(a) < launchSort(b) ? -1 : 1))
      .map(x => x.id)
      .join(''),
  };
});
check(
  'a launch says its date only as exactly as it is known',
  flights.l.map(x => x[0]).join('|').replace(/\d\d:05/, 'TIME') === 'January 2027|29 Jan 2027|January to March 2027|16 Jan 2027, TIME|2027', // prettier-ignore
  flights.l,
);
check(
  'no days are counted until a launch of which only the month is known',
  flights.l.map(x => /\(/.test(x[1])).join() === 'false,true,false,true,false' && flights.l.map(x => x[3]).join() === 'true,false,true,false,true', // prettier-ignore
  flights.l,
);
check(
  'whether the date is fixed is said in plain words',
  flights.l.map(x => x[2]).join('|') === 'Date not known yet|Date not confirmed|Date not known yet|Date fixed|Date not known yet',
  flights.l,
);
check('a case keeps no more of it than that', flights.kept.join('|') === '2027-01|2027-01-29|2027|2027-01-16 14:05 UTC|2027', flights.kept); // prettier-ignore
check('launches with a known day come before those of the same month', flights.order === 'cba', flights.order);

/* aid */
const aid = await inPage(async m => [
  await m.all('ifrc'),
  await m.all('hpc'),
  await Promise.all(['refo', 'refa'].map(async k => [...(await m.MEASURES.find(x => x.id === k).load())])),
]);
const where = await inPage(async m => (await m.aidPlans()).plans.map(p => p.at.join(' and ')));
check(
  "the plans name countries as the rest of the app does, not in the source's own way",
  where.join() === 'Chad and Egypt,Chad,Haiti',
  where,
);
const land = n => aid[0].items.find(x => x.title === n);
check(
  'an appeal stands on the country it is for, not where its office is',
  /Ukraine and impacted.*, filed under Hungary/.test(land('Ukraine')?.text) && !land('Hungary'),
  aid[0].items.map(x => x.title),
);
check(
  'a regional appeal stands in the countries of its emergency',
  /for 2 countries, filed under Lebanon/.test(land('Egypt')?.text) && !!land('Jordan') && !land('Lebanon'),
  land('Egypt'),
);
check(
  'the full answer is asked when the short one names no country',
  ['Uganda', 'Democratic Republic of the Congo'].every(n => /EVD Regional.*for 2 countries$/m.test(land(n)?.text)),
  aid[0].items.map(x => [x.title, x.text]),
);
check('and when it does not come, that is said', /Regional Response.*did not load/.test(land('Panama')?.text), land('Panama'));
check(
  'people who need protection but are not called refugees are counted as well',
  aid[2].every(l => l.find(x => x[0] === 'VEN')[1] === 6459716 && l.find(x => x[0] === 'COL')[1] === 2812242) &&
    aid[2][0].find(x => x[0] === 'UKR')[1] === 5224131 &&
    !aid[2][0].some(x => x[0] === 'AAA'),
  aid[2][0].slice(0, 4),
);
check(
  'Red Cross amounts are in one currency',
  /1\.2M of 3M CHF/.test(land('Kenya').text) && !land('Kenya').text.includes('$'),
  land('Kenya').text,
);
check('an appeal without a country is counted', aid[0].left === 1);
const chad = aid[1].items.find(x => x.title === 'Chad'),
  facts = chad?.facts.map(f => f.join(': ')).join('; ');
check(
  'every aid plan of a country is listed, shared ones too',
  /Sudan emergency.*shared by 2 countries.*Chad plan/.test(facts),
  facts,
);
check('a plan says what has come in, over both years', /Chad plan: \$5M asked for, \$1\.5M received \(30%\)/.test(facts), facts);
check(
  'early in a year the plans of the year before are added',
  aid[1].items.some(x => x.title === 'Haiti') && / and /.test(aid[1].note),
  aid[1].note,
);

/* warnings */
const usa = await inPage(m => m.all('storms'));
check('warnings that only name an area get its outline', usa.n === 3 && usa.left === 1, [usa.n, usa.left]);

const euro = await inPage(async m => {
  const d = await m.LAYERS.warneu.load();
  return { n: d.n, left: d.left, colors: d.fc.features.map(f => f.properties.color), shapes: d.fc.features.map(f => f.geometry.coordinates.length), items: [0, 1].map(d.get) }; // prettier-ignore
});
check(
  'warnings in Europe have the outline of their area, by its code or their own, the strongest on top',
  euro.n === 2 && euro.shapes.join() === '2,1' && euro.colors.join() === '#ffd23d,#ff3d71' && euro.left === 1,
  euro,
);
check(
  'an area says all its warnings in plain words, without those that are over',
  euro.items[1].title === 'Strong wind and 1 more warning' &&
    euro.items[1].facts[1].join().startsWith('Strong wind, red,Now, until') &&
    euro.items[1].facts[2].join().startsWith('High waves or flooding at the coast, yellow,From') &&
    euro.items[1].facts[2].join().endsWith('no end given') &&
    euro.items[0].title === 'Thunderstorms',
  euro.items,
);
const others = await inPage(async m => {
  const d = await m.LAYERS.warnworld.load();
  return { n: d.n, w: d.weight, total: d.total, parts: d.parts.map(p => p.of[0]), item: d.get(0).title, sub: d.get(0).sub, open: d.get(1).facts.map(f => f[0] + ': ' + f[1].textContent) }; // prettier-ignore
});
check(
  'the other countries have a ring with how many warnings are in force, by severity',
  others.n === 2 && others.w[0] === 25 && others.total === 29 && others.parts.join() === '2,0,0,23,0' &&
    others.item === 'China: 25 weather warnings' && /extreme/.test(others.sub), // prettier-ignore
  others,
);
check(
  'a warning without an end still holds',
  others.open.join('; ') === 'Heavy Snow Advisory: 1, severe, no end givenPeak; Frost: 3, moderate, no end given',
  others.open,
);
/* sensors */
const air = await inPage(m => m.all('air'));
check(
  'very dirty air is called hazardous',
  /hazardous/.test(air.items[0]?.sub) && air.items[0].text.includes('average of a full day'),
  air.items[0],
);
const odd = await inPage(async m => {
  const { misfits } = await m.load('map/air.js'),
    town = (n, v) => Array.from({ length: n }, (_, i) => [50.1 + i / 1000, 10.1, v(i)]),
    left = l => [...misfits(l)].map(r => r[2]).join();
  return {
    high: left([...town(20, i => 4 + i / 10), [50.15, 10.15, 480]]),
    low: left([...town(20, i => 22 + i), [50.15, 10.15, 0]]),
    clean: left([...town(20, i => i / 10), [50.15, 10.15, 0]]), // nothing between zeros and ones is no fault
    smog: left([...town(20, i => 8 + i * 6)]), // from one street to the next
    alone: left([[50.1, 10.1, 480], [50.1, 10.11, 3]]), // prettier-ignore
  };
});
check('a sensor that contradicts all around it is left out', odd.high === '480' && odd.low === '0', odd);
check('clean air, smog and a sensor without neighbours stay', !odd.clean && !odd.smog && !odd.alone, odd);
const cityAir = await inPage(m => m.all('cityair'));
check(
  'the air in cities is that of this hour',
  cityAir.items.map(x => x.title).join() === 'Delhi: 180 µg/m³ PM2.5,Quito: 6 µg/m³ PM2.5' &&
    /very unhealthy/.test(cityAir.items[0].sub) && /not|model/.test(cityAir.items[0].text), // prettier-ignore
  cityAir.items,
);
const rest = await inPage(async m => {
  const orig = m.LAYERS;
  const rad = await m.all('rad'),
    mil = await m.all('mil'),
    fires = await m.all('fires'),
    gdelt = await m.all('gdelt'),
    surv = await m.all('surv'),
    plants = await m.all('plants'),
    s = await m.snap('fires');
  return {
    layers: Object.keys(orig).length,
    alike: Object.values(m.LAYERS).flatMap((a, i, l) =>
      l
        .slice(i + 1)
        .filter(b => {
          const at = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)),
            [x, y] = [a.color, b.color].map(c => (c ? at(c) : [NaN]));
          return Math.hypot(...x.map((v, k) => v - y[k])) < 13;
        })
        .map(b => `${a.name} and ${b.name}`),
    ),
    rad: rad.items.map(x => x.sub),
    mil: mil.items.map(x => x.facts.find(f => f[0] === 'Height')[1]),
    fireAges: fires.items.map(x => Date.parse(s.updated) - Date.parse(x.at)),
    kinds: [...new Set(gdelt.items.map(x => x.kind))],
    gdelt: gdelt.items[0],
    survNote: surv.note || '',
    noalpr: !!(await m.snap('surv')).data.noalpr,
    plants: [...new Set(plants.items.map(x => x.facts.find(f => f[0] === 'Data from')?.[1]))],
    plantsNote: plants.note,
  };
});
check(
  'fires shown are from the 24 hours before the copy',
  rest.fireAges.length > 100 && rest.fireAges.every(a => a <= 864e5),
  Math.max(...rest.fireAges) / H,
);
check(
  'news events are not told as facts',
  rest.kinds.length && rest.kinds.every(k => /^(Protest|Possible .+)$/.test(k)) && /not confirmed/.test(rest.gdelt.sub),
  rest.kinds,
);
check('camera totals say so when plate readers are in them', rest.noalpr || /plate readers/.test(rest.survNote), rest.survNote);
check('no two layers look the same', !rest.alike.length, rest.alike);
check(
  'every power plant says whether it is known now or only from an old list',
  rest.plants.length === 2 && rest.plants.some(x => /list from 2021/.test(x)) && rest.plants.some(x => /OpenStreetMap/.test(x)),
  rest.plants,
);
check(
  'the note on power plants counts those only in the old list',
  /only in a list from 2021/.test(rest.plantsNote),
  rest.plantsNote,
);
check(
  'every unit of radiation is shown as measured',
  rest.rad.every(s => /µSv an hour$|counts a minute$/.test(s)),
);

/* aircraft from made-up rows */
const mil = await (async () => {
  const c2 = await context(br, {
      answers: {
        'relay.test': () =>
          J({
            ac: [
              { hex: 'a1', lat: 1, lon: 2, gs: 300 },
              { hex: 'a2', lat: 1, lon: 2, alt_baro: 'ground' },
              { hex: 'a3', lat: 1, lon: 2, alt_baro: 0, track: 90 },
            ],
          }),
      },
    }),
    pg = await c2.newPage();
  await c2.addInitScript(() => localStorage.setItem('hb.relay', JSON.stringify('https://relay.test/')));
  await pg.goto(base + '#/astro');
  const r = await pg.evaluate(async () => {
    const { LAYERS } = await import(new URL('js/map/layers.js', document.baseURI).href),
      d = await LAYERS.mil.load();
    return Array.from({ length: d.n }, (_, i) =>
      d
        .get(i)
        .facts.filter(f => /Height|Heading|Speed/.test(f[0]))
        .map(f => f[1])
        .join(','),
    );
  });
  await c2.close();
  return r;
})();
check('an aircraft with no height sent is not put on the ground', mil[0] === 'Not sent,556 km/h (300 knots),Not sent', mil);
check('an aircraft on the ground is', mil[1]?.startsWith('On the ground'), mil);
const then = await inPage(async m => {
  const d = await m.LAYERS.mil.load();
  return { faded: d.faded, left: d.left, note: d.note, l: Array.from({ length: d.n }, (_, i) => d.get(i)) };
});
check('aircraft from a copy are faded, and those without a position are counted', then.faded && then.left === 43, then);
check(
  'each says when it was there and how far it can be by now',
  /^Was here,.*\d:\d\d.*, 2 h ago$/.test(then.l[0].facts[0].join()) &&
    /up to 8[3-9]0 km away by now: the faded circle/.test(then.l[0].text) &&
    then.l[0].reach > 828 &&
    then.l[0].reach < 838 * (1 + (Date.now() - now) / (1.5 * H)), // it flies on while the test runs
  then.l[0],
);
check('one on the ground stood there', then.l[1].facts[0][0] === 'Stood here' && !then.l[1].reach, then.l[1]);
check(
  'no circle where it says nothing',
  then.l.slice(2).every(x => /anywhere by now/.test(x.text) && !x.reach),
  then.l.slice(2),
);
check(
  'the type stands there in words, an unknown one as it was sent',
  JSON.stringify(then.l.map(x => x.kind)) ===
    JSON.stringify(['Hercules, transport (C30J)', 'Black Hawk or Seahawk, helicopter (H60)', 'XYZ1', 'Type not sent']),
  then.l.map(x => x.kind),
);

/* outages: an answer of our own */
const down = await inPage(async m => [
  (await m.all('outages')).items.map(x => [x.title, x.sub, ...['Lasted', 'Seen in'].map(k => x.facts.find(f => f[0] === k)[1]), x.text.slice(0, 27)]), // prettier-ignore
  (await m.LAYERS.outages.load()).note,
  [...(await m.MEASURES.find(x => x.id === 'ioda').load())].map(x => [x[0], Math.round(x[1] * 10) / 10]),
]);
check(
  'an outage says how deep it was and how much of it lies in the 24 hours',
  JSON.stringify(down[0]) ===
    JSON.stringify([
      ['Iran', 'Very large drop: up to 97% for 6 h', '6 h of these 24 hours', 'Routes announced (BGP)', 'Size is how much was gone at'.slice(0, 27)],
      ['Puerto Rico', 'Drop in background traffic only', '4 h of these 24 hours', 'Background traffic (telescope)', 'Only Google traffic or backg'.slice(0, 27)],
      ['Colombia', 'Drop in Google traffic only', '3 h of these 24 hours', 'Google traffic', 'Only Google traffic or backg'.slice(0, 27)],
    ]), // prettier-ignore
  down[0],
);
check(
  'what many countries lose at one moment is a fault of the measuring: it is left out, and told',
  /^Left out: 24 countries that fell by 1 to 13% together/.test(down[1]),
  down[1],
);
check(
  'colours by outage are how deep it was at the worst moment, and only of drops that can be trusted',
  JSON.stringify(down[2]) === '[["IRN",97],["COM",45]]',
  down[2],
);
check(
  'outage questions carry a mark of this site, so that a cached answer for another site is not used',
  asked.some(u => /ioda/.test(u) && /&for=\w+/.test(u)),
);

/* wind across the date line */
const wind = await inPage(async m => {
  const b = (w, e) => ({
      getWest: () => w,
      getEast: () => e,
      getNorth: () => -10,
      getSouth: () => -25,
      getCenter: () => ({ lat: -17, lng: (w + e) / 2 }),
    }),
    o = { signal: new AbortController().signal };
  const d = await m.LAYERS.wind.view.load(b(170, 187), 5, o);
  await m.LAYERS.wind.view.load(b(170.2, 187.2), 5, o);
  return { n: d.n, east: [...d.lon].filter(x => x < -170).length, lon: [...d.lon] };
});
const gusts = asked.filter(u => /open-meteo.*wind_gusts/.test(u) && /latitude=-\d+\.\d+(%2C|,)/.test(u));
check('wind is asked for on both sides of the date line', wind.east > 0 && wind.lon.every(x => x >= -180 && x <= 180), wind);
check('a small move asks for no wind it already has', gusts.length === 1, gusts.length);

/* wind: each point is one question of a few thousand a day */
const blow = (w, e, s, n) =>
  p.evaluate(
    async ([m, w, e, s, n]) => {
      const b = { getWest: () => w, getEast: () => e, getSouth: () => s, getNorth: () => n };
      try {
        const d = await m.LAYERS.wind.view.load(b, 3, {});
        return { n: d.n, part: d.part, title: d.n && d.get(0).title };
      } catch (e) {
        return { err: e.message };
      }
    },
    [mods, w, e, s, n],
  );
sky.asked.length = 0;
const views = [
  await blow(-20, 44, 30, 62),
  await blow(-20, 44, 30, 62),
  await blow(-4, 28, 38, 54),
  await blow(-180, 180, -80, 80),
];
check(
  'the wind asks for few points, and never twice for one it has',
  sky.asked.length === 3 && sky.asked.every(n => n <= 60) && sky.asked[1] < views[2].n && views[0].n >= 15 && views[0].title === '9 km/h', // prettier-ignore
  [sky.asked, views],
);
sky.full = true;
const spent = [await blow(10, 74, 30, 62), await blow(100.01, 100.02, 10.01, 10.02)];
check(
  'when the day is used up it says so, and what is known stays',
  spent[0].n > 5 && /used up, try again tomorrow/.test(spent[0].part) && /used up, try again tomorrow/.test(spent[1].err),
  spent,
);

/* OpenStreetMap */
const osm = await inPage(async m => {
  const c = t => m.osmCam({ type: 'node', id: 5, lat: 1, lon: 1, tags: t });
  return {
    server: (await m.overpass('x')).server,
    old: c({
      'removed:man_made': 'surveillance',
      'surveillance:type': 'ALPR',
      manufacturer: 'Flock',
      operator: 'City',
      ref: '12',
      end_date: '2025',
    }),
    plan: c({ 'proposed:man_made': 'surveillance', 'proposed:surveillance:type': 'ALPR' }).title,
    gun: c({ man_made: 'surveillance', 'surveillance:type': 'gunshot_detector', manufacturer: 'ShotSpotter' }).title,
    named: c({ man_made: 'surveillance', 'surveillance:type': 'camera', name: 'Flock Condor' }).title,
  };
});
check('a camera that only its name calls Flock is one', osm.named === 'Flock video camera', osm.named);
check(
  'a removed reader says so, with its details',
  /\(removed\)/.test(osm.old.title) &&
    osm.old.facts.some(f => f[0] === 'Until' && f[1] === '2025') &&
    osm.old.facts.some(f => f[1] === '12'),
  osm.old,
);
check('a planned reader says so', /\(planned\)/.test(osm.plan), osm.plan);
check('a detector by somebody else is not called Flock', !/Flock/.test(osm.gun), osm.gun);
check('it is known which server answered', /^[\w.-]+$/.test(osm.server || ''), osm.server);

/* devices out of copies, and what the servers say when the site has none */
{
  const near = async (w, e, s, n) =>
    p.evaluate(
      async ([m, w, e, s, n]) => {
        const said = [],
          b = { getWest: () => w, getEast: () => e, getNorth: () => n, getSouth: () => s },
          d = await m.LAYERS.surv.view.load(b, 14, { signal: new AbortController().signal, say: t => said.push(t) }),
          { get } = d, // on its own, as the list of what is in view uses it
          l = d.rows.map((_, i) => get(i));
        return { n: d.n, l: l.map(x => [x.title, x.run || '', x.id]), dirs: d.dirs, mode: d.mode, said, box: !!d.box };
      },
      [mods, w, e, s, n],
    );
  asked.length = 0;
  const london = await near(-0.2, 0.1, 51.45, 51.6);
  check(
    'cameras near a place come from the files of this site, without asking a busy server',
    london.n === 3 && !asked.length && london.mode === 'copy' && london.box,
    [london, asked],
  );
  check(
    'with who runs them and where they look',
    london.l.some(x => x[1] === 'City of London') && london.dirs.includes(90) && london.l.some(x => x[0] === 'Guard post'),
    london,
  );
  const detail = await inPage(async m => {
    const b = { getWest: () => -0.2, getEast: () => 0.1, getNorth: () => 51.6, getSouth: () => 51.45 },
      d = await m.LAYERS.surv.view.load(b, 14, {}),
      pick = id => d.get(d.rows.findIndex(x => x.id === id));
    return { now: await pick(76).newest(), lost: await pick(77).newest() };
  });
  check(
    'the newest facts of one come from OpenStreetMap when it is picked',
    detail.now.facts.some(f => f[0] === 'Note' && f[1] === 'Seen in May') && detail.now.run === 'New owner',
    detail.now,
  );
  check('and one that is gone since says so', /no longer has this one/.test(detail.lost.sub), detail.lost);

  // the count is there, its files are not: the servers are asked, and a busy one is asked again
  osmDown.left = 2;
  const away = await near(-100, -99.9, 39.95, 40.05);
  check(
    'a busy server is asked again after ten seconds, and it says so',
    away.n === 3 && away.mode === 'live' && away.said.join('|') === 'The server is busy, trying again in 10 seconds|',
    away,
  );
  asked.length = 0;
  const lists = await inPage(async m => {
    const [f, g] = [await m.LAYERS.flockother.load(), await m.LAYERS.gone.load()];
    return { f: f.rows.map((_, i) => f.get(i).title), g: g.rows.map((_, i) => g.get(i)).map(x => `${x.title} ${x.id || ''}`), view: !!m.LAYERS.flockother.view }; // prettier-ignore
  });
  check(
    'other Flock equipment shows for the whole world without a question',
    lists.f.join() === 'Flock video camera,Flock gunshot microphone (Raven)' && !lists.view && !asked.length,
    [lists, asked],
  );
  check('a removed camera is among what is gone', lists.g.includes('Security camera (removed) node/3'), lists.g.slice(-3));
}

/* trains */
const byTitle = (d, t) => d.items.find(x => x.title === t),
  fact = (x, k) => x?.facts.find(f => f[0] === k)?.[1];
{
  const all = await inPage(async m => ({
    ...(await m.all('trains')),
    ...(await m.LAYERS.trains.load()),
    get: 0,
    id: 0,
    rows: 0,
  }));
  check('trains of both railways stand on one map', all.n === 3 && !all.part, [all.n, all.part]);
  const t = byTitle(all, 'Coast Line 1'),
    f = byTitle(all, 'IC 7');
  check(
    'how late a train is comes from its next stop',
    /^Here to There, 45 min late$/.test(t?.sub) && /^Midway, expected \d\d:\d\d on the clock there$/.test(fact(t, 'Next stop')),
    t,
  );
  check(
    'a train without a timetable is not called on time',
    /not known if it is late/.test(byTitle(all, 'Coast Line 4')?.sub) &&
      fact(byTitle(all, 'Coast Line 4'), 'Speed') === 'Not sent',
    byTitle(all, 'Coast Line 4'),
  );
  check(
    'a train that has long been silent is left out and counted, one of them in the words for one',
    all.left === 1 && /^has not .* two hours/.test(all.leftWhy[0]) && /^have not/.test(all.leftWhy[1]),
    [all.left, all.leftWhy],
  );
  check('a Finnish train has its stations and its delay', f?.sub === 'Helsinki to Oulu, 3 min late' && f.run === 'VR', f);
  check(
    'both railways are named on the map itself',
    /Amtraker.*ODC-By.*Fintraffic.*CC BY 4\.0/.test(all.attribution),
    all.attribution,
  );
  net.finland = false;
  const half = await inPage(async m => (m.recheck(), m.all('trains')));
  check(
    'when one source fails the other is shown, and the gap is told',
    half.n === 2 && half.part === 'Trains in Finland did not load',
    half,
  );
  net.america = false;
  const none = await inPage(async m => (m.recheck(), m.all('trains').catch(e => e.message)));
  check('when both fail that is an error, not an empty map', /fault right now/.test(none), none);
}

/* wildfires, rivers in flood, power cuts */
{
  const f = await inPage(async m => ({ ...(await m.all('usfires')), fc: (await m.LAYERS.usfires.load()).fc, get: 0 }));
  check(
    'a wildfire has its name, its size and how far it is contained, the largest first',
    f.items.map(x => `${x.title}: ${x.sub}`).join('; ') ===
      'Big Creek Fire: 40 km², 40% contained; Done Fire: 2 km², 100% contained; Small Fire: 48,562 m², how far it is contained is not said' &&
      fact(f.items[0], 'Cause') === 'Nature, such as lightning' &&
      fact(f.items[2], 'Where') === 'Osage County, Oklahoma',
    f.items.map(x => [x.title, x.sub]),
  );
  check(
    'its colour says how far it is contained',
    f.fc.features.map(x => x.properties.color).join() ===
      (await inPage(m => [1, 2, 0].map(i => m.LAYERS.usfires.key[i][0]).join())),
    f.fc.features.map(x => x.properties.color),
  );
  check('a fire without an outline is counted', f.left === 1, f.left);
  const r = await inPage(m => m.all('rivers')),
    [big, small, street, lake] = r.items;
  check(
    'rivers in flood come with the worst first, in metres or as water that flows by',
    big.title === 'Large River' &&
      fact(big, 'Water flowing by') === '2,549 m³ a second' &&
      small.sub === 'Minor flooding, O’Town' &&
      fact(small, 'Water on the gauge') === '3.05 m' &&
      fact(small, 'Flooding begins at') === '2.74 m' &&
      !fact(small, 'Major from'),
    r.items,
  );
  check(
    'a level that only stands for none is not shown as one, and such a lake is no major flood',
    lake.title === 'Example Lake' &&
      !fact(lake, 'Flooding begins at') &&
      /no real flood level/.test(fact(lake, 'What that means')) &&
      (await inPage(async m => (await m.LAYERS.rivers.load()).colors[3] === m.LAYERS.rivers.key[3][0])),
    lake,
  );
  check('a small level that is meant is shown', fact(street, 'Flooding begins at') === '0.23 m', street);
  const feet = await inPage(async m => {
    const { stage } = await m.load('map/hazards.js'),
      units = await m.load('core/units.js');
    units.setUnits(true);
    const l = [stage('10', 'ft'), stage('', 'ft')];
    units.setUnits(false);
    return l;
  });
  check('or in feet, if that is the choice', feet.join('|') === '10.0 ft|', feet);
  const cuts = () => inPage(async m => (m.recheck(), m.all('cuts')));
  const c = await cuts(),
    at = id => c.items.find(x => x.id === id);
  check(
    'power cuts of three sources stand on one map, those of most customers first',
    c.n === 4 && c.items[0].id === '1' && !c.part && c.left === 2,
    [c.n, c.left, c.part, c.items],
  );
  check(
    'with the reason in words',
    fact(at('1'), 'Reason') === 'A wire came down' && fact(at('2'), 'Reason') === 'Not said' && at('1').sub === 'Kern County, California, Pacific Gas and Electric', // prettier-ignore
    c.items,
  );
  const notes = await inPage(async m => {
    const { cutWhy } = await m.load('map/hazards.js');
    return ['BRKN POLE', 'BRKN UG EQUIPMNT', 'BRKN POLE EQUIPMNT', 'NG CONNECTION', 'THRD PARTY', 'DAMGE UG CABLE', 'POLE FIRE', 'BROKEN POLE', 'REPLCE TXFMR', 'VEH HIT POLE', 'STORM', 'BAD QZX', 'Snow and ice', 'The start time for today’s planned outage has been delayed', 'Unplanned outage', 'Unknown', ''].map(cutWhy); // prettier-ignore
  });
  check(
    'the short notes of the crews are in plain words, and one that nobody knows is called what it is',
    notes.join('|') ===
      'A broken pole|Broken equipment under the ground|Broken equipment on a pole|A bad connection|Caused by somebody outside the power company|A faulty cable under the ground|A pole caught fire|A broken pole|A transformer is being replaced|Vehicle hit pole|Storm|BAD QZX (the company’s own short note)|Snow and ice|Planned work|Unplanned outage|Not known yet|Not said',
    notes,
  );
  check(
    'a planned cut is called one, and has no start that lies ahead',
    at('2').kind === 'Planned power cut' && !fact(at('2'), 'Since'),
    at('2'),
  );
  check(
    'the cuts of one company in one county are added up, and California is not counted twice',
    at('AdaEXAMPLE POWER CO,123').title === 'Power cut, 42 customers' &&
      fact(at('AdaEXAMPLE POWER CO,123'), 'Separate cuts') === '2' &&
      !at('KernEXAMPLE POWER CO,123'),
    c.items,
  );
  check(
    'a time in England is told as the clock there',
    fact(at('U1'), 'Since') === '1 Jun 2026, 05:27 British time' && fact(at('U1'), 'Reason') === 'We are looking at a line.',
    at('U1'),
  );
  net.odinAge = 5 * 864e5;
  const stale = await cuts();
  check(
    'a list that has stood still for days is not shown as now, and that is told',
    stale.n === 3 && /US states other than California are missing.*nothing new since/.test(stale.part),
    [stale.n, stale.part],
  );
  net.california = false;
  const less = await cuts();
  check('a source that does not answer is named', less.n === 1 && /^Did not load: California\./.test(less.part), less.part);
}

/* ships: what the crew typed in as the port they go to */
{
  asked.length = 0;
  const s = await inPage(async m => {
    const d = await m.LAYERS.ships.load(),
      bound = x => x.facts.filter(f => /Bound|Sails|typed/.test(f[0]) && f[1]).map(f => f[1]),
      l = [];
    for (let i = 0; i < d.n; i++) {
      const x = d.get(i),
        then = x.newest && (await x.newest());
      l.push([bound(x), then && bound(then)]);
    }
    return { l, again: bound(d.get(0)), draught: d.get(0).facts.find(f => /Depth/.test(f[0]))[1] };
  });
  check(
    'the code of a port has its name, with what the crew typed beside it',
    JSON.stringify(s.l[0]) === '[["SEVVK"],["Vastervik, Sweden","SEVVK"]]',
    s.l[0],
  );
  check('once the names are there they show at once', s.again[0] === 'Vastervik, Sweden', s.again);
  check(
    'two ports and a canal are read as well',
    s.l[1][0][0] === 'Gdansk, Poland, from Kotka, Finland' &&
      s.l[2][0][0] === 'between Helsinki (Helsingfors), Finland and Vastervik, Sweden' &&
      s.l[5][0][0] === 'Gdansk, Poland, via the Kiel Canal',
    s.l,
  );
  check(
    'plain words stay as they are, also when they look like a code',
    s.l[3][0].join() === 'GAETA' && s.l[4][0].join() === 'FOR ORDERS',
    s.l,
  );
  const says = {
      'EEVAN-FIHEL': 'between Vanasadam, Estonia and Helsinki (Helsingfors), Finland',
      'EEVAN-HELSINKI': 'between Vanasadam, Estonia and Helsinki (Helsingfors)',
      'SEVVK-EEVAN-FIKTK': 'between Vastervik, Sweden and Vanasadam, Estonia and Kotka, Finland',
      'EEVAN><FIKTK><SEVVK': 'between Vanasadam, Estonia and Kotka, Finland and Vastervik, Sweden',
      'RULED-RUSSIA': 'Saint Petersburg, Russia',
      'FIKTK/FIHEL': 'Kotka, Finland and Helsinki (Helsingfors), Finland',
      'FIKTK-FIMAR/LAN': 'Kotka, Finland - FIMAR/LAN',
      'KANTASATAMA - FIKTK': 'KANTASATAMA - Kotka, Finland',
      'FIKTK, ESCORT TUG': 'Kotka, Finland, escort tug',
      'PLGDN FOR ORDERS': 'Gdansk, Poland, for orders',
      'SEVVK VIA FLINT': 'Vastervik, Sweden, via Flint',
      'RULED>>FI KTK': 'Kotka, Finland, from Saint Petersburg, Russia',
      'LAN-KOK-LAN': '',
      'UST-LUGA': '',
    },
    read = await p.evaluate(async l => {
      const { portName } = await import(new URL('js/map/harbours.js', document.baseURI));
      return l.map(portName);
    }, Object.keys(says));
  check(
    'several codes in one destination are all read, and what is no code stays as it was typed',
    JSON.stringify(read) === JSON.stringify(Object.values(says)),
    read,
  );
  check('the list of ports is read once, and only for a ship that is pressed', asked.length === 1, asked);
  check('the depth has a decimal', s.draught === '6.1 m', s.draught);
}

/* ports */
{
  const port = await inPage(async m => {
    const d = await m.LAYERS.ports.load();
    return d.get(0).facts.find(f => /ships/i.test(f[0]));
  });
  check('the ships of a port are counted for a year', /a year/.test(port[0]) && /average since 2019/.test(port[1]), port);
}

/* volcanoes above their normal level, military sites */
{
  const d = await inPage(m => m.all('usvolc'));
  check(
    'a volcano alert is put where the volcano is, in words',
    d.n === 2 && d.items[0].sub === 'Alert level Watch, colour Orange' && /third of four/.test(fact(d.items[0], 'Alert level')),
    d.items,
  );
  check('an alert for a volcano that nobody can place is counted', d.left === 1, d.left);
  check(
    'a mountain under the sea has a depth and no height below nothing',
    d.items.some(x => fact(x, 'Height') === '1,740 m') &&
      d.items.some(x => x.title === 'Ahyi' && fact(x, 'Top under water') === '55 m' && !fact(x, 'Height')),
    d.items,
  );
  net.alerts = 0;
  const calm = await inPage(async m => (m.recheck(), (await m.LAYERS.usvolc.load()).text));
  check('no alert at all is told in words', calm === 'none now', calm);
  const s = await inPage(m => m.all('milsites'));
  check(
    'a military site says whose it is and in which state',
    s.items[0].title === 'National Guard Camp' &&
      s.items[0].sub === 'Army National Guard, Minnesota' &&
      s.items[1].sub === 'US Navy, Guam',
    s.items.map(x => [x.title, x.sub]),
  );
  check('one of an unknown force is still shown', s.items[2].sub === 'US Department of Defense', s.items[2]);
  check('and the list says how old it is', s.asOf === '2025-09-03', s.asOf);
}

/* no-fly zones, airport delays */
{
  const d = await inPage(async m => ({ ...(await m.all('nofly')), ...(await m.LAYERS.nofly.load()), get: 0 }));
  check(
    'a zone is in force only during its times, and gone after them',
    d.items.map(x => x.title + ': ' + x.sub.replace('Flight limits ', '')).join('; ') ===
      'Cincinnati, OH, Area A: in force now; Cincinnati, OH, Area B: that start later; Washington, DC: in force now',
    d.items.map(x => [x.title, x.sub]),
  );
  check(
    'its colour says the same',
    d.fc.features.map(f => f.properties.color).join() ===
      (await inPage(m => [0, 1, 0].map(i => m.LAYERS.nofly.key[i][0]).join())),
    d.fc.features.map(f => f.properties.color),
  );
  check(
    'heights are in feet',
    fact(d.items[0], 'Up to') === '18,000 ft above the sea' && fact(d.items[0], 'From') === 'the ground',
  );
  check('notices without an outline and unread ones are told', d.left === 1 && d.part === '1 notice could not be read', [
    d.left,
    d.part,
  ]);
  const a = await inPage(async m => ({ ...(await m.all('delays')), ...(await m.LAYERS.delays.load()), get: 0 }));
  check(
    'an airport delay comes with its reason in plain words, the worst first',
    a.n === 1 &&
      a.items[0].sub === 'Flights to here leave late' &&
      fact(a.items[0], 'Reason') === 'Low clouds or fog (“low ceilings”)',
    a.items,
  );
  check('a closure that is over is not shown', !a.items.some(x => /Over/.test(x.title)));
  check('an airport without a known place is named', a.left === 1 && /QQQ/.test(a.leftWhy), a.leftWhy);
}

/* radio stations */
{
  const near = (opts = {}) =>
    p.evaluate(
      async ([m, { twice }]) => {
        const c = { lat: 47, lng: 2, wrap: () => c },
          b = { getCenter: () => c, getSouth: () => 45, getNorth: () => 49, getWest: () => -1, getEast: () => 5 },
          { stationsHere } = await m.load('map/radio.js'),
          ask = signal => stationsHere(b, 7.5, { signal });
        const stop = new AbortController(),
          first = twice && ask(stop.signal).catch(e => e.name);
        stop.abort();
        try {
          const d = await ask(new AbortController().signal);
          return {
            first: await first,
            n: d.n,
            cut: d.cut,
            note: d.note,
            same: Array.from({ length: d.n }, (_, i) => d.same(i).join()),
            colors: d.colors,
            nearer: Array.from({ length: Math.min(d.n, 9) }, (_, i) => m.nearness('radio', d, i)),
            items: JSON.parse(JSON.stringify(Array.from({ length: Math.min(d.n, 9) }, (_, i) => d.get(i)))),
          };
        } catch (e) {
          return { error: e.message };
        }
      },
      [mods, opts],
    );
  net.first = false;
  net.radio = [
    station('a', 48.85, 2.35),
    station('b', 48.85, 2.35),
    station('c', 46.6034, 1.8883),
    station('d', 48, 2, { url_resolved: 'http://d.test/live' }),
    station('e', 48, 2, { codec: 'AAC,H.264' }),
    station('f', 48, 9),
  ];
  const d = await near();
  check(
    'when a radio server is silent the next one is asked',
    d.n === 3 && net.asked.length === 2 && !/evil/.test(net.asked.join()),
    [d, net.asked],
  );
  const q = new URL(net.asked[0]).searchParams;
  check(
    'the stations around the middle of the view are asked for, no more than can be shown',
    q.get('geo_lat') === '47.0000' && +q.get('geo_distance') > 3e5 && +q.get('geo_distance') < 6e5 && q.get('limit') === '1501',
    [...q],
  );
  check('stations at one spot are found together', d.same.join(' ') === '0,1 0,1 2', d.same);
  check(
    'one whose place nobody knows says so',
    d.colors[2] !== d.colors[0] &&
      /nobody wrote down/.test(d.items[2].facts[0][1]) &&
      /^1 of these/.test(d.note) &&
      !d.items[0].facts[0][1],
    d.note,
  );
  check(
    'its tags are words for people',
    fact(d.items[0], 'Kind') === 'News, talk' && fact(d.items[0], 'Language') === 'French' && d.items[0].sub === 'France',
    d.items[0].facts,
  );
  check('“Go closer” goes two steps from one that stands in the middle of a country', d.nearer.join() === '12,12,0', d.nearer);
  net.first = true;
  net.radio = Array.from({ length: 1501 }, (_, i) => station('s' + i, 46 + i / 1e3, 2));
  const many = await inPage(m => m.recheck()).then(() => near({ twice: true }));
  check('more stations than can be shown is told', many.n === 1500 && many.cut, [many.n, many.cut]);
  check('a question that was stopped can be asked again at once', many.first === 'AbortError' && !many.error, many.error);
  const far = await inPage(m => m.all('radio'));
  check(
    'from far away there is one number for each square',
    far.n === 2 && far.items[0].title === '3 radio stations',
    far.items[0],
  );
  check(
    'a square says how many of its stations stand there only for a whole country',
    (await inPage(async m => (await m.LAYERS.radio.load()).parts.map(x => x.of.join()).join('|'))) === '3,2|0,10',
  );
}

/* street photos: the tiles of the source are the only list there is */
{
  const d = await inPage(async m => {
    const d = await m.LAYERS.photos.view.load(),
      f = (type, coordinates, properties) => d.take({ geometry: { type, coordinates }, properties });
    const [a, b, c] = [
      f('Point', [2, 48], { id: 'aaa', type: 'flat', ts: '2025-06-01 07:42:17.9+00', heading: 90, model: 'Phone' }),
      f('Point', [2, 48], { id: 'bbb', type: 'equirectangular', ts: '2025-06-01 07:42:17.9+00', heading: 90 }),
      f('LineString', [[2, 48]], { id: 'ccc', type: 'flat', date: '2025-06-01' }),
    ];
    return JSON.parse(JSON.stringify({ d, at: [d.spot(a), d.spot(c)], x: [a, b, c].map(d.get) }));
  });
  check(
    'photos are drawn from the tiles of Panoramax, with its name on the map',
    /panoramax/.test(d.d.tiles[0]) && /Panoramax/.test(d.d.attribution),
    d.d,
  );
  check(
    'a photo has its day, its direction and its own page',
    /1 Jun 2025/.test(d.x[0].sub) && /90°/.test(fact(d.x[0], 'Looks towards')) && /pic=aaa/.test(d.x[0].links[0][1]),
    d.x[0],
  );
  check('a 360° photo looks in no one direction', d.x[1].title === '360° photo' && !fact(d.x[1], 'Looks towards'), d.x[1]);
  check(
    'a street with photos asks to come closer',
    /closer/.test(d.x[2].text) && d.at[1] === null && d.at[0].join() === '2,48',
    d.x[2],
  );
}

/* the war in Ukraine, GPS interference */
{
  const d = await inPage(async m => ({ ...(await m.all('front')), ...(await m.LAYERS.front.load()), get: 0 }));
  check(
    'the front line: known kinds of area only, in the colours of the key',
    d.n === 2 &&
      d.items.map(x => x.title).join() === 'Occupied since February 2022,Taken back by Ukraine' &&
      d.fc.features.map(f => f.properties.color).join() === (await inPage(m => [0, 3].map(i => m.LAYERS.front.key[i][0]).join())),
    d.items,
  );
  check('it is credited on the map and dated', /DeepStateMap\.live/.test(d.attribution) && d.asOf === '2026-12-27', [
    d.attribution,
    d.asOf,
  ]);
  const g = await inPage(async m => ({ ...(await m.all('gps')), ...(await m.LAYERS.gps.load()), get: 0 }));
  check(
    'GPS interference is counted like GPSJam does',
    g.items.map(x => x.title.slice(0, 3)).join() === '19%,3% ' &&
      g.fc.features.map(f => f.properties.color).join() === (await inPage(m => m.LAYERS.gps.key.map(k => k[0]).join())),
    g.items.map(x => x.title),
  );
  const h = (await inPage(m => m.all('harm'))).items[0];
  check(
    'an incident warns of graphic sources',
    /graphic pictures/.test(h.text) && h.links[0].join() === 'Graphic: a.example,https://www.a.example/1',
    h,
  );
}
check(
  'a long list of countries is cut short in the title',
  (await inPage(m => ['Drought in A, B, C, D, E', 'Flood in A, B', 'Tropical Cyclone X-26'].map(m.fewPlaces).join(';'))) ===
    'Drought in A, B and 3 more countries;Flood in A, B;Tropical Cyclone X-26',
);

/* names and colours */
const names = await inPage(m => [
  ['Flock', 'Flock Group Inc.', 'Motorola', 'unknown', 'ACME Ltd.', 'Raytheon', ''].map(m.maker),
  m.countNames([{ a: 'City Police' }, { a: 'CITY POLICE' }, { a: 'City Police' }, { a: 'Other' }], r => r.a),
  Object.values(m.LAYERS).map(l => l.color.toLowerCase()),
  Object.values(m.LAYERS)
    .filter(
      l =>
        /^(air|cityair|drought|storms|warneu|warnworld|gdacs|gdelt|trains|usvolc|usfires|rivers|cuts|milsites|nofly|delays|radio|photos|rain|himawari|radar|fires|aurora)$/.test(
          l.id,
        ) && !l.key,
    )
    .map(l => l.id),
  Object.values(m.LAYERS)
    .filter(
      l =>
        /goes|himawari|meteosat|outages|launches|aurora|ships|trains|usvolc|usfires|rivers|cuts|warn|cityair/.test(l.id) &&
        !l.every,
    )
    .map(l => l.id),
]);
check(
  'one spelling for each maker',
  names[0].join() === 'Flock Safety,Flock Safety,Motorola Solutions,,ACME,RTX (Raytheon),',
  names[0],
);
const typed = await inPage(m => {
  const d = {
    brand: ['Flock', 'Somebody is silly', 'Newcam', 'Axis', ''],
    op: [
      'Henrico County Police Division',
      'Henrico County Police Department',
      'Polk County Sheriff’s Office',
      'Polk County Sheriff',
    ],
    rows: [0, 1, 2, 2, 2, 3, 4].map(b => [1, 2, -1, b, 0]),
  };
  return {
    made: m.makersOf(d),
    one: m.reader(d, d.rows[1]).facts.find(f => f[0] === 'Made by')[1],
    osm: m.osmCam({ type: 'node', id: 1, tags: { man_made: 'surveillance', manufacturer: 'Somebody is silly' } }),
    run: m.countNames([0, 0, 1, 2, 3], i => d.op[i], '', m.runKey),
    last: m.countNames(['Other', 'Other', 'Axis'], x => x),
  };
});
check('a maker that one person typed in is not shown as one', typed.made.join() === 'Flock Safety,Other,Newcam,Axis Communications,', typed.made); // prettier-ignore
check('nor on the card of its reader or camera', typed.one === 'Other' && !/silly/.test(JSON.stringify(typed.osm)), typed);
check('one force under several names is counted once', JSON.stringify(typed.run) === '[["Henrico County Police Division",3],["Polk County Sheriff’s Office",2]]', typed.run); // prettier-ignore
check('all others come last', typed.last.map(x => x[0]).join() === 'Axis,Other', typed.last);
const bots = await inPage(m => m.all('c2'));
check(
  'a server seen online long ago is not called online',
  bots.items.map(x => x.sub).sort().join('|') === '1 control server, 1 online|2 control servers, last seen online 12 Mar 2026' && !/\(online/.test(bots.items.map(x => x.text).join()), // prettier-ignore
  bots.items,
);
check('operators are counted whatever their capitals', JSON.stringify(names[1]) === '[["City Police",3],["Other",1]]', names[1]);
check(
  'no two layers share a colour',
  new Set(names[2]).size === names[2].length,
  names[2].filter((c, i, a) => a.indexOf(c) !== i),
);
check('layers coloured by value have a key', !names[3].length, names[3]);
check('live layers are refreshed', !names[4].length, names[4]);

/* small sums */
const sums = await p.evaluate(async () => {
  const at = n => import(new URL('js/map/' + n, document.baseURI).href),
    [m, b] = [await at('measure.js'), await at('boards.js')];
  return {
    area: m.areaOf([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]),
    line: m.areaOf([
      [179, 0],
      [-179, 0],
      [-179, 1],
      [179, 1],
    ]),
    north: m.heading([10, 50], [10, 51]),
    west: m.heading([10, 0], [9, 0]),
    v4: b.v4size(['10.0.0.0/8', '10.1.0.0/16', '11.0.0.0/24', '11.0.0.0/24']),
  };
});
check('the area of one degree square at the equator', Math.abs(sums.area - 12308.78) < 0.01, sums.area);
check('an area across the date line', Math.abs(sums.line - 2 * sums.area) < 20, sums.line);
check('directions', Math.round(sums.north) === 0 && Math.round(sums.west) === 270, sums);
check('address blocks inside others count once', sums.v4 === 2 ** 24 + 256, sums.v4);

/* how near “Go closer” leads: never down to a street from the middle of a country */
const nearby = await p.evaluate(async m => {
  const geo = await m.load('core/geo.js'),
    lands = await geo.countries(),
    b = { getWest: () => -20, getEast: () => 44, getNorth: () => 62, getSouth: () => 30, getCenter: () => ({ lat: 47, lng: 12 }) },
    r = { bad: [], lands: {}, dots: [], silent: Object.entries(m.LAYERS).filter(([, l]) => l.zoomTo == null).map(x => x[0]) }; // prettier-ignore
  for (const [id, l] of Object.entries(m.LAYERS))
    for (const load of [l.load && (() => l.load()), l.view && (() => l.view.load(b, Math.max(5, l.view.from || 0), {}))]) {
      const d = await load?.().catch(() => null); // some have no made-up answer here
      if (d?.type !== 'points') continue;
      r.dots.push(id);
      for (let i = 0; i < d.n; i++) {
        const c = lands.find(c => Math.abs(c.y - d.lat[i]) < 1e-4 && Math.abs(c.x - d.lon[i]) < 1e-4);
        if (!c) continue;
        r.lands[id] = (r.lands[id] || 0) + 1;
        const near = m.nearness(id, d, i);
        if (near > 0) r.bad.push(`${id}: ${d.get(i).title} in the middle of ${c.name} goes to ${near}`);
      }
    }
  const grid = (lat, lon, id = 'air') => m.nearness(id, { type: 'points', lat: [lat], lon: [lon], get: () => ({}) }, 0);
  r.coarse = [grid(52, 13), grid(52.5, 13), grid(52.5, 13.4), grid(52.521, 13.4), grid(52, 13, 'quakes'), grid(61, 0, 'aurora')];
  r.fixed = ['warnworld', 'aurora', 'wind', 'outages', 'censor', 'who', 'ifrc', 'gdelt', 'ransom'].map(id => m.LAYERS[id].zoomTo);
  r.towns = ['town', 'county', undefined].map(k => m.placedIn([0, 0, 0, 0, 0, 0, 0, 0, 0, k]).zoomTo);
  return r;
}, mods);
check('nothing that stands in the middle of a country sends one down to a street', !nearby.bad.length, nearby.bad.slice(0, 20));
check(
  'which was really looked at: several layers put things there',
  nearby.lands.warnworld > 0 && Object.keys(nearby.lands).length >= 4,
  nearby.lands,
);
check(
  'layers that only know the country, and grids, go two steps',
  nearby.fixed.every(z => z === 0),
  nearby.fixed,
);
check(
  'a position in whole degrees or tenths of one is not taken for a street',
  nearby.coarse.join() === '9,11,11,15,9,0',
  nearby.coarse,
);
check('police technology stands in the middle of its town or county', nearby.towns.join() === '11,9,11', nearby.towns);
// A new layer has to say how near one can go. One whose things stand exactly where they are, in a street, is added here instead.
const EXACT = 'photos flockother gone dcs air rad rivers harm'.split(' '),
  // each of their things says it itself, as some stand in a street and others in a square, a town, a park or a county
  EACH = 'mycase surv alpr cams views cells flock p_alprp p_face p_stingray p_drone p_bwc p_gun p_rtcc p_fusionc p_reg p_predict p_video p_search crime crimelive'.split(' '), // prettier-ignore
  // lines, areas and pictures: two steps
  DRAWN = 'cables viirs goese goesw himawari meteosat night fresh radar nofly drought usfires storms warneu rain front gps'.split(' '); // prettier-ignore
check(
  'every layer says how exact its positions are, or is known to be exact',
  nearby.silent.join() === nearby.silent.filter(id => [...EXACT, ...EACH, ...DRAWN].includes(id)).join(),
  nearby.silent.filter(id => ![...EXACT, ...EACH, ...DRAWN].includes(id)),
);
check('and what is drawn as a line, an area or a picture is no dot', !DRAWN.some(id => nearby.dots.includes(id)), nearby.dots);

check('no errors on the page', !errs.length, errs);
await br.close();
close();
done();
