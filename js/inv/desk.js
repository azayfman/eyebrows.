import { h, set, swapIn, toast, spinner, menu, plural, safeUrl } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import * as G from './model.js';
import { M, bus } from './model.js';
import { graphTab } from './graphtab.js';
import { watchCases } from './watch.js';
import { dateText } from './kinds.js';
import { saveMenu } from './files.js';
import { caseMenu } from './caselist.js';
import { remind } from './copies.js';
import { PARTS, tabbar } from './tabbar.js';
// The investigation section: its tabs, the open case, and what other parts of the site may call.
export { put2graph, runOn, lookup, recipe } from './jobs.js';
export { toMap, wayToMap } from './graphtab.js';
export { brief } from './questions.js';
/**
 * Puts something from another part of the site into the open case, with everything that is known about it. kind: see kinds.js.
 * o: { facts: { name: value }, url, lat, lon, zoomTo: how exact that is, see js/map/layers.js, note, from: who published it, at: when it
 * happened (not when it was looked at) }.
 * What is there already is recognised by its name together with its place, time and numbers.
 */
export async function sendToGraph(kind, label, o = {}) {
  await G.start();
  const had = new Set(M.c.nodes.map(n => n.id)),
    by = o.from || 'You',
    date = dateText(o.at);
  G.step(`adding “${label}”`);
  const n = G.add(kind, label, {
    note: o.note,
    lat: o.lat,
    lon: o.lon,
    zoomTo: o.zoomTo,
    by,
    facts: { ...o.facts, ...(date && { Date: date }) },
    url: safeUrl(o.url) && /^https?:/i.test(o.url) ? o.url : '',
  });
  if (n && !/^#\/investigate/.test(location.hash)) n.kept = Date.now(); // it stands in the list of what was saved
  G.changed();
  if (n) {
    G.pick([n.id]);
    const where = M.c.name ? `“${M.c.name}”` : 'your open case',
      fresh = !had.has(n.id);
    if (fresh) G.log(`You added “${n.label}”${by === 'You' ? '' : `, from ${by}`}`);
    toast(
      fresh ? `Saved to ${where}: ${n.label}` : `“${G.nameOf(n)}” is in ${where} already. Anything new about it was added.`,
      undefined,
      /^#\/investigate/.test(location.hash)
        ? undefined
        : { t: 'See the list', run: async () => (await import('./savedlist.js')).showSaved() },
    );
  }
  return n;
}

/* ---- the section with its tabs ---- */
const IDS = PARTS.flatMap(([, ...l]) => l.map(x => x[0]));
export async function desk() {
  await G.start();
  const made = {},
    making = {},
    id = h('button', {
      type: 'button',
      class: 'caseid',
      'aria-haspopup': 'menu',
      async onclick() {
        if (G.state.ok) return caseMenu(id);
        const r = id.getBoundingClientRect();
        menu(r.left, r.bottom + 4, await saveMenu(M.c));
      },
    }),
    hold = h('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } }),
    t = tabbar(x => (location.hash = '#/investigate/' + x), hold),
    el = h('div', { class: 'work' }, h('div', { class: 'subbar' }, t, id), hold);
  // whether the case is safe comes first, because the name is what gets cut when there is little room
  const badge = () => {
    const name = M.c.name || 'Unnamed investigation',
      s = !G.state.ok ? ['bad', 'Not saved'] : M.c.rev ? ['good', 'Saved'] : ['', 'New'];
    id.title = G.state.ok
      ? `${name}, ${M.c.id}. ${M.c.rev ? 'Saved on this device.' : 'Nothing to save yet.'} Press for another case, a new one or a copy.`
      : `${name}, ${M.c.id}. ${G.state.error} Press to save a copy in a file.`;
    set(
      id,
      h('span', { class: 'mark ' + s[0] }, s[1]),
      h('span', { class: 'nm' }, name),
      h('span', { class: 'down', 'aria-hidden': 'true' }),
    );
  };
  for (const e of ['open', 'case']) bus.addEventListener(e, badge);
  bus.addEventListener('saved', badge);
  let failed = 0;
  bus.addEventListener('unsaved', () => {
    badge();
    // the mark stays red; the words come once and then only now and again
    if (Date.now() - failed < 120e3) return;
    failed = Date.now();
    toast(`The case could not be saved. ${G.state.error} Use “Save a copy” to keep it in a file.`, 'bad', {
      t: 'Save a copy',
      run: () => id.click(),
    });
  });
  bus.addEventListener('gone', () => toast('This case was deleted in another tab. A new one was started.'));
  bus.addEventListener('binned', ({ bin, refuse, undo }) => {
    const c = M.c;
    toast(
      `${refuse ? 'Refused' : 'Deleted'} ${plural(bin.nodes.length, 'item')}${bin.edges.length ? ` and ${plural(bin.edges.length, 'link')}` : ''}.`,
      undefined,
      {
        t: 'Undo',
        run: () =>
          M.c === c ? G.putBack(bin, undo) : toast(`That was in “${c.name || c.id}”. Open it, and its Bin puts this back.`),
      },
    );
  });
  /* Undo works in the whole section. In a text field the keys belong to the text. */
  document.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (e.defaultPrevented || !el.isConnected || !(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y')) return;
    if (document.querySelector('dialog[open], .menu')) return;
    if (e.target.closest?.('input:not([type=checkbox], [type=radio], [type=range]), textarea, [contenteditable]')) return;
    e.preventDefault();
    const again = k === 'y' || e.shiftKey,
      what = again ? G.forth() : G.back();
    if (!what) toast(again ? 'Nothing to do again.' : 'Nothing to undo.');
    // on the graph one sees what happened
    else if (now !== 'graph') toast(`${again ? 'Done again' : 'Undone'}: ${what}`);
  });
  badge();
  watchCases();
  setTimeout(() => remind().catch(() => {}), 7000);
  async function make(x) {
    if (x === 'graph') return graphTab();
    if (x === 'case') return (await import('./case.js')).caseTab();
    if (x === 'geoint') return (await import('./geoint.js')).geoTab();
    if (x === 'media') return (await import('./media.js')).mediaTab();
    if (x === 'evidence') return (await import('./media.js')).evidenceTab();
    if (x === 'around') return (await import('./around.js')).aroundTab();
    if (x === 'tools') return (await import('./toolbox.js')).toolsTab();
    return (await import('./intel.js')).intelTab(x);
  }
  let now;
  return (section = {
    el,
    tab: x => made[x],
    async open(s) {
      const x = (now = IDS.includes(s) ? s : pref('inv.tab', 'graph'));
      put('inv.tab', x);
      t.pick(x);
      if (!made[x]) {
        swapIn(hold, spinner());
        try {
          made[x] = await (making[x] ||= make(x));
        } catch (e) {
          delete making[x];
          // usually a file that did not arrive; opening the tab again tries once more
          if (now === x)
            set(hold, h('p', { class: 'note bad', style: { padding: '14px' } }, `This tab could not be opened. ${e.message}`));
          return;
        }
      }
      if (now === x) {
        swapIn(hold, made[x]); // it returns as far down as it was left
        made[x].shown?.();
      }
    },
  });
}
let section;
/**
 * Searches in a tab as if the reader had typed there: ask('corporate', 'org', 'Boeing'). Without a text the cursor waits in the box.
 * On the graph, kind is one of the step by step lookups. at: { lat, lon } of a place. Whatever screen the reader is on, this tab is
 * shown, and its address stands there, so that “back” leads to where they were.
 */
export async function ask(tab, kind, text = '', at) {
  const away = location.hash.split('/')[1] !== 'investigate' || location.hash.split('/')[2] !== tab;
  if (away || !section)
    await new Promise(r => {
      // on the first visit this section has to be built, and when the cases are locked it is there only once they are open
      const there = () => section && (removeEventListener('hb:shown', there), r());
      addEventListener('hb:shown', there);
      if (away) location.hash = '#/investigate/' + tab;
    });
  await section.open(tab);
  section.tab(tab)?.ask?.(kind, text, at);
}
