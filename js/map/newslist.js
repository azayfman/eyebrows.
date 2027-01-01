// The panel "News and alerts" beside the map.
import { h, set, panel, btn, ago, link, spinner, when, whileShown } from '../core/dom.js';
import { imperial } from '../core/units.js';
import { feed } from './feed.js';

/** S: the map view. P: its parts, see map.js. */
export function newsList(S, P) {
  const { map, el } = S;
  const feedB = h('div'),
    feedP = panel('News and alerts', feedB, { id: 'feed', cls: 'grow2' });
  let feedFor, feedKey, news;
  const units = () => (imperial() ? 'miles' : 'km'),
    newsItem = x => ({ zoomTo: 0, ...x, news: units(), facts: x.facts?.[0]?.[0] === 'When' ? x.facts : [['When', when(x.at)], ...(x.facts || [])] }); // prettier-ignore
  function paintFeed() {
    const { items, failed, old } = news;
    const sel = S.sel?.news && items.find(x => x.at === S.sel.at && x.lat === S.sel.lat && x.lon === S.sel.lon);
    if (sel && S.sel.news !== units()) P.card.select(newsItem(sel), S.at, { quiet: true });
    const l = items.slice(0, 60),
      k = l.map(x => x.title).join() + failed + old,
      line = x => [
        h('span', { class: 't' }, x.title),
        h('span', { class: 's' }, [x.why, x.source, x.said || ago(x.at)].filter(Boolean).join(', ')),
      ];
    // a list somebody is walking through with the keyboard stays as it is until it has really changed
    if (k === feedKey && feedB.contains(document.activeElement)) return;
    feedKey = k;
    set(
      feedB,
      failed.length > 0 && h('p', { class: 'fine err' }, `Did not load, so missing from this list: ${failed.join(', ')}.`),
      old.length > 0 &&
        h('p', { class: 'fine err' }, `No answer now, so an older one from this device is shown: ${old.join('; ')}.`),
      l.length
        ? h(
            'ul',
            { class: 'list' },
            l.map(x =>
              h(
                'li',
                x.lat != null
                  ? h(
                      'button',
                      {
                        type: 'button',
                        class: 'item',
                        onclick: () => {
                          P.bar.leap();
                          P.card.select(newsItem(x), [x.lon, x.lat]);
                          P.travel.fly([x.lon, x.lat], Math.max(map.getZoom(), 4.5));
                        },
                      },
                      line(x),
                    )
                  : link(line(x), x.links?.[0]?.[1], { class: 'item' }),
              ),
            ),
          )
        : h('p', { class: 'note' }, 'Nothing new.'),
    );
  }
  async function showFeed() {
    const id = S.module;
    if (feedFor !== id) {
      feedFor = id;
      feedKey = news = null;
      set(feedB, spinner());
    }
    try {
      const got = await feed(id);
      if (S.module !== id) return;
      news = got;
      paintFeed();
    } catch (e) {
      if (S.module !== id) return;
      feedKey = news = null;
      set(feedB, h('p', { class: 'err' }, e.message), btn('Try again', showFeed, 'sm'));
    }
  }
  whileShown(el, 3e5, () => feedP.hidden || showFeed());

  return {
    panel: feedP,
    show: showFeed,
    /** The reader has chosen other units. */
    units() {
      if (!news) return;
      news.items = news.items.map(x => ({ ...x, ...x.anew?.() }));
      paintFeed();
    },
  };
}
