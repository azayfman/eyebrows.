// Flying through the universe: keys, mouse and fingers, flights over all distances, and that nothing jumps or gets inside a planet.
// The things to fly to are a few of its own, so the data of the other parts does not matter here. Time is made by the test: it asks
// for one picture after the other, each a thirtieth of a second later, and most of them are not really drawn.
import { browser, checks, context, open, phone, serve, together } from './lib.mjs';
const { check, done } = checks('universe-flight');

const LAYERS = `
import { AU, PC, SOL, anchor, length, place } from './space.js';
const day = d => d * 2 * Math.PI,
  sun = { id: 'sun', name: 'The Sun', kind: 'star', r: 695700, at: () => place(SOL) },
  earthAt = d => [Math.cos(day(d) / 365) * AU, Math.sin(day(d) / 365) * AU, 0],
  earth = { id: 'earth', name: 'The Earth', kind: 'planet', parent: 'sun', r: 6371, at: d => place(SOL, earthAt(d)) },
  // its way is tilted by five degrees, as the real one is
  moon = { id: 'moon', name: 'The Moon', kind: 'moon', parent: 'earth', r: 1737, at: d => {
    const e = earthAt(d), a = day(d) / 27;
    return place(SOL, [e[0] + Math.cos(a) * 384400, e[1] + Math.sin(a) * 383000, Math.sin(a) * 34500]);
  } },
  station = { id: 'station', name: 'A station', kind: 'craft', parent: 'earth', r: 0.05, view: 0.3, at: d => {
    const e = earthAt(d);
    return place(SOL, [e[0] + Math.cos(day(d) * 16) * 6790, e[1] + Math.sin(day(d) * 16) * 6790, 0]);
  } },
  // over the poles; what is up there is given in km from the middle of the Earth, as the real satellites do
  polar = { id: 'polar', name: 'A weather satellite', kind: 'craft', parent: 'earth', r: 0.05, view: 0.3, up: d => [Math.cos(day(d) * 14) * 7200, 0, Math.sin(day(d) * 14) * 7200], at: d => {
    const e = earthAt(d), u = polar.up(d);
    return place(SOL, [e[0] + u[0], e[1], u[2]]);
  } },
  // its place is known for some days only
  probe = { id: 'probe', name: 'A probe', kind: 'craft', parent: 'earth', r: 0.05, view: 0.3, lost: 'Only known for a few days.', at: d => (Math.abs(d - (window.knownAt ?? d)) < 20 ? station.at(d + 0.02) : null) },
  mars = { id: 'mars', name: 'Mars', kind: 'planet', parent: 'sun', r: 3390, at: d => place(SOL, [Math.cos(day(d) / 687 + 3.1) * 1.5 * AU, Math.sin(day(d) / 687 + 3.1) * 1.5 * AU, 2e6]) },
  A = anchor('a star', [900, -400, 300]),
  star = { id: 'a star', name: 'A star', kind: 'star', r: 9e5, at: () => place(A) },
  world = { id: 'a world', name: 'A world', kind: 'exoplanet', parent: 'a star', r: 9000, at: d => place(A, [Math.cos(day(d) / 90) * 5e7, Math.sin(day(d) / 90) * 5e7, 0]) },
  above = { id: 'above', name: 'A star straight above', kind: 'star', r: 8e5, at: () => place(ABOVE) },
  ABOVE = anchor('above', [20, -12, 400]),
  B = anchor('a deep star', [0, 0, 0]),
  G = anchor('a galaxy', [2.5e8, 1.4e8, -9e7]),
  galaxy = { id: 'a galaxy', name: 'A galaxy', kind: 'galaxy', r: 5e17, view: 1.6e18, at: () => place(G) },
  H = place(G, [3e17, 1e16, 2e13]),
  deep = { id: 'a deep star', name: 'A star over there', kind: 'star', r: 8e5, at: () => place(B) },
  _ = (B.at = G.at.map((v, i) => v + H.p[i] / PC)),
  figure = { id: 'a figure', name: 'A figure', kind: 'constellation', still: true, r: 1e15, view: 6e15, from: [-0.6, 0.64, -0.48], at: () => place(SOL, [3.6e15, -3.84e15, 2.88e15]) },
  list = [sun, earth, moon, station, polar, probe, mars, star, above, world, galaxy, deep, figure],
  things = {
    id: 'planets', name: 'Things',
    make(U) {
      const ball = new U.THREE.SphereGeometry(1, 24, 12), near = new U.THREE.Group(),
        lamps = new U.THREE.Points(new U.THREE.BufferGeometry().setAttribute('position', new U.THREE.Float32BufferAttribute(Array.from({ length: 1500 }, (_, i) => Math.sin(i * 12.9898) * 60), 3)), new U.THREE.PointsMaterial({ size: 3, sizeAttenuation: false }));
      lamps.frustumCulled = false;
      U.items.kind('planet', 'Planets', 10);
      U.items.add(list);
      for (const x of list) near.add((x.mesh = new U.THREE.Mesh(ball, new U.THREE.MeshBasicMaterial({ color: 0x88aacc })))), x.mesh.scale.setScalar(x.r);
      return { near, mid: lamps, update(f) {
        this.best = { km: 1e24, item: null };
        for (const x of list) {
          const pl = x.at(f.d); x.mesh.visible = false; if (!pl) continue; U.put(x.mesh, pl);
          x.mesh.visible = x !== galaxy && x !== figure;
          const D = length(U.rel(pl)), km = x === galaxy ? Math.max(D - x.r, 0.04 * Math.max(D, x.r * 0.1)) : Math.max(0, D - x.r);
          if (km < this.best.km && x !== station && x !== polar && x !== probe && x !== figure) this.best = { km, item: x };
        }
      }, room() { return this.best; } };
    },
  };
export const LAYERS = [
  ['planets', async () => ({ default: things })],
  ['stars', async () => ({ default: { id: 'stars', name: 'Stars', make: () => ({}) } })],
  ['streaks', () => import('./layers/streaks.js')],
];`;
const site = await serve(p => (p === 'js/universe/layers.js' ? LAYERS : undefined)),
  br = await browser({ maps: true });

