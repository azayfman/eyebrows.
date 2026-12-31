// One place for the whole app: looked up once, it is there in Crime, Cameras, the Night sky and Geoint, and the card on the map leads on.
import { serve, browser, context, open, checks, phone } from './lib.mjs';
const { base, close } = await serve(),
  br = await browser({ maps: true }),
  { check, done } = checks('carry');

for (const [on, opts] of [
  ['computer', { viewport: { width: 1280, height: 800 } }],
  ['phone', phone],
]) {
  const c = await context(br, opts),
    { p, errs } = await open(c, base, '#/map/world'),
    card = '.mapview [aria-label="More about this place"]',
    go = hash => p.evaluate(h => (location.hash = h), hash),
    /** Whether something comes true on the page. */
    comes = (f, x) =>
      p.waitForFunction(f, x, { timeout: 25000 }).then(
        () => true,
        () => false,
      ),
    look = async place => {
      await p.fill('.goto.top input', place);
      await p.press('.goto.top input', 'Enter');
      await comes(x => document.querySelector('.seltitle')?.textContent === x, place);
    };
  await p.waitForFunction(() => window.highbrowStarted, null, { timeout: 30000 });
  await look('Chicago');
  check(
    `${on}: the card of a place leads on to the other parts`,
    (await p.locator(card + ' button').allTextContents()).join() === 'Crimes,Cameras,Night sky,Open in Geoint',
    await p.locator(card + ' button').allTextContents(),
  );

  // looked up once, and then only the parts are opened
  await go('#/cameras');
  check(
    `${on}: Cameras offers it`,
    await comes(() =>
      [...document.querySelectorAll('.camscreen button')].some(b => b.textContent === 'Near Chicago' && b.offsetWidth),
    ),
  );
  await go('#/astro/sky');
  check(`${on}: the Night sky is the one over it`, await comes(() => document.querySelector('#astroplace')?.value === 'Chicago'));
  await go('#/investigate/geoint');
  check(
    `${on}: Geoint shows it`,
    await comes(() => /Shown: Chicago, from another part/.test(document.querySelector('.desk')?.textContent)),
  );
  await go('#/map/crime');
  check(
    `${on}: Crime begins with it`,
    await comes(() => /^#\/map\/crime\/41\.\d+,-87\.\d+,Chicago$/.test(location.hash)),
    p.url(),
  );

  // from the card straight to each part, and there the new place counts at once
  for (const [place, button, right] of [
    ['Denver', 'Cameras', () => /Denver/.test(document.querySelector('.camhead')?.textContent)],
    ['Boston', 'Night sky', () => location.hash === '#/astro/sky' && document.querySelector('#astroplace')?.value === 'Boston'],
    ['Seattle', 'Open in Geoint', () => /Shown: Seattle/.test(document.querySelector('.desk')?.textContent)],
    ['Houston', 'Crimes', () => /^#\/map\/crime\/29\.\d+,-95\.\d+,Houston$/.test(location.hash)],
  ]) {
    await go('#/map/world');
    await p.waitForSelector('.mapview');
    await look(place);
    await p.click(`${card} button:text-is("${button}")`);
    check(
      `${on}: ${button} opens at ${place}`,
      await comes(right),
      await p.evaluate(() => [location.hash, document.querySelector('#view').innerText.slice(0, 300)]),
    );
  }
  check(`${on}: without errors`, !errs.length, errs.join(' | '));
  await c.close();
}
await br.close();
close();
done();
