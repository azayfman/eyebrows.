import {
  h,
  set,
  panel,
  btn,
  tabs,
  facts,
  link,
  num,
  ago,
  when,
  day,
  toast,
  copy,
  modal,
  menu,
  download,
  pickFile,
  table,
  plural,
  spinner,
} from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import * as G from './model.js';
import { M, bus, KINDS, kindName, guess, node } from './model.js';
import { graphView } from './graph.js';
import { LOOKUPS, RECIPES, byId, forKind, outs } from './lookups.js';
import { hasClaude, into, needKey } from '../core/claude.js';

/* ---- running lookups ---- */
export const job = {
  on: false,
  stop: false,
  text: '',
  p: 0,
  set(o) {
    Object.assign(job, o);
    bus.dispatchEvent(new Event('job'));
  },
};
const key = (n, id) => (n.done ||= {})[id];
/** Runs one lookup on one item and puts the results on the graph. */
export async function runOn(n, id, onstep) {
  const L = byId(id);
  try {
    const r = await L.run(n, onstep);
    if (!node(n.id)) return [];
    const out = put2graph(n, r, L);
    (n.done ||= {})[id] = Date.now();
    G.log(
      `${L.name} for ${n.label}: ${r.items?.length ? plural(r.items.length, 'result') : r.facts && Object.values(r.facts).some(Boolean) ? 'details added' : 'nothing found'}${r.note ? '. ' + r.note : ''}`,
    );
    G.changed();
    return out;
  } catch (e) {
    G.log(`${L.name} for ${n.label}: ${e.message} (${L.src})`, true);
    return [];
  }
}
export function put2graph(n, r, L) {
  if (r.facts) for (const [k, v] of Object.entries(r.facts)) if (v != null && v !== '') n.facts[k] = v;
  if (r.at && n.lat == null) [n.lat, n.lon] = r.at;
  const out = [];
  for (const i of r.items || []) {
    const o = G.add(
      i.kind,
      i.label,
      { facts: i.facts, url: i.url, by: L.src, lat: i.at?.[0], lon: i.at?.[1] },
      n && { node: n, rel: i.rel, maybe: i.c < 2, back: i.back },
    );
    if (!o) continue;
    out.push(o);
    for (const [k, l, rel, c] of i.extra || []) G.add(k, l, { by: L.src }, { node: o, rel, maybe: (c || 2) < 2 });
  }
  return out;
}
export async function lookup(ns, ids) {
  G.step();
  job.set({ on: true, stop: false, p: 0, text: '' });
  let k = 0;
  const all = ns.flatMap(n => ids.filter(i => byId(i).kinds.includes(n.kind)).map(i => [n, i]));
  for (const [n, i] of all) {
    if (job.stop) break;
    job.set({ text: `${byId(i).name}, ${n.label}`, p: k / all.length });
    await runOn(n, i, q => job.set({ p: (k + q) / all.length }));
    k++;
  }
  job.set({ on: false });
}
export async function recipe(id, label) {
  const R = RECIPES.find(r => r.id === id);
  G.step();
  const n = G.add(R.kind, label);
  if (!n) return;
  if (!M.c.name) {
    M.c.name = `${R.name}: ${n.label}`;
    G.touch();
  }
  G.changed();
  G.pick([n.id]);
  job.set({ on: true, stop: false, p: 0, text: '' });
  G.log(`Started “${R.name}” for ${n.label}`);
  let q = R.steps.map(s => [n, s, 0]),
    done = 0;
  const seen = new Set(q.map(x => x[0].id + x[1])),
    cap = R.deep ? 160 : 40;
  while (q.length && !job.stop && done < cap) {
    const batch = q.splice(0, 3);
    job.set({
      text: batch.map(([m, s]) => `${byId(s).name}, ${m.label}`).join('; '),
      p: done / (done + q.length + batch.length),
    });
    await Promise.all(
      batch.map(async ([m, s, lv]) => {
        const out = await runOn(m, s);
        done++;
        if (R.then && lv < (R.deep ? 3 : 1))
          for (const o of out)
            for (const s2 of R.then[o.kind] || [])
              if (byId(s2).kinds.includes(o.kind) && !seen.has(o.id + s2)) {
                seen.add(o.id + s2);
                q.push([o, s2, lv + 1]);
              }
      }),
    );
  }
  G.log(
    job.stop
      ? `Stopped “${R.name}” after ${done} lookups`
      : `Finished “${R.name}”: ${done} lookups, ${plural(M.c.nodes.length, 'item')} on the graph`,
  );
  job.set({ on: false });
}
export async function sendToGraph(kind, label, o = {}) {
  await G.start();
  G.step();
  const n = G.add(kind, label, { note: o.note, lat: o.lat, lon: o.lon, by: o.from || 'You', facts: o.facts, url: o.url });
  G.changed();
  if (n) G.pick([n.id]);
  toast('Added to the graph');
  return n;
}

