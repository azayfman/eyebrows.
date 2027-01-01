// Police and fire calls that publishers offer to everybody, but in a form that a web page may not read. For the job "calls". Below them, for the
// job "reports", the crimes that some cities publish with an address and without a position.
//
// The lists only hold what is going on at the moment, or have no positions. The copy keeps the last day or two of them, already without
// house numbers, medical calls and everything else that js/crime/tidy.js leaves out: what must not be shown is not stored either.
import { CHP, highway, nashville } from '../js/crime/more.js';
import { block, noFlat, tidy } from '../js/crime/tidy.js';
import { km } from '../js/core/geo.js';
import { american, joined, local, moment, there } from '../js/crime/time.js';
import { DAY, csv, get, items, placed, r, sleep, tag } from './helpers.mjs';

/* Only kinds that are events. New words of a publisher are left out until somebody has looked at them. */
const EVENT =
  /shoot|\bshots?\b|\bgun|weapon|armed|robber|carjack|kidnap|stab|homicide|murder|battery|assault|threat|fight|burglar|theft|stolen|shoplift|fire|explosi|bomb|disorderly|disturbance|suspicious (inc|pers|veh)|fraud|drug|vandal|criminal|trespass|noise|accident|hit and run|reckless|under the influence|traffic hazard|obstruction|holdup|life safety/i;

