// OpenStreetMap for whole-world questions, through QLever: a search engine of the University of Freiburg that holds the complete map,
// usually as it was less than a day ago. It answers in seconds what the public Overpass servers are mostly too busy for.
import { get, r } from './helpers.mjs';

const BASE = 'https://qlever.dev/api/osm-planet',
  KEY = 'https://www.openstreetmap.org/wiki/Key:',
  PREFIXES = `PREFIX osm: <https://www.openstreetmap.org/>
PREFIX meta: <https://www.openstreetmap.org/meta/>
PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX geo: <http://www.opengis.net/ont/geosparql#>
PREFIX geof: <http://www.opengis.net/def/function/geosparql/>
`;
/** A tag's name as the query language wants it: "plant:source" to <https://www.openstreetmap.org/wiki/Key:plant:source>. */
export const key = k => `<${KEY}${k}>`;

/** One cell of the table that comes back: "text", "text"@en, <address>, POINT(1 2) or a number. */
export function cellText(s) {
  const m = s.match(/^"([\s\S]*)"(?:@[\w-]+|\^\^\S+)?$/);
  if (m) return m[1].replace(/\\(.)/g, (all, c) => ({ n: '\n', t: '\t', r: '\r' })[c] ?? c);
  return s.replace(/^<(.*)>$/, '$1');
}
/** Asks one question. Gives the rows as lists of texts, without the line of names. */
export async function askOSM(query) {
  const t = await get(BASE, {
    as: 'text',
    timeout: 120e3,
    method: 'POST',
    headers: { accept: 'text/tab-separated-values', 'content-type': 'application/sparql-query' },
    body: PREFIXES + query,
  });
  if (!t.startsWith('?')) throw new Error('qlever.dev sent something other than a table');
  // an answer that broke off in the middle has no line end
  if (!t.endsWith('\n')) throw new Error('the answer of qlever.dev broke off');
  return t
    .split('\n')
    .slice(1, -1)
    .map(l => l.split('\t').map(cellText));
}
/**
 * The objects that fit a pattern about ?s, with their tags: [{ id, lat, lon, timestamp, tags }]. For areas the place is the middle.
 * keys: the tags that are wanted; without it all of them, and the time of the last change.
 */
export async function findOSM(pattern, keys) {
  const found = new Map(),
    at = s => found.get(s) || found.set(s, { id: +s.replace(/^.*\//, ''), tags: {} }).get(s);
  const places = await askOSM(
    `SELECT DISTINCT ?s (geof:centroid(?g) AS ?c) WHERE { ${pattern} ?s geo:hasGeometry/geo:asWKT ?g }`,
  );
  for (const [s, c] of places) {
    const m = c.match(/^POINT\((\S+) (\S+)\)/);
    if (m) Object.assign(at(s), { lon: r(m[1], 7), lat: r(m[2], 7) });
  }
  const wanted = keys ? `VALUES ?k { ${keys.map(key).join(' ')} }` : '';
  for (const [s, k, v] of await askOSM(`SELECT DISTINCT ?s ?k ?v WHERE { ${pattern} ${wanted} ?s ?k ?v }`))
    if (k.startsWith(KEY)) at(s).tags[k.slice(KEY.length)] = v;
    else if (k.endsWith('/meta/timestamp')) at(s).timestamp = v;
  return [...found.values()];
}
