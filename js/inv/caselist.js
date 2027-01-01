import { h, set, btn, modal, menu, panel, pickFile, plural, ago, when, debounce, num, table, toast } from '../core/dom.js';
import { idb, caseLock } from '../core/store.js';
import * as G from './model.js';
import { M, bus } from './model.js';
import { bytes } from './evidence.js';
import { copyName, saveMenu, openFile, OPENS } from './files.js';
import { copyBox } from './copies.js';
import { showBin } from './bin.js';
// The investigations on this device: the list on the first page of the Case desk, the menu on the name of the open one, and what can
// be done with a whole case.

export const caseName = c => c.name || 'Unnamed investigation';
const done = c => c.status === 'Closed';
/**
 * Draws a part of the screen again because something else has changed. What is being typed stays as it is, the keyboard stays on the
 * button it was on, and a table keeps the order that was chosen.
 */
export async function anew(el, draw) {
  const was = el.contains(document.activeElement) && document.activeElement,
    words = x => x.getAttribute('aria-label') || (x.closest('label') || x).textContent,
    k = was && words(was),
    th = el.querySelector('th[aria-sort]'),
    way = th?.getAttribute('aria-sort'),
    col = th && [...th.parentNode.children].indexOf(th);
  if (was && was.matches('input:not([type=checkbox]), textarea, select')) return;
  await draw();
  const now = th && !th.isConnected && el.querySelectorAll('th')[col];
  for (let i = 0; now && i < 2 && now.getAttribute('aria-sort') !== way; i++) now.querySelector('button')?.click();
  if (was && !was.isConnected && document.activeElement === document.body)
    [...el.querySelectorAll('button, input, summary, [tabindex]')].find(x => words(x) === k)?.focus({ preventScroll: true });
}
/** All cases, those that are closed at the end, the newest change first. */
export const sorted = async () => (await G.cases()).sort((a, b) => done(a) - done(b));
/** The state of a case, when it is not simply open. */
export const stateTag = c =>
  c.status && c.status !== 'Open' && h('span', { class: `tag state ${done(c) ? 'closed' : 'held'}` }, c.status);

