import { h, set, btn, plural } from '../core/dom.js';
import * as G from './model.js';
import { M, bus } from './model.js';
import { jobs, cutOff, goOn, letBe } from './jobs.js';
import { allow, wants } from './watch.js';
// The bar over the graph and on the Case desk: which searches are running, how far they are, and those that were cut off.
/** A bar that is only there while it has something to say. */
export function jobBar() {
  const run = h('div'),
    cut = h('div', { 'aria-live': 'polite' }),
    ask = h('div', { 'aria-live': 'polite' }),
    el = h('div', { class: 'jobbar', hidden: true, role: 'group', 'aria-label': 'Searches' }, ask, run, cut);
  let rows = new Map();
  const seen = () => (el.hidden = !run.childElementCount && !cut.childElementCount && !ask.childElementCount);
  /** A case from a file that wants to look things up by itself has to be allowed to. */
  function drawAsk() {
    const c = M.c,
      n = c.asks ? c.targets.length : 0;
    if (ask.dataset.for === (n ? `${c.id}|${n}|${c.every}` : '')) return;
    ask.dataset.for = n ? `${c.id}|${n}|${c.every}` : '';
    set(
      ask,
      n > 0 &&
        h(
          'div',
          { class: 'job row' },
          h('div', { class: 'grow' }, `${wants(c)} Allow it?`),
          btn('Allow', () => allow(c, true), 'sm hot'),
          btn('Do not allow', () => allow(c, false), 'sm'),
        ),
    );
    seen();
  }
  /** One line for each running job. The lines stay the same elements, so the Stop button does not run away from a press. */
  function draw() {
    const now = new Map();
    for (const j of jobs) {
      let r = rows.get(j.id);
      if (!r) {
        const name = h('b'),
          t = h('span', { class: 'fine what' }),
          n = h('span', { class: 'mono' }),
          bar = h('i'),
          stop = btn('Stop', () => j.stop(), 'sm', { 'aria-label': `Stop ${j.name}` });
        r = {
          el: h(
            'div',
            { class: 'job' },
            h('div', { class: 'row nowrap' }, h('span', { class: 'spin' }), h('div', { class: 'grow' }, name, ' ', n, t), stop),
            h('div', { class: 'prog' }, bar),
          ),
          up() {
            name.textContent = j.name + (j.c === M.c ? '' : ` (in “${j.c.name || j.c.id}”)`);
            n.textContent = `${j.done} of ${Math.max(j.total, j.done)}`;
            t.textContent = [j.silent && `${plural(j.silent, 'lookup')} without a full answer`, j.text]
              .filter(Boolean)
              .join('. ');
            bar.style.width = Math.max(4, Math.min(100, ((j.done + j.part) / Math.max(1, j.total)) * 100)) + '%';
            stop.disabled = j.signal.aborted;
          },
        };
      }
      r.up();
      now.set(j.id, r);
    }
    for (const [id, r] of rows) if (!now.has(id)) r.el.remove();
    for (const [id, r] of now) if (!rows.has(id)) run.append(r.el);
    rows = now;
    seen();
  }
  let turn = 0;
  /** Searches of the open case that stopped because the page was closed or loaded again. */
  async function look() {
    const mine = ++turn,
      c = M.c,
      l = await cutOff(c);
    if (mine !== turn || c !== M.c) return;
    for (const st of l)
      if (!st.told) {
        st.told = true;
        G.noteJob(c, st);
        G.log(
          `“${st.name}” was cut off after ${st.done || 0} of ${plural(st.total || 0, 'lookup')}, because the page was closed or loaded again`,
          false,
          true,
        );
      }
    set(
      cut,
      l.map(st =>
        h(
          'div',
          { class: 'job row' },
          h(
            'div',
            { class: 'grow' },
            h('b', `“${st.name}” was interrupted`),
            ` after ${st.done || 0} of ${plural(st.total || 0, 'lookup')}. What is on the graph is not all there is. Go on?`,
          ),
          btn(
            'Go on',
            () => {
              goOn(c, st);
              look();
            },
            'sm hot',
          ),
          btn(
            'Leave it',
            () => {
              letBe(c, st);
              look();
            },
            'sm',
          ),
        ),
      ),
    );
    seen();
  }
  bus.addEventListener('job', draw);
  bus.addEventListener('open', () => {
    draw();
    drawAsk();
    look();
  });
  bus.addEventListener('case', drawAsk);
  document.addEventListener('visibilitychange', () => document.hidden || !M.c.jobs.length || look());
  draw();
  drawAsk();
  look();
  return el;
}
