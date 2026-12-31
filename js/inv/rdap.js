// Which registry keeps the record of a domain or an address. IANA, which hands out the endings and the blocks, publishes the
// lists. Asking the registry itself is faster and surer than rdap.org, which passes a question on and at times never answers.
import { Q } from './ask.js';

/* Endings that IANA's list lacks, although their registry answers web pages. Each was asked about a known name in December 2026.
   IANA's list comes first: a registry that is entered there later is found there. */
const AFILIAS = 'https://rdap.identitydigital.services/rdap/',
  UNLISTED = {
    ...Object.fromEntries('io me ag sh ac lc vc bz gi mn'.split(' ').map(x => [x, AFILIAS])),
    ...Object.fromEntries('us ch li af aw ga ki kn kz mr mz sb so sy td'.split(' ').map(x => [x, `https://rdap.nic.${x}/`])),
    co: 'https://rdap.registry.co/co/',
    ws: 'https://rdap.website.ws/',
  },
  // pages of registries that only answer people
  WHOIS = {
    de: d => 'https://webwhois.denic.de/?lang=en&query=' + Q(d),
    eu: d => 'https://whois.eurid.eu/en/search/?domain=' + Q(d),
    be: d => `https://www.dnsbelgium.be/en/whois/info/${Q(d)}/details`,
    se: d => 'https://internetstiftelsen.se/en/search-domains/?domain=' + Q(d),
    it: () => 'https://web-whois.nic.it/',
    jp: () => 'https://whois.jprs.jp/en/',
    cn: () => 'https://webwhois.cnnic.cn/',
  };
const ending = name => name.toLowerCase().split('.').at(-1);
/** The page where a person can look a domain up: the registry's own, or IANA's page about the ending, which names it. */
export const whoisPage = name =>
  WHOIS[ending(name)]?.(name) || `https://www.iana.org/domains/root/db/${encodeURIComponent(ending(name))}.html`;

/** An address as its bits, "0" and "1", so that a block is a beginning of it. */
export function bits(ip) {
  if (!ip.includes(':'))
    return ip
      .split('.')
      .map(x => (+x).toString(2).padStart(8, '0'))
      .join('');
  // the last part of an IPv6 address can be written like an IPv4 one
  const v4 = /[\d.]*\.[\d.]*$/.exec(ip)?.[0],
    tail = v4 ? bits(v4) : '',
    s = v4 ? ip.slice(0, -v4.length).replace(/([^:]):$/, '$1') : ip,
    [a, b] = s.split('::').map(x => (x ? x.split(':').map(y => parseInt(y, 16).toString(2).padStart(16, '0')) : []));
  return a.join('') + (b ? '0'.repeat(128 - tail.length - 16 * (a.length + b.length)) + b.join('') : '') + tail;
}
/** The https address of the registry with the longest fitting entry, or null when none is listed. services: IANA's list. */
export function registryFor(services, name, type) {
  const me = type === 'domain' ? '.' + name.toLowerCase() : bits(name);
  let best = -1,
    at = null;
  for (const [entries, urls] of services)
    for (const e of entries) {
      let fits, size;
      if (type === 'domain') [fits, size] = [me.endsWith('.' + e.toLowerCase()), e.length];
      else {
        const [block, n] = e.split('/');
        [fits, size] = [me.startsWith(bits(block).slice(0, +n)), +n];
      }
      if (fits && size > best) [best, at] = [size, urls.find(u => u.startsWith('https:')) || ''];
    }
  return at;
}
/**
 * The record of a domain ("domain") or an address ("ip"). Null when the registry has none, undefined when no registry lets a
 * web page ask it about this ending. t: the tools of the lookup.
 */
export async function record(t, type, name) {
  const list = type === 'domain' ? 'dns' : name.includes(':') ? 'ipv6' : 'ipv4';
  let at;
  try {
    const { services } = await t.ask('IANA', `https://data.iana.org/rdap/${list}.json`, { ttl: 864e5, timeout: 4000 });
    at = registryFor(services, name, type);
  } catch (e) {
    if (e.name === 'AbortError') throw e; // stopped by the reader. Anything else: the other way still works
  }
  if (type === 'domain') at ||= UNLISTED[ending(name)] || at;
  if (at === null) return type === 'domain' ? undefined : null; // the list came, and nobody is in it
  return t.or404(
    t.ask('RDAP registry', `${(at || 'https://rdap.org/').replace(/\/?$/, '/')}${type}/${Q(name).replace(/%3A/gi, ':')}`),
  );
}
