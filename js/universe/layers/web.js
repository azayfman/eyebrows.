// The cosmic web: threads and knots of matter with the galaxies in them, the names of its greatest parts, and the oldest light around it all.
import { beacons } from '../look/beacons.js';
import { marks, whereabouts } from '../look/marks.js';
import { others, shell } from '../look/shell.js';
import { EDGE, threads } from '../look/threads.js';
import { MPC, SOL, fromRaDec, place } from '../space.js';
import { focus, gaze } from './galaxies.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export default {
  id: 'web',
  name: 'Cosmic web',
  async make(U) {
    U.items.kind('structure', 'Superclusters and walls of galaxies', 44);
    U.items.kind('void', 'Voids: empty spaces between the galaxies', 46);
    const { THREE } = U,
      far = new THREE.Group(),
      web = threads(U),
      cam = [0, 0, 0],
      light = shell(U),
      // the idea of other universes is put far outside of ours, opposite to nothing in particular
      beyond = fromRaDec(210, 20, EDGE * 2.9),
      bubbles = others(U, beyond),
      quasars = beacons(U),
      sun = place(SOL),
      there = place(
        U.anchor(
          'OtherUniverses',
          beyond.map(v => v * 1e6),
        ),
      ),
      names = await marks(U, ['structure', 'void'], () => gaze.open * clamp(Math.log2(gaze.apart / 12)));
    far.add(web.mesh, light.mesh, bubbles.mesh, quasars.mesh);
    U.items.kind('light', 'The oldest light', 54);
    U.items.kind('idea', 'Other universes, only an idea', 56);
    U.items.add([
      {
        id: 'cmb',
        name: 'Cosmic Microwave Background',
        also: ['CMB', 'The oldest light', 'Edge of the observable universe', 'Observable universe', 'Afterglow of the Big Bang'],
        kind: 'light',
        rank: 88,
        at: () => sun,
        r: EDGE * MPC,
        get view() {
          return EDGE * MPC * (U.w < U.h ? 4.3 : 2.7);
        },
        from: fromRaDec(150, 35, 1),
        text: 'The oldest light there is. It set out 380,000 years after the Big Bang, when the universe cooled enough to become clear, and it reaches us from every side. Warm and cold spots differ by a few hundred thousandths of a degree; from them grew all galaxies. The ball is as far as we can ever see from here. The universe goes on behind it, and someone there would have a ball of their own.',
        facts: () => [
          ['Distance today', '45.3 billion light years'],
          ['Light on its way for', '13.8 billion years'],
          ['Temperature', '−270.42 °C, hardly above the coldest that is possible'],
          ['Redshift', '1090'],
          ['Measured by', 'Planck, 2009 to 2013'],
        ],
        made: 'Eyes would not see it, it is a glow of microwaves. The colours show warmer and colder, as measured.',
        links: [['ESA: Planck', 'https://www.esa.int/Science_Exploration/Space_Science/Planck']],
      },
      {
        id: 'OtherUniverses',
        name: 'Other universes?',
        also: ['Multiverse', 'Parallel universes', 'Bubble universes'],
        kind: 'idea',
        rank: 60,
        at: () => there,
        r: EDGE * MPC,
        get view() {
          return EDGE * MPC * (U.w < U.h ? 5.4 : 3.4);
        },
        from: fromRaDec(200, 28, 1),
        text: 'Nobody knows what lies beyond what we can see. Most likely more of the same, perhaps without end. Some theories of the first moment allow other universes that grew like bubbles, maybe with other laws of nature. There is no evidence for them, and perhaps there never can be.',
        facts: () => [['Evidence', 'None so far']],
        made: 'This picture is pure imagination: an idea, not a place.',
      },
    ]);
    return {
      far,
      update(f) {
        const d = whereabouts(U, cam),
          // next to a galaxy there is only a hint of it; it becomes the scene some hundred million light years away from everything
          out = clamp(Math.log10(Math.max(1e-9, gaze.apart) / 6));
        web.draw(f, cam, (0.02 + 0.68 * out * out * (3 - 2 * out)) * gaze.open, focus);
        // next to a galaxy out there it must not outshine it
        light.draw(cam, d, clamp((d / EDGE - 0.3) / 0.6) ** 1.5 * (0.03 + 0.97 * clamp(Math.log10(gaze.apart / 4) / 1.3)));
        quasars.draw(f, gaze.open);
        const seen = (U.galaxies ??= {});
        seen.web = web.mesh.visible;
        seen.light = light.mesh.visible;
        // only far outside, so that an idea is never taken for a part of what is known
        bubbles.draw(cam, 0.6 * clamp((d / EDGE - 4.5) / 1.3));
      },
      labels(f, add) {
        names.labels(cam, f, add);
        const d = whereabouts(U, cam);
        if (d > EDGE * 0.5) add(U.items.find('cmb'), 60);
        if (d > EDGE * 5) add(U.items.find('OtherUniverses'), 40);
      },
      pick(dir, angle) {
        const near = names.pick(cam, dir, angle);
        if (near) return near;
        // the ball of the oldest light, once one is outside of it; then the bubble that stands for the others
        for (const [id, c] of [
          ['cmb', [0, 0, 0]],
          ['OtherUniverses', beyond],
        ]) {
          const v = c.map((x, k) => x - cam[k]),
            d = Math.hypot(...v);
          if (d < EDGE * 1.05 || d > EDGE * 12 || Math.hypot(...cam) < EDGE * (id === 'cmb' ? 1.05 : 5)) continue;
          const off = Math.acos(Math.min(1, (v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / d)) - Math.asin(EDGE / d);
          if (off < angle) return { item: U.items.find(id), off: Math.max(0, off), km: (d - EDGE) * MPC };
        }
        return null;
      },
    };
  },
};
