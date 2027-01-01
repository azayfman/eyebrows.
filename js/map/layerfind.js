// The box "Find a layer" at the top of the list of layers, and the buttons for the layers that were switched on lately.
import { h, set, btn, fold } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { LAYERS } from './layers.js';
import { swatch } from './marks.js';

const KEY = 'layers.lately';
/** Notes that the reader has switched a layer on. */
export const usedLayer = id => put(KEY, [id, ...pref(KEY, []).filter(x => x !== id)].slice(0, 12));

/* Every word has to be somewhere in the text, in the singular or the plural. */
const words = t =>
  fold(t)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(w => (w.length > 3 ? w.replace(/s$/, '') : w));
/**
 * groups: [{ el: the <details> of a group, name, rows: [{ id, el }] }], in the order of the list. more(text): what else fits, such as
 * the layers of other sections, as nodes, or nothing. Gives the box. While something is written in it, only what fits is shown.
 */
export function layerFinder(groups, more) {
  let also = {}, // everyday names of some layers, such as "northern lights" for the aurora
    open = null; // which groups were open before somebody typed
  const said = h('p', { class: 'note', role: 'status', hidden: true }),
    extra = h('div'),
    texts = new Map(),
    text = (id, group) => {
      const L = LAYERS[id];
      if (!texts.has(id))
        texts.set(
          id,
          fold(
            [L.name, L.note, group, ...(also[id] || []), ...(L.key || []).map(k => (typeof k[1] === 'string' ? k[1] : ''))]
              .filter(Boolean)
              .join(' | '),
          ),
        );
      return texts.get(id);
    },
    fits = (q, id, group) => q.every(w => text(id, group).includes(w)),
    box = h('input', {
      type: 'search',
      placeholder: 'Find a layer…',
      'aria-label': 'Find a layer',
      title: 'Looks through the names and the descriptions',
      autocomplete: 'off',
      enterkeyhint: 'search',
      onfocus: () =>
        import('../find-names.js').then(
          m => ((also = m.LAYERNAMES), texts.clear(), box.value && look()),
          () => {},
        ),
      oninput: () => look(),
      onkeydown: e => {
        if (e.key === 'Escape' && box.value) {
          e.stopPropagation();
          box.value = '';
          look();
        }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const first = groups.flatMap(g => g.rows).find(r => !r.el.hidden);
        (first?.el || extra).querySelector('input, button')?.focus();
      },
    });
  function look() {
    const q = words(box.value);
    if (!q.length) {
      if (!open) return;
      groups.forEach((g, i) => {
        g.el.hidden = false;
        g.el.open = open[i] || g.rows.some(r => r.el.querySelector('input').checked); // what was just switched on stays in sight
        for (const r of g.rows) r.el.hidden = false;
      });
      open = null;
      said.hidden = true;
      return set(extra);
    }
    open ||= groups.map(g => g.el.open);
    let n = 0;
    for (const g of groups) {
      let here = 0;
      for (const r of g.rows) {
        r.el.hidden = !fits(q, r.id, g.name);
        if (!r.el.hidden) here++;
      }
      g.el.hidden = !here;
      g.el.open = here > 0;
      n += here;
    }
    const rest = more((id, group) => fits(q, id, group), t => q.every(w => fold(t).includes(w))); // prettier-ignore
    set(extra, rest);
    said.hidden = n > 0 || !!extra.firstChild;
    said.textContent = said.hidden
      ? ''
      : 'No layer fits these words. The box at the top of the page looks through the whole app.';
  }
  return h('div', { class: 'layfind' }, box, said, extra);
}

/**
 * The layers that were switched on lately, as buttons that switch them on and off. ids: those this section can show. turn(id, on),
 * isOn(id). Gives { el, update }.
 */
export function latelyUsed(can, { turn, isOn }) {
  const l = pref(KEY, [])
    .filter(id => LAYERS[id] && can(id))
    .slice(0, 6);
  if (!l.length) return { el: null, update() {} };
  const all = l.map(id => [
    id,
    btn([h('i', { class: 'dot', style: { background: swatch(LAYERS[id]) } }), LAYERS[id].name], () => turn(id, !isOn(id)), 'sm'),
  ]);
  const update = () => all.forEach(([id, b]) => b.setAttribute('aria-pressed', String(isOn(id))));
  update();
  return {
    el: h(
      'div',
      { class: 'lately', role: 'group', 'aria-label': 'Used lately' },
      h('span', { class: 'fine' }, 'Used lately'),
      all.map(x => x[1]),
    ),
    update,
  };
}
