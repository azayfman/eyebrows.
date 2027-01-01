// Everything that circles the Earth: working satellites, silent ones, spent rockets and pieces, some 30,000, each at its true place.
// A worker follows the orbits; the graphics card moves the points between two such moments. What is close becomes a model.
import { day, num } from '../../core/dom.js';
import { snap } from '../../core/net.js';
import * as E from '../../astro/ephem.js';
import { COMMON, LAMP, SPOT } from '../glsl.js';
import { craftBody, sizeOf } from '../look/craft.js';
import { alone } from '../small/dots.js';
import { thread } from '../look/thread.js';
import { DAY, EARTH, KINDS, ROW, axes, epochOf, follow, kindOf, orbitOf } from '../small/satellites.js';
import { AU, SOL, length, place } from '../space.js';

const GOOD = 14, // days either way for which the published orbits are good
  GONE = 30, // after so many nothing is shown any more
  NEAR = 48, // so many around the camera are followed exactly, for names and models
  MU = 398600.44;

// The best known ones: number -> [name, other names, rank, model, text, brightness]
const FAMOUS = {
  25544: [
    'International Space Station',
    ['ISS', 'Zarya', 'Space station'],
    86,
    'iss',
    'The largest thing people have built in space, as wide as a football field. Somebody has lived here without a break since November 2000. It goes round the Earth in an hour and a half, and from the ground it is one of the brightest lights in the sky.',
    -1.8,
  ],
  48274: [
    'Tiangong',
    ['Chinese Space Station', 'CSS', 'Tianhe'],
    76,
    'css',
    'The Chinese space station: a core and two laboratories, finished in 2022. Three people live here for half a year at a time.',
    -0.4,
  ],
  20580: [
    'Hubble Space Telescope',
    ['HST', 'Hubble'],
    82,
    'hubble',
    'It has looked out from above the air since 1990. Astronauts repaired and improved it five times. Many of the best known pictures of galaxies and nebulae are its work.',
    2,
  ],
  25867: [
    'Chandra X-ray Observatory',
    ['CXO', 'Chandra'],
    62,
    'scope',
    'Sees X-rays: gas millions of degrees hot, exploded stars and what falls into black holes. Its long orbit takes it a third of the way to the Moon.',
    4,
  ],
  25989: [
    'XMM-Newton',
    [],
    50,
    'scope',
    'The European X-ray telescope, at work since 1999. Its mirrors collect more X-rays than those of any telescope before it.',
    4,
  ],
  33053: [
    'Fermi',
    ['FGRST', 'Gamma-ray Space Telescope'],
    46,
    'watch',
    'Sees gamma rays, the light with the most energy. It looks at the whole sky every three hours.',
    4,
  ],
  28485: [
    'Swift',
    ['Neil Gehrels Swift Observatory'],
    42,
    'scope',
    'Turns within a minute towards the great flashes of gamma rays that come from exploding stars.',
    5,
  ],
  25994: ['Terra', [], 38, 'watch', 'Watched land, sea and air for more than a quarter of a century, from 1999 on.', 3.5],
  27424: ['Aqua', [], 36, 'watch', 'Has watched the water of the Earth since 2002: clouds, rain, ice and the sea.', 3.5],
  39084: [
    'Landsat 8',
    [],
    36,
    'watch',
    'Photographs every place on Earth again and again. Its series began in 1972 and is the longest there is.',
    4,
  ],
  49260: ['Landsat 9', [], 34, 'watch', 'The newest of the series that has photographed the whole Earth since 1972.', 4],
  39634: ['Sentinel-1A', [], 30, 'watch', 'Sees the ground with radar, through clouds and at night.', 4],
  40697: ['Sentinel-2A', [], 32, 'watch', 'Photographs fields, woods and coasts for the European programme Copernicus.', 4.5],
  8820: [
    'LAGEOS 1',
    ['LAGEOS'],
    30,
    'globe',
    'A ball of brass and aluminium covered with 426 mirrors. Lasers from the ground measure how the continents move. It will stay up for about eight million years.',
    8,
  ],
  5: [
    'Vanguard 1',
    [],
    40,
    'globe',
    'The oldest thing people have put into orbit that is still there: launched in March 1958, silent since 1964, no larger than a grapefruit.',
    11,
  ],
  27386: [
    'Envisat',
    [],
    36,
    'watch',
    'Eight tonnes, as large as a bus: for ten years it was the largest satellite that watched the Earth. It fell silent in April 2012 and will circle for more than a century.',
    3.5,
  ],
  340: [
    'Telstar 1',
    ['Telstar'],
    34,
    'globe',
    'Carried the first live television pictures across the Atlantic in July 1962. It worked for a few months and has circled in silence since 1963.',
    10,
  ],
  858: [
    'Syncom 3',
    ['Syncom'],
    32,
    'globe',
    'The first satellite that seemed to stand still in the sky, from August 1964 on. That autumn it brought the Olympic Games from Tokyo to America.',
    13,
  ],
};
// prettier-ignore
const OWNER = {
  US: 'the United States', PRC: 'China', CIS: 'Russia or the Soviet Union', UK: 'the United Kingdom', FR: 'France', JPN: 'Japan', IND: 'India', ESA: 'the European Space Agency',
  GER: 'Germany', CA: 'Canada', IT: 'Italy', SKOR: 'South Korea', SPN: 'Spain', AUS: 'Australia', BRAZ: 'Brazil', ARGN: 'Argentina', ISRA: 'Israel', TURK: 'Türkiye', UAE: 'the United Arab Emirates',
  SES: 'SES', ITSO: 'Intelsat', EUTE: 'Eutelsat', IM: 'Inmarsat', GLOB: 'Globalstar', ORB: 'Orbcomm', IRID: 'Iridium', O3B: 'O3b Networks', ISS: 'the partners of the space station', EUME: 'EUMETSAT', NATO: 'NATO',
  LUXE: 'Luxembourg', NETH: 'the Netherlands', NOR: 'Norway', SWED: 'Sweden', FIN: 'Finland', DEN: 'Denmark', POL: 'Poland', SING: 'Singapore', INDO: 'Indonesia', THAI: 'Thailand', MALA: 'Malaysia', EGYP: 'Egypt', SAUD: 'Saudi Arabia', MEX: 'Mexico', FRIT: 'France and Italy', CHBZ: 'China and Brazil', IRAN: 'Iran', UKR: 'Ukraine', SWTZ: 'Switzerland', BEL: 'Belgium', AB: 'Arabsat', ROC: 'Taiwan', NZ: 'New Zealand', TBD: '',
};

