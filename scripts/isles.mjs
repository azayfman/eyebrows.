// Writes js/core/isles.js: the land that the outlines of the countries leave in the sea or give to another country (small islands, tips
// of land, whole archipelagos), in squares with the country that each belongs to. So a spot on Capri or Kastellorizo is told right also
// where no map tiles are at hand.
//
// It compares two things at every stretch of coast in the world: what countryAt() in js/core/geo.js says without this list, and what the
// coastlines of OpenStreetMap (ODbL) say together with country-coder, the outlines that editors of OpenStreetMap use to tell in which
// country an island lies (ISC licence), and the islands in the list of places of GeoNames (CC BY 4.0), for those that country-coder
// lacks. Where two countries meet, none of them is right everywhere, so there five are asked and most of them decide: country-coder, the
// exact border of js/core/borderlines.js, the border of OpenStreetMap, which also runs at sea (scripts/seaborders.mjs), the outline that
// the app has, and GeoNames. Then it asks again with the list, until nothing is told wrong any more: a new square can also lead a
// neighbour astray. Run it by hand after scripts/places.mjs or when data/countries.json has changed. It takes about an hour, some fifteen
// hundred map tiles the first time, and a folder with these three files:
//   land_polygons.shp   from https://osmdata.openstreetmap.de/download/land-polygons-complete-4326.zip (900 MB, 1.3 GB unpacked)
//   borders.json        src/data/borders.json of the package @rapideditor/country-coder (npm pack @rapideditor/country-coder)
//   allCountries.txt    from https://download.geonames.org/export/dump/allCountries.zip (400 MB, 1.8 GB unpacked)
//   node --max-old-space-size=6000 scripts/isles.mjs <folder>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { seaBorders } from './seaborders.mjs';

const DIR = process.argv[2];
if (!DIR) throw new Error('Which folder has land_polygons.shp, borders.json and allCountries.txt?');
const ROOT = new URL('../', import.meta.url),
  N = 100, // small squares to a degree, each about a kilometre
  W = 360 * N,
  H = 180 * N,
  WIDE = 5, // small squares to the side of a large one
  FINE = 10; // tiny squares to the side of a small one

/* ---- whose the land is ---- */
const COUNTRIES = JSON.parse(fs.readFileSync(new URL('data/countries.json', ROOT))).data,
  known = new Set(COUNTRIES.map(c => c.a2)),
  // parts that data/countries.json counts to a country, and the British bases on Cyprus, which the app does not tell apart
  PART = { GP: 'FR', MQ: 'FR', RE: 'FR', GF: 'FR', YT: 'FR', FX: 'FR', CP: 'FR', BQ: 'NL', SJ: 'NO', BV: 'NO', CX: 'AU', CC: 'AU', TK: 'NZ', UM: 'US', IC: 'ES', EA: 'ES', DG: 'IO', CQ: 'GG', AC: 'SH', TA: 'SH', XD: 'CY' }, // prettier-ignore
  OWN = new Set(['TF', 'SH', 'GG', 'IO', 'XD']), // these have no outline of their own there, only the islands that belong to them
  // held by several countries, each of which claims others too: west, south, east, north, the name in js/core/disputed.js
  SEVERAL = [
    [111, 6.9, 115.95, 12.5, 'Spratly Islands'],
    [115.95, 8, 116.9, 12.5, 'Spratly Islands'],
  ],
  rows = Array.from({ length: H }, () => []), // for each row of small squares: [from, to, country], in numbers of squares
  shapes = []; // the outlines themselves: [west, south, east, north, rings, country]
for (const { properties: p, geometry: g } of JSON.parse(fs.readFileSync(path.join(DIR, 'borders.json'))).features) {
  if (!g) continue;
  const held = p.iso1A2 || p.groups?.find(x => OWN.has(x)) || p.country,
    // '' for Northern Cyprus, Crimea, Bir Tawil and Gibraltar: the app tells of them on its own
    code = known.has(PART[held] || held) && p.nameEn !== 'Crimea' ? PART[held] || held : '';
  for (const rings of g.coordinates) {
    const cuts = new Map(),
      box = [180, 90, -180, -90];
    for (const r of rings)
      for (let i = 1; i < r.length; i++) {
        const [[px, py], [x, y]] = [r[i - 1], r[i]],
          [a, b] = [(py + 90) * N - 0.5, (y + 90) * N - 0.5];
        for (const k of [0, 1]) [box[k], box[k + 2]] = [Math.min(box[k], r[i][k]), Math.max(box[k + 2], r[i][k])];
        for (let n = Math.max(0, Math.ceil(Math.min(a, b))); n < Math.min(H, Math.ceil(Math.max(a, b))); n++)
          (cuts.get(n) || cuts.set(n, []).get(n)).push((px + ((x - px) * (n - a)) / (b - a) + 180) * N - 0.5);
      }
    shapes.push([...box, rings, code]);
    for (const [n, l] of cuts) {
      l.sort((a, b) => a - b);
      // the outlines end a little before the 180th meridian
      for (let i = 1; i < l.length; i += 2) rows[n].push([l[i - 1] < 2 ? 0 : l[i - 1], l[i] > W - 3 ? W : l[i], code]);
    }
  }
}
const inRing = (r, x, y) => {
    let c = false;
    for (let i = 1; i < r.length; i++)
      if (r[i - 1][1] > y !== r[i][1] > y && x < ((r[i][0] - r[i - 1][0]) * (y - r[i - 1][1])) / (r[i][1] - r[i - 1][1]) + r[i - 1][0]) c = !c; // prettier-ignore
    return c;
  },
  several = (x, y) => SEVERAL.find(([w, s, e, n]) => x >= w && x < e && y >= s && y < n)?.[4],
  /* The country of an exact spot. */
  ownerAt = (x, y) =>
    several(x, y) ||
    shapes.find(([w, s, e, n, rings]) => x >= w && x <= e && y >= s && y <= n && inRing(rings[0], x, y) && !rings.slice(1).some(r => inRing(r, x, y)))?.[5], // prettier-ignore
  whose = k => {
    const [r, c] = [Math.floor(k / W), k % W];
    return several((c + 0.5) / N - 180, (r + 0.5) / N - 90) || rows[r].find(([a, b]) => c >= a && c < b)?.[2];
  };

