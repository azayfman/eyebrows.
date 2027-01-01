// Makes reports of all publishers alike: readable words, a group, the distance, one line for each incident, and nothing that points at a
// person or a home.
import { km } from '../core/geo.js';
import { RANK, armed, burning, deed, groupOf } from './groups.js';
import { there } from './time.js';
import { asIs, discreet, plain, said, squeeze, told } from './words.js';

const DAY = 864e5;

/* ---- what is left out, and why ---- */
// The name of a crime outweighs the other words beside it: "Robbery, ambulance called", "Leaving the scene, failure to render assistance" and
// "Assault on medical personnel" are crimes, and no calls about health and no daily work.
const CRIME = new RegExp(
    [
      // against people
      /assault|batter(y|ed|ing)|robb(er|ing)|homicid|murder|manslaughter|shoot|\bshots?\b|gunshot|\bstab(b|\b)|strang(l|ul)|mayhem|tortur|kidnap|abduct|hostage|hijack|carjack|cruel|neglect|endanger|harm ?\/ ?death|menac|harass|intimidat|stalk|extort|blackmail/,
      /(?<!(substance|drug|alcohol) )\babus(e|ing)\b|(?<!life.)\bthreat|traffick|\brap(e|es|ist)\b|sodom|fondl|molest|lewd|lascivious|incest\b|sexual(ly)? (assault|abuse|batter|penetr|contact|act|impos|misconduct|exploit|intercourse)|oral cop|indecen|obscen|porn|voyeur|peeping|prostitut|pimping|pander/,
      /weapon|fire ?arms?\b|f\/ ?arm|\bguns?\b|\bknife|\barmed\b|ammunition|explosive|\bbomb/,
      // against property
      /theft|thie(f|ves)|larcen|\bstole|steal|burgl|break.?in\b|breaking|housebreak|shoplift|fraud|forge|counterfeit|swindl|embez|launder|brib|arson|vandal|damag|mischief|trespas/,
      // against the police and the courts
      /false (info|report|rpt|statement|pretense|id\b|drug)|perjur|tamper|interfer|obstruct|resist(ing)?\b|\bevad|\belud|\bfle(e|d)\b|flight|escap|conspir|contraband|unlawful|illegal|fail\w*(,)? to (appear|obey|comply|seek)|\bgangs?\b|solicit(?! assist)|gambl/,
      // on the road, and with drugs
      /\bd[uw]ii?\b|\bdrunk|\binfluence\b|reckless|careless|\bdriv(e|ing)\b|hit.{1,5}(run|skip)|(leav\w*|left|fail\w*).{0,20}(scene|accident|aid\b)|narcotic|phencyclidine|controlled subst|distribut|possess(ion|ing)?\b(?! of prop)/,
    ]
      .map(r => r.source)
      .join('|'),
    'i',
  ),
  // a crash is none, but nobody's health and no daily work either, and neither is a quarrel
  CRASH = /\baccident\b|crash|collision|\bmv[aci]\b|struck/i,
  // somebody on duty who is in trouble: a call, and not about a patient
  HELPER =
    /\b(officer|deputy|trooper|police|fire.?fighter|medic|paramedic|ems|ambulance)s?( (unit|crew))?( is| are)? (in (trouble|distress)|(needs?|requests?|requires?) (help|assist|back.?up)|down\b)/i,
  // and what else happens that has nothing to do with a patient
  INCIDENT =
    /(?<!non.{0,3}|\bno |other )\boffen[cs]es?\b|\bcrimes? against|violation|prohibit|ordinance|unlicen[cs]ed|licen[cs]e\b|public (intox|peace|order)|drunk in public|exploit|\binj(ury)? (to )?(an? )?(child|eld|dis)|child (abus|negl|custod)|jacking|\bgrab\b|\bsell\b|\bsale\b|loud|noisy|parking|open burn|cutting|explod|collapse|\briot|protest|demonstration|pursuit|\bhate\b|brandish|disarm|deface?|delinquen|hinder|recording|things on the road|warrant|fugitive|prowler|(court|contact|protect(ion|ive)|restraining) orders?|order of protection|hazmat|hazardous|dangerous goods|gas.{1,3}(leak|odou?r)|odou?r of gas|flood|unauthori[sz]ed|tresspass|suspicious (pers|veh|circ|act|inc|occ|pack|event)|wires? down|(water|elevator|angle|rope) rescue|aggressive driver|(hold.?up|intrusion|intruder|burglary) alarm|abandonment/i,
  QUARREL = /disturbance\b|disorderly|\bfight|\baffray|dispute|quarrel|\bbit(e|ten)\b/i;
