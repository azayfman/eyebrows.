// Nebulae: clouds of gas and dust, from soft patches in the sky to volumes one flies through. The great ones have shapes of their own
// (nebulae-great.js), those that are only an entry in a catalogue get a generated one (nebulae-kinds.js).
// From afar each is a small picture, baked with the shader that also draws the volume, so that one goes over into the other.
import { cloudBox, cloudRoom, fog, paint, picture, veilOf } from '../look/cloud.js';
import { LIST } from './nebulae-great.js';
import { BRIGHT, GREATS, LOOKS, TILES, lookOf } from './nebulae-kinds.js';
import { COMMON } from '../glsl.js';
import { PC, fromEq, fromRaDec, place } from '../space.js';

const LY = 0.306601, // parsecs in a light year
  // seen from the Earth only these are bright enough for the eye; the others are there, but faint, until one leaves or zooms in
  EYE = {
    M42: 0.8,
    M8: 0.6,
    NGC3372: 0.7,
    'LMC-30Dor': 0.7,
    M45n: 0.35,
    M20: 0.3,
    M17: 0.3,
    M16: 0.3,
    NGC7000: 0.25,
    M57: 0.5,
    M27: 0.5,
  },
  // how one knows the distance: scripts/universe/milkyway.mjs
  HOW = [
    '',
    ' (a rough guess, nobody has measured it)',
    ' (as far as the star or the clouds it belongs to)',
    ' (worked out from its light and its width in our sky)',
  ],
  WHAT = {
    hii: ['Gas around young stars', 'A cloud of hydrogen that glows because hot young stars shine on it.'],
    reflect: ['Starlight on dust', 'A cloud of dust that does not glow by itself but throws back the light of a star.'],
    dark: ['Dark cloud', 'Cold gas and dust that hide what is behind them. New stars can be born inside.'],
    remnant: [
      'Remnant of an exploded star',
      'The gas of a star that exploded, still flying apart and glowing where it runs into other gas.',
    ],
    planetary: [
      'Shed skin of a dying star',
      'A star like the Sun has shed its outer layers at the end of its life. The hot core that is left makes them glow for some ten thousand years.',
    ],
  };

const SPRITE = `
${COMMON}
attribute vec3 at; attribute vec4 a; // place in parsecs from the Sun; radius, tile, turning, light as seen from the Sun
uniform vec3 uEye, uNorth; uniform vec2 uHide[4]; uniform float uHome; varying vec2 vT; varying vec4 vK; varying float vSoft;
void main(){
  gl_Position = vec4(2., 2., 2., 1.); vec3 p = at - uEye; float d = length(p); if (d < a.x * .8) return;
  float px = a.x / d * uPx, least = .8 * uDpr, big = max(px, least), k = (px / big) * (px / big); if (k < .004) return;
  float show = 1.; for (int i = 0; i < 4; i++) if (int(uHide[i].x) == gl_InstanceID) show -= uHide[i].y;
  if (show <= 0.) return;
  // dust between the eye and the cloud: it lies in a flat layer, a few hundred parsecs thick
  float zs = 0.; for (int i = 0; i < 4; i++) zs += .25 * exp(-abs(dot(uEye + p * (float(i) + .5) * .25, vec3(-.0868, -.4966, .8635)) + 15.) / 110.);
  float tau = min(d, 14000.) * zs * .00042; vec3 far = exp(-tau * vec3(.7, 1., 1.35));
  vec3 z = -normalize(at), y = normalize(uNorth - z * dot(uNorth, z)), x = cross(y, z), e = -p / d; float c = cos(a.z), s = sin(a.z);
  y = y * c - x * s; vec3 r = normalize(cross(y, e)), u = cross(e, r);
  vec4 q = viewMatrix * vec4(p + (r * position.x + u * position.y) * a.x * big / px, 1.); gl_Position = projectionMatrix * q;
  vec2 cell = vec2(mod(a.y, ${TILES[0]}.), floor(a.y / ${TILES[0]}.)); vT = (cell + vec2(position.x, -position.y) * .496 + .5) / vec2(${TILES[0]}., ${TILES[1]}.);
  float eye_ = mod(a.w, 10.), kind = floor(a.w / 10.); // 0: a great one, 1: others, 2: remnants, which are faint
  vK = vec4(far * mix(eye_, kind > 1.5 ? .42 : kind > .5 ? .8 : 1., uHome), 1.) * k * show; vK.w *= uHome * exp(-tau * 1.6);
  // from afar an entry of a catalogue is a soft, faint patch that almost disappears in the band; it gains shape and strength while one comes close
  float small = kind > .5 ? 1. - smoothstep(14. * uDpr, 60. * uDpr, px) : (1. - smoothstep(4. * uDpr, 24. * uDpr, px)) * .4;
  vK *= 1. - .72 * small; vSoft = max(small * 2.6, 1. - uHome); // the photograph of the sky already has the dark clouds
}`,
  SPRITE_LIGHT = `uniform sampler2D uTiles; varying vec2 vT; varying vec4 vK; varying float vSoft;
void main(){ vec4 c = texture2D(uTiles, vT, vSoft); gl_FragColor = vec4(c.rgb * c.rgb * ${BRIGHT.toFixed(1)} * vK.rgb, 1. - c.a * vK.w); }`;

