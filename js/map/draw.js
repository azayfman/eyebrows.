// Puts a layer's data on a MapLibre map. Source "L-<layer>" is the whole world, "V-<layer>" the part in view from close up.
import { LAYERS } from './layers.js';
import { lower } from './names.js';
import { SHAPES } from './marks.js';
import { num } from '../core/dom.js';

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
      if (d.mean) p.m = d.mean.of[i];
      if (d.figures) p.v = d.figures[i];
      if (d.heat) p.h = d.heat[i];
      d.parts?.forEach((x, k) => (p['k' + k] = x.of[i]));
      if (d.arrows) [p.r, p.z] = d.arrows[i];
      return point([d.lon[i], d.lat[i]], p);
    }),
  );
/**
 * The colours in a group of points, in the order of the layer's key. The group's property k0 says how many have the first one, k1 the
 * second, and so on. None when the points have one colour, or when the group shows their average instead.
 */
function classes(id, d) {
  if (d.parts) return d.parts.map(p => p.color);
  if (!d.colors || d.mean) return [];
  const key = (d.key || d.kinds || LAYERS[id]?.key || []).map(k => k[0]),
    there = new Set(d.colors),
    l = [...key.filter(c => there.has(c)), ...[...there].filter(c => !key.includes(c))];
  return l.length > 1 ? l : [];
}
/** What a group is, in words: how many, and what most of them are. */
export function groupWords(id, d, props) {
  const total = d?.weight ? props.w : props.point_count,
    { name, what = lower(name.replace(/ \([^)]*\)$/, '')) } = LAYERS[id],
    key = d?.key || d?.kinds || LAYERS[id].key || [],
    words = `${num(total)} ${d?.what || what}`;
  if (d?.mean) return `${words}, ${d.mean.words(props.m / props.point_count)}`;
  const l = classes(id, d || {})
    .map((c, k) => [key.find(x => x[0] === c), props['k' + k]])
    .filter(x => x[0] && x[1] > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([[, one, some], n]) => `${n === total ? 'all' : num(n)} ${some || lower(typeof one === 'function' ? one() : one)}`);
  return words + (l.length ? (l[0].startsWith('all ') ? ', ' : ': ') + l.join('; ') : '');
}
/* A ring divided by share. Its name says what is on it, "ring|#4caf50=20|#ffd54f=4", so each is drawn once, when the map first asks. */
const SHARES = 24,
  WIDE = 28; // its radius when it is as large as groups get
const ringName = colors => {
  const total = ['+', ...colors.map((_, k) => ['get', 'k' + k]), 0];
  return [
    'concat',
    'ring',
    ...colors.flatMap((c, k) => {
      const n = ['get', 'k' + k];
      // even a very small share is seen
      return [`|${c}=`, ['to-string', ['case', ['>', n, 0], ['max', 1, ['round', ['/', ['*', SHARES, n], total]]], 0]]];
    }),
  ];
};
function ring(name) {
  const l = name
      .split('|')
      .slice(1)
      .map(x => x.split('='))
      .filter(x => +x[1] > 0),
    sum = l.reduce((n, x) => n + +x[1], 0),
    size = (WIDE + 4) * 4,
    c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.beginPath();
  g.arc(size / 2, size / 2, WIDE * 2, 0, 7);
  g.fillStyle = '#171220';
  g.fill();
  g.lineWidth = 11;
  let a = -Math.PI / 2;
  for (const [color, n] of l) {
    const b = a + (n / sum) * 2 * Math.PI;
    g.strokeStyle = color;
    g.beginPath();
    g.arc(size / 2, size / 2, WIDE * 2, a, b);
    g.stroke();
    a = b;
  }
  return g.getImageData(0, 0, size, size);
}
const big = (least, most) => ['interpolate', ['linear'], ['get', 's'], 0, least, 1, most];
const warm = (least, most) => ['interpolate', ['linear'], ['get', 'h'], 0, least, 1, most];

const NEAR = 6, // where a warmth has become dots
  GLOW = '~'; // the source of the soft light or of the paths that belong to a layer of points is called like it, with this behind

