// Lists of everything there is, by kind, with what was saved and where one has been.
import { btn, h, num, set, spinner } from '../../core/dom.js';
import { SOL, distance, place } from '../space.js';
import { GROUPS, NOTE } from './kinds.js';
import { away } from './words.js';

const STEP = 60;
export function lists(U, H, body, panel) {
  const top = h('ul', { class: 'uplain' }),
    title = panel.head;
  let view = null, // null: the kinds. Otherwise the id of the open list
    turn = 0,
    watch;

  const sunward = item => distance(place(SOL), item.at(U.days()) || place(SOL)),
    row = (item, { id = item?.id, name = item?.name, more } = {}) =>
      h(
        'li',
        h(
          'button',
          {
            type: 'button',
            class: 'urow',
            'data-id': id,
            onclick: () => {
              const x = item || H.resolve(id);
              if (!x)
                return H.say(
                  H.more() ? 'This one is still loading. Try again in a moment.' : 'This one is not in the universe here.',
                );
              H.away();
              H.go(x);
            },
          },
          h('i', { style: { '--c': item?.colour || '#b9a2e8' } }),
          h('span', { class: 't' }, name, more && h('small', more)),
          h('span', { class: 's' }, item ? away(U.cam.at, item, U.days()) : ''),
        ),
      );
  const group = (id, name, n, text) =>
    h(
      'li',
      h(
        'button',
        { type: 'button', class: 'urow', 'data-list': id, onclick: () => open(id, name) },
        h('span', { class: 't' }, name, text && h('small', text)),
        h('span', { class: 's' }, n == null ? '' : num(n)),
      ),
    );
  /** The list of all kinds. again: it is only brought up to date and stays where it is. */
  function kinds(again) {
    const from = again === true ? body.scrollTop : 0;
    view = null;
    turn++;
    watch?.disconnect();
    set(title, 'Places');
    set(
      top,
      group('saved', 'Saved', H.saved().length, 'Shared with the other parts of Astro'),
      group('visited', 'Where you have been', H.visited().length),
    );
    // in groups, from the Earth outwards
    const all = U.items.kinds().filter(k => k.n || k.soon),
      put = new Set(GROUPS.flatMap(g => g.kinds)),
      rest = all.filter(k => !put.has(k.id)),
      part = (name, text, l) =>
        l.length && [
          h('h3', { class: 'ugroup' }, name),
          text && h('p', { class: 'note' }, text),
          h(
            'ul',
            { class: 'uplain' },
            l.map(k => group(k.id, k.name, k.soon ? null : k.n, NOTE[k.id])),
          ),
        ];
    set(
      body,
      top,
      GROUPS.map(g => part(g.name, g.text, g.kinds.map(id => all.find(k => k.id === id)).filter(Boolean))),
      part('More', '', rest),
      H.loading() && spinner('More is on its way…'),
    );
    body.scrollTop = from;
  }
  async function open(id, name) {
    view = id;
    const mine = ++turn;
    watch?.disconnect();
    set(title, name);
    title.focus({ preventScroll: true });
    const list = h('ul', { class: 'uplain' }),
      end = h('div', { class: 'uend' }),
      back = btn(
        'All lists',
        () => {
          kinds();
          body.querySelector(`[data-list="${CSS.escape(id)}"]`)?.focus();
        },
        'sm',
      );
    set(body, back, list, end);
    body.scrollTop = 0;
    if (id === 'saved' || id === 'visited') {
      const l = H[id]();
      set(
        list,
        l.map(x => {
          const item = H.resolve(x);
          return row(item, { id: x, name: H.nameOf(x), more: item && H.kindOf(item) });
        }),
      );
      if (!l.length)
        set(
          end,
          h(
            'p',
            { class: 'note' },
            id === 'saved' ? 'Choose something and press Save to keep it here.' : 'Fly somewhere, and it is kept here.',
          ),
        );
      return;
    }
    let n = 0,
      busy = false,
      all = false;
    const more = async () => {
      if (busy || all || mine !== turn) return;
      busy = true;
      if (!n) set(end, spinner());
      try {
        const got = await U.items.list(id, n, STEP);
        // everybody knows the planets in their order from the Sun
        if (id === 'planet') got.sort((a, b) => sunward(a) - sunward(b));
        if (mine !== turn) return;
        n += got.length;
        all = got.length < STEP;
        list.append(...got.map(x => row(x, { more: x.lies })));
        set(end, !all && btn('Show more', more, 'sm'));
      } catch (e) {
        console.error(e);
        set(end, h('p', { class: 'err' }, 'This list could not be loaded. ', btn('Try again', more, 'sm')));
      } finally {
        busy = false;
      }
      // a tall screen may still show the end
      if (!all && mine === turn && end.getBoundingClientRect().top < body.getBoundingClientRect().bottom + 200) more();
    };
    watch = new IntersectionObserver(e => e.some(x => x.isIntersecting) && more(), { root: body, rootMargin: '300px' });
    watch.observe(end);
    more();
  }
  for (const e of ['layer', 'more', 'complete'])
    U.on(e, () => view === null && !panel.el.hidden && !body.contains(document.activeElement) && kinds(true));
  return {
    opened() {
      if (view === null || view === 'saved' || view === 'visited') view ? open(view, title.textContent) : kinds();
    },
    kinds,
    /** The list of one kind, asked for from elsewhere. */
    open,
  };
}
