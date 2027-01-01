import { h, set, btn, modal, plural, ago, when, keepFile, pickFile, toast } from '../core/dom.js';
import { idb, get as pref, put, caseLock, casesOpen, damaged } from '../core/store.js';
import * as G from './model.js';
import { bus } from './model.js';
import { caseText, evidenceEntries, evidenceIn, zip } from './evidence.js';
import { parts, mark } from '../backup.js';
// Copies of everything: all cases with their evidence, and the settings (js/backup.js), in one ZIP file, back again, and a word when
// the last copy is old.
/* What is remembered about copies: { at: when everything was last saved, of: { case number: when it was last saved },
   mark: the reader's own lists as they were then, moved: when they were first seen to be others } */
const KEY = 'copied',
  EVERY = 'copy.days',
  known = () => ({ at: 0, of: {}, ...pref(KEY) });
const PLACE = 'highbrow.json'; // the file in the ZIP that says that it holds all cases
/** One case was saved to a file with everything in it. */
export function copied(c) {
  const k = known();
  put(KEY, { ...k, of: { ...k.of, [c.id]: Date.now() } });
  bus.dispatchEvent(new Event('copied'));
}
const filled = c => c.nodes?.length || c.summary || c.objective || c.qa?.length;
/**
 * { at: when everything was last saved, open: how many cases changed since their last copy, lists: whether watch words, starred
 * cameras or other lists did, since: when the oldest of these changed first }
 */
