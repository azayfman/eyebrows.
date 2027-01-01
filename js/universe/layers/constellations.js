// The 88 constellations: figures between the real places of their stars, so that they come apart when one leaves the Sun, and the
// official borders of the one that is chosen. See docs/universe/stars.md.
import { COMMON } from '../glsl.js';
import { LY, PC, fromRaDec, length, place } from '../space.js';

const MONTHS = 'January February March April May June July August September October November December'.split(' '),
  // parsecs from the Sun: from here on the figures fade, and there they are gone. At other suns they would only be a web of lines
  FADE = [0.5, 1.6],
  smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  },
  norm = v => {
    const n = length(v) || 1;
    return v.map(x => x / n);
  };

// A line on the screen from one place to another. It ends shortly before its stars, and its light is a thin core in a wide soft glow.
const line = {
  vertexShader: `${COMMON}
    attribute vec3 a, b; attribute float k; uniform float uGap; varying vec2 vP; varying float vL, vK;
    void main(){
      vec3 p = (viewMatrix * vec4(a, 1.)).xyz, q = (viewMatrix * vec4(b, 1.)).xyz; float cp = 0., cq = 0., least = -.1 * max(length(p), length(q));
      gl_Position = vec4(2., 2., 2., 1.); vK = k; vP = vec2(0.); vL = 0.;
      if (k <= 0. || (p.z > least && q.z > least)) return;
      // the part behind the camera is cut off
      if (p.z > least) { p = mix(q, p, (q.z - least) / (q.z - p.z)); cp = 1e4; }
      if (q.z > least) { q = mix(p, q, (p.z - least) / (p.z - q.z)); cq = 1e4; }
      vec4 P = projectionMatrix * vec4(p, 1.), Q = projectionMatrix * vec4(q, 1.);
      vec2 s = P.xy / P.w * uRes * .5, e = Q.xy / Q.w * uRes * .5; vec2 way = e - s; float n = length(way); if (n < .5) return; way /= n;
      float w = 7. * uDpr; vec2 across = vec2(-way.y, way.x), at = mix(s, e, position.x) + across * position.y * w;
      vP = vec2(position.x * n, position.y * w); vL = n;
      // how far this end is from the star: added to the way along the line, so that an end that was cut off shows no gap
      vP.x += cp; vL += cp + cq;
      gl_Position = vec4(at / uRes * 2., 0., 1.); }`,
  fragmentShader: `${COMMON} uniform vec3 uTint; uniform float uGap, uMost; varying vec2 vP; varying float vL, vK;
    void main(){
      float y = abs(vP.y) / uDpr, e = min(vP.x, vL - vP.x) / uDpr, gap = min(uGap, vL / uDpr * .22);
      float ends = uGap > 0. ? smoothstep(gap, gap * 1.8 + 3., e) : 1., core = exp(-y * y * 3.4), glow = .09 * exp(-y * y * .085) * (1. - smoothstep(5., 7., y));
      gl_FragColor = vec4(uTint * uMost * vK * ends * (core + glow), 1.); }`,
};

