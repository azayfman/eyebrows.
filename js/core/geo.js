import { get, snap } from './net.js';
import { fold } from './dom.js';
import { eitherWay, nearestCode, notAName, parseCoords, shortCode } from './coords.js';
import { DISPUTED } from './disputed.js';
import { landName } from './lands.js';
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
/* Two countries of far islands stand in the file where hardly anybody lives: Kiribati on Christmas Island, 3,300 km from its capital, and
   the Pitcairn Islands on an empty one. */
const MIDDLE = { KI: [173, 1.4], PN: [-130.1, -25.07] };
/** The countries with their outlines. bb: the box around all of it, main: the box to show it in, both [west, south, east, north]. */
export async function countries() {
  if (cs) return cs;
  const { data } = await snap('countries');
  for (const c of data) {
    const boxes = sheets(c).map(p => around(p[0]));
    c.bb = boxes.reduce(both);
    const at = MIDDLE[c.a2];
    if (at) [c.x, c.y] = at;
    c.main = mainBox(boxes, [c.x, c.y]);
    if (at) c.main = both(c.main, [...at, ...at]);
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
// town. So more things are looked at: the exact borders and the small islands (borderlines.js), the land that is still told wrong with all
// that (isles.js), and the list of cities, which knows the country of each one.
const SQUARE = 0.5, // degrees
  square = v => Math.floor(v / SQUARE),
  CELL = 0.125, // degrees: the squares for the borders, which have many more parts
  cell = v => Math.floor(v / CELL),
  // places that Natural Earth counts to another country than the list of cities does
  PART = { GP: 'FR', MQ: 'FR', RE: 'FR', GF: 'FR', YT: 'FR', BQ: 'NL', SJ: 'NO', CX: 'AU', CC: 'AU', TK: 'NZ' },
  BORDER = 12; // km from a border within which the exact line decides
let towns, fine, more, grids;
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
    import('./isles.js').then(
      m => (more = m),
      () => {},
    ),
  ]);
};
/* The borders as one long row of numbers, since two hundred thousand small lists would take long to make: xy holds longitude and
   latitude of point after point, of the number of the line that each point is on, sides the countries left and right of each line and how
   long it is if that is less than three kilometres, and cells the points whose way to the next one runs through a square. */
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
    let long = 0; // no more than three kilometres of it are measured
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
      if (long < 3) long += km(ay, ax, by, bx);
      for (let p = cell(Math.min(ax, bx)); p <= e; p++)
        for (let q = cell(Math.min(ay, by)); q <= t; q++) {
          const k = p * 10000 + q,
            had = cells.get(k);
          had ? had.push(i) : cells.set(k, [i]);
        }
    }
    sides.push([...[l.slice(0, mid), l.slice(mid + 1, start)].map(k => k && land(k)), long]);
  }
  return { xy, of, cells, sides };
}
/* A country that has no outline of its own here. */
const bare = code => ({ n: placeName(code), a2: code, a3: '', t: 'MultiPolygon', g: [], bb: [1, 1, 0, 0] });
/* Edges of outlines, borders, islands and cities, sorted into squares, so that only the ones close by have to be looked at. */
function grid() {
  if (grids && grids.towns === towns && grids.fine === fine && grids.more === more) return grids;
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
    boxes = [], // the same, each once
    isle = (...v) => {
      boxes.push(v);
      range(isles, v[0], v);
    },
    places = new Map();
  for (const c of cs)
    for (const p of sheets(c))
      for (const r of p) for (let i = 1; i < r.length; i++) range(edges, around([r[i - 1], r[i]]), [r[i - 1], r[i], c]);
  const spots = t => t.split(' ').map(v => v / 1000);
  for (const l of fine?.ISLANDS.trim().split('\n') || []) {
    const [cc, [w, s], [x, y]] = l.split('|').map((t, i) => (i ? spots(t) : t)),
      box = [w, s, w + x, s + y];
    if (land(cc)) isle(box, land(cc));
  }
  /* Squares of a thousandth, a hundredth and a twentieth of a degree, whose land is all of one country: country|gap,how many in a row ...
     The finest come first, since they tell of a rock in a square of another country. */
  for (const [n, text] of [
    [1000, more?.ROCKS],
    [100, more?.PARTS],
    [20, more?.ISLES],
  ])
    for (const l of (text || '').split('\n').filter(Boolean)) {
      const [cc, runs] = l.split('|'),
        own = land(cc) || asClaimed(DISPUTED.find(d => d.n === cc));
      let k = 0;
      for (const run of runs.split(' ')) {
        const [gap, long = 1] = run.split(',').map(v => parseInt(v, 36)),
          [x, y] = [((k += gap) % (360 * n)) / n - 180, Math.floor(k / 360 / n) / n - 90],
          box = [x, y, x + long / n, y + 1 / n];
        isle(box, own, true);
        k += long;
      }
    }
  for (const t of towns || []) put(places, square(t[4]), square(t[3]), t);
  return (grids = { edges, lines, isles, boxes, places, towns, fine, more, by });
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
   spot lies far beyond its end, which is not far at all for the 85 metres by which the Peñón de Vélez hangs on Morocco }. told: the country that the outlines say, if any. Where a river belongs to both countries each bank is
   a line of its own, with nobody on the side of the water; there the country of the closer bank is given. */
function nearestBorder(lat, lon, told) {
  const { lines } = grid(),
    wide = Math.min(40, Math.ceil(BORDER / 111 / Math.cos(lat * R) / CELL)),
    near = new Map(), // for each country its own nearest border: how far it is, how far beside it the spot lies, and on whose side
    each = new Map(), // the same for each line
    seen = new Set();
  if (!lines) return;
  let d = BORDER,
    off = 0,
    parts = 0, // how many parts are equally near, and whether the spot is beside the nearest one or past its end
    past,
    pair,
    side,
    long;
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
        const [left, right, size] = lines.sides[lines.of[i]],
          both = [left || right, right || left],
          here = both[e.side > 0 ? 0 : 1],
          dry = !!(e.side > 0 ? left : right);
        parts = e.far < d - 1e-3 ? 1 : parts + (e.far < d + 1e-3);
        if (closer(d, off)) [d, off, past, pair, side, long] = [Math.min(d, e.far), b, !(e.t % 1), both, here, size];
        if (told && both[0] !== both[1] && both.includes(told) && closer(...(near.get(told) || [BORDER, 0])))
          near.set(told, [e.far, b, here]);
        if (closer(...(each.get(lines.of[i]) || [BORDER, 0]))) each.set(lines.of[i], [e.far, b, here, dry]);
      }
  /* The nearest border may be one of two other countries: across the water, as Egypt and Israel are from Jordan's shore, or because
     the outlines are wrong where three countries meet. The country's own nearest border tells which. */
  if (told && pair && pair[0] !== pair[1] && !pair.includes(told) && (!near.has(told) || near.get(told)[2] === told)) side = told;
  /* Some borders are two lines side by side: the banks of a river that belongs to both, or a railway of one country through the other.
     Seen from the land both are equally near, but for what rounding does to them. Of two banks the one on whose dry side the spot lies
     is the right one, and from two kilometres off the outlines know. */
  const level = [...each.values()].filter(l => l[0] < d + 0.025);
  if (level.some(l => !l[3])) side = level.sort((a, b) => a[0] - b[0]).find(l => l[3])?.[2] || side;
  if (told && d > 2 && level.some(l => l[2] === told)) side = told;
  return pair && { far: d, side, end: past && parts === 1 && d > Math.min(3, long) };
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
/** The country that a row of cities() is in: Réunion is a part of France. */
export const codeOf = town => town && (PART[town[1]] || town[1]);
/* What lies around a spot that is on no land: l: the coasts within 9.5 km, the closest first, the closest town and how far it is, and the
   closest small island, such as Kastellorizo beside the shore of another country, and how far that is. */
