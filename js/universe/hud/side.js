// The panels behind the buttons: places, tours, layers. One at a time; a sheet from below on a phone.
import { btn, compact, h, nextId } from '../../core/dom.js';
import { icon } from './icons.js';
import { makeSheet } from './sheet.js';

/** list: { id: { name, title, cls, build(body) -> { opened() } } }. Gives { els: the panels, buttons(ids), open(id), shut(back) }. cls: of its button. */
export function makeSide(U, H, list) {
  const all = new Map();
  let now = null;
  function shut(back) {
    if (!now) return false;
    const p = all.get(now);
    now = null;
    const inside = p.el.contains(document.activeElement);
    p.el.hidden = true;
    p.button.setAttribute('aria-expanded', false);
    H.root.classList.remove('sided');
    H.changed();
    if (back || inside) p.button.focus({ preventScroll: true });
    return true;
  }
  function open(id) {
    if (now === id) return;
    shut();
    const p = all.get(id);
    now = id;
    p.el.hidden = false;
    p.button.setAttribute('aria-expanded', true);
    H.root.classList.add('sided');
    p.sheet.to('half');
    p.part ||= list[id].build(p.body, p) || {};
    p.part.opened?.();
    H.changed();
  }
  for (const [id, { name, title, cls = 'sm ubtn' }] of Object.entries(list)) {
    const body = h('div', { class: 'ubody', id: nextId() }),
      head = h('h2', { class: 'utitle', tabindex: -1 }, title || name),
      el = h(
        'section',
        { class: 'uleft ug usheet', 'data-panel': id, 'aria-label': title || name, hidden: true },
        h(
          'header',
          h('div', { class: 'uwide' }, head),
          btn('Close', () => shut(true), 'sm ghost', { 'aria-label': 'Close ' + name }),
        ),
        body,
      ),
      round = cls === 'uround',
      button = btn([icon(id), !round && h('span', { class: 'tx' }, name)], () => (now === id ? shut(true) : open(id)), cls, {
        'aria-expanded': false,
        'aria-controls': body.id,
        'aria-label': round ? name : null, // the others have their name written on them
        title: name,
      });
    all.set(id, { el, body, head, button, sheet: makeSheet(U, el, { onshut: () => shut() }) });
  }
  return {
    els: [...all.values()].map(p => p.el),
    buttons: ids => ids.map(id => all.get(id)?.button).filter(Boolean),
    open,
    shut,
    now: () => now,
    part: id => all.get(id).part,
    /** On a phone the panel would lie over the picture one has just asked for. */
    away: () => compact() && shut(),
  };
}
