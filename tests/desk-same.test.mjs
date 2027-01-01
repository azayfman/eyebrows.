// One thing or two: things of one name whose facts differ stay apart, what was refused stays away, and nothing sent here is lost.
import { serve, browser, context, open, checks, told } from './lib.mjs';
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

/* ---- one number in two ways of writing ---- */
const ships = await run(async () => {
  const { agree, differ } = await import('./js/inv/kinds.js'),
    ship = facts => ({ kind: 'vessel', label: 'EVER GIVEN', facts }),
    two = (a, b) => [agree(ship(a), ship(b)), differ(ship(a), ship(b))];
  return [
    two({ IMO: 'IMO 9811000' }, { 'IMO number': '9811000' }),
    two({ MMSI: '353136000' }, { 'MMSI number': 'MMSI 353136000' }),
    two({ IMO: '9811000' }, { 'IMO number': '9074729' }),
    two({ MMSI: '353136000' }, { 'MMSI number': '636012345' }),
  ];
});
check(
  '“IMO 9811000” and “9811000” are one ship, so is one MMSI number',
  ships.slice(0, 2).every(x => x[0] && !x[1]),
  ships,
);
check(
  'ships with other numbers are two',
  ships.slice(2).every(x => !x[0] && /^different (IMO|MMSI)/.test(x[1])),
  ships,
);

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

/* ---- what a lookup says about somebody else of the same name ---- */
const other = await run(async () => {
  const G = await import('./js/inv/model.js'),
    { put2graph } = await import('./js/inv/jobs.js'),
    { sendToGraph } = await import('./js/inv/desk.js'),
    W = { id: 'wdperson', src: 'Wikidata' },
    wiki = { Born: '1984-03-02', 'Wikidata number': 'Q61', Described: 'politician' },
    job = { kind: 'org', label: 'Example University', rel: 'works for', c: 2 },
    out = {};
  const now = () => ({
    items: G.M.c.nodes.map(n => [n.label, n.facts.Born || '', n.facts['Wikidata number'] || '']),
    links: G.M.c.edges.map(e => `${G.node(e.a).label} ${e.label} ${G.node(e.b).label} ${e.c}`),
  });
  /** A person, named by a register or typed, and then what a lookup by name gave. */
  const go = async (facts, r, by = 'Register') => {
    await G.fresh();
    const n = G.add(
      'person',
      'Kari Eksempel',
      { facts, by },
      { node: G.add('org', 'Test Fisk AS'), rel: 'has board member', c: 3 },
    );
    put2graph(n, r, W);
    G.changed();
    return now();
  };
  out.differs = await go({ Born: '1961' }, { facts: wiki, items: [job] });
  out.nameOnly = await go({}, { facts: wiki, items: [job] });
  out.agrees = await go({ Born: '1984' }, { facts: wiki, items: [job] });
  out.company = await go({}, { facts: { ...wiki, Described: 'head of Test Fisk' }, items: [job] });
  out.typed = await go({}, { facts: wiki, items: [job] }, 'You');
  // joining the offered one settles it
  await go({ Born: '1961' }, { facts: wiki, items: [job] });
  G.merge(G.M.c.nodes.filter(n => n.kind === 'person').map(n => n.id));
  put2graph(
    G.M.c.nodes.find(n => n.kind === 'person'),
    { facts: wiki, items: [job] },
    W,
  );
  G.changed();
  out.joined = now();
  // a company with another number, and a town of the same name far away
  await G.fresh();
  put2graph(
    G.add('org', 'Kite', { facts: { LEI: '529900EXAMPLE0000001' }, by: 'GLEIF' }),
    { facts: { LEI: '529900EXAMPLE0000002', Founded: '1990' } },
    { id: 'wdorg', src: 'Wikidata' },
  );
  put2graph(
    G.add('place', 'Paris', { lat: 33.66, lon: -95.55, by: 'Census' }),
    { at: [48.85, 2.35], facts: { 'Found as': 'Paris, France', People: '2,100,000' } },
    { id: 'where', src: 'OpenStreetMap' },
  );
  G.changed();
  out.more = G.M.c.nodes.map(n => [n.label, n.facts.Founded || n.facts.People || '']);
  // sent from another screen of the site: two of one name whose dates differ
  await G.fresh();
  await sendToGraph('person', 'Eva Prove', { facts: { Born: '1950' }, from: 'A' });
  await sendToGraph('person', 'Eva Prove', { facts: { Born: '1970' }, from: 'B' });
  out.sent = now().items;
  return out;
});
const two = [
  ['Test Fisk AS', '', ''],
  ['Kari Eksempel', '1961', ''],
  ['Kari Eksempel (politician)', '1984-03-02', 'Q61'],
];
check(
  'a lookup that found somebody born in another year writes nothing on this person and offers the other one',
  JSON.stringify(other.differs.items) === JSON.stringify(two) &&
    other.differs.links.join() ===
      'Test Fisk AS has board member Kari Eksempel 3,Kari Eksempel may be Kari Eksempel (politician) 1',
  other.differs,
);
check(
  'of somebody whom a register named, the name alone is not enough',
  other.nameOnly.items.length === 3 && !other.nameOnly.items[1][2] && !/University/.test(other.nameOnly.links.join()),
  other.nameOnly,
);
check(
  'the same year of birth, or the same company, is',
  [other.agrees, other.company].every(o => o.items.length === 3 && o.items[1][2] === 'Q61' && /University/.test(o.links.join())),
  [other.agrees, other.company],
);
check('and what the person typed is looked up by its name', other.typed.items[1][2] === 'Q61', other.typed);
check(
  'the offered one can be joined, and the lookup then writes on it',
  other.joined.items.filter(x => /Kari/.test(x[0])).length === 1 && /University/.test(other.joined.links.join()),
  other.joined,
);
check(
  'a company with another number and a town far away are not this one',
  other.more.length === 4 &&
    !other.more[0][1] &&
    other.more[1][1] === '1990' &&
    !other.more[2][1] &&
    /France/.test(other.more[3]),
  other.more,
);
check('two people sent from elsewhere stay two', other.sent.map(x => x[1]).join() === '1950,1970', other.sent);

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
      // companies looked up in Wikidata had these two
      {
        id: 'a',
        kind: 'org',
        label: 'Acme Ltd',
        x: 0,
        y: 0,
        by: 'You',
        at: 1,
        facts: { Born: false, Died: false, Seat: 'Oslo' },
      },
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
    facts: c.nodes[0].facts,
    said: c.nodes[0].said,
  };
});
check(
  'a company of an old case loses “Born: false”, and nothing else',
  JSON.stringify([old.facts, old.said]) === '[{"Seat":"Oslo"},{"Seat":["You"]}]',
  old,
);
check(
  'a case from before opens with everything in it',
  old.n.join() === 'Acme Ltd,Ann Leemine' && old.e === 1 && !old.bin && !old.no && old.w.join() === 'a' && old.a.length === 1,
  old,
);

