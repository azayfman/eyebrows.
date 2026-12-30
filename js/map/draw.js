// Puts a layer's data on a MapLibre map. Source "L-<layer>" is the whole world, "V-<layer>" the part in view from close up.
import { LAYERS } from './layers.js';

const point = (c, properties) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties });
export const collect = features => ({ type: 'FeatureCollection', features });
/* Each point carries only its number; the rest is looked up when somebody asks. */
const asPoints = d =>
  collect(
    Array.from({ length: d.n }, (_, i) => {
      const p = { i };
      if (d.colors) p.c = d.colors[i];
      if (d.size) p.s = d.size[i];
      if (d.weight) p.w = d.weight[i];
      if (d.arrows) [p.r, p.z] = d.arrows[i];
      return point([d.lon[i], d.lat[i]], p);
    }),
  );
const big = (least, most) => ['interpolate', ['linear'], ['get', 's'], 0, least, 1, most];
/* Outlines that point up, drawn once for each colour. */
const SHAPES = {
  // prettier-ignore
  plane: [[0, -17], [3, -6], [17, 3], [17, 7], [3, 3], [2, 12], [7, 16], [7, 18], [0, 16], [-7, 18], [-7, 16], [-2, 12], [-3, 3], [-17, 7], [-17, 3], [-3, -6]],
  // prettier-ignore
  ship: [[0, -17], [6, -8], [6, 14], [-6, 14], [-6, -8]],
  // prettier-ignore
  arrow: [[0, -16], [8, 0], [2, -2], [2, 16], [-2, 16], [-2, -2], [-8, 0]],
};

