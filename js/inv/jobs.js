import { plural } from '../core/dom.js';
import * as G from './model.js';
import { bus } from './model.js';
import { byId, RECIPES } from './lookups.js';
import { stopped } from './ask.js';
import { ownBase, valid, SAMPLE } from './kinds.js';
// Running lookups: several at a time, each kind of lookup at an easy pace, every result into the case it was started in.
/** Running jobs: { id, name, c: the case, text, done, total, now: Set of "item|lookup", stop() } */
export const jobs = [];
const tell = () => bus.dispatchEvent(new Event('job'));
const KEY = (n, id) => (n.id || n) + '|' + id;
/** Whether this lookup is running for this item now. */
export const running = (n, id) => jobs.some(j => j.now.has(KEY(n, id)));
let count = 0;
function begin(c, name, total) {
  const ac = new AbortController(),
    letGo = G.hold(c);
  const j = {
    id: 'job' + ++count,
    name,
    c,
    text: 'Starting…',
    done: 0,
    part: 0,
    total,
    now: new Set(),
    signal: ac.signal,
    stop() {
      j.text = 'Stopping…';
      ac.abort();
      tell();
    },
    end() {
      jobs.splice(jobs.indexOf(j), 1);
      letGo();
      tell();
    },
  };
  jobs.push(j);
  tell();
  return j;
}

/** Puts what a lookup found on the graph of the case that is being written to. L: { id, src }. Gives the items it touched. */
export function put2graph(n, r, L) {
  for (const [k, v] of Object.entries(r.facts || {})) G.putFact(n, k, v, L.src);
  if (r.at && n.lat == null && r.at.every(Number.isFinite)) [n.lat, n.lon] = r.at;
  const out = [];
  for (const i of r.items || []) {
    const by = i.by || L.src,
      from = i.on ? G.add(i.on.kind, i.on.label, { by }, i.on.rel && { node: n, rel: i.on.rel, c: i.on.c ?? 3, via: L.id }) : n;
    const o = G.add(
      i.kind,
      i.label,
      { facts: i.facts, url: i.url, by, lat: i.at?.[0], lon: i.at?.[1] },
      from && { node: from, rel: i.rel, c: i.c ?? 2, back: i.back, via: L.id, about: i.about },
    );
    if (!o) continue;
    out.push(o);
    for (const [k, l, rel, c] of i.extra || []) G.add(k, l, { by }, { node: o, rel, c: c || 2, via: L.id });
  }
  return out;
}
// lists of the newest things: an entry that drops off them has not gone anywhere
const ROLLING = /^(news|posts|web|mentions|frreg|sec|wallet|ransom)$/;
const NOTHING = { out: [], added: [], links: [], facts: [], lost: [], ok: false };
/**
 * Runs one lookup on one item of a case and writes down what came of it. Never throws.
 * Gives { ok, stopped, tired, out: items touched, added: new items, links: new links, facts: changed details, lost: links no longer given }.
 */
export async function runOn(c, n, id, { signal, step, run } = {}) {
  const L = byId(id),
    nid = n.id,
    t0 = Date.now(),
    put = f => (G.isGone(c) ? NOTHING : G.within(c, f));
  let r;
  try {
    r = await L.run({ ...n, facts: { ...n.facts } }, { signal, step, fresh: !!n.done?.[id] });
  } catch (e) {
    if (stopped(e) || signal?.aborted) return { ...NOTHING, stopped: true };
    return put(() => {
      const m = G.node(nid);
      if (m) {
        (m.miss ||= {})[id] = { t: Date.now(), error: e.message };
        G.changed();
      }
      G.log(`${L.name} for ${n.label} did not work, so nothing is known from it. ${e.message} (${L.src})`, true);
      return { ...NOTHING, tired: e.status === 429, error: e.message };
    });
  }
  return put(() => {
    const m = G.node(nid);
    if (!m) {
      G.log(`${L.name} for ${n.label}: the item was deleted meanwhile, so the result was not used.`);
      return NOTHING;
    }
    if (r.skipped) {
      G.log(`${L.name}: ${r.note}`, true);
      return { ...NOTHING, note: r.note };
    }
    G.step(`the results of “${L.name}”`, { run });
    const had = new Set(c.nodes.map(x => x.id)),
      hadLinks = new Set(c.edges.map(x => x.id)),
      before = { ...m.facts },
      out = put2graph(m, r, L),
      added = out.filter(x => !had.has(x.id)),
      links = c.edges.filter(x => !hadLinks.has(x.id)),
      facts = Object.keys(m.facts).filter(k => String(m.facts[k]) !== String(before[k])),
      gaps = r.failed || [],
      lost = [];
    // only a complete answer can say that something is no longer there
    if (!gaps.length && !ROLLING.test(id))
      for (const e of c.edges)
        if (e.via === id && (e.a === nid || e.b === nid) && e.seen < t0 && !e.gone) {
          e.gone = Date.now();
          lost.push(e);
        }
    (m.done ||= {})[id] = Date.now();
    if (gaps.length)
      (m.miss ||= {})[id] = { t: Date.now(), error: gaps.map(f => `${f.site}: ${f.error}`).join('. '), part: true };
    else if (m.miss) delete m.miss[id];
    const found = out.length
      ? plural(out.length, 'result')
      : facts.length || Object.values(r.facts || {}).some(Boolean)
        ? 'details added'
        : 'nothing found';
    G.log(
      [
        `${L.name} for ${m.label}: ${gaps.length && found === 'nothing found' ? 'nothing found where an answer came' : found}`,
        r.note,
        r.deeper && found === 'nothing found' && 'Run it again to ask the source itself, which can take 40 seconds.',
        gaps.length && `Incomplete, no answer from ${gaps.map(f => `${f.site} (${f.error})`).join(', ')}`,
        lost.length && `No longer listed: ${lost.map(e => G.node(e.a === nid ? e.b : e.a)?.label).join(', ')}`,
      ]
        .filter(Boolean)
        .map(x => x.replace(/\.$/, ''))
        .join('. ') + '.',
      gaps.length > 0,
    );
    G.changed();
    return { ok: true, part: gaps.length > 0, out, added, links, facts, before, lost, note: r.note };
  });
}

