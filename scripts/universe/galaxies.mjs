#!/usr/bin/env node
// Builds data/universe/galaxies/ and the first list in data/universe/core/ from catalogues that galaxies-fetch.mjs has fetched.
//   node scripts/universe/galaxies.mjs <folder with the catalogues> [step ...]
// Steps: named (galaxies with a name), points (all of them), web (threads between them), light (the oldest light), looks (maps of galaxies from photographs).
// The formats are described in docs/universe/galaxies.md.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { H0, RAD, angle, comoving, csv, files, fits, toCMB, tsv, unit } from './galaxies-read.mjs';
import { axes, code, kindOf, pack } from '../../js/universe/look/galaxy.js';
import { fromEq } from '../../js/universe/space.js';
import { GREAT, LENGTH } from './galaxies-great.mjs';
import { KNOWN as BY_HAND, DWARFS, IN, TOGETHER } from './galaxies-known.mjs';

// lenses and the most distant galaxies are galaxies too
const KNOWN = { ...BY_HAND };
for (const [id, name, also, kind, ra, dec, where, r, rank, text] of GREAT)
  if (kind === 'lens' || kind === 'early')
    KNOWN[id] =
      kind === 'lens'
        ? { name, also, kind, ra, dec, ...where, r: Math.min(45, r * 1000), ba: 0.8, pa: 30, t: -5, mv: -22.8, rank, text }
        : { name, also, kind, ra, dec, ...where, r: r * 1000, ba: 0.6, pa: 60, t: 10, c: 0.1, mv: -20.8, rank, text };

const dl = process.argv[2],
  asked = process.argv.slice(3),
  root = join(fileURLToPath(import.meta.url), '../../../data/universe');
if (!dl) throw new Error('Which folder?');
mkdirSync(join(root, 'galaxies'), { recursive: true });
mkdirSync(join(root, 'core'), { recursive: true });
const save = (file, body) => {
    const b = gzipSync(
      typeof body === 'string' ? body : Buffer.from(body.buffer || body, body.byteOffset || 0, body.byteLength),
      { level: 9 },
    );
    writeFileSync(join(root, file), b);
    console.log(file, (b.length / 1024).toFixed(0) + ' KB');
  },
  sig = (v, n = 4) => (Number.isFinite(v) ? +v.toPrecision(n) : null),
  fix = (v, n = 2) => (Number.isFinite(v) ? +v.toFixed(n) : null);

/* ---- shapes ---- */
// Hubble's types as numbers: -5 a ball, 0 between ball and disc, 1 to 7 spirals with ever looser arms, 10 without order
const TYPES = [
  [/^c?E?dE|^dSph/i, -4],
  [/^E[-/]S0|^S0-/, -3],
  [/^c?E/, -5],
  [/^S(A|B|AB)?0[-/]a|^S0\/a/, 0],
  [/^S(A|B|AB)?0/, -2],
  [/^S(A|B|AB)?a[-/]?b|^S(A|B|AB)?ab/, 2],
  [/^S(A|B|AB)?a/, 1],
  [/^S(A|B|AB)?bc|^S(A|B|AB)?b-c/, 4],
  [/^S(A|B|AB)?b/, 3],
  [/^S(A|B|AB)?cd|^S(A|B|AB)?c-d/, 6],
  [/^S(A|B|AB)?c/, 5],
  [/^S(A|B|AB)?dm/, 8],
  [/^S(A|B|AB)?d/, 7],
  [/^S(A|B|AB)?m/, 9],
  [/^(d?I|Irr)/i, 10],
  [/^S/, 4],
];
const typeOf = s => {
    s = (s || '').replace(/[?:\s]/g, '');
    for (const [re, t] of TYPES) if (re.test(s)) return { t, bar: /^SAB/.test(s) ? 1 : /^SB/.test(s) ? 2 : 0 };
    return { t: null, bar: 0 };
  },
  /** Usual colour (green minus red) and light for a type, for galaxies of which nobody measured it. */
  colourOf = t =>
    t == null
      ? 0.6
      : t <= -3
        ? 0.77
        : t <= 0
          ? 0.74
          : [0.72, 0.68, 0.63, 0.58, 0.52, 0.47, 0.42, 0.38, 0.35, 0.34][Math.min(9, t - 1)];

/* ---- distances ---- */
/**
 * Near us the speed of a galaxy says little, and measured distances (Cosmicflows-4) are about a tenth shorter than what Planck's
 * numbers give for the redshift. So distances from the redshift go over from the local scale to Planck's between 40 and 250 Mpc.
 */
const LOCAL = 67.66 / 74.6,
  ramp = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
function fromRedshift(z, ra, dec) {
  const c = comoving(toCMB(z, ra, dec));
  if (c > 250) return c;
  // nearby, speeds are counted against our own group of galaxies instead (Karachentsev & Makarov 1996)
  const u = unit(ra, dec),
    A = unit(343.6, 35.0), // the group's apex: galactic longitude 93, latitude -4
    lg = comoving(Math.max(0, z + (316 / 299792.458) * (u[0] * A[0] + u[1] * A[1] + u[2] * A[2]))),
    d = lg + (c - lg) * ramp(20, 80, c);
  return d * (LOCAL + (1 - LOCAL) * ramp(40, 250, d));
}

/** Where the cluster of a giant in galaxies-known.mjs stands. */
const cluster = id => {
  const [, , , , ra, dec, where] = GREAT.find(g => g[0] === IN[id]);
  return where.d ? [where.d, 'g'] : [fromRedshift(where.z, ra, dec), 'z'];
};

