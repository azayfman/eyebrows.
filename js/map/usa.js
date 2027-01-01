// What offices of the United States publish: warning levels of volcanoes, military sites, no-fly zones and airport delays.
import { get, snap } from '../core/net.js';
import { h, num, plural, regionName, utc, when } from '../core/dom.js';
import { STATES } from '../core/geo.js';
import { height } from '../core/units.js';
import { LAYERS, fromSnap, live, points } from './layers.js';

const F = (geometry, properties) => ({ type: 'Feature', geometry, properties });
const cap = s => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : '');

/* ---- volcanoes above their normal level ---- */
const LEVEL = { YELLOW: 0, ORANGE: 1, RED: 2 },
  STEP = {
    ADVISORY: 'Advisory, the second of four steps',
    WATCH: 'Watch, the third of four steps',
    WARNING: 'Warning, the highest step',
  };
export async function volcanoAlerts() {
  const ask = (what, ttl) =>
      get('https://volcanoes.usgs.gov/hans-public/api/volcano/' + what, { src: 'USGS volcano alerts', ttl }),
    [now, all] = await Promise.all([ask('getElevatedVolcanoes', 24e4), ask('getUSVolcanoes', 864e5)]), // the second one knows where they are
    at = new Map(all.map(v => [v.vnum, v])),
    rows = now.map(v => ({ ...v, on: at.get(v.vnum) }));
  return {
    ...points(
      rows,
      v => v.on?.latitude ?? NaN,
      v => v.on?.longitude ?? NaN,
      v => ({
        id: v.vnum,
        title: v.volcano_name,
        sub: `Alert level ${cap(v.alert_level)}, colour ${cap(v.color_code)}`,
        kind: 'Volcano alert',
        at: utc(v.sent_utc),
        facts: [
          ['Alert level', STEP[v.alert_level] || cap(v.alert_level)],
          ['Colour for aircraft', cap(v.color_code)],
          ['Last notice', when(utc(v.sent_utc))],
          ['Where', v.on.region],
          // some are mountains under the sea
          v.on.elevation_meters < 0
            ? ['Top under water', height(-v.on.elevation_meters)]
            : ['Height', v.on.elevation_meters == null ? null : height(v.on.elevation_meters)],
          ['Watched by', v.obs_fullname],
        ],
        links: [
          ['Read the notice', v.notice_url],
          ['About this volcano', v.on.volcano_url],
        ],
      }),
      live('US Geological Survey', 'https://www.usgs.gov/programs/VHP'),
    ),
    ring: true,
    nocluster: true,
    colors: rows.filter(v => v.on).map(v => LAYERS.usvolc.key[LEVEL[v.color_code] ?? 0][0]),
    ...(!rows.length && { text: 'none now' }),
  };
}

