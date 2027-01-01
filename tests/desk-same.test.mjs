// One thing or two: things of one name whose facts differ stay apart, what was refused stays away, and nothing sent here is lost.
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('desk-same'),
  { base, close } = await serve(),
  br = await browser(),
  { p, errs } = await open(await context(br), base, '#/investigate/graph');
await p.waitForSelector('textarea', { timeout: 20000 });
const run = f => p.evaluate(f);

/* ---- two people of one name ---- */
const kari = await run(async () => {
  const G = await import('./js/inv/model.js'),
    { put2graph } = await import('./js/inv/jobs.js'),
    { plain } = await import('./js/inv/questions.js');
  await G.fresh();
  const fisk = G.add('org', 'Test Fisk AS'),
    bygg = G.add('org', 'Test Bygg AS'),
    board = Born => ({ items: [{ kind: 'person', label: 'Kari Eksempel', rel: 'has board member', c: 3, facts: { Born } }] });
  put2graph(fisk, board('1961'), { id: 'r', src: 'Register' });
  put2graph(bygg, board('1984'), { id: 'r', src: 'Register' });
  G.changed();
  const people = () => G.M.c.nodes.filter(n => n.kind === 'person');
  return {
    born: people().map(n => n.facts.Born),
    names: people().map(G.nameOf),
    way: plain('How are Test Fisk AS and Test Bygg AS connected?'),
    links: G.M.c.edges.map(e => `${G.node(e.a).label} ${e.label} ${G.node(e.b).label} ${e.c}`),
  };
});
check('two people born in different years stay two', kari.born.join() === '1961,1984', kari);
check('and their names say which is which', kari.names[0].endsWith('(born 1961)') && kari.names[1].endsWith('(born 1984)'), kari);
check('two companies are not joined by somebody else of that name', /^No chain/.test(kari.way.t), kari.way);
check('no link is drawn between two who differ', !kari.links.some(l => /same name/.test(l)), kari.links);

const maybe = await run(async () => {
  const G = await import('./js/inv/model.js'),
    { put2graph } = await import('./js/inv/jobs.js'),
    { plain } = await import('./js/inv/questions.js');
  await G.fresh();
  const [a, b] = ['Test Fisk AS', 'Test Bygg AS'].map(l => G.add('org', l)),
    L = { id: 'r', src: 'Register' },
    who = (facts, rel = 'has board member') => ({ items: [{ kind: 'person', label: 'Ola Eksempel', rel, c: 3, facts }] });
  put2graph(a, who({}), L);
  put2graph(b, who({}), L);
  put2graph(a, who({}), L); // the same lookup again
  put2graph(a, who({}, 'has managing director'), L); // another post of the same man
  G.changed();
  const n = () => G.M.c.nodes.filter(x => x.kind === 'person'),
    dotted = () => G.M.c.edges.filter(e => e.label === 'same name'),
    out = { n: n().length, dotted: dotted().map(e => e.c), way: plain('How are Test Fisk AS and Test Bygg AS connected?') };
  // both turn out to have a year of birth, and not the same
  put2graph(a, who({ Born: '1950' }), L);
  put2graph(b, who({ Born: '1951' }), L);
  G.changed();
  out.later = [n().map(x => x.facts.Born), dotted().length];
  return out;
});
check('when only the name agrees there are two, with a dotted link', maybe.n === 2 && maybe.dotted.join() === '1', maybe);
check('a chain over that link is not certain', /not confirmed/.test(maybe.way.t) && maybe.way.sure === false, maybe.way);
check('the link goes when their years of birth differ', maybe.later[0].join() === '1950,1951' && !maybe.later[1], maybe.later);

