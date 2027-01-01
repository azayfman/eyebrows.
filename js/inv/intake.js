import { h, set, btn, modal, num, plural, toast } from '../core/dom.js';
import * as G from './model.js';
import { M, KINDS, kindName, guess } from './model.js';
import { bring, SAYS } from './bring.js';
import { detailsIn } from './files.js';
import { detailKey, learnPlaces } from './kinds.js';
import { rowsOf, headsIn, rolesOf, detailsOf, isDetail, graphOf, together, toKind, spot, empty, byFile, ROLES, MOST, LINKS, WIDE } from './tables.js'; // prettier-ignore
import { caseName } from './caselist.js';
// Tables and graph files, brought into a case: lists from a spreadsheet (js/inv/tables.js), GraphML and GEXF, also those that this site
// has saved itself. All of them become a case that is never stored, and from there on the rules for bringing things from
// one case into another hold (pour() in model.js). Nothing of a file is left out without a word: what has no place of its own becomes a
// detail, and what is too much is refused as a whole.
const LARGE = 4e7; // bytes

/* ---- reading ---- */
/** The text of a file, whatever a spreadsheet program has written it in. */
async function textOf(f) {
  if (f.size > LARGE) throw new Error('This file is larger than 40 MB. Cut it into parts first.');
  const b = new Uint8Array(await f.arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder('windows-1252').decode(b); // what Excel writes on many computers in Europe
  }
}
/* ---- what this site saves ---- */
const sureness = t => (/name match|not certain/i.test(t) ? 1 : /likely/i.test(t) ? 2 : /certain|your link/i.test(t) ? 3 : 0);
const whose = (t, name) => {
  const l = String(t || '')
    .split('; ')
    .map(x => x.trim())
    .filter(Boolean);
  return l.length ? { by: l[0], ...(l[1] && { more: l.slice(1) }) } : { by: byFile(name) };
};
const at = (heads, r) => k => r[heads.indexOf(k)] ?? '';
const OWNITEMS = ['ID', 'Kind', 'Name', 'Links', 'Sources'],
  OWNLINKS = ['From', 'Link', 'To', 'How sure', 'Sources'];
const starts = (rows, l) => l.every((x, i) => rows[0]?.[i] === x);
/** Latitude and longitude as an item has them, and as a detail when they cannot be read. */
const placed = (lat, lon, facts) => {
  const p = spot(lat, lon);
  if (p) return { lat: p[0], lon: p[1] };
  if (lat || lon) facts.Position = [lat, lon].filter(Boolean).join(', ');
  return {};
};
/**
 * The tables that this site saves itself. They are read whole: numbers, sources, sureness, notes, positions and what is watched. Each
 * gives how many rows say too little to be read.
 */
