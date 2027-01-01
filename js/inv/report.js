import { h, day, when, num, plural, zoneName, safeUrl, link } from '../core/dom.js';
import { countBy } from '../core/charts.js';
import * as G from './model.js';
import { kindName, node } from './model.js';
import { byId } from './lookups.js';
import { events } from './timeline.js';
import { risky } from './risky.js';
// The report: everything in the case, who said it and how sure it is. Whatever is left out is stated where it is missing.
const SHORT = { items: 30, facts: 8, links: 60, events: 40, log: 0, qa: 5 };
const FULL = { items: Infinity, facts: Infinity, links: Infinity, events: Infinity, log: Infinity, qa: Infinity };
const src = x => G.sources(x).join(', ');
/** c: the case, files: its evidence, full: everything or the main points, odd: with items and dates that only share a name. */
export function report(c, files, full, odd = false) {
  const max = full ? FULL : SHORT,
    shown = c.nodes.filter(n => !n.hide),
    hid = c.nodes.length - shown.length,
    ids = new Set(shown.map(n => n.id)),
    edges = c.edges.filter(e => ids.has(e.a) && ids.has(e.b)),
    only = G.unsure(c), // what only shares a name
    top = G.byLinks(shown).filter(n => odd || !only.has(n.id)),
    left = odd ? 0 : shown.filter(n => only.has(n.id)).length,
    mark = n => only.has(n.id) && h('span', { class: 'cut' }, ' (not confirmed, shares only a name)'),
    danger = risky(c),
    page = u => safeUrl(u) && (danger(u) ? 'page not linked, its site was reported for phishing' : link('page', u)),
    called = i => node(i) && [G.nameOf(node(i)), mark(node(i))],
    out = [],
    sec = (t, ...body) => out.push(h('h2', t), ...body.flat().filter(Boolean)),
    // tells how much of a list is not there
    rest = (n, max, what) =>
      n > max && h('p', { class: 'cut' }, `${num(max)} of ${num(n)} ${what} are listed. Choose “Everything” above for all.`),
    para = t =>
      t
        .replace(/\*\*/g, '')
        .split(/\n/)
        .map(l => (/^#+ /.test(l) ? h('h3', l.replace(/^#+ /, '')) : l.trim() ? h('p', l) : null)),
    tbl = (head, rows) =>
      h(
        'table',
        h(
          'thead',
          h(
            'tr',
            head.map(t => h('th', { scope: 'col' }, t)),
          ),
        ),
        h(
          'tbody',
          rows.map(r =>
            h(
              'tr',
              r.map(x => h('td', x)),
            ),
          ),
        ),
      ),
    says = (n, k) => {
      const who = n.said?.[k] || [n.by];
      return who.length === 1 && G.sources(n).length === 1 ? '' : ` (${who.join(', ')})`;
    };

  if (c.objective) sec('Question', para(c.objective));
  if (c.summary) sec('Summary', para(c.summary));

  const by = k =>
      edges.filter(e => (k === 0 ? e.by === 'You' && !e.more?.length : !(e.by === 'You' && !e.more?.length) && e.c === k)),
    groups = [
      [3, 'Links a source states as certain', ''],
      [2, 'Likely links', 'A source gives these, but they rest on an estimate, on words in a text or on a match by name.'],
      [
        1,
        'Name matches only',
        'These share a name or a word with the item. That proves nothing by itself, and each one needs checking.',
      ],
      [0, 'Links you drew yourself', ''],
    ].map(([k, t, note]) => ({ k, t, note, l: by(k) }));
  sec(
    'In numbers',
    h(
      'p',
      `${plural(shown.length, 'item')} and ${plural(edges.length, 'link')}: ${groups.map(g => `${num(g.l.length)} ${['drawn by you', g.l.length === 1 ? 'name match only' : 'name matches only', 'likely', 'certain'][g.k]}`).join(', ')}. ${plural(files.length, 'evidence file')}.` +
        (hid
          ? ` ${plural(hid, 'item is', 'items are')} hidden on the graph and left out here, with ${plural(c.edges.length - edges.length, 'link')}.`
          : ''),
    ),
  );

  if (top.length)
    sec(
      'Items',
      tbl(
        ['Item', 'What is known', 'Source'],
        top.slice(0, max.items).map(n => {
          const f = Object.entries(n.facts);
          return [
            [h('b', G.nameOf(n)), mark(n), h('br'), kindName(n.kind), c.targets.includes(n.id) && ', watched'],
            [
              f
                .slice(0, max.facts)
                .map(([k, v]) =>
                  h(
                    'div',
                    `${k}: ${full ? v : String(v).slice(0, 300)}${!full && String(v).length > 300 ? '…' : ''}${says(n, k)}`,
                  ),
                ),
              f.length > max.facts && h('div', { class: 'cut' }, `${f.length - max.facts} more details`),
              n.lat != null && h('div', `Position: ${n.lat.toFixed(5)}, ${n.lon.toFixed(5)}`),
              n.note && h('div', h('i', 'Note: ' + n.note)),
              Object.entries(n.miss || {}).map(([id, m]) =>
                h('div', { class: 'cut' }, `${byId(id)?.name || id}: ${m.part ? 'incomplete' : 'not known'}. ${m.error}`),
              ),
            ],
            [src(n), n.url && [' (', page(n.url), ')']],
          ];
        }),
      ),
      rest(top.length, max.items, 'items, those with the most links,'),
      left > 0 &&
        h(
          'p',
          { class: 'cut' },
          `${plural(left, 'item is', 'items are')} left out here, because ${left === 1 ? 'it only shares' : 'they only share'} a name with something in this case. They are under “Name matches only”. Tick “With name matches” above to list them here too.`,
        ),
    );

  for (const g of groups)
    if (g.l.length)
      sec(
        g.t,
        g.note && h('p', g.note),
        tbl(
          ['From', 'Link', 'To', 'Source'],
          g.l.slice(0, max.links).map(e => [
            called(e.a),
            [
              e.label,
              Object.keys(e.facts || {}).length > 0 &&
                h(
                  'div',
                  { class: 'cut' },
                  Object.entries(e.facts)
                    .map(([k, v]) => `${k.toLowerCase()} ${v}`)
                    .join(', '),
                ),
              e.gone && h('div', { class: 'cut' }, `no longer listed since ${day(e.gone)}`),
              g.k === 0 && e.maybe && h('div', { class: 'cut' }, 'you marked this as not certain'),
              e.checked && h('div', { class: 'cut' }, `checked by you on ${day(e.checked)}`),
              e.note && h('div', h('i', 'Note: ' + e.note)),
            ],
            called(e.b),
            src(e),
          ]),
        ),
        rest(g.l.length, max.links, 'links'),
      );

  const dates = events(c).filter(x => x.at != null && ids.has(x.n.id)),
    ev = dates.filter(x => odd || !x.unsure),
    away = dates.length - ev.length;
  if (dates.length)
    sec(
      'Timeline',
      ev.length > 0 &&
        tbl(
          ['Date', 'What'],
          ev
            .slice(-max.events)
            .map(x => [x.iso.replace('T', ' '), [x.what, x.unsure && h('span', { class: 'cut' }, ' (not confirmed)')]]),
        ),
      away > 0 &&
        h(
          'p',
          { class: 'cut' },
          `${plural(away, 'date')} of items that only share a name ${away === 1 ? 'is' : 'are'} left out. Tick “With name matches” above to list ${away === 1 ? 'it' : 'them'} too.`,
        ),
      ev.length > max.events &&
        h(
          'p',
          { class: 'cut' },
          `The ${max.events} newest of ${num(ev.length)} dates are listed. Choose “Everything” above for all.`,
        ),
    );

  const watched = c.targets.map(node).filter(Boolean);
  if (watched.length)
    sec(
      'Watched items',
      h('p', c.checked ? `Last checked ${when(c.checked)}.` : 'Not checked again yet.'),
      tbl(
        ['Item', 'What the last checks found'],
        watched.map(n => [
          G.nameOf(n),
          (n.changes || []).slice(0, full ? 20 : 3).map(x => h('div', `${day(x.t)}: ${x.what}`)) || '',
        ]),
      ),
    );

  if (c.qa.length)
    sec(
      'Questions and answers',
      c.qa
        .slice(0, max.qa)
        .map(x => [
          h('h3', x.q),
          h(
            'p',
            { class: 'cut' },
            `${when(x.t)}. ${x.by === 'Claude' ? 'Written by Claude from this case, not checked by a person.' : 'Counted from the graph.'}`,
          ),
          ...para(x.a),
        ])
        .flat(),
      rest(c.qa.length, max.qa, 'questions, the newest,'),
    );

  if (files.length)
    sec(
      'Evidence',
      h('p', 'The fingerprint (SHA-256) changes when a file changes, so it shows whether a copy is the same.'),
      tbl(
        ['File', 'Fingerprint', 'Kept since'],
        files.map(f => [[f.name, f.note && h('div', h('i', f.note))], h('span', { class: 'mono' }, f.sha), when(f.at)]),
      ),
    );

  const bad = c.log.filter(x => x.bad);
  if (bad.length)
    sec(
      'What could not be checked',
      h('p', 'Nothing follows from these: the source did not answer, or only in part.'),
      h(
        'ul',
        bad.slice(full ? 0 : -15).map(x => h('li', `${when(x.t)}: ${x.text}`)),
      ),
      rest(bad.length, full ? Infinity : 15, 'entries, the newest,'),
    );
  if (c.log.length)
    sec(
      'History',
      full
        ? [
            h(
              'ul',
              c.log.map(x => h('li', `${when(x.t)}: ${x.text}`)),
            ),
            c.cut > 0 && h('p', { class: 'cut' }, `${num(c.cut)} older lines were dropped: a case keeps its newest 5,000.`),
          ]
        : h(
            'p',
            { class: 'cut' },
            `${plural(c.log.length, 'line')} of history are left out. Choose “Everything” above to list them.`,
          ),
    );

  const from = countBy(
    [...shown, ...edges].flatMap(x => G.sources(x)),
    x => x,
  );
  sec(
    'Sources',
    from.length
      ? h('p', from.map(([k, n]) => `${k === 'You' ? 'Entered by you' : k} (${num(n)})`).join(', ') + '.')
      : h('p', 'Nothing has been added yet.'),
    from.some(([k]) => k === 'LittleSis') && h('p', 'LittleSis data is used under the licence CC BY-SA 4.0.'),
  );
  return h(
    'article',
    { class: 'report' },
    h('h1', c.name || 'Unnamed investigation'),
    h(
      'p',
      `${c.id}. Written ${when(Date.now())}. Times are in ${zoneName()}. State: ${c.status.toLowerCase()}.${c.group ? ` Collection: ${c.group}.` : ''}`,
    ),
    out,
  );
}
const STYLE = `body{font:15px/1.5 system-ui,sans-serif;max-width:820px;margin:30px auto;padding:0 16px;color:#111}
h2{border-bottom:1px solid #999;margin:24px 0 6px;font-size:19px}h3{font-size:16px;margin:12px 0 2px}
th,td{border-bottom:1px solid #ccc;padding:4px 8px 4px 0;vertical-align:top;text-align:left;overflow-wrap:anywhere}
table{border-collapse:collapse;width:100%}.cut{color:#555;font-size:13px}.mono{font-family:ui-monospace,monospace;font-size:12px}`;
/** The report as a web page of its own. */
export function reportPage(c, doc) {
  const d = document.implementation.createHTMLDocument(c.name || c.id),
    m = d.createElement('meta'),
    s = d.createElement('style');
  m.setAttribute('charset', 'utf-8');
  s.textContent = STYLE;
  d.head.prepend(m);
  d.head.append(s);
  d.documentElement.lang = 'en';
  d.body.append(d.importNode(doc, true));
  return '<!doctype html>\n' + d.documentElement.outerHTML;
}
