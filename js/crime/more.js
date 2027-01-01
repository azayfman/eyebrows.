// More of what is happening now: police calls that name shots and weapons, fires, and warnings of the authorities. Form: see sources.js.
//
// Nothing here comes from an app in which people report things: none of them lets others read it, see docs/SOURCES.md.
import { STATES } from '../core/geo.js';
import { hasRelay, snap } from '../core/net.js';
import { all, arcgis, inside, layer } from './ask.js';
import { NONE, item, none } from './terms.js';
import { american, dated, moment, there } from './time.js';

const NY = 'America/New_York',
  CHI = 'America/Chicago',
  LA = 'America/Los_Angeles',
  DAY = 864e5,
  num = v => (Number.isFinite(+v) ? Math.round(+v).toLocaleString('en-GB') : ''),
  comma = (...l) => l.filter(Boolean).join(', ');
/* Everything a small layer holds that lies in the square asked for. */
const near = (q, url, fields, more) =>
  layer(q, url, { ...inside(q.box), where: '1=1', outFields: fields, resultRecordCount: 2000, ...more });
/* Without the square: for lists that are short anyway, and for countries, where it would reach over the edge of the map. */
const table = (q, url, fields, where, more) =>
  layer(q, url, { where, outFields: fields, resultRecordCount: 2000, geometryPrecision: 5, ...more });
const stamp = ms => `timestamp '${new Date(ms).toISOString().slice(0, 19).replace('T', ' ')}'`;
const at = ({ geometry: g }) => ({ lat: g?.y, lon: g?.x });

/* ---- Seattle: "ASLT - PERSON SHOT OR SHOT AT", "TRU - THEFT" (taken down by telephone), "BURG - RESD (INCL UNOCC STRUCTURES ON PROP)" ---- */
const SEATTLE = [
  [/^ASLT - PERSON SHOT.*/, 'Shooting: person shot or shot at'],
  [/^PROPERTY - FOUND GUN.*/, 'Gun or shell casings found'],
  [/^WEAPN - .*/, 'Person with a gun or other weapon'],
  [/^ASLT - WITH OR W\/O WPNS$/, 'Assault'],
  [/^HAZ - POTENTIAL THRT.*/, 'Danger to safety'],
  [/^BURG - COMM.*/, 'Burglary, business'],
  [/^BURG - .*|^RESIDENTIAL BURGLARY$/, 'Burglary, home'],
  [/^HARAS .*/, 'Harassment'],
  [/^MVC - COLLISION$/, 'Crash'],
  [/^SUSPICIOUS CIRCUM.*VEHICLE$/, 'Suspicious vehicle'],
  [/^(PARKING VIOL|TRAFFIC - PARKING).*/, ''],
];
export const seattle = text => {
  // what stands in brackets says what does not belong to the kind: "(NO SHOOTINGS)"
  const t = String(text ?? '')
      .replace(/\([^)]*\)?/g, '')
      .replace(/^TRU - /, '')
      .replace(/\s+/g, ' ')
      .trim(),
    own = SEATTLE.find(([a]) => a.test(t));
  return own
    ? own[1]
    : t
        .replace(/^ASLT\b/, 'ASSAULT')
        .replace(/^(AUTO THEFT|THEFT|ROBBERY|SHOPLIFT) - .*/, '$1')
        .replace(/^MVC\b/, 'CRASH')
        .replace(/\bCOMM\b/, 'BUSINESS')
        .replace(/^SHOTS HEARD - (DELAY|IN PROGRESS)$/, (_, w) => 'SHOTS HEARD, ' + (w === 'DELAY' ? 'A WHILE AGO' : 'GOING ON'))
        .replace(/\bAUD\b/, 'AUDIBLE')
        .replace(/ BURG$/, ' BURGLARY')
        .replace(/ VEH\b/, ' VEHICLE')
        .replace(/ CIRCUM\./, ' CIRCUMSTANCES');
};

/* ---- Oklahoma City: "Vehicle Collision w Inj", "Suspicious Activity Phone Rprt" ---- */
const oklahoma = text =>
  (text || '')
    .replace(/^Other Type/, 'Other kind of call')
    .replace(/^A\.D\.W\./, 'Assault with a deadly weapon')
    .replace(/^Assault Medical/, 'Assault, ambulance called')
    .replace(/^Loud Alarm/, 'Alarm')
    .replace(/^Disturbance Loud Noise/, 'Loud noise')
    .replace(/^Financial Crime/, 'Fraud or other financial crime')
    .replace(/ w Inj\b/, ', somebody hurt')
    .replace(/ (Phone )?(Report|Rprt)$/, ', report');

/* ---- Detroit: what tidy.js cannot know from the words alone: somebody's health, home, or an old case ---- */
const DETROIT =
    /^((GL )?DV|MENTAL|MT EMS|ONE DOWN|ONE OVER|DEAD|HANGUP|WNTD|HOLDING|MISSING|VERIFY RETURN|PPO|CHILD|WELL BEING|SUICIDE|ASSIST|UNKNOWN PROBLEM|RECOVER AUTO|VERIFIED ALR|PARKING)/,
  detroit = text =>
    text
      .toLowerCase()
      .replace(/^(single|multi)?\W*shotspotter.*/, (_, n) =>
        n === 'single' ? 'one gunshot picked up by street microphones' : 'gunshots picked up by street microphones',
      )
      .replace(/^shots j\/h.*/, 'shots fired, just happened or traces found')
      .replace(/^robbery not armed/, 'robbery, unarmed')
      .replace(/^udaa/, 'car theft')
      .replace(/^burglary occupied resd/, 'burglary, somebody at home')
      .replace(/^burglary occupant away/, 'burglary, nobody at home')
      .replace(/^auto x or ped x\b/, 'crash')
      .replace(/^auto (x|or ped) (hit ?& ?run|h&r)/, 'hit and run')
      .replace(/^auto x\b/, 'crash')
      .replace(/ unk inj(uries)?\b/, ', injuries unknown')
      .replace(/ w\/ inj$/, ', somebody hurt')
      .replace(/^hold up alarm.*/, 'hold up alarm')
      .replace(/^ddot\b/, 'city bus:')
      .replace(/ ?(-any| i\/?p\b.*| j\/h)$/, '') // "in progress", "just happened"
      .replace(/ (report|rpt|rept)$/, ', report');

