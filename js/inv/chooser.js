import { h, btn, modal, plural, toast } from '../core/dom.js';
import { codeOf, numbersOf } from './kinds.js';
import * as G from './model.js';
import { M, node } from './model.js';
import { byId } from './lookups.js';
import { lookup } from './jobs.js';
import { pageLink, risky } from './risky.js';
// Which of the many that a lookup found is the right one: all of them in one table, chosen and refused in one go.

/** The items that may be this one, as the links that lead to them. */
export const candidates = n => M.c.edges.filter(e => e.a === n.id && e.label === 'may be' && node(e.b));
const first = (n, re) => Object.entries(n.facts).find(([k, v]) => re.test(k) && v != null && v !== '');
const PLACE = /^(Address|Registered in|Head office|Headquarters|Seat|Place|Town|City|Country|Jurisdiction|Nationality)\b/i,
  DATE = /^(Registered|Founded|Incorporated|Born|Date|Since|Started)$/i;
/** What tells one from the others: { place, number, date, more }. */
export function telling(n) {
  const number = Object.entries(n.facts).find(([k, v]) => numbersOf({ [k]: v }).length),
    place = first(n, PLACE),
    date = first(n, DATE),
    // registers write the country behind the name: “Example AG (Slovakia, register 12)”
    tail = /\(([^()]+)\)$/.exec(n.label)?.[1].split(',')[0].trim(),
    used = new Set([number, place, date].filter(Boolean).map(x => x[0])),
    more = Object.entries(n.facts)
      .filter(([k, v]) => !used.has(k) && v != null && v !== '' && !/^https?:/.test(v) && !/^(Legal name|Also known as)$/.test(k))
      .slice(0, 3)
      .map(([k, v]) => `${k}: ${String(v).slice(0, 90)}`);
  return {
    place: place ? String(place[1]) : tail && codeOf(tail) ? tail : '',
    number: number ? `${number[0]}: ${number[1]}` : '',
    date: date ? `${date[0]}: ${date[1]}` : '',
    more,
  };
}
/** Lookups that name this item’s candidates, to be done once more when it is known which one it is. */
const askedBy = l => [...new Set(l.map(e => e.via).filter(id => byId(id)))];
/** n is the same as these. The rest is refused if wished. Then the lookups that found them read the right entry by its number. */
export function choose(n, yes, no, refuse) {
  const again = askedBy(yes),
    ids = yes.map(e => e.b),
    left = no.map(e => node(e.b)).filter(Boolean),
    c = M.c;
  G.asOne(`choosing what “${G.nameOf(n).slice(0, 40)}” is`, () => {
    if (ids.length) G.merge([n.id, ...ids]);
    if (left.length) refuse(n, left);
  });
  G.pick([n.id]);
  const m = node(n.id),
    fit = m ? again.filter(id => byId(id).kinds.includes(m.kind) && byId(id).fits(m)) : [];
  if (fit.length && c === M.c) {
    toast(`Joined. ${fit.length === 1 ? `“${byId(fit[0]).name}” is` : `${fit.length} lookups are`} done again with its number.`);
    lookup([m], fit);
  } else if (ids.length) toast('Joined.');
}
/** The table of everything that may be this item. refuse(n, items): takes them off the graph for good. */
export function chooser(n, refuse) {
  const l = candidates(n),
    bad = risky(),
    ticks = new Map(
      l.map(e => [e, h('input', { type: 'checkbox', 'aria-label': `This is it: ${node(e.b).label}`, onchange: () => say() })]),
    ),
    rest = h('input', { type: 'checkbox', checked: true, onchange: () => say() }),
    go = btn(
      '',
      () => {
        const yes = l.filter(e => ticks.get(e).checked);
        d.close();
        choose(n, yes, rest.checked ? l.filter(e => !yes.includes(e)) : [], refuse);
      },
      'hot',
    ),
    say = () => {
      const k = l.filter(e => ticks.get(e).checked).length,
        o = l.length - k;
      go.disabled = !k;
      go.textContent = !k
        ? 'Tick the right one'
        : `Join ${k === 1 ? 'it' : `these ${k}`}${rest.checked && o ? `, remove the other ${o === 1 ? 'one' : o}` : ''}`;
    },
    cols = [
      [
        'Name',
        (o, e, t) => [
          h('b', o.label),
          t.more.map(x => h('div', { class: 'fine' }, x)),
          o.url && h('div', pageLink('Open its page', o.url, {}, bad)),
        ],
      ],
      ['Place', (o, e, t) => t.place],
      ['Number', (o, e, t) => t.number],
      ['Date', (o, e, t) => t.date],
      ['Source', (o, e) => G.sources(e).join(', ')],
    ],
    d = modal(
      `Which of these is “${n.label.slice(0, 60)}”?`,
      h(
        'p',
        { class: 'note' },
        `${plural(l.length, 'entry has', 'entries have')} a name like it. Tick the right one. Several can be right, because one company is often in more than one register. The lookups are then done again with its number.`,
      ),
      h(
        'table',
        { class: 'choose' },
        h(
          'thead',
          h(
            'tr',
            h('th', { scope: 'col' }, h('span', { class: 'sr' }, 'Right')),
            cols.map(([t]) => h('th', { scope: 'col' }, t)),
          ),
        ),
        h(
          'tbody',
          l.map(e => {
            const o = node(e.b),
              t = telling(o);
            return h(
              'tr',
              {
                // the whole row can be pressed
                onclick: x => {
                  if (x.target.closest('a, button, input') || String(getSelection())) return;
                  ticks.get(e).click();
                },
              },
              h('td', ticks.get(e)),
              cols.map(([name, f]) => {
                const v = f(o, e, t);
                return h('td', { 'data-t': name, class: v && v.length ? null : 'none' }, v);
              }),
            );
          }),
        ),
      ),
      h(
        'div',
        { class: 'choosefoot' },
        h('label', { class: 'ck' }, rest, 'Remove the rest. Lookups leave them out from then on.'),
        h(
          'div',
          { class: 'row' },
          go,
          btn(
            'None of these',
            () => {
              d.close();
              refuse(n, l.map(e => node(e.b)).filter(Boolean));
            },
            'bad',
            { title: 'Removes all of them. They stay in the bin for 30 days.' },
          ),
          btn('Cancel', () => d.close(), 'ghost'),
        ),
      ),
    );
  d.classList.add('wide');
  say();
  return d;
}
