// Lookups: a source that fails is never "nothing found", near matches are never written down as facts, and what counts is exact.
import { packClaims } from '../js/inv/claims.js';
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('lookups'),
  { base, close } = await serve(),
  br = await browser();
let now = {}; // part of an address -> answer, for the lookup that runs now
const asked = [],
  ctx = await context(br, {
    answers: {
      '://': async (url, req) => {
        asked.push(url);
        const k = Object.keys(now).find(k => url.includes(k)),
          v = k && now[k];
        return typeof v === 'function' ? v(url, req) : (v ?? null);
      },
    },
  }),
  file = (id, data, more) =>
    ctx.route(`**/data/${id}.json*`, r =>
      r.fulfill({ json: { updated: '2026-12-29T00:00:00Z', source: 'test', data, ...more } }),
    );
await file('ransomware', [
  ['Acme Ltd', 'gangone', 'GB', '', '2026-12-20T00:00:00Z', 'https://www.acme.example'],
  ['Pineapple Growers', 'gangtwo', 'US', '', '2026-12-10T00:00:00Z', 'pineapple.com'],
]);
const claimed = [
  { name: 'Acme Ltd', site: 'acme.example', gang: 'gangone', day: '2026-12-20', land: 'GB' }, // also in the copy of the newest
  { name: 'Acme', site: '', gang: 'gangold', day: '2023-10-27', land: 'US' },
  { name: 'Acme Energy Global', site: '', gang: 'gangtwo', day: '2024-05-06', land: 'DE' },
  { name: 'acme.com', site: 'acme.com', gang: 'gangthree', day: '2021-01-02', land: '' },
  { name: 'Müller Logistik GmbH', site: 'https://www.mueller-logistik.de/de', gang: 'gangtwo', day: '2022-02-03', land: 'DE' },
  // named by one web address, at another one
  { name: 'fastflanges.co.uk', site: 'flanges.big-holding.com', gang: 'gangfour', day: '2025-09-03', land: 'GB' },
];
await file('claims', packClaims(claimed));
await file('news', [
  { s: 'Daily', k: 'world', t: 'Apple opens a plant', d: '', u: 'https://n.example/1', at: '2026-12-29T10:00:00Z' },
  { s: 'Daily', k: 'world', t: 'Best apple pie', d: '', u: 'https://n.example/2', at: '2026-12-29T09:00:00Z' },
  { s: 'Weekly', k: 'world', t: 'Mali and Malibu', d: 'Bamako', u: 'https://n.example/3', at: '2026-12-28T09:00:00Z' },
  { s: 'Weekly', k: 'world', t: 'Malibu fire', d: '', u: 'https://n.example/4', at: '2026-12-28T08:00:00Z' },
]);
await file('atlas', {
  tech: ['Drones', 'Face Recognition'],
  vendor: ['', 'Axon'],
  rows: [
    [0, 'Springfield Police Department', 'Springfield', 'IL', 39.78, -89.65, 0, 'Has drones.', 'https://a.example/1'],
    [1, 'Springfield Police Department', 'Springfield', 'MA', 42.1, -72.59, 1, 'Has faces.', 'https://a.example/2'],
    [0, 'Paris Police Department', 'Paris', 'TX', 33.66, -95.55, 0, '', 'https://a.example/3'],
  ],
});
await file('contractors', {
  from: '2025-12-29',
  to: '2026-12-29',
  offices: ['Department of Tests', 'Office of Checks'],
  rows: [
    ['ACME LIMITED', 'U0', 'P', 9000],
    [
      'ACME LIMITED',
      'U1',
      'C',
      2000,
      [
        [0, 1500],
        [1, 400],
      ],
    ],
    ['ACME, LTD', 'U2', 'R', 1000, [[1, 900]]],
    ['ACME FOODS', 'U3', 'C', 500],
    ['TINY CORP', 'U4', 'R', 50],
  ],
});
const [coldBTC, oldBTC, badBTC] = [
  'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
  '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
  '1H2Spjde9d6YaoBfJ4LYmFWxDsgmxf92Ln',
];
await ctx.route('**/data/wallets.json*', q => q.abort()); // comes later, see the wallets below
await file('sanctions', [
  ['US', 'EVIL EXCHANGE', 'entity', 'CYBER2', [], '77', ['XBT ' + oldBTC, 'ETH 0x' + 'E'.repeat(40)], ''],
  ['US', 'ZENITH TRADING', 'entity', 'X', [], '78', [], ''],
]);
await file('c2', [
  ['1.2.3.4', 443, 'offline', 'X', 'US', 'Emotet', '2026-01-01 00:00:00', '2026-03-07'],
  ['192.0.2.1', 443, 'online', 'X', 'US', 'QakBot', '2025-12-30 13:56:31', '2026-03-12'],
]);
const { p, errs } = await open(ctx, base, '#/investigate/graph');
await p.waitForSelector('textarea', { timeout: 20000 });
/** Runs one lookup. Gives { facts, items, note, failed } or { error }. */
const run = (id, kind, label, answers = {}, more = {}, how = {}) => {
    now = answers;
    asked.length = 0;
    return p.evaluate(
      async ([id, n, how]) => {
        const { byId } = await import('./js/inv/lookups.js');
        try {
          const L = byId(id),
            r = await L.run(n, how);
          // of several sources each detail and each item names its own
          if (/, /.test(L.src))
            for (const x of [
              ...Object.entries(r.facts || {}).filter(([k, v]) => v != null && v !== '' && !r.from?.[k] && !r.by),
              ...(r.items || []).filter(i => !i.by && !r.by).map(i => [i.label]),
            ])
              (window.unsaid ||= []).push(`${id}: ${x[0]}`);
          return { facts: {}, items: [], note: '', ...r };
        } catch (e) {
          return { error: e.message, items: [], facts: {}, note: '' };
        }
      },
      [id, { kind, label, facts: {}, ...more }, how],
    );
  },
  labels = r => r.items.map(i => i.label).join(' | '),
  daysAgo = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10),
  bad = { status: 503, body: 'no' };

/* ---- nobody waits long for one source ---- */
now = { 'slow.example': () => new Promise(ok => setTimeout(() => ok({ late: true }), 3000)) };
const waits = await p.evaluate(async () => {
  const { tools } = await import('./js/inv/ask.js'),
    t = tools(),
    out = [];
  t.patience = 700;
  for (const n of [1, 2]) {
    const at = performance.now();
    out.push(await t.ask('Slow', 'https://slow.example/' + n, { timeout: 600 }).catch(e => e.message));
    out.push(Math.round(performance.now() - at));
  }
  return out;
});
check(
  'a source gets a limited time, and all requests of a lookup together too',
  waits[0] === 'No answer in time' && waits[1] < 2000 && waits[2] === 'No answer in time' && waits[3] < 600,
  waits,
);

/* ---- a gap is never "nothing found" ---- */
const kev = 'cisagov/kev-data',
  cveBody = {
    cveMetadata: { state: 'PUBLISHED' },
    containers: { cna: { title: 'T', descriptions: [{ lang: 'en', value: 'x' }], affected: [] } },
  };
let r = await run('cve', 'cve', 'CVE-2024-0001', { cveawg: cveBody, 'first.org': { data: [{ epss: '0.5' }] }, [kev]: bad });
check(
  'a silent CISA list is not "not on the list"',
  r.facts['Used in real attacks']?.startsWith('Not known') && r.failed.length === 1,
  r,
);
r = await run('cve', 'cve', 'CVE-2024-0002', { cveawg: { status: 404, body: '{}' }, 'first.org': { data: [] }, [kev]: bad });
check(
  'an unpublished number is told apart from a fault',
  r.note.startsWith('No security flaw with this number') && r.failed.length === 1,
  r,
);
r = await run('cve', 'cve', 'CVE-2024-0007', {
  cveawg: {
    ...cveBody,
    containers: { cna: { descriptions: [{ lang: 'en', value: 'Affected are ' + 'from 7.17.0 before 7.17.4, '.repeat(20) }] } },
  },
  'first.org': { data: [] },
  [kev]: { vulnerabilities: [] },
});
check(
  'a long description is never cut in the middle of a version number',
  /^Affected are (from 7\.17\.0 before 7\.17\.4, ){10,}.* …$/.test(r.facts['In short']) &&
    (r.facts['In short'].match(/\d[\d.]*/g) || []).every(v => v === '7.17.0' || v === '7.17.4'),
  r,
);
const product = (vendor, name, defaultStatus, versions) => ({ vendor, product: name, defaultStatus, versions }),
  weak = (id, affected) =>
    run('cve', 'cve', id, {
      cveawg: { ...cveBody, containers: { cna: { ...cveBody.containers.cna, affected } } },
      'first.org': { data: [] },
      [kev]: { vulnerabilities: [] },
    });
r = await weak('CVE-2024-0003', [
  product('Wall Makers', 'Wall OS', 'unaffected', [
    { status: 'unaffected', version: '9.0.0' },
    { status: 'affected', version: '10.2.0', lessThan: '10.2.9', changes: [{ at: '10.2.9', status: 'unaffected' }] },
  ]),
  product('wall makers', 'Wall Router', undefined, [{ status: 'affected', version: '0', lessThanOrEqual: '4' }]),
  product('Wall Makers', 'Cloud Wall', 'unaffected', [{ status: 'unaffected', version: 'All' }]),
  product('Good People', 'Good Tool', 'unaffected', []),
]);
check(
  'a product that the record clears is never named as affected, and one maker keeps all its products',
  labels(r) === 'Wall Makers' &&
    r.items[0].about.Products === 'Wall OS, Wall Router' &&
    r.facts.Affected === 'Wall OS: 10.2.0 to before 10.2.9; Wall Router: up to 4' &&
    r.facts['Not affected'] === 'Cloud Wall, Good Tool',
  r,
);
r = await weak('CVE-2024-0004', [
  product('Log People', 'Logger', undefined, [
    {
      status: 'affected',
      version: '2.0',
      lessThan: 'core*',
      changes: [
        { at: '2.3.1', status: 'unaffected' },
        { at: '2.4', status: 'affected' },
      ],
    },
  ]),
  product('Hat', 'Hat Linux', 'affected', [{ status: 'unaffected', version: '8.7-2', lessThan: '*' }]),
  product('Old', 'Old Thing', undefined, [{ status: 'affected', version: 'n/a' }]),
  product('Vague', 'Vague Thing', 'unknown', []),
]);
check(
  'versions that were repaired and broke again, and versions that are only told by what repaired them',
  r.facts.Affected === 'Logger: 2.0 to before 2.3.1, 2.4 and later; Hat Linux: before 8.7-2; Old Thing; Vague Thing' &&
    r.items.map(i => i.c).join('') === '3332' &&
    r.items[3].rel === 'may affect product of',
  r,
);
/* every maker fills in the same fields in a way of its own: these are the shapes of Chrome, curl, Jenkins, the Linux kernel,
   NetScaler, PAN-OS, GitHub and Confluence */
const git = (a, b) => ({ status: 'affected', version: a.repeat(40), lessThan: b.repeat(40), versionType: 'git' }),
  fine = (version, lessThan) => ({ status: 'unaffected', version, lessThan }),
  hit = (version, lessThan, more) => ({ status: 'affected', version, lessThan, ...more }),
  versions = async list => {
    const l = (await weak('CVE-2024-' + (1000 + versions.n++), list)).facts.Affected.split('; ');
    return l.map(x => x.replace(/^.*?: /, ''));
  };
versions.n = 0;
const told = await versions([
  product('A', 'Browser', undefined, [hit('138.0.1', '138.0.1')]),
  product('B', 'Fetcher', undefined, [hit('8.4.0', '8.4.0'), fine('7.69.0', '7.69.0')]),
  product('C', 'Builder', 'affected', [fine('0', '1.606'), fine('2.442', '*'), fine('2.426.3', '2.426.*'), fine('2.440.1', '2.440.*')]), // prettier-ignore
  product('D', 'Kernel', 'unaffected', [git('a', 'b'), git('a', 'c')]),
  product('D', 'Kernel', 'affected', [
    { status: 'affected', version: '2.6.26' },
    fine('0', '2.6.26'),
    { status: 'unaffected', version: '5.4.286', lessThanOrEqual: '5.4.*' },
    { status: 'unaffected', version: '4.19.324', lessThanOrEqual: '4.19.*' },
    { status: 'unaffected', version: '6.13', lessThanOrEqual: '*', versionType: 'original_commit_for_fix' },
  ]),
  product('E', 'Only code', 'unaffected', [git('a', 'b')]),
  product('F', 'Gate', undefined, [hit('14.1', '43.56'), hit('13.1', '58.32')]),
]);
check(
  'versions: the same number twice means "before it", what was repaired in between is told, and nobody gets to read code numbers',
  told.join('; ') ===
    'before 138.0.1; 7.69.0 to before 8.4.0; 1.606 to before 2.442 (also repaired in 2.426.3, 2.440.1); ' +
      '2.6.26 to before 6.13 (also repaired in 4.19.324, 5.4.286); change aaaaaaaaaa to before change bbbbbbbbbb; ' +
      '14.1 before build 43.56, 13.1 before build 58.32',
  told,
);
const more = await versions([
  product('G', 'Wall', 'unaffected', [
    hit('10.2.0', '10.2.7-h24', { changes: ['10.2.7-h24', '10.2.13-h3', '10.2.8-h21'].map(at => ({ at, status: 'unaffected' })) }), // prettier-ignore
  ]),
  product('H', 'Library', undefined, ['>= 2.0, < 2.4.1', '< 1.9.3', '= 3.0.0', '<= 0.5'].map(version => ({ status: 'affected', version }))), // prettier-ignore
  product('I', 'Wiki', undefined, [
    ...['>= 8.0.1', '>= 8.0.0'].map(version => ({ status: 'affected', version })),
    { status: 'unaffected', version: '>= 8.3.3' },
  ]),
  product('J', 'Script', undefined, [hit('8.1.*', '8.1.29'), { status: 'affected', version: '7.x' }]),
  product('K', 'Package', 'affected', [fine('0:8.7p1-38', '*')]),
  product('L', 'Suite', 'affected', [{ status: 'unaffected', version: '4.2' }]),
]);
check(
  'versions: several repairs of one series, and the signs that some makers write',
  more.join('; ') ===
    '10.2.0 to before 10.2.13-h3 (also repaired in 10.2.7-h24, 10.2.8-h21); 2.0 to before 2.4.1, before 1.9.3, 3.0.0, up to 0.5; ' +
      '8.0.0 and later (repaired in 8.3.3); 8.1 to before 8.1.29, 7.x; before 8.7p1-38; all (repaired in 4.2)',
  more,
);
/* Microsoft's Office and Windows, Atlassian, Facebook, Samsung, Juniper, F5, Adobe, Ivanti and Citrix */
const upto = (version, lessThanOrEqual) => ({ status: 'affected', version, lessThanOrEqual }),
  since = (version, status = 'affected') => ({ status, version, lessThan: 'unspecified' }),
  until = lessThan => hit('unspecified', lessThan),
  office = await versions([
    product('M', 'Office', undefined, [hit('16.0.1', 'https://aka.ms/OfficeSecurityReleases')]),
    product('M', 'Office 2019', undefined, [hit('19.0.0', '16.0.10417.20095')]),
    product('M', 'Office 2013', undefined, [hit('15.0.0', '5381.1000')]),
    product('M', 'Server', undefined, [hit('10.0.0', 'publication')]),
    product('M', 'Desk', undefined, [hit('10.0.17763.0', '10.0.17763.5458'), hit('10.0.0', '10.0.17763.5458')]),
  ]);