const DETROIT_AT = 'https://services2.arcgis.com/qvkbeam7Wirps6zC/arcgis/rest/services/',
  DETROIT_COLUMNS = 'incident_id,incident_location,call_description,called_at';
/* The table of calls holds ten years, and its server needs most of a minute to look for a time in it, or gives up. It is written in the
   order of the calls, so the newest pages are asked for by the number of the row, which takes half a second. */
async function detroitCalls(q) {
  const rows = [],
    PAGE = 2000; // some two days
  for (let n = 0; n < 4; n++) {
    const j = await q.get(
      `${DETROIT_AT}Police_Serviced_911_Calls/FeatureServer/0/query?` +
        new URLSearchParams({
          f: 'json',
          outSR: 4326,
          where: '1=1',
          outFields: DETROIT_COLUMNS,
          orderByFields: 'ObjectId DESC',
          geometryPrecision: 5,
          resultRecordCount: PAGE,
          ...(n > 0 && { resultOffset: n * PAGE }),
        }),
    );
    if (!Array.isArray(j.features)) throw new Error(j.error?.message || 'The answer is not a list');
    rows.push(...j.features);
    const times = j.features.map(f => f.attributes.called_at);
    // should the order ever change, the newest rows are old ones, and no calls would look like a quiet day
    if (!n && !(Math.max(...times) > Date.now() - 4 * DAY)) throw new Error('Its newest calls are days old');
    if (j.features.length < PAGE || Math.min(...times) < q.since) return rows.filter(f => f.attributes.called_at >= q.since);
  }
  q.cut = true;
  return rows.filter(f => f.attributes.called_at >= q.since);
}
const detroitShots = q =>
  table(q, `${DETROIT_AT}ShotSpotter_911_Calls/FeatureServer/0`, DETROIT_COLUMNS, `called_at>=${stamp(q.since)}`, {
    orderByFields: 'called_at DESC',
  });

/* ---- Portugal: the numbers of the civil protection service. 4000 and up are medical help, services and exercises. ---- */
const PORTUGAL = {
    1101: 'Flood',
    2101: 'Fire in a home',
    2301: 'Vehicle fire on the road',
    2401: 'Person hit by a vehicle',
    2403: 'Road crash, collision',
    2405: 'Road crash',
    2407: 'Road crash, vehicle left the road',
    2513: 'Gas leak',
    3101: 'Forest fire',
    3103: 'Bush fire',
    3105: 'Fire on farmland',
    3111: 'Fire, burning of cut plants',
    3301: 'Fallen tree',
    3309: 'Collapse of a building or structure',
    3313: 'Landslide',
    3317: 'Building flooded by a water pipe',
    3323: 'Damage to the water supply',
  },
  KINDS = [
    [1100, 1999, 'Storm or flood damage'],
    [2100, 2199, 'Fire in a building'],
    [2200, 2299, 'Fire of equipment or goods'],
    [2300, 2399, 'Vehicle fire'],
    [2400, 2499, 'Transport accident'],
    [2500, 2999, 'Accident with gas or dangerous goods'],
    [3100, 3199, 'Fire in the countryside'],
    [3200, 3299, 'Rubbish fire'],
    [3300, 3999, 'Damage or danger'],
  ];
export const portugal = code => PORTUGAL[code] || KINDS.find(([a, b]) => code >= a && code <= b)?.[2];
const PHASES = [
  [/^despacho/i, 'Help is on its way'],
  [/^chegada/i, 'Help has arrived'],
  [/^em (curso|resolu)/i, 'Going on'],
  [/^em conclus/i, 'Under control'],
  [/^vigil/i, 'Watched'],
];

/* ---- the United States: the warnings that tell people to beware of others, of fire or of poison ---- */
// "Civil Emergency Message" and "Local Area Emergency" are missing on purpose: missing persons are announced with them, by name.
const WARNINGS = [
    'Law Enforcement Warning',
    'Civil Danger Warning',
    'Shelter In Place Warning',
    'Evacuation Immediate',
    'Fire Warning',
    'Hazardous Materials Warning',
    'Radiological Hazard Warning',
    'Nuclear Power Plant Warning',
    '911 Telephone Outage',
  ],
  AMERICA = { box: [17.5, -179.9, 71.6, -64.5], cc: 'US', lat: 45, lon: -112, reach: 5300 };
