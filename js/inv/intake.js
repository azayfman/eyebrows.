import { h, set, btn, modal, num, plural, toast } from '../core/dom.js';
import * as G from './model.js';
import { M, KINDS, kindName, guess } from './model.js';
import { bring, SAYS } from './bring.js';
import { caseName } from './caselist.js';
// Tables and graph files, brought into a case: lists from a spreadsheet (CSV, or text with tabs), GraphML and GEXF, also those that
// this site has saved itself. All of them become a case that is never stored, and from there on the rules for bringing things from
// one case into another hold (pour() in model.js).
const MOST = 5000, // items or rows in one go
  LARGE = 4e7; // bytes
const byFile = name => `the file “${name}”`;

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
/** A table as rows of cells. The sign between the cells is worked out from the first lines. */
export function rowsOf(text) {
  let t = text.replace(/^\ufeff/, ''),
    sign = /^sep=(.)\r?\n/i.exec(t)?.[1]; // Excel can say it itself
  if (sign) t = t.slice(t.indexOf('\n') + 1);
  const read = (s, most = Infinity) => {
    const rows = [];
    let row = [],
      cell = '',
      i = 0;
    const end = () => {
      // an apostrophe that keeps a spreadsheet from taking a text for a formula is no part of it
      row.push(cell.trim().replace(/^'(?=\s*[=+\-@])/, ''));
      cell = '';
    };
    for (; i < t.length && rows.length < most; i++) {
      const c = t[i];
      if (c === '"' && !cell.trim()) {
        cell = '';
        for (i++; i < t.length; i++)
          if (t[i] !== '"') cell += t[i];
          else if (t[i + 1] === '"') cell += t[i++];
          else break;
      } else if (c === s) end();
      else if (c === '\n') {
        end();
        rows.push(row);
        row = [];
      } else if (c !== '\r') cell += c;
    }
    if (rows.length < most && (cell || row.length)) {
      end();
      rows.push(row);
    }
    return rows.filter(r => r.some(Boolean));
  };
  if (!sign) {
    // the right one cuts every line into as many cells, and into more than one
    const worth = s => {
      const l = read(s, 30).map(r => r.length),
        most = Math.max(0, ...l);
      return most < 2 ? 0 : (l.filter(n => n === most).length / l.length) * 100 + Math.min(most, 50);
    };
    [sign] = [',', ';', '\t', '|'].map(s => [s, worth(s)]).sort((a, b) => b[1] - a[1])[0];
  }
  return read(sign);
}

/* ---- what the columns are ---- */
const ROLES = {
  name: 'Name of the item',
  kind: 'Kind of the item',
  note: 'Note',
  url: 'Web page about it',
  lat: 'Latitude',
  lon: 'Longitude',
  to: 'Name of what it is linked to',
  tokind: 'Kind of that',
  rel: 'What the link says',
  by: 'Who says so',
  fact: 'A detail of the item',
  '': 'Leave out',
};
const HEADS = {
  name: /^(name|label|title|entity|item|node|from|source|company|organi[sz]ation|person|full ?name|website|domain|vessel|ship|von|firma|titel|quelle|nom|nombre|nome)$/i,
  kind: /^(kind|type|category|class|entity ?type|from ?(kind|type)|source ?type|art|typ|kategorie)$/i,
  note: /^(notes?|comments?|remarks?|description|notiz|bemerkung|kommentar|beschreibung)$/i,
  url: /^(url|link|page|web ?page|web ?site|source ?url|adresse im netz)$/i,
  lat: /^(lat|latitude|breite|breitengrad|y)$/i,
  lon: /^(lon|lng|long|longitude|länge|längengrad|x)$/i,
  to: /^(to|target|linked ?to|connected ?to|related ?to|parent( ?company)?|owned ?by|owner|nach|zu|ziel)$/i,
  tokind: /^(to|target) ?(kind|type)$/i,
  rel: /^(relation(ship)?|rel|link|link ?type|edge|edge ?label|interaction|role|beziehung|rolle)$/i,
  by: /^(sources?|who says so|according to|reference|quellen?)$/i,
};
/** A first guess what each column is. heads: what stands above them. */
export function rolesOf(heads, rows) {
  const used = new Set(),
    // in a list of links, “Source” is where a link begins and “Link” what it says; else one is who says so and the other a page
    links = heads.some(x => HEADS.to.test(x)),
    web = i => rows.slice(0, 20).some(r => /^https?:\/\//i.test(r[i] || '')),
    out = heads.map((x, i) => {
      const order = ['to', 'tokind', 'kind', 'lat', 'lon', links ? 'rel' : 'url', links ? 'url' : 'rel', 'note', ...(links ? ['name', 'by'] : ['by', 'name'])]; // prettier-ignore
      let r = order.find(k => HEADS[k].test(x) && !used.has(k)) || 'fact';
      if (r === 'url' && !web(i)) r = 'fact';
      if (r === 'rel' && !links) r = 'fact';
      if (r !== 'fact') used.add(r);
      return r;
    });
  // one of them has to be the name: the first that is a text and differs from row to row
  if (!used.has('name')) {
    const differ = i => new Set(rows.slice(0, 200).map(r => r[i])).size / Math.min(200, rows.length || 1),
      words = i => rows.slice(0, 20).some(r => /\p{L}/u.test(r[i] || '')),
      l = heads.map((_, i) => i).filter(i => ['fact', 'by', 'url'].includes(out[i]) && rows.some(r => r[i])),
      i = l.find(i => words(i) && differ(i) > 0.6) ?? l.find(words) ?? l[0];
    if (i != null) out[i] = 'name';
  }
  return out;
}
/** Whether the first row says what the columns are. */
export function hasHeads(rows) {
  const r = rows[0] || [];
  if (rows.length < 2 || new Set(r.filter(Boolean)).size < r.filter(Boolean).length) return false;
  if (r.some(x => Object.values(HEADS).some(q => q.test(x)))) return true;
  return r.every(x => !x || (x.length < 50 && !/^[+-]?[\d.,\s]+$/.test(x) && ['topic', 'person', 'org'].includes(guess(x))));
}
/** The kind that a word stands for, such as “Company” or “Ship”. */
const WORDS = {
  org: 'organisation organization company companies firm business corporation entity agency ngo bank unternehmen firma organisation',
  person: 'people human individual man woman name personen',
  domain: 'domain site host hostname webseite internet',
  url: 'link web address webpage article uri',
  ip: 'ip ipv4 ipv6 server',
  asn: 'as network asn',
  email: 'e-mail mail emailaddress',
  username: 'user nickname alias handle benutzername',
  account: 'profile social konto',
  phone: 'telephone tel mobile telefon number',
  place: 'location address city town building port ort adresse stadt',
  country: 'nation state land',
  vessel: 'vessel boat ship schiff',
  aircraft: 'plane airplane helicopter flugzeug',
  vehicle: 'car truck auto fahrzeug',
  event: 'meeting incident ereignis',
};
export function toKind(t) {
  const s = String(t || '')
    .trim()
    .toLowerCase();
  if (!s) return '';
  return (
    Object.keys(KINDS).find(k => k === s || kindName(k).toLowerCase() === s) ||
    Object.keys(WORDS).find(k => KINDS[k] && ` ${WORDS[k]} `.includes(` ${s} `)) ||
    ''
  );
}
const coord = t => {
  const s = String(t ?? '').trim();
  return s ? +s.replace(/^([+-]?\d+),(\d+)$/, '$1.$2') : null;
};

/* ---- from rows to a case ---- */
const empty = name => ({ ...G.blank(), name, from: { t: Date.now(), name } });
const sureness = t => (/name match|not certain/i.test(t) ? 1 : /likely/i.test(t) ? 2 : /certain|your link/i.test(t) ? 3 : 0);
/** “Founded: 2009; Country: Malta” as { Founded, Country }. What has no name goes on with the one before. */
export function detailsIn(t, cut) {
  const out = {};
  let k;
  for (const p of String(t || '').split(cut)) {
    const m = /^([^:\n]{1,80}): ?([^]*)$/.exec(p);
    if (m && m[1].trim()) out[(k = m[1].trim())] = m[2];
    else if (k) out[k] += (cut === '\n' ? '\n' : cut) + p;
  }
  return out;
}
const whose = (t, name) => {
  const l = String(t || '')
    .split('; ')
    .map(x => x.trim())
    .filter(Boolean);
  return l.length ? { by: l[0], ...(l[1] && { more: l.slice(1) }) } : { by: byFile(name) };
};
const at = (heads, r) => k => r[heads.indexOf(k)] ?? '';
const ITEMS = ['ID', 'Kind', 'Name', 'Links', 'Sources'],
  LINKS = ['From', 'Link', 'To', 'How sure', 'Sources'];
const starts = (rows, l) => l.every((x, i) => rows[0]?.[i] === x);
/** The tables that this site saves itself. They are read whole: numbers, sources, sureness, notes, positions and what is watched. */
function ownItems(rows, c) {
  const heads = rows[0],
    end = heads.indexOf('Evidence');
  for (const r of rows.slice(1)) {
    const v = at(heads, r),
      kind = toKind(v('Kind')) || 'topic',
      facts = {};
    heads.forEach((k, i) => i > end && r[i] && !['Other details', 'Shares only a name'].includes(k) && (facts[k] = r[i]));
    Object.assign(facts, detailsIn(v('Other details'), '; '));
    c.nodes.push({
      id: v('ID'),
      kind,
      label: v('Name'),
      ...whose(v('Sources'), c.name),
      facts,
      note: v('Note'),
      url: v('Page'),
      ...(v('Latitude') !== '' && { lat: coord(v('Latitude')), lon: coord(v('Longitude')) }),
      ...(v('Hidden') === 'Yes' && { hide: true }),
    });
    if (v('Watched') === 'Yes') c.targets.push(v('ID'));
  }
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
  for (const r of rows.slice(1)) {
    const v = at(rows[0], r),
      // a file that was worked on by hand may have lost the numbers
      a = v('From ID') || 'n:' + v('From'),
      b = v('To ID') || 'n:' + v('To'),
      facts = detailsIn(v('Details'), '; '),
      { Note: note, ...rest } = facts;
    if (!v('From') || !v('To')) continue;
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
}
/** Any other table. roles: what each column is, kind and tokind: what the things are where no column says so. */
export function graphOf(rows, heads, roles, { name, kind = '', tokind = '' }) {
  const c = empty(name),
    col = k => roles.indexOf(k),
    get = (r, k) => (col(k) < 0 ? '' : r[col(k)] || ''),
    by = byFile(name),
    new_ = new Set(M.fresh),
    // without a column for it, the heading says how: “Parent company”. “Target” says nothing
    over = (heads[col('to')] || '').slice(0, 80),
    says = !over || /^(to|target|(linked|connected|related) ?to|nach|zu|ziel)$/i.test(over) ? 'linked to' : over;
  let skipped = 0;
  G.within(c, () => {
    for (const r of rows) {
      const label = get(r, 'name');
      if (!label) {
        skipped++;
        continue;
      }
      const lat = coord(get(r, 'lat')),
        lon = coord(get(r, 'lon')),
        who = get(r, 'by') || by,
        facts = Object.fromEntries(
          roles.flatMap((x, i) => (x === 'fact' && r[i] ? [[(heads[i] || `Column ${i + 1}`).slice(0, 80), r[i]]] : [])),
        ),
        n = G.add(toKind(get(r, 'kind')) || kind || guess(label), label, {
          facts,
          by: who,
          note: get(r, 'note'),
          url: /^https?:\/\//i.test(get(r, 'url')) ? get(r, 'url') : '',
          ...(Number.isFinite(lat) && Number.isFinite(lon) && lat != null && { lat, lon }),
        }),
        to = get(r, 'to');
      if (!n || !to) continue;
      const o = G.add(toKind(get(r, 'tokind')) || tokind || guess(to), to, { by: who });
      if (o && o !== n) G.connect(n, o, get(r, 'rel').slice(0, 300) || says, { by: who, c: 2 });
    }
  });
  for (const i of M.fresh) if (!new_.has(i)) M.fresh.delete(i); // they are not on the graph yet
  return { c, skipped };
}
/** GraphML and GEXF, from this site or from another program. */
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
  /** What is written at an item or link: Map(name in small letters -> [name, value]). */
  const valuesOf = (el, cls) => {
    const m = new Map(),
      put = (k, v) => k && v && m.set(k.toLowerCase(), [k, v]);
    if (gexf) {
      put('label', el.getAttribute('label') || '');
      for (const a of all(el, 'attvalue'))
        put(titles.get(cls + (a.getAttribute('for') ?? a.getAttribute('id'))), a.getAttribute('value'));
    } else
      for (const d of [...el.children].filter(x => x.localName === 'data')) {
        const words = all(d, cls === 'node' ? 'NodeLabel' : 'EdgeLabel')[0]?.textContent.trim(); // yEd
        if (words) put('label', words);
        else if (!d.children.length) put(titles.get(d.getAttribute('key')), d.textContent.trim());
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
  const ids = new Map();
  for (const el of all(doc, 'node')) {
    const m = valuesOf(el, 'node'),
      id = el.getAttribute('id') || '',
      label = take(m, 'label', 'name', 'shared name', 'title') || id,
      word = take(m, 'kind') || (toKind(m.get('type')?.[1]) && take(m, 'type')),
      lat = coord(take(m, 'latitude', 'lat')),
      lon = coord(take(m, 'longitude', 'lon', 'lng')),
      page = take(m, 'page', 'url'),
      n = {
        id: id || `n${c.nodes.length}`,
        label,
        kind: toKind(word) || guess(label),
        ...whose(own && take(m, 'sources'), name),
        note: take(m, 'note', 'description'),
        ...(/^https?:\/\//i.test(page) && { url: page }),
        ...(lat != null && lon != null && { lat, lon }),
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
      sure = take(m, 'sure'),
      a = ids.get(el.getAttribute('source')),
      b = ids.get(el.getAttribute('target'));
    if (!a || !b) continue;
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
  return c;
}

/* ---- the window ---- */
const short = s => (s.length > 26 ? s.slice(0, 24) + '…' : s);
/** Reads tables and graph files and asks where they go. Gives whether something was brought in. */
export async function intake(files) {
  const odd = files.find(f => /\.(xlsx?|ods|numbers)$/i.test(f.name));
  if (odd)
    throw new Error(`“${odd.name}” is a whole workbook. Save the sheet as CSV in your spreadsheet program, and open that.`);
  const own = [], // what is read whole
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
  const mine = tables.filter(t => starts(t.rows, ITEMS) || starts(t.rows, LINKS));
  if (mine.length) {
    const c = empty(mine.map(t => t.name).join(' and '));
    for (const t of mine.filter(t => starts(t.rows, ITEMS))) ownItems(t.rows, c);
    for (const t of mine.filter(t => starts(t.rows, LINKS))) ownLinks(t.rows, c);
    own.push(c);
  }
  lists.push(...tables.filter(t => !mine.includes(t)));
  return new Promise(ok => {
    let did = false;
    const said = h('p', { role: 'status', 'aria-live': 'polite' }),
      pages = lists.map(t => columns(t, () => count())),
      all = () =>
        [...own, ...pages.map(p => p.get().c)].map(c => {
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
      const l = all(),
        n = l.reduce((k, c) => k + c.nodes.length, 0),
        e = l.reduce((k, c) => k + c.edges.length, 0),
        left = pages.reduce((k, p) => k + p.get().skipped, 0),
        over = Math.max(0, n - MOST);
      set(
        said,
        over
          ? `This is ${plural(n, 'item')}, and a graph of more than ${num(MOST)} cannot be read by anyone. Cut the file into parts.`
          : n
            ? `This gives ${plural(n, 'item')}${e ? ` and ${plural(e, 'link')}` : ''}.${left ? ` ${plural(left, 'row')} without a name ${left === 1 ? 'is' : 'are'} left out.` : ''}`
            : 'Choose which column holds the name.',
      );
      add.disabled = fresh.disabled = !n || !!over;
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
  let top = hasHeads(rows),
    kind = '',
    tokind = '',
    roles,
    result;
  const wide = Math.min(60, Math.max(...rows.slice(0, 200).map(r => r.length))),
    heads = () => Array.from({ length: wide }, (_, i) => (top && rows[0][i]) || ''),
    body = () => (top ? rows.slice(1) : rows).slice(0, MOST * 2),
    box = h('div', { class: 'colpick' }),
    kinds = (label, pick) =>
      h(
        'label',
        { class: 'f' },
        label,
        h(
          'select',
          { onchange: e => (pick(e.target.value), work()) },
          h('option', { value: '' }, 'Work it out from each name'),
          Object.keys(KINDS).map(k => h('option', { value: k }, kindName(k))),
        ),
      ),
    kindB = kinds('The items are', v => (kind = v)),
    toB = kinds('What they are linked to is', v => (tokind = v));
  const work = () => {
    result = graphOf(body(), heads(), roles, { name, kind, tokind });
    kindB.hidden = roles.includes('kind');
    toB.hidden = !roles.includes('to') || roles.includes('tokind');
    tell();
  };
  const draw = () => {
    const l = body(),
      hs = heads();
    roles = rolesOf(hs, l);
    const picks = roles.map((r, i) =>
      h(
        'select',
        {
          'aria-label': `What is ${hs[i] ? `“${hs[i]}”` : `column ${i + 1}`}?`,
          onchange: e => {
            const v = e.target.value;
            // only details can be many: what held this part before becomes a detail
            if (v !== 'fact' && v)
              roles.forEach((x, j) => x === v && j !== i && ((roles[j] = 'fact'), (picks[j].value = 'fact')));
            roles[i] = v;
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
  const el = h(
    'section',
    { class: 'col' },
    h('p', { class: 'note' }, `“${name}” has ${plural(body().length, 'row')}. Say what its columns are.`),
    h(
      'label',
      { class: 'ck' },
      h('input', { type: 'checkbox', checked: top, onchange: e => ((top = e.target.checked), draw(), work()) }),
      'The first row says what the columns are',
    ),
    box,
    h('div', { class: 'row' }, kindB, toB),
  );
  result = graphOf(body(), heads(), roles, { name, kind, tokind });
  kindB.hidden = roles.includes('kind');
  toB.hidden = !roles.includes('to') || roles.includes('tokind');
  return { el, get: () => result };
}
