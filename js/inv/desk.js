import { h, set, swapIn, toast, tabs, spinner } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import * as G from './model.js';
import { M, bus } from './model.js';
import { graphTab } from './graphtab.js';
import { watchCases } from './watch.js';
// The investigation section: its tabs, the open case, and what other parts of the site may call.
export { put2graph, runOn, lookup, recipe } from './jobs.js';
export { toMap } from './graphtab.js';
export { brief } from './questions.js';
/** Puts something from another part of the site on the graph of the open case. o: { from, note, lat, lon, facts, url }. */
export async function sendToGraph(kind, label, o = {}) {
  await G.start();
  const had = M.c.nodes.length;
  G.step(`adding “${label}”`);
  const n = G.add(kind, label, { note: o.note, lat: o.lat, lon: o.lon, by: o.from || 'You', facts: o.facts, url: o.url });
  G.changed();
  if (n) {
    G.pick([n.id]);
    const where = M.c.name ? ` of “${M.c.name}”` : '';
    toast(M.c.nodes.length > had ? `Added to the graph${where}` : `“${n.label}” is on the graph${where} already`);
  }
  return n;
}

/* ---- the section with its tabs ---- */
const TABS = [
  ['case', 'Case desk'],
  ['graph', 'Graph'],
  ['identity', 'Identity intel'],
  ['network', 'Network intel'],
  ['socmint', 'Socmint'],
  ['geoint', 'Geoint'],
  ['media', 'Media forensics'],
  ['corporate', 'Corporate intel'],
  ['threat', 'Threat intel'],
  ['newsint', 'Newsint'],
  ['marint', 'Marint'],
  ['airint', 'Airint'],
  ['evidence', 'Evidence room'],
  ['tools', 'Tools'],
];
export async function desk() {
  await G.start();
  const made = {},
    making = {},
    id = h('div', { class: 'caseid' }),
    hold = h('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } }),
    t = tabs(TABS, 'graph', x => (location.hash = '#/investigate/' + x), { of: hold }),
    el = h('div', { class: 'work' }, h('div', { class: 'subbar' }, t, id), hold);
  const badge = () => {
    id.title = `${M.c.id}  ${M.c.name || 'Unnamed investigation'}`; // it is cut short when there is little room
    set(
      id,
      h('b', M.c.id),
      '  ',
      M.c.name || 'Unnamed investigation',
      '. ',
      G.state.ok ? 'Saved on this device' : h('b', { class: 'bad' }, 'Not saved'),
    );
  };
  for (const e of ['open', 'case']) bus.addEventListener(e, badge);
  bus.addEventListener('saved', badge);
  bus.addEventListener('unsaved', () => {
    badge();
    toast(`The case could not be saved. ${G.state.error} Use “Save a copy” to keep it in a file.`, 'bad');
  });
  bus.addEventListener('gone', () => toast('This case was deleted in another tab. A new one was started.'));
  badge();
  watchCases();
  async function make(x) {
    if (x === 'graph') return graphTab();
    if (x === 'case') return (await import('./case.js')).caseTab();
    if (x === 'geoint') return (await import('./geoint.js')).geoTab();
    if (x === 'media') return (await import('./media.js')).mediaTab();
    if (x === 'evidence') return (await import('./media.js')).evidenceTab();
    if (x === 'tools') return (await import('./toolbox.js')).toolsTab();
    return (await import('./intel.js')).intelTab(x);
  }
  let now;
  return (section = {
    el,
    tab: x => made[x],
    async open(s) {
      const x = (now = TABS.some(q => q[0] === s) ? s : pref('inv.tab', 'graph'));
      put('inv.tab', x);
      t.pick(x);
      [...t.children]
        .find(b => b.getAttribute('aria-selected') === 'true')
        ?.scrollIntoView({ inline: 'center', block: 'nearest' });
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
 * On the graph, kind is one of the step by step lookups.
 */
export async function ask(tab, kind, text = '') {
  await section.open(tab);
  section.tab(tab)?.ask?.(kind, text);
}
