import { idb, get as pref, put } from '../core/store.js';
import { debounce } from '../core/dom.js';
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
let sent = false;
const save = debounce(async () => {
  const c = M.c;
  if (!c.nodes.length && !c.name && !c.objective && !c.log.length && !sent) return;
  sent = true;
  c.updated = Date.now();
  try {
    await idb.put('cases', JSON.parse(JSON.stringify(c)));
    put('case', c.id);
    emit('saved');
  } catch {
    emit('unsaved');
  }
}, 500);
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
const swap = c => {
  M.c = { ...blank(), ...c };
  M.sel = new Set();
  undo = [];
  redo = [];
  put('case', M.c.id);
  for (const t of ['graph', 'sel', 'log', 'case', 'open']) emit(t);
};
export const open = async id => {
  const c = await idb.get('cases', id);
  if (c) swap(c);
  return !!c;
};
export const fresh = () => {
  sent = false;
  swap(blank());
};
export const cases = async () => (await idb.all('cases').catch(() => [])).sort((a, b) => b.updated - a.updated);
export const dropCase = async id => {
  await idb.del('cases', id);
  for (const f of await idb.all('files')) if (f.case === id) await idb.del('files', f.id);
  if (M.c.id === id) fresh();
};
export async function load(o) {
  if (!Array.isArray(o?.nodes) || !Array.isArray(o?.edges)) throw new Error('This file is not a saved investigation.');
  const c = {
      ...blank(),
      ...o,
      nodes: o.nodes
        .filter(n => n && KINDS[n.kind] && typeof n.label === 'string')
        .map(n => ({ facts: {}, ...n, x: +n.x || 0, y: +n.y || 0 })),
    },
    ids = new Set(c.nodes.map(n => n.id));
  c.edges = o.edges.filter(e => ids.has(e.a) && ids.has(e.b));
  if (await idb.get('cases', c.id)) c.id = code();
  sent = true;
  swap(c);
  touch();
}
let ready;
export const start = () =>
  (ready ||= (async () => {
    const id = pref('case');
    if (id) await open(id).catch(() => {});
  })());
