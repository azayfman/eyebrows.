import { get, snap } from './net.js';
import { fold } from './dom.js';
import { eitherWay, nearestCode, notAName, parseCoords, shortCode } from './coords.js';
import { DISPUTED } from './disputed.js';
import { dist } from './units.js';
export { eitherWay, notAName, parseCoords };
const R = Math.PI / 180;
export function km(a, b, c, d) {
  const x = Math.sin(((c - a) * R) / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin(((d - b) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
}
export const dest = (lat, lon, brg, d) => {
  const a = lat * R,
    b = brg * R,
    q = d / 6371,
    la = Math.asin(Math.sin(a) * Math.cos(q) + Math.cos(a) * Math.sin(q) * Math.cos(b));
  return [lon + Math.atan2(Math.sin(b) * Math.sin(q) * Math.cos(a), Math.cos(q) - Math.sin(a) * Math.sin(la)) / R, la / R];
};
export const compass = d =>
  ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][
    Math.round((((d % 360) + 360) % 360) / 45) % 8
  ];
const sheets = c => (c.t === 'Polygon' ? [c.g] : c.g),
  around = ring => {
    const b = [180, 90, -180, -90];
    for (const [x, y] of ring) {
      if (x < b[0]) b[0] = x;
      if (y < b[1]) b[1] = y;
      if (x > b[2]) b[2] = x;
      if (y > b[3]) b[3] = y;
    }
    return b;
  },
  both = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
/**
 * The box to show a country in: its main part with what lies within 330 km of it, or is nearly as large. France without
 * French Guiana, the United States without Alaska. mid: the place its name stands at, which has to be in it.
 */
function mainBox(boxes, mid) {
  const km2 = b => (b[2] - b[0]) * (b[3] - b[1]) * Math.cos(((b[1] + b[3]) / 2) * R),
    holds = b => mid[0] >= b[0] - 1 && mid[0] <= b[2] + 1 && mid[1] >= b[1] - 1 && mid[1] <= b[3] + 1,
    left = [...boxes].sort((a, b) => holds(b) - holds(a) || km2(b) - km2(a)),
    first = left.shift(),
    gap = (a, b) =>
      111 *
      Math.hypot(
        Math.max(b[0] - a[2], a[0] - b[2], 0) * Math.cos(((a[1] + a[3]) / 2) * R),
        Math.max(b[1] - a[3], a[1] - b[3], 0),
      );
  let box = first;
  for (let i = 0; i < left.length; i++)
    if (gap(box, left[i]) < (km2(left[i]) > km2(first) / 3 ? 2200 : 330)) {
      box = both(box, left[i]);
      left.splice(i, 1);
      i = -1; // now that it is larger, others may be close to it
    }
  return box;
}
let cs;
/** The countries with their outlines. bb: the box around all of it, main: the box to show it in, both [west, south, east, north]. */
export async function countries() {
  if (cs) return cs;
  const { data } = await snap('countries');
  for (const c of data) {
    const boxes = sheets(c).map(p => around(p[0]));
    c.bb = boxes.reduce(both);
    c.main = mainBox(boxes, [c.x, c.y]);
  }
  return (cs = data);
}
const inRing = (r, x, y) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};
/* The part of a country's outline that a spot is in. */
const partAt = (c, lat, lon) =>
    lon >= c.bb[0] &&
    lon <= c.bb[2] &&
    lat >= c.bb[1] &&
    lat <= c.bb[3] &&
    sheets(c).find(p => inRing(p[0], lon, lat) && !p.slice(1).some(q => inRing(q, lon, lat))),
  inOutline = (lat, lon) => cs?.find(c => partAt(c, lat, lon));

/* ---- which country a spot is in ---- */
// The outlines are made for drawing: some kilometres of coast are missing from them, and a border can run on the wrong side of a
// town. So three more things are looked at: the exact borders and the small islands (borderlines.js), and the list of cities, which
// knows the country of each one.
const SQUARE = 0.5, // degrees
  square = v => Math.floor(v / SQUARE),
  CELL = 0.125, // degrees: the squares for the borders, which have many more parts
  cell = v => Math.floor(v / CELL),
  // places that Natural Earth counts to another country than the list of cities does
  PART = { GP: 'FR', MQ: 'FR', RE: 'FR', GF: 'FR', YT: 'FR', BQ: 'NL', SJ: 'NO', CX: 'AU', CC: 'AU', TK: 'NZ' },
  BORDER = 12; // km from a border within which the exact line decides
let towns, fine, grids;
/** Loads what countryAt() looks at. */
export const borders = async () => {
  await Promise.all([
    countries(),
    cities().then(l => (towns = l)),
    // without the exact lines the outlines answer alone
    import('./borderlines.js').then(
      m => (fine = m),
      () => {},
    ),
  ]);
};
/* The borders as one long row of numbers, since two hundred thousand small lists would take long to make: xy holds longitude and
   latitude of point after point, of the number of the line that each point is on, sides the countries left and right of each line,
   and cells the points whose way to the next one runs through a square. */
function readLines(text, land) {
  const lines = text.trim().split('\n'),
    xy = new Float64Array(text.length / 2),
    of = new Uint16Array(text.length / 4),
    cells = new Map(),
    sides = [];
  let n = 0;
  for (const l of lines) {
    const mid = l.indexOf('|'),
      start = l.indexOf('|', mid + 1);
    let [x, y, v, minus, odd] = [0, 0, 0, false, false];
    const first = n;
    for (let i = start + 1; i <= l.length; i++) {
      const c = l.charCodeAt(i); // NaN at the end
      if (c > 47 && c < 58) v = v * 10 + c - 48;
      else if (c === 45) minus = true;
      else {
        if (minus) v = -v;
        if (odd) {
          y += v;
          xy[2 * n] = x / 1e4;
          xy[2 * n + 1] = y / 1e4;
          of[n++] = sides.length;
        } else x += v;
        odd = !odd;
        v = 0;
        minus = false;
      }
    }
    for (let i = first; i < n - 1; i++) {
      const [ax, ay, bx, by] = [xy[2 * i], xy[2 * i + 1], xy[2 * i + 2], xy[2 * i + 3]],
        [e, t] = [cell(Math.max(ax, bx)), cell(Math.max(ay, by))];
      for (let p = cell(Math.min(ax, bx)); p <= e; p++)
        for (let q = cell(Math.min(ay, by)); q <= t; q++) {
          const k = p * 10000 + q,
            had = cells.get(k);
          had ? had.push(i) : cells.set(k, [i]);
        }
    }
    sides.push([land(l.slice(0, mid)), land(l.slice(mid + 1, start))]);
  }
  return { xy, of, cells, sides };
}
/* A country that has no outline of its own here. */
const bare = code => ({ n: placeName(code), a2: code, a3: '', t: 'MultiPolygon', g: [], bb: [1, 1, 0, 0] });
/* Edges of outlines, borders, islands and cities, sorted into squares, so that only the ones close by have to be looked at. */
function grid() {
  if (grids && grids.towns === towns && grids.fine === fine) return grids;
  const put = (m, x, y, v) => {
      const k = x * 1000 + y;
      (m.get(k) || m.set(k, []).get(k)).push(v);
    },
    range = (m, [w, s, e, n], v) => {
      for (let x = square(w); x <= square(e); x++) for (let y = square(s); y <= square(n); y++) put(m, x, y, v);
    },
    by = mainOf(cs, c => c.a2),
    named = new Map(cs.map(c => [c.n, c])),
    land = k => by.get(k) || named.get(k),
    edges = new Map(),
    lines = fine && readLines(fine.LINES, k => land(k) || bare(k)),
    isles = new Map(),
    places = new Map();
  for (const c of cs)
    for (const p of sheets(c))
      for (const r of p) for (let i = 1; i < r.length; i++) range(edges, around([r[i - 1], r[i]]), [r[i - 1], r[i], c]);
  const spots = t => t.split(' ').map(v => v / 1000);
  for (const l of fine?.ISLANDS.trim().split('\n') || []) {
    const [cc, [w, s], [x, y]] = l.split('|').map((t, i) => (i ? spots(t) : t)),
      box = [w, s, w + x, s + y];
    if (land(cc)) range(isles, box, [box, land(cc)]);
  }
  for (const t of towns || []) put(places, square(t[4]), square(t[3]), t);
  return (grids = { edges, lines, isles, places, towns, fine, by });
}
const nearby = (m, lat, lon, f) => {
  const wide = Math.min(6, Math.ceil(0.25 / Math.cos(lat * R) / SQUARE));
  for (let x = -wide; x <= wide; x++) for (let y = -1; y <= 1; y++) m.get((square(lon) + x) * 1000 + square(lat) + y)?.forEach(f);
};
/* How far a spot is from a line between two points, in km. Good enough for short ways. side: how far it lies to the left of the
   whole line that runs on through both points, or to the right when that is less than nothing. */
function fromEdge(lat, lon, a, b) {
  const k = Math.cos(lat * R) * 111.2,
    [ax, ay, bx, by] = [(a[0] - lon) * k, (a[1] - lat) * 111.2, (b[0] - lon) * k, (b[1] - lat) * 111.2],
    [dx, dy] = [bx - ax, by - ay],
    t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
  return { t, far: Math.hypot(ax + t * dx, ay + t * dy), side: (ax * by - ay * bx) / (Math.hypot(dx, dy) || 1) };
}
/* The nearest border, or nothing when none is near: { far: in km, side: the country on this side of it, end: true when the
   spot lies far beyond its end }. told: the country that the outlines say, if any. */
function nearestBorder(lat, lon, told) {
  const { lines } = grid(),
    wide = Math.min(40, Math.ceil(BORDER / 111 / Math.cos(lat * R) / CELL)),
    near = new Map(), // for each country its own nearest border: how far it is, how far beside it the spot lies, and on whose side
    seen = new Set();
  if (!lines) return;
  let d = BORDER,
    off = 0,
    parts = 0, // how many parts are equally near, and whether the spot is beside the nearest one or past its end
    past,
    pair,
    side;
  for (let x = cell(lon) - wide; x <= cell(lon) + wide; x++)
    for (let y = cell(lat) - 1; y <= cell(lat) + 1; y++)
      for (const i of lines.cells.get(x * 10000 + y) || []) {
        if (seen.has(i)) continue;
        seen.add(i);
        const j = 2 * i,
          e = fromEdge(lat, lon, [lines.xy[j], lines.xy[j + 1]], [lines.xy[j + 2], lines.xy[j + 3]]),
          b = Math.abs(e.side);
        // where the line has a corner, two parts are equally near: the one that the spot lies further beside of knows the side
        const closer = (far, off) => e.far < far - 1e-6 || (e.far < far + 1e-6 && b > off);
        if (e.far >= BORDER) continue;
        const both = lines.sides[lines.of[i]],
          here = both[e.side > 0 ? 0 : 1];
        parts = e.far < d - 1e-3 ? 1 : parts + (e.far < d + 1e-3);
        if (closer(d, off)) [d, off, past, pair, side] = [Math.min(d, e.far), b, !(e.t % 1), both, here];
        if (told && both[0] !== both[1] && both.includes(told) && closer(...(near.get(told) || [BORDER, 0])))
          near.set(told, [e.far, b, here]);
      }
  /* The nearest border may be one of two other countries: across the water, as Egypt and Israel are from Jordan's shore, or because
     the outlines are wrong where three countries meet. The country's own nearest border tells which. */
  if (told && pair && pair[0] !== pair[1] && !pair.includes(told) && (!near.has(told) || near.get(told)[2] === told)) side = told;
  return pair && { far: d, side, end: past && parts === 1 && d > 3 };
}
/* The country on this side of the nearest border, if that says anything. Far beyond its end at the sea a border has no sides: Corfu lies
   off the one of Greece and Albania, La Unión in El Salvador past the one with Honduras. There the outlines count, unless the closest
   city is one of the other side, as in Saint-Louis. */
function besideBorder(lat, lon, told) {
  const { side, end } = nearestBorder(lat, lon, told) || {};
  if (!side?.g.length) return; // Gibraltar has no outline and is only told as a claimed area
  return !end || (told && codeOf(closest(lat, lon, 25)[0]) === side.a2) ? side : told;
}
const onLand = (lat, lon) => {
  const c = inOutline(lat, lon);
  return c && (besideBorder(lat, lon, c) || c);
};
/* The closest city within d km, and how far it is. Its size does not count: a large one on the other side would hide the town one
   stands in. */
function closest(lat, lon, d) {
  const k = Math.cos(lat * R) * 111.2;
  let town;
  nearby(grid().places, lat, lon, t => {
    const x = Math.hypot((t[4] - lon) * k, (t[3] - lat) * 111.2);
    if (x < d) [town, d] = [t, x];
  });
  return [town, d];
}
const codeOf = town => town && (PART[town[1]] || town[1]);
function findCountry(lat, lon) {
  const c = onLand(lat, lon);
  if (c) return c;
  const g = grid(),
    k = Math.cos(lat * R) * 111.2;
  const [town, d] = closest(lat, lon, 25),
    byTown = () => g.by.get(codeOf(town)) || bare(town[1]);
  const coast = new Map();
  nearby(g.edges, lat, lon, ([a, b, c]) => {
    const { far } = fromEdge(lat, lon, a, b);
    if (far < (coast.get(c) ?? 9.5)) coast.set(c, far);
  });
  const l = [...coast].sort((a, b) => a[1] - b[1]);
  // on a shore that the outlines lack, close to where a border reaches the sea
  const side = l.length > 1 && besideBorder(lat, lon);
  if (coast.has(side)) return side;
  // a small island close to the shore of another country, such as Kastellorizo
  let isle,
    gap = 5;
  nearby(g.isles, lat, lon, ([b, c]) => {
    const x = Math.hypot(Math.max(b[0] - lon, lon - b[2], 0) * k, Math.max(b[1] - lat, lat - b[3], 0) * 111.2);
    if (x < gap) [isle, gap] = [c, x];
  });
  if (gap === 0) return isle;
  if (l.length && l[0][1] < 8 && (l.length === 1 || !town || l[1][1] > l[0][1] + 1.5)) return l[0][0];
  if (town && d < 20) return byTown();
  return l[0]?.[1] < 8 ? l[0][0] : isle;
}
let names;
const placeName = code => {
  try {
    return (names ||= new Intl.DisplayNames('en', { type: 'region' })).of(code) || code;
  } catch {
    return code;
  }
};
// what is said about a country as a whole
const CLAIMED = {
  TW: 'It runs itself. China claims it.',
  XK: 'It runs itself. Serbia claims it, and about half of the UN members count it as a country.',
  FK: 'Held by the United Kingdom. Argentina claims it.',
  Somaliland: 'It runs itself. Somalia and nearly all other countries count it as part of Somalia.',
  'Northern Cyprus': 'It runs itself with the help of Turkey, the only country that recognises it. Cyprus claims it.',
};
for (const a of DISPUTED) {
  a.box = a.g.map(around).reduce(both);
  a.t = 'MultiPolygon';
}
const claimed = (lat, lon) =>
  DISPUTED.find(
    ({ box: b, g }) => lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3] && g.some(ring => inRing(ring, lon, lat)),
  );
