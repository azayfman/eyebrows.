import { countBy } from '../core/charts.js';
import { day, fold, num, plural, when } from '../core/dom.js';
import { MONTHS, timeIn } from './when.js';
import { COMPARES, sidesIn } from './parts.js';
import { hasWord, plainText, wordsIn } from './words.js';
// Questions about rocket launches, for the built-in analyst: whether a question is one, what its words mean then, and the answer.
// All of it reads small letters without accents, with the short forms written out ("when's" is "when is").

const DAY = 864e5,
  HOUR = 36e5;
const NUMBERS = 'one two three four five six seven eight nine ten eleven twelve'.split(' '),
  ORDER =
    'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split(
      ' ',
    );
/* The words that make a question one about launches. What is launched can still be an app or an attack, see below. */
export const LAUNCH = /\blaunch(es|ed|ings?|ers?)?\b|\b(lift|blast)(s|ed|ing)? ?offs?\b|\brockets?\b/g;
/* Everything that flies to space: with these words a "launch" can be no other kind of launch. */
const SPACE =
    /\b(rockets?|lift ?offs?|space(craft|ships?|flights?|ports?|planes?)?|satellites?|orbit(al)?|missions?|payloads?|spacex|nasa|esa|jaxa|isro|ula|roscosmos|arianespace|blue origin|rocket lab|starlink|astronauts?|cosmonauts?|crew(ed)?|cape canaveral|vandenberg|baikonur|kourou|wallops|starbase|plesetsk|vostochny|jiuquan|wenchang|xichang|taiyuan|sriharikota|tanegashima|mahia)\b/,
  // what is carried there, or where it goes: "China launches lander to the moon"
  CARGO =
    /\b((cube|nano|micro|small)?sats?|orbiters?|starlinks|taikonauts?|iss|moon|lunar|mars|asteroids?|(?<!\b(range|land) )rovers?|landers?|telescopes?)\b/,
  // "NATO launches Baltic mission": there a mission is a task like any other, unless it is one to the moon
  TASK =
    /\b(launch(?:es|ed|ing)?)((?: (?!(?:for|in|of|on|to|from|with|by|at|after|before|and)\b)[\p{L}\d-]+){0,4}) missions?\b/gu,
  spaceIn = s => SPACE.test(s.replace(TASK, '$1$2'));
/* Rockets and ships go by their names, so "When is the next Falcon 9?" is a question about launches as well. The number is part of the
   name: 9, V, 2.1b, Heavy. It is no day of a month, but in "Falcon 9 January" the 9 is that of the rocket. And there may be several of them: Falcon 9s. */
const ROCKETS = new RegExp(
    `\\b(falcon|f(?=9\\b)|starship(?:(?: test)? flight(?= ?#?\\d))?|ift(?=[ -]?\\d)|starliner|ariane|soyuz|long march(?:es)?|electron|neutron|vulcan|new glenn|new shepard|atlas(?=[ -]?vs?\\b)|vega|h3|pslv|gslv|lvm ?3|sslv|angara|proton(?=[ -]?m\\b)|kuaizhou|zhuque|tianlong|kinetica|ceres(?=[ -]?\\d)|smart dragon|gravity(?=[ -]?\\d)|firefly alpha|minotaur|antares|artemis|space launch system|sls|crew dragon|cargo dragon|shenzhou|tianzhou|cygnus|gaganyaan|miura|nuri|terran r|hyperbola|simorgh)(?:[ -]?#?(\\d{1,2}[a-rt-z]?|heavy|heavies|iii?|iv|(?<=atlas[ -]?)v|[vc](?!s))(?:(?<=falcon[ -]?9s?)|(?! (?:of )?(?:${MONTHS.map(m => m.slice(0, 3)).join('|')})))(?=s?\\b))?s?(?![\\p{L}\\d])`,
    'giu',
  ),
  // Who flies them, and as the list writes it. They have other news too, so they only count together with a word for flying
  FLYERS = {
    spacex: 0,
    starlink: 0,
    'blue origin': 0,
    'rocket lab': 0,
    arianespace: 0,
    roscosmos: 0,
    nasa: 'national aeronautics',
    ula: 'united launch alliance',
    isro: 'indian space research',
    jaxa: 'japan aerospace exploration',
    esa: 'european space agency',
  },
  FLYER = new RegExp(`\\b(${Object.keys(FLYERS).join('|')})s?\\b`, 'gi'),
  // "Crew-14" and "flight 17" are names as well
  NUMBERED = /\b(flight|crew|transporter|bandwagon)[ -]?#?(\d{1,3})\b(?! (?:flight|rocket|day|week|month)s?\b)/gi,
  // places that the list writes in another way: the sayings of the reader, and the word to look for
  SITES = { kourou: 'guiana', ksc: 'kennedy', 'boca chica': 'starbase', sriharikota: 'dhawan' },
  SITE = new RegExp(`\\b(${Object.keys(SITES).join('|')})\\b`, 'gi');
const FLY =
    /\b(fl(y|ies|ew|own|ying|ights?)|launch\w*|missions?|lift(s|ed|ing)? ?off|blast(s|ed|ing)? ?off|(take|takes|took|taking) ?off|(go|goes|going|went) up)\b/,
  ASKS_WHEN =
    /\b(next|when|upcoming|coming|last|latest|previous|first|soon|will|schedul\w*|calendar|countdown|dates?|plan(s|ned)?|due|expected|today|tonight|tomorrow|yesterday)\b/,
  // what one can only ask about something that is planned or listed
  LISTED = /\b(next|upcoming|schedul\w*|calendar|countdown|manifest|dates?)\b/;
/* What goes wrong with a rocket: that is a launch that failed. */
const BANG = /^(unsuccessful(ly)?|explod\w*|explosions?|crash\w*|blew|blow\w*|wrong|destroyed|disintegrat\w*)$/,
  BANGS = /\b(explod\w*|explosions?|crash(es|ed|ing)?|bl[eo]wn? up|disintegrat\w*|(go|went|gone) wrong)\b/;
/* An army or a gang launches something else, and its rockets go somewhere else. */
const WAR =
  /\b(missiles?|drones?|(counter[ -]?)?attack\w*|invasions?|invad\w*|incursions?|assaults?|blockades?|(air)?strikes?|struck|hit|hits|hitting|intercept\w*|shot|killed|wounded|injured|(counter[ -]?)?offensives?|operations?|war|campaign|fired?|firing|barrages?|shell(s|ed|ing)?|bombard\w*|debris|militants?|hamas|hezbollah|houthis?|gaza|torpedo(es)?|grenades?|propelled|ransom\w*|hack\w*|gangs?|victims?)\b/;
/* What else is launched, or comes out on a launch day. */
const THINGS = new RegExp(
  `\\b(${`apps? |(smart|i)?phones?|ipads?|androids?|products?|(video ?)?games?|consoles?|xbox|playstation|nintendo|websites?|web ?sites?|books?
  |albums?|songs?|singles?|films?|movies?|series|cars?|suvs?|models?|motorbikes?|bikes?|scooters?|trucks?|brands?|stores?|shops?|restaurants?
  |start-?ups?|business(es)?|campaigns?|investigations?|inquir(y|ies)|probes?|lawsuits?|appeals?|petitions?|bids?|talks|polic(y|ies)
  |part(y|ies)|tokens?|(bit)?coins?|crypto\\w*|currenc(y|ies)|funds?|ipos?|hotlines?|channels?|magazines?|newspapers?|podcasts?|chat ?bots?
  |chatgpt|gpt|ai|laptops?|headsets?|shoes|sneakers|perfumes?|fashion|collections?|vaccines?|drugs?|medicines?|treatments?|trials?
  |software|browsers?|robots?|robotaxis?|taxis?|boats?|ferr(y|ies)|warships?|submarines?|carriers?|frigates?|destroyers?|yachts?
  |(hot air )?balloons?|fireworks|airlines?|airports?|routes?|tariffs?|boycotts?|manifestos?|elections?|revolutions?|coups?|uprisings?
  |crackdowns?|raids?|manhunts?|search(es)?|rescues?|aid|reforms?|strateg(y|ies)|initiatives?|projects?|schemes?|awards?|contests?
  |apple|samsung|google|microsoft|tesla|openai|netflix|sony|trump phone`
    .replace(/\s*\n\s*/g, '')
    .replaceAll(' |', '|')})\\b`,
);
/* "Apple launches a phone": somebody launches something, and the something has its own name. */
const DOES =
  /\blaunch(es|ed|ing)? (a|an|his|her|its|their|our|new|another|own|the(?! (next|first|last|latest|most|fewest|final|second|third|new year)))\b/;
