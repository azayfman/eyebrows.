// Dangers of the moment from official services that let a web page read them: outlines of US wildfires, US rivers in flood, power cuts.
import { get } from '../core/net.js';
import { day, num, plural, utc, when } from '../core/dom.js';
import { STATES } from '../core/geo.js';
import { area, imperial } from '../core/units.js';
import { LAYERS, live, points } from './layers.js';

const F = (geometry, properties) => ({ type: 'Feature', geometry, properties });
/** "BIG SUR" as "Big Sur". Words that are not all in capitals stay as they are. */
const calm = s => (s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s/(-])[a-z]/g, c => c.toUpperCase()) : s || '');
const tell = l => l.filter(Boolean).join(', ');

/* ---- outlines of wildfires ---- */
const FIRES =
  'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query';
/** Line of the colour key: 0 burning freely or not said, 1 partly held, 2 held all around. */
export const held = pct => (pct >= 100 ? 2 : pct > 0 ? 1 : 0);
export async function wildfires() {
  const fields =
      'poly_IncidentName,poly_GISAcres,poly_DateCurrent,poly_PolygonDateTime,attr_IncidentName,attr_IncidentSize,attr_PercentContained,attr_FireDiscoveryDateTime,attr_FireCause,attr_IncidentShortDescription,attr_POOCounty,attr_POOState,attr_TotalIncidentPersonnel,attr_ICS209ReportDateTime,attr_ModifiedOnDateTime_dt',
    j = await get(`${FIRES}?where=1%3D1&outFields=${fields}&f=geojson&geometryPrecision=4&maxAllowableOffset=0.0005`, {
      src: 'US wildfire outlines (NIFC)',
      ttl: 6e5,
    });
  if (!j.features) throw new Error('The map server of the US fire agencies sent something other than its list');
  const acres = p => p.attr_IncidentSize || p.poly_GISAcres || 0,
    rows = j.features.filter(f => f.geometry).sort((a, b) => acres(b.properties) - acres(a.properties)),
    key = p => LAYERS.usfires.key[held(p.attr_PercentContained)];
  return {
    type: 'areas',
    dots: true,
    n: rows.length,
    fc: { type: 'FeatureCollection', features: rows.map((f, i) => F(f.geometry, { i, color: key(f.properties)[0] })) },
    get: i => {
      const p = rows[i].properties,
        name = calm((p.attr_IncidentName || p.poly_IncidentName || '').trim()),
        size = acres(p) && area(acres(p) * 0.00404686),
        pct = p.attr_PercentContained,
        state = STATES[(p.attr_POOState || '').replace('US-', '')],
        drawn = p.poly_PolygonDateTime || p.poly_DateCurrent,
        told = p.attr_ICS209ReportDateTime || p.attr_ModifiedOnDateTime_dt;
      return {
        title: name ? name.replace(/ fire$/i, '') + ' Fire' : 'Wildfire without a name',
        sub: tell([size, pct == null ? 'how far it is contained is not said' : `${num(pct)}% contained`]),
        kind: 'Wildfire',
        at: told || drawn,
        facts: [
          ['Size', size],
          ['Contained', pct == null ? 'Not said' : `${num(pct)}% of its edge is held by fire lines`],
          ['Found', p.attr_FireDiscoveryDateTime && day(p.attr_FireDiscoveryDateTime)],
          ['Cause', { Human: 'People', Natural: 'Nature, such as lightning' }[p.attr_FireCause] || 'Not known yet'],
          ['Where', tell([p.attr_POOCounty && calm(p.attr_POOCounty) + ' County', state])],
          ['People at work there', p.attr_TotalIncidentPersonnel && num(p.attr_TotalIncidentPersonnel)],
          ['Outline drawn', drawn && day(drawn)],
          ['Last report', told && when(told)],
        ],
        text: 'The outline is everything that has burned, not where it burns now. For what to do, ask the local authorities.',
        links: [['Fires across the US', 'https://data-nifc.opendata.arcgis.com/']],
        send: name && ['phrase', name.replace(/ fire$/i, '') + ' Fire'],
      };
    },
    ...live('US fire agencies (NIFC)', 'https://data-nifc.opendata.arcgis.com/'),
    left: j.features.length - rows.length,
    cut: !!(j.exceededTransferLimit || j.properties?.exceededTransferLimit),
    ...(!rows.length && { text: 'none now' }),
  };
}