check(
  'versions: where the record gives the address of a page or nothing at all as the end, it is told, and the number of an edition is not taken for a version',
  office.join('; ') ===
    '16.0.1 and later (repaired version: see aka.ms/OfficeSecurityReleases); before 16.0.10417.20095; 15.0.0 before build 5381.1000; ' +
      '10.0.0 and later (repaired version: not named); 10.0.0 to before 10.0.17763.5458',
  office,
);
const halves = await versions([
  product('N', 'Wiki server', undefined, [
    ...[since('next of 1.3.0'), until('7.4.17'), since('7.13.0'), until('7.13.7'), until('7.17.8'), since('7.14.0')],
    ...[since('7.16.0'), since('8.0.0'), upto('unspecified', '8.0.3')],
  ]),
  product('N', 'Chat server', undefined, [until('6.13.23'), since('6.14.0'), until('7.4.11')]),
  product('O', 'Engine', undefined, [since('4.81.0'), since('4.102.2', 'unaffected'), since('5.1.0'), until('4.80.5')]),
  product('O', 'Messenger', undefined, [{ status: 'affected', version: '2.18.293' }, until('2.18.293')]),
  product('P', 'Package', undefined, [since('next of 1.4.0')]),
  product('P', 'Other package', undefined, [since('0')]),
]);
check(
  'versions: a stretch that is given as two entries, its beginning and its end, is told as one',
  halves.join('; ') ===
    'after 1.3.0 to before 7.4.17, 7.13.0 to before 7.13.7, 7.14.0 to before 7.17.8, 8.0.0 to 8.0.3; ' +
      'before 6.13.23, 6.14.0 to before 7.4.11; 4.81.0 to before 4.102.2, 5.1.0 and later, before 4.80.5; before 2.18.293; ' +
      'all after 1.4.0; all',
  halves,
);
const names = await versions([
  product('Q', 'Phones', undefined, [hit('Android 13, 14', 'SMR May-2023 Release 1'), hit('SaaS', '14.0.126')]),
  product('R', 'Router', undefined, [hit('22.3', '22.3R2-S2, 22.3R3-S1'), hit('21.1', '21.1*')]),
  product('S', 'Balancer', undefined, [hit('17.1.0', 'Hotfix-BIGIP-17.1.1.0.2.6-ENG.iso'), hit('16.1.0', '*')]),
  product('T', 'Shop', undefined, [
    ...[upto('unspecified', '2.4.3-p1'), upto('unspecified', 'None'), upto('0', '1.9.1, 1.8.4')],
    hit('9.18.0 and below', '9.18.0 and below'),
  ]),
  product('U', 'Phone office', 'affected', ['12.7.0.1', '12.6.1.1'].map(version => ({ status: 'unaffected', version }))), // prettier-ignore
  product(
    'V',
    'Gate',
    undefined,
    [upto('14.1', '73.32'), upto('13.1', '63.21')].map(v => ({ ...v, versionType: 'patch' })),
  ),
]);
check(
  'versions: editions, several versions in one field, a series without a repair, and ends that are words',
  names.join('; ') ===
    'Android 13, 14 before SMR May-2023 Release 1, SaaS before 14.0.126; 22.3 to before 22.3R3-S1, all 21.1.x (also repaired in 22.3R2-S2); ' +
      '17.1.0 to before hotfix 17.1.1.0.2.6, 16.1.0 to before 17.1.0; up to 2.4.3-p1, up to 1.9.1, up to 1.8.4, up to 9.18.0; ' +
      'all (repaired in 12.6.1.1, 12.7.0.1); 14.1 up to build 73.32, 13.1 up to build 63.21',
  names,
);
r = await run('posts', 'topic', 'zebra', { bsky: bad, 'algolia.com': { hits: [] }, mastodon: [], lemmy: { posts: [] } });
check('posts: a silent site is named', r.failed?.[0]?.site === 'Bluesky' && !r.error, r);
r = await run('posts', 'topic', 'giraffe', {});
check('posts: no answer at all is an error', /None of the sites answered/.test(r.error), r);
r = await run('posts', 'topic', '!!!', {});
check('posts: a search without letters is refused and asks nobody', /letter or digit/.test(r.error) && !asked.length, r);
r = await run('mentions', 'domain', 'gap.example.org', {});
check('mentions: no answer at all is an error', !!r.error, r);
r = await run('dns', 'domain', 'gone.example.org', { 'dns.google': { Status: 3 } });
check('a name that does not exist is told', r.facts['In the DNS']?.startsWith('No'), r);
r = await run('dns', 'domain', 'broken.example.org', { 'dns.google': { Status: 2 } });
check('a name server fault is an error, not an empty answer', /no usable answer/.test(r.error), r);
r = await run('gleif', 'org', 'Zeta Parent', {
  'lei-records?': {
    data: [
      {
        id: 'X',
        attributes: {
          entity: {
            legalName: { name: 'Zeta Parent Ltd' },
            status: 'ACTIVE',
            headquartersAddress: { city: 'Rome', country: 'IT' },
          },
        },
      },
    ],
  },
  'direct-parent': bad,
  'ultimate-parent': { status: 404, body: '{}' },
  'direct-children': { data: [] },
});
check('a parent company that could not be asked for is told', r.failed?.length === 1 && !r.note.includes('not reported'), r);
/* the register writes a part of a country as a code */
const under = (jurisdiction, i) => ({
  id: 'K' + i,
  attributes: {
    entity: {
      legalName: { name: 'Zeta ' + i },
      jurisdiction,
      status: 'ACTIVE',
      headquartersAddress: { city: 'Rome', country: 'IT' },
    },
  },
});
r = await run('gleif', 'org', 'Zeta 0', {
  'lei-records?': { data: [under('US-DE', 0)] },
  'direct-parent': { status: 404, body: '{}' },
  'ultimate-parent': { status: 404, body: '{}' },
  'direct-children': {
    data: ['CA-ON', 'AE-DU', 'GB-SCT', 'KN-N', 'MY-15', 'HK-HK', 'FI', 'AU-NSW'].map((c, i) => under(c, i + 1)),
  },
});
check(
  'the law of a part of a country is written out, in every country that has such parts',
  r.facts['Registered in'] === 'Delaware, United States' &&
    /^Ontario, Canada \| Dubai, United Arab Emirates \| Scotland, United Kingdom \| Nevis, [^|]*Nevis \| Labuan, Malaysia \| Hong Kong[^|(]* \| Finland \| New South Wales, Australia$/.test(
      r.items
        .filter(i => i.rel === 'owns')
        .map(i => i.facts['Registered in'])
        .join(' | '),
    ),
  r,
);

const lei = (id, name, o = {}) => ({
    id,
    attributes: {
      entity: {
        legalName: { name, language: o.lang || 'en' },
        otherNames: o.en ? [{ name: o.en, language: 'en' }] : [],
        status: 'ACTIVE',
        headquartersAddress: { city: 'Rome', country: o.land || 'IT' },
      },
    },
  }),
  alone = { 'direct-parent': { status: 404, body: '{}' }, 'ultimate-parent': { status: 404, body: '{}' }, 'direct-children': { data: [] } }, // prettier-ignore
  /** The register finds names that hold every word of the question. */
  register = l => ({
    ...alone,
    'lei-records?': url => {
      const w = new URL(url).searchParams
        .get('filter[entity.names]')
        .toLowerCase()
        .split(/[\s.]+/);
      return { data: l.filter(x => w.every(y => JSON.stringify(x.attributes.entity).toLowerCase().includes(y))) };
    },
  });
r = await run('gleif', 'org', 'Zeta AG', register([lei('Z1', 'Zeta Aktiengesellschaft', { lang: 'de', land: 'DE' }), lei('Z2', 'Zeta Energy AG')])); // prettier-ignore
check(
  'a legal form written out in the register is the same form',
  r.facts?.LEI === 'Z1' && r.items[0].label === 'Rome, Germany',
  r,
);
r = await run('gleif', 'org', 'Zeta Motor', register([lei('J1', 'ゼータ株式会社', { lang: 'ja', en: 'Zeta Motor Corporation' }), lei('J2', 'Zeta Motor Credit Corp')])); // prettier-ignore
check('a name in another script is found by the English one beside it', r.facts?.LEI === 'J1' && r.facts['Name in English'] === 'Zeta Motor Corporation', r); // prettier-ignore
r = await run('gleif', 'org', 'Theta', {
  ...register([
    lei('A1'.padEnd(18, '0') + '11', 'Theta', { land: 'ZA' }),
    lei('A2'.padEnd(18, '0') + '22', 'Theta Oy', { land: 'FI' }),
  ]),
  wbsearchentities: { search: [{ id: 'Q9', match: { text: 'Theta' } }] },
  wbgetentities: {
    entities: {
      Q9: {
        id: 'Q9',
        labels: { en: { value: 'Theta' } },
        claims: {
          P571: [{ rank: 'normal', mainsnak: { datavalue: { value: { time: '+1900-01-01T00:00:00Z', precision: 9 } } } }],
          P1278: [{ rank: 'normal', mainsnak: { datavalue: { value: 'A2'.padEnd(18, '0') + '22' } } }],
        },
      },
    },
  },
});
check(
  'of several with one name, the number at Wikidata decides',
  /^A2/.test(r.facts?.LEI) && /Wikidata has for Theta/.test(r.note),
  r,
);
r = await run('gleif', 'org', 'Iota', {
  ...register([lei('A1', 'Iota'), lei('A2', 'Iota Oy')]),
  wbsearchentities: { search: [] },
});
check(
  'without that number both are offered',
  labels(r) === 'Iota (Rome, Italy) | Iota Oy (Rome, Italy)' && /2 legal entities/.test(r.note),
  r,
);

/* ---- not asked at all ---- */
r = await run('ipwho', 'ip', 'not an ip', {});
check('a wrong address is refused before asking', /Nothing was asked/.test(r.note) && !asked.length && r.skipped, r);
r = [await run('c2', 'ip', '1.2.3.4'), await run('c2', 'ip', '192.0.2.1')].map(x => x.items[0]?.about);
check(
  'a botnet server that was online on the last day it was seen is not called online now',
  r[0]?.Status === 'Offline' && r[1]?.Status === 'Not known now' && r[1]['Last online'] === '12 Mar 2026',
  r,
);
/* long texts are cut, each language in its own way */
const cuts = await p.evaluate(async () => {
  const { short } = await import('./js/inv/ask.js'),
    zh = '今天天气很好我们一起去公园'.repeat(40),
    link = 'see https://example.org/' + 'a-long-part/'.repeat(30);
  return {
    zh: short(zh).length,
    spaced: short('台湾 新闻 ' + zh).length,
    link: short(link),
    words: short('one word after another '.repeat(20)),
    numbers: ['1234567', '1,234,567', '12.3456'].flatMap(n =>
      [2, 3, 4, 5].map(k => short('好'.repeat(200 - k) + n + zh).slice(200 - k)),
    ),
    whole: short('好'.repeat(195) + '12345' + zh).slice(195),
    fits: short('short enough'),
  };
});
check('a long text without spaces keeps its length when it is cut', cuts.zh > 195 && cuts.spaced > 195, cuts);
check(
  'a long address at the end is cut and not left out',
  cuts.link.length > 195 && cuts.link.startsWith('see https://example.org/a-'),
  cuts,
);
check(
  'English ends after a whole word',
  /(?:one|word|after|another) …$/.test(cuts.words) && cuts.words.length <= 202,
  cuts.words,
);
check('no number is cut in two, a whole one stays', cuts.numbers.every(x => x === ' …') && cuts.whole === '12345 …', cuts);
check('a short text stays as it is', cuts.fits === 'short enough', cuts.fits);
r = await run('tor', 'ip', '192.168.1.5', {});
check('a private address is not sent out', !asked.length && /private/.test(r.note), r);

/* ---- exact ---- */
const relay = (ip, nickname) => ({
  nickname,
  or_addresses: [ip + ':443'],
  flags: ['Running'],
  running: true,
  first_seen: '2026-01-01',
  last_seen: '2026-12-29',
});
r = await run('tor', 'ip', '204.8.96.14', { onionoo: { relays: [relay('204.8.96.141', 'other')] } });
check('Tor: a longer address is not this address', r.note.startsWith('Not a Tor relay') && !r.facts['Tor relay'], r);
r = await run('tor', 'ip', '204.8.96.15', {
  onionoo: { relays: [relay('204.8.96.151', 'other'), relay('204.8.96.15', 'mine')] },
});
check('Tor: the relay itself is found', r.facts['Tor relay'] === 'mine', r);
r = await run('ransom', 'domain', 'apple.com');
check('ransomware: apple.com is not pineapple.com', !r.items.length && /Not among the 6 claims since 2021/.test(r.note), r);
r = await run('ransom', 'org', 'Acme Limited');
check(
  'ransomware: every claim since the beginning, legal form aside, each once, the same name before the similar ones',
  r.items.map(i => `${i.c} ${i.label}`).join(' | ') ===
    '2 Acme Ltd: claimed by gangone, 20 Dec 2026 | 2 Acme Limited: claimed by gangold, 27 Oct 2023 | ' +
      '1 A name that begins with “Acme Limited”: claimed by gangtwo, 6 May 2024 | 1 A website called “acme”: claimed by gangthree, 2 Jan 2021' &&
    /what the gangs say/.test(r.note) &&
    /25 MB/.test(r.deeper) &&
    !asked.length,
  [r, asked],
);
r = await run('ransom', 'org', 'acme.com');
check(
  'ransomware: a company typed as its web address is found by that, and by the name in it',
  r.items.map(i => `${i.c} ${i.label}`).join(' | ') ===
    '2 acme.com: claimed by gangthree, 2 Jan 2021 | 1 Acme Ltd: claimed by gangone, 20 Dec 2026 | ' +
      '1 A name that begins with “acme”: claimed by gangtwo, 6 May 2024 | 1 A company called “acme”: claimed by gangold, 27 Oct 2023',
  r,
);
r = await run('ransom', 'org', 'Pineapple.com, Inc.');
check('ransomware: and so is one that has its web address as its name', r.items[0]?.c === 2 && r.items[0].facts.Gang === 'gangtwo', r); // prettier-ignore
r = await run('ransom', 'domain', 'shop.mueller-logistik.de');
check('ransomware: a website by its registered name', r.items[0]?.c === 2 && r.items[0].facts.Gang === 'gangtwo', r);
for (const [kind, name] of [
  ['domain', 'fastflanges.co.uk'],
  ['org', 'fastflanges.co.uk'],
  ['domain', 'www.flanges.big-holding.com'],
]) {
  r = await run('ransom', kind, name);
  check(`ransomware: a claim under one web address with another one beside it is found by both: ${name}`, r.items[0]?.c === 2 && r.items[0].facts.Gang === 'gangfour', r); // prettier-ignore
}
r = await run('ransom', 'org', 'Acme', { 'data.ransomware.live': [{ post_title: 'Acme Energy', group_name: 'gangfour', published: '2019-03-04T00:00:00Z', description: 'secret', post_url: 'http://x.onion/' }, { post_title: 'Somebody Holding', website: 'https://www.somebody.com/en', group_name: 'gangfive', published: '2020-03-04T00:00:00Z' }] }, {}, { itself: true }); // prettier-ignore
check(
  'ransomware: the source’s own list gives the names, and nothing of what the gangs published',
  labels(r) === 'Acme Energy: claimed by gangfour, 4 Mar 2019' && !/secret|onion/.test(JSON.stringify(r)),
  r,
);
r = await run('ransom', 'org', 'somebody.com', {}, {}, { itself: true });
check('ransomware: in the source’s own list a web address is found too', r.items[0]?.c === 2 && r.items[0].facts.Gang === 'gangfive', r); // prettier-ignore
{
  await ctx.route('**/data/claims.json*', x => x.fulfill({ status: 404 }));
  const { p: other } = await open(ctx, base);
  r = await other.evaluate(async () =>
    (await import('./js/inv/lookups.js')).byId('ransom').run({ kind: 'org', label: 'Nobody Else', facts: {} }, {}),
  );
  await other.close();
}
check('ransomware: without the index it says how far back it looked', /2 newest claims, which go back to 10 Dec 2026/.test(r.note) && r.failed.length === 1, r); // prettier-ignore
r = await run('news', 'org', 'Apple');
check('news: Apple does not find apple pie', labels(r) === 'https://n.example/1' && r.items[0].by === 'Daily', r);
r = await run('news', 'country', 'Mali');
check('news: Mali does not find Malibu', labels(r) === 'https://n.example/3', r);

/* ---- places ---- */
r = await run('atlas', 'place', 'Springfield, IL');
check('police technology looks at the state', r.items.length === 1 && r.items[0].label.endsWith('(IL)'), r);
r = await run('atlas', 'place', 'Springfield, Massachusetts, United States');
check('police technology understands a state written out', r.items.length === 1 && r.items[0].label.endsWith('(MA)'), r);
r = await run('atlas', 'place', 'Paris, France');
check('police technology does not mix up Paris and Paris', !r.items.length && /in France/.test(r.note), r);
r = await run('atlas', 'place', 'Paris', {}, { lat: 48.85, lon: 2.35 });
check('police technology looks at the position', !r.items.length && /in France/.test(r.note), r);
r = await run('atlas', 'place', 'Springfield');
check('police technology asks for the state when several fit', !r.items.length && /Add the state/.test(r.note), r);
r = await run('atlas', 'org', 'Axon');
check('police technology names buyers', r.items[0]?.rel.startsWith('sold face recognition'), r);

/* ---- websites ---- */
const dns = m => url => {
  const u = new URL(url),
    a = m[u.searchParams.get('name') + ' ' + u.searchParams.get('type')];
  return a ? { Status: 0, Answer: a } : { Status: 0 };
};
r = await run('dns', 'domain', 'shop.brand.example', {
  'dns.google': dns({
    'shop.brand.example A': [{ type: 1, data: '1.1.1.1' }],
    'shop.brand.example MX': [{ type: 15, data: '0 .' }],
    '_dmarc.brand.example TXT': [{ type: 16, data: '"v=DMARC1; p=none; sp=reject"' }],
    'shop.brand.example TXT': [{ type: 16, data: '"forms=yes"' }],
  }),
});
check(
  'mail: a refusal of mail and the rule of the parent name are read',
  r.facts['Takes mail'].startsWith('No') &&
    r.facts['Mail forgery rule (DMARC)'] === 'Forgeries are refused (rule of brand.example)' &&
    !r.facts['Services in DNS'] &&
    labels(r) === '1.1.1.1',
  r,
);
r = await run('dns', 'domain', 'brand.example', {
  'dns.google': dns({
    'brand.example A': [{ type: 1, data: '1.1.1.1' }],
    'brand.example TXT': [
      { type: 16, data: '"v=spf1 ip4:1.1.1.1 include:_spf.mailer.com ~include:eu.mailer.com include:spf.brand.example -all"' },
    ],
    'www.brand.example A': [
      { type: 5, data: 'brand.bighost.net.' },
      { type: 1, data: '1.1.1.2' },
    ],
  }),
});
check(
  'who runs the front page and who sends the mail are named once, without the site itself',
  r.items.map(i => `${i.rel} ${i.label}`).join(' | ') ===
    'points to 1.1.1.1 | is run on brand.bighost.net | has mail sent by mailer.com',
  r,
);

/* who is behind a website: answers in the shape that Wikidata documents */
const entry = (id, label, claims, description = '') => ({
    id,
    labels: { en: { value: label } },
    descriptions: { en: { value: description } },
    claims: Object.fromEntries(
      Object.entries(claims).map(([p, l]) => [
        p,
        l.map(v => ({ rank: 'normal', mainsnak: { datavalue: { value: v } }, ...(v.ended && { qualifiers: { P582: [{}] } }) })),
      ]),
    ),
  }),
  behind = (entries, more = {}) => ({
    'list=search': url => {
      behind.asked = new URL(url).searchParams.get('srsearch');
      return { query: { search: Object.keys(entries).map(title => ({ title })) } };
    },
    'action=wbgetentities': url => {
      const ids = new URL(url).searchParams.get('ids').split('|');
      return { entities: Object.fromEntries(ids.map(i => [i, { ...entries, ...more }[i] || { missing: '' }])) };
    },
    'dns.google': { Status: 0, Answer: [{ type: 1, data: '192.0.2.7' }] },
    'ipwho.is': { success: true, city: 'Example City', country: 'Norway', connection: { asn: 1, org: 'Test Hosting AS' } },
  });
r = await run(
  'behind',
  'domain',
  'wiki.example',
  behind(
    {
      Q1: entry(
        'Q1',
        'Example Wiki',
        { P856: ['https://www.wiki.example/'], P127: [{ id: 'Q9', ended: 1 }, { id: 'Q10' }] },
        'free encyclopedia',
      ),
      Q2: entry('Q2', 'Some other page', { P856: ['https://www.wiki.example/about/'], P159: [{ id: 'Q9' }] }),
    },
    { Q9: entry('Q9', 'Old Owner', {}), Q10: entry('Q10', 'Example Foundation', {}) },
  ),
);
check(
  'who is behind a website: what it is, its owner of today, and where it runs',
  r.facts['Behind it'] === 'Example Wiki, free encyclopedia. Run or owned by Example Foundation' &&
    r.facts['Runs at'] === 'Test Hosting AS, about Example City, Norway' &&
    r.items.map(i => `${i.rel} ${i.label} ${i.c}`).join(' | ') ===
      'run or owned by Example Foundation 2 | runs on computers of Test Hosting AS 2',
  r,
);
check(
  'its entry is searched under every way to write the address',
  ['https://www.wiki.example/', 'https://wiki.example', 'http://wiki.example/'].every(u => behind.asked.includes(`P856=${u}`)),
  behind.asked,
);
r = await run(
  'behind',
  'domain',
  'firm.example',
  behind(
    { Q1: entry('Q1', 'Example Firm', { P856: ['http://firm.example'], P159: [{ id: 'Q9' }], P749: [{ id: 'Q9' }] }, 'company') },
    { Q9: entry('Q9', 'Example Group', {}) },
  ),
);
check(
  'a company is the one behind its own site',
  r.facts['Behind it'] === 'Example Firm, company. Owned by Example Group' &&
    r.items[0].rel === 'official website of' &&
    r.items[0].label === 'Example Firm',
  r,
);
r = await run('behind', 'domain', 'small.example', {
  ...behind({}),
  'dns.google': { Status: 0, Answer: [{ type: 1, data: '192.0.2.8' }] },
  'ipwho.is': { success: true, connection: { org: 'Cloudflare, Inc.' } },
});
check(
  'no entry is said, and a service that stands in front of the site is no place',
  !r.facts['Behind it'] && /usual for small sites/.test(r.note) && /hides where this one really is/.test(r.facts['Runs at']),
  r,
);

/* the short answer above the results of a website */
const brief = given =>
  p.evaluate(async given => {
    const { shortAnswer } = await import('./js/inv/brief.js');
    return Object.fromEntries(shortAnswer('domain', 'x.example', id => given[id]).map(([q, a, known]) => [q, { a, known }]));
  }, given);
const regist = (facts, rows = []) => ({ facts, rows: rows.map(([rel, label]) => ({ i: { rel, label } })) }),
  SELLER = ['Registrar (sold the name)', 'Test Registrar Inc.'];
r = await brief({
  behind: {
    facts: [
      ['Behind it', 'Example Wiki, encyclopedia'],
      ['Runs at', 'Test Hosting AS, about Oslo, Norway'],
    ],
    rows: [],
  },
  rdap: regist([['Registered', '13 Jan 2001'], SELLER]),
});
check(
  'the short answer says who, how old and where, and that the seller of the name is not the owner',
  /^Example Wiki, encyclopedia\. Test Registrar Inc\. only sold the name/.test(r['Who is behind it'].a) &&
    /^The name was registered on 13 Jan 2001, \d+ years ago\.$/.test(r['How old it is'].a) &&
    r['Where it runs'].a === 'Test Hosting AS, about Oslo, Norway.',
  r,
);
r = await brief({
  behind: { facts: [], rows: [] },
  rdap: regist([SELLER]),
  wayback: { facts: [['First archived near', '2 Mar 2003']], rows: [] },
});
check(
  'an owner that is not published is said to be so, and the age comes from the Internet Archive then',
  /^The owner is not published\. Test Registrar/.test(r['Who is behind it'].a) &&
    !r['Who is behind it'].known &&
    /At least since 2 Mar 2003/.test(r['How old it is'].a) &&
    /^Not known/.test(r['Where it runs'].a),
  r,
);
r = await brief({ behind: 'waiting', rdap: regist([SELLER]) });
check('nothing is called unpublished while a source is still being asked', /Looking it up/.test(r['Who is behind it'].a), r);
r = await brief({ behind: { facts: [], rows: [] }, rdap: regist([SELLER], [['registered to', 'Example Ltd']]) });
check('a named owner leads', r['Who is behind it'].a === 'The name is registered to Example Ltd.', r);
/* a source that refused is a gap in what is known here, and no answer on the site */
const refused = site => ({ facts: [], rows: [], failed: [{ site, error: 'Too many requests' }] }),
  dead = { facts: [], rows: [], failed: [], how: 'none', error: 'The source did not answer.' };
r = await brief({ behind: refused('Wikidata'), rdap: regist([SELLER]) });
check(
  'with Wikidata refusing, the owner could not be looked up, and is not called unpublished',
  r['Who is behind it'].a ===
    'The owner could not be looked up: Wikidata did not answer. The register of names gives no owner. Test Registrar Inc. only sold the name and is not the owner.' &&
    !r['Who is behind it'].known &&
    /^Not known: no public address/.test(r['Where it runs'].a),
  r,
);
r = await brief({ behind: { facts: [], rows: [] }, rdap: dead, wayback: dead });
check(
  'the same for the register of names and the Internet Archive',
  r['Who is behind it'].a ===
    'The owner could not be looked up: the register of names did not answer. Wikidata gives no owner.' &&
    r['How old it is'].a === 'This could not be looked up: the register of names and the Internet Archive did not answer.',
  r,
);
r = await brief({ behind: refused('ipwho.is'), rdap: dead });
check(
  'and for the place where it runs',
  r['Where it runs'].a === 'This could not be looked up: ipwho.is did not answer.' &&
    !/Wikidata did not/.test(r['Who is behind it'].a),
  r,
);
r = await brief({ behind: refused('Wikidata'), rdap: regist([SELLER], [['registered to', 'Example Ltd']]) });
check('an owner in the register is enough', r['Who is behind it'].a === 'The name is registered to Example Ltd.', r);
r = await brief({ behind: { facts: [], rows: [] }, rdap: regist([['Look it up by hand', 'https://nic.example/']]) });
check(
  'a register that is read by hand only leaves the owner open',
  /^Not known here: .*read by hand\.$/.test(r['Who is behind it'].a),
  r,
);
r = await brief({ behind: { facts: [], rows: [] }, rdap: { ...regist([]), note: 'The register of .example has no record of x.example, so…' } }); // prettier-ignore
check('a name nobody has registered', r['Who is behind it'].a === 'Nobody seems to have registered this name.', r);
// the whole way: the lookup itself with Wikidata refusing
r = await run('behind', 'domain', 'refused.example', {
  ...behind({}),
  'list=search': { status: 429, body: 'Too many requests' },
});
check(
  'the lookup tells which source refused',
  r.failed?.some(f => f.site === 'Wikidata') && !/No entry in Wikidata/.test(r.note),
  r,
);

{
  // the entry is there, and only the names of its owners are refused
  const e = behind({ Q41: entry('Q41', 'Example Firm', { P856: ['https://half.example'], P127: [{ id: 'Q49' }] }, 'company') }),
    names = e['action=wbgetentities'];
  e['action=wbgetentities'] = url => (/ids=Q49\b/.test(url) ? { status: 429, body: 'Too many requests' } : names(url));
  r = await run('behind', 'domain', 'half.example', e);
  check(
    'what is known of the entry is told all the same',
    r.facts['Behind it'] === 'Example Firm, company' && r.failed?.length === 1,
    r,
  );
}

/* small things that said more than their source does */
r = await run('todomain', 'email', 'Info@company.example', {
  'dns.google': { Status: 0, Answer: [{ type: 15, data: '10 mx.company.example.' }] },
});
check(
  'the mailbox of a role gives no username',
  labels(r) === 'company.example' && /stands for a role/.test(r.facts['Shared mailbox']),
  r,
);
r = await run('todomain', 'email', 'j.smith+news@company.example', {
  'dns.google': { Status: 0, Answer: [{ type: 15, data: '10 mx.company.example.' }] },
});
check('the mailbox of a person does', labels(r) === 'company.example | j.smith' && !r.facts['Shared mailbox'], r);
r = await run('mentions', 'domain', 'talked.example', {
  'hn.algolia.com': {
    nbHits: 412,
    hits: Array.from({ length: 30 }, (_, i) => ({
      url: 'https://talked.example/' + i,
      title: 'T' + i,
      objectID: i,
      created_at: '2026-01-02',
    })),
  },
  searchPosts: { posts: [] },
});
check(
  'the number of discussions is the one of the source, not the size of a page',
  /^About 412 discussions found/.test(r.note),
  r.note,
);
/* what a website connects to */
const report = (policy, end = 'https://www.brandsite.org/') => ({
  'observatory-api.mdn': {
    scan: { grade: 'B', response_headers: policy ? { 'content-security-policy': policy } : {} },
    tests: { redirection: { route: ['http://brandsite.org/', end] } },
  },
});
r = await run(
  'permits',
  'domain',
  'brandsite.org',
  report(
    "default-src 'self' https: data:; script-src 'nonce-abc.def' https://*.tags.com:* http://cdn.shop.com/a/b.js wss://live.shop.com; img-src pics.net tags.com; " +
      'connect-src static.brandsite.org s1.store.com s2.store.com s3.store.com s4.store.com; frame-ancestors who.embeds.com; report-uri https://reports.com/x',
  ),
);
check(
  'the list of permitted sources is read: only names, no rules about who may show the page',
  labels(r) === 'tags.com | cdn.shop.com | live.shop.com | pics.net | s1.store.com | static.brandsite.org' &&
    r.items.every(i => i.rel === 'may use' && i.c === 2),
  r,
);
check(
  'what a source is for is told, and numbered names stand for each other',
  r.items[0].about.For === 'programs, pictures' &&
    /^3 more/.test(r.items[4].about.Also) &&
    r.facts['Outside services it may use'] === 'Any site; 9 are named',
  r.items,
);
check('a list that also allows any site says so', /also allows any site at all/.test(r.note) && !/anything/.test(r.note), r.note);
r = await run(
  'permits',
  'domain',
  'manylang.org',
  report(
    "default-src 'self' de.manylang.org en.manylang.org fr.manylang.org it.manylang.org pics.net",
    'https://www.manylang.org/',
  ),
);
check(
  'the site’s own names, such as one for each language, are one row',
  labels(r) === 'pics.net | de.manylang.org' && /^3 more names that belong to manylang\.org/.test(r.items[1].about.Also),
  r.items,
);
for (const [i, rule] of ["default-src 'self' https:", "default-src 'self'; script-src *", 'img-src http://*:* wss:'].entries()) {
  r = await run('permits', 'domain', `open${i}.org`, report(rule));
  check(
    'a list that allows every site is not reported as naming none',
    /allows any site/.test(r.note) && !/names no other/.test(r.note) && /^Any site/.test(r.facts['Outside services it may use']),
    [rule, r],
  );
}
r = await run('permits', 'domain', 'closed.org', report("default-src 'self' data:"));
check('a list with only the site itself names no other', /names no other site/.test(r.note), r);
r = await run('permits', 'domain', 'framed.org', report("frame-ancestors 'self'"));
check('rules about something else are no list of sources', /publishes no list/.test(r.note), r);
r = await run('permits', 'domain', 'second-site.org', report('', 'https://other.example.com/'));
check(
  'a site without such a list says so, and where its address leads is told',
  labels(r) === 'other.example.com' && r.items[0].rel === 'leads to' && /publishes no list/.test(r.note),
  r,
);
r = await run('permits', 'domain', 'gone.example', { 'observatory-api.mdn': { error: 'x', message: 'Site is down' } });
check('a site that cannot be opened is no empty answer', r.error === 'Site is down', r);
const opened = {
  'api.microlink.io': {
    data: {
      url: 'https://www.brandsite.org/en/',
      script: ['https://www.googletagmanager.com/gtm.js', '/own.js', 'data:text/javascript,1'],
      frame: null,
      img: ['https://pics.net/1.png', 'https://pics.net/2.png', 'https://img.brandsite.org/3.png'],
      style: 'https://pics.net/s.css',
      link: ['/about', 'https://x.com/brand', 'https://x.com/brand2', 'mailto:a@brandsite.org', 'https://pics.net/', 'nonsense:'],
    },
  },
};
r = await run('loads', 'domain', 'brandsite.org', opened);
check(
  'what a page loads from and links to: every site once, other companies first',
  r.items.map(i => `${i.rel} ${i.label}`).join(' | ') ===
    'loads from googletagmanager.com | loads from pics.net | loads from img.brandsite.org | links to x.com' &&
    r.items[1].about.What === 'pictures, styles and other files' &&
    r.items[3].about.Links === '2' &&
    r.items.every(i => i.c === 3),
  r,
);
check('the page itself is asked for', new URL(asked[0]).searchParams.get('url') === 'https://brandsite.org', asked);
await run('loads', 'url', 'https://brandsite.org/a?b=1', opened);
check('a single page can be looked at too', new URL(asked[0]).searchParams.get('url') === 'https://brandsite.org/a?b=1', asked);
r = await run('loads', 'domain', 'late.example', { 'api.microlink.io': { status: 429, body: '{}' } });
check('a used-up daily allowance is called that', /5 pages a day/.test(r.error), r);
const pages = left => ({
    'api.microlink.io': {
      status: 200,
      contentType: 'application/json',
      body: '{"data":{"url":"https://counted.org/","link":[]}}',
      headers: {
        'access-control-expose-headers': 'x-rate-limit-limit, x-rate-limit-remaining, x-rate-limit-reset',
        'x-rate-limit-limit': '5',
        'x-rate-limit-remaining': String(left),
        'x-rate-limit-reset': String(Math.floor(Date.now() / 1000) + 3600),
      },
    },
  }),
  left = () => p.evaluate(async () => (await import('./js/inv/lookups.js')).pagesLeft()?.left);
await run('loads', 'domain', 'counted-a.org', pages(1));
check('how many pages are left today is read from the answer', (await left()) === 1, await left());
await run('loads', 'domain', 'counted-b.org', pages(0));
r = await run('loads', 'domain', 'counted-c.org', pages(4));
check('when none is left nobody is asked', /used up until/.test(r.error) && !asked.length, { r, asked });
await p.evaluate(async () => {
  const s = await import('./js/core/store.js');
  s.put('pages', { ...s.get('pages'), until: Date.now() - 1 });
});
check('the next day all are there again', (await left()) === 5, await left());
r = await run('certs', 'domain', 'www.brand2.example', {
  certspotter: [{ id: 1, dns_names: ['*.brand2.example', 'mail.brand2.example'] }],
});
check('certificates hang on the registered name', labels(r) === 'mail.brand2.example' && !r.items[0].on, r);
r = await run('certs', 'domain', 'shop.brand3.example', { certspotter: [{ id: 1, dns_names: ['mail.brand3.example'] }] });
check('certificates of the parent are not subdomains of the child', r.items[0]?.on?.label === 'brand3.example', r);
const paper = (name_value, not_before, not_after) => ({ name_value, not_before, not_after });
r = await run('certhistory', 'domain', 'brand4.org', {
  'crt.sh/?output=json&q=%25.brand4.org': [
    paper('*.brand4.org\nold.brand4.org\nwww.brand4.org', '2014-02-01T00:00:00', '2015-02-01T00:00:00'),
    paper('old.brand4.org\nshop.brand4.org\nsomebody@brand4.org', '2016-02-01T00:00:00', '2017-02-01T00:00:00'),
    paper('shop.brand4.org\nnot-brand4.org', daysAgo(20) + 'T00:00:00', daysAgo(-60) + 'T00:00:00'),
  ],
});
check(
  'old certificates are read straight from crt.sh: every name once, with its years',
  r.items.map(i => `${i.rel} ${i.label}`).join(' | ') === 'has subdomain shop.brand4.org | had subdomain old.brand4.org' &&
    r.items[1].about.Certificates === '1 Feb 2014 to 1 Feb 2017' &&
    r.facts['Oldest certificate'] === '1 Feb 2014' &&
    /1 of the names have no valid/.test(r.note),
  r,
);
r = await run('certhistory', 'domain', 'brand5.org', {});
check('crt.sh refusing is told as what it mostly is', /too busy at the moment/.test(r.error), r);
r = await run('rdap', 'domain', 'someone.netlify.app', { 'rdap.org/domain/netlify.app': { events: [] } });
check(
  'without the list of registries the question goes to rdap.org',
  asked.at(-1) === 'https://rdap.org/domain/netlify.app',
  asked,
);
check('a site on shared hosting does not get the host’s owner', !r.items.length && /lends out names/.test(r.note), r);
r = await run('breach', 'domain', 'leaky.example', {
  haveibeenpwned: [{ Name: 'L', Title: 'Leaky', DataClasses: [], IsVerified: false, PwnCount: 1, BreachDate: '2020-01-01' }],
});
check('an unconfirmed breach says so', r.items[0]?.c === 2 && r.items[0].facts.Doubt === 'Not confirmed', r);
check('the list that did not answer is named', r.failed.length === 1 && r.failed[0].site === 'XposedOrNot', r);
const leak = (breachID, breachedDate, o) => ({
  breachID,
  breachedDate: breachedDate + 'T00:00:00+00:00',
  domain: 'x.example',
  verified: true,
  sensitive: false,
  exposedData: ['Email addresses'],
  exposedRecords: 5,
  ...o,
});
r = await run('breach', 'domain', 'twice.example', {
  haveibeenpwned: [
    { Name: 'Twice', Title: 'Twice', DataClasses: [], IsVerified: true, PwnCount: 1, BreachDate: '2020-01-01' },
    { Name: 'Other', Title: 'Other', DataClasses: [], IsVerified: true, PwnCount: 1, BreachDate: '2015-06-01' },
  ],
  'xposedornot.com/v1/breaches?domain': {
    exposedBreaches: [
      leak('Twice-2020', '2019-01-01'), // the same by name
      leak('Something', '2015-06-20'), // the same by day
      leak('Twice_Forum', '2024-03-01', { verified: false }),
    ],
  },
});
check(
  'two lists of breaches: each breach once, and who says so',
  labels(r) === 'Twice breach | Other breach | Twice Forum breach' &&
    r.items[2].by === 'XposedOrNot' &&
    r.items[2].c === 2 &&
    r.items[2].facts.Date === 'Mar 2024', // of most breaches only the month is known, and the lists write its first day
  r,
);
r = await run('breach', 'domain', 'down.example', { haveibeenpwned: { status: 429, body: '' }, xposedornot: bad });
check('no list of breaches answered: an error, not a clean bill', !!r.error && !r.note, r);

/* an email address: what may be shown, and what may not */
const LEAKS = {
  exposedBreaches: [
    leak('Shop-2021', '2021-05-01', { exposedData: ['Email addresses', 'Passwords'] }),
    leak('Forum', '2023-05-17', { verified: false }),
    leak('Dates', '2024-05-01', { sensitive: true }),
  ],
};
r = await run(
  'leaks',
  'email',
  'dan@shop.example',
  { 'check-email': { breaches: [['Shop-2021']] }, '/v1/breaches': bad },
  { fresh: true },
);
check(
  'without the list nothing is shown, because it cannot be told which are sensitive',
  !!r.error && !JSON.stringify(r).includes('Shop'),
  r,
);
r = await run('leaks', 'email', 'Ann@shop.example', {
  'check-email/ann%40shop.example': { breaches: [['Shop-2021', 'Forum', 'Dates', 'Unlisted']] },
  '/v1/breaches': LEAKS,
});
check(
  'breaches of an address: newest first, with what leaked',
  labels(r) === 'Forum breach | Shop 2021 breach' &&
    r.items[0].c === 2 &&
    r.items.map(i => i.facts.Date).join() === '17 May 2023,May 2021' &&
    r.facts['Known data breaches'] === '2' &&
    r.facts['Passwords leaked'] === 'In 1 of them',
  r,
);
check(
  'a breach of a sensitive site, or one that cannot be judged, is neither shown nor hinted at',
  !/Dates|Unlisted|\b[34]\b(?! \w)/.test(JSON.stringify([r.items.map(i => i.label), r.facts])) &&
    /never shown, nor whether/.test(r.note),
  r,
);
r = await run(
  'leaks',
  'email',
  'bob@shop.example',
  {
    'check-email': { breaches: [['Dates']] },
    '/v1/breaches': LEAKS,
  },
  { fresh: true },
);
const only = r.note;
r = await run(
  'leaks',
  'email',
  'cat@shop.example',
  { 'check-email': { status: 404, body: '{"Error":"Not found"}' }, '/v1/breaches': LEAKS },
  { fresh: true },
);
check(
  'someone only in a sensitive breach reads just like someone in none',
  r.note === only && !r.items.length && !Object.keys(r.facts).length,
  [only, r],
);

/* popularity */
r = await run('rank', 'domain', 'www.big.example', {
  'tranco-list.eu': {
    ranks: [
      { date: '2026-12-29', rank: 1234 },
      { date: '2026-11-30', rank: 2345 },
    ],
  },
});
check(
  'popularity: the rank and an older one',
  r.facts['Popularity rank'] === '1,234 of 1,000,000' && r.facts['Rank on 30 Nov 2026'] === '2,345',
  r,
);
r = await run('rank', 'domain', 'sub.tiny.example', { 'tranco-list.eu': { ranks: [] } });
check(
  'popularity: a site outside the list is said to be',
  /tiny\.example is not among/.test(r.note) && !r.facts?.['Popularity rank'],
  r,
);

/* a vehicle by its number */
const CAR = {
    Make: 'HONDA',
    Model: 'Accord',
    ModelYear: '2003',
    Trim: 'EX-V6',
    Manufacturer: 'AMERICAN HONDA MOTOR CO., INC.',
    PlantCity: 'MARYSVILLE',
    PlantState: 'OHIO',
    PlantCountry: 'UNITED STATES (USA)',
    DisplacementL: '2.998',
    EngineHP: '240',
  },
  called = (NHTSACampaignNumber, ReportReceivedDate, o) => ({
    NHTSACampaignNumber,
    ReportReceivedDate,
    Component: 'AIR BAGS:FRONTAL',
    Consequence: 'May burst.',
    Remedy: 'New part.',
    ...o,
  });
r = await run('vin', 'vehicle', '1HGCM82633A004352', {
  'decodevinvalues/1HGCM82633A004352': { Results: [CAR] },
  'recallsByVehicle?make=HONDA&model=Accord&modelYear=2003': {
    results: [called('04V1', '15/04/2004'), called('19V2', '27/06/2019', { parkIt: true })],
  },
});
check(
  'vehicle number: what it is, who made it, and its recalls, newest first',
  r.facts.Vehicle === '2003 Honda Accord EX-V6' &&
    r.facts['Built in'] === 'Marysville, Ohio, United States' &&
    r.facts['Check character'] === 'Right' &&
    r.items[1].label === 'Recall 19V2: Air Bags, Frontal' &&
    r.items[1].facts.Reported === '27 Jun 2019' &&
    /park it/.test(r.items[1].facts['Do not drive']) &&
    !r.items[2].facts['Do not drive'] &&
    /not who owns it/.test(r.note),
  r,
);
r = await run('vin', 'vehicle', '1HGCM82633A004353', {
  decodevinvalues: { Results: [{ ...CAR, Model: 'Civic' }] },
  recallsByVehicle: bad,
});
check(
  'a wrong check character is said, and so is a silent recall list',
  /Does not fit/.test(r.facts['Check character']) && !r.facts['Recalls of this model and year'] && r.failed.length === 1,
  r,
);
r = await run('vin', 'vehicle', 'ZZZCM82633A004353', { decodevinvalues: { Results: [{ Make: '' }] } });
check('a number the register does not know', /does not know/.test(r.note) && !r.items.length, r);
/* a Dutch number plate. The answer has the form of those of opendata.rdw.nl on 1 January 2027; the vehicle is made up. */
const WAGEN = {
  kenteken: '99XXX9',
  voertuigsoort: 'Personenauto',
  merk: 'VOLKSWAGEN',
  handelsbenaming: 'VOLKSWAGEN PASSAT VARIANT',
  vervaldatum_apk: '20010526',
  inrichting: 'stationwagen',
  aantal_zitplaatsen: '5',
  eerste_kleur: 'BLAUW',
  tweede_kleur: 'Niet geregistreerd',
  aantal_cilinders: '4',
  cilinderinhoud: '1395',
  datum_eerste_toelating: '20160830',
  datum_eerste_tenaamstelling_in_nederland: '20190102',
  wam_verzekerd: 'Nee',
  export_indicator: 'Ja',
  openstaande_terugroepactie_indicator: 'Ja',
  tellerstandoordeel: 'Onlogisch',
};
r = await run('plate', 'vehicle', '99 xxx 9', {
  'm9d7-ebf2.json?kenteken=99XXX9': [WAGEN],
  '8ys7-d773.json?kenteken=99XXX9': [{ brandstof_omschrijving: 'Benzine' }, { brandstof_omschrijving: 'Elektriciteit' }],
});
check(
  'a Dutch number plate: what the vehicle looks like, in English',
  r.facts.Vehicle === 'Volkswagen Passat Variant' &&
    r.facts.Colour === 'Blue' &&
    r.facts['Type of vehicle'] === 'Car' &&
    r.facts.Body === 'Estate car' &&
    r.facts['First registered'] === '30 Aug 2016' &&
    r.facts['In the Netherlands since'] === '2 Jan 2019' &&
    r.facts.Engine === '1.4 litres, 4 cylinders, petrol and electric' &&
    r.items[0].label === 'Volkswagen' &&
    /Hold this against the vehicle in the photo/.test(r.note) &&
    /names no owner/.test(r.note),
  r,
);
check(
  'and what is odd about it',
  r.facts['Inspection (APK)'] === 'Ran out on 26 May 2001' &&
    r.facts.Insured === 'No' &&
    /has left/.test(r.facts.Exported) &&
    /repair/.test(r.facts['Open recall']) &&
    /turned back/.test(r.facts['Distance driven']),
  r.facts,
);
r = await run('plate', 'vehicle', '88-XXX-8', {
  'm9d7-ebf2': [
    {
      ...WAGEN,
      merk: 'BMW',
      handelsbenaming: '320I',
      eerste_kleur: 'ZWART',
      tweede_kleur: 'WIT',
      vervaldatum_apk: '20990526',
      inrichting: 'iets nieuws',
      datum_eerste_tenaamstelling_in_nederland: '20160830',
    },
  ],
  '8ys7-d773': bad,
});
check(
  'two colours, a word without a translation, and a part that did not answer',
  r.facts.Vehicle === 'BMW 320I' &&
    r.facts.Colour === 'Black and white' &&
    r.facts.Body === 'iets nieuws (Dutch)' &&
    /^Valid until 26 May 2099/.test(r.facts['Inspection (APK)']) &&
    !r.facts['In the Netherlands since'] &&
    r.failed.length === 1,
  r,
);
r = await run('plate', 'vehicle', '77-XXX-7', { 'm9d7-ebf2': [] });
check('a plate the register does not know', /does not know 77-XXX-7\. Check each letter/.test(r.note) && !r.items.length, r);
r = await run('plate', 'vehicle', '1HGCM82633A004352', {});
check('a VIN is no plate, and nobody is asked', r.skipped && /looks like 18-BXP-9/.test(r.note), r);
r = await run('vin', 'vehicle', '99-XXX-9', {});
check('and a plate is no VIN', r.skipped && /17 characters of the VIN/.test(r.note), r);
/* European numbers, as vPIC answered on 31 December 2026: often without a make, or with nothing at all. The makers' codes are those
   of the lists that go with ISO 3780. */
r = await run('vin', 'vehicle', 'WDB1240231B123456', {
  decodevinvalues: {
    Results: [
      {
        Make: '',
        Manufacturer: 'MERCEDES-BENZ CARS',
        ModelYear: '2001',
        PlantCity: 'SINDELFINDGEN',
        PlantCountry: 'GERMANY',
        VehicleType: 'PASSENGER CAR',
        ErrorCode: '1',
      },
    ],
  },
});
check(
  'a European number: maker, factory and country although the register names no make',
  r.facts.Vehicle === 'Mercedes-Benz' &&
    r.facts['First three characters'] === 'WDB: Mercedes-Benz, Germany' &&
    r.facts['Type of vehicle'] === 'Passenger Car' &&
    r.facts['Built in'] === 'Sindelfingen, Germany' &&
    /^2001\. .*need not/.test(r.facts['Year by the American code']) &&
    /normal for vehicles made for Europe/.test(r.facts['Check character']) &&
    r.items[0].label === 'Mercedes-Benz Cars',
  r,
);
r = await run('vin', 'vehicle', 'WVWZZZ1JZXW000001', {
  decodevinvalues: {
    Results: [{ Make: 'VOLKSWAGEN', Manufacturer: 'VOLKSWAGEN AG', ModelYear: '1999', PlantCity: 'WOLFSBURG' }],
  },
});
check(
  'a number with ZZZ has no check character',
  /^None\./.test(r.facts['Check character']) && r.facts.Vehicle === 'Volkswagen',
  r,
);
for (const [vin, maker, land] of [
  ['VF1LM1B0H36666155', 'Renault', 'France'],
  ['TMBJJ7NE8L0000001', 'Škoda', 'Czechia'],
  ['VSSZZZ5FZER000001', 'SEAT or Cupra', 'Spain'],
  ['XTA210990Y2766389', 'Lada', 'Russia'],
  ['YV1LW5502T2000001', 'Volvo', 'Sweden'],
  ['SALLAAAG6BA000001', 'Land Rover', 'United Kingdom'],
  ['LSVAA49J132000001', 'SAIC Volkswagen', 'China'],
  ['ZFA22300005556777', 'Fiat', 'Italy'],
]) {
  r = await run('vin', 'vehicle', vin, { decodevinvalues: { Results: [{ Make: '', ErrorCode: '7' }] } });
  check(
    `${vin.slice(0, 3)} is read without the register`,
    r.facts['First three characters'] === `${vin.slice(0, 3)}: ${maker}, ${land}` &&
      r.items.length === 1 &&
      r.items[0].label === maker &&
      /does not know/.test(r.note),
    r,
  );
}
r = await run('vin', 'vehicle', 'TMBJJ7NE8L0000002', { decodevinvalues: bad });
check(
  'and also when the register is silent, which is said',
  r.facts.Vehicle === 'Škoda' && r.failed?.length === 1 && !/does not know/.test(r.note),
  r,
);
r = await run('vin', 'vehicle', 'LSVAA49J132000002', { decodevinvalues: { Results: [{ Make: '' }] } });
check('Chinese numbers have a check character too', /typing mistake/.test(r.facts['Check character']), r);

/* who else is on the server */
const text = body => ({ status: 200, contentType: 'text/plain', body });
r = await run('neighbours', 'domain', 'www.home.org', {
  'dns.google': { Status: 0, Answer: [{ type: 1, data: '203.0.113.9' }] },
  'reverseiplookup/?q=203.0.113.9': text('home.org\nmail.home.org\nwww.next.org\nnext.org\nz.other.org\n'),
});
check(
  'same server: each other site once, hung on the address, not the site itself',
  labels(r) === '203.0.113.9 | next.org | other.org' &&
    r.items[1].on.label === '203.0.113.9' &&
    r.items[1].c === 2 &&
    /not always/.test(r.note),
  r,
);
r = await run('neighbours', 'ip', '203.0.113.10', {
  'reverseiplookup/': text(Array.from({ length: 60 }, (_, i) => `s${i}.org`).join('\n')),
});
check(
  'a crowd at one address is counted, not added',
  !r.items.length &&
    r.facts['Sites on this server'] === 'at least 60' &&
    /shared host[\s\S]*That is why none of the 60 are added/.test(r.note),
  r,
);
r = await run('neighbours', 'domain', 'wide.org', {
  'dns.google': { Status: 0, Answer: [{ type: 1, data: '203.0.113.13' }] },
  'reverseiplookup/': text(
    [...Array.from({ length: 45 }, (_, i) => `l${i}.wide.org`), ...Array.from({ length: 9 }, (_, i) => `few${i}.org`)].join('\n'),
  ),
});
check(
  'many names of few sites: the sites are shown, and that there may be more is said',
  r.items.length === 10 &&
    r.items[1].c === 2 &&
    r.facts['Other sites on its server'] === 'at least 9' &&
    /only a part of the 54 or more names/.test(r.note) &&
    !/None are added|none of/.test(r.note),
  r,
);
r = await run('neighbours', 'ip', '203.0.113.11', {
  'reverseiplookup/': text('API count exceeded - Increase Quota with Membership'),
});
check('the day’s free questions used up is an error that says so', /Try again tomorrow/.test(r.error || ''), r);
r = await run('neighbours', 'ip', '203.0.113.12', { 'reverseiplookup/': text('No DNS A records found for 203.0.113.12') });
check('nobody else at an address', /No other site/.test(r.note) && !r.error, r);

/* which registry is asked */
const iana = {
  'iana.org/rdap/dns.json': { services: [[['example', 'test'], ['http://old.reg.org/', 'https://rdap.reg.org/v1']], [['kg'], ['http://rdap.kg.org/']]] }, // prettier-ignore
  'iana.org/rdap/ipv4.json': { services: [[['203.0.0.0/8'], ['https://wide.reg.org/']], [['203.0.112.0/20'], ['https://near.reg.org/']]] }, // prettier-ignore
  'iana.org/rdap/ipv6.json': { services: [[['2001:db8::/32'], ['https://six.reg.org/']], [['2001:db8:5::/48'], ['https://six5.reg.org/']]] }, // prettier-ignore
};
r = await run('rdap', 'domain', 'shop.thing.example', { ...iana, 'rdap.reg.org/v1/domain/thing.example': { events: [] } }); // prettier-ignore
check('the registry of the ending is asked, over a secure connection', asked.at(-1) === 'https://rdap.reg.org/v1/domain/thing.example' && !r.error, [asked, r]); // prettier-ignore
r = await run('rdap', 'domain', 'thing.nowhere', iana);
check('an ending without a registry is told at once', /register of \.nowhere does not answer web pages/.test(r.note) && /iana\.org\/domains\/root\/db\/nowhere/.test(r.facts['Look it up by hand']) && asked.length <= 1, [asked, r]); // prettier-ignore
r = await run('rdap', 'domain', 'shop.thing.io', { ...iana, 'identitydigital.services/rdap/domain/thing.io': { events: [{ eventAction: 'registration', eventDate: '2013-03-08T00:00:00Z' }] } }); // prettier-ignore
check('an ending that IANA lacks, with a registry that is known all the same', r.facts.Registered === '8 Mar 2013', [asked, r]);
r = await run('rdap', 'domain', 'thing.ch', { ...iana, 'rdap.nic.ch': { status: 404, body: '{}' } });
check('a registry without a record says that nobody has the name', /nobody seems to have registered/.test(r.note), r);
r = await run('rdap', 'domain', 'thing.de', iana);
check(
  'the registry’s own page for people is linked',
  /webwhois\.denic\.de.*query=thing\.de/.test(r.facts['Look it up by hand']),
  r,
);
await run('iprdap', 'ip', '203.0.113.7', { ...iana, 'reg.org/': { startAddress: 'a', endAddress: 'b' } });
check('the smallest block that holds an address decides', asked.at(-1) === 'https://near.reg.org/ip/203.0.113.7', asked);
await run('iprdap', 'ip', '2001:db8:5::1', { ...iana, 'reg.org/': { startAddress: 'a', endAddress: 'b' } });
check('and so with IPv6', asked.at(-1) === 'https://six5.reg.org/ip/2001:db8:5::1', asked);

/* phishing reports */
const phishing = {
  'openphish/public_feed': text('https://login.bad.org/a\nhttps://www.bad.org/b\nhttp://notbad.org/\nrubbish\n'),
};
r = await run('phish', 'domain', 'bad.org', phishing);
check(
  'a site on the phishing list, with the names under it, and no address to press',
  /^Yes, 2 pages/.test(r.facts['Reported for phishing']) && /Do not open/.test(r.note) && !r.items.length,
  r,
);
r = await run('phish', 'url', 'https://notbad.org/x', phishing);
check('a name that only ends alike is another site', /^Yes, 1 page /.test(r.facts['Reported for phishing']), r);
r = await run('phish', 'domain', 'good.org', phishing);
check('not listed does not mean safe', /does not prove/.test(r.note) && !r.facts['Reported for phishing'], r);
r = await run('ptr', 'ip', '2001:4860:4860::8888', { 'dns.google': { Status: 0, Answer: [{ type: 12, data: 'dns.google.' }] } });
check(
  'IPv6 addresses are asked for their name',
  asked[0]?.includes('8.8.8.8.0.0.0.0.') && asked[0].includes('ip6.arpa') && r.items.length === 1,
  asked,
);
r = await run('asn', 'asn', 'AS64496', { stat: { data: { holder: null, announced: false, prefixes: [], neighbours: [] } } });
check('a network number without owner makes no empty item', !r.error && !r.items.length && /No holder/.test(r.note), r);

r = await run('asn', 'asn', 'AS64497', {
  'as-overview': { data: { holder: 'TEST - Test Net', announced: true } },
  'announced-prefixes': { data: { prefixes: [1, 2] } },
  'asn-neighbours': {
    data: {
      neighbour_counts: { unique: 9, uncertain: 4 },
      neighbours: [
        { asn: 3, type: 'uncertain', power: 99 },
        { asn: 1, type: 'left', power: 5 },
        { asn: 2, type: 'right', power: 50 },
        { asn: 4, type: 'left', power: 7 },
      ],
    },
  },
  'as-names': { data: { names: { 4: 'FOUR Four Networks', 2: 'TWO Two Ltd' } } },
});
check(
  'neighbours of a network have names, and nobody is called a supplier',
  labels(r) === 'Test Net | AS4 | AS1 | AS2' &&
    r.items[1].facts.Name === 'FOUR Four Networks' &&
    r.items[1].rel === 'probably reached through' &&
    r.items[3].rel === 'probably leads to' &&
    r.items.slice(1).every(i => i.c === 2) &&
    /may only exchange traffic/.test(r.note),
  r,
);

/* fingerprints of files */
const EICAR = '44d88612fea8a8f36de82e1278abb02f',
  registry = data => ({
    'dns.google': url => (url.includes('hash.cymru.com') ? { Status: 0, Answer: [{ type: 16, data }] } : null),
  });
r = await run('scanned', 'hash', EICAR.toUpperCase(), registry('1798659860 97'));
check(
  'a file known as harmful is told, and when it was last seen',
  /^Yes, by 97%/.test(r.facts['Known as harmful']) &&
    r.facts['Last looked at'] === '30 Dec 2026' &&
    asked[0].includes(EICAR + '.hash'),
  [r, asked],
);
r = await run('scanned', 'hash', 'ab'.repeat(32), registry('1798659860 3'));
check('SHA-256 is asked in two halves', asked[0]?.includes(`${'ab'.repeat(16)}.${'ab'.repeat(16)}.hash`) && /false alarm/.test(r.note), [r, asked]); // prettier-ignore
r = await run('scanned', 'hash', 'cd'.repeat(16), { 'dns.google': { Status: 3 } });
check('one that is not known is not called safe', /does not mean it is safe/.test(r.note) && !r.error, r);
r = await run('scanned', 'hash', 'd41d8cd98f00b204e9800998ecf8427e', {});
check('the empty file is known without asking', r.facts['What it is'] === 'An empty file' && !asked.length, r);
r = await run('scanned', 'hash', 'ef'.repeat(16), { 'dns.google': { Status: 2 } });
check('no answer is not "not known"', !!r.error, r);

/* ---- the right company and the right person ---- */
const claim = (id, q, rank = 'normal') => ({ rank, mainsnak: { datavalue: { value: { id } } }, qualifiers: q }),
  time = t => [{ datavalue: { value: { time: t, precision: 11 } } }],
  wd = (found, entities) => url =>
    url.includes('wbsearchentities')
      ? { search: found }
      : {
          entities: Object.fromEntries(
            new URL(url).searchParams
              .get('ids')
              .split('|')
              .map(i => [i, entities[i] || { id: i, labels: { en: { value: 'Label ' + i } } }]),
          ),
        },
  ent = (id, name, claims, about) => ({ id, labels: { en: { value: name } }, descriptions: { en: { value: about } }, claims });
r = await run('wdorg', 'org', 'Kite', {
  wikidata: wd([{ id: 'Q1' }], {
    Q1: ent('Q1', 'Kite Inc', {
      P452: [claim('Q9')],
      P169: [
        claim('Q20', { P580: time('+2010-01-01T00:00:00Z'), P582: time('+2015-06-30T00:00:00Z') }),
        claim('Q21', { P580: time('+2015-07-01T00:00:00Z') }),
      ],
    }),
  }),
});
const led = Object.fromEntries(r.items.filter(i => i.kind === 'person').map(i => [i.label, i]));
check(
  'former leaders are shown as former, with dates',
  led['Label Q20']?.rel === 'formerly led by' &&
    led['Label Q20'].about.Until === '2015-06-30' &&
    led['Label Q21']?.rel === 'led by',
  r,
);
r = await run('wdorg', 'org', 'Mercuria', {
  wikidata: wd([{ id: 'Q3' }], {
    Q3: ent('Q3', 'Mercuria Holdings of Mars', { P452: [claim('Q9')], P1128: [] }, 'another firm'),
  }),
});
check(
  'a company with another name writes no facts',
  !Object.keys(r.facts).length && r.items[0]?.rel === 'may be' && r.items[0].c === 1,
  r,
);
r = await run('wdperson', 'person', 'Ann Example', {
  wikidata: wd([{ id: 'Q4' }, { id: 'Q5000' }], {
    Q4: ent('Q4', 'Ann Example', { P31: [claim('Q5')] }, 'painter'),
    Q5000: ent('Q5000', 'Ann Example', { P31: [claim('Q5')] }, 'judge'),
  }),
});
check(
  'two people with one name are both offered',
  labels(r) === 'Ann Example (painter) | Ann Example (judge)' && !Object.keys(r.facts).length,
  r,
);
r = await run(
  'wdperson',
  'person',
  'Ann Example',
  { wikidata: wd([], { Q5000: ent('Q5000', 'Ann Example', { P31: [claim('Q5')], P39: [claim('Q7')] }, 'judge') }) },
  { facts: { 'Wikidata number': 'Q5000' } },
);
check('the chosen entry is used from then on', r.items[0]?.rel === 'holds the post' && r.items[0].c === 3, r);
/* what is known already rules out a namesake, and picks the right one of several */
const born = (id, name, t, precision, about) =>
    ent(id, name, { P31: [claim('Q5')], P39: [claim('Q7')], P569: [{ mainsnak: { datavalue: { value: { time: t, precision } } } }] }, about), // prettier-ignore
  reg = (id, name, lei) => ent(id, name, { P452: [claim('Q9')], P1278: [{ mainsnak: { datavalue: { value: lei } } }] }, 'maker');
r = await run(
  'wdperson',
  'person',
  'Kari Eksempel',
  { wikidata: wd([{ id: 'Q61' }], { Q61: born('Q61', 'Kari Eksempel', '+1984-03-02T00:00:00Z', 11, 'politician') }) },
  { facts: { Born: '1961' } },
);
check(
  'somebody of the same name with another year of birth is offered as another person, with the reason',
  !Object.keys(r.facts || {}).length &&
    labels(r) === 'Kari Eksempel (politician)' &&
    r.items[0].rel === 'may be' &&
    r.items[0].c === 1 &&
    /somebody else.*born 1961 and 1984/.test(r.note),
  r,
);
r = await run(
  'wdperson',
  'person',
  'Ola Eksempel',
  {
    wikidata: wd([{ id: 'Q62' }, { id: 'Q63' }], {
      Q62: born('Q62', 'Ola Eksempel', '+1984-03-02T00:00:00Z', 11, 'politician'),
      Q63: born('Q63', 'Ola Eksempel', '+1961-00-00T00:00:00Z', 9, 'judge'),
    }),
  },
  { facts: { Born: '1961-05-02' } },
);
check(
  'of two people with one name the one born in that year is taken',
  r.facts?.['Wikidata number'] === 'Q63' && r.items.every(i => i.rel !== 'may be') && /date of birth/.test(r.note),
  r,
);
r = await run(
  'wdorg',
  'org',
  'Kitex',
  { wikidata: wd([{ id: 'Q64' }], { Q64: reg('Q64', 'Kitex Inc', '529900EXAMPLE0000002') }) },
  { facts: { LEI: '529900EXAMPLE0000001' } },
);
check(
  'a company with another register number writes nothing on this one',
  !Object.keys(r.facts || {}).length && r.items.length === 1 && r.items[0].rel === 'may be' && /different LEI/.test(r.note),
  r,
);
check(
  'the other one is offered with its own number, and with no word about a birth',
  r.items[0].facts.LEI === '529900EXAMPLE0000002' && !('Born' in r.items[0].facts) && !('Died' in r.items[0].facts),
  r.items[0],
);
r = await run(
  'wdorg',
  'org',
  'Kitey',
  {
    wikidata: wd([{ id: 'Q65' }, { id: 'Q66' }], {
      Q65: reg('Q65', 'Kitey Inc', '529900EXAMPLE0000002'),
      Q66: reg('Q66', 'Kitey AG', '529900EXAMPLE0000001'),
    }),
  },
  { facts: { LEI: '529900EXAMPLE0000001' } },
);
check('the one with the same register number is taken', r.facts?.['Wikidata number'] === 'Q66' && /and number/.test(r.note), r);
check('a company is not born and does not die', !('Born' in r.facts) && !('Died' in r.facts), r.facts);
r = await run('openalex', 'person', 'Ann Example', {
  openalex: {
    results: [
      { id: 'https://openalex.org/A1', display_name: 'Ann Example', works_count: 3, cited_by_count: 5, affiliations: [] },
    ],
  },
});
check('a researcher with the same name is only offered', !Object.keys(r.facts).length && r.items[0]?.rel === 'may be', r);
r = await run('wiki', 'person', 'Tom Doe', {
  'titles=Tom': {
    query: {
      pages: { 5: { pageid: 5, title: 'Tom Doe', fullurl: 'https://en.wikipedia.org/wiki/Tom_Doe', extract: 'A singer.' } },
    },
  },
});
check('an article about a namesake is not written on the person', !r.facts['In short'] && r.items[0]?.c === 1, r);
r = await run('wiki', 'org', 'Mercury Group', {
  'titles=Mercury': { query: { pages: { '-1': { title: 'Mercury Group', missing: '' } } } },
  'generator=search': {
    query: {
      pages: { 7: { pageid: 7, index: 1, title: 'Mercury (planet)', fullurl: 'https://en.wikipedia.org/wiki/M', extract: 'x' } },
    },
  },
});
check('a different article is only a possible match', !Object.keys(r.facts).length && r.items[0]?.rel.startsWith('may be'), r);
r = await run(
  'sec',
  'org',
  'Whatever Inc',
  {
    'data.sec.gov': {
      name: 'Whatever Inc',
      stateOfIncorporation: 'CA',
      stateOfIncorporationDescription: 'CA',
      filings: {
        recent: {
          form: ['10-K', '4', '4', '3/A'],
          filingDate: ['2026-02-03', daysAgo(30), daysAgo(500), daysAgo(3)],
          accessionNumber: ['0-1', '0-2', '0-3', '0-4'],
          primaryDocument: ['a.htm', 'b.xml', 'c.xml', 'd.xml'],
          primaryDocDescription: ['', '', '', ''],
        },
      },
    },
  },
  { facts: { 'SEC number': '320193' } },
);
check('a filing carries the company’s name', labels(r) === 'Whatever Inc: 10-K filed 3 Feb 2026', r);
check('and the state is written out', r.facts['Incorporated in'] === 'California, United States', r);
check(
  'reports of insiders are counted, and the page with their names is linked',
  r.facts['Insider trading reports, last 12 months'] === '2' &&
    /own-disp.*0000320193/.test(r.facts['Insiders, on the SEC’s own page']),
  r,
);
check(
  'no lookup promises something that it cannot show',
  !(await p.evaluate(async () => (await import('./js/inv/lookups.js')).LOOKUPS.some(l => /insider/i.test(l.name)))),
);
r = await run('spend', 'org', 'The Acme Company, Ltd.');
check(
  'contracts: read from this site’s copy, the company itself and its group told apart, others not counted',
  !asked.length &&
    /^\$3/.test(r.facts['US contracts, last 12 months']) &&
    /^\$9/.test(r.facts['US contracts of its whole group']) &&
    labels(r) === 'Department of Tests | Office of Checks' &&
    /Counts 2 company registrations/.test(r.note) &&
    r.note.split('ACME FOODS').length === 2 &&
    !r.deeper,
  { r, asked },
);
r = await run('spend', 'org', 'Tiny Corporation');
check(
  'contracts: a company too small for the list of offices can be asked for at the source',
  r.facts['US contracts, last 12 months'] === '$50' && !r.items.length && /USAspending itself/.test(r.deeper),
  r,
);
r = await run('spend', 'org', 'Acme', {}, {}, { fresh: true });
check('contracts: looked up again, a company in the copy is still read from it', !asked.length && labels(r).startsWith('Dep'), r);
r = await run('spend', 'org', 'Unheard Of', { usaspending: { results: [], page_metadata: {} } }, {}, { fresh: true });
check(
  'contracts: looked up again, a company that is not in the copy is asked for at the source',
  asked.length === 1 && /^No contracts under exactly this name/.test(r.note) && !r.deeper,
  { r, asked },
);
r = await run('spend', 'org', 'Unheard Of');
check(
  'contracts: not in the copy is not "no contracts"',
  /^Not among the 5 largest .* at least \$50/.test(r.note) && !r.facts['US contracts, last 12 months'] && !!r.deeper,
  r,
);
const sums = [],
  itself = { itself: true };
const paid = (name, amount, uei, recipient_level = 'C') => ({
  id: uei + '-' + recipient_level,
  name,
  amount,
  uei,
  recipient_level,
});
r = await run(
  'spend',
  'org',
  'The Acme Company, Ltd.',
  {
    usaspending: (url, req) => {
      sums.push(JSON.parse(req.postData()));
      return url.endsWith('/recipient/')
        ? {
            results: [
              paid('ACME LIMITED', 9000, 'U0', 'P'),
              paid('ACME LIMITED', 100, 'U1'),
              paid('ACME LIMITED', 50, 'U2', 'R'),
              paid('ACME FOODS', 9999, 'U3'),
              paid('ACME FOODS', 9999, 'U3', 'P'),
            ],
            page_metadata: {},
          }
        : { results: [{ name: 'Department of Tests', amount: 150 }] };
    },
  },
  {},
  itself,
);
check(
  'contracts: the company itself and its group are told apart, and others are not counted',
  r.facts['US contracts, last 12 months'] === '$150' &&
    /^\$9/.test(r.facts['US contracts of its whole group']) &&
    r.note.split('ACME FOODS').length === 2 &&
    r.items[0].label === 'Department of Tests',
  r,
);
check(
  'contracts: asked by the core of the name, then by registration number for one year',
  sums[0].keyword === 'Acme' &&
    sums[1].filters.recipient_search_text.join() === 'U1,U2' &&
    Date.parse(sums[1].filters.time_period[0].end_date) - Date.parse(sums[1].filters.time_period[0].start_date) >= 365 * 864e5,
  sums,
);
sums.length = 0;
r = await run(
  'spend',
  'org',
  'Beta Corp',
  {
    usaspending: (url, req) => {
      sums.push(JSON.parse(req.postData()));
      return url.endsWith('/recipient/')
        ? { results: [paid('BETA CORPORATION', 700, 'B1', 'P'), paid('BETA MARINE', 700, 'B2')], page_metadata: {} }
        : { results: [] };
    },
  },
  {},
  itself,
);
check(
  'contracts: a name that only the group has is said',
  sums[1].filters.recipient_id === 'B1-P' && !r.facts['US contracts, last 12 months'] && /Only the group as a whole/.test(r.note),
  { r, sums },
);
r = await run('registers', 'org', 'Nordfirma AS', {
  'api.gouv.fr': { total_results: 0, results: [] },
  'enheter?': {
    page: { totalElements: 2 },
    _embedded: {
      enheter: [
        { navn: 'NORDFIRMA AS', organisasjonsnummer: '9', stiftelsesdato: '1990-01-01' },
        { navn: 'NORDFIRMA EIENDOM AS', organisasjonsnummer: '8' },
      ],
    },
  },
  '/roller': {
    rollegrupper: [
      {
        roller: [
          {
            avregistrert: false,
            person: { navn: { fornavn: 'Kari', etternavn: 'Nordmann' }, fodselsdato: '1970-02-03' },
            type: { beskrivelse: 'Styrets leder' },
          },
        ],
      },
    ],
  },
  'prh.fi': bad,
  'ares.gov.cz': { pocetCelkem: 1, ekonomickeSubjekty: [{ obchodniJmeno: 'Nordfirma  s.r.o.' }] },
  'rik.ee': { data: [{ name: 'Nordfirma Eesti OÜ', reg_code: 5, status: 'R' }] },
  'ld.admin.ch': { results: { bindings: [] } },
  'api.gleif.org': { data: [] },
  'statistics.sk': {
    results: [
      {
        fullNames: [
          { value: 'Nordfirma a.s.', validTo: '2020-01-01' },
          { value: 'Other a.s.', validFrom: '2020-01-02' },
        ],
        identifiers: [{ value: '77' }],
      },
    ],
  },
});
check(
  'company registers: the company, its chair, and the register that did not answer',
  labels({ items: r.items.filter(i => i.by !== 'Czechia (ARES)') }) === 'NORDFIRMA AS (Norway 9) | Kari Nordmann' &&
    r.items.find(i => i.kind === 'person').rel === 'chaired by' &&
    r.items.find(i => i.kind === 'person').on.label === 'NORDFIRMA AS (Norway 9)' &&
    r.items.find(i => i.kind === 'person').facts.Born === '1970' &&
    r.failed.length === 1,
  r,
);
check(
  'registers: a company without a number has none, and a name given up long ago does not count',
  r.items.some(
    i => i.label === 'Nordfirma s.r.o. (Czechia)' && !i.facts['Company number'] && i.noNumber && !/ico=/.test(i.url),
  ) && /Slovakia: none.*1 similar/.test(r.note),
  r,
);

/* Switzerland is asked for the beginning of a name, and for Poland and Brazil the number comes from the list of legal entity numbers */
const quiet = {
    'api.gouv.fr': { total_results: 0, results: [] },
    'enheter?': {},
    'prh.fi': { companies: [] },
    'ares.gov.cz': { ekonomickeSubjekty: [] },
    'rik.ee': { data: [] },
    'statistics.sk': { results: [] },
  },
  triple = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])),
  entity = (name, registeredAs) => ({ data: [{ id: 'L1', attributes: { entity: { legalName: { name }, registeredAs } } }] });
