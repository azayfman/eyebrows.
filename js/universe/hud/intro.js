// How to fly: shown once by itself, and again with "?".
import { btn, h, set } from '../../core/dom.js';
import { get as pref, put } from '../../core/store.js';

const MOUSE = [
    [['W', 'A', 'S', 'D'], 'fly'],
    [['Q', 'E'], 'down and up'],
    [['Shift', 'Space'], 'faster, brake'],
    ['Drag', 'look around'],
    ['Wheel', 'closer and further'],
    ['Click', 'choose, twice: fly there'],
  ],
  KEYS = [
    [['/'], 'search'],
    [['F'], 'fly to what is chosen'],
    [['Home'], 'back to the Earth'],
    [['Esc'], 'close, let go'],
    [['?'], 'this card'],
  ],
  TOUCH = [
    ['Drag', 'look around'],
    ['Two fingers', 'pinch to fly closer or away, move them to glide sideways'],
    ['Tap', 'choose something'],
    ['Double tap', 'fly there'],
    ['Round button', 'a stick for flying freely'],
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
      h('h3', { class: 'uname' }, first ? 'Welcome to the universe' : 'How to fly'),
      h(
        'p',
        { class: 'note' },
        'Everything stands where it really is, in its true size. Your speed adapts: slow near a planet, far faster than light between the stars.',
      ),
      table(touch ? TOUCH : [...MOUSE, ...KEYS]),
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
    open,
    close,
    toggle: () => (el.hidden ? open() : close(true)),
    first: () => pref('universe.met') || open(true),
  };
}