let flows = null;
/** Measured distances by PGC number: { one: Map(pgc -> [Mpc, error in magnitudes]), group: Map(pgc -> { d, e, n, id }) } */
function measured() {
  if (flows) return flows;
  const one = new Map(),
    of = new Map(),
    groups = new Map();
  tsv(join(dl, 'vz/cf4g.tsv'), r =>
    groups.set(+r['1PGC'], { d: 10 ** ((+r.DMzp + 5) / 5) / 1e6, e: +r.e_DMzp, n: +r.Ngal, v: +r.V3k, id: +r['1PGC'] }),
  );
  tsv(join(dl, 'vz/cf4.tsv'), r => {
    one.set(+r.PGC, [10 ** ((+r.DM + 5) / 5) / 1e6, +r.e_DM]);
    of.set(+r.PGC, groups.get(+r['1PGC']));
  });
  return (flows = { one, of, groups });
}
/** Best distance today in Mpc, and how it is known: 'm' measured, 'g' measured for its group, 'z' from the redshift. */
function distance(pgc, z, ra, dec) {
  const { one, of } = measured(),
    a = one.get(pgc),
    g = of.get(pgc),
    byZ = z > 0.0005 ? fromRedshift(z, ra, dec) : NaN,
    far = 1 + Math.max(0, z || 0);
  if (g && g.d < 60 && g.e < 0.35 && g.n > 1 && !(a && a[1] < g.e * 0.7)) return [g.d / far, 'g'];
  if (a && a[0] < 60 && a[1] < 0.35) return [a[0] / far, 'm'];
  if (byZ > 12) return [byZ, 'z'];
  if (a && a[0] < 60) return [a[0] / far, 'm'];
  return [byZ, 'z'];
}

