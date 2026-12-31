#!/usr/bin/env node
// Builds the catalogues of nebulae and pulsars. Usage: node scripts/universe/milkyway.mjs <folder with the downloads>
// The folder holds psrcat.db and the tables named below (see docs/universe/milkyway.md for where they come from).
// The pictures of the Milky Way itself are made by milkyway-maps.py.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { LIST } from '../../js/universe/layers/nebulae-great.js';

const dir = process.argv[2],
  out = 'data/universe/core/',
  RAD = Math.PI / 180;
if (!dir) throw new Error('Which folder?');

const text = f => fs.readFileSync(path.join(dir, f), 'latin1');
/** Rows of a VizieR table (tab separated, with lines of units and dashes below the head). */
function table(f) {
  const l = text(f + '.tsv')
      .split('\n')
      .filter(x => x && x[0] !== '#'),
    head = l[0].split('\t').map(s => s.trim()),
    from = l.findIndex(x => /^-+(\t|$)/.test(x)) + 1;
  return l.slice(from).map(x => Object.fromEntries(x.split('\t').map((v, i) => [head[i], v.trim()])));
}
const num = s => (s === '' || s === undefined || isNaN(+s) ? null : +s),
  sexa = (s, k = 1) => {
    if (!s) return null;
    const m = s.trim().split(/[ :]+/),
      v = (Math.abs(+m[0]) + (+m[1] || 0) / 60 + (+m[2] || 0) / 3600) * k;
    return s.trim()[0] === '-' ? -v : v;
  };
/** Galactic to equatorial (2000), degrees. */
function eq(l, b) {
  const [ra0, de0, l0] = [192.85948 * RAD, 27.12825 * RAD, 122.93192 * RAD],
    d = Math.asin(Math.sin(de0) * Math.sin(b * RAD) + Math.cos(de0) * Math.cos(b * RAD) * Math.cos(l0 - l * RAD)),
    a = Math.atan2(
      Math.cos(b * RAD) * Math.sin(l0 - l * RAD),
      Math.cos(de0) * Math.sin(b * RAD) - Math.sin(de0) * Math.cos(b * RAD) * Math.cos(l0 - l * RAD),
    );
  return [((a + ra0) / RAD + 720) % 360, d / RAD];
}
const apart = (a, b) => {
  const s =
    Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2 +
    Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(s)))) / RAD;
};
const round = (x, n) => +x.toPrecision(n),
  LMC = [80.9, -69.76],
  SMC = [13.2, -72.8];

/* ---- nebulae: [id, name, other names, kind, ra, dec, parsecs, how the distance is known, radius in parsecs] ---- */

const KIND = { hii: 0, reflect: 1, dark: 2, remnant: 3, planetary: 4 },
  HOW = { measured: 0, guessed: 1 },
  all = [];
/** Adds one unless something of the same sort is already there. size: radius in degrees. */
function add(id, name, also, kind, at, pc, how, size, strict = 0.7) {
  if (!at.every(isFinite) || !(size > 0)) return false;
  for (const g of LIST) {
    const r = (Math.atan(g.r / g.d) / RAD) * 0.7,
      s = apart([g.ra, g.dec], at);
    if (
      g.id !== 'pillars' &&
      s < r * 0.6 &&
      size > r * 0.2 &&
      size < r * 4 &&
      !['barnards-loop', 'Sh2-264', 'vela-snr'].includes(g.id)
    )
      return false;
    if (g.id === id || g.also.includes(name) || g.also.some(a => also.includes(a))) return false;
  }
  for (const o of all)
    if ((o.kind === kind || (o.kind < 2 && kind < 2)) && Math.abs(o.at[1] - at[1]) < o.size + size) {
      const s = apart(o.at, at);
      if (s < Math.max(o.size, size) * strict && o.size < size * 5 && size < o.size * 5) {
        for (const n of [name, ...also]) if (n !== o.name && !o.also.includes(n) && o.also.length < 5) o.also.push(n);
        if (o.how === HOW.guessed && how === HOW.measured) Object.assign(o, { pc, how });
        return false;
      }
    }
  all.push({ id, name, also, kind, at, pc, how, size });
  return true;
}