/** Finds street addresses with the free service of the US Census Bureau. list: [[id, street, city, zip], ...]. Gives a Map of id to [lat, lon]. */
export async function census(list, state) {
  const at = new Map();
  if (!list.length) return at;
  const cell = t => `"${String(t).replace(/["\n]/g, ' ')}"`,
    form = new FormData();
  form.append('benchmark', 'Public_AR_Current');
  form.append(
    'addressFile',
    new Blob([
      list.map(([id, street, city, zip = '']) => [cell(id), cell(street), cell(city), cell(state), zip].join()).join('\n'),
    ]),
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
  noFlat(t)
    .replace(/^0+ (block|blk) (of )?/i, '50 ')
    .replace(/^(\d+) (block|blk) (of )?/i, '$1 ')
    .replace(/ ?\/ ?/g, ' & ')
    .trim();

/* name: its middle, reach in km, clock and read(tz), which gives rows { id, what, when, where } with lat and lon, or in a town to be looked up.
   known: true where read() has already chosen the kinds. */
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
  // the page asks for these itself; the copy helps out when the city's address book does not answer, and remembers what is over
  nashville: {
    lat: 36.165,
    lon: -86.784,
    reach: 40,
    tz: 'America/Chicago',
    town: ['Nashville', 'TN'],
    read: async () => {
      const j = await get(
        'https://services2.arcgis.com/HdTo6HJqh92wn4D8/arcgis/rest/services/Metro_Nashville_Police_Department_Active_Dispatch_Table_view/FeatureServer/0/query?' +
          new URLSearchParams({
            f: 'json',
            where: '1=1',
            outFields: 'IncidentTypeName,CallReceivedTime,Location,CityName',
            returnGeometry: false,
          }),
      );
      if (!j.features) throw new Error('services2.arcgis.com sent something other than the list');
      return j.features.map(({ attributes: a }) => ({ ...nashville(a), city: a.CityName }));
    },
  },
  // Renewed once a day, so it is asked every five hours only. Many ask this city's server, and it often answers that its quota of the
  // minute is used up: then it is asked again a little later, in the same run.
  minneapolis: {
    lat: 44.965,
    lon: -93.268,
    reach: 14,
    tz: 'America/Chicago',
    days: 2,
    every: 5,
    read: async tz => {
      for (const wait of [20, 60, 120, 0]) {
        const j = await get(
          'https://services.arcgis.com/afSMGVsC7QlRK1kZ/arcgis/rest/services/Shots_Fired_Last7Days/FeatureServer/0/query?' +
            new URLSearchParams({
              f: 'json',
              where: '1=1',
              outFields: 'Master_Incident_Number,Problem,Response_Date',
              outSR: 4326,
              resultRecordCount: 1000,
            }),
        );
        if (j.features)
          return j.features.map(({ attributes: a, geometry: g }) => ({
            id: a.Master_Incident_Number,
            what: (a.Problem || '')
              .replace(/ ?\(\w+\)$/, '')
              .replace(/^ShotSpotter Activation/, 'Gunshots picked up by street microphones'),
            when: local(a.Response_Date, tz),
            lat: g?.y,
            lon: g?.x,
          }));
        if (!wait) throw new Error('services.arcgis.com: ' + (j.error?.message || 'not the list'));
        await sleep(wait * 1e3);
      }
    },
  },
  california: {
    lat: 37.2,
    lon: -119.3,
    reach: 680,
    tz: 'America/Los_Angeles',
    known: true,
    read: async tz => highway(await get(CHP, { as: 'text' }), tz),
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
  const { town, read, known, days = 1, ...s } = CALLS[name],
    raw = await read(s.tz),
    had = new Map(older.map(x => [x[1], x])),
    fresh = raw.filter(
      x =>
        x.id && !had.has(x.id) && now - x.when < days * DAY && (known || EVENT.test(x.what)) && (!town || /\w \w/.test(x.where)),
    );
  if (raw.length && !raw.some(x => Number.isFinite(x.when) && x.what)) throw new Error('the list has a new form');
  if (town) {
    const found = await census(
      fresh.map(x => [x.id, findable(x.where), x.city || town[0]]),
      town[1],
    );
    for (const x of fresh) [x.lat, x.lon] = found.get(x.id) || [];
  }
  return [
    ...older,
    ...tidy({ id: name, kind: 'live', exact: true, apart: true, ...s }, fresh, s, s.reach).rows.map(x => [
      name,
      x.id.slice(name.length + 1),
      new Date(x.when).toISOString().slice(0, 16) + 'Z',
      x.what,
      r(x.lat),
      r(x.lon),
      x.where,
    ]),
  ].filter(x => now - Date.parse(x[2]) < days * DAY);
}

/* ---- crimes with an address and without a position ---- */
export const REPORT_DAYS = 30; // how long they are kept here
const AGAIN = 12; // days that are read anew every time, because reports are added and changed for a while
const socrata = async (host, id, select, time, from, where = '') => {
  const rows = await get(
    `https://${host}/resource/${id}.json?` +
      new URLSearchParams({ $select: select, $where: `${time}>='${from}'${where}`, $order: `${time} DESC`, $limit: 9000 }),
  );
  if (!Array.isArray(rows)) throw new Error(`${host} sent something other than the list`);
  return rows;
};
/* "980100 LIPOA PL" is house 98-100 on Oahu, where the first two digits are the district. */
const oahu = t => {
  const [, area, n, street] = /^(\d\d)(\d{4})(?: BLOCK)? (.+)$/.exec(t) || [];
  return area
    ? { find: `${area}-${+n || 50} ${street}`, where: `${street}, block ${area}-${String(+n).padStart(3, '0')}` }
    : { where: t };
};
/* "GRAND THEFT (…)/487(A)", "BATTERY:SPOUSE/EX SPOUSE/DATE/ETC | 243(E)(1)": the words without the number of the law. */
const RICHMOND = [
  [/\s*\|.*$|\s+664\/.*$/, ''],
  [/\s*\/\s*\d[\w. ]*(\(\w+\))*\s*$/, ''],
  [/ ?-? ?(FEL|MISD)$/, ''],
  [/^[\d.]+$/, ''],
  [/^BATTERY:SPOUSE.*/, 'DOMESTIC BATTERY'],
  [/^INFLICT CORPORAL INJURY ON SPOUSE.*/, 'DOMESTIC VIOLENCE, SOMEBODY HURT'],
  [/^ADW WITH FORCE.*/, 'ASSAULT WITH FORCE THAT CAN INJURE BADLY'],
  [/^ASSAULT W\/DEADLY WEAPON:NOT F\/ARM/, 'ASSAULT WITH A DEADLY WEAPON, NO FIREARM'],
  [/^ATT (187|MURDER)( - (OW|OTHER WEAPON))?/, 'ATTEMPTED MURDER'],
  [/^THREATEN CRIME W INTENT.*/, 'CRIMINAL THREATS'],
  [/^ROBBERY\/ESTES/, 'ROBBERY BY A SHOPLIFTER'],
  [/^PRMT DSCHRG.*/, 'LETTING SOMEBODY SHOOT FROM A VEHICLE'],
  [/^(FELON\/ADDICT|CONVICTED PERSON).*FIREARM/, 'FIREARM HELD BY SOMEBODY WHO MAY NOT'],
  [/^PROHIBITED PERSON OWN.*/, 'AMMUNITION HELD BY SOMEBODY WHO MAY NOT'],
  [/^(ORAL COP|SODOMY|SEXUAL PENET|LEWD OR LASC).*(CHILD|MINOR|UNDER 1\d).*/, 'SEXUAL OFFENCE AGAINST A CHILD'],
  [/^(ORAL COP|SODOMY|SEXUAL PENET).*/, 'SEXUAL ASSAULT'],
  [/^RAPE\b.*/, 'RAPE'],
  [/^SEXUAL BATT\b.*/, 'SEXUAL BATTERY'],
  [/^TAKE VEHICLE W\/?(O|ITHOUT) OWNER.*/, 'VEHICLE THEFT'],
  [/^VEHICLE RECOVERY/, 'STOLEN CAR FOUND'],
  [/^PETYTHFT.*/, 'PETTY THEFT'],
  [/^OBTAIN CREDIT.*/, 'IDENTITY THEFT'],
  [/^ATTEMPT TO COMMIT 496.*/, 'ATTEMPT TO HANDLE STOLEN PROPERTY'],
  [/^SHO ON VEH.*/, 'FALSE PAPERS OR PLATES ON A VEHICLE'],
  [/^OBSTRUCT\/RESIST.*/, 'OBSTRUCTING OR RESISTING AN OFFICER'],
  [/^DISREGARD SAFETY:EVADE.*/, 'EVADING THE POLICE RECKLESSLY'],
  [/^POSS\/? (CONT|CNTL|CONTROLLED) SUBS?\b/, 'POSSESSION OF A CONTROLLED SUBSTANCE'],
  [/^PROB(ATION)? VIOL.*/, 'PROBATION VIOLATION'],
  [/^VIOLATION PAROLE.*/, 'PAROLE VIOLATION'],
  [/^VIOLATION (OF )?CUSTODY DE.*/, 'VIOLATION OF A CUSTODY ORDER'],
  [/^DIS(ORD)? CONDUCT/, 'DISORDERLY CONDUCT'],
  [/^MENTAL$/, 'MENTAL HEALTH'],
  // of people once sentenced for a sexual offence: tidy.js leaves that out
  [/^FAIL(URE)? TO REG.*/, 'SEX OFFENDER REGISTRATION'],
  [/^LYNCHING.*/, 'TAKING SOMEBODY OUT OF THE HANDS OF THE POLICE'],
  [/^MISC INFORMATION/, 'INFORMATION'],
  [/ BY FALSE PRETENSES \[OVER \$400\]/, ' BY FALSE PRETENSES'],
  [/:.*$/, ''],
  [/\s*\((OTHER\/)?NOT SPECIFICALLY CLASSIFIED\)|\/NOT SPECIFICALLY CLASSIFIED/, ''],
  [/\/ETC\b\.?/g, ''],
];
export const lawless = text => RICHMOND.reduce((t, [from, to]) => t.replace(from, to), (text || '').trim());

/* name: its middle, reach in km, clock, state, and read(tz, from): the reports since that day as { id, what, when, where } and, where they are
   known, case, city, zip and find (the address in the form in which it can be looked up). Never a name, of a victim or of an officer. */
export const REPORTS = {
  honolulu: {
    lat: 21.46,
    lon: -157.98,
    reach: 45,
    tz: 'Pacific/Honolulu',
    state: 'HI',
    read: async (tz, from) =>
      (await socrata('data.honolulu.gov', 'vg88-5rn5', 'incidentnum,type,date,blockaddress', 'date', from)).map(x => ({
        id: `${x.incidentnum}/${x.type}`,
        case: x.incidentnum,
        what: x.type,
        when: moment(x.date, tz),
        ...oahu(x.blockaddress || ''),
      })),
  },
  'santa-clara': {
    lat: 37.27,
    lon: -122.0,
    reach: 35,
    tz: 'America/Los_Angeles',
    state: 'CA',
    // the set only says "Santa Clara County"
    towns: ['San Jose', 'Cupertino', 'Saratoga', 'Los Altos'],
    read: async (tz, from) =>
      (
        await socrata(
          'data.sccgov.org',
          'n9u6-aijz',
          'case_number,incident_datetime,incident_type_primary,address_1',
          'incident_datetime',
          from,
        )
      ).map(x => ({
        id: x.case_number,
        what: (x.incident_type_primary || '')
          .replace(/^CO\. VEHICLE/, 'COUNTY VEHICLE')
          .replace(/NON-INJ$/, 'NOBODY HURT')
          .replace(/MINOR INJ$/, 'SOMEBODY HURT')
          .replace(/UNK INJ$/, 'INJURIES UNKNOWN')
          .replace(/^(\w+) WANT$/, 'ARREST WARRANT, $1')
          .replace('HARRASSING', 'HARASSING'),
        when: moment(x.incident_datetime, tz),
        where: x.address_1,
      })),
  },
  providence: {
    lat: 41.824,
    lon: -71.42,
    reach: 12,
    tz: 'America/New_York',
    state: 'RI',
    towns: ['Providence'],
    read: async (tz, from) =>
      (
        await socrata('data.providenceri.gov', 'rz3y-pz8v', 'case_number,offense_desc,arrest_date,location', 'arrest_date', from)
      ).map(x => ({
        id: `${x.case_number}/${x.offense_desc}`,
        case: x.case_number,
        what: (x.offense_desc || '')
          .replace('Tress', 'Tres')
          .replace('\\', ' or ')
          .replace(/^RI Statute/, 'State law'),
        when: moment(x.arrest_date, tz),
        where: x.location,
      })),
  },
  norfolk: {
    lat: 36.89,
    lon: -76.25,
    reach: 14,
    tz: 'America/New_York',
    state: 'VA',
    towns: ['Norfolk'],
    read: async (tz, from) =>
      (
        await socrata('data.norfolk.gov', 'r7bn-2egr', 'inci_id,offense,date_occu,hour_occu,streetno,street', 'date_occu', from)
      ).map(x => ({
        id: x.inci_id,
        what: (x.offense || '')
          .replace(/-LEO$/, ' ON AN OFFICER')
          .replace(/^(OBJECT SEXUAL PENETRATION|FORCIBLE SODOMY)$/, 'SEXUAL ASSAULT')
          .replace(/ \((all others|FELONY|MISD)\)/, ''),
        when: joined(x.date_occu, x.hour_occu, tz),
        where: `${+x.streetno >= 0 ? `${x.streetno} BLOCK ` : ''}${x.street || ''}`,
      })),
  },
  charlottesville: {
    lat: 38.03,
    lon: -78.48,
    reach: 8,
    tz: 'America/New_York',
    state: 'VA',
    towns: ['Charlottesville'],
    read: async (tz, from) => {
      const j = await get(
        'https://gisweb.charlottesville.org/arcgis/rest/services/OpenData_2/MapServer/6/query?' +
          new URLSearchParams({
            f: 'json',
            where: `DateReported>=DATE '${from}'`,
            outFields: 'IncidentID,Offense,BlockNumber,StreetName,DateReported',
            orderByFields: 'DateReported DESC',
            returnGeometry: false,
          }),
      );
      if (!j.features) throw new Error('gisweb.charlottesville.org sent something other than the list');
      return j.features.map(({ attributes: a }) => ({
        id: a.IncidentID,
        what: (a.Offense || '').replace('Shoplifitng', 'Shoplifting'),
        when: a.DateReported,
        where: `${a.BlockNumber ? `${a.BlockNumber} BLOCK ` : ''}${(a.StreetName || '').replace(/,.*/, '')}`,
      }));
    },
  },
  auburn: {
    lat: 47.307,
    lon: -122.228,
    reach: 10,
    tz: 'America/Los_Angeles',
    state: 'WA',
    towns: ['Auburn'],
    exact: true,
    read: async (tz, from) =>
      (
        await socrata('data.auburnwa.gov', '8g4u-7zzy', 'casenumber,offense,reported,address', 'reported', from + 'T00:00:00Z')
      ).map(x => ({
        id: x.casenumber,
        // the kinds are cut off after fifteen letters. Without one nobody knows whether the exact address may be shown.
        what: (x.offense || '')
          .replace(/^Canceled$/i, '')
          .replace(/^Person in Distr$/i, 'Person in crisis')
          .replace(/^Impounded Vehic$/i, 'Impounded vehicle')
          .replace(/^Recovered Stole$/i, 'Stolen property found')
          .replace(/^Lost\/Found Prop$/i, 'Lost or found property')
          .replace(/^Disorderly Cond$/i, 'Disorderly conduct')
          .replace(/^Juvenile Proble$/i, 'Juvenile problem')
          .replace(/^[CA]PS$/, 'Protective services')
          .replace(/^Order Violation$/i, 'Violation of a court order'),
        when: Date.parse(x.reported),
        where: (x.address || '').replace(/;/g, ',').replace(/, *AUBURN\b.*$/i, ''),
      })),
  },
  richmond: {
    lat: 37.94,
    lon: -122.35,
    reach: 12,
    tz: 'America/Los_Angeles',
    state: 'CA',
    towns: ['Richmond'],
    read: async (tz, from) =>
      (
        await socrata(
          'www.transparentrichmond.org',
          't3nu-7bbq',
          'reportnumber,offensecode,offensedateutc,streetblock,streetname,city,zipcode',
          'offensedateutc',
          from,
          " and city in('RICHMOND','EL SOBRANTE','SAN PABLO')",
        )
      ).map(x => ({
        id: `${x.reportnumber}/${x.offensecode}`,
        case: x.reportnumber,
        what: lawless(x.offensecode),
        // called UTC, but they follow the day of the city
        when: moment(x.offensedateutc, tz),
        where: x.streetname && `${x.streetblock ? `${x.streetblock} BLOCK ` : ''}${x.streetname}`,
        zip: x.zipcode,
      })),
  },
};
/**
 * The rows of one publisher: [name, number of the case, time, kind, lat, lon, place, other offences of the same case, if there are any].
 * A case in two places far apart is there twice, as "7" and "7/2". older: the rows of the last copy.
 */
export async function reportRows(name, older, now = Date.now()) {
  const { state, towns = [''], read, ...s } = REPORTS[name],
    since = now - (older.length ? AGAIN : REPORT_DAYS) * DAY,
    raw = await read(s.tz, there(since, s.tz).slice(0, 10)),
    key = (id, where) => `${id}|${where}`,
    spots = new Map(older.map(x => [key(x[1].replace(/\/\d$/, ''), x[6]), [x[4], x[5]]])),
    times = new Map(),
    number = id => (times.set(id, (times.get(id) || 0) + 1), times.get(id) > 1 ? `${id}/${times.get(id)}` : id);
  if (!raw.some(x => x.id && x.what && Number.isFinite(x.when))) throw new Error('nothing in the form that is known came back');
  const usable = raw.filter(x => x.id && x.what && x.when <= now && x.when >= since && /\w \w/.test(x.where || ''));
  for (const x of usable) {
    x.case ||= x.id;
    [x.lat, x.lon] = spots.get(key(x.case, block(x.where).where)) || [];
  }
  // one address is asked for once. Where a street may be in one of several towns, all of them have to agree.
  const wanted = [...new Map(usable.filter(x => x.lat == null).map(x => [x.find || findable(x.where), x])).values()],
    at = new Map();
  for (const town of towns) {
    const known = await census(
      wanted.map((x, i) => [i, x.find || findable(x.where), town, x.zip]),
      state,
    );
    for (const [i, [lat, lon]] of known) {
      const key = wanted[i].find || findable(wanted[i].where),
        other = at.get(key);
      at.set(key, other === undefined ? [lat, lon] : other && km(...other, lat, lon) < 1 ? other : null);
    }
  }
  for (const x of usable) if (x.lat == null) [x.lat, x.lon] = at.get(x.find || findable(x.where)) || [];
  return [
    // what is older than the days that were read anew stays as it was
    ...older.filter(x => Date.parse(x[2]) < since),
    ...tidy({ id: name, kind: 'crime', ...s }, usable, s, s.reach).rows.map(x => [
      name,
      number(x.case),
      new Date(x.when).toISOString().slice(0, 16) + 'Z',
      x.what,
      r(x.lat),
      r(x.lon),
      x.where,
      ...(x.also?.length ? [x.also] : []),
    ]),
  ].filter(x => now - Date.parse(x[2]) < REPORT_DAYS * DAY);
}
