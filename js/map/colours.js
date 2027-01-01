// The countries, or the states of the US, coloured by one measure, and the key that says what the colours mean.
import { h, set, btn, compact, link, plural, spinner } from '../core/dom.js';
import { put } from '../core/store.js';
import { snap } from '../core/net.js';
import { countries, km } from '../core/geo.js';
import { MEASURES, code3 } from './layers.js';
import { collect } from './draw.js';
import { baseStyle } from './style.js';

/* Colours for the countries, from little to much. Neither holds a colour of the sea. The second is for what nobody wants much of. */
const RAMP = ['#4a2a72', '#7340a6', '#a05cd0', '#c788e6', '#e4b7f0', '#fdeefb'],
  FIRE = ['#5b2018', '#93331b', '#cb521c', '#ee8430', '#fbbd5c', '#fff0b3'];
/** The ramp of colours that a measure gets. */
export const rampOf = M => (M?.warm ? FIRE : RAMP);
/* While the countries are coloured the photo is grey and dark from far away, so that nothing but the countries has a colour. */
const DIM = {
  'raster-saturation': ['interpolate', ['linear'], ['zoom'], 5, -0.9, 10, 0.05],
  'raster-brightness-max': ['interpolate', ['linear'], ['zoom'], 5, 0.34, 10, 1],
};
/* "$705 a person" and "$806 a person" as "$705 to $806 a person": what both end with is said once. */
const bare = (a, b) => {
    const end = / .+$/.exec(a)?.[0];
    return end && b.endsWith(end) ? a.slice(0, -end.length) : a;
  },
  range = (a, b) => `${bare(a, b)} to ${b}`;

