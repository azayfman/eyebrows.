// The graph: by keyboard, by touch, with many items, at rest, and as a picture. And the list, merging, undo and notes.
import { serve, browser, chromium, context, open, checks, phone, SLOW } from './lib.mjs';
const { check, done } = checks('desk-graph'),
  { base, close } = await serve(),
  br = await browser();
const start = async opts => {
  const ctx = await context(br, opts);
  // counts the drawings; rest() waits until none has come for a while
  await ctx.addInitScript(() => {
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    let at = 0;
    window.drawn = 0;
    window.asked = {}; // who asked for a drawing, for when there are too many
    const next = window.requestAnimationFrame;
    window.requestAnimationFrame = f => {
      const who = new Error().stack.split('\n').slice(1, 5).join(' < ').replaceAll(location.origin, ''); // prettier-ignore
      window.asked[who] = (window.asked[who] || 0) + 1;
      return next.call(window, f);
    };
    CanvasRenderingContext2D.prototype.clearRect = function (...a) {
      window.drawn++;
      at = performance.now();
      return clear.apply(this, a);
    };
    window.rest = async () => {
      const t = (at = performance.now()),
        // Safari's engine has no idea what a short address in here belongs to
        { M } = await import(new URL('js/inv/model.js', document.baseURI).href),
        // items carry a speed until they have found their places, also when a busy computer draws nothing for seconds
        moving = () => M.c.nodes.some(n => 'vx' in n);
      while ((performance.now() - at < 2500 || moving()) && performance.now() - t < 60000)
        await new Promise(r => setTimeout(r, 50));
    };
  });
  const { p, errs } = await open(ctx, base, '#/investigate/graph');
  await p.waitForSelector('textarea', { timeout: 20000 });
  return { ctx, p, errs };
};
/** Four items in a cross around the middle, placed by hand. */
const cross = p =>
  p.evaluate(async () => {
    const G = await import('./js/inv/model.js');
    const at = [
      ['Middle', 0, 0],
      ['Right', 200, 0],
      ['Left', -200, 0],
      ['Low', 0, 160],
    ].map(([l, x, y]) => Object.assign(G.add('org', l), { x, y }));
    G.connect(at[0], at[1], 'owns', { c: 3, by: 'GLEIF' });
    G.connect(at[0], at[2], 'may own', { c: 1, by: 'OpenSanctions' });
    G.M.c.hand = true;
    G.changed();
    G.pick([]);
    await new Promise(r => setTimeout(r, 100));
  });
const sel = p =>
  p.evaluate(async () => {
    const G = await import('./js/inv/model.js');
    return [...G.M.sel].map(i => G.node(i).label).sort();
  });

