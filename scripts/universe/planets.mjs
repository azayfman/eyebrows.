#!/usr/bin/env node
// Where the maps of the planets and moons come from, and how they are made. See docs/universe/planets.md.
//   node scripts/universe/planets.mjs get <folder>   downloads everything once (about 4 GB), one request at a time to a server
//   node scripts/universe/planets.mjs maps <folder>  makes data/universe/planets/ from it (python3 with numpy and Pillow does the pictures)
//   node scripts/universe/planets.mjs moons <folder> makes the list of all moons and of the large bodies beyond Neptune
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)),
  USGS = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/',
  SVS = 'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/',
  SSS = 'https://www.solarsystemscope.com/textures/download/',
  TREK = 'https://trek.nasa.gov/tiles/',
  GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/';

export const FILES = {
  // NASA Scientific Visualization Studio, CGI Moon Kit (public domain)
  'moon.tif': SVS + 'lroc_color_16bit_srgb_8k.tif',
  'moon-height.tif': SVS + 'ldem_16_uint.tif',
  // U.S. Geological Survey, Astrogeology (public domain)
  'io.tif': USGS + 'Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif',
  'europa.tif': USGS + 'Europa_Voyager_GalileoSSI_global_mosaic_500m.tif',
  'ganymede.tif': USGS + 'Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m.tif',
  'callisto.tif': USGS + 'Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif',
  'triton.tif': USGS + 'Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif',
  'pluto.tif': USGS + 'Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif',
  'pluto-height.tif': USGS + 'Pluto_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif',
  'charon.tif': USGS + 'Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif',
  'charon-height.tif': USGS + 'Charon_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif',
  'titan.tif': USGS + 'Titan_ISS_P19658_Mosaic_Global_4km.tif',
  'venus-ground.tif': USGS + 'Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m.tif',
  'mercury-height.tif': USGS + 'Mercury_Messenger_USGS_DEM_Global_665m_v2.tif',
  'ceres-height.tif': USGS + 'Ceres_Dawn_FC_HAMO_DTM_DLR_Global_60ppd_Oct2016.tif',
  'vesta-height.tif': USGS + 'Vesta_Dawn_HAMO_DTM_DLR_Global_48ppd.tif',
  // Cassini's scan across the rings, NASA/JPL/Space Science Institute (free to use with credit)
  'rings.tif': 'https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/pia11/pia11142/PIA11142.tif',
  // MOLA heights, NASA Planetary Data System (public domain)
  'mars-height.img': 'https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/megt90n000eb.img',
  // ETOPO 2022, NOAA (public domain)
  'earth-height.tif':
    'https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif',
  // Blue Marble Next Generation, every month of 2004, NASA Earth Observatory (public domain)
  ...Object.fromEntries(
    'january february march april may june july august september october november december'
      .split(' ')
      .map((name, i) => [
        `earth-month-${i + 1}.jpg`,
        `https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/${name}/world.2004${String(i + 1).padStart(2, '0')}.3x5400x2700.jpg`,
      ]),
  ),
  // Solar System Scope (CC BY 4.0)
  'jupiter.jpg': SSS + '8k_jupiter.jpg',
  'saturn.jpg': SSS + '8k_saturn.jpg',
  'uranus.jpg': SSS + '2k_uranus.jpg',
  'neptune.jpg': SSS + '2k_neptune.jpg',
  'venus.jpg': SSS + '4k_venus_atmosphere.jpg',
  'earth-clouds.jpg': SSS + '8k_earth_clouds.jpg',
  'earth-sea.tif': SSS + '8k_earth_specular_map.tif',
};
// Maps that NASA offers in tiles: [address, first level, columns, rows, size of a tile, ending]
export const TILES = {
  earth: [GIBS + 'BlueMarble_NextGeneration/default/2004-08-01/500m/', 4, 20, 10, 512, '.jpeg'], // it has only this one month
  'earth-night': [GIBS + 'VIIRS_Black_Marble/default/2016-01-01/500m/', 4, 20, 10, 512, '.png'],
  mars: [TREK + 'Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/default/default028mm/', 4, 32, 16, 256, '.jpg'],
  mercury: [
    TREK + 'Mercury/EQ/Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m/1.0.0/default/default028mm/',
    4,
    32,
    16,
    256,
    '.jpg',
  ],
  'mercury-colour': [
    TREK + 'Mercury/EQ/Mercury_MESSENGER_MDIS_Basemap_EnhancedColor_Mosaic_Global_665m/1.0.0/default/default028mm/',
    2,
    8,
    4,
    256,
    '.jpg',
  ],
  vesta: [TREK + 'Vesta/EQ/VestaHAMOLAMOBlend.eq/1.0.0/default/default028mm/', 3, 16, 8, 256, '.png'],
  enceladus: [TREK + 'Enceladus/EQ/Enceladus_Cassini_mosaic_global_110m/1.0.0/default/default028mm/', 3, 16, 8, 256, '.jpg'],
  tethys: [TREK + 'Tethys/EQ/TE_131203_DLR_basemap/1.0.0/default/default028mm/', 3, 16, 8, 256, '.jpg'],
  dione: [TREK + 'Dione/EQ/DI_120723_DLR_basemap/1.0.0/default/default028mm/', 3, 16, 8, 256, '.png'],
  rhea: [TREK + 'Rhea/EQ/RH_120803_DLR_basemap/1.0.0/default/default028mm/', 3, 16, 8, 256, '.jpg'],
  iapetus: [TREK + 'Iapetus/EQ/IA_080529_DLR_basemap/1.0.0/default/default028mm/', 3, 16, 8, 256, '.jpg'],
  mimas: [TREK + 'Mimas/EQ/MI_170630_DLR_basemap/1.0.0/default/default028mm/', 3, 16, 8, 256, '.jpg'],
  ceres: [TREK + 'Ceres/EQ/Ceres_Dawn_FC_DLR_global_59ppd_Feb2016/1.0.0/default/default028mm/', 4, 32, 16, 256, '.jpg'],
};