/** What the page has for the tests: run(seconds, each) makes the pictures of so much time; measure() watches a flight. */
const TOOLS = `
  const U = document.querySelector('canvas.space').universe, S = U.S, THREE = U.THREE;
  const T = (window.uniTools ??= { now: performance.now() + 1e6 });
  const key = (code, down, more = {}) => (more.target || window).dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true, ...more }));
  const len = v => Math.hypot(...v), away = id => len(U.rel(U.where(id)));
  const run = (s, each, hz = 30) => {
    const draw = U.renderer.render; U.renderer.render = () => {};
    try { for (let i = 0, n = Math.round(s * hz); i < n; i++) { T.now += 1000 / hz; S.t += T.day || 0; U.draw(T.now); if (each && each(i / hz) === false) break; } }
    finally { U.renderer.render = draw; }
  };
  const ticks = () => new Promise(r => setTimeout(r, 5));
  const view = () => { const v = new THREE.Vector3(0, 0, -1).applyQuaternion(U.cam.q); return [v.x, v.y, v.z]; };
  const off = id => { const v = view(), c = U.rel(U.where(id)), n = len(c); return Math.acos(Math.min(1, (v[0] * c[0] + v[1] * c[1] + v[2] * c[2]) / n)); };
  const point = (type, id, x, y, more = {}) => { const b = U.canvas.getBoundingClientRect(); U.canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: b.left + x, clientY: b.top + y, bubbles: true, cancelable: true, button: type === 'pointermove' ? -1 : 0, ...more })); };
  /** fingers go from a to b: drag([[x0, y0, x1, y1], …]) */
  const drag = (ways, steps = 12) => {
    ways.forEach((w, i) => point('pointerdown', i + 1, w[0], w[1]));
    for (let k = 1; k <= steps; k++) { ways.forEach((w, i) => point('pointermove', i + 1, w[0] + ((w[2] - w[0]) * k) / steps, w[1] + ((w[3] - w[1]) * k) / steps)); run(1 / 30); }
    ways.forEach((w, i) => point('pointerup', i + 1, w[2], w[3]));
  };
`;
const uni = (p, code) => p.evaluate(c => new (Object.getPrototypeOf(async () => {}).constructor)(c)(), TOOLS + code);
async function start(opts = {}) {
  const ctx = await context(br, { viewport: { width: 700, height: 520 }, ...opts }),
    got = await open(ctx, site.base, '#/astro/universe'),
    shader = [];
  got.p.on(
    'console',
    m => /THREE|shader|universe layer/i.test(m.text()) && m.type() === 'error' && shader.push(m.text().slice(0, 300)),
  );
  await got.p.waitForFunction(() => document.querySelector('canvas.space')?.universe?.layers.has('streaks'), null, {
    timeout: 30000,
  });
  // the page itself draws nothing from now on; the clock stands still unless a test moves it
  await uni(
    got.p,
    `await U.ready; U.play(false); U.fly.active(true); S.live = false; S.play = false; U.jump('earth'); run(0.2);`,
  );
  return { ...got, ctx, shader };
}

