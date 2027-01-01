import { h, set, btn, debounce, modal, plural, when } from '../core/dom.js';
import * as G from './model.js';
import { M, bus, kindName, node } from './model.js';
import { caseName } from './caselist.js';
import { toMap } from './graphtab.js';
// A simple list of what was put into the open case from other parts of the app, such as the map: what it is, where it is, a note and
// the day. Who wants more goes on from here to the graph.
const FIRST = 40;
/** Shows the list. */
export async function showSaved() {
  await G.start();
  const box = h('div'),
    d = modal('What you saved', box);
  d.classList.add('wide');
  let most = FIRST,
    gone; // what was deleted last, so that it can be put back right here
  const draw = () => {
    const l = M.c.nodes.filter(n => n.kept).sort((a, b) => b.kept - a.kept);
    set(
      box,
      h(
        'p',
        { class: 'note' },
        l.length
          ? `${plural(l.length, 'thing')} in “${caseName(M.c)}”, the newest first. Everything here is part of this investigation.`
          : `Nothing yet. “Save to case” on the map, on a camera or in the sky puts things here. They go into “${caseName(M.c)}”.`,
      ),
      h(
        'ul',
        { class: 'list savedlist' },
        l.slice(0, most).map(n =>
          h(
            'li',
            h('div', h('b', { class: 'name' }, G.nameOf(n)), ' ', h('span', { class: 'fine' }, kindName(n.kind))),
            h(
              'p',
              { class: 'fine' },
              [
                n.facts.Date && `Date: ${n.facts.Date}${n.kind === 'event' && n.facts.Until ? ` to ${n.facts.Until}` : ''}`,
                n.lat != null && `Position: ${n.lat.toFixed(4)}, ${n.lon.toFixed(4)}`,
                n.by !== 'You' && `From ${n.by}`,
                `Saved ${when(n.kept)}`,
              ]
                .filter(Boolean)
                .join('. ') + '.',
            ),
            h(
              'div',
              { class: 'row' },
              h('input', {
                class: 'grow',
                value: n.note || '',
                placeholder: 'Your note',
                'aria-label': `Note on ${n.label}`,
                onchange: e => {
                  const m = node(n.id);
                  if (!m) return draw();
                  G.step(`the note on “${m.label}”`);
                  m.note = e.target.value.trim();
                  G.changed();
                },
              }),
              n.lat != null && btn('Show on the map', () => (d.close(), toMap(n)), 'sm'),
              btn(
                'Show on the graph',
                () => {
                  d.close();
                  G.pick([n.id]);
                  location.hash = '#/investigate/graph';
                },
                'sm',
              ),
              btn('Delete', () => (G.remove([n.id]), draw()), 'sm ghost bad', { 'aria-label': `Delete ${n.label}` }),
            ),
          ),
        ),
      ),
      gone?.c === M.c &&
        h(
          'p',
          { class: 'note', role: 'status' },
          `Deleted “${gone.bin.nodes[0].label}”. `,
          btn('Put it back', () => (G.putBack(gone.bin, gone.undo), (gone = null), draw()), 'sm'),
        ),
      l.length > most && btn(`Show ${Math.min(FIRST, l.length - most)} more`, () => ((most += FIRST), draw()), 'sm'),
      h(
        'div',
        { class: 'row', style: { marginTop: '12px' } },
        btn(
          'Open the investigation',
          () => {
            d.close();
            location.hash = '#/investigate/graph';
          },
          l.length ? 'hot' : '',
        ),
        btn('Close', () => d.close()),
      ),
    );
  };
  draw();
  const takeOut = x => (gone = { ...x, c: M.c }),
    later = debounce(() => d.open && !box.contains(document.activeElement?.closest('input')) && draw(), 200);
  bus.addEventListener('binned', takeOut);
  bus.addEventListener('graph', later);
  d.addEventListener('close', () => {
    bus.removeEventListener('binned', takeOut);
    bus.removeEventListener('graph', later);
  });
  return d;
}
