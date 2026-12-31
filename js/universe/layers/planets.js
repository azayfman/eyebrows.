// The planets, their moons and the large bodies beyond Neptune.
import * as E from '../../astro/ephem.js';
import { SOL, length, place } from '../space.js';
import { COMMON, LAMP, SPOT } from '../glsl.js';
import { LOOK, axesOf, lockedAxes } from '../look/bodies.js';
import { makeSurface } from '../look/surface.js';

const { AU } = E,
  SUN_R = 695700,
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export default {
  id: 'planets',
  name: 'Planets and moons',
  make(U) {
    const { THREE } = U,
      near = new THREE.Group(),
      /** Every body: { id, item, r, H (brightness), parent, at (km from the Sun), axes, look } */
      bodies = [],
      byId = new Map(),
      add = o => {
        const b = {
          at: [0, 0, 0],
          rel: [0, 0, 0],
          pl: place(SOL, [0, 0, 0]),
          axes: null,
          px: 0,
          km: 1e24,
          sun: [1, 0, 0],
          surface: null,
          when: NaN,
          turned: NaN,
          ...o,
        };
        bodies.push(b);
        byId.set(b.id, b);
        return b;
      },
      // brightness from size and from how much light the ground throws back (astronomers' H, at 1 AU from both the Sun and the eye)
      H = (r, albedo) => 15.618 - 2.5 * Math.log10(albedo) - 5 * Math.log10(2 * r);

    /* ---- places ---- */
    const helioKm = (b, d, out) => {
      const v = E.helio(b.orbit, d);
      for (let i = 0; i < 3; i++) out[i] = v[i] * AU;
    };
    for (const p of E.PLANETS)
      add({
        id: p.id,
        name: p.n,
        kind: 'planet',
        r: p.r,
        orbit: p,
        place: helioKm,
        H: H(p.r, ALBEDO[p.id]),
        rank: 90,
        colour: p.c,
      });
    add({
      id: 'moon',
      name: 'The Moon',
      kind: 'moon',
      r: 1737.4,
      parent: 'earth',
      H: H(1737.4, 0.12),
      rank: 80,
      colour: '#c9c6c0',
      place(b, d, out) {
        const e = E.earthAt(d),
          m = E.moonVec(d);
        for (let i = 0; i < 3; i++) out[i] = (e[i] + m[i]) * AU;
      },
    });
    for (const m of E.MOONS)
      add({
        id: m[0],
        name: m[0],
        kind: 'moon',
        r: m[2],
        parent: m[1],
        H: H(m[2], ALBEDO[m[0]] || 0.5),
        rank: 60,
        colour: '#c0b8ac',
        place(b, d, out) {
          const p = where(byId.get(m[1]), d),
            v = E.satellite(m, d);
          for (let i = 0; i < 3; i++) out[i] = p[i] + v[i] * AU;
        },
      });
    /** km from the Sun. Worked out once for a moment. */
    function where(b, d) {
      if (b.when !== d) {
        b.place(b, d, b.at);
        b.when = d;
      }
      return b.at;
    }
    /** Axes of a body at a moment. */
    function axes(b, d) {
      if (b.turned === d) return b.axes;
      b.turned = d;
      b.axes = axesOf(b.id, d);
      if (!b.axes && b.parent) {
        const p = byId.get(b.parent),
          later = [0, 0, 0],
          here = where(b, d).slice(),
          home = where(p, d).slice();
        b.place(b, d + 0.001, later);
        const next = where(p, d + 0.001),
          move = later.map((v, i) => v - next[i] - (here[i] - home[i]));
        p.when = NaN;
        b.axes = lockedAxes(
          here.map((v, i) => home[i] - v),
          move,
          axes(p, d)[2],
        );
      }
      b.axes ||= [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
      return b.axes;
    }

    /* ---- items ---- */
    U.items.kind('planet', 'Planets', 10);
    U.items.kind('moon', 'Moons', 20);
    for (const b of bodies) {
      b.item = {
        id: b.id,
        name: b.name,
        kind: b.kind,
        r: LOOK[b.id]?.a || b.r,
        rank: b.rank,
        colour: b.colour,
        parent: b.parent || 'sun',
        at: d => {
          const p = where(b, d);
          for (let i = 0; i < 3; i++) b.pl.p[i] = p[i];
          return b.pl;
        },
      };
    }
    U.items.add(bodies.map(b => b.item));

    /* ---- points of light ---- */
    const n = bodies.length,
      geo = new THREE.BufferGeometry(),
      pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage),
      lamp = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage),
      tone = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    bodies.forEach((b, i) => {
      const c = new THREE.Color(b.colour),
        top = Math.max(c.r, c.g, c.b);
      tone.setXYZ(i, c.r / top, c.g / top, c.b / top);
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

    /* ---- every picture ---- */
    const turn = new THREE.Matrix4(),
      s = {
        rel: null,
        turn: new THREE.Quaternion(),
        eye: [0, 0, 0],
        km: 0,
        px: 0,
        sun: new THREE.Vector3(),
        sunWorld: [1, 0, 0],
        light: new THREE.Vector3(1, 0.985, 0.96),
        lightArray: [1, 0.985, 0.96],
        sunR: 0.005,
        under: [0, 0],
      },
      look = new THREE.Vector3(),
      best = { km: 1e24, item: null };
    /** The surface of a body that is drawn as a ball. */
    function drawBody(b, f) {
      const o = LOOK[b.id];
      if (!o) return;
      if (!b.surface) {
        b.surface = makeSurface(U, { id: b.id, ...o });
        near.add(b.surface.group);
      }
      const [x, y, z] = axes(b, f.d);
      turn.makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z));
      s.turn.setFromRotationMatrix(turn);
      s.rel = b.rel;
      s.eye[0] = -dot(b.rel, x);
      s.eye[1] = -dot(b.rel, y);
      s.eye[2] = -dot(b.rel, z);
      s.sunWorld = b.sun;
      s.sun.set(dot(b.sun, x), dot(b.sun, y), dot(b.sun, z));
      s.sunR = SUN_R / b.fromSun;
      s.km = b.km;
      s.px = b.px;
      // the place that the maps sharpen around: below the camera, moved towards where one looks
      const { a, c } = o,
        up = [s.eye[0] / a, s.eye[1] / a, s.eye[2] / c],
        n = length(up);
      look.set(0, 0, -1).applyQuaternion(U.cam.q);
      const l = [dot([look.x, look.y, look.z], x), dot([look.x, look.y, look.z], y), dot([look.x, look.y, look.z], z)],
        lift = Math.max(0, (l[0] * up[0] + l[1] * up[1] + l[2] * up[2]) / n + 1.0001),
        ahead = (Math.min(2, Math.sqrt(2 * lift)) * b.km * 0.7) / a,
        g = [0, 1, 2].map(i => up[i] / n + (l[i] - ((lift - 1) * up[i]) / n) * ahead);
      s.under[0] = Math.atan2(g[1], g[0]) / (2 * Math.PI) + 0.5;
      s.under[1] = 0.5 - Math.atan2(g[2], Math.hypot(g[0], g[1])) / Math.PI;
      b.surface.update(s, f);
    }
    /** km from the camera to the ground of a body. */
    function above(b, d) {
      const o = LOOK[b.id],
        far = length(b.rel);
      if (!o || far > b.r * 30) return far - (o?.a || b.r);
      const [x, y, z] = axes(b, d),
        e = [-dot(b.rel, x) / far, -dot(b.rel, y) / far, -dot(b.rel, z) / far],
        r = 1 / Math.sqrt((e[0] * e[0] + e[1] * e[1]) / (o.a * o.a) + (e[2] * e[2]) / (o.c * o.c)),
        q = [e[0] / (o.a * o.a), e[1] / (o.a * o.a), e[2] / (o.c * o.c)],
        l = length(q);
      return far - r - (b.surface ? b.surface.height([q[0] / l, q[1] / l, q[2] / l]) : 0);
    }
    return {
      near,
      bodies: byId,
      axes: (id, d = U.days()) => axes(byId.get(id), d),
      update(f) {
        best.km = 1e24;
        best.item = null;
        for (let i = 0; i < n; i++) {
          const b = bodies[i],
            p = where(b, f.d);
          for (let k = 0; k < 3; k++) b.pl.p[k] = p[k];
          U.rel(b.pl, b.rel);
          const far = length(b.rel),
            sun = (b.fromSun = length(p));
          for (let k = 0; k < 3; k++) b.sun[k] = -p[k] / sun;
          b.px = (b.r / Math.max(far, b.r)) * f.px;
          b.km = above(b, f.d);
          if (b.px > 0.35 && far < 1e13) drawBody(b, f);
          else if (b.surface) b.surface.group.visible = false;
          if (b.surface && b.px > 0.35) b.surface.group.visible = true;
          // full light when the Sun is behind the camera, little when it is behind the body
          const phase = -(b.sun[0] * b.rel[0] + b.sun[1] * b.rel[1] + b.sun[2] * b.rel[2]) / far,
            angle = Math.acos(Math.max(-1, Math.min(1, phase))),
            share = (Math.sin(angle) + (Math.PI - angle) * Math.cos(angle)) / Math.PI,
            mag = b.H + 5 * Math.log10((sun / AU) * (far / AU)) - 2.5 * Math.log10(Math.max(share, 1e-4)),
            solid = b.surface?.ready() ? Math.min(1, Math.max(0, (b.px - 1.2) / 3)) : 0;
          pos.setXYZ(i, b.rel[0], b.rel[1], b.rel[2]);
          lamp.setXYZ(i, mag, 1 - solid * solid * (3 - 2 * solid), b.r * 1.05);
          if (b.km < best.km && (b.kind !== 'moon' || U.chosen === b.item || U.target === b.item || b.km < b.r * 200)) {
            best.km = b.km;
            best.item = b.item;
          }
        }
        pos.needsUpdate = lamp.needsUpdate = true;
      },
      room: () => best,
    };
  },
};
/** Share of the light that a body throws back (geometric albedo). */
const ALBEDO = {
  mercury: 0.142,
  venus: 0.689,
  earth: 0.434,
  mars: 0.17,
  jupiter: 0.538,
  saturn: 0.499,
  uranus: 0.488,
  neptune: 0.442,
  pluto: 0.52,
};