const apart = (a, b) => (a.lat - b.lat) ** 2 + ((a.lon - b.lon) * Math.cos((b.lat * Math.PI) / 180)) ** 2;
/** One row for each warning, in the middle of the nearest of its counties. */
async function warnings(q) {
  const j = await q.get(
      'https://api.weather.gov/alerts?' +
        new URLSearchParams({
          status: 'actual',
          message_type: 'alert,update',
          event: WARNINGS.join(),
          start: new Date(q.since).toISOString().slice(0, 19) + 'Z',
          limit: 200,
        }),
    ),
    alerts = j.features.map(f => f.properties).filter(p => WARNINGS.includes(p.event)),
    // "016027" is county 16027, and "016000" the whole state of 16
    codes = p => (p.geocode?.SAME || []).map(c => c.slice(1)),
    wanted = [...new Set(alerts.flatMap(codes))].filter(c => /^\d{5}$/.test(c)).slice(0, 300);
  if (!wanted.length) return [];
  const find = (n, field, ids) =>
      ids.length
        ? layer(
            q,
            `https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/${n}`,
            { where: `GEOID IN (${ids.map(c => `'${c}'`).join()})`, outFields: 'GEOID,INTPTLAT,INTPTLON', returnGeometry: false },
            q.look,
          )
        : [],
    states = wanted.filter(c => c.endsWith('000')),
    places = await all(q, [
      find(
        1,
        'GEOID',
        wanted.filter(c => !c.endsWith('000')),
      ),
      find(
        0,
        'GEOID',
        states.map(c => c.slice(0, 2)),
      ),
    ]),
    middles = new Map(places.map(({ attributes: a }) => [a.GEOID.padEnd(5, '0'), { lat: +a.INTPTLAT, lon: +a.INTPTLON }]));
  return alerts.flatMap(p => {
    const [spot] = codes(p)
      .map(c => middles.get(c))
      .filter(Boolean)
      .sort((a, b) => apart(a, q) - apart(b, q));
    return spot
      ? {
          // an update takes the place of the warning it renews
          id: `${p.event}/${p.areaDesc}`,
          what: p.event,
          detail: 'Warning of the authorities',
          when: Date.parse(p.sent),
          ...spot,
          where: p.areaDesc
            .split('; ')
            .slice(0, 4)
            .map(t => t.replace(/, ([A-Z]{2})$/, (_, c) => `, ${STATES[c] || c}`))
            .join('; '),
          state: Date.parse(p.ends || p.expires) < Date.now() ? 'Over' : 'In force',
        }
      : [];
  });
}

/* ---- lists that a web page may not read, or that have addresses only: copies that scripts/calls.mjs makes. That of the calls is renewed
   once an hour at best and every ten hours at worst. ---- */
const madeOf = ({ parts, updated }, name) => Date.parse(parts?.[name] || updated);
/** The rows of one publisher out of a copy. One that nobody has renewed for a day is a fault, and not a quiet day. */
export function copied({ data, parts, updated, late }, name, hours = 24) {
  const made = madeOf({ parts, updated }, name),
    rows = data.filter(r => r[0] === name);
  // new in the code, and the copy was made before that
  if (parts && !parts[name] && !rows.length) throw new Error('This list is not in the copy of this site yet');
  if (!(Date.now() - made < hours * 36e5) || (!rows.length && late?.includes(name)))
    throw new Error('This site has not been able to renew its copy of this list for a day or more');
  return rows.flatMap(([, id, when, what, lat, lon, where, also = []]) =>
    // the other offences of the same case
    [what, ...also].map((what, i) => ({
      id: i ? `${id}/${i}` : id,
      case: also.length ? id : '',
      what,
      when: Date.parse(when),
      lat,
      lon,
      // "1 to 99 Main St" is how the first block is written here, and not how it is read
      where: where.replace(/^1 to 99 /, '0 block of '),
    })),
  );
}
const stored = async (name, hours) => copied(await snap('calls'), name, hours);
/** For a list of what goes on right now. made: when the copy was made, so that the reader can be told what is missing since then. */
const copy = name => async q => {
  q.made = madeOf(await snap('calls'), name);
  return stored(name);
};
/* ---- lists that start anew every January. So that a question of January for the last 30 days does not get five, scripts/lastyear.mjs keeps
   the last three months of a year in a small file. ---- */
/** The rows of one publisher in that file, in the form in which its own ask() gives them. */
export const unpacked = ({ from, cases, kinds, areas, spots, rows }) =>
  rows.map(([n, hours, kind, spot]) => {
    const [what, place, detail] = kinds[kind],
      [lat, lon, area] = spots[spot];
    return {
      id: cases + n + what,
      case: cases + n,
      what,
      place,
      detail,
      when: Date.parse(from) + hours * 36e5,
      lat,
      lon,
      where: areas[area],
    };
  });
/** ask: what gives the running year. own: the same without the file, for the script that makes it. */
export const overNewYear = (name, ask) =>
  Object.assign(
    async q => {
      const rows = await ask(q),
        year = +there(Date.now(), q.tz).slice(0, 4),
        begin = moment(`${year}-01-01`, q.tz);
      if (q.since >= begin) return rows;
      try {
        const kept = (await snap('lastyear')).data[name];
        if (!kept.from.startsWith(year - 1)) throw new Error('The file is of another year');
        // in the first days the publisher may still have the old year as well
        const had = new Set(rows.map(r => r.case)),
          { s, n, w, e } = q.box,
          old = unpacked(kept).filter(
            r => r.when >= q.since && r.when < begin && r.lat >= s && r.lat <= n && r.lon >= w && r.lon <= e,
          ),
          extra = old.filter(r => !had.has(r.case)),
          first = Date.parse(kept.from);
        // once its list is empty, nothing is known from before the first day that was kept, and that is no sign of a quiet time
        if (q.since < first && extra.length * 2 >= old.length) q.begins = first;
        return [...rows, ...extra];
      } catch {
        q.partly = true;
        return rows;
      }
    },
    { own: ask },
  );

/** Crimes that a city publishes with an address and without a position. */
export const reports = name => async () => copied(await snap('reports'), name, 72);

/* ---- Nashville: exact addresses without positions. The city's own address book knows them, and is not always there. ---- */
export const nashville = a => ({
  // the numbers of the rows change with every renewal
  id: `${a.CallReceivedTime}/${a.IncidentTypeName}`,
  what: (a.IncidentTypeName || '').replace('ROBERRY', 'ROBBERY'),
  when: a.CallReceivedTime,
  where: a.Location,
});
async function dispatched(q) {
  const rows = (
    await table(
      q,
      'https://services2.arcgis.com/HdTo6HJqh92wn4D8/arcgis/rest/services/Metro_Nashville_Police_Department_Active_Dispatch_Table_view/FeatureServer/0',
      'IncidentTypeName,CallReceivedTime,Location',
      '1=1',
    )
  )
    .map(f => nashville(f.attributes))
    .filter(r => r.where)
    .slice(0, 60);
  if (!rows.length) return [];
  const { locations } = await q.look(
      'https://maps.nashville.gov/arcgis/rest/services/Locators/LocNashComp/GeocodeServer/geocodeAddresses?' +
        new URLSearchParams({
          f: 'json',
          outSR: 4326,
          addresses: JSON.stringify({
            records: rows.map((r, i) => ({
              attributes: { OBJECTID: i + 1, SingleLine: r.where.replace(/ ?\/ ?/g, ' & ').trim() },
            })),
          }),
        }),
    ),
    found = new Map(locations.filter(l => l.score >= 80).map(l => [l.attributes.ResultID, l.location]));
  return rows.map((r, i) => ({ ...r, lat: found.get(i + 1)?.y, lon: found.get(i + 1)?.x }));
}