/* ---- the galaxies with names ---- */
/** Names of the constellations, for dwarf galaxies that are called like them. */
const SKY = new Set(
  Object.values(JSON.parse(gunzipSync(readFileSync(join(root, 'core/stars-figures.json.gz'))))).map(c => c.name),
);
function named() {
  const list = new Map(),
    byPgc = new Map(),
    cf3 = new Map(),
    add = g => {
      list.set(g.id, g);
      if (g.pgc) byPgc.set(g.pgc, g);
    };
  tsv(join(dl, 'vz/cf3.tsv'), r =>
    cf3.set(+r.PGC, { t: r.MType === '' ? null : +r.MType, ab: +r.Ab || 0, name: r.Name, b: +r.Bmag || null }),
  );
  const same = [],
    pairs = [...TOGETHER],
    waiting = []; // pairs and groups, which take their distance from their members
  const ngc = r => {
    if (r.Type === 'Dup') return void same.push([r.Name, r.NGC, r.IC, r.M]);
    if (!/^G$|^GPair$|^GTrpl$|^GGroup$/.test(r.Type)) return;
    const pgc = +(/PGC 0*(\d+)/.exec(r.Identifiers) || /^PGC0*(\d+)/.exec(r.Name) || [])[1] || null,
      ra = angle(r.RA, true),
      dec = angle(r.Dec),
      // "NGC4676 NED01" and "NED02" are the two galaxies of a pair
      neat = r.Name.replace(/ NED0*(\d)$/, (_, n) => (n === '1' ? '' : ' BCDE'[n - 1]))
        .replace(/^(NGC|IC|PGC|UGC|HCG)0*(\d+)/, '$1$2')
        .replace(/^ESO0*(\d+)-0*(\d+)$/, 'ESO$1_$2')
        .replace(/ /g, '_'),
      m = r.M && +r.M,
      id = neat === 'ESO56_115' ? 'LMC' : neat === 'NGC292' ? 'SMC' : m ? 'M' + m : neat === 'HCG92' ? 'HCG92' : neat,
      k = KNOWN[id] || {},
      { t, bar } = typeOf(r.Hubble),
      f = cf3.get(pgc) || {},
      z = k.z || (r.Redshift === '' ? NaN : +r.Redshift),
      catalogue = neat
        .replace(/^(NGC|IC|PGC|UGC|HCG)/, '$1 ')
        .replace(/^ESO(\d+)_/, 'ESO $1-')
        .replace(/_/g, ' '),
      names = r['Common names'] ? r['Common names'].split(',').map(s => s.replace(/^the /, '')) : [];
    let [d, how] = distance(pgc, z, ra, dec);
    // nothing unknown is closer than 2 Mpc: a small redshift means motion there, not distance. Towards Virgo it means the cluster
    if (how === 'z' && !(d > 2)) d = Math.hypot((ra - 187.7) * 0.98, dec - 12.4) < 8 ? 16.5 : NaN;
    if (k.d) [d, how] = [k.d, k.how || 'm'];
    if (IN[id]) [d, how] = cluster(id);
    if (!Number.isFinite(d) && r.Type !== 'G') {
      waiting.push([id, r, k, ra, dec, catalogue, names]);
      return;
    }
    if (!Number.isFinite(d)) return;
    const a = +r.MajAx || 1,
      b = +r.MinAx || a * 0.7,
      ab = f.ab || 0,
      v = r['V-Mag'] !== '' ? +r['V-Mag'] - ab * 0.76 : r['B-Mag'] !== '' ? +r['B-Mag'] - ab - 0.7 : f.b ? f.b - ab - 0.7 : NaN,
      dl10 = 5 * Math.log10(d * (1 + Math.max(0, z || 0))) + 25,
      rad = ((a / 2 / 60) * RAD * d * 1000) / (1 + Math.max(0, z || 0)),
      type = k.t ?? t ?? f.t ?? null;
    // without a measured brightness: what is usual for its size
    const mv = Number.isFinite(v) ? v - dl10 : -20.6 - 5 * Math.log10(rad / 12) * 0.9;
    add({
      id,
      pgc,
      name: k.name || names[0] || (m ? 'M' + m : catalogue),
      also: [...new Set([...(k.also || []), ...(m ? ['M' + m] : []), catalogue, ...names])],
      ra,
      dec,
      d,
      how,
      z,
      mv: Math.max(-24.5, Math.min(-6, mv)),
      c: colourOf(type),
      r: k.r || Math.max(0.2, Math.min(200, rad)),
      ba: Math.min(1, b / a),
      pa: k.pa ?? (r.PosAng === '' ? null : +r.PosAng),
      inc: k.inc,
      t: type,
      bar,
      k: r.Type === 'G' ? undefined : r.Type === 'GPair' ? 'merger' : 'group',
    });
  };
  csv(join(dl, 'ngc/NGC.csv'), ngc, ';');
  csv(join(dl, 'ngc/addendum.csv'), ngc, ';');
  for (const [id, , k, ra, dec, catalogue, names] of waiting) {
    const parts = [id + 'A', id + 'B', id + 'C'].map(x => list.get(x)).filter(Boolean);
    if (!parts.length) continue;
    const a = parts.reduce((x, y) => (x.mv < y.mv ? x : y));
    // the parts of a pair stand side by side: what their speeds differ by is their dance, not distance
    for (const p of parts) if (p.how === 'z') p.d = a.d;
    pairs.push(parts.map(p => p.id));
    add({
      ...a,
      id,
      pgc: null,
      name: k.name || names[0] || catalogue,
      also: [...new Set([...(k.also || []), catalogue, ...names])],
      ra,
      dec,
      r: k.r || Math.max(...parts.map(p => p.r)) * 1.6,
      k: 'pair',
    });
  }
  // other catalogue numbers of the same galaxy
  for (const [n, a, b, m] of same) {
    const g = list.get(m ? 'M' + +m : a ? 'NGC' + +a : 'IC' + +b) || list.get('NGC' + +a) || list.get('IC' + +b);
    if (g) g.also.push(n.replace(/^(NGC|IC)0*/, '$1 '));
  }
  // dwarf galaxies around us, with measured distances. The same galaxy is found by its place: names are written in too many ways
  const odd = [],
    old3 = [...list.values()].filter(g => g.k !== 'pair' && g.k !== 'group').map(g => [unit(g.ra, g.dec), g]),
    there = (ra, dec) => {
      const u = unit(ra, dec);
      let best = null,
        off = 1;
      for (const [v, g] of old3) {
        const a = Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])) / RAD,
          x = a / Math.max(2 / 60, ((g.r / 1000 / g.d) * 0.5) / RAD);
        if (x < off) [best, off] = [g, x];
      }
      return best;
    };
  csv(join(dl, 'lv/comb_all.csv'), r => {
    if (!r.table.startsWith('dwarf') || r.confirmed_real === '0' || !r.distance) return;
    const old = there(+r.ra, +r.dec),
      d = +r.distance / 1000,
      host = r.host || '';
    // now and then a far galaxy stands where a dwarf is looked for, or a rough distance is far from what the redshift says
    const byZ = old?.z > 0.002 && fromRedshift(old.z, old.ra, old.dec);
    if (byZ > 12 && byZ > 2 * d) {
      odd.push(`${old.id} is not taken as ${r.name} at ${sig(d)}: its redshift says ${sig(byZ)}`);
      return;
    }
    if (old) {
      if (!KNOWN[old.id]?.d) {
        // the size on the sky stays, the size in space follows the better distance
        old.r *= d / old.d;
        old.mv -= 5 * Math.log10(d / old.d);
        old.d = d;
        old.how = 'm';
      }
      old.host = host;
      if (!old.also.includes(r.name) && !/^(NGC|IC)/.test(r.name)) old.also.push(r.name);
      return;
    }
    const half = (+r.rhalf || 0.3) * (1 / 60) * RAD * d * 1000,
      mv = +r.M_V || -9,
      round = +r.ellipticity || 0.3,
      gas = +r.mass_HI > 5.3;
    // "Draco" and "Carina" are constellations: the small galaxies in them need a name of their own
    const [name, also] =
      DWARFS[r.name] ||
      (SKY.has(r.name) ? [r.name + ' Dwarf Galaxy', [r.name + ' Dwarf', r.name + ' Dwarf Spheroidal']] : [r.name, []]);
    add({
      id: r.name.replace(/[\s]+/g, ''),
      name,
      also: [...also, r.key.replace(/_/g, ' ')],
      ra: +r.ra,
      dec: +r.dec,
      d,
      how: 'm',
      z: r.vlos_systemic ? +r.vlos_systemic / 299792.458 : NaN,
      mv,
      c: gas ? 0.35 : 0.65,
      r: Math.max(0.03, half * 2.2),
      ba: 1 - round,
      pa: r.position_angle ? +r.position_angle : null,
      t: gas ? 10 : -4,
      bar: 0,
      host,
    });
  });
  list.delete('NGC4039'); // a part of the Antennae, which are one thing here
  for (const [id, k] of Object.entries(KNOWN)) {
    const g = list.get(id);
    if (g) {
      // where the middle is given by hand, it and the lie on the sky belong to a photograph
      if (k.ra && k.inc === 0) for (const x of ['ra', 'dec', 'ba', 'inc', 'pa']) g[x] = k[x] ?? g[x];
      continue;
    }
    if (!k.ra) {
      console.log('not in a catalogue:', id);
      continue;
    }
    add({
      id,
      name: k.name,
      also: k.also,
      ra: k.ra,
      dec: k.dec,
      d: k.d ?? fromRedshift(k.z, k.ra, k.dec),
      how: 'z',
      z: k.z,
      mv: k.mv,
      c: k.c ?? colourOf(k.t),
      r: k.r,
      ba: k.ba ?? Math.cos((k.inc || 0) * RAD),
      pa: k.pa ?? null,
      inc: k.inc,
      t: k.t,
      bar: k.bar || 0,
    });
  }
  const all = [...list.values()].sort((a, b) => a.mv - 5 * Math.log10(b.d / a.d) - b.mv || 0);
  for (const g of all)
    if (g.z > 0.002 && g.k !== 'pair') {
      const byZ = fromRedshift(g.z, g.ra, g.dec);
      if (byZ > 12 && Math.max(byZ / g.d, g.d / byZ) > 2)
        odd.push(`${g.id} stands at ${sig(g.d)} (${g.how}), its redshift says ${sig(byZ)}`);
    }
  console.log(odd.length ? 'Distance and redshift do not fit:\n  ' + odd.join('\n  ') : 'every distance fits its redshift');
  for (const g of all) g.m = g.mv + 5 * Math.log10(g.d * (1 + (g.z || 0))) + 25;
  all.sort((a, b) => a.m - b.m);
  depth(all);
  // what belongs together stays together, and a giant in the middle of its cluster there
  for (const id in IN) if (list.get(id)) list.get(id).deep = 0;
  for (const ids of pairs) {
    const [a, ...b] = ids.map(id => list.get(id)).filter(Boolean);
    for (const g of b) g.deep = (a.deep || 0) + a.d - g.d;
  }
  const near = { N: 1, W: 2, S: 3, E: 4 },
    called = new Map();
  for (const g of all) called.set(g.name, (called.get(g.name) || 0) + 1);
  /** Two that share one name, such as the Butterfly Galaxies, are told apart by their numbers. */
  const title = g =>
      g.name && g.name !== g.id && called.get(g.name) > 1 ? `${g.name} (${g.id.replace(/^(NGC|IC)/, '$1 ')})` : g.name,
    // a list of the nearest ones writes their names small: "ngc 1569"
    plain = (g, n) => n !== n.toLowerCase() || ![g.name, g.id, ...g.also].some(x => x !== n && x?.toLowerCase() === n);
  save(
    'core/galaxies.json.gz',
    JSON.stringify({
      // columns of a galaxy; texts of the hand-made ones by id
      fields: [
        'id',
        'name',
        'also',
        'ra',
        'dec',
        'd',
        'how',
        'z',
        'mv',
        'c',
        'r',
        'ba',
        'pa',
        't',
        'bar',
        'inc',
        'near',
        'pgc',
        'kind',
        'deep', // Mpc: how far it is drawn behind its measured distance, see depth()
      ],
      list: all.map(g => {
        const also = [...new Set(g.also)].filter(n => n !== g.name && n !== g.id && plain(g, n));
        return [
          g.id,
          g.name === g.id ? 0 : title(g),
          also.length ? also : 0,
          fix(g.ra, 4),
          fix(g.dec, 4),
          sig(g.d, 5),
          g.how,
          fix(g.z, 5),
          fix(g.mv, 1),
          fix(g.c),
          sig(g.r, 3),
          fix(g.ba),
          g.pa == null ? null : Math.round(g.pa),
          g.t,
          g.bar,
          g.inc ?? null,
          near[KNOWN[g.id]?.near] || 0,
          g.pgc || 0,
          g.k || 0,
          fix(g.deep || 0),
        ];
      }),
      known: Object.fromEntries(
        Object.entries(KNOWN).map(([id, k]) => [
          id,
          { rank: k.rank, text: k.text, cw: k.cw, kind: k.kind, what: k.what, alone: k.alone },
        ]),
      ),
    }),
  );
  console.log(all.length, 'galaxies with a name;', all.filter(g => g.how !== 'z').length, 'with a measured distance');
  for (const id of [
    'M31',
    'LMC',
    'M87',
    'NGC4889',
    'NGC5128',
    'M51',
    'IC1101',
    'NGC1300',
    'NGC1275',
    'AndromedaI',
    'WLM',
    'M102',
    'M91',
    'HCG92',
    'NGC4676',
    'ESO97_13',
  ]) {
    const g = list.get(id);
    console.log(
      id,
      g ? `${g.name} d ${sig(g.d)} ${g.how} mv ${fix(g.mv, 1)} r ${sig(g.r, 3)} t ${g.t} ${g.also.slice(0, 4)}` : 'MISSING',
    );
  }
  return all;
}

