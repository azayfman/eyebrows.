#!/usr/bin/env node
// Makes the star files of the universe tab from what stars-fetch.mjs has downloaded. See docs/universe/stars.md for the formats.
//   node scripts/universe/stars.mjs <download folder> [stars] [names] [figures] [clusters]
// Without names of parts it makes everything.
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fromRaDec } from '../../js/universe/space.js';
import { kelvinOfGaia, kelvinOfLight, kelvinOfType, kelvinOfWhite, ordinary, radius } from '../../js/universe/look/starkind.js';
import { kelvin } from '../../js/universe/glsl.js';
import { CON, names } from './stars-names.mjs';
import { FIGURES } from './stars-figures.mjs';
import { dustOf, heatOf, isSoot, isSwinging, small as isSmall } from './stars-heat.mjs';
import { BALLS, INSIDE, OPEN, TURNED } from './stars-clusters.mjs';
import { EXTRA, LATE, NOTES, PAIRS, PLACED, TYPES } from './stars-text.mjs';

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
export const short = (v, bits) => {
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
/** Bright stars of constellations whose distance nobody has measured well: worked out from their type and brightness, in parsecs. */
const LOST = { 5165: 55, 89341: 900 };
/** The stars of Hipparcos and Gliese in the HYG catalogue, with better distances from Gaia. */
export function bright(dir) {
  const rows = table(join(dir, 'hyg/hyg41.csv')).filter(r => r.proper !== 'Sol' && r.hip !== '60936'); // the second is a quasar
  return rows.map(r => ({
    hip: +r.hip || (r.hd === '98231' ? 55203 : 0), // the catalogue has lost the number of Alula Australis
    gl: r.gl,
    ra: r.ra * 15,
    dec: +r.dec,
    d: +r.dist >= 99999 ? LOST[r.hip] || 0 : +r.dist,
    v: +r.mag,
    bv: r.ci === '' ? null : +r.ci,
    sp: TYPES[r.hip] || r.spect,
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

/** Stars with planets, from the NASA Exoplanet Archive: one row for each planet there, one for each star here. */
function hosts(dir) {
  const got = new Map();
  for (const r of table(join(dir, 'misc/hosts.csv'))) {
    // pulsars have a list of their own (milkyway.mjs), and their planets hang on them there
    if (/^PSR |^M62H$/.test(r.hostname)) continue;
    if (got.has(r.hostname)) {
      got.get(r.hostname).planets++; // (sy_pnum would count those of the other stars of its system as well)
      continue;
    }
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
      planets: 1,
    });
  }
  return [...got.values()];
}

/** skip: numbers of Gaia of stars that stand in another list; what Gaia knows of them is written into them. */
export async function gather(dir, skip = new Map()) {
  const flocks = openClusters(dir),
    inFlock = new Map(); // square degree of the sky -> clusters
  for (const c of flocks) {
    if (c.loose) continue; // not a cluster: no star of Gaia is moved to it
    const w = Math.min(180, (c.wide + 1) / Math.max(0.01, Math.cos(c.dec * DEG)));
    for (let y = Math.floor(c.dec - c.wide); y <= c.dec + c.wide; y++)
      for (let x = Math.floor(c.ra - w); x <= c.ra + w; x++) {
        const k = y * 1000 + ((x + 720) % 360);
        inFlock.set(k, [...(inFlock.get(k) || []), c]);
      }
  }
  /** Remembers a star that stands in front of a cluster. */
  const remember = (ra, dec, plx, err, who) => {
    for (const c of inFlock.get(Math.floor(dec) * 1000 + Math.floor(ra)) || []) {
      const off = Math.hypot((((c.ra - ra + 540) % 360) - 180) * Math.cos(dec * DEG), c.dec - dec) / c.wide;
      if (off < 1) c.seen.push([who, plx, err, off]);
    }
  };
  const hyg = bright(dir),
    byHip = new Map(hyg.filter(s => s.hip).map(s => [s.hip, s])),
    known = new Map(); // Gaia's number -> star of HYG
  const files = readdirSync(join(dir, 'gaia')).sort();
  for (const file of files.filter(f => /^hip-.*csv$/.test(f)))
    for (const line of readFileSync(join(dir, 'gaia', file), 'utf8')
      .trim()
      .split('\n')
      .slice(1)) {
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
  for (const file of files.filter(f => /^(g|near|mid|more)-.*csv$/.test(f))) {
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
        s.col = c[6] === '' ? null : col;
        // for very bright stars Gaia is no better than Hipparcos
        if (d && (!s.d || (g > 4 && +c[4] < 0.25))) {
          s.d = d;
          if (c[3]) remember(ra, dec, +c[3], +c[4], s);
        }
        continue;
      }
      if (other) continue;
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
      if (c[3]) remember(ra, dec, +c[3], +c[4], n);
      n++;
    }
  }
  console.log(
    `${n} stars from Gaia, ${lost} without a distance, ${hyg.filter(s => s.gaia).length} of ${hyg.length} of HYG found in Gaia`,
  );
  settle(flocks, A);
  // which star of Gaia stands where one of Hipparcos stands that it does not know as its own: milkyway.mjs asks how well that one is measured
  writeFileSync(
    join(dir, 'gaia/beside.csv'),
    ['hip,source_id', ...hyg.filter(s => s.hip && s.gaia && !taken.has(s)).map(s => s.hip + ',' + s.gaia)].join('\n') + '\n',
  );
  return { hyg, n, A, flocks };
}

/** Rows of a table of HEASARC, which divides its columns with strokes. */
const strokes = file => {
  const [head, ...rows] = readFileSync(file, 'utf8')
    .split('\n')
    .filter(l => l.includes('|'))
    .map(l => l.split('|').map(c => c.trim()));
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] === 'null' ? '' : r[i]])));
};
/** Open clusters: Kharchenko et al. 2013, and what stars-clusters.mjs knows better. wide: degrees on the sky from the middle to the edge. */
function openClusters(dir) {
  const by = new Map(OPEN.map(o => [o[0], o])),
    out = [],
    make = (c, o) => {
      const [, name, also = [], rank, v = {}, text] = o || [];
      out.push({
        ...c,
        ...Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'n')),
        stars: v.n || 0,
        name: name || c.id,
        also,
        rank,
        text,
        known: !!v.d,
        seen: [],
      });
    };
  for (const r of strokes(join(dir, 'misc/mwsc.txt'))) {
    // not a cluster after all, or a ball of old stars, which has its own list
    if (/glo|dub|non|ast/.test(r.cluster_type) || /g|s/.test(r.broad_type) || !+r.distance || TURNED.includes(r.name)) continue;
    const o = by.get(r.name);
    by.delete(r.name);
    make(
      {
        id: r.name,
        ra: +r.ra,
        dec: +r.dec,
        d: +r.distance,
        wide: +r.cluster_radius,
        age: 10 ** +r.log_age,
        n: +r.num_cluster_stars || 0,
      },
      o,
    );
  }
  for (const o of by.values()) {
    if (!o[4].ra) throw new Error('No cluster ' + o[0]);
    make({ id: o[0], wide: o[0] === 'Melotte 25' ? 8 : 0.05, n: 0 }, o);
  }
  return out;
}
/**
 * Gaia knows the direction of a star far better than its distance: a cluster at 6,000 light years would be drawn out to a needle that
 * points at us. Stars whose measured distance fits that of the cluster in front of which they stand move closer to it, as far as the
 * error of their distance allows. Their place in our sky stays the same.
 */
