// How the systems behind the city sites are asked. Every function here gives the ask() of a source; see sources.js for its form.
//
// ask(q) gets the question: { lat, lon, km, days, limit, tz, get, look }, and with question() also since (ms), from and until (dates)
// and box (the square around the circle). It gives raw rows; tidy.js makes them readable and keeps what lies in the circle.
// get(url, as, via) asks for the reports, see get() in core/net.js for the last two. look(url) asks for what hardly ever changes, such as the outline of a police beat.
// q.cut is set when the publisher has more than it sent, q.partly when some of its answers did not arrive, and q.begins (ms) when its list
// begins later than since.
import { day, moment } from './time.js';

const DAY = 864e5;
const around = (lat, lon, km) => {
  const h = km / 111.2,
    w = h / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  return { s: lat - h, n: lat + h, w: lon - w, e: lon + w };
};
/** Works out what the sources need to know. */
export const question = (s, q) => {
  const since = Date.now() - q.days * DAY;
  return {
    look: q.get,
    ...q,
    tz: s.tz,
    since,
    from: day(since - DAY / 2), // some clocks are behind, so half a day more is asked for
    until: day(Date.now() + 2 * DAY),
    box: around(q.lat, q.lon, q.km),
  };
};
const list = v => [v].flat(),
  thisYear = () => new Date().getUTCFullYear();
/** The years that hold the days asked for: this one, and the last one if they begin in it. */
export const years = q => [...new Set([thisYear(), Math.max(thisYear() - 1, new Date(q.since).getUTCFullYear())])];
/** The answers to several questions to one publisher. One that is missing is noted; only when all are does the source fail. */
export async function all(q, asked) {
  const done = await Promise.allSettled(asked),
    lost = done.filter(d => d.status === 'rejected').map(d => d.reason),
    stop = lost.find(e => e.name === 'AbortError') || (lost.length === done.length && lost[0]);
  if (stop) throw stop;
  if (lost.length) q.partly = true;
  return done.flatMap(d => (d.status === 'fulfilled' ? d.value : []));
}
const quoted = l => l.map(v => `'${String(v).replace(/'/g, "''")}'`).join();

/* ---- Socrata: data.cityofchicago.org and many more ---- */
export async function soda(q, host, set, { limit, ...ask }, get = q.get) {
  const rows = await get(
    `https://${host}/resource/${set}.json?` +
      new URLSearchParams(Object.entries({ ...ask, limit }).map(([k, v]) => ['$' + k, v])),
  );
  if (!Array.isArray(rows)) throw new Error('The answer is not a list');
  if (rows.length >= limit) q.cut = true;
  return rows;
}
/**
 * set: the name of the set, or a function that gives a list of them. at: the column with the point, or xy: [latitude, longitude].
 * time: the column with the date. cols: what else is asked for, and nothing more. and: a condition. row: makes a report of a row.
 */
export const socrata =
  (host, set, { at, xy, time, cols, and, row }) =>
  async q => {
    const { box: b } = q,
      place = at
        ? `within_circle(${at},${q.lat},${q.lon},${Math.round(q.km * 1000)})`
        : `${xy[0]} between ${b.s.toFixed(5)} and ${b.n.toFixed(5)} and ${xy[1]} between ${b.w.toFixed(5)} and ${b.e.toFixed(5)}`,
      sets = typeof set === 'string' ? [set] : await set(q),
      rows = await all(
        q,
        sets.map(id =>
          soda(q, host, id, {
            select: [...cols, time, at || xy].flat().join(),
            where: `${place} and ${time}>='${q.from}' and ${time}<'${q.until}'${and ? ` and (${and})` : ''}`,
            order: `${time} DESC`,
            limit: q.limit,
          }),
        ),
      );
    return rows.map(r => {
      const p = at ? r[at] : { latitude: r[xy[0]], longitude: r[xy[1]] };
      return {
        lat: p?.coordinates?.[1] ?? p?.latitude,
        lon: p?.coordinates?.[0] ?? p?.longitude,
        when: moment(r[time], q.tz),
        ...row(r, q.tz),
      };
    });
  };
/** For cities that open a new set every year, "Calls for Service 2026": known ones by their id, later ones looked up by name. */
export const yearly = (host, name, known) => async q => {
  const found = await all(
    q,
    years(q).map(async y => {
      if (known[y]) return known[y];
      const { results } = await q.look(
        'https://api.us.socrata.com/api/catalog/v1?' +
          new URLSearchParams({ domains: host, search_context: host, names: `${name} ${y}`, only: 'datasets' }),
      );
      return results.filter(r => r.resource.name === `${name} ${y}`).map(r => r.resource.id);
    }),
  );
  if (!found.length) throw new Error('Its data set of this year was not found');
  return found;
};

