import { h, set, btn, modal, plural, ago, toast } from '../core/dom.js';
import { idb } from '../core/store.js';
import * as G from './model.js';
import { M, bus } from './model.js';
import { addEvidence } from './copies.js';
import { caseName, sorted, stateTag } from './caselist.js';
// Bringing things from one investigation into another: chosen items into any other case, or a whole case into the open one. What is
// brought stays where it was as well. Which item is which, and what becomes of answers that differ, is decided in pour() of model.js.

/** The evidence that belongs to these items and to the links between them, or all of the case when there are no ids. */
async function proofOf(c, ids) {
  const files = await idb.files(c.id);
  if (!ids) return files;
  const on = new Set(ids),
    shas = new Set(
      [...c.nodes.filter(n => on.has(n.id)), ...c.edges.filter(e => on.has(e.a) && on.has(e.b))].flatMap(x =>
        (x.files || []).map(f => f.sha),
      ),
    );
  return files.filter(f => shas.has(f.sha));
}
export const SAYS = ({ added, met, known, links, files }) =>
  [
    added && `${plural(added, 'new item')}`,
    met &&
      `${plural(met, 'item')}${known ? ` and ${plural(known, 'link')}` : ''} that ${met + known === 1 ? 'was' : 'were'} there already and now ${met + known === 1 ? 'has' : 'have'} both`,
    links && plural(links, 'link'),
    files && plural(files, 'evidence file'),
  ]
    .filter(Boolean)
    .join(', ') || 'nothing new';
/**
 * Puts items of one case, or all of it, into another. Gives what came of it with back(), which takes it out again, or null when the
 * other case is gone.
 */
export async function bring(from, id, ids) {
  await G.flush();
  const c = id === M.c.id ? M.c : await G.grab(id);
  if (!c || c === from) return null;
  const letGo = G.hold(c);
  try {
    const files = (await proofOf(from, ids)).map(f => ({ ...f, id: crypto.randomUUID() })),
      lost = await addEvidence(files, id),
      // another case has no Undo while it is not open, so its state is kept for the button in the window
      KEPT = ['nodes', 'edges', 'targets', 'apart', 'off', 'no', 'posts', 'qa', 'objective', 'summary'],
      was = JSON.stringify(Object.fromEntries(KEPT.map(k => [k, c[k]]))),
      put = () => G.pour(from, ids);
    const r = G.within(c, () => {
      const r = c === M.c ? G.asOne(`bringing in “${caseName(from)}”`, put) : put();
      G.log(
        // a table or a graph file comes as a case that is stored nowhere
        `You ${ids ? 'copied items' : 'took everything'} from ${from.saved || from.rev ? `“${caseName(from)}”, ${from.id}` : `the file “${from.name}”`}: ${SAYS({ ...r, files: files.length - lost.length })}`,
      );
      G.changed();
      return r;
    });
    // unless somebody put things where they want them, all of it is arranged together
    if (!c.hand && c === M.c) bus.dispatchEvent(new Event('arrange'));
    else if (!c.hand) M.loose.add(c.id);
    await G.flush();
    const after = c.updated;
    return {
      ...r,
      c,
      files: files.length - lost.length,
      lost,
      async back() {
        const now = id === M.c.id ? M.c : await G.grab(id);
        if (!now || now.updated !== after) return false;
        G.within(now, () => {
          Object.assign(now, JSON.parse(was));
          G.log(`You took that back: what came from “${caseName(from)}” is gone again`);
          G.changed();
        });
        await G.flush();
        for (const f of files) await idb.del('files', f.id);
        bus.dispatchEvent(new Event('files'));
        return true;
      },
    };
  } finally {
    letGo();
  }
}
const lostText = l =>
  l.length > 0 &&
  h(
    'p',
    { class: 'fine bad' },
    `These files did not fit in this browser’s storage: ${l.join(', ')}. They are only in the other case.`,
  );
