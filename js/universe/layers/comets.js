// Comets, visitors from other stars, and the idea of the Oort cloud. Each has its cloud and tails, which grow and shrink with
// the distance from the Sun.
import { place, SOL, AU, PC, length } from '../space.js';
import * as E from '../../astro/ephem.js';
import { rockBody } from '../look/rock.js';
import { cometGlow } from '../look/tail.js';
import { thread } from '../look/thread.js';
import { alone, dots, lamp, openness } from '../small/dots.js';
import { COMETS } from '../small/comets.js';
import { COMMON, LAMP, SPOT, dice } from '../glsl.js';

const GM = 0.00029591220828411956; // pull of the Sun, AU³ per day²
const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  log = Math.log10,
  fold = s =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f\u02bb'’()]/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  day = d => new Date(E.time(d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
  round = (x, n = 2) => (x ? Number(x.toPrecision(n)).toLocaleString('en-US') : '0');

/**
 * The numbers of the visit to the Sun that a day belongs to. The planets change a comet's path at every lap, so those of the
 * famous ones are kept for each visit. row: a row of comets.json.gz, whose numbers are for the day the file was made when the
 * row says so; visits: [[e, q, i, node, perihelion, day], ...] or nothing.
 */
export function visit(row, visits, d, made = Infinity) {
  if (!visits?.length) return row;
  const v = visits.reduce((a, b) => (Math.abs(d - b[5]) < Math.abs(d - a[5]) ? b : a)),
    same = Math.abs(v[5] - row[7]) < 200;
  if (same ? row[13] && Math.abs(d - made) < Math.abs(d - v[5]) : Math.abs(d - row[7]) < Math.abs(d - v[5])) return row;
  return [row[0], row[1], ...v];
}
/** Where a comet is on its path: the state at its closest point to the Sun, carried on. x, y, z in AU, then AU per day. */
export function perihelion([, , e, q, i, node, peri]) {
  const R = Math.PI / 180,
    [ci, si] = [Math.cos(i * R), Math.sin(i * R)],
    [co, so] = [Math.cos(node * R), Math.sin(node * R)],
    [cw, sw] = [Math.cos(peri * R), Math.sin(peri * R)],
    P = [cw * co - sw * so * ci, cw * so + sw * co * ci, sw * si],
    Q = [-sw * co - cw * so * ci, -sw * so + cw * co * ci, cw * si],
    v = Math.sqrt((GM * (1 + e)) / q);
  return { P, Q, s: [...P.map(x => x * q), ...Q.map(x => x * v)] };
}
/**
 * How a comet of this brightness looks at R AU from the Sun: km for the tails and the round cloud, strength of gas and dust, 0 to 1.
 * Averages over many comets; a single one can differ by several times.
 */
export function activity(M1, K1, R) {
  const m = Math.max(-1.6, M1 + K1 * log(R)), // magnitude 1 AU from the Earth
    large = smooth(9, 2, M1), // the great ones wake up farther from the Sun
    ice = 1 - smooth(2.2 + 1.6 * large, 5 + 5 * large, R),
    dust = 1 - smooth(3.4 + 4 * large, 7 + 13 * large, R),
    strong = smooth(17, 1, m);
  return {
    m,
    long: 10 ** (8.05 - 0.15 * (m + 1)) * (0.25 + 0.75 * ice),
    wide: 10 ** (5.75 - 0.07 * (m + 1)) * (0.3 + 0.7 * dust),
    blue: ice * (0.35 + 0.65 * strong),
    pale: dust * (0.45 + 0.55 * strong),
    strong: strong * dust,
  };
}

