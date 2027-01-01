// More of the case desk: events that last, copies that are opened twice, cases from files, kinds that are switched off, and how much is
// kept for Undo.
import { serve, browser, context, open, checks, together, phone, until } from './lib.mjs';
const { check, done } = checks('desk-more'),
  { base, close } = await serve(),
  br = await browser(),
  all = [];
const start = async (opts, hash = '#/investigate/graph') => {
    const ctx = await context(br, opts),
      { p, errs } = await open(ctx, base, hash);
    await p.waitForSelector('#view .panel', { timeout: 30000 });
    all.push([ctx, errs]);
    return p;
  },
  G = (p, f, a) => p.evaluate(`(async a => (${f})(await import('./js/inv/model.js'), a))(${JSON.stringify(a ?? null)})`),
  sample = p => p.evaluate(async () => (await import('./js/inv/sample.js')).openSample()),
  page = async (p, name) => {
    await p.evaluate(() => (location.hash = '#/investigate/case'));
    await p.click(`.casetab [role=tab]:text-is("${name}")`);
  },
  /** Opens a case from a file without waiting for the questions it may ask. */
  give = (p, text, name = 'shared.json') =>
    p.evaluate(
      ([text, name]) => {
        window.GAVE = undefined;
        import('./js/inv/files.js')
          .then(F => F.openFile(new File([text], name, { type: 'application/json' })))
          .then(
            x => (window.GAVE = x),
            e => (window.GAVE = e.message),
          );
      },
      [text, name],
    ),
  gave = p => p.waitForFunction(() => window.GAVE !== undefined).then(() => p.evaluate(() => window.GAVE)),
  stored = p =>
    G(p, async G => {
      await G.flush();
      return {
        open: G.M.c.id,
        name: G.M.c.name,
        items: G.M.c.nodes.length,
        cases: (await G.cases()).map(c => c.name).sort(),
        bin: (await G.dropped()).map(c => [c.name, c.nodes.length]),
      };
    });