/* ---- Identity intel: a search that found somebody else of a name in the case ---- */
{
  const S = v => ({ rank: 'normal', mainsnak: { datavalue: { value: v } } }),
    kari = {
      id: 'Q61',
      labels: { en: { value: 'Kari Eksempel' } },
      descriptions: { en: { value: 'politician' } },
      claims: {
        P31: [S({ id: 'Q5' })],
        P569: [S({ time: '+1984-03-02T00:00:00Z', precision: 11 })],
        P108: [S({ id: 'Q62' })],
      },
    },
    uni = { id: 'Q62', labels: { en: { value: 'Example University' } } },
    wikidata = url =>
      url.includes('wbsearchentities')
        ? { search: [{ id: 'Q61', match: { text: 'Kari Eksempel' } }] }
        : { entities: { Q61: kari, Q62: uni } },
    ctx = await context(br, { answers: { 'wikidata.org': wikidata } }),
    { p, errs } = await open(ctx, base, '#/investigate/identity');
  await p.getByRole('tab', { name: /^Public figure/ }).click();
  await p.evaluate(async () => {
    const G = await import('./js/inv/model.js'),
      { put2graph } = await import('./js/inv/jobs.js');
    await G.fresh();
    const who = { kind: 'person', label: 'Kari Eksempel', rel: 'has board member', c: 3, facts: { Born: '1961' } };
    put2graph(G.add('org', 'Test Fisk AS'), { items: [who] }, { id: 'registers', src: 'Register' });
    G.changed();
  });
  const field = p.locator('.work input:visible').first(),
    all = p.getByRole('button', { name: 'Add all to graph' });
  await field.fill('Kari Eksempel');
  await field.press('Enter');
  await all.click();
  const now = () =>
    p.evaluate(async () => {
      const G = await import('./js/inv/model.js');
      return {
        people: G.M.c.nodes.filter(n => n.kind === 'person').map(n => [n.facts.Born, n.facts['Wikidata number'] || '']),
        job: G.M.c.edges.filter(e => G.node(e.b).label === 'Example University').map(e => G.node(e.a).facts.Born),
      };
    });
  const r = await now();
  check(
    'it is added as a person of its own, with what belongs to it',
    JSON.stringify(r.people) === '[["1961",""],["1984-03-02","Q61"]]' && r.job.join() === '1984-03-02',
    r,
  );
  check(
    'and the page says that another one of this name is in the case',
    /in the case already.*born 1961/.test(await told(p)),
    await told(p),
  );
  check('Identity intel without errors', !errs.length, errs.join(' | '));
  await ctx.close();
}
check('no errors', !errs.length, errs.join(' | '));
await br.close();
close();
done();
