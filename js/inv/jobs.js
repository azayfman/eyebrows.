import { num, plural, toast } from '../core/dom.js';
import * as G from './model.js';
import { bus } from './model.js';
import { byId, RECIPES } from './lookups.js';
import { stopped } from './ask.js';
import { ownBase, valid, SAMPLE, agree, bare, differ, given, numberOf, numbersOf, words } from './kinds.js';
import { may, notThis, sameOrg } from './companies.js';
// Running lookups: several at a time, each kind of lookup at an easy pace, every result into the case it was started in.
/** Running jobs: { id, name, c: the case, text, done, total, silent: how many got no answer, now: Set of "item|lookup", stop() } */
export const jobs = [];
const tell = () => bus.dispatchEvent(new Event('job'));
const KEY = (n, id) => (n.id || n) + '|' + id;
/** Whether this lookup is running for this item now. */
export const running = (n, id) => jobs.some(j => j.now.has(KEY(n, id)));
/* While a job runs, this tab holds a lock with its name. So another tab, or this one after a reload, can tell whether a job that
   is written down in a case is still being worked on or was cut off. */
const LOCK = 'hb-job-';
/** st: what is kept with the case: { id, t, name, total, done, silent, queue: [[item id, lookup]], … }, or null for a job that is not kept. */
function begin(c, name, total, st) {
  const ac = new AbortController(),
    letGo = G.hold(c);
  let over;
  const j = {
    id: st?.id || 'job' + Math.random().toString(36).slice(2, 10),
    name,
    c,
    st,
    text: 'Starting…',
    done: st?.done || 0,
    silent: st?.silent || 0,
    mute: [], // what gave no answer or only part of one: [item, lookup]
    part: 0,
    total,
    now: new Set(),
    signal: ac.signal,
    stop() {
      j.text = 'Stopping…';
      ac.abort();
      tell();
    },
    /** Writes down how far it is. left: the tasks that are not done. */
    note(left) {
      if (!st) return;
      Object.assign(st, {
        done: j.done,
        silent: j.silent,
        total: j.total,
        beat: Date.now(),
        queue: left.map(t => [t.n.id, t.id]),
      });
      G.noteJob(c, { ...st });
    },
    end() {
      jobs.splice(jobs.indexOf(j), 1);
      if (st) G.noteJob(c, st, true);
      over?.();
      letGo();
      tell();
    },
  };
  if (st) navigator.locks?.request(LOCK + j.id, () => new Promise(ok => (over = ok))).catch(() => {});
  jobs.push(j);
  tell();
  return j;
}
const fresh = (name, more) => ({
  id: 'job' + Math.random().toString(36).slice(2, 10),
  t: Date.now(),
  name,
  done: 0,
  silent: 0,
  ...more,
});
/** Says that a job is over, wherever the reader is by now. */
function told(j, text) {
  if (G.isGone(j.c)) return;
  const where = j.c === G.M.c ? '' : ` In “${j.c.name || j.c.id}”.`;
  toast(
    `${text}${where}`,
    j.silent && j.silent >= j.done ? 'bad' : undefined,
    j.mute.length > 0 && {
      t: 'Ask these again',
      run: async () => (j.c.id === G.M.c.id || (await G.open(j.c.id))) && askAgain(j.mute),
    },
  );
}
/** Asks once more what gave no answer, in the open case. l: [[id of the item, id of the lookup]]. */
export async function askAgain(l) {
  const c = G.M.c,
    tasks = l.flatMap(([i, id]) => {
      const n = G.node(i),
        L = byId(id);
      return n && L?.kinds.includes(n.kind) && L.fits(n) && !running(n, id) ? [{ n, id }] : [];
    });
  if (!tasks.length) return toast('None of these can be asked about any more.');
  const name = tasks.length === 1 ? `${byId(tasks[0].id).name}: ${tasks[0].n.label}` : `${num(tasks.length)} lookups asked again`;
  return batch(c, name, tasks.slice(0, MOST), tasks.length - MOST, fresh(name));
}
const quiet = j => (j.silent ? ` ${j.silent} of ${plural(j.done, 'lookup')} got no answer or only part of one.` : '');

const FAR = 30, // km: two sources rarely give the same middle of a town
  WIDE = 100, // and even less that of a region
  filled = o => Object.entries(o || {}).filter(([, v]) => given(v));
/**
 * Most sources are asked by name, and a name can belong to several. What a result says about the item itself has to fit what is known:
 * the year of birth, the numbers, the position. And of a person whom a register named, something besides the name has to agree: a date,
 * a number, or a company that both are linked to. Else the result is about somebody else: then nothing is written on the item, and
 * that other one is offered as “may be”. Gives the result to use.
 */
