// How to fly: shown once by itself, and again with "?".
import { btn, h, set } from '../../core/dom.js';
import { get as pref, put } from '../../core/store.js';
import { credits } from './credits.js';

const MOUSE = [
    [['W', 'A', 'S', 'D'], 'fly'],
    ['Drag', 'look around'],
    [['Shift', 'Space'], 'faster, brake'],
    ['Wheel', 'closer, further'],
    [['/'], 'search'],
    ['Click', 'choose; twice: fly there'],
  ],
  KEYS = [
    [['Q', 'E'], 'down and up'],
    [['F'], 'fly to what is chosen'],
    [['B'], 'back to where you were'],
    [['Z', 'C'], 'tilt'],
    [['Home'], 'back to the Earth'],
    [['?'], 'this card'],
    [['Esc'], 'close, let go'],
  ],
  TOUCH = [
    ['Drag', 'look around'],
    ['Pinch', 'closer, further'],
    ['Tap', 'choose'],
    ['Tap twice', 'fly there'],
    ['Two fingers', 'glide sideways'],
    ['Round buttons', 'back, home, time, and a stick to fly'],
  ];
export function makeIntro(U, H) {
  const el = h('section', { class: 'uintro ug', 'aria-label': 'How to fly', tabindex: -1, hidden: true });
  let from = null;
  const table = list =>
    h(
      'dl',
      { class: 'ukeys' },
      list.map(([k, what]) => [h('dt', Array.isArray(k) ? k.map(x => h('kbd', x)) : h('b', k)), h('dd', what)]),
    );
  function open(first) {
    const touch = matchMedia('(pointer: coarse)').matches;
    from = document.activeElement;
    set(
      el,
      h('h2', { class: 'uname' }, first ? 'Welcome to the universe' : 'How to fly'),
      h(
        'p',
        { class: 'note' },
        'Everything is where it really is, in its true size. You fly slowly near a planet, and faster than light between the stars.',
      ),
      table(touch ? TOUCH : first ? MOUSE : [...MOUSE, ...KEYS]),
      !first && credits(),
      h(
        'div',
        { class: 'row' },
        btn(first ? 'Start' : 'Close', () => close(true), 'hot'),
        btn('Take a tour', () => (close(), H.open('tours'))),
      ),
    );
    el.hidden = false;
    H.changed();
    // on the first visit it only stands there; nobody has asked for it yet
    if (!first) el.focus({ preventScroll: true });
  }
  function close(back) {
    if (el.hidden) return false;
    put('universe.met', 1);
    el.hidden = true;
    H.changed();
    if (back) (from?.isConnected && H.root.contains(from) ? from : U.canvas).focus({ preventScroll: true });
    return true;
  }
  return {
    el,
    now: () => !el.hidden,
    open,
    close,
    toggle: () => (el.hidden ? open() : close(true)),
    first: () => pref('universe.met') || open(true),
  };
}
