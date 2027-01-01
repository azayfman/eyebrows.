// Measuring on a map: distance and direction along a line of points, and the area inside them.
import { h, set, btn } from '../core/dom.js';
import { compass } from '../core/geo.js';
import { EVEN, evenSin, onward, way } from '../core/earth.js';
import { area, dist, imperial } from '../core/units.js';

const rad = d => (d * Math.PI) / 180;
/** The shortest way from a to b, both [lon, lat]: { km, az }, on the real, flattened Earth. */
export const leg = (a, b) => way([a[1], a[0]], [b[1], b[0]]);
/** Compass direction from a to b in degrees, both [lon, lat], as you would set off. */
export const heading = (a, b) => leg(a, b).az;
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
      { km, az } = i ? leg(a, b) : { km: 0 },
      n = Math.ceil(km / step);
    for (let k = 1; k < n; k++) {
      const [y, x] = onward([a[1], a[0]], az, (km * k) / n);
      add(x, y);
    }
    add(b[0], b[1]);
  });
  return out;
}
/** Area inside [lon, lat] points on the Earth whose sides are the shortest ways, in km². The smaller part counts as the inside. */
export function areaOf(p) {
  const ring = shortest([...p, p[0]], 50),
    half = ring.map(c => Math.tan(Math.asin(evenSin(c[1])) / 2));
  let s = 0;
  for (let i = 1; i < ring.length; i++) {
    const wide = rad(ring[i][0] - ring[i - 1][0]),
      [u, v] = [half[i - 1], half[i]];
    // what lies between the south pole and this side: as far as the equator, and from there on
    s += wide + 2 * Math.atan2(Math.sin(wide / 2) * (u + v), Math.cos(wide / 2) * (1 + u * v));
  }
  const inside = Math.abs(s * EVEN * EVEN);
  return Math.min(inside, 4 * Math.PI * EVEN * EVEN - inside);
}
/**
 * What a ruler draws for its points, as it is measured: the area inside them (k: 'a'), the way through them ('l'), and the points
 * ('p'). An area with a pole in it is closed by way of the pole. words(km): writes the length of each part beside it ('t').
 */
export function shapesOf(p, words) {
  const f = (type, coordinates, k, t) => ({ type: 'Feature', properties: { k, t }, geometry: { type, coordinates } }),
    out = p.map(c => f('Point', c, 'p'));
  if (words)
    for (let i = 1; i < p.length; i++) {
      const { km, az } = leg(p[i - 1], p[i]);
      if (km > 0) out.push(f('Point', onward([p[i - 1][1], p[i - 1][0]], az, km / 2).reverse(), 't', words(km)));
    }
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
/** How those lengths look: a layer for what shapesOf() gives as 't'. */
export const lengths = (id, color) => ({
  id,
  type: 'symbol',
  filter: ['==', ['get', 'k'], 't'],
  layout: {
    'text-field': ['get', 't'],
    'text-font': ['Noto Sans Bold'],
    'text-size': 13,
    'text-variable-anchor': ['bottom', 'top', 'left', 'right'],
    'text-radial-offset': 0.6,
    'text-padding': 1,
  },
  paint: { 'text-color': color, 'text-halo-color': '#0b0910', 'text-halo-width': 2 },
});
/**
 * Lets the reader move the points of a ruler with the mouse or a finger. points(): the [lon, lat] points that can be taken now, or
 * nothing. moved(): one of them lies somewhere else. Gives hit(point): whether there is a point of the ruler at this spot of the screen.
 */
export function movable(map, points, moved) {
  const canvas = map.getCanvas(),
    /* the point under the mouse or the finger, which needs more room */
    under = ({ x, y }, room = matchMedia('(pointer: coarse)').matches ? 22 : 9) => {
      const l = (points() || []).map(c => {
        // the way may go on past 180 degrees, so each point is looked for where the map shows it
        const at = map.project(nearCenter(c));
        return Math.hypot(at.x - x, at.y - y);
      });
      const i = l.indexOf(Math.min(...l));
      return l[i] <= room ? i : -1;
    },
    nearCenter = ([x, y]) => [x + 360 * Math.round((map.getCenter().lng - x) / 360), y];
  const take = e => {
    if (e.points?.length > 1) return; // two fingers move the map
    const i = under(e.point);
    if (i < 0) return;
    e.preventDefault(); // the map stays where it is
    const [move, end] = e.type === 'touchstart' ? ['touchmove', 'touchend'] : ['mousemove', 'mouseup'],
      go = ev => {
        const to = ev.lngLat.wrap();
        points()[i] = [to.lng, to.lat];
        canvas.style.cursor = 'grabbing';
        moved();
      },
      drop = () => {
        map.off(move, go);
        removeEventListener(end, drop, true);
        removeEventListener('touchcancel', drop, true);
        canvas.style.cursor = '';
      };
    map.on(move, go);
    // also when it is let go beside the map
    addEventListener(end, drop, true);
    addEventListener('touchcancel', drop, true);
  };
  map.on('mousedown', take);
  map.on('touchstart', take);
  return at => under(at) >= 0;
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
        btn('Done', () => me.toggle(false), 'sm', { title: 'Escape does the same' }),
      ),
    );
  function draw() {
    undo.disabled = clear.disabled = !p.length;
    let total = 0;
    const legs = p.slice(1).map((b, i) => leg(p[i], b).km);
    legs.forEach(l => (total += l));
    set(
      out,
      !p.length
        ? h(
            'p',
            { class: 'note' },
            matchMedia('(pointer: coarse)').matches
              ? 'Tap the first point on the map.'
              : 'Click the first point. With the keyboard, move the map and press Enter for the middle.',
          )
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
              p.length === 2 && h('p', { class: 'fine' }, 'Any point can be dragged to another place.'),
            ],
    );
    const data = shapesOf(p, len);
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
    map.addLayer({ ...lengths('measure-t', '#ffffff'), source: 'measure' });
  }
  const onPoint = movable(
    map,
    () => me.on && p,
    () => draw(),
  );
  addEventListener('hb:units', () => me.on && draw());
  const me = {
    el,
    on: false,
    /** What it has measured, for a picture of the map: a few words, or nothing. */
    words() {
      if (p.length < 2) return '';
      const legs = p.slice(1).map((b, i) => leg(p[i], b)),
        way = len(legs.reduce((n, l) => n + l.km, 0));
      return legs.length < 2
        ? `${way}, going ${compass(legs[0].az)} (${legs[0].az.toFixed(0)}°)`
        : `${way} in ${legs.length} parts, area inside ${area(areaOf(p), areaOf(p) < 100 ? 2 : 0)}`;
    },
    toggle(v = !me.on) {
      me.on = v;
      el.hidden = !v;
      p = [];
      draw();
      changed?.(v);
    },
    click({ lng, lat }, at) {
      if (at && onPoint(at)) return; // it took hold of a point that is there already
      p.push([((((lng + 180) % 360) + 360) % 360) - 180, lat]);
      draw();
    },
  };
  return me;
}
