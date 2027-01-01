// The calculations behind Geoint: directions, grid references, the Sun's day, links to other maps, and reading track files.
import { compass, sun } from '../core/geo.js';
import { EVEN, evenSin, way } from '../core/earth.js';
import * as U from '../core/units.js';
import { unzip } from './evidence.js';
import { EDGE } from './shadows.js';
import { listShapes } from './table.js';
const R = Math.PI / 180;

/** A length in km and an area in km², in the reader's units and exact enough for measuring. */
export const dist = d => U.dist(d, d < 100 ? 2 : 0);
export const area = U.area;
export const heading = b => `${Math.round(b) % 360}° (${compass(b)})`;

/** 52°30′59.9″N. Rounds first and splits after, so it never shows 60 seconds. */
export function dms(v, plus, minus) {
  const t = Math.round(Math.abs(v) * 36000);
  return `${Math.floor(t / 36000)}°${Math.floor(t / 600) % 60}′${((t % 600) / 10).toFixed(1)}″${v < 0 ? minus : plus}`;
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
    ['Panoramax', `https://explore.panoramax.fr/?focus=map&map=17/${a}/${o}`],
    ['Mapillary', `https://www.mapillary.com/app/?lat=${a}&lng=${o}&z=16`],
    ['Zoom Earth', `https://zoom.earth/#view=${a},${o},10z`],
  ];
}

/* ---- the Sun ---- */
const MIN = 6e4,
  DAY = 864e5;
/** Midnight by the Sun at this longitude, at the start of the day (YYYY-MM-DD) there. */
const midnight = (day, lon) => Date.parse(day + 'T00:00Z') - (lon / 15) * 36e5;
/**
 * The day by the Sun at a place that holds the moment t: { rise, set, top, high, low } with times in ms, or null for a sunrise or
 * sunset that does not happen. high and low: the greatest and least height of the Sun. span: [from, to], for the day of the clocks.
 */
export function sunDay(t, lat, lon, span) {
  const from = span?.[0] ?? midnight(new Date(t + (lon / 15) * 36e5).toISOString().slice(0, 10), lon),
    to = span?.[1] ?? from + DAY,
    out = { rise: null, set: null, top: from, high: -90, low: 90 };
  let was = null;
  for (let at = from; at <= to; at += MIN) {
    const { alt } = sun(at, lat, lon);
    // the moment between two minutes at which the edge was crossed
    const when = () => at - MIN * ((alt - EDGE) / (alt - was));
    if (was !== null && was <= EDGE && alt > EDGE && !out.rise) out.rise = when();
    if (was !== null && was > EDGE && alt <= EDGE) out.set = when();
    if (alt > out.high) {
      out.high = alt;
      out.top = at;
    }
    out.low = Math.min(out.low, alt);
    was = alt;
  }
  return out;
}
/**
 * A line that leaves a place towards az (degrees from north) and is so many pixels long on a flat map at that zoom: [[lon, lat], [lon, lat]].
 * It is worked out on the map itself. A line to a far point on the globe would leave the place in another direction on a flat map,
 * many degrees off when it is some hundred kilometres long.
 */
export function mapLine(lat, lon, az, pixels, zoom) {
  const world = 512 * 2 ** zoom, // pixels round the Earth
    y = Math.asinh(Math.tan(lat * R)) + ((pixels * Math.cos(az * R)) / world) * 2 * Math.PI;
  return [
    [lon, lat],
    [lon + ((pixels * Math.sin(az * R)) / world) * 360, Math.atan(Math.sinh(y)) / R],
  ];
}

/* ---- lengths and areas; positions as [lon, lat], the order files use ---- */
const between = (a, b) => way([a[1], a[0]], [b[1], b[0]]).km;
export const lineLength = c => c.slice(1).reduce((s, p, i) => s + between(c[i], p), 0);
/** Square kilometres inside a ring of a file. Its sides are straight on a flat map, as GeoJSON has it and as it is drawn. */
export function ringArea(c) {
  let s = 0,
    round = 0;
  for (let i = 0; i < c.length; i++) {
    const [ax, ay] = c[i],
      [bx, by] = c[(i + 1) % c.length],
      // the short way round, also across the date line
      dx = ((((bx - ax) % 360) + 540) % 360) - 180,
      n = Math.ceil(Math.abs(by - ay) / 10) || 1,
      step = (by - ay) / n;
    round += dx;
    // what lies between this side and the equator, from its latitudes (the sums of Gauss and Legendre with three points)
    for (let k = 0; k < n; k++) {
      const mid = ay + (k + 0.5) * step;
      s +=
        ((dx * R) / n) *
        ((8 * evenSin(mid) + 5 * (evenSin(mid - step * 0.3872983346) + evenSin(mid + step * 0.3872983346))) / 18);
    }
  }
  // a ring round a pole holds what is left of its half of the globe
  return (Math.abs(round) > 180 ? 2 * Math.PI - Math.abs(s) : Math.abs(s)) * EVEN ** 2;
}

