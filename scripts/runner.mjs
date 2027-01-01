// Runs the jobs of build-data.mjs: which are due, how long each may take, what counts as a believable answer,
// what is kept when a source fails, and who is told about it.
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DAY, HOUR, running } from './helpers.mjs';

const MINUTE = 60e3;
/** How long one job may take, unless it sets its own `limit`. */
const JOB_LIMIT = 5 * MINUTE;
const version = x => x?.v || 1;

/* ---------- is the answer believable? ---------- */
export const countOf = data =>
  Array.isArray(data)
    ? data.length
    : (data.total ?? (data.rows || data.cables || data.orbits || data.stars || Object.keys(data)).length);
/** An empty or much smaller answer is a fault at the source far more often than real news, so the older copy stays. */
export function tooFew(id, j, count, prev, now = Date.now()) {
  if (count < (j.min ?? 1)) throw new Error(`only ${count} items came back, at least ${j.min ?? 1} expected`);
  const had = prev ? countOf(prev.data) : 0,
    share = j.keep ?? (j.every >= DAY ? 0.6 : 0);
  // after two weeks of the same smaller answer it is taken as the truth
  if (share && had > 20 && count < had * share && now - Date.parse(prev.updated) < 14 * DAY)
    throw new Error(`only ${count} items came back, the older copy has ${had}`);
}

/* ---------- when ---------- */
/** Do the failed tries that the manifest knows belong to the address that this job asks now? */
const failing = (j, m) => m?.ok === false && m.url === j.url && m.source === j.source;
/**
 * m: what the manifest says about the job. A failing source is asked less and less often: after 1, 2, 4, 8 hours, then once a day.
 * A job that has been given another source since then is not held back by what the old one did.
 * from: the same about the job it is made from (`after`). Such a job is due when that one's file has changed, and not because of its age.
 */
export function isDue(j, m, now = Date.now(), from) {
  if (failing(j, m) && m.tried) {
    const pause = Math.min(HOUR * 2 ** ((m.fails || 1) - 1), DAY, Math.max(2 * HOUR, j.every / 2));
    if (now - Date.parse(m.tried) < pause * 0.75) return false;
  }
  if (!m?.updated || version(m) !== version(j)) return true;
  if (j.after) return !!from?.updated && from.updated !== m.updated;
  // a little early, because scheduled runs do not start at exactly the same minute
  return now - Date.parse(m.updated) > j.every * (j.every <= HOUR ? 0.75 : 0.9);
}
/** Problems that have lasted long enough to tell somebody: three times the usual interval, at least a day and at most two weeks. */
export function overdue(jobs, manifest, now = Date.now()) {
  const out = [];
  for (const [id, j] of Object.entries(jobs)) {
    const m = manifest[id],
      patience = Math.min(Math.max(3 * j.every, DAY), 14 * DAY),
      old = t => t && now - Date.parse(t) > patience;
    if (!m) continue;
    if (m.ok === false && old(m.since))
      out.push({ id, source: j.source, since: m.since, error: m.error, copy: m.updated || null });
    else if (!j.after && m.updated && now - Date.parse(m.updated) > j.every + patience)
      out.push({ id, source: j.source, since: m.updated, error: 'It has not been fetched since then.', copy: m.updated });
    for (const [name, t] of Object.entries(m.lateSince || {}))
      if (old(t)) out.push({ id, source: `${name} (${id})`, since: t, error: 'This part does not answer.', copy: t });
  }
  return out;
}

/* ---------- files ---------- */
const readJSON = async f => JSON.parse(await fs.readFile(f, 'utf8'));
/** Written beside the old file first, so that a run that is cut off never leaves half a file. */
async function writeFile(f, body) {
  await fs.writeFile(f + '.new', body);
  await fs.rename(f + '.new', f);
}
/**
 * Takes over copies kept from earlier runs (`stored`) into the data folder that came with the code. Of two copies the one in the
 * shape this code expects wins, then the newer one. So a file corrected in the repository goes live at once.
 */
