// A pin that is set by hand in Geoint is a place like any other: Cameras, the Night sky, the map and Crime offer it or begin with it.
import { serve, browser, context, open, checks, phone, presses, together, SLOW } from './lib.mjs';
const { base, close } = await serve(),
  br = await browser({ maps: true }),
  { check, done } = checks('carry-pin'),
  BOX = '[aria-label="Coordinates, map link or place"]',
  TYPED = '35.60700, 36.44200';

const jobs = [
  ['computer', { viewport: { width: 1280, height: 800 } }],
  ['phone', phone],
].map(([on, opts]) => async () => {
  const c = await context(br, { ...opts, reducedMotion: 'reduce' }),
    { p, errs } = await open(c, base, '#/investigate/geoint'),
    comes = (f, x) =>
      p.waitForFunction(f, x, { timeout: 15000 * Math.max(2, SLOW) }).then(
        () => true,
        () => false,
      ),
    ok = async (what, f, x) =>
      check(
        `${on}: ${what}`,
        await comes(f, x),
        await p.evaluate(() => [
          window.met?.slice(-6),
          location.hash,
          localStorage.getItem('hb.here'),
          [...document.querySelectorAll('.camfind button, .strip button, .crimefind button, .gsaid, .seltitle')].map(
            b => b.textContent,
          ),
          document.querySelector('.boardwrap, .board')?.innerText.slice(0, 300), // what stands there instead
        ]),
      ),
    go = h => p.evaluate(x => (location.hash = x), h),
    button = ([where, text]) =>
      [...document.querySelectorAll(where + ' button')].some(b => b.textContent === text && b.offsetWidth > 0),
    shared = () => p.evaluate(() => JSON.parse(localStorage.getItem('hb.here'))),
    sky = x => document.querySelector('#astroplace')?.value === x;
  await p.waitForFunction(() => window.highbrowStarted, null, { timeout: 30000 * SLOW });
  await presses(p);
  const map = p.locator('.gmap canvas');
  await map.waitFor();
  const r = await map.boundingBox();
  if (on === 'phone') await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
  else await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await ok('a pin set on the map of Geoint is called after the closest city', () =>
    /^your pin \d.* from \S/.test(JSON.parse(localStorage.getItem('hb.here'))?.name),
  );
  const { name, lat, lon } = await shared();

  // new to every part, so each begins with it or offers it
  await go('#/cameras');
  await ok('Cameras begins with it', x => document.querySelector('.camhead')?.textContent === x, `Near ${name}`);
  await go('#/investigate/around');
  await ok('Around a place offers it', button, ['.desk .tries', `Start at ${name}`]);
  await go('#/astro/sky');
  await ok('the Night sky is the one over it', sky, name);
  await go('#/map/world');
  await ok('the map offers it by the same name', button, ['.strip', `Show ${name}`]);
  await go('#/map/crime');
  await ok(
    'Crime begins with it',
    x => decodeURIComponent(location.hash) === x,
    `#/map/crime/${lat.toFixed(4)},${lon.toFixed(4)},${name}`,
  );
  await go('#/investigate/geoint');
  await p.locator('.gmap canvas').waitFor();
  check(`${on}: back in Geoint it is still the same pin`, !(await p.innerText('.gsaid')), await p.innerText('.gsaid'));

  // typed, when the other parts have a place already
  await p.fill(BOX, '35.607, 36.442');
  await p.press(BOX, 'Enter');
  await go('#/map/crime');
  await ok('coordinates typed in Geoint are offered in Crime', button, ['.crimeboard', `Near ${TYPED}`]);
  await go('#/cameras');
  await ok('and Cameras shows what is near', x => document.querySelector('.camhead')?.textContent === x, `Near ${TYPED}`);
  await go('#/astro/sky');
  await ok('and the Night sky moves there', sky, TYPED);

  // a place of its own in the Night sky stays, and the pin is one press away
  await p.evaluate(() => localStorage.setItem('hb.home', '{"name":"Oslo","lat":59.91,"lon":10.75}'));
  await go('#/investigate/geoint');
  await p.locator('.gmap canvas').waitFor();
  await p.click('button:text-is("Pin the middle of the map")');
  await ok('the middle of the map, set as the pin, has a name too', () =>
    /^your pin (in|\d.* from) \S/.test(JSON.parse(localStorage.getItem('hb.here'))?.name),
  );
  const next = (await shared()).name;
  await go('#/map/world');
  await ok('the map offers it', button, ['.strip', `Show ${next}`]);
  await p.click(`.strip button:text-is("Show ${next}")`);
  await ok(
    'and its card begins with a capital',
    x => document.querySelector('.seltitle')?.textContent === x,
    next.replace('your', 'Your'),
  );
  await p.click('[aria-label="More about this place"] button:text-is("Cameras")');
  await ok('the card leads on with it', x => document.querySelector('.camhead')?.textContent === x, `Near ${next}`);

  // opened from Media: a photo with its time and direction. Its file name is no name of a place.
  await go('#/investigate/geoint/48.858300,2.294500/t=2026-05-01T13%3A04%3A05&dir=90&name=IMG_7.jpg');
  await ok('the place of a photo is shared like any other pin', () => {
    const x = JSON.parse(localStorage.getItem('hb.here'));
    return x.lat === 48.8583 && /^your pin .* from \S/.test(x.name);
  });
  await go('#/map/world');
  await ok('and offered', button, ['.strip', `Show ${(await shared()).name}`]);
  check(`${on}: without errors`, !errs.length, errs.join(' | '));
  await c.close();
});
await together(jobs, e => check('runs to its end', false, String(e.stack || e).slice(0, 400)));
await br.close();
close();
done();
