import {
  h,
  set,
  panel,
  btn,
  tabs,
  table,
  link,
  num,
  ago,
  when,
  plural,
  toast,
  debounce,
  spinner,
  regionName,
  copy,
} from '../core/dom.js';
import { tiles, bars, countBy, lineChart } from '../core/charts.js';
import { get as pref, put } from '../core/store.js';
import { health, manifest, hasRelay } from '../core/net.js';
import { countries, countryAt } from '../core/geo.js';
import { FEEDS } from '../map/feed.js';
import { ask, hasClaude, into, needKey, rich } from '../core/claude.js';
// Brings the feeds together: what is new, what goes with what, and what matches your watch words.
const SRC = [
  ['gdacs', 'Disaster alerts', 'GDACS', 3],
  ['quakes', 'Earthquakes, M 4.5 and up', 'USGS', 3],
  ['who', 'Disease outbreaks', 'WHO', 3],
  ['volcanoes', 'Volcanoes', 'Smithsonian', 3],
  ['news', 'World news', '9 news feeds', 2],
  ['aid', 'Aid and UN news', 'UN News, ReliefWeb', 2],
  ['cyber', 'Security news', 'Krebs, The Hacker News', 2],
  ['ransom', 'Ransomware claims', 'ransomware.live', 1],
  ['ooni', 'Censorship', 'OONI', 3],
  ['gdelt', 'Conflict reports in the press', 'GDELT', 1],
  ['launches', 'Rocket launches', 'Launch Library', 3],
];
const SURE = { 3: ['Confirmed', 'good'], 2: ['Reported', ''], 1: ['Unverified', 'warn'] },
  tag = c => h('span', { class: 'tag ' + SURE[c][1] }, SURE[c][0]),
  norm = s =>
    String(s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
const STOP = new Set(
  'about after again against amid among another around attack attacks before being between calls could country dead death december during every first from have here into its just killed kills know latest leader least live major make many more most near news november october over people police president report reports said says several since some state than that their them there these they this three time today under update until warns week were what when where which while will with world would year years your says video watch magnitude earthquake occurred strikes strike announced january february march government minister forest fire fires alert green orange storm victim named data linked ransomware security group vulnerability vulnerabilities severe tropical south north east west eastern western northern southern city state states united reporting announces white house foreign group mass best watch live replay trump’s chief former video saint january monday tuesday wednesday thursday friday saturday sunday middle critical flaw flaws exploited exploit'.split(
    ' ',
  ),
);
export async function fusion() {
  const S = {
    items: [],
    state: {},
    at: 0,
    tab: 'over',
    words: pref('fus.words', []),
    seen: new Set(pref('fus.seen', [])),
    before: pref('fus.at', 0),
    talk: [],
    off: new Set(pref('fus.off', [])),
  };
  const list = await countries().catch(() => []),
    names = list
      .map(c => [norm(c.n), c.n])
      .concat([
        ['russia', 'Russian Federation'],
        ['uk', 'United Kingdom'],
        ['britain', 'United Kingdom'],
        ['us', 'United States'],
        ['american', 'United States'],
        ['russian', 'Russian Federation'],
        ['israeli', 'Israel'],
        ['gaza', 'Palestine'],
        ['ukrainian', 'Ukraine'],
        ['chinese', 'China'],
        ['iranian', 'Iran'],
        ['turkey', 'Turkey'],
        ['cuban', 'Cuba'],
        ['syrian', 'Syria'],
        ['french', 'France'],
        ['german', 'Germany'],
        ['venezuelan', 'Venezuela'],
        ['taiwanese', 'Taiwan'],
        ['sudanese', 'Sudan'],
        ['indian', 'India'],
      ])
      .filter(x => list.some(c => c.n === x[1]));
  const where = x => {
    if (x.lat != null) {
      const c = countryAt(x.lat, x.lon);
      if (c) return [c.n];
    }
    const t = ` ${norm(x.title + ' ' + (x.kind === 'News' ? '' : x.text || '')).replace(/[^a-z0-9]+/g, ' ')} `,
      U = /\bUS\b|U\.S\./.test(x.title);
    return [...new Set(names.filter(([n]) => (n === 'us' ? U : n.length > 1 && t.includes(` ${n} `))).map(n => n[1]))].slice(
      0,
      4,
    );
  };
  const words = x => [
    ...new Set(
      (x.title.match(/\p{Lu}[\p{L}’'-]{3,}/gu) || [])
        .map(w => norm(w).replace(/['’]s$/, ''))
        .filter(w => w.length > 3 && !STOP.has(w) && !names.some(n => n[0].split(' ').includes(w))),
    ),
  ];
  const left = h('div', { class: 'stack' }),
    mid = h('div'),
    right = h('div', { class: 'stack' }),
    tb = tabs(
      [
        ['over', 'Overview'],
        ['new', 'Changes'],
        ['links', 'Links'],
        ['alerts', 'Alerts'],
        ['src', 'Sources'],
      ],
      'over',
      x => {
        S.tab = x;
        draw();
      },
    ),
    mp = panel('Fusion Center', mid, { hide: false });
  mp.insertBefore(tb, mp.body);
  mp.classList.add('fill');
  const srcB = h('div'),
    wB = h('div'),
    schB = h('div'),
    checkB = btn('Check now', () => check(), 'sm hot');
  left.append(
    panel('Sources', srcB, { hide: true, id: 'fsrc', actions: checkB }),
    panel('Watch for', wB, { id: 'fwatch' }),
    panel('Search everything', schB, { id: 'fsearch' }),
  );
  /* collecting */
  async function check() {
    checkB.disabled = true;
    await Promise.all(
      SRC.filter(s => !S.off.has(s[0])).map(async ([id, , src, c]) => {
        S.state[id] = { busy: true };
        sources();
        try {
          const l = (await (id === 'quakes' ? FEEDS.quakes(4.5) : FEEDS[id]()))
            .map(x => ({ ...x, at: +new Date(x.at), src: x.source || src, feed: id, c, key: id + '|' + x.title.slice(0, 90) }))
            .filter(x => x.at);
          l.forEach(x => {
            x.cc = where(x);
            x.w = words(x);
          });
          S.items = S.items.filter(x => x.feed !== id).concat(l);
          S.state[id] = { n: l.length, at: Date.now() };
        } catch (e) {
          S.state[id] = { err: e.message };
        }
        sources();
        later();
      }),
    );
    S.items.sort((a, b) => b.at - a.at);
    S.at = Date.now();
    checkB.disabled = false;
    S.fresh = S.items.filter(x => !S.seen.has(x.key));
    S.first = !S.seen.size;
    put('fus.seen', S.items.map(x => x.key).slice(0, 1500));
    put('fus.at', Date.now());
    alerts(true);
    draw();
    sources();
  }
  const later = debounce(() => draw(), 400);
  const sources = () =>
    set(
      srcB,
      SRC.map(([id, n]) => {
        const s = S.state[id] || {},
          i = h('input', {
            type: 'checkbox',
            checked: !S.off.has(id),
            onchange: () => {
              i.checked ? S.off.delete(id) : S.off.add(id);
              put('fus.off', [...S.off]);
              if (i.checked) check();
              else {
                S.items = S.items.filter(x => x.feed !== id);
                draw();
              }
            },
          });
        return h(
          'label',
          { class: 'ck', style: { padding: '3px 0' } },
          i,
          h('span', { class: 'grow' }, n),
          h('span', { class: 'mono', title: s.err || '' }, s.busy ? '…' : s.err ? 'No answer' : s.n != null ? num(s.n) : ''),
        );
      }),
      h('p', { class: 'fine', style: { marginTop: '6px' } }, S.at ? 'Checked ' + ago(S.at) + '.' : ''),
    );
  /* watch words */
  const wi = h('input', { placeholder: 'Word, name or country', 'aria-label': 'Word, name or country to watch for' });
  function watch() {
    set(
      wB,
      h('p', { class: 'note' }, 'Anything new that mentions these shows under Alerts.'),
      h(
        'form',
        {
          class: 'row nowrap',
          style: { margin: '7px 0' },
          onsubmit: e => {
            e.preventDefault();
            const v = wi.value.trim();
            if (v && !S.words.includes(v)) {
              S.words.push(v);
              put('fus.words', S.words);
              wi.value = '';
              watch();
              alerts();
              draw();
            }
          },
        },
        wi,
        btn('Watch', null, '', { type: 'submit' }),
      ),
      h(
        'div',
        { class: 'row' },
        S.words.map(w =>
          h(
            'button',
            {
              type: 'button',
              class: 'chip',
              title: 'Stop watching',
              onclick: () => {
                S.words = S.words.filter(x => x !== w);
                put('fus.words', S.words);
                watch();
                draw();
              },
            },
            w,
            ' ×',
          ),
        ),
      ),
    );
  }
  const hits = () =>
    S.items.flatMap(x => {
      const t = ` ${norm(x.title + ' ' + (x.text || '') + ' ' + x.cc.join(' ')).replace(/[^\p{L}\p{N}]+/gu, ' ')} `,
        w = S.words.filter(w =>
          t.includes(
            ` ${norm(w)
              .replace(/[^\p{L}\p{N}]+/gu, ' ')
              .trim()}`,
          ),
        );
      return w.length ? [{ ...x, hit: w }] : [];
    });
  function alerts(tell) {
    const l = hits(),
      nw = l.filter(x => S.fresh?.some(f => f.key === x.key));
    if (tell && nw.length && !S.first) toast(`${plural(nw.length, 'new alert')} for your watch words`);
  }
  const sq = h('input', { type: 'search', placeholder: 'Any word, in every source', 'aria-label': 'Search every source' }),
    so = h('div');
  sq.oninput = debounce(() => {
    const q = norm(sq.value.trim());
    set(
      so,
      q.length > 1 &&
        (() => {
          const r = S.items.filter(x => norm(x.title + ' ' + (x.text || '') + ' ' + x.cc.join(' ') + ' ' + x.src).includes(q));
          return [h('p', { class: 'fine' }, plural(r.length, 'result')), feedList(r.slice(0, 40))];
        })(),
    );
  }, 200);
  set(schB, sq, so);
  const open1 = x => {
    if (x.lat != null) {
      location.hash = '#/map/world';
      import('../map/map.js').then(m => {
        const w = m.worldView();
        w.select({ ...x, facts: [['When', when(x.at)], ...(x.facts || [])], source: x.src }, [x.lon, x.lat]);
        w.map.flyTo({ center: [x.lon, x.lat], zoom: 5 });
      });
    } else if (x.links?.[0]) open(x.links[0][1], '_blank', 'noopener');
  };
  const feedList = l =>
    h(
      'ul',
      { class: 'list' },
      l.map(x =>
        h(
          'li',
          h(
            'button',
            { class: 'item', onclick: () => open1(x) },
            h('span', { class: 't' }, short(x.title)),
            h('span', { class: 's' }, `${x.src}, ${ago(x.at)}${x.lat != null ? ', on the map' : ''}`),
          ),
        ),
      ),
    );
  /* linking: items of different sources that share a country and a word, or a country and a hazard */
  function groups(hours = 72) {
    const l = S.items.filter(x => Math.abs(Date.now() - x.at) < hours * 36e5),
      by = new Map(),
      put1 = (k, x) => (by.get(k) || by.set(k, []).get(k)).push(x);
    for (const x of l) {
      for (const c of x.cc) put1('c|' + c, x);
      for (const w of x.w) put1('w|' + w, x);
    }
    const out = [];
    for (const [k, v] of by) {
      const srcs = new Set(v.map(x => x.src)),
        feeds = new Set(v.map(x => x.feed));
      if (srcs.size < 2 || v.length < 2) continue;
      const w = k.slice(2);
      out.push({
        k,
        name: k[0] === 'c' ? w : w[0].toUpperCase() + w.slice(1),
        kind: k[0],
        items: v,
        srcs,
        feeds,
        score:
          srcs.size * 2 + feeds.size * 3 + Math.min(12, v.length) + v.filter(x => x.c === 3 && x.kind !== 'Censorship').length,
      });
    }
    return out.sort((a, b) => b.score - a.score);
  }
  const short = t => {
    const p = t.replace(/(, )+/g, ', ').split(', ');
    return p.length > 4 ? `${p.slice(0, 2).join(', ')} and ${p.length - 2} more countries` : t;
  };
  const heavy = () =>
    S.items
      .filter(
        x =>
          (x.feed === 'gdacs' && /red|orange/i.test(JSON.stringify([x.sub, x.facts]))) ||
          (x.feed === 'quakes' && +x.title.slice(2, 5) >= 6),
      )
      .filter(x => Date.now() - x.at < 7 * 864e5);
  /* the assessment: written from counts, never invented */
  function assess() {
    const G = groups(),
      cs = G.filter(g => g.kind === 'c').slice(0, 3),
      ws = G.filter(g => g.kind === 'w').slice(0, 3),
      hv = heavy(),
      day1 = S.items.filter(x => Date.now() - x.at < 864e5 && x.at <= Date.now()),
      out = [];
    const q = S.items.filter(x => x.feed === 'quakes'),
      who = S.items.filter(x => x.feed === 'who' && Date.now() - x.at < 30 * 864e5),
      rw = day1.filter(x => x.feed === 'ransom'),
      top = countBy(rw, x => x.title.split(' named by ')[1])[0];
    if (hv.length)
      out.push([
        3,
        `${plural(hv.length, 'serious natural event')} on the alert lists this week: ${hv
          .sort((a, b) => a.title.length - b.title.length)
          .slice(0, 4)
          .map(x => short(x.title))
          .join('; ')}.`,
      ]);
    else if (q.length)
      out.push([
        3,
        `No serious disaster alert this week. The strongest recent quake was ${q.reduce((a, b) => (+b.title.slice(2, 5) > +a.title.slice(2, 5) ? b : a)).title}.`,
      ]);
    if (who.length)
      out.push([3, `WHO published ${plural(who.length, 'outbreak notice')} in the last 30 days, the newest on ${who[0].title}.`]);
    for (const g of cs)
      out.push([
        2,
        `${g.name} appears in ${plural(g.items.length, 'item')} from ${plural(g.srcs.size, 'source')} in three days. Newest headline: “${(g.items.sort((a, b) => b.at - a.at).find(x => x.kind === 'News') || g.items[0]).title}”.`,
      ]);
    if (ws.length)
      out.push([
        0,
        `The names that most connect separate sources are ${ws.map(g => g.name).join(', ')}. Shared names suggest one story, which still needs reading.`,
      ]);
    if (rw.length)
      out.push([
        1,
        `Ransomware gangs claimed ${plural(rw.length, 'victim')} in 24 hours${top ? `, most of them by ${top[0]}` : ''}. These are the gangs’ own claims.`,
      ]);
    return out;
  }
  const atag = c => (c ? tag(c) : h('span', { class: 'tag' }, 'Assessment'));
  let written = null,
    speaking = false;
  const V = {
    over() {
      const d = S.items.filter(x => Date.now() - x.at < 864e5 && x.at <= Date.now()),
        a = assess(),
        text = a.map(x => x[1]).join(' '),
        box = h('div');
      set(
        box,
        written
          ? rich(written)
          : h(
              'ul',
              { class: 'list' },
              a.map(([c, t]) =>
                h(
                  'li',
                  { class: 'row nowrap', style: { alignItems: 'flex-start' } },
                  h('span', { style: { flex: 'none', width: '92px' } }, atag(c)),
                  h('span', t),
                ),
              ),
            ),
      );
      const sp = btn(
        speaking ? 'Stop reading' : 'Read aloud',
        () => {
          speechSynthesis.cancel();
          if (speaking) {
            speaking = false;
            sp.textContent = 'Read aloud';
            return;
          }
          const u = new SpeechSynthesisUtterance((written || text).replace(/[*#]/g, ''));
          u.lang = 'en';
          u.onend = () => {
            speaking = false;
            sp.textContent = 'Read aloud';
          };
          speaking = true;
          sp.textContent = 'Stop reading';
          speechSynthesis.speak(u);
        },
        'sm',
        { hidden: !('speechSynthesis' in window) },
      );
      const hours = new Map();
      for (const x of S.items) {
        const k = Math.floor(x.at / 36e5 / 3) * 3 * 36e5;
        if (Date.now() - k < 3 * 864e5 && k <= Date.now()) hours.set(k, (hours.get(k) || 0) + 1);
      }
      return [
        tiles([
          [num(S.items.length), 'items collected'],
          [num(d.length), 'from the last 24 hours'],
          [S.first ? '–' : num(S.fresh?.length), S.first ? 'first visit, nothing to compare yet' : 'new since your last visit'],
          [num(groups().length), 'links between sources'],
          [num(hits().length), 'match your watch words'],
          [`${SRC.filter(s => S.state[s[0]]?.n != null).length} of ${SRC.length}`, 'sources answered'],
        ]),
        h(
          'div',
          { class: 'row', style: { marginTop: '14px' } },
          h('h3', { style: { flex: '1 1 auto', margin: 0, fontSize: '18px', color: 'var(--text)' } }, 'Assessment'),
          sp,
          btn('Copy', () => copy(written || a.map(x => `[${x[0] ? SURE[x[0]][0] : 'Assessment'}] ${x[1]}`).join('\n')), 'sm'),
          written &&
            btn(
              'Automatic version',
              () => {
                written = null;
                draw();
              },
              'sm',
            ),
          btn(
            written ? 'New assessment' : 'Write it with Claude',
            async () => {
              if (!hasClaude())
                return set(
                  box,
                  needKey('Claude reads every item collected here and writes a short briefing. It uses your own API key.'),
                );
              const t = await into(box, {
                task: 'Write a briefing of the world situation from these items: at most 350 words, the most consequential first, grouped under short headings. Start each bullet with Confirmed, Assessment or Unverified. Name the sources.',
                data: digest(420),
              });
              if (t) {
                written = t;
                draw();
              }
            },
            'sm hot',
          ),
        ),
        h(
          'p',
          { class: 'fine' },
          written
            ? 'Written by Claude from the items below. Check important points at the source.'
            : 'Put together automatically from counts and matches.',
        ),
        box,
        h(
          'div',
          { class: 'cols2' },
          h(
            'div',
            h('h3', 'Items every three hours, last three days'),
            lineChart({
              series: [{ name: 'Items', color: 'var(--c1)', points: [...hours].sort((a, b) => a[0] - b[0]) }],
              height: 130,
            }),
          ),
          h(
            'div',
            h('h3', 'Countries named most'),
            bars(
              countBy(
                S.items.flatMap(x => x.cc.map(c => ({ c }))),
                x => x.c,
              ),
              { max: 8 },
            ),
          ),
        ),
        h('h3', 'Newest'),
        feedList(S.items.filter(x => x.at <= Date.now()).slice(0, 25)),
      ];
    },
    new() {
      return S.first
        ? h(
            'p',
            { class: 'note' },
            'This is your first visit. Come back later and everything that arrived in between is listed here.',
          )
        : [
            h('p', { class: 'note' }, `${plural(S.fresh?.length || 0, 'new item')} since ${when(S.before)}.`),
            SRC.map(([id, n]) => {
              const l = (S.fresh || []).filter(x => x.feed === id);
              return l.length > 0 && [h('h3', `${n}, ${l.length} new`), feedList(l.slice(0, 12))];
            }),
          ];
    },
    links() {
      const G = groups();
      return [
        h(
          'p',
          { class: 'note' },
          'Items from different sources that name the same country or the same thing, in the last three days. A shared name is a reason to look, not proof of a connection.',
        ),
        G.slice(0, 30).map((g, i) =>
          h(
            'details',
            { class: 'grp', open: i < 2 },
            h('summary', g.name, h('span', { class: 'cnt' }, `${g.items.length} items, ${g.srcs.size} sources`)),
            feedList(g.items.slice(0, 14)),
            h(
              'div',
              { style: { padding: '4px 0 10px' } },
              btn(
                'Put on the graph',
                async () => {
                  const D = await import('../inv/desk.js'),
                    M = await import('../inv/model.js');
                  const n = await D.sendToGraph(g.kind === 'c' ? 'country' : 'topic', g.name, { from: 'Fusion Center' });
                  for (const x of g.items.slice(0, 14))
                    M.add(
                      x.links?.[0] ? 'url' : 'event',
                      x.links?.[0]?.[1] || x.title,
                      { facts: { Title: x.title, Source: x.src, Date: when(x.at) }, url: x.links?.[0]?.[1], by: x.src },
                      { node: n, rel: 'named in' },
                    );
                  M.changed();
                  location.hash = '#/investigate/graph';
                },
                'sm',
              ),
            ),
          ),
        ),
      ];
    },
    alerts() {
      const l = hits();
      return !S.words.length
        ? h('p', { class: 'note' }, 'Add words or countries under “Watch for”.')
        : [
            h(
              'p',
              { class: 'note' },
              `${plural(l.length, 'item')} match ${S.words.join(', ')}. Checked while this page is open; nothing is sent to you when it is closed.`,
            ),
            table(
              [
                { t: 'When', f: x => ago(x.at) },
                {
                  t: 'What',
                  f: x =>
                    h(
                      'div',
                      h('b', x.title),
                      S.fresh?.some(f => f.key === x.key) && !S.first && [' ', h('span', { class: 'tag bad' }, 'New')],
                    ),
                },
                { t: 'Because of', f: x => x.hit.join(', ') },
                { t: 'How sure', f: x => tag(x.c) },
                { t: 'Source', f: x => x.src },
              ],
              l,
              { onpick: open1 },
            ),
          ];
    },
    async src() {
      const m = await manifest().catch(() => ({})),
        live = [...health].filter(([k]) => !k.startsWith('file:'));
      return [
        h('h3', 'Live sources used in this visit'),
        table(
          [
            { t: 'Source', f: x => x[0] },
            {
              t: 'State',
              f: x => (x[1].ok ? h('span', { class: 'tag good' }, 'Working') : h('span', { class: 'tag warn' }, x[1].error)),
            },
            { t: 'Answer time', n: 1, f: x => (x[1].ms / 1e3).toFixed(1) + ' s' },
            { t: 'Asked', f: x => ago(x[1].at) },
          ],
          live.sort((a, b) => a[1].ok - b[1].ok || a[0].localeCompare(b[0])),
        ),
        h('h3', 'Copies made on a schedule'),
        h(
          'p',
          { class: 'note' },
          'These sources do not allow direct use in a web page, or are too large. GitHub fetches them and stores a copy with the site.',
        ),
        table(
          [
            { t: 'Source', f: x => link(x[1].source, x[1].url) },
            { t: 'Items', n: 1, f: x => num(x[1].count) },
            { t: 'Copied', f: x => ago(x[1].updated) },
            {
              t: 'Refreshed',
              f: x => ({ fast: 'Every hour', daily: 'Every day', weekly: 'Every week', static: 'Every month' })[x[1].group] || '',
            },
            {
              t: 'State',
              f: x =>
                x[1].ok
                  ? h('span', { class: 'tag good' }, 'Working')
                  : h('span', { class: 'tag warn' }, 'Last try failed, older copy kept'),
            },
          ],
          Object.entries(m).sort((a, b) => a[1].source.localeCompare(b[1].source)),
        ),
        h('p', { class: 'fine' }, hasRelay() ? 'Your relay is set up.' : 'No relay set up. See Settings.'),
      ];
    },
  };
  const draw = async () => {
    if (!S.items.length && S.tab !== 'src') return set(mid, spinner('Reading the sources…'));
    const t = S.tab,
      v = await V[t]();
    if (t === S.tab) set(mid, v);
  };
  const digest = n =>
    S.items
      .filter(x => x.at <= Date.now() + 7 * 864e5)
      .slice(0, n)
      .map(
        x =>
          `${new Date(x.at).toISOString().slice(0, 16)} | ${x.src} | ${SURE[x.c][0]} | ${x.title}${x.text && x.kind !== 'Earthquake' ? ' | ' + x.text.slice(0, 150).replace(/\s+/g, ' ') : ''}`,
      )
      .join('\n');
  /* analyst */
  const chat = h('div', { class: 'chat' }),
    ci = h('input', { placeholder: 'Ask about what was collected', 'aria-label': 'Ask the analyst' }),
    sugg = h('div', { class: 'row', style: { gap: '5px' } });
  let hist = [];
  function plain(q) {
    const s = norm(q),
      c = names.filter(([n]) => n.length > 2 && ` ${s.replace(/[^a-z0-9]+/g, ' ')} `.includes(` ${n} `)).map(n => n[1])[0];
    if (/changed|new since|what.s new/.test(s))
      return S.first
        ? 'This is your first visit, so there is nothing to compare with yet.'
        : `${plural(S.fresh.length, 'item')} arrived since ${when(S.before)}. ` +
            S.fresh
              .slice(0, 6)
              .map(x => `“${x.title}” (${x.src})`)
              .join('; ');
    if (/quake|earthquake/.test(s)) {
      const l = S.items
        .filter(x => x.feed === 'quakes' && Date.now() - x.at < 1728e5)
        .sort((a, b) => b.title.slice(2, 5) - a.title.slice(2, 5));
      return `${plural(l.length, 'quake')} of M 4.5 or more in two days. Strongest: ${l
        .slice(0, 4)
        .map(x => `${x.title}, ${ago(x.at)}`)
        .join('; ')}.`;
    }
    if (/ransom|cyber|hack/.test(s)) {
      const l = S.items.filter(x => x.feed === 'ransom'),
        t = countBy(l, x => x.title.split(' named by ')[1]);
      return `The ${l.length} newest claims come mostly from ${t
        .slice(0, 4)
        .map(x => `${x[0]} (${x[1]})`)
        .join(', ')}. Security headlines: ${S.items
        .filter(x => x.feed === 'cyber')
        .slice(0, 3)
        .map(x => `“${x.title}”`)
        .join('; ')}.`;
    }
    if (/outbreak|disease|health/.test(s))
      return (
        S.items
          .filter(x => x.feed === 'who')
          .slice(0, 5)
          .map(x => `${x.title} (${ago(x.at)})`)
          .join('; ') || 'No recent WHO notice.'
      );
    if (/source|working|down/.test(s)) {
      const b = SRC.filter(x => S.state[x[0]]?.err);
      return b.length ? `Not answering: ${b.map(x => x[1]).join(', ')}.` : 'Every source answered.';
    }
    if (/matter|important|biggest|happening|today|summary/.test(s) && !c)
      return assess()
        .map(x => x[1])
        .join('\n');
    const w = c
      ? S.items.filter(x => x.cc.includes(c))
      : (() => {
          const k = s
            .split(/[^\p{L}\p{N}]+/u)
            .filter(x => x.length > 3 && !STOP.has(x) && !['about', 'what', 'tell'].includes(x));
          return k.length ? S.items.filter(x => k.every(y => norm(x.title + ' ' + (x.text || '')).includes(y))) : [];
        })();
    return w.length
      ? `${plural(w.length, 'item')}${c ? ' on ' + c : ''}. Newest: ${w
          .slice(0, 6)
          .map(x => `“${x.title}” (${x.src}, ${ago(x.at)})`)
          .join('; ')}.`
      : null;
  }
  async function say(q) {
    q = q.trim();
    if (!q || !S.items.length) return;
    ci.value = '';
    chat.append(h('div', { class: 'msg me' }, q));
    const m = h('div', { class: 'msg' });
    chat.append(m);
    m.scrollIntoView({ block: 'nearest' });
    if (hasClaude()) {
      const t = await into(m, {
        task: `Items collected at ${new Date().toISOString()}.\nQuestion: ${q}\nAnswer in at most 170 words and name the sources.`,
        data: digest(420),
        history: hist.slice(-6),
        max: 5000,
      });
      if (t) hist.push({ role: 'user', content: q }, { role: 'assistant', content: t });
    } else {
      const t = plain(q);
      set(
        m,
        h('p', { class: 'answer' }, t || 'Nothing collected matches that.'),
        !t && h('p', { class: 'fine' }, 'I match words and count. With a Claude key in Settings you can ask anything.'),
      );
    }
    m.scrollIntoView({ block: 'nearest' });
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition,
    mic =
      SR &&
      btn(
        'Speak',
        () => {
          const r = new SR();
          r.lang = 'en-US';
          mic.textContent = 'Listening…';
          r.onresult = e => say(e.results[0][0].transcript);
          r.onend = () => {
            mic.textContent = 'Speak';
          };
          r.onerror = () => toast('The microphone did not work');
          r.start();
        },
        '',
        { title: 'Your browser may send the sound to its maker to turn it into text' },
      );
  set(
    sugg,
    [
      'What matters most today?',
      'What changed since I was last here?',
      'Any strong earthquakes?',
      'Who is active in ransomware?',
      'Is any source down?',
    ].map(q => btn(q, () => say(q), 'sm')),
  );
  const cp = panel(
    'Analyst',
    [
      h(
        'p',
        { class: 'note' },
        hasClaude()
          ? 'Answers come from Claude, using only what was collected here.'
          : 'Answers come from matching and counting what was collected here.',
      ),
      chat,
    ],
    { hide: false },
  );
  cp.classList.add('fill');
  cp.append(
    h(
      'div',
      { style: { padding: '8px 12px 12px', borderTop: '1px solid var(--line)' } },
      sugg,
      h(
        'form',
        {
          class: 'row nowrap',
          style: { marginTop: '8px' },
          onsubmit: e => {
            e.preventDefault();
            say(ci.value);
          },
        },
        ci,
        btn('Ask', null, 'hot', { type: 'submit' }),
        mic,
      ),
    ),
  );
  right.append(cp);
  watch();
  sources();
  draw();
  check();
  setInterval(() => {
    if (el.isConnected && !document.hidden) check();
  }, 15 * 6e4);
  const el = h('div', { class: 'work' }, h('div', { class: 'desk' }, left, h('div', { class: 'stack first' }, mp), right));
  return {
    el,
    open() {
      sources();
      if (S.at && Date.now() - S.at > 9e5) check();
    },
  };
}
