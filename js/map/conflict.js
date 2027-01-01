// The front line in Ukraine (DeepState), where aircraft lose their satellite navigation (GPSJam) and where civilians were
// harmed in Ukraine (Bellingcat).
import { get, snap } from '../core/net.js';
import { day, num, plural } from '../core/dom.js';
import { LAYERS, fromSnap, live, points } from './layers.js';

const F = (geometry, properties) => ({ type: 'Feature', geometry, properties });
/** Areas in one colour each, out of the layer's colour key. line: item => number of its line in the key. */
const painted = (id, rows, shape, line, describe) => ({
  type: 'areas',
  n: rows.length,
  fc: {
    type: 'FeatureCollection',
    features: rows.map((x, i) =>
      F(shape(x), { i, color: LAYERS[id].key[line(x)][0], ...(LAYERS[id].marks?.[line(x)] && { striped: true }) }),
    ),
  },
  get: i => describe(rows[i]),
});

/* ---- the front line ---- */
/* Their map tells the kinds of area apart by colour: [line of the colour key, what it is called] */
const HELD = {
  '#a52714': [0, 'Occupied since February 2022'],
  '#880e4f': [1, 'Occupied before 2022'],
  '#bcaaa4': [2, 'Contested or not known'],
  '#bdbdbd': [2, 'Contested or not known'],
  '#0f9d58': [3, 'Taken back by Ukraine'],
  '#0288d1': [3, 'Taken back by Ukraine'],
};
export async function frontLine() {
  // asked by the reader's own browser: DeepState does not want its data passed on
  const j = await get('https://deepstatemap.live/api/history/last', { src: 'DeepState', ttl: 6e5 }),
    rows = (j.map?.features || []).filter(f => /Polygon$/.test(f.geometry?.type) && HELD[f.properties?.fill]);
  if (!rows.length) throw new Error('DeepState sent something other than its map');
  const at = j.id * 1000,
    what = f => HELD[f.properties.fill];
  return {
    ...painted(
      'front',
      rows,
      f => f.geometry,
      f => what(f)[0],
      f => ({
        title: what(f)[1],
        sub: `As DeepState drew it on ${day(at)}`,
        kind: 'Front line',
        facts: [['Named by them', (f.properties.name || '').split('///')[1]?.trim()]],
        text: 'DeepState is a Ukrainian group that follows the war from open sources. Others draw some places differently.',
        links: [['See their map', 'https://deepstatemap.live/en']],
      }),
    ),
    ...live('DeepState', 'https://deepstatemap.live/en'),
    asOf: new Date(at).toISOString().slice(0, 10),
    text: day(at),
    attribution: '<a href="https://deepstatemap.live/en" target="_blank" rel="noopener">Front line: DeepStateMap.live</a>',
  };
}

/* ---- GPS interference ---- */
export async function jamming() {
  const s = await snap('jamming'),
    { rows, all, date } = s.data,
    share = ([good, bad]) => (100 * (bad - 1)) / (good + bad); // their formula: one aircraft alone proves nothing
  return {
    ...painted(
      'gps',
      rows,
      x => ({ type: 'Polygon', coordinates: [x[2]] }),
      x => (share(x) > 10 ? 0 : 1),
      x => ({
        title: `${Math.round(share(x))}% of aircraft had poor navigation`,
        sub: `On ${day(date)}`,
        kind: 'GPS interference',
        facts: [
          ['Aircraft with poor navigation', num(x[1])],
          ['Aircraft without trouble', num(x[0])],
        ],
        text: 'Mostly a sign that somebody disturbs satellite navigation. Training flights with sharp turns can look the same. It is measured in the air, so a phone on the ground may work well. The share leaves one aircraft out, as GPSJam does, because a single one proves nothing.',
        links: [['See that day at GPSJam', 'https://gpsjam.org/?date=' + date]],
      }),
    ),
    ...fromSnap(s),
    text: day(date),
    note: `Disturbed in ${num(rows.length)} of the ${plural(all, 'area')} that aircraft crossed that day`,
  };
}

/* ---- harm to civilians ---- */
const host = u => new URL(u).hostname.replace(/^www\./, '');
export async function civilianHarm() {
  const s = await snap('harm');
  return points(
    s.data,
    x => x[2],
    x => x[3],
    ([id, date, , , place, text, hit, weapon, sources, graphic]) => ({
      id,
      title: place || 'Ukraine',
      sub: day(date),
      kind: 'Harm to civilians',
      at: date,
      facts: [
        ['What was hit', hit],
        ['Weapon', weapon],
      ],
      text: text + (graphic ? '\nThe sources show graphic pictures.' : ''),
      links: sources.map(u => [`${graphic ? 'Graphic: ' : ''}${host(u)}`, u]),
      send: ['phrase', place],
    }),
    fromSnap(s),
  );
}
