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
  placed,
  plain,
  portwatch,
  r,
  sleep,
  table,
  tag,
  unzipFirst,
} from './helpers.mjs';
import { CALLS, callRows } from './calls.mjs';
import { toolbox } from './toolbox.mjs';
import { ROADS, VIEWS, roadCameras, viewCameras } from './cameras.mjs';
import { harm, jamming } from './conflict.mjs';
import { KINDS, eventRows } from './events.mjs';
import { delays, noFly } from './faa.mjs';
import { SATELLITES, hotSpots, mergeSpots } from './fires.mjs';
import { FEEDS, newsItems, newsList } from './news.mjs';
import { askOSM, findOSM, key } from './osm.mjs';
import { countryFinder, fromOSM, fromWRI, mergePlants } from './plants.mjs';
import { GONE, PLANNED, details, lifeRow, plateGrid, plateRow, speller } from './plates.mjs';
import { radio } from './radio.mjs';
import { runJobs, takeStored, tellActions, tooFew } from './runner.mjs';
import { townFinder } from './towns.mjs';
export { tooFew };

/** What another job last wrote: the repository always holds a copy. */
const copyOf = async (id, out) => JSON.parse(await fs.readFile(path.join(out, id + '.json'), 'utf8')).data;
const borders = out => copyOf('countries', out);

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

/**
 * One row for each country code. Natural Earth lists some islands on their own under the code of their country (Ashmore and Cartier
 * under Australia's), and then a code would lead to whichever comes last. The row with the most people keeps its name and its middle.
 */