/* ---- ArcGIS, the map system of most other cities ---- */
export const inside = b => ({
  geometry: [b.w, b.s, b.e, b.n].map(v => v.toFixed(5)).join(),
  geometryType: 'esriGeometryEnvelope',
  inSR: 4326,
  spatialRel: 'esriSpatialRelIntersects',
});
/** Reads a layer page by page, as most servers send at most 1,000 or 2,000 rows at once. */
export async function layer(q, url, ask, get = q.get) {
  const rows = [];
  for (let more = true; more;) {
    if (rows.length >= q.limit) {
      q.cut = true;
      break;
    }
    let j;
    try {
      j = await get(
        `${url}/query?` +
          new URLSearchParams({ f: 'json', outSR: 4326, ...ask, ...(rows.length > 0 && { resultOffset: rows.length }) }),
      );
      if (j.error || !j.features) throw new Error(j.error?.message || 'The answer is not a list');
    } catch (e) {
      // a server that cannot turn the page has given its newest rows all the same
      if (!rows.length || e.name === 'AbortError') throw e;
      q.cut = true;
      break;
    }
    rows.push(...j.features);
    more = j.features.length > 0 && (j.exceededTransferLimit || j.properties?.exceededTransferLimit);
  }
  return rows;
}
/** urls: one layer, a list, or a function that finds them. xy: columns with the position, where the layer has no points. Rest: see socrata(). */
export const arcgis =
  (urls, { time, cols, and, xy, row }) =>
  async q => {
    const rows = await all(
      q,
      list(typeof urls === 'function' ? await urls(q) : urls).map(url =>
        layer(q, url, {
          ...inside(q.box),
          outFields: [...cols, time, ...(xy || [])].join(),
          returnGeometry: !xy,
          where: `${time}>=timestamp '${q.from} 00:00:00' AND ${time}<timestamp '${q.until} 00:00:00'${and ? ` AND (${and})` : ''}`,
          orderByFields: `${time} DESC`,
          resultRecordCount: 2000,
        }),
      ),
    );
    return rows.map(({ attributes: a, geometry: g }) => ({
      lat: xy ? a[xy[0]] : g?.y,
      lon: xy ? a[xy[1]] : g?.x,
      when: a[time],
      ...row(a, q.tz),
    }));
  };

/* ---- CKAN: data.boston.gov and others ---- */
export async function ckan(host, action, ask, get) {
  const j = await get(`https://${host}/api/3/action/${action}?` + new URLSearchParams(ask));
  if (!j.success) throw new Error('The source refused the question');
  return j.result;
}
export async function sql(q, host, text) {
  const { records } = await ckan(host, 'datastore_search_sql', { sql: `${text} LIMIT ${q.limit}` }, q.get);
  if (records.length >= q.limit) q.cut = true;
  return records;
}
/** A number between two others, for tables that keep numbers as text. */
export const between = (column, a, b) => `${column} BETWEEN '${a.toFixed(5)}' AND '${b.toFixed(5)}'`;
export const oneOf = (column, l) => `${column} IN (${quoted(l)})`;
/** A long list in several parts, for a question each: some servers refuse a long address (that of Phoenix from about 3,400 characters). */
export const inParts = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n));

/* ---- sets that name an area and give no point: the middle of the area stands in ---- */
/** The middle of a shape, from its rings. */
export function middle(rings) {
  let best,
    size = -1;
  for (const r of rings) {
    let a = 0,
      x = 0,
      y = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
      a += f;
      x += (r[j][0] + r[i][0]) * f;
      y += (r[j][1] + r[i][1]) * f;
    }
    if (Math.abs(a) > size) {
      size = Math.abs(a);
      best = a ? { lon: x / (3 * a), lat: y / (3 * a) } : { lon: r[0][0], lat: r[0][1] };
    }
  }
  return best;
}
/* From the US Census: postcode areas, tracts of some thousand people, or block groups of some hundred homes, near the place. */
async function census(q, path, n = 1) {
  const find = () =>
      layer(
        q,
        `https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/${path}/MapServer/${n}`,
        { ...inside(q.box), where: '1=1', outFields: 'GEOID,INTPTLAT,INTPTLON', returnGeometry: false },
        q.look,
      ),
    // it drops a question now and then
    rows = await find().catch(e => {
      if (e.name === 'AbortError') throw e;
      return find();
    });
  return rows.map(({ attributes: a }) => ({ key: a.GEOID, lat: +a.INTPTLAT, lon: +a.INTPTLON }));
}
export const postcodes = q => census(q, 'PUMA_TAD_TAZ_UGA_ZCTA');
export const blockGroups = q => census(q, 'Tracts_Blocks');
export const tracts = q => census(q, 'Tracts_Blocks', 0);
/** Areas that a city draws itself. field: the column with their name. */
export const shapes = async (q, url, field) =>
  (
    await layer(
      q,
      url,
      { ...inside(q.box), where: '1=1', outFields: field, geometryPrecision: 5, maxAllowableOffset: 0.0005 },
      q.look,
    )
  ).map(({ attributes: a, geometry: g }) => ({ key: String(a[field]).trim(), ...middle(g.rings) }));
/** Puts every row at the middle of its area, and leaves out those of other areas. key(row): the name of the area. */
export const placed = (rows, areas, key) => {
  const at = new Map(areas.map(a => [a.key, a]));
  return rows.filter(r => at.has(key(r))).map(r => ({ ...r, lat: at.get(key(r)).lat, lon: at.get(key(r)).lon }));
};
