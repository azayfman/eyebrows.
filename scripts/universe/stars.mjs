#!/usr/bin/env node
// Makes the star files of the universe tab from what stars-fetch.mjs has downloaded. See docs/universe/stars.md for the formats.
//   node scripts/universe/stars.mjs <download folder> [stars] [names] [figures] [clusters]
// Without names of parts it makes everything.
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fromRaDec } from '../../js/universe/space.js';
import { kelvinOfGaia, kelvinOfType, ordinary } from '../../js/universe/look/starkind.js';
import { kelvin } from '../../js/universe/glsl.js';
import { names } from './stars-names.mjs';

export const OUT = new URL('../../data/universe/', import.meta.url).pathname;
/** Splits numbers into their bytes, all first bytes together, then all second ones: that packs far better. */
export function planes(arrays) {
  const parts = arrays.map(a => {
    const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
      w = a.BYTES_PER_ELEMENT,
      o = new Uint8Array(b.length);
    for (let k = 0; k < w; k++) for (let i = 0; i < a.length; i++) o[k * a.length + i] = b[i * w + k];
    return o;
  });
  return Buffer.concat(parts);
}
export function save(path, body, zip = true) {
  const to = join(OUT, path);
  mkdirSync(join(to, '..'), { recursive: true });
  const b = zip ? gzipSync(body, { level: 9 }) : Buffer.from(body);
  writeFileSync(to, b);
  return b.length;
}
/** Numbers keep only so many binary digits: the rest would be noise that cannot be packed. */
const short = (v, bits) => {
  if (!v) return 0;
  const k = 2 ** (bits - 1 - Math.floor(Math.log2(Math.abs(v))));
  return Math.round(v * k) / k;
};
/** One line of a table with quotes. */
export function cells(line) {
  if (!line.includes('"')) return line.split(',');
  const out = [];
  let s = '',
    q = false;
  for (const c of line)
    if (c === '"') q = !q;
    else if (c === ',' && !q) {
      out.push(s);
      s = '';
    } else s += c;
  out.push(s);
  return out;
}
export function table(file) {
  const [head, ...rows] = readFileSync(file, 'utf8').trim().split(/\r?\n/).map(cells);
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

/** Brightness in yellow light from Gaia's (Riello et al. 2021). */
const yellow = (g, c) => {
  const x = Math.min(5, Math.max(-0.5, c));
  return g + 0.02704 - 0.01424 * x + 0.2156 * x * x - 0.01426 * x ** 3;
};
/** Distance in parsecs of a row of Gaia, 0 when it is not known. */
function far(plx, err, geo, photo, ra, dec) {
  // the Magellanic Clouds: too far for a parallax, so their brightest stars would be put in front of them
  const near = (a, d) => Math.hypot((ra - a) * Math.cos((d * Math.PI) / 180), dec - d);
  if (!(plx > 0.12 + 2 * err)) {
    if (near(80, -69) < 5.5) return 49600;
    if (near(14, -72.7) < 2.6) return 62400;
  }
  const s = plx / err;
  if (s > 30) return 1000 / plx;
  return (s > 10 ? geo : photo) || geo || (s > 3 ? 1000 / plx : 0);
}
/** The stars of Hipparcos and Gliese in the HYG catalogue, with better distances from Gaia. */
export function bright(dir) {
  const rows = table(join(dir, 'hyg/hyg41.csv')).filter(r => r.proper !== 'Sol' && r.hip !== '60936'); // the second is a quasar
  return rows.map(r => ({
    hip: +r.hip || 0,
    gl: r.gl,
    ra: r.ra * 15,
    dec: +r.dec,
    d: +r.dist >= 99999 ? 0 : +r.dist,
    v: +r.mag,
    bv: r.ci === '' ? null : +r.ci,
    sp: r.spect,
    pm: [r.pmra / 3.6e6, r.pmdec / 3.6e6],
    proper: r.proper,
    bayer: r.bayer,
    flam: r.flam,
    con: r.con,
    var: r.var,
    hd: +r.hd || 0,
    hr: +r.hr || 0,
    comp: +r.comp || 1,
    first: r.comp_primary,
    row: +r.id,
  }));
}

/* ---- all the stars ---- */
export const TIER = [
  { name: 'low', v: 9.75, d: 25 },
  { name: 'medium', v: 11, d: 50 },
  { name: 'high', v: 99, d: 1e9 },
];
const FULL = 40000, // stars in a cube before it gets children
  FILE = 170000, // stars in a file, about a megabyte
  CUBE = 4096; // parsecs: size of the cube around the Sun before it is cut

/** Stars with planets, from the NASA Exoplanet Archive: one row for each star. */
function hosts(dir) {
  const got = new Map();
  for (const r of table(join(dir, 'misc/hosts.csv'))) {
    if (got.has(r.hostname)) continue;
    got.set(r.hostname, {
      host: r.hostname,
      hip: +(/HIP (\d+)/.exec(r.hip_name) || [])[1] || 0,
      gaia: (/(\d{6,})/.exec(r.gaia_dr3_id) || [])[1] || '',
      hd: r.hd_name,
      ra: +r.ra,
      dec: +r.dec,
      d: +r.sy_dist || 0,
      v: r.sy_vmag === '' ? null : +r.sy_vmag,
      g: r.sy_gaiamag === '' ? null : +r.sy_gaiamag,
      sp: r.st_spectype,
      teff: +r.st_teff || 0,
      r: +r.st_rad || 0,
      m: +r.st_mass || 0,
      age: +r.st_age || 0,
      stars: +r.sy_snum || 1,
      planets: +r.sy_pnum || 0,
    });
  }
  return [...got.values()];
}

/** skip: numbers of Gaia of stars that stand in another list; what Gaia knows of them is written into them. */
export async function gather(dir, skip = new Map()) {
  const hyg = bright(dir),
    byHip = new Map(hyg.filter(s => s.hip).map(s => [s.hip, s])),
    known = new Map(); // Gaia's number -> star of HYG
  for (const line of readFileSync(join(dir, 'gaia/hip.csv'), 'utf8').trim().split('\n').slice(1)) {
    const [hip, id] = line.split(',');
    if (byHip.has(+hip)) known.set(id, byHip.get(+hip));
  }
  // stars of HYG that nobody has matched yet: found again by place and brightness
  const loose = new Map(),
    key = (ra, dec) => Math.floor(dec * 20) * 8000 + Math.floor(ra * 20);
  const taken = new Set(known.values());
  for (const s of hyg)
    if (!taken.has(s)) {
      const dec = s.dec + s.pm[1] * 16,
        ra = s.ra + (s.pm[0] * 16) / Math.cos((s.dec * Math.PI) / 180);
      s.now = [ra, dec];
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++) {
          const k = key(ra + i * 0.05, dec + j * 0.05);
          loose.set(k, [...(loose.get(k) || []), s]);
        }
    }
  let n = 0,
    cap = 1 << 20;
  let A = { id: new BigUint64Array(cap), x: new Float64Array(cap * 3), v: new Float32Array(cap), t: new Uint16Array(cap) };
  const grow = () => {
    cap *= 2;
    const B = { id: new BigUint64Array(cap), x: new Float64Array(cap * 3), v: new Float32Array(cap), t: new Uint16Array(cap) };
    for (const k in A) B[k].set(A[k]);
    A = B;
  };
  let lost = 0;
  const seen = new Set();
  for (const file of readdirSync(join(dir, 'gaia'))
    .filter(f => /^(g|near|mid|more)-.*csv$/.test(f))
    .sort()) {
    for await (const line of createInterface({ input: createReadStream(join(dir, 'gaia', file)) })) {
      if (line[0] === 's') continue;
      const c = line.split(','),
        g = +c[5],
        col = c[6] === '' ? 0.8 : +c[6],
        ra = +c[1],
        dec = +c[2];
      let d = c[3] === '' ? 0 : far(+c[3], +c[4], +c[9], +c[10], ra, dec),
        s = known.get(c[0]);
      const v = yellow(g, col),
        other = skip.get(c[0]);
      if (other) {
        Object.assign(other, { ra, dec, v: other.v ?? v, teff: other.teff || +c[7] || kelvinOfGaia(col), d: other.d || d });
        if (!s) continue;
      }
      if (!s) {
        const near = loose.get(key(ra, dec));
        if (near) {
          const w = Math.cos((dec * Math.PI) / 180);
          let best = 0.0083 / 1.5; // 20 seconds of arc for places as rough as those of Gliese
          for (const q of near) {
            const off = Math.hypot((q.now[0] - ra) * w, q.now[1] - dec);
            if (!q.gaia && off < (q.hip ? 0.0015 : best) && Math.abs(q.v - v) < (q.hip ? 1.2 : 1.6)) {
              best = off;
              s = q;
            }
          }
        }
      }
      if (s) {
        if (s.gaia) continue; // the second light of a double star that Hipparcos counts as one
        s.gaia = c[0];
        s.teff = +c[7] || 0;
        s.col = col;
        // for very bright stars Gaia is no better than Hipparcos
        if (d && (!s.d || (g > 4 && +c[4] < 0.25))) s.d = d;
        continue;
      }
      if (!d) {
        lost++;
        continue;
      }
      if (seen.has(c[0])) continue;
      if (file[0] !== 'g') seen.add(c[0]);
      if (n === cap) grow();
      const p = fromRaDec(ra, dec, d);
      A.id[n] = BigInt(c[0]);
      A.x.set(p, n * 3);
      A.v[n] = v;
      A.t[n] = Math.round(Math.min(60000, +c[7] || kelvinOfGaia(col)));
      n++;
    }
  }
  console.log(
    `${n} stars from Gaia, ${lost} without a distance, ${hyg.filter(s => s.gaia).length} of ${hyg.length} of HYG found in Gaia`,
  );
  return { hyg, n, A };
}

