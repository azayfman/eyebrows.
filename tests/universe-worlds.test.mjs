// Planets of other stars and black holes: the sums first, without a browser, then the two layers in a small picture.
import { browser, checks, context, open, serve } from './lib.mjs';
import { axes, kepler } from '../js/universe/layers/worlds.js';
import { imagine } from '../js/universe/layers/worlds-made.js';
import { guess, massOf, mildZone, sizeOf } from '../js/universe/look/world-kind.js';
import { styleOf } from '../js/universe/look/world-style.js';
import { horizon } from '../js/universe/look/hole.js';
import { AU, length } from '../js/universe/space.js';
const { check, done } = checks('universe-worlds'),
  close = (a, b, k = 0.02) => Math.abs(a - b) <= Math.abs(b) * k;

/* ---- sums ---- */
{
  const E = kepler(1, 0.6);
  check('Kepler’s equation holds', Math.abs(E - 0.6 * Math.sin(E) - 1) < 1e-9);
  const { P, Q } = axes([1, 0, 0], AU, 0.3, 90, 40, 10);
  check('an orbit has the size it should', close(length(P), AU, 1e-9) && close(length(Q), AU * Math.sqrt(1 - 0.09), 1e-9));
  check('its axes stand upright on each other', Math.abs(P.reduce((s, v, i) => s + v * Q[i], 0)) < AU * AU * 1e-9);
  // the planet passes in front of its star when the angle from the closest point and that point together make 90 degrees
  const f = (90 - 40) * (Math.PI / 180),
    e = 0.3,
    T = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(f / 2)),
    at = P.map((v, i) => v * (Math.cos(T) - e) + Q[i] * Math.sin(T));
  check('in a transit the planet is between its star and us', at[0] < 0 && Math.hypot(at[1], at[2]) < AU * 1e-6);
  const [a, b] = mildZone(5772, 1);
  check('the Earth is in the mild zone of the Sun, Venus is not', a > 0.8 && a < 1 && b > 1.3 && b < 1.9);
  check('size and mass agree with each other', close(massOf(sizeOf(5)), 5, 0.1) && close(massOf(1), 1, 0.1));
  const earth = guess('x', { r: 1, m: 1, teq: 255, light: 1, teff: 5772, mass: 1, a: 1, P: 365, age: 4.5 });
  check('a second Earth may be mild', earth.kind === 'mild', earth);
  check('and is not locked to its star', !earth.locked);
  check(
    'a hot giant is a hot Jupiter',
    guess('y', { r: 13, m: 300, teq: 1600, light: 1500, teff: 6000, a: 0.04 }).kind === 'hot',
  );
  const one = JSON.stringify(styleOf({ id: 'a', seed: 'Some b', type: 'terra', teq: 270, g: earth }));
  check(
    'the same name always gives the same look',
    one === JSON.stringify(styleOf({ id: 'a', seed: 'Some b', type: 'terra', teq: 270, g: earth })),
  );
  check(
    'another name another one',
    one !== JSON.stringify(styleOf({ id: 'a', seed: 'Other b', type: 'terra', teq: 270, g: earth })),
  );
  check('the Sun as a black hole would be six km wide', close(horizon(1) * 2, 5.9, 0.01));
  const star = { id: 'star:1', name: 'HIP 1', teff: 5600, r: 7e5, at: () => null },
    row = [0, 1, 2, 3, 4, 5, 6, 7]
      .map(i =>
        imagine(
          { ...star, id: 'star:' + i, name: 'HIP ' + i },
          { id: 'star:' + i, lum: 1, r: 7e5, teff: 5600, place: { a: { at: [10, 0, 0] }, p: [0, 0, 0] } },
        ),
      )
      .find(Boolean);
  check(
    'planets are made up for a star without known ones, and it says so',
    row && row[5].length > 0 && /made up/.test(row.made),
    row,
  );
}

/* ---- in the page ---- */
const site = await serve(),
  br = await browser(),
  ctx = await context(br, { viewport: { width: 640, height: 480 }, reducedMotion: 'reduce' });
await ctx.addInitScript(() => {
  localStorage.setItem('hb.universe.level', '"low"');
  localStorage.setItem('hb.universe.met', 'true');
});
const { p, errs } = await open(ctx, site.base, '#/astro/universe'),
  uni = (f, x) =>
    p.evaluate(
      ([c, x]) => new Function('U', 'x', `return (${c})(U, x)`)(document.querySelector('canvas.space').universe, x),
      [String(f), x],
    ),
  /** Draws until something holds. */
  until = async (f, x, ms = 20000) => {
    const end = Date.now() + ms;
    for (;;) {
      const v = await uni(f, x);
      if (v || Date.now() > end) return v;
      await uni(U => U.draw());
      await p.waitForTimeout(40);
    }
  };