const keys = async () => {
  const { p, errs, shader, ctx } = await start();
  // down to the ground
  const down = await uni(
    p,
    `const h = [], v = []; key('KeyW', true); run(9, () => { h.push(away('earth') - 6371); v.push(U.speed.kms); }); key('KeyW', false); run(1);
     return { least: Math.min(...h), end: away('earth') - 6371, first: h[0], top: Math.max(...v), rest: +U.speed, text: U.speed.text };`,
  );
  check('flying at a planet ends above its ground', down.least > 0 && down.end < 12 && down.end > 0.5, down);
  check('it goes slower the closer the ground is', down.top > 1000 && down.rest < 1, down);
  const told = await p.evaluate(() => document.querySelector('#toasts').innerText);
  check('and one is told that this is the ground, once', told.split('This is the surface of the Earth').length === 2, told);
  // time runs on until nobody knows any more where the thing is that one follows
  const left = await uni(
    p,
    `U.jump('probe'); run(0.3); window.knownAt = U.days(); const t0 = S.t, beside = away('probe'); T.day = 2.016e7; run(2); const on = away('probe'); run(1);
     await ticks(); run(8); const far = away('earth') / 6371; T.day = 0; run(0.2);
     const o = { beside, on, far, off: off('earth'), chosen: U.chosen?.id, ride: U.fly.state.ride, told: document.querySelector('#toasts').innerText };
     delete window.knownAt; S.t = t0; run(0.1); return o;`,
  );
  check(
    'beside something small one stays with it while time runs',
    left.on < 2 && Math.abs(left.on / left.beside - 1) < 0.5,
    left,
  );
  check(
    'when its place is not known any more one is beside the planet it went around, and is told why',
    left.far < 12 &&
      left.off < 0.05 &&
      left.chosen === 'earth' &&
      left.ride === 'earth' &&
      /Only known for a few days. You are beside the Earth now/.test(left.told),
    left,
  );
  // over the ground sideways, with the horizon in the picture
  const along = await uni(
    p,
    `U.fly.gear = 64; const h = []; for (const k of ['KeyA', 'KeyS', 'KeyD', 'KeyQ']) { key(k, true); run(1.2, () => h.push(away('earth') - 6371)); key(k, false); }
     U.fly.gear = 1; return Math.min(...h);`,
  );
  check('not even at the highest gear does one get into the ground', along > 0, along);
  // out into the universe, faster the longer the key is held
  const out = await uni(
    p,
    `U.jump('earth'); run(0.2); const log = [], jump = []; let was = 0; key('KeyS', true);
     run(22, t => { const v = Math.log(U.speed.kms + 1e-9); if (t > 0.4) jump.push(Math.abs(v - was)); was = v; log.push([len(U.rel({ a: { id: 'x', at: [0, 0, 0] }, p: [0, 0, 0] })), U.u.uWarp.value]); });
     key('KeyS', false); const at = t => log[Math.round(t * 30) - 1];
     const w = log.map(l => l[1]); run(3);
     return { s1: at(1)[0], s6: at(6)[0], s22: at(22)[0], steady: Math.max(...jump), warp: Math.max(...w), step: Math.max(...w.map((v, i) => Math.abs(v - (w[i - 1] ?? v)))), end: U.u.uWarp.value, rest: +U.speed, text: U.speed.text };`,
  );
  check('the solar system is crossed in seconds', out.s1 < 2e8 && out.s6 > 4e9, out);
  check('held longer, the key leads between the stars and to the galaxies', out.s22 > 3e19, out);
  check('the speed never jumps', out.steady < 0.6, out);
  check('the lines of light come and go softly', out.warp > 0.97 && out.step < 0.12 && out.end < 0.01, out);
  // turning, rolling, braking, and keys that belong to somebody else
  const turn = await uni(
    p,
    `U.jump('sun', { far: 1e13 }); run(0.1); const a = view(); key('ArrowLeft', true); run(0.7); key('ArrowLeft', false); run(0.5); const b = view(), roll = U.cam.q.clone();
     key('KeyZ', true); run(0.6); key('KeyZ', false); run(0.4); const c = view();
     const input = document.body.appendChild(document.createElement('input')); input.focus();
     const at = U.cam.at.p.slice(); key('KeyW', true, { target: input }); key('KeyW', true, { ctrlKey: true }); run(0.4); const still = len(at.map((v, i) => v - U.cam.at.p[i])); input.remove();
     return { left: Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]), kept: Math.acos(Math.min(1, b[0] * c[0] + b[1] * c[1] + b[2] * c[2])), roll: roll.angleTo(U.cam.q), still };`,
  );
  check('the arrows look around', turn.left > 0.4 && turn.left < 1.5, turn);
  check('Z tilts the picture without turning away', turn.roll > 0.3 && turn.kept < 0.01, turn);
  check('keys in a field and shortcuts of the browser stay theirs', turn.still === 0, turn);
  const brake = await uni(
    p,
    `U.jump('sun', { far: 1e13 }); run(0.1); key('KeyD', true); run(2); const v = +U.speed; key('Space', true); run(1); const w = +U.speed; key('Space', false); key('ShiftLeft', true); run(2); const x = +U.speed;
     dispatchEvent(new Event('blur')); run(2.5); return { v, w, x, y: +U.speed };`,
  );
  check('Space brakes, Shift speeds up', brake.w < brake.v / 5 && brake.x > brake.v * 1.5, brake);
  check('keys do not stick when the window loses the focus', brake.y < 1, brake);
  const pad = await uni(
    p,
    `U.jump('sun', { far: 1e13 }); run(0.1); const axes = [0, -1, 0, 0]; navigator.getGamepads = () => [{ connected: true, mapping: 'standard', axes, buttons: Array(17).fill({ value: 0 }) }];
     dispatchEvent(new Event('gamepadconnected')); run(1.5); const v = +U.speed; axes[1] = 0; axes[2] = 1; const a = view(); run(1); const b = view(); navigator.getGamepads = () => []; run(2); return { v, rest: +U.speed, turn: Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) };`,
  );
  check('a game controller flies and looks around', pad.v > 1e10 && pad.rest < 1e4 && pad.turn > 0.3, pad);
  const words = await p.evaluate(async b => {
    const { speedText } = await import(b + 'js/universe/fly.js');
    return [0, 0.25, 12.34, 2900, 150000, 299792.458, 9.6e11, 6e22].map(speedText);
  }, site.base);
  check(
    'speeds in words',
    words.join('|') ===
      '0 km/s|250 m/s|12 km/s|2,900 km/s|50% of the speed of light|the speed of light|3.2 million times the speed of light|200 quadrillion times the speed of light',
    words,
  );
  const built = await uni(
    p,
    `U.jump('earth'); for (let i = 0; i < 24; i++) U.draw((T.now += 33)); await new Promise(r => setTimeout(r, 300)); const n = () => U.renderer.info.programs.length, before = n();
     U.jump('sun', { far: 1e13, from: [1, 0, 0] }); key('KeyS', true); run(4); U.draw((T.now += 33)); key('KeyS', false); run(2); return { before, after: n(), kept: U.u.uWarp.value };`,
  );
  check('the first fast flight need not wait for shaders', built.before > 0 && built.after === built.before, built);
  // Shaders may still be made while the first pictures are drawn, so on a slow machine the lines come a little later.
  // The eye is asked to be used to the light first: on a slow machine the page may not have drawn a single real picture before.
  // one real picture with lines, one with dust, one at rest: the shaders work and there is something to see
  const pics = await uni(
    p,
    `const light = () => { U.post.settle(); U.draw((T.now += 33)); const g = U.renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, b = new Uint8Array(w * h * 4); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, b); let n = 0; for (let i = 0; i < b.length; i += 4) n += b[i + 2] > 40; return n / (w * h); };
     U.jump('sun', { far: 1e13, from: [1, 0, 0] }); run(0.2); const still = light(); key('KeyS', true); run(0.5); light(); run(3.5); let fast = light(); for (let i = 0; i < 60 && fast <= 0.02; i++) { await new Promise(r => setTimeout(r, 200)); run(0.05); fast = light(); } key('KeyS', false); return { still, fast, warp: U.u.uWarp.value };`,
  );
  check('at extreme speed the picture is full of lines', pics.fast > pics.still * 2 && pics.fast > 0.02 && pics.fast < 0.8, pics);
  const eye = await uni(
    p,
    `const at = km => { U.jump('sun', { far: km, from: [0.3, 0.2, 1] }); U.cam.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)); U.draw((T.now += 33)); U.post.settle(); U.draw((T.now += 33)); return U.post.pupil(); };
     return { home: at(3e13), out: at(3e20) };`,
  );
  check('the eye opens wide only outside of the galaxy', eye.home < 1.35 && eye.home > 1 && eye.out > 2, eye);
  check('no shader is broken', !shader.length, shader);
  check('no errors with keys', !errs.length, errs);
  await ctx.close();
};