export async function takeStored(jobs, out, stored) {
  const mine = await readJSON(path.join(out, 'manifest.json')).catch(() => ({})),
    theirs = await readJSON(path.join(stored, 'manifest.json')).catch(() => ({})),
    took = [];
  for (const [id, j] of Object.entries(jobs)) {
    const a = await readJSON(path.join(out, id + '.json')).catch(() => null),
      b = await readJSON(path.join(stored, id + '.json')).catch(() => null);
    if (!b?.updated || !b.data) continue;
    // files written before envelopes carried their version have it in the manifest only
    const fits = (x, m) => (x.v || (m?.updated === x.updated && m?.v) || 1) === version(j),
      fa = !!a && fits(a, mine[id]),
      fb = fits(b, theirs[id]);
    // failed tries since then are worth knowing for both copies
    const { ok, error, tried, since, fails, source, url } = theirs[id] || {},
      trouble = ok === false && !(a && since < a.updated) ? { ok, error, tried, since, fails, source, url } : null;
    if (fa !== fb ? fa : a && a.updated >= b.updated) {
      if (trouble && mine[id]) Object.assign(mine[id], trouble);
      continue;
    }
    await fs.copyFile(path.join(stored, id + '.json'), path.join(out, id + '.json'));
    mine[id] = theirs[id]?.updated === b.updated ? theirs[id] : entry(id, j, b, { v: b.v });
    took.push(id);
  }
  await writeFile(path.join(out, 'manifest.json'), JSON.stringify(mine, null, 1));
  return took;
}
/** What the manifest says about a good copy. */
function entry(id, j, file, more) {
  const late = file.late?.length ? Object.fromEntries(file.late.map(n => [n, file.parts?.[n] || file.updated])) : undefined;
  return {
    updated: file.updated,
    source: j.source,
    url: j.url,
    group: j.group,
    every: Math.round(j.every / HOUR),
    after: j.after,
    count: countOf(file.data),
    ok: true,
    asOf: file.asOf,
    note: file.note,
    late: file.late,
    lateSince: late,
    ...more,
  };
}

/* ---------- running ---------- */
/**
 * jobs: { id: { group, every, source, url, min, keep, v, limit, after, missing(out), run({ prev, extra, out }) } }
 * `after` names a job whose file this one is made from: it gets that file's date, for it is no newer; `missing` says that something besides the JSON file is not there.
 * opts: out (data folder), only (names), group, fresh (names, or ['all'], to fetch even if not due), limit (ms for everything together)
 */
