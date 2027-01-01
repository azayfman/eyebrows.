// Weather warnings of the official services: MeteoAlarm for Europe, with the area of each warning, and the list of the World
// Meteorological Organization for the other countries, which only says how many there are in each.
import { get, inParts, plain, tag } from './helpers.mjs';

const EUROPE = {
  andorra: 'AD',
  austria: 'AT',
  belgium: 'BE',
  'bosnia-herzegovina': 'BA',
  bulgaria: 'BG',
  croatia: 'HR',
  cyprus: 'CY',
  czechia: 'CZ',
  denmark: 'DK',
  estonia: 'EE',
  finland: 'FI',
  france: 'FR',
  germany: 'DE',
  greece: 'GR',
  hungary: 'HU',
  iceland: 'IS',
  ireland: 'IE',
  israel: 'IL',
  italy: 'IT',
  latvia: 'LV',
  lithuania: 'LT',
  luxembourg: 'LU',
  malta: 'MT',
  moldova: 'MD',
  montenegro: 'ME',
  netherlands: 'NL',
  norway: 'NO',
  poland: 'PL',
  portugal: 'PT',
  'republic-of-north-macedonia': 'MK',
  romania: 'RO',
  serbia: 'RS',
  slovakia: 'SK',
  slovenia: 'SI',
  spain: 'ES',
  sweden: 'SE',
  switzerland: 'CH',
  ukraine: 'UA',
  'united-kingdom': 'GB',
};
const LEVEL = { yellow: 2, orange: 3, red: 4 }; // the same steps as the severity of the WMO: 1 minor, 2 moderate, 3 severe, 4 extreme

/* ---------- shapes ---------- */
/** An outline with fewer corners: none that is left out lies further than tol from the new line. Points are [x, y]. */
export function simpler(points, tol) {
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]),
    todo = [[0, points.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(),
      [ax, ay] = points[a],
      [dx, dy] = [points[b][0] - ax, points[b][1] - ay],
      l2 = dx * dx + dy * dy;
    let far = tol * tol,
      at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] - ax,
        py = points[i][1] - ay,
        t = l2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0,
        d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > far) [far, at] = [d, i];
    }
    if (at < 0) continue;
    keep.add(at);
    todo.push([a, at], [at, b]);
  }
  return points.filter((_, i) => keep.has(i));
}
const size = ring => {
  let s = 0;
  for (let i = 1; i < ring.length; i++) s += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
  return Math.abs(s) / 2;
};
/** Closed rings of [lon, lat] as short lists of numbers, lon, lat, lon, lat, ..., to 2 decimals (about 1 km). Specks are left out, but never the largest. */
export function outline(rings) {
  const l = rings
    .map(r => {
      // cut at the point furthest from the start, because a closed line has no length from its first point to its last
      const far = r.reduce((m, p, i) => (Math.hypot(p[0] - r[0][0], p[1] - r[0][1]) > m[0] ? [Math.hypot(p[0] - r[0][0], p[1] - r[0][1]), i] : m), [0, 0])[1]; // prettier-ignore
      return [...simpler(r.slice(0, far + 1), 0.012), ...simpler(r.slice(far), 0.012).slice(1)].map(p =>
        p.map(n => Math.round(n * 100) / 100),
      );
    })
    .map(r => r.filter((p, i) => !i || p[0] !== r[i - 1][0] || p[1] !== r[i - 1][1]))
    .filter(r => r.length > 3)
    .sort((a, b) => size(b) - size(a));
  return l.filter((r, i) => !i || size(r) > 0.002).map(r => r.flat());
}

/* ---------- the areas ---------- */
/** The outlines of the areas that MeteoAlarm's services warn for: { code: [ring, ...] }. */
export async function warnAreas() {
  const REPO = 'https://gitlab.com/api/v4/projects/meteoalarm-pm-group%2Fdocuments/repository/',
    files = (await get(REPO + 'tree?per_page=100')).map(x => x.path).filter(p => /^MeteoAlarm_Geocodes_[\d_]+\.json$/.test(p)),
    newest = files.sort().at(-1);
  if (!newest) throw new Error('the list of areas is not where it was');
  const j = await get(`${REPO}files/${encodeURIComponent(newest)}/raw`, { timeout: 180e3 }),
    out = {};
  for (const f of j.features) {
    const { type, coordinates: c } = f.geometry || {};
    if (f.properties.type !== 'EMMA_ID' || !c) continue;
    const o = outline((type === 'Polygon' ? [c] : c).map(p => p[0]));
    if (o.length) out[f.properties.code] = o;
  }
  return out;
}

