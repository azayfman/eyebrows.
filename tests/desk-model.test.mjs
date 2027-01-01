// The case itself: who said what, how sure it is, undo, joining items, and writing to a case that is not open.
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('desk-model'),
  { base, close } = await serve(),
  br = await browser(),
  { p, errs } = await open(await context(br), base, '#/investigate/graph');
await p.waitForSelector('textarea', { timeout: 20000 });
const run = f => p.evaluate(f);

const facts = await run(async () => {
  const G = await import('./js/inv/model.js');
  await G.fresh();
  const add = (by, f) => G.add('domain', 'example.org', { facts: f, by });
  add('A', { Owner: 'One', Country: 'FR' });
  add('B', { Owner: 'Two', Country: 'FR' });
  const n = add('A', { Owner: 'Three' });
  return { f: n.facts, said: n.said, by: G.sources(n) };
});
check('two sources that disagree are both kept', facts.f.Owner === 'Three' && facts.f['Owner (B)'] === 'Two', facts);
check('a source corrects itself', facts.said.Owner.join() === 'A', facts.said);
check('two sources that agree are both named', facts.said.Country.join() === 'A,B' && facts.by.join() === 'A,B', facts);

/* “constructor” is a word of JavaScript, and a column in every list of racing cars */
const odd = await run(async () => {
  const G = await import('./js/inv/model.js'),
    I = await import('./js/inv/tables.js'),
    F = await import('./js/inv/files.js'),
    bad = [],
    both = (what, x) => ['Ferrari', 'Lotus'].every(w => JSON.stringify(x).includes(w)) || bad.push([what, x]);
  for (const k of ['constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty'])
    try {
      const as = v => JSON.parse(`{"${k}":"${v}"}`);
      G.add('org', 'Team ' + k, { facts: as('Ferrari'), by: 'A' });
      both('item ' + k, G.add('org', 'Team ' + k, { facts: as('Lotus'), by: 'B' }).facts);
      const [a, b] = ['One ', 'Two '].map(x => G.add('org', x + k));
      G.connect(a, b, 'races for', { c: 2, by: 'A', about: as('Ferrari') });
      both('link ' + k, G.connect(a, b, 'races for', { c: 2, by: 'B', about: as('Lotus') }).facts);
      const heads = ['Name', k],
        rows = [
          ['Jane Roe', 'Ferrari'],
          ['Sam Poe', 'Lotus'],
        ];
      both('table ' + k, G.tidied(I.graphOf(rows, heads, I.rolesOf(heads, rows), { name: 'cars.csv' }).c).nodes);
      both('file ' + k, G.tidied({ nodes: ['Ferrari', 'Lotus'].map(v => ({ kind: 'org', label: v[0], facts: as(v) })) }).nodes);
      both('words ' + k, F.detailsIn(`${k}: Ferrari, Lotus; Since: 1950`, '; '));
    } catch (e) {
      bad.push([k, String(e)]);
    }
  return bad;
});
check('details called like something in JavaScript are kept as well', !odd.length, odd);

const links = await run(async () => {
  const G = await import('./js/inv/model.js');
  await G.fresh();
  const a = G.add('org', 'Acme'),
    b = G.add('org', 'Beta', { by: 'S1' }, { node: a, rel: 'owns', c: 1 });
  G.connect(a, b, 'owns', { c: 2, by: 'S2' });
  const e = G.M.c.edges[0],
    one = { c: e.c, maybe: e.maybe, by: G.sources(e), n: G.M.c.edges.length };
  const m = G.connect(b, a, 'part of', { maybe: true });
  return { one, maybe: m.c, mine: G.sureOf(m), sure: [1, 2, 3].map(G.sureName) };
});
check(
  'a second source raises how sure a link is',
  links.one.c === 2 && !links.one.maybe && links.one.by.join() === 'S1,S2',
  links,
);
check('the three levels have words', new Set(links.sure).size === 3 && links.mine.startsWith('Your link'), links);