const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
${COMMON}${LAMP}
uniform vec3 uEarth, uSunDir; uniform float uS, uH, uAll, uKinds, uMad, uFull;
attribute vec3 pa, va, pb, vb; attribute vec4 look; attribute vec3 tint; varying vec3 vC;
// The way from one worked-out moment to the next: distance and angle change smoothly, each in its own plane.
vec3 turn(vec3 p, vec3 n, float a, float r){ vec3 u = normalize(p), w = cross(n, u); return (u * cos(a) + w * sin(a)) * r; }
float herm(float a, float da, float b, float db, float s){ float s2 = s * s, s3 = s2 * s; return (2.*s3 - 3.*s2 + 1.) * a + (s3 - 2.*s2 + s) * da + (3.*s2 - 2.*s3) * b + (s3 - s2) * db; }
void main(){
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vC = vec3(0.);
  float ra = length(pa), rb = length(pb);
  if (ra > 1. && rb > 1. && look.w > 0.) {
    vec3 ha = cross(pa, va), hb = cross(pb, vb), na = normalize(ha), nb = normalize(hb);
    float wa = length(ha) / (ra * ra), wb = length(hb) / (rb * rb);
    float t = atan(dot(cross(pa, pb), na), dot(pa, pb)); // the angle between the two, without whole turns
    t += PI2 * floor((.5 * (wa + wb) * uH - t) / PI2 + .5);
    float a = herm(0., wa * uH, t, wb * uH, uS), r = herm(ra, dot(pa, va) / ra * uH, rb, dot(pb, vb) / rb * uH, uS);
    vec3 at = mix(turn(pa, na, a, r), turn(pb, nb, a - t, r), clamp(uS, 0., 1.)), v = at + uEarth;
    float d = length(v), cs = dot(v, uSunDir) / d, ph = acos(clamp(-cs, -1., 1.)); // angle between Sun and eye
    // in the shadow of the Earth, with a soft edge that gets wider with the distance
    float back = dot(at, uSunDir), side = length(at - uSunDir * back), half_ = max(4., -back * .00465), sunny = back > 0. ? 1. : smoothstep(${EARTH.toFixed(1)} - half_, ${EARTH.toFixed(1)} + half_, side);
    float m = look.x + 5. * log(d / 1000.) / log(10.) - 2.5 * log(max(1e-3, (sin(ph) + (PI - ph) * cos(ph)) / PI)) / log(10.);
    vec2 l = lamp(m - 2.5 * log(max(sunny, 1e-4)) / log(10.));
    // Seen as a whole they would be too faint for any eye. Then each gives a little light of its own, so that the swarm shows its shape.
    float all_ = uAll * look.y * (.3 + .7 * sunny) * clamp(ra / d * uPx / 330., .16, 1.); // less where they crowd on few pixels
    // in front of the Earth, above all of its day side, they stay out of the way: the planet comes first
    vec3 w = v / d; float mid = dot(uEarth, w), miss = length(uEarth - w * mid);
    if (miss < ${EARTH.toFixed(1)} && d < mid) {
      vec3 ground = w * (mid - sqrt(max(0., ${(EARTH * EARTH).toFixed(1)} - miss * miss))) - uEarth;
      all_ *= mix(.4, .13, smoothstep(-.12, .2, dot(ground, uSunDir) / ${EARTH.toFixed(1)}));
    }
    // everything in orbit, when that is what one wants to see
    all_ = max(all_, uFull * look.y * (.4 + .6 * sunny) * clamp(ra / d * uPx / 110., .3, 1.));
    if (all_ > l.y) l = vec2(uDpr * (1.7 + 2.2 * all_), all_);
    l.y *= steady(d * 3.24e-14) * smoothstep(.75, .3, wa * uMad); // too many turns in a picture: only flicker would be left
    float wide = look.z / d * uPx; l.y *= 1. - smoothstep(.6, 2.4, wide);
    vC = mix(vec3(1., .97, .92), tint, uKinds) * l.y * look.w;
    if (l.y > .001) { gl_PointSize = l.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(v, 1.); }
  }
#include <logdepthbuf_vertex>
}`,
  FRAG = `#include <common>
