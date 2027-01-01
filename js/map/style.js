// How the map itself looks: photo, roads, borders, buildings and names. The "slot" layers mark where data is put in between.
import { imperial } from '../core/units.js';
import { compact, h } from '../core/dom.js';
import { saving } from '../core/saver.js';

export const DEM = {
  type: 'raster-dem',
  tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
  encoding: 'terrarium',
  tileSize: 512,
  /* Step 12 covers the whole world. Closer ones are only there for some countries: for the rest the server says "not found", and the
     map library then takes the last step there is. Each tile is 60 to 200 kB, so a phone stops one step earlier. */
  maxzoom: saving() ? 12 : compact() ? 13 : 14,
  attribution: '<a href="https://mapterhorn.com/attribution">Elevation: Mapterhorn</a>',
};
// Two servers with the same pictures. Browsers fetch only six at a time from each, so two are twice as fast.
// blankTile=false: where there is no photo from this close, the answer is "not found" and not a grey square that says so.
const PHOTO = 'arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false',
  EVERYWHERE = 13; // down to this step there is a photo of the whole world, from there on only of some places
export const SATELLITE = {
  type: 'raster',
  tiles: ['photo://server.' + PHOTO, 'photo://services.' + PHOTO], // fetched by photo() below
  tileSize: 256,
  maxzoom: 19,
  attribution: 'Imagery: Esri, Maxar, Earthstar Geographics',
};
/** The real address of a photo. */
export const photoAt = url => url.replace('photo:', 'https:');
/**
 * Fetches a photo for the map library. A page may not read the server's "not found", it looks like a lost connection. The library
 * has to know, because only then it takes the last real photo from further away and enlarges it.
 */
