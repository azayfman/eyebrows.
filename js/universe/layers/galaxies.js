// Galaxies at their real places: a list of those with a name, then the great surveys, piece by piece.
import { MPC, PC, amount, fromRaDec, length, place, say, toEq } from '../space.js';
import { redshift, travel } from '../look/cosmos.js';
import { crowd as crowdOf, filled, gas } from '../look/crowd.js';
import { firsts } from '../look/first.js';
import { jets } from '../look/jets.js';
import { LOOKS } from '../look/known.js';
import { FIELDS, LENSES, lenses, members } from '../look/lens.js';
import { marks, years } from '../look/marks.js';
import { dice } from '../glsl.js';
import { axes, closeups, code, decode, kindOf, lookOf, pack, patch, specks, unpack } from '../look/galaxy.js';

const HOW = {
    m: 'measured',
    g: 'measured for its group of galaxies',
    z: 'worked out from its redshift',
  },
  TYPE = t =>
    t == null
      ? 'Galaxy'
      : t <= -4
        ? 'Elliptical galaxy'
        : t <= 0
          ? 'Lens-shaped galaxy'
          : t >= 9
            ? 'Irregular galaxy'
            : 'Spiral galaxy';

/** One box of galaxies. p: Int16 x 4, a and b: bytes x 4 (see specks). mid: its middle in Mpc from the Sun. */
class Piece {
  constructor(U, mat, mid, half, p, a, b) {
    const { THREE } = U,
      g = new THREE.BufferGeometry();
    Object.assign(this, { mid, half, p, a, b, n: p.length / 4 });
    g.setAttribute('position', new THREE.BufferAttribute(p, 4)); // three.js counts the points with it
    g.setAttribute('p', g.attributes.position);
    g.setAttribute('a', new THREE.BufferAttribute(a, 4));
    g.setAttribute('b', new THREE.BufferAttribute(b, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), half * Math.sqrt(3));
    this.hide = Array.from({ length: 8 }, () => new THREE.Vector2(-1, 0));
    this.mesh = new THREE.Points(g, mat);
    this.mesh.onBeforeRender = () => {
      mat.uniforms.uHalf.value = half;
      mat.uniforms.uHide.value = this.hide;
      mat.uniforms.uMore.value = this.more * this.come;
      mat.uniformsNeedUpdate = true;
    };
    this.more = 1;
    this.come = 0; // a new box comes up softly
    this.off = [0, 0, 0]; // its middle from the camera, Mpc
  }
}

const SIZE = Array.from({ length: 256 }, (_, i) => decode.size(i)),
  NORTH = fromRaDec(0, 90, 1), // up in the pictures everybody knows
  PLACES = 6; // how many are drawn as whole galaxies at a time

/**
 * How much the eye sees of far galaxies: open is 0 inside a galaxy and 1 in the dark between them. apart: megaparsecs from the galaxy one is at,
 * or in free flight a guess from how lonely it is here. For the cosmic web and the names too.
 */
export const gaze = { open: 0, apart: 1 };
/**
 * A wall, a supercluster or a void that is chosen: at is its middle from the camera and r its radius, in megaparsecs. While on is 1, everything
 * that does not belong to it is dim. hollow: a void, whose border counts and not what is in it.
 */
export const focus = { on: 0, at: [0, 0, 0], r: 1, hollow: 0, id: null };

