// The planets, all their moons and the large bodies beyond Neptune: where they are, how they are lit, and what is drawn of them.
import * as E from '../../astro/ephem.js';
import { SOL, length, place, say } from '../space.js';
import { day, num, when } from '../../core/dom.js';
import { snap } from '../../core/net.js';
import { COMMON, LAMP, SPOT, dice } from '../glsl.js';
import { moonName } from '../names.js';
import { ABOUT, ALBEDO, LUMPS } from '../look/about.js';
import { LOOK, MOON_YEARS, axesOf, frameOf, lockedAxes, moonPath } from '../look/bodies.js';
import { makeAurora, makeClouds } from '../look/clouds.js';
import { laps, makeOrbits } from '../look/orbits.js';
import { LAGRANGE, PLACES } from '../look/places.js';
import { LARGE } from '../small/rockdata.js';
import { towns } from '../small/towns.js';
import { RINGS, drawnRings, loadRings, makeRings } from '../look/rings.js';
import { rockBody } from '../look/rock.js';
import { makeSurface } from '../look/surface.js';

const { AU } = E,
  SUN_R = 695700,
  TAU = 2 * Math.PI,
  YEAR = 365.25,
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  // brightness from size and from how much light the ground throws back (astronomers' H, at 1 AU from both the Sun and the eye)
  bright = (r, albedo) => 15.618 - 2.5 * Math.log10(albedo) - 5 * Math.log10(2 * r),
  soft = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
/** Colour of the light that a planet throws on its moons. */
const SHINE = {
    earth: [0.75, 0.9, 1.15],
    jupiter: [1.1, 1, 0.85],
    saturn: [1.1, 1, 0.8],
    mars: [1.3, 0.9, 0.65],
    neptune: [0.6, 0.85, 1.2],
    uranus: [0.75, 1.05, 1.1],
  },
  /** What of a mapped body is not measured. */
  MADE = {
    pluto:
      'The far south was in the dark when New Horizons flew past in 2015. There, and close to the ground, the picture is generated.',
    Charon: 'The far south was in the dark when New Horizons flew past in 2015. There the picture is generated.',
    Triton: 'Voyager 2 saw only a part of it in 1989. The far north is generated.',
  };
/** Polar lights: where the rings of light lie (latitude, longitude, half width in degrees), how high (km) and in which colours. */
const LIGHTS = {
  earth: {
    r: 6378,
    low: 95,
    high: 340,
    poles: [
      [80.7, -72.7, 20.5],
      [-80.7, 107.3, 20.5],
    ],
    colours: [
      [0.05, 0.62, 0.25],
      [0.42, 0.06, 0.22],
    ],
    strength: 0.2,
  },
  jupiter: {
    r: 67600,
    low: 250,
    high: 1600,
    poles: [
      [80, -180, 15],
      [-83, 30, 13],
    ],
    colours: [
      [0.25, 0.3, 0.9],
      [0.45, 0.15, 0.7],
    ],
    strength: 0.13,
  },
  saturn: {
    r: 55200,
    low: 250,
    high: 1400,
    poles: [
      [89, 0, 14],
      [-89, 0, 14],
    ],
    colours: [
      [0.25, 0.3, 0.9],
      [0.45, 0.15, 0.7],
    ],
    strength: 0.13,
  },
};