export async function photo({ url }, stop) {
  const none = status => Object.assign(new Error('There is no photo of this spot from this close.'), { status });
  let r;
  try {
    r = await fetch(photoAt(url), { headers: { accept: 'image/webp,*/*' }, signal: stop.signal });
  } catch (e) {
    throw e.name === 'AbortError' || +/tile\/(\d+)/.exec(url)[1] <= EVERYWHERE ? e : none(404);
  }
  if (!r.ok) throw none(r.status);
  return { data: await r.arrayBuffer(), cacheControl: r.headers.get('cache-control'), expires: r.headers.get('expires') };
}
const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']];
/* A name stands on its spot. When something else is there already it moves above, below or beside it. */
const BESIDE = [
  ['center', 0, 0],
  ['bottom', 0, -0.9],
  ['top', 0, 0.9],
  ['left', 0.9, 0],
  ['right', -0.9, 0],
  ['bottom-left', 0.5, -0.6],
  ['bottom-right', -0.5, -0.6],
  ['top-left', 0.5, 0.6],
  ['top-right', -0.5, 0.6],
].flatMap(([side, x, y]) => [side, [x, y]]);
const color = c => ['to-color', c];
const TALL = ['coalesce', ['get', 'render_height'], 6];
const STONE = [
  'interpolate',
  ['linear'],
  TALL,
  0,
  color('#d9d2c4'),
  30,
  color('#cfcbc3'),
  90,
  color('#b9c0c9'),
  250,
  color('#a3b4c8'),
];
/* Colours in the map data are often plain "black" or "yellow". Mixed with grey they look like walls. */
const soft = c => ['interpolate', ['linear'], 0.6, 0, c, 1, color('#c6c6c4')];
/** What stands at a mountain: its name and height. */
export const peakText = feet => [
  'concat',
  NAME,
  [
    'case',
    ['has', 'ele'],
    [
      'concat',
      '\n',
      ['number-format', feet ? ['*', ['get', 'ele'], 3.28084] : ['get', 'ele'], { 'max-fraction-digits': 0 }],
      feet ? ' ft' : ' m',
    ],
    '',
  ],
];
/* All names, the least important first: where two do not fit side by side, the one further down in this list stays. */
function names() {
  const is = (k, ...l) => ['match', ['get', k], l, true, false],
    point = ['==', ['geometry-type'], 'Point'],
    line = ['==', ['geometry-type'], 'LineString'],
    // the map data number the things in each square, the best known first. Further away only the first few are named
    first = (...steps) => ['<=', ['coalesce', ['get', 'rank'], 1], ['step', ['zoom'], ...steps]],
    label = (id, from, { text = NAME, font = 'Regular', size = 12, tint = '#f4efe3', halo = 1.5, layout, ...o }) => ({
      id: 'n-' + id,
      source: 'osm',
      'source-layer': from,
      type: 'symbol',
      ...o,
      layout: {
        'text-field': text,
        'text-font': ['Noto Sans ' + font],
        'text-size': size,
        'text-max-width': 8,
        'symbol-sort-key': ['coalesce', ['get', 'rank'], 1],
        ...layout,
      },
      paint: { 'text-color': tint, 'text-halo-color': '#0b0910cc', 'text-halo-width': halo },
    }),
    along = { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-max-angle': 35 },
    blue = { tint: '#b4d8f7', font: 'Italic' };
  return [
    label('river', 'waterway', {
      ...blue,
      minzoom: 8,
      filter: ['all', line, ['has', 'name'], is('class', 'river', 'canal')],
      layout: along,
    }),
    label('peak', 'mountain_peak', {
      text: peakText(imperial()),
      tint: '#e6d3bd',
      minzoom: 8,
      filter: ['all', ['has', 'name'], first(1, 11, 2, 12, 4, 13, 20)],
    }),
    label('hood', 'place', {
      tint: '#ddd5e8',
      minzoom: 13.2,
      filter: is('class', 'quarter', 'neighbourhood', 'hamlet', 'island'),
    }),
    label('known', 'poi', {
      tint: '#f5d9ae',
      minzoom: 14,
      filter: [
        'all',
        ['has', 'name'],
        [
          'any',
          is('class', 'museum', 'castle', 'stadium', 'monument', 'attraction', 'zoo', 'aquarium', 'theatre', 'ferry_terminal'),
          is('subclass', 'hospital', 'university', 'townhall', 'diplomatic'),
        ],
        first(2, 15, 4, 16, 12, 17, 60),
      ],
    }),
    label('station', 'poi', {
      tint: '#cfe0ff',
      minzoom: 14,
      filter: [
        'all',
        ['has', 'name'],
        is('subclass', 'station', 'halt', 'subway'),
        is('class', 'railway'),
        first(1, 15, 3, 16, 60),
      ],
    }),
    label('park', 'park', {
      tint: '#bfe6b4',
      minzoom: 6,
      filter: [
        'all',
        point,
        ['has', 'name'],
        ['any', is('class', 'national_park'), ['>=', ['zoom'], 11]],
        first(1, 8, 2, 10, 3, 12, 8),
      ],
    }),
    // a lake carries its name along its middle, a sea has it on one spot
    label('lake', 'water_name', { ...blue, minzoom: 4, filter: line, layout: { 'symbol-placement': 'line-center' } }),
    label('sea', 'water_name', {
      ...blue,
      filter: ['all', point, ['any', is('class', 'ocean', 'sea'), ['>=', ['zoom'], 5]]],
      size: ['interpolate', ['linear'], ['zoom'], 1, 11, 6, 15],
      layout: { 'text-letter-spacing': 0.08 },
    }),
    label('air', 'aerodrome_label', {
      text: ['concat', NAME, ['case', ['has', 'iata'], ['concat', ' (', ['get', 'iata'], ')'], '']],
      tint: '#c9d4ff',
      minzoom: 8,
      filter: ['all', ['has', 'name'], ['any', is('class', 'international'), ['>=', ['zoom'], 11]]],
      layout: { 'text-variable-anchor-offset': BESIDE },
    }),
    label('state', 'place', {
      // two sides have their own name for it, and it is not for the map to choose: it stands there once, as Crimea
      text: ['case', ['in', 'Crimea', NAME], 'Crimea', NAME],
      tint: '#d8c9ee',
      minzoom: 3,
      maxzoom: 8,
      filter: [
        'all',
        is('class', 'state', 'province'),
        ['!=', ['get', 'name:en'], 'Autonomous Republic of Crimea'],
        first(2, 4, 3, 5, 9),
      ],
      size: ['interpolate', ['linear'], ['zoom'], 3, 11, 7, 15],
      layout: { 'text-letter-spacing': 0.12, 'text-variable-anchor-offset': BESIDE },
    }),
    label('place', 'place', {
      minzoom: 4,
      filter: is('class', 'city', 'town', 'village', 'suburb'),
      size: [
        'interpolate',
        ['linear'],
        ['zoom'],
        4,
        ['match', ['get', 'class'], 'city', 12, 11],
        12,
        ['match', ['get', 'class'], 'city', 18, 'town', 14, 12],
      ],
      layout: { 'text-variable-anchor-offset': BESIDE },
    }),
    label('country', 'place', {
      font: 'Bold',
      tint: '#fffaf0',
      halo: 1.6,
      maxzoom: 7,
      filter: is('class', 'country'),
      size: ['interpolate', ['linear'], ['zoom'], 1, 11, 5, 16],
      layout: { 'text-transform': 'uppercase', 'text-letter-spacing': 0.1, 'text-max-width': 7 },
    }),
  ];
}
export function baseStyle({ globe = true } = {}) {
  const V = { source: 'osm', type: 'line' },
    road = (id, cls, w, color, minzoom) => ({
      ...V,
      id,
      'source-layer': 'transportation',
      minzoom,
      filter: ['match', ['get', 'class'], cls, true, false],
      paint: {
        'line-color': color,
        // from close up the photo shows the road itself
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.55, 16, 0.22],
        'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 6, w / 5, 12, w, 18, w * 9],
      },
    });
  return {
    version: 8,
    projection: { type: globe ? 'globe' : 'mercator' },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sky: {
      'sky-color': ['interpolate', ['linear'], ['zoom'], 6, '#0d0916', 11, '#4f86c6'],
      'horizon-color': ['interpolate', ['linear'], ['zoom'], 6, '#5d4a80', 11, '#cfe0f0'],
      'fog-color': ['interpolate', ['linear'], ['zoom'], 6, '#0b0910', 11, '#c4d6e8'],
      'fog-ground-blend': 0.75,
      'horizon-fog-blend': 0.6,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 5, 0.7, 8, 0],
    },
    light: { anchor: 'viewport', position: [1.15, 210, 30], color: '#fff6e6', intensity: 0.42 }, // the glow around the globe follows it too
    sources: { sat: SATELLITE, osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }, dem: DEM, relief: DEM },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#231d2f' } },
      { id: 'water', source: 'osm', 'source-layer': 'water', type: 'fill', paint: { 'fill-color': '#130f1b' } },
      {
        id: 'sat',
        source: 'sat',
        type: 'raster',
        // muted from far away, so that the data stands out; true colours from close up
        paint: {
          'raster-saturation': ['interpolate', ['linear'], ['zoom'], 5, -0.25, 11, 0.05],
          'raster-brightness-max': ['interpolate', ['linear'], ['zoom'], 5, 0.88, 11, 1],
          'raster-contrast': 0.06,
          'raster-fade-duration': 120,
        },
      },
      {
        id: 'shade',
        source: 'relief', // the same pictures, but shading needs them in another size than the mountains do
        type: 'hillshade',
        layout: { visibility: 'none' },
        paint: { 'hillshade-exaggeration': 0.6, 'hillshade-shadow-color': '#000', 'hillshade-highlight-color': '#fff' },
      },
      { id: 'slot-raster', type: 'background', layout: { visibility: 'none' } },
      { id: 'slot-area', type: 'background', layout: { visibility: 'none' } },
      road('r3', ['minor', 'service', 'track'], 0.5, '#d3cde0', 14),
      road('r2', ['secondary', 'tertiary'], 0.8, '#e5e1ee', 11),
      road('r1', ['motorway', 'trunk', 'primary'], 1.3, '#f3dfb7', 7),
      ...[
        ['border', ['!=', ['get', 'disputed'], 1]],
        ['border-disputed', ['==', ['get', 'disputed'], 1], [2, 2.5]], // broken: not everybody agrees on it
      ].map(([id, which, dash]) => ({
        ...V,
        id,
        'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1], which],
        paint: {
          'line-color': '#f2ead8',
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 2, 0.5, 5, 0.8],
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 5, 1.5, 9, 2.2],
          ...(dash && { 'line-dasharray': dash }),
        },
      })),
      {
        ...V,
        id: 'border4',
        'source-layer': 'boundary',
        minzoom: 3,
        filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        paint: {
          'line-color': '#dccdf2',
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.4, 5, 0.65],
          'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 6, 1.1, 10, 1.8],
          'line-dasharray': [3, 2],
        },
      },
      // under the buildings, so that a street name does not float in front of a tower
      {
        id: 'n-road',
        source: 'osm',
        'source-layer': 'transportation_name',
        type: 'symbol',
        minzoom: 14.5,
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 420,
          'text-field': NAME,
          'text-font': ['Noto Sans Regular'],
          'text-size': 12,
        },
        paint: { 'text-color': '#f1eef6', 'text-halo-color': '#0b0910', 'text-halo-width': 1.4 },
      },
      {
        id: 'b3d',
        source: 'osm',
        'source-layer': 'building',
        type: 'fill-extrusion',
        minzoom: 14,
        filter: ['!=', ['get', 'hide_3d'], true],
        paint: {
          'fill-extrusion-color': ['case', ['has', 'colour'], soft(['to-color', ['get', 'colour'], color('#cfcbc3')]), STONE],
          // they rise out of the ground on the way in
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.8, TALL],
          'fill-extrusion-base': [
            'interpolate',
            ['linear'],
            ['zoom'],
            14,
            0,
            14.8,
            ['coalesce', ['get', 'render_min_height'], 0],
          ],
          'fill-extrusion-opacity': 1,
          'fill-extrusion-vertical-gradient': true,
        },
      },
      { id: 'slot-line', type: 'background', layout: { visibility: 'none' } },
      { id: 'slot-top', type: 'background', layout: { visibility: 'none' } },
      ...names(),
    ],
  };
}

