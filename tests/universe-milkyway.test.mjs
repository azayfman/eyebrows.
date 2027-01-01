// The Milky Way, the nebulae and the pulsars: the catalogues, and in a real browser that the galaxy, a nebula from inside and a pulsar show.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { browser, checks, context, open, rough, serve } from './lib.mjs';
import { LIST } from '../js/universe/layers/nebulae-great.js';
import { GREATS, LOOKS, TILES, lookOf } from '../js/universe/layers/nebulae-kinds.js';
import { PARTS, linesOf } from '../js/universe/look/parts.js';
import { CENTRE, fromGal, fromRaDec } from '../js/universe/space.js';

const { check, done } = checks('universe-milkyway'),
  file = f => readFileSync(new URL('../data/universe/core/' + f, import.meta.url)),
  json = f => JSON.parse(f.endsWith('.gz') ? gunzipSync(file(f)) : file(f));

/* ---- the parts of the galaxy ---- */
{
  /** Parsecs between the line of a part and a place that is known to lie in it. */
  const off = (id, ra, dec, d) => {
      const part = PARTS.find(x => x[0] === id),
        mid = fromGal(part[3]).map((v, i) => v + CENTRE[i]),
        to = fromRaDec(ra, dec, d);
      return Math.min(...linesOf(part).flatMap(l => l.map(v => Math.hypot(...v.map((c, i) => c + mid[i] - to[i])))));
    },
    wrong = [
      ['wave', 83.8, -5.4, 400, 200], // the Orion Nebula is where the wave is deepest
      ['wave', 314.7, 44.5, 795, 250], // North America Nebula
      ['perseus', 36.7, 61.9, 1950, 500], // W3 and the Heart Nebula
      ['sagittarius', 275.1, -16.2, 1980, 500], // Omega Nebula
      ['sagittarius', 161.1, -59.65, 2350, 500], // Carina Nebula
      ['local', 0, 0, 1e-6, 600], // the Sun
      ['sagstream', 283.8, -30.5, 26300, 1500], // the galaxy that it is torn from
      ['magstream', 80.9, -69.8, 50000, 8000], // the Large Magellanic Cloud
    ].filter(([id, ra, dec, d, most]) => !(off(id, ra, dec, d) < most));
  check('the arms, the wave and the streams run where they were measured', !wrong.length, wrong);
  // the name stands at the middle of a part: on a line that has to be a point of it. A loop or a pair of bubbles has its middle between them
  const beside = PARTS.filter(p => p[7] && !['bar', 'fermi'].includes(p[0])).filter(
    p => Math.min(...linesOf(p).flatMap(l => l.map(v => Math.hypot(...v)))) > 0.06 * p[4],
  );
  check(
    'the name of a part stands on its line',
    !beside.length,
    beside.map(p => p[0]),
  );
  check(
    'no part has the name of another one',
    new Set(PARTS.flatMap(p => [p[1], ...p[2]])).size === PARTS.flatMap(p => [p[1], ...p[2]]).length,
  );
}

/* ---- what the files hold ---- */
const neb = json('milkyway-nebulae.json.gz'),
  pul = json('milkyway-pulsars.json.gz'),
  names = new Set(LIST.flatMap(o => [o.name, ...o.also]));
for (const n of [
  'Orion Nebula (M42)',
  'Crab Nebula (M1)',
  'Eagle Nebula (M16)',
  'Helix Nebula',
  'Ring Nebula (M57)',
  'Carina Nebula',
  'Horsehead Nebula',
  'Tarantula Nebula',
  'Veil Nebula',
  "Cat's Eye Nebula",
])
  // prettier-ignore
  check(`${n} is one of the great nebulae`, names.has(n));
