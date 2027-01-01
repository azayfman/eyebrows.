// Tracks and places from files, on the map of Geoint and in a list beside it.
import { h, set, btn, facts, num, pickFile, plural, toast, day } from '../core/dom.js';
import { height, imperial, speed } from '../core/units.js';
import { km } from '../core/geo.js';
import { shortest } from '../map/measure.js';
import { there } from '../crime/time.js';
import * as G from './model.js';
import { area, dist, readShapes } from './geotools.js';
import { draft } from './drafts.js';
import { ahead, zoneNear } from './geosun.js';

const PINK = '#ff9ecb',
  LONG = 200, // places in the list at first
  lasting = s => {
    const m = Math.round(s / 60);
    return s < 90 ? `${Math.round(s)} seconds` : m < 90 ? `${m} minutes` : `${Math.floor(m / 60)} h ${m % 60} min`;
  };

/* Lines as their length is counted: along the shortest way between two points, which shows on the map when they are far apart. */
const asMeasured = ({ type, coordinates: c }) => ({
  type,
  coordinates: type === 'LineString' ? shortest(c) : type === 'MultiLineString' ? c.map(l => shortest(l)) : c,
});
/* [[west, south], [east, north]] of all that is drawn. A curve goes further than the points it joins. */
const boxOf = features => {
  const b = [
      [Infinity, Infinity],
      [-Infinity, -Infinity],
    ],
    walk = c => {
      if (Array.isArray(c[0])) return c.forEach(walk);
      for (const i of [0, 1]) [b[0][i], b[1][i]] = [Math.min(b[0][i], c[i]), Math.max(b[1][i], c[i])];
    };
  for (const f of features) walk(f.geometry.coordinates);
  return b;
};

