import { hasRelay } from '../core/net.js';
import { num, day } from '../core/dom.js';
import { Q, tools, mentions, plain, stopped, short } from './ask.js';
import { siteOf, words } from './kinds.js';
// Accounts, public posts, news and web pages about a name.
const site = address => {
  const s = siteOf(address);
  return s && [...s, 'links to'];
};
/* accounts with the same username */
export const SITES = [
  [
    'GitHub',
    async (u, j) => {
      const r = await j('GitHub', 'https://api.github.com/users/' + Q(u));
      return {
        url: r.html_url,
        facts: {
          Name: r.name,
          About: r.bio,
          Company: r.company,
          Place: r.location,
          Since: day(r.created_at),
          Followers: num(r.followers),
          Projects: r.public_repos,
        },
        extra: [r.blog && site(r.blog), r.twitter_username && ['account', 'X: ' + r.twitter_username, 'names account']],
      };
    },
  ],
  [
    'GitLab',
    async (u, j) => {
      const [r] = await j('GitLab', 'https://gitlab.com/api/v4/users?username=' + Q(u));
      return r && { url: r.web_url, facts: { Name: r.name } };
    },
  ],
  [
    'Hacker News',
    async (u, j) => {
      const r = await j('Hacker News', 'https://hacker-news.firebaseio.com/v0/user/' + Q(u) + '.json');
      return (
        r && {
          url: 'https://news.ycombinator.com/user?id=' + Q(u),
          facts: { Since: day(r.created * 1e3), Karma: num(r.karma), About: short(r.about?.replace(/<[^>]+>/g, ' '), 240) },
        }
      );
    },
  ],
  [
    'Bluesky',
    async (u, j) => {
      const r = await j(
        'Bluesky',
        'https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=' + Q(u.includes('.') ? u : u + '.bsky.social'),
      );
      return {
        url: 'https://bsky.app/profile/' + r.handle,
        facts: {
          Name: r.displayName,
          About: short(r.description, 240),
          Followers: num(r.followersCount),
          Posts: num(r.postsCount),
          Since: day(r.createdAt),
        },
      };
    },
  ],
  [
    'Mastodon',
    async (u, j) => {
      const r = await j('Mastodon', 'https://mastodon.social/api/v1/accounts/lookup?acct=' + Q(u));
      return {
        url: r.url,
        facts: {
          Name: r.display_name,
          Followers: num(r.followers_count),
          Posts: num(r.statuses_count),
          Since: day(r.created_at),
        },
      };
    },
  ],
  [
    'DEV',
    async (u, j) => {
      const r = await j('DEV', 'https://dev.to/api/users/by_username?url=' + Q(u));
      return {
        url: 'https://dev.to/' + r.username,
        facts: { Name: r.name, About: r.summary, Place: r.location, Since: r.joined_at },
        extra: [
          r.github_username && ['account', 'GitHub: ' + r.github_username, 'names account'],
          r.website_url && site(r.website_url),
        ],
      };
    },
  ],
  [
    'Lichess',
    async (u, j) => {
      const r = await j('Lichess', 'https://lichess.org/api/user/' + Q(u));
      return (
        !r.disabled && {
          url: 'https://lichess.org/@/' + r.username,
          facts: {
            Name: r.profile?.realName,
            Place: r.profile?.location,
            Since: day(r.createdAt),
            'Last seen': day(r.seenAt),
            Games: num(r.count?.all),
          },
        }
      );
    },
  ],
  [
    'Chess.com',
    async (u, j) => {
      const r = await j('Chess.com', 'https://api.chess.com/pub/player/' + Q(u.toLowerCase()));
      return {
        url: r.url,
        facts: {
          Name: r.name,
          Country: r.country?.split('/').pop(),
          Since: day(r.joined * 1e3),
          'Last seen': day(r.last_online * 1e3),
        },
      };
    },
  ],
  [
    'Keybase',
    async (u, j) => {
      const r = await j(
          'Keybase',
          'https://keybase.io/_/api/1.0/user/lookup.json?usernames=' + Q(u) + '&fields=basics,profile,proofs_summary',
        ),
        t = r.them?.[0];
      return (
        t && {
          url: 'https://keybase.io/' + Q(u),
          facts: { Name: t.profile?.full_name, Place: t.profile?.location, Since: day(t.basics?.ctime * 1e3) },
          extra: (t.proofs_summary?.all || [])
            .slice(0, 8)
            .map(p =>
              /web|dns/.test(p.proof_type)
                ? ['domain', p.nametag, 'proved to own', 3]
                : [
                    'account',
                    `${{ twitter: 'X', github: 'GitHub', reddit: 'Reddit', hackernews: 'Hacker News' }[p.proof_type] || p.proof_type}: ${p.nametag}`,
                    'proved to own',
                    3,
                  ],
            ),
        }
      );
    },
  ],
  [
    'Lemmy',
    async (u, j) => {
      const r = (await j('Lemmy', 'https://lemmy.world/api/v3/user?username=' + Q(u))).person_view;
      return {
        url: r.person.actor_id,
        facts: {
          Name: r.person.display_name,
          Posts: r.counts.post_count,
          Comments: r.counts.comment_count,
          Since: day(r.person.published),
        },
      };
    },
  ],
  [
    'Codeberg',
    async (u, j) => {
      const r = await j('Codeberg', 'https://codeberg.org/api/v1/users/' + Q(u));
      return { url: r.html_url, facts: { Name: r.full_name, Since: day(r.created) } };
    },
  ],
  [
    'Wikipedia',
    async (u, j) => {
      const [r] = (
        await j(
          'Wikipedia',
          'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&list=users&usprop=editcount|registration&ususers=' +
            Q(u),
        )
      ).query.users;
      return (
        r?.userid && {
          url: 'https://en.wikipedia.org/wiki/User:' + Q(u),
          facts: { Edits: num(r.editcount), Since: day(r.registration) },
        }
      );
    },
  ],
  [
    'Stack Overflow',
    async (u, j) => {
      const r = (
        await j('Stack Exchange', 'https://api.stackexchange.com/2.3/users?site=stackoverflow&pagesize=5&inname=' + Q(u))
      ).items.find(x => x.display_name.toLowerCase() === u.toLowerCase());
      return r && { url: r.link, facts: { Reputation: num(r.reputation), Place: r.location, Since: day(r.creation_date * 1e3) } };
    },
  ],
];
/** Asks every site whether it has this username. */
export async function sweep(u, t = tools()) {
  const items = [];
  let n = 0;
  await Promise.all(
    SITES.map(async ([name, f]) => {
      try {
        const r = await f(u, t.ask);
        if (r)
          items.push({
            kind: 'account',
            label: `${name}: ${u}`,
            rel: 'same username on',
            c: 1,
            by: name,
            url: r.url,
            facts: { Site: name, ...r.facts },
            extra: r.extra?.filter(Boolean),
          });
      } catch (e) {
        if (stopped(e)) throw e;
        if (e.status !== 404 && e.status !== 400) t.fail(name, e); // 400: a name this site does not allow
      }
      t.step?.(++n / SITES.length);
    }),
  );
  const asked = SITES.length - t.failed.length;
  return {
    items,
    note: `${items.length} of the ${asked} sites that answered have this username. The same name can belong to different people.`,
  };
}
const needText = q => {
  if (!/[\p{L}\p{N}]/u.test(q)) throw new Error('Type at least one letter or digit to search for.');
};
/** Where posts are searched: [site, address for q (null when it cannot be asked), answer => posts]. */
const POSTS = [
  [
    'Bluesky',
    q => 'https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?limit=60&sort=latest&q=' + Q(q),
    r =>
      (r.posts || []).map(p => ({
        at: p.record.createdAt,
        who: p.author.handle,
        text: p.record.text || '',
        likes: p.likeCount,
        url: `https://bsky.app/profile/${p.author.handle}/post/${p.uri.split('/').pop()}`,
      })),
  ],
  [
    'Mastodon',
    q => {
      const tag = q.replace(/[^\p{L}\p{N}_]/gu, '');
      return tag && 'https://mastodon.social/api/v1/timelines/tag/' + Q(tag) + '?limit=40';
    },
    r =>
      r.map(p => ({
        at: p.created_at,
        who: p.account.acct,
        text: plain(p.content),
        likes: p.favourites_count,
        url: p.url || p.uri,
      })),
  ],
  [
    'Hacker News',
    q => 'https://hn.algolia.com/api/v1/search_by_date?hitsPerPage=50&query=' + Q('"' + q + '"'),
    r =>
      (r.hits || []).map(p => ({
        at: p.created_at,
        who: p.author,
        text: p.title || plain(p.comment_text),
        likes: p.points,
        url: 'https://news.ycombinator.com/item?id=' + p.objectID,
      })),
  ],
  [
    'Lemmy',
    q => 'https://lemmy.world/api/v3/search?type_=Posts&sort=New&limit=30&q=' + Q(q),
    r =>
      (r.posts || []).map(p => ({
        at: p.post.published,
        who: p.creator.name,
        text: p.post.name,
        likes: p.counts.score,
        url: p.post.ap_id,
      })),
  ],
];
/**
 * Newest public posts: [{ at, who, text, url, site, likes }], with failed: [{ site, error }] on the list.
 * part(posts so far, names of the sites still to answer) is called after every answer but the last.
 */
