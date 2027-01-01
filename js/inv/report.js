import { h, day, when, num, plural, zoneName, safeUrl, link } from '../core/dom.js';
import { countBy } from '../core/charts.js';
import * as G from './model.js';
import { kindName, node } from './model.js';
import { inWords, plainly } from './kinds.js';
import { byId } from './lookups.js';
import { events } from './timeline.js';
import { ownersOf, proofText } from './proof.js';
import { risky } from './risky.js';
// The report: everything in the case, who said it and how sure it is. Whatever is left out is stated where it is missing.
const SHORT = { items: 30, facts: 8, links: 60, events: 40, log: 0, qa: 5 };
const FULL = { items: Infinity, facts: Infinity, links: Infinity, events: Infinity, log: Infinity, qa: Infinity };
const src = x => G.sources(x).join(', ');
/** Words for a case that was opened from a file. came: as model.js origin() gives it. */
export const originText = came =>
  `This case was opened from a file${came.name ? ` (${came.name})` : ''} on ${day(came.t)}. Its sources, its dates and how sure each link is stand here as the file gives them. ${
    came.asked
      ? `A source was asked again here about ${num(came.asked)} of ${plural(came.all, 'item')}.`
      : 'Nothing in it was looked up here yet.'
  }`;
/** The parts that can be left out. */
export const PARTS = {
  picture: 'Picture of the graph',
  items: 'Items',
  links: 'Links',
  dates: 'Timeline',
  watched: 'Watched items',
  qa: 'Questions and answers',
  files: 'Evidence',
  gaps: 'What could not be checked',
  history: 'History',
  sources: 'Sources',
};
/**
 * c: the case, files: its evidence, full: everything or the main points, odd: with items and dates that only share a name.
 * without: a Set of PARTS to leave out, some: a Set of the only items to tell about, off: kinds that are left out because they are
 * switched off on the graph. pictures() fills in the pictures.
 */
