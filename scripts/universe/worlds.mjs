#!/usr/bin/env node
// Builds data/universe/worlds/ and data/universe/core/worlds-* from public catalogues. See docs/universe/worlds.md for the sources and the file formats.
//   node scripts/universe/worlds.mjs [planets] [holes] [--cache=folder]
// What has been downloaded stays in the cache folder and is not fetched again; delete a file there to renew it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fromRaDec } from '../../js/universe/space.js';

const args = process.argv.slice(2),
  cache = args.find(a => a.startsWith('--cache='))?.slice(8) || path.join(os.tmpdir(), 'universe-worlds'),
  jobs = args.filter(a => !a.startsWith('--')),
  OUT = fileURLToPath(new URL('../../data/universe/', import.meta.url));
fs.mkdirSync(cache, { recursive: true });
for (const d of ['core', 'worlds']) fs.mkdirSync(OUT + d, { recursive: true });

/** Downloads once. curl, because it goes through whatever proxy the machine has. */
export function got(name, url) {
  const f = path.join(cache, name);
  if (!fs.existsSync(f)) {
    execFileSync('curl', ['-sfL', '--max-time', '600', '-A', 'Mozilla/5.0', '-o', f + '.part', url], { stdio: 'inherit' });
    fs.renameSync(f + '.part', f);
  }
  return fs.readFileSync(f);
}
/** Rows of a comma separated file as objects. */
export function rows(text) {
  const out = [];
  let row = [],
    cell = '',
    q = false;
  const end = () => {
    row.push(cell.replace(/\r$/, ''));
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else q = false;
    } else if (c === '"') q = true;
    else if (c === ',') end();
    else if (c === '\n') {
      end();
      out.push(row);
      row = [];
    } else cell += c;
  }
  if (cell || row.length) {
    end();
    out.push(row);
  }
  const head = out.shift();
  return out.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const num = (v, digits = 5) => (v === '' || v == null || !isFinite(v) ? null : +(+v).toPrecision(digits)),
  // trailing empty cells cost space for nothing
  trim = a => {
    while (a.length && (a.at(-1) === null || a.at(-1) === 0)) a.pop();
    return a;
  };
export function save(name, data) {
  const b = zlib.gzipSync(JSON.stringify(data), { level: 9 });
  fs.writeFileSync(path.join(OUT, name), b);
  console.log(`${name}: ${(b.length / 1024).toFixed(0)} KB`);
}

/* ---- names ---- */
const GREEK =
    'alf Alpha,bet Beta,gam Gamma,del Delta,eps Epsilon,zet Zeta,eta Eta,tet Theta,iot Iota,kap Kappa,lam Lambda,mu Mu,mu2 Mu2,nu Nu,nu2 Nu2,ksi Xi,xi Xi,omi Omicron,pi Pi,pi2 Pi2,rho Rho,sig Sigma,tau Tau,ups Upsilon,phi Phi,chi Chi,psi Psi,psi1 Psi1,ome Omega,ome1 Omega1',
  CON =
    'And Andromedae,Ant Antliae,Aps Apodis,Aqr Aquarii,Aql Aquilae,Ara Arae,Ari Arietis,Aur Aurigae,Boo Boötis,Cae Caeli,Cam Camelopardalis,Cnc Cancri,CVn Canum Venaticorum,CMa Canis Majoris,CMi Canis Minoris,Cap Capricorni,Car Carinae,Cas Cassiopeiae,Cen Centauri,Cep Cephei,Cet Ceti,Cha Chamaeleontis,Cir Circini,Col Columbae,Com Comae Berenices,CrA Coronae Australis,CrB Coronae Borealis,Crv Corvi,Crt Crateris,Cru Crucis,Cyg Cygni,Del Delphini,Dor Doradus,Dra Draconis,Equ Equulei,Eri Eridani,For Fornacis,Gem Geminorum,Gru Gruis,Her Herculis,Hor Horologii,Hya Hydrae,Hyi Hydri,Ind Indi,Lac Lacertae,Leo Leonis,LMi Leonis Minoris,Lep Leporis,Lib Librae,Lup Lupi,Lyn Lyncis,Lyr Lyrae,Men Mensae,Mic Microscopii,Mon Monocerotis,Mus Muscae,Nor Normae,Oct Octantis,Oph Ophiuchi,Ori Orionis,Pav Pavonis,Peg Pegasi,Per Persei,Phe Phoenicis,Pic Pictoris,Psc Piscium,PsA Piscis Austrini,Pup Puppis,Pyx Pyxidis,Ret Reticuli,Sge Sagittae,Sgr Sagittarii,Sco Scorpii,Scl Sculptoris,Sct Scuti,Ser Serpentis,Sex Sextantis,Tau Tauri,Tel Telescopii,Tri Trianguli,TrA Trianguli Australis,Tuc Tucanae,UMa Ursae Majoris,UMi Ursae Minoris,Vel Velorum,Vir Virginis,Vol Volantis,Vul Vulpeculae',
  dict = s =>
    new Map(
      s.split(',').map(x => {
        const i = x.indexOf(' ');
        return [x.slice(0, i), x.slice(i + 1)];
      }),
    ),
  greek = dict(GREEK),
  con = dict(CON);