const beside = (d, lat, lon, km) => d.g.some(ring => ring.some((p, i) => i && fromEdge(lat, lon, ring[i - 1], p).far < km));
/* An exact border runs along some of these areas, such as the line of control in Kashmir. Close to it the side of that line counts,
   since the outlines of the areas are a kilometre off in places. area: what the outlines say. */
function besideLine(lat, lon, area) {
  const close = DISPUTED.filter(
    ({ side, box: b }) => side && lon > b[0] - 0.05 && lon < b[2] + 0.05 && lat > b[1] - 0.03 && lat < b[3] + 0.03,
  );
  if (!close.length || (area && !area.side)) return area;
  const line = nearestBorder(lat, lon),
    side = line?.side && line.far < (line.side.g.length ? 3 : 6) && line.side.a2;
  if (!side || area?.side === side) return area;
  // a spot on its right side is in no such area, but the outline of East Jerusalem lacks a strip along the line through the city
  const strip = !area && inOutline(lat, lon)?.a2 === side;
  if (strip && (side !== 'PS' || line.far > 0.6)) return;
  return close.find(d => d.side === side && beside(d, lat, lon, strip ? 0.6 : 3));
}
/* A spot just outside a disputed area, in the water or on land that the outlines draw as one piece with it. Crimea is a part of its
   own there, a little larger than its exact shape, and what is over must not be told as the land of one side. */
