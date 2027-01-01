import { h, set, panel, btn, table, num, day, when, toast, plural, spinner, regionName, serverState, tabs } from '../core/dom.js';
import { lineChart, bars, countBy } from '../core/charts.js';
import { get, snap, hasRelay } from '../core/net.js';
import * as G from './model.js';
import { clean } from './model.js';
import { guess, kindWord, valid, regBase, numberOf, ways, SAMPLE } from './kinds.js';
import { byId, pagesLeft, leakDay, companyOf } from './lookups.js';
import { listsOf } from './companies.js';
import { results } from './results.js';
import { aboutNumber } from './ships.js';
import { copyOf, newsint, socmint } from './stream.js';
import { isMilitary, planeType } from '../map/planes.js';
import { aloft } from '../map/aloft.js';
/** Copies this site keeps that a lookup reads. They are fetched while the name is being typed. */
const COPIES = {
  spend: 'contractors',
  lists: 'sanctions',
  atlas: 'atlas',
  ransom: 'claims',
  c2: 'c2',
  news: 'news',
  extorted: 'wallets',
};
/** Lookups that are not ticked at first: one may be asked five times a day, the other takes up to a minute. */
const OFF = new Set(['loads', 'certhistory']);
/* Each search: [kind, title, placeholder, lookups] */
const T = {
  identity: [
    'People',
    'Accounts, public figures, email addresses, number prefixes and vehicles. Only public sources; results matched by name alone say so.',
    [
      ['username', 'Username', 'such as torvalds', ['sweep', 'ghub']],
      ['person', 'Public figure', 'Full name', ['wdperson', 'openalex', 'lists', 'icij', 'wiki', 'news']],
      ['email', 'Email address', 'name@example.org', ['todomain', 'leaks']],
      ['phone', 'Phone number', '+44 20 …', ['phone']],
      ['vehicle', 'Vehicle', 'VIN, or a Dutch plate such as 18-BXP-9', ['vin', 'plate']],
    ],
  ],
  network: [
    'Websites',
    'What a website, address or network is made of, and what it connects to. Read from public registers; MDN and Microlink open the website’s front page for you, so the site does not see you.',
    [
      [
        'domain',
        'Website',
        'example.org',
        [
          'behind',
          'dns',
          'loads',
          'permits',
          'rdap',
          'certs',
          'certhistory',
          'wayback',
          'breach',
          'phish',
          'rank',
          'neighbours',
          'mentions',
        ],
      ],
      ['ip', 'IP address', '8.8.8.8', ['ipwho', 'iprdap', 'ptr', 'internetdb', 'neighbours', 'tor', 'c2']],
      ['asn', 'Network number', 'AS13335', ['asn']],
    ],
  ],
  corporate: [
    'Companies',
    'Who owns a company, who runs it, what it files, who pays it, and which lists it is on. Also what is known about a crypto wallet.',
    [
      [
        'org',
        'Company',
        'Company name',
        [
          'wdorg',
          'gleif',
          'registers',
          'states',
          'overseas',
          'littlesis',
          'sec',
          'spend',
          'records',
          'lists',
          'icij',
          'frreg',
          'atlas',
          'wiki',
        ],
      ],
      ['person', 'Director or owner', 'Full name', ['wdperson', 'littlesis', 'openalex', 'lists', 'icij', 'frreg']],
      ['crypto', 'Crypto wallet', 'Address, or a name such as example.eth', ['holder', 'lists', 'extorted', 'wallet']],
    ],
  ],
  threat: [
    'Threats',
    'Security flaws, bad addresses, breaches and ransomware claims.',
    [
      ['ip', 'Suspicious IP address', '185.220.101.1', ['c2', 'tor', 'internetdb', 'ipwho', 'iprdap']],
      ['domain', 'Website', 'example.org', ['phish', 'breach', 'ransom', 'behind', 'dns', 'rdap']],
      ['cve', 'Security flaw (CVE)', 'CVE-2024-3400', ['cve']],
      ['org', 'Company named by a gang?', 'Company name', ['ransom']],
      ['hash', 'File hash', 'MD5, SHA-1 or SHA-256', ['scanned']],
    ],
    ['Current lists', threatLists],
  ],
  marint: [
    'Ships',
    'Ships, ports and straits. The Map shows live ships near Finland. Elsewhere live positions need a paid or registered feed, so those open on the tracking sites.',
    [['vessel', 'Ship name, IMO or MMSI number', 'IMO 9074729', ['lists', 'wiki', 'news']]],
    ['Ships, straits and ports', marine],
  ],
  airint: [
    'Aircraft',
    'Who owns an aircraft, where a flight goes, and which military aircraft are in the air.',
    [
      ['aircraft', 'Registration or transponder code', 'D-AIMA', ['plane', 'lists']],
      ['flight', 'Flight number', 'BA117', ['route']],
    ],
    ['Military aircraft', air],
  ],
};
/** Searches in another part of Investigate. */
async function elsewhereAsk(tab, kind, text) {
  location.hash = '#/investigate/' + tab;
  (await import('./desk.js')).ask(tab, kind, text);
}
/* Words for a kind of thing inside a sentence. Only kinds that a text shows by its form alone. */
const SAID = {
  hash: 'the fingerprint of a file',
  bank: 'a bank account number',
  ip: 'an IP address',
  domain: 'a website',
  url: 'the address of a page',
  email: 'an email address',
  cve: 'the number of a security flaw',
  crypto: 'the address of a crypto wallet',
  asn: 'a network number',
  phone: 'a phone number',
  vehicle: 'a vehicle number',
  aircraft: 'an aircraft registration',
  flight: 'a flight number',
  vessel: 'the number of a ship',
};
/** Kinds that no name of a person, company or ship looks like. */
const PLAIN = ['hash', 'ip', 'email', 'cve', 'crypto', 'asn'],
  /* "Booking.com" is a company and a website. Written like this it is the website. */
  ADDRESS = /^(https?:\/\/|www\.)/i;
