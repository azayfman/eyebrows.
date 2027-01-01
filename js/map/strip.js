// The line of buttons on the map: one for each thing that is shown. A press hides it, another one brings it back.
import { h, num } from '../core/dom.js';

const KEEP = 2; // hidden ones that stay, so that a slip of the finger is easily undone
/**
 * What the line shows: everything that is on, then the last few that were hidden, the newest first. offAt: when each was hidden.
 * hidden: the ids that "Hide all" took away. Then these stand there, because one may want back a single one of them.
 */
export const arrange = (list, offAt, hidden) =>
  hidden
    ? list.filter(l => l.on || hidden.includes(l.id))
    : [
        ...list.filter(l => l.on),
        ...list
          .filter(l => !l.on)
          .sort((a, b) => (offAt.get(b.id) || 0) - (offAt.get(a.id) || 0))
          .slice(0, KEEP),
      ];
/**
 * turn(id, on): shows or hides one. all(): hides everything, or brings back what was hidden that way.
 * update(list, hidden, all): list of { id, name, color, sign, wide, on, text }; sign: what stands in place of its colour, wide: how many shapes
 * are in it (see marks.js); hidden: the ids that "Hide all" took away, if it did; all: what the button for everything does now, in words.
 * An item with act is no layer but a button after the one before it: { id, name, says, icon, on: true, act }. act() runs when it is pressed.
 * offer(text, f): one more button before all others, which is no layer: f() runs when it is pressed. Without a text it goes away.
 */
export function strip({ turn, all }) {
  const made = new Map(),
    was = new Map(), // id -> whether it was on
    offAt = new Map(); // id -> the how-manieth change it was
  let clock = 0,
    useful = false, // whether the button for everything does something
    extra = null; // the button of offer()
  const everything = h('button', { type: 'button', class: 'pill all', onclick: all }),
    row = h('div', { class: 'pills', role: 'group', 'aria-label': 'Shown on the map. Press one to hide it.' }, everything),
    // with fingers one pushes the row itself, so these are only for a mouse. The keyboard reaches every button without them
    arrow = (way, text) =>
      h(
        'button',
        {
          type: 'button',
          class: 'push ' + (way < 0 ? 'left' : 'right'),
          title: text,
          'aria-hidden': 'true',
          tabindex: -1,
          onclick: () => row.scrollBy({ left: way * Math.max(120, row.clientWidth * 0.75), behavior: 'smooth' }),
        },
        way < 0 ? '‹' : '›',
      ),
    el = h('div', { class: 'strip', hidden: true }, row, arrow(-1, 'The buttons before these'), arrow(1, 'More buttons'));
  const button = id => {
    const n = h('span', { class: 'n' }),
      c = h('span', { class: 'c' }),
      b = h(
        'button',
        { type: 'button', class: 'pill', onclick: () => (m.act ? m.act() : turn(id, b.getAttribute('aria-pressed') !== 'true')) },
        h('i'),
        n,
        c,
      ),
      m = { b, n, c };
    return m;
  };
  /* The ends melt away where there is more to see behind them. */
  const ends = () => {
    el.classList.toggle('before', row.scrollLeft > 4);
    el.classList.toggle('after', row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
  };
  row.addEventListener('scroll', ends, { passive: true });
  new ResizeObserver(() => requestAnimationFrame(ends)).observe(row);
  // an ordinary mouse wheel only goes up and down, and this row only sideways
  row.addEventListener(
    'wheel',
    e => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || row.scrollWidth <= row.clientWidth) return;
      e.preventDefault();
      row.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 30 : 1);
    },
    { passive: false },
  );
  return {
    el,
    offer(text, f) {
      if (text && text === extra?.textContent) return void (extra.onclick = f);
      if (!text && !extra) return;
      extra?.remove();
      extra = text ? h('button', { type: 'button', class: 'pill hot', onclick: f }, text) : null;
      if (extra) row.prepend(extra);
      el.hidden = !extra && !made.size && !useful;
      if (extra) row.scrollTo({ left: 0 });
      ends();
    },
    update(items, hidden, all = hidden ? 'Show again' : 'Hide all') {
      let came = false;
      for (const { id, on } of items) {
        if (was.get(id) === on) continue;
        came ||= on;
        if (was.has(id) && !on) offAt.set(id, ++clock);
        was.set(id, on);
      }
      const list = arrange(items, offAt, hidden),
        held = document.activeElement;
      useful = all !== 'Hide all' || list.some(l => l.on);
      el.hidden = !list.length && !extra && !useful;
      everything.textContent = all;
      everything.disabled = !useful;
      for (const [id, { b }] of made)
        if (!list.some(l => l.id === id)) {
          b.remove();
          made.delete(id);
        }
      for (const l of list) {
        const m = made.get(l.id) || made.set(l.id, button(l.id)).get(l.id);
        m.n.textContent = l.name;
        if (l.act) {
          m.act = l.act;
          m.b.classList.add('play');
          m.b.firstChild.textContent = l.icon;
          m.b.title = l.says;
          m.b.setAttribute('aria-label', l.says);
          continue;
        }
        m.b.style.setProperty('--lc', l.color);
        l.sign ? m.b.style.setProperty('--lm', l.sign) : m.b.style.removeProperty('--lm');
        m.b.classList.toggle('shapes', !!l.wide);
        m.b.style.setProperty('--n', l.wide || 1);
        m.b.setAttribute('aria-pressed', l.on);
        m.b.title = `${l.on ? 'Hide' : 'Show'} ${l.name}`;
        m.c.textContent = !l.on ? '' : typeof l.text === 'number' ? num(l.text) : l.text || '';
      }
      // in the order of the list; what is in its place already is left alone, so that it keeps the focus
      const from = [...row.children].indexOf(everything) + 1;
      list.forEach((l, i) => {
        const { b } = made.get(l.id),
          there = row.children[from + i];
        if (there !== b) row.insertBefore(b, there || null);
      });
      // a button that moved to another place would lose the keyboard
      if (el.contains(held) && document.activeElement !== held) held.focus({ preventScroll: true });
      if (came) row.scrollTo({ left: 0 });
      ends();
    },
  };
}
