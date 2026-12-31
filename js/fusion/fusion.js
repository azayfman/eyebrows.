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
  copy,
  whileShown,
  fold,
} from '../core/dom.js';
import { tiles, bars, countBy, lineChart } from '../core/charts.js';
import { get as pref, put } from '../core/store.js';
import { health, manifest, hasRelay, recheck } from '../core/net.js';
import { countries, countryAt } from '../core/geo.js';
import { FEEDS } from '../map/feed.js';
import { claudeBusy, estimate, hasClaude, keepText, needKey, rich, run } from '../core/claude.js';
import { countryFinder, properNames } from './names.js';
import {
  SRC,
  SURE,
  analyst,
  assess,
  canWatch,
  digest,
  gaps,
  gapText,
  groups,
  keyOf,
  mergeQuakes,
  nameOf,
  short,
  sureOf,
  watched,
} from './read.js';
// Brings the feeds together: what is new, what goes with what, and what matches your watch words.
const EVERY = 15 * 6e4, // how often the sources are asked while this screen is open
  AWAY = 30 * 6e4; // gone for longer than this: the next look is a new visit. Reloading the page is not.
const tag = c => h('span', { class: 'tag ' + SURE[c][1], title: SURE[c][2] }, SURE[c][0]);
/** A short stand-in for a key, so that the list of seen items stays small. */
const hash = s => {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ s.charCodeAt(i), 1597334677);
  }
  return ((a ^ (b >>> 15)) >>> 0).toString(36) + ((b ^ (a >>> 13)) >>> 0).toString(36);
};
const HOURS = { fast: 1, daily: 24, weekly: 168, static: 720 }; // for copies made before the list gave exact hours
const every = e => e?.every || HOURS[e?.group] || 24;
const rhythm = n =>
  ({
    1: 'Every hour at best',
    24: 'Every day',
    72: 'Every 3 days',
    168: 'Every week',
    720: 'Every month',
    2160: 'Every 3 months',
    8760: 'Every year',
  })[n] || (n % 24 ? `Every ${n} hours` : `Every ${n / 24} days`);
// GitHub starts many hourly jobs hours late or not at all. "Up to date" is said only of a copy that is as new as it should be;
// one that is older says how old it is, and one that is late for three rounds, or half a day, has something wrong with it.
const age = e => (Date.now() - new Date(e.updated)) / 36e5,
  isLate = e => age(e) > Math.max(12, 3 * every(e)),
  isOld = e => age(e) > 1.5 * every(e) + 0.5;