let sparql = '';
r = await run('registers', 'org', 'Cafe Zürn AG', {
  ...quiet,
  'ld.admin.ch': url => {
    sparql = new URL(url).searchParams.get('query');
    const firm = { c: 'https://register.ld.admin.ch/zefix/company/7', type: 'Aktiengesellschaft', uid: 'CHE100200300' };
    return {
      results: {
        bindings: [
          triple({ ...firm, name: 'Café Zürn AG', street: 'Testweg 1', zip: '8000', town: 'Zürich' }),
          triple({ ...firm, name: 'Café Zürn SA', street: 'Testweg 1', zip: '8000', town: 'Zürich' }),
          triple({ ...firm, c: 'x/8', name: 'Café Zürn AG', street: 'Rue 2', zip: '1200', town: 'Genève' }),
          triple({ c: 'x/9', type: 'Einzelunternehmen', uid: 'CHE100200301', name: 'Cafe Zürn, Anna Muster' }),
        ],
      },
    };
  },
  'api.gleif.org': { data: [] },
});
check(
  'Switzerland: accents do not matter, two seats are one company, and people who trade under their own names are left out',
  labels(r) === 'Café Zürn AG (Switzerland CHE-100.200.300)' &&
    r.items[0].facts.Address === 'Testweg 1, 8000 Zürich' &&
    r.items[0].facts['Second seat'] === 'Rue 2, 1200 Genève' &&
    /firm\/7$/.test(r.items[0].url) &&
    /Switzerland: found/.test(r.note) &&
    /"\^\[c[^\]]*\]\[a[^\]]*\]f\[e[^\]]*\] z/.test(sparql),
  { r, sparql },
);
const krs = {
  odpis: {
    naglowekA: { numerKRS: '0000000123', dataRejestracjiWKRS: '19.07.2001' },
    dane: {
      dzial1: {
        danePodmiotu: { nazwa: 'TESTOWA SPÓŁKA AKCYJNA', formaPrawna: 'SPÓŁKA AKCYJNA', identyfikatory: { nip: '5' } },
        siedzibaIAdres: {
          adres: { ulica: 'PRÓBNA', nrDomu: '7', miejscowosc: 'PŁOCK', kodPocztowy: '09-411' },
          adresStronyInternetowej: 'WWW.TESTOWA.EXAMPLE',
        },
        kapital: { wysokoscKapitaluZakladowego: { wartosc: '1451177,50', waluta: 'PLN' } },
      },
      dzial2: { reprezentacja: { sklad: [{ nazwisko: 'SECRET' }] } },
    },
  },
};
r = await run('registers', 'org', 'Testowa SA', {
  ...quiet,
  'ld.admin.ch': { results: { bindings: [] } },
  'api.gleif.org': entity('TESTOWA SPÓŁKA AKCYJNA', '0000000123'),
  'api-krs.ms.gov.pl': krs,
});
check(
  'Poland: read by the number that the list of legal entity numbers has, without the people in it',
  r.items[0]?.label === 'TESTOWA SPÓŁKA AKCYJNA (Poland 0000000123)' &&
    r.items[0].facts.Address === 'Próbna 7, 09-411 Płock' &&
    r.items[0].facts.Registered === '2001-07-19' &&
    r.items[0].facts['Share capital'] === '1,451,177.5 PLN' &&
    !/SECRET/i.test(JSON.stringify(r)),
  r,
);
r = await run('registers', 'org', 'Some name', { 'api-krs.ms.gov.pl': krs }, { facts: { 'Company number': 'PL 0000000123' } });
check(
  'Poland: a company with its number is read at once',
  /read by its number/.test(r.note) && /Testowa/i.test(r.facts['Name in the register']),
  r,
);
r = await run('overseas', 'org', 'Empresa Teste', {
  'data.gov.il': { result: { total: 0, records: [] } },
  'data.gov.sg': { result: { total: 0, records: [] } },
  'datos.gov.co': [],
  'api.gleif.org': entity('EMPRESA TESTE S.A.', '12.345.678/0001-90'),
  'brasilapi.com.br/api/cnpj/v1/12345678000190': {
    razao_social: 'EMPRESA TESTE S.A.',
    cnpj: '12345678000190',
    logradouro: 'DO TESTE',
    descricao_tipo_de_logradouro: 'AVENIDA',
    numero: '65',
    municipio: 'RIO DE JANEIRO',
    uf: 'RJ',
    descricao_situacao_cadastral: 'ATIVA',
    data_inicio_atividade: '1966-09-28',
    qsa: [{ nome_socio: 'ANA SECRET' }],
  },
});
check(
  'Brazil: read by number, without the names of its owners',
  labels(r) === 'EMPRESA TESTE S.A. (Brazil 12345678000190)' &&
    r.items[0].facts.Address === 'Avenida Do Teste 65, Rio De Janeiro, RJ' &&
    !r.items[0].facts.Closed &&
    !/SECRET/.test(JSON.stringify(r)),
  r,
);