check('thousands of nebulae of every kind', neb.list.length > 4000 && neb.kinds.every((_, k) => neb.list.some(r => r[3] === k)));
const odd = neb.list.find(
  r => !(r[4] >= 0 && r[4] < 360 && Math.abs(r[5]) <= 90 && r[6] > 50 && r[6] < 1e6 && r[8] > 0 && r[8] < 400),
);
check('each has a place, a distance and a size', !odd, odd);
const ids = [...LIST.map(o => o.id), ...neb.list.map(r => r[0]), ...pul.map(r => r[0])];
check('no name is used twice', new Set(ids).size === ids.length, ids.filter((x, i) => ids.indexOf(x) !== i).slice(0, 5));
check('thousands of pulsars, each with a period', pul.length > 4000 && pul.every(p => p[6] > 0.001 && p[4] > 0));
const crab = pul.find(p => p[0] === 'PSR J0534+2200');
check('the Crab Pulsar turns thirty times a second', Math.abs(1 / crab[6] - 30) < 1, crab);
check('every look has room in the sheet of small pictures', LOOKS.length <= TILES[0] * TILES[1]);
check('and every generated one a strength', json('milkyway-looks.json').length === LOOKS.length - GREATS.length);
check('a nebula gets the same look every time', String(lookOf('Sh2-101', 'hii')) === String(lookOf('Sh2-101', 'hii')));