function settle(flocks, A) {
  let found = 0,
    moved = 0;
  const done = new Set();
  let seed = 1;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647,
    bell = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.2832 * rnd());
  for (const c of flocks) {
    // where do more stars stand together in the middle than at the edge?
    let p = 1 / c.d;
    if (!c.known) {
      let best = 0,
        at = 0;
      for (let k = 0.72; k < 1.36; k *= 1.015) {
        const q = k / c.d,
          w = Math.max(3e-5, q * 0.03),
          fits = c.seen.filter(s => s[2] < 0.1 && Math.abs(s[1] / 1000 - q) < w + s[2] / 1000),
          inner = fits.filter(s => s[3] < 0.5).length,
          sky = fits.filter(s => s[3] > 0.7).length * (0.25 / 0.51),
          sure = (inner - sky) / Math.sqrt(inner + sky + 1);
        if (inner - sky > 7 && sure > best) [best, at] = [sure, q];
      }
      if (best > 3) {
        const l = c.seen.filter(s => s[2] < 0.1 && s[3] < 0.5 && Math.abs(s[1] / 1000 - at) < Math.max(4e-5, at * 0.05));
        let a = 0,
          b = 0;
        for (const s of l) {
          const w = 1 / (s[2] ** 2 + 0.03 ** 2);
          a += w * s[1];
          b += w;
        }
        p = (a / b + 0.035) / 1000; // Gaia's parallaxes are too small by this much
        c.sure = true;
        found++;
      }
    }
    c.d = 1 / p;
    if (!c.known && !c.sure) continue;
    const deep = Math.max(1.5, Math.min(6, c.r || c.d * c.wide * DEG * 0.35));
    for (const [who, plx, err, off] of c.seen) {
      if (off > 0.6 || done.has(who) || Math.abs(plx / 1000 + 3.5e-5 - p) > 2.5e-3 * Math.hypot(err, 0.02)) continue;
      const wrong = (err / 1000) * c.d * c.d, // parsecs by which its distance may be wrong
        keep = deep ** 2 / (deep ** 2 + wrong ** 2);
      if (keep > 0.9) continue; // near clusters are measured well: their true depth is known
      const star = typeof who === 'object',
        j = who * 3,
        was = star ? who.d : Math.hypot(A.x[j], A.x[j + 1], A.x[j + 2]),
        now = c.d + (was - c.d) * keep * 0.6 + bell() * deep * Math.sqrt(1 - keep) * 0.8;
      done.add(who);
      moved++;
      if (star) who.d = now;
      else for (let k = 0; k < 3; k++) A.x[j + k] *= now / was;
    }
  }
  console.log(`${flocks.length} open clusters, ${found} found again in Gaia, ${moved} stars moved to theirs`);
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

