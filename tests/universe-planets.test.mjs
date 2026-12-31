// Planets and moons of the universe: that they are where they should be, turn the right side to the Sun, have all their files, and
// can be seen, lit from the right side, on a computer and on a phone.
import fs from 'node:fs';
import path from 'node:path';
import { browser, checks, context, open, phone, root, serve, together } from './lib.mjs';
import * as E from '../js/astro/ephem.js';
import { LOOK, axesOf } from '../js/universe/look/bodies.js';
const { check, done } = checks('universe-planets');
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = v => v.map(x => x / Math.hypot(...v)),
  data = path.join(root, 'data/universe'),
  has = f => fs.existsSync(path.join(data, f));

/* ---- the files ---- */
const { moons, big } = JSON.parse(fs.readFileSync(path.join(data, 'core/planets-moons.json'), 'utf8'));
check('all known moons are there', moons.length > 440, moons.length);
check(
  'and the large bodies beyond Neptune',
  big.length >= 15 && big.every(b => b.el.length === 8 && b.el.every(Number.isFinite)),
);
const lost = [];
for (const [id, o] of Object.entries(LOOK)) {
  const m = o.map;
  if (!has(m.core === false ? `planets/${m.name}-1.webp` : `core/planets-${m.name}-1.webp`)) lost.push(`${id} 1`);
  for (const [k, n] of [
    [2, 1],
    [4, 2],
    [8, 8],
  ])
    if (k <= m.top) for (let i = 0; i < n; i++) if (!has(`planets/${m.name}-${k}-${i}.webp`)) lost.push(`${id} ${k}-${i}`);
  if (o.relief && !has('planets/' + o.relief.file)) lost.push(`${id} heights`);
}
check('every map has all its pieces', !lost.length, lost);
const size = d => fs.readdirSync(path.join(data, d)).map(f => fs.statSync(path.join(data, d, f)).size);
check('no file is too large to publish', Math.max(...size('planets')) < 24e6);
check('all maps together stay in their budget', size('planets').reduce((a, b) => a + b, 0) < 116e6);

// the fine map of Mars: the square that holds Gale Crater, as its server counts them (looked up there: level 9, row 269, column 902)
{
  const l = LOOK.mars.tiles.find(l => l.url(0, 0).includes('/9/')),
    x = Math.floor(((137.44 + 180) / 360) * l.nx),
    y = Math.floor(((90 + 4.59) / 360) * l.nx);
  check(
    'the photographs of Mars are asked for where they are',
    l.cut === 2 && l.url(Math.floor(x / 2), Math.floor(y / 2)).endsWith('/OnMars/CTX/MapServer/tile/9/269/902'),
    l.url(Math.floor(x / 2), Math.floor(y / 2)),
  );
  const steps = LOOK.mars.tiles.map(l => l.nx * l.size);
  check(
    'every level is finer than the one before',
    steps.every((v, i) => !i || v > steps[i - 1]),
    steps,
  );
}

/* ---- which side faces where ---- */
// noon at the equinox of 2025 (20 March, 9:01 UTC): the Sun stands over the equator at 46.6 degrees east
const at = E.days(Date.UTC(2025, 2, 20, 9, 1, 25)),
  toSun = unit(E.helio(E.PLANETS[2], at)).map(v => -v),
  earth = axesOf('earth', at),
  lon = (Math.atan2(dot(toSun, earth[1]), dot(toSun, earth[0])) * 180) / Math.PI;
check(
  'the Sun stands over the right place on the Earth',
  Math.abs(lon - 46.5) < 0.6 && Math.abs(dot(toSun, earth[2])) < 0.002,
  lon,
);
let worst = 1;
for (let d = 9000; d < 9060; d += 3.7) worst = Math.min(worst, -dot(axesOf('moon', d)[0], unit(E.moonVec(d))));
check('the Moon shows the Earth its face', worst > Math.cos((11 * Math.PI) / 180), worst);
const ring = unit(E.RING);
check('Saturn stands upright in its rings', dot(axesOf('saturn', 9500)[2], ring) > 0.9999);