/** The Oort cloud: points that nobody has seen, so faint that one sees through them, and only from far out. */
function oortCloud(U) {
  const { THREE } = U,
    rnd = dice('oort'),
    n = Math.round(26000 * (0.35 + 0.65 * U.q.lots)),
    pos = new Float32Array(3 * n),
    g = new THREE.BufferGeometry();
  for (let k = 0; k < n; k++) {
    const z = 2 * rnd() - 1,
      a = 2 * Math.PI * rnd(),
      // AU: a thick inner part that is a little flat, and a round thin outer one
      inner = rnd() < 0.16,
      r = (inner ? 2000 * 10 ** rnd() : 10 ** (4.25 + 0.75 * rnd() ** 0.8)) * (AU / PC),
      flat = inner ? 0.45 : 1,
      s = Math.sqrt(1 - z * z);
    pos.set([r * s * Math.cos(a), r * s * Math.sin(a), r * z * flat], 3 * k);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const u = { ...U.u, uShow: { value: 0 } },
    mesh = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: `${COMMON}${LAMP} uniform float uShow; varying float vS; void main(){
  vec4 p = modelViewMatrix * vec4(position, 1.); float d = length(p.xyz);
  gl_Position = projectionMatrix * p; gl_PointSize = uDpr * clamp(1.4 + .05 / d, 1.4, 3.); vS = uShow * steady(d); }`,
        fragmentShader: `${SPOT} varying float vS; void main(){ gl_FragColor = vec4(vec3(.62, .74, 1.) * vS * spot(gl_PointCoord), 1.); }`,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
  mesh.frustumCulled = false;
  return { mesh, u };
}

export default {
  id: 'comets',
  name: 'Comets',
  async make(U) {
    const { THREE } = U,
      near = new THREE.Group(),
      mid = new THREE.Group(),
      { rows, fields, made, visits = {} } = await U.load('small/comets.json.gz', 'json'),
      madeOn = E.days(Date.parse(made)),
      F = Object.fromEntries(fields.map((f, i) => [f, i]));

    U.items.kind('comet', 'Comets', 46);
    U.items.kind('interstellar', 'Visitors from other stars', 47);

    /* ---- all of them as items ---- */
    const front = n => n.match(/^(\d+[PDI]\/)/)?.[1] || n.split(' (')[0],
      // the famous ones go by the name that people use
      called = (id, [first = id] = []) => (/^67P/.test(id) ? id : /Comet/.test(first) || first === id ? first : 'Comet ' + first),
      byId = new Map(),
      words = [],
      all = rows.map(row => {
        const id = row[0],
          // "73P/Schwassmann-Wachmann 3-AF" is only a piece of the famous one
          piece = /^\d+[PD]\/.*\d-[A-Z]{1,2}$/.test(id),
          known = piece ? null : COMETS[front(id)],
          laps = piece ? null : visits[id.split('/')[0]],
          M1 = row[F.M1] ?? 14,
          K1 = Math.min(20, Math.max(5, row[F.K1] ?? 10)),
          alien = row[1] === 'I',
          km = row[F.km] || known?.[4] || Math.min(30, Math.max(0.4, 10 ** (0.95 - 0.085 * M1))),
          measured = row[F.km] || known?.[4],
          pl = place(SOL, [0, 0, 0]),
          bare = id.replace(/^\d+[PDI]\//, '').replace(/^[CPDI]\/[^(]*\((.*)\)$/, '$1');
        const it = {
          id,
          name: known && !alien ? called(id, known[2]) : id,
          also: [id, bare, ...(known?.[2] || []), 'Comet ' + bare, ...(row[F.also] ? [row[F.also]] : [])],
          kind: alien ? 'interstellar' : 'comet',
          rank: known?.[0] ?? Math.max(4, Math.min(26, 26 - 1.5 * (M1 - 4) - (row[1] === 'P' ? 0 : 4))),
          r: km / 2,
          colour: alien ? '#b6f0dc' : '#a9cdf5',
          row,
          M1,
          K1,
          // the numbers of the visit that the shown day belongs to, and what follows from them
          way: row,
          ...perihelion(row),
          form: known?.[3] || '',
          rel: [0, 0, 0],
          p: [0, 0, 0], // km from the Sun
          v: [0, 0, 0], // km per day
          when: NaN,
          far: 1e30,
          R: 1,
          act: null,
          /** Its place, worked out for this day. */
          go(d) {
            if (laps) {
              const way = visit(row, laps, d, madeOn);
              if (way[F.tp] !== it.way[F.tp]) Object.assign(it, perihelion(way), { way });
            }
            const o = E.coast(it.s, d - it.way[F.tp]);
            for (let k = 0; k < 3; k++) {
              it.p[k] = o[k] * AU;
              it.v[k] = o[k + 3] * AU;
            }
            it.R = length(o.slice(0, 3));
            // ʻOumuamua showed no cloud at all
            it.act =
              id[0] === '1' && alien ? { m: 40, long: 1e4, wide: 1e3, blue: 0, pale: 0, strong: 0 } : activity(M1, K1, it.R);
            it.when = d;
          },
          at(d) {
            if (it.when !== d) it.go(d);
            for (let k = 0; k < 3; k++) pl.p[k] = it.p[k];
            return pl;
          },
          // the whole comet with its tails when it has them, otherwise the lump itself
          get view() {
            const d = U.days();
            if (!(Math.abs(it.when - d) < 1)) it.go(d);
            return it.act.strong > 0.04 ? 0.95 * it.act.long : km * 1.7;
          },
          from(d) {
            it.at(d);
            const n = length(it.p),
              away = it.p.map(x => x / n),
              side = [
                away[1] * it.v[2] - away[2] * it.v[1],
                away[2] * it.v[0] - away[0] * it.v[2],
                away[0] * it.v[1] - away[1] * it.v[0],
              ],
              m = length(side) || 1,
              t = it.act.strong > 0.04 ? 0.5 : -0.8; // a little from behind to see the whole tail, or from the sunny side
            return side.map((x, k) => (x / m) * Math.sign(side[2] || 1) + t * away[k]);
          },
          text: known?.[1] || (row[1] === 'D' ? 'Lost: it broke up, or nobody has seen it again.' : ''),
          facts(d) {
            it.at(d);
            const v = length(it.v) / 86400,
              e = it.way[F.e],
              q = it.way[F.q],
              tp = it.way[F.tp],
              a = q / (1 - e),
              years = e < 1 ? a ** 1.5 : Infinity,
              earth = E.earthAt(d),
              away = Math.hypot(...it.p.map((x, k) => x / AU - earth[k])),
              when = tp - d,
              act = it.act,
              out = [];
            if (alien) out.push(['Comes from', 'Another star, nobody knows which. It passes the Sun once and leaves for good']);
            out.push(
              ['From the Sun', `${it.R.toFixed(2)} AU, now moving at ${v.toFixed(1)} km/s`],
              ['From the Earth', `${away.toFixed(2)} AU`],
              [
                'Closest to the Sun',
                `${q.toFixed(q < 0.1 ? 4 : 2)} AU, on ${day(tp)}` +
                  (Math.abs(when) < 400
                    ? `, ${Math.abs(when) < 1 ? 'now' : when > 0 ? `in ${Math.round(when)} days` : `${Math.round(-when)} days ago`}`
                    : ''),
              ],
            );
            if (years < 1e6)
              out.push(['Goes round the Sun', years < 200 ? `In ${years.toFixed(1)} years` : `In about ${round(years)} years`]);
            else if (!alien) out.push(['Orbit', 'So long that nobody can say when it will come back, if ever']);
            out.push(
              [
                'Nucleus',
                measured ? `${round(measured)} km across` : `Perhaps ${round(km, 1)} km across, a guess from its brightness`,
              ],
              act.strong > 0.01 && act.blue + act.pale > 0.05
                ? [
                    'Cloud and tails here',
                    `Cloud about ${round(2 * act.wide, 1)} km wide, tails about ${round(act.long, 1)} km long. An estimate from its brightness`,
                  ]
                : ['Cloud and tails here', 'None to be seen so far from the Sun'],
            );
            // the planets pull a comet off this path a little at every lap
            if (years < 1000 && Math.abs(when) > 0.75 * years * 365.25)
              out.push([
                'Note',
                `Its place here is only rough: its orbit was measured for its visit of ${new Date(E.time(tp)).getUTCFullYear()}, and the planets change it at every lap`,
              ]);
            return out;
          },
        };
        it.made =
          (it.form.startsWith('shape:') ? 'The shape is measured.' : 'Shape and surface are generated.') +
          ' Cloud and tails are generated from its brightness and distance from the Sun.';
        byId.set(id, it);
        words.push(fold([id, ...it.also].join(' | ')));
        return it;
      }),
      own = all.filter(it => it.rank >= 30),
      count = { comet: all.filter(it => it.kind === 'comet').length, interstellar: 3 };
    const order = [...all].sort((a, b) => b.rank - a.rank);
    U.items.source({
      kinds: count,
      find(id) {
        id = String(id);
        const it = byId.get(id);
        if (it) return it;
        const f = fold(id);
        return f.length > 1 ? order.find(o => fold(o.name) === f || o.also.some(a => fold(a) === f)) || null : null;
      },
      search(q, n) {
        q = fold(q);
        const w = q.split(' '),
          hits = [];
        all.forEach((it, i) => {
          if (w.every(x => words[i].includes(x)))
            hits.push([it, it.rank + (words[i].split(' | ').some(t => t.startsWith(q)) ? 30 : 0)]);
        });
        return hits
          .sort((a, b) => b[1] - a[1])
          .slice(0, n)
          .map(h => h[0]);
      },
      list: (kind, from, n) => order.filter(it => it.kind === kind).slice(from, from + n),
    });

    /* ---- the Oort cloud ---- */
    const sun = place(SOL),
      oort = oortCloud(U);
    mid.add(oort.mesh);
    U.items.kind('region', 'Regions of the solar system', 30);
    const cloud = {
      id: 'oort-cloud',
      name: 'Oort cloud',
      also: ['Oort'],
      kind: 'region',
      rank: 56,
      r: 1e5 * AU,
      view: 2.6e5 * AU,
      at: () => sun,
      from: [0.4, -0.85, 0.5],
      colour: '#9fb8e8',
      whole: true,
      text: 'A huge, thin shell of icy lumps around the solar system, from which comets with very long orbits come. Nobody has ever seen it: we know of it only because such comets arrive from all directions.',
      made: 'Nobody has seen it. These points only show where the lumps should be, not real ones, and in truth they are far too faint and too far apart to be seen.',
      facts: () => [
        ['From the Sun', 'About 2,000 to 100,000 AU, almost halfway to the next star'],
        ['Number of lumps', 'Perhaps a trillion larger than 1 km, an estimate'],
        ['Distance between them', 'Tens of millions of km'],
        ['Known since', 'Jan Oort worked out in 1950 that it must exist'],
      ],
    };
    U.items.add([cloud]);

    /* ---- drawing ---- */
    const lights = dots(U, 700),
      path = thread(U, { n: 420, colour: '#9ec6e8', width: 1.1 }),
      GLOWS = U.q.name === 'low' ? 2 : U.q.name === 'medium' ? 3 : 5,
      glows = Array.from({ length: GLOWS }, () => ({ glow: null, it: null })),
      bodies = new Map(),
      cam = [0, 0, 0],
      tmp = [0, 0, 0],
      base = place(SOL, [0, 0, 0]),
      l = [0, 0],
      GREY = [0.78, 0.9, 1],
      closest = { km: 1e24, item: null };
    near.add(lights.mesh, path.mesh);

    let drawn = '';
    const drawPath = (it, f) => {
      if (!it || !byId.has(it.id) || U.show.orbits === false) return (path.hide(), (drawn = ''));
      U.put(path.mesh, it.at(f.d));
      const key = it.id + Math.round(f.d * 48);
      if (key === drawn) return;
      drawn = key;
      const e = it.way[F.e],
        q = it.way[F.q],
        x0 = (it.p[0] * it.P[0] + it.p[1] * it.P[1] + it.p[2] * it.P[2]) / AU,
        y0 = (it.p[0] * it.Q[0] + it.p[1] * it.Q[1] + it.p[2] * it.Q[2]) / AU,
        // half the angle at the Sun as its tangent: even steps in its area sine give good points near and far
        t0 = Math.asinh(y0 / (Math.hypot(x0, y0) + x0 || 1e-9)),
        far = Math.max(150, 2.2 * it.R),
        limit =
          e < 1 && (q * (1 + e)) / (1 - e) < far
            ? 7
            : Math.asinh(Math.sqrt(Math.max(0.01, (far - q) / (q + (far * (e - 1)) / (1 + e)))));
      path.draw(420, (n, o) => {
        const s = n / 209.5 - 1,
          to = s < 0 ? -limit - t0 : limit - t0,
          T = Math.sinh(t0 + to * Math.abs(s) ** 2.6),
          c = (1 - T * T) / (1 + T * T),
          sn = (2 * T) / (1 + T * T),
          r = (q * (1 + e)) / Math.max(1e-6, 1 + e * c),
          x = (r * c - x0) * AU,
          y = (r * sn - y0) * AU;
        for (let j = 0; j < 3; j++) o[j] = it.P[j] * x + it.Q[j] * y;
        o[3] = Math.min(0.5, 0.06 + 0.44 * (1 - Math.abs(s)) ** 0.7) * smooth(0, 0.03, Math.abs(s));
      });
    };
    const X = [0, 0, 0],
      Y = [0, 0, 0];
    const glowAt = (g, it, f, fade) => {
      g.glow ??= cometGlow(U, { seed: 1 + (dice(it.id)() % 1) * 40 });
      if (!g.glow.mesh.parent) near.add(g.glow.mesh);
      g.glow.u.uSeed.value = 1 + dice(it.id)() * 40;
      const n = length(it.p),
        v = length(it.v) || 1;
      let s = 0;
      for (let k = 0; k < 3; k++) {
        X[k] = it.p[k] / n;
        s += (X[k] * it.v[k]) / v;
      }
      for (let k = 0; k < 3; k++) Y[k] = -it.v[k] / v + s * X[k];
      const m = length(Y) || 1;
      for (let k = 0; k < 3; k++) Y[k] /= m;
      for (let k = 0; k < 3; k++) base.p[k] = it.p[k];
      g.glow.update(f, base, { ...it.act, core: it.r, away: X, behind: Y, fade, light: U.sun.colour });
      g.glow.mesh.visible = true;
    };

    let last = 0,
      turn = 0,
      R = 0,
      open = 1,
      shown = [];
    const update = f => {
      U.rel(sun, tmp);
      for (let k = 0; k < 3; k++) cam[k] = -tmp[k];
      R = length(cam) / AU;
      closest.km = 1e24;
      closest.item = null;
      // the shell of points appears on the way out and goes when the next stars are nearer
      const see = smooth(250, 6000, R) * (1 - smooth(5.5e5, 2.4e6, R));
      const chosenCloud = U.chosen === cloud || U.target === cloud;
      oort.u.uShow.value = see * (chosenCloud ? 0.17 : 0.07);
      oort.mesh.visible = see > 0.01;
      if (oort.mesh.visible) U.put(oort.mesh, sun, 'mid');
      near.visible = R < 30000;
      if (!near.visible) return;
      open = openness(
        cam.map(x => x / AU),
        f.d,
      );
      const fast = Math.abs(f.d - last) > 0.02,
        parts = fast ? 4 : 32;
      last = f.d;
      turn = (turn + 1) % parts;
      lights.clear();
      for (const g of glows) if (g.glow) g.glow.mesh.visible = false;
      for (const b of bodies.values()) b.body.group.visible = false;
      shown = [];
      const marks = open * (1 - smooth(800, 4000, R));
      for (let i = 0; i < all.length; i++) {
        const it = all[i],
          chosen = U.chosen === it || U.target === it;
        if (chosen || it.far < 3e6 || i % parts === turn || !(Math.abs(it.when - f.d) < 40)) it.go(f.d);
        const dt = f.d - it.when;
        for (let k = 0; k < 3; k++) it.rel[k] = it.p[k] + it.v[k] * dt - cam[k];
        const d = (it.far = length(it.rel)),
          a = it.act,
          m = Math.min(a.m, it.M1 + 9) + 5 * log(d / AU),
          px = (a.long / d) * f.px; // how long the tails are on the screen
        if (d - it.r < closest.km && (chosen || d < 200 * it.r)) {
          closest.km = Math.max(1e-3, d - it.r);
          closest.item = it;
        }
        it.size = a.strong > 0.004 ? px : 0;
        if (it.size > 5 || (chosen && it.size > 1)) shown.push(it);
        lamp(U, m, l);
        // the light of a cloud that can be seen as one is not in one point
        let s = l[1] * (1 - 0.75 * smooth(6, 60, px) * smooth(0.004, 0.05, a.strong)),
          w = l[0];
        const mark = chosen ? 0.45 : it.rank >= 44 ? 0.16 * marks : 0;
        if (s < mark) {
          s = mark;
          w = Math.max(w, U.u.uDpr.value * 2.8);
        }
        s *= smooth(1.5, 8, d / PC / Math.max(U.u.uStep?.value || 0, 1e-30));
        const wide = (it.r / d) * f.px;
        s *= 1 - smooth(0.6, 2.4, wide);
        if (s > 0.01) lights.add(it.rel, GREY, w, s);
        if (wide > 0.4) {
          let b = bodies.get(it);
          if (!b) {
            b = {
              body: rockBody(U, {
                id: it.id,
                r: it.r,
                kind: it.kind === 'interstellar' && it.id[0] === '1' ? 'red' : 'comet',
                form: it.form,
                spin: it.row[F.spin],
              }),
            };
            bodies.set(it, b);
            near.add(b.body.group);
          }
          b.seen = f.now;
          b.body.group.visible = true;
          b.body.u.uFade.value = smooth(0.4, 2, wide);
          b.body.update(f, it.at(f.d), U.sun);
        }
      }
      lights.done();
      // only a few clouds are drawn as such: the ones that are largest on the screen
      shown.sort((a, b) => (U.chosen === b) - (U.chosen === a) || b.size - a.size);
      shown.length = Math.min(shown.length, GLOWS);
      shown.forEach((it, i) => glowAt(glows[i], it, f, (0.3 + 0.7 * it.act.strong) * smooth(1, 24, it.size)));
      drawPath(U.chosen, f);
      if (bodies.size > 3)
        for (const [it, b] of bodies)
          if (f.now - b.seen > 5000) {
            near.remove(b.body.group);
            b.body.dispose();
            bodies.delete(it);
            break;
          }
    };
    return {
      near,
      mid,
      update,
      room: () => closest,
      labels(f, add) {
        if (U.rel(sun, tmp) && R > 1500 && R < 8e5) add(cloud, 24 + 26 * smooth(5000, 60000, R) * (1 - smooth(4e5, 8e5, R)), tmp);
        if (!near.visible) return;
        for (const it of own) {
          if (it.far > 1e29) continue;
          const d = it.far / AU,
            out = it.R,
            w =
              it.rank * Math.max(open, smooth(0.05, 0.01, d)) -
              9 * Math.max(0, log(d / 0.25)) -
              (out < R / 6 ? 40 : 0) +
              24 * smooth(20, 260, it.size || 0);
          if (it === U.chosen) add(it, 100, it.rel);
          else if (w * alone(f, it.far) > 22) add(it, Math.min(w, 80), it.rel);
        }
        if (byId.has(U.chosen?.id) && U.chosen.rank < 30) add(U.chosen, 100, U.chosen.rel);
      },
      pick(dir, angle) {
        let best = null;
        for (const it of all) {
          if (it.far > 1e29 || (it.rank < 30 && !(it.size > 3) && it !== U.chosen)) continue;
          const cos = (it.rel[0] * dir[0] + it.rel[1] * dir[1] + it.rel[2] * dir[2]) / it.far;
          if (cos < 0.7) continue;
          const off = Math.max(0, Math.acos(Math.min(1, cos)) - Math.max(it.r, it.size > 5 ? it.act.wide * 0.4 : 0) / it.far);
          if (off < angle && (!best || off < best.off)) best = { item: it, off, km: it.far - it.r };
        }
        return best;
      },
    };
  },
};
