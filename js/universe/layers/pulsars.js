// Pulsars and magnetars: what is left of heavy stars, as wide as a city and heavier than the Sun. From afar faint points that blink;
// close up a tiny hot ball with field lines and two beams that turn with it.
import * as THREE from '../../../vendor/three.mjs';
import { COMMON, HEAT, LAMP, SPOT, dice } from '../glsl.js';
import { PC, amount, fromRaDec, place, say } from '../space.js';

const R = 12, // kilometres; the size of all of them is between 11 and 13
  LONG = 1600, // how many radii the beams can be followed
  // Two beams sweep past in every turn. Light that flashes more than three times a second is dangerous for some people, so none turns faster than this
  LEAST = 0.72,
  C = 299792.458;

/** The famous ones: what is written about them. */
const KNOWN = {
  'PSR J0534+2200': ['Crab Pulsar', 78, 'The core of the star whose explosion was seen in the year 1054. It turns thirty times a second and makes the whole Crab Nebula glow.'],
  'PSR J0835-4510': ['Vela Pulsar', 72, 'Turns eleven times a second in the middle of the Vela remnant. One of the brightest things in the sky in gamma rays.'],
  'PSR J0633+1746': ['Geminga', 58, 'A close pulsar that hardly shows in radio light. It was a riddle for twenty years, seen only in gamma rays.'],
  'PSR J1921+2153': ['First Pulsar', 60, 'Jocelyn Bell found it in 1967. Its beat was so even that it was called LGM-1 at first, for little green men.', ['LGM-1', 'CP 1919', "Bell's Pulsar"]],
  'PSR J1915+1606': ['Hulse–Taylor Pulsar', 58, 'Circles another dead star in less than eight hours. Its orbit shrinks just as Einstein foretold, because it sends out gravitational waves.', ['Hulse-Taylor binary']],
  'PSR J0737-3039A': ['Double Pulsar', 58, 'The only known pair in which both are pulsars. They circle each other in two and a half hours.'],
  'PSR J1748-2446ad': ['Fastest Pulsar', 58, 'Turns 716 times a second, the fastest known. A point on its equator moves at almost a quarter of the speed of light.'],
  'PSR J0437-4715': ['Closest millisecond pulsar', 50, 'The closest and brightest of the pulsars that turn hundreds of times a second. It keeps time as well as the best clocks.'],
  'PSR J1959+2048': ['Black Widow Pulsar', 54, 'Its wind is slowly blowing away the small star that circles it.'],
  'PSR J0740+6620': ['Heaviest Pulsar', 50, 'A little more than twice as heavy as the Sun, close to the point where it would become a black hole.'],
  'PSR J1300+1240': ['Lich', 54, 'The first planets outside our solar system were found around this pulsar, in 1992.'],
  'PSR J1808-2024': ['SGR 1806-20', 56, 'A magnetar. In December 2004 a crack in its crust sent out more energy in a fifth of a second than the Sun in 250,000 years; the flash reached the Earth’s upper air.'],
  'PSR J1745-2900': ['Magnetar at the Galactic Centre', 52, 'A magnetar less than half a light year from the black hole in the middle of our galaxy.'],
  'PSR J1809-1943': ['XTE J1810-197', 44, 'The first magnetar from which radio pulses were heard.'],
  'PSR J1935+2154': ['SGR 1935+2154', 54, 'A magnetar. In April 2020 it sent out a flash of radio waves like those that reach us from far galaxies: the first hint of where such flashes come from.'],
  'PSR J1818-1607': ['Swift J1818.0-1607', 48, 'One of the youngest magnetars known, only a few hundred years old. It showed itself with a burst of X-rays in March 2020.'],
  'Hercules X-1': ['Hercules X-1', 52, 'It circles the star HZ Herculis in 41 hours and tears gas off it. The gas falls on its magnetic poles, which glow in X-rays and sweep past us as it turns.'],
  'Vela X-1': ['Vela X-1', 50, 'It circles the blue supergiant GP Velorum in nine days and catches some of its wind. The gas falls on its magnetic poles, which glow in X-rays.'],
}; // prettier-ignore