export function drawer(map) {
  const made = {}; // source -> how it was made, which cannot be changed later: with groups or not, and of which colours
  // the map asks for a ring when it first needs one with these shares
  map.setMissingStyleImageResolver(id => {
    if (id.startsWith('ring|') && !map.hasImage(id)) map.addImage(id, ring(id), { pixelRatio: 2 });
    const [, shape, color] = /^([a-z]+)(#[0-9a-f]{6})$/.exec(id) || [];
    if (SHAPES[shape]) icon(shape, color);
  });
  const layersOf = sid => map.getStyle().layers.filter(l => l.source === sid);
  /* Dots, signs and numbers lie above all lines and names. Only the ring around what is selected is above them, also above those that
     come after it. */
  const underRing = () => (map.getLayer('pin') ? 'pin' : undefined),
    onTop = layer => map.addLayer(layer, underRing());
  /* Cameras stay on top of everything else, no dot covers a number, nothing covers the words on the edge of a circle, and nothing at all
     what the reader has in the case. Each drawing may make layers anew, which then lie above the others: so each ends with this. */
  function order() {
    const rank = id =>
        (/-(p|c|n)$/.test(id) && LAYERS[map.getLayer(id).source.slice(2)]?.group === 'cams') +
        2 * id.endsWith('-n') +
        4 * /^V-.*~~-n$/.test(id) +
        8 * /^L-mycase(-p|~-[ne])$/.test(id),
      all = map.getLayersOrder().filter(id => /^[LV]-/.test(id)),
      want = [...all].sort((a, b) => rank(a) - rank(b));
    if (want.every((id, i) => id === all[i])) return;
    for (const id of want) if (rank(id)) map.moveLayer(id, underRing());
  }
  function drop(sid) {
    for (const l of layersOf(sid)) map.removeLayer(l.id);
    if (map.getSource(sid)) map.removeSource(sid);
    delete made[sid];
    edges.delete(sid);
    if (map.getSource(sid + GLOW)) drop(sid + GLOW);
  }
  /** Gives a source new data, or makes it together with its layers. */
  function put(sid, data, make, spec = {}) {
    const had = map.getSource(sid);
    if (had) return had.setData(data);
    map.addSource(sid, { type: 'geojson', data, ...spec });
    make();
  }
  /* An outline of marks.js, drawn once for each colour. */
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
    g.strokeStyle = '#0b0910';
    g.stroke();
    g.fillStyle = color;
    g.fill();
    map.addImage(id, g.getImageData(0, 0, 44, 44), { pixelRatio: 2 });
    return id;
  }
  /* Dark stripes, to lie over a colour. */
  function hatch() {
    if (!map.hasImage('hatch')) {
      const N = 16,
        px = new Uint8Array(N * N * 4);
      for (let i = 0; i < N * N; i++) if (((i % N) + Math.floor(i / N)) % N < 5) px.set([11, 9, 16, 200], i * 4);
      map.addImage('hatch', { width: N, height: N, data: px }, { pixelRatio: 2 });
    }
    return 'hatch';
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
        // a kind of area that only its colour would tell from another one
        const striped = d.fc.features.some(f => f.properties.striped);
        if (striped)
          map.addLayer(
            {
              id: sid + '-s',
              type: 'fill',
              source: sid,
              filter: ['has', 'striped'],
              paint: { 'fill-pattern': hatch(), 'fill-opacity': 0.75 },
            },
            'slot-line',
          );
        if (d.dots)
          onTop({
            id: sid + '-p',
            type: 'circle',
            source: sid,
            maxzoom: 9,
            filter: ['==', ['geometry-type'], 'Point'],
            paint: {
              'circle-color': color,
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 2.6, 3, 3.8, 9, 5],
              'circle-stroke-color': '#0b0910',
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
  /* A plate for a number, tinted in the colour of its layer. Its ends are round and its middle stretches to fit the number. */
  function plate(color) {
    const id = 'plate' + color;
    if (map.hasImage(id)) return id;
    const c = document.createElement('canvas'),
      g = c.getContext('2d'),
      R = 20, // of the round ends, in dots: two to a pixel
      dark = [23, 18, 32],
      tint = [1, 3, 5].map((at, i) => Math.round(parseInt(color.slice(at, at + 2), 16) * 0.3 + dark[i] * 0.7));
    [c.width, c.height] = [R * 2 + 4, R * 2 + 4];
    g.beginPath();
    g.roundRect(2, 2, R * 2, R * 2, R);
    g.fillStyle = `rgb(${tint.join()})`;
    g.fill();
    g.lineWidth = 3.6;
    g.strokeStyle = color;
    g.stroke();
    map.addImage(id, g.getImageData(0, 0, c.width, c.height), {
      pixelRatio: 2,
      stretchX: [[R + 1, R + 3]],
      stretchY: [[R + 1, R + 3]],
      content: [11, 9, c.width - 11, c.height - 9],
    });
    return id;
  }
  /* Groups of things: a dot in the colour of the layer, and over it the number on a plate. Of a group with several colours the number
     stands in a ring that shows how much of it has each. Where the numbers of several layers would lie on each other, the largest
     stays and of the others the dots remain: nothing disappears, and no plate or ring stands there without its number. */
  function counts(sid, d, color, colors) {
    const total = d.weight ? ['get', 'w'] : ['get', 'point_count'],
      filter = d.weight ? ['>', ['get', 'w'], 0] : ['has', 'point_count'],
      size = ['log10', ['max', 1, total]],
      mean = ['round', ['/', ['get', 'm'], ['get', 'point_count']]], // as it is written, so that colour and number never disagree
      steps = d.mean?.steps.flat().slice(1), // the first colour, then where the next one begins, and so on
      radius = most => ['interpolate', ['linear'], size, 0, 9 / most, 2, 14 / most, 4, 20 / most, 6, WIDE / most];
    onTop({
      id: sid + '-c',
      type: 'circle',
      source: sid,
      filter,
      paint: {
        // of several colours the one that most of it has
        'circle-color': steps
          ? ['step', mean, ...steps]
          : colors.length
            ? ['case', ...colors.flatMap((c, k) => [['>=', ['*', 2, ['get', 'k' + k]], ['max', 1, total]], c]), color]
            : color,
        'circle-stroke-color': '#0b0910',
        'circle-stroke-width': 1.3,
        'circle-radius': ['interpolate', ['linear'], size, 0, 3.5, 3, 5.5, 6, 8],
      },
    });
    onTop({
      id: sid + '-n',
      type: 'symbol',
      source: sid,
      filter,
      layout: {
        'text-field': d.mean
          ? ['number-format', mean, {}]
          : [
              'case',
              ['>=', total, 1e6],
              ['concat', ['number-format', ['/', total, 1e6], { 'max-fraction-digits': 1 }], 'M'],
              ['>=', total, 1e4],
              ['concat', ['number-format', ['/', total, 1e3], { 'max-fraction-digits': 0 }], 'k'],
              ['number-format', total, {}],
            ],
        'text-font': ['Noto Sans Bold'],
        'text-padding': 0,
        'icon-padding': 0,
        'symbol-sort-key': ['-', 0, total], // the largest numbers get their place first
        ...(colors.length
          ? { 'text-size': 12, 'icon-image': ringName(colors), 'icon-size': radius(WIDE) }
          : {
              'text-size': d.mean ? 12 : ['interpolate', ['linear'], size, 0, 12, 3, 13, 6, 16],
              'icon-image': steps ? ['step', mean, ...steps.map((x, k) => (k % 2 ? x : plate(x)))] : plate(color),
              'icon-text-fit': 'both',
              'icon-text-fit-padding': [1, 1, 1, 1],
            }),
      },
      paint: { 'text-color': '#fff' },
    });
  }
  function points(id, sid, d, color) {
    const cluster = !d.nocluster && !d.arrows && !d.heat && (!!d.group || d.n > 120),
      colors = d.parts || (cluster && !d.weight) ? classes(id, d) : [],
      how = `${cluster}${color}${colors}${d.faded || ''}`;
    if (map.getSource(sid) && made[sid] !== how) drop(sid);
    made[sid] = how;
    if (d.glow) light(sid + GLOW, d.glow);
    if (d.paths) paths(sid + GLOW, d.paths, d.own);
    put(
      sid,
      asPoints(d),
      () => {
        if (cluster || d.weight) counts(sid, d, color, colors);
        if (d.heat) warmth(sid);
        if (d.weight) return;
        if (d.arrows)
          return onTop({
            id: sid + '-p',
            type: 'symbol',
            source: sid,
            layout: {
              'icon-image': d.colors ? ['concat', d.icon || 'arrow', ['get', 'c']] : icon(d.icon || 'arrow', color),
              'icon-rotate': ['get', 'r'],
              'icon-size': ['get', 'z'],
              'icon-rotation-alignment': 'map',
              'icon-allow-overlap': true,
            },
            paint: { 'icon-opacity': d.faded ? 0.5 : 1 },
          });
        const { key, marks } = LAYERS[id];
        if (marks && d.colors)
          return onTop({
            id: sid + '-p',
            type: 'symbol',
            source: sid,
            filter: ['!', ['has', 'point_count']],
            layout: {
              'icon-image': ['concat', ['match', ['get', 'c'], ...marks.flatMap((m, i) => [key[i][0], m]), 'dot'], ['get', 'c']],
              'icon-size': ['interpolate', ['linear'], ['zoom'], 0, 0.6, 3, 0.75, 10, 0.95, 16, 1.25],
              'icon-allow-overlap': true,
              'icon-ignore-placement': true, // the names of places stay
              'symbol-sort-key': ['match', ['get', 'c'], ...marks.flatMap((_, i) => [key[i][0], -i]), -9], // the worst lie on top
            },
          });
        onTop({
          id: sid + '-p',
          type: 'circle',
          source: sid,
          // under a warmth only the strongest are dots; from close by all are
          filter: d.heat ? ['>=', ['get', 'h'], ['step', ['zoom'], 1, NEAR - 1, 0]] : ['!', ['has', 'point_count']],
          ...(d.size && { layout: { 'circle-sort-key': ['-', 0, ['get', 's']] } }), // a small one is not hidden under a large one
          paint: {
            'circle-color': d.colors ? ['get', 'c'] : color,
            // small from far away, where many of them share a little room
            'circle-radius': d.own
              ? ['interpolate', ['linear'], ['zoom'], 0, 4.5, 3, 5.5, 10, 7, 16, 9]
              : d.glow
                ? ['interpolate', ['exponential', 2], ['zoom'], 0, 2, 8, 512]
                : d.heat
                  ? ['interpolate', ['linear'], ['zoom'], 0, 1.6, 3, 2.4, NEAR, warm(2, 5), 12, warm(4, 10)]
                  : d.size
                    ? ['interpolate', ['linear'], ['zoom'], 0, big(2, 11), 3, big(2.5, 17), 6, big(3, 26)]
                    : ['interpolate', ['linear'], ['zoom'], ...(d.grow || [0, 2.6, 3, 3.8, 10, 5.5, 16, 8])],
            // under a glow they are only there to be pointed at
            'circle-opacity': d.glow ? 0 : d.size ? 0.5 : d.ring ? 0.25 : 0.95,
            'circle-stroke-opacity': d.glow ? 0 : 1,
            'circle-stroke-color': d.own
              ? '#fff'
              : (d.ring || d.size) && d.colors
                ? ['get', 'c']
                : d.size || d.ring
                  ? color
                  : '#0b0910',
            'circle-stroke-width': d.own
              ? 1.8
              : d.heat
                ? ['interpolate', ['linear'], ['zoom'], 2, 0.3, NEAR, 1.2]
                : d.ring
                  ? 2.6
                  : d.size
                    ? 1.5
                    : d.grow
                      ? 0.8
                      : 1.3,
          },
        });
        // a figure tells more than a colour, and also those who do not see that colour
        if (d.figures)
          onTop({
            id: sid + '-v-n',
            type: 'symbol',
            source: sid,
            minzoom: 4.5,
            filter: ['!', ['has', 'point_count']],
            layout: {
              'text-field': ['to-string', ['get', 'v']],
              'text-font': ['Noto Sans Bold'],
              'text-size': 11,
              'text-anchor': 'left',
              'text-offset': [0.8, 0],
            },
            paint: { 'text-color': '#fff', 'text-halo-color': '#0b0910', 'text-halo-width': 1.3 },
          });
      },
      {
        cluster,
        clusterRadius: 44,
        clusterMaxZoom: d.group || 13,
        ...(cluster && {
          clusterProperties: {
            ...(d.weight && { w: ['+', ['get', 'w']] }),
            ...(d.mean && { m: ['+', ['get', 'm']] }),
            ...Object.fromEntries(
              colors.map((c, k) => ['k' + k, ['+', d.parts ? ['get', 'k' + k] : ['case', ['==', ['get', 'c'], c], 1, 0]]]),
            ),
          },
        }),
        ...(d.attribution && { attribution: d.attribution }),
      },
    );
  }
  /* The words on the edge of what a feed knows. Written along the line they lost their room to the names of towns or lay under a panel.
     So a place is looked for where they can be read: next to a piece of the line that is seen, rather outside the circle and high up. */
  const edges = new Map(), // source -> { line: the points of its circle, at: where the words are on the screen }
    WORDS = 'Aircraft are only known inside this circle',
    [HALF, UP] = [126, 12]; // half of their width and height
  // a place on the map that no panel and no button covers
  const open = (x, y) => {
    const c = map.getCanvas(),
      r = c.getBoundingClientRect();
    return document.elementFromPoint(r.left + x, r.top + y) === c;
  };
  const clear = (x, y) => [0, 4, -4, 2, -2, 1, -1, 3, -3].every(i => [0, 1, -1].every(j => open(x + (i * HALF) / 4, y + j * UP)));
  function nameEdge(sid) {
    const edge = edges.get(sid),
      line = (edge?.line || []).map(p => map.project(p)),
      seen = line.filter(p => open(p.x, p.y)),
      { clientWidth: w, clientHeight: t } = map.getCanvas(),
      places = [];
    if (seen.length) {
      const span = k => {
          const l = line.map(p => p[k]),
            [a, b] = [Math.min(...l), Math.max(...l)];
          return [(a + b) / 2, (b - a) / 2];
        },
        [[cx, rx], [cy, ry]] = [span('x'), span('y')],
        // how far out a point is: 1 on the line
        out = (x, y) => Math.hypot((x - cx) / rx, (y - cy) / ry);
      // the bars above and below the map fade out over it
      for (let y = UP + 20; y < t - UP - 20; y += 8)
        for (let x = HALF; x < w - HALF; x += 12) {
          const corners = [-1, 0, 1].flatMap(i => [-1, 1].map(j => out(x + i * HALF, y + j * UP))),
            beyond = Math.min(...corners) > 1;
          if (!beyond && Math.max(...corners) > 1) continue; // the line would run through them
          const near = Math.min(
            ...seen.map(p => Math.hypot(Math.max(0, Math.abs(p.x - x) - HALF), Math.max(0, Math.abs(p.y - y) - UP))),
          );
          if (near > 5) places.push([near + (beyond ? 0 : 60) + Math.abs(x - cx) / 20 + y / 20, x, y]);
        }
    }
    const at = places
      .sort((a, b) => a[0] - b[0])
      .find(([, x, y]) => clear(x, y))
      ?.slice(1);
    if (edge) {
      if (!at && !edge.at && map.getSource(sid + GLOW)) return; // still none
      edge.at = at;
    }
    put(sid + GLOW, collect(at ? [point(map.unproject(at).toArray(), {})] : []), () => {
      if (!map.hasImage('plate')) {
        // behind the words, because inside the circle they stand among the aircraft
        const c = document.createElement('canvas'),
          g = c.getContext('2d');
        c.width = c.height = 40;
        g.roundRect(1, 1, 38, 38, 16);
        g.fillStyle = '#0f0b18e0';
        g.fill();
        g.strokeStyle = '#b9a2e866';
        g.lineWidth = 2;
        g.stroke();
        map.addImage('plate', g.getImageData(0, 0, 40, 40), { pixelRatio: 2, stretchX: [[18, 22]], stretchY: [[18, 22]] }); // prettier-ignore
      }
      onTop({
        id: sid + GLOW + '-n',
        type: 'symbol',
        source: sid + GLOW,
        layout: { 'text-field': WORDS, 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-max-width': 40, 'text-allow-overlap': true, 'icon-image': 'plate', 'icon-text-fit': 'both', 'icon-text-fit-padding': [3, 8, 3, 8], 'icon-allow-overlap': true }, // prettier-ignore
        paint: { 'text-color': '#e8e4ff' },
      });
    });
  }
  map.on('moveend', () => edges.forEach((_, sid) => nameEdge(sid)));
  /* The way of a storm: where it was, where it is expected, and how sure that is. own: the places of the reader's case and the lines
     between them, which have their names from any height. */
  function paths(sid, features, own) {
    const rim = features.find(f => f.properties.part === 'rim'),
      had = edges.get(sid);
    edges.delete(sid);
    if (rim) edges.set(sid, { ...had, line: rim.geometry.coordinates });
    const add = (name, part, type, rest) =>
      map.addLayer({ id: sid + name, type, source: sid, filter: ['==', ['get', 'part'], part], ...rest }, 'slot-top');
    put(sid, collect(features), () => {
      const c = '#e8e4ff',
        width = ['interpolate', ['linear'], ['zoom'], 1, 1.4, 6, 3];
      add('-f', 'cone', 'fill', { paint: { 'fill-color': c, 'fill-opacity': 0.22, 'fill-outline-color': c } });
      add('-l', 'past', 'line', { paint: { 'line-color': c, 'line-width': width } });
      add('-a', 'ahead', 'line', { paint: { 'line-color': c, 'line-width': width, 'line-dasharray': [2, 1.6] } });
      // as far as the source tells
      add('-r', 'rim', 'line', { paint: { 'line-color': c, 'line-width': 1.4, 'line-opacity': 0.7, 'line-dasharray': [4, 3] } });
      /* The names. Those of a case go to another side of the dot where there is no room, first of all towards the middle of the case: a
         view that shows all of it has its panels and buttons at the edges. */
      const name = (id, part, layout, rest) =>
          add(id, part, 'symbol', {
            layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': own ? 13 : 12, ...layout },
            paint: { 'text-color': '#fff', 'text-halo-color': '#0b0910', 'text-halo-width': 1.4 },
            ...rest,
          }),
        sides = l => ({ 'text-variable-anchor': l, 'text-radial-offset': 0.8, 'text-justify': 'auto' });
      if (!own) return name('-n', 'time', { 'text-anchor': 'left', 'text-offset': [0.6, 0] }, { minzoom: 3 });
      name('-n', 'time', sides(['left', 'top', 'bottom', 'right']));
      name('-e', 'east', sides(['right', 'top', 'bottom', 'left']));
    });
    if (rim || had) nameEdge(sid);
  }
  /* From far away many points are a warmth, each as strong as its share of 1. From closer by they are dots. */
  function warmth(sid) {
    onTop({
      id: sid + '-h',
      type: 'heatmap',
      source: sid,
      maxzoom: NEAR,
      paint: {
        'heatmap-weight': ['get', 'h'],
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 0.12, 3, 0.35, NEAR, 2.2],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 3, 3, 8, NEAR, 20],
        'heatmap-color': [
          'interpolate',
          ['linear'],
          ['heatmap-density'],
          0,
          'rgba(255, 120, 30, 0)',
          0.08,
          'rgba(255, 122, 26, 0.45)',
          0.3,
          'rgba(255, 159, 28, 0.8)',
          0.65,
          'rgba(255, 214, 102, 0.92)',
          1,
          '#fff6d8',
        ],
        'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], NEAR - 1, 1, NEAR, 0],
      },
    });
  }
  /* A picture of the whole world, made by the page itself. */
  function light(sid, canvas) {
    drop(sid);
    const [e, n] = [180, 85.0511];
    map.addSource(sid, { type: 'canvas', canvas, animate: false, coordinates: [[-e, n], [e, n], [e, -n], [-e, -n]] }); // prettier-ignore
    map.addLayer({ id: sid, type: 'raster', source: sid, paint: { 'raster-fade-duration': 0 } }, 'slot-area');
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
    onTop({
      id: sid + '-p',
      type: 'circle',
      source: sid,
      'source-layer': d.dots,
      minzoom: d.near,
      layout: { 'circle-sort-key': d.order },
      paint: {
        'circle-color': d.color,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 15, 3, 18, 6.5],
        'circle-stroke-color': '#0b0910',
        'circle-stroke-width': 1,
      },
    });
  }
  return {
    drop,
    /** Finds another place for the words on the edge of a circle when a panel was opened over them, or has made room. */
    words: () => edges.forEach((e, sid) => (e.at && clear(...e.at)) || nameEdge(sid)),
    /** Draws a layer's data. sid: the source to put it in, the whole-world one unless told otherwise. */
    draw(id, d, sid = 'L-' + id) {
      // things that all have one colour give it to their groups too, whatever the layer's own colour is
      const color = d.colors?.length && !d.mean && d.colors.every(c => c === d.colors[0]) ? d.colors[0] : LAYERS[id].color;
      if (d.type === 'raster') picture(sid, d);
      else if (d.type === 'tiles') tiled(sid, d);
      else if (d.type === 'areas') areas(sid, d);
      else if (d.type === 'lines') lines(sid, d, color);
      else points(id, sid, d, color);
      order();
    },
    show(sid, v) {
      for (const l of [sid, sid + GLOW, sid + GLOW + GLOW].flatMap(layersOf))
        map.setLayoutProperty(l.id, 'visibility', v ? 'visible' : 'none');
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