{
  // parsecs, published: a nebula must not stand at a guess when its distance is known
  const far = id => (LIST.find(o => o.id === id) || {}).d || neb.list.find(r => r[0] === id)?.[6],
    wrong = Object.entries({
      NGC1333: 294,
      IC348: 320,
      'Sh2-279': 400,
      NGC1980: 400,
      NGC1981: 400,
      NGC2071: 400,
      NGC2261: 720,
      NGC1555: 145,
      NGC3603: 7000,
      NGC2736: 287,
      IC2220: 435,
      'Sh2-101': 2200,
      M1: 2000,
    }).filter(([id, d]) => !(Math.abs(Math.log(far(id) / d)) < 0.1));
  check(
    'well-known nebulae stand where they were measured',
    !wrong.length,
    wrong.map(([id, d]) => [id, d, far(id)]),
  );
  check(
    'few glowing clouds and reflection nebulae stand at a guess',
    neb.list.filter(r => r[3] < 2 && r[7] === 1).length < 0.1 * neb.list.filter(r => r[3] < 2).length,
  );
}
{
  const great = new Map(LIST.map(o => [o.id, [o.name, ...o.also, ...(neb.names[o.id] || [])]])),
    of = id => great.get(id) || neb.list.filter(r => r[0] === id).flatMap(r => [r[1], ...r[2]]),
    twice = Object.entries({
      'Sh2-244': 'M1',
      'Sh2-49': 'M16',
      'Sh2-25': 'M8',
      'Sh2-8': 'NGC6334',
      'Sh2-11': 'NGC6357',
      'Sh2-298': 'NGC2359',
      'Sh2-273': 'NGC2264',
      'Sh2-277': 'NGC2024',
      'Sh2-274': 'PNG205.1+14.2',
      'Sh2-290': 'PNG219.1+31.2',
      'Sh2-216': 'PNG158.6+00.7',
      'NGC 2238': 'NGC2237',
      'G263.9-03.3': 'vela-snr',
      'NGC 7538': 'Sh2-158',
      'NGC 2175': 'Sh2-252',
      'IC 2159': 'Sh2-252',
      'HII G039.887-01.273': 'Sh2-74',
      'HII G076.361-00.625': 'Sh2-106',
      'NGC 7822': 'Sh2-171',
      'NGC 2467': 'Sh2-311',
      'NGC 1624': 'Sh2-212',
      'NGC 6857': 'Sh2-100',
      'IC 1470': 'Sh2-156',
      'IC 5134': 'NGC7129',
      'IC 2948': 'IC2944',
      'vdB 36': 'IC2118',
      'Sh2-229': 'IC405',
      // glowing clouds that are in truth the shed skins of dying stars, as the catalogue of Strasbourg and ESO says
      'Sh2-6': 'NGC6302',
      'Sh2-52': 'PNG017.3-21.9',
      'Sh2-78': 'PNG046.8+03.8',
      'Sh2-95': 'NGC6842',
      'Sh2-116': 'PNG084.9+04.4',
      'Sh2-176': 'PNG120.2-05.3',
      'Sh2-188': 'PNG128.0-04.1',
      'Sh2-189': 'PNG131.5+02.6',
      'M1-67': 'Sh2-80',
    }).filter(
      ([n, id]) => !of(id).includes(n) || neb.list.some(r => r[0] !== id && (r[0] === n || r[1] === n || r[2].includes(n))),
    );
  check('what has two numbers is there only once and answers to both', !twice.length, twice);
  // no number of a catalogue of glowing clouds may lead to two of them
  const numbers = new Map();
  for (const [id, l] of [...great, ...neb.list.filter(r => r[3] < 2).map(r => [r[0], [r[1], ...r[2]]])])
    for (const n of l) {
      const k = n.replace(/^(Sharpless |S(?=\d))/, 'Sh2-').replace(/\s/g, '');
      if (/^(Sh2-|NGC|IC|RCW|vdB)\d/.test(k)) numbers.set(k, (numbers.get(k) || new Set()).add(id));
    }
  const shared = [...numbers].filter(([, s]) => s.size > 1).map(([n, s]) => [n, ...s]);
  check('no number leads to two nebulae', numbers.size > 600 && !shared.length, shared);
  // two entries for one thing need not share a number: a glowing cloud that lies on a shed skin or on a great nebula and is about as wide is it
  const DEG = 180 / Math.PI,
    spots = [
      ...LIST.map(o => [o.id, o.name, 0, o.ra, o.dec, Math.atan(o.r / o.d) * DEG, true]),

      ...neb.list.map(r => [r[0], r[1], r[3], r[4], r[5], Math.atan(r[8] / r[6]) * DEG, false]),
    ].map(s => [...s, fromRaDec(s[3], s[4], 1)]),
    between = (a, b) => 2 * Math.asin(Math.hypot(...a[7].map((v, i) => v - b[7][i])) / 2) * DEG,
    firm = spots.filter(s => s[6] || s[2] === 4),
    onTop = spots
      .filter(s => !s[6] && s[2] < 2)
      .flatMap(s =>
        firm
          .filter(f => s[5] < 2.5 * f[5] && f[5] < 2.5 * s[5] && between(s, f) < 0.02 + 0.5 * Math.max(s[5], f[5]))
          .map(f => [s[1], f[1]]),
      )
      // the Squid is a cloud of its own in the middle of the Bat
      .filter(([a]) => a !== 'Flying Bat Nebula');
  check('no glowing cloud lies on a nebula that is there already', firm.length > 2000 && !onTop.length, onTop);
  // two clouds of Sharpless are shed skins that the catalogue with the distances of Gaia does not have. An old list also names these three others
  const sort = (n, kind) => neb.list.filter(r => r[0] === 'Sh2-' + n && r[3] === kind),
    [near, far] = [sort(68, 4)[0], sort(179, 4)[0]];
  check(
    'Sharpless 68 and 179 are shed skins at the distance of their catalogue',
    Math.abs(near?.[6] - 403) < 20 && Math.abs(far?.[6] - 8132) < 900 && near[8] < 1.5 && far[8] < 1.5,
    [near, far],
  );
  check(
    'and real clouds of gas are not taken for one',
    [80, 128, 313].every(n => sort(n, 0).length === 1),
  );
  check('and each has a name', !neb.list.some(r => [r[1], ...r[2]].some(n => !n.trim())));
  check('no name is cut off', !neb.list.some(r => [r[1], ...r[2]].some(n => /\([^)]*$/.test(n))));
  const call = Object.entries({
    'Medusa Nebula': 'PNG205.1+14.2',
    'Hand of God': 'SNRG320.4-01.2',
    'Snake Nebula': 'B72',
    'Pipe Nebula': 'B59',
    'Skull Nebula': 'NGC246',
    'Wizard Nebula': 'Sh2-142',
    'Seagull Nebula': 'Sh2-296',
    "Hubble's Variable Nebula": 'NGC2261',
    'Spirograph Nebula': 'IC418',
    'Stingray Nebula': 'PNG331.3-12.1',
    'Soap Bubble Nebula': 'PNG075.5+01.7',
    'Necklace Nebula': 'PNG054.2-03.4',
    'Egg Nebula': 'egg',
    'Calabash Nebula': 'calabash',
    'Twin Jet Nebula': 'M2-9',
    'Gum Nebula': 'gum',
    'Squid Nebula': 'Ou4',
    'NGC 604': 'NGC604',
  }).filter(([n, id]) => !of(id).includes(n));
  check('famous nebulae have the names that everybody uses', !call.length, call);
}
{
  // [pulsar, remnant]: the core of a star is as far away as the gas that the star threw out
  const at = id => (LIST.find(o => o.id === id) || {}).d || neb.list.find(r => r[0] === id)[6],
    apart = [
      ['PSR J0205+6449', 'SNRG130.7+03.1'],
      ['PSR J1856+0113', 'SNRG034.7-00.4'],
      ['PSR J1513-5908', 'SNRG320.4-01.2'],
      ['PSR J0835-4510', 'vela-snr'],
      ['PSR J0538+2817', 'Simeis147'],
      ['PSR J1841-0456', 'SNRG027.4+00.0'],
      ['PSR J1016-5857', 'SNRG284.3-01.8'],
      ['PSR J2229+6114', 'SNRG106.3+02.7'],
      ['Swift J1834.9-0846', 'SNRG023.3-00.3'],
    ].filter(([a, b]) => Math.abs(pul.find(p => p[0] === a)[4] - at(b)) > 8);
  check('pulsars stand in what is left of their star', !apart.length, apart);
  const { old, young } = json('stars-clusters.json.gz'),
    /** Parsecs between a pulsar and the star cluster that it is said to be in. */
    from = (p, l) =>
      (c => (c ? Math.hypot(...fromRaDec(p[2], p[3], p[4]).map((v, i) => v - c[2 + i])) : Infinity))(l.find(c => c[0] === p[9])),
    balls = pul.filter(p => p[8] & 8),
    // the farthest ones, at the edge of M15 and NGC 6517, are 45 parsecs from the middle
    lone = balls.filter(p => p[9] && from(p, old) > 60);
  check('pulsars of a ball of stars stand in it', balls.length > 250 && !lone.length, lone);
  check(
    'and every one says in which, but for the one in a cluster that is not in the list',
    balls.filter(p => !p[9]).length <= 1,
    balls.filter(p => !p[9]),
  );
  const open = pul.filter(p => p[8] & 32);
  check(
    'the magnetar of Westerlund 1 stands in it, and others in their clusters',
    open.some(p => p[9] === 'Westerlund 1') && open.every(p => from(p, young) < 30),
    open.map(p => [p[0], p[9], from(p, young)]),
  );
  check(
    'the magnetar at the middle of the galaxy stands beside its black hole',
    (p => Math.hypot(...fromRaDec(p[2], p[3], p[4]).map((v, i) => v - CENTRE[i])) < 0.3)(
      pul.find(p => p[0] === 'PSR J1745-2900'),
    ),
  );
}