export function fitting(n, r, L) {
  const facts = filled(r.facts),
    at = r.at?.every(Number.isFinite) ? r.at : null;
  if (!facts.length && !at) return r;
  const x = { kind: n.kind, facts: Object.fromEntries(facts), lat: at?.[0], lon: at?.[1] },
    why = differ(n, x, { far: WIDE }),
    number = facts.find(([k, v]) => numbersOf({ [k]: v }).length)?.[1];
  if (!why && (n.kind !== 'person' || !number || agree(n, x) || G.byHand(n) || sameCompany(n, r))) return r;
  const f = x.facts,
    name = f['Wikidata entry'] || f['Legal name'] || (n.kind === 'place' && f['Found as']) || n.label,
    hint = f.Described || (f.Born && `born ${String(f.Born).slice(0, 4)}`) || (name !== f['Found as'] && (number || L.src));
  return {
    ...r,
    facts: {},
    at: null,
    items: [
      may(n.kind, hint ? `${name} (${hint})` : name, f, f.Wikipedia, { at, zoomTo: r.zoomTo }),
      ...(r.items || []).filter(i => i.rel === 'may be' && !i.on),
    ],
    note: notThis(n.kind, why),
    other: true,
  };
}
/** Whether a result about a person names a company or body that the person is linked to here. */
function sameCompany(n, r) {
  const said = ` ${words(r.facts.Described || '')} `;
  return [...G.linked(n.id)]
    .map(G.node)
    .filter(o => o?.kind === 'org')
    .some(o => {
      const short = bare(o.label);
      return (
        (short.length > 3 && said.includes(` ${short} `)) ||
        (r.items || []).some(i => i.kind === 'org' && i.rel !== 'may be' && sameOrg(i.label, o.label))
      );
    });
}
/** Puts what a lookup found on the graph of the case that is being written to. L: { id, src }. Gives the items it touched.
    A lookup with several sources says whose a detail is (r.from), whose an item is (i.by), or whose all of it is (r.by). */
/* asked: the person chose these results one by one, so nothing is left out. Else what was deleted or refused before stays away,
   and the number of such results is in out.no. */