/* ---- track files ---- */
const DEPTH = { Point: 0, MultiPoint: 1, LineString: 1, MultiLineString: 2, Polygon: 2, MultiPolygon: 3 },
  LEAST = { LineString: 2, MultiLineString: 2, Polygon: 3, MultiPolygon: 3 };
/** Positions as [lon, lat, height, time]. Leaves out what is not a position on Earth, and lines that become too short. */
function clean(c, depth, least, lost) {
  if (!Array.isArray(c)) return null;
  if (depth === 0) {
    const [x, y] = c.map(Number),
      up = c[2] == null || c[2] === '' ? NaN : +c[2],
      t = c[3] ? Date.parse(c[3]) : NaN;
    if (c[0] !== null && c[0] !== '' && Math.abs(x) <= 360 && Math.abs(y) <= 90)
      return [x, y, isNaN(up) ? null : up, isNaN(t) ? null : t];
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
    // the times of a track stand beside it: one for each position
    const times = props.coordTimes ?? props.coordinateProperties?.times,
      timed = (c, t) => (Array.isArray(c) && Array.isArray(t) ? c.map((p, i) => [p[0], p[1], p[2], t[i]]) : c),
      full = clean(
        g.type === 'LineString'
          ? timed(g.coordinates, times)
          : g.type === 'MultiLineString'
            ? g.coordinates?.map((c, i) => timed(c, times?.[i]))
            : g.type === 'Point'
              ? [...(g.coordinates || []).slice(0, 3), ...((g.coordinates || []).length === 2 ? [null] : []), props.time]
              : g.coordinates,
        DEPTH[g.type],
        LEAST[g.type],
        lost,
      ),
      short = (c, deep) => (deep ? c.map(x => short(x, deep - 1)) : c.slice(0, 2));
    if (full) {
      const p = g.type === 'Point' ? full : [];
      out.push({
        type: 'Feature',
        geometry: { type: g.type, coordinates: short(full, DEPTH[g.type]) },
        properties: {
          name: String(props.name ?? props.title ?? ''),
          ...(props.desc && { desc: String(props.desc).slice(0, 500) }),
          ...(p[2] != null && { up: p[2] }),
          ...(p[3] != null && { t: p[3] }),
        },
        // lines with a height or a time at each position, for the numbers beside the map
        ...(/LineString/.test(g.type) && { lines: g.type === 'LineString' ? [full] : full }),
      });
    }
  }
  return out;
}
const CLIMB = 3; // metres that count as up or down; less is the noise of the receiver
/**
 * What the heights and times of tracks say, or null where there are none: { from, to, seconds, speed, top, low, high, up, down }.
 * Speeds in km/h; top is the fastest stretch of at least ten seconds.
 */
