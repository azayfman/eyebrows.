// Writes js/core/isles.js: the land that the outlines of the countries leave in the sea or give to another country (small islands, tips
// of land, whole archipelagos), in squares with the country that each belongs to. So a spot on Capri or Kastellorizo is told right also
// where no map tiles are at hand.
//
// It compares two things at every stretch of coast in the world: what countryAt() in js/core/geo.js says without this list, and what the
// coastlines of OpenStreetMap (ODbL) say together with country-coder, the outlines that editors of OpenStreetMap use to tell in which
// country an island lies (ISC licence). Run it by hand after scripts/places.mjs or when data/countries.json has changed. It takes about
// ten minutes and a folder with these two files:
//   land_polygons.shp   from https://osmdata.openstreetmap.de/download/land-polygons-complete-4326.zip (900 MB, 1.3 GB unpacked)
//   borders.json        src/data/borders.json of the package @rapideditor/country-coder (npm pack @rapideditor/country-coder)
//   node scripts/isles.mjs <folder>
import fs from 'node:fs';
import path from 'node:path';

const DIR = process.argv[2];
if (!DIR) throw new Error('Which folder has land_polygons.shp and borders.json?');
const ROOT = new URL('../', import.meta.url),
  N = 100, // small squares to a degree, each about a kilometre
  W = 360 * N,
  H = 180 * N,
  WIDE = 5; // small squares to the side of a large one

/* ---- whose the land is ---- */
const COUNTRIES = JSON.parse(fs.readFileSync(new URL('data/countries.json', ROOT))).data,
  known = new Set(COUNTRIES.map(c => c.a2)),
  // parts that data/countries.json counts to a country, and the British bases on Cyprus, which the app does not tell apart
  PART = { GP: 'FR', MQ: 'FR', RE: 'FR', GF: 'FR', YT: 'FR', FX: 'FR', CP: 'FR', BQ: 'NL', SJ: 'NO', BV: 'NO', CX: 'AU', CC: 'AU', TK: 'NZ', UM: 'US', IC: 'ES', EA: 'ES', DG: 'IO', CQ: 'GG', AC: 'SH', TA: 'SH', XD: 'CY' }, // prettier-ignore
  OWN = new Set(['TF', 'SH', 'GG', 'IO', 'XD']), // these have no outline of their own there, only the islands that belong to them
  UNSURE = [
    // claimed by several countries, or held by several: west, south, east, north
    [111, 6.9, 115.95, 12.5], // Spratly Islands
    [115.95, 8, 116.9, 12.5],
    [117.6, 15, 117.9, 15.3], // Scarborough Shoal
    [27.1, 37, 27.2, 37.1], // Imia or Kardak
    [-67.15, 44.45, -67.05, 44.55], // Machias Seal Island
  ],
  rows = Array.from({ length: H }, () => []); // for each row of small squares: [from, to, country], in numbers of squares
for (const { properties: p, geometry: g } of JSON.parse(fs.readFileSync(path.join(DIR, 'borders.json'))).features) {
  if (!g) continue;
  const held = p.iso1A2 || p.groups?.find(x => OWN.has(x)) || p.country,
    code = PART[held] || held;
  if (!known.has(code) || p.nameEn === 'Crimea') continue; // Northern Cyprus, Bir Tawil, Gibraltar: the app tells of them on its own
  for (const rings of g.coordinates) {
    const cuts = new Map();
    for (const r of rings)
      for (let i = 1; i < r.length; i++) {
        const [[px, py], [x, y]] = [r[i - 1], r[i]],
          [a, b] = [(py + 90) * N - 0.5, (y + 90) * N - 0.5];
        for (let n = Math.max(0, Math.ceil(Math.min(a, b))); n < Math.min(H, Math.ceil(Math.max(a, b))); n++)
          (cuts.get(n) || cuts.set(n, []).get(n)).push((px + ((x - px) * (n - a)) / (b - a) + 180) * N - 0.5);
      }
    for (const [n, l] of cuts) {
      l.sort((a, b) => a - b);
      // the outlines end a little before the 180th meridian
      for (let i = 1; i < l.length; i += 2) rows[n].push([l[i - 1] < 2 ? 0 : l[i - 1], l[i] > W - 3 ? W : l[i], code]);
    }
  }
}
const unsure = new Set();
for (const [w, s, e, n] of UNSURE)
  for (let r = Math.floor((s + 90) * N); r < (n + 90) * N; r++)
    for (let c = Math.floor((w + 180) * N); c < (e + 180) * N; c++) unsure.add(r * W + c);
const whose = k => {
  const c = k % W;
  return unsure.has(k) ? undefined : rows[Math.floor(k / W)].find(([a, b]) => c >= a && c < b)?.[2];
};

