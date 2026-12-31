// Builds data/universe/small/ and the small parts of data/universe/core/: asteroids, comets and the shapes of small bodies.
//   node scripts/universe/small.mjs rocks|comets|shapes [--cache=folder]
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

const JOBS = { rocks };
if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const j of args.filter(a => !a.startsWith('--'))) {
    if (!JOBS[j]) throw new Error('No such part: ' + j);
    console.log(j);
    await JOBS[j]();
  }
