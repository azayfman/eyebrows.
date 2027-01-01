// Black holes: those of dead stars, the giants in the middle of galaxies, quasars, and pairs that were heard as they merged.
// All are items; only the ones that are close have a body, a disc, jets and the stars around them.
import { COMMON, LAMP, SPOT, dice, heat } from '../glsl.js';
import { AU, CENTRE, PC, length, place, say } from '../space.js';
import { holeBody, horizon } from '../look/hole.js';
import { jets, stream, wideDisc } from '../look/whirl.js';
import { warmNoise } from '../look/noise-block.js';
import { orbitLine } from '../look/orbit.js';
import { the } from '../hud/words.js';
import { starBody } from '../look/star.js';
import { axes, kepler } from './worlds.js';

const SUN_KM = 695700,
  KINDS = {
    star: ['hole', 'Black holes of dead stars', 50],
    maybe: ['hole-maybe', 'Probable black holes', 54],
    galaxy: ['hole-giant', 'Giant black holes', 51],
    quasar: ['quasar', 'Quasars', 52],
    merger: ['merger', 'Black holes that merged', 53],
  },
  // what each sort of surroundings looks like. outer: edge of the disc in the bent picture, in horizons
  LOOK = {
    bright: { inner: 3, outer: 26, light: 1.3, rough: 1, solid: 0.9, wide: 1 },
    dim: { inner: 3, outer: 24, light: 0.6, rough: 1.25, solid: 0.55, wide: 0.4 },
    thick: { inner: 1.6, outer: 20, light: 1, rough: 1, solid: 0.12, thick: true, wide: 0 },
  },
  // how far away one still names a hole, in parsecs, for the sorts
  NAMED = { star: 900, maybe: 60, galaxy: 4000, quasar: 2.5e9, merger: 3e7 },
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = v => {
    const n = length(v) || 1;
    return v.map(x => x / n);
  },
  soft = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  /** A number that people can read: 21.2, 4.3 million, 66 billion. */
  many = v => {
    for (const [n, w] of [
      [1e12, 'trillion'],
      [1e9, 'billion'],
      [1e6, 'million'],
    ])
      if (v >= n) return `${+(v / n).toPrecision(3)} ${w}`;
    return v >= 1000 ? Math.round(+v.toPrecision(3)).toLocaleString('en-US') : `${+v.toPrecision(3)}`;
  },
  span = days =>
    days < 0.1
      ? `${+(days * 1440).toPrecision(3)} minutes`
      : days < 2
        ? `${+(days * 24).toPrecision(3)} hours`
        : days < 700
          ? `${+days.toPrecision(3)} days`
          : `${+(days / 365.25).toPrecision(3)} years`;

/** The black hole of our own galaxy. Mass: GRAVITY collaboration 2022. Each universe works with a copy, or a closed one would stay in memory. */
const OURS = Object.freeze({
  id: 'SgrA*',
  name: 'Sagittarius A*',
  also: ['Sgr A*', 'Sagittarius A', 'The black hole of the Milky Way', 'Milky Way centre'],
  sort: 'galaxy',
  at: CENTRE,
  m: 4.297e6,
  i: 30,
  disc: 'thick',
  kelvin: 4300,
  rank: 97,
  text: 'The black hole in the middle of the Milky Way, as heavy as four million suns. Stars race around it; following them for thirty years proved what it is and won a Nobel Prize in 2020. In 2022 there was a first picture of its shadow, a dark spot in a ring of glowing gas.',
  links: [['Event Horizon Telescope', 'https://eventhorizontelescope.org/']],
});