// Radii in km that JPL's table leaves out, from the discoverers' and Cassini's papers
const SIZES = Object.fromEntries(
  (
    'Himalia 85,Elara 40,Pasiphae 29,Carme 23,Sinope 19,Lysithea 21,Ananke 14,Leda 10.7,Themisto 4.5,Callirrhoe 4.8,Praxidike 3.5,Siarnaq 19.7,Albiorix 14.3,Paaliaq 12.5,Ymir 9.3,' +
    'Kiviuq 8.5,Tarvos 7.5,Ijiraq 6.5,Erriapus 5,Skathi 4,Mundilfari 3.5,Sycorax 78,Caliban 36,Prospero 25,Setebos 24,Stephano 16,Trinculo 9,Francisco 11,Margaret 10,Ferdinand 10,Nereid 170,' +
    'Halimede 31,Sao 22,Laomedeia 21,Psamathe 20,Neso 30,Proteus 209,Larissa 97,Galatea 88,Despina 75,Thalassa 41,Naiad 30,Hippocamp 17,Puck 81,Portia 68,Juliet 47,Belinda 45,' +
    'Cressida 40,Rosalind 36,Desdemona 32,Bianca 26,Ophelia 21,Cordelia 20,Perdita 15,Mab 12,Cupid 9,Nix 20,Hydra 19,Kerberos 6,Styx 5,Aegaeon 0.33,Anthe 0.9,S/2009 S1 0.15'
  )
    .split(',')
    .map(t => [t.replace(/ [\d.]+$/, ''), +t.match(/[\d.]+$/)[0]]),
);
// Large bodies beyond Neptune (and Ceres and Vesta): name for JPL, id, name, then radius (km), albedo, colour, hours for a turn, what is known besides.
// moons: name, radius, distance (km), days for a lap, and its number at JPL Horizons where that knows its orbit. rings: distance and width in km.
export const BIG = [
  ['1', '1 Ceres', 'Ceres', { r: 469.7, p: 0.09, c: '#8d8a86', rank: 72, h: 9.074, look: 'ceres' }],
  ['4', '4 Vesta', 'Vesta', { r: 262.7, p: 0.42, c: '#b9b0a4', rank: 66, h: 5.342, look: 'vesta' }],
  [
    '136199',
    'eris',
    'Eris',
    { r: 1163, p: 0.96, c: '#eeeae4', rank: 74, h: 378.9, moons: [['Dysnomia', 308, 37273, 15.786, 120136199]] },
  ],
  [
    '136108',
    'haumea',
    'Haumea',
    {
      r: 798,
      axes: [1161, 852, 513],
      p: 0.51,
      c: '#dfe3e6',
      rank: 72,
      h: 3.9155,
      moons: [
        ["Hi'iaka", 185, 49880, 49.46],
        ['Namaka', 75, 25657, 18.28],
      ],
      rings: [[2287, 70]],
    },
  ],
  [
    '136472',
    'makemake',
    'Makemake',
    { r: 715, p: 0.82, c: '#e2c3a4', rank: 72, h: 22.83, moons: [['Moon of Makemake', 87, 22250, 18.02]] },
  ],
  [
    '225088',
    'gonggong',
    'Gonggong',
    { r: 615, p: 0.14, c: '#a3614a', rank: 62, h: 44.81, moons: [['Xiangliu', 50, 24021, 25.22]] },
  ],
  [
    '50000',
    'quaoar',
    'Quaoar',
    {
      r: 545,
      p: 0.12,
      c: '#a87a62',
      rank: 62,
      h: 17.68,
      moons: [['Weywot', 85, 13289, 12.43, 120050000]],
      rings: [
        [4057, 120],
        [2520, 15],
      ],
    },
  ],
  ['90377', 'sedna', 'Sedna', { r: 498, p: 0.32, c: '#b8593c', rank: 68, h: 10.27 }],
  [
    '90482',
    'orcus',
    'Orcus',
    { r: 455, p: 0.23, c: '#b9b7b2', rank: 60, h: 13.19, moons: [['Vanth', 221, 8980, 9.539, 120090482]] },
  ],
  [
    '120347',
    'salacia',
    'Salacia',
    { r: 423, p: 0.042, c: '#6a615a', rank: 48, h: 6.09, moons: [['Actaea', 143, 5724, 5.494, 120120347]] },
  ],
  ['307261', '2002-ms4', 'Mani', { also: ['2002 MS4'], r: 398, p: 0.1, c: '#8a7a6c', rank: 45, h: 14.25 }],
  ['55565', '2002-aw197', 'Aya', { also: ['2002 AW197'], r: 384, p: 0.11, c: '#94705a', rank: 42, h: 8.78 }],
  ['174567', 'varda', 'Varda', { r: 370, p: 0.1, c: '#93715c', rank: 46, h: 11.82, moons: [['Ilmare', 163, 4809, 5.751]] }],
  ['532037', '2013-fy27', 'Chiminigagua', { also: ['2013 FY27'], r: 370, p: 0.17, c: '#a09488', rank: 40, h: 12 }],
  ['208996', '2003-az84', 'Achlys', { also: ['2003 AZ84'], r: 386, p: 0.097, c: '#807a74', rank: 42, h: 6.79 }],
  ['28978', 'ixion', 'Ixion', { r: 355, p: 0.11, c: '#8f6a56', rank: 48, h: 12.4 }],
];

