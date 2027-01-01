// Questions about the graph that need no Claude: what is shared, when something was, what rests on a name only, who has most links.
import { serve, browser, context, open, checks, together, phone } from './lib.mjs';
const { check, done } = checks('questions'),
  { base, close } = await serve(),
  br = await browser();
/** A website with its address, what else is at that address, and somebody who only has its name. */
const graph = async () => {
  const G = await import('./js/inv/model.js'),
    site = G.add('domain', 'example.org', {
      by: 'RDAP registry',
      facts: { Registered: '13 Jan 2001', Expires: '13 Jan 2028', Registrar: 'Test Registrar Inc.' },
    }),
    ip = G.add('ip', '192.0.2.7', { by: 'Google Public DNS' }, { node: site, rel: 'points to', c: 3 });
  for (const [name, rel, c, node] of [
    ['cdn.example.net', 'loads from', 3, site],
    ['ns1.example.net', 'uses name server', 3, site],
    ['one.example', 'is the address of', 2, ip],
    ['two.example', 'is the address of', 1, ip],
  ])
    G.add('domain', name, { by: 'Test' }, { node, rel, c });
  G.add('domain', 'other.example', { by: 'You', facts: { Registrar: 'TEST REGISTRAR INC' } });
  G.add('person', 'Ann Example', { by: 'Test' }, { node: site, rel: 'same name as', c: 1 });
  G.add('event', 'Example breach', { by: 'Test', facts: { Date: '2 Dec 2020' } }, { node: site, rel: 'was breached', c: 3 });
  G.changed();
};
await together(
  [
    async () => {
      const ctx = await context(br),
        { p, errs } = await open(ctx, base, '#/investigate/graph');
      await p.waitForSelector('.ask input', { timeout: 20000 });
      await p.evaluate(graph);
      const ask = q => p.evaluate(async q => (await import('./js/inv/questions.js')).plain(q), q),
        is = async (q, fits, sure, not) => {
          const a = await ask(q);
          check(q, !!a && fits.test(a.t) && !!a.sure === sure && !not?.test(a.t), a);
        };
      await is(
        'Which websites share an address?',
        /192\.0\.2\.7: .*example\.org.*one\.example \(likely\).*two\.example \(name/,
        true,
        /cdn|ns1|other/,
      );
      await is('Which websites share an address with one.example?', /^one\.example shares an IP address[^]*example\.org/, true);
      await is('Which websites share a registrar?', /Test Registrar Inc\.: example\.org, other\.example/, true);
      await is('Which websites share a name server?', /^No websites on the graph share a name server/, true);
      await is('Which websites share an address in Norway?', /Not used[^]*“Norway”/, false);
      await is('What do one.example and two.example have in common?', /linked to both[^]*192\.0\.2\.7/, true);
      await is('When was example.org registered?', /^example\.org\nRegistered: 13 Jan 2001$/, true);
      await is('When does example.org expire?', /Expires: 13 Jan 2028$/, true);
      await is('When was example.org hacked?', /Example breach: 2 Dec 2020$/, true);
      await is('When was example.org sold?', /Nothing on the graph says when[^]*“sold”[^]*Registered: 13 Jan 2001/, false);
      await is('Which items are only name matches?', /^2 items hang on a shared name only[^]*Ann Example/, true);
      await is(
        'Which people are only name matches?',
        /^1 item hangs on a shared name only[^]*Ann Example$/,
        true,
        /two\.example/,
      );
      await is('Which links are likely?', /^1 of 7 links is likely\.\n192\.0\.2\.7 is the address of one\.example$/, true);
      await is('What has the most links?', /^1\. example\.org, linked to 5 items\n2\. 192\.0\.2\.7/, true);
      await is('Which website has the most links?', /Of the 6 items[^]*1\. example\.org/, true);
      await is('Who is the registrar of example.org?', /^Registrar: Test Registrar Inc\.$/, true);
      await is('Who owns example.org?', /^Nothing on the graph says “owns” about example\.org/, false);
      await is('What is known about example.org?', /^example\.org \(website\)[^]*Registered: 13 Jan 2001/, true, /Nothing on/);
      check('no errors', !errs.length, errs.join(' | '));
      await ctx.close();
    },
    /* the same words with a “not”, a thing that stands in the details, and words that only look like a detail: whatever is asked, another
       question is never answered as if it were this one */
    async () => {
      const ctx = await context(br),
        { p, errs } = await open(ctx, base, '#/investigate/graph');
      await p.waitForSelector('.ask input', { timeout: 20000 });
      await p.evaluate(async () => {
        const G = await import('./js/inv/model.js'),
          site = G.add('domain', 'example.org', { by: 'RDAP registry', facts: { Registered: '9 Oct 2007' } }),
          ip = G.add('ip', '192.0.2.7', { by: 'DNS' }, { node: site, rel: 'points to', c: 3 }),
          lone = G.add('domain', 'three.example', { by: 'Test' });
        G.add('domain', 'two.example', { by: 'Test' }, { node: ip, rel: 'is the address of', c: 2 });
        G.add('ip', '192.0.2.99', { by: 'DNS' }, { node: lone, rel: 'points to', c: 3 });
        G.add('domain', 'four.example', { by: 'Test' });
        G.add('url', 'https://archive.example/2008/example.org', { by: 'Test' }, { node: site, rel: 'old copy', c: 3 });
        const firm = (label, facts) => G.add('org', label, { by: 'Register', facts }),
          acme = firm('Acme Holdings Ltd', {
            Address: '1 High Street, London',
            Founded: '1990',
            'Email address': 'a@acme.example',
          }),
          gamma = firm('Gamma Ltd', { Address: '2 Low Road, Leeds' }),
          who = (label, at) => G.add('person', label, { by: 'Register' }, at && { node: at, rel: 'has director', c: 3 });
        firm('Beta Ltd', { 'Registered address': '1 HIGH STREET LONDON' });
        firm('Delta Ltd', {});
        who('Ann Example', acme);
        who('Bob Example', acme);
        who('Cy Example', gamma);
        who('Di Example');
        G.changed();
      });
      const rows = [
        // question, what the answer says, whether it is a full one, what it must not say
        [
          'Which websites do not share an address?',
          /^1 of 4 websites [^]*\nthree\.example[^]*no IP address is known: four/,
          false,
          /two|example\.org/,
        ],
        ["Which websites don't share an address?", /^1 of 4 websites [^]*\nthree\.example/, false, /two|example\.org/],
        ['How many websites share an address?', /^2 of 4 websites/, true],
        ['Which people do not share a company?', /^1 of 4 people [^]*\nCy Example[^]*known: Di Example/, false, /Ann|Bob/],
        ['Which people share a company?', /Acme Holdings Ltd: Ann Example, Bob Example$/, true, /Cy/],
        [
          'Which companies share an address?',
          /share an address:\n1 High Street, London: Acme Holdings Ltd, Beta Ltd$/,
          true,
          /Gamma/,
        ],
        ['Which companies do not share an address?', /\nGamma Ltd: 2 Low Road[^]*known: Delta Ltd/, false, /Acme|Beta/],
        ['Which companies share an email address?', /^No organisations on the graph share an email/, true],
        ['Which companies share a phone number?', /^No phone number is known/, false],
        ['Do Acme Holdings Ltd and Beta Ltd share an address?', /^Acme Holdings Ltd and Beta Ltd share an address/, true],
        [
          'Do Acme Holdings Ltd and Gamma Ltd share an address?',
          /share no address on the graph\.\nAcme[^]*\nGamma Ltd: 2 Low/,
          true,
        ],
        ['Do Acme Holdings Ltd and Delta Ltd share an address?', /^No address is known for Delta Ltd/, false],
        ['Which Norwegian websites share an address?', /Not used[^]*“Norwegian”/i, false],
        ['What is the address of Acme Holdings Ltd?', /^Acme Holdings Ltd\nAddress: 1 High Street, London$/, true],
        ['What is the address of example.org?', /192\.0\.2\.7$/, true],
        ['What is the address of Delta Ltd?', /^The graph does not say the address of Delta Ltd/, false],
        ['Where is Gamma Ltd?', /^Gamma Ltd\nAddress: 2 Low Road, Leeds$/, true],
        ['How old is example.org?', /^example\.org\nRegistered: 9 Oct 2007$/, true, /copy/],
        ['How old is Acme Holdings Ltd?', /Founded: 1990$/, true],
        ['How old is Delta Ltd?', /^Nothing on the graph says how old Delta Ltd is/, false],
        ['What is old about example.org?', /come nearest:[^]*old copy/, false],
        ['Is Acme Holdings Ltd older than Beta Ltd?', /Not used[^]*“older”/, false],
        ['Is Ann Example the owner of Acme Holdings Ltd?', /Not used[^]*“owner”/, false],
        ['Is Ann Example the director of Acme Holdings Ltd?', /^1 step:\nAcme Holdings Ltd has director Ann Example$/, true],
        [
          'Which links are not certain?',
          /^1 of 7 links is not certain\.\n192\.0\.2\.7 is the address of two\.example \(likely\)$/,
          true,
        ],
        ['Which companies are not linked to Ann Example?', /^3 of 4 [^]*\nGamma Ltd\nBeta Ltd\nDelta Ltd$/, true, /Acme/],
        ['Which companies have no director?', /^2 of 4 [^]*\nBeta Ltd\nDelta Ltd\n/, false, /Acme|Gamma/],
        ['Who is not a director of Acme Holdings Ltd?', /“not”/, false],
        ['Which items are not linked?', /^4 of 15 items [^]*four\.example/, true],
      ];
      const all = await p.evaluate(
        async l => {
          const { plain } = await import('./js/inv/questions.js');
          return l.map(q => plain(q));
        },
        rows.map(x => x[0]),
      );
      rows.forEach(([q, fits, sure, not], i) => {
        const a = all[i];
        check(q, !!a && fits.test(a.t) && (a.sure !== false) === sure && !not?.test(a.t), a);
      });
      check('no errors with “not”', !errs.length, errs.join(' | '));
      await ctx.close();
    },
    // “who” is only answered with somebody: “Founded: 1990” has the word, and names nobody
    async () => {
      const ctx = await context(br),
        { p, errs } = await open(ctx, base, '#/investigate/graph');
      await p.waitForSelector('.ask input', { timeout: 20000 });
      await p.evaluate(async () => {
        const G = await import('./js/inv/model.js'),
          add = (kind, label, facts, node, rel, c = 3) => G.add(kind, label, { by: 'Register', facts }, node && { node, rel, c }),
          bought = add('domain', 'bought.example', {
            Registered: '9 Oct 2007',
            'Last changed': '7 Sept 2026',
            'Runs at': 'Host Example Inc., Norway',
            'Registrar (sold the name)': 'Names Example Inc.',
            'Other sites on its server': 'at least 47',
          }),
          held = add('domain', 'held.example', { Registered: '1 Feb 2015', Server: 'Hosting Example Ltd' }),
          more = add('domain', 'more.example', { 'Other sites on its server': '25 or more' }),
          acme = add('org', 'Acme Holdings Ltd', { Founded: '1990', 'Registered in': 'Norway', Revenue: '5 million' }),
          gamma = add('org', 'Gamma Ltd', { Founded: '1 May 2001' }),
          moon = add('vessel', 'Sea Moon', { Built: '2003', Shipyard: 'Example Yard' });
        add('org', 'Names Example Inc.', {}, bought, 'registered through');
        add('org', 'Holder Example Inc.', {}, held, 'registered to');
        add('org', 'Holder of More Ltd', {}, more, 'registered to');
        add('event', 'Example breach', { Date: '2 Dec 2020' }, held, 'was breached');
        add('org', 'Beta Ltd', { Founded: '2005', Founder: 'Bob Example' });
        add('person', 'Ann Example', { Born: '7 Oct 1952' }, acme, 'has director');
        add('person', 'Cy Example', {}, gamma, 'founded by');
        add('org', 'Owner Example Ltd', {}, moon, 'owned by');
        add('vessel', 'Ocean Star', { Built: '2004', Flag: 'Panama' });
        G.changed();
      });
      const nobody = /^Nobody is named for that on the graph\. It only says:\n/,
        rows = [
          ['Who registered bought.example?', /^Nobody is named for that[^]*Names Example Inc\.[^]*\nRegistered: 9 Oct 2007$/, false],
          ['By whom was bought.example registered?', nobody, false],
          ['Who changed bought.example?', /^Nobody is named for that[^]*\nLast changed: 7 Sept 2026$/, false],
          ['Who serves bought.example?', /^Nobody is named for that[^]*\nOther sites on its server: at least 47$/, false],
          ['Who serves more.example?', nobody, false],
          ['Who serves held.example?', /^Server: Hosting Example Ltd$/, true],
          ['Who runs bought.example?', /^Runs at: Host Example Inc\., Norway$/, true],
          ['Who registered held.example?', /^held\.example registered to Holder Example Inc\.$/, true],
          ['Which company registered held.example?', /\nheld\.example registered to Holder Example Inc\.$/, true],
          ['Who breached held.example?', /^Nothing on the graph says “breached”/, false],
          ['Who founded Acme Holdings Ltd?', /^Nobody is named for that[^]*\nFounded: 1990$/, false],
          ['Tell me who founded Acme Holdings Ltd', nobody, false],
          ['Which company founded Acme Holdings Ltd?', nobody, false],
          ['Who registered Acme Holdings Ltd?', /^Nobody is named for that[^]*\nRegistered in: Norway$/, false],
          ['Who directs Acme Holdings Ltd?', /^Acme Holdings Ltd has director Ann Example$/, true],
          ['Who founded Beta Ltd?', /^Founder: Bob Example$/, true],
          ['Who founded Gamma Ltd?', /^Gamma Ltd founded by Cy Example$/, true],
          ['Who built Ocean Star?', /^Nobody is named for that[^]*\nBuilt: 2004$/, false],
          ['Which company built Ocean Star?', nobody, false],
          ['Which company owns Ocean Star?', /^Nothing on the graph says “owns” about Ocean Star/, false],
          ['Who built Sea Moon?', /^Shipyard: Example Yard$/, true],
          ['Whose ship is Sea Moon?', /^Sea Moon owned by Owner Example Ltd$/, true],
          ['Who knows Ann Example?', /^Nothing on the graph says “knows”/, false],
          ['What do you know about Ann Example?', /^Ann Example \(person\)/, true],
          ['How is bought.example registered?', /^The graph does not say how\. It only says:\n/, false],
          ['When was Ocean Star built?', /\nBuilt: 2004$/, true],
          ['Who is Ann Example?', /^Ann Example \(person\)/, true],
        ], // prettier-ignore
        all = await p.evaluate(
          async l => {
            const { plain } = await import('./js/inv/questions.js');
            return l.map(q => plain(q));
          },
          rows.map(x => x[0]),
        );
      rows.forEach(([q, fits, sure], i) => {
        const a = all[i];
        check(q, !!a && fits.test(a.t) && (a.sure !== false) === sure, a);
      });
      check('no errors with “who”', !errs.length, errs.join(' | '));
      await ctx.close();
    },
    // the empty field shows questions that work, with names of this graph, and each of them has an answer
    ...[
      ['computer', {}],
      ['phone', phone],
    ].map(([on, opts]) => async () => {
      const ctx = await context(br, opts),
        { p, errs } = await open(ctx, base, '#/investigate/graph');
      await p.waitForSelector('.ask input', { timeout: 20000 });
      await p.evaluate(graph);
      await p.focus('.ask input');
      await p.waitForSelector('.qa .tries button');
      const l = await p.locator('.qa .tries button').allTextContents();
      check(`${on}: an empty field shows what can be asked`, l.length > 3 && l.includes('When was example.org registered?'), l);
      const tall = await p.$$eval('.qa .tries button', b => Math.min(...b.map(x => x.offsetHeight)));
      check(`${on}: they can be pressed with a finger`, on === 'computer' || tall >= 40, tall);
      await p.click('.qa .tries button:text-is("Which websites share an address?")');
      await p.waitForSelector('.qa .answer');
      const a = await p.textContent('.qa');
      check(`${on}: and a press answers it`, /192\.0\.2\.7/.test(a) && /Counted on the graph, without Claude\./.test(a), a);
      await p.fill('.ask input', 'Is this a front company?');
      await p.click('.ask button:text-is("Ask")');
      await p.waitForSelector('.qa .tries button');
      check(`${on}: a question that needs Claude names some that do not`, /needs a Claude key/.test(await p.textContent('.qa')));
      check(`${on}: no errors`, !errs.length, errs.join(' | '));
      await ctx.close();
    }),
  ],
  e => check('nothing broke off', false, e.stack),
);
await br.close();
close();
done();
