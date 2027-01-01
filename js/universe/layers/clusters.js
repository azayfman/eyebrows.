// Star clusters: the balls of old stars around the Milky Way and the open clusters in its disc. From far away a ball is a soft glow;
// closer by it breaks up into stars, the brightest first, and the glow keeps the light of those that cannot be told apart yet.
// The places, sizes and numbers are measured; the single stars are generated from them. See docs/universe/stars.md.
import { COMMON, LAMP, dice } from '../glsl.js';
import { LY, PC, length, place, say } from '../space.js';
import { the } from '../hud/words.js';
import { codeOfKelvin, starfield, tint } from '../look/starfield.js';
import { along, ordinary } from '../look/starkind.js';

const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  STEP = 0.05,
  TOP = -2.8, // the brightest red giants of an old cluster
  number = v => Math.round(+v.toPrecision(2)).toLocaleString('en-US'),
  big = v => (v >= 1e6 ? +(v / 1e6).toPrecision(2) + ' million' : number(v)),
  years = v => (v >= 1e9 ? +(v / 1e9).toPrecision(2) + ' billion years' : number(v / 1e6) + ' million years');

/* ---- which stars there are ---- */
/**
 * An old cluster with the absolute brightness mv, by steps of brightness: how many stars there are down to it, how the kinds share,
 * and how much of the light all the fainter ones give.
 */
function oldStars(mv, blue) {
  const all = 10 ** (-0.4 * mv), // light, a star of absolute brightness 0 being 1
    giants = (0.55 * all) / 4.04,
    rows = [];
  let n = 0,
    light = 0;
  const bell = (m, at, wide) => Math.exp((-0.5 * (m - at) ** 2) / wide ** 2) / (wide * 2.5066);
  for (let m = TOP; m < 9; m += STEP) {
    const red = m < 3.4 ? 0.737 * giants * 10 ** (0.32 * m) * smooth(TOP - 0.2, TOP + 1.2, m) : 0,
      level = ((0.12 * all) / 0.6) * (blue ? 0.6 * bell(m, 0.6, 0.22) + 0.4 * bell(m, 1.3, 0.6) : bell(m, 0.75, 0.16)),
      main = 26 * giants * 0.8 * 10 ** (0.36 * (m - 4)) * smooth(2.9, 4, m),
      young = giants * 0.12 * bell(m, 2.6, 0.5);
    const sum = red + level + main + young;
    n += sum * STEP;
    light += sum * STEP * 10 ** (-0.4 * m);
    rows.push({ m, n, light, red: red / sum, level: level / sum, young: young / sum });
  }
  for (const r of rows) r.left = Math.max(0, 1 - r.light / Math.max(light, all));
  return rows;
}
const GIANTS = [
    [-2.8, 3700],
    [-2, 4000],
    [-1, 4350],
    [0, 4650],
    [1, 4850],
    [2.5, 5000],
    [3.2, 5250],
  ],
  MAIN = [
    [3.2, 5700],
    [3.8, 6400],
    [5, 5900],
    [6, 5200],
    [7, 4600],
    [8, 4100],
    [9, 3800],
  ],
  // surface temperature by mass
  HEAT = [
    [0.1, 2800],
    [0.2, 3200],
    [0.4, 3550],
    [0.6, 4100],
    [0.8, 5100],
    [1, 5772],
    [1.5, 7000],
    [2, 8800],
    [3, 11500],
    [5, 16000],
    [8, 21000],
    [15, 30000],
    [30, 38000],
    [60, 45000],
  ];

// which mass has just burnt out at an age: the logarithm of the years, the Sun's mass being 1
const SPENT = [
  [6, 100],
  [6.5, 80],
  [6.7, 40],
  [7, 18],
  [7.3, 11],
  [7.7, 7],
  [8, 5],
  [8.5, 3.2],
  [9, 2],
  [9.6, 1.3],
  [10, 1],
];

