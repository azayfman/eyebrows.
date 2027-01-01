// Texts that name a day to come: they have to change by themselves when that day has passed.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { checks, root } from './lib.mjs';
const { check, done } = checks('dated');

/* "will visit it in 2027", "planned for April 2028", "the next goal ... in July 2026": right today and wrong one day.
   And everything that gives a year of the next decades its place in a sentence, whatever the verb: "arrives in 2030". */
const PLAN = new RegExp(
  [
    String.raw`\b(will|planned|due|expected|next|soon|on its way|not yet)\b[^.\n]{0,90}\b(202[6-9]|203[0-5])\b`,
    String.raw`\b(in|by|until|before|after|from|since|for|early|late|mid|spring|summer|autumn|winter|January|February|March|April|May|June|July|August|September|October|November|December),? (202[7-9]|20[34]\d)\b(?! km)`,
  ].join('|'),
  'i',
);
/* years that are no plan: how long the formulas for the small moons hold, and a note about when something was measured */
const FINE = /Rough: only checked fr|Measured on all|orbits of the small moons are fitted/;
const all = fs
  .readdirSync(path.join(root, 'js'), { recursive: true })
  .map(f => 'js/' + f)
  .concat(fs.readdirSync(path.join(root, 'scripts'), { recursive: true }).map(f => 'scripts/' + f))
  .filter(f => /\.m?js$/.test(f));
check('there is something to look at', all.length > 100, all.length);
const found = all.flatMap(f =>
  fs
    .readFileSync(path.join(root, f), 'utf8')
    .split('\n')
    // comments are for the people who write the code; until() holds both wordings
    .filter((l, i, all) => {
      const near = all.slice(Math.max(0, i - 2), i + 2).join(' '); // a long sentence goes over several lines
      return PLAN.test(l.replace(/(^|\s)(\/\/|\/?\*).*$/, '')) && !/\buntil\(|\blucy\(/.test(near) && !FINE.test(l);
    })
    .map(l => `${f}: ${l.trim().slice(0, 160)}`),
);
check('no text calls something planned that will have happened one day (write it with until())', !found.length, found);
check(
  'and such a text is noticed',
  PLAN.test("3548: [40, 'A Trojan of Jupiter. The spacecraft Lucy will visit it in 2027.'],") &&
    PLAN.test('Planned arrival: November 2026.') &&
    PLAN.test("more water than all seas of the Earth. The probe Europa Clipper arrives in 2030.',") &&
    PLAN.test('Next time in 2036.') &&
    !PLAN.test('Planned long ago. It arrived in 2026.'),
);

/* The same in the files that the page shows: there nothing can change by itself, so they say it without a day, or in steps (see
   scripts/missions.mjs). The news and other copies are the words of their sources. */
const words = x => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(words) : []),
  texts = fs
    .readdirSync(path.join(root, 'data/universe'), { recursive: true })
    .map(f => 'data/universe/' + f)
    .concat('data/craft.json')
    .filter(f => /\.json(\.gz)?$/.test(f))
    .flatMap(f => {
      const b = fs.readFileSync(path.join(root, f));
      return words(
        JSON.parse(f.endsWith('.gz') ? zlib.gunzipSync(b) : b, (k, v) => (k === 'steps' ? undefined : v)), // each has its day
      ).map(t => [f, t]);
    })
    .filter(([, t]) => t.length > 20),
  stale = texts.filter(([, t]) => PLAN.test(t)).map(([f, t]) => `${f}: ${t.slice(0, 200)}`);
check('the texts in the data are read', texts.length > 1000, texts.length);
check('nor does a text in the data', !stale.length, stale);

/* A mission is described by what is always true. What it is about to do, and has done, are its steps. */
const { MISSIONS } = await import('../scripts/missions.mjs'),
  hasty = MISSIONS.filter(m => /\b(on (its|the) way|will|soon|flies on|next|due|planned)\b/i.test(m.note)).map(
    m => `${m.n}: ${m.note}`,
  );
check('what is always true about a mission does not say that it is still on its way', !hasty.length, hasty);

/* the same texts on different days */
const real = Date.now,
  load = async (day, file) => {
    Date.now = () => Date.parse(day);
    try {
      return await import(`../js/universe/${file}?${day}`);
    } finally {
      Date.now = real;
    }
  },
  on = async day => (await load(day, 'small/notable.js')).NOTABLE;
const [a, b, c] = [await on('2027-08-01'), await on('2027-08-20'), await on('2035-01-01')];
check('a visit is due until its day', /Lucy is due to fly past it in August 2027/.test(a[3548][1]), a[3548]);
check('and was due after it', /Lucy was due to fly past it in August 2027/.test(b[3548][1]), b[3548]);
check(
  'others are still to come then',
  /is due .* April 2028/.test(b[11351][1]) && /it passes the Earth/.test(b[99942][1]),
  b[11351],
);
check(
  'years later nothing is called planned any more',
  !Object.values(c).some(x => /\b(will not hit|is due|is on its way)\b/.test(x[1])) && /it passed the Earth/.test(c[99942][1]),
  Object.values(c).filter(x => /\b(will not hit|is due|is on its way)\b/.test(x[1])),
);
const clipper = async day =>
  (await load(day, 'hud/stops.js')).STOPS.flatMap(t => t.stops).find(x => /Europa Clipper/.test(x[1]))[1];
check('the tour says that Europa Clipper is due', /Clipper is due to arrive in April 2030/.test(await clipper('2030-04-20')));
check('and was due', /Clipper was due to arrive in April 2030/.test(await clipper('2030-05-02')), await clipper('2030-05-02'));
const giant = async day => (await load(day, 'small/comets.js')).COMETS['C/2014 UN271'][1];
check(
  'the largest comet comes closest, and came closest',
  /it comes closest/.test(await giant('2030-12-31')) && /it came closest/.test(await giant('2031-02-02')),
  await giant('2031-02-02'),
);
check('what has happened is told as such', /flew past it on 5 July 2026/.test(a[98943][1]), a[98943]);
done();
