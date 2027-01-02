// Fetches the files under data/universe/ in a sensible order: the map of what is close first, large catalogues last and few at a time.
// While nobody looks at the universe nothing is fetched at all; what was under way starts again afterwards.
import { CORE } from './core-files.js';

const FOLDER = new URL('../../data/universe/', import.meta.url),
  RANK = ['now', 'next', 'soon', 'later'],
  ALONE = 5000, // milliseconds for which a map that is looked at keeps others from beginning
  AT_ONCE = 2; // so many files of the last two ranks share the line

/** core/ files carry a mark of what is in them in their address, so a stored copy counts for as long as nothing in it changes. */
export function address(path) {
  const mark = path.startsWith('core/') && CORE[path.slice(5).split('?')[0]];
  return new URL(mark ? `${path.split('?')[0]}?v=${mark[0]}` : path, FOLDER);
}

/** All of a stream. Read piece by piece, because Firefox calls it an error of the page when the one in a Response is given up half-way. */
async function whole(stream) {
  const pieces = [],
    reader = stream.getReader();
  let n = 0;
  for (let r; !(r = await reader.read()).done; n += r.value.length) pieces.push(r.value);
  const all = new Uint8Array(n);
  n = 0;
  for (const x of pieces) {
    all.set(x, n);
    n += x.length;
  }
  return all.buffer;
}

/** changed: called whenever something was asked for, came in, or arrived. */
export function loader(changed = () => {}) {
  const line = [], // what waits
    busy = new Set(); // what is under way
  let paused = false,
    open = false; // catalogues wait until the first picture stands
  const F = {
    /** Files asked for and files that are there (or failed). */
    due: 0,
    done: 0,
    /** Bytes of the basic files: asked for, and arrived. */
    size: 0,
    got: 0,
    load,
    /** Something close that is fetched by someone else (a worker): it goes before the catalogues too. promise: when it is over. */
    beside(promise) {
      const x = { path: 'beside', rank: 0 },
        over = () => {
          busy.delete(x);
          F.done++;
          changed();
          next();
        };
      busy.add(x);
      F.due++;
      changed();
      promise.then(over, over);
      return promise;
    },
    /** Something that is fetched by someone else, when its turn has come. get: begins it, and gives a promise. */
    turn: (get, rank = 'soon') => ask({ path: 'turn', get, size: 0 }, rank),
    /** The first picture stands: the catalogues may come now. */
    open() {
      open = true;
      next();
    },
    /** While paused nothing is fetched. What was under way is given up and asked for again later; nobody who waits for it notices. */
    pause(yes) {
      if (paused === yes) return;
      paused = yes;
      if (yes) for (const x of [...busy]) x.stop && back(x);
      else next();
    },
    /** For good: nothing that was asked for ever arrives. */
    close() {
      F.pause(true);
      line.length = 0;
    },
    /** Something that is needed now or for the first pictures is on its way. */
    get hurry() {
      return [...busy, ...line].some(x => x.rank < 2);
    },
    /** What is going on, for tests. */
    get state() {
      return { paused, open, busy: [...busy].map(x => x.path), waiting: line.map(x => x.path) };
    },
  };

  /**
   * Names that end in .gz are unpacked. as: 'json', 'buffer' or 'text'.
   * rank: 'now' for the map of something that is looked at, 'next' for what a layer needs to begin,
   * 'later' for catalogues that only add to what is there, 'soon' for those of them that one is flying to.
   * Files under core/ are kept for use without a connection, so only small ones belong there.
   */
  function load(path, as = 'buffer', rank = 'next') {
    return ask({ path, as, size: CORE[path.replace(/^core\//, '').split('?')[0]]?.[1] || 0 }, rank);
  }
  function ask(x, rank) {
    F.due++;
    F.size += x.size;
    return new Promise((ok, no) => {
      line.push({ ...x, rank: RANK.indexOf(rank), ok, no, got: 0, stop: null, backs: 0, since: 0 });
      line.sort((a, b) => a.rank - b.rank); // keeps the order of those of one rank
      changed();
      next();
    });
  }
  function next() {
    if (paused) return;
    const alone = () => [...busy].some(x => !x.rank && x.stop && performance.now() - x.since < ALONE);
    for (let i = 0; i < line.length; i++) {
      const x = line[i];
      if (x.rank && alone()) return;
      if (x.rank > 1) {
        const others = [...busy];
        if (!open || others.length >= AT_ONCE || others.some(y => y.rank < 2)) return;
      }
      line.splice(i--, 1);
      run(x);
    }
  }
  /** Gives up what is under way and puts it back in its place. */
  function back(x) {
    x.stop.abort();
    x.stop = null;
    busy.delete(x);
    F.got -= x.got;
    x.got = 0;
    x.backs++;
    line.unshift(x);
    line.sort((a, b) => a.rank - b.rank);
  }
  async function run(x) {
    busy.add(x);
    const stop = (x.stop = new AbortController());
    x.since = performance.now();
    if (!x.rank) setTimeout(next, ALONE + 50); // when it takes that long, the others need not wait any more
    // what one looks at has the line for itself: a catalogue that has only just begun goes back, once
    if (!x.rank) for (const y of [...busy]) if (y.rank > 1 && !y.backs && y.part < 0.5) back(y);
    let value, error;
    try {
      value = await (x.get ? x.get() : fetched(x, stop.signal));
    } catch (e) {
      error = e;
    }
    if (x.stop !== stop) return; // given up meanwhile: another try has its place
    busy.delete(x);
    F.done++;
    F.got += x.size - x.got;
    if (error) x.no(error);
    else x.ok(value);
    changed();
    next();
  }
  async function fetched(x, signal) {
    x.part = 0;
    const r = await fetch(address(x.path), { signal, priority: ['high', 'auto', 'low', 'low'][x.rank] });
    if (!r.ok) throw new Error(`${x.path}: ${r.status}`);
    const all = +r.headers.get('content-length') || x.size;
    let n = 0;
    const count = new TransformStream({
        transform(piece, to) {
          n += piece.length;
          x.part = all ? n / all : 1;
          if (x.size && !signal.aborted) {
            const got = Math.min(n, x.size);
            F.got += got - x.got;
            x.got = got;
            changed();
          }
          to.enqueue(piece);
        },
      }),
      zipped = /\.gz(\?|$)/.test(x.path),
      body = r.body.pipeThrough(count),
      b = await whole(zipped ? body.pipeThrough(new DecompressionStream('gzip')) : body);
    return x.as === 'buffer' ? b : x.as === 'text' ? new TextDecoder().decode(b) : JSON.parse(new TextDecoder().decode(b));
  }
  return F;
}