/* ---- where land is ---- */
const bits = () => new Uint8Array((W * H) / 8),
  has = (b, k) => (b[k >> 3] >> (k & 7)) & 1,
  put = (b, k) => (b[k >> 3] |= 1 << (k & 7)),
  inside = bits(), // small squares whose middle is on land
  coast = bits(), // those that a coastline runs through
  main = bits(), // those with the coast of land that several countries share
  isle = new Map(); // the coast of islands that are all of one country: the country, or '' where islands of two meet in a square
{
  const file = fs.openSync(path.join(DIR, 'land_polygons.shp')),
    size = fs.fstatSync(file).size;
  let buf = Buffer.alloc(0),
    base = 0;
  /* Where the bytes from `at` on stand in the piece of the file that is in memory. */
  const have = (at, n) => {
    if (at < base || at + n > base + buf.length) {
      buf = Buffer.alloc(Math.min(Math.max(n, 2 ** 26), size - at));
      fs.readSync(file, buf, 0, buf.length, at);
      base = at;
    }
    return at - base;
  };
  for (let at = 100; at < size;) {
    const head = have(at, 8),
      long = 2 * buf.readInt32BE(head + 4),
      o = have(at + 8, long),
      rings = buf.readInt32LE(o + 36),
      starts = Array.from({ length: rings }, (_, i) => buf.readInt32LE(o + 44 + 4 * i)).concat(buf.readInt32LE(o + 40)),
      xy = o + 44 + 4 * rings,
      own = new Set(), // the squares along this coast
      mark = (x, y) =>
        own.add(
          Math.min(H - 1, Math.max(0, Math.floor((y + 90) * N))) * W + Math.min(W - 1, Math.max(0, Math.floor((x + 180) * N))),
        );
    for (let i = 0; i < rings; i++) {
      let px, py;
      for (let k = starts[i]; k < starts[i + 1]; k++) {
        const x = buf.readDoubleLE(xy + 16 * k),
          y = buf.readDoubleLE(xy + 16 * k + 8);
        mark(x, y);
        if (k > starts[i]) {
          const steps = Math.ceil(Math.max(Math.abs(x - px), Math.abs(y - py)) * 2.5 * N);
          for (let s = 1; s < steps; s++) mark(px + ((x - px) * s) / steps, py + ((y - py) * s) / steps);
          // at each row that this edge crosses, land begins or ends behind it
          const [a, b] = [(py + 90) * N - 0.5, (y + 90) * N - 0.5];
          for (let r = Math.max(0, Math.ceil(Math.min(a, b))); r < Math.min(H, Math.ceil(Math.max(a, b))); r++) {
            const c = Math.max(0, Math.ceil((px + ((x - px) * (r - a)) / (b - a) + 180) * N - 0.5)),
              q = r * W + c;
            if (c < W) inside[q >> 3] ^= 1 << (q & 7);
          }
        }
        [px, py] = [x, y];
      }
    }
    const codes = new Set([...own].map(whose));
    for (const k of own) {
      put(coast, k);
      if (codes.size > 1) put(main, k);
      else isle.set(k, isle.has(k) && isle.get(k) !== [...codes][0] ? '' : [...codes][0]);
    }
    if (codes.size > 1 && own.size < 2000) console.log('Shared:', [...codes].join(' '), own.size, at_(own.values().next().value));
    at += 8 + long;
  }
  for (let r = 0; r < H; r++)
    for (let c = 0, on = false; c < W; c++) {
      const q = r * W + c;
      if (has(inside, q)) on = !on;
      if (on) put(inside, q);
      else inside[q >> 3] &= ~(1 << (q & 7));
    }
}
function at_(k) {
  return [(Math.floor(k / W) + 0.5) / N - 90, ((k % W) + 0.5) / N - 180].map(v => v.toFixed(3)).join(',');
}
const isLand = k => has(inside, k) || has(coast, k);
console.log('Land is read');

/* ---- what the app says without this list ---- */
const OUT = new URL('js/core/isles.js', ROOT);
fs.writeFileSync(OUT, "export const ISLES = '';\nexport const PARTS = '';\n");
Object.assign(globalThis, {
  localStorage: { getItem: () => null, length: 0 },
  location: { href: 'http://localhost/' },
  document: { baseURI: 'http://localhost/', addEventListener() {} },
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  fetch: async u => new Response(fs.readFileSync(new URL(String(u).replace(/^.*?(data\/[^?]*).*/, '$1'), ROOT))),
});
globalThis.addEventListener ??= () => {};
globalThis.dispatchEvent ??= () => {};
const { borders, countryAt } = await import('../js/core/geo.js');
await borders();
const toldAt = k => countryAt((Math.floor(k / W) + 0.5) / N - 90, ((k % W) + 0.5) / N - 180),
  bad = new Map(), // small squares that are told wrong: whose they are
  seen = bits(),
  few = {};