/** S: the map view; what is coloured now stands in S.measure and S.choro. P: its parts, see map.js. */
export function countryColours(S, P) {
  const { map, el } = S,
    { box, ready } = P;
  const legend = h('div', { class: 'legendbox', hidden: true, role: 'group', 'aria-label': 'What the country colours mean' });
  el.append(legend);
  let unfolded = null; // what the reader chose: the whole key, or only a strip with both ends
  /* On a small map the key is only a strip of its colours until somebody presses it. */
  function foldLegend() {
    const c = P.cover.covered(),
      small = compact() || (box.clientWidth - c.left - c.right) * (box.clientHeight - P.travel.padding().bottom) < 42e4,
      open = unfolded ?? !small;
    legend.classList.toggle('folded', !open);
    const b = legend.querySelector('.keystrip');
    b?.setAttribute('aria-expanded', open);
    if (b) b.title = open ? 'Fold this key' : 'Show the whole key';
  }
  let paint = 0; // only the newest call may draw
  const clear = baseStyle().layers.find(l => l.id === 'sat').paint,
    dim = on => {
      for (const k in DIM) map.setPaintProperty('sat', k, on ? DIM[k] : clear[k]);
    };
  /* Stripes over a country whose figure is an old one. */
  function stripes() {
    if (map.hasImage('stripes')) return;
    const N = 16,
      px = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) if (((i % N) + Math.floor(i / N)) % N < 5) px.set([11, 9, 16, 200], i * 4);
    map.addImage('stripes', { width: N, height: N, data: px }, { pixelRatio: 2 });
  }
  async function paintCountries(id) {
    const run = ++paint;
    S.measure = id || null;
    if (id) S.lastMeasure = id;
    P.buttons.update();
    P.list.picked(id || '');
    legend.hidden = !id;
    S.choro = null;
    const M = MEASURES.find(m => m.id === id);
    if (M) set(legend, h('b', M.name), spinner());
    await ready;
    if (run !== paint) return;
    for (const l of ['choro-old', 'choro']) if (map.getLayer(l)) map.removeLayer(l);
    if (map.getSource('choro')) map.removeSource('choro');
    if (!M) return dim(false);
    try {
      const v = await M.load(),
        shapes = M.states ? (await snap('states')).data : await countries();
      if (run !== paint) return;
      const key = c => (M.states ? c.n : code3(c)),
        // only places that can be coloured take part in the classes
        vals = [...new Set(shapes.map(key))]
          .map(k => v.get(k))
          .filter(Number.isFinite)
          .sort((a, b) => a - b),
        // classes with about the same number of countries. Equal limits are taken once: half the world has 100% electricity
        q = [...new Set([1, 2, 3, 4, 5].map(i => vals[Math.floor((vals.length * i) / 6)]))].filter(t => t > vals[0]),
        ramp = rampOf(M),
        colors = q.length ? [...q, 0].map((_, i) => ramp[Math.round((i * (ramp.length - 1)) / q.length)]) : [ramp[3]],
        color = x => (Number.isFinite(x) ? colors[q.filter(t => x >= t).length] : '#00000000');
      if (!vals.length) throw new Error('No figures came with this.');
      map.addSource('choro', {
        type: 'geojson',
        data: collect(
          shapes.map((c, i) => ({
            type: 'Feature',
            geometry: { type: c.t, coordinates: c.g },
            properties: { i, c: color(v.get(key(c))), old: !!v.old?.(key(c)) },
          })),
        ),
      });
      stripes();
      const layer = (id, more, paint) =>
        map.addLayer({ id, type: 'fill', source: 'choro', ...more, paint: { 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.94, 9, 0.25], ...paint } }, 'slot-area'); // prettier-ignore
      layer('choro', {}, { 'fill-color': ['get', 'c'], 'fill-outline-color': '#0b0910' });
      layer('choro-old', { filter: ['get', 'old'] }, { 'fill-pattern': 'stripes' });
      dim(true);
      S.choro = { M, v, shapes, key };
      const f = M.fmt,
        aged = shapes.map(key).filter(k => v.old?.(k)).map(k => v.of.get(k)), // prettier-ignore
        span = l => (Math.min(...l) < Math.max(...l) ? `${Math.min(...l)} to ${Math.max(...l)}` : `${l[0]}`),
        words = i =>
          !q.length
            ? f(vals[0])
            : i === 0
              ? `Under ${f(q[0])}`
              : i === q.length
                ? `${f(q[i - 1])} or more`
                : range(f(q[i - 1]), f(q[i]));
      set(
        legend,
        h(
          'button',
          {
            type: 'button',
            class: 'keystrip',
            onclick: () => {
              unfolded = legend.classList.contains('folded');
              foldLegend();
            },
          },
          h('b', M.name),
          h(
            'span',
            { class: 'ends' },
            h('span', bare(f(vals[0]), f(vals.at(-1)))),
            h('i', { class: 'ramp' }, colors.map(c => h('i', { style: { background: c } }))), // prettier-ignore
            h('span', f(vals.at(-1))),
          ),
        ),
        h(
          'ul',
          { class: 'classes' },
          colors.map((c, i) => h('li', h('i', { style: { background: c } }), words(i))),
        ),
        h(
          'div',
          { class: 'fine' },
          `${plural(vals.length, 'place')}, from ${range(f(vals[0]), f(vals.at(-1)))}.${v.years ? ` Figures of ${v.years}.` : ''} `,
          aged.length > 0 && [
            h('i', { class: 'striped', style: { '--lc': ramp[3] } }),
            ` Striped: ${plural(aged.length, 'older figure')}, of ${span(aged)}. `,
          ],
          v.gone?.size
            ? `Uncoloured: no figure, or only one from ${span([...v.gone.values()].map(x => x[1]))}. `
            : 'Uncoloured: no figure. ',
          M.note && M.note + ' ',
          link(M.source, M.url),
        ),
        M.states && wayBtn,
      );
      S.choro.classes = colors.map((c, i) => [c, words(i)]);
      foldLegend();
      way();
    } catch (e) {
      if (run !== paint) return;
      dim(false);
      set(
        legend,
        h('b', M.name),
        h('p', { class: 'err' }, `Could not load: ${e.message}`),
        btn('Try again', () => paintCountries(id), 'sm'),
      );
    }
  }
  /* still: an address chose it, which also says where the map is. */
  const chooseMeasure = (id, still) => {
    put('measure.' + S.module, id || '');
    P.bar.now();
    const painted = paintCountries(id);
    if (!still && MEASURES.find(m => m.id === id)?.states && !statesSeen()) toStates();
    return painted;
  };
  /* A measure of the states of the US says nothing where none of them is on the screen. Then its key leads there. */
  const LOWER48 = [-125, 24, -66.5, 49.5],
    statesSeen = () => {
      const c = P.cover.covered(),
        [w, t] = [box.clientWidth, box.clientHeight],
        p = map.project([-96, 38.5]), // Kansas, and the globe must not turn it away
        back = map.unproject(p);
      return (
        !w ||
        (p.x > c.left && p.x < w - c.right && p.y > c.top && p.y < t - c.bottom && km(38.5, -96, back.lat, back.lng) < 300) ||
        (c => c.lng > LOWER48[0] && c.lng < LOWER48[2] && c.lat > LOWER48[1] && c.lat < LOWER48[3])(map.getCenter().wrap())
      );
    },
    toStates = () => {
      P.bar.leap();
      P.travel.fit(LOWER48);
    },
    wayBtn = btn('Show the United States', toStates, 'sm way', { hidden: true }),
    way = () => (wayBtn.hidden = !S.choro?.M.states || statesSeen());
  map.on('moveend', way);

  return { paint: paintCountries, choose: chooseMeasure, foldLegend };
}
