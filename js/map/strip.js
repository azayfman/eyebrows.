// The line of buttons on the map: one for each thing that is shown. A press hides it, another one brings it back.
import { h, num } from '../core/dom.js';

/**
 * turn(id, on): shows or hides one. all(): hides everything, or brings back what was hidden that way.
 * update(list): list of { id, name, color, on, text }, in the order to show them.
 */
export function strip({ turn, all }) {
  const made = new Map(),
    everything = h('button', { type: 'button', class: 'pill all', onclick: all }),
    el = h(
      'div',
      { class: 'strip', role: 'group', 'aria-label': 'Shown on the map. Press one to hide it.', hidden: true },
      everything,
    );
  const button = id => {
    const n = h('span', { class: 'n' }),
      c = h('span', { class: 'c' }),
      b = h(
        'button',
        { type: 'button', class: 'pill', onclick: () => turn(id, b.getAttribute('aria-pressed') !== 'true') },
        h('i'),
        n,
        c,
      );
    return { b, n, c };
  };
  return {
    el,
    update(list, hidden) {
      el.hidden = !list.length;
      everything.textContent = hidden ? 'Show again' : 'Hide all';
      everything.disabled = !hidden && !list.some(l => l.on);
      for (const [id, { b }] of made)
        if (!list.some(l => l.id === id)) {
          b.remove();
          made.delete(id);
        }
      for (const l of list) {
        const m = made.get(l.id) || made.set(l.id, button(l.id)).get(l.id);
        m.b.style.setProperty('--lc', l.color);
        m.b.setAttribute('aria-pressed', l.on);
        m.b.title = `${l.on ? 'Hide' : 'Show'} ${l.name}`;
        m.n.textContent = l.name;
        m.c.textContent = !l.on ? '' : typeof l.text === 'number' ? num(l.text) : l.text || '';
      }
      // in the order of the list; what is in its place already is left alone, so that it keeps the focus
      list.forEach((l, i) => {
        const { b } = made.get(l.id);
        if (el.children[i + 1] !== b) el.insertBefore(b, el.children[i + 1] || null);
      });
    },
  };
}