/* ---- on the screen ---- */
const LAYERS = `export const LAYERS = [['planets', () => import('./layers/planets.js')]];`,
  site = await serve(p => (p === 'js/universe/layers.js' ? LAYERS : undefined)),
  br = await browser({ maps: true }),
  TOOLS = `const U = document.querySelector('canvas.space').universe, P = U.layers.get('planets'), len = v => Math.hypot(...v), rest = () => new Promise(r => setTimeout(r, 20));
  /** Draws until something is so. */
  const until = async (f, n = 900) => { for (let i = 0; i < n; i++) { U.draw(); if (f()) return true; await rest(); } return false; };
  /** Mean brightness and colour of a small field around a point of the screen, -1 to 1 from left to right and from top to bottom. */
  const seen = (x, y) => { U.post.settle?.(); U.draw(); const g = U.renderer.getContext(), W = g.drawingBufferWidth, H = g.drawingBufferHeight, b = new Uint8Array(4 * 36);
    g.readPixels(Math.round((x + 1) / 2 * W) - 3, Math.round((1 - y) / 2 * H) - 3, 6, 6, g.RGBA, g.UNSIGNED_BYTE, b); const c = [0, 0, 0]; b.forEach((v, i) => i % 4 < 3 && (c[i % 4] += v / 36)); return c; };
  const light = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
  /** Direction from the body to the camera with the Sun at so many degrees to the right. */
  const beside = (id, deg) => { const v = P.bodies.get(id).item.at(U.days()).p, s = v.map(x => -x / len(v)), l = Math.hypot(s[0], s[1]), side = [-s[1] / l, s[0] / l, 0], a = deg * Math.PI / 180; return [0, 1, 2].map(i => s[i] * Math.cos(a) + side[i] * Math.sin(a)); };`,
  uni = (p, code) => p.evaluate(c => new (Object.getPrototypeOf(async () => {}).constructor)(c)(), TOOLS + code);