/* ---- California Highway Patrol: what its dispatchers are busy with on all roads of the state outside of the cities ---- */
// Only these kinds, in words that everybody knows. The list also holds missing persons, deaths, road works and the weather, and with every
// entry what the officers write to each other: none of that is read.
const ROAD = [
  [/^1179\b/, 'Crash, ambulance on its way'],
  [/^1180\b/, 'Crash, people badly hurt'],
  [/^1181\b/, 'Crash, minor injuries'],
  [/^1182\b/, 'Crash, nobody hurt'],
  [/^1183\b/, 'Crash, not known whether anybody is hurt'],
  [/^20001\b/, 'Hit and run, somebody hurt'],
  [/^20002\b/, 'Hit and run, nobody hurt'],
  [/^1125\b/, 'Traffic hazard'],
  [/^(1125A|ANIMAL)\b/, 'Animal on the road'],
  [/^FIRE\b/, 'Fire'],
  [/^FLOOD\b/, 'Flooded road'],
  [/^SLIDE\b/, 'Mud, dirt or rocks on the road'],
  [/^SPINOUT\b/, 'Car that spun out'],
  [/^CLOSURE\b/, 'Closed road'],
];
/* "Sr89" is State Route 89, "I5 N" Interstate 5 to the north, and "2600 Mm395 N Las 26.00" a milestone on Route 395. */
const road = t =>
  t
    .replace(/^\d+ Mm(\d+) ([NSEW]) \w+ ([\d.]+)$/i, 'Route $1 $2, mile $3')
    .replace(/\bI(\d+)\b/gi, 'I-$1')
    .replace(/\b(SR|US)(\d+)\b/gi, (_, a, n) => `${a.toUpperCase()} ${n}`)
    // "I-10 W Eo / Wabash Ave" is on the lanes to the west, and east of that avenue
    .replace(
      / (?:([nsew])o \/|\/ ([nsew])o) /gi,
      (_, a, b) => `, ${{ n: 'north', s: 'south', e: 'east', w: 'west' }[(a || b).toLowerCase()]} of `,
    )
    .replace(/\bcon$/i, 'connector')
    .replace(/\bofr\b/gi, 'off-ramp')
    .replace(/\bonr\b/gi, 'on-ramp')
    .replace(/\bjso\b/gi, 'just south of')
    .replace(/\bjno\b/gi, 'just north of')
    .replace(/\bjeo\b/gi, 'just east of')
    .replace(/\bjwo\b/gi, 'just west of');
/* The office in charge: "Susanville". Two letters are only the code of a patrol for cars that broke down. */
const office = t => (t.length > 2 ? [`${t.replace(/\bLa$/, 'Los Angeles').replace(/\bSac$/, 'Sacramento')} area`] : []);
const MONTHS = 'JanFebMarAprMayJunJulAugSepOctNovDec';
export const CHP = 'https://media.chp.ca.gov/sa_xml/sa.xml';
/** The entries of that list. */
export function highway(xml, tz) {
  if (!/<State\b/.test(xml)) throw new Error('media.chp.ca.gov sent something other than the list');
  return [...xml.matchAll(/<Log ID\s*=\s*"([^"]+)">([\s\S]*?)<LogDetails/g)].flatMap(([, id, x]) => {
    const of = name => new RegExp(`<${name}>"([^"]*)"<`).exec(x)?.[1].trim() || '',
      what = ROAD.find(([k]) => k.test(of('LogType')))?.[1],
      [lat, lon] = of('LATLON').split(':').map(Number);
    if (!what) return [];
    return {
      id,
      what,
      // "Dec 31 2026  8:43PM"
      when: american(
        of('LogTime').replace(/^(\w{3}) +(\d+) +(\d{4}) +/, (_, m, d, y) => `${MONTHS.indexOf(m) / 3 + 1}/${d}/${y} `),
        tz,
      ),
      where: [road(of('Location')), ...office(of('Area'))].filter(Boolean).join(', '),
      // millionths of a degree, the second one to the west
      ...(lat && lon && { lat: lat / 1e6, lon: lon / -1e6 }),
    };
  });
}
/* Web pages may not read it. The relay can, when one is set up; the copy of this site also remembers what is over. */
async function highways(q) {
  const old = copy('california');
  if (!hasRelay()) return old(q);
  return both(
    q,
    q.get(CHP, 'text', 'relay').then(t => highway(t, q.tz)),
    old(q),
  );
}
/** The list of what goes on now, and the copy for what is over by now. Only without the list itself is anything out of date. */
export async function both(q, now, old) {
  let live = false;
  const rows = await all(q, [now.then(l => ((live = true), l)), old]);
  if (live) q.made = undefined;
  return rows;
}

/** The name of a fire. "25 MILE" is no house; "0966 SIXTH STREET" begins with the number of the case, and "LAC-475138" is nothing else. */
export const fireName = text => {
  const t = String(text ?? '')
    .trim()
    .replace(/^0\d{3} /, '');
  return !t || /\d{4,}$/.test(t)
    ? ''
    : /^\d{1,2} (?!.*\b(st|street|ave?|avenue|rd|road|dr|drive|ln|lane|ct|way|blvd|hwy)\b)/i.test(t)
      ? `“${t}” fire`
      : t.replace(/( fire)?$/i, ' fire');
};

