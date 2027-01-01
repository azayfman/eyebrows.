import { h, set, btn, num, plural, safeUrl } from '../core/dom.js';
import { M, KINDS, node, pick, nameOf } from './model.js';
import { ownBase } from './kinds.js';
import { list } from './ask.js';
import { pageLink } from './risky.js';
// The Branches view: one item, a branch for each way in which others are linked to it, and the names on the branch. Sites of
// one company stand together. It is made of text, so that every name can be read, on a phone too.

/* Names that belong to one company although they do not look like it. */
const FAMILIES = [
  [
    'Google',
    /^(google|googleapis|googletagmanager|google-analytics|googlesyndication|googleadservices|googleusercontent|googletagservices|googlevideo|gstatic|doubleclick|youtube|youtube-nocookie|youtu|ytimg|ggpht|recaptcha|withgoogle|app-measurement|goo|googlemail)\./,
  ],
  ['Meta', /^(facebook|fbcdn|fbsbx|fb|instagram|cdninstagram|whatsapp|wa|threads|messenger|meta)\.(com|net|me)$/],
  [
    'Microsoft',
    /^(microsoft|microsoftonline|clarity|bing|live|office|office365|outlook|msn|msecnd|azure|azureedge|azurefd|azure-dns|windows|aspnetcdn|sharepoint)\.(com|net|org|info|ms)$/,
  ],
  ['LinkedIn', /^(linkedin|licdn|lnkd)\./],
  ['GitHub', /^(github|githubusercontent|githubassets)\./],
  ['Amazon', /^(amazon|amazonaws|cloudfront|media-amazon|ssl-images-amazon|amazon-adsystem|awsstatic|awsdns-\d+)\./],
  ['Cloudflare', /^(cloudflare|cloudflareinsights|cloudflarestream)\./],
  ['X (Twitter)', /^(x\.com|twitter\.com|twimg\.com|t\.co)$/],
  ['Apple', /^(apple|icloud|mzstatic|cdn-apple|itunes)\.com$/],
  ['Adobe', /^(adobe|typekit|adobedtm|omtrdc|demdex|everesttech|2o7|adobecqms)\.(com|net)$/],
  ['Akamai', /^(akamai|akamaized|akamaihd|akamaiedge|edgekey|edgesuite|akam|go-mpulse)\.(com|net)$/],
  ['Fastly', /^(fastly|fastlylb)\./],
  ['TikTok', /^(tiktok|tiktokcdn|tiktokcdn-us|ttwstatic)\.com$/],
  ['Pinterest', /^(pinterest\..*|pinimg\.com|pin\.it)$/],
  ['Vimeo', /^(vimeo|vimeocdn)\.com$/],
  ['Yahoo', /^(yahoo|yimg|yahoodns)\./],
  ['HubSpot', /^(hubspot|hs-scripts|hsforms|hs-analytics|hs-banner|hscollectedforms|hubapi|hsappstatic)\.(com|net)$/],
  ['Salesforce', /^(salesforce|force|pardot|exacttarget|salesforceliveagent)\.com$/],
  ['OneTrust', /^(onetrust\.com|cookielaw\.org|cookiepro\.com)$/],
  ['PayPal', /^(paypal|paypalobjects|braintreegateway)\.com$/],
  ['Proofpoint', /^(pphosted|proofpoint|ppe-hosted)\.com$/],
  ['Reddit', /^(reddit\.com|redd\.it|redditstatic\.com|redditmedia\.com)$/],
  ['WordPress', /^(wordpress\.com|wordpress\.org|wp\.com|w\.org|gravatar\.com)$/],
  ['Wikimedia', /^(wikipedia|wikimedia|wikidata|mediawiki|wiktionary)\.org$/],
];
/** Whose site this is: a company with sites of many names, or else the name that was registered. */
export function family(host) {
  const h = host.toLowerCase().replace(/\.$/, ''),
    own = ownBase(h);
  return FAMILIES.find(f => f[1].test(own.host || own.name))?.[0] || own.name;
}
/* The branches of a website, in the order in which one asks about them: [title, fits(link)] */
const out = (...l) => new RegExp(`^(${l.join('|')})$`),
  CODE = /programs|pages inside/,
  SITE = [
    ['Loads programs from', e => /^loads from$/.test(e.label) && CODE.test(e.facts?.What || '')],
    ['Loads pictures, fonts and styles from', e => /^loads from$/.test(e.label)],
    ['Links to', e => /^links to$/.test(e.label)],
    ['May use, by its own list', e => /^may use$/.test(e.label)],
    ['Mail', e => out('gets mail at', 'has mail sent by').test(e.label)],
    ['Name servers', e => /^uses name server$/.test(e.label)],
    ['Host and addresses', e => out('points to', 'is run on', 'leads to').test(e.label)],
  ];
