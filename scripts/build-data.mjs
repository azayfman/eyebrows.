// Fetches the public sources a browser is not allowed to read directly (no CORS)
// and writes compact JSON files into data/. Runs on a schedule in GitHub Actions (.github/workflows/pages.yml).
//
//   node scripts/build-data.mjs                  every job that is due
//   node scripts/build-data.mjs fires volcanoes  only these jobs, due or not
//   node scripts/build-data.mjs --group=fast     only jobs of one group
//   node scripts/build-data.mjs --force          every job, due or not
//   --fresh=fires,news   treat these as due as well (or "all")
//   --stored=folder      first take over newer copies kept there from earlier runs
//   --limit=25           stop after 25 minutes; what is not ready keeps its older copy
//
// A job that fails leaves the previous file in place; data/manifest.json records it.
//
// What belongs in the repository: one copy of every file, so that a fresh clone and the tests work without a connection.
// They are starting copies, not a history. The hourly copies live in the cache of the workflow and are never committed.
// Commit a file again only when its shape changes (raise `v`) or its content was wrong. The cell-tower tiles are never committed.
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DAY,
  HOUR,
  csv,
  csvObjects,
  cut,
  get,
  inParts,
  items,
  overpass,
  placed,
  plain,
  portwatch,
  r,
  settle,
  sleep,
  table,
  tag,
  unzipFirst,
} from './helpers.mjs';
import { KINDS, eventRows } from './events.mjs';
import { SATELLITES, hotSpots, mergeSpots } from './fires.mjs';
import { FEEDS, newsItems, newsList } from './news.mjs';
import { countryFinder, fromOSM, fromWRI, mergePlants } from './plants.mjs';
import { GONE, PLANNED, details, lifeRow, plateGrid, plateRow, speller } from './plates.mjs';
import { runJobs, takeStored, tellActions, tooFew } from './runner.mjs';
import { townFinder } from './towns.mjs';
export { tooFew };

/** The countries as the job "countries" last wrote them: the repository always holds a copy. */
const borders = async out => JSON.parse(await fs.readFile(path.join(out, 'countries.json'), 'utf8')).data;

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data');

/* Sanctions rows: [list, name, type, programme, other names, record number, identifiers, details] */
const blankZ = s => ((s || '').trim() === '-0-' ? '' : (s || '').trim());
/** Pulls the numbers and addresses people search for out of the free-text remarks of the US list. */
export function identifiers(remarks) {
  const out = [],
    add = (re, f) => {
      for (const m of remarks.matchAll(re)) out.push(f(m));
    };
  add(/\bIMO\s*:?\s*(\d{7})\b/gi, m => 'IMO ' + m[1]);
  add(/\bMMSI\)?\s*:?\s*(\d{9})\b/gi, m => 'MMSI ' + m[1]);
  add(/Digital Currency Address\s*-\s*(\w+)\s+([A-Za-z0-9:]{20,})/g, m => `${m[1]} ${m[2]}`);
  add(/Email Address\s+([^\s;,]+@[^\s;,]+)/gi, m => 'Email ' + m[1].replace(/\.$/, '').toLowerCase());
  add(/(?:Website|a\.k\.a\. website)\s+(?:https?:\/\/)?(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})/gi, m => 'Site ' + m[1].toLowerCase());
  add(/Aircraft Tail Number\s+([A-Z0-9-]{3,10})/gi, m => 'Tail ' + m[1].toUpperCase());
  add(/Aircraft Mode S Transponder Code\s+([0-9A-F]{6})/gi, m => 'Mode S ' + m[1].toUpperCase());
  add(/Phone Number\s+([+\d][\d\s().-]{6,20}\d)/gi, m => 'Phone ' + m[1].replace(/\D/g, ''));
  return [...new Set(out)];
}
export function usSanctions(sdn, alt, more = '', list = 'US') {
  const group = (rows, i) => {
    const m = new Map();
    for (const a of rows)
      if (blankZ(a[i])) {
        const k = a[0].trim();
        (m.get(k) || m.set(k, []).get(k)).push(a[i]);
      }
    return m;
  };
  const aka = group(csv(alt), 3),
    rest = group(csv(more), 1); // carries on mid-word from where the main file stops
  return csv(sdn)
    .filter(x => x.length > 5 && blankZ(x[1]))
    .map(x => {
      const id = x[0].trim(),
        remarks = (blankZ(x[11]) && x[11]) + (rest.get(id) || []).join(''),
        call = blankZ(x[5]),
        ids = identifiers(remarks),
        former = [...remarks.matchAll(/\b[afn]\.k\.a\.? '([^']+)'/g)].map(m => m[1]);
      if (call) ids.push('Call sign ' + call);
      const details = remarks
        .split(';')
        .map(t => t.trim())
        .filter(t => /^(DOB|POB|nationality|citizen|Gender)\b/i.test(t))
        .slice(0, 4)
        .join('; ')
        .slice(0, 160);
      return [
        list,
        blankZ(x[1]),
        blankZ(x[2]) || 'entity',
        blankZ(x[3]).replace(/\]\s*\[/g, ', '),
        [...new Set([...(aka.get(id) || []).map(blankZ), ...former])],
        id,
        ids,
        details,
      ];
    });
}
// "GB" would be read as Great Britain
const UN_LISTS = {
  GB: 'Guinea-Bissau',
  DRC: 'DR Congo',
  CAR: 'Central African Republic',
  DPRK: 'North Korea',
  SouthSudan: 'South Sudan',
};
export function unSanctions(xml) {
  const rows = [];
  for (const [re, kind] of [
    [/<INDIVIDUAL>[\s\S]*?<\/INDIVIDUAL>/g, 'individual'],
    [/<ENTITY>[\s\S]*?<\/ENTITY>/g, 'entity'],
  ])
    for (const b of xml.match(re) || []) {
      const name = ['FIRST_NAME', 'SECOND_NAME', 'THIRD_NAME', 'FOURTH_NAME']
        .map(k => tag(b, k))
        .filter(Boolean)
        .join(' ');
      if (!name) continue;
      const born = [...b.matchAll(/<INDIVIDUAL_DATE_OF_BIRTH>([\s\S]*?)<\/INDIVIDUAL_DATE_OF_BIRTH>/g)]
          .map(m => tag(m[1], 'DATE') || tag(m[1], 'YEAR') || tag(m[1], 'FROM_YEAR'))
          .filter(Boolean),
        nat = tag((b.match(/<NATIONALITY>[\s\S]*?<\/NATIONALITY>/) || [''])[0], 'VALUE');
      rows.push([
        'UN',
        name,
        kind,
        UN_LISTS[tag(b, 'UN_LIST_TYPE')] || tag(b, 'UN_LIST_TYPE'),
        [...new Set((b.match(/<ALIAS_NAME>([\s\S]*?)<\/ALIAS_NAME>/g) || []).map(plain).filter(Boolean))],
        tag(b, 'REFERENCE_NUMBER'),
        identifiers(plain(b)),
        [born.length && 'DOB ' + born.slice(0, 3).join(', '), nat && 'nationality ' + nat]
          .filter(Boolean)
          .join('; ')
          .slice(0, 160),
      ]);
    }
  return rows;
}

