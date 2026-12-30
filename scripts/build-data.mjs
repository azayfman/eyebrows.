// Fetches the public sources a browser is not allowed to read directly (no CORS)
// and writes compact JSON files into data/. Runs on a schedule in GitHub Actions.
//
//   node scripts/build-data.mjs                  every job that is due
//   node scripts/build-data.mjs fires volcanoes  only these jobs
//   node scripts/build-data.mjs --group=fast     only jobs of one group
//
// A job that fails leaves the previous file in place; data/manifest.json records it.
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data');
const UA = 'public-data-dashboard/1.0 (static site build; feed reader)';
const HOUR = 3600e3,
  DAY = 24 * HOUR;

/* ---------- helpers ---------- */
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
        tag(b, 'UN_LIST_TYPE'),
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

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, { as = 'json', timeout = 60e3, tries = 3, ...init } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, {
        ...init,
        headers: { 'user-agent': UA, ...init.headers },
        signal: AbortSignal.timeout(timeout),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      if (as === 'buffer') return Buffer.from(await r.arrayBuffer());
      return as === 'text' ? await r.text() : await r.json();
    } catch (e) {
      last = e;
      if (i < tries - 1) await sleep(2000 * (i + 1));
    }
  }
  throw new Error(`${last.message} (${new URL(url).host})`);
}
const r = (n, d = 3) => (Number.isFinite(+n) ? Math.round(+n * 10 ** d) / 10 ** d : null);
function csv(text) {
  const rows = [];
  let row = [],
    cur = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cur);
      cur = '';
    } else if (c === '\n') {
      row.push(cur.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cur = '';
    } else cur += c;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}