const BODY = [
  `#include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vN, vP; void main(){ vN = position; vec4 p = modelViewMatrix * vec4(position, 1.); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * p;
  #include <logdepthbuf_vertex>
  }`,
  `#include <common>
  #include <logdepthbuf_pars_fragment>
  ${COMMON}
  uniform sampler3D uNoise; uniform vec3 uAxis, uTone; uniform float uMag, uShow; varying vec3 vN, vP;
  void main(){
  #include <logdepthbuf_fragment>
    vec3 n = normalize(vN), v = normalize(-vP); float c = max(0., dot(normalize(mat3(uTurn0, uTurn1, uTurn2) * n), v)), m = abs(dot(n, uAxis));
    vec4 a = texture(uNoise, n * .8), b = texture(uNoise, n * 3.1 + a.r * .2);
    float cap = smoothstep(.90, .985, m), crack = smoothstep(.62, .85, a.g * .5 + b.g * .6);
    vec3 col = uTone * (.55 + .5 * a.b + .5 * b.g) + vec3(.75, .9, 1.) * cap * 2.4 + vec3(1., .55, .95) * crack * uMag * 1.8;
    gl_FragColor = vec4(col * (.45 + .75 * c + .5 * pow(1. - c, 3.)) * uShow, 1.); }`,
];

// Beams and haze. The sum along a line of sight is worked out at once: seen from the star, the line sweeps over directions, and where it
// comes closest to the axis of a beam it picks up a bell-shaped piece of it. So there are no steps, no grain and no edges
const GLOW = [
  `#include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vP; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * p;
  #include <logdepthbuf_vertex>
  }`,
  `#include <common>
  #include <logdepthbuf_pars_fragment>
  ${COMMON}
  uniform sampler3D uNoise; uniform vec3 uAt, uSpin, uTone; uniform float uAngle, uTilt, uWide, uBend, uMag, uShow, uFlowing; varying vec3 vP;
  vec3 around(vec3 v, vec3 k, float a){ float c = cos(a); return v * c + cross(k, v) * sin(a) + k * dot(k, v) * (1. - c); }
  float erfc_(float x){ return .5 - .5 * tanh(x * 1.2); }
  void main(){
  #include <logdepthbuf_fragment>
    vec3 d = normalize(vP), e = -uAt / ${R.toFixed(1)}; // the eye, seen from the star, in radii of it
    float b = dot(e, d); vec3 q = e - d * b; float h = max(length(q), .02), away = length(e); vec3 up = q / h, side = abs(uSpin.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.);
    float from = atan(b, h), hit = h < 1. && b < 0. ? atan(-sqrt(1. - h * h), h) : 1.5707; // from the eye to the surface or to the end
    vec3 flat_ = normalize(cross(uSpin, side)), L = vec3(0.);
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? 1. : -1., a = uAngle, x = 0., C = 0., far = 1.; vec3 m = vec3(0.);
      // what is farther out left the star earlier, when it had not turned as far: the beam bends back
      for (int k = 0; k < 3; k++) { m = s * (uSpin * cos(uTilt) + around(flat_, uSpin, a) * sin(uTilt)); float A = dot(m, up), B = dot(m, d); C = sqrt(A * A + B * B); x = atan(B, A); far = min(h / max(cos(x), .004), ${LONG.toFixed(1)}); a = uAngle - min(far * uBend, 2.5); }
      float off = acos(clamp(C, 0., 1.)); if (off > uWide * 3.6) continue;
      float w = uWide / sqrt(max(C, .05)), in_ = erfc_((from - x) / w) * erfc_((x - hit) / w);
      // hollow, with fine rays inside and clouds of particles that run outwards
      float o = off / uWide, ray = .6 + .8 * texture(uNoise, vec3(o * .16 + s, x * .7, .3)).g, puff = .7 + .6 * texture(uNoise, vec3(log(far + 1.) * .45 - uFlowing, o * .03, .5 * s)).r;
      float prof = exp(-o * o * 1.3) * (.62 + .9 * o * o) + .05 * exp(-o * o * .35), fade = pow(1. + far / 26., -1.05) * (1. - smoothstep(${(LONG * 0.2).toFixed(1)}, ${LONG.toFixed(1)}, far)) * smoothstep(.9, 2., far);
      L += mix(vec3(.50, .72, 1.), uTone, .3) * in_ * prof * ray * puff * fade * .62 / (1. + .5 / h);
    }
    // soft light around the ball, and a thin haze where the field holds particles
    float edge = max(h - 1., 0.), ring = h < 1. && b < 0. ? 0. : 1.;
    L += uTone * ring * (.85 * exp(-edge * 5.) + .16 / (1. + edge * edge * 1.4) + .012 / (1. + edge * .12)) * (1. - smoothstep(60., 220., h)) * (b < 0. ? 1. : exp(-away));
    gl_FragColor = vec4(min(L, vec3(5.)) * uShow, 1.); }`,
];

