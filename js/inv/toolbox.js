import { h, set, panel, btn, link, toast, plural, num, fold, debounce, ago, spinner, safeUrl, compact } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { snap } from '../core/net.js';
// The tool directory: other people's tools for open research, sorted, with a search. Only links; nothing is asked from here.
// A row: [name, address, text, group, subgroup, marks, [[group, subgroup], ...] when it stands under more subjects].
const MARKS = [
    [1, 'Needs an account'],
    [2, 'Paid', 'warn'],
    [4, 'Partly paid'],
    [8, 'To install'],
    [16, 'Fill in the address yourself'],
    [32, 'Works only at times', 'warn'],
    [64, 'The other side may notice', 'warn'],
    [128, 'Gave no answer when we checked', 'warn'],
  ],
  STEP = 60,
  STARS = 'tools.mine'; // the addresses of the tools with a star
export function toolsTab() {
  let s,
    most = STEP;
  const q = h('input', { type: 'search', placeholder: 'such as whois, satellite, metadata', 'aria-label': 'Search the tools' }),
    of = h('select', { 'aria-label': 'Subject' }, h('option', { value: '' }, 'All subjects')),
    tick = text => h('label', { class: 'ck' }, h('input', { type: 'checkbox' }), h('span', { class: 'grow' }, text)),
    free = tick('Only free ones'),
    open = tick('Only without an account'),
    web = tick('Only what runs in the browser'),
    mine = tick(''),
    limits = [mine, free, open, web],
    starred = () => pref(STARS, []),
    subjects = r => [r.slice(3, 5), ...(r[6] || [])],
    on = l => l.firstChild.checked,
    out = h('div', spinner()),
    about = h('p', { class: 'fine' });
  /** Says how many limits are set, for when they are folded away on a phone. */
  const more = h('summary', 'Subject and limits');
  function star(r) {
    const has = () => starred().includes(r[1]),
      b = btn('', () => {
        if (!put(STARS, has() ? starred().filter(u => u !== r[1]) : [...starred(), r[1]]))
            toast('This browser would not keep it. It may have no room left.', 'bad');
        say();
        count();
        if (on(mine) && !has()) draw();
      }, 'sm star'), // prettier-ignore
      say = () => {
        b.textContent = has() ? '★' : '☆';
        b.setAttribute('aria-pressed', has());
        b.setAttribute('aria-label', has() ? `Remove the star of ${r[0]}` : `Give ${r[0]} a star`);
      };
    say();
    return b;
  }
  const count = () => set(mine.lastChild, `★ My tools (${num(starred().length)})`);
  function draw() {
    if (!s) return;
    const set_ = limits.filter(on).length + (of.value !== '');
    more.textContent = `Subject and limits${set_ ? ` (${set_} set)` : ''}`;
    const w = fold(q.value).split(/\s+/).filter(Boolean),
      my = new Set(starred()),
      not = (on(free) ? 2 | 4 : 0) | (on(open) ? 1 : 0) | (on(web) ? 8 : 0),
      hits = s.data.rows.filter(
        r =>
          (of.value === '' || subjects(r).some(x => x[0] === +of.value)) &&
          !(r[5] & not) &&
          (!on(mine) || my.has(r[1])) &&
          (!w.length || w.every(x => s.words.get(r).includes(x))),
      );
    // those with a star come first, then those that carry the word in their name
    const first = r => 2 * my.has(r[1]) + (w.length && w.every(x => fold(r[0]).includes(x)));
    hits.sort((a, b) => first(b) - first(a));
    set(
      out,
      h(
        'p',
        { class: 'note', role: 'status' },
        hits.length
          ? plural(hits.length, 'tool')
          : on(mine) && !my.size
            ? 'No tool has a star yet. Press the star beside one to find it again here.'
            : 'No tool fits. Try another word, or fewer limits.',
      ),
      h(
        'ul',
        { class: 'list' },
        hits.slice(0, most).map(r =>
          h(
            'li',
            h(
              'div',
              { class: 'row' },
              star(r),
              h('b', { style: { overflowWrap: 'anywhere' } }, link(r[0], safeUrl(r[1]))),
              MARKS.filter(m => r[5] & m[0]).map(m => h('span', { class: 'tag ' + (m[2] || '') }, m[1])),
            ),
            r[2] && h('div', r[2]),
            h(
              'div',
              { class: 'fine' },
              subjects(r)
                .map(([g, sub]) => [s.data.groups[g], sub].filter(Boolean).join(', '))
                .join(' · '),
            ),
          ),
        ),
      ),
      hits.length > most && btn(`Show more (${num(hits.length - most)} left)`, () => ((most += STEP), draw())),
    );
  }
  const again = () => ((most = STEP), draw());
  q.oninput = debounce(again, 150);
  of.onchange = again;
  for (const l of limits) l.firstChild.onchange = again;
  count();
  function load() {
    set(out, spinner());
    snap('tools')
      .then(x => {
        s = {
          ...x,
          words: new Map(
            x.data.rows.map(r => [
              r,
              fold([r[0], r[2], ...subjects(r).map(([g, sub]) => `${x.data.groups[g]} ${sub}`)].join(' ')),
            ]),
          ),
        };
        of.append(
          ...x.data.groups
            .map((g, i) => [g, i])
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([g, i]) => h('option', { value: i }, g)),
        );
        set(
          about,
          'The list is the ',
          link('OSINT Framework', 'https://osintframework.com/'),
          ` (MIT licence), copied ${ago(x.updated)}. Once a month Highbrow checks that their addresses still work. It does not run or judge these tools. Left out is what says of itself that it looks up private people, faces, phones or leaked passwords, or shows cameras that are not meant to be public, and what nobody describes.`,
        );
        draw();
      })
      .catch(e => {
        set(out, h('p', { class: 'note bad' }, `The list could not be loaded. ${e.message}`), btn('Try again', load));
        toast('The tool directory could not be loaded', 'bad');
      });
  }
  load();
  const el = h(
    'div',
    { class: 'desk two' },
    h(
      'div',
      { class: 'stack' },
      panel(
        'Tool directory',
        h(
          'div',
          { class: 'col' },
          h('p', { class: 'note' }, 'Tools of others for open research, sorted by subject. Each opens on its own site.'),
          q,
          // on a phone the tools come right under the search
          h('details', { class: 'grp', open: !compact() }, more, h('div', { class: 'col' }, of, limits, about)),
        ),
        { hide: false },
      ),
    ),
    h('div', { class: 'stack' }, panel('Tools', out, { hide: false, cls: 'fill' })),
  );
  /** Looks for tools as if the text had been typed here. */
  el.ask = (kind, text) => {
    q.value = text;
    of.value = '';
    for (const l of limits) l.firstChild.checked = false;
    most = STEP;
    draw();
  };
  return el;
}
