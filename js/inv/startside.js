import { h, set, panel, btn, toast, modal, menu, pickFile, plural, ago, debounce, num, compact } from '../core/dom.js';
import { idb } from '../core/store.js';
import * as G from './model.js';
import { M, bus, KINDS, kindName, guess } from './model.js';
import { RECIPES, pagesLeft } from './lookups.js';
import { recipe, jobs } from './jobs.js';
import { aKind, kindWord, learnPlaces, pieces, read, valid, ways, SAMPLE } from './kinds.js';
import { saveMenu, openFile } from './files.js';
import { copyBox } from './copies.js';
import { showBin } from './bin.js';
// The left side of the graph: adding things, step-by-step lookups, and the saved investigations.
const MOST = 5000; // items added in one go
/** "3 × website, 2 × IP address" for a list of kinds. */
const tally = l => {
  const m = new Map();
  for (const k of l) m.set(k, (m.get(k) || 0) + 1);
  return [...m]
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${num(n)} × ${kindWord(k)}`)
    .join(', ');
};
const ROWS = 8; // how many of the things that were typed are listed with their kind
function addPanel() {
  const ta = h('textarea', {
      placeholder: 'One per line:\nexample.org\n8.8.8.8\nAcme Holdings Ltd\n@username',
      'aria-label': 'Things to add, one per line',
      onfocus: () => learnPlaces().then(look),
    }),
    kd = h(
      'select',
      { 'aria-label': 'Kind' },
      h('option', { value: '' }, 'Work it out for me'),
      Object.entries(KINDS).map(([k, v]) => h('option', { value: k }, v[0])),
    ),
    lk = h('p', { class: 'fine', 'aria-live': 'polite' }),
    seenB = h('div', { class: 'guessed', role: 'group', 'aria-label': 'What each of these is taken for' }),
    ask = h('div', { class: 'tries' }), // "What is this?", for a text that could be anything
    said = new Map(), // text -> kind: the answers
    parted = new Map(), // line -> whether it is a list, where the person said so
    kindOf = x => said.get(x) || guess(x),
    split = x =>
      x
        .split(/[,;\t]/)
        .map(y => y.trim())
        .filter(Boolean),
    /** The things in the box: [{ x: text, line }]. A line with a list in it gives several. */
    things = () => {
      const had = new Set(),
        out = [];
      for (const line of ta.value.split('\n').map(x => x.trim()))
        for (const x of parted.get(line) === false ? [line] : parted.get(line) ? split(line) : pieces(line))
          if (x && !had.has(x)) {
            had.add(x);
            out.push({ x, line });
          }
      return out;
    };
  let told = null, // the text the last message was about
    every = false; // all are listed, not only the first ones
  /** Asks about the first line that says nothing by its form. Who does not answer gets a topic, which can be changed later. */
  function askKind(l) {
    const x = !kd.value && l.slice(0, 50).find(({ x }) => !said.has(x) && guess(x) === 'topic')?.x;
    set(
      ask,
      x && [
        h('span', { class: 'fine' }, `What is “${x.slice(0, 60)}${x.length > 60 ? '…' : ''}”?`),
        ...[...ways(x).kinds, 'vessel', 'event', 'topic']
          .filter((k, i, l) => l.indexOf(k) === i)
          .map(k =>
            btn(
              kindName(k),
              () => {
                said.set(x, k);
                look();
                ask.querySelector('button')?.focus() ?? add.focus();
              },
              'sm',
            ),
          ),
      ],
    );
  }
  /** What each line is taken for, with a press to change it, before anything is added. */
  function drawSeen(l) {
    const shown = kd.value ? [] : l.slice(0, every ? 200 : ROWS),
      lists = kd.value ? [] : [...new Set(l.filter(t => t.x !== t.line).map(t => t.line))].slice(0, 5);
    set(
      seenB,
      lists.map(line =>
        h(
          'div',
          { class: 'row nowrap' },
          h('span', { class: 'fine grow' }, `“${line.length > 50 ? line.slice(0, 48) + '…' : line}” is taken as a list.`),
          btn('Keep as one', () => (parted.set(line, false), draw()), 'sm ghost'),
        ),
      ),
      shown.map(({ x, line }) => {
        const k = kindOf(x),
          s = h(
            'select',
            {
              'aria-label': `What “${x}” is`,
              onchange: () => {
                said.set(x, s.value);
                askKind(things());
              },
            },
            Object.entries(KINDS).map(([v, t]) => h('option', { value: v, selected: v === k }, t[0])),
          );
        return h(
          'div',
          { class: 'row nowrap' },
          h('span', { class: 'grow', title: x }, x),
          // a name with a comma in it, or two names: only the person knows
          x === line &&
            split(x).length > 1 &&
            k !== 'place' &&
            k !== 'url' &&
            btn('Split', () => (parted.set(line, true), draw()), 'sm ghost', { 'aria-label': `Take “${x}” as a list` }),
          s,
        );
      }),
      l.length > shown.length &&
        !kd.value && [
          h('p', { class: 'fine' }, `All ${num(l.length)}: ${tally(l.slice(0, MOST).map(t => kindOf(t.x)))}.`),
          !every &&
            btn(`List ${l.length > 200 ? 'the first 200' : `all ${l.length}`}`, () => ((every = true), draw()), 'sm ghost'),
        ],
    );
  }
  function draw() {
    const l = things();
    askKind(l);
    if (!seenB.contains(document.activeElement) || document.activeElement.tagName !== 'SELECT') drawSeen(l);
    if (ta.value === told) return; // that message must not be written over
    told = null;
    lk.textContent =
      l.length > MOST ? `${num(l.length)} lines: the first ${num(MOST)} are added, the rest stays in the box.` : '';
  }
  const look = debounce(draw, 200);
  ta.oninput = kd.onchange = look;
  const add = btn(
    'Add',
    async () => {
      if (!things().length) return ta.focus();
      add.disabled = true;
      await learnPlaces(); // so that “New York” is a place and not a person
      add.disabled = false;
      const l = things(),
        now = l.slice(0, MOST),
        rest = l.slice(MOST).map(t => t.x),
        had = M.c.nodes.length,
        odd = [];
      G.step(`adding ${plural(now.length, 'item')}`);
      const n = [
        ...new Set(
          now
            .map(({ x }) => {
              const k = kd.value || kindOf(x),
                { label, facts } = read(x, k),
                o = G.add(k, label, { facts });
              if (o && kd.value && !valid(k, o.label)) odd.push(o.label);
              return o;
            })
            .filter(Boolean),
        ),
      ];
      G.changed();
      G.pick(n.map(x => x.id));
      const fresh = M.c.nodes.length - had,
        known = n.length - fresh;
      ta.value = told = rest.join('\n');
      said.clear();
      parted.clear();
      every = false;
      set(ask);
      set(seenB);
      lk.textContent = [
        `${plural(fresh, 'item')} added.`,
        known ? `${num(known)} ${known === 1 ? 'was' : 'were'} on the graph already.` : '',
        rest.length ? `${num(rest.length)} lines are left in the box: press Add again.` : '',
        odd.length
          ? `Not written like ${aKind(kd.value)}${SAMPLE[kd.value] ? ` (${SAMPLE[kd.value]})` : ''}, so most lookups will not work: ${odd.slice(0, 5).join(', ')}${odd.length > 5 ? ` and ${odd.length - 5} more` : ''}.`
          : '',
      ]
        .filter(Boolean)
        .join(' ');
    },
    'hot',
  );
  return panel('Add to the graph', h('div', { class: 'col' }, ta, h('div', { class: 'row nowrap' }, kd, add), lk, ask, seenB), {
    id: 'gadd',
  });
}
function stepPanel() {
  return panel(
    'Step by step',
    RECIPES.map(r => {
      const i = h('input', { placeholder: r.ask, 'aria-label': r.ask, autocomplete: 'off' }),
        no = h('p', { class: 'fine bad', role: 'alert' }),
        // the picture of a page is made for a few sites a day only
        few = r.steps.flat().includes('loads') && h('p', { class: 'fine' }),
        count = () => {
          const p = pagesLeft();
          few.textContent = !p
            ? 'What the page loads and links to can be read for 5 sites a day.'
            : p.left
              ? `What the page loads and links to can be read for ${plural(p.left, 'more site')} today (${p.of} a day).`
              : `What the page loads and links to will be missing: the ${p.of} sites of today are used up. The rest still works.`;
        };
      if (few) {
        count();
        addEventListener('hb:pages', count);
      }
      return h(
        'details',
        { class: 'grp', 'data-recipe': r.id, ontoggle: few && count },
        h('summary', r.name),
        h('p', { class: 'fine' }, r.about),
        few,
        h(
          'form',
          {
            class: 'row nowrap',
            style: { margin: '7px 0 4px' },
            onsubmit: async e => {
              e.preventDefault();
              no.textContent = '';
              const t = i.value.trim();
              if (!t) return i.focus();
              if (jobs.some(j => j.c === M.c && j.name.startsWith(r.name))) {
                no.textContent = 'This is still running for another name. Wait for it, or stop it in the bar over the graph.';
                return;
              }
              i.value = '';
              const going = recipe(r.id, t);
              // on a phone the graph is further up the page, where nobody would see it grow
              if (compact() && jobs.some(j => j.c === M.c)) {
                i.blur();
                document.querySelector('.desk.graph .gwrap')?.scrollIntoView({ block: 'start' });
              }
              const x = await going;
              if (x?.error) {
                i.value = t;
                no.textContent = x.error;
              }
            },
          },
          i,
          btn('Start', null, 'hot', { type: 'submit' }),
        ),
        no,
      );
    }),
    { id: 'gstep' },
  );
}
/** Asks before a case is deleted, and says what goes with it. */
async function askDelete(c, done) {
  const n = (await idb.all('files').catch(() => [])).filter(f => f.case === c.id).length,
    d = modal(
      'Delete this investigation?',
      h(
        'p',
        `“${c.name || c.id}” with ${plural(c.nodes.length, 'item')}${n ? ` and ${plural(n, 'evidence file')}` : ''} will be taken off the list. You can put it back from the bin for 30 days. After that it is gone for good.`,
      ),
      h(
        'div',
        { class: 'row', style: { marginTop: '12px' } },
        btn(
          'Delete it',
          async () => {
            try {
              await G.dropCase(c.id);
              toast(`Deleted “${c.name || c.id}”.`, undefined, {
                t: 'Undo',
                run: async () => {
                  await G.undropCase(c.id);
                  await G.open(c.id);
                },
              });
            } catch (e) {
              toast(`It could not be deleted. ${e.message}`, 'bad');
            }
            d.close();
            done();
          },
          'bad',
        ),
        btn('Keep it', () => d.close()),
      ),
    );
}
function casePanel(V) {
  const name = h('input', { placeholder: 'Unnamed investigation', 'aria-label': 'Name of this investigation' }),
    find = h('input', { type: 'search', placeholder: 'Find a case', 'aria-label': 'Find a case', hidden: true }),
    box = h('div');
  G.typed(name, 'the new name', v => (M.c.name = v.trimStart()));
  const line = c =>
    h(
      'li',
      { class: 'row nowrap' },
      h(
        'button',
        { class: 'item grow', 'aria-current': c.id === M.c.id ? 'true' : null, onclick: () => G.open(c.id) },
        h('span', { class: 't' }, c.name || 'Unnamed investigation', c.id === M.c.id && ' (open)'),
        h('span', { class: 's' }, `${c.id}, ${plural(c.nodes.length, 'item')}, ${ago(c.updated)}`),
      ),
      btn('Delete', () => askDelete(c, list), 'sm ghost bad', { 'aria-label': `Delete ${c.name || c.id}` }),
    );
  const openGroups = new Set();
  async function list() {
    const all = await G.cases(),
      q = find.value.trim().toLowerCase(),
      l = q ? all.filter(c => `${c.name} ${c.id} ${c.group || ''}`.toLowerCase().includes(q)) : all,
      by = new Map();
    find.hidden = all.length < 8;
    for (const c of l) (by.get(c.group || '') || by.set(c.group || '', []).get(c.group || '')).push(c);
    const loose = by.get('') || [];
    by.delete('');
    set(
      box,
      [...by]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([g, cs]) =>
          h(
            'details',
            {
              class: 'grp',
              open: !!q || openGroups.has(g) || cs.some(c => c.id === M.c.id),
              ontoggle: e => (e.target.open ? openGroups.add(g) : openGroups.delete(g)),
            },
            h('summary', `${g} (${cs.length})`),
            h('ul', { class: 'list' }, cs.map(line)),
          ),
        ),
      loose.length > 0 && h('ul', { class: 'list' }, loose.map(line)),
      !l.length && h('p', { class: 'note' }, q ? 'No case with this name.' : 'Saved investigations appear here.'),
    );
  }
  const later = debounce(() => box.isConnected && !box.contains(document.activeElement) && list(), 700);
  find.oninput = debounce(list, 150);
  for (const e of ['saved', 'cases', 'dropped']) bus.addEventListener(e, later);
  bus.addEventListener('open', () => {
    name.value = M.c.name;
    list();
  });
  bus.addEventListener('case', () => {
    if (document.activeElement !== name) name.value = M.c.name;
  });
  name.value = M.c.name;
  list();
  return panel(
    'Investigations',
    h(
      'div',
      { class: 'col' },
      name,
      h(
        'div',
        { class: 'row' },
        btn('New', () => G.fresh(), 'sm'),
        btn(
          'Open a file',
          async () => {
            const f = await pickFile('.json,.zip');
            if (f)
              try {
                await openFile(f);
                list();
              } catch (e) {
                toast(e.message, 'bad');
              }
          },
          'sm',
        ),
        btn(
          'Save a copy',
          async e => {
            const r = e.currentTarget.getBoundingClientRect();
            menu(r.left, r.bottom + 4, await saveMenu(M.c, V.picture));
          },
          'sm',
          { 'aria-haspopup': 'menu' },
        ),
        btn('Bin', showBin, 'sm', { title: 'Deleted items and investigations, for 30 days' }),
      ),
      find,
      box,
      h('h3', 'All investigations in one file'),
      copyBox({ small: true }),
    ),
    { id: 'gcases' },
  );
}
export const startSide = V => h('div', { class: 'stack' }, addPanel(), stepPanel(), casePanel(V));