/**
 * Depth for the groups among the galaxies with names. Many distances are those of a whole group, which would make it a flat sheet, and in
 * redshift a cluster is a needle. Each group becomes about as deep as it is wide on the sky; who stands where in it is chance.
 */
function depth(all) {
  let made = 0;
  const by = [...all].sort((a, b) => a.d - b.d);
  by.forEach((g, i) => {
    if (g.d < 3 || g.d > 400 || (g.how !== 'g' && g.how !== 'z')) return;
    const span = g.how === 'g' || g.d === 16.5 ? 0.05 * g.d : 25,
      l = [];
    for (const way of [-1, 1])
      for (let j = i + (way < 0 ? 0 : 1); by[j] && Math.abs(by[j].d - g.d) <= span; j += way) {
        const o = by[j],
          y = (o.dec - g.dec) * RAD * g.d,
          x = (((o.ra - g.ra + 540) % 360) - 180) * Math.cos(g.dec * RAD) * RAD * g.d;
        if (Math.hypot(x, y) < 2.2) l.push([x, y, o.d]);
      }
    if (l.length < (span === 25 ? 8 : 3)) return;
    const n = l.length,
      mean = k => l.reduce((s, v) => s + v[k], 0) / n,
      m = [mean(0), mean(1), l.map(v => v[2]).sort((a, b) => a - b)[n >> 1]],
      wide = Math.sqrt(l.reduce((s, v) => s + (v[0] - m[0]) ** 2 + (v[1] - m[1]) ** 2, 0) / n / 2),
      far = Math.sqrt(l.reduce((s, v) => s + (v[2] - m[2]) ** 2, 0) / n);
    let seed = 7;
    for (const c of g.id) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0;
    if (far < wide)
      g.deep = wide * 1.73 * (chance(seed) + chance(seed + 1) + chance(seed + 2) + chance(seed + 3) - 2) + (m[2] - g.d) * 0.5;
    else g.deep = m[2] + (g.d - m[2]) * (wide / far) - g.d;
    made++;
  });
  console.log(made, 'galaxies with names got their depth in a group');
}