/** What was written by hand goes into the lists: well-known stars without a planet stand beside the hosts of planets. */
function known(dir) {
  // (the second star of a close pair stands in PAIRS, at its place beside the first)
  const own = hosts(dir).filter(h => !PAIRS.some(p => p.name === h.host)),
    byGaia = new Map(own.filter(h => h.gaia).map(h => [h.gaia, h])),
    byName = new Map(own.map(h => [h.host, h]));
  for (const e of EXTRA) {
    const h = byGaia.get(e.gaia) || byName.get(e.name);
    if (h) Object.assign(h, { note: e, d: h.d || e.d, v: h.v ?? e.v, sp: h.sp || e.sp, teff: h.teff || e.t });
    else
      own.push({
        host: e.name,
        hip: 0,
        gaia: e.gaia || '',
        ra: e.ra,
        dec: e.dec,
        d: e.d,
        v: e.v,
        g: null,
        sp: e.sp,
        teff: e.t,
        r: e.r,
        m: e.m,
        age: e.age || 0,
        stars: e.stars || 1,
        planets: 0,
        note: e,
      });
  }
  return own;
}

async function stars(dir) {
  const own = known(dir),
    { hyg, n, A, flocks } = await gather(
      dir,
      new Map([...own, ...PAIRS].filter(h => h.gaia && !LATE.has(h.gaia)).map(h => [h.gaia, h])),
    ),
    abs = new Float32Array(n),
    dist = new Float32Array(n);
  saveClusters(flocks);
  for (let i = 0; i < n; i++) {
    dist[i] = Math.hypot(A.x[i * 3], A.x[i * 3 + 1], A.x[i * 3 + 2]);
    abs[i] = A.v[i] + 5 - 5 * Math.log10(dist[i]);
  }
  for (const f of ['stars', 'ids']) rmSync(join(OUT, 'stars', f), { recursive: true, force: true });
  // v: goes into the addresses of the files; raise it whenever they change, or a stored file meets an index that does not fit it
  // out: [cube, row] of the stars of LATE, which the layer does not draw from there
  // as: star -> where its distance comes from when it has not been measured: 'nebula', 'cluster' (it stands as far away as that) or 'guess'
  const index = { v: 2, n: 0, files: [], cubes: [], out: [], as: {} };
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
          if (LATE.has(String(A.id[i]))) index.out.push([index.cubes.length - 1, o - index.cubes.at(-1)[2]]);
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
  console.log(`${index.n} stars in ${index.cubes.length} cubes and ${index.files.length} files, ${(bytes / 1e6).toFixed(1)} MB`);
  const as = exact(hyg);
  Object.assign(index.as, as);
  save('core/stars-index.json', JSON.stringify(index), false);
  core(hyg, spectra(dir));
  named(hyg, own);
}
/** Only the small file with the better temperatures: the large ones stay as they are. */
async function heat(dir) {
  const { hyg } = await gather(dir);
  exact(hyg);
  core(hyg, spectra(dir), true);
}
/** What is known better of the stars of Hipparcos goes into them. Returns where a distance comes from that has not been measured. */
function exact(hyg) {
  const as = {},
    byHip = new Map(hyg.filter(s => s.hip).map(s => [s.hip, s]));
  for (const [hip, name, w, text] of NOTES) {
    const s = byHip.get(hip);
    if (!s) throw new Error('No star HIP ' + hip);
    s.note = { ...w, name, text };
    if (w.d) s.d = w.d;
  }
  for (const [hip, d] of Object.entries(LOST)) if (byHip.get(+hip).d === d) as['star:' + hip] = 'guess';
  for (const [hip, [d, by]] of Object.entries(PLACED)) {
    byHip.get(+hip).d = d;
    if (by) as['star:' + hip] = by;
  }
  return as;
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
  // the Trapezium has its letters from west to east
  for (const s of hyg) s.part = { 26220: 'A', 26221: 'C', 26224: 'D' }[s.hip] || s.part;
  const byHip = new Map(hyg.filter(s => s.hip).map(s => [s.hip, s])),
    byGaia = new Map(hyg.filter(s => s.gaia).map(s => [s.gaia, s])),
    more = [],
    facts = {},
    notes = {},
    out = [],
    // what the layer needs of a note: text, how notable, and how the star differs from others of its kind
    note = (id, w) => {
      notes[id] = [w.text, w.rank];
      const rest = Object.fromEntries(['kind', 'flat', 'days', 'axis'].filter(k => w[k]).map(k => [k, w[k]]));
      if (Object.keys(rest).length) notes[id].push(rest);
      const f = (facts[id] ??= [0, 0, 0, 0, 0, 0]);
      [w.r, w.m, w.age, w.t].forEach((v, i) => v && (f[i] = v));
      if (w.n || w.stars) f[5] = w.n || w.stars;
      if (w.planets) f[4] = w.planets;
    };
  for (const h of own) {
    const s = byHip.get(h.hip) || byGaia.get(h.gaia);
    let id;
    if (s?.hip && s.d) {
      if (h.note) s.note ||= h.note; // or its other names would be lost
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
        [...new Set([...(h.note?.also || []), ...(h.hd ? [h.hd] : []), ...(s ? names(s) : [])])]
          .filter(x => x !== h.host)
          .join('|'),
        ...place(h.ra, h.dec, h.d),
        round(v),
        Math.round(teff),
        h.sp,
      ]);
    }
    // a name that people know beats the one of the list of planets
    facts[id] = [round(h.r), round(h.m), round(h.age), Math.round(h.teff), h.planets, h.stars];
    if (h.note) {
      note(id, h.note);
      const m = more.at(-1);
      if (m[0] === id && m[1] !== h.note.name) [m[1], m[2]] = [h.note.name, [m[1], m[2]].filter(Boolean).join('|')];
    }
  }
  for (const s of hyg) {
    if (s.gone) continue;
    const all = names(s);
    if (s.host && !all.includes(s.host)) all.push(s.host);
    if (s.note) {
      all.splice(0, all.length, ...new Set([s.note.name, ...all.slice(0, 2), ...(s.note.also || []), ...all.slice(2)]));
      note('star:' + s.hip, s.note);
    }
    if (s.hip) {
      // a number of a catalogue alone is no name; it is found by its number all the same
      if (s.d && (s.note || /[a-z]{2}/.test(all[0] || ''))) out.push([s.hip, all[0], all.slice(1).join('|'), s.sp]);
    } else if (s.d && (s.gaia || s.bayer || s.proper)) {
      // where there is no colour and no type with a number, only its light tells: most are red dwarfs next door, some are white ones
      const abs = s.v + 5 - 5 * Math.log10(s.d),
        teff = plausible(kelvinOfType(s.sp) || s.teff || (s.bv === null ? 0 : kelvin(s.bv)), abs, s.sp);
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
  // companions: [id, name, id of the main star, place from it in distances of the Earth from the Sun, brightness, temperature, type]
  const pairs = PAIRS.map(w => {
    const id = 'star:' + w.id,
      of = typeof w.of === 'number' ? 'star:' + w.of : more.find(m => m[1] === w.of)[0];
    note(id, w);
    return [id, w.name, of, w.at, w.v, w.t, w.sp];
  });
  const size = save('core/stars-names.json.gz', JSON.stringify({ names: out, more, facts, notes, pairs }));
  console.log(
    `${out.length} names, ${more.length} more stars, ${Object.keys(facts).length} hosts of planets, ${(size / 1e3).toFixed(0)} kB`,
  );
}
/** The temperature of a star without a Hipparcos number, or what its light tells when it has none or one that makes it impossibly small. */
function plausible(t, abs, sp) {
  if (/^D/.test(sp)) return t && radius(abs, t) > 0.006 && radius(abs, t) < 0.04 ? t : kelvinOfWhite(abs);
  return t && !(t < 7600 && abs > ordinary(t) + 2.5 && !/^(e?sd|usd|[LTY])/.test(sp))
    ? t
    : abs < 5
      ? kelvin(1)
      : kelvinOfLight(abs);
}
const place = (ra, dec, d) => fromRaDec(ra, dec, d).map(x => +x.toPrecision(8));

/**
 * Types that are read better now. The megabyte of exact stars stays as it was published, so their old heat stays in there, and the better one
 * goes into the small file beside it.
 */
const THEN = { 26207: 'O...', 26220: 'O7', 58520: 'B' };

/** What Gaia reads in the spectra of the stars of Hipparcos: number -> { fit, lines, hot, sort }, see stars-heat.mjs. */
export function spectra(dir) {
  const got = new Map();
  for (const file of readdirSync(join(dir, 'gaia'))
    .filter(f => /^lines-.*csv$/.test(f))
    .sort())
    for (const r of table(join(dir, 'gaia', file)))
      got.set(+r.hip, { fit: +r.teff_gspphot, lines: +r.teff_gspspec, hot: +r.teff_esphs, sort: r.spectraltype_esphs });
  return got;
}
/**
 * The stars of HYG, exact, in one file. The temperatures in it are those of the first version, mostly from the colour. What is known better
 * (stars-heat.mjs) stands in a small file of its own: the large one would otherwise be in Git once more.
 */
function core(hyg, read, onlyHeat = false) {
  const list = hyg.filter(s => s.hip && s.d).sort((a, b) => a.hip - b.hip),
    n = list.length,
    f = new Float32Array(n * 3),
    v = new Int16Array(n),
    t = new Uint16Array(n),
    hip = new Uint16Array(n), // steps from one number to the next
    better = [], // number, temperature in tens of degrees
    unsure = [],
    bare = [], // hot ones that are faint although no dust hides them
    soot = [],
    swings = [],
    dusty = []; // number, magnitudes
  list.forEach((s, i) => {
    fromRaDec(s.ra, s.dec, s.d).forEach((x, k) => (f[k * n + i] = short(x, 17)));
    v[i] = Math.round(s.v * 100);
    const type = kelvinOfType(THEN[s.hip] || s.sp),
      seen = s.bv === null ? 0 : kelvin(s.bv);
    // dust makes far hot stars look yellow: their type tells the true temperature
    t[i] = Math.round(
      s.note?.t ||
        (/^[OB]/.test(s.sp) && type) ||
        (s.teff && Math.abs(Math.log(s.teff / (seen || s.teff))) < 0.25 ? s.teff : 0) ||
        seen ||
        type ||
        s.teff ||
        5800,
    );
    hip[i] = s.hip - (i ? list[i - 1].hip : 0);
    const heat = heatOf({ ...s, col: s.col ?? null }, read.get(s.hip));
    if (s.note?.t) return;
    const sooty = heat.sure && isSoot(s, heat.t),
      // a few percent make a red giant twice as wide: hardly any of its light is the kind that one sees
      fine = sooty || (heat.sure && heat.t < 3700 && /^M/.test(s.sp) && s.v + 5 - 5 * Math.log10(s.d) < 2);
    if (Math.abs(Math.log(heat.t / t[i])) > Math.log(fine ? 1.03 : 1.15)) better.push([s.hip, Math.round(heat.t / 10)]);
    if (!heat.sure) return unsure.push(s.hip);
    const all = { ...s, col: s.col ?? null },
      dust = dustOf(all, heat.t);
    if (isSmall(all, heat.t)) bare.push(s.hip);
    else if (dust) dusty.push([s.hip, Math.round(dust * 10)]);
    if (sooty) soot.push(s.hip);
    if (isSwinging(s)) swings.push(s.hip);
  });
  // (steps here as well, and the same kind of numbers side by side: that packs better)
  const steps = l => l.map((h, i) => h - (l[i - 1] || 0));
  const small = save(
    'core/stars-heat.json.gz',
    JSON.stringify({
      hip: steps(better.map(b => b[0])),
      t: better.map(b => b[1]),
      unsure: steps(unsure),
      small: steps(bare),
      soot: steps(soot),
      swings: steps(swings),
      dusty: steps(dusty.map(b => b[0])),
      dust: dusty.map(b => b[1]),
    }),
  );
  console.log(
    `${better.length} of them with a better temperature, ${unsure.length} without one, ${bare.length} small, ${dusty.length} behind dust, ${soot.length} of carbon, ${swings.length} that pulse, ${(small / 1e3).toFixed(0)} kB`,
  );
  if (onlyHeat) return;
  const head = Buffer.alloc(4);
  head.writeUInt32LE(n);
  const size = save('core/stars-hip.bin.gz', Buffer.concat([head, planes([f, v, t, hip])]));
  console.log(
    `${n} stars of Hipparcos, ${(size / 1e6).toFixed(2)} MB; ${hyg.filter(s => s.hip && !s.d).length} left out without a distance`,
  );
}

/* ---- the constellations ---- */
/** Turns places of the year 2000 to those of 1875 (IAU 1976): the borders were drawn then, along lines of equal height and hour. */
const TURN = (() => {
  const T = -1.25,
    as = Math.PI / 648000,
    a = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * as,
    z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * as,
    h = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * as,
    [ca, sa, cz, sz, ch, sh] = [Math.cos(a), Math.sin(a), Math.cos(z), Math.sin(z), Math.cos(h), Math.sin(h)];
  return [
    [ca * ch * cz - sa * sz, -sa * ch * cz - ca * sz, -sh * cz],
    [ca * ch * sz + sa * cz, -sa * ch * sz + ca * cz, -sh * sz],
    [ca * sh, -sa * sh, ch],
  ];
})();
const DEG = Math.PI / 180,
  toDir = (ra, dec) => [Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG)],
  toSky = v => [Math.atan2(v[1], v[0]) / DEG, Math.asin(Math.max(-1, Math.min(1, v[2]))) / DEG],
  to1875 = (ra, dec) => toSky(TURN.map(r => r[0] * toDir(ra, dec)[0] + r[1] * toDir(ra, dec)[1] + r[2] * toDir(ra, dec)[2])),
  from1875 = (ra, dec) =>
    toSky([0, 1, 2].map(i => TURN[0][i] * toDir(ra, dec)[0] + TURN[1][i] * toDir(ra, dec)[1] + TURN[2][i] * toDir(ra, dec)[2]));
