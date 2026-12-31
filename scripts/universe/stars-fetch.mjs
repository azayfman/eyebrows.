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
ask('gaia/hip.csv', 'select original_ext_source_id as hip, source_id from gaiadr3.hipparcos2_best_neighbour', 'hip');

const COLS = `g.source_id, g.ra, g.dec, g.parallax, g.parallax_error, g.phot_g_mean_mag, g.bp_rp, g.teff_gspphot, g.ag_gspphot, d.r_med_geo, d.r_med_photogeo`,
  FROM = 'from gaiadr3.gaia_source as g left join external.gaiaedr3_distance as d on d.source_id = g.source_id',
  slice = (name, a, b, more = '') =>
    ask(
      `gaia/${name}-${a.toFixed(3)}.csv`,
      `select ${COLS} ${FROM} where g.phot_g_mean_mag >= ${a.toFixed(3)} and g.phot_g_mean_mag < ${b.toFixed(3)}${more}`,
      'source_id',
    );
// everything that a good pair of binoculars shows from the Earth …
for (let [m, step] = [-3, 10.5]; m < 11.999;) {
  slice('g', m, m + step);
  m += step;
  step = m < 9 ? 0.5 : m < 10 ? 0.25 : m < 11 ? 0.1 : 0.05;
}
// … and the faint ones of our own surroundings, to 100 parsecs
for (let m = 12; m < 21; m += 1) slice('near', m, m + 1, ' and g.parallax >= 10 and g.parallax_over_error > 10');
// … a thinner share of what lies between 100 and 200 parsecs …
for (const [a, b] of [
  [12, 14],
  [14, 15],
  [15, 15.7],
  [15.7, 16.5],
])
  slice('more', a, b, ' and g.parallax >= 5 and g.parallax < 10 and g.parallax_over_error > 10');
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