/* the same username on other sites */
r = await run('sweep', 'username', 'testorg', {
  'getProfile?actor=testorg.bsky.social': { status: 400, body: '{}' },
  searchActors: {
    actors: [
      { handle: 'testorg.gov', displayName: 'Test Organisation' },
      { handle: 'fan-of-testorg.bsky.social' },
      { handle: 'other.example', displayName: 'testorg' },
    ],
  },
  'codeforces.com': {
    status: 200,
    body: JSON.stringify({ status: 'OK', result: [{ handle: 'TestOrg', registrationTimeSeconds: 1.5e9 }] }),
  },
  'inaturalist.org': { results: [{ login: 'testorganism' }] },
  'speedrun.com': { data: [] },
  'mixcloud.com': bad,
  'gitlab.com': [],
  'hacker-news': 'null',
  'keybase.io': { them: [null] },
  'wikipedia.org': { query: { users: [{ missing: '' }] } },
  'stackexchange.com': { items: [] },
  'https://': { status: 404, body: '{}' },
});
check(
  'username: an organisation that uses its own website as its name on Bluesky is found, and nobody who is only called like it',
  r.items
    .map(i => i.label)
    .sort()
    .join(' | ') === 'Bluesky: testorg.gov | Codeforces: testorg',
  r.items,
);
check(
  'username: a silent site is not counted as an answer',
  /^2 of the 20 sites that answered/.test(r.note) && r.failed.map(f => f.site).join() === 'Mixcloud',
  [r.note, r.failed],
);
r = await p.evaluate(async () => {
  const { BYHAND } = await import('./js/inv/accounts.js');
  return BYHAND.map(([, at]) => at('a b'));
});
check(
  'username: a link for each site that gives an app no answer',
  r.length > 9 && r.every(u => /^https:\/\/\S+a%20b/.test(u)),
  r,
);

