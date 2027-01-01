// "Compare" in the facts: a star beside the Sun, a planet or a moon beside the Earth, all at one scale. After a flight every ball fills
// the same part of the picture, so that the picture alone does not show how unlike they are.
import { h } from '../../core/dom.js';
import { heat } from '../glsl.js';
import { AU } from '../space.js';
import { the } from './words.js';

const W = 320,
  H = 200,
  MID = 88, // the middles of all balls lie on this line
  SUN = 695700,
  EARTH = 6371,
  JUPITER = 69911,
  ORBITS = [
    ['Mercury', 0.387],
    ['Venus', 0.723],
    ['the Earth', 1],
    ['Mars', 1.524],
    ['Jupiter', 5.203],
    ['Saturn', 9.55],
  ],
  GROUND = '#8f87a3';
const isStar = x => x.kind === 'star' && x.teff > 0;
/** Whether there is something to compare it with. */
export const comparable = x =>
  x.r > 0 && !['sun', 'earth'].includes(x.id) && (isStar(x) || /^(planet|dwarf|moon|world-.*)$/.test(x.kind));

const times = v => Number(v.toPrecision(v < 1.95 ? 3 : 2)).toLocaleString('en-US'),
  colour = k => {
    const c = heat(k),
      top = Math.max(...c);
    return `rgb(${c.map(v => Math.round(255 * (v / top) ** 0.8)).join(' ')})`;
  },
  /** "3 times as wide as the Sun", said in the way that gives a number above one. */
  against = (name, r, other, R) =>
    r > R * 1.05
      ? `${name} is ${times(r / R)} times as wide as ${other}.`
      : r < R * 0.95
        ? `${other} is ${times(R / r)} times as wide as ${name}.`
        : `${name} is about as wide as ${other}.`,
  capital = s => s[0].toUpperCase() + s.slice(1);

/** What is drawn and said: { balls: [[name, radius in km, colour]], ring: whether the way of the Earth round the Sun is drawn, k: pixels for a kilometre, text }. */
export function plan(x) {
  const name = the(x.name),
    me = [x.name.length > 17 ? 'This one' : x.name, x.r, isStar(x) ? colour(x.teff) : GROUND];
  if (!isStar(x)) {
    const balls = [me, ['The Earth', EARTH, '#5f8fd6']];
    if (x.r > EARTH * 2.5) balls.push(['Jupiter', JUPITER, '#c9a27c']);
    return {
      balls,
      k: 62 / Math.max(...balls.map(b => b[1])),
      ring: false,
      text: capital(against(name, x.r, 'the Earth', EARTH)),
    };
  }
  const size = x.r / SUN,
    small = size < 0.07, // a white dwarf: beside the Sun it would be a dot, beside the Earth it is not
    k = small ? 30 / Math.max(x.r, EARTH) : 64 / Math.max(x.r, SUN),
    inside = ORBITS.filter(o => o[1] * AU < x.r).pop();
  return {
    balls: [me, ...(small ? [['The Earth', EARTH, '#5f8fd6']] : []), ['The Sun', SUN, colour(5772)]],
    k,
    ring: !small && AU * k < 150,
    text: [
      capital(against(name, x.r, 'the Sun', SUN)),
      small && capital(against(name, x.r, 'the Earth', EARTH)),
      inside && `In the place of the Sun it would reach beyond the orbit of ${inside[0]}.`,
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/** The drawing, and the same in words. */
export function compare(x) {
  const { balls, k, ring, text } = plan(x),
    kids = [];
  let at = 10;
  balls.forEach(([name, km, fill], i) => {
    const r = Math.max(1.3, km * k),
      wide = Math.max(name.length * 7.2, 2 * r),
      mid = r > W ? at + r : at + wide / 2;
    if (i === 0 && ring) kids.push(h('svg:circle', { cx: mid, cy: MID, r: AU * k, class: AU * k < r ? 'way in' : 'way' }));
    kids.push(
      h('svg:circle', { cx: mid, cy: MID, r, fill, class: 'ball' }),
      h('svg:text', { x: r > W ? W - 8 : mid, y: H - 14, 'text-anchor': r > W ? 'end' : 'middle' }, name),
    );
    at += wide + 24;
  });
  // the star covers the ring that lies inside it, so the ring comes last
  kids.sort((a, b) => /way/.test(a.getAttribute('class')) - /way/.test(b.getAttribute('class')));
  return h(
    'div',
    { class: 'ucompare' },
    h('svg:svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': text }, kids),
    h('p', text),
    h(
      'p',
      { class: 'fine' },
      ring && 'The dashed ring is the orbit of the Earth. ',
      'All is drawn at one scale, without spots or clouds.',
    ),
  );
}