await Promise.all([
  /* keyboard and screen reader */
  (async () => {
    const { ctx, p, errs } = await start();
    await cross(p);
    const cv = p.locator('.gcan canvas');
    await cv.focus();
    await p.keyboard.press('f');
    await p.keyboard.press('ArrowRight'); // steps onto the nearest item
    const said = await p.innerText('.gcan [aria-live]');
    check(
      'keyboard: the first step says an item, its kind and its links',
      /Middle|Low|Left|Right/.test(said) && /Organisation/.test(said),
      said,
    );
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.pick([G.find('org', 'Middle').id]);
    });
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Enter');
    check('keyboard: arrows go to the item on that side, Enter selects it', (await sel(p)).join() === 'Right', await sel(p));
    await p.keyboard.press('ArrowLeft');
    await p.keyboard.press(' ');
    check('keyboard: Space adds to the selection', (await sel(p)).join() === 'Middle,Right', await sel(p));
    await p.keyboard.press('m');
    check('keyboard: M opens the menu for the selection', /2 items/.test(await p.innerText('.menu')));
    await p.waitForTimeout(150); // a menu listens to keys a moment after it has opened
    await p.keyboard.press('Escape');
    check('keyboard: focus goes back to the graph', await p.evaluate(() => document.activeElement?.tagName === 'CANVAS'));
    await p.keyboard.press('Escape');
    check('keyboard: Escape clears the selection', !(await sel(p)).length);
    await p.keyboard.press('Control+a');
    await p.keyboard.press('Delete');
    const n = () => p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.length);
    const none = await n();
    await p.keyboard.press('Control+z');
    check('keyboard: Ctrl+Z brings back what was deleted', none === 0 && (await n()) === 4, [none, await n()]);
    const c = await p.evaluate(() => {
      const c = document.querySelector('.gcan canvas');
      return [
        c.getAttribute('role'),
        c.getAttribute('aria-label'),
        !!document.getElementById(c.getAttribute('aria-describedby')),
      ];
    });
    check('the graph has a role, a name and a description', c[0] && c[1] && c[2], c);
    check('keyboard without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* at rest and hidden nothing is drawn */
  (async () => {
    const { ctx, p } = await start();
    await cross(p);
    const r = await p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)),
        G = await import('./js/inv/model.js');
      await window.rest(); // the first items have found their places
      window.drawn = 0;
      window.asked = {};
      await wait(1000);
      const idle = window.drawn,
        who = idle ? window.asked : 'nobody';
      G.pick([G.M.c.nodes[0].id]);
      await wait(200);
      const change = window.drawn - idle;
      location.hash = '#/investigate/case';
      await wait(800);
      window.drawn = 0;
      G.add('topic', 'while away');
      G.changed();
      await wait(800);
      return { idle, change, away: window.drawn, who };
    });
    check('at rest the graph is not drawn again and again', r.idle === 0, r);
    check('a change is drawn', r.change > 0 && r.change < 8, r);
    check('nothing is drawn while another tab is open', r.away === 0, r);
    await ctx.close();
  })(),
  /* what was arranged by hand stays */
  (async () => {
    const { ctx, p } = await start();
    await cross(p);
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        pos = () => G.M.c.nodes.slice(0, 4).map(n => [Math.round(n.x), Math.round(n.y)]);
      const was = JSON.stringify(pos());
      const n = Array.from({ length: 5 }, (_, i) => G.add('topic', 'new ' + i, {}, { node: G.M.c.nodes[0], rel: 'x' }));
      G.changed();
      await window.rest();
      const same = JSON.stringify(pos()) === was,
        apart = new Set(n.map(q => Math.round(q.x / 20) + '|' + Math.round(q.y / 20))).size;
      await G.flush();
      const { idb } = await import('./js/core/store.js'),
        s = await idb.get('cases', G.M.c.id);
      return { same, apart, saved: s.nodes.every((q, i) => Math.abs(q.x - G.M.c.nodes[i].x) < 1) };
    });
    check('new items leave the others where they are', r.same, r);
    check('new items do not lie on top of each other', r.apart === 5, r);
    check('where things ended up is saved', r.saved, r);
    await p.click('.gbar button:text-is("Circle")');
    await p.waitForTimeout(1200);
    await p.reload();
    await p.waitForSelector('textarea');
    await p.waitForTimeout(500);
    check(
      'the chosen arrangement is remembered',
      (await p.getAttribute('.gbar button:text-is("Circle")', 'aria-pressed')) === 'true',
    );
    await ctx.close();
  })(),
  /* the picture */
  (async () => {
    const { ctx, p } = await start();
    await cross(p);
    const [d] = await Promise.all([
      p.waitForEvent('download'),
      p.evaluate(async () => {
        const c = document.querySelector('.gcan canvas'),
          r = c.getBoundingClientRect();
        c.dispatchEvent(new MouseEvent('contextmenu', { clientX: r.x + 12, clientY: r.y + 12, bubbles: true }));
        [...document.querySelectorAll('.menu button')].find(b => /picture/.test(b.textContent)).click();
      }),
    ]);
    const b64 = (await (await import('node:fs/promises')).readFile(await d.path())).toString('base64');
    const r = await p.evaluate(async b => {
      const i = new Image();
      i.src = 'data:image/png;base64,' + b;
      await i.decode();
      const c = document.createElement('canvas');
      c.width = i.width;
      c.height = i.height;
      const g = c.getContext('2d');
      g.drawImage(i, 0, 0);
      const px = g.getImageData(0, 0, c.width, c.height).data;
      let clear = 0;
      for (let k = 3; k < px.length; k += 4) if (px[k] < 255) clear++;
      return { clear, w: i.width, h: i.height };
    }, b64);
    check('the picture has a ground of its own', r.clear === 0 && r.w > 600, r);
    await ctx.close();
  })(),
  /* many items */
  (async () => {
    const { ctx, p } = await start();
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      const n = Array.from({ length: 2000 }, (_, i) =>
        Object.assign(G.add('org', 'Company number ' + i), { x: (i % 50) * 90, y: Math.floor(i / 50) * 90 }),
      );
      for (let i = 1; i < n.length; i++) G.connect(n[i], n[Math.floor(i / 8)], 'part of', { c: 3, by: 'x' });
      G.M.c.hand = true;
      G.changed();
      await G.flush();
      const id = G.M.c.id;
      await G.fresh();
      await G.open(id);
      await new Promise(r => setTimeout(r, 800));
      // moving over the graph asks for a drawing each frame
      const c = document.querySelector('.gcan canvas'),
        b = c.getBoundingClientRect(),
        at = [];
      for (let k = 0; k < 20; k++) {
        c.dispatchEvent(
          new WheelEvent('wheel', { deltaY: k % 2 ? 30 : -30, clientX: b.x + 200, clientY: b.y + 200, cancelable: true }),
        );
        const t = performance.now();
        await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
        at.push(performance.now() - t);
      }
      return { mid: at.sort((a, b) => a - b)[10], nodes: G.M.c.nodes.length };
    });
    // the other engines draw without any help from a graphics card here, so for them only a standstill counts
    check(
      '2,000 items: a frame takes well under a tenth of a second',
      r.nodes === 2000 && r.mid < (chromium ? 90 : 900) * SLOW,
      r,
    );
    await ctx.close();
  })(),
  /* the list */
  (async () => {
    const { ctx, p } = await start();
    await cross(p);
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.find('org', 'Low').hide = true;
      G.changed();
    });
    await p.click('.gbar button:text-is("List")');
    const t = await p.innerText('.listv');
    check(
      'list: certainty in words, hidden items left out and said',
      /Name match only/.test(t) && !/\bLow\b/.test(t) && /1 item is hidden/.test(t),
      t,
    );
    await p.check('input[aria-label="Select Left"]');
    await p.check('input[aria-label="Select Right"]');
    check('list: several items can be ticked', (await sel(p)).join() === 'Left,Right', await sel(p));
    await p.click('.listv button:has-text("Item")');
    await p.fill('.gbar input[type=search]', 'righ');
    await p.waitForTimeout(400);
    check(
      'list: the search narrows it down, and the order stays',
      (await p.locator('.listv tbody tr').count()) === 1 && (await p.locator('.listv th[aria-sort]').count()) === 1,
    );
    await ctx.close();
  })(),
  /* merging asks, and one Undo takes it back; words, duplicates */
  (async () => {
    const { ctx, p, errs } = await start();
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      const a = G.add('org', 'Acme Ltd', { facts: { Country: 'Norway' }, by: 'A' }),
        b = G.add('org', 'Acme AB', { facts: { Country: 'Sweden' }, by: 'B' }),
        c = G.add('person', 'Ann Example');
      G.connect(b, c, 'employs', { by: 'B' });
      G.add('topic', 'zebrafinch one');
      G.add('topic', 'zebrafinch two');
      G.changed();
      G.pick([a.id, b.id]);
    });
    await p.waitForSelector('button:has-text("possible duplicate")');
    check('likely duplicates are pointed out', true);
    await p.click('.selbar button:text-is("Merge")');
    await p.check('dialog label:has-text("Acme Ltd") input');
    await p.click('dialog button:text-is("Join them")');
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        n = G.find('org', 'Acme Ltd');
      return { n: G.M.c.nodes.length, label: n.label, facts: n.facts, by: G.sources(n), links: G.linked(n.id).size };
    });
    check(
      'merging keeps the chosen name, both answers, both sources and the links',
      r.n === 4 &&
        r.label === 'Acme Ltd' &&
        JSON.stringify(r.facts).includes('Sweden') &&
        r.by.slice(0, 2).join() === 'A,B' &&
        r.links === 1,
      r,
    );
    await p.click('button:text-is("Undo")');
    check(
      'one Undo takes a merge back',
      (await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.length)) === 5,
    );
    await p.click('button:text-is("Link words")');
    const d = await p.innerText('dialog');
    check(
      'Link words asks first which words count',
      /zebrafinch/.test(d) && !(await p.locator('dialog .asklist input:checked').count()),
      d,
    );
    await p.check('dialog label:has-text("zebrafinch") input');
    await p.click('dialog button.hot');
    const e = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        e = G.M.c.edges.find(x => /zebrafinch/.test(x.label));
      return e && [e.c, G.sureOf(e)];
    });
    check('a shared word makes no more than a name match', e?.[0] === 1 && e[1] === 'Name match only', e);
    check('merging without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
  /* a note is not pulled away by results that arrive */
  (async () => {
    const { ctx, p } = await start();
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      const n = G.add('org', 'Noted');
      G.changed();
      G.pick([n.id]);
    });
    await p.locator('textarea[aria-label="Your note"]').pressSequentially('half a ');
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.add('topic', 'arrives meanwhile', {}, { node: G.find('org', 'Noted'), rel: 'x' });
      G.changed();
      await new Promise(r => setTimeout(r, 200));
    });
    await p.keyboard.type('sentence');
    const r = await p.evaluate(async () => (await import('./js/inv/model.js')).find('org', 'Noted').note);
    check('typing a note goes on while results arrive', r === 'half a sentence', r);
    await p.locator('textarea[aria-label="Your note"]').blur();
    await p.waitForTimeout(200);
    check('what arrived shows when the note is left', /arrives meanwhile/.test(await p.innerText('.panel:has(.itemnote)')));
    await ctx.close();
  })(),
  /* touch */
  (async () => {
    const { ctx, p, errs } = await start(phone);
    await cross(p);
    // both items fit on the small screen, whatever the zoom: the canvas is asked where they are
    const where = l =>
      p.evaluate(async l => {
        const G = await import('./js/inv/model.js'),
          c = document.querySelector('.gcan canvas'),
          n = G.find('org', l),
          r = c.getBoundingClientRect();
        // the item under a point is known from the title the graph gives it when a mouse passes
        for (let y = 6; y < r.height; y += 9)
          for (let x = 6; x < r.width; x += 9) {
            c.dispatchEvent(
              new PointerEvent('pointermove', { clientX: r.x + x, clientY: r.y + y, pointerId: 77, pointerType: 'mouse' }),
            );
            if (c.title.startsWith(n.label)) return { x: r.x + x + 6, y: r.y + y + 6 };
          }
        return null;
      }, l);
    await p.evaluate(() => [...document.querySelectorAll('.gbar button')].find(b => b.textContent === 'Fit').click());
    // a slow computer takes a while to fit the graph: an item is taken once it is found twice in the same place
    let a, b;
    for (let i = 0, was = ''; i < 20; i++) {
      await p.waitForTimeout(200);
      [a, b] = [await where('Left'), await where('Right')];
      const now = JSON.stringify([a, b]);
      if (a && b && now === was) break;
      was = now;
    }
    check('phone: both items are on the screen', a && b, [a, b]);
    await p.touchscreen.tap(a.x, a.y);
    check('phone: a tap selects', (await sel(p)).join() === 'Left', await sel(p));
    // press and hold on another item: that one is meant
    const cdp = chromium && (await ctx.newCDPSession(p)),
      finger = down =>
        cdp
          ? cdp.send('Input.dispatchTouchEvent', {
              type: down ? 'touchStart' : 'touchEnd',
              touchPoints: down ? [{ x: b.x, y: b.y }] : [],
            })
          : p.evaluate(
              ([x, y, down]) => {
                Element.prototype.setPointerCapture = () => {}; // refuses fingers that are not real
                document.querySelector('.gcan canvas').dispatchEvent(
                  new PointerEvent(down ? 'pointerdown' : 'pointerup', {
                    pointerType: 'touch',
                    pointerId: 7,
                    isPrimary: true,
                    bubbles: true,
                    cancelable: true,
                    clientX: x,
                    clientY: y,
                    buttons: down ? 1 : 0,
                  }),
                );
              },
              [b.x, b.y, down],
            );
    await finger(true);
    await p.waitForSelector('.menu', { timeout: 3000 });
    await finger(false);
    check(
      'phone: press and hold opens the menu of that item',
      /Right/.test(await p.innerText('.menu .mh')),
      await p.innerText('.menu .mh'),
    );
    await p.locator('.menu button:text-is("Hide item")').click();
    const hid = await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.nodes.filter(n => n.hide).map(n => n.label));
    check('phone: and acts on that item, not on the one selected before', hid.join() === 'Right', hid);
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.back();
      G.pick([]);
    });
    await p.locator('.gbar button:text-is("Select several")').tap();
    await p.waitForTimeout(300);
    for (const name of ['Left', 'Right']) {
      // the picture may still be settling, and nobody taps at something that moves
      let at = await where(name);
      for (let i = 0; i < 20; i++) {
        await p.waitForTimeout(200);
        const now = await where(name),
          still = at && now && Math.hypot(at.x - now.x, at.y - now.y) < 1;
        at = now || at;
        if (still) break;
      }
      await p.touchscreen.tap(at.x, at.y);
      await p.waitForTimeout(400);
    }
    check('phone: several items can be tapped together', (await sel(p)).join() === 'Left,Right', await sel(p));
    check('phone: linking and merging are at hand', (await p.locator('.selbar button:text-is("Merge")').isEnabled()) === true);
    check(
      'phone: nothing is wider than the screen',
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    );
    check('phone without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  })(),
]);
await br.close();
close();
done();
