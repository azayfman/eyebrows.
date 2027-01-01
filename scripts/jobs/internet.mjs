// Jobs about the internet: cables, blocking, ransomware, control servers, and the directory of other tools.
import { DAY, HOUR, get, plain, r, sleep, stopSign } from '../helpers.mjs';
import { packClaims } from '../../js/inv/claims.js';
import { MARKS, toolbox } from '../toolbox.mjs';
import { checkTools } from '../toolcheck.mjs';

/** Gangs that show a claim without the name: "Company #437", "T** G****". */
const HIDDEN = /^(company|victim|client|customer|organi[sz]ation|target)\s*[#\d-]+$|\*\*/i;

export const internet = {
  cables: {
    group: 'daily',
    every: 7 * DAY,
    source: 'TeleGeography Submarine Cable Map',
    url: 'https://www.submarinecablemap.com/',
    min: 500,
    keep: 0.85,
    v: 2,
    limit: 15 * 60e3,
    async run({ prev, extra }) {
      extra.note = 'Routes are drawn for looks: they show which places a cable joins, not where it lies on the sea floor.';
      const [c, l] = await Promise.all([
          get('https://www.submarinecablemap.com/api/v3/cable/cable-geo.json'),
          get('https://www.submarinecablemap.com/api/v3/landing-point/landing-point-geo.json'),
        ]),
        had = new Map((prev?.data.cables || []).map(x => [x.id, x])),
        places = l.features.map(f => f.properties.id),
        by = new Map();
      for (const f of c.features) {
        const k = f.properties.id;
        if (!by.has(k)) by.set(k, { id: k, n: f.properties.name, c: f.properties.color, g: [] });
        by.get(k).g.push(...f.geometry.coordinates.map(a => a.map(p => [r(p[0], 2), r(p[1], 2)])));
      }
      // Each cable has a page of its own with its length, owners and places. All of them are read once, and after that a quarter
      // of them every week, those read longest ago first. The others keep what was read before. t: the day, in days since 1970
      const today = Math.floor(Date.now() / DAY),
        list = [...by.values()],
        seen = x => had.get(x.id)?.t || 0,
        ask = new Set(list.toSorted((a, b) => seen(a) - seen(b)).slice(0, Math.max(list.filter(x => !seen(x)).length, Math.ceil(list.length / 4)))); // prettier-ignore
      let lost = 0;
      const more = async x => {
        const old = had.get(x.id);
        if (ask.has(x) && lost < 20)
          try {
            const d = await get(`https://www.submarinecablemap.com/api/v3/cable/${x.id}.json`, { tries: 2, timeout: 20e3 });
            await sleep(250);
            return {
              km: +String(d.length || '').replace(/[^\d.]/g, '') || 0,
              y: +d.rfs_year || 0,
              ...(d.is_planned && { p: 1 }),
              o: plain(d.owners || ''),
              m: plain(d.suppliers || ''),
              at: (d.landing_points || []).map(p => places.indexOf(p.id)).filter(i => i >= 0),
              t: today,
            };
          } catch (e) {
            if (stopSign()?.aborted) throw e;
            lost++;
          }
        if (!old?.t) return {};
        // the places are numbers in the list of this copy, and the older copy had its own list
        const { km, y, p, o, m, at, t } = old;
        return {
          km,
          y,
          ...(p && { p }),
          o,
          m,
          at: at.map(i => places.indexOf(prev.data.landings[i]?.[3])).filter(i => i >= 0),
          t,
        };
      };
      const cables = [];
      for (const x of list) cables.push({ ...x, ...(await more(x)) });
      if (lost) console.warn(`   cables: ${lost} did not say more`);
      return {
        cables,
        landings: l.features.map(f => [
          f.properties.name,
          r(f.geometry.coordinates[1]),
          r(f.geometry.coordinates[0]),
          f.properties.id,
        ]),
      };
    },
  },
  ooni: {
    group: 'daily',
    every: DAY,
    source: 'OONI',
    url: 'https://explorer.ooni.org/findings',
    min: 30,
    async run({ extra }) {
      const j = await get('https://api.ooni.org/api/v1/incidents/search');
      extra.asOf = j.incidents
        .map(x => (x.start_time || '').slice(0, 10))
        .sort()
        .pop();
      extra.note =
        'Cases that OONI has written up, often weeks after they began, so recent blocking may be missing. A case without an end date may be over.';
      return j.incidents.map(x => ({
        id: x.id,
        t: x.title,
        d: x.short_description,
        s: x.start_time,
        e: x.end_time,
        cc: x.CCs || [],
        tags: x.tags || [],
        themes: x.themes || [],
        slug: x.slug,
      }));
    },
  },
  ransomware: {
    group: 'fast',
    every: HOUR,
    source: 'ransomware.live',
    url: 'https://www.ransomware.live/',
    min: 20,
    async run({ extra }) {
      const a = await get('https://api.ransomware.live/v2/recentvictims'),
        // country endings that really stand for the country, unlike .io or .ai
        ending =
          /\.(ar|at|au|be|br|ca|ch|cl|cn|cz|de|dk|es|fi|fr|gr|hk|hu|id|ie|il|in|it|jp|kr|mx|my|nl|no|nz|pe|ph|pl|pt|ro|se|sg|sk|th|tr|tw|ua|uk|vn|za)$/,
        seen = new Set();
      extra.note = 'What the gangs claim, not proven. Claims that hide the name ("Company #437", "T** G****") are left out.';
      return a
        .map(x => {
          const site = (x.domain || '')
              .trim()
              .toLowerCase()
              .replace(/^https?:\/\//, '')
              .replace(/^www\.|\/.*$/g, ''),
            by = site.match(ending)?.[1],
            guess = by === 'uk' ? 'GB' : by?.toUpperCase(),
            row = [
              plain(x.victim || x.post_title),
              x.group || x.group_name || '',
              x.country || guess || '',
              x.activity || '',
              x.attackdate || x.discovered || '',
              site,
            ];
          if (!x.country && guess) row.push('domain'); // the country is only read off the web address
          return row;
        })
        .filter(x => x[0] && !HIDDEN.test(x[0]))
        .filter(x => !seen.has(x[0] + x[1]) && seen.add(x[0] + x[1]));
    },
  },
  /* All claims since 2013, for the lookup only. The source does not allow its list to be published again, so this is an index of
     fingerprints without a single name in it: see js/inv/claims.js. */
  claims: {
    group: 'daily',
    every: DAY,
    source: 'ransomware.live (index of all claims)',
    url: 'https://www.ransomware.live/',
    min: 30000,
    keep: 0.9,
    async run({ extra }) {
      const a = await get('https://data.ransomware.live/victims.json', { timeout: 120e3 });
      extra.note = 'What the gangs claim, not proven. It says whether a name is among the claims, and holds no names.';
      return packClaims(
        a
          .map(x => ({
            name: plain(x.post_title),
            site: x.website || '',
            gang: x.group_name || '',
            day: String(x.published || x.discovered).slice(0, 10),
            land: x.country || '',
          }))
          .filter(x => x.name && !HIDDEN.test(x.name) && !isNaN(Date.parse(x.day))),
      );
    },
  },
  c2: {
    group: 'fast',
    every: HOUR,
    source: 'abuse.ch Feodo Tracker',
    url: 'https://feodotracker.abuse.ch/',
    min: 0, // a true answer can be an empty list by now: it was down to five entries in December 2026
    async run({ prev, extra }) {
      const a = await get('https://feodotracker.abuse.ch/downloads/ipblocklist.json');
      if (!Array.isArray(a) || (!a.length && prev?.data.length > 10)) throw new Error('feodotracker.abuse.ch sent an empty list');
      const rows = a.map(x => [x.ip_address, x.port, x.status, x.as_name, x.country, x.malware, x.first_seen, x.last_online]);
      extra.asOf =
        rows
          .map(x => String(x[7] || x[6] || '').slice(0, 10))
          .sort()
          .pop() || undefined;
      extra.note =
        'This free list covers five old kinds of botnet and is hardly added to any more. abuse.ch gives its larger lists only to registered users, so most control servers are missing here.';
      return rows;
    },
  },
  wallets: {
    group: 'daily',
    every: 14 * DAY,
    source: 'Ransomwhere (Jack Cable, CC BY 4.0)',
    url: 'https://ransomwhe.re/',
    min: 9000,
    keep: 0.85,
    async run({ extra }) {
      const l = (await get('https://api.ransomwhe.re/export', { timeout: 90e3 })).result,
        // the last letters of an address are enough to tell them apart, and make the file a third smaller
        rows = l.filter(x => x.blockchain === 'bitcoin' && /^\w{25,90}$/.test(x.address)),
        named = f => (/^unlabeled$/i.test(f || '') ? '' : f || ''),
        families = [...new Set(rows.map(x => named(x.family)))].sort(),
        ends = new Map();
      for (const x of rows) {
        const paid = x.transactions || [],
          last = Math.max(0, ...paid.map(p => p.time));
        ends.set(x.address.slice(-12), [
          families.indexOf(named(x.family)),
          ...(paid.length
            ? [
                Math.round(paid.reduce((s, p) => s + (p.amountUSD || 0), 0)),
                paid.length,
                new Date(last * 1e3).toISOString().slice(0, 10),
              ]
            : []),
        ]);
      }
      extra.asOf = rows
        .map(x => x.createdAt || '')
        .reduce((a, b) => (a > b ? a : b), '')
        .slice(0, 10);
      extra.note = 'Reported by victims and researchers. Only Bitcoin.';
      return { families, rows: [...ends].map(([end, x]) => [end, ...x]).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)) };
    },
  },
  tools: {
    group: 'daily',
    every: 30 * DAY,
    source: 'OSINT Framework (MIT licence)',
    url: 'https://osintframework.com/',
    min: 1, // counts the parts; the rows are checked below
    limit: 15 * 60e3, // hundreds of pages are opened, some of them slowly
    async run({ prev, extra }) {
      const { groups, rows, left } = toolbox(
        await get('https://raw.githubusercontent.com/lockfale/OSINT-Framework/master/public/arf.json', { timeout: 60e3 }),
      );
      if (rows.length < 600) throw new Error(`Only ${rows.length} tools were read`);
      const seen = await checkTools(rows.map(x => x[1]));
      // the older copy knows more than a list in which everything that is gone stands again
      if (!seen && prev) throw new Error('so few of the pages answered that the fault must be on this side');
      // address -> the first day on which it gave no answer
      const before = prev?.data.silent || {},
        today = new Date().toISOString().slice(0, 10),
        silent = seen ? Object.fromEntries([...seen.lost, ...seen.silent].map(u => [u, before[u] || today])) : before,
        weeks = u => Date.now() - Date.parse(silent[u]) > 20 * DAY,
        // a site that nobody could find last month and nobody can find now is not coming back
        here = rows.filter(([, u]) => !seen?.gone.has(u) && !(seen?.lost.has(u) && weeks(u)));
      // where nobody can open it that is said at once; a page that gave no answer may only dislike programs, so that is said
      // when it is still silent weeks later
      for (const x of here) if (seen?.lost.has(x[1]) || weeks(x[1])) x[5] |= MARKS.silent;
      // a tool names its subject by the place in the list, and a subject may have lost its last tool
      const used = groups.filter((_, i) => here.some(x => x[3] === i || x[6]?.some(y => y[0] === i))),
        place = groups.map(g => used.indexOf(g));
      for (const x of here) for (const y of [[x, 3], ...(x[6] || []).map(y => [y, 0])]) y[0][y[1]] = place[y[0][y[1]]];
      extra.note = `${left} entries left out that are marked as dead, say nothing about themselves or look up private people${
        seen
          ? `, and ${rows.length - here.length} whose address no longer works`
          : '. The addresses could not be checked this time'
      }.`;
      return { groups: used, rows: here, silent };
    },
  },
};
