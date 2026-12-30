// Passenger trains where they are right now: North America from Amtraker, Finland from Fintraffic.
import { get } from '../core/net.js';
import { ago, num } from '../core/dom.js';
import { LAYERS, live, points } from './layers.js';

const min = ms => ms / 6e4,
  STALE = 2 * 36e5, // a train that has been silent for longer is somewhere else by now
  long = n => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h ${n % 60} min`);
/** How late a train is, in words. n: minutes, null when nobody says. */
const late = n =>
  n == null
    ? 'not known if it is late'
    : n > 5
      ? `${long(n)} late`
      : n < -5
        ? `${long(-n)} early`
        : n > 0
          ? `${n} min late`
          : 'on time';
const shade = n => (n == null ? 3 : n > 30 ? 2 : n > 5 ? 1 : 0); // which line of the colour key
const between = (a, b) => (Number.isFinite(+a - +b) ? Math.round(min(a - b)) : null);
/** The time on the clock of a place: "14:05". */
const clock = (t, timeZone) => {
  try {
    return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone });
  } catch {
    return '';
  }
};
const facts = x => [
  ['From', x.from],
  ['To', x.to],
  ['State', x.waiting ? 'Waiting to leave' : ''],
  ['Next stop', x.next && x.next + (x.due ? `, expected ${x.due} on the clock there` : '')],
  ['Late', late(x.late).replace(/^./, c => c.toUpperCase())],
  [
    'Speed',
    x.kmh == null
      ? 'Not sent'
      : x.kmh < 2
        ? 'Not moving'
        : `${num(Math.round(x.kmh / 1.609344))} mph (${num(Math.round(x.kmh))} km/h)`,
  ],
  ['Run by', x.run],
  ['Position from', ago(x.at)],
];
const describe = x => ({
  id: x.id,
  title: x.name,
  sub: [x.from && x.to && `${x.from} to ${x.to}`, x.waiting ? 'waiting to leave' : late(x.late)].filter(Boolean).join(', '),
  kind: 'Passenger train',
  run: x.run,
  late: x.late,
  facts: facts(x),
  text: x.text,
  source: x.source,
  links: x.links,
});

/* ---- North America: Amtrak, VIA Rail and Brightline ---- */
const RUNS = { Amtrak: 'Amtrak', Via: 'VIA Rail Canada', Brightline: 'Brightline' };
async function american() {
  const j = await get('https://api-v3.amtraker.com/v3/trains', {
      src: 'Amtraker (trains in North America)',
      ttl: 6e4,
      timeout: 40000,
    }),
    now = Date.now();
  return Object.values(j)
    .flat()
    .filter(t => t?.trainID && t.trainState !== 'Completed')
    .map(t => {
      const stops = t.stations || [],
        at = Date.parse(t.lastValTS || t.updatedAt),
        waiting = t.trainState === 'Predeparture',
        // Brightline calls every stop "Enroute", so the clock has to help
        ahead = stops.filter(s => s.status === 'Enroute'),
        next = waiting ? stops[0] : ahead.find(s => Date.parse(s.arr || s.dep) > now - 6e5) || ahead.at(-1),
        [is, was] = next ? (waiting ? [next.dep, next.schDep] : [next.arr || next.dep, next.schArr || next.schDep]) : [];
      return {
        id: t.trainID,
        name: `${t.routeName} ${t.trainNumRaw || t.trainNum}`,
        lat: t.lat,
        lon: t.lon,
        at,
        waiting,
        from: t.origName,
        to: t.destName,
        next: next?.name,
        due: is && clock(is, next.tz),
        late: is && was ? between(Date.parse(is), Date.parse(was)) : null,
        kmh: Number.isFinite(t.velocity) ? t.velocity * 1.609344 : null,
        run: RUNS[t.provider] || t.provider,
        text: [t.statusMsg?.trim(), ...(t.alerts || []).map(a => a.message?.trim())].filter(Boolean).join('\n\n'),
        source: 'Amtraker, ODC-By 1.0',
        links: [
          ['This train on Amtraker', 'https://amtraker.com/trains/' + t.trainID.replace('-', '/')],
          ['Amtraker’s data licence (ODC-By)', 'https://opendatacommons.org/licenses/by/1-0/'],
        ],
      };
    });
}

/* ---- Finland ---- */
const ASK = `{ currentlyRunningTrains(where: {trainType: {trainCategory: {or: [{name: {equals: "Long-distance"}}, {name: {equals: "Commuter"}}]}}}) {
  trainNumber departureDate commuterLineid operator { name } trainType { name }
  timeTableRows(where: {commercialStop: {equals: true}}) { type scheduledTime actualTime differenceInMinutes station { name } } } }`;
async function finnish() {
  const u = 'https://rata.digitraffic.fi/api/',
    src = 'Digitraffic (trains in Finland)',
    [spots, about] = await Promise.all([
      get(u + 'v1/train-locations/latest/', { src, ttl: 45e3 }),
      get(u + 'v2/graphql/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: ASK }),
        src,
        ttl: 6e4,
      }).then(j => j.data.currentlyRunningTrains),
    ]),
    key = t => `${t.trainNumber}/${t.departureDate}`,
    at = new Map(spots.map(s => [key(s), s])),
    name = s => s?.station.name.replace(/ asema$/, ''); // "station"
  return about
    .filter(t => at.has(key(t)))
    .map(t => {
      const s = at.get(key(t)),
        rows = t.timeTableRows,
        next = rows.find(x => x.type === 'ARRIVAL' && !x.actualTime),
        late = next?.differenceInMinutes ?? rows.filter(x => x.actualTime).at(-1)?.differenceInMinutes ?? null;
      return {
        id: 'fi/' + key(t),
        name: t.commuterLineid ? `Commuter train ${t.commuterLineid}` : `${t.trainType.name} ${t.trainNumber}`,
        lat: s.location.coordinates[1],
        lon: s.location.coordinates[0],
        at: Date.parse(s.timestamp),
        from: name(rows[0]),
        to: name(rows.at(-1)),
        next: name(next),
        due: next && clock(Date.parse(next.scheduledTime) + (late || 0) * 6e4, 'Europe/Helsinki'),
        late,
        kmh: s.speed,
        run: t.operator?.name,
        source: 'Fintraffic / digitraffic.fi, CC BY 4.0',
        links: [['About this data', 'https://www.digitraffic.fi/en/railway-traffic/']],
      };
    });
}

export async function trains() {
  const parts = [
      ['Trains in North America', american],
      ['Trains in Finland', finnish],
    ],
    l = await Promise.allSettled(parts.map(p => p[1]()));
  if (l.every(p => p.reason)) throw l[0].reason;
  const all = l.flatMap(p => p.value || []),
    rows = all.filter(x => x.lat && x.lon && Date.now() - x.at < STALE);
  return points(
    rows,
    x => x.lat,
    x => x.lon,
    describe,
    {
      id: i => rows[i].id,
      moves: true,
      nocluster: true,
      colors: rows.map(x => LAYERS.trains.key[shade(x.late)][0]),
      left: all.length - rows.length,
      leftWhy: 'have not been heard for two hours',
      ...live('Amtraker and Fintraffic / digitraffic.fi', 'https://amtraker.com/'),
      // both licences ask for the name on the map itself
      attribution:
        'Trains: <a href="https://amtraker.com/" target="_blank" rel="noopener">Amtraker</a> (ODC-By), <a href="https://www.digitraffic.fi/en/" target="_blank" rel="noopener">Fintraffic</a> (CC BY 4.0)',
      part: l
        .map((p, i) => p.reason && parts[i][0])
        .filter(Boolean)
        .map(n => n + ' did not load')
        .join('. '),
    },
  );
}