export async function runJobs(jobs, { out, only = [], group, fresh = [], limit = Infinity }) {
  await fs.mkdir(out, { recursive: true });
  const file = path.join(out, 'manifest.json');
  let manifest = await readJSON(file).catch(() => ({}));
  // How often a job runs stands in the code. A copy that was made before this was noted, or under another plan, would keep saying
  // something else until its job runs again, and that can take a year.
  const plan = JSON.stringify(manifest);
  for (const [id, j] of Object.entries(jobs))
    if (manifest[id]?.updated) Object.assign(manifest[id], { group: j.group, every: Math.round(j.every / HOUR), after: j.after });
  if (JSON.stringify(manifest) !== plan) await writeFile(file, JSON.stringify(manifest, null, 1));
  const due = [],
    followers = id => Object.keys(jobs).filter(k => jobs[k].after === id);
  for (const [id, j] of Object.entries(jobs)) {
    if (only.length ? !only.includes(id) : group && j.group !== group) continue;
    if (due.includes(j.after)) continue; // comes by itself after the job it is made from
    const wanted = only.length || fresh.includes('all') || fresh.includes(id);
    if (wanted || isDue(j, manifest[id], Date.now(), manifest[j.after]) || (await j.missing?.(out))) due.push(id);
  }
  // the quick hourly ones first, the slowest last, so that running out of time costs the least
  const rank = id => (jobs[id].limit || JOB_LIMIT) + (jobs[id].group === 'fast' ? 0 : 1);
  due.sort((a, b) => rank(a) - rank(b));
  const queue = [...due],
    results = [],
    all = new AbortController();
  const bell =
    limit < Infinity && setTimeout(() => all.abort(new Error('the time for this run was up, it will be tried again')), limit);
  // Saved after every job, so that a run that is cut off keeps what it has. Read again each time: another run may have written too.
  let saving = Promise.resolve();
  const save = (id, change) =>
    (saving = saving.then(async () => {
      manifest = await readJSON(file).catch(() => manifest);
      manifest[id] = change(manifest[id]);
      await writeFile(file, JSON.stringify(manifest, null, 1));
    }));
  async function one(id) {
    const j = jobs[id],
      t = Date.now(),
      took = () => ((Date.now() - t) / 1000).toFixed(1) + ' s';
    const own = new AbortController(),
      most = j.limit || JOB_LIMIT,
      timer = setTimeout(() => own.abort(new Error(`it took longer than ${Math.round(most / MINUTE)} minutes`)), most),
      signal = AbortSignal.any([own.signal, all.signal]);
    try {
      signal.throwIfAborted();
      const prev = await readJSON(path.join(out, id + '.json')).catch(() => null),
        same = prev && (prev.v || manifest[id]?.v || 1) === version(j) ? prev : null, // an older shape cannot be mixed in
        extra = {};
      const data = await new Promise((ok, no) => {
        signal.addEventListener('abort', () => no(signal.reason), { once: true });
        running.run({ signal }, () => j.run({ prev: same, extra, out })).then(ok, no);
      });
      tooFew(id, j, countOf(data), prev);
      const { updated, asOf } = (j.after && manifest[j.after]) || {},
        copy = { updated: updated || new Date().toISOString(), source: j.source, url: j.url, v: j.v, asOf, ...extra, data },
        body = JSON.stringify(copy);
      await writeFile(path.join(out, id + '.json'), body);
      await save(id, () => entry(id, j, copy, { bytes: Buffer.byteLength(body), v: j.v }));
      results.push({ id, ok: true, count: countOf(data), late: extra.late, took: took() });
      console.log(
        `ok   ${id.padEnd(12)} ${String(countOf(data)).padStart(7)} items ${(body.length / 1024).toFixed(0).padStart(6)} KB ${took()}`,
      );
    } catch (e) {
      const now = new Date().toISOString();
      await save(id, old => ({
        ...old,
        source: j.source,
        url: j.url,
        group: j.group,
        every: Math.round(j.every / HOUR),
        ok: false,
        error: e.message,
        tried: now,
        since: (old?.ok === false && old.since) || now,
        fails: (failing(j, old) && old.fails ? old.fails : 0) + 1,
      }));
      results.push({ id, ok: false, error: e.message, took: took() });
      console.warn(`FAIL ${id.padEnd(12)} ${e.message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (queue.length) {
        const id = queue.shift();
        await one(id);
        if (results.find(x => x.id === id).ok) for (const f of followers(id)) await one(f);
      }
    }),
  );
  clearTimeout(bell);
  await saving;
  console.log(`${results.filter(x => x.ok).length} of ${results.length} sources updated`);
  return { results, manifest };
}

/* ---------- telling people ---------- */
const cell = s =>
  String(s ?? '')
    .replace(/[|`<>@\r\n]+/g, ' ')
    .slice(0, 160);
const ago = (t, now) => {
  const h = (now - Date.parse(t)) / HOUR;
  return !t ? 'never' : h < 1 ? 'just now' : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`;
};
/** The table on the run's own page. */
export function summary(jobs, manifest, results, now = Date.now()) {
  const done = new Map(results.map(x => [x.id, x]));
  return [
    '## Sources',
    '',
    '| Source | This run | Items | Copy made | Content from |',
    '| --- | --- | ---: | --- | --- |',
    ...Object.entries(jobs)
      .map(([id, j]) => ({ id, j, m: manifest[id] || {}, x: done.get(id) }))
      .sort((a, b) => !!a.m.ok - !!b.m.ok || a.id.localeCompare(b.id))
      .map(({ id, j, m, x }) => {
        const state = !x
          ? m.ok === false
            ? `⚠ still failing: ${cell(m.error)}`
            : 'not due'
          : x.ok
            ? x.late
              ? `⚠ partly: no answer from ${cell(x.late.join(', '))}`
              : `fetched in ${x.took}`
            : `❌ failed: ${cell(x.error)}`;
        return `| ${id} (${cell(j.source).slice(0, 60)}) | ${state} | ${m.count ?? ''} | ${ago(m.updated, now)} | ${cell(m.asOf)} |`;
      }),
    '',
  ].join('\n');
}
/** The text of the issue that is opened when something has been wrong for long. Empty when nothing is. Holds dates, not ages, so it only changes when something changes. */
export function alarmText(late) {
  const l = late.map(x => {
    const made = x.copy && x.copy !== x.since ? ` The site shows the copy of ${x.copy.slice(0, 10)}.` : '';
    return `- **${cell(x.source)}**, since ${x.since.slice(0, 10)}. ${cell(x.error).replace(/[^.!?]$/, '$&.')}${made}`;
  });
  if (!l.length) return '';
  return [
    'The site is still published, but these parts have not been refreshed for a long time:',
    '',
    ...l,
    '',
    'Each is a job in `scripts/jobs/`; the newest run in the Actions tab shows the exact answer. This issue closes itself when everything works again.',
  ].join('\n');
}
/** Hands the results to GitHub Actions: the run page, warnings, and values for later steps. Does nothing elsewhere. */
export async function tellActions(jobs, manifest, results, env = process.env) {
  const alarm = alarmText(overdue(jobs, manifest));
  if (env.GITHUB_ACTIONS)
    for (const x of results)
      if (!x.ok) console.log(`::warning title=${x.id}::${cell(x.error)}. The older copy stays on the site.`);
      else if (x.late)
        console.log(`::warning title=${x.id}::No answer from ${cell(x.late.join(', '))}. Older data is used for them.`);
  if (env.GITHUB_STEP_SUMMARY) await fs.appendFile(env.GITHUB_STEP_SUMMARY, summary(jobs, manifest, results));
  if (env.GITHUB_OUTPUT) {
    const mark = randomUUID(),
      // jobs with files of their own that have a cache of their own
      made = id => (results.some(x => x.id === id && x.ok) ? 'new' : '');
    await fs.appendFile(
      env.GITHUB_OUTPUT,
      `changed=${results.length ? 'yes' : 'no'}\ncells=${made('cells')}\nsurv=${made('surv')}\nalarm<<${mark}\n${alarm}\n${mark}\n`,
    );
  }
  return alarm;
}
