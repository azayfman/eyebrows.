// Builds data/universe/small/ and the small parts of data/universe/core/: asteroids, comets and the shapes of small bodies.
//   node scripts/universe/small.mjs rocks|comets|visits|probes|shapes|outlines [--cache=folder]
// What is downloaded stays in the cache folder, so a second run asks nobody. See docs/universe/small.md.
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2),
  flag = (k, v) => args.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? v,
  ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  OUT = path.join(ROOT, 'data/universe'),
  CACHE = path.resolve(flag('cache', path.join(ROOT, '.cache-small')));
const wait = ms => new Promise(ok => setTimeout(ok, ms));

/** A file from the cache, or from its address (one request at a time, with a pause). */
export async function fetched(name, url) {
  const f = path.join(CACHE, name);
  try {
    return await fs.readFile(f);
  } catch {
    // not here yet
  }
  console.log('  asking for', name);
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(900e3) });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f + '.new', b);
  await fs.rename(f + '.new', f);
  await wait(1500);
  return b;
}
export async function save(name, body) {
  const f = path.join(OUT, name),
    b = name.endsWith('.gz') ? zlib.gzipSync(body, { level: 9 }) : body;
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, b);
  console.log(`  ${name}: ${(b.length / 1e6).toFixed(2)} MB`);
}

/* ---------- asteroids ---------- */
const API = 'https://ssd-api.jpl.nasa.gov/sbdb_query.api',
  EPOCH = 2461200.5 - 2451545, // the day JPL gives most orbits for, in days since 2000
  GM = 0.00029591220828411956;
// How each kind of orbit is stored. The order is known to js/universe/layers/rocks.js
export const CLASSES = ['IEO', 'ATE', 'APO', 'AMO', 'MCA', 'IMB', 'MBA', 'OMB', 'TJN', 'CEN', 'TNO', 'AST'];
// Bodies that layers/planets.js shows: dwarf planets and other very large ones
const LARGE = new Set(
  '1 4 28978 50000 55565 90377 90482 120347 134340 136108 136199 136472 174567 208996 225088 307261 532037'.split(' '),
);
// What the surface is like, from its spectrum: 1 dark with carbon, 2 stony, 3 metal, 4 dark red, 5 from a melted crust, 6 bright
const surface = s =>
  !s
    ? 0
    : /^[CBFG]/.test(s)
      ? 1
      : /^[SQKLAR]/.test(s)
        ? 2
        : /^[MX]/.test(s)
          ? 3
          : /^[DPTZ]/.test(s)
            ? 4
            : /^[VJO]/.test(s)
              ? 5
              : /^E/.test(s)
                ? 6
                : 0;
/**
 * A name in 32 bits. Numbered: the number. Others: the top bit, then the parts of "2026 XO9".
 * The survey names "2040 P-L" and "3138 T-2" get the letters 25 and 26 to 28.
 */
