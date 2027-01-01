import { get, oldAt, snap } from '../core/net.js';
import { ago, toDate } from '../core/dom.js';
import { STATES } from '../core/geo.js';
import { LAYERS, outageDrops, outbreakNotices } from './layers.js';
import { cuts } from './outages.js';
import { origin } from '../fusion/origin.js';
// The "News and alerts" lists: one common shape { id, title, at, source, lat, lon, links, kind }, and where it is known cc: countries, tags: more words.
// Each of these throws when its source does not answer, so that a gap is never shown as "nothing happened". When the last answer is
// still on this device, that one is given, and its time stands on the list as "old".
const fromLayer = async (id, source, keep = () => true) => {
  const d = await LAYERS[id].load(),
    // anew(): the same item, with its lengths in the units that are chosen now
    l = Array.from({ length: Math.min(d.n, 1500) }, (_, i) => ({
      ...d.get(i),
      lat: d.lat[i],
      lon: d.lon[i],
      source,
      anew: () => d.get(i),
    })).filter(x => x.at && keep(x));
  return Object.assign(l, { old: d.aged });
};
const news = async (kinds, keep = () => true) =>
  (await snap('news')).data
    .filter(x => kinds.includes(x.k) && keep(x))
    .map(x => ({ id: x.u, title: x.t, at: x.at, kind: 'News', links: [['Read', x.u]], ...origin(x) }));
/**
 * The newest 25 launches that have flown, about three weeks of them. The list of the map holds only those to come. An anonymous reader
 * may ask Launch Library 15 times an hour, so this is asked once in three hours.
 */
const flown = async () => {
  const j = await get('https://ll.thespacedevs.com/2.3.0/launches/previous/?limit=25&mode=normal', {
    src: 'Launch Library 2, past launches',
    ttl: 3 * 36e5,
    last: 'launches-past',
  });
  const l = j.results.map(x => ({
    id: x.id,
    title: x.name,
    at: x.net,
    status: x.status?.name,
    run: x.launch_service_provider?.name,
    kind: 'Launch',
    lat: x.pad?.latitude == null ? undefined : +x.pad.latitude,
    lon: x.pad?.longitude == null ? undefined : +x.pad.longitude,
    facts: [
      ['State', x.status?.name],
      ['By', x.launch_service_provider?.name],
      ['Pad', x.pad?.name],
      ['Site', x.pad?.location?.name],
      ['Mission', x.mission?.type],
    ].filter(f => f[1]),
    text: x.mission?.description || '',
    source: 'Launch Library',
  }));
  return Object.assign(l, { old: oldAt(j) });
};
/** Where a rocket starts, with the state in full, so that "Florida" finds "Cape Canaveral SFS, FL, USA". */
const site = x =>
  x.facts
    ?.find(f => f[0] === 'Site')?.[1]
    ?.replace(/, ([A-Z]{2}), USA$/, (all, st) => (STATES[st] ? `, ${STATES[st]}, USA` : all));
/* Central banks publish little, so world news is searched for these words as well. */
const MONEY =
  /\b(econom\w*|inflation|tariffs?|trade|markets?|stocks?|shares|banks?|banking|oil|gas|fuel|prices?|currenc\w+|dollar|euro|yuan|debt|budgets?|jobs|unemployment|interest rates?|gdp|exports?|imports?|sanctions?|shipping|ports?|tax\w*|invest\w*|imf|world bank|wages|recession|bankrupt\w*|factor(y|ies)|energy|mining|supply)\b/i;