const travel = async () => {
  const { p, errs, ctx } = await start();
  /** Flies somewhere and watches: how long, how close to anything, how even the picture moves. */
  const fly = (id, more = '') =>
    uni(
      p,
      `${more}
       const W = {}, low = {}, jumps = []; let done, was = null, t0 = 0, secs = 0, fastest = 0, turn = 0, wq = null;
       U.fly.to(${JSON.stringify(id)}).then(v => (done = v));
       const step = t => {
         secs = t;
         for (const x of U.items.all()) if (x.kind !== 'galaxy' && x.kind !== 'constellation') low[x.id] = Math.min(low[x.id] ?? 9e99, away(x.id) / x.r);
         // where the goal is seen: it must not jump from one picture to the next
         const c = U.rel(U.where(${JSON.stringify(id)})), n = len(c), dir = new THREE.Vector3(...c.map(v => v / n)).applyQuaternion(U.cam.q.clone().invert());
         if (was) { jumps.push(was.dir.angleTo(dir)); turn = Math.max(turn, U.cam.q.angleTo(wq)); }
         was = { dir }; wq = U.cam.q.clone(); fastest = Math.max(fastest, U.speed.kms);
         return U.fly.flying;
       };
       run(12, step); await ticks();
       const x = U.items.find(${JSON.stringify(id)});
       return { id: ${JSON.stringify(id)}, secs, done, far: away(x.id) / U.viewing(x), off: off(x.id), low: Math.min(...Object.values(low)), jump: Math.max(...jumps), turn, warp: U.u.uWarp.value, fastest, at: U.cam.at.a.id, chosen: U.chosen?.id, rest: U.speed.kms, back: U.fly.canBack };`,
    );
  const legs = [];
  for (const id of ['moon', 'station', 'mars', 'a star', 'a world', 'a galaxy', 'a deep star', 'earth']) legs.push(await fly(id));
  for (const l of legs) {
    check(
      `${l.id}: arrives with a good view`,
      l.done === true && Math.abs(l.far - 1) < 0.35 && l.off < 0.02 && l.chosen === l.id,
      l,
    );
    check(`${l.id}: takes some seconds, however far it is`, l.secs > 1.3 && l.secs < 9.6, l);
    check(`${l.id}: never touches anything on the way`, l.low > 1.0005, l);
    check(`${l.id}: the picture turns evenly`, l.turn < 0.1 && l.jump < 0.1, l);
    check(`${l.id}: stands still at the end`, l.rest === 0 && l.warp < 0.3, l);
  }
  check('the lines of light belong to the long flights', legs[3].fastest > 1e14 && legs[0].fastest < 3e6, legs[3]);
  // where the things stand depends on the day, and on some days a flight has to turn and to roll at once
  const days = [];
  for (let i = 0; i < 7; i++) {
    const l = await fly('moon', "S.t += 4 * 864e5; U.jump('earth'); run(0.5);"),
      tilt = await uni(p, `return Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(U.cam.q).z);`);
    days.push([l.turn, l.jump, tilt, l.off].map(v => +v.toFixed(3)));
  }
  check(
    'on no day is the picture whirled around',
    days.every(([turn, jump]) => turn < 0.08 && jump < 0.1),
    days,
  );
  check(
    'and it stands upright at the end',
    days.every(([, , tilt, off]) => tilt < 0.01 && off < 0.02),
    days,
  );
  check('the camera counts from what is close', legs[3].at === 'a star' && legs[6].at === 'a deep star', legs[6].at);
  // from the far side of a planet and of the Sun
  const around = [
    await fly(
      'moon',
      `U.jump('earth', { far: 7000, from: U.rel(U.where('moon')).map((v, i) => U.rel(U.where('earth'))[i] - v) }); run(0.2);`,
    ),
    await fly('mars', `U.jump('earth', { from: U.where('earth').p }); run(0.2);`),
    await fly('station', `U.jump('earth', { from: U.where('station').p.map((v, i) => U.where('earth').p[i] - v) }); run(0.2);`),
  ];
  for (const l of around)
    check(`${l.id}: goes around what stands between`, l.done && l.low > 1.0005 && Math.abs(l.far - 1) < 0.35, l);
  const figure = await fly('a figure');
  const sun = await uni(p, `return away('sun');`);
  check('a constellation is seen from right beside the Sun', figure.done && sun > 1.4e8 && sun < 1e9 && figure.off < 0.02, {
    figure,
    sun,
  });
  const link = await uni(
    p,
    `U.jump('earth'); run(0.1); U.jump('a figure'); run(0.2); return { sun: away('sun'), off: off('a figure') };`,
  );
  check('a link to a constellation ends there too', link.sun > 1.4e8 && link.sun < 1e9 && link.off < 0.02, link);
  // time runs a day a second: the goal moves, and afterwards one stays beside it
  const moving = await uni(
    p,
    `U.jump('earth'); run(0.2); let done; U.fly.to('moon').then(v => (done = v)); T.day = 864e5 / 30;
     run(10, () => U.fly.flying); await ticks(); const there = away('moon'), o = U.rel(U.where('moon')); run(3); const p2 = U.rel(U.where('moon'));
     let low = 9e99; U.jump('earth'); T.day *= 30; run(2, () => { low = Math.min(low, away('earth')); }); T.day = 0;
     return { done, there: there / U.viewing(U.items.find('moon')), kept: len(o.map((v, i) => v - p2[i])) / len(o), low };`,
  );
  check('arrives at something that moves', moving.done && Math.abs(moving.there - 1) < 0.35, moving);
  check('stays beside it while time runs fast', moving.kept < 0.01 && Math.abs(moving.low / 25484 - 1) < 0.02, moving);
  // a flight can be stopped at any moment, and leads back again
  const stop = await uni(
    p,
    `U.jump('earth'); run(0.3); const home = U.rel(U.where('earth')); let done; U.fly.to('a star').then(v => (done = v)); run(3); key('KeyD', true); run(0.1); key('KeyD', false); run(2.5); await ticks();
     const was = { done, flying: U.fly.flying, rest: U.speed.kms, far: away('earth') }; let back; U.fly.back().then(v => (back = v)); run(12, () => U.fly.flying); await ticks();
     return { ...was, back, home: len(home.map((v, i) => v - U.rel(U.where('earth'))[i])) };`,
  );
  check('a key takes over from a flight', stop.done === false && !stop.flying && stop.far > 1e8, stop);
  check('and it comes to rest', stop.rest < 1, stop);
  check('back leads to exactly where one was', stop.back === true && stop.home < 1, stop);
  // and on the way there, all words are about that place already, not about what one has left
  const back = await uni(
    p,
    `const o = {}, fly = async id => { U.fly.to(id); run(12, () => U.fly.flying); await ticks(); }, home = async () => { U.fly.back(); run(0.5); const c = U.chosen?.id; run(12, () => U.fly.flying); await ticks(); return [c, U.chosen?.id, away('earth') / U.viewing(U.items.find('earth'))]; };
     U.jump('earth'); run(0.3); U.choose('mars'); await fly('mars'); o.pressed = await home();
     U.choose('a star'); U.choose(null); await fly('mars'); o.free = await home();
     await fly('earth'); o.same = await home();
     U.fly.to('mars'); run(1.5); await fly('moon'); o.other = await home();
     await fly('mars'); U.fly.back(); run(1); key('KeyD', true); run(0.1); key('KeyD', false); run(1); await ticks(); o.stopped = U.fly.flying; o.again = await home();
     await fly('mars'); await fly('moon'); U.fly.back(); run(0.5); o.twice = await home();
     const last = async () => { await ticks(); await fly(U.chosen.id); U.fly.back(); run(12, () => U.fly.flying); await ticks(); return [U.chosen?.id, away('earth')]; };
     await fly('mars'); await fly('moon'); U.fly.gear = 64; key('KeyS', true); run(5); key('KeyS', false); U.fly.gear = 1; run(2); o.hand = await last();
     await fly('mars'); U.fly.to('a star'); run(3); key('KeyD', true); run(0.1); key('KeyD', false); run(2.5); o.broken = await last();
     return o;`,
  );
  for (const [what, k] of [
    ['what one flew to was chosen first', 'pressed'],
    ['nothing was chosen', 'free'],
    ['one flew to what one was at', 'same'],
    ['one changed the goal on the way', 'other'],
    ['the way back was broken off', 'again'],
    ['one went back twice', 'twice'],
  ])
    check(`back chooses where one was: ${what}`, back[k][0] === 'earth' && back[k][1] === 'earth' && Math.abs(back[k][2] - 1) < 0.05, back[k]); // prettier-ignore
  check('back to where one has flown by hand, far from everything, chooses what was chosen there', back.hand[0] === 'moon' && back.hand[1] > 1e9, back.hand); // prettier-ignore
  check('and so it does where a flight was broken off', back.broken[0] === 'a star' && back.broken[1] > 1e8, back.broken);
  check('a key takes over on the way back too', back.stopped === false, back.stopped);
  // the change of the camera's anchor cannot be seen, also a billion light years away
  const anchors = await uni(
    p,
    `const { rebased } = await import(${JSON.stringify(site.base)} + 'js/universe/space.js'); U.jump('a deep star'); run(0.2); const see = () => U.rel(U.where('a deep star'));
     const a = see(), other = U.where('a galaxy').a, mine = U.cam.at; U.cam.at = rebased(mine, other); run(0.1); const b = see(); return { far: len(a), off: len(a.map((v, i) => v - b[i])) / len(a), at: U.cam.at.a.id };`,
  );
  check('nothing jumps when the anchor changes', anchors.off < 0.02 && anchors.at === 'a deep star', anchors);
  check('no errors in flight', !errs.length, errs);
  await ctx.close();
};