const big = s => s.charAt(0).toUpperCase() + s.slice(1);
/**
 * What is linked to an item, by the kind of link: [{ title, links, groups: [{ name, rows: [{ n: item, e: link }] }] }].
 * Groups with the surest links and the most names come first.
 */
export function branches(c, root, shown = () => true) {
  const all = new Map(),
    items = new Map(c.nodes.map(n => [n.id, n]));
  for (const e of c.edges) {
    const to = e.a === root.id,
      n = items.get(to ? e.b : e.a);
    if ((!to && e.b !== root.id) || !n || n === root || !shown(n)) continue;
    const at = to ? SITE.findIndex(s => s[1](e)) : -1,
      title = at >= 0 ? SITE[at][0] : to ? big(e.label) : `… ${e.label} ${root.label}`,
      b = all.get(title) || all.set(title, { title, at: at < 0 ? 99 : at, links: 0, by: new Map() }).get(title),
      name = n.kind === 'domain' ? family(n.label) : '',
      key = name || n.id,
      g = b.by.get(key) || b.by.set(key, { name, rows: [] }).get(key);
    if (g.rows.some(r => r.n === n)) continue;
    g.rows.push({ n, e });
    b.links++;
  }
  const sure = g => Math.max(...g.rows.map(r => r.e.c));
  return [...all.values()]
    .sort((a, b) => a.at - b.at || b.links - a.links)
    .map(({ title, links, by }) => ({
      title,
      links,
      groups: [...by.values()].sort((a, b) => sure(b) - sure(a) || b.rows.length - a.rows.length),
    }));
}
/** The place of an item on the branches of another: items of one branch, and in it of one company, get neighbouring numbers. */
export function branchOrder(c, root) {
  const m = new Map();
  let k = 0;
  branches(c, root).forEach((b, i) => b.groups.forEach(g => g.rows.forEach(r => m.has(r.n.id) || m.set(r.n.id, [i, k++]))));
  return m;
}

const FEW = 12, // companies or items of a branch that are listed at first
  WORD = { 2: 'Likely', 1: 'Name match only' };
/**
 * The view itself. opts: visible() the items that are not switched off, found() the ids that fit the search or null,
 * sample(certainty) a piece of line, ask(item, id) runs a lookup again, lookup(id) its definition.
 */