/* ---- military sites ---- */
/* code of the owner: [its name, line of the colour key] */
const FORCE = {
  usa: ['US Army', 0],
  usar: ['US Army Reserve', 0],
  usace: ['US Army Corps of Engineers', 0],
  usn: ['US Navy', 1],
  usnr: ['US Navy Reserve', 1],
  usmc: ['US Marine Corps', 1],
  usmcr: ['US Marine Corps Reserve', 1],
  usaf: ['US Air Force', 2],
  afr: ['US Air Force Reserve', 2],
  ussf: ['US Space Force', 2],
  armyNationalGuard: ['Army National Guard', 3],
  airNationalGuard: ['Air National Guard', 3],
  whs: ['Washington Headquarters Services', 4],
};
const USE = {
  act: 'In use',
  semi: 'Partly in use',
  care: 'Kept up, not in use',
  clsd: 'Closed',
  disp: 'Given up',
  excs: 'No longer needed',
};
export async function militarySites() {
  const u = 'https://services7.arcgis.com/n1YM8pTrFmm7L4hs/arcgis/rest/services/mirta/FeatureServer/0',
    src = 'US Department of Defense (MIRTA)',
    [j, about] = await Promise.all([
      get(
        u +
          '/query?where=1%3D1&outFields=SITENAME,SITEOPERATIONALSTATUS,SITEREPORTINGCOMPONENT,STATENAMECODE,ISJOINTBASE&f=geojson&geometryPrecision=5',
        { src, ttl: 864e5 },
      ),
      get(u + '?f=json', { src, ttl: 864e5 }).catch(() => null), // only for the date
    ]);
  if (!j.features) throw new Error('The map server of the Department of Defense sent something other than its list');
  const rows = j.features.filter(f => f.geometry),
    force = p => FORCE[p.SITEREPORTINGCOMPONENT] || ['US Department of Defense', 4],
    edited = about?.editingInfo?.dataLastEditDate;
  return points(
    rows,
    f => f.geometry.coordinates[1],
    f => f.geometry.coordinates[0],
    ({ properties: p }) => {
      const code = (p.STATENAMECODE || '').toUpperCase(),
        state = STATES[code] || regionName(code), // islands such as Guam have a code of their own
        run = force(p)[0];
      return {
        title: (p.SITENAME || 'Military site').replace(/^NG /, 'National Guard '),
        sub: [run, state].filter(Boolean).join(', '),
        kind: 'Military site',
        run,
        facts: [
          ['Belongs to', run],
          ['State or territory', state],
          ['Used', USE[(p.SITEOPERATIONALSTATUS || '').toLowerCase()]],
          ['Shared by several forces', /yes/i.test(p.ISJOINTBASE) ? 'Yes' : null],
        ],
        text: 'The dot stands near the middle of the site, not at its gate.',
        links: [['About this list', 'https://www.arcgis.com/home/item.html?id=fc0f38c5a19a46dbacd92f2fb823ef8c']],
        send: ['phrase', p.SITENAME],
      };
    },
    {
      ...live('US Department of Defense', 'https://www.arcgis.com/home/item.html?id=fc0f38c5a19a46dbacd92f2fb823ef8c'),
      ...(edited && { asOf: new Date(edited).toISOString().slice(0, 10) }),
      colors: rows.map(f => LAYERS.milsites.key[force(f.properties)[1]][0]),
      left: j.features.length - rows.length,
      cut: !!j.properties?.exceededTransferLimit,
    },
  );
}

/* ---- no-fly zones ---- */
const WHY = {
  VIP: 'Visit of the president or another protected person',
  SECURITY: 'Security',
  HAZARDS: 'Danger on the ground or in the air, such as a wildfire or a rocket',
  'SPACE OPERATIONS': 'Rocket launch or landing',
  'UAS PUBLIC GATHERING': 'Drones over a public event',
  SPECIAL: 'Special notice',
};
/** [number, unit, what it counts from] in words. FL is a flight level: hundreds of feet on a standard scale. */
const tall = ([n, unit, from]) => {
  const ft = unit === 'FL' ? n * 100 : n;
  return !ft
    ? 'the ground'
    : ft >= 99900
      ? 'no upper limit'
      : `${num(ft)} ft ${from === 'HEI' ? 'above the ground' : 'above the sea'}`;
};
const span = ([a, b]) =>
  a && b ? `${when(a)} to ${when(b)}` : b ? `Until ${when(b)}` : a ? `Since ${when(a)}, no end given` : 'No end given';
/** Whether a zone is in force: 'now', 'later' or 'over'. Several times can belong to one zone. */
export const inForce = (times, now = Date.now()) =>
  !times.length || times.some(([a, b]) => !(Date.parse(a) > now) && !(Date.parse(b) <= now))
    ? 'now'
    : times.some(([a]) => Date.parse(a) > now)
      ? 'later'
      : 'over';
/* "Area B" where there are several, and real names such as that of a park. The rest are codes of whoever drew them. */
const areaName = ({ many, a: { name } }) =>
  /^Area [A-Z]$/.test(name) ? many > 1 && name : !/area/i.test(name) && /[a-z]{4}/.test(name) && name;