export function drawer(map) {
  const clustered = {}; // source -> whether it was made with clusters, which cannot be changed later
  const layersOf = sid => map.getStyle().layers.filter(l => l.source === sid);
  function drop(sid) {
    for (const l of layersOf(sid)) map.removeLayer(l.id);
    if (map.getSource(sid)) map.removeSource(sid);
    delete clustered[sid];
  }
  /** Gives a source new data, or makes it together with its layers. */
  function put(sid, data, make, spec = {}) {
    const had = map.getSource(sid);
    if (had) return had.setData(data);
    map.addSource(sid, { type: 'geojson', data, ...spec });
    make();
  }
  function icon(name, color) {
    const id = name + color;
    if (map.hasImage(id)) return id;
    const c = document.createElement('canvas');
    c.width = c.height = 44;
    const g = c.getContext('2d');
    g.translate(22, 22);
    g.lineJoin = 'round';
    g.beginPath();
    for (const [x, y] of SHAPES[name]) g.lineTo(x, y);
    g.closePath();
    g.lineWidth = 4;
    g.strokeStyle = '#0b0f1a';
    g.stroke();
    g.fillStyle = color;
    g.fill();
    map.addImage(id, g.getImageData(0, 0, 44, 44), { pixelRatio: 2 });
    return id;
  }
  /* A dot in the middle of an area. From far away the area itself is too small to be seen. */
  const middle = ({ geometry: g, properties }) => {
    const l = g.coordinates.flat(g.type === 'Polygon' ? 1 : 2),
      mid = k => (Math.min(...l.map(c => c[k])) + Math.max(...l.map(c => c[k]))) / 2;
    return point([mid(0), mid(1)], properties);
  };
  function areas(sid, d) {
    put(
      sid,
      d.dots ? collect([...d.fc.features, ...d.fc.features.map(middle)]) : d.fc,
      () => {
        const color = ['get', 'color'];
        map.addLayer(
          { id: sid + '-f', type: 'fill', source: sid, paint: { 'fill-color': color, 'fill-opacity': 0.42 } },
          'slot-line',
        );
        map.addLayer(
          { id: sid + '-l', type: 'line', source: sid, paint: { 'line-color': color, 'line-width': 1.2 } },
          'slot-line',
        );
        if (d.dots)
          map.addLayer({
            id: sid + '-p',
            type: 'circle',
            source: sid,
            maxzoom: 9,
            filter: ['==', ['geometry-type'], 'Point'],
            paint: {
              'circle-color': color,
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 2.6, 3, 3.8, 9, 5],
              'circle-stroke-color': '#0b0f1a',
              'circle-stroke-width': 1.3,
            },
          });
      },
      d.attribution && { attribution: d.attribution },
    );
  }
  function lines(sid, d, color) {
    put(sid, d.fc, () => {
      map.addLayer(
        {
          id: sid + '-l',
          type: 'line',
          source: sid,
          paint: {
            'line-color': ['coalesce', ['get', 'color'], color],
            'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.1, 8, 2.6],
            'line-opacity': 0.85,
          },
        },
        'slot-top',
      );
      // a wider, invisible line, so that a thin one is easy to hit
      map.addLayer(
        { id: sid + '-hit', type: 'line', source: sid, paint: { 'line-color': '#000', 'line-opacity': 0.001, 'line-width': 12 } },
        'slot-top',
      );
    });
  }
  function counts(sid, d, color) {
    const total = d.weight ? ['get', 'w'] : ['get', 'point_count'],
      filter = d.weight ? ['>', ['get', 'w'], 0] : ['has', 'point_count'];
    map.addLayer({
      id: sid + '-c',
      type: 'circle',
      source: sid,
      filter,
      paint: {
        'circle-color': '#0b0f1ae0',
        'circle-stroke-color': color,
        'circle-stroke-width': 1.8,
        'circle-radius': ['interpolate', ['linear'], ['log10', total], 0, 9, 2, 14, 4, 20, 6, 28],
      },
    });
    map.addLayer({
      id: sid + '-n',
      type: 'symbol',
      source: sid,
      filter,
      layout: {
        'text-field': [
          'case',
          ['>=', total, 1e6],
          ['concat', ['number-format', ['/', total, 1e6], { 'max-fraction-digits': 1 }], 'M'],
          ['>=', total, 1e4],
          ['concat', ['number-format', ['/', total, 1e3], { 'max-fraction-digits': 0 }], 'k'],
          ['number-format', total, {}],
        ],
        'text-font': ['Noto Sans Bold'],
        'text-size': 11,
        'text-allow-overlap': false,
      },
      paint: { 'text-color': '#fff' },
    });
  }
  function points(sid, d, color) {
    const cluster = !d.nocluster && !d.arrows && d.n > 120;
    if (map.getSource(sid) && clustered[sid] !== cluster) drop(sid);
    clustered[sid] = cluster;
    put(
      sid,
      asPoints(d),
      () => {
        if (cluster || d.weight) counts(sid, d, color);
        if (d.weight) return;
        if (d.arrows)
          return map.addLayer({
            id: sid + '-p',
            type: 'symbol',
            source: sid,
            layout: {
              'icon-image': icon(d.icon || 'arrow', color),
              'icon-rotate': ['get', 'r'],
              'icon-size': ['get', 'z'],
              'icon-rotation-alignment': 'map',
              'icon-allow-overlap': true,
            },
          });
        map.addLayer({
          id: sid + '-p',
          type: 'circle',
          source: sid,
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': d.colors ? ['get', 'c'] : color,
            // small from far away, where many of them share a little room
            'circle-radius': d.size
              ? ['interpolate', ['linear'], ['zoom'], 0, big(2, 11), 3, big(2.5, 17), 6, big(3, 26)]
              : ['interpolate', ['linear'], ['zoom'], ...(d.grow || [0, 2.6, 3, 3.8, 10, 5.5, 16, 8])],
            'circle-opacity': d.size ? 0.5 : d.ring ? 0.25 : 0.95,
            'circle-stroke-color': d.ring && d.colors ? ['get', 'c'] : d.size || d.ring ? color : '#0b0f1a',
            'circle-stroke-width': d.ring ? 2.6 : d.size ? 1.5 : d.grow ? 0.8 : 1.3,
          },
        });
      },
      {
        cluster,
        clusterRadius: 44,
        clusterMaxZoom: 13,
        ...(d.weight && { clusterProperties: { w: ['+', ['get', 'w']] } }),
        ...(d.attribution && { attribution: d.attribution }),
      },
    );
  }
  function picture(sid, d) {
    drop(sid);
    map.addSource(sid, {
      type: 'raster',
      tiles: d.tiles,
      tileSize: 256,
      minzoom: d.minzoom || 0,
      maxzoom: d.maxzoom,
      attribution: d.attribution,
    });
    map.addLayer({ id: sid, type: 'raster', source: sid, paint: { 'raster-opacity': d.opacity } }, 'slot-area');
  }
  /* Vector tiles of the source itself. lines: the part of a tile drawn from further away, dots: the one drawn from zoom `near` on. */
  function tiled(sid, d) {
    if (map.getSource(sid)) return;
    map.addSource(sid, { type: 'vector', tiles: d.tiles, minzoom: d.minzoom, maxzoom: d.maxzoom, attribution: d.attribution });
    const line = { type: 'line', source: sid, 'source-layer': d.lines, maxzoom: d.near };
    map.addLayer(
      { ...line, id: sid + '-l', paint: { 'line-color': d.color, 'line-width': 2.6, 'line-opacity': 0.85 } },
      'slot-top',
    );
    map.addLayer(
      { ...line, id: sid + '-hit', paint: { 'line-color': '#000', 'line-opacity': 0.001, 'line-width': 12 } },
      'slot-top',
    );
    map.addLayer({
      id: sid + '-p',
      type: 'circle',
      source: sid,
      'source-layer': d.dots,
      minzoom: d.near,
      layout: { 'circle-sort-key': d.order },
      paint: {
        'circle-color': d.color,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 15, 3, 18, 6.5],
        'circle-stroke-color': '#0b0f1a',
        'circle-stroke-width': 1,
      },
    });
  }
  return {
    drop,
    /** Draws a layer's data. sid: the source to put it in, the whole-world one unless told otherwise. */
    draw(id, d, sid = 'L-' + id) {
      const { color } = LAYERS[id];
      if (d.type === 'raster') picture(sid, d);
      else if (d.type === 'tiles') tiled(sid, d);
      else if (d.type === 'areas') areas(sid, d);
      else if (d.type === 'lines') lines(sid, d, color);
      else points(sid, d, color);
    },
    show(sid, v) {
      for (const l of layersOf(sid)) map.setLayoutProperty(l.id, 'visibility', v ? 'visible' : 'none');
    },
    /** Cameras stay on top of everything else. */
    order() {
      for (const l of map.getStyle().layers)
        if (/^[LV]-.*-(p|c|n)$/.test(l.id) && LAYERS[l.source.slice(2)]?.group === 'cams') map.moveLayer(l.id);
    },
    /** A one-off drawing, such as a pin or a track: source and layer share the id. */
    single(id, features, layer, before) {
      const s = map.getSource(id);
      if (s) return s.setData(collect(features));
      if (!features.length) return;
      map.addSource(id, { type: 'geojson', data: collect(features) });
      map.addLayer({ id, source: id, ...layer }, before);
    },
    point,
  };
}