// Calls about somebody's health are no crimes, and neither are missing or homeless people. Publishers send some of them all the same.
// These words count whatever stands beside them:
const HEALTH =
    /suicid|self.?(harm|mutil|inflict)|psychi|mental(ly)? (ill|health(?! (restrict|facility$))|patient|disorder(?! prohib)|disturb|subject|person|commit|detain|transp|evaluat)|\bcrisis\b|nurseline|behaviou?r(al)? (health|check)|\bcit\b|\bmcot\b|overdose|naloxone|\bnarcan\b|\bill (person|subject|party|man|woman|adult)|(person|subject|party) (is )?ill\b|^ill$|(subject|person|man|woman) down|\bsick (person|assist|\/)|injured ?\/ ?(sick|ill)|aid(ed)? (response|case)|aid and transport|\bamr\b|baker act|marchman|emergency (certificate|hospitali|transport)|welfare (check|concern)|check.{0,12}(welfare|well ?being)|well ?being check|health and welfare|runaway|missing (person|juvenile|juv\b|child|adult|vulnerable|elder)|(person|people) (lost|missing|found)|(found|lost) (person|elderly|child|adult)/i,
  // and these only where no crime is named
  CARE =
    /medical|medics?\b|paramedic|\bems\b|^med$|ambulance|working code|cardiac|\bmental|emotional|\bsick\b|substance abuse|protect(ive)? custody|protective service|child welfare|\bdcf\b|homeless|unhoused|transient (problem|$)|deceased|dead (body|person)|^body$|\bdoa\b|d\. ?o\. ?a\.|corpse|drown|^casualty( report)?$|\ba?deaths?\b|injured (person|party)|^seizures?\b|convulsion|chest pain|breathing|unconscious|unresponsive|^stroke\b|diabet|childbirth|hemorrhag|allergic|dementia|senile|alzheimer|communicable|\babortion|\bpatients?\b/i,
  // who died or was hurt on the road, or by what somebody did, is no case of illness
  CAUSED = /\brun\b|caus(es|ed|ing)\b|impaired|operat|vehic|traffic/i,
  UNEXPLAINED =
    /(unexplained|unattended|undetermined|unknown|natural|sudden|accidental|apparent).{0,12}death|death.{0,25}(unexplained|undetermined|unknown|natural|accidental)|unclassified death/i,
  WOUND = /\bshot\b|stabbed/i,
  // what people have to do because of an old sentence
  REGISTER =
    /\b(sex(ual)?|sx|career|gun|violent|arson) (offender|registrant)s?\b(?! assault)|\b(sex(ual)?|sx) off(en[cs]es?|n?s)?\b.{0,12}\b(fail|fl|reg|trans(ient)?|290|upd|duty|comply)|regist.{0,30}(sex|\bsx\b|offend|arsonist)|(sex|\bsx\b|offend|arsonist).{0,30}regist|^offender check$|update of regist|30 day update|\b290 (viol|reg)|^(tran(sient)?|registrant)\b.{0,12}\bfails?\b|fail\w* to regist(er)?\b(?! vehicle)|fail\w* reg (gain|lv|leav|chang)|violation after incarceration/i,
  // where the publisher gives exact addresses, these would point at the home of somebody who was hurt
  HOME =
    /\bsex|rape|molest|sodomy|incest|fondl|indecent|child|juvenile|\bminor\b(?!\)|.{0,4}(injur|damage|accident|crash|collision|traffic|hurt|offen[cs]e))|under age|domestic|intimate|family|peeping|voyeur|porn|human traff/i,
  NOT_HOME = /outside the family|\bnon.{0,3}family/gi,
  // what the publisher itself calls no crime
  NO_CRIME = /non[- ]?crim(e|inal)\b|\bno offen[cs]e\b|\bnot? a? ?crime\b|unfounded|voided offen[cs]e/i,
  // The daily work of the police, which is no event. These words count whatever stands beside them, because what is meant then has been
  // told before or happened elsewhere:
  ROUTINE =
    /^(\w+[ -]+)?follow.?up|^followt|(?<!must be )suppl(ement(al)?)?\b|added to an earlier report|(traffic|vehicle|subject|person|pedestrian|bicycle|bike|\bt) stops?\b|suspicious stop|^info(rmation)?\b|criminal information|information (only|for officer|call)|(police|general) (information|inquiry)|\binfo only|(foot|extra|intensive|special|area|emphasis|bike|directed)\b( \w+)? patrol|patrol (request|check|watch)|selective enforce|(business|building|area|security|status|premise|property|house|residence|vehicle|bar|location|registration) checks?\b|stand.?by\b|(warrant|paper|subpoena|court order|civil).{0,3}servi[cn]|to be served|^serv(e|ice of) |^(urgent )?assist\b(?! act)|assist (other|outside) agenc|agency (assist|backup)|(911|9-1-1).{0,14}(hang|open|disc|unable|unknown|abandon|duplicate|misdial|wrong|no pd|information)|hang.?up|guard detail|kit processing/i,
  // and these only where no crime is named
  DUTY =
    /traffic (check|violation cite|violation tow|enforce|detail|post)|^(traffic )?tickets\b|\bcites?\b|\bcitations?\b|parking enforce|direct(ed)? (traffic|patrol|assignment)|comm(unity)? (polic|engag|enhanc|orient)|school emphasis|(?<!public )administrati(on|ve)|other admin\b|^servic(e|ing),? civil|civil process|\boop service|\bsubpoena\b|probation (search|check)|^(c5 )?surveillance$|^repo$|photo (radar|enforce)|speed trap|phone (message|calls?$)|^call by phone|walk.?in report|(lost|found|missing|safekeeping|pick ?up).{0,11}propert|^recovered propert|propert.{0,11}(lost|found|missing|pick|misplaced|located)|lost report|lost article|loss report|vehicle,? misplaced|\bassist\b|(citizen|traffic|public|unit|agency|investigation ?\/|helicopter) (needs )?assistance|request for assistance|service to other|service other|other agency|meet w|^meet$|\bv?tow(ed|s)?\b|impound|courtesy report|case closure|^prisoner$|prisoner.{0,12}(transp|pick|\bpu\b|suspect)|(detention|response|^|aid and|mental|suspect|police) ?transport( \W|$)|transport prisoner|wagon|officer initiated|self.initiated|flag(ged)? down|(pedestrian|public|pr|police|counter|media|public relation) contact|media request|simulcast|escort\b|attempt to (locate|contact)|^(\w+: ?)?(cad )?test(ing)?( (call|event|entry|only|police))?$|(keep|preserve) the peace|station response|roadside test|alcohol influence report|license application|public works|special (detail|event|assignment)|^detail$|off duty|out of service|\btraining$|maintenance|report writing|^phone$|meet the citizen|^pick-up$|^back.?up( request)?$|^traffic control$|^(meal|lunch|break)( break)?$|^want officer|^fixed post|meet(ing)? (with )?(city|citizen)|city employee|^investigate (person|property)$|female officer|vacation watch|cross report|problem solving/i,
  SAYS_NOTHING = /^(all )?others?\b|^misc|^kind not|^administrative/i,
  // titles that say how a case is counted or came in, and not what it is
  HOLLOW = /^(kind not |not reportable\b|station response$|investigate (person|property)$)/i;