const besideClaimed = (lat, lon) => {
  const near = DISPUTED.filter(
    d =>
      lon > d.box[0] - 0.15 && lon < d.box[2] + 0.15 && lat > d.box[1] - 0.1 && lat < d.box[3] + 0.1 && beside(d, lat, lon, 10),
  );
  if (!near.length) return;
  const c = inOutline(lat, lon),
    own = c && around(partAt(c, lat, lon)[0]);
  if (own)
    return near.find(({ box: b }) => own[0] > b[0] - 0.2 && own[1] > b[1] - 0.2 && own[2] < b[2] + 0.2 && own[3] < b[3] + 0.2);
  // Adler lies beside Abkhazia and is Russian: the border between them knows, and so does a town that is clearly outside
  const side = besideBorder(lat, lon),
    [town] = closest(lat, lon, 2);
  return near.find(
    d =>
      (!side || side.a2 === '-99' || d.by.includes(placeName(side.a2))) &&
      (!town || claimed(town[3], town[4]) === d || beside(d, town[3], town[4], 1.5)),
  );
};
/**
 * The country of a spot, or undefined at sea. Call borders() first; with countries() alone, coasts and borders are less exact.
 * An area that more than one side claims is no country's: its name says who claims it, "Crimea (claimed by Russia and Ukraine)",
 * and its a2 is '-99'. say: a sentence about a dispute, when there is one.
 */
