import {
  h,
  set,
  panel,
  btn,
  table,
  link,
  num,
  day,
  when,
  ago,
  toast,
  compact,
  download,
  plural,
  spinner,
  regionName,
  tabs,
  facts,
  csv,
} from '../core/dom.js';
import { lineChart, bars, countBy } from '../core/charts.js';
import { get, snap, hasRelay } from '../core/net.js';
import * as G from './model.js';
import { kindName, clean } from './model.js';
import { byId, posts, newsAbout, outs } from './lookups.js';
import { put2graph } from './desk.js';
import { aboutNumber } from './ships.js';
import { isMilitary, planeType } from '../map/planes.js';
const SURE = { 3: ['Certain', 'good'], 2: ['Likely', ''], 1: ['Name match only', 'warn'] },
  sure = i => SURE[i.c || 2];
/** A file name from what was searched, in any script. */
const fileName = (text, end) =>
  (text
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80) || 'results') + end;
/** How old a copy is, and how old the data in it, with what the source is known to lack. */
const copyOf = s => `Copy from ${ago(s.updated)}${s.asOf ? `, with data from ${day(s.asOf)}` : ''}.${s.note ? ' ' + s.note : ''}`;
/** "A did not answer, so it was not searched." for a list of { site }. */
const silent = l => {
  const names = [...new Set(l.map(f => f.site))];
  return `No answer from ${names.join(', ')}, so ${names.length > 1 ? 'they were' : 'it was'} not searched.`;
};
/** "Still waiting for A and B", with a way to stop it. What has arrived is on screen already. */
const waitingFor = (names, stop) =>
  h(
    'div',
    { class: 'row waiting' },
    spinner(
      names.length > 3
        ? `Asking ${names.length} more sources…`
        : `Still waiting for ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' : ''}${names.at(-1)}…`,
    ),
    btn('Stop waiting', stop, 'sm ghost'),
  );
