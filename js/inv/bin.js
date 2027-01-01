import { h, set, btn, modal, plural, ago, toast } from '../core/dom.js';
import * as G from './model.js';
import { M, bus, kindName } from './model.js';
// The bin: what was deleted in the last 30 days, what lookups leave out because the person does not want it, and deleted cases.
const list = rows => h('ul', { class: 'list' }, rows);
const line = (title, sub, ...actions) =>
  h('li', { class: 'row nowrap' }, h('div', { class: 'grow' }, h('div', title), h('div', { class: 'fine' }, sub)), actions);
/** How many things the bin of the open case holds. */
export const inBin = () =>
  M.c.bin.length + M.c.no.filter(x => !M.c.bin.some(b => b.id === x.bin)).length + (M.c.off.length ? 1 : 0);
export function showBin() {
  const box = h('div'),
    d = modal('Bin', box);
  async function draw() {
    const c = M.c,
      gone = await G.dropped(),
      // what can be put back is listed once, not a second time as refused
      no = c.no.filter(x => !c.bin.some(b => b.id === x.bin));
    set(
      box,
      h('h3', 'Deleted from this case'),
      c.bin.length
        ? [
            h('p', { class: 'fine' }, 'Kept for 30 days. Lookups leave these out until you put them back.'),
            list(
              c.bin.map(b =>
                line(
                  b.nodes.length > 3
                    ? b.nodes
                        .slice(0, 3)
                        .map(n => n.label)
                        .join(', ') + ` and ${b.nodes.length - 3} more`
                    : b.nodes.map(n => n.label).join(', '),
                  `${plural(b.nodes.length, 'item')}${b.edges.length ? ` with ${plural(b.edges.length, 'link')}` : ''}, deleted ${ago(b.t)}`,
                  btn(
                    'Put back',
                    () => {
                      G.putBack(b);
                      draw();
                    },
                    'sm',
                    { 'aria-label': `Put back ${b.what}` },
                  ),
                ),
              ),
            ),
          ]
        : h('p', { class: 'note' }, 'Nothing was deleted in the last 30 days.'),
      no.length > 0 && [
        h('h3', 'Results you do not want'),
        h('p', { class: 'fine' }, 'Lookups leave these out.'),
        list(
          no.slice(0, 200).map(x =>
            line(
              x.names[0][1],
              `${kindName(x.names[0][0])}${x.by.length ? `, source: ${x.by.join(', ')}` : ''}`,
              btn(
                'Allow again',
                () => {
                  G.allow([x]);
                  draw();
                },
                'sm',
                { 'aria-label': `Allow ${x.names[0][1]} again` },
              ),
            ),
          ),
        ),
      ],
      c.off.length > 0 && [
        h('h3', 'Links you removed'),
        line(
          plural(c.off.length, 'link'),
          'Lookups do not draw these again.',
          btn(
            'Allow again',
            () => {
              G.step('allowing removed links again');
              M.c.off = [];
              G.changed();
              draw();
            },
            'sm',
          ),
        ),
      ],
      h('h3', 'Deleted investigations'),
      gone.length
        ? list(
            gone.map(x =>
              line(
                x.name || 'Unnamed investigation',
                `${x.id}, ${plural(x.nodes?.length || 0, 'item')}, deleted ${ago(x.dropped)}`,
                btn(
                  'Put back',
                  async () => {
                    await G.undropCase(x.id);
                    toast(`“${x.name || x.id}” is back on the list.`, undefined, { t: 'Open', run: () => G.open(x.id) });
                    draw();
                  },
                  'sm',
                  { 'aria-label': `Put back ${x.name || x.id}` },
                ),
                btn(
                  'Delete for good',
                  async () => {
                    if (!confirm(`Delete “${x.name || x.id}” and its evidence for good? This cannot be undone.`)) return;
                    await G.eraseCase(x.id);
                    draw();
                  },
                  'sm ghost bad',
                  { 'aria-label': `Delete ${x.name || x.id} for good` },
                ),
              ),
            ),
          )
        : h('p', { class: 'note' }, 'None in the last 30 days.'),
    );
    if (!d.contains(document.activeElement)) d.querySelector('button')?.focus();
  }
  bus.addEventListener('open', draw);
  d.addEventListener('close', () => bus.removeEventListener('open', draw));
  draw();
}
