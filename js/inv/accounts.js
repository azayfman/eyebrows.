import { hasRelay } from '../core/net.js';
import { num, day } from '../core/dom.js';
import { Q, tools, mentions, plain, stopped, short } from './ask.js';
import { siteOf, words } from './kinds.js';
// Accounts, public posts, news and web pages about a name.
const site = address => {
  const s = siteOf(address);
  return s && [...s, 'links to'];
};
/* Accounts with the same username. Each site: [name, (username, ask) => the account, a list of them, or nothing]. An account can bring
   user: its name there, when that is not just the same. */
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
      const API = 'https://public.api.bsky.app/xrpc/app.bsky.actor.',
        like = s => s?.toLowerCase().replace(/^@/, '') === u.toLowerCase(),
        show = r => ({
          user: r.handle,
          url: 'https://bsky.app/profile/' + r.handle,
          facts: {
            Name: r.displayName,
            About: short(r.description, 240),
            Followers: r.followersCount == null ? '' : num(r.followersCount),
            Posts: r.postsCount == null ? '' : num(r.postsCount),
            Since: day(r.createdAt),
          },
        }),
        // organisations and journalists often use their own website as their name there: nasa.gov, not nasa.bsky.social
        [one, l] = await Promise.allSettled([
          j('Bluesky', `${API}getProfile?actor=${Q(u.includes('.') ? u : u + '.bsky.social')}`),
          j('Bluesky', `${API}searchActors?limit=50&q=${Q(u)}`),
        ]),
        got = one.status === 'fulfilled' ? [one.value] : [],
        more = l.status === 'fulfilled' ? l.value.actors || [] : [];
      for (const r of more)
        if ((like(r.handle) || like(r.handle.split('.')[0])) && !got.some(x => x.handle === r.handle)) got.push(r);
      if (!got.length && l.status === 'rejected') throw l.reason;
      return got.slice(0, 6).map(show);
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
        facts: { Name: r.name, About: r.summary, Place: r.location, Since: day(r.joined_at) },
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
  [
    'Hugging Face',
    async (u, j) => {
      const r = await j('Hugging Face', `https://huggingface.co/api/users/${Q(u)}/overview`);
      return (
        r.user && {
          url: 'https://huggingface.co/' + Q(r.user),
          facts: { Name: r.fullname, About: short(r.details, 240), Followers: num(r.numFollowers), Since: day(r.createdAt) },
        }
      );
    },
  ],
  [
    'Gravatar',
    async (u, j) => {
      const r = await j('Gravatar', 'https://api.gravatar.com/v3/profiles/' + Q(u.toLowerCase()));
      return {
        url: r.profile_url,
        facts: {
          Name: r.display_name,
          About: short(r.description, 240),
          Place: r.location,
          Company: r.company,
          Work: r.job_title,
        },
        extra: (r.verified_accounts || [])
          .filter(x => !x.is_hidden && /^https?:/.test(x.url))
          .slice(0, 8)
          .map(x => ['url', x.url, 'proved to own', 3]),
      };
    },
  ],
  [
    'Bitbucket',
    async (u, j) => {
      const r = await j('Bitbucket', 'https://api.bitbucket.org/2.0/workspaces/' + Q(u.toLowerCase()));
      return { url: r.links?.html?.href, facts: { Name: r.name, Since: day(r.created_on) } };
    },
  ],
  [
    'crates.io',
    async (u, j) => {
      const r = (await j('crates.io', 'https://crates.io/api/v1/users/' + Q(u))).user;
      return { url: 'https://crates.io/users/' + Q(r.login), facts: { Name: r.name, Since: day(r.created_at) } };
    },
  ],
  [
    'Codeforces',
    async (u, j) => {
      const r = (await j('Codeforces', 'https://codeforces.com/api/user.info?handles=' + Q(u))).result[0];
      return {
        url: 'https://codeforces.com/profile/' + Q(r.handle),
        facts: {
          Name: [r.firstName, r.lastName].filter(Boolean).join(' '),
          Place: [r.city, r.country].filter(Boolean).join(', '),
          Company: r.organization,
          Since: day(r.registrationTimeSeconds * 1e3),
          'Last seen': day(r.lastOnlineTimeSeconds * 1e3),
        },
      };
    },
  ],
  [
    'Mixcloud',
    async (u, j) => {
      const r = await j('Mixcloud', `https://api.mixcloud.com/${Q(u)}/`);
      return (
        !r.error && {
          url: r.url,
          facts: {
            Name: r.name,
            About: short(r.biog, 240),
            Place: [r.city, r.country].filter(Boolean).join(', '),
            Followers: num(r.follower_count),
            Since: day(r.created_time),
          },
        }
      );
    },
  ],
  [
    'Speedrun.com',
    async (u, j) => {
      const r = (await j('Speedrun.com', 'https://www.speedrun.com/api/v1/users?lookup=' + Q(u))).data.find(
        x => x.names.international.toLowerCase() === u.toLowerCase(),
      );
      return (
        r && {
          url: r.weblink,
          facts: { Country: r.location?.country?.names.international, Since: day(r.signup) },
          extra: [r.twitch, r.youtube, r.twitter].filter(x => x?.uri).map(x => ['url', x.uri, 'names account']),
        }
      );
    },
  ],
  [
    'iNaturalist',
    async (u, j) => {
      const r = (await j('iNaturalist', 'https://api.inaturalist.org/v1/users/autocomplete?per_page=5&q=' + Q(u))).results.find(
        x => x.login.toLowerCase() === u.toLowerCase() && !x.spam && !x.suspended,
      );
      return (
        r && {
          url: 'https://www.inaturalist.org/people/' + Q(r.login),
          facts: { Name: r.name, Observations: num(r.observations_count), Since: day(r.created_at) },
        }
      );
    },
  ],
];
/** Sites that give an app like this one no answer, with the address an account has there. The reader looks, and ticks what was seen. */
export const BYHAND = [
  ['X', u => `https://x.com/${u}`],
  ['Instagram', u => `https://www.instagram.com/${u}/`],
  ['Facebook', u => `https://www.facebook.com/${u}`],
  ['YouTube', u => `https://www.youtube.com/@${u}`],
  ['TikTok', u => `https://www.tiktok.com/@${u}`],
  ['Reddit', u => `https://www.reddit.com/user/${u}`],
  ['Telegram', u => `https://t.me/${u}`],
  ['Threads', u => `https://www.threads.com/@${u}`],
  ['Twitch', u => `https://www.twitch.tv/${u}`],
  ['Steam', u => `https://steamcommunity.com/id/${u}`],
  ['Pinterest', u => `https://www.pinterest.com/${u}/`],
  ['Medium', u => `https://medium.com/@${u}`],
  ['SoundCloud', u => `https://soundcloud.com/${u}`],
  ['Patreon', u => `https://www.patreon.com/${u}`],
  ['VK', u => `https://vk.com/${u}`],
].map(([name, at]) => [name, u => at(Q(u))]);
/** An account of this name on a site, as an item of a case. */
export const account = (site, u, more) => ({
  kind: 'account',
  label: `${site}: ${u}`,
  rel: 'same username on',
  c: 1, // the same name can belong to somebody else
  by: site,
  ...more,
  facts: { Site: site, ...more?.facts },
});
/** Asks every site whether it has this username. */
export async function sweep(u, t = tools()) {
  const items = [];
  let n = 0;
  await Promise.all(
    SITES.map(async ([name, f]) => {
      try {
        const l = [await f(u, t.ask)].flat().filter(Boolean);
        for (const { user = u, url, facts, extra } of l)
          items.push(account(name, user, { url, facts, extra: extra?.filter(Boolean) }));
        if (l.length && n < SITES.length - 1) t.part?.({ items: [...items] }); // what is found is shown at once
      } catch (e) {
        if (stopped(e)) throw e;
        if (e.status !== 404 && e.status !== 400) t.fail(name, e); // 400: a name this site does not allow
      }
      t.step?.(++n / SITES.length);
    }),
  );
  const asked = SITES.length - t.failed.length,
    on = new Set(items.map(i => i.by)).size;
  return {
    items,
    note: `${on} of the ${asked} sites that answered have this username. The same name can belong to different people.`,
  };
}
const needText = q => {
  if (!/[\p{L}\p{N}]/u.test(q)) throw new Error('Type at least one letter or digit to search for.');
};
/** Where posts are searched: [site, address for q (null when it cannot be asked), answer => posts]. */
const BSKY = 'https://api.bsky.app/xrpc/app.bsky.feed.searchPosts',
  HN = 'https://hn.algolia.com/api/v1/',
  TOOT = 'https://mastodon.social/api/v1/',
  iso = ms => new Date(ms).toISOString(),
  secs = ms => Math.floor(ms / 1000),
  query = o =>
    Object.entries(o)
      .filter(x => x[1] != null && x[1] !== '')
      .map(([k, v]) => `${k}=${Q(v)}`)
      .join('&');