async function start(opts = {}, level = 'low') {
  const ctx = await context(br, { viewport: { width: 420, height: 320 }, ...opts });
  await ctx.addInitScript(l => localStorage.setItem('hb.universe.level', JSON.stringify(l)), level);
  const got = await open(ctx, site.base, '#/astro/universe'),
    bad = [];
  got.p.on('console', m => /THREE|shader|universe/i.test(m.text()) && m.type() === 'error' && bad.push(m.text().slice(0, 300)));
  await got.p.waitForFunction(() => document.querySelector('canvas.space')?.universe?.layers.get('planets')?.bodies, null, {
    timeout: 30000,
  });
  await uni(got.p, `await U.ready; U.play(false); U.S.live = false; U.S.play = false;`);
  return { ...got, ctx, bad };
}
const computer = async () => {
  const { p, errs, bad, ctx } = await start();
  const e = await uni(
    p,
    `U.jump('earth', { from: beside('earth', 75), far: 26000 }); const ok = await until(() => P.bodies.get('earth').surface?.full());
     // the Sun may stand on either side of the picture: the brighter side has to be the one towards it
     const s = new U.THREE.Vector3(...P.bodies.get('earth').sun).applyQuaternion(U.cam.q.clone().invert()), k = 0.19 / Math.hypot(s.x, s.y);
     const day = light(seen(s.x * k, -s.y * k * U.f.w / U.f.h)), night = light(seen(-s.x * k, s.y * k * U.f.w / U.f.h));
     return { ok, day, night, room: P.room().item.id, km: P.room().km };`,
  );
  check(
    'the Earth is there, bright on the side of the Sun and dark on the other',
    e.ok && e.day > 25 && e.night < e.day * 0.4,
    e,
  );
  check('it is what one slows down for', e.room === 'earth' && e.km > 15000 && e.km < 21000, e);
  const s = await uni(
    p,
    `U.jump('saturn'); const ok = await until(() => P.bodies.get('saturn').surface?.full() && P.bodies.get('saturn').disc?.uniforms.uFade.value > 0.98);
     const b = P.bodies.get('saturn'), z = P.axes('saturn')[2], c = U.cam.q, up = Math.asin(Math.abs((b.rel[0] * z[0] + b.rel[1] * z[1] + b.rel[2] * z[2]) / len(b.rel)));
     return { ok, up: up * 180 / Math.PI, moons: b.kids.length, open: b.open };`,
  );
  check('Saturn has its rings, seen from above', s.ok && s.up > 15 && s.up < 40, s);
  check('and its moons', s.moons > 270 && s.open, s);
  const m = await uni(
    p,
    `const it = U.items.find('Mimas'), f = it.facts(U.days()); U.jump('Mimas'); const ok = await until(() => P.bodies.get('Mimas').surface?.ready());
     const small = P.bodies.get('Pan') || [...P.bodies.values()].find(b => b.up?.id === 'saturn' && b.r < 20); U.jump(small.item); const lump = await until(() => small.rock?.group.visible);
     const spot = U.items.find('mars-olympus-mons'), d = U.days(), v = spot.at(d).p.map((x, i) => x - P.bodies.get('mars').at[i]);
     return { ok, lump, facts: f.length, high: len(v), found: (await U.items.search('Olympus Mons', 5)).length };`,
  );
  check('a mapped moon and a small one can be seen', m.ok && m.lump && m.facts >= 3, m);
  check('Olympus Mons lies on the ground of Mars', m.high > 3370 && m.high < 3425 && m.found > 0, m);
  // a picture that holds four tiles comes once; one that never comes is not asked for for ever
  const t = await uni(
    p,
    `const { tileWindow } = await import('./js/universe/look/tiles.js'), asked = {}, was = window.fetch;
     const c = new OffscreenCanvas(512, 512); c.getContext('2d').fillRect(0, 0, 512, 512); const png = await c.convertToBlob();
     window.fetch = async u => { if (!String(u).includes('tiles.test')) return was(u); asked[u] = (asked[u] || 0) + 1; if (String(u).includes('bad')) throw new TypeError('Failed to fetch'); return new Response(png); };
     const T = tileWindow(U, { patience: 10, levels: ['good', 'bad'].map((n, i) => ({ url: (x, y) => 'https://tiles.test/' + n + '/' + x + '/' + y, nx: 64 << i, size: 256, cut: 2 })) });
     for (let i = 0; i < 60; i++) { T.update(0.51, 0.26, 1e-6, { dt: 0.1 }); await rest(); }
     window.fetch = was; T.dispose();
     const n = k => Object.entries(asked).filter(e => e[0].includes(k)).map(e => e[1]);
     return { good: n('good'), bad: n('bad'), luck: T.luck };`,
  );
  check(
    'a picture of four tiles comes over the network once',
    t.good.length > 1 && Math.max(...t.good) === 1 && t.luck[0].came,
    t,
  );
  check('what never comes is given up', t.bad.length > 0 && t.bad.length <= 9 && Math.max(...t.bad) <= 12, t);
  const dark = await uni(
    p,
    `const R = U.renderer.render, out = []; U.renderer.render = () => {};
     try { for (const b of P.bodies.values()) { if (b.kind === 'moon' && b.r < 60) continue; U.jump(b.item); U.draw(); const c = U.rel(b.item.at(U.days())), v = b.item.at(U.days()).p, deg = Math.acos((c[0] * v[0] + c[1] * v[1] + c[2] * v[2]) / len(c) / len(v)) * 180 / Math.PI; if (!(deg < 62)) out.push([b.id, Math.round(deg)]); } }
     finally { U.renderer.render = R; } return out;`,
  );
  check('one arrives on the sunlit side of every planet and large moon', !dark.length, dark);
  check('no errors', !errs.length && !bad.length, [errs, bad]);
  await ctx.close();
};
const small = async () => {
  const { p, errs, bad, ctx } = await start(phone);
  const m = await uni(
    p,
    `U.jump('moon', { from: beside('moon', 20) }); const ok = await until(() => P.bodies.get('moon').surface?.full()); return { ok, c: seen(0, 0) };`,
  );
  check('the Moon on a phone', m.ok && Math.min(...m.c) > 20, m);
  check('no errors on a phone', !errs.length && !bad.length, [errs, bad]);
  await ctx.close();
};
await together([computer, small], e => check('runs to the end', false, e.stack), 1);
await br.close();
site.close();
done();
