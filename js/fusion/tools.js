// What Claude may use of this app to answer a question: what was collected, the layers of the map around a place, the crimes reported
// there, and some registers that need no key. All of it only reads.
// A wish to look something up may come from a text that Claude has read, so nothing is taken on trust: every input is checked here,
// and whatever sends a name to another website shows that name to the reader and asks first.
import { ago, day, fold, num, plural } from '../core/dom.js';
import { borders, findPlaces, km as away } from '../core/geo.js';
import { snap } from '../core/net.js';
import { dist } from '../core/units.js';
import { asText } from '../map/send.js';
import { lineOf } from './read.js';
import { searchItems, searchTerms } from './words.js';

const DAY = 864e5,
  HEAD = 'time | source | how sure | new | title | text | countries';
/* Layers that say something about one place, as Claude can ask for them. Each has its own distance in js/inv/around.js. */
export const LAYERS_FOR = {
  quakes: 'earthquakes of the last days',
  gdacs: 'disaster alerts',
  volc: 'volcanoes',
  fires: 'fires seen from space',
  storms: 'weather warnings in the US',
  warneu: 'weather warnings in Europe',
  cityair: 'air quality',
  rad: 'radiation sensors',
  airports: 'airports',
  delays: 'flight delays in the US',
  nofly: 'no-fly zones in the US',
  ports: 'sea ports',
  choke: 'sea straits and canals and their ship traffic',
  plants: 'power plants',
  dcs: 'data centres',
  landings: 'where undersea cables come ashore',
  milsites: 'military sites',
  mil: 'military aircraft in the air now',
  front: 'front lines and occupied areas',
  gps: 'areas with disturbed GPS',
  harm: 'documented harm to civilians in Ukraine',
  gdelt: 'press reports of conflict',
  launches: 'rocket launch sites with coming launches',
  cams: 'road cameras',
  alpr: 'licence plate readers',
};
/* Registers and lists that answer about one name. Each: kind of item, lookup in js/inv/lookups.js, what it says, and whether only
   files of this site are read, so that the name goes nowhere. None of them is about private persons. */
export const REGISTERS = {
  website_registration: ['domain', 'rdap', 'who registered a website and when'],
  website_servers: ['domain', 'dns', 'its addresses and mail servers'],
  website_owner: ['domain', 'behind', 'who is behind a website and where it runs'],
  website_breaches: ['domain', 'breach', 'known data breaches of a website'],
  internet_address: ['ip', 'ipwho', 'network and rough area of an internet address'],
  company_profile: ['org', 'wdorg', 'owners, leaders and head office of a company or agency'],
  company_entity: ['org', 'gleif', 'legal entity and parent company'],
  company_filings: ['org', 'sec', 'US stock market filings'],
  company_contracts: ['org', 'spend', 'US government contracts'],
  company_ransomware: ['org', 'ransom', 'whether a ransomware gang has named a company'],
  company_sanctions: ['org', 'lists', 'sanctions lists of the US, UN, UK and EU', true],
  ship_sanctions: ['vessel', 'lists', 'the same lists for a ship, by name or IMO number', true],
  weakness: ['cve', 'cve', 'what a software weakness (CVE number) is and whether it is being used'],
  encyclopedia: ['topic', 'wiki', 'the Wikipedia article on a subject, place or organisation'],
};