/** X: the desk, with { map(), ready(), tell(position, content), names(id, colour) }. Gives { tab, hit }. */
export function importedFiles(X) {
  const files = [];
  let count = 0,
    pasted = 0;
  /** "1 May 2026, 12:00 (10:00 UTC)" */
  const time = (t, zone) =>
      `${day(there(t, zone).slice(0, 10))}, ${there(t, zone).slice(11, 16)}${zone === 'UTC' ? ' UTC' : ` (${there(t, 'UTC').slice(11, 16)} UTC)`}`,
    /** What is known about one place of a file, for the little window on the map. */
    card = (f, p, i) => [
      h('b', p.name || `Place ${i + 1}`),
      h('div', { class: 'fine' }, f.name),
      p.t != null && h('div', time(p.t, f.zone)),
      p.up != null && h('div', `${height(p.up)} high`),
      p.desc && h('p', p.desc),
    ],
    open = (f, x) => X.tell(x.geometry.coordinates, card(f, x.properties, f.places.indexOf(x)));
  /** The part of a track that was pressed: when it was there, and how high. */
  function onTrack(f, name, lat, lon) {
    let best = null,
      way = Infinity;
    for (const x of f.features)
      for (const l of x.lines || [])
        l.forEach(p => {
          const d = km(lat, lon, p[1], p[0]);
          if (d < way) [best, way] = [p, d];
        });
    if (best)
      X.tell(best, [
        h('b', name || 'Track'),
        h('div', { class: 'fine' }, f.name),
        best[3] != null && h('div', time(best[3], f.zone)),
        f.track?.low != null && best[2] != null && h('div', `${height(best[2])} high`),
      ]);
  }
  /** Something of a file was pressed on the map: opens its window. Gives false when it was something else. */
  function hit(at, { lat, lng }) {
    const map = X.map();
    for (const [kind, wide] of [
      ['p', 12],
      ['l', 7],
    ]) {
      const layers = files.map(f => f.id + kind).filter(l => map.getLayer(l));
      if (!layers.length) continue;
      const x = map.queryRenderedFeatures(
        [
          [at.x - wide, at.y - wide],
          [at.x + wide, at.y + wide],
        ],
        { layers },
      )[0];
      if (!x) continue;
      const f = files.find(y => y.id === x.source);
      if (kind === 'p') open(f, f.places[x.properties.i]);
      else onTrack(f, x.properties.name, lat, lng);
      return true;
    }
    return false;
  }
  function tab(sideB) {
    const list = h('div');
    const draw = () => set(list, files.map(one));
    const rows = f => {
      const t = f.track,
        same = t && t.from !== null && there(t.from, f.zone).slice(0, 10) === there(t.to, f.zone).slice(0, 10);
      return [
        ['Shapes', num(f.features.length)],
        ['Points', num(f.points)],
        f.length > 0 && ['Length', dist(f.length)],
        f.area > 0 && ['Area', area(f.area)],
        t?.from != null && ['Start', time(t.from, f.zone)],
        t?.to > t?.from && [
          'End',
          same ? there(t.to, f.zone).slice(11, 16) + ` (${there(t.to, 'UTC').slice(11, 16)} UTC)` : time(t.to, f.zone),
        ],
        t?.seconds > 0 && ['Time taken', lasting(t.seconds)],
        t?.speed > 0 && ['Speed', `${pace(t.speed)} on average${t.top ? `, up to ${pace(t.top)}` : ''}`],
        t?.low != null && [
          'Heights',
          `${height(t.low)}${t.high > t.low ? ` to ${height(t.high)}` : ''}${t.up || t.down ? `, ${height(t.up)} up and ${height(t.down)} down` : ''}`,
        ],
        (t?.from != null || f.places.some(p => p.properties.t != null)) && [
          'Clock',
          `${f.zone.replace(/_/g, ' ')}, ${ahead(t?.from ?? f.places.find(p => p.properties.t != null).properties.t, f.zone)}`,
        ],
      ];
    };
    const one = f => {
      const box = h('ol', { class: 'places' }),
        more = btn('', () => fill(), 'sm'),
        fill = () => {
          for (const x of f.places.slice(box.childElementCount, box.childElementCount + LONG)) {
            const i = box.childElementCount,
              p = x.properties;
            box.append(
              h(
                'li',
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'place',
                    onclick: () => {
                      X.go(x.geometry.coordinates, Math.max(14, X.zoom()), card(f, p, f.places.indexOf(x)));
                    },
                  },
                  h('span', p.name || `Place ${i + 1}`),
                  p.t != null && h('small', time(p.t, f.zone)),
                ),
              ),
            );
          }
          more.hidden = box.childElementCount >= f.places.length;
          more.textContent = `Show ${num(Math.min(LONG, f.places.length - box.childElementCount))} more`;
        };
      fill();
      return h(
        'div',
        { style: { marginTop: '10px' } },
        h('b', { class: 'name' }, f.name),
        facts(rows(f)),
        f.lost > 0 && h('p', { class: 'note' }, `${plural(f.lost, 'point')} left out, because the numbers are not a position.`),
        f.without > 0 && h('p', { class: 'note' }, `${plural(f.without, 'line')} without a position left out.`),
        f.aside &&
          h(
            'p',
            { class: 'note' },
            `The column “${f.aside}” was taken for the direction of a road or the wind, not for a part of the positions. If it does belong to them, call it lat_dir or lon_dir.`,
          ),
        h(
          'div',
          { class: 'row' },
          btn('Show', () => fit(f), 'sm', { 'aria-label': `Show ${f.name} on the map` }),
          btn('Add its places to the graph', () => toGraph(f), 'sm'),
          btn('Remove', () => drop(f), 'sm bad', { 'aria-label': `Remove ${f.name} from the map` }),
        ),
        f.places.length > 0 &&
          h(
            'details',
            { class: 'grp', open: f.places.length < 13, style: { marginTop: '8px' } },
            h('summary', plural(f.places.length, 'place')),
            box,
            more,
          ),
      );
    };
    const fit = f => {
        X.fit(f.view, 16);
        X.look();
      },
      drop = f => {
        const map = X.map();
        ['f', 'l', 'p', 'n'].forEach(x => map.getLayer(f.id + x) && map.removeLayer(f.id + x));
        map.removeSource(f.id);
        X.tell(null);
        files.splice(files.indexOf(f), 1);
        draw();
      },
      toGraph = f => {
        const first = f.features.find(x => x.geometry.type !== 'Point'),
          line = first?.geometry.coordinates.flat(first.geometry.type.startsWith('Multi') ? 1 : 0),
          ends = !f.places.length && first?.geometry.type.endsWith('LineString'),
          all = f.places.length
            ? f.places.map((x, i) => [x.properties.name || `${f.name} ${i + 1}`, x.geometry.coordinates, x.properties.t])
            : ends
              ? [
                  ['Start of ' + f.name, line[0], f.track?.from],
                  ['End of ' + f.name, line.at(-1), f.track?.to],
                ]
              : // an area: its middle
                [[first.properties.name || f.name, [(f.box[0][0] + f.box[1][0]) / 2, (f.box[0][1] + f.box[1][1]) / 2]]],
          some = all.slice(0, 100);
        G.step();
        some.forEach(([n, c, t]) =>
          G.add('place', n, { lat: c[1], lon: c[0], by: f.name, ...(t != null && { facts: { Time: time(t, f.zone) } }) }),
        );
        G.changed();
        toast(
          some.length < all.length
            ? `The first 100 of ${num(all.length)} places were added to the graph.`
            : `${plural(some.length, 'place')} added to the graph`,
        );
      };
    /** Puts a file on the map and into the list. Gives whether that worked. */
    const bring = async f => {
      try {
        const g = { ...(await readShapes(f)), name: f.name, id: 'imp' + count++ };
        g.places = g.features.filter(x => x.geometry.type === 'Point');
        g.places.forEach((x, i) => (x.properties.i = i));
        const [x, y] = [(g.box[0][0] + g.box[1][0]) / 2, (g.box[0][1] + g.box[1][1]) / 2];
        g.zone = await zoneNear(y, x).catch(() => 'UTC');
        await X.ready();
        const map = X.map();
        const features = g.features.map(({ type, geometry, properties }) => ({
          type,
          geometry: asMeasured(geometry),
          properties,
        }));
        g.view = boxOf(features);
        map.addSource(g.id, { type: 'geojson', data: { type: 'FeatureCollection', features } });
        const of = (kind, type, geometry, paint) =>
          map.addLayer({ id: g.id + kind, type, source: g.id, filter: ['==', ['geometry-type'], geometry], paint });
        of('f', 'fill', 'Polygon', { 'fill-color': PINK, 'fill-opacity': 0.18 });
        map.addLayer({ id: g.id + 'l', type: 'line', source: g.id, paint: { 'line-color': PINK, 'line-width': 3.5 } });
        of('p', 'circle', 'Point', {
          'circle-color': PINK,
          'circle-radius': 6,
          'circle-stroke-color': '#0b0910',
          'circle-stroke-width': 2,
        });
        X.names(g.id, g.id + 'n', PINK);
        files.push(g);
        fit(g);
        draw();
        return true;
      } catch (e) {
        toast(`“${f.name}”: ${e.message}`, 'bad');
      }
    };
    const choose = async () => {
      const f = await pickFile('.gpx,.kml,.kmz,.geojson,.json,.csv,.tsv,.txt');
      if (f) await bring(f);
    };
    const lines = h('textarea', {
        rows: 4,
        'aria-label': 'Places to show, one on each line',
        placeholder: '48.8583, 2.2945 Eiffel Tower',
        spellcheck: false,
      }),
      half = draft('geoint|places', { lines }),
      paste = async () => {
        if (!lines.value.trim()) return lines.focus();
        if (!(await bring(new File([lines.value], `Pasted places ${++pasted}`)))) return pasted--;
        half.drop();
        lines.value = '';
      };
    set(
      sideB,
      h(
        'div',
        { class: 'col', style: { marginTop: '10px' } },
        h(
          'p',
          { class: 'note' },
          'Show a track or places from a file: GPX, KML, KMZ, GeoJSON, or a spreadsheet saved as CSV. The file stays on this device. Press a dot or the track on the map to read its name and time.',
        ),
        btn('Choose a file', choose, 'hot'),
        h('p', { class: 'note' }, 'Or paste places, one on each line. Rows copied from a spreadsheet work too.'),
        lines,
        btn('Show these places', paste, '', { type: 'button' }),
      ),
      list,
    );
    draw();
  }
  return { tab, hit };
}
/** Slow speeds need a decimal: somebody walks at 4.8 km/h. */
const pace = kmh => (kmh >= 20 ? speed(kmh) : imperial() ? `${(kmh / 1.609344).toFixed(1)} mph` : `${kmh.toFixed(1)} km/h`);
