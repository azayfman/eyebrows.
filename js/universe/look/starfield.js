// Draws sets of stars and knows which are close to the camera. The stars layer and the star clusters put their sets in here.
//   const field = starfield(U); field.add(set)
// set: { id, n, at: [x, y, z], size, item(i), … }: n stars, sorted by absolute brightness (brightest first) when they are packed.
//   packed:  a = Uint16Array(4 n): x, y, z as shares of a cube with the corner `at` and the side `size` (parsecs from the Sun),
//            and absolute brightness and temperature in one byte each (codes below)
//   exact:   p = Float32Array(3 n) in parsecs from `at`, k = Float32Array(2 n): absolute brightness, code of the temperature
//   place(i): only for a few stars that stand close together: the exact place
//   dim: 0 to 1, how strongly the set shines; cut: stars that are fainter than this absolute brightness are left out
//   shift: magnitudes by which its stars look fainter than they are, so that a crowd of them does not burn out
//   dense: most of them stand in the middle
// Far stars are drawn by the graphics chip from the packed numbers. The few hundred around the camera are drawn from exact numbers,
// and the closest of them get a body (star.js). All three have the same brightness, so nobody sees the change.
import { COMMON, LAMP, SPOT, heat } from '../glsl.js';
import { PC, length } from '../space.js';
import { VEIL, veilOf } from './cloud.js';
import { RSUN, power } from './starkind.js';
import { starBody } from './star.js';

/** Codes of absolute brightness and temperature in a byte, see scripts/universe/stars.mjs. */
export const absOf = c => c / 8 - 11,
  kelvinOf = c => 1000 * 2 ** (c / 43),
  codeOfKelvin = t => Math.max(0, Math.min(255, Math.round(Math.log2(t / 1000) * 43)));

const MOST = 1500, // stars near the camera that are looked at
  BODIES = 5,
  LIT = 0.16, // parsecs (half a light year): how far a star's surroundings reach
  fields = new WeakMap();