/* ---- all galaxies of the surveys ---- */
/** The same number between 0 and 1 for the same number. */
const chance = n => {
  let t = (n * 1597334677 + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** A growing table of numbers: one array for each column. */
function sheet(cols, room = 1 << 20) {
  const t = { n: 0 };
  for (const c of cols) t[c] = new Float32Array(room);
  t.ra = new Float64Array(room);
  t.dec = new Float64Array(room);
  t.add = o => {
    if (t.n === t.ra.length)
      for (const k in t)
        if (ArrayBuffer.isView(t[k])) {
          const b = new t[k].constructor(t.n * 2);
          b.set(t[k]);
          t[k] = b;
        }
    for (const k in o) t[k][t.n] = o[k];
    return t.n++;
  };
  return t;
}
/** Finds what lies close by on the sky: put(ra, dec, i) and near(ra, dec, seconds of arc, f(i, distance)). */
function skyIndex(cell) {
  const m = new Map(),
    c = cell / 3600,
    key = (x, y) => y * 4194304 + x,
    y0 = dec => Math.floor((dec + 90) / c),
    w = y => Math.max(1, Math.floor((360 * Math.cos(Math.min(89.9, Math.abs((y + 0.5) * c - 90)) * RAD)) / c));
  return {
    put(ra, dec, i) {
      const y = y0(dec),
        k = key(Math.floor((ra / 360) * w(y)), y),
        old = m.get(k);
      if (old === undefined) m.set(k, i);
      else if (Array.isArray(old)) old.push(i);
      else m.set(k, [old, i]);
    },
    near(ra, dec, f) {
      const y = y0(dec);
      for (let j = y - 1; j <= y + 1; j++) {
        const n = w(j),
          x = Math.floor((ra / 360) * n);
        for (let k = x - 1; k <= x + 1; k++) {
          const got = m.get(key((k + n) % n, j));
          if (got === undefined) continue;
          if (Array.isArray(got)) for (const g of got) f(g);
          else f(got);
        }
      }
    },
  };
}
const apart = (ra, dec, ra2, dec2) => Math.hypot((((ra - ra2 + 540) % 360) - 180) * Math.cos(dec * RAD), dec - dec2) * 3600;

let every = null;
/** Every galaxy that is used, without doubles: { n, ra, dec, z, d (Mpc today), mv, c, r (kpc), ba, pa, t }. */
function gather() {
  if (every) return every;
  const T = sheet(['z', 'd', 'mv', 'c', 'r', 'ba', 'pa', 't', 'src']),
    index = skyIndex(12),
    known = skyIndex(600),
    big = [],
    count = {};
  // galaxies that are in the list with names already
  const list = JSON.parse(gunzipSync(readFileSync(join(root, 'core/galaxies.json.gz')))),
    F = Object.fromEntries(list.fields.map((f, i) => [f, i])),
    names = new Set();
  for (const g of list.list) {
    if (g[F.pgc]) names.add(g[F.pgc]);
    const k = { ra: g[F.ra], dec: g[F.dec], a: (g[F.r] / 1000 / g[F.d] / RAD) * 3600 };
    if (k.a > 500) big.push(k);
    else known.put(k.ra, k.dec, k);
  }
  const taken = (ra, dec) => {
    let yes = false;
    known.near(ra, dec, k => (yes ||= apart(ra, dec, k.ra, k.dec) < Math.max(8, k.a * 0.6)));
    for (const k of big) if (Math.abs(dec - k.dec) * 3600 < k.a) yes ||= apart(ra, dec, k.ra, k.dec) < k.a * 0.6;
    return yes;
  };
  const add = (src, ra, dec, z, o) => {
    count[src] ??= [0, 0];
    count[src][0]++;
    let same = false;
    index.near(ra, dec, i => {
      if (!same && apart(ra, dec, T.ra[i], T.dec[i]) < (z < 0.03 ? 10 : 4) && Math.abs(T.z[i] - z) < 0.003) same = true;
    });
    if (same || (z < 0.06 && taken(ra, dec))) return;
    count[src][1]++;
    index.put(ra, dec, T.add({ ra, dec, z, ...o }));
  };
  /** Size in kpc that goes with a brightness (Shen and others 2003, roughly), a little different for each. */
  const sizeFor = (mv, c, n) => {
    return 13 * 10 ** (-0.2 * (mv + 21) * (c > 0.68 ? 1.1 : 0.85) + (chance(n) - 0.5) * 0.3);
  };
  /* closest first: galaxies with numbers of the Principal Galaxies Catalogue, for the whole sky */
  const shape = new Map();
  for (const f of files(join(dl, 'vz'), 'pgc'))
    tsv(f, r => {
      if (r.logD25 || r.MType)
        shape.set(+r.PGC, [+r.logD25 || 0, r.logR25 === '' ? -1 : 10 ** -r.logR25, r.PA === '' ? -1 : +r.PA, typeOf(r.MType)]);
    });
  const nearby = (src, pgc, ra, dec, z, B, K) => {
    if (names.has(pgc)) return;
    const [d] = distance(pgc, z, ra, dec);
    if (!(d > 2) || d > 3000) return;
    const dm = 5 * Math.log10(d * (1 + z)) + 25,
      s = shape.get(pgc),
      c = B && K ? Math.max(0.25, Math.min(0.85, 0.36 + (B - K - 2.7) * 0.3)) : s ? colourOf(s[3].t) : 0.6,
      mv = B ? B - 0.72 - dm : K ? K + 2.9 - dm : -19;
    if (mv > -9 || mv < -25.5) return;
    const r = s?.[0] ? ((10 ** s[0] / 10 / 2 / 60) * RAD * d * 1000) / (1 + z) : sizeFor(mv, c, ra * 1e5);
    add(src, ra, dec, z, {
      d,
      mv,
      c,
      r: Math.min(r, 90),
      ba: s?.[1] ?? -1,
      pa: s?.[2] ?? -1,
      t: s?.[3].t == null ? -99 : s[3].t + (s[3].bar ? 100 : 0),
      src: 1,
    });
  };
  for (const f of files(join(dl, 'vz'), 'glade'))
    tsv(f, r => nearby('GLADE+', +r.PGC || 0, +r.RAJ2000, +r.DEJ2000, +r.zhelio, +r.Bmag || 0, +r.Kmag || 0));
  tsv(join(dl, 'vz/tmrs.tsv'), r => +r.cz > 0 && nearby('2MRS', 0, +r.RAJ2000, +r.DEJ2000, +r.cz / 299792.458, 0, +r.Ktmag));
  tsv(join(dl, 'vz/sixdf.tsv'), r => {
    const cz = +r.cz;
    if (cz > 500 && +r.q_cz >= 3)
      nearby('6dFGS', 0, angle(r.RAJ2000, true), angle(r.DEJ2000), cz / 299792.458, +r.bJmag + 0.2 || 0, 0);
  });
  /* how many are kept further out: all close ones, further out mostly the bright ones */
  const keep = (z, mv, n) => {
    const p = z < 0.1 ? 1 : z < 0.2 ? 0.62 : z < 0.3 ? 0.2 : 0.17;
    return chance(n * 131.7) < p * 10 ** (-0.32 * (mv + (z < 0.2 ? 20.6 : 21.7)));
  };
  /** From apparent brightness in green and red light. */
  const light = (z, g, r, d) => {
    const seen = g - r,
      // the redshift moves blue light out of the green filter: back to what the galaxy itself sends out
      c = Math.max(0.15, Math.min(0.9, seen - (seen > 0.6 + 1.5 * z ? 2.4 : 1.1) * z)),
      kr = (c > 0.6 ? 1.05 : 0.6) * z;
    return [r - 5 * Math.log10(d * (1 + z)) - 25 - kr + 0.2, c];
  };
  for (const f of files(join(dl, 'sdss'), 'g')) {
    const lines = readFileSync(f, 'latin1').split('\n');
    for (let i = 2; i < lines.length; i++) {
      const [ra, dec, z, g, r, ab, phi, r90, dev, eg, er] = lines[i].split(',').map(Number);
      if (!(z > 0.0025) || !(r > 8 && r < 24)) continue;
      const d = fromRedshift(z, ra, dec),
        [mv, c] = light(z, Math.min(g - eg, r - er + 2.4), r - er, d);
      if (mv > -11 || mv < -25 || !keep(z, mv, ra * 1e4 + dec)) continue;
      const kpc = ((Math.min(120, r90) / 3600) * RAD * d * 1000 * 1.45) / (1 + z),
        usual = sizeFor(mv, c, ra * 1e5);
      add('SDSS', ra, dec, z, {
        d,
        mv,
        c,
        r: z < 0.15 ? Math.max(usual * 0.45, Math.min(usual * 2.2, kpc)) : usual,
        ba: ab,
        pa: phi,
        t: c > 0.66 && dev > 0.8 ? -5 : -99,
        src: 2,
      });
    }
  }
  for (const f of ['BGS_ANY_NGC', 'BGS_ANY_SGC'])
    fits(join(dl, `desi/${f}.fits`), ['RA', 'DEC', 'Z', 'flux_g_dered', 'flux_r_dered'], (n, q) => {
      for (let i = 0; i < n; i++) {
        const z = q.Z(i),
          fr = q.flux_r_dered(i),
          fg = q.flux_g_dered(i),
          ra = q.RA(i),
          dec = q.DEC(i);
        if (!(z > 0.0025) || !(fr > 0) || !(fg > 0)) continue;
        const d = fromRedshift(z, ra, dec),
          r = 22.5 - 2.5 * Math.log10(fr),
          [mv, c] = light(z, 22.5 - 2.5 * Math.log10(fg), r, d);
        if (mv > -11 || mv < -25 || !keep(z, mv, ra * 1e4 + dec)) continue;
        add('DESI', ra, dec, z, { d, mv, c, r: sizeFor(mv, c, ra * 1e5), ba: -1, pa: -1, t: -99, src: 3 });
      }
    });
  for (const [f, p, src] of [
    ['LRG_NGC', 0.14, 4],
    ['LRG_SGC', 0.14, 4],
    ['QSO_NGC', 0.36, 5],
    ['QSO_SGC', 0.36, 5],
  ])
    fits(join(dl, `desi/${f}.fits`), ['RA', 'DEC', 'Z'], (n, q) => {
      for (let i = 0; i < n; i++) {
        const z = q.Z(i),
          ra = q.RA(i),
          dec = q.DEC(i),
          u = chance(ra * 1e4 + dec);
        if (u > p) continue;
        const v = u / p;
        add(
          f,
          ra,
          dec,
          z,
          src === 4
            ? { d: comoving(z), mv: -22.2 - v * 1.3, c: 0.8, r: 18 + v * 22, ba: -1, pa: -1, t: -5, src }
            : { d: comoving(z), mv: -24.5 - v * 1.4, c: 0.3, r: 12, ba: -1, pa: -1, t: 77, src },
        );
      }
    });
  console.log('read and kept:', JSON.stringify(count), T.n);
  round(T);
  return (every = T);
}
/**
 * In a cluster galaxies fall to and fro at a thousand kilometres a second, which their redshift shows as distance: every cluster would
 * be a needle that points at us. So groups are found (close on the sky, less close in depth) and made as deep as they are wide.
 */
function round(T) {
  const up = new Int32Array(T.n).map((_, i) => i),
    top = i => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    },
    STEP = 30;
  for (let from = 0; from < 1000; from += STEP) {
    const mid = from + STEP / 2,
      wide = mid < 150 ? 0.42 : mid < 450 ? 0.55 : 0.75, // Mpc
      cells = skyIndex((wide / Math.max(mid, 12) / RAD) * 3600),
      idx = [];
    for (let i = 0; i < T.n; i++) if (T.d[i] >= from - 5 && T.d[i] < from + STEP + 5 && T.src[i] < 4) idx.push(i);
    for (const i of idx) {
      cells.near(T.ra[i], T.dec[i], j => {
        const d = (T.d[i] + T.d[j]) / 2;
        if (Math.abs(T.d[i] - T.d[j]) < 6 && (apart(T.ra[i], T.dec[i], T.ra[j], T.dec[j]) / 3600) * RAD * d < wide) {
          const a = top(i),
            b = top(j);
          if (a !== b) up[a] = b;
        }
      });
      cells.put(T.ra[i], T.dec[i], i);
    }
  }
  const groups = new Map();
  for (let i = 0; i < T.n; i++) {
    const g = top(i);
    if (g !== i || groups.has(g)) (groups.get(g) || groups.set(g, []).get(g)).push(i);
    else if (up[i] === i) groups.set(i, [i]);
  }
  let made = 0;
  for (const [g, l] of groups) {
    if (!l.includes(g)) l.push(g);
    if (l.length < 4) continue;
    made++;
    const ds = l.map(i => T.d[i]).sort((a, b) => a - b),
      D = ds[ds.length >> 1],
      n = l.length,
      ra0 = T.ra[l[0]],
      x = l.map(i => (((T.ra[i] - ra0 + 540) % 360) - 180) * Math.cos(T.dec[i] * RAD) * RAD * D),
      y = l.map(i => T.dec[i] * RAD * D),
      mean = a => a.reduce((s, v) => s + v, 0) / n,
      mx = mean(x),
      my = mean(y),
      side = Math.sqrt((mean(x.map(v => (v - mx) ** 2)) + mean(y.map(v => (v - my) ** 2))) / 2),
      deep = Math.sqrt(mean(l.map(i => (T.d[i] - D) ** 2)));
    if (deep > side) for (const i of l) T.d[i] = D + (T.d[i] - D) * (side / deep) * (0.8 + 0.5 * chance(i));
  }
  console.log(made, 'groups made round');
}
/** Axis of a galaxy in space, its kind and flatness, from what is seen, or by chance where nothing is known. */
function lie(T, i) {
  const c = T.c[i],
    u = chance(i * 3 + 1),
    bar = T.t[i] > 90,
    t = T.t[i] === -99 ? null : bar ? T.t[i] - 100 : T.t[i],
    q = T.ba[i] > 0 ? Math.min(1, T.ba[i]) : -1;
  let kind =
    t != null
      ? kindOf(t, bar)
      : c > 0.68
        ? u < 0.5
          ? 0
          : u < 0.82
            ? 1
            : 2
        : T.mv[i] > -17.3
          ? u < 0.7
            ? 4
            : 2
          : u < 0.4
            ? 3
            : 2;
  if (T.src[i] === 5) kind = 5;
  if (kind === 0 && q > 0 && q < 0.45) kind = 1;
  const flat = kind === 0 ? 0.55 + 0.4 * u : kind === 1 ? 0.25 : kind === 4 ? 0.35 : 0.1;
  let n;
  if (q > 0 && T.pa[i] >= 0) {
    const cos2 = Math.max(0, Math.min(1, (q * q - flat * flat) / (1 - flat * flat))),
      inc = Math.acos(Math.sqrt(kind === 0 ? cos2 * 0.9 : cos2)) / RAD;
    n = axes(T.ra[i], T.dec[i], inc, T.pa[i], chance(i * 7) < 0.5 ? 1 : -1)[2];
  } else {
    const z = chance(i * 11 + 3) * 2 - 1,
      a = chance(i * 13 + 5) * Math.PI * 2;
    n = [Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z];
  }
  return [kind * 32 + Math.round(flat * 31), ...pack(n)];
}
/** Cuts galaxies into boxes of at most so many and writes them as files of about a megabyte. */
function boxes(T, list, most) {
  const X = new Float64Array(T.n * 3);
  for (const i of list) {
    const p = fromEq(unit(T.ra[i], T.dec[i]));
    for (let k = 0; k < 3; k++) X[i * 3 + k] = p[k] * T.d[i];
  }
  const out = [],
    cut = idx => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const i of idx)
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], X[i * 3 + k]);
          hi[k] = Math.max(hi[k], X[i * 3 + k]);
        }
      const w = lo.map((v, k) => hi[k] - v),
        k = w.indexOf(Math.max(...w));
      if (idx.length > most) {
        idx.sort((a, b) => X[a * 3 + k] - X[b * 3 + k]);
        cut(idx.slice(0, idx.length >> 1));
        cut(idx.slice(idx.length >> 1));
      } else out.push({ idx, mid: lo.map((v, k) => (v + hi[k]) / 2), half: (Math.max(...w) / 2) * 1.0001 + 1e-6 });
    };
  cut(list);
  // the closest boxes come first
  out.sort((a, b) => Math.hypot(...a.mid) - a.half - Math.hypot(...b.mid) + b.half);
  for (const b of out) {
    // in a box the bright ones come first, so that a part of it is a fair picture from far
    b.idx.sort((a, c) => T.mv[a] + chance(a) * 1.5 - T.mv[c] - chance(c) * 1.5);
    const n = b.idx.length,
      p = new Int16Array(n * 3),
      q = new Uint8Array(n * 6);
    b.idx.forEach((i, j) => {
      for (let k = 0; k < 3; k++) p[k * n + j] = Math.round(((X[i * 3 + k] - b.mid[k]) / b.half) * 32767);
      [code.mag(T.mv[i]), code.colour(T.c[i]), code.size(T.r[i]), ...lie(T, i)].forEach((v, k) => (q[k * n + j] = v));
    });
    b.bytes = Buffer.concat([Buffer.from(p.buffer), Buffer.from(q.buffer)]);
  }
  return out;
}
/** File of boxes: 'GAL1', number of boxes; for each its middle and half its width (Mpc, four floats) and its number of galaxies; then their numbers. */
function pack1(list) {
  const h = Buffer.alloc(8 + list.length * 20);
  h.write('GAL1', 0, 'latin1');
  h.writeUInt32LE(list.length, 4);
  list.forEach((b, i) => {
    [...b.mid, b.half].forEach((v, k) => h.writeFloatLE(v, 8 + i * 20 + k * 4));
    h.writeUInt32LE(b.idx.length, 8 + i * 20 + 16);
  });
  return Buffer.concat([h, ...list.map(b => b.bytes)]);
}
function points() {
  const T = gather(),
    tiers = [[], [], [], []];
  for (let i = 0; i < T.n; i++) {
    const m = T.mv[i],
      d = T.d[i],
      u = chance(i * 17 + 9),
      wide = T.src[i] === 1; // whole sky, not one of the deep slices
    if (T.src[i] === 5) tiers[u < 0.3 ? 2 : 3].push(i);
    else if (T.src[i] === 4) tiers[u < 0.3 ? 2 : 3].push(i);
    else if (d < 420 && wide && (m < -21.2 || d < 45) && u < 0.62) tiers[0].push(i);
    else if (d < 100 || m < -21.7 || (d < 400 && u < 0.35)) tiers[u < 0.6 || d < 100 ? 1 : 2].push(i);
    else tiers[u < 0.45 ? 2 : 3].push(i);
  }
  console.log('steps:', tiers.map(t => t.length).join(' '));
  for (const f of readdirSync(join(root, 'galaxies'))) if (/^p\d/.test(f)) rmSync(join(root, 'galaxies', f));
  save('core/galaxies-near.bin.gz', pack1(boxes(T, tiers[0], 12000)));
  const index = [];
  for (let t = 1; t < 4; t++) {
    const all = boxes(T, tiers[t], 20000);
    for (let i = 0, k = 0; i < all.length; i += 8, k++) {
      const name = `galaxies/p${t}-${String(k).padStart(2, '0')}.bin.gz`,
        part = all.slice(i, i + 8);
      save(name, pack1(part));
      index.push([name, t, part.reduce((s, b) => s + b.idx.length, 0)]);
    }
  }
  writeFileSync(join(root, 'galaxies/index.json'), JSON.stringify(index));
  console.log(index.reduce((s, x) => s + x[2], 0) + tiers[0].length, 'galaxies in', index.length + 1, 'files');
}