/** Cuts a set of stars into cubes: every cube holds the most luminous ones of its space, its children the rest. */
function cubes(ids, A, abs) {
  const out = [],
    tops = new Map();
  // small cubes around the Sun, where nearly all stars are, and large ones for the few that are far away
  for (const i of ids) {
    const far = Math.max(...[0, 1, 2].map(k => Math.abs(A.x[i * 3 + k]))),
      size = far < CUBE / 2 ? CUBE : far < CUBE * 2 ? CUBE * 4 : CUBE * 64,
      c = [0, 1, 2].map(k => Math.floor(A.x[i * 3 + k] / size + 0.5)),
      k = [size, ...c].join();
    if (!tops.has(k)) tops.set(k, { size, c, l: [] });
    tops.get(k).l.push(i);
  }
  const cut = (at, size, list, depth) => {
    list.sort((a, b) => abs[a] - abs[b]);
    if (list.length <= FULL * 1.25 || depth > 14) return void out.push({ at, size, list, depth });
    out.push({ at, size, list: list.slice(0, FULL), depth });
    const kids = Array.from({ length: 8 }, () => []),
      h = size / 2;
    for (const i of list.slice(FULL))
      kids[(A.x[i * 3] >= at[0] + h) + 2 * (A.x[i * 3 + 1] >= at[1] + h) + 4 * (A.x[i * 3 + 2] >= at[2] + h)].push(i);
    kids.forEach(
      (l, k) => l.length && cut([at[0] + (k & 1) * h, at[1] + ((k >> 1) & 1) * h, at[2] + (k >> 2) * h], h, l, depth + 1),
    );
  };
  for (const { size, c, l } of tops.values())
    cut(
      c.map(v => (v - 0.5) * size),
      size,
      l,
      0,
    );
  return out;
}
/** Absolute brightness and temperature, each in one byte. Undone in js/universe/layers/stars.js. */
export const codeM = m => Math.max(0, Math.min(255, Math.round((m + 11) * 8))),
  codeT = t => Math.max(0, Math.min(255, Math.round(Math.log2(t / 1000) * 43)));

