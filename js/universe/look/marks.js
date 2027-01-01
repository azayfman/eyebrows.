// Names for what is too large to be one thing: clusters, superclusters, walls, voids. Nothing is drawn here, the galaxies in them are.
import { LY, MPC, PC, SOL, amount, fromRaDec, length, place, say } from '../space.js';
import { redshift, travel } from './cosmos.js';
import { CRASHES, filled, front } from './crowd.js';
import { FIELDS, LENSES } from './lens.js';
import { kept } from '../kept.js';

const KIND = {
  'galaxy-cluster': [
    'Cluster of galaxies',
    'A group of galaxies held together by its own gravity, with hot gas and dark matter between them.',
  ],
  structure: ['Supercluster or wall', 'Many clusters and groups in one great thread or sheet of the cosmic web.'],
  void: ['Void', 'A huge region with very few galaxies.'],
  field: ['Deep look', 'A small patch of sky that telescopes watched for days.'],
};
/** All rows of the list, loaded once. */
const rows = U =>
  kept(U, 'great', () =>
    U.load('core/galaxies-great.json.gz?v=2', 'json').then(({ fields, list }) =>
      list.map(g => Object.fromEntries(fields.map((f, i) => [f, g[i]]))),
    ),
  );

/**
 * Items of some kinds with labels and a way to point at them. seen(): 0 to 1, how much of the far world the eye sees now.
 * Gives { labels(cam, f, add), pick(cam, dir, angle) }, cam being the camera's place in megaparsecs.
 */
