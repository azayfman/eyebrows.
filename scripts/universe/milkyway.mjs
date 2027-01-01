#!/usr/bin/env node
// Builds the catalogues of nebulae and pulsars. Usage: node scripts/universe/milkyway.mjs <folder with the downloads> <hyg41.csv>
// The folder holds psrcat.db and the tables named below (see docs/universe/milkyway.md for where they come from). hyg41.csv is the one that
// stars.mjs downloads: it tells which star has which HD number. Run stars.mjs first: nebulae stand where their stars and clusters stand, and
// young clusters whose distance Gaia does not confirm are moved into the nebula that they lie in (core/stars-clusters.json.gz is written anew),
// and so are stars that belong to a nebula whose distance is known better than theirs (core/stars-index.json: see milkyway-stars.mjs).
// The pictures of the Milky Way itself are made by milkyway-maps.py.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { format, resolveConfig } from 'prettier';
import { LIST } from '../../js/universe/layers/nebulae-great.js';
import { fromRaDec } from '../../js/universe/space.js';
import { off, sky } from './milkyway-stars.mjs';
import {
  BEATS,
  BURST,
  DESPITE,
  EMBEDDED,
  FAR,
  GROUPS,
  HOME,
  LIGHTS,
  MAGNETARS,
  MEMBERS,
  MORE,
  MOVED,
  NAMES,
  NOT,
  PASSING,
  PLACES,
  SAME,
  NEARER,
  SKINS,
  SLIPS,
  SPEED,
} from './milkyway-known.mjs';

const [, , dir, hyg] = process.argv,
  out = 'data/universe/core/',
  RAD = Math.PI / 180;
if (!dir || !hyg) throw new Error('Which folder, and where is hyg41.csv?');

