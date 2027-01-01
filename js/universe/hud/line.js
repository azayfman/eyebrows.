// The line at the bottom: where one is, how fast, how large things are, and the ladder of scales.
import { h } from '../../core/dom.js';
import { round } from '../../astro/lengths.js';
import { AU, CENTRE, LY, SOL, between, length, place, rebased } from '../space.js';
import { fast, say, solid, the, where } from './words.js';

/** Steps of the ladder. km: about how far from the Earth one is there. */
const STEPS = [
  ['earth', 'Earth', 2.6e4],
  ['solar', 'Solar system', 6e9],
  ['stars', 'Stars', 20 * LY],
  ['milkyway', 'Milky Way', 1.2e5 * LY],
  ['galaxies', 'Galaxies', 5e6 * LY],
  ['all', 'Everything', 6e10 * LY],
];
export function makeLine(U, H) {
  const spot = h('p', { class: 'uspot' }),
    speed = h('p', { class: 'uspeed' }),
    dot = h('i', { class: 'udot', 'aria-hidden': 'true' }),
    steps = STEPS.map(([id, name]) =>
      h('button', { type: 'button', class: 'ustep', 'data-step': id, onclick: () => go(id) }, h('span', name)),
    ),
    ladder = h('div', { class: 'uladder', role: 'group', 'aria-label': 'Scales, from the Earth to everything' }, dot, steps),
    bar = h('i', { class: 'urule' }),
    size = h('span'),
    scale = h('div', { class: 'uscale' }, size, bar),
    words = h('div', { class: 'uwhere' }, spot, speed),
    el = h('div', { class: 'ubase bar' }, words, ladder, scale);
  let last = null,
    lastT = 0,
    own = 0,
    cur = -1;

  // the round buttons of a phone stand above these words, however many lines they take
  const tall = new ResizeObserver(() => {
    if (!words.offsetHeight) return; // something lies over the line: then the buttons stay where they are
    H.root.style.setProperty('--words', `${words.offsetHeight}px`);
    H.changed();
  });
  tall.observe(words);

  function go(id) {
    const sun = H.resolve('sun'),
      milky = H.resolve('milkyway') || {
        id: 'milkyway',
        name: 'The Milky Way',
        kind: 'galaxy',
        at: () => place({ id: 'milkyway', at: CENTRE }),
        r: 53000 * LY,
        view: 130000 * LY,
        text: 'Our own galaxy.',
      };
    if (id === 'earth') return H.go('earth');
    if (id === 'solar') return H.go(sun, { far: 48 * AU, from: [0.3, -1, 0.62] });
    if (id === 'stars') return H.go(sun, { far: 22 * LY, from: [0.4, -1, 0.3] });
    if (id === 'milkyway') return H.go(milky);
    if (id === 'galaxies') {
      // from behind the Milky Way, so that Andromeda stands beyond it
      const and = H.resolve('M31'),
        a = and?.at(U.days()),
        m = milky.at(U.days()),
        v = a && between(a, m),
        n = v && length(v);
      return H.go(milky, { far: 2.6e6 * LY, ...(n && { from: [v[0] / n + 0.12, v[1] / n - 0.1, v[2] / n + 0.12] }) });
    }
    const all = H.resolve('cmb');
    return all ? H.go(all) : H.go(milky, { far: 1.2e10 * LY, from: [0.3, -1, 0.4] });
  }
  /** A round length that is about 100 pixels wide at the distance of what is looked at. */
  function rule(f) {
    const px = (f.px / f.h) * U.h,
      item = U.chosen || f.room.item,
      pl = item?.at(f.d);
    if (!pl) return (scale.hidden = true);
    const one = U.away(pl) / px,
      nice = round(one * 130);
    scale.hidden = !(nice > 0);
    bar.style.width = Math.round(nice / one) + 'px';
    const t = say(nice),
      more = solid(item) ? ` at ${the(item.name)}` : '';
    if (size.textContent !== t + more) size.textContent = t + more;
  }
  function follow(f) {
    // until the part for flying tells the speed, it is measured here
    const at = U.cam.at,
      now = f.now / 1000;
    if (last && now > lastT) {
      const same = last.a === at.a ? last : rebased(last, at.a);
      own = length(between(same, at)) / (now - lastT);
    }
    last = { a: at.a, p: [...at.p] };
    lastT = now;
    const v = U.speed == null ? own : +U.speed,
      words = U.speed?.text || fast(v);
    H.root.classList.toggle('moving', v > 0.5);
    const w = where(U, f.room, f.d);
    if (spot.textContent !== w) spot.textContent = w;
    const s = v > 1e-4 ? words : 'Standing still';
    if (speed.textContent !== s) speed.textContent = s;
    rule(f);
    const e = U.where('earth', f.d) || place(SOL),
      km = Math.log10(Math.max(1000, U.away(e)));
    let k = 0;
    const lg = STEPS.map(x => Math.log10(x[2]));
    while (k < lg.length - 2 && km > lg[k + 1]) k++;
    const to = Math.min(lg.length - 1, Math.max(0, k + (km - lg[k]) / (lg[k + 1] - lg[k]))),
      near = Math.round(to);
    ladder.style.setProperty('--at', to.toFixed(3));
    if (near !== cur) {
      steps[cur]?.removeAttribute('aria-current');
      steps[(cur = near)].setAttribute('aria-current', 'location');
    }
  }
  return { el, follow, go };
}
