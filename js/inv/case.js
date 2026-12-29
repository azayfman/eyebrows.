import { h, set, panel, btn, tabs, facts, table, num, day, when, ago, toast, copy, download, plural, link } from '../core/dom.js';
import { tiles, bars, countBy } from '../core/charts.js';
import { idb } from '../core/store.js';
import * as G from './model.js';
import { M, bus, kindName, node, KINDS } from './model.js';
import { lookup, brief, job } from './desk.js';
import { RECIPES, forKind } from './lookups.js';
import { hasClaude, into, needKey } from '../core/claude.js';
const go = n => {
  G.pick([n.id]);
  location.hash = '#/investigate/graph';
};
export function caseTab() {
  let tab = 'over';
  const out = h('div', { style: { padding: '8px', overflow: 'auto', flex: 1, minHeight: 0 } }),
    t = tabs(
      [
        ['over', 'Overview'],
        ['conn', 'Connections'],
        ['time', 'Timeline'],
        ['report', 'Report'],
        ['search', 'Search all cases'],
        ['hist', 'History'],
      ],
      tab,
      x => {
        tab = x;
        draw();
      },
    );
  const V = { over, conn, time, report, search, hist };
  const draw = async () => set(out, await V[tab]());
  const field = (k, ph, tag = 'textarea') => {
    const i = h(tag, { value: M.c[k] || '', placeholder: ph, 'aria-label': ph });
    i.onchange = () => {
      M.c[k] = i.value;
      G.touch();
    };
    return i;
  };
  async function over() {
    const c = M.c,
      st = h(
        'select',
        {
          onchange: () => {
            c.status = st.value;
            G.touch();
          },
          style: { width: 'auto' },
        },
        ['Open', 'On hold', 'Closed'].map(x => h('option', { selected: c.status === x }, x)),
      ),
      auto = h('input', {
        type: 'checkbox',
        checked: c.auto,
        onchange: () => {
          c.auto = auto.checked;
          G.touch();
        },
      }),
      tg = c.targets.map(node).filter(Boolean),
      files = (await idb.all('files').catch(() => [])).filter(f => f.case === c.id),
      sb = h('div'),
      sum = field('summary', 'What you know so far');
    return h(
      'div',
      { class: 'cols2', style: { alignItems: 'start' } },
      panel(
        'This case',
        h(
          'div',
          { class: 'col' },
          h('label', { class: 'f' }, 'Name', field('name', 'Unnamed investigation', 'input')),
          h('label', { class: 'f' }, 'What you want to find out', field('objective', 'The question this case should answer')),
          h('label', { class: 'f' }, 'Summary', sum),
          h(
            'div',
            { class: 'row' },
            h('label', { class: 'f' }, 'State', st),
            btn(
              'Write a summary with Claude',
              async () => {
                if (!hasClaude()) return set(sb, needKey('Writes the summary from what is on the graph.'));
                const x = await into(sb, {
                  task: 'Write a case summary of at most 180 words: what is confirmed, what is only possible, and what is still open.',
                  data: brief(),
                });
                if (x) {
                  sum.value = x;
                  M.c.summary = x;
                  G.touch();
                }
              },
              'sm',
            ),
          ),
          sb,
        ),
        { hide: false },
      ),
      h(
        'div',
        { class: 'col' },
        panel(
          'In numbers',
          [
            tiles([
              [num(c.nodes.length), 'items'],
              [num(c.edges.length), 'links'],
              [num(c.edges.filter(e => e.maybe).length), 'uncertain links'],
              [num(files.length), 'evidence files'],
            ]),
            h(
              'p',
              { class: 'fine', style: { marginTop: '8px' } },
              `${c.id}. Started ${when(c.created)}, last changed ${ago(c.updated)}.`,
            ),
            c.nodes.length > 0 &&
              bars(
                countBy(c.nodes, n => kindName(n.kind)),
                { max: 8 },
              ),
          ],
          { hide: false },
        ),
        panel(
          'Watched items',
          [
            h('p', { class: 'note' }, 'Look these up again to see what changed. Choose “Watch” on an item in the graph.'),
            h('label', { class: 'ck', style: { margin: '7px 0' } }, auto, 'Check them when I open this case, at most once a day'),
            tg.length > 0 && btn('Check now', () => check(true), 'sm hot'),
            h(
              'ul',
              { class: 'list' },
              tg.map(n =>
                h(
                  'li',
                  { class: 'row nowrap' },
                  h(
                    'button',
                    { class: 'item grow', onclick: () => go(n) },
                    h('span', { class: 't' }, n.label),
                    h('span', { class: 's' }, n.changes || 'No change seen yet'),
                  ),
                  btn(
                    'Remove',
                    () => {
                      c.targets = c.targets.filter(x => x !== n.id);
                      G.touch();
                      draw();
                    },
                    'sm ghost',
                  ),
                ),
              ),
            ),
          ],
          { hide: false },
        ),
        panel(
          'Start something',
          h(
            'div',
            { class: 'row' },
            RECIPES.map(r =>
              btn(
                r.name,
                () => {
                  location.hash = '#/investigate/graph';
                  setTimeout(() => {
                    const d = [...document.querySelectorAll('details.grp')].find(
                      x => x.querySelector('summary')?.textContent.trim() === r.name,
                    );
                    if (d) {
                      d.open = true;
                      d.querySelector('input')?.focus();
                    }
                  }, 300);
                },
                'sm',
                { title: r.about },
              ),
            ),
          ),
          { hide: false },
        ),
      ),
    );
  }
  function conn() {
    const l = [...M.c.nodes].map(n => [n, G.linked(n.id).size]).sort((a, b) => b[1] - a[1]);
    if (!l.length) return h('p', { class: 'note' }, 'The graph is empty.');
    return h(
      'div',
      { class: 'cols2', style: { alignItems: 'start' } },
      panel(
        'Most linked',
        bars(
          l.filter(x => x[1]).map(([n, k]) => [n.label, k, null, n]),
          { onpick: r => go(r[3]), max: 20 },
        ),
        { hide: false },
      ),
      panel(
        'Every link',
        table(
          [
            { t: 'From', f: e => node(e.a)?.label },
            { t: 'Link', f: e => e.label },
            { t: 'To', f: e => node(e.b)?.label },
            { t: 'How sure', f: e => (e.maybe ? h('span', { class: 'tag warn' }, 'May be') : 'From a source') },
            { t: 'Source', f: e => e.by },
          ],
          M.c.edges,
          { onpick: e => go(node(e.a)) },
        ),
        { hide: false },
      ),
    );
  }
  function events() {
    const o = [];
    for (const n of M.c.nodes) {
      for (const [k, v] of Object.entries(n.facts)) {
        const m = String(v).match(/^(\d{1,2} \p{L}{3,5} \d{4})|^(\d{4}-\d\d-\d\d)/u),
          t = m && Date.parse(m[0].replace('Sept', 'Sep'));
        if (t) o.push([t, `${n.label}: ${k.toLowerCase()}`, n]);
      }
    }
    return o.sort((a, b) => b[0] - a[0]);
  }
  function time() {
    const e = events();
    return h(
      'div',
      { class: 'cols2', style: { alignItems: 'start' } },
      panel(
        'Dates found in the material',
        e.length
          ? h(
              'ul',
              { class: 'list' },
              e
                .slice(0, 250)
                .map(([t, x, n]) =>
                  h(
                    'li',
                    h(
                      'button',
                      { class: 'item', onclick: () => go(n) },
                      h('span', { class: 's mono' }, day(t)),
                      h('span', { class: 't' }, x),
                    ),
                  ),
                ),
            )
          : h('p', { class: 'note' }, 'No dates yet. Registrations, filings, breaches and articles bring them.'),
        { hide: false },
      ),
      panel(
        'Your own events',
        (() => {
          const d = h('input', { type: 'date', 'aria-label': 'Date', style: { width: 'auto' } }),
            w = h('input', { placeholder: 'What happened' });
          return h(
            'form',
            {
              class: 'row',
              onsubmit: ev => {
                ev.preventDefault();
                if (!d.value || !w.value.trim()) return;
                G.step();
                G.add('event', w.value, { facts: { Date: day(d.value) } });
                G.changed();
                draw();
              },
            },
            d,
            h('div', { class: 'grow' }, w),
            btn('Add', null, 'hot', { type: 'submit' }),
          );
        })(),
        { hide: false },
      ),
    );
  }
  async function report() {
    const c = M.c,
      files = (await idb.all('files').catch(() => [])).filter(f => f.case === c.id),
      src = countBy(
        [...c.nodes, ...c.edges].filter(x => x.by !== 'You'),
        x => x.by,
      ),
      top = [...c.nodes].sort((a, b) => G.linked(b.id).size - G.linked(a.id).size),
      un = c.edges.filter(e => e.maybe);
    const doc = h(
      'article',
      { class: 'report' },
      h('h1', c.name || 'Unnamed investigation'),
      h('p', `${c.id}. Written ${when(Date.now())}. State: ${c.status.toLowerCase()}.`),
      c.objective && [h('h2', 'Question'), h('p', { style: { whiteSpace: 'pre-line' } }, c.objective)],
      c.summary && [h('h2', 'Summary'), h('p', { style: { whiteSpace: 'pre-line' } }, c.summary.replace(/\*\*|^#+ /gm, ''))],
      h('h2', 'Main items'),
      h(
        'table',
        h(
          'tbody',
          top.slice(0, 30).map(n =>
            h(
              'tr',
              h('td', h('b', n.label), h('br'), kindName(n.kind)),
              h(
                'td',
                Object.entries(n.facts)
                  .slice(0, 7)
                  .map(([k, v]) => h('div', `${k}: ${String(v).slice(0, 220)}`)),
                n.note && h('div', h('i', 'Note: ' + n.note)),
              ),
              h('td', n.by),
            ),
          ),
        ),
      ),
      h('h2', 'Links from a source'),
      h(
        'table',
        h(
          'tbody',
          c.edges
            .filter(e => !e.maybe)
            .slice(0, 150)
            .map(e => h('tr', h('td', node(e.a)?.label), h('td', e.label), h('td', node(e.b)?.label), h('td', e.by))),
        ),
      ),
      un.length > 0 && [
        h('h2', 'Not certain'),
        h('p', 'These rest on a shared name or word and need checking.'),
        h(
          'table',
          h(
            'tbody',
            un
              .slice(0, 100)
              .map(e => h('tr', h('td', node(e.a)?.label), h('td', e.label), h('td', node(e.b)?.label), h('td', e.by))),
          ),
        ),
      ],
      files.length > 0 && [
        h('h2', 'Evidence'),
        h(
          'table',
          h(
            'tbody',
            files.map(f => h('tr', h('td', f.name), h('td', { class: 'mono' }, f.sha), h('td', when(f.at)))),
          ),
        ),
      ],
      h('h2', 'Sources'),
      h('p', src.map(([k, n]) => `${k} (${n})`).join(', ') || 'Entered by hand.'),
    );
    return h(
      'div',
      h(
        'div',
        { class: 'row noprint', style: { justifyContent: 'center', marginBottom: '10px' } },
        btn('Print or save as PDF', () => print(), 'hot'),
        btn('Copy text', () => copy(doc.innerText)),
        btn('Download page', () => {
          const d = document.implementation.createHTMLDocument(c.name || c.id);
          d.head.innerHTML =
            '<meta charset="utf-8"><style>body{font:15px/1.5 system-ui;max-width:820px;margin:30px auto;padding:0 16px}td{border-bottom:1px solid #ccc;padding:4px 8px 4px 0;vertical-align:top}table{border-collapse:collapse;width:100%}</style>';
          d.body.append(d.importNode(doc, true));
          download(c.id + '-report.html', '<!doctype html>' + d.documentElement.outerHTML, 'text/html');
        }),
      ),
      doc,
    );
  }
  function search() {
    const q = h('input', {
        type: 'search',
        placeholder: 'Find an item, note or detail in every saved case',
        'aria-label': 'Search all cases',
      }),
      o = h('div');
    q.oninput = async () => {
      const s = q.value.toLowerCase();
      if (s.length < 2) return set(o);
      const r = (await G.cases()).flatMap(c =>
        c.nodes
          .filter(n => (n.label + ' ' + (n.note || '') + ' ' + Object.values(n.facts).join(' ')).toLowerCase().includes(s))
          .map(n => ({ c, n })),
      );
      const cnt = countBy(r, x => x.n.kind + x.n.label.toLowerCase()),
        many = new Set(cnt.filter(x => x[1] > 1).map(x => x[0]));
      set(
        o,
        table(
          [
            {
              t: 'Item',
              f: x =>
                h(
                  'div',
                  x.n.label,
                  many.has(x.n.kind + x.n.label.toLowerCase()) && [' ', h('span', { class: 'tag good' }, 'In several cases')],
                ),
            },
            { t: 'Kind', f: x => kindName(x.n.kind) },
            { t: 'Case', f: x => x.c.name || x.c.id },
          ],
          r,
          {
            onpick: async x => {
              await G.open(x.c.id);
              go(node(x.n.id) || x.n);
            },
          },
        ),
      );
    };
    return panel('Search all cases', [q, o], { hide: false });
  }
  function hist() {
    return panel(
      'History',
      M.c.log.length
        ? h(
            'ul',
            { class: 'list log' },
            M.c.log
              .slice()
              .reverse()
              .map(x => h('li', { class: x.bad ? 'bad' : '' }, h('span', { class: 'mono' }, when(x.t)), '  ', x.text)),
          )
        : h('p', { class: 'note' }, 'Nothing has been looked up in this case.'),
      { hide: false },
    );
  }
  async function check(force) {
    const c = M.c,
      l = c.targets.map(node).filter(Boolean);
    if (!l.length || job.on || (!force && (!c.auto || Date.now() - (c.checked || 0) < 864e5))) return;
    c.checked = Date.now();
    for (const n of l) {
      const b4 = { ...n.facts },
        had = G.linked(n.id);
      await lookup(
        [n],
        forKind(n.kind)
          .filter(x => !['posts', 'around'].includes(x.id))
          .slice(0, 5)
          .map(x => x.id),
      );
      const ch = Object.keys(n.facts)
          .filter(k => k in b4 && String(b4[k]) !== String(n.facts[k]))
          .map(k => `${k}: ${String(b4[k]).slice(0, 60)} → ${String(n.facts[k]).slice(0, 60)}`),
        nw = [...G.linked(n.id)].filter(i => !had.has(i)).length;
      n.changes =
        `Checked ${when(Date.now())}. ` + ([nw && plural(nw, 'new link'), ...ch].filter(Boolean).join('. ') || 'No change');
      if (ch.length || nw) G.log(`${n.label} changed: ${n.changes}`);
    }
    G.changed();
    if (tab === 'over') draw();
    toast('Watched items checked');
  }
  const el = h('div', { style: { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 } }, t, out);
  for (const e of ['open', 'job'])
    bus.addEventListener(e, () => {
      if (el.isConnected && !el.contains(document.activeElement)) draw();
    });
  el.shown = () => {
    draw();
    check(false);
  };
  return el;
}
