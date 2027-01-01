import {
  COMPACT,
  h,
  set,
  panel,
  btn,
  tabs,
  table,
  link,
  num,
  ago,
  day,
  when,
  plural,
  toast,
  debounce,
  spinner,
  copy,
  safeUrl,
  whileShown,
} from '../core/dom.js';
import { bars, countBy, lineChart } from '../core/charts.js';
import { get as pref, put } from '../core/store.js';
import { health, manifest, hasRelay, recheck, snap } from '../core/net.js';
import { borders, countries } from '../core/geo.js';
import { keepBtn } from '../core/keep.js';
import {
  claudeBusy,
  estimate,
  hasClaude,
  keepText,
  lookNote,
  mayLook,
  needKey,
  price,
  rich,
  run,
  stepsBox,
} from '../core/claude.js';
import { analyst, pickFor } from './analyst.js';
import { collect, together } from './collect.js';
import { isLate, rhythm, rowsOf, supplier } from './copies.js';
import { asNote, briefs, setBriefs, setTalk, talkOf } from './kept.js';
import { countryFinder } from './names.js';
import {
  OLD,
  SRC,
  SURE,
  assess,
  digest,
  gaps,
  gapText,
  nameOf,
  outletOf,
  outlets,
  partOf,
  reach,
  rhythmOf,
  saidBy,
  short,
} from './read.js';
import { byCountry, stories } from './stories.js';
import { toolbox } from './tools.js';
import { note, tell, unseen } from './watch.js';
import { SUBJECTS, canWatch, inOrder, sameWatch, searchItems, searchTerms, subjectsOf, watched } from './words.js';
// Brings the feeds together: what is new, what goes with what, and what matches your watch words.
const EVERY = 15 * 6e4, // how often the sources are asked while this screen is open
  DAY = 864e5,
  TODAY = 12 * 36e5, // so long a briefing may stand in the overview
  AWAY = 30 * 6e4; // gone for longer than this: the next look is a new visit. Reloading the page is not.
