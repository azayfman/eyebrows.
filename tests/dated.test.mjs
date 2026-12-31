// Texts that name a day to come: they have to change by themselves when that day has passed.
import fs from 'node:fs';
import path from 'node:path';
import { checks, root } from './lib.mjs';
const { check, done } = checks('dated');

/* "will visit it in 2027", "planned for April 2028", "the next goal ... in July 2026": right today and wrong one day */
const PLAN = /\b(will|planned|due|expected|next|soon|on its way|not yet)\b[^.\n]{0,90}\b(202[6-9]|203[0-5])\b/i;
const all = fs
  .readdirSync(path.join(root, 'js'), { recursive: true })
  .map(f => 'js/' + f)
  .concat(fs.readdirSync(path.join(root, 'scripts'), { recursive: true }).map(f => 'scripts/' + f))
  .filter(f => /\.m?js$/.test(f) && f !== 'scripts/missions.mjs');
check('there is something to look at', all.length > 100, all.length);
const found = all.flatMap(f =>
  fs
    .readFileSync(path.join(root, f), 'utf8')
    .split('\n')
    // comments are for the people who write the code; until() holds both wordings
    .filter(l => PLAN.test(l.replace(/(^|\s)(\/\/|\/?\*).*$/, '')) && !/\buntil\(|\blucy\(/.test(l))
    .map(l => `${f}: ${l.trim().slice(0, 160)}`),
);
check('no text calls something planned that will have happened one day (write it with until())', !found.length, found);
check(
  'and such a text is noticed',
  PLAN.test("3548: [40, 'A Trojan of Jupiter. The spacecraft Lucy will visit it in 2027.'],") &&
    PLAN.test('Planned arrival: November 2026.') &&
    !PLAN.test('Planned long ago. It arrived in 2026.'),
);

/* the same texts on different days */
const real = Date.now,
  on = async day => {
    Date.now = () => Date.parse(day);
    try {
      return (await import('../js/universe/small/notable.js?' + day)).NOTABLE;
    } finally {
      Date.now = real;
    }
  };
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
check('what has happened is told as such', /flew past it on 5 July 2026/.test(a[98943][1]), a[98943]);
done();