function csvObjects(text) {
  const [head, ...rows] = csv(text.replace(/^\uFEFF/, ''));
  return rows.filter(x => x.length > 1).map(x => Object.fromEntries(head.map((k, i) => [k, x[i] ?? ''])));
}
function unzipFirst(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  const cd = buf.readUInt32LE(e + 16),
    size = buf.readUInt32LE(cd + 20),
    off = buf.readUInt32LE(cd + 42);
  const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
  const body = buf.subarray(start, start + size);
  return buf.readUInt16LE(cd + 10) === 0 ? body : zlib.inflateRawSync(body);
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = s =>
  (s || '')
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, k) =>
      k[0] === '#'
        ? String.fromCodePoint(k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1))
        : (ENT[k.toLowerCase()] ?? m),
    )
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const tag = (s, t) => plain((s.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')) || [])[1]);
const items = xml => xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) || [];
const table = list => {
  const m = new Map(),
    out = [];
  return {
    out,
    id: v => {
      v = v || '';
      if (!m.has(v)) {
        m.set(v, out.length);
        out.push(v);
      }
      return m.get(v);
    },
  };
};
const settle = async list =>
  (await Promise.allSettled(list))
    .map((x, i) => {
      if (x.status === 'rejected') console.warn('   part', i, x.reason.message);
      return x.value;
    })
    .filter(Boolean);
async function readJSON(id) {
  return JSON.parse(await fs.readFile(path.join(OUT, id + '.json'), 'utf8'));
}

/* ---------- jobs ---------- */
export const jobs = {
  /* -- reference data that hardly changes -- */
  countries: {
    group: 'static',
    every: 365 * DAY,
    source: 'Natural Earth',
    async run() {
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
    async run() {
      const t = unzipFirst(await get('https://download.geonames.org/export/dump/cities15000.zip', { as: 'buffer' })).toString(
        'utf8',
      );
      return t
        .split('\n')
        .filter(Boolean)
        .map(l => l.split('\t'))
        .map(c => [c[1], c[8], c[8] === 'US' ? c[10] : '', r(c[4], 3), r(c[5], 3), +c[14]])
        .sort((a, b) => b[5] - a[5]);
    },
  },
  ports: {
    group: 'static',
    every: 365 * DAY,
    source: 'Natural Earth',
    async run() {
      const g = await get('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_ports.geojson');
      return g.features.map(f => [
        f.properties.name,
        r(f.geometry.coordinates[1]),
        r(f.geometry.coordinates[0]),
        f.properties.scalerank,
      ]);
    },
  },
  airports: {
    group: 'static',
    every: 30 * DAY,
    source: 'OurAirports',
    url: 'https://ourairports.com/',
    async run() {
      const a = csvObjects(await get('https://davidmegginson.github.io/ourairports-data/airports.csv', { as: 'text' }));
      return a
        .filter(x => x.type === 'large_airport' || (x.type === 'medium_airport' && x.scheduled_service === 'yes'))
        .map(x => [
          x.name,
          r(x.latitude_deg),
          r(x.longitude_deg),
          x.iata_code,
          x.gps_code || x.ident,
          x.iso_country,
          x.municipality,
          x.type[0],
        ]);
    },
  },
  plants: {
    group: 'static',
    every: 365 * DAY,
    source: 'WRI Global Power Plant Database',
    url: 'https://datasets.wri.org/',
    async run() {
      const a = csvObjects(
        await get(
          'https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv',
          { as: 'text', timeout: 90e3 },
        ),
      );
      const fuel = table();
      const rows = a
        .filter(x => +x.capacity_mw >= 100)
        .map(x => [
          x.name,
          r(x.latitude),
          r(x.longitude),
          Math.round(+x.capacity_mw),
          fuel.id(x.primary_fuel),
          x.country,
          x.owner.slice(0, 60),
        ]);
      return { fuel: fuel.out, rows };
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
    async run() {
      const idx = await get('https://cdn.deflock.me/regions/index.json');
      const brand = table(),
        op = table(),
        rows = [],
        seen = new Set();
      for (const reg of idx.regions) {
        const [la, lo] = reg.split('/');
        const list = await get(idx.tile_url.replace('{lat}', la).replace('{lon}', lo));
        for (const x of list) {
          if (seen.has(x.id)) continue;
          seen.add(x.id);
          const t = x.tags || {},
            d = parseFloat(t.direction ?? t['camera:direction']);
          rows.push([
            r(x.lat, 5),
            r(x.lon, 5),
            Number.isFinite(d) ? Math.round(d) : -1,
            brand.id(t.manufacturer || t.brand),
            op.id(t.operator),
          ]);
        }
      }
      if (rows.length < 1000) throw new Error('too few rows');
      return { brand: brand.out, op: op.out, rows };
    },
  },
  cams: {
    group: 'daily',
    every: DAY,
    source: 'NYC DOT, Caltrans, TfL, Austin, Fintraffic',
    async run() {
      const parts = await settle([
        get('https://webcams.nyctmc.org/api/cameras').then(a =>
          a.filter(x => x.isOnline === 'true').map(x => [x.name, r(x.latitude, 4), r(x.longitude, 4), x.imageUrl, 0]),
        ),
        ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(d =>
          get(`https://cwwp2.dot.ca.gov/data/d${d}/cctv/cctvStatusD${String(d).padStart(2, '0')}.json`, { timeout: 90e3 }).then(
            j =>
              j.data
                .map(x => x.cctv)
                .filter(c => c.inService === 'true' && c.imageData.static.currentImageURL)
                .map(c => [
                  c.location.locationName,
                  r(c.location.latitude, 4),
                  r(c.location.longitude, 4),
                  c.imageData.static.currentImageURL,
                  1,
                ]),
          ),
        ),
        get('https://api.tfl.gov.uk/Place/Type/JamCam').then(a =>
          a
            .map(x => {
              const p = Object.fromEntries(x.additionalProperties.map(q => [q.key, q.value]));
              return p.available === 'true' ? [x.commonName, r(x.lat, 4), r(x.lon, 4), p.imageUrl, 2] : null;
            })
            .filter(Boolean),
        ),
        get('https://data.austintexas.gov/resource/b4k4-adkb.json?$limit=2000').then(a =>
          a
            .filter(x => x.camera_status === 'TURNED_ON' && x.location)
            .map(x => [
              plain(x.location_name),
              r(x.location.coordinates[1], 4),
              r(x.location.coordinates[0], 4),
              x.screenshot_address,
              3,
            ]),
        ),
        get('https://tie.digitraffic.fi/api/weathercam/v1/stations').then(g =>
          g.features.flatMap(f =>
            f.properties.presets
              .filter(p => p.inCollection)
              .slice(0, 1)
              .map(p => [
                f.properties.name.replace(/_/g, ' '),
                r(f.geometry.coordinates[1], 4),
                r(f.geometry.coordinates[0], 4),
                `https://weathercam.digitraffic.fi/${p.id}.jpg`,
                4,
              ]),
          ),
        ),
      ]);
      const rows = parts.flat();
      if (rows.length < 500) throw new Error('too few cameras');
      return {
        by: ['New York City DOT', 'Caltrans (California)', 'Transport for London', 'City of Austin', 'Fintraffic (Finland)'],
        rows,
      };
    },
  },
  atlas: {
    group: 'daily',
    every: 7 * DAY,
    source: 'EFF Atlas of Surveillance',
    url: 'https://atlasofsurveillance.org/',
    async run() {
      const [raw, zip] = await Promise.all([
        get('https://atlasofsurveillance.org/download.csv', { as: 'text' }),
        get('https://download.geonames.org/export/dump/cities500.zip', { as: 'buffer', timeout: 90e3 }),
      ]);
      const norm = s =>
        s
          .toLowerCase()
          .replace(/^(city|town|village|borough) of /, '')
          .replace(/\bst\.? /g, 'saint ')
          .replace(/[^a-z0-9]/g, '');
      const where = new Map(),
        state = new Map();
      for (const l of unzipFirst(zip).toString('utf8').split('\n')) {
        const c = l.split('\t');
        if (c[8] !== 'US') continue;
        const k = c[10] + norm(c[2] || c[1]),
          p = +c[14];
        if (!where.has(k) || where.get(k)[2] < p) where.set(k, [r(c[4]), r(c[5]), p]);
        if (!state.has(c[10]) || state.get(c[10])[2] < p) state.set(c[10], [r(c[4]), r(c[5]), p]);
      }
      const tech = table(),
        vend = table();
      let missed = 0;
      const rows = csvObjects(raw).map(x => {
        const hit =
          where.get(x.State + norm(x.City)) || where.get(x.State + norm(x.County.replace(/ (County|Parish|Borough)$/i, '')));
        if (!hit) {
          missed++;
        }
        return [
          tech.id(x.Technology),
          x.Agency,
          x.City,
          x.State,
          hit ? hit[0] : null,
          hit ? hit[1] : null,
          vend.id(x.Vendor),
          x.Summary.slice(0, 220),
          x['Link 1'],
        ];
      });
      console.log(`   ${rows.length} records, ${missed} without a place on the map`);
      return { tech: tech.out, vendor: vend.out, rows };
    },
  },
  surv: {
    group: 'weekly',
    every: 7 * DAY,
    source: 'OpenStreetMap',
    url: 'https://wiki.openstreetmap.org/wiki/Tag:man_made=surveillance',
    async run() {
      // World overview only: how many surveillance devices sit in each 0.1 degree cell. Close up, the page asks OpenStreetMap itself.
      const hosts = [
        'https://overpass-api.de/api/interpreter',
        'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
        'https://overpass.private.coffee/api/interpreter',
      ];
      const cells = new Map();
      let total = 0,
        failed = 0;
      const boxes = [];
      for (let la = -60; la < 75; la += 15) for (let lo = -180; lo < 180; lo += 20) boxes.push([la, lo, la + 15, lo + 20]);
      let host = 0;
      const one = async b => {
        const q = `[out:csv(::lat,::lon;false;",")][timeout:90];node["man_made"="surveillance"](${b.join(',')});out skel;`;
        for (let i = 0; i < hosts.length * 2; i++) {
          const h = hosts[(host + i) % hosts.length];
          try {
            const t = await get(h, {
              as: 'text',
              tries: 1,
              timeout: 100e3,
              method: 'POST',
              body: 'data=' + encodeURIComponent(q),
              headers: { 'content-type': 'application/x-www-form-urlencoded' },
            });
            if (/<html|<\?xml/i.test(t.slice(0, 200)) || /runtime error/i.test(t.slice(-400))) throw new Error('busy');
            host = (host + i) % hosts.length;
            for (const l of t.split('\n')) {
              const [a, o] = l.split(',').map(Number);
              if (!l || !Number.isFinite(a) || !Number.isFinite(o)) continue;
              const k = Math.floor(a * 10) + ',' + Math.floor(o * 10);
              cells.set(k, (cells.get(k) || 0) + 1);
              total++;
            }
            return;
          } catch {
            await sleep(1500);
          }
        }
        failed++;
      };
      const queue = [...boxes];
      await Promise.all(
        [0, 1].map(async () => {
          while (queue.length) await one(queue.shift());
        }),
      );
      console.log(`   ${total} devices, ${failed} of ${boxes.length} areas failed`);
      if (failed > 8) throw new Error(`${failed} areas failed`);
      return {
        total,
        rows: [...cells].map(([k, n]) => {
          const [a, o] = k.split(',').map(Number);
          return [r((a + 0.5) / 10, 2), r((o + 0.5) / 10, 2), n];
        }),
      };
    },
  },

  /* -- internet -- */
  cables: {
    group: 'daily',
    every: 7 * DAY,
    source: 'TeleGeography Submarine Cable Map',
    url: 'https://www.submarinecablemap.com/',
    async run() {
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
    async run() {
      const j = await get('https://api.ooni.org/api/v1/incidents/search');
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
    async run() {
      const a = await get('https://api.ransomware.live/v2/recentvictims');
      return a.map(x => [
        x.victim || x.post_title || '',
        x.group || x.group_name || '',
        x.country || '',
        x.activity || '',
        x.attackdate || x.discovered || '',
        x.domain || '',
      ]);
    },
  },
  c2: {
    group: 'fast',
    every: HOUR,
    source: 'abuse.ch Feodo Tracker',
    url: 'https://feodotracker.abuse.ch/',
    async run() {
      const a = await get('https://feodotracker.abuse.ch/downloads/ipblocklist.json');
      return a.map(x => [x.ip_address, x.port, x.status, x.as_name, x.country, x.malware, x.first_seen, x.last_online]);
    },
  },

  /* -- earth -- */
  fires: {
    group: 'fast',
    every: HOUR,
    source: 'NASA FIRMS (MODIS, 24 h)',
    url: 'https://firms.modaps.eosdis.nasa.gov/',
    async run() {
      const a = csvObjects(
        await get('https://firms.modaps.eosdis.nasa.gov/data/active_fire/modis-c6.1/csv/MODIS_C6_1_Global_24h.csv', {
          as: 'text',
        }),
      );
      return a.map(x => [
        r(x.latitude),
        r(x.longitude),
        Math.round(+x.frp),
        +x.confidence,
        `${x.acq_date}T${x.acq_time.padStart(4, '0').replace(/(..)(..)/, '$1:$2')}Z`,
        x.satellite,
      ]);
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
  volcanoes: {
    group: 'daily',
    every: 12 * HOUR,
    source: 'Smithsonian Global Volcanism Program',
    url: 'https://volcano.si.edu/reports_weekly.cfm',
    async run() {
      const x = await get('https://volcano.si.edu/news/WeeklyVolcanoRSS.xml', { as: 'buffer' });
      const out = items(new TextDecoder('windows-1252').decode(x))
        .map(i => {
          const p = tag(i, 'georss:point').split(/\s+/).map(Number),
            t = tag(i, 'title');
          const m = t.match(/^(.*?) \((.*?)\) - Report for (.*?) - (.*)$/) || [, t, '', '', ''];
          return {
            n: m[1],
            c: m[2],
            w: m[3],
            s: m[4],
            d: plain(tag(i, 'description')).slice(0, 700),
            lat: p[0],
            lon: p[1],
            u: tag(i, 'guid'),
          };
        })
        .filter(v => Number.isFinite(v.lat));
      if (!out.length) throw new Error('nothing parsed');
      return out;
    },
  },
  radiation: {
    group: 'fast',
    every: HOUR,
    source: 'Safecast',
    url: 'https://safecast.org/',
    async run() {
      const a = await get('https://tt.safecast.org/devices'),
        since = new Date(Date.now() - 7 * DAY).toISOString();
      return a
        .filter(x => x.loc_lat && x.when_captured > since)
        .map(x => [
          x.loc_name || '',
          x.loc_country || '',
          r(x.loc_lat),
          r(x.loc_lon),
          x.lnd_7318u ?? x.lnd_7318c ?? x.lnd_7128ec ?? x.lnd_712u ?? x.lnd_78017w ?? null,
          x.when_captured,
          x.device_urn,
        ])
        .filter(x => x[4] != null);
    },
  },

  /* -- world events -- */
  milair: {
    group: 'fast',
    every: HOUR,
    source: 'adsb.lol',
    url: 'https://adsb.lol/',
    async run() {
      const j = await get('https://api.adsb.lol/v2/mil');
      return (j.ac || [])
        .filter(a => a.lat != null)
        .map(a => [
          a.hex,
          (a.flight || '').trim(),
          a.r || '',
          a.t || '',
          r(a.lat),
          r(a.lon),
          a.alt_baro === 'ground' ? 0 : (a.alt_baro ?? null),
          Math.round(a.gs || 0),
          Math.round(a.track || 0),
        ]);
    },
  },
  gdelt: {
    group: 'fast',
    every: HOUR,
    source: 'GDELT 2.0 events',
    url: 'https://www.gdeltproject.org/',
    async run() {
      const last = await get('http://data.gdeltproject.org/gdeltv2/lastupdate.txt', { as: 'text' });
      const stamp = last.match(/(\d{14})\.export/)[1];
      const t0 = Date.UTC(
        +stamp.slice(0, 4),
        +stamp.slice(4, 6) - 1,
        +stamp.slice(6, 8),
        +stamp.slice(8, 10),
        +stamp.slice(10, 12),
      );
      const urls = Array.from({ length: 24 }, (_, i) =>
        new Date(t0 - i * 15 * 60e3).toISOString().replace(/[-:T]/g, '').slice(0, 14),
      ).map(s => `http://data.gdeltproject.org/gdeltv2/${s}.export.CSV.zip`);
      const best = new Map();
      for (const u of urls) {
        let t;
        try {
          t = unzipFirst(await get(u, { as: 'buffer', tries: 2 })).toString('utf8');
        } catch {
          continue;
        }
        for (const l of t.split('\n')) {
          const c = l.split('\t');
          if (c.length < 61 || c[25] !== '1') continue;
          const root = c[28];
          if (!['14', '17', '18', '19', '20'].includes(root)) continue;
          const lat = +c[56],
            lon = +c[57];
          if (!lat || !lon || c[51] === '1') continue;
          const key = c[60];
          const m = +c[31];
          if (!best.has(key) || best.get(key)[4] < m)
            best.set(key, [+root, c[52], r(lat, 2), r(lon, 2), m, c[59], c[60], c[6], c[16]]);
        }
      }
      const rows = [...best.values()].sort((a, b) => b[4] - a[4]).slice(0, 2500);
      if (!rows.length) throw new Error('no events');
      return {
        kind: { 14: 'Protest', 17: 'Coercion or arrest', 18: 'Assault', 19: 'Armed fighting', 20: 'Mass violence' },
        rows,
      };
    },
  },
  news: {
    group: 'fast',
    every: HOUR,
    source:
      'Sky News, Al Jazeera, CBC, NBC, ABC Australia, euronews, France 24, UN News, ReliefWeb, The New Humanitarian, Bellingcat, Krebs, The Hacker News',
    async run() {
      const feeds = [
        ['Sky News', 'https://feeds.skynews.com/feeds/rss/world.xml'],
        ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml'],
        ['CBC', 'https://www.cbc.ca/webfeed/rss/rss-world'],
        ['NBC News', 'https://feeds.nbcnews.com/nbcnews/public/world'],
        ['ABC Australia', 'https://www.abc.net.au/news/feed/51120/rss.xml'],
        ['euronews', 'https://www.euronews.com/rss?level=theme&name=news'],
        ['France 24', 'https://www.france24.com/en/rss'],
        ['UN News', 'https://news.un.org/feed/subscribe/en/news/all/rss.xml'],
        ['ReliefWeb', 'https://reliefweb.int/updates/rss.xml', 'aid'],
        ['UN humanitarian news', 'https://news.un.org/feed/subscribe/en/news/topic/humanitarian-aid/feed/rss.xml', 'aid'],
        ['The New Humanitarian', 'https://www.thenewhumanitarian.org/rss/all.xml', 'aid'],
        ['Bellingcat', 'https://www.bellingcat.com/feed/', 'investigation'],
        ['Krebs on Security', 'https://krebsonsecurity.com/feed/', 'cyber'],
        ['The Hacker News', 'https://thehackernews.com/feeds/posts/default', 'cyber'],
      ];
      const link = i => tag(i, 'link') || (i.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)/) || [])[1] || '';
      const parts = await settle(
        feeds.map(([n, u, k]) =>
          get(u, { as: 'text', timeout: 25e3 }).then(x =>
            items(x)
              .slice(0, 30)
              .map(i => {
                const at = new Date(tag(i, 'pubDate') || tag(i, 'published') || tag(i, 'dc:date'));
                return {
                  s: n,
                  k: k || 'world',
                  t: tag(i, 'title'),
                  d: tag(i, 'description').slice(0, 260),
                  u: link(i),
                  at: isNaN(at) ? null : at.toISOString(),
                };
              }),
          ),
        ),
      );
      const out = parts
        .flat()
        .filter(x => x.t && x.at && /^https?:/.test(x.u))
        .sort((a, b) => b.at.localeCompare(a.at));
      if (!out.length) throw new Error('no news');
      return out;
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
      }
      return [...us, ...unRows];
    },
  },
  chokepoints: {
    group: 'daily',
    every: DAY,
    source: 'IMF PortWatch',
    url: 'https://portwatch.imf.org/',
    async run() {
      const base = 'https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/';
      const q = async s => {
        for (let i = 0; i < 8; i++) {
          const j = await get(base + s);
          if (j.features) return j.features.map(f => ({ ...f.attributes, ...f.geometry }));
          await sleep(9000);
        }
        throw new Error('PortWatch quota is used up');
      };
      const daily = await q(
        'Daily_Chokepoints_Data/FeatureServer/0/query?where=1%3D1&outFields=date,portname,n_total,n_tanker,n_container&orderByFields=date%20DESC&resultRecordCount=1700&f=json',
      );
      const by = {};
      for (const d of daily)
        (by[d.portname] ||= []).push([
          typeof d.date === 'number' ? new Date(d.date).toISOString().slice(0, 10) : String(d.date).slice(0, 10),
          d.n_total,
          d.n_tanker,
          d.n_container,
        ]);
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
    source: 'OpenCelliD (CC BY-SA 4.0)',
    url: 'https://opencellid.org/',
    async run() {
      const { parquetMetadataAsync, parquetRead, compressors } = await import('../vendor/hyparquet.js');
      const list = await get('https://huggingface.co/api/datasets/yuiseki/opencellid/tree/main?recursive=true');
      const f = list.filter(x => /cell_towers\.parquet$/.test(x.path)).sort((a, b) => b.path.localeCompare(a.path))[0];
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
              if (!lat && !lon) continue;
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
      const dir = path.join(OUT, 'cells');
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
      console.log(`   ${total} cells, ${tiles.size} tiles`);
      return {
        total,
        snapshot: f.path.split('/')[1],
        rows: [...grid].map(([k, n]) => {
          const [a, o] = k.split(',').map(Number);
          return [r((a + 0.5) / 4), r((o + 0.5) / 4), n];
        }),
      };
    },
  },
};

/* ---------- runner ---------- */
export const countOf = data =>
  Array.isArray(data)
    ? data.length
    : (data.total ?? (data.rows || data.cables || data.orbits || data.stars || Object.keys(data)).length);
/** An empty or much smaller answer is a fault at the source far more often than real news, so the older copy stays. */
export function tooFew(id, j, count, prev, now = Date.now()) {
  if (count < (j.min ?? 1)) throw new Error(`only ${count} items came back, at least ${j.min ?? 1} expected`);
  const had = prev ? countOf(prev.data) : 0,
    share = j.keep ?? (j.every >= DAY ? 0.6 : 0);
  // after two weeks of the same smaller answer it is taken as the truth
  if (share && had > 20 && count < had * share && now - Date.parse(prev.updated) < 14 * DAY)
    throw new Error(`only ${count} items came back, the older copy has ${had}`);
}
export async function main(argv) {
  const args = argv,
    group = args.find(a => a.startsWith('--group='))?.slice(8),
    force = args.includes('--force');
  const names = args.filter(a => !a.startsWith('--'));
  await fs.mkdir(OUT, { recursive: true });
  let manifest = {};
  try {
    manifest = await readJSON('manifest');
  } catch {
    /* first run */
  }
  const due = Object.keys(jobs).filter(id => {
    if (names.length) return names.includes(id);
    if (group && jobs[id].group !== group) return false;
    const m = manifest[id];
    return (
      force ||
      !m?.updated ||
      (m.v || 1) !== (jobs[id].v || 1) ||
      (id === 'cells' && !existsSync(path.join(OUT, 'cells'))) ||
      Date.now() - Date.parse(m.updated) > jobs[id].every * 0.9
    );
  });
  const queue = [...due];
  let failed = 0;
  async function worker() {
    while (queue.length) {
      const id = queue.shift(),
        j = jobs[id],
        t = Date.now();
      try {
        const prev = await readJSON(id).catch(() => null),
          extra = {},
          data = await j.run({ prev, extra }),
          updated = new Date().toISOString(),
          count = countOf(data);
        tooFew(id, j, count, prev);
        const body = JSON.stringify({ updated, source: j.source, url: j.url, ...extra, data });
        // written beside the old file first, so that a run that is cut off never leaves half a file
        const file = path.join(OUT, id + '.json');
        await fs.writeFile(file + '.new', body);
        await fs.rename(file + '.new', file);
        manifest[id] = { updated, source: j.source, url: j.url, group: j.group, count, bytes: body.length, ok: true, v: j.v };
        console.log(
          `ok   ${id.padEnd(12)} ${String(count).padStart(7)} items ${(body.length / 1024).toFixed(0).padStart(6)} KB ${((Date.now() - t) / 1000).toFixed(1)}s`,
        );
      } catch (e) {
        failed++;
        manifest[id] = {
          ...manifest[id],
          source: j.source,
          url: j.url,
          group: j.group,
          ok: false,
          error: e.message,
          tried: new Date().toISOString(),
        };
        console.warn(`FAIL ${id.padEnd(12)} ${e.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  let latest = {};
  try {
    latest = await readJSON('manifest');
  } catch {
    /* none */
  }
  for (const id of due) latest[id] = manifest[id];
  await fs.writeFile(path.join(OUT, 'manifest.json'), JSON.stringify(latest, null, 1));
  console.log(`${due.length - failed} of ${due.length} sources updated`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2));
  process.exit(0);
}