const text = f => fs.readFileSync(path.join(dir, f), 'latin1');
/** Rows of a VizieR table (tab separated, with lines of units and dashes below the head). */
function table(f, has) {
  const l = text(f + '.tsv')
      .split('\n')
      .filter(x => x && x[0] !== '#'),
    // a catalogue of several tables: the one with this column
    start = l.findIndex(x => x.startsWith('recno') && (!has || x.split('\t').some(s => s.trim() === has))),
    head = l[start].split('\t').map(s => s.trim()),
    from = start + 1 + l.slice(start + 1).findIndex(x => /^-+(\t|$)/.test(x)) + 1,
    to = l.findIndex((x, i) => i > from && x.startsWith('recno'));
  return l.slice(from, to < 0 ? undefined : to).map(x => Object.fromEntries(x.split('\t').map((v, i) => [head[i], v.trim()])));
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
/** Right ascension and declination of 1900 to those of 2000, degrees: the axis of the Earth turns slowly (Lieske and others 1977). */
function since1900([ra, de]) {
  const [z0, z, t] = [2303.5548, 2304.3475, 2005.1124].map(s => (s / 3600) * RAD),
    [a, d] = [ra * RAD + z0, de * RAD],
    x = Math.cos(t) * Math.cos(d) * Math.cos(a) - Math.sin(t) * Math.sin(d);
  return [
    ((Math.atan2(Math.cos(d) * Math.sin(a), x) + z) / RAD + 720) % 360,
    Math.asin(Math.sin(t) * Math.cos(d) * Math.cos(a) + Math.cos(t) * Math.sin(d)) / RAD,
  ];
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
  // belongs: as far as the star, the cluster or the clouds that it belongs to; light: worked out from its light and its width in the sky;
  // star: as far as the very star that lights it, which beats a group of clouds (written down as the third one)
  HOW = { measured: 0, guessed: 1, belongs: 2, light: 3, star: 4 },
  BEST = [0, 4, 2, 3, 0], // the lower the better
  all = [],
  later = [],
  /** What else the great ones are called in the catalogues. */
  names = {},
  /** What of the names of a row that is one of the great ones is worth keeping. */
  hand = (id, list) => {
    const g = LIST.find(g => g.id === id);
    for (const n of list)
      if (
        /^(Sh2-|HII G|NGC |IC |RCW|vdB |3C ?\d|SN ?\d|G\d+\.\d[+-]|PN G)/.test(n) &&
        !g.also.includes(n) &&
        !names[id]?.includes(n)
      )
        (names[id] ||= []).push(n);
  },
  plain = n => !/\d/.test(n),
  /** One way to write a number of a catalogue: "S74" and "Sharpless 74" are Sh2-74, "NGC7538" is NGC 7538. */
  call = n => n.replace(/^(?:S|Sharpless )(\d+)$/, 'Sh2-$1').replace(/^(NGC|IC|RCW|BFS|NRAO)\s*(\d)/, '$1 $2'),
  /** Numbers that name a nebula, or a source of radio waves: two rows that touch and share one are the same cloud. */
  number = n => /^(Sh2-|NGC |IC |RCW |BFS )\d|^G\d+\.\d+[+-]/.test(n),
  /** Parsecs to the clouds that reach over this place. */
  groupAt = at =>
    GROUPS.map(g => [apart([g[1], g[2]], at) / g[3], g[4]])
      .filter(g => g[0] < 1)
      .sort((a, b) => a[0] - b[0])[0]?.[1],
  /** One more row for a nebula that is there. */
  join = (o, name, also, pc, how, id) => {
    for (const n of [name, ...also]) if (n !== o.name && !o.also.includes(n) && o.also.length < 8) o.also.push(n);
    // a name instead of a number
    if (plain(name) && !plain(o.name)) [o.name, o.also] = [name, [o.name, ...o.also.filter(n => n !== name)]];
    if (BEST[how] < BEST[o.how] && !o.ids.some(i => FAR[i])) Object.assign(o, { pc, how });
    o.ids.push(id);
    return false;
  };
/**
 * Adds one unless something of the same sort is already there. size: radius in degrees; group: names of the larger cloud that it is
 * said to be a part of.
 */
function add(id, name, also, kind, at, pc, how, size, strict = 0.7, group = []) {
  at = PLACES[id] || at;
  if (!at.every(isFinite) || !(size > 0) || NOT.includes(id)) return false;
  const same = SAME[id];
  if (same) {
    if (LIST.some(g => g.id === same)) hand(same, [name, ...also]);
    else later.push([same, name, ...also]);
    return false;
  }
  let flock = '';
  if (typeof FAR[id] === 'string') {
    [pc, how] = [sun(FAR[id]) || flocks.get(FAR[id]), HOW.star];
    if (!pc) throw new Error(`No ${FAR[id]} for ${id}, or it has been moved itself`);
    if (sun(FAR[id]) && off(called.get(FAR[id]), fromRaDec(...at, 1)) > Math.max(1, size * 1.5))
      throw new Error(`${FAR[id]} is not at ${id}`);
  } else if (FAR[id]) [pc, how] = [FAR[id], HOW.measured];
  else if (how === HOW.guessed && kind <= KIND.dark) {
    const group = groupAt(at);
    flock = [name, ...also].find(n => flocks.has(n)) || '';
    if (flock || group) [pc, how] = [flocks.get(flock) || group, HOW.belongs];
  }
  const numbers = [name, ...also, ...group].filter(number);
  for (const g of NAMES[id] ? [] : LIST) {
    const r = (Math.atan(g.r / g.d) / RAD) * 0.7,
      s = apart([g.ra, g.dec], at);
    if (
      g.id !== 'pillars' &&
      s < r * 0.6 &&
      size > r * 0.2 &&
      size < r * 4 &&
      !['barnards-loop', 'Sh2-264', 'vela-snr'].includes(g.id)
    ) {
      hand(g.id, [name, ...also]);
      return false;
    }
    if (g.id === id || g.also.includes(name) || g.also.some(a => also.includes(a))) {
      hand(g.id, [name, ...also]);
      return false;
    }
  }
  for (const o of NAMES[id] ? [] : all)
    if ((o.kind === kind || (o.kind < 2 && kind < 2)) && Math.abs(o.at[1] - at[1]) < o.size + size + 0.1) {
      const s = apart(o.at, at);
      if (s < Math.max(o.size, size) * strict && o.size < size * 5 && size < o.size * 5) return join(o, name, also, pc, how, id);
      // two with the same number touch; the places of Sharpless and the edges of his clouds are only good to a few minutes of arc
      if (numbers.some(n => o.numbers.has(n) && s < o.size + size + (n.startsWith('Sh2-') ? 0.1 : 0.03))) {
        numbers.forEach(n => o.numbers.add(n));
        return join(
          o,
          name,
          also.filter(n => !n.startsWith('G')),
          pc,
          how,
          id,
        );
      }
    }
  // also the numbers of those that join it later
  for (const [k, same] of Object.entries(SAME)) if (same === id) numbers.push(k.replace(/^(NGC|IC)/, '$1 '));
  all.push({ id, name, also, kind, at, pc, how, size, flock, ids: [id], numbers: new Set(numbers) });
  return true;
}

// star clusters and stars of this app: a nebula stands where the cluster of the same name or the star that lights it stands
const flocks = new Map(),
  clusters = JSON.parse(gunzipSync(fs.readFileSync(out + 'stars-clusters.json.gz')));
for (const c of clusters.young) for (const n of [c[0], ...c[1]]) flocks.set(n, Math.hypot(c[2], c[3], c[4]));

const dying = table('chornay'),
  stars = sky(
    out,
    hyg,
    [...Object.values(FAR), ...LIGHTS.map(l => 'Gaia ' + l[0]), ...dying.map(r => 'Gaia ' + r.GaiaEDR3)].flatMap(
      n => /^Gaia (\d+)$/.exec(n)?.[1] || [],
    ),
  ),
  { suns, called } = stars;
/** Stars that are going to stand where their nebula or their cluster stands: star -> what it belongs to. Nothing else may be placed by them. */
const moving = new Map(),
  /** Stars and the nebula that a catalogue or a list says they light or have thrown off: [star, nebula]. */
  linked = [];
for (const [id, l] of Object.entries(MOVED))
  for (const hip of l) {
    const o = called.get('HIP ' + hip);
    if (!o) throw new Error(`No star ${hip} for ${id}`);
    moving.set(o, id);
  }
for (const [no, name, id, type, text] of LIGHTS) {
  const o = called.get('Gaia ' + no);
  if (!o) throw new Error(`No star ${no} for ${id}`);
  Object.assign(o, { name, type, text });
  moving.set(o, id);
}
/** Parsecs to a star, unless it is going to be moved. */
const sun = name => (moving.has(called.get(name)) ? 0 : called.get(name)?.d),
  /** The star at this place, and about so bright; fine: how near one of Gaia has to be. */
  starAt = (at, deg, v, dv, fine) => stars.near(fromRaDec(...at, 1), deg, v, dv, fine);

// distances of H II regions: Foster & Brunt 2015, then Brand & Blitz 1993, then the WISE catalogue (Anderson et al. 2014)
const far = new Map(),
  along = new Map(), // with which other one a cloud goes
  /** As far as we show that one. */
  leader = n =>
    LIST.find(g => g.also.includes('Sh2-' + n) || SAME['Sh2-' + n] === g.id)?.d ||
    sun(FAR['Sh2-' + n]) ||
    FAR['Sh2-' + n] ||
    far.get(n),
  brand = table('brand'),
  number1 = s => +(s.match(/^S(?:h2-)?(\d+)/)?.[1] || 0), // ("BFS54" is not Sharpless 54)
  /** Place and size of the clouds of Sharpless, degrees. */
  regions = new Map(
    table('sharpless').map(r => [
      +r.Sh2,
      { at: since1900([sexa(r.RA1900, 15), sexa(r.DE1900)]), size: (num(r.Diam) || 2) / 120 },
    ]),
  );
for (const r of brand) if (number1(r.ID) && num(r.Dist)) far.set(number1(r.ID), num(r.Dist) * 1000);
for (const r of table('foster')) if (number1(r.HII) && num(r.r)) far.set(number1(r.HII), num(r.r) * 1000);

// Foster & Brunt name the stars that light each region. Gaia has measured many of them since, which is better than the light and the kind of a
// star: the region is as far away as the middle one of its stars
const lights = new Map(), // number of Sharpless -> its stars
  starry = new Set(),
  /** "BD+602522 (ALS13011)" -> ["BD+60 2522", "ALS 13011"]: the notes are written without spaces. */
  titles = s => [
    ...[...s.matchAll(/\bHDE? ?(\d{3,6})/g)].map(m => 'HD ' + m[1]),
    ...[...s.matchAll(/\bBD ?([+-]?\d\d)(?: |(?=\d))(\d{1,4})/g)].map(m => `BD${/^[+-]/.test(m[1]) ? '' : '+'}${m[1]} ${m[2]}`),
    ...[...s.matchAll(/\bLS ?(IV|V|I{1,3}) ?([+-]\d\d) ?(\d{1,3})/g)].map(m => `LS ${m[1]} ${m[2]} ${+m[3]}`),
    ...[...s.matchAll(/\bALS ?(\d+)/g)].map(m => 'ALS ' + m[1]),
  ],
  middle = l => l.sort((a, b) => a - b)[l.length >> 1];
{
  const notes = new Map(table('foster', 'Note').map(r => [r.N, r.Note]));
  for (const r of table('foster', 'Vmag')) {
    const n = number1(r.HII),
      region = regions.get(n),
      note = notes.get(r.N) || '',
      [, l, b] = note.match(/l ?= ?([\d.]+),? *b ?= ?([+-]?[\d.]+)/) || note.match(/(\d{2,3}\.\d{4}) ([+-]\d\d\.\d{4})/) || [];
    if (!region || r['f_<r>'] || !num(r.Vmag)) continue;
    const also = titles(note),
      o = called.get(also.find(t => t[0] === 'H')) || (l && starAt(eq(+l, +b), l.length > 8 ? 0.003 : 0.006, +r.Vmag, 1));
    if (!o || off(o, fromRaDec(...region.at, 1)) > Math.max(0.05, region.size * 1.1)) continue;
    o.titles ||= also;
    o.type ||= r.SpT + r.LC.replace(/[()]/g, '');
    if (!lights.get(n)?.includes(o)) lights.set(n, [...(lights.get(n) || []), o]);
  }
  for (const [n, l] of lights) {
    const d = l.filter(o => !moving.has(o) && Math.abs(Math.log(o.d / (far.get(n) || o.d))) < 0.5).map(o => o.d);
    if (d.length) (far.set(n, round(middle(d), 4)), starry.add(n));
  }
}
for (const r of brand)
  for (const k of r.Assoc.match(/\d+/g) || [])
    if (num(r.Dist) && /^S\d/.test(r.Assoc)) along.set(+k, (number1(r.ID) && leader(number1(r.ID))) || num(r.Dist) * 1000);
const wise = table('wise').map(r => {
  const list = s => (s || '').split(/[;/]/).map(s => call(s.trim())).filter(s => s && s.length < 24), // prettier-ignore
    swift = SPEED.find(([, l0, l1, b0, b1]) => +r.GLON > l0 && +r.GLON < l1 && +r.GLAT > b0 && +r.GLAT < b1);
  return {
    ...r,
    at: [num(r['_RA.icrs']), num(r['_DE.icrs'])],
    pc: !num(r.Dist) ? null : swift && /Kin/.test(r.Meth) ? swift[5] : num(r.Dist) * 1000,
    how: swift && /Kin/.test(r.Meth) ? HOW.belongs : HOW.measured,
    names: list(r.HIIName),
    group: list(r.Group),
  };
});
{
  // a cloud of a group that has a part with a measured parallax is as far away as that part: speeds alone say very different things
  const exact = new Map(wise.filter(r => r.pc && r.Meth === 'Parallax').flatMap(r => r.group.map(g => [g, r.pc])));
  for (const r of wise) {
    const pc = r.pc && /Kin/.test(r.Meth) && r.how === HOW.measured && r.group.map(g => exact.get(g)).find(Boolean);
    if (pc) [r.pc, r.how] = [pc, HOW.belongs];
  }
}
// which of his clouds are the shed skin of a dying star: the catalogue of Strasbourg and ESO (Acker and others 1992) lists the numbers of each
const skins = new Map(
  table('secpn').flatMap(r => {
    const n = `,${r.Name},${r.Idents},`.match(/, *Sh ?2- *(\d+) *,/)?.[1];
    return n ? [[+n, { png: r.PNG, at: [sexa(r['_RA.icrs'], 15), sexa(r['_DE.icrs'])] }]] : [];
  }),
);
// parsecs to shed skins, from their light and their width: Bucciarelli and Stanghellini 2023, then Stanghellini & Haywood 2010
const shed = new Map([
  ...table('stanghellini', 'RG').map(r => [r.PNG, { pc: num(r.d) * 1000, size: num(r.theta) / 3600 }]),
  ...table('bucciarelli', 'Vpec').map(r => [r.PNG, { pc: num(r.Dist) }]),
]);
for (const r of table('sharpless')) {
  const n = +r.Sh2,
    { at, size } = regions.get(n),
    skin = skins.get(n);
  // (the places of Sharpless are up to a quarter of a degree off; number 113 is wrong there: that is a cloud far away from NGC 7027)
  if (skin && apart(skin.at, at) < 0.4) {
    const great = LIST.find(g => apart(skin.at, [g.ra, g.dec]) < 0.02)?.id,
      same = great || (dying.some(r => r.PNG === skin.png) && 'PNG' + skin.png);
    if (same) later.push([same, 'Sh2-' + n, 'Sharpless ' + n]);
    const id = 'Sh2-' + n,
      shell = SKINS.includes(n) && (shed.get(skin.png) || {});
    if (shell)
      add(id, 'Sharpless ' + n, [id, 'PN G' + skin.png], KIND.planetary, skin.at, shell.pc, HOW.light, shell.size || size);
    if (same || shell) continue;
  }
  let pc = far.get(n) || (!groupAt(at) && along.get(n)),
    how = starry.has(n) ? HOW.star : HOW.measured;
  if (!pc) {
    // the row that is called after it, or one in its middle that is not much smaller: a tiny one is mostly a cloud far behind it
    const own = x => x.names.includes('Sh2-' + n) && apart(x.at, at) < 0.5, // it calls a few others by the wrong number
      w = wise
        .filter(x => x.pc && (own(x) || (apart(x.at, at) < Math.max(0.05, size * 0.6) && num(x.Rad) / 3600 > size * 0.25)))
        .sort((a, b) => own(b) - own(a) || apart(a.at, at) - apart(b.at, at))[0];
    pc = w?.pc;
    if (pc) how = w.how;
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
    nice = (r['Common names'] || '').split(',').map(s => s.trim().replace(/^the /, '').replace(/\bNeb\b\.?/, 'Nebula')).filter(Boolean), // prettier-ignore
    also = [...nice, ...(r.M ? ['M' + +r.M, name] : []), m ? `${m[1]} ${m[2]}${m[3]}` : r.Name].filter(
      (x, i, a) => x && a.indexOf(x) === i,
    ),
    size = (num(r.MajAx) || 2) / 120,
    inLMC = apart(at, LMC) < 6,
    inSMC = apart(at, SMC) < 3;
  if (!inLMC && !inSMC && hosts.some(([p, s]) => apart(p, at) < s * 1.2)) continue; // a cloud in another galaxy
  const call = nice[0] || name;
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
  // his brightness is that of old plates, and some of these young stars flicker: it only has to be about the same
  const at = [num(r._RA), num(r._DE)],
    star = called.get('HD ' + r.HD) || starAt(at, 0.0056, v, 2) || starAt(at, 0.015, v, 2, 0),
    lit = star && !moving.has(star),
    pc = lit ? star.d : Math.min(2500, Math.max(90, 10 ** ((v - abs - dim) / 5 + 1)));
  add(
    'vdB' + r.VdB,
    'vdB ' + r.VdB,
    r.HD ? ['HD ' + r.HD] : [],
    KIND.reflect,
    at,
    pc,
    lit ? HOW.star : HOW.guessed,
    Math.max(num(r.BRadMax) || 0, num(r.RRadMax) || 0, 1) / 60,
  );
  if (star) linked.push([star, 'vdB' + r.VdB]);
}

// the pulsars: a remnant whose distance nobody has measured is as far away as the pulsar that the same star left
const beats = text('psrcat.db')
    .split(/^@-+.*$/m)
    .map(block => {
      const v = {};
      for (const l of block.split('\n')) {
        const m = l[0] !== '#' && l.match(/^(\S+)\s+(\S+)/);
        if (m && !(m[1] in v)) v[m[1]] = m[2];
      }
      if (SLIPS[v.PSRJ]) v.RAJ = SLIPS[v.PSRJ];
      return v;
    })
    .filter(v => v.PSRJ),
  // "G320.4-01.2" and "SNR G320.4-1.2 (MSH 15-52)" are the same
  key = s =>
    s
      .replace(/\(.*/, '')
      .replace(/^G?([\d.]+)([+-])([\d.]+)$/, (_, l, s, b) => `G${+l}${s}${+b}`)
      .replace(/[\s_-]/g, '')
      .toUpperCase(),
  /** What the catalogue says a pulsar belongs to: "GC:M15(NGC7078),GC:M15[wpq+24]" -> [{ sort: 'GC', names: ['M15', 'NGC7078'] }, …] */
  ties = v =>
    [...(v.ASSOC || '').matchAll(/(GC|OC|SNR|PWN|OPT):([^[,(;]+)((?:\([^)]*\))*)/g)].map(([, sort, name, more]) => ({
      sort,
      names: [name, ...[...more.matchAll(/\(([^)?]+)\)/g)].map(m => m[1])].map(n => HOME[n] || n),
      doubt: more.includes('(?)'),
    })),
  /** Kiloparsecs, measured in some way that does not need the gas between the stars. */
  sure = v => NEARER[v.PSRJ] || num(v.DIST_A) || (+v.PX > 0.4 ? 1 / v.PX : 0),
  rough = v => (v.DIST_AMN && v.DIST_AMX ? (+v.DIST_AMN + +v.DIST_AMX) / 2 : 0) || num(v.DIST_DM) || num(v.DIST_DM1) || 0,
  core = new Map(
    beats.flatMap(v =>
      ties(v)
        .filter(t => t.sort === 'SNR' && !t.doubt && (sure(v) || rough(v)))
        .flatMap(t => t.names.map(n => [key(n), (sure(v) || rough(v)) * 1000])),
    ),
  );

// what exploded stars leave: Green's catalogue, distances collected by Ranasinghe & Leahy 2022
const known = new Map(table('snrdist').map(r => [r.SNR.replace(/^G/, '').replace(/\s/g, ''), num(r.Dist) || num(r.Distl1)]));
for (const r of table('green')) {
  const [, l, b] = r.SNR.match(/G([\d.]+)([+-][\d.]+)/),
    short = +l + '.0'.slice(String(+l).includes('.') ? 2 : 0) + b[0] + +b.slice(1) + '.0'.slice(String(+b.slice(1)).includes('.') ? 2 : 0),
    size = Math.sqrt(num(r.MajDiam) * (num(r.MinDiam) || num(r.MajDiam))) / 120,
    kpc = known.get(short),
    own = core.get(key(r.SNR)),
    pc = kpc ? kpc * 1000 : own || Math.min(14000, Math.max(800, 13 / Math.tan(size * RAD))),
    names = r.Names.replace(/\([^)]*\)?/g, '').split(/,|;/).map(s => s.trim()).filter(Boolean); // prettier-ignore
  add(
    'SNR' + r.SNR,
    names[0] || 'Remnant ' + r.SNR,
    [r.SNR, ...names.slice(1)],
    KIND.remnant,
    [sexa(r.RAJ2000, 15), sexa(r.DEJ2000)],
    pc,
    kpc ? HOW.measured : own ? HOW.belongs : HOW.guessed,
    size,
  );
}

// shed skins of dying stars: Chornay & Walton 2021 with distances from Gaia, for the others from their light and width
const grown = new Map(), // "PNG" and the number -> the id under which it is here
  led = new Set(); // those that stand where their star stands
for (const r of dying) {
  const at = [num(r.pnRAdeg), num(r.pnDEdeg)],
    // the star in its middle, when Hipparcos has seen it, or the one of Gaia that stands in this catalogue
    star = starAt(at, 5 / 3600, 0, 100, 0) || (+r.Rel > 0.5 && called.get('Gaia ' + r.GaiaEDR3)),
    size = Math.max(1.5, num(r.pnRad) || 4) / 3600,
    own = planets.find(p => apart(p.at, at) < 0.02);
  if (own) own.done = true;
  // the brightest 95 of 100 are between 0.05 and 0.6 parsecs in radius
  const got = num(r.rcomb),
    lit = shed.get(r.PNG.trim())?.pc,
    cloud = apart(at, SMC) < 2 ? 62440 : 0,
    // where nobody has measured the nebula, its star tells more than its light; and what is measured is the star of Gaia
    near = (!got || star?.gaia) && star && !moving.has(star) ? star.d : 0,
    pc = near || got || lit || cloud || Math.min(8200, Math.max(500, 0.16 / Math.tan(size * RAD))),
    // a few have no name but their number
    plate = 'PN ' + (/^\d/.test(r.PNG) ? 'G' : '') + r.PNG,
    label = r.Name.replace(/\s+/g, ' ') || plate,
    name = own?.name || label,
    also = [...(own?.also || []), label, plate].filter((x, i, a) => x !== name && a.indexOf(x) === i);
  const id = own?.id || 'PNG' + r.PNG;
  grown.set('PNG' + r.PNG, id);
  if (star && !near && !moving.has(star)) moving.set(star, id);
  if (star) linked.push([star, id]);
  if (near) led.add(id);
  add(
    id,
    name,
    also,
    KIND.planetary,
    at,
    pc,
    got || (cloud && !lit) ? HOW.measured : near ? HOW.star : lit ? HOW.light : HOW.guessed,
    size,
    0.4,
  );
}

// dark clouds: Barnard. Most belong to the clouds within a kiloparsec: Zucker and others 2020, then the nearest of Chen and others 2020
// that covers the place
const near = table('zucker').map(r => [eq(num(r.GLON), num(r.GLAT)), num(r.d50)]),
  wide = table('chen').map(r => [eq(num(r.GLON), num(r.GLAT)), num(r.d0), Math.sqrt(num(r.Omega) / Math.PI)]);
for (const r of table('barnard')) {
  const at = [sexa(r['_RA.icrs'], 15), sexa(r['_DE.icrs'])],
    size = (num(r.Diam) || 5) / 120,
    z = near.map(([p, d]) => [apart(p, at), d]).sort((a, b) => a[0] - b[0])[0],
    c = wide.filter(([p, , s]) => apart(p, at) < s).sort((a, b) => a[1] - b[1])[0];
  add(
    'B' + r.Barn,
    'Barnard ' + r.Barn,
    [],
    KIND.dark,
    at,
    z[0] < 2 ? z[1] : c ? c[1] : z[0] < 4 ? z[1] : 500,
    z[0] < 2 || c ? HOW.belongs : HOW.guessed,
    size,
  );
}

// all other H II regions with a distance: they draw the arms of the galaxy. First those with a name, and the widest, which the others are parts of
for (const r of wise.sort((a, b) => !a.names.length - !b.names.length || num(b.Rad) - num(a.Rad)))
  if (r.pc && num(r.Rad)) {
    const n = 'HII ' + r.WISE;
    add(r.WISE.replace('G', 'HII'), n, r.names.slice(0, 3), KIND.hii, r.at, r.pc, r.how, num(r.Rad) / 3600, 0.5, r.group);
  }

for (const [same, ...l] of later) {
  const id = grown.get(same) || same,
    o = all.find(o => o.ids.includes(id));
  if (LIST.some(g => g.id === id)) hand(id, l);
  else if (!o) throw new Error('No nebula ' + same);
  else o.also.push(...l.filter(n => n !== o.name && !o.also.includes(n)));
}
// an entry for a glowing cloud that is in truth the shed skin of a star
for (const o of all.filter(o => o.kind < 2)) {
  // the places of Sharpless are only good to a few minutes of arc
  const slip = o.id.startsWith('Sh2-') ? 0.03 : 0,
    p = all.find(
      p =>
        p.kind === KIND.planetary &&
        (p.name.replace('Sh 2', 'Sh2') === o.id || apart(o.at, p.at) < Math.max(o.size, p.size) * 0.6 + slip) &&
        o.size < p.size * 5 &&
        p.size < o.size * 5,
    );
  if (!p) continue;
  console.log(`${o.name} is ${p.name}`);
  p.also.push(o.name, ...o.also);
  p.ids.push(...o.ids);
  all.splice(all.indexOf(o), 1);
}
for (const [id, name, also, kind, ra, de, pc, r] of MORE) {
  if (all.some(o => apart(o.at, [ra, de]) < 0.01)) throw new Error(name + ' is there already');
  all.push({ id, name, also, kind: KIND[kind], at: [ra, de], pc, how: HOW.measured, size: Math.atan(r / pc) / RAD, ids: [id] });
}
const notes = Object.fromEntries(MORE.map(m => [m[0], [m[8], m[9]]]));
for (const [id, [name, also, rank, text]] of Object.entries(NAMES)) {
  const o = all.find(o => o.ids.includes(id));
  if (!o) throw new Error('No nebula ' + id);
  o.also = [...also, o.name, ...o.also].filter((n, i, l) => n !== name && l.indexOf(n) === i);
  o.name = name;
  notes[o.id] = [rank, text];
}

// as they are written in the end: what moves into them stands exactly there
for (const o of all) o.pc = round(o.pc, o.how === HOW.star || o.ids.some(id => led.has(id)) ? 7 : 4);

/* ---- clusters inside of nebulae: [name, other names, x, y, z, …, 7 half-light radius, 8 stars, 9 age, 10 whether Gaia confirms the distance] ---- */
{
  const clouds = [
      ...all.filter(o => o.kind < 2 && o.how !== HOW.guessed).map(o => ({ ...o, to: fromRaDec(...o.at, 1) })),
      ...LIST.map(g => ({ ids: [g.id], pc: g.d, size: Math.atan(g.r / g.d) / RAD, to: fromRaDec(g.ra, g.dec, 1) })),
      ...Object.values(MEMBERS).filter(id => sun(id)).map(id => ({ ids: [id], pc: sun(id) })), // prettier-ignore
    ],
    asked = new Set(Object.keys(MEMBERS));
  let moved = 0;
  for (const c of clusters.young) {
    const d = Math.hypot(c[2], c[3], c[4]),
      away = o => Math.acos(Math.min(1, (c[2] * o.to[0] + c[3] * o.to[1] + c[4] * o.to[2]) / d)) / RAD,
      mine = [c[0], ...c[1]].find(n => MEMBERS[n]);
    asked.delete(mine);
    if (c[10] || !(mine || (c[9] < 3e7 && [c[0], ...c[1]].some(n => EMBEDDED.test(n))))) continue;
    const o = mine
      ? clouds.find(o => o.ids.includes(MEMBERS[mine])) || all.find(o => o.ids.includes(MEMBERS[mine]))
      : clouds.filter(o => o.to && o.size < 0.5 && away(o) < o.size * 0.6).sort((a, b) => a.size - b.size)[0];
    if (mine && !o) throw new Error('No nebula ' + MEMBERS[mine]);
    if (!o) continue;
    // the stars that make a cloud glow live for ten million years at most; its dust makes them look older
    c[9] = Math.min(c[9], 1e7);
    if (Math.abs(o.pc / d - 1) < 0.002) continue;
    for (const k of [2, 3, 4]) c[k] = round((c[k] * o.pc) / d, 8);
    c[7] = round(Math.max(0.6, Math.min(7, (c[7] * o.pc) / d)), 3);
    for (const x of all) if (x.flock && [c[0], ...c[1]].includes(x.flock)) x.pc = o.pc;
    moved++;
  }
  if (asked.size) throw new Error('No cluster ' + [...asked]);
  fs.writeFileSync(out + 'stars-clusters.json.gz', gzipSync(JSON.stringify(clusters), { level: 9 }));
  console.log(moved, 'young clusters moved into their nebulae');
}

// a part of a cloud is not called after the whole when the whole is there as well
{
  const whole = new Map([
    ...LIST.flatMap(g => [g.name, ...g.also, ...(names[g.id] || [])].map(n => [n, g])),
    ...all.flatMap(o => [...o.ids.map(i => i.replace(/^(NGC|IC)/, '$1 ')), o.name].map(n => [n, o])),
  ]);
  for (const o of all) o.also = o.also.filter(n => !number(n) || (whole.get(n) || o) === o);
  for (const g of LIST)
    if (names[g.id]) names[g.id] = names[g.id].filter(n => !number(n) || [undefined, g].includes(whole.get(n)));
}

/* ---- stars inside of nebulae and clusters that are not measured as well as those ---- */
{
  /** What a star can stand in: parsecs, direction, radius in degrees and in parsecs. */
  const thing = (pc, to, deg, o) => ({ ...o, pc, to, deg, r: Math.tan(deg * RAD) * pc }),
    clouds = new Map([
      ...clusters.young.map(c => {
        const d = Math.hypot(c[2], c[3], c[4]);
        return [c[0], thing(d, [c[2] / d, c[3] / d, c[4] / d], Math.max(0.3, Math.atan((c[7] * 3) / d) / RAD))];
      }),
      ...LIST.map(g => [
        g.id,
        thing(g.d, fromRaDec(g.ra, g.dec, 1), Math.atan(g.r / g.d) / RAD, { kind: 0, id: g.id, name: g.name }),
      ]),
      ...all.flatMap(o => o.ids.map(id => [id, thing(o.pc, fromRaDec(...o.at, 1), o.size, o)])),
    ]),
    /** The great ones have swallowed entries of the catalogues. */
    cloud = id =>
      clouds.get(id) ||
      clouds.get(SAME[id]) ||
      clouds.get(LIST.find(g => [...g.also, ...(names[g.id] || [])].includes(id.replace(/^vdB/, 'vdB ')))?.id),
    wrong = [],
    /** Star -> what it stands in, for its facts. */
    as = new Map(),
    put = (o, c) => {
      o.d = c.pc;
      as.set(o, c.id ? 'nebula' : 'cluster');
    };
  /**
   * When a star may be moved: its own measure allows the distance of the cloud or cluster, and it stands in it on the sky. A move that puts it
   * against a good measure, or beside the cloud, makes nothing better. DESPITE has the few where something else says that they belong there.
   */
  const MOST = 2.5,
    against = (o, c) => stars.against(o, c.pc, c.id ? 0.03 : 0.02), // the distance of a cluster comes from hundreds of stars
    beside = (o, c) => off(o, c.to) > Math.max(0.02, c.deg * (c.id ? 1.02 : 1.35)),
    may = (o, c) => Math.abs(against(o, c)) <= MOST && !beside(o, c),
    // types O, W, B0 to B4 and B without a number, and those with lines of glowing gas around them ("Bpe", "A5IIevar", but not "Fe" or "del Del")
    HOT = /^(O|W|B(?![5-9])|LBV|sdO)|^[BAFGK][^/+]*(?<![Fd])e/;
  stars.need([...moving.keys(), ...[...lights.values()].flat(), ...suns.filter(o => HOT.test(o.type))]);
  for (const [o, id] of moving) {
    const c = cloud(id);
    if (!c) throw new Error(`No nebula or cluster ${id} for the star ${o.id}`);
    // a slip in the list would show here
    if (!may(o, c) && !DESPITE[o.hip || o.gaia])
      wrong.push(
        `${o.id} (${o.type}, ${o.v.toFixed(1)}) ${round(o.d, 4)} parsecs is not to be moved into ${id} at ${round(c.pc, 4)}: ${
          beside(o, c) ? 'it stands beside it' : `its measure is ${round(against(o, c), 2)} times its error off`
        }`,
      );
    // (one that stands in it as it is measured stays there)
    if (Math.abs(o.d - c.pc) > c.r) put(o, c);
    if (clouds.get(c.id) === c) linked.push([o, id]);
  }
  // those that Foster and Brunt name. Gaia is easily wrong by a tenth at ten thousand light years, which is many times the width of a cloud;
  // what is farther off than that is not one of its stars. Those that may not be moved keep their own distance, and a name all the same
  for (const [n, l] of lights)
    for (const o of l) {
      const c = cloud('Sh2-' + n);
      if (!c || moving.has(o) || Math.abs(o.d - c.pc) > c.pc * Math.min(0.3, Math.max(0.05, c.pc / 1e4))) continue;
      const out = Math.abs(o.d - c.pc) > c.r;
      if (o.gaia && out) o.name = o.titles[0] || 'Star in ' + c.name;
      if (o.name) o.also = o.titles.slice(1);
      if (out && !may(o, c)) {
        console.log(`${o.id} ${o.name || ''} stays at ${round(o.d, 4)} parsecs, not in Sh2-${n} at ${round(c.pc, 4)}: ${beside(o, c) ? 'beside it' : round(against(o, c), 2)}`); // prettier-ignore
        continue;
      }
      if (out) put(o, c);
      linked.push([o, 'Sh2-' + n]);
    }
  /**
   * The guard: what stands in a cloud for the eye has to stand in it in space as well, or somebody has looked at it and it is only in front or
   * behind. Three sorts of stars are asked: those that a catalogue or a list ties to the cloud; the hot and the newborn ones, which make a
   * cloud glow or come from it, wherever they stand in it and however wide it is; and every star that is so bright and so near to the middle that
   * chance puts one there in one cloud of a hundred at most. The last two sorts only when their own measure allows that they are in it.
   */
  const ask = (o, c, why) => {
      if (Math.abs(o.d - c.pc) <= c.r * 1.02) return;
      const known = PASSING[c.id]?.includes(o.hip || o.id);
      if (known) needed.add(c.id + ' ' + (o.hip || o.id));
      else
        wrong.push(
          `${o.id} ${o.name || ''} (${o.type}, ${o.v.toFixed(1)}) ${round(o.d, 4)} parsecs, ${c.id} ${c.name || ''} ${round(c.pc, 4)}, radius ${round(c.r, 2)}, ${round(against(o, c), 2)}: ${why}`,
        );
    },
    needed = new Set(),
    /** Cloud -> the stars that only stand in it for the eye, as their own measure says. */
    measured = {};
  for (const [o, id] of linked) if (cloud(id)) ask(o, cloud(id), 'tied to it');
  const named = [...new Set(called.values())].filter(o => o.gaia && o.name),
    visible = [...suns, ...stars.others, ...named].filter(o => o.d > 1);
  for (const [id, c] of clouds) {
    if (!c.id || c.id !== id || ![KIND.hii, KIND.reflect, KIND.planetary].includes(c.kind) || BURST.includes(id)) continue;
    const reach = Math.max(5, c.deg),
      wide = visible.filter(o => Math.abs(o.to[2] - c.to[2]) < reach * 0.018 && off(o, c.to) < reach);
    for (const o of wide) {
      const away = off(o, c.to);
      if (away > Math.max(c.deg, 0.002)) continue;
      const chance = wide.filter(x => x.v <= o.v).length * (away / reach) ** 2,
        why =
          c.kind !== KIND.planetary && HOT.test(o.type) ? 'hot' : chance < 0.01 && c.deg < 2 ? `chance ${round(chance, 1)}` : '';
      if (!why) continue;
      if (Math.abs(against(o, c)) <= MOST) ask(o, c, why);
      else if (Math.abs(o.d - c.pc) > c.r) (measured[id] ||= []).push(o.hip || o.id);
    }
  }
  for (const [id, l] of Object.entries(PASSING))
    for (const o of l) if (!needed.has(id + ' ' + o)) wrong.push(`${o} need not be in PASSING for ${id}`);
  if (wrong.length) throw new Error(`${wrong.length} stars and nebulae: \n` + [...new Set(wrong)].join('\n'));
  // for the tests, which do not have the measures
  const list = new URL('milkyway-measured.json', import.meta.url);
  fs.writeFileSync(
    list,
    await format(JSON.stringify(measured), { ...(await resolveConfig(fileURLToPath(list))), filepath: fileURLToPath(list) }),
  );
  console.log(
    ...stars.write(as),
    'stars of Hipparcos and of Gaia in their nebulae and clusters, and how much of that is not in the large files',
  );
}

const rows = all
  .map(o => [
    o.id,
    o.name,
    o.also,
    o.kind,
    round(o.at[0], 7),
    round(o.at[1], 7),
    o.pc,
    o.how === HOW.star ? HOW.belongs : o.how,
    round(Math.tan(o.size * RAD) * o.pc, 3),
  ])
  .filter(r => r[8] < 400);
const seen = new Set(),
  list = rows.filter(r => !seen.has(r[0]) && seen.add(r[0]));
fs.writeFileSync(
  out + 'milkyway-nebulae.json.gz',
  gzipSync(JSON.stringify({ kinds: Object.keys(KIND), names, notes, list }), { level: 9 }),
);
const by = {};
for (const r of list) by[Object.keys(KIND)[r[3]]] = (by[Object.keys(KIND)[r[3]]] || 0) + 1;
console.log(
  list.length,
  'nebulae',
  by,
  'with a guessed distance:',
  list.filter(r => r[7] === HOW.guessed).length,
  'radius up to',
  Math.max(...list.map(r => r[8])),
);

/* ---- pulsars: [name, other names, ra, dec, parsecs, how, period in seconds, slowing, bits (1: has a partner, 2: magnetar, 4: in the Magellanic Clouds, 8: in a globular cluster, 16: whether it belongs to the place is not sure, 32: the place is an open cluster), place] ---- */

const pulsars = [],
  /** Star clusters by any of their names: [parsecs, name, place on the sky]. */
  swarms = new Map(
    [...clusters.young, ...clusters.old].flatMap(c => [c[0], ...c[1]].map(n => [key(n), [Math.hypot(c[2], c[3], c[4]), c[0]]])),
  ),
  // what is left of the same star is as far away as its pulsar, if anybody has measured that
  left = new Map([
    ...all
      .filter(o => o.kind === KIND.remnant && o.how !== HOW.guessed)
      .flatMap(o => [o.name, ...o.also].map(n => [key(n), [o.pc, o.name]])),
    ...LIST.flatMap(g => [g.name, ...g.also, ...(names[g.id] || [])].map(n => [key(n), [g.d, g.name]])),
  ]),
  // J1641+3627A, J1641+3627B, …: all pulsars of a globular cluster have one number and a letter, also those without the name of the cluster
  LETTER = /[A-Za-z]+(_P)?$/,
  balls = new Map(beats.flatMap(v => ties(v).filter(t => t.sort === 'GC').map(t => [v.PSRJ.replace(LETTER, ''), [t]]))), // prettier-ignore
  /** Where a pulsar belongs: [parsecs, name, 16 if that is in doubt and 32 for an open cluster]. */
  home = v => {
    for (const t of [...ties(v), ...(balls.get(v.PSRJ.replace(LETTER, '')) || [])]) {
      const list = t.sort === 'SNR' || t.sort === 'PWN' ? left : swarms,
        got = t.names.map(n => list.get(key(n))).find(Boolean),
        bits = (t.doubt ? 16 : 0) | (t.sort === 'OC' || t.sort === 'OPT' ? 32 : 0);
      // a remnant that may only stand in front of it: when the distance of the pulsar itself is measured, that one counts
      // (and a magnetar with no distance there has one in the catalogue of magnetars)
      if (got && !(t.doubt && (sure(v) || !rough(v) || HOME[v.PSRJ] === ''))) return [...got, bits];
    }
    return null;
  },
  fixed = new Set();
for (const v of beats) {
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
    known = MAGNETARS[v.PSRJ],
    // a third of a light year from Sagittarius A*
    own = v.PSRJ === 'J1745-2900' ? [8178, ''] : mc ? null : home(v),
    kpc = mc || (own && own[0] / 1000) || (known && known[0] / 1000) || sure(v) || rough(v);
  if (!at || !p || !kpc) continue;
  if (own || known) fixed.add('PSR ' + v.PSRJ);
  pulsars.push([
    'PSR ' + v.PSRJ, [...(known?.[1] || []), ...(v.PSRB ? ['PSR ' + v.PSRB] : [])], round(at[0], 8), round(at[1], 8), round(kpc * 1000, 5), mc || (own && !(own[2] & 16)) || known || sure(v) ? 0 : 1,
    round(p, 7), slow ? round(slow, 3) : 0, (v.BINARY || v.PB ? 1 : 0) | (/AXP|SGR|MAGNETAR/i.test(v.TYPE || '') ? 2 : 0) | (mc ? 4 : 0) | (/GC:/.test(v.ASSOC || '') || balls.has(v.PSRJ.replace(LETTER, '')) ? 8 : 0) | (own?.[2] || 0), own?.[1] || '',
  ]); // prettier-ignore
}
// magnetars that are not in that catalogue: Olausen & Kaspi 2014
for (const r of table('magnetar')) {
  if (!num(r.Per) || !r.RAJ2000) continue;
  const at = [sexa(r.RAJ2000, 15), sexa(r.DEJ2000)],
    old = pulsars.find(p => apart([p[2], p[3]], at) < 0.01),
    // "CTB 33; MC -71; SNR G337.0-0.1", "Westerlund 1", "SNR N49?"
    ties = r.Assoc.split(';').map(s => s.trim()).filter(s => s && !s.endsWith('?')).map(s => key(s.replace(/^SNR /, ''))), // prettier-ignore
    star = ties.map(k => left.get(k)).find(Boolean),
    own = star || ties.map(k => swarms.get(k)).find(Boolean),
    kpc = own ? own[0] / 1000 : num(r.Dist) || 8;
  if (old) {
    old[8] |= 2;
    if (!old[1].includes(r.Name)) old[1].push(r.Name);
    if (own && !old[9]) [old[8], old[9]] = [old[8] | (star ? 0 : 32), own[1]];
    if ((own || num(r.Dist)) && !fixed.has(old[0])) [old[4], old[5]] = [round(kpc * 1000, 5), 0];
  } else
    pulsars.push([
      r.Name,
      [],
      round(at[0], 8),
      round(at[1], 8),
      round(kpc * 1000, 5),
      own || num(r.Dist) ? 0 : 1,
      num(r.Per),
      num(r.Pdot) ? num(r.Pdot) * 1e-11 : 0,
      2 | (kpc > 45 ? 4 : 0) | (own && !star ? 32 : 0),
      own?.[1] || '',
    ]);
}
for (const [name, also, ra, de, d, p, slow, bits] of BEATS)
  pulsars.push([name, also, ra, de, round(typeof d === 'string' ? called.get(d).d : d, 8), 0, p, slow, bits, '']);
fs.writeFileSync(out + 'milkyway-pulsars.json.gz', gzipSync(JSON.stringify(pulsars), { level: 9 }));
console.log(
  pulsars.length,
  'pulsars',
  pulsars.filter(p => p[8] & 2).length,
  'magnetars',
  pulsars.filter(p => p[8] & 1).length,
  'with a partner',
);
for (const f of ['milkyway-nebulae.json.gz', 'milkyway-pulsars.json.gz', 'stars-clusters.json.gz'])
  console.log(f, fs.statSync(out + f).size);
