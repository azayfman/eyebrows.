// Spacecraft that left the Earth: where they are, the way they flew, and models to fly around.
import { day, num } from '../../core/dom.js';
import * as E from '../../astro/ephem.js';
import * as K from '../../astro/craft.js';
import * as O from '../../astro/objects.js';
import { craftBody, sizeOf } from '../look/craft.js';
import { thread } from '../look/thread.js';
import { alone, dots, openness } from '../small/dots.js';
import { AU, C, PC, SOL, length, place, say } from '../space.js';

// id -> [model, rank, something worth knowing]. The rest is in data/craft.json, which the solar system view reads too
const MORE = {
  '-31': ['voyager', 88, 'It carries a golden record with sounds and pictures of the Earth, for whoever may find it.'],
  '-32': ['voyager', 84, 'It left the bubble of the solar wind in 2018 and still sends measurements home.'],
  '-98': ['newhorizons', 78, 'It is still at work far beyond Pluto.'],
  '-96': ['parker', 76, 'No other thing made by people has moved as fast: 192 km a second at its closest to the Sun.'],
  '-144': ['solo', 52],
  '-28': ['juice', 58],
  '-159': ['clipper', 60],
  '-61': ['juno', 62],
  '-49': ['lucy', 52],
  '-255': ['psyche', 50],
  '-121': ['bepi', 50],
  '-91': ['hera', 46],
  '-64': ['osiris', 48],
  '-170': [
    'webb',
    86,
    'Its mirror of 18 gold-coated pieces, 6.5 metres wide, sees warmth from the first galaxies. A sunshield as large as a tennis court keeps it colder than -220 °C. The mirror never sees the Sun; here it is shown brighter than it is.',
  ],
  '-234': ['stereo', 34],
  '-23': ['pioneer', 60],
  '-24': ['pioneer', 56],
};
// Those without a model of their own get one of the same kind: a box with two wings, a telescope, a dish
const LIKE = {
  '-55': ['stereo', 34],
  '-227': ['scope', 46],
  '-79': ['scope', 42],
  '-203': ['psyche', 44],
  '-226': ['osiris', 46],
  '-82': ['voyager', 48],
  '-37': ['hera', 44],
  '-21': ['stereo', 40],
  '-139479': ['parker', 50],
  '-680': ['scope', 48],
  '-211': ['scope', 54],
  '-43': ['stereo', 34],
  '-156': ['stereo', 36],
  '-95': ['scope', 56],
  '-74': ['osiris', 52],
  '-41': ['osiris', 46],
  '-143': ['osiris', 42],
  '-62': ['osiris', 42],
  '-9901491': ['osiris', 42],
  '-202': ['osiris', 42],
  '-53': ['osiris', 42],
  '-3': ['hera', 38],
  '-9': ['hera', 34],
  '-10': ['hera', 32],
  '-239': ['psyche', 44],
  '-85': ['osiris', 50],
  '-155': ['hera', 40],
  '-152': ['hera', 40],
  '-1176': ['box', 34],
  '-1024': ['hera', 60],
  '-1023': ['hera', 44],
  '-2': ['stereo', 38],
  '-77': ['voyager', 48],
  '-93': ['stereo', 36],
  '-30': ['psyche', 30],
  '-29': ['stereo', 34],
  '-130': ['hera', 36],
  '-236': ['stereo', 42],
  '-140': ['stereo', 34],
  '-248': ['osiris', 36],
  '-486': ['scope', 38],
  '-489': ['scope', 36],
  '-5': ['hera', 36],
  '-143205': ['box', 42],
  '-135': ['hera', 40],
};
// Distance in km for a good look at those with long thin arms
const VIEW = { voyager: 0.0105, pioneer: 0.0085, webb: 0.034, parker: 0.0075, juno: 0.03, solo: 0.024 };
const DOT = [1, 0.96, 0.88];
const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  few = v => (v >= 100 ? num(Math.round(v)) : String(+v.toPrecision(3)));
export const lightTime = km => {
  const s = km / C;
  return s < 90
    ? `${few(s)} seconds`
    : s < 5400
      ? `${few(s / 60)} minutes`
      : s < 172800
        ? `${few(s / 3600)} hours`
        : `${few(s / 86400)} days`;
};

