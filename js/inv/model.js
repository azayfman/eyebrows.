import { idb, get as pref, put, persist, saveError } from '../core/store.js';
// One case = one graph plus its notes. Saved in this browser (IndexedDB) after every change.
export const KINDS = {
  person: ['Person', '#ffb08c', 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21c0-5 3.5-7 8-7s8 2 8 7z'],
  org: [
    'Organisation',
    '#8fb8ff',
    'M4 21V5l8-3v19zM13 9h7v12h-7zM6.5 7h2v2h-2zM6.5 11h2v2h-2zM6.5 15h2v2h-2zM15.5 12h2v2h-2zM15.5 16h2v2h-2z',
  ],
  domain: ['Website', '#57e0a5', 'M12 2a10 10 0 1 0 .01 0zM12 4c2 2 3 5 3 8s-1 6-3 8c-2-2-3-5-3-8s1-6 3-8zM4 11h16v2H4z'],
  ip: ['Address', '#7fd4ff', 'M3 4h18v7H3zM3 13h18v7H3zM6 6.5h3v2H6zM6 15.5h3v2H6z'],
  asn: ['Network', '#6fa8ff', 'M12 2l3 3-3 3-3-3zM5 14l3 3-3 3-3-3zM19 14l3 3-3 3-3-3zM11 8h2v5h5v2H6v-2h5z'],
  url: ['Page', '#9be8c6', 'M5 2h10l4 4v16H5zM8 9h8v2H8zM8 13h8v2H8zM8 17h5v2H8z'],
  email: ['Email', '#ffd873', 'M2 5h20l-10 8zM2 7.5l10 8 10-8V19H2z'],
  username: [
    'Username',
    '#ff9ecb',
    'M12 3a9 9 0 1 0 5 16.5l-1.2-1.7A7 7 0 1 1 19 12c0 2-2.5 2-2.5 0V8h-2v.8a4.2 4.2 0 1 0 .5 5.8C17 17 21 15.5 21 12a9 9 0 0 0-9-9zm0 6.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z',
  ],
  account: [
    'Account',
    '#f27ab8',
    'M3 4h18v16H3zM8 8a2.2 2.2 0 1 1 0 4.4A2.2 2.2 0 0 1 8 8zM4.5 17c0-2.5 1.5-3.5 3.5-3.5s3.5 1 3.5 3.5zM14 9h5v1.8h-5zM14 13h5v1.8h-5z',
  ],
  phone: ['Phone', '#ffe08a', 'M6 2h4l2 6-3 2c1 2.5 2.5 4 5 5l2-3 6 2v4c0 2-2 4-4 4C10 22 2 14 2 6c0-2 2-4 4-4z'],
  place: [
    'Place',
    '#ff8f6b',
    'M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zm0 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  ],
  country: ['Country', '#e7a06b', 'M5 2h2v20H5zM8 3h12l-3 5 3 5H8z'],
  aircraft: ['Aircraft', '#b9d1ff', 'M12 1l2 7 8 5v2l-8-2-1 5 3 2v2l-4-1-4 1v-2l3-2-1-5-8 2v-2l8-5z'],
  vessel: ['Ship', '#7cc7d8', 'M11 2h2v4h5v6l4 1-3 7H5l-3-7 4-1V6h5zM8 8v3l4-1 4 1V8z'],
  vehicle: [
    'Vehicle',
    '#c9c2b2',
    'M6 6h12l2 6v7h-3v-2H7v2H4v-7zM7.5 8l-1 4h11l-1-4zM7 14.5a1 1 0 1 0 .01 0zM17 14.5a1 1 0 1 0 .01 0z',
  ],
  crypto: ['Wallet', '#f0b541', 'M3 6h15v3h3v10H3zM15 12v4h6v-4z'],
  hash: ['File', '#c4b3ff', 'M6 2h8l5 5v15H6zM13 3.5V8h4.5z'],
  cve: ['Weakness', '#ff7a7a', 'M12 2l10 19H2zM11 9v6h2V9zM11 16.5v2h2v-2z'],
  malware: [
    'Malware',
    '#ff5d6e',
    'M8 5a4 4 0 0 1 8 0l1 3 4-2v2l-4 3v2h4v2h-4l4 3v2l-4-2a5 5 0 0 1-10 0l-4 2v-2l4-3H3v-2h4v-2L3 8V6l4 2z',
  ],
  event: ['Event', '#d6a3ff', 'M4 4h3V2h2v2h6V2h2v2h3v17H4zM6 9v10h12V9zM8 11h4v4H8z'],
  document: ['Document', '#d9d2c0', 'M5 2h10l4 4v16H5zM8 8h8v2H8zM8 12h8v2H8z'],
  list: ['Watch list', '#ff8c5a', 'M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5zM11 7v7h2V7zM11 15.5v2h2v-2z'],
  topic: ['Topic', '#a7b4cf', 'M3 4h18v12H10l-5 5v-5H3z'],
  note: ['Note', '#e9e4d8', 'M4 3h16v12l-6 6H4zM7 7h10v2H7zM7 11h7v2H7z'],
};
export const kindName = k => KINDS[k]?.[0] || 'Item';
const TLD = /^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]+)$/i;
export function guess(s) {
  s = s.trim();
  if (!s) return 'topic';
  if (/^https?:\/\//i.test(s)) return 'url';
  if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s)) return 'email';
  if (/^@[\w.-]{2,40}$/.test(s)) return 'username';
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every(n => n < 256)) return 'ip';
  if (/^[0-9a-f:]{6,39}$/i.test(s) && (s.match(/:/g) || []).length > 1) return 'ip';
  if (/^AS\d{1,10}$/i.test(s)) return 'asn';
  if (/^CVE-\d{4}-\d{4,}$/i.test(s)) return 'cve';
  if (/^(0x[0-9a-f]{40}|bc1[a-z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/i.test(s)) return 'crypto';
  if (/^([0-9a-f]{32}|[0-9a-f]{40}|[0-9a-f]{64})$/i.test(s)) return 'hash';
  if (/^IMO\s?\d{7}$/i.test(s) || /^MMSI\s?\d{9}$/i.test(s)) return 'vessel';
  if (/^-?\d{1,2}\.\d{2,}\s*[,; ]\s*-?\d{1,3}\.\d{2,}$/.test(s) || /\d+°/.test(s)) return 'place';
  if (/^\+\d[\d\s().-]{6,18}$/.test(s)) return 'phone';
  if (/^(N\d{1,5}[A-Z]{0,2}|[A-Z]{1,2}-[A-Z0-9]{3,5})$/.test(s)) return 'aircraft';
  if (TLD.test(s)) return 'domain';
  if (
    /\b(inc|llc|ltd|limited|corp|corporation|company|gmbh|ag|plc|s\.?a\.?|bv|technologies|bank|group|university|ministry|department|agency|foundation|holdings)\b\.?/i.test(
      s,
    )
  )
    return 'org';
  if (/^[a-z0-9_.-]{3,30}$/.test(s) && !s.includes(' ') && /[\d_]/.test(s)) return 'username';
  if (/^\p{Lu}[\p{L}'’.-]+(\s\p{Lu}[\p{L}'’.-]*){1,3}$/u.test(s)) return 'person';
  return /\s/.test(s) || s.length < 3 ? 'topic' : 'org';
}
export const clean = (k, s) => {
  s = String(s).trim();
  if (k === 'domain')
    return s
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/[/?#].*$/, '')
      .replace(/^\*\./, '')
      .replace(/\.$/, '');
  if (k === 'username') return s.replace(/^@/, '');
  if (k === 'email') return s.toLowerCase();
  if (k === 'asn' || k === 'cve') return s.toUpperCase();
  return s;
};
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
  posts: [],
});

