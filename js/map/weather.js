// Weather warnings outside the United States, and the paths of tropical storms.
import { get, snap } from '../core/net.js';
import { byCode } from '../core/geo.js';
import { h, num, plural, regionName, utc, when } from '../core/dom.js';
import { LAYERS, fromSnap, points } from './layers.js';

const shape = (geometry, properties) => ({ type: 'Feature', geometry, properties }),
  LEVEL = ['Not graded', 'Minor', 'Moderate', 'Severe', 'Extreme'],
  COLOUR = ['', 'Green', 'Yellow', 'Orange', 'Red'], // of the services that belong to MeteoAlarm
  color = level => LAYERS.storms.key[4 - level][0],
  cap = s => s.charAt(0).toUpperCase() + s.slice(1),
  // a warning without an end holds until its service takes it back
  holds = (until, now) => !until || Date.parse(until) > now,
  time = ([, , from, until], now) =>
    Date.parse(from) > now
      ? until
        ? `${when(from)} to ${when(until)}`
        : `From ${when(from)}, no end given`
      : until
        ? `Now, until ${when(until)}`
        : 'Now, no end given';
/* What the kinds of MeteoAlarm are about. Its feeds only have short labels for them, such as "Coastalevent" and "Snow-ice". */
const KIND = {
  wind: 'Strong wind',
  'snow ice': 'Snow or ice',
  thunderstorm: 'Thunderstorms',
  thunderstorms: 'Thunderstorms',
  fog: 'Fog',
  'high temperature': 'Heat',
  'low temperature': 'Cold',
  coastalevent: 'High waves or flooding at the coast',
  'forest fire': 'Danger of forest fires',
  forestfire: 'Danger of forest fires',
  avalanche: 'Danger of avalanches',
  avalanches: 'Danger of avalanches',
  rain: 'Heavy rain',
  flooding: 'Floods',
  flood: 'Floods',
  'rain flood': 'Rain that may cause floods',
  'marine hazard': 'Danger at sea',
  drought: 'Drought',
};
/** Words of a weather service, easier to read: "HeavySnow Advisory" and "ALERTA AMARILLA" are written by machines. */
const readable = s => cap(s === s.toUpperCase() ? s.toLowerCase() : s.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')),
  kindName = s =>
    KIND[
      s
        .toLowerCase()
        .replace(/[-_ ]+/g, ' ')
        .trim()
    ] || readable(s);

/** Every area in Europe that its weather service warns for, in the colour of the strongest warning. */
export async function europe() {
  const [s, areas] = await Promise.all([snap('warnings'), snap('warnareas')]),
    now = Date.now(),
    all = s.data.rows
      .map(([cc, name, where, l]) => ({ cc, name, where, l: l.filter(w => holds(w[3], now)) }))
      .filter(x => x.l.length),
    use = all
      .map(x => ({ ...x, rings: typeof x.where === 'string' ? areas.data[x.where] : x.where }))
      .filter(x => x.rings?.length)
      // the strongest are drawn last, so on top
      .sort((a, b) => a.l[0][0] - b.l[0][0]),
    pairs = r => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i], r[2 * i + 1]]);
  return {
    type: 'areas',
    n: use.length,
    left: all.length - use.length,
    leftWhy: 'without an outline',
    fc: {
      type: 'FeatureCollection',
      features: use.map((x, i) =>
        shape({ type: 'MultiPolygon', coordinates: x.rings.map(r => [pairs(r)]) }, { i, color: color(x.l[0][0]) }),
      ),
    },
    id: i => use[i].cc + use[i].name,
    get: i => {
      const { cc, name, l } = use[i],
        [level, kind] = l[0];
      return {
        title: kindName(kind) + (l.length > 1 ? ` and ${plural(l.length - 1, 'more warning')}` : ''),
        sub: `${name}, ${regionName(cc)}`,
        kind: 'Weather warning',
        facts: [
          ['Highest level', `${LEVEL[level]} (${COLOUR[level].toLowerCase()})`],
          ...l.slice(0, 12).map(w => [`${kindName(w[1])}, ${COLOUR[w[0]].toLowerCase()}`, time(w, now)]),
        ],
        text: 'Issued by the country’s own weather service and passed on by MeteoAlarm. Delays are possible. For the newest, and for what to do, see MeteoAlarm or the service itself.',
        links: [['Open MeteoAlarm', `https://meteoalarm.org?region=${cc === 'GB' ? 'UK' : cc}`]],
      };
    },
    ...fromSnap(s),
    frame: s.updated + all.length + '/' + all.reduce((n, x) => n + x.l.length, 0), // warnings end between two copies
  };
}

const listed = l => l.reduce((n, w) => n + w[2], 0),
  /* until when the warnings of one kind hold: some services, above all in China, often give no end */
  ends = (n, until, open) =>
    !until
      ? 'no end given'
      : `${n - open > 1 ? 'the last ' : ''}until ${when(until)}` + (open ? `, ${num(open)} with no end given` : '');