const COLORS = ['', '#ff5d6e', '#f0b541', '#57e0a5', '#6fa8ff', '#d6a3ff', '#e9e4d8'];
/* ---- graph tab ---- */
function graphTab() {
  const V = graphView({
      open: n => {
        const l = forKind(n.kind);
        l.length &&
          lookup(
            [n],
            l.slice(0, 3).map(x => x.id),
          );
      },
      menu: ctx,
    }),
    gone = new Set();
  function ctx(n, x, y) {
    if (!n)
      return menu(x, y, [
        { t: 'Fit everything', run: V.fit },
        { t: 'Select all', run: () => G.pick(M.c.nodes.map(q => q.id)) },
        { t: 'Show hidden items', run: unhide },
        {
          t: 'Save as picture',
          run: () =>
            fetch(V.png())
              .then(r => r.blob())
              .then(b => download(M.c.id + '.png', b)),
        },
      ]);
    const s = M.sel.size > 1 ? [...M.sel].map(node) : [n];
    menu(x, y, [
      { head: s.length > 1 ? `${s.length} items` : n.label },
      ...forKind(n.kind)
        .slice(0, 9)
        .map(l => ({ t: l.name, s: key(n, l.id) ? 'Done' : l.src, run: () => lookup(s, [l.id]) })),
      { head: 'Change' },
      { t: 'Select linked', run: () => sel('linked') },
      { t: s.every(q => q.pin) ? 'Unpin' : 'Pin in place', run: () => sel('pin') },
      { t: 'Copy', run: () => copy(s.map(q => q.label).join('\n')) },
      n.url && { t: 'Open source', run: () => open(n.url, '_blank', 'noopener') },
      n.lat != null && { t: 'Show on the map', run: () => toMap(n) },
      { t: M.c.targets.includes(n.id) ? 'Stop watching' : 'Watch in this case', run: () => target(s) },
      { t: 'Hide', run: () => sel('hide') },
      { t: 'Delete', run: () => G.remove(s.map(q => q.id)) },
    ]);
  }
  const unhide = () => {
    M.c.nodes.forEach(n => delete n.hide);
    gone.clear();
    V.hidden.clear();
    chips();
    G.changed();
  };
  const target = s => {
    for (const n of s) M.c.targets = M.c.targets.includes(n.id) ? M.c.targets.filter(t => t !== n.id) : [...M.c.targets, n.id];
    G.touch();
    toast('Watched items: ' + M.c.targets.length);
  };
  function sel(a) {
    const s = [...M.sel].map(node).filter(Boolean);
    if (!s.length) return;
    if (a === 'linked') return G.pick(new Set(s.flatMap(n => [n.id, ...G.linked(n.id)])));
    G.step();
    if (a === 'pin') {
      const all = s.every(n => n.pin);
      s.forEach(n => {
        n.pin = !all;
      });
    }
    if (a === 'hide') {
      s.forEach(n => {
        n.hide = true;
      });
      G.pick([]);
    }
    if (a === 'only') {
      const k = new Set(M.sel);
      M.c.nodes.forEach(n => {
        n.hide = !k.has(n.id);
      });
    }
    G.changed();
  }
  /* left */
  const ta = h('textarea', {
      placeholder: 'One per line:\nexample.org\n8.8.8.8\nAcme Holdings Ltd\n@username',
      'aria-label': 'Things to add, one per line',
    }),
    kd = h(
      'select',
      { 'aria-label': 'Kind' },
      h('option', { value: '' }, 'Work it out for me'),
      Object.entries(KINDS).map(([k, v]) => h('option', { value: k }, v[0])),
    ),
    lk = h('p', { class: 'fine' });
  ta.oninput = () => {
    const l = ta.value.split('\n').filter(x => x.trim());
    lk.textContent = !l.length ? '' : 'Looks like: ' + [...new Set(l.map(x => kindName(guess(x)).toLowerCase()))].join(', ');
  };
  const addNow = () => {
    const l = ta.value
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean);
    if (!l.length) return;
    G.step();
    const n = l
      .slice(0, 300)
      .map(x => G.add(kd.value || guess(x), x))
      .filter(Boolean);
    G.changed();
    G.pick(n.map(x => x.id));
    G.log(`You added ${plural(n.length, 'item')}`);
    ta.value = '';
    ta.oninput();
  };
  const addP = panel(
    'Add to the graph',
    h('div', { class: 'col' }, ta, h('div', { class: 'row nowrap' }, kd, btn('Add', addNow, 'hot')), lk),
    { id: 'gadd' },
  );
  const stepP = panel(
    'Step by step',
    RECIPES.map(r => {
      const i = h('input', { placeholder: r.ask, 'aria-label': r.ask, autocomplete: 'off' });
      return h(
        'details',
        { class: 'grp' },
        h('summary', r.name),
        h('p', { class: 'fine' }, r.about),
        h(
          'form',
          {
            class: 'row nowrap',
            style: { margin: '7px 0 10px' },
            onsubmit: e => {
              e.preventDefault();
              if (job.on) return toast('Another lookup is still running');
              if (i.value.trim()) {
                recipe(r.id, i.value.trim());
                i.value = '';
              }
            },
          },
          i,
          btn('Start', null, 'hot', { type: 'submit' }),
        ),
      );
    }),
    { id: 'gstep' },
  );
  const nameI = h('input', { placeholder: 'Unnamed investigation', 'aria-label': 'Name of this investigation' }),
    listB = h('div');
  nameI.onchange = () => {
    M.c.name = nameI.value.trim();
    G.touch();
    cases();
  };
  async function cases() {
    const l = await G.cases();
    set(
      listB,
      l.length
        ? h(
            'ul',
            { class: 'list' },
            l.map(c =>
              h(
                'li',
                { class: 'row nowrap' },
                h(
                  'button',
                  { class: 'item grow', onclick: () => G.open(c.id) },
                  h('span', { class: 't' }, c.name || 'Unnamed investigation', c.id === M.c.id && ' (open)'),
                  h('span', { class: 's' }, `${c.id}, ${plural(c.nodes.length, 'item')}, ${ago(c.updated)}`),
                ),
                btn(
                  'Delete',
                  () => {
                    const d = modal(
                      'Delete this investigation?',
                      h(
                        'p',
                        `“${c.name || c.id}” with ${plural(c.nodes.length, 'item')} and its evidence files will be removed from this browser. This cannot be undone.`,
                      ),
                      h(
                        'div',
                        { class: 'row', style: { marginTop: '12px' } },
                        btn(
                          'Delete it',
                          async () => {
                            await G.dropCase(c.id);
                            d.close();
                            cases();
                          },
                          'bad',
                        ),
                        btn('Keep it', () => d.close()),
                      ),
                    );
                  },
                  'sm ghost bad',
                ),
              ),
            ),
          )
        : h('p', { class: 'note' }, 'Saved investigations appear here.'),
    );
  }
  const caseP = panel(
    'Investigations',
    h(
      'div',
      { class: 'col' },
      nameI,
      h(
        'div',
        { class: 'row' },
        btn(
          'New',
          () => {
            G.fresh();
            cases();
          },
          'sm',
        ),
        btn(
          'Import',
          async () => {
            const f = await pickFile('.json');
            if (f)
              try {
                if (await G.load(JSON.parse(await f.text()))) toast('Opened');
                cases();
              } catch (e) {
                toast(e instanceof SyntaxError ? 'This file is not a saved investigation.' : e.message);
              }
          },
          'sm',
        ),
        btn('Export', () => download(M.c.id + '.json', JSON.stringify(M.c, null, 1)), 'sm'),
      ),
      listB,
    ),
    { id: 'gcases' },
  );
  /* toolbar */
  const LAY = [
      ['organic', 'Organic'],
      ['tree', 'Tree'],
      ['circle', 'Circle'],
      ['kind', 'By kind'],
      ['groups', 'Groups'],
      ['list', 'List'],
    ],
    lb = LAY.map(([id, n]) => btn(n, () => lay(id), 'sm', { 'aria-pressed': id === 'organic' })),
    listV = h('div', { class: 'wrap', hidden: true, style: { flex: 1, padding: '8px 12px' } });
  const lay = id => {
    lb.forEach((b, i) => b.setAttribute('aria-pressed', LAY[i][0] === id));
    listV.hidden = id !== 'list';
    V.el.hidden = id === 'list';
    V.layout(id);
    if (id === 'list') list();
  };
  const list = () => {
    if (listV.hidden) return;
    set(
      listV,
      table(
        [
          { t: 'Item', f: n => n.label },
          { t: 'Kind', f: n => kindName(n.kind) },
          { t: 'Links', n: 1, f: n => G.linked(n.id).size },
          { t: 'Added by', f: n => n.by },
          { t: 'When', f: n => ago(n.at) },
          {
            t: 'Details',
            f: n =>
              Object.entries(n.facts)
                .slice(0, 2)
                .map(([a, b]) => `${a}: ${String(b).slice(0, 60)}`)
                .join('. '),
          },
        ],
        [...M.c.nodes].sort((a, b) => G.linked(b.id).size - G.linked(a.id).size),
        { onpick: n => G.pick([n.id]) },
      ),
    );
  };
  const un = btn('Undo', G.back, 'sm'),
    re = btn('Redo', G.forth, 'sm'),
    fi = h('input', { type: 'search', placeholder: 'Find', 'aria-label': 'Find on the graph' });
  fi.oninput = () => {
    const l = V.find(fi.value.trim());
    if (l.length === 1) V.show(l[0].id);
  };
  fi.onkeydown = e => {
    if (e.key === 'Enter') {
      const l = V.find(fi.value.trim());
      if (l.length) {
        G.pick(l.map(n => n.id));
        V.show(l[0].id);
      }
    }
  };
  const bar = h(
      'div',
      { class: 'gbar', role: 'toolbar', 'aria-label': 'Graph' },
      lb,
      btn('Fit', V.fit, 'sm'),
      un,
      re,
      btn('Link words', words, 'sm', { title: 'Link items that share the same words or details' }),
      btn('Claude analysis', analyse, 'sm hot'),
      h('span', { class: 'grow' }),
      fi,
    ),
    chipB = h('div', { class: 'chips' });
  function words() {
    const W = new Map(),
      stop = new Set(
        'the and for with from this that http https www com org net limited company group none yes not set'.split(' '),
      );
    for (const n of M.c.nodes)
      for (const w of new Set(
        (
          n.label +
          ' ' +
          Object.entries(n.facts)
            .filter(([k]) => !/score|list|short|title/i.test(k))
            .map(x => x[1])
            .join(' ') +
          ' ' +
          (n.note || '')
        )
          .toLowerCase()
          .match(/[\p{L}\p{N}][\p{L}\p{N}.-]{3,}/gu) || [],
      ))
        if (!stop.has(w) && !/^\d{1,4}$/.test(w)) (W.get(w) || W.set(w, []).get(w)).push(n);
    let k = 0;
    G.step();
    for (const [w, l] of W)
      if (l.length > 1 && l.length < 5)
        for (let i = 1; i < l.length; i++)
          if (!G.linked(l[0].id).has(l[i].id)) {
            G.connect(l[0], l[i], `share “${w}”`, { maybe: true, by: 'Link words' });
            k++;
          }
    G.changed();
    G.log(`Link words added ${plural(k, 'possible link')}`);
    toast(k ? `${plural(k, 'possible link')} added as dashed lines` : 'No shared words found');
    if (V.mode() !== 'list') V.layout('organic');
  }
  function chips() {
    const c = new Map();
    for (const n of M.c.nodes) c.set(n.kind, (c.get(n.kind) || 0) + 1);
    const hid = M.c.nodes.filter(n => n.hide).length;
    set(
      chipB,
      [...c]
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) =>
          h(
            'button',
            {
              type: 'button',
              class: 'chip',
              'aria-pressed': !V.hidden.has(k),
              title: 'Show or hide',
              onclick: () => {
                V.hidden.has(k) ? V.hidden.delete(k) : V.hidden.add(k);
                chips();
                V.paint();
              },
            },
            h('span', { class: 'dot', style: { background: KINDS[k][1] } }),
            KINDS[k][0],
            h('b', n),
          ),
        ),
      hid > 0 && btn(`Show ${hid} hidden`, unhide, 'sm'),
      !c.size && h('span', { class: 'fine' }, 'Solid lines come from a source. Dashed lines mean “may be”.'),
    );
    chipB.append(
      h('span', { class: 'grow' }),
      h('span', { class: 'fine' }, `${plural(M.c.nodes.length, 'item')}, ${plural(M.c.edges.length, 'link')}`),
    );
  }
  /* questions */
  const qi = h('input', {
      placeholder: 'Ask about this graph: who is most linked? how are A and B connected?',
      'aria-label': 'Ask about this graph',
    }),
    qa = h('div', {
      hidden: true,
      style: {
        maxHeight: '38%',
        overflow: 'auto',
        padding: '10px 14px',
        borderTop: '1px solid var(--line)',
        background: 'var(--panel)',
      },
    }),
    askBar = h(
      'form',
      {
        class: 'ask',
        onsubmit: async e => {
          e.preventDefault();
          const q = qi.value.trim();
          if (!q) return;
          qi.value = '';
          qa.hidden = false;
          const b = h('div');
          set(
            qa,
            h(
              'div',
              { class: 'row nowrap' },
              h('b', { class: 'grow' }, q),
              btn(
                'Close',
                () => {
                  qa.hidden = true;
                },
                'sm ghost',
              ),
            ),
            b,
          );
          let a = plain(q);
          if (hasClaude() && !a?.sure) a = { t: await into(b, { task: q, data: brief() }) };
          else
            set(
              b,
              h('p', { class: 'answer' }, a?.t || 'That needs written analysis. '),
              !a &&
                needKey(
                  'Add a Claude key for free questions. Without one I can answer: who is most linked, how two items are connected, what is known about an item, and how many there are of a kind.',
                ),
            );
          if (a?.t) {
            M.c.qa.unshift({ q, a: a.t, t: Date.now() });
            G.touch();
          }
        },
      },
      qi,
      btn('Ask', null, 'hot', { type: 'submit' }),
      btn(
        'Question log',
        () => {
          qa.hidden = false;
          set(
            qa,
            h(
              'div',
              { class: 'row nowrap' },
              h('b', { class: 'grow' }, 'Question log'),
              btn(
                'Close',
                () => {
                  qa.hidden = true;
                },
                'sm ghost',
              ),
            ),
            M.c.qa.length
              ? h(
                  'ul',
                  { class: 'list' },
                  M.c.qa.map(x => h('li', h('b', x.q), h('p', { class: 'fine' }, when(x.t)), h('p', { class: 'answer' }, x.a))),
                )
              : h('p', { class: 'note' }, 'No questions yet.'),
          );
        },
        'ghost',
      ),
    );
  function plain(q) {
    const s = q.toLowerCase(),
      inQ = M.c.nodes
        .filter(n => n.label.length > 2 && s.includes(n.label.toLowerCase()))
        .sort((a, b) => b.label.length - a.label.length),
      top = [...M.c.nodes].sort((a, b) => G.linked(b.id).size - G.linked(a.id).size);
    if (!M.c.nodes.length) return { t: 'The graph is empty.', sure: true };
    if (inQ.length > 1 || (/connect|link|path|between/.test(s) && M.sel.size === 2)) {
      const [a, b] = inQ.length > 1 ? inQ : [...M.sel].map(node),
        from = new Map([[a.id, null]]),
        w = [a.id];
      while (w.length && !from.has(b.id)) {
        const i = w.shift();
        for (const e of M.c.edges) {
          const o = e.a === i ? e.b : e.b === i ? e.a : null;
          if (o && !from.has(o)) {
            from.set(o, [i, e]);
            w.push(o);
          }
        }
      }
      if (!from.has(b.id)) return { t: `No chain of links joins ${a.label} and ${b.label}.`, sure: true };
      const st = [];
      let i = b.id;
      while (from.get(i)) {
        const [p, e] = from.get(i);
        st.unshift(`${node(e.a).label} ${e.maybe ? 'may be ' : ''}${e.label} ${node(e.b).label}`);
        i = p;
      }
      G.pick([a.id, b.id]);
      return { t: `${plural(st.length, 'step')}:\n` + st.join('\n'), sure: true };
    }
    if (/most (linked|connected|important)|central|key (player|item)/.test(s))
      return {
        t: top
          .slice(0, 6)
          .map((n, i) => `${i + 1}. ${n.label}, ${plural(G.linked(n.id).size, 'link')}`)
          .join('\n'),
        sure: true,
      };
    if (/how many/.test(s)) {
      const k = Object.entries(KINDS).find(([, v]) => s.includes(v[0].toLowerCase().slice(0, -1)));
      const l = k ? M.c.nodes.filter(n => n.kind === k[0]) : M.c.nodes;
      return { t: `${plural(l.length, 'item')}${k ? ' of the kind ' + k[1][0].toLowerCase() : ''} on the graph.`, sure: true };
    }
    if (inQ.length === 1 && /what|who|tell|know|about/.test(s)) {
      const n = inQ[0];
      G.pick([n.id]);
      return {
        t: [
          `${n.label} (${kindName(n.kind).toLowerCase()}), added by ${n.by}.`,
          ...Object.entries(n.facts).map(([k, v]) => `${k}: ${v}`),
          ...M.c.edges
            .filter(e => e.a === n.id || e.b === n.id)
            .slice(0, 15)
            .map(e => `${node(e.a).label} ${e.label} ${node(e.b).label}${e.maybe ? ' (not certain)' : ''}`),
        ].join('\n'),
      };
    }
    return null;
  }
  async function analyse() {
    if (!M.c.nodes.length) return toast('The graph is empty');
    if (!hasClaude())
      return modal(
        'Claude analysis',
        needKey(
          'Reads the whole graph and writes what stands out, what is weak, and what to look up next. It uses your own Claude API key.',
        ),
      );
    const b = h('div'),
      d = modal('Claude analysis', h('p', { class: 'note' }, `Reads the ${plural(M.c.nodes.length, 'item')} on this graph.`), b);
    const t = await into(b, {
      task: 'Analyse this link graph. Sections: What stands out, How the main items are connected, Weak or uncertain points, What to look up next (name lookups a public source could answer). Keep it under 450 words.',
      data: brief(),
    });
    if (t) {
      M.c.qa.unshift({ q: 'Claude analysis', a: t, t: Date.now() });
      G.touch();
      d.querySelector('.in').append(
        h(
          'div',
          { class: 'row', style: { marginTop: '10px' } },
          btn('Copy', () => copy(t), 'sm'),
          btn(
            'Use as case summary',
            () => {
              M.c.summary = t;
              G.touch();
              toast('Saved to the case');
            },
            'sm',
          ),
        ),
      );
    }
  }
  /* right */
  const selB = h('div'),
    lookB = h('div'),
    logB = h('div'),
    selP = panel('Selected', selB, { id: 'gsel' }),
    lookP = panel('Lookups', lookB, { id: 'glook' }),
    logP = panel('Results log', logB, { id: 'glog' });
  function selected() {
    const s = [...M.sel].map(node).filter(Boolean);
    if (!s.length) {
      const top = [...M.c.nodes]
        .sort((a, b) => G.linked(b.id).size - G.linked(a.id).size)
        .slice(0, 7)
        .filter(n => G.linked(n.id).size > 1);
      set(
        selB,
        h(
          'p',
          { class: 'note' },
          'Click an item to see what is known about it. Shift-drag to select several. Right-click for more.',
        ),
        top.length > 0 && [
          h('h3', 'Most linked'),
          top.map(n =>
            h(
              'button',
              {
                class: 'look',
                onclick: () => {
                  G.pick([n.id]);
                  V.show(n.id);
                },
              },
              h('span', { class: 't' }, n.label),
              h('small', G.linked(n.id).size),
            ),
          ),
        ],
      );
      set(lookB, h('p', { class: 'note' }, 'Select an item to see what can be looked up.'));
      return;
    }
    const n = s[0],
      many = s.length > 1,
      col = h(
        'div',
        { class: 'row', style: { gap: '4px' } },
        COLORS.map(c =>
          h('button', {
            class: 'swatch',
            type: 'button',
            title: c ? 'Colour' : 'Colour of its kind',
            'aria-label': c || 'Colour of its kind',
            'aria-pressed': (n.color || '') === c,
            style: { background: c || KINDS[n.kind][1] },
            onclick: () => {
              G.step();
              s.forEach(q => {
                if (c) q.color = c;
                else delete q.color;
              });
              G.changed();
              selected();
            },
          }),
        ),
      ),
      note = h('textarea', {
        placeholder: 'Your note',
        value: n.note || '',
        onchange: () => {
          n.note = note.value;
          G.changed();
        },
      }),
      acts = h(
        'div',
        { class: 'row', style: { margin: '9px 0' } },
        btn('Select linked', () => sel('linked'), 'sm'),
        btn(
          s.every(q => q.pin) ? 'Unpin' : 'Pin',
          () => {
            sel('pin');
            selected();
          },
          'sm',
        ),
        btn('Copy', () => copy(s.map(q => q.label).join('\n')), 'sm'),
        btn('Hide', () => sel('hide'), 'sm'),
        many && [
          btn('Link', () => linkUp(s), 'sm'),
          btn('Merge', () => G.merge([...M.sel]), 'sm'),
          btn('Hide the rest', () => sel('only'), 'sm'),
        ],
        btn('Delete', () => G.remove(s.map(q => q.id)), 'sm bad'),
      );
    if (many)
      set(
        selB,
        h('h3', { style: { fontSize: '18px', color: 'var(--text)' } }, `${s.length} items`),
        h(
          'p',
          { class: 'note' },
          s
            .slice(0, 12)
            .map(q => q.label)
            .join(', ') + (s.length > 12 ? '…' : ''),
        ),
        acts,
        col,
      );
    else {
      const E = M.c.edges.filter(e => e.a === n.id || e.b === n.id);
      set(
        selB,
        h('h3', { style: { fontSize: '18px', color: 'var(--text)', overflowWrap: 'anywhere' } }, n.label),
        h(
          'div',
          { class: 'row' },
          h(
            'select',
            {
              'aria-label': 'Kind',
              style: { width: 'auto' },
              onchange: e => {
                G.step();
                n.kind = e.target.value;
                G.changed();
                selected();
              },
            },
            Object.entries(KINDS).map(([k, v]) => h('option', { value: k, selected: k === n.kind }, v[0])),
          ),
          M.c.targets.includes(n.id) && h('span', { class: 'tag good' }, 'Watched'),
        ),
        facts(Object.entries(n.facts).map(([k, v]) => [k, /^https?:\/\//.test(v) ? link('Open', v) : String(v)])),
        h('p', { class: 'fine' }, `Added by ${n.by}, ${ago(n.at)}.`),
        acts,
        h(
          'div',
          { class: 'row' },
          n.url && link('Open source', n.url),
          n.kind === 'url' && link('Open page', n.label),
          n.lat != null && btn('Show on the map', () => toMap(n), 'sm'),
          btn(
            M.c.targets.includes(n.id) ? 'Stop watching' : 'Watch',
            () => {
              target([n]);
              selected();
            },
            'sm',
          ),
        ),
        h('h3', 'Colour and note'),
        col,
        h('div', { style: { height: '6px' } }),
        note,
        E.length > 0 &&
          h(
            'details',
            { class: 'grp', open: E.length < 9, style: { marginTop: '10px' } },
            h('summary', plural(E.length, 'link')),
            E.slice(0, 80).map(e => {
              const o = node(e.a === n.id ? e.b : e.a);
              return h(
                'div',
                { class: 'row nowrap' },
                h(
                  'button',
                  {
                    class: 'look',
                    title: e.by,
                    onclick: () => {
                      G.pick([o.id]);
                      V.show(o.id);
                    },
                  },
                  h('span', { class: 't' }, e.a === n.id ? `${e.label} ${o.label}` : `${o.label} ${e.label} this`),
                  h('small', e.maybe ? 'May be' : ''),
                ),
                btn(
                  '×',
                  () => {
                    G.step();
                    M.c.edges = M.c.edges.filter(x => x !== e);
                    G.changed();
                    selected();
                  },
                  'sm ghost',
                  { 'aria-label': 'Remove link' },
                ),
              );
            }),
          ),
      );
    }
    const ks = [...new Set(s.map(q => q.kind))],
      l = LOOKUPS.filter(x => ks.some(k => x.kinds.includes(k))),
      gr = [...new Set(l.map(x => x.group))];
    set(
      lookB,
      l.length
        ? [
            btn(
              many ? 'Run all for the selection' : 'Run all',
              () =>
                job.on
                  ? toast('Another lookup is still running')
                  : lookup(
                      s,
                      l.map(x => x.id),
                    ),
              'sm',
            ),
            gr.map(g =>
              h(
                'div',
                { class: 'lookgrp' },
                h('h4', g),
                l
                  .filter(x => x.group === g)
                  .map(x => {
                    const d = s.every(q => !x.kinds.includes(q.kind) || key(q, x.id));
                    return h(
                      'button',
                      {
                        class: 'look' + (d ? ' done' : ''),
                        onclick: () => (job.on ? toast('Another lookup is still running') : lookup(s, [x.id])),
                      },
                      h('span', { class: 't' }, x.name),
                      h('small', d ? 'Done' : x.src),
                    );
                  }),
              ),
            ),
          ]
        : h('p', { class: 'note' }, `Nothing to look up for ${kindName(n.kind).toLowerCase()}.`),
      !many &&
        h(
          'div',
          { class: 'lookgrp' },
          h('h4', 'Search on another site'),
          h(
            'div',
            { class: 'row', style: { gap: '3px 12px', padding: '2px 6px' } },
            outs(n).map(([t, u]) => link(t, u)),
          ),
        ),
    );
  }
  function linkUp(s) {
    const i = h('input', { value: 'linked to' }),
      c = h('input', { type: 'checkbox' }),
      d = modal(
        'Link the selection',
        h('p', { class: 'note' }, `From ${s[0].label} to ${s.length > 2 ? 'the other ' + (s.length - 1) : s[1].label}.`),
        h('label', { class: 'f' }, 'What is the link?', i),
        h('label', { class: 'ck', style: { margin: '9px 0' } }, c, 'Not certain'),
        btn(
          'Add link',
          () => {
            G.step();
            s.slice(1).forEach(q => G.connect(s[0], q, i.value.trim() || 'linked to', { maybe: c.checked }));
            G.changed();
            selected();
            d.close();
          },
          'hot',
        ),
      );
  }
  const jobB = h('div'),
    logL = h('ul', { class: 'list log' });
  set(logB, jobB, logL);
  const drawJob = () =>
      set(
        jobB,
        job.on &&
          h(
            'div',
            { class: 'col', style: { marginBottom: '8px' } },
            h(
              'div',
              { class: 'row nowrap' },
              h('span', { class: 'spin' }),
              h('span', { class: 'note grow' }, job.text),
              btn(
                'Stop',
                () => {
                  job.stop = true;
                  job.set({ text: 'Stopping…' });
                },
                'sm',
              ),
            ),
            h('div', { class: 'prog' }, h('i', { style: { width: Math.max(4, job.p * 100) + '%' } })),
          ),
      ),
    drawLog = () =>
      set(
        logL,
        M.c.log
          .slice(-60)
          .reverse()
          .map(x => h('li', { class: x.bad ? 'bad' : '' }, x.text, h('span', { class: 'fine' }, '  ' + ago(x.t)))),
        !M.c.log.length && h('li', { class: 'note' }, 'What each lookup found is listed here.'),
      );
  const all = () => {
    chips();
    selected();
    list();
    un.disabled = !G.canUndo();
    re.disabled = !G.canRedo();
  };
  bus.addEventListener('graph', all);
  bus.addEventListener('sel', selected);
  bus.addEventListener('job', drawJob);
  bus.addEventListener('log', drawLog);
  bus.addEventListener('open', () => {
    nameI.value = M.c.name;
    all();
    drawLog();
    cases();
  });
  for (const e of ['saved', 'cases']) bus.addEventListener(e, cases);
  bus.addEventListener('case', () => {
    if (document.activeElement !== nameI) nameI.value = M.c.name;
  });
  nameI.value = M.c.name;
  all();
  drawLog();
  cases();
  return h(
    'div',
    { class: 'desk' },
    h('div', { class: 'stack' }, addP, stepP, caseP),
    h('div', { class: 'gwrap' }, bar, V.el, listV, chipB, qa, askBar),
    h('div', { class: 'stack' }, selP, lookP, logP),
  );
}
export const toMap = async n => {
  location.hash = '#/map/world';
  const m = await import('../map/map.js');
  m.worldView().go({ name: n.label, sub: kindName(n.kind), lat: n.lat, lon: n.lon, zoom: 12 });
};
/** The case as text for an answer. */
export function brief() {
  const c = M.c;
  return JSON.stringify({
    case: c.name || c.id,
    objective: c.objective,
    items: c.nodes.slice(0, 700).map(n => ({
      id: n.id,
      kind: n.kind,
      name: n.label,
      details: Object.fromEntries(Object.entries(n.facts).map(([k, v]) => [k, String(v).slice(0, 260)])),
      note: n.note,
      from: n.by,
    })),
    links: c.edges
      .slice(0, 1500)
      .map(e => ({ from: node(e.a)?.label, link: e.label, to: node(e.b)?.label, certain: !e.maybe, source: e.by })),
  });
}

/* ---- the section with its tabs ---- */
const TABS = [
  ['case', 'Case desk'],
  ['graph', 'Graph'],
  ['identity', 'Identity intel'],
  ['network', 'Network intel'],
  ['socmint', 'Socmint'],
  ['geoint', 'Geoint'],
  ['media', 'Media forensics'],
  ['corporate', 'Corporate intel'],
  ['threat', 'Threat intel'],
  ['newsint', 'Newsint'],
  ['marint', 'Marint'],
  ['airint', 'Airint'],
  ['evidence', 'Evidence room'],
];
export async function desk() {
  await G.start();
  const made = {},
    id = h('div', { class: 'caseid' }),
    hold = h('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } }),
    t = tabs(TABS, 'graph', x => {
      location.hash = '#/investigate/' + x;
    }),
    el = h('div', { class: 'work' }, h('div', { class: 'subbar' }, t, id), hold);
  const badge = () =>
    set(
      id,
      h('b', M.c.id),
      '  ',
      M.c.name || 'Unnamed investigation',
      '. ',
      G.state.ok ? 'Saved on this device' : h('b', { class: 'bad' }, 'Not saved'),
    );
  for (const e of ['open', 'case']) bus.addEventListener(e, badge);
  bus.addEventListener('saved', badge);
  bus.addEventListener('unsaved', () => {
    badge();
    toast(`The case could not be saved. ${G.state.error} You can still export it.`, 'bad');
  });
  bus.addEventListener('gone', () => toast('This case was deleted in another tab. A new one was started.'));
  badge();
  async function make(x) {
    if (x === 'graph') return graphTab();
    if (x === 'case') return (await import('./case.js')).caseTab();
    if (x === 'geoint') return (await import('./geoint.js')).geoTab();
    if (x === 'media') return (await import('./media.js')).mediaTab();
    if (x === 'evidence') return (await import('./media.js')).evidenceTab();
    return (await import('./intel.js')).intelTab(x);
  }
  let now;
  return {
    el,
    async open(s) {
      const x = (now = TABS.some(q => q[0] === s) ? s : pref('inv.tab', 'graph'));
      put('inv.tab', x);
      t.pick(x);
      [...t.children]
        .find(b => b.getAttribute('aria-selected') === 'true')
        ?.scrollIntoView({ inline: 'center', block: 'nearest' });
      if (!made[x]) {
        set(hold, spinner());
        made[x] = await make(x);
      }
      if (now === x) {
        hold.replaceChildren(made[x]);
        made[x].shown?.();
      }
    },
  };
}
