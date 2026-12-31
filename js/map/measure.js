// Measuring on a map: distance and direction along a line of points, and the area inside them.
import { h, set, btn, num } from '../core/dom.js';
import { km, compass } from '../core/geo.js';

const R = 6371.0088,
  rad = d => (d * Math.PI) / 180;
/** Compass direction from a to b in degrees, both [lon, lat], as you would set off. */
export function heading(a, b) {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1])),
    x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
/** Area inside a ring of [lon, lat] points on the globe, in km². */
export function areaOf(p) {
  let s = 0;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    let w = b[0] - a[0];
    if (w > 180) w -= 360;
    if (w < -180) w += 360;
    s += rad(w) * (2 + Math.sin(rad(a[1])) + Math.sin(rad(b[1])));
  });
  return Math.abs((s * R * R) / 2);
}
const len = d => (d < 1 ? `${num(Math.round(d * 1e3))} m` : d < 100 ? `${d.toFixed(2)} km` : `${num(Math.round(d))} km`),
  size = a => (a < 1 ? `${num(Math.round(a * 1e6))} m²` : a < 100 ? `${a.toFixed(2)} km²` : `${num(Math.round(a))} km²`);

/**
 * A measuring tool for one map. Put `el` on the page, call `toggle()` to start and stop, and send every click to `click(lngLat)`
 * while `on` is true. `changed(on)` is told when it starts and stops.
 */
export function measurer(map, { changed } = {}) {
  let p = [];
  const out = h('div', { role: 'status', 'aria-live': 'polite' }),
    undo = btn('Undo', () => (p.pop(), draw()), 'sm', { title: 'Take back the last point' }),
    clear = btn('Clear', () => ((p = []), draw()), 'sm'),
    el = h(
      'div',
      { class: 'measurebox', hidden: true, role: 'group', 'aria-label': 'Measure' },
      h('b', 'Measure'),
      out,
      h(
        'div',
        { class: 'row' },
        undo,
        clear,
        btn('Done', () => me.toggle(false), 'sm'),
      ),
    );
  function draw() {
    undo.disabled = clear.disabled = !p.length;
    let total = 0;
    const legs = p.slice(1).map((b, i) => km(p[i][1], p[i][0], b[1], b[0]));
    legs.forEach(l => (total += l));
    set(
      out,
      !p.length
        ? h('p', { class: 'note' }, 'Click the first point. With the keyboard, move the map and press Enter for the middle.')
        : p.length === 1
          ? h('p', { class: 'note' }, 'Click the next point.')
          : [
              h('p', { class: 'mono big' }, len(total)),
              h(
                'p',
                { class: 'fine' },
                `${legs.length > 1 ? `Last part ${len(legs.at(-1))}, going ` : 'Going '}${compass(heading(p.at(-2), p.at(-1)))} (${heading(p.at(-2), p.at(-1)).toFixed(0)}°)`,
              ),
              p.length > 2 && h('p', { class: 'fine' }, `Area inside, back to the start: ${size(areaOf(p))}`),
            ],
    );
    const f = (type, coordinates, k) => ({ type: 'Feature', properties: { k }, geometry: { type, coordinates } }),
      // keep a line that crosses the date line in one piece
      line = p.reduce((l, [x, y]) => {
        const was = l.at(-1)?.[0] ?? x;
        l.push([x + 360 * Math.round((was - x) / 360), y]);
        return l;
      }, []),
      data = {
        type: 'FeatureCollection',
        features: [
          line.length > 2 && f('Polygon', [[...line, line[0]]], 'a'),
          line.length > 1 && f('LineString', line, 'l'),
          ...line.map(c => f('Point', c, 'p')),
        ].filter(Boolean),
      };
    if (map.getSource('measure')) return map.getSource('measure').setData(data);
    if (!p.length) return;
    map.addSource('measure', { type: 'geojson', data });
    const add = (k, type, paint) =>
      map.addLayer({ id: 'measure-' + k, type, source: 'measure', filter: ['==', ['get', 'k'], k], paint });
    add('a', 'fill', { 'fill-color': '#ffffff', 'fill-opacity': 0.12 });
    add('l', 'line', { 'line-color': '#ffffff', 'line-width': 2.4, 'line-dasharray': [2, 1.4] });
    add('p', 'circle', {
      'circle-color': '#ffffff',
      'circle-radius': 4.5,
      'circle-stroke-color': '#0b0910',
      'circle-stroke-width': 1.6,
    });
  }
  const me = {
    el,
    on: false,
    toggle(v = !me.on) {
      me.on = v;
      el.hidden = !v;
      p = [];
      draw();
      changed?.(v);
    },
    click({ lng, lat }) {
      p.push([((((lng + 180) % 360) + 360) % 360) - 180, lat]);
      draw();
    },
  };
  return me;
}