/** The countries that neither MeteoAlarm nor the US service covers: one ring for each, with how many warnings are in force. */
export async function others() {
  const [s, m] = await Promise.all([snap('warnings'), byCode()]),
    now = Date.now(),
    rows = s.data.world
      .map(([cc, , total, l]) => {
        // of a kind whose last given end is over, those without an end still hold
        const left = l
          .map(([level, event, n, until, places, open = 0]) =>
            Date.parse(until) > now ? [level, event, n, until, places, open] : [level, event, open, '', places, open],
          )
          .filter(w => w[2]);
        return { cc, c: m.get(cc), n: total - listed(l) + listed(left), l: left };
      })
      .filter(x => x.l.length),
    d = points(
      rows,
      x => x.c?.y,
      x => x.c?.x,
      ({ cc, n, l }) => ({
        id: cc,
        title: `${regionName(cc)}: ${plural(n, 'weather warning')}`,
        sub: `The strongest is ${LEVEL[l[0][0]].toLowerCase()}`,
        kind: 'Weather warnings of a country',
        facts: l.map(([level, event, count, until, places, open]) => [
          readable(event),
          h(
            'div',
            h('div', `${num(count)}, ${LEVEL[level].toLowerCase()}, ${ends(count, until, open)}`),
            places.length > 0 &&
              h(
                'div',
                { class: 'note' },
                places.slice(0, 3).join('; ') + (places.length > 3 || count > places.length ? ' and more' : ''),
              ),
          ),
        ]),
        text: 'Drawn in the middle of the country, not where the warnings are. In the words of the country’s own weather service. A warning without an end holds until the service takes it back.',
        links: [['Open the WMO’s map of warnings', 'https://severeweather.wmo.int/']],
      }),
      fromSnap(s),
    );
  return {
    ...d,
    nocluster: true,
    weight: d.rows.map(x => x.n),
    total: d.rows.reduce((n, x) => n + x.n, 0),
    parts: LAYERS.storms.key.map(([c], k) => ({
      color: c,
      of: d.rows.map(x => {
        const own = listed(x.l.filter(w => w[0] === 4 - k));
        // the list of a country holds its strongest kinds; what is not in it is as weak as the last one or weaker
        return own + (4 - k === x.l.at(-1)[0] ? x.n - listed(x.l) : 0);
      }),
    })),
    frame: s.updated + d.rows.map(x => x.n).join(),
  };
}

/* ---- tropical storms ---- */
/**
 * What GDACS draws for a storm: its way so far, the way it is expected to take with the times, and the area its centre may
 * reach. i is the number of the storm, so that a press on its path selects it.
 */
export function stormPath(fc, i) {
  const out = [];
  for (const { geometry: g, properties: p } of fc.features || []) {
    const c = p.Class || '';
    if (c === 'Poly_Cones') out.push(shape(g, { i, part: 'cone' }));
    else if (/^Line_Line/.test(c))
      out.push(shape(g, { i, part: p.forecast === true || p.forecast === 'true' ? 'ahead' : 'past' }));
    else if (/^Point_Polygon_Point/.test(c)) {
      // "26/10 06:00 UTC" does not say the year; the storm's own dates do
      const [, dd, mm, hhmm] = /^(\d+)\/(\d+) (\d+:\d+)/.exec(p.polygonlabel) || [],
        start = new Date(utc(p.fromdate)),
        year = start.getUTCFullYear() + (+mm < start.getUTCMonth() + 1 ? 1 : 0),
        t = utc(`${year}-${mm}-${dd}T${hhmm}`);
      if (!(t > utc(p.polygondate))) continue;
      const l = g.type === 'Point' ? [g.coordinates] : g.coordinates[0].slice(0, -1),
        mid = k => l.reduce((n, q) => n + q[k], 0) / l.length;
      out.push(shape({ type: 'Point', coordinates: [mid(0), mid(1)] }, { i, part: 'time', t, label: when(t) }));
    }
  }
  return out;
}
/** The paths of the storms among GDACS's events that go on now: { paths, lost } */
export async function stormPaths(rows) {
  const l = rows
      .map((f, i) => [f.properties, i])
      .filter(([p]) => p.eventtype === 'TC' && p.iscurrent === 'true' && /^https:\/\/www\.gdacs\.org\//.test(p.url?.geometry)),
    got = await Promise.allSettled(
      l.map(async ([p, i]) => stormPath(await get(p.url.geometry, { src: 'GDACS', ttl: 18e5, timeout: 25000 }), i)),
    );
  return {
    paths: got.flatMap(x => x.value || []),
    lost: l.filter((_, k) => got[k].reason).map(([p]) => p.name || p.eventname),
  };
}
