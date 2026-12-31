// Jobs about the internet: cables, blocking, ransomware, control servers, and the directory of other tools.
import { DAY, HOUR, get, plain, r } from '../helpers.mjs';
import { toolbox } from '../toolbox.mjs';

export const internet = {
  cables: {
    group: 'daily',
    every: 7 * DAY,
    source: 'TeleGeography Submarine Cable Map',
    url: 'https://www.submarinecablemap.com/',
    min: 500,
    keep: 0.85,
    async run({ extra }) {
      extra.note = 'Routes are drawn for looks: they show which places a cable joins, not where it lies on the sea floor.';
      const [c, l] = await Promise.all([
        get('https://www.submarinecablemap.com/api/v3/cable/cable-geo.json'),
        get('https://www.submarinecablemap.com/api/v3/landing-point/landing-point-geo.json'),
      ]);
      const by = new Map();
      for (const f of c.features) {
        const k = f.properties.id;
        if (!by.has(k)) by.set(k, { id: k, n: f.properties.name, c: f.properties.color, g: [] });
        by.get(k).g.push(...f.geometry.coordinates.map(a => a.map(p => [r(p[0], 2), r(p[1], 2)])));
      }
      return {
        cables: [...by.values()],
        landings: l.features.map(f => [f.properties.name, r(f.geometry.coordinates[1]), r(f.geometry.coordinates[0])]),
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
        .filter(x => x[0] && !/^(company|victim|client|customer|organi[sz]ation|target)\s*[#\d-]+$|\*\*/i.test(x[0]))
        .filter(x => !seen.has(x[0] + x[1]) && seen.add(x[0] + x[1]));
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
    async run({ extra }) {
      const { groups, rows, left } = toolbox(
        await get('https://raw.githubusercontent.com/lockfale/OSINT-Framework/master/public/arf.json', { timeout: 60e3 }),
      );
      if (rows.length < 600) throw new Error(`Only ${rows.length} tools were read`);
      extra.note = `${left} entries left out: dead ones, and tools that look up private people.`;
      return { groups, rows };
    },
  },
};
