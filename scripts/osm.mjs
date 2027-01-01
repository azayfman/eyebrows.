// OpenStreetMap for whole-world questions, through Postpass: a public service of Geofabrik that holds the whole map, minutes old, in
// a database that is asked in SQL. It answers in seconds what the public Overpass servers are mostly too busy for.
// Its rules (https://postpass.geofabrik.de/): one question at a time, few of them, keep the answers, use the indexes, say who asks.
// Indexed are `tags @> '{"key":"value"}'` and `tags ? 'key'`, but not `tags->>'key' = 'value'`, which reads the whole world.
import { get, r } from './helpers.mjs';

const BASE = 'https://postpass.geofabrik.de/api/interpreter';
/** A text as SQL wants it. */
const text = s => `'${String(s).replace(/'/g, "''")}'`;
/** The condition that a tag has this value. */
export const tagged = (k, v) => `tags @> ${text(JSON.stringify({ [k]: v }))}::jsonb`;
/** The condition that one of several tags has this value: lifecycle words in front of a tag, for example. */
export const anyTagged = (keys, v) => '(' + keys.map(k => tagged(k, v)).join(' OR ') + ')';

// one question after the other, whichever jobs they belong to
let before = Promise.resolve();
/** Asks one question. Gives { rows, at }: the rows as objects, and the moment the map was taken from. */
export function askOSM(sql) {
  const mine = before.then(async () => {
    const j = await get(BASE, {
      timeout: 180e3,
      tries: 2,
      first: 20e3,
      method: 'POST',
      body: new URLSearchParams({ data: sql, 'options[geojson]': 'false' }),
    });
    if (!Array.isArray(j?.result)) throw new Error('postpass.geofabrik.de sent something other than a table');
    return { rows: j.result, at: j.postpass_properties?.timestamp || '' };
  });
  before = mine.catch(() => {});
  return mine;
}
/**
 * The objects whose tags fit a condition: { at, list: [{ id, lat, lon, tags }] }. For lines and areas the place is the middle.
 * keys: the tags that are wanted, without it all of them.
 */
export async function findOSM(where, keys) {
  const tags = keys
      ? `(SELECT jsonb_object_agg(key, value) FROM jsonb_each(tags) WHERE key = ANY(ARRAY[${keys.map(text).join(', ')}]))`
      : 'tags',
    { rows, at } = await askOSM(`SELECT osm_id AS id, ST_X(c) AS lon, ST_Y(c) AS lat, tags FROM
      (SELECT osm_id, ST_Centroid(geom) AS c, ${tags} AS tags
        FROM postpass_pointlinepolygon WHERE ${where}) AS found`),
    place = v => (v == null || v === '' ? undefined : r(v, 7));
  return { at, list: rows.map(x => ({ id: +x.id, lat: place(x.lat), lon: place(x.lon), tags: x.tags || {} })) };
}

/** The same for single points, in a shorter answer, for when there are very many. Positions are rounded to a metre. */
export async function pointsOSM(where, keys) {
  const { rows, at } =
    await askOSM(`SELECT osm_id AS i, ROUND(ST_Y(geom) * 100000)::int AS a, ROUND(ST_X(geom) * 100000)::int AS o,
    (SELECT jsonb_object_agg(key, value) FROM jsonb_each(tags) WHERE key = ANY(ARRAY[${keys.map(text).join(', ')}])) AS t
    FROM postpass_point WHERE ${where}`);
  return { at, list: rows.map(x => ({ id: +x.i, lat: x.a / 1e5, lon: x.o / 1e5, tags: x.t || {} })) };
}

// Some things are only a list of other things, a wind farm of its turbines for example: a "site". Postpass knows no place for those.
const SERVERS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];
/** Sites that fit one of several filters of the Overpass API, like findOSM(). A heavy question: for jobs that run about once a month. */
export async function findSites(filters) {
  const data = `[out:json][timeout:170];(${filters.map(x => `rel["type"="site"]${x};`).join('')});out tags center;`,
    faults = [];
  for (const url of SERVERS)
    try {
      const j = await get(url, { timeout: 200e3, tries: 2, first: 20e3, method: 'POST', body: new URLSearchParams({ data }) });
      // an answer that was broken off looks whole except for this remark
      if (!Array.isArray(j?.elements) || /error/i.test(j.remark || '')) throw new Error(new URL(url).host + ' sent only a part');
      return j.elements.map(x => ({ id: x.id, lat: x.center?.lat, lon: x.center?.lon, tags: x.tags || {} }));
    } catch (e) {
      faults.push(e.message);
    }
  throw new Error(faults.join(', '));
}
