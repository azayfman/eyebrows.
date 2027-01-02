// The search of the universe: one field, results while one types, Enter flies there.
import { COMPACT, h, nextId, num, set } from '../../core/dom.js';
import { get as pref, put } from '../../core/store.js';
import { answer, starNumber } from '../names.js';
import { NOTE, kindsFor } from './kinds.js';
import { away } from './words.js';
import { icon } from './icons.js';

const START = ['earth', 'saturn', 'sun', 'milkyway', 'M31', 'M42']; // offered when nothing has been looked for yet

export function makeFind(U, H) {
  const list = h('div', { class: 'ures ug', role: 'listbox', id: nextId(), 'aria-label': 'Results', hidden: true }),
    input = h('input', {
      type: 'search',
      class: 'ufield',
      'aria-label': 'Find anything in the universe',
      role: 'combobox',
      'aria-autocomplete': 'list',
      'aria-expanded': false,
      'aria-controls': list.id,
      autocomplete: 'off',
      spellcheck: 'false',
      enterkeyhint: 'go',
      maxlength: 80,
    }),
    el = h(
      'div',
      { class: 'ufind', role: 'search', 'aria-label': 'Universe' },
      icon('find'),
      input,
      h('kbd', { 'aria-hidden': 'true' }, '/'),
      list,
    );
  // a phone has room for one word only
  const small = matchMedia(COMPACT),
    hint = () => (input.placeholder = small.matches ? 'Find…' : 'Find anything in the universe');
  small.addEventListener('change', hint, { signal: U.life.signal });
  hint();
  // the last line of the list: that something is still on its way, or that there is nothing
  const words = () => input.value.trim(),
    told = h('span'),
    foot = h('p', { class: 'note ufoot', role: 'presentation' }, h('span', { class: 'spin' }), told);
  let rows = [],
    made = null, // the list that is shown: { words, news }
    job = null, // the one that is being made: { words, news, over, end: its promise }
    news = 0, // goes up when more names have come
    bells = [], // who waits for that
    cur = -1,
    byHand = false, // a row was marked with the keys or the mouse
    hold = 0, // until then the rows stay where they are, because somebody is just pointing at one
    late = 0,
    slow = 0,
    asked = null, // the Enter that waits for its answer
    warming = null; // the names that are still being fetched for the first search
  const recent = () => pref('universe.recent', []);
  function row({ item, whole, rank, by: more }) {
    // a row can also lead to a list
    const to = item.list != null,
      el = h(
        'div',
        { class: 'urow' + (to ? ' to' : ''), role: 'option', id: nextId(), 'aria-selected': false, 'data-id': item.id },
        h('i', { style: { '--c': item.colour || '#b9a2e8' } }),
        h('span', { class: 't' }, item.name, more && h('small', more)),
        h('span', { class: 's' }, to ? item.n && num(item.n) : away(U.cam.at, item, U.days())),
      );
    // the field keeps the focus, or its list would close before the press arrives
    el.addEventListener('pointerdown', e => e.preventDefault());
    el.addEventListener('click', () => take(rows.findIndex(r => r.el === el)));
    el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || asked) return;
      hold = Math.max(hold, performance.now() + 800);
      const i = rows.findIndex(r => r.el === el);
      if (i !== cur) mark(i, { byHand: true });
    });
    return { item, el, whole, rank, by: more }; // with what stands beside its name, for when it is kept in the list
  }
  function mark(i, { scroll, byHand: hand = false } = {}) {
    if (rows[cur]) rows[cur].el.setAttribute('aria-selected', false);
    cur = i;
    byHand = hand;
    const r = rows[i];
    r?.el.setAttribute('aria-selected', true);
    r ? input.setAttribute('aria-activedescendant', r.el.id) : input.removeAttribute('aria-activedescendant');
    if (scroll) r?.el.scrollIntoView({ block: 'nearest' });
  }
  const show = yes => {
    list.hidden = !yes;
    input.setAttribute('aria-expanded', yes);
    el.classList.toggle('open', yes);
    if (!yes) mark(-1);
  };
  /** What the last line says: [text, whether something is still going on]. */
  function how() {
    const w = words(),
      none = !rows.length,
      soon = H.loading() || made?.news !== news; // names are on their way, or not in the list yet
    if (!w) return [];
    if (made?.words !== w) return none ? [`Looking for “${w}”…`, true] : [];
    if (asked)
      return [`Still looking for “${w}”: some parts are still loading.${none ? '' : ' You can also choose one of these.'}`, true];
    const lost = U.items.missing(),
      gap = lost.length > 0 && `Not loaded, and so missing here: ${lost.join(', ')}.`;
    if (!none && !made?.none) {
      if (soon) return ['Some parts are still loading, so more may turn up.', true];
      return gap && !rows.some(r => r.whole && r.rank >= 50) ? [gap] : []; // "Mars" is what was meant, with or without them
    }
    if (soon || warming) return [`“${w}” is not here yet. Some parts are still loading.`, true];
    if (H.more()) return [`Nothing here is called “${w}”. Some parts are still loading, so it may turn up in a moment.`, true];
    if (starNumber(w)) return [`No star here has the number “${w}”.${gap ? ' ' + gap : ''}`];
    return [
      `Nothing here is called “${w}”. ${gap || `Try another spelling or a catalogue number${none ? '' : ', or look through the lists'}.`}`,
    ];
  }
  function state() {
    const [text, busy] = how();
    foot.hidden = !text;
    foot.classList.toggle('busy', !!busy);
    told.textContent = text || '';
  }
  /** What was found for other words goes when its successor takes long: nobody should read there what he did not look for. */
  function clear() {
    if (words() && made?.words !== words() && document.activeElement === input) {
      mark(-1);
      rows = [];
      made = null;
      set(list, foot);
      show(true);
    }
    state();
  }
  /** Makes the list for what stands in the field. */
  function look() {
    clearTimeout(late);
    late = 0;
    if (document.activeElement !== input) return;
    const mine = (job = { words: words(), news });
    mine.end = make(mine).finally(() => {
      mine.over = true;
      if (job === mine && mine.news !== news) renew(); // more have come meanwhile
    });
    return mine.end;
  }
  /** What was found, under the names of its kinds. */
  function byKind(got) {
    const groups = new Map(),
      kinds = new Map(U.items.kinds().map(k => [k.id, k.name]));
    for (const x of got) {
      const k = kinds.get(x.item.kind) || 'Other';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(x);
    }
    return [...groups];
  }
  const withKind = item => ({ item, by: H.kindOf(item) });
  /** What the list shows for typed words: [heading, rows] each. Nothing when somebody has typed on meanwhile. */
  async function found(mine) {
    // what is still on its way is not waited for here: the list is made again when it has come
    const got = await U.items.hits(mine.words, 40, () => mine !== job, false);
    if (mine !== job) return null;
    const said = answer(mine.words),
      whole = kindsFor(mine.words, U.items.kinds()).map(k => ({
        item: { id: 'list:' + k.id, list: k.id, name: k.name, n: k.n },
        by: NOTE[k.id],
        whole: true,
        rank: 90,
      })),
      [top] = got;
    if (said) {
      const l = said.ids.map(H.resolve).filter(Boolean);
      return [
        [said.text, l.map(item => ({ ...withKind(item), whole: true, rank: 90 }))],
        ...byKind(got.filter(x => x.whole && !l.includes(x.item))),
      ];
    }
    if (whole.length) {
      // "GPS" and "comets" mean a whole kind, unless one well known thing is called so: the Moon comes before the moons
      const first = top?.whole && top.rank >= 50 ? byKind([top]) : [];
      return [...first, ['Lists', whole], ...byKind(first.length ? got.slice(1) : got)];
    }
    // HD 34 is another star than HD 34085: where no star has this number, Enter leads nowhere. But a letter behind the number says which star
    // of a pair it is: HD 93129 is HD 93129 A, and then come its planets
    if (got.length && starNumber(mine.words) && !got.some(x => x.whole)) {
      const same = got.filter(x => x.begun).sort((a, b) => (b.item.kind === 'star') - (a.item.kind === 'star')),
        other = got.filter(x => !x.begun);
      mine.none = !same.length;
      return [...byKind(same), ['Numbers that begin like it', other]];
    }
    // a few things that only begin like this, and nothing that is called so: perhaps it was meant to be something else
    if (got.length > 3 || got.some(x => x.whole) || H.loading() || warming) return byKind(got);
    const close = (await U.items.close(mine.words)).filter(x => !got.some(y => y.item === x)).map(withKind);
    if (top) {
      const guess = close.length ? [['Did you mean?', close]] : [];
      // "van Maanen" is rather Van Maanen's Star than a slip of an asteroid that hardly anybody knows
      return top.begun && top.item.rank >= (close[0]?.item.rank || 0) ? [...byKind(got), ...guess] : [...guess, ...byKind(got)];
    }
    const on = { item: { id: 'list:', list: '', name: 'Look through the lists of everything' } };
    mine.none = !close.length || starNumber(mine.words); // a slip may be offered, but another number is another star
    return [...(close.length ? [['Did you mean?', close]] : []), ['', [on]]];
  }
  async function make(mine) {
    let groups = [];
    if (mine.words)
      try {
        groups = await found(mine);
      } catch (e) {
        console.error(e);
      }
    else {
      const l = recent().map(H.resolve).filter(Boolean);
      groups = [
        [l.length ? 'Looked for before' : 'For a start', (l.length ? l : START.map(H.resolve).filter(Boolean)).map(withKind)],
      ];
    }
    if (mine !== job) return;
    const again = () => made?.words === mine.words;
    while (mine === job && again() && performance.now() < hold) await new Promise(ok => setTimeout(ok, 100));
    if (mine !== job || document.activeElement !== input) return;
    groups = groups.filter(g => g[1].length);
    const had = again() ? rows : null,
      marked = byHand && had?.[cur];
    // what somebody has marked stays in the list, also when forty others fit better by now
    if (marked && !groups.some(g => g[1].some(x => x.item.id === marked.item.id))) {
      const kind = U.items.kinds().find(k => k.id === marked.item.kind)?.name || 'Other',
        g = groups.find(g => g[0] === kind);
      if (g) g[1].push(marked);
      else groups.push([kind, [marked]]);
    }
    const flat = groups.flatMap(g => g[1]),
      same = r => rows.findIndex(x => x.item.id === r?.item.id);
    made = mine;
    if (had?.length !== flat.length || flat.some((x, i) => x.item.id !== had[i].item.id)) {
      const from = list.scrollTop,
        seen = had && from && had.find(r => r.el.offsetTop + r.el.offsetHeight > from),
        off = seen && from - seen.el.offsetTop,
        chosen = marked;
      rows = flat.map(row);
      let n = 0;
      set(
        list,
        groups.map(([name, l]) => {
          const id = nextId();
          return h(
            'div',
            { role: 'group', 'aria-labelledby': id },
            h('div', { class: 'uhead' + (name.length > 60 ? ' say' : ''), id, hidden: !name }, name),
            l.map(() => rows[n++].el),
          );
        }),
        foot,
      );
      show(true);
      // who has moved on in the list goes on at the same row
      const at = seen && rows[same(seen)],
        i = chosen ? same(chosen) : -1;
      list.scrollTop = at ? at.el.offsetTop + off : 0;
      mark(i >= 0 ? i : rows.length && mine.words && !mine.none ? 0 : -1, { byHand: i >= 0 });
      if (mine.words && (!had || rows[0]?.item.id !== had[0]?.item.id))
        H.tell(
          rows.length && !mine.none
            ? `${rows.length} found. ${rows[0].item.name} first.`
            : H.loading() || warming
              ? 'Nothing yet.'
              : 'Nothing found.',
        );
    }
    state();
  }
  /** More names have come: the list is made once more. */
  function renew() {
    if (list.hidden) return;
    state();
    if (made?.news === news || late || (job && !job.over)) return;
    late = setTimeout(look, 250);
  }
  function arrived() {
    news++;
    for (const f of bells.splice(0)) f();
    renew();
  }
  /** The list goes, with everything that was still being made for it: a search that has not begun must not open it again. */
  function close() {
    clearTimeout(late);
    clearTimeout(slow);
    late = 0;
    job = made = asked = null;
    hold = 0;
    show(false);
  }
  function take(i) {
    const r = rows[i];
    if (!r) return;
    if (r.item.list != null) {
      input.value = '';
      close();
      U.canvas.focus({ preventScroll: true });
      return H.list(r.item.list);
    }
    put('universe.recent', [r.item.id, ...recent().filter(x => x !== r.item.id)].slice(0, 8));
    input.value = '';
    close();
    // the keys fly again at once
    U.canvas.focus({ preventScroll: true });
    H.go(r.item);
  }
  /** More names arrive when somebody looks for something for the first time: then the list is made once more. */
  const warm = () => {
    const mine = (warming = U.items
      .warm()
      .catch(() => {})
      .then(() => {
        if (warming !== mine) return;
        warming = null;
        arrived();
      }));
  };
  /**
   * Waits until the rows are those for the words in the field, for whoever types faster than they come. false when something else
   * was typed or opened meanwhile. Rows that were made for other words are never the answer. newest: with all names that have come.
   */
  async function settled(newest) {
    const w = words(),
      here = () => document.activeElement === input && words() === w,
      fits = () => made?.words === w && (!newest || made.news === news);
    while (here() && !fits()) await (!late && job?.words === w && !job.over ? job.end : look());
    return here();
  }
  /**
   * Enter goes to the first row, but not before it can be the right one: "M1" is the Sombrero Galaxy (M104) until the nebulae have
   * come, and "Paris" an asteroid until the towns have. Things that are as well known as 80 share their name with nothing in another
   * part, so they need not wait.
   */
  async function enter() {
    const w = words();
    if (byHand && made?.words === w) return take(cur);
    if (!w || asked?.words === w) return; // nothing typed and nothing marked leads nowhere
    const mine = (asked = { words: w }),
      here = () => asked === mine && words() === w;
    let until = 0;
    hold = 0;
    setTimeout(() => here() && (clear(), H.tell(`Still looking for ${w}.`)), 150);
    while ((await settled(true)) && here()) {
      const [top] = rows,
        now = performance.now(),
        sure = top?.whole ? top.rank : -1;
      let wait = 0;
      if (H.loading() || (!top && H.more())) wait = Infinity;
      // no town beats a planet or M1, and the mere beginning of a name is not worth a long wait for the towns
      else if (warming && sure < 50) wait = top && sure < 0 && !made?.none ? (until ||= now + 2500) - now : Infinity;
      if (sure >= 80 || wait <= 0) break;
      state();
      await new Promise(ok => {
        bells.push(ok);
        if (wait < Infinity) setTimeout(ok, wait);
      });
    }
    if (!here()) return;
    asked = null;
    state();
    if (!made?.none) take(0);
  }
  input.addEventListener('input', () => {
    clearTimeout(late);
    clearTimeout(slow);
    asked = null;
    byHand = false;
    hold = 0;
    late = setTimeout(look, words() ? 90 : 0);
    slow = setTimeout(clear, 500);
  });
  for (const e of ['more', 'layer', 'complete']) U.on(e, arrived);
  U.on('load', () => {
    if (list.hidden || rows.length || H.more()) return;
    for (const f of bells.splice(0)) f(); // the last file is here, and there is nothing more to wait for
    state();
  });
  // a row that is being pressed must not change under the finger
  for (const [e, ms] of Object.entries({ pointerdown: 4000, pointerup: 400, pointercancel: 400 }))
    list.addEventListener(e, () => (hold = performance.now() + ms));
  input.addEventListener('focus', () => (H.shut(), warm(), look()));
  input.addEventListener('blur', close);
  input.addEventListener('keydown', async e => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key];
    if (step && (rows.length || made?.words !== words())) {
      e.preventDefault();
      asked = null; // whoever goes on choosing takes the Enter back
      if (made?.words !== words() && !(await settled())) return;
      const n = rows.length,
        to = cur < 0 && step === -1 ? n - 1 : cur + step;
      if (n) mark(Math.abs(step) > 1 ? Math.min(n - 1, Math.max(0, to)) : (to + n) % n, { scroll: true, byHand: true });
      state();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      enter();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (input.value) {
        input.value = '';
        asked = null;
        byHand = false;
        look();
      } else U.canvas.focus({ preventScroll: true });
    }
  });
  return { el, focus: () => (input.focus({ preventScroll: true }), input.select()) };
}
