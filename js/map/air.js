// Fine dust in the air: home sensors, without those that are plainly broken, and a model for the large cities of every country.
import { get, snap } from '../core/net.js';
import { num, regionName, when } from '../core/dom.js';
import { dist } from '../core/units.js';
import { LAYERS, fromSnap, live, points } from './layers.js';

// US limits for a whole day (EPA, 2024), used here as a yardstick for a reading of a few minutes
const step = v => [9, 35.4, 55.4, 125.4, 225.4].filter(t => v > t).length,
  N = ['good', 'moderate', 'unhealthy for sensitive people', 'unhealthy', 'very unhealthy', 'hazardous'],
  color = v => LAYERS.air.key[step(v)][0],
  // what is written decides over the colour and the word: an average of 9.7 is shown as 10, and 10 is no longer good
  tenths = v => Math.round(v * 10) / 10;

const SIDE = 0.3; // degrees: a square and those around it reach 30 to 50 km
/** How many of a sorted list are below v. */
const below = (l, v) => {
  let a = 0,
    b = l.length;
  while (a < b) {
    const m = (a + b) >> 1;
    l[m] < v ? (a = m + 1) : (b = m);
  }
  return a;
};
/**
 * The sensors that cannot be right, by their neighbours. rows: [[lat, lon, reading], ...]. Left out is a reading many times higher than
 * the middle one around it when hardly any other comes near it, and one of nearly nothing where all others see dust. A sensor
 * without four neighbours cannot be judged, and stays.
 */
export function misfits(rows) {
  const squares = new Map(),
    at = r => [Math.floor(r[0] / SIDE), Math.floor(r[1] / SIDE)];
  for (const r of rows) {
    const k = at(r).join();
    (squares.get(k) || squares.set(k, []).get(k)).push(r[2]);
  }
  const around = new Map(), // of each square, the sorted readings in it and in the eight beside it
    near = r => {
      const [a, o] = at(r),
        k = a + ',' + o;
      if (!around.has(k)) {
        const l = [];
        for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) l.push(...(squares.get(a + i + ',' + (o + j)) || []));
        around.set(
          k,
          l.sort((x, y) => x - y),
        );
      }
      return around.get(k);
    };
  return new Set(
    rows.filter(r => {
      const l = near(r),
        n = l.length;
      if (n < 5) return false;
      const middle = l[n >> 1],
        v = r[2];
      if (v > 25 && v > middle * 5 + 15) return (n - below(l, v / 2) - 1) / n < 0.1;
      return middle > 10 && v < middle / 8 && below(l, v * 3 + 3) / n < 0.15;
    }),
  );
}
export async function sensors() {
  const j = await get('https://data.sensor.community/static/v2/data.dust.min.json', {
      src: 'Sensor.Community',
      ttl: 6e5,
      timeout: 60000,
    }),
    seen = new Set(),
    all = [];
  for (const x of j) {
    const v = x.sensordatavalues.find(q => q.value_type === 'P2');
    if (!v || seen.has(x.location.id) || +v.value > 900) continue;
    seen.add(x.location.id);
    all.push([+x.location.latitude, +x.location.longitude, tenths(+v.value), x.location.country, x.location.id]);
  }
  const wrong = misfits(all),
    rows = all.filter(r => !wrong.has(r));
  return {
    ...points(
      rows,
      r => r[0],
      r => r[1],
      r => ({
        id: r[4],
        title: `${r[2].toFixed(1)} µg/m³ PM2.5`,
        sub: `A whole day like this would be ${N[step(r[2])]}`,
        kind: 'Air sensor',
        text: 'One home sensor over the last few minutes. The names are for the average of a full day, so a short peak is not an alarm. Fog can push the reading up.',
        facts: [
          ['Country', regionName(r[3])],
          ['Station', r[4]],
        ],
      }),
      live('Sensor.Community', 'https://sensor.community/'),
    ),
    note: wrong.size ? `${num(wrong.size)} sensors are left out, because they do not fit those around them at all` : '',
    colors: rows.map(r => color(r[2])),
    figures: rows.map(r => Math.round(r[2])),
    mean: {
      of: rows.map(r => r[2]),
      steps: [0, 10, 36, 56, 126, 226].map((v, i) => [v, LAYERS.air.key[i][0]]),
      words: v => `on average ${Math.round(v)} µg/m³`,
    },
  };
}
/** The large cities of the world, as a weather model sees their air at this hour. raw rows: [name, country, lat, lon, reading] */
export async function cities() {
  const s = await snap('cityair'),
    { from, rows } = s.data,
    hour = Math.max(0, Math.min(rows[0][4].length - 1, Math.floor((Date.now() / 1e3 - from) / 3600))),
    at = (from + hour * 3600) * 1e3,
    l = rows.map(r => [...r.slice(0, 4), r[4][hour] == null ? null : Math.round(r[4][hour])]).filter(r => r[4] != null);
  return {
    ...points(
      l,
      r => r[2],
      r => r[3],
      r => ({
        id: r[0] + r[1],
        title: `${r[0]}: ${num(r[4])} µg/m³ PM2.5`,
        sub: `A whole day like this would be ${N[step(r[4])]}`,
        kind: 'Air in a city',
        text: `Worked out by the model of Copernicus, the European Union’s programme, for a square of about ${dist(45)}. Beside a busy road or a fire the air can be much worse.`,
        facts: [
          ['Country', regionName(r[1])],
          ['Worked out for', when(at, true)],
        ],
      }),
      fromSnap(s),
    ),
    frame: s.updated + hour, // the same copy says something else an hour later
    nocluster: true,
    colors: l.map(r => color(r[4])),
    figures: l.map(r => r[4]),
    grow: [0, 3.2, 3, 4.6, 10, 7, 16, 10],
  };
}