export const starfield = U => {
  if (!fields.has(U)) fields.set(U, make(U));
  return fields.get(U);
};
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function make(U) {
  const { THREE } = U,
    group = new THREE.Group(),
    near = new THREE.Group(),
    sets = new Set(),
    uNear = { value: 0 },
    uHeat = { value: palette(THREE) };

  /* ---- drawing ---- */
  const shader = exact => ({
      vertexShader: `${COMMON}${LAMP}${VEIL}
        ${exact ? 'attribute vec3 k;' : 'attribute vec4 a;'}
        uniform vec3 uAt; uniform float uSize, uNear, uDim, uCut, uShift; uniform sampler2D uHeat; varying vec3 vC;
        void main(){
          ${
            exact
              ? 'vec3 p = uAt + position; float m = k.x, t = k.y, w = k.z;'
              : 'vec3 p = uAt + a.xyz * uSize; float c = floor(a.w * 65535. + .5), t = floor(c / 256.), m = (c - t * 256.) / 8. - 11., w = 1. - smoothstep(uCut - .4, uCut + .6, m);'
          }
          gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec3(0.);
          float d2 = dot(p, p); if (d2 < uNear * uNear) return;
          vec2 l = lamp(m + 1.0857362 * log(d2) - 5. + uShift); l.y *= steady(sqrt(d2)) * uDim * w; if (l.y <= 0.) return;
          vec4 at = projectionMatrix * viewMatrix * vec4(p, 1.); l.y *= veil(at, sqrt(d2)); // clouds of dust in front of it
          vC = texelFetch(uHeat, ivec2(int(t + .5), 0), 0).rgb * l.y; gl_PointSize = l.x; gl_Position = at; }`,
      fragmentShader: `${SPOT} varying vec3 vC; void main(){ gl_FragColor = vec4(vC * spot(gl_PointCoord), 1.); }`,
    }),
    packed = shader(false),
    exact = shader(true);
  function points(geometry, code, own) {
    const o = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        ...code,
        uniforms: {
          ...U.u,
          ...veilOf(U),
          uNear,
          uHeat,
          uAt: { value: new THREE.Vector3() },
          uSize: { value: 1 },
          uDim: { value: 1 },
          uCut: { value: 99 },
          uShift: { value: 0 },
          ...own,
        },
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
    o.frustumCulled = false;
    o.matrixAutoUpdate = false;
    group.add(o);
    return o;
  }
  // the stars around the camera, from exact numbers
  const nearAt = new Float32Array(MOST * 3),
    nearK = new Float32Array(MOST * 3),
    nearG = new THREE.BufferGeometry();
  nearG.setAttribute('position', new THREE.BufferAttribute(nearAt, 3).setUsage(THREE.DynamicDrawUsage));
  nearG.setAttribute('k', new THREE.BufferAttribute(nearK, 3).setUsage(THREE.DynamicDrawUsage));
  points(nearG, exact, { uNear: { value: 0 } });

  /* ---- sets ---- */
  let changed = true;
  function add(s) {
    s.dim ??= 1;
    s.cut ??= 99;
    s.shift ??= 0;
    const g = new THREE.BufferGeometry();
    if (s.a) g.setAttribute('a', new THREE.BufferAttribute(s.a, 4, true));
    else {
      const k = new Float32Array(s.n * 3);
      for (let i = 0; i < s.n; i++) {
        k[i * 3] = s.k[i * 2];
        k[i * 3 + 1] = s.k[i * 2 + 1];
        k[i * 3 + 2] = 1;
      }
      g.setAttribute('position', new THREE.BufferAttribute(s.p, 3));
      g.setAttribute('k', new THREE.BufferAttribute(k, 3));
      s.size = 0;
      for (let i = 0; i < s.n * 3; i++) s.size = Math.max(s.size, Math.abs(s.p[i]) * 2);
    }
    s.mid = s.a ? s.at.map(v => v + s.size / 2) : s.at;
    s.first = s.a ? absOf(s.a[3] & 255) : -10;
    s.o = points(g, s.a ? packed : exact);
    s.o.material.uniforms.uSize.value = s.size;
    sets.add(s);
    changed = true;
    U.wake();
    return s;
  }
  function remove(s) {
    if (!sets.delete(s)) return;
    group.remove(s.o);
    s.o.geometry.dispose();
    s.o.material.dispose();
    changed = true;
  }
  /** How many stars of a packed set are brighter than this. */
  function upTo(s, abs) {
    if (!s.a) return s.n;
    const code = (abs + 11) * 8;
    let a = 0,
      b = s.n;
    while (a < b) {
      const m = (a + b) >> 1;
      if ((s.a[m * 4 + 3] & 255) <= code) a = m + 1;
      else b = m;
    }
    return a;
  }

  /* ---- which stars are close: every set gets a grid the first time the camera comes near ---- */
  const X = [0, 0, 0, 0, 0]; // the star that was read last: place, absolute brightness, code of the temperature
  function read(s, i) {
    if (s.a) {
      const j = i * 4,
        k = s.size / 65535;
      X[0] = s.at[0] + s.a[j] * k;
      X[1] = s.at[1] + s.a[j + 1] * k;
      X[2] = s.at[2] + s.a[j + 2] * k;
      X[3] = absOf(s.a[j + 3] & 255);
      X[4] = s.a[j + 3] >> 8;
    } else {
      const j = i * 3;
      X[0] = s.at[0] + s.p[j];
      X[1] = s.at[1] + s.p[j + 1];
      X[2] = s.at[2] + s.p[j + 2];
      X[3] = s.k[i * 2];
      X[4] = s.k[i * 2 + 1];
    }
    return X;
  }
  function gridOf(s) {
    const res = Math.max(2, Math.min(48, Math.round(Math.cbrt(s.n / (s.a && !s.dense ? 12 : 1.2))))),
      h = s.size / 2,
      // exact sets are dense in the middle: narrow cells there, wide ones outside
      much = s.dense ? 40 : 200,
      bend = s.a && !s.dense ? v => v / h : v => Math.asinh((v / h) * much) / Math.asinh(much),
      cell = v => Math.max(0, Math.min(res - 1, Math.floor((bend(v) * 0.5 + 0.5) * res))),
      start = new Int32Array(res ** 3 + 1),
      of = new Int32Array(s.n),
      list = new Int32Array(s.n);
    for (let i = 0; i < s.n; i++) {
      read(s, i);
      of[i] = cell(X[0] - s.mid[0]) + res * (cell(X[1] - s.mid[1]) + res * cell(X[2] - s.mid[2]));
      start[of[i] + 1]++;
    }
    for (let i = 0; i < res ** 3; i++) start[i + 1] += start[i];
    const at = start.slice();
    for (let i = 0; i < s.n; i++) list[at[of[i]]++] = i;
    return { res, cell, start, list };
  }
  const C = {
    at: [0, 0, 0],
    r: 4,
    n: 0,
    set: [],
    i: new Int32Array(MOST),
    x: new Float64Array(MOST * 3),
    m: new Float32Array(MOST),
    t: new Uint8Array(MOST),
  };
  /** Collects the stars within r of c. Gives false when there are too many. */
  function collect(c, r) {
    C.n = 0;
    for (const s of sets) {
      if (!s.dim) continue;
      const h = s.size / 2 + r;
      if (Math.abs(c[0] - s.mid[0]) > h || Math.abs(c[1] - s.mid[1]) > h || Math.abs(c[2] - s.mid[2]) > h) continue;
      const g = (s.grid ??= gridOf(s)),
        lo = c.map((v, k) => g.cell(v - s.mid[k] - r)),
        hi = c.map((v, k) => g.cell(v - s.mid[k] + r));
      for (let z = lo[2]; z <= hi[2]; z++)
        for (let y = lo[1]; y <= hi[1]; y++) {
          const row = g.res * (y + g.res * z);
          for (let j = g.start[row + lo[0]], e = g.start[row + hi[0] + 1]; j < e; j++) {
            const i = g.list[j];
            read(s, i);
            if ((X[0] - c[0]) ** 2 + (X[1] - c[1]) ** 2 + (X[2] - c[2]) ** 2 > r * r) continue;
            if (C.n === MOST) return false;
            C.set[C.n] = s;
            C.i[C.n] = i;
            C.x[C.n * 3] = X[0];
            C.x[C.n * 3 + 1] = X[1];
            C.x[C.n * 3 + 2] = X[2];
            C.m[C.n] = X[3];
            C.t[C.n++] = X[4];
          }
        }
    }
    return true;
  }
  function gather(c) {
    let r = Math.max(1e-3, Math.min(600, C.r));
    while (!collect(c, r)) r *= 0.6;
    while (C.n < 24 && r < 600) {
      if (!collect(c, r * 1.8)) {
        collect(c, r);
        break;
      }
      r *= 1.8;
    }
    C.r = r;
    C.at = c;
    changed = false;
  }

  /* ---- every picture ---- */
  const bodies = new Map(), // id -> { body, used }
    guests = [], // functions that give generated stars around the camera, see milkyway.js
    eye = new THREE.Vector3(),
    rel = [0, 0, 0],
    field = { group, near, sets, add, remove, best: null, nearest: null, close: [] };
  field.guest = f => guests.push(f);

  function update(f) {
    const at = U.cam.at,
      c = [0, 1, 2].map(k => at.a.at[k] + at.p[k] / PC),
      gone = Math.hypot(c[0] - C.at[0], c[1] - C.at[1], c[2] - C.at[2]);
    if (changed || gone > C.r * 0.3) gather(c);
    const safe = Math.max(0, C.r - Math.hypot(c[0] - C.at[0], c[1] - C.at[1], c[2] - C.at[2]));
    uNear.value = U.nearStars = safe;
    eye.set(0, 0, -1).applyQuaternion(U.cam.q);
    const half = Math.atan(Math.hypot(f.w, f.h) / 2 / f.px),
      faint = U.u.uFaint.value + 4.2;
    // far stars: only the sets in view, and of each only the stars that can be seen from here
    for (const s of sets) {
      const u = s.o.material.uniforms,
        x = s.mid[0] - c[0],
        y = s.mid[1] - c[1],
        z = s.mid[2] - c[2],
        d = Math.hypot(x, y, z),
        r = s.size * 0.8661,
        inside = d < r,
        close = Math.max(safe, d - r, 1e-6);
      let on = s.dim > 0 && s.first + 5 * Math.log10(close) - 5 < faint;
      if (on && !inside) {
        const angle = Math.acos(Math.max(-1, Math.min(1, (x * eye.x + y * eye.y + z * eye.z) / d)));
        on = angle - Math.asin(Math.min(1, r / d)) < half + 0.03;
      }
      const n = on ? upTo(s, Math.min(s.cut + 0.6, faint - s.shift + 5 - 5 * Math.log10(close))) : 0;
      s.o.visible = n > 0;
      if (!n) continue;
      s.o.geometry.setDrawRange(0, n);
      u.uAt.value.set(s.at[0] - c[0], s.at[1] - c[1], s.at[2] - c[2]);
      u.uDim.value = s.dim;
      u.uCut.value = s.cut;
      u.uShift.value = s.shift;
    }
    // the stars around us
    const close = field.close;
    close.length = 0;
    let n = 0,
      best = Infinity,
      which = -1;
    const put = (x, y, z, m, t, w) => {
      nearAt[n * 3] = x;
      nearAt[n * 3 + 1] = y;
      nearAt[n * 3 + 2] = z;
      nearK[n * 3] = m;
      nearK[n * 3 + 1] = t;
      nearK[n * 3 + 2] = w;
      n++;
    };
    for (let i = 0; i < C.n; i++) {
      const s = C.set[i];
      let x = C.x[i * 3] - c[0],
        y = C.x[i * 3 + 1] - c[1],
        z = C.x[i * 3 + 2] - c[2];
      if (s.place) {
        U.rel(s.place(C.i[i]), rel);
        x = rel[0] / PC;
        y = rel[1] / PC;
        z = rel[2] / PC;
      }
      const d = Math.hypot(x, y, z);
      if (d > safe) continue;
      const m = C.m[i] + 5 * Math.log10(Math.max(d, 1e-9)) - 5,
        body = smooth(-4, -8, m); // how much of it is a body, which has its own glare
      put(x, y, z, C.m[i] + s.shift, C.t[i], s.dim * (1 - body) * (1 - smooth(s.cut - 0.4, s.cut + 0.6, C.m[i])));
      if (d < best) {
        best = d;
        which = i;
      }
      if (body > 0) close.push({ d, m, body, s, i: C.i[i], abs: C.m[i], teff: kelvinOf(C.t[i]) });
    }
    field.nearest = which < 0 ? null : { d: best, set: C.set[which], i: C.i[which] };
    for (const g of guests)
      for (const x of g() || []) {
        if (n >= MOST) break;
        U.rel(x.place, rel);
        const d = length(rel) / PC,
          m = x.m + 5 * Math.log10(Math.max(d, 1e-9)) - 5,
          body = smooth(-4, -8, m);
        if (d > safe) continue;
        put(rel[0] / PC, rel[1] / PC, rel[2] / PC, x.m, codeOfKelvin(x.teff), 1 - body);
        if (d < best) {
          best = d;
          field.nearest = { d, guest: x };
        }
        if (body > 0) close.push({ d, m, body, guest: x, abs: x.m, teff: x.teff });
      }
    nearG.setDrawRange(0, n);
    nearG.attributes.position.needsUpdate = nearG.attributes.k.needsUpdate = true;
    lit(f);
  }
  const itemOf = x => (x.guest ? U.items.find(x.guest.id) : x.s ? x.s.item(x.i) : x.set.item(x.i));
  /** Gives the brightest of the close stars a body, and says which one lights the surroundings. */
  function lit(f) {
    const { close } = field;
    close.sort((a, b) => a.m - b.m);
    let made = 0,
      sun = null;
    for (let j = 0; j < close.length && j < BODIES; j++) {
      const x = close[j],
        item = itemOf(x);
      if (!item) continue;
      const pl = item.at(f.d);
      let b = bodies.get(item.id);
      if (!b) {
        if (made++) continue; // one new body in a picture is enough
        const teff = item.teff || x.teff;
        b = {
          body: starBody(U, {
            id: item.id,
            r: item.r,
            teff,
            seed: item.id,
            kind: item.look,
            abs: x.abs,
            spin: item.spin,
            flat: item.flat,
          }),
          item,
          teff,
        };
        near.add(b.body.group);
        bodies.set(item.id, b);
      }
      b.used = f.now;
      b.body.group.visible = true;
      b.body.update(f, pl, x.body);
      if (!sun && x.d < LIT)
        sun = { id: item.id, place: pl, colour: heat(b.teff), lum: item.lum || power(x.abs, b.teff), r: item.r, item };
    }
    for (const [id, b] of bodies)
      if (b.used !== f.now) {
        b.body.group.visible = false;
        if (f.now - b.used > 4000) {
          near.remove(b.body.group);
          b.body.dispose?.();
          bodies.delete(id);
        }
      }
    U.sun = sun || field.home || U.sun;
  }
  field.update = update;
  /** The nearest star and the free space to its surface. */
  field.room = () => {
    const x = field.nearest,
      item = x && itemOf(x);
    if (!item) return null;
    return { km: Math.max(1, x.d * PC - item.r), item };
  };
  /** The star under a direction. */
  field.pick = (dir, angle) => {
    const at = U.cam.at,
      c = [0, 1, 2].map(k => at.a.at[k] + at.p[k] / PC),
      faint = U.u.uFaint.value + 1.5,
      cos = Math.cos(angle);
    let best = null;
    const test = (x, y, z, m, make) => {
      const d = Math.hypot(x, y, z),
        k = (x * dir[0] + y * dir[1] + z * dir[2]) / d;
      if (k < cos) return;
      const mag = m + 5 * Math.log10(d) - 5;
      if (mag > faint) return;
      const off = Math.acos(Math.min(1, k)),
        score = off / angle + mag * 0.12; // of two that are close together one means the brighter one
      if (!best || score < best.score) best = { score, off, km: d * PC, make };
    };
    for (const s of sets) {
      if (!s.o.visible) continue;
      const x = s.mid[0] - c[0],
        y = s.mid[1] - c[1],
        z = s.mid[2] - c[2],
        d = Math.hypot(x, y, z),
        r = s.size * 0.8661;
      if (d > r && Math.acos(Math.max(-1, Math.min(1, (x * dir[0] + y * dir[1] + z * dir[2]) / d))) - Math.asin(r / d) > angle)
        continue;
      const n = upTo(s, faint + 5 - 5 * Math.log10(Math.max(uNear.value, d - r, 1e-6)));
      for (let i = 0; i < n; i++) {
        read(s, i);
        const px = X[0] - c[0],
          py = X[1] - c[1],
          pz = X[2] - c[2],
          along = px * dir[0] + py * dir[1] + pz * dir[2];
        if (along <= 0 || along * along < cos * cos * (px * px + py * py + pz * pz)) continue;
        test(px, py, pz, X[3], () => s.item(i));
      }
    }
    for (const b of bodies.values())
      if (b.body.group.visible) {
        U.rel(b.item.at(U.days()), rel);
        const d = length(rel),
          k = (rel[0] * dir[0] + rel[1] * dir[1] + rel[2] * dir[2]) / d,
          off = Math.max(0, Math.acos(Math.max(-1, Math.min(1, k))) - Math.asin(Math.min(1, b.item.r / d)));
        if (off < angle) best = { score: -9, off, km: d, make: () => b.item };
      }
    return best && { item: best.make(), off: best.off, km: best.km };
  };
  /** The n brightest stars as they stand in the sky here: { dir, mag, teff, n }, for the streaks of light. */
  field.lights = n => {
    const at = U.cam.at,
      c = [0, 1, 2].map(k => at.a.at[k] + at.p[k] / PC),
      got = [];
    for (let limit = 6.5; limit < 12 && got.length < n; limit += 1.5) {
      got.length = 0;
      for (const s of sets) {
        const d = Math.hypot(s.mid[0] - c[0], s.mid[1] - c[1], s.mid[2] - c[2]),
          many = s.dim ? upTo(s, limit + 5 - 5 * Math.log10(Math.max(uNear.value, d - s.size * 0.8661, 1e-6))) : 0;
        for (let i = 0; i < many; i++) {
          read(s, i);
          const x = X[0] - c[0],
            y = X[1] - c[1],
            z = X[2] - c[2],
            r = Math.hypot(x, y, z),
            m = X[3] + 5 * Math.log10(r) - 5;
          if (m < limit && r > 1e-4) got.push([m, x / r, y / r, z / r, X[4]]);
        }
      }
    }
    got.sort((a, b) => a[0] - b[0]).splice(n);
    const out = {
      dir: new Float32Array(got.length * 3),
      mag: new Float32Array(got.length),
      teff: new Float32Array(got.length),
      n: got.length,
    };
    got.forEach((g, i) => {
      out.dir.set([g[1], g[2], g[3]], i * 3);
      out.mag[i] = g[0];
      out.teff[i] = kelvinOf(g[4]);
    });
    return out;
  };
  /** The place, absolute brightness and temperature of one star of a set. */
  field.read = (s, i) => {
    read(s, i);
    return { at: [X[0], X[1], X[2]], abs: X[3], teff: kelvinOf(X[4]) };
  };
  field.RSUN = RSUN;
  return field;
}

/** The colours of all the temperatures that a byte can say. */
function palette(THREE) {
  const d = new Float32Array(256 * 4);
  for (let i = 0; i < 256; i++) d.set([...tint(kelvinOf(i)), 1], i * 4);
  const t = new THREE.DataTexture(d, 256, 1, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}
/** A star's colour as a camera with patience shows it: a little stronger than the eye does. */
export const tint = k => {
  const c = heat(k),
    top = Math.max(...c);
  return c.map(v => (v / top) ** 1.25);
};