/* ---- in the browser ---- */
const site = await serve(),
  br = await browser({ maps: true }),
  SPACE = 'canvas.space',
  // each layer has a test of its own
  FEW =
    readFileSync(new URL('../js/universe/layers.js', import.meta.url), 'utf8') +
    `\nLAYERS.splice(0, 99, ...LAYERS.filter(([id]) => ['milkyway', 'nebulae', 'pulsars'].includes(id)));\n`,
  ctx = await context(br, { viewport: { width: 480, height: 420 }, reducedMotion: 'reduce' });
await ctx.addInitScript(() => localStorage.setItem('hb.universe.level', '"low"'));
await ctx.route('**/js/universe/layers.js', r => r.fulfill({ contentType: 'text/javascript', body: FEW }));
const { p, errs } = await open(ctx, site.base, '#/astro/universe'),
  shaders = [];
p.on('console', m => /THREE.*Error|not compiled/i.test(m.text()) && shaders.push(m.text().slice(0, 300)));
await p.waitForFunction(s => document.querySelector(s)?.universe, SPACE, { timeout: 30000 });
const uni = (f, x) =>
    p.evaluate(
      ([c, x]) => new Function('U', 'x', `return (${c})(U, x)`)(document.querySelector('canvas.space').universe, x),
      [String(f), x],
    ),
  /** Asks for pictures until something holds: without a graphics chip they come slowly. */
  until = async (f, x, ms = 20000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await uni(f, x).catch(() => null);
      if (v) return v;
      await uni(U => U.draw());
      await p.waitForTimeout(20);
    }
    return null;
  },
  /** How bright the picture is on the average and at its brightest, 0 to 255. */
  light = () =>
    uni(U => {
      U.draw();
      const gl = U.renderer.getContext(),
        [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight],
        b = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
      let sum = 0,
        top = 0;
      for (let i = 0; i < b.length; i += 4) {
        const v = Math.max(b[i], b[i + 1], b[i + 2]);
        sum += v;
        if (v > top) top = v;
      }
      return { mean: (sum / b.length) * 4, top };
    });
