// The calculations behind Geoint: directions, grid references, the Sun's day, links to other maps, and reading track files.
import { compass, dest, km, sun } from '../core/geo.js';
import { unzip } from './evidence.js';
const R = Math.PI / 180;

/** Direction from a to b, both [lat, lon], in degrees from true north. */
export const bearing = (a, b) => {
  const y = Math.sin((b[1] - a[1]) * R) * Math.cos(b[0] * R),
    x = Math.cos(a[0] * R) * Math.sin(b[0] * R) - Math.sin(a[0] * R) * Math.cos(b[0] * R) * Math.cos((b[1] - a[1]) * R);
  return (Math.atan2(y, x) / R + 360) % 360;
};
const round = n => Math.round(n).toLocaleString('en-US');
export const dist = d => (d < 1 ? round(d * 1e3) + ' m' : d < 100 ? d.toFixed(2) + ' km' : round(d) + ' km');
export const area = a => (a < 1 ? round(a * 1e6) + ' m²' : a < 100 ? a.toFixed(2) + ' km²' : round(a) + ' km²');
export const heading = b => `${Math.round(b) % 360}° (${compass(b)})`;

/** 52°30′59.9″N. Rounds first and splits after, so it never shows 60 seconds. */
export function dms(v, plus, minus) {
  const t = Math.round(Math.abs(v) * 36000);
  return `${Math.floor(t / 36000)}°${Math.floor(t / 600) % 60}′${((t % 600) / 10).toFixed(1)}″${v < 0 ? minus : plus}`;
}

/** The UTM grid reference, or null near the poles, where that grid is not defined. */
export function utm(lat, lon) {
  if (lat < -80 || lat > 84) return null;
  lon = ((((lon + 180) % 360) + 360) % 360) - 180;
  let z = Math.floor((lon + 180) / 6) + 1;
  // southern Norway and Svalbard have zones of their own width
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) z = 32;
  if (lat >= 72 && lon >= 0 && lon < 42) z = lon < 9 ? 31 : lon < 21 ? 33 : lon < 33 ? 35 : 37;
  const a = 6378137,
    e2 = 0.00669438,
    k = 0.9996,
    f = lat * R,
    l = (lon - (z * 6 - 183)) * R,
    N = a / Math.sqrt(1 - e2 * Math.sin(f) ** 2),
    T = Math.tan(f) ** 2,
    ep = e2 / (1 - e2),
    C = ep * Math.cos(f) ** 2,
    A = Math.cos(f) * l,
    M =
      a *
      ((1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256) * f -
        ((3 * e2) / 8 + (3 * e2 * e2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * f) +
        ((15 * e2 * e2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * f) -
        ((35 * e2 ** 3) / 3072) * Math.sin(6 * f)),
    east = k * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5) / 120) + 5e5,
    north =
      k *
        (M +
          N *
            Math.tan(f) *
            ((A * A) / 2 +
              ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 +
              ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6) / 720)) +
      (lat < 0 ? 1e7 : 0);
  return `Zone ${z} ${lat < 0 ? 'south' : 'north'}, ${east.toFixed(0)} m east, ${north.toFixed(0)} m north`;
}