/** The hashtag that a text is looked up as on Mastodon, which has no search by word for people without an account. */
export const hashtag = q => q.replace(/[^\p{L}\p{N}_]/gu, '');
/* the numbers of Mastodon begin with the time in milliseconds */
const tootAt = ms => String(BigInt(Math.max(0, Math.floor(ms))) << 16n);
/* the languages that can be chosen, with the number that Lemmy has for each */
export const TONGUES = {
  en: 37, de: 32, fr: 47, es: 39, pt: 130, it: 72, nl: 115, pl: 128, uk: 170, ru: 135, tr: 164,
  ar: 8, he: 56, fa: 42, hi: 57, ja: 74, ko: 84, zh: 182, sv: 153, no: 117, da: 31, fi: 44,
}; // prettier-ignore
/* the lists of the most liked that Lemmy has */
const best = since => {
  const days = since ? (Date.now() - since) / 864e5 : Infinity;
  return ([[1.1, 'TopDay'], [7.1, 'TopWeek'], [31, 'TopMonth'], [366, 'TopYear']].find(x => days <= x[0]) || [0, 'TopAll'])[1]; // prettier-ignore
};
const tongue = n => Object.keys(TONGUES).find(k => TONGUES[k] === n);
/*
 * Each site: [name, url(q, o, next), read(answer, next, o) -> { rows, next }].
 * o: since and until in milliseconds, lang, best (the most liked first). next: where the page after this one begins; none at the end.
 */
