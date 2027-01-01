// How the map looks: the photo, the names, the buildings, the mountains, and the night side of the Earth.
import { toast } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { dest, sun } from '../core/geo.js';

/** What stands under "Map look": [id, name, whether it is on at first, a word about it]. */
export const LOOKS = [
  ['sat', 'Satellite photo', true],
  ['daynight', 'Day and night', false, 'The night side is dark from far away. From close up the photo is always clear'],
  ['hills', '3D mountains', true],
  ['shade', 'Elevation shading', false],
  ['b3d', '3D buildings', true, 'Hidden while the map lies flat (3D button off)'],
  ['names', 'Place names', true],
];

/* On which days of the last month the mountains were too slow for this device. After so many days they stay off. */
const DAYS = 3,
  slowDays = () => [pref('hills.slow', [])].flat().filter(d => Date.now() - Date.parse(d) < 30 * 864e5);
/** What the reader has chosen of it. */
export function chosenLooks() {
  const L = { ...Object.fromEntries(LOOKS.map(l => [l[0], l[2]])), ...pref('looks', {}) };
  // one slow moment used to switch the mountains off for good. Nobody had chosen that: the box under "Map look" notes what it is set to
  if (!L.hills && pref('hills.keep') == null && slowDays().length < DAYS) L.hills = true;
  return L;
}

/**
 * The part of the Earth where the Sun stands lower than h degrees, h <= 0, as a closed line of [lon, lat]. dec, sublon: where it stands
 * overhead. It is a circle around the spot where it is midnight. Where that holds a pole, the line runs around the whole Earth.
 */
export function darkPart(dec, sublon, h) {
  const d = Math.abs(dec) < 0.3 ? 0.3 : dec, // at the equinoxes the edge would run over both poles
    lat = -d,
    lon = sublon > 0 ? sublon - 180 : sublon + 180,
    far = (90 + h) * (Math.PI / 180) * 6371,
    edge = Array.from({ length: 180 }, (_, i) => dest(lat, lon, i * 2, far));
  if (Math.abs(lat) <= -h) return [...edge, edge[0]];
  const side = Math.sign(lat),
    end = side * (90 - Math.abs(lat) - h), // across the pole
    line = [[lon - 180, end], ...edge.sort((a, b) => a[0] - b[0]), [lon + 180, end]];
  return [...line, [lon + 180, side * 89.9], [lon - 180, side * 89.9], line[0]];
}
/* It gets dark in steps: at sunset, and then the lower the Sun is. Each step lies on the ones before it, and together they let 42 % of the
   light through. Up close one wants to see the photo, so there it is never dark. */
const DUSK = [0, -3, -6, -9, -12, -15],
  SHEET = 1 - 0.42 ** (1 / DUSK.length);

/**
 * Keeps the look of the map as S.looks says. D: what draws, ready: when the map can be drawn on, flat(): whether it is seen from
 * straight above, changed(): S.looks is another one now, and the list has to show it.
 */
export function look(S, D, { ready, flat, changed }) {
  const { map } = S;
  let able = false, // whether the map has taken up its style
    resting = false; // the mountains are off for this visit, which is not what the reader has chosen
  ready.then(() => (able = true));

  const keep = () => put('looks', { ...S.looks, ...(resting && { hills: true }) });
  async function show() {
    await ready;
    const L = S.looks,
      vis = (id, v) => map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none');
    vis('sat', L.sat);
    vis('shade', L.shade);
    blocks();
    for (const { id } of map.getStyle().layers) if (id.startsWith('n-')) vis(id, L.names);
    hills();
    night();
    keep();
  }
  /* A map that lies flat shows the photo alone: seen from straight above, buildings would only hide the real roofs and streets. */
  function blocks() {
    const v = S.looks.b3d && !flat() ? 'visible' : 'none';
    if (map.getLayer('b3d') && map.getLayoutProperty('b3d', 'visibility') !== v) map.setLayoutProperty('b3d', 'visibility', v);
  }
  /* Mountains cost time to draw and cannot be seen from far away, so they are there only from close up. */
  let high = false,
    slow = 0,
    drawn = 0,
    going = false;
  function hills() {
    // A flight can end before the map has taken up its style, and then it refuses mountains with an error, in the middle of what
    // started the flight, such as the board of a place. show() comes here again once the map is ready.
    if (!able) return;
    const want = S.looks.hills && map.getZoom() > (high ? 8 : 8.5);
    if (want === high) return;
    high = want;
    slow = 0;
    map.setTerrain(want ? { source: 'dem', exaggeration: 1 } : null);
  }
  /** The reader has switched one of them on or off. */
  function choose(id, on) {
    S.looks[id] = on;
    if (id === 'hills') {
      resting = false;
      put('hills.keep', on);
      put('hills.slow');
    }
    show();
  }
  /* Old phones, and computers without a graphics card, may manage only a few pictures a second with mountains. So may any other one that
     is busy or saves its battery: then they come back with the next visit. */
  function tooSlow() {
    const today = new Date(Date.now()).toISOString().slice(0, 10),
      days = [...new Set([...slowDays(), today])];
    put('hills.slow', days);
    resting = days.length < DAYS;
    S.looks.hills = false;
    show();
    changed();
    const anyway = {
      t: 'Keep them on',
      run: () => {
        choose('hills', true);
        changed();
      },
    };
    toast(
      resting
        ? 'Mountains are off for this visit, because this device draws them too slowly just now.'
        : `Mountains stay off from now on, because this device drew them too slowly on ${DAYS} days. They are under Layers, Map look.`,
      null,
      anyway,
    );
  }
  map.on('render', () => {
    const now = performance.now(),
      took = now - drawn,
      before = going;
    drawn = now;
    going = map.isMoving();
    if (!high || !going || !before || pref('hills.keep')) return; // at rest nothing is drawn, so only moving counts
    // more than two seconds of slow drawing, spread over at least six pictures
    slow = took > 120 ? slow + Math.min(400, took) : Math.max(0, slow - 200);
    if (slow >= 2200) tooSlow();
  });
  map.on('zoom', hills);

  function night() {
    if (!S.looks.daynight) return D.drop('night-sky');
    const s = sun(Date.now(), 0, 0);
    D.single(
      'night-sky',
      DUSK.map(h => ({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [darkPart(s.dec, s.sublon, h)] },
        properties: {},
      })),
      {
        type: 'fill',
        maxzoom: 8,
        paint: {
          'fill-color': '#06040a',
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, SHEET, 8, 0],
          'fill-antialias': false, // or each step would have a line around it
        },
      },
      'slot-line',
    );
  }
  return { show, choose, blocks, night };
}
