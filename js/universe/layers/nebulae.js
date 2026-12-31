// Nebulae: clouds of gas and dust, from soft patches in the sky to volumes one flies through.
import { cloudBox, cloudRoom, fog } from '../look/cloud.js';
import { GREAT } from '../look/shapes.js';
import { PC, fromEq, fromRaDec, place } from '../space.js';

const LY = 0.306601; // parsecs in a light year

/**
 * The great ones. ra, dec: degrees; d: parsecs; r: radius of what is drawn, in parsecs (it holds the faint outer parts too).
 * shape: one of GREAT or KINDS. stars: [x, y, z, power, hot] in units of r, see shapes.js for the axes. The rest goes to cloudBox and cloudRoom.
 */
const LIST = [
  {
    id: 'M42', name: 'Orion Nebula (M42)', also: ['Orion Nebula', 'M42', 'NGC 1976', 'M43', 'Great Orion Nebula'], rank: 95,
    ra: 83.822, dec: -5.45, d: 412, r: 4.6, shape: GREAT.orion, seed: 42,
    stars: [[-0.01, -0.06, -0.12, 0.55, 1], [0.03, 0.5, 0.05, 0.02, 1], [-0.14, -0.14, 0.0, 0.08, 0.7]],
    cold: [0.8, 0.1, 0.12], warm: [1, 0.3, 0.42], teal: [0.62, 0.86, 0.9], gain: 1, eat: 12, glow: 9, shine: 0.7, thick: 9,
    text: 'The closest place where many large stars are born. Four hot young stars, the Trapezium, have hollowed out the front of a dark cloud and make its wall glow.',
  },
]; // prettier-ignore

export default {
  id: 'nebulae',
  name: 'Nebulae',
  async make(U) {
    const { THREE } = U,
      group = new THREE.Group(),
      uNear = { value: 1 },
      mist = fog(U, {
        part: U.q.name === 'high' ? 2 : 3,
        order: -20,
        depth: 'uniform float uNear; float depth(vec3 d){ return uNear; }',
        uniforms: { uNear },
      }),
      room = cloudRoom(U, mist),
      north = new THREE.Vector3(...fromEq([0, 0, 1])),
      most = { high: 3, medium: 2, low: 1 }[U.q.name],
      list = LIST.map(o => {
        const at = fromRaDec(o.ra, o.dec, o.d),
          pl = place(U.anchor(o.anchor || o.id, at)),
          z = new THREE.Vector3(...at).normalize().negate(),
          y = north.clone().addScaledVector(z, -north.dot(z)).normalize(),
          x = new THREE.Vector3().crossVectors(y, z);
        return { ...o, pl, axes: new THREE.Matrix3().set(...x, ...y, ...z), rel: [0, 0, 0], sun: z.toArray(), up: y.toArray() };
      });
    group.add(mist.mesh);
    U.items.kind('nebula', 'Nebulae', 50);
    U.items.add(
      list.map(
        o =>
          (o.item = {
            id: o.id,
            name: o.name,
            also: o.also,
            kind: 'nebula',
            rank: o.rank,
            at: () => o.pl,
            r: o.r * PC,
            view: (o.view || o.r * 2.3) * PC,
            from: o.sun,
            up: o.up,
            colour: '#e58fa0',
            text: o.text,
            facts: [
              ['Distance', `${Math.round(o.d / LY).toLocaleString('en-US')} light years`],
              ['Size', `about ${Math.round((2 * o.r) / LY)} light years across`],
            ],
            made: 'Size, distance and main structure follow what is published; the shape in depth and the fine detail are generated.',
          }),
      ),
    );
    let gone = null;
    return {
      mid: group,
      list,
      update(f) {
        let near = 1e9,
          any = false;
        for (const o of list) {
          U.rel(o.pl, o.rel);
          for (let i = 0; i < 3; i++) o.rel[i] /= PC;
          o.away = Math.hypot(...o.rel);
          o.px = (o.r / Math.max(o.away, o.r * 0.2)) * f.px;
        }
        const shown = list
          .filter(o => o.px > (o.cloud ? 26 : 36) || ((U.target === o.item || U.chosen === o.item) && o.px > 14))
          .sort((a, b) => b.px - a.px)
          .slice(0, most);
        for (const o of list) {
          const want = shown.includes(o);
          if (want && !o.box) o.box = cloudBox(U, o);
          if (want && !o.box.ready) {
            o.box.step(U.q.name === 'high' ? 10 : 6);
            U.wake(500);
          }
          if (o.box?.ready && !o.cloud && want) {
            o.cloud = room.add(o.box, o);
            o.cloud.r = o.r;
            o.idle = 0;
          }
          if (!o.cloud) continue;
          const to = want ? 1 : 0;
          if (o.cloud.fade !== to) {
            o.cloud.fade = Math.min(1, Math.max(0, o.cloud.fade + ((to ? 1 : -1) * f.dt) / 0.7));
            mist.reset();
            U.wake(300);
          }
          o.cloud.place(o.rel.map(v => v / o.r));
          if (o.cloud.fade > 0) {
            any = true;
            near = Math.min(near, Math.max(o.away - o.r * 0.6, o.r * 0.25));
          } else if (++o.idle > 600) {
            o.cloud.remove();
            o.box.dispose();
            o.cloud = o.box = null;
          }
        }
        mist.mesh.visible = any;
        const at = [0, 1, 2].map(i => U.cam.at.a.at[i] + U.cam.at.p[i] / PC),
          go = gone ? at.map((v, i) => v - gone[i]) : [1e9, 0, 0];
        gone = at;
        if (!any) return;
        uNear.value = near;
        if (!mist.start(f, go, near)) return;
        room.draw();
        mist.finish();
      },
    };
  },
};
