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
  earth: [GIBS + 'BlueMarble_NextGeneration/default/2004-12-01/500m/', 4, 20, 10, 512, '.jpeg'],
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