/* flights and aircraft */
const airport = (name, iata_code, latitude, longitude) => ({
  name,
  iata_code,
  latitude,
  longitude,
  municipality: 'Town',
  country_name: 'Land',
});
r = await run('route', 'flight', 'XT 123', {
  'v0/callsign/XT123': {
    response: {
      flightroute: {
        callsign_iata: 'XT123',
        callsign_icao: 'XTA123',
        airline: { name: 'Test Air', iata: 'XT', icao: 'XTA', country: 'Land', callsign: 'TESTY' },
        origin: airport('First Airport', 'AAA', 10, 20),
        destination: airport('Second Airport', 'BBB', 30, 40),
      },
    },
  },
});
check(
  'a flight: who flies it, from where and to where, with the line for the map',
  r.items.map(i => `${i.rel} ${i.label}`).join(' | ') ===
    'flown by Test Air | leaves from First Airport (AAA) | flies to Second Airport (BBB)' &&
    r.items[1].at.join() === '10,20' &&
    JSON.stringify(r.route) === '[[20,10],[40,30]]' &&
    r.facts['Call sign on the radio'] === 'XTA123',
  r,
);
r = await run('route', 'flight', 'XT999', { 'v0/callsign/XT999': { status: 404, body: '{"response":"unknown callsign"}' } });
check('a flight that the list does not know is said to be so', /does not know this flight/.test(r.note) && !r.error, r);
r = await run(
  'plane',
  'aircraft',
  'ZABEEL03',
  {
    'v0/aircraft/896459': {
      response: { aircraft: { type: 'A380', registration: 'A6-TST', mode_s: '896459', registered_owner: 'Test Air' } },
    },
  },
  { facts: { 'Transponder code': '896459', 'Call sign': 'BAW117' } },
);
check(
  'an aircraft from the map without a registration is asked for by its transponder code, and its call sign is a flight',
  r.facts.Registration === 'A6-TST' && labels(r) === 'BAW117 | Test Air' && r.items[0].kind === 'flight',
  r,
);