// Field lines: thin bright threads that leave the ball near one pole and come back near the other
const LINES = [
  `#include <common>
  #include <logdepthbuf_pars_vertex>
  ${COMMON}
  attribute vec4 a, b; attribute vec2 k; varying float vS, vA; varying vec2 vK;
  void main(){ vec4 p = modelViewMatrix * vec4(a.xyz, 1.), q = modelViewMatrix * vec4(b.xyz, 1.); vS = 0.; vA = 0.; vK = k;
    if (p.z > -1e-4 || q.z > -1e-4) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vec4 P = projectionMatrix * p, Q = projectionMatrix * q; vec2 d = (Q.xy / Q.w - P.xy / P.w) * uRes; d = dot(d, d) > 1e-12 ? normalize(d) : vec2(1., 0.);
    float w = uDpr * 1.1 + 1.; gl_Position = mix(P, Q, position.x); gl_Position.xy += vec2(-d.y, d.x) * position.y * 2. * w / uRes * gl_Position.w; vS = position.y * w; vA = mix(a.w, b.w, position.x);
  #include <logdepthbuf_vertex>
  }`,
  `#include <common>
  #include <logdepthbuf_pars_fragment>
  ${COMMON}
  uniform vec3 uTone; uniform float uShow, uMag, uFlowing; varying float vS, vA; varying vec2 vK;
  void main(){
  #include <logdepthbuf_fragment>
    float w = uDpr * 1.1 + 1., e = 1. - smoothstep(w - 1.6, w, abs(vS)), run = fract(vA * 1.5 - uFlowing * 1.6 + vK.y);
    float l = (.16 + .84 * pow(run, 9.)) * smoothstep(0., .04, vA) * smoothstep(1., .96, vA);
    gl_FragColor = vec4(mix(vec3(.42, .62, 1.), uTone, .4) * e * l * vK.x * (.5 + uMag * .9) * uShow, 1.); }`,
];

