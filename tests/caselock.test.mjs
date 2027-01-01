// The lock on cases and evidence: what another page of the same address can read, who can open them again, and that nothing gets lost.
import { serve, browser, context, open, checks, together, phone, SLOW } from './lib.mjs';
const { check, done } = checks('caselock'),
  { base, close } = await serve(),
  br = await browser(),
  PASS = 'green kettle on a hill',
  yes = p =>
    p.then(
      () => true,
      () => false,
    );
/** A case with an item, a note and two files, the second one longer than a piece that is sealed at once. Gives what it looks like. */
const fill = p =>
  p.evaluate(async () => {
    const G = await import('./js/inv/model.js'),
      { keep } = await import('./js/inv/media.js');
    await G.start();
    await G.fresh();
    G.M.c.name = 'Secret kettle';
    G.M.c.objective = 'Who owns the kettle?';
    G.add('org', 'Kettle Ltd', { by: 'Register' }).note = 'hidden remark';
    G.changed();
    await G.flush();
    const long = new Uint8Array(4.5e6).map((_, i) => (i * 7 + (i >> 9)) % 251);
    await keep(new File(['the words of the kettle'], 'kettle.txt', { type: 'text/plain' }), undefined, 'my remark', true);
    await keep(new File([long], 'kettle.bin', { type: 'application/octet-stream' }), undefined, '', true);
    await G.flush();
    return G.M.c.id;
  });
/** The cases and files as the app sees them, with the fingerprint worked out anew from what is in them. */
const all = p =>
  p.evaluate(async () => {
    const { idb } = await import('./js/core/store.js'),
      { sha256 } = await import('./js/inv/evidence.js'),
      files = [];
    for (const f of await idb.all('files'))
      files.push([f.name, f.note, f.type, f.blob.type, f.size, f.blob.size, f.sha === (await sha256(f.blob)), f.case]);
    return {
      cases: (await idb.all('cases')).map(c => [c.id, c.name, c.objective, c.nodes.map(n => `${n.label}: ${n.note}`).join()]),
      files: files.sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    };
  });
/** Everything that any page of this address can read, as one text. */
const spy = async ctx => {
  const q = await ctx.newPage();
  await ctx.route(base + 'other-site/', r => r.fulfill({ contentType: 'text/html', body: '<title>another site</title>' }));
  await q.goto(base + 'other-site/');
  const t = await q.evaluate(async () => {
    const words = async v =>
      v instanceof Blob
        ? words(await v.arrayBuffer())
        : v instanceof ArrayBuffer || ArrayBuffer.isView(v)
          ? new TextDecoder('latin1').decode(v)
          : v && typeof v === 'object'
            ? (await Promise.all(Object.entries(v).map(async ([k, x]) => `${k}=${await words(x)}`))).join(' ')
            : String(v);
    const d = await new Promise(r => {
      const o = indexedDB.open('highbrow');
      o.onsuccess = () => r(o.result);
    });
    let out = JSON.stringify(localStorage);
    for (const s of d.objectStoreNames)
      out += await words(
        await new Promise(r => {
          const g = d.transaction(s).objectStore(s).getAll();
          g.onsuccess = () => r(g.result);
        }),
      );
    d.close();
    return out;
  });
  await q.close();
  return t;
};
const settings = async p => {
    await p.click('#top button:text-is("Settings")');
    await p.waitForSelector('dialog h3:text-is("A lock for your cases")');
  },
  asked = '.shutcases form.unlock',
  typeIt = async (p, t, where = asked) => {
    await p.fill(`${where} input[type=password]`, t);
    await p.click(`${where} button[type=submit]`);
  },
  lockOn = async p => {
    await settings(p);
    await p.fill('dialog label:has-text("Passphrase, at least 8") input', PASS);
    await p.fill('dialog label:has-text("The same once more") input', PASS);
    await p.click('dialog button:text-is("Lock my cases")');
    const code = (await p.textContent('dialog .sparecode', { timeout: 20000 * SLOW })).trim();
    await p.click('dialog button:text-is("I have it")');
    await p.click('dialog[aria-label=Settings] button:text-is("Close")');
    return code;
  },
  graph = p => p.waitForSelector('#view textarea', { timeout: 20000 * SLOW }),
  SECRET = /kettle|hidden remark|my remark/i;