// distances of H II regions: Foster & Brunt 2015, then the WISE catalogue (Anderson et al. 2014)
const far = new Map();
for (const r of table('foster')) {
  const n = r.HII.match(/Sh2-(\d+)/);
  if (n && num(r.r)) far.set(+n[1], num(r.r) * 1000);
}
const wise = table('wise').map(r => ({
  ...r,
  at: [num(r['_RA.icrs']), num(r['_DE.icrs'])],
  pc: num(r.Dist) ? num(r.Dist) * 1000 : null,
}));
for (const r of table('sharpless')) {
  const n = +r.Sh2,
    at = eq(num(r.GLon), num(r.GLat)),
    size = (num(r.Diam) || 2) / 120;
  let pc = far.get(n),
    how = HOW.measured;
  if (!pc) {
    const w = wise
      .filter(x => x.pc && apart(x.at, at) < Math.max(0.05, size * 0.6))
      .sort((a, b) => apart(a.at, at) - apart(b.at, at))[0];
    pc = w?.pc;
  }
  if (!pc) {
    pc = Math.min(3000, Math.max(300, 8 / Math.tan(size * RAD)));
    how = HOW.guessed;
  }
  add('Sh2-' + n, 'Sharpless ' + n, ['Sh2-' + n], KIND.hii, at, pc, how, size);
}

// OpenNGC: what belongs to our galaxy and to the Magellanic Clouds
const ngc = ['NGC.csv', 'addendum.csv'].flatMap(f => {
    const l = text(f).split('\n').filter(Boolean),
      head = l[0].split(';');
    return l.slice(1).map(x => Object.fromEntries(x.split(';').map((v, i) => [head[i], v.trim()])));
  }),
  spot = r => [sexa(r.RA, 15), sexa(r.Dec)],
  hosts = ngc.filter(r => r.Type === 'G' && num(r.MajAx) > 6).map(r => [spot(r), num(r.MajAx) / 120]),
  SORT = { HII: 'hii', EmN: 'hii', Neb: 'hii', 'Cl+N': 'hii', RfN: 'reflect', SNR: 'remnant', DrkN: 'dark', PN: 'planetary' };
const planets = [];
for (const r of ngc) {
  const sort = SORT[r.Type];
  if (!sort) continue;
  const at = spot(r),
    m = r.Name.match(/^([A-Z]+)0*(\d+)(.*)$/),
    id = r.M ? 'M' + +r.M : m ? m[1] + m[2] + m[3].trim() : r.Name.replace(/\s/g, ''),
    name = r.M ? 'Messier ' + +r.M : m ? `${m[1]} ${m[2]}${m[3]}` : r.Name,
    nice = (r['Common names'] || '').split(',').map(s => s.trim()).filter(Boolean), // prettier-ignore
    also = [...nice, ...(r.M ? ['M' + +r.M, name] : []), m ? `${m[1]} ${m[2]}${m[3]}` : r.Name].filter(
      (x, i, a) => x && a.indexOf(x) === i,
    ),
    size = (num(r.MajAx) || 2) / 120,
    inLMC = apart(at, LMC) < 6,
    inSMC = apart(at, SMC) < 3;
  if (!inLMC && !inSMC && hosts.some(([p, s]) => apart(p, at) < s * 1.2)) continue; // a cloud in another galaxy
  const call = nice[0] ? nice[0].replace(/\bNeb\b\.?/, 'Nebula') : name;
  if (sort === 'planetary') {
    planets.push({ at, name: call, also, id });
    continue;
  }
  const pc = inLMC ? 49590 : inSMC ? 62440 : Math.min(3000, Math.max(200, (sort === 'hii' ? 6 : 1.2) / Math.tan(size * RAD)));
  add(id, call, also.filter(a => a !== call), KIND[sort], at, pc, inLMC || inSMC ? HOW.measured : HOW.guessed, size); // prettier-ignore
}

// reflection nebulae: van den Bergh 1966, distance from the light and the kind of their star
const TYPES = {
  O: -5,
  B0: -4,
  B1: -3.2,
  B2: -2.4,
  B3: -1.6,
  B4: -1.4,
  B5: -1.2,
  B6: -0.9,
  B7: -0.6,
  B8: -0.2,
  B9: 0.2,
  A: 1.2,
  F: 3,
  G: 4.5,
  K: 0.5,
  M: -0.5,
};
for (const r of table('vdb')) {
  const t = r.SpType || 'B9',
    v = num(r.Vmag),
    abs = (TYPES[t.slice(0, 2)] ?? TYPES[t[0]] ?? 0) - (/I[ab]|Ib/.test(t) ? 4 : /III/.test(t) ? 1 : 0),
    dim = { Str: 2.4, Mod: 1.5, Wea: 0.8 }[(r.Absorb || '').slice(0, 3)] ?? 1.5;
  if (v === null) continue;
  const pc = Math.min(2500, Math.max(90, 10 ** ((v - abs - dim) / 5 + 1)));
  add(
    'vdB' + r.VdB,
    'vdB ' + r.VdB,
    r.HD ? ['HD ' + r.HD] : [],
    KIND.reflect,
    [num(r._RA), num(r._DE)],
    pc,
    HOW.guessed,
    Math.max(num(r.BRadMax) || 0, num(r.RRadMax) || 0, 1) / 60,
  );
}