/** Everything around one pulsar, for the near picture; made once and dressed for whichever is close. */
function body(U, noise) {
  const group = new THREE.Group(),
    turning = new THREE.Group(),
    u = {
      ...U.u,
      uNoise: { value: noise },
      uAxis: { value: new THREE.Vector3(0, 0, 1) },
      uSpin: { value: new THREE.Vector3(0, 0, 1) },
      uAt: { value: new THREE.Vector3() },
      uTone: { value: new THREE.Vector3(0.6, 0.78, 1) },
      uAngle: { value: 0 },
      uTilt: { value: 0.7 },
      uWide: { value: 0.09 },
      uBend: { value: 0 },
      uMag: { value: 0 },
      uShow: { value: 1 },
      uFlowing: { value: 0 },
      uTurn0: { value: new THREE.Vector3() },
      uTurn1: { value: new THREE.Vector3() },
      uTurn2: { value: new THREE.Vector3() },
    },
    ball = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 40),
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: BODY[0],
        fragmentShader: 'precision highp sampler3D; uniform vec3 uTurn0, uTurn1, uTurn2;\n' + BODY[1],
      }),
    ),
    glow = new THREE.Mesh(
      new THREE.SphereGeometry(LONG * 1.02, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: GLOW[0],
        fragmentShader: 'precision highp sampler3D;\n' + GLOW[1],
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        transparent: true,
      }),
    ),
    seg = [],
    k = [];
  // r = L sin² of the angle from the pole: the lines of a bar magnet
  for (const [L, n, light] of [
    [3.2, 10, 0.9],
    [6, 12, 0.7],
    [12, 12, 0.5],
    [26, 10, 0.34],
    [60, 8, 0.2],
  ])
    // prettier-ignore
    for (let i = 0; i < n; i++) {
      const f = ((i + (L % 1.7)) / n) * 2 * Math.PI,
        t0 = Math.asin(Math.sqrt(0.99 / L)),
        N = 44,
        at = j => {
          const t = t0 + ((Math.PI - 2 * t0) * j) / N,
            s = L * Math.sin(t) ** 2;
          return [s * Math.sin(t) * Math.cos(f), s * Math.sin(t) * Math.sin(f), s * Math.cos(t), j / N];
        };
      for (let j = 0; j < N; j++) {
        seg.push(...at(j), ...at(j + 1));
        k.push(light, (i * 0.381966) % 1);
      }
    }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  const all = new THREE.InstancedInterleavedBuffer(new Float32Array(seg), 8);
  g.setAttribute('a', new THREE.InterleavedBufferAttribute(all, 4, 0));
  g.setAttribute('b', new THREE.InterleavedBufferAttribute(all, 4, 4));
  g.setAttribute('k', new THREE.InstancedBufferAttribute(new Float32Array(k), 2));
  const lines = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: LINES[0],
      fragmentShader: LINES[1],
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      side: THREE.DoubleSide,
    }),
  );
  lines.frustumCulled = glow.frustumCulled = false;
  lines.renderOrder = 6;
  glow.renderOrder = 5;
  turning.add(ball, lines);
  group.add(turning, glow);
  group.scale.setScalar(R);
  group.visible = false;
  const spin = new THREE.Vector3(),
    e = new THREE.Vector3(),
    up = new THREE.Vector3(0, 0, 1),
    q1 = new THREE.Quaternion(),
    q2 = new THREE.Quaternion(),
    m3 = new THREE.Matrix3(),
    m4 = new THREE.Matrix4();
  let angle = 0;
  return {
    group,
    dress(p) {
      const rnd = dice(p.name);
      const z = rnd() * 1.6 - 0.8,
        f = rnd() * 6.2832;
      spin.set(Math.sqrt(1 - z * z) * Math.cos(f), Math.sqrt(1 - z * z) * Math.sin(f), z);
      p.spin = [spin.x, spin.y, spin.z];
      u.uTilt.value = 0.45 + rnd() * 0.75;
      u.uMag.value = p.mag ? 1 : 0;
      // the opening of the beam gets narrower the slower it turns (Rankin 1993), here never too thin to be seen
      u.uWide.value = Math.min(0.12, Math.max(0.055, 0.07 / Math.sqrt(p.p)));
      if (p.mag) u.uTone.value.set(0.92, 0.6, 1);
      else u.uTone.value.set(0.56 + 0.1 * rnd(), 0.76, 1);
      // radians that the star turns while light crosses one radius of it
      u.uBend.value = (2 * Math.PI * R) / C / p.p;
      p.tilt = u.uTilt.value;
      angle = rnd() * 6.28;
    },
    update(f, p, rel, show) {
      angle = (angle + (2 * Math.PI * Math.min(f.dt, 0.1)) / Math.max(p.p, LEAST)) % (2 * Math.PI);
      group.position.set(rel[0], rel[1], rel[2]);
      u.uAt.value.copy(group.position);
      u.uSpin.value.copy(spin);
      u.uAngle.value = angle;
      u.uShow.value = show;
      u.uFlowing.value = (u.uFlowing.value + f.dt * 0.12) % 1;
      // the ball and its lines: the magnet's axis z is tilted against the axis on which it turns, as in GLOW
      const side = Math.abs(spin.y) < 0.9 ? e.set(0, 1, 0) : e.set(1, 0, 0),
        flat = side.crossVectors(spin, side).normalize().applyAxisAngle(spin, angle),
        axis = flat.multiplyScalar(Math.sin(u.uTilt.value)).addScaledVector(spin, Math.cos(u.uTilt.value));
      q2.setFromUnitVectors(up, axis);
      turning.quaternion.copy(q2).multiply(q1.setFromAxisAngle(up, angle));
      m3.setFromMatrix4(m4.makeRotationFromQuaternion(turning.quaternion));
      u.uTurn0.value.fromArray(m3.elements, 0);
      u.uTurn1.value.fromArray(m3.elements, 3);
      u.uTurn2.value.fromArray(m3.elements, 6);
    },
  };
}

