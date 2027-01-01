import { h, btn, modal, when, ago, plural, toast } from '../core/dom.js';
import * as G from './model.js';
import { M, node } from './model.js';
import { readDate } from './kinds.js';
import { draft } from './drafts.js';
import { fileTicks, putFiles } from './proof.js';
// The form for one link: its words, how sure it is, its years, a note, its direction, and whether the person checked it.
const SURE = [
  [3, 'Certain'],
  [2, 'Likely'],
  [1, 'Not certain: only a name or word in common'],
];
/** Opens the form. It comes from a press on a line of the graph, or from the row of a link. */
export function linkForm(e) {
  const now = () => M.c.edges.find(x => x.id === e.id), // an undo or another tab may have replaced it
    name = i => G.nameOf(node(i)),
    [a, b] = [name(e.a), name(e.b)],
    short = s => (s.length > 44 ? s.slice(0, 42) + '…' : s),
    words = h('input', { value: e.label, maxlength: 200, autocomplete: 'off' }),
    sure = h(
      'select',
      SURE.map(([v, t]) => h('option', { value: v, selected: v === e.c }, t)),
    ),
    from = h('input', { value: e.facts?.From || '', placeholder: '2019 or 2019-03-01', autocomplete: 'off' }),
    until = h('input', { value: e.facts?.Until || '', placeholder: 'Empty if it still is', autocomplete: 'off' }),
    note = h('textarea', { value: e.note || '', placeholder: 'Where you saw it, what speaks for or against it' }),
    round = h('input', { type: 'checkbox' }),
    checked = h('input', { type: 'checkbox', checked: !!e.checked }),
    odd = h('p', { class: 'fine warn', role: 'alert' }),
    proof = fileTicks(e.files),
    others = Object.entries(e.facts || {}).filter(([k]) => k !== 'From' && k !== 'Until'),
    // closed by mistake, with Esc or a press beside it, what was written is still there the next time
    kept = draft(`${M.c.id}|link|${e.id}`, { words, sure, from, until, note, round, checked });
  const d = modal(
    'Change this link',
    h(
      'form',
      {
        class: 'col linkform',
        onsubmit: ev => {
          ev.preventDefault();
          const l = now(),
            dates = [from, until].map(i => i.value.trim()),
            bad = dates.find((v, i) => v && v !== String([e.facts?.From, e.facts?.Until][i] || '') && !readDate(v));
          if (bad) {
            odd.textContent = `“${bad}” is not a date that can be read. Write it like 2019, 2019-03 or 2019-03-01.`;
            return (bad === dates[0] ? from : until).focus();
          }
          kept.drop();
          d.close();
          if (!l) return toast('This link is not on the graph any more.');
          G.step(`changing the link “${l.label}”`);
          G.editLink(l, {
            label: words.value.trim() || l.label,
            c: +sure.value,
            note: note.value.trim(),
            turn: round.checked,
            checked: checked.checked,
            facts: {
              ...((dates[0] || l.facts?.From) && { From: dates[0] }),
              ...((dates[1] || l.facts?.Until) && { Until: dates[1] }),
            },
          });
          putFiles(l, proof.get());
          G.changed();
        },
      },
      h('p', { class: 'note' }, `From ${a} to ${b}`),
      kept.back && h('p', { class: 'fine warn' }, 'What you wrote here before is not saved yet.'),
      h('label', { class: 'f' }, 'Words on the link', words),
      h('label', { class: 'ck' }, round, `The other way round: from ${short(b)} to ${short(a)}`),
      h('label', { class: 'f' }, 'How sure it is', sure),
      h('label', { class: 'ck' }, checked, 'I checked this', e.checked && h('span', { class: 'fine' }, ` ${ago(e.checked)}`)),
      h('div', { class: 'two' }, h('label', { class: 'f' }, 'From', from), h('label', { class: 'f' }, 'Until', until)),
      odd,
      h('label', { class: 'f' }, 'Note', note),
      h(
        'details',
        { class: 'grp', open: !!e.files },
        h('summary', e.files ? `Proved by ${plural(e.files.length, 'file')}` : 'Proved by a file'),
        proof.el,
      ),
      h(
        'p',
        { class: 'fine' },
        [
          `Source: ${G.sources(e)
            .map(x => (x === 'You' ? 'you' : x))
            .join(', ')}`,
          `Added ${when(e.at)}`,
          ...others.map(([k, v]) => `${k}: ${v}`),
          e.gone && `No longer listed since ${when(e.gone)}`,
        ]
          .filter(Boolean)
          .join('. ') + '.',
      ),
      h(
        'div',
        { class: 'row' },
        btn('Save', null, 'hot', { type: 'submit' }),
        btn('Cancel', () => (kept.drop(), d.close()), '', { type: 'button' }),
        h('span', { class: 'grow' }),
        btn(
          'Remove link',
          () => {
            const l = now();
            kept.drop();
            d.close();
            if (l) dropLink(l);
          },
          'bad',
          { type: 'button' },
        ),
      ),
    ),
  );
  return d;
}
/** Takes one link away, with a way back. */
export function dropLink(e) {
  G.unlink([e]);
  toast(`Removed the link “${e.label}”.`, undefined, {
    t: 'Undo',
    run() {
      if (M.c.edges.some(x => x.id === e.id)) return;
      if (/^removing a link/.test(G.nextUndo() || '')) return G.back();
      if (!node(e.a) || !node(e.b)) return toast('One of its two items is not on the graph any more.');
      G.step(`putting back the link “${e.label}”`);
      G.relink(e);
      G.changed();
    },
  });
}
