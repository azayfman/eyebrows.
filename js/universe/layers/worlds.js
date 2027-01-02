// Planets of other stars. All that are known are items; only the systems one is in or close to have bodies, orbits and points of light.
// Around stars where nobody has found a planet yet, a believable system is made up, and says so.
import { COMMON, LAMP, SPOT, dice, heat } from '../glsl.js';
import { AU, PC, fromEq, length, place, say } from '../space.js';
import {
  EARTH_KM,
  KINDS,
  TORN,
  describe,
  goes,
  guess,
  mildZone,
  n3,
  sizeOf,
  span,
  starlight,
  stretched,
  warmth,
} from '../look/world-kind.js';
import { orbitLine } from '../look/orbit.js';
import { starBody } from '../look/star.js';
import { warmNoise } from '../look/noise-block.js';
import { worldBody } from '../look/world.js';
import { wideDisc } from '../look/whirl.js';
import { imagine } from './worlds-made.js';
import { marks } from './worlds-marks.js';

const RAD = Math.PI / 180,
  SUN_KM = 695700,
  EARTHS = 332946, // in one sun
  NORTH = fromEq([0, 0, 1]),
  BARE = 'Nobody has seen it up close. Its look is made up from its size, mass and temperature.',
  // colour of the points and lines of a type
  TINT = {
    lava: '#ff9a62',
    rock: '#b9aa9a',
    carbon: '#8d8a92',
    desert: '#e0b27c',
    venus: '#ecd9a8',
    terra: '#8fc1e8',
    ocean: '#6fb2ea',
    eye: '#a8d0e4',
    ice: '#cfe4f2',
    titan: '#e2b063',
    haze: '#d9cbb4',
    warm: '#a9cfd6',
    neptune: '#7da8f0',
    scorched: '#c9a7bb',
    jupiter: '#dcbf9c',
    white: '#e9e6de',
    clear: '#5f8fe0',
    puffy: '#dfc7d8',
    hot: '#f2a27a',
    young: '#ef8f6a',
  };
// discs of dust that have been seen round young stars: inner and outer edge in AU, how much light, colour as a temperature
const DISCS = {
  'Beta Pictoris': [30, 700, 0.16, 5200],
  'PDS 70': [54, 150, 0.6, 3600],
  'AB Aurigae': [90, 520, 0.7, 4400],
  'HR 8799': [110, 380, 0.05, 4200],
  'Epsilon Eridani': [48, 78, 0.05, 4000],
};
// How far from its star a planet was photographed, in AU, where the archive has neither that nor its year: Wu and others 2022
const WIDE = { 'SR 12 AB c': 980 };
/** How far from its star a planet is known to be, in AU, or 0. p: its row in the file. */
const wayOf = (s, p) => p[3] || WIDE[nameOf(s.name, p[0])] || 0;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = v => {
    const n = length(v) || 1;
    return v.map(x => x / n);
  },
  turn = x => x - Math.floor(x / (2 * Math.PI)) * 2 * Math.PI,
  /** A distance inside a system, in words. */
  way = km =>
    km < 1e6 ? say(km) : km < 0.3 * AU ? `${n3(km / 1e6)} million km` : `${n3(km / AU)} × the way from the Earth to the Sun`,
  rgb = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

/** Eccentric anomaly from the mean one (Kepler's equation). */
export function kepler(M, e) {
  M = turn(M);
  let E = e < 0.8 ? M : Math.PI;
  for (let i = 0; i < 12; i++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-12) break;
  }
  return E;
}
/**
 * Half axes of an orbit in space. sight: unit vector from the Sun to the star. i, w, node in degrees; w is that of the star, as catalogues give it.
 * Angles count from the north of the sky over the east, like astronomers do.
 */
export function axes(sight, a, e, i, w, node) {
  const east = unit(cross(NORTH, sight)),
    north = cross(sight, east),
    o = node * RAD,
    p = (w + 180) * RAD, // the planet is on the other side of the shared centre
    ci = Math.cos(i * RAD),
    si = Math.sin(i * RAD),
    dir = u => {
      const n = Math.cos(o) * Math.cos(u) - Math.sin(o) * Math.sin(u) * ci,
        s = Math.sin(o) * Math.cos(u) + Math.cos(o) * Math.sin(u) * ci,
        z = Math.sin(u) * si;
      return north.map((v, k) => v * n + east[k] * s + sight[k] * z);
    };
  return { P: dir(p).map(v => v * a), Q: dir(p + Math.PI / 2).map(v => v * a * Math.sqrt(1 - e * e)) };
}

/** How far round its orbit (mean anomaly) something is that passes in front of its star. w: as for axes(). */
const before = (e, w) => {
  const E = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan((Math.PI / 2 - w * RAD) / 2));
  return E - e * Math.sin(E);
};

