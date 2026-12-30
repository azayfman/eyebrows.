// Police and fire calls that publishers offer to everybody, but in a form that a web page may not read. For the job "calls".
//
// The lists only hold what is going on at the moment, or have no positions. The copy keeps the last 24 hours of them, already without
// house numbers, medical calls and everything else that js/crime/tidy.js leaves out: what must not be shown is not stored either.
import { tidy } from '../js/crime/tidy.js';
import { american, moment } from '../js/crime/time.js';
import { DAY, csv, get, items, placed, r, tag } from './helpers.mjs';

/* Only kinds that are events. New words of a publisher are left out until somebody has looked at them. */
const EVENT =
  /shoot|\bshots?\b|\bgun|weapon|armed|robber|carjack|kidnap|stab|homicide|murder|battery|assault|threat|fight|burglar|theft|stolen|shoplift|fire|explosi|bomb|disorderly|disturbance|suspicious (inc|pers|veh)|fraud|drug|vandal|criminal|trespass|noise|accident|hit and run|reckless|under the influence|traffic hazard|obstruction|holdup|life safety/i;

/** Finds street addresses with the free service of the US Census Bureau. list: [[id, street], ...]. Gives a Map of id to [lat, lon]. */
export async function census(list, city, state) {
  const at = new Map();
  if (!list.length) return at;
  const cell = t => `"${String(t).replace(/["\n]/g, ' ')}"`,
    form = new FormData();
  form.append('benchmark', 'Public_AR_Current');
  form.append(
    'addressFile',
    new Blob([list.map(([id, street]) => [cell(id), cell(street), cell(city), cell(state), ''].join()).join('\n')]),
    'list.csv',
  );
  const text = await get('https://geocoding.geo.census.gov/geocoder/locations/addressbatch', {
    method: 'POST',
    body: form,
    as: 'text',
  });
  for (const [id, , found, , , spot] of csv(text)) {
    const [lon, lat] = (spot || '').split(',').map(Number);
    if (found === 'Match' && placed(lat, lon)) at.set(id, [lat, lon]);
  }
  return at;
}
/** "600 BLOCK N ORANGE AVE" is looked for as house 600, "A ST / B AVE" as the crossing. */
const findable = t =>
  t
    .replace(/^(\d+) (block|blk) (of )?/i, '$1 ')
    .replace(/ ?\/ ?/g, ' & ')
    .trim();

/* name: [middle, reach in km, its clock, rows()]. A row: { id, what, when, where } with lat and lon, or in a town to be looked up. */
export const CALLS = {
  orlando: {
    lat: 28.5,
    lon: -81.33,
    reach: 30,
    tz: 'America/New_York',
    town: ['Orlando', 'FL'],
    read: async tz =>
      (
        (await get('https://www1.cityoforlando.net/opd/activecalls/activecadpolice.xml', { as: 'text' })).match(
          /<CALL [\s\S]*?<\/CALL>/g,
        ) || []
      ).map(x => ({
        id: x.match(/incident="([^"]+)"/)?.[1],
        what: tag(x, 'DESC'),
        when: american(tag(x, 'DATE'), tz),
        where: tag(x, 'LOCATION'),
      })),
  },
  rockford: {
    lat: 42.27,
    lon: -89.05,
    reach: 20,
    tz: 'America/Chicago',
    town: ['Rockford', 'IL'],
    read: async tz =>
      (
        await get(
          'https://illinois-edp.data.socrata.com/resource/7b7d-v8d9.json?' +
            new URLSearchParams({
              $select: 'event_number,incident_type_desc_display,dispatch_date_time,full_address',
              $order: 'dispatch_date_time DESC',
              $limit: 600,
            }),
        )
      ).map(x => ({
        id: x.event_number,
        what: x.incident_type_desc_display,
        when: moment(x.dispatch_date_time, tz),
        where: x.full_address,
      })),
  },
  monroe: {
    lat: 43.16,
    lon: -77.65,
    reach: 45,
    tz: 'America/New_York',
    read: async () =>
      items(await get('https://www.monroecounty.gov/incidents911.rss', { as: 'text' })).map(x => {
        // "MVA / NO INJURIES at 740 CLIFFORD AVE ROC: @UNIT", where ROC is the town
        const [, what, where] = /^(.*?) at (.*?)(?: [A-Z]{3})?(?::.*)?$/.exec(tag(x, 'title')) || [];
        return {
          id: tag(x, 'guid').split('?')[1],
          what: (what || '')
            .replace(/ ?\/ ?READ REMARKS/, '')
            .replace(/^MVA \/ NO INJURIES/, 'Accident, nobody hurt')
            .replace(/^MVA CHECK.*/, 'Accident')
            .replace(/^MVA WITH PEOPLE TRAPPED/, 'Accident, people trapped')
            .replace(/^MVA\b/, 'Accident')
            .replace(/^SEE\/SMELL SMOKE/, 'Smoke seen or smelled, fire not certain'),
          when: Date.parse(tag(x, 'pubDate')),
          lat: +tag(x, 'geo:lat'),
          lon: +tag(x, 'geo:long'),
          where,
        };
      }),
  },
};
/** The rows of one publisher for the copy: [name, id, time, kind, lat, lon, place]. older: those of the last copy. */
export async function callRows(name, older, now = Date.now()) {
  const { town, read, ...s } = CALLS[name],
    raw = await read(s.tz),
    had = new Map(older.map(x => [x[1], x])),
    fresh = raw.filter(x => x.id && !had.has(x.id) && now - x.when < DAY && EVENT.test(x.what) && /\w \w/.test(x.where || ''));
  if (raw.length && !raw.some(x => Number.isFinite(x.when) && x.what)) throw new Error('the list has a new form');
  if (town) {
    const known = await census(
      fresh.map(x => [x.id, findable(x.where)]),
      ...town,
    );
    for (const x of fresh) [x.lat, x.lon] = known.get(x.id) || [];
  }
  return [
    ...older,
    ...tidy({ id: name, kind: 'live', exact: true, ...s }, fresh, s, s.reach).rows.map(x => [
      name,
      x.id.slice(name.length + 1),
      new Date(x.when).toISOString().slice(0, 16) + 'Z',
      x.what,
      r(x.lat),
      r(x.lon),
      x.where,
    ]),
  ].filter(x => now - Date.parse(x[2]) < DAY);
}