await together(
  [
    /* on, in two tabs, and off */
    async () => {
      const c = await context(br, { kept: true }),
        { p, errs } = await open(c, base, '#/investigate/graph');
      await graph(p);
      const id = await fill(p),
        before = await all(p),
        openly = await spy(c);
      check(
        'without the lock another page of the same address reads a case, its notes and its files',
        ['Secret kettle', 'hidden remark', 'the words of the kettle'].every(w => openly.includes(w)),
      );
      await settings(p);
      check(
        'and Settings says so, and offers the lock',
        /lie open in this browser[^]*other page on localhost[^]*You can lock your cases below/.test(await p.innerText('dialog')),
      );
      await p.click('dialog button:text-is("Close")');
      const { p: q, errs: errs2 } = await open(c, base, '#/investigate/graph');
      await graph(q);
      const code = await lockOn(p);
      check('a spare code is shown', /^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/.test(code), code);
      const shut = await spy(c);
      check('with the lock nothing of it can be read from there', !SECRET.test(shut), shut.match(SECRET));
      check('not even the passphrase, the code or the key', !shut.includes(PASS) && !shut.includes(code));
      check(
        'nor can the key be found by it',
        await p.evaluate(s => !s.includes(sessionStorage.getItem('hb.casekey').split(' ')[1]), shut),
      );
      check('where it was put on everything goes on as before', JSON.stringify(await all(p)) === JSON.stringify(before), [
        before,
        await all(p),
      ]);
      check('a tab that had a case open asks for the passphrase', await yes(q.waitForSelector(asked, { timeout: 20000 * SLOW })));
      check('and shows nothing of it meanwhile', !SECRET.test(await q.innerText('body')), await q.innerText('#view'));
      await typeIt(q, 'green kettle on a hall');
      check('another passphrase does not open them', await yes(q.waitForSelector(`${asked} .err:text("does not fit")`)));
      await typeIt(q, PASS);
      await graph(q);
      check('the right one does', JSON.stringify(await all(q)) === JSON.stringify(before), await all(q));
      check(
        'with the case that was open',
        (await q.evaluate(async () => (await import('./js/inv/model.js')).M.c.id)) === id,
        await q.innerText('.caseid'),
      );
      // both tabs write into the same case
      const add = (p, t) =>
        p.evaluate(async t => {
          const G = await import('./js/inv/model.js');
          G.add('org', t, { by: 'You' });
          G.changed();
          return G.flush();
        }, t);
      const wrote = await Promise.all([add(p, 'From one tab'), add(q, 'From the other')]),
        names = p =>
          p.evaluate(async id => {
            const { idb } = await import('./js/core/store.js');
            return (await idb.get('cases', id)).nodes.map(n => n.label);
          }, id);
      await add(p, 'And once more');
      const both = await names(q);
      check(
        'two tabs that write at the same time lose nothing',
        wrote.every(Boolean) && ['Kettle Ltd', 'From one tab', 'From the other', 'And once more'].every(t => both.includes(t)),
        both,
      );
      check('and what they write is locked too', !/From one tab|And once more/.test(await spy(c)));
      // a page that is closed in the middle of a change
      await p.evaluate(async () => {
        const G = await import('./js/inv/model.js');
        G.add('org', 'Typed at the last moment', { by: 'You' });
        G.changed();
        dispatchEvent(new Event('pagehide'));
      });
      check(
        'a change that is not stored yet does not lie open either',
        !/last moment/.test(JSON.stringify(await p.evaluate(() => ({ ...localStorage })))),
      );
      await p.reload();
      await graph(p);
      check(
        'and is there after a reload, without a question',
        (await names(p)).includes('Typed at the last moment'),
        await names(p),
      );
      /* lock now, and the spare code */
      await p.evaluate(async () => {
        const { draft } = await import('./js/inv/drafts.js'),
          i = document.createElement('input');
        draft('x|note', { i });
        document.body.append(i);
        i.value = 'a half-written kettle '.repeat(9000); // long enough for several pieces
        i.dispatchEvent(new Event('input', { bubbles: true }));
        i.remove();
      });
      const inTab = p => p.evaluate(() => JSON.stringify({ ...sessionStorage }));
      check('half-written text is kept in this tab', /half-written kettle/.test(await inTab(p)));
      await settings(p);
      await p.click('dialog button:text-is("Lock my cases now")');
      check(
        '“Lock my cases now” shuts them here and in the other tab',
        (await yes(p.waitForSelector(asked, { timeout: 20000 * SLOW }))) &&
          (await yes(q.waitForSelector(asked, { timeout: 20000 * SLOW }))),
      );
      check(
        'no tab keeps the key',
        (await Promise.all([p, q].map(x => x.evaluate(() => sessionStorage.getItem('hb.casekey'))))).every(k => k === null),
      );
      check('and half-written text is locked too', !SECRET.test(await inTab(p)) && /drafts\.shut/.test(await inTab(p)));
      await typeIt(p, code.toLowerCase().replace(/-/g, ' '));
      await graph(p);
      check(
        'and comes back with the cases',
        (await inTab(p)).split('half-written kettle').length === 9001 &&
          !/\.shut/.test(await inTab(p)) &&
          (await p.evaluate(async () => (await import('./js/inv/drafts.js')).drafted('x|note'))),
      );
      check('the spare code opens them, however it is typed', (await names(p)).includes('Kettle Ltd'));
      await settings(p);
      await p.click('dialog button:text-is("Change the passphrase")');
      await p.fill('dialog label:has-text("New passphrase") input', 'another long one');
      await p.fill('dialog label:has-text("The same once more") input', 'another long one');
      await p.click('dialog button:text-is("Use this one")');
      await p.waitForSelector('#toasts :text("new passphrase opens")', { timeout: 20000 * SLOW });
      await typeIt(q, PASS);
      check(
        'after a change the old passphrase opens nothing',
        await yes(q.waitForSelector(`${asked} .err:text("does not fit")`)),
      );
      await typeIt(q, 'another long one');
      await graph(q);
      /* off again, while the other tab goes on writing */
      await q.evaluate(() => {
        window.WROTE = (async () => {
          const { idb } = await import('./js/core/store.js');
          let n = 0;
          for (; !window.ENOUGH; n++) {
            await idb.put('cases', { id: `busy-${n}`, name: 'Busy', nodes: [], edges: [], rev: 1 });
            await idb.change('cases', 'busy-0', c => ({ ...c, rev: n + 1, name: `Busy ${n}` }));
          }
          return n;
        })();
      });
      await q.waitForTimeout(150);
      p.once('dialog', d => d.accept());
      await p.click('dialog button:text-is("Take the lock off")');
      await p.waitForSelector('dialog button:text-is("Lock my cases")', { timeout: 20000 * SLOW });
      await q.waitForTimeout(150);
      const many = await q.evaluate(() => ((window.ENOUGH = true), window.WROTE)),
        kept = await p.evaluate(async () => {
          const { raw, idb } = await import('./js/core/store.js'),
            l = await raw.all('cases'),
            busy = l.filter(c => c.id.startsWith('busy-'));
          for (const c of busy) await idb.del('cases', c.id);
          return { sealed: l.filter(c => c.iv).length, busy: busy.length, last: busy.find(c => c.id === 'busy-0').rev };
        });
      check(
        'what another tab writes meanwhile is not left behind locked',
        many > 2 && !kept.sealed && kept.busy === many && kept.last === many,
        [many, kept],
      );
      const after = await all(p);
      check(
        'without the lock everything is as it was',
        JSON.stringify(after.files) === JSON.stringify(before.files) &&
          after.cases[0].slice(0, 3).join() === before.cases[0].slice(0, 3).join(),
        after,
      );
      check(
        'and lies open again, without a trace of the lock',
        /hidden remark/.test(await spy(c)) && !/~lock|caselock/.test(await spy(c)),
      );
      check('the other tab goes on too', (await add(q, 'After the lock')) && (await names(p)).includes('After the lock'));
      check('on and off without errors', !errs.length && !errs2.length, [errs, errs2]);
    },
    /* two tabs that write into one case without a pause, without the lock and with it */
    ...[false, true].map(locked => async () => {
      const c = await context(br, { kept: true }),
        { p, errs } = await open(c, base, '#/investigate/graph');
      await graph(p);
      const id = await p.evaluate(async pass => {
        const G = await import('./js/inv/model.js');
        await G.fresh();
        G.M.c.name = 'Race';
        G.add('org', 'First', {});
        G.changed();
        await G.flush();
        if (pass) await (await import('./js/core/sealed.js')).start(pass);
        return G.M.c.id;
      }, locked && PASS);
      const { p: q, errs: errs2 } = await open(c, base, '#/investigate/graph');
      if (locked) {
        await q.waitForSelector(asked, { timeout: 20000 * SLOW });
        await typeIt(q, PASS);
      }
      await graph(q);
      const go = (p, t) =>
          p.evaluate(async t => {
            const G = await import('./js/inv/model.js');
            for (let i = 0; i < 30; i++) {
              G.add('org', `${t} ${i}`, {});
              G.changed();
              if (i % 2) G.flush();
              await new Promise(r => setTimeout(r, (i * 7) % 13));
            }
            await G.flush();
          }, t),
        full = p =>
          p
            .waitForFunction(
              async id => {
                const G = await import('./js/inv/model.js'),
                  { idb } = await import('./js/core/store.js');
                return G.M.c.nodes.length === 61 && (await idb.get('cases', id)).nodes.length === 61;
              },
              id,
              { timeout: 10000 * SLOW },
            )
            .then(
              () => true,
              () => false,
            );
      await Promise.all([go(p, 'P'), go(q, 'Q')]);
      check(
        `two tabs that write without a pause lose nothing, ${locked ? 'with' : 'without'} the lock`,
        (await full(p)) && (await full(q)),
        await Promise.all([p, q].map(x => x.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.length))),
      );
      // one is closed before its last change reached the database, and the other one writes after that
      await p.evaluate(async () => {
        const G = await import('./js/inv/model.js');
        await G.flush();
        IDBObjectStore.prototype.put = function () {
          const q = this.getKey('nothing');
          this.transaction.abort();
          return q;
        };
        G.add('org', 'Typed at the very end', {});
        G.M.c.nodes.find(n => n.label === 'First').note = 'a last note';
        G.changed();
        dispatchEvent(new Event('pagehide'));
        await new Promise(r => setTimeout(r, 20));
      });
      await p.goto('about:blank');
      await q.evaluate(async () => {
        const G = await import('./js/inv/model.js');
        G.add('org', 'Later in the other tab', {});
        G.changed();
        await G.flush();
      });
      await p.goto(base + '#/investigate/graph');
      await graph(p);
      const end = await p.evaluate(async id => {
        const { idb } = await import('./js/core/store.js');
        return (await idb.get('cases', id)).nodes.map(n => `${n.label}: ${n.note || ''}`);
      }, id);
      check(
        'what one typed last is not given up because the other tab wrote later',
        end.length === 63 &&
          end.includes('First: a last note') &&
          ['Typed at the very end: ', 'Later in the other tab: '].every(t => end.includes(t)),
        [end.length, end.filter(t => !/^[PQ] \d/.test(t))],
      );
      check('and make no errors', !errs.length && !errs2.length, [errs, errs2]);
    }),
    /* what goes wrong */
    async () => {
      const c = await context(br, { kept: true, ...phone }),
        { p, errs } = await open(c, base, '#/investigate/graph');
      await graph(p);
      await fill(p);
      const before = await all(p),
        code = await lockOn(p);
      await p.close();
      // another site empties what the whole address shares, and a record was left open when the browser was closed too early
      const q = await c.newPage();
      await c.route(base + 'other-site/', r => r.fulfill({ contentType: 'text/html', body: 'another site' }));
      await q.goto(base + 'other-site/');
      await q.evaluate(async () => {
        localStorage.clear();
        localStorage.setItem('hb.met', '1');
        const d = await new Promise(r => {
          const o = indexedDB.open('highbrow');
          o.onsuccess = () => r(o.result);
        });
        await new Promise(r => {
          const t = d.transaction('cases', 'readwrite');
          t.objectStore('cases').put({
            id: 'HB-250101-ABC',
            name: 'Left behind by the kettle',
            nodes: [],
            edges: [],
            rev: 1,
            updated: 5,
          });
          t.oncomplete = r;
        });
        d.close();
      });
      await q.close();
      const { p: r, errs: errs2 } = await open(c, base, '#/investigate/graph');
      check(
        'the lock outlasts a browser whose settings were emptied',
        await yes(r.waitForSelector(asked, { timeout: 20000 * SLOW })),
      );
      check('the question fits on a phone', await r.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await typeIt(r, PASS);
      await graph(r);
      const now = await all(r);
      check(
        'and opens the same cases and files',
        JSON.stringify(now.files) === JSON.stringify(before.files) &&
          before.cases.every(x => JSON.stringify(now.cases).includes(JSON.stringify(x))),
        now,
      );
      let t = '';
      for (let i = 0; i < 40 * SLOW && (!t || SECRET.test(t)); i++) t = await spy(c);
      check('what was left open is locked with the next opening', !SECRET.test(t), t.match(SECRET));
      /* four hours without a touch, after a change that could not be saved */
      await r.evaluate(async () => {
        const G = await import('./js/inv/model.js');
        G.add('org', 'Typed before the sleep', { by: 'You' });
        IDBObjectStore.prototype.put = function () {
          const q = this.getKey('nothing');
          this.transaction.abort();
          return q;
        };
        G.changed();
        const now = Date.now.bind(Date);
        Date.now = () => now() + 4.1 * 36e5;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      check('after four hours without a touch they are locked', await yes(r.waitForSelector(asked, { timeout: 20000 * SLOW })));
      const left = await r.evaluate(() => JSON.stringify({ ...sessionStorage }));
      check(
        'and nothing of it is left open in the tab',
        !/before the sleep/.test(left) && /draft\.shut/.test(left),
        left.slice(0, 300),
      );
      /* from another part of the app */
      await r.evaluate(() => (location.hash = '#/fusion'));
      await r.waitForSelector('#view .panel', { timeout: 20000 * SLOW });
      const save = () =>
        r.evaluate(async () => {
          const { keep } = await import('./js/core/keep.js');
          window.KEPT = keep({ kind: 'org', label: 'Found elsewhere' }).then(n => n?.label || 'not saved');
        });
      await save();
      await r.waitForSelector('dialog[aria-label="Your cases are locked"]', { timeout: 20000 * SLOW });
      await r.click('dialog[aria-label="Your cases are locked"] button:text-is("Close")');
      check('saving to a case asks for the passphrase, and can be left', (await r.evaluate(() => window.KEPT)) === 'not saved');
      await r.evaluate(() => {
        window.COPY = import('./js/inv/copies.js')
          .then(m => m.packAll())
          .then(
            x => x.cases.length,
            e => e.message,
          );
      });
      await r.waitForSelector('dialog[aria-label="Your cases are locked"]', { timeout: 20000 * SLOW });
      await r.keyboard.press('Escape');
      check('a copy of everything is never made without the cases', /locked/.test(await r.evaluate(() => window.COPY)));
      await save();
      await r.waitForSelector('dialog form.unlock', { timeout: 20000 * SLOW });
      await typeIt(r, code, 'dialog form.unlock');
      check('once they are open it is saved', (await r.evaluate(() => window.KEPT)) === 'Found elsewhere');
      check('and so is what was typed before the four hours', /Typed before the sleep/.test(JSON.stringify(await all(r))));
      await r.evaluate(async () => (await import('./js/inv/model.js')).flush());
      const there = (await all(r)).cases.length;
      const file = await r.evaluate(async () => {
        const { packAll } = await import('./js/inv/copies.js'),
          { unzip } = await import('./js/inv/evidence.js'),
          all = await unzip((await packAll()).blob),
          s = JSON.parse(await all.get('settings.json').text()).settings;
        return { names: [...all.keys()], lock: Object.keys(s).filter(k => /case|draft/.test(k)) };
      });
      check(
        'the file with everything holds cases and evidence, and nothing of the lock',
        file.names.some(n => /kettle\.bin$/.test(n)) &&
          file.names.filter(n => /case\.json$/.test(n)).length === there &&
          !file.lock.length,
        file,
      );
      const hurt = await r.evaluate(async () => {
        const { raw, idb } = await import('./js/core/store.js'),
          f = (await raw.all('files')).find(f => f.iv),
          bytes = new Uint8Array(f.data);
        bytes[3] ^= 1;
        await raw.put('files', { ...f, data: bytes.buffer });
        return [(await idb.all('files')).length, (await (await import('./js/inv/copies.js')).packAll()).lost];
      });
      check('a damaged record takes no other with it, and the copy says that it is missing', hurt.join() === '1,1', hurt);
      /* both lost */
      await r.evaluate(async () => {
        const S = await import('./js/core/sealed.js');
        window.OLD = true;
        // and off to another screen in the same moment, which must not keep what this page has in memory
        setTimeout(() => S.shut().then(() => (location.hash = '#/investigate/graph')));
      });
      check(
        'a page that had cases in memory starts anew, also when one goes to another screen at once',
        await yes(
          r.waitForFunction(() => !window.OLD && window.highbrowStarted && !sessionStorage.getItem('hb.casekey'), null, {
            timeout: 20000 * SLOW,
          }),
        ),
      );
      await r.evaluate(() => (location.hash = '#/investigate/graph'));
      await r.waitForSelector(asked, { timeout: 20000 * SLOW });
      await r.click(`${asked} summary`);
      await r.click(`${asked} button:text-is("Delete the locked cases")`);
      await r.click('dialog button:text-is("Delete them")');
      check(
        'locked cases are not deleted by one press',
        (await r.evaluate(async () => (await (await import('./js/core/sealed.js')).count()).cases)) === there,
      );
      await r.fill('dialog input', 'delete');
      await r.click('dialog button:text-is("Delete them")');
      await graph(r);
      const empty = await all(r);
      check('but one can start anew when both are lost', !empty.cases.length && !empty.files.length, empty);
      check('all this without errors', !errs.length && !errs2.length, [errs, errs2]);
    },
    /* keys and cases with the same passphrase: the cases are opened while Settings stands open, and that opens the keys too */
    async () => {
      const c = await context(br, { kept: true }),
        { p, errs } = await open(c, base, '#/investigate/graph');
      await graph(p);
      await p.evaluate(async pass => {
        const { secret, vault } = await import('./js/core/store.js');
        secret.set('claude', 'sk-ant-test-of-two', false);
        await vault.close(pass);
        await (await import('./js/core/sealed.js')).start(pass);
      }, PASS);
      const vaultIn = q => q.evaluate(() => localStorage.getItem('hb.vault')),
        had = await vaultIn(p),
        box = 'dialog[aria-label=Settings] input[placeholder^="sk-ant"]',
        filled = q =>
          yes(q.waitForFunction(b => document.querySelector(b)?.value === 'sk-ant-test-of-two', box, { timeout: 20000 * SLOW }));
      for (const way of ['in Settings', 'in the small window']) {
        const { p: q, errs: errs2 } = await open(c, base, '#/fusion'); // another tab, where both are locked
        await q.waitForSelector('#view .panel', { timeout: 20000 * SLOW });
        await settings(q);
        check(`${way}: the keys are locked at first`, (await q.locator('dialog input[placeholder^=Locked]').count()) === 3);
        await q.fill('dialog input[inputmode=url]', 'https://relay.example');
        const lower = 'dialog h3:text-is("A lock for your cases") + div form.unlock';
        if (way === 'in Settings') {
          await q.waitForSelector(lower, { timeout: 20000 * SLOW });
          await typeIt(q, PASS, lower);
        } else {
          await q.evaluate(() => void import('./js/core/store.js').then(m => m.casesOpen()));
          await typeIt(q, PASS, 'dialog[aria-label="Your cases are locked"]');
        }
        check(
          `${way}: Settings shows the keys once they are open`,
          await filled(q),
          await q.innerText('dialog[aria-label=Settings]'),
        );
        check(
          `${way}: and no longer asks for their passphrase`,
          !(await q.isVisible('dialog label:has-text("Your keys are locked")')),
        );
        check(
          `${way}: what was typed before stays`,
          (await q.inputValue('dialog input[inputmode=url]')) === 'https://relay.example',
        );
        await q.click('dialog[aria-label=Settings] button:text-is("Save")');
        await q.waitForSelector('dialog', { state: 'detached' });
        check(`${way}: Save keeps the locked keys`, (await vaultIn(q)) === had, await vaultIn(q));
        check(
          `${way}: and the open ones`,
          (await q.evaluate(async () => (await import('./js/core/store.js')).secret.get('claude'))) === 'sk-ant-test-of-two',
        );
        // the other way round: locked while Settings shows them
        await settings(q);
        await filled(q);
        await q.evaluate(async () => {
          (await import('./js/core/store.js')).vault.shut();
          dispatchEvent(new Event('hb:keys'));
        });
        check(
          `${way}: locked meanwhile, they are no longer in the boxes`,
          (await q.locator('dialog input[placeholder^=Locked]').evaluateAll(l => l.map(i => i.value + i.disabled).join())) ===
            'true,true,true',
        );
        await q.click('dialog[aria-label=Settings] button:text-is("Save")');
        check(`${way}: and Save keeps them then too`, (await vaultIn(q)) === had);
        check(`${way}: without errors`, !errs2.length, errs2);
        await q.close();
      }
      check('nor in the first tab', !errs.length, errs);
    },
    /* what Settings and the question say, when it was not there that the cases were opened or the lock was taken off */
    async () => {
      const c = await context(br, { kept: true }),
        { p, errs } = await open(c, base, '#/investigate/graph');
      await graph(p);
      const id = await p.evaluate(async pass => {
          const G = await import('./js/inv/model.js');
          await G.fresh();
          G.add('org', 'First', {});
          G.changed();
          await G.flush();
          await (await import('./js/core/sealed.js')).start(pass);
          return G.M.c.id;
        }, PASS),
        said = p =>
          p.evaluate(
            () =>
              [...document.querySelectorAll('dialog h3')].find(x => /A lock for/.test(x.textContent)).nextElementSibling
                .innerText,
          ),
        says = (p, t) => yes(p.waitForSelector(`dialog[aria-label=Settings] ${t}`, { timeout: 20000 * SLOW })),
        { p: q, errs: errs2 } = await open(c, base, '#/fusion');
      await q.waitForSelector('#view .panel', { timeout: 20000 * SLOW });
      await settings(q);
      const sentence = await q.innerText('dialog p:has-text("Settings, watch words and briefings still lie open")'),
        seen = await spy(c);
      check(
        'Settings names all that can still be seen: the number of a case with its day too',
        seen.includes(id) && /how many there are, how large they are and their case numbers[^]*the day/.test(sentence),
        sentence,
      );
      await says(q, 'form.unlock');
      // in the small window, which any other part of the app opens too
      await q.evaluate(() => void import('./js/core/store.js').then(m => m.casesOpen()));
      await q.waitForSelector('dialog[aria-label="Your cases are locked"] form.unlock', { timeout: 20000 * SLOW });
      await typeIt(q, PASS, 'dialog[aria-label="Your cases are locked"]');
      check(
        'opened in the small window, Settings behind it knows it',
        await says(q, 'button:text-is("Lock my cases now")'),
        await said(q),
      );
      check('and does not go on asking', !(await q.$('dialog form.unlock')), await said(q));
      check('nor say that the copy will ask', await says(q, 'p:text-matches("No copy of everything|Last copy of everything")'));
      check('it says that the file is not locked', await q.isVisible('dialog p:has-text("The file itself is not locked")'));
      // a third tab asks for the passphrase while the second one takes the lock off, and the first one is where it was put on
      const { p: r, errs: errs3 } = await open(c, base, '#/investigate/graph');
      await r.waitForSelector(asked, { timeout: 20000 * SLOW });
      await settings(p);
      await says(p, 'button:text-is("Lock my cases now")');
      q.once('dialog', d => d.accept());
      await q.click('dialog button:text-is("Take the lock off")');
      check('without the lock Settings offers it again', await says(q, 'button:text-is("Lock my cases")'));
      check('and the file needs no warning any more', !(await q.isVisible('dialog p:has-text("The file itself is not locked")')));
      check('so does it in another tab', await says(p, 'button:text-is("Lock my cases")'), await said(p));
      check('where the passphrase was asked for, the cases open by themselves', await yes(graph(r)), await r.innerText('#view'));
      const kept = await p.evaluate(async () => {
        const G = await import('./js/inv/model.js'),
          { raw, caseLock } = await import('./js/core/store.js');
        G.add('org', 'Second', {});
        G.changed();
        await G.flush();
        return [!!(await raw.get('cases', caseLock.ID)), (await raw.all('cases')).filter(c => c.iv).length, caseLock.on()];
      });
      check('the tab in which it was put on does not put it back when it writes', kept.join() === 'false,0,false', kept);
      await p.click('dialog button:text-is("Close")');
      check('none of this makes an error', !errs.length && !errs2.length && !errs3.length, [errs, errs2, errs3]);
    },
  ],
  e => check('no step breaks off', false, e.stack),
);
await br.close();
close();
done();
