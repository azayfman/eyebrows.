// Opens every screen with all outside sources switched off, and checks that nothing crashes.
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('screens'),
  { base, close } = await serve(),
  br = await browser({ maps: true });
const ctx = await context(br);
const routes = [
  ...['world', 'surveillance', 'crime', 'internet', 'earth', 'economy', 'environment', 'government', 'humanitarian'].map(x => [
    '#/map/' + x,
    'Layers',
  ]),
  ['#/cameras', 'Find cameras by place'],
  ['#/astro', ''],
  ['#/fusion', 'Fusion Center'],
  ...[
    'case',
    'graph',
    'identity',
    'network',
    'socmint',
    'around',
    'geoint',
    'media',
    'corporate',
    'threat',
    'newsint',
    'marint',
    'airint',
    'evidence',
    'tools',
  ].map(x => ['#/investigate/' + x, '']),
];
const queue = [...routes];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (queue.length) {
      const [r, text] = queue.shift(),
        { p, errs } = await open(ctx, base, r);
      try {
        await p.waitForSelector('#view .panel', { timeout: 20000 });
        await p.waitForTimeout(900);
        const t = await p.innerText('#view');
        check(r + ' has content', t.length > 60 && (!text || t.includes(text)), t.slice(0, 80));
        const odd = await p.evaluate(() =>
          [...document.querySelectorAll('[aria-label], [title], [placeholder]')]
            .filter(e =>
              ['aria-label', 'title', 'placeholder'].some(a =>
                /^(false|true|null|undefined|NaN)?$/.test(e.getAttribute(a) ?? 'x'),
              ),
            )
            .map(e => e.outerHTML.slice(0, 120)),
        );
        check(r + ': nothing is called “false” or has an empty name', !odd.length, odd.slice(0, 4));
        check(r + ' fits the width', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      } catch (e) {
        check(r, false, e.message.split('\n')[0]);
      }
      check(r + ' without errors', !errs.length, errs.slice(0, 3).join(' | '));
      await p.close();
    }
  }),
);
await br.close();
close();
done();