export function report(c, files, full, odd = false, { without = new Set(), some = null, off = [] } = {}) {
  const max = full ? FULL : SHORT,
    has = part => !without.has(part) && !(some && /^(qa|gaps|history|watched)$/.test(part)),
    shown = c.nodes.filter(n => (some ? some.has(n.id) : !n.hide && !off.includes(n.kind))),
    hid = c.nodes.length - shown.length,
    kindsLeft = some ? [] : off.filter(k => c.nodes.some(n => n.kind === k && !n.hide)),
    came = G.origin(c),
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

  if (came) out.push(h('p', { class: 'origin' }, originText(came)));
  if (c.objective) sec('Question', para(c.objective));
  if (c.summary) sec('Summary', para(c.summary));
  if (some)
    out.push(
      h(
        'p',
        { class: 'cut' },
        `This report is only about ${plural(shown.length, 'chosen item')} of ${num(c.nodes.length)}, the links between them and their evidence.`,
      ),
    );
  if (has('picture') && shown.length) out.push(h('div', { class: 'graphpic', 'data-graph': '' }));

  // with chosen items only, the files that belong to them or prove a link between them
  const belongs = f => {
      const o = ownersOf(f.sha, c);
      return [
        ...o.items.filter(n => ids.has(n.id)).map(n => G.nameOf(n)),
        ...o.links.filter(e => edges.includes(e)).map(e => `the link “${G.nameOf(node(e.a))} ${e.label} ${G.nameOf(node(e.b))}”`),
      ];
    },
    proof = some ? files.filter(f => belongs(f).length) : files;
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
      `${plural(shown.length, 'item')} and ${plural(edges.length, 'link')}: ${groups.map(g => `${num(g.l.length)} ${['drawn by you', g.l.length === 1 ? 'name match only' : 'name matches only', 'likely', 'certain'][g.k]}`).join(', ')}. ${plural(proof.length, 'evidence file')}.` +
        (hid && !some
          ? ` ${plural(hid, 'item is', 'items are')} hidden on the graph and left out here, with ${plural(c.edges.length - edges.length, 'link')}.`
          : ''),
    ),
    kindsLeft.length > 0 &&
      h(
        'p',
        { class: 'cut' },
        `Among them is everything of ${kindsLeft.length === 1 ? 'the kind' : 'the kinds'} ${kindsLeft.map(kindName).join(', ')}, which ${kindsLeft.length === 1 ? 'is' : 'are'} switched off on the graph.`,
      ),
  );

  if (top.length && has('items'))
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
                .map(([k, x]) => [k, plainly(k, x)])
                .map(([k, v]) =>
                  h(
                    'div',
                    `${k}: ${full ? v : String(v).slice(0, 300)}${!full && String(v).length > 300 ? '…' : ''}${says(n, k)}`,
                  ),
                ),
              f.length > max.facts && h('div', { class: 'cut' }, `${f.length - max.facts} more details`),
              n.lat != null && h('div', `Position: ${n.lat.toFixed(5)}, ${n.lon.toFixed(5)}`),
              n.note && h('div', h('i', 'Note: ' + n.note)),
              n.files && h('div', `Evidence: ${proofText(n)}`),
              // the reasons are told once, in the part about that
              has('gaps')
                ? Object.keys(n.miss || {}).length > 0 &&
                  h('div', { class: 'cut' }, 'Not fully checked, see “What could not be checked”.')
                : Object.entries(n.miss || {}).map(([id, m]) =>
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
    if (g.l.length && has('links'))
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
                    .map(([k, v]) => `${k.toLowerCase()} ${plainly(k, v)}`)
                    .join(', '),
                ),
              e.gone && h('div', { class: 'cut' }, `no longer listed since ${day(e.gone)}`),
              g.k === 0 && e.maybe && h('div', { class: 'cut' }, 'you marked this as not certain'),
              e.checked && h('div', { class: 'cut' }, `checked by you on ${day(e.checked)}`),
              e.note && h('div', h('i', 'Note: ' + e.note)),
              e.files && h('div', `Proved by ${proofText(e)}`),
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
  if (dates.length && has('dates'))
    sec(
      'Timeline',
      ev.length > 0 &&
        tbl(
          ['Date', 'What'],
          ev.slice(-max.events).map(x => [
            [
              [x, x.to].filter(Boolean).map((d, i) => [i > 0 && ' to ', h('span', { class: 'nobr' }, inWords(d.iso))]),
              x.loose && h('div', { class: 'cut' }, 'time zone not given'),
            ],
            [x.what, x.unsure && h('span', { class: 'cut' }, ' (not confirmed)')],
          ]),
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
  if (watched.length && has('watched'))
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

  if (c.qa.length && has('qa'))
    sec(
      'Questions and answers',
      c.qa
        .slice(0, max.qa)
        .map(x => [
          h('h3', x.q),
          h(
            'p',
            { class: 'cut' },
            `${when(x.t)}. ${
              x.file || (c.from && x.t <= c.from.t)
                ? `It came with the file${x.file ? ` “${x.file}”` : ''}, which names ${x.by === 'Claude' ? 'Claude as its writer' : 'the graph as where it was counted'}.`
                : x.by === 'Claude'
                  ? 'Written by Claude from this case, not checked by a person.'
                  : 'Counted from the graph.'
            }`,
          ),
          ...para(x.a),
        ])
        .flat(),
      rest(c.qa.length, max.qa, 'questions, the newest,'),
    );

  if (proof.length && has('files'))
    sec(
      'Evidence',
      h('p', 'The fingerprint (SHA-256) changes when a file changes, so it shows whether a copy is the same.'),
      tbl(
        ['File', 'Belongs to', 'Fingerprint', 'Kept since'],
        proof.map(f => [
          [h('b', f.name), f.note && h('div', h('i', f.note)), h('div', { class: 'evpicture', 'data-sha': f.sha })],
          belongs(f).join(', '),
          h('span', { class: 'mono' }, f.sha),
          when(f.at),
        ]),
      ),
    );

  // the same source that stayed silent again and again is one line, with the newest time
  const silent = new Map();
  for (const x of c.log) if (x.bad) silent.set(x.text, { t: x.t, text: x.text, k: (silent.get(x.text)?.k || 0) + 1 });
  const bad = [...silent.values()].sort((a, b) => a.t - b.t),
    lines = has('gaps') ? c.log.filter(x => !x.bad) : c.log,
    told = c.log.length - lines.length;
  if (bad.length && has('gaps'))
    sec(
      'What could not be checked',
      h('p', 'Nothing follows from these: the source did not answer, or only in part.'),
      h(
        'ul',
        bad.slice(full ? 0 : -15).map(x => h('li', `${when(x.t)}: ${x.text}${x.k > 1 ? ` (${num(x.k)} times)` : ''}`)),
      ),
      rest(bad.length, full ? Infinity : 15, 'entries, the newest,'),
    );
  if (c.log.length && has('history'))
    sec(
      'History',
      full
        ? [
            h(
              'ul',
              lines.map(x => h('li', `${when(x.t)}: ${x.text}`)),
            ),
            told > 0 &&
              h(
                'p',
                { class: 'cut' },
                `${plural(told, 'line')} about lookups without a full answer ${told === 1 ? 'stands' : 'stand'} under “What could not be checked”.`,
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
  // who must be named stays named
  const littleSis = from.some(([k]) => k === 'LittleSis') && h('p', 'LittleSis data is used under the licence CC BY-SA 4.0.');
  if (has('sources'))
    sec(
      'Sources',
      from.length
        ? h('p', from.map(([k, n]) => `${k === 'You' ? 'Entered by you' : k} (${num(n)})`).join(', ') + '.')
        : h('p', 'Nothing has been added yet.'),
      littleSis,
    );
  else if (littleSis) out.push(littleSis);
  return h(
    'article',
    { class: 'report' },
    h('h1', c.name || 'Unnamed investigation'),
    h(
      'p',
      `${c.id}. Written ${when(Date.now())}. Times are in ${zoneName()}. Dates from sources are in UTC where they say so; the timeline shows them in your time. State: ${c.status.toLowerCase()}.${c.group ? ` Collection: ${c.group}.` : ''}`,
    ),
    out,
  );
}
const dataUrl = blob =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
let drawn = { key: '', src: '' }; // the last picture, for when only a tick box changed
async function graphSrc(c, some, everyKind) {
  const key = JSON.stringify([
    c.id,
    c.name,
    c.nodes.map(n => [n.id, n.label, n.kind, n.color, n.hide, Math.round(n.x), Math.round(n.y)]),
    c.edges.map(e => [e.a, e.b, e.label, e.c]),
    some ? [...some] : everyKind ? '' : c.kindsOff,
  ]);
  if (drawn.key !== key) {
    const { graphPicture } = await import('./graph.js');
    await document.fonts?.ready;
    drawn = { key, src: await dataUrl(await graphPicture({ only: some, everyKind })) };
  }
  return drawn.src;
}
/** Puts the picture of the graph and small pictures of the evidence into a report. They are part of it, also when it is saved. */
export async function pictures(doc, c, files, some = null, everyKind = false) {
  const graph = doc.querySelector('[data-graph]');
  const jobs = [
    graph &&
      (async () => {
        const img = h('img', {
          alt: 'The items of this case and the links between them',
          src: await graphSrc(c, some, everyKind),
        });
        await img.decode().catch(() => {});
        img.width = Math.round(img.naturalWidth / 2); // drawn twice as large, so that it is sharp on paper
        graph.append(img);
      })().catch(e => graph.append(h('p', { class: 'cut' }, `The picture of the graph could not be made. ${e.message}`))),
  ];
  const slots = [...doc.querySelectorAll('[data-sha]')].slice(0, 200);
  if (slots.length)
    jobs.push(
      (async () => {
        const { isPicture, kindOf, openPicture, shrink } = await import('./picture.js');
        for (const at of slots) {
          const f = files.find(x => x.sha === at.dataset.sha);
          if (
            !f ||
            !(
              /^image\/(?!svg)/.test(f.type || '') ||
              /\.(jpe?g|png|gif|webp|heic|avif|bmp|tiff?|dng|cr[23w]|nef|arw|raf|rw2|orf|pef)$/i.test(f.name)
            )
          )
            continue;
          try {
            const kind = await kindOf(f.blob);
            if (!isPicture(kind)) continue;
            const img = await openPicture(f.blob, kind),
              s = Math.min(1, 440 / Math.max(img.width, img.height)),
              small = shrink(img, Math.round(img.width * s), Math.round(img.height * s));
            img.close?.();
            at.append(h('img', { alt: f.name, src: small.toDataURL('image/jpeg', 0.82), width: Math.round(small.width / 2) }));
          } catch {
            /* a file that cannot be shown still stands there with its name */
          }
        }
      })(),
    );
  await Promise.all(jobs.filter(Boolean));
}
const STYLE = `img{max-width:100%;height:auto}body{font:15px/1.5 system-ui,sans-serif;max-width:820px;margin:30px auto;padding:0 16px;color:#111}
h2{border-bottom:1px solid #999;margin:24px 0 6px;font-size:19px}h3{font-size:16px;margin:12px 0 2px}
th,td{border-bottom:1px solid #ccc;padding:4px 8px 4px 0;vertical-align:top;text-align:left;overflow-wrap:anywhere}
table{border-collapse:collapse;width:100%}.cut{color:#555;font-size:13px}.mono{font-family:ui-monospace,monospace;font-size:12px}
.nobr{white-space:nowrap}.origin{border:1px solid #b9770e;border-radius:8px;padding:8px 12px}
h2{break-after:avoid}.graphpic,.evpicture{break-inside:avoid}@media print{.graphpic img{max-height:150mm;width:auto}}`;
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
