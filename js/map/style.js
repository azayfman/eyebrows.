// How the map itself looks: photo, roads, borders, buildings and names. The "slot" layers mark where data is put in between.
export const DEM = {
  type: 'raster-dem',
  tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
  encoding: 'terrarium',
  tileSize: 512,
  maxzoom: 12, // the last step that covers the whole world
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
      {
        ...V,
        id: 'border',
        'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: {
          'line-color': '#f2ead8',
          'line-opacity': 0.5,
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 8, 1.4],
        },
      },
      {
        ...V,
        id: 'border4',
        'source-layer': 'boundary',
        minzoom: 4,
        filter: ['==', ['get', 'admin_level'], 4],
        paint: { 'line-color': '#f2ead8', 'line-opacity': 0.28, 'line-width': 0.8, 'line-dasharray': [3, 2] },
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
      {
        id: 'n-place',
        source: 'osm',
        'source-layer': 'place',
        type: 'symbol',
        minzoom: 4,
        filter: ['match', ['get', 'class'], ['city', 'town', 'village', 'suburb'], true, false],
        layout: {
          'text-field': NAME,
          'text-font': ['Noto Sans Regular'],
          'text-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4,
            ['match', ['get', 'class'], 'city', 12, 11],
            12,
            ['match', ['get', 'class'], 'city', 18, 'town', 14, 12],
          ],
          'symbol-sort-key': ['get', 'rank'],
          'text-max-width': 8,
        },
        paint: { 'text-color': '#f4efe3', 'text-halo-color': '#0b0910cc', 'text-halo-width': 1.5 },
      },
      {
        id: 'n-country',
        source: 'osm',
        'source-layer': 'place',
        type: 'symbol',
        maxzoom: 7,
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': NAME,
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 1, 11, 5, 16],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.1,
          'symbol-sort-key': ['get', 'rank'],
          'text-max-width': 7,
        },
        paint: { 'text-color': '#fffaf0', 'text-halo-color': '#0b0910cc', 'text-halo-width': 1.6 },
      },
    ],
  };
}