/* The addresses that a post names, apart from the one it shows with a picture. On Bluesky the text often has them cut short. */
const named = {
  bluesky: r => (r.facets || []).flatMap(f => (f.features || []).map(x => x.uri)).filter(Boolean),
  // names and hashtags are links too, but they point to people and lists
  html: t =>
    [...String(t || '').matchAll(/<a\b([^>]*)>/g)]
      .filter(([, a]) => !/\b(?:mention|hashtag|tag)\b/.test(a))
      .map(([, a]) => /\bhref="([^"]+)"/.exec(a)?.[1].replaceAll('&amp;', '&').replaceAll('&#x2F;', '/'))
      .filter(Boolean),
};
const POSTS = [
  [
    'Bluesky',
    (q, o, next) =>
      `${BSKY}?${query({ limit: 100, sort: o.best ? 'top' : 'latest', q, lang: o.lang, since: o.since && iso(o.since), until: next || (o.until && iso(o.until)) })}`,
    (r, next, o) => ({
      rows: (r.posts || []).map(p => ({
        at: p.record.createdAt,
        who: p.author.handle,
        text: p.record.text || '',
        likes: p.likeCount,
        link: p.record.embed?.external?.uri || p.record.embed?.media?.external?.uri,
        links: named.bluesky(p.record),
        lang: p.record.langs?.map(x => x.slice(0, 2)),
        url: `https://bsky.app/profile/${p.author.handle}/post/${p.uri.split('/').pop()}`,
      })),
      // the page after the first is for people with an account only, so the next one is what was written before this one
      next: !o.best && r.posts?.length > 90 && iso(Math.min(...r.posts.map(p => +new Date(p.record.createdAt) || Infinity))),
    }),
  ],
  [
    'Mastodon',
    (q, o, next) => {
      const tag = hashtag(q);
      return (
        tag &&
        `${TOOT}timelines/tag/${Q(tag)}?${query({ limit: 40, max_id: next || (o.until && tootAt(o.until)), since_id: o.since && tootAt(o.since) })}`
      );
    },
    r => ({
      rows: r.map(p => ({
        at: p.created_at,
        who: p.account.acct,
        text: plain(p.content),
        likes: p.favourites_count,
        link: p.card?.url,
        links: named.html(p.content),
        lang: p.language && [p.language.slice(0, 2)],
        url: p.url || p.uri,
      })),
      next: r.length >= 40 && r.at(-1).id,
    }),
  ],
  [
    'Hacker News',
    (q, o, next) =>
      `${HN}${o.best ? 'search' : 'search_by_date'}?${query({
        hitsPerPage: 50,
        query: `"${q}"`,
        page: next,
        numericFilters: [o.since && `created_at_i>=${secs(o.since)}`, o.until && `created_at_i<${secs(o.until)}`]
          .filter(Boolean)
          .join(),
      })}`,
    r => ({
      rows: (r.hits || []).map(p => ({
        at: p.created_at,
        who: p.author,
        text: p.title || plain(p.comment_text),
        likes: p.points,
        link: p.url,
        links: named.html(p.comment_text),
        lang: ['en'],
        url: 'https://news.ycombinator.com/item?id=' + p.objectID,
      })),
      next: (r.page || 0) + 1 < (r.nbPages || 0) && (r.page || 0) + 1,
    }),
  ],
  [
    'Lemmy',
    (q, o, next) =>
      `https://lemmy.world/api/v3/search?${query({ type_: 'Posts', sort: o.best ? best(o.since) : 'New', limit: 30, page: next, q })}`,
    (r, next) => ({
      rows: (r.posts || []).map(p => ({
        at: p.post.published,
        who: p.creator.name,
        text: p.post.name,
        likes: p.counts.score,
        link: p.post.url,
        lang: tongue(p.post.language_id) && [tongue(p.post.language_id)],
        url: p.post.ap_id,
      })),
      next: r.posts?.length >= 30 && (next || 1) + 1,
    }),
  ],
];
/**
 * Public posts, the newest first: [{ at, who, text, url, site, likes, link, links, lang }], with on the list
 *   failed: [{ site, error }],
 *   reach: [{ site, from }], how far back each site has been read: the time of its oldest post, or 0 when it has no older one,
 *   older(opts): asks every site for the next page and gives the whole list again; missing when there is nothing older.
 * o: since (milliseconds), lang (two letters), best (the sites begin with what is liked most).
 * part(posts so far, names of the sites still to answer) is called after every answer but the last.
 */
