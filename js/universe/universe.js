// The universe tab of Astro: one picture from the Earth's satellites to the oldest light, that one can fly through.
import { h, spinner } from '../core/dom.js';
import { engine } from './engine.js';
import { LAYERS } from './layers.js';
import { makeHud } from './hud.js';

/**
 * S: the shared state of Astro. tick: moves its clock on. say: shows a message. back(id): opens something in another part of Astro.
 * Gives { el, play(yes), open(id), U }. el goes into the stage.
 */
export async function universe(S, { say, back, tick } = {}) {
  const el = h('div', { class: 'universe' }),
    U = engine(S, { say, tick });
  el.append(U.canvas);
  const hud = makeHud(U, { el, back }),
    wait = h('div', { class: 'uwait' }, spinner('Setting out the stars…'));
  el.append(wait);
  let wanted = 'earth',
    ready;
  const there = () => wanted && U.items.find(wanted) && U.jump(wanted) && (wanted = null);
  /** Resolves when the first things can be seen, not when everything is loaded. */
  const first = new Promise(r => (ready = r));
  U.ready = first;
  U.complete = Promise.all(
    LAYERS.map(async ([id, get]) => {
      try {
        await U.addLayer((await get()).default);
      } catch (e) {
        console.error('universe layer ' + id, e);
        U.missing = [...(U.missing || []), id];
      }
      if (U.layers.has('planets') && U.layers.has('stars') && wait.isConnected) {
        wait.remove();
        there();
        ready();
      } else if (wanted && !wait.isConnected) there();
    }),
  ).then(() => {
    wait.remove();
    if (wanted && !there()) say?.('That is not in the universe here.');
    ready();
    U.emit('complete');
  });
  return {
    el,
    U,
    play: yes => (U.play(yes), hud?.play?.(yes)),
    /** Goes to something. Waits for its layer when that is still loading. */
    open(id) {
      wanted = id;
      if (!wait.isConnected) there();
    },
  };
}