await uni(async U => {
  await U.complete;
  U.play(false);
  await Promise.all(U.later || []);
  U.draw();
});

const lost = await uni(
  (U, l) => l.filter(id => !U.items.find(id)),
  ['milkyway', 'milkyway:perseus', 'M42', 'M1', 'Sh2-101', 'Crab Pulsar', 'Vela Pulsar', 'PSR J0534+2200', 'PSR J1921+2153'],
);
check('everything can be found by its name', !lost.length, lost);
check(
  'the search finds one from a catalogue',
  await uni(async U => (await U.items.search('Sharpless 101')).some(x => x.id === 'Sh2-101')),
);
{
  const got = await uni(
      async (U, l) => {
        const out = {};
        for (const q of l) out[q] = (await U.items.search(q, 5)).map(x => x.id);
        return out;
      },
      [
        'Hand of God',
        'Medusa Nebula',
        'Sharpless 244',
        'Sharpless 229',
        'Sharpless 6',
        'Sharpless 95',
        'Sharpless 80',
        'M1-67',
        'LGM-1',
        'Hulse-Taylor',
        'Hercules X-1',
        'Vela X-1',
        'SGR 1935+2154',
        'Swift J1818',
        'Fermi Bubbles',
        'Great Rift',
        'Magellanic Stream',
        'Sagittarius Stream',
        'Canis Major Dwarf',
        'Taurus Molecular Cloud',
        'Orion Molecular Cloud',
      ],
    ),
    want = {
      'Hand of God': 'SNRG320.4-01.2',
      'Medusa Nebula': 'PNG205.1+14.2',
      'Sharpless 244': 'M1',
      'Sharpless 229': 'IC405',
      'Sharpless 6': 'NGC6302',
      'Sharpless 95': 'NGC6842',
      'Sharpless 80': 'Sh2-80',
      'M1-67': 'Sh2-80',
      'LGM-1': 'PSR J1921+2153',
      'Hulse-Taylor': 'PSR J1915+1606',
      'Hercules X-1': 'Hercules X-1',
      'Vela X-1': 'Vela X-1',
      'SGR 1935+2154': 'PSR J1935+2154',
      'Swift J1818': 'PSR J1818-1607',
      'Fermi Bubbles': 'milkyway:fermi',
      'Great Rift': 'milkyway:rift',
      'Magellanic Stream': 'milkyway:magstream',
      'Sagittarius Stream': 'milkyway:sagstream',
      'Canis Major Dwarf': 'milkyway:canismajor',
      'Taurus Molecular Cloud': 'milkyway:taurus',
      'Orion Molecular Cloud': 'milkyway:orion',
    };
  check(
    'things are found by the name that everybody uses',
    Object.entries(want).every(([q, id]) => got[q][0] === id),
    got,
  );
  const facts = await uni((U, id) => U.items.find(id).facts, neb.list.find(r => r[7] === 1)[0]);
  check(
    'a guessed distance is called a guess, and so is the size that follows from it',
    /rough guess/.test(facts.find(f => f[0] === 'Distance')[1]) &&
      /if the distance is right/.test(facts.find(f => f[0] === 'Size')[1]),
    facts,
  );
}
{
  // one cloud, one entry, whichever of its numbers somebody types
  const want = {
      'NGC 7538': 'Sh2-158',
      'Sharpless 158': 'Sh2-158',
      'NGC 2175': 'Sh2-252',
      'Monkey Head Nebula': 'Sh2-252',
      'Sharpless 74': 'Sh2-74',
      'HII G039.887-01.273': 'Sh2-74',
      'Sharpless 106': 'Sh2-106',
      'HII G076.361-00.625': 'Sh2-106',
    },
    got = await uni(async (U, l) => {
      const out = {};
      for (const q of l) {
        const same = s => s.replace(/\s/g, '').toLowerCase();
        out[q] = (await U.items.search(q, 20)).filter(x => x.kind === 'nebula' && [x.name, ...x.also].some(n => same(n) === same(q))).map(x => x.id); // prettier-ignore
      }
      return out;
    }, Object.keys(want));
  check(
    'a cloud with several numbers is found once by each of them',
    Object.entries(want).every(([q, id]) => String(got[q]) === id),
    got,
  );
  const rows = await uni(
    (U, l) => l.map(id => Object.fromEntries(U.items.find(id).facts(0))),
    ['PSR J1641+3627G', 'PSR J1841-0456', 'PSR J1016-5857'],
  );
  check(
    'a pulsar says which cluster or which remnant it belongs to, and when that is not sure',
    rows[0]['Star cluster'] === 'M13' &&
      rows[1]['Left of the same star'] === 'Kes 73' &&
      rows[2]['Perhaps from the same star'] === 'MSH 10-53' &&
      /^about .*radio waves/.test(rows[2].Distance),
    rows,
  );
  const all = await uni(async U => {
      const out = [];
      for (const k of ['nebula', 'pulsar', 'magnetar', 'part'])
        for (const x of await U.items.list(k, 0, 500))
          for (const [a, b] of typeof x.facts === 'function' ? await x.facts(0) : x.facts || [])
            if (/^(Width|Length|Size|Distance)/.test(a)) out.push([x.id, a, String(b)]);
      return out;
    }),
    fine = all.filter(x => !rough(x[2]));
  const bare = await uni(async U =>
    (await U.items.list('part', 0, 100))
      .map(x => [x.name, ...(typeof x.facts === 'function' ? x.facts(0) : x.facts || []).map(f => f[0])])
      .filter(([, ...k]) => !k.some(r => /^Distance|^From the Sun|^Where/.test(r)) || k.length < 2),
  );
  check('every part of the Milky Way says where it is and how large', !bare.length, bare);
  check('no distance and no size is given finer than it is known', all.length > 1500 && !fine.length, [
    all.length,
    fine.slice(0, 5),
  ]);
}
check('and lists count them', (await uni(U => U.items.count('nebula'))) > 4000);