/**
 * Puts the scale bar on a map, at most so many points long. It holds for the middle of the part that is free: the one of the library
 * measures in the middle of the window, and beside a board or a card that is the edge of the globe, or the sky. It and the heights of
 * mountains follow the unit chosen in Settings.
 */
export function scaleBar(map, most = 100) {
  const el = h('div', { class: 'maplibregl-ctrl maplibregl-ctrl-scale' }),
    HALF = 20, // a short piece in the middle: a long one would bend with the globe
    draw = () => {
      const c = map.project(map.getCenter()),
        at = x => map.unproject([c.x + x, c.y]),
        metres = at(-HALF).distanceTo(at(HALF)) / (2 * HALF); // in one point
      if (!(metres > 0)) return;
      const [name, one] = imperial()
          ? metres * most > 1609
            ? ['mi', 1609.344]
            : ['ft', 0.3048]
          : metres * most >= 1000
            ? ['km', 1000]
            : ['m', 1],
        room = (metres * most) / one,
        ten = 10 ** Math.floor(Math.log10(room)),
        n = ten * [5, 3, 2, 1].find(x => x * ten <= room * 1.0001);
      el.style.width = (n * one) / metres + 'px';
      const text = `${+n.toPrecision(2)} ${name}`;
      if (el.textContent !== text) el.textContent = text;
    };
  map.addControl({ onAdd: () => el, onRemove: () => el.remove() }, 'bottom-left');
  for (const e of ['move', 'projectiontransition', 'resize']) map.on(e, draw);
  draw();
  addEventListener('hb:units', () => {
    draw();
    if (map.getLayer('n-peak')) map.setLayoutProperty('n-peak', 'text-field', peakText(imperial()));
  });
}