const spans = async () => {
  const p = await start(),
    r = await p.evaluate(async () => {
      const K = await import('./js/inv/kinds.js'),
        say = x => {
          const d = K.readSpan(x);
          return d ? [d.from, d.to].filter(Boolean).map(y => y.iso).join(' .. ') : null; // prettier-ignore
        };
      return {
        both: ['10 May 2024 - 12 May 2024', '10 to 12 May 2024', 'May 10-12, 2024', '2024-05-10/2024-05-12', 'from 10 May 2024 until 12 May 2024'].map(say), // prettier-ignore
        years: say('2019–2021'),
        hours: say('2024-05-10 14:30 - 16:00'),
        one: ['2024-05-10', '5 Mar 2020, 14:30 UTC', 'March 5th, 2020'].map(say),
        none: ['10 May 2024 blah', '2024-05-10 - soon', '2024-02-31', '05/03/2020', 'soon', ''].map(say),
        source: ['5 May 1961 (age 63)', '10 May 2024 - 12 May 2024'].map(x => K.dateIn(x)?.from.iso),
        typed: K.read('10 May 2024 - 12 May 2024 Meeting in Bern', 'event'),
        words: [['Registered in', 'CH'], ['Registered in', 'US-DE'], ['Airline', 'CH'], ['Since', '1995-08-31T02:00:00Z'], ['Since', '1995-08-31T00:00:00Z']].map(x => K.plainly(...x)), // prettier-ignore
      };
    });
  check('a time from one day to another keeps its end', r.both.every(x => x === '2024-05-10 .. 2024-05-12'), r.both); // prettier-ignore
  check('so do years and hours', r.years === '2019 .. 2021' && r.hours === '2024-05-10T14:30 .. 2024-05-10T16:00', [r.years, r.hours]); // prettier-ignore
  check('one date is one date', r.one.join() === '2024-05-10,2020-03-05T14:30,2020-03-05', r.one);
  check('a date with text left over is refused', r.none.every(x => x === null), r.none); // prettier-ignore
  check('the texts of sources are still read from their beginning', r.source.join() === '1961-05-05,2024-05-10', r.source);
  check('an event typed in one line has both days', r.typed.label === 'Meeting in Bern' && r.typed.facts.Until === '2024-05-12', r.typed); // prettier-ignore
  check(
    'country codes and moments are written for a reader',
    r.words.join('|') === 'Switzerland|Delaware, United States|CH|31 Aug 1995, 02:00 UTC|31 Aug 1995',
    r.words,
  );
  await sample(p);
  await page(p, 'Timeline');
  const form = p.locator('form', { has: p.locator('button:text-is("Add event")') }),
    add = async (date, until, what) => {
      await form.locator('[aria-label=Date]').fill(date);
      await form.locator('[aria-label=Until]').fill(until);
      await form.locator('[aria-label="What happened"]').fill(what);
      await form.locator('button').click();
      return form.locator('[role=alert]').textContent();
    };
  check('the form says which date it cannot read', /10 May 2024 blah/.test(await add('10 May 2024 blah', '', 'Fair')));
  check('an event cannot end before it begins', /ends before it begins/.test(await add('10 May 2024', '1 May 2024', 'Fair')));
  await add('10 May 2024 - 12 May 2024', '', 'Fair');
  await p.waitForSelector('.item:has-text("Fair")');
  await add('2024-06-01', '2024-06-03', 'Second fair');
  const line = p.locator('li', { has: p.locator('.item:has-text("Second fair")') });
  await line.waitFor();
  check('the timeline shows both days', /2024-06-01 to 2024-06-03/.test(await line.innerText()), await line.innerText());
  check('and the end is no line of its own', (await p.locator('.item:has-text("until")').count()) === 0);
  await line.locator('button:text-is("Edit")').click();
  const edit = p.locator('li form');
  await edit.locator('[aria-label=Until]').fill('');
  await edit.locator('button:text-is("Save")').click();
  const facts = await until(p, async () => {
    const { M } = await import('./js/inv/model.js'),
      n = M.c.nodes.find(n => n.label === 'Second fair');
    return !n.facts.Until && JSON.stringify(n.facts);
  });
  check('the end can be taken away again', facts === '{"Date":"2024-06-01"}', facts);
  await G(p, G => {
    const n = G.node('ag') || G.M.c.nodes.find(n => n.label === 'Example Holding AG');
    n.facts['Registered in'] = 'CH';
    n.facts.Since = '1995-08-31T02:00:00Z';
    G.changed();
  });
  await page(p, 'Report');
  const report = p.locator('.report');
  await report.waitFor();
  const text = await report.innerText();
  check('the report names the country', /Registered in: Switzerland/.test(text));
  check('and writes dates in words', /Since: 31 Aug 1995, 02:00 UTC/.test(text) && /10 May 2024 to 12 May 2024\s+Fair/.test(text), text.match(/.*(Since|Fair).*/g)); // prettier-ignore
  const tall = await report.locator('.nobr').evaluateAll(l => l.filter(x => x.getClientRects().length !== 1).length);
  check('no date breaks into two lines', tall === 0, tall);
  const kml = await p.evaluate(async () => {
    const G = await import('./js/inv/model.js'),
      n = G.M.c.nodes.find(n => n.label === 'Fair');
    [n.lat, n.lon] = [46.9, 7.4];
    return (await import('./js/inv/onmap.js')).kml(G.M.c);
  });
  check('Google Earth gets both days', /<TimeSpan><begin>2024-05-10<\/begin><end>2024-05-12<\/end><\/TimeSpan>/.test(kml));
};

