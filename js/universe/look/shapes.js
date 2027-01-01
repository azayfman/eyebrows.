// Measured shapes: meshes from spacecraft and radar (data/universe/small/shapes/), and the outlines that astronomers worked out
// from how the light of thousands of asteroids goes up and down while they turn (the DAMIT collection).
import * as THREE from '../../../vendor/three.mjs';
import { kept } from '../kept.js';

const TILT = (23.4392911 * Math.PI) / 180;
/** The end of an axis given by right ascension and declination in degrees, on the ecliptic axes used here. */
const sky = (ra, dec) => {
  const [a, d] = [(ra * Math.PI) / 180, (dec * Math.PI) / 180],
    [x, y, z] = [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
  return [x, y * Math.cos(TILT) + z * Math.sin(TILT), z * Math.cos(TILT) - y * Math.sin(TILT)];
};
const ecl = (lon, lat) => {
  const [a, d] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
};
// The pole and the hours for a turn
const TURNS = {
  bennu: [sky(85.46, -60.36), 4.296],
  ryugu: [sky(96.4, -66.4), 7.6326],
  eros: [sky(11.35, 17.22), 5.27],
  itokawa: [sky(90.53, -66.3), 12.132],
  '67p': [sky(69.4, 64), 12.4],
  didymos: [ecl(320.6, -78.6), 2.26],
  dimorphos: [ecl(320.6, -78.6), 11.37],
  donaldjohanson: [null, 252],
  steins: [sky(91, -62), 6.047],
  lutetia: [sky(52, 12), 8.168],
  tempel1: [sky(255, 64.5), 40.7],
  apophis: [ecl(247, -59), 30.6],
  psyche: [ecl(36, -8), 4.196],
};

/** A mesh from data/universe/small/shapes/ -> { g: geometry in radii of a ball of the same volume, km: that radius, pole, hours }. */
export async function measured(U, name) {
  const b = await U.load(`small/shapes/${name}.bin.gz`, 'buffer'),
    d = new DataView(b),
    nv = d.getUint32(4, true),
    nt = d.getUint32(8, true),
    step = d.getFloat32(12, true),
    raw = new Int16Array(b, 16, 3 * nv),
    pos = new Float32Array(3 * nv),
    index = new Uint32Array(3 * nt),
    bytes = new Uint8Array(b, 16 + 6 * nv);
  let was = 0;
  for (let i = 0, n = 3 * nt; i < n; i++) {
    const x = (bytes[i] | (bytes[n + i] << 8) | (bytes[2 * n + i] << 16) | (bytes[3 * n + i] << 24)) >>> 0;
    was += (x >>> 1) ^ -(x & 1);
    index[i] = was;
  }
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) pos[3 * i + k] = raw[k * nv + i] * step;
  let vol = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [p, q, r] = [3 * index[i], 3 * index[i + 1], 3 * index[i + 2]];
    vol +=
      (pos[p] * (pos[q + 1] * pos[r + 2] - pos[q + 2] * pos[r + 1]) -
        pos[p + 1] * (pos[q] * pos[r + 2] - pos[q + 2] * pos[r]) +
        pos[p + 2] * (pos[q] * pos[r + 1] - pos[q + 1] * pos[r])) /
      6;
  }
  const km = Math.cbrt((3 * vol) / 4 / Math.PI);
  for (let i = 0; i < pos.length; i++) pos[i] /= km;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData.shared = true; // stays for the next visit
  return { g, km, pole: TURNS[name]?.[0], hours: TURNS[name]?.[1] };
}

// Outlines: distances from the middle along fixed directions, on a grid over the six sides of a cube
/** The outline of the asteroid with this number, or null -> { at(direction) in radii, turn: quaternion, hours, phase, from (day) }. */
export async function outline(U, number) {
  const books = kept(U, 'outlines', () => new Map()), // which thousand of numbers -> what the file holds
    l = await kept(U, 'outline list', () => U.load('small/shapes/outlines.json', 'json').catch(() => null)),
    k = l?.files.findIndex(([from, to]) => number >= from && number <= to);
  if (!l || k < 0) return null;
  if (!books.has(k)) books.set(k, U.load(`small/shapes/outlines-${k + 1}.bin.gz`, 'buffer'));
  const b = await books.get(k).catch(() => (books.delete(k), null));
  if (!b) return null;
  // each: number (u32), pole's longitude and latitude, hours, day of the phase, phase (f32, the hours and the day f64), then the grid
  const d = new DataView(b),
    n = l.n,
    size = 32 + 6 * (n + 1) ** 2;
  let lo = 0,
    hi = b.byteLength / size - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (d.getUint32(m * size, true) < number) lo = m + 1;
    else hi = m;
  }
  const o = lo * size;
  if (d.getUint32(o, true) !== number) return null;
  const f = i => d.getFloat32(o + i, true),
    hours = d.getFloat64(o + 16, true),
    grid = new Uint8Array(b, o + 32, 6 * (n + 1) ** 2),
    [lon, lat] = [(f(4) * Math.PI) / 180, (f(8) * Math.PI) / 180],
    q = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(0, 0, 1), lon)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - lat));
  return {
    hours,
    phase: (f(12) * Math.PI) / 180,
    from: d.getFloat64(o + 24, true),
    turn: [q.x, q.y, q.z, q.w],
    at(x, y, z) {
      const v = [x, y, z],
        a = v.map(Math.abs),
        k = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2,
        side = 2 * k + (v[k] > 0 ? 1 : 0),
        s = [v[(k + 1) % 3], v[(k + 2) % 3]].map(t => ((Math.atan(t / a[k]) * 4) / Math.PI + 1) * 0.5 * n),
        i = Math.min(n - 1, Math.floor(s[0])),
        j = Math.min(n - 1, Math.floor(s[1])),
        [p, r] = [s[0] - i, s[1] - j],
        g = side * (n + 1) ** 2 + i * (n + 1) + j,
        c = m => l.low + (grid[m] / 255) * (l.high - l.low);
      return (c(g) * (1 - r) + c(g + 1) * r) * (1 - p) + (c(g + n + 1) * (1 - r) + c(g + n + 2) * r) * p;
    },
  };
}
