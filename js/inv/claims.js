import { bare, isHost, regBase, words } from './kinds.js';
// An index of all claims by ransomware gangs, for one question: is this name or website among them?
/* ransomware.live does not want its list published again, so the names are not in the index. It holds a short fingerprint of
   each name, and only somebody who already has a name can find out whether it is there. The data job builds the index and the
   lookup asks it, both with the functions here, so the two always agree on how a name is written. */
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_',
  MARK = 6, // letters of a fingerprint: 36 bits, so two names in 100,000 rarely share one
  WHERE = 3, // letters that say which claim it belongs to
  LINE = MARK + WHERE,
  ROW = 7; // letters of a claim: gang 2, day 3, country 2
const put = (n, k) => {
    let s = '';
    for (; k; k--, n = Math.floor(n / 64)) s = ABC[n % 64] + s;
    return s;
  },
  take = s => [...s].reduce((n, c) => n * 64 + ABC.indexOf(c), 0);
/** Two rounds of multiplying and mixing (cyrb53). It keeps nothing secret, it only has to be short and even. */
function mark(text) {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return put((4294967296 * (2097151 & b) + (a >>> 0)) % 2 ** (6 * MARK), MARK);
}
const hostOf = s =>
    String(s || '')
      .trim()
      .toLowerCase()
      .replace(/^[a-z]+:\/\//, '')
      .replace(/^www\.|[/:?#].*$/g, ''),
  /** The websites a claim is about: its address, and its name where that is one. They can differ: example.co.uk at example.com. */
  sitesOf = (name, site) => [...new Set([site, name].map(hostOf).filter(isHost).map(regBase))],
  /** "siemens-energy.com" -> "siemens energy" */
  spoken = site => words(site.split('.')[0]);
/**
 * What a claim has to be called to fit: { site, name, said }. Many companies go by their web address, and many claims have no
 * other name, so "boeing.com", "www.boeing.com/en" and "Booking.com B.V." are a website and a name. said: the site without its
 * ending, unless that is too short to tell anything.
 */
export function claimKeys(kind, label) {
  const [first, ...rest] = label.trim().split(/,?\s+/),
    host = hostOf(first),
    site = kind !== 'org' ? regBase(label) : isHost(host) && (!rest.length || bare(label) === words(host)) ? regBase(host) : '',
    said = site ? spoken(site) : '';
  return { site, name: kind === 'org' ? bare(label) : '', said: said.length > 3 ? said : '' };
}
/**
 * (name, website of a claim) -> how it fits: 'same' for this very name or website, 'site' for a website called like the company,
 * 'name' for a company called like the website, or ''.
 */
export function claimFits(kind, label) {
  const { site, name, said } = claimKeys(kind, label);
  return (title, web) => {
    const l = sitesOf(title, web),
      n = isHost(hostOf(title)) ? '' : bare(title);
    if ((site && l.includes(site)) || (name && n === name)) return 'same';
    if (said && n === said) return 'name';
    return name && l.some(s => [name, said].includes(spoken(s))) ? 'site' : '';
  };
}
/** How a name goes on after its first words: "siemens energy global" -> ["siemens", "siemens energy"]. */
const starts = s => {
  const w = s.split(' ');
  return [1, 2, 3].filter(n => n < w.length).map(n => w.slice(0, n).join(' '));
};
const MANY = 25; // so many names begin with "city" or "first national" that it tells nothing
/** list: [{ name, site, gang, day: '2026-12-31', land: 'US' }] -> the index */
export function packClaims(list) {
  const gangs = [...new Set(list.map(x => x.gang))].sort(),
    sorted = [...list].sort((a, b) => b.day.localeCompare(a.day)),
    keys = new Map(),
    add = (k, i) => (keys.get(k) || keys.set(k, new Set()).get(k)).add(i);
  sorted.forEach((x, i) => {
    const sites = sitesOf(x.name, x.site),
      name = isHost(hostOf(x.name)) ? '' : bare(x.name);
    if (name) add('n:' + name, i);
    for (const s of sites) {
      add('s:' + s, i);
      add('h:' + spoken(s), i);
    }
    for (const p of [name, ...sites.map(spoken)].flatMap(starts)) if (p.length > 3) add('p:' + p, i);
  });
  return {
    total: sorted.length,
    from: sorted.at(-1)?.day,
    gangs,
    rows: sorted
      .map(
        x =>
          put(gangs.indexOf(x.gang), 2) +
          put(Math.floor(Date.parse(x.day) / 864e5), 3) +
          (/^[A-Z]{2}$/.test(x.land) ? x.land : '--'),
      )
      .join(''),
    keys: [...keys]
      .filter(([k, l]) => /^[ns]/.test(k) || l.size <= MANY)
      .flatMap(([k, l]) => [...l].map(i => mark(k) + put(i, WHERE)))
      .sort()
      .join(''),
  };
}
/** The claims under one key, the newest first: [{ gang, day, land }] */
function under(data, key) {
  const m = mark(key),
    at = i => data.keys.slice(i * LINE, i * LINE + MARK),
    out = [];
  let lo = 0,
    hi = data.keys.length / LINE;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (at(mid) < m) lo = mid + 1;
    else hi = mid;
  }
  for (; at(lo) === m; lo++) out.push(take(data.keys.slice(lo * LINE + MARK, (lo + 1) * LINE)));
  return out.sort((a, b) => a - b);
}
/**
 * What the index has for a company ("org") or a website: [{ gang, day, land, how }], the newest first. how: as in claimFits, and
 * 'start' for a name that goes on after these words.
 */
export function findClaims(data, kind, label) {
  const how = new Map(),
    see = (key, h) => under(data, key).forEach(i => how.has(i) || how.set(i, h)),
    { site, name, said } = claimKeys(kind, label);
  if (site) see('s:' + site, 'same');
  if (name) see('n:' + name, 'same');
  if (said) see('n:' + said, 'name');
  // for a company, names that are only alike are worth a look too
  const alike = name ? [name, said].filter(Boolean) : [];
  for (const s of alike) see('h:' + s, 'site');
  for (const s of alike) see('p:' + s, 'start');
  return [...how]
    .sort((a, b) => a[0] - b[0])
    .map(([i, h]) => {
      const r = data.rows.slice(i * ROW, (i + 1) * ROW),
        land = r.slice(5);
      return {
        gang: data.gangs[take(r.slice(0, 2))],
        day: new Date(take(r.slice(2, 5)) * 864e5).toISOString().slice(0, 10),
        land: land === '--' ? '' : land,
        how: h,
      };
    });
}