await p.waitForFunction(() => document.querySelector('canvas.space')?.universe, null, { timeout: 30000 });
await p.evaluate(async () => {
  const U = document.querySelector('canvas.space').universe;
  await U.ready;
  U.play(false);
});
check('both layers are there', await until(U => U.layers.has('worlds') && U.layers.has('blackholes')));
const NAMES = [
    'Proxima Centauri b',
    'TRAPPIST-1 e',
    '51 Pegasi b',
    '55 Cancri e',
    'HD 189733 b',
    'Kepler-186 f',
    'Kepler-90 h',
    'Kepler-16 b',
    'WASP-12 b',
    'HR 8799 e',
    'PSR B1257+12 c',
    'K2-18 b',
    'Beta Pictoris b',
    'J1407 b',
    'Sagittarius A*',
    'M87*',
    'Cygnus X-1',
    'Gaia BH1',
    'TON 618',
    'V404 Cygni',
    'GW150914',
    'S2',
  ],
  lost = await uni(async (U, names) => {
    const out = [];
    for (const n of names) {
      const x = (await U.items.search(n, 5))[0];
      if (!x || ![x.name, ...(x.also || [])].includes(n) || !x.text || !x.at(U.days())) out.push(n);
    }
    return out;
  }, NAMES);
check('what everybody looks for is found by its name', !lost.length, lost);
const kinds = await until(U => {
  const n = ['mild', 'rock', 'lava', 'super', 'neptune', 'giant', 'hot'].reduce((s, k) => s + U.items.count('world-' + k), 0);
  return n > 6000 && n;
});
check('all known planets are counted', kinds > 6000, kinds);
const list = await uni(async U => (await U.items.list('world-mild', 0, 20)).map(x => x.name));
check(
  'the list of mild planets begins with well-known ones',
  list.includes('Proxima Centauri b') && list.includes('TRAPPIST-1 e'),
  list,
);

await uni(U => U.jump('planet:TRAPPIST-1 e'));
check(
  'a planet gets a ground of its own when one is there',
  await until(U =>
    U.layers
      .get('worlds')
      .live.some(L => L.s.name === 'TRAPPIST-1' && L.list.some(b => b.item.name === 'TRAPPIST-1 e' && b.body?.ready)),
  ),
);
check('it is what one must slow down for', await until(U => U.f.room.item?.name === 'TRAPPIST-1 e'));
const facts = await uni(async U => (await U.items.find('planet:TRAPPIST-1 e').facts(U.days())).map(f => f.join(': ')).join('\n'));
check('its facts tell size, year and light', /Size: 0\.92/.test(facts) && /6\.1 days/.test(facts) && /Light/.test(facts), facts);

// three systems one after the other: the planet is always in the middle of the picture, with a ground of its own
for (const name of ['HD 189733 b', '55 Cancri e', 'TRAPPIST-1 e']) {
  await uni((U, n) => U.jump('planet:' + n), name);
  const seen = await until((U, n) => {
    for (const L of U.layers.get('worlds').live)
      for (const b of L.list)
        if (b.item.name === n && b.body?.ready && b.body.group.visible) {
          const v = new U.THREE.Vector3(...U.rel(b.item.at(U.days()))).applyQuaternion(U.cam.q.clone().invert());
          return { side: Math.hypot(v.x, v.y) / -v.z, front: v.z < 0 };
        }
    return null;
  }, name);
  check(`${name} is in the middle of the picture`, seen?.front && seen.side < 0.1, seen);
}

const falls = () => until(U => U.layers.get('blackholes').falls()),
  outside = () =>
    until(U => {
      const h = U.items.find('GaiaBH1');
      return !U.layers.get('blackholes').falls() && U.away(h.at(U.days())) > h.edge * 10;
    });
await uni(U => U.jump('GaiaBH1'));
check(
  'light bends around a black hole',
  await until(U => U.layers.get('blackholes').live.some(L => L.h.id === 'GaiaBH1' && L.body.group.visible)),
);
check('from afar its shadow counts as its size', await uni(U => U.items.find('GaiaBH1').r > U.items.find('GaiaBH1').edge * 2));
await uni(U => {
  const h = U.items.find('GaiaBH1'),
    at = h.at(U.days());
  U.cam.at = { a: at.a, p: [at.p[0] + h.edge * 1.005, at.p[1], at.p[2]] };
});
check('whoever crosses the edge falls', await falls());
check('and is set down outside again', await outside());
// the same with the key for forward: the shadow is no ground that stops one
await uni(U => {
  U.jump('GaiaBH1');
  U.play(true); // keys only steer while the picture runs
  U.canvas.focus();
});
await p.keyboard.down('KeyW');
check(
  'one can fly into it',
  await falls(),
  await uni(U => [U.away(U.items.find('GaiaBH1').at(U.days())) / U.items.find('GaiaBH1').edge, document.activeElement.className]),
);
await p.keyboard.up('KeyW');
check('no errors in the page', !errs.length, errs);
await br.close();
site.close?.();
done();
