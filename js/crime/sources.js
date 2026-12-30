// Official open data about crimes and emergency calls that a web page may ask by itself.
//
// A source: { id, name, area, owner, kind, lat, lon, reach, box?, cc?, tz, terms, page, lag, note?, coarse?, ask }
//   kind    'crime': crimes reported to the police. 'live': calls that somebody is answering right now.
//   lat, lon, reach   the middle of its area and how far that goes, in km. box: [south, west, north, east] where that fits better.
//   cc      two letters of the country, where the box also holds parts of others
//   tz      the clock its times are written in
//   lag     how many days the newest reports are usually behind      coarse: 'day' or 'month' when it gives no exact time
//   ask({ lat, lon, km, days, limit, get })   gives [{ id, what, detail, when, lat, lon, where, state, only? }], the newest first
// Left out on purpose: names, the marks that say who was a victim or a suspect, and calls about somebody's health.
import { moment, there } from './time.js';

const DAY = 864e5,
  // full hours, so that the same question within the hour can be answered from memory
  since = (days, tz) => there(Math.floor((Date.now() - days * DAY) / 36e5) * 36e5, tz);
/* Socrata, the system behind many American city sites */
const soda = (host, set, q) =>
  `https://${host}/resource/${set}.json?` + new URLSearchParams(Object.entries(q).map(([k, v]) => ['$' + k, String(v)]));

/* A ring of points around a place, as data.police.uk wants it. */
const ring = (lat, lon, km, n = 20) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI,
      d = km / 111.2;
    return `${(lat + d * Math.cos(a)).toFixed(5)},${(lon + (d * Math.sin(a)) / Math.cos((lat * Math.PI) / 180)).toFixed(5)}`;
  }).join(':');
const UK = {
  'anti-social-behaviour': 'Anti-social behaviour',
  'bicycle-theft': 'Bicycle theft',
  burglary: 'Burglary',
  'criminal-damage-arson': 'Criminal damage or arson',
  drugs: 'Drugs',
  'other-theft': 'Theft',
  'possession-of-weapons': 'Possession of a weapon',
  'public-order': 'Public order offence',
  robbery: 'Robbery',
  shoplifting: 'Shoplifting',
  'theft-from-the-person': 'Theft from a person',
  'vehicle-crime': 'Vehicle crime',
  'violent-crime': 'Violence or sexual offence',
  'other-crime': 'Other crime',
};

export const SOURCES = [
  {
    id: 'uk',
    name: 'data.police.uk',
    area: 'England, Wales and Northern Ireland',
    owner: 'Police.uk (Home Office)',
    kind: 'crime',
    lat: 51.5074,
    lon: -0.1278,
    reach: 600,
    box: [49.8, -8.2, 55.9, 1.9],
    cc: 'GB',
    tz: 'Europe/London',
    terms: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
    page: 'https://data.police.uk/',
    lag: 60,
    coarse: 'month',
    note: 'Each report is placed at the nearest of a fixed set of points, such as the middle of a street. Greater Manchester Police has published nothing for years; the few reports there are from the railway police.',
    async ask({ lat, lon, km, days, get }) {
      const months = (await get('https://data.police.uk/api/crimes-street-dates'))
        .map(m => m.date)
        .sort()
        .reverse()
        .slice(0, Math.max(1, Math.ceil(days / 30)));
      const all = await Promise.all(
        months.map(m =>
          get(`https://data.police.uk/api/crimes-street/all-crime?date=${m}&poly=${ring(lat, lon, km)}`).catch(e => {
            // it answers 503 when more than 10,000 would have to be sent
            throw e.status === 503
              ? new Error('More than 10,000 reports a month here, which is too many. Choose a smaller circle')
              : e;
          }),
        ),
      );
      return all.flat().map(x => ({
        id: x.id,
        what: UK[x.category] || x.category.replace(/-/g, ' '),
        when: moment(x.month + '-01', 'Europe/London'),
        only: 'month',
        lat: +x.location.latitude,
        lon: +x.location.longitude,
        where: x.location.street.name,
        state: x.outcome_status?.category,
      }));
    },
  },
  {
    id: 'chicago',
    name: 'Crimes, 2001 to present',
    area: 'Chicago, Illinois',
    owner: 'Chicago Police Department',
    kind: 'crime',
    lat: 41.8781,
    lon: -87.6298,
    reach: 24,
    box: [41.644, -87.941, 42.024, -87.523],
    tz: 'America/Chicago',
    terms: 'https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html',
    page: 'https://data.cityofchicago.org/Public-Safety/Crimes-2001-to-Present/ijzp-q8t2',
    lag: 8,
    note: 'Places are given as the block. The first description can change after an investigation.',
    ask: async ({ lat, lon, km, days, limit, get }) =>
      (
        await get(
          soda('data.cityofchicago.org', 'ijzp-q8t2', {
            select: 'id,date,block,primary_type,description,location_description,arrest,latitude,longitude',
            where: `date > '${since(days, 'America/Chicago')}' and within_circle(location, ${lat}, ${lon}, ${km * 1000})`,
            order: 'date desc',
            limit,
          }),
        )
      ).map(x => ({
        id: x.id,
        what: x.primary_type,
        detail: [x.description, x.location_description].filter(Boolean).join(', '),
        when: moment(x.date, 'America/Chicago'),
        lat: +x.latitude,
        lon: +x.longitude,
        where: x.block,
        state: x.arrest ? 'An arrest was made' : 'No arrest so far',
      })),
  },
  {
    id: 'seattle-fire',
    name: 'Real-time fire 911 calls',
    area: 'Seattle, Washington',
    owner: 'Seattle Fire Department',
    kind: 'live',
    lat: 47.6062,
    lon: -122.3321,
    reach: 16,
    box: [47.49, -122.44, 47.74, -122.23],
    tz: 'America/Los_Angeles',
    terms: 'https://data.seattle.gov/stories/s/Data-Policy/6ukr-wvup/',
    page: 'https://data.seattle.gov/Public-Safety/Seattle-Real-Time-Fire-911-Calls/kzjm-xkqj',
    lag: 0,
    note: 'Fires, alarms, crashes and rescues. Calls for medical help are left out here.',
    ask: async ({ lat, lon, km, days, limit, get }) =>
      (
        await get(
          soda('data.seattle.gov', 'kzjm-xkqj', {
            select: 'incident_number,type,datetime,address,latitude,longitude',
            where: `datetime > '${since(days, 'America/Los_Angeles')}' and within_circle(report_location, ${lat}, ${lon}, ${km * 1000})`,
            order: 'datetime desc',
            limit,
          }),
        )
      )
        .filter(
          x => /violence/i.test(x.type) || !/\b(aid|medic|medical|acuity|amr|overdose|poison|crisis|comed|test)\b/i.test(x.type),
        )
        .map(x => ({
          id: x.incident_number,
          what: x.type
            .replace(/^MVI\b(?: - Motor Vehicle Incident)?/, 'Vehicle crash')
            .replace(/^Vehicle crash (?=\w)/, 'Vehicle crash, '),
          when: moment(x.datetime, 'America/Los_Angeles'),
          lat: +x.latitude,
          lon: +x.longitude,
          where: x.address,
        })),
  },
];
