// The dots of the Crime section: what the search holds, in the form the map draws. See js/map/layers.js for that form.
import { num, plural } from '../core/dom.js';
import { across, STREET } from '../core/geo.js';
import { imperial } from '../core/units.js';
import { points } from '../map/layers.js';
import { GROUPS, LIVE } from './groups.js';
import { chosen, wide } from './live.js';
import { isFull, lateness, now, placesOf, shown, strict } from './search.js';
import { SOURCES } from './sources.js';
import { dated, there, write } from './time.js';
import { translated } from './words.js';

const NAME = Object.fromEntries(GROUPS.map(g => [g[0], g[1]])),
  COLOR = Object.fromEntries(GROUPS.map(g => [g[0], g[2]]));
/** How far away, no more exact than a block. */
export const far = k =>
  imperial()
    ? k < 0.3
      ? `${num(Math.max(1, Math.round((k * 3280.84) / 100)) * 100)} ft`
      : `${(k / 1.609344).toFixed(1)} mi`
    : k < 0.95
      ? `${Math.max(50, Math.round(k * 20) * 50)} m`
      : `${k.toFixed(1)} km`;

/* Publishers put every report of a block or street at one and the same point. There they are drawn side by side, a few metres apart, like
   the seeds of a sunflower, so that one can see how many there are and press each of them. */
