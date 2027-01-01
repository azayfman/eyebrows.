// Jobs about companies and people under sanctions, and about who sells to governments.
import { DAY, get, inParts, r } from '../helpers.mjs';
import { joinedLists } from '../parties.mjs';
import { euSanctions, separated, ukSanctions, unSanctions, usSanctions } from '../sanctions.mjs';
import { euContracts, ukContracts } from '../tenders.mjs';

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
  eucontracts: {
    group: 'daily',
    every: DAY,
    source: 'TED, Tenders Electronic Daily (Publications Office of the European Union)',
    url: 'https://ted.europa.eu/',
    min: 3000,
    limit: 10 * 60e3,
    run: euContracts,
  },
  ukcontracts: {
    group: 'daily',
    every: DAY,
    source: 'Contracts Finder (UK Cabinet Office)',
    url: 'https://www.contractsfinder.service.gov.uk/',
    min: 1500,
    limit: 10 * 60e3,
    run: ukContracts,
  },
  sanctions: {
    group: 'daily',
    every: DAY,
    source: 'US Treasury OFAC, UN Security Council, UK Foreign Office and European Commission',
    url: 'https://sanctionslist.ofac.treas.gov/',
    min: 20000,
    limit: 15 * 60e3,
    v: 4, // raise when the shape of the rows or the way they are joined changes, so that a stored older copy is replaced at once
    async run({ prev, extra }) {
      const text = (url, timeout = 90e3) => get(url, { as: 'text', timeout }),
        // never publish half a list as the whole of it
        most = (rows, n) => {
          if (rows.length < n) throw new Error(`only ${rows.length} rows`);
          return rows;
        },
        ofac = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/';
      const parts = await inParts(
        [
          [
            'US',
            async () => {
              // SDN: fully blocked. CONS: the other US lists, with narrower limits. COMMENTS: the rest of remarks too long for the main file.
              const [sdn, alt, more, cons, consAlt, consMore] = await Promise.all(
                ['SDN', 'ALT', 'SDN_COMMENTS', 'CONS_PRIM', 'CONS_ALT', 'CONS_COMMENTS'].map(f => text(`${ofac}${f}.CSV`)),
              );
              return [...most(usSanctions(sdn, alt, more), 12000), ...usSanctions(cons, consAlt, consMore, 'US other')];
            },
          ],
          ['UN', async () => most(unSanctions(await text('https://scsanctions.un.org/resources/xml/en/consolidated.xml')), 500)],
          [
            'UK',
            async () =>
              most(ukSanctions(await text('https://sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.csv', 240e3)), 3000),
          ],
          [
            'EU',
            // the address that the open data portal of the EU gives out for everybody, with the key in it that is the same for all
            async () =>
              most(
                euSanctions(
                  await text(
                    'https://webgate.ec.europa.eu/fsd/fsf/public/files/csvFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw',
                    240e3,
                  ),
                ),
                4000,
              ),
          ],
        ],
        { prev, extra, older: name => separated(prev?.data || [], name) },
      );
      const missing = ['US', 'UN', 'UK', 'EU'].filter((_, i) => !parts[i].length);
      if (missing.length) throw new Error(`no list of ${missing.join(', ')}, and no older copy`);
      return joinedLists(parts.flat());
    },
  },
};
