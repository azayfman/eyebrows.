// Galaxies at their real places: a list of those with a name, then the great surveys, piece by piece.
import { MPC, PC, fromRaDec, length, place, say } from '../space.js';
import { dice } from '../glsl.js';
import { KIND, axes, closeups, code, decode, kindOf, lookOf, pack, specks } from '../look/galaxy.js';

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
      mat.uniformsNeedUpdate = true;
    };
    this.off = [0, 0, 0]; // its middle from the camera, Mpc
  }
}

export default {
  id: 'galaxies',
  name: 'Galaxies',
  async make(U) {
    const { THREE } = U,
      far = new THREE.Group(),
      open = { value: 0 }, // 0 inside a galaxy, where the others are faint, 1 in the dark between them
      reach = { value: 200 }, // how far one sees, in Mpc
      mat = specks(U, { uOpen: open, uReach: reach }),
      pieces = [],
      close = closeups(U),
      data = await U.load('core/galaxies.json.gz', 'json'),
      F = Object.fromEntries(data.fields.map((f, i) => [f, i])),
      byId = new Map(data.list.map((g, i) => [g[F.id], i])),
      made = new Map();
    U.items.kind('galaxy', 'Galaxies', 40);
    far.add(close.mesh, close.dots);

    /* ---- the galaxies with a name ---- */
    /** Place, tilt and size of a galaxy in the list. */
    const geo = i => {
      const g = data.list[i],
        id = g[F.id],
        rnd = dice(id),
        known = data.known[id] || {},
        kind = KIND[Object.keys(KIND)[kindOf(g[F.t], g[F.bar])]],
        pa = g[F.pa] ?? rnd() * 180,
        q = Math.min(1, g[F.ba] || 0.7);
      let flat = kind === 0 ? 0.7 : kind === 1 ? 0.24 : kind === 4 ? 0.3 : 0.1,
        inc = g[F.inc];
      if (kind === 0) {
        // a ball: its true flatness from what is seen of it, for a usual tilt
        inc ??= 68;
        const c = Math.cos(inc * (Math.PI / 180)) ** 2;
        flat = Math.min(1, Math.sqrt(Math.max(0.09, (q * q - c) / (1 - c))));
      } else inc ??= Math.acos(Math.sqrt(Math.max(0, Math.min(1, (q * q - flat * flat) / (1 - flat * flat))))) / (Math.PI / 180);
      // which half is nearer: known for a few (N, W, S, E as 1 to 4), otherwise by chance
      const m = (((pa + 90) % 360) * Math.PI) / 180,
        towards = [0, Math.cos(m), -Math.sin(m), -Math.cos(m), Math.sin(m)][g[F.near] || 0],
        side = towards ? Math.sign(towards) : rnd() < 0.5 ? -1 : 1;
      return {
        id,
        g,
        kind,
        flat,
        axes: axes(g[F.ra], g[F.dec], inc, pa, side),
        at: fromRaDec(g[F.ra], g[F.dec], g[F.d]),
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
        x0 = {
          id,
          name: g[F.name] || id.replace(/^(NGC|IC|UGC|PGC|HCG)(\d)/, '$1 $2'),
          also: [...(g[F.also] || []), id],
          kind: 'galaxy',
          rank: rank(g, id),
          at: () => pl,
          r,
          get view() {
            return r * (U.w < U.h ? 4.6 : 2.7);
          },
          from: z.map((v, k) => v * 0.8 + x[k] * 0.35),
          up: z,
          text: known.text || `${TYPE(g[F.t])}${ly < 0.02 ? ' close to our own' : ''}.`,
          shape: s,
          facts: () => [
            ['Kind', TYPE(g[F.t])],
            ['Distance', `${say(g[F.d] * MPC)}, ${HOW[g[F.how]]}`],
            ['Width', say(2 * r)],
            ['Light', `${Math.round(10 ** (-0.4 * (g[F.mv] - 4.83)) / 1e6).toLocaleString('en-US')} million Suns`],
            ...(g[F.z] > 0.003 ? [['Redshift', String(g[F.z])]] : []),
          ],
          made: 'Its place, size, tilt and colour are measured; the arms, clouds and single stars are generated to fit.',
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
    const single = data.list.map((g, i) => i).filter(i => !data.list[i][F.kind] || data.list[i][F.kind] === 'merger'),
      shells = [0.12, 1.6, 8, 40, 200, 1e9],
      own = [];
    shells.forEach((top, k) => {
      const idx = single.filter(i => data.list[i][F.d] <= top && data.list[i][F.d] > (shells[k - 1] || 0));
      if (!idx.length) return;
      const G = idx.map(geo),
        half = Math.max(...G.flatMap(s => s.at.map(Math.abs))),
        p = new Int16Array(idx.length * 4),
        a = new Uint8Array(idx.length * 4),
        b = new Uint8Array(idx.length * 4);
      G.forEach((s, j) => {
        const g = s.g;
        s.at.forEach((v, c) => (p[j * 4 + c] = Math.round((v / half) * 32767)));
        a.set(
          [code.mag(g[F.mv]), code.colour(g[F.c]), code.size(g[F.r]), s.kind * 32 + Math.round(Math.min(1, s.flat) * 31)],
          j * 4,
        );
        b.set([...pack(s.axes[2]), Math.floor(dice(s.id)() * 256), 0], j * 4);
      });
      const piece = new Piece(U, mat, [0, 0, 0], half, p, a, b);
      piece.named = idx;
      own.push(piece);
      pieces.push(piece);
      far.add(piece.mesh);
    });
    U.items.source({
      find: id => (byId.has(id) ? item(byId.get(id)) : null),
      search(q) {
        const w = q.replace(/\s+/g, ''),
          out = [];
        for (let i = 0; i < data.list.length && out.length < 40; i++) {
          const g = data.list[i];
          if ([g[F.id], g[F.name] || '', ...(g[F.also] || [])].some(t => t.toLowerCase().replace(/\s+/g, '').includes(w)))
            out.push(item(i));
        }
        return out;
      },
      kinds: { galaxy: single.length },
      list: (_, from, n) => {
        order ??= [...single].sort((x, y) => rank(data.list[y], data.list[y][F.id]) - rank(data.list[x], data.list[x][F.id]));
        return order.slice(from, from + n).map(item);
      },
    });
    let order = null;
    const looks = new Map(),
      /** How galaxy number i of a box looks close up. */
      lookAt = (s, i) => {
        const k = s.named[i];
        if (!looks.has(k)) {
          const G = geo(k),
            g = G.g;
          looks.set(k, { id: G.id, axes: G.axes, r: g[F.r] / 1000, at: G.at, look: lookOf(G.id, g[F.t], g[F.bar], g[F.c]) });
        }
        return looks.get(k);
      };

    /* ---- every picture ---- */
    const START = 13, // pixels of radius at which a galaxy begins to turn from a soft shape into a whole one
      SIZE = Array.from({ length: 256 }, (_, i) => decode.size(i)),
      big = [],
      cam = [0, 0, 0],
      best = { km: 1e24, item: null },
      near = { d: 1e9, size: 1, piece: null, i: 0 };
    return {
      far,
      update(f) {
        // the camera in Mpc from the Sun: good to some parsecs, enough for everything but the galaxy one is at
        const at = U.cam.at;
        for (let k = 0; k < 3; k++) cam[k] = (at.a.at[k] + at.p[k] / PC) / 1e6;
        near.d = 1e9;
        near.piece = null;
        big.length = 0;
        const least = (START * U.u.uDpr.value) / f.px;
        for (const s of pieces) {
          for (let k = 0; k < 3; k++) s.off[k] = s.mid[k] - cam[k];
          s.mesh.position.set(s.off[0], s.off[1], s.off[2]);
          const e = s.half / 32767,
            [x, y, z] = s.off,
            { p, a } = s;
          for (let i = 0, j = 0; i < s.n; i++, j += 4) {
            const dx = p[j] * e + x,
              dy = p[j + 1] * e + y,
              dz = p[j + 2] * e + z,
              // how close, counted in its own size: a dwarf nearby matters less than a giant
              d = Math.sqrt(dx * dx + dy * dy + dz * dz),
              r = SIZE[a[j + 2]],
              v = d / Math.sqrt(r);
            if (r > least * 1000 * d) big.push([(r / 1000 / d) * f.px, s, i]);
            if (v < near.d) {
              near.d = v;
              near.piece = s;
              near.i = i;
            }
          }
        }
        // the Milky Way counts too, though another part draws it
        const c = length(cam),
          home = Math.max(0, c * 1000 - 8) / 15;
        let deep = home; // distance from the closest galaxy in its radii
        best.km = 1e24;
        if (near.piece?.named) {
          const it = item(near.piece.named[near.i]),
            km = U.away(it.at());
          deep = Math.min(deep, km / it.r);
          best.item = it;
          best.km = Math.max(km - it.r, 0.04 * Math.max(km, it.r * 0.1));
        }
        const to = 0.045 + 0.955 * THREE.MathUtils.smoothstep(Math.log(Math.max(deep, 0.01)), Math.log(1), Math.log(9));
        // the largest ones become whole galaxies
        big.sort((m, n) => n[0] - m[0]);
        const list = [];
        for (const s of pieces) for (const v of s.hide) v.x = -1;
        let slot = 0;
        for (const [px, s, i] of big) {
          if (list.length >= 6 || !s.named) break;
          const L = lookAt(s, i);
          if (!close.ready(L)) continue;
          const pl = U.anchor(
              L.id,
              L.at.map(v => v * 1e6),
            ),
            rel = U.rel({ a: pl, p: [0, 0, 0] }).map(v => v / MPC),
            d = length(rel),
            on = THREE.MathUtils.smoothstep(px / U.u.uDpr.value, START, START * 2);
          list.push({ ...L, pos: rel, px, on, d, eye: L.axes.map(e => -(e[0] * rel[0] + e[1] * rel[1] + e[2] * rel[2]) / L.r) });
          s.hide[slot++ % 8].set(i, 1 - on);
        }
        list.sort((m, n) => n.d - m.d);
        close.show(list, f);
        open.value += (to - open.value) * (Math.abs(to - open.value) > 0.3 && f.dt >= 0.1 ? 1 : Math.min(1, f.dt * 4));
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
              big = (decode.size(s.a[j * 4 + 2]) / 1000 / d) * f.px,
              g = data.list[i],
              w = rank(g, g[F.id]) + 9 * Math.log2(Math.max(0.005, big / 6)) * (big > 6 ? 0.6 : 1);
            if (w > 12) seen.push([w, i, dx, dy, dz]);
          }
        seen.sort((a, b) => b[0] - a[0]);
        for (const [w, i, x, y, z] of seen.slice(0, 40)) add(item(i), Math.min(99, w), [x * MPC, y * MPC, z * MPC]);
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
            const r = decode.size(s.a[j * 4 + 2]) / 1000 / d,
              off = Math.max(0, Math.acos(Math.min(1, c)) - r * 0.6);
            if (off < angle && (!got || off / angle - Math.min(1, r * 8) < got.w))
              got = { w: off / angle - Math.min(1, r * 8), i: s.named[j], off, d };
          }
        return got && { item: item(got.i), off: got.off, km: got.d * MPC };
      },
    };
  },
};