export default {
  id: 'planets',
  name: 'Planets and moons',
  async make(U) {
    const { THREE } = U,
      near = new THREE.Group(),
      /** Every body: { id, item, r, H (brightness), up (what it goes around), at (km from the Sun), axes … } */
      bodies = [],
      byId = new Map(),
      more = await U.load('core/planets-moons.json', 'json').catch(() => ({ moons: [], big: [] })),
      sunPlace = place(SOL, [0, 0, 0]),
      add = o => {
        const b = {
          at: [0, 0, 0],
          rel: [0, 0, 0],
          pl: place(SOL, [0, 0, 0]),
          axes: null,
          px: 0,
          km: 1e24,
          far: 1e24,
          sun: [1, 0, 0],
          fromSun: 1,
          surface: null,
          when: NaN,
          turned: NaN,
          kids: [],
          line: null,
          ...o,
        };
        bodies.push(b);
        byId.set(b.id, b);
        return b;
      };

    /* ---- places ---- */
    const bigAt = ([a, e, i, om, w, ma, per, epoch], d) => E.orbitAt(a, e, i, om, w, ma + ((d - epoch) / per) * 360),
      /** AU from the Sun: the path that follows the pull of the planets where there is one. */
      solo = (b, d) => (b.path ? E.follow(b.path, d) : b.orbit.el ? bigAt(b.orbit.el, d) : E.helio(b.orbit, d)),
      onOwn = (b, d, out) => {
        const v = solo(b, d);
        for (let i = 0; i < 3; i++) out[i] = v[i] * AU;
      },
      /** A moon: where its planet is, and from there. local(d) gives km from the planet. */
      around = (b, d, out) => {
        const p = where(b.up, d),
          v = b.local(d);
        for (let i = 0; i < 3; i++) out[i] = p[i] + v[i];
      };
    for (const p of E.PLANETS)
      add({
        id: p.id,
        name: p.n,
        kind: p.dwarf ? 'dwarf' : 'planet',
        r: p.r,
        orbit: p,
        place: onOwn,
        lap: p.y,
        albedo: ALBEDO[p.id],
        rank: p.dwarf ? 80 : 90,
        colour: p.c,
      });
    const moon = (id, up, r, lap, local, rank, o) => {
      const b = add({
        id,
        name: moonName(id),
        kind: 'moon',
        r,
        up: byId.get(up),
        place: around,
        local,
        lap,
        rank,
        albedo: ALBEDO[id] || (up === 'saturn' ? 0.4 : 0.06),
        colour: '#c0b8ac',
        ...o,
      });
      b.up.kids.push(b);
      return b;
    };
    moon('moon', 'earth', 1737.4, 27.321661, d => E.moonVec(d).map(v => v * AU), 84, { name: 'The Moon', colour: '#c9c6c0' });
    for (const m of E.MOONS)
      moon(m[0], m[1], m[2], m[4], d => E.satellite(m, d).map(v => v * AU), 40 + Math.min(26, Math.round(m[2] / 90)));
    for (const row of more.moons) {
      const [id, up, , , , , inc, , per, dw, dn, , , r, off] = row;
      if (byId.has(id) || !byId.has(up)) continue;
      moon(
        id,
        up,
        r || 1 + dice(id)() ** 2 * 1.6,
        // once around against the stars
        360 / (360 / per + dw + (inc < 90 ? dn : -dn)),
        moonPath(row),
        r > 100 ? 48 : r > 30 ? 36 : r > 8 ? 26 : r ? 18 : 10,
        { guess: !r, off },
      );
    }
    for (const x of more.big) {
      if (byId.has(x.id)) continue;
      add({
        ...x,
        kind: x.id === '4 Vesta' ? 'asteroid' : 'dwarf',
        orbit: x,
        place: onOwn,
        lap: x.el[6],
        albedo: x.p,
        colour: x.c,
      });
      const f = frameOf(poleOf(x.id)),
        rnd = dice(x.id + ' moons');
      for (const [name, r, a, per, el] of x.moons || []) {
        const start = rnd() * TAU;
        if (el) moon(name, x.id, r, per, d => bigAt(el, d), 34, { colour: '#a8a29a', albedo: 0.1, off: 3 });
        else
          moon(
            name,
            x.id,
            r,
            per,
            d => {
              const t = start + (d / per) * TAU;
              return [0, 1, 2].map(i => (f[0][i] * Math.cos(t) + f[1][i] * Math.sin(t)) * a);
            },
            34,
            { colour: '#a8a29a', albedo: 0.1, off: 180 },
          );
      }
    }
    /** Axis of a body whose axis nobody knows: a likely one, the same every time. */
    function poleOf(id) {
      const rnd = dice(id + ' pole'),
        t = Math.acos(1 - rnd() * 0.75),
        a = rnd() * TAU;
      return [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)];
    }
    /** km from the Sun. Worked out once for a moment. */
    function where(b, d) {
      if (b.when !== d) {
        b.place(b, d, b.at);
        b.when = d;
      }
      return b.at;
    }
    const later = [0, 0, 0];
    /** Axes of a body at a moment. */
    function axes(b, d) {
      if (b.turned === d) return b.axes;
      b.turned = d;
      b.axes = axesOf(b.id, d);
      if (!b.axes && b.up) {
        const v = b.local(d),
          w = b.local(d + b.lap / 1000);
        for (let i = 0; i < 3; i++) later[i] = w[i] - v[i];
        b.axes = lockedAxes([-v[0], -v[1], -v[2]], later, axes(b.up, d)[2]);
        if (LOOK[b.id]?.shift) b.axes = [b.axes[0].map(x => -x), b.axes[1].map(x => -x), b.axes[2]];
      }
      if (!b.axes) {
        const f = (b.frame ||= frameOf(poleOf(b.id))),
          t = ((((d * 24) / (b.h || 12)) % 1) + 1) * TAU,
          c = Math.cos(t),
          s = Math.sin(t);
        b.axes = [f[0].map((v, i) => v * c + f[1][i] * s), f[1].map((v, i) => v * c - f[0][i] * s), f[2]];
      }
      return b.axes;
    }

    /* ---- from the daily files ---- */
    let counted = null; // how many moons each planet has
    snap('asteroids')
      .then(({ data }) => {
        counted = data.moons;
        // the large bodies on the paths that the planets bend, where they have one
        for (const b of bodies) {
          const row = b.orbit?.el && data.orbits.find(o => ` ${o[0].replace(/[()]/g, ' ')} `.includes(` ${b.name} `));
          if (!Array.isArray(row?.[12])) continue;
          b.path = row[12];
          b.when = NaN;
          if (b.from) b.drawn = NaN; // its line too
        }
        U.wake(300);
      })
      .catch(() => {});

    /* ---- items ---- */
    U.items.kind('planet', 'Planets', 10);
    U.items.kind('dwarf', 'Dwarf planets, certain and possible', 15);
    U.items.kind('moon', 'Moons', 20);
    const nice = (v, n = 3) => (v >= 1000 ? Math.round(v).toLocaleString('en-US') : String(+v.toPrecision(n))),
      lapse = d => {
        const n = Math.abs(d);
        return n >= 700 ? `${nice(n / YEAR)} years` : n >= 2 ? `${nice(n)} days` : `${nice(n * 24)} hours`;
      };
    const numbers = Object.fromEntries([...LARGE].map(([n, id]) => [id, n])),
      /** Every other name somebody may look for: a dwarf planet is found by its number, too. */
      alsoOf = b => {
        if (b.id === 'moon') return ['Moon', 'Luna'];
        if (b.up) return [b.id];
        const n = numbers[b.id];
        return [...(b.also || []), ...(n ? [`${n} ${b.name}`, n, num(+n), `Asteroid ${n}`] : [])];
      };
    for (const b of bodies) {
      b.H = bright(b.r, b.albedo);
      const p = b.orbit && !b.orbit.el ? b.orbit : b.id === 'moon' ? E.LUNA : null,
        o = LOOK[b.id];
      b.item = {
        id: b.id,
        name: b.name,
        kind: b.kind,
        r: o?.a || b.r,
        rank: b.rank,
        colour: b.colour,
        parent: b.up?.id || 'sun',
        also: alsoOf(b),
        text:
          ABOUT[b.id] ||
          (b.up
            ? b.guess
              ? `A small moon of ${b.up.name}. How large it is, is a guess.`
              : `A moon of ${b.up.name}.`
            : 'A body of ice and rock beyond Neptune.'),
        at: d => {
          const v = where(b, d);
          for (let i = 0; i < 3; i++) b.pl.p[i] = v[i];
          return b.pl;
        },
        facts(d) {
          const v = where(b, d),
            e = where(byId.get('earth'), d),
            f = [];
          if (b.up) f.push([`Distance from ${b.up.name}`, say(length(b.local(d)))]);
          else f.push(['Distance from the Sun', say(length(v))]);
          if (b.id !== 'earth' && b.up?.id !== 'earth')
            f.push(['Distance from the Earth', say(Math.hypot(v[0] - e[0], v[1] - e[1], v[2] - e[2]))]);
          const wide = LUMPS[b.id]?.map(x => nice(x * 2)).join(' × ') || nice(b.r * 2);
          f.push(['Diameter', `${b.guess ? 'about ' : ''}${wide} km`]);
          f.push([b.up ? `Around ${b.up.name}` : 'Around the Sun', lapse(b.lap)]);
          if (b.off >= 180) f.push(['Where on its orbit', 'Nobody publishes it. Here it is a guess']);
          else if (b.off && (d < MOON_YEARS[0] || d > MOON_YEARS[1]))
            f.push(['Where on its orbit', 'Only rough so many years from today']);
          else if (b.off >= 5) f.push(['Where on its orbit', `Can be off by ${Math.round(b.off)}°. The Sun pulls it about`]);
          if (p?.day) f.push(['One turn', lapse(p.day) + (p.day < 0 ? ', backwards' : '')]);
          else if (b.h) f.push(['One turn', `${nice(b.h)} hours`]);
          if (p?.mass) f.push(['Mass', p.mass]);
          if (p?.temp) f.push(['Temperature', p.temp]);
          if (b.id === 'earth' && b.surface?.day) {
            const seen = b.surface.day.day(),
              month = new Date(Date.UTC(2004, b.surface.day.month() - 1, 15)).toLocaleString('en-US', {
                month: 'long',
                timeZone: 'UTC',
              });
            f.push(
              ['Clouds', seen ? `As photographed on ${day(seen)} (NASA)` : 'A picture that is the same on every date'],
              ['Snow and green', `As in a usual ${month} (NASA, 2004)`],
            );
          }
          if (b.id === 'moon') {
            const now = E.moonPhase(d),
              on = a => when(E.time(E.nextPhase(d, a)));
            f.push(
              ['Phase', `${now.name}, ${Math.round(now.lit * 100)}% lit`],
              ['Next New Moon', on(0)],
              ['Next Full Moon', on(180)],
            );
          }
          if (b.kids.length) {
            // the number of JPL's own list, which is asked for every day. New moons stand there before their orbits do
            const n = counted?.[b.id];
            f.push(['Known moons', n ? `${n} (JPL's list, ${day(counted.asOf)})` : String(b.kids.length)]);
          }
          return f;
        },
        from: b.id === 'saturn' ? overRings : d => sunny(b, d),
        made:
          MADE[b.id] ||
          (o?.map
            ? undefined
            : 'No clear picture of all of it exists. Its look is generated from its size, colour and brightness.'),
      };
    }
    /** The direction for a first look: 40 degrees beside the Sun, for a moon on the side away from its planet, and a little from above. */
    function sunny(b, d) {
      const v = where(b, d),
        n = length(v),
        sun = v.map(x => -x / n),
        out = b.up ? b.local(d) : [0, 0, 0],
        way = dot(out, [-sun[1], sun[0], 0]) < 0 ? -1 : 1,
        c = Math.cos(0.7),
        k = Math.sin(0.7) * way;
      return [sun[0] * c - sun[1] * k, sun[1] * c + sun[0] * k, sun[2] * c + 0.2];
    }
    /** Saturn is best seen from above the sunlit side of its rings. */
    function overRings(d) {
      const b = byId.get('saturn'),
        v = where(b, d),
        z = axes(b, d)[2],
        n = length(v),
        sun = v.map(x => -x / n),
        up = Math.sign(dot(sun, z)) || 1,
        // from the Sun's side, a little to one hand, so that the shadow of the ball on the rings shows
        side = [sun[1] * z[2] - sun[2] * z[1], sun[2] * z[0] - sun[0] * z[2], sun[0] * z[1] - sun[1] * z[0]],
        flat = [0, 1, 2].map(i => sun[i] - z[i] * dot(sun, z)),
        l = length(flat),
        w = [0, 1, 2].map(i => ((flat[i] / l) * 0.72 + side[i] * 0.69) * Math.cos(0.42) + z[i] * up * Math.sin(0.42));
      return w;
    }
    U.items.add(bodies.map(b => b.item));

    /* ---- places on them, and points between them ---- */
    U.items.kind('spot', 'Places on planets and moons', 25);
    const slug = t =>
        t
          .toLowerCase()
          .normalize('NFD')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
      world = (b, v, d) => {
        const [x, y, z] = axes(b, d);
        return [0, 1, 2].map(i => x[i] * v[0] + y[i] * v[1] + z[i] * v[2]);
      },
      degrees = (v, [a, b]) => `${Math.abs(v).toFixed(1)}° ${v < 0 ? b : a}`,
      /** Something on the ground of a body. more: further fields of its item. */
      onGround = ({ of: id, lat, lon, view, facts = () => [], ...more }) => {
        const b = byId.get(id),
          o = LOOK[id] || { a: b.r, b: b.r, c: b.r },
          la = lat * E.RAD,
          lo = (lon - (o.shift || 0)) * E.RAD,
          n = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)],
          k = 1 / Math.sqrt((o.a * n[0]) ** 2 + (o.b * n[1]) ** 2 + (o.c * n[2]) ** 2),
          pl = place(SOL, [0, 0, 0]),
          // leaning a little to the south, so that hills stand up; close to a pole straight down
          lean = Math.abs(lat) > 80 ? 0.05 : 0.5,
          south = [n[2] * Math.cos(lo), n[2] * Math.sin(lo), -Math.cos(la)],
          spot = { b, n, rel: [0, 0, 0], view, far: 1e24 };
        spot.at = d => {
          const h = b.surface?.height(n) || 0,
            v = world(b, [n[0] * (o.a * o.a * k + h), n[1] * (o.b * o.b * k + h), n[2] * (o.c * o.c * k + h)], d),
            p = where(b, d);
          for (let i = 0; i < 3; i++) pl.p[i] = p[i] + v[i];
          return pl;
        };
        spot.item = {
          spot,
          ground: n,
          kind: 'spot',
          r: view / 40,
          view,
          parent: id,
          colour: '#d8cfe6',
          ...more,
          at: spot.at,
          from: d =>
            world(
              b,
              n.map((x, i) => x * Math.cos(lean) + south[i] * Math.sin(lean)),
              d,
            ),
          up: d =>
            world(
              b,
              south.map(x => -x),
              d,
            ),
          facts: d => [
            ['On', b.name],
            // the clouds of Jupiter have no fixed longitude
            ['Position', degrees(lat, ['north', 'south']) + (b.id === 'jupiter' ? '' : `, ${degrees(lon, ['east', 'west'])}`)],
            ...facts(d),
          ],
        };
        return spot;
      },
      spots = PLACES.filter(p => byId.has(p[0])).map(([of, name, lat, lon, view, rank, text, also]) =>
        onGround({ of, id: `${slug(of)}-${slug(name)}`, name, also, lat, lon, view, rank, text }),
      ),
      /** Those, and a town of the Earth that has been chosen. */
      onShow = () => {
        const more = [U.chosen, U.target].filter((x, i, l) => x?.spot && !spots.includes(x.spot) && l.indexOf(x) === i);
        return more.length ? [...spots, ...more.map(x => x.spot)] : spots;
      };
    for (const [id, name, of, from, n, rank, text] of LAGRANGE) {
      const b = byId.get(of),
        pl = place(SOL, [0, 0, 0]),
        share = of === 'moon' ? 0.01215 : 1 / (b.orbit.part || 328900.6),
        hill = (share / 3) ** (1 / 3),
        spot = { rel: [0, 0, 0], view: of === 'moon' ? 9e4 : of === 'earth' ? 1.2e6 : 2e8, far: 1e24 };
      spot.at = d => {
        const p = where(b, d),
          c = from === 'sun' ? [0, 0, 0] : where(byId.get(from), d),
          v = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
        if (n < 4) {
          const k = n === 1 ? 1 - hill * (1 - hill / 3) : n === 2 ? 1 + hill * (1 + hill / 3) : -1 - (5 / 12) * share;
          for (let i = 0; i < 3; i++) pl.p[i] = c[i] + v[i] * k;
          return pl;
        }
        // sixty degrees ahead or behind in the plane of the orbit
        const q = motion(b, d),
          l = length(v),
          m = [v[1] * q[2] - v[2] * q[1], v[2] * q[0] - v[0] * q[2], v[0] * q[1] - v[1] * q[0]],
          w = [m[1] * v[2] - m[2] * v[1], m[2] * v[0] - m[0] * v[2], m[0] * v[1] - m[1] * v[0]],
          k = ((n === 4 ? 1 : -1) * Math.sqrt(0.75) * l) / length(w);
        for (let i = 0; i < 3; i++) pl.p[i] = c[i] + v[i] * 0.5 + w[i] * k;
        return pl;
      };
      spot.item = {
        id,
        name,
        kind: 'spot',
        rank,
        r: spot.view / 200,
        view: spot.view,
        parent: of,
        colour: '#b7a6d6',
        text,
        at: spot.at,
        facts: d => [
          [
            `Distance from ${b.id === 'moon' ? 'the Moon' : b.id === 'earth' ? 'the Earth' : b.name}`,
            say(apart(spot.at(d).p, where(b, d))),
          ],
        ],
      };
      spots.push(spot);
    }
    /** Where a body is a little later, from the middle of its orbit. */
    function motion(b, d) {
      if (b.up) return b.local(d + b.lap / 500);
      return E.helio(b.orbit, d + b.lap / 500);
    }
    function apart(p, q) {
      return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    }
    U.items.add(spots.map(p => p.item));
    towns(U, onGround);

    /* ---- points of light ---- */
    const n = bodies.length,
      geo = new THREE.BufferGeometry(),
      pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage),
      lamp = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage),
      tone = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    bodies.forEach((b, i) => {
      const c = new THREE.Color(b.colour),
        top = Math.max(c.r, c.g, c.b);
      b.i = i;
      tone.setXYZ(i, c.r / top, c.g / top, c.b / top);
      lamp.setXYZ(i, 99, 0, 0);
    });
    geo.setAttribute('position', pos);
    geo.setAttribute('a', lamp); // brightness, how much of it is still a point, km that it lies in front
    geo.setAttribute('tone', tone);
    const points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { ...U.u },
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          ${COMMON}${LAMP} attribute vec3 a, tone; varying vec3 c;
          void main(){ vec2 l = lamp(a.x); l.y *= steady(length(position) / 3.0857e13); c = tone * l.y * a.y; gl_PointSize = l.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          #include <logdepthbuf_vertex>
          vFragDepth = 1. + max(gl_Position.w - a.z, 0.); if (l.y * a.y <= 0.) gl_Position = vec4(0., 0., 9., 1.); }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          ${SPOT} varying vec3 c; void main(){
          #include <logdepthbuf_fragment>
          gl_FragColor = vec4(c * spot(gl_PointCoord), 1.); }`,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    points.frustumCulled = false;
    points.renderOrder = 6;
    near.add(points);

    /* ---- light and shadow ---- */
    const v4 = () => new THREE.Vector4(),
      turn = new THREE.Matrix4(),
      X = new THREE.Vector3(),
      Y = new THREE.Vector3(),
      Z = new THREE.Vector3(),
      s = {
        rel: null,
        turn: new THREE.Quaternion(),
        eye: [0, 0, 0],
        km: 0,
        px: 0,
        pole: [0, 0, 1],
        sun: new THREE.Vector3(),
        sunWorld: [1, 0, 0],
        light: new THREE.Vector3(1, 0.985, 0.96),
        lightArray: [1, 0.985, 0.96],
        sunR: 0.005,
        under: [0, 0],
        blocks: [v4(), v4(), v4(), v4()],
        red: new THREE.Vector3(),
        shine: new THREE.Vector3(),
        shineDir: new THREE.Vector3(1, 0, 0),
      },
      look = new THREE.Vector3(),
      best = { km: 1e24, item: null };
    /** Which of its family stand between a body and the Sun, and what light its planet throws on its night. a: its half width in km. */
    function family(b, a) {
      let k = 0;
      const [x, y, z] = b.axes;
      s.red.set(0, 0, 0);
      s.shine.set(0, 0, 0);
      const test = c => {
        if (c === b || k > 3 || c.r < 20) return;
        const v = [c.at[0] - b.at[0], c.at[1] - b.at[1], c.at[2] - b.at[2]],
          t = dot(v, b.sun);
        if (t <= 0) return;
        const off = Math.sqrt(Math.max(0, dot(v, v) - t * t));
        if (off > (c.r + b.r) * 1.1 + (t * SUN_R) / b.fromSun) return;
        s.blocks[k].set(dot(v, x) / a, dot(v, y) / a, dot(v, z) / a, c.r / a);
        // the Earth's air bends red light into its shadow: that is the red Moon of an eclipse
        if (!k && c.id === 'earth') s.red.set(0.13, 0.032, 0.011);
        k++;
      };
      if (b.up) {
        const p = b.up,
          v = [p.at[0] - b.at[0], p.at[1] - b.at[1], p.at[2] - b.at[2]],
          far = length(v),
          // how much of its lit side the planet shows
          full = 0.5 - 0.5 * (dot(v, b.sun) / far),
          raw = p.albedo * (p.r / far) ** 2 * full,
          c = SHINE[p.id] || [1, 1, 1];
        test(p);
        for (const o of p.kids) if (o.r > 100) test(o);
        s.shineDir.set(dot(v, x) / far, dot(v, y) / far, dot(v, z) / far);
        // a little stronger than in truth: the eye would get used to the dark
        s.shine.set(c[0], c[1], c[2]).multiplyScalar(Math.min(0.03, raw * 2 + Math.min(0.006, raw * 60)));
      } else for (const c of b.kids) if (c.r > 100) test(c);
      for (; k < 4; k++) s.blocks[k].set(0, 0, 0, 0);
      nightLight(b);
    }
    /** The place on the ground of a body that one has chosen or flies to: its item, or null. */
    const wanted = b => {
      const it = U.chosen?.ground ? U.chosen : U.target;
      return it?.parent === b.id && it.ground ? it : null;
    };
    /** A place that one has chosen may lie in the night: a soft light from the east then shows the ground, or one would look at nothing. */
    function nightLight(b) {
      const it = wanted(b);
      b.help = 0;
      if (!it) return;
      const n = it.ground,
        [x, y, z] = b.axes,
        high = n[0] * dot(b.sun, x) + n[1] * dot(b.sun, y) + n[2] * dot(b.sun, z),
        // on the Earth it begins earlier, because the air makes the evening light dim and red
        k = (b.id === 'earth' ? soft(0.12, -0.04, high) : soft(0.03, -0.08, high)) * soft(9, 3, b.km / it.view);
      if (k <= 0) return;
      b.help = k;
      const l = Math.hypot(n[0], n[1]) || 1;
      s.shineDir.set(n[0] * 0.5 - (n[1] / l) * 0.86, n[1] * 0.5 + (n[0] / l) * 0.86, n[2] * 0.5);
      // woods and seas are darker than the dust of the Moon and Mars
      const glow = b.id === 'earth' ? 2.6 * k : k;
      s.shine.x += 0.17 * glow;
      s.shine.y += 0.185 * glow;
      s.shine.z += 0.22 * glow;
    }
    /** The clouds of the Earth give way around the place that one has chosen, and the lamps of the cities get weaker where the help light shines. */
    function clearSky(b, f) {
      const it = wanted(b),
        { uClear, uClearR, uLamps } = b.surface.uniforms,
        c = uClear.value,
        n = it?.ground,
        near = n ? soft(9, 3, b.km / it.view) : 0,
        same = n && c.x * n[0] + c.y * n[1] + c.z * n[2] > 0.999999,
        k = Math.min(1, f.dt * 2);
      // one gap at a time: the old one closes before a new one opens
      if (n && !same && c.w < 0.02) c.set(n[0], n[1], n[2], 0);
      c.w += ((same ? near : 0) - c.w) * k;
      if (c.w < 0.004 && !near) c.w = 0;
      if (same)
        uClearR.value +=
          ((Math.max(it.view, Math.min(b.km, it.view * 5)) * 1.6) / LOOK.earth.a - uClearR.value) * (c.w < 0.05 ? 1 : k);
      uLamps.value += (1 - 0.96 * b.help - uLamps.value) * k;
      if (Math.abs((same ? near : 0) - c.w) > 0.01) U.wake(300);
    }
    function lay(b, f) {
      const [x, y, z] = axes(b, f.d);
      turn.makeBasis(X.fromArray(x), Y.fromArray(y), Z.fromArray(z));
      s.turn.setFromRotationMatrix(turn);
      s.rel = b.rel;
      s.pole = z;
      s.eye[0] = -dot(b.rel, x);
      s.eye[1] = -dot(b.rel, y);
      s.eye[2] = -dot(b.rel, z);
      s.sunWorld = b.sun;
      s.sun.set(dot(b.sun, x), dot(b.sun, y), dot(b.sun, z));
      s.sunR = SUN_R / b.fromSun;
      s.km = b.km;
      s.px = b.px;
    }
    /** The surface of a body that is drawn as a ball. */
    function drawBody(b, f) {
      const o = LOOK[b.id];
      if (!o) {
        if (!b.rock) {
          b.rock = rockBody(U, {
            id: b.id,
            r: b.r,
            colour: b.colour,
            spin: b.h || 24,
            axes: LUMPS[b.id],
            kind: b.albedo > 0.3 ? 'icy' : 'dark',
          });
          near.add(b.rock.group);
        }
        b.rock.group.visible = true;
        b.rock.update(f, b.item.at(f.d), U.sun);
        return;
      }
      if (!b.surface) {
        b.surface = makeSurface(U, { id: b.id, ...o });
        near.add(b.surface.group);
        const ring = o.ring && b.disc?.texture();
        if (ring) b.surface.shadeBy(ring);
      }
      b.seen = f.now;
      lay(b, f);
      family(b, o.a);
      // the place that the maps sharpen around: below the camera, moved towards where one looks
      const { a, c } = o,
        [x, y, z] = b.axes,
        up = [s.eye[0] / a, s.eye[1] / a, s.eye[2] / c],
        n = length(up);
      look.set(0, 0, -1).applyQuaternion(U.cam.q);
      const l = [x, y, z].map(v => look.x * v[0] + look.y * v[1] + look.z * v[2]),
        lift = Math.max(0, dot(l, up) / n + 1),
        ahead = (Math.min(2, Math.sqrt(2 * lift)) * Math.max(0, b.km) * 0.7) / a,
        g = [0, 1, 2].map(i => up[i] / n + (l[i] - ((lift - 1) * up[i]) / n) * ahead);
      s.under[0] = Math.atan2(g[1], g[0]) / TAU + 0.5;
      s.under[1] = 0.5 - Math.atan2(g[2], Math.hypot(g[0], g[1])) / Math.PI;
      b.surface.group.visible = true;
      if (b.id === 'earth') clearSky(b, f);
      b.surface.update(s, f);
      if (b.surface.full()) {
        if (b.id === 'earth') {
          if (!b.clouds) b.surface.body.add((b.clouds = makeClouds(U, b.surface, { a, c, high: 7 })).group);
          b.clouds.update(s, f);
        }
        if (LIGHTS[b.id]) {
          if (!b.lights) b.surface.body.add((b.lights = makeAurora(U, LIGHTS[b.id])).group);
          b.lights.group.visible = b.px > 60;
          b.lights.update(s);
        }
      }
      drawRings(b, o, f);
    }
    function drawRings(b, o, f) {
      const spec = RINGS[b.id];
      if (!spec) return;
      if (!b.disc) {
        b.disc = makeRings(U, { a: o.a, c: o.c, ...spec });
        near.add(b.disc.group);
        const ready = (t, profile) => {
          b.disc.setTexture(t, profile);
          if (o.ring) b.surface.shadeBy(t);
        };
        if (spec.file)
          loadRings(U, spec.file)
            .then(t => {
              const w = t.image.width,
                c = new OffscreenCanvas(w, 1).getContext('2d');
              c.drawImage(t.image, 0, 0);
              ready(
                t,
                c.getImageData(0, 0, w, 1).data.filter((_, i) => i % 4 === 3),
              );
            })
            .catch(e => console.warn('universe rings', e.message));
        else ready(drawnRings(spec));
      }
      b.disc.group.visible = true;
      for (let i = 0; i < 4; i++) b.disc.uniforms.uBlock.value[i].copy(s.blocks[i]);
      b.disc.update(s, f);
    }
    /** km from the camera to the ground of a body. */
    function above(b, d) {
      const o = LOOK[b.id],
        far = b.far;
      if (!o || far > b.r * 30) return far - (o?.a || b.r);
      const [x, y, z] = axes(b, d),
        e = [-dot(b.rel, x) / far, -dot(b.rel, y) / far, -dot(b.rel, z) / far],
        q = [e[0] / (o.a * o.a), e[1] / (o.b * o.b), e[2] / (o.c * o.c)],
        r = 1 / Math.sqrt(e[0] * q[0] + e[1] * q[1] + e[2] * q[2]),
        l = length(q);
      return far - r - (b.surface ? b.surface.height([q[0] / l, q[1] / l, q[2] / l]) : 0);
    }

    /* ---- orbits ---- */
    const orbits = makeOrbits(U),
      steps = laps(orbits.N),
      quiet = c => '#' + new THREE.Color(c).lerp(new THREE.Color('#9d93b4'), 0.45).getHexString(),
      shift = [0, 0, 0];
    let budget = 0,
      crowd = 1; // 0 next to a planet: there only the paths of its own moons show
    near.add(orbits.group);
    /** The path of a body as seen from where it is at d, in km from there. */
    function path(b, d) {
      if (b.up) {
        const o = b.local(d);
        return steps.map(t => {
          const v = b.local(d + t * b.lap);
          return [v[0] - o[0], v[1] - o[1], v[2] - o[2]];
        });
      }
      const at = t => solo(b, t),
        h = b.lap / 5000,
        p = at(d),
        q = at(d + h),
        o = at(d - h),
        state = [...p, ...q.map((v, i) => (v - o[i]) / (2 * h))],
        // the lap that it would fly if only the Sun pulled: a closed line that goes exactly through where it is
        r = length(p),
        v2 = state[3] ** 2 + state[4] ** 2 + state[5] ** 2,
        per = TAU * Math.sqrt((1 / (2 / r - v2 / E.GM)) ** 3 / E.GM);
      return steps.map(t => {
        const v = E.coast(state, t * per * 0.99999);
        return [(v[0] - p[0]) * AU, (v[1] - p[1]) * AU, (v[2] - p[2]) * AU];
      });
    }
    function drawOrbit(b, f) {
      const chosen = active(b);
      let a = 0;
      if (U.show.orbits !== false) {
        if (b.up) {
          // the paths of moons show when one is near their planet
          const wide = (b.wide ||= length(b.local(f.d))),
            k = b.up.far / wide;
          if (b.r > 60 || chosen)
            a = (chosen ? 0.6 : b.r > 200 ? 0.15 : 0.07) * soft(chosen ? 400 : 90, 25, k) * soft(0.004, 0.05, k);
        } else if (chosen || (b.rank > 70 && b.id !== '1 Ceres')) {
          const wide = (b.wide ||= (b.lap / YEAR) ** (2 / 3) * AU),
            home = length(U.rel(sunPlace)) / wide;
          a = (chosen ? 0.7 : b.kind === 'planet' ? 0.3 : 0.12) * soft(chosen ? 900 : 260, 40, home);
          a *= crowd;
        }
      }
      b.glow = (b.glow || 0) + (a - (b.glow || 0)) * Math.min(1, f.dt * 5);
      if (Math.abs(a - b.glow) > 0.01) U.wake(300);
      if (b.glow < 0.004) {
        if (b.line) b.line.mesh.visible = false;
        return;
      }
      b.line ||= orbits.line(quiet(b.colour), b.r * (b.up ? 1.5 : 4));
      if (!(Math.abs(b.drawn - f.d) < b.lap * 0.004) && budget > 0) {
        budget--;
        b.line.set(path(b, f.d), b.wide * 1.6);
        b.drawn = f.d;
        b.from = b.up ? b.local(f.d) : where(b, f.d).slice();
      }
      if (b.drawn === undefined) return;
      b.line.mesh.visible = true;
      b.line.u.uAlpha.value = b.glow;
      if (b.up) for (let i = 0; i < 3; i++) shift[i] = b.up.rel[i] + b.from[i];
      else {
        for (let i = 0; i < 3; i++) sunPlace.p[i] = b.from[i];
        U.rel(sunPlace, shift);
        for (let i = 0; i < 3; i++) sunPlace.p[i] = 0;
      }
      b.line.mesh.position.set(shift[0], shift[1], shift[2]);
    }

    /* ---- every picture ---- */
    let making = null,
      wish = null;
    /** One new surface at a time, the largest on the screen first: setting one up takes a moment, and until then its point shines. */
    function mayDraw(b) {
      if (b.surface || b.rock || !LOOK[b.id]) return true;
      if (making && !making.surface?.full() && making.px > 1.1) {
        if (!wish || b.px > wish.px) wish = b;
        return false;
      }
      if (wish && wish !== b && wish.px > b.px && !wish.surface) {
        // the larger one gets its turn in this or the next picture
        return false;
      }
      making = b;
      wish = null;
      U.wake(500);
      return true;
    }
    let shown = 0;
    const active = b => U.chosen === b.item || U.target === b.item;
    function step(b, f) {
      const i = b.i,
        p = where(b, f.d);
      for (let k = 0; k < 3; k++) b.pl.p[k] = p[k];
      U.rel(b.pl, b.rel);
      const far = (b.far = length(b.rel)),
        sun = (b.fromSun = length(p));
      for (let k = 0; k < 3; k++) b.sun[k] = -p[k] / sun;
      b.px = (b.r / Math.max(far, b.r)) * f.px;
      b.km = above(b, f.d);
      if (b.px > 1.1 && far < 1e13 && mayDraw(b)) drawBody(b, f);
      else hide(b, f);
      // full light when the Sun is behind the camera, little when it is behind the body
      const phase = -dot(b.sun, b.rel) / far,
        angle = Math.acos(Math.max(-1, Math.min(1, phase))),
        share = (Math.sin(angle) + (Math.PI - angle) * Math.cos(angle)) / Math.PI,
        mag = b.H + 5 * Math.log10((sun / AU) * (far / AU)) - 2.5 * Math.log10(Math.max(share, 1e-4)),
        solid = b.rock || b.surface?.ready() ? soft(1.4, 4.5, b.px) : 0;
      pos.setXYZ(i, b.rel[0], b.rel[1], b.rel[2]);
      // close to its planet a moon would be a dazzling lamp: there it is a plain small point
      lamp.setXYZ(
        i,
        far < 1e14 ? (b.up ? Math.max(mag, 2.2 - 0.35 * Math.log10(b.r / 10 + 1)) : mag) : 99,
        1 - solid,
        b.r * 1.05,
      );
      if (b.km < best.km && (!b.up || active(b) || b.km < b.r * 200)) {
        best.km = b.km;
        best.item = b.item;
      }
    }
    function hide(b, f) {
      if (b.surface) b.surface.rest(f);
      // when the graphics chip is full, worlds that one has left are made anew at the next visit
      if (b.surface && U.memory.tight && f.now - b.seen > 20e3) {
        near.remove(b.surface.group);
        for (const x of [b.clouds, b.lights, b.surface]) x?.dispose();
        b.clouds = b.lights = b.surface = null;
      }
      if (b.disc) b.disc.group.visible = false;
      if (b.rock) b.rock.group.visible = false;
    }
    return {
      near,
      bodies: byId,
      axes: (id, d = U.days()) => axes(byId.get(id), d),
      update(f) {
        best.km = 1e24;
        best.item = null;
        budget = 2;
        crowd = 1 - soft(5, 40, Math.max(...bodies.map(b => (b.up && !b.up.open ? 0 : b.px))));
        if (wish && wish.px <= 1.1) wish = null;
        for (const b of bodies) {
          if (b.up) continue;
          const reach = (b.reach ||= b.kids.reduce((m, k) => Math.max(m, length(k.local(f.d))), b.r) * 40 + 3e7),
            open = b.kids.length > 0 && (b.far < Math.min(reach, 1.2e9) || b.kids.some(active));
          // where the moons are comes first, for the shadows they throw
          if (open) for (const k of b.kids) if (k.r > 100) where(k, f.d);
          step(b, f);
          if (open) for (const k of b.kids) step(k, f);
          else if (b.open)
            for (const k of b.kids) {
              lamp.setX(k.i, 99);
              hide(k, f);
            }
          b.open = open;
          drawOrbit(b, f);
          for (const k of b.kids) if (open || k.glow > 0.004) drawOrbit(k, f);
        }
        pos.needsUpdate = lamp.needsUpdate = true;
      },
      room: () => best,
      labels(f, add) {
        shown++;
        for (const b of bodies) {
          if ((b.up && !b.up.open) || b.far > 3e12 || b.px > f.h * 0.6) continue;
          let w;
          if (b.up) {
            // next to its planet a moon gets a name only when the two can be told apart
            const apart = (length(b.local(f.d)) / b.far) * f.px;
            w = b.rank - 7 * Math.log10(Math.max(1, b.far / (b.r * 60))) - 30 * soft(60, 15, apart);
          } else w = b.rank - 11 * Math.log10(Math.max(1, b.far / (b.kind === 'planet' ? AU * 3 : AU * 0.6)));
          if (active(b)) w = Math.max(w, 85);
          if (w > 4) add(b.item, w, b.rel);
        }
        for (const p of onShow()) {
          const b = p.b,
            chosen = active(p);
          if (b && !chosen && (b.px < 90 || b.km > b.r * 1.2)) continue;
          U.rel(p.at(f.d), p.rel);
          p.far = length(p.rel);
          let w = p.item.rank;
          if (b) {
            // only on the side that faces the camera, and first those that suit the distance
            const v = world(b, p.n, f.d);
            if (-dot(v, p.rel) / p.far < 0.12) continue;
            w = w * 0.75 - 30 * Math.max(0, Math.log10(p.far / (p.view * 2))) - 25 * soft(0.12, 0.05, p.far / p.view);
          } else w = w * 0.8 - 26 * Math.abs(Math.log10(p.far / p.view));
          if (chosen) w = Math.max(w, 85);
          if (w <= 6) continue;
          p.seen = shown;
          add(p.item, w, p.rel);
        }
      },
      pick(dir, angle) {
        let got = null,
          score = 1e9;
        const v = [dir[0] ?? dir.x, dir[1] ?? dir.y, dir[2] ?? dir.z];
        for (const b of bodies) {
          if ((b.up && !b.up.open) || b.far > 3e12) continue;
          const c = dot(v, b.rel);
          if (c <= 0) continue;
          const off = Math.max(0, Math.acos(Math.min(1, c / b.far)) - Math.asin(Math.min(1, b.r / b.far)));
          if (off > angle) continue;
          const now = off / angle - b.rank / 200 - (off ? 0 : 1);
          if (now < score) {
            score = now;
            got = { item: b.item, off, km: b.km };
          }
        }
        // a place whose name is on the screen, when one points right at it
        for (const p of onShow()) {
          if (p.seen !== shown || !(dot(v, p.rel) > 0)) continue;
          const off = Math.acos(Math.min(1, dot(v, p.rel) / p.far));
          if (off < angle * 0.7 && off / angle - 2 < score) {
            score = off / angle - 2;
            got = { item: p.item, off, km: p.far };
          }
        }
        return got;
      },
    };
  },
};
