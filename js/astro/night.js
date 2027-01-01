// What makes the night sky look like one: the band of the Milky Way, and the Moon with its face. Both are painted from NASA's maps, which
// the universe brings along. Without them (they have not arrived, or there is no network) the sky stays as it is and the Moon is a plain disc.
import { address } from '../universe/files.js';
import { axesOf } from '../universe/look/bodies.js';
import * as E from './ephem.js';

const TAU = 2 * Math.PI,
  clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = v => {
    const n = Math.hypot(...v) || 1;
    return v.map(x => x / n);
  },
  MAPS = { band: ['core/milkyway-band.webp', 1024], moon: ['core/planets-moon-1.webp', 1024] },
  have = {}, // name -> { w, h, px } once the map is there
  asked = {};
/** A map as numbers, or null while it is not there. then: called when it has come. */
function map(name, then) {
  if (have[name] || asked[name] > performance.now()) return have[name] || null;
  asked[name] = performance.now() + 20000; // another try, if it does not come
  const img = new Image(),
    [path, w] = MAPS[name];
  img.onload = () => {
    const cv = new OffscreenCanvas(w, w / 2),
      g = cv.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, w / 2);
    have[name] = { w, h: w / 2, px: g.getImageData(0, 0, w, w / 2).data };
    then();
  };
  img.src = address(path);
  return null;
}
/** Mean of the four texels around a place of a map that goes once around: u and v from 0 to 1. */
function texel({ w, h, px }, u, v, out) {
  const x = u * w - 0.5,
    y = clamp(v * h - 0.5, 0, h - 1.001),
    x0 = Math.floor(x),
    y0 = Math.floor(y),
    fx = x - x0,
    fy = y - y0,
    a = (y0 * w + ((x0 + w) % w)) * 4,
    b = (y0 * w + ((x0 + 1 + w) % w)) * 4,
    down = w * 4;
  for (let i = 0; i < 3; i++)
    out[i] = (px[a + i] * (1 - fx) + px[b + i] * fx) * (1 - fy) + (px[a + down + i] * (1 - fx) + px[b + down + i] * fx) * fy;
  return out;
}

/* ---- the Milky Way ---- */
// its plane: the way to its middle and its north pole, on the equator of 2000
const MIDDLE = E.dir(266.40499, -28.93617),
  POLE = E.dir(192.85948, 27.12825),
  PLANE = [MIDDLE, cross(POLE, MIDDLE), POLE],
  CELL = 4; // pixels of the picture for one of the band, which is soft anyway
let band = null, // { cv, key }
  rgb = [0, 0, 0];
/**
 * Adds the band to a picture W x H. eye: where one looks (see view.js), turn: from the equator of 2000 to [east, north, up].
 * light: 0 to 1, how much of it is to be seen. then: called when there is more to draw.
 */
export function milkyWay(g, W, H, eye, turn, light, then) {
  const pic = light > 0.01 && map('band', then);
  if (!pic) return false;
  const G = PLANE.map(turn),
    w = Math.ceil(W / CELL),
    h = Math.ceil(H / CELL),
    // what each pixel needs: the axes of the picture, seen on those of the Milky Way
    M = [eye.f, eye.r, eye.u].map(a => G.map(b => dot(a, b))),
    key = [w, h, eye.s, ...M.flat()];
  band ||= { cv: new OffscreenCanvas(w, h), key: [] };
  // the sky turns by less than a tenth of such a pixel: the last one is still right
  if (key.some((x, i) => !(Math.abs(x - band.key[i]) < (i < 3 ? 0.01 : 0.3 / eye.s)))) {
    if (band.cv.width !== w || band.cv.height !== h) Object.assign(band.cv, { width: w, height: h });
    const c = band.cv.getContext('2d'),
      out = c.createImageData(w, h),
      o = out.data,
      [F, X, Y] = M,
      k = 1 / (2 * eye.s);
    for (let j = 0, n = 0; j < h; j++) {
      const b = (H / 2 - (j + 0.5) * CELL) * k;
      for (let i = 0; i < w; i++, n += 4) {
        const a = ((i + 0.5) * CELL - W / 2) * k,
          m = a * a + b * b,
          p = (1 - m) / (1 + m),
          q = (2 * a) / (1 + m),
          s = (2 * b) / (1 + m),
          up = p * eye.f[2] + q * eye.r[2] + s * eye.u[2];
        o[n + 3] = 255;
        if (up < -0.05) continue; // below the ground
        const x = p * F[0] + q * X[0] + s * Y[0],
          y = p * F[1] + q * X[1] + s * Y[1],
          z = p * F[2] + q * X[2] + s * Y[2];
        // longitude 0 is in the middle of the map and grows to the left
        texel(pic, (1.5 - Math.atan2(y, x) / TAU) % 1, 0.5 - Math.asin(clamp(z, -1, 1)) / Math.PI, rgb);
        // close to the horizon the air takes most of it
        const thin = clamp(0.2 + 2.4 * up, 0, 1);
        for (let t = 0; t < 3; t++) o[n + t] = 185 * thin * Math.pow(rgb[t] / 255, 1.35);
      }
    }
    c.putImageData(out, 0, 0);
    band.key = key;
  }
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = light;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(band.cv, 0, 0, w * CELL, h * CELL);
  g.restore();
  return true;
}