export default {
  id: 'galaxies',
  name: 'Galaxies',
  async make(U) {
    const { THREE } = U,
      far = new THREE.Group(),
      open = { value: 0 }, // 0 inside a galaxy, where the others are faint, 1 in the dark between them
      reach = { value: 200 }, // how far one sees, in Mpc
      focusAt = { value: new THREE.Vector4(0, 0, 0, 1) },
      focusOn = { value: new THREE.Vector2() },
      mat = specks(U, { uOpen: open, uReach: reach, uSpot: focusAt, uOnly: focusOn }),
      pieces = [],
      close = closeups(U),
      blown = jets(U, PLACES),
      young = firsts(U),
      bent = lenses(U),
      hot = gas(U),
      data = await U.load('core/galaxies.json.gz?v=2', 'json'),
      F = Object.fromEntries(data.fields.map((f, i) => [f, i])),
      byId = new Map(data.list.map((g, i) => [g[F.id], i])),
      made = new Map();
    U.items.kind('galaxy', 'Galaxies', 40);
    U.items.kind('galaxy-cluster', 'Clusters of galaxies', 42);
    U.items.kind('lens', 'Galaxies that bend light', 48);
    U.items.kind('early', 'The first galaxies', 50);
    U.items.kind('field', 'The deepest looks into space', 52);
    U.items.kind('quasar', 'Quasars', 60);
    far.add(close.mesh, close.dots, blown.mesh, young.mesh, bent.mesh, hot.mesh);

    /* ---- the galaxies with a name ---- */
    /** Place, tilt and size of a galaxy in the list. */
    const geo = i => {
      const g = data.list[i],
        id = g[F.id],
        rnd = dice(id),
        known = data.known[id] || {},
        kind = kindOf(g[F.t], g[F.bar], g[F.mv]),
        pa = g[F.pa] ?? rnd() * 180,
        q = Math.min(1, g[F.ba] || 0.7);
      let flat = kind === 0 || kind === 6 ? 0.7 : kind === 1 ? 0.24 : kind === 4 ? 0.3 : 0.1,
        inc = g[F.inc];
      if (kind === 0 || kind === 6) {
        // a ball: its true flatness from what is seen of it, for a usual tilt
        inc ??= 68;
        const c = Math.cos(inc * (Math.PI / 180)) ** 2;
        flat = Math.min(1, Math.sqrt(Math.max(0.09, (q * q - c) / (1 - c))));
      } else inc ??= Math.acos(Math.sqrt(Math.max(0, Math.min(1, (q * q - flat * flat) / (1 - flat * flat))))) / (Math.PI / 180);
      // which half is nearer: known for a few (N, W, S, E as 1 to 4), otherwise by chance
      const m = (((pa + 90) % 360) * Math.PI) / 180,
        towards = [0, Math.cos(m), -Math.sin(m), -Math.cos(m), Math.sin(m)][g[F.near] || 0],
        side = towards ? -Math.sign(towards) : rnd() < 0.5 ? -1 : 1;
      return {
        id,
        g,
        kind,
        flat,
        axes: axes(g[F.ra], g[F.dec], inc, pa, side),
        at: LOOKS[id]?.at || fromRaDec(g[F.ra], g[F.dec], g[F.d] + g[F.deep]), // its depth in a group is a guess, so the text gives the plain distance
        known,
        inc,
        pa,
      };
    };
    const rank = (g, id) =>
      data.known[id]?.rank ??
      Math.round(
        Math.max(5, Math.min(62, (/^M\d/.test(id) ? 64 : 52) - Math.max(0, g[F.mv] + 5 * Math.log10(g[F.d]) + 25 - 8) * 6)),
      );
    const item = i => {
      if (made.has(i)) return made.get(i);
      const s = geo(i),
        { g, id, known } = s,
        pl = place(
          U.anchor(
            id,
            s.at.map(v => v * 1e6),
          ),
        ),
        r = g[F.r] * 1000 * PC,
        z = s.axes[2],
        x = s.axes[0],
        ly = (g[F.d] * 3.26156) / 1000,
        ours = () => known.rank || close.photo(id) || (g[F.name] && !/\d/.test(g[F.name])) || g[F.ba] < 0.45,
        x0 = {
          id,
          name: g[F.name] || id.replace(/^(NGC|IC|UGC|PGC|HCG)(\d)/, '$1 $2'),
          also: [...(g[F.also] || []), id],
          kind: known.kind || 'galaxy',
          rank: rank(g, id),
          at: () => pl,
          r,
          get view() {
            // closer to M87, or its jet would be too small to see
            return r * (LENSES[id]?.view || (id === 'M87' ? 0.45 : 2.7)) * (U.w < U.h ? 1.7 : 1);
          },
          // those with a name and the very flat ones from where everybody knows them, the others from above
          get from() {
            return ours() ? s.at.map(v => -v) : z.map((v, k) => v * 0.8 + x[k] * 0.35);
          },
          get up() {
            return ours() ? NORTH : z;
          },
          text: known.text || `${TYPE(g[F.t])}${ly < 0.02 ? ' close to our own' : ''}.`,
          shape: s,
          facts: () => [
            ['Kind', known.what || TYPE(g[F.t])],
            ['Distance', `${say(g[F.d] * MPC, 3)}, ${HOW[g[F.how]]}`],
            ['Width', `about ${say(2 * r, 2)}`],
            ['Light', `about ${amount(10 ** (-0.4 * (g[F.mv] - 4.83)))} Suns`],
            ...(g[F.z] > 0.003 ? [['Redshift', String(g[F.z])]] : []),
            ...(LOOKS[id]?.rows || []),
            ...(LENSES[id] ? [['Bent light', 'only seen from the direction of the Earth']] : []),
          ],
          get made() {
            if (known.kind === 'early' || LOOKS[id]?.first)
              return 'Even the largest telescopes see only a few points of it. Its distance, brightness and rough size are measured; all clumps, colours and stars are generated.';
            if (LENSES[id])
              return 'The bent pictures are drawn in their true size, their light and fine shape by hand. They belong to our line of sight: seen from anywhere else they would not be there, so they fade when you fly sideways. The galaxy itself is generated.';
            const p = close.photo(id);
            if (p && LOOKS[id]?.flatly)
              return `Its shape comes from a photograph (${p}, CC BY 4.0). How deep it is nobody can see, so here it lies flat in our sky.`;
            if (p && /GALEX/.test(p))
              return `Its shape comes from surveys of the whole sky (${p}): old stars, young stars, dust and glowing gas, turned so that one can look down on them. Its depth and single stars are generated.`;
            return p
              ? `Its arms come from a photograph (${p}, CC BY 4.0), turned so that one can look down on them; its depth and single stars are generated.`
              : 'Its place, size, tilt and colour are measured; the arms, clouds and single stars are generated to fit.';
          },
          links: [
            [
              'NASA/IPAC database',
              `https://ned.ipac.caltech.edu/byname?objname=${encodeURIComponent(g[F.pgc] ? 'PGC ' + g[F.pgc] : id)}`,
            ],
          ],
        };
      made.set(i, x0);
      return x0;
    };
    // one box for the companions and neighbours, further ones for the rest, so that sixteen bits place each well enough
    const single = data.list
        .map((g, i) => i)
        .filter(i => !data.list[i][F.kind] || data.list[i][F.kind] === 'merger' || data.known[data.list[i][F.id]]?.rank),
      // a pair or a group is drawn as its members, or as a photograph of all of them, never as both
      ghosts = new Set(
        data.list.flatMap(g => {
          if (g[F.kind] !== 'pair' && g[F.kind] !== 'group') return [];
          const id = g[F.id];
          return LOOKS[id]?.flatly ? ['A', 'B', 'C'].map(x => id + x) : [id];
        }),
      ),
      shells = [0.12, 1.6, 8, 40, 200, 420],
      own = [];
    const sets = shells.map((top, k) => single.filter(i => data.list[i][F.d] <= top && data.list[i][F.d] > (shells[k - 1] || 0)));
    // the farthest have a box each: a step of sixteen bits would be larger than the galaxy
    for (const i of single) if (data.list[i][F.d] > shells.at(-1)) sets.push([i]);
    for (const idx of sets) {
      if (!idx.length) continue;
      const G = idx.map(geo),
        alone = idx.length === 1,
        mid = alone ? G[0].at : [0, 0, 0],
        half = alone ? 0.05 : Math.max(...G.flatMap(s => s.at.map(Math.abs))),
        p = new Int16Array(idx.length * 4),
        a = new Uint8Array(idx.length * 4),
        b = new Uint8Array(idx.length * 4);
      G.forEach((s, j) => {
        const g = s.g;
        s.at.forEach((v, c) => (p[j * 4 + c] = Math.round(((v - mid[c]) / half) * 32767)));
        a.set(
          [code.mag(g[F.mv]), code.colour(g[F.c]), code.size(g[F.r]), s.kind * 32 + Math.round(Math.min(1, s.flat) * 31)],
          j * 4,
        );
        b.set([...pack(s.axes[2]), Math.floor(dice(s.id)() * 256), 0], j * 4);
        if (ghosts.has(s.id)) a[j * 4] = a[j * 4 + 2] = 0;
      });
      const piece = new Piece(U, mat, mid, half, p, a, b);
      piece.named = idx;
      piece.exact = Float64Array.from(G.flatMap(s => s.at));
      own.push(piece);
      pieces.push(piece);
      far.add(piece.mesh);
    }
    /** The middle of a cluster that bends light: galaxies by chance, since the surveys saw only a few there. They are never taken for real ones. */
    const crowd = (id, at, l = members(id)) => {
      const half = 4,
        p = new Int16Array(l.length * 4),
        a = new Uint8Array(l.length * 4),
        b = new Uint8Array(l.length * 4),
        rnd = dice('crowd ' + id);
      l.forEach(([v, mv, c, size], j) => {
        v.forEach((x, k) => (p[j * 4 + k] = Math.round((x / half) * 32767)));
        a.set([code.mag(mv), code.colour(c), code.size(size), Math.round((0.5 + 0.5 * rnd()) * 31)], j * 4);
        b.set([...pack([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), Math.floor(rnd() * 256), 0], j * 4);
      });
      const piece = new Piece(U, mat, at, half, p, a, b);
      piece.crowd = true;
      piece.id = 'crowd ' + id;
      pieces.push(piece);
      far.add(piece.mesh);
      return piece;
    };
    /** Clusters that one flies to or comes close to get theirs then. A few are kept. */
    const crowds = new Map(),
      fill = g => {
        if (!g || !filled(g) || crowds.has(g.id)) return;
        // what the surveys know already stays as it is: so many fewer are generated, and no second giant
        let have = 0,
          heart = false;
        for (const s of pieces) {
          if (s.crowd || s.mid.some((v, k) => Math.abs(v - g.at[k]) > s.half + 1)) continue;
          const e = s.half / 32767;
          for (let j = 0; j < s.p.length; j += 4) {
            const d = Math.hypot(
              s.p[j] * e + s.mid[0] - g.at[0],
              s.p[j + 1] * e + s.mid[1] - g.at[1],
              s.p[j + 2] * e + s.mid[2] - g.at[2],
            );
            if (d < 1) have++;
            if (d < 0.2 && decode.mag(s.a[j]) < -21.8) heart = true;
          }
        }
        const piece = crowd(g.id, g.at, crowdOf(g, have, heart));
        piece.born = performance.now();
        crowds.set(g.id, piece);
        for (const [id, old] of crowds) {
          if (crowds.size <= 5) break;
          if (id === g.id || id === U.chosen?.id) continue;
          crowds.delete(id);
          pieces.splice(pieces.indexOf(old), 1);
          far.remove(old.mesh);
          old.mesh.geometry.dispose();
        }
        stale = true;
        U.wake();
      };
    /** Galaxies of the surveys are called by their place in the sky, as astronomers do: J123456+123456 (hours, then degrees). */
    const nameAt = at => {
        const [x, y, z] = toEq(at),
          ra = (((Math.atan2(y, x) * 12) / Math.PI + 24) % 24) * 3600,
          dec = (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI,
          two = (v, n = 2) => String(Math.floor(v)).padStart(n, '0'),
          t = Math.round(ra * 10) / 10,
          s = Math.round(Math.abs(dec) * 3600);
        return `J${two(t / 3600)}${two((t / 60) % 60)}${(t % 60).toFixed(1).padStart(4, '0')}${dec < 0 ? '-' : '+'}${two(s / 3600)}${two((s / 60) % 60)}${two(s % 60)}`;
      },
      wilds = new Map(),
      wild = l => {
        if (wilds.has(l.id)) return wilds.get(l.id);
        const pl = place(
            U.anchor(
              l.id,
              l.at.map(v => v * 1e6),
            ),
          ),
          d = length(l.at),
          z = redshift(d),
          r = l.r * MPC,
          it = {
            id: l.id,
            name: (l.kind === 5 ? 'Quasar ' : 'Galaxy ') + l.id,
            kind: l.kind === 5 ? 'quasar' : 'galaxy',
            rank: 4,
            at: () => pl,
            r,
            get view() {
              return r * (U.w < U.h ? 4.6 : 2.7);
            },
            from: l.axes[2].map((v, k) => v * 0.8 + l.axes[0][k] * 0.35),
            up: l.axes[2],
            shape: l,
            text:
              l.kind === 5
                ? 'The bright middle of a far galaxy, where a huge black hole swallows gas.'
                : `${TYPE(l.t)}, one of millions whose distance has been measured by the great surveys.`,
            facts: () => [
              ['Kind', l.kind === 5 ? 'Quasar' : TYPE(l.t)],
              ['Distance today', say(d * MPC, 3)],
              ['Light on its way for', years(travel(z))],
              ['Redshift', z.toFixed(4)],
              ['Light', `about ${amount(10 ** (-0.4 * (l.mv - 4.83)))} Suns`],
            ],
            made: 'Its place, brightness and colour are measured; its shape close up is generated to fit.',
          };
        wilds.set(l.id, it);
        return it;
      };
    /** A galaxy of the surveys whose name is its place, if its box is here already. */
    const byPlace = id => {
      const m = /^J(\d\d)(\d\d)(\d\d\.\d)([+-])(\d\d)(\d\d)(\d\d)$/.exec(id);
      if (!m) return null;
      rest();
      const u = fromRaDec((+m[1] + m[2] / 60 + m[3] / 3600) * 15, (m[4] === '-' ? -1 : 1) * (+m[5] + m[6] / 60 + m[7] / 3600), 1);
      let best = null,
        top = Math.cos(4e-5);
      for (const s of pieces) {
        if (s.named || s.crowd) continue;
        const e = s.half / 32767;
        for (let i = 0, j = 0; i < s.n; i++, j += 4) {
          const x = s.p[j] * e + s.mid[0],
            y = s.p[j + 1] * e + s.mid[1],
            z = s.p[j + 2] * e + s.mid[2],
            c = (x * u[0] + y * u[1] + z * u[2]) / Math.sqrt(x * x + y * y + z * z);
          if (c > top) {
            top = c;
            best = [s, i];
          }
        }
      }
      return best && wild(lookAt(...best));
    };
    // lenses of gravity and the first galaxies have lists of their own
    const byKind = { galaxy: [], lens: [], early: [] },
      order = {};
    for (const i of single) (byKind[data.known[data.list[i][F.id]]?.kind] || byKind.galaxy).push(i);
    U.items.source({
      find: id => (byId.has(id) ? item(byId.get(id)) : wilds.get(id) || byPlace(id)),
      named: {
        n: data.list.length,
        of: i => [data.list[i][F.name] || data.list[i][F.id], ...(data.list[i][F.also] || []), data.list[i][F.id]],
        rank: i => rank(data.list[i], data.list[i][F.id]),
        item,
      },
      kinds: Object.fromEntries(Object.entries(byKind).map(([k, l]) => [k, l.length])),
      list: (kind, from, n) => {
        order[kind] ??= [...(byKind[kind] || [])].sort(
          (x, y) => rank(data.list[y], data.list[y][F.id]) - rank(data.list[x], data.list[x][F.id]),
        );
        return order[kind].slice(from, from + n).map(item);
      },
    });
    const looks = new Map(),
      /** How galaxy number i of a box looks close up. */
      lookAt = (s, i) => {
        const key = s.named ? s.named[i] : s.id + ':' + i;
        if (looks.has(key)) return looks.get(key);
        let l;
        if (s.named) {
          const G = geo(key),
            g = G.g;
          l = {
            id: G.id,
            axes: G.axes,
            r: g[F.r] / 1000,
            at: G.at,
            look: lookOf(G.id, g[F.t], g[F.bar], g[F.c], patch(g[F.mv], g[F.r]), {
              ...LOOKS[G.id],
              ...(G.known.kind === 'early' && !LOOKS[G.id] ? { first: true, disc: 0, ball: 0.05, core: 0.3 } : {}),
              // the arms turn the way they do in photographs
              ...(G.known.cw == null ? {} : { arm: [...(LOOKS[G.id]?.arm || [null, null, null]), G.known.cw ? -1 : 1] }),
            }),
          };
          if (l.look.disc === 0) l.look.flat = G.flat;
        } else {
          const j = i * 4,
            z = unpack(s.b[j], s.b[j + 1]),
            // any direction in the disc will do, but always the same one
            h = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0],
            x = [h[1] * z[2] - h[2] * z[1], h[2] * z[0] - h[0] * z[2], h[0] * z[1] - h[1] * z[0]],
            n = length(x),
            ax = x.map(v => v / n),
            kind = s.a[j + 3] >> 5,
            r = SIZE[s.a[j + 2]],
            mv = decode.mag(s.a[j]),
            c = decode.colour(s.a[j + 1]),
            at = [0, 1, 2].map(k => s.mid[k] + (s.p[j + k] * s.half) / 32767),
            id = nameAt(at),
            chance = dice(id)(),
            t =
              [-5, -1, 0, 0, 10, -5, -4][kind] ||
              (c > 0.66 ? 1 + Math.floor(chance * 2.5) : c > 0.5 ? 3 + Math.floor(chance * 3) : 5 + Math.floor(chance * 3));
          l = {
            id,
            at,
            r: r / 1000,
            mv,
            c,
            kind,
            t,
            axes: [ax, [z[1] * ax[2] - z[2] * ax[1], z[2] * ax[0] - z[0] * ax[2], z[0] * ax[1] - z[1] * ax[0]], z],
          };
          l.look = lookOf(id, t, kind === 3 ? 2 : 0, c, patch(mv, r));
          if (l.look.disc === 0) l.look.flat = (s.a[j + 3] & 31) / 31;
        }
        looks.set(key, l);
        return l;
      };

    /* ---- the surveys: files of boxes, the nearest and brightest first ---- */
    let boxes = 0;
    // [place, how far beside it, how far in front of or behind it in Mpc] where nothing of the surveys is shown
    const torn = Object.keys(LOOKS)
      .filter(id => LOOKS[id].flatly && byId.has(id))
      .map(id => [geo(byId.get(id)).at, 0.05, 6])
      // and single ones that the surveys have too, a little closer or further away
      .concat(
        Object.keys(data.known)
          .filter(id => data.known[id].alone && byId.has(id))
          .map(id => [geo(byId.get(id)).at, 0.02, 12]),
      );
    const read = (buf, survey = false) => {
      const h = new DataView(buf),
        n = h.getUint32(4, true);
      let at = 8 + n * 20;
      for (let i = 0; i < n; i++) {
        const o = 8 + i * 20,
          mid = [0, 4, 8].map(k => h.getFloat32(o + k, true)),
          half = h.getFloat32(o + 12, true),
          m = h.getUint32(o + 16, true),
          // two bytes for each place, then one for each of six other numbers
          q = new Uint8Array(buf, at + m * 6, m * 6),
          xyz = new Int16Array(buf.slice(at, at + m * 6)),
          p = new Int16Array(m * 4),
          a = new Uint8Array(m * 4),
          b = new Uint8Array(m * 4);
        for (let j = 0, k = 0; j < m; j++, k += 4) {
          p[k] = xyz[j];
          p[k + 1] = xyz[m + j];
          p[k + 2] = xyz[2 * m + j];
          a[k] = q[j];
          a[k + 1] = q[m + j];
          a[k + 2] = q[2 * m + j];
          a[k + 3] = q[3 * m + j];
          b[k] = q[4 * m + j];
          b[k + 1] = q[5 * m + j];
          b[k + 2] = j & 255;
        }
        at += m * 12;
        // what is drawn as a whole is not shown a second time
        for (const [v, across, deep] of torn) {
          if (v.some((x, k) => Math.abs(x - mid[k]) > half + deep)) continue;
          for (let j = 0; j < m; j++) {
            const w = mid.map((x, k) => x + (p[j * 4 + k] * half) / 32767),
              along = (w[0] * v[0] + w[1] * v[1] + w[2] * v[2]) / length(v);
            if (Math.abs(along - length(v)) < deep && Math.sqrt(Math.max(0, length(w) ** 2 - along * along)) < across)
              a[j * 4] = a[j * 4 + 2] = 0;
          }
        }
        const piece = new Piece(U, mat, mid, half, p, a, b);
        piece.id = boxes++;
        piece.survey = survey;
        pieces.push(piece);
        far.add(piece.mesh);
      }
      stale = true;
      U.wake();
    };
    let stale = true,
      search = null; // the one that is under way, see scan()
    read(await U.load('core/galaxies-near.bin.gz'));
    let want = null, // the files that are still missing, in their order
      busy = false;
    /** The rest of the surveys. From inside the Milky Way nobody would see them, so they are fetched on the way out. */
    const rest = async () => {
      if (busy || want?.length === 0) return;
      busy = true;
      try {
        const most = U.q.lots >= 1 ? 3 : U.q.lots >= 0.5 ? 2 : 1;
        want ??= (await U.load('galaxies/index.json', 'json')).filter(x => x[1] <= most).map(x => x[0]);
        await Promise.allSettled(
          want.map(async file => {
            read(await U.load(file, 'buffer', 'soon'), true);
            want = want.filter(x => x !== file);
            U.emit('more');
          }),
        );
      } catch {}
      // without a connection the ones that are here have to do for now
      if (want?.length !== 0) await new Promise(ok => setTimeout(ok, 20000));
      busy = false;
    };
    /** Whether something is outside the Milky Way. */
    const outside = (item, d) => {
      const pl = item?.at(d);
      return !!pl && Math.hypot(...pl.p.map((v, k) => pl.a.at[k] + v / PC)) > 3e4;
    };

    /* ---- every picture ---- */
    const START = 13, // pixels of radius at which a galaxy begins to turn from a soft shape into a whole one
      cam = [0, 0, 0],
      was = [1e9, 0, 0],
      last = [1e9, 0, 0, 0],
      best = { km: 1e24, item: null },
      near = { d: 1e9, piece: null, i: 0 };
    let groups = null,
      here = null, // the cluster with a generated crowd that one is at
      looked = -1e9,
      big = [],
      when = 0;
    marks(U, ['galaxy-cluster', 'field'], () => open.value * Math.min(1, Math.max(0, Math.log2(gaze.apart / 3)))).then(
      m => {
        groups = m;
        for (const id of [...Object.keys(LENSES), ...FIELDS]) {
          const it = m.item(id);
          if (it)
            crowd(
              id,
              it.at().a.at.map(v => v / 1e6),
            );
        }
        stale = true;
        U.wake();
      },
      () => {},
    );
    /** Which galaxy of the surveys lies in a direction. */
    function wildAt(dir, angle) {
      let got = null,
        left = 4e5;
      if (open.value < 0.3) return null;
      for (const s of pieces) {
        if (s.named || s.crowd || left < 0) continue;
        const D = length(s.off);
        if (s.gap > 0) {
          const c = (s.off[0] * dir[0] + s.off[1] * dir[1] + s.off[2] * dir[2]) / D;
          if (Math.acos(Math.min(1, Math.max(-1, c))) > Math.asin(Math.min(1, (s.half * 1.7321) / D)) + angle) continue;
        }
        left -= s.n;
        const e = s.half / 32767;
        for (let i = 0, j = 0; i < s.n; i++, j += 4) {
          const x = s.p[j] * e + s.off[0],
            y = s.p[j + 1] * e + s.off[1],
            z = s.p[j + 2] * e + s.off[2],
            d = Math.sqrt(x * x + y * y + z * z),
            c = (x * dir[0] + y * dir[1] + z * dir[2]) / d;
          if (c < 0.999) continue;
          // closer to the pointer is better, and so is brighter
          const off = Math.acos(Math.min(1, c)),
            w = off / angle + 0.35 * Math.log10(d / reach.value) + 0.12 * decode.mag(s.a[j]);
          if (off < angle * 0.7 && (!got || w < got.w)) got = { w, s, i, off, d };
        }
      }
      return got && { item: wild(lookAt(got.s, got.i)), off: got.off, km: got.d * MPC };
    }
    /** Looks through some galaxies of one piece for the closest one and for those that are large on the screen. */
    function look(s, from, to, got) {
      const e = s.half / 32767,
        [x, y, z] = s.off,
        { p, a, exact: q } = s,
        { least } = got,
        close = !s.crowd;
      for (let i = from, j = from * 4; i < to; i++, j += 4) {
        const dx = q ? q[i * 3] - cam[0] : p[j] * e + x,
          dy = q ? q[i * 3 + 1] - cam[1] : p[j + 1] * e + y,
          dz = q ? q[i * 3 + 2] - cam[2] : p[j + 2] * e + z,
          d2 = dx * dx + dy * dy + dz * dz,
          r = SIZE[a[j + 2]],
          // how close, counted in its own size: a dwarf nearby matters less than a giant
          v = d2 / r;
        if (v < got.v && close) {
          got.v = v;
          got.piece = s;
          got.i = i;
          got.d = Math.sqrt(d2);
        }
        if (r * r > least * least * 1e6 * d2) got.big.push([r, s, i, (r * r) / d2]);
      }
    }
    /** Finds the closest galaxy and the largest ones on the screen, a few thousand at a time. */
    function* scan(f) {
      const got = { v: 1e18, d: 1e9, piece: null, i: 0, big: [], least: (START * 0.9 * U.u.uDpr.value) / f.px };
      for (const s of [...pieces].sort((s, t) => s.gap - t.gap)) {
        // no galaxy here reaches further than 200,000 parsecs
        if (s.gap > got.d && s.gap > 0.2 / got.least) break;
        for (let i = 0; i < s.n; i += 3000) {
          look(s, i, Math.min(s.n, i + 3000), got);
          yield;
        }
      }
      near.d = got.d;
      near.piece = got.piece;
      near.i = got.i;
      big = got.big.sort((m, n) => n[3] - m[3]).slice(0, 40);
    }
    /** How much light galaxies have for somebody who is so many radii away from the closest one: little inside it, all of it far out. */
    const dark = k => 0.045 + 0.955 * THREE.MathUtils.smoothstep(Math.log(Math.max(k, 0.01)), Math.log(1), Math.log(9)),
      // The one that one has gone to see keeps its light when a larger one is close to it, as the Milky Way is to the Large Magellanic Cloud
      // and Andromeda to M32. Seen from far away, like the Clouds from the Earth, it is as faint as the others.
      clear = k => 0.6 * dark(k) * (1 - THREE.MathUtils.smoothstep(k, 6, 9)),
      lit = new Map(); // id -> how much of that light it has now
    let before = null;
    return {
      far,
      update(f) {
        {
          // what is chosen stands out. When another one is chosen, the first has to go before the next one comes
          const c = U.chosen,
            is = c?.area && (c.kind === 'structure' || c.kind === 'void');
          if (is && !focus.on)
            Object.assign(focus, { id: c.id, hollow: c.kind === 'void' ? 1 : 0, place: c.at(f.d), r: c.r / MPC });
          let goal = 0;
          if (focus.id) {
            focus.at = U.rel(focus.place, focus.at).map(v => v / MPC);
            const d = length(focus.at) / focus.r;
            if (is && c.id === focus.id)
              goal = THREE.MathUtils.smoothstep(d, 0.9, 1.6) * (1 - THREE.MathUtils.smoothstep(d, 14, 30));
          }
          focus.on += (goal - focus.on) * Math.min(1, f.dt * 3);
          if (Math.abs(goal - focus.on) < 0.01) focus.on = goal;
          else U.wake(200);
          if (!focus.on && !goal && !is) focus.id = null;
          if (is && c.id !== focus.id) U.wake(200);
          focusAt.value.set(...focus.at, focus.r);
          focusOn.value.set(focus.on, focus.hollow);
        }
        // the camera in Mpc from the Sun: good to some parsecs, enough for everything but the galaxy one is at
        const at = U.cam.at;
        for (let k = 0; k < 3; k++) cam[k] = (at.a.at[k] + at.p[k] / PC) / 1e6;
        let c = length(cam);
        // out in the surveys one looks deeper, since what is worth seeing is further apart
        reach.value = 150 * Math.max(1, c / 250) ** 0.8;
        const out = c > 0.02 || outside(U.target, f.d) || outside(U.chosen, f.d);
        for (const s of pieces) {
          for (let k = 0; k < 3; k++) s.off[k] = s.mid[k] - cam[k];
          s.mesh.position.set(s.off[0], s.off[1], s.off[2]);
          s.gap = Math.max(0, length(s.off) - s.half * 1.7321);
          // of a box far behind what one looks at the bright ones are enough, each with the light of those left out
          const share = s.named || s.crowd ? 1 : Math.min(1, Math.max(0.12, ((2.5 * reach.value) / (s.gap + 1)) ** 1.4));
          s.mesh.geometry.setDrawRange(0, Math.ceil(s.n * share));
          // a crowd comes up softly
          s.more = s.born ? Math.min(1, (f.now - s.born) / 1200) : share ** -0.6;
          if (s.born && s.more < 1) U.wake(200);
          // the surveys cannot be seen from inside the Milky Way
          s.mesh.visible = out || !s.survey;
          if (!s.mesh.visible) s.come = 0;
          else if (s.come < 1) {
            s.come = Math.min(1, s.come + f.dt);
            U.wake(200);
          }
        }
        if (out) rest();
        // which galaxy is close and which are large enough for a whole one: looked up again when that may have changed
        const moved = Math.hypot(cam[0] - last[0], cam[1] - last[1], cam[2] - last[2]);
        // somewhere else altogether: the answer is needed at once. Otherwise it changes slowly, and a few pictures may share the work
        const leap = f.settle || Math.hypot(cam[0] - was[0], cam[1] - was[1], cam[2] - was[2]) > near.d * 0.6;
        for (let k = 0; k < 3; k++) was[k] = cam[k];
        if (leap || (!search && (stale || moved > near.d * 0.02 || f.px !== last[3]))) {
          stale = false;
          last[0] = cam[0];
          last[1] = cam[1];
          last[2] = cam[2];
          last[3] = f.px;
          search = scan(f);
        }
        if (search) {
          const t = performance.now();
          let r;
          do r = search.next();
          while (!r.done && (leap || performance.now() - t < 0.7));
          if (r.done) search = null;
          else U.wake(100);
        }
        // the Milky Way counts too, though another part draws it
        const home = Math.max(0, c * 1000 - 8) / 15;
        let deep = home; // distance from the closest galaxy in its radii
        best.km = 1e24;
        if (near.piece) {
          const it = near.piece.named ? item(near.piece.named[near.i]) : wild(lookAt(near.piece, near.i)),
            km = U.away(it.at(f.d));
          deep = Math.min(deep, km / it.r);
          best.item = it;
          best.km = Math.max(km - it.r, 0.04 * Math.max(km, it.r * 0.1));
        }
        const to = dark(deep);
        // the largest ones become whole galaxies
        const list = [];
        for (const s of pieces) for (const v of s.hide) v.x = -1;
        let slot = 0;
        if (byId.has(U.chosen?.id)) before = U.chosen.id;
        for (const [r, s, i] of big) {
          if (list.length >= PLACES) break;
          const L = lookAt(s, i);
          if (!close.ready(L)) continue;
          const pl = U.anchor(
              L.id,
              L.at.map(v => v * 1e6),
            ),
            rel = U.rel({ a: pl, p: [0, 0, 0] }).map(v => v / MPC),
            d = length(rel),
            px = (r / 1000 / d) * f.px,
            on = THREE.MathUtils.smoothstep(px / U.u.uDpr.value, START, START * 2),
            goal = L.id === before ? clear(d / L.r) : 0;
          let own = lit.get(L.id) || 0;
          if (goal || own) {
            own += (goal - own) * (Math.abs(goal - own) > 0.3 && f.dt >= 0.1 ? 1 : Math.min(1, f.dt * 4));
            if (Math.abs(goal - own) > 0.01) U.wake(200);
            else own = goal;
            if (own) lit.set(L.id, own);
            else lit.delete(L.id);
          }
          list.push({
            ...L,
            pos: rel,
            px,
            on,
            d,
            // some are looked at from so close that they would be dim like the inside of a galaxy
            open: Math.max(open.value, L.look.lit || 0, own),
            eye: L.axes.map(e => -(e[0] * rel[0] + e[1] * rel[1] + e[2] * rel[2]) / L.r),
          });
          if (slot < 8) s.hide[slot++].set(i, 1 - on);
        }
        for (const id of lit.keys()) if (!list.some(l => l.id === id)) lit.delete(id);
        list.sort((m, n) => n.d - m.d);
        close.show(list, f);
        blown.show(list);
        young.show(list);
        bent.show(cam, f, open.value);
        // the cluster one flies to, and one that comes close by itself
        if (groups && f.now - looked > 500) {
          looked = f.now;
          here = groups.row(U.chosen?.id);
          if (!here || !filled(here)) {
            let left = 1e9;
            here = null;
            for (const g of groups.all) {
              const d = Math.hypot(g.at[0] - cam[0], g.at[1] - cam[1], g.at[2] - cam[2]) / g.r;
              if (d < 5 && d < left && filled(g)) [here, left] = [g, d];
            }
          }
          fill(here);
        }
        hot.show(here, here && groups.item(here.id), f, open.value);
        // for tests, and for whoever looks from the browser's console
        const seen = (U.galaxies ??= {});
        seen.whole = list.length;
        seen.lit = id => list.find(l => l.id === id)?.open;
        seen.boxes = boxes;
        seen.bent = bent.mesh.visible;
        seen.crowds = crowds;
        seen.gas = hot.mesh.visible;
        seen.only = focus.on > 0.9 ? focus.id : null;
        open.value += (to - open.value) * (Math.abs(to - open.value) > 0.3 && f.dt >= 0.1 ? 1 : Math.min(1, f.dt * 4));
        gaze.open = open.value;
        // eased, by the clock: the web must not flicker when one flies past something
        const spot = U.chosen?.at(f.d), // null for a craft that is not under way on this day
          it = spot ? U.away(spot) / MPC : 1e9,
          apart = Math.max(0.01, Math.min(it, 6 + 10 * (near.piece ? near.d : c))),
          pace = Math.min(1, (f.now - when) / 900);
        when = f.now;
        gaze.apart *= (apart / gaze.apart) ** pace;
        if (Math.abs(Math.log(apart / gaze.apart)) > 0.05) U.wake(200);
      },
      room: () => best,
      labels(f, add) {
        const seen = [];
        for (const s of own)
          for (let j = 0; j < s.n && j < 1500; j++) {
            const i = s.named[j],
              e = s.half / 32767,
              dx = s.p[j * 4] * e + s.off[0],
              dy = s.p[j * 4 + 1] * e + s.off[1],
              dz = s.p[j * 4 + 2] * e + s.off[2],
              d = Math.hypot(dx, dy, dz),
              g = data.list[i],
              big = (g[F.r] / 1000 / d) * f.px,
              w =
                rank(g, g[F.id]) +
                9 * Math.log2(Math.max(0.005, big / 6)) * (big > 6 ? 0.6 : 1) -
                // at a galaxy only its neighbours have names
                16 * Math.max(0, Math.log2(d / Math.max(1.2, 5 * gaze.apart)));
            if (w > 12 && d < 3000) seen.push([w, i, dx, dy, dz]);
          }
        seen.sort((a, b) => b[0] - a[0]);
        for (const [w, i, x, y, z] of seen.slice(0, 40)) add(item(i), Math.min(99, w), [x * MPC, y * MPC, z * MPC]);
        groups?.labels(cam, f, add);
      },
      pick(dir, angle) {
        let got = null;
        for (const s of own)
          for (let j = 0; j < s.n; j++) {
            const e = s.half / 32767,
              dx = s.p[j * 4] * e + s.off[0],
              dy = s.p[j * 4 + 1] * e + s.off[1],
              dz = s.p[j * 4 + 2] * e + s.off[2],
              d = Math.hypot(dx, dy, dz),
              c = (dx * dir[0] + dy * dir[1] + dz * dir[2]) / d;
            if (c < 0.9) continue;
            const r = data.list[s.named[j]][F.r] / 1000 / d,
              off = Math.max(0, Math.acos(Math.min(1, c)) - r * 0.6);
            if (off < angle && (!got || off / angle - Math.min(1, r * 8) < got.w))
              got = { w: off / angle - Math.min(1, r * 8), i: s.named[j], off, d };
          }
        if (got) return { item: item(got.i), off: got.off, km: got.d * MPC };
        // then clusters, then any of the millions that is bright enough to be seen
        return groups?.pick(cam, dir, angle) || wildAt(dir, angle);
      },
    };
  },
};
