// Where the small moons are on their orbits. JPL's table of mean orbits gives the time of a lap with so few digits that after
// some years a moon stands anywhere on its path. So the numbers are fitted to places from JPL Horizons over forty years, with
// up to four slow swings: moons that share an orbit or keep step with another one run ahead and fall behind for years.
import fs from 'node:fs/promises';
import path from 'node:path';
import * as E from '../../js/astro/ephem.js';
import { MOON_YEARS, axesOf, frameOf } from '../../js/universe/look/bodies.js';

const RAD = Math.PI / 180,
  [FROM, TO] = MOON_YEARS,
  CENTRE = { mars: 499, jupiter: 599, saturn: 699, uranus: 799, neptune: 899, pluto: 999 };
/** The day that the numbers are given for: the middle of 2026. */
export const EPOCH = 9700;
const len = v => Math.hypot(v[0], v[1], v[2]),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The plane that a row of the table speaks of: 0 the plane of the Earth's orbit, 1 the equator of the planet, or a pole. */
export const plane = (up, f) => (f ? frameOf(f === 1 ? axesOf(up, 0)[2] : E.toEcl(E.dir(...f))) : null);

/**
 * Place t days after EPOCH in that plane. p: a, e, tilt, node, closest point, mean anomaly, degrees a day, degrees a day that the
 * closest point and the node turn, then for each swing sine and cosine part (degrees) and turns a day.
 */
export function model(p, t) {
  let m = p[5] + p[6] * t;
  for (let k = 9; k < p.length; k += 3) {
    const x = 2 * Math.PI * p[k + 2] * t;
    m += p[k] * Math.sin(x) + p[k + 1] * Math.cos(x);
  }
  return E.orbitAt(p[0], p[1], p[2], p[3] + p[8] * t, p[4] + p[7] * t, m);
}

/* ---- the sums ---- */
function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    [b[i], b[p]] = [b[p], b[i]];
    A[i][i] ||= 1e-30;
    for (let r = i + 1; r < n; r++) {
      const k = A[r][i] / A[i][i];
      if (!k) continue;
      for (let c = i; c < n; c++) A[r][c] -= k * A[i][c];
      b[r] -= k * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c];
    b[i] /= A[i][i];
  }
  return b;
}
/** Least squares: turns the numbers "free" of p until the model is as close to the places S as it gets (Levenberg-Marquardt). */
function closer(p, S, span, free, rounds = 30) {
  const step = k =>
      k === 0 ? p[0] * 1e-6 : k === 1 ? 1e-6 : k < 6 ? 1e-4 : k < 9 ? 1e-4 / span : (k - 9) % 3 === 2 ? 1e-7 / span : 1e-4,
    off = q => {
      const out = new Float64Array(S.length * 3);
      S.forEach((s, i) => model(q, s[0]).forEach((x, j) => (out[3 * i + j] = (x - s[j + 1]) / p[0])));
      return out;
    },
    sum = r => r.reduce((s, x) => s + x * x, 0),
    n = free.length;
  let r = off(p),
    c = sum(r),
    damp = 1e-3;
  for (let k = 0; k < rounds; k++) {
    const J = free.map(i => {
        const q = [...p],
          h = step(i);
        q[i] += h;
        return off(q).map((x, j) => (x - r[j]) / h);
      }),
      A = J.map(a => J.map(b => a.reduce((s, x, m) => s + x * b[m], 0))),
      b = J.map(a => -a.reduce((s, x, m) => s + x * r[m], 0));
    let better = false;
    for (let t = 0; t < 8 && !better; t++) {
      const d = solve(
          A.map((x, i) => x.map((v, j) => (i === j ? v * (1 + damp) + 1e-20 : v))),
          [...b],
        ),
        q = [...p];
      free.forEach((i, j) => (q[i] += d[j]));
      q[1] = Math.min(0.95, Math.abs(q[1]));
      if (q[0] > 0) {
        const x = off(q),
          y = sum(x);
        if (y < c) {
          better = (c - y) / c > 1e-6 ? true : null;
          [p, r, c, damp] = [q, x, y, Math.max(damp / 6, 1e-9)];
          break;
        }
      }
      damp *= 5;
      if (n > 40) break;
    }
    if (!better) break;
  }
  return [p, Math.sqrt(c / S.length)];
}
const apart = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / len(a) / len(b)))) / RAD,
  /** How far the true place is ahead of the model, in degrees along the orbit. */
  ahead = (p, s) => {
    const m = model(p, s[0]),
      q = model(p, s[0] + 0.02 / p[6]),
      n = cross(
        m,
        q.map((x, i) => x - m[i]),
      ),
      b = s.slice(1);
    return Math.atan2(dot(cross(m, b), n) / len(n), dot(m, b)) / RAD;
  };
