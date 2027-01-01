// The universe in a real browser, for the tests of its frame: only the layers that a test needs, and pictures only when it asks for them.
import { readFileSync } from 'node:fs';
import { SLOW, context, open } from './lib.mjs';

export const SPACE = 'canvas.space';
const LIST = readFileSync(new URL('../js/universe/layers.js', import.meta.url), 'utf8'),
  /** Only what a test needs: every layer has tests of its own. */
  few = l => LIST + `\nLAYERS.splice(0, 99, ...LAYERS.filter(([id]) => ${JSON.stringify(l)}.includes(id)));\n`;
export const uni = (p, f, x) =>
    p.evaluate(
      ([c, x]) => new Function('U', 'x', `return (${c})(U, x)`)(document.querySelector('canvas.space').universe, x),
      [String(f), x],
    ),
  chosen = p => uni(p, U => U.chosen?.id ?? null),
  /** Waits until something holds, and asks for a picture each time. */
  until = async (p, f, x, ms = 15000 * SLOW) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await uni(p, f, x).catch(() => null);
      if (v) return v;
      await uni(p, U => U.draw()).catch(() => {});
      await p.waitForTimeout(80);
    }
    return null;
  },
  near = (p, id) =>
    until(
      p,
      (U, id) => {
        const x = U.items.find(id),
          pl = x?.at(U.days());
        return pl && U.away(pl) < Math.max(U.viewing(x), x.r * 6) * 1.5;
      },
      id,
    ),
  hash = (p, ok) => p.waitForFunction(s => new RegExp(s).test(location.hash), ok, { timeout: 20000 * SLOW }).then(() => true, () => false), // prettier-ignore
  /** Without a graphics chip the picture would keep the page from everything else, so it only moves when it is asked to. */
  still = async p => {
    await p.waitForFunction(s => document.querySelector(s)?.universe, SPACE, { timeout: 30000 * SLOW });
    await p.evaluate(async s => {
      const U = document.querySelector(s).universe;
      await U.ready;
      U.play(false);
      U.draw();
    }, SPACE);
  };
/** pages(browser, site)(options of the window, address, what is kept as hb.universe.*, layers): { p, errs, ctx }. */
export const pages =
  (br, site) =>
  async (opts = {}, at = '#/astro/universe', keep = {}, layers = ['stars', 'planets']) => {
    const ctx = await context(br, { viewport: { width: 960, height: 480 }, reducedMotion: 'reduce', ...opts });
    await ctx.addInitScript(k => {
      if (localStorage.getItem('hb.universe.level')) return;
      for (const [a, b] of Object.entries({ level: 'low', ...k })) localStorage.setItem('hb.universe.' + a, JSON.stringify(b));
    }, keep);
    await ctx.route('**/js/universe/layers.js', r => r.fulfill({ contentType: 'text/javascript', body: few(layers) }));
    const x = await open(ctx, site.base, at);
    await still(x.p);
    return { ...x, ctx };
  };