const agree = await run(async () => {
  const G = await import('./js/inv/model.js'),
    { put2graph } = await import('./js/inv/jobs.js');
  await G.fresh();
  const [a, b] = ['One AS', 'Two AS'].map(l => G.add('org', l)),
    L = { id: 'r', src: 'Register' },
    who = Born => ({ items: [{ kind: 'person', label: 'Eva Eksempel', rel: 'has director', c: 3, facts: { Born } }] });
  put2graph(a, who('1970-05-01'), L);
  put2graph(b, who('1970'), L);
  // typed by hand twice: the person means one and the same
  G.add('person', 'Per Eksempel');
  G.add('person', 'Per Eksempel');
  G.changed();
  return G.M.c.nodes.filter(n => n.kind === 'person').map(n => `${n.label} ${n.facts.Born || ''}`);
});
check('the same name and year of birth is one person', agree.length === 2 && agree[0] === 'Eva Eksempel 1970-05-01', agree);

/* the buttons for it */
await run(async () => {
  const G = await import('./js/inv/model.js'),
    { put2graph } = await import('./js/inv/jobs.js');
  await G.fresh();
  const who = { items: [{ kind: 'person', label: 'Ola Eksempel', rel: 'has board member', c: 3 }] };
  for (const l of ['Test Fisk AS', 'Test Bygg AS', 'Test Hus AS']) put2graph(G.add('org', l), who, { id: 'r', src: 'Register' });
  G.changed();
  G.pick([G.M.c.nodes.find(n => n.kind === 'person').id]);
});
await p.waitForSelector('button:text-is("Two different people")');
await p.locator('button:text-is("Two different people")').first().click();
await p.waitForFunction(
  () => [...document.querySelectorAll('button')].filter(b => b.textContent === 'Two different people').length === 1,
);
await p.locator('button:text-is("The same person")').first().click();
await p.click('dialog button:text-is("Join them")');
await p.locator('dialog').waitFor({ state: 'detached' });
const joined = await run(async () => {
  const G = await import('./js/inv/model.js'),
    { put2graph } = await import('./js/inv/jobs.js'),
    many = () => G.M.c.nodes.filter(n => n.kind === 'person').length,
    before = many();
  // the lookups run once more: the decisions stand
  const who = { items: [{ kind: 'person', label: 'Ola Eksempel', rel: 'has board member', c: 3 }] };
  for (const n of G.M.c.nodes.filter(n => n.kind === 'org')) put2graph(n, who, { id: 'r', src: 'Register' });
  G.changed();
  return { before, after: many(), dotted: G.M.c.edges.filter(e => e.label === 'same name').length };
});
check('people are joined or kept apart with one press, and that stands', joined.before === 2 && joined.after === 2, joined);