/** Distances from the middle that keep to a measured core, half-light radius and edge: a table to be asked with a number from 0 to 1. */
function profile(rc, rh, rt) {
  const edge = Math.max(rh * 4, Math.min(rt, rh * 14)),
    half = rh * 1.32, // half of the stars in space are within this much, when half of the light on the sky is within rh
    N = 160,
    r = Array.from({ length: N + 1 }, (_, i) => rc * 0.02 * (edge / (rc * 0.02)) ** (i / N)),
    sums = g => {
      const s = [0];
      for (let i = 1; i <= N; i++) {
        const x = (r[i] + r[i - 1]) / 2,
          thin = (1 - (x / edge) ** 2) ** 1.5;
        s.push(s[i - 1] + x * x * (r[i] - r[i - 1]) * (1 + (x / rc) ** 2) ** (-g / 2) * thin);
      }
      return s;
    };
  let a = 1.6,
    b = 7,
    s;
  for (let k = 0; k < 24; k++) {
    const g = (a + b) / 2;
    s = sums(g);
    const at = r[s.findIndex(v => v > s[N] / 2)];
    if (at > half) a = g;
    else b = g;
  }
  return {
    edge,
    at(u) {
      const x = u * s[N];
      let lo = 0,
        hi = N;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (s[m] <= x) lo = m;
        else hi = m;
      }
      return r[lo] + ((r[hi] - r[lo]) * (x - s[lo])) / Math.max(1e-30, s[hi] - s[lo]);
    },
  };
}

/** Makes the stars of a cluster bit by bit: each call of next() is a small piece of work. */
function* born(c, most) {
  const rnd = dice('cluster:' + c.id),
    bell = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd()),
    M = [],
    T = [];
  if (c.old) {
    const rows = c.stars,
      n = Math.min(most, Math.floor(rows.at(-1).n));
    for (let i = 0, j = 0; i < n; i++) {
      while (rows[j].n < i + 0.5) j++;
      const w = rows[j],
        k = rnd(),
        m = w.m + STEP * 0.5;
      M.push(m);
      T.push(
        k < w.red
          ? along(GIANTS, m) * (1 + 0.025 * bell()) * (c.fe > -1 ? 0.96 : 1.03)
          : k < w.red + w.level
            ? c.blue
              ? Math.min(20000, 6500 + 2600 * Math.max(0, m) + 2500 * rnd())
              : 5100 + 250 * bell()
            : k < w.red + w.level + w.young
              ? 7600 + 500 * bell()
              : along(MAIN, m) * (1 + 0.02 * bell()),
      );
      if (i % 6000 === 5999) yield;
    }
  } else {
    // stars above this mass have burnt out by now
    const top = along(SPENT, Math.log10(c.age)),
      n = Math.min(most, c.n),
      far = 5 * Math.log10(c.far) - 5,
      list = [];
    for (let i = 0; i < n; i++) {
      // Kroupa's rule for how many stars of each mass are born, in two pieces
      const m =
          rnd() < 0.73
            ? (0.1 ** -0.3 + rnd() * (0.5 ** -0.3 - 0.1 ** -0.3)) ** (1 / -0.3)
            : (0.5 ** -1.3 + rnd() * (top ** -1.3 - 0.5 ** -1.3)) ** (1 / -1.3),
        t = along(HEAT, m);
      list.push([ordinary(t) + 0.25 * bell(), t]);
    }
    // a few that have just burnt out: giants in old clusters, supergiants in young ones
    const late = Math.round(n * (c.age > 3e7 ? 0.004 : c.age > 2.5e6 ? 0.0012 : 0));
    for (let i = 0; i < late; i++)
      list.push(
        c.age > 3e7
          ? [0.6 + 0.7 * bell(), 4800 + 200 * bell()]
          : i % 3
            ? [-6.3 + 0.8 * bell(), 14000 + 12000 * rnd()]
            : [-5.4 + 0.6 * bell(), 3700 + 150 * bell()],
      );
    // the bright ones of a near cluster are real and stand in the catalogue already
    // (within 100 parsecs of us the catalogue has them all)
    const seen = c.far < 95 ? 99 : c.far < 3000 ? 12 - far : -99;
    for (const [m, t] of list.filter(l => l[0] > seen).sort((a, b) => a[0] - b[0])) {
      M.push(m);
      T.push(t);
    }
  }
  yield;
  const shape = c.old ? profile(c.rc, c.half, c.edge) : profile(c.half * 0.55, c.half, c.half * 5),
    n = M.length,
    size = shape.edge * 2.001,
    a = new Uint16Array(n * 4),
    axis = [bell(), bell(), bell()],
    len = length(axis) || 1;
  for (let i = 0; i < n; i++) {
    const r = shape.at(rnd()),
      z = rnd() * 2 - 1,
      w = rnd() * 6.2832,
      s = Math.sqrt(1 - z * z),
      p = [s * Math.cos(w) * r, s * Math.sin(w) * r, z * r],
      // a ball that turns is a little flat
      up = ((p[0] * axis[0] + p[1] * axis[1] + p[2] * axis[2]) / len / len) * (c.flat || 0);
    for (let k = 0; k < 3; k++)
      a[i * 4 + k] = Math.max(0, Math.min(65535, Math.round(((p[k] - axis[k] * up) / size + 0.5) * 65535)));
    a[i * 4 + 3] = Math.max(0, Math.min(255, Math.round((M[i] + 11) * 8))) | (codeOfKelvin(Math.max(2500, T[i])) << 8);
    if (i % 5000 === 4999) yield;
  }
  return { a, n, size };
}