/**
 * What to search for when a text does not belong in the search it was typed in: { kind, text, search, home } or { bad }.
 * Null when it belongs there. home: the screen that has the search, when it is another one.
 */
function elsewhere(id, [kind], text) {
  let to = guess(text);
  if (to === kind) return null;
  const no = numberOf(text);
  if (no && !PLAIN.includes(no.kind))
    for (const home of [id, ...Object.keys(T).filter(t => t !== id)]) {
      const search = T[home][2].find(s => s[0] === no.kind);
      if (search) return { kind: no.kind, text, search, said: no.what, home: home === id ? '' : T[home][0] };
    }
  const fits =
    kind in SAMPLE
      ? valid(kind, clean(kind, text)) && !(PLAIN.includes(to) && kind !== 'crypto')
      : !PLAIN.includes(to) && !(SAID[to] && ADDRESS.test(text));
  if (fits) return null;
  let v = text;
  if (to === 'url') [to, v] = ['domain', clean('domain', text)];
  if (SAID[to])
    for (const home of [id, ...Object.keys(T).filter(t => t !== id)]) {
      const search = T[home][2].find(s => s[0] === to);
      if (search) return { kind: to, text: clean(to, v), search, home: home === id ? '' : T[home][0] };
    }
  return kind in SAMPLE ? { bad: true } : null;
}
/** A word for a web address that is searched as the name of a company, where no lookup would know it by that. */
const byName = ([kind, , , ids], text) =>
  kind === 'org' && guess(text) === 'domain' && !ids.every(l => byId(l).kinds?.includes('domain'))
    ? `Searched as the name of a company. Registers rarely hold web addresses, so try the name alone too, such as “${regBase(text).split('.')[0]}”.`
    : '';
