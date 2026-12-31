// Shapes for all the nebulae that are only a place, a size and a kind in a catalogue: some looks of each kind, made from numbers that
// always come out the same. Which one a nebula gets, and how it is turned, follows from its name.
import { KINDS } from '../look/nebula-shapes.js';
import { LIST } from './nebulae-great.js';
import { dice } from '../glsl.js';

const MANY = { hii: 26, reflect: 8, dark: 8, remnant: 12, planetary: 15 };

function make(kind, i) {
  const rnd = dice(kind + i),
    r = (a, b) => a + (b - a) * rnd(),
    pick = l => l[Math.floor(rnd() * l.length)],
    seed = 200 + i * 7 + kind.length;
  if (kind === 'hii')
    return {
      shape: KINDS.hii,
      seed,
      a: [r(0.72, 1.15), r(0.72, 1.15), 1, r(0.1, 0.4)],
      b: [r(0.35, 1.1), r(0.8, 1.2), r(0, 0.9), r(0.15, 0.7)],
      stars: [
        [r(-0.12, 0.12), r(-0.12, 0.12), r(-0.05, 0.1), r(0.09, 0.15), 1],
        ...(rnd() < 0.55 ? [[r(-0.35, 0.35), r(-0.35, 0.35), r(-0.1, 0.1), r(0.03, 0.06), 1]] : []),
        ...(rnd() < 0.3 ? [[r(-0.4, 0.4), r(-0.4, 0.4), 0.05, 0.03, 0]] : []),
      ],
      glow: 13,
      eat: 11,
      shine: pick([1, 1.6, 3]),
      thick: 11,
      cold: [r(0.6, 0.88), r(0.05, 0.1), r(0.05, 0.12)],
      warm: [1, r(0.2, 0.3), r(0.2, 0.42)],
      teal: pick([[0.36, 0.86, 0.82], [1, 0.5, 0.5], [0.7, 0.9, 0.86], [1, 0.62, 0.5]]), // prettier-ignore
    };
  if (kind === 'reflect')
    return {
      shape: KINDS.reflect,
      seed,
      a: [r(0.85, 1.15), r(0.85, 1.15), 1, r(0.2, 0.9)],
      stars: [
        [r(-0.1, 0.1), r(-0.1, 0.1), r(0, 0.14), 0.06, 0],
        ...(rnd() < 0.5 ? [[r(-0.3, 0.3), r(-0.3, 0.3), 0.08, 0.03, 0]] : []),
      ],
      glow: 3,
      eat: 7,
      shine: 4.4,
      thick: r(3, 7),
      grain: 0.7,
      blue: [r(0.34, 0.5), r(0.52, 0.66), 1],
    };
  if (kind === 'dark')
    return { shape: KINDS.dark, seed, a: [r(0.8, 1.6), r(0.8, 1.2), 1.1, r(0.4, 1)], stars: [], thick: 8, grain: 0.8 };
  if (kind === 'remnant')
    return {
      shape: KINDS.remnant,
      seed,
      a: [r(0.7, 0.85), r(0.04, 0.1), r(-0.2, 0.9), r(0, 0.1)],
      b: [r(0.92, 1.15), r(0.92, 1.15), 1, r(0.1, 0.6)],
      stars: [],
      glow: 0,
      thick: 2,
      grain: 0.5,
      net: 0.85,
      ownA: pick([[1, 0.2, 0.16], [1, 0.34, 0.18], [0.95, 0.24, 0.3]]), // prettier-ignore
      ownB: pick([[0.25, 0.85, 0.8], [0.4, 0.66, 1], [0.2, 0.75, 0.85]]), // prettier-ignore
    };
  const two = i % 3 === 1,
    size = two ? r(0.34, 0.46) : r(0.42, 0.62);
  return {
    shape: KINDS.planetary,
    seed,
    a: [size, size * r(0.82, 1), two ? r(0.75, 0.9) : size * r(1, 1.35), r(0.1, 0.18)],
    b: [two ? r(0.6, 1) : r(0, 0.3), r(0.1, 0.8), r(0.1, 0.9), 0],
    c: [r(0, 1.5), r(0, 1.5), rnd() < 0.45 ? r(0.3, 0.8) : 0],
    stars: [[0, 0, 0, r(0.12, 0.24), 1]],
    glow: 9,
    eat: 5,
    shine: 0.4,
    thick: 3,
    grain: 0.6,
    net: 0.25,
    cold: [0.9, 0.07, 0.04],
    warm: pick([[0.95, 0.3, 0.1], [1, 0.22, 0.16], [0.9, 0.5, 0.2]]), // prettier-ignore
    teal: pick([[0.06, 0.7, 0.74], [0.1, 0.8, 0.5], [0.16, 0.5, 0.95]]), // prettier-ignore
  };
}

/** Every look that has a small picture, in the order of the pictures: the great ones first, then the kinds. */
export const GREATS = LIST.filter(o => o.shape);
const from = {};
export const LOOKS = [...GREATS];
for (const k in MANY) {
  from[k] = LOOKS.length;
  for (let i = 0; i < MANY[k]; i++) LOOKS.push(make(k, i));
}
/** Which look something from a catalogue has, and its turning in radians. */
export function lookOf(id, kind) {
  const rnd = dice(id);
  return [from[kind] + Math.floor(rnd() * MANY[kind]), rnd() * 2 * Math.PI];
}
/** The small pictures: how many beside each other and above each other, and the pixels of one. */
export const TILES = [16, 8, 128];
/** Light in them is stored as the root of a part of this. */
export const BRIGHT = 1.6;
