// What goes from the map to a case: everything known about the thing chosen, in words that are still true next year.
import { nearestCity, STATES, STREET } from '../core/geo.js';
import { regionName, toDate } from '../core/dom.js';
import { fleeting } from '../core/here.js';

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** A moment as a case keeps it: "2026-12-30 14:05 UTC", or "2026-12-30" when only the day (or month, or year) is known. */
export function stamp(t) {
  if (typeof t === 'string' && /^\d{4}(-\d\d(-\d\d)?)?$/.test(t.trim())) return t.trim();
  const d = t == null || t === '' ? NaN : toDate(t);
  if (isNaN(d)) return '';
  const s = d.toISOString();
  return s.slice(11, 19) === '00:00:00' ? s.slice(0, 10) : `${s.slice(0, 10)} ${s.slice(11, 16)} UTC`;
}
const readable = s =>
  s.replace(/^(\d{4})-(\d\d)(?:-(\d\d))?/, (_, y, m, d) => [d && +d, MONTHS[m - 1], y].filter(Boolean).join(' '));
/* "13 min ago" and "in 3 days" are only true today. */
const PASSING = /\b(?:\d+ (?:min|h|days|months|years) ago|just now|in a moment|in \d+ (?:min|h|days|months|years))\b/;
/* Parts of the page that stand on a line of their own. */
const LINE = /^(?:DIV|P|LI|DT|DD|TR|H\d)$/;
/** What a detail says, in words. The panel also shows details that are parts of a page, such as the times of a no-fly zone one by one. */
export function asText(v) {
  if (v == null || v === false) return '';
  if (Array.isArray(v)) return v.map(asText).filter(Boolean).join(' ');
  if (typeof v !== 'object') return String(v);
  if (!v.childNodes) return '';
  if (v.nodeType === 3) return v.data;
  let out = '',
    cut = false; // whether the last part was a line of its own
  for (const c of v.childNodes) {
    const t = asText(c),
      line = LINE.test(c.nodeName);
    if (!t.trim()) continue;
    out += (out && (line || cut) ? '; ' : '') + t;
    cut = line;
  }
  return out;
}
/* A time on the reader's own clock, as when() writes it. One of another place has its clock behind it, or "there", or "on the clock there". */
const OWN_TIME =
  /\b(\d{1,2}) ([A-Z][a-z]{2})[a-z]? (\d{4}), (\d\d):(\d\d)\b(?! ?(?:\(|UTC|GMT|[A-Z]{2,5}\b)|,? (?:on the clock )?there\b)/g;
/** A detail as it may be written down, or '' when it would soon be wrong. Times on the reader's own clock become world time. */
export function lasting(v) {
  const s = asText(v).replace(/\s*\([^()]*\)/g, x => (PASSING.test(x) ? '' : x));
  if (PASSING.test(s) || /^(today|yesterday|tomorrow)$/.test(s)) return '';
  return s
    .replace(OWN_TIME, (all, d, m, y, h, min) =>
      MONTHS.includes(m) ? stamp(new Date(+y, MONTHS.indexOf(m), +d, +h, +min)) || all : all,
    )
    .trim();
}
/* "CelesTrak, orbits from 3 days ago" is CelesTrak. */
const who = s =>
  String(s || '')
    .split(', ')
    .filter(x => !PASSING.test(x))
    .join(', ');
const BARE = /^(Harm to civilians|Outbreak|Ransomware|Appeal)$/; // their titles are only the name of a country or place
const WHEN = /^(When|Seen|Heard|Measured|Looked up)$/; // said better by the time of the thing itself
/*
 * Many things share a title: every fire, every plate reader, every "12 cameras" of a square. Those get the name of the nearest town
 * and their position. Not what has a name of its own (d.named): it is the same thing wherever in the app it is saved.
 */
const COMMON =
    /^(\d|License plate reader|Flock |Security camera|Gunshot microphone|Guard post|Surveillance device|Radiation sensor|Aurora|Heat seen|Strong fire|Fires?$|Power plant$)/,
  CELL = /^(GSM|UMTS|LTE|NR|CDMA|Other)\b/;
async function town(at) {
  const c = at && (await nearestCity(at[1], at[0]).catch(() => null));
  return c && c.d < 200 ? `near ${c.name}, ${(c.cc === 'US' && STATES[c.st]) || regionName(c.cc)}` : '';
}
/**
 * d: the item the panel shows, at: [lon, lat] or nothing. Gives what keep() in js/core/keep.js takes. A happening is sent as an
 * event with its own time; everything else as what it is, with its position.
 */
export async function forCase(d, at) {
  const [sent, word] = d.send || [],
    where = d.pos || at,
    time = [d.on, typeof d.from === 'number' && d.from, d.at].find(t => /string|number/.test(typeof t) && stamp(t)),
    happened = !!time && d.kind !== 'Volcano',
    spot = where && `${where[1].toFixed(5)}, ${where[0].toFixed(5)}`,
    facts = {},
    // several often have one name, such as two warnings for rain or three sources at "t.me", and each of them counts
    put = (name, v) => {
      let k = name;
      for (let n = 2; k in facts && facts[k] !== v; n++) k = `${name} (${n})`;
      facts[k] = v;
    };
  for (const [k, v, now] of d.facts || []) {
    const s = v === false || now ? '' : lasting(v); // now: only true at this moment, see NOW in spot.js
    if (k && s && !(happened && WHEN.test(k))) put(k, s);
  }
  let kind = 'place',
    label = fleeting(d.placeName) ? spot : d.placeName || d.title;
  if (happened) {
    // crimes and emergency calls have a short text for lists, and say the block or street
    const block = d.brief && (d.facts || []).find(f => f[0] === 'Where')?.[1]?.split('. ')[0];
    kind = 'event';
    label = d.title;
    if (BARE.test(d.kind)) label = `${d.kind}: ${d.title}`;
    else if (block && /\d|\//.test(block)) label += `, ${block}`;
    else if (COMMON.test(label) || block) label += ` ${await town(where)}`.trimEnd();
    if (!/\b20\d\d\b/.test(label)) label += `, ${readable(stamp(time))}`;
    facts.Date = stamp(time);
  } else if (sent === 'flight') [kind, label] = ['aircraft', d.id || word];
  else if (/^(vessel|aircraft|ip|country)$/.test(sent) || (sent === 'org' && (word === d.title || !where)))
    [kind, label] = d.send;
  else if (!where) [kind, label] = ['topic', word || d.title];
  else if (BARE.test(d.kind)) label = `${d.kind}: ${d.title}`;
  else if (sent === 'phrase') label = word || label;
  else if (!d.placeName && !d.named && (COMMON.test(label) || CELL.test(d.kind || '')))
    label = `${label} ${await town(where)} (${spot})`;
  if (d.kind && !facts.Kind && d.kind !== label) facts.Kind = d.kind;
  if (d.moment && !happened) facts[d.moves ? 'Position at' : 'Measured at'] = stamp(d.moment);
  if (d.img) facts.Picture = d.img;
  if (d.video) facts.Video = d.video;
  const [first, ...rest] = (d.links || []).filter(l => l?.[1]),
    had = new Set([first?.[1], d.img, d.video]);
  for (const [name, url] of rest) {
    if (had.has(url)) continue;
    had.add(url);
    put(`Link, ${name}`, url);
  }
  const sub = lasting(d.sub);
  return {
    kind,
    label: label.replace(/\s+/g, ' ').trim(),
    facts,
    url: first?.[1] || d.home, // without a page of its own: that of the publisher
    // and how exact that is: a storm is not in the street where its dot lies
    ...(where && { lat: +where[1].toFixed(6), lon: +where[0].toFixed(6), zoomTo: +(d.zoomTo ?? STREET).toFixed(1) }),
    ...(happened && { at: typeof time === 'number' ? time : stamp(time) }),
    from: who(d.by || d.source) || who(d.layer) || 'the map',
    note: [sub !== d.kind && sub, d.text].filter(Boolean).join('. ').slice(0, 600),
  };
}
