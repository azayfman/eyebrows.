// Large public contracts in the European Union and the United Kingdom: who paid whom, and for what. Neither register lets a web page ask
// it directly, so the page searches these two copies. Both are complete for a year, above a sum.
import { cut, get, plain as text, r } from './helpers.mjs';

/* Some are pasted in with signs that take up no room */
const plain = s => text((s || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, ''));
const DAY = 864e5,
  YEAR = 365 * DAY,
  iso = t => new Date(t).toISOString().slice(0, 10),
  ISO2 = { AUT: 'AT', BEL: 'BE', BGR: 'BG', CHE: 'CH', CYP: 'CY', CZE: 'CZ', DEU: 'DE', DNK: 'DK', ESP: 'ES', EST: 'EE', FIN: 'FI', FRA: 'FR', GBR: 'GB', GRC: 'GR', HRV: 'HR', HUN: 'HU', IRL: 'IE', ISL: 'IS', ITA: 'IT', LIE: 'LI', LTU: 'LT', LUX: 'LU', LVA: 'LV', MKD: 'MK', MLT: 'MT', NLD: 'NL', NOR: 'NO', POL: 'PL', PRT: 'PT', ROU: 'RO', SVK: 'SK', SVN: 'SI', SWE: 'SE' }, // prettier-ignore
  /* A town that pays a thousand billion for its software has lost a comma. Nothing that is real comes near this. */
  TOO_MUCH = 1e11;
export const LEAST = { eu: 2e7, uk: 1e6 };

/** The newest first, each notice once, nothing older than a year. Rows: [number, day, amount or null, who pays, who is paid, for what, country]. */
const whole = rows => {
  const from = iso(Date.now() - YEAR);
  return [...new Map(rows.map(x => [x[0], x])).values()]
    .filter(x => x[1] >= from)
    .sort((a, b) => b[1].localeCompare(a[1]) || b[2] - a[2]);
};
/** From which day to ask: of an older copy only the last days are asked again. */
const since = prev =>
  Date.now() - (prev?.data?.rows?.length ? Math.min(YEAR, Date.now() - Date.parse(prev.data.to) + 5 * DAY) : YEAR);

/* ---- TED, the register of the European Union ---- */
/* { pol: ['A', 'A'], eng: ['B'] }: each name once, those in English when there are any */
const names = o => {
  const l = o?.eng || Object.values(o || {})[0] || [];
  return [...new Set(l.map(plain))].filter(Boolean);
};
/* A framework can have hundreds of suppliers. In such long lists many are single people, such as the therapists of a health service: who
   looks like one is counted and not named. */
