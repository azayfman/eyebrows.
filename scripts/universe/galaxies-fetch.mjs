// Downloads what the other galaxies scripts read: node scripts/universe/galaxies-fetch.mjs <download folder>
// About 3 GB. One request at a time to each server; what is there already is kept, so that it can be run again after a break.
import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const dl = process.argv[2];
if (!dl) throw Error('Which folder?');

/** The first or last bytes of a file as text. */
function part(file, end) {
  const n = Math.min(4000, statSync(file).size),
    b = Buffer.alloc(n),
    h = openSync(file, 'r');
  readSync(h, b, 0, n, end ? statSync(file).size - n : 0);
  closeSync(h);
  return b.toString('latin1');
}
/** Fetches a file unless it is there and whole. */
function get(name, url, whole = () => true, more = []) {
  const file = join(dl, name);
  mkdirSync(join(file, '..'), { recursive: true });
  for (let i = 0; i < 4; i++) {
    if (existsSync(file) && statSync(file).size > 1000 && whole(file)) return;
    console.log(name);
    try {
      execFileSync('curl', ['-fsSL', '--compressed', '-m', '3000', '-A', 'Mozilla/5.0', ...more, '-o', file, url], {
        stdio: 'inherit',
      });
    } catch {} // the next round tries again
  }
  console.log('NOT COMPLETE:', name);
}

const OPEN = 'https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/';
get('ngc/NGC.csv', OPEN + 'NGC.csv');
get('ngc/addendum.csv', OPEN + 'addendum.csv');
get('lv/comb_all.csv', 'https://github.com/apace7/local_volume_database/releases/download/v1.1.3/comb_all.csv');

/* tables of VizieR */
const viz = (name, ask) =>
  get(
    `vz/${name}.tsv`,
    `https://vizier.idia.ac.za/viz-bin/asu-tsv?-out.max=unlimited&${ask}`,
    f => !/STDB_ERR/.test(part(f, true)),
  );
viz('tmrs', '-source=J/ApJS/199/26/table3&-out=ID,RAJ2000,DEJ2000,Ktmag,logRe,b/a,type,cz,CAT');
viz('sixdf', '-source=VII/259/6dfgs&-out=6dFGS,RAJ2000,DEJ2000,bJmag,rFmag,cz,q_cz');
viz('cf3', '-source=J/AJ/152/50/table3&-out.all');
viz('cf4', '-source=J/ApJ/944/94/table2&-out=PGC,1PGC,Vcmb,DM,e_DM,RAJ2000,DEJ2000');
viz('abell', '-source=VII/110A/table3&-out=ACO,_RA.icrs,_DE.icrs,z,Rich,Dclass,m10,Count');
viz('abells', '-source=VII/110A/table4&-out=ACO,_RA.icrs,_DE.icrs,z,Rich,Dclass,m10,Count');
viz('mcxc', '-source=J/A%2BA/534/A109/mcxc&-out=MCXC,OName,AName,RAJ2000,DEJ2000,z,M500,R500');
viz('psz2', '-source=J/A%2BA/594/A27/psz2&-out=PSZ2,RAJ2000,DEJ2000,z,MSZ,MCXC');
for (let a = 0; a < 360; a += 5)
  viz(
    `glade${a}`,
    `-source=VII/291/gladep&-out=PGC,HyperLEDA,2MASS,RAJ2000,DEJ2000,Bmag,Kmag,zhelio,zcmb,dL,f_dL,M*&RAJ2000=${a}..${a + 5}&f_dL=>1&Type=G`,
  );
for (let a = 0; a < 360; a += 10)
  viz(`pgc${a}`, `-source=VII/237/pgc&-out=PGC,RAJ2000,DEJ2000,OType,MType,logD25,logR25,PA,ANames&RAJ2000=${a}..${a + 10}`);