export function countryAt(lat, lon) {
  if (!cs) return;
  const area = besideLine(lat, lon, claimed(lat, lon)) || besideClaimed(lat, lon);
  if (area) {
    if (area.in) return (area.as ||= { ...grid().by.get(area.in), say: area.say });
    return (area.as ||= {
      n: `${area.n} (claimed by ${area.by})`,
      short: area.n,
      a2: '-99',
      a3: '-99',
      t: 'MultiPolygon',
      g: area.g.map(r => [r]),
      say: `Claimed by ${area.by}. ${area.say}`,
    });
  }
  const c = findCountry(lat, lon),
    say = c && (CLAIMED[c.a2] || CLAIMED[c.n]);
  if (say && !c.say) c.say = say;
  return c;
}
/* Of several entries with one code, such as a country and islands that belong to it, the one with the most people is meant. */
const mainOf = (l, code) => {
  const m = new Map();
  for (const c of l) {
    const k = code(c);
    if (/^[A-Z]{2,3}$/.test(k) && !(m.get(k)?.pop >= (c.pop || 0))) m.set(k, c);
  }
  return m;
};
export async function byCode() {
  const l = await countries(),
    m = new Map([...mainOf(l, c => c.a2), ...mainOf(l, c => c.a3)]);
  for (const c of l) m.set(c.n.toLowerCase(), c);
  const extra = {
    'united states of america': 'US',
    russia: 'RU',
    'iran (islamic republic of)': 'IR',
    türkiye: 'TR',
    'democratic republic of the congo': 'CD',
    'viet nam': 'VN',
    'syrian arab republic': 'SY',
    'republic of korea': 'KR',
    "democratic people's republic of korea": 'KP',
    'united kingdom of great britain and northern ireland': 'GB',
    'united republic of tanzania': 'TZ',
    "côte d'ivoire": 'CI',
    'bolivia (plurinational state of)': 'BO',
    'venezuela (bolivarian republic of)': 'VE',
    palestine: 'PS',
    'occupied palestinian territory': 'PS',
    czechia: 'CZ',
    'the gambia': 'GM',
    "lao people's democratic republic": 'LA',
    'republic of moldova': 'MD',
    'russian federation': 'RU',
  };
  for (const [k, v] of Object.entries(extra)) if (m.get(v)) m.set(k, m.get(v));
  return m;
}
export async function cities() {
  return (await snap('cities')).data;
} // [name, country, usState, lat, lon, population]
/** The closest city in the bundled list (places of 15,000 people or more), however far away it is: d is in km. */
export async function nearestCity(lat, lon) {
  let b,
    bd = 1e9;
  for (const c of await cities()) {
    // a degree of latitude is 111 km, so most of the list can be skipped cheaply
    if (Math.abs(c[3] - lat) * 111 > bd) continue;
    const d = km(lat, lon, c[3], c[4]);
    if (d < bd) {
      bd = d;
      b = c;
    }
  }
  return b && { name: b[0], cc: b[1], st: b[2], d: bd };
}
const US =
  'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|PR Puerto Rico|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming';
