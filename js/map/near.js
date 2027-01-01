// Getting close: the map leans over, mountains rise, and the pictures of where you are going are fetched before you arrive.
import { DEM, SATELLITE, photoAt } from './style.js';
import { frugal } from '../core/saver.js';
import { compact } from '../core/dom.js';

const mix = (z, stops) => {
  const i = stops.findIndex(s => z < s[0]);
  if (i < 0) return stops.at(-1)[1];
  if (!i) return stops[0][1];
  const [a, x] = stops[i - 1],
    [b, y] = stops[i];
  return x + ((y - x) * (z - a)) / (b - a);
};
/**
 * How far the map leans at a zoom level as long as nobody tilts it by hand. It ends just past 60 degrees, because from there on the map
 * library takes coarser pictures for the far distance and sharper ones for the foreground: a quarter fewer in all.
 */
export const lean = z =>
  mix(z, [
    [9, 0],
    [10, 14],
    [12, 50],
    [13, 61],
  ]);

const rad = Math.PI / 180;
const tileAt = ([lon, lat], z) => {
  const n = 2 ** z;
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(Math.max(-85, Math.min(85, lat)) * rad)) / Math.PI) / 2) * n];
};
/**
 * The tiles of 256 pixels that will be on screen, nearest to the middle first. It follows the rays from the eye through the screen to the
 * ground, and there goes from large tiles to small ones until the tile is as detailed as the map library wants it at its distance.
 * mid: how many pixels from the top `at` is, when it is not in the middle because something covers a part of the map.
 */
export function inSight({ at, zoom, pitch, bearing = 0, w, h, mid = h / 2, fov = 36.87, graded = pitch > 60, most = 19 }) {
  if (!w || !h) return []; // the map is not on screen
  const half = (fov / 2) * rad,
    size = 512 * 2 ** zoom, // of the whole world, in pixels
    a = h / 2 / Math.tan(half) / size, // from the eye to the middle; everything from here on is in worlds
    [sp, cp, sb, cb] = [Math.sin(pitch * rad), Math.cos(pitch * rad), Math.sin(bearing * rad), Math.cos(bearing * rad)],
    [mx, my] = tileAt(at, 0),
    toWorld = (gx, gy) => [mx + gx * cb + gy * sb, my + gx * sb - gy * cb],
    eye = toWorld(0, -a * sp),
    up = a * cp,
    fixed = Math.max(0, Math.min(most, Math.round(zoom + 1))),
    found = new Map(),
    N = 26;
  const beside = (v, from, side) => Math.max(0, from - v, v - from - side); // from a point to a tile, along one side
  const detail = far => zoom + 1 + Math.log2(a / far / Math.cos(half)) + Math.log2(up / far) / 2;
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const dx = ((j / N - 0.5) * w) / size,
        dy = (mid - (i / N) * h) / size,
        fall = up - dy * sp;
      if (fall < a * 0.02) continue; // sky
      const t = up / fall,
        gx = t * dx,
        gy = -a * sp + t * (a * sp + dy * cp),
        [X, Y] = toWorld(gx, gy);
      if (Y < 0 || Y >= 1) continue;
      let z = graded ? Math.max(0, fixed - 6) : fixed,
        x,
        y;
      for (; ; z++) {
        const n = 2 ** z;
        [x, y] = [Math.floor(X * n), Math.floor(Y * n)];
        if (!graded || z >= most) break;
        const far = Math.hypot(beside(eye[0], x / n, 1 / n), beside(eye[1], y / n, 1 / n), up);
        if (z >= Math.round(detail(far))) break;
      }
      const n = 2 ** z,
        t3 = [z, ((x % n) + n) % n, y],
        k = t3.join(),
        d = Math.hypot(gx, gy);
      if (!found.has(k) || found.get(k)[0] > d) found.set(k, [d, t3]);
    }
  return [...found.values()].sort((p, q) => p[0] - q[0]).map(f => f[1]);
}
/* The tile a place is in and those next to it that are close, for shapes and mountains. */
function round(at, z) {
  const [x, y] = tileAt(at, z),
    n = 2 ** z,
    l = [];
  for (const i of new Set([x - 0.4, x + 0.4].map(Math.floor)))
    for (const j of new Set([y - 0.4, y + 0.4].map(Math.floor))) if (j >= 0 && j < n) l.push([z, ((i % n) + n) % n, j]);
  return l;
}
// the same choice of server as the map library makes, or the browser would fetch everything twice
const address = (tiles, [z, x, y]) =>
  photoAt(tiles[(x + y) % tiles.length].replace('{z}', z).replace('{x}', x).replace('{y}', y));

