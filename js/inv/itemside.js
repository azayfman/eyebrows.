import { h, set, panel, btn, fold, link, ago, when, copy, modal, plural, toast } from '../core/dom.js';
import { geoLink } from '../core/coords.js';
import * as G from './model.js';
import { M, bus, KINDS, kindName, node } from './model.js';
import { LOOKUPS, byId, outs } from './lookups.js';
import { askAgain, jobs, lookup, plan, running, MOST } from './jobs.js';
import { sureTag } from './case.js';
import { linkForm } from './linkform.js';
import { detailKey, kindWord, landInWords, pairKey } from './kinds.js';
import { copyTo } from './bring.js';
import { candidates, choose, chooser, telling } from './chooser.js';
import { draft, drafted } from './drafts.js';
import { attach, detach, proofList } from './proof.js';
import { hostOf, pageLink, phished, risky } from './risky.js';
// The right side of the graph: what is known about the selection, what can be looked up, and what the lookups found.
const COLORS = [
  ['', 'Colour of its kind'],
  ['#ff5d6e', 'Red'],
  ['#f0b541', 'Yellow'],
  ['#57e0a5', 'Green'],
  ['#6fa8ff', 'Blue'],
  ['#d6a3ff', 'Purple'],
  ['#f1eef6', 'White'],
];
/** Whether a detail is an address that can be opened. A source may give one that is none, such as https://example.com:99999/. */
const web = v => /^https?:\/\/[^\s/]+/i.test(v) && !!hostOf(v);
/** A piece of the panel. When something in it cannot be read, a line says so and the rest of the panel is still drawn. */
const piece = f => {
  try {
    return f();
  } catch (e) {
    console.warn(e);
    return h('p', { class: 'fine warn' }, 'A part of this could not be shown.');
  }
};
/** Draws again and puts the keyboard back on the button it was on. */
function again(el, f) {
  const k = el.contains(document.activeElement) && document.activeElement.dataset.k;
  f();
  if (k) el.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
}
const typing = el => el.contains(document.activeElement) && document.activeElement.matches('input, textarea, select');
/** Which name stays when items are joined. */
export function askMerge(s, done) {
  let keep = G.byLinks(s)[0];
  const d = modal(
    'Join these items?',
    h(
      'p',
      { class: 'note' },
      'Links, details, notes and sources of all of them are kept. Answers that differ stay side by side. Which name should it have?',
    ),
    h(
      'div',
      { role: 'radiogroup', 'aria-label': 'Name to keep', class: 'pickone' },
      G.byLinks(s).map(n =>
        h(
          'label',
          { class: 'ck' },
          h('input', { type: 'radio', name: 'keep', checked: n === keep, onchange: () => (keep = n) }),
          h(
            'span',
            G.nameOf(n),
            ' ',
            h('span', { class: 'fine' }, `${kindName(n.kind)}, ${plural(G.linked(n.id).size, 'linked item')}`),
          ),
        ),
      ),
    ),
    h(
      'div',
      { class: 'row', style: { marginTop: '10px' } },
      btn(
        'Join them',
        () => {
          G.merge([keep.id, ...s.filter(n => n !== keep).map(n => n.id)]);
          d.close();
          done?.();
        },
        'hot',
      ),
      btn('Cancel', () => d.close()),
    ),
  );
}
/** These two are not one and the same: they are not offered again, and the dotted link between them goes. */
export function keepApart(a, b) {
  G.step(`keeping “${G.nameOf(a)}” and “${G.nameOf(b)}” apart`);
  M.c.apart = [...new Set([...M.c.apart, pairKey(a.id, b.id)])];
  M.c.edges = M.c.edges.filter(e => e.label !== G.SAME || pairKey(e.a, e.b) !== pairKey(a.id, b.id));
  G.changed();
}
export function askLink(s) {
  const i = h('input', { value: 'linked to' }),
    c = h('input', { type: 'checkbox' }),
    turn = h('input', { type: 'checkbox' }),
    d = modal(
      'Link the selection',
      h('p', { class: 'note' }, `Between ${s[0].label} and ${s.length > 2 ? 'the other ' + (s.length - 1) : s[1].label}.`),
      h('label', { class: 'f' }, `${s[0].label.slice(0, 40)} …`, i),
      s.length === 2 && h('label', { class: 'ck' }, turn, `The other way round: from ${s[1].label.slice(0, 40)}`),
      h('label', { class: 'ck', style: { margin: '9px 0' } }, c, 'Not certain'),
      btn(
        'Add link',
        () => {
          G.step('the new link');
          for (const q of s.slice(1))
            G.connect(...(turn.checked ? [q, s[0]] : [s[0], q]), i.value.trim() || 'linked to', { maybe: c.checked });
          G.changed();
          d.close();
        },
        'hot',
      ),
    );
}
/** Says who will be asked what, and starts it. s: items, l: lookups to choose from. */
export function askAll(s, l) {
  const again2 = h('input', { type: 'checkbox', onchange: () => count() }),
    sum = h('p', { class: 'note' }),
    rows = l
      .map(L => ({ L, fit: s.filter(n => L.kinds.includes(n.kind) && L.fits(n)).length }))
      .filter(x => x.fit)
      .map(x => ({
        ...x,
        on: h('input', { type: 'checkbox', checked: x.L.id !== 'shodan', onchange: () => count() }),
        n: h('span', { class: 'fine mono' }),
      })),
    go = btn('Start', start, 'hot'),
    ids = () => rows.filter(r => r.on.checked).map(r => r.L.id);
  function count() {
    for (const r of rows) r.n.textContent = plan(s, [r.L.id], { again: again2.checked }).length;
    const k = plan(s, ids(), { again: again2.checked }).length;
    sum.textContent = k
      ? `${plural(k, 'lookup')}. The name of each item goes to the source it is looked up at.${k > MOST ? ` One run does ${MOST} of them; choose “Run all” again for the rest.` : ''}`
      : 'Nothing is left to look up: all of these were done.';
    go.disabled = !k;
  }
  function start() {
    lookup(s, ids(), { again: again2.checked });
    d.close();
  }
  const d = modal(
    s.length > 1 ? `Look up ${s.length} items` : `Look up ${s[0].label.slice(0, 60)}`,
    sum,
    h('label', { class: 'ck' }, again2, 'Also repeat those that were done before'),
    h(
      'div',
      { class: 'asklist' },
      rows.map(r =>
        h(
          'label',
          { class: 'ck' },
          r.on,
          h('span', { class: 'grow' }, r.L.name, ' ', h('span', { class: 'fine' }, r.L.src)),
          r.n,
        ),
      ),
    ),
    h(
      'div',
      { class: 'row' },
      go,
      btn('Cancel', () => d.close()),
    ),
  );
  if (!plan(s, ids(), { again: false }).length) again2.checked = true;
  count();
}
/** Runs one lookup on the items, and asks first when that means many questions to one source. */
export function ask(s, id) {
  if (s.length > 20) return askAll(s, [byId(id)]);
  lookup(s, [id]);
}
/** act: what the graph can do with a list of items (see graphtab.js). V: the graph. */
export function itemSide(V, act) {
  const selB = h('div'),
    lookB = h('div'),
    logB = h('div');
  let stale = false;
  const top = () =>
    G.byLinks()
      .slice(0, 7)
      .filter(n => G.linked(n.id).size > 1);
  const jump = n => {
    G.pick([n.id]);
    V.show(n.id);
  };
  function nothing() {
    set(
      selB,
      h(
        'p',
        { class: 'note' },
        'Press an item to see what is known about it. Press it twice to go closer. Hold Shift and drag to choose several, or press “Select several”. Right-click, or press and hold, for more. Nothing is asked of other sites until you choose a lookup.',
      ),
      top().length > 0 && [
        h('h3', 'Most linked'),
        top().map(n =>
          h(
            'button',
            { class: 'look', onclick: () => jump(n) },
            h('span', { class: 't' }, G.nameOf(n)),
            h('small', G.linked(n.id).size),
          ),
        ),
      ],
    );
    set(lookB, h('p', { class: 'note' }, 'Choose an item to see what can be looked up.'));
  }
  const colours = s =>
    h(
      'div',
      { class: 'row', role: 'group', 'aria-label': 'Colour', style: { gap: '4px' } },
      COLORS.map(([c, name]) =>
        h('button', {
          class: 'swatch',
          type: 'button',
          title: name,
          'data-k': 'c' + c,
          'aria-label': name,
          'aria-pressed': s.every(q => (q.color || '') === c),
          style: { background: c || KINDS[s[0].kind][1] },
          onclick: () => act.colour(s, c),
        }),
      ),
    );
  const actions = s =>
    h(
      'div',
      { class: 'row', style: { margin: '9px 0' } },
      btn('Select linked', () => act.linked(s), 'sm', { 'data-k': 'linked' }),
      btn(s.every(q => q.pin) ? 'Unpin' : 'Pin', () => act.pin(s), 'sm', {
        'data-k': 'pin',
        title: 'Keep in place when the graph is arranged again',
      }),
      btn('Copy', () => copy(s.map(q => q.label).join('\n')), 'sm', { 'data-k': 'copy' }),
      btn(s.every(q => M.c.targets.includes(q.id)) ? 'Stop watching' : 'Watch', () => act.watch(s), 'sm', { 'data-k': 'watch' }),
      s.length > 1 && [
        btn('Link', () => askLink(s), 'sm', { 'data-k': 'link' }),
        btn('Merge', () => askMerge(s), 'sm', { 'data-k': 'merge' }),
        btn('Hide the rest', () => act.only(s), 'sm', { 'data-k': 'only' }),
      ],
      btn('Copy to another case…', () => copyTo(s), 'sm', { 'data-k': 'bring' }),
      btn(s.length > 1 ? 'Hide items' : 'Hide item', () => act.hide(s), 'sm', { 'data-k': 'hide' }),
      btn('Delete', () => G.remove(s.map(q => q.id)), 'sm bad', { 'data-k': 'del' }),
    );
  /** Writes a detail of an item, or takes it away when there is no value. */
  function saveDetail(m, key, val) {
    key = detailKey(key);
    G.step(`the detail “${key}”`);
    if (val) {
      m.facts[key] = val;
      (m.said ||= {})[key] = ['You'];
    } else {
      delete m.facts[key];
      delete m.said?.[key];
    }
    document.activeElement.blur();
    G.changed();
  }
  /* The name of a detail as it stands on the item, also when it is typed a little differently. */
  const plain = k => fold(k).replace(/[\s_-]+/g, ' ').trim(), // prettier-ignore
    sameDetail = (n, k) => Object.keys(n.facts).find(x => x === k) || Object.keys(n.facts).find(x => plain(x) === plain(k));
  /** The details of an item. Each can be changed or removed where it stands. */
  function details(n, bad) {
    const row = ([k, v]) => {
      const dd = h('dd'),
        key = draftOf(n, 'fact ' + k),
        shown = () =>
          set(
            dd,
            piece(() => [web(v) ? pageLink(`${hostOf(v)} (other site)`, v, {}, bad) : String(landInWords(k, v)), said(n, k)]),
            btn('', () => edit().focus(), 'ghost sm pen', {
              'aria-label': `Change ${k}`,
              title: 'Change or remove',
              'data-k': 'd ' + k,
            }),
          ),
        edit = () => {
          const i = h('textarea', {
              value: String(v),
              'aria-label': k,
              rows: 1,
              oninput: () => fit(),
            }),
            // as high as what stands in it, however many lines that are
            fit = () => {
              i.style.height = 'auto';
              if (i.scrollHeight) i.style.height = `${Math.min(i.scrollHeight + 2, innerHeight * 0.5)}px`;
            },
            kept = draft(key, { i }),
            write = val => {
              const m = node(n.id);
              kept.drop();
              if (!m || val === String(v)) return shown();
              saveDetail(m, k, val);
            },
            f = h(
              'form',
              {
                class: 'col',
                onsubmit: e => {
                  e.preventDefault();
                  write(i.value.trim());
                },
              },
              i,
              h(
                'div',
                { class: 'row' },
                btn('Save', null, 'sm hot', { type: 'submit' }),
                btn('Remove', () => write(''), 'sm bad', { type: 'button' }),
                btn('Cancel', () => (kept.drop(), shown()), 'sm ghost', { type: 'button' }),
              ),
            );
          i.onkeydown = e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              f.requestSubmit();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              kept.drop();
              shown();
            }
          };
          set(dd, f);
          fit();
          requestAnimationFrame(fit); // the list may not be on the page yet
          return i;
        };
      drafted(key) ? edit() : shown();
      return [h('dt', k), dd];
    };
    return h('dl', { class: 'facts own' }, Object.entries(n.facts).map(row));
  }
  let adding = null; // the item whose form for a new detail is open: it stays open while results come in
  /** A form for a detail the person knows. It has the last word over what a source says. */
  function detailForm(n) {
    const k = h('input', {
        placeholder: 'Name, such as LEI',
        'aria-label': 'Name of the detail',
        list: 'details',
        autocomplete: 'off',
      }),
      v = h('input', { placeholder: 'Detail (empty removes it)', 'aria-label': 'Detail' }),
      kept = draft(draftOf(n, 'detail'), { k, v });
    k.onchange = () => {
      const was = sameDetail(n, k.value);
      if (!was) return;
      k.value = was;
      if (v.value) return;
      v.value = n.facts[was];
      // what is there is chosen, so that typing takes its place and does not go behind it
      setTimeout(() => document.activeElement === v && v.select());
    };
    return h(
      'form',
      {
        class: 'col',
        style: { margin: '6px 0' },
        onsubmit: e => {
          e.preventDefault();
          const m = node(n.id),
            typed = k.value.trim().slice(0, 80);
          if (!typed || !m) return k.focus();
          kept.drop();
          adding = null;
          // “entity status” is the detail “Entity status” that is there already, and no second one
          saveDetail(m, sameDetail(m, typed) || typed, v.value.trim());
        },
      },
      k,
      h(
        'datalist',
        { id: 'details' },
        [...new Set([...Object.keys(n.facts), 'LEI', 'SEC number', 'Wikidata number', 'ORCID', 'Date', 'Also known as'])].map(x =>
          h('option', { value: x }),
        ),
      ),
      v,
      h('div', { class: 'row' }, btn('Save detail', null, 'sm', { type: 'submit' })),
    );
  }
  /** What a half-written form of this item is kept under. */
  const draftOf = (n, form) => `${M.c.id}|${form}|${n.id}`;
  function rename(n, done) {
    const i = h('input', { value: n.label, 'aria-label': 'Name' }),
      kept = draft(draftOf(n, 'name'), { i }),
      f = h(
        'form',
        {
          class: 'row nowrap',
          onsubmit: e => {
            e.preventDefault();
            const t = G.clean(n.kind, i.value),
              m = node(n.id),
              other = t && G.find(n.kind, t, n.facts, n.lat != null && [n.lat, n.lon]);
            if (!t || !m) return;
            kept.drop();
            if (other && other !== m) {
              document.activeElement.blur();
              toast(`“${other.label}” is on the graph already. Join the two instead.`);
              return askMerge([m, other]);
            }
            G.step(`the new name of “${m.label}”`);
            G.rename(m, t);
            document.activeElement.blur();
            if (t === n.label) done();
            G.changed();
          },
        },
        i,
        btn('Save', null, 'sm hot', { type: 'submit' }),
        btn('Cancel', () => (kept.drop(), done()), 'sm ghost', { type: 'button' }),
      );
    return [f, i];
  }
  const said = (n, k) => {
    const w = n.said?.[k] || [n.by];
    if (k.endsWith(`(${w[0]})`)) return null; // the name of the detail says it
    return G.sources(n).length > 1 || w[0] !== n.by
      ? h('span', { class: 'fine' }, ' ', w.map(x => (x === 'You' ? 'you' : x)).join(', '))
      : null;
  };
  const LINKS = 8; // how many are listed at first
  /** Two people of one name, of whom nothing more is known to agree. */
  const twins = (n, o) =>
    h(
      'div',
      { class: 'row', style: { padding: '0 6px 6px' } },
      btn('The same person', () => askMerge([n, o]), 'sm', { 'data-k': 'same' + o.id }),
      btn('Two different people', () => keepApart(n, o), 'sm ghost', { 'data-k': 'two' + o.id }),
    );
  function linkLine(n, e) {
    const o = node(e.a === n.id ? e.b : e.a),
      candidate = e.label === 'may be',
      same = e.label === G.SAME,
      name = G.nameOf(o),
      t = candidate && telling(o),
      more = [
        ...(t ? [t.place, t.number, t.date, `Source: ${G.sources(e).join(', ')}`] : []),
        ...Object.entries(e.facts || {}).map(([k, v]) => `${k}: ${v}`),
        e.gone && `No longer listed since ${when(e.gone)}`,
        e.note && `Note: ${e.note}`,
      ].filter(Boolean);
    return h(
      'div',
      { class: 'lline' },
      h(
        'div',
        { class: 'row nowrap' },
        h(
          'button',
          { class: 'look', 'data-k': 'l' + e.id, title: `Source: ${G.sources(e).join(', ')}`, onclick: () => jump(o) },
          h(
            'span',
            { class: 't' },
            same ? `${name} has the same name` : e.a === n.id ? `${e.label} ${name}` : `${name} ${e.label} this`,
          ),
        ),
        !same &&
          btn('Change', () => linkForm(e), 'sm ghost', {
            'data-k': 'e' + e.id,
            'aria-label': `Change the link: ${e.label} ${name}`,
            title: 'Its words, how sure it is, dates and a note',
          }),
        btn('×', () => act.unlink(e), 'sm ghost', {
          'aria-label': `Remove the link: ${e.label} ${name}`,
          title: 'Remove link',
        }),
      ),
      (!candidate || more.length > 0) &&
        h('p', { class: 'fine' }, !candidate && sureTag(e), more.length > 0 && (candidate ? '' : ' ') + more.join('. ')),
      e.files && h('p', { class: 'fine' }, 'Proved by:'),
      e.files && proofList(e),
      same && twins(n, o),
      candidate &&
        e.a === n.id &&
        h(
          'div',
          { class: 'row', style: { padding: '0 6px 6px' } },
          btn('This is the one', () => choose(n, [e], [], act.refuse), 'sm'),
          btn('Not this one', () => act.refuse(n, [o]), 'sm ghost', { title: 'Lookups leave it out from now on' }),
        ),
    );
  }
  /** Other items of this name that are not linked to it as such. */
  function others(n) {
    const l = G.namesakes(n).filter(o => !M.c.edges.some(e => e.label === G.SAME && pairKey(e.a, e.b) === pairKey(n.id, o.id)));
    return (
      l.length > 0 &&
      h(
        'div',
        { class: 'also' },
        h('p', { class: 'fine' }, `${plural(l.length, 'other item has', 'other items have')} this name:`),
        l.slice(0, 5).map(o =>
          h(
            'div',
            { class: 'row nowrap' },
            h('button', { class: 'look', onclick: () => jump(o) }, h('span', { class: 't' }, G.nameOf(o))),
            btn('Join…', () => askMerge([n, o]), 'sm ghost', { 'aria-label': `Join with ${G.nameOf(o)}` }),
          ),
        ),
      )
    );
  }
  /** Links that wait for a decision come first. */
  const waits = e => (e.label === 'may be' || e.label === G.SAME) + 0;
  function one(n) {
    const maybe = candidates(n).length > 1 ? candidates(n) : [], // one by one they would fill pages
      E = M.c.edges
        .filter(e => (e.a === n.id || e.b === n.id) && !maybe.includes(e))
        .sort((a, b) => waits(b) - waits(a) || b.c - a.c),
      note = h('textarea', {
        class: 'itemnote',
        rows: n.note ? Math.min(8, 1 + Math.ceil(n.note.length / 42)) : 2,
        placeholder: 'Your note',
        'aria-label': 'Your note',
        value: n.note || '',
      }),
      head = h('div', { class: 'row nowrap' }),
      title = () =>
        set(
          head,
          h('h3', { class: 'seltitle grow' }, n.label),
          btn(
            'Rename',
            () => {
              const [f, i] = rename(n, title);
              set(head, f);
              i.select();
            },
            'sm ghost',
          ),
        ),
      miss = Object.entries(n.miss || {}),
      bad = risky(),
      site = /^(url|domain)$/.test(n.kind),
      no = site && bad(n.label);
    G.typed(note, `the note on “${n.label}”`, v => {
      const m = node(n.id); // an undo or another tab may have replaced it
      if (m) m.note = v;
    });
    if (drafted(draftOf(n, 'name'))) set(head, rename(n, title)[0]);
    else title();
    set(
      selB,
      head,
      no &&
        h(
          'p',
          { class: 'alarm' },
          phished(n.facts)
            ? `Reported for phishing. Do not open ${n.kind === 'url' ? 'this page' : 'this site'}.`
            : 'Its site was reported for phishing. Do not open this page.',
        ),
      maybe.length > 0 &&
        h(
          'div',
          { class: 'asks' },
          h('p', `${maybe.length} entries may be this one. Only their name fits so far.`),
          h(
            'div',
            { class: 'row' },
            btn('Choose the right one', () => chooser(n, act.refuse), 'sm hot', { 'data-k': 'choose' }),
            btn(
              'None of these',
              () =>
                act.refuse(
                  n,
                  maybe.map(e => node(e.b)),
                ),
              'sm',
              {
                'data-k': 'none',
                title: 'Removes all of them. They stay in the bin for 30 days.',
              },
            ),
          ),
        ),
      note,
      others(n),
      h(
        'div',
        { class: 'row' },
        h(
          'select',
          {
            'aria-label': 'Kind',
            'data-k': 'kind',
            style: { width: 'auto' },
            onchange: e => {
              const k = e.target.value;
              e.target.blur();
              act.kind(n, k);
            },
          },
          Object.entries(KINDS).map(([k, v]) => h('option', { value: k, selected: k === n.kind }, v[0])),
        ),
        M.c.targets.includes(n.id) && h('span', { class: 'tag good' }, 'Watched'),
        n.hide && h('span', { class: 'tag' }, 'Hidden'),
      ),
      details(n, bad),
      h(
        'details',
        { class: 'grp', open: adding === n.id || drafted(draftOf(n, 'detail')) },
        h('summary', { onclick: e => (adding = e.currentTarget.parentNode.open ? null : n.id) }, 'Add a detail'),
        detailForm(n),
      ),
      h(
        'p',
        { class: 'fine' },
        // not “From”: a person in a register of Norway need not be from Norway
        `Source: ${G.sources(n)
          .map(x => (x === 'You' ? 'you' : x))
          .join(', ')}${G.onlyTold(n)}. Added ${ago(n.at)}.`,
      ),
      miss.length > 0 &&
        h(
          'p',
          { class: 'fine warn' },
          `Not fully checked: ${miss.map(([id, m]) => `${byId(id)?.name || id} (${m.part ? 'in part' : 'no answer'})`).join(', ')}. The gaps do not mean that there is nothing.`,
        ),
      miss.length > 0 && askMissing([n]),
      actions([n]),
      h(
        'div',
        { class: 'row' },
        n.url && (!no || !bad(n.url)) && pageLink('Open source page', n.url, {}, bad),
        n.kind === 'url' && web(n.label) && (no || n.label !== n.url) && pageLink('Open page', n.label, {}, bad),
        n.lat != null || act.way(n)
          ? btn('Show on the map', () => act.map(n), 'sm', { 'data-k': 'map' })
          : n.kind === 'place' && btn('Find it on the map', () => act.locate(n), 'sm hot', { 'data-k': 'map' }),
        n.kind === 'place' && btn('Everything around it', () => act.around(n), 'sm', { 'data-k': 'around' }),
        n.lat != null &&
          h(
            'a',
            {
              class: 'btn sm',
              href: geoLink({ lat: n.lat, lon: n.lon, name: n.label, near: n.kind === 'country' ? 0 : n.zoomTo }),
              title: 'Satellite pictures, Sun and shadow, and what is near it',
            },
            'Open in Geolocation',
          ),
      ),
      n.files && [h('h3', 'Evidence'), proofList(n, sha => detach(n, sha))],
      h(
        'div',
        { class: 'row', style: { marginTop: '8px' } },
        btn(n.files ? 'Change the evidence' : 'Attach evidence', () => attach(n), 'sm', {
          'data-k': 'proof',
          title: 'Files that belong to this item, such as photos and documents',
        }),
      ),
      E.length > 0 && [
        h('h3', plural(E.length, 'link')),
        (() => {
          const box = h('div'),
            more = k => {
              E.slice(box.childElementCount, k).forEach(e => box.append(piece(() => linkLine(n, e))));
              const left = E.length - box.childElementCount;
              b.hidden = !left;
              b.textContent =
                left > 200 ? 'Show 200 more' : box.childElementCount > LINKS ? `Show ${left} more` : `Show all ${E.length}`;
            },
            b = btn(
              '',
              () => {
                const k = box.childElementCount;
                all = n.id;
                more(k + 200);
                box.children[k]?.querySelector('button')?.focus({ preventScroll: true });
              },
              'sm',
            );
          // a list that was opened stays open while results come in
          more(all === n.id ? 200 : E.length <= LINKS + 2 ? E.length : LINKS);
          return [box, b];
        })(),
      ],
      h('h3', 'Colour'),
      colours([n]),
    );
  }
  /** Asks once more what gave no answer, or only part of one. */
  const askMissing = s => {
    const l = s.flatMap(n => Object.keys(n.miss || {}).map(id => [n.id, id])),
      busy = l.some(([i, id]) => running(i, id));
    return (
      l.length > 0 &&
      btn(
        busy
          ? 'Asking again…'
          : l.length === 1
            ? 'Ask this again'
            : s.length > 1
              ? `Ask again what gave no answer (${l.length})`
              : 'Ask these again',
        () => askAgain(l),
        'sm',
        { disabled: busy, 'data-k': 'again' },
      )
    );
  };
  let all = null; // the item whose links are all listed
  function several(s) {
    set(
      selB,
      h('h3', { class: 'seltitle' }, `${s.length} items`),
      h('p', { class: 'note' }, s.slice(0, 12).map(G.nameOf).join(', ') + (s.length > 12 ? ` and ${s.length - 12} more` : '')),
      askMissing(s),
      actions(s),
      colours(s),
    );
  }
  function lookups(s) {
    const ks = new Set(s.map(q => q.kind)),
      l = LOOKUPS.filter(x => x.kinds.some(k => ks.has(k))),
      n = s[0],
      many = s.length > 1;
    const row = x => {
      const fit = s.filter(q => x.kinds.includes(q.kind) && x.fits(q)),
        busy = fit.some(q => running(q, x.id)),
        miss = fit.filter(q => q.miss?.[x.id]).length,
        done = fit.length && fit.every(q => q.done?.[x.id]),
        state = !fit.length
          ? 'Does not fit'
          : busy
            ? 'Running…'
            : miss
              ? many
                ? `${miss} not complete`
                : n.miss[x.id].part
                  ? 'Incomplete'
                  : 'No answer'
              : done
                ? 'Done'
                : x.src;
      return h(
        'button',
        {
          class: `look${done && !miss ? ' done' : ''}${miss ? ' miss' : ''}`,
          'data-k': 'k' + x.id,
          disabled: !fit.length || busy,
          title: !fit.length
            ? x.why(n)
            : !many && miss
              ? n.miss[x.id].error
              : done && !many
                ? `Done ${ago(n.done[x.id])}. Asks again. Source: ${x.src}`
                : `Asks ${x.src}`,
          onclick: () => ask(fit, x.id),
        },
        h('span', { class: 't' }, x.name),
        h('small', state),
      );
    };
    set(
      lookB,
      l.length
        ? [
            btn(many ? 'Run all for the selection…' : 'Run all…', () => askAll(s, l), 'sm', { 'data-k': 'all' }),
            [...new Set(l.map(x => x.group))].map(g =>
              h(
                'div',
                { class: 'lookgrp' },
                h('h4', g),
                l.filter(x => x.group === g).map(x => piece(() => row(x))),
              ),
            ),
          ]
        : h(
            'p',
            { class: 'note' },
            `Nothing here can be asked about ${many ? 'these items' : `items of the kind “${kindWord(n.kind)}”`}.`,
          ),
      !many &&
        outs(n).length > 0 &&
        h(
          'div',
          { class: 'lookgrp' },
          h('h4', 'Search on other sites'),
          h('p', { class: 'fine' }, 'These open another site with this name. What you find there has to be added by hand.'),
          h(
            'div',
            { class: 'row', style: { gap: '3px 12px', padding: '2px 6px' } },
            outs(n).map(([t, u]) => link(t, u)),
          ),
        ),
    );
  }
  function draw() {
    // a note that is being written is not pulled away: what is new shows when the field is left
    if (typing(selB)) {
      stale = true;
      const s = [...M.sel].map(node).filter(Boolean);
      if (s.length) again(lookB, () => lookups(s));
      return;
    }
    stale = false;
    const s = [...M.sel].map(node).filter(Boolean);
    if (!s.length) return nothing();
    for (const [el, f] of [
      [selB, () => (s.length > 1 ? several(s) : one(s[0]))],
      [lookB, () => lookups(s)],
    ]) {
      const trouble = piece(() => again(el, f));
      // what was chosen before must not stay there as if it were this
      if (trouble) set(el, h('h3', { class: 'seltitle' }, s.map(n => n.label).join(', ')), trouble);
    }
  }
  selB.addEventListener('focusout', () => setTimeout(() => stale && draw(), 0));
  const logL = h('ul', { class: 'list log' }),
    foot = h('p', { class: 'fine' });
  set(logB, logL, foot);
  const SHOW = 60;
  const drawLog = () => {
    const l = M.c.log.slice(-SHOW).reverse();
    set(
      logL,
      l.map(x => h('li', { class: x.bad ? 'bad' : '' }, x.text, h('span', { class: 'fine' }, '  ' + ago(x.t)))),
      !l.length && h('li', { class: 'note' }, 'What each lookup found is listed here.'),
    );
    foot.textContent =
      M.c.log.length > SHOW
        ? `The newest ${SHOW} of ${M.c.log.length} lines. All of them are on the Case desk, under History.`
        : '';
  };
  let wait = 0;
  // results can come many at a time; the panels are drawn once for all of them
  const soon = () => {
    if (wait) return;
    wait = setTimeout(() => {
      wait = 0;
      draw();
    }, 60);
  };
  bus.addEventListener('graph', soon);
  bus.addEventListener('case', () => !typing(selB) && soon());
  bus.addEventListener('sel', () => {
    if (typing(selB)) document.activeElement.blur();
    draw();
  });
  let had = 0;
  bus.addEventListener('job', () => {
    if (jobs.length !== had || jobs.some(j => j.now.size)) soon();
    had = jobs.length;
  });
  // files arrive a moment after the case they came with
  bus.addEventListener('files', () => [...M.sel].some(i => node(i)?.files) && soon());
  bus.addEventListener('log', drawLog);
  bus.addEventListener('open', () => {
    draw();
    drawLog();
  });
  draw();
  drawLog();
  const parts = { sel: ['Selected', selB], look: ['Lookups', lookB], log: ['Results log', logB] };
  return h(
    'div',
    { class: 'stack' },
    Object.entries(parts).map(([k, [t, b]]) => {
      const p = panel(t, b, { id: 'g' + k });
      p.dataset.tab = k; // the tab it belongs to on a phone
      return p;
    }),
  );
}
