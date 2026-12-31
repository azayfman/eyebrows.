// Spacecraft that left the Earth: where they are, the way they flew, and models to fly around.
import { day, num } from '../../core/dom.js';
import * as E from '../../astro/ephem.js';
import * as O from '../../astro/objects.js';
import { craftBody, sizeOf } from '../look/craft.js';
import { thread } from '../look/thread.js';
import { alone, dots, openness } from '../small/dots.js';
import { AU, C, PC, SOL, length, place, say } from '../space.js';

// id -> [model, rank, other names, something worth knowing]
const MORE = {
  '-31': ['voyager', 88, ['V1'], 'It carries a golden record with sounds and pictures of the Earth, for whoever may find it.'],
  '-32': ['voyager', 84, ['V2'], 'It left the bubble of the solar wind in 2018 and still sends measurements home.'],
  '-98': ['newhorizons', 78, [], 'It is still at work far beyond Pluto.'],
  '-96': [
    'parker',
    76,
    ['Parker'],
    'No other thing made by people has moved as fast: 192 km a second at its closest to the Sun.',
  ],
  '-144': ['solo', 52, ['SolO']],
  '-28': ['juice', 58, ['Jupiter Icy Moons Explorer']],
  '-159': ['clipper', 60, ['Clipper']],
  '-61': ['juno', 62, []],
  '-49': ['lucy', 52, []],
  '-255': ['psyche', 50, ['Psyche spacecraft']],
  '-121': ['bepi', 50, ['Bepi-Colombo']],
  '-91': ['hera', 46, []],
  '-64': ['osiris', 48, ['OSIRIS-REx', 'Apex']],
  '-170': [
    'webb',
    86,
    ['JWST', 'Webb', 'Webb telescope'],
    'Its mirror of 18 gold-coated pieces, 6.5 metres wide, sees warmth from the first galaxies. A sunshield as large as a tennis court keeps it colder than -220 °C. The mirror never sees the Sun; here it is shown brighter than it is.',
  ],
  '-234': ['stereo', 34, ['STEREO Ahead']],
  '-23': ['pioneer', 60, []],
  '-24': ['pioneer', 56, []],
  '-55': ['stereo', 34, []],
  '-227': ['scope', 46, ['Kepler space telescope', 'K2']],
  '-79': ['scope', 42, ['Spitzer Space Telescope']],
  '-203': ['psyche', 44, []],
  '-226': ['osiris', 46, ['Philae']],
  '-82': ['voyager', 48, ['Huygens']],
  '-37': ['hera', 44, ['Hayabusa 2']],
  '-21': ['stereo', 40, ['Solar and Heliospheric Observatory']],
  '-139479': ['parker', 50, []],
  '-680': ['scope', 48, []],
};
// Models that only stand in for the real thing: their exact look is not the one of this craft
const STAND_IN = new Set(['-55', '-227', '-79', '-203', '-226', '-82', '-37', '-21', '-139479', '-680']);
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
      near = new THREE.Group(),
      [, older] = await Promise.all([
        O.D.craft?.length ? true : O.load('craft'),
        U.load('small/probes.json.gz', 'json').catch(() => []),
        // craft that end at an asteroid stay there
        O.D.rocks?.orbits?.length ? true : O.load('asteroids'),
      ]),
      list = [...(O.D.craft || []), ...older],
      firstDay = c => E.days(new Date(c.launch + 'T00:00Z').getTime());

    /** AU from the Sun, or null: not launched yet, or it is over. */
    const where = (c, d) => {
      const p = c.p;
      if (d < p[0][0]) return d >= firstDay(c) ? E.earthAt(d) : null;
      if (d <= p.at(-1)[0] || c.free) return E.follow(p, d);
      const planet = E.byId(c.then);
      let v = null,
        R = 0;
      if (planet) {
        v = E.helio(planet, d);
        R = planet.r;
      } else if (c.then) {
        const it = U.items.find(c.then === '67P' ? '67P/Churyumov-Gerasimenko' : c.then === '1' ? '1 Ceres' : idOf(c.then)),
          pl = it?.at(d);
        if (pl) {
          v = pl.p.map(x => x / AU);
          R = it.r;
        }
      }
      if (!v) return null;
      // it circles there; where on its orbit nobody publishes in advance, so it gets a quiet round of its own
      const r = (3.2 * R + 60) / AU,
        w = ((d * 24) / (planet ? 53 : 170)) % 1;
      return [
        v[0] + r * Math.cos(w * 2 * Math.PI),
        v[1] + r * Math.sin(w * 2 * Math.PI) * 0.9,
        v[2] + r * Math.sin(w * 2 * Math.PI) * 0.43,
      ];
    };
    const idOf = n => O.D.rocks?.orbits?.find(o => o[0].startsWith(n + ' '))?.[0];
    const fate = (c, d) => {
      const end = c.p.at(-1)[0];
      if (d <= end) return d > U.days() + 2 && E.time(d) > Date.now() ? 'Planned path' : 'From its measured path';
      if (c.free) return `Drifting on, as an estimate: the published path ends in ${new Date(E.time(end)).getUTCFullYear()}`;
      return 'In orbit there. Its exact place is not known here, so it is only a guess';
    };

    U.items.kind('craft', 'Spacecraft', 50);
    const all = list
      .filter(c => c.p?.length > 1)
      .map(c => {
        const [model, rank, also, fact] = MORE[c.id] || ['box', 40, []],
          pl = place(SOL, [0, 0, 0]),
          // long thin arms do not count, or one would stand "above" a craft whose dish is far away
          r = Math.min(sizeOf(model), VIEW[model] ? VIEW[model] / 3 : 1);
        const it = {
          id: c.id,
          name: c.n,
          also: [...also, c.n + ' spacecraft'],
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
          text: c.note + (fact ? ' ' + fact : ''),
          facts(d) {
            const v = where(c, d);
            if (!v)
              return [
                ['Launched', day(c.launch)],
                ['Place', d < firstDay(c) ? 'Not launched yet on this day' : 'It no longer exists on this day'],
              ];
            const e = E.earthAt(d),
              away = Math.hypot(v[0] - e[0], v[1] - e[1], v[2] - e[2]) * AU,
              q = where(c, d - 0.05),
              speed = q && d - 0.05 > c.p[0][0] ? (Math.hypot(v[0] - q[0], v[1] - q[1], v[2] - q[2]) * AU) / 4320 : 0,
              years = (d - firstDay(c)) / 365.25;
            return [
              ['From the Earth', say(away)],
              ['Radio takes', `${lightTime(away)} to reach us`],
              ['From the Sun', say(length(v) * AU)],
              ...(speed ? [['Speed', `${few(speed)} km a second around the Sun`]] : []),
              ['Launched', `${day(c.launch)}${years > 1 ? `, ${Math.floor(years)} years before` : ''}`],
              ['Built by', c.who],
              ['Place', fate(c, d)],
            ];
          },
          made: STAND_IN.has(c.id)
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
    const drawPath = (it, f, strong) => {
      let q = paths.get(it);
      if (!q) {
        paths.set(it, (q = { line: thread(U, { n: N + 4, colour: '#ffcf8f', width: 1.1 }), day: 1e9, times: times(it.craft) }));
        near.add(q.line.mesh);
      }
      const c = it.craft,
        far = it.far / AU;
      if (Math.abs(q.day - f.d) > (far < 0.001 ? 1e-5 : far < 0.1 ? 0.005 : 0.2)) {
        q.day = f.d;
        q.at = [...it.p];
        const before = q.times.filter(t => t < f.d - 0.001),
          after = q.times.filter(t => t > f.d + 0.001),
          whole = [...before.slice(-(N - 1 - Math.min(after.length, 200))), f.d, ...after.slice(0, 200)],
          k0 = whole.indexOf(f.d),
          span = f.d - c.p[0][0] || 1,
          // right at the craft the line fades, so that it does not run through it
          soon = where(c, f.d + 0.001) || it.p.map(x => x / AU),
          ahead = soon.map((x, k) => x * AU - it.p[k]),
          n = length(ahead) || 1,
          gaps = [-900, -12, 12, 900].map(x => (x * it.r) / n);
        q.line.draw(whole.length + 3, (i, o) => {
          const j = i - k0;
          if (j >= 0 && j < 4) {
            for (let k = 0; k < 3; k++) o[k] = ahead[k] * gaps[j];
            o[3] = j === 0 ? 0.66 : j === 3 ? 0.12 : 0;
            return;
          }
          const t = whole[j < 0 ? i : i - 3],
            v = where(c, t) || E.follow(c.p, t);
          for (let k = 0; k < 3; k++) o[k] = v[k] * AU - q.at[k];
          // the way already flown fades towards the launch; the way planned is only a hint
          o[3] = t > f.d ? 0.12 : 0.16 + 0.5 * Math.max(0, 1 - (f.d - t) / span) ** 1.6;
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
          Math.max(chosen ? 0.5 : 0, 0.26 * show) *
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