/** Fetches map pictures early. They land in the browser's own store, where the map finds them. */
export function ahead(map, looks, tiltAt, roomAt = () => map.getPadding()) {
  const seen = new Set();
  let queue = [],
    busy = 0,
    idle = new AbortController(); // stops what is fetched only just in case
  const next = () => {
    // a browser opens six lines to a server; what is fetched just in case leaves half of them free
    while (queue.length && busy < (queue[0][1] === 'high' ? 12 : 6)) {
      const [url, priority] = queue.shift();
      busy++;
      fetch(url, { priority, headers: { accept: 'image/webp,*/*' }, signal: priority === 'low' ? idle.signal : null })
        .then(r => r.arrayBuffer())
        // stopped, or no connection: later once more. A photo that does not exist is not asked for again
        .catch(e => (e.name === 'AbortError' || !navigator.onLine) && seen.delete(url))
        .finally(() => (busy--, next()));
    }
  };
  const want = (tiles, list, priority) => {
    for (const t of list) {
      const u = address(tiles, t);
      if (seen.has(u)) continue;
      seen.add(u);
      queue.push([u, priority]);
    }
    if (seen.size > 4000) seen.clear();
  };
  const photo = (at, zoom, most, priority) => {
    if (!looks().sat) return;
    const { clientWidth: w, clientHeight: h } = map.getContainer(),
      pitch = tiltAt(zoom),
      { top = 0, bottom = 0 } = roomAt() || {},
      mid = (h + top - bottom) / 2;
    want(
      SATELLITE.tiles,
      inSight({
        at,
        zoom,
        pitch,
        bearing: map.getBearing(),
        w,
        h,
        mid,
        graded: pitch > 60 || (looks().hills && zoom > 8.5),
      }).slice(0, most),
      priority,
    );
  };
  const shapes = (at, zoom, priority) => {
    const osm = map.getSource('osm')?.tiles;
    if (osm) want(osm, round(at, Math.min(14, Math.floor(zoom))), priority);
    // mountains are drawn from tiles one step larger than the rest
    if (looks().hills && zoom > 8.5) want(DEM.tiles, round(at, Math.min(DEM.maxzoom, Math.floor(zoom) - 1)), priority);
  };
  let pointer;
  map.on('mousemove', e => (pointer = e.lngLat));
  const makeWay = () => {
    for (const [url] of queue.filter(q => q[1] === 'low')) seen.delete(url);
    queue = queue.filter(q => q[1] === 'high');
  };
  map.on('movestart', makeWay);
  // At rest, the next steps closer are fetched for the middle of the screen and for where the mouse is. A phone is often away from
  // Wi-Fi, and Safari does not say whether it is: so there only after a moment of rest, one step, and the middle of it.
  let resting;
  const rest = () => {
    const zoom = map.getZoom();
    if (frugal() || document.hidden || zoom > 18 || map.isMoving()) return;
    const c = map.getCenter(),
      few = compact(),
      spots = [[c.lng, c.lat], ...(pointer && !few ? [[pointer.lng, pointer.lat]] : [])];
    for (const at of spots)
      for (const d of few ? [1] : [1, 2]) {
        photo(at, zoom + d, few ? 6 : 40 / d, 'low');
        if (zoom + d >= 11 && !few) shapes(at, zoom + d, 'low');
      }
    next();
  };
  map.on('movestart', () => clearTimeout(resting));
  map.on('idle', () => {
    clearTimeout(resting);
    if (!compact()) return rest();
    resting = setTimeout(rest, 1500);
  });
  return {
    /** Before a flight: what will be on screen at the end. */
    go(at, zoom) {
      makeWay();
      idle.abort();
      idle = new AbortController();
      photo(at, zoom, 70, 'high');
      shapes(at, zoom, 'high');
      next();
    },
  };
}
