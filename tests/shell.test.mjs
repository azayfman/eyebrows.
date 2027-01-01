// The frame around every screen: menu, addresses, settings, keys, focus, printing.
import { serve, browser, context, open, checks, phone, chromium } from './lib.mjs';
const { check, done } = checks('shell'),
  { base, close } = await serve(),
  br = await browser({ maps: true });
const seen = (p, name) =>
  p.evaluate(n => {
    const a = [...document.querySelectorAll('.nav.areas a')].find(x => x.textContent === n),
      b = a?.getBoundingClientRect();
    // Firefox works with fractions of a pixel: a menu as wide as the window may end 0.02 beyond it
    if (!b?.width || b.left < -1 || b.right > innerWidth + 1) return b ? [b.left, b.right] : 'missing';
    return a.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
  }, name);

await Promise.all([
  /* the four parts can always be reached */
  (async () => {
    for (const [w, h, touch] of [
      [360, 740, 1],
      [390, 844, 1],
      [820, 1180, 1],
      [844, 390, 1],
      [932, 430, 1],
      [1000, 700, 0],
      [1180, 820, 0],
      [1440, 900, 0],
      [2560, 1440, 0],
    ]) {
      const c = await context(br, { viewport: { width: w, height: h }, isMobile: !!touch, hasTouch: !!touch }),
        { p } = await open(c, base, '#/fusion');
      await p.waitForSelector('#view .panel', { timeout: 20000 });
      const l = await Promise.all(['Cameras', 'Astro', 'Investigate', 'Fusion Center'].map(n => seen(p, n)));
      check(
        `menu at ${w} by ${h}: all parts visible`,
        l.every(x => x === true),
        l,
      );
      check(`menu at ${w} by ${h}: fits`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await c.close();
    }
  })(),
  /* addresses */
  (async () => {
    const c = await context(br);
    // a slow machine may draw the map only after the message has gone again, so the page keeps what was said
    await c.addInitScript(() => {
      window.said = '';
      new MutationObserver(() => {
        const t = document.querySelector('#toasts')?.textContent;
        if (t && !window.said.includes(t)) window.said += t;
      }).observe(document, { childList: true, subtree: true });
    });
    for (const h of ['#/map/constructor', '#/nothing', '#/map/xyz']) {
      const { p, errs } = await open(c, base, h);
      await p.waitForSelector('.mapview', { timeout: 20000 });
      const slow = await p
          .waitForFunction(() => window.said.includes('no screen'), null, { timeout: 20000 })
          .then(() => '', String),
        title = await p.title(),
        said = await p.evaluate(() => window.said);
      check(`${h} shows the map and says so`, title === 'World · Highbrow' && said.includes('no screen at that address'), {
        title,
        said,
        slow,
      });
      check(`${h} without errors`, !errs.length, errs.join(' | '));
      await p.close();
    }
    const { p } = await open(c, base, '#/fusion');
    await p.waitForSelector('#view .panel');
    check(
      'the page has one main heading with the name of the screen',
      (await p.innerText('h1')) === 'Fusion Center' && (await p.locator('h1').count()) === 1,
    );
    check(
      'and it stands inside the main part of the page, where a screen reader looks for it',
      await p.evaluate(
        () => !!document.querySelector('main h1') && document.querySelector('main').contains(document.querySelector('#view')),
      ),
    );
    await p.click('.nav.areas a:text-is("Investigate")');
    await p.waitForSelector('textarea');
    check('focus moves to the new screen', (await p.evaluate(() => document.activeElement.id)) === 'view');
    await p.evaluate(() => document.activeElement.blur());
    await p.keyboard.press('Tab');
    await p.focus('#skip');
    await p.keyboard.press('Enter');
    check(
      'the skip link goes to the content',
      (await p.evaluate(() => document.activeElement.id + location.hash)) === 'view#/investigate',
    );
    await c.close();
  })(),
  /* a screen returns as far down as it was left; Back closes a window first; the last screen comes back */
  ...[null, phone].map(async size => {
    const c = await context(br, size || {}),
      { p, errs } = await open(c, base, '#/investigate/tools'),
      on = size ? 'phone' : 'computer',
      go = async (name, sel) => {
        await p.click(`.nav.areas a:text-is("${name}")`);
        await p.waitForSelector(sel, { timeout: 20000 });
      },
      top = () =>
        p.evaluate(() =>
          Math.max(...[...document.querySelectorAll('#view, #view *')].map(e => (e.clientHeight > 100 ? e.scrollTop : 0))),
        );
    await p.locator('#view .panel a[target] >> visible=true').first().waitFor({ timeout: 20000 });
    await p.evaluate(() => {
      for (const e of document.querySelectorAll('#view *'))
        if (/auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 300) e.scrollTop = 250;
    });
    check(`${on}: the list of tools can be scrolled`, (await top()) === 250, await top());
    await go('Fusion Center', '.work.fus .panel');
    await go('Investigate', '.caseid');
    await p.waitForTimeout(300);
    check(`${on}: a screen returns as far down as it was left`, (await top()) === 250, await top());
    // with little room the parts are in menus: one for each group, or one for all
    const part = async (group, name) => {
      const direct = p.locator(`.tabbar button:not([aria-haspopup]):has-text("${name}")`);
      if (await direct.count()) return direct.click();
      await p.locator(`.tabbar [data-key="${group}"], .tabbar [data-key=all]`).first().click();
      await p.click(`.menu button:has-text("${name}")`);
    };
    await part('People and companies', 'Companies');
    await p.waitForSelector('.tabbar :is([aria-current=page], [aria-selected=true]):has-text("Companies")');
    await p.waitForTimeout(500);
    await part('', 'Tools');
    await p.waitForTimeout(500);
    check(`${on}: so does a tab of Investigate`, (await top()) === 250, await top());
    await go('Fusion Center', '.work.fus .panel');
    await p.click('#view .tabs button:text-is("Sources")');
    await p.waitForSelector('text=Copies made on a schedule');
    check(`${on}: the address holds the tab of the Fusion Center`, p.url().endsWith('#/fusion/src'), p.url());
    await p.click('#top button:has-text("Settings")');
    await p.waitForSelector('dialog[open]');
    await p.goBack();
    await p.waitForSelector('dialog', { state: 'detached', timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(500);
    const now = await p.evaluate(() => [document.querySelectorAll('dialog').length, location.hash, document.title]);
    check(
      `${on}: Back closes an open window${chromium ? ' and leaves the screen alone' : ''}`,
      now[0] === 0 && (!chromium || now[1] === '#/fusion/src') && now[1].startsWith('#/fusion') === now[2].startsWith('Fusion'),
      now,
    );
    if (now[1] !== '#/fusion/src') await p.evaluate(() => (location.hash = '#/fusion/src'));
    await p.goBack();
    await p.waitForTimeout(400);
    check(`${on}: the next Back goes back`, !p.url().endsWith('#/fusion/src'), p.url());
    await p.evaluate(() => (location.hash = '#/fusion/src'));
    await p.waitForTimeout(400);
    const q = await c.newPage();
    await q.goto(base);
    await q.waitForSelector('text=Copies made on a schedule', { timeout: 20000 }).catch(() => {});
    check(`${on}: without an address it opens where one was last`, q.url().endsWith('#/fusion/src'), q.url());
    // a screen that never came up is not opened again by itself, nor is one from long ago
    for (const change of ['tried = true', 'at -= 9e7']) {
      await q.goto('about:blank');
      await p.evaluate(x => {
        const l = JSON.parse(localStorage['hb.last']);
        x === 'tried = true' ? (l.tried = true) : (l.at -= 9e7);
        localStorage['hb.last'] = JSON.stringify(l);
      }, change);
      await q.goto(base);
      await q.waitForFunction(() => window.highbrowStarted, null, { timeout: 20000 });
      check(`${on}: ${change}: it opens on the map`, (await q.title()) === 'World · Highbrow', await q.title());
    }
    check(`${on}: moving about without errors`, !errs.length, errs.join(' | '));
    await c.close();
  }),
  /* suggestions while typing send nothing out */
  (async () => {
    const asked = [],
      c = await context(br, { answers: { 'komoot.io': u => (asked.push(u), { features: [] }) } }),
      { p } = await open(c, base, '#/fusion');
    await p.waitForSelector('#view .panel');
    await p.fill('.goto input', 'Zürich');
    await p.waitForSelector('.sugg button:has-text("rich")', { timeout: 8000 }).catch(() => {});
    check(
      'suggestions find Zürich without asking outside',
      (await p.locator('.sugg button').count()) > 0 && !asked.length,
      asked,
    );
    check(
      'the box says to whom the words go when one presses Go',
      /photon\.komoot\.io.*nominatim\.openstreetmap\.org/.test(await p.getAttribute('.goto input', 'title')) &&
        /photon\.komoot\.io.*nominatim\.openstreetmap\.org/.test(await p.textContent('.sugg')),
      await p.textContent('.sugg'),
    );
    await p.focus('.goto input');
    await p.keyboard.press('ArrowDown');
    check('arrow keys reach the suggestions', await p.evaluate(() => !!document.activeElement.closest('.sugg')));
    await p.keyboard.press('Escape');
    check(
      'Escape closes them',
      await p.evaluate(() => document.querySelector('.sugg').hidden && document.activeElement.matches('.goto input')),
    );
    await p.fill('.goto input', 'Tokyo');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(900);
    check('pressing Go right after typing leaves no list open', await p.evaluate(() => document.querySelector('.sugg').hidden));
    await c.close();
  })(),
  /* settings and keys */
  (async () => {
    const models = [],
      c = await context(br, {
        answers: {
          'api.anthropic.com/v1/models': (u, q) => {
            models.push(u);
            return JSON.stringify(q.headers()).includes('sk-ant-test-1')
              ? { id: 'made-up', type: 'model' }
              : {
                  status: 401,
                  contentType: 'application/json',
                  body: '{"type":"error","error":{"type":"authentication_error","message":"no"}}',
                };
          },
        },
      }),
      { p, errs } = await open(c, base, '#/fusion');
    await p.waitForSelector('#view .panel');
    const settings = () => p.click('#top button:text-is("Settings")'),
      stored = () => p.evaluate(() => JSON.stringify({ ...localStorage })),
      get = k => p.evaluate(async k => (await import('./js/core/store.js')).secret.get(k), k),
      key = p.locator('dialog input[type=password]').first();
    await settings();
    await key.fill('hello this is not a key');
    await p.click('dialog button:text-is("Save")');
    check(
      'nonsense is not taken for a Claude key',
      !(await get('claude')) && (await p.locator('dialog').isVisible()) && (await p.innerText('#toasts')).includes('sk-ant-'),
      await p.innerText('#toasts'),
    );
    const test = async () => {
      await p.click('dialog button:text-is("Test the key") >> nth=0');
      await p.waitForFunction(() =>
        /works|not accept|not a Claude|reached/.test(
          document.querySelector('dialog').innerText.match(/Test the key([^]*?)Relay/)[1],
        ),
      );
      return p.evaluate(() =>
        document
          .querySelector('dialog')
          .innerText.match(/Test the key([^]*?)Relay/)[1]
          .trim(),
      );
    };
    check('the test says so too, without asking anybody', /not a Claude key/.test(await test()) && !models.length);
    await key.fill('sk-ant-wrong');
    check('a key that is refused is told', /did not accept/.test(await test()), await test());
    await key.fill('sk-ant-test-1');
    check('a key that works is told', /The key works/.test(await test()), await test());
    check('and nothing was stored by that', !(await get('claude')));
    await p.fill('dialog input[inputmode=url]', 'http://no.example');
    await p.click('dialog button:text-is("Save")');
    check('a wrong relay address stores nothing', !(await get('claude')) && (await p.locator('dialog').isVisible()));
    await p.fill('dialog input[inputmode=url]', '');
    await p.click('dialog button:text-is("Save")');
    check(
      'a key can be used, and is not kept unless asked',
      (await get('claude')) === 'sk-ant-test-1' && !(await stored()).includes('sk-ant-test-1'),
    );
    await settings();
    await p.selectOption('dialog select[aria-label^=Where]', 'pass');
    await p.fill('dialog input[autocomplete=new-password]', 'correct horse');
    await p.click('dialog button:text-is("Save")');
    await p.waitForSelector('dialog', { state: 'detached' });
    check(
      'a locked key is not readable in storage',
      (await stored()).includes('hb.vault') && !(await stored()).includes('sk-ant-test-1'),
    );
    await p.evaluate(() => sessionStorage.clear());
    await p.reload();
    await p.waitForSelector('#view .panel');
    check('a new visit starts locked', !(await get('claude')));
    await settings();
    const lock = (await stored()).match(/"hb.vault":"(?:[^"\\]|\\.)*"/)[0];
    check(
      'locked keys cannot be typed over',
      await p.evaluate(() =>
        [...document.querySelectorAll('dialog input[type=password]')].every(
          i => i.disabled || i.matches('[autocomplete=current-password]') || i.closest('label').hidden,
        ),
      ),
    );
    await p.fill('dialog input[inputmode=url]', 'https://relay.example');
    await p.click('dialog button:text-is("Save")');
    await p.waitForSelector('dialog', { state: 'detached' });
    check(
      'saving while the keys are locked keeps them, and stores the relay',
      (await stored()).includes(lock) && (await stored()).includes('relay.example'),
      await stored(),
    );
    check(
      'nothing can lock other keys over them',
      !(await p.evaluate(async () => (await import('./js/core/store.js')).vault.close('another one'))),
    );
    await settings();
    await p.fill('dialog input[inputmode=url]', '');
    await p.fill('dialog input[autocomplete=current-password]', 'wrong');
    await p.click('dialog button:text-is("Unlock")');
    await p.waitForSelector('#toasts :text("does not fit")');
    await p.fill('dialog input[autocomplete=current-password]', 'correct horse');
    await p.click('dialog button:text-is("Unlock")');
    await p.waitForFunction(() => document.querySelector('dialog input[type=password]')?.value === 'sk-ant-test-1');
    check('the passphrase unlocks it, and Settings opens again with it', (await get('claude')) === 'sk-ant-test-1');
    await p.selectOption('dialog select[aria-label^=Where]', 'open');
    check('keeping keys without a lock comes with a warning', (await p.innerText('dialog')).includes('could read keys'));
    await p.click('dialog button:text-is("Remove all keys")');
    check('all keys can be removed', !(await get('claude')) && !/vault|key\./.test(await stored()), await stored());
    // a browser that refuses to store anything
    await p.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('no', 'QuotaExceededError');
      };
    });
    await key.fill('sk-ant-test-2');
    await p.click('dialog button:text-is("Save")');
    check(
      'a refused save is not called saved',
      (await p.innerText('#toasts')).includes('refused to store') && (await p.locator('dialog').isVisible()),
    );
    check('settings without errors', !errs.length, errs.join(' | '));
    await c.close();
  })(),
  /* paper */
  (async () => {
    const c = await context(br),
      { p } = await open(c, base, '#/fusion');
    await p.waitForSelector('#view .panel');
    await p.waitForTimeout(800);
    await p.emulateMedia({ media: 'print' });
    const pale = await p.evaluate(() => {
      const lum = c => {
        const m = c.match(/[\d.]+/g).map(Number);
        return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
      };
      return [...document.querySelectorAll('#view *')]
        .filter(
          e =>
            e.offsetParent &&
            [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) &&
            lum(getComputedStyle(e).color) > 0.55,
        )
        .slice(0, 3)
        .map(e => e.className + ':' + e.textContent.slice(0, 30));
    });
    check('printed text is dark', !pale.length, pale);
    check('printing hides the menu', !(await p.isVisible('#top')));
    await c.close();
  })(),
  /* when the app cannot start */
  (async () => {
    const c = await context(br, phone);
    await c.route('**/js/main.js', r => r.abort());
    const p = await c.newPage();
    await p.goto(base);
    await p.waitForSelector('text=could not load', { timeout: 5000 }).catch(() => {});
    check('a missing script is explained', (await p.innerText('#view')).includes('could not load'));
    await c.close();
    const c2 = await context(br, phone);
    await c2.addInitScript(() => delete Object.hasOwn);
    await c2.route('**/js/main.js', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
    const q = await c2.newPage();
    await q.goto(base);
    check('an old browser is told so', (await q.innerText('#view')).includes('too old'));
    await c2.close();
  })(),
  /* the page rules stop code that does not belong to the site */
  (async () => {
    const c = await context(br, { answers: { 'evil.example': { contentType: 'text/javascript', body: 'window.pwned=2' } } }),
      { p } = await open(c, base, '#/fusion');
    const r = await p.evaluate(async () => {
      const a = document.createElement('script');
      a.textContent = 'window.pwned=1';
      document.body.append(a);
      const b = document.createElement('script');
      b.src = 'https://evil.example/x.js';
      document.body.append(b);
      await new Promise(r => setTimeout(r, 500));
      return window.pwned;
    });
    check('injected scripts do not run', r === undefined, r);
    await c.close();
  })(),
]);
await br.close();
close();
done();