const APART = 6; // metres
function spread(rows) {
  const at = new Map();
  for (const r of [...rows].reverse()) {
    const k = r.lat + ',' + r.lon;
    at.has(k) ? at.get(k).push(r) : at.set(k, [r]);
  }
  for (const l of at.values())
    l.forEach((r, i) => {
      // the first in the list is drawn last, on top of the others, and stands in the middle
      const d = (APART * Math.sqrt(i)) / 111320,
        a = i * 2.39996;
      r.y = r.lat + d * Math.cos(a);
      r.x = r.lon + (d * Math.sin(a)) / Math.cos((r.lat * Math.PI) / 180);
    });
  return at;
}
/** Everything about one report, for the panel "Selected". near: the name of the place it was looked for around. */
export function details(r, near) {
  const { s } = r,
    live = s.kind === 'live',
    part = !near && now.parts.find(p => p.s === s),
    late = lateness(part || { s }, '');
  return {
    title: r.what,
    // the reader's clock may show another hour, and a case is read anywhere
    sub: `${live ? 'Emergency call' : NAME[r.group]}, ${dated(r, s.tz)}${r.only ? '' : ' there'}`,
    brief: [dated(r, s.tz), r.detail].filter(Boolean).join(', '),
    kind: live ? r.what : NAME[r.group],
    at: r.when,
    on: r.only && there(r.when, s.tz).slice(0, r.only === 'month' ? 7 : 10), // the day there, when no time is published
    facts: [
      ['Details', r.detail],
      ['Offences', r.n && `${r.n} in this one incident${r.also.length ? `. Also: ${r.also.join('; ')}` : ''}`],
      ['Calls', r.calls && `${r.calls} at the same minute and place, most likely about the same thing`],
      ['When', dated(r, s.tz) + (r.only ? `. Only the ${r.only} is published` : ', on the clock there')],
      [
        'Where',
        (r.where || (s.spot ? 'Somewhere in the area around the dot' : 'Only the dot is published')) +
          (r.exact ? '. The publisher gives the house number; it is left out here' : ''),
      ],
      wide.on && !near ? ['Area', s.area] : ['Distance', `About ${far(r.k)} from ${near || now.at?.name || 'the place'}`],
      ['Outcome', r.state],
      ['Published', late[0].toUpperCase() + late.slice(1)],
    ],
    layer: s.name,
    text: [
      live
        ? 'Somebody called for help, and it may turn out to be something else.'
        : s.calls
          ? 'A call to the police, not a confirmed crime.'
          : 'A report, not a conviction.',
      s.spot
        ? 'The dot is the middle of a larger area; it happened somewhere in it.'
        : 'The dot stands for the block or street, not for a house.',
    ].join(' '),
    links: [['The data set', s.page], ...(s.lang && r.detail ? [['Translate the description', translated(r)]] : [])],
    pos: [r.lon, r.lat],
    zoomTo: s.spot || STREET,
    placeName: `${r.lat.toFixed(4)}, ${r.lon.toFixed(4)}`,
  };
}
const APART_FROM = 'under Near a place'; // what the live list does not hold
/** What stands in place of a count as long as there is nothing to count, so that no dots is never read as no crime. */
function word(which) {
  if (wide.on) return which === 'crime' ? APART_FROM : wide.parts.some(p => p.busy) ? '…' : '';
  const parts = now.parts.filter(p => (p.s.kind === 'live') === (which === 'live'));
  if (!now.at) return 'no place yet';
  if (now.busy || parts.some(p => p.busy)) return '…';
  // a list of wildfires that is empty says nothing about emergency calls
  if (!parts.some(p => isFull(p.s))) return 'no data';
  if (parts.every(p => p.err)) return 'failed';
  return which === 'crime' && strict() && parts.some(p => p.older) ? 'none out yet' : '';
}
/* What a picture of the map says of the dots: who published them, and the days they are from. Of none it says why there are none. */
const SILENT = {
  '…': 'still loading',
  failed: 'did not load',
  'no data': 'nobody publishes any for this place',
  'none out yet': 'none published yet for these days',
};
function told(rows, w) {
  if (!rows.length) return SILENT[w] || w || 'none known here';
  const by = [...new Set(rows.map(r => r.s.name))],
    form = rows.some(r => r.only === 'month') ? 'month' : 'day',
    times = rows.map(r => r.when).sort((a, b) => a - b),
    [from, to] = [times[0], times.at(-1)].map(t => write(t, form, rows[0].s.tz));
  return [
    by.length > 4 ? `${by.slice(0, 3).join(', ')} and ${by.length - 3} more publishers` : by.join(', '),
    from === to ? from : `${from} to ${to}`,
  ].join(', ');
}
/** which: 'crime' or 'live'. */
export function load(which) {
  const rows = (wide.on ? (which === 'live' ? chosen() : []) : shown(which)).reverse(), // what is drawn last lies on top: the newest
    at = spread(rows),
    w = !rows.length && word(which),
    index = new Map(rows.map((r, i) => [r, i]));
  return points(
    rows,
    r => r.y,
    r => r.x,
    details,
    {
      // around a place the colours say more than a number would. From far away a thousand calls of one city would look like one
      ...(wide.on
        ? {
            group: 8,
            kinds: GROUPS.map(([id, name, color]) => [
              color,
              name,
              id === 'other' ? 'of other kinds' : `about ${name.toLowerCase()}`,
            ]),
          }
        : { nocluster: true }),
      id: i => rows[i].id,
      // all that a count of the kinds needs: get() writes a whole page about each, and there are thousands
      brief: i => ({ kind: rows[i].s.kind === 'live' ? rows[i].what : NAME[rows[i].group] }),
      same: i => at.get(rows[i].lat + ',' + rows[i].lon).map(r => index.get(r)),
      ...(which === 'live'
        ? { ring: true, moves: true, colors: rows.map(r => (wide.on ? COLOR[r.group] : LIVE)) }
        : { colors: rows.map(r => COLOR[r.group]), grow: [0, 1.5, 11, 2.2, 14, 3.9, 16, 7, 18, 10] }),
      told: () => told(rows, w),
      ...(w && { text: w, total: w }),
    },
  );
}
/** The places that have open data, one dot for each area. */
export function areas() {
  const by = new Map();
  for (const { area } of placesOf())
    by.set(
      area,
      SOURCES.filter(s => s.area === area),
    );
  // they would cover the calls
  if (wide.on) by.clear();
  return points(
    [...by.values()],
    l => l[0].lat,
    l => l[0].lon,
    l => ({
      title: l[0].area,
      sub: l
        .map(kindOf)
        .filter((k, i, a) => a.indexOf(k) === i)
        .join(', '),
      facts: l.map(s => [kindOf(s), `${s.name}, published ${s.late}`]),
      layer: plural(l.length, 'open data set'),
      zoomTo: Math.min(11, across(Math.max(...l.map(s => s.reach)) * 2000)), // the dot of a whole state stands in its middle or its capital
      source: [...new Set(l.map(s => s.name))].join(', '), // who publishes them, for a case
      links: l.map(s => [`${s.name}, ${kindOf(s).toLowerCase()}`, s.page]),
      board: ['near', { name: l[0].area, lat: l[0].lat, lon: l[0].lon }, 'Show reports there'],
    }),
    {
      nocluster: true,
      told: () => 'areas whose police publish their reports',
      ...(wide.on && { text: APART_FROM, total: APART_FROM }),
    },
  );
}
export const KIND = { crime: 'Reported crimes', live: 'Emergency calls' };
/** What a source holds, in words. */
export const kindOf = s => (s.about ? `Only ${s.about}` : s.calls ? 'Calls to the police' : KIND[s.kind]);
