#!/usr/bin/env node
// Builds data/universe/galaxies/ and the first list in data/universe/core/ from catalogues that galaxies-fetch.mjs has fetched.
//   node scripts/universe/galaxies.mjs <folder with the catalogues> [step ...]
// Steps: named (galaxies with a name), points (all of them), web (threads between them), light (the oldest light), looks (maps of galaxies from photographs).
// The formats are described in docs/universe/galaxies.md.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { RAD, angle, comoving, csv, files, toCMB, tsv, unit } from './galaxies-read.mjs';
import { KNOWN } from './galaxies-known.mjs';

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
      z = r.Redshift === '' ? NaN : +r.Redshift,
      catalogue = neat
        .replace(/^(NGC|IC|PGC|UGC|HCG)/, '$1 ')
        .replace(/^ESO(\d+)_/, 'ESO $1-')
        .replace(/_/g, ' '),
      names = r['Common names'] ? r['Common names'].split(',').map(s => s.replace(/^the /, '')) : [];
    let [d, how] = distance(pgc, z, ra, dec);
    // nothing unknown is closer than 2 Mpc: a small redshift means motion there, not distance. Towards Virgo it means the cluster
    if (how === 'z' && !(d > 2)) d = Math.hypot((ra - 187.7) * 0.98, dec - 12.4) < 8 ? 16.5 : NaN;
    if (k.d) [d, how] = [k.d, k.how || 'm'];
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
  const old3 = [...list.values()].filter(g => g.k !== 'pair' && g.k !== 'group').map(g => [unit(g.ra, g.dec), g]),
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
    add({
      id: r.name.replace(/[\s]+/g, ''),
      name: r.name,
      also: [r.key.replace(/_/g, ' ')],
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
  for (const [id, k] of Object.entries(KNOWN)) {
    const g = list.get(id);
    if (g) continue;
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
      d: k.d,
      how: 'z',
      z: k.z,
      mv: k.mv,
      c: k.c ?? colourOf(k.t),
      r: k.r,
      ba: Math.cos((k.inc || 0) * RAD),
      pa: k.pa ?? null,
      inc: k.inc,
      t: k.t,
      bar: k.bar || 0,
    });
  }
  const all = [...list.values()].sort((a, b) => a.mv - 5 * Math.log10(b.d / a.d) - b.mv || 0);
  for (const g of all) g.m = g.mv + 5 * Math.log10(g.d * (1 + (g.z || 0))) + 25;
  all.sort((a, b) => a.m - b.m);
  const near = { N: 1, W: 2, S: 3, E: 4 };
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
      ],
      list: all.map(g => {
        const also = [...new Set(g.also)].filter(n => n !== g.name && n !== g.id);
        return [
          g.id,
          g.name === g.id ? 0 : g.name,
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
        ];
      }),
      known: Object.fromEntries(Object.entries(KNOWN).map(([id, k]) => [id, { rank: k.rank, text: k.text, cw: k.cw }])),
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

const STEPS = { named };
for (const s of asked.length ? asked : Object.keys(STEPS)) await STEPS[s]();
void files;
void readFileSync;