const text = (v, what) => {
    const s = (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim();
    if (!s) throw new Error(`${what} is missing.`);
    if (s.length > 120) throw new Error(`${what} is too long. 120 characters at most.`);
    return s;
  },
  between = (v, least, most, or) => (Number.isFinite(v) ? Math.min(most, Math.max(least, v)) : or),
  deg = p => `${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}`,
  far = k => (k < 1 ? 'less than 1 km' : `${num(Math.round(k))} km`),
  // the first sentences of a fault, in the words the reader gets too
  why = e => String(e?.message || e).slice(0, 200);

/* ---- places ---- */
/** A place with all that tells it apart from others of its name: "Athens, Georgia, United States". */
const full = p => [p.name, p.sub].filter(Boolean).join(', '),
  /** The same for the reader, without the word that says what kind of place it is. */
  called = p => [p.name, p.country ? '' : p.area ? p.sub.split(', ').slice(1).join(', ') : p.sub].filter(Boolean).join(', '),
  /** How an answer to Claude says which place it is about. */
  spot = (p, more = '') =>
    `Place: ${full(p)} (${deg(p)})${more}.${p.small ? ' This app knows no other place of that name. If another one is meant, add its country or give coordinates.' : ''}`,
  words = s =>
    fold(s)
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim(),
  // "Donetsk Oblast", "Gaza City": the lists hold such names without the word that says what it is
  KIND = /\s+(oblast|region|province|state|governorate|prefecture|county|district|department|city)$/i,
  // "Strait of Malacca" and "Malacca Strait" are the same one, and so are Bosporus and Bosphorus
  waters = s =>
    words(s)
      .replace(/\b(straits?|canal|channel|passage|of|the)\b/g, '')
      .replaceAll('ph', 'p')
      .replace(/ +/g, ' ')
      .trim();
/**
 * What a name can mean in the lists of this app. One place: it is clear. Several: full() of each leads to just that one.
 * None: the app does not know it.
 */
async function known(q) {
  const look = s => findPlaces(s, { online: false, n: 60 }),
    l = await look(q),
    [first, ...rest] = q.split(',').map(x => x.trim());
  if (l.why) throw new Error(l.why);
  // written the way it was offered: "Gaza, Province, Mozambique". "Russia, country" is clear as well
  const written =
    rest.length > 0 &&
    (await look(first)).find(
      x => words(full(x)) === words(q) || (x.country && x.same && rest.length === 1 && words(rest[0]) === 'country'),
    );
  if (written) return [written];
  if (l[0]?.sure) return [l[0]];
  // a town and the region it lies in the middle of are as good as one place
  const same = l.filter(x => x.same),
    apart = same.filter(x => !x.area || !same.some(y => !y.area && !y.country && away(x.lat, x.lon, y.lat, y.lon) < 30));
  // two of a name near the same city cannot be told apart by words, so the larger one stands for both
  if (apart.length) return apart.filter((x, i) => apart.findIndex(y => full(y) === full(x)) === i);
  const kind = KIND.exec(first),
    town = /city/i.test(kind?.[1]),
    bare =
      kind &&
      (await look([first.slice(0, kind.index), ...rest].join(', '))).filter(x => x.same && !x.country && !x.area === town);
  if (bare?.length) return bare;
  // "Congo" and "Darfur" are only a part of what the lists call them
  const part = l.filter(x => (x.country || x.area) && ` ${words(x.name)} `.includes(` ${words(first)} `));
  if (part.length) return part;
  const { places = {} } = await snap('chokepoints').catch(() => ({})),
    way = Object.entries(places).filter(([n]) => waters(n) === waters(q));
  if (way.length) return way.map(([name, [lat, lon]]) => ({ name, lat, lon }));
  return /^the /i.test(q) ? known(q.slice(4)) : [];
}
/**
 * Finds a place by its name or coordinates and gives it with the step that shows the work: [place, step]. say(name): what the step says.
 * When the name can mean several places, Claude hears which, and names one. Only what is in none of the lists is asked for outside, and
 * the reader is asked before that.
 */
async function place(name, say, step, signal) {
  const q = text(name, 'The place').replace(/^(.+?)\s*\(([^()\d]+)\)$/, '$1, $2'), // "Georgia (country)"
    s = step(say(q)),
    l = await known(q);
  signal?.throwIfAborted();
  if (l.length === 1) return [l[0], s];
  if (l.length) {
    s.end(`“${q}” can be one of ${num(l.length)} places, so Claude was asked which one it means`);
    throw new Error(
      `“${q}” can mean several places, so nothing was looked up yet. Ask again with the one that is meant, written exactly like this:\n${l
        .slice(0, 12)
        .map(x => `- ${full(x)}`)
        .join(
          '\n',
        )}${l.length > 12 ? `\n… and ${num(l.length - 12)} smaller ones: for those add the state or region and the country.` : ''}`,
    );
  }
  if (!(await s.may(`Claude asks for the place “${q}”, which this app does not know. Ask the place search of OpenStreetMap?`))) {
    s.end(`Not searched for, as you wished: “${q}”`, true);
    throw new Error('The reader did not want this name to be sent to a place search. Use a larger town nearby or coordinates.');
  }
  const got = await findPlaces(q, { n: 3 }),
    p = got.find(x => x.by === 'OpenStreetMap') || (!got.silent && got[0]);
  signal?.throwIfAborted();
  if (!p) {
    s.end(`Searched for the place “${q}”: ${got.silent ? 'no answer' : 'not found'}`, true);
    throw new Error(got.silent ? 'The place search did not answer.' : `No place called “${q}” was found.`);
  }
  return [p, s];
}

const tool = (name, description, properties, required) => ({
  name,
  description,
  input_schema: { type: 'object', properties, required, additionalProperties: false },
});
const PLACE = {
  type: 'string',
  description:
    'A town, region, country or sea in English. Many names stand for several places, so always give a town with its country, and with its state in the US: "Athens, Greece", "Athens, Georgia". For anything else, such as a mountain, a base or a part of a region, give coordinates such as "37.94, 23.65".',
};
const TOOLS = {
  search_items: tool(
    'search_items',
    'Searches everything this app has collected in the last days: news headlines, aid and UN news, disaster alerts, earthquakes, disease outbreaks, volcanoes, security news, ransomware claims, censorship, internet outages, press reports of conflict and rocket launches. Use it when the material holds only a part of them. It looks for whole words in titles and short texts, which are in English: use one to three telling words, no sentences.',
    {
      words: { type: 'string', description: 'The words to look for. An item that has all of them comes first.' },
      days: { type: 'number', description: 'Only items of the last so many days. Leave it out for all.' },
    },
    ['words'],
  ),
  items_near: tool(
    'items_near',
    'Lists the collected items that have a position within a distance of a place, the newest first. Most headlines have no position: search_items finds those by the name of the place.',
    {
      place: PLACE,
      km: { type: 'number', description: 'How far around it, 1 to 2000. 300 when left out.' },
      days: { type: 'number', description: 'Only items of the last so many days. Leave it out for all.' },
    },
    ['place'],
  ),
  map_near: tool(
    'map_near',
    `Says what the layers of the map hold around a place: how many, the nearest ones and what is newest. Ask only for the layers that matter for the question. Layers: ${Object.entries(
      LAYERS_FOR,
    )
      .map(([k, v]) => `${k} = ${v}`)
      .join('; ')}.`,
    {
      place: PLACE,
      layers: {
        type: 'array',
        items: { type: 'string', enum: Object.keys(LAYERS_FOR) },
        description: 'One to six layers.',
      },
      wider: { type: 'boolean', description: 'Looks three times as far as usual.' },
    },
    ['place', 'layers'],
  ),
  crimes_near: tool(
    'crimes_near',
    'Counts the crimes and emergency calls that police forces have published around a place, with the newest ones. Only some cities and countries publish them, most of them in the US; elsewhere it says so. Reports are not convictions, and a count says more about what is reported than about danger.',
    {
      place: {
        type: 'string',
        description:
          'A town with its country, and with its state in the US, such as "Seattle, Washington". For a part of a town better coordinates.',
      },
      km: { type: 'number', description: 'How far around it, 0.5 to 5. 1 when left out.' },
      days: { type: 'number', description: 'How many days back, 1 to 90. 30 when left out.' },
    },
    ['place'],
  ),
  look_up: tool(
    'look_up',
    `Asks one public register or list about one website, company, ship, internet address or weakness. Never about a private person. Most of them send the name to another website, so the reader is asked first. Registers: ${Object.entries(
      REGISTERS,
    )
      .map(([k, v]) => `${k} = ${v[2]}`)
      .join('; ')}.`,
    {
      register: { type: 'string', enum: Object.keys(REGISTERS) },
      name: { type: 'string', description: 'The name exactly as it is written, such as "example.com" or "Siemens AG".' },
    },
    ['register', 'name'],
  ),
};

/* ---- what each of them does: f(input, signal, step) gives a text ---- */
const since = (l, days) => (days ? l.filter(x => Date.now() - x.at < days * DAY) : l);
function shown(l, isNew, most = 25) {
  return [HEAD, ...l.slice(0, most).map(x => lineOf(x, isNew)), l.length > most && `… and ${num(l.length - most)} more.`]
    .filter(Boolean)
    .join('\n');
}
async function searched({ words, days }, signal, step, on) {
  const q = text(words, 'The words'),
    s = step(`Searching what was collected for “${q}”`),
    l = since(on.items(), between(days, 0.1, 1000)),
    { all, some, none } = searchItems(l, searchTerms(q, on.land, { within: l }));
  s.end(
    `Searched what was collected for “${q}”: ${all.length ? plural(all.length, 'item') : some.length ? `nothing with all the words, ${num(some.length)} with some` : 'nothing'}`,
  );
  return [
    `${num(l.length)} items searched. ${num(all.length)} have all the words${all.length ? ', the newest first' : ''}.`,
    all.length > 0 && shown(all, on.isNew),
    none.length > 0 && `No item has: ${none.map(t => t.say).join(', ')}.`,
    all.length < 5 && some.length > 0 && `With only some of the words, ${num(some.length)}:\n${shown(some, on.isNew, 10)}`,
    ...on.gaps(),
  ]
    .filter(Boolean)
    .join('\n');
}
async function around({ place: name, km, days }, signal, step, on) {
  const [p, s] = await place(name, q => `Looking for what was collected near ${q}`, step, signal),
    r = between(km, 1, 2000, 300),
    l = since(on.items(), between(days, 0.1, 1000))
      .filter(x => x.lat != null)
      .map(x => [x, away(p.lat, p.lon, x.lat, x.lon)])
      .filter(x => x[1] <= r);
  s.end(`Looked at what was collected within ${dist(r)} of ${called(p)}: ${l.length ? plural(l.length, 'item') : 'nothing'}`);
  return [
    `${spot(p)} ${plural(l.length, 'item')} with a position within ${num(r)} km.`,
    l.length > 0 && `distance | ${HEAD}`,
    ...l.slice(0, 25).map(([x, k]) => `${far(k)} | ${lineOf(x, on.isNew)}`),
    l.length > 25 && `… and ${num(l.length - 25)} more.`,
    ...on.gaps(),
  ]
    .filter(Boolean)
    .join('\n');
}
const brief = s => (s.length > 120 ? s.slice(0, 120).replace(/,[^,]*$/, ' and others') : s);
const plainFact = ([k, v]) => k && asText(v) && `${k}: ${asText(v).slice(0, 160)}`;
async function mapped({ place: name, layers, wider }, signal, step) {
  const ids = [...new Set(Array.isArray(layers) ? layers : [])].filter(k => Object.hasOwn(LAYERS_FOR, k)).slice(0, 6);
  if (!ids.length) throw new Error(`Name at least one of these layers: ${Object.keys(LAYERS_FOR).join(', ')}.`);
  const [p, s] = await place(name, q => `Looking at the map around ${q}`, step, signal),
    { look } = await import('../inv/around.js'),
    rows = await look(p, { ids, wide: wider ? 3 : 1, signal });
  s.end(
    `Looked at the map around ${called(p)}: ${rows.map(r => `${r.name} (${r.err ? 'no answer' : num(r.n) + (r.cut ? ' or more' : '')})`).join(', ')}`,
  );
  return [
    spot(p),
    ...rows.map(r =>
      r.err
        ? `## ${r.name}: no answer (${r.err}), so nothing is known from it.`
        : [
            `## ${r.name}, within ${num(r.km)} km: ${num(r.n)}${r.cut ? ' or more' : ''}. Source: ${brief(r.source || 'this app')}${r.asOf ? `, copy of ${day(r.asOf)}` : ''}.`,
            r.newest && `The newest is from ${day(r.newest)}.`,
            ...r.near.map(({ k, d }) =>
              [`- ${far(k)}: ${d.title}`, d.sub, ...(d.facts || []).slice(0, 6).map(plainFact)].filter(Boolean).join('; '),
            ),
          ]
            .filter(Boolean)
            .join('\n'),
    ),
  ].join('\n');
}
async function crimes({ place: name, km, days }, signal, step) {
  const [p, s] = await place(name, q => `Looking for crimes reported near ${q}`, step, signal),
    r = between(km, 0.5, 5, 1),
    d = Math.round(between(days, 1, 90, 30)),
    [C, { SOURCES }, { GROUPS }, { details }] = await Promise.all([
      import('../crime/search.js'),
      import('../crime/sources.js'),
      import('../crime/groups.js'),
      import('../crime/layer.js'),
      borders().catch(() => {}),
    ]),
    use = SOURCES.filter(x => C.covers(x, p, r));
  if (!use.length) {
    s.end(`Looked for crimes reported near ${called(p)}: no police force publishes them there`);
    return `${spot(p)} No police force publishes its reports for this place, so nothing is known about crime there. The nearest areas that do: ${C.nearest(
      p,
    )
      .map(x => `${x.s.area} (${far(x.k)})`)
      .join(', ')}.`;
  }
  const parts = await Promise.all(
    use.map(async x => {
      const live = x.kind === 'live',
        back = live ? C.hoursOf(x) / 24 : x.coarse === 'month' ? d : d + x.lag;
      try {
        const { rows, cut } = await C.ask(x, signal, back, { at: p, km: Math.max(r, x.wide || 0) }),
          newest = Math.max(0, ...rows.map(y => y.when)),
          // publishers are some days late, so the days are counted back from their newest report
          l = (live ? rows : rows.filter(y => y.when > newest - d * DAY)).sort((a, b) => b.when - a.when);
        return { x, l, cut, newest, live };
      } catch (e) {
        signal?.throwIfAborted();
        return { x, err: C.inWords(e, x) };
      }
    }),
  );
  const n = parts.reduce((t, x) => t + (x.l?.length || 0), 0),
    dead = parts.filter(x => x.err);
  s.end(
    `Looked for crimes and calls reported near ${called(p)}: ${dead.length === parts.length ? 'no answer' : num(n)}${dead.length && dead.length < parts.length ? `, ${plural(dead.length, 'source')} did not answer` : ''}`,
  );
  return [
    `${spot(p, `, ${r} km around it`)} Reports are not convictions.`,
    ...parts.map(({ x, l, cut, newest, live, err }) =>
      err
        ? `## ${x.name}: no answer (${err}), so nothing is known from it.`
        : [
            `## ${x.name} (${live ? 'emergency calls' : 'reported crimes'}${x.about ? `, only ${x.about}` : ''}), published ${x.late}: ${num(l.length)}${cut ? ' or more' : ''}${l.length && !live ? ` in the ${d} days up to ${day(newest)}` : live ? ' in the last day or two' : ''}.`,
            l.length > 0 &&
              `By kind: ${GROUPS.map(g => [g[1], l.filter(y => y.group === g[0]).length])
                .filter(g => g[1])
                .map(g => g.join(' '))
                .join(', ')}.`,
            ...l.slice(0, 12).map(y => {
              const t = details(y, p.name);
              return `- ${[t.title, t.sub, ...t.facts.filter(f => /^(Where|Distance)$/.test(f[0])).map(plainFact)].filter(Boolean).join('; ')}`;
            }),
          ]
            .filter(Boolean)
            .join('\n'),
    ),
  ].join('\n');
}
async function register({ register: id, name }, signal, step) {
  if (!Object.hasOwn(REGISTERS, id))
    throw new Error(`There is no register called that. There are: ${Object.keys(REGISTERS).join(', ')}.`);
  const [kind, lookup, , inside] = REGISTERS[id],
    q = text(name, 'The name'),
    { byId } = await import('../inv/lookups.js'),
    { clean } = await import('../inv/kinds.js'),
    L = byId(lookup),
    item = { kind, label: clean(kind, q), facts: {} },
    no = L.why(item);
  if (no) throw new Error(no);
  const s = step(`Looking up “${item.label}”: ${L.name}`);
  if (!inside && !(await s.may(`Claude wants to look up “${item.label}”: ${L.name}. The name goes to ${L.src}.`))) {
    s.end(`Not looked up, as you wished: “${item.label}”`, true);
    throw new Error('The reader did not want this look-up. Go on without it, and say that it was left out.');
  }
  let r;
  try {
    r = await L.run(item, { signal });
  } catch (e) {
    signal?.throwIfAborted();
    s.end(`Looked up “${item.label}” (${L.src}): no answer. ${why(e)}`, true);
    throw new Error(`No answer from ${L.src}: ${why(e)}. So nothing is known from it.`, { cause: e });
  }
  const facts = Object.entries(r.facts || {})
      .map(plainFact)
      .filter(Boolean),
    items = r.items || [],
    bad = r.failed || [];
  s.end(
    `Looked up “${item.label}” (${L.src}): ${items.length ? plural(items.length, 'result') : facts.length ? plural(facts.length, 'detail') : 'nothing found'}${bad.length ? `, no answer from ${bad.map(f => f.site).join(', ')}` : ''}`,
  );
  return [
    `${L.name}, for “${item.label}”. Source: ${L.src}, asked ${ago(Date.now())}.`,
    ...facts.map(f => `- ${f}`),
    ...items
      .slice(0, 25)
      .map(
        x =>
          `- ${[x.rel, x.label].filter(Boolean).join(': ')}${x.c === 1 ? ' (only the name fits)' : ''}${Object.entries(x.facts || {}).length ? `; ${Object.entries(x.facts).map(plainFact).filter(Boolean).slice(0, 6).join('; ')}` : ''}`,
      ),
    items.length > 25 && `… and ${num(items.length - 25)} more.`,
    r.note,
    !facts.length && !items.length && !r.note && 'Nothing found.',
    bad.length > 0 && `No answer from: ${bad.map(f => `${f.site} (${f.error})`).join(', ')}.`,
  ]
    .filter(Boolean)
    .join('\n');
}
const DO = { search_items: searched, items_near: around, map_near: mapped, crimes_near: crimes, look_up: register };

/**
 * The tools for run() in js/core/claude.js. on: what was collected, where there is such a thing: { items() -> a list, newest first,
 * land: the country finder, isNew(x), gaps() -> sentences about sources that did not answer }.
 */
export function toolbox(on) {
  return {
    list: Object.values(TOOLS).filter(t => on || !/^(search_items|items_near)$/.test(t.name)),
    async use(name, input, { signal, step }) {
      if (!Object.hasOwn(DO, name) || (!on && /^(search_items|items_near)$/.test(name)))
        throw new Error('There is no tool of that name.');
      return DO[name](input && typeof input === 'object' ? input : {}, signal, step, on);
    },
  };
}
