// Finds US towns by name for lists that give no position. GeoNames has towns, the Census Bureau has townships and counties.
import { placed, r } from './helpers.mjs';

const norm = s =>
  (s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/^(city|town|village|borough|township) of /, '')
    .replace(/\b(st|ste)\.? /g, 'saint ')
    .replace(/\bmt\.? /g, 'mount ')
    .replace(/\bft\.? /g, 'fort ')
    .replace(/[^a-z0-9]/g, '');
const KIND =
  /\s+(city and borough|census area|charter township|consolidated government|township|town|village|borough|city|county|parish|municipality|municipio|plantation|ccd|cdp)$/i;
const bare = s => (s || '').trim().replace(KIND, '');

export function townFinder({ geonames, townships, counties }) {
  const towns = new Map(),
    wards = new Map(),
    shires = new Map();
  for (const l of geonames.split('\n')) {
    const c = l.split('\t'),
      state = c[8] === 'US' ? c[10] : c[8] === 'PR' ? 'PR' : '';
    if (!state) continue;
    const p = { la: r(c[4]), lo: r(c[5]), n: +c[14] || 0 };
    if (!placed(p.la, p.lo)) continue;
    // under its own name and without a "City" at the end, the larger place first
    for (const k of new Set([norm(c[2] || c[1]), norm(bare(c[2] || c[1]))]))
      if (!(towns.get(state + k)?.n >= p.n)) towns.set(state + k, p);
  }
  const census = (text, into) => {
    const [head, ...lines] = text.split('\n').map(l => l.trim().split('|')),
      at = k => head.indexOf(k);
    for (const c of lines) {
      const p = { la: r(c[at('INTPTLAT')]), lo: r(c[at('INTPTLONG')]) },
        k = c[0] + norm(bare(c[at('NAME')]));
      if (!placed(p.la, p.lo)) continue;
      // the same township name in two counties of a state: which one is meant is unknown
      into.set(k, into.has(k) ? null : p);
    }
  };
  census(townships, wards);
  census(counties, shires);
  /** { la, lo, county: true when only the county is known }, or null */
  return (city, county, state, agency = '') => {
    const shire = shires.get(state + norm(bare(county || agency.match(/^(.+? County|.+? Parish)\b/)?.[1])));
    for (const name of [city, bare(city)]) {
      const p = name && (towns.get(state + norm(name)) || wards.get(state + norm(name)));
      if (p) return { la: p.la, lo: p.lo };
    }
    return shire ? { la: shire.la, lo: shire.lo, county: true } : null;
  };
}