export default {
  id: 'constellations',
  name: 'Constellations',
  async make(U) {
    const { THREE } = U,
      data = await U.load('core/stars-figures.json.gz?v=3', 'json'),
      group = new THREE.Group();
    // the stars know their own places; they may still be on their way
    const stars = await new Promise(done => {
      const look = () => U.layers.get('stars')?.placeOf && done(U.layers.get('stars'));
      look();
      U.on('layer', look);
    });
    U.items.kind('constellation', 'Constellations', 40);

    /* ---- figures ---- */
    const figures = Object.entries(data).map(([id, c], no) => {
      const lines = [],
        members = new Map();
      for (const l of c.lines)
        for (let i = 0; i < l.length; i++) {
          const at = members.get(l[i]) || stars.placeOf(l[i]);
          if (!at) continue;
          members.set(l[i], at);
          if (i && members.has(l[i - 1])) lines.push([members.get(l[i - 1]), at]);
        }
      // the middle: the mean direction, and half of the stars are closer than it
      const all = [...members.values()],
        dir = norm([0, 1, 2].map(i => all.reduce((s, v) => s + norm(v)[i], 0))),
        far = all.map(length).sort((a, b) => a - b),
        d = far[far.length >> 1],
        at = dir.map(v => v * d),
        wide = Math.max(
          ...all.map(v =>
            Math.acos(
              Math.min(
                1,
                norm(v).reduce((s, x, i) => s + x * dir[i], 0),
              ),
            ),
          ),
        );
      // its name stands where it covers neither bright stars nor lines: the best of some places around the middle
      const side = norm([-dir[1], dir[0], 0]),
        up = [dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]],
        dots = [
          ...[...members].filter(([hip]) => stars.brightness(hip) < 3.2).map(([, v]) => norm(v)),
          ...lines.flatMap(([p, q]) => [0.25, 0.5, 0.75].map(t => norm(norm(p).map((v, i) => v + (norm(q)[i] - v) * t)))),
        ];
      let sign = dir,
        best = -9;
      for (let y = -3; y <= 3; y++)
        for (let x = -2; x <= 2; x++) {
          const v = norm(dir.map((a, i) => a + (side[i] * x * 0.22 + up[i] * y * 0.25) * wide));
          // names are wide and low: what lies beside them is closer than what lies above
          const free = Math.min(
            0.07,
            ...dots.map(p => {
              const e = p.map((a, i) => a - v[i]),
                along = e[0] * side[0] + e[1] * side[1] + e[2] * side[2];
              return Math.hypot(along * 0.45, e[0] * up[0] + e[1] * up[1] + e[2] * up[2]);
            }),
          );
          const worth = free - 0.24 * Math.hypot(x * 0.22, y * 0.25);
          if (worth > best) [best, sign] = [worth, v];
        }
      return { id, no, c, lines, members, dir, at, sign: sign.map(v => v * d), far, d, wide, k: 0 };
    });
    const total = figures.reduce((n, g) => n + g.lines.length, 0),
      quad = [0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0],
      strip = many => {
        const g = new THREE.InstancedBufferGeometry(),
          part = n => new THREE.InstancedBufferAttribute(new Float32Array(many * n), n).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(quad), 3));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        for (const [name, n] of [
          ['a', 3],
          ['b', 3],
          ['k', 1],
        ])
          g.setAttribute(name, part(n));
        g.instanceCount = 0;
        const uniforms = {
            ...U.u,
            uTint: { value: new THREE.Vector3(0.5, 0.43, 0.95) },
            uGap: { value: 4 },
            uMost: { value: 1 },
          },
          mesh = new THREE.Mesh(
            g,
            new THREE.ShaderMaterial({
              ...line,
              uniforms,
              transparent: true,
              blending: THREE.AdditiveBlending,
              depthTest: false,
              depthWrite: false,
              side: THREE.DoubleSide,
            }),
          );
        mesh.frustumCulled = false;
        mesh.renderOrder = -1;
        group.add(mesh);
        return { g, uniforms, mesh };
      },
      lines = strip(total);

    /* ---- borders: only those of the chosen one ---- */
    const longest = Math.max(...figures.map(g => g.c.borders.reduce((n, b) => n + b.length, 0))),
      borders = strip(longest);
    borders.uniforms.uGap.value = 0;
    borders.uniforms.uTint.value.set(0.36, 0.4, 0.62);
    let bordered = null,
      borderK = 0;
    function drawBorders(g) {
      bordered = g;
      const { a, b } = borders.g.attributes;
      let n = 0;
      for (const ring of g.c.borders)
        for (let i = 1; i < ring.length; i++, n++) {
          a.array.set(fromRaDec(...ring[i - 1]), n * 3);
          b.array.set(fromRaDec(...ring[i]), n * 3);
        }
      borders.g.instanceCount = n;
      a.needsUpdate = b.needsUpdate = true;
    }

    /* ---- items ---- */
    const ly = pc => {
      const v = (pc * PC) / LY;
      return Math.round(+v.toPrecision(v < 100 ? 2 : 3)).toLocaleString('en-US');
    };
    const lat = v => (v === 0 ? 'the equator' : `${Math.abs(v)}° ${v > 0 ? 'north' : 'south'}`);
    for (const g of figures) {
      const { c } = g,
        a = U.anchor('con:' + g.id, g.at),
        pl = place(a),
        sign = place(U.anchor('con:' + g.id + ':name', g.sign)),
        [low, high] = c.dec,
        south = Math.max(-90, high - 90),
        north = Math.min(90, low + 90),
        // where it stands in the sky at nine in the evening: right ascension of the middle, from the axes used here
        ra = (Math.atan2(g.dir[1] * 0.9174821 - g.dir[2] * 0.3977772, g.dir[0]) * 12) / Math.PI,
        month = MONTHS[Math.floor(((((ra - 9) / 24) * 12 + 2.7 + 24) % 12) + 0)];
      const bright = { v: stars.brightness(c.bright), hip: c.bright },
        // the lines end at stars of the neighbours now and then, which do not count here
        own = [...g.members].filter(([hip]) => !c.foreign.includes(hip)).map(([, v]) => length(v)),
        [near, far] = [Math.min(...own), Math.max(...own)];
      g.item = {
        id: 'con:' + g.id,
        name: c.name,
        also: [c.english, ...(c.also || []), g.id].filter(n => n !== c.name),
        kind: 'constellation',
        rank: Math.round(66 - Math.max(0, bright.v) * 7),
        at: () => pl,
        sign: () => sign, // where its name stands
        r: (g.d * PC * Math.sin(Math.min(1.2, g.wide + 0.02))) / 0.6,
        // one looks at a constellation from home: anywhere else it is another figure
        view: g.d * PC * 0.99999,
        still: true,
        from: g.dir.map(v => -v),
        colour: '#a99cc8',
        text: c.text,
        facts: () => [
          ['In English', c.english],
          ['Brightest star', U.items.find('star:' + bright.hip)?.name || ''],
          ['Its stars are', `${ly(near)} to ${ly(far)} light years away`],
          ['Size', `${c.area} square degrees, ${+((c.area / 41253) * 100).toFixed(1)} percent of the sky`],
          ['Best evenings', `${month}, seen from the Earth`],
          ['Seen whole from', north <= south ? 'nowhere at once' : `${lat(south)} to ${lat(north)}`],
          ['Comes from', c.maker],
        ],
        made: 'Its stars have nothing to do with each other: they only stand in the same direction. Fly past them, and the figure comes apart.',
      };
    }
    U.items.add(figures.map(g => g.item));

    let chosen = null,
      shown = 1;
    const mark = item => {
      chosen = item?.kind === 'constellation' ? figures.find(g => g.item === item) : null;
      if (chosen) {
        drawBorders(chosen);
        dirty = true;
      }
      U.wake(1500);
    };
    let dirty = true;
    const was = [NaN, NaN, NaN];
    U.on('choose', mark);
    mark(U.chosen);

    const c = [0, 0, 0],
      rel = [0, 0, 0];
    return {
      mid: group,
      update(f) {
        for (let i = 0; i < 3; i++) c[i] = U.cam.at.a.at[i] + U.cam.at.p[i] / PC;
        const home = length(c),
          // subtle for all of them near the Sun, nothing far away; the chosen one stays, however far one goes
          all = 1 - smooth(FADE[0], FADE[1], home),
          ease = 1 - Math.exp(-(f.dt || 0.016) * 3.5);
        shown = all;
        let moving = false,
          n = 0;
        for (const g of figures) {
          const to = g === chosen ? 0.55 : all * (chosen ? 0.07 : 0.12);
          if (Math.abs(to - g.k) > 0.002) {
            g.k += (to - g.k) * ease;
            moving = true;
          } else g.k = to;
        }
        borderK += ((chosen ? 1 - smooth(2, 40, home) : 0) * 0.26 - borderK) * ease;
        borders.mesh.visible = borderK > 0.004 && !!bordered;
        borders.uniforms.uMost.value = borderK;
        if (borders.mesh.visible && borders.lit !== true) {
          borders.g.attributes.k.array.fill(1);
          borders.g.attributes.k.needsUpdate = true;
          borders.lit = true;
        }
        const gone = Math.hypot(c[0] - was[0], c[1] - was[1], c[2] - was[2]);
        // the figures only change when the camera has moved by a visible bit
        if (!moving && !dirty && gone < 1e-6) return;
        if (moving) U.wake(300);
        dirty = false;
        for (let i = 0; i < 3; i++) was[i] = c[i];
        const { a, b, k } = lines.g.attributes;
        for (const g of figures) {
          if (g.k < 0.004) continue;
          for (const [p, q] of g.lines) {
            for (let i = 0; i < 3; i++) {
              a.array[n * 3 + i] = p[i] - c[i];
              b.array[n * 3 + i] = q[i] - c[i];
            }
            k.array[n++] = g.k;
          }
        }
        lines.g.instanceCount = n;
        lines.mesh.visible = n > 0;
        a.needsUpdate = b.needsUpdate = k.needsUpdate = true;
      },
      labels(f, add) {
        for (const g of figures) {
          const w = g === chosen ? 90 : g.item.rank * 0.95 * shown;
          if (w < 14) continue;
          for (let i = 0; i < 3; i++) rel[i] = (g.sign[i] - c[i]) * PC;
          add(g.item, w, rel);
        }
      },
      /** A line under the pointer; a star that is there as well wins. */
      pick(dir, angle) {
        let best = null;
        for (const g of figures) {
          if (g.k < 0.03) continue;
          for (const [p, q] of g.lines) {
            const u = norm([p[0] - c[0], p[1] - c[1], p[2] - c[2]]),
              v = norm([q[0] - c[0], q[1] - c[1], q[2] - c[2]]);
            // the closest point of the chord to the direction: exact enough for lines of a few degrees
            const e = [v[0] - u[0], v[1] - u[1], v[2] - u[2]],
              t = Math.min(
                0.93,
                Math.max(
                  0.07,
                  ((dir[0] - u[0]) * e[0] + (dir[1] - u[1]) * e[1] + (dir[2] - u[2]) * e[2]) /
                    (e[0] ** 2 + e[1] ** 2 + e[2] ** 2 || 1),
                ),
              ),
              m = norm([u[0] + e[0] * t, u[1] + e[1] * t, u[2] + e[2] * t]),
              off = Math.acos(Math.min(1, m[0] * dir[0] + m[1] * dir[1] + m[2] * dir[2]));
            if (off < angle * 0.5 && (!best || off < best.off)) best = { item: g.item, off, km: g.d * PC };
          }
        }
        if (best) best.off = (best.off + angle) / 2;
        return best;
      },
    };
  },
};
