// Tables and graph files brought into a case: lists from a spreadsheet, GraphML and GEXF of other programs, and what this site has
// saved itself, which comes back as it was.
import { serve, browser, context, open, checks, together, phone } from './lib.mjs';
const { check, done } = checks('desk-intake'),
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
  /** Chooses files the way a reader does. l: [[name, text or bytes]] */
  choose = async (p, l) => {
    const [f] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(async () => void (await import('./js/inv/caselist.js')).openPicked())]); // prettier-ignore
    await f.setFiles(l.map(([name, t]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(t) })));
  },
  graph = p =>
    G(p, G => {
      const name = i => G.node(i).label;
      return {
        nodes: G.M.c.nodes.map(({ id, kind, label, facts, by, more, note, url, lat, lon, hide, color }) => ({ id, kind, label, facts, by, more, note, url, lat, lon, hide, color })), // prettier-ignore
        links: G.M.c.edges.map(e => ({ t: `${name(e.a)} | ${e.label} | ${name(e.b)}`, c: e.c, by: e.by, facts: e.facts, note: e.note, checked: !!e.checked })), // prettier-ignore
        watched: G.M.c.targets.map(name),
        name: G.M.c.name,
        undo: G.nextUndo(),
      };
    });

const reading = async () => {
  const p = await start(),
    r = await p.evaluate(async () => {
      const I = await import('./js/inv/intake.js'),
        roles = t => {
          const rows = I.rowsOf(t);
          return [I.hasHeads(rows), I.rolesOf(rows[0], rows.slice(1)).join()];
        };
      return {
        rows: [
          I.rowsOf('a,b\r\n"x, ""y""\nz",2\r\n\r\n'),
          I.rowsOf('sep=;\na;b\n1,5;2'),
          I.rowsOf('Name;Amount\nAcme, Ltd;1,5\nBeta, Inc;2,5\n'),
          I.rowsOf("Name\tNote\n'=x\t'-5 +y\n"),
          I.rowsOf('only\none\ncolumn'),
        ],
        roles: [
          roles('Name,Type,Country,Website\nAcme,Company,Malta,https://example.com\nBeta,Company,Italy,https://example.org'),
          roles('Source,Target,Relationship\nAcme,Beta,owns\nBeta,Gamma,owns'),
          roles('Firma;Ort;Breite;Länge\nAcme;Bern;46,95;7,44\nBeta;Zug;47,1;8,5'),
          roles('Number,Title\n1,First thing\n2,Second thing'),
          roles('Jane Roe,2001\nSam Poe,2002'),
        ],
        kinds: ['Company', 'ship', 'Organisation', 'Person', 'IP address', 'nonsense', ''].map(I.toKind),
      };
    });
  check('quotes, line breaks in cells and empty lines are read', JSON.stringify(r.rows[0]) === '[["a","b"],["x, \\"y\\"\\nz","2"]]', r.rows[0]); // prettier-ignore
  check('the sign between the cells is found', r.rows[1][1].join('|') === '1,5|2' && r.rows[2][1].join('|') === 'Acme, Ltd|1,5' && r.rows[3][0].length === 2, r.rows); // prettier-ignore
  check('the apostrophe against formulas is taken off', r.rows[3][1].join('|') === '=x|-5 +y', r.rows[3]);
  check('one column is a list', r.rows[4].length === 3 && r.rows[4][0].length === 1, r.rows[4]);
  check('a list of items is understood', r.roles[0].join() === 'true,name,kind,fact,url', r.roles[0]);
  check('so is a list of links', r.roles[1].join() === 'true,name,to,rel', r.roles[1]);
  check('and one in German with positions', r.roles[2].join() === 'true,name,fact,lat,lon', r.roles[2]);
  check('a number is not the name', r.roles[3].join() === 'true,fact,name', r.roles[3]);
  check('a list without headings has none', r.roles[4].join() === 'false,name,fact', r.roles[4]);
  check('kinds are known by other words too', r.kinds.join() === 'org,vessel,org,person,ip,,', r.kinds);
};
const lists = on => async () => {
  const p = await start(on === 'phone' ? phone : {}),
    say = t => `${on}: ${t}`,
    d = p.locator('dialog');
  await G(p, G => {
    G.M.c.name = 'Mine';
    G.add('org', 'Acme Ltd', { facts: { Founded: '1990' } });
    G.add('org', 'Müller AG');
    G.changed();
    return G.flush();
  });
  // written by Excel on a computer in Europe: semicolons, and letters of its own
  const text = 'Firma;Gründung;Land;Mutter\r\nAcme Ltd;2009;Malta;Holding SA\r\nMüller AG;1950;Schweiz;\r\n;;leer;\r\nNeu GmbH;2020;;Holding SA\r\n'; // prettier-ignore
  await choose(p, [['liste.csv', Uint8Array.from([...text].map(c => c.codePointAt(0)))]]);
  await d.waitFor();
  await d.locator('select[aria-label="What is “Mutter”?"]').selectOption('to');
  await d.locator('label:has-text("The items are") select').selectOption('org');
  await d.locator('label:has-text("linked to is") select').selectOption('org');
  await d.getByText('This gives 4 items and 2 links. 1 row without a name is left out.').waitFor();
  check(say('the window says what comes of the list'), true);
  const side = await p.evaluate(() => document.querySelector('dialog .in').scrollWidth - document.querySelector('dialog .in').clientWidth); // prettier-ignore
  check(say('and fits on the screen'), side <= 0, side);
  await d.locator('button:text-is("Add to “Mine”")').click();
  await d.waitFor({ state: 'detached' });
  let g = await graph(p);
  const acme = g.nodes.find(n => n.label === 'Acme Ltd');
  check(say('what is there already is not added twice'), g.nodes.length === 4 && g.nodes.filter(n => n.label === 'Müller AG').length === 1, g.nodes); // prettier-ignore
  check(
    say('its own answer stays, the other one names the list'),
    acme.facts.Land === 'Malta' && g.links.some(l => l.t === 'Acme Ltd | Mutter | Holding SA'),
    [acme, g.links],
  );
  check(say('new items say which file they are from'), g.nodes.find(n => n.label === 'Neu GmbH').by === 'the file “liste.csv”', g.nodes); // prettier-ignore
  await p.click('#toasts button:text-is("Undo")');
  g = await graph(p);
  check(say('one press takes it back'), g.nodes.length === 2 && !g.links.length && !g.nodes[0].facts.Land, g);
  /* a list of links, as a new case */
  await choose(p, [
    ['links.tsv', 'Source\tTarget\tRelationship\nJane Roe\texample.org\tregistered\n8.8.8.8\texample.org\thosts\n'],
  ]);
  await d.getByText('This gives 3 items and 2 links.').waitFor();
  await d.locator('button:text-is("Make a new case of it")').click();
  await d.waitFor({ state: 'detached' });
  g = await graph(p);
  check(say('links become a case of their own'), g.name === 'links' && g.links.map(l => l.t).join() === 'Jane Roe | registered | example.org,8.8.8.8 | hosts | example.org', g); // prettier-ignore
  check(say('each name is taken for what it is'), g.nodes.map(n => n.kind).sort().join() === 'domain,ip,person', g.nodes); // prettier-ignore
  check(say('the first case is still there'), (await G(p, async G => (await G.cases()).some(c => c.name === 'Mine' && c.nodes.length === 2))) === true); // prettier-ignore
  await choose(p, [['book.xlsx', 'PK']]);
  await p.locator('#toasts', { hasText: 'Save the sheet as CSV' }).waitFor();
  check(say('a workbook is refused with what to do'), true);
};
const others = async () => {
  const p = await start(),
    d = p.locator('dialog');
  const yed = `<?xml version="1.0"?><graphml xmlns="http://graphml.graphdrawing.org/xmlns" xmlns:y="http://www.yworks.com/xml/graphml"><key id="d0" for="node" yfiles.type="nodegraphics"/><key id="d1" for="node" attr.name="type" attr.type="string"/><key id="d2" for="node" attr.name="City" attr.type="string"/><graph edgedefault="directed"><node id="n0"><data key="d1">Company</data><data key="d2">Bern</data><data key="d0"><y:ShapeNode><y:NodeLabel>Acme Ltd</y:NodeLabel></y:ShapeNode></data></node><node id="n1"><data key="d0"><y:ShapeNode><y:NodeLabel>example.org</y:NodeLabel></y:ShapeNode></data></node><edge source="n0" target="n1"><data key="d9"><y:PolyLineEdge><y:EdgeLabel>owns</y:EdgeLabel></y:PolyLineEdge></data></edge></graph></graphml>`;
  await choose(p, [['plan.graphml', yed]]);
  await d.getByText('This gives 2 items and 1 link.').waitFor();
  await d.locator('button.hot').click();
  await d.waitFor({ state: 'detached' });
  let g = await graph(p);
  check('a graph from yEd is read', g.links[0].t === 'Acme Ltd | owns | example.org' && g.nodes[0].kind === 'org' && g.nodes[0].facts.City === 'Bern', g); // prettier-ignore
  const gephi = `<gexf xmlns="http://www.gexf.net/1.2draft" version="1.2"><graph><attributes class="node"><attribute id="0" title="Degree" type="integer"/></attributes><nodes><node id="1" label="Jane Roe"><attvalues><attvalue for="0" value="3"/></attvalues></node><node id="2" label="Sam Poe"/></nodes><edges><edge id="0" source="1" target="2"/><edge id="1" source="1" target="9"/></edges></graph></gexf>`;
  await choose(p, [['net.gexf', gephi]]);
  await d.getByText('This gives 2 items and 1 link.').waitFor();
  await d.locator('button.hot').click();
  await d.waitFor({ state: 'detached' });
  g = await graph(p);
  check('so is one from Gephi', g.links.some(l => l.t === 'Jane Roe | linked to | Sam Poe') && g.nodes.find(n => n.label === 'Jane Roe').facts.Degree === '3', g); // prettier-ignore
  for (const [name, t, say] of [
    ['bad.graphml', '<graphml><node', /damaged/],
    ['page.xml', '<html><b/></html>', /holds no graph/],
    ['none.csv', '\n\n', /is empty/],
  ]) {
    await choose(p, [[name, t]]);
    await p.locator('#toasts .bad', { hasText: say }).waitFor();
    check(`${name} is refused with a sentence`, !(await d.count()));
  }
  check('and nothing was added', (await graph(p)).nodes.length === g.nodes.length);
};
/* what this site saves, read back */
const back = async () => {
  const p = await start(),
    d = p.locator('dialog'),
    files = await p.evaluate(async () => {
      const G = await import('./js/inv/model.js'),
        F = await import('./js/inv/files.js'),
        { csv } = await import('./js/core/dom.js');
      await (await import('./js/inv/sample.js')).openSample();
      const [a, b] = G.M.c.nodes;
      G.add('person', 'Jane Roe', { facts: { Born: '1999-01-02' } }); // another one of this name
      Object.assign(a, { note: 'Two\nlines; and "more"', url: 'https://example.com/x?a=1&b=2', color: '#ff5d6e' });
      a.facts.Formula = '=1+1';
      a.facts.Text = 'a: b; c: d';
      b.hide = true;
      const e = G.M.c.edges[0];
      Object.assign(e, { note: 'checked it', checked: 1e12, facts: { Since: '2020-01-01' } });
      G.M.c.targets = [a.id];
      G.changed();
      await G.flush();
      return [
        ['items.csv', csv(F.itemRows(G.M.c))],
        ['links.csv', csv(F.linkRows(G.M.c))],
        ['graph.gexf', F.gexf(G.M.c)],
        ['graph.graphml', F.graphml(G.M.c)],
      ];
    }),
    was = await graph(p),
    marks = (x, name) => (x === 'You' ? x : `${x}, as the file “${name}” says`),
    // the other way round: what the sources should be called, and what these files cannot hold
    as = (g, name, more) => ({
      nodes: g.nodes.map(n => JSON.stringify([n.kind, n.label, Object.entries(n.facts).map(([k, v]) => [k, String(v)]).sort(), marks(n.by, name), n.note, n.url, n.lat, n.lon, ...more(n)])).sort(), // prettier-ignore
      links: g.links.map(l => JSON.stringify([l.t, l.c, marks(l.by, name), l.facts, l.note, l.checked])).sort(),
    }),
    plain = (g, more) => ({
      nodes: g.nodes.map(n => JSON.stringify([n.kind, n.label, Object.entries(n.facts).map(([k, v]) => [k, String(v)]).sort(), n.by, n.note, n.url, n.lat, n.lon, ...more(n)])).sort(), // prettier-ignore
      links: g.links.map(l => JSON.stringify([l.t, l.c, l.by, l.facts, l.note, l.checked])).sort(),
    }),
    odd = (a, b) => [a.find(x => !b.includes(x)), b.find(x => !a.includes(x))].filter(Boolean);
  for (const [l, name, more] of [
    [files.slice(0, 2), 'items.csv and links.csv', n => [!!n.hide]],
    [[files[2]], 'graph.gexf', n => [n.color]],
    [[files[3]], 'graph.graphml', () => []],
  ]) {
    await choose(p, l);
    await d.getByText(`This gives ${was.nodes.length} items and ${was.links.length} links.`).waitFor();
    await d.locator('button:text-is("Make a new case of it")').click();
    await d.waitFor({ state: 'detached' });
    const now = await graph(p),
      [a, b] = [as(was, name, more), plain(now, more)];
    check(`${name}: the items come back as they were`, !odd(a.nodes, b.nodes).length, odd(a.nodes, b.nodes).slice(0, 4));
    check(`${name}: so do the links`, !odd(a.links, b.links).length, odd(a.links, b.links).slice(0, 4));
    if (l.length > 1) check(`${name}: and what is watched`, now.watched.join() === was.watched.join(), now.watched);
  }
  /* into the case they are from */
  await G(p, async G => (await G.open('HB-EXAMPLE'), 1));
  await choose(p, files.slice(0, 2));
  await d.locator('button.hot').click();
  await d.waitFor({ state: 'detached' });
  const same = await graph(p);
  check('into the case they are from they add no second item', same.nodes.length === was.nodes.length && same.links.length === was.links.length, [same.nodes.length, was.nodes.length, same.links.length, was.links.length]); // prettier-ignore
  await G(p, G => G.back());
  await choose(p, [files[1]]);
  await d.locator('button.hot').click();
  await d.waitFor({ state: 'detached' });
  const links = await graph(p);
  check('links alone find their items', links.nodes.length === was.nodes.length && links.nodes.every((n, i) => n.more?.join() === was.nodes[i].more?.join()), links.nodes.slice(0, 3)); // prettier-ignore
};
await together([reading, lists('desktop'), lists('phone'), others, back], e => check('no step fails', false, e.stack.split('\n').slice(0, 6).join(' '))); // prettier-ignore
for (const [ctx, errs] of all) {
  check('no errors on the page', !errs.length, errs);
  await ctx.close();
}
await br.close();
close();
done();
