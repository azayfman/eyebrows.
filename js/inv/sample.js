import * as G from './model.js';
import { M } from './model.js';
// An example case for the first look around. Every name in it is made up, and its texts tell what to try.
const ID = 'HB-EXAMPLE',
  SRC = 'Example register';
const made = () => {
  const now = Date.now(),
    item = (id, kind, label, facts = {}, more = {}) => ({ id, kind, label, facts, by: SRC, at: now, x: 0, y: 0, ...more }),
    link = (a, label, b, c, more = {}) => ({ id: `${a}-${b}`, a, b, label, c, by: SRC, at: now, ...more });
  return {
    id: ID,
    name: 'Example case: who is behind the ship?',
    objective: 'Who owns the cargo ship Example Star? Everything in this case is made up, to show how the graph works.',
    summary:
      'The ship belongs to Example Shipping Ltd. The register names Example Holding AG as its owner and Jane Roe as its director. An article names a Jane Roe as well, but only the name fits, so its line is dotted.',
    created: now,
    updated: now,
    nodes: [
      item(
        'ship',
        'vessel',
        'Example Star',
        { Type: 'Cargo ship', Flag: 'Malta', Built: '2009' },
        {
          note: 'Start here. Lines lead from the ship to what is known about it. Press another item to see its details and its sources.',
        },
      ),
      item('ltd', 'org', 'Example Shipping Ltd', { Country: 'Malta', Founded: '2009-03-05', Status: 'Active' }),
      item(
        'ag',
        'org',
        'Example Holding AG',
        { Country: 'Switzerland', Founded: '1998-11-20', Status: 'Active' },
        { note: 'To try it out: press “Change” next to a link below, and say how sure you are of it.' },
      ),
      item('jane', 'person', 'Jane Roe', { Born: '1970', Role: 'Director' }, { note: 'The register gives her year of birth.' }),
      item(
        'article',
        'document',
        'Article: Jane Roe wins a sailing race',
        { Date: '2021-06-12' },
        {
          by: 'Example newspaper',
          note: 'This may be another Jane Roe: only the name fits. That is what a dotted line means. When you know that she is somebody else, delete the article or its link.',
        },
      ),
      item('site', 'domain', 'example.org', { Registered: '1995-08-31' }),
      item('mail', 'email', 'office@example.org'),
      item('hamburg', 'place', 'Port of Hamburg', { Country: 'Germany' }, { lat: 53.5403, lon: 9.9713 }),
      item('bern', 'place', 'Bern', { Country: 'Switzerland' }, { lat: 46.948, lon: 7.4474 }),
      item('valletta', 'place', 'Valletta', { Country: 'Malta' }, { lat: 35.8989, lon: 14.5146 }),
      item(
        'call',
        'event',
        'The ship calls at Hamburg',
        { Date: '2024-03-05 07:30' },
        {
          by: 'You',
          lat: 53.5403,
          lon: 9.9713,
          note: 'An event of your own. The Case desk puts all dates into one timeline.',
        },
      ),
    ],
    edges: [
      link('ship', 'owned by', 'ltd', 3),
      link('ltd', 'owned by', 'ag', 2),
      link('ltd', 'directed by', 'jane', 3, { facts: { From: '2015-01-02' } }),
      link('article', 'may be about', 'jane', 1, { by: 'Example newspaper' }),
      link('ltd', 'has the website', 'site', 3),
      link('site', 'lists', 'mail', 2),
      link('ag', 'is in', 'bern', 3),
      link('ltd', 'is in', 'valletta', 3),
      link('ship', 'took part in', 'call', 3, { by: 'You' }),
      link('call', 'happened in', 'hamburg', 3, { by: 'You' }),
    ],
    targets: [],
    log: [{ t: now, text: 'This example was opened. What lookups find is listed here.' }],
  };
};
/** Opens the example, the one that is here already or a new one. */
export async function openSample() {
  const here = (await G.cases()).some(c => c.id === ID),
    id = here ? ID : await G.putCase(made());
  if (!here) M.loose.add(id); // the graph arranges it when it is shown
  if (!(await G.open(id))) return false;
  return true;
}