const MOST = 80; // conflict reports of the press that are looked at
export const FEEDS = {
  gdacs: () => fromLayer('gdacs', 'GDACS', x => /Red|Orange/.test(x.level)),
  quakes: (min = 5) => fromLayer('quakes', 'USGS', x => x.mag >= min),
  // one entry for each notice, whichever and however many countries it names
  who: async () => {
    const notices = await outbreakNotices(),
      l = notices.map(x => ({
        id: x.id,
        title: x.title,
        at: x.at,
        cc: x.places.map(c => c.n),
        // a notice about a whole region has no single place, even if its summary names countries
        lat: x.told && x.places[0]?.y,
        lon: x.told && x.places[0]?.x,
        source: 'WHO',
        kind: 'Outbreak',
        text: x.text,
        links: [['Read the notice', x.url]],
      }));
    return Object.assign(l, { old: notices.old.aged });
  },
  news: () => news(['world']),
  money: async () => [...(await news(['money'])), ...(await news(['world'], x => MONEY.test(x.t)))],
  aid: () => news(['aid']),
  cyber: () => news(['cyber']),
  // the ones in most articles. rest: the others, so that nobody takes these for all
  gdelt: async () => {
    const l = await fromLayer('gdelt', 'GDELT');
    return Object.assign(l.slice(0, MOST), { old: l.old, rest: l.slice(MOST) });
  },
  ransom: async () =>
    (await snap('ransomware')).data.map(([who, gang, cc, trade, at, site, guess]) => ({
      id: gang + who,
      title: `${who} named by ${gang}`,
      at,
      source: 'ransomware.live',
      kind: 'Ransomware',
      cc: cc ? [cc] : [],
      // what it names, for going on to look it up. Some gangs hide the name behind stars or give a number or only the website
      names: [
        !/[*#…]|\.\.|^\d+$|^[^\s/]+\.[a-z]{2,}$/i.test(who) && ['org', who],
        site && /^[^\s/*]+\.[^\s/*]+$/.test(site) && ['domain', site],
      ].filter(Boolean),
      text: [
        trade && `${trade}.`,
        site && site !== who.toLowerCase() && `Website ${site}.`,
        guess === 'domain' && 'Its country is only read off that address.',
        'The gang’s own claim, not confirmed by the victim.',
      ]
        .filter(Boolean)
        .join(' '),
      links: [['ransomware.live', 'https://www.ransomware.live/']],
    })),
  ooni: async () =>
    (await snap('ooni')).data.map(r => ({
      id: r.id,
      title: r.t,
      at: r.s,
      source: 'OONI',
      kind: 'Censorship',
      cc: r.cc || [],
      tags: r.tags || [],
      text: r.d || '',
      links: [['Report', 'https://explorer.ooni.org/findings/' + (r.slug || r.id)]],
    })),
  outages: async () => {
    const { rows, until } = await outageDrops(7);
    return cuts(rows, until);
  },
  // those to come and those that have flown. flown: false when the second list did not answer, the time of an older copy when there is
  // only that, so that nobody reads "none" into it
  launches: async () => {
    const [next, past] = await Promise.allSettled([fromLayer('launches', 'Launch Library'), flown()]);
    if (next.reason) throw next.reason;
    const done = past.value || [],
      had = new Set(done.map(x => x.id));
    return Object.assign(
      // one that has just flown stands on both lists for a day
      [...next.value.filter(x => !had.has(x.id)), ...done].map(x => ({
        ...x,
        tags: [x.run, x.status, site(x)].filter(Boolean),
      })),
      { old: next.value.old, flown: past.reason ? false : past.value.old || true },
    );
  },
  volcanoes: async () => {
    const s = await snap('volcanoes');
    return s.data.map(v => ({
      id: v.n,
      week: v.w, // a new week is a new report, so it counts as new even when the volcano was on the list before
      status: v.s,
      title: `${v.n}, ${v.c}${v.s ? ': ' + v.s.toLowerCase() : ''}`,
      at: Date.parse((v.w || '').split('-').pop().trim() + ' UTC') || s.updated,
      source: 'Smithsonian',
      lat: v.lat,
      lon: v.lon,
      text: v.d,
      kind: 'Volcano',
      links: [['Report', v.u]],
    }));
  },
};
/* What to call each list when it did not load. */
const NAMES = {
  gdacs: 'disaster alerts (GDACS)',
  quakes: 'earthquakes (USGS)',
  who: 'outbreak notices (WHO)',
  news: 'world news',
  money: 'economic news',
  aid: 'aid news',
  cyber: 'cyber news',
  gdelt: 'news events (GDELT)',
  ransom: 'ransomware claims',
  ooni: 'censorship reports (OONI)',
  outages: 'internet outages (IODA)',
  volcanoes: 'volcanoes (Smithsonian)',
};
const MIX = {
  world: ['gdacs', 'quakes', 'news'],
  surveillance: ['cyber'],
  internet: ['outages', 'ransom', 'ooni', 'cyber'],
  earth: ['quakes', 'gdacs', 'volcanoes'],
  economy: ['money'],
  environment: ['gdacs', 'quakes'],
  government: ['gdelt', 'news'],
  humanitarian: ['who', 'aid', 'gdacs'],
};
/** Whether a section of the map has such a list. Crime has none: headlines name people, and its emergency calls stand on its own board. */
export const hasFeed = module => !!MIX[module];
/**
 * The order of the list: newest first, but never more than two lines of one source among eight that follow each other, so that nobody's
 * headlines fill the first screen. Before all of them stand the strongest quake of the last two days and, of the disasters with a red
 * or orange alert, the one that began last, each with a word on why. l: newest first.
 */
export function mixed(l, now = Date.now()) {
  const time = x => +toDate(x.at) || 0,
    quake = l.filter(x => x.mag && now - time(x) < 2 * 864e5).reduce((a, x) => (a && a.mag >= x.mag ? a : x), null),
    begun = x => +toDate(x.from ?? x.at) || 0, // a drought of last year gets a new date every week
    alert = l.filter(x => /Red|Orange/.test(x.level)).reduce((a, x) => (a && begun(a) >= begun(x) ? a : x), null),
    top = [
      quake && { ...quake, why: 'Strongest quake of the last 2 days' },
      alert && { ...alert, why: 'Latest disaster with a strong alert' },
    ].filter(Boolean),
    rest = l.filter(x => x !== quake && x !== alert),
    out = [...top];
  while (rest.length && out.length < 100) {
    const last = out.slice(-7),
      i = rest.findIndex(x => last.filter(y => y.source === x.source).length < 2);
    out.push(...rest.splice(Math.max(0, i), 1));
  }
  return out;
}
const DAYS = 45; // older than this is not "now": censorship reports, for one, can be a year old
/** What happens now for one view, the names of the lists that did not load, and of those that are older answers from this device. */
export async function feed(module) {
  const ids = MIX[module],
    parts = await Promise.allSettled(ids.map(k => FEEDS[k]())),
    failed = ids.filter((_, i) => parts[i].reason).map(k => NAMES[k]),
    old = ids.flatMap((k, i) => (parts[i].value?.old ? `${NAMES[k]}, ${ago(parts[i].value.old)}` : []));
  if (failed.length === ids.length) throw new Error(`None of the sources answered: ${failed.join(', ')}.`);
  const time = x => +toDate(x.at) || 0,
    newest = (a, b) => time(b) - time(a),
    since = Date.now() - DAYS * 864e5;
  return {
    items: mixed(
      parts
        .flatMap(p => p.value || [])
        .filter(x => time(x) > since)
        .sort(newest),
    ),
    failed,
    old,
  };
}