await uni(U => U.jump('M42'));
check(
  'the Orion Nebula becomes a volume',
  await until(U => U.layers.get('nebulae').list.find(o => o.id === 'M42').cloud?.fade === 1),
);
const orion = await light();
check('and glows', orion.mean > 8 && orion.top > 90, orion);
const aimed = await uni(U => {
  const r = U.rel(U.where('M42')),
    l = Math.hypot(...r);
  return U.layers.get('nebulae').pick(r.map(v => v / l), 0.02, U.f)?.item.id; // prettier-ignore
});
check('a direction towards it means it', aimed === 'M42', aimed);

await uni(U => U.jump('homunculus'));
check(
  'around a small nebula between bright stars these step back',
  await until(
    U => U.layers.get('nebulae').list.find(o => o.id === 'homunculus').cloud?.fade === 1 && U.veil.uVeilOnly.value > 0.95,
  ),
);

await uni(U => U.jump('Crab Pulsar'));
check('the Crab Pulsar has a body, field lines and beams', await until(U => U.layers.get('pulsars').near.children[0]?.visible));
const beam = await light();
check('which can be seen', beam.top > 120, beam);
const slowed = await uni(
  U =>
    U.items
      .find('Crab Pulsar')
      .facts(0)
      .find(f => f[0] === 'Shown here')?.[1] || '',
);
check('it is slowed down, and says so', /slower/.test(slowed), slowed);

await uni(U => U.jump('milkyway'));
for (let i = 0; i < 4; i++) await uni(U => U.draw());
const galaxy = await light();
check('the Milky Way shines from outside', galaxy.mean > 5 && galaxy.top > 80, galaxy);

// a part of the galaxy has no edge: its line and its name show it as long as it is chosen
await uni(U => U.jump('milkyway:perseus'));
const line = await until(U => U.layers.get('milkyway').line() > 0.95);
check('an arm that one flies to is drawn as a line', line, await uni(U => U.layers.get('milkyway').line()));
await uni(U => U.jump('M42'));
check('and the line goes when something else is chosen', await until(U => U.layers.get('milkyway').line() === 0));

await uni(U => U.jump('milkyway:perseus', { far: 1e15 }));
await uni(U => U.draw());
const star = await until(U => {
  const s = U.layers.get('milkyway').closest?.(3)?.[0];
  return s && { id: s.id, same: !!U.items.find(s.id), km: s.km };
});
check('there are stars to fly to where no catalogue reaches', star?.id.startsWith('gen:mw:') && star.same && star.km > 0, star);
check('no shader fails', !shaders.length, shaders);
check('nothing breaks', !errs.length, errs);
done();
await br.close();
process.exit();