const event = texts => texts.some(t => CRIME.test(t) || CRASH.test(t) || HELPER.test(t) || burning(t));
/* Why a report is left out: 'home', 'health', 'register', 'none' (no crime) or 'daily'. exact: whether the publisher names houses. '' when it is not. */
function out({ what, detail, exact }) {
  const both = [what, detail],
    says = words => both.some(t => words.test(t));
  if (exact && both.some(t => HOME.test(t.replace(NOT_HOME, '')))) return 'home';
  if (says(HEALTH) || (says(UNEXPLAINED) && !says(WOUND))) return 'health';
  if (says(REGISTER)) return 'register';
  if (says(CARE) && !event(both) && !both.some(deed) && !says(INCIDENT) && !says(QUARREL) && !says(CAUSED)) return 'health';
  if (says(NO_CRIME)) return 'none';
  // the description only counts when the title says nothing
  const title = SAYS_NOTHING.test(what) ? both : [what];
  return title.some(t => ROUTINE.test(t)) || (title.some(t => DUTY.test(t)) && !event(title)) ? 'daily' : '';
}
/** The reasons in words, in the order in which they are given. */
export const WHY = [
  ['health', 'about somebody’s health or care, a death that is no known crime, or missing or homeless people'],
  ['register', 'about people who have to register or report because of an old sentence'],
  ['home', 'domestic, sexual and juvenile cases, because this list gives exact addresses'],
  ['none', 'what the publisher itself calls no crime'],
  ['daily', 'daily work, such as traffic stops, towed cars, patrols, lost property and additions to earlier reports'],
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
        (a, b) =>
          RANK.indexOf(a.group) - RANK.indexOf(b.group) ||
          NAMELESS.test(a.what) - NAMELESS.test(b.what) ||
          (a.id < b.id ? -1 : 1), // the same one at every look, whatever order they come in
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
      words: undefined, // of this offence alone, when it was looked through by itself in a smaller circle, see says()
    };
  });
}
/* One event that several people call about gets several numbers. Calls of the same kind, minute and block are one line that says how many
   there were. Not where only an area is known: that is no place two calls could share. */
