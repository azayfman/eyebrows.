// Protests, arrests, crime and fighting out of GDELT, whose software reads news and guesses who did what to whom.
// It files house fires, crashes and even sports under "fight", so its code alone proves nothing. A story is used only when the
// words in its own web address say the same, and those words also decide what it is called.
import { r, placed } from './helpers.mjs';

/** The numbers are GDELT's own groups; the map and the feeds rely on them. */
export const KINDS = {
  14: 'Protest',
  17: 'Arrest or seizure',
  18: 'Violent crime',
  19: 'Armed fighting',
  20: 'Mass killing',
};
const words = s => new RegExp(`(?:^| )(?:${s})(?= |$)`);
const PROTEST = words(
  'protest\\w*|demonstrat\\w+|rally|rallies|march(?:es|ers)?|riot\\w*|unrest|walkouts?|picket\\w*|boycott\\w*|sit in|blockades?|occupy|uprising|labou?r strike|(?:workers|nurses|teachers|drivers|doctors|staff|union|unions|rail|bus|tube|airport) (?:\\w+ )?strikes?|general strike|on strike|go on strike',
);
const ARREST = words(
  'arrest\\w*|detain\\w*|detention|custody|jailed|imprison\\w*|seiz\\w+|confiscat\\w*|raid\\w*|crackdown|deport\\w*|extradit\\w*|charged|indict\\w*|sentenced|convicted|expel\\w*|evict\\w*|sanctions?|sanctioned|curfew|banned|blocks?|blocked|suspect|handcuffed|busted|bust',
);
const CRIME = words(
  'shoot|shoots|shooting\\w*|shot|gunman|gunmen|gunfire|stab\\w*|murder\\w*|homicide\\w*|manslaughter|assault\\w*|rape\\w*|kidnap\\w*|abduct\\w*|robbery|robbed|robbers|hostages?|attacked|beaten|beating|killer|killing|slain|slaying|gang|gangs|cartel\\w*|knife|machete|arson\\w*|carjack\\w*',
);
const WAR = words(
  'war|warfare|air ?strikes?|strikes? (?:on|against|hit|hits|kill|kills|near|in)|missiles?|rockets?|drones?|drone attacks?|shell(?:s|ed|ing)|artillery|bomb(?:s|ed|ing|ings|ardment)?|troops|soldiers?|militants?|militia\\w*|rebels?|insurgen\\w+|jihad\\w*|terror\\w*|ceasefire|cease fire|truce|(?:ground|new|launch\\w*) offensive|front ?lines?|air ?base|battlefield|clash|clashes|clashed|ambush\\w*|invasion|invade\\w*|idf|hamas|hezbollah|houthis?|taliban|isis|islamic state|al shabaab|boko haram|rsf|gaza|west bank|peacekeepers?|paramilitar\\w+|warplanes?|fighter jets?',
);
const MASS = words('massacre\\w*|genocid\\w+|mass kill\\w*|mass graves?|ethnic cleansing|mass executions?');
// Things that happen without anybody fighting
const ACCIDENT = words(
  'house fire|barn|barns|blaze|firefighters?|fire (?:destroys|damages|damaged|crews|department|chief|kills)|(?:warehouse|apartment|kitchen|garage|building|home|hotel|factory|forest|brush|high country) fire|wild ?fires?|crash\\w*|collision|collide\\w*|hit and run|derail\\w*|sinking|drown\\w*|storms?|floods?|flooding|snow|rain|winds?|noreaster|hurricane|tornado|earthquake|avalanche|landslide|explosion|gas leak|recall|flu|outbreak|crowd crush|stampede',
);
// Talk, sport, show business, looking back: not something that took place there now
const TALK = words(
  'opinion|editorials?|op ?ed|fact check|re ?election|(?:civil|world|revolutionary|cold|trade|culture|price) war|letters?|column|commentary|analysis|podcast|review|recap|preview|explained|explainer|quiz|horoscope|best|worst|trade|trades|draft|playoffs?|nba|nfl|nhl|mlb|wwe|ufc|boxing|football|soccer|cricket|basketball|coach|quarterback|movie|film|netflix|album|concert|celebrity|recipes?|stocks?|shares|nasdaq|bitcoin|approval|polls?|primary|election|elections|senate|congress|senators?|lawmakers?|anniversary|remember\\w*|history|memorial|museum|years ago|century|parole|vows?|weighs?|could|should|might|why|how|what|pray\\w*|celebrat\\w*',
);
/** The words in the last long part of a web address: "/2026/12/29/house-fire-kills-two" gives "house fire kills two". */
export function slug(url) {
  let path;
  try {
    path = decodeURIComponent(new URL(url).pathname);
  } catch {
    return '';
  }
  return (
    path
      .toLowerCase()
      .split('/')
      .map(p =>
        p
          .replace(/\.\w{2,5}$/, '')
          .replace(/[^\p{L}\p{N}]+/gu, ' ')
          .trim(),
      )
      .filter(p => p.split(' ').length >= 3)
      .sort((a, b) => b.length - a.length)[0] || ''
  );
}
/** The kind of event, or null when the address does not bear it out. root: GDELT's own group (14, 17, 18, 19, 20). */
export function kindOf(root, url) {
  const s = slug(url);
  if (!s || /\/(opinion|editorials?|sports?|entertainment|lifestyle|columnists?|podcasts?|obituar\w+)\//i.test(url)) return null;
  if (TALK.test(s) || ACCIDENT.test(s)) return null;
  if (root === 14) return PROTEST.test(s) ? 14 : null;
  if (root === 17) return ARREST.test(s) ? 17 : CRIME.test(s) ? 18 : null;
  // 18 to 20: some kind of violence. Which one is for the words to say.
  if (MASS.test(s)) return 20;
  const war = WAR.test(s),
    crime = CRIME.test(s);
  // a "shooting" or "murder" is a crime unless soldiers, missiles and the like are there too; a plain clash of police and a suspect is not a war
  if (war && !(crime && /(?:^| )(?:police|cops?|officers?|suspects?|teens?|school|charged|court|trial)(?= |$)/.test(s)))
    return 19;
  return crime ? 18 : null;
}
const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Whether a text names the town, region or country of "Kyiv, Kyyiv, Misto, Ukraine". */
export const names = (text, place) =>
  fold(place)
    .split(/[,()]/)
    .map(x => x.trim())
    .some(x => x.length > 3 && x !== 'general' && fold(text).includes(x));
const NAMES = { MINIST: 'Minister', 'THE US': 'United States', 'THE UNITED STATES': 'United States', 'U S': 'United States' };
/** "UNITED STATES" to "United States". Names GDELT cut off or that are single letters are left out. */
export function actor(s) {
  const t = (s || '').trim();
  if (NAMES[t]) return NAMES[t];
  if (t.length < 3) return '';
  return t.toLowerCase().replace(/(^|[\s'(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
}
/**
 * Lines of GDELT's export tables to rows: [kind, place, lat, lon, mentions, time added, address, actor, actor, other reports].
 * older: rows of the copy before, so that each run only has to fetch what is new. One row for each kind and place, the most
 * mentioned story, so that dots do not lie on top of each other.
 */
export function eventRows(lines, older = []) {
  const story = new Map(older.map(x => [x[6], x]));
  for (const l of lines) {
    const c = l.split('\t'),
      root = +c[28];
    // only main events, and only places known to the town: a whole state or country has no single point
    if (c.length < 61 || c[25] !== '1' || !(root in KINDS) || !['3', '4'].includes(c[51])) continue;
    const url = c[60].trim(),
      la = r(c[56], 2),
      lo = r(c[57], 2),
      had = story.get(url);
    if (!placed(la, lo) || (had && had[4] >= +c[31])) continue;
    const kind = kindOf(root, url);
    // a story about a war is often placed where somebody talked about it, so the address has to name the place or its country
    if (!kind || (kind >= 19 && !names(slug(url), c[52]))) continue;
    story.set(url, [kind, c[52].replace(/\?/g, '’'), la, lo, +c[31], c[59], url, actor(c[6]), actor(c[16]), had?.[9] || 0]);
  }
  const spot = new Map();
  for (const x of [...story.values()].sort((a, b) => b[4] - a[4] || b[5].localeCompare(a[5]))) {
    const k = `${x[0]}|${x[2]}|${x[3]}`,
      top = spot.get(k);
    if (top) top[9] += 1 + (x[9] || 0);
    else spot.set(k, x.slice(0, 9).concat(x[9] || 0));
  }
  return [...spot.values()];
}