function ownItems(rows, c) {
  const heads = rows[0],
    end = heads.indexOf('Evidence');
  let left = 0;
  for (const r of rows.slice(1)) {
    const v = at(heads, r),
      kind = toKind(v('Kind')) || 'topic',
      facts = {};
    heads.forEach(
      (k, i) => i > end && r[i] && !['Other details', 'Shares only a name'].includes(k) && (facts[detailKey(k)] = r[i]),
    );
    Object.assign(facts, detailsIn(v('Other details'), '; '));
    if (!v('Name')) {
      left++;
      continue;
    }
    c.nodes.push({
      id: v('ID'),
      kind,
      label: v('Name'),
      ...whose(v('Sources'), c.name),
      facts,
      note: v('Note'),
      url: v('Page'),
      ...placed(v('Latitude'), v('Longitude'), facts),
      ...(v('Hidden') === 'Yes' && { hide: true }),
    });
    if (v('Watched') === 'Yes') c.targets.push(v('ID'));
  }
  return left;
}
function ownLinks(rows, c) {
  const have = new Map(c.nodes.map(n => [n.id, n])),
    /** The item at the end of a link: from the file with the items, from the open case, or made from its name. */
    item = (id, name) => {
      if (have.has(id)) return id;
      const here = G.node(id),
        n =
          here && G.nameOf(here) === name
            ? { id, kind: here.kind, label: here.label, by: 'You', ref: true }
            : { id, kind: guess(name), label: name, by: byFile(c.name), facts: {} };
      have.set(id, n);
      c.nodes.push(n);
      return id;
    };
  let left = 0;
  for (const r of rows.slice(1)) {
    const v = at(rows[0], r),
      // a file that was worked on by hand may have lost the numbers
      a = v('From ID') || 'n:' + v('From'),
      b = v('To ID') || 'n:' + v('To'),
      facts = detailsIn(v('Details'), '; '),
      { Note: note, ...rest } = facts;
    if (!v('From') || !v('To')) {
      left++;
      continue;
    }
    c.edges.push({
      a: item(a, v('From')),
      b: item(b, v('To')),
      label: v('Link') || 'linked to',
      c: sureness(v('How sure')) || 3,
      ...(/checked by you/.test(v('How sure')) && { checked: Date.now() }),
      ...whose(v('Sources'), c.name),
      ...(Object.keys(rest).length && { facts: rest }),
      ...(note && { note }),
    });
  }
  return left;
}
/** Several links that say the same of the same two, such as payments, as one link that has what each of them says. */
function oneLink(c) {
  const all = new Map();
  for (const e of c.edges) {
    const k = JSON.stringify([e.a, e.b, e.label]);
    (all.get(k) || all.set(k, []).get(k)).push(e);
  }
  if (all.size === c.edges.length) return;
  c.edges = [...all.values()].map(([e, ...l]) => {
    if (!l.length) return e;
    const facts = together([e, ...l].map(x => Object.entries(x.facts || {}))),
      once = k => [...new Set([e, ...l].flatMap(x => x[k] || []))],
      [by, ...more] = [...new Set([...once('by'), ...once('more')])],
      note = once('note').join('\n');
    return {
      ...e,
      by,
      ...(more.length && { more }),
      c: Math.max(...[e, ...l].map(x => x.c)),
      ...(once('checked').length && { checked: Math.max(...once('checked')) }),
      ...(Object.keys(facts).length && { facts }),
      ...(note && { note }),
    };
  });
}
/* ---- graph files ---- */
/** GraphML and GEXF, from this site or from another program: { c, loose: links that do not have two ends }. */
export function graphFile(text, name) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error(`“${name}” is damaged: it is not written the way such a file should be.`);
  const all = (el, t) => [...el.getElementsByTagNameNS('*', t)],
    root = doc.documentElement.localName.toLowerCase(),
    c = empty(name);
  if (root !== 'graphml' && root !== 'gexf') throw new Error(`“${name}” holds no graph. GraphML and GEXF can be read.`);
  const gexf = root === 'gexf',
    own = gexf ? all(doc, 'creator')[0]?.textContent === 'Highbrow' : all(doc, 'key').some(k => k.id === 'edge_no_longer_listed' || k.getAttribute('id') === 'edge_no_longer_listed'), // prettier-ignore
    titles = new Map();
  if (gexf)
    for (const l of all(doc, 'attributes'))
      for (const a of all(l, 'attribute')) titles.set(l.getAttribute('class') + a.getAttribute('id'), a.getAttribute('title'));
  else for (const k of all(doc, 'key')) titles.set(k.getAttribute('id'), k.getAttribute('attr.name') || '');
  /** What is written at an item or link: Map(name in small letters -> [name, value]). What stands there twice under one name stays. */
  const valuesOf = (el, cls) => {
    const m = new Map(),
      put = (k, v) => {
        if (!k || !v) return;
        const low = k.toLowerCase(),
          had = m.get(low)?.[1];
        if (!had) m.set(low, [k, v]);
        else if (low === 'label') had === v || m.set('label ', ['Other label', v]);
        else if (!had.split('; ').includes(v)) m.set(low, [k, `${had}; ${v}`]);
      };
    if (gexf) {
      put('label', el.getAttribute('label') || '');
      if (!own)
        for (const k of ['start', 'end', 'weight']) {
          const v = el.getAttribute(k);
          if (v && !(k === 'weight' && +v === 1)) put(k[0].toUpperCase() + k.slice(1), v);
        }
      for (const a of all(el, 'attvalue'))
        put(titles.get(cls + (a.getAttribute('for') ?? a.getAttribute('id'))), a.getAttribute('value'));
    } else
      for (const d of [...el.children].filter(x => x.localName === 'data')) {
        const words = all(d, cls === 'node' ? 'NodeLabel' : 'EdgeLabel')[0]?.textContent.trim(); // yEd
        if (words) {
          const name = m.get('label');
          m.delete('label');
          put('label', words); // what is drawn there is its name
          if (name) put(...name);
        } else if (!d.children.length) put(titles.get(d.getAttribute('key')), d.textContent.trim());
      }
    return m;
  };
  const take = (m, ...l) => {
    for (const k of l) {
      const v = m.get(k)?.[1];
      if (v) return (m.delete(k), v);
    }
    return '';
  };
  const /** The web page of an item. What is no address stays a detail. */
    pageOf = m => {
      const k = ['page', 'url'].find(k => /^https?:\/\//i.test(m.get(k)?.[1]));
      return k ? take(m, k) : '';
    },
    /** Its position, unless it cannot be read: then it stays a detail. */
    spotOf = m => {
      const [a, b] = [['latitude', 'lat'], ['longitude', 'lon', 'lng']].map(l => l.find(k => m.has(k))), // prettier-ignore
        p = a && b && spot(m.get(a)[1], m.get(b)[1]);
      if (!p) return {};
      m.delete(a);
      m.delete(b);
      return { lat: p[0], lon: p[1] };
    };
  const ids = new Map();
  let loose = 0;
  for (const el of all(doc, 'node')) {
    const m = valuesOf(el, 'node'),
      id = el.getAttribute('id') || '',
      label = take(m, 'label', 'name', 'shared name', 'title') || id,
      word = take(m, 'kind') || (toKind(m.get('type')?.[1]) && take(m, 'type')),
      page = pageOf(m),
      n = {
        id: id || `n${c.nodes.length}`,
        label,
        kind: toKind(word) || guess(label),
        ...whose(own && take(m, 'sources'), name),
        note: take(m, 'note', 'description'),
        ...(page && { url: page }),
        ...spotOf(m),
      };
    if (own) m.delete('added');
    n.facts = { ...(own ? detailsIn(take(m, 'details'), '\n') : {}), ...Object.fromEntries(m.values()) };
    if (word && !toKind(word)) n.facts.Type = word;
    if (own && gexf) {
      const q = all(el, 'color')[0],
        hex = q && '#' + ['r', 'g', 'b'].map(k => (+q.getAttribute(k)).toString(16).padStart(2, '0')).join('');
      if (hex && hex !== KINDS[n.kind][1]) n.color = hex;
    }
    ids.set(id, n.id);
    c.nodes.push(n);
  }
  for (const el of all(doc, 'edge')) {
    const m = valuesOf(el, 'edge'),
      sure = own || sureness(m.get('sure')?.[1]) ? take(m, 'sure') : '',
      a = ids.get(el.getAttribute('source')),
      b = ids.get(el.getAttribute('target'));
    if (!a || !b || a === b) {
      loose++;
      continue;
    }
    const e = {
      a,
      b,
      label: take(m, 'label', 'relationship', 'interaction', 'relation', 'type') || 'linked to',
      c: sureness(sure) || 2,
      ...(/checked by you/.test(sure) && { checked: Date.now() }),
      ...whose(own && take(m, 'sources'), name),
      note: take(m, 'note', 'description'),
    };
    if (own) m.delete('no_longer_listed');
    const facts = { ...(own ? detailsIn(take(m, 'details'), '; ') : {}), ...Object.fromEntries(m.values()) };
    if (Object.keys(facts).length) e.facts = facts;
    c.edges.push(e);
  }
  if (!c.nodes.length) throw new Error(`“${name}” holds no items.`);
  oneLink(c);
  return { c, loose };
}

