// The light look of Settings: dark stays what one gets, light is there before anything is drawn, and every word can be read in it.
import { checks, serve, browser, context, open, phone, together } from './lib.mjs';

const { check, done } = checks('look');
const { base, close } = await serve(),
  br = await browser();
const state = p =>
  p.evaluate(() => ({
    light: document.documentElement.classList.contains('light'),
    page: getComputedStyle(document.body).color,
    bar: document.querySelector('meta[name=theme-color]').content,
    scheme: getComputedStyle(document.documentElement).colorScheme,
  }));
/* Words that stand out less than 4.5 to 1 from the plain colours of the look. Text on pictures and on purple is left to the eye. */
const faint = p =>
  p.evaluate(() => {
    const lum = ([r, g, b]) =>
        [r, g, b]
          .map(v => v / 255)
          .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0),
      rgb = c => (c.match(/[\d.]+/g) || []).map(Number),
      dark = '.mapview .canvas, .gwrap, .sky, .skypic, .bigcam',
      out = new Set();
    for (const e of document.querySelectorAll('.panel *, #top *, .mobtabs *, dialog[open] *, .tabbar *')) {
      if (!e.offsetWidth || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
      if (e.closest(`${dark}, :disabled, .tag, .logo`) || e.closest('[aria-pressed="true"], .hot, .on, [aria-current], .newer'))
        continue;
      const a = lum(rgb(getComputedStyle(e).color)),
        b = lum([240, 235, 247]); // the darkest plain colour that lies under words
      if ((b + 0.05) / (a + 0.05) < 4.5) out.add(`${e.className || e.tagName}: ${getComputedStyle(e).color}`);
    }
    return [...out].slice(0, 8);
  });

await together(
  [
    /* nobody chose anything */
    async () => {
      const c = await context(br, { colorScheme: 'light' }),
        { p, errs } = await open(c, base, '#/fusion');
      await p.waitForSelector('#view .panel');
      const s = await state(p);
      check(
        'dark is what one gets, also on a device with a light look',
        !s.light && s.bar === '#0b0910' && s.scheme === 'dark',
        s,
      );
      await p.evaluate(() => dispatchEvent(new Event('hb:settings')));
      const choice = p.getByRole('combobox', { name: 'Dark or light' });
      await choice.waitFor();
      check('Settings says so', (await choice.inputValue()) === 'dark');
      await choice.selectOption('light');
      const l = await state(p);
      check('Light changes the page at once', l.light && l.scheme === 'light' && l.bar === '#ffffff' && l.page !== s.page, l);
      await choice.selectOption('device');
      check('as the device has it: light here', (await state(p)).light);
      await p.emulateMedia({ colorScheme: 'dark' });
      check('and dark when the device changes', await p.waitForFunction(() => !document.documentElement.classList.contains('light')).then(() => true, () => false)); // prettier-ignore
      await choice.selectOption('light');
      await choice.selectOption('dark');
      check('Dark is as it was', JSON.stringify(await state(p)) === JSON.stringify(s), await state(p));
      check('and leaves nothing behind', (await p.evaluate(() => localStorage.getItem('hb.look'))) === null);
      check('no errors when the look changes', !errs.length, errs);
      await c.close();
    },
    /* chosen before: there before the app itself has started, and every word can be read */
    ...[
      ['desktop', {}],
      ['phone', phone],
    ].map(([name, size]) => async () => {
      const c = await context(br, { ...size, kept: true }),
        { p, errs } = await open(c, base, '#/fusion');
      await p.evaluate(() => localStorage.setItem('hb.look', '"light"'));
      await p.addInitScript(() =>
        document.addEventListener(
          'readystatechange',
          () => (window.early ??= document.documentElement.classList.contains('light')),
        ),
      );
      for (const hash of [
        '#/fusion',
        '#/cameras',
        '#/astro/solar',
        '#/investigate/case',
        '#/investigate/graph',
        '#/investigate/corporate',
      ]) {
        await p.goto(`${base}?${hash.length}${hash}`);
        await p.waitForSelector('#view .panel');
        await p.waitForSelector('#loading', { state: 'detached' });
        const bad = await faint(p);
        check(`${name}: every word can be read in the light look, ${hash}`, !bad.length, bad);
      }
      check(`${name}: light is there before the app starts`, (await p.evaluate(() => window.early)) === true);
      const dark = await p.evaluate(() => {
        location.hash = '#/investigate/graph';
        return new Promise(r => setTimeout(r, 300)).then(() => getComputedStyle(document.querySelector('.gwrap')).color);
      });
      check(`${name}: the graph stays dark, with light words`, dark === 'rgb(241, 238, 246)', dark);
      await p.evaluate(() => dispatchEvent(new Event('hb:settings')));
      await p.locator('dialog[open]').waitFor();
      const bad = await faint(p);
      check(`${name}: Settings can be read too`, !bad.length, bad);
      await p.emulateMedia({ media: 'print' });
      check(
        `${name}: on paper the graph has no dark ground either`,
        (await p.evaluate(() => getComputedStyle(document.querySelector('.gwrap')).getPropertyValue('--ink').trim())) === '#fff',
      );
      check(`${name}: no errors in the light look`, !errs.length, errs);
      await c.close();
    }),
  ],
  e => check('no step breaks off', false, e.stack),
);
await br.close();
await close();
done();