/* ---- the glow ---- */
const glow = {
  vertexShader: `${COMMON}${LAMP}
    attribute vec3 at, c; attribute vec4 k; varying vec2 vP; varying vec4 vF; varying vec3 vC; varying float vMost;
    // k: apparent brightness of the light that is not drawn as stars, radius on the picture with half of the light, edge, strength
    void main(){
      gl_Position = vec4(2., 2., 2., 1.); vP = vec2(0.); vF = vec4(0.); vC = c;
      // a point of light may be as bright as a star; a patch is softer, or its middle would burn out into a flat disc
      vMost = mix(1.1, .16, smoothstep(1.2, 9., k.y / uDpr));
      vec4 v = viewMatrix * vec4(at, 1.); if (v.z > 0. || k.w <= 0.) return;
      float F = exp2(1.3287714 * (uFaint - k.x)) * k.w, q = 2.4 * uDpr, a2 = k.y * k.y + q * q;
      float top = F * q * q / a2; if (top < .03) return;
      float R = min(sqrt(max(sqrt(F * q * q * a2 / .03) - a2, q * q)), 2600.);
      vP = position.xy * R; vF = vec4(F * q * q * a2, a2, max(k.z, 6. * q), R);
      gl_Position = projectionMatrix * v; gl_Position.xy += vP / uRes * 2. * gl_Position.w; }`,
  fragmentShader: `${COMMON} varying vec2 vP; varying vec4 vF; varying vec3 vC; varying float vMost;
    void main(){
      float r2 = dot(vP, vP), r = sqrt(r2), f = vF.x / ((vF.y + r2) * (vF.y + r2)) * (1. - smoothstep(vF.z * .45, vF.z, r));
      f *= 1. - smoothstep(.6, 1., r / vF.w); f = max(0., f - .01);
      // the middle of a patch sets how bright it is, its outline follows the measured density: so it always has a heart
      float top = vF.x / (vF.y * vF.y), most = vMost * (1. - exp(-.9 * log2(1. + .1 * top) / vMost)),
        wide = smoothstep(1.05, .7, vMost), light = mix(vMost * (1. - exp(-.9 * log2(1. + .1 * f) / vMost)), most * pow(f / top, .7), wide);
      gl_FragColor = vec4(vC * light * (1. - smoothstep(.75, 1., r / vF.w)), 1.); }`,
};