/** "bet Pic b" -> "Beta Pictoris b". Other names stay as they are. */
export function spelled(name) {
  const w = name.split(' ');
  if (w.length < 2) return name;
  const i = w.findIndex((x, k) => k > 0 && k < 3 && con.has(x));
  if (i < 0) return name;
  w[i] = con.get(w[i]);
  if (greek.has(w[0])) w[0] = greek.get(w[0]);
  return w.join(' ');
}
const key = s =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/−/g, '-')
    .toLowerCase()
    .replace(/^gliese /, 'gj ')
    .replace(/[^a-z0-9+-]/g, '');

/** The names that the International Astronomical Union gave after public votes: key -> name. */
function given() {
  let t = got('iau.wiki', 'https://en.wikipedia.org/w/index.php?title=List_of_proper_names_of_exoplanets&action=raw').toString();
  t = t
    .slice(t.indexOf('<onlyinclude>'))
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[\s\S]*?<\/ref>/g, '')
    .replace(/\{\{(hamza|saltillo)\}\}/g, '’');
  const planet = new Map(),
    star = new Map(),
    // that list calls the pulsar's planets A, B and C, the archive b, c and d
    fix = s => s.replace(/(B1257\+12) ([ABC])$/, (_, p, l) => `${p} ${{ A: 'b', B: 'c', C: 'd' }[l]}`);
  for (const m of t.matchAll(/\n\|-\n\|\[\[([^|\]]+)\|([^\]]+)\]\]/g)) planet.set(key(fix(m[1])), m[2]);
  for (const m of t.matchAll(/\[\[([^|\]]+)(?:\|[^\]]+)?\]\](?: A)?\n\(([^)]+)\)/g)) star.set(key(m[1]), m[2]);
  return { planet, star };
}

/* ---- planets of other stars ---- */
const TAP = 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=csv&query=select+',
  HOW = [
    'Transit',
    'Radial Velocity',
    'Microlensing',
    'Imaging',
    'Transit Timing Variations',
    'Eclipse Timing Variations',
    'Astrometry',
    'Pulsar Timing',
    'Orbital Brightness Modulation',
    'Pulsation Timing Variations',
    'Disk Kinematics',
  ],
  COLS =
    'pl_name,pl_letter,hostname,hd_name,hip_name,tic_id,gaia_dr3_id,ra,dec,sy_dist,sy_snum,cb_flag,sy_vmag,sy_gaiamag,st_teff,st_rad,st_mass,st_lum,st_age,st_met,st_spectype,st_rotp,pl_controv_flag,disc_year,discoverymethod,disc_facility,pl_orbper,pl_orbsmax,pl_orbeccen,pl_orblper,pl_orbincl,pl_orbtper,pl_tranmid,pl_rade,pl_rade_reflink,pl_bmasse,pl_bmassprov,pl_eqt,pl_insol,pl_dens,pl_trueobliq,pl_projobliq,pl_angsep';