export async function posts(q, { signal, fresh, part, since, until, lang, best } = {}) {
  needText(q);
  const o = { since, until, lang, best },
    asked = POSTS.filter(x => x[1](q, o)),
    got = new Map(), // address -> post
    at = new Map(asked.map(x => [x[0], { next: undefined, from: Infinity }])),
    fits = x =>
      (!since || new Date(x.at) >= since) && (!until || new Date(x.at) < until) && (!lang || !x.lang || x.lang.includes(lang));
  async function round({ signal, fresh, part } = {}, sites = asked) {
    const t = tools({ signal, fresh }),
      waiting = new Set(sites.map(x => x[0])),
      now = () => {
        const open = [...at].filter(x => x[1].next);
        return Object.assign(
          [...got.values()].sort((x, y) => new Date(y.at) - new Date(x.at)),
          {
            failed: [...t.failed],
            reach: [...at].filter(x => x[1].read).map(([site, x]) => ({ site, from: x.next ? x.from : 0 })),
            ...(open.length && {
              older: opts =>
                round(
                  opts,
                  asked.filter(x => at.get(x[0]).next),
                ),
            }),
          },
        );
      };
    await Promise.all(
      sites.map(async ([site, url, read]) => {
        const x = at.get(site),
          r = await t.soft(
            site,
            t.ask(site, url(q, o, x.next)).then(r => read(r, x.next, o)),
            null,
          );
        waiting.delete(site);
        if (!r) return;
        x.read = true;
        const times = r.rows.map(y => +new Date(y.at)).filter(y => y);
        x.from = Math.min(x.from, ...times);
        // read past the day that was asked for: nothing older is wanted
        x.next = since && !best && x.from < since ? null : r.next || null;
        for (const y of r.rows) if (fits(y) && !got.has(y.url)) got.set(y.url, { site, ...y });
        if (waiting.size && r.rows.length) part?.(now(), [...waiting]);
      }),
    );
    if (t.failed.length === sites.length && !got.size)
      throw Object.assign(new Error(`None of the sites answered. ${t.failed.map(f => `${f.site}: ${f.error}`).join('. ')}`), {
        failed: t.failed,
      });
    return now();
  }
  return round({ signal, fresh, part });
}
const DAY = 864e5;
/** The periods that posts can be searched in, and into how many pieces of how many milliseconds each is cut to count them. */
export const PERIODS = { day: [8, DAY / 8], week: [7, DAY], month: [10, DAY * 3], year: [12, DAY * 30] };
/**
 * How many posts there were in each piece of a period, counted by the sites themselves, so that the line is not only as long as the
 * newest hundred posts: [{ site, points: [[begin, number]], over }]. Only whole pieces, in world time; over: how many pieces have more than the site counts.
 */