function surroundings(lat, lon) {
  const g = grid(),
    k = Math.cos(lat * R) * 111.2,
    [town, d] = closest(lat, lon, 25),
    coast = new Map();
  nearby(g.edges, lat, lon, ([a, b, c]) => {
    const { far } = fromEdge(lat, lon, a, b);
    if (far < (coast.get(c) ?? 9.5)) coast.set(c, far);
  });
  let isle,
    gap = 5;
  nearby(g.isles, lat, lon, ([b, c]) => {
    const x = Math.hypot(Math.max(b[0] - lon, lon - b[2], 0) * k, Math.max(b[1] - lat, lat - b[3], 0) * 111.2);
    if (x < gap) [isle, gap] = [c, x];
  });
  return { l: [...coast].sort((a, b) => a[1] - b[1]), town, d, isle, gap };
}
// the country whose land a spot is on by the lists
const landHere = (lat, lon) =>
  grid()
    .isles.get(square(lon) * 1000 + square(lat))
    ?.find(([b, , all]) => all && lon >= b[0] && lon < b[2] && lat >= b[1] && lat < b[3])?.[1] || onLand(lat, lon);
function findCountry(lat, lon) {
  const c = landHere(lat, lon);
  if (c) return c;
  const { l, town, d, isle, gap } = surroundings(lat, lon);
  // on a shore that the outlines lack: a border that is near knows better whose it is than the closest town or outline, unless it is far
  // off and land of one country only is close, as on Corfu
  const side = (l.length !== 1 || l[0][1] > 2 || nearestBorder(lat, lon)?.far < 8) && besideBorder(lat, lon);
  if (side) return side;
  // on the island, or in the water right beside it
  if (gap === 0 || gap < Math.min(0.4, l[0]?.[1] ?? 1)) return isle;
  if (l.length && l[0][1] < 8 && (l.length === 1 || !town || l[1][1] > l[0][1] + 1.5)) return l[0][0];
  if (town && d < 20) return grid().by.get(codeOf(town)) || bare(town[1]);
  return l[0]?.[1] < 8 ? l[0][0] : isle;
}
/** Whether no coast, island or town that is known lies around. countryAt() can name a country there all the same, by the line between the
 * waters of two: right for a rock that no list has, but the sea there is called after both coasts. */
