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
