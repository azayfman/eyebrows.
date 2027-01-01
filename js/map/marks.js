// The shapes of things on the map, and the sign of a layer on its button and in lists: always in the colours that its things have on the map.
/* Outlines that point up, in a square from -18 to 18. */
export const SHAPES = {
  // prettier-ignore
  plane: [[0, -17], [3, -6], [17, 3], [17, 7], [3, 3], [2, 12], [7, 16], [7, 18], [0, 16], [-7, 18], [-7, 16], [-2, 12], [-3, 3], [-17, 7], [-17, 3], [-3, -6]],
  // prettier-ignore
  ship: [[0, -17], [6, -8], [6, 14], [-6, 14], [-6, -8]],
  // prettier-ignore
  arrow: [[0, -16], [8, 0], [2, -2], [2, 16], [-2, 16], [-2, -2], [-8, 0]],
  // how bad something is can be seen without its colour: the worst is a triangle, then a square on its corner, then a dot
  // prettier-ignore
  worst: [[0, -17], [18, 14], [-18, 14]],
  // prettier-ignore
  bad: [[0, -16], [16, 0], [0, 16], [-16, 0]],
  dot: Array.from({ length: 28 }, (_, i) => [
    +(11 * Math.sin((i * Math.PI) / 14)).toFixed(1),
    +(-11 * Math.cos((i * Math.PI) / 14)).toFixed(1),
  ]),
};
/** The shape that goes with a colour of the layer's key, if the layer has shapes. An area has 'stripes'. */
export const shapeOf = ({ key, marks }, color) => marks?.[key.findIndex(k => k[0] === color)];

const known = new WeakMap(); // data -> its colours
/**
 * The colours of a layer in the order of its key: those that are on the map now (d: its data), or all that its things can have. mixed: how
 * many of the first lines of the key are the colours of most things.
 */
export function colorsOf({ color, mixed, key: usual = [] }, d) {
  const key = d?.key || usual,
    could = key.slice(0, mixed || key.length).map(k => k[0]);
  if (!d) return could.length ? could : [color];
  if (!known.has(d)) {
    const there = new Set(
      d.parts?.map(p => p.color) || d.colors || d.fc?.features.map(f => f.properties.color).filter(Boolean) || [],
    );
    // a picture or a glow, of which nobody knows the colours here, and what has only one colour
    if (!there.size) known.set(d, (d.glow || ['raster', 'tiles'].includes(d.type)) && could.length ? could : [color]);
    else {
      // what the key does not explain is the usual colour of the layer
      const named = key.map(k => k[0]).filter(c => there.has(c));
      known.set(d, [...[...there].filter(c => !named.includes(c)), ...named]);
    }
  }
  return known.get(d);
}
const MOST = 7; // more parts than that cannot be told apart on a button
/** One colour, or a circle in equal parts of several. */
export function rainbow(colors) {
  const l = colors.slice(0, MOST);
  return l.length > 1 ? `conic-gradient(${l.map((c, i) => `${c} ${i / l.length}turn ${(i + 1) / l.length}turn`).join()})` : l[0];
}
/** The sign of a layer in lists and on buttons. */
export const swatch = (layer, d) => rainbow(colorsOf(layer, d));
/** Small shapes beside each other, [[shape, colour]], as a picture for a style sheet. */
export const shapes = l =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l.length * 40} 40" stroke="#0b0910" stroke-width="3" stroke-linejoin="round">${l
      .map(([s, c], i) => `<path fill="${c}" d="M${SHAPES[s].map(([x, y]) => `${i * 40 + 20 + x} ${20 + y}`).join('L')}Z"/>`)
      .join('')}</svg>`,
  )}")`;
/** What a button shows of a layer: { color, sign: in place of the colour, wide: how many shapes stand in the sign }. */
export function signOf(layer, d) {
  const l = colorsOf(layer, d);
  if (layer.marks?.every(m => SHAPES[m]))
    return { color: l[0], sign: shapes(l.map(c => [shapeOf(layer, c) || 'dot', c])), wide: l.length };
  return l.length > 1 ? { color: l[0], sign: swatch(layer, d) } : { color: l[0] };
}
