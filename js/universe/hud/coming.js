// Says quietly what is still on its way, and shows how much of it has arrived.
import { h } from '../../core/dom.js';
import { LAYERS } from '../layers.js';

const WORDS = {
  stars: 'stars',
  planets: 'planets',
  milkyway: 'the Milky Way',
  galaxies: 'galaxies',
  constellations: 'constellations',
  craft: 'spacecraft',
  satellites: 'satellites',
  rocks: 'asteroids',
  comets: 'comets',
  clusters: 'star clusters',
  nebulae: 'nebulae',
  pulsars: 'pulsars',
  blackholes: 'black holes',
  worlds: 'other worlds',
  web: 'the web of galaxies',
};
export function makeComing(U, H) {
  const fill = h('i'),
    text = h('p', { class: 'fine' }),
    el = h('div', { class: 'ucoming off' }, h('span', { class: 'ulong', 'aria-hidden': 'true' }, fill), text);
  let late = 0;
  function show() {
    const { due, done } = U.files,
      open = due - done;
    if (!H.loading() && !open) {
      clearTimeout(late);
      late = 0;
      return el.classList.add('off');
    }
    const left = LAYERS.map(l => l[0]).filter(id => WORDS[id] && !U.layers.has(id) && !U.missing?.includes(id)),
      l = left.slice(0, 2).map(id => WORDS[id]);
    text.textContent =
      H.loading() && l.length
        ? `On the way: ${l.join(', ')}${left.length > 2 ? ` and ${left.length - 2} more` : ''}`
        : 'Finer detail is on the way';
    fill.style.transform = `scaleX(${due ? done / due : 0})`;
    // what arrives at once needs no words
    late ||= setTimeout(() => el.classList.remove('off'), 700);
  }
  for (const e of ['load', 'layer', 'more', 'complete']) U.on(e, show);
  return { el };
}
