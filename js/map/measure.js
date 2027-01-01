// Measuring on a map: distance and direction along a line of points, and the area inside them.
import { h, set, btn } from '../core/dom.js';
import { km, compass } from '../core/geo.js';
import { area, dist, imperial } from '../core/units.js';

const R = 6371.0088,
  rad = d => (d * Math.PI) / 180,
  deg = r => (r * 180) / Math.PI;
/** Compass direction from a to b in degrees, both [lon, lat], as you would set off. */
export function heading(a, b) {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1])),
    x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
/**
 * The shortest way through a line of [lon, lat] points, with a point at least every `step` km: a map draws straight lines between
 * points, and on a globe that is a detour. Longitudes go on past 180, so that the line stays in one piece at the date line.
 */
export function shortest(p, step = 100) {
  const out = [],
    add = (x, y) => {
      const was = out.at(-1)?.[0] ?? x;
      out.push([x + 360 * Math.round((was - x) / 360), y]);
    };
  p.forEach((b, i) => {
    const a = p[i - 1],
      way = i ? km(a[1], a[0], b[1], b[0]) : 0,
      n = Math.ceil(way / step),
      w = way / R; // as an angle
    if (n > 1 && Math.sin(w) > 1e-9) {
      const at = ([x, y]) => [Math.cos(rad(y)) * Math.cos(rad(x)), Math.cos(rad(y)) * Math.sin(rad(x)), Math.sin(rad(y))],
        [u, v] = [at(a), at(b)];
      for (let k = 1; k < n; k++) {
        const [s, t] = [Math.sin((1 - k / n) * w) / Math.sin(w), Math.sin((k / n) * w) / Math.sin(w)],
          [x, y, z] = u.map((q, j) => q * s + v[j] * t);
        add(deg(Math.atan2(y, x)), deg(Math.atan2(z, Math.hypot(x, y))));
      }
    }
    add(b[0], b[1]);
  });
  return out;
}
/** Area inside [lon, lat] points on the globe whose sides are the shortest ways, in km². The smaller part counts as the inside. */
export function areaOf(p) {
  const ring = shortest([...p, p[0]], 50);
  let s = 0;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]];
    s += rad(b[0] - a[0]) * (2 + Math.sin(rad(a[1])) + Math.sin(rad(b[1])));
  }
  const inside = Math.abs((s * R * R) / 2);
  return Math.min(inside, 4 * Math.PI * R * R - inside);
}
/**
 * What a ruler draws for its points, as it is measured: the area inside them (k: 'a'), the way through them ('l'), and the points
 * ('p'). An area with a pole in it is closed by way of the pole.
 */
export function shapesOf(p) {
  const f = (type, coordinates, k) => ({ type: 'Feature', properties: { k }, geometry: { type, coordinates } }),
    out = p.map(c => f('Point', c, 'p'));
  if (p.length > 1) out.unshift(f('LineString', shortest(p), 'l'));
  if (p.length > 2) {
    const ring = shortest([...p, p[0]]);
    if (Math.abs(ring.at(-1)[0] - ring[0][0]) > 180) {
      const pole = p.reduce((n, c) => n + c[1], 0) > 0 ? 89.9 : -89.9;
      ring.push([ring.at(-1)[0], pole], [ring[0][0], pole], ring[0]);
    }
    out.unshift(f('Polygon', [ring], 'a'));
  }
  return { type: 'FeatureCollection', features: out };
}
// two decimals up to 100 of the unit
const len = d => dist(d, d < (imperial() ? 161 : 100) ? 2 : 0);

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
              p.length > 2 &&
                h('p', { class: 'fine' }, `Area inside, back to the start: ${area(areaOf(p), areaOf(p) < 100 ? 2 : 0)}`),
            ],
    );
    const data = shapesOf(p);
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
  addEventListener('hb:units', () => me.on && draw());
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