export function oneEach(rows) {
  const by = new Map(),
    shapes = c => (c.t === 'Polygon' ? [c.g] : c.g);
  for (const c of rows) {
    const k = /^[A-Z]{2}$/.test(c.a2) ? c.a2 : c.n,
      had = by.get(k);
    if (!had) by.set(k, c);
    else {
      const [main, more] = (had.pop || 0) >= (c.pop || 0) ? [had, c] : [c, had];
      by.set(k, { ...main, t: 'MultiPolygon', g: [...shapes(main), ...shapes(more)] });
    }
  }
  return [...by.values()];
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
    v: 2, // one row for each code: islands that share the code of their country are part of it
    async run({ extra }) {
      extra.note =
        'Borders show who controls a place, not who claims it. Population figures are estimates, most of them from 2019.';
      const g = await get(
        'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson',
      );
      const round = c => (typeof c[0] === 'number' ? [r(c[0], 2), r(c[1], 2)] : c.map(round));
      const thin = ring => ring.filter((p, i) => !i || p[0] !== ring[i - 1][0] || p[1] !== ring[i - 1][1]);
      const rows = g.features.map(f => {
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
      return oneEach(rows);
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
    min: 8000,
    v: 2,
    async run({ extra, out }) {
      const states = ['disused', 'abandoned', 'demolished', 'removed', 'was', 'razed', 'destroyed', 'decommissioned'];
      // The server leaves out what cannot be 100 MW; fromOSM() then reads the size properly
      const live = (
        await findOSM(
          `?s ${key('power')} "plant" . ?s ${key('plant:output:electricity')} ?size . FILTER(REGEX(?size, "[1-9][0-9][0-9]|GW", "i")) .`,
          ['name', 'name:en', 'operator', 'operator:en', 'plant:source', 'plant:output:electricity'],
        )
      )
        .map(fromOSM)
        .filter(Boolean);
      if (live.length < 6000) throw new Error(`OpenStreetMap gave only ${live.length} plants`);
      const closed = (
        await findOSM(`VALUES ?was { ${states.map(k => key(k + ':power')).join(' ')} } ?s ?was "plant" .`, ['name'])
      )
        .filter(e => placed(e.lat, e.lon))
        .map(e => ({ la: e.lat, lo: e.lon }));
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
      extra.note = `${data.rows.length - old} plants are from OpenStreetMap as it is now. The other ${old} are only in a list from 2021, so some of them may have closed.`;
      return data;
    },
  },
  sky: {
    group: 'static',
    every: 365 * DAY,
    min: 1000,
    v: 2,
    source: 'd3-celestial (HYG / Hipparcos)',
    url: 'https://github.com/ofrohn/d3-celestial',
    async run() {
      const base = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/';
      const [s, n, l, c, m] = await Promise.all(
        ['stars.6.json', 'starnames.json', 'constellations.lines.json', 'constellations.json', 'messier.json'].map(f =>
          get(base + f),
        ),
      );
      // Some names are used for two or more stars. The one that the name officially belongs to keeps it alone, by Hipparcos number.
      const holders = new Set(
          '4422 5542 7607 13288 14135 17448 20535 29655 41704 45941 72622 97165 97278 98066 109268 113963'.split(' '),
        ),
        // the source leaves the constellation of these out
        missing = { 48615: 'Hya', 58952: 'Cam', 78727: 'Sco', 86782: 'Dra' },
        // and translates these oddly
        english = {
          UMa: 'Great Bear',
          UMi: 'Little Bear',
          Pup: 'Stern',
          Pyx: "Mariner's Compass",
          Cir: 'Drawing Compasses',
          Nor: "Carpenter's Square",
          Men: 'Table Mountain',
          Oph: 'Serpent Bearer',
          Cae: "Engraver's Chisel",
          Hya: 'Water Snake',
          Hyi: 'Little Water Snake',
          Hor: 'Pendulum Clock',
          Pic: "Painter's Easel",
          Ret: 'Eyepiece Grid',
          Cru: 'Southern Cross',
          Equ: 'Little Horse',
          Lib: 'Scales',
        },
        shown = s.features.map(f => n[f.id]?.name).filter(Boolean),
        twice = new Set(shown.filter((x, i) => shown.indexOf(x) !== i));
      return {
        stars: s.features.map(f => {
          const k = n[f.id] || {},
            o = [r(f.geometry.coordinates[0], 2), r(f.geometry.coordinates[1], 2), f.properties.mag, r(f.properties.bv, 1)];
          if (k.name) {
            const con = k.c || missing[f.id] || '',
              letter = (k.desig || '').replace('undefined', 'υ'),
              also = letter && con && !letter.startsWith('HD') ? `${letter} ${con}` : k.hd || '';
            // name, constellation, Hipparcos number, other name
            o.push(twice.has(k.name) && !holders.has(String(f.id)) ? `${k.name} (${also})` : k.name, con, +f.id, also);
          }
          return o;
        }),
        lines: l.features.map(f => ({ id: f.id, g: f.geometry.coordinates.map(a => a.map(p => [r(p[0], 1), r(p[1], 1)])) })),
        names: c.features.map(f => [
          f.id,
          english[f.id] || f.properties.en || f.properties.name,
          r(f.geometry.coordinates[0], 1),
          r(f.geometry.coordinates[1], 1),
          +f.properties.rank,
          f.properties.name,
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
    limit: 10 * 60e3,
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
        surveillance = states =>
          `VALUES ?state { ${states.map(k => key(k + ':man_made')).join(' ')} } ?s ?state "surveillance" .`;
      let marked = null;
      try {
        const reader = `?s ${key('surveillance:type')} "ALPR" .`,
          keys = ['model', 'ref', 'operator:type', 'camera:mount', 'surveillance:zone', 'start_date', 'end_date', 'check_date'];
        for (const [s, k, v] of await askOSM(
          `SELECT ?s ?k ?v WHERE { ${reader} VALUES ?k { ${keys.map(key).join(' ')} } ?s ?k ?v }`,
        )) {
          const id = +s.replace(/^.*\//, '');
          (more.get(id) || more.set(id, {}).get(id))[k.replace(/^.*Key:/, '')] = v;
        }
      } catch (e) {
        console.warn(`     alpr: ${e.message}`);
        late.push('Details of readers (OpenStreetMap)');
      }
      try {
        marked = await findOSM(surveillance([...PLANNED, ...GONE]));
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
        // while OpenStreetMap does not answer, the details of the older copy stay
        before = new Map((more.size || !prev ? [] : prev.data.rows).filter(x => x[6]).map(x => [spot(x[0], x[1]), x[6]])),
        known = x => (more.has(x.id) ? details(more.get(x.id)) : before.get(spot(x.lat, x.lon)) || {}),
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
    source: ROADS.map(o => o.name).join(', '),
    min: 3000,
    v: 3, // rows may have a sixth field, the live video, and a seventh, 1 when that was off
    limit: 14 * 60e3,
    run: roadCameras,
  },
  radio: {
    group: 'daily',
    every: DAY,
    source: 'Radio Browser',
    url: 'https://www.radio-browser.info/',
    min: 10000,
    run: async ({ extra, out }) => radio({ extra, towns: await copyOf('cities', out) }),
  },
  views: {
    group: 'daily',
    every: 7 * DAY,
    source: VIEWS.join(', '),
    min: 200,
    v: 2, // a video may also be a channel
    limit: 12 * 60e3,
    run: viewCameras,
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
    min: 200000,
    v: 2,
    async run({ extra }) {
      // World overview only: how many surveillance devices sit in each 0.1 degree cell. Close up, the page asks OpenStreetMap itself.
      // Plate readers are left out, as they are close up, because they have a layer of their own.
      const rows = (
        await askOSM(`SELECT ?a ?o (COUNT(DISTINCT ?s) AS ?n) WHERE {
          ?s ${key('man_made')} "surveillance" . ?s rdf:type osm:node . ?s geo:hasGeometry/geo:asWKT ?g .
          OPTIONAL { ?s ${key('surveillance:type')} ?type } FILTER(!BOUND(?type) || ?type != "ALPR")
          BIND(FLOOR(geof:latitude(?g) * 10) AS ?a) BIND(FLOOR(geof:longitude(?g) * 10) AS ?o) } GROUP BY ?a ?o`)
      )
        .map(([a, o, n]) => [r((+a + 0.5) / 10, 2), r((+o + 0.5) / 10, 2), +n])
        .filter(x => placed(x[0], x[1]) && x[2] > 0)
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      extra.note = 'Only devices that volunteers have mapped, so an empty area does not mean that there are none.';
      return { total: rows.reduce((n, x) => n + x[2], 0), noalpr: true, rows };
    },
  },

  /* -- companies -- */
  // USAspending may take half a minute for one question, so the page looks a company up in this copy first
  contractors: {
    group: 'daily',
    every: 7 * DAY,
    source: 'USAspending',
    url: 'https://www.usaspending.gov/recipient',
    min: 5000,
    limit: 15 * 60e3,
    async run({ extra }) {
      const end = new Date(),
        start = new Date(end);
      start.setUTCFullYear(end.getUTCFullYear() - 1);
      const iso = d => d.toISOString().slice(0, 10),
        ask = (what, body) =>
          get(`https://api.usaspending.gov/api/v2/${what}/`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
            timeout: 120e3,
          }),
        paid = (by, page, agency) =>
          ask(`search/spending_by_category/${by}`, {
            filters: {
              award_type_codes: ['A', 'B', 'C', 'D'],
              time_period: [{ start_date: iso(start), end_date: iso(end) }],
              ...(agency && { agencies: [{ type: 'awarding', tier: 'toptier', name: agency }] }),
            },
            limit: 100,
            page,
          });
      const seen = new Map(), // registration and level -> row
        pages = await Promise.all(
          Array.from({ length: 10 }, (_, i) =>
            ask('recipient', { award_type: 'contracts', limit: 1000, sort: 'amount', order: 'desc', page: i + 1 }),
          ),
        );
      for (const x of pages.flatMap(p => p.results))
        if (x.name && x.amount > 0 && !seen.has(x.id)) seen.set(x.id, [x.name, x.uei || '', x.recipient_level, r(x.amount, 0)]);
      const rows = [...seen.values()].sort((a, b) => b[3] - a[3]),
        single = new Map(rows.filter(x => x[2] !== 'P' && x[1]).map(x => [x[1], x]));
      // which offices pay: the largest contractors of each office, more of them for the largest offices
      const all = (await paid('awarding_agency', 1)).results.filter(x => x.amount > 1e8).slice(0, 25),
        missed = [];
      await Promise.all(
        all.map(async ({ name, amount }, i) => {
          try {
            const l = await Promise.all(
              Array.from({ length: amount > 1e11 ? 5 : amount > 1e10 ? 2 : 1 }, (_, k) => paid('recipient', k + 1, name)),
            );
            for (const x of l.flatMap(p => p.results)) {
              const row = single.get(x.uei);
              if (row && x.amount > 0) (row[4] ||= []).push([i, r(x.amount, 0)]);
            }
          } catch (e) {
            console.warn(`     ${name}: ${e.message}`);
            missed.push(name);
          }
        }),
      );
      if (missed.length > all.length / 4) throw new Error(`${missed.length} of ${all.length} offices did not answer`);
      if (missed.length) extra.note = `Payments by these offices are missing: ${missed.sort().join(', ')}.`;
      for (const x of rows) x[4]?.sort((a, b) => b[1] - a[1]);
      return { from: iso(start), to: iso(end), offices: all.map(x => x.name), rows };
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
    min: 100,
    keep: 0.6,
    source: 'CelesTrak',
    url: 'https://celestrak.org/',
    async run({ prev, extra }) {
      const { fromTle } = await import('./orbits.mjs'),
        age = o => Date.now() - Date.parse(o.EPOCH + 'Z'),
        out = new Map(),
        newer = (id, o) => {
          const had = out.get(id);
          if (had && age(o) < age(had)) out.set(id, { ...o, kind: had.kind });
        },
        late = [];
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
            late.push(kind);
            return (prev?.data || []).filter(o => o.kind === kind);
          });
        for (const o of l)
          if (out.has(o.NORAD_CAT_ID)) newer(o.NORAD_CAT_ID, o);
          else out.set(o.NORAD_CAT_ID, { ...o, kind });
      }
      // The copy on GitHub can be months old for some groups, so the newest orbit from any place wins
      for (const o of prev?.data || []) newer(o.NORAD_CAT_ID, o);
      if ([...out.values()].some(o => age(o) > 3 * DAY)) {
        const more = await get('https://db.satnogs.org/api/tle/?format=json').catch(e => {
          console.warn('   sats satnogs', e.message);
          return [];
        });
        for (const x of more) if (x.tle1 && x.tle2) newer(+x.norad_cat_id, fromTle(x.tle0, x.tle1, x.tle2));
      }
      // Low satellites drift hundreds of kilometres from a position worked out with an orbit this old
      const good = [...out.values()].filter(o => age(o) < 10 * DAY),
        gone = out.size - good.length;
      if (late.length) extra.late = late;
      if (good.length) extra.asOf = good.map(o => o.EPOCH.slice(0, 10)).sort()[good.length >> 1];
      extra.note =
        'Positions are worked out from the newest published orbit of each satellite.' +
        (gone
          ? ` ${gone} ${gone === 1 ? 'satellite is' : 'satellites are'} left out, because the newest orbit is more than 10 days old.`
          : '');
      return good;
    },
  },
  // Everything in orbit that is published, for the universe tab: working satellites, dead ones, spent rockets and pieces.
  // One row each, so that 30,000 of them stay small. js/universe/small/satellites.js reads it.
  orbiting: {
    group: 'daily',
    every: 12 * HOUR,
    min: 8000,
    keep: 0.6,
    source: 'CelesTrak',
    url: 'https://celestrak.org/',
    async run({ prev, extra }) {
      const from = q => `https://celestrak.org/NORAD/elements/gp.php?${q}&FORMAT=json`,
        old = prev?.data?.rows || [],
        out = new Map(),
        late = [];
      // the list of working ones first: what is only in the other lists does not work any more
      for (const [name, url, live, spare] of [
        [
          'Working satellites',
          from('GROUP=active'),
          1,
          'https://raw.githubusercontent.com/satvisorcom/satvisor-data/master/celestrak/json/active.json',
        ],
        ['Pieces', from('NAME=DEB'), 0],
        ['Rockets', from('NAME=R/B'), 0],
        ['Old Soviet and Russian satellites', from('NAME=COSMOS'), 0],
      ]) {
        const l = await get(url, { timeout: 120e3 })
          .catch(e => (spare ? get(spare, { timeout: 120e3 }) : Promise.reject(e)))
          .catch(e => {
            console.warn('   orbiting', name, e.message);
            late.push(name);
            return null;
          });
        for (const o of l || []) {
          if (out.has(o.NORAD_CAT_ID)) continue;
          out.set(o.NORAD_CAT_ID, [
            o.NORAD_CAT_ID,
            o.OBJECT_NAME.trim(),
            o.OBJECT_ID,
            r(Date.parse(o.EPOCH + 'Z') / DAY - 10957.5, 6), // days since 2000-01-01 12:00
            o.MEAN_MOTION,
            r(o.ECCENTRICITY, 7),
            o.INCLINATION,
            o.RA_OF_ASC_NODE,
            o.ARG_OF_PERICENTER,
            o.MEAN_ANOMALY,
            +(+o.BSTAR).toPrecision(4),
            live,
          ]);
        }
        await sleep(2000);
      }
      // a list that did not come is taken from the older copy
      const now = Date.now() / DAY - 10957.5;
      for (const q of old) if (late.length && !out.has(q[0]) && now - q[3] < 10) out.set(q[0], q);
      const rows = [...out.values()].filter(q => now - q[3] < 20 && /^\d{4}-\d{3}/.test(q[2])),
        // when and for whom each was launched: from the catalogue, or as it was last time
        launches = { ...prev?.data?.launches },
        cat = await get('https://celestrak.org/pub/satcat.csv', { as: 'text', timeout: 120e3 }).catch(e => {
          console.warn('   orbiting satcat', e.message);
          return '';
        });
      for (const x of csvObjects(cat)) if (x.LAUNCH_DATE) launches[x.OBJECT_ID.slice(0, 8)] = [x.LAUNCH_DATE, x.OWNER];
      const used = new Set(rows.map(q => q[2].slice(0, 8)));
      for (const k of Object.keys(launches)) if (!used.has(k)) delete launches[k];
      if (late.length) extra.late = late;
      extra.asOf = new Date((rows.map(q => q[3]).sort((a, b) => a - b)[rows.length >> 1] + 10957.5) * DAY)
        .toISOString()
        .slice(0, 10);
      extra.note = 'Positions are worked out from the newest published orbits. They are good for about two weeks either way.';
      return { rows, launches };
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
  calls: {
    group: 'fast',
    every: HOUR,
    source: 'Police of Orlando, Rockford, Nashville and Minneapolis, Monroe County 911',
    url: 'https://www1.cityoforlando.net/opd/activecalls/activecadpolice.xml',
    min: 0, // a quiet hour is a true answer
    async run({ prev, extra }) {
      const older = name =>
          (prev?.data || []).filter(x => x[0] === name && Date.now() - Date.parse(x[2]) < (CALLS[name].days || 1) * DAY),
        parts = await inParts(
          Object.keys(CALLS).map(name => [name, () => callRows(name, older(name))]),
          { prev, extra, older, days: 2, empty: true },
        );
      extra.note =
        'Calls of the 24 hours before the copy was made, of Minneapolis 48. House numbers are cut to the block, medical calls are left out.';
      return parts.flat().sort((a, b) => (a[2] < b[2] ? 1 : -1));
    },
  },
  nofly: {
    group: 'fast',
    every: HOUR,
    source: 'FAA, temporary flight restrictions',
    url: 'https://tfr.faa.gov/',
    min: 5,
    run: noFly,
  },
  delays: {
    group: 'fast',
    every: HOUR,
    source: 'FAA, National Airspace System status',
    url: 'https://nasstatus.faa.gov/',
    min: 0, // a day without delays is a true answer
    run: async ({ prev, out }) => delays({ prev, airports: await copyOf('airports', out) }),
  },
  jamming: {
    group: 'fast',
    every: 6 * HOUR, // one file a day, but nobody says at which minute
    source: 'GPSJam',
    url: 'https://gpsjam.org/',
    min: 50,
    run: jamming,
  },
  harm: {
    group: 'daily',
    every: 7 * DAY,
    source: 'Bellingcat',
    url: 'https://ukraine.bellingcat.com/',
    min: 1500,
    run: harm,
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
  wallets: {
    group: 'daily',
    every: 14 * DAY,
    source: 'Ransomwhere (Jack Cable, CC BY 4.0)',
    url: 'https://ransomwhe.re/',
    min: 9000,
    keep: 0.85,
    async run({ extra }) {
      const l = (await get('https://api.ransomwhe.re/export', { timeout: 90e3 })).result,
        // the last letters of an address are enough to tell them apart, and make the file a third smaller
        rows = l.filter(x => x.blockchain === 'bitcoin' && /^\w{25,90}$/.test(x.address)),
        named = f => (/^unlabeled$/i.test(f || '') ? '' : f || ''),
        families = [...new Set(rows.map(x => named(x.family)))].sort(),
        ends = new Map();
      for (const x of rows) {
        const paid = x.transactions || [],
          last = Math.max(0, ...paid.map(p => p.time));
        ends.set(x.address.slice(-12), [
          families.indexOf(named(x.family)),
          ...(paid.length
            ? [
                Math.round(paid.reduce((s, p) => s + (p.amountUSD || 0), 0)),
                paid.length,
                new Date(last * 1e3).toISOString().slice(0, 10),
              ]
            : []),
        ]);
      }
      extra.asOf = rows
        .map(x => x.createdAt || '')
        .reduce((a, b) => (a > b ? a : b), '')
        .slice(0, 10);
      extra.note = 'Reported by victims and researchers. Only Bitcoin.';
      return { families, rows: [...ends].map(([end, x]) => [end, ...x]).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)) };
    },
  },
  tools: {
    group: 'daily',
    every: 30 * DAY,
    source: 'OSINT Framework (MIT licence)',
    url: 'https://osintframework.com/',
    min: 1, // counts the parts; the rows are checked below
    async run({ extra }) {
      const { groups, rows, left } = toolbox(
        await get('https://raw.githubusercontent.com/lockfale/OSINT-Framework/master/public/arf.json', { timeout: 60e3 }),
      );
      if (rows.length < 600) throw new Error(`Only ${rows.length} tools were read`);
      extra.note = `${left} entries left out: dead ones, and tools that look up private people.`;
      return { groups, rows };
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
    every: 7 * DAY,
    min: 5,
    limit: 15 * 60e3,
    v: 2,
    source: 'NASA/JPL Horizons',
    url: 'https://ssd.jpl.nasa.gov/horizons/',
    // Each craft: where it was and how fast it went on a few chosen days (js/astro/ephem.js, follow() fills in the rest).
    // then: the body it stays with after its last point. free: it drifts on, so its path can be carried on as an estimate.
    async run({ prev, extra }) {
      const { horizons, thin, pack, settle, host } = await import('./orbits.mjs'),
        at = Date.parse,
        end = Date.now() + 30 * 365.25 * DAY;
      const list = [
        [
          '-31',
          'Voyager 1',
          '1977-09-05',
          'NASA',
          'The most distant object people have made. It left the bubble of solar wind around the Sun in 2012.',
          { slow: '1981-07-01' },
        ],
        [
          '-32',
          'Voyager 2',
          '1977-08-20',
          'NASA',
          'The only craft to have visited Uranus (1986) and Neptune (1989).',
          { slow: '1990-01-01' },
        ],
        [
          '-98',
          'New Horizons',
          '2006-01-19',
          'NASA',
          'Flew past Pluto in 2015 and the small icy body Arrokoth in 2019.',
          { slow: '2019-03-01' },
        ],
        [
          '-96',
          'Parker Solar Probe',
          '2018-08-12',
          'NASA',
          'Dips into the outer atmosphere of the Sun, about 6 million km above its surface.',
        ],
        ['-144', 'Solar Orbiter', '2020-02-10', 'ESA / NASA', 'Photographs the Sun, and its poles from a tilted orbit.'],
        ['-28', 'JUICE', '2023-04-14', 'ESA', 'Planned to arrive at Jupiter in July 2031 to study its icy moons.'],
        ['-159', 'Europa Clipper', '2024-10-14', 'NASA', 'Planned to arrive at Jupiter in April 2030 to study its moon Europa.'],
        ['-61', 'Juno', '2011-08-05', 'NASA', 'Entered orbit around Jupiter in July 2016.'],
        ['-49', 'Lucy', '2021-10-16', 'NASA', "Planned to visit asteroids that share Jupiter's orbit between 2027 and 2033."],
        [
          '-255',
          'Psyche',
          '2023-10-13',
          'NASA',
          'Planned to reach the metal-rich asteroid Psyche in August 2029.',
          { goal: '16' },
        ],
        ['-121', 'BepiColombo', '2018-10-20', 'ESA / JAXA', 'Carries two orbiters for Mercury. Planned arrival: November 2026.'],
        [
          '-91',
          'Hera',
          '2024-10-07',
          'ESA',
          'Sent to the asteroid Didymos, whose moon was hit on purpose in 2022. Planned arrival: late 2026.',
          { goal: '65803' },
        ],
        [
          '-64',
          'OSIRIS-APEX',
          '2016-09-08',
          'NASA',
          'Brought back a sample of the asteroid Bennu in 2023. Planned to reach Apophis in 2029.',
          { goal: '99942' },
        ],
        [
          '-170',
          'James Webb Space Telescope',
          '2021-12-25',
          'NASA / ESA / CSA',
          'Observes from about 1.5 million km beyond the Earth, on the side away from the Sun.',
        ],
        ['-234', 'STEREO-A', '2006-10-26', 'NASA', "Watches the Sun from an orbit a little inside the Earth's.", { free: true }],
      ];
      const out = [],
        late = [];
      for (const [id, n, launch, who, note, more = {}] of list) {
        try {
          const from = at(launch) + DAY,
            turn = more.slow && at(more.slow),
            all = await horizons(
              get,
              id,
              turn
                ? [
                    [from, turn, '1d'],
                    [turn, end, '30d'],
                  ]
                : [[from, end, '1d']],
            ),
            { rows, then } = settle(all),
            c = { id, n, launch, who, note, p: pack(thin(rows, 2e-5)) };
          if (more.slow || more.free) c.free = true;
          else {
            const last = rows.at(-1);
            c.then = then || host(last);
            if (!c.then && more.goal) {
              const t = (last[0] + 10957.5) * DAY,
                [, b] = await horizons(get, more.goal + ';', [[t - DAY, t, '1d']]);
              if (Math.hypot(b[1] - last[1], b[2] - last[2], b[3] - last[3]) < 0.02) c.then = more.goal;
            }
            if (!c.then) delete c.then;
          }
          out.push(c);
        } catch (e) {
          console.warn('   ', n, e.message);
          const old = prev?.data?.find?.(x => x.id === id);
          if (old && old.p[0]?.length > 5) {
            out.push(old);
            late.push(n);
          }
        }
        await sleep(400);
      }
      if (late.length) extra.late = late;
      extra.asOf = new Date().toISOString().slice(0, 10);
      extra.note = 'Dates after today are the planned path.';
      return out;
    },
  },
  asteroids: {
    group: 'daily',
    every: DAY,
    min: 100,
    v: 2,
    source: 'NASA/JPL Small-Body Database',
    url: 'https://ssd.jpl.nasa.gov/',
    async run({ prev, extra }) {
      const { carrier, state, horizons, thin, pack } = await import('./orbits.mjs'),
        api = 'https://ssd-api.jpl.nasa.gov/',
        // blank values come first when JPL sorts, so bodies without a brightness are left out
        q = (more, where = { AND: ['H|DF'] }) =>
          get(
            `${api}sbdb_query.api?fields=full_name,e,a,i,om,w,ma,epoch,H,diameter,moid,class,pdes&full-prec=true${more}&sb-cdata=${encodeURIComponent(JSON.stringify(where))}`,
          ),
        // dwarf planets, bodies that craft have visited, famous asteroids and three comets
        known =
          '1 2 3 4 10 16 21 243 253 433 588 617 624 951 1036 1221 1566 1862 2060 2062 2867 3200 3548 4179 5535 10199 11351 15094 20000 21900 25143 28978 50000 52246 65803 90377 90482 99942 101955 136108 136199 136472 152830 162173 225088 1P 2P 67P'.split(
            ' ',
          );
      const [pha, main, famous, soon, big] = await Promise.all([
        q('&sb-group=pha&sort=H&limit=250'),
        q('&sb-class=MBA&sort=H&limit=60'),
        q('', { OR: known.map(k => 'pdes|EQ|' + k) }),
        get(api + 'cad.api?dist-max=0.05&date-min=now&date-max=%2B60&fullname=true'),
        // the larger ones that come closer than about 8 times the Moon in the next ten years
        get(api + 'cad.api?dist-max=0.02&h-max=21&date-min=now&date-max=%2B3650&fullname=true'),
      ]);
      const near = [...soon.data, ...big.data]
        .map(d => [d.at(-1).trim(), d[3], r(d[4], 5), r(d[7], 1), +d[10], r(+d[2] - 2451545, 3), d[0]])
        .filter((x, i, l) => l.findIndex(y => y[6] === x[6] && y[5] === x[5]) === i)
        .sort((a, b) => a[5] - b[5]);
      // orbits for the visitors too, so that they can be found and drawn
      const have = new Set([...pha.data, ...main.data, ...famous.data].map(x => x[12])),
        want = [...new Set(near.map(x => x[6]))].filter(k => !have.has(k)),
        visitors = want.length
          ? await q('', { OR: want.map(k => `pdes|RE|^${k.replace(/ /g, '.')}$`) }).catch(e => {
              console.warn('   asteroids visitors', e.message);
              return { data: [] };
            })
          : { data: [] };
      const Y = 365.25,
        now = Date.now() / DAY - 10957.5,
        old = new Map((prev?.data?.orbits || []).filter(o => Array.isArray(o[12])).map(o => [o[0], o])),
        carry = carrier(now - 11 * Y, now + 11 * Y),
        fine = new Set(known),
        orbits = [],
        seen = new Set();
      for (const x of [...famous.data, ...main.data, ...pha.data, ...(visitors.data || [])]) {
        const name = x[0].trim(),
          el = x.slice(1, 8).map(Number);
        if (seen.has(name) || el.some(v => !Number.isFinite(v)) || el[0] >= 1) continue;
        seen.add(name);
        const row = [
            name,
            r(el[0], 7),
            r(el[1], 7),
            ...el.slice(2, 6).map(v => r(v, 5)),
            el[6],
            x[8] && +x[8],
            x[9] && +x[9],
            x[10] && +x[10],
            x[11],
          ],
          was = old.get(name);
        // the same orbit as last time that still reaches far enough ahead needs no new work
        if (was && [1, 2, 3, 4, 5, 6, 7].every(i => was[i] === row[i]) && was[12].at(-1)[0] > now + 10 * Y) row.push(was[12]);
        else if (x[12] === '99942')
          // the Earth will bend this one's path so sharply in 2029 that only JPL's own path will do
          row.push(
            pack(thin(await horizons(get, '99942;', [[Date.now() - 11 * Y * DAY, Date.now() + 11 * Y * DAY, '1d']]), 2e-4)),
          );
        else row.push(pack(thin(carry(el[6] - 2451545, state(el)), fine.has(x[12]) ? 3e-4 : 6e-4), 5));
        orbits.push(row);
        await new Promise(ok => setImmediate(ok)); // other jobs run at the same time and must not wait
      }
      const page = await get('https://ssd.jpl.nasa.gov/sats/discovery.html', { as: 'text' }).catch(() => ''),
        moons = Object.fromEntries([...page.matchAll(/Satellites\s+of\s+(\w+):\s*(\d+)/g)].map(m => [m[1].toLowerCase(), +m[2]]));
      extra.asOf = new Date().toISOString().slice(0, 10);
      extra.note = 'Orbits follow the pull of the planets for eleven years either way.';
      return { orbits, near, moons: Object.keys(moons).length > 4 ? { ...moons, asOf: extra.asOf } : prev?.data?.moons || null };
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
      extra.note =
        'Positions are estimates, worked out from where phones heard each cell. The copy is made by a volunteer and may be months old.';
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