export function put2graph(n, r, L, { asked = false } = {}) {
  r = fitting(n, r, L);
  for (const [k, v] of Object.entries(r.facts || {})) G.putFact(n, k, v, r.from?.[k] || r.by || L.src);
  // something that was typed as a number gets its name once a register gives it
  const called = ['Name in English', 'Legal name', 'Name at the SEC', 'Name in the register']
    .map(k => r.facts?.[k])
    .find(Boolean);
  if (called && numberOf(n.label)?.kind === 'org') G.rename(n, called);
  G.dropTwins(n);
  if (r.at && n.lat == null && r.at.every(Number.isFinite)) G.setPlace(n, ...r.at, r.zoomTo);
  const out = [],
    no = new Set(),
    /** Whether the person does not want this one back. What is on the graph now is wanted. */
    away = (i, by, from) => {
      if (asked || !G.refused(i, by)) return false;
      if (G.which(i.kind, i.label, { facts: i.facts, lat: i.at?.[0], lon: i.at?.[1], by, far: FAR }, { node: from }))
        return false;
      no.add(i.kind + i.label);
      return true;
    };
  for (const i of r.items || []) {
    const by = i.by || r.by || L.src;
    if (i.on && away({ ...i.on, rel: i.on.rel || 'may be' }, by, n)) continue; // what belongs to a refused company stays away with it
    const from = i.on
      ? G.add(i.on.kind, i.on.label, { by }, i.on.rel && { node: n, rel: i.on.rel, c: i.on.c ?? 3, via: L.id })
      : n;
    if (away(i, by, from)) continue;
    const o = G.add(
      i.kind,
      i.label,
      { facts: i.facts, url: i.url, by, lat: i.at?.[0], lon: i.at?.[1], zoomTo: i.zoomTo, far: FAR },
      from && { node: from, rel: i.rel, c: i.c ?? 2, back: i.back, via: L.id, about: i.about },
    );
    if (!o) continue;
    out.push(o);
    for (const [k, l, rel, c] of i.extra || [])
      if (!away({ kind: k, label: l, rel }, by, o)) G.add(k, l, { by }, { node: o, rel, c: c || 2, via: L.id });
  }
  out.no = no.size;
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
      return { ...NOTHING, note: 'deleted' };
    }
    if (r.skipped) {
      G.log(`${L.name}: ${r.note}`, true);
      return { ...NOTHING, note: r.note };
    }
    r = fitting(m, r, L);
    G.step(`the results of “${L.name}”`, { run });
    const had = new Set(c.nodes.map(x => x.id)),
      hadLinks = new Set(c.edges.map(x => x.id)),
      before = { ...m.facts },
      out = put2graph(m, r, L),
      added = out.filter(x => !had.has(x.id)),
      links = c.edges.filter(x => !hadLinks.has(x.id) && x.label !== G.SAME),
      facts = Object.keys(m.facts).filter(k => String(m.facts[k]) !== String(before[k])),
      gaps = r.failed || [],
      lost = [];
    // only a complete answer can say that something is no longer there
    if (!gaps.length && !r.other && !ROLLING.test(id))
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
        out.no && `${out.no} left out, because you deleted or refused ${out.no === 1 ? 'it' : 'them'} before (see Bin)`,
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
  const doing = new Set(), // tasks that have started and are not over
    note = () => j.note([...doing, ...queue]);
  note();
  const pick = () => {
    for (let i = 0; i < queue.length; i++) {
      const { id } = queue[i];
      if (tired.has(id)) {
        tired.set(id, tired.get(id) + 1);
        j.mute.push([queue.splice(i--, 1)[0].n.id, id]);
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
      doing.add(t);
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
        if (r.part || (!r.ok && !r.note)) {
          j.silent++;
          j.mute.push([t.n.id, t.id]);
        }
        doing.delete(t);
        each?.(t, r);
        note();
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

/** The first sentences of a note, for a short message. */
const start = s => {
  if (s.length <= 240) return s;
  const t = s.slice(0, 240),
    end = t.lastIndexOf('. ');
  return end > 60 ? t.slice(0, end + 1) : t.replace(/\s+\S*$/, '') + '…';
};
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
/** Runs lookups on items. Gives { started, left, results: [{ n, id, ...result }] }. keep: it can go on after a reload. */
export async function lookup(ns, ids, { c = G.M.c, name, again = true, keep = true } = {}) {
  const tasks = plan(ns, ids, { again });
  if (!tasks.length) {
    // one lookup on one item that does not fit: say why instead of doing nothing
    if (ns.length === 1 && ids.length === 1) await runOn(c, ns[0], ids[0]);
    return { started: 0, left: 0, results: [] };
  }
  const title =
    name || (ids.length === 1 ? byId(ids[0]).name : plural(ids.length, 'lookup')) + (ns.length === 1 ? `: ${ns[0].label}` : '');
  return batch(c, title, tasks.slice(0, MOST), tasks.length - MOST, keep && fresh(title));
}
async function batch(c, name, queue, over, st) {
  const all = queue.length,
    before = st?.done || 0,
    items = c.nodes.length,
    j = begin(c, name, before + all, st || null),
    results = [];
  try {
    const { started, left } = await work(j, queue, { each: (t, r) => results.push({ ...t, ...r }) }),
      done = before + results.length,
      stop = j.signal.aborted;
    if (!G.isGone(c) && (left || over > 0 || stop))
      G.within(c, () =>
        G.log(
          stop
            ? `You stopped the lookups. ${done} of ${before + all + Math.max(0, over)} were done.`
            : `${done} of ${before + all + Math.max(0, over)} lookups were done. One run is limited to ${MOST}: choose “Run all” again for the rest.`,
          true,
        ),
      );
    if (st) {
      const r = results[0],
        more = c.nodes.length - items,
        found =
          more > 0
            ? `${plural(more, 'new item')}`
            : results.some(x => x.links?.length || x.facts?.length)
              ? 'new details'
              : 'nothing new';
      told(
        j,
        stop
          ? `Stopped “${name}” after ${plural(done, 'lookup')}.`
          : all === 1 && r
            ? r.error
              ? `${name}: no answer. ${r.error}`
              : r.note === 'deleted'
                ? `${name}: the item was deleted meanwhile.`
                : `${name}: ${found}.${r.note ? ' ' + start(r.note) : ''}`
            : `Finished ${name}: ${found}.${quiet(j)}`,
      );
    }
    return { started, left: all + Math.max(0, over) - results.length, results, stopped: stop };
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
  const alone = !!R.layout && c.nodes.length === 1;
  if (alone) c.layout = R.layout;
  G.log(`Started “${R.name}” for ${n.label}`);
  return follow(
    c,
    R,
    n.id,
    fresh(`${R.name}: ${n.label}`, {
      recipe: id,
      item: n.id,
      round: 0,
      seen: [],
      level: [[n.id, 0]],
      left: 0,
      skipped: 0,
      alone,
    }),
  );
}
/** Works through the rounds of a recipe. st: how far it is, so that one that was cut off goes on where it was. */
async function follow(c, R, nid, st, rest) {
  const n = G.within(c, () => G.node(nid)),
    name = `${R.name}: ${n.label}`,
    own = R.kind === 'domain' ? ownBase(n.label).name : '',
    cap = R.deep ? 160 : 40,
    j = begin(c, name, st.total || R.steps.flat().length, st),
    seen = new Set(st.seen),
    level = new Map(st.level);
  // until the person moves something or picks another arrangement
  const tidy = () => st.alone && c === G.M.c && c.layout === R.layout && !c.hand && bus.dispatchEvent(new Event('arrange')),
    had = c.nodes.length;
  tidy();
  let done = st.done || 0;
  try {
    for (; st.round < R.steps.length; st.round++) {
      // the item is read again each round: earlier rounds may have found its numbers
      const queue =
        rest || R.steps[st.round].map(id => ({ n: G.within(c, () => G.node(nid)) || n, id })).filter(t => byId(t.id).fits(t.n));
      rest = null;
      queue.forEach(t => seen.add(KEY(t.n, t.id)));
      st.seen = [...seen];
      // what does not fit this item is not counted as something still to come
      j.total = j.done + queue.length + R.steps.slice(st.round + 1).flat().length;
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
                st.skipped++;
                continue;
              }
              if (!level.has(o.id)) level.set(o.id, lv + 1);
              queue.push({ n: o, id: s });
              j.total++;
            }
          st.seen = [...seen];
          st.level = [...level];
        },
      });
      done += w.started;
      st.left += w.left;
      if (j.signal.aborted || done >= cap) break;
    }
    const stop = j.signal.aborted;
    if (!G.isGone(c)) {
      G.within(c, () =>
        G.log(
          [
            stop
              ? `You stopped “${R.name}” after ${plural(j.done, 'lookup')}`
              : `Finished “${R.name}”: ${plural(done, 'lookup')}, ${plural(c.nodes.length, 'item')} on the graph`,
            st.left && !stop && `${plural(st.left, 'lookup')} were not done, because this recipe stops at ${cap}`,
            st.skipped && `Websites outside ${own} were not looked up`,
          ]
            .filter(Boolean)
            .join('. ') + '.',
        ),
      );
      told(
        j,
        `${stop ? 'Stopped' : 'Finished'} “${name}”: ${plural(j.done, 'lookup')}, ${plural(c.nodes.length, 'item')} on the graph.${quiet(j)}`,
      );
    }
    // now that everything is there, all of it gets its place, unless the person has put items where they want them
    if (!G.isGone(c) && !c.hand && c.nodes.length > had) {
      if (c === G.M.c) bus.dispatchEvent(new Event('arrange'));
      else G.M.loose.add(c.id);
    }
    return { done, left: st.left };
  } finally {
    j.end();
  }
}

