// The news feeds and how one item is read. Only headline, first lines and link are kept; the story stays with its publisher.
import { cut, items, plain, tag } from './helpers.mjs';

/** name: [address, kind]. The kind says which list of the page shows it: world, aid, cyber or money. */
export const FEEDS = {
  'Sky News': ['https://feeds.skynews.com/feeds/rss/world.xml', 'world'],
  'Al Jazeera': ['https://www.aljazeera.com/xml/rss/all.xml', 'world'],
  CBC: ['https://www.cbc.ca/webfeed/rss/rss-world', 'world'],
  'NBC News': ['https://feeds.nbcnews.com/nbcnews/public/world', 'world'],
  'ABC Australia': ['https://www.abc.net.au/news/feed/51120/rss.xml', 'world'],
  euronews: ['https://www.euronews.com/rss?level=theme&name=news', 'world'],
  'France 24': ['https://www.france24.com/en/rss', 'world'],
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
// Parts of the news sites that have nothing to do with the world's affairs
const ELSEWHERE =
  /\/(sports?|olympics|entertainment|culture|lifestyle|life|travel|food|style|arts|music|movies|tv-shows|celebrity|green\/recipes)\//i;
const link = i => {
  const href = (i.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)/) || [])[1];
  return (tag(i, 'link') || plain(href) || '').replace(/^(https?:\/\/[^/]+)\/\/+/, '$1/');
};
/** One feed to items { s: source, k: kind, t: title, d: first lines, u: address, at }. */
export function newsItems(xml, name, kind, now = Date.now()) {
  return items(xml)
    .slice(0, 30)
    .map(i => {
      const at = new Date(tag(i, 'pubDate') || tag(i, 'published') || tag(i, 'dc:date') || tag(i, 'updated'));
      return { s: name, k: kind, t: tag(i, 'title'), d: cut(tag(i, 'description') || tag(i, 'summary'), 260), u: link(i), at };
    })
    .filter(x => x.t && !isNaN(x.at) && x.at <= now + 36e5 && /^https?:/.test(x.u) && !ELSEWHERE.test(x.u))
    .map(x => ({ ...x, at: x.at.toISOString() }));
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