export function code(pdes) {
  if (/^\d+$/.test(pdes)) return +pdes;
  let m = pdes.match(/^(\d{4}) ([A-Z])([A-Z])(\d*)$/);
  if (m)
    return (
      ((1 << 31) |
        ((m[1] - 1800) << 20) |
        ((m[2].charCodeAt(0) - 65) << 15) |
        ((m[3].charCodeAt(0) - 65) << 10) |
        +(m[4] || 0)) >>>
      0
    );
  m = pdes.match(/^(\d{4}) (P-L|T-[123])$/);
  if (m) return ((1 << 31) | ((26 + 'P123'.indexOf(m[2] === 'P-L' ? 'P' : m[2][2])) << 15) | +m[1]) >>> 0;
  return 0;
}
/** The same bodies in the same order as columns: 31 bytes for each. */
function piece(list) {
  const n = list.length,
    b = Buffer.alloc(16 + n * 31);
  b.write('ROCK', 0, 'latin1');
  b.writeUInt32LE(n, 4);
  b.writeDoubleLE(EPOCH, 8);
  let o = 16;
  const col = (size, put) => list.forEach(x => (put(x, o), (o += size))),
    turn = v => Math.round((((v % 360) + 360) % 360) * (2 ** 24 / 360)) % 2 ** 24,
    log = (v, k) => (v > 0 ? Math.max(1, Math.min(65535, Math.round(Math.log2(v * 1000) * k))) : 0);
  col(4, (x, o) => b.writeFloatLE(x.a, o));
  col(4, (x, o) => b.writeUInt32LE(x.code, o));
  for (const f of [
    x => turn(x.ma),
    x => turn(x.w),
    x => turn(x.om),
    x => Math.round((x.i / 180) * (2 ** 24 - 1)),
    x => Math.round(x.e * (2 ** 24 - 1)),
  ])
    col(3, (x, o) => b.writeUIntLE(f(x), o, 3));
  col(2, (x, o) => b.writeUInt16LE(Math.round((x.H + 5) * 100), o));
  col(2, (x, o) => b.writeUInt16LE(log(x.D, 3000), o)); // km
  col(2, (x, o) => b.writeUInt16LE(log(x.spin, 3000), o)); // hours
  col(1, (x, o) => b.writeUInt8(Math.min(255, Math.round((x.albedo || 0) * 250)), o));
  col(1, (x, o) => b.writeUInt8(CLASSES.indexOf(x.cls) | (x.type << 4) | (x.pha ? 128 : 0), o));
  return b;
}
async function rocks() {
  const fields =
      'spkid,full_name,pdes,name,neo,pha,sats,H,G,diameter,extent,albedo,rot_per,spec_B,spec_T,BV,epoch,e,a,q,i,om,w,ma,tp,class,moid',
    ask = (name, more) => fetched(`raw/${name}.json`, `${API}?fields=${fields}&full-prec=true&${more}`),
    where = (...l) => 'sb-cdata=' + encodeURIComponent(JSON.stringify({ AND: l })),
    // everything outside the middle of the belt, everything with a name, and the belt down to about 2 km
    lists = [
      ['named', 'sb-kind=a&' + where('name|DF')],
      ...['TNO', 'CEN', 'HYA', 'TJN', 'IEO', 'ATE', 'APO', 'AMO', 'AST', 'MCA', 'IMB', 'OMB'].map(c => [
        'c_' + c,
        `sb-class=${c}&sb-kind=a`,
      ]),
      ['mba1', 'sb-class=MBA&' + where('H|LT|15.5')],
      ['mba2', 'sb-class=MBA&' + where('H|GE|15.5', 'H|LT|16.2')],
      ['mba3', 'sb-class=MBA&' + where('H|GE|16.2', 'H|LT|16.7')],
    ],
    all = new Map();
  for (const [name, more] of lists) {
    const j = JSON.parse(await ask(name, more)),
      at = Object.fromEntries(j.fields.map((f, i) => [f, i]));
    for (const r of j.data) {
      const g = f => r[at[f]],
        pdes = g('pdes'),
        x = {
          pdes,
          code: code(pdes),
          name: g('name'),
          full: g('full_name').trim(),
          cls: g('class'),
          pha: g('pha') === 'Y',
          moons: +g('sats') || 0,
          H: g('H') == null ? NaN : +g('H'),
          D: +g('diameter') || 0,
          extent: g('extent'),
          albedo: +g('albedo') || 0,
          spin: +g('rot_per') || 0,
          type: surface(g('spec_B') || g('spec_T')),
          ...Object.fromEntries(['a', 'e', 'i', 'om', 'w', 'ma', 'epoch'].map(k => [k, +g(k)])),
        };
      if (all.has(pdes) || LARGE.has(pdes) || !x.code || !CLASSES.includes(x.cls) || !(x.e < 1) || !(x.a > 0)) continue;
      if (!Number.isFinite(x.H)) x.H = x.D ? 5 * Math.log10(1329 / x.D / Math.sqrt(x.albedo || 0.1)) : 22;
      // brought to one common day along the plain orbit
      x.ma += (EPOCH - (x.epoch - 2451545)) * Math.sqrt(GM) * x.a ** -1.5 * (180 / Math.PI);
      all.set(pdes, x);
    }
    console.log(`  ${name}: ${j.data.length}, together ${all.size}`);
  }
  const list = [...all.values()],
    near = new Set(['IEO', 'ATE', 'APO', 'AMO']),
    far = new Set(['CEN', 'TNO']),
    named = list.filter(x => x.name).sort((a, b) => a.code - b.code),
    // for the first picture and without a connection: all that have a name, all beyond Jupiter, the largest of the rest
    first = list.filter(x => !x.name && (far.has(x.cls) || x.D > 40 || (near.has(x.cls) ? x.H < 18 : x.H < 11.6))),
    // the rest from large to small; small ones near the Earth count as much as larger ones in the belt
    weight = x => x.H - (near.has(x.cls) ? 8 : x.cls === 'TJN' ? 1 : x.cls === 'MCA' ? 2 : 0),
    had = new Set([...named, ...first]),
    rest = list.filter(x => !had.has(x)).sort((a, b) => weight(a) - weight(b));
  await save('core/small-rocks.bin.gz', piece([...named, ...first]));
  await save('core/small-names.txt.gz', named.map(x => x.name).join('\n'));
  // what does not fit into the columns: exact sizes and moons
  await save(
    'core/small-more.json.gz',
    JSON.stringify(
      Object.fromEntries(list.filter(x => x.code && (x.extent || x.moons)).map(x => [x.code, [x.extent || 0, x.moons]])),
    ),
  );
  const SIZE = 60000,
    pieces = Math.ceil(rest.length / SIZE);
  for (let i = 0; i < pieces; i++) await save(`small/rocks-${i + 1}.bin.gz`, piece(rest.slice(i * SIZE, (i + 1) * SIZE)));
  const kinds = {};
  for (const x of list) kinds[x.cls] = (kinds[x.cls] || 0) + 1;
  await save(
    'small/rocks.json',
    JSON.stringify({
      made: new Date().toISOString().slice(0, 10),
      named: named.length,
      first: named.length + first.length,
      total: list.length,
      pieces,
      kinds,
    }),
  );
  console.log(kinds);
}

