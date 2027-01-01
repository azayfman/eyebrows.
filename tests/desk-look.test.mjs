// What the graph looks like from afar, links that can be changed, questions with a condition, and what only shares a name.
import { serve, browser, context, open, checks, together, phone, SLOW } from './lib.mjs';
const { check, done } = checks('desk-look'),
  { base, close } = await serve(),
  br = await browser();
const start = async opts => {
  const ctx = await context(br, opts);
  // writes down how large the words and how wide the lines come out on the screen
  await ctx.addInitScript(() => {
    const C = CanvasRenderingContext2D.prototype,
      { fillText, stroke, clearRect } = C,
      zoom = c => c.getTransform().a / (Math.min(2, devicePixelRatio) || 1);
    window.seen = { names: [], lines: [] };
    C.clearRect = function (...a) {
      window.seen = { names: [], lines: [], dashes: 0 };
      return clearRect.apply(this, a);
    };
    C.fillText = function (t, ...a) {
      window.seen.names.push([t, parseFloat(/([\d.]+)px/.exec(this.font)[1]) * zoom(this)]);
      return fillText.call(this, t, ...a);
    };
    C.stroke = function (...a) {
      if (!a.length) window.seen.lines.push(this.lineWidth * zoom(this));
      if (this.getLineDash().length) window.seen.dashes++;
      return stroke.apply(this, a);
    };
  });
  const { p, errs } = await open(ctx, base, '#/investigate/graph');
  await p.waitForSelector('.gcan canvas', { timeout: 20000 });
  return { ctx, p, errs };
};
/** A net of so many companies, spread out evenly, and shown as a whole. */
const net = (p, many) =>
  p.evaluate(async many => {
    const G = await import('./js/inv/model.js');
    await G.fresh();
    const w = Math.ceil(Math.sqrt(many * 1.6)),
      l = Array.from({ length: many }, (_, i) =>
        Object.assign(G.add('org', `Company number ${i} Ltd`, { by: 'Register' }), {
          x: (i % w) * 165,
          y: Math.floor(i / w) * 120,
        }),
      );
    l.slice(1).forEach((n, i) => G.connect(l[Math.floor(i / 5)], n, 'owns', { by: 'Register', c: 1 + (i % 3) }));
    G.M.c.hand = true;
    const id = G.M.c.id;
    G.changed();
    await G.fresh();
    await G.open(id); // opened again, everything stays where it is
    // as many pictures as it takes to have all names and lines on it
    for (let was, i = 0; i < 40 && !(was === window.seen.names.length && was); i++) {
      was = window.seen.names.length;
      await new Promise(r => setTimeout(r, 300));
    }
    return window.seen;
  }, many);