export default {
  id: 'blackholes',
  name: 'Black holes',
  async make(U) {
    const { THREE } = U,
      near = new THREE.Group(),
      data = await U.load('core/worlds-holes.json.gz?v=4', 'json'),
      holes = [];
    let whole = false; // all layers are there
    U.on('complete', () => (whole = true));
    warmNoise();

    const live = [], // open ones, closest first
      tmpR = [0, 0, 0];

    /* ---- where they are ---- */
    /** The anchor of a hole: the one of its galaxy or of the star beside it, so that they fit together. */
    function home(h) {
      if (h.home) return h.home;
      if (h.up) return home(h.up);
      const other = /\*$/.test(h.id) && h !== ours ? h.id.slice(0, -1) : h.in || h.mate?.id;
      // a quasar keeps its plain id, under which the part for galaxies draws it from far away
      if (!other) return (h.home = U.anchor(h === ours ? 'sgra' : h.sort === 'quasar' ? h.id : 'hole:' + h.id, h.at));
      const there = U.items.find(other),
        a = (there && there.at(U.days())?.a) || null;
      if (a && a.id !== 'sol') {
        if (h.mate?.id) h.guest = true; // the star is drawn by the part for stars
        return (h.home = h.off
          ? U.anchor(
              'hole:' + h.id,
              a.at.map((v, i) => v + h.off[i]),
            )
          : a);
      }
      if (whole) return (h.home = U.anchor(other, h.at));
      return (h.wait ??= { id: 'hole:' + h.id, at: h.at });
    }
    /** Vector from one of a pair to the other, on their orbit. */
    function swing(o, d, out) {
      if (o.d !== d) {
        const E = (o.E = kepler(o.M0 + o.n * d, o.e)),
          c = Math.cos(E) - o.e,
          s = Math.sin(E);
        for (let k = 0; k < 3; k++) o.v[k] = o.P[k] * c + o.Q[k] * s;
        o.d = d;
      }
      if (out) for (let k = 0; k < 3; k++) out[k] = o.v[k];
      return o.v;
    }
    const orbit = (sight, a, e, i, w, node, days, M0) => ({
      ...axes(sight, a * AU, e, i, w, node),
      a,
      e,
      n: (2 * Math.PI) / days,
      days,
      M0,
      v: [0, 0, 0],
      E: 0,
    });

    function add(h) {
      const rnd = dice('hole ' + h.id),
        sight = unit(h.at),
        pl = place(null, [0, 0, 0]),
        L = LOOK[h.disc];
      h.r = horizon(h.m);
      h.sight = sight;
      const inc = h.i ?? Math.acos(1 - 2 * rnd()) * (180 / Math.PI),
        node = h.id === 'M87*' ? 198 : rnd() * 360,
        ax = axes(sight, 1, 0, inc, 0, node);
      let axis = unit(cross(ax.P, ax.Q));
      if (h.id === 'M87*' && dot(axis, sight) > 0) axis = axis.map(v => -v); // the bright jet comes towards us
      h.axis = axis;
      h.side = [unit(ax.P), unit(cross(axis, unit(ax.P)))];
      if (h.mate && h.P) {
        const a = Math.cbrt((h.m + h.mate.m) * (h.P / 365.25) ** 2);
        h.orb = orbit(sight, a, h.e || 0, inc, rnd() * 360, node, h.P, rnd() * 6.283);
      }
      if (h.up) h.orb = orbit(sight, h.a, h.e || 0, 60, rnd() * 360, rnd() * 360, h.P, rnd() * 6.283);
      if (L) {
        const k = h.kelvin || 6000;
        h.looks = { ...L, kelvin: L.thick ? k * 0.77 : k };
        // the gas reaches far out, but not further than the star beside it lets it
        const edge = h.orb && !h.up ? h.orb.a * AU * (1 - h.orb.e) * 0.3 : h.m > 1e4 ? Math.min(h.r * 1400, 4e14) : h.r * 2e4;
        if (L.wide) h.wide = { inner: h.r * L.outer * 0.42, outer: Math.max(edge, h.r * L.outer * 3), light: L.wide };
        if (h.jet) h.beam = { start: h.r * 5, end: h.m > 1e4 ? Math.min(h.r * 5e4, 3e14) : (h.orb?.a || 0.2) * AU * 2.6 };
      }
      const view = h.r * (L ? (L.thick ? 30 : 46) : 17);
      h.item = {
        id: h.id,
        name: h.name,
        also: h.also || [],
        kind: KINDS[h.sort][0],
        rank: h.rank,
        // what one sees is the shadow, 2.6 times as wide as the edge itself, or the bright gas around it;
        // close by only the edge counts, so that one can fall in
        get r() {
          const near = live.some(L => L.h === h) ? length(U.rel(h.item.at(U.days()), tmpR)) / h.r : 1e9;
          return h.r * (1 + (L ? 6 : 1.6) * soft(3, L ? 24 : 12, near));
        },
        edge: h.r,
        view,
        colour: L ? '#ffc58a' : '#b9b3cc',
        parent: h.up?.id,
        at(d) {
          pl.a = home(h);
          if (h.orb && (h.up || h.guest)) {
            const v = swing(h.orb, d),
              s = h.up ? 1 : -1;
            for (let k = 0; k < 3; k++) pl.p[k] = v[k] * s;
          }
          return pl;
        },
        from: () => best(h),
        get up() {
          return L && !(h === ours || h.id === 'M87*') ? h.axis : [0, 0, 1];
        },
        text: h.text || words(h),
        made: [
          h.guess,
          h.sort === 'merger' &&
            `Only roughly known where: the most likely spot in a patch of sky ${h.area ? `${many(h.area)} square degrees wide` : 'that is large'}, and the distance is uncertain too.`,
          L
            ? 'The gas is generated; how light bends around the hole is worked out.'
            : 'Nothing glows here. How light bends around the hole is worked out.',
        ]
          .filter(Boolean)
          .join(' '),
        links: h.links || [],
        facts: () => facts(h),
        hole: h,
      };
      holes.push(h);
      if (h.mate && h.orb) {
        const m = h.mate,
          mp = place(null, [0, 0, 0]);
        h.mateItem = {
          id: h.id + '/B',
          name: m.name,
          kind: 'star',
          rank: Math.round(h.rank * 0.45),
          parent: h.id,
          r: m.r * SUN_KM,
          teff: m.teff,
          at(d) {
            mp.a = home(h);
            swing(h.orb, d, mp.p);
            return mp;
          },
          view: m.r * SUN_KM * 6,
          colour: '#' + new THREE.Color(...heat(m.teff)).getHexString(),
          text: `The star beside the black hole ${h.name}. They circle each other once in ${span(h.P)}.`,
          facts: () => [
            ['Size', `${many(m.r)} × the Sun`],
            ['Mass', `${many(m.m)} × the Sun`],
            ['Temperature', `${many(m.teff - 273)} °C`],
          ],
        };
      }
      if (h.pair)
        add({
          ...h.pair,
          id: h.id + ' B',
          name: h.name + ' B',
          at: h.at,
          up: h,
          sort: h.sort,
          rank: h.rank - 30,
          disc: 'no',
          text: `The smaller of the two black holes of ${h.name}. It goes round the large one once in ${span(h.pair.P)}.`,
          guess: 'That there are two is not certain, and where it is on its orbit is made up.',
        });
      return h;
    }
    /** The best side to look from: just above the disc; or with the bright band of the Milky Way behind, bent around the hole. */
    function best(h) {
      if (h === ours || h.id === 'M87*') return h.sight.map((v, i) => -v + h.side[0][i] * 0.12);
      const back = unit(CENTRE.map((v, i) => (h.at[i] - v) / PC + 1e-9 * i));
      if (!LOOK[h.disc]) return back;
      const k = dot(back, h.axis),
        flat = unit(back.map((v, i) => v - h.axis[i] * k));
      return flat.map((v, i) => v + h.axis[i] * 0.17);
    }
    function words(h) {
      const g = h.name.replace(/\*$/, '');
      if (h.sort === 'merger') {
        // nobody knows where the heaviest neutron stars end and the lightest black holes begin
        const two = [h.m1, h.m2].map(m => (m < 2.2 ? 'a neutron star' : m < 5 ? 'something' : 'a black hole')),
          riddle = two.includes('something') ? ', either the heaviest neutron star or the lightest black hole,' : '',
          pair =
            two[0] === two[1]
              ? `two ${two[0].slice(2)}s of ${many(h.m1)} and ${many(h.m2)} suns`
              : two[0] === 'something'
                ? `something of ${many(h.m1)} suns${riddle} and ${two[1]} of ${many(h.m2)} suns`
                : `${two[0]} of ${many(h.m1)} suns and ${two[1]} of ${many(h.m2)} suns${riddle}`;
        return `On ${h.when} the Earth trembled by less than the width of an atom’s core: ${pair} had merged far away. What is left weighs ${many(h.m)} suns.`;
      }
      if (h.sort === 'galaxy')
        return `The giant black hole in the middle of ${the(g)}. Its mass was measured by what moves around it.`;
      return `It flared up in X-rays the way black holes do when gas from a star beside them falls in. Most of the time it is too faint to be noticed.${h.sort === 'star' ? ' The star races around something so heavy that it can only be a black hole.' : ''}`;
    }
    const HOW = {
      star: 'by the stars that move around it',
      mate: 'by the star beside it, which it swings around',
      gas: 'by the gas that moves around it',
      maser: 'by clouds of water vapour around it that shine in radio waves',
      reverb: 'by echoes of its light in the gas around it',
      CO: 'by cold gas that moves around it',
    };
    function facts(h) {
      const out = [],
        a = (k, v) => v && out.push([k, v]);
      a('Distance from the Sun', say(length(h.at) * PC, 3));
      a('Mass', `${{ least: 'at least ', most: 'at most ' }[h.limit] || ''}${many(h.m)} × the Sun`);
      a('Weighed', HOW[h.how] || (/^ga|gas/.test(h.how || '') ? HOW.gas : h.how && HOW.star));
      a('Its edge', `about ${say(h.r * 2, 2)} across; nothing comes back from inside`);
      if (h.mate) a('Beside it', `a star of ${many(h.mate.m)} suns, once round in ${span(h.P)}`);
      if (h.sort === 'merger') {
        a('Heard on', h.when);
        a('Before', `${many(h.m1)} and ${many(h.m2)} suns`);
        const lost = h.m1 + h.m2 - h.m;
        if (lost > 0.2 && h.m1 > 3) a('Turned into waves', `about ${many(lost)} suns in a moment`);
      }
      if (h.spin) a('It turns', `at ${Math.round(h.spin * 100)} percent of the most that is possible`);
      if (h.z) a('Light on its way', `everything has grown ${many(1 + h.z)} times larger since it left`);
      return out;
    }
    for (const [id, name, order] of Object.values(KINDS)) U.items.kind(id, name, order);
    const ours = { ...OURS };
    add(ours);
    for (const h of data.holes) add(h);
    U.items.add(holes.map(h => h.item));
    // a star that the catalogue of stars has is not added again
    const mates = () => {
      for (const h of holes) if (h.mateItem) home(h);
      U.items.add(holes.filter(h => h.mateItem && !h.guest).map(h => h.mateItem));
    };
    U.on('complete', mates);

    /* ---- the stars around Sagittarius A* ---- */
    const KEEP = 0.6, // parsecs
      close = data.stars.map(([name, a, e, i, node, w, close, years, type, k]) => {
        const old = type === 'l',
          teff = old ? 4300 : 25000 - (k - 14) * 2200,
          r = (old ? 15 : 7.5) * 10 ** (-0.2 * (k - 14)),
          o = orbit(ours.sight, (a * length(CENTRE)) | 0, e, i, w - 180, node, years * 365.25, 0),
          pl = place(null, [0, 0, 0]);
        o.M0 = -o.n * (close - 2000) * 365.25;
        const s = { name, o, r: r * SUN_KM, teff, lum: r * r * (teff / 5772) ** 4, tint: heat(teff), rel: [0, 0, 0], far: 1e30 };
        s.item = {
          id: 'sgra:' + name,
          name,
          also: name === 'S2' ? ['S0-2', 'Star S2'] : ['Star ' + name],
          kind: 'star',
          rank: name === 'S2' ? 56 : 16,
          parent: 'SgrA*',
          r: s.r,
          teff,
          view: s.r * 6,
          colour: '#' + new THREE.Color(...s.tint).getHexString(),
          at(d) {
            pl.a = home(ours);
            swing(o, d, pl.p);
            return pl;
          },
          text:
            name === 'S2'
              ? 'A star that dives past the black hole of our galaxy once in 16 years, at up to 7,700 km a second. In 2018 it showed that Einstein was right: its light came out redder from so close to the hole.'
              : `A star that circles the black hole of our galaxy once in ${span(years * 365.25)}.`,
          facts: () => [
            ['Closest to the hole', say(o.a * (1 - e) * AU)],
            ['Farthest from it', say(o.a * (1 + e) * AU)],
            ['Once round takes', span(years * 365.25)],
          ],
          made: 'Its orbit is measured. Its size is worked out from its light.',
        };
        return s;
      });
    U.items.add(close.map(s => s.item));

    /* ---- points of light: stars beside the holes, and glowing gas that is too far away to have a shape ---- */
    const SPOTS = 96,
      geo = new THREE.BufferGeometry(),
      pos = new THREE.Float32BufferAttribute(new Float32Array(SPOTS * 3), 3).setUsage(THREE.DynamicDrawUsage),
      look = new THREE.Float32BufferAttribute(new Float32Array(SPOTS * 4), 4).setUsage(THREE.DynamicDrawUsage),
      points = new THREE.Points(
        geo,
        new THREE.ShaderMaterial({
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
        }),
      );
    geo.setAttribute('position', pos);
    geo.setAttribute('a', look);
    points.frustumCulled = false;
    points.renderOrder = 6;
    near.add(points);
    let spots = 0;
    /** rel: km from the camera. m: magnitude. */
    function spot(rel, tint, m) {
      if (spots >= SPOTS || !(m < 16)) return;
      const n = length(rel),
        k = n > 3e14 ? 3e14 / n : 1;
      pos.setXYZ(spots, rel[0] * k, rel[1] * k, rel[2] * k);
      look.setXYZW(spots++, tint[0], tint[1], tint[2], Math.max(-9, m));
    }
    const magnitude = (lum, km) => 4.74 - 2.5 * Math.log10(lum) + 5 * Math.log10(Math.max(km, 1) / PC / 10),
      shine = (r, km) => -26.74 - 5 * Math.log10(r / km);

    /* ---- what is close ---- */
    const reach = h => (h.m > 1e4 ? (h.wide ? 60 : 12) : 4); // parsecs
    function wakeUp(h) {
      const L = { h, item: h.item, group: new THREE.Group(), rel: [0, 0, 0], km: 1e30, ready: false },
        a = v => new THREE.Vector3(...v);
      L.body = holeBody(U, { id: h.id, suns: h.m, axis: h.axis, disc: h.looks });
      L.group.add(L.body.group);
      L.body.compile().then(() => {
        L.ready = true;
        U.wake();
      });
      const dir = { axis: a(h.axis), a1: a(h.side[0]), a2: a(h.side[1]), id: h.id };
      if (h.wide) L.group.add((L.wide = wideDisc(U, { ...h.wide, ...dir, kelvin: h.looks.kelvin * 0.62 })).mesh);
      if (h.beam)
        L.group.add(
          (L.beam = jets(U, {
            ...h.beam,
            ...dir,
            wide: h.m > 1e4 ? 0.4 : 0.24,
            colour: h.m > 1e4 ? [0.55, 0.68, 1] : [0.45, 0.6, 1],
          })).mesh,
        );
      if (h.mateItem && !h.guest) {
        L.mate = starBody(U, {
          id: h.mateItem.id,
          r: h.mateItem.r,
          teff: h.mate.teff,
          seed: h.mate.name,
          kind: h.mate.r > 4 ? 'giant' : 'star',
        });
        L.group.add(L.mate.group);
      }
      if (h.wide && h.orb && !h.up && h.orb.a < 3) {
        L.flow = stream(U, { outer: h.wide.outer, starR: h.mate.r * SUN_KM, kelvin: Math.min(9000, h.mate.teff), id: h.id });
        L.group.add(L.flow.mesh);
      }
      if (h === ours) {
        L.lines = close.map(s => {
          const l = orbitLine(U, s.teff > 9000 ? [0.4, 0.5, 0.72] : [0.7, 0.5, 0.32]);
          L.group.add(l.mesh);
          return l;
        });
        L.stars = new Map();
      }
      near.add(L.group);
      live.push(L);
    }
    function sleep(L) {
      near.remove(L.group);
      live.splice(live.indexOf(L), 1);
      for (const x of [L.body, L.wide, L.beam, L.mate, L.flow, ...(L.lines || []), ...(L.stars?.values() || [])]) x?.dispose?.();
    }

    // whoever chooses a hole probably flies there: its shader is made before that
    const ready = new Set();
    U.on('choose', x => {
      const h = x?.hole,
        kind = h?.looks?.thick ? 'thick' : 'thin';
      if (!h || ready.has(kind) || live.length) return;
      ready.add(kind);
      const b = holeBody(U, { id: h.id, suns: h.m, axis: h.axis, disc: h.looks });
      b.compile().then(() => b.dispose());
    });

    const named = [], // [hole, weight]: what may get a name at the moment
      stars = [], // holes with a star that nobody else draws, near enough to see it
      tmp = [0, 0, 0],
      tmp2 = [0, 0, 0];
    let tick = 0;
    function survey() {
      const c = U.cam.at,
        x = c.a.at[0] + c.p[0] / PC,
        y = c.a.at[1] + c.p[1] / PC,
        z = c.a.at[2] + c.p[2] / PC,
        want = [];
      named.length = stars.length = 0;
      for (const h of holes) {
        const at = home(h).at,
          dx = at[0] - x,
          dy = at[1] - y,
          dz = at[2] - z,
          pc = (h.pc = Math.sqrt(dx * dx + dy * dy + dz * dz)),
          k = pc / reach(h);
        if (k < 1) want.push([h.up ? k * 0.5 + 1e-9 : k, h]);
        const far = NAMED[h.sort] * 1.09 ** (h.rank - 55);
        if (pc < far) named.push([h, h.rank * (1 - 0.5 * (pc / far))]);
        if (h.mateItem && !h.guest && pc < 1500) stars.push(h);
      }
      want.sort((a, b) => a[0] - b[0]);
      const keep = want.slice(0, 2).map(w => w[1]);
      for (const L of [...live]) if (!keep.includes(L.h) && fall?.L !== L) sleep(L);
      for (const h of keep) if (!live.some(L => L.h === h)) wakeUp(h);
      named.sort((a, b) => b[1] - a[1]);
      named.length = Math.min(named.length, 40);
      stars.sort((a, b) => a.pc - b.pc);
      stars.length = Math.min(stars.length, 40);
    }

    /* ---- over the edge ---- */
    // Whoever crosses the edge sees the whole universe shrink to a bright spot behind, and is set down outside again.
    let fall = null;
    const calm = matchMedia('(prefers-reduced-motion: reduce)'),
      q = new THREE.Quaternion();
    function falling(f) {
      const { L, out, q0 } = fall,
        t = (f.now - fall.t0) / 1000,
        still = calm.matches ? 0 : 2.6, // seconds to look back
        pl = L.item.at(f.d),
        set = far => {
          U.cam.at = place(
            pl.a,
            pl.p.map((v, i) => v + out[i] * far),
          );
          U.cam.v = [0, 0, 0];
          U.target = null;
        };
      if (t < still + 0.9) {
        set(L.h.r * (1 + fall.gap * (1 - soft(0, still + 0.6, t)) ** 3 + 2e-5));
        if (still) U.cam.q.copy(q0).slerp(q.copy(U.facing(out, fall.up)), soft(0, still * 0.75, t));
        L.body.fade = 1 - soft(still, still + 0.8, t);
      } else {
        if (!fall.outside) {
          fall.outside = true;
          set(L.item.view * 1.4);
          U.cam.q.copy(
            U.facing(
              out.map(v => -v),
              fall.up,
            ),
          );
          U.say?.('Nothing comes back from inside. You are outside again.');
        }
        L.body.fade = soft(still + 1.1, still + 3, t);
        if (t > still + 3) fall = null;
      }
      U.wake(500);
    }

    const room = { km: 1e24, item: null };
    return {
      near,
      holes,
      live,
      /** Whether somebody is falling over an edge right now. */
      falls: () => !!fall,
      update(f) {
        if (fall) falling(f);
        if (tick-- <= 0) {
          tick = 9;
          survey();
        }
        room.km = 1e24;
        room.item = null;
        spots = 0;
        for (const L of live) {
          const h = L.h,
            pl = h.item.at(f.d);
          U.rel(pl, L.rel);
          const km = (L.km = length(L.rel)),
            chosen = U.chosen === h.item;
          // flying gets slower towards what one flies to: the last bit is falling
          if (!fall && km < h.r * 1.07 && km > 0) {
            const up = new THREE.Vector3(0, 1, 0).applyQuaternion(U.cam.q).toArray();
            fall = { L, gap: Math.max(0, km / h.r - 1), t0: f.now, out: L.rel.map(v => -v / km), q0: U.cam.q.clone(), up };
          }
          if (chosen || km < h.r * 1e5) {
            const gap = Math.max(km - h.r, h.r * 1e-4);
            if (gap < room.km) {
              room.km = gap;
              room.item = h.item;
            }
          }
          L.body.group.visible = false;
          if (L.ready) L.body.update(f, pl);
          if (L.wide) {
            const w = (h.wide.outer / Math.max(km, h.wide.outer)) * f.px;
            L.wide.set(L.rel, h.wide.light * soft(0.5, 3, w));
            if (w > 2) U.stir();
          }
          if (h.looks) {
            const R = h.wide ? h.wide.outer * 0.2 : h.r * 6,
              px = (R / Math.max(km, R)) * f.px;
            if (px < 4)
              spot(
                L.rel,
                heat(h.looks.kelvin),
                shine(R, km) + 2.5 * soft(1, 4, px) + (h.looks.thick ? 1 : 0) + (px > 3 ? 8 * (px - 3) : 0),
              );
          }
          if (L.beam) {
            const long = (h.beam.end / Math.max(km, h.beam.end)) * f.px;
            // from inside a beam one would look at a wall of fog
            L.beam.set(L.rel, h.jet * soft(3, 40, long) * (0.1 + 0.9 * soft(h.beam.start * 10, h.beam.start * 120, km)));
          }
          if (h.orb && !h.up) {
            const v = swing(h.orb, f.d); // from the hole to the star
            if (L.mate) L.mate.update(f, h.mateItem.at(f.d));
            if (L.flow) {
              const s = unit(v),
                t = unit(cross(unit(cross(h.orb.P, h.orb.Q)), s)).map(x => -x);
              L.flow.set(L.rel, v, t, 0.8 * h.wide.light * soft(4, 40, ((h.orb.a * AU) / km) * f.px));
            }
          }
          if (L.lines) {
            const on = U.show.orbits !== false && km < KEEP * PC;
            close.forEach((s, i) => {
              U.rel(s.item.at(f.d), s.rel);
              s.far = length(s.rel);
              const wide = ((s.o.a * AU) / km) * f.px,
                own = (s.r / s.far) * f.px;
              L.lines[i].mesh.visible = on;
              if (on)
                L.lines[i].set(
                  s.rel,
                  s.o.P,
                  s.o.Q,
                  s.o.E,
                  (U.chosen === s.item ? 0.5 : 0.13) * soft(6, 60, wide) * soft(h.r * 40, h.r * 400, km),
                );
              if (own > 0.5 && !L.stars.has(s)) {
                const b = starBody(U, { id: s.item.id, r: s.r, teff: s.teff, seed: s.name, kind: 'star' });
                L.stars.set(s, b);
                L.group.add(b.group);
              }
              L.stars.get(s)?.update(f, s.item.at(f.d));
              if (own < 2) spot(s.rel, s.tint, magnitude(s.lum, s.far) + 2.5 * soft(0.5, 2, own) * 3);
              if (s.far - s.r < room.km && (U.chosen === s.item || s.far < s.r * 400)) {
                room.km = Math.max(s.far - s.r, 1);
                room.item = s.item;
              }
            });
          }
          if (h.mateItem && !h.guest) {
            const far = length(U.rel(h.mateItem.at(f.d), tmp)) - h.mateItem.r;
            if (far < room.km && (U.chosen === h.mateItem || far < h.mateItem.r * 200)) {
              room.km = Math.max(far, 1);
              room.item = h.mateItem;
            }
          }
        }
        for (const h of stars) {
          U.rel(h.mateItem.at(f.d), tmp);
          const km = length(tmp),
            own = (h.mateItem.r / km) * f.px;
          if (own < 2)
            spot(
              tmp,
              (h.tint ??= heat(h.mate.teff)),
              magnitude(h.mate.r ** 2 * (h.mate.teff / 5772) ** 4, km) + 8 * soft(0.5, 2, own),
            );
        }
        geo.setDrawRange(0, spots);
        points.visible = spots > 0;
        pos.needsUpdate = look.needsUpdate = true;
      },
      room: () => room,
      labels(f, put) {
        // beside a hole that fills much of the picture, names of others would lie on its disc
        const by = live.find(L => L.km < L.h.r * 2500);
        for (const [h, w] of named) if (!by || h === by.h || h.up === by.h) put(h.item, w, U.rel(h.item.at(f.d), tmp));
        for (const L of live)
          if (L.lines && L.km < KEEP * PC)
            for (const s of close) {
              const wide = ((s.o.a * AU) / L.km) * f.px;
              if (wide > 40 || U.chosen === s.item) put(s.item, 14 + s.item.rank * 0.6 * Math.min(1, wide / 200), s.rel);
            }
        for (const h of stars) if (h.pc < 0.4) put(h.mateItem, 24, U.rel(h.mateItem.at(f.d), tmp));
      },
      pick(dir, angle, f) {
        let hit = null;
        const test = (item, rel, r) => {
          const n = length(rel),
            c = dot(rel, dir) / n;
          if (c < 0.5) return;
          const off = Math.max(0, Math.acos(Math.min(1, c)) - Math.asin(Math.min(1, r / n)));
          if (off < angle && (!hit || off < hit.off || (off === hit.off && n - r < hit.km))) hit = { item, off, km: n - r };
        };
        for (const [h] of named) test(h.item, U.rel(h.item.at(f.d), tmp2), h.r * (h.looks ? 8 : 2.6));
        for (const L of live) {
          if (L.lines && L.km < KEEP * PC) for (const s of close) test(s.item, s.rel, s.r);
          if (L.mate) test(L.h.mateItem, U.rel(L.h.mateItem.at(f.d), tmp2), L.h.mateItem.r);
        }
        return hit;
      },
    };
  },
};
