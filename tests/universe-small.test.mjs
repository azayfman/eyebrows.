// Asteroids, comets, satellites and spacecraft of the universe: that the files can be read, that things stand where other sources
// say they are, and that a visitor can find them and fly to them.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { browser, checks, context, open, root, serve, together } from './lib.mjs';
import { middle, packMesh, readObj, reduce } from '../scripts/universe/shapes.mjs';
import { GM, columns, encode, decode, kepler, placeOf, unpack } from '../js/universe/small/rockdata.js';
import * as E from '../js/astro/ephem.js';
import { perihelion, visit } from '../js/astro/comets.js';
const { check, done } = checks('universe-small');

const file = f => zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/universe', f))),
  plain = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
  dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/* ---- the files, without a browser ---- */
{
  const rocks = unpack(plain(file('core/small-rocks.bin.gz'))),
    names = file('core/small-names.txt.gz').toString().split('\n');
  check('the first asteroid file holds tens of thousands', rocks.n > 25000, rocks.n);
  check('orbits are closed and sizes make sense', rocks.e.every(e => e >= 0 && e < 1) && rocks.a.every(a => a > 0.4), rocks.n);
  check('names are there', names.length > 20000 && names.some(n => n === 'Eros'), names.length);
  for (const c of ['433', '99942', '2026 XO9', '1999 AN10'])
    check('a number and back: ' + c, decode(encode(c)) === c, decode(encode(c)));
  let worst = 0;
  for (let e = 0; e < 0.98; e += 0.07)
    for (let m = -3; m <= 3; m += 0.37) worst = Math.max(worst, Math.abs(kepler(m, e) - e * Math.sin(kepler(m, e)) - m));
  check('Kepler’s equation is solved', worst < 1e-9, worst);

  // the list of close passes has bodies that are newer than these files. Orbit and places of Eros on two days from JPL Horizons
  const eros = columns(
    [
      [
        '433 Eros (1898 DQ)',
        0.2228779626572815,
        1.458243716780291,
        10.82854410400055,
        304.2679713340772,
        178.918131912055,
        62.51145486133948,
        2461200.5,
        10.4,
        16.84,
        0.15,
        'AMO',
      ],
    ],
    () => 433,
  );
  for (const [d, ...p] of [
    [9655.5, -1.158993982, -0.690055909, -0.257525908],
    [9715.5, -0.682435473, -1.379037885, -0.256398858],
  ])
    check(
      `a body of the list is in the right place on day ${d}`,
      dist(placeOf(eros, 0, d), p) * E.AU < 20000,
      dist(placeOf(eros, 0, d), p) * E.AU,
    );

  const comets = JSON.parse(file('small/comets.json.gz')),
    halley = comets.rows.find(r => r[0] === '1P/Halley');
  check(
    'comets have a path',
    comets.rows.length > 3500 && comets.rows.every(r => r[2] >= 0 && r[3] > 0 && Number.isFinite(r[7])),
    comets.rows.length,
  );
  check('Halley comes back in 2061', new Date(E.time(halley[7])).getUTCFullYear() === 2061, halley);

  // Every visit to the Sun has its own numbers. Places from JPL Horizons, AU from the Sun, on days that people go back to:
  // Rosetta reaches 67P, Philae lands, 67P closest to the Sun, Giotto at Halley, Halley in 1910, and the visits of other craft
  const born = E.days(Date.parse(comets.made));
  for (const [id, day, ...p] of [
    ['67P', '2014-08-06', 1.23594, -3.36029, -0.38312],
    ['67P', '2014-11-12', 1.61923, -2.49435, -0.35093],
    ['67P', '2015-08-13', 0.56885, 1.10498, 0.03355],
    ['1P', '1986-03-14', -0.52942, -0.7303, -0.02417],
    ['1P', '1910-05-20', -0.46438, -0.72678, -0.0055],
    ['2P', '2017-03-10', -0.3163, 0.11287, -0.00708],
    ['9P', '2005-07-04', -0.5898, -1.38591, 0.00973],
    ['19P', '2001-09-22', 0.35937, 1.31251, -0.01025],
    ['81P', '2004-01-02', -1.15042, -1.45209, 0.1044],
    ['103P', '2010-11-04', 0.70198, 0.79702, -0.03967],
    ['17P', '2007-10-24', 1.41056, 1.81991, 0.79528],
  ]) {
    const d = E.days(Date.parse(day)),
      row = comets.rows.find(r => r[0].startsWith(id + '/')),
      way = visit(row, comets.visits[id], d, born),
      off = dist(E.coast(perihelion(way).s, d - way[7]), p) * E.AU;
    check(`${id} is in the right place on ${day}`, off < 1e5, Math.round(off));
  }
  // sungrazers like ISON have paths so close to a parabola that the way to the answer can overflow
  const lost = comets.rows.flatMap(row =>
    [-30000, 0, 9862, 30000].flatMap(d => {
      const t = d - row[7],
        p = E.coast(perihelion(row).s, t),
        r = Math.hypot(...p.slice(0, 3)),
        [e, q] = [row[2], row[3]],
        most =
          e < 1
            ? (q * (1 + e)) / (1 - e)
            : q + 1.3 * Math.cbrt(4.5 * E.GM * t * t) + Math.sqrt((E.GM * (e - 1)) / q) * Math.abs(t);
      return r >= q * 0.999 && r <= most * 1.001 + 1 ? [] : [`${row[0]} ${d} ${r}`];
    }),
  );
  check('no comet is thrown out of the solar system', !lost.length, lost.slice(0, 5));
  check(
    'a comet without old numbers keeps its own',
    visit(halley, undefined, 0) === halley &&
      visit(halley, comets.visits['1P'], halley[7] - 9, born)[7] === comets.visits['1P'].at(-1)[5],
  );

  // a ball with bumps loses most of its triangles and keeps its size
  const v = [],
    f = [];
  for (let i = 0; i <= 40; i++)
    for (let j = 0; j < 60; j++) {
      const a = (i / 40) * Math.PI,
        b = (j / 60) * 2 * Math.PI,
        r = 1 + 0.1 * Math.sin(3 * b) * Math.sin(a) ** 2;
      v.push(`v ${r * Math.sin(a) * Math.cos(b)} ${r * Math.sin(a) * Math.sin(b)} ${r * Math.cos(a)}`);
      if (i < 40) {
        const p = i * 60 + j + 1,
          q = i * 60 + ((j + 1) % 60) + 1;
        f.push(`f ${p} ${p + 60} ${q}`, `f ${q} ${p + 60} ${q + 60}`);
      }
    }
  const full = readObj([...v, ...f].join('\n')),
    less = reduce(full, 1200),
    [a, b] = [middle(full).vol, middle(less).vol];
  check('a reduced shape is light', less.t.length / 3 <= 1200 && packMesh(less).length < 20000, less.t.length / 3);
  check('and as large as before', Math.abs(a / b - 1) < 0.01, [a, b]);
  for (const n of fs.readdirSync(path.join(root, 'data/universe/small/shapes')).filter(n => /^[a-z0-9]+\.bin\.gz$/.test(n))) {
    const m = file('small/shapes/' + n);
    if (m.toString('latin1', 0, 4) !== 'MESH' || m.length !== 16 + 6 * m.readUInt32LE(4) + 12 * m.readUInt32LE(8))
      check('shape can be read: ' + n, false, m.length);
  }
}