/* US states: one question for each state, in the right words */
r = await run('states', 'org', "O'Neil 100% Foods, Inc.", {
  'data.ny.gov': [
    {
      current_entity_name: "O'NEIL 100% FOODS, INC.",
      dos_id: '1',
      jurisdiction: 'ENGLAND',
      initial_dos_filing_date: '1999-05-06T00:00:00.000',
      county: 'Kings',
    },
    { current_entity_name: "O'NEIL 100% FOODS INCOME FUND", dos_id: '2' },
  ],
  'data.colorado.gov': [
    { entityname: "O'Neil 100% Foods LLC, Dissolved July 27, 2006", entityid: '3', entitystatus: 'Voluntarily Dissolved' },
    { entityname: "O'Neil 100% Foods LLC", entityid: '4', entitystatus: 'Good Standing', jurisdictonofformation: 'DE' },
  ],
  'data.oregon.gov': [
    {
      business_name: "O'NEIL 100% FOODS CORP.",
      registry_number: '5',
      address: '1 A ST',
      city: 'SALEM',
      state: 'OR',
      jurisdiction: 'ON',
    },
    { business_name: "O'NEIL 100% FOODS CORP.", registry_number: '5', address: '2 B ST', city: 'SALEM', state: 'OR' },
  ],
  'data.ct.gov': [],
  'data.texas.gov': bad,
});
check(
  'US states: the company of that name, the open one before the dissolved one, each once',
  r.items
    .map(i => i.label)
    .sort()
    .join(' | ') ===
    "O'NEIL 100% FOODS CORP. (Oregon 5) | O'NEIL 100% FOODS, INC. (New York 1) | O'Neil 100% Foods LLC (Colorado 4)" &&
    r.items.every(i => i.rel === 'may be') &&
    /Connecticut: none/.test(r.note) &&
    r.failed.length === 1,
  r,
);
check(
  'the law a company was set up under is written out, where the states write two letters or capitals',
  r.items
    .map(i => i.facts['Set up under the law of'])
    .sort()
    .join(' | ') === 'Delaware, United States | England | Ontario, Canada',
  r.items.map(i => i.facts),
);
{
  const q = new URL(asked.find(u => /data\.ny/.test(u))).searchParams.get('$where'),
    o = new URL(asked.find(u => /oregon/.test(u))).searchParams;
  check(
    'a quote or a % in a name cannot change the question',
    q.includes("like 'O''NEIL 100  FOODS'") && !/%[^']/.test(q.replace(/L%L%C%|L%L/g, '')),
    q,
  );
  check(
    'names of people are not asked for in Oregon',
    !/first_name|last_name/.test(o.get('$select')) && !/AGENT/.test(o.get('$where')),
    o.toString(),
  );
  check(
    'nor who owns a company by sex or descent in Connecticut',
    !/women|minority|veteran|\*/i.test(asked.find(u => /data\.ct/.test(u))),
    asked,
  );
}
r = await run('overseas', 'org', 'Zork', {
  'data.gov.il': { result: { total: 0, records: [] } },
  'data.gov.sg': { result: { total: 0, records: [] } },
  'datos.gov.co': [
    {
      razon_social: 'ZORK S.A, ADEMÁS PODRÁ GIRAR BAJO LA DENOMINACIÓN BANCO DE ZORK S.A.',
      nit: '8',
      estado_matricula: 'ACTIVA',
    },
  ],
});
check(
  'Colombia: other names in the same field do not hide the company',
  labels(r) === 'ZORK S.A (Colombia 8)' && /BANCO DE ZORK/.test(r.items[0].facts['Name in full']),
  r,
);
r = await run('overseas', 'org', 'Zork Bank', {
  'data.gov.il': {
    result: {
      total: 2,
      records: [
        {
          'שם באנגלית': 'ZORK BANK LTD.',
          'שם חברה': 'זורק בע~מ',
          'מספר חברה': 51,
          'סטטוס חברה': 'פעילה',
          'תאריך התאגדות': '05/03/1958',
        },
        { 'שם באנגלית': 'ZORK BANK LEASING LTD.', 'מספר חברה': 52 },
      ],
    },
  },
  'data.gov.sg': {
    result: { total: 1, records: [{ entity_name: 'ZORK BANK PTE. LTD.', uen: '7K', uen_status_desc: 'Deregistered' }] },
  },
  'datos.gov.co': [{ razon_social: 'ZORK BANK S A S', nit: '9', estado_matricula: 'ACTIVA', representante_legal: 'ANA RUIZ' }],
});
check(
  'Israel, Singapore, Colombia: legal forms of each country aside',
  r.items
    .map(i => i.label)
    .sort()
    .join(' | ') ===
    'Ana Ruiz | ZORK BANK LTD. (Israel 51) | ZORK BANK PTE. LTD. (Singapore 7K) | ZORK BANK S A S (Colombia 9)' &&
    r.items.find(i => /Israel/.test(i.label)).facts.Registered === '1958-03-05' &&
    r.items.find(i => /Singapore/.test(i.label)).facts.Closed === 'Deregistered',
  r,
);
check(
  'Colombia is only asked about companies, and never for the number of a person',
  asked.some(u => /PERSONA\+NATURAL/.test(u)) && !asked.some(u => /numero_identificacion/.test(u)),
  asked,
);

/* offices and courts */
const feed = (last, ...titles) => ({
  status: 200,
  contentType: 'application/atom+xml',
  body: `<feed xmlns="http://www.w3.org/2005/Atom"><link href="https://x.example/atom.xml?page=${last}" rel="last"/>${titles
    .map(
      (t, i) =>
        `<entry><title>${t}</title><link href="https://x.example/r${i}" rel="alternate"/><published>2026-12-04T00:00:00+00:00</published><author><name>High Court</name></author><link href="https://x.example/r${i}.xml" rel="alternate" type="application/akn+xml"/></entry>`,
    )
    .join('')}</feed>`,
});
r = await run('records', 'org', 'Zork Bank Inc', {
  'api.fdic.gov': {
    data: [
      { data: { NAME: 'Zork Bank', CERT: 7, ACTIVE: 0, ENDEFYMD: '03/10/2023', ESTYMD: '10/17/1983', ASSET: 209026000 } },
      { data: { NAME: 'Bridge Zork Bank', CERT: 8, ACTIVE: 1 } },
    ],
  },
  'drug/enforcement': {
    meta: { results: { total: 12 } },
    results: [
      {
        recall_number: 'D-1',
        recalling_firm: 'Zork Bank, Inc.',
        product_description: 'Pill',
        report_date: '20261028',
        classification: 'Class I',
      },
      { recall_number: 'D-2', recalling_firm: 'Zork Bank Foods', product_description: 'Pill', report_date: '20261029' },
      { recall_number: 'D-3', recalling_firm: 'Someone else', product_description: 'Pill', report_date: '20261030' },
    ],
  },
  'device/enforcement': { status: 404, body: '{}' },
  'food/enforcement': bad,
  'echodata.epa.gov': { Results: { QueryRows: '4', V3Rows: '2', TotalPenalties: '$1,250' } },
  'caselaw.nationalarchives': feed(3, 'Zork Bank Ltd &amp; Anor v Crown', 'Azork Banking v Crown'),
});
check(
  'a bank that failed says when',
  r.items[0].label === 'Zork Bank (US bank 7)' && r.items[0].facts.Closed === '2023-03-10' && !labels(r).includes('Bridge'),
  r,
);
check(
  'recalls: surest where the name is the same, none of other firms, and the gap is told',
  labels(r).includes('Recall D-2: Pill | Recall D-1: Pill') &&
    !labels(r).includes('D-3') &&
    r.items.find(i => /D-1/.test(i.label)).c === 3 &&
    r.items.find(i => /D-2/.test(i.label)).c === 1 &&
    /12 recalls/.test(r.note) &&
    r.failed.length === 1,
  r,
);
check(
  'polluting sites are counted by a name that only holds the words, and that is said',
  /4 with .Zork Bank/.test(r.facts['US sites under environmental law']) && /may belong to others/.test(r.note),
  r,
);
check(
  'court rulings: only with the name among the parties, with a link to the page',
  r.items.filter(i => i.kind === 'document').length === 1 &&
    r.items.at(-1).label === 'Zork Bank Ltd & Anor v Crown' &&
    r.items.at(-1).url === 'https://x.example/r0' &&
    /more than 20/.test(r.note),
  r,
);
const bank = (NAME, CERT, ACTIVE, ASSET, NAMEHCR = '') => ({ data: { NAME, CERT, ACTIVE, ASSET, NAMEHCR } }),
  bankOf = (label, ...l) => run('records', 'org', label, { 'api.fdic.gov': { data: l } });
r = await bankOf(
  'Quill Morris & Co.',
  bank('Quill Morris Bank Old, National Association', 1, 0, 9e9),
  bank('Quill Morris Bank, National Association', 2, 1, 4e9, 'QUILL MORRIS&CO'),
  bank('Quill Morris Limited', 3, 0, 8e5),
  bank('Harbour Trust', 4, 1, 5e6, 'QUILL MORRIS&CO'),
  bank('Friends of Quill Morris Bank', 5, 1, 7e6),
);
check(
  'a bank is found by its short name, the open one first, and closed namesakes are only counted',
  labels(r) === 'Quill Morris Bank, National Association (US bank 2) | Harbour Trust (US bank 4)' &&
    r.items[0].rel === 'may be' &&
    r.items[1].rel === 'may own' &&
    /^2 insured US banks of this name or group; 2 more closed or merged\. 1 other bank has these words/.test(r.note) &&
    asked.some(u => /NAME%3A%22Quill%20Morris%22/.test(u)),
  [r, asked],
);
r = await bankOf('QXBC', bank('QXBC Bank USA, National Association', 1, 1, 5), bank('Quex State Bank', 2, 1, 9));
check(
  'a single word is asked without quotation marks, and a mere likeness is no hit',
  labels(r) === 'QXBC Bank USA, National Association (US bank 1)' && asked.some(u => /NAME%3AQXBC$/.test(u)),
  [r, asked],
);
r = await run('records', 'org', 'Nobody Knows Ltd', {});
check('offices that are all silent are an error', /None of the offices/.test(r.error || ''), r);
r = await run('web', 'org', 'Boxwood', {
  mwmbl: [
    { url: 'https://a.example/', title: [{ value: 'The ' }, { value: 'Boxwood', is_bold: true }], extract: [], source: 'x' },
    { url: 'https://b.example/', title: [{ value: 'box wood' }], extract: [], source: 'x' },
  ],
});
check(
  'web search: only pages with the name, and it says how small the index is',
  labels(r) === 'https://a.example/' && /small/.test(r.note),
  r,
);

/* ---- phones, wallets, keys ---- */
const calls = await p.evaluate(async () => {
  const { phoneCountry } = await import('./js/inv/lookups.js');
  return [
    '+1 416 555 0100',
    '+1 212 555 0100',
    '(212) 555-0100',
    '+1 876 555 0100',
    '+7 701 123 4567',
    '+7 495 123 4567',
    '+44 1534 555010',
    '+358 9 1234567',
    '020 7946 0000',
    '+870 773 123456',
    '+1 800 555 0100',
    '+999 123456789',
  ].map(x => phoneCountry(x).cc || 'none');
});
check('countries of phone numbers', calls.join() === 'CA,US,US,JM,KZ,RU,JE,FI,none,none,none,none', calls);
const eth = '0x' + 'a'.repeat(64);
r = await run('wallet', 'crypto', eth, {
  getTxInfo: { timestamp: 1438918233, success: true, from: '0x' + 'b'.repeat(40), to: '0x' + 'c'.repeat(40), value: 1 },
});
check('an Ethereum movement gives both sides', r.items.length === 2 && r.items[0].rel === 'sent by', r);
const purse = (code, info, more) =>
  run('wallet', 'crypto', '0x' + 'd'.repeat(39) + code.length.toString(16).at(-1), {
    getAddressInfo: { ETH: { balance: 1 }, contractInfo: {}, tokens: Array(100).fill({}), ...info },
    getAddressTransactions: [],
    publicnode: [
      { id: 2, result: '0x1f' },
      { id: 1, result: code },
    ],
    ...more,
  });
r = await purse('0x');
check(
  'an ordinary Ethereum wallet is not called a contract, and the most tokens that are listed is not their number',
  /ordinary wallet, not/.test(r.facts['What it is']) &&
    r.facts['Movements sent by it'] === '31' &&
    r.facts['Kinds of token'] === 'at least 100',
  r,
);
r = await purse('0x6080604052', { tokens: [] });
check('one with a program is', /^A contract/.test(r.facts['What it is']) && !r.facts['Movements sent by it'], r);
r = await purse('0xef0100' + 'ab'.repeat(20));
check('one that borrows a program is still a wallet', /^An ordinary wallet that uses/.test(r.facts['What it is']), r);
r = await purse('0x00', { contractInfo: {} }, { publicnode: bad });
check(
  'without an answer from the network nothing is claimed',
  r.facts['What it is'] === '' && r.failed.some(f => /PublicNode/.test(f.site)),
  r,
);
r = await purse('0x000', { contractInfo: { creatorAddress: '0x1' } }, { publicnode: bad });
check('unless Ethplorer knows who made it', /^A contract/.test(r.facts['What it is']), r);
r = await run('wallet', 'crypto', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', {
  '/txs': [{ vin: [], vout: [{ scriptpubkey_address: 'X1' }, { scriptpubkey_address: 'X1' }], status: { block_time: 1.7e9 } }],
  'mempool.space': { chain_stats: { funded_txo_sum: 2e8, spent_txo_sum: 1e8, tx_count: 900 } },
});
check(
  'a wallet says how many movements were read',
  /newest 1 of 900/.test(r.note) && r.items[0].rel === 'in 1 shared movement',
  r,
);

