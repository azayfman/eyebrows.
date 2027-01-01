// Planets and moons of the universe: that they are where they should be, turn the right side to the Sun, have all their files, and
// can be seen, lit from the right side, on a computer and on a phone.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { SLOW, browser, checks, context, open, phone, root, serve, together } from './lib.mjs';
import * as E from '../js/astro/ephem.js';
import { LOOK, axesOf, moonPath } from '../js/universe/look/bodies.js';
import { cloudDay, cloudPicture } from '../js/universe/look/today.js';
const { check, done } = checks('universe-planets');
const light = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = v => v.map(x => x / Math.hypot(...v)),
  data = path.join(root, 'data/universe'),
  has = f => fs.existsSync(path.join(data, f));

/* ---- the files ---- */
const { moons, big } = JSON.parse(fs.readFileSync(path.join(data, 'core/planets-moons.json'), 'utf8'));
check('all known moons are there', moons.length > 440, moons.length);
const listed = JSON.parse(fs.readFileSync(path.join(root, 'data/asteroids.json'), 'utf8')).data.moons,
  missing = Object.entries(listed).filter(([id, n]) => n >= 2 && n - moons.filter(m => m[1] === id).length > 0);
// JPL can find new ones on any day, so a few may be missing for a while
check(
  'as many as in the list of JPL',
  missing.every(([id, n]) => n - moons.filter(m => m[1] === id).length < 15) && moons.some(m => m[0] === 'S2009_S_1'),
  missing,
);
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
// where small moons are, in km from their planet: from JPL Horizons, in the plane of the Earth's orbit, on 31 December 2026 and 1 March 2015
const row = n => moons.find(m => m[0] === n),
  turnOff = (a, b) => (Math.acos(Math.min(1, dot(a, b) / Math.hypot(...a) / Math.hypot(...b))) * 180) / Math.PI,
  days = [Date.UTC(2026, 11, 31), Date.UTC(2015, 2, 1)].map(E.days);
for (const [n, ...real] of [
  ['Mimas', [-129812, -113587, 77071], [-176272, -48387, 45412]],
  ['Hyperion', [-1207717, -505788, 365849], [-1396814, 466260, -96845]],
  ['Phoebe', [-6743977, -8554378, 873890], [-12470396, 2048571, 1516200]],
  ['Janus', [-106102, 99853, -42348], [-140548, 51928, -13272]],
  ['Epimetheus', [-116209, -81025, 52663], [75330, 114178, -68186]],
  ['Helene', [155785, -312785, 150269], [-10546, 331309, -174114]],
  ['Telesto', [-132312, 235687, -117543], [-186585, 210259, -88155]],
  ['Methone', [181267, -67242, 17686], [116375, -142120, 63124]],
  ['Proteus', [-47222, -106100, -19153], [45650, -94332, -53592]],
  ['Puck', [-53001, 3057, -66897], [63861, -6478, 57669]],
  ['Sycorax', [4129544, 16633132, -555855], [-6017930, -2019120, 2786608]],
  ['Amalthea', [24719, 179044, 7183], [-129233, -127474, -5598]],
  ['Himalia', [-6970242, -10584315, -2643099], [-8984312, 4178820, 5269750]],
  ['Pasiphae', [-2148468, 15516218, -2580511], [23552340, 7788171, -2168889]],
  ['Nix', [-33788, -32727, 6436], [-35376, -23316, 24264]],
  ['Hydra', [1949, -33068, -56983], [40668, 14105, -48887]],
  ['Styx', [28759, 11095, -32447], [-16297, 5509, 37172]],
  ['Nereid', [-1575460, -630966, -132788], [-1885956, -282685, -127480]],
]) {
  const off = real.map((v, i) => turnOff(moonPath(row(n))(days[i]), v));
  // the far ones are pulled about by the Sun: for those the page says how far they can be off
  check(
    `${n} is where JPL has it`,
    off.every(x => x < Math.max(3, 1.3 * row(n)[14])),
    off,
  );
}
check(
  'every moon has its own name and an orbit',
  new Set(moons.map(m => m[0])).size === moons.length && moons.every(m => m[2] > 1000 && m[8] > 0),
);
check(
  'most moons are right to a few degrees, and none is far off',
  // 180: one in the rings that was only seen once. The facts say that its place is a guess
  moons.filter(m => m[14] < 5).length > 200 && moons.every(m => m[14] <= 35 || m[0] === 'S2009_S_1'),
  moons.filter(m => m[14] > 35).map(m => m[0]),
);
const ring = unit(E.RING);
check('Saturn stands upright in its rings', dot(axesOf('saturn', 9500)[2], ring) > 0.9999);