export async function posts(q, { signal, fresh, part } = {}) {
  needText(q);
  const t = tools({ signal, fresh }),
    asked = POSTS.map(([site, at, read]) => ({ site, url: at(q), read })).filter(x => x.url),
    waiting = new Set(asked.map(x => x.site)),
    got = [],
    now = () =>
      Object.assign(
        [...got].sort((x, y) => new Date(y.at) - new Date(x.at)),
        { failed: [...t.failed] },
      );
  await Promise.all(
    asked.map(async ({ site, url, read }) => {
      const l = await t.soft(site, t.ask(site, url).then(read), []);
      got.push(...l.map(x => ({ site, ...x })));
      waiting.delete(site);
      if (waiting.size && l.length) part?.(now(), [...waiting]);
    }),
  );
  if (t.failed.length === asked.length)
    throw Object.assign(new Error(`None of the sites answered. ${t.failed.map(f => `${f.site}: ${f.error}`).join('. ')}`), {
      failed: t.failed,
    });
  return now();
}
/** Articles that name something: [{ t, src, at, url, text, cc }], with failed: [{ site, error }] and updated on the list. */
export async function newsAbout(q, { signal, fresh } = {}) {
  needText(q);
  const t = tools({ signal, fresh }),
    has = mentions(q),
    s = await t.soft("This site's news feeds", t.copy('news')),
    out = (s?.data || []).filter(x => has(x.t + ' ' + x.d)).map(x => ({ t: x.t, src: x.s, at: x.at, url: x.u, text: x.d }));
  if (hasRelay()) {
    const g = await t.soft(
      'GDELT news search',
      t.ask(
        'GDELT news search',
        'https://api.gdeltproject.org/api/v2/doc/doc?mode=artlist&format=json&maxrecords=75&timespan=3months&sort=datedesc&query=' +
          Q('"' + q.replace(/"/g, ' ') + '" sourcelang:english'),
        { via: 'relay', ttl: 9e5 },
      ),
    );
    for (const a of g?.articles || [])
      if (!out.some(x => x.url === a.url))
        out.push({
          t: a.title,
          src: a.domain,
          at: a.seendate.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d).*/, '$1-$2-$3T$4:$5Z'),
          url: a.url,
          cc: a.sourcecountry,
        });
  }
  if (t.failed.length > (hasRelay() ? 1 : 0))
    throw Object.assign(new Error(t.failed.map(f => `${f.site}: ${f.error}`).join('. ')), { failed: t.failed });
  out.sort((a, b) => new Date(b.at) - new Date(a.at));
  out.failed = t.failed;
  out.updated = s?.updated;
  return out;
}
/** Pages from a small independent web index. The big search engines do not let a page like this one read their answers. */
export async function webSearch(q, t = tools()) {
  needText(q);
  const r = await t.ask('Mwmbl', 'https://api.mwmbl.org/api/v1/search/?s=' + Q(q)),
    has = mentions(q),
    text = l => (l || []).map(x => x.value).join('');
  return (Array.isArray(r) ? r : r.results || [])
    .map(x => ({ url: x.url, title: text(x.title), text: text(x.extract) }))
    .filter(x => /^https?:/.test(x.url))
    .map(x => ({ ...x, named: has(x.title + ' ' + x.text) || words(x.url).includes(words(q)) }))
    .sort((a, b) => b.named - a.named);
}
