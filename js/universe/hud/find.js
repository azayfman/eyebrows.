// The search of the universe: one field, results while one types, Enter flies there.
import { COMPACT, h, nextId, set } from '../../core/dom.js';
import { get as pref, put } from '../../core/store.js';
import { gap, say } from './words.js';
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
  function row({ item, whole, rank }, more) {
    const pl = item.at(U.days()),
      el = h(
        'div',
        { class: 'urow', role: 'option', id: nextId(), 'aria-selected': false },
        h('i', { style: { '--c': item.colour || '#b9a2e8' } }),
        h('span', { class: 't' }, item.name, more && h('small', more)),
        h('span', { class: 's' }, pl ? say(gap(U.cam.at, item, U.days())) : 'place not known now'),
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
    return { item, el, whole, rank };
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
    if (!none) return soon ? ['Some parts are still loading, so more may turn up.', true] : [];
    if (soon || warming) return [`“${w}” is not here yet. Some parts are still loading.`, true];
    if (H.more()) return [`Nothing here is called “${w}”. Some parts are still loading, so it may turn up in a moment.`, true];
    return [`Nothing here is called “${w}”. Try another spelling or a catalogue number.`];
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
  async function make(mine) {
    let got,
      head = '';
    if (mine.words) {
      try {
        // what is still on its way is not waited for here: the list is made again when it has come
        got = await U.items.hits(mine.words, 40, () => mine !== job, false);
        if (mine !== job) return;
        if (!got.length && !H.loading() && !warming) {
          got = (await U.items.close(mine.words)).map(item => ({ item }));
          if (got.length) head = 'Did you mean?';
        }
      } catch (e) {
        console.error(e);
        got = [];
      }
    } else {
      got = recent().map(H.resolve).filter(Boolean);
      head = got.length ? 'Looked for before' : 'For a start';
      if (!got.length) got = START.map(H.resolve).filter(Boolean);
      got = got.map(item => ({ item }));
    }
    const again = () => made?.words === mine.words;
    while (mine === job && again() && performance.now() < hold) await new Promise(ok => setTimeout(ok, 100));
    if (mine !== job || document.activeElement !== input) return;
    const groups = new Map();
    for (const x of got) {
      const k = head || U.items.kinds().find(y => y.id === x.item.kind)?.name || 'Other';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push([x, x.by || (head && H.kindOf(x.item))]);
    }
    const flat = [...groups.values()].flat(),
      had = again() ? rows : null,
      same = r => rows.findIndex(x => x.item.id === r?.item.id);
    made = mine;
    if (had?.length !== flat.length || flat.some(([x], i) => x.item.id !== had[i].item.id)) {
      const from = list.scrollTop,
        seen = had && from && had.find(r => r.el.offsetTop + r.el.offsetHeight > from),
        off = seen && from - seen.el.offsetTop,
        chosen = byHand && had?.[cur];
      rows = flat.map(x => row(...x));
      let n = 0;
      set(
        list,
        [...groups].map(([name, l]) => {
          const id = nextId();
          return h(
            'div',
            { role: 'group', 'aria-labelledby': id },
            h('div', { class: 'uhead', id }, name),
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
      mark(i >= 0 ? i : rows.length && mine.words ? 0 : -1, { byHand: i >= 0 });
      if (mine.words && (!had || rows[0]?.item.id !== had[0]?.item.id))
        H.tell(
          rows.length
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
    let until = 0; // the names of towns are not waited for for ever
    hold = 0;
    setTimeout(() => here() && (clear(), H.tell(`Still looking for ${w}.`)), 150);
    while ((await settled(true)) && here()) {
      const [top] = rows,
        sure = top?.whole ? top.rank : -1,
        parts = H.loading() || (!top && H.more());
      if (sure >= 80) break;
      // no town beats a planet or M1. Words that are only the beginning of a name are not worth a long wait for the towns
      if (
        !parts &&
        !(warming && sure < 50 && performance.now() < (until ||= performance.now() + (top && sure < 0 ? 2500 : 15e3)))
      )
        break;
      state();
      await new Promise(ok => {
        bells.push(ok);
        if (!parts) setTimeout(ok, until - performance.now());
      });
    }
    if (!here()) return;
    asked = null;
    state();
    take(0);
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