/* Sloan Digital Sky Survey, release 18, in slices of redshift */
const SLICES = [
  0.002, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.075, 0.08, 0.09, 0.1, 0.11, 0.12, 0.13, 0.14, 0.16, 0.18, 0.2, 0.23, 0.27, 0.3,
  0.33, 0.36, 0.4, 0.44, 0.47, 0.5, 0.53, 0.56, 0.6, 0.65, 0.75,
];
SLICES.slice(1).forEach((z, i) =>
  get(
    `sdss/g${z.toFixed(3).replace(/0$/, '')}.csv`,
    'https://skyserver.sdss.org/dr18/SkyServerWS/SearchTools/SqlSearch',
    f => part(f).startsWith('#Table1'),
    [
      '-G',
      '--data-urlencode',
      'format=csv',
      '--data-urlencode',
      `cmd=select s.ra,s.dec,s.z,p.modelMag_g as g,p.modelMag_r as r,p.expAB_r as ab,p.expPhi_r as phi,p.petroR90_r as r90,p.fracDeV_r as dev,p.extinction_g as eg,p.extinction_r as er from SpecObj s join PhotoObjAll p on s.bestobjid=p.objid where s.class='GALAXY' and s.zwarning=0 and s.z >= ${SLICES[i]} and s.z < ${z}`,
    ],
  ),
);

/* Dark Energy Spectroscopic Instrument, first release */
for (const f of ['BGS_ANY_SGC', 'BGS_ANY_NGC', 'LRG_NGC', 'LRG_SGC', 'QSO_NGC', 'QSO_SGC'])
  get(
    `desi/${f}.fits`,
    `https://data.desi.lbl.gov/public/dr1/survey/catalogs/dr1/LSS/iron/LSScats/v1.5/${f}_clustering.dat.fits`,
    () => true,
    ['-C', '-'],
  );

/* the oldest light */
get(
  'cmb/smica.fits',
  'https://irsa.ipac.caltech.edu/data/Planck/release_3/all-sky-maps/maps/component-maps/cmb/COM_CMB_IQU-smica-nosz_2048_R3.00_full.fits',
);

/* photographs of the famous discs, for galaxies-looks.py. Needs core/galaxies.json.gz ("galaxies.mjs <folder> named") */
{
  const here = f => new URL('../../data/universe/' + f, import.meta.url),
    data = JSON.parse(gunzipSync(readFileSync(here('core/galaxies.json.gz')))),
    F = Object.fromEntries(data.fields.map((f, i) => [f, i])),
    list = [];
  for (const [id, by] of Object.entries(JSON.parse(readFileSync(here('galaxies/look/index.json'))))) {
    if (by.includes('GALEX')) continue; // see below
    const g = data.list.find(r => r[F.id] === id),
      wide = +((g[F.r] / 1000 / g[F.d]) * (180 / Math.PI) * 2.7).toFixed(4), // degrees
      n = Math.min(1400, Math.ceil((wide * 3600) / 0.27)),
      layer = by.startsWith('Sloan') ? 'sdss' : 'ls-dr10';
    list.push([id, g[F.ra], g[F.dec], wide]);
    get(
      `img/${id}.${layer}.jpg`,
      `https://www.legacysurvey.org/viewer/cutout.jpg?ra=${g[F.ra]}&dec=${g[F.dec]}&layer=${layer}&pixscale=${((wide * 3600) / n).toFixed(3)}&size=${n}`,
    );
  }
  writeFileSync(join(dl, 'img-list.json'), JSON.stringify(list));
}

/* the three that are too large on the sky for one good photograph: pictures in numbers from surveys of the whole sky, served by CDS
   Strasbourg. Wide (degrees) and fine (pixels) as SKY in galaxies-looks.py expects them */
{
  const SURVEYS = {
    dens: 'CDS/P/DM/I/355/gaiadr3', // how many stars Gaia has counted
    w1: 'CDS/P/allWISE/W1', // old stars
    nuv: 'CDS/P/GALEXGR6_7/NUV', // young stars
    w3: 'CDS/P/allWISE/W3', // dust
    w4: 'CDS/P/allWISE/W4', // dust that is heated in glowing clouds
  };
  for (const [id, ra, dec, wide, n, bands] of [
    ['LMC', 80.8938, -69.7561, 15.6, 1024, 'dens nuv w3 w4'],
    ['SMC', 13.1866, -72.8286, 7.2, 512, 'dens nuv w3 w4'],
    ['M33', 23.462, 30.6602, 1.6209, 1024, 'w1 nuv w3 w4'],
  ])
    for (const b of bands.split(' '))
      get(
        `sky/${id}.${b}.fits`,
        `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=${encodeURIComponent(SURVEYS[b])}&width=${n}&height=${n}&fov=${wide}&projection=TAN&coordsys=icrs&ra=${ra}&dec=${dec}&format=fits`,
      );
}
