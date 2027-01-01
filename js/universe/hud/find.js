// The search of the universe: one field, results while one types, Enter flies there.
import { COMPACT, h, nextId, set } from '../../core/dom.js';
import { get as pref, put } from '../../core/store.js';
import { key } from '../names.js';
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
  let rows = [],
    made = null, // the words that these rows were made for
    cur = -1,
    turn = 0,
    late = 0,
    job = null, // the list that is being made: { words, end: its promise }
    warming = null; // the names that are still being fetched for the first search
  const recent = () => pref('universe.recent', []);
  function row(item, more) {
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
    el.addEventListener('pointermove', () => mark(rows.findIndex(r => r.el === el)));
    return { item, el };
  }
  function mark(i, scroll) {
    if (rows[cur]) rows[cur].el.setAttribute('aria-selected', false);
    cur = i;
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
  /** Makes the list for what stands in the field. */
  function look() {
    clearTimeout(late);
    late = 0;
    if (document.activeElement !== input) return;
    const words = input.value.trim();
    job = { words, end: make(words, ++turn) };
    return job.end;
  }
  async function make(words, mine) {
    let got,
      head = '';
    const by = new Map(); // says why something was found when its name does not
    if (words) {
      try {
        const hits = await U.items.hits(words, 40, () => mine !== turn);
        if (mine !== turn) return;
        for (const h of hits) if (h.by) by.set(h.item, h.by);
        got = hits.map(h => h.item);
        if (!got.length) {
          got = await U.items.close(words);
          if (got.length) head = 'Did you mean?';
        }
      } catch (e) {
        console.error(e);
        got = [];
      }
      if (mine !== turn || document.activeElement !== input) return;
    } else {
      got = recent().map(H.resolve).filter(Boolean);
      head = got.length ? 'Looked for before' : 'For a start';
      if (!got.length) got = START.map(H.resolve).filter(Boolean);
    }
    const groups = new Map();
    for (const x of got) {
      const k = head || U.items.kinds().find(y => y.id === x.kind)?.name || 'Other';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(row(x, by.get(x) || (head && H.kindOf(x))));
    }
    rows = [...groups.values()].flat();
    made = words;
    set(
      list,
      [...groups].map(([name, l]) => {
        const id = nextId();
        return h(
          'div',
          { role: 'group', 'aria-labelledby': id },
          h('div', { class: 'uhead', id }, name),
          l.map(r => r.el),
        );
      }),
      !rows.length &&
        h(
          'p',
          { class: 'note', role: 'presentation' },
          `Nothing here is called “${words}”.`,
          H.more()
            ? ' Some parts are still loading, so it may turn up in a moment.'
            : ' Try another spelling or a catalogue number.',
        ),
    );
    show(true);
    list.scrollTop = 0;
    mark(rows.length && words ? 0 : -1);
    if (words) H.tell(rows.length ? `${rows.length} found. ${rows[0].item.name} first.` : 'Nothing found.');
  }
  /** The list goes, with everything that was still being made for it: a search that has not begun must not open it again. */
  function close() {
    clearTimeout(late);
    late = 0;
    turn++;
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
      .then(more => more && !list.hidden && input.value.trim() && cur < 1 && look())
      .catch(() => {})
      .then(() => warming === mine && (warming = null)));
  };
  /**
   * Waits until the rows are those for the words in the field, for whoever types faster than they come. false when something else
   * was typed or opened meanwhile. Rows that were made for other words are never the answer.
   */
  async function settled() {
    const words = input.value.trim(),
      here = () => document.activeElement === input && input.value.trim() === words;
    while (here() && made !== words) await (!late && job?.words === words ? job.end : look());
    return here();
  }
  async function enter() {
    if (!(await settled())) return;
    const words = made,
      top = rows[0]?.item,
      sure = top?.rank >= 50 && [top.name, top.id, ...(top.also || [])].some(n => key(n) === key(words));
    // "Paris" is an asteroid until the cities have come, so the first search gives them a moment. None of them beats a planet or M1
    if (words && warming && cur < 1 && !sure) {
      await Promise.race([warming, new Promise(ok => setTimeout(ok, 2500))]);
      if (input.value.trim() !== words || !(await settled())) return;
    }
    // nothing typed and nothing marked leads nowhere
    if (words || cur >= 0) take(Math.max(0, cur));
  }
  input.addEventListener('input', () => {
    clearTimeout(late);
    late = setTimeout(look, input.value.trim() ? 90 : 0);
  });
  // what was not there a moment ago may have come
  for (const e of ['more', 'layer']) U.on(e, () => !list.hidden && !rows.length && !late && (late = setTimeout(look, 300)));
  input.addEventListener('focus', () => (H.shut(), warm(), look()));
  input.addEventListener('blur', close);
  input.addEventListener('keydown', async e => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key];
    if (step && (rows.length || made !== input.value.trim())) {
      e.preventDefault();
      if (made !== input.value.trim() && !(await settled())) return;
      const n = rows.length,
        to = cur < 0 && step === -1 ? n - 1 : cur + step;
      if (n) mark(Math.abs(step) > 1 ? Math.min(n - 1, Math.max(0, to)) : (to + n) % n, true);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      enter();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (input.value) {
        input.value = '';
        look();
      } else U.canvas.focus({ preventScroll: true });
    }
  });
  return { el, focus: () => (input.focus({ preventScroll: true }), input.select()) };
}