const twice = async () => {
  const p = await start(phone);
  await sample(p);
  const text = await G(p, async G => {
    await G.flush();
    const { M } = G;
    return JSON.stringify({ ...M.c, qa: [{ q: 'Who?', a: 'Them.', t: Date.now() - 1000, by: 'Claude' }] });
  });
  await G(
    p,
    async (G, o) => {
      await G.putCase(JSON.parse(o), 'instead');
    },
    text,
  );
  await give(p, text);
  await gave(p);
  let s = await stored(p);
  check('a copy that says the same makes no second case', s.cases.length === 1 && s.open === 'HB-EXAMPLE', s);
  await G(p, async G => {
    G.step('x');
    G.add('org', 'Only here Ltd');
    G.changed();
    await G.flush();
  });
  await give(p, text);
  const d = p.locator('dialog');
  await d.waitFor();
  const words = await d.innerText();
  check('another one of the same number asks, with both sizes and what only one has', /In the file: 11 items.*Here: 12 items.*Only here Ltd/s.test(words), words); // prettier-ignore
  await d.locator('button:text-is("Cancel")').click();
  check('Cancel changes nothing', (await gave(p)) === false && (await stored(p)).cases.length === 1);
  await give(p, text);
  await d.locator('button:text-is("Keep both")').click();
  await gave(p);
  s = await stored(p);
  check('kept side by side, the second is called a copy', s.cases.length === 2 && /\(copy\)$/.test(s.name) && s.items === 11, s);
  await G(p, G => G.open('HB-EXAMPLE'));
  await give(p, text);
  await d.locator('button:text-is("Replace the one here")').click();
  await gave(p);
  s = await stored(p);
  check('the one that is replaced goes into the bin', s.open === 'HB-EXAMPLE' && s.items === 11 && s.bin.some(x => x[1] === 12), s); // prettier-ignore

  // a case from a file says so until a source was asked again
  await page(p, 'Overview');
  const note = p.locator('.panel .origin');
  await note.waitFor();
  check('the case desk says that it came from a file', /opened from a file \(shared\.json\).*Nothing in it was looked up here yet/.test(await note.innerText()), await note.innerText()); // prettier-ignore
  await page(p, 'Report');
  await p.waitForSelector('.report .origin');
  check('and the report does, before anything else', await p.evaluate(() => document.querySelector('.report .origin').previousElementSibling.previousElementSibling.matches('h1'))); // prettier-ignore
  check('what the file says about Claude is not taken as done here', /came with the file, which names Claude/.test(await p.innerText('.report'))); // prettier-ignore
  const line = () => G(p, G => G.onlyTold(G.M.c.nodes[0]));
  check('so does the line with the sources of an item', /^, as the file says/.test(await line()), await line());
  await G(p, G => {
    G.M.c.nodes[0].done = { where: Date.now() + 5 };
    G.changed();
  });
  check('one lookup here does not vouch for all it says', /some of it only as the file says/.test(await line()), await line());
  await page(p, 'Overview');
  await p.waitForFunction(() => /asked again here about 1 of/.test(document.querySelector('.panel .origin')?.innerText));
  await G(p, async G => {
    await G.fresh();
    G.add('org', 'Made here Ltd', { by: 'GLEIF' });
    G.changed();
    await G.flush();
  });
  check('a case that was made here has no such note', await G(p, G => G.origin() === null && !G.onlyTold(G.M.c.nodes[0])));
  await p.evaluate(() => (location.hash = '#/investigate/graph'));
  const future = await p.evaluate(async () => {
    const F = await import('./js/inv/files.js'),
      G = await import('./js/inv/model.js'),
      late = Date.now() + 9e9,
      n = { id: 'a', kind: 'org', label: 'Late Ltd', by: 'GLEIF', at: late, done: { where: late }, x: 1, y: 1 };
    await F.openFile(new File([JSON.stringify({ id: 'HB-LATE', name: 'Late', nodes: [n], edges: [] })], 'late.json'));
    return G.origin();
  });
  check('a file cannot pretend that its items were looked up here', future?.all === 1 && future.asked === 0, future);
};