/** The whole name of a planet: the catalogue leaves the name of the star out, "Kepler-80" + " f" or "TOI-4527" + ".01". */
export const nameOf = (star, tail) => (/^[ .]/.test(tail) ? star + tail : tail);
/** A row of the catalogue as an object with names, see docs/universe/worlds.md for the format. */
function read(row, k, notes) {
  const [id, name, also, at, star, planets, pair] = row;
  return { id, name, also, at, star, planets, pair, k, notes, row };
}

export default {
  id: 'worlds',
  name: 'Planets of other stars',
  async make(U) {
    const { THREE } = U,
      near = new THREE.Group(),
      data = await U.load('core/worlds-planets.json.gz?v=4', 'json'),
      systems = data.systems.map((r, k) => read(r, k, data.notes || {})),
      byStar = new Map(systems.map(s => [s.id, s])),
      byId = new Map(), // item id -> [system, number of the planet]
      items = new Map();

    /* ---- a system and its planets ---- */
    /** What belongs to the whole system: its star, its place, the plane of its orbits. */
    function open(s) {
      if (s.star_) return s;
      const [teff, rad, mass, lum, age] = s.star,
        rnd = dice('system ' + s.name);
      s.star_ = {
        teff: teff || (mass ? Math.min(12000, 5772 * mass ** 0.55) : 4500),
        r: rad || (mass ? mass ** 0.85 : 0.6),
        mass: mass || (rad ? rad ** 1.15 : 0.6),
        age,
      };
      // its light from the size and the heat that are shown: what the archive says about it may come from a paper that took it for another star
      s.star_.lum = lum != null && !(rad && teff) ? 10 ** lum : starlight(s.star_.r, s.star_.teff);
      s.star_.sure = lum != null || !!(rad && teff);
      if (/^PSR/.test(s.id)) Object.assign(s.star_, { r: 1.6e-5, teff: 40000, lum: 1e-3, dead: true });
      s.sight = unit(s.at);
      s.node = rnd() * 360;
      s.tilt = null;
      s.anchor = U.anchor(s.id, s.at);
      const zone = s.star_.dead ? null : mildZone(s.star_.teff, s.star_.lum);
      s.zone = zone;
      s.worlds = s.planets.map((p, i) => orbit(s, p, i));
      s.wide = Math.max(...s.worlds.map(w => w.a * (1 + w.e)));
      return s;
    }
    /** The orbit of one planet: measured where it is known, otherwise from its name, always the same. */
    function orbit(s, p, i) {
      // zeros at the end of a row are left out of the file, and place 0 in the lists is a name as well
      const [
          tail,
          also,
          P,
          ,
          e,
          w,
          inc,
          transit,
          close,
          r,
          rGuess,
          m,
          mGuess,
          teq,
          light,
          year,
          how = 0,
          who = 0,
          ,
          doubt,
          least,
        ] = p,
        name = nameOf(s.name, tail),
        rnd = dice('orbit ' + name),
        sun = s.star_,
        a = wayOf(s, p),
        // the year is what was watched and the distance is worked out, so a distance that cannot be right, and the light and warmth that
        // were worked out from it, do not count. Where a planet only bent the light of a star both are guesses
        slip = data.how[how] !== 'Microlensing' && !goes(P, a, s.star[2]),
        ax = (!slip && a) || (P ? Math.cbrt(sun.mass * (P / 365.25) ** 2) : 1 + 4 * rnd()),
        x = {
          name,
          also: also || [],
          i,
          a: ax,
          days: P || 365.25 * Math.sqrt(ax ** 3 / sun.mass),
          e: Math.min(0.97, e || 0),
          // how well size and mass are known, for the sentences in facts()
          known: {
            P: !!P,
            a: !!a && !slip,
            orbit: !!(P || a), // where there is neither, one is made up so that the planet can be drawn
            r: r ? ['yes', '', 'least', 'most'][rGuess || 0] : '',
            m: m ? ['yes', 'least', '', 'most'][mGuess || 0] : '',
            phase: transit != null || close != null,
          },
          size: r,
          least,
          year,
          how: data.how[how],
          who: data.places[who],
          doubt,
        };
      // planets of one star lie in nearly one plane. Those that pass in front of it show us that plane from its edge
      if (s.tilt == null)
        s.tilt =
          s.planets.map(q => q[6]).find(q => q) ??
          (s.planets.some(q => data.how[q[16] || 0] === 'Transit' && q[7] != null)
            ? 89
            : Math.acos(1 - 2 * dice('tilt ' + s.name)()) / RAD || 60);
      x.inc = inc || s.tilt + (rnd() - 0.5) * 2;
      x.w = w ?? (x.e ? rnd() * 360 : 90);
      Object.assign(x, axes(s.sight, ax * AU, x.e, x.inc, x.w, s.node + (rnd() - 0.5) * 2));
      x.n = (2 * Math.PI) / x.days;
      x.M0 = transit != null ? before(x.e, x.w) - x.n * transit : close != null ? -x.n * close : rnd() * 2 * Math.PI;
      x.glows = !!(least & 4); // it was seen itself, by the heat that is left from its birth
      const got = warmth(sun.lum / ax ** 2, { light: slip ? null : light, teq: slip ? null : teq, own: x.glows, sure: sun.sure });
      x.heat = got.heat;
      x.g = guess(name, {
        // of a size that is only a lower limit the mass tells more
        r: rGuess === 2 && m ? Math.max(r, sizeOf(m)) : r,
        m,
        most: x.known.m === 'most',
        teq: got.teq,
        light: got.light,
        teff: sun.teff,
        mass: sun.mass,
        a: ax,
        P: x.days,
        e: x.e,
        age: sun.age,
        young: x.glows && (!x.heat || x.heat > 420) && (m || 999) > 100,
      });
      x.note = s.notes[name] || {};
      if (x.note.type) x.g.type = x.note.type;
      if (x.note.kind) x.g.kind = x.note.kind;
      if (x.note.rings) x.g.rings = x.note.rings;
      x.wide = x.g.rings ? x.g.rings.outer : 1; // how far it reaches with its rings, in radii
      x.r = x.g.r * EARTH_KM;
      // the pull of its star makes it longer towards the star
      x.long = x.g.locked ? stretched(x.g.m / EARTHS / sun.mass, x.r / (ax * AU)) : 1;
      if (x.long < 1.03) x.long = 1;
      // by how much can only be told where size and mass were both measured, and where the sum has an end
      x.far = x.known.r === 'yes' && x.known.m === 'yes' && x.long < TORN;
      return x;
    }
    /** Where a planet is, in km from the anchor of its star. */
    const at = (s, x, d, out) => {
      const E = (x.E = kepler(x.M0 + x.n * d, x.e)),
        c = Math.cos(E) - x.e,
        q = Math.sin(E);
      for (let k = 0; k < 3; k++) out[k] = x.P[k] * c + x.Q[k] * q;
      if (s.pair_) {
        // planets of two suns go round the point between them; the first sun stays at the anchor
        const b = second(s, d);
        for (let k = 0; k < 3; k++) out[k] += b[k] * s.pair_.share;
      }
      return out;
    };
    const second = (s, d) => {
      const b = s.pair_;
      if (b.d !== d) {
        const E = (b.E = kepler(b.M0 + b.n * d, b.e)),
          c = Math.cos(E) - b.e,
          q = Math.sin(E);
        for (let k = 0; k < 3; k++) b.at[k] = b.P[k] * c + b.Q[k] * q;
        b.d = d;
      }
      return b.at;
    };
    /** The second sun of a pair, where the catalogue has one. */
    function couple(s) {
      if (!s.pair || s.pair_) return;
      const [both, days, a, e, i, name, m, r, teff, angle, seen] = s.pair,
        // in the rows of the catalogue the spectrum stands in this place, and an angle only in those that were written by hand
        w = typeof angle === 'number' ? angle : 90,
        sun = s.star_,
        rnd = dice('pair ' + s.name),
        mass = m || sun.mass * (0.3 + 0.5 * rnd()),
        closest = Math.min(...s.worlds.map(w => w.a * (1 - w.e))),
        ax = a || (days ? Math.cbrt((sun.mass + mass) * (days / 365.25) ** 2) : both ? closest * (0.12 + 0.1 * rnd()) : 40),
        ecc = Math.min(0.9, e || 0);
      if (both && ax > closest * 0.7) return;
      const n = (2 * Math.PI) / (days || 365.25 * Math.sqrt(ax ** 3 / (sun.mass + mass)));
      s.pair_ = {
        ...axes(s.sight, ax * AU, ecc, i || s.tilt, w, s.node),
        a: ax,
        e: ecc,
        n,
        M0: seen ? before(ecc, w) - n * seen : rnd() * 2 * Math.PI,
        share: both ? mass / (sun.mass + mass) : 0,
        at: [0, 0, 0],
        name: name && !/^(KIC|KOI|2MASS|NSVS)/.test(name) ? name : `${s.name.replace(/ A[a-z]?$/, '')} B`,
        teff: teff || Math.min(11000, Math.max(2600, 5772 * mass ** 0.6)),
        r: (r || (mass < 0.08 ? 0.1 : mass ** 0.85)) * SUN_KM,
        mass,
        known: !!(days && a),
      };
      const b = s.pair_,
        pl = place(s.anchor, [0, 0, 0]);
      b.item = {
        id: `${s.id}/B`,
        name: b.name,
        kind: 'star',
        rank: 30,
        parent: s.id,
        r: b.r,
        teff: b.teff,
        at: d => {
          const v = second(s, d);
          for (let k = 0; k < 3; k++) pl.p[k] = v[k];
          return pl;
        },
        view: b.r * 6,
        colour: '#' + new THREE.Color(...heat(b.teff)).getHexString(),
        text: both
          ? `The second sun of ${s.name}. The planet here goes round both suns.`
          : `The companion of ${s.name}. The planets here go round only one of the two.`,
        facts: () =>
          [
            ['Size', `${n3(b.r / SUN_KM)} × the Sun`],
            ['Mass', `${n3(mass)} × the Sun`],
            ['Once round takes', span((2 * Math.PI) / b.n)],
          ].filter(Boolean),
        ...(b.known ? {} : { made: 'Not all numbers of this pair of suns are known; the missing ones are made up to fit.' }),
      };
      U.items.add(b.item);
    }

    /* ---- items ---- */
    const idOf = name => 'planet:' + name;
    for (const s of systems) s.planets.forEach((p, i) => byId.set(idOf(nameOf(s.name, p[0])), [s, i]));
    const count = {};
    /** Kind without opening the whole system: needed once for each planet, for the lists. */
    function item(s, i) {
      open(s);
      const x = s.worlds[i];
      return x.item || make(s, x);
    }
    function make(s, x) {
      const pl = place(s.anchor, [0, 0, 0]),
        g = x.g,
        far = length(s.at),
        both = s.pair?.[0] === 1,
        made = [];
      if (s.made) made.push(s.made);
      else {
        made.push(x.note.made || BARE);
        if (!x.known.orbit) made.push('Nobody knows how far from its star it goes round: the orbit here is made up as well.');
        else if (!x.known.phase) made.push('Where it is on its orbit today is not known either.');
      }
      let last;
      return (x.item = {
        id: idOf(x.name),
        name: x.name,
        also: x.also,
        kind: 'world-' + g.kind,
        rank:
          x.note.rank ||
          Math.round((s.made ? 6 : 18) + (g.kind === 'mild' ? 14 : 0) + 14 * Math.max(0, 1 - far / 40) - (x.doubt ? 6 : 0)),
        parent: s.id,
        r: x.r,
        guess: !x.known.r, // the size has not been measured
        view: x.r * (g.rings ? Math.max(6.5, x.wide * 2.7) : both ? 7 : x.long > 1.1 ? 5.5 : 4),
        colour: TINT[g.type],
        text: x.note.text || describe(g, x),
        made: made.join(' '),
        at(d) {
          if (d !== last) {
            at(s, x, d, pl.p);
            last = d;
          }
          return pl;
        },
        // the best view: mostly lit, a little from the side and from above
        from(d) {
          const p = at(s, x, d, [0, 0, 0]),
            mid = both && s.pair_ ? second(s, d).map(v => v * s.pair_.share) : [0, 0, 0],
            u = unit(p.map((v, k) => mid[k] - v)),
            up = unit(cross(x.P, x.Q)),
            side = cross(up, u);
          if (both) {
            // one with two suns from its far side, so that both of them stand beside it in the picture, or above it where that is narrow
            const tall = U.w < U.h,
              a = 0.62 * Math.atan(Math.tan((U.cam.fov * RAD) / 2) * (tall ? 1 : U.w / U.h));
            return u.map((v, k) => -v * Math.cos(a) + (tall ? -up[k] : side[k]) * Math.sin(a));
          }
          // one that is pulled long from the side
          if (x.long > 1.1) return u.map((v, k) => v * 0.35 + side[k] + up[k] * 0.25);
          return u.map((v, k) => v + side[k] * 0.8 + up[k] * 0.32);
        },
        get up() {
          return unit(cross(x.P, x.Q));
        },
        facts: d => facts(s, x, d),
        links: s.made
          ? []
          : [
              ...(x.note.links || []),
              [
                'NASA Exoplanet Archive',
                'https://exoplanetarchive.ipac.caltech.edu/overview/' + encodeURIComponent(x.also.at(-1) || x.name),
              ],
            ],
        world: x,
        system: s,
      });
    }
    const HOW = {
      Transit: 'it dims its star when it passes in front of it',
      'Radial Velocity': 'its star sways a little as it goes round',
      Microlensing: 'its gravity bent the light of a star far behind it',
      Imaging: 'seen in a picture',
      'Transit Timing Variations': 'it makes another planet come early or late',
      'Eclipse Timing Variations': 'it makes the eclipses of its two suns come early or late',
      Astrometry: 'the place of its star in the sky sways a little',
      'Pulsar Timing': 'the pulses of its star come early or late',
      'Orbital Brightness Modulation': 'light from the planet rises and falls as it goes round',
      'Pulsation Timing Variations': 'the beat of its star comes early or late',
      'Disk Kinematics': 'it stirs the gas around its young star',
    };
    function facts(s, x) {
      const g = x.g,
        out = [],
        add = (k, v) => v && out.push([k, v]);
      add('Distance from the Sun', say(length(s.at) * PC));
      add('Star', `${s.name}, ${n3(s.star_.r)} × the Sun, ${n3(s.star_.teff - 273)} °C`);
      if (s.star_.dead) out.at(-1)[1] = `${s.name}, a dead star that turns and flashes`;
      const limit = { least: 'at least ', most: 'at most ' };
      add(
        'Size',
        // the size of a light planet follows its mass, so that a limit of the one is a limit of the other
        `${limit[x.known.r] || (!x.known.r && x.known.m === 'most' && g.m < 130 && limit.most) || ''}${n3(x.size || g.r)} × the Earth${s.made || x.known.r ? '' : x.known.m ? ' (worked out from its mass)' : ' (not known, assumed)'}`,
      );
      add(
        'Mass',
        g.wrong
          ? `measured as ${n3(g.told)} × the Earth, but nothing is that dense. A planet of its size has about ${n3(g.m)}`
          : `${limit[x.known.m] || ''}${n3(g.told)} × the Earth${s.made || x.known.m ? '' : x.known.r ? ' (worked out from its size)' : ' (not known, assumed)'}`,
      );
      add('A year there', x.known.orbit ? (x.least & 1 ? limit.least : '') + span(x.days) : 'not known');
      add('Distance from its star', x.known.orbit ? (x.least & 2 ? limit.least : '') + way(x.a * AU) : 'not known');
      if (x.e > 0.15) add('Its orbit', `stretched: from ${way(x.a * (1 - x.e) * AU)} to ${way(x.a * (1 + x.e) * AU)}`);
      if (!s.star_.dead && x.known.orbit) add('Light', g.light < 0.001 ? 'almost none' : `${n3(g.light)} × what the Earth gets`);
      if (x.glows)
        add(
          'Temperature',
          x.heat
            ? `${n3(Math.round(x.heat - 273))} °C, ${x.heat > 600 ? 'still hot from its birth' : 'most of it left from its birth'}`
            : 'not in the catalogue. Planets that can be photographed mostly still glow from their birth',
        );
      else if (!s.star_.dead) add('Temperature without air', !x.known.orbit ? 'not known' : `${n3(Math.round(g.teq - 273))} °C`);
      if (g.locked && x.known.orbit) add('Day and night', 'one side probably always faces the star');
      if (x.long > 1)
        add(
          'Shape',
          x.far
            ? `the pull of its star makes it about ${Math.round((x.long - 1) * 100)} percent longer than high`
            : 'probably drawn long by the pull of its star. Nobody knows how far, since its size or mass is not well known',
        );
      if (x.year) add('Found', `${x.year}, ${x.who}`);
      if (x.how) add('How', HOW[x.how]);
      if (x.doubt) add('Doubt', x.note.doubt || 'some astronomers question whether it is a planet');
      return out;
    }
    let order = 60;
    for (const [k, v] of Object.entries(KINDS)) U.items.kind('world-' + k, v[0], order++);

    // which planets there are of each kind, most notable first; worked out when a list is opened
    let lists = null;
    function sorted() {
      if (lists) return lists;
      lists = {};
      for (const s of systems) s.planets.forEach((_, i) => (lists[item(s, i).kind] ??= []).push(item(s, i)));
      for (const l of Object.values(lists)) l.sort((a, b) => b.rank - a.rank);
      return lists;
    }
    // how many there are of each kind: worked out in small steps while nothing waits for it
    warmNoise();
    const step = (i = 0) => {
      const end = Math.min(systems.length, i + 250);
      for (; i < end; i++)
        for (const w of open(systems[i]).worlds) count['world-' + w.g.kind] = (count['world-' + w.g.kind] || 0) + 1;
      if (i < systems.length) setTimeout(step, 30, i);
      else {
        U.items.changed?.();
        for (const s of systems) s.mild = s.worlds.some(w => w.g.kind === 'mild');
        U.addLayer(marks(systems));
      }
    };
    setTimeout(step, 400);
    const flat = systems.flatMap(s => s.planets.map((_, i) => [s, i]));
    U.items.source({
      find(id) {
        if (items.has(id)) return items.get(id);
        const h = byId.get(id);
        return h ? item(h[0], h[1]) : null;
      },
      get kinds() {
        return count;
      },
      list: (kind, from, n) => (sorted()[kind] || []).slice(from, from + n),
      named: {
        n: flat.length,
        of(j) {
          const [s, i] = flat[j],
            p = s.planets[i],
            name = nameOf(s.name, p[0]),
            letter = p[0].match(/ \S+$|\.\d+$/)?.[0] || ''; // what follows the name of the star: " b" or ".01"
          return [name, ...(p[1] || []), ...s.also.map(a => a + letter)];
        },
        rank: j => data.notes?.[nameOf(flat[j][0].name, flat[j][0].planets[flat[j][1]][0])]?.rank || 22,
        item: j => item(...flat[j]),
      },
    });

    /* ---- systems that are open around us ---- */
    const LIVE = 2,
      live = []; // [{ s, group, … }]
    const SPOTS = 12,
      pointMaterial = new THREE.ShaderMaterial({
        uniforms: { ...U.u },
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          ${COMMON}${LAMP} attribute vec4 a; varying vec3 c;
          void main(){ vec2 l = lamp(a.w); l.y *= steady(length(position) / 3.0857e13); c = a.rgb * l.y; gl_PointSize = l.x; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); if (l.y <= 0.) gl_Position = vec4(2., 2., 2., 1.);
          #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          ${SPOT} varying vec3 c; void main(){
          #include <logdepthbuf_fragment>
          gl_FragColor = vec4(c * spot(gl_PointCoord), 1.); }`,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      });
    /** A very faint band where water could be liquid. Only for the system that has been chosen. */
    const band = new THREE.Mesh(
      new THREE.RingGeometry(1, 2, 160, 1),
      new THREE.ShaderMaterial({
        uniforms: {
          rel: { value: new THREE.Vector3() },
          P: { value: new THREE.Vector3() },
          Q: { value: new THREE.Vector3() },
          edge: { value: new THREE.Vector2(1, 2) },
          light: { value: 0 },
        },
        vertexShader: `#include <common>
          #include <logdepthbuf_pars_vertex>
          uniform vec3 rel, P, Q; uniform vec2 edge; varying float k; varying vec3 v;
          void main(){ float r = length(position.xy); k = r - 1.; vec2 u = position.xy / r * mix(edge.x, edge.y, k); v = rel + P * u.x + Q * u.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.);
          #include <logdepthbuf_vertex>
          }`,
        fragmentShader: `#include <common>
          #include <logdepthbuf_pars_fragment>
          uniform float light; uniform vec2 edge; uniform vec3 P, Q; varying float k; varying vec3 v;
          void main(){
            #include <logdepthbuf_fragment>
            float soft = smoothstep(0., .35, k) * smoothstep(1., .55, k), flat_ = abs(dot(normalize(v), normalize(cross(P, Q))));
            gl_FragColor = vec4(vec3(.16, .5, .3) * light * soft * (.35 + .65 * flat_) * smoothstep(0., .25, length(v) / edge.x), 1.); }`,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        side: THREE.DoubleSide,
      }),
    );
    band.frustumCulled = false;
    band.visible = false;
    band.renderOrder = 1;
    near.add(band);

    const tmp = [0, 0, 0],
      base = place(null, [0, 0, 0]);
    /** Makes what can be seen of a system. */
    function wakeUp(s) {
      open(s);
      couple(s);
      const group = new THREE.Group(),
        geo = new THREE.BufferGeometry(),
        n = Math.min(SPOTS, s.worlds.length),
        posA = new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3),
        lookA = new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4),
        L = {
          s,
          group,
          light: {
            id: s.id,
            place: place(s.anchor),
            colour: heat(s.star_.teff),
            lum: s.star_.lum,
            r: s.star_.r * SUN_KM,
            teff: s.star_.teff,
          },
          list: s.worlds.map(x => ({
            x,
            item: x.item || make(s, x),
            rel: [0, 0, 0],
            far: 1e24,
            tint: rgb(TINT[x.g.type]),
            line: orbitLine(
              U,
              rgb(TINT[x.g.type]).map(v => 0.35 * v + 0.3),
            ),
            body: null,
          })),
          points: new THREE.Points(geo, pointMaterial),
          sun: null,
        };
      geo.setAttribute('position', posA.setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('a', lookA.setUsage(THREE.DynamicDrawUsage));
      L.points.frustumCulled = false;
      L.points.renderOrder = 3;
      group.add(L.points, ...L.list.map(b => b.line.mesh));
      if (s.pair_) {
        const b = s.pair_;
        L.second = starBody(U, { id: b.item.id, r: b.r, teff: b.teff, seed: b.name, kind: b.r < 30000 ? 'white' : 'star' });
        L.light2 = {
          id: b.item.id,
          place: b.item.at(U.days()),
          colour: heat(b.teff),
          lum: (b.r / SUN_KM) ** 2 * (b.teff / 5772) ** 4,
          r: b.r,
          teff: b.teff,
        };
        group.add(L.second.group);
      }
      const disc = DISCS[s.name];
      if (disc) {
        const x = s.worlds[0],
          v = a => new THREE.Vector3(...a),
          P = unit(x.P),
          axis = unit(cross(x.P, x.Q));
        L.disc = wideDisc(U, {
          inner: disc[0] * AU,
          outer: disc[1] * AU,
          axis: v(axis),
          a1: v(P),
          a2: v(cross(axis, P)),
          kelvin: disc[3],
          id: s.name,
        });
        L.discLight = disc[2];
        group.add(L.disc.mesh);
      }
      near.add(group);
      live.push(L);
      return L;
    }
    function sleep(L) {
      near.remove(L.group);
      live.splice(live.indexOf(L), 1);
      L.points.geometry.dispose();
      L.second?.dispose?.();
      L.disc?.dispose();
      for (const b of L.list) {
        b.line.dispose();
        b.body?.dispose?.();
      }
    }
    /**
     * How far from its star a system is still worth drawing, in parsecs. At its outermost planet it always is: it fades over the last third
     * of the way, and without it there would be nothing at all to see there.
     */
    const reach = s => {
      let a = 1,
        far = 0;
      for (const p of s.planets) {
        const way = wayOf(s, p) || 1;
        a = Math.max(a, way);
        far = Math.max(far, way * (1 + (p[4] || 0)));
      }
      return (Math.max(far * 1.6, Math.min(12000, Math.max(400, a * 60))) * AU) / PC;
    };
    for (const s of systems) s.reach = reach(s);

    const made = new Map(); // star id -> system, or null when none is made up for it
    let look = 0;
    function choose() {
      const c = U.cam.at,
        x = c.a.at[0] + c.p[0] / PC,
        y = c.a.at[1] + c.p[1] / PC,
        z = c.a.at[2] + c.p[2] / PC,
        want = [];
      const test = s => {
        const at = s.anchor?.at || s.at,
          dx = at[0] - x,
          dy = at[1] - y,
          dz = at[2] - z,
          q = dx * dx + dy * dy + dz * dz;
        if (q < s.reach * s.reach && !want.some(w => w[1] === s)) want.push([q / (s.reach * s.reach), s]);
      };
      // the part for stars may have put a star a little elsewhere than this catalogue does: its place counts
      for (const s of [byStar.get(c.a.id), byStar.get(U.sun?.id), U.chosen?.system, U.target?.system]) if (s) test(open(s));
      for (const s of systems) test(s);
      // the star we are at, when nobody has found planets there
      const sun = U.sun;
      if (sun && sun.id !== 'sun' && !byStar.has(sun.id) && !want.length) {
        if (!made.has(sun.id)) {
          const star = U.items.find(sun.id),
            row = star && star.kind === 'star' && !star.parent ? imagine(star, sun) : null,
            s = row && Object.assign(read(row, -1, {}), { made: row.made });
          made.set(sun.id, s);
          if (s) {
            s.reach = reach(s);
            s.planets.forEach((p, i) => byId.set(idOf(s.name + p[0]), [s, i]));
          }
        }
        const s = made.get(sun.id);
        if (s) {
          const km = length(U.rel(sun.place, tmp)) / PC;
          if (km < s.reach) want.push([(km / s.reach) ** 2, s]);
        }
      }
      want.sort((a, b) => a[0] - b[0]);
      const keep = want.slice(0, LIVE).map(w => w[1]);
      for (const L of [...live]) if (!keep.includes(L.s)) sleep(L);
      for (const s of keep) if (!live.some(L => L.s === s)) wakeUp(s);
    }

    /** How bright a planet looks, as astronomers count it. Everything in AU and in suns. */
    const shine = (r, a, far, lum, phase) => {
      const f = (lum * 0.3 * phase * (r / AU) ** 2) / (a * a * far * far);
      return -26.74 - 2.5 * Math.log10(Math.max(f, 1e-30));
    };
    const best = { km: 1e24, item: null };

    return {
      near,
      systems,
      open,
      item,
      live,
      update(f) {
        // whoever has just arrived must not wait for the next look around
        const there = U.chosen?.system;
        if (look-- <= 0 || (there && !live.some(L => L.s === there))) {
          look = 8;
          choose();
        }
        best.km = 1e24;
        best.item = null;
        band.visible = false;
        const orbits = U.show.orbits !== false;
        for (const L of live) {
          const s = L.s,
            sun = s.star_;
          base.a = s.anchor;
          U.rel(base, tmp); // from the camera to the star
          const sx = tmp[0],
            sy = tmp[1],
            sz = tmp[2],
            off = Math.hypot(sx, sy, sz) / PC / s.reach,
            fade = Math.min(1, Math.max(0, (1 - off) * 3)),
            pos = L.points.geometry.attributes.position,
            lk = L.points.geometry.attributes.a;
          if (L.second) {
            const b = s.pair_;
            L.light2.place = b.item.at(f.d);
            L.second.update(f, L.light2.place);
          }
          L.disc?.set(tmp, L.discLight * fade);
          const close = L.list.reduce((m, b) => Math.min(m, (b.far || 1e30) / (b.x.r * Math.max(1, (b.x.wide || 1) / 3))), 1e30);
          L.calm = 0.12 + 0.88 * Math.min(1, Math.max(0, (close - 12) / 150));
          L.list.forEach((b, i) => {
            const x = b.x,
              pl = b.item.at(f.d);
            U.rel(pl, b.rel);
            const far = (b.far = length(b.rel)),
              km = far - x.r,
              size = (x.r / Math.max(far, x.r)) * f.px, // radius in pixels
              all = size * (x.wide > 9 ? x.wide / 3 : 1),
              chosen = U.chosen === b.item || U.target === b.item;
            if (km < best.km && (chosen || km < x.r * 3000)) {
              best.km = Math.max(km, x.r * 1e-5);
              best.item = b.item;
            }
            // the ball
            if ((all > 0.6 || (chosen && all > 0.02)) && !b.body) {
              b.body = worldBody(U, {
                id: b.item.id,
                r: x.r,
                type: x.g.type,
                teq: x.g.teq,
                seed: x.name,
                g: x.g,
                long: x.long,
                note: x.note,
                pole: unit(cross(x.P, x.Q)),
                days: x.days,
                star: L.light,
              });
              L.group.add(b.body.group);
              U.wake();
            }
            if (b.body) {
              b.body.group.visible = all > 0.45;
              if (b.body.group.visible) b.body.update(f, pl, L.light, L.light2);
            }
            // the point of light, until the ball takes over
            if (i < SPOTS) {
              const ax = length(pl.p) / AU,
                toSun =
                  (-(b.rel[0] * (sx - b.rel[0]) + b.rel[1] * (sy - b.rel[1]) + b.rel[2] * (sz - b.rel[2])) / (far * ax * AU) +
                    1) /
                  2,
                glow = x.g.type === 'young' || x.g.type === 'hot' ? 0.12 : 0,
                m = shine(x.r, ax, far / AU, sun.lum + glow * 0.02, 0.06 + 0.94 * toSun),
                off2 = (b.body?.ready ? Math.max(0, 1 - Math.max(0, size - 0.8) / 2.2) : 1) * fade;
              pos.setXYZ(i, b.rel[0], b.rel[1], b.rel[2]);
              lk.setXYZW(i, b.tint[0], b.tint[1], b.tint[2], off2 > 0.01 ? Math.max(-6, m) - 2.5 * Math.log10(off2) : 99);
            }
            // its orbit
            const span_ = ((x.a * AU) / Math.max(1, Math.hypot(sx, sy, sz))) * f.px,
              // beside a planet its own line and those behind it would only cut through the picture
              light = orbits ? (chosen ? 0.5 : 0.24) * L.calm * Math.min(1, Math.max(0, (span_ - 6) / 20)) * fade : 0;
            b.line.set(b.rel, x.P, x.Q, x.E, light);
          });
          pos.needsUpdate = lk.needsUpdate = true;
          // where water could be liquid
          const c = U.chosen;
          if (s.zone && c && (c.id === s.id || c.system === s) && orbits) {
            const x = s.worlds[0],
              u = band.material.uniforms,
              P = unit(x.P),
              Q = unit(x.Q);
            band.visible = true;
            u.rel.value.set(sx, sy, sz);
            u.P.value.set(...P);
            u.Q.value.set(...Q);
            u.edge.value.set(s.zone[0] * AU, s.zone[1] * AU);
            u.light.value = 0.015 * fade;
          }
        }
      },
      room: () => best,
      labels(f, add) {
        for (const L of live)
          for (const b of L.list) {
            const wide = ((b.x.a * AU) / b.far) * f.px;
            if (wide < 14 && U.chosen !== b.item) continue; // too close to its star in the picture
            add(b.item, (L.s.made ? 26 : 46) + Math.min(40, b.item.rank * 0.5) * Math.min(1, wide / 80), b.rel);
          }
      },
      pick(dir, angle) {
        let hit = null;
        for (const L of live)
          for (const b of L.list) {
            const c = (b.rel[0] * dir[0] + b.rel[1] * dir[1] + b.rel[2] * dir[2]) / b.far,
              off = Math.max(0, Math.acos(Math.min(1, c)) - Math.asin(Math.min(1, b.x.r / b.far)));
            if (off < angle && (!hit || off < hit.off || (off === hit.off && b.far - b.x.r < hit.km)))
              hit = { item: b.item, off, km: b.far - b.x.r };
          }
        return hit;
      },
    };
  },
};