/** US state names by their two letters. */
export const STATES = Object.fromEntries(US.split('|').map(s => [s.slice(0, 2), s.slice(3)]));
const ALSO = {
  usa: 'US',
  us: 'US',
  'united states': 'US',
  'united states of america': 'US',
  america: 'US',
  uk: 'GB',
  'great britain': 'GB',
  britain: 'GB',
  england: 'GB',
  scotland: 'GB',
  wales: 'GB',
  'northern ireland': 'GB',
  uae: 'AE',
  holland: 'NL',
  'czech republic': 'CZ',
  burma: 'MM',
  'ivory coast': 'CI',
  turkey: 'TR',
  turkiye: 'TR',
  'south korea': 'KR',
  'north korea': 'KP',
  // everyday names, where the list of countries has a long or an older one
  russia: 'RU',
  czechia: 'CZ',
  'slovak republic': 'SK',
  'dr congo': 'CD',
  drc: 'CD',
  laos: 'LA',
  'viet nam': 'VN',
  brunei: 'BN',
  'east timor': 'TL',
  gambia: 'GM',
  eswatini: 'SZ',
  swaziland: 'SZ',
  'cabo verde': 'CV',
  micronesia: 'FM',
  'faroe islands': 'FO',
  'us virgin islands': 'VI',
  bosnia: 'BA',
  'state of palestine': 'PS',
  'kyrgyz republic': 'KG',
};
/* Short names people type for a city. */
const CITY = {
  la: 'Los Angeles',
  nyc: 'New York City',
  'new york': 'New York City',
  sf: 'San Francisco',
  dc: 'Washington',
  'washington dc': 'Washington',
  hcmc: 'Ho Chi Minh City',
};
let folded, regions;
/* Dots and a written-out "Saint" make no other name: "St. Louis", "St Louis" and "Saint Louis" are one, and so are "D.C." and "DC". */
const plain = s => fold(s).replace(/\./g, ' ').replace(/^saint[ -]/, 'st ').replace(/\b([a-z]) (?=[a-z]\b)/g, '$1').replace(/\s+/g, ' ').trim(); // prettier-ignore
let others;
/** Other names of large cities, such as Bombay and München: Map of "name|country" -> [{ name, f }]. */
async function otherNames() {
  if (!others) {
    const { OTHERNAMES } = await import('./othernames.js');
    others = new Map(
      OTHERNAMES.trim()
        .split('\n')
        .map(l => {
          const [name, cc, all] = l.split('|');
          return [`${name}|${cc}`, all.split('/').map(name => ({ name, f: plain(name) }))];
        }),
    );
  }
  return others;
}
/** States, provinces, deserts, seas and lakes: { names, kind, cc, lat, lon, box }. */
async function areas() {
  if (!regions) {
    const { REGIONS } = await import('./regions.js');
    regions = REGIONS.trim()
      .split('\n')
      .map(l => l.split('|'))
      .map(([names, kind, cc, lat, lon, ...box]) => ({
        names: names.split('/'),
        kind,
        cc,
        lat: +lat,
        lon: +lon,
        box: box.map(Number),
      }));
    for (const r of regions) r.fold = r.names.map(plain);
  }
  return regions;
}
const zoomOf = b => Math.max(2, Math.min(12, Math.log2(360 / Math.max(b[2] - b[0], (b[3] - b[1]) * 1.6, 0.01))));
const within = (b, lat, lon) => lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3];
/**
 * Places in the bundled lists: countries, their states and provinces, seas, deserts and cities.
 * sure: the name fits one place far better than any other.
 */