export function branchView(opts) {
  const el = h('div', { class: 'wrap branches', hidden: true }),
    more = new Set(), // branches that are shown in full
    turned = new Map(); // what the person opened or closed: title -> open
  let root = null,
    of = null; // the case it belongs to
  const narrow = matchMedia('(max-width: 700px)');
  narrow.addEventListener('change', () => draw());
  // plain: the branch itself says how sure all of it is
  const about = (r, plain) =>
    [
      !plain && WORD[r.e.c],
      r.e.gone && 'No longer listed',
      ...Object.entries(r.e.facts || {}).map(([k, v]) => (k === 'What' || k === 'For' ? big(String(v)) : `${k}: ${v}`)),
    ]
      .filter(Boolean)
      .join('. ');
  const row = (r, plain) =>
    h(
      'li',
      { class: 'leaf' + (r.e.c < 3 ? ' c' + r.e.c : '') },
      h(
        'button',
        {
          type: 'button',
          class: 'look',
          'data-id': r.n.id,
          'aria-pressed': M.sel.has(r.n.id),
          title: KINDS[r.n.kind][0],
          onclick: () => pick([r.n.id]),
        },
        h('span', { class: 'nm' }, nameOf(r.n)),
        // inside the button, so that the frame of a chosen one goes around both
        about(r, plain) && h('span', { class: 'fine' }, about(r, plain)),
      ),
    );
  const isOpen = b => !!opts.found() || (turned.get(b.title) ?? (!narrow.matches || b.links <= 3));
  function branch(b, own) {
    const only = new Set(b.groups.flatMap(g => g.rows.map(r => r.e.c))),
      plain = only.size === 1,
      firm = g => (g.name === own ? g.name + ' itself' : g.name),
      c = Math.max(...only),
      few = !more.has(b.title) && b.groups.length > FEW + 2,
      l = few ? b.groups.slice(0, FEW) : b.groups,
      left = b.groups.slice(l.length).reduce((s, g) => s + g.rows.length, 0),
      names = b.groups.map(g => (g.rows.length > 1 ? firm(g) : nameOf(g.rows[0].n)));
    return h(
      'details',
      {
        class: 'branch',
        // a phone shows all branches with their first names, and opens the one that is pressed
        open: isOpen(b),
        ontoggle: e => e.target.open !== isOpen(b) && !opts.found() && turned.set(b.title, e.target.open),
      },
      h(
        'summary',
        opts.sample(c),
        h('b', b.title),
        h('span', { class: 'cnt' }, num(b.links)),
        plain && WORD[c] && h('span', { class: 'tag' }, WORD[c]),
        h('span', { class: 'fine peek' }, list(names, 4)),
      ),
      h(
        'ul',
        l.map(g =>
          g.rows.length > 1
            ? h(
                'li',
                { class: 'firm' },
                h('b', firm(g)),
                h('span', { class: 'fine' }, ` ${plural(g.rows.length, 'site')}`),
                h(
                  'ul',
                  g.rows.map(r => row(r, plain)),
                ),
              )
            : row(g.rows[0], plain),
        ),
        left > 0 &&
          h(
            'li',
            { class: 'leaf' },
            btn(`Show ${num(left)} more`, () => (more.add(b.title), draw()), 'sm'),
          ),
      ),
    );
  }
  function draw() {
    if (el.hidden) return;
    if (of !== M.c) {
      of = M.c;
      root = null;
      more.clear();
      turned.clear();
    }
    const vis = opts.visible(),
      count = new Map();
    for (const e of M.c.edges) for (const i of [e.a, e.b]) count.set(i, (count.get(i) || 0) + 1);
    const top = vis.filter(n => count.get(n.id) > 1).sort((a, b) => count.get(b.id) - count.get(a.id)),
      n = (root && vis.includes(node(root)) && node(root)) || top[0] || vis[0],
      had = el.contains(document.activeElement) && document.activeElement.dataset.id,
      y = el.scrollTop;
    if (!n) return set(el, h('p', { class: 'note' }, 'Nothing is on the graph yet.'));
    const ok = new Set(vis),
      hits = opts.found(),
      l = branches(M.c, n, x => ok.has(x) && (!hits || hits.has(x.id))),
      near = l.reduce((s, b) => s + b.links, 0),
      missing = Object.entries(n.miss || {}),
      choose = h(
        'select',
        { 'aria-label': 'Whose links are shown', onchange: e => ((root = e.target.value), more.clear(), turned.clear(), draw()) },
        [...new Set([n, ...top.slice(0, 60)])].map(x => h('option', { value: x.id, selected: x === n }, nameOf(x))),
      ),
      chosen = [...M.sel].map(node).find(x => x && x !== n && count.get(x.id) > 1);
    set(
      el,
      h(
        'div',
        { class: 'row' },
        choose,
        h(
          'span',
          { class: 'fine' },
          near ? plural(near, 'link') : hits ? 'Nothing here fits the search.' : 'Nothing is linked to it yet.',
        ),
        n.kind === 'domain' && pageLink('Open the site', safeUrl('https://' + n.label), { class: 'fine' }),
        chosen && btn(`Links of ${nameOf(chosen)}`, () => ((root = chosen.id), more.clear(), turned.clear(), draw()), 'sm'),
      ),
      // what did not answer is missing in the picture, and the picture must say so
      missing.map(([id, m]) => {
        const L = opts.lookup(id);
        return (
          L &&
          h(
            'p',
            { class: 'note warn' },
            `${m.part ? 'Part of this is' : 'This is'} missing here: ${L.name.toLowerCase()}. ${m.error.replace(/\.?$/, '.')} `,
            btn('Ask again', () => opts.ask(n, id), 'sm'),
          )
        );
      }),
      h(
        'div',
        { class: 'trunk' },
        l.map(b => branch(b, n.kind === 'domain' && family(n.label))),
      ),
    );
    el.scrollTop = y;
    if (had) el.querySelector(`[data-id="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
  }
  return {
    el,
    draw,
    /** The selection changed: only the marks move. */
    mark() {
      if (el.hidden) return;
      const c = el.querySelector('.row .btn');
      for (const b of el.querySelectorAll('[data-id]')) b.setAttribute('aria-pressed', M.sel.has(b.dataset.id));
      const s = [...M.sel].map(node).some(x => x && M.c.edges.filter(e => e.a === x.id || e.b === x.id).length > 1);
      if (s || c) draw();
    },
  };
}