export function intelTab(id) {
  if (id === 'socmint') return socmint();
  if (id === 'newsint') return newsint();
  const [title, intro, searches, extra] = T[id],
    res = results(title);
  let cur = searches[0],
    count = () => {}; // says how many pages can still be opened today
  addEventListener('hb:pages', () => count());
  const box = h('div'),
    say = h('p', { class: 'note warn', role: 'status', hidden: true }),
    tb = tabs(
      searches.map((s, i) => [i, s[1]]),
      0,
      i => {
        cur = searches[i];
        form();
      },
    ),
    tell = (t, ...more) => {
      set(say, t, more);
      say.hidden = !t;
    },
    /** What else the text can be searched as, each one press away. */
    instead = text =>
      h(
        'span',
        { class: 'tries' },
        ways(text).kinds.flatMap(k => {
          const home =
            k === 'place' ? 'around' : [id, ...Object.keys(T).filter(t => t !== id)].find(t => T[t][2].some(s => s[0] === k));
          return home
            ? btn(`Search it as: ${kindWord(k)}`, () => (home === id ? ask(k, text) : elsewhereAsk(home, k, text)), 'sm') // prettier-ignore
            : [];
        }),
        btn('Look in the news', () => elsewhereAsk('newsint', '', text), 'sm'),
      );
  /** Searches for the thing that a number belongs to. Of a company the number gives the name first, and then all know it. */
  async function numbered(text, ids, why = '', no = numberOf(text)) {
    if (no.kind !== 'org')
      return res.run(no.kind, no.label, ids, { why: [why, no.note].filter(Boolean).join(' '), given: no.facts });
    say.textContent = `This is ${no.what}. Asking whose it is…`;
    say.hidden = false;
    try {
      const who = await companyOf(no);
      if (!who) return tell(`This looks like ${no.what}, but the register does not know it. Check it for a typing slip.`);
      tell('');
      await res.run('org', who.label, ids, { why: `${no.label} is ${no.what}: ${who.label}.`, given: who.facts });
    } catch (e) {
      tell(`This looks like ${no.what}. Its register did not answer: ${e.message} Try again, or type the name.`);
    }
  }
  function form(text = '') {
    tell('');
    const early = () => navigator.connection?.saveData || cur[3].forEach(l => COPIES[l] && snap(COPIES[l]).catch(() => {})), // told when searched
      i = h('input', { placeholder: cur[2], 'aria-label': cur[1], autocomplete: 'off', value: text, onfocus: early }),
      ck = cur[3].map(l => [l, h('input', { type: 'checkbox', checked: !OFF.has(l) })]),
      left = h('span'),
      search = async () => {
        const text = i.value.trim();
        if (!clean(cur[0], text)) return toast(`Type something first, for example: ${cur[2]}`);
        const to = elsewhere(id, cur, text);
        if (to?.bad)
          return tell(
            `“${text.slice(0, 60)}” is not right for the search “${cur[1]}”. It should look like ${SAMPLE[cur[0]]}.${cur[0] === 'vehicle' ? ` This has ${plural(text.replace(/^VIN\b|[^\p{L}\p{N}]/giu, '').length, 'character')}.` : ''} Nothing was asked.`,
            instead(text),
          );
        if (to) {
          const why = `This looks like ${to.said || SAID[to.kind]}, so it was searched as one${to.home ? `, as under ${to.home}` : ''}.`,
            k = searches.indexOf(to.search);
          if (k >= 0) {
            cur = to.search;
            tb.pick(k);
            form(text);
          }
          const ids = to.search[3].filter(l => !OFF.has(l));
          return numberOf(to.text) ? numbered(to.text, ids, why) : res.run(to.kind, to.text, ids, { why });
        }
        if (!ck.some(c => c[1].checked)) return toast('Tick at least one source.');
        const also = cur[0] !== 'vehicle' && ways(text).maybe;
        tell(
          also && `This can also be a vehicle number. ${also.note}`,
          also && btn('Search it as: vehicle number', () => elsewhereAsk('identity', also.kind, text), 'sm'),
        );
        const ids = ck.filter(c => c[1].checked).map(c => c[0]);
        const no = numberOf(text) || (cur[0] === 'vehicle' ? numberOf('VIN ' + text) || numberOf('NL ' + text) : null);
        if (no?.kind === cur[0]) return numbered(text, ids, '', no);
        res.run(cur[0], clean(cur[0], text), ids, { why: byName(cur, text) });
      };
    count = () => {
      const p = pagesLeft();
      left.textContent = p ? `, ${p.left} of ${p.of} left today` : ', 5 a day';
    };
    count();
    set(
      box,
      h(
        'form',
        {
          class: 'col',
          onsubmit: e => {
            e.preventDefault();
            search();
          },
        },
        h('div', { class: 'row nowrap' }, i, btn('Search', null, 'hot', { type: 'submit' })),
        say,
        ck.map(([l, c]) =>
          h(
            'label',
            { class: 'ck from' },
            c,
            h('span', { class: 'grow' }, byId(l).name),
            h('span', { class: 'fine' }, byId(l).src, l === 'loads' && left),
          ),
        ),
      ),
    );
  }
  form();
  /** Searches for a text as if it had been typed here. Without one the cursor waits in the box. */
  function ask(kind, text) {
    const n = searches.findIndex(s => s[0] === kind);
    if (n >= 0) {
      tb.pick(n);
      cur = searches[n];
      form();
    }
    const i = box.querySelector('input');
    i.value = text;
    text ? i.form.requestSubmit() : i.focus();
  }
  const ex = extra && panel(extra[0], h('div'), { hide: false });
  if (extra) {
    ex.classList.add('fill');
    extra[1](ex.body);
  }
  const el = h(
    'div',
    { class: 'desk two' },
    h(
      'div',
      { class: 'stack' },
      panel(title, h('div', { class: 'col' }, h('p', { class: 'note' }, intro), tb, box), { hide: false }),
    ),
    h('div', { class: 'stack' }, res.el, ex),
  );
  el.ask = ask;
  return el;
}
const toG = (kind, label, o) => {
  G.step();
  const n = G.add(kind, label, o);
  G.changed();
  G.pick([n.id]);
  toast('Added to the graph');
};
/** Tabs whose content is loaded when it is looked at, with a failed one offering another try. views: key -> async () => content. */
function lists(b, names, views, note) {
  const out = h('div');
  let turn;
  const show = async k => {
    const me = (turn = {});
    set(out, spinner());
    let v;
    try {
      v = await views[k]();
    } catch (e) {
      v = [h('p', { class: 'err' }, e.message), btn('Try again', () => show(k), 'sm')];
    }
    if (turn === me) set(out, v);
  };
  set(b, tabs(names, names[0][0], show), note && h('p', { class: 'fine', style: { margin: '6px 0' } }, note), out);
  show(names[0][0]);
}
function threatLists(b) {
  const V = {
    rw: async () => {
      const s = await snap('ransomware');
      return [
        h('p', { class: 'fine' }, `Claims by the gangs themselves. ${copyOf({ ...s, note: '' })}`),
        h(
          'div',
          { class: 'cols2' },
          h(
            'div',
            h('h3', 'Most active gangs'),
            bars(
              countBy(s.data, r => r[1]),
              { max: 8 },
            ),
          ),
          h(
            'div',
            h('h3', 'Countries'),
            bars(
              countBy(s.data, r => regionName(r[2])),
              { max: 8 },
            ),
          ),
        ),
        table(
          [
            { t: 'When', f: r => day(r[4]) },
            { t: 'Victim', f: r => r[0] },
            { t: 'Gang', f: r => r[1] },
            { t: 'Country', f: r => regionName(r[2]) },
            { t: 'Sector', f: r => r[3] },
          ],
          s.data,
          {
            onpick: r => {
              G.step();
              const n = G.add('org', r[0], { by: 'ransomware.live' });
              G.add('malware', r[1], { by: 'ransomware.live' }, { node: n, rel: 'claims victim', maybe: true, back: true });
              G.changed();
              toast('Added to the graph');
            },
          },
        ),
      ];
    },
    c2: async () => {
      const s = await snap('c2');
      return [
        h('p', { class: 'fine' }, copyOf(s)),
        table(
          [
            { t: 'IP address', f: r => r[0] },
            { t: 'Malware', f: r => r[5] },
            { t: 'Network', f: r => r[3] },
            { t: 'Country', f: r => regionName(r[4]) },
            { t: 'State', f: r => serverState(r[2], r[7]) },
            { t: 'Last seen online', f: r => day(r[7]) },
          ],
          s.data,
          { onpick: r => toG('ip', r[0], { facts: { Malware: r[5] }, by: 'Feodo Tracker' }) },
        ),
      ];
    },
    kev: async () => {
      const s = await get('https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json', {
        src: 'CISA known exploited list',
        ttl: 36e5,
      });
      return table(
        [
          { t: 'Listed', f: x => day(x.dateAdded) },
          { t: 'Security flaw', f: x => h('div', h('b', x.cveID), ' ', x.vulnerabilityName) },
          { t: 'Maker', f: x => x.vendorProject },
          { t: 'Ransomware', f: x => (x.knownRansomwareCampaignUse === 'Known' ? h('span', { class: 'tag bad' }, 'Yes') : '') },
        ],
        [...s.vulnerabilities].sort((a, b) => b.dateAdded.localeCompare(a.dateAdded)),
        {
          max: 60,
          onpick: x => toG('cve', x.cveID, { facts: { Title: x.vulnerabilityName, 'What to do': x.requiredAction }, by: 'CISA' }),
        },
      );
    },
    br: async () => {
      const s = await get('https://haveibeenpwned.com/api/v3/breaches', { src: 'Have I Been Pwned', ttl: 36e5 });
      return table(
        [
          { t: 'Added', f: x => day(x.AddedDate) },
          { t: 'Site', f: x => x.Title },
          { t: 'Accounts', n: 1, f: x => num(x.PwnCount) },
          { t: 'What leaked', f: x => x.DataClasses.join(', ') },
        ],
        [...s].sort((a, b) => b.AddedDate.localeCompare(a.AddedDate)),
        {
          max: 60,
          onpick: x =>
            toG('event', x.Title + ' breach', {
              facts: { Date: leakDay(x.BreachDate), Accounts: num(x.PwnCount) },
              url: 'https://haveibeenpwned.com/Breach/' + x.Name,
              by: 'Have I Been Pwned',
            }),
        },
      );
    },
  };
  lists(
    b,
    [
      ['rw', 'Ransomware claims'],
      ['kev', 'Attacked security flaws'],
      ['br', 'Newest breaches'],
      ['c2', 'Botnet servers'],
    ],
    V,
    'Press a row to put it on the graph.',
  );
}
/** Programmes of the US list come as "IRAN] [NPWMD] [IFSR". */
const programmes = t =>
  String(t || '')
    .replace(/\]\s*\[/g, ', ')
    .replace(/[[\]]/g, '');