/* ---- wallets: lists of crime, names, shared wallets ---- */
{
  const FLAG = 'Partners on a sanctions or ransomware list',
    pay = (...to) => ({
      vin: [{ prevout: { scriptpubkey_address: coldBTC } }],
      vout: to.map(a => ({ scriptpubkey_address: a })),
      status: { block_time: 1.7e9 },
    }),
    plain = i => '1Plain' + 'abcdefghijk'[i].repeat(28),
    chain = {
      '/txs': [...Array.from({ length: 11 }, (_, i) => pay(plain(i), plain(i))), pay(plain(0)), pay(oldBTC, badBTC)],
      'mempool.space': { chain_stats: { funded_txo_sum: 2e8, spent_txo_sum: 1e8, tx_count: 13 } },
    };
  r = await run('wallet', 'crypto', coldBTC, chain);
  check(
    'a list that does not load is never "none"',
    !r.facts[FLAG] && r.failed?.some(f => /Ransomwhere/.test(f.site)) && /EVIL EXCHANGE/.test(r.items[0].facts['On a list']),
    r,
  );
  await file(
    'wallets',
    {
      families: ['', 'Lockit'],
      rows: [
        [badBTC.slice(-12), 1, 609725, 2, '2020-05-22'],
        ['QQQQQQQQQQQQ', 0],
      ],
    },
    { asOf: '2024-10-29' },
  );
  r = await run('wallet', 'crypto', coldBTC, chain);
  check(
    'partners on a list come first and are named',
    r.facts[FLAG] === '2 of 13' &&
      r.items.length === 8 &&
      /EVIL EXCHANGE, on the US sanctions list/.test(r.items[0].facts['On a list']) &&
      /Took payments for Lockit ransomware/.test(r.items[1].facts['On a list']) &&
      !r.items[2].facts['On a list'],
    r,
  );
  r = await run('extorted', 'crypto', badBTC);
  check(
    'an address that took ransoms is told, with the sum',
    r.facts.Ransomware === 'Lockit' &&
      /2 payments, \$609,725/.test(r.facts['Ransoms taken']) &&
      r.items[0]?.kind === 'malware' &&
      !asked.length,
    r,
  );
  r = await run('extorted', 'crypto', coldBTC);
  check(
    'one that is not on the list is not cleared',
    !r.items.length && /2 Bitcoin addresses.*29 Oct 2024.*not clear/.test(r.note),
    r.note,
  );
  r = await run('extorted', 'crypto', '0x' + 'a'.repeat(40));
  check('other coins are not asked about there', r.skipped && /only Bitcoin/.test(r.note), r);

  const shared = (label, total, ...more) => ({
    'address-lookup': { found: true, label, wallet_id: 'w1' },
    'wallet-addresses': {
      addresses_count: total,
      addresses: [coldBTC, ...more].map((address, i) => ({ address, incoming_txs: i })),
    },
  });
  r = await run('holder', 'crypto', coldBTC, shared(undefined, 3, plain(1), plain(2)));
  check(
    'other addresses of the same wallet, the most used first, and never the address itself',
    r.items.map(i => i.label).join() === [plain(2), plain(1)].join() &&
      r.items[0].rel === 'same wallet as' &&
      r.facts['Addresses in the wallet'] === '3',
    r,
  );
  check('the service is not told who asks', asked.length === 2 && asked.every(u => /caller=browser/.test(u)), asked);
  r = await run('holder', 'crypto', oldBTC, shared('Shop.example', 5000, plain(1)), {}, { fresh: true });
  check(
    'a wallet with a name gives the name, not the money of strangers',
    labels(r) === 'Shop.example' && /2016/.test(r.note),
    r,
  );
  r = await run('holder', 'crypto', badBTC, shared('CoinJoinMess', 9e6), {}, { fresh: true });
  check('mixed money belongs to nobody known', !r.items.length && /CoinJoin/.test(r.note) && asked.length === 1, r);
  r = await run('holder', 'crypto', 'Some-Name.eth', { ensideas: { address: '0x' + 'A'.repeat(40), name: 'some-name.eth' } });
  check('a name gives its address', r.items[0]?.rel === 'points to' && r.items[0].c === 3 && /some-name\.eth/.test(asked[0]), [
    r,
    asked,
  ]);
  r = await run('holder', 'crypto', 'nobody-here.eth', { ensideas: { address: null, name: 'nobody-here.eth' } });
  check('a name that nobody holds is told', !r.items.length && /points to no address/.test(r.note), r);
  r = await run('holder', 'crypto', '0x' + 'A'.repeat(40), { ensideas: { address: '0x', name: 'some-name.eth' } });
  check('a name chosen by the holder is only likely', r.items[0]?.c === 2 && /proves nothing/.test(r.note), r);
  for (const id of ['wallet', 'lists'])
    check(
      `${id}: a name must first become an address`,
      /address behind/.test((await run(id, 'crypto', 'some-name.eth')).note) && !asked.length,
    );
}
await p.evaluate(async () => (await import('./js/core/store.js')).secret.set?.('shodan', 'TOPSECRET'));
r = await run('state', 'country', 'Atlantis');
check('an unknown country asks nobody', /not a country name/.test(r.note) && !asked.length, r);
const encoded = await p.evaluate(async () => {
  const { outs } = await import('./js/inv/lookups.js');
  return outs({ kind: 'domain', label: 'a b/?x=1&y#z' })
    .concat(outs({ kind: 'org', label: 'A&B #1' }))
    .filter(([, u]) => /[ #]z|&y|A&B| /.test(u))
    .map(([t]) => t);
});
check('links to other sites carry the text safely', !encoded.length, encoded);
const stop = await p.evaluate(async () => {
  const { byId } = await import('./js/inv/lookups.js'),
    c = new AbortController();
  setTimeout(() => c.abort(), 30);
  return byId('wayback')
    .run({ kind: 'domain', label: 'slow.example.org', facts: {} }, { signal: c.signal })
    .then(
      () => 'went on',
      e => e.name,
    );
});
check('a lookup can be stopped', stop === 'AbortError', stop);
const unsaid = await p.evaluate(() => [...new Set(window.unsaid || [])]);
check('a lookup with several sources says who said what', !unsaid.length, unsaid.slice(0, 8));
const real = errs.filter(e => !/^missing https/.test(e)); // the made-up answers above contain a few 404s on purpose
check('no page errors', !real.length, real.join(' | '));
await br.close();
close();
done();