/* ---------- comets ---------- */
/**
 * One row for each: id, name, letter (P returns, C does not or not soon, D lost, I from another star), e, q, i, node, perihelion,
 * day of the closest point, total brightness and its slope, brightness of the nucleus, kilometres across,
 * hours for a turn, 1 when the orbit was worked out for the day the file was made.
 */
async function comets() {
  const table = b => {
      const { fields, data } = JSON.parse(b);
      return data.map(r => Object.fromEntries(fields.map((f, i) => [f, r[i]])));
    },
    fields =
      'spkid,full_name,pdes,name,prefix,M1,M2,K1,K2,PC,diameter,extent,albedo,rot_per,epoch,e,a,q,i,om,w,ma,tp,per_y,class,moid',
    list = table(await fetched('raw/comets.json', `${API}?fields=${fields}&sb-kind=c&full-prec=true`)),
    // those that JPL keeps among the asteroids though they came from another star
    odd = table(
      await fetched(
        'raw/c_HYA.json',
        `${API}?fields=spkid,full_name,pdes,name,H,diameter,rot_per,epoch,e,a,q,i,om,w,ma,tp,class&full-prec=true&sb-class=HYA`,
      ),
    ).filter(o => o.pdes === '2017 U1'),
    // the numbers of visitors from other stars, which JPL's list leaves out
    alien = { '2017 U1': "1I/'Oumuamua", '2019 Q4': '2I/Borisov', '2025 N1': '3I/ATLAS' },
    n = (v, k) => (v == null || v === '' ? null : +(+v).toFixed(k));
  // The Minor Planet Center has fresh orbits of all that can be seen in these years; JPL's are often from their last visit
  const fresh = new Map();
  for (const l of (await fetched('raw/CometEls.txt', 'https://www.minorplanetcenter.net/iau/MPCORB/CometEls.txt'))
    .toString('latin1')
    .split('\n')) {
    if (l.length < 110) continue;
    const [y, m, d, q, e, w, om, i, , H, G] = l.slice(14, 100).trim().split(/\s+/),
      name = l.slice(102, 158).trim(),
      tp = Date.UTC(+y, m - 1, 1) / 864e5 - 10957.5 + (+d - 1);
    if (+q > 0 && Number.isFinite(tp))
      fresh.set(name.match(/^(\d+[PDI])/)?.[1] || name.split(' (')[0], { name, tp, q, e, w, om, i, H, G });
  }
  let renewed = 0;
  const rows = [...odd, ...list]
    .filter(o => +o.q > 0 && o.tp)
    .map(o => {
      const full = o.full_name.trim(),
        id = (alien[o.pdes] || full).replace(/'/g, 'ʻ'),
        key = id.match(/^(\d+[PDI])\//)?.[1] || full.split(' (')[0],
        f = fresh.get(key);
      fresh.delete(key);
      if (f) renewed++;
      return [
        id,
        alien[o.pdes] ? 'I' : o.prefix || 'C',
        ...(f
          ? [n(f.e, 6), n(f.q, 6), n(f.i, 4), n(f.om, 4), n(f.w, 4), n(f.tp, 4)]
          : [n(o.e, 8), n(o.q, 7), n(o.i, 5), n(o.om, 5), n(o.w, 5), n(+o.tp - 2451545, 4)]),
        n(o.M1 ?? f?.H, 1),
        n(o.M1 != null ? o.K1 : f && 2.5 * f.G, 1),
        n(o.M2 ?? o.H, 1),
        n(o.diameter, 2),
        n(o.rot_per, 2),
        f ? 1 : 0,
        ...(alien[o.pdes] ? [full] : []),
      ];
    });
  for (const f of fresh.values())
    rows.push([
      f.name,
      /^(\d+)?P/.test(f.name) ? 'P' : 'C',
      n(f.e, 6),
      n(f.q, 6),
      n(f.i, 4),
      n(f.om, 4),
      n(f.w, 4),
      n(f.tp, 4),
      n(f.H, 1),
      n(2.5 * f.G, 1),
      null,
      null,
      null,
      1,
    ]);
  console.log(`  ${renewed} with a fresh orbit, ${fresh.size} that JPL does not have`);
  await save(
    'small/comets.json.gz',
    JSON.stringify({
      made: new Date().toISOString().slice(0, 10),
      source: 'NASA/JPL Small-Body Database, Minor Planet Center',
      fields: ['id', 'sort', 'e', 'q', 'i', 'node', 'peri', 'tp', 'M1', 'K1', 'M2', 'km', 'spin', 'fresh', 'also'],
      rows,
    }),
  );
  console.log(`  ${rows.length} comets`);
  await visits();
}

// Comets that people look up in the past or that a craft has visited
const FAMOUS = '1P 2P 9P 12P 17P 19P 29P 46P 55P 67P 73P 81P 96P 103P 109P 153P'.split(' ');
/**
 * The planets change the path of a comet at every lap, so one set of numbers is right for one visit only. For the famous ones
 * JPL Horizons gives the numbers of every visit to the Sun since 1890 (Halley: since 240 BC) and of the next ones.
 * Adds to comets.json.gz: visits: { "67P": [[e, q, i, node, perihelion, day of the closest point], ...] }.
 */
async function visits() {
  const NEW = -40177, // 1890, as days since 2000
    END = 36525, // 2100
    day = d => (d + 2451545).toFixed(4),
    ask = async (name, q) =>
      JSON.parse(
        await fetched(
          `raw/visits/${name}.json`,
          'https://ssd.jpl.nasa.gov/api/horizons.api?format=json&' +
            Object.entries(q)
              .map(([k, v]) => `${k}=${encodeURIComponent(`'${v}'`)}`)
              .join('&'),
        ),
      ).result,
    elements = async (name, rec, times) => {
      const t = await ask(name, {
        COMMAND: rec + ';',
        OBJ_DATA: 'NO',
        EPHEM_TYPE: 'ELEMENTS',
        CENTER: '500@10',
        OUT_UNITS: 'AU-D',
        CSV_FORMAT: 'YES',
        TIME_TYPE: 'TDB',
        ...times,
      });
      // EC, QR, IN, OM, W, Tp
      return (t.split('$$SOE')[1]?.split('$$EOE')[0] || '')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map(l => l.split(',').slice(2, 8).map(Number))
        .map(([e, q, i, om, w, tp]) => [e, q, i, om, w, tp - 2451545]);
    },
    all = {};
  for (const des of FAMOUS) {
    // one entry for each visit whose numbers JPL has worked out on their own: number, year
    const found = [...(await ask(`${des}-list`, { COMMAND: `DES=${des};` })).matchAll(/^\s+(9\d{7})\s+(-?\d+)\s+(\S+)/gm)]
      .filter(m => m[3] === des)
      .map(m => [m[1], (+m[2] - 2000) * 365.25]);
    const got = [];
    for (const [k, [rec, about]] of found.entries()) {
      const next = found[k + 1]?.[1] ?? Infinity,
        [first] = await elements(`${des}-${rec}`, rec, {
          START_TIME: 'JD' + day(about),
          STOP_TIME: 'JD' + day(about + 2),
          STEP_SIZE: '1d',
        }),
        lap = 365.25 * (first[1] / (1 - first[0])) ** 1.5,
        // from its first visit, or a little before the first one known, up to the next entry
        from = k ? about - 0.75 * lap : Math.max(des === '1P' ? -Infinity : NEW, about - (des === '1P' ? 1 : 12) * lap),
        to = Math.min(next + 0.75 * lap, END);
      if (to <= from) continue;
      const seen = [];
      for (const row of await elements(`${des}-${rec}-way`, rec, {
        START_TIME: 'JD' + day(from),
        STOP_TIME: 'JD' + day(to),
        STEP_SIZE: `${Math.max(10, Math.round(lap / 24))}d`,
      }))
        if (!seen.some(t => Math.abs(t - row[5]) < 0.4 * lap)) seen.push(row[5]);
      const inside = seen.filter(t => t > from && t < to);
      if (!inside.length) continue;
      for (const row of await elements(`${des}-${rec}-near`, rec, { TLIST_TYPE: 'JD', TLIST: inside.map(day).join(' ') }))
        got.push([Math.abs(row[5] - about), lap, row]);
    }
    // where two entries tell of the same visit, the one made for it counts
    const kept = [];
    for (const [, lap, row] of got.sort((a, b) => a[0] - b[0]))
      if (!kept.some(k => Math.abs(k[5] - row[5]) < 0.4 * lap)) kept.push(row);
    all[des] = kept.sort((a, b) => a[5] - b[5]).map(r => r.map((x, i) => +x.toFixed([8, 7, 5, 5, 5, 4][i])));
    console.log(' ', des, all[des].length, 'visits', all[des].map(r => Math.floor(2000 + r[5] / 365.25)).join(' '));
  }
  const file = path.join(OUT, 'small/comets.json.gz'),
    data = JSON.parse(zlib.gunzipSync(await fs.readFile(file)));
  await save('small/comets.json.gz', JSON.stringify({ ...data, visits: all }));
}

/* ---------- spacecraft that the solar system tab does not have ---------- */
// number at JPL, name, launch, who, what it did, where it stayed or that it drifts on, from when one point a month is enough, and the
// day after which it circled its last goal
const PROBES = [
  ['-23', 'Pioneer 10', '1972-03-02', 'NASA', 'The first craft to cross the asteroid belt and to fly past Jupiter, in 1973. Its last signal came in January 2003.', 'free', '1974-06-01'],
  ['-24', 'Pioneer 11', '1973-04-05', 'NASA', 'The first craft to fly past Saturn, in 1979. It has been silent since 1995.', 'free', '1980-01-01'],
  ['-55', 'Ulysses', '1990-10-06', 'ESA / NASA', 'Looked at the poles of the Sun, on an orbit that Jupiter had tilted upright. Switched off in 2009.', 'free'],
  ['-227', 'Kepler', '2009-03-07', 'NASA', 'Found more than 2,700 planets of other stars by watching one piece of the sky. It ran out of fuel in 2018 and follows the Earth around the Sun.', 'free'],
  ['-79', 'Spitzer', '2003-08-25', 'NASA', 'A telescope for the light of warm things: dust, faint cool stars and planets. Switched off in 2020, it falls further and further behind the Earth.', 'free'],
  ['-203', 'Dawn', '2007-09-27', 'NASA', 'Circled the two largest bodies of the asteroid belt: Vesta in 2011 and Ceres from 2015. It is still there, without fuel.', '1', '', '2015-03-06'],
  ['-226', 'Rosetta', '2004-03-02', 'ESA', 'Followed the comet 67P/Churyumov-Gerasimenko for two years, set down the lander Philae and ended on its surface in 2016.', '67P'],
  ['-82', 'Cassini', '1997-10-15', 'NASA / ESA / ASI', 'Circled Saturn for 13 years, set down Huygens on Titan and ended in the clouds of Saturn in September 2017.', 'end'],
  ['-37', 'Hayabusa2', '2014-12-03', 'JAXA', 'Brought back a sample of the asteroid Ryugu in 2020 and flies on to a smaller one.', 'free'],
  ['-21', 'SOHO', '1995-12-02', 'ESA / NASA', 'Has watched the Sun since 1996, from a place 1.5 million km in front of the Earth. Thousands of comets were found in its pictures.', ''],
  ['-139479', 'Gaia', '2013-12-19', 'ESA', 'Measured where nearly two billion stars are and how they move. Most stars in this picture stand where Gaia found them. Switched off in 2025.', 'free'],
  ['-680', 'Euclid', '2023-07-01', 'ESA', 'Maps more than a billion galaxies to find out how dark matter and dark energy shape the universe.', ''],
]; // prettier-ignore
async function probes() {
  const { horizons, thin, pack, settle } = await import('../orbits.mjs'),
    day = 864e5,
    out = [],
    ask = async url =>
      JSON.parse(
        await fetched(
          `raw/hor/${url
            .replace(/^[^?]*\?/, '')
            .replace(/[^\w.-]+/g, '_')
            .slice(-190)}.json`,
          url,
        ),
      );
  for (const [id, n, launch, who, note, then, slow, last] of PROBES) {
    try {
      const from = Date.parse(launch) + 2 * day,
        turn = slow && Date.parse(slow),
        end = Date.UTC(2050, 0, 1),
        all = await horizons(
          ask,
          id,
          turn
            ? [
                [from, turn, '1d'],
                [turn, end, '30d'],
              ]
            : [[from, end, '1d']],
        ),
        { rows, then: at } = settle(all.filter(q => !last || q[0] < Date.parse(last) / day - 10957.5)),
        c = { id, n, launch, who, note, p: pack(thin(rows, last ? 3e-4 : 2e-5)) };
      if (then === 'free') c.free = true;
      else if (then === 'end') c.gone = true;
      else if (then) c.then = then;
      out.push(c);
      console.log(`  ${n}: ${rows.length} days, kept ${c.p.length}${at ? ', stays at ' + at : ''}`);
    } catch (e) {
      console.log('  ', n, e.message);
    }
  }
  await save('small/probes.json.gz', JSON.stringify(out));
}

/* ---------- shapes ---------- */
const NAIF = 'https://naif.jpl.nasa.gov/pub/naif/',
  ESA = 'https://spiftp.esac.esa.int/data/SPICE/';
// name, file in the cache, triangles to keep, where it comes from
const SHAPES = [
  ['bennu', 'bennu.bds', 40000, NAIF + 'ORX/kernels/dsk/bennu_g_03250mm_alt_obj_0000n00000_v021.bds'],
  ['ryugu', 'ryugu.bds', 40000, NAIF + 'pds/pds4/hyb2/hyb2_spice/spice_kernels/dsk/ryugu_shape_spc_200k_v20200323.bds'],
  ['eros', 'eros.bds', 36000, NAIF + 'generic_kernels/dsk/asteroids/eros/near-a-msi-5-erosshape-v1_0_64q.bds'],
  ['itokawa', 'itokawa.bds', 36000, NAIF + 'generic_kernels/dsk/asteroids/itokawa/hay_a_amica_5_itokawashape_v1_0_64q.bds'],
  ['67p', 'cg.obj', 60000, ESA + 'ROSETTA/kernels/dsk/ROS_CG_K200_OSPGDLR_N_V1.OBJ'],
  ['donaldjohanson', 'donaldjohanson.bds', 30000, NAIF + 'LUCY/kernels/dsk/lcy_donj_k548_iso20m_v10.bds'],
  [
    'didymos',
    'didymos.bds',
    20000,
    NAIF + 'pds/pds4/dart/dart_spice/spice_kernels/dsk/didymos_g_04657mm_spc_0000n00000_v003.bds',
  ],
  [
    'dimorphos',
    'dimorphos.bds',
    16000,
    NAIF + 'pds/pds4/dart/dart_spice/spice_kernels/dsk/dimorphos_g_00972mm_spc_0000n00000_v004.bds',
  ],
  ['phobos', 'phobos.obj', 40000, ESA + 'MARS-EXPRESS/kernels/dsk/PHOBOS_K275_DLR_V02.OBJ'],
  ['deimos', 'deimos.obj', 5200, ESA + 'MARS-EXPRESS/kernels/dsk/DEIMOS_K005_THO_V01.OBJ'],
  ['steins', 'ROS_ST_K020_OSPCLAM_U_V1.OBJ', 14000, ESA + 'ROSETTA/kernels/dsk/ROS_ST_K020_OSPCLAM_U_V1.OBJ'],
  ['lutetia', 'ROS_LU_K025_OSPCLAM_U_V1.OBJ', 20000, ESA + 'ROSETTA/kernels/dsk/ROS_LU_K025_OSPCLAM_U_V1.OBJ'],
  ['tempel1', 'TEMPEL1_9P_K032_THO_V01.OBJ', 20000, ESA + 'ROSETTA/kernels/dsk/TEMPEL1_9P_K032_THO_V01.OBJ'],
  ['apophis', 'apophis.bds', 4000, NAIF + 'ORX/kernels/dsk/apophis_g_25000mm_rad_obj_0000n00000_v001.bds'],
  ['psyche', 'psyche.bds', 3300, NAIF + 'PSYCHE/kernels/dsk/psyche_shepard2021_k003_v1.bds'],
];
async function shapes() {
  const S = await import('./shapes.mjs');
  for (const [name, file, want, url] of SHAPES) {
    const b = await fetched('shapes/' + file, url);
    let m = file.endsWith('.bds') ? S.readDsk(b) : S.readObj(b.toString('latin1'));
    const size = m.v.reduce((a, x) => Math.max(a, Math.abs(x)), 0),
      full = m.t.length / 3;
    m = S.weld(m, size * 1e-7);
    if (m.t.length / 3 > want) m = S.reduce(m, want);
    const c = S.middle(m);
    if (c.vol < 0) throw new Error(name + ' is inside out');
    for (let i = 0; i < m.v.length; i++) m.v[i] -= c.m[i % 3];
    await save(`small/shapes/${name}.bin.gz`, S.packMesh(m));
    console.log(
      `    ${full} triangles, kept ${m.t.length / 3}; as large as a ball ${(2 * Math.cbrt((3 * c.vol) / 4 / Math.PI)).toFixed(3)} km across`,
    );
  }
}

/**
 * Outlines of thousands of asteroids from DAMIT (Astronomical Institute of Charles University, CC BY 4.0), made light: distances
 * from the middle along fixed directions. Needs the unpacked shape.txt and spin.txt of a complete export in <cache>/damit2/ and
 * the table of asteroids in <cache>/raw/damit_ast.csv, both from damit.cuni.cz/projects/damit/exports.
 */
async function outlines() {
  const S = await import('./shapes.mjs'),
    N = 9, // points along the side of a cube, less one
    LOW = 0.35,
    HIGH = 2.2, // in radii of a ball of the same volume
    root = path.join(CACHE, 'damit2'),
    numbers = new Map(
      (await fs.readFile(path.join(CACHE, 'raw/damit_ast.csv'), 'utf8'))
        .split('\n')
        .slice(1)
        .map(l => l.split(','))
        .filter(c => +c[1] > 0)
        .map(c => [c[0].replace(/\D/g, ''), +c[1]]),
    ),
    dirs = [],
    out = [];
  for (let side = 0; side < 6; side++)
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) {
        const k = side >> 1,
          d = [0, 0, 0];
        d[k] = side & 1 ? 1 : -1;
        d[(k + 1) % 3] = Math.tan(((i / N) * 2 - 1) * (Math.PI / 4));
        d[(k + 2) % 3] = Math.tan(((j / N) * 2 - 1) * (Math.PI / 4));
        const l = Math.hypot(...d);
        dirs.push(d.map(x => x / l));
      }
  for (const dir of await fs.readdir(root)) {
    const number = numbers.get(dir.replace(/\D/g, ''));
    if (!number) continue;
    // the newest model that has both parts
    const models = (await fs.readdir(path.join(root, dir))).sort((a, b) => b.replace(/\D/g, '') - a.replace(/\D/g, ''));
    for (const m of models) {
      try {
        const at = path.join(root, dir, m),
          spin = (await fs.readFile(path.join(at, 'spin.txt'), 'latin1')).trim().split(/\s+/).map(Number),
          lines = (await fs.readFile(path.join(at, 'shape.txt'), 'latin1'))
            .trim()
            .split('\n')
            .map(l => l.trim().split(/\s+/).map(Number)),
          [nv, nf] = lines[0],
          v = Float64Array.from(lines.slice(1, nv + 1).flat()),
          t = Uint32Array.from(lines.slice(nv + 1, nv + nf + 1).flatMap(f => f.slice(0, 3).map(x => x - 1)));
        if (spin.length < 5 || spin.slice(0, 5).some(x => !Number.isFinite(x)) || v.length !== 3 * nv || t.length !== 3 * nf)
          continue;
        const c = S.middle({ v, t }),
          R = Math.cbrt((3 * Math.abs(c.vol)) / 4 / Math.PI);
        if (!(R > 0)) continue;
        for (let i = 0; i < v.length; i++) v[i] = (v[i] - c.m[i % 3]) / R;
        const far = new Float64Array(dirs.length);
        // how far out the surface lies along each direction
        for (let f = 0; f < t.length; f += 3) {
          const [a, b, d] = [3 * t[f], 3 * t[f + 1], 3 * t[f + 2]],
            e1 = [v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]],
            e2 = [v[d] - v[a], v[d + 1] - v[a + 1], v[d + 2] - v[a + 2]],
            n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]],
            na = n[0] * v[a] + n[1] * v[a + 1] + n[2] * v[a + 2],
            // the parts of a direction along the three corners
            x = (p, q) => [
              v[p + 1] * v[q + 2] - v[p + 2] * v[q + 1],
              v[p + 2] * v[q] - v[p] * v[q + 2],
              v[p] * v[q + 1] - v[p + 1] * v[q],
            ],
            s = [x(b, d), x(d, a), x(a, b)];
          for (let i = 0; i < dirs.length; i++) {
            const q = dirs[i],
              w = n[0] * q[0] + n[1] * q[1] + n[2] * q[2];
            if (w * na <= 0) continue;
            const u = s.map(k => k[0] * q[0] + k[1] * q[1] + k[2] * q[2]);
            if ((u[0] > -1e-9 && u[1] > -1e-9 && u[2] > -1e-9) || (u[0] < 1e-9 && u[1] < 1e-9 && u[2] < 1e-9))
              far[i] = Math.max(far[i], na / w);
          }
        }
        if (far.some(x => !(x > 0.1))) continue;
        out.push([number, spin, far]);
        break;
      } catch {
        // half a model: the next one
      }
    }
  }
  out.sort((a, b) => a[0] - b[0]);
  const PER = 2500,
    files = [];
  for (let k = 0; k < out.length; k += PER) {
    const part = out.slice(k, k + PER),
      size = 32 + dirs.length,
      b = Buffer.alloc(part.length * size);
    part.forEach(([number, spin, far], i) => {
      const o = i * size;
      b.writeUInt32LE(number, o);
      b.writeFloatLE(spin[0], o + 4);
      b.writeFloatLE(spin[1], o + 8);
      b.writeFloatLE(spin[4], o + 12);
      b.writeDoubleLE(spin[2], o + 16);
      b.writeDoubleLE(spin[3] - 2451545, o + 24);
      far.forEach((x, j) => (b[o + 32 + j] = Math.max(0, Math.min(255, Math.round(((x - LOW) / (HIGH - LOW)) * 255)))));
    });
    await save(`small/shapes/outlines-${files.length + 1}.bin.gz`, b);
    files.push([part[0][0], part.at(-1)[0]]);
  }
  await save(
    'small/shapes/outlines.json',
    JSON.stringify({
      made: new Date().toISOString().slice(0, 10),
      source: 'DAMIT, CC BY 4.0',
      n: N,
      low: LOW,
      high: HIGH,
      files,
    }),
  );
  console.log(`  ${out.length} outlines`);
}

const JOBS = { rocks, comets, visits, probes, shapes, outlines };
if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const j of args.filter(a => !a.startsWith('--'))) {
    if (!JOBS[j]) throw new Error('No such part: ' + j);
    console.log(j);
    await JOBS[j]();
  }