/* Whatever becomes of a case, its evidence stays with it: the one in the bin, and a copy that came without its files. */
const proof = async () => {
  const p = await start(),
    d = p.locator('dialog'),
    at = (p, id) =>
      G(
        p,
        async (G, id) => {
          const { idb } = await import('./js/core/store.js'),
            l = await idb.files(id);
          return [l.length, l.length ? await l[0].blob.text() : ''];
        },
        id,
      ),
    shown = async id => {
      await G(p, async (G, id) => (await G.open(id), G.pick([G.M.c.nodes.find(n => n.label === 'Kite Ltd').id])), id);
      await p.locator('.proofs .look', { hasText: 'later.txt' }).waitFor();
      return !(await p.getByText('this file is not in this browser').count());
    };
  const { id, text } = await G(p, async G => {
    G.M.c.name = 'Kites';
    G.add('org', 'Kite Ltd');
    G.changed();
    await G.flush();
    const older = JSON.stringify(G.M.c);
    const { addEvidence } = await import('./js/inv/copies.js'),
      { sha256 } = await import('./js/inv/evidence.js'),
      blob = new Blob(['what it says'], { type: 'text/plain' }),
      sha = await sha256(blob);
    await addEvidence([{ id: crypto.randomUUID(), name: 'later.txt', type: 'text/plain', size: blob.size, sha, at: 1e12, note: 'n', blob }], G.M.c.id); // prettier-ignore
    G.M.c.nodes[0].files = [{ sha, name: 'later.txt' }];
    G.changed();
    await G.flush();
    return { id: G.M.c.id, text: [older, JSON.stringify(G.M.c).replace('"Kites"', '"Kites, sent"')] };
  });
  await give(p, text[0], 'older.json');
  await d.locator('button:text-is("Replace the one here")').click();
  await gave(p);
  const binned = await G(p, async G => (await G.dropped())[0].id);
  check('the version in the bin has its evidence', (await at(p, binned)).join() === '1,what it says', await at(p, binned));
  check('and so has the one that is here now', (await at(p, id)).join() === '1,what it says');
  await G(p, async (G, id) => (await G.undropCase(id), 1), binned);
  check('put back from the bin, its item shows the file', await shown(binned));
  await G(p, async (G, id) => (await G.dropCase(id), await G.eraseCase(id), 1), id);
  check('also when the other one is deleted for good', (await at(p, binned))[0] === 1 && (await at(p, id))[0] === 0);
  /* a copy without evidence files, kept beside the case that has them */
  const mine = JSON.stringify({ ...JSON.parse(text[1]), id: binned });
  await give(p, mine);
  await d.locator('button:text-is("Keep both")').click();
  await gave(p);
  const second = await G(p, G => G.M.c.id);
  check('a copy that is kept beside it finds the files that are here', second !== binned && (await shown(second)));
  await G(p, async (G, id) => (await G.dropCase(id), 1), second);
  await give(p, JSON.stringify({ ...JSON.parse(mine), id: second }));
  await gave(p);
  const third = await G(p, G => G.M.c.id);
  check('so does one of a case that is in the bin', third !== second && (await shown(third)));
  /* an article put into a note */
  const long = await G(p, async G => {
    const a = G.add('org', 'With an article'),
      b = G.add('org', 'Another'),
      e = G.connect(a, b, 'owns');
    a.note = e.note = 'word '.repeat(10000);
    G.changed();
    await G.flush();
    const id = G.M.c.id;
    await G.fresh();
    await G.open(id);
    return [G.M.c.nodes.find(n => n.label === a.label).note.length, G.M.c.edges.find(x => x.note).note.length];
  });
  check(
    'a long note is not cut when the case is opened again',
    long.join() === '49999,49999' || long.join() === '50000,50000',
    long,
  );
  /* no room left */
  const full = await G(
    p,
    async (G, [id, text]) => {
      const real = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v, ...a) {
        if (v.blob) throw new DOMException('no room', 'QuotaExceededError');
        return real.call(this, v, ...a);
      };
      const count = async () => [(await G.cases()).length, (await G.dropped()).length],
        was = await count(),
        said = await G.putCase({ ...JSON.parse(text), id, name: 'Other' }, 'instead').catch(e => e.message);
      IDBObjectStore.prototype.put = real;
      return { said, was, now: await count(), name: (await G.cases()).find(c => c.id === id).name };
    },
    [binned, mine],
  );
  check('without room for its evidence nothing is replaced, and it says so', /was not replaced.*no room left/.test(full.said) && full.was.join() === full.now.join() && full.name !== 'Other', full); // prettier-ignore
};

const off = async () => {
  const ctx = await context(br, { kept: true }),
    { p, errs } = await open(ctx, base, '#/investigate/graph');
  all.push([ctx, errs]);
  await p.waitForSelector('#view .panel', { timeout: 30000 });
  await sample(p);
  const place = p.locator('.chips .chip[data-k=place]'),
    was = await G(p, G => G.flush().then(() => G.M.c.updated));
  await place.click();
  await p.waitForSelector('.chips .chip[data-k=place][aria-pressed=false]');
  await G(p, G => G.flush());
  check('how a case is looked at does not make it newer', (await G(p, G => G.M.c.updated)) === was);
  await p.reload();
  await place.waitFor();
  check('a kind that was switched off stays off after a reload', (await place.getAttribute('aria-pressed')) === 'false');
  await page(p, 'Report');
  await p.waitForSelector('.report .graphpic img');
  let t = await p.innerText('.report');
  check(
    'the report leaves it out and says so',
    !/Valletta/.test(t) && /everything of the kind Place, which is switched off/.test(t),
  );
  const small = await p.getAttribute('.report .graphpic img', 'src');
  await p.click('label:has-text("With the kinds switched off") input');
  await p.waitForFunction(() => /Valletta/.test(document.querySelector('.report')?.innerText));
  await p.waitForSelector('.report .graphpic img');
  t = await p.innerText('.report');
  check('or brings it in, with the picture', !/switched off on/.test(t) && (await p.getAttribute('.report .graphpic img', 'src')) !== small); // prettier-ignore
  // items of that kind that come meanwhile get a place when the kind is shown again
  await p.evaluate(() => (location.hash = '#/investigate/graph'));
  await place.waitFor();
  await G(p, G => {
    G.step('x');
    for (const t of ['Geneva', 'Zurich', 'Basel']) G.add('place', t);
    G.changed();
  });
  await place.click();
  await until(p, async () => {
    const { M } = await import('./js/inv/model.js'),
      l = M.c.nodes;
    return !M.c.kindsOff.length && l.every((a, i) => l.every((b, j) => i === j || Math.hypot(a.x - b.x, a.y - b.y) > 30));
  });
  check('shown again, everything has a place', true);
};