export async function marks(U, kinds, seen) {
  const all = (await rows(U)).filter(g => kinds.includes(g.kind));
  for (const g of all) {
    g.at = fromRaDec(g.ra, g.dec, g.d);
    g.k = Math.max(0.3, g.r);
  }
  const at = g =>
      U.anchor(
        g.id,
        g.at.map(v => v * 1e6),
      ),
    made = new Map(),
    item = g => {
      if (made.has(g.id)) return made.get(g.id);
      const pl = place(at(g)),
        // of a wall or a chain the published length counts: the ring around it is as wide as the facts say
        r = (g.long ? (g.long * 1e6 * LY) / MPC / 2 : g.r) * MPC,
        area = g.kind === 'structure' || g.kind === 'void',
        bends = LENSES[g.id],
        looked = FIELDS.includes(g.id),
        many = filled(g),
        x = {
          id: g.id,
          name: g.name,
          also: g.also || [],
          kind: g.kind,
          rank: g.rank,
          at: () => pl,
          r,
          get view() {
            return (
              (bends
                ? bends.view * PC
                : looked
                  ? 0.32 * MPC
                  : many
                    ? front(g) * MPC
                    : (area ? 3.2 : 2.6) * Math.max(r, 0.25 * MPC)) * (U.w < U.h ? 1.7 : 1)
            );
          },
          ...(area ? { area: 'ball' } : {}),
          // the arcs around it are only seen from our side, and from there a crash of clusters looks as in the pictures of it
          ...(bends || CRASHES[g.id] || g.id === 'MarkarianChain' ? { from: g.at.map(v => -v), up: fromRaDec(0, 90, 1) } : {}),
          text: g.text || KIND[g.kind][1],
          facts: () => [
            ['Kind', KIND[g.kind][0]],
            ['Distance today', `${g.how ? '' : 'about '}${say(g.d * MPC, 3)}`],
            ...(g.z > 0.01
              ? [
                  // from the distance above, not from the redshift: where both are measured they differ a little
                  ['Light on its way for', years(travel(redshift(g.d)))],
                  ['Redshift', String(g.z)],
                ]
              : []),
            g.long ? ['Length', `about ${say(g.long * 1e6 * LY, 3)}`] : ['Width', `about ${say(2 * r, 2)}`],
            ...(g.mass ? [['Weight', `about ${amount(g.mass * 1e14)} Suns, dark matter included`]] : []),
            ...(bends ? [['Bent light', 'only seen from the direction of the Earth']] : []),
          ],
          made: bends
            ? 'The galaxies in its middle and most of the arcs are generated, the size is true. The arcs belong to our line of sight: from anywhere else they would not be there, so they fade when you fly sideways.'
            : looked
              ? 'The galaxies around this marker are generated, in the usual mixture of colours and sizes: the real ones of the picture are strewn over twelve billion light years behind each other.'
              : many
                ? 'Its place, distance and size are measured. At this distance the surveys saw only its brightest galaxies, so the others are generated: about as many as go with its weight.' +
                  (CRASHES[g.id] ? ' The pink glow stands for its hot gas. Eyes would not see it, X-ray telescopes do.' : '')
                : g.kind === 'galaxy-cluster' || g.kind === 'field'
                  ? undefined
                  : 'The ring shows which part of space is meant. Where a wall or a void ends is a matter of taste, so its size is only rough.',
          links: [['NASA/IPAC database', `https://ned.ipac.caltech.edu/byname?objname=${encodeURIComponent(g.name)}`]],
        };
      made.set(g.id, x);
      return x;
    };
  const ids = new Map(all.map(g => [g.id, g])),
    count = {};
  for (const g of all) count[g.kind] = (count[g.kind] || 0) + 1;
  // the well known ones as items of their own, the catalogue as a source
  U.items.add(all.filter(g => g.text).map(item));
  const rest = all.filter(g => !g.text).sort((a, b) => b.rank - a.rank);
  U.items.source({
    find: id => (ids.has(id) ? item(ids.get(id)) : null),
    named: {
      n: rest.length,
      of: i => [rest[i].name, ...(rest[i].also || [])],
      rank: i => rest[i].rank,
      item: i => item(rest[i]),
    },
    kinds: Object.fromEntries(kinds.map(k => [k, rest.filter(g => g.kind === k).length])),
    list: (kind, from, n) =>
      rest
        .filter(g => g.kind === kind)
        .slice(from, from + n)
        .map(item),
  });
  const rel = [0, 0, 0];
  return {
    item: id => ids.has(id) && item(ids.get(id)),
    row: id => ids.get(id),
    all,
    labels(cam, f, add) {
      const open = seen();
      if (open < 0.12) return;
      const got = [];
      for (const g of all) {
        for (let k = 0; k < 3; k++) rel[k] = g.at[k] - cam[k];
        const d = length(rel),
          a = (g.k / d) * (f.px / Math.min(f.w, f.h)); // half its width as a share of the picture
        if (d < g.k * 0.9 || a < 0.004) continue;
        const w =
          g.rank -
          34 * (1 - open) -
          7 * Math.abs(Math.log2(a / 0.16)) * (a < 0.16 ? 1 : 1.6) +
          (g.kind === 'galaxy-cluster' ? 0 : 6);
        if (w > 12) got.push([w, g, rel[0] * MPC, rel[1] * MPC, rel[2] * MPC]);
      }
      got.sort((a, b) => b[0] - a[0]);
      for (const [w, g, x, y, z] of got.slice(0, 14)) add(item(g), Math.min(96, w), [x, y, z]);
    },
    /** Only their middles count: what lies in them should still be found. */
    pick(cam, dir, angle) {
      if (seen() < 0.12) return null;
      let best = null;
      for (const g of all) {
        for (let k = 0; k < 3; k++) rel[k] = g.at[k] - cam[k];
        const d = length(rel);
        if (d < g.k) continue;
        const c = (rel[0] * dir[0] + rel[1] * dir[1] + rel[2] * dir[2]) / d;
        if (c < 0.95) continue;
        const off = Math.max(0, Math.acos(Math.min(1, c)) - (g.k / d) * 0.12);
        if (off < angle * 0.8 && (!best || off - g.rank * 1e-4 * angle < best.off)) best = { g, off, d };
      }
      return best && { item: item(best.g), off: best.off, km: best.d * MPC };
    },
  };
}
/** Billions or millions of years in words. */
export const years = t => (t < 0.95 ? `${Math.round(t * 1000)} million years` : `${t.toFixed(t < 10 ? 2 : 1)} billion years`);
/** Place of the camera in megaparsecs from the Sun. */
const sun = place(SOL),
  buf = [0, 0, 0];
export function whereabouts(U, out) {
  const s = U.rel(sun, buf);
  for (let k = 0; k < 3; k++) out[k] = -s[k] / MPC;
  return length(out);
}