/** The head: how fast it turns and rolls on a flight, and that it stands upright at the end, also where the way leads straight over or under the goal. */
const head = async () => {
  const { p, errs, ctx } = await start(),
    // 2.3 radians a second is the most that fly.js allows (HEAD)
    LIMIT = 2.33,
    WATCH = `
      const turned = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))), axis = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(U.cam.q).toArray(), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      // radians from upright, as far as there is an upright
      const tilt = () => { const up = U.fly.state.up, z = axis(0, 0, 1), k = dot(up, z), w = up.map((v, i) => v - z[i] * k); return len(w) < 0.05 * len(up) ? 0 : Math.abs(Math.atan2(dot(axis(1, 0, 0), w), dot(axis(0, 1, 0), w))); };
      const watch = (s, hz = 30, until = () => U.fly.flying) => { let was = U.cam.q.clone(), most = 0; run(s, () => { most = Math.max(most, turned(was, U.cam.q) * hz); was = U.cam.q.clone(); return until(); }, hz); return most; };
      const NOON = Date.UTC(2026, 0, 1), n = v => +v.toFixed(3);
      /** There and back: [most there, tilt, off the middle, most right after it, most back, how far from the picture that one had left] */
      const trip = (from, to, hz = 30) => { U.jump(from); run(0.2); const home = U.cam.q.clone(); U.fly.to(to); const there = watch(12, hz), t = tilt(), o = off(to), after = watch(0.5, hz, () => true); U.fly.back(); const back = watch(12, hz); return [there, t, o, after, back, turned(home, U.cam.q)].map(n); };
    `,
    calm = l => l[0] < LIMIT && l[1] < 0.01 && l[2] < 0.01 && l[3] < 0.01 && l[4] < LIMIT && l[5] < 0.01;
  for (const [from, to] of [
    ['earth', 'moon'],
    ['moon', 'earth'],
  ]) {
    const month = await uni(
      p,
      `${WATCH} const o = []; for (let i = 0; i < 27; i += 2) { S.t = NOON + i * 864e5; o.push([...trip('${from}', '${to}'), i]); } return o;`,
    );
    check(
      `from the ${from} to the ${to} and back the head turns calmly on all days of the month, and stands upright in the end`,
      month.every(calm),
      month.filter(l => !calm(l)),
    );
  }
  const steep = await uni(
    p,
    `${WATCH} const o = {}; S.t = NOON; for (const [a, z, hz] of [['earth', 'above'], ['above', 'earth', 15], ['mars', 'above', 60], ['moon', 'mars'], ['a galaxy', 'earth']]) o[a + ' > ' + z] = trip(a, z, hz);
     for (const m of [0, 13, 26, 39, 52, 65, 78, 91]) { S.t = NOON + m * 6e4; o['earth > polar ' + m] = trip('earth', 'polar'); o['polar > moon ' + m] = trip('polar', 'moon'); } return o;`,
  );
  check(
    'and so it does towards what is straight above and below, and over the poles',
    Object.values(steep).every(calm),
    Object.entries(steep).filter(([, l]) => !calm(l)),
  );
  // what one looks at after a link, too
  const link = await uni(
    p,
    `${WATCH} S.t = NOON + 26 * 6e4; U.jump('polar'); run(0.1); return [tilt(), off('polar'), len(U.fly.state.up)];`,
  );
  check('a link to a satellite shows it upright', link[0] < 0.01 && link[1] < 0.01 && Math.abs(link[2] - 1) < 1e-6, link);
  // time runs: half a day a second and ten days a second. Then the goal may be quicker than the head, which comes after it
  const time = await uni(
    p,
    `${WATCH} const o = []; for (const k of [0.5, 10]) for (let i = 0; i < 27; i += 5) { S.t = NOON + i * 864e5; U.jump('earth'); run(0.2); T.day = (k * 864e5) / 30; U.fly.to('moon'); const most = watch(12); const later = watch(3, 30, () => true); T.day = 0; o.push([most, later, tilt(), off('moon'), k, i].map(n)); } return o;`,
  );
  check(
    'the head is not whirled around while time runs fast either',
    time.every(l => l[0] < LIMIT && l[1] < LIMIT && l[2] < 0.02 && l[3] < 0.02),
    time,
  );
  // broken off in the middle: the picture goes on from where it is and gets upright by itself, calmly. Who looks almost straight up
  // or down sees nothing of what is missing then, so it counts how far the horizon leans
  const broken = await uni(
    p,
    `${WATCH} const o = []; for (const i of [22, 23, 24]) for (const s of [0.5, 1.5, 2.5, 3.2]) { S.t = NOON + i * 864e5; U.jump('earth'); run(0.2); U.fly.to('moon'); run(s); const was = U.cam.q.clone(), t = tilt(); U.fly.stop(); run(1 / 30); const jump = turned(was, U.cam.q) * 30, later = watch(9, 30, () => true); o.push([jump, later, t, Math.abs(dot(axis(1, 0, 0), U.fly.state.up)), U.fly.flying ? 1 : 0, i, s].map(n)); } return o;`,
  );
  check(
    'a flight that is broken off ends without a jerk, and the picture gets upright calmly',
    broken.some(l => l[2] > 1) && broken.every(l => l[0] < 1 && l[1] < 1 && l[3] < 0.15 && !l[4]),
    broken,
  );
  // looking around after such an arrival: a drag moves the picture evenly and leaves it upright
  const look = await uni(
    p,
    `${WATCH} const o = [], X = U.w / 2, Y = U.h / 2; for (const i of [12, 14, 26]) { S.t = NOON + i * 864e5; U.jump('earth'); run(0.2); U.fly.to('moon'); run(12, () => U.fly.flying); const far = away('moon'); let was = U.cam.q.clone(), jump = 0; const on = () => { jump = Math.max(jump, turned(was, U.cam.q)); was = U.cam.q.clone(); };
       point('pointerdown', 1, X, Y); for (let k = 1; k <= 30; k++) { point('pointermove', 1, X + k * 4, Y + k); run(1 / 30, on); } await new Promise(r => setTimeout(r, 120)); point('pointerup', 1, X + 120, Y + 30); run(2, on); const d = [jump, tilt(), off('moon'), away('moon') / far - 1];
       key('KeyS', true); run(1, on); key('KeyS', false); run(2, on); o.push([...d, jump, tilt(), off('moon')].map(n)); } return o;`,
  );
  check(
    'after the arrival a drag turns the goal around evenly, and one flies away from it straight',
    look.every(
      l => l[0] < 0.1 && l[1] < 0.05 && l[2] < 0.02 && Math.abs(l[3]) < 0.01 && l[4] < 0.1 && l[5] < 0.05 && l[6] < 0.02,
    ),
    look,
  );
  // a look with the controller takes over, like every other one
  const pad = await uni(
    p,
    `const axes = [0, 0, 0, 0]; U.jump('earth'); run(0.2); navigator.getGamepads = () => [{ connected: true, mapping: 'standard', axes, buttons: Array(17).fill({ value: 0 }) }]; dispatchEvent(new Event('gamepadconnected'));
     let done; U.fly.to('moon').then(v => (done = v)); run(1); axes[2] = 1; let broke = null; try { run(0.3); } catch (e) { broke = String(e); } navigator.getGamepads = () => []; run(0.5); await ticks(); return { broke, done, flying: U.fly.flying };`,
  );
  check('a look with a game controller takes over from a flight', !pad.broke && pad.done === false && !pad.flying, pad);
  check('no errors while the head turns', !errs.length, errs);
  await ctx.close();
};