/* What a launch to space can be, also when no launch on the list is called so. */
const KINDS =
  /^((un)?(manned|crewed)|human|commercial|military|private|public|secret|spy|big(ger|gest)?|small|heavy|largest?|reusable|orbital|suborbital|lunar|moon|mars|planetary|interplanetary|night|nighttime|daytime|morning|evening|test|maiden|inaugural|debut|exciting|interesting|important|major|special|notable|famous|historic|(un)?successful|cool|nice|great|good|awesome|best|worst|boring|visible|nearby|local|foreign|international|global|european|asian|african|american|western|delayed|postponed|cancell?ed|scrubbed|missed|confirmed|unconfirmed|other|different|single|joint|extra|additional|weird|strange|odd|unusual|rare|risky|dangerous|expensive|busy|regular|routine|classified|civil(ian)?|scientific|educational|beautiful|fun|funny|crazy|huge|massive|mega|giant|tiny|little|mini|perfect|flawless|bad|sad|epic|rapid|solo|dual|double|triple|polar|geostationary|northern|southern|eastern|coastal|offshore|sea|dedicated|expendable|recoverable|simultaneous|back-to-back|large|safe|close|pretty|(cheap|fast|slow|strong|high|low|long|short|new|old|great|small|larg|heavi|light|close|near|loud|bright|rar|saf|busi|quick|weird|cool|nic|pretti)(e?r|e?st)?)$/;
/* What launches are for. These words also stand in headlines on other things, so they are no proof that a rocket is meant. */
const PURPOSE =
  /^(communications?|telecom\w*|internet|broadband|navigation|weather|climate|reconnaissance|surveillance|spying|imaging|radar|optical|observation|sensing|remote|earth|ocean|science|research|technology|demo|demonstration|cargo|resupply|suppl(y|ies)|touris(m|ts?)|rideshares?|constellations?|national|security|defen[cs]e|batch|group|amateur)$/;
/* ---- "Uganda launches oil exports": what is launched there is no rocket ---- */
const words = t => new Set(t.trim().split(/\s+/)),
  LAUNCHING = /^launch(es|ed|ing)?$/,
  // between the one who launches and the word itself: "has the EU just launched", "the US is about to launch"
  PASSING =
    words(`is are am was were be been being has have had having will would shall should can could may might must to do does did done
    just now also finally officially set about ready going gonna get gets got getting already never ever soon formally quietly suddenly not`),
  HELPS = /^(will|would|shall|should|can|could|may|might|must|to|do|does|did)$/,
  // where the words about it begin and end
  EDGE =
    words(`in on at from by for with without to into onto after before since until till during between around near over under above
    through within across against towards toward via behind off than as per like despite amid about and or but nor so because if while when
    where why how what which whose that there here then also now today tonight tomorrow yesterday soon again yet ever so far is are was were
    be been being has have had do does did will would can could should may might must not no up out back live only even this next last every each
    once twice monday tuesday wednesday thursday friday saturday sunday ${MONTHS.join(' ')}`),
  // "the invasion of Cuba launched", "a referendum in Hungary launches"
  WITHIN = words('of in on for with against between'),
  ARTICLE = words(
    'a an the its his her their our my your own new another first second third big major huge massive more many some any',
  ),
  // before "launches" these only describe them, so that nobody is named there who launches something
  ORDERING =
    words(`the a an this that these those its his her their our my your any all some every each no many most fewer fewest more few
    several next upcoming coming last latest first final previous past recent other total list show number count top of and or rocket space
    satellite orbital year month week day date dates calendar schedule see watch`),
  // what stands after "launches" when it is no thing that is launched: "SpaceX launches delayed", "US launches news"
  TOLD =
    /^(delay\w*|postponed|cancell?ed|scrubbed|aborted|compar\w*|vs|versus|broken|sorted|grouped|ordered|visib\w*|view\w*|seen|carrying|involving|featuring|using|including|containing|taking|happening|going|coming|leaving|flying|lifting|departing|serving|supporting|operated|owned|funded|sponsored|paid|recorded|tracked|conducted|made|announced|approved|left|remaining|worldwide|globally|combined)$/,
  ABOUT =
    /^(cost\w*|pric(e|es|ed|ing)|photos?|pictures?|images?|videos?|maps?|trajector\w*|path|noise|sounds?|booms?|news|info|facts|tickets?|spots?|emissions?|pollution|histor\w*|statistics|wikipedia|wiki|forecast)$/,
  // the same after "launch" alone: "Japan launch industry"
  PART =
    /^(industry|market|insurance|customers?|contracts?|facilit(y|ies)|cent(er|re)s?|complex|director|teams?|towers?|escape|azimuth|plans?)$/,
  // everyday words that are launched like anything else, also when they otherwise only ask for something
  OBJECT = /^(zones?|plans?|reports?|claims?|cases?|stor(y|ies)|company|agency|services?|broadcasts?)$/,
  // "high-speed", "Xbox", "digital": other endings are those of things
  DESCRIBES = /.(ing|ed|ful|ive|[ai]ble|ous|al|ic|less|ant|ent|ary|ish|ern|proof)$/;
/* ---- what is launched is the last word of what stands behind "launches": "satellite internet jamming" is jamming ---- */
const FLIES =
    /^(rockets?|(\p{L}+-?)?(satellites?|sats?(-?\w{1,4})?|comsats?)|space(crafts?|ships?|planes?|stations?|walkers?)|sputniks?|landers?|orbiters?|rovers?|telescopes?|(astro|cosmo|taiko|vyoma|gagan)nauts?|crews?|payloads?|observator(y|ies)|supercluster|starlinks?)$/u,
  // these fly only where something else in the question is about space
  COULD_FLY =
    /^(missions?|probes?|flights?|vehicles?|ships?|stations?|modules?|capsules?|boosters?|constellations?|cargo(es)?|suppl(y|ies)|prototypes?|demonstrators?|demos?|experiments?|tests?|stages?|tourists?|people|humans?|passengers?|freighters?|tugs?|spheres?|antennas?|monitors?|sensors?|instruments?|research|science|equipment|helicopters?|habitats?)$/,
  // "a batch of satellites", "the first of 12"
  MEASURE =
    /^(batch(es)?|groups?|sets?|pairs?|trios?|quartets?|dozens?|hundreds|thousands|series|stacks?|swarms?|fleets?|loads?|numbers?|lots?|first|second|third|next|last|versions?|generations?|demonstrations?|tests?|flights?|rest|more)$/,
  /* Satellites and ships by name: the list has them only now and then. */
  SERIES =
    /^(transporter|bandwagon|sentinel|progress|cygnus|galileo|gps|glonass|beidou|navstar|copernicus|kuiper|oneweb|guowang|qianfan|geesat\w*|yaogan|gaofen|shijian|shiyan|tianlian|tianwen|tiangong|chinasat|fengyun|kosmos|resurs|dragonfly|griffin|peregrine|x-37b|escapade|nrol|ussf|landsat|meteosat|metop|inmarsat|intelsat|eutelsat|cubesats?|smallsats?)(-?\w{1,4})?$/;
// what one asks for about the launches of somebody: "Starlink launches tracker"
const FOLLOWS = /^(track(s|ers?|ing)?|alerts?|reminders?|results?|outcomes?|summar(y|ies)|breakdowns?|guides?|lists?)$/;
const ENDS_THING = new RegExp(`(?:${THINGS.source}|\\b(?:tvs?|(?:range|land) rovers?)\\b)$`),
  ON_EARTH =
    /^(un|eu|union|nato|au|ecowas|peace\w*|rescue|humanitarian|aid|relief|trade|training|diplomatic|police|observer|evacuation|fact-finding|naval|border)$/;