function calledTwice(s, rows) {
  if (s.apart || s.spot || !(s.kind === 'live' || s.calls)) return rows;
  const at = new Map(),
    done = [];
  for (const r of rows) {
    const k = !r.only && r.where && [r.what, r.detail, Math.floor(r.when / 6e4), r.lat, r.lon, r.where].join('|'),
      i = k ? at.get(k) : undefined;
    if (i == null) at.set(k, done.push(r) - 1);
    else done[i] = { ...done[i], calls: (done[i].calls || 1) + 1, id: r.id < done[i].id ? r.id : done[i].id }; // the same id at every look
  }
  return done;
}
/** How many of those left out lie in a time: { lost, kept, why }. from: in ms. */
export function tally(out, from = -Infinity) {
  let lost = 0,
    kept = 0;
  const why = {};
  for (const r of out) {
    if (r.when < from) continue;
    if (r.out === 'lost') lost++;
    else {
      kept++;
      why[r.out] = (why[r.out] || 0) + 1;
    }
  }
  return { lost, kept, why };
}
/**
 * Takes the rows of source s as they came. at, far: the circle in km.
 * Gives what gather() gives, and raw: every report by itself, so that a smaller circle can be made of the same answer.
 */
export function tidy(s, got, at, far) {
  const found = [],
    lost = [],
    homes = new Set();
  for (const [id, r] of each(s, got)) {
    const y = r.lat == null ? NaN : +r.lat,
      x = r.lon == null ? NaN : +r.lon;
    // some publishers write 0, 0 for "not known"; a date in the future is a typing error
    if (!Number.isFinite(x) || !Number.isFinite(y) || (!x && !y) || !Number.isFinite(r.when) || r.when > Date.now() + DAY) {
      lost.push({ out: 'lost', when: r.when });
      continue;
    }
    const { where, exact: house } = block(r.where),
      exact = !!s.exact || house,
      // where the publisher names the house, the dot moves to within some hundred metres as well
      [lat, lon] = exact ? [+y.toFixed(3), +x.toFixed(3)] : [y, x],
      k = km(at.lat, at.lon, lat, lon);
    if (k > far) continue; // the publisher is asked for a little more than the circle
    let what = said(r.what),
      more = s.lang ? '' : told(r.detail);
    // a title that says nothing gives way to a description that does
    if ((!what || HOLLOW.test(what)) && more && !HOLLOW.test(more)) [what, more] = [more, ''];
    what ||= 'Kind not stated';
    const reason = out({ what, detail: more, exact });
    what = discreet(what);
    more = discreet(more);
    const place = plain(r.place),
      // "Gas leak | Fire" and "Fire alarm | Fire" name the service that comes, and nothing that burns
      heading = /^fire$/i.test(more) && !SAYS_NOTHING.test(what),
      detail = heading || more.toLowerCase() === what.toLowerCase() ? '' : more,
      group = groupOf(what, detail),
      one = {
        id,
        case: r.case ? String(r.case) : '',
        s,
        what,
        // what kind of place it was says nothing about what happened: a theft in a hospital is a theft
        detail: [s.lang ? asIs(r.detail) : detail, place.toLowerCase() !== detail.toLowerCase() && place]
          .filter(Boolean)
          .join(', '),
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
        out: reason,
      };
    if (one.out === 'home' && one.case) homes.add(one.case);
    found.push(one);
  }
  // the other offences of a case that is left out for its address would give the same address away
  for (const r of found) if (homes.has(r.case)) r.out = 'home';
  const raw = { found, lost };
  return { ...gather(s, raw, far), raw };
}
/**
 * What is shown of the raw reports in a circle: several offences of one incident are one line, and so are several calls about one thing.
 * Gives { rows, out, lost, kept, why }: lost have no position, kept are left out on purpose, and why counts the reasons, see above. out holds
 * one { out: reason, when } for each of them, for tally().
 */
export function gather(s, { found, lost }, far) {
  const near = found.filter(r => r.k <= far),
    left = [...lost],
    rows = calledTwice(
      s,
      together(near.filter(r => !r.out)).sort((a, b) => b.when - a.when),
    ),
    shown = new Set(rows.map(r => r.case).filter(Boolean));
  for (const r of near) {
    // of an incident that is shown, nothing is missing that matters; of one that is not, one line is
    if (!r.out || (r.case && shown.has(r.case))) continue;
    if (r.case) shown.add(r.case);
    left.push({ out: r.out, when: r.when });
  }
  for (const r of rows) r.mix = [...r.id].reverse().join('');
  return { rows, out: left, ...tally(left) };
}