export async function localPlaces(q, n = 6) {
  const parts = q.split(',').map(plain),
    nm = parts[0],
    rest = parts.slice(1).filter(Boolean),
    [ctry, all, regs, more] = await Promise.all([
      countries(),
      cities(),
      areas().catch(() => []),
      otherNames().catch(() => new Map()),
    ]);
  if (nm.length < 2) return [];
  folded ||= all.map(c => plain(c[0]));
  const nameOf = new Map([...mainOf(ctry, c => c.a2)].map(([k, c]) => [k, c.n])),
    code = nm.length < 4, // two or three letters may be a code as well as a name
    typed = q.split(',')[0].trim().toLowerCase(),
    asTyped = names => (names.some(x => x.toLowerCase() === typed) ? 4 : 1), // "Bali" is rather Bali than Bāli
    /* One of the other names of a city, when it fits: the whole of it, or the beginning. */
    byOther = l => nm.length > 2 && (l?.find(x => x.f === nm) || (nm.length > 3 && l?.find(x => x.f.startsWith(nm)))),
    span = b => 1e5 * Math.sqrt((b[2] - b[0]) * (b[3] - b[1])), // how much a province counts, as if that many people lived in it
    nick = plain(CITY[nm] || ''),
    /* "Paris, Texas", "London, Ontario", "Berlin, DE" */
    fits = (cc, st, lat, lon) =>
      rest.every(
        r =>
          cc.toLowerCase() === r ||
          ALSO[r] === cc ||
          (st && st.toLowerCase() === r) ||
          (cc === 'US' && r.length > 2 && plain(STATES[st] || '').startsWith(r)) ||
          (r.length > 2 && ` ${plain(nameOf.get(cc) || '')}`.includes(' ' + r)) || // "Seoul, Korea" is in the Republic of Korea
          (r.length > 3 && regs.some(a => a.cc.includes(cc) && a.fold.includes(r) && within(a.box, lat, lon))),
      ),
    out = [];
  if (!rest.length)
    for (const c of ctry) {
      const f = plain(c.n),
        same =
          f === nm ||
          (ALSO[nm] === c.a2 && !(regs.length && /^(england|scotland|wales|northern ireland)$/.test(nm))) ||
          (code && (c.a2.toLowerCase() === nm || c.a3.toLowerCase() === nm));
      if (same || f.startsWith(nm) || (nm.length > 3 && f.includes(' ' + nm)))
        out.push({
          name: c.n,
          sub: 'Country',
          lat: c.y,
          lon: c.x,
          zoom: 4,
          box: c.main,
          cc: c.a2,
          by: 'Natural Earth',
          rank: same ? 4e10 : 1e6,
          same,
          country: true,
        });
    }
  for (const a of regs) {
    const st = a.cc === 'US' && Object.keys(STATES).find(k => STATES[k] === a.names[0]),
      same = a.fold.includes(nm) || (code && !!st && st.toLowerCase() === nm);
    if (!same && !a.fold.some(f => f.startsWith(nm)) && !(nm.length > 3 && a.fold[0].includes(' ' + nm))) continue;
    if (rest.length && !(a.cc && fits(a.cc, '', a.lat, a.lon))) continue;
    const big = Math.min(3e5, span(a.box)) * asTyped(a.names), // the larger of two with the same name stands first
      known = /^(US|CA|AU|DE|IN|BR|GB|FR|IT|ES)$/.test(a.cc);
    out.push({
      name: a.names[0],
      sub: [
        a.kind,
        a.cc.length > 2
          ? 'claimed by ' +
            a.cc
              .split(' ')
              .map(x => placeName(x))
              .sort()
              .join(' and ')
          : nameOf.get(a.cc),
      ]
        .filter(Boolean)
        .join(', '),
      lat: a.lat,
      lon: a.lon,
      zoom: zoomOf(a.box),
      box: a.box,
      cc: / /.test(a.cc) ? '' : a.cc,
      by: 'Natural Earth',
      rank: (same ? (known ? 1e10 + 4e6 : 1e10) : known ? 6e5 : 0) + big,
      pop: 0,
      same,
      area: known ? 2 : 1,
    });
  }
  const begins = nm === 'saint' ? 'st ' : nm;
  all.forEach((c, i) => {
    const same = folded[i] === nm || (!!nick && folded[i] === nick && c[5] > 5e5),
      called = !same && !folded[i].startsWith(begins) && c[5] > 1.4e5 && byOther(more.get(`${c[0]}|${c[1]}`));
    if (!same && !called && !folded[i].startsWith(begins)) return;
    if (!fits(c[1], c[2], c[3], c[4])) return;
    out.push({
      name: c[0],
      sub: [STATES[c[2]] && c[1] === 'US' ? STATES[c[2]] : c[2], nameOf.get(c[1]) || c[1]].filter(Boolean).join(', '),
      lat: c[3],
      lon: c[4],
      zoom: 11,
      pop: c[5],
      cc: c[1],
      by: 'GeoNames',
      rank: same ? 1e10 + c[5] * asTyped([c[0]]) : called ? c[5] / 2 : c[5],
      same,
      ...(called && { also: called.f === nm ? q.split(',')[0].trim() : called.name, whole: called.f === nm }),
    });
  });
  /* "Bombay" is Mumbai and "Calcutta" is Kolkata, though a town in South Africa is called that too. But Bienne, which is also what some
     call Vienna, is first of all the town in Switzerland. The region around a city does not count against it. */
  const real = out.filter(o => o.same);
  for (const o of out)
    if (o.whole && real.every(x => (x.area && x.cc === o.cc && within(x.box, o.lat, o.lon)) || (x.pop > 0 && x.pop * 50 < o.pop)))
      Object.assign(o, { same: true, rank: 1e10 + 4 * o.pop });
  // the city of São Paulo comes before the state around it, which has the same name
  for (const c of out)
    if (c.same && c.pop > 1e5) {
      const round = out.filter(o => o.area && o.same && o.cc === c.cc && within(o.box, c.lat, c.lon));
      for (const o of round) c.rank = Math.max(c.rank, o.rank + 1);
      if (round.length) c.main = round;
    }
  if (nick) for (const c of out) if (c.same && plain(c.name) === nick) c.rank = 5e10;
  // "Niger" means the country, "Lebanon, Pennsylvania" the town, and "Paris" the bigger Paris
  out.sort((a, b) => b.rank - a.rank);
  const [a] = out,
    /* How often a place is meant, in people: a well-known state like a city of two million, other provinces by their size. */
    often = o => o.pop || (o.area === 2 ? (o.cc === 'GB' ? 1.2e6 : 2.1e6) : Math.max(1e4, span(o.box))),
    exact = o => fold(o.name) === fold(typed),
    beats = o =>
      a.country
        ? // a state of the same name is as likely as the country, and two letters can stand for several places
          !(code && !ALSO[nm]) && o.area !== 2
        : // "St. Louis" as it is written there is not Saint-Louis in Senegal
          !o.country && (often(a) > 8 * often(o) || (exact(a) && !exact(o)));
  // every other place of the name counts, wherever it stands in the list: Bali is a town in India and an island of Indonesia
  if (a) a.sure = !!a.same && out.every(o => o === a || !o.same || a.main?.includes(o) || beats(o));
  // the list does not know everything: a small town that is the only one in it may share its name with a better known place
  if (a?.sure && !rest.length) a.small = !a.country && !a.area && !nick && a.pop < 3e5;
  // another name can also be one that only few use, or the real one of a place that is not in the list: then that is asked for too
  if (a?.whole) {
    if (out.some(o => o !== a && o.same && !a.main?.includes(o))) a.sure = false;
    a.small = a.sure;
  }
  // what only begins like the other name of a city is no help where the name itself is there
  if (out.some(o => o.same)) out.splice(0, out.length, ...out.filter(o => !o.also || o.same));
  for (const o of out) {
    delete o.main;
    delete o.whole;
  }
  const same = (a, b) => a !== b && a.sub === b.sub && fold(a.name) === fold(b.name),
    apart = (o, lat, lon) => Math.hypot((lon - o.lon) * Math.cos(o.lat * R), lat - o.lat) * 111.2, // km, for short ways
    shown = [],
    alike = o => shown.some(x => same(x, o));
  for (const o of out) {
    if (shown.length >= n) break;
    // the list has a few towns twice, some kilometres apart
    if (!o.pop || !shown.some(x => same(x, o) && apart(o, x.lat, x.lon) < 25)) shown.push(o);
  }
  // two towns of one name in one country are told apart by the largest city around them, or else by the closest larger one
  for (const best of [c => c[5], (c, far) => 1 / (1 + far)]) {
    const near = shown.filter(alike).map(o => {
      const l = all.flatMap(c => {
        const far = c[1] === o.cc && c[5] > o.pop && fold(c[0]) !== fold(o.name) ? apart(o, c[3], c[4]) : 999;
        return far < 150 ? [[best(c, far), c[0]]] : [];
      });
      return [o, l.sort((a, b) => b[0] - a[0])[0]?.[1]];
    });
    for (const [o, city] of near) if (city) o.sub = `near ${city}, ${(o.land ??= o.sub)}`;
  }
  for (const o of shown) delete o.land;
  return shown;
}
/* [west, south, east, north], for a box that goes over the date line with an east of more than 180 */
const boxed = (w, s, e, n) => ([w, s, e, n].every(Number.isFinite) && n > s ? [w, s, e < w ? e + 360 : e, n] : undefined);
/** A short plus code beside each of the towns that its words can mean: “V75V+8Q Paris”. */
async function byTown({ code, town }, opts) {
  const l = await findPlaces(town, opts),
    fits = l.filter(t => t.same), // “France” is no short name for Franceville
    out = (fits.length ? fits : l).flatMap(t => {
      // a country or a province is no help: the same code stands in it many times
      const at = !t.country && !t.area && nearestCode(code, t.lat, t.lon);
      return at ? [{ ...t, name: `${code} ${t.name}`, lat: at[0], lon: at[1], zoom: 17, box: undefined, pop: 0 }] : [];
    });
  return Object.assign(out, {
    silent: l.silent,
    why:
      l.why ||
      (!out.length && !l.silent ? `The town “${town.slice(0, 60)}” beside this short code was not found. Add its country.` : ''),
  });
}
/** Both places that a link can mean which does not say which of its numbers is the latitude, the one closer to a city first. */
async function bothWays(two) {
  const l = await Promise.all(
    two.map(async ([lat, lon]) => {
      const c = await nearestCity(lat, lon).catch(() => null);
      return {
        name: `${lat.toFixed(5)}, ${lon.toFixed(5)}`,
        sub: c ? `${c.d < 1 ? 'in' : dist(c.d) + ' from'} ${c.name}${c.cc ? ', ' + placeName(c.cc) : ''}` : '',
        lat,
        lon,
        zoom: 15,
        far: c?.d ?? 0,
      };
    }),
  );
  return l.sort((a, b) => a.far - b.far);
}
/** Who is asked about a place that is not in the bundled list, as it is said wherever one can type one. */
export const ASKED = 'OpenStreetMap (photon.komoot.io, or nominatim.openstreetmap.org if that fails)';
/**
 * Place search: coordinates, then the bundled list, then OpenStreetMap (which sends the text to photon.komoot.io or
 * nominatim.openstreetmap.org). ask: ask it also when the bundled list is sure. silent is true on the list when neither answered. why: a sentence on the list, when the text was not
 * looked up at all: it is a link or a position that cannot be read, and then the list is empty, or one that can be read in two ways.
 */