/** Asks again and again until the answer fits, and gives the last one. */
const until = async (ask, fits, seconds = 8) => {
  let a = await ask();
  for (const end = Date.now() + seconds * 1000 * SLOW; !fits(a) && Date.now() < end; a = await ask())
    await new Promise(r => setTimeout(r, 100));
  return a;
};
const jobs = [
  /* from afar */
  async () => {
    const { ctx, p, errs } = await start();
    for (const [many, least] of [
      [30, 20],
      [120, 25],
      [500, 8], // hardly any room is left between so many: the most linked ones have their names
    ]) {
      const s = await net(p, many),
        small = Math.min(...s.names.map(x => x[1])),
        thin = Math.min(...s.lines);
      check(`${many} items: names are at least 12 px high`, s.names.length >= least && small > 11.9, [s.names.length, small]);
      check(`${many} items: lines are at least 0.75 px wide`, thin >= 0.74, thin);
      check(`${many} items: a name match is still dotted`, s.dashes > 0, s.dashes);
      if (many === 500)
        check(
          'the most linked item has its name',
          s.names.some(x => x[0].startsWith('Company number 1 ')),
          s.names.slice(0, 5),
        );
    }
    check('from afar without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* on a phone */
  async () => {
    const { ctx, p, errs } = await start(phone);
    const s = await net(p, 66),
      small = Math.min(...s.names.map(x => x[1])),
      size = () => p.evaluate(() => document.querySelector('.gcan').getBoundingClientRect().height),
      was = await size();
    check('phone: names that fit are written, 11 px high', s.names.length >= 10 && small > 10.9, [s.names.length, small]);
    check('phone: the picture has more than half of the screen', was > 330, was);
    check('phone: the arrangements are one button', !(await p.locator('.gbar .seg').isVisible()));
    await p.locator('.laym').tap();
    await p.locator('.menu button:has-text("Circle")').tap();
    const how = await until(
      () => p.evaluate(async () => (await import('./js/inv/model.js')).M.c.layout),
      x => x === 'circle',
    );
    check('phone: and its menu arranges', how === 'circle', how);
    await p.locator('.fullb').tap();
    const full = await until(size, x => x > 560);
    check('phone: full screen gives the picture nearly all of it', full > 560, full);
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.pick([G.M.c.nodes[0].id]);
    });
    await p.locator('.selbar button:text-is("Details")').tap();
    const out = await until(
      async () => [await size(), await p.locator('.itemnote').isVisible()],
      ([x, y]) => x === was && y,
    );
    check('phone: Details leads out of it to the item', out[0] === was && out[1], [was, out]);
    check('phone without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* links */
  async () => {
    const { ctx, p, errs } = await start();
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      const at = ['Acme Ltd', 'Beta Ltd'].map((l, i) => Object.assign(G.add('org', l), { x: i * 300, y: 0 }));
      G.connect(at[0], at[1], 'linked to', { c: 1, by: 'Register', via: 'reg', about: { From: '2015' } });
      G.M.c.hand = true;
      const id = G.M.c.id;
      G.changed();
      await G.fresh();
      await G.open(id);
    });
    const box = await p.locator('.gcan canvas').boundingBox(),
      d = p.locator('dialog');
    await until(
      async () => {
        await p.mouse.click(box.x + box.width / 2 - 20, box.y + box.height / 2 - 5); // near the line, between the two
        await p.waitForTimeout(200);
        return d.isVisible();
      },
      x => x,
    );
    check('a press on a line opens a form for it', /Change this link/.test(await d.innerText()));
    await d.locator('label:has-text("Words on the link") input').fill('director of');
    await d.locator('label:has-text("How sure") select').selectOption('3');
    await d.locator('label:has-text("I checked this") input').check();
    await d.locator('label:has-text("other way round") input').check();
    await d.locator('label:has-text("Until") input').fill('sometime');
    await d.locator('textarea').fill('Seen in the yearbook');
    await d.locator('button:text-is("Save")').click();
    check('a date that cannot be read is told', /not a date/.test(await d.innerText()));
    await d.locator('label:has-text("Until") input').fill('2020');
    await d.locator('button:text-is("Save")').click();
    await d.waitFor({ state: 'detached' });
    const e = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { put2graph } = await import('./js/inv/jobs.js'),
        e = G.M.c.edges[0],
        out = {
          say: `${G.node(e.a).label} ${e.label} ${G.node(e.b).label}`,
          c: e.c,
          by: G.sources(e),
          f: { ...e.facts },
          note: e.note,
          sure: G.sureOf(e),
        };
      // the lookup runs again
      put2graph(
        G.find('org', 'Acme Ltd'),
        { items: [{ kind: 'org', label: 'Beta Ltd', rel: 'linked to', c: 1, about: { From: '2015', Until: '2017' } }] },
        { id: 'reg', src: 'Register' },
      );
      G.changed();
      return { ...out, after: G.M.c.edges.map(e => [e.label, e.c, e.facts.Until]) };
    });
    check(
      'a press on a line changes its words, sureness, dates, note and direction, and keeps its source',
      e.say === 'Beta Ltd director of Acme Ltd' &&
        e.c === 3 &&
        e.by.join() === 'Register' &&
        e.f.From === '2015' &&
        e.f.Until === '2020' &&
        e.note === 'Seen in the yearbook' &&
        /checked by you/.test(e.sure),
      e,
    );
    check(
      'the lookup that gave it does not draw it a second time or change it back',
      JSON.stringify(e.after) === '[["director of",3,"2020"]]',
      e.after,
    );
    // from the row, and away with a way back
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      G.pick([G.find('org', 'Acme Ltd').id]);
    });
    await p.click('.lline button:text-is("Change")');
    await p.click('dialog button:text-is("Remove link")');
    const none = await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.edges.length);
    await p.click('#toasts button:text-is("Undo")');
    const one = await p.evaluate(async () => (await import('./js/inv/model.js')).M.c.edges.length);
    check('the row of a link opens the form too, and a removed link comes back with Undo', none === 0 && one === 1, [none, one]);
    check('links without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* the side: note first, and not a wall of links */
  async () => {
    const { ctx, p, errs } = await start();
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      const a = G.add('org', 'Acme Ltd');
      for (let i = 0; i < 60; i++) G.add('org', `Daughter ${i} Ltd`, { by: 'Register' }, { node: a, rel: 'owns' });
      G.changed();
      G.pick([a.id]);
    });
    await p.waitForSelector('.lline');
    const y = await p.evaluate(() => {
      const top = document.querySelector('.seltitle').getBoundingClientRect(),
        note = document.querySelector('.itemnote').getBoundingClientRect();
      return [
        note.top - top.bottom,
        document.querySelectorAll('.lline').length,
        document.querySelector('.seltitle').closest('.panel').offsetHeight,
      ];
    });
    check('the note is right under the name, with 8 links at first', y[0] < 30 && y[1] === 8 && y[2] < 1400, y);
    await p.click('button:text-is("Show all 61"), button:text-is("Show all 60")');
    check('and the rest with one press', (await p.locator('.lline').count()) === 60);
    check('side without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* countries written in two letters, parts of a kind, and who owns whom */
  async () => {
    const { ctx, p, errs } = await start();
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { plain } = await import('./js/inv/questions.js'),
        main = G.add('org', 'Example Energy ASA', { facts: { 'Registered in': 'NO' } }),
        firm = (label, land, by = 'GLEIF') =>
          G.add('org', label, { facts: { 'Registered in': land }, by }, { node: main, rel: 'owns', c: 2 });
      firm('EXAMPLE ENERGY ARGENTINA AS', 'NO');
      firm('EXAMPLE ENERGY INSURANCE AS', 'NO');
      firm('EXAMPLE ENERGY UK LIMITED', 'GB');
      firm('EXAMPLE ENERGY HOLDINGS INC.', 'US-DE');
      firm('EXAMPLE ENERGY DEUTSCHLAND GMBH', 'DE');
      firm('EXAMPLE ENERGY INDIA LIMITED', 'IN');
      G.add('org', 'Example Energy (Norway 123456789)', { facts: { 'Company number': 'NO 123456789' }, by: 'Norway' });
      G.add('org', 'Example Supply', { facts: { Address: 'Santa Fe, New Mexico' }, by: 'Register' });
      G.add('org', 'Example Works', { facts: { Address: 'Gary, Indiana' }, by: 'Register' });
      for (const [l, rel] of [
        ['Ann Example', 'has director'],
        ['Bob Example', 'has adviser'],
      ])
        // prettier-ignore
        G.add('person', l, { by: 'Register' }, { node: main, rel, c: 3 });
      G.add('domain', 'example.org');
      G.add('domain', 'shop.example.org');
      G.changed();
      return Object.fromEntries(
        [
          'Which companies are in Norway?',
          'Which companies are registered in Norway?',
          'Which companies are in the United States?',
          'Which companies are in the US?',
          'Which companies are in Germany?',
          'Which companies are in the UK?',
          'Which companies are in India?',
          'Which companies are in Mexico?',
          'Which companies are in New Mexico?',
          'Which companies are in Delaware?',
          'Which companies are in insurance?',
          'Show all women',
          'How many men are there?',
          'How many people are there?',
          'How many subdomains are there?',
          'Which companies are owned by Example Energy ASA?',
          'Which companies own Example Energy ASA?',
          'Which companies are linked?',
          'Which company has the most employees?',
        ].map(t => [t, plain(t)]),
      );
    });
    const is = (t, start, sure, name = t) => {
      const a = r[t];
      check(name, a.sure === sure && start.test(a.t) && !/ {2}|“”/.test(a.t), a);
    };
    is('Which companies are in Norway?', /^4 of 10 /, true, 'two letters that stand alone are a country');
    is('Which companies are registered in Norway?', /^4 of 10 /, true);
    is('Which companies are in the United States?', /^3 of 10 [^]*HOLDINGS[^]*Supply[^]*Works/, true);
    is('Which companies are in the US?', /^3 of 10 /, true);
    is('Which companies are in Germany?', /^1 of 10 [^]*DEUTSCHLAND/, true, 'US-DE is Delaware and DE is Germany');
    is('Which companies are in the UK?', /^1 of 10 [^]*UK LIMITED/, true);
    is('Which companies are in India?', /^1 of 10 [^]*INDIA LIMITED/, true, 'Indiana is not India');
    is('Which companies are in Mexico?', /not answered/, false, 'New Mexico is not Mexico');
    is('Which companies are in New Mexico?', /^1 of 10 [^]*“New Mexico”[^]*Supply/, true);
    is('Which companies are in Delaware?', /^1 of 10 [^]*HOLDINGS/, true);
    is('Which companies are in insurance?', /^1 of 10 /, true, '“in” is about the company, not about one it is linked to');
    is('Show all women', /not answered/, false, 'all people are not the answer to a question for women');
    is('How many men are there?', /not answered/, false);
    is('How many people are there?', /^2 items/, true);
    is('How many subdomains are there?', /^1 of 2 /, true);
    is('Which companies are owned by Example Energy ASA?', /^6 of 6 [^]*Example Energy ASA owns EXAMPLE ENERGY/, true);
    is('Which companies own Example Energy ASA?', /not answered[^]*other way round/, false);
    is('Which companies are linked?', /not answered/, false);
    is('Which company has the most employees?', /not answered[^]*“most”/, false);

    /* the law of a part of a country, as the registers' codes are written out */
    const parts = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { plain } = await import('./js/inv/questions.js'),
        { law, stateLaw } = await import('./js/inv/companies.js');
      await G.fresh();
      for (const [l, x] of [
        ['Example One', law('CA-ON')],
        ['Example Two', law('US-DE')],
        ['Example Three', law('AE-DU')],
        ['Example Four', stateLaw('GA')],
        ['Example Five', 'Georgia'],
      ])
        G.add('org', l, { facts: { 'Registered in': x }, by: 'Register' });
      G.changed();
      return Object.fromEntries(
        ['Canada', 'Ontario', 'Germany', 'the United States', 'Dubai', 'Georgia'].map(x => [
          x,
          plain(`Which companies are in ${x}?`),
        ]),
      );
    });
    check(
      'a part of a country is found by its own name and by that of its country',
      /^1 of 5 [^]*\nExample One$/.test(parts.Canada.t) &&
        /^1 of 5 [^]*\nExample One$/.test(parts.Ontario.t) &&
        /^1 of 5 [^]*\nExample Three$/.test(parts.Dubai.t) &&
        /^2 of 5 [^]*\nExample Two\nExample Four$/.test(parts['the United States'].t) &&
        !/Example/.test(parts.Germany.t),
      parts,
    );
    check(
      'the country Georgia and the US state are both offered, as the question can mean either',
      !parts.Georgia.sure && /can mean a US state or a country: Example Four; Example Five\./.test(parts.Georgia.t),
      parts.Georgia,
    );

    /* a source is not a place, a name is not an address, and “CEO of Siemens France” may live anywhere */
    const w = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { learnPlaces } = await import('./js/inv/kinds.js'),
        { plain, brief } = await import('./js/inv/questions.js'),
        by = 'Norway (Brønnøysund registers)';
      await learnPlaces(9000);
      await G.fresh();
      const main = G.add('org', 'Example Shipping ASA', { facts: { 'Registered in': 'NO' }, by: 'GLEIF' }),
        who = (label, facts, from = by) => G.add('person', label, { facts, by: from }, { node: main, rel: 'has director', c: 3 });
      who('Ann Example', { Born: '1956' });
      who('Michael Jordan', { Born: '1963' });
      who('Jack London', { Born: '1970' });
      who('Cleo Example', { Described: 'CEO of Example France' }, 'LittleSis');
      const two = who('Dora Example', { Born: '1971' });
      G.putFact(two, 'Born', '1972', 'Singapore (ACRA)'); // stands under “Born (Singapore (ACRA))”
      G.add('org', 'Example Argentina AS', { facts: { 'Registered in': 'NO' }, by: 'GLEIF' });
      G.add('org', 'Example Page Ltd', { by: 'Register', url: 'https://www.example.co.uk/norway' });
      G.add('org', 'Example Bank', { facts: { State: 'DE' }, by: 'Register' });
      G.changed();
      const go = l => Object.fromEntries(l.map(t => [t, plain(t)])),
        first = go([
          'Which people are in Norway?',
          'Which people live in Norway?',
          'How many people are from Norway?',
          'List all people in Norway',
          'Which people are in Singapore?',
          'Which people are in Jordan?',
          'Which people live in London?',
          'Which people are in France?',
          'Which people are from the Brønnøysund registers?',
          'Which people are from the Norway (Brønnøysund registers)?',
          'How many people are linked by LittleSis?',
          'Which people are from LittleSis?',
          'Which companies are in Norway?',
          'Which companies are in Argentina?',
          'Which companies are in the UK?',
          'Which companies are in Delaware?',
          'Which companies are in Germany?',
          'How many links are from Norway?',
          'Who is the most linked person in Norway?',
        ]);
      // now something is known about the places
      const land = G.add('country', 'Norway');
      G.connect(G.find('person', 'Ann Example'), land, 'lives in');
      G.connect(two, land, 'formerly lived in');
      who('Eva Example', { 'Place of birth': 'Bergen, Norway' });
      who('Finn Example', { Address: 'Storgata 1, Oslo, Norway', Born: '1980' });
      G.changed();
      return {
        first,
        then: go([
          'Which people are in Norway?',
          'Which people are from Norway?',
          'Which people were born in Norway?',
          'Which people are in Oslo?',
        ]),
        brief: JSON.parse(brief()).items.find(x => x.name === 'Ann Example'),
      };
    });
    const where = (o, t, start, sure, name = t) =>
        check(name, o[t].sure === sure && start.test(o[t].t) && !/ {2}|“”/.test(o[t].t), o[t]),
      silent =
        /^This was not answered[^]*nothing about them mentions “Norway”[^]*only in the name of a source, Norway \(Brønnøysund registers\), for 4 of them/;
    where(w.first, 'Which people are in Norway?', silent, false, 'whom a register of Norway names need not be in Norway');
    where(w.first, 'Which people live in Norway?', silent, false);
    where(w.first, 'How many people are from Norway?', silent, false);
    where(w.first, 'List all people in Norway', silent, false);
    where(
      w.first,
      'Which people are in Singapore?',
      /^This was not answered/,
      false,
      'nor is the source of a second answer a place',
    );
    where(
      w.first,
      'Which people are in Jordan?',
      /not answered[^]*in another way[^]*Michael Jordan\.$/,
      false,
      'a family name is no country',
    );
    where(w.first, 'Which people live in London?', /not answered[^]*in another way[^]*Jack London\.$/, false, 'nor a town');
    where(w.first, 'Which people are in France?', /not answered[^]*in another way[^]*Cleo Example\.$/, false);
    where(
      w.first,
      'Which people are from the Brønnøysund registers?',
      /^4 of 5 /,
      true,
      'a source that is asked for by its name counts',
    );
    where(w.first, 'Which people are from the Norway (Brønnøysund registers)?', /^4 of 5 /, true);
    where(w.first, 'How many people are linked by LittleSis?', /^1 of 5 /, true);
    where(w.first, 'Which people are from LittleSis?', /^1 of 5 [^]*Cleo/, true);
    where(w.first, 'Which companies are in Norway?', /^2 of 4 [^]*Shipping[^]*Argentina/, true);
    where(w.first, 'Which companies are in Argentina?', /not answered[^]*in another way[^]*Argentina AS\.$/, false);
    where(w.first, 'Which companies are in the UK?', /not answered/, false, 'a web address is no place either');
    where(w.first, 'Which companies are in Delaware?', /^1 of 4 [^]*Example Bank$/, true, 'DE as a state is Delaware');
    where(w.first, 'Which companies are in Germany?', /not answered/, false, 'and not Germany');
    where(w.first, 'How many links are from Norway?', /^0 links /, false);
    where(w.first, 'Who is the most linked person in Norway?', /Not used[^]*“Norway”/, false);
    where(
      w.then,
      'Which people are in Norway?',
      /^2 of 7 [^]*\nAnn Example\nFinn Example\n2 more mention “Norway” in another way[^]*Dora Example; Eva Example\.$/,
      false,
      'who lives there or has an address there is found, and who left it or was only born there is not',
    );
    where(
      w.then,
      'Which people are from Norway?',
      /^3 of 7 [^]*\nAnn Example\nEva Example\nFinn Example\n1 more mentions/,
      false,
    );
    where(w.then, 'Which people were born in Norway?', /^1 of 7 [^]*\nEva Example\n/, false);
    where(w.then, 'Which people are in Oslo?', /^1 of 7 [^]*\nFinn Example$/, true);
    check(
      'what Claude reads says source, and not from',
      w.brief.source === 'Norway (Brønnøysund registers)' && !w.brief.from,
      w.brief,
    );
    check('questions without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* messages leave the questions free */
  async () => {
    for (const [what, opts] of [
      ['a large window', { viewport: { width: 1440, height: 900 } }],
      ['a phone', phone],
    ]) {
      const { ctx, p, errs } = await start(opts);
      await p.evaluate(async () => {
        const G = await import('./js/inv/model.js'),
          { toast } = await import('./js/core/dom.js');
        G.add('org', 'Example Ltd');
        G.add('person', 'Ann Example');
        G.changed();
        toast('Public figure profile: nothing new. ' + 'The one of this name there is somebody else. '.repeat(3), 'stay');
      });
      /** Whether a press in the middle of it reaches it, once it is on the screen. */
      const free = sel =>
        until(
          () =>
            p.evaluate(sel => {
              const el = document.querySelector(sel);
              el.scrollIntoView({ block: 'nearest' });
              const r = el.getBoundingClientRect(),
                hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
                toast = document.querySelector('#toasts').getBoundingClientRect();
              return { ok: el.contains(hit), toast: [toast.top, toast.bottom], at: [r.top, r.bottom] };
            }, sel),
          a => a.ok,
          4,
        );
      const field = await free('.ask input'),
        ask = await free('.ask button');
      check(`${what}: a message does not lie over the field for questions`, field.ok && ask.ok, [field, ask]);
      check(`${what}: it is still on the screen`, ask.toast[0] >= 0 && ask.toast[1] > ask.toast[0] + 20, ask.toast);
      await p.fill('.ask input', 'How many people are there?');
      await p.click('.ask button:text-is("Ask")');
      await p.locator('.qa .answer').waitFor();
      const answer = await free('.qa .answer');
      check(`${what}: nor over the answer`, answer.ok, answer);
      check(`${what}: messages without errors`, !errs.length, errs.join(' | '));
      await ctx.close();
    }
  },
  /* questions with a condition, and what only shares a name */
  async () => {
    const { ctx, p, errs } = await start();
    const r = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        { plain } = await import('./js/inv/questions.js'),
        { events } = await import('./js/inv/timeline.js'),
        { itemRows } = await import('./js/inv/files.js');
      const main = G.add('org', 'Acme AG');
      const add = (kind, label, facts, rel, c, by = 'Register') => G.add(kind, label, { facts, by }, { node: main, rel, c });
      add('org', 'ACME AS (Oslo, NO)', { 'Entity status': 'Active', Registered: '1990-01-02' }, 'may be', 1);
      add('org', 'Acme Norge (Norway 123)', { 'Entity status': 'Inactive', Registered: '1991-01-02' }, 'may be', 1);
      const bank = add('org', 'Acme Bank', { Country: 'Germany', Founded: '1950-01-02' }, 'owns', 3);
      add('person', 'Ann Example', {}, 'has director', 3, 'LittleSis');
      const bob = add('person', 'Bob Example', { Employer: 'Bayer AG' }, 'has director', 3);
      G.connect(bob, bank, 'worked at', { c: 2, by: 'Wikidata' });
      G.changed();
      // writing something down about a name match does not make it the right one
      const norge = G.find('org', 'Acme Norge (Norway 123)');
      G.putFact(norge, 'To do', 'ask them');
      G.rename(norge, 'Acme Norge, the office (Norway 123)');
      G.changed();
      const q = {};
      for (const t of [
        'Which companies are in Norway?',
        'What companies are inactive?',
        'List persons who worked at Bayer',
        'How many people are linked by LittleSis?',
        'Which companies are in Peru?',
        'Which companies were founded after 2020?',
        'Which companies are in Germany or Norway?',
        'How many companies are there?',
        'Which companies are not in Norway?',
      ])
        q[t] = plain(t);
      return {
        q,
        dates: events().map(e => [e.iso, e.unsure]),
        rows: itemRows(G.M.c).map(x => [x[2], x.at(-1)]),
        n: G.unsure().size,
      };
    });
    const { q } = r,
      a = Object.values(q);
    check(
      '“in Norway” counts only those of which it is known, by name or by its letters',
      /^2 of 4 items.*mention “norway”/i.test(a[0].t) && a[0].sure && !/Bank/.test(a[0].t),
      a[0],
    );
    check('“inactive” is searched in the details', /^1 of 4/.test(a[1].t) && /Norge/.test(a[1].t), a[1]);
    check('“worked at Bayer”', /^1 of 2/.test(a[2].t) && /Bob/.test(a[2].t), a[2]);
    check('“linked by LittleSis” looks at the sources', /^1 of 2/.test(a[3].t), a[3]);
    check(
      'a word that nothing is known about gives no number that looks like an answer',
      a[4].sure === false && /not answered/.test(a[4].t),
      a[4],
    );
    check('“after 2020” is said to be left out, and Claude is asked', a[5].sure === false && /after/.test(a[5].t), a[5]);
    check('“or” takes either', /^3 of 4/.test(a[6].t), a[6]);
    check('a plain count stays a plain count', /^4 items/.test(a[7].t) && a[7].sure, a[7]);
    check('“not” is never answered the wrong way round as if it were sure', a[8].sure === false, a[8]);
    check(
      'dates and rows of companies that only share the name are marked',
      r.n === 2 && r.dates.filter(x => x[1]).length === 2 && r.rows.filter(x => /not confirmed/.test(x[1])).length === 2,
      r,
    );
    await p.evaluate(() => {
      location.hash = '#/investigate/case';
    });
    await p.click('.casetab [role=tab]:text-is("Timeline")');
    const out = p.locator('.caseout'),
      tick = out.locator('label:has-text("only share a name") input');
    await tick.waitFor();
    const t1 = await out.innerText();
    await tick.check();
    const t2 = await until(
      () => out.innerText(),
      t => /1990-01-02/.test(t),
    );
    check(
      'the timeline leaves them out until asked, and marks them then',
      !/1990-01-02/.test(t1) && /1950-01-02/.test(t1) && /1990-01-02[\s\S]*Not confirmed/i.test(t2),
      [t1, t2],
    );
    await p.click('.casetab [role=tab]:text-is("Report")');
    const r1 = await p.innerText('.report');
    await out.locator('label:has-text("With name matches") input').check();
    const r2 = await until(
      () => p.innerText('.report'),
      t => /2 Jan 1990/.test(t),
    );
    check(
      'and so does the report',
      /2 items are left out/.test(r1) &&
        !/2 Jan 1990/.test(r1.split('Timeline')[1] || '') &&
        /ACME AS \(Oslo, NO\) \(not confirmed/.test(r2) &&
        /2 Jan 1990/.test(r2),
      r1.slice(0, 1500),
    );
    check('questions without errors', !errs.length, errs.join(' | '));
    await ctx.close();
  },
  /* the rows of the lookups, and where an answer comes to stand on a phone */
  ...[phone, { viewport: { width: 1280, height: 800 } }].map(size => async () => {
    const small = size === phone,
      on = small ? 'phone' : 'desktop',
      { ctx, p, errs } = await start(size);
    await p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      await G.fresh();
      for (let i = 0; i < 13; i++)
        G.add('org', `Example ${i} AS`, { by: 'Register', facts: { Address: i % 4 ? 'Berlin, Germany' : 'Oslo, Norway' } });
      G.pick([G.M.c.nodes[0].id]);
      G.changed();
    });
    const tab = name => p.locator('.sheet button', { hasText: name }).click();
    if (small) await tab('Lookups');
    await p.locator('.lookgrp .look', { hasText: 'Sanctions' }).waitFor();
    const rows = await p.evaluate(() =>
        [...document.querySelectorAll('.lookgrp .look')]
          .filter(x => x.offsetHeight)
          .map(x => [x.textContent, ...['.t', 'small'].map(s => Math.round(x.querySelector(s)?.getBoundingClientRect().width))]),
      ),
      thin = rows.filter(([, name, from]) => name < from);
    check(`${on}: the name of a lookup has more room than its sources`, rows.length > 10 && !thin.length, thin);
    if (small)
      for (const [name, top] of [
        ['Add', 150],
        ['Cases', 150],
        ['Selected', 395],
        ['Lookups', 560],
      ]) {
        await p.evaluate(async () => {
          (await import('./js/inv/model.js')).pick([]);
          document.querySelector('.qa').hidden = true;
        });
        await tab(name);
        await p.evaluate(y => {
          document.querySelector('.desk.graph').scrollTop += document.querySelector('.ask').getBoundingClientRect().top - y;
        }, top);
        await p.locator('.ask input').fill('Which companies are in Norway?');
        await p.locator('.ask input').press('Enter');
        const whole = x => /^4 of 13/.test(x.text) && x.a[0] >= x.d[0] - 1 && x.a[1] <= x.d[1] + 1,
          at = await until(
            () =>
              p.evaluate(() => {
                const [a, d] = ['.qa', '.desk.graph'].map(s => document.querySelector(s).getBoundingClientRect());
                return {
                  text: document.querySelector('.qa .answer')?.textContent || '',
                  a: [a.top, a.bottom],
                  d: [d.top, d.bottom],
                };
              }),
            whole,
          );
        check(`phone: the whole answer is on the screen, asked with “${name}” open and the field at ${top}`, whole(at), at);
      }
    if (small) {
      await p.evaluate(async () => {
        const G = await import('./js/inv/model.js');
        for (let i = 0; i < 40; i++)
          G.add('org', `A firm with a rather long name, number ${i}`, { by: 'Register', facts: { Address: 'Bergen, Norway' } });
        G.changed();
      });
      await p.locator('.ask input').fill('Which companies are in Norway?');
      await p.locator('.ask input').press('Enter');
      const free = x => /^44 of 53/.test(x.text) && x.scrolls && x.end[3] <= x.plus[1],
        at = await until(
          () =>
            p.evaluate(() => {
              const q = document.querySelector('.qa'),
                a = q.querySelector('.answer'),
                r = document.createRange(),
                box = x => ['left', 'top', 'right', 'bottom'].map(s => Math.round(x[s]));
              q.scrollTop = q.scrollHeight;
              r.selectNodeContents(a || q);
              return {
                text: a?.textContent || '',
                scrolls: q.scrollHeight > q.clientHeight + 1,
                end: box([...r.getClientRects()].reduce((x, y) => (y.bottom >= x.bottom ? y : x))),
                plus: box(document.querySelector('.plus').getBoundingClientRect()),
              };
            }),
          free,
        );
      check('phone: the end of a long answer can be scrolled to where the round button does not lie over it', free(at), {
        ...at,
        text: at.text.slice(0, 80),
      });
    }
    check(`${on}: rows and answers without errors`, !errs.length, errs.join(' | '));
    await ctx.close();
  }),
];
let broken = '';
await together(jobs, e => (broken += e.stack));
check('nothing broke off', !broken, broken);
await br.close();
close();
done();