const touch = async () => {
  const { p, errs, ctx } = await start(phone);
  const got = await uni(
    p,
    `const o = {}, W = U.w, H = U.h, dist = () => away('earth');
     const d0 = dist(), a = U.rel(U.where('earth')); drag([[W / 2, H / 2, W / 2 + 90, H / 2]]); const during = U.rel(U.where('earth')); run(1.5); const b = U.rel(U.where('earth'));
     o.round = { same: dist() / d0, moved: len(a.map((v, i) => v - b[i])) / d0, glide: len(during.map((v, i) => v - b[i])) / d0, off: off('earth') };
     drag([[W / 2 - 30, H / 2, W / 2 - 100, H / 2], [W / 2 + 30, H / 2, W / 2 + 100, H / 2]]); run(1.5); o.near = dist() / d0;
     drag([[W / 2 - 120, H / 2, W / 2 - 25, H / 2], [W / 2 + 120, H / 2, W / 2 + 25, H / 2]]); run(1.5); drag([[W / 2 - 120, H / 2, W / 2 - 25, H / 2], [W / 2 + 120, H / 2, W / 2 + 25, H / 2]]); run(1.5); o.out = dist() / d0;
     let least = 9; for (let i = 0; i < 9; i++) { drag([[W / 2 - 20, H / 2, W / 2 - 150, H / 2], [W / 2 + 20, H / 2, W / 2 + 150, H / 2]], 5); run(0.4, () => (least = Math.min(least, dist() / 6371))); } o.least = least;
     U.jump('earth'); run(0.2); drag([[W / 2 - 40, H / 2, W / 2 + 20, H / 2], [W / 2 + 40, H / 2, W / 2 + 100, H / 2]]); run(1); o.pan = off('earth'); o.want = Math.atan((120 * Math.tan((U.cam.fov * Math.PI) / 360)) / H); o.pand = dist() / d0;
     U.jump('earth'); run(0.2); const q = U.cam.q.clone(); drag([[W / 2 - 80, H / 2, W / 2, H / 2 - 80], [W / 2 + 80, H / 2, W / 2, H / 2 + 80]], 20); run(1); o.twist = q.angleTo(U.cam.q); o.twistOff = off('earth');
     U.choose(null); U.jump('sun', { far: 1e13 }); run(0.2); const v = view(), at = U.cam.at.p.slice(); drag([[W / 2, H / 2, W / 2 + 90, H / 2]]); run(1.5); const w = view(); o.head = Math.acos(v[0] * w[0] + v[1] * w[1] + v[2] * w[2]); o.stay = len(at.map((x, i) => x - U.cam.at.p[i]));
     U.fly.stick(0, 1); run(1.5); o.stick = +U.speed; U.fly.stick(0, 0); run(2.5); o.rest = +U.speed;
     U.jump('earth'); run(0.2); let done; U.fly.to('a star').then(x => (done = x)); run(2.5); point('pointerdown', 1, 50, 50); point('pointermove', 1, 54, 50); run(0.1); o.tap = U.fly.flying; point('pointermove', 1, 90, 50); run(0.1); point('pointerup', 1, 90, 50); await ticks(); o.taken = done;
     U.jump('earth'); run(0.2); U.fly.nearer(W / 2, H / 2); run(2); o.nearer = dist() / d0;
     U.fly.orbit(true); const c = U.rel(U.where('earth')); run(5); const e = U.rel(U.where('earth')); o.circle = len(c.map((x, i) => x - e[i])) / len(c); o.circled = len(e) / len(c); o.on = U.fly.orbiting; drag([[50, 50, 80, 50]]); o.end = U.fly.orbiting;
     U.fly.active(false); const s = U.cam.at.p.slice(); point('pointerdown', 1, 50, 50); point('pointermove', 1, 150, 50); key('KeyW', true); run(0.5); o.asleep = len(s.map((x, i) => x - U.cam.at.p[i]));
     return o;`,
  );
  check(
    'one finger turns the planet around, and it glides on',
    got.round.moved > 0.3 && got.round.glide > 0.01 && got.round.off < 0.02,
    got.round,
  );
  check('and keeps the distance', Math.abs(got.round.same - 1) < 0.01, got.round);
  check('two fingers apart fly closer, together further away', got.near < 0.75 && got.out > got.near * 2, got);
  check('no pinch leads into the ground', got.least > 1, got.least);
  check('two fingers side by side move the picture', Math.abs(got.pan / got.want - 1) < 0.3 && Math.abs(got.pand - 1) < 0.2, got);
  check('a twist rolls it', got.twist > 0.8 && got.twistOff < 0.1, got);
  check('far from everything a finger turns the head', got.head > 0.1 && got.stay < 1, got);
  check('the joystick flies and comes to rest', got.stick > 1e10 && got.rest < 1e4, got);
  check('a tap leaves a flight alone, a drag takes over', got.tap === true && got.taken === false, got);
  check('a double tap flies closer', got.nearer < 0.6, got.nearer);
  check(
    'the slow circle keeps its distance and ends with a touch',
    got.circle > 0.05 && Math.abs(got.circled - 1) < 0.01 && got.on && !got.end,
    got,
  );
  check('nothing reacts while the tab is not shown', got.asleep === 0, got.asleep);
  check('no errors with fingers', !errs.length, errs);
  await ctx.close();
};

