// The news feeds and how one item is read. Only headline, first lines and link are kept; the story stays with its publisher.
import { DAY, cut, items, plain, tag } from './helpers.mjs';

/** name: [address, kind]. The kind says which list of the page shows it: world, aid, cyber or money. */
export const FEEDS = {
  'Sky News': ['https://feeds.skynews.com/feeds/rss/world.xml', 'world'],
  'Al Jazeera': ['https://www.aljazeera.com/xml/rss/all.xml', 'world'],
  CBC: ['https://www.cbc.ca/webfeed/rss/rss-world', 'world'],
  'NBC News': ['https://feeds.nbcnews.com/nbcnews/public/world', 'world'],
  // its section on the world; the feed of everything it publishes is mostly about Australia
  'ABC Australia': ['https://www.abc.net.au/news/feed/104217382/rss.xml', 'world'],
  euronews: ['https://www.euronews.com/rss?level=theme&name=news', 'world'],
  'France 24': ['https://www.france24.com/en/rss', 'world'],
  // one each from Africa, Latin America and South Asia, and one written by people all over the world
  Africanews: ['https://www.africanews.com/feed/rss', 'world'],
  'Agência Brasil': ['https://agenciabrasil.ebc.com.br/en/rss/ultimasnoticias/feed.xml', 'world'],
  'The Hindu': ['https://www.thehindu.com/news/international/feeder/default.rss', 'world'],
  'Global Voices': ['https://globalvoices.org/feed/', 'world'],
  'UN News': ['https://news.un.org/feed/subscribe/en/news/all/rss.xml', 'world'],
  Bellingcat: ['https://www.bellingcat.com/feed/', 'world'],
  ReliefWeb: ['https://reliefweb.int/updates/rss.xml', 'aid'],
  'UN humanitarian news': ['https://news.un.org/feed/subscribe/en/news/topic/humanitarian-aid/feed/rss.xml', 'aid'],
  'The New Humanitarian': ['https://www.thenewhumanitarian.org/rss/all.xml', 'aid'],
  'Krebs on Security': ['https://krebsonsecurity.com/feed/', 'cyber'],
  'The Hacker News': ['https://thehackernews.com/feeds/posts/default', 'cyber'],
  'US Federal Reserve': ['https://www.federalreserve.gov/feeds/press_all.xml', 'money'],
  'European Central Bank': ['https://www.ecb.europa.eu/rss/press.html', 'money'],
  'World Trade Organization': ['https://www.wto.org/library/rss/latest_news_e.xml', 'money'],
};
// Parts of the news sites that have nothing to do with the world's affairs, by their address or by what the feed says about them
const ELSEWHERE =
    /\/(sports?|olympics|entertainment|culture|lifestyle|life|travel|food|style|arts|music|movies|tv-shows|celebrity|green\/recipes)\//i,
  HOBBY =
    /^(sports?([/ ].*)?|olympics|football|soccer|cricket|tennis|rugby|golf|entertainment|lifestyle|travel|food|music|movies|celebrit(y|ies)|puzzles?|quiz(zes)?)$/i,
  // and what is no story at all: quizzes, and the same bulletin again every few hours
  NO_STORY =
    /\b(quiz(zes)?|crossword|sudoku|horoscopes?)\b|\btest yourself\b|\b(news|headlines?) (bulletin|round-?up|wrap)\b|^in (photos|pictures)\b|\bin (photos|pictures)$|\b(photos?|pictures?) of the (day|week|month|year)\b/i;
const wanted = x => !ELSEWHERE.test(x.u) && !NO_STORY.test(x.t);
const link = i => {
  const href = (i.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)/) || [])[1];
  return (tag(i, 'link') || plain(href) || '').replace(/^(https?:\/\/[^/]+)\/\/+/, '$1/');
};
/* ReliefWeb passes on what others publish, and names them in front of the text. */
const label = (html, name) => {
  const m = new RegExp(`class=["']tag ${name}["'][^>]*>([\\s\\S]*?)</div>`).exec(html),
    t = m ? plain(m[1]) : '',
    l = t.replace(/^[^:]+: */, '');
  return !l ? undefined : /^(Sources|Countries):/.test(t) ? l.split(', ') : [l];
};
function passedOn(raw) {
  const html = raw
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
  return {
    by: label(html, 'source'),
    c: label(html, 'country'),
    d: html.replace(/<div class=["']tag [\s\S]*?<\/div>/g, '').replace(/Please refer to the attached \w+\./i, ''),
  };
}
/**
 * One feed to items { s: source, k: kind, t: title, d: first lines, u: address, at }, and for what is only passed on by: who wrote
 * it, c: the countries it is about.
 */
export function newsItems(xml, name, kind, now = Date.now()) {
  return items(xml)
    .slice(0, 60)
    .filter(i => !(i.match(/<category[^>]*>[\s\S]*?<\/category>/g) || []).some(c => HOBBY.test(tag(c, 'category'))))
    .map(i => {
      const at = new Date(tag(i, 'pubDate') || tag(i, 'published') || tag(i, 'dc:date') || tag(i, 'updated'));
      const from =
        name === 'ReliefWeb' ? passedOn((i.match(/<description[^>]*>([\s\S]*?)<\/description>/) || [])[1] || '') : null;
      return {
        s: name,
        k: kind,
        t: tag(i, 'title'),
        d: cut(from ? plain(from.d) : tag(i, 'description') || tag(i, 'summary'), 260),
        u: link(i),
        at,
        ...(from && { by: from.by, c: from.c }),
      };
    })
    .filter(x => x.t && !isNaN(x.at) && x.at <= now + 36e5 && /^https?:/.test(x.u) && wanted(x))
    .map(x => ({ ...x, at: x.at.toISOString() }));
}
/** For how long a headline is kept. The feeds themselves only hold their newest 10 to 60, often no more than a few hours. */
export const NEWS_DAYS = 7;
/** The stored headlines that are still worth keeping: at most a week old, from an outlet that is still read. */
export const stored = (rows, now = Date.now()) =>
  (rows || []).filter(x => FEEDS[x.s]?.[1] === x.k && now - Date.parse(x.at) < NEWS_DAYS * DAY && wanted(x));
/**
 * Since when the headlines of one outlet are complete, as a date. A feed that no longer reaches back to the newest stored
 * headline has left a gap, so its count starts again there. The oldest tenth of a feed does not count: some keep an old story in it.
 */
export function since(fresh, kept, before, now = Date.now()) {
  const l = fresh.map(x => x.at).sort(),
    edge = l[Math.floor(l.length / 10)],
    last = kept
      .map(x => x.at)
      .sort()
      .at(-1),
    from = before && (!edge || (last && edge <= last)) ? before : edge;
  return from && new Date(Math.max(Date.parse(from), now - NEWS_DAYS * DAY)).toISOString();
}
/** All feeds together, newest first, each story once. Of two copies the one from the special list stays, as that list is shorter. */
export function newsList(list) {
  const rank = { world: 1 },
    seen = new Set();
  const key = x => [x.u.replace(/[?#].*$/, ''), x.t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')];
  return [...list]
    .sort((a, b) => (rank[a.k] || 0) - (rank[b.k] || 0))
    .filter(x => {
      const k = key(x),
        had = k.some(y => seen.has(y));
      k.forEach(y => seen.add(y));
      return !had;
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}