/* ---- the Moon ---- */
/**
 * How the Moon stands over a place, on [east, north, up]: geo: from the middle of the Earth, in km; far: the way to the Sun;
 * Z: from the Moon to the eye; S: from the Moon to the Sun; axes: of its map, see axesOf.
 */
export function moonAt(d, K) {
  const geo = K.turn(E.toEq(E.moonVec(d))).map(v => v * E.AU),
    here = K.turn(K.here).map(v => v * E.AU),
    sun = K.turn(E.toEq(E.fromEarth('sun', d))).map(v => v * E.AU);
  return {
    geo,
    far: unit(sun),
    Z: unit(geo.map((v, i) => here[i] - v)),
    S: unit(sun.map((v, i) => v - geo[i])),
    axes: axesOf('moon', d).map(v => K.turn(E.toEq(v))),
  };
}
let face = null; // { cv, key }
/**
 * The face of the Moon as one sees it at a place, as a canvas that is px wide, or null while its map is not there.
 * Around the disc is an edge of one pixel. K: the sky over the place (see ephem.js). X and Y: the directions in the sky that are right and up in the picture.
 * day: 0 to 1, how bright the sky is; its dark side is not darker than the sky around it.
 */
export function moonPicture(d, px, K, X, Y, day, then) {
  const pic = map('moon', then);
  if (!pic) return null;
  const { geo, far, Z, S, axes } = moonAt(d, K),
    [ax, ay, az] = axes,
    x = unit(X.map((v, i) => v - Z[i] * dot(X, Z))),
    y = cross(Z, x).map(v => v * (dot(cross(Z, x), Y) < 0 ? -1 : 1)),
    // in front of the Sun it is black, by day one sees the sky through its dark side
    clear = day * (dot(Z, far) < -Math.cos(1.5 * E.RAD) ? 0 : 1),
    along = -dot(geo, far),
    off = Math.hypot(...geo.map((v, i) => v + along * far[i])),
    shadow = along > 0 && off < 10200, // it is in the shadow of the Earth, or close to it
    key = [
      px,
      clear,
      ...x,
      ...y,
      ...Z,
      ...S,
      ...ax,
      ...az,
      shadow ? off : 0,
      shadow ? dot(geo, x) + 1e6 : 0,
      shadow ? dot(geo, y) : 0,
    ];
  face ||= { cv: new OffscreenCanvas(px, px), key: [] };
  if (!key.some((v, i) => !(Math.abs(v - face.key[i]) < (i > key.length - 4 ? 15 : 0.004)))) return face.cv;
  if (face.cv.width !== px) Object.assign(face.cv, { width: px, height: px });
  const c = face.cv.getContext('2d'),
    out = c.createImageData(px, px),
    o = out.data,
    n = [0, 0, 0],
    dark = 6505 - along * 0.004608, // half width of the full shadow and of the half shadow where the Moon is
    half = 6505 + along * 0.004693;
  for (let j = 0, at = 0; j < px; j++)
    for (let i = 0; i < px; i++, at += 4) {
      const a = (i + 0.5 - px / 2) / (px / 2 - 1),
        b = (px / 2 - j - 0.5) / (px / 2 - 1),
        rr = Math.hypot(a, b),
        edge = clamp(((1 - rr) * px) / 2 + 0.5, 0, 1);
      if (!edge) continue;
      const r = rr > 0.999 ? 0.999 / rr : 1,
        z = Math.sqrt(1 - Math.min(0.998, (rr * r) ** 2));
      for (let k = 0; k < 3; k++) n[k] = a * r * x[k] + b * r * y[k] + z * Z[k];
      texel(pic, 0.5 + Math.atan2(dot(n, ay), dot(n, ax)) / TAU, 0.5 - Math.asin(clamp(dot(n, az), -1, 1)) / Math.PI, rgb);
      // the full Moon is as bright at its edge as in the middle: dust throws light back to where it came from
      const mu = dot(n, S),
        lit = mu > 0 ? Math.min(1.15, (2 * mu) / (mu + z)) : 0;
      let sunny = 1;
      if (shadow) {
        const P = geo.map((v, k) => v + 1737.4 * n[k]),
          l = -dot(P, far),
          e = Math.hypot(P[0] + l * far[0], P[1] + l * far[1], P[2] + l * far[2]);
        sunny = clamp((e - dark) / (half - dark), 0, 1) ** 0.35;
      }
      for (let k = 0; k < 3; k++) {
        const t = Math.max(0, rgb[k] / 255 - 0.27) * 1.85;
        o[at + k] =
          255 * (t * lit * (sunny + (1 - sunny) * [0.44, 0.15, 0.08][k]) + (1 - lit / 1.15) * t * [0.07, 0.08, 0.1][k] + 0.012);
      }
      o[at + 3] = 255 * edge * (1 - clear * (1 - Math.min(1, lit * 1.3)));
    }
  c.putImageData(out, 0, 0);
  face.key = key;
  return face.cv;
}
/** What is there, for tests. */
export const painted = () => ({ band: !!band?.key.length, moon: !!face?.key.length });
