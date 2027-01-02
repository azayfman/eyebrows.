// Planets of other stars and black holes: the sums first, without a browser, then the two layers in a small picture.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { browser, checks, context, open, serve } from './lib.mjs';
import { axes, kepler, nameOf } from '../js/universe/layers/worlds.js';
import { barren, imagine } from '../js/universe/layers/worlds-made.js';
import {
  TORN,
  describe,
  goes,
  guess,
  heaviest,
  massOf,
  mildZone,
  sizeOf,
  starlight,
  stretched,
  warmth,
} from '../js/universe/look/world-kind.js';
import { styleOf } from '../js/universe/look/world-style.js';
import { horizon } from '../js/universe/look/hole.js';
import { AU, PC, length } from '../js/universe/space.js';
import { weighed } from '../scripts/universe/worlds.mjs';
const { check, done } = checks('universe-worlds'),
  // ordinary planets to which the archive gives the warmth of a wrong star or orbit
  OLD =
    'K2-133 d,Wendelstein-1 b,Wendelstein-2 b,Kepler-770 b,Kepler-770 c,Kepler-770 d,Kepler-1025 b,Kepler-1492 b,Kepler-959 b,K2-52 b,K2-403 b,HD 240210 b,HD 114082 b,Lupus-TR-3 b,TOI-4511 b,ZTF J1230-2655 b'.split(
      ',',
    ),
  // so close to their star that the sum for their shape ends nowhere, and one whose size and mass are assumed
  EGGS = 'Kepler-1520 b,Kepler-974 c,PSR J2322-2650 b,PSR J1719-1438 b,ZTF J1230-2655 b,M62H b,KIC 10001893 b'.split(','),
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
  check('the year of the Earth goes with its distance', goes(365.25, 1, 1) && goes(365.25, 1.4, 1) && goes(0, 1, 1));
  check('3.7 years at a thirtieth of it do not', !goes(1344, 0.0336, 0.987));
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
  check(
    'but none for stars that live too short or explode',
    barren({ teff: 53000, lum: 7e6, mass: 200, kind: 'wind' }) && // R136a1
      barren({ teff: 3600, lum: 9e4, mass: 17, kind: 'super' }) && // Betelgeuse
      barren({ teff: 14500, lum: 3000, mass: 6, kind: 'dwarf' }) && // Achernar
      barren({ teff: 3600, lum: 600, mass: 1.1, kind: 'giant', suns: 2, giant: true }) && // T Coronae Borealis
      barren({ teff: 4900, lum: 7, kind: 'young', suns: 3 }) && // T Tauri
      !barren({ teff: 5600, lum: 1, mass: 1, kind: 'dwarf' }) &&
      !barren({ teff: 3000, lum: 0.002, mass: 0.1, kind: 'dwarf', suns: 2 }) &&
      !barren({ teff: 4300, lum: 170, mass: 1.1, kind: 'giant', giant: true }),
  );
  // the mass of the planet against that of its star, and its radius against the way between them: WASP-12 b, HD 189733 b, the Earth
  const eggs = [stretched(1.0e-3, 0.0395), stretched(1.35e-3, 0.0167), stretched(3e-6, 4.26e-5)];
  check(
    'the closest giants are drawn out to an egg, the others stay round',
    eggs[0] > 1.15 && eggs[0] < 1.35 && eggs[1] < 1.02 && eggs[2] < 1.001,
    eggs,
  );
  check('and none further than it could hold together', stretched(1e-5, 0.4) === TORN && stretched(1e-3, 0.2) === TORN);

  check('the Sun gives the light of one sun', starlight(1, 5772) === 1 && close(starlight(0.117, 2566), 0.00053, 0.05));
  // K2-133 d: 1.7 times the light of the Earth's. The archive has 823 K, from a list that took its red dwarf for a much larger star
  const slip = warmth(5.9, { light: 75, teq: 823 }),
    fits = warmth(5.9, { light: 6.4, teq: 410 }),
    born = warmth(3e-5, { teq: 1700, own: true }),
    cold = warmth(0.05, { teq: 110, own: true });
  check('warmth and light that its star cannot give are not believed', slip.light === 5.9 && !slip.teq && !slip.heat, slip);
  check('those that go with the star are', fits.light === 6.4 && fits.teq === 410 && !fits.heat, fits);
  check('heat from its birth has only what was seen itself', born.heat === 1700 && born.teq === 1700, born);
  check('and only when it is more than its star gives', !cold.heat, cold);
  const blind = guess('a', { teq: 500, light: 0.01, teff: 6000, a: 30, young: true }),
    bare = guess('b', { light: 1, teff: 5000, a: 0.8 });
  check('a photographed planet that nobody could weigh is taken for a giant', blind.kind === 'giant' && blind.m > 300, blind);
  check(
    'and its text says that this is not known',
    /^Nobody knows how large or heavy it is\./.test(describe(blind, { known: {} })),
  );
  check('one without any measurement is not called mild', bare.kind !== 'mild', bare);
}

