import { h, set, btn, modal, day, pickFile, plural, toast, debounce } from '../core/dom.js';
import * as G from './model.js';
import { M, bus, kindName, node } from './model.js';
import { evidenceOf, wanted } from './evidence.js';
// Evidence that belongs to an item or proves a link. The item keeps the fingerprint and the name of the file, x.files: [{ sha, name }],
// so that the two find each other again in a copy of the case on another device.

let had = { id: '', l: null }; // the files of the open case, read once until something changes
const forget = () => (had = { id: '', l: null });
bus.addEventListener('files', forget);
bus.addEventListener('open', forget);
const filesOf = () => {
  if (had.id !== M.c.id || !had.l) had = { id: M.c.id, l: evidenceOf(M.c.id).catch(() => []) };
  return had.l;
};
const isPicture = f => /^image\/(?!svg|hei)/.test(f.type || '');
/** A small picture of a file, or the letters of its ending. */
export function thumb(f, alt = '') {
  if (!isPicture(f))
    return h('span', { class: 'thumb', 'aria-hidden': 'true' }, /\.([a-z0-9]{1,4})$/i.exec(f.name)?.[1] || 'file');
  const url = URL.createObjectURL(f.blob),
    img = h('img', { class: 'thumb', src: url, alt });
  img.onload = img.onerror = () => URL.revokeObjectURL(url);
  return img;
}
/** Shows a file in the Evidence room. */
const openFile = sha => {
  wanted.sha = sha;
  location.hash = '#/investigate/evidence';
  bus.dispatchEvent(new Event('files'));
};
/** The files of an item or a link, as rows that open them. x: the item or link. */
export function proofList(x, off) {
  const box = h('div', { class: 'proofs' });
  filesOf().then(l => {
    const by = new Map(l.map(f => [f.sha, f]));
    set(
      box,
      x.files.map(({ sha, name }) => {
        const f = by.get(sha);
        return h(
          'div',
          { class: 'row nowrap' },
          f
            ? h(
                'button',
                { class: 'look', type: 'button', title: 'Open it in the Evidence room', onclick: () => openFile(sha) },
                thumb(f),
                h('span', { class: 't' }, f.name),
              )
            : h('span', { class: 'grow fine' }, `${name}: this file is not in this browser. A full copy of the case holds it.`),
          off &&
            btn('×', () => off(sha), 'sm ghost', {
              type: 'button',
              'aria-label': `Take ${name} away from here`,
              title: 'Take it away from here. The file stays in the Evidence room.',
            }),
        );
      }),
    );
  });
  return box;
}
/** A list of all files of the case to tick, and a way to keep new ones. Gives { el, get: () => [{ sha, name }] }. */
export function fileTicks(now = []) {
  const on = new Map(now.map(f => [f.sha, f])),
    box = h('div', { class: 'asklist proofs' }),
    say = h('p', { class: 'fine', role: 'status' });
  const more = async () => {
    const fs = await pickFile('', true);
    if (!fs.length) return;
    const { keep } = await import('./media.js');
    for (const f of fs) {
      say.textContent = `Keeping ${f.name}…`;
      const sha = await keep(f, null, '', true);
      if (sha) on.set(sha, { sha, name: f.name });
    }
    say.textContent = '';
    forget();
    draw();
  };
  const draw = async () => {
    const l = await filesOf(),
      have = new Set(l.map(f => f.sha));
    set(
      box,
      !l.length && h('p', { class: 'note' }, 'No evidence in this case yet. Choose a file to keep it here.'),
      l.map(f =>
        h(
          'label',
          { class: 'ck' },
          h('input', {
            type: 'checkbox',
            checked: on.has(f.sha),
            onchange: e => (e.target.checked ? on.set(f.sha, { sha: f.sha, name: f.name }) : on.delete(f.sha)),
          }),
          thumb(f),
          h(
            'span',
            { class: 'grow' },
            f.name,
            ' ',
            h('span', { class: 'fine' }, `kept ${day(f.at)}${f.note ? `. ${f.note}` : ''}`),
          ),
        ),
      ),
      [...on.values()]
        .filter(f => !have.has(f.sha))
        .map(f => h('p', { class: 'fine' }, `${f.name}: attached, but this file is not in this browser.`)),
    );
  };
  draw();
  return {
    el: h(
      'div',
      { class: 'col' },
      box,
      h('div', { class: 'row' }, btn('Choose a file on this device…', more, 'sm', { type: 'button' })),
      say,
    ),
    get: () => [...on.values()],
  };
}
const sameFiles = (a = [], b = []) => a.length === b.length && a.every(x => b.some(y => y.sha === x.sha));
/** Writes which files belong to an item or link. Gives whether that changed anything. */
export function putFiles(x, l) {
  if (sameFiles(x.files, l)) return false;
  if (l.length) x.files = l;
  else delete x.files;
  return true;
}
/** Chooses the evidence of one item. */
export function attach(n) {
  const t = fileTicks(n.files),
    d = modal(
      `Evidence for “${n.label.slice(0, 60)}”`,
      h('p', { class: 'note' }, 'Tick the files that belong to it. They are then shown on the item and in the report.'),
      t.el,
      h(
        'div',
        { class: 'row', style: { marginTop: '10px' } },
        btn(
          'Save',
          () => {
            const m = node(n.id),
              l = t.get();
            d.close();
            if (!m || sameFiles(m.files, l)) return;
            G.step(`the evidence of “${m.label}”`);
            putFiles(m, l);
            G.changed();
            if (l.length) toast(`${l.length === 1 ? l[0].name : plural(l.length, 'file')} attached to “${m.label.slice(0, 40)}”`);
          },
          'hot',
        ),
        btn('Cancel', () => d.close()),
      ),
    );
  return d;
}
export const detach = (n, sha) => {
  const m = node(n.id);
  if (!m?.files) return;
  G.step(`the evidence of “${m.label}”`);
  putFiles(
    m,
    m.files.filter(f => f.sha !== sha),
  );
  G.changed();
};
/** What a file belongs to: { items, links } of the open case. */
export const ownersOf = (sha, c = M.c) => ({
  items: c.nodes.filter(n => n.files?.some(f => f.sha === sha)),
  links: c.edges.filter(e => e.files?.some(f => f.sha === sha)),
});
/** Chooses the items one file belongs to. f: the file, done: called after a change. */
export function belongs(f, done) {
  const on = new Set(ownersOf(f.sha).items.map(n => n.id)),
    find = h('input', {
      type: 'search',
      placeholder: 'Find an item',
      'aria-label': 'Find an item',
      oninput: debounce(() => draw(), 120),
    }),
    box = h('div', { class: 'asklist' }),
    MOST = 60,
    draw = () => {
      const q = find.value.trim().toLowerCase(),
        l = G.byLinks(M.c.nodes)
          .filter(n => (q ? `${n.label} ${kindName(n.kind)}`.toLowerCase().includes(q) : true))
          .sort((a, b) => on.has(b.id) - on.has(a.id));
      set(
        box,
        l.slice(0, MOST).map(n =>
          h(
            'label',
            { class: 'ck' },
            h('input', {
              type: 'checkbox',
              checked: on.has(n.id),
              onchange: e => (e.target.checked ? on.add(n.id) : on.delete(n.id)),
            }),
            h('span', { class: 'grow' }, G.nameOf(n), ' ', h('span', { class: 'fine' }, kindName(n.kind))),
          ),
        ),
        l.length > MOST &&
          h('p', { class: 'fine' }, `The first ${MOST} of ${l.length}. Type a part of the name to find the others.`),
        !l.length &&
          h(
            'p',
            { class: 'note' },
            M.c.nodes.length ? 'No item has this name.' : 'This case has no items yet. Add some on the Graph first.',
          ),
      );
    },
    d = modal(
      `What “${f.name.slice(0, 60)}” belongs to`,
      h('p', { class: 'note' }, 'Tick the people, companies, events and other items that this file is about.'),
      find,
      box,
      h(
        'div',
        { class: 'row', style: { marginTop: '10px' } },
        btn(
          'Save',
          () => {
            d.close();
            const todo = M.c.nodes.filter(n => on.has(n.id) !== !!n.files?.some(x => x.sha === f.sha));
            if (!todo.length) return;
            G.step(`what “${f.name}” belongs to`);
            for (const n of todo)
              putFiles(
                n,
                on.has(n.id) ? [...(n.files || []), { sha: f.sha, name: f.name }] : n.files.filter(x => x.sha !== f.sha),
              );
            G.changed();
            done?.();
          },
          'hot',
        ),
        btn('Cancel', () => d.close()),
      ),
    );
  draw();
  return d;
}
/** One line of text for the report and for spreadsheets. */
export const proofText = x => (x.files?.length ? x.files.map(f => f.name).join(', ') : '');
