import { plural } from '../core/dom.js';
import { idb, get as pref, put, persist, saveError } from '../core/store.js';
import { parseCoords } from '../core/coords.js';
import { KINDS, clean, keyOf, readDate } from './kinds.js';
export { KINDS, kindName, guess, clean } from './kinds.js';
// One case = one graph plus its notes. Saved in this browser (IndexedDB) after every change.
const uid = () => Math.random().toString(36).slice(2, 9),
  code = () => {
    const d = new Date();
    return `HB-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  };
export const blank = () => ({
  id: code(),
  name: '',
  created: Date.now(),
  updated: Date.now(),
  nodes: [],
  edges: [],
  log: [],
  qa: [],
  objective: '',
  summary: '',
  status: 'Open',
  targets: [],
  auto: false,
  every: 24, // hours between checks of the watched items
  group: '', // the collection this case belongs to
  layout: 'organic',
  hand: false, // items were moved by hand, so new ones must not reshuffle them
  apart: [], // pairs of items the person said are not the same
  cut: 0, // history lines dropped because there were too many
  posts: [],
});

export const bus = new EventTarget();
const emit = t => bus.dispatchEvent(new Event(t));
export const M = { c: blank(), sel: new Set() };
/* Lookups keep writing to the case they were started in, also when another one is open by then. within(c, f) points everything
   below at that case while f runs. f must not wait for anything. */
let other = null;
const C = () => other || M.c;
export function within(c, f) {
  const was = other;
  other = c;
  try {
    return f();
  } finally {
    other = was;
  }
}
const here = () => C() === M.c;

/* ---- undo ----
   Each step keeps the whole graph and what was written about it, as it was before the change. */
let undo = [],
  redo = [];
const FIELDS = ['nodes', 'edges', 'targets', 'apart', 'name', 'objective', 'summary', 'status', 'group', 'auto', 'every', 'hand'],
  snap = () => JSON.stringify(Object.fromEntries(FIELDS.map(k => [k, M.c[k]])));

/* ---- saving ----
   Every change is written half a second later, and at once when the case or the page is left. The same case may be open in
   two tabs: each save checks whether the stored copy moved on, and if so both sets of changes are combined. */
const seen = new WeakMap(); // case -> { rev, base }: the stored copy this tab last saw
const known = c => seen.get(c) || { rev: 0, base: null };
const copyOf = c => JSON.parse(JSON.stringify(c));
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const plainObj = x => x && typeof x === 'object' && !Array.isArray(x);
// moving an item is not an edit when deciding whether a deletion elsewhere should stand
const edited = (a, b) => {
  const f = o => (plainObj(o) ? { ...o, x: 0, y: 0, vx: 0, vy: 0, fx: 0, fy: 0, index: 0, fresh: 0 } : o);
  return !same(f(a), f(b));
};
/** Combines two edited copies of the same thing. Where both changed the same detail, mine wins. */
export function combine(base, mine, theirs) {
  if (same(mine, base) || same(mine, theirs)) return theirs;
  if (same(theirs, base)) return mine;
  if (plainObj(mine) && plainObj(theirs)) {
    const o = {},
      b = plainObj(base) ? base : {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = combine(b[k], mine[k], theirs[k]);
      if (v !== undefined) o[k] = v;
    }
    return o;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : [],
      ids = [...mine, ...theirs].every(x => x?.id),
      key = x => (ids ? x.id : JSON.stringify(x)),
      was = new Map(b.map(x => [ids ? x?.id : key(x), x])),
      own = new Map(mine.map(x => [key(x), x])),
      out = [];
    for (const x of theirs) {
      const k = key(x);
      if (own.has(k)) out.push(ids ? combine(was.get(k), own.get(k), x) : x);
      else if (!was.has(k) || (ids && edited(was.get(k), x))) out.push(x); // new there, or removed here but edited there
    }
    const have = new Set(theirs.map(key));
    for (const x of mine) {
      const k = key(x);
      if (!have.has(k) && (!was.has(k) || (ids && edited(was.get(k), x)))) out.push(x);
    }
    return out;
  }
  return mine;
}
const PAGE = Math.random().toString(36).slice(2);
let tabsLink = null;
try {
  tabsLink = new BroadcastChannel('highbrow');
} catch {
  /* an old browser: the check at save time still protects the case */
}
const tell = m => tabsLink?.postMessage({ ...m, from: PAGE });
const waiting = new Set(), // cases with changes that are not stored yet
  gone = new WeakSet(); // cases that were deleted: nothing may bring them back
let timer,
  writing = Promise.resolve(true);
export const state = { ok: true, error: '' };
export const isGone = c => gone.has(c);
const empty = c =>
  !c.nodes.length &&
  !c.name &&
  !c.objective &&
  !c.summary &&
  !c.log.length &&
  !c.qa.length &&
  !c.targets.length &&
  !c.group &&
  !c.auto &&
  c.status === 'Open' &&
  !known(c).rev;
/** Puts a combined copy on screen, keeping anything typed since it was made. */
function adopt(c, from, to) {
  Object.assign(c, combine(from, copyOf(c), to));
  tidy(c);
  turn++;
  if (M.c !== c) return;
  undo = [];
  redo = [];
  M.sel = new Set([...M.sel].filter(i => c.nodes.some(n => n.id === i)));
  for (const t of ['graph', 'sel', 'log', 'case']) emit(t);
}
async function write(c, mine) {
  const was = known(c);
  let mixed = false;
  try {
    const saved = await idb.change('cases', mine.id, now => {
      mixed = !!now && (now.rev || 0) !== was.rev;
      const o = mixed ? { ...combine(was.base, mine, now), id: mine.id } : mine;
      return { ...o, updated: Date.now(), rev: Math.max(now?.rev || 0, was.rev) + 1 };
    });
    seen.set(c, { rev: saved.rev, base: saved });
    c.updated = saved.updated;
    c.rev = saved.rev;
    if (M.c === c) remember(c.id);
    if (mixed) adopt(c, mine, copyOf(saved));
    dropDraft(mine.id);
    state.ok = true;
    state.error = '';
    persist();
    tell({ saved: mine.id, rev: saved.rev });
    emit('saved');
    return true;
  } catch (e) {
    state.ok = false;
    state.error = saveError(e);
    waiting.add(c);
    clearTimeout(timer);
    timer = setTimeout(flush, 15000);
    emit('unsaved');
    return false;
  }
}
/** Writes waiting changes now. Resolves to whether they are stored. */
export function flush() {
  clearTimeout(timer);
  const jobs = [];
  for (const c of [...waiting]) {
    waiting.delete(c);
    if (empty(c) || gone.has(c)) continue;
    const mine = copyOf(c);
    jobs.push((writing = writing.then(() => write(c, mine))));
  }
  return jobs.length ? Promise.all(jobs).then(l => l.every(Boolean)) : writing;
}
const save = c => {
  waiting.add(c);
  clearTimeout(timer);
  timer = setTimeout(flush, 500);
};
/* A page that is being closed cannot wait for the database, so the newest state is also kept as a draft. */
const DRAFT = 'draft';
const drafts = () => [pref(DRAFT)].flat().filter(d => plainObj(d?.c) && d.c.id);
const putDrafts = l => put(DRAFT, l.length ? l : undefined);
const dropDraft = id => {
  const l = drafts();
  if (l.some(d => d.c.id === id)) putDrafts(l.filter(d => d.c.id !== id));
};
const leave = () => {
  const l = [...waiting]
    .filter(c => !empty(c) && !gone.has(c))
    .sort((a, b) => (b === M.c) - (a === M.c)) // the open case first: it must fit even if the others do not
    .map(c => ({ at: Date.now(), rev: known(c).rev, c }));
  if (!l.length) return;
  putDrafts(l) || putDrafts(l.slice(0, 1)) || putDrafts([]);
  flush();
};
addEventListener('pagehide', leave);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && leave());

/* Cases that lookups are still working on stay in memory, so opening one again shows the very copy that is being filled. */
const held = new Map(); // id -> { c, n }
export function hold(c) {
  const h = held.get(c.id) || { c, n: 0 };
  h.n++;
  held.set(c.id, h);
  return () => {
    if (--h.n < 1 && held.get(c.id) === h) held.delete(c.id);
    if (c !== M.c) flush();
  };
}
const live = id => (M.c.id === id ? M.c : held.get(id)?.c || [...waiting].find(c => c.id === id));
const take = stored => {
  const c = tidy({ ...blank(), ...copyOf(stored) });
  seen.set(c, { rev: stored.rev || 0, base: stored });
  return c;
};
/** A saved case to work on, without opening it. */
export async function grab(id) {
  if (live(id)) return live(id);
  const stored = await idb.get('cases', id);
  return live(id) || (stored && take(stored)) || null;
}
tabsLink?.addEventListener('message', async ({ data: m }) => {
  if (m.from === PAGE) return;
  if (m.saved) {
    emit('cases');
    const c = live(m.saved);
    if (!c || m.rev <= known(c).rev || waiting.has(c)) return; // a tab with changes of its own combines when it saves
    const now = await idb.get('cases', c.id).catch(() => null);
    if (!now || live(m.saved) !== c || waiting.has(c) || now.rev <= known(c).rev) return;
    seen.set(c, { rev: now.rev, base: copyOf(now) });
    adopt(c, copyOf(c), now);
  }
  if (m.dropped) {
    const c = live(m.dropped);
    if (c) {
      gone.add(c);
      waiting.delete(c);
    }
    if (c && c === M.c) {
      swap(blank());
      emit('gone');
    }
    emit('cases');
  }
});
let turn = 0; // goes up with every change, so that what was worked out from the graph is worked out again
/** Something written about the case changed. */
export const touch = () => {
  save(C());
  if (here()) emit('case');
};
/** Items or links changed. */
export const changed = () => {
  turn++;
  save(C());
  if (here()) emit('graph');
};
/** Only positions changed: they are stored, and nothing else has to be drawn again. */
export const moved = () => save(C());

/**
 * Remembers the state before a change. what: words for the button ("deleted 3 items"). run: a lookup run, whose results
 * count as one step until the person changes something in between. move: positions are part of this step.
 */
export function step(what = 'the last change', { run, move } = {}) {
  if (!here()) return;
  if (run && undo.at(-1)?.run === run) return;
  undo.push({ s: snap(), what, run, move });
  let size = undo.reduce((n, x) => n + x.s.length, 0);
  while (undo.length > 1 && (undo.length > 60 || size > 6e7)) size -= undo.shift().s.length;
  redo = [];
}
/** Saves a text field while the person types. One Undo takes back a whole visit to the field; a visit without a change costs none. */
export function typed(field, what, write) {
  let first = true;
  field.addEventListener('focus', () => (first = true));
  field.addEventListener('input', () => {
    if (first) step(what);
    first = false;
    write(field.value);
    touch();
  });
  return field;
}
const still = s => s.replace(/"[xy]":-?[\d.e+-]+,/g, ''); // the same graph, wherever its items are
function apply(x) {
  const o = JSON.parse(x.s),
    now = new Map(M.c.nodes.map(n => [n.id, n]));
  if (!x.move)
    for (const n of o.nodes) {
      const q = now.get(n.id);
      if (q) [n.x, n.y] = [q.x, q.y];
    }
  Object.assign(M.c, o);
  M.sel = new Set([...M.sel].filter(i => o.nodes.some(n => n.id === i)));
  changed();
  emit('sel');
  emit('case');
}
function goBack(from, to) {
  const now = snap();
  while (from.length) {
    const x = from.pop();
    if (x.s === now || (!x.move && still(x.s) === still(now))) continue; // that step changed nothing after all
    to.push({ ...x, s: now });
    apply(x);
    return x.what;
  }
  emit('graph');
  return '';
}
/** Undo and redo. Both give the words for what was taken back or done again. */
export const back = () => goBack(undo, redo),
  forth = () => goBack(redo, undo),
  canUndo = () => undo.length > 0,
  canRedo = () => redo.length > 0,
  nextUndo = () => undo.at(-1)?.what || '',
  nextRedo = () => redo.at(-1)?.what || '';

/* ---- the graph ----
   Items: { id, kind, label, x, y, by, more: other sources, at, facts, said: { fact: sources }, url, note, lat, lon, color, pin, hide,
            done: { lookup: time }, miss: { lookup: what went wrong }, changes }
   Links: { id, a, b, label, c: 3 certain | 2 likely | 1 name match only, maybe: c < 2, by, more, facts, at,
            via: the lookup that gave it, seen: when it last did, gone: since when it no longer does } */
/** Everyone who said that this item or link is there, or gave one of its details. */
export const sources = x => [...new Set([x.by, ...(x.more || []), ...Object.values(x.said || {}).flat()])];
const also = (x, by) => {
  if (by && by !== x.by && !x.more?.includes(by)) x.more = [...(x.more || []), by];
};
/** Words for how sure a link is. */
export const sureName = c => ({ 3: 'Certain', 2: 'Likely' })[c] || 'Name match only';
export const sureOf = e =>
  e.by === 'You' && !e.more?.length ? (e.maybe ? 'Your link, not certain' : 'Your link') : sureName(e.c);

const cache = new WeakMap(); // array of items or links -> what was worked out from it
const cached = (list, what, f) => {
  let m = cache.get(list);
  if (!m || m.turn !== turn) cache.set(list, (m = { turn }));
  return (m[what] ||= f());
};
const around = () =>
  cached(C().edges, 'around', () => {
    const m = new Map(),
      put = (a, b) => (m.get(a) || m.set(a, new Set()).get(a)).add(b);
    for (const e of C().edges) {
      put(e.a, e.b);
      put(e.b, e.a);
    }
    return m;
  });
const NONE = new Set();
/** Ids of the items linked to this one. Read only. */
export const linked = id => around().get(id) || NONE;
/** Items with the most linked first. */
export const byLinks = (l = C().nodes) => [...l].sort((a, b) => linked(b.id).size - linked(a.id).size);
const byId = () => cached(C().nodes, 'ids', () => new Map(C().nodes.map(n => [n.id, n])));
export const node = id => byId().get(id);
const dated = facts => (facts?.Date ? '|' + (readDate(facts.Date)?.iso || facts.Date) : '');
const names = () =>
  cached(C().nodes, 'names', () => {
    const m = new Map();
    for (const n of C().nodes) name(m, n);
    return m;
  });
function name(m, n) {
  const k = n.kind + '|' + keyOf(n.kind, n.label);
  if (!m.has(k)) m.set(k, n);
  if (n.kind === 'event') m.set(k + '|' + dated(n.facts), n);
}
/** The item that already stands for this. Events with the same words on different days are different events. */
export const find = (kind, label, facts) => {
  const k = kind + '|' + keyOf(kind, label),
    d = kind === 'event' && dated(facts);
  if (!d) return names().get(k);
  const undated = names().get(k + '|');
  return names().get(k + '|' + d) || (undated && !dated(undated.facts) ? undated : undefined);
};
const text = v => (typeof v === 'object' ? JSON.stringify(v) : v);
/**
 * Writes one detail and who said it. A source may correct itself; when two sources disagree both answers stay, the second
 * under a name that says whose it is. Gives true when something changed.
 */
export function putFact(n, key, value, by = 'You') {
  if (value == null || value === '') return false;
  const v = text(value);
  n.said ||= {};
  const put = k => {
    const was = n.facts[k];
    n.facts[k] = v;
    n.said[k] = String(was) === String(v) ? [...new Set([...(n.said[k] || []), by])] : [by];
    return String(was) !== String(v);
  };
  const whose = n.said[key];
  if (!(key in n.facts) || String(n.facts[key]) === String(v) || !whose || (whose.length === 1 && whose[0] === by))
    return put(key);
  // whoever agreed before no longer does
  if (whose.includes(by)) n.said[key] = whose.filter(x => x !== by);
  return put(`${key} (${by})`);
}
/** Adds or updates one item. from = { node, rel, c, maybe, back, via } links it to an existing one. */
export function add(kind, label, { facts, url, note, by = 'You', lat, lon, color } = {}, from) {
  if (!KINDS[kind]) kind = 'topic';
  label = clean(kind, label).slice(0, kind === 'url' ? 2000 : 300);
  if (!label) return null;
  const nodes = C().nodes,
    index = names(),
    ids = byId();
  let n = find(kind, label, facts),
    fresh = !n;
  if (!n) {
    const o = from?.node,
      a = Math.random() * 6.28,
      r = 90 + Math.random() * 60;
    n = {
      id: uid(),
      kind,
      label,
      x: (o?.x ?? 0) + Math.cos(a) * r,
      y: (o?.y ?? 0) + Math.sin(a) * r,
      by,
      at: Date.now(),
      facts: {},
    };
    nodes.push(n);
    ids.set(n.id, n);
  } else also(n, by);
  for (const [k, v] of Object.entries(facts || {})) putFact(n, k, v, by);
  if (fresh || kind === 'event') name(index, n);
  if (url && !n.url) n.url = url;
  if (note) n.note = n.note ? (n.note.includes(note) ? n.note : n.note + '\n' + note) : note;
  if (lat == null && kind === 'place' && n.lat == null && /\d/.test(label)) [lat, lon] = parseCoords(label) || [];
  if (lat != null) {
    n.lat = +lat;
    n.lon = +lon;
  }
  if (color) n.color = color;
  if (from?.node && from.node.id !== n.id)
    connect(from.back ? n : from.node, from.back ? from.node : n, from.rel, {
      maybe: from.maybe,
      c: from.c,
      by,
      via: from.via,
      about: from.about,
    });
  n.fresh = fresh;
  return n;
}
/** Links two items. c: 3 certain, 2 likely, 1 only a name or word in common. A second source that says the same is remembered too. */
export function connect(a, b, label = 'linked to', { maybe = false, c = maybe ? 1 : 3, by = 'You', via, about } = {}) {
  const l = C().edges,
    key = `${a.id}|${b.id}|${label}`,
    index = cached(l, 'links', () => new Map(l.map(e => [`${e.a}|${e.b}|${e.label}`, e])));
  let e = index.get(key);
  if (e) {
    e.c = Math.max(e.c || 1, c);
    e.maybe = e.c < 2;
    also(e, by);
    delete e.gone;
  } else {
    e = { id: uid(), a: a.id, b: b.id, label, c, maybe: c < 2, by, at: Date.now() };
    l.push(e);
    index.set(key, e);
    // the list of neighbours follows along, as results often come by the hundred
    for (const [x, y] of [
      [e.a, e.b],
      [e.b, e.a],
    ])
      (around().get(x) || around().set(x, new Set()).get(x)).add(y);
  }
  for (const [k, v] of Object.entries(about || {})) if (v != null && v !== '') (e.facts ||= {})[k] = text(v);
  if (via) {
    e.via = via;
    e.seen = Date.now();
  }
  return e;
}
export const labels = l => (l.length > 3 ? `${l.length} items` : l.map(n => `“${n.label.slice(0, 40)}”`).join(', '));
export function remove(ids) {
  const s = new Set(ids),
    what = [...s].map(node).filter(Boolean);
  if (!what.length) return;
  step('deleting ' + labels(what));
  log(`You deleted ${what.length > 12 ? plural(what.length, 'item') : what.map(n => `“${n.label}”`).join(', ')}`);
  M.c.nodes = M.c.nodes.filter(n => !s.has(n.id));
  M.c.edges = M.c.edges.filter(e => !s.has(e.a) && !s.has(e.b));
  M.c.targets = M.c.targets.filter(t => !s.has(t));
  s.forEach(i => M.sel.delete(i));
  changed();
  emit('sel');
}
/** Joins items into the first one. Nothing is lost: other names, answers that differ, sources, position and "watched" all move over. */
export function merge(ids) {
  const [k, ...r] = ids,
    n = node(k),
    c = M.c,
    others = r.map(node).filter(o => o && o !== n);
  if (!n || !others.length) return;
  step('merging ' + labels([n, ...others]));
  const other = new Set((n.facts['Also known as'] || '').split('; ').filter(Boolean)),
    drop = new Set(others.map(o => o.id));
  for (const o of others) {
    if (o.label !== n.label) other.add(o.label);
    for (const x of String(o.facts['Also known as'] || '').split('; ')) if (x && x !== n.label) other.add(x);
    for (const [f, v] of Object.entries(o.facts)) {
      if (f === 'Also known as') continue;
      const who = o.said?.[f]?.length ? o.said[f] : [o.by];
      // an answer that differs keeps the name of the item it came from
      if (f in n.facts && String(n.facts[f]) !== String(v)) putFact(n, `${f} (${o.label.slice(0, 60)})`, v, who[0]);
      else for (const w of who) putFact(n, f, v, w);
    }
    for (const s of sources(o)) also(n, s);
    if (o.url && !n.url) n.url = o.url;
    else if (o.url && o.url !== n.url) putFact(n, `Source page (${o.label.slice(0, 60)})`, o.url, o.by);
    if (o.lat != null && n.lat == null) [n.lat, n.lon] = [o.lat, o.lon];
    else if (o.lat != null && Math.hypot(o.lat - n.lat, o.lon - n.lon) > 0.01)
      putFact(n, `Position (${o.label.slice(0, 60)})`, `${o.lat}, ${o.lon}`, o.by);
    if (o.color && !n.color) n.color = o.color;
    if (o.pin) n.pin = true;
    if (!o.hide) delete n.hide;
    if (o.note && !n.note?.includes(o.note)) n.note = [n.note, o.note].filter(Boolean).join('\n');
    n.at = Math.min(n.at, o.at);
    n.done = { ...o.done, ...n.done };
    n.miss = { ...o.miss, ...n.miss };
  }
  if (other.size) {
    n.facts['Also known as'] = [...other].join('; ');
    n.said['Also known as'] = [...new Set([n, ...others].flatMap(o => o.said?.['Also known as'] || []).concat('You'))];
  }
  if (c.targets.some(t => drop.has(t))) c.targets = [...new Set(c.targets.map(t => (drop.has(t) ? k : t)))];
  const links = new Map();
  for (const e of c.edges) {
    if (drop.has(e.a)) e.a = k;
    if (drop.has(e.b)) e.b = k;
    if (e.a === e.b) continue;
    const q = `${e.a}|${e.b}|${e.label}`,
      was = links.get(q);
    if (was) {
      was.c = Math.max(was.c, e.c);
      was.maybe = was.c < 2;
      sources(e).forEach(s => also(was, s));
    } else links.set(q, e);
  }
  c.edges = [...links.values()];
  c.nodes = c.nodes.filter(x => !drop.has(x.id));
  changed();
  pick([k]);
  log(`You merged ${others.map(o => `“${o.label}”`).join(', ')} into “${n.label}”`);
}
export function pick(ids) {
  M.sel = new Set(ids);
  emit('sel');
}
const LINES = 5000;
export function log(text, bad) {
  const c = C();
  c.log.push({ t: Date.now(), text, bad: !!bad });
  if (c.log.length > LINES) {
    c.log.splice(0, 500);
    c.cut += 500;
  }
  save(c);
  if (here()) emit('log');
}
/** Keeps a question and its answer. who: 'Claude' or 'Highbrow' (counted from the graph). */
export function answer(q, a, who) {
  C().qa.unshift({ q, a, t: Date.now(), by: who });
  touch();
}

/* ---- reading a case that may be damaged ---- */
const str = (x, max = 20000) => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '').slice(0, max);
const time = x => (Number.isFinite(+x) && x !== null && x !== '' ? +x : Date.now());
const list = x => (Array.isArray(x) ? x.filter(plainObj) : []);
const web = u => (/^(https?:|mailto:)/i.test(str(u)) ? str(u, 4000) : '');
const who = (l, or) => {
  const o = (Array.isArray(l) ? l : [l]).map(x => str(x, 200)).filter(Boolean);
  return o.length ? o : [or];
};
const more = x => {
  if (x.more == null) return;
  x.more = who(x.more, '').filter(s => s && s !== x.by);
  if (!x.more.length) delete x.more;
};
/** Makes sure every part of a case has the shape the screens expect. Changes c itself. */
function tidy(c) {
  const ids = new Set();
  c.nodes = list(c.nodes).flatMap(n => {
    const label = str(n.label, 300).trim();
    if (!label) return [];
    n.kind = Object.hasOwn(KINDS, n.kind) ? n.kind : 'topic';
    n.label = label;
    if (typeof n.id !== 'string' || !n.id || ids.has(n.id)) n.id = uid();
    ids.add(n.id);
    n.x = Number.isFinite(+n.x) ? +n.x : 0;
    n.y = Number.isFinite(+n.y) ? +n.y : 0;
    n.at = time(n.at);
    n.by = str(n.by, 200) || 'You';
    n.facts = Object.fromEntries(
      Object.entries(plainObj(n.facts) ? n.facts : {})
        .filter(([, v]) => v != null && v !== '')
        .map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : v]),
    );
    // who said what; cases from before this was kept have one source per item
    n.said = Object.fromEntries(
      Object.keys(n.facts).map(k => [k, Object.hasOwn(plainObj(n.said) ? n.said : {}, k) ? who(n.said[k], n.by) : [n.by]]),
    );
    more(n);
    for (const k of ['done', 'miss']) if (n[k] != null && !plainObj(n[k])) delete n[k];
    // what the checks of a watched item found; older cases kept one line of text
    if (typeof n.changes === 'string') n.changes = [{ t: n.at, what: n.changes }];
    if (n.changes != null) n.changes = list(n.changes).map(x => ({ ...x, t: time(x.t), what: str(x.what, 2000) }));
    for (const k of ['note', 'url', 'color'])
      if (n[k] != null) {
        n[k] = k === 'url' ? web(n[k]) : str(n[k]);
        if (!n[k] || (k === 'color' && !/^#[0-9a-f]{3,8}$/i.test(n[k]))) delete n[k];
      }
    if (n.lat != null || n.lon != null)
      if (
        n.lat === '' ||
        n.lon === '' ||
        n.lat == null ||
        n.lon == null ||
        !(Math.abs(+n.lat) <= 90 && Math.abs(+n.lon) <= 180)
      ) {
        delete n.lat;
        delete n.lon;
      } else {
        n.lat = +n.lat;
        n.lon = +n.lon;
      }
    return [n];
  });
  const eids = new Set();
  c.edges = list(c.edges).filter(e => {
    if (!ids.has(e.a) || !ids.has(e.b) || e.a === e.b) return false;
    if (typeof e.id !== 'string' || !e.id || eids.has(e.id)) e.id = uid();
    eids.add(e.id);
    e.label = str(e.label, 300) || 'linked to';
    e.by = str(e.by, 200) || 'You';
    // cases from before the three levels only knew "maybe"
    e.c = [1, 2, 3].includes(e.c) ? e.c : e.maybe ? 1 : e.by === 'You' ? 3 : 2;
    e.maybe = e.c < 2;
    more(e);
    if (e.facts != null && !plainObj(e.facts)) delete e.facts;
    e.at = time(e.at);
    return true;
  });
  c.log = list(c.log)
    .map(x => ({ ...x, t: time(x.t), text: str(x.text), bad: !!x.bad }))
    .filter(x => x.text)
    .sort((a, b) => a.t - b.t);
  c.qa = list(c.qa)
    .map(x => ({ ...x, q: str(x.q), a: str(x.a, 200000), t: time(x.t), by: str(x.by, 60) || 'Claude' }))
    .filter(x => x.q || x.a)
    .sort((a, b) => b.t - a.t);
  c.targets = [...new Set(Array.isArray(c.targets) ? c.targets : [])].filter(t => ids.has(t));
  for (const k of ['name', 'objective', 'summary']) c[k] = str(c[k], 100000);
  c.status = str(c.status, 60) || 'Open';
  c.created = time(c.created);
  c.updated = time(c.updated);
  c.auto = !!c.auto;
  c.every = [1, 6, 24, 168].includes(+c.every) ? +c.every : 24;
  c.group = str(c.group, 120).trim();
  c.layout = ['organic', 'tree', 'circle', 'kind', 'groups', 'list'].includes(c.layout) ? c.layout : 'organic';
  c.hand = !!c.hand;
  c.apart = [...new Set(Array.isArray(c.apart) ? c.apart : [])].filter(x => typeof x === 'string');
  c.cut = Number.isFinite(+c.cut) ? +c.cut : 0;
  if (!/^[\w-]{3,60}$/.test(str(c.id))) c.id = code();
  return c;
}
const swap = c => {
  M.c = c;
  turn++;
  M.sel = new Set();
  undo = [];
  redo = [];
  remember(c.id);
  for (const t of ['graph', 'sel', 'log', 'case', 'open']) emit(t);
};
/* each tab remembers its own case; a new tab starts with the one used last */
const remember = id => {
  put('case', id);
  try {
    sessionStorage.setItem('hb.case', id);
  } catch {
    /* storage blocked */
  }
};
const last = () => {
  try {
    return sessionStorage.getItem('hb.case') || pref('case');
  } catch {
    return pref('case');
  }
};
/** Saves the open case first. If that fails the person has to agree before it is left behind. */
async function letGo() {
  if ((await flush()) === false && !empty(M.c))
    return confirm(`“${M.c.name || M.c.id}” could not be saved. ${state.error} Leave it anyway and lose the newest changes?`);
  return true;
}
export const open = async id => {
  if (!(await letGo())) return false;
  const c = await grab(id);
  if (c) swap(c);
  return !!c;
};
export const fresh = async () => {
  if (!(await letGo())) return false;
  swap(blank());
  return true;
};
export const cases = async () => (await idb.all('cases').catch(() => [])).sort((a, b) => (b.updated || 0) - (a.updated || 0));
export const dropCase = async id => {
  const c = live(id);
  if (c) {
    gone.add(c); // lookups still running for it stop, and nothing writes it again
    waiting.delete(c);
    await writing;
  }
  for (const f of await idb.all('files')) if (f.case === id) await idb.del('files', f.id);
  await idb.del('cases', id);
  dropDraft(id);
  tell({ dropped: id });
  emit('dropped');
  if (M.c === c) swap(blank());
};
/** Opens a case from a file, as a new one if a case with that number is already here. Files that came with it get the number it ends up with. */
export async function load(o) {
  if (!Array.isArray(o?.nodes) || !Array.isArray(o?.edges)) throw new Error('This file is not a saved investigation.');
  if (!(await letGo())) return false;
  const c = tidy({ ...blank(), ...copyOf(o) });
  delete c.rev;
  if (live(c.id) || (await idb.get('cases', c.id))) c.id = code();
  swap(c);
  touch();
  return true;
}
let ready;
export const start = () =>
  (ready ||= (async () => {
    const id = last();
    for (const d of drafts()) {
      // the page was closed before these changes reached the database
      const now = await idb.get('cases', d.c.id).catch(() => null),
        mixed = now && (now.rev || 0) !== d.rev ? (d.at > (now.updated || 0) ? combine(null, d.c, now) : null) : d.c;
      if (!mixed) {
        dropDraft(d.c.id);
        continue;
      }
      const c = tidy({ ...blank(), ...copyOf(mixed) });
      if (now) seen.set(c, { rev: now.rev || 0, base: now });
      waiting.add(c);
      await flush();
    }
    if (id) await open(id).catch(() => {});
  })().catch(e => {
    // never let one bad record stop the whole section
    console.error(e);
    swap(blank());
  }));
