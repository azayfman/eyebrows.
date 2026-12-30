// Makes reports of all publishers alike: readable words, a group, the distance, and nothing that points at a person or a home.
import { km } from '../core/geo.js';
import { armed, burning, groupOf } from './groups.js';
import { there } from './time.js';

const DAY = 864e5,
  squeeze = t =>
    String(t ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200);

/* ---- what is left out ---- */
// Calls about somebody's health are no crimes, and neither are missing or homeless people. Publishers send some of them all the same.
const HEALTH =
    /suicid|\bmental|psychi|emotional|medical|\bmedic\b|ambulance|\bsick\b|\bill\b|overdose|substance abuse|aid(ed)? (response|case)|\bcrisis\b|nurseline|\bamr\b|baker act|marchman|protect(ive)? custody|runaway|welfare (check|concern)|well ?being check|health and welfare|subject down|check.{0,12}(welfare|well ?being)|behaviou?r(al)? (health|check)|missing (person|juvenile|child|adult)|homeless|transient problem|\ba?death|\bcit\b|\bems\b|dead (body|person)|^body$|\bdoa\b/i,
  // what people have to do because of an old sentence
  REGISTER = /regist.{0,30}(sex|offend)|(sex|offend).{0,30}regist|update of regist/i,
  // where the publisher gives exact addresses, these would point at the home of somebody who was hurt
  HOME = /\bsex|rape|molest|sodomy|incest|fondl|indecent|child|juvenile|\bminor\b|domestic|intimate|family/i,
  // the daily work of the police, which is no event
  ROUTINE =
    /follow.?up|(foot|directed|extra) patrol|(business|building|area|security|status|premise) check|comm(unity)? (polic|engag|enhanc|orient)|school emphasis|^administrati(on|ve)$|other admin\b|(paper|subpoena|court order|civil).{0,3}servic|serve court|\bsubpoena\b|^info(rmation)?\b|police (information|inquiry)|walk.?in report|(lost|found|missing).{0,11}propert|^recovered propert|propert.{0,11}(lost|found|missing)|\bassist|other agency|meet w|tow (truck|report)|^(prisoner|aid and )?.?transport|prisoner|(911|9-1-1).{0,12}(hang|open|disc)|hang.?up|officer initiated|(pedestrian|public|pr) contact|escort|attempt to locate|\btest (call|police)|not reportable|unfounded|license application/i;

/* ---- words ---- */
const KEEP = new Set('DUI DWI OUI OWI OVI ATM CTA US USA RV ATV GTA CCTV II III IV NSW'.split(' '));
/** The kind of a report: no shouting, and a capital at the beginning. */
export function plain(text) {
  const t = squeeze(text).replace(/_/g, ' '),
    s = (/\p{Lu}{2}/u.test(t) && !/\p{Ll}{2}/u.test(t) ? t.replace(/[\p{L}\d']+/gu, w => (KEEP.has(w) ? w : w.toLowerCase())) : t)
      .replace(/\bw\/o\b ?/gi, 'without ')
      .replace(/\bw\/ ?/gi, 'with ')
      .replace(/ ?\/ ?/g, ' / ')
      .replace(/([a-z]):(?=\w)/gi, '$1: ')
      .replace(/^[\s,;:*-]+|[\s,;:*-]+$/g, '')
      .replace(/\s+/g, ' ');
  return s && s[0].toUpperCase() + s.slice(1);
}
/** Takes the number of the law away: "PC 459(A) BURGLARY" or "211 PC Robbery". */
export const uncode = text => squeeze(text).replace(/^(?:[A-Z]{2,3} )?\d[\dA-Z.-]*(?:\(\w+\))*\s+(?:(?:PC|VC|HS|BP|WI) )?/, '');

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
/**
 * Where it was, no more exact than a block: "045XX N KENNETH AVE" and "4512 N Kenneth Ave" both become "4500 block of N Kenneth Ave".
 * exact: it had the number of a house in it.
 */
export function block(text) {
  const parts = squeeze(text)
      .replace(/[\\/][\s\\/]*/g, '/')
      .replace(/_/g, ' ')
      .replace(/\bnull\b| 1\/2\b/g, '')
      .replace(/(,?\s*(\b(apt|unit|ste|suite|lot|rm|bldg)\b\.?|#)\s*#?(\d\w*|[a-z])\b)+(?=\s*(,|$))/gi, '') // the flat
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

/**
 * Takes the rows of source s as they came. at, far: the circle in km. since: older ones are left out.
 * Gives { rows, lost, kept }: lost have no position, kept are left out on purpose, see above.
 */
export function tidy(s, got, at, far) {
  const seen = new Set(),
    rows = [];
  let lost = 0,
    kept = 0;
  for (const r of got) {
    const y = r.lat == null ? NaN : +r.lat,
      x = r.lon == null ? NaN : +r.lon,
      id = `${s.id}:${r.id ?? `${r.when},${y},${x},${r.what}`}`;
    if (seen.has(id)) continue;
    seen.add(id);
    // some publishers write 0, 0 for "not known"; a date in the future is a typing error
    if (!Number.isFinite(x) || !Number.isFinite(y) || (!x && !y) || !Number.isFinite(r.when) || r.when > Date.now() + DAY) {
      lost++;
      continue;
    }
    const what = plain(r.what) || 'Kind not stated',
      more = plain(r.detail),
      detail = more.toLowerCase() === what.toLowerCase() ? '' : more,
      { where, exact: house } = block(r.where),
      exact = !!s.exact || house,
      // where the publisher names the house, the dot moves to within some hundred metres as well
      [lat, lon] = exact ? [+y.toFixed(3), +x.toFixed(3)] : [y, x],
      k = km(at.lat, at.lon, lat, lon);
    if (k > far + 0.04) continue; // the publisher's circle may be a little larger
    const group = groupOf(what, detail),
      says = words => [what, detail].some(t => words.test(t));
    // of routine, the description only counts when the title says nothing
    if (says(HEALTH) || says(REGISTER) || (group === 'other' ? says(ROUTINE) : ROUTINE.test(what)) || (exact && says(HOME))) {
      kept++;
      continue;
    }
    rows.push({
      id,
      mix: [...id].reverse().join(''),
      s,
      what,
      detail,
      group,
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
    });
  }
  rows.sort((a, b) => b.when - a.when);
  return { rows, lost, kept };
}