/** The same spot on other maps. Most take latitude first; Yandex takes longitude first. */
export function mapLinks(lat, lon) {
  const a = lat.toFixed(6),
    o = lon.toFixed(6);
  return [
    ['Google Maps', `https://www.google.com/maps/search/?api=1&query=${a},${o}`],
    ['Google satellite', `https://www.google.com/maps/@?api=1&map_action=map&center=${a},${o}&zoom=18&basemap=satellite`],
    ['Street View', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${a},${o}`],
    ['Bing', `https://www.bing.com/maps?cp=${a}~${o}&sp=point.${a}_${o}_Pin&lvl=18&style=a`],
    ['Yandex', `https://yandex.com/maps/?ll=${o},${a}&pt=${o},${a}&z=17&l=sat`],
    ['OpenStreetMap', `https://www.openstreetmap.org/?mlat=${a}&mlon=${o}#map=17/${a}/${o}`],
    ['Copernicus', `https://browser.dataspace.copernicus.eu/?zoom=14&lat=${a}&lng=${o}`],
    ['Mapillary', `https://www.mapillary.com/app/?lat=${a}&lng=${o}&z=16`],
    ['Zoom Earth', `https://zoom.earth/#view=${a},${o},10z`],
  ];
}

/* ---- the Sun ---- */
const MIN = 6e4,
  DAY = 864e5,
  EDGE = -0.833; // the Sun's upper edge touches the horizon, with the usual bending of light
/** Midnight by the Sun at this longitude, at the start of the day (YYYY-MM-DD) there. */
const midnight = (day, lon) => Date.parse(day + 'T00:00Z') - (lon / 15) * 36e5;
/**
 * The day by the Sun at a place that holds the moment t: { rise, set, top, high, low } with times in ms, or null for a sunrise or
 * sunset that does not happen. high and low: the greatest and least height of the Sun.
 */
export function sunDay(t, lat, lon) {
  const from = midnight(new Date(t + (lon / 15) * 36e5).toISOString().slice(0, 10), lon),
    out = { rise: null, set: null, top: from, high: -90, low: 90 };
  let was = null;
  for (let at = from; at <= from + DAY; at += MIN) {
    const { alt } = sun(at, lat, lon);
    if (was !== null && was <= EDGE && alt > EDGE && !out.rise) out.rise = at;
    if (was !== null && was > EDGE && alt <= EDGE) out.set = at;
    if (alt > out.high) {
      out.high = alt;
      out.top = at;
    }
    out.low = Math.min(out.low, alt);
    was = alt;
  }
  return out;
}
/** When a shadow on that day pointed to dir (degrees) and was len times as long as the object is high: [[from, to]], in ms. */
export function shadowTimes({ day, lat, lon, dir = null, len = null }) {
  const from = midnight(day, lon),
    out = [];
  let run = null;
  for (let at = from; at < from + DAY; at += MIN) {
    const s = sun(at, lat, lon),
      off = dir === null ? 0 : Math.abs(((((s.az + 180 - dir) % 360) + 540) % 360) - 180),
      part = len === null ? 0 : Math.abs(1 / Math.tan(s.alt * R) / len - 1);
    if (s.alt >= 1 && off < 2.5 && part < 0.08) {
      if (!run) out.push((run = [at, at]));
      run[1] = at;
    } else run = null;
  }
  return out;
}
export const sunLine = (lat, lon, az, d) => [[lon, lat], dest(lat, lon, az, d)];

/* ---- lengths and areas; positions as [lon, lat], the order files use ---- */
export const lineLength = c => c.slice(1).reduce((s, p, i) => s + km(c[i][1], c[i][0], p[1], p[0]), 0);
/** Square kilometres inside a ring. */
export function ringArea(c) {
  let s = 0;
  for (let i = 0; i < c.length; i++) {
    const [ax, ay] = c[i],
      [bx, by] = c[(i + 1) % c.length],
      // the short way round, also across the date line
      dx = ((((bx - ax) % 360) + 540) % 360) - 180;
    s += dx * R * (2 + Math.sin(ay * R) + Math.sin(by * R));
  }
  return Math.abs((s * 6371.0088 ** 2) / 2);
}

/* ---- track files ---- */
const DEPTH = { Point: 0, MultiPoint: 1, LineString: 1, MultiLineString: 2, Polygon: 2, MultiPolygon: 3 },
  LEAST = { LineString: 2, MultiLineString: 2, Polygon: 3, MultiPolygon: 3 };
/** Positions as [lon, lat] without heights. Leaves out what is not a position on Earth, and lines that become too short. */
function clean(c, depth, least, lost) {
  if (!Array.isArray(c)) return null;
  if (depth === 0) {
    const [x, y] = c.map(Number);
    if (c[0] !== null && c[0] !== '' && Math.abs(x) <= 360 && Math.abs(y) <= 90) return [x, y];
    lost.n++;
    return null;
  }
  const l = c.map(x => clean(x, depth - 1, least, lost)).filter(Boolean);
  return l.length >= (depth === 1 ? least || 1 : 1) ? l : null;
}
/** Any GeoJSON as a flat list of features with one plain shape each. */
function flat(g, props, lost, out = [], deep = 0) {
  if (!g || typeof g !== 'object' || deep > 20) return out;
  if (g.type === 'FeatureCollection') for (const f of g.features || []) flat(f, {}, lost, out, deep + 1);
  else if (g.type === 'Feature') flat(g.geometry, g.properties || {}, lost, out, deep + 1);
  else if (g.type === 'GeometryCollection') for (const x of g.geometries || []) flat(x, props, lost, out, deep + 1);
  else if (g.type in DEPTH) {
    const coordinates = clean(g.coordinates, DEPTH[g.type], LEAST[g.type], lost);
    if (coordinates)
      out.push({
        type: 'Feature',
        geometry: { type: g.type, coordinates },
        properties: { name: String(props.name ?? props.title ?? '') },
      });
  }
  return out;
}
function xmlShapes(text) {
  const x = new DOMParser().parseFromString(text, 'text/xml');
  if (x.querySelector('parsererror')) throw new Error('This file is damaged or is not a GPX, KML or GeoJSON file.');
  const all = (e, t) => [...e.getElementsByTagNameNS('*', t)],
    named = e => [...e.children].find(c => c.localName === 'name')?.textContent.trim(),
    at = e => [e.getAttribute('lon') || null, e.getAttribute('lat') || null],
    list = e => (all(e, 'coordinates')[0]?.textContent.trim().split(/\s+/) || []).filter(Boolean).map(s => s.split(',')),
    f = (type, coordinates, name) => ({ type: 'Feature', geometry: { type, coordinates }, properties: { name } }),
    out = [];
  for (const t of all(x, 'trk'))
    for (const s of all(t, 'trkseg')) out.push(f('LineString', all(s, 'trkpt').map(at), named(t) || 'Track'));
  for (const r of all(x, 'rte')) out.push(f('LineString', all(r, 'rtept').map(at), named(r) || 'Route'));
  for (const w of all(x, 'wpt')) out.push(f('Point', at(w), named(w)));
  for (const p of all(x, 'Placemark')) {
    const n = named(p);
    for (const e of all(p, 'Point')) out.push(f('Point', list(e)[0], n));
    for (const e of all(p, 'LineString')) out.push(f('LineString', list(e), n));
    for (const e of all(p, 'Polygon'))
      out.push(f('Polygon', [...all(e, 'outerBoundaryIs'), ...all(e, 'innerBoundaryIs')].map(list), n));
    for (const e of all(p, 'LinearRing')) if (!/BoundaryIs$/.test(e.parentNode.localName)) out.push(f('LineString', list(e), n));
    for (const e of all(p, 'Track'))
      out.push(
        f(
          'LineString',
          all(e, 'coord').map(c => c.textContent.trim().split(/\s+/)),
          n,
        ),
      );
  }
  return { type: 'FeatureCollection', features: out };
}
const MOST = 40e6;
/**
 * Reads a GPX, KML, KMZ or GeoJSON file: { features, points, lost, box: [[w, s], [e, n]], length, area }.
 * lost: positions that are not on Earth. Throws a sentence for the reader when nothing can be shown.
 */
export async function readShapes(f) {
  const big = () => new Error('This file is too large to show here. The limit is 40 MB. Split it or save it with fewer points.');
  if (f.size > MOST) throw big();
  let text,
    data = f;
  if ((await f.slice(0, 2).text()) === 'PK') {
    const inside = await unzip(f, MOST),
      name = [...inside.keys()].find(n => /\.kml$/i.test(n));
    if (!name) throw new Error('There is no KML file inside this ZIP file.');
    data = inside.get(name);
  }
  text = (await data.text()).replace(/^\ufeff/, '');
  let g;
  if (/^\s*[{[]/.test(text))
    try {
      g = JSON.parse(text);
    } catch {
      throw new Error('This file is damaged: it is not complete GeoJSON.');
    }
  else g = xmlShapes(text);
  const lost = { n: 0 },
    features = flat(Array.isArray(g) ? { type: 'FeatureCollection', features: g } : g, {}, lost),
    out = { features, points: 0, lost: lost.n, box: null, length: 0, area: 0 };
  if (!features.length)
    throw new Error(
      lost.n
        ? 'The positions in this file are not latitude and longitude in degrees, so they cannot be shown.'
        : 'There are no positions in this file.',
    );
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c, deep) => {
    if (deep) return c.forEach(x => walk(x, deep - 1));
    out.points++;
    w = Math.min(w, c[0]);
    e = Math.max(e, c[0]);
    s = Math.min(s, c[1]);
    n = Math.max(n, c[1]);
  };
  for (const { geometry: q } of features) {
    walk(q.coordinates, DEPTH[q.type]);
    if (q.type === 'LineString') out.length += lineLength(q.coordinates);
    if (q.type === 'MultiLineString') q.coordinates.forEach(c => (out.length += lineLength(c)));
    for (const p of q.type === 'Polygon' ? [q.coordinates] : q.type === 'MultiPolygon' ? q.coordinates : [])
      p.forEach((ring, i) => (out.area += ringArea(ring) * (i ? -1 : 1)));
  }
  out.box = [
    [w, s],
    [e, n],
  ];
  return out;
}