/* ---- in the page ---- */
const LAYERS = `export const LAYERS = [
  ['craft', () => import('./layers/craft.js')], ['satellites', () => import('./layers/satellites.js')],
  ['rocks', () => import('./layers/rocks.js')], ['comets', () => import('./layers/comets.js')]];`;
const site = await serve(u => (u === 'js/universe/layers.js' ? LAYERS : undefined)),
  br = await browser({ maps: true });

// The orbits of satellites are good for some weeks only, and those in the repository grow old: the page starts on the day they are of
const orbits = JSON.parse(fs.readFileSync(path.join(root, 'data/orbiting.json')));
const look = async () => {
  const ctx = await context(br, { viewport: { width: 480, height: 360 }, clock: orbits.updated });
  await ctx.addInitScript(() => {
    localStorage.setItem('hb.universe.level', '"low"');
    localStorage.setItem('hb.universe.met', 'true');
  });
  const { p, errs } = await open(ctx, site.base, '#/astro/universe'),
    bad = [];
  p.on('console', m => /THREE|shader|universe layer/i.test(m.text()) && m.type() === 'error' && bad.push(m.text().slice(0, 300)));
  await p.waitForFunction(
    () => {
      const U = document.querySelector('canvas.space')?.universe;
      return U && ['craft', 'satellites', 'rocks', 'comets'].every(l => U.layers.has(l)) && U.items.find('sat:25544');
    },
    null,
    { timeout: 35000 },
  );
  const got = await p.evaluate(async () => {
    const U = document.querySelector('canvas.space').universe;
    U.S.play = false;
    const d = U.days(),
      AU = 149597870.7,
      names = [
        'ISS',
        'Hubble Space Telescope',
        'Tiangong',
        'James Webb Space Telescope',
        'Voyager 1',
        'Voyager 2',
        'New Horizons',
        'Parker Solar Probe',
        '433 Eros',
        '99942 Apophis',
        '67P/Churyumov-Gerasimenko',
        '1P/Halley',
        'Arrokoth',
        'oort-cloud',
        '3I/ATLAS',
        'starlink',
        'Envisat',
        'Vanguard 1',
        'Telstar 1',
        'Syncom 3',
        'Landsat 1',
        'Mars Reconnaissance Orbiter',
        'Artemis II',
      ],
      got = new Map();
    for (const n of names) got.set(n, U.items.find(n) || (await U.items.search(n, 5))[0]);
    const found = n => got.get(n),
      at = n =>
        found(n)
          ?.at(d)
          ?.p.map(x => x / AU);
    return {
      d,
      missing: names.filter(n => !found(n)),
      eros: at('433 Eros'),
      halley: at('1P/Halley'),
      voyager: at('Voyager 1'),
      iss: at('ISS'),
      webb: at('James Webb Space Telescope'),
      kinds: U.items.kinds().map(k => [k.id, k.n]),
      silent: ['Envisat', 'Vanguard 1', 'Telstar 1', 'Syncom 3', 'Landsat 1'].map(n => found(n)?.kind),
      // JPL's list of asteroids has the dwarf planets too, under their numbers. The planets show them, so they must not be here again
      numbered: (await Promise.all(['tno', 'asteroid'].map(k => U.items.list(k, 0, 400))))
        .flat()
        .filter(x => /^Asteroid (90,377|136,199|50,000|90,482|28,978|225,088)$/.test(x.name))
        .map(x => x.name),
      facts: await Promise.all(['ISS', '433 Eros', '1P/Halley', 'Voyager 1'].map(async n => (await found(n)?.facts(d))?.length)),
    };
  });
  check('everything famous can be found', !got.missing.length, got.missing);
  check('dwarf planets are not there a second time as asteroids', !got.numbered.length, got.numbered);
  check(
    'all have facts',
    got.facts.every(n => n >= 4),
    got.facts,
  );
  const count = Object.fromEntries(got.kinds);
  check(
    'silent satellites are not only Soviet ones',
    got.silent.length === 5 && got.silent.every(k => k === 'sat-silent'),
    got.silent,
  );
  check('comets and spacecraft are listed', count.comet > 3500 && count.craft >= 20, got.kinds);
  const earth = E.earthAt(got.d);
  check(
    'the station circles the Earth',
    dist(got.iss, earth) * 149597870.7 > 6600 && dist(got.iss, earth) * 149597870.7 < 6900,
    dist(got.iss, earth) * 149597870.7,
  );
  check(
    'Webb is 1.5 million km from the Earth',
    dist(got.webb, earth) > 0.007 && dist(got.webb, earth) < 0.014,
    dist(got.webb, earth),
  );
  check('Voyager 1 is far out', Math.hypot(...got.voyager) > 165 && Math.hypot(...got.voyager) < 260, got.voyager);
  check('Halley is still far away', Math.hypot(...got.halley) > 10 || got.d > 21500, got.halley);
  // Eros against the path that the page's own asteroid list gives
  const eros = JSON.parse(fs.readFileSync(path.join(root, 'data/asteroids.json'))).data.orbits.find(o => o[0].startsWith('433 '));
  if (eros) {
    const [, e, a, i, om, w, m, t] = eros,
      R = Math.PI / 180,
      Q = kepler(m * R + Math.sqrt(GM / a ** 3) * (got.d + 2451545 - t), e),
      r = a * (1 - e * Math.cos(Q)),
      u = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(Q), Math.cos(Q) - e) + w * R, // angle from where it crosses the ecliptic
      [o, c] = [om * R, Math.cos(i * R)],
      v = [
        r * (Math.cos(o) * Math.cos(u) - Math.sin(o) * Math.sin(u) * c),
        r * (Math.sin(o) * Math.cos(u) + Math.cos(o) * Math.sin(u) * c),
        r * Math.sin(u) * Math.sin(i * R),
      ];
    check('Eros stands where the asteroid list says', dist(v, got.eros) < 0.01, [v, got.eros]);
  }
  // to a rock, a comet with its tails and a satellite: a body is there and the picture is not black
  for (const [id, day] of [['433 Eros'], ['1P/Halley', '1986-03-10'], ['sat:25544']]) {
    const r = await p.evaluate(
      async ([id, day]) => {
        const U = document.querySelector('canvas.space').universe,
          now = U.S.t;
        if (day) U.S.t = Date.parse(day);
        const it = U.items.find(id),
          d = U.days();
        U.jump(it.id, { from: typeof it.from === 'function' ? it.from(d) : it.from || [0.5, -0.7, 0.35] });
        let lit = 0;
        for (let k = 0; k < 40 && !lit; k++) {
          await new Promise(ok => setTimeout(ok, 100));
          U.draw(performance.now());
          const g = U.renderer.getContext(),
            w = g.drawingBufferWidth,
            h = g.drawingBufferHeight,
            b = new Uint8Array(4 * 80 * 80);
          g.bindFramebuffer(g.FRAMEBUFFER, null);
          g.readPixels((w >> 1) - 40, (h >> 1) - 40, 80, 80, g.RGBA, g.UNSIGNED_BYTE, b);
          for (let i = 0; i < b.length; i += 4) if (b[i] + b[i + 1] + b[i + 2] > 90) lit++;
          if (lit < 60) lit = 0;
        }
        const room = [...U.layers.values()]
          .map(l => (l.on || l).room?.())
          .filter(Boolean)
          .sort((a, b) => a.km - b.km)[0];
        U.S.t = now;
        return { lit, near: room?.item?.id, id: it.id };
      },
      [id, day],
    );
    check('one can fly to ' + id, r.lit > 0 && (day || r.near === r.id), r);
  }
  check('no errors', !errs.length && !bad.length, [...errs, ...bad].slice(0, 4));
  await ctx.close();
};
await together([look], e => check('the page test ran', false, e.stack));
await br.close();
site.close();
done();