const tag = c => h('span', { class: 'tag ' + SURE[c][1], title: SURE[c][2] }, SURE[c][0]);
export async function fusion() {
  const words0 = pref('fus.words', []),
    S = {
      raw: new Map(), // feed -> its items
      items: [], // all that count: what has happened, newest first, then what is planned, soonest first
      back: [], // entries too old or too small to count. The search and the analyst still find them
      told: null, // stories: items of several sources about the same event. Worked out by told() when something shows them
      // feed -> { busy, n, all: how many its source holds when only some are used, at, err, late, from: outlet -> since when its headlines are complete, quiet: newest entry, when old,
      // flown: false when only the launches to come could be read, a time when those that have flown are an older copy }
      state: {},
      at: 0,
      tab: pref('fus.tab', 'over'), // arrange() goes back to the overview when this screen has no such tab
      subject: '',
      words: (Array.isArray(words0) ? words0 : []).filter(canWatch),
      off: new Set(pref('fus.off', [])),
      arrived: new Set(), // came in while this page was open
      lifted: new Set(), // of these, the ones that were there before with a lower alert level
      more: new Map(), // list -> how many entries it shows
      open: null, // opened groups under Links
      briefs: briefs(), // what Claude wrote before, newest first
      brief: null, // the one that can be shown in the overview
      alert: new Set(), // matches that came since the alerts were last looked at, marked while the screen stays open
      show: 'auto',
    };
  // an older one says little about today. It stays under "Earlier briefings"
  if (Date.now() - (S.briefs[0]?.at || 0) < TODAY) S.brief = S.briefs[0];
  const exact = borders().catch(() => {}); // countryAt() reads them
  const land = countryFinder(await countries().catch(() => []));
  await exact;

  /* ---- visits: what was there last time ----
     known: every item seen so far, by source. base: what was known when this visit began. Each source is kept apart, so one
     that fails today does not make all its old items look new tomorrow.
     came: when the items of the last hours came in, noted only while there is a briefing that needs it. The date of an item says
     something else: a launch lies ahead, and a headline of this morning may only arrive now. */
  const KEYS = 4; // raise when keyOf() changes, or a source gives more than before
  const readSeen = () => {
    const v = pref('fus.seen');
    if (!v || Array.isArray(v) || !v.known) return { v: KEYS, known: {}, base: null, last: 0 };
    if (v.v !== KEYS) {
      // these lists were noted under other keys, or without the launches that have flown or the less written about
      // conflict reports. Forgetting them is better than calling
      // all of them new
      const ids = [...(v.v >= 2 ? [] : ['gdacs', 'volcanoes', 'quakes']), ...(v.v === 3 ? [] : ['launches']), 'gdelt'];
      for (const o of [v.known, v.base?.feeds || {}]) for (const id of ids) delete o[id];
      v.v = KEYS;
    }
    return v;
  };
  let seen = readSeen(),
    baseSets = {};
  function visit() {
    seen = readSeen();
    const now = Date.now();
    if (seen.last && now - seen.last > AWAY) {
      seen.base = { at: seen.last, feeds: seen.known };
      S.arrived.clear();
      S.lifted.clear();
    }
    seen.last = now;
    put('fus.seen', seen);
    baseSets = Object.fromEntries(Object.entries(seen.base?.feeds || {}).map(([k, l]) => [k, new Set(l)]));
  }
  const isNew1 = x => (seen.base ? !!baseSets[x.feed] && !baseSets[x.feed].has(x.id0) : S.arrived.has(x.id0)),
    // a quake is also news again when the disaster list has raised an alert for it
    isNew = x => isNew1(x) || (!!x.twin && isNew1(x.twin)),
    /** What is new about an item, or an empty text. */
    newText = x => {
      if (!isNew(x)) return '';
      const up = [x, x.twin].find(y => y?.below && (seen.base ? baseSets[y.feed]?.has(y.below) : S.lifted.has(y.id0)));
      if (!up) return 'New';
      const red = /red/i.test(up.level);
      return red ? 'Raised from orange to red' : 'Raised to orange';
    };
  const fresh = () => inOrder([...S.items, ...S.back.filter(x => x.back === 'old')].filter(isNew));
  /**
   * Notes the items of one source as seen. Gives those that were not there at the last look. rest: keys of more that it holds, which
   * are not shown.
   */
  function learn(id, l, rest = []) {
    seen = { ...readSeen(), base: seen.base };
    const had = seen.known[id],
      old = new Set(had),
      add = had ? l.filter(x => !old.has(x.id0)) : [];
    for (const x of add) {
      S.arrived.add(x.id0);
      if (x.below && old.has(x.below)) S.lifted.add(x.id0);
    }
    // whoever has seen the red alert has seen the orange one: going down again is no news
    const now = [...l.flatMap(x => (x.below ? [x.id0, x.below] : [x.id0])), ...rest];
    seen.known[id] = [...new Set([...now, ...(had || [])])].slice(0, Math.max(700, now.length));
    seen.last = Date.now();
    const from = Math.min(S.brief?.at ?? Infinity, seen.last - TODAY);
    if (writing || S.brief || S.briefs[0]?.at > from)
      seen.came = Object.fromEntries([
        ...Object.entries(seen.came || {}).filter(x => x[1] > from),
        ...add.map(x => [x.id0, seen.last]),
      ]);
    else delete seen.came;
    put('fus.seen', seen);
    return add;
  }

  /* ---- page ---- */
  const left = h('div', { class: 'stack' }),
    mid = h('div'),
    right = h('div', { class: 'stack' }),
    small = matchMedia(COMPACT),
    mp = panel('Fusion Center', mid, { hide: false });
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
    ),
    stamp = h('span', { class: 'fine stamp' }), // when the sources were last asked, for the phone
    srcP = panel('Sources', null, { id: 'fsrc' }),
    wP = panel('Watch for', null, { id: 'fwatch' }),
    schP = panel('Search everything', null, { id: 'fsearch' });
  left.append(srcP, wP, schP);
  const first = h('div', { class: 'stack first' }, mp);
  let tb = h('div');
  let ids = [];
  /** Shows a tab. The address holds it, so that Back, a reload and the next visit find it again. */
  const go = id => {
    turnTo(id);
    location.hash = '#/fusion/' + id;
  };
  /**
   * On a wide screen the search, the watch words, the sources and the analyst stand beside the overview. On a phone they would be six
   * screens further down, so there they are tabs of their own, or part of the tab they belong to.
   */
  function arrange() {
    const c = small.matches,
      list = [
        ['over', 'Overview'],
        c && ['ask', 'Ask'],
        c && ['find', 'Search'],
        c && ['alerts', 'Alerts'],
        ['new', 'Changes'],
        ['links', 'Links'],
        !c && ['alerts', 'Alerts'],
        ['src', 'Sources'],
      ].filter(Boolean);
    ids = list.map(t => t[0]);
    if (!ids.includes(S.tab)) S.tab = 'over';
    const bar = tabs(list, S.tab, go, { of: mid, 'aria-label': 'Fusion Center' });
    if (tb.isConnected) tb.replaceWith(bar);
    else mp.insertBefore(bar, mp.body);
    tb = bar;
    set(mid);
    if (c) {
      left.remove();
      right.remove();
      set(askEl, h('h3', { class: 'vh' }, 'Ask the analyst'), askbox, chat, talkRow, how);
      mp.querySelector('header').append(stamp, checkB);
    } else {
      first.before(left);
      first.after(right);
      stamp.remove();
      srcP.querySelector('header .btn').before(checkB);
      srcP.body.append(srcB);
      wP.body.append(wB);
      schP.body.append(schB);
      cp.body.append(how, chat, talkRow);
      cp.append(askbox);
    }
  }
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
    const file = SRC.find(s => s[0] === id)[4],
      turn = (turns[id] = Symbol()),
      was = S.state[id];
    S.state[id] = { ...was, busy: true };
    sources();
    try {
      const l = await collect(id, land);
      if (turns[id] !== turn) return [];
      const now = Date.now(),
        e = file && (await manifest(6e5).catch(() => null))?.[file],
        main = l.filter(x => !x.back),
        newest = Math.max(0, ...l.map(x => x.at));
      S.raw.set(id, l);
      S.state[id] = {
        n: main.length,
        all: l.rest.length ? l.length + l.rest.length : null,
        old: l.filter(x => x.back === 'old').length,
        quiet: newest && now - newest > OLD ? newest : null,
        at: now,
        late: l.old || (e?.updated && isLate(e) ? e.updated : null),
        from: file === 'news' ? await since(l) : null,
        flown: l.flown,
      };
      return learn(id, l, l.rest);
    } catch (e) {
      // what this source said before stays on screen, with its time
      if (turns[id] === turn) S.state[id] = { ...was, busy: false, err: e.message, tried: Date.now() };
      return [];
    } finally {
      gather();
    }
  }
  /**
   * Since when the headlines of each outlet in this list are complete. Outlets that only stand in the copy, such as the central banks,
   * are not read here and so do not count. A copy made before this was noted only shows how far back it goes.
   */
  async function since(l) {
    const f = (await snap('news').catch(() => null))?.from || {},
      oldest = {};
    for (const x of l) oldest[outletOf(x)] = Math.min(oldest[outletOf(x)] ?? Infinity, x.at);
    return Object.fromEntries(Object.entries(oldest).map(([k, t]) => [k, f[k] || new Date(t).toISOString()]));
  }
  function gather() {
    const l = together(
      [...S.raw].filter(([id]) => !S.off.has(id)).map(r => r[1]),
      land,
    );
    S.items = l.filter(x => !x.back);
    S.back = l.filter(x => x.back);
    S.told = null;
    sources();
    later();
  }
  // grouping the headlines takes a slow phone a moment, so it is done once for all sources that answer together
  const told = () => (S.told ||= stories(S.items));
  let round = 0;
  async function check(ids = SRC.map(s => s[0]).filter(id => !S.off.has(id))) {
    const me = ++round;
    checkB.disabled = true;
    await Promise.all(ids.map(read));
    if (me === round) checkB.disabled = false;
    S.at = Date.now();
    heed();
    sources();
    later();
  }
  /** Tells of matches that were not there at the last look, here or on another screen. */
  function heed() {
    if (!S.words.length || !S.at) return;
    const l = hits(),
      seen = S.tab === 'alerts' && el.isConnected && !document.hidden,
      n = note(l, { seen, whole: !gaps(S.state, S.off).some(m => m.why === 'err' || m.why === 'busy') }).length;
    if (n) tell(n, () => go('alerts'));
  }
  const later = debounce(() => draw(), 300);
  function sources() {
    stamp.textContent = S.at ? `Checked ${ago(S.at)}` : 'Reading…';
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
          !S.off.has(id) &&
            s.quiet &&
            h(
              'p',
              { class: 'fine srcwhy' },
              `No new report since ${day(s.quiet)}. The search and the analyst still find the ${num(s.old)} older ones.`,
            ),
          !S.off.has(id) && !s.err && s.late && h('p', { class: 'fine srcwhy' }, `The newest copy is from ${ago(s.late)}.`),
          !S.off.has(id) && partOf(s) && h('p', { class: 'fine srcwhy' }, `These are ${partOf(s)}.`),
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
  const wi = h('input', {
    placeholder: 'Word, name or country',
    'aria-label': 'Word, name or country to watch for',
    'data-k': 'watch',
  });
  function watch() {
    set(
      wB,
      h(
        'p',
        { class: 'note' },
        'Items that name one of these show under Alerts. Whole words count: “war” does not find “warns”. Put a * at the end to find longer words too, as in “sanction*”. Write abbreviations in capitals: “WHO” does not find “who”.',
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
            if (!S.words.some(w => sameWatch(w, v))) {
              S.words.push(v);
              put('fus.words', S.words);
              noted();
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
                noted();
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
  // in the order of the items. A report about something long ago is an alert as long as it is new here
  const hits = () => watched([...S.items, ...S.back.filter(x => x.back === 'old' && isNew(x))], S.words, land),
    /** The words have changed: what they find now was there before, so it is no new alert. */
    noted = () => S.at && note(hits(), { quiet: true });

  /* ---- lists ---- */
  const toMap = x => {
    location.hash = '#/map/world';
    import('../map/map.js').then(m => {
      const w = m.worldView();
      w.setModule('world'); // opening it later would let go of what is chosen here
      w.select(
        {
          ...x,
          facts: [['When', x.said || when(x.at)], ['How sure', SURE[x.c][0]], ...(x.facts || []).filter(f => f[0] !== 'When')],
          source: x.src,
          back: ['Back to the Fusion Center', '#/fusion/' + S.tab],
          zoomTo: 0, // news are put in the middle of a town or a country
        },
        [x.lon, x.lat],
      );
      w.fly([x.lon, x.lat], 5);
    });
  };
  const open1 = x => {
    if (x.lat != null) return toMap(x);
    const u = safeUrl(x.links?.[0]?.[1]); // it comes from a source, like the address of any other link
    if (u) open(u, '_blank', 'noopener');
  };
  /** An item as a case keeps it. */
  const parcel = async x => {
    const { forCase } = await import('../map/send.js');
    return forCase(
      {
        ...x,
        source: x.src,
        zoomTo: 0,
        facts: [['How sure', SURE[x.c][0]], x.via && ['Passed on by', x.via], ...(x.facts || [])].filter(Boolean),
      },
      x.lat != null && [x.lon, x.lat],
    );
  };
  const saveB = x =>
    keepBtn(() => parcel(x), {
      label: 'Save',
      cls: 'sm ghost',
      a: { 'aria-label': `Save to case: ${short(x.title)}`, title: 'Save to case' },
    });
  const LOOK = { org: ['corporate', 'Look up the company'], domain: ['network', 'Look up the website'] };
  /** Straight on to what the lookups know about the names in it. */
  const lookUps = x =>
    x.names?.length > 0 &&
    h(
      'div',
      { class: 'row lookups' },
      x.names.map(([kind, name]) =>
        btn(
          LOOK[kind][1],
          async () => {
            const { ask } = await import('../inv/desk.js');
            location.hash = '#/investigate/' + LOOK[kind][0];
            ask(LOOK[kind][0], kind, name);
          },
          'sm ghost',
          { title: name },
        ),
      ),
    );
  const newTag = x => {
    const t = newText(x) || (S.alert.has(x.id0) ? 'New' : '');
    return t && [' ', h('span', { class: 'tag' + (t === 'New' ? '' : ' warn') }, t)];
  };
  const entry = x => {
    const inside = [
        h('span', { class: 't' }, short(x.title)),
        h(
          'span',
          { class: 's' },
          tag(x.c),
          ` ${saidBy(x)}, ${x.said || ago(x.at)}${x.lat != null ? ', on the map' : ''}${x.hit ? `, because of ${x.hit.map(w => `“${w}”`).join(' and ')}` : ''}`,
          newTag(x),
        ),
      ],
      a = { class: 'item', 'data-k': x.id0 };
    return h(
      'li',
      { class: 'entry' },
      h(
        'div',
        x.lat != null
          ? h('button', { type: 'button', ...a, onclick: () => toMap(x) }, inside)
          : x.links?.[0]
            ? link(inside, x.links[0][1], a)
            : h('div', a, inside),
        lookUps(x),
      ),
      saveB(x),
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
  const sq = h('input', { type: 'search', placeholder: 'Any words, in every source', 'aria-label': 'Search every source' }),
    so = h('div', { role: 'status' });
  const search = () => {
    const q = sq.value.trim(),
      every = [...S.items, ...S.back],
      terms = searchTerms(q, land, { within: every, typing: true });
    if (q.length < 2 || !terms.length) return set(so);
    const { all, some } = searchItems(S.items, terms),
      old = searchItems(S.back, terms),
      // words that stand nowhere at all, often a typing error
      none = terms.filter(t => !every.some(t.test)),
      quoted = l => l.map(t => `“${t.say}”`).join(' and '),
      trades = terms.filter(t => t.trade),
      begins = terms.filter(t => t.begins),
      miss = missing().filter(m => m.why !== 'late'), // an older copy was searched as well
      many = terms.length > 1,
      head = all.length
        ? `${plural(all.length, 'result')}${many ? ' with all the words' : ''}${all.length > 1 ? ', newest first' : ''}`
        : `Nothing${old.all.length ? ' recent' : ''}${many ? ' has all the words' : ''}`;
    set(
      so,
      h(
        'p',
        { class: 'fine' },
        [
          `${head}.`,
          none.length && many && `No item has ${quoted(none)}.`,
          begins.length > 0 && `Longer words that begin with ${quoted(begins)} count as well.`,
          ...trades.map(t => `“${t.say}” also finds victims in the line of business “${t.trade}”.`),
          miss.length && `${plural(miss.length, 'source')} could not be searched.`,
        ]
          .filter(Boolean)
          .join(' '),
      ),
      all.length > 0 && feedList(all, 'find ' + q, 30),
      old.all.length > 0 && [
        h('h3', `Older or small, ${num(old.all.length)}`),
        h('p', { class: 'fine' }, 'From more than 90 days ago, or earthquakes below M 4.5.'),
        feedList(inOrder(old.all), 'old ' + q, 6),
      ],
      some.length > 0 && [
        h('h3', `With only some of the words, ${num(some.length)}`),
        feedList(some, 'some ' + q, all.length ? 6 : 14),
      ],
      // the last resort, so that the page is never empty while something fits
      !all.length &&
        !old.all.length &&
        !some.length &&
        old.some.length > 0 && [
          h('h3', `Older or small, with only some of the words, ${num(old.some.length)}`),
          feedList(old.some, 'oldsome ' + q, 14),
        ],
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
    pick: h('div', { class: 'chips subj', role: 'group', 'aria-label': 'Subject of the items' }),
    list: h('div'),
    cost: h('p', { class: 'fine' }),
    before: h('details', { class: 'grp', hidden: true }),
  };
  let writing = false,
    failed = false;
  const lines = () => assess(S.items, S.state, S.off, told()),
    missing = () => gaps(S.state, S.off).filter(m => m.why !== 'part');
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
  /** What a briefing is written from: the last three days, longer for lists that say little, and the launches of the coming week. */
  function forBrief() {
    const now = Date.now(),
      l = S.items.filter(x =>
        x.at > now
          ? x.at < now + 7 * DAY
          : now - x.at < (['news', 'aid', 'cyber', 'gdelt', 'ransom', 'quakes', 'launches'].includes(x.feed) ? 3 : 30) * DAY,
      );
    return { ...digest(l, S.state, S.off, isNew, { limit: 200000 }), all: S.items.length };
  }
  async function write() {
    if (!hasClaude()) {
      failed = true;
      set(O.work, needKey('Claude reads the items collected here and writes a short briefing. It uses your own API key.'));
      return over();
    }
    if (claudeBusy()) return toast('Claude is still writing another answer. Wait for it, or stop it first.', 'bad');
    const d = forBrief(),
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
      S.briefs = [S.brief, ...briefs()];
      if (!setBriefs(S.briefs)) toast('This browser has no room to keep the briefing. Save it to a case, or copy it.', 'bad');
    }
    over();
  }
  const briefNote = b => ({
    kind: 'note',
    label: `Briefing of ${when(b.at)}`,
    note: b.text,
    from: 'Claude',
    at: b.at,
    facts: { 'Written from': `${num(b.used)} of ${num(b.all)} items collected until then` },
  });
  /** The briefings written before, folded up. Each opens by itself. */
  function earlier() {
    const l = S.briefs.filter(b => b !== S.brief || S.show !== 'claude');
    O.before.hidden = !l.length;
    swap(
      O.before,
      h('summary', `Earlier briefings, ${num(l.length)}`),
      l.map(b => {
        const d = h(
          'details',
          { class: 'grp' },
          h('summary', { 'data-k': 'b ' + b.at }, h('span', when(b.at)), h('span', { class: 'cnt' }, ago(b.at))),
        );
        d.addEventListener(
          'toggle',
          () =>
            d.append(
              rich(b.text),
              h(
                'div',
                { class: 'row', style: { padding: '8px 0 10px' } },
                keepBtn(() => briefNote(b)),
                btn('Copy', () => copy(b.text), 'sm'),
                btn(
                  'Delete',
                  () => {
                    const had = S.briefs;
                    const put1 = l => {
                      S.briefs = l;
                      setBriefs(l);
                      if (!l.includes(S.brief)) [S.brief, S.show] = [null, 'auto'];
                      over();
                    };
                    put1(had.filter(x => x !== b));
                    toast('The briefing is deleted.', undefined, { t: 'Undo', run: () => put1(had) });
                  },
                  'sm',
                ),
              ),
            ),
          { once: true },
        );
        return d;
      }),
    );
  }
  const saveBrief = h('span'),
    writeB = btn('', write, 'sm hot'),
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
      last = days => S.items.filter(x => x.at <= now && now - x.at < days * DAY),
      miss = gapText(S.state, S.off),
      claude = S.show === 'claude' && S.brief,
      nw = fresh().length,
      up = SRC.filter(s => !S.off.has(s[0]) && S.state[s[0]]?.n != null && !S.state[s[0]].err).length;
    swap(
      O.tiles,
      h(
        'div',
        { class: 'mini' },
        [
          [num(S.items.length), small.matches ? 'items' : 'items collected', ''],
          [num(last(1).length), small.matches ? 'last 24 h' : 'last 24 hours', ''],
          [
            seen.base ? num(nw) : '–',
            'new',
            'new',
            seen.base ? `New since ${when(seen.base.at)}` : 'First visit, nothing to compare yet',
          ],
          [num(told().length), 'stories', 'links', 'Stories in several sources'],
          [num(hits().length), 'alerts', 'alerts', 'Items that match your watch words'],
          [`${up} of ${SRC.length}`, 'sources', 'src', 'Sources that answered'],
        ].map(([v, l, id, title], i) =>
          h(
            'button',
            {
              type: 'button',
              title: title || null,
              'data-k': 'mini-' + i,
              onclick: () => (id ? go(id) : O.pick.scrollIntoView({ block: 'start' })),
            },
            h('b', v),
            h('span', l),
          ),
        ),
      ),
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
    const came = x => seen.came?.[x.id0] > S.brief.at,
      since = claude && S.items.filter(x => came(x) || (x.twin && came(x.twin))).length;
    O.note.textContent = writing
      ? 'Claude is reading what was collected. You can go on looking around.'
      : claude
        ? `Written by Claude on ${when(S.brief.at)} from ${S.brief.used === S.brief.all ? `all ${num(S.brief.all)}` : `${num(S.brief.used)} of ${num(S.brief.all)}`} items collected until then.${since ? ` ${plural(since, 'new item has', 'new items have')} come in since.` : ''} Check important points at the source.`
        : 'Put together automatically from counts and matches. Which headlines belong to one story is worked out from the words they share, and can be wrong.';
    const d = hasClaude() && !writing && forBrief();
    writeB.textContent =
      (S.brief ? 'Write a new one with Claude' : 'Write it with Claude') + (d ? `, ${price(d.text.length)}` : '');
    writeB.disabled = writing;
    swapB.hidden = !S.brief || writing;
    saveBrief.hidden = !claude || writing;
    if (claude && saveBrief.of !== S.brief) {
      saveBrief.of = S.brief;
      set(
        saveBrief,
        keepBtn(() => briefNote(S.brief)),
      );
    }
    earlier();
    swapB.textContent = claude ? 'Automatic version' : `Claude’s of ${when(S.brief?.at)}`;
    O.cost.textContent = d
      ? `For Claude: ${d.used === d.all ? `all ${num(d.all)} items` : `${num(d.used)} of the ${num(d.all)} items, the newest of each list,`} are sent to Anthropic with your key, ${estimate(d.text.length)}.`
      : '';
    const from = outlets(S.state, S.off),
      r = rhythmOf(S.items, from),
      less = reach(from).short;
    set(
      O.charts,
      h(
        'div',
        h('h3', 'Headlines every three hours, last three days'),
        r.whole >= 3
          ? [
              lineChart({ series: [{ name: 'Headlines', color: 'var(--c1)', points: r.points }], height: 130 }),
              h(
                'p',
                { class: 'fine' },
                `Counted from the ${num(r.whole)} of ${num(r.all)} news sources whose headlines are complete for these three days. The others only offer their newest ones.`,
              ),
            ]
          : h(
              'p',
              { class: 'note' },
              'Not enough to draw yet. Most news sources only offer the headlines of the last hours, so a chart would show a rise that is not real. It appears once older headlines have been kept for three days.',
            ),
      ),
      h(
        'div',
        h('h3', 'Countries named most, last three days'),
        bars(
          countBy(
            last(3)
              .filter(x => x.feed !== 'launches')
              .flatMap(x => x.cc),
            c => c,
          ),
          { max: 8, onpick: small.matches ? null : r => find(r[0]) },
        ),
        h(
          'p',
          { class: 'fine' },
          `In all lists except the rocket launches.${less ? ' ' + less : ''}${small.matches ? '' : ' Press a name to see its items.'}`,
        ),
      ),
    );
    swap(
      O.pick,
      [['', 'All'], ...SUBJECTS].map(([id, n]) =>
        h(
          'button',
          {
            type: 'button',
            class: 'chip',
            'aria-pressed': String(S.subject === id),
            'data-k': 'subj-' + id,
            onclick: () => {
              S.subject = id;
              over();
            },
          },
          n,
        ),
      ),
    );
    const l = S.items.filter(x => x.at <= now && (!S.subject || subjectsOf(x).has(S.subject)));
    swap(
      O.list,
      l.length ? feedList(l, 'newest ' + S.subject, 25) : h('p', { class: 'note' }, 'Nothing collected on this subject.'),
    );
  }
  /** Shows a search in its panel. */
  function find(q) {
    sq.value = q;
    search();
    schP.show();
    schP.scrollIntoView({ block: 'nearest' });
    sq.focus({ preventScroll: true });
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
      saveBrief,
      swapB,
      writeB,
    ),
    O.gaps,
    O.work,
    O.auto,
    O.note,
    O.cost,
    O.before,
    O.charts,
    h('h3', 'Newest'),
    O.pick,
    O.list,
  );

  // on a phone held sideways the numbers alone would fill the screen, so there they stand below the assessment
  const low = matchMedia('(max-height: 500px)'),
    place = () => (low.matches ? O.cost.after(O.tiles) : overEl.prepend(O.tiles));
  low.addEventListener('change', place);
  place();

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
        m = missing(),
        names = why =>
          m
            .filter(x => x.why === why)
            .map(x => nameOf(x.id))
            .join(', '),
        late = m.filter(x => x.why === 'late').map(x => `${nameOf(x.id)} (${ago(S.state[x.id].late)})`),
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
        // on a first visit there is nothing to compare with, so nothing is missing from the comparison either
        seen.base && [
          names('err') && h('p', { class: 'err' }, `Not compared, because there was no answer: ${names('err')}.`),
          names('busy') && h('p', { class: 'fine' }, `Still being read: ${names('busy')}.`),
          late.length > 0 &&
            h('p', { class: 'fine' }, `Compared only up to an older copy, because there is no newer one: ${late.join(', ')}.`),
        ],
        never.length > 0 &&
          h('p', { class: 'fine' }, `Read for the first time, so nothing to compare: ${never.map(s => s[1]).join(', ')}.`),
        SRC.map(([id, n]) => {
          const f = l.filter(x => x.feed === id);
          return f.length > 0 && [h('h3', `${n}, ${num(f.length)} new`), feedList(f, 'new ' + id, 12)];
        }),
      ];
    },
    links() {
      const G = told(),
        C = byCountry(S.items);
      S.open ||= new Set(G.slice(0, 2).map(g => g.k));
      const group = g => {
          const d = h(
            'details',
            { class: 'grp', open: S.open.has(g.k) },
            h(
              'summary',
              { 'data-k': 'g ' + g.k },
              h('span', short(g.name)),
              h('span', { class: 'cnt' }, `${plural(g.items.length, 'item')}, ${plural(g.srcs.size, 'source')}`),
            ),
            feedList(g.items, 'link ' + g.k),
            h(
              'div',
              { class: 'row', style: { padding: '4px 0 10px' } },
              btn('Add to graph', () => toGraph(g), 'sm'),
            ),
          );
          d.addEventListener('toggle', () => (d.open ? S.open.add(g.k) : S.open.delete(g.k)));
          return d;
        },
        some = (l, id, n) => {
          const all = S.more.get(id) || n;
          return [
            l.slice(0, all).map(group),
            l.length > all &&
              h(
                'p',
                { class: 'fine' },
                `Showing the biggest ${num(all)} of ${num(l.length)}. `,
                btn(
                  'Show more',
                  () => {
                    S.more.set(id, all + 50);
                    draw();
                  },
                  'sm',
                ),
              ),
          ];
        };
      return [
        h('h3', `Stories in several sources, ${num(G.length)}`),
        h(
          'p',
          { class: 'note' },
          'Items collected from the last three days that seem to be about the same event: headlines that share several rare words or names, and what other lists say about it. This is worked out by a computer. It is a reason to look, not proof.',
        ),
        G.length ? some(G, 'links', 20) : h('p', { class: 'note' }, 'No story in more than one source right now.'),
        h('h3', `By country, ${num(C.length)}`),
        h(
          'p',
          { class: 'note' },
          'Everything collected from the last three days that names a country. These items need not have anything to do with each other.',
        ),
        some(C, 'lands', 12),
      ];
    },
    alerts() {
      // on a phone the box for the words stands right here
      const box = small.matches && [h('h3', 'Watch for'), wB];
      if (!S.words.length)
        return [
          box,
          h(
            'p',
            { class: 'note' },
            small.matches ? 'Add a word or a country above.' : 'Add words or countries under “Watch for”.',
          ),
        ];
      const l = hits(),
        m = missing(),
        none = m.filter(x => x.why === 'err').map(x => nameOf(x.id)),
        late = m.filter(x => x.why === 'late').map(x => `${nameOf(x.id)} (${ago(S.state[x.id].late)})`);
      if (S.at) {
        for (const id of unseen()) S.alert.add(id);
        note(l, { seen: true });
      }
      return [
        box,
        h(
          'p',
          { class: 'note', style: { marginTop: '8px' } },
          `${plural(l.length, 'item matches', 'items match')} ${S.words.map(w => `“${w}”`).join(', ')}. The sources are asked every 15 minutes while Highbrow is open, on every screen, and the button of the Fusion Center shows how many matches are new. Nothing is sent to you when it is closed.`,
        ),
        none.length > 0 && h('p', { class: 'err' }, `Not searched, because there was no answer: ${none.join(', ')}.`),
        late.length > 0 &&
          h('p', { class: 'fine' }, `Searched in an older copy, because there is no newer one: ${late.join(', ')}.`),
        l.length > 0 && small.matches && feedList(l, 'alerts', 14),
        l.length > 0 &&
          !small.matches &&
          table(
            [
              { t: 'When', f: x => ago(x.at), sort: x => x.at },
              { t: 'What', f: x => h('div', h('b', x.title), newTag(x), lookUps(x)) },
              { t: 'Because of', f: x => x.hit.join(', '), sort: x => x.hit.join(', ') },
              { t: 'How sure', f: x => tag(x.c), sort: x => x.c },
              { t: 'Source', f: x => saidBy(x), sort: x => x.src },
              { t: '', f: saveB },
            ],
            l,
            { onpick: open1, label: 'Items that match your watch words', max: 100 },
          ),
      ];
    },
    async src() {
      const m = await manifest().catch(() => null),
        live = [...health]
          .filter(([k]) => !k.startsWith('file:'))
          .map(([name, x]) => ({
            name,
            x,
            state: x.ok ? [4, 'Working', 'good', ''] : [0, 'No answer', 'warn', x.error],
            took: `${((x.ms || 0) / 1e3).toFixed(1)} s`,
          }))
          .sort((a, b) => a.state[0] - b.state[0] || a.name.localeCompare(b.name)),
        copies = m && rowsOf(m),
        word = s => h('span', { class: 'tag ' + s[2] }, s[1]),
        why = s => s[3] && h('div', { class: 'fine' }, s[3]),
        about = e => e.note && h('details', { class: 'fine folded' }, h('summary', 'About this copy'), e.note),
        // on a phone the state stands in front of the name, and the numbers below it
        lines = (l, f) =>
          h(
            'ul',
            { class: 'list states' },
            l.map(r => h('li', h('div', { class: 'top' }, word(r.state), h('b', r.name)), why(r.state), f(r))),
          ),
        bad = copies?.filter(r => r.state[0] < 3).length;
      return [
        small.matches && [h('h3', 'What is collected'), srcB],
        legend(),
        h('h3', 'Live sources used in this visit'),
        !live.length
          ? h('p', { class: 'note' }, 'None yet.')
          : small.matches
            ? lines(live, r => h('div', { class: 'fine' }, `Asked ${ago(r.x.at)}, answered in ${r.took}`))
            : table(
                [
                  { t: 'Source', f: r => r.name, sort: r => r.name },
                  { t: 'State', f: r => [word(r.state), why(r.state)], sort: r => r.state[0] },
                  { t: 'Answer time', n: 1, f: r => r.took, sort: r => r.x.ms || 0 },
                  { t: 'Asked', f: r => ago(r.x.at), sort: r => r.x.at },
                ],
                live,
                { label: 'Live sources' },
              ),
        h('h3', 'Copies made on a schedule'),
        h(
          'p',
          { class: 'note' },
          'These sources do not allow direct use in a web page, or are too large. GitHub fetches them and stores a copy with the site. It is asked to do so every hour for the quick ones, but starts only some of these jobs, so the age beside each copy is what counts.' +
            (copies
              ? ` ${bad ? `${plural(bad, 'copy has', 'copies have')} trouble now and ${bad > 1 ? 'stand' : 'stands'} first.` : 'None has trouble now.'}`
              : ''),
        ),
        !copies
          ? h('p', { class: 'err' }, 'The list of copies could not be read. Check the connection and press Check now.')
          : small.matches
            ? lines(copies, ({ e }) => [
                h(
                  'div',
                  { class: 'fine' },
                  `${plural(e.count, 'item')}, copied ${ago(e.updated)}, ${rhythm(e)}${e.asOf ? `. Data from ${day(e.asOf)}` : ''}`,
                ),
                supplier(e),
                about(e),
              ])
            : table(
                [
                  { t: 'What', f: r => [h('b', r.name), supplier(r.e), about(r.e)], sort: r => r.name },
                  { t: 'State', f: r => [word(r.state), why(r.state)], sort: r => r.state[0] },
                  { t: 'Items', n: 1, f: r => num(r.e.count), sort: r => r.e.count || 0 },
                  {
                    t: 'Copied',
                    f: r => [
                      ago(r.e.updated),
                      h('div', { class: 'fine' }, rhythm(r.e)),
                      r.e.asOf && h('div', { class: 'fine' }, 'Data from ' + day(r.e.asOf)),
                    ],
                    sort: r => +new Date(r.e.updated),
                  },
                ],
                copies,
                { label: 'Copies made on a schedule' },
              ),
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
    offer();
    // these two stay as they are while somebody types or reads in them
    if (S.tab === 'ask' || S.tab === 'find') {
      const el = S.tab === 'ask' ? askEl : schB;
      if (mid.firstChild !== el) set(mid, el);
      return;
    }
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

  const tops = {}, // how far each tab was scrolled
    roll = () => (small.matches ? first.parentElement : mp.body); // on a phone the whole screen moves, not the panel
  /** Shows a tab, as far down as it was left. */
  async function turnTo(x) {
    if (x === S.tab) return;
    tops[S.tab] = roll().scrollTop;
    put('fus.tab', (S.tab = x));
    tb.pick(x);
    await draw();
    if (S.tab === x) roll().scrollTop = tops[x] || 0;
  }

  /* ---- analyst ---- */
  const chat = h('div', { class: 'chat', role: 'log', 'aria-label': 'Questions and answers' }),
    ci = h('input', { placeholder: 'Ask about what was collected', 'aria-label': 'Ask the analyst' }),
    how = h('p', { class: 'note' }),
    // the talk with Claude: earlier turns and the material they were about
    talk = { hist: [], items: [], ids: new Set(), data: '', at: 0 },
    said = talkOf(), // the conversation as it is kept for the next visit, see kept.js
    talkRow = h('div', { class: 'row talkrow' }),
    asked = (q, at) => `${q}\n\n(Asked at ${new Date(at).toISOString().slice(0, 16)}Z.)`;
  /** One question with its answers, out of an earlier visit. */
  const past = x =>
    h(
      'div',
      { class: 'turn' },
      h('div', { class: 'msg me' }, x.q),
      h(
        'div',
        { class: 'msg' },
        h('p', { class: 'fine' }, `Asked on ${when(x.at)}`),
        x.t && h('p', { class: 'answer' }, x.t),
        x.gap && h('p', { class: 'err' }, x.gap),
        x.items?.length > 0 && feedList(x.items, 'was ' + x.at, 6),
        x.claude &&
          h(
            'div',
            { class: x.t ? 'viaclaude' : null },
            rich(x.claude.text),
            stepsBox(x.claude.steps),
            h('p', { class: 'fine' }, `By Claude. ${x.claude.bill || ''}`),
          ),
      ),
    );
  /** Keeps the conversation, and offers what can be done with it. */
  function keepTalk() {
    setTalk(said);
    talkRow.hidden = !said.length;
    set(
      talkRow,
      keepBtn(
        () => ({
          kind: 'note',
          label: `Questions about the news, ${when(said[0].at)}`,
          note: asNote(said),
          from: 'Fusion Center',
          at: said[0].at,
        }),
        { label: 'Save the conversation to the case' },
      ),
      btn('New conversation', startOver, 'sm'),
    );
  }
  function startOver() {
    if (chat.querySelector('[aria-busy]')) return toast('Claude is still writing. Wait for it, or stop it first.', 'bad');
    const had = said.splice(0),
      seen = [...chat.childNodes],
      was = { ...talk };
    set(chat);
    Object.assign(talk, { hist: [], items: [], ids: new Set(), data: '', at: 0 });
    keepTalk();
    offer();
    ready.open = true;
    toast('A new conversation begins. The one before is gone.', undefined, {
      t: 'Undo',
      run: () => {
        said.unshift(...had);
        chat.prepend(...seen);
        talk.hist.unshift(...was.hist);
        if (!talk.data) Object.assign(talk, { items: was.items, ids: was.ids, data: was.data, at: was.at });
        keepTalk();
        offer();
      },
    });
  }
  const explain = () => {
    how.textContent = hasClaude()
      ? 'Ask is free: it matches and counts what was collected here, and sends nothing. Claude can answer as well. It then reads the items that fit your question, which go to Anthropic with your own key, at the price on the button.'
      : 'Answers come from matching and counting what was collected here. Nothing is sent anywhere. With a Claude key in Settings you can ask anything.';
    writeB.disabled = writing;
    offer();
  };
  const view = () => ({
    items: S.items,
    back: S.back,
    told: told(),
    state: S.state,
    off: S.off,
    fresh: fresh(),
    first: !seen.base,
    since: seen.base?.at,
    countries: land,
  });
  /** What Claude gets for one question, and what that costs. Material it has read in the last minutes is not sent anew. */
  function material(q) {
    const l = pickFor(q, view()),
      again = talk.hist.length > 0 && !!talk.data && l.every(x => talk.ids.has(x.id0)),
      prices = (data, o) => ({ cost: price(data.length, o), most: lookNote(data.length, o) });
    if (again) return { ...talk, ...prices(talk.data, { again: Date.now() - talk.at < 4.5 * 6e4, written: 1500 }) };
    const items = [...new Set([...l, ...(talk.hist.length ? talk.items : [])])].slice(0, 200),
      data = digest(items, S.state, S.off, isNew, {
        head: `Picked out for this question: ${num(items.length)} of the ${num(S.items.length)} items collected. Say so when the answer would need more.\nCounted from all of them:\n${lines()
          .map(l => `- ${SURE[l[0]][0]}: ${l[1]}`)
          .join('\n')}`,
      }).text;
    return { items, ids: new Set(items.map(x => x.id0)), data, ...prices(data, { written: 1500 }) };
  }
  /**
   * Keeps the start of an answer in sight while it is being written: as far up as it goes, with the Stop button in view, and at the
   * top once it is long enough. Whoever scrolls in the meantime is left alone. Gives a function that ends it.
   */
  let letGo = () => {};
  function follow(el) {
    letGo();
    const box = small.matches ? first.parentElement : cp.body, // on a phone the whole screen moves, not the panel
      place = () => {
        const over = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
        box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - over;
      },
      size = new ResizeObserver(place),
      hands = ['wheel', 'touchmove', 'pointerdown', 'keydown'],
      stop = () => {
        size.disconnect();
        for (const t of hands) box.removeEventListener(t, stop);
      };
    for (const t of hands) box.addEventListener(t, stop, { passive: true });
    size.observe(el);
    size.observe(box);
    place();
    letGo = stop;
    return stop;
  }
  const askC = btn('', () => say(ci.value, true), 'sm'),
    askMost = h('p', { class: 'fine' }),
    askRow = h('div', { class: 'askc' }, askC, askMost);
  /** The price on the button is that of the question in the box. */
  function offer() {
    const on = hasClaude() && S.items.length > 0;
    askRow.hidden = !on;
    if (!on) return;
    const m = material(ci.value || 'What matters most today?');
    askC.textContent = `Ask Claude instead, ${m.cost}`;
    askMost.textContent = m.most;
  }
  ci.addEventListener('input', debounce(offer, 300));
  /** What was collected, for the searches of Claude. */
  const collected = {
    items: () => [...S.items, ...S.back],
    land,
    isNew,
    gaps: () => gapText(S.state, S.off),
  };
  /** rec: the turn as it is kept. m: where the answer goes. turn: what should stand at the top of the box with it. */
  async function claude(rec, m, turn = m) {
    if (claudeBusy()) return toast('Claude is still writing another answer. Wait for it, or stop it first.', 'bad');
    const { q } = rec,
      now = Date.now(),
      d = material(q),
      answer = run(m, {
        task: `${asked(q, now)} Answer in at most 170 words and name the sources.`,
        data: d.data,
        history: talk.hist.slice(-6),
        tools: mayLook() && toolbox(collected),
      }),
      end = follow(turn),
      r = await answer;
    // once more when the finished answer has its full size
    requestAnimationFrame(() => requestAnimationFrame(end));
    if (r?.done) {
      talk.hist.push({ role: 'user', content: asked(q, now) }, { role: 'assistant', content: r.text });
      Object.assign(talk, { items: d.items, ids: d.ids, data: d.data, at: Date.now() });
    }
    const text = keepText(r);
    if (text) rec.claude = { text, done: r.done, at: now, steps: r.steps, bill: m.querySelector('.bill')?.textContent };
    if (text && said.includes(rec)) keepTalk();
    offer();
  }
  async function say(q, paid = false) {
    q = q.trim();
    if (!q) return paid ? toast('Type a question first.') : undefined;
    if (!S.items.length) return toast('Nothing has been collected yet.');
    if (paid && claudeBusy()) return toast('Claude is still writing another answer. Wait for it, or stop it first.', 'bad');
    ci.value = '';
    ready.open = false; // the ready-made questions make room for the answers
    const m = h('div', { class: 'msg' }),
      turn = h('div', { class: 'turn' }, h('div', { class: 'msg me' }, q), m);
    chat.append(turn);
    const rec = { q, at: Date.now() };
    said.push(rec);
    if (paid) {
      keepTalk();
      return claude(rec, m, turn);
    }
    letGo(); // the newest answer is the one to read
    let a;
    try {
      a = analyst(q, view());
    } catch (e) {
      console.error(e); // never a question without an answer
      a = {
        t: 'I could not work out that question. Please ask it in other words, for example with a full date or without short forms.',
      };
    }
    const t =
        a?.t || 'I match words and count, and found nothing to match in that question. Name a country, a person or a topic.',
      ai = h('div', { class: 'viaclaude' });
    Object.assign(rec, { t, gap: a?.gap, items: a?.items });
    keepTalk();
    set(
      m,
      h('p', { class: 'answer' }, t),
      a?.gap && h('p', { class: 'err' }, a.gap),
      a?.items?.length > 0 && feedList(a.items, 'say ' + Math.random(), 6),
      hasClaude() && [
        h(
          'div',
          { class: 'row' },
          btn(
            `Ask Claude, ${material(q).cost}`,
            e => {
              if (claudeBusy()) return toast('Claude is still writing another answer. Wait for it, or stop it first.', 'bad');
              e.currentTarget.parentElement.remove();
              claude(rec, ai);
            },
            'sm',
          ),
        ),
        ai,
      ],
    );
    offer();
    // the start of a long answer matters, not its end
    if (!small.matches) chat.parentElement.scrollTo?.({ top: turn.offsetTop - chat.offsetTop, behavior: 'smooth' });
    else turn.scrollIntoView({ block: 'start' });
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
  const ready = h(
      'details',
      { class: 'grp ready', open: true },
      h('summary', 'Ready-made questions'),
      h(
        'div',
        { class: 'row' },
        [
          'What matters most today?',
          'What changed since I was last here?',
          'Any strong earthquakes?',
          'Who is active in ransomware?',
          'When is the next rocket launch?',
          'Is any source down?',
        ].map(q => btn(q, () => say(q), 'sm')),
      ),
    ),
    askbox = h(
      'div',
      { class: 'askbox' },
      ready,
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
      askRow,
      mic && h('p', { class: 'fine' }, 'Speak: your browser may send the sound to its maker to turn it into text.'),
    ),
    askEl = h('div', { class: 'asktab' }),
    cp = panel('Analyst', null, { hide: false });
  cp.classList.add('fill');
  right.append(cp);
  addEventListener('hb:keys', () => {
    explain();
    if (S.tab === 'over' && S.items.length) over();
  });

  const el = h('div', { class: 'work fus' }, h('div', { class: 'desk' }, first));
  visit();
  arrange();
  small.addEventListener('change', () => {
    arrange();
    draw();
  });
  set(chat, said.map(past));
  for (const x of said)
    if (x.claude?.done)
      talk.hist.push({ role: 'user', content: asked(x.q, x.claude.at) }, { role: 'assistant', content: x.claude.text });
  ready.open = !said.length;
  keepTalk();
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
      if (ids.includes(sub)) turnTo(sub);
      visit();
      sources();
      // the watch on the other screens may have found something that is not here yet
      if (S.at && (Date.now() - S.at > EVERY || [...unseen()].some(i => !S.items.some(x => x.id0 === i)))) check();
      else if (S.at) draw();
    },
  };
}