/** On small screens the results lie below the form: puts the keyboard away and brings them into view. */
function reveal(el) {
  if (!compact()) return;
  document.activeElement?.blur();
  const p = el.closest('.panel') || el;
  p.classList.add('landing'); // tall enough to reach the top of the screen while it is still empty
  p.scrollIntoView({ block: 'start' }); // at once: a smooth ride stops halfway when results arrive meanwhile
}
/** Copies this site keeps that a lookup reads. They are fetched while the name is being typed. */
const COPIES = {
  spend: 'contractors',
  lists: 'sanctions',
  atlas: 'atlas',
  ransom: 'ransomware',
  c2: 'c2',
  news: 'news',
  extorted: 'wallets',
};
/* Each search: [kind, title, placeholder, lookups] */
const T = {
  identity: [
    'Identity intel',
    'Accounts, public figures, email addresses, number prefixes and vehicles. Only public sources; results matched by name alone say so.',
    [
      ['username', 'Username', 'such as torvalds', ['sweep', 'ghub']],
      ['person', 'Public figure', 'Full name', ['wdperson', 'openalex', 'lists', 'icij', 'wiki', 'news']],
      ['email', 'Email address', 'name@example.org', ['todomain', 'leaks']],
      ['phone', 'Phone number', '+44 20 …', ['phone']],
      ['vehicle', 'Vehicle number (VIN)', '1HGCM82633A004352', ['vin']],
    ],
  ],
  network: [
    'Network intel',
    'What a website, address or network is made of, and what it connects to. Read from public registers; MDN and Microlink open the website’s front page for you, so the site does not see you.',
    [
      [
        'domain',
        'Website',
        'example.org',
        ['dns', 'loads', 'permits', 'rdap', 'certs', 'wayback', 'breach', 'phish', 'rank', 'neighbours', 'mentions'],
      ],
      ['ip', 'IP address', '8.8.8.8', ['ipwho', 'iprdap', 'ptr', 'internetdb', 'neighbours', 'tor', 'c2']],
      ['asn', 'Network number', 'AS13335', ['asn']],
    ],
  ],
  corporate: [
    'Corporate intel',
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
      ['person', 'Director or owner', 'Full name', ['wdperson', 'lists', 'icij', 'frreg']],
      ['crypto', 'Crypto wallet', 'Address, or a name such as example.eth', ['holder', 'lists', 'extorted', 'wallet']],
    ],
  ],
  threat: [
    'Threat intel',
    'Weaknesses, bad addresses, breaches and ransomware claims.',
    [
      ['ip', 'Suspicious address', '185.220.101.1', ['c2', 'tor', 'internetdb', 'ipwho', 'iprdap']],
      ['domain', 'Website', 'example.org', ['phish', 'breach', 'ransom', 'dns', 'rdap']],
      ['cve', 'Weakness', 'CVE-2024-3400', ['cve']],
      ['org', 'Company named by a gang?', 'Company name', ['ransom']],
      ['hash', 'File hash', 'MD5, SHA-1 or SHA-256', []],
    ],
    ['Current lists', threatLists],
  ],
  marint: [
    'Marint',
    'Ships, ports and straits. The Map shows live ships near Finland. Elsewhere live positions need a paid or registered feed, so those open on the tracking sites.',
    [['vessel', 'Ship name, IMO or MMSI number', 'IMO 9074729', ['lists', 'wiki', 'news']]],
    ['Ships, straits and ports', marine],
  ],
  airint: [
    'Airint',
    'Aircraft registers, military flights and owners.',
    [['aircraft', 'Registration or transponder code', 'D-AIMA', ['plane', 'lists']]],
    ['Military aircraft', air],
  ],
};
export function intelTab(id) {
  if (id === 'socmint') return socmint();
  if (id === 'newsint') return newsint();
  const [title, intro, searches, extra] = T[id],
    res = results(title);
  let cur = searches[0];
  const box = h('div'),
    tb = tabs(
      searches.map((s, i) => [i, s[1]]),
      0,
      i => {
        cur = searches[i];
        form();
      },
    );
  function form() {
    const early = () => navigator.connection?.saveData || cur[3].forEach(l => COPIES[l] && snap(COPIES[l]).catch(() => {})), // told when searched
      i = h('input', { placeholder: cur[2], 'aria-label': cur[1], autocomplete: 'off', onfocus: early }),
      ck = cur[3].map(l => [l, h('input', { type: 'checkbox', checked: true })]);
    set(
      box,
      h(
        'form',
        {
          class: 'col',
          onsubmit: e => {
            e.preventDefault();
            const v = clean(cur[0], i.value);
            if (!v) return toast(`Type something first, for example: ${cur[2]}`);
            if (cur[3].length && !ck.some(c => c[1].checked)) return toast('Tick at least one source.');
            if (!cur[3].length) return res.outOnly(cur[0], v);
            res.run(
              cur[0],
              v,
              ck.filter(c => c[1].checked).map(c => c[0]),
            );
          },
        },
        h('div', { class: 'row nowrap' }, i, btn('Search', null, 'hot', { type: 'submit' })),
        ck.map(([l, c]) =>
          h(
            'label',
            { class: 'ck from' },
            c,
            h('span', { class: 'grow' }, byId(l).name),
            h('span', { class: 'fine' }, byId(l).src),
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
/* results land in a table first */
function results(title) {
  let rows = [],
    root = null;
  const head = h('div'),
    body = h('div'),
    el = panel('Results', [head, body], { hide: false });
  const start = () => set(body, h('p', { class: 'note' }, 'Results land here first. You choose what goes on the graph.'));
  start();
  const add = l => {
    G.step();
    const n = G.add(root.kind, root.label, { facts: root.facts, lat: root.lat, lon: root.lon, by: title });
    for (const r of l) {
      put2graph(n, { items: [r.i] }, { src: r.src });
      r.on = true;
    }
    G.changed();
    G.log(`${title}: ${plural(l.length, 'result')} for ${n.label} put on the graph`);
    toast(`${plural(l.length, 'item')} added to the graph`);
    draw();
  };
  const draw = () => {
    el.classList.add('fill');
    set(
      head,
      root &&
        h(
          'div',
          { class: 'row', style: { marginBottom: '8px' } },
          h(
            'b',
            { class: 'grow', style: { minWidth: '120px', overflowWrap: 'anywhere' } },
            `${root.label} `,
            h('span', { class: 'tag' }, kindName(root.kind)),
          ),
          rows.length > 0 && btn('Add all to graph', () => add(rows.filter(r => !r.on)), 'sm hot'),
          rows.length > 0 &&
            btn(
              'Export',
              () =>
                download(
                  fileName(root.label, '.csv'),
                  csv([
                    ['Kind', 'Result', 'Link', 'How sure', 'Source', 'Details', 'Address'],
                    ...rows.map(r => [
                      kindName(r.i.kind),
                      r.i.label,
                      r.i.rel,
                      sure(r.i)[0],
                      r.src,
                      Object.entries(r.i.facts || {})
                        .map(x => x.join(': '))
                        .join('; '),
                      r.i.url,
                    ]),
                  ]),
                  'text/csv',
                ),
              'sm',
            ),
        ),
      root &&
        Object.values(root.facts).some(Boolean) &&
        facts(Object.entries(root.facts).map(([k, v]) => [k, /^https?:\/\//.test(v) ? link('Open', v) : v])),
    );
    set(
      body,
      waiting.size > 0 &&
        waitingFor(
          [...waiting].map(id => byId(id).src),
          giveUp,
        ),
      notes.map(n =>
        h(
          'p',
          { class: n.err ? 'err' : 'fine' },
          n.text,
          n.again && [' ', btn(n.word || 'Try again', () => again(n.again, !!n.word), 'sm ghost')],
        ),
      ),
      rows.length > 0 &&
        table(
          [
            {
              t: 'Result',
              f: r =>
                h(
                  'div',
                  h('b', r.i.facts?.Title || r.i.label),
                  Object.entries(r.i.facts || {}).filter(([k, v]) => v && k !== 'Title').length > 0 &&
                    h(
                      'div',
                      { class: 'fine' },
                      Object.entries(r.i.facts)
                        .filter(([k, v]) => v && k !== 'Title')
                        .map(([k, v]) => `${k}: ${String(v).slice(0, 160)}`)
                        .join('. '),
                    ),
                ),
            },
            { t: 'Kind', f: r => kindName(r.i.kind) },
            { t: 'Link', f: r => r.i.rel },
            { t: 'How sure', f: r => h('span', { class: 'tag ' + sure(r.i)[1] }, sure(r.i)[0]) },
            { t: 'Source', f: r => (r.i.url ? link(r.src, r.i.url) : r.src) },
            { t: '', f: r => (r.on ? h('span', { class: 'fine' }, 'On the graph') : btn('Add', () => add([r]), 'sm')) },
          ],
          rows,
        ),
      root &&
        h(
          'div',
          { class: 'row', style: { marginTop: '10px', gap: '3px 12px' } },
          h('span', { class: 'fine' }, 'On other sites:'),
          outs(root).map(([t, u]) => link(t, u)),
        ),
      root &&
        !waiting.size &&
        state.size > 0 &&
        !rows.length &&
        !Object.values(root.facts).some(Boolean) &&
        h(
          'p',
          { class: 'note' },
          count('none') >= state.size
            ? 'No source answered, so nothing was checked. Try again later.'
            : count('none') + count('half') >= state.size
              ? 'Nothing found, but no source answered in full. Try again later.'
              : count('none') + count('half')
                ? 'Nothing found in the sources that answered.'
                : 'Nothing found.',
        ),
    );
  };
  let notes = [], // { id, text, err, again: the lookup to run again, word: what its button says }
    turn = {}; // the search on screen; the answers to an earlier one are dropped
  const waiting = new Set(), // lookups that have not answered yet
    // how each lookup ended: 'full', 'none' (no answer), or 'half' (it gave nothing while some of its sites were silent)
    state = new Map(),
    count = how => [...state.values()].filter(x => x === how).length;
  const begin = (kind, label) => {
    turn.stop?.abort();
    turn = { stop: new AbortController() };
    root = { kind, label, facts: {} };
    rows = [];
    notes = [];
    waiting.clear();
    state.clear();
  };
  async function ask(id, how = {}) {
    const L = byId(id),
      me = turn,
      { stop } = me,
      mine = () => turn === me && me.stop === stop;
    waiting.add(id);
    try {
      const r = await L.run(root, { signal: stop.signal, ...how });
      if (!mine()) return;
      for (const [k, v] of Object.entries(r.facts || {})) if (v != null && v !== '') root.facts[k] = v;
      if (r.at) [root.lat, root.lon] = r.at;
      const add = i => {
        const had = rows.find(x => x.id === id && x.i.kind === i.kind && x.i.label === i.label && x.i.rel === i.rel);
        if (!had) rows.push({ i, id, src: i.by || L.src });
      };
      for (const i of r.items || []) {
        i.label = clean(i.kind, i.label);
        add(i);
        for (const [k, l, rel, c] of i.extra || []) add({ kind: k, label: l, rel, c: c || 1, by: i.by });
      }
      if (r.note) notes.push({ id, text: `${L.name}: ${r.note}`, again: r.deeper && id, word: r.deeper });
      if (r.failed?.length) notes.push({ id, text: `${L.name}: ${silent(r.failed)}`, err: true, again: id });
      state.set(id, r.failed?.length && !r.items?.length ? 'half' : 'full');
    } catch (e) {
      if (!mine()) return;
      state.set(id, 'none');
      notes.push({ id, text: `${L.name}: ${e.message}`, err: true, again: id });
    }
    waiting.delete(id);
    draw();
  }
  function again(id, itself) {
    notes = notes.filter(n => n.id !== id);
    ask(id, { fresh: true, itself });
    draw();
  }
  function giveUp() {
    turn.stop.abort();
    turn.stop = new AbortController();
    for (const id of waiting) {
      state.set(id, 'none');
      notes.push({ id, text: `${byId(id).name}: you did not wait for ${byId(id).src}.`, again: id });
    }
    waiting.clear();
    draw();
  }
  return {
    el,
    outOnly(kind, label) {
      begin(kind, label);
      notes = [{ text: 'No free source answers this inside a web page. These sites do:' }];
      draw();
      reveal(el);
    },
    async run(kind, label, ids) {
      begin(kind, label);
      const all = ids.map(id => ask(id));
      draw();
      reveal(el);
      await Promise.all(all);
    },
  };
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
            { t: 'Address', f: r => r[0] },
            { t: 'Malware', f: r => r[5] },
            { t: 'Network', f: r => r[3] },
            { t: 'Country', f: r => regionName(r[4]) },
            { t: 'State', f: r => r[2] },
            { t: 'Last seen', f: r => day(r[7]) },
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
          { t: 'Weakness', f: x => h('div', h('b', x.cveID), ' ', x.vulnerabilityName) },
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
              facts: { Date: day(x.BreachDate), Accounts: num(x.PwnCount) },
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
      ['kev', 'Attacked weaknesses'],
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
            `${num(v.length)} ships on the US and UN lists. ${copyOf(s)} Press a row to put it on the graph.`,
          ),
          filter(
            v,
            r => [r[1], r[3], ...(r[4] || []), ...(r[6] || [])].join(' '),
            l =>
              table(
                [
                  { t: 'Ship', f: r => r[1] },
                  { t: 'IMO number', f: r => (r[6] || []).find(x => x.startsWith('IMO '))?.slice(4) },
                  { t: 'Programme', f: r => programmes(r[3]) },
                  { t: 'Also known as', f: r => (r[4] || []).slice(0, 3).join('; ') },
                ],
                l,
                {
                  max: 100,
                  onpick: r =>
                    toG('vessel', r[1], {
                      facts: {
                        List: r[0],
                        Programme: programmes(r[3]),
                        'Also known as': (r[4] || []).join('; '),
                        ...Object.fromEntries(
                          (r[6] || []).map(x => /^(IMO|MMSI|Call sign) (.+)$/.exec(x)?.slice(1)).filter(Boolean),
                        ),
                      },
                      by: r[0] === 'UN' ? 'UN Security Council' : 'US Treasury OFAC',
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
      missed = false; // a live list was asked for and did not come
    try {
      if (hasRelay())
        s = await get('https://api.adsb.lol/v2/mil', { via: 'relay', src: 'adsb.lol (live aircraft)', ttl: 15000 })
          .then(r => ({
            live: true,
            data: r.ac
              .filter(isMilitary)
              .map(a => [a.hex, (a.flight || '').trim(), a.r, a.t, a.lat, a.lon, a.alt_baro, a.gs, a.track]),
          }))
          .catch(() => {
            missed = true;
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
          `${plural(s.data.length, 'military aircraft', 'military aircraft')} with their transponder on${s.hidden ? `, and ${num(s.hidden)} more that do not say where they are` : ''}. ${missed ? 'The live list did not answer. ' : ''}${s.live ? 'Live.' : copyOf(s)}`,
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
                      by: 'adsb.lol',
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
/* posts and news */
function stream(title, intro, ph, load, cols, kind) {
  const i = h('input', { placeholder: ph, 'aria-label': ph }),
    side = h('div'),
    out = h('div', h('p', { class: 'note' }, 'Results land here first. You choose what goes on the graph.'));
  let turn = null, // the search on screen; the answer to an earlier one is dropped
    enough, // shows what there is and waits no longer
    first; // nothing of this search has been shown yet
  const run = async q => {
    q = (q || i.value).trim();
    if (!q) {
      toast('Type a word first.');
      return i.focus();
    }
    i.value = q;
    turn?.abort?.();
    const me = (turn = new AbortController());
    set(out, spinner());
    set(side);
    reveal(out);
    first = true;
    let rows, sofar;
    // what has arrived is shown at once; the slow sites can be left out
    const part = (l, names) => {
      if (turn !== me) return;
      sofar = l;
      show(q, l, names);
    };
    enough = () => {
      turn = {};
      me.abort();
      show(q, sofar, []);
    };
    try {
      rows = await load(q, { signal: me.signal, part });
    } catch (e) {
      if (turn === me)
        set(
          out,
          h('p', { class: 'err' }, e.message),
          btn('Try again', () => run(q), 'sm'),
        );
      return;
    }
    if (turn === me) show(q, rows, []);
  };
  function show(q, rows, waits) {
    const gaps = rows.failed?.length > 0 && h('p', { class: 'err' }, silent(rows.failed)),
      // a name of two words or more rarely fits by chance, one word often does
      c = /\s/.test(q) ? 2 : 1;
    const add = l => {
      G.step();
      const n = G.add('topic', q, { by: title });
      for (const r of l)
        G.add(
          'url',
          r.url,
          {
            url: r.url,
            by: r.site || r.src,
            facts: { Title: (r.text || r.t || '').slice(0, 200), Author: r.who, Paper: r.src, Date: when(r.at) },
          },
          { node: n, rel: kind, c, maybe: c < 2 },
        );
      G.changed();
      toast(`${plural(l.length, 'item')} added to the graph`);
    };
    const d = new Map();
    for (const r of rows) {
      const k = new Date(r.at);
      if (isNaN(k)) continue;
      const t = +new Date(k.toISOString().slice(0, 10));
      d.set(t, (d.get(t) || 0) + 1);
    }
    const pts = [...d].sort((a, b) => a[0] - b[0]);
    set(
      side,
      h('h3', rows.length ? `${plural(rows.length, 'result')}` : ''),
      bars(
        countBy(rows, r => r.site || r.src),
        { max: 9 },
      ),
      rows.some(r => r.who) && [
        h('h3', 'Accounts with the most results'),
        bars(
          countBy(rows, r => r.who),
          { max: 6 },
        ),
      ],
    );
    set(
      out,
      waits.length > 0 && waitingFor(waits, enough),
      gaps,
      rows.length
        ? [
            rows.updated && h('p', { class: 'fine' }, `The collected headlines are a copy from ${ago(rows.updated)}.`),
            pts.length > 2 && lineChart({ series: [{ name: 'Results by day', color: 'var(--c1)', points: pts }], height: 105 }),
            h(
              'div',
              { class: 'row', style: { margin: '6px 0' } },
              btn('Add the newest 15 to the graph', () => add(rows.slice(0, 15)), 'sm hot'),
              btn(
                'Export',
                () =>
                  download(
                    fileName(q, '.csv'),
                    csv([
                      ['Date', 'Site', 'Author', 'Text', 'Address'],
                      ...rows.map(r => [
                        isNaN(new Date(r.at)) ? '' : new Date(r.at).toISOString(),
                        r.site || r.src,
                        r.who,
                        [r.t, r.text].filter(Boolean).join('. '),
                        r.url,
                      ]),
                    ]),
                    'text/csv',
                  ),
                'sm',
              ),
            ),
            table([...cols, { t: '', f: r => btn('Add', () => add([r]), 'sm') }], rows, { max: 150 }),
          ]
        : !waits.length && h('p', { class: 'note' }, gaps ? 'Nothing found in the sources that answered.' : 'Nothing found.'),
    );
    if (first) reveal(out); // the counts above have just pushed it down
    first = false;
  }
  const el = h(
    'div',
    { class: 'desk two' },
    h(
      'div',
      { class: 'stack' },
      panel(
        title,
        h(
          'div',
          { class: 'col' },
          h('p', { class: 'note' }, intro),
          h(
            'form',
            {
              class: 'row nowrap',
              onsubmit: e => {
                e.preventDefault();
                run();
              },
            },
            i,
            btn('Search', null, 'hot', { type: 'submit' }),
          ),
          side,
        ),
        { hide: false },
      ),
    ),
    h(
      'div',
      { class: 'stack' },
      (() => {
        const p = panel('Results', out, { hide: false });
        p.classList.add('fill');
        return p;
      })(),
    ),
  );
  el.run = run;
  el.ask = (kind, text) => (text ? run(text) : i.focus());
  el.out = out;
  el.side = side;
  el.used = () => turn !== null;
  return el;
}
const socmint = () =>
  stream(
    'Socmint',
    'Searches public posts on Bluesky, Mastodon, Hacker News and Lemmy. Platforms that need a login (X, Instagram, TikTok) are not searched.',
    'Word, name or hashtag',
    posts,
    [
      { t: 'When', f: r => ago(r.at) },
      {
        t: 'Post',
        f: r =>
          h(
            'div',
            r.text.slice(0, 400),
            h('div', { class: 'fine' }, `${r.who} on `, link(r.site, r.url), r.likes ? `, ${num(r.likes)} likes` : ''),
          ),
      },
    ],
    'post about',
  );
function newsint() {
  const el = stream(
    'Newsint',
    `Searches the headlines that this site collects from news and aid feeds, every hour at best and every few hours at worst${hasRelay() ? ' and three months of world news in GDELT.' : '. Add a relay in Settings to search three months of world news in GDELT.'}`,
    'Word, name or place',
    newsAbout,
    [
      { t: 'When', f: r => ago(r.at) },
      {
        t: 'Article',
        f: r =>
          h(
            'div',
            link(r.t, r.url),
            h('div', { class: 'fine' }, r.src, r.cc && ', ' + r.cc, r.text && '. ' + r.text.slice(0, 180)),
          ),
      },
    ],
    'in the news',
  );
  snap('news')
    .then(s => {
      if (el.used()) return; // someone searched before this arrived
      const stop = new Set(
          'after with from that this over have says will been their more than into amid what about were they year years first news they’re could would when where your which while people world against during between being under also before three killed december november october january february latest brief news live christmas new'.split(
            ' ',
          ),
        ),
        c = new Map();
      for (const x of s.data)
        for (const w of new Set(x.t.match(/\b\p{Lu}[\p{L}’'-]{3,}(?:\s\p{Lu}[\p{L}’'-]{2,})?/gu) || []))
          if (!stop.has(w.toLowerCase().split(' ')[0])) c.set(w, (c.get(w) || 0) + 1);
      set(
        el.side,
        h('h3', 'In the headlines now'),
        h(
          'div',
          { class: 'row' },
          [...c]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 22)
            .map(([w, n]) => btn(`${w} ${n}`, () => el.run(w), 'sm')),
        ),
      );
      set(
        el.out,
        h('p', { class: 'note' }, `Newest headlines. ${copyOf({ ...s, note: '' })}`),
        table(
          [
            { t: 'When', f: x => ago(x.at) },
            { t: 'Article', f: x => h('div', link(x.t, x.u), h('div', { class: 'fine' }, x.s)) },
          ],
          s.data,
          { max: 60 },
        ),
      );
    })
    .catch(
      () =>
        !el.used() && set(el.out, h('p', { class: 'err' }, 'The newest headlines could not be loaded. You can still search.')),
    );
  return el;
}