/** Fetches a list of [address, file], one after the other on one connection, and only what is not there yet. */
function fetchAll(list) {
  list = list.filter(([, f]) => !existsSync(f) || !statSync(f).size);
  if (!list.length) return;
  list.forEach(([, f]) => mkdirSync(dirname(f), { recursive: true }));
  const cfg = list.map(([u, f]) => `url = "${u}"\noutput = "${f}.part"`).join('\n');
  execFileSync('curl', ['-sS', '-L', '--fail', '--retry', '3', '-A', 'Mozilla/5.0', '-K', '-'], {
    input: cfg,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}

const [what, dir] = process.argv.slice(2);
if (what && !dir) throw new Error('Which folder?');
if (what === 'get') {
  const { renameSync } = await import('node:fs');
  const take = list => {
    try {
      fetchAll(list);
    } catch (e) {
      console.error(String(e.message).split('\n')[0]);
    }
    for (const [, f] of list) if (existsSync(f + '.part')) renameSync(f + '.part', f);
  };
  for (const [f, u] of Object.entries(FILES)) (take([[u, join(dir, f)]]), console.log(f));
  for (const [id, [u, z, nx, ny, , end]] of Object.entries(TILES)) {
    for (let y = 0; y < ny; y++)
      take(Array.from({ length: nx }, (_, x) => [`${u}${z}/${y}/${x}${end}`, join(dir, id, `${y}-${x}${end}`)]));
    console.log(id);
  }
  writeFileSync(join(dir, 'tiles.json'), JSON.stringify(TILES));
} else if (what === 'maps') {
  execFileSync('python3', ['-I', join(HERE, 'planets.py'), dir, join(HERE, '../../data/universe')], { stdio: 'inherit' });
}
if (what === 'moons') {
  const { readFileSync } = await import('node:fs'),
    page = (f, url) => {
      fetchAll([[url, join(dir, f)]]);
      if (existsSync(join(dir, f + '.part'))) (writeFileSync(join(dir, f), readFileSync(join(dir, f + '.part'))), console.log(f));
      return readFileSync(join(dir, f), 'utf8');
    },
    rows = html =>
      [...html.replace(/<script[^]*?<\/script>/g, '').matchAll(/<tr[^]*?<\/tr>/g)].map(r =>
        [...r[0].matchAll(/<t[hd][^>]*>([^]*?)<\/t[hd]>/g)].map(c =>
          c[1]
            .replace(/<[^>]*>/g, ' ')
            .replace(/&nbsp;/g, ' ')
            .trim()
            .split(/\s{2,}/)[0]
            .trim(),
        ),
      ),
    // mean elements and sizes from JPL (public domain)
    elem = rows(page('sats-elem.html', 'https://ssd.jpl.nasa.gov/sats/elem/')).filter(r => r.length > 18 && /^\d+$/.test(r[0])),
    phys = new Map(
      rows(page('sats-phys.html', 'https://ssd.jpl.nasa.gov/sats/phys_par/'))
        .filter(r => /^\d{3,5}$/.test(r[2]))
        .map(r => [r[1], +r[4]]),
    ),
    num = t => (/\d/.test(t || '') ? +t.replace(/,/g, '') : 0),
    J = { '2000-01-01.5': 0, '2020-01-01.0': 7304.5, '2025-01-01.0': 9131.5, '2009-02-26.03': 3343.53 };
  // The table gives the kind of orbit and a first guess. The numbers themselves are fitted to JPL Horizons, see moonfit.mjs
  const { fit, numbers, EPOCH, orbit } = await import('./moonfit.mjs'),
    ids = numbers(page('horizons-bodies.txt', "https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='MB'")),
    turn = v => +(((v % 360) + 360) % 360).toFixed(4),
    sig = (v, n) => +v.toPrecision(n);
  const table = elem
      .filter((r, i, all) => r[2] !== 'Moon' && all.findIndex(o => o[2] === r[2]) === i)
      .map(r => {
        if (!(r[6] in J)) throw new Error('unknown epoch ' + r[6]);
        const size = phys.get(r[2]) || SIZES[r[2]];
        const inc = num(r[11]),
          rate = years => (years ? 360 / (years * 365.25) : 0);
        // name, planet, a (km), e, argument of the closest point, mean anomaly, tilt, node, days from one closest point to the next,
        // degrees a day that the closest point and the node turn, plane, day of these numbers, radius
        return [
          r[2],
          r[1].toLowerCase(),
          num(r[7]),
          num(r[8]),
          num(r[9]),
          num(r[10]),
          inc,
          num(r[12]),
          num(r[13]),
          rate(num(r[14])),
          (inc < 90 ? -1 : 1) * rate(num(r[15])),
          r[5] === 'ecliptic' ? 0 : r[5] === 'Laplace' ? [num(r[16]), num(r[17])] : 1,
          J[r[6]],
          size || 0,
        ];
      }),
    moons = [],
    big = [];
  // Known to JPL, but in none of its tables of orbits: a lump of 300 m in the B ring of Saturn that Cassini saw once, by its shadow. Its
  // distance is measured, the time for a lap follows from it, and where on its ring it is nobody knows
  // (https://ssd.jpl.nasa.gov/sats/discovery.html, IAU Circular 9091)
  const unplaced = [['S2009_S_1', 'saturn', 117000, 0, 0, 0, 0, 0, 0.471, 0, 0, [40.6, 83.5], EPOCH, 0.15, 180]];
  for (const row of table) {
    const id = ids(row[0]);
    if (!id) throw new Error('Horizons has no ' + row[0]);
    const { p, err } = await fit(dir, row, id, true),
      [a, e, inc, node, w, ma, n, dw, dn, ...swings] = p;
    // at the end: how many degrees it can be off, then the slow swings (sine and cosine part in degrees, turns a day)
    moons.push([
      row[0],
      row[1],
      Math.round(a),
      +e.toFixed(6),
      turn(w),
      turn(ma),
      +inc.toFixed(4),
      turn(node),
      sig(360 / n, 11),
      sig(dw, 7),
      sig(dn, 7),
      row[11],
      EPOCH,
      row[13],
      Math.max(0.1, sig(err, 2)),
      ...swings.map((x, i) => (i % 3 === 2 ? sig(x, 7) : +x.toFixed(3))),
    ]);
  }
  const last = moons.findLastIndex(m => m[1] === 'saturn') + 1;
  moons.splice(last, 0, ...unplaced);
  for (const [des, id, name, more] of BIG) {
    for (const m of more.moons || []) if (m[4]) m[4] = await orbit(dir, m[4], des);
    const o = JSON.parse(
        page(
          `sbdb-${des.replace(/\W/g, '_')}.json`,
          `https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=${encodeURIComponent(des)}&full-prec=1`,
        ),
      ).orbit,
      e = Object.fromEntries(o.elements.map(x => [x.name, +x.value]));
    big.push({ id, name, el: [e.a, e.e, e.i, e.om, e.w, e.ma, e.per, +o.epoch - 2451545], ...more });
  }
  writeFileSync(
    join(HERE, '../../data/universe/core/planets-moons.json'),
    JSON.stringify({ moons, big }).replace(/\],\[/g, '],\n['),
  );
  console.log(moons.length, 'moons,', moons.filter(m => m[13]).length, 'with a size,', big.length, 'large bodies');
}