/** Companion suns from the Open Exoplanet Catalogue: host key -> the closest pair that the planets go round or live beside. */
function pairs() {
  const xml = zlib
      .gunzipSync(
        got('systems.xml.gz', 'https://raw.githubusercontent.com/OpenExoplanetCatalogue/oec_gzip/master/systems.xml.gz'),
      )
      .toString(),
    names = new Map(),
    text = (s, t) => s.match(new RegExp(`<${t}(?: [^>]*)?>([^<]+)</${t}>`))?.[1],
    n = (s, t) => num(text(s, t)),
    bare = s => s.replace(/<planet>[\s\S]*?<\/planet>/g, ''),
    of = x => {
      const own = bare(x);
      return [
        text(own, 'name') || null,
        n(own, 'mass'),
        n(own, 'radius'),
        n(own, 'temperature'),
        text(own, 'spectraltype') || null,
      ];
    };
  for (const s of xml.split('<system>').slice(1)) {
    const all = [...s.matchAll(/<name>([^<]+)<\/name>/g)].map(m => m[1].replace(/&apos;/g, "'").replace(/&amp;/g, '&')),
      // the innermost pair of stars: a <binary> that holds no other <binary>
      inner = s
        .split('<binary>')
        .slice(1)
        .map(b => b.split('</binary>')[0])
        .filter(b => (b.match(/<star>/g) || []).length >= 2)
        .map(b => {
          const own = bare(b.replace(/<star>[\s\S]*?<\/star>/g, ''));
          return {
            P: n(own, 'period'),
            a: n(own, 'semimajoraxis'),
            e: n(own, 'eccentricity'),
            i: n(own, 'inclination'),
            stars: b
              .split('<star>')
              .slice(1, 3)
              .map(x => of(x.split('</star>')[0])),
          };
        })[0];
    for (const x of all) names.set(key(x), { all, inner });
  }
  return names;
}