/* ---------- jobs ---------- */
export const jobs = {
  /* -- reference data that hardly changes -- */
  countries: {
    group: 'static',
    every: 365 * DAY,
    source: 'Natural Earth',
    url: 'https://www.naturalearthdata.com/',
    min: 200,
    keep: 0.95,
    async run({ extra }) {
      extra.note =
        'Borders show who controls a place, not who claims it. Population figures are estimates, most of them from 2019.';
      const g = await get(
        'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson',
      );
      const round = c => (typeof c[0] === 'number' ? [r(c[0], 2), r(c[1], 2)] : c.map(round));
      const thin = ring => ring.filter((p, i) => !i || p[0] !== ring[i - 1][0] || p[1] !== ring[i - 1][1]);
      return g.features.map(f => {
        const p = f.properties,
          geo = f.geometry;
        const co = round(geo.coordinates);
        const clean = geo.type === 'Polygon' ? co.map(thin) : co.map(x => x.map(thin));
        return {
          n: p.NAME_LONG,
          a2: p.ISO_A2_EH,
          a3: p.ISO_A3_EH,
          c: p.CONTINENT,
          pop: p.POP_EST,
          x: r(p.LABEL_X, 2),
          y: r(p.LABEL_Y, 2),
          t: geo.type,
          g: clean,
        };
      });
    },
  },
  states: {
    group: 'static',
    every: 365 * DAY,
    source: 'PublicaMundi / US Census',
    url: 'https://github.com/PublicaMundi/MappingAPI',
    min: 50,
    keep: 0.95,
    async run() {
      const g = await get('https://raw.githubusercontent.com/PublicaMundi/MappingAPI/master/data/geojson/us-states.json');
      const round = c => (typeof c[0] === 'number' ? [r(c[0], 2), r(c[1], 2)] : c.map(round));
      return g.features.map(f => ({ n: f.properties.name, t: f.geometry.type, g: round(f.geometry.coordinates) }));
    },
  },
  cities: {
    group: 'static',
    every: 90 * DAY,
    source: 'GeoNames',
    url: 'https://www.geonames.org/',
    min: 25000,
    keep: 0.9,
    async run() {
      const t = unzipFirst(await get('https://download.geonames.org/export/dump/cities15000.zip', { as: 'buffer' })).toString(
        'utf8',
      );
      return t
        .split('\n')
        .filter(Boolean)
        .map(l => l.split('\t'))
        .map(c => [c[1], c[8], c[8] === 'US' ? c[10] : '', r(c[4], 3), r(c[5], 3), r(c[14], 0) || 0])
        .filter(c => placed(c[3], c[4]))
        .sort((a, b) => b[5] - a[5]);
    },
  },
  ports: {
    group: 'static',
    every: 30 * DAY,
    source: 'IMF PortWatch',
    url: 'https://portwatch.imf.org/',
    min: 1200,
    v: 2,
    async run({ extra, out }) {
      const iso2 = Object.fromEntries((await borders(out)).map(c => [c.a3, c.a2]));
      const rows = (await portwatch('PortWatch_ports_database', 'portname,ISO3,lat,lon,vessel_count_total,LOCODE'))
        .map(x => {
          const ships = x.vessel_count_total || 0,
            code = (x.LOCODE || '').replace(/\s/g, '');
          return [
            plain(x.portname),
            r(x.lat),
            r(x.lon),
            // four sizes by the ships counted: about the busiest tenth, quarter, half, and the rest
            ships >= 2500 ? 1 : ships >= 1000 ? 2 : ships >= 300 ? 3 : 4,
            iso2[x.ISO3] || code.slice(0, 2), // the UN code of a port starts with its country
            '',
            code,
            ships,
          ];
        })
        .filter(x => x[0] && placed(x[1], x[2]));
      extra.note = 'Ports with regular calls by large ships, counted from their radio signals. Small harbours are missing.';
      const seen = new Set();
      return rows.sort((a, b) => b[7] - a[7]).filter(x => !seen.has(x[0] + x[4]) && seen.add(x[0] + x[4]));
    },
  },
  airports: {
    group: 'static',
    every: 30 * DAY,
    source: 'OurAirports',
    url: 'https://ourairports.com/',
    min: 2500,
    keep: 0.85,
    async run() {
      const a = csvObjects(await get('https://davidmegginson.github.io/ourairports-data/airports.csv', { as: 'text' }));
      return (
        a
          .filter(x => x.type === 'large_airport' || (x.type === 'medium_airport' && x.scheduled_service === 'yes'))
          // the volunteers' list also holds jokes and doubles: "North Pole Santa Airport", "(Duplicate) Edmonton"
          .filter(x => !/duplicate|santa airport|\bclosed\b/i.test(x.name) && Math.abs(+x.latitude_deg) < 89.9)
          .map(x => [
            x.name,
            r(x.latitude_deg),
            r(x.longitude_deg),
            x.iata_code,
            x.gps_code || x.ident,
            x.iso_country,
            x.municipality,
            x.type[0],
          ])
          .filter(x => placed(x[1], x[2]))
      );
    },
  },
  plants: {
    group: 'static',
    every: 30 * DAY,
    source: 'OpenStreetMap; WRI Global Power Plant Database (2021)',
    url: 'https://wiki.openstreetmap.org/wiki/Tag:power=plant',
    min: 6000,
    limit: 20 * 60e3,
    v: 2,
    async run({ prev, extra, out }) {
      const big = '["power"="plant"]["plant:output:electricity"~"^ *([1-9][0-9]{2,}([.,][0-9]+)? *MW|[0-9][0-9., ]* *[GM]W)",i]',
        gone = ['disused', 'abandoned', 'demolished', 'removed', 'was', 'razed', 'destroyed', 'decommissioned'];
      // strips from pole to pole, one after the other, because one question for all plants is too much for the free servers
      const live = [],
        late = [];
      let rounds = 4;
      for (const [name, west, east] of [
        ['Western North America', -180, -100],
        ['Central and eastern North America', -100, -75],
        ['Eastern South America', -75, -30],
        ['Western Europe and West Africa', -30, 8],
        ['Central Europe and Africa', 8, 30],
        ['Eastern Europe, East Africa and the Middle East', 30, 65],
        ['South and Central Asia', 65, 100],
        ['China and South-East Asia', 100, 118],
        ['East Asia and Oceania', 118, 180],
      ])
        try {
          const q = `[out:json][timeout:60][maxsize:128000000][bbox:-60,${west},80,${east}];nwr${big};out tags center qt;`,
            l = (await overpass(q, { rounds })).map(fromOSM).filter(Boolean);
          if (l.length < 100) throw new Error(`only ${l.length} plants in ${name}`);
          live.push(...l);
        } catch (e) {
          // the rows of the older copy for this strip, without those that came from the old list
          const old = (prev?.data.rows || []).filter(x => !x[7] && x[2] >= west && x[2] < east);
          if (!old.length) throw e;
          late.push(name);
          rounds = 1; // the others will hardly fare better, so ask once only
          live.push(
            ...old.map(x => ({ name: x[0], la: x[1], lo: x[2], mw: x[3], fuel: prev.data.fuel[x[4]], cc: x[5], owner: x[6] })),
          );
        }
      const closed = (
        await overpass(
          `[out:json][timeout:60][maxsize:128000000];(${gone.map(k => `nwr["${k}:power"="plant"];`).join('')});out tags center qt;`,
        )
      )
        .map(e => ({ la: e.lat ?? e.center?.lat, lo: e.lon ?? e.center?.lon }))
        .filter(p => placed(p.la, p.lo));
      const wri = csvObjects(
        await get(
          'https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv',
          { as: 'text', timeout: 90e3 },
        ),
      )
        .map(fromWRI)
        .filter(Boolean);
      const countries = await borders(out),
        data = mergePlants(live, closed, wri, countryFinder(countries)),
        old = data.rows.filter(x => x[7]).length;
      if (late.length) extra.late = late;
      extra.note = `${data.rows.length - old} plants are from OpenStreetMap as it is now. The other ${old} are only in a list from 2021, so some of them may have closed.`;
      return data;
    },
  },
  sky: {
    group: 'static',
    every: 365 * DAY,
    source: 'd3-celestial (HYG / Hipparcos)',
    url: 'https://github.com/ofrohn/d3-celestial',
    async run() {
      const base = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/';
      const [s, n, l, c, m] = await Promise.all(
        ['stars.6.json', 'starnames.json', 'constellations.lines.json', 'constellations.json', 'messier.json'].map(f =>
          get(base + f),
        ),
      );
      return {
        stars: s.features.map(f => {
          const k = n[f.id] || {};
          const o = [r(f.geometry.coordinates[0], 2), r(f.geometry.coordinates[1], 2), f.properties.mag, r(f.properties.bv, 1)];
          if (k.name) o.push(k.name, k.c);
          return o;
        }),
        lines: l.features.map(f => ({ id: f.id, g: f.geometry.coordinates.map(a => a.map(p => [r(p[0], 1), r(p[1], 1)])) })),
        names: c.features.map(f => [
          f.id,
          f.properties.en || f.properties.name,
          r(f.geometry.coordinates[0], 1),
          r(f.geometry.coordinates[1], 1),
          +f.properties.rank,
        ]),
        messier: m.features.map(f => [
          f.id,
          f.properties.desig,
          f.properties.alt,
          f.properties.type,
          f.properties.mag,
          f.properties.dim,
          r(f.geometry.coordinates[0], 3),
          r(f.geometry.coordinates[1], 3),
        ]),
      };
    },
  },

  /* -- surveillance -- */
  alpr: {
    group: 'daily',
    every: DAY,
    source: 'DeFlock / OpenStreetMap',
    url: 'https://deflock.me/',
    min: 100000,
    keep: 0.85,
    limit: 15 * 60e3,
    async run({ prev, extra }) {
      const idx = await get('https://cdn.deflock.me/regions/index.json'),
        found = new Map();
      for (const reg of idx.regions) {
        const [la, lo] = reg.split('/');
        for (const x of await get(idx.tile_url.replace('{lat}', la).replace('{lon}', lo))) found.set(x.id, x);
      }
      // DeFlock's files hold direction, maker and operator only. The rest comes from OpenStreetMap itself, for readers that have more.
      const more = new Map(),
        late = [],
        lost = [];
      let rounds = 4;
      // strips from pole to pole, narrow where most readers are, because one question for all of them is too much for the free servers
      for (const [west, east] of [
        [-180, -105],
        [-105, -92],
        [-92, -84],
        [-84, -78],
        [-78, -30],
        [-30, 180],
      ])
        try {
          const any = ['model', 'ref', 'operator:type', 'start_date', 'check_date'].map(k => `node.a["${k}"];`).join(''),
            q = `[out:json][timeout:60][maxsize:128000000];node["surveillance:type"="ALPR"](-60,${west},80,${east})->.a;(${any});out tags;`;
          for (const e of await overpass(q, { rounds })) more.set(e.id, details(e.tags || {}));
        } catch (e) {
          console.warn(`     alpr: ${e.message}`);
          lost.push([west, east]);
          rounds = 1; // the others will hardly fare better, so ask once only
        }
      if (lost.length) late.push('Details of some readers (OpenStreetMap)');
      let marked = null;
      try {
        const any = [...PLANNED, ...GONE].map(k => `node["${k}:man_made"="surveillance"];`).join('');
        marked = await overpass(`[out:json][timeout:40];(${any});out meta;`, { rounds });
      } catch (e) {
        console.warn(`     alpr: ${e.message}`);
        late.push('Planned and removed readers (OpenStreetMap)');
      }
      if (late.length) extra.late = late;
      const all = [...found.values()],
        tags = [...all, ...(marked || [])].map(x => x.tags || {}),
        maker = speller(tags.map(t => t.manufacturer || t.brand || t['removed:manufacturer'])),
        operator = speller(tags.map(t => t.operator || t['removed:operator'])),
        brand = table(),
        op = table(),
        ids = [x => brand.id(maker(x)), x => op.id(operator(x))],
        spot = (la, lo) => r(la, 5) + ',' + r(lo, 5),
        before = new Map((lost.length && prev ? prev.data.rows : []).filter(x => x[6]).map(x => [spot(x[0], x[1]), x[6]])),
        known = x => more.get(x.id) || (lost.some(([w, e]) => x.lon >= w && x.lon < e) && before.get(spot(x.lat, x.lon))) || {},
        seen = new Map();
      for (const x of all) {
        const row = plateRow(x, ...ids, known(x)),
          // the same reader is often entered twice: same spot, direction and names. The one that says more stays.
          key = row && JSON.stringify(row.slice(0, 6));
        if (row && !(seen.get(key)?.length >= row.length)) seen.set(key, row);
      }
      const rows = [...seen.values()]
        // neighbours side by side make the compressed file about a tenth smaller
        .sort((a, b) => Math.floor(a[0]) - Math.floor(b[0]) || Math.floor(a[1]) - Math.floor(b[1]) || a[0] - b[0]);
      extra.note =
        'Mapped by volunteers, so many readers are missing. Removed ones are listed only where somebody marked them instead of deleting them.';
      const data = { rows },
        life = (marked || []).map(x => lifeRow(x, ...ids)).filter(Boolean);
      for (const [k, states] of [
        ['planned', PLANNED],
        ['gone', GONE],
      ])
        if (marked) data[k] = life.filter(x => states.includes(x.state)).map(x => x.row);
        else if (prev?.data[k])
          // these rows point into the older tables of names, so the names are looked up again
          data[k] = prev.data[k].map(x => [
            ...x.slice(0, 3),
            brand.id(prev.data.brand[x[3]]),
            op.id(prev.data.op[x[4]]),
            ...x.slice(5),
          ]);
      return { brand: brand.out, op: op.out, ...data };
    },
  },
  // The same readers as counts in small squares, for the view from far away. Made again whenever alpr is.
  alprgrid: {
    group: 'daily',
    every: DAY,
    after: 'alpr',
    source: 'DeFlock / OpenStreetMap',
    url: 'https://deflock.me/',
    min: 100000,
    async run({ out }) {
      return plateGrid(JSON.parse(await fs.readFile(path.join(out, 'alpr.json'), 'utf8')).data);
    },
  },
  cams: {
    group: 'daily',
    every: DAY,
    source: 'NYC DOT, Caltrans, TfL, Austin, Fintraffic',
    min: 3000,
    async run({ prev, extra }) {
      const by = ['New York City DOT', 'Caltrans (California)', 'Transport for London', 'City of Austin', 'Fintraffic (Finland)'],
        place = (la, lo) => [r(la, 4), r(lo, 4)];
      const nyc = async () =>
        (await get('https://webcams.nyctmc.org/api/cameras'))
          .filter(x => x.isOnline === 'true')
          .map(x => [x.name, ...place(x.latitude, x.longitude), x.imageUrl, 0]);
      const caltrans = d => async () =>
        (
          await get(`https://cwwp2.dot.ca.gov/data/d${d}/cctv/cctvStatusD${String(d).padStart(2, '0')}.json`, { timeout: 90e3 })
        ).data
          .map(x => x.cctv)
          .filter(c => c.inService === 'true' && c.imageData.static.currentImageURL)
          .map(c => [
            c.location.locationName,
            ...place(c.location.latitude, c.location.longitude),
            c.imageData.static.currentImageURL,
            1,
          ]);
      const london = async () =>
        (await get('https://api.tfl.gov.uk/Place/Type/JamCam')).flatMap(x => {
          const p = Object.fromEntries(x.additionalProperties.map(q => [q.key, q.value]));
          return p.available === 'true' ? [[x.commonName, ...place(x.lat, x.lon), p.imageUrl, 2]] : [];
        });
      const austin = async () =>
        (await get('https://data.austintexas.gov/resource/b4k4-adkb.json?$limit=2000'))
          .filter(x => x.camera_status === 'TURNED_ON' && x.location)
          .map(x => [
            plain(x.location_name),
            ...place(x.location.coordinates[1], x.location.coordinates[0]),
            x.screenshot_address,
            3,
          ]);
      const finland = async () =>
        (await get('https://tie.digitraffic.fi/api/weathercam/v1/stations')).features.flatMap(f =>
          f.properties.presets
            .filter(p => p.inCollection)
            .slice(0, 1)
            .map(p => [
              f.properties.name.replace(/_/g, ' '),
              ...place(f.geometry.coordinates[1], f.geometry.coordinates[0]),
              `https://weathercam.digitraffic.fi/${p.id}.jpg`,
              4,
            ]),
        );
      const district = n => `Caltrans district ${n}`,
        districts = Array.from({ length: 12 }, (_, i) => i + 1);
      const parts = await inParts(
        [[by[0], nyc], ...districts.map(d => [district(d), caltrans(d)]), [by[2], london], [by[3], austin], [by[4], finland]],
        {
          prev,
          extra,
          // Caltrans districts are told apart by the address of their pictures
          older: name => {
            const d = name.match(/^Caltrans district (\d+)$/)?.[1];
            return prev.data.rows.filter(x => (d ? x[3].includes(`/data/d${d}/`) : by[x[4]] === name));
          },
        },
      );
      return { by, rows: parts.flat().filter(x => placed(x[1], x[2]) && /^https:/.test(x[3] || '')) };
    },
  },
  atlas: {
    group: 'daily',
    every: 7 * DAY,
    source: 'EFF Atlas of Surveillance',
    url: 'https://atlasofsurveillance.org/',
    min: 10000,
    keep: 0.85,
    async run({ extra }) {
      const census = k => `https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_${k}_national.zip`;
      const [raw, towns, townships, counties] = await Promise.all([
        get('https://atlasofsurveillance.org/download.csv', { as: 'text' }),
        get('https://download.geonames.org/export/dump/cities500.zip', { as: 'buffer', timeout: 90e3 }),
        get(census('cousubs'), { as: 'buffer', timeout: 90e3 }),
        get(census('counties'), { as: 'buffer', timeout: 90e3 }),
      ]);
      const where = townFinder({
          geonames: unzipFirst(towns).toString('utf8'),
          townships: unzipFirst(townships).toString('utf8'),
          counties: unzipFirst(counties).toString('utf8'),
        }),
        list = csvObjects(raw).map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, plain(v)]))),
        vendor = speller(list.map(x => x.Vendor)),
        tech = table(),
        vend = table(),
        seen = new Map();
      for (const x of list) {
        const at = where(x.City, x.County, x.State, x.Agency);
        const row = [
          tech.id(x.Technology),
          x.Agency,
          x.City,
          x.State,
          at ? at.la : null,
          at ? at.lo : null,
          vend.id(vendor(x.Vendor)),
          cut(x.Summary, 220),
          x['Link 1'],
        ];
        if (at?.county) row.push('county');
        // some records are in the list twice: the one that says more stays
        const k = [row[0], x.Agency, x.City, x.State, row[6]].join('|'),
          had = seen.get(k);
        if (!had || had[7].length < row[7].length || (!had[8] && row[8])) seen.set(k, row);
      }
      const rows = [...seen.values()],
        lost = rows.filter(x => x[4] == null).length;
      extra.note = `Points are the middle of the town or county, not the device. For ${lost} records no place was found: they are in the list, not on the map.`;
      return { tech: tech.out, vendor: vend.out, rows };
    },
  },
  surv: {
    group: 'weekly',
    every: 7 * DAY,
    source: 'OpenStreetMap',
    url: 'https://wiki.openstreetmap.org/wiki/Tag:man_made=surveillance',
    min: 150000,
    limit: 20 * 60e3,
    v: 2,
    async run({ prev, extra }) {
      // World overview only: how many surveillance devices sit in each 0.1 degree cell. Close up, the page asks OpenStreetMap itself.
      // Plate readers are left out, as they are close up, because they have a layer of their own.
      const cells = new Map(),
        lost = [];
      const one = async ([south, west, north, east], depth = 0) => {
        const q = `[out:csv(::lat,::lon;false;",")][timeout:60][maxsize:128000000];node["man_made"="surveillance"]["surveillance:type"!="ALPR"](${south},${west},${north},${east});out skel;`;
        let t;
        try {
          t = await overpass(q, { as: 'text', timeout: 80e3, rounds: depth ? 2 : 1 });
        } catch (e) {
          if (depth < 2) {
            // too much for one question: ask for the four quarters
            const la = (south + north) / 2,
              lo = (west + east) / 2;
            for (const b of [
              [south, west, la, lo],
              [south, lo, la, east],
              [la, west, north, lo],
              [la, lo, north, east],
            ])
              await one(b, depth + 1);
            return;
          }
          console.warn(`     surv: ${e.message}`);
          lost.push([south, west, north, east]);
          return;
        }
        for (const l of t.split('\n')) {
          const [a, o] = l.split(',').map(x => r(x, 7));
          if (!placed(a, o)) continue;
          const k = Math.floor(a * 10) + ',' + Math.floor(o * 10);
          cells.set(k, (cells.get(k) || 0) + 1);
        }
      };
      for (const [south, north] of [
        [-60, 20],
        [20, 40],
        [40, 50],
        [50, 80],
      ])
        for (const [west, east] of [
          [-180, -90],
          [-90, -30],
          [-30, 5],
          [5, 20],
          [20, 180],
        ])
          await one([south, west, north, east]);
      const rows = [...cells].map(([k, n]) => {
        const [a, o] = k.split(',').map(Number);
        return [r((a + 0.5) / 10, 2), r((o + 0.5) / 10, 2), n];
      });
      if (lost.length) {
        // an area that did not answer keeps the counts of the older copy; without one it must not look empty
        if (!prev) throw new Error(`${lost.length} areas did not answer and there is no older copy to fill them from`);
        rows.push(...prev.data.rows.filter(x => lost.some(([s, w, n, e]) => x[0] >= s && x[0] < n && x[1] >= w && x[1] < e)));
        extra.late = lost.map(b => `${b[0]} to ${b[2]} north, ${b[1]} to ${b[3]} east`);
      }
      extra.note = 'Only devices that volunteers have mapped, so an empty area does not mean that there are none.';
      return { total: rows.reduce((n, x) => n + x[2], 0), noalpr: true, rows };
    },
  },

  /* -- internet -- */
  cables: {
    group: 'daily',
    every: 7 * DAY,
    source: 'TeleGeography Submarine Cable Map',
    url: 'https://www.submarinecablemap.com/',
    min: 500,
    keep: 0.85,
    async run({ extra }) {
      extra.note = 'Routes are drawn for looks: they show which places a cable joins, not where it lies on the sea floor.';
      const [c, l] = await Promise.all([
        get('https://www.submarinecablemap.com/api/v3/cable/cable-geo.json'),
        get('https://www.submarinecablemap.com/api/v3/landing-point/landing-point-geo.json'),
      ]);
      const by = new Map();
      for (const f of c.features) {
        const k = f.properties.id;
        if (!by.has(k)) by.set(k, { id: k, n: f.properties.name, c: f.properties.color, g: [] });
        by.get(k).g.push(...f.geometry.coordinates.map(a => a.map(p => [r(p[0], 2), r(p[1], 2)])));
      }
      return {
        cables: [...by.values()],
        landings: l.features.map(f => [f.properties.name, r(f.geometry.coordinates[1]), r(f.geometry.coordinates[0])]),
      };
    },
  },
  ooni: {
    group: 'daily',
    every: DAY,
    source: 'OONI',
    url: 'https://explorer.ooni.org/findings',
    min: 30,
    async run({ extra }) {
      const j = await get('https://api.ooni.org/api/v1/incidents/search');
      extra.asOf = j.incidents
        .map(x => (x.start_time || '').slice(0, 10))
        .sort()
        .pop();
      extra.note =
        'Cases that OONI has written up, often weeks after they began, so recent blocking may be missing. A case without an end date may be over.';
      return j.incidents.map(x => ({
        id: x.id,
        t: x.title,
        d: x.short_description,
        s: x.start_time,
        e: x.end_time,
        cc: x.CCs || [],
        tags: x.tags || [],
        themes: x.themes || [],
        slug: x.slug,
      }));
    },
  },
  ransomware: {
    group: 'fast',
    every: HOUR,
    source: 'ransomware.live',
    url: 'https://www.ransomware.live/',
    min: 20,
    async run({ extra }) {
      const a = await get('https://api.ransomware.live/v2/recentvictims'),
        // country endings that really stand for the country, unlike .io or .ai
        ending =
          /\.(ar|at|au|be|br|ca|ch|cl|cn|cz|de|dk|es|fi|fr|gr|hk|hu|id|ie|il|in|it|jp|kr|mx|my|nl|no|nz|pe|ph|pl|pt|ro|se|sg|sk|th|tr|tw|ua|uk|vn|za)$/,
        seen = new Set();
      extra.note = 'What the gangs claim, not proven. Claims that hide the name ("Company #437", "T** G****") are left out.';
      return a
        .map(x => {
          const site = (x.domain || '')
              .trim()
              .toLowerCase()
              .replace(/^https?:\/\//, '')
              .replace(/^www\.|\/.*$/g, ''),
            by = site.match(ending)?.[1],
            guess = by === 'uk' ? 'GB' : by?.toUpperCase(),
            row = [
              plain(x.victim || x.post_title),
              x.group || x.group_name || '',
              x.country || guess || '',
              x.activity || '',
              x.attackdate || x.discovered || '',
              site,
            ];
          if (!x.country && guess) row.push('domain'); // the country is only read off the web address
          return row;
        })
        .filter(x => x[0] && !/^(company|victim|client|customer|organi[sz]ation|target)\s*[#\d-]+$|\*\*/i.test(x[0]))
        .filter(x => !seen.has(x[0] + x[1]) && seen.add(x[0] + x[1]));
    },
  },
  c2: {
    group: 'fast',
    every: HOUR,
    source: 'abuse.ch Feodo Tracker',
    url: 'https://feodotracker.abuse.ch/',
    min: 0, // a true answer can be an empty list by now: it was down to five entries in December 2026
    async run({ prev, extra }) {
      const a = await get('https://feodotracker.abuse.ch/downloads/ipblocklist.json');
      if (!Array.isArray(a) || (!a.length && prev?.data.length > 10)) throw new Error('feodotracker.abuse.ch sent an empty list');
      const rows = a.map(x => [x.ip_address, x.port, x.status, x.as_name, x.country, x.malware, x.first_seen, x.last_online]);
      extra.asOf =
        rows
          .map(x => String(x[7] || x[6] || '').slice(0, 10))
          .sort()
          .pop() || undefined;
      extra.note =
        'This free list covers five old kinds of botnet and is hardly added to any more. abuse.ch gives its larger lists only to registered users, so most control servers are missing here.';
      return rows;
    },
  },

  /* -- earth -- */
  fires: {
    group: 'fast',
    every: HOUR,
    source: 'NASA FIRMS (VIIRS, 24 h)',
    url: 'https://firms.modaps.eosdis.nasa.gov/',
    min: 1000,
    async run({ prev, extra }) {
      const quiet = [];
      const spots = await inParts(
        Object.entries(SATELLITES).map(([name, file]) => [
          name,
          async () => {
            const text = await get('https://firms.modaps.eosdis.nasa.gov/data/active_fire/' + file, { as: 'text' });
            if (!text.startsWith('latitude,')) throw new Error('not the expected file');
            const l = hotSpots(text, name);
            if (!l.length) quiet.push(name);
            return l;
          },
        ]),
        { prev, extra, older: () => [], empty: true },
      );
      extra.note =
        'Seen in the 24 hours before the copy was made. Spots within about 5 km are one point, and uncertain ones are left out.' +
        (quiet.length ? ` ${quiet.join(' and ')} delivered nothing.` : '');
      return mergeSpots(spots.flat());
    },
  },
  // CelesTrak asks not to be queried more than once per update, so pages read this copy.
  sats: {
    group: 'daily',
    every: 6 * HOUR,
    source: 'CelesTrak',
    url: 'https://celestrak.org/',
    async run() {
      const out = [],
        seen = new Set();
      for (const [g, kind] of [
        ['stations', 'Space station or visitor'],
        ['science', 'Science satellite'],
        ['weather', 'Weather satellite'],
        ['gps-ops', 'GPS satellite'],
        ['visual', 'Bright satellite'],
      ]) {
        const l = await get(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${g}&FORMAT=json`, { timeout: 25e3 })
          .catch(() => get(`https://raw.githubusercontent.com/satvisorcom/satvisor-data/master/celestrak/json/${g}.json`))
          .catch(e => {
            console.warn('   sats', g, e.message);
            return [];
          });
        for (const o of l)
          if (!seen.has(o.NORAD_CAT_ID)) {
            seen.add(o.NORAD_CAT_ID);
            out.push({ ...o, kind });
          }
      }
      if (out.length < 30) throw new Error('too few satellites');
      return out;
    },
  },
  volcanoes: {
    group: 'daily',
    every: 12 * HOUR,
    source: 'Smithsonian Global Volcanism Program',
    url: 'https://volcano.si.edu/reports_weekly.cfm',
    min: 5,
    async run() {
      const x = await get('https://volcano.si.edu/news/WeeklyVolcanoRSS.xml', { as: 'buffer' });
      // the feed itself has lost its apostrophes: "Kilauea?s"
      const say = s => s.replace(/(\p{L})\?s\b/gu, '$1’s');
      const out = items(new TextDecoder('windows-1252').decode(x))
        .map(i => {
          const p = tag(i, 'georss:point')
              .split(/\s+/)
              .map(n => r(n, 4)),
            t = say(tag(i, 'title'));
          const m = t.match(/^(.*?) \((.*?)\) - Report for (.*?) - (.*)$/) || ['', t, '', '', ''];
          return {
            n: m[1],
            c: m[2],
            w: m[3],
            s: m[4],
            d: cut(say(tag(i, 'description')), 700),
            lat: p[0],
            lon: p[1],
            u: tag(i, 'guid'),
          };
        })
        .filter(v => placed(v.lat, v.lon));
      return out;
    },
  },
  radiation: {
    group: 'fast',
    every: HOUR,
    source: 'Safecast',
    url: 'https://safecast.org/',
    min: 30,
    async run({ extra }) {
      const a = await get('https://tt.safecast.org/devices'),
        since = new Date(Date.now() - 7 * DAY).toISOString(),
        // the counter tubes, best known first. Counts mean something different for each.
        tubes = ['lnd_7318u', 'lnd_7318c', 'lnd_7128ec', 'lnd_712u', 'lnd_78017w'];
      extra.note =
        'Sensors run by volunteers, heard from in the last 7 days. Counts can only be turned into a dose for the kind of tube whose factor Safecast has published.';
      return a
        .filter(x => x.when_captured > since)
        .flatMap(x => {
          const tube = tubes.find(k => x[k] != null),
            n = r(x[tube]),
            la = r(x.loc_lat),
            lo = r(x.loc_lon);
          // background radiation is never zero: such a sensor is broken or switched off
          if (n == null || n < 1 || !placed(la, lo)) return [];
          const dose = tube === 'lnd_7318u' ? r(n / 334) : null; // 334 counts a minute to 1 µSv an hour
          return [[x.loc_name || '', x.loc_country || '', la, lo, n, x.when_captured, x.device_urn, dose, tube]];
        });
    },
  },

  /* -- world events -- */
  milair: {
    group: 'fast',
    every: HOUR,
    source: 'adsb.lol',
    url: 'https://adsb.lol/',
    min: 10,
    async run({ extra }) {
      const j = await get('https://api.adsb.lol/v2/mil'),
        whole = n => r(n, 0);
      extra.note = 'Only aircraft that show themselves by radio and are listed as military. Many fly without.';
      return (j.ac || [])
        .map(a => [
          a.hex,
          (a.flight || '').replace(/@/g, '').trim(),
          a.r || '',
          a.t || '',
          r(a.lat),
          r(a.lon),
          a.alt_baro === 'ground' ? 0 : a.alt_baro < -900 ? null : whole(a.alt_baro),
          whole(a.gs),
          whole(a.track),
        ])
        .filter(
          x =>
            placed(x[4], x[5]) &&
            // ground transmitters
            x[3] !== 'TWR' &&
            // small private planes that call themselves by their number plate, listed as military by mistake
            !(x[1] && x[1] === x[2] && /^N\d/.test(x[1])),
        );
    },
  },
  gdelt: {
    group: 'fast',
    every: HOUR,
    source: 'GDELT 2.0 events',
    url: 'https://www.gdeltproject.org/',
    min: 10,
    v: 2,
    async run({ prev, extra }) {
      // GDELT publishes a file every quarter of an hour. Only those since the last copy are fetched, at most the last six hours.
      const QUARTER = HOUR / 4,
        base = 'https://data.gdeltproject.org/gdeltv2/',
        stamp = t => new Date(t).toISOString().replace(/\D/g, '').slice(0, 14),
        time = s => Date.parse(s.replace(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/, '$1-$2-$3T$4:$5:$6Z'));
      const last = (await get(base + 'lastupdate.txt', { as: 'text' })).match(/(\d{14})\.export/);
      if (!last) throw new Error('data.gdeltproject.org sent something other than its list of files');
      const newest = time(last[1]),
        oldest = Math.max(newest - 24 * QUARTER, prev?.upTo ? time(prev.upTo) : 0),
        older = (prev?.data.rows || []).filter(x => newest - time(x[5]) < DAY),
        lines = [];
      let upTo = newest,
        missing = 0,
        n = 0;
      for (let t = newest; t > oldest; t -= QUARTER, n++)
        try {
          lines.push(
            ...unzipFirst(await get(`${base}${stamp(t)}.export.CSV.zip`, { as: 'buffer', tries: 2 }))
              .toString('utf8')
              .split('\n'),
          );
        } catch (e) {
          console.warn(`     gdelt: ${e.message}`);
          missing++;
          upTo = t - QUARTER; // asked for again next time
        }
      if (missing && missing > n / 2) throw new Error(`${missing} of ${n} files could not be fetched`);
      const rows = eventRows(lines, older),
        from = Math.min(...rows.map(x => time(x[5])), newest);
      extra.upTo = stamp(upTo);
      extra.asOf = new Date(newest).toISOString().slice(0, 10);
      extra.note = `News of the ${Math.max(1, Math.round((newest - from) / HOUR))} hours before the copy was made, sorted by software. Only stories whose own headline says the same are shown, and only where a town is known.`;
      return { kind: KINDS, rows };
    },
  },
  news: {
    group: 'fast',
    every: HOUR,
    source: Object.keys(FEEDS).join(', '),
    min: 60,
    async run({ prev, extra }) {
      const older = name => prev.data.filter(x => x.s === name && Date.now() - Date.parse(x.at) < 3 * DAY);
      const parts = await inParts(
        Object.entries(FEEDS).map(([name, [url, kind]]) => [
          name,
          async () => newsItems(await get(url, { as: 'text', timeout: 25e3 }), name, kind),
        ]),
        { prev, extra, older, days: 3 },
      );
      return newsList(parts.flat());
    },
  },
  sanctions: {
    group: 'daily',
    every: DAY,
    source: 'US Treasury OFAC and UN Security Council',
    url: 'https://sanctionslist.ofac.treas.gov/',
    min: 15000,
    v: 2, // raise when the shape of the rows changes, so that a stored older copy is replaced at once
    async run({ prev, extra }) {
      const base = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/';
      // SDN: fully blocked. CONS: the other US lists, with narrower limits. COMMENTS: the rest of remarks too long for the main file.
      const file = f => get(`${base}${f}.CSV`, { as: 'text', timeout: 90e3 });
      const [sdn, alt, more, cons, consAlt, consMore, un] = await Promise.all([
        ...['SDN', 'ALT', 'SDN_COMMENTS', 'CONS_PRIM', 'CONS_ALT', 'CONS_COMMENTS'].map(file),
        get('https://scsanctions.un.org/resources/xml/en/consolidated.xml', { as: 'text' }).catch(e => {
          console.warn(`     sanctions: the UN list did not load (${e.message})`);
          return '';
        }),
      ]);
      const us = usSanctions(sdn, alt, more);
      if (us.length < 12000) throw new Error(`only ${us.length} rows in the US list`);
      us.push(...usSanctions(cons, consAlt, consMore, 'US other'));
      let unRows = unSanctions(un);
      const now = new Date().toISOString();
      extra.parts = { US: now, UN: now };
      if (unRows.length < 500) {
        // never publish a missing list as an empty one: keep the older copy, with its own date
        unRows = (prev?.data || []).filter(x => x[0] === 'UN');
        if (unRows.length < 500) throw new Error('the UN list did not load and there is no older copy');
        extra.parts.UN = prev.parts?.UN || prev.updated;
        extra.late = ['UN'];
      }
      return [...us, ...unRows];
    },
  },
  chokepoints: {
    group: 'daily',
    every: DAY,
    source: 'IMF PortWatch',
    url: 'https://portwatch.imf.org/',
    min: 20,
    limit: 8 * 60e3,
    async run({ extra }) {
      const daily = await portwatch('Daily_Chokepoints_Data', 'date,portname,n_total,n_tanker,n_container', {
          order: 'date DESC',
          most: 1700,
        }),
        places = await portwatch('PortWatch_chokepoints_database', 'portname,lat,lon'),
        by = {};
      for (const d of daily)
        (by[d.portname] ||= []).push([
          typeof d.date === 'number' ? new Date(d.date).toISOString().slice(0, 10) : String(d.date).slice(0, 10),
          d.n_total,
          d.n_tanker,
          d.n_container,
        ]);
      extra.places = Object.fromEntries(places.map(p => [p.portname, [r(p.lat, 2), r(p.lon, 2)]]).filter(p => placed(...p[1])));
      extra.asOf = Object.values(by)
        .map(x => x[0][0])
        .sort()
        .pop();
      extra.note = 'Ships are counted from their radio signals. The newest days can still go up a little.';
      return by;
    },
  },

  /* -- space -- */
  craft: {
    group: 'daily',
    every: 3 * DAY,
    source: 'NASA/JPL Horizons',
    url: 'https://ssd.jpl.nasa.gov/horizons/',
    async run() {
      const now = Date.now(),
        iso = t => new Date(t).toISOString().slice(0, 10),
        Y = 365.25 * DAY;
      const list = [
        ['-31', 'Voyager 1', '1977-09-07', 'NASA', 'Leaving the solar system. The most distant object people have made.'],
        ['-32', 'Voyager 2', '1977-08-22', 'NASA', 'The only craft to have visited Uranus and Neptune.'],
        ['-98', 'New Horizons', '2006-01-20', 'NASA', 'Flew past Pluto in 2015.'],
        ['-96', 'Parker Solar Probe', '2018-08-13', 'NASA', 'Flies through the outer atmosphere of the Sun.'],
        ['-144', 'Solar Orbiter', '2020-02-11', 'ESA / NASA', 'Images the poles of the Sun.'],
        ['-28', 'JUICE', '2023-04-15', 'ESA', 'On its way to the icy moons of Jupiter.'],
        ['-159', 'Europa Clipper', '2024-10-15', 'NASA', 'Will study Europa, a moon of Jupiter.'],
        ['-61', 'Juno', '2011-08-06', 'NASA', 'In orbit around Jupiter.'],
        ['-49', 'Lucy', '2021-10-17', 'NASA', 'Visiting the Trojan asteroids of Jupiter.'],
        ['-255', 'Psyche', '2023-10-14', 'NASA', 'On its way to a metal-rich asteroid.'],
        ['-121', 'BepiColombo', '2018-10-21', 'ESA / JAXA', 'Mission to Mercury.'],
        ['-91', 'Hera', '2024-10-08', 'ESA', 'On its way to the asteroid Didymos.'],
        ['-64', 'OSIRIS-APEX', '2016-09-10', 'NASA', 'Returned a sample of Bennu, now going to Apophis.'],
        ['-170', 'James Webb Space Telescope', '2021-12-26', 'NASA / ESA / CSA', 'Observing from near the Sun-Earth L2 point.'],
        ['-234', 'STEREO-A', '2006-10-27', 'NASA', 'Watches the Sun from ahead of Earth.'],
      ];
      const out = [];
      for (const [id, name, launch, who, note] of list) {
        try {
          const t0 = Math.max(Date.parse(launch), now - 12 * Y),
            far = ['-31', '-32', '-98'].includes(id);
          let stop = now + 3 * Y,
            txt = '';
          for (let i = 0; i < 3; i++) {
            const u = `https://ssd.jpl.nasa.gov/api/horizons.api?format=json&COMMAND='${id}'&OBJ_DATA='NO'&MAKE_EPHEM='YES'&EPHEM_TYPE='VECTORS'&VEC_TABLE='1'&CSV_FORMAT='YES'&OUT_UNITS='AU-D'&CENTER='500@10'&REF_PLANE='ECLIPTIC'&START_TIME='${iso(t0 + DAY)}'&STOP_TIME='${iso(stop)}'&STEP_SIZE='${far ? 60 : 6}d'`;
            txt = (await get(u)).result || (await get(u)).error || '';
            const m = txt.match(/after A\.D\. (\d{4})-(\w{3})-(\d\d)/);
            if (txt.includes('$$SOE') || !m) break;
            stop = Date.parse(`${m[3]} ${m[2]} ${m[1]} UTC`) - 2 * DAY;
          }
          const body = txt.split('$$SOE')[1]?.split('$$EOE')[0];
          if (!body) throw new Error(txt.slice(-160).replace(/\s+/g, ' '));
          const p = body
            .trim()
            .split('\n')
            .map(l => l.split(','))
            .map(c => [r(+c[0] - 2451545, 1), r(c[2], 4), r(c[3], 4), r(c[4], 4)]);
          out.push({ id, n: name, launch, who, note, p });
        } catch (e) {
          console.warn('   ', name, e.message);
        }
        await sleep(400);
      }
      if (out.length < 5) throw new Error('too few craft');
      return out;
    },
  },
  asteroids: {
    group: 'daily',
    every: DAY,
    source: 'NASA/JPL Small-Body Database',
    url: 'https://ssd.jpl.nasa.gov/',
    async run() {
      const f = 'full_name,e,a,i,om,w,ma,epoch,H,diameter,moid';
      const [pha, main, cad] = await Promise.all([
        get(`https://ssd-api.jpl.nasa.gov/sbdb_query.api?fields=${f}&sb-group=pha&sort=H&limit=250`),
        get(`https://ssd-api.jpl.nasa.gov/sbdb_query.api?fields=${f}&sb-class=MBA&sort=H&limit=60`),
        get('https://ssd-api.jpl.nasa.gov/cad.api?dist-max=0.05&date-min=now&date-max=%2B60&fullname=true'),
      ]);
      const extra = await settle(
        ['99942', '101955', '162173', '65803', '16', '433'].map(s =>
          get(
            `https://ssd-api.jpl.nasa.gov/sbdb_query.api?fields=${f}&sb-kind=a&sb-cdata=${encodeURIComponent(JSON.stringify({ AND: [`pdes|EQ|${s}`] }))}`,
          ),
        ),
      );
      const row = x => [x[0].trim(), ...x.slice(1, 9).map(Number), x[9] == null ? null : +x[9], x[10] == null ? null : +x[10]];
      const seen = new Set(),
        orbits = [...extra.flatMap(e => e.data || []), ...main.data, ...pha.data]
          .map(row)
          .filter(x => !seen.has(x[0]) && seen.add(x[0]));
      return { orbits, near: cad.data.map(d => [d[d.length - 1].trim(), d[3], r(d[4], 5), r(d[7], 1), +d[10]]) };
    },
  },

  /* -- cell towers: overview for everyone, detail tiles built on the server only -- */
  cells: {
    group: 'weekly',
    every: 30 * DAY,
    source: 'OpenCelliD (CC BY-SA 4.0), from a copy on Hugging Face by yuiseki',
    url: 'https://huggingface.co/datasets/yuiseki/opencellid',
    min: 1e6,
    limit: 15 * 60e3,
    // the overview is in the repository, the tiles are not; both must be from the same snapshot
    async missing(out) {
      const read = f => fs.readFile(path.join(out, f), 'utf8').then(JSON.parse);
      const [a, b] = await Promise.all([read('cells/made.json'), read('cells.json')]).catch(() => [null, null]);
      return !a || a.snapshot !== b.data.snapshot;
    },
    async run({ extra, out }) {
      const { parquetMetadataAsync, parquetRead, compressors } = await import('../vendor/hyparquet.js');
      const list = await get('https://huggingface.co/api/datasets/yuiseki/opencellid/tree/main?recursive=true');
      const f = list.filter(x => /cell_towers\.parquet$/.test(x.path)).sort((a, b) => b.path.localeCompare(a.path))[0];
      // OpenCelliD itself only gives its files to registered users, so this relies on one person's public copy
      if (!f) throw new Error('the copy of OpenCelliD on Hugging Face (yuiseki/opencellid) has moved or changed');
      const snapshot = f.path.split('/')[1];
      extra.asOf = snapshot;
      extra.note = `Where phones heard each cell, up to ${snapshot}, so positions are estimates. The copy is made by a volunteer and may be months old.`;
      const raw = await get('https://huggingface.co/datasets/yuiseki/opencellid/resolve/main/' + f.path, {
        as: 'buffer',
        timeout: 240e3,
      });
      const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
      const meta = await parquetMetadataAsync(ab);
      const grid = new Map(),
        tiles = new Map(),
        RAD = { GSM: 0, UMTS: 1, LTE: 2, NR: 3, CDMA: 4 };
      let start = 0,
        total = 0;
      for (const g of meta.row_groups) {
        const end = start + Number(g.num_rows);
        await parquetRead({
          file: ab,
          metadata: meta,
          compressors,
          rowStart: start,
          rowEnd: end,
          columns: ['radio', 'mcc', 'net', 'area', 'cell', 'lon', 'lat', 'range', 'samples', 'updated'],
          onComplete: rows => {
            for (const c of rows) {
              const [radio, mcc, net, area, cell, lon, lat, range, samples, upd] = c;
              if (!placed(lat, lon)) continue;
              total++;
              const k = Math.floor(lat * 4) + ',' + Math.floor(lon * 4);
              grid.set(k, (grid.get(k) || 0) + 1);
              const t = Math.floor(lat) + '_' + Math.floor(lon);
              let l = tiles.get(t);
              if (!l) tiles.set(t, (l = []));
              l.push(
                Math.round((lat - Math.floor(lat)) * 65535),
                Math.round((lon - Math.floor(lon)) * 65535),
                RAD[radio] ?? 5,
                mcc,
                net,
                area,
                Number(cell),
                range,
                samples,
                Math.floor(Number(upd) / 86400),
              );
            }
          },
        });
        start = end;
      }
      // 30 bytes a cell; js/map/layers.js reads them back.
      // Built beside the old ones and swapped at the end, so that a run that is cut off leaves the old ones whole.
      const dir = path.join(out, 'cells.new');
      await fs.rm(dir, { recursive: true, force: true });
      await fs.mkdir(dir, { recursive: true });
      for (const [t, l] of tiles) {
        const n = l.length / 10,
          b = Buffer.alloc(n * 30);
        for (let i = 0; i < n; i++) {
          const o = i * 30,
            v = l.slice(i * 10, i * 10 + 10);
          b.writeUInt16LE(v[0], o);
          b.writeUInt16LE(v[1], o + 2);
          b.writeUInt8(v[2], o + 4);
          b.writeUInt16LE(v[3] & 65535, o + 6);
          b.writeUInt16LE(v[4] & 65535, o + 8);
          b.writeUInt32LE(v[5] >>> 0, o + 10);
          b.writeDoubleLE(v[6], o + 14);
          b.writeUInt32LE(v[7] >>> 0, o + 22);
          b.writeUInt16LE(Math.min(v[8], 65535), o + 26);
          b.writeUInt16LE(v[9] & 65535, o + 28);
        }
        await fs.writeFile(path.join(dir, t + '.bin.gz'), zlib.gzipSync(b, { level: 9 }));
      }
      await fs.writeFile(path.join(dir, 'made.json'), JSON.stringify({ snapshot, tiles: tiles.size }));
      await fs.rm(path.join(out, 'cells'), { recursive: true, force: true });
      await fs.rename(dir, path.join(out, 'cells'));
      return {
        total,
        snapshot,
        rows: [...grid].map(([k, n]) => {
          const [a, o] = k.split(',').map(Number);
          return [r((a + 0.5) / 4), r((o + 0.5) / 4), n];
        }),
      };
    },
  },
};

/* ---------- start ---------- */
/** Returns the exit code. A failing source is not a failing run: the site is published with the older copy, and tellActions() reports it. */
export async function main(argv) {
  const opt = k => argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) || '',
    list = s => s.split(/[\s,]+/).filter(Boolean),
    only = argv.filter(a => !a.startsWith('--')),
    fresh = argv.includes('--force') ? ['all'] : list(opt('fresh'));
  const odd = [...only, ...fresh].filter(x => !jobs[x] && x !== 'all');
  if (odd.length) {
    console.error(`There is no source called ${odd.join(', ')}. Choose from: ${Object.keys(jobs).join(', ')}`);
    return 1;
  }
  if (opt('stored')) {
    const took = await takeStored(jobs, OUT, path.resolve(opt('stored')));
    console.log(took.length ? `Newer copies from earlier runs: ${took.join(', ')}` : 'No newer copies from earlier runs');
  }
  const { results, manifest } = await runJobs(jobs, {
    out: OUT,
    only,
    fresh,
    group: opt('group'),
    limit: opt('limit') ? +opt('limit') * 60e3 : Infinity,
  });
  await tellActions(jobs, manifest, results);
  return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(await main(process.argv.slice(2)));