const squareOf = (x, y) =>
  Math.min(H - 1, Math.max(0, Math.floor((y + 90) * N))) * W + Math.min(W - 1, Math.max(0, Math.floor((x + 180) * N)));

/* ---- what the app says ---- */
Object.assign(globalThis, {
  localStorage: { getItem: () => null, length: 0 },
  location: { href: 'http://localhost/' },
  document: { baseURI: 'http://localhost/', addEventListener() {} },
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  fetch: async u => new Response(fs.readFileSync(new URL(String(u).replace(/^.*?(data\/[^?]*).*/, '$1'), ROOT))),
});
globalThis.addEventListener ??= () => {};
globalThis.dispatchEvent ??= () => {};
/* The app with this text as its list: a function that gives the country of a spot as a code, or the name of a claimed area. */
async function appWith(text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'isles-')),
    core = path.join(dir, 'js/core');
  fs.cpSync(new URL('js/core', ROOT), core, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(core, 'isles.js'), text);
  fs.appendFileSync(path.join(core, 'geo.js'), '\nexport { nearestBorder, inOutline };\n');
  const { borders, countryAt, nearestBorder, inOutline } = await import(pathToFileURL(path.join(core, 'geo.js')));
  await borders();
  fs.rmSync(dir, { recursive: true });
  return Object.assign(
    (lat, lon) => {
      const c = countryAt(lat, lon);
      return c && [c.a2 === '-99' ? c.short || c.n : c.a2, c.a2 === '-99'];
    },
    { nearestBorder, inOutline },
  );
}
const EMPTY = "export const ISLES = '';\nexport const PARTS = '';\nexport const ROCKS = '';\n",
  plain = await appWith(EMPTY); // what it says without the list

/* ---- who is right where countries meet ---- */
/* Each source is wrong in some places: the outlines of country-coder are drawn with few points, the exact lines of the State Department
   end at the sea and run through the Ems where Germany does not see the border, and the lines of OpenStreetMap at sea lack some treaties. So
   the three vote, and the rough outlines of the app and the name of an island in GeoNames count half. */
const CODES = new Map(COUNTRIES.map(c => [c.a3, c.a2])),
  // three letters that countries.json writes another way, and parts that it counts to a country
  THREE = { ESH: 'EH', PSE: 'PS', SSD: 'SS', XKX: 'XK', GLP: 'FR', MTQ: 'FR', REU: 'FR', GUF: 'FR', MYT: 'FR', BES: 'NL', SJM: 'NO', CXR: 'AU', CCK: 'AU', TKL: 'NZ' }, // prettier-ignore
  // OpenStreetMap gives the lines around these to the country that they belong to
  UNDER = { AX: 'FI', HK: 'CN', MO: 'CN', GL: 'DK', FO: 'DK', PR: 'US', VI: 'US', GU: 'US', MP: 'US', AS: 'US', AW: 'NL', CW: 'NL', SX: 'NL', MF: 'FR', BL: 'FR', PM: 'FR', NC: 'FR', WF: 'FR', PF: 'FR', VG: 'GB', AI: 'GB', KY: 'GB', TC: 'GB', MS: 'GB', BM: 'GB', GG: 'GB', JE: 'GB', IM: 'GB' }, // prettier-ignore
  blocks = new Map(),
  owners5 = new Map(),
  /* Whether outlines of two countries are within ten kilometres of a small square. Not on Cyprus, whose British bases are in none of the
     lines. */
  meets = k => {
    const [r, c] = [Math.floor(Math.floor(k / W) / WIDE), Math.floor((k % W) / WIDE)],
      b = (r * W) / WIDE + c;
    if (!blocks.has(b)) {
      const all = new Set();
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          const [y, x] = [Math.max(0, Math.min(H / WIDE - 1, r + i)), (c + j + W / WIDE) % (W / WIDE)],
            n = (y * W) / WIDE + x;
          if (!owners5.has(n)) owners5.set(n, whose((y * WIDE + 2) * W + x * WIDE + 2));
          if (owners5.get(n)) all.add(owners5.get(n));
        }
      const [lat, lon] = [(r * WIDE) / N - 90, (c * WIDE) / N - 180];
      blocks.set(b, all.size > 1 && !(lat > 34 && lat < 36 && lon > 32 && lon < 35));
    }
    return blocks.get(b);
  };