/* Lookups of one sort do not start closer together than this many ms, and at most two of them run at once. */
const GAP = {
    certs: 1200,
    certhistory: 4000,
    loads: 1200,
    breach: 1600,
    leaks: 1600,
    rank: 1100,
    neighbours: 1100,
    wallet: 700,
    holder: 700,
    sweep: 1500,
    ghub: 800,
    where: 1100,
    posts: 800,
  },
  LEAST = 250,
  LANES = 6;
const wait = (ms, signal) =>
  new Promise(ok => {
    const t = setTimeout(ok, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), ok()), { once: true });
  });
/** Works through queue = [{ n, id }], which may grow meanwhile. each(task, result) is called after every lookup. */
async function work(j, queue, { limit = Infinity, each } = {}) {
  const busy = new Map(),
    last = new Map(),
    tired = new Map(); // lookups whose source asked for a pause -> how many were left out
  let going = 0;
  const pick = () => {
    for (let i = 0; i < queue.length; i++) {
      const { id } = queue[i];
      if (tired.has(id)) {
        tired.set(id, tired.get(id) + 1);
        queue.splice(i--, 1);
        j.done++;
      } else if ((busy.get(id) || 0) < 2 && Date.now() - (last.get(id) || 0) >= (GAP[id] || LEAST)) return queue.splice(i, 1)[0];
    }
    return null;
  };
  let started = 0;
  const lane = async () => {
    while (!j.signal.aborted) {
      const t = started < limit ? pick() : null;
      if (!t) {
        if (started >= limit || (!queue.length && !going)) return;
        await wait(90, j.signal);
        continue;
      }
      started++;
      going++;
      busy.set(t.id, (busy.get(t.id) || 0) + 1);
      last.set(t.id, Date.now());
      const k = KEY(t.n, t.id);
      j.now.add(k);
      j.text = `${byId(t.id).name}, ${t.n.label}`;
      tell();
      const r = await runOn(j.c, t.n, t.id, {
        signal: j.signal,
        run: j.id,
        step: q => {
          j.part = q;
          tell();
        },
      });
      j.now.delete(k);
      j.part = 0;
      busy.set(t.id, busy.get(t.id) - 1);
      if (r.tired && !tired.has(t.id)) tired.set(t.id, 0);
      if (!r.stopped) {
        j.done++;
        each?.(t, r);
      }
      going--;
      tell();
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  G.isGone(j.c) ||
    G.within(j.c, () => {
      for (const [id, k] of tired)
        if (k)
          G.log(
            `${byId(id).src} asked for a pause, so “${byId(id).name}” was not done for ${plural(k, 'more item')}. Try again later.`,
            true,
          );
    });
  return { started, left: queue.length };
}

export const MOST = 300; // lookups in one go
/** What would be asked: [{ n, id }] for every lookup that fits, and how many are left out because they were done already. */
export function plan(ns, ids, { again = true } = {}) {
  const all = ns.flatMap(n =>
    ids
      .map(byId)
      .filter(L => L.kinds.includes(n.kind) && L.fits(n))
      .map(L => ({ n, id: L.id })),
  );
  return again ? all : all.filter(({ n, id }) => !n.done?.[id] || n.miss?.[id]);
}
/** Runs lookups on items. Gives { started, left, results: [{ n, id, ...result }] }. */
export async function lookup(ns, ids, { c = G.M.c, name, again = true } = {}) {
  const tasks = plan(ns, ids, { again });
  if (!tasks.length) {
    // one lookup on one item that does not fit: say why instead of doing nothing
    if (ns.length === 1 && ids.length === 1) await runOn(c, ns[0], ids[0]);
    return { started: 0, left: 0, results: [] };
  }
  const queue = tasks.slice(0, MOST),
    j = begin(c, name || (ids.length === 1 ? byId(ids[0]).name : plural(ids.length, 'lookup')), queue.length),
    results = [];
  try {
    const { started, left } = await work(j, queue, { each: (t, r) => results.push({ ...t, ...r }) }),
      over = tasks.length - MOST;
    if (!G.isGone(c) && (left || over > 0 || j.signal.aborted))
      G.within(c, () =>
        G.log(
          j.signal.aborted
            ? `You stopped the lookups. ${results.length} of ${tasks.length} were done.`
            : `${results.length} of ${tasks.length} lookups were done. One run is limited to ${MOST}: choose “Run all” again for the rest.`,
          true,
        ),
      );
    return { started, left: tasks.length - results.length, results, stopped: j.signal.aborted };
  } finally {
    j.end();
  }
}
/** Runs a step-by-step recipe. Gives { error } when the text does not fit it. */
export async function recipe(id, text) {
  const R = RECIPES.find(r => r.id === id),
    label = G.clean(R.kind, text);
  if (!label || !valid(R.kind, label))
    return { error: `“${text.slice(0, 60)}” does not look right. It should be written like ${SAMPLE[R.kind] || 'a name'}.` };
  const c = G.M.c;
  G.step(`“${R.name}” for ${label}`);
  const n = G.add(R.kind, label);
  if (!c.name) {
    c.name = `${R.name}: ${n.label}`;
    G.touch();
  }
  G.changed();
  G.pick([n.id]);
  const own = R.kind === 'domain' ? ownBase(n.label).name : '',
    cap = R.deep ? 160 : 40,
    j = begin(c, `${R.name}: ${n.label}`, R.steps.flat().length),
    seen = new Set(),
    level = new Map([[n.id, 0]]),
    alone = R.layout && c.nodes.length === 1;
  // until the person moves something or picks another arrangement
  const tidy = () => alone && c === G.M.c && c.layout === R.layout && !c.hand && bus.dispatchEvent(new Event('arrange'));
  if (alone) {
    c.layout = R.layout;
    tidy();
  }
  let done = 0,
    left = 0,
    skipped = 0;
  G.log(`Started “${R.name}” for ${n.label}`);
  try {
    for (const round of R.steps) {
      // the item is read again each round: earlier rounds may have found its numbers
      const queue = round.map(id => ({ n: G.within(c, () => G.node(n.id)) || n, id })).filter(t => byId(t.id).fits(t.n));
      queue.forEach(t => seen.add(KEY(t.n, t.id)));
      const w = await work(j, queue, {
        limit: cap - done,
        each(t, r) {
          if (r.added?.length) tidy();
          const lv = level.get(t.n.id) || 0;
          if (!R.then || lv >= (R.deep ? 3 : 1)) return;
          for (const o of r.out)
            for (const s of R.then[o.kind] || []) {
              if (seen.has(KEY(o, s)) || !byId(s).fits(o)) continue;
              seen.add(KEY(o, s));
              // mail and name servers belong to other companies, whose websites were not asked about
              if (o.kind === 'domain' && own && ownBase(o.label).name !== own) {
                skipped++;
                continue;
              }
              if (!level.has(o.id)) level.set(o.id, lv + 1);
              queue.push({ n: o, id: s });
              j.total++;
            }
        },
      });
      done += w.started;
      left += w.left;
      if (j.signal.aborted || done >= cap) break;
    }
    if (!G.isGone(c))
      G.within(c, () =>
        G.log(
          [
            j.signal.aborted
              ? `You stopped “${R.name}” after ${plural(j.done, 'lookup')}`
              : `Finished “${R.name}”: ${plural(done, 'lookup')}, ${plural(c.nodes.length, 'item')} on the graph`,
            left && !j.signal.aborted && `${plural(left, 'lookup')} were not done, because this recipe stops at ${cap}`,
            skipped && `Websites outside ${own} were not looked up`,
          ]
            .filter(Boolean)
            .join('. ') + '.',
        ),
      );
    return { done, left };
  } finally {
    j.end();
  }
}