export const bus = new EventTarget();
const emit = t => bus.dispatchEvent(new Event(t));
export const M = { c: blank(), sel: new Set() };
let undo = [],
  redo = [];
const snap = () => JSON.stringify({ nodes: M.c.nodes, edges: M.c.edges });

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
let dirty = false,
  timer,
  writing = Promise.resolve(true);
export const state = { ok: true, error: '' };
const empty = c =>
  !c.nodes.length && !c.name && !c.objective && !c.summary && !c.log.length && !c.qa.length && !c.targets.length && !known(c).rev;
/** Puts a combined copy on screen, keeping anything typed since it was made. */
function adopt(c, from, to) {
  Object.assign(c, combine(from, copyOf(c), to));
  tidy(c);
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
    if (M.c === c) {
      dirty = true;
      clearTimeout(timer);
      timer = setTimeout(flush, 15000);
    }
    emit('unsaved');
    return false;
  }
}
/** Writes waiting changes now. Resolves to whether they are stored. */
export function flush() {
  clearTimeout(timer);
  if (!dirty) return writing;
  dirty = false;
  const c = M.c;
  if (empty(c)) return writing;
  const mine = copyOf(c);
  return (writing = writing.then(() => write(c, mine)));
}
const save = () => {
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(flush, 500);
};
/* A page that is being closed cannot wait for the database, so the newest state is also kept as a draft. */
const DRAFT = 'draft';
const dropDraft = id => {
  if (pref(DRAFT)?.c?.id === id) put(DRAFT, undefined);
};
const leave = () => {
  if (!dirty || empty(M.c)) return;
  const was = known(M.c);
  put(DRAFT, { at: Date.now(), rev: was.rev, c: M.c }) || put(DRAFT, undefined);
  flush();
};
addEventListener('pagehide', leave);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && leave());
tabsLink?.addEventListener('message', async ({ data: m }) => {
  if (m.from === PAGE) return;
  if (m.saved) {
    emit('cases');
    const c = M.c;
    if (m.saved !== c.id || m.rev <= known(c).rev || dirty) return; // a tab with changes of its own combines when it saves
    const now = await idb.get('cases', c.id).catch(() => null);
    if (!now || M.c !== c || dirty || now.rev <= known(c).rev) return;
    seen.set(c, { rev: now.rev, base: copyOf(now) });
    adopt(c, copyOf(c), now);
  }
  if (m.dropped) {
    if (m.dropped === M.c.id) {
      dirty = false;
      swap(blank());
      emit('gone');
    }
    emit('cases');
  }
});
export const touch = () => {
  save();
  emit('case');
};
export const changed = () => {
  save();
  emit('graph');
};
export function step() {
  undo.push(snap());
  if (undo.length > 60) undo.shift();
  redo = [];
}
const apply = s => {
  const o = JSON.parse(s);
  M.c.nodes = o.nodes;
  M.c.edges = o.edges;
  M.sel = new Set([...M.sel].filter(i => o.nodes.some(n => n.id === i)));
  changed();
  emit('sel');
};
export const back = () => {
    if (undo.length) {
      redo.push(snap());
      apply(undo.pop());
    }
  },
  forth = () => {
    if (redo.length) {
      undo.push(snap());
      apply(redo.pop());
    }
  },
  canUndo = () => undo.length > 0,
  canRedo = () => redo.length > 0;
