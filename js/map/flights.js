// What is told of one aircraft in the air: how high and how fast it is, where it has flown since the layer was switched on, and
// between which airports its flight usually goes.
import { get } from '../core/net.js';
import { num } from '../core/dom.js';
import { dest, km } from '../core/geo.js';
import { height, imperial, speed } from '../core/units.js';

/* ---- height and speed ---- */
/* Whoever has chosen miles counts in feet as the pilots do; to others both are told. */
const words = (km, ft) => () => (imperial() ? ft : `${km} (${ft[0].toLowerCase() + ft.slice(1)})`);
/** The colour key: [colour, words, from how many feet]. */
export const HIGH = [
  ['#c79bff', words('Above 9 km', 'Above 30,000 ft'), 3e4],
  ['#55c8f2', words('6 to 9 km', '20,000 to 30,000 ft'), 2e4],
  ['#7ee081', words('3 to 6 km', '10,000 to 20,000 ft'), 1e4],
  ['#ffc857', words('Below 3 km', 'Below 10,000 ft'), 1],
  ['#a7adbb', 'On the ground, or height not sent', 0],
];
/** Line of the colour key for a height in feet. */
export const level = ft => HIGH.findIndex(l => (ft || 0) >= l[2] || l[2] === 0);
/** "10,668 m (35,000 ft)": pilots and controllers of most countries count in feet, so those are told as well. */
export const upTo = ft =>
  ft == null ? 'Not sent' : ft === 0 ? 'On the ground' : imperial() ? `${num(ft)} ft` : `${height(ft * 0.3048)} (${num(ft)} ft)`;
export const fast = knots => (knots == null ? 'Not sent' : `${speed(knots * 1.852)} (${Math.round(knots)} knots)`);

/* ---- where it has flown ---- */
const GAP = 6 * 6e4, // after this long without an answer the line begins anew: in between it can have been anywhere
  MOST = 600; // spots of one aircraft, about seven hours
const seen = new Map(); // transponder code -> [[lon, lat, when], ...]
/** Notes where everybody was, with every answer of a feed. rows: as planes() in layers.js makes them. */
export function note(rows, now = Date.now()) {
  for (const [code, l] of seen) if (now - l.at(-1)[2] > GAP) seen.delete(code);
  for (const a of rows) {
    if (a[6] === 0 || !(a[9] <= now + 6e4)) continue;
    const l = seen.get(a[0]) || [],
      last = l.at(-1);
    if (last && (a[9] <= last[2] || km(last[1], last[0], a[4], a[5]) < 0.15)) {
      if (last) last[2] = Math.max(last[2], a[9]);
      continue;
    }
    l.push([a[5], a[4], a[9]]);
    if (l.length > MOST) l.shift();
    seen.set(a[0], l);
  }
}
/** The spots at which it was heard, as [lon, lat], oldest first. */
export const flown = code => (seen.get(code) || []).map(p => p.slice(0, 2));

/* ---- where its flight usually goes ---- */
const routes = new Map(); // call sign -> what adsbdb says, or null when it does not know the flight
/** "BAW117" is the 117 of an airline. Private aircraft call themselves by their number plate and are never asked for. */
export const isFlight = sign => /^[A-Z]{3}\d{1,4}[A-Z]{0,2}$/.test(sign || '');
export const routeOf = sign => routes.get(sign);
export async function askRoute(sign) {
  if (routes.has(sign)) return routes.get(sign);
  const r = await get('https://api.adsbdb.com/v0/callsign/' + encodeURIComponent(sign), { src: 'adsbdb', ttl: 36e5 }).catch(e => {
    if (e.status === 404) return null; // it does not know this flight
    throw e;
  });
  const f = r?.response?.flightroute,
    port = x =>
      x?.latitude != null && { name: `${x.name}${x.iata_code ? ` (${x.iata_code})` : ''}`, land: x.country_name, lat: x.latitude, lon: x.longitude }; // prettier-ignore
  const way = f && [f.origin, f.midpoint, f.destination].map(port).filter(Boolean);
  routes.set(sign, f ? { airline: f.airline?.name, number: f.callsign_iata, way } : null);
  return routes.get(sign);
}
/* Numbers are given to other flights too: a route that leads far past the place where the aircraft is now is not this one. */
export const fits = (way, lat, lon) =>
  way.slice(1).some((b, i) => {
    const a = way[i],
      far = km(a.lat, a.lon, b.lat, b.lon);
    return km(a.lat, a.lon, lat, lon) + km(lat, lon, b.lat, b.lon) < far * 1.25 + 250;
  });
/** The facts for the panel, and whether the route can be drawn. */
export function routeFacts(r, lat, lon) {
  if (!r) return { facts: [] };
  const ok = r.way.length > 1 && fits(r.way, lat, lon),
    name = p => p && [p.name, p.land].filter(Boolean).join(', ');
  return {
    ok,
    facts: [
      ['Airline', r.airline],
      ['Flight number', r.number],
      ...(ok
        ? [
            ['Usually from', name(r.way[0])],
            ['By way of', r.way.length > 2 && name(r.way[1])],
            ['Usually to', name(r.way.at(-1))],
          ]
        : r.way.length > 1
          ? [['Route', 'The usual one of this number does not fit where it is now']]
          : []),
    ],
  };
}
/** The shortest way over the globe between two spots, as points [lon, lat]. */
export function arc(a, b, n = 48) {
  const R = Math.PI / 180,
    at = p => [Math.cos(p.lat * R) * Math.cos(p.lon * R), Math.cos(p.lat * R) * Math.sin(p.lon * R), Math.sin(p.lat * R)],
    [p, q] = [at(a), at(b)],
    w = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
  if (w < 1e-6) return [[a.lon, a.lat], [b.lon, b.lat]]; // prettier-ignore
  return Array.from({ length: n + 1 }, (_, i) => {
    const [s, t] = [Math.sin(w * (1 - i / n)) / Math.sin(w), Math.sin((w * i) / n) / Math.sin(w)],
      [x, y, z] = p.map((v, k) => v * s + q[k] * t);
    return [Math.atan2(y, x) / R, Math.atan2(z, Math.hypot(x, y)) / R];
  });
}
/** The lines of a chosen aircraft: { seen, usual }. */
export function lines(code, sign, lat, lon) {
  const r = routes.get(sign);
  return {
    seen: flown(code),
    usual: r?.way.length > 1 && fits(r.way, lat, lon) ? r.way.slice(1).flatMap((b, i) => arc(r.way[i], b)) : [],
  };
}

/* ---- as far as the feed tells ---- */
/** The edge of the circle a feed answers for, as a shape for the map. */
export const rim = (lat, lon, far) =>
  Math.abs(lat) + far / 111 < 85
    ? [
        {
          type: 'Feature',
          properties: { part: 'rim' },
          geometry: { type: 'LineString', coordinates: Array.from({ length: 91 }, (_, i) => dest(lat, lon, 90 - i * 4, far)) },
        },
      ]
    : [];
