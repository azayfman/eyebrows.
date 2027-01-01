// What is shown, how finely it is drawn, and sound.
import { btn, compact, h, set } from '../../core/dom.js';
import { get as pref, put } from '../../core/store.js';
import { LAYERS } from '../layers.js';
import { SIZE, saving } from '../level.js';
import { makeSound } from './sound.js';

const LEVELS = [
  ['auto', 'Automatic'],
  ['low', 'Low: old devices'],
  ['medium', 'Medium: phones'],
  ['high', 'High: computers'],
];
/** Switches that are no layer of their own. Layers that draw such things look at U.show and hear the event "layer". */
export function toggle(U, id, yes) {
  U.show[id] = yes;
  put('universe.show', U.show);
  U.emit('layer', id);
  U.wake();
}
export function layers(U, H, body) {
  const box = h('div', { class: 'uticks' }),
    note = h('p', { class: 'fine' }),
    sound = makeSound(U),
    tick = (id, name, on, f) => {
      const i = h('input', { type: 'checkbox', checked: on, 'data-layer': id, onchange: () => f(i.checked) });
      return h('label', { class: 'ck' }, i, name);
    },
    level = h(
      'select',
      { 'aria-label': 'Level of detail', onchange: () => (put('universe.level', level.value), offer()) },
      LEVELS.map(([v, n]) => h('option', { value: v }, v === 'auto' && U.q.auto ? `${n}: ${U.q.name} here` : n)),
    ),
    save = tick(
      'save',
      'Save data: smaller maps, fewer faint stars and galaxies',
      saving(),
      yes => (put('universe.save', yes), offer()),
    ),
    much = h('p', { class: 'fine num' }),
    again = h('div', { role: 'status' });
  level.value = pref('universe.level', 'auto');
  const wants = () => level.value + saving(),
    began = wants(),
    offer = () => {
      const [first, all] = SIZE[saving() ? 'save' : level.value === 'auto' ? U.q.name : level.value],
        // what was found out about this device meanwhile
        found = U.q.next && level.value === 'auto' && wants() === began;
      much.textContent = `About ${first} MB when it opens, and ${all} MB more when you fly out to the galaxies.`;
      set(
        again,
        (wants() !== began || found) &&
          h(
            'p',
            { class: 'note' },
            found && `The level “${U.q.next}” suits this device better. `,
            'This counts from the next time you open the universe. ',
            btn('Open it again now', () => U.again(), 'sm'),
          ),
      );
    };
  function draw() {
    // the switch that is being used must stay where it is
    const had = document.activeElement?.dataset?.layer;
    set(
      box,
      tick('names', 'Names', U.show.names !== false, yes => (toggle(U, 'names', yes), H.names.names(yes))),
      tick('orbits', 'Orbits', U.show.orbits !== false, yes => toggle(U, 'orbits', yes)),
      LAYERS.map(([id]) => U.layers.get(id))
        .filter(l => l?.name)
        .flatMap(l => [
          tick(l.id, l.name, l.shown, yes => U.setLayer(l.id, yes)),
          // otherwise they are only a fine haze that leaves the Earth free
          l.id === 'satellites' && tick('kinds', 'Satellites by kind', U.show.kinds === true, yes => toggle(U, 'kinds', yes)),
        ]),
    );
    set(
      note,
      H.loading() ? 'Some layers are still loading.' : U.missing?.length ? `Could not be loaded: ${U.missing.join(', ')}.` : '',
    );
    if (had) box.querySelector(`[data-layer="${had}"]`)?.focus({ preventScroll: true });
  }
  set(
    body,
    h('h4', 'Show'),
    box,
    note,
    h('h4', 'Detail'),
    level,
    save,
    much,
    again,
    h('h4', 'Flight'),
    U.fly.level &&
      tick(
        'level',
        'Keep the horizon level near a planet',
        pref('universe.steady', true),
        yes => (put('universe.steady', yes), U.fly.level(yes)),
      ),
    sound.ok && tick('sound', 'A quiet hum that follows the speed', false, yes => sound.play(yes)),
    h(
      'div',
      { class: 'row uelse' },
      btn(compact() ? 'How to fly' : 'Keys and mouse', () => (H.away(), H.help()), 'sm'),
    ),
  );
  offer();
  U.on('layer', () => body.isConnected && !body.closest('[hidden]') && draw());
  U.on('complete', () => !body.closest('[hidden]') && draw());
  return { opened: () => (draw(), offer()), sound };
}
