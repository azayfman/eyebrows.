// Which side of the globe shows some places together, and how close one can come to it. Nobody sees half of the Earth at once: what lies
// near the edge of its disc is pressed flat there, and a little further on it is behind it.
const RAD = Math.PI / 180,
  SEEN = 68; // degrees from the middle of the picture to where a thing can still be made out

const vec = ({ lat, lon }) => [
    Math.cos(lat * RAD) * Math.cos(lon * RAD),
    Math.cos(lat * RAD) * Math.sin(lon * RAD),
    Math.sin(lat * RAD),
  ],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = a => {
    const l = Math.hypot(...a);
    return l > 1e-9 ? a.map(x => x / l) : null;
  },
  // never the very pole: every way from there leads to the south, and the map would stop somewhere beside it
  spot = ([x, y, z]) => ({ lat: Math.max(-89.9, Math.min(89.9, Math.asin(z) / RAD)), lon: Math.atan2(y, x) / RAD });
/* The one that is furthest from c. */
const furthest = (c, l) => l.reduce((a, b) => (dot(c, b) < dot(c, a) ? b : a));
/* The middle of the smallest circle around points that fit on one half of the Earth: it goes to the furthest one in ever smaller steps. */
function middleOf(l) {
  let c = l[0];
  for (let i = 1; i < 500; i++) {
    const f = furthest(c, l);
    c = c.map((x, k) => x + (f[k] - x) / (i + 1));
  }
  return unit(c) || l[0];
}

/** [west, south, east, north] around places. A box that would go the long way round the Earth crosses the date line instead. */
export function boxOf(l) {
  const la = l.map(n => n.lat),
    span = lo => lo.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [Infinity, -Infinity]),
    plain = span(l.map(n => n.lon)),
    over = span(l.map(n => (n.lon < 0 ? n.lon + 360 : n.lon))),
    [w, e] = over[1] - over[0] < plain[1] - plain[0] ? over : plain,
    [s, n] = span(la);
  return [w, s, e, n];
}
/**
 * The side of the Earth that shows all of these places, or as many of them as can be. Gives { at: { lat, lon } in the middle, reach: how
 * many degrees from there the furthest one is, seen: those that it shows, behind: the others }.
 */
export function bestSide(places) {
  const all = places.map(vec),
    least = Math.cos(SEEN * RAD),
    told = l => {
      const shown = all.filter((_, i) => l[i]),
        c = middleOf(shown);
      return {
        at: spot(c),
        reach: Math.acos(Math.min(1, dot(c, furthest(c, shown)))) / RAD,
        seen: places.filter((_, i) => l[i]),
        behind: places.filter((_, i) => !l[i]),
      };
    },
    c = middleOf(all);
  if (all.every(v => dot(c, v) >= least)) return told(all.map(() => true));
  // they do not fit together: the side with most of them, and of several the one where they stand closest to the middle
  let best = { n: 0, far: -1, c };
  for (let lat = -85; lat <= 85; lat += 5)
    for (let lon = -180; lon < 180; lon += 5) {
      const c = vec({ lat, lon });
      let n = 0,
        far = 1;
      for (const v of all) {
        const d = dot(c, v);
        if (d < least) continue;
        n++;
        if (d < far) far = d;
      }
      if (n > best.n || (n === best.n && far > best.far)) best = { n, far, c };
    }
  return told(all.map(v => dot(best.c, v) >= least));
}
/* Where the map draws these places with `at` in the middle: gives a function of the zoom that tells for each one how many pixels it is to
   the right of the middle and above it, or null when it is behind the globe or pressed flat at its edge. */
function drawn(places, { lat, lon }, eye) {
  // nearer to a pole the middle of the map never is
  const at = { lat: Math.max(-85.05, Math.min(85.05, lat)), lon },
    c = vec(at),
    east = [-Math.sin(at.lon * RAD), Math.cos(at.lon * RAD), 0],
    north = [c[1] * east[2] - c[2] * east[1], c[2] * east[0] - c[0] * east[2], c[0] * east[1] - c[1] * east[0]],
    l = places.map(p => {
      const v = vec(p);
      return [dot(v, east), dot(v, north), dot(v, c)];
    });
  return zoom => {
    // the map draws the Earth so large that lengths in the middle are those of a flat map of this zoom
    const R = (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos(at.lat * RAD),
      edge = Math.cos(Math.acos(R / (R + eye)) - 4 * RAD);
    return l.map(([x, y, z]) => {
      const k = (eye * R) / (eye + R * (1 - z));
      return z > edge ? [x * k, y * k] : null;
    });
  };
}
/**
 * The zoom that shows these places as large as they fit, with `at` in the middle. room: { left, top, right, bottom }, the pixels that are
 * free on each side of the middle. eye: how many pixels the eye is away from the ground.
 */
export function zoomOn(places, at, room, eye) {
  const spots = drawn(places, at, eye),
    fits = zoom => spots(zoom).every(p => p && p[0] > -room.left && p[0] < room.right && p[1] < room.top && p[1] > -room.bottom);
  let [low, high] = [-5, 16]; // over a pole the globe of zoom -1 is larger than a phone
  for (let i = 0; i < 30; i++) {
    const z = (low + high) / 2;
    fits(z) ? (low = z) : (high = z);
  }
  return low;
}
/* Places along the edge of a box. On the globe its sides are curved, and reach further than straight lines between its corners. */
function edgeOf([w, s, e, n]) {
  const at = (i, j) => ({ lat: s + ((n - s) * j) / 8, lon: w + ((e < w ? e + 360 - w : e - w) * i) / 8 }),
    l = [];
  for (let i = 0; i <= 8; i++) l.push(at(i, 0), at(i, 8), at(0, i), at(8, i));
  return l;
}
/** Whether a box is so large that it looks quite different on the globe than on a flat map. */
export const isWide = b => bestSide(edgeOf(b)).reach > 12;
/** How the globe shows a box as large as it fits, in the middle of the room: { at, zoom }. room, eye: as in zoomOn(). */
export function boxOn(b, room, eye) {
  const edge = edgeOf(b),
    lon = edge[16].lon, // half way from west to east
    { at, seen } = bestSide(edge);
  let best = { at, zoom: zoomOn(seen, at, room, eye), off: Infinity }; // when no side shows all of it
  // the middle is looked for along that line, until there is as much room above the box as below it
  for (let lat = Math.max(-84, b[1]); lat <= Math.min(84, b[3]); lat++) {
    const at = { lat, lon },
      zoom = zoomOn(edge, at, room, eye),
      y = drawn(edge, at, eye)(zoom).map(p => (p ? p[1] : NaN)),
      off = Math.abs(room.top - Math.max(...y) - (room.bottom + Math.min(...y)));
    if (off < best.off) best = { at, zoom, off };
  }
  return best;
}