/* ---- sent from elsewhere on the site ---- */
const sent = await run(async () => {
  const G = await import('./js/inv/model.js'),
    { sendToGraph } = await import('./js/inv/desk.js'),
    { events } = await import('./js/inv/timeline.js');
  await G.fresh();
  await sendToGraph('place', 'Paris', { lat: 48.85, lon: 2.35, facts: { Country: 'France' }, from: 'OpenStreetMap' });
  await sendToGraph('place', 'Paris', { lat: 33.66, lon: -95.55, facts: { Country: 'United States' }, from: 'OpenStreetMap' });
  await sendToGraph('place', 'Paris', { lat: 48.851, lon: 2.351, facts: { Population: '2.1 million' }, from: 'OpenStreetMap' });
  const fire = { from: 'NASA', url: 'https://firms.example/x' };
  await sendToGraph('event', 'Heat seen from orbit', { ...fire, lat: -19, lon: 47, at: Date.UTC(2026, 11, 30, 10, 5) });
  await sendToGraph('event', 'Heat seen from orbit', { ...fire, lat: -10, lon: -55, at: Date.UTC(2026, 11, 30, 10, 5) });
  await sendToGraph('event', 'Heat seen from orbit', { ...fire, lat: -19, lon: 47, at: Date.UTC(2026, 11, 30, 10, 5) });
  const quake = await sendToGraph('event', 'M 5.1, 10 km N of Example', {
      facts: { Magnitude: '5.1', Depth: '10 km' },
      url: 'https://earthquake.usgs.gov/x',
      at: '2026-12-31T08:09:10Z',
      from: 'USGS',
      lat: 61,
      lon: -150,
      note: 'Felt in town',
    }),
    day = await sendToGraph('event', 'Protest', { at: '2026-12-30', from: 'GDELT', lat: 1, lon: 1 }),
    night = await sendToGraph('event', 'Rocket launch', { at: Date.UTC(2026, 11, 30, 0, 0, 12), from: 'NASA', lat: 2, lon: 2 });
  return {
    places: G.M.c.nodes.filter(n => n.kind === 'place').map(n => [G.nameOf(n), n.lat, n.facts.Population || '']),
    fires: G.M.c.nodes.filter(n => /Heat/.test(n.label)).map(n => [n.lat, n.facts.Date]),
    quake: [quake.kind, quake.facts, quake.url, G.sources(quake), quake.lat, quake.note],
    day: day.facts.Date,
    night: night.facts.Date,
    dates: events().map(e => e.iso + ' ' + e.what),
  };
});
check(
  'two places of one name stay two, each where it is, and the same place again is one',
  JSON.stringify(sent.places) ===
    JSON.stringify([
      ['Paris (France)', 48.85, '2.1 million'],
      ['Paris (United States)', 33.66, ''],
    ]),
  sent.places,
);
check('two fires at two places stay two', sent.fires.length === 2 && sent.fires.map(f => f[0]).join() === '-19,-10', sent.fires);
check(
  'what is sent keeps its facts, time, source, link, place and note',
  sent.quake[0] === 'event' &&
    sent.quake[1].Magnitude === '5.1' &&
    sent.quake[1].Date === '2026-12-31 08:09 UTC' &&
    sent.quake[2] === 'https://earthquake.usgs.gov/x' &&
    sent.quake[3].join() === 'USGS' &&
    sent.quake[4] === 61 &&
    sent.quake[5] === 'Felt in town',
  sent.quake,
);
check('it stands in the timeline', sent.dates.includes('2026-12-31T08:09 M 5.1, 10 km N of Example'), sent.dates);
check('a day without a time stays a day', sent.day === '2026-12-30', sent.day);
check('a time just after midnight is kept', sent.night === '2026-12-30 00:00 UTC', sent.night);

/* ---- what was refused, deleted or renamed ---- */
const twice = await run(async () => {
  const G = await import('./js/inv/model.js'),
    { put2graph } = await import('./js/inv/jobs.js'),
    { doubles } = await import('./js/inv/kinds.js');
  await G.fresh();
  const n = G.add('org', 'Example AG'),
    L = { id: 'gleif', src: 'GLEIF' },
    may = (label, LEI) => ({ kind: 'org', label, rel: 'may be', c: 1, facts: { LEI } }),
    r = {
      items: [
        may('Example Energy AG (Berlin, DE)', '529900EXAMPLE0000011'),
        may('Example Mobility AG (Zürich, CH)', '529900EXAMPLE0000022'),
        { kind: 'place', label: 'Berlin', rel: 'has office in', c: 2 },
        { kind: 'org', label: 'Beta GmbH', rel: 'owns', c: 3 },
      ],
    },
    names = () => G.M.c.nodes.map(x => x.label).sort();
  put2graph(n, r, L);
  G.remove([G.find('org', 'Example Energy AG (Berlin, DE)').id], { refuse: true });
  G.remove([G.find('place', 'Berlin').id]);
  G.step('renaming');
  const m = G.find('org', 'Example Mobility AG (Zürich, CH)');
  G.rename(m, 'Example Trains');
  G.unlink([G.M.c.edges.find(e => e.label === 'owns')]);
  G.changed();
  const before = names(),
    out = put2graph(n, r, L);
  G.changed();
  const after = names(),
    links = G.M.c.edges.map(e => e.label);
  // another source that names the deleted place is heard; the refused company stays away for everyone
  put2graph(n, r, { id: 'x', src: 'Another register' });
  G.changed();
  const other = names();
  // by hand it comes back at once
  G.add('org', 'Example Energy AG (Berlin, DE)');
  G.changed();
  const again = put2graph(n, r, L);
  return {
    before,
    after,
    no: out.no,
    links,
    other,
    also: m.facts['Also known as'],
    again: again.no,
    twins: doubles(G.M.c.nodes, []).length,
  };
});
check('a second run brings back nothing that was refused, deleted or renamed', twice.before.join() === twice.after.join(), twice);
check('and says how many it left out', twice.no === 2 && twice.again === 0, twice);
check('a link that was removed is not drawn again', !twice.links.includes('owns'), twice.links);
check('the old name is kept as another name', twice.also === 'Example Mobility AG (Zürich, CH)', twice.also);
check(
  'another source is still heard about a deleted place',
  twice.other.includes('Berlin') && !twice.other.some(x => /Energy/.test(x)),
  twice.other,
);