export async function noFlyZones() {
  const s = await snap('nofly'),
    rows = s.data.rows.flatMap(([id, kind, place, from, to, areas]) =>
      areas.map(a => {
        const times = a.times.length ? a.times : from || to ? [[from, to]] : [];
        return { id, kind, place, a, times, state: inForce(times), many: areas.length };
      }),
    ),
    use = rows.filter(x => x.state !== 'over'),
    color = x => LAYERS.nofly.key[x.state === 'now' ? 0 : 1][0],
    { bare = [], lost = 0 } = s.data;
  return {
    type: 'areas',
    dots: true,
    n: use.length,
    fc: {
      type: 'FeatureCollection',
      features: use.map((x, i) => F({ type: 'Polygon', coordinates: [x.a.ring] }, { i, color: color(x) })),
    },
    get: i => {
      const x = use[i];
      return {
        title: [x.place.replace(/\.?, USA$/, ''), areaName(x)].filter(Boolean).join(', '),
        sub: x.state === 'now' ? 'Flight limits in force now' : 'Flight limits that start later',
        kind: 'No-fly zone',
        facts: [
          ['Reason', WHY[x.kind] || cap(x.kind)],
          [x.times.length > 1 ? 'Times' : 'Time', h('div', x.times.length ? x.times.map(t => h('div', span(t))) : span([]))],
          ['From', tall(x.a.low)],
          ['Up to', tall(x.a.high)],
          ['FAA notice', x.id],
        ],
        text: 'Most of these zones let some flights through under conditions, which are in the notice. Not for planning a flight.',
        links: [['Read the notice', 'https://tfr.faa.gov/tfr3/?page=detail_' + x.id.replace('/', '_')]],
      };
    },
    ...fromSnap(s),
    frame: s.updated + use.map(x => x.state[0]).join(''), // a zone can come into force between two copies
    left: bare.length,
    leftWhy: ['notice for the whole country or without an outline is not drawn', 'notices for the whole country or without an outline are not drawn'], // prettier-ignore
    part: lost ? `${plural(lost, 'notice')} could not be read` : '',
  };
}

/* ---- airport delays ---- */
/* kind: [what it is called, line of the colour key] */
const DELAY = {
  stop: ['Flights to here are held on the ground', 0],
  closed: ['Airport closed', 0],
  held: ['Flights to here leave late', 1],
  in: ['Arrivals are late', 1],
  out: ['Departures are late', 1],
  ice: ['Aircraft are being de-iced', 1],
  part: ['Closed to some aircraft', 2],
};
const REASON = [
  [/\bvol\b|volume|demand/i, 'Too many flights at once'],
  [/thunder|\btstms?\b/i, 'Thunderstorms'],
  [/snow|\bice\b|icing/i, 'Snow or ice'],
  [/\bfog\b|visib|ceiling/i, 'Low clouds or fog'],
  [/wind/i, 'Wind'],
  [/\bwx\b|weather/i, 'Weather'],
  [/runway|\brwy\b/i, 'Work on a runway, or one that is closed'],
  [/staff/i, 'Too few air traffic controllers'],
  [/equip|outage/i, 'Equipment that does not work'],
];
/** The FAA's reason in plain words, with its own beside them. */
const reason = t => {
  const m = REASON.find(([re]) => re.test(t))?.[1];
  return m ? (m.toLowerCase() === t.toLowerCase() ? m : `${m} (“${t}”)`) : t && cap(t);
};
export async function airportDelays() {
  const s = await snap('delays'),
    now = Date.now(),
    rows = s.data.rows
      .map(([code, name, lat, lon, l]) => ({ code, name, lat, lon, l: l.filter(d => !(Date.parse(d.to) <= now)) }))
      .filter(x => x.l.length)
      .map(x => ({ ...x, l: [...x.l].sort((a, b) => (DELAY[a.k]?.[1] ?? 1) - (DELAY[b.k]?.[1] ?? 1)) }));
  const line = d => [
    ['What', DELAY[d.k]?.[0]],
    ['How long', d.time && d.time + (d.most ? `, at most ${d.most}` : '')],
    ['It is', { increasing: 'getting worse', decreasing: 'getting better' }[(d.trend || '').toLowerCase()]],
    ['Expected until', d.until || (d.to && when(d.to))],
    d.k === 'part' || d.k === 'closed' ? ['In the FAA’s words', d.why] : ['Reason', reason(d.why)],
  ];
  return {
    ...points(
      rows,
      x => x.lat,
      x => x.lon,
      x => ({
        id: x.code,
        title: `${x.name} (${x.code})`,
        sub: DELAY[x.l[0].k]?.[0] || 'Delays',
        kind: 'Airport delay',
        facts: x.l.flatMap(line),
        text: x.l.every(d => d.k === 'part')
          ? 'Airlines are not affected. The words are those of a notice to pilots: GA means small private aircraft, PPR that they must ask first.'
          : 'As it was when the copy was made. Delays change quickly, so ask the airline as well.',
        links: [['FAA airport status', 'https://nasstatus.faa.gov/']],
        send: ['phrase', x.name],
      }),
      fromSnap(s),
    ),
    nocluster: true,
    ring: true,
    colors: rows.map(x => LAYERS.delays.key[DELAY[x.l[0].k]?.[1] ?? 1][0]),
    ...(!rows.length && { text: 'none' }),
    left: s.data.unplaced?.length || 0,
    leftWhy: `without a known place (${(s.data.unplaced || []).join(', ')})`,
  };
}