function marine(b) {
  const chk = h('input', { placeholder: 'IMO or MMSI number', 'aria-label': 'IMO or MMSI number', style: { maxWidth: '230px' } }),
    co = h('p', { class: 'note', role: 'status' }),
    body = h('div'),
    V = {
      lists: async () => {
        const s = await snap('sanctions'),
          v = s.data.filter(r => /vessel|ship/i.test(r[2]));
        return [
          h(
            'p',
            { class: 'fine' },
            `${num(v.length)} ships on the sanctions lists of the US, the UN and the UK; the EU keeps its ships in a law and not in its list. ${copyOf(s)} Press a row to put it on the graph.`,
          ),
          filter(
            v,
            r => [r[1], r[3], ...(r[4] || []), ...(r[6] || [])].join(' '),
            l =>
              table(
                [
                  { t: 'Ship', f: r => r[1] },
                  { t: 'IMO number', f: r => (r[6] || []).find(x => x.startsWith('IMO '))?.slice(4) },
                  { t: 'Lists', f: r => [...new Set(listsOf(r).map(x => x[0]))].join(', ') },
                  { t: 'Programme', f: r => programmes(r[3]) },
                  { t: 'Also known as', f: r => (r[4] || []).slice(0, 3).join('; ') },
                ],
                l,
                {
                  max: 100,
                  onpick: r =>
                    toG('vessel', r[1], {
                      facts: {
                        List: [...new Set(listsOf(r).map(x => x[0]))].join(', '),
                        Programme: programmes(r[3]),
                        'Also known as': (r[4] || []).join('; '),
                        ...Object.fromEntries(
                          (r[6] || []).map(x => /^(IMO|MMSI|Call sign) (.+)$/.exec(x)?.slice(1)).filter(Boolean),
                        ),
                      },
                      by:
                        { UN: 'UN Security Council', UK: 'UK Foreign Office', EU: 'European Commission' }[r[0]] ||
                        'US Treasury OFAC',
                    }),
                },
              ),
          ),
        ];
      },
      straits: async () => {
        const s = await snap('chokepoints'),
          out2 = h('div'),
          l = Object.entries(s.data)
            .filter(([, d]) => d.length)
            .map(([n, d]) => [n, d.slice(0, 7).reduce((a, x) => a + x[1], 0) / Math.min(7, d.length), null, d])
            .sort((a, c) => c[1] - a[1]),
          pick = r =>
            set(
              out2,
              h('h3', r[0] + ', ships a day'),
              lineChart({
                series: [
                  {
                    name: 'All ships',
                    color: 'var(--c1)',
                    points: r[3]
                      .slice()
                      .reverse()
                      .map(x => [Date.parse(x[0]), x[1]]),
                  },
                  {
                    name: 'Tankers',
                    color: 'var(--c2)',
                    points: r[3]
                      .slice()
                      .reverse()
                      .map(x => [Date.parse(x[0]), x[2]]),
                  },
                ],
              }),
            );
        pick(l[0]);
        return h(
          'div',
          { class: 'cols2' },
          h(
            'div',
            h('h3', 'Ships a day, average of the last 7 days in the data'),
            h('p', { class: 'fine' }, copyOf(s)),
            bars(l, { fmt: v => v.toFixed(0), onpick: pick, max: 28 }),
          ),
          out2,
        );
      },
      ports: async () => {
        const s = await snap('ports'),
          // the first two letters of a port's international code are its country
          land = r => regionName(String(r[6] || '').slice(0, 2));
        return [
          h('p', { class: 'fine' }, `${plural(s.data.length, 'port')}. ${copyOf(s)} Press a row to put it on the graph.`),
          filter(
            s.data,
            r => `${r[0]} ${land(r)}`,
            l =>
              table(
                [
                  { t: 'Port', f: r => r[0] },
                  { t: 'Country', f: land },
                  { t: 'Position', f: r => `${r[1]}, ${r[2]}` },
                ],
                l,
                {
                  max: 80,
                  onpick: r => toG('place', 'Port of ' + r[0], { lat: r[1], lon: r[2], by: s.source || 'List of ports' }),
                },
              ),
          ),
        ];
      },
    };
  chk.oninput = () => (co.textContent = aboutNumber(chk.value));
  lists(
    body,
    [
      ['lists', 'Sanctioned ships'],
      ['straits', 'Straits and canals'],
      ['ports', 'Ports'],
    ],
    V,
  );
  set(b, h('div', { class: 'row' }, h('b', 'Check a number'), chk, co), body);
}
function filter(rows, text, render) {
  const q = h('input', {
      type: 'search',
      placeholder: 'Filter',
      'aria-label': 'Filter',
      style: { maxWidth: '260px', margin: '6px 0' },
    }),
    out = h('div'),
    go = () => {
      const s = q.value.trim().toLowerCase();
      const l = s ? rows.filter(r => text(r).toLowerCase().includes(s)) : rows;
      set(out, l.length ? render(l) : h('p', { class: 'note' }, rows.length ? 'No row has these words.' : 'The list is empty.'));
    };
  q.oninput = go;
  go();
  return h('div', q, out);
}
function air(b) {
  const show = async () => {
    set(b, spinner());
    let s,
      missed = ''; // a live list was asked for and did not come: why
    try {
      if (hasRelay())
        s = await aloft()
          .then(f => ({
            live: true,
            by: f.name,
            more: f.note,
            data: f.list
              .filter(isMilitary)
              .map(a => [a.hex, (a.flight || '').trim(), a.r, a.t, a.lat, a.lon, a.alt_baro, a.gs, a.track]),
          }))
          .catch(e => {
            missed = e.message;
          });
      s ||= await snap('milair');
    } catch (e) {
      return set(b, h('p', { class: 'err' }, e.message), btn('Try again', show, 'sm'));
    }
    set(
      b,
      h(
        'div',
        { class: 'row' },
        h(
          'span',
          { class: 'note grow' },
          `${plural(s.data.length, 'military aircraft', 'military aircraft')} with their transponder on${s.hidden ? `, and ${num(s.hidden)} more that do not say where they are` : ''}. ${missed ? `The live list did not come (${missed}). ` : ''}${s.live ? `Live${s.more ? `. ${s.more}` : ''}.` : copyOf(s)}`,
        ),
        (s.live || missed) && btn('Refresh', show, 'sm'),
      ),
      h(
        'div',
        { class: 'cols2' },
        h(
          'div',
          h('h3', 'Types'),
          bars(
            countBy(s.data, r => planeType(r[3]) || 'Type not sent'),
            { max: 10 },
          ),
        ),
        h(
          'div',
          { style: { gridColumn: 'span 1' } },
          filter(
            s.data,
            r => r.join(' ') + ' ' + planeType(r[3]),
            l =>
              table(
                [
                  { t: 'Call sign', f: r => r[1] },
                  { t: 'Registration', f: r => r[2] },
                  { t: 'Type', f: r => planeType(r[3]) },
                  {
                    t: 'Height',
                    n: 1,
                    f: r =>
                      r[6] === 'ground' || r[6] === 0 ? 'On the ground' : typeof r[6] === 'number' ? num(r[6]) + ' ft' : '',
                  },
                  { t: 'Speed', n: 1, f: r => (r[7] ? Math.round(r[7]) + ' kn' : '') },
                ],
                l,
                {
                  onpick: r =>
                    toG('aircraft', r[2] || r[0], {
                      lat: r[4],
                      lon: r[5],
                      facts: {
                        'Call sign': r[1],
                        Type: planeType(r[3]),
                        'Transponder code': r[0],
                        // live, some say that they fly and not where
                        'Seen at': r[4] == null ? '' : `${r[4]}, ${r[5]}, ${s.live ? when(Date.now()) : when(s.updated)}`,
                      },
                      by: s.by || 'adsb.lol',
                    }),
                },
              ),
          ),
        ),
      ),
    );
  };
  show();
}
