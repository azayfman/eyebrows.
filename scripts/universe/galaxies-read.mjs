// Reads the catalogues of galaxies as they come from their archives, and holds the sums that several steps need.
import { existsSync, openSync, readFileSync, readSync, readdirSync, closeSync } from 'node:fs';
import { join } from 'node:path';

export const RAD = Math.PI / 180,
  C = 299792.458,
  /** Planck 2018: a flat universe with these numbers turns a redshift into a distance. */
  H0 = 67.66,
  OM = 0.3111;
const N = 6000,
  TOP = 1200, // redshift
  table = new Float64Array(N + 1),
  back = new Float64Array(N + 1),
  zAt = i => Math.expm1((i / N) * Math.log1p(TOP));
{
  const OR = 9.14e-5, // light and neutrinos, which matter only very early
    E = z => Math.sqrt(OR * (1 + z) ** 4 + OM * (1 + z) ** 3 + (1 - OM - OR));
  for (let i = 1; i <= N; i++) {
    const a = zAt(i - 1),
      b = zAt(i),
      m = (a + b) / 2;
    table[i] = table[i - 1] + ((b - a) / 6) * (1 / E(a) + 4 / E(m) + 1 / E(b));
    back[i] = back[i - 1] + ((b - a) / 6) * (1 / E(a) / (1 + a) + 4 / E(m) / (1 + m) + 1 / E(b) / (1 + b));
  }
}
const look = (t, z) => {
  const x = (Math.log1p(Math.max(0, z)) / Math.log1p(TOP)) * N,
    i = Math.min(N - 1, Math.floor(x));
  // straight between two entries in the redshift itself, not in its logarithm
  const a = zAt(i),
    b = zAt(i + 1);
  return t[i] + ((t[i + 1] - t[i]) * (z - a)) / (b - a);
};
/** Distance today in megaparsecs for a redshift, and how long its light has travelled in billion years. */
export const comoving = z => (C / H0) * look(table, z),
  travelled = z => (977.792 / H0) * look(back, z);
/** The redshift for a distance today. */
export function redshift(d) {
  let a = 0,
    b = TOP;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    if (comoving(m) < d) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
/** Direction on equatorial axes. */
export const unit = (ra, dec) => [
  Math.cos(dec * RAD) * Math.cos(ra * RAD),
  Math.cos(dec * RAD) * Math.sin(ra * RAD),
  Math.sin(dec * RAD),
];
/** "12 34 56.7" or "12:34:56.7" to degrees. hours: whether it counts hours. */
export function angle(s, hours) {
  s = String(s).trim();
  if (!s) return NaN;
  if (/^[+-]?[\d.]+$/.test(s)) return +s;
  const [a, b = 0, c = 0] = s
    .replace(/^[+-]/, '')
    .split(/[\s:]+/)
    .map(Number);
  return (s[0] === '-' ? -1 : 1) * (a + b / 60 + c / 3600) * (hours ? 15 : 1);
}
/** Speed towards the point at which the oldest light looks the same all around, for a direction in degrees (galactic apex: Planck 2018). */
const APEX = unit(167.942, -6.944);
export const toCMB = (z, ra, dec) => {
  const u = unit(ra, dec);
  return (1 + z) * (1 + (369.82 / C) * (u[0] * APEX[0] + u[1] * APEX[1] + u[2] * APEX[2])) - 1;
};

/** Lines of a table from VizieR: calls row(fields) with an object that is used again. */
export function tsv(file, row) {
  if (!existsSync(file)) return 0;
  const text = readFileSync(file, 'latin1');
  let names = null,
    skip = 0,
    n = 0;
  const o = {};
  for (let i = 0; i < text.length;) {
    let e = text.indexOf('\n', i);
    if (e < 0) e = text.length;
    const l = text.slice(i, e).replace(/\r$/, '');
    i = e + 1;
    if (!l || l[0] === '#') {
      if (l.startsWith('#RESOURCE') || l.startsWith('#Table')) names = null;
      continue;
    }
    const f = l.split('\t');
    if (!names) {
      names = f.map(x => x.trim());
      skip = 2;
      continue;
    }
    if (skip) {
      skip--;
      continue;
    }
    for (let k = 0; k < names.length; k++) o[names[k]] = (f[k] ?? '').trim();
    row(o);
    n++;
  }
  return n;
}
/** Files of one folder that begin with something. */
export const files = (dir, start) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter(f => f.startsWith(start) && /\d/.test(f))
        .map(f => join(dir, f))
    : [];
/** Comma or semicolon separated text with names in its first line. */
export function csv(file, row, sep = ',') {
  if (!existsSync(file)) return;
  const lines = readFileSync(file, 'utf8')
      .split('\n')
      .filter(l => l && !l.startsWith('#')),
    split = l => {
      if (!l.includes('"')) return l.split(sep);
      const out = [];
      let s = '',
        q = false;
      for (const c of l)
        if (c === '"') q = !q;
        else if (c === sep && !q) (out.push(s), (s = ''));
        else s += c;
      out.push(s);
      return out;
    },
    names = split(lines[0].replace(/\r$/, ''));
  for (let i = 1; i < lines.length; i++) {
    const f = split(lines[i].replace(/\r$/, ''));
    row(Object.fromEntries(names.map((n, k) => [n, f[k] ?? ''])));
  }
}
/** Some columns of the first table in a FITS file, piece by piece: rows(n, { NAME: i -> number }). */
export function fits(file, wanted, rows) {
  if (!existsSync(file)) return;
  const fd = openSync(file, 'r'),
    block = Buffer.alloc(2880);
  let at = 0;
  const head = () => {
    const h = {};
    for (;;) {
      readSync(fd, block, 0, 2880, at);
      at += 2880;
      for (let i = 0; i < 2880; i += 80) {
        const c = block.toString('latin1', i, i + 80),
          k = c.slice(0, 8).trim();
        if (k === 'END') return h;
        if (c[8] === '=')
          h[k] = c
            .slice(10)
            .split(' /')[0]
            .trim()
            .replace(/^'|\s*'$/g, '');
      }
    }
  };
  head();
  const h = head(),
    size = { L: 1, B: 1, A: 1, I: 2, J: 4, K: 8, E: 4, D: 8 },
    cols = {};
  for (let i = 1, o = 0; i <= +h.TFIELDS; i++) {
    const [, n, t] = /^(\d*)([A-Z])/.exec(h['TFORM' + i]);
    cols[h['TTYPE' + i].trim()] = { o, t };
    o += (n === '' ? 1 : +n) * size[t];
  }
  const w = +h.NAXIS1,
    total = +h.NAXIS2,
    per = 65536,
    b = Buffer.alloc(w * per);
  for (let from = 0; from < total; from += per) {
    const n = Math.min(per, total - from);
    readSync(fd, b, 0, n * w, at + from * w);
    const get = {};
    for (const k of wanted) {
      const { o, t } = cols[k];
      get[k] =
        t === 'D'
          ? i => b.readDoubleBE(i * w + o)
          : t === 'E'
            ? i => b.readFloatBE(i * w + o)
            : i => Number(b.readBigInt64BE(i * w + o));
    }
    rows(n, get);
  }
  closeSync(fd);
}