/* ---- the window ---- */
const short = s => (s.length > 26 ? s.slice(0, 24) + '…' : s);
/** Reads tables and graph files and asks where they go. Gives whether something was brought in. */
export async function intake(files) {
  const odd = files.find(f => /\.(xlsx?|ods|numbers)$/i.test(f.name));
  if (odd)
    throw new Error(`“${odd.name}” is a whole workbook. Save the sheet as CSV in your spreadsheet program, and open that.`);
  const own = [], // what is read whole: { c, skipped, loose: links without two ends }
    lists = []; // tables of which the reader says what the columns are
  // the items first, so that the links find them
  const read = await Promise.all(files.map(async f => ({ name: f.name, text: await textOf(f) })));
  const tables = [];
  for (const { name, text } of read)
    if (/\.(graphml|gexf|xml)$/i.test(name) || /^\ufeff?\s*<\?xml|^\s*<(graphml|gexf)\b/i.test(text))
      own.push(graphFile(text, name));
    else {
      const rows = rowsOf(text);
      if (!rows.length) throw new Error(`“${name}” is empty.`);
      tables.push({ name, rows });
    }
  // “Köln” and “Cologne” are one town, and “New York” is no person
  if (tables.length) await learnPlaces();
  const mine = tables.filter(t => starts(t.rows, OWNITEMS) || starts(t.rows, OWNLINKS));
  if (mine.length) {
    const c = empty(mine.map(t => t.name).join(' and '));
    let skipped = 0,
      loose = 0;
    for (const t of mine.filter(t => starts(t.rows, OWNITEMS))) skipped += ownItems(t.rows, c);
    for (const t of mine.filter(t => starts(t.rows, OWNLINKS))) loose += ownLinks(t.rows, c);
    oneLink(c);
    own.push({ c, skipped, loose });
  }
  lists.push(...tables.filter(t => !mine.includes(t)));
  return new Promise(ok => {
    let did = false;
    const said = h('p', { role: 'status', 'aria-live': 'polite', style: { marginTop: '8px' } }),
      pages = lists.map(t => columns(t, () => count())),
      parts = () => [...own, ...pages.map(p => p.get())],
      all = () =>
        parts().map(({ c }) => {
          const x = G.tidied(c);
          x.from.t = Date.now(); // all of it is only what the file says
          return x;
        }),
      add = btn('Add to the open case', () => go(false), 'hot'),
      fresh = btn('Make a new case of it', () => go(true)),
      d = modal(
        files.length > 1 ? `Open ${files.length} files` : `Open “${files[0].name}”`,
        own.length > 0 &&
          h(
            'p',
            { class: 'note' },
            'What the file says about sources is kept as what the file says: nobody has asked them here yet.',
          ),
        pages.map(p => p.el),
        said,
        h('div', { class: 'row', style: { marginTop: '10px' } }, add, fresh),
      );
    function count() {
      const l = parts(),
        sum = f => l.reduce((k, x) => k + (f(x) || 0), 0),
        n = sum(x => x.c.nodes.length),
        e = sum(x => x.c.edges.length),
        [left, loose, many, apart] = ['skipped', 'loose', 'many', 'apart'].map(k => sum(x => x[k])),
        over = n > MOST || e > LINKS || l.some(x => x.over);
      set(
        said,
        over
          ? `This is more than ${num(MOST)} items or ${num(LINKS)} links, and nobody can read a graph of that size. Nothing of it is added. Cut the file into parts.`
          : n
            ? [
                `This gives ${plural(n, 'item')}${e ? ` and ${plural(e, 'link')}` : ''}.`,
                left && `${plural(left, 'row')} without a name ${left === 1 ? 'is' : 'are'} left out.`,
                loose && `${plural(loose, 'link')} that ${loose === 1 ? 'does' : 'do'} not lead from one item to another ${loose === 1 ? 'is' : 'are'} left out.`, // prettier-ignore
                many &&
                  `${plural(many, 'name stands', 'names stand')} in several rows: each is one item with all that its rows say.`,
                apart &&
                  `${plural(apart, 'name stands', 'names stand')} for more than one item: they differ, or nothing says that they are the same. You can merge them on the graph.`,
              ]
                .filter(Boolean)
                .join(' ')
            : 'Choose which column holds the name.',
      );
      add.disabled = fresh.disabled = !n || over;
      add.textContent = M.c.nodes.length || M.c.name ? `Add to “${short(caseName(M.c))}”` : 'Add to the open case';
      fresh.hidden = !M.c.nodes.length;
    }
    async function go(into) {
      add.disabled = fresh.disabled = true;
      try {
        const l = all();
        if (into) {
          if (!(await G.fresh())) return count();
          M.c.name = files[0].name.replace(/\.[^.]+$/, '');
        }
        const steps = [];
        for (const c of l) {
          const r = await bring(c, M.c.id);
          steps.push(`“${c.name}” gave ${SAYS(r)}.`);
        }
        did = true;
        d.close();
        const step = G.nextUndo();
        toast(steps.join(' '), undefined, {
          t: 'Undo',
          run: () => (G.nextUndo() === step ? l.forEach(() => G.back()) : toast('Something else was changed since. Use Undo on the graph.')), // prettier-ignore
        });
      } catch (e) {
        set(said, h('span', { class: 'bad' }, `This did not work. ${e.message}`));
        add.disabled = fresh.disabled = false;
      }
    }
    d.addEventListener('close', () => ok(did));
    count();
  });
}
/** Asks what the columns of a table are, each with a few of its values. tell(): something was changed. */
function columns({ name, rows }, tell) {
  const guessed = headsIn(rows),
    full = rows.reduce((n, r) => Math.max(n, r.findLastIndex(Boolean) + 1), 0),
    wide = Math.min(WIDE, full),
    first = rows[0]
      .filter(Boolean)
      .slice(0, 4)
      .map(x => `“${short(x)}”`)
      .join(', ');
  let top = guessed.top,
    sure = guessed.sure,
    kind = '',
    tokind = '',
    roles,
    chosen, // the columns that the reader has decided about
    picks,
    again = () => {}, // works out anew whose the details are that the reader has said nothing about
    result;
  const heads = () => Array.from({ length: wide }, (_, i) => (top && rows[0][i]) || ''),
    body = () => (top ? rows.slice(1) : rows),
    box = h('div', { class: 'colpick' }),
    about = h('p', { class: 'note' }),
    ask = h('p', { class: 'fine warn', role: 'status' }),
    kinds = (label, pick) =>
      h(
        'label',
        { class: 'f' },
        label,
        h(
          'select',
          { onchange: e => (pick(e.target.value), again(), work()) },
          h('option', { value: '' }, 'Work it out from each name'),
          Object.keys(KINDS).map(k => h('option', { value: k }, kindName(k))),
        ),
      ),
    kindB = kinds('The items are', v => (kind = v)),
    toB = kinds('What they are linked to is', v => (tokind = v));
  const read = () => {
    result = graphOf(body(), heads(), roles, { name, kind, tokind });
    kindB.hidden = roles.includes('kind');
    toB.hidden = !roles.includes('to') || roles.includes('tokind');
  };
  const work = () => (read(), tell());
  const draw = () => {
    const l = body(),
      hs = heads();
    roles = rolesOf(hs, l, { kind, tokind });
    chosen = new Set();
    set(
      about,
      `“${name}” has ${plural(l.length, 'row')}. Say what its columns are.`,
      full > WIDE && ` Only the first ${WIDE} of its ${num(full)} columns can be read.`,
    );
    set(
      ask,
      top
        ? `The first row, ${first}, is taken for the names of the columns. Take the tick away if it is one like the others.`
        : `The first row, ${first}, is read like the others. Tick the box if it only says what the columns are.`,
    );
    ask.hidden = sure;
    const put = (i, r) => (picks[i].value = roles[i] = r);
    again = () => detailsOf(hs, l, roles, j => !chosen.has(j), { kind, tokind }).forEach((x, j) => x !== roles[j] && put(j, x));
    picks = roles.map((r, i) =>
      h(
        'select',
        {
          'aria-label': `What is ${hs[i] ? `“${hs[i]}”` : `column ${i + 1}`}?`,
          onchange: e => {
            const v = e.target.value;
            chosen.add(i);
            // only details can be many: what held this part before becomes a detail
            if (!isDetail(v)) roles.forEach((x, j) => x === v && j !== i && (put(j, 'fact'), chosen.delete(j)));
            roles[i] = v;
            again(); // whose details the others are depends on what there is
            work();
          },
        },
        Object.entries(ROLES).map(([k, t]) => h('option', { value: k, selected: k === r }, t)),
      ),
    );
    set(
      box,
      picks.map((p, i) =>
        h(
          'div',
          { class: 'colrow' },
          h(
            'div',
            h('b', hs[i] || `Column ${i + 1}`),
            h(
              'span',
              { class: 'fine' },
              [...new Set(l.slice(0, 50).map(r => r[i]).filter(Boolean))] // prettier-ignore
                .slice(0, 3)
                .map(x => (x.length > 40 ? x.slice(0, 38) + '…' : x))
                .join(', ') || 'Empty',
            ),
          ),
          p,
        ),
      ),
    );
  };
  draw();
  read();
  const el = h(
    'section',
    { class: 'col' },
    about,
    h(
      'label',
      { class: 'ck' },
      h('input', { type: 'checkbox', checked: top, onchange: e => ((top = e.target.checked), (sure = true), draw(), work()) }),
      'The first row says what the columns are',
    ),
    ask,
    box,
    h('div', { class: 'row' }, kindB, toB),
  );
  return { el, get: () => result };
}