let seaBorder; // the borders of OpenStreetMap, once the coast is known
/* The country that most say, or '' when none has more than the next. name: what GeoNames says of the island that the spot is on, main:
   whether it is on the mainland or off its beach, where what stands next to it says more. least: how many have to say so. */
function voted(lat, lon, { name, main, least = 0 } = {}) {
  const rough = ownerAt(lon, lat);
  if (rough === '' || several(lon, lat)) return rough;
  if (plain(lat, lon)?.[1]) return ''; // claimed by two, or Somaliland, which the others count to Somalia
  const votes = new Map(),
    vote = (code, n) => code && code !== '-99' && votes.set(code, (votes.get(code) || 0) + n),
    line = plain.nearestBorder(lat, lon),
    at = seaBorder(lat, lon);
  vote(rough, 1);
  if (!line?.end) vote(line?.side?.a2, 1);
  vote(plain.inOutline(lat, lon)?.a2, 0.5);
  vote(name, 0.5);
  if (main) vote(thingNear(lat, lon), 1);
  // a line that runs right through a rock says nothing about it
  if (at?.side && !at.disputed && at.far > 0.05) {
    const code = THREE[at.side] || CODES.get(at.side),
      parts = [...votes.keys()].filter(k => UNDER[k] === code);
    // a little more than one, since of two that say different things it is mostly right
    if (!parts.length) vote(code, 1.1);
    else if (!votes.has(code)) vote(parts[0], 1.1);
  }
  const [a, b] = [...votes].sort((a, b) => b[1] - a[1]);
  return a && a[1] >= least && (!b || a[1] > b[1] + 0.01) ? a[0] : '';
}

/* What GeoNames has: for each small square the country and the exact spot of every island, cape and lighthouse in it, and where countries
   meet also of every town, house, road, wood and hill. */
const listed = new Map(),
  things = new Map(),
  LAND = new Set(['ISL', 'ISLT', 'ISLS', 'ATOL', 'RK', 'PT', 'CAPE', 'LTHSE', 'AIRP']);
for await (const line of readline.createInterface({ input: fs.createReadStream(path.join(DIR, 'allCountries.txt')) })) {
  const [, , , , lat, lon, kind, what, cc] = line.split('\t', 9),
    code = PART[cc] || cc;
  if (!known.has(code)) continue;
  const k = squareOf(+lon, +lat),
    place = [code, +lon, +lat, what];
  if (LAND.has(what)) (listed.get(k) || listed.set(k, []).get(k)).push(place);
  if ('PSTLR'.includes(kind) && meets(k)) (things.get(k) || things.set(k, []).get(k)).push(place);
}
console.log('GeoNames is read');
/* The country of the closest thing within a kilometre, which a place on the mainland shares mostly. */
function thingNear(lat, lon) {
  let far = 1,
    code;
  const wide = Math.cos((lat * Math.PI) / 180) * 111.2;
  around(squareOf(lon, lat), 2, n => {
    for (const [c, x, y] of things.get(n) || []) {
      const d = Math.hypot((x - lon) * wide, (y - lat) * 111.2);
      if (d < far) [far, code] = [d, c];
    }
  });
  return code;
}

/* ---- where land is ---- */
const bits = () => new Uint8Array((W * H) / 8),
  has = (b, k) => (b[k >> 3] >> (k & 7)) & 1,
  put = (b, k) => (b[k >> 3] |= 1 << (k & 7)),
  inside = bits(), // small squares whose middle is on land
  coast = bits(), // those that a coastline runs through
  main = bits(), // those with the coast of land that several countries share
  isle = new Map(), // the coast of islands that are all of one country: the country, or '' where islands of two meet in a square
  deep = new Set(), // what lies within those of them that a border comes close to
  owners = []; // of each piece of land in the file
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
/* Every piece of land: f(the box around it, its rings as a function). */
function eachLand(f) {
  for (let at = 100, i = 0; at < size; i++) {
    const head = have(at, 8),
      long = 2 * buf.readInt32BE(head + 4),
      o = have(at + 8, long);
    f(
      i,
      [4, 12, 20, 28].map(b => buf.readDoubleLE(o + b)),
      () => {
        const n = buf.readInt32LE(o + 36),
          starts = Array.from({ length: n }, (_, i) => buf.readInt32LE(o + 44 + 4 * i)).concat(buf.readInt32LE(o + 40)),
          xy = o + 44 + 4 * n,
          all = new Float64Array(buf.buffer.slice(buf.byteOffset + xy, buf.byteOffset + xy + 16 * starts[n]));
        return Array.from({ length: n }, (_, i) => all.subarray(2 * starts[i], 2 * starts[i + 1]));
      },
    );
    at += 8 + long;
  }
}
/* All squares of 1/n degree that a ring runs through: f(number of the column, of the row). */
function along(ring, n, f) {
  for (let i = 0; i < ring.length; i += 2) {
    const [x, y] = [(ring[i] + 180) * n, (ring[i + 1] + 90) * n];
    f(Math.floor(x), Math.floor(y));
    if (!i) continue;
    const [px, py] = [(ring[i - 2] + 180) * n, (ring[i - 1] + 90) * n],
      steps = Math.ceil(Math.max(Math.abs(x - px), Math.abs(y - py)) * 2.5);
    for (let s = 1; s < steps; s++) f(Math.floor(px + ((x - px) * s) / steps), Math.floor(py + ((y - py) * s) / steps));
  }
}
const clip = (v, top) => Math.min(top - 1, Math.max(0, v)),
  within = (rings, x, y) => {
    let c = false;
    for (const r of rings)
      for (let i = 2; i < r.length; i += 2)
        if (r[i - 1] > y !== r[i + 1] > y && x < ((r[i] - r[i - 2]) * (y - r[i - 1])) / (r[i + 1] - r[i - 1]) + r[i - 2]) c = !c;
    return c;
  },
  around = (k, far, f) => {
    for (let i = -far; i <= far; i++) for (let j = -far; j <= far; j++) f(Math.floor(k / W) + i < H ? k + i * W + j : k);
  },
  spot = k => [Math.floor(k / W), k % W].map((v, i) => (v + 0.5) / N - (i ? 180 : 90)),
  at_ = k =>
    spot(k)
      .map(v => v.toFixed(3))
      .join(',');
