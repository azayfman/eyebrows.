import { get as pref, put } from '../core/store.js';
// What stays when the page is closed: the briefings that Claude wrote, which cost money, and the last conversation with the analyst.
const BRIEFS = 30, // briefings that are kept
  TURNS = 20, // questions of the last conversation
  ITEMS = 6; // items below an answer
const text = x => typeof x === 'string' && x.trim() !== '';

/** The briefings, newest first: [{ text, at, used, all }]. Up to now only the last one was kept, under another name. */
export function briefs() {
  const l = pref('fus.briefs'),
    one = pref('fus.brief');
  return (Array.isArray(l) ? l : one ? [one] : [])
    .filter(b => text(b?.text) && Number.isFinite(b.at))
    .sort((a, b) => b.at - a.at);
}
/** Gives false when the browser has no room for it. */
export function setBriefs(l) {
  const ok = put('fus.briefs', l.slice(0, BRIEFS));
  if (ok) put('fus.brief');
  return ok;
}
/* What is needed to show an item again. */
const slim = x => ({
  feed: x.feed,
  id0: x.id0,
  title: x.title,
  at: x.at,
  src: x.src,
  outlet: x.outlet,
  via: x.via,
  c: x.c,
  cc: x.cc,
  kind: x.kind,
  text: (x.text || '').slice(0, 300),
  lat: x.lat,
  lon: x.lon,
  links: x.links?.slice(0, 1),
});
/** The last conversation: [{ q, at, t, gap, items, claude: { text, done, at, steps, bill } }], the oldest question first. */
export function talkOf() {
  const l = pref('fus.talk');
  return (Array.isArray(l) ? l : []).filter(
    x =>
      text(x?.q) &&
      Number.isFinite(x.at) &&
      (!x.items || (Array.isArray(x.items) && x.items.every(i => text(i?.title) && [0, 1, 2, 3, 4].includes(i.c)))) &&
      (!x.claude || text(x.claude.text)),
  );
}
export const setTalk = l =>
  put('fus.talk', l.length ? l.slice(-TURNS).map(x => ({ ...x, items: x.items?.slice(0, ITEMS).map(slim) })) : undefined);
/** A conversation as text, for a case. */
export const asNote = l =>
  l
    .map(x =>
      [
        `Question: ${x.q}`,
        x.t && `Counted and matched, without Claude: ${x.t}`,
        x.items?.length && x.items.map(i => `- ${i.title} (${i.src}) ${i.links?.[0]?.[1] || ''}`.trim()).join('\n'),
        x.claude && `Claude: ${x.claude.text}`,
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n');