export default {
  id: 'nebulae',
  name: 'Nebulae',
  async make(U) {
    const [data, gains] = await Promise.all([U.load('core/milkyway-nebulae.json.gz?v=3', 'json'), U.load('core/milkyway-looks.json', 'json')]),
      { THREE } = U,
      group = new THREE.Group(),
      uNear = { value: 1 },
      mist = fog(U, {
        part: U.q.name === 'high' ? 2 : 3,
        order: -20,
        depth: 'uniform float uNear; float depth(vec3 d){ return uNear; }',
        uniforms: { uNear },
        draw: (target, cam) => room.draw(target, cam),
      }),
      room = cloudRoom(U, mist),
      veil = veilOf(U),
      north = new THREE.Vector3(...fromEq([0, 0, 1])),
      most = { high: 3, medium: 2, low: 1 }[U.q.name],
      all = [
        ...LIST.map(o => ({
          ...o,
          also: [...o.also, ...(data.names[o.id] || [])],
          look: o.shape ? GREATS.indexOf(o) : -1,
          turn: 0,
          great: true,
        })),
        ...data.list.map(([id, name, also, k, ra, dec, d, how, r]) => {
          const kind = data.kinds[k],
            [look, turn] = lookOf(id, kind),
            [rank, text] = data.notes[id] || [8];
          return { id, name, also, kind, ra, dec, d, how, text, told: r, r: Math.max(r, 0.02) * 1.4, look, turn, rank };
        }),
      ],
      seen = all.filter(o => o.look >= 0),
      n = seen.length,
      at = new Float32Array(n * 3),
      attr = new Float32Array(n * 4);
    all.forEach(o => (o.at = fromRaDec(o.ra, o.dec, o.d)));
    seen.forEach((o, i) => {
      o.i = i;
      at.set(o.at, i * 3);
      attr.set([o.r, o.look, o.turn, (EYE[o.id] ?? 0.06) + (o.great ? 0 : o.kind === 'remnant' ? 20 : 10)], i * 4);
    });
    /** What is needed only when one comes close: the exact place and the axes, x west, y north, z to the Sun. */
    const ready = o => {
        if (o.pl) return o;
        o.pl = place(U.anchor(o.anchor || o.id, o.at));
        const z = new THREE.Vector3(...o.at).normalize().negate(),
          y = north.clone().addScaledVector(z, -north.dot(z)).normalize().applyAxisAngle(z, o.turn),
          x = new THREE.Vector3().crossVectors(y, z);
        o.axes = new THREE.Matrix3().set(...x, ...y, ...z);
        o.sun = z.toArray();
        // stand: turned to the right by so many degrees in the pictures that everybody knows
        o.up = y.clone().applyAxisAngle(z, (-(o.stand || 0) * Math.PI) / 180).toArray();
        o.rel = [0, 0, 0];
        return o;
      },
      years = v => Math.round(v).toLocaleString('en-US'),
      item = o => {
        if (o.item) return o.item;
        ready(o);
        const what = WHAT[o.kind],
          size = o.size || (2 * (o.told || o.r)) / LY;
        o.item = {
          id: o.id,
          name: o.name,
          also: o.also,
          kind: 'nebula',
          rank: o.rank,
          at: () => o.pl,
          r: o.r * PC,
          // one that is looked at from very close would be cut off on a phone held upright
          get view() {
            return o.r * (o.view ? o.view * (U.w < U.h ? 1.35 : 1) : 2.1) * PC;
          },
          from: o.sun,
          up: o.up,
          colour: o.kind === 'dark' || o.dark ? '#a08a74' : o.kind === 'reflect' ? '#8fb4ff' : '#f09aa8',
          text: o.text || what[1],
          facts: [
            ...(what ? [['Kind', what[0]]] : []),
            ['Distance', `${years(+(o.d / LY).toPrecision(o.how === 1 ? 1 : 3))} light years${HOW[o.how || 0]}`],
            [
              'Size',
              `about ${size < 10 ? +size.toPrecision(2) : years(+size.toPrecision(2))} ${+size.toPrecision(2) === 1 ? 'light year' : 'light years'} across${o.how === 1 ? ', if the distance is right' : ''}`,
            ],
          ],
          made: o.great
            ? 'Size, distance and main structure follow what is published; the shape in depth and the fine detail are generated.'
            : o.how === 1
              ? 'Its place in our sky, its width there and its kind are measured. Its distance is a guess, and its shape is generated.'
              : 'Its place, size and kind are measured; its shape is generated to fit.',
        };
        o.item.nebula = o;
        return o.item;
      };
    U.items.kind('nebula', 'Nebulae', 50);
    U.items.add(all.filter(o => o.great).map(item));
    const rest = all.filter(o => !o.great),
      byId = new Map(rest.map(o => [o.id, o]));
    U.items.source({
      find: id => (byId.has(id) ? item(byId.get(id)) : null),
      named: { n: rest.length, of: i => [rest[i].name, ...rest[i].also, rest[i].id], rank: i => rest[i].rank, item: i => item(rest[i]) },
      kinds: { nebula: rest.length },
      list: (_, from, many) => rest.slice(from, from + many).map(item),
    });

    // the small pictures
    const geo = new THREE.InstancedBufferGeometry(),
      tiles = { value: null },
      uEye = { value: new THREE.Vector3() },
      uHome = { value: 0 },
      uHide = { value: [0, 1, 2, 3].map(() => new THREE.Vector2(-1, 0)) };
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 2, 1, 3]);
    geo.setAttribute('at', new THREE.InstancedBufferAttribute(at, 3));
    geo.setAttribute('a', new THREE.InstancedBufferAttribute(attr, 4));
    const sprites = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { ...U.u, uTiles: tiles, uEye, uHome, uHide, uNorth: { value: north } },
        vertexShader: SPRITE,
        fragmentShader: SPRITE_LIGHT,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.SrcAlphaFactor,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        side: THREE.DoubleSide,
      }),
    );
    sprites.frustumCulled = false;
    sprites.renderOrder = -21;
    sprites.visible = false;
    group.add(sprites, mist.mesh);
    (U.later ||= []).push(
      picture(U, 'milkyway/nebulae.webp?v=3', 'later')
        .then(t => {
          // light above and dust below become one picture with four parts
          const target = new THREE.WebGLRenderTarget(TILES[0] * TILES[2], TILES[1] * TILES[2], { depthBuffer: false, generateMipmaps: true });
          target.texture.minFilter = THREE.LinearMipmapLinearFilter;
          const m = new THREE.ShaderMaterial({
            uniforms: { t: { value: t } },
            vertexShader: 'varying vec2 u; void main(){ u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
            fragmentShader:
              'uniform sampler2D t; varying vec2 u; void main(){ gl_FragColor = vec4(texture2D(t, vec2(u.x, u.y * .5)).rgb, texture2D(t, vec2(u.x, .5 + u.y * .5)).g); }',
            depthTest: false,
            depthWrite: false,
          });
          paint(U, m, target);
          U.renderer.setRenderTarget(null);
          m.dispose();
          t.dispose();
          tiles.value = target.texture;
          sprites.visible = true;
          U.wake(500);
        })
        .catch(() => {}),
    );

    const near = [], // the clouds that look largest, looked up now and then
      volumes = new Set(),
      shown = [],
      go = [0, 0, 0],
      eye = [0, 0, 0],
      turned = [0, 0, 0],
      measure = o => {
        U.rel(o.pl, o.rel);
        for (let i = 0; i < 3; i++) o.rel[i] /= PC;
        o.away = Math.hypot(o.rel[0], o.rel[1], o.rel[2]);
      };
    let gone = null,
      count = 0,
      asked = null,
      only = 0, // how far the stars around a chosen small nebula have stepped back
      big = null;
    return {
      mid: group,
      list: all,
      item,
      update(f) {
        const c = U.cam.at;
        for (let i = 0; i < 3; i++) eye[i] = c.a.at[i] + c.p[i] / PC;
        const home = Math.hypot(eye[0], eye[1], eye[2]);
        if (home > 2e6) {
          sprites.visible = mist.mesh.visible = false;
          return;
        }
        sprites.visible = !!tiles.value;
        uEye.value.fromArray(eye);
        uHome.value = Math.min(1, Math.max(0, (Math.log(Math.max(home, 1e-9)) - 1.8) / 2.3));
        if (count++ % 10 === 0) {
          near.length = 0;
          for (let i = 0; i < n; i++) {
            const o = seen[i],
              d = Math.hypot(at[i * 3] - eye[0], at[i * 3 + 1] - eye[1], at[i * 3 + 2] - eye[2]);
            o.away = d;
            o.px = (o.r / Math.max(d, o.r * 0.2)) * f.px;
            // notable ones may be smaller to get a name
            if (o.px > (o.great ? 1.5 : 10)) near.push(o);
          }
          near.sort((a, b) => b.px - a.px);
          if (near.length > 90) near.length = 90;
        }
        const aim = U.target?.nebula || U.chosen?.nebula,
          // a small one inside a large one, like the Homunculus in the Carina Nebula, could not be seen for all the haze around it
          haze = o =>
            aim?.r < 3 &&
            o.r > 4 * aim.r &&
            Math.hypot(...[0, 1, 2].map(k => at[o.i * 3 + k] - at[aim.i * 3 + k])) < o.r + aim.r;
        // from the Sun the small pictures show exactly what the volumes would, so these wait until one looks closely
        shown.length = 0;
        if (aim?.px > 24) shown.push(ready(aim));
        // a wide thin one that one is inside of, such as Barnard's Loop, must not take the place of the one right ahead
        near.sort((a, b) => b.px / (6 + b.r) - a.px / (6 + a.r));
        for (const o of near) {
          if (shown.length >= most) break;
          if (o !== aim && o.px > (home < 5 ? 500 : 40) * (o.cloud ? 0.75 : 1) && !haze(o)) shown.push(ready(o));
        }
        for (const o of shown) volumes.add(o);
        let baked = false,
          any = false,
          close = 1e9,
          hide = 0;
        for (const o of volumes) {
          const want = shown.includes(o);
          measure(ready(o));
          const look = LOOKS[o.look];
          if (want && !o.box) o.box = cloudBox(U, look);
          if (want && !o.box.ready && !baked) {
            baked = true;
            o.box.step({ high: 7, medium: 6, low: 14 }[U.q.name]);
            U.wake(500);
          }
          if (want && o.box.ready && !o.cloud) {
            o.cloud = room.add(o.box, { ...look, gain: o.great ? look.gain : gains[o.look - GREATS.length], axes: o.axes });
            o.cloud.r = o.r;
          }
          if (o.cloud) {
            o.cloud.first = o === shown[0];
            const to = want && o.cloud.ready ? 1 : 0;
            if (want && !to) U.wake(200);
            if (o.cloud.fade !== to) {
              o.cloud.fade = Math.min(1, Math.max(0, o.cloud.fade + ((to ? 1 : -1) * f.dt) / 0.8));
              mist.reset();
              U.wake(300);
            }
            for (let i = 0; i < 3; i++) turned[i] = o.rel[i] / o.r;
            o.cloud.place(turned);
            if (o.cloud.fade > 0) {
              any = true;
              close = Math.min(close, Math.max(o.away - o.r * 0.6, o.r * 0.25));
              if (hide < 4) uHide.value[hide++].set(o.i, o.cloud.fade);
            }
          }
          if (want) o.used = f.now;
          else if (!(o.cloud?.fade > 0) && f.now - o.used > U.keep(volumes.size > 5 ? 2000 : 20000)) {
            o.cloud?.remove();
            o.box?.dispose();
            o.cloud = o.box = null;
            volumes.delete(o);
          }
        }
        while (hide < 4) uHide.value[hide++].set(-1, 0);
        mist.mesh.visible = any;
        // stars behind the cloud that fills most of the picture disappear behind its dust
        big = any ? shown.find(o => o.cloud?.fade > 0) : null;
        if (big) veil.uVeilAt.value.set(big.away, big.r, big.cloud.fade * Math.min(1, Math.max(0, (big.px - 40) / 80)));
        else veil.uVeilAt.value.z = 0;
        // between the stars of a cluster a small nebula would not be seen for all the lights in front of it
        only += ((big && big === aim && big.r < 3 ? 1 : 0) - only) * Math.min(1, f.dt * 3);
        if (only > 0.01 && only < 0.99) U.wake(200);
        veil.uVeilOnly.value = only;
        for (let i = 0; i < 3; i++) go[i] = gone ? eye[i] - gone[i] : 1e9;
        gone ||= [0, 0, 0];
        for (let i = 0; i < 3; i++) gone[i] = eye[i];
        if (!any) return;
        uNear.value = close;
        if (asked !== big) mist.reset();
        asked = big;
        if (!mist.start(f, go, close)) return;
        room.draw();
        mist.finish();
        veil.uVeil.value = mist.full;
      },
      room() {
        let got = null;
        for (const o of near) {
          if (o.away > o.r * 12 || (!o.great && o.away > o.r * 4)) continue;
          // clouds are thin: one may fly through, only not in a blink
          const km = Math.max(o.away - o.r * 0.6, o.r * 0.22) * PC;
          if (!got || km < got.km) got = { km, item: item(o) };
        }
        return got;
      },
      labels(f, add) {
        let left = 45;
        for (const o of near) {
          const w = o.rank + 14 * Math.min(0, Math.log2(o.px / 14)) + (o.away < o.r ? -30 : 0) - (o !== big && big?.px > 120 && !o.great ? 8 : 0);
          if (w > 0 && left-- > 0) add(item(o), w);
        }
      },
      pick(dir, angle) {
        let got = null;
        for (const o of near) {
          if (o.away < o.r * 1.1) continue;
          measure(ready(o));
          const km = o.away * PC,
            c = (o.rel[0] * dir[0] + o.rel[1] * dir[1] + o.rel[2] * dir[2]) / o.away,
            off = Math.max(0, Math.acos(Math.max(-1, Math.min(1, c))) - Math.asin(Math.min(1, (o.r * 0.6) / o.away)));
          // of two that lie on top of each other the smaller one is meant
          if (off < angle && (!got || off < got.off || (off === got.off && o.r / o.away < got.size))) got = { item: item(o), off, km, size: o.r / o.away };
        }
        return got;
      },
    };
  },
}; // prettier-ignore