export function offshore(lat, lon) {
  if (!cs || claimedAt(lat, lon) || landHere(lat, lon)) return false;
  const { l, town, d, isle } = surroundings(lat, lon);
  return !l.length && !isle && !(town && d < 20);
}
const placeName = code => landName(code) || code;
/** What to call a country where somebody reads it. c: what countryAt() gives, or a code. lon: where, since one of them is two groups of islands. */
export const commonName = (c, lon = -37) => {
  const code = c?.a2 || c;
  return code === 'GS' && lon > -32 ? 'South Sandwich Islands' : landName(code) || c?.n || code;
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
/* A disputed area as what countryAt() gives. */
function asClaimed(area) {
  if (area.in) return (area.as ||= { ...grid().by.get(area.in), say: area.say, shared: area.shared });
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
// the disputed area at a spot, if it is in one or right beside it
const claimedAt = (lat, lon) => besideLine(lat, lon, claimed(lat, lon)) || besideClaimed(lat, lon);
/* A spot just outside a disputed area, in the water or on land that the outlines draw as one piece with it. Crimea is a part of its
   own there, a little larger than its exact shape, and what is over must not be told as the land of one side. */
const besideClaimed = (lat, lon) => {
  const near = DISPUTED.filter(
    d =>
      !d.tight &&
      lon > d.box[0] - 0.15 &&
      lon < d.box[2] + 0.15 &&
      lat > d.box[1] - 0.1 &&
      lat < d.box[3] + 0.1 &&
      beside(d, lat, lon, 10),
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
      (!side || side.a2 === '-99' || side.a2 === d.in || d.by?.includes(placeName(side.a2))) &&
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
  const area = claimedAt(lat, lon);
  if (area) return asClaimed(area);
  const c = findCountry(lat, lon),
    say = c && (CLAIMED[c.a2] || CLAIMED[c.n]);
  if (say && !c.say) c.say = say;
  return c;
}
// names that need "the" in a sentence
const THE =
    /^(United|Republic|Democratic|Central|Dominican Republic|Netherlands|Philippines|Bahamas|Maldives|Seychelles|Comoros|Isle|British|French S)|(Islands|Triangle|Glacier|Valley|Heights)$/,
  withThe = n => (THE.test(n) ? 'the ' + n : n.replace(/^The /, 'the '));
export { withThe };
/**
 * What to call a spot in the water, by the nearest coast: { name, km, coast }. Close to one it is "Sea near Greece", and "Sea between
 * Greece and Turkey" where two are about equally near, since the outlines are some kilometres off; further out "Open water". what: the
 * word for water that is not the sea. Call borders() first.
 */
export function seaAt(lat, lon, what = 'Sea') {
  if (!cs) return { name: 'Open water' };
  const near = new Map(), // for each country the nearest point of its coast: [km, latitude, longitude]
    turn = x => ((((x - lon) % 360) + 540) % 360) - 180 + lon,
    put = (c, d, y, x) => d < (near.get(c)?.[0] ?? 1e9) && near.set(c, [d, y, x]),
    edge = (c, a, b) => {
      const [p, q] = [turn(a[0]), turn(b[0])];
      if (Math.abs(a[1] - lat) > 3 || Math.abs(p - q) > 180) return put(c, km(lat, lon, a[1], a[0]), a[1], a[0]);
      const { t, far } = fromEdge(lat, lon, [p, a[1]], [q, b[1]]);
      // the short way of measuring is only right close by
      put(c, far < 200 ? far : km(lat, lon, a[1], a[0]), a[1] + t * (b[1] - a[1]), a[0] + t * (q - p));
    };
  const shores = (c, rings) => {
    for (const r of rings) for (let i = 1; i < r.length; i++) edge(c, r[i - 1], r[i]);
  };
  for (const c of cs)
    shores(
      c,
      sheets(c).map(p => p[0]),
    );
  for (const a of DISPUTED) shores(a, a.g);
  for (const [[w, s, e, n], c] of grid().boxes) {
    // a metre inside of it: its own edge can count as the neighbour's
    const x = Math.max(w + 1e-5, Math.min(e - 1e-5, turn(w) === w ? lon : lon + w - turn(w))),
      y = Math.max(s + 1e-5, Math.min(n - 1e-5, lat));
    put(c, km(lat, lon, y, x), y, x);
  }
  const l = [...near].sort((a, b) => a[1][0] - b[1][0]).slice(0, 4),
    d = l[0][1][0],
    names = new Set();
  // who a coast belongs to is asked at the coast itself, which may be claimed by several
  for (const [c, [far, y, x]] of l)
    if (far < d + 12 && (far < 25 || far === d)) {
      const own = countryAt(y, x) || c;
      names.add(withThe(own.short || commonName(own, x)));
    }
  const coast = [...names].join(', ').replace(/, ([^,]*)$/, ' and $1');
  return { name: d > 25 ? 'Open water' : `${what} ${names.size > 1 ? 'between' : 'near'} ${coast}`, km: d, coast };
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
  // South Georgia is a part of a state of the USA too
  for (const c of l) for (const n of c.a2 === 'GS' ? [c.n] : [commonName(c), c.n]) m.set(n.toLowerCase(), c);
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
/**
 * The square of 2 km in which a place lies, counted from that of a row of cities(): two letters, "hh" for the same one. Seven squares
 * away or more there is none. scripts/districts.mjs notes with them where the city of a part is not the right one.
 */
export function patch(lat, lon, row) {
  const side = 0.018, // degrees; a degree of longitude is shorter in the north
    y = Math.round(lat / side),
    wide = side / Math.max(0.2, Math.cos((Math.round(y * side) * Math.PI) / 180)),
    at = [y - Math.round(row[3] / side), Math.round(lon / wide) - Math.round(row[4] / wide)];
  return at.some(x => Math.abs(x) > 7) ? '' : at.map(x => String.fromCharCode(104 + x)).join('');
}
let parts;
/**
 * Gives f(row of cities()) -> the name of the city that it is only a part of, as Kreuzberg is of Berlin, or ''. With a place, f(row, lat,
 * lon), it is the town around that place where the row is the closest one: Chicago at its airport beside Bensenville, or '' where that is
 * simply the closest town that is not the city.
 */
export async function partOf() {
  if (!parts) {
    const { DISTRICTS } = await import('./districts.js'),
      of = new Map();
    for (const l of DISTRICTS.trim().split('\n')) {
      const [city, cc, all, towns] = l.split('|');
      for (const x of all.split(';')) {
        const [, name, lat, lon, not] = x.match(/^([^@~]+)(?:@([^/~]+)(?:\/([^~]+))?)?(?:~(.+))?$/),
          k = `${name}|${cc}`;
        of.set(k, [...(of.get(k) || []), { city, lat, lon, not, towns }]);
      }
    }
    const close = (a, b) => !a || Math.abs(a - b) < 0.011;
    parts = (c, lat, lon) => {
      const x = of.get(`${c[0]}|${c[1]}`)?.find(x => close(x.lat, c[3]) && close(x.lon, c[4])),
        at = x?.not && lat !== undefined && patch(lat, lon, c);
      // "Gh0HghIh1Hi": gh is in the closest town, and then the numbers of others, each with its squares: hg, hh and ih, hi
      for (const [, n, all] of (at && x.not.matchAll(/(\d*)(\D+)/g)) || [])
        if (new RegExp(at[0].toUpperCase() + '[a-o]*' + at[1]).test(all)) return n && x.towns.split(';')[n];
      return x?.city || '';
    };
  }
  return parts;
}
let mixed;
/**
 * Whether the closest city can be in another country than a place, by squares of an eighth of a degree. It is only so in one of fifty, and
 * the exact borders, which tell, are a hundred times as large.
 */
async function nearBorder(lat, lon) {
  if (!mixed) {
    const { ACROSS, PART } = await import('./across.js'),
      squares = new Set();
    let at = 0;
    // "1rC": leave out 1r squares, in base 36, and take three
    for (const [, skip, take] of ACROSS.matchAll(/([0-9a-z]*)([A-Z])/g)) {
      at += parseInt(skip || '0', 36);
      for (let n = take.charCodeAt(0) - 64; n--;) squares.add(at++);
    }
    mixed = { squares, PART };
  }
  const { squares, PART } = mixed;
  return squares.has(Math.floor((lat + 90) * PART) * 360 * PART + Math.floor(((lon + 540) % 360) * PART));
}
/* Towns on both sides of a border of which the list has only the larger one, and the country of the other: in Rheinfelden in Switzerland the
   closest city is the one of that name across the bridge, and not Riehen, which is 11 km away. */
const TWIN = { 'Rheinfelden|DE': 'CH' };
let north; // the cities from south to north
/**
 * The closest city in the bundled list (places of 15,000 people or more), however far away it is: d is in km, to its middle. In a part
 * of a large city that has a line of its own there, it is that city. Beside a border it is the closest one of the same country, unless
 * that is much further away; then over is the two letters of the country that the place itself is in. most: nothing when all are further
 * away than so many km.
 */
export async function nearestCity(lat, lon, most = Infinity) {
  const [all, part] = await Promise.all([cities(), partOf().catch(() => () => '')]);
  if (north?.length !== all.length) north = [...all].sort((a, b) => a[3] - b[3]);
  const closest = (fits, within = 1e9) => {
      let b,
        bd = within,
        n = 0;
      for (let top = north.length; n < top;) {
        const m = (n + top) >> 1;
        if (north[m][3] < lat) n = m + 1;
        else top = m;
      }
      // from here to the north and to the south, as long as a degree of latitude, which is 111 km, leaves room for a closer one
      for (let s = n - 1; ;) {
        const up = n < north.length ? (north[n][3] - lat) * 111 : 1e9,
          down = s >= 0 ? (lat - north[s][3]) * 111 : 1e9;
        if (Math.min(up, down) >= bd) break;
        const c = up < down ? north[n++] : north[s--],
          d = km(lat, lon, c[3], c[4]);
        if (d < bd && (!fits || fits(c))) {
          bd = d;
          b = c;
        }
      }
      return b && { name: b[0], cc: b[1], st: b[2], d: bd, row: b };
    },
    cityOf = near => {
      const of = near && part(near.row),
        whole = near && part(near.row, lat, lon);
      if (!of && !whole) return near;
      const city = closest(c => (whole ? c[0] === whole : c[0] !== of) && c[1] === near.cc && !part(c)),
        // another part of the city on the other side of the place, as around Campo Grande in Rio de Janeiro
        beyond = c =>
          c[1] === near.cc &&
          part(c) === of &&
          km(near.row[3], near.row[4], c[3], c[4]) > Math.hypot(near.d, km(lat, lon, c[3], c[4])),
        // far outside of the part nobody noted where the city ends: it is still likely, unless another town is much closer
        next = near.d > 14 && whole === of && !closest(beyond, 1.5 * near.d) && closest(c => c[1] === near.cc && !part(c));
      return (next && !(city?.d < 1.5 * next.d) ? next : city) || near;
    },
    near = closest();
  if (near?.d > most) return;
  let city = cityOf(near);
  // the borders are 2.7 MB, so they are only fetched where they can matter
  let sure = towns && fine && more;
  if (near && !sure && (near.d > 100 || (await nearBorder(lat, lon).catch(() => true))))
    sure = await borders().then(
      () => true,
      () => false,
    );
  const land = sure && countryAt(lat, lon)?.a2;
  if (near && land && land !== '-99' && land !== codeOf(near.row)) {
    const own = cityOf(closest(c => codeOf(c) === land, Math.min(near.d * 2 + 10, near.d + 20)));
    if (own && !(TWIN[`${near.name}|${near.cc}`] === land && own.d > 3 * near.d)) city = own;
    else city.over = land;
  }
  delete city?.row;
  return city;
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
  'bosnia and hercegovina': 'BA',
  'state of palestine': 'PS',
  'palestinian territories': 'PS',
  'occupied palestinian territories': 'PS',
  'occupied palestinian territory': 'PS',
  'palestinian authority': 'PS',
  'kyrgyz republic': 'KG',
  kirghizia: 'KG',
  'congo kinshasa': 'CD',
  'congo brazzaville': 'CG',
  'myanmar (burma)': 'MM',
  'hong kong sar': 'HK',
  'hong kong sar china': 'HK',
  'macao sar': 'MO',
  'macao sar china': 'MO',
  macau: 'MO',
  'macau sar': 'MO',
  falklands: 'FK',
  'falkland islands (islas malvinas)': 'FK',
  'islas malvinas': 'FK',
  faroes: 'FO',
  'northern marianas': 'MP',
  'holy see': 'VA',
  'french southern territories': 'TF',
  'north cyprus': 'Northern Cyprus',
  trnc: 'Northern Cyprus',
  'sahrawi arab democratic republic': 'EH',
  'vatican city state': 'VA',
  'st vincent': 'VC',
  'st barts': 'BL',
  'guinea conakry': 'GN',
  fyrom: 'MK',
  belorussia: 'BY',
  byelorussia: 'BY',
  persia: 'IR',
  ceylon: 'LK',
  kampuchea: 'KH',
  'upper volta': 'BF',
  rhodesia: 'ZW',
  'western samoa': 'WS',
  aotearoa: 'NZ',
  deutschland: 'DE',
  espana: 'ES',
  // as officials and lists write them. What only begins with "Republic of" or "Kingdom of" needs no line here
  'syrian arab republic': 'SY',
  "lao people's democratic republic": 'LA',
  "democratic people's republic of korea": 'KP',
  dprk: 'KP',
  rok: 'KR',
  's korea': 'KR',
  'n korea': 'KP',
  's sudan': 'SS',
  "people's republic of china": 'CN',
  prc: 'CN',
  'mainland china': 'CN',
  'republic of china': 'TW',
  'chinese taipei': 'TW',
  ksa: 'SA',
  'united kingdom of great britain and northern ireland': 'GB',
  'great britain and northern ireland': 'GB',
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
const namesOf = new WeakMap(); // a list of other names -> those of each row of cities()
const inUS = new Set(Object.values(STATES).map(fold));
/* Dots and a written-out "Saint" make no other name: "St. Louis", "St Louis" and "Saint Louis" are one, and so are "D.C." and "DC". */
const plain = s => fold(s).replace(/\./g, ' ').replace(/^saint[ -]/, 'st ').replace(/\b([a-z]) (?=[a-z]\b)/g, '$1').replace(/\s+/g, ' ').trim(); // prettier-ignore
/* What is left of the name of a country without the words that are written in many ways: "Democratic Republic of Congo",
   "Bosnia & Herzegovina" and "Bosnia-Herzegovina" are the same as the names in the list. */
const landWords = s =>
  plain(s)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\b(the|of|and)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
let lands;
/* The code of a country by any of its names, or its name when it has no code of its own (Somaliland). all: what countries() gives. */
function landOf(name, all) {
  if (lands?.all !== all) {
    lands = new Map([
      ...all.flatMap(c => [c.n, commonName(c)].map(n => [landWords(n), c.a2 === '-99' ? c.n : c.a2])),
      ...Object.entries(ALSO).map(([k, a2]) => [landWords(k), a2]),
    ]);
    lands.all = all;
  }
  const own = lands.get(landWords(name));
  if (own) return own;
  // "Islamic Republic of Iran", "Kingdom of Saudi Arabia". The State of Georgia is no country, but the Republic of Georgia is one
  const [, form, short] =
    /^(?:.* )?(republic|kingdom|state|emirate|sultanate|principality|duchy|commonwealth|union) of (.+)$/.exec(plain(name)) || [];
  return short && !(form === 'state' && short === 'georgia') ? lands.get(landWords(short)) : undefined;
}
let others;
/**
 * Other names of large cities, such as Bombay and München, and of some small towns: Map of "name|country" -> [{ name, f, open, at }].
 * open: a place elsewhere in that country has it as well. at: only the town of this latitude has it, as it stands in cities().
 */
export async function otherNames() {
  if (!others) {
    const { OTHERNAMES, OLDNAMES } = await import('./othernames.js');
    others = new Map(readNames(OTHERNAMES));
    // "Bonan@25.46" is only the Yongping that lies there, and "Yongfeng?" is a place elsewhere in that country as well
    for (const l of OLDNAMES.trim().split('\n')) {
      const [, k, name, open, , at] = l.match(/^(.+\|..)\|([^?@]+)(\?)?(@(.+))?$/),
        f = plain(name);
      others.set(k, [...(others.get(k) || []).filter(x => x.f !== f), { name, f, open: !!open, at, old: true }]);
    }
  }
  return others;
}
const readNames = text =>
  text
    .trim()
    .split('\n')
    .map(l => {
      const [name, cc, all] = l.split('|');
      return [`${name}|${cc}`, all.split('/').map(name => ({ name, f: plain(name) }))];
    });
const readAreas = text =>
  text
    .trim()
    .split('\n')
    .map(l => l.split('|'))
    .map(([names, kind, cc, lat, lon, ...box]) => ({
      names: names.split('/'),
      // “River Danube” as well as “Danube River”
      fold: names.split('/').flatMap(x => (/ River$/.test(x) ? [plain(x), `river ${plain(x.slice(0, -6))}`] : plain(x))),
      kind,
      cc,
      lat: +lat,
      lon: +lon,
      // a small place has no box of its own in the list
      box: box.length ? box.map(Number) : [lon - 0.05, lat - 0.05, +lon + 0.05, +lat + 0.05],
    }));
/** States, provinces, deserts, seas, lakes and areas that more than one side claims: { names, kind, cc, lat, lon, box, by }. */
async function areas() {
  if (!regions) {
    const [{ REGIONS }, ctry] = await Promise.all([import('./regions.js'), countries()]),
      l = readAreas(REGIONS),
      had = new Set([...l.flatMap(r => r.fold), ...ctry.map(c => plain(c.n))]);
    for (const { n, by, box: b } of DISPUTED) {
      const names = n.split(' / ');
      if (!by || names.some(x => had.has(plain(x)))) continue;
      l.push({
        names,
        fold: names.map(plain),
        kind: 'Area',
        cc: by
          .split(/, | and /)
          .map(x => landOf(x, ctry))
          .filter(x => x?.length === 2)
          .join(' '),
        lat: (b[1] + b[3]) / 2,
        lon: (b[0] + b[2]) / 2,
        box: b,
        by,
      });
    }
    regions = l;
  }
  return regions;
}
/**
 * The country, or the state, sea or other area of the list, that somebody put a thing into the middle of because nothing closer was
 * known: { box, country }, or null. An area has to be in the name of the thing as well, because its middle is only good to some kilometres.
 * A thing that is a country itself can also stand elsewhere in it.
 */
export async function middleOf({ kind, label, lat, lon }) {
  const ctry = await countries(),
    there = (y, x) => Math.abs(y - lat) < 1e-5 && Math.abs(x - lon) < 1e-5,
    code = kind === 'country' && landOf(label, ctry),
    c = ctry.find(c => there(c.y, c.x)) || (code && ctry.find(c => c.a2 === code || c.n === code));
  if (c) return { box: c.main, country: true };
  const called = plain(label),
    a = (await areas()).find(a => there(a.lat, a.lon) && a.names.some(n => called.includes(plain(n))));
  return a ? { box: a.box } : null;
}
/**
 * A place of which only the name and the position are known, as S.go() in js/map/map.js takes it: with all of the country or the area
 * that it stands in the middle of, if it does.
 */
export async function withWhole(p) {
  const wide = await middleOf({ label: p.name, ...p }).catch(() => null);
  if (!wide) return p;
  const what = wide.country ? 'country' : 'area';
  return { ...p, sub: p.sub || what[0].toUpperCase() + what.slice(1), box: wide.box, zoomTo: 0, [what]: true };
}
let deeper;
/* For look-ups that should ask nobody: lesser known places, and the English names of the smaller cities too. */
async function deepLists() {
  if (!deeper) {
    const [far, regs, more] = await Promise.all([import('./moreplaces.js').catch(() => null), areas(), otherNames()]);
    if (!far) return [regs, more]; // without a connection, and not stored yet
    const { MOREPLACES, MORENAMES } = far,
      names = new Map(more);
    for (const [k, l] of readNames(MORENAMES)) names.set(k, [...(names.get(k) || []), ...l.map(x => ({ ...x, english: true }))]);
    deeper = [[...regs, ...readAreas(MOREPLACES)], names];
  }
  return deeper;
}
/** "Donetsk Oblast", "Tibet Autonomous Region", "Gaza City": a name with the word that says what it is, which the lists leave out. */
export const KIND =
  /\s+(?:autonomous\s+)?(oblast|krai|okrug|republic|region|province|state|governorate|prefecture|county|district|department|canton|emirate|voivodeship|division|municipality|city)$/i;
/* Words that say what a place is, by sort: a strait is no gulf, and an island is no lake of the same name. In "Gunung Merapi" and "Jebel
   Marra" the mountain stands in the language of the country. */
const SORTS = {
    island: /\b(islands?|isles?|islets?|archipelago|atoll|pulau)\b/,
    mountain: /\b(mount|mountains?|volcano|gunung|jabal|jebel|djebel|jbel|gebel|cerro|volcan|nevado)\b/,
    strait: /\b(straits?|channel|passage)\b/,
    gulf: /\b(gulf|bay)\b/,
    sea: /\b(sea|ocean)\b/,
    lake: /\b(lake|lago|reservoir)\b/,
    desert: /\bdesert\b/,
    peninsula: /\bpeninsula\b/,
    valley: /\bvalleys?\b/,
    town: /\b(city|town)\b/,
    // what stands at a town or carries its name, and is not the town: a dam, a port, a power plant
    site: /\b(dam|canal|(?:international )?airport|air ?base|(?:air|naval|military) base|nuclear (?:power )?(?:plant|station|site|facility)|(?:power|enrichment) plant|cosmodrome|crossing|port(?=$))\b/,
  },
  WATER = ['strait', 'gulf', 'sea', 'lake'];
/* These and little words say nothing about which place is meant, for telling whether two names are about the same one. */
const COMMON = new RegExp(
    `${Object.values(SORTS)
      .map(r => r.source)
      .join(
        '|',
      )}|\\b(the|of|and|autonomous|oblast|krai|okrug|republic|region|province|state|governorate|prefecture|county|district|department|canton|emirate|voivodeship|division|municipality)\\b`,
    'g',
  ),
  ARTICLE = /\b(al|el|ad|ar|as|ash|at|ath|az|an|adh|ed|er|es|esh|et|ez|la|le|les|los|las)\b/g;
/* A name as it sounds, more or less, in letters that one hand or another would write the same: "khan younis" and "khan yunis". */
const once = s => s.replace(/(.)\1+/g, '$1'),
  // what is done to all but the first letter
  inside = (s, f) => s.slice(0, 1) + f(s.slice(1)),
  sound = s =>
    once(
      inside(
        s
          .replace(ARTICLE, ' ')
          .replace(/\be([zdrs])(?=\1)/g, '') // "Deir Ezzor"
          .replace(/ /g, '')
          .replace(/tch|tsch|ch/g, 'c')
          .replace(/sch|sh/g, 's')
          .replace(/kh/g, 'h')
          .replace(/ph/g, 'f')
          .replace(/zh|dzh|dj/g, 'j')
          .replace(/([bdgt])h/g, '$1')
          .replace(/ck|q|c(?=[aourlk]|$)/g, 'k')
          .replace(/x/g, 'ks')
          .replace(/[yj](?=[aeou])|y|ee|ie|ei/g, 'i')
          .replace(/ou|oo|w/g, 'u'),
        x => x.replace(/h/g, ''),
      ),
    ),
  bones = s => once(inside(s, x => x.replace(/[aeiou]+/g, '')));
/* How many letters have to be put in, left out or changed to get from one word to another. */
function steps(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let k = 1; k <= b.length; k++)
      next[k] = Math.min(row[k] + 1, next[k - 1] + 1, row[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/* A name without the words that say what it is, unless hardly anything is left then: the East Coast and the Red River. */
const MERE =
    /^(north|south|east|west|central|upper|lower|new|old|great|big|long|red|black|white|blue|green|yellow|gold|golden|st|san|santa)?$/,
  plainer = s => {
    const all = landWords(s);
    if (/^(?:the )?(?:gulf|bay|sea|straits?|islands?|city|town|desert) (?!of )/.test(plain(s))) return all; // the Gulf Coast is no coast called Gulf
    const bare = all.replace(COMMON, ' ').replace(/ +/g, ' ').trim();
    return MERE.test(bare) ? all : bare;
  },
  // the Banks Islands are in Vanuatu, and Banks Island is in Canada
  many = s => /\b(islands|isles|islets|archipelago)\b/.test(s),
  one = s => /\b(island|isle|islet)\b/.test(s),
  /* "Al Fallujah" and "En Naqoura" are told without the article as well. */
  unled = s => s.replace(/^(?:al|el|ad|ar|as|ash|at|ath|az|an|adh|ed|er|es|esh|et|ez|en) /, ''),
  sortOf = s => Object.keys(SORTS).find(k => SORTS[k].test(s)) || '',
  /* The sort of a place by what the lists say it is: Town, Mountains, Province, Nuclear site. '': an area, which can be many things. */
  sortIn = kind =>
    /^(town|village)$/i.test(kind)
      ? 'town'
      : kind === 'Cape'
        ? 'peninsula'
        : sortOf(kind.toLowerCase()) || (/\b(base|site|station|plant|port|bridge|crossing)$/i.test(kind) ? 'site' : ''),
  /** Whether a place can be of the sort that was asked for. its: the sort in its own name. */
  canBe = (sort, its, kind) => {
    if (!sort || its) return !sort || its === sort;
    if (kind === 'Sea') return WATER.includes(sort); // the lists call every water one
    const real = sortIn(kind);
    return real ? real === sort : sort === 'island'; // Jeju Island is a province, and some countries are an island
  },
  heardAs = new Map(); // name -> [its words, the bones of its sound, what sort it is, the bare name], since all names are compared each time
/**
 * For a name that is in no list as it is written: gives f(name of a place, what it is) -> how close that one comes.
 * 5: it begins with all the words, as "Frankfurt am Main" does with "Frankfurt". 4: it has them further on, or differs only in a word
 * that says what it is ("Qeshm Island"). 3: it sounds the same. 2: the same but for a letter or two. 1: alike. Nothing: another name.
 * With that, plainly: only a word that says what it is makes the difference. off: it is of another sort than the one asked for, such as
 * the town of Mosul for "Mosul Dam". long: the sound is long enough to tell names apart.
 */
function closeTo(asked) {
  const w = ` ${landWords(asked)} `,
    sort = sortOf(w),
    bare = plainer(asked),
    voice = sound(bare || w.trim()),
    frame = bones(voice),
    found = (n, more) => ({ n, long: voice.length > 6, ...more });
  return (name, kind) => {
    if (!heardAs.has(name)) {
      const n = ` ${landWords(name)} `,
        same = plainer(name);
      heardAs.set(name, [n, bones(sound(same)), sortOf(n), same]);
    }
    const [n, b, its, same] = heardAs.get(name),
      plainly =
        !!bare && (same === bare || unled(same) === unled(bare)) && (its !== 'town' || sort === 'town') && !(many(w) && one(n)), // Midwest City is no Midwest
      off = !canBe(sort, its, kind);
    if (w.length > 4 && n.startsWith(w)) return found(5, { plainly });
    if (w.length > 5 && n.includes(w)) return found(4, { plainly });
    if (b !== frame || !bare || (off && (its || !plainly))) return null;
    if (plainly) return found(4, { plainly, off });
    if (voice.length < 4) return null;
    const v = sound(same),
      d = steps(v, voice);
    if (!d) return found(3);
    return d > voice.length / 2 ? null : found(d <= (voice.length > 7 ? 2 : voice.length > 4 ? 1 : 0) ? 2 : 1);
  };
}
/* The closest of several names of one place. */
const likest = l => l.reduce((a, b) => (b && (!a || b.n > a.n) ? b : a), null),
  /* As it is told with a place that was found: { close, plainly, off, long }. */
  asClose = like =>
    like && {
      close: like.n,
      ...(like.plainly && { plainly: true }),
      ...(like.off && { off: true }),
      ...(like.long && { long: true }),
      ...(like.english && { english: true }),
      ...(like.named && { named: true }),
    };
const fitting = b => Math.log2(360 / Math.max(b[2] - b[0], (b[3] - b[1]) * 1.6, 0.01)),
  zoomOf = b => Math.max(2, Math.min(12, fitting(b)));
/** The zoom that shows a street and its houses, for what stands at an address. */
export const STREET = 15;
/**
 * How near one has to come to see what a place from findPlaces() is, as zoomTo in js/map/layers.js: 0 for a country or an area, whose
 * position is only somewhere in its middle, and less than STREET for a town or a park, which is more than its middle.
 */
export const nearTo = p => (p.country || p.area ? 0 : p.box ? Math.min(STREET, fitting(p.box)) : p.pop ? 11 : STREET);
/** The same for something that is so many metres across. Nothing when that is not said. */
export const across = m => (+m > 0 ? Math.max(0, Math.min(STREET, Math.log2(4e7 / m))) : undefined);
/** The zoom that shows what has to be seen from so near, for a map that flies there by itself: never more than part of a continent. */
export const viewFor = (near, most = 12) => Math.max(5, Math.min(most, near ?? most));
// a box over the date line ends in the east at more than 180
const within = (b, lat, lon) =>
  (lon < b[0] ? lon + 360 : lon) >= b[0] && (lon < b[0] ? lon + 360 : lon) <= b[2] && lat >= b[1] && lat <= b[3];
/**
 * Places in the bundled lists: countries, their states and provinces, seas, deserts and cities.
 * sure: the name fits one place far better than any other.
 * deep: looks through the lists of lesser known places and names as well, and gives also places whose name is not quite the one asked
 * for, such as Frankfurt am Main for "Frankfurt" and Khān Yūnis for "Khan Younis". close on them says how near they come: see
 * closeTo(), and 6 for one that is known by exactly that name too, as Hannover is by "Hanover". plainly, off and long: see there too. english: that other name is an English one.
 * named: it is called just so, but the list does not say whether it is in the country that was named.
 */
export async function localPlaces(q, n = 6, { deep = false } = {}) {
  const parts = q.split(',').map(plain),
    nm = parts[0],
    rest = parts.slice(1).filter(Boolean),
    [ctry, all, [regs, more]] = await Promise.all([
      countries(),
      cities(),
      deep ? deepLists() : Promise.all([areas().catch(() => []), otherNames().catch(() => new Map())]),
    ]);
  if (nm.length < 2) return [];
  folded ||= all.map(c => plain(c[0]));
  if (!namesOf.has(more))
    namesOf.set(
      more,
      all.map(c => more.get(`${c[0]}|${c[1]}`)?.filter(x => !x.at || Math.abs(x.at - c[3]) < 0.011)),
    );
  const rowNames = namesOf.get(more);
  const nameOf = new Map([...mainOf(ctry, c => c.a2)].map(([k, c]) => [k, commonName(c)])),
    nation = landOf(nm, ctry),
    nations = rest.map(r => landOf(r, ctry)),
    begun = landWords(nm),
    kinds = rest.map(r => r.replace(KIND, '')), // "Kharkiv, Kharkiv Oblast, Ukraine"
    near = deep ? closeTo(nm) : () => null,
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
        (r, i) =>
          cc.toLowerCase() === r ||
          nations[i] === cc ||
          (st && st.toLowerCase() === r) ||
          (cc === 'US' && r.length > 2 && plain(STATES[st] || '').startsWith(r)) ||
          (r.length > 2 && ` ${plain(nameOf.get(cc) || '')}`.includes(' ' + r)) || // "Seoul, Korea" is in South Korea
          (r.length > 3 &&
            !(st && STATES[st] && cc === 'US' && inUS.has(r)) && // the box around Missouri has the Springfield of Illinois in it
            regs.some(a => a.cc.includes(cc) && (a.fold.includes(r) || a.fold.includes(kinds[i])) && within(a.box, lat, lon))) ||
          // "Tiraspol, Transnistria", "Berbera, Somaliland"
          (r.length > 3 && plain(claimed(lat, lon)?.n || '').includes(r)) ||
          (nations[i]?.length > 2 && inOutline(lat, lon)?.n === nations[i]) ||
          // a place that is no city: "Starbase, TX", and "White House, Washington" with the city it lies in
          (!st &&
            ((cc === 'US' && regs.some(a => a.cc === cc && a.names[0] === STATES[r.toUpperCase()] && within(a.box, lat, lon))) ||
              (deep && (CITY[r] || r.length > 2) && townNear(plain(CITY[r] || r), cc, lat, lon)))),
      ),
    townNear = (name, cc, lat, lon) => all.some((c, i) => c[1] === cc && folded[i] === name && km(lat, lon, c[3], c[4]) < 40),
    out = [];
  if (!rest.length || deep)
    for (const c of ctry) {
      // by the name it is shown with, and by the long one in the list
      const called = commonName(c),
        names = [...new Set([called, c.n])],
        f = names.map(plain),
        meant =
          f.includes(nm) ||
          (nation &&
            nation === (c.a2 === '-99' ? c.n : c.a2) &&
            !(regs.length && /^(england|scotland|wales|northern ireland)$/.test(nm))) ||
          (code && (c.a2.toLowerCase() === nm || c.a3.toLowerCase() === nm)),
        same = meant && nations.every(x => x === nation), // "Taiwan, Republic of China"
        like = same ? null : meant ? { n: 3, plainly: true } : rest.length ? null : likest(names.map(n => near(n, 'Country'))); // "Kosovo, Serbia"
      if (
        same ||
        like ||
        f.some(x => x.startsWith(nm) || (nm.length > 3 && x.includes(' ' + nm))) ||
        (begun.length > 3 && names.some(n => landWords(n).startsWith(begun)))
      )
        out.push({
          name: called,
          sub: 'Country',
          lat: c.y,
          lon: c.x,
          zoom: 4,
          box: c.main,
          cc: c.a2,
          by: 'Natural Earth',
          rank: same ? 4e10 : 1e6 + (like?.n || 0) * 1e9,
          same,
          country: true,
          ...asClose(like),
        });
    }
  for (const a of regs) {
    const st = a.cc === 'US' && Object.keys(STATES).find(k => STATES[k] === a.names[0]),
      meant =
        a.fold.includes(nm) ||
        (code && !!st && st.toLowerCase() === nm) ||
        // the region around a large city goes by the other names of that one too: "Lvov Oblast". Washington State is not around Washington
        (nm.length > 3 &&
          !!more.get(`${a.names[0]}|${a.cc}`)?.some(x => x.f === nm) &&
          all.some(c => c[0] === a.names[0] && c[1] === a.cc && within(a.box, c[3], c[4])));
    let like = meant ? null : likest(a.names.map(x => near(x, a.kind)));
    if (!meant && !like && !a.fold.some(f => f.startsWith(nm)) && !(nm.length > 3 && a.fold[0].includes(' ' + nm))) continue;
    // "Black Sea, Ukraine": the list does not say which countries lie around a sea
    const loose = rest.length && !a.cc;
    if (loose ? !deep : rest.length && !a.cc.split(' ').some(k => fits(k, '', a.lat, a.lon))) continue;
    // the river Irrawaddy is not the region of that name
    if (a.kind === 'River' && !meant && KIND.test(q.split(',')[0].trim())) continue;
    // the Colorado River of Texas is another one, and for "Nile, Egypt" the spot in Sudan is no answer: see where its spot lies
    if (loose && a.kind === 'River') {
      const at = inOutline(a.lat, a.lon);
      if (!meant || !nations.every(x => x && (x === at?.a2 || x === at?.n))) continue;
    }
    const same = meant && !loose;
    if (loose) like = meant ? { n: 5, plainly: true, named: true } : like?.n > 3 ? { ...like, n: 2 } : null;
    if (loose && !like) continue;
    const river = a.kind === 'River',
      // the larger of two with the same name stands first, and whoever types "Ohi" rather means the state than the river
      big = Math.min(river && !same ? 1e5 : 3e5, span(a.box)) * asTyped(a.names),
      known = !river && /^(US|CA|AU|DE|IN|BR|GB|FR|IT|ES)$/.test(a.cc);
    out.push({
      name: a.names[0],
      sub: [
        a.kind,
        a.by
          ? 'claimed by ' + a.by
          : / /.test(a.cc)
            ? // Crimea is claimed by both, and a dam between two countries just stands in both
              (a.cc === 'UA RU' ? 'claimed by ' : '') +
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
      rank: (same ? (known ? 1e10 + 4e6 : 1e10) : (known ? 6e5 : 0) + (like?.n || 0) * 1e9) + big,
      pop: 0,
      same,
      ...asClose(like),
      area: known ? 2 : 1,
    });
  }
  const begins = nm === 'saint' ? 'st ' : nm,
    only = deep && nations.findLast(x => x?.length === 2), // the country that was named: only its cities have to be compared
    byAlias = []; // cities of which only another name begins with the words
  let largest = 0; // the people of the largest city that begins with them by its own name
  all.forEach((c, i) => {
    const same = folded[i] === nm || (!!nick && folded[i] === nick && c[5] > 5e5),
      names = (!only || c[1] === only) && !same && rowNames[i],
      called =
        names && // "Marawi" is another name of Marawi City
        (folded[i].startsWith(begins) ? deep && names.find(x => x.f === nm) : byOther(names));
    if (only && c[1] !== only) return;
    let like = null;
    if (deep && !same) {
      like = called?.f === nm ? { n: called.open ? 3 : 6, english: called.english } : near(c[0], 'Town');
      if (!like && names) {
        like = likest(names.map(x => near(x.name, 'Town'))); // "Hodeidah", where the list has "Hodeida"
        if (like) like = { ...like, n: Math.min(3, like.n) };
      }
    }
    if (!same && !called && !like && !folded[i].startsWith(begins)) return;
    if (!fits(c[1], c[2], c[3], c[4])) return;
    if (!same && !called && !like) largest = Math.max(largest, c[5]);
    out.push({
      name: c[0],
      sub: [STATES[c[2]] && c[1] === 'US' ? STATES[c[2]] : c[2], nameOf.get(c[1]) || c[1]].filter(Boolean).join(', '),
      lat: c[3],
      lon: c[4],
      zoom: 11,
      pop: c[5],
      cc: c[1],
      by: 'GeoNames',
      rank: same ? 1e10 + c[5] * asTyped([c[0]]) : (called ? c[5] / 2 : c[5]) + (like?.n || 0) * 1e9,
      same,
      ...asClose(like),
      ...(called && {
        also: called.f === nm ? q.split(',')[0].trim() : called.name,
        whole: called.f === nm && !called.open,
        open: called.open,
      }),
    });
    if (called && called.f !== nm && !like) byAlias.push(out.at(-1));
  });
  // "San Franc" is San Francisco and not Quito, which is San Francisco de Quito in full, unless the other city is far larger
  for (const o of byAlias) if (o.pop < largest * 20) o.rank = Math.min(o.rank, (largest * o.pop) / 4e7);
  /* "Bombay" is Mumbai and "Calcutta" is Kolkata, though a town in South Africa is called that too. But Bienne, which is also what some
     call Vienna, is first of all the town in Switzerland. The region around a city does not count against it. */
  const real = out.filter(o => o.same);
  for (const o of out)
    if (o.whole && real.every(x => (x.area && x.cc === o.cc && within(x.box, o.lat, o.lon)) || (x.pop > 0 && x.pop * 50 < o.pop)))
      Object.assign(o, { same: true, rank: 1e10 + 4 * o.pop });
  // the city of São Paulo comes before the state around it, which has the same name, and Timbuktu before a region half of it desert
  for (const c of out)
    if (c.same && c.pop > 5e4) {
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
        : // "St. Louis" as it is written there is not Saint-Louis in Senegal, and Sühbaatar is a town far from the province of Sükhbaatar
          !o.country && ((exact(a) && !exact(o)) || (often(a) > 8 * often(o) && (!a.area || code || exact(a) || !exact(o))));
  // every other place of the name counts, wherever it stands in the list: Bali is a town in India and an island of Indonesia
  if (a) a.sure = !!a.same && out.every(o => o === a || !o.same || a.main?.includes(o) || beats(o));
  // the list does not know everything: a small town that is the only one in it may share its name with a better known place
  if (a?.sure && !rest.length) a.small = !a.country && !a.area && !nick && a.pop < 3e5;
  // in the same country too, as Mihama in Japan does. The list of GeoNames has another name for such a town
  else if (a?.sure && !deep && a.pop < 1e5) a.small = !!more.get(`${a.name}|${a.cc}`)?.some(x => x.old);
  // another name can also be one that only few use, or the real one of a place that is not in the list: then that is asked for too
  if (a?.whole) {
    if (out.some(o => o !== a && o.same && !a.main?.includes(o))) a.sure = false;
    a.small = a.sure;
  }
  // what only begins like the other name of a city is no help where the name itself is there
  if (out.some(o => o.same)) out.splice(0, out.length, ...out.filter(o => !o.also || o.same || o.close));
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
  /* A small town far from a region, or from a better known place, that has its name in the same country: Mihama in Japan. A town of some
     size in the region gave it the name, and is not told apart from it. Tohoku is smaller than that. */
  const other = o =>
    o.same &&
    o.pop > 0 &&
    o.pop < 1e5 &&
    o.sub === nameOf.get(o.cc) &&
    shown.some(
      x =>
        x.same &&
        !x.pop &&
        x.cc === o.cc &&
        apart(o, x.lat, x.lon) > 30 &&
        !(o.pop > 17e3 && x.box && within(x.box, o.lat, o.lon)),
    );
  // two towns of one name in one country are told apart by the largest city around them, or else by the closest larger one
  for (const best of [c => c[5], (c, far) => 1 / (1 + far)]) {
    const near = shown
      .filter(o => alike(o) || other(o))
      .map(o => {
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
 * looked up at all: it is a link or a position that cannot be read, and then the list is empty, or one that can be read in two ways. deep: see localPlaces().
 */
export async function findPlaces(q, { online = true, ask = false, n = 6, deep = false } = {}) {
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
  const out = await localPlaces(q, n, { deep }),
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
        o =>
          fold(o.name) === fold(m.name) &&
          // two towns beside each other both have a High Street, which are told apart by what stands behind the name
          (apart.has(o) && o.sub !== m.sub
            ? km(o.lat, o.lon, m.lat, m.lon) < 1
            : km(o.lat, o.lon, m.lat, m.lon) < near || (o.box && within(o.box, m.lat, m.lon))),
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