async function figures(dir) {
  const read = f => JSON.parse(readFileSync(join(dir, 'misc', f), 'utf8')).features,
    hyg = bright(dir).filter(s => s.hip && s.v < 7.5),
    out = {};
  let worst = 0;
  const starAt = (ra, dec) => {
    let best = 1e9,
      hip = 0,
      off = 0;
    for (const s of hyg) {
      if (Math.abs(s.dec - dec) > 0.6) continue;
      const d = Math.hypot((((s.ra - ra + 540) % 360) - 180) * Math.cos(dec * DEG), s.dec - dec);
      if (d < 0.6 && d + s.v * 0.02 < best) [best, hip, off] = [d + s.v * 0.02, s.hip, d];
    }
    if (!hip) {
      console.log(`No star at ${ra} ${dec}`);
      return 0;
    }
    worst = Math.max(worst, off);
    return hip;
  };
  for (const id of Object.keys(CON)) {
    const lines = read('constellations.lines.json')
        .filter(f => f.id === id)
        .flatMap(f => f.geometry.coordinates.map(l => l.map(([ra, dec]) => starAt(ra, dec)))),
      borders = [];
    let area = 0,
      [low, high] = [90, -90];
    for (const f of read('constellations.bounds.json').filter(f => f.id === id)) {
      const ring = f.geometry.coordinates[0],
        line = [];
      let sum = 0,
        turn = 0;
      for (let i = 1; i < ring.length; i++) {
        const a = to1875(...ring[i - 1]),
          b = to1875(...ring[i]),
          dra = ((b[0] - a[0] + 540) % 360) - 180,
          n = Math.max(1, Math.ceil(Math.hypot(dra * Math.cos(a[1] * DEG), b[1] - a[1]) / 1.5));
        for (let k = 0; k < n; k++) {
          const p = [a[0] + (dra * k) / n, a[1] + ((b[1] - a[1]) * k) / n],
            now = from1875(...p);
          line.push(now.map(v => +v.toFixed(3)));
          low = Math.min(low, now[1]);
          high = Math.max(high, now[1]);
        }
        sum += dra * DEG * (Math.sin(a[1] * DEG) + Math.sin(b[1] * DEG)) * 0.5;
        turn += dra;
      }
      line.push(line[0]);
      borders.push(line);
      // a ring that goes round a pole holds the cap that the sum leaves out
      area += Math.abs(turn) > 300 ? 2 * Math.PI - Math.abs(sum) : Math.abs(sum);
    }
    if (id === 'Oct') low = -90;
    if (id === 'UMi') high = 90;
    const own = hyg.filter(s => s.con === id);
    out[id] = {
      name: CON[id].name,
      ...FIGURES[id],
      lines,
      // lines borrow stars of the neighbours: the corner of Pegasus is the head of Andromeda
      bright: own.sort((a, b) => a.v - b.v)[0].hip,
      foreign: [...new Set(lines.flat())].filter(hip => !own.some(s => s.hip === hip)),
      borders,
      area: Math.round(area / DEG / DEG),
      dec: [Math.round(low), Math.round(high)],
    };
  }
  const n = save('core/stars-figures.json.gz', JSON.stringify(out)),
    all = Object.values(out).reduce((s, c) => s + c.area, 0);
  console.log(
    `88 constellations, ${n} bytes, a line ends at most ${worst.toFixed(3)} degrees from its star, ${all} square degrees (the sky has 41253)`,
  );
  for (const id of ['Hya', 'Vir', 'Cru', 'UMi', 'Oct', 'Ori']) console.log(id, out[id].area, out[id].dec.join(' to '));
}