const TABS = [
  ['over', 'Overview'],
  ['new', 'Changes'],
  ['links', 'Links'],
  ['alerts', 'Alerts'],
  ['src', 'Sources'],
];
export async function fusion() {
  const words0 = pref('fus.words', []),
    S = {
      raw: new Map(), // feed -> its items
      items: [], // all of them, newest first
      state: {}, // feed -> { busy, n, at, err, late }
      at: 0,
      tab: TABS.some(t => t[0] === pref('fus.tab')) ? pref('fus.tab') : 'over',
      words: (Array.isArray(words0) ? words0 : []).filter(canWatch),
      off: new Set(pref('fus.off', [])),
      arrived: new Set(), // came in while this page was open
      more: new Map(), // list -> how many entries it shows
      open: null, // opened groups under Links
      brief: pref('fus.brief'),
      show: 'auto',
    };
  if (Date.now() - (S.brief?.at || 0) > 12 * 36e5) S.brief = null;
  const land = countryFinder(await countries().catch(() => []));

  /* ---- visits: what was there last time ----
     known: every item seen so far, by source. base: what was known when this visit began. Each source is kept apart, so one
     that fails today does not make all its old items look new tomorrow. */
  const readSeen = () => {
    const v = pref('fus.seen');
    return v && !Array.isArray(v) && v.known ? v : { known: {}, base: null, last: 0 };
  };
  let seen = readSeen(),
    baseSets = {};
  function visit() {
    seen = readSeen();
    const now = Date.now();
    if (seen.last && now - seen.last > AWAY) {
      seen.base = { at: seen.last, feeds: seen.known };
      S.arrived.clear();
    }
    seen.last = now;
    put('fus.seen', seen);
    baseSets = Object.fromEntries(Object.entries(seen.base?.feeds || {}).map(([k, l]) => [k, new Set(l)]));
  }
  const isNew = x => (seen.base ? !!baseSets[x.feed] && !baseSets[x.feed].has(x.id0) : S.arrived.has(x.id0));
  const fresh = () => S.items.filter(isNew);
  /** Notes the items of one source as seen. Gives those that were not there at the last look. */
  function learn(id, l) {
    seen = { ...readSeen(), base: seen.base };
    const had = seen.known[id],
      old = new Set(had),
      add = had ? l.filter(x => !old.has(x.id0)) : [];
    add.forEach(x => S.arrived.add(x.id0));
    seen.known[id] = [...new Set([...l.map(x => x.id0), ...(had || [])])].slice(0, Math.max(700, l.length));
    seen.last = Date.now();
    put('fus.seen', seen);
    return add;
  }

  /* ---- page ---- */
  const left = h('div', { class: 'stack' }),
    mid = h('div'),
    right = h('div', { class: 'stack' }),
    // the address holds the tab, so that Back, a reload and the next visit find it again
    tb = tabs(
      TABS,
      S.tab,
      x => {
        turnTo(x);
        location.hash = '#/fusion/' + x;
      },
      { of: mid, 'aria-label': 'Fusion Center' },
    ),
    mp = panel('Fusion Center', mid, { hide: false });
  mp.insertBefore(tb, mp.body);
  mp.classList.add('fill');
  const srcB = h('div'),
    wB = h('div'),
    schB = h('div'),
    checkB = btn(
      'Check now',
      () => {
        recheck(); // otherwise copies read a few minutes ago would be shown again
        check();
      },
      'sm hot',
    );
  left.append(
    panel('Sources', srcB, { id: 'fsrc', actions: checkB }),
    panel('Watch for', wB, { id: 'fwatch' }),
    panel('Search everything', schB, { id: 'fsearch' }),
  );
  /** Replaces what is in an element without losing the place of the keyboard. */
  const swap = (box, ...kids) => {
    const a = document.activeElement,
      k = box.contains(a) && a.dataset.k;
    set(box, ...kids);
    if (k) box.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  };

  /* ---- collecting ---- */
  const turns = {};
  async function read(id) {
    const [, , src, c, file] = SRC.find(s => s[0] === id),
      turn = (turns[id] = Symbol()),
      was = S.state[id];
    S.state[id] = { ...was, busy: true };
    sources();
    try {
      const got = await (id === 'quakes' ? FEEDS.quakes(4.5) : FEEDS[id]()),
        l = got.map(x => ({ ...x, at: +new Date(x.at), src: x.source || src, feed: id })).filter(x => x.at);
      if (turns[id] !== turn) return [];
      for (const x of l) {
        x.c = sureOf(x, c);
        x.id0 = hash(keyOf(x));
        x.cc = where(x);
      }
      const e = file && (await manifest(6e5).catch(() => null))?.[file];
      S.raw.set(id, l);
      S.state[id] = { n: l.length, at: Date.now(), late: got.old || (e?.updated && isLate(e) ? e.updated : null) };
      return learn(id, l);
    } catch (e) {
      // what this source said before stays on screen, with its time
      if (turns[id] === turn) S.state[id] = { ...was, busy: false, err: e.message, tried: Date.now() };
      return [];
    } finally {
      gather();
    }
  }
  const where = x => {
    if (x.cc?.length) return [...new Set(x.cc.map(c => land.name(c)))];
    if (x.lat != null) {
      const c = countryAt(x.lat, x.lon);
      if (c) return [land.name(c.a2 === '-99' ? c.n : c.a2)];
    }
    const t = land.find(x.title);
    return (t.length ? t : land.find(x.text || '')).slice(0, 4);
  };
  function gather() {
    const l = mergeQuakes([...S.raw].flatMap(([id, l]) => (S.off.has(id) ? [] : l))).sort((a, b) => b.at - a.at),
      w = properNames(l, land);
    l.forEach((x, i) => {
      x.w = w[i];
    });
    S.items = l;
    sources();
    later();
  }
  let round = 0;
  async function check(ids = SRC.map(s => s[0]).filter(id => !S.off.has(id))) {
    const me = ++round;
    checkB.disabled = true;
    const arrived = (await Promise.all(ids.map(read))).flat();
    if (me === round) checkB.disabled = false;
    S.at = Date.now();
    // each item arrives once, so nothing is announced twice
    const n = watched(arrived, S.words, land).length;
    if (n) toast(`${plural(n, 'new alert')} for your watch words. See Alerts.`);
    sources();
    later();
  }
  const later = debounce(() => draw(), 300);
  function sources() {
    swap(
      srcB,
      SRC.map(([id, n]) => {
        const s = S.state[id] || {},
          i = h('input', {
            type: 'checkbox',
            checked: !S.off.has(id),
            'data-k': 'src-' + id,
            onchange: () => {
              i.checked ? S.off.delete(id) : S.off.add(id);
              put('fus.off', [...S.off]);
              if (i.checked) check([id]);
              else gather();
            },
          });
        return [
          h(
            'label',
            { class: 'ck srcrow' },
            i,
            h('span', { class: 'grow' }, n),
            h(
              'span',
              { class: 'mono' },
              S.off.has(id) ? 'Off' : s.busy ? '…' : s.err ? 'No answer' : s.n != null ? num(s.n) : '',
            ),
          ),
          !S.off.has(id) &&
            s.err &&
            h('p', { class: 'fine srcwhy' }, `${s.err}.${s.n ? ` Still showing ${plural(s.n, 'item')} of ${ago(s.at)}.` : ''}`),
          !S.off.has(id) && !s.err && s.late && h('p', { class: 'fine srcwhy' }, `The newest copy is from ${ago(s.late)}.`),
        ];
      }),
      h(
        'p',
        { class: 'fine', style: { marginTop: '6px' } },
        S.at ? `Checked ${ago(S.at)}. Checks again every 15 minutes while open.` : '',
      ),
    );
  }

  /* ---- words to watch for ---- */
  const wi = h('input', { placeholder: 'Word, name or country', 'aria-label': 'Word, name or country to watch for' });
  function watch() {
    set(
      wB,
      h(
        'p',
        { class: 'note' },
        'Items that name one of these show under Alerts. Whole words count: “war” does not find “warns”. Put a * at the end to find longer words too, as in “sanction*”.',
      ),
      h(
        'form',
        {
          class: 'row nowrap',
          style: { margin: '7px 0' },
          onsubmit: e => {
            e.preventDefault();
            const v = wi.value.trim();
            if (!v) return;
            if (!canWatch(v)) return toast('Type a word with letters or numbers.', 'bad');
            if (!S.words.some(w => fold(w) === fold(v))) {
              S.words.push(v);
              put('fus.words', S.words);
            }
            wi.value = '';
            watch();
            draw();
            wi.focus();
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
              'aria-label': `Stop watching for ${w}`,
              onclick: () => {
                S.words = S.words.filter(x => x !== w);
                put('fus.words', S.words);
                watch();
                draw();
                wi.focus();
              },
            },
            w,
            ' ×',
          ),
        ),
      ),
    );
  }
  const hits = () => watched(S.items, S.words, land);

  /* ---- lists ---- */
  const toMap = x => {
    location.hash = '#/map/world';
    import('../map/map.js').then(m => {
      const w = m.worldView();
      w.select({ ...x, facts: [['When', when(x.at)], ['How sure', SURE[x.c][0]], ...(x.facts || [])], source: x.src }, [
        x.lon,
        x.lat,
      ]);
      w.fly([x.lon, x.lat], 5);
    });
  };
  const open1 = x => (x.lat != null ? toMap(x) : x.links?.[0] && open(x.links[0][1], '_blank', 'noopener'));
  const entry = x => {
    const inside = [
        h('span', { class: 't' }, short(x.title)),
        h(
          'span',
          { class: 's' },
          tag(x.c),
          ` ${x.src}, ${ago(x.at)}${x.lat != null ? ', on the map' : ''}`,
          isNew(x) && [' ', h('span', { class: 'tag' }, 'New')],
        ),
      ],
      a = { class: 'item', 'data-k': x.id0 };
    return h(
      'li',
      x.lat != null
        ? h('button', { type: 'button', ...a, onclick: () => toMap(x) }, inside)
        : x.links?.[0]
          ? link(inside, x.links[0][1], a)
          : h('div', a, inside),
    );
  };
  /** A list that shows its first entries and says how many more there are. id: remembers how far it was opened. */
  const feedList = (l, id, max = 14) => {
    const box = h('div'),
      go = () => {
        const n = S.more.get(id) || max;
        swap(
          box,
          h('ul', { class: 'list' }, l.slice(0, n).map(entry)),
          l.length > n &&
            h(
              'p',
              { class: 'fine' },
              `Showing ${num(n)} of ${num(l.length)}. `,
              btn(
                'Show more',
                () => {
                  S.more.set(id, n + 50);
                  go();
                },
                'sm',
              ),
            ),
        );
      };
    go();
    return box;
  };
  const sq = h('input', { type: 'search', placeholder: 'Any word, in every source', 'aria-label': 'Search every source' }),
    so = h('div', { role: 'status' });
  const search = () => {
    const q = fold(sq.value);
    if (q.length < 2) return set(so);
    const r = S.items.filter(x => fold(`${x.title} ${x.text || ''} ${x.cc.join(' ')} ${x.src}`).includes(q)),
      miss = gaps(S.state, S.off);
    set(
      so,
      h(
        'p',
        { class: 'fine' },
        `${plural(r.length, 'result')}, newest first.${miss.length ? ` ${plural(miss.length, 'source')} could not be searched.` : ''}`,
      ),
      feedList(r, 'find ' + q, 30),
    );
  };
  sq.oninput = debounce(search, 200);
  set(schB, sq, so);

  /* ---- reading aloud ---- */
  let speaking = false;
  const voice = window.speechSynthesis,
    sayB = btn('Read aloud', () => (speaking ? hush() : speak()), 'sm', { hidden: !voice });
  function hush() {
    speaking = false;
    voice?.cancel();
    sayB.textContent = 'Read aloud';
  }
  function speak() {
    voice.cancel();
    // one piece per line: some browsers go silent in the middle of a long text
    const l = asText(true)
      .split('\n')
      .filter(x => x.trim());
    speaking = true;
    sayB.textContent = 'Stop reading';
    l.forEach((t, i) => {
      const u = new SpeechSynthesisUtterance(t.replace(/[*#`]/g, '').replace(/^\s*[-•]\s*/, ''));
      u.lang = 'en';
      if (i === l.length - 1) u.onend = hush;
      u.onerror = e => {
        if (!speaking || /interrupted|canceled/.test(e.error)) return;
        hush();
        toast('This browser could not read it aloud.', 'bad');
      };
      voice.speak(u);
    });
  }
  addEventListener('hashchange', () => speaking && !location.hash.startsWith('#/fusion') && hush());
  addEventListener('pagehide', () => speaking && hush());

  /* ---- overview ----
     Built once and filled again after each check. The part Claude writes into is never replaced from outside, so its progress,
     its Stop button and the text survive a refresh. */
  const O = {
    tiles: h('div'),
    note: h('p', { class: 'fine' }),
    gaps: h('div'),
    auto: h('div'),
    work: h('div', { class: 'brief' }),
    charts: h('div', { class: 'cols2' }),
    list: h('div'),
    cost: h('p', { class: 'fine' }),
  };
  let writing = false,
    failed = false;
  const lines = () => assess(S.items, S.state, S.off),
    missing = () => gaps(S.state, S.off);
  /** What the overview says, as text. The labels stay in, also when it is read aloud. */
  const asText = loud => {
    const miss = gapText(S.state, S.off),
      dot = loud ? '. ' : ': ';
    return [
      S.show === 'claude' && S.brief
        ? S.brief.text
        : lines()
            .map(l => SURE[l[0]][0] + dot + l[1])
            .join('\n'),
      miss.length && `Gaps${dot}${miss.join(' ')}`,
    ]
      .filter(Boolean)
      .join('\n');
  };
  async function write() {
    if (!hasClaude()) {
      failed = true;
      set(O.work, needKey('Claude reads the items collected here and writes a short briefing. It uses your own API key.'));
      return over();
    }
    if (claudeBusy()) return toast('Claude is still writing another answer. Wait for it, or stop it first.', 'bad');
    const d = digest(S.items, S.state, S.off, isNew),
      at = Date.now();
    writing = true;
    failed = false;
    over();
    const r = await run(O.work, {
      task: `It is ${new Date().toISOString().slice(0, 16)}Z. Write a briefing of the world situation from these items: at most 350 words, the most consequential first, grouped under short headings. Start each bullet with its label in bold and name the sources. End with one line on what the sources that did not answer would have covered, if any.`,
      data: d.text,
    });
    writing = false;
    const text = keepText(r);
    failed = !text;
    if (text) {
      S.brief = { text, at, used: d.used, all: d.all };
      S.show = 'claude';
      put('fus.brief', S.brief);
    }
    over();
  }
  const writeB = btn('', write, 'sm hot'),
    swapB = btn(
      '',
      () => {
        S.show = S.show === 'claude' ? 'auto' : 'claude';
        failed = false;
        if (S.show === 'claude' && !O.work.textContent) set(O.work, rich(S.brief.text));
        over();
      },
      'sm',
    );
  function over() {
    const now = Date.now(),
      day = S.items.filter(x => x.at <= now && now - x.at < 864e5),
      G = groups(S.items),
      miss = gapText(S.state, S.off),
      claude = S.show === 'claude' && S.brief,
      hours = new Map();
    for (const x of S.items) {
      const k = Math.floor(x.at / 108e5) * 108e5;
      if (now - k < 3 * 864e5 && x.at <= now) hours.set(k, (hours.get(k) || 0) + 1);
    }
    const nw = fresh().length;
    set(
      O.tiles,
      tiles([
        [num(S.items.length), 'items collected'],
        [num(day.length), 'from the last 24 hours'],
        [seen.base ? num(nw) : '–', seen.base ? `new since ${when(seen.base.at)}` : 'first visit, nothing to compare yet'],
        [num(G.length), 'links between sources'],
        [num(hits().length), 'match your watch words'],
        [
          `${SRC.filter(s => !S.off.has(s[0]) && S.state[s[0]]?.n != null && !S.state[s[0]].err).length} of ${SRC.length}`,
          'sources answered',
        ],
      ]),
    );
    set(
      O.gaps,
      miss.length > 0 &&
        h(
          'div',
          { class: 'gaps' },
          h('span', { class: 'tag warn' }, 'Gaps'),
          h(
            'ul',
            miss.map(t => h('li', t)),
          ),
        ),
    );
    set(
      O.auto,
      h(
        'ul',
        { class: 'list judge' },
        lines().map(([c, t]) => h('li', h('span', { class: 'how' }, tag(c)), h('span', t))),
      ),
    );
    O.auto.hidden = !!claude || writing;
    O.work.hidden = !claude && !writing && !failed;
    const since = claude && S.items.filter(x => x.at > S.brief.at).length;
    O.note.textContent = writing
      ? 'Claude is reading what was collected. You can go on looking around.'
      : claude
        ? `Written by Claude on ${when(S.brief.at)} from ${S.brief.used === S.brief.all ? `all ${num(S.brief.all)}` : `${num(S.brief.used)} of ${num(S.brief.all)}`} items collected until then.${since ? ` ${plural(since, 'newer item has', 'newer items have')} come in since.` : ''} Check important points at the source.`
        : 'Put together automatically from counts and matches.';
    writeB.textContent = S.brief ? 'Write a new one with Claude' : 'Write it with Claude';
    writeB.disabled = writing;
    swapB.hidden = !S.brief || writing;
    swapB.textContent = claude ? 'Automatic version' : `Claude’s of ${when(S.brief?.at)}`;
    const d = hasClaude() && !writing && digest(S.items, S.state, S.off, isNew);
    O.cost.textContent = d
      ? `For Claude: ${d.used === d.all ? `all ${num(d.all)} items` : `the newest ${num(d.used)} of ${num(d.all)} items`} are sent to Anthropic with your key, ${estimate(d.text.length)}.`
      : '';
    set(
      O.charts,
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
            S.items.flatMap(x => x.cc),
            c => c,
          ),
          { max: 8 },
        ),
      ),
    );
    swap(
      O.list,
      feedList(
        S.items.filter(x => x.at <= now),
        'newest',
        25,
      ),
    );
  }
  const overEl = h(
    'div',
    O.tiles,
    h(
      'div',
      { class: 'row judgehead' },
      h('h3', { class: 'grow' }, 'Assessment'),
      sayB,
      btn('Copy', () => copy(asText()), 'sm'),
      swapB,
      writeB,
    ),
    O.note,
    O.gaps,
    O.work,
    O.auto,
    O.cost,
    O.charts,
    h('h3', 'Newest'),
    O.list,
  );

  /* ---- the other tabs ---- */
  const legend = () =>
    h(
      'details',
      { class: 'grp' },
      h('summary', 'What the labels mean'),
      h(
        'ul',
        { class: 'list judge' },
        [3, 2, 1, 4, 0].map(c => h('li', h('span', { class: 'how' }, tag(c)), h('span', SURE[c][2]))),
      ),
    );
  const V = {
    new() {
      const l = fresh(),
        miss = missing().filter(m => !m.off),
        never = SRC.filter(([id]) => seen.base && !seen.base.feeds[id] && S.state[id]?.n != null);
      return [
        h(
          'p',
          { class: 'note' },
          seen.base
            ? `${plural(l.length, 'new item')} since ${when(seen.base.at)}, when you were last here.`
            : 'This is your first visit. Come back later and everything that arrived in between is listed here.' +
                (l.length ? ` ${plural(l.length, 'item')} arrived while this page was open.` : ''),
        ),
        miss.length > 0 &&
          h('p', { class: 'err' }, 'Not compared, because there was no answer: ' + miss.map(m => nameOf(m.id)).join(', ') + '.'),
        never.length > 0 &&
          h('p', { class: 'fine' }, `Read for the first time, so nothing to compare: ${never.map(s => s[1]).join(', ')}.`),
        SRC.map(([id, n]) => {
          const f = l.filter(x => x.feed === id);
          return f.length > 0 && [h('h3', `${n}, ${num(f.length)} new`), feedList(f, 'new ' + id, 12)];
        }),
      ];
    },
    links() {
      const G = groups(S.items);
      S.open ||= new Set(G.slice(0, 2).map(g => g.k));
      const all = S.more.get('links') || 30;
      return [
        h(
          'p',
          { class: 'note' },
          'Items of the last three days from different sources that name the same country, or the same person or thing together with a second match. A shared name is a reason to look, not proof of a connection.',
        ),
        !G.length && h('p', { class: 'note' }, 'No links between separate sources right now.'),
        G.slice(0, all).map(g => {
          const d = h(
            'details',
            { class: 'grp', open: S.open.has(g.k) },
            h(
              'summary',
              { 'data-k': 'g ' + g.k },
              g.name,
              h('span', { class: 'cnt' }, `${plural(g.items.length, 'item')}, ${plural(g.srcs.size, 'source')}`),
            ),
            feedList(g.items, 'link ' + g.k),
            h(
              'div',
              { class: 'row', style: { padding: '4px 0 10px' } },
              btn('Put on the graph', () => toGraph(g), 'sm'),
            ),
          );
          d.addEventListener('toggle', () => (d.open ? S.open.add(g.k) : S.open.delete(g.k)));
          return d;
        }),
        G.length > all &&
          h(
            'p',
            { class: 'fine' },
            `Showing the strongest ${num(all)} of ${num(G.length)}. `,
            btn(
              'Show more',
              () => {
                S.more.set('links', all + 50);
                draw();
              },
              'sm',
            ),
          ),
      ];
    },
    alerts() {
      if (!S.words.length) return h('p', { class: 'note' }, 'Add words or countries under “Watch for”.');
      const l = hits(),
        miss = missing().filter(m => !m.off);
      return [
        h(
          'p',
          { class: 'note' },
          `${plural(l.length, 'item matches', 'items match')} ${S.words.map(w => `“${w}”`).join(', ')}. Checked while this page is open. Nothing is sent to you when it is closed.`,
        ),
        miss.length > 0 &&
          h('p', { class: 'err' }, 'Not searched, because there was no answer: ' + miss.map(m => nameOf(m.id)).join(', ') + '.'),
        l.length > 0 &&
          table(
            [
              { t: 'When', f: x => ago(x.at), sort: x => x.at },
              { t: 'What', f: x => h('div', h('b', x.title), isNew(x) && [' ', h('span', { class: 'tag' }, 'New')]) },
              { t: 'Because of', f: x => x.hit.join(', '), sort: x => x.hit.join(', ') },
              { t: 'How sure', f: x => tag(x.c), sort: x => x.c },
              { t: 'Source', f: x => x.src, sort: x => x.src },
            ],
            l,
            { onpick: open1, label: 'Items that match your watch words', max: 100 },
          ),
      ];
    },
    async src() {
      const m = await manifest().catch(() => null),
        live = [...health].filter(([k]) => !k.startsWith('file:'));
      const state = x =>
        !x.ok
          ? [
              h('span', { class: 'tag warn' }, 'Last try failed'),
              h(
                'div',
                { class: 'fine' },
                `${x.error ? x.error.replace(/\.$/, '') + '. ' : ''}The copy of ${when(x.updated)} is still used${x.since ? `. Failing since ${when(x.since)}` : ''}.`,
              ),
            ]
          : isLate(x)
            ? [
                h('span', { class: 'tag warn' }, 'Late'),
                h('div', { class: 'fine' }, 'The scheduled job has not delivered a newer copy.'),
              ]
            : x.late?.length
              ? [
                  h('span', { class: 'tag warn' }, 'Partly old'),
                  h('div', { class: 'fine' }, 'Older copy used for: ' + x.late.join(', ') + '.'),
                ]
              : isOld(x)
                ? [
                    h('span', { class: 'tag' }, `${ago(x.updated).replace(/ ago$/, '')} old`),
                    h('div', { class: 'fine' }, 'The next copy is due. GitHub often starts these jobs hours late.'),
                  ]
                : h('span', { class: 'tag good' }, 'Up to date');
      return [
        legend(),
        h('h3', 'Live sources used in this visit'),
        live.length
          ? table(
              [
                { t: 'Source', f: x => x[0], sort: x => x[0] },
                {
                  t: 'State',
                  f: x =>
                    x[1].ok
                      ? h('span', { class: 'tag good' }, 'Working')
                      : [h('span', { class: 'tag warn' }, 'No answer'), h('div', { class: 'fine' }, x[1].error)],
                  sort: x => (x[1].ok ? 1 : 0),
                },
                { t: 'Answer time', n: 1, f: x => ((x[1].ms || 0) / 1e3).toFixed(1) + ' s', sort: x => x[1].ms || 0 },
                { t: 'Asked', f: x => ago(x[1].at), sort: x => x[1].at },
              ],
              live.sort((a, b) => a[1].ok - b[1].ok || a[0].localeCompare(b[0])),
              { label: 'Live sources' },
            )
          : h('p', { class: 'note' }, 'None yet.'),
        h('h3', 'Copies made on a schedule'),
        h(
          'p',
          { class: 'note' },
          'These sources do not allow direct use in a web page, or are too large. GitHub fetches them and stores a copy with the site. It is asked to do so every hour for the quick ones, but starts only some of these jobs, so the age beside each copy is what counts.',
        ),
        m
          ? table(
              [
                {
                  t: 'Source',
                  f: x => [link(x[1].source, x[1].url), x[1].note && h('div', { class: 'fine' }, x[1].note)],
                  sort: x => x[1].source,
                },
                { t: 'Items', n: 1, f: x => num(x[1].count), sort: x => x[1].count || 0 },
                {
                  t: 'Copied',
                  f: x => [ago(x[1].updated), x[1].asOf && h('div', { class: 'fine' }, 'Data from ' + x[1].asOf)],
                  sort: x => +new Date(x[1].updated),
                },
                { t: 'Refreshed', f: x => rhythm(every(x[1])), sort: x => every(x[1]) },
                {
                  t: 'State',
                  f: x => state(x[1]),
                  sort: x => (!x[1].ok ? 0 : isLate(x[1]) ? 1 : x[1].late?.length ? 2 : isOld(x[1]) ? 3 : 4),
                },
              ],
              Object.entries(m)
                .filter(x => x[1]?.source && !x[1].after) // what is made from another copy is no source of its own
                .sort((a, b) => a[1].source.localeCompare(b[1].source)),
              { label: 'Copies made on a schedule' },
            )
          : h('p', { class: 'err' }, 'The list of copies could not be read. Check the connection and press Check now.'),
        h('p', { class: 'fine' }, hasRelay() ? 'Your relay is set up.' : 'No relay set up. See Settings.'),
      ];
    },
  };
  async function toGraph(g) {
    const D = await import('../inv/desk.js'),
      M = await import('../inv/model.js'),
      l = g.items.slice(0, 14);
    const n = await D.sendToGraph(g.kind === 'c' ? 'country' : 'topic', g.name, { from: 'Fusion Center' });
    for (const x of l)
      M.add(
        x.links?.[0] ? 'url' : 'event',
        x.links?.[0]?.[1] || x.title,
        {
          facts: { Title: x.title, Source: x.src, 'How sure': SURE[x.c][0], Date: when(x.at) },
          url: x.links?.[0]?.[1],
          by: x.src,
        },
        // found by a matching word, so the link is a lead and not a fact
        { node: n, rel: 'named in', c: 1 },
      );
    M.changed();
    if (g.items.length > l.length) toast(`The newest ${l.length} of ${num(g.items.length)} items were added.`);
    location.hash = '#/investigate/graph';
  }
  async function draw() {
    if (sq.value) search();
    if (!S.items.length && S.tab !== 'src') {
      const busy = SRC.some(s => S.state[s[0]]?.busy) || !S.at;
      return set(
        mid,
        busy
          ? spinner('Reading the sources…')
          : [
              h('p', { class: 'err' }, 'Nothing was collected, so nothing can be said about the state of the world.'),
              h(
                'ul',
                gapText(S.state, S.off).map(t => h('li', t)),
              ),
              h('p', { class: 'note' }, 'Check the connection, then press Check now.'),
            ],
      );
    }
    const t = S.tab;
    if (t === 'over') {
      over();
      if (mid.firstChild !== overEl) set(mid, overEl);
      return;
    }
    const v = await V[t]();
    if (t === S.tab) swap(mid, v);
  }

  const tops = {}; // how far each tab was scrolled
  /** Shows a tab, as far down as it was left. */
  async function turnTo(x) {
    if (x === S.tab) return;
    tops[S.tab] = mp.body.scrollTop;
    put('fus.tab', (S.tab = x));
    tb.pick(x);
    await draw();
    if (S.tab === x) mp.body.scrollTop = tops[x] || 0;
  }

  /* ---- analyst ---- */
  const chat = h('div', { class: 'chat', role: 'log', 'aria-label': 'Questions and answers' }),
    ci = h('input', { placeholder: 'Ask about what was collected', 'aria-label': 'Ask the analyst' }),
    how = h('p', { class: 'note' }),
    hist = [];
  const explain = () => {
    how.textContent = hasClaude()
      ? 'Claude answers, using only what was collected here. Your question and the items go to Anthropic with your own key.'
      : 'Answers come from matching and counting what was collected here. Nothing is sent anywhere. With a Claude key in Settings you can ask anything.';
    writeB.disabled = writing;
  };
  async function say(q) {
    q = q.trim();
    if (!q) return;
    if (!S.items.length) return toast('Nothing has been collected yet.');
    if (hasClaude() && claudeBusy())
      return toast('Claude is still writing another answer. Wait for it, or stop it first.', 'bad');
    ci.value = '';
    const m = h('div', { class: 'msg' });
    chat.append(h('div', { class: 'msg me' }, q), m);
    m.scrollIntoView({ block: 'nearest' });
    if (hasClaude()) {
      const r = await run(m, {
        task: `${q}\n\n(Asked at ${new Date().toISOString().slice(0, 16)}Z. Answer in at most 170 words and name the sources.)`,
        data: digest(S.items, S.state, S.off, isNew).text,
        history: hist.slice(-6),
      });
      if (r?.done) hist.push({ role: 'user', content: q }, { role: 'assistant', content: r.text });
    } else {
      const a = analyst(q, {
        items: S.items,
        state: S.state,
        off: S.off,
        fresh: fresh(),
        first: !seen.base,
        since: seen.base?.at,
        countries: land,
      });
      set(
        m,
        h(
          'p',
          { class: 'answer' },
          a?.t || 'I match words and count, and found nothing to match in that question. Name a country, a person or a topic.',
        ),
        a?.gap && h('p', { class: 'err' }, a.gap),
        a?.items?.length > 0 && feedList(a.items, 'say ' + Math.random(), 6),
      );
    }
    m.scrollIntoView({ block: 'nearest' });
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition,
    mic =
      SR &&
      btn('Speak', () => {
        const r = new SR();
        r.lang = 'en-US';
        mic.textContent = 'Listening…';
        mic.disabled = true;
        r.onresult = e => say(e.results[0][0].transcript);
        r.onend = () => {
          mic.textContent = 'Speak';
          mic.disabled = false;
        };
        r.onerror = e =>
          toast(
            e.error === 'not-allowed'
              ? 'The microphone is not allowed for this site. You can change that in the browser’s site settings.'
              : e.error === 'no-speech'
                ? 'Nothing was heard.'
                : 'The microphone did not work.',
            'bad',
          );
        r.start();
      });
  const cp = panel('Analyst', [how, chat], { hide: false });
  cp.classList.add('fill');
  cp.append(
    h(
      'div',
      { class: 'askbox' },
      h(
        'div',
        { class: 'row', style: { gap: '5px' } },
        [
          'What matters most today?',
          'What changed since I was last here?',
          'Any strong earthquakes?',
          'Who is active in ransomware?',
          'Is any source down?',
        ].map(q => btn(q, () => say(q), 'sm')),
      ),
      h(
        'form',
        {
          class: 'row nowrap',
          onsubmit: e => {
            e.preventDefault();
            say(ci.value);
          },
        },
        ci,
        btn('Ask', null, 'hot', { type: 'submit' }),
        mic,
      ),
      mic && h('p', { class: 'fine' }, 'Speak: your browser may send the sound to its maker to turn it into text.'),
    ),
  );
  right.append(cp);
  addEventListener('hb:keys', () => {
    explain();
    if (S.tab === 'over' && S.items.length) over();
  });

  const el = h('div', { class: 'work' }, h('div', { class: 'desk' }, left, h('div', { class: 'stack first' }, mp), right));
  visit();
  watch();
  explain();
  sources();
  draw();
  check();
  whileShown(el, EVERY, () => check());
  whileShown(el, 6e4, () => {
    const was = seen.base?.at;
    visit();
    if (seen.base?.at !== was) draw();
  });
  return {
    el,
    open(sub) {
      if (TABS.some(t => t[0] === sub)) turnTo(sub);
      visit();
      sources();
      if (S.at && Date.now() - S.at > EVERY) check();
      else if (S.at) draw();
    },
  };
}