async function stars(dir) {
  const own = hosts(dir),
    { hyg, n, A } = await gather(dir, new Map(own.filter(h => h.gaia).map(h => [h.gaia, h]))),
    abs = new Float32Array(n),
    dist = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    dist[i] = Math.hypot(A.x[i * 3], A.x[i * 3 + 1], A.x[i * 3 + 2]);
    abs[i] = A.v[i] + 5 - 5 * Math.log10(dist[i]);
  }
  for (const f of ['stars', 'ids']) rmSync(join(OUT, 'stars', f), { recursive: true, force: true });
  const index = { n: 0, files: [], cubes: [] };
  let done = new Uint8Array(n),
    bytes = 0;
  TIER.forEach((tier, t) => {
    const ids = [];
    for (let i = 0; i < n; i++) if (!done[i] && (A.v[i] <= tier.v || dist[i] <= tier.d)) (ids.push(i), (done[i] = 1));
    const all = cubes(ids, A, abs);
    // brightest cubes first; neighbours of one size together
    all.sort((a, b) => a.depth - b.depth || a.at[2] - b.at[2] || a.at[1] - b.at[1] || a.at[0] - b.at[0]);
    let batch = [],
      sum = 0;
    const flush = () => {
      if (!sum) return;
      const no = index.files.length,
        q = [new Uint16Array(sum), new Uint16Array(sum), new Uint16Array(sum), new Uint8Array(sum), new Uint8Array(sum)],
        id = new BigUint64Array(sum);
      let o = 0;
      for (const c of batch) {
        index.cubes.push([t, no, o, c.list.length, ...c.at, c.size, +(codeM(abs[c.list[0]]) / 8 - 11).toFixed(3)]);
        for (const i of c.list) {
          for (let k = 0; k < 3; k++) q[k][o] = Math.min(65535, Math.round(((A.x[i * 3 + k] - c.at[k]) / c.size) * 65535));
          q[3][o] = codeM(abs[i]);
          q[4][o] = codeT(A.t[i]);
          id[o++] = A.id[i];
        }
      }
      bytes += save(`stars/stars/${no}.bin.gz`, planes(q));
      bytes += save(`stars/ids/${no}.bin.gz`, planes([id]));
      index.files.push([t, sum]);
      index.n += sum;
      batch = [];
      sum = 0;
    };
    for (const c of all) {
      if (sum && sum + c.list.length > FILE) flush();
      batch.push(c);
      sum += c.list.length;
    }
    flush();
    console.log(`${tier.name}: ${ids.length} stars, ${all.length} cubes`);
  });
  save('core/stars-index.json', JSON.stringify(index), false);
  console.log(`${index.n} stars in ${index.cubes.length} cubes and ${index.files.length} files, ${(bytes / 1e6).toFixed(1)} MB`);
  core(hyg);
  named(hyg, own);
}