const undo = await run(async () => {
  const G = await import('./js/inv/model.js');
  await G.fresh();
  const c = G.M.c;
  G.step('adding Ann');
  const a = G.add('person', 'Ann Lee');
  G.changed();
  G.step('editing the note');
  a.note = 'written';
  G.changed();
  G.step('editing the summary');
  c.summary = 'long text';
  G.touch();
  G.step('watching');
  c.targets.push(a.id);
  G.touch();
  G.step('nothing at all'); // focus went into a field and out again
  const out = [];
  out.push([G.back(), c.targets.length]);
  out.push([G.back(), c.summary]);
  out.push([G.back(), c.nodes[0].note || '']);
  out.push([G.forth(), c.nodes[0].note]);
  // moving an item is not lost when something else is taken back
  c.nodes[0].x = 777;
  G.back();
  out.push(['x', c.nodes[0].x]);
  return out;
});
check(
  'undo covers notes, summary and watched items, and skips steps that changed nothing',
  JSON.stringify(undo) ===
    JSON.stringify([
      ['watching', 0],
      ['editing the summary', ''],
      ['editing the note', ''],
      ['editing the note', 'written'],
      ['x', 777],
    ]),
  undo,
);

const merged = await run(async () => {
  const G = await import('./js/inv/model.js');
  await G.fresh();
  const x = G.add('org', 'Other'),
    a = G.add('org', 'Acme Ltd', { facts: { Country: 'GB', 'Also known as': 'Old name' }, by: 'S1' }),
    b = G.add('org', 'ACME Holding', {
      facts: { Country: 'FR', Staff: 5 },
      by: 'S2',
      url: 'https://example.org/b',
      lat: 1,
      lon: 2,
      note: 'mind this',
    });
  G.connect(a, x, 'owns', { c: 1, by: 'S1' });
  G.connect(b, x, 'owns', { c: 3, by: 'S2' });
  G.M.c.targets.push(b.id);
  G.merge([a.id, b.id]);
  const n = G.node(a.id),
    r = { f: n.facts, said: n.said, url: n.url, lat: n.lat, note: n.note, by: G.sources(n) },
    e = G.M.c.edges;
  r.edge = { n: e.length, c: e[0].c, by: G.sources(e[0]) };
  r.watched = G.M.c.targets.join() === a.id;
  G.back();
  r.undone = G.M.c.nodes.length === 3 && G.M.c.targets.join() === b.id && G.M.c.edges.length === 2;
  G.remove([b.id]);
  G.back();
  r.watchBack = G.M.c.targets.join() === b.id;
  return r;
});
check(
  'joining items keeps names, answers that differ, page, position and note',
  merged.f['Also known as'] === 'Old name; ACME Holding' &&
    merged.f.Country === 'GB' &&
    merged.f['Country (ACME Holding)'] === 'FR' &&
    merged.f.Staff === 5 &&
    merged.said.Staff.join() === 'S2' &&
    merged.url === 'https://example.org/b' &&
    merged.lat === 1 &&
    merged.note === 'mind this',
  merged,
);
check(
  'joining items keeps the better link with both sources',
  merged.edge.n === 1 && merged.edge.c === 3 && merged.edge.by.length === 2,
);
check('joining items keeps the watch', merged.watched);
/* what links say, when two become one */
const lines = await run(async () => {
  const G = await import('./js/inv/model.js');
  await G.fresh();
  const x = G.add('org', 'Other'),
    b = G.add('org', 'ACME Holding'),
    a = G.add('org', 'Acme Ltd'),
    fb = G.connect(b, x, 'owns', { by: 'S2', about: { Stake: '25%', Since: '2001' } }),
    fa = G.connect(a, x, 'owns', { by: 'S1', about: { Stake: '10%' } }),
    self = G.connect(b, a, 'was called', { by: 'S2', about: { Until: '2009' } });
  Object.assign(self, { note: 'seen in the gazette', files: [{ sha: 'aa', name: 'gazette.pdf' }] });
  G.editLink(fb, { facts: { Votes: '30%' } });
  const out = { said: [fa.said, fb.said] };
  G.merge([a.id, b.id]);
  const e = G.M.c.edges,
    n = G.node(a.id);
  out.merged = [e.length, e[0].facts, e[0].said, e[0].set, e[0].id === fa.id];
  out.item = [n.facts, n.note, n.files?.[0].name, G.M.c.log.at(-1).text];
  /* two sources about one link */
  const k = G.connect(a, x, 'sold to', { by: 'R1', about: { Price: 5 } });
  G.connect(a, x, 'sold to', { by: 'R2', about: { Price: 6, Day: '1 May' } });
  out.two = JSON.parse(JSON.stringify([k.facts, k.said]));
  G.connect(a, x, 'sold to', { by: 'R1', about: { Price: 5.5 } });
  G.connect(a, x, 'sold to', { by: 'R2', about: { Price: 6.5 } });
  out.later = JSON.parse(JSON.stringify(k.facts));
  G.editLink(k, { facts: { Price: '7' } });
  G.connect(a, x, 'sold to', { by: 'R1', about: { Price: 8 } });
  out.hand = [k.facts, k.said];
  G.changed();
  await G.flush();
  const { idb } = await import('./js/core/store.js');
  out.stored = G.tidied(await idb.get('cases', G.M.c.id)).edges.find(e => e.label === 'sold to').said;
  return out;
});
check(
  'joining items keeps both answers of links that become one, and says whose the other is',
  JSON.stringify(lines.merged) ===
    JSON.stringify([
      1,
      { Stake: '10%', 'Stake (ACME Holding)': '25%', Since: '2001', Votes: '30%' },
      { 'Stake (ACME Holding)': ['S2'], Since: ['S2'] },
      ['Votes'],
      true,
    ]) && !lines.said.some(Boolean),
  lines,
);
check(
  'what was written about a link between the two stays with the item',
  lines.item[0]['Until (was called)'] === '2009' &&
    lines.item[1] === 'seen in the gazette' &&
    lines.item[2] === 'gazette.pdf' &&
    /Between them stood: “was called”/.test(lines.item[3]),
  lines.item,
);
check('two sources that differ about a link both stay', JSON.stringify(lines.two) === JSON.stringify([{ Price: 5, 'Price (R2)': 6, Day: '1 May' }, { 'Price (R2)': ['R2'], Day: ['R2'] }]), lines.two); // prettier-ignore
check('and each can correct itself', lines.later.Price === 5.5 && lines.later['Price (R2)'] === 6.5, lines.later);
check('what was set by hand has the last word', lines.hand[0].Price === '7' && !lines.hand[1].Price, lines.hand);
check('who said it is stored', JSON.stringify(lines.stored) === JSON.stringify(lines.hand[1]), lines.stored);
check('joining and deleting can be taken back with watches', merged.undone && merged.watchBack, merged);