const calm = async () => {
  const { p, errs, ctx } = await start({ reducedMotion: 'reduce' });
  const got = await uni(
    p,
    `let done, warp = 0; const heard = []; U.on('leave', () => heard.push('leave')); U.on('arrive', x => heard.push('arrive ' + x.id));
     const v = await U.goTo('a galaxy'); const near = away('a galaxy') / U.viewing(U.items.find('a galaxy')); run(1, () => (warp = Math.max(warp, U.u.uWarp.value)));
     key('KeyS', true); run(6, () => (warp = Math.max(warp, U.u.uWarp.value))); key('KeyS', false); run(1); const b = await U.fly.back();
     return { v, near, warp, heard, b, home: away('earth') / U.viewing(U.items.find('earth')), none: await U.goTo('nothing') };`,
  );
  // the old place fades away into the new one: that is the picture from just before, at every jump and not only at the first
  const through = await uni(
    p,
    `const gl = U.renderer.getContext(), small = new THREE.WebGLRenderTarget(40, 30), b = new Uint8Array(4800), out = [];
     const light = () => { U.renderer.readRenderTargetPixels(small, 0, 0, 40, 30, b); return b.reduce((s, v, i) => s + (i % 4 < 3 ? v : 0), 0) / 3600; };
     const draw = () => { for (let i = 0; i < 30; i++) U.draw((T.now += 33)); };
     await U.goTo('earth'); draw(); while (gl.getError());
     for (const id of ['a galaxy', 'mars', 'a galaxy', 'earth']) {
       U.post.end.uniforms.hold.value = 0; U.post.run(U.post.end, small); const before = light();
       await U.goTo(id); U.post.copy(U.post.end.uniforms.held.value, small); const held = light(), wrong = gl.getError(); draw();
       out.push([id, before, held, wrong]);
     }
     small.dispose(); return out;`,
  );
  check('at every jump the picture from just before is what fades away', through.every(x => Math.abs(x[1] - x[2]) < 2), through); // prettier-ignore
  check('and these pictures are not all alike', Math.abs(through[0][1] - through[1][1]) > 8, through);
  check('the graphics have nothing to complain about', through.every(x => !x[3]), through); // prettier-ignore
  check('with less motion one is there at once', got.v === true && Math.abs(got.near - 1) < 0.35, got);
  check('without any lines of light', got.warp === 0, got.warp);
  check('leave and arrive are told', got.heard.join() === 'leave,arrive a galaxy,leave', got.heard);
  check('and back again', got.b === true && Math.abs(got.home - 1) < 0.05, got);
  check('a flight to nothing says so', got.none === false);
  check('no errors with less motion', !errs.length, errs);
  await ctx.close();
};

await together([keys, travel, head, touch, calm], e => check('a part broke off', false, String(e.stack || e).slice(0, 600)), 2);
await br.close();
site.close();
done();