/* The exact borders of the app, as a spot every hundred metres: small square -> [[longitude, latitude, country on the left, on the right,
   the way it runs], ...]. */
const lineAt = new Map();
for (const l of (await import('../js/core/borderlines.js')).LINES.trim().split('\n')) {
  const [a, b] = l.split('|'),
    v = l.split('|').slice(2).join(' ').match(/-?\d+/g).map(Number); // prettier-ignore
  let [x, y] = [0, 0];
  for (let i = 0; i < v.length; i += 2) {
    const steps = i ? Math.ceil(Math.hypot(v[i], v[i + 1]) / 10) : 1;
    for (let j = 1; j <= steps; j++) {
      const c = [(x + (v[i] * j) / steps) / 1e4, (y + (v[i + 1] * j) / steps) / 1e4],
        k = squareOf(...c);
      (lineAt.get(k) || lineAt.set(k, []).get(k)).push([...c, a, b, v[i], v[i + 1]]);
    }
    [x, y] = [x + v[i], y + v[i + 1]];
  }
}
/* Islands that the vote gives to the wrong side, or to nobody, by a spot on each: latitude, longitude, country, what is beside it in
   degrees where it is a group of rocks, and what says so. */
const FIXED = [
  [1.32146, 104.40781, 'MY', 0.003], // Middle Rocks, International Court of Justice 2008; the lines at sea stop halfway to Pedra Branca
  [26.25525, 50.31811, 'SA'], // the larger Lubaynah, agreement of Bahrain and Saudi Arabia of 1958
  [24.39537, 51.5023, 'SA'], // Huwaysat, agreement of Saudi Arabia and the Emirates of 1974
  // Tai Yu and Simu Yu, close to the mainland and not part of Matsu (GeoNames)
  [26.25185, 119.82583, 'CN'],
  [26.2316, 119.8058, 'CN', 0.004],
  [26.3838, 120.0835, 'TW', 0.003], // Hei Yan (GeoNames)
  [37.67788, 126.02839, 'KP'], // GeoNames, north of the Northern Limit Line
  [23.872, -15.785, 'EH'], // Herne, in the bay of Dakhla
  // Peñón de Vélez de la Gomera, which hangs on Morocco by 85 metres of sand: the exact border runs across that
  [35.1729, -4.301, 'ES', 0.0012],
  [35.172, -4.2985, 'ES', 0.0012],
  // on the border of Åland, which runs through its archipelago
  [59.75836, 21.29304, 'FI'],
  [60.33054, 21.09113, 'FI'],
  [60.33575, 21.09755, 'FI'],
  [59.80306, 21.26806, 'AX'],
  [59.93368, 21.2337, 'AX'],
  // made for the oil fields off Abu Dhabi and Dubai, and a cay off Belize: nobody has a name for them
  [24.905, 53.725, 'AE'],
  [25.304, 54.652, 'AE'],
  [16.3327, -88.1513, 'BZ'],
];
/* The country of a piece of land, as far as it is all of one: nearly all islands are, though the outlines of country-coder cut
   off an end of some. Where it has nothing, GeoNames knows many. */