/** Lets the reader choose a case file and opens it. Gives whether one was opened. */
export async function openPicked() {
  const f = await pickFile(OPENS, true);
  if (!f.length) return false;
  try {
    return (await openFile(f)) !== false;
  } catch (e) {
    toast(e.message, 'bad');
    return false;
  }
}
/** The ways to save a case. The picture of the graph can only be made of the one that is open. */
export async function saveWays(id) {
  await G.flush();
  const c = id === M.c.id ? M.c : await G.grab(id);
  if (!c) return [];
  return saveMenu(
    c,
    c === M.c && (async () => (await import('./graph.js')).graphPicture({ only: null, most: 7000, big: 1, names: Infinity })),
  );
}
/** Makes a second copy of a case with its evidence. Gives its number. */
export async function duplicate(id) {
  await G.flush();
  const o = await idb.get('cases', id);
  if (!o) throw new Error('This case is not here any more.');
  const at = Date.now(),
    name = await copyName(o),
    now = await G.putCase({
      ...o,
      name,
      created: at,
      updated: at,
      auto: false, // or every item that is watched would be looked up twice
      bin: [],
      jobs: [],
      log: [...(o.log || []), { t: at, text: `Copied from “${caseName(o)}”, ${o.id}` }],
    });
  let lost = 0;
  for (const f of await idb.files(id)) await idb.put('files', { ...f, id: crypto.randomUUID(), case: now }).catch(() => lost++);
  if (lost)
    toast(
      `${plural(lost, 'evidence file')} did not fit in this browser and ${lost === 1 ? 'is' : 'are'} missing in the copy.`,
      'bad',
    );
  return now;
}
/** Asks before a case is deleted, and says what goes with it. */
export async function askDelete(c, then = () => {}) {
  const n = (await idb.list().catch(() => [])).filter(f => f.case === c.id).length,
    d = modal(
      'Delete this investigation?',
      h(
        'p',
        `“${c.name || c.id}” with ${plural(c.nodes.length, 'item')}${n ? ` and ${plural(n, 'evidence file')}` : ''} will be taken off the list. You can put it back from the bin for 30 days. After that it is gone for good.`,
      ),
      h(
        'div',
        { class: 'row', style: { marginTop: '12px' } },
        btn(
          'Delete it',
          async () => {
            try {
              await G.dropCase(c.id);
              toast(`Deleted “${c.name || c.id}”.`, undefined, {
                t: 'Undo',
                run: async () => {
                  await G.undropCase(c.id);
                  await G.open(c.id);
                },
              });
            } catch (e) {
              toast(`It could not be deleted. ${e.message}`, 'bad');
            }
            d.close();
            then();
          },
          'bad',
        ),
        btn('Keep it', () => d.close()),
      ),
    );
}
/** Shows a page of the Case desk. */
const caseDesk = async page => {
  location.hash = '#/investigate/case';
  (await import('./desk.js')).ask('case', page);
};
/** The open case stays as it is, and its copy is open from now on. */
const twice = async () => {
  try {
    const was = caseName(M.c);
    if (await G.open(await duplicate(M.c.id))) toast(`This is the copy now. “${was}” stays as it was.`);
  } catch (e) {
    toast(e.message, 'bad');
  }
};
const joinIn = async () => (await import('./bring.js')).join().catch(e => toast(e.message, 'bad'));
const lockUp = async () => (await import('../caselock.js')).lockNow().catch(e => toast(e.message, 'bad'));
/** The menu on the name of the open case: another one, a new one, or a copy of this one. */
export async function caseMenu(at) {
  const l = (await sorted()).filter(c => c.id !== M.c.id),
    r = at.getBoundingClientRect(),
    open = items => menu(r.left, r.bottom + 4, items);
  open([
    { head: caseName(M.c) },
    { t: 'Name, question and state', run: () => caseDesk('over') },
    { t: 'Save a copy…', run: async () => open(await saveWays(M.c.id)) },
    M.c.nodes.length > 0 && { t: 'Duplicate this case', run: twice },
    l.length > 0 && { t: 'Join another case into this one…', run: joinIn },
    l.length > 0 && { head: 'Open another' },
    ...l.slice(0, 7).map(c => ({ t: caseName(c), s: done(c) ? 'Closed' : ago(c.updated), run: () => G.open(c.id) })),
    { t: 'All cases', s: num(l.length + (M.c.rev ? 1 : 0)), run: () => caseDesk('all') },
    { head: 'Start' },
    { t: 'New investigation', run: () => G.fresh() },
    { t: 'Open a file…', run: openPicked },
    caseLock.on() && { t: 'Lock my cases', run: lockUp },
  ]);
}

