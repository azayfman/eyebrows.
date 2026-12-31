// Makes reports of all publishers alike: readable words, a group, the distance, one line for each incident, and nothing that points at a
// person or a home.
import { km } from '../core/geo.js';
import { RANK, armed, burning, groupOf } from './groups.js';
import { there } from './time.js';
import { plain, said, squeeze, told } from './words.js';

const DAY = 864e5;

/* ---- what is left out, and why ---- */
// Calls about somebody's health are no crimes, and neither are missing or homeless people. Publishers send some of them all the same.
const HEALTH =
    /suicid|psychi|\bill (person|subject|party|man|woman|adult)|(person|subject|party) (is )?ill\b|^ill$|overdose|substance abuse|aid(ed)? (response|case)|aid and transport|\bcrisis\b|nurseline|\bamr\b|baker act|marchman|protect(ive)? custody|protective service|runaway|welfare (check|concern)|well ?being check|health and welfare|(subject|person|man) down|check.{0,12}(welfare|well ?being)|behaviou?r(al)? (health|check)|missing (person|juvenile|child|adult)|(person|people) (lost|missing)|homeless|transient problem|\bcit\b|dead (body|person)|^body$|\bdoa\b|d\. ?o\. ?a\.|\bcorpse/i,
  // these are also words for people who were attacked at work, and for what is done to somebody
  CARE = /medical|\bmental|emotional|\bsick\b|\bems\b|\bmedics?\b|paramedic|ambulance/i,
  AGAINST =
    /assault|batter|obstruct|interfer|resist|threat|harass|intimidat|stalk|menac|theft|larcen|fraud|cruel|abuse|structure fire/i,
  // a death or an injury that nobody has explained is about somebody's health; one in a crash or by a crime is not
  HURT = /\ba?deaths?\b|injured (person|party)/i,
  CAUSED =
    /homicid|murder|manslaughter|abuse|assault|shoot|stab|crash|collision|accident(?!al)|\brun\b|caus(es|ed|ing)\b|driv|impaired|operat|vehic|traffic|evad|threat/i,
  UNEXPLAINED =
    /(unexplained|unattended|undetermined|unknown|natural|sudden|accidental|apparent).{0,12}death|death.{0,25}(unexplained|undetermined|unknown|natural)/i,
  // what people have to do because of an old sentence
  REGISTER =
    /\bsex(ual)? offender\b(?! assault)|regist.{0,30}(sex|offend)|(sex|offend).{0,30}regist|update of regist|30 day update/i,
  // where the publisher gives exact addresses, these would point at the home of somebody who was hurt
  HOME =
    /\bsex|rape|molest|sodomy|incest|fondl|indecent|child|juvenile|\bminor\b(?!\)|.{0,4}(injur|damage|accident|crash|collision|traffic|hurt|offen[cs]e))|under age|domestic|intimate|family/i,
  NOT_HOME = /outside the family|\bnon.{0,3}family/gi,
  // what the police write down that is no crime: no offence, or nothing that was reported
  NO_CRIME =
    /non-?criminal|\bno offen[cs]e\b|not reportable|unfounded|case closure|courtesy report|^investigate (person|property)|\btow(ed|s)?\b|impound|vehicle misplaced|roadside test|alcohol influence report|license application/i,
  // the daily work of the police, which is no event
  ROUTINE =
    /follow.?up|supplement(al)? information|added to an earlier report|(traffic|vehicle|subject|person|pedestrian|bicycle|bike|t) stops?\b|suspicious stop|traffic (check|violation cite|enforce|detail|post)|^(traffic )?tickets\b|\bcites?\b|citation|parking enforce|direct(ed)? (traffic|patrol)|selective enforce|(foot|extra|intensive|special|area) patrol|patrol (request|check)|(business|building|area|security|status|premise|property|house|vehicle|bar|location|registration) checks?\b|comm(unity)? (polic|engag|enhanc|orient)|school emphasis|(?<!public )administrati(on|ve)|other admin\b|(paper|subpoena|court order|civil|warrant).{0,3}servi[cn]|^servic(e|ing),? civil|serve (court|paper|warrant)|to be served|\boop service|\bsubpoena\b|probation search|photo radar|speed trap|^info(rmation)?\b|criminal information|information (only|for officer)|(police|general) (information|inquiry)|phone message|walk.?in report|(lost|found|missing|safekeeping|pick ?up).{0,11}propert|^recovered propert|propert.{0,11}(lost|found|missing|pick)|lost (or stolen )?report|lost article|loss report|\bassist(?!ing or)|other agency|meet w|tow (truck|report)|^(prisoner|aid and )?.?transport|prisoner|wagon|(911|9-1-1).{0,14}(hang|open|disc|unable|unknown)|hang.?up|officer initiated|(pedestrian|public|pr|police) contact|escort|attempt to (locate|contact)|\btest\b|stand.?by\b|(keep|preserve) the peace|station response|public works|special (detail|event|assignment)|^detail$|guard detail|off duty|out of service|train(ing)?$|maintenance|report writing|^phone$|meet the citizen|^pick-up$|^traffic control$|^(meal|lunch|break)( break)?$|^want officer|^fixed post|meet(ing)? (with )?(city|citizen)|city employee/i,
  SAYS_NOTHING = /^(all )?others?\b|^misc|^kind not/i;