function ownerOfLand(own, rings, [west, south, east, north]) {
  const close = new Set(),
    near = own.size < 5000 && [...own].some(meets);
  for (const k of own) close.add(whose(k));
  if (own.size < 5000) {
    for (const k of own) around(k, 1, n => close.add(whose(n)));
    const fixed = FIXED.find(
      ([y, x, , by = 0]) => x > west - by && x < east + by && y > south - by && y < north + by && (by > 0 || within(rings, x, y)),
    );
    if (fixed) return [fixed[2], true];
    // a border on land runs across some, such as Sebatik
    if (close.size > 1 && [...own].flatMap(k => lineAt.get(k) || []).filter(([x, y]) => within(rings, x, y)).length > 2) {
      console.log('Split by a border:', [...close].join(' '), at_(own.values().next().value));
      return [undefined, true];
    }
  }
  if (!near && close.size === 1 && [...close][0]) return [[...close][0], false];
  const votes = new Map(),
    ring = rings[0],
    step = 2 * Math.ceil(ring.length / 2 / (near ? 100 : own.size < 5000 ? 400 : 4000)),
    names = new Set(near ? [...own].flatMap(k => listed.get(k) || []).filter(l => within(rings, l[1], l[2])).map(l => l[0]) : []), // prettier-ignore
    rough = new Map();
  for (let i = 0; i < ring.length; i += step) {
    const at = ownerAt(ring[i], ring[i + 1]),
      c = near ? voted(ring[i + 1], ring[i], { name: names.size === 1 && [...names][0] }) || at : at;
    if (c !== undefined) votes.set(c, (votes.get(c) || 0) + 1);
    if (at !== undefined) rough.set(at, (rough.get(at) || 0) + 1);
  }
  const most = m => [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (near && most(rough) !== most(votes))
    console.log('Voted:', most(votes), 'and not', most(rough), [...votes].map(v => v.join(' ')).join(', '), 'GeoNames', [...names].join(' ') || '-', `${ring[1].toFixed(5)},${ring[0].toFixed(5)}`, own.size); // prettier-ignore
  const all = [...votes.values()].reduce((a, b) => a + b, 0),
    [first, n] = [...votes].sort((a, b) => b[1] - a[1])[0] || [];
  if (first !== undefined) {
    if (first && n >= all * (own.size < 200 ? 0.75 : 0.95)) return [first, true];
    if (own.size < 5000 && votes.size > 1)
      console.log('Shared:', [...votes].map(v => v.join(' ')).join(', '), at_(own.values().next().value));
    return [undefined, true];
  }
  if (own.size > 5000) return [undefined, true];
  for (const far of [0, 1, 2]) {
    const said = new Set();
    for (const k of own) around(k, far, n => listed.get(n)?.forEach(l => said.add(l[0])));
    if (said.size > 1) console.log('GeoNames has several:', [...said].join(' '), at_(own.values().next().value));
    if (said.size) return [said.size === 1 ? [...said][0] : undefined, true];
  }
  console.log('Nobody knows:', at_(own.values().next().value), own.size);
  return [undefined, true];
}
{
  const spots = new Map(); // one for each block with a coast where countries meet
  eachLand((i, box, read) => {
    for (const r of read())
      for (let j = 0; j < r.length; j += 2) {
        const k = squareOf(r[j], r[j + 1]);
        if (meets(k)) spots.set(Math.floor(k / W / WIDE) * W + Math.floor((k % W) / WIDE), spot(k));
      }
  });
  console.log(spots.size, 'blocks of coast where countries meet');
  seaBorder = await seaBorders(path.join(DIR, 'tiles'), [...spots.values()]);
}
eachLand((i, box, read) => {
  const own = new Set(), // the squares along this coast
    rings = read();
  for (const r of rings) {
    along(r, N, (x, y) => own.add(clip(y, H) * W + clip(x, W)));
    for (let i = 2; i < r.length; i += 2) {
      // at each row that this edge crosses, land begins or ends behind it
      const [px, py, x, y] = [r[i - 2], r[i - 1], r[i], r[i + 1]],
        [a, b] = [(py + 90) * N - 0.5, (y + 90) * N - 0.5];
      for (let r = Math.max(0, Math.ceil(Math.min(a, b))); r < Math.min(H, Math.ceil(Math.max(a, b))); r++) {
        const c = Math.max(0, Math.ceil((px + ((x - px) * (r - a)) / (b - a) + 180) * N - 0.5)),
          q = r * W + c;
        if (c < W) inside[q >> 3] ^= 1 << (q & 7);
      }
    }
  }
  const [owner, odd] = ownerOfLand(own, rings, box);
  owners[i] = owner;
  for (const k of own) {
    put(coast, k);
    if (owner === undefined) put(main, k);
    else isle.set(k, isle.has(k) && isle.get(k) !== owner ? '' : owner);
  }
  // what GeoNames says against it is worth a look
  if (!owner || own.size > 5000) return;
  const said = [...own].flatMap(k => listed.get(k) || []).filter(l => within(rings, l[1], l[2]));
  if (said.length && !said.some(l => l[0] === owner))
    console.log('GeoNames against it:', owner, said[0][0], said.length, said[0][2] + ',' + said[0][1], own.size);
  if (!odd) return;
  const [w, s, e, n] = box.map((v, i) => Math.floor((v + (i % 2 ? 90 : 180)) * N));
  for (let y = s; y <= n; y++)
    for (let x = w; x <= e; x++) {
      const k = y * W + x;
      if (!own.has(k) && within(rings, (x + 0.5) / N - 180, (y + 0.5) / N - 90)) (isle.set(k, owner), deep.add(k));
    }
});
for (let r = 0; r < H; r++)
  for (let c = 0, on = false; c < W; c++) {
    const q = r * W + c;
    if (has(inside, q)) on = !on;
    if (on) put(inside, q);
    else inside[q >> 3] &= ~(1 << (q & 7));
  }
const truths = new Map(),
  /* whose land a small square of the mainland is */
  truth = k => {
    if (!meets(k)) return whose(k);
    if (!truths.has(k)) truths.set(k, voted(...spot(k), { main: true }));
    return truths.get(k);
  };
const isLand = k => has(inside, k) || has(coast, k);
console.log('Land is read');

/* Where land of two countries meets in a small square, such as the rocks of Alhucemas off Morocco, tiny ones tell them apart:
   the country of each, '' where it is not clear. On the mainland the exact borders have to agree. */
const T = FINE * N,
  mixed = new Set(),
  tiny = new Map(),
  shore = new Set(), // and the coast of the mainland wherever countries meet
  beach = new Map(); // and of the islands there that are all of one country, with that country
for (const [k, own] of isle) {
  let odd = !own;
  if (own && has(main, k)) around(k, 1, n => (odd ||= truth(n) !== own || ![undefined, own].includes(plain(...spot(n))?.[0])));
  if (odd) mixed.add(k);
}
{
  const lat = new Map(); // the rows of mixed squares, to find quickly what comes near one
  for (const k of mixed) (lat.get(Math.floor(k / W)) || lat.set(Math.floor(k / W), []).get(Math.floor(k / W))).push(k % W);
  eachLand((i, box, read) => {
    const [w, s, e, n] = box.map((v, i) => Math.floor((v + (i % 2 ? 90 : 180)) * N)),
      mine = [],
      owner = owners[i];
    for (let y = s; y <= n; y++) for (const x of lat.get(y) || []) if (x >= w && x <= e) mine.push([x, y]);
    let close = false; // to a border
    if (owner) for (let y = s; !close && y <= n; y += WIDE) for (let x = w; !close && x <= e; x += WIDE) close = meets(y * W + x);
    if (!mine.length && owner && !close) return;
    const rings = read(),
      add = (x, y) => {
        if (!mixed.has(Math.floor(y / FINE) * W + Math.floor(x / FINE))) return;
        const k = y * 360 * T + x,
          [lon, lat] = [(x + 0.5) / T - 180, (y + 0.5) / T - 90],
          own =
            owner ||
            (meets(squareOf(lon, lat))
              ? voted(lat, lon)
              : [ownerAt(lon, lat)].find(c => [undefined, c].includes(plain(lat, lon)?.[0]))) ||
            '';
        tiny.set(k, tiny.has(k) && tiny.get(k) !== own ? '' : own);
      };
    for (const r of rings) {
      if (mine.length) along(r, T, add);
      along(r, T, (x, y) => {
        const k = Math.floor(y / FINE) * W + Math.floor(x / FINE);
        if (!meets(k)) return;
        if (!owner) shore.add(y * 360 * T + x);
        else if (!mixed.has(k)) beach.set(y * 360 * T + x, owner);
      });
    }
    if (owner)
      for (const [x, y] of mine)
        for (let j = 0; j < FINE * FINE; j++) {
          const [a, b] = [x * FINE + (j % FINE), y * FINE + Math.floor(j / FINE)];
          if (within(rings, (a + 0.5) / T - 180, (b + 0.5) / T - 90)) add(a, b);
        }
  });
}
console.log(
  mixed.size,
  'squares with land of two countries,',
  shore.size,
  'tiny ones along the mainland where countries meet,',
  beach.size,
  'along islands',
);

/* Whether a small square of the mainland is this country's beyond doubt, which it is when all around it is too. */
function clearly(k, own) {
  let all = isle.get(k) === undefined || isle.get(k) === own;
  around(k, 1, n => (all &&= truth(n) === own));
  return all;
}
/* The same in tiny squares, a hundred metres each: whose the land of one is, '' where that is not clear. */
const tinyAt = k => [(Math.floor(k / 360 / T) + 0.5) / T - 90, ((k % (360 * T)) + 0.5) / T - 180],
  tinyTruths = new Map(),
  tinyTruth = k => {
    const [lat, lon] = tinyAt(k),
      fixed = FIXED.find(([y, x, , by]) => Math.abs(lat - y) < by && Math.abs(lon - x) < by);
    if (fixed) return fixed[2];
    if (!tinyTruths.has(k)) tinyTruths.set(k, voted(lat, lon, { main: true }));
    return tinyTruths.get(k);
  },
  /* Whether it is told wrong, and the squares that are on the list by now do not put it right. Within 150 metres of an exact line that line is right, since no other source is that exact. */
  tinyWrong = (k, told) => {
    const [lat, lon] = tinyAt(k),
      [is, claimed] = told(lat, lon) || [],
      own = !claimed && tinyTruth(k);
    if (!own || own === is) return false;
    const q = squareOf(lon, lat);
    if ((small.get(q) ?? large.get((Math.floor(q / W / WIDE) * W) / WIDE + Math.floor((q % W) / WIDE))) === own) return false;
    const line = plain.nearestBorder(lat, lon);
    return !(is && line?.far < 0.15 && line.side?.a2 === is);
  },
  cuts = new Map(); // for each row of tiny squares that is asked for, where land begins and ends
/* Reads where land is in these rows of tiny squares. */
function readRows(rows) {
  for (const r of rows) if (!cuts.has(r)) cuts.set(r, []);
  eachLand((i, [, south, , north], read) => {
    const [from, to] = [south, north].map(v => Math.floor((v + 90) * T));
    let any = false;
    for (let r = from; !any && r <= to; r++) any = rows.has(r);
    if (!any) return;
    for (const ring of read())
      for (let j = 2; j < ring.length; j += 2) {
        const [px, py, x, y] = [ring[j - 2], ring[j - 1], ring[j], ring[j + 1]],
          [a, b] = [(py + 90) * T - 0.5, (y + 90) * T - 0.5];
        for (let r = Math.ceil(Math.min(a, b)); r < Math.ceil(Math.max(a, b)); r++)
          if (rows.has(r)) cuts.get(r).push((px + ((x - px) * (r - a)) / (b - a) + 180) * T - 0.5);
      }
  });
  for (const r of rows) cuts.set(r, Float64Array.from(cuts.get(r)).sort());
}
const tinyLand = k => {
  const l = cuts.get(Math.floor(k / 360 / T)) || [],
    x = k % (360 * T);
  let [a, b] = [0, l.length];
  while (a < b) {
    const mid = (a + b) >> 1;
    if (l[mid] <= x) a = mid + 1;
    else b = mid;
  }
  return a % 2 === 1;
};
/* The list. Large squares whose land, also a small square further, and small ones elsewhere, such as where a
   border reaches the sea. */
const large = new Map(),
  small = new Map(),
  rocks = new Map(), // and tiny ones
  tried = new Map();
let wrong = 0; // how many small squares were told wrong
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
const ownerOf = k =>
    has(main, k) ? (isle.has(k) && isle.get(k) !== truth(k) ? '' : truth(k)) : isle.has(k) ? isle.get(k) : truth(k),
  /* Whether the land of a small square is this country's, and on the mainland the exact borders do not say otherwise. */
  isOf = (k, own) => ownerOf(k) === own && (!has(main, k) || [undefined, own].includes(plain(...spot(k))?.[0]));
/* Puts a small square that is told wrong on the list. */
function add(k, own) {
  // not where a place of another country is that is set by hand: the exact line has the Peñón de Vélez, and the square around it is Moroccan
  if (FIXED.some(([y, x, c, by]) => by && c !== own && squareOf(x, y) === k)) return;
  const [y, x] = [Math.floor(k / W / WIDE), Math.floor((k % W) / WIDE)],
    q = (y * W) / WIDE + x;
  wrong++;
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
function list() {
  console.log(large.size, 'large squares,', small.size, 'small and', rocks.size, 'tiny ones');
  return `// Made by scripts/isles.mjs from the coastlines of OpenStreetMap (ODbL), country-coder (ISC) and GeoNames (CC BY 4.0). Change that
// file, not this one. Land that the outlines in data/countries.json and the lines in borderlines.js leave in the sea or give to another
// country. Squares, counted from 90 south, 180 west along each row to the east: country, or the name of an area in disputed.js|how
// far on from the one before,how many in a row ..., in numbers of 36 digits.
// These are a twentieth of a degree wide, and all land in one is of that country:
export const ISLES = \`
${lines(large, W / WIDE)}
\`;
// these a hundredth, where land of several countries is close together:
export const PARTS = \`
${lines(small, W)}
\`;
// and these a thousandth, where it is in the same square:
export const ROCKS = \`
${lines(rocks, 360 * T)}
\`;
`;
}
let text = EMPTY;
for (let turn = 1, more = true; more; turn++) {
  const told = text === EMPTY ? plain : await appWith(text),
    toldAt = k => told(...spot(k)),
    seen = bits(),
    few = {},
    size = () => large.size + small.size + rocks.size,
    before = size();
  /* Looks at one small square. on: the country of the island it is on, if it is on one. Gives true when its land is told as sea or as
     another country's. Where several countries share the land, the exact borders of the app know better who is on which side. */
  const look = (k, on) => {
    if (has(seen, k)) return false;
    put(seen, k);
    const [lat, lon] = spot(k),
      [is, claimed] = told(lat, lon) || [],
      own = on || truth(k) || (is ? '' : whose(k));
    if (!own || claimed) return false; // claimed by several
    // its middle can be right and a corner told as sea, where the outlines are just too far away
    if (is === own && [-0.49, 0.49].every(a => [-0.49, 0.49].every(b => told(lat + a / N, lon + b / N)))) return false;
    if (is && is !== own && !on && !clearly(k, own)) return false;
    (few[`${own} is ${is === own ? 'partly sea' : is || 'sea'}${on ? '' : ' (main)'}`] ||= []).push(k);
    add(k, own);
    return true;
  };
  const from = first => {
    const on = has(main, first) ? undefined : isle.get(first);
    // where one is wrong, the land behind it may be too
    for (const todo = [first]; todo.length;) {
      const k = todo.pop();
      if (look(k, on))
        for (const n of [k - 1, k + 1, k - W, k + W])
          if (
            n >= 0 &&
            n < W * H &&
            isLand(n) &&
            (has(coast, n) || isle.has(n) ? isle.get(n) === on && !(on && has(main, n)) : !on || truth(n) === on)
          )
            todo.push(n);
    }
  };
  for (let i = 0; i < coast.length; i++) if (coast[i]) for (let b = 0; b < 8; b++) if (has(coast, 8 * i + b)) from(8 * i + b);
  for (const k of deep) from(k);
  // and far from the coast a spot every five kilometres: the outlines leave out the islands in the mouth of the Amazon
  if (turn === 1)
    for (let r = 2; r < H; r += WIDE)
      for (let k = r * W + 2; k < (r + 1) * W; k += WIDE) if (has(inside, k) && !has(seen, k) && !toldAt(k)) from(k);
  for (const [k, own] of tiny) {
    if (!own || rocks.has(k)) continue;
    const [is, claimed] = told((Math.floor(k / 360 / T) + 0.5) / T - 90, ((k % (360 * T)) + 0.5) / T - 180) || [];
    if (claimed || is === own) continue;
    (few[`${own} is ${is || 'sea'} (tiny)`] ||= []).push(Math.floor(k / 360 / T / FINE) * W + Math.floor((k % (360 * T)) / FINE));
    rocks.set(k, own);
  }
  // the beach of an island close to another country, where the middle of the square can be told right and a part of it wrong
  for (const [k, own] of beach) {
    const [is, claimed] = told(...tinyAt(k)) || [],
      q = squareOf(...tinyAt(k).reverse());
    if (claimed || is === own || small.has(q) || large.has((Math.floor(q / W / WIDE) * W) / WIDE + Math.floor((q % W) / WIDE)))
      continue;
    (few[`${own} is ${is || 'sea'} (beach)`] ||= []).push(q);
    add(q, own);
  }
  /* The coast of the mainland where countries meet, and the land up to three kilometres behind it where it is told wrong too: there the
     exact lines run through a mouth of a river or a bay another way than two other sources say. Then the water off it, half a kilometre
     far, as far as the land has not put that right. */
  const row = 360 * T,
    off = (a, b) => [Math.abs(Math.floor(a / row) - Math.floor(b / row)), Math.abs((a % row) - (b % row))],
    starts = [...shore].flatMap(k => (turn === 1 ? k : [k, k - 3, k + 3, k - 3 * row, k + 3 * row])),
    first = [...new Set(starts)].filter(k => !rocks.has(k) && tinyWrong(k, told)),
    // islands that GeoNames has and OpenStreetMap does not draw, where two others agree with it
    bare = [...listed].flatMap(([k, l]) =>
      turn === 1 || !meets(k)
        ? []
        : l.filter(([code, lon, lat, what]) => {
            const [is, claimed] = told(lat, lon) || [];
            return /^ISL|^RK|^ATOL/.test(what) && !claimed && is !== code && voted(lat, lon, { name: code, least: 2 }) === code;
          }),
    ),
    fresh = new Set();
  for (const k of first)
    for (let i = -30; i <= 30; i++) if (!cuts.has(Math.floor(k / row) + i)) fresh.add(Math.floor(k / row) + i);
  for (const [, , lat] of bare) if (!cuts.has(Math.floor((lat + 90) * T))) fresh.add(Math.floor((lat + 90) * T));
  if (fresh.size) readRows(fresh);
  for (const start of first) {
    const wide = 1 / Math.cos((tinyAt(start)[0] * Math.PI) / 180);
    for (const todo = [start]; todo.length;) {
      const k = todo.pop(),
        [y, x] = off(k, start);
      if (rocks.has(k) || y > 30 || x > 30 * wide) continue;
      const beside = shore.has(k) || tinyLand(k) || (turn > 1 && y < 6 && x < 6 * wide);
      if (k !== start && !(beside && tinyWrong(k, told))) continue;
      // not the water around an island of the other country
      const there = !shore.has(k) && !tinyLand(k) && isle.get(squareOf(...tinyAt(k).reverse()));
      if (there && there !== tinyTruth(k)) continue;
      (few[`${tinyTruth(k)} is ${told(...tinyAt(k))?.[0] || 'sea'} (shore)`] ||= []).push(squareOf(...tinyAt(k).reverse()));
      rocks.set(k, tinyTruth(k));
      todo.push(k - 1, k + 1, k - row, k + row);
    }
  }
  for (const [code, lon, lat] of bare) {
    const k = Math.floor((lat + 90) * T) * row + Math.floor((lon + 180) * T);
    if (rocks.has(k) || tinyLand(k)) continue;
    console.log('Only GeoNames has it:', code, 'told', told(lat, lon)?.[0], `${lat},${lon}`);
    rocks.set(k, code);
  }
  console.log(`\nTurn ${turn}`);
  for (const [pair, l] of Object.entries(few).sort((a, b) => b[1].length - a[1].length))
    console.log(
      pair.padEnd(16),
      String(l.length).padStart(7),
      [0.1, 0.5, 0.9].map(q => at_(l[Math.floor(q * l.length)])).join('  '),
    );
  more = size() > before;
  if (more) text = list();
}
const OUT = new URL('js/core/isles.js', ROOT);
fs.writeFileSync(OUT, text);
console.log(wrong, 'small squares and', rocks.size, 'tiny ones told wrong without the list, which has', text.length, 'bytes');