/* ---- clusters ---- */
function balls(dir) {
  const old = readFileSync(join(dir, 'clusters/harris.dat'), 'utf8').split('\n'),
    harris = new Map();
  let part = 0;
  for (const l of old) {
    if (/^\s+ID\s/.test(l)) part++;
    const id = l.slice(1, 11).trim();
    if (!part || !/^ [A-Z0-9]/.test(l) || !id) continue;
    if (part === 1) harris.set(id, { also: l.slice(12, 24).trim() });
    else if (part === 2 && harris.has(id)) {
      const n = (a, b) => (l.slice(a, b).trim() === '' ? null : +l.slice(a, b));
      Object.assign(harris.get(id), { fe: n(12, 18), mv: n(47, 53), flat: n(85, 90) || 0 });
    }
  }
  return readFileSync(join(dir, 'clusters/globular.txt'), 'utf8')
    .split('\n')
    .filter(l => l && l[0] !== '#')
    .map(l => {
      const c = l.trim().split(/\s+/),
        id = c[0].replace(/_/g, ' '),
        h =
          harris.get(id) ||
          [...harris.entries()].find(([k, v]) => v.also === id || k.replace(/ /g, '') === id.replace(/ /g, ''))?.[1] ||
          {},
        [also = [], rank = 26, text] = BALLS[id] || [],
        mass = +c[9];
      return {
        id,
        also,
        rank,
        text,
        ra: +c[1],
        dec: +c[2],
        d: c[3] * 1000,
        mass,
        v: +c[11],
        rc: +c[15],
        rh: +c[16],
        rt: +c[18],
        fe: h.fe ?? -1.3,
        mv: h.mv ?? 4.83 - 2.5 * Math.log10(mass / 1.9),
        flat: h.flat || 0,
      };
    });
}
/** All clusters in one file: [name, other names, x, y, z, how notable, text, …], see docs/universe/stars.md. */
function saveClusters(flocks) {
  for (const c of flocks) if (INSIDE[c.id]) Object.assign(c, { d: INSIDE[c.id], known: true });
  const r = (v, n = 4) => +(+v).toPrecision(n),
    // the first is its title. Hardly anybody uses the numbers of Caldwell's list: they stand last, for the search
    titles = l => [...l.filter(n => !/^Caldwell/.test(n)), ...l.filter(n => /^Caldwell/.test(n))],
    old = balls(dir).map(c => {
      const [first, ...more] = titles([...c.also, c.id]);
      return [
        first,
        more.filter(n => n !== first),
        ...place(c.ra, c.dec, c.d),
        c.rank,
        c.text || 0,
        r(c.rc, 3),
        r(c.rh, 3),
        r(c.rt, 3),
        r(c.mv, 3),
        r(c.fe, 3),
        r(c.flat, 2),
        r(c.mass, 3),
        r(Math.max(0, c.v - c.mv - 5 * Math.log10(c.d) + 5), 3), // magnitudes that dust takes from its light on the way to us
      ];
    }),
    young = flocks.map(c => {
      const size = c.d * c.wide * DEG,
        half = c.r || Math.max(0.6, Math.min(7, size * 0.36)),
        many = c.stars || Math.round(Math.max(60, Math.min(2500, (c.n || 40) * 2.2)));
      // the catalogue gives two of them both of their names in one: "Herbig 1,CBJC 3b", "S 242,Sh2 242"
      const [name, ...also] = titles([c.name, ...c.also, c.id]).flatMap(n => n.split(',').filter(n => !/^S \d/.test(n)));
      return [
        name,
        also.filter((n, i) => n !== name && also.indexOf(n) === i),
        ...place(c.ra, c.dec, c.d),
        c.rank || 14,
        c.text || 0,
        r(half, 3),
        many,
        r(c.age, 2),
        c.known || c.sure ? 1 : 0,
      ];
    });
  const n = save('core/stars-clusters.json.gz', JSON.stringify({ old, young }));
  console.log(`${old.length} balls of old stars, ${young.length} open clusters, ${(n / 1e3).toFixed(0)} kB`);
}

const [dir, ...parts] = process.argv.slice(2);
if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (!dir || !existsSync(dir)) throw new Error('Which folder holds the downloads?');
  const all = { stars, figures, heat };
  for (const [name, f] of Object.entries(all)) if (parts.length ? parts.includes(name) : name !== 'heat') await f(dir);
}