async function planets() {
  const list = rows(got('planets.csv', `${TAP}${COLS}+from+pscomppars`).toString()),
    iau = given(),
    oec = pairs(),
    also = new Map(), // the archive's name -> other names
    more = (k, v) => v && also.set(k, [...(also.get(k) || []), v]);
  for (const r of rows(got('keplernames.csv', TAP + '*+from+keplernames').toString())) {
    more(r.pl_name, r.koi_name.replace(/^K0*/, 'KOI-'));
    if (r.kepler_name !== r.pl_name) more(r.pl_name, r.kepler_name);
    more('star ' + r.pl_name, 'KIC ' + r.kepid);
  }
  for (const r of rows(got('k2names.csv', TAP + '*+from+k2names').toString())) {
    if (r.k2_name !== r.pl_name) more(r.pl_name, r.k2_name);
    more('star ' + r.pl_name, r.epic_id);
  }
  const hosts = new Map();
  for (const r of list) {
    if (!hosts.has(r.hostname)) hosts.set(r.hostname, []);
    hosts.get(r.hostname).push(r);
  }
  const places = [], // who found them
    where = f => (places.includes(f) ? places.indexOf(f) : places.push(f) - 1),
    votes = new Set(iau.planet.values()),
    out = [];
  let lost = 0;
  for (const [host, ps] of hosts) {
    const s = ps[0],
      d = +s.sy_dist;
    if (!d) {
      lost += ps.length; // nobody knows how far away: it cannot be placed
      continue;
    }
    const hip = s.hip_name.match(/HIP (\d+)/)?.[1],
      id = hip ? 'star:' + hip : s.gaia_dr3_id ? 'gaia:' + s.gaia_dr3_id.replace(/\D*DR3 /, '') : 'host:' + host,
      full = spelled(host),
      other = oec.get(key(host)) || oec.get(key(s.pl_name)),
      names = new Set([
        host,
        s.hd_name,
        s.hip_name,
        s.tic_id,
        iau.star.get(key(full)) || iau.star.get(key(host)),
        ...ps.flatMap(p => also.get('star ' + p.pl_name) || []),
        ...ps.flatMap(p => (also.get(p.pl_name) || []).filter(x => /^(Kepler|K2)-/.test(x)).map(x => x.replace(/ [a-i]$/, ''))),
      ]);
    for (const x of ['', undefined, full]) names.delete(x);
    // the second sun, when the planets go round both or it is close
    let pair = null;
    const b = other?.inner,
      both = s.cb_flag === '1';
    if (b && (both || (b.a && b.a < 200))) pair = trim([+both, b.P, b.a, b.e, b.i, ...b.stars[1]]);
    else if (both) pair = [1];
    out.push([
      id,
      full,
      [...names],
      fromRaDec(+s.ra, +s.dec, d).map(v => +v.toPrecision(9)),
      trim([
        num(s.st_teff, 4),
        num(s.st_rad, 4),
        num(s.st_mass, 4),
        num(s.st_lum, 4),
        num(s.st_age, 3),
        s.st_spectype || null,
        num(s.sy_vmag, 4),
        num(s.st_rotp, 4),
      ]),
      ps
        .sort((a, b) => (a.pl_letter < b.pl_letter ? -1 : 1))
        .map(p => {
          const name = spelled(p.pl_name),
            others = new Set([
              iau.planet.get(key(name)) || iau.planet.get(key(p.pl_name)),
              p.pl_name,
              ...(also.get(p.pl_name) || []),
            ]);
          others.delete(undefined);
          others.delete(name);
          return trim([
            name.startsWith(full) ? name.slice(full.length) : name,
            [...others],
            num(p.pl_orbper, 10),
            num(p.pl_orbsmax),
            num(p.pl_orbeccen, 4),
            num(p.pl_orblper, 4),
            num(p.pl_orbincl, 5),
            // days since 2000-01-01 12:00, when it passed in front of its star, and when it was closest to it
            p.pl_tranmid ? +(+p.pl_tranmid - 2451545).toFixed(4) : null,
            p.pl_orbtper ? +(+p.pl_orbtper - 2451545).toFixed(4) : null,
            num(p.pl_rade, 4),
            /CALCULATED/i.test(p.pl_rade_reflink) ? 1 : 0, // 1: not measured, worked out from the mass
            num(p.pl_bmasse, 4),
            { Msini: 1, 'M-R relationship': 2 }[p.pl_bmassprov] || 0, // 1: at least so much, 2: worked out from the size
            num(p.pl_eqt, 4),
            num(p.pl_insol, 4),
            +p.disc_year,
            HOW.indexOf(p.discoverymethod),
            where(p.disc_facility),
            num(p.pl_trueobliq || p.pl_projobliq, 3),
            +p.pl_controv_flag || 0,
          ]);
        }),
      pair,
    ]);
  }
  const off = s => Math.hypot(...s[3]);
  out.sort((a, b) => off(a) - off(b));
  save('core/worlds-planets.json.gz', { v: 1, date: new Date().toISOString().slice(0, 10), how: HOW, places, systems: out });
  const all = out.flatMap(s => s[5]);
  console.log(
    `${out.length} systems, ${all.length} planets, ${out.filter(s => s[6]).length} with a second sun, ${lost} left out without a distance`,
  );
  console.log(`${all.filter(p => p[1].some(x => votes.has(x))).length} of ${iau.planet.size} given names used`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const run = { planets };
  for (const j of jobs.length ? jobs : Object.keys(run)) await run[j]();
}