// what exploded stars leave: Green's catalogue, distances collected by Ranasinghe & Leahy 2022
const known = new Map(table('snrdist').map(r => [r.SNR.replace(/^G/, '').replace(/\s/g, ''), num(r.Dist) || num(r.Distl1)]));
for (const r of table('green')) {
  const [, l, b] = r.SNR.match(/G([\d.]+)([+-][\d.]+)/),
    key = +l + '.0'.slice(String(+l).includes('.') ? 2 : 0) + b[0] + +b.slice(1) + '.0'.slice(String(+b.slice(1)).includes('.') ? 2 : 0),
    size = Math.sqrt(num(r.MajDiam) * (num(r.MinDiam) || num(r.MajDiam))) / 120,
    kpc = known.get(key),
    pc = kpc ? kpc * 1000 : Math.min(14000, Math.max(800, 13 / Math.tan(size * RAD))),
    names = r.Names.split(/,|;/).map(s => s.trim().replace(/^\(|\)$/g, '')).filter(Boolean); // prettier-ignore
  add(
    'SNR' + r.SNR,
    names[0] || 'Remnant ' + r.SNR,
    [r.SNR, ...names.slice(1)],
    KIND.remnant,
    [sexa(r.RAJ2000, 15), sexa(r.DEJ2000)],
    pc,
    kpc ? HOW.measured : HOW.guessed,
    size,
  );
}

// shed skins of dying stars: Chornay & Walton 2021 with distances from Gaia
for (const r of table('chornay')) {
  const at = [num(r.pnRAdeg), num(r.pnDEdeg)],
    size = Math.max(1.5, num(r.pnRad) || 4) / 3600,
    own = planets.find(p => apart(p.at, at) < 0.02);
  if (own) own.done = true;
  // the brightest 95 of 100 are between 0.05 and 0.6 parsecs in radius
  const got = num(r.rcomb),
    pc = got || Math.min(8200, Math.max(500, 0.16 / Math.tan(size * RAD))),
    name = own?.name || r.Name.replace(/\s+/g, ' '),
    also = [...(own?.also || []), r.Name.replace(/\s+/g, ' '), 'PN G' + r.PNG].filter(
      (x, i, a) => x !== name && a.indexOf(x) === i,
    );
  add(own?.id || 'PNG' + r.PNG, name, also, KIND.planetary, at, pc, got ? HOW.measured : HOW.guessed, size, 0.4);
}

// dark clouds: Barnard. Most belong to the clouds within a kiloparsec
const near = table('zucker').map(r => [eq(num(r.GLON), num(r.GLAT)), num(r.d50)]);
for (const r of table('barnard')) {
  const at = [sexa(r['_RA.icrs'], 15), sexa(r['_DE.icrs'])],
    size = (num(r.Diam) || 5) / 120,
    z = near.map(([p, d]) => [apart(p, at), d]).sort((a, b) => a[0] - b[0])[0];
  add('B' + r.Barn, 'Barnard ' + r.Barn, [], KIND.dark, at, z[0] < 4 ? z[1] : 500, z[0] < 2 ? HOW.measured : HOW.guessed, size);
}

// all other H II regions with a distance: they draw the arms of the galaxy
for (const r of wise)
  if (r.pc && num(r.Rad)) {
    const n = 'HII ' + r.WISE;
    add(r.WISE.replace('G', 'HII'), n, (r.HIIName || '').split(';').map(s => s.trim()).filter(s => s && s.length < 24).slice(0, 2), KIND.hii, r.at, r.pc, HOW.measured, num(r.Rad) / 3600, 0.5); // prettier-ignore
  }

const rows = all
  .map(o => [
    o.id,
    o.name,
    o.also,
    o.kind,
    round(o.at[0], 7),
    round(o.at[1], 7),
    round(o.pc, 4),
    o.how,
    round(Math.tan(o.size * RAD) * o.pc, 3),
  ])
  .filter(r => r[8] < 400);
const seen = new Set(),
  list = rows.filter(r => !seen.has(r[0]) && seen.add(r[0]));
