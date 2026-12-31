// Jobs about companies and people under sanctions, and about who sells to the US government.
import { DAY, csv, get, plain, r, tag } from '../helpers.mjs';

/* Sanctions rows: [list, name, type, programme, other names, record number, identifiers, details] */
const blankZ = s => ((s || '').trim() === '-0-' ? '' : (s || '').trim());
/** Pulls the numbers and addresses people search for out of the free-text remarks of the US list. */
export function identifiers(remarks) {
  const out = [],
    add = (re, f) => {
      for (const m of remarks.matchAll(re)) out.push(f(m));
    };
  add(/\bIMO\s*:?\s*(\d{7})\b/gi, m => 'IMO ' + m[1]);
  add(/\bMMSI\)?\s*:?\s*(\d{9})\b/gi, m => 'MMSI ' + m[1]);
  add(/Digital Currency Address\s*-\s*(\w+)\s+([A-Za-z0-9:]{20,})/g, m => `${m[1]} ${m[2]}`);
  add(/Email Address\s+([^\s;,]+@[^\s;,]+)/gi, m => 'Email ' + m[1].replace(/\.$/, '').toLowerCase());
  add(/(?:Website|a\.k\.a\. website)\s+(?:https?:\/\/)?(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})/gi, m => 'Site ' + m[1].toLowerCase());
  add(/Aircraft Tail Number\s+([A-Z0-9-]{3,10})/gi, m => 'Tail ' + m[1].toUpperCase());
  add(/Aircraft Mode S Transponder Code\s+([0-9A-F]{6})/gi, m => 'Mode S ' + m[1].toUpperCase());
  add(/Phone Number\s+([+\d][\d\s().-]{6,20}\d)/gi, m => 'Phone ' + m[1].replace(/\D/g, ''));
  return [...new Set(out)];
}
export function usSanctions(sdn, alt, more = '', list = 'US') {
  const group = (rows, i) => {
    const m = new Map();
    for (const a of rows)
      if (blankZ(a[i])) {
        const k = a[0].trim();
        (m.get(k) || m.set(k, []).get(k)).push(a[i]);
      }
    return m;
  };
  const aka = group(csv(alt), 3),
    rest = group(csv(more), 1); // carries on mid-word from where the main file stops
  return csv(sdn)
    .filter(x => x.length > 5 && blankZ(x[1]))
    .map(x => {
      const id = x[0].trim(),
        remarks = (blankZ(x[11]) && x[11]) + (rest.get(id) || []).join(''),
        call = blankZ(x[5]),
        ids = identifiers(remarks),
        former = [...remarks.matchAll(/\b[afn]\.k\.a\.? '([^']+)'/g)].map(m => m[1]);
      if (call) ids.push('Call sign ' + call);
      const details = remarks
        .split(';')
        .map(t => t.trim())
        .filter(t => /^(DOB|POB|nationality|citizen|Gender)\b/i.test(t))
        .slice(0, 4)
        .join('; ')
        .slice(0, 160);
      return [
        list,
        blankZ(x[1]),
        blankZ(x[2]) || 'entity',
        blankZ(x[3]).replace(/\]\s*\[/g, ', '),
        [...new Set([...(aka.get(id) || []).map(blankZ), ...former])],
        id,
        ids,
        details,
      ];
    });
}
// "GB" would be read as Great Britain
const UN_LISTS = {
  GB: 'Guinea-Bissau',
  DRC: 'DR Congo',
  CAR: 'Central African Republic',
  DPRK: 'North Korea',
  SouthSudan: 'South Sudan',
};
export function unSanctions(xml) {
  const rows = [];
  for (const [re, kind] of [
    [/<INDIVIDUAL>[\s\S]*?<\/INDIVIDUAL>/g, 'individual'],
    [/<ENTITY>[\s\S]*?<\/ENTITY>/g, 'entity'],
  ])
    for (const b of xml.match(re) || []) {
      const name = ['FIRST_NAME', 'SECOND_NAME', 'THIRD_NAME', 'FOURTH_NAME']
        .map(k => tag(b, k))
        .filter(Boolean)
        .join(' ');
      if (!name) continue;
      const born = [...b.matchAll(/<INDIVIDUAL_DATE_OF_BIRTH>([\s\S]*?)<\/INDIVIDUAL_DATE_OF_BIRTH>/g)]
          .map(m => tag(m[1], 'DATE') || tag(m[1], 'YEAR') || tag(m[1], 'FROM_YEAR'))
          .filter(Boolean),
        nat = tag((b.match(/<NATIONALITY>[\s\S]*?<\/NATIONALITY>/) || [''])[0], 'VALUE');
      rows.push([
        'UN',
        name,
        kind,
        UN_LISTS[tag(b, 'UN_LIST_TYPE')] || tag(b, 'UN_LIST_TYPE'),
        [...new Set((b.match(/<ALIAS_NAME>([\s\S]*?)<\/ALIAS_NAME>/g) || []).map(plain).filter(Boolean))],
        tag(b, 'REFERENCE_NUMBER'),
        identifiers(plain(b)),
        [born.length && 'DOB ' + born.slice(0, 3).join(', '), nat && 'nationality ' + nat]
          .filter(Boolean)
          .join('; ')
          .slice(0, 160),
      ]);
    }
  return rows;
}