const away = await run(async () => {
  const G = await import('./js/inv/model.js');
  await G.fresh();
  const first = G.M.c,
    a = G.add('org', 'First');
  G.changed();
  const letGo = G.hold(first);
  await G.fresh();
  G.add('org', 'Second');
  G.changed();
  G.within(first, () => {
    G.add('person', 'Late result', { by: 'S' }, { node: a, rel: 'director' });
    G.changed();
    G.log('Late lookup');
  });
  const second = G.M.c,
    seen = second.nodes.map(n => n.label).join() + second.log.length;
  await G.open(first.id);
  const same = G.M.c === first;
  letGo();
  await G.flush();
  await G.open(second.id);
  await G.open(first.id);
  return { seen, same, n: G.M.c.nodes.length, e: G.M.c.edges.length, log: G.M.c.log.length };
});
check('late results do not land in the case that is open now', away.seen === 'Second0', away);
check('late results land in the case they were asked for', away.same && away.n === 2 && away.e === 1 && away.log === 1, away);

const dropped = await run(async () => {
  const G = await import('./js/inv/model.js');
  await G.fresh();
  const c = G.M.c;
  G.add('org', 'Gone');
  G.changed();
  await G.flush();
  await G.dropCase(c.id);
  G.within(c, () => {
    G.add('org', 'Late');
    G.changed();
  });
  await G.flush();
  return (await G.cases()).some(x => x.id === c.id);
});
check('a deleted case does not come back with a late result', !dropped);

const events = await run(async () => {
  const G = await import('./js/inv/model.js'),
    { readDate } = await import('./js/inv/kinds.js');
  await G.fresh();
  const put = d => G.add('event', 'Meeting', { facts: { Date: d }, by: 'S' });
  put('2020-01-02');
  put('2021-01-02');
  put('2 January 2020');
  return {
    n: G.M.c.nodes.length,
    d: [
      '1998',
      'March 2020',
      '5 Mar 2020',
      'March 5, 2020',
      '2020-03-05 14:30',
      '05/03/2020',
      '25/03/2020',
      '2020-02-31',
      'soon',
    ].map(x => readDate(x)?.iso ?? null),
  };
});
check('events with one name on two days stay two', events.n === 2, events);
check(
  'dates are read, partly known ones too',
  JSON.stringify(events.d) ===
    JSON.stringify(['1998', '2020-03', '2020-03-05', '2020-03-05', '2020-03-05T14:30', null, '2020-03-25', null, null]),
  events.d,
);
check('no page errors', !errs.length, errs.join(' | '));
await br.close();
close();
done();