const sizes = new Map(); // case and its version -> how long it is when written down
const sizeOf = (c, files) => {
  const k = `${c.id} ${c.rev} ${c.updated}`;
  if (!sizes.has(k)) sizes.set(k, JSON.stringify(c).length);
  return sizes.get(k) + files.filter(f => f.case === c.id).reduce((s, f) => s + (f.size || 0), 0);
};
/** The list of all cases. view(): shows the one that is open now. */
export function caseList(view) {
  const box = h('div'),
    find = h('input', { type: 'search', placeholder: 'Find a case', 'aria-label': 'Find a case' }),
    state = h(
      'select',
      { 'aria-label': 'Which cases', style: { width: 'auto' } },
      ['All states', 'Open', 'On hold', 'Closed'].map(x => h('option', { value: x === 'All states' ? '' : x }, x)),
    ),
    filters = h('div', { class: 'row', hidden: true }, h('div', { class: 'grow' }, find), state);
  const act = f => async e => {
    e.stopPropagation(); // the row itself opens the case
    const b = e.currentTarget,
      had = document.activeElement === b,
      name = b.getAttribute('aria-label');
    b.disabled = true;
    try {
      await f(b.getBoundingClientRect());
    } catch (x) {
      toast(x.message, 'bad');
    }
    b.disabled = false;
    // a button that was switched off loses the keyboard, and the list may have been drawn again meanwhile
    if (had && document.activeElement === document.body)
      [...box.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === name)?.focus({ preventScroll: true });
  };
  const go = async c => {
    if (c.id === M.c.id || (await G.open(c.id))) view();
  };
  let turn = 0;
  async function draw() {
    const mine = ++turn,
      all = await sorted(),
      files = await idb.list().catch(() => []);
    if (mine !== turn) return; // a newer one is on its way
    const q = find.value.trim().toLowerCase(),
      l = all.filter(
        c =>
          (!state.value || (c.status || 'Open') === state.value) &&
          (!q || `${c.name} ${c.id} ${c.group || ''} ${c.objective || ''}`.toLowerCase().includes(q)),
      );
    filters.hidden = all.length < 6 && !all.some(c => c.status && c.status !== 'Open');
    if (!all.length)
      return set(
        box,
        h(
          'p',
          { class: 'note' },
          'No investigation yet. Press “New”, or add something on the Graph, and it is saved here by itself.',
        ),
        h(
          'div',
          { class: 'row' },
          btn('Open an example case', async () => (await (await import('./sample.js')).openSample()) && view(), 'sm'),
        ),
      );
    set(
      box,
      l.length
        ? table(
            [
              {
                t: 'Case',
                sort: c => caseName(c).toLowerCase(),
                f: c => [
                  h('b', { class: 'name' }, caseName(c)),
                  c.id === M.c.id && [' ', h('span', { class: 'tag' }, 'Current')],
                  c.objective &&
                    h('div', { class: 'fine' }, c.objective.length > 110 ? c.objective.slice(0, 108) + '…' : c.objective),
                  h('div', { class: 'fine' }, c.group ? `${c.id}, in “${c.group}”` : c.id),
                ],
              },
              { t: 'State', sort: c => c.status || 'Open', f: c => stateTag(c) || h('span', { class: 'state' }, 'Open') },
              {
                t: 'Items',
                n: 1,
                sort: c => c.nodes.length,
                f: c => [num(c.nodes.length), h('span', { class: 'unit' }, c.nodes.length === 1 ? ' item' : ' items')],
              },
              { t: 'Size', n: 1, sort: c => sizeOf(c, files), f: c => bytes(sizeOf(c, files)) },
              { t: 'Last change', sort: c => c.updated, f: c => h('span', { title: when(c.updated) }, ago(c.updated)) },
              {
                t: '',
                f: c =>
                  h(
                    'div',
                    { class: 'row' },
                    btn(
                      'Save a copy',
                      act(async r => menu(r.left, r.bottom + 4, await saveWays(c.id))),
                      'sm',
                      { 'aria-haspopup': 'menu', 'aria-label': `Save a copy of ${caseName(c)}` },
                    ),
                    btn(
                      'Duplicate',
                      act(async () => {
                        await duplicate(c.id);
                        toast(`“${caseName(c)}” is there twice now. The second one is called “(copy)”.`);
                      }),
                      'sm',
                      { 'aria-label': `Duplicate ${caseName(c)}` },
                    ),
                    btn(
                      'Delete',
                      act(() => askDelete(c, draw)),
                      'sm ghost bad',
                      { 'aria-label': `Delete ${caseName(c)}` },
                    ),
                  ),
              },
            ],
            l,
            { onpick: go, label: 'Investigations' },
          )
        : h('p', { class: 'note' }, 'No case fits.'),
    );
    box.firstChild.classList?.add('cases');
  }
  const bin = btn('Bin', showBin, 'sm', { title: 'Deleted items and investigations, for 30 days' });
  find.oninput = debounce(draw, 150);
  state.onchange = draw;
  const later = debounce(() => el.isConnected && anew(box, draw), 300);
  for (const e of ['saved', 'cases', 'dropped', 'open', 'files']) bus.addEventListener(e, later);
  const el = h(
    'div',
    { class: 'col' },
    panel(
      'Investigations',
      h(
        'div',
        { class: 'col' },
        h(
          'div',
          { class: 'row' },
          btn('New', async () => (await G.fresh()) && view(), 'hot'),
          btn('Open a file', async () => (await openPicked()) && view()),
          btn('Join cases…', joinIn, '', { title: 'Takes everything of another case into the open one' }),
          h('span', { class: 'grow' }),
          bin,
        ),
        filters,
        box,
      ),
      { hide: false },
    ),
    panel('All investigations in one file', copyBox({ small: true }), { hide: false }),
  );
  el.draw = draw;
  return el;
}
