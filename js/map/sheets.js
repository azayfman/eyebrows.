// The board below the map, and on a phone the tabs that open the list of layers, the details or the board over it.
import { h, set, btn, compact } from '../core/dom.js';
import { BOARDS } from './boards.js';

/** S: the map view. P: its parts, see map.js. */
export function boardSheets(S, P) {
  const { map, el } = S,
    { box } = P;
  let visit = new AbortController(); // stops what the boards of the view just left were still doing
  const open = (tab, arg) => {
    const list = BOARDS[S.module],
      { signal } = visit;
    P.board.hidden = !list;
    setTimeout(P.travel.pad);
    el.classList.toggle('boardopen', !!list);
    boardBtn.hidden = true;
    if (!list) return;
    const full = v => {
      P.board.classList.toggle('full', v ?? !P.board.classList.contains('full'));
      return P.board.classList.contains('full');
    };
    P.board.replaceChildren(
      list({
        S,
        map,
        tab,
        arg,
        signal,
        alive: () => !signal.aborted,
        /** Moves the map from a board: a board that fills the screen makes room first. */
        go: (at, zoom) =>
          P.travel.leave(() => {
            full(false);
            sheet('');
            if (el.getBoundingClientRect().top < 0) scrollTo(0, 0); // a long board can have pushed the map off the screen
            P.bar.leap();
            P.travel.fly(at, Math.max(map.getZoom(), zoom || 0));
          }, P.travel.thisView()),
        /** Shows a place while the board stays as it is: in the middle of what it leaves free. zoom: a number, or a function that says it as
            in fly(). A phone asks such a function again when there is more or less room, like for a circle. */
        look: (at, zoom) => (compact() && typeof zoom === 'function' ? P.travel.circled({ at, zoom }) : P.travel.fly(at, zoom)),
        /** Shows a circle around a place, as large as fits. still: a board that fills the screen stays as it is. Nothing: lets go of it. */
        circle: (at, km, still) => {
          if (!at) return P.travel.shows(null);
          if (!still) full(false);
          P.travel.circled({ at, km });
        },
        /** Puts something beside the map, under a title of its own. Nothing: takes it away. */
        aside: (title, node) => {
          if (signal.aborted) return;
          P.aside.hidden = !node;
          P.aside.titleEl.textContent = title || '';
          if (node && node.parentNode !== P.aside.body) set(P.aside.body, node);
        },
        /** Asks for a spot on the map, in the middle of whatever the board does: { lat, lon }, or null. what: what it is for. */
        ask: async what => {
          full(false);
          if (compact()) sheet('');
          const at = await P.asker.ask(what);
          if (!signal.aborted && compact() && !el.dataset.sheet) sheet('board');
          return at;
        },
        sheet,
        full,
        /** Whether the board covers the map on a phone. */
        tall: v => P.board.classList.toggle('tall', v),
        hide: () => {
          P.board.hidden = true;
          el.classList.remove('boardopen');
          boardBtn.hidden = false;
          P.travel.pad();
        },
      }),
    );
    if (compact() && tab) {
      P.travel.anotherList();
      sheet('board');
    }
  };
  const boardBtn = btn('Show board', () => open(), 'sm boardbtn', { hidden: true });
  el.append(boardBtn);

  const mt = h(
    'div',
    { class: 'mobtabs' },
    [
      ['layers', 'Layers'],
      ['', 'Map'],
      ['details', 'Details'],
      ['board', 'Board'],
    ].map(([k, n]) => h('button', { type: 'button', 'data-k': k, onclick: () => sheet(k) }, n)),
  );
  el.append(mt);
  function sheet(k) {
    const was = el.dataset.sheet;
    el.dataset.sheet = k;
    mt.querySelectorAll('button').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.k === k);
      b.hidden = b.dataset.k === 'board' && !BOARDS[S.module];
    });
    if (k === 'board' && P.board.hidden) open();
    if (!compact()) return;
    if (k) P.asker.end(); // the map is covered now
    if (k !== 'board' || was === k || !box.clientWidth) return P.travel.pad();
    P.travel.listAgain();
  }
  return {
    open,
    sheet,
    /** Another section opens: what the boards of the last one were still doing ends. Gives the signal of the new one. */
    visit() {
      visit.abort();
      visit = new AbortController();
      return visit.signal;
    },
    signal: () => visit.signal,
  };
}