/* ---- rivers above the level at which they flood ---- */
const RIVERS = 'https://mapservices.weather.noaa.gov/eventdriven/rest/services/water/riv_gauges/MapServer/0/query';
/* [words, line of the colour key, what it means] */
const STATUS = {
  major: ['Major flooding', 0, 'Many buildings and roads are under water, people may have to leave'],
  moderate: ['Moderate flooding', 1, 'Some buildings and roads near the river are under water'],
  minor: ['Minor flooding', 2, 'Little or no damage, low roads and fields may be under water'],
};
/** A level of a river: in feet where the gauge counts feet. Some count the water that flows by instead. */
export const stage = (v, unit) =>
  v === '' || v == null || !Number.isFinite(+v)
    ? ''
    : unit === 'ft'
      ? imperial()
        ? `${(+v).toFixed(1)} ft`
        : `${(+v * 0.3048).toFixed(2)} m`
      : unit === 'kcfs'
        ? imperial()
          ? `${num(Math.round(+v * 1000))} cubic feet a second`
          : `${num(Math.round(+v * 28.3168))} m³ a second`
        : `${v} ${unit || ''}`.trim();
/* Two lakes in North Dakota that have no outlet carry levels of 0.1, 0.2 and 0.3 feet, far below the water of every day, so that they
   always count as flooded. That is a mark of the service and no level of the lake. */
const LISTED = ['Always listed', 3, 'The weather service has set no real flood level for this water, so that it always counts as major flooding. How high it stands compared with other years is behind the link'], // prettier-ignore
  unset = r => {
    const top = Math.max(...[r.flood, r.moderate, r.major].map(v => +v || 0));
    return r.units === 'ft' && top > 0 && top < 1 && +r.observed > top + 10;
  },
  state = r => (unset(r) ? LISTED : STATUS[r.status]);