#include <logdepthbuf_pars_fragment>
${SPOT} varying vec3 vC; void main(){
#include <logdepthbuf_fragment>
gl_FragColor = vec4(vC * spot(gl_PointCoord), 1.); }`;

const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  few = v => (v >= 100 ? num(Math.round(v)) : String(+v.toPrecision(3))),
  /** "COSMOS 2251 DEB" is easier to read as "Piece of Cosmos 2251". */
  title = s =>
    s
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[A-Z][A-Z'’]{3,}/g, w => w[0] + w.slice(1).toLowerCase()),
  spoken = s =>
    /\bDEB\b/.test(s)
      ? `Piece of ${title(s.replace(/\s*\bDEB\b.*$/, ''))}`
      : /R\/B/.test(s)
        ? `Rocket ${title(s.replace(/\s*R\/B/, ''))}`
        : title(s);

export default {
  id: 'satellites',
  name: 'Satellites',
  make(U) {
    const { THREE } = U,
      near = new THREE.Group(),
      earth = place(SOL, [0, 0, 0]),
      worker = new Worker(new URL('../small/satworker.js', import.meta.url), { type: 'module' });
    U.life.signal.addEventListener('abort', () => worker.terminate());
    let rows = [],
      launches = {},
      recs = [],
      kinds = new Uint8Array(0),
      asOf = 0, // milliseconds: the middle of the days on which the orbits were measured
      ready = false;
    const earthAt = d => {
      const e = E.earthAt(d);
      for (let k = 0; k < 3; k++) earth.p[k] = e[k] * AU;
      return earth;
    };

    /* ---- the points ---- */
    const u = {
        ...U.u,
        uEarth: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3() },
        uS: { value: 0 },
        uH: { value: 60 },
        uAll: { value: 0 },
        uKinds: { value: 0 },
        uFull: { value: 0 },
        uMad: { value: 0 },
      },
      g = new THREE.BufferGeometry(),
      points = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          uniforms: u,
          vertexShader: VERT,
          fragmentShader: FRAG,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      );
    points.frustumCulled = false;
    points.visible = false;
    near.add(points);

    /* ---- moments worked out by the worker ---- */
    const have = []; // { t, buf }, at most four
    let a = null,
      b = null,
      asked = 0, // the moment that the worker is busy with
      free = [];
    const use = (which, m) => {
      g.setAttribute('p' + which, new THREE.InterleavedBufferAttribute(m.buf, 3, 0));
      g.setAttribute('v' + which, new THREE.InterleavedBufferAttribute(m.buf, 3, 3));
    };
    const ask = t => {
      if (asked || have.some(m => m.t === t)) return false;
      asked = t;
      worker.postMessage({ t });
      return true;
    };
    worker.onmessage = ({ data }) => {
      asked = 0;
      const m = free.pop() || { buf: new THREE.InterleavedBuffer(data.out, 6) };
      m.t = data.t;
      m.buf.array = data.out;
      m.buf.setUsage(THREE.DynamicDrawUsage);
      m.buf.needsUpdate = true;
      have.push(m);
      U.wake(300);
    };
    worker.onerror = () => (asked = Infinity);
    /** Two moments around the time shown. false while there are none. */
    const between = (t, step) => {
      const ms = step * 1000,
        t0 = Math.floor(t / ms) * ms,
        back = U.S.play && U.S.rate < 0;
      // the newest pair that holds this time; any two that do will serve
      let p = null,
        q = null;
      for (const m of have) {
        if (m.t <= t && (!p || m.t > p.t)) p = m;
        if (m.t > t && (!q || m.t < q.t)) q = m;
      }
      if (!p) ask(t0);
      else if (!q) ask(p.t >= t0 ? t0 + ms : t0);
      else ask(back ? p.t - ms : q.t + ms);
      if (p && q && q.t - p.t <= 4 * ms) {
        if (a !== p) use('a', (a = p));
        if (b !== q) use('b', (b = q));
      }
      while (have.length > 4) {
        const i = have.reduce(
          (w, m, k) => (m !== a && m !== b && (w < 0 || Math.abs(m.t - t) > Math.abs(have[w].t - t)) ? k : w),
          -1,
        );
        if (i < 0) break;
        free = [have.splice(i, 1)[0]];
      }
      return !!(a && b);
    };

    /* ---- one of them ---- */
    const items = new Map(),
      byNumber = new Map(),
      mat = { t: 0, m: null },
      frame = t => (Math.abs(t - mat.t) > 36e5 || !mat.m ? ((mat.t = t), (mat.m = axes(t))) : mat.m),
      known = t => Math.abs(t - asOf) < GONE * DAY;
    const state = (i, t, out) => follow((recs[i] ||= orbitOf(rows[i])), new Date(t), frame(t), out);
    /** Share of the Sun that is seen from a place (km from the middle of the Earth). */
    const sunny = (p, s) => {
      const back = p[0] * s[0] + p[1] * s[1] + p[2] * s[2];
      if (back > 0) return 1;
      const side = Math.hypot(p[0] - s[0] * back, p[1] - s[1] * back, p[2] - s[2] * back),
        half = Math.max(4, -back * 0.00465);
      return smooth(EARTH - half, EARTH + half, side);
    };
    const rankOf = (row, kind) =>
      FAMOUS[row[ROW.ID]]?.[2] || { station: 30, science: 24, weather: 20, nav: 18, earth: 16, geo: 16 }[kind[0]] || 6;
    function item(i) {
      if (items.has(i)) return items.get(i);
      const row = rows[i],
        n = row[ROW.ID],
        star = FAMOUS[n],
        kind = KINDS[kinds[i]],
        host = docked.get(i),
        model = star?.[3] || (host != null ? 'soyuz' : modelOf(row, kind)),
        s = new Float64Array(6),
        pl = place(SOL, [0, 0, 0]),
        name = star?.[0] || spoken(row[ROW.NAME]),
        r = model ? sizeOf(model) : 0.005;
      const it = {
        id: 'sat:' + n,
        name,
        also: [...(star?.[1] || []), row[ROW.NAME], `NORAD ${n}`, String(n)],
        kind: 'sat-' + kind[0],
        rank: rankOf(row, kind),
        r,
        view: r * 2.9,
        parent: 'earth',
        lost: 'The orbits of satellites are only known for a few weeks.',
        colour: kind[3],
        i,
        model,
        host,
        // the search tells these with their station
        within: host != null ? 'sat:' + rows[host][ROW.ID] : /^ISS (OBJECT|DEB)/.test(row[ROW.NAME]) ? 'sat:25544' : undefined,
        s, // place and speed at the last moment asked for, km from the middle of the Earth
        look: star?.[5] ?? kind[2],
        at(d) {
          const t = E.time(d);
          if (!known(t) || !state(host ?? i, t, s)) return null;
          earthAt(d);
          for (let k = 0; k < 3; k++) pl.p[k] = earth.p[k] + s[k];
          return pl;
        },
        // from ahead and a little above, on the side where the Sun is, with the Earth below
        from(d) {
          const at = it.at(d);
          if (!at) return [1, 0, 0];
          const up = s.subarray(0, 3).map(v => v / Math.hypot(s[0], s[1], s[2])),
            v = Math.hypot(s[3], s[4], s[5]),
            on = [s[3] / v, s[4] / v, s[5] / v],
            side = [up[1] * on[2] - up[2] * on[1], up[2] * on[0] - up[0] * on[2], up[0] * on[1] - up[1] * on[0]],
            sun = at.p.map(x => -x),
            k = Math.sign(side[0] * sun[0] + side[1] * sun[1] + side[2] * sun[2]) || 1,
            e = Math.sign(on[0] * sun[0] + on[1] * sun[1] + on[2] * sun[2]) || 1;
          return [0, 1, 2].map(j => 0.62 * e * on[j] + 0.66 * k * side[j] + 0.42 * up[j]);
        },
        up(d) {
          it.at(d);
          return [s[0], s[1], s[2]];
        },
        get text() {
          return host != null ? `Docked at the ${item(host).name}.` : star?.[4] || kind[5];
        },
        facts(d) {
          const t = E.time(d),
            ok = it.at(d),
            h = length(s) - 6371,
            v = Math.hypot(s[3], s[4], s[5]),
            [date, who] = launches[row[ROW.DESIGN].slice(0, 8)] || [],
            sd = ok && ok.p.map(x => -x / length(ok.p));
          return [
            ...(ok
              ? [
                  ['Height above the ground', `${num(Math.round(h))} km`],
                  ['Speed', `${v.toFixed(2)} km a second, once around the world in ${span(1440 / row[ROW.MOTION])}`],
                  ['Light', sunny(s, sd) > 0.5 ? 'In sunlight' : 'In the shadow of the Earth'],
                ]
              : [
                  ['Place', `Not known for this day. The orbits here are good for about two weeks around ${day(asOf)}`],
                  ['One orbit', span(1440 / row[ROW.MOTION])],
                ]),
            ...parts(i),
            ['Tilt of the orbit', `${row[ROW.TILT].toFixed(1)}° against the equator`],
            ...(date ? [['Launched', `${day(date)}${OWNER[who] ? ', for ' + OWNER[who] : ''}`]] : []),
            ['Number', `${n} in the American catalogue, ${row[ROW.DESIGN]} in the international one`],
            ...(ok && Math.abs(t - epochOf(row)) > 3 * DAY
              ? [['Place', `From an orbit measured on ${day(epochOf(row))}, so it may be off by many kilometres`]]
              : []),
          ];
        },
        get made() {
          return ['iss', 'css', 'hubble', 'soyuz'].includes(model)
            ? 'The model follows the real layout in a simple form. How it is turned is assumed.'
            : `A general model of its kind${kind[0] === 'debris' ? '' : ', not its exact look'}. The place is real.`;
        },
        links: [
          ['N2YO', `https://www.n2yo.com/satellite/?s=${n}`],
          ...(star ? [['Wikipedia', `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(star[0])}`]] : []),
        ],
      };
      items.set(i, it);
      return it;
    }
    const span = min =>
      min < 90 ? `${Math.round(min)} minutes` : min < 2880 ? `${few(min / 60)} hours` : `${few(min / 1440)} days`;
    const modelOf = (row, kind) => {
      const n = row[ROW.NAME];
      if (/DRAGON|CYGNUS/.test(n)) return 'dragon';
      if (/LAGEOS|LARES|AJISAI|STARLETTE|STELLA|ETALON|CALSPHERE|SPHERE/.test(n)) return 'globe';
      if (/^(FLOCK|LEMUR|SPACEBEE|HAWK|KINEIS|.*(CUBE|NANO|PICO))/.test(n)) return 'cube';
      if (/SKYSAT|ICEYE|CAPELLA|UMBRA|BRITE/.test(n)) return 'box';
      return kind[4];
    };
    const docked = new Map(); // ships and parts of a station -> the station
    /** What a station is made of and which ships are there, by the names that they have in the catalogue. */
    function parts(h) {
      const all = [...docked].filter(x => x[1] === h).map(x => item(x[0]).name),
        part = n => /^(ISS|CSS) \(|^(Poisk|Nauka|Prichal)$/.test(n),
        some = (label, l) => (l.length ? [[label, l.join(', ')]] : []);
      return [
        ...some(
          'Parts with a number of their own',
          all.filter(part).map(n => n.replace(/^(ISS|CSS) \((.+)\)$/, '$2')),
        ),
        ...some(
          'Ships docked there',
          all.filter(n => !part(n)),
        ),
      ];
    }

    /* ---- the data ---- */
    const load = async () => {
      const f = await U.files.turn(() => snap('orbiting')); // a large file
      rows = f.data.rows;
      launches = f.data.launches || {};
      // small devices show every third piece, rocket and COSMOS that no longer works, and all others
      if (U.q.lots < 0.3) rows = rows.filter((r, i) => r[ROW.LIVE] || i % 3 === 0 || !/ DEB| R\/B|^COSMOS/.test(r[ROW.NAME]));
      kinds = Uint8Array.from(rows, kindOf);
      const times = rows.map(epochOf).sort((x, y) => x - y);
      asOf = times[times.length >> 1];
      rows.forEach((r, i) => byNumber.set(r[ROW.ID], i));
      const n = rows.length,
        look = new Float32Array(4 * n),
        tint = new Uint8Array(3 * n),
        c = new THREE.Color();
      for (const st of [25544, 48274]) {
        const h = byNumber.get(st);
        if (h == null) continue;
        const o = rows[h];
        rows.forEach((r, i) => {
          if (i === h || KINDS[kinds[i]][0] !== 'station') return;
          const lat = q => q[ROW.PERI] + q[ROW.MEAN] + (o[ROW.EPOCH] - q[ROW.EPOCH]) * q[ROW.MOTION] * 360,
            off = Math.abs(((((lat(r) - lat(o)) % 360) + 540) % 360) - 180);
          if (Math.abs(r[ROW.MOTION] - o[ROW.MOTION]) < 0.02 && Math.abs(r[ROW.TILT] - o[ROW.TILT]) < 0.1 && off < 3)
            docked.set(i, h);
        });
      }
      for (let i = 0; i < n; i++) {
        const k = KINDS[kinds[i]],
          star = FAMOUS[rows[i][0]],
          m = star?.[3] || modelOf(rows[i], k);
        look[4 * i] = (star?.[5] ?? k[2]) + (m === 'cube' ? 2.5 : 0);
        look[4 * i + 1] = star ? 1 : { debris: 0.4, rocket: 0.62, silent: 0.55, geo: 0.95 }[k[0]] || 0.8;
        look[4 * i + 2] = sizeOf(m);
        look[4 * i + 3] = docked.has(i) ? 0 : 1;
        c.set(k[3]);
        tint.set([c.r * 255, c.g * 255, c.b * 255], 3 * i);
      }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3)); // not used, but three.js wants one
      g.setAttribute('look', new THREE.BufferAttribute(look, 4));
      g.setAttribute('tint', new THREE.BufferAttribute(tint, 3, true));
      worker.postMessage({ rows });
      const count = {};
      for (const k of kinds) count['sat-' + KINDS[k][0]] = (count['sat-' + KINDS[k][0]] || 0) + 1;
      KINDS.forEach(([id, name], i) => count['sat-' + id] && U.items.kind('sat-' + id, name, 60 + i));
      U.items.add(
        Object.keys(FAMOUS)
          .filter(q => byNumber.has(+q))
          .map(q => item(byNumber.get(+q))),
      );
      for (const q of Object.keys(FAMOUS)) if (byNumber.has(+q)) count[item(byNumber.get(+q)).kind]--;
      U.items.source({
        kinds: count,
        find: id => {
          const i = byNumber.get(+String(id).match(/^sat:(\d+)$/)?.[1]);
          return i == null ? null : item(i);
        },
        named: {
          n: rows.length,
          of: i => {
            const r = rows[i],
              star = FAMOUS[r[ROW.ID]],
              name = spoken(r[ROW.NAME]);
            return [
              ...(star ? [star[0], ...star[1]] : []),
              name,
              ...(name === r[ROW.NAME] ? [] : [r[ROW.NAME]]),
              ...(/^NAVSTAR/i.test(name) ? ['GPS'] : []),
            ];
          },
          rank: i => rankOf(rows[i], KINDS[kinds[i]]),
          item,
        },
        search(q) {
          const i = byNumber.get(+(/^(?:norad |sat:)?(\d{1,6})$/.exec(q)?.[1] ?? -1));
          return i == null ? [] : [item(i)];
        },
        list(kind, from, max) {
          const out = [];
          let skip = from;
          for (let i = 0; i < rows.length && out.length < max; i++)
            if ('sat-' + KINDS[kinds[i]][0] === kind && !FAMOUS[rows[i][0]] && skip-- <= 0) out.push(item(i));
          return out;
        },
      });
      U.items.add({
        id: 'geo-ring',
        name: 'High ring of satellites',
        also: ['Geostationary orbit', 'Geostationary ring'],
        kind: 'region',
        rank: 44,
        r: 42164,
        view: 1.5e5,
        from: [0.3, -0.75, 0.6],
        whole: true,
        parent: 'earth',
        colour: '#c9a6ff',
        at: d => earthAt(d),
        text: 'At 35,786 km above the equator a satellite goes round once a day, as fast as the Earth turns. Seen from the ground it stands still, so a dish can point to it for good. Several hundred share this ring, most of them for television.',
      });
      U.items.add({
        id: 'van-allen-belts',
        name: 'Van Allen belts',
        also: ['Van Allen belt', 'Radiation belts', 'Radiation belt', 'Van Allen radiation belt', 'Magnetosphere'],
        kind: 'region',
        rank: 43,
        r: 6e4,
        view: 1.9e5,
        from: [0.2, -0.95, 0.25],
        whole: true,
        parent: 'earth',
        colour: '#9ad0ff',
        at: d => earthAt(d),
        text: 'Two rings of fast particles that the magnetic field of the Earth holds fast: one from about 1,000 to 12,000 km above the ground, the other from about 13,000 to 60,000 km. They cannot be seen, so the picture shows nothing of them, only the satellites that fly below, between and above them. Explorer 1, the first American satellite, found them in 1958.',
      });
      ready = true;
      U.emit('satellites', n);
      U.wake(1000);
    };
    U.items.expect(load().catch(e => console.warn('satellites', e.message))).then(() => U.emit('more'));

    /* ---- bodies and the path of the chosen one ---- */
    const bodies = new Map(),
      path = thread(U, { n: 361, colour: '#9fc4e8', width: 1.1 }),
      base = place(SOL, [0, 0, 0]),
      o = new Float64Array(6),
      o0 = new Float64Array(6);
    let drawn = '',
      drawnAt = 0;
    near.add(path.mesh);
    const drawPath = (it, f) => {
      if (!it || U.show.orbits === false || !known(f.t)) return (path.hide(), (drawn = ''));
      const i = it.host ?? it.i;
      if (drawn !== it.id || Math.abs(f.t - drawnAt) > 400) {
        drawn = it.id;
        drawnAt = f.t;
        const long = 864e5 / rows[i][ROW.MOTION];
        if (!state(i, f.t, o0)) return path.hide();
        path.draw(361, (n, out) => {
          // close together where the satellite is, so that the line runs through it
          const s = n / 180 - 1;
          state(i, f.t + Math.sign(s) * Math.abs(s) ** 2.4 * 0.5 * long, o);
          for (let k = 0; k < 3; k++) out[k] = o[k] - o0[k];
          out[3] = 0.5 * (s > 0 ? 1 - 0.7 * s : 1 + 0.7 * s) * Math.min(1, Math.abs(s) * 12);
        });
      }
      earthAt(f.d);
      for (let k = 0; k < 3; k++) base.p[k] = earth.p[k] + o0[k];
      U.put(path.mesh, base);
    };

    /* ---- every picture ---- */
    const rel = [0, 0, 0],
      sd = [0, 0, 0],
      cam = [0, 0, 0],
      glow = { dir: [0, 0, 0], cos: 1, colour: [0, 0, 0] },
      tmp = { up: null, along: null, lit: 1, glow },
      closest = { km: 1e24, item: null },
      far = { km: 1e24, item: null };
    let around = [],
      looked = 0,
      strong = 0,
      quick = 0;
    /** The ones closest to the camera, from the last worked-out moment moved on: exact enough to choose from. */
    const look = f => {
      looked = f.now;
      const { array } = a.buf,
        dt = (f.t - a.t) / 1000,
        got = [];
      let limit = 3000;
      for (let i = 0, j = 0; i < rows.length; i++, j += 6) {
        const x = array[j],
          y = array[j + 1],
          z = array[j + 2];
        // straight on, and pulled down by the Earth
        const r2 = x * x + y * y + z * z,
          p = (-0.5 * MU * dt * dt) / (r2 * Math.sqrt(r2)) + 1,
          dx = x * p + array[j + 3] * dt - cam[0];
        if (dx > limit || dx < -limit) continue;
        const dy = y * p + array[j + 4] * dt - cam[1],
          dz = z * p + array[j + 5] * dt - cam[2],
          d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > limit || docked.has(i)) continue;
        got.push([d, i]);
        if (got.length > 4 * NEAR) {
          got.sort((m, n) => m[0] - n[0]).length = NEAR;
          limit = got[NEAR - 1][0];
        }
      }
      around = got
        .sort((m, n) => m[0] - n[0])
        .slice(0, NEAR)
        .map(q => item(q[1]));
      for (const q of Object.keys(FAMOUS))
        if (byNumber.has(+q)) !around.includes(item(byNumber.get(+q))) && around.push(item(byNumber.get(+q)));
    };
    const show = (it, f) => {
      if (!it.at(f.d)) return (it.far = 1e24);
      it.rel ??= [0, 0, 0];
      for (let k = 0; k < 3; k++) it.rel[k] = it.s[k] - cam[k];
      const d = (it.far = length(it.rel)),
        wide = (it.r / d) * f.px,
        chosen = U.chosen === it || U.target === it;
      if (it.host != null) return d;
      if (d - it.r < closest.km && (chosen || d < 200 * it.r)) {
        closest.km = Math.max(1e-4, d - it.r);
        closest.item = it;
      }
      if (wide > 0.4 && it.model) {
        let q = bodies.get(it);
        if (!q) {
          if (bodies.size > 8) return d;
          bodies.set(it, (q = { body: craftBody(U, { id: it.id, model: it.model }) }));
          near.add(q.body.group);
        }
        q.seen = f.now;
        q.body.group.visible = true;
        q.body.u.uFade.value = smooth(0.4, 2, wide);
        const R = length(it.s);
        tmp.up = it.s.subarray(0, 3);
        tmp.along = it.s.subarray(3, 6);
        tmp.lit = sunny(it.s, sd);
        for (let k = 0; k < 3; k++) glow.dir[k] = -it.s[k] / R;
        glow.cos = Math.sqrt(Math.max(0, 1 - (EARTH / R) ** 2));
        // the day side of the Earth shines up at it, bluish white
        const dayside = Math.max(0, (it.s[0] * sd[0] + it.s[1] * sd[1] + it.s[2] * sd[2]) / R + 0.08);
        glow.colour[0] = 0.3 * dayside + 0.0006;
        glow.colour[1] = 0.37 * dayside + 0.0007;
        glow.colour[2] = 0.47 * dayside + 0.001;
        q.body.update(f, it.at(f.d), U.sun, tmp);
      }
      return d;
    };
    const update = f => {
      closest.km = 1e24;
      closest.item = null;
      strong = 0;
      earthAt(f.d);
      U.rel(earth, rel);
      const D = length(rel);
      near.visible = ready && D < 6e7 && known(f.t);
      if (!near.visible) return;
      for (let k = 0; k < 3; k++) {
        cam[k] = -rel[k];
        sd[k] = -earth.p[k] / length(earth.p);
      }
      const speed = U.S.play ? Math.abs(U.S.rate) : 0,
        step = speed <= 1 ? 60 : Math.min(7200, Math.max(60, speed * 0.7)),
        ok = between(f.t, Math.round(step / 60) * 60);
      quick += (speed * 0.016 - quick) * 0.1; // seconds that pass from one picture to the next on a normal screen
      const age = Math.abs(f.t - asOf) / DAY;
      points.visible = ok;
      if (ok) {
        // close to the ground they are as bright as they are; from further away the swarm is made visible as a whole
        const ring = (42164 / D) * f.px;
        strong = 1 - smooth(GOOD, GONE, age);
        u.uEarth.value.fromArray(rel);
        u.uSunDir.value.fromArray(sd);
        u.uH.value = (b.t - a.t) / 1000;
        u.uS.value = Math.min(1.25, Math.max(-0.25, (f.t - a.t) / (b.t - a.t)));
        u.uMad.value = quick;
        // a fine haze by default; the full swarm when one of them is chosen or when they are shown by kind
        const chosen = U.chosen?.s && U.chosen.i != null ? 0.22 : 0;
        u.uAll.value = 0.13 * smooth(7600, 21000, D) * smooth(20, 90, ring) * strong;
        u.uFull.value = Math.max(0.9 * u.uKinds.value, chosen) * smooth(6800, 12000, D) * smooth(8, 40, ring) * strong;
        const to = U.show.kinds ? 1 : 0,
          v = u.uKinds;
        if (Math.abs(to - v.value) > 0.002) {
          v.value += (to - v.value) * Math.min(1, f.dt * 5);
          U.wake(200);
        }
      }
      for (const q of bodies.values()) q.body.group.visible = false;
      if (ok && f.now - looked > (D < 5e4 ? 300 : 2000)) look(f);
      for (const it of around) show(it, f);
      const c = U.chosen?.s && U.chosen.i != null && rows[U.chosen.i] ? U.chosen : null;
      if (c && !around.includes(c)) show(c, f);
      drawPath(c, f);
      if (bodies.size > 3)
        for (const [it, q] of bodies)
          if (f.now - q.seen > U.keep(5000)) {
            near.remove(q.body.group);
            q.body.dispose();
            bodies.delete(it);
            break;
          }
    };
    return {
      near,
      update,
      room: () => (closest.item ? closest : far),
      labels(f, add) {
        if (!near.visible) return;
        const D = length(cam);
        for (const it of around) {
          if (!it.rel || it.far > 1e23 || it === U.chosen) continue;
          const w = FAMOUS[rows[it.i][0]] ? it.rank * (1 - smooth(3e5, 3e6, D)) - 8 * Math.max(0, Math.log10(it.far / 3e4)) : 0,
            // small ones get their name when they are close
            k = 42 - 14 * Math.log10(Math.max(1, it.far / 60)) + it.rank * 0.2;
          if (Math.max(w, k) * alone(f, it.far, 60) > 14) add(it, Math.max(w, k), it.rel);
        }
        if (U.chosen?.s && U.chosen.rel) add(U.chosen, 100, U.chosen.rel);
      },
      pick(dir, angle, f) {
        if (!near.visible || !a) return null;
        let best = null;
        const test = (it, x, y, z, i) => {
          const d = Math.sqrt(x * x + y * y + z * z),
            cos = (x * dir[0] + y * dir[1] + z * dir[2]) / d;
          if (cos < 0.9) return;
          const r = it ? it.r : 0.005,
            off = Math.max(0, Math.acos(Math.min(1, cos)) - r / d);
          if (off < angle && (!best || off < best.off)) best = { item: it || item(i), off, km: Math.max(1e-4, d - r) };
        };
        for (const it of around) if (it.rel && it.far < 1e23) test(it, ...it.rel, it.i);
        if (U.chosen?.rel && U.chosen.s) test(U.chosen, ...U.chosen.rel, U.chosen.i);
        // any point of the swarm, when it is shown as one
        if (!best && u.uAll.value > 0.05) {
          const { array } = a.buf,
            out = new Float64Array(6);
          const c0 = Math.cos(Math.min(0.3, angle + 0.05));
          const list = [];
          for (let i = 0, j = 0; i < rows.length; i++, j += 6) {
            const dt = (f.t - a.t) / 1000,
              r2 = array[j] ** 2 + array[j + 1] ** 2 + array[j + 2] ** 2,
              p = 1 - (0.5 * MU * dt * dt) / (r2 * Math.sqrt(r2) || 1),
              x = array[j] * p + array[j + 3] * dt - cam[0],
              y = array[j + 1] * p + array[j + 4] * dt - cam[1],
              z = array[j + 2] * p + array[j + 5] * dt - cam[2];
            if ((x * dir[0] + y * dir[1] + z * dir[2]) / Math.sqrt(x * x + y * y + z * z) > c0) list.push(i);
          }
          for (const i of list.slice(0, 400))
            if (state(i, f.t, out)) test(null, out[0] - cam[0], out[1] - cam[1], out[2] - cam[2], i);
        }
        return best;
      },
      /** For tests and for other parts: how many there are, and where one is. */
      count: () => rows.length,
      shining: () => strong,
    };
  },
};