export default {
  id: 'pulsars',
  name: 'Pulsars',
  async make(U) {
    const [rows, { noiseBox }] = await Promise.all([
        U.load('core/milkyway-pulsars.json.gz?v=4', 'json'),
        import('../look/cloud.js'),
      ]),
      n = rows.length,
      at = new Float32Array(n * 3),
      a = new Float32Array(n * 4),
      list = rows.map((r, i) => {
        const known = KNOWN[r[0]],
          p = {
            i,
            name: r[0],
            title: known?.[0] || (r[8] & 2 && r[1][0]) || r[0],
            also: [...(known ? [...(known[3] || []), r[0]] : []), ...r[1], ...(r[8] & 2 ? [r[0]] : [])],
            rank: known?.[1] || (r[8] & 2 ? 30 : 6),
            text: known?.[2],
            at: r[0] === 'PSR J0534+2200' ? fromRaDec(83.633, 22.0145, 2000) : fromRaDec(r[2], r[3], r[4]),
            pc: r[4],
            sure: !r[5],
            p: r[6],
            slow: r[7],
            pair: !!(r[8] & 1),
            mag: !!(r[8] & 2),
            crowd: !!(r[8] & 8), // dozens of them in one cluster: their names would cover it
            // the star cluster that it is in, or what else is left of the star that it was
            place: r[9] && [
              r[8] & 40 ? 'Star cluster' : r[8] & 16 ? 'Perhaps from the same star' : 'Left of the same star',
              r[9],
            ],
          };
        at.set(p.at, i * 3);
        // visible light of a cooling neutron star is very weak; young ones are brighter
        const power = (3.95e46 * p.slow) / p.p ** 3; // erg a second lost by the turning
        a.set(
          [
            Math.min(9, Math.max(1, 9 - 0.9 * Math.log10(Math.max(1, power / 1e33)))),
            Math.max(p.p, LEAST),
            (i * 0.618034) % 1,
            p.mag ? 1 : 0,
          ],
          i * 4,
        );
        return p;
      }),
      byName = new Map();
    for (const p of list) for (const t of [p.name, p.title, ...p.also]) if (!byName.has(t)) byName.set(t, p);
    const lap = p =>
      p.p < 0.1 ? `${(p.p * 1000).toFixed(2)} thousandths of a second` : `${p.p.toFixed(p.p < 1 ? 3 : 2)} seconds`;
    const items = new Map(),
      item = p => {
        if (items.has(p)) return items.get(p);
        const pl = place(U.anchor(p.name, p.at)),
          age = p.slow > 0 ? p.p / (2 * p.slow) / 3.156e7 : 0,
          field = p.slow > 0 ? 3.2e19 * Math.sqrt(p.p * p.slow) : 0,
          it = {
            id: p.title === 'Crab Pulsar' || p.title === 'Vela Pulsar' ? p.title : p.name,
            name: p.title,
            also: p.also,
            kind: p.mag ? 'magnetar' : 'pulsar',
            rank: p.rank,
            at: () => pl,
            r: R,
            view: R * 34,
            from: () => (p.spin ? [p.spin[1] * 0.9 + p.spin[0] * 0.25, -p.spin[0] * 0.9 + p.spin[1] * 0.25, p.spin[2] * 0.25 + 0.2] : null),
            get up() {
              return p.spin || [0, 0, 1];
            },
            colour: p.mag ? '#d9a6ff' : '#9cc4ff',
            text:
              p.text ||
              (p.mag
                ? 'A magnetar: the dead core of a star with the strongest magnetic field known. At half the distance of the Moon it would wipe every bank card on the Earth.'
                : p.p < 0.03
                  ? 'The dead core of a star, heavier than the Sun and as wide as a city. Matter from a partner has spun it up to hundreds of turns a second.'
                  : 'The dead core of a star, heavier than the Sun and as wide as a city. It turns like a lighthouse and sends out two beams.'),
            facts: () => {
              const w = U.layers.get('worlds'),
                own = w?.systems?.find(s => s.id === p.name);
              return [
              ['One turn takes', lap(p)],
              ['Distance', p.sure ? say(p.pc * PC, 3) : `about ${say(p.pc * PC, 2)} (estimated from its radio waves)`],
              ...(p.place ? [p.place] : []),
              ['Width', 'about 24 km'],
              ...(age ? [['Age, from how it slows down', `about ${amount(age)} years`]] : []),
              ...(field ? [['Magnetic field', `about ${amount(field / 0.5)} times that of the Earth`]] : []),
              // where planets are known they are what the catalogue means, unless a second sun is known as well
              ...(p.pair && (!own || own.pair) ? [['Partner', 'yes, another star circles with it']] : []),
              ...(own ? [['Known planets', `${own.planets.length}: ${own.planets.map((_, i) => w.item(own, i).name).join(', ')}`]] : []),
              ...(p.p < LEAST ? [['Shown here', `${+(LEAST / p.p).toPrecision(2)} times slower than it really turns, because fast flashing is harmful to some people`]] : []),
              ];
            },
            made: 'Place, turning and field are measured. The tilt of the beams is chosen, and beams and field lines are drawn so that they can be seen.',
          }; // prettier-ignore
        items.set(p, it);
        it.pulsar = p;
        return it;
      };
    U.items.kind('pulsar', 'Pulsars', 60);
    U.items.kind('magnetar', 'Magnetars', 61);
    const own = list.filter(p => p.rank > 40),
      rest = [...list].filter(p => p.rank <= 40).sort((x, y) => y.rank - x.rank || x.pc - y.pc),
      of = { pulsar: rest.filter(p => !p.mag), magnetar: rest.filter(p => p.mag) };
    U.items.add(own.map(item));
    U.items.source({
      // (those with planets were stars of their own once: "host:PSR B1257+12")
      find: id => (byName.has(id.replace(/^host:/, '')) ? item(byName.get(id.replace(/^host:/, ''))) : null),
      named: {
        n: rest.length,
        of: i => [rest[i].title, ...rest[i].also, rest[i].name],
        rank: i => rest[i].rank,
        item: i => item(rest[i]),
      },
      kinds: { pulsar: of.pulsar.length, magnetar: of.magnetar.length },
      list: (kind, from, many) => of[kind].slice(from, from + many).map(item),
    });

    const g = new THREE.BufferGeometry(),
      uEye = { value: new THREE.Vector3() },
      uOff = { value: new THREE.Vector4(0, 0, 0, -1) };
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('a', new THREE.BufferAttribute(a, 4));
    const points = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...U.u, uEye, uOff },
          vertexShader: `${COMMON}${LAMP}${HEAT}
            attribute vec4 a; uniform vec3 uEye; uniform vec4 uOff; varying vec3 vC;
            void main(){
              vec3 p = position - uEye; if (float(gl_VertexID) == uOff.w) p = uOff.xyz; // the close one needs its exact place; 0, 0, 0 hides it
              float d = length(p); vec2 l = lamp(a.x + 5. * log2(max(d, 1e-12)) * .30103 - 5.); l.y *= steady(d);
              float turn = abs(fract(uTime / a.y + a.z) * 2. - 1.); l.y *= .55 + .75 * exp(-40. * turn * turn) + .75 * exp(-40. * (1. - turn) * (1. - turn));
              vC = mix(vec3(.62, .8, 1.), vec3(.9, .62, 1.), a.w) * l.y; gl_PointSize = l.x; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
              if (l.y <= 0. || d == 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
          fragmentShader: `${SPOT} varying vec3 vC; void main(){ gl_FragColor = vec4(vC * spot(gl_PointCoord), 1.); }`,
          blending: THREE.AdditiveBlending,
          depthTest: false,
          depthWrite: false,
          transparent: true,
        }),
      ),
      close = [],
      rel = [0, 0, 0];
    points.frustumCulled = false;
    let near = null,
      look = null,
      dressed = null,
      best = null,
      turn = 0,
      seen = 1e30;
    return {
      mid: points,
      near: (near = new THREE.Group()),
      list,
      item,
      update(f) {
        const eye = U.cam.at,
          x = eye.a.at[0] + eye.p[0] / PC,
          y = eye.a.at[1] + eye.p[1] / PC,
          z = eye.a.at[2] + eye.p[2] / PC;
        uEye.value.set(x, y, z);
        points.visible = Math.hypot(x, y, z) < 3e5;
        // which ones are close is looked up now and then
        if (turn++ % 12 === 0 && points.visible) {
          for (const c of close) c.d = 1e30;
          for (let i = 0; i < n; i++) {
            const d = (at[i * 3] - x) ** 2 + (at[i * 3 + 1] - y) ** 2 + (at[i * 3 + 2] - z) ** 2;
            let j = close.length < 12 ? close.length : 11;
            if (close.length === 12 && d >= close[11].d) continue;
            if (close.length < 12) close.push({ d: 1e30, p: null });
            while (j > 0 && close[j - 1].d > d) {
              close[j].d = close[j - 1].d;
              close[j].p = close[j - 1].p;
              j--;
            }
            close[j].d = d;
            close[j].p = list[i];
          }
        }
        const aim = U.target?.pulsar;
        best = aim || (close[0]?.d < 0.01 ? close[0].p : null);
        seen = 1e30;
        uOff.value.w = -1;
        if (best) {
          U.rel(item(best).at(), rel);
          seen = Math.hypot(rel[0], rel[1], rel[2]);
          uOff.value.set(rel[0] / PC, rel[1] / PC, rel[2] / PC, best.i);
        }
        const px = (R / Math.max(seen, R)) * f.px,
          show = Math.min(1, Math.max(0, (px * LONG * 0.1 - 3) / 12));
        if (best && show > 0) {
          if (!look) near.add((look = body(U, noiseBox(U))).group);
          if (dressed !== best) look.dress((dressed = best));
          look.update(f, best, rel, show);
          look.group.visible = true;
          U.stir();
        } else if (look) look.group.visible = false;
        // the ball itself takes over from the point
        if (px > 1.5) uOff.value.set(0, 0, 0, best.i);
      },
      room: () => (best && seen < R * 1e5 ? { km: seen - R, item: item(best) } : null),
      labels(f, add) {
        for (const c of close)
          if (c.p && c.d < (c.p.crowd ? 1 : 900)) add(item(c.p), Math.max(2, c.p.rank * 0.6 - Math.sqrt(c.d)));
        if (best) add(item(best), best.rank);
      },
      pick(dir, angle) {
        let got = null;
        for (const c of close) {
          if (!c.p || c.d > (c.p.crowd ? 1 : 2500)) continue;
          const r = U.rel(item(c.p).at(), [0, 0, 0]),
            km = Math.hypot(...r),
            off = Math.max(
              0,
              Math.acos(Math.min(1, (r[0] * dir[0] + r[1] * dir[1] + r[2] * dir[2]) / km)) - Math.asin(Math.min(1, R / km)),
            );
          if (off < angle && (!got || off < got.off)) got = { item: item(c.p), off, km };
        }
        return got;
      },
    };
  },
};