/* ---- the data ---- */
const json = f => JSON.parse(gunzipSync(readFileSync(new URL('../data/universe/core/' + f, import.meta.url)))),
  // planets of which the archive has neither a year nor a distance from their star. SR 12 c has one from a paper (WIDE in worlds.js)
  LOST = json('worlds-planets.json.gz')
    .systems.flatMap(s => s[5].filter(p => !p[2] && !p[3]).map(p => nameOf(s[1], p[0])))
    .filter(n => n !== 'SR 12 AB c');
{
  const { systems } = json('worlds-planets.json.gz'),
    planets = new Map(systems.flatMap(s => s[5].map(p => [nameOf(s[1], p[0]), p]))),
    all = systems.reduce((n, s) => n + s[5].length, 0);
  check('no two planets share a name', planets.size === all, [planets.size, all]);
  check(
    'none is called by the end of its name only',
    ![...planets.keys()].some(n => /^[.\s]|^[A-Z]{1,2} [a-z]$/.test(n)),
    [...planets.keys()].filter(n => /^[.\s]|^[A-Z]{1,2} [a-z]$/.test(n)),
  );
  check(
    'planets with a number or at pairs of stars have their whole name',
    ['TOI-4527.01', 'HD 143811 AB b', 'Kepler-80 f'].every(n => planets.has(n)),
  );
  const gas = [];
  for (const name of ['Kepler-80 f', 'Kepler-32 f', 'Kepler-324 b', 'Kepler-42 c', 'K2-137 b', 'Kepler-62 f', 'LP 890-9 c']) {
    const p = planets.get(name),
      g = guess(name, {
        r: p[9],
        m: p[11],
        most: p[12] === 3,
        teq: p[13] || 600,
        light: 1,
        teff: 4000,
        mass: 0.6,
        a: 0.05,
        age: 4,
      });
    if (p[12] !== 3 || g.m > 5 || ['giant', 'hot', 'neptune'].includes(g.kind)) gas.push([name, p[12], g.kind, g.m]);
  }
  check('a mass that is only "at most" is marked, and makes no gas giant of a small planet', !gas.length, gas);
  const dense = [...planets].filter(([name, p]) => {
    const g = guess(name, { r: p[9], m: p[11], most: p[12] === 3, teq: p[13] || 600, light: 1, teff: 4000, a: 0.05, age: 4 });
    return p[9] && p[9] < 4 && g.m > heaviest(p[9]) * 1.05;
  });
  check('no small planet is drawn as heavier than a ball of iron', !dense.length, dense.map(d => d[0]).slice(0, 9));
  // the mark for heat of its own: everything that was photographed, and the two that were found by their pull and seen later
  const own = [...planets].filter(([, p]) => p[20] & 4).map(([n]) => n);
  check(
    'only planets that were seen themselves may be hot from their birth',
    own.length > 60 &&
      ['HR 8799 e', 'Beta Pictoris b', 'Beta Pictoris c', 'Epsilon Indi A b'].every(n => own.includes(n)) &&
      !own.some(n => /^(Kepler|K2|WASP|TOI|HAT|HD 114082|Wendelstein)/.test(n)),
    [own.length, own.slice(0, 40)],
  );
  // where the archive has no heat for a photographed planet, or only what its star gives it, the other catalogue and papers often have it
  const known = {
      'Ross 458 c': 695,
      'HN Pegasi b': 1130,
      'HIP 99770 b': 1300,
      '2MASS J02192210-3925225 b': 1683,
      'PZ Telescopii b': 2700,
      'AB Pictoris b': 1750,
      'HD 100546 b': 1028,
      'SR 12 AB c': 2600,
      '2MASS J04414489+2301513 b': 1800,
      'USco CTIO 108 b': 2350,
    },
    cool = Object.entries(known).filter(([n, t]) => planets.get(n)?.[13] !== t);
  check('planets that were photographed are as hot as they were measured to be', !cool.length, cool);
  // HD 40307 b weighs at least four Earths. The archive's "at most 1,189" only says what could not be ruled out
  check('what is only known not to be a giant is none', planets.get('HD 40307 b')[11] < 10, planets.get('HD 40307 b'));
  const names = json('stars-names.json.gz'),
    dead = new Set(json('milkyway-pulsars.json.gz').map(p => p[0])),
    astray = systems.filter(s => !(s[0] in names.facts) && !dead.has(s[0])).map(s => s[1]);
  check('every planet hangs on a star that is drawn', !astray.length, astray);
  const star = n => systems.find(s => s[5].some(p => nameOf(s[1], p[0]) === n))?.[0];
  const home = {
      'Gamma Piscium b': 'star:114971',
      'HD 41004 B b': 'star:hd-41004-b',
      'PSR B1257+12 c': 'PSR J1300+1240', // the same pulsar under its newer number
      'PSR B1620-26 b': 'PSR J1623-2631',
    },
    wrong_ = Object.entries(home).filter(([n, id]) => star(n) !== id);
  check(
    'and those with two names for their star on the right one',
    !wrong_.length,
    wrong_.map(([n]) => [n, star(n)]),
  );

  const page = v => `<th>BH mass (M<sub>1</sub>)</th>\n<td>\n ${v} </td><td>x</td> Dynamically confirmed BH`;
  check('a mass is read from a range', weighed(page('8.4 &ndash; 10.4')).m === 9.4);
  check('from a value with its doubt', /9\.6 and 13\.1/.test(weighed(page('11.0<sup>+2.1</sup><sub>-1.4</sub>')).guess));
  check('and as a limit', weighed(page('&ge;7.6&plusmn;0.7')).limit === 'least' && weighed(page('≤7.3')).limit === 'most');
  const holes = new Map(json('worlds-holes.json.gz').holes.map(h => [h.name, h]));
  const wrong = Object.entries({
    '4U 1543-475': 9.4,
    'GRS 1124-684': 11,
    'MAXI J1305-704': 8.9,
    'GS 1354-64': 7.6,
    'M33 X-7': 11.4,
    'SMSS J0529-4351': 8e8,
    '3C 273': 3e8,
  }).filter(([n, m]) => holes.get(n)?.m !== m);
  check('black holes have the masses that were measured', !wrong.length, wrong);
  const spelled = [...holes.keys()].filter(n => /^M \d/.test(n)),
    merged = [...holes.keys()].filter(n => /^GW190521/.test(n));
  check(
    'holes in galaxies are written like these, and two that merged on one day can be told apart',
    !spelled.length && merged.length === 2,
    [spelled, merged],
  );
  const { fields, list } = json('galaxies.json.gz'),
    far = Object.fromEntries(list.map(g => [g[0], g[fields.indexOf('d')] * 1e6])),
    off = Object.entries({
      'M33 X-7': 'M33',
      'NGC 300 X-1': 'NGC300',
      'M82 X-1': 'M82',
      'LMC X-1': 'LMC',
      'VFTS 243': 'LMC',
    }).filter(([h, g]) => !close(length(holes.get(h).at), far[g], 1e-3));
  check('holes in other galaxies are as far away as those', !off.length, off);
  check(
    'a hole does not answer to the name of the star beside it',
    ![...holes.values()].some(h => h.mate && h.also?.includes(h.mate.name)),
  );
}