/** Whether the words behind "launches" end with an everyday thing that does not fly to space. typed(w): as the question writes it. */
function grounded(phrase, { rest, pool, typed, space }) {
  const l = [...phrase],
    title = i => plainText(`${i.title} ${i.run}`),
    listed = w => pool.some(i => title(i).includes(` ${plainText(w).trim()} `));
  while (
    l.length &&
    (TOLD.test(l.at(-1)) ||
      MEASURE.test(l.at(-1)) ||
      !/\p{L}/u.test(l.at(-1)) ||
      (l.length > 1 && /^([ivx]+|new)$/.test(l.at(-1))) ||
      mistyped(l.at(-1)))
  )
    l.pop();
  const head = l.at(-1);
  if (!head || FLIES.test(head) || SERIES.test(head)) return false;
  // an everyday word is no name, also where the title of a launch has it: "The Fast And The Curious"
  const thing = THINGS.test(head) || OBJECT.test(head);
  if (
    !thing &&
    (!rest.has(head) ||
      listed(head) ||
      KINDS.test(head) ||
      ABOUT.test(head) ||
      FOLLOWS.test(head) ||
      (l.length === 1 && (PURPOSE.test(head) || (DESCRIBES.test(head) && head.length > 6 && !/ment$/.test(head)))))
  )
    return false;
  // "satellite internet"
  if (COULD_FLY.test(head) || (PURPOSE.test(head) && l.some(w => FLIES.test(w)))) return false;
  // "Starfall", "TJS-27": a name that is not known here
  return thing || !(/\d/.test(head) || (typed(head) !== head && space));
}
/** Whether a word is a month, a day or the like with a typing error: "janury", "tommorow". */
function mistyped(w) {
  const off = (a, b) => {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const last = row;
      row = [i];
      for (let j = 1; j <= b.length; j++)
        row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return row.at(-1);
  };
  return [
    ...MONTHS,
    ...'monday tuesday wednesday thursday friday saturday sunday today tonight tomorrow yesterday weekend'.split(' '),
  ].some(t => t.length > 5 && t[0] === w[0] && off(w, t) <= (t.length > 6 ? 2 : 1));
}
/** A question cut at its words for launching: [{ said, before, after, stop, helped }], with the words next to them on both sides. */
function around(s) {
  const all = s.match(/[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*|[.,;:!?()"–—]/gu) || [],
    isWord = w => /^[\p{L}\p{N}]/u.test(w);
  return all.flatMap((said, at) => {
    if (!LAUNCHING.test(said)) return [];
    let i = at - 1,
      helped = false;
    for (; i >= 0 && PASSING.has(all[i]); i--) helped ||= HELPS.test(all[i]);
    const before = [];
    for (; i >= 0 && isWord(all[i]) && !ORDERING.has(all[i]); i--) {
      if (EDGE.has(all[i]) && !(before.length && WITHIN.has(all[i]))) break;
      before.unshift(all[i]);
    }
    const stop = all[i] || '';
    for (; i >= 0; i--) helped ||= /^(do|does|did|will|would|can|could|should)$/.test(all[i]);
    const after = [];
    const of = all[at + 1] === 'of';
    for (i = at + (of ? 2 : 1); i < all.length && isWord(all[i]) && !EDGE.has(all[i]); i++)
      if (!ARTICLE.has(all[i])) after.push(all[i]);
    return [{ said, before, after, stop, helped, of }];
  });
}
const WHEN_NEXT = new RegExp(`\\b(?:next|soon|later|upcoming|in (?:the|${MONTHS.join('|')})|from|(?:this|next) (?:month|year|spring|summer|autumn|fall|winter))\\b`); // prettier-ignore
const plainly = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* Where a launch is named: its title, who flies it, its site, and what it is for. The long text has too many everyday words. */
const nameplates = new WeakMap();
function nameplate(i) {
  let x = nameplates.get(i);
  if (!x) {
    const facts = (i.facts || []).filter(f => f[0] !== 'State' && f[0] !== 'When').map(f => f[1]);
    nameplates.set(i, (x = { title: [i.title, i.run, ...facts].join(' '), kind: 'News' }));
  }
  return x;
}
/**
 * Whether the thing that is launched, or that launches, is none that flies to space: "US launches invasion of Cuba", "GTA 6 launches".
 * Every headline can have a word that no list holds, so this goes by where the words stand, and only then by what they are.
 * rest: the words to look for, pool: the launches, names: namesIn(s), reported(words): whether the news have all of them.
 */
function otherThing({ s, q, rest, pool, names, reported, countries, time }) {
  const rocket = names.all.some(n => n.rocket),
    low = new Map(rest.map(w => [fold(w), w])),
    clauses = around(s),
    long = (q.match(/\p{L}{4,}/gu) || []).filter(w => !EDGE.has(w)),
    // In A Headline Like This One a capital says nothing
    titled = long.length > 3 && long.every(w => /^\p{Lu}/u.test(w)),
    typed = w => (titled ? w : low.get(w) || w);
  for (const { said, before, after, stop, helped, of } of clauses) {
    const who = before.at(-1),
      own = names.all.find(n => n.key.split(' ').at(-1) === who),
      verb = said !== 'launch' || helped,
      apart = (w, re) => spaceIn(s.replace(re, ' ').replace(FLYER, ' ')) || CARGO.test(s.replace(re, ' ')) || w;
    if (said === 'launch' && /^codes?$/.test(after[0])) return true;
    // "satellite phone launches", "Range Rover launches"
    if (
      who &&
      !/^(probes?|robots?|models?|ai|trials?|projects?|aid|rescues?)$/.test(who) &&
      ENDS_THING.test(before.slice(-2).join(' '))
    )
      return true;
    // "UN mission launches in Haiti", "EU launches naval mission". "EU launches in January" are rockets that start there, and a mission
    // can have the name of what flies: "EU launches Metop mission"
    if (
      [who, after.at(-1)].some(w => /^missions?$/.test(w)) &&
      !names.all.length &&
      before.some(w => ON_EARTH.test(w)) &&
      !apart(false, /\bmissions?\b/g) &&
      !after.slice(0, -1).some(w => w === 'weather' || (w.length > 3 && pool.some(i => hasWord(nameplate(i), w))))
    )
      return true;
    // "What's the EU launching?" asks for its plans, and "What is the EU launching next?" for its rockets
    if (
      said === 'launching' &&
      /^(eu|european union)$/.test(before.join(' ')) &&
      /\bwhat/.test(s) &&
      !WHEN_NEXT.test(s.slice(s.indexOf(said))) &&
      !apart(false, /$/)
    )
      return true;
    // those who make rockets do other things as well, and "Vulcan" can be a company too. "Falcon 9 launches Turksat"
    if (!verb || !after.length || (rocket && !(own?.rocket && own.plain))) continue;
    if (!(of || (who ? !/^\d/.test(who) && (who === 'mars' || !KINDS.test(who)) : /^who(ever)?$/.test(stop)))) continue;
    // whatever goes to orbit flies
    if (
      !/\b(?:in)?to (?:(?:the|a|an|its|their|low|high|earth|lunar|polar|international) ){0,3}(?:orbit|space|moon|mars|iss|space station)\b/.test(
        s.slice(s.indexOf(said)),
      ) &&
      grounded(after, { rest: low, pool, typed, space: !!own || spaceIn(s.replace(FLYER, ' ')) })
    )
      return true;
    // "Kenya launches test flights"
    const land = countries.named(before.join(' ')).map(c => c.land);
    if (
      /^flights?$/.test(after.at(-1)) &&
      after.length > 1 &&
      land.length &&
      !apart(false, /\bflights?\b/g) &&
      !pool.some(i => i.cc.some(c => land.includes(c)))
    )
      return true;
  }
  if (rocket) return false;
  // the internet of Starlink starts in countries where none of its rockets does
  const there = /\blaunch\w*(?: [\p{L}]+)? (?:in|across) (?:the )?(.+)/u.exec(s)?.[1],
    abroad = there && names.all.some(n => n.key === 'starlink') && countries.named(there).filter(c => there.startsWith(c.key));
  if (abroad?.length && !pool.some(i => /starlink/i.test(i.title) && abroad.some(c => i.cc.includes(c.land)))) return true;
  const text = pool.map(i => i.text || '').join(' '),
    stands = w => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/\./g, '\\.')}(?![\\p{L}\\p{N}])`, 'u').test(text),
    // "Kuiper" stands in the long text only, and always with a capital
    named = w =>
      pool.some(i => hasWord(nameplate(i), w)) ||
      (!stands(w) && (stands(w[0].toUpperCase() + w.slice(1)) || stands(w.toUpperCase()))),
    plain = w => [KINDS, PURPOSE, BANG, TOLD, ABOUT].some(re => re.test(w)) || !/\p{L}/u.test(w) || mistyped(w),
    others = s.replace(FLYER, ' '),
    at =
      /\brockets?(?: (?:were|was|are|is|being|been|launch(?:ed)?|fired))* (?:at|into|against|towards?) (?:the )?([\p{L}-]+)/u.exec(
        s,
      )?.[1];
  // rockets launched at a town
  if (at && low.has(at) && !plain(at) && !named(at) && !/^(dawn|dusk|noon|midnight|sun(rise|set)|sea)$/.test(at)) return true;
  if (spaceIn(others)) return false;
  // "France launches military mission in Chad"
  const task = s.replace(TASK, '\n').split('\n')[1],
    where = /^ (?:in|into|near|around|over|off|against) (?:the )?(.*)/.exec(task)?.[1];
  if (where && [...countries.named(where), ...countries.places(where)].some(c => where.startsWith(c.key))) return true;
  const cargo = CARGO.test(others),
    unknown = w => !plain(w) && !SERIES.test(w) && !pool.some(i => hasWord(i, w));
  // "What did Japan launch to help the economy?"
  if (
    !time &&
    !cargo &&
    !names.named &&
    !LISTED.test(s) &&
    [...low.keys()].filter(w => unknown(w) && !COULD_FLY.test(w)).length > 1
  )
    return true;
  return clauses.some(({ said, before, after, stop, helped, of }) => {
    const who = before.at(-1),
      verb = said !== 'launch' || helped,
      things = TOLD.test(after[0])
        ? []
        : after.filter(
            w =>
              (low.has(w) ? verb || !PART.test(w) : verb && OBJECT.test(w)) &&
              !plain(w) &&
              !named(w) &&
              // "Progress cargo ship"
              !(after.some(v => COULD_FLY.test(v)) && (COULD_FLY.test(w) || SERIES.test(w)) && after.some(v => SERIES.test(v))),
          );
    // somebody launches something
    if (things.length && !cargo && (of || (who ? !/^\d/.test(who) && !KINDS.test(who) : /^who(ever)?$/.test(stop)))) {
      if (!who || !names.all.some(n => n.flyer && n.key.split(' ').at(-1) === who)) return true;
      // those who fly rockets do other things as well, and then the news have it
      if (verb && reported(things)) return true;
    }
    if (names.named) return false;
    // something launches, or is launched. "Any weird launches?" only describes them, and such a word is left out further down
    const describes = said === 'launches' && !helped && ORDERING.has(stop) && !/\d/.test(who);
    return before.some(
      w =>
        (low.has(w) || /^(\p{L}\d|\d\p{L})$/u.test(w)) &&
        unknown(w) &&
        !(describes && DESCRIBES.test(w) && !/.\p{Lu}|^\p{Lu}/u.test(low.get(w))),
    );
  });
}
/** The words that say nothing more in a question about launches: about counting, order, time, and where one reads or sees it. */
export const IDLE =
  `launch launches launched launching next upcoming plan plans planned planning scheduled schedule schedules scheduling due
  expected soon space start starts starting lift flown flew fly flies flying flight flights mission missions past previous block set fail failed
  fails failing failure failures succeed succeeds succeeded succeeding success successes successful successfully
  number numbers total totals totalled count counts counted counting sum amount overall altogether combined average rate statistics stats
  tally figure figures per each record ranking ranked order chronological dozen several ${NUMBERS.join(' ')} ${ORDER.join(' ')} earliest final
  finally date dates dated time times timing clock hour window countdown wait waiting long longer remaining remain remains ahead rest
  begin begins beginning end ends ending early mid middle half quarter season spring summer autumn fall winter daily weekly monthly yearly
  annual annually future eventually local zone utc gmt est confirmed fixed
  watch watching stream streams streaming livestream livestreams webcast broadcast video coverage live calendar calendars timetable agenda
  manifest overview table cadence frequency frequent frequently regular regularly tempo pace rhythm often penultimate timeline expect expects roster details detail lineup worth looking look follow following visit
  liftoff takeoff blast blasts blasting lifts lifting lifted taking takes took off orbit vehicle vehicles launcher launchers spacecraft
  spaceship spaceships spaceflight spaceflights site sites pad pads location locations spaceport spaceports carry carries carrying carried
  payload payloads include included includes including type types company companies provider providers operator operators agency agencies
  nation nations behind t-0 t-minus compare compared comparing comparison versus share shares percentage percent proportion fraction
  lead leads leading winning wins race prepare prepares preparing attempt attempts attempted global globally worldwide reach reaches go`.split(
    /\s+/,
  );
/** Whether a question is about the past and not about what comes. */
export const PAST =
    /\b(was|were|did|had|ha(?:s|ve)(?! (?:(?:the )?(?:most|fewest)|an?|any|launches)\b)|been|happened|took place|yesterday|last|latest|previous|past|recent(ly)?|ago|launched|flew|flown|so far|thus far|to date|(until|till|up to) (now|today))\b/,
  COMING = /\b(next|upcoming|coming|tomorrow|will|plan\w*|schedul\w*|expect(ed)?|due|soon)\b/,
  // "past the 20th" is a time to come as well
  PASSED = new RegExp(
    `\\b(?<!\\b(?:this|the|last) )past (?=(?:the )?(?:\\d{1,2}(?:st|nd|rd|th)|\\d{1,2} \\p{L}{3,9}(?<!days|hours|weeks|months|years)|${MONTHS.join('|')})\\b)`,
    'gu',
  ),
  // "in the last week of January" says nothing about what was
  OF_MONTH = /\b(last|final) (\w+ )?(week|day)s? (of|in)\b/g,
  /* "What is launching?", "Does India launch?", "Who launches?", "Are there launches?": the present tense, which is also about what comes. */
  PRESENT =
    /\b(launching|lifting off|taking off|flying)\b|\b(do|does|can|could|should|would|might) (?!you\b|we\b|i\b).*\b(launch|fly|lift|blast|start|take)\b|\b(what|who|which)( (rockets?|countr(y|ies)|nations?|compan(y|ies)|else))? (launch(es)?|fl(y|ies)|lifts? off|go(es)? up)\b|\b(is|are) there\b|\bgoing (up|to (launch|fly))\b/;
// parts of rocket names that say nothing alone
const PLAIN = new Set('block heavy long march smart alpha rocket flight small maiden new launch vehicle space'.split(' '));

/** The names of rockets, of those who fly them, of flights and of sites in a question: { all, rockets, left: the text without them }. */
export function namesIn(text) {
  const all = [],
    take = (re, f) => {
      left = left.replace(re, (said, ...m) => {
        all.push({ said: said.trim(), ...f(m) });
        return ' ';
      });
    };
  let left = text;
  take(ROCKETS, ([name, no]) => {
    const n = name.toLowerCase();
    // "Starship flight 17", "Starship 17" and "IFT-17" are one flight. Ariane 6 flies as 62 and 64, Long March 2 as 2C and 2D
    if (/^(starship|ift)/.test(n)) return { rocket: true, key: 'starship', re: no ? `(?:starship )?flight ${no}` : 'starship' };
    const key = plainText(
      `${n === 'f' ? 'falcon' : n.replace(/marches$/, 'march')} ${(no || '').replace(/^heavies$/i, 'heavy')}`,
    ).trim();
    return {
      rocket: true,
      key,
      plain: !no, // "Falcon" can be many things, "Falcon 9" only one
      re: key.replace(/ ?(?=\d)/, ' ?') + (/^ariane \d$/.test(key) ? '\\d?' : /\d$/.test(key) ? '[a-z]?' : ''),
    };
  });
  take(FLYER, ([name]) => ({ key: name.toLowerCase(), flyer: true }));
  const named = all.length;
  take(NUMBERED, ([what, no]) => ({ key: `${what.toLowerCase()} ${no}`, re: `${what.toLowerCase()} ${no}` }));
  take(SITE, ([name]) => ({ key: SITES[name.toLowerCase()] }));
  return { all: [...new Map(all.map(n => [n.key + (n.re || ''), n])).values()], named, left };
}
/** The names as tests: { say, test(item) }. list: the launches collected. */
export const testsOf = (names, list) =>
  names.all.map(n => {
    const re = n.re && new RegExp(` ${n.re} `),
      inName = i => re.test(plainText(i.title)),
      has = t => t.includes(` ${n.key} `) || (!!FLYERS[n.key] && t.includes(FLYERS[n.key])),
      // those who fly, when the list has any launch of theirs, and else whoever is named in the text
      byThem = i => has(plainText(i.run)),
      inText = i => has(wordsIn(i).text);
    // "Falcon 9s" are looked for and named as "Falcon 9"
    const say = /s$/i.test(n.said) && !/s$/.test(n.key) ? n.said.replace(/(?<=march)es$|(?<=heav)ies$|s$/i, e => (e === 'ies' ? 'y' : '')) : n.said; // prettier-ignore
    return { say, test: re && list.some(inName) ? inName : n.flyer && list.some(byThem) ? byThem : inText };
  });

/**
 * Whether a question without the word "launch" is one: "next Starship flight", "When does Electron fly?", "Falcon 9 schedule".
 * names: see namesIn(). words(): the words left to look for. items: everything collected.
 */
export function byRocket(s, { names, words, time, items, now }) {
  const flies = FLY.test(s) || BANGS.test(s) || (names.all.some(n => n.flyer) && LISTED.test(s));
  if (WAR.test(s) && names.all.every(n => n.plain || n.flyer)) return false; // the gang Falcon
  if (!flies && !time && !ASKS_WHEN.test(s)) return false;
  if (/\bspace ?(flights?|missions?|starts?)\b/.test(s) && ASKS_WHEN.test(s)) return true;
  const l = words(),
    list = items.filter(i => i.feed === 'launches');
  if (names.all.some(n => n.rocket) || (flies && names.all.length))
    // with other words, as in "last Falcon thing", only when a flight fits them all
    return !l.length || flies || list.some(i => l.every(w => hasWord(i, w)));
  if (names.all.length) return !l.length;
  // "What goes up after the 20th?"
  if (
    !l.length &&
    time &&
    /\b(what|who|which|anything|something)\b.*\b(fl(y|ies|ying)|(go|goes|going) up|lift(s|ing)? off)\b/.test(s)
  )
    return true;
  // the list knows more rockets than this file
  const all = i => l.every(w => hasWord(i, w));
  if (!l.length || !list.some(all)) return false;
  return (
    l.some(w => !PLAIN.has(w) && list.some(i => plainText(i.title.split('|')[0]).includes(` ${w} `))) ||
    // "next Galileo", "next crewed mission": what the rocket carries, when nothing else here has that name
    (/\b(next|when|upcoming)\b/.test(s) &&
      list.some(i => i.at > now && all(i)) &&
      (FLY.test(s) || !items.some(i => i.feed !== 'launches' && all(i))))
  );
}
/** Whether a question with one of the words of LAUNCH can be about a launch to space at all. */
export const canBe = (s, aimed) =>
  !WAR.test(s) && !aimed && (spaceIn(s) || CARGO.test(s) || namesIn(s).named > 0 || !THINGS.test(s));

const LONG = { day: 1, week: 7, month: 30, year: 365 },
  OFTEN =
    /\bhow (often|frequent(ly)?|regular(ly)?)\b|\b(launch|flight|fly\w*) (rate|cadence|frequency|tempo|pace|rhythm)\b|\b(rate|cadence|frequency|tempo|pace) of\b|\bon average\b|\baverage\b|\b(days|time) between\b/;
/** "3rd", as it is written out up to the twentieth. */
const nthOf = n => ORDER[n - 1] || `${num(n)}${/1[123]$/.test(n) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
/** What a question says about order and number, read without its time: { nth, from: 'end' } or { n, way }, or null. */
function orderIn(s) {
  const t = s.replace(/\b(first|second|last|1st|2nd) (time|stage|half|quarter|wom[ae]n|m[ae]n)\b/g, ' ');
  if (/\bafter (the )?next\b/.test(t)) return { nth: 2, next: true };
  if (/\b(second|2nd)[ -](last|latest)\b/.test(t)) return { nth: 2, end: true, word: 'second to last' };
  const many = new RegExp(
      `\\b(next|upcoming|coming|first|earliest|last|latest|past|previous|recent|final) (\\d{1,2}|${NUMBERS.slice(1).join('|')})\\b`,
    ).exec(t),
    n = many && (+many[2] || NUMBERS.indexOf(many[2]) + 1);
  if (n) return { n, way: /next|coming/.test(many[1]) ? 'next' : /first|earliest/.test(many[1]) ? 'first' : 'last' };
  if (/\bearliest\b/.test(t)) return { nth: 1 };
  const k = +/\b(\d{1,3})(st|nd|rd|th)\b/.exec(t)?.[1] || ORDER.findIndex(w => new RegExp(`\\b${w}\\b`).test(t)) + 1,
    // "the second to last launch", "the last launch but one"
    end = /\b(penultimate|(next|second|2nd) to (the )?last|last( launch)? but one|(one|launch) before (the )?last)\b/.test(t)
      ? 2
      : /\b(to|from) (the )?(last|end)\b/.test(t) && k;
  if (end) return { nth: end, end: true, word: end === 2 ? 'second to last' : `${nthOf(end)} to last` };
  if (k) return { nth: k, word: nthOf(k) };
  return /\b(last|final|latest)\b/.test(t) ? { nth: 1, end: true } : null;
}
const ORDERS = new RegExp(`\\b(${ORDER.join('|')}|\\d{1,3}(?:st|nd|rd|th)|earliest|last|penultimate|final|latest|next)\\b`, 'g');
/* "Which country launches the most?", "launches by company": what the launches are counted by. */
const ASKS_BY =
    /\bmost\b(?! recent)|\bfewest\b|\b(per|by|each|every) (countr|nation|compan|provider|rocket|month|site)|\bmonthly\b/,
  BY = [
    [/\bcountr(y|ies)\b|\bnations?\b/, 'By country', i => i.cc[0]],
    [/\b(per|by|each|every) month\b|\bmonthly\b|\bmonths?\b.*\bmost\b/, 'By month', i => MONTH(i.at)],
    [
      /\b(which|what|by|per|each) rockets?\b|\b((most|least)( often)? (used|popular|common|flown|launched|frequent)|popular|common) rockets?\b|\brockets? (is|are|has|have|flew|flies|fly)\b/,
      'By rocket',
      i => i.title.split(' | ')[0],
    ],
    [/\b(sites?|spaceports?|from where|where)\b/, 'By site', i => i.facts?.find(f => f[0] === 'Site')?.[1]],
    [/./, 'By company or agency', i => i.run],
  ],
  MONTH = t => new Date(t).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

/**
 * The answer to a question about launches, or null when it turns out to be about something else.
 * s: the question, names: namesIn(s), rest: its other words, terms(words, within): these as tests, byName: it does not say "launch",
 * time: see timeIn(), here(item): whether it starts in a place meant, at: " from Florida", lack(ids, state): what could not be checked.
 * Gives { t, items, gap, asked: the launches that fit the question, where the items are only some of them or other ones }.
 */
export function launches({ s, q, x, now, names, rest, figures, sides, terms, byName, time, today, here, at, lack }) {
  const state = x.state.launches || {},
    pool = [...x.items, ...x.back].filter(i => i.feed === 'launches'),
    /* All of them, also when the question leaves some out: as far back and ahead as the list goes. */
    listed = (x.whole || pool).filter(i => i.feed === 'launches');
  let tests = testsOf(names, pool);
  // the words of a second time are none to look for
  const second = new Set((time?.also || '').split(/[^\p{L}\p{N}]+/u));
  rest = rest.filter(w => !second.has(fold(w)));
  /* ---- words that stand in no launch: another subject, or an everyday word that is left out and named ---- */
  let out = '';
  const lost =
      /\bfail|\bunsuccessful|\b(not|never|didnt|wasnt|werent|no)( \w+)? success(ful)?\b|\b(not|didnt) succe(ed|ss)/.test(s) ||
      rest.some(w => BANG.test(fold(w))), // “Any failed launches?”, “Did Starship explode?”
    reported = l =>
      x.items.some(
        i =>
          i.feed !== 'launches' &&
          here(i) &&
          // who flies stands in the list apart, and in the news it is a word like any other
          names.all.every((n, k) => tests[k].test(i) || (n.flyer && wordsIn(i).text.includes(` ${n.key} `))) &&
          l.every(w => hasWord(i, w)),
      );
  if (!byName && otherThing({ s, q, rest, pool, names, reported, countries: x.countries, time })) return null;
  /* ---- two sides: "China or SpaceX", "Cape Canaveral or Vandenberg", "Starlink vs Amazon Leo" ---- */
  const phrases = rest.length
      ? [...q.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${rest.map(plainly).join('|')})(?: (?:${rest.map(plainly).join('|')}))*(?![\\p{L}\\p{N}])`, 'giu'))] // prettier-ignore
          .map(m => {
            const words = m[0].split(' '),
              l = terms(words, pool).map(t => t.test);
            return { said: m[0], say: `“${m[0]}”`, test: i => l.every(t => t(i)), words };
          })
          .filter(p => pool.some(p.test))
      : [],
    known = [...names.all.map((n, k) => ({ said: n.said, say: `“${tests[k].say}”`, test: tests[k].test, name: n })), ...sides],
    // "China launches more satellites than the US" compares two countries, and the satellites are no side
    [pair, wide] = [known, [...known, ...phrases]].map(l => sidesIn(q, l)),
    chain = wide.length > pair.length ? wide : pair,
    versus = chain.length > 0 && COMPARES.test(s),
    // no launch is from China and by SpaceX, so one of them is enough
    either =
      !versus &&
      chain.some(c => c.name || c.words) &&
      (chain.or || !pool.some(i => chain.every(c => c.test(i)))) &&
      new Set(chain.map(c => c.say.toLowerCase())).size > 1;
  if (versus || either) {
    const own = chain.flatMap(c => c.words || []);
    rest = rest.filter(w => !own.some(o => fold(o) === fold(w)));
    const others = sides.filter(p => !chain.some(c => c.said === p.said));
    tests = tests.filter((t, k) => !chain.some(c => c.name === names.all[k]));
    here = i => chain.some(c => c.test(i)) && (!others.length || others.some(p => p.test(i)));
    at = ` of ${chain.map(c => c.say).join(' or ')}${others.length ? ` from ${others.map(p => p.say).join(' or ')}` : ''}`;
  }
  if (rest.length) {
    const l = terms(rest, pool),
      // one word can be several terms ("Transporter-17"), and together they have to stand in one launch
      termsIn = w => l.filter(t => t.say === w || (!t.say.includes(' ') && w.split(/[^\p{L}\p{N}]+/u).includes(t.say))),
      known = w => {
        const own = termsIn(w);
        return own.length > 0 && pool.some(i => own.every(t => t.test(i)));
      },
      // what the newspapers write about a launch with exactly these words
      told =
        (!rest.every(known) || !pool.some(i => here(i) && [...tests, ...l].every(t => t.test(i)))) &&
        x.items.some(
          i =>
            i.feed !== 'launches' &&
            here(i) &&
            [...tests, ...l].every(t => t.test(i)) &&
            (byName || /\b(launch\w*|rockets?)\b/.test(wordsIn(i).text)),
        );
    if (told) return null;
    // "Sentinel launches": none of them on the list is an answer as well
    const strange = rest.filter(w => !known(w) && !BANG.test(fold(w)) && !SERIES.test(fold(w))),
      low = strange.map(fold),
      sure = names.all.some(n => n.rocket) || spaceIn(s) || CARGO.test(s);
    // a company that flies rockets can launch an app as well
    if (names.named && !names.all.some(n => n.rocket) && (DOES.test(s) ? rest.map(fold) : low).some(w => THINGS.test(w)))
      return null;
    if (strange.length) {
      // "rocket science"
      if (![FLY, ASKS_WHEN, PAST, /\b(how many|number|count|list|time)\b/].some(re => re.test(s))) return null;
      if (!sure && DOES.test(s)) return null;
      const say = strange.map(w => `“${w}${/^\p{L}(\.\p{L})+$/u.test(w) ? '.' : ''}”`); // L.A.
      out = `No launch on the list has ${say.join(' or ')}, so I left ${say.length > 1 ? 'these words' : 'that word'} out.\n`;
    }
    rest = rest.filter(w => !strange.includes(w) && !BANG.test(fold(w)));
  }
  if (figures.length) out += `I could not use ${figures.join(' and ')}, so I left ${figures.length > 1 ? 'them' : 'it'} out.\n`;
  for (const [typed, as] of time?.read || []) out += `I read “${typed}” as ${as}, with the day first.\n`;
  const said = l => l.map(w => `“${w}”`),
    all_ = [...tests, ...terms(rest, pool)],
    with_ = all_.length
      ? ` with ${said([...tests.map(t => t.say), ...rest])
          .join(', ')
          .replace(/, (?=[^,]*$)/, ' and ')}`
      : '';

  /* ---- which launches, and which time ---- */
  const done = r => ({ ...r, t: out + r.t, gap: lack(['launches']) }),
    // that what has flown could not be read says nothing about what is planned, unless the question is about today
    coming = r =>
      today ? done(r) : { ...r, t: out + r.t, gap: lack(['launches'], { ...x.state, launches: { ...state, flown: true } }) },
    within = (i, p) => !p || (i.at >= p.from && i.at < p.to),
    up = i => i.at <= now && (i.at < now - HOUR || /success|failure/i.test(i.status || '')),
    plan = pool.filter(i => !up(i)).sort((a, b) => a.at - b.at || !!a.loose - !!b.loose),
    flown = pool.filter(up).sort((a, b) => b.at - a.at),
    fits = i => here(i) && all_.every(t => t.test(i)) && (!lost || /failure/i.test(i.status || '')),
    line = i =>
      `${i.title}, ${i.loose ? `${i.said || `around ${day(i.at)}`}, day not fixed yet` : i.said || when(i.at)}${/failure/i.test(i.status || '') ? `, ${i.status.toLowerCase()}` : ''}`,
    next = plan.find(i => fits(i)) || plan[0],
    first = listed.filter(up).reduce((t, i) => Math.min(t, i.at), Infinity), // as far back as the list goes
    to = listed.filter(i => !up(i)).reduce((t, i) => Math.max(t, i.at), -Infinity), // and as far ahead
    order = orderIn(time ? time.left.replace(/\s+/g, ' ').replace(time.also || ' ', ' ') : s),
    // "the last launch in January" can still lie ahead: there "last" is the order and not the time
    tense = order && !order.next && time ? time.left.replace(ORDERS, ' ') : s.replace(PASSED, ' after ').replace(OF_MONTH, ' '),
    before = (PAST.test(tense) && !COMING.test(tense)) || lost || /\bsuccess|\bsucceeded/.test(s),
    knows = (l, p) => l.some(i => within(i, p)),
    present = !before && PRESENT.test(tense),
    soon = COMING.test(s) || present,
    /** The time meant: that before today, or that to come. */
    meant = () => {
      const { back, ahead } = time;
      if (before) return back;
      if (time.soon) return ahead;
      if (ahead.to === Infinity && back.to <= now) {
        // "after Christmas" has no end: then the day that is closer is meant, which for "after January 20" is the one to come
        const near = now - back.from < ahead.from - now;
        if (!near || (soon && knows(plan, ahead))) return ahead;
        // "Is anything launching after Christmas?", or a day after which nothing has flown yet: what comes after that day
        return soon || !knows(flown, back) ? { ...back, to: Infinity } : back;
      }
      if (today || COMING.test(s) || /\bthis\b/.test(s)) return ahead;
      // "What launches on the 30th?" is about what comes, as long as the list goes that far
      if (present && ahead.from <= to) return ahead;
      // "around Christmas", "before Christmas", asked in January
      return (!knows(plan, ahead) && knows(flown, back)) || (ahead.to > to && back.to > first && back.to <= now) ? back : ahead;
    },
    p = time && meant(),
    some = n => plural(n, 'launch', 'launches'),
    /** How many are on each side of an "or". */
    each = l => (either && l.length > 1 ? ` ${chain.map(c => `${c.say[0].toUpperCase()}${c.say.slice(1)}: ${num(l.filter(c.test).length)}`).join(', ')}.` : ''), // prettier-ignore
    // "launches by Rocket Lab" are not counted by rocket
    plain_ = fold(names.left),
    /** Who or what most of them belong to, when that is asked. */
    by = l => {
      if (!ASKS_BY.test(plain_) || l.length < 2) return each(l);
      const [, name, f] = BY.find(b => b[0].test(plain_)),
        n = countBy(l, f);
      return n.length > 1
        ? `${each(l)} ${name}: ${n
            .slice(0, 5)
            .map(b => `${b[0]} (${num(b[1])})`)
            .join(', ')}.`
        : each(l);
    },
    many = /\b(how many|how often|numbers?|total|count)\b/.test(s),
    well = i => (/success/i.test(i.status || '') ? ', successful' : '');

  /* ---- "launches in December vs January", "more launches this year than last year" ---- */
  const other = time?.also && !chain.length && COMPARES.test(s) && timeIn(time.also, now);
  if (other) {
    const sides = [time, other]
        .map(t => {
          // of a month that was and that comes again, the one the list knows
          const had = t.back.to > first && flown.some(i => within(i, t.back)),
            has = plan.some(i => within(i, t.ahead));
          return !has || (had && t.back.to <= now && now - t.back.to < t.ahead.from - now) ? t.back : t.ahead;
        })
        .sort((a, b) => a.from - b.from),
      of = (l, t) =>
        l.filter(i => within(i, t) && here(i) && all_.every(t => t.test(i)) && (!lost || /failure/i.test(i.status || ''))),
      said_ = t => t.text[0].toUpperCase() + t.text.slice(1);
    if (sides[0].from !== sides[1].from)
      return done({
        t: sides
          .map(t => {
            const [a, b] = [of(flown, t), of(plan, t)].map(l => l.length);
            return `${said_(t)}${at}${with_}: ${[(a || t.from < now) && `${num(a)} flown`, (b || t.to > now) && `${num(b)} planned`].filter(Boolean).join(', ')}.${t.from < first ? (t.to <= first ? ` The list goes back to ${day(first)} only, so this says nothing.` : ` The list goes back to ${day(first)} only, so there were more.`) : t.to > to && t.to > now ? ` The list ends on ${day(to)}, so there can be more.` : ''}`;
          })
          .join('\n'),
        items: sides.flatMap(t => [...of(flown, t), ...of(plan, t)]),
      });
  }
  if (time?.also) out += `I only looked at one time, ${p.text}, and left “${time.also}” out.\n`;

  /* ---- "Who launched more, China or SpaceX?" ---- */
  const share =
    /\b(what|which|how big a|how large a) (shares?|proportion|fraction|part)\b|\b(share|proportion|fraction) of\b|\bpercent(age)?\b/.test(
      s,
    );
  if (versus || (share && (names.all.length || sides.length))) {
    const fit = i => within(i, p) && all_.every(t => t.test(i)) && (!lost || /failure/i.test(i.status || '')),
      // what has flown, what is planned, or both where the question leaves it open
      past = flown.filter(i => fit(i) && (versus ? here(i) : true)),
      soon_ = plan.filter(i => fit(i) && (versus ? here(i) : true)),
      onlyPast = p ? p.to <= now : before,
      onlyAhead = p ? p.from > now : !before && COMING.test(s),
      upTo = p ? ` ${p.text}` : '',
      count = (l, when_) => {
        const n = chain.map(c => [c.say, l.filter(c.test).length]).sort((a, b) => b[1] - a[1]),
          twice = l.filter(i => chain.filter(c => c.test(i)).length > 1).length,
          lead = !l.length
            ? ''
            : n[0][1] === n[1][1]
              ? ` ${n.length > 2 ? 'The first two have' : 'Both have'} the same number.`
              : ` ${n[0][0][0].toUpperCase()}${n[0][0].slice(1)} ${when_ === 'Planned' ? 'has' : 'had'} more${n.length > 2 ? ' than any other of them' : ''}.`;
        return `${when_}${with_}${when_ === 'Flown' && !p ? ` since ${day(first)}, which is as far back as the list goes` : when_ === 'Planned' && !p ? ` until ${day(to)}, where the list ends` : upTo}: ${n.map(([who, k]) => `${who} ${num(k)}`).join(', ')}.${lead}${twice ? ` ${some(twice)} ${twice > 1 ? 'count' : 'counts'} for more than one of them.` : ''}`;
      },
      part = (l, when_) => {
        const own = l.filter(i => here(i) && tests.every(t => t.test(i)));
        return [
          own,
          `${when_}${upTo || (when_ === 'Flown' ? ` since ${day(first)}` : ` until ${day(to)}`)}: ${num(own.length)} of ${some(l.length)}${at}${with_}${l.length ? `, ${Math.round((100 * own.length) / l.length)} percent` : ''}.`,
        ];
      },
      short = p && p.from < first && p.to > first ? ` The list goes back to ${day(first)} only.` : '';
    if (p?.to <= first)
      return done({
        t: `The list of launches that have flown goes back to ${day(first)} only, so I cannot compare what flew ${p.text}.`,
      });
    if (versus)
      return done({
        t: [!onlyAhead && count(past, 'Flown') + short, !onlyPast && count(soon_, 'Planned')].filter(Boolean).join('\n'),
        items: [...(onlyAhead ? [] : past), ...(onlyPast ? [] : soon_)],
      });
    const everyone = l => l.filter(i => within(i, p)),
      a = !onlyAhead && part(everyone(flown), 'Flown'),
      b = !onlyPast && part(everyone(plan), 'Planned');
    return done({
      t: [a && a[1] + short, b && b[1]].filter(Boolean).join('\n'),
      items: [a, b].filter(Boolean).flatMap(l => l[0]),
    });
  }

  /* ---- how many of them went well ---- */
  if (
    /\b(success\w*|reliab\w*)( \w+)? (rates?|ratios?|records?|quotas?|percentages?)\b|\b(rates?|ratio|percentage|share) of success/.test(
      s,
    ) &&
    flown.length
  ) {
    const l = flown.filter(i => within(i, p) && here(i) && all_.every(t => t.test(i)) && /success|failure/i.test(i.status || '')),
      good = l.filter(i => !/failure/i.test(i.status)).length;
    if (l.length)
      return done({
        t: `${num(good)} of ${some(l.length)}${at}${with_} ${p ? p.text : `since ${day(first)}, which is as far back as the list goes,`} went well, ${Math.floor((100 * good) / l.length)} percent.${p && first > p.from ? ` The list goes back to ${day(first)} only.` : ''}`,
        items: [...l].sort((a, b) => /failure/i.test(b.status) - /failure/i.test(a.status)),
      });
  }

  /* ---- how many a week, and who launches the most ---- */
  const unit = /\b(?:per|a|each|every) (day|week|month|year)\b/.exec(s)?.[1],
    often = OFTEN.test(s),
    ever = !p && !COMING.test(s) && flown.length > 1;
  if ((often || (unit && /\b(how many|number|launches)\b/.test(s))) && (ever || (p?.to <= now && p.to > first))) {
    const from = Math.max(first, p?.from || 0),
      days = Math.max(1, Math.round((Math.min(now, p?.to || now) - from) / DAY)),
      those = flown.filter(i => within(i, p) && here(i) && all_.every(t => t.test(i))),
      l = those.filter(fits),
      n = l.length / days,
      in_ = ` in the ${num(days)} days from ${day(from)}${p ? ` to ${day(p.to - HOUR)}` : ''}${from > (p?.from || 0) ? ', which is as far back as the list goes' : ''}`,
      few = n => (n < 2 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n)),
      // without a unit it is the one that gives a number one can picture
      says = unit
        ? `About ${num(+few(n * LONG[unit]))} a ${unit}${LONG[unit] > 2 * days ? ' at this pace' : ''}`
        : n > 1
          ? `About ${few(n)} a day`
          : n * 7 >= 2 && !/\bbetween\b/.test(s)
            ? `About ${few(n * 7)} a week`
            : `About one every ${few(1 / n)} days`,
      ahead = plan.find(i => here(i) && all_.every(t => t.test(i))),
      then = often && !p && ahead ? ` The next one planned: ${line(ahead)}.` : '';
    if (lost && often)
      return done({
        t: `${some(those.length)}${at}${with_}${in_}. ${l.length ? `${num(l.length)} of them` : 'None of them'} failed.`,
        items: l,
      });
    if (l.length)
      return done({
        t:
          often && !unit && l.length < 2
            ? `${some(1)}${at}${with_}${in_}. One is too few to say how often.${then}`
            : `${says}: ${some(l.length)}${at}${with_}${in_}.${by(l)}${then}`,
        items: l,
      });
    if (often)
      return done({
        t: `No launch${at}${with_}${in_}, so I cannot say how often there is one.${then}`,
        items: ahead ? [ahead] : [],
        asked: [],
      });
  }
  if (ever && ASKS_BY.test(plain_) && !/\bmonth/.test(s)) {
    const l = flown.filter(fits);
    if (l.length)
      return done({
        t: `${some(l.length)}${at}${with_} since ${day(first)}, which is as far back as the list goes.${by(l)}`,
        items: l,
      });
  }

  /* ---- the first, the third, the last of a time ---- */
  if (order?.nth && !order.next && (p || (order.end ? order.nth > 1 : before))) {
    // "the second to last launch" alone is one that has flown
    const l = (order.end && !p ? flown : pool)
        .filter(i => fits(i) && within(i, p))
        .sort((a, b) => (order.end ? b.at - a.at : a.at - b.at)),
      firm = l.filter(i => !i.loose),
      one = firm[order.nth - 1],
      name = order.word || (order.end ? 'last' : 'first'),
      text = p ? ` ${p.text}` : '',
      wait = l.length - firm.length,
      // what the list does not hold can be the first or the last one
      cut = order.end ? p?.to > to && day(to) : (!p || p.from < first) && flown.length && day(first),
      ends = cut && `The list ${order.end ? 'ends on' : 'goes back to'} ${cut}${order.end ? '' : ' only'}`;
    if (one && ends)
      return done({
        t: `${ends}, so I cannot say which launch${at}${with_} ${one.at < now ? 'was' : 'is'} the ${name}${text || ' ever'}. The ${name} one on it${wait ? ' with a fixed day' : ''}: ${line(one)}.`,
        items: [one, ...l.filter(i => i !== one)],
      });
    if (one)
      return done({
        t: `The ${name} launch${at}${with_}${text}${wait ? ' with a fixed day' : ''}: ${line(one)}.${l.length > 1 ? ` ${some(l.length)} ${p ? 'in that time' : `since ${day(first)}`}${wait ? `, ${num(wait)} of them without a fixed day yet` : ''}.` : ''}`,
        items: [one, ...l.filter(i => i !== one)],
      });
    if (!one && firm.length && p)
      return done({
        t: `${some(l.length)}${at}${with_}${text} ${l.length > 1 ? 'are' : 'is'} on the list${wait ? `, ${num(firm.length)} of them with a fixed day` : ''}, so I cannot say which one ${p.to <= now ? 'was' : 'is'} the ${name}.`,
        items: l,
      });
    if (wait > 1 && !firm.length)
      return done({
        t: `${some(wait)}${at}${with_} ${wait > 1 ? 'are' : 'is'} planned${text}, but no day is fixed yet, so nobody can say which comes ${name}.`,
        items: l,
      });
  }

  /* ---- what has flown ---- */
  // "How many launches in 2026?", asked on its last day: none is planned any more
  const gone =
    p?.to > now &&
    !today &&
    !COMING.test(s) &&
    (many || !/\b(this|is|are)\b/.test(s)) &&
    !plan.some(i => fits(i) && within(i, p)) &&
    flown.some(i => fits(i) && within(i, p));
  if (p && p.from < now ? before || gone || p.to <= now : !p && before) {
    const ahead = next ? ` The next one planned: ${line(next)}.` : '';
    if (!flown.length)
      return coming({
        t: `${state.flown === false ? 'The list of launches that have flown could not be read' : 'The list only holds launches that are still planned'}, so I cannot say what has flown.${ahead}`,
        items: next ? [next] : [],
        asked: [],
      });
    const fit = flown.filter(fits),
      l = fit.filter(i => within(i, p)),
      what = lost ? 'failed launch' : 'launch',
      last = fit[0] || (lost && flown.find(i => here(i) && all_.every(t => t.test(i)))),
      more = p?.to > now ? plan.filter(i => fits(i) && within(i, p)).length : 0,
      short = p && first > p.from ? ` The list goes back to ${day(first)} only.` : '';
    if (p?.to <= first)
      return done({
        t: `The list of launches that have flown goes back to ${day(first)} only, so I cannot say what flew ${p.text}.`,
      });
    if (!l.length)
      return done({
        t: `No ${what}${at}${with_}${p ? ` ${p.text}${p.to > now ? ' so far' : ''}` : ` since ${day(first)}`}, as far as the list knows.${short}${last ? ` The last ${lost && !fit.length ? 'launch' : 'one'}: ${line(last)}${lost ? well(last) : ''}.` : ''}${next && fits(next) ? ahead : ''}`,
        items: fit.length ? fit.slice(0, 5) : last ? [last] : [],
        asked: [],
      });
    if (order?.n && order.way === 'last')
      return done({
        t: `The last ${some(Math.min(order.n, l.length)).replace(/^1 /, '')}${at}${with_}${p ? ` ${p.text}` : ''}, newest first${l.length < order.n ? ', and the list holds no more of them' : ''}:`,
        items: l.slice(0, order.n),
        asked: l,
      });
    if (!p)
      return done({
        t: many
          ? `${plural(l.length, what, what + 'es')}${at}${with_} since ${day(first)}, which is as far back as the list goes.${by(l)} The last one: ${line(l[0])}${well(l[0])}.`
          : `The last ${what}${at}${with_}: ${line(l[0])}${well(l[0])}.${by(l)}${l.length > 1 ? ` ${plural(l.length, what, what + 'es')} since ${day(first)}, newest first:` : ''}`,
        items: l,
      });
    const bad = l.filter(i => /failure/i.test(i.status || '')).length;
    return done({
      t: `${some(l.length)}${at}${with_} ${p.text}${p.to > now ? ' so far' : ''}, ${bad ? `${num(bad)} of them not a full success` : l.every(i => /success/i.test(i.status || '')) ? (l.length > 1 ? 'all successful' : 'successful') : 'newest first'}.${by(l)}${more ? ` ${num(more)} more planned in that time.` : ''}${short}`,
      items: l,
    });
  }

  /* ---- what is planned ---- */
  if (!plan.length) return coming({ t: 'No planned launch is on the list.' });
  const all = plan.filter(fits),
    // a launch whose day is not fixed is no launch of a certain day or week
    days = p && p.to - p.from < 27 * DAY,
    l = all.filter(i => within(i, p) && !(days && i.loose)),
    loose = days ? all.filter(i => i.loose && within(i, p)) : [],
    just = p?.from <= now ? flown.filter(i => fits(i) && within(i, today ? time.back : p) && (!today || now - i.at < DAY)) : [],
    more = [
      loose.length && ` ${l.length ? `${num(loose.length)} more` : some(loose.length)} around then, day not fixed yet.`,
      just.length &&
        (today
          ? ` Flown in the last 24 hours: ${just.map(line).join('; ')}.`
          : ` Flown in that time so far: ${num(just.length)}.`),
      // the list ends somewhere, and a time beyond that is not complete
      p?.to > to && ` The list ends on ${day(to)}${l.length ? ', so there can be more' : ''}.`,
    ]
      .filter(Boolean)
      .join('');
  if (!all.length) {
    const last = flown.find(fits);
    return coming({
      t: `No planned launch${at}${with_} is on the list.${last ? ` The last one: ${line(last)}.` : ''} The next one of all: ${line(plan[0])}.`,
      items: [...(last ? [last] : []), plan[0]],
      asked: [],
    });
  }
  if (order?.n && order.way !== 'last' && l.length)
    return coming({
      t: `The ${order.way} ${some(Math.min(order.n, l.length)).replace(/^1 /, '')}${at}${with_}${p ? ` ${p.text}` : ''}, the soonest first${l.length < order.n ? ', and the list holds no more of them' : ''}:`,
      items: l.slice(0, order.n),
      asked: l,
    });
  if (!p) {
    const one = order?.next ? all[1] : all[0];
    if (!one) return coming({ t: `Only one planned launch${at}${with_} is on the list: ${line(all[0])}.`, items: all });
    return coming({
      t:
        many && !order?.next
          ? `${some(l.length)}${at}${with_} planned on the list, which ends on ${day(to)}.${by(l)} The next one: ${line(one)}.`
          : `The ${order?.next ? 'launch after the next one' : 'next launch'}${at}${with_}: ${line(one)}.${by(l)}${l.length > 1 ? ` ${some(l.length)} on the list, the soonest first:` : ''}`,
      items: order?.next ? all.slice(1) : l,
    });
  }
  return coming(
    l.length
      ? {
          t: `${some(l.length)}${at}${with_} planned ${p.text}${l.length > 1 ? ', the soonest first' : ''}.${by(l)}${more}`,
          items: [...l, ...loose, ...just],
        }
      : {
          t: `No launch${at}${with_} is planned ${p.text}.${more} The next one: ${line(all[0])}.`,
          items: [...new Set([...loose, ...all, ...just])],
          asked: [...loose, ...just],
        },
  );
}
