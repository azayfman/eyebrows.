// Asteroids: half a million of them, each on its own orbit. The graphics card works out where all of them are (Kepler's
// equation for every point). The named ones and those around the camera are worked out here once more, exactly, so that one can
// fly up to them: then a point becomes a body.
import * as E from '../../astro/ephem.js';
import { snap } from '../../core/net.js';
import { day, fold, num } from '../../core/dom.js';
import { COMMON, LAMP, SPOT } from '../glsl.js';
import { AU, C, PC, SOL, length, place, say } from '../space.js';
import { rockBody } from '../look/rock.js';
import { thread } from '../look/thread.js';
import { CLASSES, GM, LARGE, columns, decode, encode, kepler, placeOf, sizeOf, typeOf, unpack } from '../small/rockdata.js';
import { NOTABLE, lucy } from '../small/notable.js';
import { alone, dots, lamp, openness, sunlit } from '../small/dots.js';

const NEAR = 160, // how many around the camera are followed one by one
  // colour of the light and of the ground, by typeOf()
  TINT = [
    [1, 1, 1],
    [0.86, 0.92, 1],
    [1, 0.88, 0.72],
    [0.97, 0.95, 0.92],
    [1, 0.82, 0.68],
    [1, 0.93, 0.82],
    [1, 0.98, 0.95],
    [1, 0.76, 0.6],
  ],
  LOOK = ['', 'dark', 'stony', 'metal', 'red', 'crust', 'bright', 'ice'],
  WHAT = [
    'asteroid',
    'dark asteroid, rich in carbon',
    'stony asteroid',
    'asteroid with much metal',
    'very dark, reddish asteroid',
    'asteroid of hardened lava',
    'bright asteroid',
    'icy, reddish body',
  ],
  WHERE = {
    IEO: 'that stays inside the Earth’s orbit',
    ATE: 'that crosses the Earth’s orbit, mostly from inside',
    APO: 'that crosses the Earth’s orbit',
    AMO: 'that comes near the Earth’s orbit from outside',
    MCA: 'that crosses the orbit of Mars',
    IMB: 'at the inner edge of the main belt',
    MBA: 'in the main belt',
    OMB: 'at the outer edge of the main belt',
    TJN: 'that shares Jupiter’s orbit',
    CEN: 'between the giant planets',
    TNO: 'beyond Neptune',
    AST: 'on an unusual path',
  },
  KIND = { IEO: 'neo', ATE: 'neo', APO: 'neo', AMO: 'neo', TJN: 'trojan', CEN: 'centaur', TNO: 'tno' };