/* ---- the clouds of the day ---- */
const now = Date.UTC(2027, 0, 1, 10),
  dayFor = s => cloudDay(Date.parse(s), now);
check('the clouds of a day are those of its own picture', dayFor('2012-10-29T15:00Z') === '2012-10-29');
check(
  'for now they are those of the last whole day',
  dayFor('2027-01-01T10:00Z') === '2026-12-31' && cloudDay(now - 6 * 36e5, now - 6 * 36e5) === '2026-12-30',
  dayFor('2027-01-01T10:00Z'),
);
check('nobody has photographed the future or 1999', dayFor('2027-02-01T00:00Z') === '' && dayFor('1999-06-01T00:00Z') === '');
check(
  'each time is asked of a satellite that was there',
  /LAYERS=MODIS_Terra_/.test(cloudPicture('2005-07-10', 1024)) &&
    /LAYERS=VIIRS_SNPP_/.test(cloudPicture('2016-07-10', 1024)) &&
    /LAYERS=VIIRS_NOAA20_.*WIDTH=1024&HEIGHT=512&TIME=2026-12-31/.test(cloudPicture('2026-12-31', 1024)),
);
check(
  'how each month differs from August is there',
  [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12].every(m => has(`planets/earth-month-${m}.webp`)),
);

/* ---- on the screen ---- */
const LAYERS = `export const LAYERS = [['planets', () => import('./layers/planets.js')], ['craft', () => import('./layers/craft.js')]];`,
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
/** A picture of so many texels, made of colour(x, y) -> [red, green, blue]. */
function png(w, h, colour) {
  const rows = Buffer.concat(
      Array.from({ length: h }, (_, y) => Buffer.from([0, ...Array.from({ length: w }, (_, x) => colour(x / w, y / h)).flat()])),
    ),
    part = (name, body) => {
      const b = Buffer.concat([Buffer.from(name), body]),
        n = Buffer.alloc(4),
        c = Buffer.alloc(4);
      n.writeUInt32BE(body.length);
      c.writeUInt32BE(zlib.crc32(b));
      return Buffer.concat([n, b, c]);
    },
    head = Buffer.alloc(13);
  head.writeUInt32BE(w);
  head.writeUInt32BE(h, 4);
  head.set([8, 2], 8);
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    part('IHDR', head),
    part('IDAT', zlib.deflateSync(rows)),
    part('IEND', Buffer.alloc(0)),
  ]);
}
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
  check('and its moons', s.moons >= 293 && s.open, s);
  const told = await uni(
    p,
    `await until(() => P.bodies.get('4 Vesta').path && U.items.find('-203')); const facts = (id, t) => Object.fromEntries(U.items.find(id).facts(t ? E.days(Date.parse(t)) : U.days())),
       E = await import('./js/astro/ephem.js'), off = (id, t, v) => { const a = U.items.find(id).at(E.days(Date.parse(t))).p; return Math.hypot(...a.map((x, i) => x - v[i] * E.AU)); };
     const c = U.items.find('-203'), d = E.days(Date.parse('2011-08-01T00:00Z')), a = [...c.at(d).p], v = U.items.find('4 Vesta').at(d).p;
     return { saturn: facts('saturn')['Known moons'], moon: facts('moon', '2027-01-15T12:00Z'), name: U.items.find('S2009_S_1').name, dawn: Math.hypot(...a.map((x, i) => x - v[i])),
       vesta: off('4 Vesta', '2011-08-01T00:00Z', [1.4705765, -1.6806793, -0.1281265]), ceres: off('1 Ceres', '2015-03-06T00:00Z', [0.2397882, -2.8542515, -0.1338801]),
       places: (await U.items.search('Blue Ghost', 3)).length, failed: U.items.find('moon-luna-25-failed')?.text };`,
  );
  check(
    "the facts give the number of moons of JPL's list",
    /^\d{3} \(JPL's list, /.test(told.saturn) && told.name === 'S/2009 S 1',
    told,
  );
  check('Vesta and Ceres are where craft found them', told.vesta < 2000 && told.ceres < 2000 && told.dawn < 2000, told);
  check(
    'the Moon tells its phase and when it is new and full',
    /^(First quarter|Waxing \w+), \d+% lit$/.test(told.moon.Phase) &&
      /22/.test(told.moon['Next Full Moon']) &&
      /Feb/.test(told.moon['Next New Moon']),
    told.moon,
  );
  check('landings of the last years can be visited, failed ones say so', told.places > 0 && /failed/.test(told.failed), told);
  const m = await uni(
    p,
    `const it = U.items.find('Mimas'), f = it.facts(U.days()); U.jump('Mimas'); const ok = await until(() => P.bodies.get('Mimas').surface?.ready());
     const small = P.bodies.get('Pan') || [...P.bodies.values()].find(b => b.up?.id === 'saturn' && b.r < 20); U.jump(small.item); const lump = await until(() => small.rock?.group.visible);
     const spot = U.items.find('mars-olympus-mons'), d = U.days(), v = spot.at(d).p.map((x, i) => x - P.bodies.get('mars').at[i]);
     return { ok, lump, facts: f.length, high: len(v), found: (await U.items.search('Olympus Mons', 5)).length };`,
  );
  check('a mapped moon and a small one can be seen', m.ok && m.lump && m.facts >= 3, m);
  check('Olympus Mons lies on the ground of Mars', m.high > 3370 && m.high < 3425 && m.found > 0, m);
  // cities, countries and one's own place, from the lists of the app
  const towns = await uni(
    p,
    `const E = await import('./js/astro/ephem.js'), { put } = await import('./js/core/store.js'), d = U.days(), out = {};
     out.none = (await U.items.search('my place', 5)).map(x => x.name).includes('My place');
     const own = async () => [U.items.count('home'), (await U.items.list('home')).map(x => x.name).join()].join();
     out.own = [await own()]; put('home', { name: 'Testville', lat: 10, lon: 20 }); out.own.push(await own());
     for (const w of ['Kourou', 'New York', 'London', 'Paris', 'London, Canada', 'France', 'my place', 'Testville', 'Saturn', 'USA'])
       out[w] = (await U.items.search(w, 5)).map(x => [x.id, x.name, x.kind]);
     const off = (id, lat, lon) => { const a = U.items.find(id).at(d).p, b = P.bodies.get('earth').item.at(d).p;
       const v = E.toEq([0, 1, 2].map(i => a[i] - b[i])), h = E.sky(d, { lat, lon }).here.map(x => x * E.AU); return Math.hypot(...v.map((x, i) => x - h[i])); };
     out.off = [off(out.London[0][0], 51.509, -0.126), off(out.Kourou[0][0], 5.163, -52.643), off('home', 10, 20)];
     out.facts = U.items.find(out.London[0][0]).facts(d); out.home = [U.items.find('home').name, U.items.find('home').facts(d).length];
     out.guiana = U.items.find(out.Kourou[0][0]).facts(d).find(f => f[0] === 'In'); out.link = U.items.find('town:35.69,139.69,200,Tokyo').name; out.bad = [U.items.find('town:95,10,200,X'), U.items.find('town:x')];
     const all = await U.items.warm(); let t = performance.now(); for (const w of ['s', 'san', 'andr', 'new york', 'orion', 'm31']) await U.items.hits(w, 40); out.ms = (performance.now() - t) / 6;
     return out;`,
  );
  const first = w => towns[w][0]?.join(' ') || '';
  const byNumber = await uni(
    p,
    `const out = []; for (const w of ['90377', 'Asteroid 136199', '136,108', '1 Ceres', '50000 Quaoar']) out.push((await U.items.search(w, 3))[0]?.name); return out.join();`,
  );
  check('a dwarf planet is found by its number', byNumber === 'Sedna,Eris,Haumea,Ceres,Quaoar', byNumber);
  const otherNumber = await uni(
    p,
    `U.items.add({ id: 'test-5000', name: 'Testing Union', also: ['Asteroid 5000'], kind: 'asteroid', rank: 3, at: () => ({ p: [1, 0, 0] }) });
     const out = [(await U.items.hits('Asteroid 5000', 5)).map(h => h.item.name)[0]];
     for (const w of ['Asteroid 20000', '20,000', 'Asteroid 50000', 'Quaoat']) out.push((await U.items.close(w)).map(x => x.name).join('+')); return out.join();`,
  );
  check('a number is never taken for a slip of another one', otherNumber === 'Testing Union,,,Quaoar,Quaoar', otherNumber);
  check('Kourou is found', /^town:5.16.* Kourou town$/.test(first('Kourou')) && towns.guiana[1] === 'French Guiana', [
    towns.Kourou,
    towns.guiana,
  ]);
  check('New York is found', /New York City town$/.test(first('New York')), towns['New York']);
  check(
    'London and Paris are the cities, not the asteroids',
    /^town:51.* London town/.test(first('London')) && /^town:48.* Paris town/.test(first('Paris')),
    [towns.London, towns.Paris],
  );
  check('the other London has its country', /London, Canada town/.test(first('London, Canada')), towns['London, Canada']);
  check(
    'countries are found, also by a short name',
    /^land:.* France land/.test(first('France')) && / United States land/.test(first('USA')),
    [towns.France, towns.USA],
  );
  check(
    "one's own place is offered when there is one, and its link does not say where it is",
    !towns.none && first('my place') === 'home My place home' && first('Testville') === 'home My place home',
    [towns.none, towns['my place'], towns.Testville],
  );
  check('and it stands in the lists', towns.own.join(' ') === '0, 1,My place', towns.own);
  check('planets still come first', /^saturn Saturn/.test(first('Saturn')), towns.Saturn);
  check('a city stands where it is on the turning Earth, within 12 km', Math.max(...towns.off) < 12, towns.off);
  check(
    'it has its country and the time of day',
    towns.facts.some(f => f[1] === 'United Kingdom') && towns.facts.some(f => /Day|Twilight|Night/.test(f[1])),
    towns.facts,
  );
  check('a link to a city works without the list, a broken one does not', towns.link === 'Tokyo' && towns.bad.every(x => !x), [
    towns.link,
    towns.bad,
  ]);
  check('the search stays quick', towns.ms < 400 * SLOW, towns.ms);
  // a picture that holds four tiles comes once; one that never comes is not asked for for ever
  const t = await uni(
    p,
    `const { tileWindow } = await import('./js/universe/look/tiles.js'), asked = {}, was = window.fetch, cut = window.createImageBitmap, why = [];
     window.createImageBitmap = (...a) => cut(...a).catch(e => { why.push(String(e)); throw e; });
     const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').fillRect(0, 0, 512, 512);
     const png = Uint8Array.from(atob(c.toDataURL('image/png').split(',')[1]), x => x.charCodeAt(0));
     window.fetch = async u => { if (!String(u).includes('tiles.test')) return was(u); asked[u] = (asked[u] || 0) + 1; if (String(u).includes('bad')) throw new TypeError('Failed to fetch'); return new Response(png.slice(), { headers: { 'content-type': 'image/png' } }); };
     const T = tileWindow(U, { patience: 10, levels: ['good', 'bad'].map((n, i) => ({ url: (x, y) => 'https://tiles.test/' + n + '/' + x + '/' + y, nx: 64 << i, size: 256, cut: 2 })) });
     for (let i = 0; i < 60; i++) { T.update(0.51, 0.26, 1e-6, { dt: 0.1 }); await rest(); }
     window.fetch = was; window.createImageBitmap = cut; T.dispose();
     const n = k => Object.entries(asked).filter(e => e[0].includes(k)).map(e => e[1]);
     return { good: n('good'), bad: n('bad'), luck: T.luck, why: why.slice(0, 3) };`,
  );
  check(
    'a picture of four tiles comes over the network once',
    t.good.length > 1 && Math.max(...t.good) === 1 && t.luck[0].came,
    t,
  );
  check('what never comes is given up', t.bad.length > 0 && t.bad.length <= 9 && Math.max(...t.bad) <= 12, t);
  // what covers a place that one has chosen goes away, by day and by night
  const place = await uni(
    p,
    `const at = async (id, t) => { U.S.t = t; const it = U.items.find(id); U.chosen = it; U.jump(it); const b = P.bodies.get('earth'), u = b.surface.uniforms;
       await until(() => u.uClear.value.w > .97 && (b.help < .5 || u.uLamps.value < .1), 400); return { gap: u.uClear.value.w, lamps: u.uLamps.value, help: b.help, wide: u.uClearR.value }; };
     const day = await at('earth-cape-canaveral', Date.UTC(2026, 11, 31, 20)), night = await at('earth-mount-everest', Date.UTC(2026, 11, 31, 20)), u = P.bodies.get('earth').surface.uniforms;
     U.chosen = null; U.S.t = Date.UTC(2026, 11, 31, 3); U.jump('earth', { from: [0, -0.39, -0.92], far: 16000 });
     await until(() => u.uClear.value.w < .02 && P.bodies.get('earth').surface.full(), 400);
     const c = P.bodies.get('earth').clouds;
     U.S.t = Date.UTC(2027, 7, 2, 10, 7); U.draw(); const block = u.uBlock.value.map(x => x.w);
     return { day, night, block, same: [c.uniforms.uBlock === u.uBlock, c.uniforms.uClear === u.uClear], left: u.uClear.value.w };`,
  );
  check('clouds make room over a place by day', place.day.gap > 0.97 && place.day.help < 0.5 && place.day.wide > 0.05, place);
  check(
    'and at night a soft light shows it, with the city lights low',
    place.night.gap > 0.97 && place.night.help > 0.9 && place.night.lamps < 0.1,
    place,
  );
  check('the clouds close again', place.left < 0.02, place);
  check(
    'the shadow of an eclipse falls on the clouds as on the ground',
    place.block.some(x => x > 0.2) && place.same.every(Boolean),
    place,
  );
  const ice = await uni(
    p,
    `U.S.t = Date.UTC(2026, 11, 31, 3); U.jump('earth', { from: [0, -0.39, -0.92], far: 16000 }); const b = P.bodies.get('earth'); await until(() => b.surface.full(), 400);
     // the ground alone
     const real = b.clouds, out = []; b.surface.body.remove(real.group); b.clouds = { update() {} };
     for (const [x, y] of [[0, 0], [0.05, 0.05], [-0.05, 0.1], [0.05, -0.05], [0, 0.12]]) out.push(seen(x, y)); b.clouds = real; b.surface.body.add(real.group); return out;`,
  );
  check(
    'the ice of Antarctica is white, not green',
    ice.filter(c => Math.min(...c) > 120).length > 2 &&
      ice.filter(c => Math.min(...c) > 120).every(c => c[1] - (c[0] + c[2]) / 2 < 6),
    ice,
  );
  const mars = await uni(
    p,
    `U.S.t = Date.UTC(2027, 1, 10); const b = P.bodies.get('mars'), look = async (id, far) => { U.jump(id, { far }); await until(() => b.surface?.full() && b.surface.relief()); const out = [];
       for (let x = -0.6; x < 0.7; x += 0.3) for (let y = -0.6; y < 0.7; y += 0.3) out.push(seen(x, y).map(Math.round)); return out.filter(c => light(c) > 12); };
     return { ground: await look('mars-gale-crater-curiosity', 900), ice: await look('mars-north-polar-cap', 1700) };`,
  );
  check(
    'the ground of Mars is brown and tan, never blue or violet',
    mars.ground.length > 8 && mars.ground.every(c => c[0] > c[1] && c[1] > c[2]),
    mars.ground,
  );
  check('and its polar cap is white', mars.ice.filter(c => c[2] > 110 && c[2] > c[0] * 0.9).length > 1, mars.ice);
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
const weather = async () => {
  // the satellites saw clouds all over the west of 50 degrees east, and none in the east
  const sent = [],
    sky = png(256, 128, x => (x < 230 / 360 ? [235, 235, 235] : [12, 24, 60])),
    { p, errs, bad, ctx } = await start({
      clock: '2027-01-01T10:00:00Z',
      answers: {
        'wms.cgi': u => {
          const day = new URL(u).searchParams.get('TIME');
          sent.push(day);
          // the server answers mistakes with a text and says that all is well
          return day === '2010-03-05'
            ? { status: 200, contentType: 'text/xml', body: '<Error/>' }
            : { contentType: 'image/png', body: sky };
        },
      },
    });
  const got = await uni(
    p,
    `const b = P.bodies.get('earth'), facts = () => Object.fromEntries(b.item.facts(U.days()));
     const over = async (t, lat, lon, ready) => { U.S.t = Date.parse(t); const a = P.axes('earth'), r = Math.PI / 180, k = [Math.cos(lat * r) * Math.cos(lon * r), Math.cos(lat * r) * Math.sin(lon * r), Math.sin(lat * r)];
       U.jump('earth', { from: [0, 1, 2].map(i => k[0] * a[0][i] + k[1] * a[1][i] + k[2] * a[2][i]), up: a[2], far: 16000 });
       const ok = await until(() => b.surface?.full() && b.surface.settled() && b.surface.day.settled() && ready(b.surface.day)); return { ok, c: seen(0, 0), west: seen(-.22, 0), f: facts() }; };
     return {
       winter: await over('2026-12-31T07:20Z', 52, 70, d => d.day() && d.month() === 12),
       summer: await over('2026-07-01T07:20Z', 52, 70, d => d.day() && d.month() === 7),
       later: await over('2031-01-20T07:20Z', 52, 70, d => !d.day() && d.month() === 1),
       none: await over('2010-03-05T07:20Z', 52, 70, d => d.month() === 3),
     };`,
  );
  check('the picture of the day is asked for, once', sent.filter(d => d === '2026-12-31').length === 1, sent);
  check('the clouds are where the satellites saw them', light(got.winter.west) > light(got.winter.c) * 1.15, got.winter);
  check('the facts say of which day they are', /photographed on 31 Dec 2026/.test(got.winter.f.Clouds), got.winter.f);
  check(
    'the steppe is white in winter and green or brown in summer',
    light(got.winter.c) > 1.5 * light(got.summer.c) &&
      /December/.test(got.winter.f['Snow and green']) &&
      /July/.test(got.summer.f['Snow and green']),
    got,
  );
  check(
    'in the future the clouds are the built-in ones, and the facts say so',
    got.later.ok && /same on every date/.test(got.later.f.Clouds) && !sent.some(d => d > '2027'),
    [got.later, sent],
  );
  check(
    'without a picture the built-in ones stay, and the server is left in peace',
    /same on every date/.test(got.none.f.Clouds) && sent.filter(d => d === '2010-03-05').length < 5,
    [got.none, sent],
  );
  check('no errors with the clouds of the day', !errs.length && !bad.length, [errs, bad]);
  await ctx.close();
};
const small = async () => {
  const { p, errs, bad, ctx } = await start(phone);
  const m = await uni(
    p,
    `U.jump('moon', { from: beside('moon', 20) }); const ok = await until(() => P.bodies.get('moon').surface?.full()); return { ok, c: seen(0, 0) };`,
  );
  check('the Moon on a phone', m.ok && Math.min(...m.c) > 20, m);
  const holes = await uni(
    p,
    `U.S.t = Date.UTC(2027, 0, 1, 8, 30); U.jump('earth'); const b = P.bodies.get('earth'); await until(() => b.surface?.full() && b.clouds?.group.visible);
     // the hills have risen and every map has come
     await until(() => b.surface.settled() && b.surface.uniforms.uReach.value.y >= 1 && b.surface.extra.every(e => e.settled()));
     const u = b.clouds.uniforms.uNearer, was = Object.getOwnPropertyDescriptor(u, 'value'), g = U.renderer.getContext(), W = g.drawingBufferWidth, H = g.drawingBufferHeight, T = performance.now();
     // all at the same moment, or the northern lights move on. As it is drawn, with the clouds just where they are, and with the clouds laid over everything
     const [over, plain, now, again] = [300, 0, null, 300].map(v => { Object.defineProperty(u, 'value', v === null ? was : { get: () => v, set() {}, configurable: true }); U.post.settle?.(); U.draw(T);
       const a = new Uint8Array(4 * W * H); g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, a); return a; });
     Object.defineProperty(u, 'value', was);
     const differ = a => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - over[i]) + Math.abs(a[i + 1] - over[i + 1]) + Math.abs(a[i + 2] - over[i + 2]) > 40) n++; return n; };
     return { now: differ(now), plain: differ(plain), again: differ(again) };`,
  );
  check('mountains cut no holes into the clouds', holes.plain > 10 && holes.now < holes.plain / 3, holes);
  check('no errors on a phone', !errs.length && !bad.length, [errs, bad]);
  await ctx.close();
};
await together([computer, weather, small], e => check('runs to the end', false, e.stack), 1);
await br.close();
site.close();
done();