/** The slow swing that explains most of [day, degrees]: turns a day, and constant, slope, sine and cosine. */
function swing(D, T, lap) {
  let best = [Infinity];
  for (let f = 1 / (6 * T); f < Math.min(1 / (1.5 * lap), 0.03); f += 1 / (5 * T)) {
    const A = Array.from({ length: 4 }, () => [0, 0, 0, 0]),
      b = [0, 0, 0, 0];
    for (const [t, y] of D) {
      const x = 2 * Math.PI * f * t,
        g = [1, t / T, Math.sin(x), Math.cos(x)];
      g.forEach((u, i) => ((b[i] += u * y), g.forEach((v, j) => (A[i][j] += u * v))));
    }
    const s = solve(A, [...b]),
      c = -s.reduce((x, v, i) => x + v * b[i], 0);
    if (c < best[0]) best = [c, f, s];
  }
  return best;
}
const errors = (p, S) => S.map(s => apart(model(p, s[0]), s.slice(1))).sort((a, b) => a - b);

/* ---- places from Horizons ---- */
async function ask(cache, name, body) {
  const f = path.join(cache, 'horizons', name + '.txt');
  try {
    return await fs.readFile(f, 'utf8');
  } catch {
    // not here yet
  }
  for (let k = 0; k < 4; k++) {
    const form = new FormData();
    form.append('format', 'text');
    form.append('input', new Blob([`!$$SOF\n${body}\n!$$EOF`], { type: 'text/plain' }), 'in.txt');
    const r = await fetch('https://ssd.jpl.nasa.gov/api/horizons_file.api', {
        method: 'POST',
        body: form,
        headers: { 'user-agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(120e3),
      }).catch(() => null),
      t = r?.ok ? await r.text() : '';
    await new Promise(ok => setTimeout(ok, 300 + 4000 * k));
    if (t.includes('$$SOE') || /No ephemeris/.test(t)) {
      await fs.mkdir(path.dirname(f), { recursive: true });
      await fs.writeFile(f, t);
      return t;
    }
  }
  throw new Error('Horizons does not answer');
}
/** Rows [day, x, y, z] in km from the middle of the planet, in the plane of the Earth's orbit. */
export async function places(cache, name, id, centre, days) {
  const t = await ask(
      cache,
      `${name}-${id}`,
      [
        `COMMAND='${id}'`,
        "OBJ_DATA='NO'\nMAKE_EPHEM='YES'\nEPHEM_TYPE='VECTORS'\nVEC_TABLE='1'\nCSV_FORMAT='YES'\nOUT_UNITS='KM-D'",
        `CENTER='500@${centre}'\nREF_PLANE='ECLIPTIC'\nTLIST_TYPE='JD'\nTIME_TYPE='TDB'\nTLIST=`,
        ...days.map(d => `'${(d + 2451545).toFixed(6)}'`),
      ].join('\n'),
    ),
    rows = (t.split('$$SOE')[1]?.split('$$EOE')[0] || '')
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(l => l.split(','))
      .map(c => [+c[0] - 2451545, +c[2], +c[3], +c[4]]);
  if (!rows.length) {
    const last = t.match(/after A\.D\. (\d{4}-\w{3}-\d\d)/)?.[1];
    if (last) return { end: Math.floor(E.days(Date.parse(last + ' UTC'))) - 1 };
    throw new Error(t.trim().slice(-200).replace(/\s+/g, ' '));
  }
  return rows;
}

/** The numbers of one moon. row: as in planets-moons.json, first guess from the table. Returns { p, err } with p for model(). */
export async function fit(cache, row, id, table) {
  const [name, up, , , , , , , per, , , fr] = row,
    f = plane(up, fr),
    centre = CENTRE[up];
  let k = 12345;
  const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  let to = TO,
    mid = EPOCH,
    S;
  for (let go = 0; go < 2; go++) {
    // close together around the middle, then farther and farther apart, and spread over all the years
    const ts = new Set(),
      put = t => t >= FROM && t <= to && ts.add(+t.toFixed(5));
    for (let i = 0; i < 24; i++) put(mid + (rnd() - 0.5) * 3 * per);
    for (let s = 3 * per; s < (to - FROM) / 2; s *= 1.6)
      for (let i = 0; i < 8; i++) put(mid + (rnd() < 0.5 ? -1 : 1) * s * (1 + rnd()));
    for (let i = 0; i < 220; i++) put(FROM + (to - FROM) * rnd());
    const raw = await places(
      cache,
      `moon${go}`,
      id,
      centre,
      [...ts].sort((a, b) => a - b),
    );
    if (raw.end) {
      // JPL knows this one only up to that day
      to = raw.end;
      mid = (FROM + to) / 2;
      continue;
    }
    S = raw.map(([d, ...v]) => [d - mid, ...(f ? f.map(x => dot(x, v)) : v)]);
    break;
  }
  const T = to - FROM,
    near = S.filter(s => Math.abs(s[0]) < 1.6 * per),
    starts = [];
  // the plane from the places themselves
  const N = [0, 0, 0];
  for (let i = 1; i < near.length; i++) {
    const h = near[i][0] - near[i - 1][0];
    if (h < 0.45 * per && h > 1e-4 * per) cross(near[i - 1].slice(1), near[i].slice(1)).forEach((x, j) => (N[j] += x));
  }
  const inc = Math.acos(N[2] / len(N)) / RAD,
    node = inc > 0.5 ? Math.atan2(N[0], -N[1]) / RAD : 0,
    // one way: from the table, with the longest axis and the start turned until the first places fit
    [, , a, e, , , , , , dw, dn] = row,
    first = [Infinity];
  for (let j = 0; j < 12; j++)
    for (let i = 0; i < 72; i++) {
      const q = [a, e, inc, node, j * 30, i * 5, 360 / per, dw, dn],
        c = near.reduce((x, s) => x + apart(model(q, s[0]), s.slice(1)) ** 2, 0);
      if (c < first[0]) first.splice(0, 2, c, q);
    }
  starts.push([first[1], true]);
  // another: a circle that keeps the pace of all the years, for moons that swing back and forth
  if (e < 0.05) {
    const far = S.reduce((x, s) => x + len(s.slice(1)), 0) / S.length,
      flat = inc < 5 ? 0 : node,
      co = Math.cos(flat * RAD),
      si = Math.sin(flat * RAD),
      ci = Math.cos(inc * RAD),
      along = S.map(([t, x, y]) => [t, Math.atan2((-x * si + y * co) / ci, x * co + y * si)]);
    let best = [-1];
    for (let n = 360 / per - 0.4; n < 360 / per + 0.4; n += 90 / T / 4) {
      let c = 0,
        s = 0;
      for (const [t, l] of along) ((c += Math.cos(l - n * RAD * t)), (s += Math.sin(l - n * RAD * t)));
      if (Math.hypot(c, s) > best[0]) best = [Math.hypot(c, s), n, Math.atan2(s, c) / RAD];
    }
    starts.push([[far, 0.0005, inc < 5 ? 0.05 : inc, flat, 0, best[2], best[1], 0, 0], false]);
  }
  // and one more: the orbit that Horizons gives for the middle day
  if (!f) {
    const t = await ask(
      cache,
      `orbit-${id}`,
      `COMMAND='${id}'\nOBJ_DATA='NO'\nMAKE_EPHEM='YES'\nEPHEM_TYPE='ELEMENTS'\nCSV_FORMAT='YES'\nOUT_UNITS='KM-D'\nCENTER='500@${centre}'\nREF_PLANE='ECLIPTIC'\nTLIST_TYPE='JD'\nTIME_TYPE='TDB'\nTLIST='${mid + 2451545}'`,
    );
    const c = t.split('$$SOE')[1].split('$$EOE')[0].split(',').map(Number);
    // EC, QR, IN, OM, W, Tp, N, MA, TA, A
    starts.push([[c[11], c[2], c[4], c[5], c[6], c[9], c[8], dw, dn], true]);
  }
  const base = [0, 1, 2, 3, 4, 5, 6],
    all = [...base, 7, 8];
  let done = null;
  for (const [start, slowly] of starts) {
    let p = start;
    if (slowly) {
      [p] = closer(p, near, 1.5 * per, base);
      for (let s = 3 * per; s < T / 2; s *= 1.6) {
        const L = S.filter(x => Math.abs(x[0]) <= s);
        [p] = closer(p, L, s, s > 20 * per && s > 100 ? all : base, 12);
      }
    }
    [p] = closer(p, S, T / 2, all, 40);
    for (let n = 0; n < 4; n++) {
      const D = S.map(s => [s[0], ahead(p, s)]);
      for (let i = 1; i < D.length; i++) D[i][1] -= 360 * Math.round((D[i][1] - D[i - 1][1]) / 360);
      const size = l => Math.sqrt(l.reduce((x, y) => x + y * y, 0) / l.length),
        was = size(D.map(d => d[1]));
      if (was < 0.4) break;
      const [, fq, c] = swing(D, T, per);
      let q = [...p, c[2], c[3], fq];
      q[5] += c[0];
      q[6] += c[1] / T;
      [q] = closer(
        q,
        S,
        T / 2,
        q.map((_, i) => i),
        25,
      );
      // a swing must help, and must not take the place of the lap itself (Neso needs 26 years for one)
      if (size(S.map(s => ahead(q, s))) > was * 0.9 || Math.abs(q[6] / p[6] - 1) > 0.02) break;
      p = q;
    }
    const err = errors(p, S)[Math.floor(S.length * 0.95)];
    if (!done || err < done.err) done = { p, err };
  }
  // the numbers for EPOCH instead of the middle of the days that JPL knows
  const { p, err } = done,
    dt = EPOCH - mid;
  p[3] += p[8] * dt;
  p[4] += p[7] * dt;
  p[5] += p[6] * dt;
  for (let i = 9; i < p.length; i += 3) {
    const x = 2 * Math.PI * p[i + 2] * dt,
      [s, c] = [p[i], p[i + 1]];
    p[i] = s * Math.cos(x) - c * Math.sin(x);
    p[i + 1] = s * Math.sin(x) + c * Math.cos(x);
  }
  if (table) console.log(`  ${name}: ${err.toFixed(1)} degrees, ${(p.length - 9) / 3} swings`);
  return { p, err, to };
}
/** The orbit of a moon of a body far out, around the middle of that body: a (km), e, tilt, node, closest point, mean anomaly, lap, day. */
export async function orbit(cache, id, of) {
  const t = await ask(
      cache,
      `orbit-${id}`,
      `COMMAND='${id}'\nOBJ_DATA='NO'\nMAKE_EPHEM='YES'\nEPHEM_TYPE='ELEMENTS'\nCSV_FORMAT='YES'\nOUT_UNITS='KM-D'\nCENTER='500@${920000000 + +of}'\nREF_PLANE='ECLIPTIC'\nTLIST_TYPE='JD'\nTIME_TYPE='TDB'\nTLIST='${EPOCH + 2451545}'`,
    ),
    c = t.split('$$SOE')[1].split('$$EOE')[0].split(',').map(Number);
  return [Math.round(c[11]), ...[c[2], c[4], c[5], c[6], c[9], c[13]].map(x => +x.toFixed(5)), EPOCH];
}
/** The numbers of JPL for all moons that Horizons knows: name without blanks and signs, in small letters -> number. */
export function numbers(list) {
  const ids = new Map(),
    plain = n => n.replace(/[\s/_()'-]/g, '').toLowerCase();
  for (const l of list.split('\n')) {
    const m = l.match(/^\s+(\d{3,5})\s{2}(.{35})(.*)$/);
    if (!m) continue;
    for (const n of [m[2].trim(), ...m[3].trim().split(/\s{2,}/)])
      if (n) ids.set(plain(n).replace(/^(s?\d{4}[jsun])0+/, '$1'), m[1]);
  }
  // the table of orbits writes these two in another way
  ids.set('magaclite', ids.get('megaclite'));
  ids.set('philophrosyn', ids.get('philophrosyne'));
  return n => ids.get(plain(n).replace(/^(s?\d{4}[jsun])0+/, '$1'));
}