export const companies = {
  // USAspending may take half a minute for one question, so the page looks a company up in this copy first
  contractors: {
    group: 'daily',
    every: 7 * DAY,
    source: 'USAspending',
    url: 'https://www.usaspending.gov/recipient',
    min: 5000,
    limit: 15 * 60e3,
    async run({ extra }) {
      const end = new Date(),
        start = new Date(end);
      start.setUTCFullYear(end.getUTCFullYear() - 1);
      const iso = d => d.toISOString().slice(0, 10),
        ask = (what, body) =>
          get(`https://api.usaspending.gov/api/v2/${what}/`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
            timeout: 120e3,
          }),
        paid = (by, page, agency) =>
          ask(`search/spending_by_category/${by}`, {
            filters: {
              award_type_codes: ['A', 'B', 'C', 'D'],
              time_period: [{ start_date: iso(start), end_date: iso(end) }],
              ...(agency && { agencies: [{ type: 'awarding', tier: 'toptier', name: agency }] }),
            },
            limit: 100,
            page,
          });
      const seen = new Map(), // registration and level -> row
        pages = await Promise.all(
          Array.from({ length: 10 }, (_, i) =>
            ask('recipient', { award_type: 'contracts', limit: 1000, sort: 'amount', order: 'desc', page: i + 1 }),
          ),
        );
      for (const x of pages.flatMap(p => p.results))
        if (x.name && x.amount > 0 && !seen.has(x.id)) seen.set(x.id, [x.name, x.uei || '', x.recipient_level, r(x.amount, 0)]);
      const rows = [...seen.values()].sort((a, b) => b[3] - a[3]),
        single = new Map(rows.filter(x => x[2] !== 'P' && x[1]).map(x => [x[1], x]));
      // which offices pay: the largest contractors of each office, more of them for the largest offices
      const all = (await paid('awarding_agency', 1)).results.filter(x => x.amount > 1e8).slice(0, 25),
        missed = [];
      await Promise.all(
        all.map(async ({ name, amount }, i) => {
          try {
            const l = await Promise.all(
              Array.from({ length: amount > 1e11 ? 5 : amount > 1e10 ? 2 : 1 }, (_, k) => paid('recipient', k + 1, name)),
            );
            for (const x of l.flatMap(p => p.results)) {
              const row = single.get(x.uei);
              if (row && x.amount > 0) (row[4] ||= []).push([i, r(x.amount, 0)]);
            }
          } catch (e) {
            console.warn(`     ${name}: ${e.message}`);
            missed.push(name);
          }
        }),
      );
      if (missed.length > all.length / 4) throw new Error(`${missed.length} of ${all.length} offices did not answer`);
      if (missed.length) extra.note = `Payments by these offices are missing: ${missed.sort().join(', ')}.`;
      for (const x of rows) x[4]?.sort((a, b) => b[1] - a[1]);
      return { from: iso(start), to: iso(end), offices: all.map(x => x.name), rows };
    },
  },
  sanctions: {
    group: 'daily',
    every: DAY,
    source: 'US Treasury OFAC and UN Security Council',
    url: 'https://sanctionslist.ofac.treas.gov/',
    min: 15000,
    v: 2, // raise when the shape of the rows changes, so that a stored older copy is replaced at once
    async run({ prev, extra }) {
      const base = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/';
      // SDN: fully blocked. CONS: the other US lists, with narrower limits. COMMENTS: the rest of remarks too long for the main file.
      const file = f => get(`${base}${f}.CSV`, { as: 'text', timeout: 90e3 });
      const [sdn, alt, more, cons, consAlt, consMore, un] = await Promise.all([
        ...['SDN', 'ALT', 'SDN_COMMENTS', 'CONS_PRIM', 'CONS_ALT', 'CONS_COMMENTS'].map(file),
        get('https://scsanctions.un.org/resources/xml/en/consolidated.xml', { as: 'text' }).catch(e => {
          console.warn(`     sanctions: the UN list did not load (${e.message})`);
          return '';
        }),
      ]);
      const us = usSanctions(sdn, alt, more);
      if (us.length < 12000) throw new Error(`only ${us.length} rows in the US list`);
      us.push(...usSanctions(cons, consAlt, consMore, 'US other'));
      let unRows = unSanctions(un);
      const now = new Date().toISOString();
      extra.parts = { US: now, UN: now };
      if (unRows.length < 500) {
        // never publish a missing list as an empty one: keep the older copy, with its own date
        unRows = (prev?.data || []).filter(x => x[0] === 'UN');
        if (unRows.length < 500) throw new Error('the UN list did not load and there is no older copy');
        extra.parts.UN = prev.parts?.UN || prev.updated;
        extra.late = ['UN'];
      }
      return [...us, ...unRows];
    },
  },
};
