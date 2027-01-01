// The universe with all its parts together: nothing left out, famous things of every kind found and seen, no wall of light, and the tab's address.
import { readFileSync, readdirSync } from 'node:fs';
import { browser, checks, context, open, serve } from './lib.mjs';
const { check, done } = checks('universe-whole');

// Two parts that use the same word for different things would rename each other's lists
const names = new Map(),
  twice = [];
for (const f of readdirSync(new URL('../js/universe/layers/', import.meta.url)))
  for (const [, id, name] of readFileSync(new URL('../js/universe/layers/' + f, import.meta.url), 'utf8').matchAll(
    /items\.kind\('([\w-]+)', '([^']+)'/g,
  ))
    if (names.has(id) && names.get(id) !== name) twice.push(`${id}: ${names.get(id)}, ${name}`);
    else names.set(id, name);
check('each kind of thing has one name', !twice.length, twice);

// A note behind code on the same line of a shader also swallows the brackets behind it, and then nothing of it is drawn
const dir = new URL('../js/universe/', import.meta.url),
  open_ = [];
let shaders = 0;
for (const f of readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.js')))
  for (const [, code] of readFileSync(new URL(f, dir), 'utf8').matchAll(/Shader: `([^`]*)`/g)) {
    const bare = code.replace(/\$\{[^}]*\}/g, '').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''),
      n = c => bare.split(c).length;
    shaders++;
    if (n('{') !== n('}') || n('(') !== n(')')) open_.push(`${f}: ${code.trim().slice(0, 80)}`);
  }
check('no shader has an open bracket', shaders > 40 && !open_.length, [shaders, open_]);

const site = await serve(),
  br = await browser({ maps: true }),
  ctx = await context(br, {
    viewport: { width: 900, height: 600 },
    // the clouds of the day, and maps for a closer look: a picture of one dot
    answers: {
      'gibs.earthdata.nasa.gov': {
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', 'base64'),
      },
    },
  });
await ctx.addInitScript(() => localStorage.setItem('hb.universe.level', '"low"'));
const { p: page, errs: wrong } = await open(ctx, site.base, '#/astro/universe');
// NASA's picture of today's clouds cannot come here, which every browser tells in its own words
page.on('console', m => m.type() === 'error' && !/nasa\.gov/.test(m.text() + m.location().url) && wrong.push(m.text()));
await page.waitForFunction(() => document.querySelector('canvas.space')?.universe, null, { timeout: 30000 });
/** Runs code with the engine as U. */
const uni = (code, x) =>
  page.evaluate(
    ([code, x]) =>
      new (Object.getPrototypeOf(async () => {}).constructor)('U', 'x', code)(document.querySelector('canvas.space').universe, x),
    [code, x],
  );
const all = await uni('await U.complete; U.play(false); return { missing: U.missing || [], on: [...U.layers.keys()] }');
check('every part is there', !all.missing.length && all.on.length >= 16, all);

// Goes there, lets the parts load and draws a few pictures. Gives how much of the picture is dark, bright and different from black
const look = (words, more = '') =>
  uni(
    `const found = (await U.items.search(x, 5)).map(i => i.item || i), it = found[0];
     if (!it) return { none: true };
     U.jump(it); ${more}
     for (let i = 0; i < 6; i++) { U.draw(); await new Promise(r => setTimeout(r, 100)); }
     const c = document.createElement('canvas'); c.width = 90; c.height = 60;
     U.draw(); const g = c.getContext('2d'); g.drawImage(U.canvas, 0, 0, 90, 60);
     const d = g.getImageData(0, 0, 90, 60).data, l = [];
     for (let i = 0; i < d.length; i += 4) l.push((d[i] + d[i + 1] + d[i + 2]) / 3);
     const s = [...l].sort((a, b) => a - b);
     return { name: it.name, kind: it.kind, low: Math.round(s[540]), middle: Math.round(s[2700]), high: Math.round(s[5390]) };`,
    words,
  );
const seen = {};
for (const words of [
  'Earth',
  'The Sun',
  'Voyager 1',
  'M13',
  'Orion Nebula',
  'Crab Nebula',
  'Cygnus X-1',
  'Sagittarius A*',
  'Andromeda Galaxy',
])
  seen[words] = await look(words);
check('famous things of every kind are found', !Object.values(seen).some(s => s.none), seen);
check('something is seen at each', !Object.values(seen).some(s => !(s.high > 45)), seen);
check(
  'and the space around them is dark, not a wall of light',
  !Object.values(seen).some(s => s.low > 40 || s.middle > 110),
  seen,
);

await page.goto(site.base + '#/astro/universe/jupiter');
await page
  .waitForFunction(() => document.querySelector('canvas.space').universe.chosen?.id === 'jupiter', null, { timeout: 15000 })
  .catch(() => {});
check('an address leads to a thing', (await uni('return U.chosen?.id')) === 'jupiter');
const drawn = async () => {
  const n = () => uni('return U.renderer.info.render.frame'),
    a = await n();
  await page.waitForTimeout(700);
  return (await n()) - a;
};
await page.getByRole('button', { name: 'Night sky' }).click();
await page.waitForTimeout(400);
check('nothing is drawn while another part of Astro is open', (await drawn()) === 0);
check('nothing went wrong on the page', !wrong.length, wrong.slice(0, 5));
await br.close();
site.close();
done();