const sizes = async () => {
  const p = await start(),
    wide = () =>
      G(p, G => {
        const [x, y] = ['x', 'y'].map(k => G.M.c.nodes.map(n => n[k]));
        return Math.max(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y));
      });
  for (const n of [500, 1500]) {
    const o = { id: 'HB-BIG-' + n, name: 'big', nodes: [], edges: [] };
    for (let i = 0; i < n; i++) o.nodes.push({ id: 'n' + i, kind: 'org', label: 'Item ' + i });
    for (let i = 1; i < n; i++)
      o.edges.push({ id: 'e' + i, a: 'n' + (i % 11 ? i - (i % 11) : i >> 3), b: 'n' + i, label: 'owns' });
    await give(p, JSON.stringify(o));
    await gave(p);
    // it ends up far smaller than the million steps that items on one spot flew apart
    await until(
      p,
      async n => {
        const { M } = await import('./js/inv/model.js');
        return M.c.nodes.length === n && Math.abs(M.c.nodes[1].x - M.c.nodes[2].x) > 1;
      },
      n,
    );
    const w = await wide();
    check(`${n} items without a place are arranged, not thrown apart`, w > 500 && w < 200 * Math.sqrt(n), w);
  }
  await sample(p);
  const at = () =>
    p.evaluate(() => {
      const c = document.querySelector('.gcan canvas'),
        g = c.getContext('2d'),
        d = g.getImageData(0, 0, c.width, c.height).data,
        rim = [0, 0];
      // nothing may be drawn on the very rim
      for (let x = 0; x < c.width; x++) for (const [k, y] of [0, c.height - 1].entries()) if (d[(y * c.width + x) * 4 + 3] > 40) rim[k]++; // prettier-ignore
      return { rim, h: c.height };
    });
  await until(p, async () => (await import('./js/inv/model.js')).M.c.id === 'HB-EXAMPLE');
  await p.click('.gbar button:text-is("Fit")');
  const tall = await at();
  await p.setViewportSize({ width: 1360, height: 560 });
  await p.waitForFunction(h => document.querySelector('.gcan canvas').height < h - 100, tall.h);
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const low = await at();
  check('a lower window still shows the whole graph', low.rim[0] + low.rim[1] === 0, [tall, low]);
};

const undo = async () => {
  for (const [name, opts] of [
    ['desktop', undefined],
    ['phone', phone],
  ]) {
    const p = await start(opts),
      r = await G(p, async G => {
        const o = { id: 'HB-UNDO', name: 'big', nodes: [], edges: [] };
        for (let i = 0; i < 2000; i++)
          o.nodes.push({ id: 'n' + i, kind: 'org', label: 'Żółć ' + i, x: (i % 50) * 90, y: Math.floor(i / 50) * 90, facts: { A: 'value '.repeat(60) } }); // prettier-ignore
        await G.load(o);
        for (let i = 0; i < 70; i++) {
          G.step('note ' + i);
          G.M.c.nodes[i].note = 'n' + i;
          G.changed();
        }
        const small = G.undoSize();
        let k = 0;
        while (G.back()) k++;
        const left = G.M.c.nodes.filter(n => n.note).length;
        while (G.forth());
        const again = G.M.c.nodes.filter(n => n.note).length;
        // and steps that change everything
        for (let i = 0; i < 20; i++) {
          G.step('all ' + i);
          for (const n of G.M.c.nodes) n.note = `${i} ${n.id} ${'я'.repeat(300)}`;
          G.changed();
        }
        return { small, k, left, again, large: G.undoSize() };
      });
    check(`${name}: 60 small steps of a large case take little room`, r.small.steps === 60 && r.small.bytes < 9e6, r.small);
    check(`${name}: all of them can be taken back and done again`, r.k === 60 && r.left === 10 && r.again === 70, r);
    check(
      `${name}: large steps stay within the limit, and some can always be taken back`,
      r.large.bytes <= r.large.room && r.large.steps >= 2 && r.large.room === (opts ? 1e7 : 6e7),
      r.large,
    );
  }
};
await together([spans, twice, proof, off, sizes, undo], e =>
  check('no step fails', false, e.stack.split('\n').slice(0, 4).join(' ')),
);
for (const [ctx, errs] of all) {
  check('no page errors', !errs.length, errs.slice(0, 3));
  await ctx.close();
}
await br.close();
close();
done();