export async function lastCopy() {
  const k = known(),
    l = (await G.cases()).filter(c => filled(c) && c.updated > (k.of[c.id] || 0)),
    lists = mark() !== (k.mark || '');
  // nothing says when a list was changed, so the first look that finds it changed counts
  if (lists !== !!k.moved) put(KEY, { ...k, moved: (k.moved = lists ? Date.now() : undefined) });
  const since = [...l.map(c => k.of[c.id] || c.created || c.updated), ...(lists ? [k.moved] : [])];
  return { at: k.at, open: l.length, lists, since: since.length ? Math.min(...since) : 0 };
}
const safe = s =>
  String(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
/** Every case with its evidence, and the settings, as one ZIP file. pass: the keys too, locked with this passphrase. */
export async function packAll(pass) {
  await casesOpen();
  await G.flush();
  const cases = await G.cases(),
    files = await idb.all('files').catch(e => {
      if (e.name === 'Locked') throw e; // a copy without the evidence would look like a whole one
      return [];
    }),
    list = cases.map((c, i) => ({
      id: c.id,
      name: c.name || '',
      dir: `cases/${String(i + 1).padStart(3, '0')}-${safe(c.name || c.id) || c.id}/`,
    })),
    at = Date.now();
  const blob = await zip([
    [PLACE, JSON.stringify({ what: 'All cases of Highbrow', at, cases: list }, null, 1)],
    ...cases.flatMap((c, i) => [
      [list[i].dir + 'case.json', JSON.stringify(c, null, 1)],
      ...evidenceEntries(
        files.filter(f => f.case === c.id).sort((a, b) => b.at - a.at),
        list[i].dir,
      ),
    ]),
    ...(await parts(pass)),
  ]);
  return { blob, at, cases, files: files.filter(f => cases.some(c => c.id === f.case)).length, lost: damaged.size };
}
export async function saveAll(pass) {
  await casesOpen();
  toast('Preparing the copy…');
  const now = mark(),
    { blob, at, cases, files, lost } = await packAll(pass);
  if (!(await keepFile(`highbrow-${new Date(at).toISOString().slice(0, 10)}.zip`, blob))) return toast('Nothing was saved.');
  put(KEY, { at, of: Object.fromEntries(cases.map(c => [c.id, at])), mark: now });
  bus.dispatchEvent(new Event('copied'));
  toast(
    `Saved ${cases.length ? plural(cases.length, 'case') + (files ? ` with ${plural(files, 'evidence file')}` : '') + ' and ' : ''}your settings${pass ? ', with your keys locked' : ''}. “Load from a file” in Settings puts everything back, on any device.${lost ? ` But ${plural(lost, 'locked case or file', 'locked cases or files')} could not be read and ${lost === 1 ? 'is' : 'are'} not in the copy.` : ''}`,
    lost ? 'bad' : undefined,
  );
}
/** Adds the evidence that the case does not have yet. Gives the names of the files that did not fit. */
export async function addEvidence(files, id) {
  if (!files.length) return [];
  const have = new Set((await idb.list()).filter(f => f.case === id).map(f => f.sha + f.name)),
    lost = [];
  for (const f of files)
    if (!have.has(f.sha + f.name))
      try {
        await idb.put('files', { ...f, case: id });
      } catch {
        lost.push(f.name);
      }
  bus.dispatchEvent(new Event('files'));
  return lost;
}
/** Whether an unpacked ZIP is a copy of everything. */
export const isAll = all => all.has(PLACE);
/**
 * Puts the cases of such a copy into this browser. all: Map(path -> Blob). Nothing that is here is lost, whatever is chosen.
 * tell: gets the closing words, for a window that has more to say. name: what the file is called.
 */
export async function openAll(all, tell = toast, name = 'a copy of everything') {
  let info;
  try {
    info = JSON.parse(await all.get(PLACE).text());
  } catch {
    info = null;
  }
  if (!Array.isArray(info?.cases)) throw new Error('This file is not a copy of all cases, or it is damaged.');
  await casesOpen();
  await G.flush();
  const fresh = [],
    newer = [],
    older = [],
    bad = [];
  let same = 0;
  for (const x of info.cases)
    try {
      const o = JSON.parse(await caseText(all.get(x.dir + 'case.json'))),
        here = await idb.get('cases', o.id);
      if (!here || here.dropped) fresh.push({ o, x });
      else if (o.updated === here.updated || G.alike(here, o)) {
        same++;
        await evidence(x, here.id);
      } else (o.updated > here.updated ? newer : older).push({ o, x, here });
    } catch {
      bad.push(x.name || x.id || 'a case');
    }
  async function evidence(x, id) {
    const { files, bad: broken } = await evidenceIn(all, x.dir);
    bad.push(...(await addEvidence(files, id)), ...broken);
  }
  let how = 'instead';
  if (newer.length || older.length) {
    how = await ask(newer, older);
    if (!how) return false;
  }
  let put = 0;
  const store = async ({ o, x }, how) => {
    try {
      await evidence(x, await G.putCase(o, how, name));
      put++;
    } catch {
      bad.push(o.name || o.id);
    }
  };
  for (const f of fresh) await store(f, 'new');
  for (const f of newer)
    await store(
      how === 'both' ? { ...f, o: { ...f.o, name: `${f.o.name || f.o.id} (from the file)` } } : f,
      how === 'both' ? 'new' : 'instead',
    );
  if (how === 'both')
    for (const f of older) await store({ ...f, o: { ...f.o, name: `${f.o.name || f.o.id} (from the file)` } }, 'new');
  const left = how === 'both' ? 0 : older.length,
    words = [
      `${plural(put, 'case')} opened.`,
      same && `${plural(same, 'case was', 'cases were')} here already.`,
      left && `${plural(left, 'case is', 'cases are')} newer here and stayed as ${left === 1 ? 'it is' : 'they are'}.`,
      how === 'instead' && newer.length > 0 && 'What they replaced is in the bin for 30 days.',
    ]
      .filter(Boolean)
      .join(' ');
  if (bad.length && tell === toast)
    modal(
      'Not everything came through',
      h('p', words),
      h('p', 'These could not be read, did not fit into this browser, or do not match their fingerprint any more:'),
      h(
        'ul',
        bad.map(b => h('li', b)),
      ),
    );
  else
    tell(
      bad.length
        ? `${words} These could not be read, did not fit into this browser, or do not match their fingerprint any more: ${bad.join(', ')}.`
        : words,
    );
  return true;
}
/** What one copy of a case has that the other has not, in words, or ''. */
function lacks(a, b) {
  const less = (x, y) => {
      const ids = new Set(y?.map(v => v.id));
      return (x || []).filter(v => !ids.has(v.id));
    },
    items = less(a.nodes, b.nodes),
    links = less(a.edges, b.edges);
  return [
    items.length &&
      `${plural(items.length, 'item')} (${items
        .slice(0, 3)
        .map(n => n.label)
        .join(', ')}${items.length > 3 ? ', …' : ''})`,
    links.length && plural(links.length, 'link'),
  ]
    .filter(Boolean)
    .join(' and ');
}
const size = c =>
  `${plural(c.nodes?.length || 0, 'item')}, ${plural(c.edges?.length || 0, 'link')}, last changed ${when(c.updated)}`;
/** Asks what to do with a case from a file when the one of this number here says something else: 'instead', 'both' or null. */
export const askOne = (o, here) =>
  new Promise(ok => {
    let how = null;
    const [more, less] = [lacks(o, here), lacks(here, o)],
      age = Math.sign((o.updated || 0) - (here.updated || 0)),
      go = (t, v, cls) => btn(t, () => ((how = v), d.close()), cls),
      d = modal(
        'This case is here already',
        h('p', `“${here.name || here.id}” is on this device, and the copy in the file is not the same.`),
        h(
          'ul',
          h(
            'li',
            h('b', 'In the file: '),
            `${size(o)}${age > 0 ? ', which is newer' : ''}.`,
            more && h('div', { class: 'fine' }, `Only there: ${more}.`),
          ),
          h(
            'li',
            h('b', 'Here: '),
            `${size(here)}${age < 0 ? ', which is newer' : ''}.`,
            less && h('div', { class: 'fine' }, `Only here: ${less}.`),
          ),
        ),
        h(
          'p',
          { class: 'note' },
          'When you replace it, the one that is here now goes into the bin for 30 days, with its evidence.',
        ),
        h(
          'div',
          { class: 'row', style: { marginTop: '10px' } },
          go('Keep both', 'both', 'hot'),
          go('Replace the one here', 'instead'),
          go('Cancel', null),
        ),
      );
    d.addEventListener('close', () => ok(how));
  });
/** Asks what to do with cases that are in the file and here, but not alike. */
const ask = (newer, older) =>
  new Promise(ok => {
    let how = 'instead',
      done = false;
    const one = (v, t, s) =>
        h(
          'label',
          { class: 'ck' },
          h('input', { type: 'radio', name: 'how', checked: v === how, onchange: () => (how = v) }),
          h('span', t, h('div', { class: 'fine' }, s)),
        ),
      // the newer one is not always the one with more in it
      about = (l, old, now) => [
        h(
          'ul',
          l.slice(0, 8).map(f => {
            const only = lacks(f[old], f[now]);
            return h(
              'li',
              h('b', f.o.name || f.o.id),
              h('div', { class: 'fine' }, `In the file: ${size(f.o)}.`),
              h('div', { class: 'fine' }, `Here: ${size(f.here)}.`),
              only && h('div', { class: 'fine warn' }, `Only in the older one: ${only}.`),
            );
          }),
        ),
        l.length > 8 && h('p', { class: 'fine' }, `and ${l.length - 8} more`),
      ],
      d = modal(
        'Some of these cases are here already',
        newer.length > 0 && [h('p', 'Newer in the file:'), about(newer, 'here', 'o')],
        older.length > 0 && [h('p', 'Newer here:'), about(older, 'o', 'here')],
        h(
          'div',
          { role: 'radiogroup', 'aria-label': 'What to do', class: 'pickone' },
          one('instead', 'Use the newer one of each', 'An older case that is replaced goes into the bin for 30 days.'),
          one('both', 'Keep both', 'The ones from the file are added as cases of their own.'),
        ),
        h(
          'div',
          { class: 'row', style: { marginTop: '10px' } },
          btn(
            'Go on',
            () => {
              done = true;
              d.close();
              ok(how);
            },
            'hot',
          ),
          btn('Cancel', () => d.close()),
        ),
      );
    d.addEventListener('close', () => done || ok(null));
  });

/* ---- what is shown about it ---- */
const DAYS = { 7: 'after a week', 14: 'after two weeks', 30: 'after a month', 0: 'never' };
const days = () => (pref(EVERY, 14) in DAYS ? +pref(EVERY, 14) : 14);
const guard = f => () =>
  Promise.resolve()
    .then(f)
    .catch(e => toast(e.message, 'bad'));
const openFileAll = async () => {
  const f = await pickFile('.zip,.json');
  if (f) await (await import('./files.js')).openFile(f);
};
/** The buttons and the date of the last copy, for the Case desk, the graph and Settings. */
export function copyBox({ small = false, names = ['Save everything', 'Open everything'], pass } = {}) {
  const say = h('p', { class: 'fine', 'aria-live': 'polite' }),
    every = h(
      'select',
      { 'aria-label': 'Remind me', style: { width: 'auto', flex: 'none' }, onchange: () => put(EVERY, +every.value) },
      Object.entries(DAYS)
        .sort((a, b) => (+a[0] || 999) - (+b[0] || 999))
        .map(([k, t]) => h('option', { value: k, selected: +k === days() }, t)),
    ),
    draw = async () => {
      if (await caseLock.closed())
        return set(say, 'Your cases are locked. You are asked for the passphrase before they go into a file.');
      const k = await lastCopy();
      say.classList.toggle('warn', (k.open > 0 || k.lists) && !!days() && Date.now() - k.since > days() * 864e5);
      say.textContent =
        (k.at ? `Last copy of everything: ${ago(k.at)}.` : 'No copy of everything was saved yet.') +
        (k.open
          ? ` ${plural(k.open, 'case has', 'cases have')} changed since ${k.open === 1 ? 'its' : 'their'} last copy.`
          : '') +
        (k.lists && k.at
          ? ' Your watch words, stars or saved places have changed since.'
          : k.at && !k.open
            ? ' Nothing has changed since.'
            : '');
    },
    el = h(
      'div',
      { class: 'col' },
      !small &&
        !pass &&
        h(
          'p',
          { class: 'note' },
          'Cases are only kept in this browser. One file holds all of them with their evidence, and opens on any device.',
        ),
      h(
        'div',
        { class: 'row' },
        btn(
          names[0],
          guard(() => saveAll(pass?.())),
          'sm hot',
        ),
        btn(names[1], guard(openFileAll), 'sm'),
      ),
      say,
      !small && h('label', { class: 'ck' }, 'Remind me when changes are not copied', every),
    );
  const soon = () => el.isConnected && draw();
  for (const e of ['copied', 'saved', 'cases', 'dropped']) bus.addEventListener(e, soon);
  addEventListener('hb:cases', soon); // opened, or no longer locked
  draw().catch(() => set(say, ''));
  return el;
}
/** Says once in a while that changes are not in any file yet. */
export async function remind() {
  if (!days() || Date.now() - pref('copy.told', 0) < 3 * 864e5) return;
  const k = await lastCopy();
  if ((!k.open && !k.lists) || Date.now() - k.since < days() * 864e5) return;
  put('copy.told', Date.now());
  toast(
    `${k.open ? plural(k.open, 'case has', 'cases have') : 'Your watch words, stars or saved places have'} changes that are in no file yet. ${k.at ? `Your last copy of everything is from ${ago(k.at)}.` : 'You have not saved a copy of everything so far.'} This browser is the only place they are kept.`,
    'stay',
    { t: 'Save everything', run: guard(() => saveAll()) },
  );
}