fs.writeFileSync(out + 'milkyway-nebulae.json.gz', gzipSync(JSON.stringify({ kinds: Object.keys(KIND), list }), { level: 9 }));
const by = {};
for (const r of list) by[Object.keys(KIND)[r[3]]] = (by[Object.keys(KIND)[r[3]]] || 0) + 1;
console.log(
  list.length,
  'nebulae',
  by,
  'with a guessed distance:',
  list.filter(r => r[7]).length,
  'radius up to',
  Math.max(...list.map(r => r[8])),
);

/* ---- pulsars: [name, other names, ra, dec, parsecs, how, period in seconds, slowing, bits (1: has a partner, 2: magnetar, 4: in the Magellanic Clouds, 8: in a globular cluster), place] ---- */

const pulsars = [];
for (const block of text('psrcat.db').split(/^@-+.*$/m)) {
  const v = {};
  for (const l of block.split('\n')) {
    if (!l || l[0] === '#') continue;
    const m = l.match(/^(\S+)\s+(\S+)/);
    if (m && !(m[1] in v)) v[m[1]] = m[2];
  }
  if (!v.PSRJ) continue;
  let at = v.RAJ && v.DECJ ? [sexa(v.RAJ, 15), sexa(v.DECJ)] : null;
  if (!at && v.ELONG && v.ELAT) {
    const e = 23.4392911 * RAD,
      [l, b] = [+v.ELONG * RAD, +v.ELAT * RAD],
      d = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l)),
      a = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
    at = [(a / RAD + 360) % 360, d / RAD];
  }
  const p = v.P0 ? +v.P0 : v.F0 ? 1 / +v.F0 : null,
    slow = v.P1 ? +v.P1 : v.F1 && p ? -v.F1 * p * p : null,
    mc = /LMC/.test(v.ASSOC || '') ? 49.59 : /SMC/.test(v.ASSOC || '') ? 62.44 : 0,
    px = v.PX ? +v.PX : 0,
    kpc =
      mc ||
      num(v.DIST_A) ||
      (px > 0.4 ? 1 / px : 0) ||
      (v.DIST_AMN && v.DIST_AMX ? (+v.DIST_AMN + +v.DIST_AMX) / 2 : 0) ||
      num(v.DIST_DM) ||
      num(v.DIST_DM1);
  if (!at || !p || !kpc) continue;
  const place = (v.ASSOC || '').match(/(?:GC|SNR|OPT):([^[,(]+)/)?.[1] || '';
  pulsars.push([
    'PSR ' + v.PSRJ, v.PSRB ? ['PSR ' + v.PSRB] : [], round(at[0], 8), round(at[1], 8), round(kpc * 1000, 4), mc || v.DIST_A || px > 0.4 ? 0 : 1,
    round(p, 7), slow ? round(slow, 3) : 0, (v.BINARY || v.PB ? 1 : 0) | (/AXP|SGR|MAGNETAR/i.test(v.TYPE || '') ? 2 : 0) | (mc ? 4 : 0) | (/GC:/.test(v.ASSOC || '') ? 8 : 0), place,
  ]); // prettier-ignore
}
// magnetars that are not in that catalogue: Olausen & Kaspi 2014
for (const r of table('magnetar')) {
  if (!num(r.Per) || !r.RAJ2000) continue;
  const at = [sexa(r.RAJ2000, 15), sexa(r.DEJ2000)],
    old = pulsars.find(p => apart([p[2], p[3]], at) < 0.01),
    kpc = num(r.Dist) || 8;
  if (old) {
    old[8] |= 2;
    if (!old[1].includes(r.Name)) old[1].push(r.Name);
    if (num(r.Dist)) [old[4], old[5]] = [kpc * 1000, 0];
  } else
    pulsars.push([
      r.Name,
      [],
      round(at[0], 8),
      round(at[1], 8),
      kpc * 1000,
      num(r.Dist) ? 0 : 1,
      num(r.Per),
      num(r.Pdot) ? num(r.Pdot) * 1e-11 : 0,
      2 | (kpc > 45 ? 4 : 0),
      '',
    ]);
}
fs.writeFileSync(out + 'milkyway-pulsars.json.gz', gzipSync(JSON.stringify(pulsars), { level: 9 }));
console.log(
  pulsars.length,
  'pulsars',
  pulsars.filter(p => p[8] & 2).length,
  'magnetars',
  pulsars.filter(p => p[8] & 1).length,
  'with a partner',
);
for (const f of ['milkyway-nebulae.json.gz', 'milkyway-pulsars.json.gz']) console.log(f, fs.statSync(out + f).size);