/* ---------- the warnings ---------- */
const rings = entry =>
  [...entry.matchAll(/<cap:polygon>([^<]+)</g)]
    .map(m =>
      m[1]
        .trim()
        .split(/\s+/)
        .map(p => p.split(',').map(Number).reverse()),
    )
    .filter(r => r.length > 3 && r.every(p => p.length === 2 && p.every(Number.isFinite)));
/**
 * One country's feed as [[country, name of the area, its code or its outline, [[level, kind, from, until], ...]], ...]: an area comes
 * once, with all its warnings, the strongest first. What has ended, was called off or is "green" is left out. until is '' when the
 * service gave no end: such a warning holds until it is gone from the feed.
 */
export function areasOf(xml, cc, now = Date.now()) {
  const m = new Map();
  for (const e of xml.match(/<entry>[\s\S]*?<\/entry>/g) || []) {
    const [, colour, kind] = tag(e, 'title').match(/^(\w+) (.+?) Warning issued for /) || [],
      level = LEVEL[colour?.toLowerCase()],
      until = tag(e, 'cap:expires'),
      from = tag(e, 'cap:onset') || tag(e, 'cap:effective') || tag(e, 'cap:sent');
    if (!level || ended(until, now)) continue;
    if (tag(e, 'cap:message_type') === 'Cancel' || tag(e, 'cap:status') !== 'Actual') continue;
    const code = plain(e.match(/geocode=EMMA_ID:(\w+)/)?.[1]),
      shape = rings(e),
      where = code || (shape.length && outline(shape));
    if (!where?.length) continue;
    const name = tag(e, 'cap:areaDesc'),
      k = JSON.stringify(where),
      a = m.get(k) || m.set(k, [cc, name, where, []]).get(k),
      w = [level, kind.replace(/-/g, ' '), iso(from), iso(until)];
    if (!a[3].some(x => x.join() === w.join())) a[3].push(w);
  }
  for (const a of m.values()) a[3].sort((x, y) => y[0] - x[0] || x[2].localeCompare(y[2]));
  return [...m.values()];
}
/* The services may leave out the end of a warning, and many in China do. It then holds until they take it off the list, which is not
   the same as having ended. */
const ended = (until, now) => Date.parse(until) <= now,
  iso = t => (Number.isNaN(Date.parse(t)) ? '' : new Date(t).toISOString().slice(0, 16) + 'Z'),
  brief = s => (s.length > 60 ? s.slice(0, 60).replace(/\s+\S*$/, '') + ' …' : s);
/**
 * The WMO's list by country, without those in `not`: [[country, strongest, how many, [[level, event, how many, until, places, open],
 * ...]], ...]. until is the last end that was given, '' when none was; open says how many were given none.
 * places: the first four, of which three are shown and the fourth tells that there are more.
 */
export function byLand(items, not, now = Date.now()) {
  const m = new Map();
  for (const x of items) {
    const cc = (x.url || x.capURL || '').slice(0, 2).toUpperCase().replace('UK', 'GB'),
      until = iso((x.expires || '').replace(' ', 'T') + 'Z');
    if (!/^[A-Z]{2}$/.test(cc) || not.has(cc) || ended(until, now)) continue;
    const l = m.get(cc) || m.set(cc, new Map()).get(cc),
      event = plain(x.event).slice(0, 60),
      k = x.s + event.toLowerCase(),
      e = l.get(k) || l.set(k, [x.s || 0, event, 0, '', [], 0]).get(k);
    e[2]++;
    if (until > e[3]) e[3] = until;
    if (!until) e[5]++;
    for (const p of plain(x.areaDesc).split(';')) {
      const place = brief(p.trim());
      if (place && e[4].length < 4 && !e[4].includes(place)) e[4].push(place);
    }
  }
  return [...m].map(([cc, l]) => {
    const rows = [...l.values()].sort((a, b) => b[0] - a[0] || b[2] - a[2]);
    return [cc, rows[0][0], rows.reduce((n, r) => n + r[2], 0), rows.slice(0, 12)];
  });
}
export async function warnings({ prev, extra }) {
  const parts = await inParts(
    [
      ...Object.entries(EUROPE).map(([name, cc]) => [
        cc,
        async () => {
          const xml = await get('https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-' + name, { as: 'text' });
          if (!xml.includes('</feed>')) throw new Error('not the expected feed');
          return areasOf(xml, cc);
        },
      ]),
      [
        'WMO',
        async () => {
          const j = await get('https://severeweather.wmo.int/json/wmo_all.json');
          // the United States have a layer of their own, straight from their weather service
          return byLand(j.items, new Set(['US', ...Object.values(EUROPE)]));
        },
      ],
    ],
    {
      prev,
      extra,
      days: 1, // what is older has mostly ended
      empty: true,
      older: name => (name === 'WMO' ? prev.data.world : prev.data.rows.filter(r => r[0] === name)),
    },
  );
  return { world: parts.pop(), rows: parts.flat() };
}