/* ---- searches that were cut off, because the page was closed or loaded again ---- */
/** The jobs of a case that nobody is working on any more. */
export async function cutOff(c = G.M.c) {
  const l = c.jobs.filter(st => !jobs.some(j => j.id === st.id));
  if (!l.length) return [];
  let held;
  try {
    held = new Set((await navigator.locks.query()).held.map(x => x.name));
  } catch {
    held = null; // an old browser: a job that wrote nothing down for a while is taken as cut off
  }
  return l.filter(
    st => (held ? !held.has(LOCK + st.id) : Date.now() - (st.beat || st.t) > 60e3) && !jobs.some(j => j.id === st.id),
  );
}
/** Goes on with a search where it was cut off. */
export function goOn(c, st) {
  if (jobs.some(j => j.id === st.id)) return null;
  const queue = G.within(c, () =>
      st.queue.map(([i, id]) => ({ n: G.node(i), id })).filter(t => t.n && byId(t.id) && byId(t.id).fits(t.n)),
    ),
    R = st.recipe && RECIPES.find(r => r.id === st.recipe);
  st = { ...st, told: false };
  G.within(c, () => G.log(`Went on with “${st.name}”, which had been cut off after ${plural(st.done || 0, 'lookup')}`));
  if (R && G.within(c, () => G.node(st.item))) return follow(c, R, st.item, st, queue);
  if (queue.length) return batch(c, st.name, queue, 0, st);
  G.noteJob(c, st, true);
  return null;
}
/** The person does not want it to go on. What was not asked is written down, because the gaps do not mean that there is nothing. */
export function letBe(c, st) {
  G.noteJob(c, st, true);
  G.within(c, () =>
    G.log(`“${st.name}” was not finished: ${st.done || 0} of ${plural(st.total || 0, 'lookup')} were done.`, true),
  );
}
