// What a passphrase keeps shut: locking the keys again, by hand and after some hours, and what Settings says about the relay.
import { serve, browser, context, open, checks, together } from './lib.mjs';
const { check, done } = checks('locks'),
  { base, close } = await serve(),
  br = await browser(),
  yes = p =>
    p.then(
      () => true,
      () => false,
    );
const key = p => p.evaluate(async () => (await import('./js/core/store.js')).secret.get('claude')),
  hours = (p, n) =>
    p.evaluate(n => {
      const now = Date.now.bind(Date);
      Date.now = () => now() + n * 36e5;
    }, n),
  look = p => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))),
  lockUp = p =>
    p.evaluate(async () => {
      const { secret, vault } = await import('./js/core/store.js');
      secret.set('claude', 'sk-ant-made-up', false);
      await vault.close('correct horse');
      dispatchEvent(new Event('hb:keys'));
    });
await together(
  [
    /* keys in two tabs: none of them throws away what the other one has stored */
    async () => {
      const c = await context(br, { kept: true }),
        [a, b] = [await open(c, base, '#/fusion'), await open(c, base, '#/fusion')],
        show = async p => (await p.click('#top button:text-is("Settings")'), p.waitForSelector('dialog[open] h3')),
        save = p => p.click('dialog button:text-is("Save")'),
        closed = p => yes(p.waitForSelector('dialog', { state: 'detached', timeout: 15000 })),
        pass = 'dialog input[autocomplete=new-password]',
        claude = 'dialog input[placeholder^="sk-ant"], dialog input[placeholder^=Locked]',
        relay = 'dialog input[inputmode=url]',
        all = p => p.evaluate(async () => (await import('./js/core/store.js')).secret.all()),
        inLock = p =>
          p.evaluate(async () => {
            const { unlock, get } = await import('./js/core/store.js');
            return unlock(get('vault'), 'correct horse');
          }),
        unlock = async p => {
          await p.fill('dialog input[autocomplete=current-password]', 'correct horse');
          await p.click('dialog button:text-is("Unlock")');
          return yes(p.waitForSelector('dialog :text("Your keys are open now")', { timeout: 15000 }));
        },
        shodan = p => p.locator('dialog label', { hasText: 'Shodan key' }).locator('input');
      for (const { p } of [a, b]) await p.waitForSelector('#view .panel');
      // a key is typed in one tab while the other one makes the first lock
      await show(a.p);
      await a.p.fill(claude, 'sk-ant-first');
      await show(b.p);
      await shodan(b.p).fill('second');
      await b.p.selectOption('dialog select[aria-label^=Where]', 'pass');
      await b.p.fill(pass, 'correct horse');
      await save(b.p);
      check('the other tab makes the first lock', await closed(b.p));
      await a.p.fill(relay, 'https://relay.example');
      await save(a.p);
      const asks = await yes(a.p.waitForSelector('dialog button:text-is("Unlock")', { timeout: 15000 }));
      check('a key that was typed meanwhile is not dropped: the passphrase is asked', asks && (await a.p.locator(claude).first().inputValue()) === 'sk-ant-first'); // prettier-ignore
      check('unlocking shows the key of the other tab', (await unlock(a.p)) && (await shodan(a.p).inputValue()) === 'second');
      check(
        'and what was typed before stays, the address of the relay too',
        (await a.p.locator(claude).first().inputValue()) === 'sk-ant-first' &&
          (await a.p.inputValue(relay)) === 'https://relay.example',
      );
      await a.p.fill(pass, 'correct horse');
      await save(a.p);
      check('it can be saved then', await closed(a.p));
      const first = await inLock(a.p);
      check('and the lock holds both', first?.claude === 'sk-ant-first' && first.shodan === 'second', first);
      // the second tab still has the older keys open, and wants to change one of them
      await show(b.p);
      check('keys that another tab has changed have to be unlocked anew', (await shodan(b.p).inputValue()) === '' && (await unlock(b.p))); // prettier-ignore
      check('then they are the newest', (await b.p.locator(claude).first().inputValue()) === 'sk-ant-first', await all(b.p));
      await shodan(b.p).fill('');
      await b.p.fill(pass, 'correct horse');
      await save(b.p);
      await closed(b.p);
      const second = await inLock(b.p);
      check('a key can be taken out', second?.claude === 'sk-ant-first' && !second.shodan, second);
      await show(a.p);
      await unlock(a.p);
      check('and does not come back from the other tab', (await shodan(a.p).inputValue()) === '', await all(a.p));
      await save(a.p);
      await closed(a.p);
      check('the address of the relay is still there', (await a.p.evaluate(() => localStorage['hb.relay'])) === '"https://relay.example"'); // prettier-ignore
      // a tab has a key for itself only, and another one has made a lock in the meantime
      await b.p.evaluate(async () => {
        const { secret, vault } = await import('./js/core/store.js');
        vault.clear();
        secret.set('shodan', 'for this tab', false);
      });
      await a.p.waitForFunction(async () => !(await import('./js/core/store.js')).secret.get('claude'));
      await a.p.evaluate(async () => {
        const { secret, vault } = await import('./js/core/store.js');
        secret.set('claude', 'sk-ant-locked', false);
        await vault.close('correct horse');
      });
      await show(b.p);
      check('the lock of the other tab opens beside a key of this tab', (await unlock(b.p)) && (await shodan(b.p).inputValue()) === 'for this tab'); // prettier-ignore
      await b.p.click('dialog button:text-is("Lock the keys now")');
      check('a key that is not in the lock is not thrown away with the others', (await all(b.p)).shodan === 'for this tab' && /not in the lock/.test(await b.p.innerText('#toasts')), await b.p.innerText('#toasts')); // prettier-ignore
      await save(b.p);
      check('nor called saved', /does not hold/.test(await b.p.innerText('#toasts')) && (await b.p.locator('dialog').isVisible()), await b.p.innerText('#toasts')); // prettier-ignore
      await b.p.fill(pass, 'correct horse');
      await save(b.p);
      await closed(b.p);
      const third = await inLock(b.p);
      check('the passphrase puts it into the lock', third?.claude === 'sk-ant-locked' && third.shodan === 'for this tab', third);
      // all keys are removed in one tab: the other one has them open
      await a.p.evaluate(async () => (await import('./js/core/store.js')).vault.open('correct horse'));
      check('both tabs have the keys open', Object.keys(await all(a.p)).length === 2, await all(a.p));
      await show(b.p);
      await b.p.click('dialog button:text-is("Remove all keys")');
      check('removed keys are gone from the other tab too', await yes(a.p.waitForFunction(async () => !Object.keys((await import('./js/core/store.js')).secret.all()).length, null, { timeout: 15000 })), await all(a.p)); // prettier-ignore
      await b.p.keyboard.press('Escape');
      await closed(b.p);
      check('no errors with two tabs', !a.errs.length && !b.errs.length, [a.errs, b.errs]);
      /* without a lock */
      const kept = (p, k) => p.evaluate(k => localStorage['hb.key.' + k], k),
        relKey = p => p.locator('dialog label', { hasText: 'Relay password' }).locator('input');
      await show(a.p);
      await a.p.fill(claude, 'sk-ant-open');
      await a.p.selectOption('dialog select[aria-label^=Where]', 'open');
      await save(a.p);
      await closed(a.p);
      await show(a.p);
      await show(b.p);
      check(
        'a key kept without a lock is there in the other tab',
        (await b.p.locator(claude).first().inputValue()) === 'sk-ant-open',
      );
      await shodan(b.p).fill('of the second tab');
      await save(b.p);
      await closed(b.p);
      check('a window that is open shows what another tab stores', await yes(a.p.waitForFunction(() => [...document.querySelectorAll('dialog input')].some(i => i.value === 'of the second tab'), null, { timeout: 15000 }))); // prettier-ignore
      await relKey(a.p).fill('word');
      await save(a.p);
      await closed(a.p);
      check('saving one key leaves the one of the other tab', (await kept(a.p, 'shodan')) === 'of the second tab' && (await kept(a.p, 'relay')) === 'word' && (await kept(a.p, 'claude')) === 'sk-ant-open', await all(a.p)); // prettier-ignore
      await show(a.p);
      await show(b.p);
      await b.p.click('dialog button:text-is("Remove all keys")');
      await a.p.fill(relay, 'https://other.example');
      await save(a.p);
      await closed(a.p);
      check('and a removed one does not come back', !Object.keys(await all(a.p)).length && !Object.keys(await all(b.p)).length, await all(a.p)); // prettier-ignore
      await b.p.fill(claude, 'sk-ant-mine');
      await a.p.evaluate(async () => (await import('./js/core/store.js')).secret.set('shodan', 'open', true));
      await save(b.p);
      await closed(b.p);
      check('nobody keeps a key openly because another tab does so', !(await kept(b.p, 'claude')) && (await all(b.p)).claude === 'sk-ant-mine' && (await kept(b.p, 'shodan')) === 'open', await all(b.p)); // prettier-ignore
      // a browser that takes nothing for the tab: no empty lock, and no word of another tab
      await b.p.evaluate(async () => {
        (await import('./js/core/store.js')).vault.clear();
        const real = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (this === sessionStorage && /key\./.test(k)) throw new DOMException('full', 'QuotaExceededError');
          return real.call(this, k, v);
        };
      });
      await show(b.p);
      await b.p.fill(claude, 'sk-ant-refused');
      await b.p.selectOption('dialog select[aria-label^=Where]', 'pass');
      await b.p.fill(pass, 'correct horse');
      await save(b.p);
      await b.p.waitForSelector('#toasts :text("refused to store")');
      check('a browser that refuses the keys does not get an empty lock', !(await b.p.evaluate(() => localStorage['hb.vault'])) && (await b.p.locator('dialog').isVisible())); // prettier-ignore
      await c.close();
    },
    /* a key that one tab has for itself is not lost with the lock of another one */
    async () => {
      const c = await context(br, { kept: true }),
        a = await open(c, base, '#/fusion'),
        b = await open(c, base, '#/fusion'),
        S = (p, f, x) => p.evaluate(`import('./js/core/store.js').then(S => (${f})(S, ${JSON.stringify(x)}))`),
        all = p => S(p, 'S => S.secret.all()'),
        set = (p, k, v, keep = false) => S(p, '(S, x) => S.secret.set(...x)', [k, v, keep]),
        lacks = p => S(p, 'S => S.vault.lacks()'),
        is = async (p, want) =>
          JSON.stringify(Object.entries(await all(p)).sort()) === JSON.stringify(Object.entries(want).sort()),
        soon = async (p, want) => {
          for (let i = 0; i < 60 && !(await is(p, want)); i++) await p.waitForTimeout(100);
          return is(p, want);
        },
        said = p => p.innerText('#toasts'),
        words = 'correct horse',
        /* The first tab locks its keys. Safari tells the other tab of what is stored a moment later, so that is waited for. */
        close = async (keys = 'S.secret.all()') => {
          const made = await S(a.p, `S => S.vault.close('${words}', ${keys})`),
            iv = p => S(p, 'S => S.get("vault")?.iv');
          for (let i = 0; i < 60 && (await iv(a.p)) !== (await iv(b.p)); i++) await b.p.waitForTimeout(100);
          return made;
        },
        start = async (own = {}, first = { claude: 'sk-ant-lock' }) => {
          await S(a.p, 'S => S.vault.clear()');
          // the other tab has heard of it, also when it had no keys: what it gets before that would go with the old ones
          const at = await S(a.p, 'S => S.get("keysgone").at');
          await b.p.waitForFunction(at => +sessionStorage.getItem('hb.gone') >= at, at);
          await soon(b.p, {});
          for (const [k, v] of Object.entries(own)) await set(b.p, k, v);
          for (const [k, v] of Object.entries(first)) await set(a.p, k, v);
          return close();
        };
      for (const { p } of [a, b]) await p.waitForSelector('#view .panel');
      await start({ shodan: 'own' });
      check('the lock opens beside a key of this tab', (await S(b.p, `S => S.vault.open('${words}')`)) && (await is(b.p, { claude: 'sk-ant-lock', shodan: 'own' })) && (await lacks(b.p)), await all(b.p)); // prettier-ignore
      await S(a.p, 'S => (S.secret.put(S.secret.all(), true), S.vault.drop())');
      await b.p.waitForFunction(() => !sessionStorage['hb.key.claude']);
      check('when the lock goes, a key of this tab stays', (await b.p.evaluate(() => sessionStorage['hb.key.shodan'])) === 'own' && (await is(b.p, { claude: 'sk-ant-lock', shodan: 'own' })), await all(b.p)); // prettier-ignore
      await start({ shodan: 'own' });
      await S(a.p, 'S => S.vault.shut()');
      await b.p.waitForTimeout(700);
      check('locking in another tab leaves a key that has nothing to do with it, and says nothing', (await is(b.p, { shodan: 'own' })) && !/locked/.test(await said(b.p)), [await all(b.p), await said(b.p)]); // prettier-ignore
      await S(a.p, `S => S.vault.open('${words}')`);
      await S(b.p, `S => S.vault.open('${words}')`);
      await S(a.p, 'S => S.vault.shut()');
      check('of a tab that has both, only the one of the lock goes', (await soon(b.p, { shodan: 'own' })) && (await yes(b.p.waitForSelector('#toasts :text("locked in another tab")'))), await all(b.p)); // prettier-ignore
      // the lock is changed in the first tab, and opened anew in the second one
      await S(a.p, `S => S.vault.open('${words}')`);
      await S(b.p, `S => S.vault.open('${words}')`);
      await close(`{ ...S.secret.all(), relay: 'word' }`);
      await S(b.p, `S => S.vault.open('${words}')`);
      check('a lock that was changed meanwhile opens beside it too', await is(b.p, { claude: 'sk-ant-lock', relay: 'word', shodan: 'own' }), await all(b.p)); // prettier-ignore
      // two keys of one name
      await start({ claude: 'sk-ant-own' });
      await S(b.p, `S => S.vault.open('${words}')`);
      check('of two keys of one name, the one of this tab stays', (await is(b.p, { claude: 'sk-ant-own' })) && (await lacks(b.p)), await all(b.p)); // prettier-ignore
      await S(b.p, `S => S.vault.shut()`);
      check('and is still there when the lock shuts', await is(b.p, { claude: 'sk-ant-own' }), await all(b.p));
      for (const [which, want] of [
        ['The one of this tab', 'sk-ant-own'],
        ['The one in the lock', 'sk-ant-lock'],
      ]) {
        // prettier-ignore
        await b.p.click('#top button:text-is("Settings")');
        await b.p.locator('dialog form input[type=password]').first().fill(words);
        await b.p.click('dialog button:text-is("Unlock")');
        await b.p.click(`dialog button:text-is("${which}")`);
        await b.p.waitForSelector('#toasts :text("Keys unlocked")');
        check(`the reader says which one to use: ${which}`, await is(b.p, { claude: want }), await all(b.p));
        await b.p.keyboard.press('Escape');
        await b.p.waitForFunction(() => !document.querySelector('dialog'));
        await S(b.p, 'S => S.vault.shut()');
      }
      // a tab from before it was written down which keys are in the lock, and one of them is not
      const older = async () => {
        await start({ shodan: 'own' });
        await S(b.p, `S => S.vault.open('${words}')`);
        await b.p.evaluate(() => (sessionStorage.removeItem('hb.keysof'), sessionStorage.setItem('hb.keymore', 1)));
      };
      await older();
      check('a tab from before the update still knows that a key is not in the lock', await lacks(b.p));
      await S(a.p, 'S => S.vault.drop()');
      await b.p.waitForTimeout(500);
      check('and keeps it when the lock goes', (await all(b.p)).shodan === 'own', await all(b.p));
      await older();
      await S(b.p, `S => S.vault.close('${words}')`);
      check('locked anew, it is in the lock', !(await lacks(b.p)) && (await S(b.p, `S => S.unlock(S.get('vault'), '${words}')`)).shodan === 'own'); // prettier-ignore
      // another tab acts while the lock is being made or opened. f: what it does
      const meanwhile = async (p, job, f) => {
        await p.evaluate(() => {
          const real = (SubtleCrypto.prototype.real ||= SubtleCrypto.prototype.deriveKey);
          const wait = new Promise(r => (window.free = r));
          window.held = 0;
          SubtleCrypto.prototype.deriveKey = async function (...a) {
            window.held++;
            await wait;
            return real.apply(this, a);
          };
        });
        const going = S(p, job).catch(e => String(e));
        await p.waitForFunction(() => window.held);
        await f();
        await p.waitForTimeout(500);
        await p.evaluate(() => {
          SubtleCrypto.prototype.deriveKey = SubtleCrypto.prototype.real;
          window.free();
        });
        return going;
      };
      await start({}, { claude: 'sk-ant-lock' });
      await S(b.p, `S => S.vault.open('${words}')`);
      await meanwhile(a.p, `S => S.vault.close('${words}', { ...S.secret.all(), shodan: 'two' })`, () => S(b.p, 'S => S.vault.shut()')); // prettier-ignore
      check('a tab that made the lock has all its keys, also when another one locked them meanwhile', await is(a.p, { claude: 'sk-ant-lock', shodan: 'two' }), await all(a.p)); // prettier-ignore
      await S(a.p, 'S => S.vault.clear()');
      await soon(b.p, {});
      await set(a.p, 'claude', 'sk-ant-open', true);
      await meanwhile(a.p, `S => S.vault.close('${words}')`, () => set(b.p, 'shodan', 'since', true));
      // (Safari tells another tab a moment later what was taken out of the storage)
      await b.p.waitForFunction(() => !localStorage['hb.key.claude'], null, { timeout: 5000 }).catch(() => {});
      check('what another tab keeps openly since is not taken away', (await all(b.p)).shodan === 'since' && !(await b.p.evaluate(() => localStorage['hb.key.claude'])), await all(b.p)); // prettier-ignore
      // another tab changes the lock while this one opens it
      await start({});
      await meanwhile(b.p, `S => S.vault.open('${words}')`, () => close(`{ claude: 'sk-ant-lock', relay: 'new' }`));
      check('a lock that changes while it is opened opens with what is in it now', await is(b.p, { claude: 'sk-ant-lock', relay: 'new' }), await all(b.p)); // prettier-ignore
      await start({});
      const told = await meanwhile(b.p, `S => S.vault.open('${words}')`, () => S(a.p, 'S => S.vault.clear()'));
      check('keys that were removed meanwhile do not come back', (await is(b.p, {})) && /taken the lock away/.test(told), [told, await all(b.p)]); // prettier-ignore
      // one key for this tab, and another one of that name that is kept openly
      for (const [answer, left] of [
        ['Keep it', 'sk-ant-kept'],
        ['Remove it too', undefined],
      ]) {
        await S(a.p, 'S => S.vault.clear()');
        await set(a.p, 'claude', 'sk-ant-mine');
        await a.p.evaluate(() => localStorage.setItem('hb.key.claude', 'sk-ant-kept'));
        await a.p.click('#top button:text-is("Settings")');
        await a.p.locator('dialog input[placeholder^="sk-ant"]').fill('');
        await a.p.click('dialog button:text-is("Save")');
        await a.p.click(`dialog button:text-is("${answer}")`);
        await a.p.waitForFunction(() => !document.querySelector('dialog'));
        check(`a key that the box does not show goes only when the reader says so: ${answer}`, (await a.p.evaluate(() => localStorage['hb.key.claude'])) === left && !(await a.p.evaluate(() => sessionStorage['hb.key.claude'])), await all(a.p)); // prettier-ignore
      }
      // only one key can be kept openly, and whoever saves is told that the other one goes
      for (const [answer, left] of [
        ['The one of this tab', 'sk-ant-mine'],
        ['The other one', 'sk-ant-kept'],
      ]) {
        await S(a.p, 'S => S.vault.clear()');
        await set(a.p, 'claude', 'sk-ant-mine');
        await a.p.evaluate(() => localStorage.setItem('hb.key.claude', 'sk-ant-kept'));
        await a.p.click('#top button:text-is("Settings")');
        await a.p.locator('dialog select:has(option[value="open"])').selectOption('open');
        await a.p.click('dialog button:text-is("Save")');
        const said = await a.p.locator('dialog p:has-text("there is room for one")').innerText();
        await a.p.click(`dialog button:text-is("${answer}")`);
        await a.p.waitForFunction(() => !document.querySelector('dialog'));
        check(`of two keys one is kept openly, and the reader says which: ${answer}`, (await a.p.evaluate(() => localStorage['hb.key.claude'])) === left && /yours is gone when you close this tab/.test(said), [said, await all(a.p)]); // prettier-ignore
      }
      // whoever empties the box has no key of this tab to choose, and closing a question is no answer to it
      await S(a.p, 'S => S.vault.clear()');
      await set(a.p, 'claude', 'sk-ant-mine');
      await a.p.evaluate(() => localStorage.setItem('hb.key.claude', 'sk-ant-kept'));
      await a.p.click('#top button:text-is("Settings")');
      await a.p.locator('dialog input[placeholder^="sk-ant"]').fill('');
      await a.p.locator('dialog select:has(option[value="open"])').selectOption('open');
      await a.p.click('dialog button:text-is("Save")');
      await a.p.waitForSelector('dialog button:text-is("Keep it")');
      check(
        'a box that was emptied is not asked about as a key',
        !(await a.p.locator('dialog button:text-is("The one of this tab")').count()),
      );
      const both = () => a.p.evaluate(() => [localStorage['hb.key.claude'], sessionStorage['hb.key.claude']]);
      await a.p.keyboard.press('Escape');
      await a.p.waitForFunction(() => document.querySelectorAll('dialog').length === 1);
      await a.p.waitForTimeout(300);
      check('a question that is closed without an answer changes nothing, and Settings stays open', (await both()).join() === 'sk-ant-kept,sk-ant-mine' && (await a.p.locator('dialog button:text-is("Save")').isVisible()), await both()); // prettier-ignore
      await a.p.keyboard.press('Escape');
      await a.p.waitForFunction(() => !document.querySelector('dialog'));
      // the same when the keys are locked: what was kept openly is still there after the lock has been opened again
      await S(a.p, 'S => S.vault.clear()');
      await set(a.p, 'claude', 'sk-ant-mine');
      await a.p.evaluate(() => localStorage.setItem('hb.key.claude', 'sk-ant-kept'));
      await S(a.p, `S => S.vault.close('${words}', S.secret.all(), { spare: ['claude'] })`);
      await S(a.p, 'S => S.vault.shut()');
      check('a key that was kept openly stays when the lock is opened', (await S(a.p, `S => S.vault.open('${words}')`)) && (await is(a.p, { claude: 'sk-ant-mine' })) && (await a.p.evaluate(() => localStorage['hb.key.claude'])) === 'sk-ant-kept', await all(a.p)); // prettier-ignore
      // Enter pressed twice while the passphrase is worked out: one question, not two, and it says what becomes of the other key
      await S(a.p, 'S => S.vault.shut()');
      await a.p.evaluate(() => localStorage.removeItem('hb.key.claude'));
      await set(a.p, 'claude', 'sk-ant-own');
      await a.p.click('#top button:text-is("Settings")');
      await a.p.locator('dialog form input[type=password]').first().fill(words);
      await a.p.evaluate(() => {
        const f = document.querySelector('dialog form');
        f.requestSubmit();
        f.requestSubmit();
      });
      await a.p.waitForSelector('dialog button:text-is("The one of this tab")');
      await a.p.waitForTimeout(1500); // the second one would be there by then
      check('Enter pressed twice asks once, and the question says what happens to the other key', (await a.p.locator('dialog button:text-is("The one of this tab")').count()) === 1 && /takes the place of the one in the lock/.test(await a.p.innerText('dialog:last-of-type')), await a.p.innerText('dialog:last-of-type')); // prettier-ignore
      await a.p.click('dialog button:text-is("The one in the lock")');
      await a.p.waitForSelector('#toasts :text("Keys unlocked")');
      await a.p.keyboard.press('Escape');
      await a.p.waitForFunction(() => !document.querySelector('dialog'));
      // a browser that is full
      const full = (p, where) =>
          p.evaluate(where => {
            const real = (Storage.prototype.real ||= Storage.prototype.setItem);
            Storage.prototype.setItem = function (k, v) {
              if (where && this === window[where] && /key\.|vault/.test(k)) throw new DOMException('full', 'QuotaExceededError');
              return real.call(this, k, v);
            };
          }, where),
        lies = p => p.evaluate(() => Object.fromEntries([localStorage, sessionStorage].flatMap((s, i) => Object.keys(s).filter(k => /key\.|vault/.test(k)).map(k => [`${i} ${k}`, s[k]])))); // prettier-ignore
      for (const [name, where, prepare, what] of [
        ['a lock becomes openly kept', 'localStorage', () => start({}, { claude: 'sk-ant-lock', shodan: 'two' }), 'open'],
        [
          'a lock becomes this tab only, in a tab that takes nothing',
          'sessionStorage',
          () => start({}, { claude: 'sk-ant-lock' }),
          'tab',
        ],
        [
          'openly kept becomes locked',
          'sessionStorage',
          async () => (await start({}, {}), await set(a.p, 'claude', 'sk-ant-open', true)),
          'pass',
        ],
        [
          'openly kept becomes locked, without room for the lock',
          'localStorage',
          async () => (await start({}, {}), await set(a.p, 'claude', 'sk-ant-open', true)),
          'pass',
        ],
      ]) {
        // prettier-ignore
        await full(a.p);
        await prepare();
        const was = await lies(a.p),
          has = await all(a.p);
        await a.p.click('#top button:text-is("Settings")');
        await a.p.selectOption('dialog select[aria-label^=Where]', what);
        // a browser that takes nothing does not take the same thing again either
        if (what === 'tab') await a.p.locator('dialog input[placeholder^="sk-ant"]').fill('sk-ant-newer');
        if (what === 'pass') await a.p.locator('dialog input[autocomplete=new-password]').first().fill(words);
        await full(a.p, where);
        await a.p.click('dialog button:text-is("Save")');
        const told = await yes(a.p.waitForSelector('#toasts :text("refused to store")'));
        check(`when the browser refuses, nothing is lost: ${name}`, told && JSON.stringify(await lies(a.p)) === JSON.stringify(was) && (await is(a.p, has)), [told, await said(a.p), was, await lies(a.p), has, await all(a.p)]); // prettier-ignore
        await full(a.p);
        await a.p.keyboard.press('Escape');
        await a.p.waitForFunction(() => !document.querySelector('dialog'));
        await a.p.locator('#toasts .bad').click({ timeout: 3000 }); // gone, so that the next one is a new one
      }
      check('no errors with keys of two tabs', !a.errs.length && !b.errs.length, [a.errs, b.errs]);
      await c.close();
    },
    /* the keys */
    async () => {
      const c = await context(br, { kept: true }),
        { p, errs } = await open(c, base, '#/fusion');
      await p.waitForSelector('#view .panel');
      await lockUp(p);
      const { p: q } = await open(c, base, '#/fusion');
      await q.waitForSelector('#view .panel');
      check('another tab starts with locked keys', !(await key(q)));
      await q.evaluate(async () => {
        await (await import('./js/core/store.js')).vault.open('correct horse');
        dispatchEvent(new Event('hb:keys'));
      });
      await p.reload();
      await p.waitForSelector('#view .panel');
      check('an open key outlasts a reload', (await key(p)) === 'sk-ant-made-up');
      await p.click('#top button:text-is("Settings")');
      await p.click('dialog button:text-is("Lock the keys now")');
      check(
        'it can be locked at once',
        !(await key(p)) && !(await p.evaluate(() => JSON.stringify(sessionStorage))).includes('made-up'),
      );
      check(
        'and every other tab forgets it too',
        await yes(q.waitForFunction(async () => !(await import('./js/core/store.js')).secret.get('claude'))),
      );
      await p.click('#top button:text-is("Settings")');
      check('Settings then asks for the passphrase', await yes(p.waitForSelector('dialog button:text-is("Unlock")')));
      await p.fill('dialog input[autocomplete=current-password]', 'correct horse');
      await p.click('dialog button:text-is("Unlock")');
      await p.waitForFunction(() => document.querySelector('dialog input[type=password]')?.value === 'sk-ant-made-up');
      await p.click('dialog button:text-is("Close")');
      /* hours */
      await hours(p, 3.9);
      await look(p);
      check('for some hours it stays open', (await key(p)) === 'sk-ant-made-up');
      await hours(p, 0.2);
      await p.mouse.click(5, 400); // the first touch after the break must not keep it open
      check('after four hours without a touch it is locked', !(await key(p)));
      check('and says so', await yes(p.waitForSelector('#toasts :text("after 4 hours")')));
      // a tab that was asleep, and opens again
      check('the passphrase opens them again', await p.evaluate(async () => (await import('./js/core/store.js')).vault.open('correct horse'))); // prettier-ignore
      await p.evaluate(() => sessionStorage.setItem('hb.used', Date.now() - 5 * 36e5));
      await p.reload();
      await p.waitForSelector('#view .panel');
      check('also when the tab was asleep meanwhile', !(await key(p)));
      check('locks without errors', !errs.length, errs);
    },
    /* the relay */
    async () => {
      const says = { a: '{"ok":true,"password":false}', b: '{"ok":true,"password":true}', c: '{"ok":true}' },
        c = await context(br, {
          answers: {
            'relay-a.example': says.a,
            'relay-b.example': says.b,
            'relay-c.example': says.c,
            'relay-d.example': '<p>hello</p>',
            'relay-e.example': {
              status: 401,
              contentType: 'text/plain',
              headers: { 'X-Relay': 'refused', 'Access-Control-Expose-Headers': 'X-Relay' },
              body: 'the relay password is missing or wrong. Enter it in Settings.',
            },
          },
        }),
        { p, errs } = await open(c, base, '#/fusion');
      await p.waitForSelector('#view .panel');
      await p.click('#top button:text-is("Settings")');
      for (const [id, words] of [
        ['a', /The relay works\.[^]*It has no password/],
        ['b', /The relay works, and only with its password/],
        ['c', /The relay works\.[^]*cannot say whether it has a password/],
        ['d', /it is not this relay/],
        ['e', /password is missing or wrong/],
      ]) {
        await p.fill('dialog input[inputmode=url]', `https://relay-${id}.example`);
        await p.click('dialog button:text-is("Test the relay")');
        check(
          `testing the relay says what is there (${id})`,
          await yes(p.waitForFunction(t => new RegExp(t).test(document.querySelector('dialog').innerText), words.source)),
        );
      }
      const text = await p.innerText('dialog');
      check('a key of its own with a limit is advised', /key only for Highbrow[^.]*monthly limit/.test(text));
      await p.selectOption('dialog select[aria-label="Where to keep the keys"]', 'pass');
      const all = await p.innerText('dialog');
      check(
        'Settings says that cases lie open, and that this passphrase locks the keys only',
        /This passphrase locks the keys only\. Cases and evidence have a lock of their own/.test(all) &&
          /Cases, evidence and settings lie open in this browser\.[^]*So could any other page on localhost/.test(all),
        all.slice(-1500),
      );
      check('relay without errors', !errs.length, errs);
    },
  ],
  e => check('no step breaks off', false, e.stack),
);
await br.close();
close();
done();