const round = (v, n = 4) => (v ? +v.toPrecision(n) : 0);
/** Names, and all stars that are not in Hipparcos but should be found by name: in one file. */
function named(hyg, own) {
  // the parts of double stars share a letter: A is the brighter one
  const parts = new Map();
  for (const s of hyg)
    if ((s.bayer || s.flam) && s.con) {
      const k = [s.bayer, s.flam, s.con].join();
      parts.set(k, [...(parts.get(k) || []), s]);
    }
  for (const l of parts.values()) if (l.length > 1) l.sort((a, b) => a.v - b.v).forEach((s, i) => (s.part = 'ABCDEF'[i]));
  for (const s of hyg) if (s.con === 'Cen' && /^Alp-/.test(s.bayer)) [s.bayer, s.part] = ['Alp', s.hip === 71683 ? 'A' : 'B'];
  const byHip = new Map(hyg.filter(s => s.hip).map(s => [s.hip, s])),
    byGaia = new Map(hyg.filter(s => s.gaia).map(s => [s.gaia, s])),
    more = [],
    facts = {},
    out = [];
  for (const h of own) {
    const s = byHip.get(h.hip) || byGaia.get(h.gaia);
    let id;
    if (s?.hip && s.d) {
      id = 'star:' + s.hip;
      s.host = h.host;
    } else {
      if (s && !h.d) h.d = s.d;
      if (!h.d) continue;
      id = h.gaia ? 'gaia:' + h.gaia : 'host:' + h.host;
      if (s) s.gone = true;
      const teff = h.teff || kelvinOfType(h.sp) || (h.m && h.m < 0.6 ? 3400 : 5600),
        v = h.v ?? (h.g !== null ? h.g + 0.3 : ordinary(teff) + 5 * Math.log10(h.d) - 5);
      more.push([
        id,
        h.host,
        [...(h.hd && h.hd !== h.host ? [h.hd] : []), ...(s ? names(s) : [])].join('|'),
        ...place(h.ra, h.dec, h.d),
        round(v),
        Math.round(teff),
        h.sp,
      ]);
    }
    facts[id] = [round(h.r), round(h.m), round(h.age), Math.round(h.teff), h.planets, h.stars];
  }
  for (const s of hyg) {
    if (s.gone) continue;
    const all = names(s);
    if (s.host && !all.includes(s.host)) all.push(s.host);
    if (s.hip) {
      // a number of a catalogue alone is no name; it is found by its number all the same
      if (s.d && /[a-z]{2}/.test(all[0] || '')) out.push([s.hip, all[0], all.slice(1).join('|'), s.sp]);
    } else if (s.d && (s.gaia || s.bayer || s.proper)) {
      const teff = kelvinOfType(s.sp) || s.teff || kelvin(s.bv ?? 1);
      more.push([
        s.gaia ? 'gaia:' + s.gaia : 'gl:' + (s.gl || all[0]).replace(/\s+/g, ''),
        all[0] || 'HD ' + s.hd,
        all.slice(1).join('|'),
        ...place(s.ra, s.dec, s.d),
        round(s.v),
        Math.round(teff),
        s.sp,
      ]);
    }
  }
  const size = save('core/stars-names.json.gz', JSON.stringify({ names: out, more, facts }));
  console.log(
    `${out.length} names, ${more.length} more stars, ${Object.keys(facts).length} hosts of planets, ${(size / 1e3).toFixed(0)} kB`,
  );
}
const place = (ra, dec, d) => fromRaDec(ra, dec, d).map(x => +x.toPrecision(8));