export default {
  id: 'craft',
  name: 'Spacecraft',
  async make(U) {
    const { THREE } = U,
      near = new THREE.Group();
    await Promise.all([
      O.D.craft?.length ? true : O.load('craft'),
      // craft that end at an asteroid stay there
      O.D.rocks?.orbits?.length ? true : O.load('asteroids'),
    ]);
    const list = O.D.craft || [],
      firstDay = K.firstDay,
      /** The asteroid or the comet that a craft has reached, as an item. */
      goal = n =>
        U.items.find(
          n === '67P'
            ? '67P/Churyumov-Gerasimenko'
            : n === '1'
              ? '1 Ceres'
              : O.D.rocks?.orbits?.find(o => o[0].startsWith(n + ' '))?.[0],
        ),
      goalAt = (n, d) => {
        const pl = goal(n)?.at(d);
        return pl ? pl.p.map(x => x / AU) : null;
      },
      called = c => ({ moon: 'the Moon', earth: 'the Earth' })[c.then] || E.byId(c.then)?.n || goal(c.then)?.name || '';

    /** AU from the Sun, or null: not launched yet, or it is over. */
    const where = (c, d) => {
      const v = K.craftAt(c, d, goalAt),
        state = v && K.how(c, d);
      if (state !== 'there' && state !== 'start') return v;
      // it is there; where exactly nobody publishes in advance, so it gets a quiet round of its own
      const planet = E.byId(state === 'start' ? 'earth' : c.then),
        r = (3.2 * (planet ? planet.r : goal(c.then)?.r || 0) + 60) / AU,
        w = ((d * 24) / (planet ? 53 : 170)) % 1;
      return [
        v[0] + r * Math.cos(w * 2 * Math.PI),
        v[1] + r * Math.sin(w * 2 * Math.PI) * 0.9,
        v[2] + r * Math.sin(w * 2 * Math.PI) * 0.43,
      ];
    };
    const fate = (c, d) =>
      K.outside(c, d, called(c)) || (d > U.days() + 2 && E.time(d) > Date.now() ? 'Planned path' : 'From its measured path');

    U.items.kind('craft', 'Spacecraft', 50);
    const all = list
      .filter(c => c.p?.length > 1)
      .map(c => {
        const [model, rank, fact] = MORE[c.id] || LIKE[c.id] || ['box', 40],
          pl = place(SOL, [0, 0, 0]),
          // long thin arms do not count, or one would stand "above" a craft whose dish is far away
          r = Math.min(sizeOf(model), VIEW[model] ? VIEW[model] / 3 : 1);
        const it = {
          id: c.id,
          name: c.n,
          also: [...(c.also || []), c.n + ' spacecraft'],
          kind: 'craft',
          rank,
          r,
          view: VIEW[model] || r * 3,
          colour: '#ffd9a0',
          model,
          craft: c,
          rel: [0, 0, 0],
          p: [0, 0, 0],
          far: 1e30,
          // around a planet or the Moon there are many: from afar they would hide it
          low: d => (c.since || c.then) && d >= (c.since || c.p.at(-1)[0]) && !!E.byId(c.then),
          at(d) {
            const v = where(c, d);
            if (!v) return null;
            for (let k = 0; k < 3; k++) pl.p[k] = v[k] * AU;
            return pl;
          },
          // from the sunny side, a little beside the dish
          from(d) {
            const v = where(c, d),
              e = E.earthAt(d);
            if (!v) return [1, 0, 0];
            const n = length(v),
              s = v.map(x => -x / n),
              side = [-s[1], s[0], 0],
              m = Math.hypot(...side) || 1,
              t = e.map((x, k) => x - v[k]),
              q = length(t) || 1;
            // Parker hides behind its shield: it is seen best from the side. Webb's mirror looks away from the Sun
            const [sunny, beside, above] = model === 'webb' ? [-0.62, 0.7, 0.3] : [0.18, 0.85, 0.35];
            return model === 'webb' || model === 'parker'
              ? [0, 1, 2].map(k => sunny * s[k] + beside * (side[k] / m) + (k === 2 ? above : 0))
              : [0, 1, 2].map(k => 0.5 * s[k] + 0.35 * (t[k] / q) + 0.75 * (side[k] / m) + (k === 2 ? 0.3 : 0));
          },
          get text() {
            return K.story(c) + (fact ? ' ' + fact : '');
          },
          facts(d) {
            const v = where(c, d);
            if (!v)
              return [
                ['Launched', day(c.launch)],
                ['Place', d < firstDay(c) ? 'Not launched yet on this day' : fate(c, d)],
              ];
            const e = E.earthAt(d),
              away = Math.hypot(v[0] - e[0], v[1] - e[1], v[2] - e[2]) * AU,
              at = K.round(c, d),
              u = at?.at(d),
              step = at ? 0.0002 : 0.05,
              q = at ? at.at(d - step) : where(c, d - step),
              speed = q && d - step > c.p[0][0] ? (length(q.map((x, k) => x - (u || v)[k])) * AU) / step / 86400 : 0,
              host = at && (at.id === 'moon' ? E.LUNA : E.byId(at.id)),
              near = host && ({ moon: 'the Moon', earth: 'the Earth' }[at.id] || host.n),
              years = (d - firstDay(c)) / 365.25,
              state = K.how(c, d),
              // far from the day on which the orbit was measured, nobody knows how high it is this minute
              sure = state !== 'orbit' || K.known(c, d);
            return [
              ...(state === 'start'
                ? []
                : [
                    ['From the Earth', say(away)],
                    ['Radio takes', `${lightTime(away)} to reach us`],
                  ]),
              ['From the Sun', say(length(v) * AU)],
              ...(at && sure ? [[`Above ${near}`, say(length(u) * AU - host.r)]] : []),
              ...(speed && sure ? [['Speed', `${few(speed)} km a second around ${near || 'the Sun'}`]] : []),
              ['Launched', `${day(c.launch)}${years > 1 ? `, ${Math.floor(years)} years before` : ''}`],
              ['Built by', c.who],
              ['Place', fate(c, d)],
            ];
          },
          made: !MORE[c.id]
            ? 'The model only stands for a craft of this kind. The path is the real one.'
            : 'A simple model with the real size and layout. The path is the real one.',
          links: [
            ['Wikipedia', `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(c.n + ' spacecraft')}`],
          ],
        };
        return it;
      });
    U.items.add(all);

    const lights = dots(U, all.length + 2);
    near.add(lights.mesh);

    /* ---- the way they flew ---- */
    const N = 700,
      times = c => {
        // the points of the file lie where the path bends; a few more in between make it round
        const p = c.p,
          k = Math.max(1, Math.min(14, Math.floor((N - 40) / p.length))),
          out = [];
        const step = Math.max(1, Math.ceil(p.length / (N - 40)));
        for (let i = 0; i + step < p.length; i += step)
          for (let j = 0; j < k; j++) out.push(p[i][0] + ((p[i + step][0] - p[i][0]) * j) / k);
        out.push(p.at(-1)[0]);
        return out;
      },
      paths = new Map(); // item -> { line, day }
    /** The whole way around the Sun as [day, how strong]: known, planned, and carried on after the end of the known path. */
    const way = (c, times, d) => {
      const more = K.after(c, d),
        end = c.p.at(-1)[0],
        before = times.filter(t => t < d - 0.001),
        plan = times.filter(t => t > d + 0.001).slice(0, 200),
        room = N - 1 - plan.length - more.length,
        span = d - c.p[0][0] || 1,
        // the way already flown fades towards the launch; the way planned is only a hint
        out = before.slice(-room).map(t => [t, 0.16 + 0.5 * Math.max(0, 1 - (d - t) / span) ** 1.6]);
      // after a gap the line begins again
      if (more.length && more[0] > end + 1 && out.length) out.at(-1)[1] = 0;
      more.forEach((t, i) => out.push([t, i || more[0] <= end + 1 ? 0.6 : 0]));
      return { before: out, after: plan.map(t => [t, 0.12]), stay: d > end && !more.length };
    };
    /** Days for one lap up to the day d, close together where the craft is fast. */
    const loop = (c, d) => {
      const [, e, , , , near, days] = c.orbit,
        now = ((d - near) / days) * 2 * Math.PI;
      let E = now;
      for (let i = 0; i < 40; i++) E -= (E - e * Math.sin(E) - now) / (1 - e * Math.cos(E));
      return Array.from({ length: 361 }, (_, i) => {
        const a = E - 2 * Math.PI * (1 - i / 360);
        return near + ((a - e * Math.sin(a)) / (2 * Math.PI)) * days;
      });
    };
    const drawPath = (it, f, strong) => {
      let q = paths.get(it);
      if (!q) {
        paths.set(it, (q = { line: thread(U, { n: N + 4, colour: '#ffcf8f', width: 1.1 }), day: 1e9, times: times(it.craft) }));
        near.add(q.line.mesh);
      }
      const c = it.craft,
        far = it.far / AU,
        // close to a craft that circles something the lap counts, from afar the way around the Sun
        at = far < 0.1 && K.round(c, f.d);
      if (Math.abs(q.day - f.d) > (far < 0.001 ? 1e-5 : far < 0.1 ? 0.005 : 0.2) || q.lap !== !!at) {
        q.day = f.d;
        q.lap = !!at;
        q.at = [...it.p];
        // right at the craft the line fades, so that it does not run through it
        const soon = where(c, f.d + 0.001) || it.p.map(x => x / AU),
          here = at && at.at(f.d),
          ahead = (at ? at.at(f.d + 1e-4).map((x, k) => x - here[k]) : soon.map((x, k) => x - it.p[k] / AU)).map(x => x * AU),
          n = length(ahead) || 1,
          gaps = [-900, -12, 12, 900].map(x => (x * it.r) / n),
          own = (v, o) => {
            for (let k = 0; k < 3; k++) o[k] = v[k] * AU - (at ? here[k] * AU : q.at[k]);
          },
          { before, after, stay } = !at
            ? way(c, q.times, f.d)
            : at.days
              ? {
                  before: loop(c, f.d)
                    .map((t, i) => [t, 0.1 + 0.5 * (i / 360)])
                    .slice(0, -1),
                  after: [],
                }
              : way(c, q.times, f.d),
          k0 = before.length,
          head = stay && !at ? 0 : 4;
        q.line.draw(k0 + head + after.length, (i, o) => {
          const j = i - k0;
          if (j >= 0 && j < head) {
            for (let k = 0; k < 3; k++) o[k] = ahead[k] * gaps[j];
            o[3] = j === 0 ? 0.66 : j === 3 && after.length ? 0.12 : 0;
            return;
          }
          const [t, s] = j < 0 ? before[i] : after[j - head];
          own(at ? at.at(t) : where(c, t) || E.follow(c.p, t), o);
          o[3] = s;
        });
      }
      base.p[0] = q.at[0];
      base.p[1] = q.at[1];
      base.p[2] = q.at[2];
      U.put(q.line.mesh, base);
      q.line.u.uShow.value = strong;
      q.line.mesh.visible = strong > 0.01;
      q.seen = f.now;
    };

    /* ---- every picture ---- */
    const sun = place(SOL),
      base = place(SOL, [0, 0, 0]),
      bodies = new Map(),
      cam = [0, 0, 0],
      tmp = [0, 0, 0],
      toEarth = [0, 0, 0],
      light = { up: toEarth },
      closest = { km: 1e24, item: null };
    let turn = 0,
      last = 0,
      R = 0,
      open = 1;
    const update = f => {
      U.rel(sun, tmp);
      for (let k = 0; k < 3; k++) cam[k] = -tmp[k];
      R = length(cam) / AU;
      closest.km = 1e24;
      closest.item = null;
      near.visible = R < 20000;
      if (!near.visible) return;
      open = openness(
        cam.map(x => x / AU),
        f.d,
      );
      const show = open * (1 - smooth(3000, 12000, R));
      for (const b of bodies.values()) b.body.group.visible = false;
      for (const q of paths.values()) q.line.mesh.visible = false;
      lights.clear();
      turn = (turn + 1) % 8;
      const fast = Math.abs(f.d - last) > 0.001;
      last = f.d;
      all.forEach((it, i) => {
        const chosen = U.chosen === it || U.target === it;
        if (fast || chosen || i % 8 === turn || it.far < 1e7 || it.far > 1e29) {
          const pl = it.at(f.d);
          it.here = !!pl;
          if (pl) for (let k = 0; k < 3; k++) it.p[k] = pl.p[k];
        }
        if (!it.here) return (it.far = 1e29);
        for (let k = 0; k < 3; k++) it.rel[k] = it.p[k] - cam[k];
        const d = (it.far = length(it.rel)),
          wide = (it.r / d) * f.px;
        if (d - it.r < closest.km && (chosen || d < 200 * it.r)) {
          closest.km = Math.max(1e-4, d - it.r);
          closest.item = it;
        }
        // nobody could see one from so far; a small light marks the place
        const s =
          Math.max(chosen ? 0.5 : 0, 0.26 * show * (it.low(f.d) ? smooth(0.06, 0.015, d / AU) : 1)) *
          (1 - smooth(0.6, 2.4, wide)) *
          smooth(1.5, 8, d / PC / Math.max(U.u.uStep?.value || 0, 1e-30));
        if (s > 0.01) lights.add(it.rel, DOT, U.u.uDpr.value * 3, s);
        if (wide > 0.4) {
          let b = bodies.get(it);
          if (!b) {
            bodies.set(it, (b = { body: craftBody(U, { id: it.id, model: it.model }) }));
            near.add(b.body.group);
          }
          b.seen = f.now;
          b.body.group.visible = true;
          b.body.u.uFade.value = smooth(0.4, 2, wide);
          const e = E.earthAt(f.d);
          for (let k = 0; k < 3; k++) toEarth[k] = e[k] * AU - it.p[k];
          base.p[0] = it.p[0];
          base.p[1] = it.p[1];
          base.p[2] = it.p[2];
          // Webb looks at right angles to the Sun; the mirror is turned to the side from which one arrives
          light.fill = it.model === 'webb' ? 0.34 : 0.03;
          light.face = it.model === 'webb' ? [it.p[1], -it.p[0], 0.4 * length(it.p)] : null;
          b.body.update(f, base, U.sun, light);
        }
        const line =
          U.show.orbits === false ? 0 : chosen ? 1 : it.craft.free && it.rank > 50 ? 0.32 * smooth(9, 40, R) * show : 0;
        if (line > 0.01) drawPath(it, f, line);
      });
      lights.done();
      if (bodies.size > 2)
        for (const [it, b] of bodies)
          if (f.now - b.seen > U.keep(5000)) {
            near.remove(b.body.group);
            b.body.dispose();
            bodies.delete(it);
            break;
          }
    };
    return {
      near,
      update,
      room: () => closest,
      labels(f, add) {
        if (!near.visible) return;
        for (const it of all) {
          if (it.far > 1e28) continue;
          const d = it.far / AU,
            // from far outside only the ones that are far outside themselves
            out = length(it.p) / AU,
            w = it.rank * Math.max(open, smooth(0.02, 0.004, d)) - 7 * Math.max(0, Math.log10(d / 0.3)) - (out < R / 8 ? 40 : 0);
          if (it === U.chosen) add(it, 100, it.rel);
          else if (it.low(f.d) && d > 0.03) continue;
          else if (w * alone(f, it.far) > 16) add(it, Math.min(w, 78), it.rel);
        }
      },
      pick(dir, angle) {
        let best = null;
        for (const it of all) {
          if (it.far > 1e28 || (open < 0.1 && it.far > 5e6 && it !== U.chosen)) continue;
          const cos = (it.rel[0] * dir[0] + it.rel[1] * dir[1] + it.rel[2] * dir[2]) / it.far;
          if (cos < 0.8) continue;
          const off = Math.max(0, Math.acos(Math.min(1, cos)) - it.r / it.far);
          if (off < angle && (!best || off < best.off)) best = { item: it, off, km: it.far - it.r };
        }
        return best;
      },
    };
  },
};