/** Clusters, superclusters, voids: those by hand and the catalogues of clusters. */
function great() {
  const out = [],
    sky = [],
    d2 = (z, ra, dec) => fromRedshift(z, ra, dec),
    find = (ra, dec, z) =>
      sky.find(c => Math.abs(c.dec - dec) < 0.2 && apart(ra, dec, c.ra, c.dec) < 500 && Math.abs(c.z - z) < 0.012 + z * 0.05),
    add = c => (sky.push(c), out.push(c), c);
  for (const [id, name, also, kind, ra, dec, w, r, rank, text] of GREAT)
    if (kind !== 'lens' && kind !== 'early')
      add({
        id,
        name,
        also,
        kind,
        ra,
        dec,
        z: w.z ?? (w.d * H0) / 299792.458,
        d: w.d ?? d2(w.z, ra, dec),
        r,
        rank,
        text,
        how: w.d ? 1 : 0,
      });
  const abell = [];
  for (const f of ['abell', 'abells'])
    tsv(join(dl, `vz/${f}.tsv`), r =>
      abell.push({
        n: r.ACO.trim(),
        ra: angle(r['_RA.icrs'], true),
        dec: angle(r['_DE.icrs']),
        z: +r.z || 0,
        rich: +r.Count || 40,
      }),
    );
  const put = (name, ra, dec, z, mass, r) => {
    if (!(z > 0.003)) return;
    const a = abell.find(
        c => Math.abs(c.dec - dec) < 0.15 && apart(ra, dec, c.ra, c.dec) < 420 && (!c.z || Math.abs(c.z - z) < 0.02),
      ),
      old = find(ra, dec, z);
    if (a) a.used = 1;
    if (old) {
      for (const n of [name, a && 'Abell ' + a.n]) if (n && n !== old.name && !old.also.includes(n)) old.also.push(n);
      return;
    }
    add({
      id: a ? 'A' + a.n : name.replace(/\s+/g, ''),
      name: a ? 'Abell ' + a.n : name,
      also: a ? [name] : [],
      kind: 'galaxy-cluster',
      ra,
      dec,
      z,
      d: d2(z, ra, dec),
      r,
      rank: 8 + Math.min(20, mass * 2),
      mass,
    });
  };
  tsv(join(dl, 'vz/mcxc.tsv'), r =>
    put('MCXC ' + r.MCXC.trim(), angle(r.RAJ2000, true), angle(r.DEJ2000), +r.z, +r.M500 || 1, (+r.R500 || 0.8) * 1.5),
  );
  tsv(join(dl, 'vz/psz2.tsv'), r => {
    const ra = +r.RAJ2000,
      dec = +r.DEJ2000,
      z = +r.z,
      M = +r.MSZ || 3;
    if (z > 0)
      put(
        `PSZ2 J${String(Math.floor(ra / 15)).padStart(2, '0')}${(((ra / 15) % 1) * 60).toFixed(1).padStart(4, '0')}${dec < 0 ? '-' : '+'}${String(Math.floor(Math.abs(dec))).padStart(2, '0')}${String(Math.floor((Math.abs(dec) % 1) * 60)).padStart(2, '0')}`,
        ra,
        dec,
        z,
        M,
        0.75 * M ** (1 / 3) * 1.4,
      );
  });
  for (const a of abell)
    if (!a.used && a.z > 0.003 && !find(a.ra, a.dec, a.z))
      add({
        id: 'A' + a.n,
        name: 'Abell ' + a.n,
        also: [],
        kind: 'galaxy-cluster',
        ra: a.ra,
        dec: a.dec,
        z: a.z,
        d: d2(a.z, a.ra, a.dec),
        r: 1.6,
        rank: 8 + Math.min(12, a.rich / 15),
      });
  save(
    'core/galaxies-great.json.gz',
    JSON.stringify({
      fields: ['id', 'name', 'also', 'kind', 'ra', 'dec', 'd', 'z', 'r', 'rank', 'mass', 'how', 'text', 'long'],
      list: out.map(c => [
        c.id,
        c.name,
        c.also.length ? c.also : 0,
        c.kind,
        fix(c.ra, 3),
        fix(c.dec, 3),
        sig(c.d, 5),
        fix(c.z, 4),
        sig(c.r, 3),
        Math.round(c.rank),
        c.mass ? sig(c.mass, 2) : 0,
        c.how || 0,
        c.text || 0,
        ...(LENGTH[c.id] ? [LENGTH[c.id]] : []), // millions of light years from end to end, as published
      ]),
    }),
  );
  const n = {};
  for (const c of out) n[c.kind] = (n[c.kind] || 0) + 1;
  console.log(JSON.stringify(n), out.filter(c => /^Abell/.test(c.name)).length, 'from Abell');
}

/** Places of all galaxies on our axes in megaparsecs with their source (0 for those with names), for galaxies-web.py. */
function places() {
  const T = gather(),
    list = JSON.parse(gunzipSync(readFileSync(join(root, 'core/galaxies.json.gz')))),
    f = Object.fromEntries(list.fields.map((x, i) => [x, i])),
    // dwarfs are known only close to us and would make our own corner look crowded
    own = list.list.filter(g => !g[f.kind] && g[f.mv] < -17.5),
    out = new Float32Array((T.n + own.length) * 4);
  own.forEach((g, i) => out.set([...fromEq(unit(g[f.ra], g[f.dec])).map(v => v * g[f.d]), 0], i * 4));
  for (let i = 0; i < T.n; i++)
    out.set([...fromEq(unit(T.ra[i], T.dec[i])).map(v => v * T.d[i]), T.src[i]], (own.length + i) * 4);
  writeFileSync(join(dl, 'places.f32'), Buffer.from(out.buffer));
  console.log(out.length / 4, 'places');
}

const STEPS = { named, great, points, places };
for (const s of asked.length ? asked : Object.keys(STEPS)) await STEPS[s]();