const person = n => /^\p{Lu}[\p{Ll}'’-]+([ -]\p{Lu}[\p{Ll}'’-]+){1,3}$/u.test(n);
const sellers = l => {
  const firms = l.length > 12 ? l.filter(n => !person(n)) : l;
  let n = 0,
    size = 0;
  while (n < firms.length && n < 12 && (!n || size < 500)) size += firms[n++].length;
  if (!n) return `${l.length} suppliers`;
  return cut(firms.slice(0, n).join('; '), 700) + (n < l.length ? `; and ${l.length - n} more` : '');
};
/* "Poland – Waste collection – Odbiór odpadów": the country has a column of its own */
const subject = t => plain(t?.eng || Object.values(t || {})[0] || '').replace(/^[^–]{3,40} – /, '');
/* The register writes sums in the money of the country. Of two kinds of money the one that is worth less is taken: better too little than too much. */
const euros = (n, rates) => {
  const rate = Math.max(...(n['total-value-cur'] || []).map(c => rates[c] || 0));
  return rate > 0 && n['total-value'] > 0 ? n['total-value'] / rate : null;
};
export async function euContracts({ prev, extra }) {
  const xml = await get('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', { as: 'text' }),
    rates = { EUR: 1, BGN: 1.95583 };
  for (const [, c, n] of xml.matchAll(/currency=['"](\w+)['"] rate=['"]([\d.]+)['"]/g)) rates[c] = +n;
  if (!rates.PLN || !rates.SEK) throw new Error('the European Central Bank sent no exchange rates');
  const paid = ['EUR', 'BGN', 'CHF', 'CZK', 'DKK', 'GBP', 'HUF', 'ISK', 'NOK', 'PLN', 'RON', 'SEK', 'USD']
      .filter(c => rates[c])
      .map(c => `(total-value-cur IN (${c}) AND total-value>=${Math.round(LEAST.eu * rates[c])})`),
    query = `notice-type IN (can-standard can-social) AND publication-date>=${iso(since(prev)).replaceAll('-', '')} AND (${paid.join(' OR ')}) SORT BY publication-date DESC`,
    rows = [];
  for (let next, page = 0; page < 80; page++) {
    const j = await get('https://api.ted.europa.eu/v3/notices/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query,
        fields: ['publication-number', 'publication-date', 'notice-title', 'buyer-name', 'buyer-country', 'winner-name', 'total-value', 'total-value-cur'], // prettier-ignore
        limit: 250,
        onlyLatestVersions: true,
        paginationMode: 'ITERATION',
        ...(next && { iterationNextToken: next }),
      }),
      timeout: 120e3,
    });
    if (!Array.isArray(j.notices)) throw new Error('api.ted.europa.eu sent something other than notices');
    for (const n of j.notices) {
      const sum = euros(n, rates),
        won = names(n['winner-name']);
      if (sum < LEAST.eu * 0.99 || !won.length) continue;
      rows.push([
        n['publication-number'],
        n['publication-date'].slice(0, 10),
        sum > TOO_MUCH ? null : r(sum, -3),
        cut(names(n['buyer-name']).join(', '), 90),
        sellers(won),
        cut(subject(n['notice-title']), 130),
        ISO2[n['buyer-country']?.[0]] || '',
      ]);
    }
    next = j.iterationNextToken;
    if (!next || !j.notices.length) break;
  }
  extra.note =
    'The sums are those the buyers sent in, turned into euros at the rate of the day they were fetched. Some are the most that may be spent, and some have a slip of the comma.';
  return {
    from: iso(Date.now() - YEAR),
    to: iso(Date.now()),
    least: LEAST.eu,
    rows: whole([...(prev?.data?.rows || []), ...rows]),
  };
}

/* ---- Contracts Finder, the register of the United Kingdom ---- */
export async function ukContracts({ prev, extra }) {
  const rows = [],
    end = Date.now() + DAY;
  for (let a = since(prev); a < end; a += 30 * DAY) {
    const j = await get('https://www.contractsfinder.service.gov.uk/api/rest/2/search_notices/json', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        searchCriteria: { types: ['Contract'], statuses: ['Awarded'], publishedFrom: iso(a), publishedTo: iso(Math.min(end, a + 30 * DAY)), valueFrom: LEAST.uk }, // prettier-ignore
        size: 1000,
      }),
      timeout: 120e3,
    });
    if (!Array.isArray(j.noticeList)) throw new Error('www.contractsfinder.service.gov.uk sent something other than notices');
    if (j.hitCount > j.noticeList.length) console.warn(`     ${iso(a)}: ${j.noticeList.length} of ${j.hitCount} notices came`);
    for (const { item: x } of j.noticeList) {
      const sum = x.awardedValue || 0;
      if (sum < LEAST.uk || !x.awardedSupplier || !x.publishedDate) continue;
      rows.push([
        x.id,
        x.publishedDate.slice(0, 10),
        sum > TOO_MUCH ? null : r(sum, 0),
        /^[\da-f]{32}$/.test(x.organisationName || '') ? '' : cut(plain(x.organisationName), 90), // a few stand there as a number
        cut(plain(x.awardedSupplier).replace(/,(?=\S)/g, '; '), 400),
        cut(plain(x.title), 130),
        'GB',
      ]);
    }
  }
  extra.note = 'The sums are those the buyers sent in. Some are the most that may be spent, and some have a slip of the comma.';
  return {
    from: iso(Date.now() - YEAR),
    to: iso(Date.now()),
    least: LEAST.uk,
    rows: whole([...(prev?.data?.rows || []), ...rows]),
  };
}