export async function postCounts(q, { signal, period = 'week', lang } = {}) {
  const t = tools({ signal }),
    [n, step] = PERIODS[period] || PERIODS.week,
    end = Math.floor(Date.now() / (step < DAY ? step : DAY)) * (step < DAY ? step : DAY),
    from = Array.from({ length: n }, (_, i) => end - (n - i) * step),
    each = (site, url, read) =>
      Promise.all(from.map(async a => [a, read(await t.ask(site, url(a, a + step), { ttl: 9e5 }))])).then(points => ({
        site,
        points,
      })),
    tag = hashtag(q),
    jobs = [
      each(
        'Bluesky',
        (a, b) => `${BSKY}?${query({ limit: 1, sort: 'latest', q, lang, since: iso(a), until: iso(b) })}`,
        r => r.hitsTotal,
      ).then(x => ({ ...x, over: x.points.filter(p => p[1] >= 1e4).length })),
      (!lang || lang === 'en') &&
        each(
          'Hacker News',
          (a, b) =>
            `${HN}search_by_date?${query({ hitsPerPage: 0, query: `"${q}"`, numericFilters: `created_at_i>=${secs(a)},created_at_i<${secs(b)}` })}`,
          r => r.nbHits,
        ),
      // it counts whole days of the last week, without today
      period === 'week' &&
        !lang &&
        tag &&
        t.ask('Mastodon', `${TOOT}tags/${Q(tag)}`, { ttl: 9e5 }).then(r => ({
          site: 'Mastodon',
          points: (r.history || [])
            .map(x => [x.day * 1000, Number(x.uses)])
            .filter(x => x[0] >= from[0] && x[0] < end)
            .reverse(),
        })),
    ];
  const l = await Promise.all(jobs.filter(Boolean).map(p => p.catch(() => null)));
  signal?.throwIfAborted?.();
  return l.filter(x => x?.points.length > 1 && x.points.every(p => Number.isFinite(p[1])) && x.points.some(p => p[1]));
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
    const at = a => +new Date(a.seendate.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d).*/, '$1-$2-$3T$4:$5Z'));
    if (g) {
      // all of three months, or the newest 75: from then on nothing is missing
      out.even = (g.articles || []).map(at);
      out.evenFrom = out.even.length < 75 ? Date.now() - 90 * 864e5 : Math.min(...out.even);
    }
    for (const a of g?.articles || [])
      if (!out.some(x => x.url === a.url))
        out.push({
          t: a.title,
          src: a.domain,
          at: new Date(at(a)).toISOString(),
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
