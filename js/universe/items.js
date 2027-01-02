// Everything that can be named, found and flown to. See docs/universe.md for the fields of an item.
import { fold } from '../core/dom.js';
import { EVERYDAY, WHY, apart, asNumber, joined, maybe, query, rate, slips, without } from './names.js';

const BARE = /^(asteroid |planet |no\.? |number )?[\d,]+$/; // a number without a catalogue
/* The kinds of what goes round the Sun with a number of its own. */
const ROCKS = new Set(['asteroid', 'neo', 'trojan', 'centaur', 'tno', 'dwarf']);

export function registry() {
  const byId = new Map(),
    sources = [], // for catalogues that are too large to hold as objects
    later = [], // and those that are only fetched when somebody looks for something: { get, kinds, job }
    kinds = new Map(), // kind -> { name, order }
    lists = new Map(), // kind -> how far its list has been made, see list()
    pools = new Map(), // source -> all names of each of its things as one string
    own = new WeakMap(); // the same for single items
  /** All names of an item. An id like "NGC4151" or "M31" is a name too, "star:11767" is not. */
  const namesOf = x => apart([x.name, ...(x.also || []), ...(/^[a-z][^:]*$/i.test(x.id) ? [x.id] : [])]);
  let last = 0;
  const soon = kind => later.some(l => l.kinds.includes(kind));
  /** Lets a picture be drawn when this has gone on for a while. */
  const breath = (ms = 10) => {
    if (performance.now() - last < ms) return null;
    return new Promise(r => setTimeout(r, 0)).then(() => (last = performance.now()));
  };
  /** What a source holds, ready for the search. Made once, in small steps. */
  function pool(s) {
    if (!pools.has(s))
      pools.set(
        s,
        (async () => {
          const all = new Array(s.named.n);
          last = performance.now();
          for (let i = 0; i < all.length; i++) {
            if (i % 200 === 0) await breath();
            all[i] = joined(apart(s.named.of(i)));
          }
          return all;
        })(),
      );
    return pools.get(s);
  }
  /**
   * How well names fit what has been typed, with how well known the thing is: [points, the name that fitted, points of the name alone].
   * star: it may be a star.
   */
  function fit(q, names, rank, { begin, star } = {}) {
    let best = 0,
      by,
      more; // from another way to read the words
    const well = rank;
    names.forEach((t, i) => {
      let r = rate(q, t);
      if (begin && r !== 20 && r < 40) return;
      // The whole name of something small, or a second name, does not beat what everybody means. But a second name that only says more than
      // the first is as good: "Puebla, Mexico" is the city called Puebla, and not the small place that needs its country to be told apart.
      // And two words or more that are a whole name beat all that only looks like it: "EP Eridani" is not Epsilon Eridani
      const second = i && !t.startsWith(names[0] + ', ');
      if (r >= 100 && r < 200 && (second || rank < 25)) r -= second || q.parts.length < 2 ? 40 : 8;
      if (r > best) ((best = r), (by = t));
    });
    // Another number that begins with this one. Of bare numbers it stands below everything that fits: 5000 is not Quaoar (50000). In a
    // catalogue it stands below what is called exactly so, but above small things that only begin alike: M3 offers M31 before M 3-19
    if (best === 5 || best === 1) rank = BARE.test(q.raw) ? rank / 20 : Math.min(rank, 50 + (rank - 50) / 12);
    // "b Pictoris" is rather Beta Pictoris than its planet, Beta Pictoris b, that has these two words as well
    if (best === 10 && q.other.length) rank /= 10;
    const all = best && [best + rank, by, best];
    // "o Ceti" is Mira, unless something is called o Ceti itself: that comes first, however little known
    if (best < 60 && !begin)
      for (const o of q.other.filter(o => star || !o.star))
        for (const t of names) {
          const r = rate(o, o.number ? t : t.replace(/[¹²³]/g, '')), // Albireo is Beta¹ Cygni
            points = r >= 100 ? o.points + (well * o.known) / 100 : (r === 20 || r === 40 ? 19 : -99) + well / 25;
          // such a name counts as a whole one too, or the page would put its guesses ("Did you mean?") above it
          if (points > (more || all || [0])[0]) more = [points, t, r >= 100 ? 60 : 0];
        }
    return more || all || null;
  }
  const R = {
    /** Names a kind for lists: kind('planet', 'Planets', 10). A lower order comes first. */
    kind: (id, name, order = 100) => kinds.set(id, { name, order }),
    /** n: how many there are. soon: nobody knows how many yet, because their list is only fetched when it is opened, see later(). */
    kinds: () =>
      [...kinds]
        .sort((a, b) => a[1].order - b[1].order)
        .map(([id, k]) => ({ id, name: k.name, n: R.count(id), ...(soon(id) && { soon: true }) })),
    /**
     * An id belongs to one thing in the whole universe. The same thing may come again and takes the place of the old one. Another one
     * with an id that is taken stays out, or a moon would be gone because a supercluster is called like it: see doubles.
     */
    add(list) {
      for (const x of Array.isArray(list) ? list : [list]) {
        const was = byId.get(x.id);
        if (was && (was.name !== x.name || was.kind !== x.kind)) {
          R.doubles.push([x.id, was.name, x.name]);
          console.warn(`universe: "${x.id}" is the id of ${was.name}, so ${x.name} needs one of its own`);
        } else byId.set(x.id, x);
      }
      R.changed?.();
    },
    /** Things that stayed out because their id was taken: [id, who has it, who wanted it]. There should be none, tests look. */
    doubles: [],
    remove(ids) {
      for (const id of ids) byId.delete(id);
    },
    /**
     * A large catalogue: { find(id) -> item or null, kinds: { kind: count }, list(kind, from, n) -> items, named, search }. A count
     * that changes may be a function.
     * named: { n, of(i) -> names of thing i, the main one first, rank(i), item(i) } is all that the search needs. search(words, n) -> items
     * begin: names count only from their beginning. search
     * is only for what has no name in named, such as things that are looked up by a number. Instead of an item it may give [item, the name
     * that fits, how well known the thing is by that name]. list and search may return a promise.
     */
    source(s) {
      sources.push(s);
      R.changed?.();
    },
    sources: () => sources,
    /** A source whose file is only fetched when somebody opens the search or a list of these kinds: get() -> promise of a source. */
    later: (get, kinds = []) => later.push({ get, kinds }),
    /** Fetches those, or only the ones with a kind. true when there is something new. */
    async fetchLater(kind) {
      const mine = later.filter(l => !kind || l.kinds.includes(kind)),
        due = mine.filter(l => !l.job);
      for (const l of due) {
        l.failed = false;
        l.job = l.get().then(
          s => {
            later.splice(later.indexOf(l), 1);
            R.source(s);
          },
          e => {
            console.warn('universe search', e);
            l.failed = true;
            l.job = null; // the next search tries again
          },
        );
      }
      await Promise.all(mine.map(l => l.job));
      return due.length > 0;
    },
    /** The names of the kinds whose file was asked for and did not come. */
    missing: () => later.filter(l => l.failed).flatMap(l => l.kinds.map(k => kinds.get(k)?.name || k)),
    /** So many catalogues are on their way although their layer is there already. */
    coming: 0,
    /** Says so for one of them. done: when it is over, however it ends. Resolves then too. */
    async expect(done) {
      R.coming++;
      try {
        await done;
      } finally {
        R.coming--;
      }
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
      for (const { kinds: k } of sources) n += (typeof k?.[kind] === 'function' ? k[kind]() : k?.[kind]) || 0;
      return n;
    },
    /**
     * Most important first, through the single items and all catalogues. Each catalogue gives its own part in its own order; the next
     * one is always the best known of those that stand first. From the beginning the list is made anew. It fails when a file that it
     * needs does not come.
     */
    async list(kind, from = 0, n = 100) {
      if (soon(kind)) await R.fetchLater(kind);
      if (soon(kind)) throw new Error('No list of ' + kind);
      let l = from && lists.get(kind);
      if (!l) {
        const own = [...byId.values()]
          .filter(x => x.kind === kind)
          .sort((a, b) => (b.rank || 0) - (a.rank || 0) || (a.name < b.name ? -1 : 1));
        l = {
          out: [],
          ways: [
            { got: own, i: 0, end: true },
            ...sources.filter(s => s.kinds?.[kind]).map(s => ({ got: [], i: 0, n: 0, take: (from, n) => s.list(kind, from, n) })),
          ],
        };
        lists.set(kind, l);
      }
      const size = Math.max(n, 50);
      while (l.out.length < from + n) {
        let best = null;
        for (const w of l.ways) {
          if (w.i >= w.got.length && !w.end) {
            const more = await w.take(w.n, size);
            w.n += more.length;
            w.end = more.length < size;
            w.got = more;
            w.i = 0;
          }
          const x = w.got[w.i];
          if (x && (!best || (x.rank || 0) > (best.got[best.i].rank || 0))) best = w;
        }
        if (!best) break;
        l.out.push(best.got[best.i++]);
      }
      return l.out.slice(from, from + n);
    },
    /** Makes the search ready before somebody types. true when it knows more names now than at first. */
    async warm() {
      const ready = () => Promise.all(sources.filter(s => s.named).map(pool));
      await ready();
      const more = await R.fetchLater();
      await ready();
      return more;
    },
    /**
     * Best matches for typed words as { item, by }. A whole catalogue number comes first however it is written, then whole names,
     * then the rest, each with the best known first. by: the name that fitted, when it is not the one that is shown.
     * whole: that name fits from the first letter to the last. begun: something in it begins with these words. rank: how well known the thing is.
     * stale: says whether somebody has typed on meanwhile, so that nobody waits for these any more. Then nothing comes.
     * patient: words that nothing begins with wait for the names that are still on their way, see later().
     */
    async hits(words, n = 30, stale = () => false, patient = true) {
      words = asNumber(words);
      // "asteroid 50001" is a rock, and not the satellite with that number, also while its part of the catalogue is still on its way
      const rock = /^asteroid (\d+)$/.exec(words)?.[1],
        q = query(rock || words),
        ways = [q, rock && query(words), q.long].filter(Boolean),
        best = (names, rank, how) =>
          ways.reduce((a, w) => {
            const b = fit(w, names, rank, how);
            return b && !(a?.[0] >= b[0]) ? b : a;
          }, null);
      if (!q.key) return [];
      const got = new Map(), // id -> [points, by, points of the name alone, item]
        put = (x, f) => {
          if (rock && !ROCKS.has(x?.kind)) return;
          if (x && f && !(got.get(x.id)?.[0] >= f[0])) got.set(x.id, [...f, x]);
          if (f?.[2] >= 20) begun = true;
        };
      let begun = false; // something begins with these words
      for (const x of byId.values()) {
        let all = own.get(x);
        if (!all) own.set(x, (all = joined(namesOf(x))));
        if (maybe(q, all)) put(x, best(namesOf(x), x.rank || 0, { star: x.kind === 'star' }));
      }
      const done = new Set(),
        scan = async s => {
          done.add(s);
          if (s.named) {
            const all = await pool(s),
              how = { begin: s.named.begin, star: !!s.kinds?.star },
              few = [];
            for (let i = 0; i < all.length; i++) {
              // one letter fits nearly everything; what is typed next must not wait for that
              if (i % 500 === 0) await breath(20);
              if (stale()) return;
              const f = maybe(q, all[i]) && best(apart(s.named.of(i)), s.named.rank(i), how);
              if (f) few.push([f, i]);
            }
            // only the best become items
            for (const [f, i] of few.sort((a, b) => b[0][0] - a[0][0]).slice(0, n)) put(s.named.item(i), f);
          }
          for (const hit of (await s.search?.(fold(words), n)) || []) {
            const [x, name, rank = x.rank || 0] = [hit].flat();
            put(x, best(name ? [x.name, name] : namesOf(x), rank) || [15 + rank, undefined, 0]);
          }
        };
      for (const s of [...sources]) await scan(s);
      if (stale()) return [];
      if (!begun && patient && !rock) {
        await R.fetchLater();
        for (const s of [...sources]) if (!done.has(s)) await scan(s);
      }
      if (!got.size && !rock) {
        const less = without(words);
        if (less) return R.hits(less, n, stale, patient);
      }
      return [...got.values()]
        .filter(g => !(g[3].within && got.has(g[3].within))) // the parts of a station are told with the station
        .sort((a, b) => b[0] - a[0])
        .slice(0, n)
        .map(([all, by, own, item]) => ({
          item,
          // why it is here: a sentence, or the other name that fitted. An id such as "moon-tycho" says nothing to anybody
          by:
            WHY[item.id]?.[by] ||
            (by && by !== item.name && !ways.some(w => rate(w, asNumber(item.name))) && !(by === item.id && /-/.test(by))
              ? by
              : undefined),
          whole: own >= 60,
          begun: own >= 20,
          rank: all - own,
        }));
    },
    search: async (words, n) => (await R.hits(words, n)).map(h => h.item),
    /** For words that fit nothing: well known things with nearly the same name. */
    async close(words, n = 5) {
      words = asNumber(words);
      const q = query(without(words) || words).key,
        most = q.length > 7 ? 2 : 1,
        digits = t => t.replace(/\D+/g, ''),
        number = digits(q),
        got = new Map(),
        look = (all, rank, item) => {
          if (rank < 12) return;
          for (const t of all.split('|')) {
            if (digits(t) !== number) continue; // with another number it is another thing, and no slip
            const k = slips(q, t, most);
            if (k > most) continue;
            const x = item(),
              p = rank - 40 * k;
            if (x && !(got.get(x.id)?.[0] >= p)) got.set(x.id, [p, x]);
          }
        };
      if (q.length < 4) return [];
      for (const x of byId.values()) look(own.get(x) || joined(namesOf(x)), x.rank || 0, () => x);
      for (const s of sources)
        if (s.named) (await pool(s)).forEach((all, i) => look(all, s.named.rank(i), () => s.named.item(i)));
      return [...got.values()]
        .sort((a, b) => b[0] - a[0])
        .slice(0, n)
        .map(g => g[1]);
    },
    all: () => byId.values(),
  };
  // questions such as "closest star": they count from their first word on, or "star" would find all of them
  R.source({
    named: {
      begin: true,
      n: EVERYDAY.length,
      of: i => EVERYDAY[i].slice(1),
      rank: i => R.find(EVERYDAY[i][0])?.rank || 0,
      item: i => R.find(EVERYDAY[i][0]),
    },
  });
  return R;
}
