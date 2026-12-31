// What lies under a point of the picture.
import { length } from '../space.js';
import { solid } from './words.js';

/**
 * The best thing under a direction. dir: unit vector. angle: how far beside it one may press, in radians.
 * Small things win over the large thing behind them, or a moon in front of its planet could never be chosen.
 */
export function under(U, dir, angle, offered = []) {
  const f = U.f || { d: U.days(), px: 800 },
    got = new Map(),
    see = item => {
      if (!item || got.has(item.id)) return;
      const pl = item.at(f.d);
      if (!pl) return;
      const v = U.rel(pl),
        km = length(v) || 1,
        c = Math.min(1, (v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / km),
        // a galaxy or a nebula is pressed at its middle part, not anywhere in its wide thin edge
        size = Math.asin(Math.min(1, ((item.r || 0) * (solid(item) ? 1 : 0.6)) / km)),
        off = Math.max(0, Math.acos(c) - size);
      if (off > angle || size > 1.45) return;
      got.set(item.id, { item, off, km: km - (solid(item) ? item.r : 0), size });
    };
  for (const l of U.layers.values())
    if (l.shown && l.pick)
      try {
        see(l.pick(dir, angle, f)?.item);
      } catch (e) {
        console.error('universe pick ' + l.id, e);
      }
  offered.forEach(see);
  // layers that cannot be asked: what is large enough to be seen
  for (const x of U.items.all()) if (x.kind === 'planet' || x.kind === 'moon' || x.id === 'sun') see(x);
  const all = [...got.values()],
    wall = Math.min(...all.filter(x => !x.off && solid(x.item)).map(x => x.km), Infinity),
    worth = x =>
      x.off / angle +
      (x.size > angle * 2.5 ? 0.7 : 0) + // large: only when nothing small is meant
      (solid(x.item) ? 0 : 0.35) -
      (x.item.rank || 0) / 300;
  return all.filter(x => x.km <= wall || x.km < wall * 1.0001).sort((a, b) => worth(a) - worth(b))[0]?.item || null;
}
