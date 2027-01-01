// Questions about where something is: a town with its country, several countries, the capital Washington, and what a source lists.
// Each question has the one answer that it should give, for companies whose addresses are easily mistaken for each other.
import { serve, browser, context, open, checks } from './lib.mjs';
const { check, done } = checks('questions-where'),
  { base, close } = await serve(),
  br = await browser();
const COMPANIES = [
  ['Texan', '1 Main Street, Paris, TX 75460'],
  ['Rhone', '2 Rue Neuve, 69001 Lyon, France'],
  ['Seine', '5 Rue de Rivoli, 75001 Paris, France'],
  ['Capitol', '200 Massachusetts Ave NW Ste 600, Washington, DC'],
  ['Potomac', '1 K Street NW, Washington, D.C.'],
  ['Rainier', '5 Pike Street, Seattle, Washington'],
  ['Spree', 'Unter den Linden 1, Berlin', 'DE'],
  ['Brandywine', '1 Market Street, Wilmington, DE 19801'],
  ['Fjord', 'Storgata 1, Oslo', 'NO'],
  ['Bryggen', 'Bryggen 1, Bergen, Norway'],
  ['Peachtree', '1 Peachtree Street, Atlanta, GA'],
  ['Rustaveli', 'Rustaveli 1, Tbilisi, Georgia'],
  ['Willamette', 'Portland, Oregon'],
  ['Casco', 'Portland, Maine'],
  ['Beacon', '12 Washington Street, Boston, MA'],
  ['Plain', '14 K Street NW, Washington'], // the capital or the state
  ['Isar', 'Boltzmannstrasse 1, 85748 Garching, Germany'],
  ['Regnitz', 'FREYESLEBENSTR 1 ERLANGEN ALLEMAGNE', 'FR'], // as a register in France writes it
  ['Maple', 'Bay Street 1, Toronto, ON, CA', 'CA-ON'],
  ['Sunset', '1 Sunset Boulevard, Los Angeles, CA'],
  ['Gamla', 'Stockholm, Sweden'],
  ['Thames', 'Queens Avenue 1, London, Ontario, Canada'],
  ['Strand', 'Strand 1, London, United Kingdom'],
];
const IN = 'Which companies are in ';
/* [question, who the answer names, whether it is sure, who only may belong there] */
const ASKED = [
  // a town with its country or state means both
  [IN + 'Paris, France?', 'Seine', true],
  [IN + 'Paris, Texas?', 'Texan', true],
  [IN + 'Paris, TX?', 'Texan', true],
  [IN + 'Paris, Texas, USA?', 'Texan', true],
  [IN + 'Paris, Norway?', '', false],
  [IN + 'Paris?', 'Texan,Seine', true],
  [IN + 'Lyon in France?', 'Rhone', true],
  [IN + 'the city of Lyon in France?', 'Rhone', true],
  [IN + 'Erlangen, Germany?', 'Regnitz', true],
  [IN + 'Erlangen, France?', '', false],
  [IN + 'Oslo, Norway?', 'Fjord', true],
  [IN + 'Oslo, NO?', 'Fjord', true],
  [IN + 'Norway, Oslo?', 'Fjord', true],
  ['which companies are in oslo norway', 'Fjord', true],
  ['List all companies in Oslo, Norway', 'Fjord', true],
  [IN + 'Oslo, Sweden?', '', false],
  [IN + 'Berlin, DE?', 'Spree', true],
  [IN + 'Wilmington, DE?', 'Brandywine', true],
  [IN + 'Garching, Germany?', 'Isar', true],
  [IN + 'Garching, Austria?', '', false],
  [IN + 'Portland, Oregon?', 'Willamette', true],
  [IN + 'Portland, ME?', 'Casco', true],
  [IN + 'Portland, Texas?', '', false],
  [IN + 'London, Ontario?', 'Thames', true],
  [IN + 'London, UK?', 'Strand', true],
  [IN + 'Los Angeles, CA?', 'Sunset', true],
  [IN + 'Toronto, Canada?', 'Maple', true],
  [IN + 'Atlanta, Georgia?', 'Peachtree', true],
  [IN + 'Tbilisi, Georgia?', 'Rustaveli', true],
  [IN + 'Georgia, USA?', 'Peachtree', true],
  ['How many companies are in Paris, France?', /^1 of 23 /, true],
  ['How many companies are in Erlangen, Germany?', /^1 of 23 /, true],
  // several countries, states or towns: each of them
  [IN + 'Norway or Sweden?', 'Fjord,Bryggen,Gamla', true],
  [IN + 'Norway and Sweden?', 'Fjord,Bryggen,Gamla', true],
  [IN + 'Norway, Sweden and France?', 'Rhone,Seine,Fjord,Bryggen,Regnitz,Gamla', true],
  [IN + 'Norway, Sweden?', 'Fjord,Bryggen,Gamla', true],
  [IN + 'Norway and which are in Sweden?', 'Fjord,Bryggen,Gamla', true],
  [IN + 'Oregon, Maine and Texas?', 'Texan,Willamette,Casco', true],
  [IN + 'the states of Oregon and Maine?', 'Willamette,Casco', true],
  [IN + 'Oslo or Stockholm?', 'Fjord,Gamla', true],
  [IN + 'Norway or Peru?', 'Fjord,Bryggen', false],
  [IN + 'Paris, Texas and Lyon, France?', 'Texan,Rhone', true],
  [IN + 'Paris, Texas or Norway?', 'Texan,Fjord,Bryggen', true],
  [IN + 'Oslo, Norway or Stockholm, Sweden?', 'Fjord,Gamla', true],
  [IN + 'both Norway and Sweden?', '', false],
  [IN + 'Norway in insurance?', 'Fjord,Bryggen', false],
  ['How many companies are in Norway and how many in Sweden?', /^This was not answered/, false],
  // the capital and the state
  [IN + 'Washington, DC?', 'Capitol,Potomac', false, 'Plain'],
  [IN + 'Washington D.C.?', 'Capitol,Potomac', false, 'Plain'],
  [IN + 'the District of Columbia?', 'Capitol,Potomac', false, 'Plain'],
  [IN + 'Washington?', 'Rainier', false, 'Capitol,Potomac,Plain'],
  [IN + 'the state of Washington?', 'Rainier', false, 'Plain'],
  [IN + 'Washington, Oregon and Maine?', 'Rainier,Willamette,Casco', false, 'Capitol,Potomac,Plain'],
  [IN + 'Seattle, Washington?', 'Rainier', true],
  [IN + 'Seattle, WA?', 'Rainier', true],
  [IN + 'Boston?', 'Beacon', true],
  // letters with two meanings
  [IN + 'Germany?', 'Spree,Isar,Regnitz', true],
  [IN + 'Delaware?', 'Brandywine', true],
  [IN + 'California?', 'Sunset', true],
  [IN + 'Canada?', 'Maple,Thames', true],
  [IN + 'CA?', 'Maple,Sunset,Thames', false],
  // what a source lists, and a founder was not found
  ['Which people were found in LittleSis?', 'Ann,Bob,Cleo', true],
  ['Which people are listed by LittleSis?', 'Ann,Bob,Cleo', true],
  ['Which people are from LittleSis?', 'Ann,Bob,Cleo', true],
  ['How many people were found in LittleSis?', /^3 of 4 /, true],
  ['Which people come from Wikidata?', 'Dan', true],
  // born here, living there
  ['Which people were born in Norway?', 'Ann,Bob', true],
  ['Which people were born in Norway and live in Sweden?', 'Ann', true],
  ['Which people were born in Bergen, Norway?', 'Ann', true],
  ['Which people were born in Sweden?', '', false],
  ['Which people from Norway live in Sweden?', 'Ann', true],
];
try {
  const ctx = await context(br),
    { p, errs } = await open(ctx, base, '#/investigate/graph');
  await p.waitForSelector('.ask input', { timeout: 20000 });
  const got = await p.evaluate(
    async ([companies, asked]) => {
      const G = await import('./js/inv/model.js'),
        { plain } = await import('./js/inv/questions.js');
      await (await import('./js/inv/kinds.js')).learnPlaces(60000);
      for (const [name, Address, land] of companies)
        G.add('org', name, { by: 'Register', facts: { Address, ...(land && { 'Registered in': land }) } });
      const who = (name, by, facts) => G.add('person', name, { by, facts });
      who('Ann', 'LittleSis', { 'Place of birth': 'Bergen, Norway', Address: 'Stockholm, Sweden' });
      who('Bob', 'LittleSis', { 'Place of birth': 'Oslo, Norway', Address: 'Storgata 2, Oslo, Norway' });
      who('Cleo', 'LittleSis', { Described: 'Founder of a company' });
      who('Dan', 'Wikidata', { Described: 'Founder of another company' });
      G.changed();
      return asked.map(q => plain(q));
    },
    [COMPANIES, ASKED.map(x => x[0])],
  );
  const names = s => [...s].filter(Boolean).sort().join(),
    known = new Set([...COMPANIES.map(x => x[0]), 'Ann', 'Bob', 'Cleo', 'Dan']);
  for (const [i, [q, want, sure, may = '']] of ASKED.entries()) {
    const a = got[i] || { t: '' },
      found = a.t.split('\n').filter(x => known.has(x)),
      doubt = [...a.t.matchAll(/may belong here\.[^\n]*: ([^:\n]*)\.(?:\n|$)/g)].flatMap(x => x[1].split('; '));
    check(
      `${q} -> ${want instanceof RegExp ? want.source : want || 'nobody'}${may && `, perhaps ${may}`}`,
      (want instanceof RegExp
        ? want.test(a.t)
        : names(found) === names(want.split(',')) && names(doubt) === names(may.split(','))) &&
        a.sure === sure &&
        !/ {2}|“”|\bstate of (?:wash|geor)|[|]/.test(a.t),
      a,
    );
  }
  check('no page errors', !errs.length, errs.join(' | '));
} finally {
  await br.close();
  await close();
}
done();