export const MORE = [
  {
    id: 'seattle-calls',
    name: 'Seattle Police Department',
    area: 'Seattle, Washington',
    owner: 'City of Seattle',
    kind: 'live',
    whole: true,
    tz: LA,
    lat: 47.609,
    lon: -122.333,
    reach: 18,
    lag: 0,
    late: 'about 10 minutes later',
    every: 10,
    page: item('5dc6326b7a0149979ab447a57cda8d67'),
    terms: ['As is, no warranty, City of Seattle', item('5dc6326b7a0149979ab447a57cda8d67')],
    note: 'Holds the last 24 hours, shots heard and guns among them. The places are approximate.',
    ask: async q =>
      (
        await near(
          q,
          'https://utility.arcgis.com/usrsvcs/servers/5dc6326b7a0149979ab447a57cda8d67/rest/services/secure/911IncidentResponses/MapServer/0',
          'cadeventnum,ORIG_TIME_QUEUED,calltype,addressblock',
          {
            where:
              "mapcategory IS NULL OR mapcategory NOT IN ('DO NOT USE','SEX OFFENSES','CASUALTY','ASSIST','PREMISE','INTOXICATION','ANIMAL')",
            geometryPrecision: 5,
          },
        )
      )
        .map(f => ({
          id: f.attributes.cadeventnum,
          what: seattle(f.attributes.calltype),
          when: f.attributes.ORIG_TIME_QUEUED,
          ...at(f),
          where: f.attributes.addressblock,
        }))
        .filter(r => r.what),
  },
  {
    id: 'detroit-calls',
    name: 'Detroit Police Department',
    area: 'Detroit',
    owner: 'City of Detroit',
    kind: 'live',
    whole: true,
    tz: 'America/Detroit',
    lat: 42.36,
    lon: -83.1,
    reach: 24,
    lag: 1,
    late: 'up to a day later, each morning',
    hours: 24,
    daily: true,
    every: 30,
    page: item('5868975fa1e7444cae8ca5240fc77c5b'),
    terms: none('https://data.detroitmi.gov/'),
    note: 'Dots stand at the nearest crossing. Gunshots that microphones in the streets picked up (ShotSpotter) are among them; nobody has to have been hurt.',
    ask: async q =>
      (await all(q, [detroitCalls(q), detroitShots(q)]))
        .filter(f => !DETROIT.test(f.attributes.call_description))
        .map(f => ({
          id: f.attributes.incident_id,
          what: detroit(f.attributes.call_description || ''),
          when: f.attributes.called_at,
          ...at(f),
          where: f.attributes.incident_location,
        })),
  },
  {
    id: 'oklahoma-city-calls',
    name: 'Oklahoma City Police Department',
    area: 'Oklahoma City',
    owner: 'City of Oklahoma City',
    kind: 'live',
    whole: true,
    tz: CHI,
    lat: 35.468,
    lon: -97.516,
    reach: 45,
    lag: 0,
    late: '30 to 45 minutes later',
    every: 15,
    page: item('282073e300c1451cbaf4241cd225fe27'),
    terms: ['City of Oklahoma City, open data policy', 'https://open-okc.hub.arcgis.com/pages/okc-disclaimer'],
    note: 'Holds the last 24 hours of selected kinds of calls. The city gives a crossing nearby and not the address.',
    ask: async q =>
      (
        await near(
          q,
          'https://utility.arcgis.com/usrsvcs/servers/282073e300c1451cbaf4241cd225fe27/rest/services/OpenData/Public_Safety/FeatureServer/6',
          'CADIncidentNumber,CallTimeLocal,Problem,ApproximateLocation',
          { orderByFields: 'CallTimeLocal DESC' },
        )
      ).map(f => ({
        id: f.attributes.CADIncidentNumber,
        what: oklahoma(f.attributes.Problem),
        when: moment(f.attributes.CallTimeLocal, q.tz),
        ...at(f),
        where: (f.attributes.ApproximateLocation || '').replace(/, \d{5}$/, ''),
      })),
  },
  {
    id: 'nashville-calls',
    name: 'Metro Nashville Police Department',
    area: 'Nashville',
    owner: 'Metropolitan Government of Nashville and Davidson County',
    kind: 'live',
    whole: true,
    tz: CHI,
    lat: 36.165,
    lon: -86.784,
    reach: 40,
    lag: 0,
    late: 'minutes later',
    exact: true,
    every: 5,
    page: item('e8eface241d34e5c8ff1fd4c28ebd93e'),
    terms: ['Metro Nashville open data', 'https://data.nashville.gov/'],
    note: 'The more serious calls: shootings, robberies, crashes. What officers are at right now comes from the police itself, what is over from a copy that this site makes every few hours, once an hour at best.',
    ask: q => all(q, [dispatched(q), stored('nashville')]),
  },
  {
    id: 'minneapolis-shots',
    name: 'Minneapolis Police Department',
    area: 'Minneapolis',
    owner: 'City of Minneapolis',
    kind: 'live',
    about: 'gunfire',
    whole: true,
    tz: CHI,
    lat: 44.965,
    lon: -93.268,
    reach: 14,
    lag: 1,
    late: 'up to 30 hours later, each morning',
    hours: 30,
    daily: true,
    exact: true,
    every: 30,
    page: item('8539f66b22564b97bacf137899bb6b03'),
    terms: ['As is, no warranty, City of Minneapolis', 'https://opendata.minneapolismn.gov/'],
    note: 'Only calls about gunfire: shots heard by people or by microphones in the streets, and shootings. A copy that this site makes every few hours; the city renews its list every morning, and its server often refuses for a while.',
    ask: () => stored('minneapolis', 30),
  },
  {
    id: 'las-vegas-traffic',
    name: 'Las Vegas Police, traffic calls',
    area: 'Las Vegas',
    owner: 'Las Vegas Metropolitan Police Department',
    kind: 'live',
    about: 'crashes and trouble on the road',
    whole: true,
    tz: LA,
    lat: 36.17,
    lon: -115.14,
    reach: 40,
    lag: 0,
    late: 'minutes later',
    page: item('74bddea2eab54ab9b7102039fb4c8914'),
    terms: NONE,
    note: 'Crashes and road trouble the police are at right now.',
    ask: arcgis('https://services.arcgis.com/jjSk6t82vIntwDbs/arcgis/rest/services/LVMPD_Traffic_CFS/FeatureServer/6', {
      time: 'event_date',
      cols: ['event_number', 'event_description', 'location'],
      row: a => ({ id: a.event_number, what: (a.event_description || '').replace(/^\w+ - /, ''), where: a.location }),
    }),
  },
  {
    id: 'orlando-calls',
    name: 'Orlando Police Department',
    area: 'Orlando',
    owner: 'City of Orlando',
    kind: 'live',
    whole: true,
    tz: NY,
    lat: 28.5,
    lon: -81.33,
    reach: 30,
    lag: 0,
    late: 'up to 10 hours later, as a copy',
    exact: true,
    every: 15,
    page: 'https://www1.cityoforlando.net/opd/activecalls/activecadpolice.xml',
    terms: none('https://www.orlando.gov/'),
    note: 'A copy of what officers are at, which this site makes every few hours, once an hour at best. Calls that begin and end between two copies are missing.',
    ask: copy('orlando'),
  },
  {
    id: 'rockford-calls',
    name: 'Rockford Police Department',
    area: 'Rockford, Illinois',
    owner: 'City of Rockford',
    kind: 'live',
    whole: true,
    tz: CHI,
    lat: 42.27,
    lon: -89.05,
    reach: 20,
    lag: 0,
    late: '2 to 12 hours later, as a copy',
    hours: 12,
    exact: true,
    every: 30,
    page: 'https://illinois-edp.data.socrata.com/d/7b7d-v8d9',
    terms: none('https://illinois-edp.data.socrata.com/'),
    note: 'A copy of the log of calls, which this site makes every few hours, once an hour at best, with the places looked up. Shots fired and assaults with weapons are among them.',
    ask: copy('rockford'),
  },
  {
    id: 'monroe-ny-calls',
    name: 'Monroe County 911',
    area: 'Rochester, New York',
    owner: 'Monroe County',
    kind: 'live',
    about: 'crashes, fires and smoke',
    whole: true,
    tz: NY,
    lat: 43.16,
    lon: -77.65,
    reach: 45,
    lag: 0,
    late: 'up to 10 hours later, as a copy',
    exact: true,
    every: 15,
    page: 'https://www.monroecounty.gov/safety-incidents',
    terms: ['No rule about reuse found, only a general disclaimer', 'https://www.monroecounty.gov/default-disclaimer'],
    note: 'A copy of the crashes, fires and smoke that crews are at, which this site makes every few hours, once an hour at best. Those that begin and end between two copies are missing.',
    ask: copy('monroe'),
  },
  {
    id: 'tulsa-fire',
    name: 'Tulsa Fire Department',
    area: 'Tulsa',
    owner: 'City of Tulsa',
    kind: 'live',
    about: 'fires and crashes',
    whole: true,
    tz: CHI,
    lat: 36.12,
    lon: -95.93,
    reach: 28,
    lag: 0,
    late: 'minutes later',
    exact: true,
    page: 'https://www.cityoftulsa.org/government/departments/fire/',
    terms: none('https://www.cityoftulsa.org/'),
    note: 'Fires, alarms and crashes of the last day.',
    ask: async q => {
      const { Incidents: i } = await q.get('https://www.cityoftulsa.org/apps/opendata/tfd_dispatch.jsn');
      return [i?.Incident || []]
        .flat()
        .filter(r => !/trauma|injur(y|ies)$|cardiac|breath|lift/i.test(r.Problem))
        .map(r => ({
          id: r.IncidentNumber,
          what: (r.Problem || '')
            .replace(/^MVA ?- ?Multi.*/i, 'Crash with several vehicles or people hurt')
            .replace(/^MVA ?- ?Auto-Ped/i, 'Person hit by a vehicle')
            .replace(/^MVA\b/, 'Crash')
            .replace(/^Investigate Unk Fire/i, 'Fire, kind not known yet')
            .replace(/^Carbon Monoxide.*/i, 'Carbon monoxide')
            .replace(/^Inv-Smk.*/, 'Smoke, smell or alarm looked into'),
          when: american(r.ResponseDate, q.tz),
          lat: r.Latitude,
          lon: r.Longitude,
          where: (r.Address || '').replace(/^0 /, ''),
        }));
    },
  },
  {
    id: 'california',
    name: 'California Highway Patrol',
    area: 'California roads',
    owner: 'State of California',
    kind: 'live',
    about: 'crashes and trouble on the road',
    whole: true,
    tz: LA,
    lat: 37.2,
    lon: -119.3,
    reach: 680,
    wide: 10,
    box: [32.5, -124.5, 42.05, -114.35],
    // the square around the state holds half of Nevada
    within: ({ lat, lon }) => lon < -120 || lat < 39 - (lon + 120) * 0.745,
    cc: 'US',
    lag: 0,
    late: 'minutes later through a relay, otherwise up to some hours',
    exact: true,
    page: 'https://cad.chp.ca.gov/',
    terms: ['Public domain', 'https://www.chp.ca.gov/about-us/conditions-of-use/'],
    note: 'Crashes, hazards and closed roads outside of the cities, where the Highway Patrol is in charge. Who is hurt or missing is not read.',
    ask: highways,
  },
  {
    id: 'ventura-fire',
    name: 'Ventura County Fire Department',
    area: 'Ventura County, California',
    owner: 'County of Ventura',
    kind: 'live',
    about: 'fires, crashes and rescues',
    whole: true,
    tz: LA,
    lat: 34.35,
    lon: -119.05,
    reach: 60,
    lag: 0,
    late: 'minutes later',
    exact: true,
    page: 'https://fire.venturacounty.gov/pulsepoint-active-calls',
    terms: none('https://fire.venturacounty.gov/'),
    note: 'What its crews are at right now, without the medical calls that are most of it.',
    ask: async q =>
      (await q.get('https://firefeeds.venturacounty.gov/api/incidents'))
        .filter(r => !/medical/i.test(r.incidentType))
        .map(r => ({
          id: r.incidentNumber,
          what: (r.incidentType || '').replace(/^TC\b/, 'Traffic collision'),
          when: american(r.responseDate, q.tz),
          lat: r.latitude,
          lon: r.longitude,
          where: comma([r.block, r.address].filter(Boolean).join(' '), r.city),
        })),
  },
  {
    id: 'us-wildfires',
    name: 'National Interagency Fire Center',
    area: 'United States: wildfires',
    owner: 'National Interagency Fire Center and its partners',
    kind: 'live',
    about: 'wildfires',
    whole: true,
    tz: 'America/Denver',
    ...AMERICA,
    lag: 0,
    late: 'minutes to hours later',
    wide: 50,
    every: 10,
    page: item('4181a117dc9e43db8598533e29972015'),
    terms: ['Open, as is, may change at any time', item('4181a117dc9e43db8598533e29972015')],
    note: 'Fires found within the last 24 hours, and larger ones of the last weeks that are not contained yet, with the time of the last word about them.',
    ask: async q =>
      (
        await table(
          q,
          'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0',
          'IrwinID,IncidentName,FireDiscoveryDateTime,IncidentSize,PercentContained,POOState,POOCounty,ModifiedOnDateTime_dt',
          `IncidentTypeCategory='WF' AND FireOutDateTime IS NULL AND (FireDiscoveryDateTime>=${stamp(q.since)} OR (FireDiscoveryDateTime>=${stamp(q.since - 45 * DAY)} AND IncidentSize>=100 AND (PercentContained IS NULL OR PercentContained<100) AND ModifiedOnDateTime_dt>=${stamp(q.since)}))`,
          { orderByFields: 'ModifiedOnDateTime_dt DESC' },
        )
      ).map(f => {
        const a = f.attributes,
          found = a.FireDiscoveryDateTime,
          fresh = found >= q.since;
        return {
          id: a.IrwinID,
          what: 'Wildland fire',
          detail: comma(
            a.IncidentSize != null && (a.IncidentSize < 1 ? 'less than 1 acre' : `${num(a.IncidentSize)} acres`),
            a.PercentContained != null && `${a.PercentContained}% contained`,
          ),
          when: fresh ? found : a.ModifiedOnDateTime_dt,
          ...at(f),
          // its name can hold any word, "Shooting Star" for one, so it stands with the place, where no kind is read from it
          where: comma(fireName(a.IncidentName), a.POOCounty && `${a.POOCounty} County`, STATES[(a.POOState || '').slice(3)]),
          state: fresh ? 'New' : `Found ${dated({ when: found, only: 'day' }, q.tz)}, still burning`,
        };
      }),
  },
  {
    id: 'us-warnings',
    name: 'National Weather Service, civil warnings',
    area: 'United States: warnings',
    owner: 'United States government',
    kind: 'live',
    about: 'warnings of the authorities',
    whole: true,
    tz: NY,
    ...AMERICA,
    lag: 0,
    late: 'minutes later',
    spot: 'area',
    slack: 60,
    wide: 50,
    every: 10,
    page: 'https://www.weather.gov/documentation/services-web-api',
    terms: ['Public domain', 'https://www.weather.gov/disclaimer'],
    note: 'Rare warnings that police and civil authorities send through the weather service: danger from a person at large, orders to stay inside or to leave, fire, chemicals. Most days there is none. Weather warnings and missing persons are not among them. The dot stands in the middle of the county.',
    ask: warnings,
  },
  {
    id: 'british-columbia-fires',
    name: 'BC Wildfire Service',
    area: 'British Columbia: wildfires',
    owner: 'Province of British Columbia',
    kind: 'live',
    about: 'wildfires',
    whole: true,
    tz: 'America/Vancouver',
    lat: 54,
    lon: -125,
    reach: 1100,
    box: [48.2, -139.1, 60.1, -114],
    cc: 'CA',
    lag: 0,
    late: 'up to 2 hours later',
    wide: 50,
    every: 30,
    page: item('397a1defe7f04c2b8ef6511f6c087dbf'),
    terms: [
      'Open Government Licence British Columbia',
      'https://www2.gov.bc.ca/gov/content/data/policy-standards/open-data/open-government-licence-bc',
    ],
    note: 'Wildfires that began within the last 24 hours. In winter there is mostly none.',
    ask: async q =>
      (
        await table(
          q,
          'https://services6.arcgis.com/ubm4tcTYICKBpist/arcgis/rest/services/BCWS_ActiveFires_PublicView/FeatureServer/0',
          'FIRE_NUMBER,INCIDENT_NAME,IGNITION_DATE,FIRE_STATUS,CURRENT_SIZE,GEOGRAPHIC_DESCRIPTION',
          `IGNITION_DATE>=timestamp '${q.from} 00:00:00' AND IGNITION_DATE<timestamp '${q.until} 00:00:00'`,
        )
      ).map(f => ({
        id: f.attributes.FIRE_NUMBER,
        what: 'Wildland fire',
        detail: f.attributes.CURRENT_SIZE != null && `${f.attributes.CURRENT_SIZE} hectares`,
        when: f.attributes.IGNITION_DATE,
        ...at(f),
        where: f.attributes.GEOGRAPHIC_DESCRIPTION || f.attributes.INCIDENT_NAME,
        state: f.attributes.FIRE_STATUS,
      })),
  },
  {
    id: 'alberta-fires',
    name: 'Alberta Wildfire',
    area: 'Alberta: wildfires',
    owner: 'Government of Alberta',
    kind: 'live',
    about: 'wildfires',
    whole: true,
    tz: 'America/Edmonton',
    lat: 54.5,
    lon: -114.5,
    reach: 750,
    box: [48.9, -120.1, 60.1, -109.9],
    cc: 'CA',
    lag: 0,
    late: 'minutes to hours later',
    wide: 50,
    every: 30,
    page: item('3293d176ee46402ba52d4745818c07a1'),
    terms: ['Copyright Government of Alberta, as is', item('3293d176ee46402ba52d4745818c07a1')],
    note: 'Wildfires in the forest areas that were first looked at within the last 24 hours. In winter there is mostly none.',
    ask: async q =>
      (
        await table(
          q,
          'https://services.arcgis.com/Eb8P5h4CJk8utIBz/arcgis/rest/services/wildfire_location_active/FeatureServer/0',
          'FIRE_NUMBER,FIRE_STATUS,AREA_ESTIMATE,ASSESSMENT_ASSISTANCE_DATE,RESP_AREA',
          '1=1',
        )
      ).map(f => ({
        id: f.attributes.FIRE_NUMBER,
        what: 'Wildland fire',
        detail: f.attributes.AREA_ESTIMATE != null && `${f.attributes.AREA_ESTIMATE} hectares`,
        when: f.attributes.ASSESSMENT_ASSISTANCE_DATE,
        ...at(f),
        where: f.attributes.RESP_AREA,
        state: f.attributes.FIRE_STATUS,
      })),
  },
  {
    id: 'portugal',
    name: 'Civil protection (Proteção Civil, ANEPC)',
    area: 'Portugal',
    owner: 'Portuguese Republic',
    kind: 'live',
    about: 'fires, crashes and storm damage',
    whole: true,
    tz: 'Europe/Lisbon',
    lat: 39.6,
    lon: -8.2,
    reach: 330,
    box: [36.9, -9.6, 42.2, -6.1],
    cc: 'PT',
    lag: 0,
    late: 'minutes later',
    exact: true,
    wide: 25,
    page: item('3bdf9076bfd84878b21e106d50c0ce95'),
    terms: none('https://prociv.gov.pt/'),
    note: 'What the fire brigades are at right now: fires, road crashes, storm damage. The kinds are translated here.',
    ask: async q =>
      (
        await near(
          q,
          'https://services-eu1.arcgis.com/VlrHb7fn5ewYhX6y/arcgis/rest/services/OcorrenciasSite/FeatureServer/0',
          'Numero,EstadoOcorrencia,DataOcorrencia,CodNatureza,Concelho,Localidade',
          { where: 'CodNatureza<4000' },
        )
      )
        .map(f => ({ f, a: f.attributes }))
        .map(({ f, a }) => ({
          id: a.Numero,
          what: portugal(+a.CodNatureza),
          when: a.DataOcorrencia,
          ...at(f),
          where: comma(a.Localidade, a.Concelho),
          state: PHASES.find(([p]) => p.test(a.EstadoOcorrencia || ''))?.[1],
        }))
        .filter(r => r.what),
  },
  {
    id: 'catalonia-fire',
    name: 'Bombers de la Generalitat de Catalunya',
    area: 'Catalonia',
    owner: 'Generalitat de Catalunya',
    kind: 'live',
    about: 'fires in the countryside',
    whole: true,
    tz: 'Europe/Madrid',
    lat: 41.8,
    lon: 1.6,
    reach: 200,
    box: [40.5, 0.1, 42.9, 3.4],
    cc: 'ES',
    lag: 0,
    late: 'minutes later',
    wide: 25,
    page: item('53f3b1ede32543249ddb169551b68044'),
    terms: none('https://interior.gencat.cat/'),
    note: 'Fires in woods, fields and scrub that its crews are at right now.',
    ask: async q =>
      (
        await near(
          q,
          'https://services7.arcgis.com/ZCqVt1fRXwwK6GF4/arcgis/rest/services/ACTUACIONS_URGENTS_online_PRO_AMB_FASE_VIEW/FeatureServer/0',
          'ACT_NUM_ACTUACIO,ACT_DAT_ACTUACIO,TAL_DESC_ALARMA2,MUNICIPI_DPX,ACT_DAT_FI',
        )
      ).map(f => ({
        id: f.attributes.ACT_NUM_ACTUACIO,
        what: /agr[ií]col/i.test(f.attributes.TAL_DESC_ALARMA2)
          ? 'Fire on farmland'
          : /forestal/i.test(f.attributes.TAL_DESC_ALARMA2)
            ? 'Forest fire'
            : 'Fire in vegetation',
        when: f.attributes.ACT_DAT_ACTUACIO,
        ...at(f),
        where: f.attributes.MUNICIPI_DPX,
        state: f.attributes.ACT_DAT_FI ? 'Over' : 'Going on',
      })),
  },
  {
    id: 'south-australia-fire',
    name: 'South Australian Fire Services',
    area: 'South Australia',
    owner: 'State of South Australia',
    kind: 'live',
    about: 'fires, crashes and rescues',
    whole: true,
    tz: 'Australia/Adelaide',
    lat: -34.93,
    lon: 138.6,
    reach: 1300,
    box: [-38.1, 129, -26, 141],
    cc: 'AU',
    lag: 0,
    late: 'minutes later',
    wide: 25,
    page: item('b9b783b06b0f45a08e77d17ffb95d665'),
    terms: NONE,
    note: 'Fires, crashes and rescues of the last days.',
    ask: async q =>
      (
        await table(
          q,
          'https://services-ap1.arcgis.com/823Jr0jeWWvxcZT1/arcgis/rest/services/SACFS_SAMFS_Incidents/FeatureServer/0',
          'incident_number,incident_type,incident_call_date_time,suburb,incident_status',
          '1=1',
        )
      )
        .filter(f => !/SAAS|INTERCAD/i.test(f.attributes.incident_type))
        .map(f => ({
          id: f.attributes.incident_number,
          what: f.attributes.incident_type,
          when: f.attributes.incident_call_date_time,
          ...at(f),
          where: f.attributes.suburb,
          state: f.attributes.incident_status,
        })),
  },
];
