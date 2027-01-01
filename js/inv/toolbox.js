import { h, set, panel, btn, link, toast, plural, num, fold, debounce, ago, spinner, safeUrl } from '../core/dom.js';
import { snap } from '../core/net.js';
// The tool directory: other people's tools for open research, sorted, with a search. Only links; nothing is asked from here.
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
  STEP = 60;
export function toolsTab() {
  let s,
    most = STEP;
  const q = h('input', { type: 'search', placeholder: 'such as whois, satellite, metadata', 'aria-label': 'Search the tools' }),
    of = h('select', { 'aria-label': 'Subject' }, h('option', { value: '' }, 'All subjects')),
    tick = text => h('label', { class: 'ck' }, h('input', { type: 'checkbox' }), h('span', { class: 'grow' }, text)),
    free = tick('Only free ones'),
    open = tick('Only without an account'),
    web = tick('Only what runs in the browser'),
    on = l => l.firstChild.checked,
    out = h('div', spinner()),
    about = h('p', { class: 'fine' });
  function draw() {
    if (!s) return;
    const w = fold(q.value).split(/\s+/).filter(Boolean),
      not = (on(free) ? 2 | 4 : 0) | (on(open) ? 1 : 0) | (on(web) ? 8 : 0),
      hits = s.data.rows.filter(
        r => (of.value === '' || r[3] === +of.value) && !(r[5] & not) && (!w.length || w.every(x => s.words.get(r).includes(x))),
      );
    // a tool that carries the word in its name comes first
    if (w.length) hits.sort((a, b) => w.every(x => fold(b[0]).includes(x)) - w.every(x => fold(a[0]).includes(x)));
    set(
      out,
      h(
        'p',
        { class: 'note', role: 'status' },
        hits.length ? plural(hits.length, 'tool') : 'No tool fits. Try another word, or fewer limits.',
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
              h('b', { style: { overflowWrap: 'anywhere' } }, link(r[0], safeUrl(r[1]))),
              MARKS.filter(m => r[5] & m[0]).map(m => h('span', { class: 'tag ' + (m[2] || '') }, m[1])),
            ),
            r[2] && h('div', r[2]),
            h('div', { class: 'fine' }, [s.data.groups[r[3]], r[4]].filter(Boolean).join(', ')),
          ),
        ),
      ),
      hits.length > most && btn(`Show more (${num(hits.length - most)} left)`, () => ((most += STEP), draw())),
    );
  }
  const again = () => ((most = STEP), draw());
  q.oninput = debounce(again, 150);
  of.onchange = again;
  for (const l of [free, open, web]) l.firstChild.onchange = again;
  function load() {
    set(out, spinner());
    snap('tools')
      .then(x => {
        s = { ...x, words: new Map(x.data.rows.map(r => [r, fold([r[0], r[2], x.data.groups[r[3]], r[4]].join(' '))])) };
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
          ` (MIT licence), copied ${ago(x.updated)}. Once a month Highbrow checks that their addresses still work. It does not run or judge these tools. Left out: tools that look up private people, faces, phones or leaked passwords, and cameras that are not meant to be public.`,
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
          of,
          free,
          open,
          web,
          about,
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
    for (const l of [free, open, web]) l.firstChild.checked = false;
    most = STEP;
    draw();
  };
  return el;
}