/* "O&#039;leno State Park (in NAVD88)": the last part names the zero of its scale */
const place = t =>
  (t || '')
    .replace(/&#0?39;/g, '’')
    .replace(/&amp;/g, '&')
    .replace(/ \(in [A-Z]+ ?\d*\)/, '')
    .trim();
export async function rivers() {
  const j = await get(
    `${RIVERS}?where=${encodeURIComponent("status in ('major','moderate','minor')")}&outFields=gaugelid,status,location,waterbody,state,obstime,url,units,flood,moderate,major,observed,latitude,longitude&returnGeometry=false&f=json`,
    { src: 'US river gauges (NOAA)', ttl: 6e5 },
  );
  if (!j.features) throw new Error('The map server of the US weather service sent something other than its list');
  const rows = j.features.map(f => f.attributes).sort((a, b) => (state(a)?.[1] ?? 9) - (state(b)?.[1] ?? 9)),
    d = points(
      rows,
      r => r.latitude,
      r => r.longitude,
      r => {
        const [what, , means] = state(r) || [r.status],
          at = utc(r.obstime),
          from = v => (+v > 0 && !unset(r) ? stage(v, r.units) : ''), // some gauges have a nought where no level was set
          spot = place(r.location);
        return {
          id: r.gaugelid,
          title: place(r.waterbody) || spot,
          sub: tell([what, spot]),
          kind: what,
          at,
          facts: [
            ['Level of the flood', what],
            ['What that means', means],
            [r.units === 'kcfs' ? 'Water flowing by' : 'Water on the gauge', stage(r.observed, r.units)],
            ['Flooding begins at', from(r.flood)],
            ['Moderate from', r.status !== 'minor' ? '' : from(r.moderate)],
            ['Major from', r.status === 'major' ? '' : from(r.major)],
            ['Measured', when(at)],
            ['Gauge at', tell([spot, STATES[r.state]])],
          ],
          text: 'Measured at the gauge. What the river does elsewhere can differ.',
          links: [['Level over time and forecast', r.url]],
        };
      },
      live('US National Weather Service', 'https://water.noaa.gov/'),
    );
  return {
    ...d,
    nocluster: true,
    colors: d.rows.map(r => LAYERS.rivers.key[state(r)?.[1] ?? 2][0]),
    cut: !!j.exceededTransferLimit,
    ...(!rows.length && { text: 'none now' }),
  };
}

/* ---- power cuts ---- */
/* Each part: { rows: [{ id, lat, lon, homes, planned, run, place, from, until, zone, why, text, url }], left, old } */
const CAL =
  'https://services.arcgis.com/BLN4oKB0N1YSgvY8/arcgis/rest/services/Power_Outages_(View)/FeatureServer/0/query?where=OutageStatus%3D%27Active%27&outFields=IncidentId,UtilityCompany,StartDate,EstimatedRestoreDate,Cause,ImpactedCustomers,County,OutageType&outSR=4326&geometryPrecision=4&f=json';
const COMPANY = {
  PGE: 'Pacific Gas and Electric',
  SCE: 'Southern California Edison',
  SDGE: 'San Diego Gas & Electric',
  SMUD: 'Sacramento Municipal Utility District',
};
/* The notes of the crews and the sentences for customers in plain words. The first that fits counts, so the exact ones stand first. */
const BROKEN = String.raw`\bBR?O?KE?N`,
  NOTE = [
    [/\bTREES?\b|VEGETATION/, 'A tree touched the line'],
    [/WIRE (DOWN|DWN)/, 'A wire came down'],
    [/POLE FIRE/, 'A pole caught fire'],
    [RegExp(`${BROKEN} POLE EQ`), 'Broken equipment on a pole'],
    [RegExp(`${BROKEN} POLE`), 'A broken pole'],
    [RegExp(`${BROKEN} (UG|UNDERGROUND) EQ`), 'Broken equipment under the ground'],
    [/\b(UG|UNDERGROUND)\b.* CABLE/, 'A faulty cable under the ground'],
    [/OVERHEAD .*LINE/, 'A fault in an overhead line'],
    [/^(NG|BAD) CONNECTION/, 'A bad connection'],
    [/FOREIGN OBJECT/, 'A foreign object in the equipment'],
    [/^STORM\b/, 'Storm'],
    [/^WEATHER\b/, 'Bad weather'],
    [/THI?RD PARTY/, 'Caused by somebody outside the power company'],
    [/REPLA?CE (SRVC|SERV)/, 'A line to a house is being replaced'],
    [/REPLA?CE (TXFMR|TRANSF)/, 'A transformer is being replaced'],
    [/PUBLIC SAFETY|UNSAFE CONDITIONS/, 'Switched off for safety, because wind could start a fire'],
    [/EMERG\w* REPAIRS/, 'Urgent repairs'],
    [/LOSS OF SUPPLY/, 'No power came in from another company'],
    [/\b(PLANNED|SCHEDULED|UPGRADING)\b/, 'Planned work'],
    [/PIECE OF OUR ELECTRICAL EQUIPMENT|EQUIPMENT (PROBLEM|FAIL)|DAMAGED EQUIPMENT/, 'Faulty equipment'],
    [/PATROLLING|INVESTIG|ANALYZING|FIND OUT WHAT CAUSED/, 'Being looked into'],
    [/^(UNKNOWN|NOT (YET )?KNOWN)/, 'Not known yet'],
  ],
  SHORT = { BRKN: 'broken', BKN: 'broken', UG: 'underground', OH: 'overhead', EQUIPMNT: 'equipment', DAMGE: 'damaged', DWN: 'down', SRVC: 'service', TXFMR: 'transformer', REPLCE: 'replace', EMERG: 'emergency', MAINT: 'maintenance', VEH: 'vehicle', XARM: 'crossarm' }; // prettier-ignore
/** Why the power is off. A short note that nobody here knows is shown as the company wrote it, and called that. */
export function cutWhy(t) {
  const text = (t || '').trim(),
    loud = text.toUpperCase(),
    known = NOTE.find(([re]) => re.test(loud))?.[1];
  if (known || !text) return known || 'Not said';
  if (text !== loud) return text;
  const words = loud.split(/\s+/).map(w => SHORT[w] || w),
    odd = words.some(
      w => w === w.toUpperCase() && (w.length < 3 ? !/^(A|AT|BY|IN|IS|OF|ON|OR|TO|NO|UP)$/.test(w) : /^[^AEIOUY]+$/.test(w)),
    );
  if (odd) return `${text} (the company’s own short note)`;
  const said = words.join(' ').toLowerCase();
  return said[0].toUpperCase() + said.slice(1);
}
async function california() {
  const j = await get(CAL, { src: 'Power cuts in California (Cal OES)', ttl: 6e5 });
  if (!j.features) throw new Error('no list');
  return {
    rows: j.features.map(({ attributes: a, geometry: g }) => ({
      id: a.IncidentId,
      lat: g?.y,
      lon: g?.x,
      homes: a.ImpactedCustomers,
      planned: a.OutageType === 'Planned',
      run: COMPANY[a.UtilityCompany] || a.UtilityCompany,
      place: tell([a.County && calm(a.County) + ' County', 'California']),
      // work that was announced can carry a start years ahead by mistake
      from: a.StartDate <= Date.now() ? when(a.StartDate) : '',
      until: a.EstimatedRestoreDate > a.StartDate - 1 || a.OutageType === 'Planned' ? when(a.EstimatedRestoreDate) : '',
      why: cutWhy(a.Cause),
      by: ['Power cuts in California', 'https://www.arcgis.com/home/item.html?id=439afad071eb4754903906aff1946719'],
    })),
  };
}
/* Every utility of the US can send its cuts to the laboratory of the energy department; about sixty do. One row is one county of one utility. */
const ODIN =
  'https://openenergyhub.ornl.gov/api/explore/v2.1/catalog/datasets/odin-real-time-outages-county/exports/json?select=communitydescriptor,metersaffected,reportedstarttime,name,county,state,estimatedrestorationtime,cause,centroid';
const STILL = 36e5 * 12; // a list whose newest cut is older than this is no picture of now
export function counties(list, now = Date.now()) {
  const last = list.reduce((m, r) => Math.max(m, Date.parse(r.reportedstarttime) || 0), 0);
  if (!(now - last < STILL)) return { rows: [], old: last };
  const by = new Map();
  for (const r of list) {
    if (r.state === 'California') continue; // the state's own list has these one by one
    const k = r.communitydescriptor + '|' + r.name,
      x = by.get(k) || { r, n: 0, homes: 0, from: Infinity, why: new Set() };
    x.n++;
    x.homes += r.metersaffected || 0;
    x.from = Math.min(x.from, Date.parse(r.reportedstarttime) || Infinity);
    if (r.cause) x.why.add(cutWhy(r.cause));
    by.set(k, x);
  }
  return {
    rows: [...by.values()].map(({ r, n, homes, from, why }) => ({
      id: r.communitydescriptor + r.name,
      lat: r.centroid?.lat,
      lon: r.centroid?.lon,
      homes,
      n,
      run: calm(r.name.replace(/,\s*\d+$/, '')),
      place: tell([r.county && r.county + ' County', r.state]),
      from: Number.isFinite(from) ? when(from) : '',
      why: [...why].slice(0, 3).join('. ') || 'Not said',
      text: 'The dot stands in the middle of the county, not at the place of the cut.',
      by: ['About this collection', 'https://odin.ornl.gov/'],
    })),
  };
}
const UK =
  'https://ukpowernetworks.opendatasoft.com/api/explore/v2.1/catalog/datasets/ukpn-live-faults/records?limit=100&where=restoreddatetime%20is%20null';
/* "2027-01-01T05:27:15.887" is the clock in Britain */
const british = t => (/^20\d\d-/.test(t || '') ? `${day(t.slice(0, 10))}, ${t.slice(11, 16)} British time` : '');
async function england() {
  const j = await get(UK, { src: 'Power cuts in south-east England (UK Power Networks)', ttl: 6e5 });
  if (!j.results) throw new Error('no list');
  const rows = j.results.filter(r => r.powercuttype !== 'Restored' && r.geopoint && r.powercuttype !== 'Multiple');
  return {
    rows: rows.map(r => ({
      id: r.incidentreference,
      lat: r.geopoint.lat,
      lon: r.geopoint.lon,
      homes: r.nocustomeraffected || r.noplannedcustomers || null,
      planned: r.powercuttype === 'Planned',
      run: 'UK Power Networks',
      place: (r.postcodesaffected || '').split(';').slice(0, 6).join(', '),
      from: british(r.creationdatetime),
      until: british(r.estimatedrestorationdate),
      why: cutWhy((r.incidentcategorycustomerfriendlydescription || '').split(/(?<=\.)\s/)[0]),
      by: ['Power cuts of this company', 'https://www.ukpowernetworks.co.uk/power-cut/map'],
    })),
    left: j.results.filter(r => r.powercuttype !== 'Restored').length - rows.length,
  };
}
export const sizeOf = homes => (homes >= 1000 ? 0 : homes >= 100 ? 1 : 2);
export async function powerCuts() {
  const parts = [
      ['California', california()],
      ['the other US states', get(ODIN, { src: 'US power cuts by county (ODIN)', ttl: 9e5 }).then(l => counties(l))],
      ['south-east England', england()],
    ],
    got = await Promise.allSettled(parts.map(p => p[1])),
    ok = got.flatMap(g => (g.status === 'fulfilled' ? g.value : []));
  if (!ok.length) throw got[0].reason;
  const old = ok.find(x => x.old != null),
    lost = parts.filter((_, i) => got[i].status === 'rejected').map(p => p[0]),
    d = points(
      ok.flatMap(x => x.rows).sort((a, b) => (b.homes || 0) - (a.homes || 0)),
      r => r.lat,
      r => r.lon,
      r => ({
        id: r.id,
        title: r.homes ? `Power cut, ${plural(r.homes, 'customer')}` : 'Power cut',
        sub: tell([r.place, r.run]),
        kind: r.planned ? 'Planned power cut' : 'Power cut',
        run: r.run,
        facts: [
          ['Customers without power', r.homes ? num(r.homes) : 'Not said'],
          ['Separate cuts', r.n > 1 && num(r.n)],
          ['Since', r.from],
          ['Expected back', r.until],
          ['Reason', r.why],
          [/^[A-Z]{1,2}\d/.test(r.place) ? 'Postcodes' : 'Where', r.place],
          ['Power company', r.run],
        ],
        text: tell([r.text]) || 'One customer is one electricity meter: a home, a shop or a whole building.',
        links: [r.by],
      }),
      live('California (Cal OES), US energy department (ODIN), UK Power Networks', 'https://odin.ornl.gov/'),
    );
  return {
    ...d,
    nocluster: true,
    size: d.rows.map(r => Math.max(0.05, Math.min(1, Math.log10((r.homes || 0) + 1) / 4 - 0.3))),
    colors: d.rows.map(r => LAYERS.cuts.key[sizeOf(r.homes)][0]),
    left: d.left + ok.reduce((n, x) => n + (x.left || 0), 0),
    part: [
      lost.length && `Did not load: ${lost.join(', ')}`,
      old && `US states other than California are missing: their collection has sent nothing new ${old.old ? 'since ' + day(old.old) : ''}`.trim(), // prettier-ignore
    ]
      .filter(Boolean)
      .join('. '),
    ...(!d.n && { text: 'none now' }),
  };
}