const VERT = `#include <common>
#include <logdepthbuf_pars_vertex>
${COMMON}${LAMP}
uniform vec3 uCam; uniform float uDt, uNear, uInner, uOuter, uMany;
attribute vec4 el; attribute float m0; attribute vec3 p, q; attribute vec4 look; varying vec3 vC;
void main(){
  float a = el.x, e = el.y, m = mod(m0 + el.z * uDt + PI, PI2) - PI;
  // Kepler's equation. Few steps are enough from a good start; the longest orbits need all of them
  float E = m + e * sin(m) * (1. + e * cos(m));
  if (e > .6) E = m + .85 * e * sign(m);
  for (int k = 0; k < 7; k++) { float s = sin(E), c = cos(E), f = E - e * s - m, g = 1. - e * c, h = f / g; h = f / (g - .5 * h * e * s); E -= h; if (abs(h) < 2e-7) break; }
  vec3 at = p * (a * (cos(E) - e)) + q * (a * sqrt(1. - e * e) * sin(E)), v = at - uCam;
  float d = length(v), r = length(at), H = el.w;
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vC = vec3(0.);
  if (d > uNear) {
    float cs = dot(at, v) / max(r * d, 1e-9), t = sqrt(max(0., (1. - cs) / max(1e-6, 1. + cs)));
    vec2 l = lamp(H + 2.1715 * log(max(1e-12, r * d)) + 1.0857 * min(12., 3.33 * pow(t, .63) * (1. - .35 * min(1., t))));
    // Seen from far all together they show the shape of the belt, though no eye could see one of them. Each gives a little light,
    // less with distance, so that the cloud keeps its brightness however many fall on one pixel.
    float far = look.a > .5 ? uOuter * 9. * pow(10., -.1 * (H - 7.)) * smoothstep(0., 1., 60. / d) / max(1., d * d / 3600.) : uInner * uMany * pow(10., -.16 * (H - 15.)) / (d * d + 3.);
    far = min(far, look.a > .5 ? .3 : .05 + .25 * smoothstep(15., 10., H));
    if (far > l.y) { l.x = uDpr * (2.4 + 2. * far); l.y = far; }
    l.y *= steady(d * 4.8481e-6);
    if (l.y > .0004) { gl_PointSize = l.x; vC = look.rgb * l.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(v * ${AU.toFixed(1)}, 1.); }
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
};
const round = v => (v >= 100 ? num(Math.round(v)) : String(+v.toPrecision(v >= 10 ? 3 : 2)));

export default {
  id: 'rocks',
  name: 'Asteroids',
  async make(U) {
    const { THREE } = U,
      near = new THREE.Group(),
      cloud = new THREE.Group(),
      [about, first, names, more, known] = await Promise.all([
        U.load('small/rocks.json', 'json').catch(() => ({ pieces: 0 })),
        U.load('core/small-rocks.bin.gz'),
        U.load('core/small-names.txt.gz', 'text').then(t => t.split('\n').map(s => s.replace(/`/g, 'ʻ'))),
        U.load('core/small-more.json.gz', 'json'),
        snap('asteroids').then(
          f => f.data,
          () => ({ orbits: [], near: [] }),
        ),
      ]),
      files = [],
      worker = new Worker(new URL('../small/rockworker.js', import.meta.url), { type: 'module' });
    U.life.signal.addEventListener('abort', () => worker.terminate());
    near.add(cloud);

    /* ---- half a million points ---- */
    const u = {
        ...U.u,
        uCam: { value: new THREE.Vector3() },
        uDt: { value: 0 },
        uNear: { value: 0 },
        uInner: { value: 1 },
        uOuter: { value: 1 },
        uMany: { value: 0.55 },
      },
      material = new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: VERT,
        fragmentShader: FRAG,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      });
    let since = Math.round(U.days()), // the day from which the graphics card counts
      loaded = 0;
    /** Angles for the graphics card, counted from a day close by: its numbers have only seven digits. */
    const wind = f => {
      const { array } = f.g.attributes.m0,
        dt = since - f.epoch;
      for (let i = 0; i < f.n; i++) {
        const m = f.m[i] + Math.sqrt(GM / f.a[i] ** 3) * dt;
        array[i] = m - Math.round(m / (2 * Math.PI)) * 2 * Math.PI;
      }
      f.g.attributes.m0.needsUpdate = true;
    };
    const codeOf = row => encode(row[0].match(/^\((.+)\)$/)?.[1] || row[0].split(' ')[0]),
      rows = new Map(known.orbits.filter(o => !LARGE.has(o[0].split(' ')[0])).map(o => [codeOf(o), o]));
    /** Those of Astro's list that are not in the first file, such as a small one that passes tomorrow and was found yesterday. */
    let fresh = { n: 0, code: [] },
      young = new Set(); // their codes
    const addFile = buffer => {
      const f = unpack(buffer),
        g = (f.g = new THREE.BufferGeometry()),
        el = new Float32Array(4 * f.n),
        look = new Uint8Array(4 * f.n);
      f.id = files.length;
      for (let i = 0, j = 0; i < f.n; i++, j += 4) {
        const c = f.sort[i] & 15,
          t = TINT[typeOf(f, i)];
        el[j] = f.a[i];
        el[j + 1] = f.e[i];
        el[j + 2] = Math.sqrt(GM / f.a[i] ** 3);
        el[j + 3] = f.H[i];
        for (let k = 0; k < 3; k++) look[j + k] = t[k] * 255;
        look[j + 3] = c === 9 || c === 10 ? 255 : 0;
        if (young.has(f.code[i])) el[j + 3] = 60; // it is followed one by one
      }
      f.el = el;
      g.setAttribute('position', new THREE.BufferAttribute(f.p, 3)); // three.js wants one; the shader works out its own
      g.setAttribute('el', new THREE.BufferAttribute(el, 4));
      g.setAttribute('m0', new THREE.BufferAttribute(new Float32Array(f.n), 1));
      g.setAttribute('p', new THREE.BufferAttribute(f.p, 3));
      g.setAttribute('q', new THREE.BufferAttribute(f.q, 3));
      g.setAttribute('look', new THREE.BufferAttribute(look, 4, true));
      wind(f);
      const points = new THREE.Points(g, material);
      points.frustumCulled = false;
      cloud.add(points);
      files.push(f);
      loaded += f.n;
      // fewer points on small devices: each gives more light, so that the belt looks as full
      u.uMany.value = 0.55 * Math.sqrt(518000 / loaded);
      worker.postMessage({ file: f.id + 1, buffer }, [buffer]);
      asked = 0;
      return f;
    };
    let asked = 0;
    addFile(first);
    {
      const here = new Set(files[0].code);
      young = new Set([...rows.keys()].filter(c => c && !here.has(c)));
      fresh = columns(
        [...young].map(c => rows.get(c)),
        codeOf,
      );
      fresh.id = -1;
    }

    /** The rest of the catalogue, largest first, one piece after the other. Nothing before somebody needs it. */
    const many = Math.round((about.pieces || 0) * Math.min(1, U.q.lots)),
      KIN = new Set([...Object.values(KIND), 'region']);
    let had = 0, // so many pieces are here
      busy = false;
    async function rest() {
      if (busy || had >= many) return;
      busy = true;
      try {
        while (had < many) {
          count(addFile(await U.load(`small/rocks-${had + 1}.bin.gz`, 'buffer', 'later')));
          had++;
          U.emit('more');
          U.wake(500);
          await new Promise(ok => setTimeout(ok, 120));
        }
        U.emit('rocks');
      } catch {
        await new Promise(ok => setTimeout(ok, 20000)); // no connection: another try a little later
      }
      busy = false;
    }

    /* ---- which one is it ---- */
    const items = new Map(), // code -> item
      passes = new Map();
    for (const p of known.near) {
      const c = encode(p[6]);
      if (c) passes.set(c, [...(passes.get(c) || []), p]);
    }
    const seek = code => {
      for (const f of [fresh, ...files]) {
        const i = f.code.indexOf(code);
        if (i >= 0) return [f, i];
      }
      return null;
    };
    const rankOf = (f, i) =>
      NOTABLE[f.code[i]]?.[0] || Math.round(Math.max(1, (f === files[0] && names[i] ? 24 : 14) - 1.3 * Math.max(0, f.H[i] - 5)));
    function item(f, i) {
      const code = f.code[i];
      if (items.has(code)) return items.get(code);
      const special = NOTABLE[code],
        row = rows.get(code),
        cls = CLASSES[f.sort[i] & 15],
        type = typeOf(f, i),
        name = f === files[0] && i < names.length ? names[i] : '',
        plain = decode(code),
        km = special?.[4] || sizeOf(f, i),
        measured = !!special?.[4] || f.size[i] > 0,
        form = special?.[2] || '',
        pl = place(SOL, [0, 0, 0]),
        v = [0, 0, 0],
        years = f.a[i] ** 1.5,
        exact = row?.[12];
      const it = {
        id: row ? row[0] : name ? `${plain} ${name}` : code < 2 ** 31 ? `asteroid ${plain}` : `(${plain})`,
        name: name || (code < 2 ** 31 ? `Asteroid ${num(code)}` : plain),
        also: [...(name || code < 2 ** 31 ? [`${plain}${name ? ' ' + name : ''}`] : []), ...(special?.[3] || [])],
        kind: KIND[cls] || 'asteroid',
        rank: rankOf(f, i),
        r: km / 2,
        view: km * (/eros|itokawa|donald/.test(form) ? 3 : 2.2), // the long ones need more room
        file: f,
        i,
        code,
        type,
        look: LOOK[type],
        H: f.H[i],
        form,
        spin: f.spin[i] ? 2 ** (f.spin[i] / 3000) / 1000 : 0,
        colour:
          '#' +
          TINT[type]
            .map(x =>
              Math.round(x * 220)
                .toString(16)
                .padStart(2, '0'),
            )
            .join(''),
        at(d) {
          const w = exact ? E.follow(exact, d) : placeOf(f, i, d, v);
          for (let k = 0; k < 3; k++) pl.p[k] = w[k] * AU;
          return pl;
        },
        // half from the side, so that craters and hills throw shadows
        from(d) {
          const [x, y] = it.at(d).p,
            m = Math.hypot(x, y) || 1;
          return [(-0.62 * x - 0.72 * y) / m, (-0.62 * y + 0.72 * x) / m, 0.3];
        },
        get text() {
          return (
            (special?.[1] ? special[1] + ' ' : '') +
            `${/^[aeiou]/.test(WHAT[type]) ? 'An' : 'A'} ${WHAT[type]} ${WHERE[cls]}, about ${km < 1 ? num(Math.round(km * 1000)) + ' m' : round(km) + ' km'} across. ` +
            `One trip around the Sun takes ${years < 1.9 ? round(years * 365.25) + ' days' : round(years) + ' years'}.`
          );
        },
        facts(d) {
          const s = it.at(d).p,
            e = E.earthAt(d),
            r = length(s),
            away = Math.hypot(s[0] - e[0] * AU, s[1] - e[1] * AU, s[2] - e[2] * AU),
            next = (passes.get(code) || []).filter(p => p[5] > d - 1).slice(0, 3),
            extra = more[code];
          return [
            ['From the Sun', say(r)],
            ['From the Earth', `${say(away)}, light takes ${lightTime(away)}`],
            [
              'Size',
              extra?.[0]
                ? extra[0].replace(/\s*x\s*/g, ' × ') + ' km'
                : `${km < 1 ? num(Math.round(km * 1000)) + ' m' : round(km) + ' km'} across, ${measured ? 'measured' : 'estimated from its brightness'}`,
            ],
            ['One turn', it.spin ? (it.spin > 72 ? round(it.spin / 24) + ' days' : round(it.spin) + ' hours') : 'Not known'],
            ['One trip around the Sun', years < 1.9 ? round(years * 365.25) + ' days' : round(years) + ' years'],
            [
              'Path',
              `${round(f.a[i] * (1 - f.e[i]))} to ${round(f.a[i] * (1 + f.e[i]))} times the Earth’s distance from the Sun`,
            ],
            ...(extra?.[1] ? [['Moons', String(extra[1])]] : []),
            ...next.map(p => ['Passes the Earth', `${day(E.time(p[5]))}, at ${say(p[2] * AU)}`]),
            ['Place', exact ? 'Follows the pull of the planets' : precise(d, f.epoch)],
          ];
        },
        get made() {
          return form.startsWith('shape:')
            ? 'The shape was measured from close by or by radar. The finest detail of the surface is generated.'
            : it.outlined
              ? 'Its rough outline is known from how its light changes while it turns. Everything finer is generated.'
              : 'Shape and surface are generated from its size and type. Nobody has seen it up close.';
        },
        links: [
          ['JPL', `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(plain)}`],
          ...(code < 2 ** 31 && name
            ? [['Wikipedia', `https://en.wikipedia.org/wiki/${encodeURIComponent(`${plain}_${name}`)}`]]
            : []),
        ],
      };
      items.set(code, it);
      return it;
    }
    const precise = (d, epoch) => {
      const y = Math.abs(d - epoch) / 365.25;
      return y < 2
        ? 'Good to about a million km'
        : y < 30
          ? 'Roughly: the pull of the planets is left out'
          : 'An estimate: over so many years the planets change the path';
    };
    const lightTime = km => {
      const s = km / C;
      return s < 90 ? `${round(s)} seconds` : s < 5400 ? `${round(s / 60)} minutes` : `${round(s / 3600)} hours`;
    };

    /* ---- lists and search ---- */
    for (const [id, name, order] of [
      ['asteroid', 'Asteroids of the main belt', 40],
      ['neo', 'Asteroids near the Earth', 41],
      ['trojan', 'Asteroids on Jupiter’s path', 42],
      ['centaur', 'Small worlds between the giant planets', 43],
      ['tno', 'Small worlds beyond Neptune', 44],
    ])
      U.items.kind(id, name, order);
    const kindOf = (f, i) => KIND[CLASSES[f.sort[i] & 15]] || 'asteroid',
      kinds = {},
      f0 = files[0],
      called = names.map((_, i) => i).filter(i => names[i] && i < f0.n),
      unnamed = Object.keys(NOTABLE).filter(c => !names[f0.code.indexOf(+c)]),
      sorted = new Map();
    const count = f => {
      for (let i = 0; i < f.n; i++) {
        if (f !== fresh && young.has(f.code[i])) continue;
        const k = kindOf(f, i);
        kinds[k] = (kinds[k] || 0) + 1;
      }
      sorted.clear();
    };
    count(files[0]);
    count(fresh);
    U.items.source({
      kinds,
      find(id) {
        id = String(id);
        let m = id.match(/^(\d+) (\S.*)$/);
        if (m) {
          const at = seek(+m[1]);
          if (!at) return null;
          const it = item(...at);
          // "25 Phocaea" is an asteroid, "47 Tucanae" is not
          return it.id === id || fold(id).startsWith(fold(it.also[0] || it.name)) ? it : null;
        }
        m = id.match(/^asteroid (\d+)$/) || id.match(/^\((\d{4} .+)\)$/) || id.match(/^(\d{4} [A-Z]{2}\d*)$/);
        const c = m && encode(m[1]),
          at = c && seek(c);
        if (c && !at) rest(); // perhaps in a piece that is not here yet
        return at ? item(...at) : null;
      },
      named: {
        n: called.length,
        of: j => [names[called[j]], `${f0.code[called[j]]} ${names[called[j]]}`, ...(NOTABLE[f0.code[called[j]]]?.[3] || [])],
        rank: j => rankOf(f0, called[j]),
        item: j => item(f0, called[j]),
      },
      search(q) {
        const c = encode(q.replace(/^\(|\)$/g, '').replace(/^asteroid\s+/, '')),
          at = c && seek(c),
          out = at ? [item(...at)] : [];
        if (c && !at) rest();
        // well known ones without a name, or in one of the later files
        for (const c of unnamed)
          if (NOTABLE[c][3]?.some(t => fold(t).includes(q))) {
            const s = seek(+c);
            if (s) out.push(item(...s));
          }
        return out;
      },
      list(kind, from, n) {
        if (!sorted.has(kind)) {
          const l = [];
          for (const f of [fresh, ...files])
            for (let i = 0; i < f.n; i++)
              if (kindOf(f, i) === kind && (f === fresh || !young.has(f.code[i])))
                l.push([f, i, f.H[i] - (NOTABLE[f.code[i]]?.[0] || (f.id || i >= names.length ? -8 : 0))]);
          sorted.set(
            kind,
            l.sort((a, b) => a[2] - b[2]),
          );
        }
        return sorted
          .get(kind)
          .slice(from, from + n)
          .map(x => item(x[0], x[1]));
      },
    });

    /* ---- places worth a look as a whole ---- */
    U.items.kind('region', 'Regions of the solar system', 30);
    const sun = place(SOL),
      region = (id, name, au, rank, text, look, more = {}) => ({
        id,
        name,
        kind: 'region',
        rank,
        r: au * AU,
        view: look * AU,
        at: () => sun,
        from: [0.35, -0.8, 0.75],
        text,
        colour: '#c9bda6',
        whole: true,
        ...more,
      });
    const trojans = (side, id, name, text) => {
      const pl = place(SOL, [0, 0, 0]);
      return region(id, name, 1.2, 46, text, 9, {
        from: [0.1, -0.5, 1],
        at(d) {
          const j = E.helio(E.byId('jupiter'), d),
            s = Math.sin((side * Math.PI) / 3);
          pl.p[0] = (j[0] * 0.5 - j[1] * s) * AU;
          pl.p[1] = (j[1] * 0.5 + j[0] * s) * AU;
          pl.p[2] = j[2] * 0.5 * AU;
          return pl;
        },
      });
    };
    const regions = [
      region(
        'asteroid-belt',
        'Asteroid belt',
        3.2,
        64,
        `Between Mars and Jupiter, more than a million rocks go round the Sun; ${num(about.total || loaded)} asteroids in all are shown here, each at its true place. The belt looks full only from far away: from one rock to the next it is usually more than a million kilometres.`,
        9,
      ),
      region(
        'kuiper-belt',
        'Kuiper belt',
        48,
        62,
        'A wide ring of icy bodies beyond Neptune, left over from the time when the planets formed. Pluto is one of the largest. More than 9,000 are known, and there must be very many more.',
        130,
        { also: ['Beyond Neptune', 'Scattered disc'] },
      ),
      region(
        'heliosphere',
        'Heliosphere',
        121,
        58,
        'The bubble that the wind of the Sun blows into the thin gas between the stars. Its edge, the heliopause, cannot be seen. Voyager 1 crossed it in August 2012, 18 billion km from the Sun, and Voyager 2 in November 2018. Nobody knows its exact shape.',
        300,
        {
          also: ['Heliopause', 'Edge of the solar system', 'End of the solar system', 'Termination shock', 'Interstellar space'],
          colour: '#9ad0ff',
        },
      ),
      trojans(
        1,
        'trojans-ahead',
        'Trojans ahead of Jupiter',
        'A cloud of dark asteroids that runs 60 degrees ahead of Jupiter on the same orbit. The pull of Jupiter and of the Sun keeps them there. ' +
          lucy('2028-11-11', 'fly past several of them, the first in August 2027 and the last', 'November 2028'),
      ),
      trojans(
        -1,
        'trojans-behind',
        'Trojans behind Jupiter',
        'The second cloud of asteroids on Jupiter’s orbit, 60 degrees behind the planet.',
      ),
    ];
    U.items.add(regions);

    /* ---- those that are followed one by one ---- */
    const own = [],
      isOwn = new Set(),
      take = it => {
        if (isOwn.has(it.code)) return;
        isOwn.add(it.code);
        it.rel = [0, 0, 0];
        it.p = [0, 0, 0]; // km from the Sun
        it.far = 1e24;
        own.push(it);
        // the cloud leaves this one out
        if (it.file === fresh) return;
        it.file.el[4 * it.i + 3] = 60;
        it.file.g.attributes.el.needsUpdate = true;
      };
    for (const c of new Set([...Object.keys(NOTABLE).map(Number), ...rows.keys()])) {
      const at = seek(c);
      if (at) take(item(...at));
    }
    const lights = dots(U, own.length + NEAR + 8);
    near.add(lights.mesh);
    let around = { found: [], reach: 0, cam: [0, 0, 0] },
      waiting = 0;
    worker.onmessage = ({ data }) => {
      waiting = 0;
      around = data;
      around.found = data.found.map(([f, i]) => item(files[f - 1], i)).filter(it => !isOwn.has(it.code));
      for (const it of around.found) ((it.rel ??= [0, 0, 0]), (it.p ??= [0, 0, 0]));
      if (around.found.length || around.reach) U.wake(200);
    };
    worker.onerror = () => (waiting = Infinity); // without it only those with a name can be reached

    /* ---- bodies ---- */
    const bodies = new Map(); // item -> { body, seen }
    const bodyOf = (it, f) => {
      let b = bodies.get(it);
      if (!b) {
        b = {
          body: rockBody(U, {
            id: it.id,
            seed: it.id,
            r: it.r,
            kind: it.look,
            form: it.form,
            spin: it.spin,
            number: it.code < 1e6 ? it.code : 0,
            done: () => (it.outlined = true),
          }),
        };
        near.add(b.body.group);
        bodies.set(it, b);
      }
      b.seen = f.now;
      return b.body;
    };

    /* ---- the path of the chosen one ---- */
    const path = thread(U, { n: 401, colour: '#9fb2d6', width: 1.1 });
    near.add(path.mesh);
    let drawn = '';
    const drawPath = (it, f) => {
      if (!it || it.whole || U.show.orbits === false) return (path.hide(), (drawn = ''));
      U.put(path.mesh, it.at(f.d));
      const key = it.id + Math.round(f.d * 24);
      if (key === drawn) return;
      drawn = key;
      const { file: k, i } = it,
        a = k.a[i],
        e = k.e[i],
        b = a * Math.sqrt(1 - e * e),
        E0 = kepler(k.m[i] + Math.sqrt(GM / a ** 3) * (f.d - k.epoch), e),
        [c0, s0] = [Math.cos(E0), Math.sin(E0)];
      path.draw(401, (n, o) => {
        // points lie close together where the asteroid is, so that the line meets it from near by too
        const t = n / 200 - 1,
          w = E0 + Math.PI * Math.sign(t) * Math.abs(t) ** 3,
          x = (Math.cos(w) - c0) * a * AU,
          y = (Math.sin(w) - s0) * b * AU;
        for (let j = 0; j < 3; j++) o[j] = k.p[3 * i + j] * x + k.q[3 * i + j] * y;
        o[3] = 0.42 * (t > 0 ? 1 - 0.75 * t : 1 + 0.75 * t); // brightest around the asteroid
      });
    };

    /* ---- every picture ---- */
    const cam = [0, 0, 0],
      l = [0, 0],
      tmp = [0, 0, 0];
    let turn = 0,
      last = 0,
      closest = { km: 1e24, item: null };
    /** Kilometres to an asteroid, its light, and its body when it is large enough to be seen as one. */
    const show = (it, f, inner) => {
      const { rel } = it;
      for (let k = 0; k < 3; k++) rel[k] = it.p[k] - cam[k] * AU;
      const d = (it.far = length(rel)),
        r = length(it.p),
        wide = (it.r / d) * f.px, // half its width in pixels
        chosen = U.chosen === it || U.target === it;
      if (d - it.r < closest.km && (chosen || d < 200 * it.r)) closest = { km: Math.max(0.0001, d - it.r), item: it };
      if (wide > 0.35 && (wide > 0.8 || chosen)) {
        const b = bodyOf(it, f);
        b.group.visible = true;
        b.u.uFade.value = smooth(0.35, 1.4, wide);
        b.update(f, it.pl || (it.pl = place(SOL, it.p)));
      }
      const cos = (it.p[0] * rel[0] + it.p[1] * rel[1] + it.p[2] * rel[2]) / (r * d);
      lamp(U, sunlit(it.H, r / AU, d / AU, cos), l);
      const floor =
        it.rank > 20
          ? 0.16 * inner
          : Math.min(
              0.05 + 0.25 * smooth(15, 10, it.H),
              (inner * u.uMany.value * 10 ** (-0.16 * (it.H - 15))) / ((d / AU) ** 2 + 3),
            );
      if (floor > l[1]) {
        l[0] = U.u.uDpr.value * (2.4 + 2 * floor);
        l[1] = floor;
      }
      it.light = l[1];
      const s = d / PC / Math.max(U.u.uStep?.value || 0, 1e-30);
      lights.add(rel, TINT[it.type], l[0], l[1] * smooth(1.5, 8, s) * (1 - smooth(0.6, 2.4, wide)));
    };
    const update = f => {
      U.rel(sun, tmp);
      for (let k = 0; k < 3; k++) cam[k] = -tmp[k] / AU;
      const R = length(cam);
      closest = { km: 1e24, item: null };
      near.visible = R < 4000;
      if (!near.visible) return;
      // close to a planet the sky stays as it is; the belt comes out on the way into open space
      const inner = openness(cam, f.d) * (1 - smooth(200, 900, R)),
        outer = smooth(14, 42, R) * (1 - smooth(1200, 4000, R));
      // the many small ones are fetched when one is out where they can be seen, not on the way from one planet to the next
      if (outer > 0.04 || (inner > 0.3 && !U.fly.flying) || KIN.has(U.chosen?.kind)) rest();
      u.uInner.value = inner;
      u.uOuter.value = outer;
      u.uCam.value.fromArray(cam);
      if (Math.abs(f.d - since) > 1500) {
        since = Math.round(f.d);
        files.forEach(wind);
      }
      u.uDt.value = f.d - since;

      // those around the camera, asked again and again while one moves
      const moved = Math.hypot(cam[0] - around.cam[0], cam[1] - around.cam[1], cam[2] - around.cam[2]);
      if (
        !waiting &&
        f.now - asked > 350 &&
        R < 120 &&
        (!around.reach || moved > around.reach * 0.1 || Math.abs(f.d - around.d) > 0.2)
      ) {
        asked = waiting = f.now;
        worker.postMessage({ cam: [...cam], d: f.d, n: NEAR, reach: 0.08 });
      }
      const reach = around.reach && around.found.length ? Math.max(0, around.reach - moved) : 0;
      u.uNear.value = reach;

      for (const b of bodies.values()) b.body.group.visible = false;
      lights.clear();
      // the places of the named ones change slowly: a part of them in each picture, all when time runs fast or one is close
      const fast = Math.abs(f.d - last) > 0.002;
      last = f.d;
      turn = (turn + 1) % 16;
      own.forEach((it, k) => {
        if (fast || k % 16 === turn || it.far < 3e7 || it.far === 1e24 || U.chosen === it) {
          const { p } = it.at(f.d);
          for (let j = 0; j < 3; j++) it.p[j] = p[j];
        }
        show(it, f, KIND[CLASSES[it.file.sort[it.i] & 15]] === 'tno' ? Math.max(outer, inner * 0.3) : inner);
      });
      for (const it of around.found) {
        const { p } = it.at(f.d);
        for (let j = 0; j < 3; j++) it.p[j] = p[j];
        for (let k = 0; k < 3; k++) tmp[k] = it.p[k] / AU - cam[k];
        if (length(tmp) <= reach || U.chosen === it) show(it, f, inner);
        else it.far = 1e24;
      }
      const c = U.chosen?.code && U.chosen.file ? U.chosen : null;
      if (c && !isOwn.has(c.code)) {
        if (!around.found.includes(c)) {
          c.rel ??= [0, 0, 0];
          const { p } = c.at(f.d);
          c.p = [...p];
          show(c, f, inner);
        }
      }
      lights.done();
      drawPath(c, f);
      // bodies that nobody looks at any more
      if (bodies.size > 5)
        for (const [it, b] of bodies)
          if (f.now - b.seen > U.keep(4000)) {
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
        const inner = u.uInner.value,
          R = length(cam);
        if (R > 6) {
          const k = smooth(5, 9, R) * (1 - smooth(60, 140, R));
          if (k > 0.05) add(regions[0], 58 * k, null);
          if (R > 45) add(regions[1], 56 * smooth(45, 80, R) * (1 - smooth(900, 2500, R)), null);
        }
        let n = 0;
        for (const it of own) {
          const d = it.far / AU,
            w =
              it.rank * (it.kind === 'tno' ? Math.max(u.uOuter.value, inner * 0.4) : inner) -
              9 * Math.max(0, Math.log10(d / 0.2)) -
              // from outside the belt only the greatest are named, or the picture is full of small names
              (it.kind === 'tno' ? 0 : it.rank > 58 ? 30 * smooth(12, 30, R) : 60 * smooth(3.2, 6, R));
          if (it === U.chosen) add(it, 100, it.rel);
          else if (w * alone(f, it.far) > 22 || d < 0.004) n++ < 60 && add(it, Math.max(w, d < 0.004 ? 40 : 0), it.rel);
        }
        for (const it of around.found)
          if (it.far < 4e6 || (it.rank > 12 && it.far < 1.5e7))
            n++ < 80 && add(it, 26 - 4 * Math.log10(Math.max(1, it.far / 1e5)), it.rel);
        if (U.chosen?.file && !isOwn.has(U.chosen.code) && !around.found.includes(U.chosen)) add(U.chosen, 100, U.chosen.rel);
      },
      pick(dir, angle, f) {
        let best = null;
        const test = it => {
          if (!it.rel || it.far > 1e23 || !(it.light > 0.02 || it === U.chosen)) return;
          const d = it.far,
            cos = (it.rel[0] * dir[0] + it.rel[1] * dir[1] + it.rel[2] * dir[2]) / d;
          if (cos < 0.5) return;
          const off = Math.max(0, Math.acos(Math.min(1, cos)) - it.r / d);
          if (off < angle && (!best || off - best.off < (it.rank - best.item.rank) * 1e-5))
            best = { item: it, off, km: d - it.r };
        };
        own.forEach(test);
        around.found.forEach(test);
        void f;
        return best;
      },
    };
  },
};
