// Shared by places.mjs and moreplaces.mjs: the box and the spot that stand for an area on the map. A shape is a list of polygons as
// GeoJSON has them, [ring, holes…] with longitude before latitude.
/* The files cut everything at the date line: half of the Bering Sea lies at 170, the other half at -170. Such a shape is put together
   again, and what lies behind the line has a longitude of more than 180 then. North America stays as it is, since only some small
   islands of it lie behind the line, and so does what goes around the whole world. */
const turned = polys => polys.map(p => p.map(ring => ring.map(([x, y]) => [x < 0 ? x + 360 : x, y])));
function mended(polys) {
  const over = turned(polys),
    wide = l => {
      let [w, e] = [Infinity, -Infinity];
      for (const p of l) for (const [x] of p[0]) [w, e] = [Math.min(w, x), Math.max(e, x)];
      return e - w;
    },
    main = polys.reduce((a, b) => (b[0].length > a[0].length ? b : a)),
    w = wide(over);
  return w < wide(polys) * 0.8 && (w < 90 || main[0].some(([x]) => Math.abs(x) > 179.9)) ? over : polys;
}
const bounds = ring => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of ring)
    [b[0], b[1], b[2], b[3]] = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  return b;
};
/** The box around the main part of a shape and what lies close to it, so that far islands do not make it half a world wide. Its east
   is more than 180 where it goes over the date line. */
export function boxOf(polys) {
  const parts = mended(polys).map(p => {
    const b = bounds(p[0]);
    return { b, size: (b[2] - b[0]) * (b[3] - b[1]) * Math.cos((((b[1] + b[3]) / 2) * Math.PI) / 180) };
  });
  parts.sort((a, b) => b.size - a.size);
  let box = [...parts[0].b],
    grew = true;
  const left = parts.slice(1);
  while (grew) {
    grew = false;
    for (let i = left.length - 1; i >= 0; i--) {
      const { b, size } = left[i],
        gap = Math.max(b[0] - box[2], box[0] - b[2], b[1] - box[3], box[1] - b[3], 0);
      if (gap > (size > parts[0].size / 4 ? 12 : 2.5)) continue;
      box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])];
      left.splice(i, 1);
      grew = true;
    }
  }
  return box[0] > 180 ? [box[0] - 360, box[1], box[2] - 360, box[3]] : box;
}
/* Where the middle of a ring is, and how large it is. */
function weigh(ring) {
  const k = Math.cos((ring[0][1] * Math.PI) / 180);
  let [size, x, y] = [0, 0, 0];
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]].map(c => [c[0] - ring[0][0], c[1] - ring[0][1]]),
      part = a[0] * b[1] - b[0] * a[1];
    [size, x, y] = [size + part, x + (a[0] + b[0]) * part, y + (a[1] + b[1]) * part];
  }
  return { size: Math.abs(size) * k, at: size ? [ring[0][0] + x / size / 3, ring[0][1] + y / size / 3] : ring[0], ring };
}
/* Where a line from west to east goes through the edge of a ring. */
const cuts = (ring, y) => {
  const l = [];
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]];
    if (a[1] > y !== b[1] > y) l.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]));
  }
  return l.sort((a, b) => a - b);
};
const holds = (ring, [x, y]) => cuts(ring, y).filter(c => c > x).length % 2 === 1;
/** The spot that stands for an area, [longitude, latitude]. The files have one for most of them, where the name is written on a map. For Okinawa that is a small
   island 400 km from the main one, so it counts only in a part that is not much smaller than the largest. Otherwise it is the middle of
   the box, or that of the whole area where the box has water there, or that of its largest part. A range of mountains can be bent so that
   all of these lie beside it: then the spot goes sideways into it. */
export function spotOf(polys, box, at) {
  const parts = (box[2] > 180 ? turned(polys) : polys)
      .map(p => weigh(p[0]))
      .filter(({ at: [x, y] }) => x >= box[0] - 1 && x <= box[2] + 1 && y >= box[1] - 1 && y <= box[3] + 1)
      .sort((a, b) => b.size - a.size),
    [main] = parts,
    all = parts.reduce((n, p) => n + p.size, 0),
    close = (ring, [x, y]) => {
      const b = bounds(ring);
      return x > b[0] - 0.05 && x < b[2] + 0.05 && y > b[1] - 0.05 && y < b[3] + 0.05;
    },
    told = at && [at[0] < box[0] ? at[0] + 360 : at[0], at[1]],
    spots = [
      [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2],
      [0, 1].map(i => parts.reduce((n, p) => n + p.at[i] * p.size, 0) / all),
      main.at,
    ];
  let spot =
    told && parts.some(p => p.size > main.size / 3 && close(p.ring, told))
      ? told
      : spots.find(s => parts.some(p => holds(p.ring, s)));
  if (!spot) {
    const y = main.at[1],
      [from, to] = cuts(main.ring, y)
        .flatMap((c, i, l) => (i % 2 ? [[l[i - 1], c]] : []))
        .sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
    spot = [(from + to) / 2, y];
  }
  return [spot[0] > 180 ? spot[0] - 360 : spot[0], spot[1]];
}
