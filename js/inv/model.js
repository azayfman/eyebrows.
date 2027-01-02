import { plural } from '../core/dom.js';
import { idb, get as pref, put, persist, saveError, casesOpen, caseLock, leaving } from '../core/store.js';
import { parseCoords } from '../core/coords.js';
import { changes } from './diary.js';
import {
  unnumbered,
  isAkin,
  OF_FIRMS,
  KINDS,
  clean,
  keyOf,
  landLabel,
  dateIn,
  detailKey,
  numbersOf,
  agree,
  differ,
  given,
  pairKey,
} from './kinds.js';
import { spotOf } from './spots.js';
export { KINDS, kindName, guess, clean } from './kinds.js';
// One case = one graph plus its notes. Saved in this browser (IndexedDB) after every change.
const uid = () => Math.random().toString(36).slice(2, 9),
  code = () => {
    const d = new Date();
    return `HB-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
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
  asks: false, // the file it came from wants these checks to go on by themselves, and nobody has said yes to that here
  group: '', // the collection this case belongs to
  layout: 'organic',
  hand: false, // items were moved by hand, so new ones must not reshuffle them
  apart: [], // pairs of items the person said are not the same
  off: [], // links the person removed, as "a|b|label": a lookup must not bring them back
  no: [], // results the person deleted or refused, which a lookup must not bring back either
  bin: [], // what was deleted in the last 30 days, to be put back
  jobs: [], // searches that are running, so that one that was cut off can go on
  cut: 0, // history lines dropped because there were too many
  posts: [],
  kindsOff: [], // kinds that are switched off on the graph
  from: null, // { t, name } of the file it was opened from, when it was not made here
});

export const bus = new EventTarget();
const emit = (t, more) => bus.dispatchEvent(Object.assign(new Event(t), more));
/* loose: cases that got many items while another one was open; they are arranged when they are opened. fresh: ids of items that were
   added and that the graph has not given a place yet, because it was not there. */
export const M = { c: blank(), sel: new Set(), loose: new Set(), fresh: new Set() };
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
   Each step keeps the whole graph and what was written about it, as it was before the change. Most of it is the same from one step to
   the next, so every item, link and field is a text of its own, and steps share the texts that are alike. Where the items lie is kept
   apart as numbers, because an arrangement moves all of them. */
let undo = [],
  redo = [];
const FIELDS = 'nodes edges targets apart off no bin name objective summary status group auto every hand layout'.split(' '),
  LYING = { x: undefined, y: undefined, vx: undefined, vy: undefined, fx: undefined, fy: undefined, index: undefined },
  lists = 'nodes edges targets apart off no bin'.split(' '),
  /** { nodes: [texts], edges: [texts], …, name: text, …, at: [x, y, x, y, …] }. like: a step whose texts are used again where they are the same. */
  snap = (c = M.c, like) => {
    const s = { at: Float64Array.from(c.nodes.flatMap(n => [n.x || 0, n.y || 0])) };
    for (const k of FIELDS) {
      if (!lists.includes(k)) {
        s[k] = JSON.stringify(c[k]);
        continue;
      }
      const l = (c[k] || []).map(x => JSON.stringify(k === 'nodes' ? { ...x, ...LYING } : x)),
        had = like && new Map(like[k].map(t => [t, t]));
      s[k] = had ? l.map(t => had.get(t) ?? t) : l;
    }
    return s;
  },
  /** The same as a case again. */
  unsnap = s => {
    const o = Object.fromEntries(
      FIELDS.map(k => [k, lists.includes(k) ? s[k].map(t => JSON.parse(t)) : s[k] && JSON.parse(s[k])]),
    );
    o.nodes.forEach((n, i) => ([n.x, n.y] = [s.at[i * 2], s.at[i * 2 + 1]]));
    return o;
  },
  alikeIn = (a, b, fields) =>
    fields.every(k => (lists.includes(k) ? a[k].length === b[k].length && a[k].every((t, i) => t === b[k][i]) : a[k] === b[k])),
  /** Whether two steps say the same. */
  equal = (a, b) => a.at.every((x, i) => x === b.at[i]) && alikeIn(a, b, FIELDS),
  /** The same graph, wherever its items are. */
  still = (a, b) =>
    alikeIn(
      a,
      b,
      FIELDS.filter(k => k !== 'hand' && k !== 'layout'),
    ),
  textsOf = s => FIELDS.flatMap(k => s[k] ?? []),
  // a text with letters from other alphabets takes two bytes for each letter
  bytes = l => l.reduce((n, t) => n + t.length * (/[^\0-\xff]/.test(t) ? 2 : 1), 0),
  // how many bytes all steps together may take: a phone has less memory to give
  ROOM = matchMedia('(pointer: coarse)').matches ? 1e7 : 6e7;
/** Gives up the oldest steps when there are too many, or when they take too much room. Each counts for what the next one does not share. */
function thin() {
  let size = 0;
  for (let i = undo.length - 1; i >= 0; i--) {
    const next = undo[i + 1]?.s;
    if (undo[i].own == null || undo[i].next !== next) {
      const l = textsOf(undo[i].s),
        had = next && new Set(textsOf(next));
      undo[i].own = bytes(next ? l.filter(t => !had.has(t)) : l) + undo[i].s.at.byteLength + l.length * 8;
      undo[i].next = next;
    }
    size += undo[i].own;
    if (i < undo.length - 1 && (size > ROOM || undo.length - i > 60)) {
      undo.splice(0, i + 1);
      return;
    }
  }
}
/** How many steps can be undone, and about how many bytes they take. */
export const undoSize = () => {
  thin();
  return { steps: undo.length, bytes: undo.reduce((n, x) => n + x.own, 0), room: ROOM };
};

/* ---- saving ----
   Every change is written half a second later, and at once when the case or the page is left. The same case may be open in
   two tabs: each save checks whether the stored copy moved on, and if so both sets of changes are combined. */
const seen = new WeakMap(); // case -> { rev, base }: the stored copy this tab last saw
const known = c => seen.get(c) || { rev: 0, base: null };
const copyOf = c => JSON.parse(JSON.stringify(c));
const plainObj = x => x && typeof x === 'object' && !Array.isArray(x);
/** Whether two pieces of a case say the same, in whatever order their parts were written. */
function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!plainObj(a) || !plainObj(b)) return false;
  const k = Object.keys(a).filter(x => a[x] !== undefined);
  return k.length === Object.keys(b).filter(x => b[x] !== undefined).length && k.every(x => same(a[x], b[x]));
}
const MARKS = { updated: 0, saved: 0, rev: 0, checked: 0, kindsOff: 0, from: 0 };
/** What a case says, without where things lie by themselves and what is only noted about this copy of it. */
const gist = c => ({
  ...c,
  ...MARKS,
  cut: 0,
  jobs: [],
  auto: !!(c.auto || c.asks), // waiting for a yes, the checks are still wanted
  asks: false,
  log: c.log?.filter(x => !x.mute),
  nodes: c.nodes?.map(n => ({
    ...n,
    ...LYING,
    fresh: undefined,
    ...(c.hand && { x: n.x, y: n.y }), // put there by hand, a place is part of the work
  })),
});
// moving an item is not an edit when deciding whether a deletion elsewhere should stand
const edited = (a, b) => {
  const f = o => (plainObj(o) ? { ...o, ...LYING, fresh: undefined } : o);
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
  writes = 0, // how many were begun so far
  writing = Promise.resolve(true);
export const state = { ok: true, error: '' };
export const isGone = c => gone.has(c);
const empty = c =>
  !c.nodes.length &&
  !c.bin.length &&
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
  const mine = copyOf(c);
  Object.assign(c, combine(from, mine, to));
  tidy(c);
  turn++;
  if (M.c !== c) return;
  rebase(tidy(mine), c); // tidied like the copy it is compared with
  M.sel = new Set([...M.sel].filter(i => c.nodes.some(n => n.id === i)));
  // far: this came from another tab, which has arranged and saved it already
  for (const t of ['graph', 'sel', 'log', 'case', 'undo']) emit(t, { far: true });
}
/** Another tab changed the case: every step that can be undone here gets those changes too, so that undoing leaves them alone. */
function rebase(was, now) {
  if (!undo.length && !redo.length) return;
  const a = snap(was),
    b = snap(now);
  if (still(a, b)) return; // items were only moved: undoing does not touch that
  const [base, theirs] = [unsnap(a), unsnap(b)],
    t0 = performance.now();
  for (const l of [undo, redo])
    for (let i = l.length - 1; i >= 0; i--) {
      // the newest steps count; on a very large graph the oldest ones are given up rather than let the page stand still
      if (performance.now() - t0 > 600) {
        l.splice(0, i + 1);
        break;
      }
      l[i].s = snap(combine(base, unsnap(l[i].s), theirs), l[i + 1]?.s || b);
      l[i].own = null;
    }
}
async function write(c) {
  // as it is now: what another tab has changed may have come in while this waited for its turn
  const mine = copyOf(c),
    was = known(c);
  let mixed = false;
  try {
    const saved = await idb.change('cases', mine.id, now => {
      mixed = !!now && (now.rev || 0) !== was.rev;
      const o = mixed ? { ...combine(was.base, mine, now), id: mine.id } : mine;
      /* "updated" is when its content last changed, not when it was last written: a case that was only opened, or whose picture
         arranged itself, is no newer than its copy on another device */
      const old = now || was.base,
        at = Date.now();
      return {
        ...o,
        updated: old && same(gist(old), gist(o)) ? old.updated || at : at,
        saved: at,
        rev: Math.max(now?.rev || 0, was.rev) + 1,
      };
    });
    seen.set(c, { rev: saved.rev, base: saved });
    c.updated = saved.updated;
    c.rev = saved.rev;
    if (M.c === c) remember(c.id);
    if (mixed) adopt(c, mine, copyOf(saved));
    dropDraft(mine.id, PAGE);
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
    writes++;
    jobs.push((writing = writing.then(() => write(c))));
  }
  return jobs.length ? Promise.all(jobs).then(l => l.every(Boolean)) : writing;
}
leaving.add(async () => {
  const ok = await flush();
  if (!ok) keepDrafts();
  return ok;
});
const save = c => {
  waiting.add(c);
  clearTimeout(timer);
  timer = setTimeout(flush, 500);
};
/* A page that is being closed cannot wait for the database, so the newest state is also kept as a draft. */
const DRAFT = 'draft';
const inTab = {
  get() {
    try {
      return JSON.parse(sessionStorage.getItem('hb.' + DRAFT)) || [];
    } catch {
      return [];
    }
  },
  put(l) {
    try {
      l.length ? sessionStorage.setItem('hb.' + DRAFT, JSON.stringify(l)) : sessionStorage.removeItem('hb.' + DRAFT);
      return true;
    } catch {
      return false;
    }
  },
};
const drafts = () => [pref(DRAFT), inTab.get()].flat().filter(d => plainObj(d?.c) && d.c.id);
// what every page of this address can read is no place for a case that is locked: then the draft stays in this tab
const putDrafts = l => {
  const own = caseLock.on(),
    kept = put(DRAFT, l.length && !own ? l : undefined);
  return inTab.put(own ? l : []) && kept;
};
/** by: the page that left it, or 'all'. What another tab has left is not stored yet only because this one has stored its own. */
const dropDraft = (id, by) => {
  const l = drafts(),
    rest = l.filter(d => d.c.id !== id || (by !== 'all' && d.by !== by));
  if (rest.length < l.length) putDrafts(rest);
};
function keepDrafts() {
  const l = [...waiting]
    .filter(c => !empty(c) && !gone.has(c))
    .sort((a, b) => (b === M.c) - (a === M.c)) // the open case first: it must fit even if the others do not
    // base: what it was before these changes, or else nobody could tell them from what another tab writes meanwhile
    .map(c => ({ at: Date.now(), by: PAGE, rev: known(c).rev, c, base: known(c).base }));
  if (!l.length) return false;
  const less = l.map(d => ({ ...d, base: undefined })),
    theirs = drafts().filter(d => d.by !== PAGE); // other tabs may be closed at the same moment
  [l, less, less.slice(0, 1), []].some(x => putDrafts([...x, ...theirs]));
  return true;
}
const leave = () => caseLock.over || (keepDrafts() && flush());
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
const take = o => {
  const c = tidy({ ...blank(), ...copyOf(o) });
  seen.set(c, { rev: o.rev || 0, base: o });
  return c;
};
/** A case that was put together from another kind of file, in the shape that all of them have. */
export const tidied = c => tidy({ ...blank(), ...copyOf(c) });
/** A saved case to work on, without opening it. */
export async function grab(id) {
  if (live(id)) return live(id);
  const o = await idb.get('cases', id);
  return live(id) || (o && !o.dropped && take(o)) || null;
}
tabsLink?.addEventListener('message', async ({ data: m }) => {
  if (m.from === PAGE) return;
  if (m.saved) {
    emit('cases');
    const c = live(m.saved);
    if (!c) return;
    // what is being written here at this moment is in the case but not in the stored copy, and must not be taken for deleted there
    for (let w; w !== writing;) await (w = writing);
    if (m.rev <= known(c).rev || waiting.has(c)) return; // a tab with changes of its own combines when it saves
    const begun = writes,
      now = await idb.get('cases', c.id).catch(() => null);
    if (!now || live(m.saved) !== c || waiting.has(c) || begun !== writes || now.rev <= known(c).rev) return;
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
/** What is known about a running search is kept with its case, so that it can go on after the page was closed. gone: it is over. */
export function noteJob(c, st, gone) {
  if (isGone(c)) return;
  c.jobs = [...c.jobs.filter(x => x.id !== st.id), ...(gone ? [] : [st])];
  save(c);
}
/** Only positions changed: they are stored, and nothing else has to be drawn again. */
export const moved = () => save(C());

/** Shows or hides all items of these kinds. That is how this case is looked at, and no change of what it says. */
export function showKinds(off) {
  M.c.kindsOff = [...off];
  save(M.c);
}

/**
 * Remembers the state before a change. what: words for the button ("deleted 3 items"). run: a lookup run, whose results
 * count as one step until the person changes something in between. move: positions are part of this step.
 */
export function step(what, { run, move } = {}) {
  if (!here() || one) return;
  if (run && undo.at(-1)?.run === run) return;
  tellAll(); // what the step before this one did
  const x = { s: snap(M.c, undo.at(-1)?.s), what: what || 'the last change', run, move };
  undo.push(x);
  if (!run && !move) {
    told = { c: M.c, x, lines: lines, named: !!what };
    queueMicrotask(tellAll);
  }
  thin();
  redo = [];
  emit('undo');
}
let one = false;
/** Several changes that one Undo takes back together. */
export function asOne(what, f) {
  step(what);
  one = true;
  try {
    return f();
  } finally {
    one = false;
  }
}
/* ---- what goes into the history ----
   Whoever changes something by hand calls step() first. When that change is made, the lines for it are worked out, unless it wrote a
   line of its own. */
let told = null, // the step whose change is not in the history yet
  lines = 0; // how many lines were written so far, by anybody
function tellAll() {
  const t = told;
  told = null;
  if (!t || t.c !== M.c || t.lines !== lines) return;
  const was = unsnap(t.x.s),
    l = changes(was, M.c);
  if (!t.named) {
    const had = new Set(was.nodes.map(n => n.id)),
      added = M.c.nodes.filter(n => !had.has(n.id));
    if (added.length) t.x.what = 'adding ' + labels(added);
  }
  // going back to the same field again and again is one line
  const late = M.c.log.slice(-l.length);
  if (l.length && late.length === l.length && late.every((x, i) => x.text === l[i] && Date.now() - x.t < 6e5)) return;
  for (const x of l) log(x);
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
function apply(x) {
  const o = unsnap(x.s),
    now = new Map(M.c.nodes.map(n => [n.id, n]));
  if (!x.move) {
    for (const n of o.nodes) {
      const q = now.get(n.id);
      if (q) [n.x, n.y] = [q.x, q.y];
    }
    o.layout = M.c.layout;
  }
  Object.assign(M.c, o);
  M.sel = new Set([...M.sel].filter(i => o.nodes.some(n => n.id === i)));
  if (x.move) emit('arranged'); // the name of the arrangement came back with it
  changed();
  emit('sel');
  emit('case');
}
function goBack(from, to) {
  tellAll();
  const now = snap(M.c, from.at(-1)?.s);
  while (from.length) {
    const x = from.pop();
    if (equal(x.s, now) || (!x.move && still(x.s, now))) continue; // that step changed nothing after all
    to.push({ ...x, s: now });
    apply(x);
    // answers stay when a change is taken back, but not those that came with it from another case
    if (x.came) {
      const key = q => `${q.t}|${q.q}`,
        came = new Set(x.came.map(key));
      M.c.qa = [...(from === undo ? [] : x.came), ...M.c.qa.filter(q => !came.has(key(q)))].sort((a, b) => b.t - a.t);
    }
    if (!x.move) log(`You ${from === undo ? 'took back' : 'did again'}: ${x.what}`);
    emit('undo');
    return x.what;
  }
  emit('undo');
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
   Items: { id, kind, label, x, y, by, more: other sources, at, facts, said: { fact: sources }, url, note, lat, lon,
            zoomTo: how near one has to come to see what the position means, as in js/map/layers.js, when that is known, color, pin, hide,
            was: other names it is known by, as [kind, name], done: { lookup: time }, miss: { lookup: what went wrong }, changes }
   Links: { id, a, b, label, c: 3 certain | 2 likely | 1 name match only, maybe: c < 2, by, more, facts, at,
            said: { fact: sources }, only for those that the source in "by" did not give,
            via: the lookup that gave it, seen: when it last did, gone: since when it no longer does, note,
            checked: when the person checked it, hand: its sureness was set by hand, set: facts set by hand,
            was: its wordings before it was changed, as "a|b|label" } */
/** Everyone who said that this item or link is there, or gave one of its details. */
export const sources = x => [...new Set([x.by, ...(x.more || []), ...Object.values(x.said || {}).flat()])];
const also = (x, by) => {
  if (!by || by === x.by || x.more?.includes(by)) return;
  if (partOf(x.by, by)) x.by = by;
  else x.more = [...(x.more || []).filter(w => !partOf(w, by)), by];
};
/* Lookups that ask several sources once gave all their names for everything they found, as in “OFAC, UN, UK Foreign Office”. Now
   each detail names its own, and takes the place of such a list. */
const partOf = (all, by) =>
  String(all).includes(', ') && all !== by && all.split(', ').some(w => w === by || by.startsWith(w + ' '));
/** Words for how sure a link is. */
export const sureName = c => ({ 3: 'Certain', 2: 'Likely' })[c] || 'Name match only';
export const sureOf = e =>
  (e.by === 'You' && !e.more?.length
    ? ['Your link, not certain', 'Your link, likely', 'Your link'][e.c - 1] || 'Your link'
    : sureName(e.c)) + (e.checked ? ', checked by you' : '');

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

/* ---- which item is meant ----
   Items are found by name, by the names they had before, and by their numbers. Things of one name stay apart when their
   numbers, years of life, positions or dates differ (see kinds.js). */
const nameKey = (kind, label) => kind + '|' + keyOf(kind, label),
  index = () =>
    cached(C().nodes, 'index', () => {
      const m = { names: new Map(), numbers: new Map(), of: new Map() };
      for (const n of C().nodes) enter(m, n);
      return m;
    }),
  /** Every name an item goes by here: its own, and those it had before it was renamed or joined. */
  namesOf = n => [
    [n.kind, n.label],
    ...(n.was || []),
    // cases from before "was" was kept only have the names that joining wrote down
    ...(n.said?.['Also known as']?.includes('You') ? String(n.facts['Also known as']).split('; ') : []).map(x => [n.kind, x]),
  ];
function enter(m, n) {
  const put = (map, k) => {
    const l = map.get(k);
    if (!l) map.set(k, [n]);
    else if (!l.includes(n)) l.push(n);
  };
  for (const [k, l] of namesOf(n)) put(m.names, nameKey(k, l));
  const l = numbersOf(n.facts, n.kind);
  m.of.set(n, l);
  for (const [t, v] of l) put(m.numbers, `${n.kind}|${t}|${v}`);
}
export const SAME = 'same name'; // the link between two people of whom only the name is known to agree
/** Whether the person entered this item. Writing on one that a source gave does not count. */
export const byHand = n => n.by === 'You' || !!n.more?.includes('You');
/**
 * Which item this is: { n: the item or undefined, twins: people of this name who may be the same or not }.
 * o: { facts, like: more that is known about it, lat, lon, by, far: km from which two positions are two places, not: ids it cannot be,
 * where: its town, its address and its number come from a list, see differ() and isAkin(), several: that list has more than one number for
 * things of this name, firms: false when it does not say whether its names are those of firms },
 * from: { node } it is linked to.
 */
function match(kind, label, o = {}, from) {
  const m = index(),
    x = { kind, facts: { ...o.like, ...o.facts }, lat: o.lat, lon: o.lon };
  const numbers = numbersOf(x.facts, kind);
  for (const [t, v] of numbers) {
    const at = m.numbers.get(`${kind}|${t}|${v}`) || [],
      l = at.filter(n => !o.not?.has(n.id)),
      // each German court counts its firms by itself, so HRB 1234 in Cologne and in Bonn are two
      n =
        l.find(n => nameKey(kind, n.label) === nameKey(kind, label)) ||
        (!/^hr[ab]$/.test(t) &&
          // in a list the number of a firm also stands beside those who work there
          l.find(
            n =>
              !o.where ||
              !OF_FIRMS.test(t) ||
              namesOf(n).some(([, l]) => isAkin(l, label, t, o.firms !== false && at.length < 2)),
          ));
    if (n) return { n, twins: [] };
  }
  // without a number, two in different spots are two whatever else they say: that is quickly told for thousands of one name
  const elsewhere = n => o.where && !numbers.length && (n.lat == null || x.lat == null) && Array.isArray(spotOf(n, x)),
    mine = new Map(numbers),
    hasNo = n => m.of.get(n)?.length > 0,
    // the same for thousands of ships of one name: another number is another ship
    isOther = n => mine.size > 0 && m.of.get(n)?.some(([t, v]) => mine.has(t) && mine.get(t) !== v) && !m.of.get(n).some(([t, v]) => mine.get(t) === v), // prettier-ignore
    // in a list a white van with “unknown” under Plate is none of those whose plate is there, and “Polish plates” is another one
    mute = o.where && /^(vehicle|aircraft|topic)$/.test(kind),
    says = mute && !mine.size ? unnumbered(x.facts) : '',
    isMute = n => (mine.size ? !hasNo(n) && unnumbered(n.facts) : says && (hasNo(n) || ![says, ''].includes(unnumbered(n.facts)))), // prettier-ignore
    // of several that have a number each, it is not known which one is meant
    apart = n => o.several && mine.size > 0 !== hasNo(n);
  const named = m.names.get(nameKey(kind, label)) || [];
  let like = named.filter(
    n =>
      !o.not?.has(n.id) &&
      !isOther(n) &&
      !(mute && isMute(n)) &&
      !apart(n) &&
      !elsewhere(n) &&
      !differ(n, x, { far: o.far, where: o.where && spotOf }),
  );
  if (
    o.where &&
    !mine.size &&
    like.length > 1 &&
    /^(org|vessel|vehicle|aircraft|topic)$/.test(kind) &&
    like.filter(hasNo).length > 1 &&
    !like.some(n => agree(n, x))
  )
    // prettier-ignore
    like = like.filter(n => !hasNo(n));
  // the other way round: a third ship called Alma with a number of its own is not the one of which no number is known
  if (o.where && mine.size && like.length && /^(org|vessel|vehicle|aircraft|topic)$/.test(kind) && named.some(isOther))
    like = like.filter(n => hasNo(n) || agree(n, x));
  if (kind === 'person' && from?.node && o.by !== 'You') {
    // a register names a person: that is only the one we know when something besides the name says so
    const here = like.find(
      n =>
        n === from.node ||
        agree(n, x) ||
        (linked(from.node.id).has(n.id) &&
          C().edges.some(
            e => e.label !== SAME && ((e.a === n.id && e.b === from.node.id) || (e.b === n.id && e.a === from.node.id)),
          )),
    );
    return { n: here, twins: here ? [] : like };
  }
  if (kind === 'person' && o.by && o.by !== 'You') {
    // sent from another screen: one that only a register named may be somebody else
    const here = like.find(n => agree(n, x)) || like.find(n => sources(n).includes(o.by)) || like.find(byHand);
    return { n: here, twins: here ? [] : like };
  }
  const day = n => dateIn(n.facts?.Date)?.from.iso,
    there = o.where ? like.filter(n => spotOf(n, x) === true) : [], // in the same town, or at the same address
    l = there.length ? there : like;
  return {
    n:
      like.find(n => agree(n, x)) ||
      (kind === 'event' && l.find(n => day(n) === day(x))) ||
      (x.lat != null && l.find(n => n.lat != null)) ||
      l[0],
    twins: [],
  };
}
export const which = (kind, label, o, from) => match(kind, clean(kind, label), o, from).n;
/** The item that already stands for this. Things of one name whose facts differ are different things. */
export const find = (kind, label, facts, at) => match(kind, label, { facts, lat: at?.[0], lon: at?.[1], by: 'You' }).n;
/** Other items of the same kind and name. */
export const namesakes = n => {
  const k = nameKey(n.kind, n.label);
  return (index().names.get(k) || []).filter(o => o.id !== n.id && nameKey(o.kind, o.label) === k);
};
/** A few words that tell an item from others of its name, such as “born 1961”. '' when the name is enough. */
export function apartBy(n) {
  if (!namesakes(n).length) return '';
  const f = n.facts,
    day = f.Date && dateIn(f.Date)?.from.iso.replace('T', ' '),
    pos = n.lat != null && `${(+n.lat).toFixed(2)}, ${(+n.lon).toFixed(2)}`,
    no = numbersOf(f, n.kind)[0]?.[1].toUpperCase(),
    near = () => {
      const e = C()
        .edges.filter(e => (e.a === n.id || e.b === n.id) && e.label !== SAME)
        .sort((a, b) => b.c - a.c)[0];
      return e ? node(e.a === n.id ? e.b : e.a)?.label || '' : '';
    };
  if (n.kind === 'person') return f.Born ? `born ${String(f.Born).slice(0, 4)}` : near() || no || '';
  if (n.kind === 'event') return day || pos || near();
  if (n.kind === 'place') return f.Country || f.Region || f.Address || pos || near();
  return no || pos || near();
}
/** The name of an item, with what tells it from others of that name. */
export const nameOf = n => {
  const x = apartBy(n);
  return x ? `${n.label} (${x})` : n.label;
};
/** Gives an item another name or kind. The old one is kept, so that a lookup which knows it by that name still finds it. */
export function rename(n, label, kind = n.kind) {
  if (label === n.label && kind === n.kind) return;
  const old = n.label;
  if (nameKey(kind, label) !== nameKey(n.kind, old)) {
    n.was = [...(n.was || []), [n.kind, old]].slice(-40);
    // a slip in something just typed is not another name; a name that a source uses is
    if (keyOf(kind, label) !== keyOf(kind, old) && (sources(n).some(x => x !== 'You') || Object.keys(n.done || {}).length))
      n.facts['Also known as'] = [...new Set([...String(n.facts['Also known as'] || '').split('; '), old])]
        .filter(x => x && x !== label)
        .join('; ');
    if (n.facts['Also known as']) (n.said ||= {})['Also known as'] ||= ['You'];
  }
  n.label = label;
  n.kind = kind;
}
const text = v => (typeof v === 'object' ? JSON.stringify(v) : v);
/**
 * Writes one detail and who said it. A source may correct itself; when two sources disagree both answers stay, the second
 * under a name that says whose it is. Gives true when something changed.
 */
export function putFact(n, key, value, by = 'You') {
  if (!given(value)) return false;
  key = detailKey(key);
  const v = text(value);
  n.said ||= {};
  if (n.said[key]?.some(w => partOf(w, by))) n.said[key] = [...new Set(n.said[key].map(w => (partOf(w, by) ? by : w)))];
  // “1970” after “1970-05-01” says the same with less: the full date stays
  if (/^\d{4}(-\d\d)?$/.test(v) && String(n.facts[key]).startsWith(v + '-')) {
    n.said[key] = [...new Set([...(n.said[key] || []), by])];
    return false;
  }
  const put = k => {
    const was = n.facts[k];
    n.facts[k] = v;
    if (numbersOf({ [k]: v }, n.kind).length && byId().get(n.id) === n) enter(index(), n);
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
/** Who gave a detail of a link. Most are from the source of the link, so only the others are written down. */
const toldBy = (e, k) => e.said?.[k] || [e.set?.includes(k) ? 'You' : e.by],
  /** Takes away what needs no writing down. */
  plainly = e => {
    for (const [k, l] of Object.entries(e.said || {}))
      if (!(k in (e.facts || {})) || (l.length === 1 && l[0] === e.by)) delete e.said[k];
    if (e.said && !Object.keys(e.said).length) delete e.said;
  };
/** Writes one detail of a link, by the same rules as one of an item. What was set or taken away by hand stays as it is. */
function putAbout(e, key, value, by) {
  key = detailKey(key);
  if (!given(value) || e.set?.includes(key)) return;
  e.facts ||= {};
  if (key in e.facts) e.said = { ...e.said, [key]: toldBy(e, key) };
  putFact(e, key, value, by);
  plainly(e);
}
/**
 * The name for an answer that differs from the one that is there, such as “Stake (in “b2024.csv”)”. An answer that is there under such a
 * name already keeps it, and one of another wording gets a number, so that it takes the place of none.
 */
function beside(facts, key, value, whose) {
  for (let i = 1; ; i++) {
    const k = `${key} (${whose}${i > 1 ? `, ${i}` : ''})`;
    if (!(k in facts) || String(facts[k]) === String(value)) return k;
  }
}
const MOVES = /^(vessel|aircraft|vehicle)$/;
/** Gives an item its position, with how exact that is, as zoomTo of an item. What was known of an earlier position goes. */
export function setPlace(n, lat, lon, zoomTo) {
  [n.lat, n.lon] = [+lat, +lon];
  if (Number.isFinite(zoomTo)) n.zoomTo = zoomTo;
  else delete n.zoomTo;
}
/**
 * Adds or updates one item. from = { node, rel, c, maybe, back, via } links it to an existing one. far: how many km two
 * positions may differ and still be one place (lookups give the middle of a town, each its own). like: what else is known about
 * it, only to find the right one of several with this name. not: the ids of those that it cannot be. zoomTo: see Items above.
 */
export function add(
  kind,
  label,
  { facts, like, url, note, by = 'You', lat, lon, zoomTo, color, far, not, where, several, firms } = {},
  from,
) {
  if (!KINDS[kind]) kind = 'topic';
  label = clean(kind, label).slice(0, kind === 'url' ? 2000 : 300);
  if (!label) return null;
  if (kind === 'country' && by !== 'You') label = landLabel(label);
  if (lat == null && kind === 'place' && /\d/.test(label)) [lat, lon] = parseCoords(label) || [];
  if (lat == null || lat === '' || lon == null || lon === '' || !Number.isFinite(+lat) || !Number.isFinite(+lon))
    lat = lon = null;
  const nodes = C().nodes,
    names = index(),
    ids = byId(),
    found = match(kind, label, { facts, like, lat, lon, by, far, not, where, several, firms }, from),
    fresh = !found.n;
  let n = found.n;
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
      said: {}, // in the shape that tidy() gives it: another tab must not take that for a change
    };
    nodes.push(n);
    ids.set(n.id, n);
    M.fresh.add(n.id);
  } else {
    also(n, by);
    // found by its number: from now on it is known by this name too
    if (!namesOf(n).some(x => nameKey(...x) === nameKey(kind, label))) n.was = [...(n.was || []), [kind, label]].slice(-40);
  }
  if (lat != null) {
    if (n.lat != null && MOVES.test(kind) && (n.lat !== +lat || n.lon !== +lon))
      n.facts['Seen earlier at'] = [
        `${n.lat}, ${n.lon}${n.facts.Date ? ` (${n.facts.Date})` : ''}`,
        ...String(n.facts['Seen earlier at'] || '').split('; '),
      ]
        .filter(Boolean)
        .slice(0, 12)
        .join('; ');
    // a place stays where it was first put; ships and aircraft are where they were seen last
    if (n.lat == null || MOVES.test(kind)) setPlace(n, lat, lon, zoomTo);
    else if (n.zoomTo == null && n.lat === +lat && n.lon === +lon) setPlace(n, lat, lon, zoomTo);
  }
  for (const [k, v] of Object.entries(facts || {})) putFact(n, k, v, by);
  enter(names, n);
  if (url && !n.url) n.url = url;
  if (note) n.note = n.note ? (n.note.includes(note) ? n.note : n.note + '\n' + note) : note;
  if (color) n.color = color;
  if (from?.node && from.node.id !== n.id)
    connect(from.back ? n : from.node, from.back ? from.node : n, from.rel, {
      maybe: from.maybe,
      c: from.c,
      by,
      via: from.via,
      about: from.about,
    });
  for (const t of found.twins.slice(0, 4))
    if (!C().apart.includes(pairKey(t.id, n.id))) connect(n, t, SAME, { c: 1, by: 'Highbrow' });
  dropTwins(n);
  n.fresh = fresh;
  return n;
}
/* The links between people of whom only the name is known to agree. */
const sameLinks = () => cached(C().edges, 'same', () => new Set(C().edges.filter(e => e.label === SAME)));
/** Once more is known, two people may turn out to be two after all: takes away their "same name" links. */
export function dropTwins(n) {
  if (n.kind !== 'person' || !linked(n.id).size) return;
  const c = C(),
    out = [...sameLinks()].filter(e => {
      if (e.label !== SAME || (e.a !== n.id && e.b !== n.id)) return false;
      const o = node(e.a === n.id ? e.b : e.a);
      return o && differ(n, o);
    });
  if (!out.length) return;
  const s = new Set(out);
  c.edges = c.edges.filter(e => !s.has(e));
}
const linkKey = (a, b, label) => `${a}|${b}|${label}`,
  linkKeys = e => [linkKey(e.a, e.b, e.label), ...(e.was || [])];
/**
 * Links two items. c: 3 certain, 2 likely, 1 only a name or word in common. A second source that says the same is remembered
 * too. A link that the person took away does not come back through a lookup (via): then this gives null.
 */
export function connect(a, b, label = 'linked to', { maybe = false, c = maybe ? 1 : 3, by = 'You', via, about } = {}) {
  const C0 = C(),
    l = C0.edges,
    key = linkKey(a.id, b.id, label),
    index = cached(l, 'links', () => new Map(l.flatMap(e => linkKeys(e).map(k => [k, e]))));
  if (C0.off.includes(key)) {
    if (by !== 'You') return null;
    C0.off = C0.off.filter(k => k !== key);
  }
  let e = index.get(key);
  if (e) {
    // what the person set by hand stands
    if (!e.hand) {
      e.c = Math.max(e.c || 1, c);
      e.maybe = e.c < 2;
    }
    also(e, by);
    delete e.gone;
  } else {
    e = { id: uid(), a: a.id, b: b.id, label, c, maybe: c < 2, by, at: Date.now() };
    l.push(e);
    index.set(key, e);
    if (label === SAME) sameLinks().add(e);
    // the list of neighbours follows along, as results often come by the hundred
    for (const [x, y] of [
      [e.a, e.b],
      [e.b, e.a],
    ])
      (around().get(x) || around().set(x, new Set()).get(x)).add(y);
  }
  for (const [k, v] of Object.entries(about || {})) putAbout(e, k, v, by);
  if (via) {
    e.via = via;
    e.seen = Date.now();
  }
  return e;
}
/**
 * Changes a link by hand. o: { label, c, note, turn: the other way round, checked, facts: { name: value, '' removes it } }.
 * The old wording is kept inside, so that the lookup which gave the link does not draw it a second time.
 */
export function editLink(e, { label = e.label, c = e.c, note, turn: round = false, checked, facts } = {}) {
  const old = linkKey(e.a, e.b, e.label);
  if (round) [e.a, e.b] = [e.b, e.a];
  e.label = label;
  if (linkKey(e.a, e.b, e.label) !== old) e.was = [...new Set([...(e.was || []), old])];
  if (c !== e.c || checked) e.hand = true;
  e.c = c;
  e.maybe = c < 2;
  if (note != null) note ? (e.note = note) : delete e.note;
  if (checked != null) checked ? (e.checked ||= Date.now()) : delete e.checked;
  for (const [f, v] of Object.entries(facts || {})) {
    const k = detailKey(f);
    if (String(e.facts?.[k] ?? '') === String(v)) continue;
    e.set = [...new Set([...(e.set || []), k])];
    delete e.said?.[k];
    if (v === '') delete e.facts?.[k];
    else (e.facts ||= {})[k] = v;
  }
  plainly(e);
}
/** Takes links away by hand. A lookup that finds them again leaves them out. */
export function unlink(l) {
  const s = new Set(l.map(e => e.id)),
    c = M.c;
  step(l.length === 1 ? 'removing a link' : `removing ${plural(l.length, 'link')}`);
  c.off = [...new Set([...c.off, ...l.filter(e => sources(e).some(x => x !== 'You')).flatMap(linkKeys)])];
  c.edges = c.edges.filter(e => !s.has(e.id));
  changed();
}
/**
 * The items that only share a name with something in the case: no likely or certain link leads from what the person entered
 * (or, in a case without such, from what came first) to them. Gives a Set of their numbers.
 */
export const unsure = (c = C()) =>
  cached(c.edges, 'unsure', () => {
    const near = new Map(),
      all = new Map(),
      out = new Set(c.nodes.map(n => n.id)),
      link = (m, a, b) => (m.get(a) || m.set(a, []).get(a)).push(b);
    for (const e of c.edges)
      for (const m of e.c > 1 ? [all, near] : [all]) {
        link(m, e.a, e.b);
        link(m, e.b, e.a);
      }
    const walk = (m, from, see) => {
      const l = [...from];
      while (l.length) {
        const i = l.pop();
        if (see(i)) l.push(...(m.get(i) || []));
      }
    };
    // a detail or a new name written by hand does not say that it is the right one
    const roots = new Set(c.nodes.filter(n => byHand(n) || c.targets.includes(n.id)).map(n => n.id)),
      left = new Set(out);
    walk(all, roots, i => left.delete(i));
    // a group of items without anything entered by hand: its oldest one stands for it
    for (const n of [...c.nodes].sort((a, b) => a.at - b.at))
      if (left.has(n.id)) {
        roots.add(n.id);
        walk(all, [n.id], i => left.delete(i));
      }
    walk(near, roots, i => out.delete(i));
    return out;
  });
export const labels = l => (l.length > 3 ? `${l.length} items` : l.map(n => `“${n.label.slice(0, 40)}”`).join(', '));
/** Puts a link back that was taken away. */
export function relink(e) {
  const keys = new Set(linkKeys(e));
  M.c.off = M.c.off.filter(k => !keys.has(k));
  M.c.edges = [...M.c.edges, e];
}
const KEEP = 30 * 864e5; // how long deleted things can be put back
/**
 * Deletes items. They go into the bin of the case for 30 days, and the lookups that gave them leave them out from then on.
 * refuse: the person said “not this one”, so whoever offers it again as a possible match is not heard.
 */
export function remove(ids, { refuse = false } = {}) {
  const s = new Set(ids),
    what = [...s].map(node).filter(Boolean),
    c = M.c;
  if (!what.length) return null;
  step((refuse ? 'refusing ' : 'deleting ') + labels(what));
  log(
    `You ${refuse ? 'refused' : 'deleted'} ${what.length > 12 ? plural(what.length, 'item') : what.map(n => `“${n.label}”`).join(', ')}`,
  );
  const edges = c.edges.filter(e => s.has(e.a) || s.has(e.b)),
    b = { id: uid(), t: Date.now(), what: labels(what), nodes: what, edges, targets: c.targets.filter(t => s.has(t)) };
  c.bin = [b, ...c.bin];
  const no = what
    .map(n => ({
      id: uid(),
      bin: b.id,
      t: b.t,
      names: namesOf(n),
      facts: Object.fromEntries(
        Object.entries(n.facts).filter(([k, v]) => /^(Born|Died|Date)\b/.test(k) || numbersOf({ [k]: v }, n.kind).length),
      ),
      ...(n.lat != null && { lat: n.lat, lon: n.lon }),
      by: sources(n).filter(x => x !== 'You'),
      ...(refuse && { match: true }),
    }))
    .filter(x => x.by.length || refuse);
  c.no = [...c.no, ...no];
  c.nodes = c.nodes.filter(n => !s.has(n.id));
  c.edges = c.edges.filter(e => !s.has(e.a) && !s.has(e.b));
  c.targets = c.targets.filter(t => !s.has(t));
  s.forEach(i => M.sel.delete(i));
  changed();
  emit('sel');
  emit('binned', { bin: b, refuse, undo: undo.at(-1) });
  return b;
}
/** Takes a deletion back right after it, or whenever it is still in the bin. */
export function putBack(b, last) {
  if (last && undo.at(-1) === last) return back();
  const c = M.c;
  b = c.bin.find(x => x.id === b.id);
  if (!b) return '';
  step('putting back ' + b.what);
  const have = new Set(c.nodes.map(n => n.id));
  c.nodes = [...c.nodes, ...b.nodes.filter(n => !have.has(n.id))];
  b.nodes.forEach(n => have.add(n.id));
  c.bin = c.bin.filter(x => x !== b);
  const links = new Set(c.edges.map(e => e.id));
  for (const e of b.edges) {
    if (links.has(e.id)) continue;
    if (have.has(e.a) && have.has(e.b)) c.edges = [...c.edges, e];
    else {
      // the other end was deleted as well: the link waits for it there
      const w = c.bin.find(x => x.nodes.some(n => n.id === e.a || n.id === e.b));
      if (w && !w.edges.some(x => x.id === e.id)) w.edges = [...w.edges, e];
    }
  }
  c.targets = [...new Set([...c.targets, ...b.targets])];
  c.no = c.no.filter(x => x.bin !== b.id);
  tidy(c);
  log(`You put back ${b.what}`);
  changed();
  pick(b.nodes.map(n => n.id).filter(i => node(i)));
  return b.what;
}
/** Lets lookups bring these refused results again. l: entries of c.no. */
export function allow(l) {
  const s = new Set(l.map(x => x.id));
  step(`allowing ${l.length === 1 ? `“${l[0].names[0][1].slice(0, 40)}”` : plural(l.length, 'result')} again`);
  M.c.no = M.c.no.filter(x => !s.has(x.id));
  changed();
}
const refusals = () =>
  cached(C().no, 'no', () => {
    const m = { names: new Map(), numbers: new Map() },
      put = (map, k, x) => (map.get(k) || map.set(k, []).get(k)).push(x);
    for (const x of C().no) {
      for (const [k, l] of x.names) put(m.names, nameKey(k, l), x);
      for (const [t, v] of numbersOf(x.facts, x.names[0][0])) put(m.numbers, `${x.names[0][0]}|${t}|${v}`, x);
    }
    return m;
  });
/** Whether the person deleted or refused this result before. i: { kind, label, facts, at, rel } as a lookup gives it, by: its source. */
export function refused(i, by) {
  if (!C().no.length) return false;
  const m = refusals(),
    x = { kind: i.kind, facts: i.facts, lat: i.at?.[0], lon: i.at?.[1] },
    hit = [
      ...numbersOf(i.facts, i.kind).flatMap(([t, v]) => m.numbers.get(`${i.kind}|${t}|${v}`) || []),
      ...(m.names.get(nameKey(i.kind, i.label)) || []).filter(q => !differ({ ...q, kind: i.kind }, x, { far: 30 })),
    ];
  return hit.some(q => (q.match && i.rel === 'may be') || q.by.some(w => w === by || partOf(w, by)));
}
/** The evidence of two items or links that become one. */
const allFiles = (a, b) => [...(a.files || []), ...b.files.filter(f => !a.files?.some(g => g.sha === f.sha))];
/** Everything that is known about o goes to n. as: what an answer that differs is called by, when it is not the name of o. */
function absorb(n, o, other, as) {
  if (o.label !== n.label && (!as || keyOf(o.kind, o.label) !== keyOf(n.kind, n.label))) other.add(o.label);
  n.was = [...(n.was || []), ...namesOf(o)].slice(-80); // a lookup that gives the other one means this one now
  const whose = as || o.label.slice(0, 60);
  for (const x of String(o.facts['Also known as'] || '').split('; ')) if (x && x !== n.label) other.add(x);
  for (const [f, v] of Object.entries(o.facts)) {
    if (f === 'Also known as') continue;
    const who = o.said?.[f]?.length ? o.said[f] : [o.by];
    // an answer that differs keeps the name of the item it came from
    const k = f in n.facts && String(n.facts[f]) !== String(v) ? beside(n.facts, f, v, whose) : f;
    for (const w of who) putFact(n, k, v, w);
  }
  for (const s of [o.by, ...(o.more || [])]) also(n, s); // who gave a detail came with it
  if (o.url && !n.url) n.url = o.url;
  else if (o.url && o.url !== n.url) putFact(n, beside(n.facts, 'Source page', o.url, whose), o.url, o.by);
  if (o.lat != null && n.lat == null) setPlace(n, o.lat, o.lon, o.zoomTo);
  else if (o.lat != null && Math.hypot(o.lat - n.lat, o.lon - n.lon) > 0.01) {
    const at = `${o.lat}, ${o.lon}`;
    putFact(n, beside(n.facts, 'Position', at, whose), at, o.by);
  }
  if (o.files) n.files = allFiles(n, o);
  if (o.kept) n.kept = Math.max(o.kept, n.kept || 0);
  if (o.color && !n.color) n.color = o.color;
  if (o.pin) n.pin = true;
  if (!o.hide) delete n.hide;
  if (o.note) n.note = joined(n.note, o.note);
  n.at = Math.min(n.at, o.at);
  n.done = { ...o.done, ...n.done };
  n.miss = { ...o.miss, ...n.miss };
  // what the checks of both found, the newest first, as watch.js keeps it
  if (o.changes) n.changes = [...(n.changes || []), ...o.changes].sort((a, b) => b.t - a.t).slice(0, 20);
}
/** The other names that came with that. by: the items that were joined. */
function alsoKnown(n, other, by) {
  if (!other.size) return;
  n.facts['Also known as'] = [...other].join('; ');
  n.said['Also known as'] = [...new Set(by.flatMap(o => o.said?.['Also known as'] || []).concat('You'))];
}
const joined = (a, b) => [a, b && !a?.includes(b) && b].filter(Boolean).join('\n'); // two notes as one
/** All that link e knows goes to link to, which says the same of the same two. whose: what an answer that differs is called by. */
function absorbLink(to, e, whose) {
  if (!to.hand) {
    to.c = e.hand ? e.c : Math.max(to.c, e.c);
    to.maybe = to.c < 2;
  }
  const facts = (to.facts ||= {}),
    said = {}, // who gave what is there now, worked out before the sources of both are put together
    kept = new Set(to.set);
  for (const k of Object.keys(facts)) said[k] = toldBy(to, k);
  for (const [f, v] of Object.entries(e.facts || {})) {
    const k = f in facts && String(facts[f]) !== String(v) ? beside(facts, f, v, whose) : f;
    facts[k] = v;
    said[k] = [...new Set([...(said[k] || []), ...toldBy(e, f)])];
    if (e.set?.includes(f)) kept.add(k);
  }
  // what the person took away there stays away, unless this one has it
  for (const f of e.set || []) if (!(f in (e.facts || {})) && !(f in facts)) kept.add(f);
  sources(e).forEach(s => also(to, s));
  for (const k of kept) delete said[k]; // that is what “set” says
  to.said = said;
  plainly(to);
  if (!Object.keys(facts).length) delete to.facts;
  if (kept.size) to.set = [...kept];
  if (e.was) to.was = [...new Set([...(to.was || []), ...e.was])];
  if (e.files) to.files = allFiles(to, e);
  if (e.note) to.note = joined(to.note, e.note);
  for (const f of ['hand', 'checked', 'via', 'seen']) if (e[f] && !to[f]) to[f] = e[f];
}
/** A link between two items that are one now has nowhere to lead. What was written down about it stays with the item. */
function keepLink(n, e) {
  for (const [f, v] of Object.entries(e.facts || {}))
    for (const w of toldBy(e, f)) putFact(n, beside(n.facts, f, v, e.label.slice(0, 60)), v, w);
  if (e.files) n.files = allFiles(n, e);
  if (e.note) n.note = joined(n.note, e.note);
}
/**
 * Links, watches and refusals of items that went into others now belong to those, and the items go. into: Map(number -> new number).
 * whose(number): what an answer of a link of that item is called by, when the link that is there says something else. Gives the words of
 * the links that led from one to the other.
 */
function movedTo(into, whose) {
  const c = C(),
    to = i => into.get(i) ?? i,
    moves = e => into.has(e.a) || into.has(e.b);
  if (c.targets.some(t => into.has(t))) c.targets = [...new Set(c.targets.map(to))];
  const links = new Map(),
    inner = new Set(),
    renewed = s => {
      const [a, b, ...l] = s.split('|');
      return linkKey(to(a), to(b), l.join('|'));
    };
  // the links that were at the item that stays come first: theirs are the answers that keep their names
  for (const e of [...c.edges.filter(e => !moves(e)), ...c.edges.filter(moves)]) {
    const by = moves(e) ? whose(into.has(e.a) ? e.a : e.b) : e.by;
    e.a = to(e.a);
    e.b = to(e.b);
    if (e.a === e.b) {
      keepLink(node(e.a), e);
      if (e.label !== SAME) inner.add(e.label);
      continue;
    }
    if (e.was) e.was = e.was.map(renewed);
    const q = linkKey(e.a, e.b, e.label),
      same = links.get(q);
    same ? absorbLink(same, e, by) : links.set(q, e);
  }
  const stay = new Set(links.values());
  c.off = [...new Set(c.off.map(renewed))];
  c.edges = c.edges.filter(e => stay.has(e));
  c.nodes = c.nodes.filter(x => !into.has(x.id));
  return [...inner];
}
/** Joins items into the first one. Nothing is lost: other names, answers that differ, sources, position and "watched" all move over. */
export function merge(ids) {
  const [k, ...r] = ids,
    n = node(k),
    others = r.map(node).filter(o => o && o !== n);
  if (!n || !others.length) return;
  step('merging ' + labels([n, ...others]));
  const other = new Set((n.facts['Also known as'] || '').split('; ').filter(Boolean));
  for (const o of others) absorb(n, o, other);
  alsoKnown(n, other, [n, ...others]);
  const inner = movedTo(new Map(others.map(o => [o.id, k])), i => others.find(o => o.id === i).label.slice(0, 60));
  changed();
  pick([k]);
  log(
    `You merged ${others.map(o => `“${o.label}”`).join(', ')} into “${n.label}”${inner.length ? `. Between them stood: ${inner.map(x => `“${x}”`).join(', ')}` : ''}`,
  );
}
/**
 * Puts items of another case into this one, with the links between them. An item that is here already takes in what is new about it, by
 * the same rules as everywhere: things of one name whose facts differ stay two. ids: which items, or nothing for the whole case; then
 * its questions, its summary, what is watched and what was refused come along too. Gives { added: new items, met: items that were here
 * already, links: new links, known: links that were here already }.
 */
export function pour(from, ids) {
  const c = C(),
    now = Date.now(),
    called = from.name || from.id,
    wanted = ids && new Set(ids),
    list = from.nodes.filter(n => !wanted || wanted.has(n.id)),
    copy = x => JSON.parse(JSON.stringify(x)),
    // what nobody asked about since that case was opened from a file is still only what the file says
    told = w => (w === 'You' || w === `the file “${from.from.name}”` ? w : `${w}, as the file “${from.from.name}” says`),
    only = x => !!from.from && (x.kind ? !askedHere(x, from) : x.at <= from.from.t && !(x.seen > from.from.t)),
    marked = x => {
      if (!only(x)) return x;
      x.by = told(x.by);
      if (x.more) x.more = x.more.map(told);
      for (const k of Object.keys(x.said || {})) x.said[k] = x.said[k].map(told);
      return x;
    },
    had = new Set(c.nodes.map(n => n.id)),
    links = new Set(c.edges.map(e => e.id)),
    before = c.edges.length,
    meets = new Map(), // number there -> the item here
    used = new Set(),
    maybe = [];
  const same = o => {
    const n = node(o.id);
    return n && nameKey(n.kind, n.label) === nameKey(o.kind, o.label) && !differ(n, o) ? n : null;
  };
  // All are compared with what was here before, so that two things that are apart there stay apart here. The ones of which most is
  // known choose first.
  const known = o => (same(o) ? 1e6 : 0) + Object.keys(o.facts).length;
  const numbered = new Map(); // name -> how many there have a number
  for (const o of list) {
    const k = nameKey(o.kind, o.label);
    if (numbersOf(o.facts, o.kind).length) numbered.set(k, (numbered.get(k) || 0) + 1);
  }
  for (const o of [...list].sort((a, b) => known(b) - known(a))) {
    let n = same(o),
      twins = [];
    if (n && used.has(n.id)) n = null;
    for (const [k, l] of n ? [] : namesOf(o)) {
      const m = match(k, l, {
        facts: o.facts,
        lat: o.lat,
        lon: o.lon,
        by: byHand(o) ? 'You' : o.by,
        not: used,
        where: true,
        several: numbered.get(nameKey(k, l)) > 1,
      });
      if ((n = m.n)) break;
      twins = [...twins, ...m.twins];
    }
    if (n) {
      meets.set(o.id, n);
      used.add(n.id);
    } else if (twins.length) maybe.push([o.id, twins]);
  }
  // they stand beside what is here, in the order they had
  const right = had.size ? Math.max(...c.nodes.map(n => n.x)) + 160 - Math.min(...list.map(n => n.x)) : 0,
    mid = l => l.reduce((a, n) => a + n.y, 0) / (l.length || 1),
    down = had.size ? mid(c.nodes) - mid(list) : 0,
    came = new Map(
      list.map(o => {
        const n = marked(copy(o));
        if (had.has(n.id)) n.id = uid();
        n.x += right;
        n.y += down;
        n.at = now;
        if (meets.has(o.id)) delete n.pin;
        else delete n.ref;
        return [o.id, n];
      }),
    ),
    to = i => came.get(i)?.id ?? i,
    renewed = s => {
      const [a, b, ...l] = s.split('|');
      return linkKey(to(a), to(b), l.join('|'));
    },
    both = s => s.split('|', 2).every(i => came.has(i));
  const lines = from.edges
    .filter(e => came.has(e.a) && came.has(e.b))
    .map(o => {
      const e = marked(copy(o));
      if (links.has(e.id)) e.id = uid();
      [e.a, e.b] = [to(e.a), to(e.b)];
      if (e.was) e.was = e.was.map(renewed);
      e.at = now;
      return e;
    });
  c.nodes = [...c.nodes, ...came.values()];
  c.edges = [...c.edges, ...lines];
  if (!ids) {
    const pair = p => pairKey(...p.split('|').map(to));
    c.targets = [...new Set([...c.targets, ...from.targets.map(to)])];
    c.apart = [...new Set([...c.apart, ...from.apart.filter(both).map(pair)])];
    c.off = [...new Set([...c.off, ...from.off.filter(both).map(renewed)])];
    c.no = [...c.no, ...copy(from.no).filter(x => !c.no.some(y => y.id === x.id))];
    c.posts = [...(c.posts || []), ...copy(from.posts || [])];
    const qa = copy(from.qa).map(x => (from.from && x.t <= from.from.t ? { file: from.from.name, ...x } : x));
    c.qa = [...c.qa, ...qa].sort((a, b) => b.t - a.t);
    if (here() && one && undo.length) undo.at(-1).came = qa;
    if (!c.objective) c.objective = from.objective;
    c.summary = [
      c.summary,
      c.objective !== from.objective && from.objective && `Question of “${called}”: ${from.objective}`,
      from.summary && (c.summary || c.objective !== from.objective ? `From “${called}”: ${from.summary}` : from.summary),
    ]
      .filter(Boolean)
      .join('\n\n');
  }
  const into = new Map();
  for (const [i, n] of meets) {
    const o = came.get(i),
      other = new Set((n.facts['Also known as'] || '').split('; ').filter(Boolean));
    into.set(o.id, n.id);
    if (o.ref) continue; // only the end of a link that came
    absorb(n, o, other, `in “${called}”`);
    alsoKnown(n, other, [n, o]);
  }
  movedTo(into, () => `in “${called}”`);
  // a link that was taken away here is wanted again when it is brought along by hand
  const keys = new Set(c.edges.map(e => linkKey(e.a, e.b, e.label)));
  c.off = c.off.filter(k => !keys.has(k));
  c.apart = [...new Set(c.apart.map(p => pairKey(...p.split('|').map(i => into.get(i) ?? i))))];
  c.edges = c.edges.filter(e => e.label !== SAME || !c.apart.includes(pairKey(e.a, e.b)));
  for (const [i, l] of maybe)
    for (const t of l.slice(0, 4)) {
      const n = came.get(i);
      if (!c.apart.includes(pairKey(t.id, n.id)) && !differ(n, t)) connect(n, t, SAME, { c: 1, by: 'Highbrow' });
    }
  const stay = new Set(c.edges);
  return {
    added: list.length - meets.size,
    met: [...meets.keys()].filter(i => !came.get(i).ref).length,
    links: Math.max(0, c.edges.length - before),
    known: lines.filter(e => !stay.has(e)).length,
  };
}
export function pick(ids) {
  M.sel = new Set(ids);
  emit('sel');
}
const LINES = 5000;
/** Adds a line to the history. mute: it says something about this copy of the case and does not make it a newer one. */
export function log(text, bad, mute) {
  const c = C();
  if (c === M.c) lines++;
  c.log.push({ t: Date.now(), text, bad: !!bad, ...(mute && { mute }) });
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
const NOTE = 1e6; // letters in a note: a whole article that somebody put there is not to be cut when the case is opened again
const time = x => (Number.isFinite(+x) && x !== null && x !== '' ? +x : Date.now());
const list = x => (Array.isArray(x) ? x.filter(plainObj) : []);
const web = u => (/^(https?:|mailto:)/i.test(str(u)) ? str(u, 4000) : '');
const who = (l, or) => {
  const o = (Array.isArray(l) ? l : [l]).map(x => str(x, 200)).filter(Boolean);
  return o.length ? o : [or];
};
/** Gives details another name that only JavaScript can have, see detailKey(). */
const odd = x => {
  for (const k of Object.keys(x.facts || {})) {
    const to = detailKey(k);
    if (to === k) continue;
    for (const l of [x.facts, x.said])
      if (plainObj(l) && Object.hasOwn(l, k)) {
        l[to] ??= l[k];
        delete l[k];
      }
    if (Array.isArray(x.set)) x.set = x.set.map(s => (s === k ? to : s));
  }
};
const more = x => {
  if (x.more == null) return;
  x.more = who(x.more, '').filter(s => s && s !== x.by);
  if (!x.more.length) delete x.more;
};
const pairs = l =>
  (Array.isArray(l) ? l : [])
    .filter(x => Array.isArray(x) && Object.hasOwn(KINDS, x[0]) && str(x[1], 300))
    .map(x => [x[0], str(x[1], 300)]);
const texts = l => [...new Set(Array.isArray(l) ? l : [])].filter(x => typeof x === 'string');
/** Makes sure every part of a case has the shape the screens expect. Changes c itself. */
/** Files that belong to an item or a link: [{ sha, name }]. */
const filesIn = x => {
  if (x.files == null) return;
  const had = new Set();
  x.files = list(x.files)
    .map(f => ({ sha: str(f.sha, 128), name: str(f.name, 300) || 'file' }))
    .filter(f => f.sha && !had.has(f.sha) && had.add(f.sha));
  if (!x.files.length) delete x.files;
};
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
        .filter(([, v]) => given(v)) // companies of older cases have “Born: false”
        .map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : v]),
    );
    odd(n);
    // who said what; cases from before this was kept have one source per item
    n.said = Object.fromEntries(
      Object.keys(n.facts).map(k => [k, Object.hasOwn(plainObj(n.said) ? n.said : {}, k) ? who(n.said[k], n.by) : [n.by]]),
    );
    more(n);
    if (n.was != null) {
      n.was = pairs(n.was);
      if (!n.was.length) delete n.was;
    }
    for (const k of ['done', 'miss']) if (n[k] != null && !plainObj(n[k])) delete n[k];
    filesIn(n);
    if (n.kept != null && !(n.kept = +n.kept || 0)) delete n.kept; // when it was saved from another part of the app
    // what the checks of a watched item found; older cases kept one line of text
    if (typeof n.changes === 'string') n.changes = [{ t: n.at, what: n.changes }];
    if (n.changes != null) n.changes = list(n.changes).map(x => ({ ...x, t: time(x.t), what: str(x.what, 2000) }));
    for (const k of ['note', 'url', 'color'])
      if (n[k] != null) {
        n[k] = k === 'url' ? web(n[k]) : str(n[k], NOTE);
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
    if (n.zoomTo != null && (n.lat == null || !(typeof n.zoomTo === 'number' && n.zoomTo >= 0 && n.zoomTo <= 22)))
      delete n.zoomTo;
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
    odd(e);
    if (e.said != null) {
      e.said = Object.fromEntries(Object.entries(plainObj(e.said) ? e.said : {}).map(([k, l]) => [k, who(l, e.by)]));
      plainly(e);
    }
    for (const k of ['was', 'set'])
      if (e[k] != null) {
        e[k] = texts(e[k]);
        if (!e[k].length) delete e[k];
      }
    if (e.note != null && !(e.note = str(e.note, NOTE))) delete e.note;
    filesIn(e);
    if (e.checked != null && !(e.checked = +e.checked || 0)) delete e.checked;
    e.at = time(e.at);
    return true;
  });
  c.log = list(c.log)
    .map(x => ({ ...x, t: time(x.t), text: str(x.text), bad: !!x.bad }))
    .filter(x => x.text)
    .sort((a, b) => a.t - b.t);
  c.qa = list(c.qa)
    .map(x => ({
      ...x,
      q: str(x.q),
      a: str(x.a, 200000),
      t: time(x.t),
      by: str(x.by, 60) || 'Claude',
      ...(x.file != null && { file: str(x.file, 200) }),
    }))
    .filter(x => x.q || x.a)
    .sort((a, b) => b.t - a.t);
  c.targets = [...new Set(Array.isArray(c.targets) ? c.targets : [])].filter(t => ids.has(t));
  for (const k of ['name', 'objective', 'summary']) c[k] = str(c[k], 100000);
  c.status = str(c.status, 60) || 'Open';
  c.created = time(c.created);
  c.updated = time(c.updated);
  c.auto = !!c.auto;
  c.asks = c.asks === true && !c.auto && c.targets.length > 0;
  c.every = [1, 6, 24, 168].includes(+c.every) ? +c.every : 24;
  c.group = str(c.group, 120).trim();
  c.layout = ['organic', 'tree', 'branches', 'circle', 'kind', 'groups', 'list'].includes(c.layout) ? c.layout : 'organic';
  c.hand = !!c.hand;
  c.kindsOff = texts(c.kindsOff).filter(k => Object.hasOwn(KINDS, k));
  c.from = plainObj(c.from) && +c.from.t ? { t: +c.from.t, name: str(c.from.name, 200) } : null;
  c.apart = texts(c.apart);
  c.off = texts(c.off);
  c.no = list(c.no)
    .map(x => ({
      ...x,
      id: str(x.id, 40) || uid(),
      t: time(x.t),
      names: pairs(x.names),
      facts: plainObj(x.facts) ? x.facts : {},
      by: texts(x.by),
    }))
    .filter(x => x.names.length);
  // deleted things can be put back for 30 days
  c.bin = list(c.bin)
    .map(b => ({
      ...b,
      id: str(b.id, 40) || uid(),
      t: time(b.t),
      what: str(b.what, 300) || 'some items',
      nodes: list(b.nodes).filter(n => typeof n.id === 'string' && n.id && str(n.label)),
      edges: list(b.edges),
      targets: texts(b.targets),
    }))
    .filter(b => b.nodes.length && Date.now() - b.t < KEEP);
  c.jobs = list(c.jobs).filter(j => typeof j.id === 'string' && Array.isArray(j.queue));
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
const stored = async () =>
  (
    await idb.all('cases').catch(e => {
      if (e.name === 'Locked') throw e; // not the same as having none
      return [];
    })
  ).sort((a, b) => (b.updated || 0) - (a.updated || 0));
export const cases = async () => (await stored()).filter(c => !c.dropped);
/** Deleted cases that can still be put back. */
export const dropped = async () => (await stored()).filter(c => c.dropped).sort((a, b) => b.dropped - a.dropped);
/** Deletes a case. It and its evidence stay in the bin for 30 days. */
export const dropCase = async id => {
  const c = live(id);
  if (c) {
    await flush(); // the last changes go into the bin with it
    gone.add(c); // lookups still running for it stop, and nothing writes it again
    waiting.delete(c);
    held.delete(id);
    await writing;
  }
  try {
    await idb.change('cases', id, now => now && { ...now, dropped: Date.now(), rev: (now.rev || 0) + 1 });
  } catch (e) {
    if (c) gone.delete(c); // it is still there, so what is changed in it from now on must be saved as before
    throw e;
  }
  dropDraft(id, 'all');
  tell({ dropped: id });
  emit('dropped');
  if (M.c === c) swap(blank());
};
const without = ({ ...c }) => {
  delete c.dropped;
  return c;
};
/** Puts a deleted case back on the list. */
export const undropCase = async id => {
  await idb.change('cases', id, now => now && { ...without(now), rev: (now.rev || 0) + 1 });
  tell({ saved: id });
  emit('cases');
};
/** Removes a deleted case and its evidence for good. */
export const eraseCase = async id => {
  const c = await idb.get('cases', id);
  if (c && !c.dropped) return;
  for (const f of await idb.list()) if (f.case === id) await idb.del('files', f.id);
  await idb.del('cases', id);
  emit('cases');
};
const emptyBin = async () => {
  for (const c of await dropped()) if (Date.now() - c.dropped > KEEP) await eraseCase(c.id);
};
/** Whether two saved copies of a case hold the same, whatever order it was written in and by whichever version. */
export const alike = (a, b) => {
  const [x, y] = [a, b].map(o => gist(without(tidy({ ...blank(), ...copyOf(o) }))));
  return same(x, y);
};
/**
 * A case from a file does not ask outside sources about anything until somebody here says yes: whoever made the file may want to
 * see when it is opened. was: the copy of it that is here already. What was allowed there stays allowed.
 */
function quiet(c, was) {
  if (!c.auto || (was?.auto && c.targets.every(t => was.targets?.includes(t) && sameThing(t, was, c)))) return c;
  return Object.assign(c, { auto: false, asks: c.targets.length > 0 });
}
const sameThing = (id, a, b) => {
  const [x, y] = [a, b].map(c => c.nodes.find(n => n.id === id));
  return !!x && !!y && x.kind === y.kind && x.label === y.label;
};
/**
 * Whoever made a file chose which source stands behind everything in it and how sure it is. So the case keeps that it came from
 * there, and nothing in it is from a time that has not come yet.
 */
function cameFrom(c, name) {
  const t = Date.now(),
    past = (o, k) => o[k] > t && (o[k] = t);
  c.from = { t, name: str(name, 200) };
  for (const l of [c.nodes, c.edges, c.qa, c.log]) for (const x of l) for (const k of ['at', 't', 'seen', 'checked']) past(x, k);
  for (const n of c.nodes) for (const k of Object.keys(n.done || {})) n.done[k] = Math.min(+n.done[k] || 0, t);
  return c;
}
/** Whether a source was asked about this item here since its case was opened from a file. */
export const askedHere = (n, c = C()) => !c.from || n.at > c.from.t || Object.values(n.done || {}).some(t => t > c.from.t);
/**
 * Where a case came from that was not made here: { t, name, all: how many of its items a source is named for, asked: for how many of
 * these a source was asked again here }. null when it was made here, or when everything was asked again.
 */
export function origin(c = C()) {
  if (!c.from) return null;
  const all = c.nodes.filter(n => n.at <= c.from.t && sources(n).some(s => s !== 'You')),
    asked = all.filter(n => askedHere(n, c)).length;
  return asked && asked === all.length ? null : { ...c.from, all: all.length, asked };
}
/** Words behind the sources of an item that a file brought along. One question asked here does not vouch for the other sources. */
export const onlyTold = (n, c = C()) =>
  !c.from || n.at > c.from.t || !sources(n).some(s => s !== 'You')
    ? ''
    : askedHere(n, c)
      ? ', some of it only as the file says that this case came from'
      : ', as the file says that this case came from';
/** A number for a case that no other one has, also not in the bin: whatever is stored under a number takes the place of what was there. */
async function freeCode() {
  for (;;) {
    const id = code();
    if (!live(id) && !(await idb.get('cases', id))) return id;
  }
}
/** The fingerprints of all files that a case points to. */
export const shasIn = c => new Set([...c.nodes, ...c.edges].flatMap(x => (x.files || []).map(f => f.sha)));
/**
 * Gives a case its own copies of files that lie at another one. only: the fingerprints of those that are wanted, or nothing for all of
 * them. Gives the names of the files that found no room. whole: all or none, so then it ends with an error and leaves nothing behind.
 */
export async function copyFiles(from, to, { only, whole = false } = {}) {
  const l = await idb.list(),
    have = new Set(l.filter(f => f.case === to).map(f => f.sha + f.name)),
    made = [],
    lost = [];
  for (const { id, name } of l.filter(f => f.case === from && (!only || only.has(f.sha)) && !have.has(f.sha + f.name))) {
    let f;
    try {
      f = await idb.get('files', id);
    } catch (e) {
      if (e.name === 'Locked') throw e;
    }
    if (!f) continue; // damaged, or deleted in another tab: there is nothing to copy
    const own = crypto.randomUUID();
    try {
      await idb.put('files', { ...f, id: own, case: to });
      made.push(own);
    } catch (e) {
      if (!whole) {
        lost.push(name);
        continue;
      }
      for (const x of made) await idb.del('files', x).catch(() => {});
      throw e;
    }
  }
  emit('files');
  return lost;
}
/**
 * Stores a case from a file without opening it. file: the name of that file. how: 'new' (there is none with its number, or it gets a number of its own) or
 * 'instead' (it takes the place of the one here, which goes into the bin with copies of its evidence; when there is no room for them,
 * nothing is replaced). Gives the number it ends up with.
 */
export async function putCase(o, how = 'new', file) {
  if (!Array.isArray(o?.nodes) || !Array.isArray(o?.edges)) throw new Error('This file is not a saved investigation.');
  await flush();
  const c = tidy({ ...blank(), ...copyOf(o) }),
    here = await idb.get('cases', c.id),
    plain = without(quiet(file == null ? c : cameFrom(c, file), here));
  if (here && how === 'instead') {
    const old = await freeCode();
    try {
      await idb.put('cases', {
        ...here,
        id: old,
        name: `${here.name || here.id} (as it was before a file was opened)`,
        dropped: Date.now(),
      });
      await copyFiles(here.id, old, { whole: true });
    } catch (e) {
      await idb.del('cases', old).catch(() => {});
      throw new Error(
        `The one that is here could not go into the bin with its evidence, so it was not replaced. ${saveError(e)}`,
        { cause: e },
      );
    }
    await idb.put('cases', { ...plain, saved: Date.now(), rev: (here.rev || 0) + 1 });
    const l = live(c.id);
    if (l) {
      held.delete(c.id);
      if (l === M.c) swap(take(await idb.get('cases', c.id)));
    }
  } else {
    if (here) plain.id = await freeCode();
    await idb.put('cases', { ...plain, saved: Date.now(), rev: 1 });
  }
  put('watch.next', 0); // it may have checks that are due (js/inv/watch.js)
  tell({ saved: plain.id });
  emit('cases');
  return plain.id;
}
/** Opens a case from a file with this name, as a new one if a case with its number is already here. Files that came with it get the number it ends up with. */
export async function load(o, file) {
  if (!Array.isArray(o?.nodes) || !Array.isArray(o?.edges)) throw new Error('This file is not a saved investigation.');
  if (!(await letGo())) return false;
  const c = quiet(tidy({ ...blank(), ...copyOf(o) }));
  if (file != null) cameFrom(c, file);
  for (const k of ['rev', 'saved', 'dropped']) delete c[k];
  if (live(c.id) || (await idb.get('cases', c.id))) c.id = await freeCode();
  seen.set(c, { rev: 0, base: copyOf(c) }); // it is as old as it says, until something in it changes
  swap(c);
  touch();
  return true;
}
let ready;
/** Brings back the case that was open last. Asks for the passphrase first if cases are locked. */
export const start = async () => {
  await casesOpen();
  return (ready ||= begin());
};
const begin = () =>
  (async () => {
    const id = last();
    for (const d of drafts()) {
      // the page was closed before these changes reached the database
      const now = await idb.get('cases', d.c.id).catch(() => null),
        newer = now && (now.rev || 0) !== d.rev,
        late = d.at > (now?.saved || now?.updated || 0), // without the base only the time can say whether they were stored already
        mixed = !newer ? d.c : plainObj(d.base) ? combine(d.base, d.c, now) : late ? combine(null, d.c, now) : null;
      if (!mixed || (newer && same(mixed, now))) {
        dropDraft(d.c.id, d.by);
        continue;
      }
      const c = tidy({ ...blank(), ...copyOf(mixed) });
      if (now) seen.set(c, { rev: now.rev || 0, base: now });
      waiting.add(c);
      if (await flush()) dropDraft(d.c.id, d.by);
    }
    if (id) await open(id).catch(() => {});
    setTimeout(() => emptyBin().catch(() => {}), 8000);
  })().catch(e => {
    // never let one bad record stop the whole section
    console.error(e);
    swap(blank());
  });
