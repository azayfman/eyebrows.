#!/usr/bin/env node
// Gets what the star files are made of and keeps it in a folder of its own, so that a second run asks for nothing again.
//   node scripts/universe/stars-fetch.mjs <folder>
// One request at a time, with a pause, as the archives ask for. Takes about an hour the first time.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) throw new Error('Which folder?');
for (const d of ['hyg', 'gaia', 'clusters', 'misc']) mkdirSync(join(dir, d), { recursive: true });
const TAP = 'https://gea.esac.esa.int/tap-server/tap/sync',
  pause = s => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, s * 1000);

/** curl, because it goes through whatever proxy the machine uses. */
function fetchTo(file, args, first) {
  const to = join(dir, file);
  if (existsSync(to) && statSync(to).size > 60) return;
  for (let go = 1; go <= 5; go++) {
    const t = Date.now();
    try {
      execFileSync('curl', ['-sSf', '-A', 'Mozilla/5.0', '-m', '1200', '-o', to + '.part', ...args], {
        stdio: ['ignore', 'ignore', 'inherit'],
      });
      const head = readFileSync(to + '.part')
        .subarray(0, 400)
        .toString();
      if (first && !head.startsWith(first)) throw new Error('not what was asked for: ' + head.slice(0, 200));
      renameSync(to + '.part', to);
      console.log(file, (statSync(to).size / 1e6).toFixed(1) + ' MB', ((Date.now() - t) / 1000).toFixed(0) + ' s');
      return pause(1.5);
    } catch (e) {
      console.log(file, 'try', go, String(e.message).slice(0, 200));
      pause(10 * go);
    }
  }
  throw new Error('Could not get ' + file);
}
const ask = (file, query, first) =>
  fetchTo(
    file,
    [
      '--data-urlencode',
      'REQUEST=doQuery',
      '--data-urlencode',
      'LANG=ADQL',
      '--data-urlencode',
      'FORMAT=csv',
      '--data-urlencode',
      'QUERY=' + query,
      TAP,
    ],
    first,
  );

fetchTo('hyg/hyg41.csv', ['https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv'], '"id"');
const COLS = `g.source_id, g.ra, g.dec, g.parallax, g.parallax_error, g.phot_g_mean_mag, g.bp_rp, g.teff_gspphot, g.ag_gspphot, d.r_med_geo, d.r_med_photogeo`,
  FROM = 'from gaiadr3.gaia_source as g left join external.gaiaedr3_distance as d on d.source_id = g.source_id',
  MOST = 50000; // rows that the archive gives in one answer: what is longer is cut off without a word
/** Asks for a range, and for its two halves when the answer is full. make(a, b): the query. */
function slices(name, a, b, digits, make, first) {
  const file = `gaia/${name}-${a.toFixed(digits)}-${b.toFixed(digits)}.csv`,
    to = join(dir, file);
  if (!existsSync(to + '.cut')) {
    ask(file, make(a, b), first);
    if (readFileSync(to, 'utf8').trim().split('\n').length - 1 < MOST) return;
    renameSync(to, to + '.cut');
  }
  const mid = +((a + b) / 2).toFixed(digits);
  slices(name, a, mid, digits, make, first);
  slices(name, mid, b, digits, make, first);
}
for (let h = 0; h < 125000; h += 25000)
  slices(
    'hip',
    h,
    h + 25000,
    0,
    (a, b) =>
      `select original_ext_source_id as hip, source_id from gaiadr3.hipparcos2_best_neighbour where original_ext_source_id >= ${a} and original_ext_source_id < ${b}`,
    'hip',
  );
// what it reads in the spectra of these stars (stars-heat.mjs)
for (let h = 0; h < 125000; h += 25000)
  slices(
    'lines',
    h,
    h + 25000,
    0,
    (a, b) =>
      `select h.original_ext_source_id as hip, a.teff_gspphot, a.teff_gspspec, a.teff_esphs, a.spectraltype_esphs from gaiadr3.hipparcos2_best_neighbour as h join gaiadr3.astrophysical_parameters as a on a.source_id = h.source_id where h.original_ext_source_id >= ${a} and h.original_ext_source_id < ${b}`,
    'hip',
  );
// how well it has measured them: ruwe is about 1 when it has, and more for close pairs and for stars that blind it (milkyway-stars.mjs)
for (let h = 0; h < 125000; h += 25000)
  slices(
    'sure',
    h,
    h + 25000,
    0,
    (a, b) =>
      `select h.original_ext_source_id as hip, g.parallax, g.parallax_error, g.ruwe from gaiadr3.hipparcos2_best_neighbour as h join gaiadr3.gaia_source as g on g.source_id = h.source_id where h.original_ext_source_id >= ${a} and h.original_ext_source_id < ${b}`,
    'hip',
  );
// the same for stars that are not in Hipparcos: milkyway.mjs writes down which ones it needs
if (existsSync(join(dir, 'gaia/sure-gaia.txt'))) {
  const want = readFileSync(join(dir, 'gaia/sure-gaia.txt'), 'utf8').match(/\d+/g);
  ask(
    'gaia/sure-gaia.csv',
    `select source_id, parallax, parallax_error, ruwe from gaiadr3.gaia_source where source_id in (${want.join(',')})`,
    'source_id',
  );
}
const stars = (name, a, b, more = '') =>
  slices(
    name,
    a,
    b,
    4,
    (x, y) => `select ${COLS} ${FROM} where g.phot_g_mean_mag >= ${x} and g.phot_g_mean_mag < ${y}${more}`,
    'source_id',
  );
// the faint ones of our own surroundings, to 100 parsecs …
for (let m = 12; m < 21; m += 1) stars('near', m, m + 1, ' and g.parallax >= 10 and g.parallax_over_error > 10');
// … everything that a good pair of binoculars shows from the Earth …
for (let [m, step] = [-3, 10.4]; m < 11.999;) {
  stars('g', m, +(m + step).toFixed(4));
  m = +(m + step).toFixed(4);
  step = m < 9 ? 0.4 : m < 10 ? 0.2 : m < 11 ? 0.05 : 0.025;
}
// … and a thinner share of what lies between 100 and 200 parsecs
for (let m = 12; m < 16.4; m += 0.5)
  stars('more', m, m + 0.5, ' and g.parallax >= 5 and g.parallax < 10 and g.parallax_over_error > 10');
fetchTo(
  'misc/hosts.csv',
  [
    '-G',
    '--data-urlencode',
    'format=csv',
    '--data-urlencode',
    'query=select hostname, hd_name, hip_name, gaia_dr3_id, ra, dec, sy_dist, sy_vmag, sy_gaiamag, st_spectype, st_teff, st_rad, st_mass, st_age, st_met, sy_snum, sy_pnum, sy_plx from pscomppars',
    'https://exoplanetarchive.ipac.caltech.edu/TAP/sync',
  ],
  'hostname',
);
fetchTo('clusters/globular.txt', ['https://people.smp.uq.edu.au/HolgerBaumgardt/globular/combined_table.txt'], '#');
fetchTo('clusters/harris.dat', ['https://physics.mcmaster.ca/~harris/mwgc.dat']);
