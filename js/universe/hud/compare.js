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
  x.r > 0 && !x.unsure && !['sun', 'earth'].includes(x.id) && (isStar(x) || /^(planet|dwarf|moon|world-.*)$/.test(x.kind));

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

const round = (km, k) => Math.max(1.3, km * k),
  GAP = 24;
/** Puts the balls side by side: a little smaller until all fit, then in the middle. ring: the first one stands in that, in km. */
function side(balls, k, ring = 0) {
  const wide = () => balls.map(([name, km], i) => Math.max(name.length * 7.2, 2 * round(i ? km : Math.max(km, ring), k))),
    all = () => wide().reduce((s, w) => s + w, GAP * (balls.length - 1));
  while (all() > W - 16) k *= 0.97;
  let at = (W - all()) / 2;
  return { k, mids: wide().map(w => (at += w + GAP) - GAP - w / 2) };
}

/**
 * What is drawn and said: { balls: [[name, radius in km, colour]], mids: where each of them stands, k: pixels for a kilometre,
 * ring: whether the orbit of the Earth is drawn around the first one, text }.
 */
export function plan(x) {
  const name = the(x.name),
    me = [x.name.length > 17 ? 'This one' : x.name, x.r, isStar(x) ? colour(x.teff) : GROUND];
  if (!isStar(x)) {
    const balls = [me, ['The Earth', EARTH, '#5f8fd6']];
    if (x.r > EARTH * 2.5 && x.id !== 'jupiter') balls.push(['Jupiter', JUPITER, '#c9a27c']);
    return {
      balls,
      ...side(balls, 62 / Math.max(...balls.map(b => b[1]))),
      ring: false,
      text: capital(against(name, x.r, 'the Earth', EARTH)),
    };
  }
  const size = x.r / SUN,
    dwarf = size < 0.07, // a white dwarf: beside the Sun it would be a dot, beside the Earth it is not
    ring = size > 30,
    inside = ORBITS.filter(o => o[1] * AU < x.r).pop(),
    balls = [me, ...(dwarf ? [['The Earth', EARTH, '#5f8fd6']] : []), ['The Sun', SUN, colour(5772)]];
  return {
    balls,
    ...(dwarf
      ? { k: 30 / Math.max(x.r, EARTH), mids: null } // the Sun does not fit in at this scale: only its edge is seen
      : side(balls, ring ? 78 / Math.max(x.r, AU) : 64 / Math.max(x.r, SUN), ring ? AU : 0)),
    ring,
    text: [
      capital(against(name, x.r, 'the Sun', SUN)),
      dwarf && capital(against(name, x.r, 'the Earth', EARTH)),
      inside && `In the place of the Sun it would reach beyond the orbit of ${inside[0]}.`,
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/** The drawing, and the same in words. */
export function compare(x) {
  const { balls, k, mids, ring, text } = plan(x),
    kids = balls.map(([name, km, fill], i) => {
      const r = round(km, k),
        cut = r > W, // the Sun beside a white dwarf
        mid = mids ? mids[i] : cut ? 180 + r : 45 + i * 85;
      return [
        h('svg:circle', { cx: mid, cy: MID, r, fill, class: 'ball' }),
        h('svg:text', { x: cut ? W - 8 : mid, y: H - 14, 'text-anchor': cut ? 'end' : 'middle', class: cut ? 'on' : null }, name),
      ];
    });
  if (ring) kids.push(h('svg:circle', { cx: mids[0], cy: MID, r: AU * k, class: AU * k < balls[0][1] * k ? 'way in' : 'way' }));
  return h(
    'div',
    { class: 'ucompare' },
    h('svg:svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': text }, kids),
    h('p', text),
    h(
      'p',
      { class: 'fine' },
      ring && 'The dashed ring is the orbit of the Earth. ',
      x.guess && 'The size of this one has not been measured, only estimated. ',
      'All is drawn at one scale, without spots or clouds.',
    ),
  );
}