export async function findPlaces(q, { online = true, ask = false, n = 6 } = {}) {
  const p = parseCoords(q);
  if (p) return [{ name: p.map(x => x.toFixed(5)).join(', '), lat: p[0], lon: p[1], zoom: 15, sure: true }];
  const why = notAName(q);
  if (why) {
    const two = eitherWay(q);
    return Object.assign(two ? await bothWays(two) : [], {
      why: two
        ? 'This link does not say which of its two numbers is the latitude. The place closer to a city stands first.'
        : why,
    });
  }
  const code = shortCode(q);
  if (code) return byTown(code, { online, ask, n });
  const out = await localPlaces(q, n),
    [first] = out;
  // a well-known city or a country needs no outside search
  if (!online || q.trim().length < 4 || (!ask && first?.sure && !first.small && !/\d/.test(q))) return out;
  const more = [];
  let silent = false; // neither search service answered
  try {
    const j = await get('https://photon.komoot.io/api/?limit=6&lang=en&q=' + encodeURIComponent(q), {
      src: 'Photon (OpenStreetMap search)',
      ttl: 6e5,
      timeout: 8000,
    });
    for (const f of j.features) {
      const a = f.properties,
        [w, t, e, s] = a.extent || [];
      more.push({
        name: a.name || [a.housenumber, a.street].filter(Boolean).join(' '),
        sub: [a.street && a.name ? a.street : '', a.city, a.state, a.country].filter(Boolean).join(', '),
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        zoom: a.housenumber || a.street ? 16 : a.type === 'city' ? 11 : 13,
        box: boxed(w, s, e, t),
        cc: a.countrycode,
        by: 'OpenStreetMap',
      });
    }
  } catch {
    try {
      for (const a of await get('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(q), {
        src: 'Nominatim (OpenStreetMap search)',
        ttl: 6e5,
        timeout: 9000,
      })) {
        const [s, t, w, e] = (a.boundingbox || []).map(Number),
          [first, ...around] = a.display_name.split(', ');
        more.push({
          name: a.name || first,
          sub: (a.name && a.name !== first ? [first, ...around] : around).join(', '),
          lat: +a.lat,
          lon: +a.lon,
          zoom: 14,
          box: boxed(w, s, e, t),
          by: 'OpenStreetMap',
        });
      }
    } catch {
      silent = true; // the bundled list still works
    }
  }
  const typed = fold(q.split(',')[0]).replace(/\s+/g, ' '),
    apart = new Map(); // those that are not in the list under the same name already
  for (const m of more) {
    if (m.box) m.zoom = Math.min(16, zoomOf(m.box));
    m.same = m.name.split(/\s*\/\s*/).some(x => fold(x) === typed); // "Biel/Bienne"
    const near = m.box ? Math.max(25, km(m.box[1], m.box[0], m.box[3], Math.min(180, m.box[2])) / 3) : 25, // the middle of a state is a matter of opinion
      twin = [...out, ...apart.keys()].find(
        o => fold(o.name) === fold(m.name) && (km(o.lat, o.lon, m.lat, m.lon) < near || (o.box && within(o.box, m.lat, m.lon))),
      );
    if (!twin) apart.set(m, true);
  }
  const rest = [...apart.keys()],
    best = more.find(m => m.same);
  // what the list knows only as a small place counts when the best known place of that name in OpenStreetMap is the same one
  if (first?.small && (silent || rest.includes(best))) first.sure = false;
  const all = (
    first?.small && rest.includes(best)
      ? [best, ...out, ...rest.filter(m => m !== best)]
      : out.some(o => o.same)
        ? [...out, ...rest]
        : // an address or a small place: what OpenStreetMap found comes before cities that only start the same way
          [...rest, ...out]
  ).slice(0, n + 4);
  all.silent = silent;
  return all;
}
/**
 * The one place a text most likely means, for forms that need a single answer. unsure is true when others share the name. why: what
 * there is to know about it, as a sentence, see findPlaces.
 */
export async function onePlace(q, opts) {
  const l = await findPlaces(q, opts);
  return l[0] && { ...l[0], unsure: !l[0].sure && l.length > 1, others: l.slice(1, 4), why: l.why };
}
export function sun(date, lat, lon) {
  // altitude and azimuth in degrees (NOAA, about 0.1 degree)
  const d = date / 864e5 - 10957.5,
    g = (357.529 + 0.98560028 * d) * R,
    L = 280.459 + 0.98564736 * d,
    l = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R,
    e = (23.439 - 3.6e-7 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)),
    dec = Math.asin(Math.sin(e) * Math.sin(l)),
    gm = (18.697374558 + 24.06570982441908 * d) * 15 * R,
    ha = gm + lon * R - ra,
    la = lat * R;
  return {
    alt: Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha)) / R,
    az: (Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha)) / R + 360) % 360,
    dec: dec / R,
    sublon: (((((ra - gm) / R) % 360) + 540) % 360) - 180,
  };
}