/* Looks at one small square. on: the country of the island it is on, if it is on one. Gives true when its land is told as sea or as
   another country's. Where several countries share the land, the exact borders of the app know better who is on which side. */
function look(k, on) {
  if (has(seen, k)) return false;
  put(seen, k);
  const own = on || whose(k),
    told = toldAt(k);
  if (!own || told?.a2 === '-99' || told?.a2 === own || (told && !on)) return false; // claimed by several, or right
  (few[`${own} is ${told?.a2 || 'sea'}${on ? '' : ' (main)'}`] ||= []).push(k);
  bad.set(k, own);
  return true;
}
for (let i = 0; i < coast.length; i++) {
  if (!coast[i]) continue;
  for (let b = 0; b < 8; b++) {
    const first = 8 * i + b;
    if (!has(coast, first)) continue;
    const on = has(main, first) ? undefined : isle.get(first);
    // where one is wrong, the land behind it may be too
    for (const todo = [first]; todo.length;) {
      const k = todo.pop();
      if (look(k, on))
        for (const n of [k - 1, k + 1, k - W, k + W])
          if (n >= 0 && n < W * H && isLand(n) && (!on || !has(main, n)) && (!has(coast, n) || isle.get(n) === on)) todo.push(n);
    }
  }
}
for (const [pair, l] of Object.entries(few).sort((a, b) => b[1].length - a[1].length))
  console.log(
    pair.padEnd(16),
    String(l.length).padStart(7),
    [0.1, 0.5, 0.9].map(q => at_(l[Math.floor(q * l.length)])).join('  '),
  );

/* ---- the list ---- */
/* Large squares whose land is all of one country, also a small square further, and small ones elsewhere, such as where a border
   reaches the sea. */
const large = new Map(),
  small = new Map(),
  tried = new Map(),
  ownerOf = k => (has(main, k) || !isle.has(k) ? whose(k) : isle.get(k)),
  /* Whether the land of a small square is this country's, and on the mainland the exact borders do not say otherwise. */
  isOf = (k, own) => ownerOf(k) === own && (!has(main, k) || [undefined, own].includes(toldAt(k)?.a2));
for (const [k, own] of bad) {
  const [r, c] = [Math.floor(k / W), k % W],
    [y, x] = [Math.floor(r / WIDE), Math.floor(c / WIDE)],
    q = (y * W) / WIDE + x;
  if (!tried.has(q)) {
    let all = true;
    for (let i = y * WIDE - 1; all && i <= y * WIDE + WIDE; i++)
      for (let j = x * WIDE - 1; all && j <= x * WIDE + WIDE; j++) {
        const n = i * W + j;
        if (i >= 0 && i < H && j >= 0 && j < W && isLand(n) && !isOf(n, own)) all = false;
      }
    tried.set(q, all);
  }
  if (tried.get(q)) large.set(q, own);
  else small.set(k, own);
}
/* One line for each country: how far on from the one before, and how many stand in a row, in numbers of 36 digits. */
const lines = (m, row) => {
  const by = new Map();
  for (const [k, own] of [...m].sort((a, b) => a[0] - b[0])) (by.get(own) || by.set(own, []).get(own)).push(k);
  return [...by]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([own, l]) => {
      const runs = [];
      let end = 0;
      for (const k of l)
        if (runs.length && k === end && k % row) (runs.at(-1)[1]++, end++);
        else (runs.push([k - end, 1]), (end = k + 1));
      return `${own}|${runs.map(([gap, n]) => gap.toString(36) + (n > 1 ? ',' + n.toString(36) : '')).join(' ')}`;
    })
    .join('\n');
};
fs.writeFileSync(
  OUT,
  `// Made by scripts/isles.mjs from the coastlines of OpenStreetMap (ODbL) and country-coder (ISC). Change that file, not this one.
// Land that the outlines in data/countries.json and the lines in borderlines.js leave in the sea or give to another country. Squares,
// counted from 90 south, 180 west along each row to the east: country|how far on from the one before,how many in a row ...,
// in numbers of 36 digits. These are a twentieth of a degree wide, and all land in one is of that country:
export const ISLES = \`
${lines(large, W / WIDE)}
\`;
// and these a hundredth, where land of several countries is close together:
export const PARTS = \`
${lines(small, W)}
\`;
`,
);
console.log(
  bad.size,
  'small squares told wrong;',
  large.size,
  'large and',
  small.size,
  'small ones in the list,',
  fs.statSync(OUT).size,
  'bytes',
);