const numbers = await run(async () => {
  const G = await import('./js/inv/model.js'),
    { doubles } = await import('./js/inv/kinds.js');
  await G.fresh();
  const a = G.add('org', 'Old Name AG', { facts: { LEI: '529900EXAMPLE0000033' }, by: 'GLEIF' }),
    b = G.add('org', 'New Name SE', { facts: { LEI: '529900EXAMPLE0000033' }, by: 'GLEIF' }),
    c = G.add('org', 'New Name SE', { facts: { LEI: '529900EXAMPLE0000044' }, by: 'GLEIF' }),
    long = G.add('org', 'Example Aktiengesellschaft', { by: 'X' }),
    short = G.add('org', 'Example AG', { by: 'Y' });
  // two that came in under different names, as old cases have them
  G.M.c.nodes.push({ ...JSON.parse(JSON.stringify(a)), id: 'old1', label: 'Quite Different' });
  G.changed();
  return { one: a === b, two: c !== b, form: long === short, why: doubles(G.M.c.nodes, []).map(x => x[2]) };
});
check('an equal register number is one company, whatever it is called', numbers.one && numbers.two, numbers);
check('“AG” and “Aktiengesellschaft” are one company', numbers.form, numbers);
check(
  'equal numbers are offered as possible duplicates',
  numbers.why.some(w => /LEI/i.test(w)),
  numbers.why,
);

/* ---- a company with branches of the same name: position and case files from before ---- */
const old = await run(async () => {
  const G = await import('./js/inv/model.js');
  // a case as it was stored before any of this existed
  await G.load({
    id: 'HB-OLD-1',
    name: 'Old case',
    created: 1,
    updated: 2,
    layout: 'tree',
    nodes: [
      { id: 'a', kind: 'org', label: 'Acme Ltd', x: 0, y: 0, by: 'You', at: 1, facts: {} },
      { id: 'b', kind: 'person', label: 'Ann Lee', x: 90, y: 0, by: 'S', at: 1, facts: { Born: '1950' }, note: 'mine' },
    ],
    edges: [{ id: 'e', a: 'a', b: 'b', label: 'has director', c: 3, by: 'S', at: 1 }],
    targets: ['a'],
    log: [{ t: 1, text: 'x' }],
    qa: [],
    apart: ['a|b'],
  });
  const c = G.M.c;
  G.remove(['b']);
  G.back();
  return {
    n: c.nodes.map(n => n.label + (n.note || '')),
    e: c.edges.length,
    bin: c.bin.length,
    no: c.no.length,
    off: c.off,
    w: c.targets,
    a: c.apart,
  };
});
check(
  'a case from before opens with everything in it',
  old.n.join() === 'Acme Ltd,Ann Leemine' && old.e === 1 && !old.bin && !old.no && old.w.join() === 'a' && old.a.length === 1,
  old,
);
check('no errors', !errs.length, errs.join(' | '));
await br.close();
close();
done();