/** The stars of HYG, exact, in one file. */
function core(hyg) {
  const list = hyg.filter(s => s.hip && s.d).sort((a, b) => a.hip - b.hip),
    n = list.length,
    f = new Float32Array(n * 3),
    v = new Int16Array(n),
    t = new Uint16Array(n),
    hip = new Uint16Array(n); // steps from one number to the next
  list.forEach((s, i) => {
    fromRaDec(s.ra, s.dec, s.d).forEach((x, k) => (f[k * n + i] = short(x, 17)));
    v[i] = Math.round(s.v * 100);
    const type = kelvinOfType(s.sp),
      seen = s.bv === null ? 0 : kelvin(s.bv);
    // dust makes far hot stars look yellow: their type tells the true temperature
    t[i] = Math.round(
      (/^[OB]/.test(s.sp) && type) ||
        (s.teff && Math.abs(Math.log(s.teff / (seen || s.teff))) < 0.25 ? s.teff : 0) ||
        seen ||
        type ||
        s.teff ||
        5800,
    );
    hip[i] = s.hip - (i ? list[i - 1].hip : 0);
  });
  const head = Buffer.alloc(4);
  head.writeUInt32LE(n);
  const size = save('core/stars-hip.bin.gz', Buffer.concat([head, planes([f, v, t, hip])]));
  console.log(
    `${n} stars of Hipparcos, ${(size / 1e6).toFixed(2)} MB; ${hyg.filter(s => s.hip && !s.d).length} left out without a distance`,
  );
}

const [dir, ...parts] = process.argv.slice(2);
if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (!dir || !existsSync(dir)) throw new Error('Which folder holds the downloads?');
  const all = { stars };
  for (const [name, f] of Object.entries(all)) if (!parts.length || parts.includes(name)) await f(dir);
}