export function trackFacts(lines) {
  const out = { from: null, to: null, seconds: 0, speed: null, top: null, low: null, high: null, up: 0, down: 0 };
  let way = 0; // km that have times
  // a file that only knows zeros has no heights
  const high = lines.some(l => l.some(p => p[2]));
  for (const l of lines) {
    let ref = null,
      back = 0;
    const along = [0];
    l.forEach((p, i) => i && along.push(along[i - 1] + between(l[i - 1], p)));
    l.forEach((p, i) => {
      if (high && p[2] != null) {
        out.low = Math.min(out.low ?? Infinity, p[2]);
        out.high = Math.max(out.high ?? -Infinity, p[2]);
        ref ??= p[2];
        if (Math.abs(p[2] - ref) >= CLIMB) {
          out[p[2] > ref ? 'up' : 'down'] += Math.abs(p[2] - ref);
          ref = p[2];
        }
      }
      if (p[3] == null) return;
      out.from = Math.min(out.from ?? Infinity, p[3]);
      out.to = Math.max(out.to ?? -Infinity, p[3]);
      // the shortest stretch behind this point that took ten seconds or more
      while (back + 1 < i && l[back + 1][3] != null && p[3] - l[back + 1][3] >= 1e4) back++;
      if (l[back][3] != null && p[3] - l[back][3] >= 1e4)
        out.top = Math.max(out.top ?? 0, ((along[i] - along[back]) / (p[3] - l[back][3])) * 36e5);
    });
    const [a, b] = [l.find(p => p[3] != null), l.findLast(p => p[3] != null)];
    if (a && b[3] > a[3]) {
      out.seconds += (b[3] - a[3]) / 1e3;
      way += along[l.indexOf(b)] - along[l.indexOf(a)];
    }
  }
  if (out.seconds) out.speed = (way / out.seconds) * 3600;
  return out.from === null && out.low === null ? null : out;
}
const UNKNOWN = 'This file is damaged or is not a GPX, KML, GeoJSON or CSV file.';
/** A description in KML is often a piece of a web page: only its words count. */
const plainText = t => t && new DOMParser().parseFromString(t, 'text/html').body.textContent.trim().replace(/\s+/g, ' ');
function xmlShapes(text) {
  const x = new DOMParser().parseFromString(text, 'text/xml');
  if (x.querySelector('parsererror')) throw new Error(UNKNOWN);
  const all = (e, t) => [...e.getElementsByTagNameNS('*', t)],
    named = e => [...e.children].find(c => c.localName === 'name')?.textContent.trim(),
    child = (e, n) => [...e.children].find(c => c.localName === n)?.textContent.trim(),
    // position, height and time of a point in a GPX file
    at = e => [e.getAttribute('lon') || null, e.getAttribute('lat') || null, child(e, 'ele'), child(e, 'time')],
    list = e => (all(e, 'coordinates')[0]?.textContent.trim().split(/\s+/) || []).filter(Boolean).map(s => s.split(',')),
    f = (type, coordinates, name, more) => ({
      type: 'Feature',
      geometry: { type, coordinates: type === 'Point' ? coordinates?.slice(0, 3) : coordinates },
      properties: { name, ...more },
    }),
    out = [];
  for (const t of all(x, 'trk'))
    for (const s of all(t, 'trkseg')) {
      const l = all(s, 'trkpt').map(at);
      out.push(f('LineString', l, named(t) || 'Track', { coordTimes: l.map(p => p[3]) }));
    }
  for (const r of all(x, 'rte')) out.push(f('LineString', all(r, 'rtept').map(at), named(r) || 'Route'));
  for (const w of all(x, 'wpt'))
    out.push(f('Point', at(w), named(w), { time: child(w, 'time'), desc: child(w, 'desc') || child(w, 'cmt') }));
  for (const p of all(x, 'Placemark')) {
    const n = named(p),
      more = { time: all(p, 'when')[0]?.textContent.trim(), desc: plainText(child(p, 'description')) };
    for (const e of all(p, 'Point')) out.push(f('Point', list(e)[0], n, more));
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
          { coordTimes: all(e, 'when').map(w => w.textContent.trim()) },
        ),
      );
  }
  return { type: 'FeatureCollection', features: out };
}
const MOST = 40e6;
/** The words of a file. Spreadsheets on Windows still write lists in the letters of old (1252), or with two bytes for each sign. */
async function wordsOf(f) {
  const b = new Uint8Array(await f.arrayBuffer()),
    wide = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : '';
  if (wide) return new TextDecoder(wide).decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder('windows-1252').decode(b);
  }
}
/**
 * Reads a GPX, KML, KMZ or GeoJSON file or a list: { features, points, lost, without, box: [[w, s], [e, n]], length, area, track }.
 * track: what trackFacts() says about its lines. without: lines of a list that hold no position. aside: a column of it that was left out.
 * lost: positions that are not on Earth. Throws a sentence for the reader when nothing can be shown.
 */
export async function readShapes(f) {
  const big = () => new Error('This file is too large to show here. The limit is 40 MB. Split it or save it with fewer points.');
  if (f.size > MOST) throw big();
  let text,
    data = f;
  if ((await f.slice(0, 2).text()) === 'PK') {
    // pictures and other files beside it do not matter
    const inside = await unzip(f, { only: /\.kml$|^xl\/workbook\.xml$|^mimetype$/i, most: MOST }),
      kml = [...inside].find(([path]) => /\.kml$/i.test(path))?.[1];
    if (!kml && (inside.has('xl/workbook.xml') || /spreadsheet/.test(await inside.get('mimetype')?.text())))
      throw new Error('This is a spreadsheet. Save it there as CSV and choose that file, or copy its rows and paste them here.');
    if (!kml) throw new Error('There is no KML file inside this ZIP file.');
    data = kml;
  }
  text = await wordsOf(data);
  if (text.includes('\0')) throw new Error(UNKNOWN);
  let g;
  if (/^\s*[{[]/.test(text))
    try {
      g = JSON.parse(text);
    } catch {
      throw new Error('This file is damaged: it is not complete GeoJSON.');
    }
  else g = /^\s*</.test(text) ? xmlShapes(text) : listShapes(text);
  const lost = { n: 0 },
    features = flat(Array.isArray(g) ? { type: 'FeatureCollection', features: g } : g, {}, lost),
    out = { features, points: 0, lost: lost.n, without: g.without || 0, aside: g.aside || '', box: null, length: 0, area: 0 };
  if (!features.length)
    throw new Error(
      lost.n
        ? 'The positions in this file are not latitude and longitude in degrees, so they cannot be shown.'
        : g.lines
          ? 'There is no position in this list. It needs columns called lat and lon, or a position in each line, such as 48.8583, 2.2945.'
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
  out.track = trackFacts(features.flatMap(x => x.lines || []));
  out.box = [
    [w, s],
    [e, n],
  ];
  return out;
}