/** The cases to choose from, with a field to find one when there are many. */
function picker(l, pick, none) {
  const box = h('ul', { class: 'list caselist' }),
    find = h('input', { type: 'search', placeholder: 'Find a case', 'aria-label': 'Find a case', oninput: () => draw() }),
    draw = () => {
      const q = find.value.trim().toLowerCase(),
        fit = l.filter(c => `${c.name} ${c.id} ${c.group || ''}`.toLowerCase().includes(q));
      set(
        box,
        fit.map(c =>
          h(
            'li',
            h(
              'button',
              { class: 'item', onclick: () => pick(c) },
              h('span', { class: 't' }, caseName(c), ' ', stateTag(c)),
              h('span', { class: 's' }, `${plural(c.nodes.length, 'item')}, ${ago(c.updated)}`),
            ),
          ),
        ),
        !fit.length && h('li', { class: 'note' }, l.length ? 'No case fits.' : none),
      );
    };
  draw();
  return h('div', { class: 'col' }, l.length > 7 && find, box);
}
/** Copies chosen items into another case, or into a new one. */
export async function copyTo(s) {
  const from = M.c,
    ids = s.map(n => n.id),
    l = (await sorted()).filter(c => c.id !== from.id),
    links = from.edges.filter(e => ids.includes(e.a) && ids.includes(e.b)).length,
    body = h('div'),
    d = modal(`Copy ${s.length > 1 ? plural(s.length, 'item') : `“${s[0].label.slice(0, 40)}”`} to another case`, body);
  const go = async id => {
    set(body, h('p', { class: 'note', role: 'status' }, 'Copying…'));
    try {
      const r = await bring(from, id, ids);
      if (!r) throw new Error('That case is not here any more.');
      const t = h('p', { role: 'status' }, `“${caseName(r.c)}” got ${SAYS(r)}.`),
        undo = btn('Take it back', async () => {
          undo.disabled = true;
          t.textContent = (await r.back())
            ? `“${caseName(r.c)}” is as it was before.`
            : `“${caseName(r.c)}” was changed since, so this can no longer be taken back in one go.`;
        });
      set(
        body,
        t,
        lostText(r.lost),
        h(
          'div',
          { class: 'row', style: { marginTop: '10px' } },
          btn('Open that case', async () => (d.close(), await G.open(r.c.id)), 'hot'),
          undo,
          btn('Done', () => d.close()),
        ),
      );
    } catch (e) {
      set(body, h('p', { class: 'err', role: 'alert' }, `This did not work. ${e.message}`));
    }
  };
  set(
    body,
    h(
      'p',
      { class: 'note' },
      `They stay here as well. Notes, sources, evidence${links ? ` and the ${links === 1 ? 'link' : `${links} links`} between them` : ''} go along. What the other case has already is not added twice.`,
    ),
    h(
      'form',
      {
        class: 'row',
        style: { marginTop: '8px' },
        onsubmit: async e => {
          e.preventDefault();
          const name = e.target.elements.name.value.trim() || `From ${caseName(from)}`;
          go(await G.putCase({ ...G.blank(), name }));
        },
      },
      h('input', {
        name: 'name',
        class: 'grow',
        style: { minWidth: '190px' },
        placeholder: 'Name of a new case',
        'aria-label': 'Name of a new case',
      }),
      btn('Copy to a new case', null, 'hot', { type: 'submit' }),
    ),
    l.length > 0 && h('h3', 'Or to one of these'),
    l.length > 0 && picker(l, c => go(c.id)),
  );
  return d;
}
/** Takes everything of another case into the open one. */
export async function join() {
  const l = (await sorted()).filter(c => c.id !== M.c.id),
    d = modal(
      `Join a case into “${caseName(M.c)}”`,
      h(
        'p',
        { class: 'note' },
        'Its items, links, questions, summary and evidence are added to the open case. What is in both becomes one item that has all of it, and things of one name whose facts differ stay two. The other case stays as it is.',
      ),
      picker(
        l,
        async x => {
          const into = M.c.id;
          d.close();
          try {
            const from = await G.grab(x.id),
              r = from && M.c.id === into && (await bring(from, into));
            if (!r) throw new Error('That case is not here any more.');
            if (r.lost.length) return modal('Not everything came through', lostText(r.lost));
            const step = G.nextUndo();
            toast(`From “${caseName(from)}” came ${SAYS(r)}.`, undefined, {
              t: 'Undo',
              run: () => (G.nextUndo() === step ? G.back() : toast('Something else was changed since. Use Undo on the graph.')),
            });
          } catch (e) {
            toast(`This did not work. ${e.message}`, 'bad');
          }
        },
        'There is no other case yet.',
      ),
    );
  return d;
}