/* Why a report is left out: 'home', 'health', 'none' (no crime) or 'daily'. exact: whether the publisher names houses. '' when it is not. */
function out({ what, detail, exact }) {
  const both = [what, detail],
    says = words => both.some(t => words.test(t));
  if (exact && both.some(t => HOME.test(t.replace(NOT_HOME, '')))) return 'home';
  if (
    says(HEALTH) ||
    says(REGISTER) ||
    says(UNEXPLAINED) ||
    (says(HURT) && !says(CAUSED)) ||
    both.some(t => CARE.test(t) && !AGAINST.test(t))
  )
    return 'health';
  if (says(NO_CRIME)) return 'none';
  // the description only counts when the title says nothing
  return ROUTINE.test(what) || (SAYS_NOTHING.test(what) && ROUTINE.test(detail)) ? 'daily' : '';
}
/** The reasons in words, in the order in which they are given. */
export const WHY = [
  ['health', 'about somebody’s health, a death that is not explained, or missing or homeless people'],
  ['home', 'domestic, sexual and juvenile cases, because this list gives exact addresses'],
  ['none', 'no crime, says the publisher itself, such as towed cars'],
  ['daily', 'daily work, such as traffic stops, patrols and lost property'],
];

/* ---- places ---- */
/* "N MLK BLVD" becomes "N MLK Blvd", "07TH ST" becomes "7th St". */
const street = t =>
  t
    .replace(/[\p{L}\d']+/gu, w =>
      /^\d+(st|nd|rd|th)$/i.test(w)
        ? w.toLowerCase().replace(/^0+(?=\d)/, '')
        : !/^\p{Lu}[\p{Lu}']+$/u.test(w) || /^([NS][EW]|[NSEW]B|US|IH|SR|CR|FM|MLK)$/.test(w)
          ? w
          : /^(OF|AND|AT)$/.test(w)
            ? w.toLowerCase()
            : w[0] + w.slice(1).toLowerCase(),
    )
    .trim();
/* A number in front of these is the name of the street: "104 Av NW" in Edmonton, "7th Ave" elsewhere. */
const NUMBERED = /^(st|street|av|ave|avenue)\b\.?(\s+([ns][ew]?|[ew]))?\s*$/i;
/* One street, with or without the number of a house: { where, exact }. */
function house(t) {
  const [, n, x, rest] =
    /^#?(\d*)(x+\d*)?[a-z]?(?:\s*-\s*\d+[a-z]?)?[\s-]+(.+)$/i.exec(t) || // "4512", "045XX", "2XXX", "1000-1099", "12B"
    [];
  if (!(n || x) || NUMBERED.test(rest)) return { where: street(t), exact: false };
  // "88 W of William St" are metres, and "XXXX Main St" says nothing
  if (!n && x.length > 2) return { where: street(rest), exact: false };
  if (/^[nsew]+ of /i.test(rest)) return { where: street(rest), exact: false };
  const word = /^(?:hundred )?(?:block|blk)\b\.?\s*(?:of\s+)?/i.exec(rest)?.[0] || '',
    wide = 10 ** (x?.length || 0),
    first = +(n || 0) * wide,
    name = street(rest.slice(word.length));
  return {
    where:
      wide > 100
        ? `${first} to ${first + wide - 1} ${name}`
        : first < 100
          ? `1 to 99 ${name}`
          : `${Math.floor(first / 100)}00 block of ${name}`,
    // publishers that round write 0 or 1 for the first block
    exact: !x && !word && first !== 1 && first % 100 > 0,
  };
}
/** An address without the number of the flat: "STE 105-1118 MAIN ST", "4512 Main St; Apt 3B". */
export const noFlat = t =>
  t
    .replace(/;/g, ',')
    .replace(/^\s*((apt|unit|ste|suite|bldg)\b\.?\s*#?(\w*\d\w*|[a-z]{1,2})|#[a-z]\w*)(\s*-\s*|\s+)(?=\d)/i, '')
    .replace(/([,\s]*(\b(apt|unit|ste|suite|lot|rm|bldg)\b\.?|#)\s*#?\s*([a-z]?[\s-]?\d[\w-]*|[a-z])\b)+(?=\s*(,|$))/gi, '');
/**
 * Where it was, no more exact than a block: "045XX N KENNETH AVE" and "4512 N Kenneth Ave" both become "4500 block of N Kenneth Ave".
 * exact: it had the number of a house in it.
 */
export function block(text) {
  const parts = noFlat(squeeze(text))
      .replace(/[\\/][\s\\/]*/g, '/')
      .replace(/_/g, ' ')
      .replace(/\bnull\b| 1\/2\b/g, '')
      .split(/\s*(\/|&|,)\s*/), // every second one is the sign between two streets
    houses = parts.map((t, i) => (i % 2 ? { where: t === ',' ? ', ' : ` ${t} `, exact: false } : house(t)));
  return {
    where: houses
      .map(p => p.where)
      .join('')
      .replace(/^[\s,/&-]+|[\s,/&-]+$/g, '')
      .replace(/^(n \/ a|unknown|address not listed)\b(, )?/i, ''),
    exact: houses.some(p => p.exact),
  };
}

/* ---- one source ---- */
/* The rows of a source, each once. An id that stands for several different places and times is none: when the numbers of a system ran out,
   it wrote the same one on every new report, and hundreds of them would have looked like one. */
function each(s, got) {
  const kept = new Map(),
    moments = new Map(),
    spot = r => `${r.when},${r.lat},${r.lon}`;
  for (const r of got) {
    if (r.id == null || r.id === '') continue;
    if (!moments.has(r.id)) moments.set(r.id, new Set());
    moments.get(r.id).add(spot(r));
  }
  for (const r of got) {
    const own = moments.has(r.id) && moments.get(r.id).size <= 3,
      id = `${s.id}:${own ? r.id : `${spot(r)},${r.what}`}`;
    if (!kept.has(id)) kept.set(id, r);
  }
  return kept;
}
const NEAR = 2, // km; what happened farther apart under one number is not one incident
  NAMELESS = /^Kind not /;
/* Several offences of one incident become one line. The gravest gives the title, the others are listed. */
function together(rows) {
  const at = new Map(),
    done = [];
  for (const r of rows) {
    const l = r.case && at.get(r.case);
    if (!l) {
      const mine = [r];
      done.push(mine);
      if (r.case) at.set(r.case, mine);
    } else if (km(l[0].lat, l[0].lon, r.lat, r.lon) > NEAR) done.push([r]);
    else l.push(r);
  }
  return done.map(l => {
    const by = [...l].sort(
        (a, b) => RANK.indexOf(a.group) - RANK.indexOf(b.group) || NAMELESS.test(a.what) - NAMELESS.test(b.what),
      ),
      [r] = by;
    if (l.length === 1) return r;
    return {
      ...r,
      n: l.length,
      also: [...new Set(by.slice(1).map(x => x.what))].filter(t => t !== r.what),
      groups: [...new Set(by.map(x => x.group))],
      guns: l.some(x => x.guns),
      fires: l.some(x => x.fires),
    };
  });
}
/**
 * Takes the rows of source s as they came. at, far: the circle in km. since: older ones are left out.
 * Gives { rows, lost, kept, why }: lost have no position, kept are left out on purpose, and why counts the reasons, see above.
 */
export function tidy(s, got, at, far) {
  let lost = 0;
  const found = [],
    homes = new Set();
  for (const [id, r] of each(s, got)) {
    const y = r.lat == null ? NaN : +r.lat,
      x = r.lon == null ? NaN : +r.lon;
    // some publishers write 0, 0 for "not known"; a date in the future is a typing error
    if (!Number.isFinite(x) || !Number.isFinite(y) || (!x && !y) || !Number.isFinite(r.when) || r.when > Date.now() + DAY) {
      lost++;
      continue;
    }
    const { where, exact: house } = block(r.where),
      exact = !!s.exact || house,
      // where the publisher names the house, the dot moves to within some hundred metres as well
      [lat, lon] = exact ? [+y.toFixed(3), +x.toFixed(3)] : [y, x],
      k = km(at.lat, at.lon, lat, lon);
    if (k > far + 0.04) continue; // the publisher's circle may be a little larger
    let what = said(r.what),
      more = told(r.detail);
    // a title that says nothing gives way to a description that does
    if ((!what || NAMELESS.test(what)) && more) [what, more] = [more, ''];
    what ||= 'Kind not stated';
    const place = plain(r.place),
      detail = more.toLowerCase() === what.toLowerCase() ? '' : more,
      group = groupOf(what, detail),
      one = {
        id,
        case: r.case ? String(r.case) : '',
        s,
        what,
        // what kind of place it was says nothing about what happened: a theft in a hospital is a theft
        detail: [detail, place.toLowerCase() !== detail.toLowerCase() && place].filter(Boolean).join(', '),
        group,
        groups: [group],
        // two more ways to look through them
        guns: armed(`${what}, ${detail}`),
        fires: burning(`${what}, ${detail}`),
        when: Math.min(r.when, Date.now()),
        // midnight sharp is what many systems write when nobody noted the time
        only: s.coarse || (s.kind === 'crime' && there(r.when, s.tz).endsWith('T00:00:00') ? 'day' : undefined),
        lat,
        lon,
        k,
        where,
        exact,
        state: plain(r.state),
        out: out({ what, detail, exact }),
      };
    if (one.out === 'home' && one.case) homes.add(one.case);
    found.push(one);
  }
  // the other offences of a case that is left out for its address would give the same address away
  for (const r of found) if (homes.has(r.case)) r.out = 'home';
  const rows = together(found.filter(r => !r.out)).sort((a, b) => b.when - a.when),
    shown = new Set(rows.map(r => r.case).filter(Boolean)),
    why = {};
  for (const r of found) {
    // of an incident that is shown, nothing is missing that matters; of one that is not, one line is
    if (!r.out || (r.case && shown.has(r.case))) continue;
    if (r.case) shown.add(r.case);
    why[r.out] = (why[r.out] || 0) + 1;
  }
  for (const r of rows) r.mix = [...r.id].reverse().join('');
  return { rows, lost, kept: Object.values(why).reduce((a, b) => a + b, 0), why };
}