export const node = id => M.c.nodes.find(n => n.id === id);
export const find = (kind, label) => {
  const l = clean(kind, label).toLowerCase();
  return M.c.nodes.find(n => n.kind === kind && n.label.toLowerCase() === l);
};
/** Adds or updates one item. from = { node, rel, maybe, back } links it to an existing one. */
export function add(kind, label, { facts, url, note, by = 'You', lat, lon, color } = {}, from) {
  if (!KINDS[kind]) kind = 'topic';
  label = clean(kind, label).slice(0, 300);
  if (!label) return null;
  let n = find(kind, label),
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
    M.c.nodes.push(n);
  }
  if (facts)
    for (const [k, v] of Object.entries(facts))
      if (v != null && v !== '') n.facts[k] = typeof v === 'object' ? JSON.stringify(v) : v;
  if (url && !n.url) n.url = url;
  if (note) n.note = n.note ? (n.note.includes(note) ? n.note : n.note + '\n' + note) : note;
  if (lat != null) {
    n.lat = +lat;
    n.lon = +lon;
  }
  if (color) n.color = color;
  if (from?.node && from.node.id !== n.id)
    connect(from.back ? n : from.node, from.back ? from.node : n, from.rel, { maybe: from.maybe, by });
  n.fresh = fresh;
  return n;
}
export function connect(a, b, label = 'linked to', { maybe = false, by = 'You' } = {}) {
  const e = M.c.edges.find(e => e.a === a.id && e.b === b.id && e.label === label);
  if (e) {
    if (!maybe) e.maybe = false;
    return e;
  }
  const x = { id: uid(), a: a.id, b: b.id, label, maybe, by, at: Date.now() };
  M.c.edges.push(x);
  return x;
}
export function remove(ids) {
  step();
  const s = new Set(ids);
  M.c.nodes = M.c.nodes.filter(n => !s.has(n.id));
  M.c.edges = M.c.edges.filter(e => !s.has(e.a) && !s.has(e.b));
  M.c.targets = M.c.targets.filter(t => !s.has(t));
  ids.forEach(i => M.sel.delete(i));
  changed();
  emit('sel');
}
export function merge(ids) {
  const [k, ...r] = ids,
    n = node(k);
  step();
  for (const id of r) {
    const o = node(id);
    for (const e of M.c.edges) {
      if (e.a === id) e.a = k;
      if (e.b === id) e.b = k;
    }
    n.facts = { ...o.facts, ...n.facts, ['Also known as' + (n.facts['Also known as'] ? ' ' + o.id : '')]: o.label };
    if (o.note) n.note = [n.note, o.note].filter(Boolean).join('\n');
  }
  M.c.nodes = M.c.nodes.filter(x => !r.includes(x.id));
  const seen = new Set();
  M.c.edges = M.c.edges.filter(e => {
    const q = e.a + e.b + e.label;
    if (e.a === e.b || seen.has(q)) return false;
    seen.add(q);
    return true;
  });
  pick([k]);
  changed();
}
export const linked = id => {
  const o = new Set();
  for (const e of M.c.edges) {
    if (e.a === id) o.add(e.b);
    if (e.b === id) o.add(e.a);
  }
  return o;
};
export function pick(ids) {
  M.sel = new Set(ids);
  emit('sel');
}
export function log(text, bad) {
  M.c.log.push({ t: Date.now(), text, bad: !!bad });
  if (M.c.log.length > 600) M.c.log.splice(0, 100);
  save();
  emit('log');
}
/* ---- reading a case that may be damaged ---- */
const str = (x, max = 20000) => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '').slice(0, max);
const time = x => (Number.isFinite(+x) && x !== null && x !== '' ? +x : Date.now());
const list = x => (Array.isArray(x) ? x.filter(plainObj) : []);
const web = u => (/^(https?:|mailto:)/i.test(str(u)) ? str(u, 4000) : '');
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
    e.maybe = !!e.maybe;
    e.by = str(e.by, 200) || 'You';
    e.at = time(e.at);
    return true;
  });
  c.log = list(c.log)
    .map(x => ({ ...x, t: time(x.t), text: str(x.text), bad: !!x.bad }))
    .filter(x => x.text)
    .sort((a, b) => a.t - b.t);
  c.qa = list(c.qa)
    .map(x => ({ ...x, q: str(x.q), a: str(x.a, 200000), t: time(x.t) }))
    .filter(x => x.q || x.a)
    .sort((a, b) => b.t - a.t);
  c.targets = [...new Set(Array.isArray(c.targets) ? c.targets : [])].filter(t => ids.has(t));
  for (const k of ['name', 'objective', 'summary']) c[k] = str(c[k], 100000);
  c.status = str(c.status, 60) || 'Open';
  c.created = time(c.created);
  c.updated = time(c.updated);
  c.auto = !!c.auto;
  if (!/^[\w-]{3,60}$/.test(str(c.id))) c.id = code();
  return c;
}
const swap = (c, stored) => {
  M.c = tidy({ ...blank(), ...c });
  if (stored) seen.set(M.c, { rev: stored.rev || 0, base: stored });
  M.sel = new Set();
  undo = [];
  redo = [];
  remember(M.c.id);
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
  const c = await idb.get('cases', id);
  dirty = false;
  if (c) swap(copyOf(c), c);
  return !!c;
};
export const fresh = async () => {
  if (!(await letGo())) return false;
  dirty = false;
  swap(blank());
  return true;
};
export const cases = async () => (await idb.all('cases').catch(() => [])).sort((a, b) => (b.updated || 0) - (a.updated || 0));
export const dropCase = async id => {
  if (M.c.id === id) {
    dirty = false;
    clearTimeout(timer);
    await writing;
  }
  for (const f of await idb.all('files')) if (f.case === id) await idb.del('files', f.id);
  await idb.del('cases', id);
  dropDraft(id);
  tell({ dropped: id });
  if (M.c.id === id) {
    dirty = false;
    swap(blank());
  }
};
export async function load(o) {
  if (!Array.isArray(o?.nodes) || !Array.isArray(o?.edges)) throw new Error('This file is not a saved investigation.');
  if (!(await letGo())) return false;
  const c = tidy({ ...blank(), ...copyOf(o) });
  delete c.rev;
  if (await idb.get('cases', c.id)) c.id = code();
  swap(c);
  touch();
  return true;
}
let ready;
export const start = () =>
  (ready ||= (async () => {
    const d = pref(DRAFT);
    if (plainObj(d?.c) && d.c.id) {
      // the page was closed before its last changes reached the database
      const now = await idb.get('cases', d.c.id).catch(() => null),
        mixed = now && (now.rev || 0) !== d.rev ? (d.at > (now.updated || 0) ? combine(null, d.c, now) : null) : d.c;
      if (mixed) {
        swap(copyOf(mixed), now);
        save();
        await flush();
        return;
      }
      put(DRAFT, undefined);
    }
    const id = last();
    if (id) await open(id).catch(() => {});
  })().catch(e => {
    // never let one bad record stop the whole section
    console.error(e);
    swap(blank());
  }));
