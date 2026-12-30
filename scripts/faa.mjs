// Temporary flight limits and airport delays in the United States, from the two public sites of the FAA. For the jobs "nofly" and "delays".
import { csvObjects, get, placed, plain, r, settle, tag } from './helpers.mjs';

/* ---------- no-fly zones ---------- */
const TFR = 'https://tfr.faa.gov/';
/** "39.13N" and "084.66W" as numbers. */
const angle = t => {
  const m = /^\s*([\d.]+)([NSEW])\s*$/.exec(t || '');
  return m ? r(m[1] * (/[SW]/.test(m[2]) ? -1 : 1), 4) : null;
};
const utc = t => (/^\d{4}-\d\d-\d\dT[\d:]+$/.test(t) ? t.slice(0, 16) + 'Z' : '');
/** [number, unit, what it counts from]: FT or FL (hundreds of feet), HEI above the ground, ALT above the sea. */
const height = (x, end) => [+tag(x, 'valDistVer' + end) || 0, tag(x, 'uomDistVer' + end), tag(x, 'codeDistVer' + end)];
/** The areas of one notice: [{ name, low, high, times: [[from, to], ...], ring }]. Empty when the notice draws none. */
export function zoneAreas(xml) {
  return (xml.match(/<TFRAreaGroup>[\s\S]*?<\/TFRAreaGroup>/g) || []).flatMap(x => {
    const ring = [];
    for (const [, la, lo] of (x.match(/<abdMergedArea>[\s\S]*?<\/abdMergedArea>/)?.[0] || '').matchAll(
      /<geoLat>([^<]*)<\/geoLat>\s*<geoLong>([^<]*)<\/geoLong>/g,
    )) {
      const p = [angle(lo), angle(la)],
        had = ring.at(-1);
      if (placed(p[1], p[0]) && !(had && had[0] === p[0] && had[1] === p[1])) ring.push(p);
    }
    if (ring.length < 3) return [];
    if (ring[0].join() !== ring.at(-1).join()) ring.push([...ring[0]]);
    const times = (x.match(/<ScheduleGroup>[\s\S]*?<\/ScheduleGroup>/g) || [])
      .map(s => [utc(tag(s, 'dateEffective')), utc(tag(s, 'dateExpire'))])
      .filter(t => t[0] || t[1]);
    return [{ name: tag(x, 'txtName'), low: height(x, 'Lower'), high: height(x, 'Upper'), times, ring }];
  });
}
/** "NEW ORLEANS, LA, Friday, January 1, 2027 UTC" is the place, followed by days that the notice itself gives better. */
export const zonePlace = t =>
  plain(t)
    .replace(/,?\s*(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,.*$/, '')
    .replace(/[A-Za-z]{3,}/g, w =>
      /^(AFB|AAF|NAS|USA|ZAB)$/.test(w) || !/^([A-Z]+|[a-z]+)$/.test(w) ? w : w[0].toUpperCase() + w.slice(1).toLowerCase(),
    )
    .trim();
/**
 * { rows: [[number, kind, place, from, to, areas], ...], bare: numbers of the notices that draw no area, lost: how many could not be read,
 * read: { number: when the FAA last changed it } }. A notice that has not changed since the last copy is not asked for again.
 */
export async function noFly({ prev }) {
  const list = await get(TFR + 'tfrapi/getTfrList');
  if (!Array.isArray(list) || !list.length) throw new Error('tfr.faa.gov sent something other than its list');
  const had = prev?.data || {},
    old = new Map((had.rows || []).map(x => [x[0], x])),
    rows = [],
    bare = [],
    read = {};
  let lost = 0;
  await Promise.all(
    list.map(async x => {
      const id = x.notam_id;
      if (!/^\d\/\d{4}$/.test(id)) return void lost++;
      const same = had.read?.[id] === x.mod_abs_time;
      if (same && old.has(id)) rows.push(old.get(id));
      else if (same) bare.push(id);
      else {
        const [xml] = await settle([get(`${TFR}download/detail_${id.replace('/', '_')}.xml`, { as: 'text' })]);
        if (!xml) {
          lost++;
          if (old.has(id)) rows.push(old.get(id));
          return;
        }
        const areas = zoneAreas(xml),
          head = xml.replace(/<TfrNot>[\s\S]*/, '');
        if (areas.length)
          rows.push([id, x.type, zonePlace(x.description), utc(tag(head, 'dateEffective')), utc(tag(head, 'dateExpire')), areas]);
        else bare.push(id);
      }
      read[id] = x.mod_abs_time;
    }),
  );
  if (lost > list.length / 3) throw new Error(`tfr.faa.gov did not send ${lost} of ${list.length} notices`);
  return { rows: rows.sort((a, b) => (a[0] < b[0] ? -1 : 1)), bare: bare.sort(), lost, read };
}

/* ---------- airport delays ---------- */
const KIND = [
  [/ground stop/i, 'stop'],
  [/ground delay/i, 'held'],
  [/closure/i, 'closed'],
  [/deic/i, 'ice'],
  [/arrival|departure/i, 'late'],
];
/** The end of a notice says from when to when: "2612301000-2701112200" is 30 December 2026, 10:00 UTC, to 11 January 2027, 22:00. */
const span = t => {
  const m = /(\d{10})-(\d{10})(?:EST)?\s*$/.exec(t),
    at = s => s.replace(/(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/, '20$1-$2-$3T$4:$5Z');
  return m ? [at(m[1]), at(m[2])] : ['', ''];
};
/** [[airport, { k, why, ... }], ...] out of the FAA's list. Slow-downs of whole regions, which name no airport, are left out. */
export function delayRows(xml) {
  const out = [];
  for (const [, block] of xml.matchAll(/<Delay_type>([\s\S]*?)<\/Delay_type>/g)) {
    const k = KIND.find(([re]) => re.test(tag(block, 'Name')))?.[1];
    if (!k) continue;
    // each kind of delay has another name for its entries, but all of them start with the airport
    for (const [, , x] of block.matchAll(/<(\w+)>\s*(<ARPT>[\s\S]*?)<\/\1>/g)) {
      const why = tag(x, 'Reason'),
        code = tag(x, 'ARPT').toUpperCase(),
        d = { k, why };
      if (!/^[A-Z0-9]{3,4}$/.test(code)) continue;
      if (k === 'closed') {
        [d.from, d.to] = span(why);
        // most of these only keep some aircraft away: "CLSD TO NON SKED TRANSIENT GA ACFT", "CLSD EXC ..."
        if (/\bCLSD\s+(TO|EXC)\b/.test(why)) d.k = 'part';
        d.why = why.replace(/^!\S+\s+\S+\s+\S+\s+/, '').replace(/\s*\d{10}-\d{10}\s*(EST)?\s*$/, '');
      } else if (k === 'late') {
        d.k = /Type="Departure"/.test(x) ? 'out' : 'in';
        d.time = [tag(x, 'Min'), tag(x, 'Max')].filter(Boolean).join(' to ');
        d.trend = tag(x, 'Trend');
      } else if (k === 'held') Object.assign(d, { time: tag(x, 'Avg'), most: tag(x, 'Max') });
      else if (k === 'stop') d.until = tag(x, 'End_Time');
      out.push([code, d]);
    }
  }
  return out;
}
/**
 * { rows: [[code, name, lat, lon, [delays]], ...], unplaced: codes, places }. airports: the rows of the job "airports". The few airports that
 * are not among them are looked up once in the full list and then remembered in `places`.
 */
export async function delays({ prev, airports }) {
  const xml = await get('https://nasstatus.faa.gov/api/airport-status-information', { as: 'text' });
  if (!/<AIRPORT_STATUS_INFORMATION>/.test(xml)) throw new Error('nasstatus.faa.gov sent something other than its list');
  const by = new Map();
  for (const [code, d] of delayRows(xml)) (by.get(code) || by.set(code, []).get(code)).push(d);
  const known = Object.fromEntries(airports.filter(a => a[3]).map(a => [a[3], [a[0], a[1], a[2]]])),
    places = { ...prev?.data?.places },
    missing = () => [...by.keys()].filter(c => !known[c] && !(c in places));
  if (missing().length) {
    const [all] = await settle([get('https://davidmegginson.github.io/ourairports-data/airports.csv', { as: 'text' })]);
    if (all) {
      const want = new Set(missing());
      for (const x of csvObjects(all))
        for (const c of [x.iata_code, x.local_code])
          if (want.has(c) && /^(US|PR|VI|GU|AS|MP)$/.test(x.iso_country) && !places[c])
            places[c] = [x.name, r(x.latitude_deg), r(x.longitude_deg)];
      for (const c of missing()) places[c] = null; // looked for and not found
    }
  }
  const rows = [],
    unplaced = [];
  for (const [code, l] of by) {
    const p = known[code] || places[code];
    if (p && placed(p[1], p[2])) rows.push([code, ...p, l]);
    else unplaced.push(code);
  }
  return { rows, unplaced, places };
}