export default {
  id: 'clusters',
  name: 'Star clusters',
  async make(U) {
    const { THREE } = U,
      data = await U.load('core/stars-clusters.json.gz?v=4', 'json'),
      stars = await new Promise(done => {
        const look = () => U.layers.get('stars')?.star && done(U.layers.get('stars'));
        look();
        U.on('layer', look);
      }),
      field = starfield(U),
      most = { low: 9000, medium: 24000, high: 70000 }[U.q.name] || 24000;
    U.items.kind('cluster', 'Star clusters', 45);

    const list = [
      ...data.old.map(([name, also, x, y, z, rank, text, rc, half, edge, mv, fe, flat, mass, dust]) => {
        const blue = fe < -1;
        return {
          old: true,
          id: name,
          name,
          also,
          at: [x, y, z],
          rank,
          text,
          rc,
          half,
          edge,
          mv,
          fe,
          flat,
          mass,
          dust,
          blue,
          stars: oldStars(mv, blue),
        };
      }),
      ...data.young.map(([name, also, x, y, z, rank, text, half, n, age, sure]) => ({
        id: name,
        name,
        also,
        at: [x, y, z],
        rank,
        text,
        half,
        n,
        age,
        sure,
      })),
    ];
    for (const c of list) {
      c.far = length(c.at);
      c.key = 'cluster:' + c.id;
      const pl = place(U.anchor(c.key, c.at)),
        within = +((c.half * PC) / LY).toPrecision(2);
      c.item = {
        id: c.key,
        name: c.name,
        also: c.also,
        kind: 'cluster',
        rank: c.rank,
        at: () => pl,
        r: c.half * (c.old ? 1.8 : 1.6) * PC,
        view: c.half * (c.old ? 6.5 : 3.4) * PC,
        colour: c.old ? '#f0d9b0' : '#b9cdf6',
        text:
          c.text ||
          (c.old
            ? `A ball of ${big(c.mass / 0.4)} old stars that the pull of all of them holds together. It is almost as old as the Milky Way.`
            : c.age < 2e7
              ? 'A group of very young stars, born together from one cloud of gas.'
              : 'A group of stars that were born together from one cloud of gas. In the end they will drift apart.'),
        facts: () => [
          ['Kind', c.old ? 'Ball of old stars (globular cluster)' : 'Open cluster'],
          ['Distance from the Sun', say(c.far * PC, 3)],
          c.old ? ['Stars', `about ${big(c.mass / 0.4)}`] : ['Stars', `about ${number(c.n)}${c.text ? '' : ' (estimated)'}`],
          ['Half of them within', `${within} light year${within === 1 ? '' : 's'} of the middle`],
          ...(c.old ? [['Mass', `${big(c.mass)} × the Sun`]] : []),
          ['Age', c.old ? 'about 11 to 13 billion years, like nearly all of its kind' : 'about ' + years(c.age)],
          ...(c.old ? [['Metals in its stars', `${+(100 * 10 ** c.fe).toPrecision(2)} percent of what the Sun has`]] : []),
        ],
        made: c.old
          ? 'Its size, shape, light and number of stars are measured. The single stars are generated to fit, and only the brightest of them are drawn.'
          : c.far < 95
            ? undefined
            : 'Its place, size and age are measured. The bright stars are real ones, as far as catalogues have them; the faint ones are generated to fit.',
      };
    }
    U.items.add(list.map(c => c.item));
    const old = list.filter(c => c.old),
      byStar = /^cluster:(.+)#(\d+)$/;
    /** One generated star of a cluster, as an item. */
    function member(c, i) {
      const s = field.read(c.set, i);
      return stars.star({
        id: `${c.key}#${i}`,
        name: `Star in ${the(c.name)}`,
        at: s.at,
        abs: s.abs,
        teff: s.teff,
        rank: 1,
        extra: {
          parent: c.key,
          made: 'This star is generated: its cluster is real, but nobody can tell its single stars apart this well.',
        },
      });
    }
    U.items.source({
      find(id) {
        const m = byStar.exec(id),
          c = m && list.find(x => x.id === m[1]);
        // some had another name in front once, and links from that time still name it
        if (!m) return id.startsWith('cluster:') ? list.find(x => x.also.includes(id.slice(8)))?.item || null : null;
        return c?.set && +m[2] < c.set.n ? member(c, +m[2]) : null;
      },
    });

    /* ---- the glows of the old ones ---- */
    const g = new THREE.InstancedBufferGeometry(),
      part = n => new THREE.InstancedBufferAttribute(new Float32Array(old.length * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('at', part(3));
    g.setAttribute('c', part(3));
    g.setAttribute('k', part(4));
    g.instanceCount = old.length;
    old.forEach((c, i) => g.attributes.c.array.set(tint(c.blue ? 5700 : 5000), i * 3));
    const glows = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...glow,
        uniforms: { ...U.u },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    glows.frustumCulled = false;

    /* ---- every picture ---- */
    const c0 = [0, 0, 0],
      rel = [0, 0, 0];
    let job = null, // the cluster whose stars are being made
      shown = true;
    function drop(c) {
      field.remove(c.set);
      c.set = null;
    }
    return {
      mid: glows,
      update(f) {
        for (let i = 0; i < 3; i++) c0[i] = U.cam.at.a.at[i] + U.cam.at.p[i] / PC;
        const home = length(c0),
          { at, k } = g.attributes,
          dpr = U.u.uDpr.value || 1;
        shown = U.layers.get('clusters')?.shown !== false;
        let want = null,
          best = 0;
        for (let j = 0; j < list.length; j++) {
          const c = list[j],
            x = c.at[0] - c0[0],
            y = c.at[1] - c0[1],
            z = c.at[2] - c0[2],
            d = Math.sqrt(x * x + y * y + z * z);
          c.d = d;
          const px = (c.half / Math.max(d, 1e-9)) * f.px, // half of the light is within so many pixels
            size = px / dpr,
            on = shown ? (c.old ? smooth(4, 13, size) : smooth(10, 24, size)) : 0;
          if (on > 0) {
            c.used = f.now;
            if (!c.set && c !== job?.c && size > best) [want, best] = [c, size];
          }
          let left = 1;
          if (c.set) {
            // fades in once it is made, and is forgotten some time after it was last seen
            c.k = Math.min(1, (c.k || 0) + (f.dt || 0.016) / 1.2);
            if (c.k < 1) U.wake(200);
            c.set.dim = on * c.k;
            if (c.old || c.n > 7000) {
              // only as many stars as can be told apart at this size, and all of them dimmer: the eye is dazzled by a crowd
              const i = Math.min(c.set.n - 1, Math.round(60 + 1.8 * size * size)),
                first = (c.set.a[3] & 255) / 8 - 11 + 5 * Math.log10(Math.max(d, 1e-3)) - 5;
              c.set.cut = i === c.set.n - 1 ? 99 : (c.set.a[i * 4 + 3] & 255) / 8 - 11;
              c.set.shift = Math.min(2 + 1.8 * smooth(0.6, 4, d / c.half), Math.max(0, 4 - first));
              if (c.old)
                left =
                  1 -
                  (1 - c.stars[Math.max(0, Math.min(c.stars.length - 1, Math.round((c.set.cut - TOP) / STEP)))].left) * c.set.dim;
            }
            if (!c.set.dim && f.now - c.used > U.keep(9000)) drop(c);
          }
          if (c.old) {
            const i = j,
              dust = c.dust * (1 - smooth(0.05, 0.75, home / c.far)); // the dust between us and it, which one leaves behind
            at.array[i * 3] = x;
            at.array[i * 3 + 1] = y;
            at.array[i * 3 + 2] = z;
            k.array[i * 4] = c.mv + 5 * Math.log10(Math.max(d, c.half * 0.3)) - 5 - 2.5 * Math.log10(Math.max(left, 1e-4)) + dust;
            k.array[i * 4 + 1] = px;
            k.array[i * 4 + 2] = Math.min(1e6, (Math.max(c.half * 4, Math.min(c.edge, c.half * 14)) / Math.max(d, 1e-9)) * f.px);
            // once its stars stand apart they carry its light alone: a patch of haze over them would hide them
            k.array[i * 4 + 3] = shown ? 1 - (c.set ? c.set.dim : 0) * smooth(10, 36, size) : 0;
            if (c.set && size > 36) k.array[i * 4 + 3] *= 1 - c.k;
          }
        }
        at.needsUpdate = k.needsUpdate = true;
        if (!job && want) job = { c: want, run: born(want, want.old ? most : Math.min(most, want.n)) };
        if (job) {
          const t = performance.now();
          let r;
          do r = job.run.next();
          while (!r.done && performance.now() - t < 3);
          U.wake(400);
          if (r.done) {
            const { c } = job,
              { a, n, size } = r.value;
            job = null;
            if (n) {
              c.k = 0;
              c.set = field.add({
                id: c.key,
                n,
                at: c.at.map(v => v - size / 2),
                size,
                a,
                dim: 0,
                dense: true,
                item: i => member(c, i),
              });
              c.set.dim = 0;
            } else
              c.set = field.add({
                id: c.key,
                n: 1,
                at: c.at,
                size: 1,
                a: new Uint16Array([0, 0, 0, 255]),
                dim: 0,
                item: () => null,
              });
          }
        }
      },
      labels(f, add) {
        if (!shown) return;
        for (const c of list) {
          const wide = c.half / Math.max(c.d || 1, 1e-6),
            // the famous ones are named from afar, all others only when they are near
            w = (c.rank > 63 ? c.rank * 0.72 - 12 : 0) + (c.rank * 0.3 + 34) * smooth(0.012, 0.09, wide);
          if (w < 15 || wide > 0.7) continue;
          for (let i = 0; i < 3; i++) rel[i] = (c.at[i] - c0[i]) * PC;
          add(c.item, Math.min(92, w), rel);
        }
      },
      pick(dir, angle) {
        let best = null;
        if (!shown) return null;
        for (const c of list) {
          const wide = c.half / Math.max(c.d, 1e-6);
          if (wide > 0.8 || (c.rank < 64 && wide < 0.003)) continue;
          const x = (c.at[0] - c0[0]) / c.d,
            y = (c.at[1] - c0[1]) / c.d,
            z = (c.at[2] - c0[2]) / c.d,
            off = Math.acos(Math.max(-1, Math.min(1, x * dir[0] + y * dir[1] + z * dir[2]))) - Math.asin(Math.min(1, wide));
          // its own stars and those in front of it are easier to hit than the whole
          const score = Math.max(angle * 0.55, off);
          if (score < angle && (!best || score < best.off || (score === best.off && c.d < best.d)))
            best = { item: c.item, off: score, km: c.d * PC, d: c.d };
        }
        return best;
      },
    };
  },
};
