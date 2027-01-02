// One place for the whole app: looked up once, it is there in Crime, Cameras, the Night sky and Geoint, and the card on the map leads on.
import { SLOW, serve, browser, context, open, checks, phone, presses } from './lib.mjs';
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
      p.waitForFunction(f, x, { timeout: 25000 * Math.min(SLOW, 3) }).then(
        () => true,
        () => false,
      ),
    look = async place => {
      await p.fill('.goto.top input', place);
      await p.press('.goto.top input', 'Enter');
      await comes(x => document.querySelector('.seltitle')?.textContent === x, place);
    };
  await p.waitForFunction(() => window.highbrowStarted, null, { timeout: 30000 });
  const met = await presses(p);
  await look('Chicago');
  check(
    `${on}: the card of a place leads on to the other parts`,
    (await p.locator(card + ' button').allTextContents()).join() === 'Crimes,Cameras,Night sky,Open in Geolocation,Older photos',
    await p.locator(card + ' button').allTextContents(),
  );

  // looked up once, and then only the parts are opened
  await go('#/cameras');
  check(
    `${on}: Cameras begins with it`,
    await comes(
      () =>
        document.querySelector('.camhead')?.textContent === 'Near Chicago' &&
        /^#\/cameras\/41\.\d+,-87\.\d+,Chicago$/.test(location.hash),
    ),
    p.url(),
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
    ['Seattle', 'Open in Geolocation', () => /Shown: Seattle/.test(document.querySelector('.desk')?.textContent)],
    ['Houston', 'Crimes', () => /^#\/map\/crime\/29\.\d+,-95\.\d+,Houston$/.test(location.hash)],
  ]) {
    await go('#/map/world');
    await p.waitForSelector('.mapview');
    await look(place);
    await p.click(`${card} button:text-is("${button}")`);
    check(`${on}: ${button} opens at ${place}`, await comes(right), [
      await met(),
      await p.evaluate(() => [location.hash, document.querySelector('#view').innerText.slice(0, 300)]),
    ]);
  }
  check(`${on}: without errors`, !errs.length, errs.join(' | '));
  await c.close();
}

// where the reader is: offered too, but never in an address, and nobody is asked about it before a button is pressed
{
  const asked = [],
    c = await context(br, { geolocation: { latitude: 41.87811, longitude: -87.62983 }, permissions: ['geolocation'] });
  c.on('request', r => /41\.87|-87\.6/.test(decodeURIComponent(r.url() + (r.postData() || ''))) && asked.push(r.url()));
  const { p, errs } = await open(c, base, '#/cameras'),
    comes = f =>
      p.waitForFunction(f, null, { timeout: 25000 * Math.min(SLOW, 3) }).then(
        () => true,
        () => false,
      ),
    bare = () => p.evaluate(() => !/\d\.\d/.test(location.hash));
  await p.click('.camscreen button:text-is("Near me")');
  check(
    'own place: Cameras shows what is near',
    await comes(() => document.querySelector('.camhead')?.textContent === 'Near your location'),
  );
  await p.evaluate(() => (location.hash = '#/map/crime'));
  check(
    'own place: Crime offers it',
    await comes(() => [...document.querySelectorAll('.crimefind button')].some(b => b.textContent === 'Near your location')),
  );
  check('own place: and asks nobody by itself', !asked.length && (await bare()), asked);
  await p.click('.crimefind button:text-is("Near your location")');
  // the sources are switched off here, so what counts is that they are asked, and for what
  for (let n = 0; n < 250 && !asked.length; n++) await p.waitForTimeout(100);
  check('own place: pressed, the sources are asked about a spot nearby', asked.length > 0);
  check(
    'own place: not about the exact one',
    !asked.some(u => /41\.8781|87\.6298/.test(decodeURIComponent(u))) && (await bare()),
    asked,
  );
  await p.evaluate(() => (location.hash = '#/astro/sky'));
  check(
    'own place: the Night sky is the one over it',
    await comes(() => document.querySelector('#astroplace')?.value === 'My location'),
  );
  await p.evaluate(() => (location.hash = '#/cameras'));
  await p.waitForSelector('.camscreen');
  check('own place: it never stands in the address', await bare());
  check('own place: without errors', !errs.length, errs.join(' | '));
  await c.close();
}
await br.close();
close();
done();