/* ---- in the page ---- */
const site = await serve(),
  br = await browser(),
  ctx = await context(br, { viewport: { width: 420, height: 300 }, reducedMotion: 'reduce' });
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
  until = async (f, x, ms = 20000, draw = true) => {
    const end = Date.now() + ms;
    for (;;) {
      const v = await uni(f, x);
      if (v || Date.now() > end) return v;
      if (draw) await uni(U => U.draw());
      await p.waitForTimeout(40);
    }
  };
await p.waitForFunction(() => document.querySelector('canvas.space')?.universe, null, { timeout: 30000 });
await p.evaluate(async () => {
  const U = document.querySelector('canvas.space').universe;
  await U.complete;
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
    'TOI-4527.01',
    'HD 143811 AB b',
    'Tatooine',
    'Osiris',
    '1A 0620-00',
    'Cosmic Horseshoe black hole',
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
const kinds = await until(
  U => {
    const n = ['mild', 'rock', 'lava', 'super', 'neptune', 'giant', 'hot'].reduce((s, k) => s + U.items.count('world-' + k), 0);
    return n > 6000 && n;
  },
  null,
  20000,
  false,
);
check('all known planets are counted', kinds > 6000, kinds);
const list = await uni(async U => (await U.items.list('world-mild', 0, 20)).map(x => x.name));
check(
  'the list of mild planets begins with well-known ones',
  list.includes('Proxima Centauri b') && list.includes('TRAPPIST-1 e'),
  list,
);

// where the second sun of a system came with its spectrum, nothing had a place any more once one was there: the picture stayed black
const suns = await uni(
  async (U, ids) => {
    const out = [];
    for (const id of ids) {
      if (!U.jump('planet:' + id)) out.push([id, 'not there']);
      // (the second sun is made when one comes near)
      const s = U.items.find('planet:' + id).system;
      for (let i = 0; i < 40 && !s.pair_; i++) {
        U.draw();
        await new Promise(r => setTimeout(r, 25));
      }
      const two = s.pair_?.item.at(U.days());
      if (![...U.cam.at.p, ...(two?.p || [NaN])].every(Number.isFinite)) out.push([id, two?.p, U.cam.at.p]);
    }
    return out;
  },
  ['Ross 458 c', 'Tau Boötis b', 'Epsilon Indi A b', 'Kepler-47 b', 'NN Serpentis c', 'Kepler-16 b'],
);
check('one can fly to a planet with two suns, and both suns are there', !suns.length, suns);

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

const tell = await uni(async U => {
  const row = async (id, k) => (await U.items.find(id).facts(U.days())).find(f => f[0] === k)?.[1];
  return [await row('planet:Kepler-80 f', 'Mass'), await row('planet:Kepler-203 c', 'Mass'), await row('GS1354-64', 'Mass')];
});
check('a limit is told as a limit', /^at most 4,?460/.test(tell[0]) && /^at least 7\.6/.test(tell[2]), tell);
// "a year there takes 3.7 years" and "so close to its star that iron can be gas" cannot both be true
const odd = await uni(async U => {
  const x = U.items.find('planet:Gaia-14 AB b'),
    all = [],
    heat = [];
  for (const k of U.items.kinds())
    if (/^world-/.test(k.id))
      for (const w of await U.items.list(k.id, 0, 1e4))
        for (const f of await w.facts(U.days())) {
          if (/undefined|null|NaN/.test(f.join())) all.push(w.name + ': ' + f.join());
          if (f[0] === 'Temperature' && !/^[\d,]+ °C, /.test(f[1])) heat.push([w.name, f[1]]);
        }
  return { kind: x.kind, facts: Object.fromEntries(await x.facts(U.days())), all, heat };
});
check(
  'the distance of a planet goes with its year, even where the archive holds a slip',
  odd.kind === 'world-giant' && /^2\.\d+ × the way/.test(odd.facts['Distance from its star']),
  odd,
);
check(
  'where no heat is known, the catalogue is said to have none, not that nobody has measured it',
  odd.heat.length < 30 && odd.heat.every(([, t]) => /^not in the catalogue/.test(t)),
  odd.heat,
);
check('no row of any planet has a gap in it', !odd.all.length && / Gaia /.test(odd.facts.Found), [
  odd.all.length,
  odd.all.slice(0, 5),
]);
{
  const told = await uni(async U => {
    const of = async id => Object.fromEntries(await U.items.find('planet:' + id).facts(U.days())),
      t = await of('TYC 8998-760-1 b'),
      c = await of('TOI-1634 c'),
      p = U.items.find('planet:PSR B1257+12 c'),
      dead = p && U.items.find(p.system.id),
      egg = U.items.find('planet:WASP-12 b');
    return {
      doubt: t.Doubt,
      light: t.Light,
      glow: t.Temperature,
      size: c.Size,
      mass: c.Mass,
      dead: dead && [dead.kind, ...dead.facts(U.days()).map(f => f.join(': '))],
      old: U.items.find('host:PSR B1257+12')?.id === dead?.id,
      apart: p && Math.hypot(...U.rel(p.at(U.days())).map((v, i) => v - U.rel(dead.at(U.days()))[i])),
      egg: egg.world.long,
      shape: (await of('WASP-12 b')).Shape,
      round: U.items.find('planet:K2-18 b').world.long,
      two: U.items.find('GW190814').text,
    };
  });
  // the heat of a birth, a shape in percent: only where somebody has measured what it takes
  const rows = await uni(
    async (U, l) => {
      const out = {};
      for (const n of l) {
        const x = U.items.find('planet:' + n);
        out[n] = x ? { ...Object.fromEntries(await x.facts(U.days())), text: x.text, made: x.made } : null;
      }
      return out;
    },
    [...OLD, ...EGGS, ...LOST, 'SR 12 AB c', 'Beta Pictoris c', 'MWC 758 c', 'WASP-12 b', 'HD 40307 b'],
  );
  const warm = OLD.filter(n => !/°C$/.test(rows[n]?.['Temperature without air']) || rows[n].Temperature);
  check(
    'the warmth of ordinary planets is not called heat from their birth',
    !warm.length,
    warm.map(n => [n, rows[n]]),
  );
  check('that of a young planet that was seen is', /still hot from its birth/.test(rows['Beta Pictoris c'].Temperature), rows);
  check(
    'text and facts of MWC 758 c agree: it is hot',
    /^227 °C, .*from its birth/.test(rows['MWC 758 c'].Temperature) && !/\bcold\b/i.test(rows['MWC 758 c'].text),
    rows['MWC 758 c'],
  );
  const sure = EGGS.filter(n => !rows[n]?.Shape || /\d/.test(rows[n].Shape));
  check(
    'no number for a shape that nobody can work out',
    !sure.length,
    sure.map(n => [n, rows[n]?.Shape]),
  );
  check('but one where size and mass were measured', /\b\d\d percent longer/.test(rows['WASP-12 b'].Shape), rows['WASP-12 b']);
  check(
    'WASP-12 b is dark and glows: the text goes with the bright ball beside it',
    /reflects almost no light/.test(rows['WASP-12 b'].text) && /glows orange by itself/.test(rows['WASP-12 b'].text),
    rows['WASP-12 b'].text,
  );
  // Of these the catalogue has neither a year nor a distance. An orbit was made up by dice so that they can be drawn, and told as a fact
  const nowhere = LOST.filter(n => {
    const r = rows[n];
    return !(
      r?.['A year there'] === 'not known' &&
      r['Distance from its star'] === 'not known' &&
      !r.Light &&
      !/A year there/.test(r.text) &&
      /orbit here is made up/.test(r.made)
    );
  });
  check(
    'an orbit that nobody knows is called not known',
    LOST.length > 4 && !nowhere.length,
    nowhere.map(n => [n, rows[n]]),
  );
  check(
    'SR 12 c stands as far from its two suns as it was photographed',
    /^980 × the way/.test(rows['SR 12 AB c']['Distance from its star']) &&
      /^\d\d,\d{3} years/.test(rows['SR 12 AB c']['A year there']),
    rows['SR 12 AB c'],
  );
  check('HD 40307 b is no giant', /^at least 4/.test(rows['HD 40307 b'].Mass), rows['HD 40307 b']);
  check('a doubt is about what it is, not whether it is there', /whether it is a planet/.test(told.doubt), told);
  check(
    'a planet far outside gets almost no light and glows by itself',
    told.light === 'almost none' && /still hot/.test(told.glow),
    told,
  );
  check(
    'what nobody has measured is called assumed in both rows',
    [told.size, told.mass].every(v => /\(not known, assumed\)/.test(v)),
    told,
  );
  check(
    'the first planets ever found circle the pulsar itself, not a second one beside it',
    told.dead?.some(f => /^Known planets: 3: /.test(f)) && told.old && told.apart < 1e9,
    told,
  );
  check(
    'WASP-12 b has the shape of an egg, and its facts say so',
    told.egg > 1.1 && /longer than high/.test(told.shape) && !(told.round > 1.01),
    told,
  );
  check(
    'nobody knows what the small one of GW190814 was',
    /heaviest neutron star or the lightest black hole/.test(told.two),
    told.two,
  );
}
check('a mass that cannot be is told as such', /nothing is that dense/.test(tell[1]), tell[1]);

// Who flies to a planet has to find it there. SR 12 c got the distance at which it was photographed, and its system was no longer drawn so far out
const gone = await uni(
  (U, [AU, PC]) => {
    const { systems, open } = U.layers.get('worlds');
    return systems.flatMap(s =>
      open(s)
        .worlds.filter(x => x.a * (1 + x.e) * AU * 1.5 > s.reach * PC)
        .map(x => [x.name, x.a]),
    );
  },
  [AU, PC],
);
check('no planet is so far out that its system is not drawn there', !gone.length, gone);
// from system to system: the planet is always in the middle of the picture, with a ground of its own
for (const name of ['HD 189733 b', '55 Cancri e', 'SR 12 AB c', 'UCAC4 328-061594 b']) {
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

await uni(U => U.jump('GaiaBH1'));
check(
  'light bends around a black hole',
  await until(U => U.layers.get('blackholes').live.some(L => L.h.id === 'GaiaBH1' && L.body.group.visible)),
);
{
  // a sheet that lies on the screen as a finished picture would be pasted on every side of the sky that the hole bends, with hard corners
  const flat = await uni(U => {
    const out = [];
    for (const s of [U.scenes.far, U.scenes.mid])
      s.traverse(o => {
        const code = o.material?.vertexShader || '';
        if (/gl_Position = vec4\(position\.xy, 0\., 1\.\)/.test(code) && !/viewMatrix/.test(code) && !o.userData.side)
          out.push(o.renderOrder + ' ' + code.slice(0, 90));
      });
    return out;
  });
  check('the sky that a hole bends has no pictures of the screen in it', !flat.length, flat);
}
check('from afar its shadow counts as its size', await uni(U => U.items.find('GaiaBH1').r > U.items.find('GaiaBH1').edge * 2));
// Forward with the key, from close by: the shadow is no ground that stops one. The edge brings one back outside.
await uni(U => {
  const h = U.items.find('GaiaBH1'),
    at = h.at(U.days()),
    v = U.rel(at),
    k = 1.3 / (Math.hypot(...v) / h.edge);
  U.cam.at = { a: at.a, p: at.p.map((x, i) => x - v[i] * k) };
  U.cam.q.copy(U.facing(v));
  U.play(true); // keys only steer while the picture runs
  U.canvas.focus();
});
await p.keyboard.down('KeyW');
const fell = await until(U => U.layers.get('blackholes').falls(), null, 60000);
await p.keyboard.up('KeyW');
check('one can fly into it', fell, await uni(U => U.away(U.items.find('GaiaBH1').at(U.days())) / U.items.find('GaiaBH1').edge));
check(
  'and is set down outside again',
  await until(U => {
    const h = U.items.find('GaiaBH1');
    return !U.layers.get('blackholes').falls() && U.away(h.at(U.days())) > h.edge * 10;
  }),
);
check('no errors in the page', !errs.length, errs);
await br.close();
site.close?.();
done();
