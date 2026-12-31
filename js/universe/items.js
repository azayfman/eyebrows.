// Everything that can be named, found and flown to. See docs/universe.md for the fields of an item.
import { fold } from '../core/dom.js';

export function registry() {
  const byId = new Map(),
    sources = [], // for catalogues that are too large to hold as objects
    kinds = new Map(); // kind -> { name, order }
  let index = null;
  const R = {
    /** Names a kind for lists: kind('planet', 'Planets', 10). A lower order comes first. */
    kind: (id, name, order = 100) => kinds.set(id, { name, order }),
    kinds: () => [...kinds].sort((a, b) => a[1].order - b[1].order).map(([id, k]) => ({ id, name: k.name, n: R.count(id) })),
    add(list) {
      for (const x of Array.isArray(list) ? list : [list]) byId.set(x.id, x);
      index = null;
      R.changed?.();
    },
    remove(ids) {
      for (const id of ids) byId.delete(id);
      index = null;
    },
    /**
     * A large catalogue: { find(id) -> item or null, search(words, n) -> items, kinds: { kind: count }, list(kind, from, n) -> items }.
     * Every part may return a promise, except find.
     */
    source(s) {
      sources.push(s);
      R.changed?.();
    },
    find(id) {
      if (!id) return null;
      if (byId.has(id)) return byId.get(id);
      for (const s of sources) {
        const x = s.find?.(id);
        if (x) return x;
      }
      return null;
    },
    count(kind) {
      let n = 0;
      for (const x of byId.values()) if (x.kind === kind) n++;
      for (const s of sources) n += s.kinds?.[kind] || 0;
      return n;
    },
    /** Most important first. */
    async list(kind, from = 0, n = 100) {
      const own = [...byId.values()]
          .filter(x => x.kind === kind)
          .sort((a, b) => (b.rank || 0) - (a.rank || 0) || (a.name < b.name ? -1 : 1)),
        out = own.slice(from, from + n);
      let skip = Math.max(0, from - own.length);
      for (const s of sources) {
        if (out.length >= n) break;
        const has = s.kinds?.[kind] || 0;
        if (!has) continue;
        if (skip >= has) skip -= has;
        else {
          out.push(...(await s.list(kind, skip, n - out.length)));
          skip = 0;
        }
      }
      return out;
    },
    /** Best matches for typed words: exact names first, then names that start with them, then the rest by rank. */
    async search(words, n = 30) {
      const q = fold(words).trim();
      if (!q) return [];
      index ??= [...byId.values()].map(x => [x, [x.name, ...(x.also || [])].map(t => fold(t))]);
      const parts = q.split(/\s+/),
        got = [];
      for (const [x, names] of index) {
        let s = 0;
        for (const t of names)
          s = Math.max(s, t === q ? 4 : t.startsWith(q) ? 3 : t.includes(' ' + q) ? 2 : parts.every(w => t.includes(w)) ? 1 : 0);
        if (s) got.push([s * 1000 + (x.rank || 0), x]);
      }
      for (const s of sources)
        for (const x of (await s.search?.(q, n)) || []) {
          const t = [x.name, ...(x.also || [])].map(y => fold(y));
          got.push([(t.includes(q) ? 4 : t.some(y => y.startsWith(q)) ? 3 : 1) * 1000 + (x.rank || 0), x]);
        }
      const seen = new Set();
      return got
        .sort((a, b) => b[0] - a[0])
        .map(g => g[1])
        .filter(x => !seen.has(x.id) && seen.add(x.id))
        .slice(0, n);
    },
    all: () => byId.values(),
  };
  return R;
}
