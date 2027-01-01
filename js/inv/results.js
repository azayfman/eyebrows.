import { h, set, panel, btn, link, download, plural, spinner, compact, toast, tabs, csv } from '../core/dom.js';
import * as G from './model.js';
import { kindName, clean } from './model.js';
import { shortAnswer } from './brief.js';
import { byId, forKind, outs } from './lookups.js';
import { account, BYHAND } from './accounts.js';
import { short } from './ask.js';
import { PICK } from './companies.js';
import { differ, given } from './kinds.js';
import { put2graph } from './desk.js';
import { pageLink, phished, risky } from './risky.js';
// The Results panel of the searching screens: what each lookup found, in a fixed order, before any of it goes on the graph.
const SURE = { 3: ['Certain', 'good'], 2: ['Likely', ''], 1: ['Name match only', 'warn'] };
/** A file name from what was searched, in any script. */
export const fileName = (text, end) =>
  (text
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80) || 'results') + end;
/** "A did not answer, so it was not searched." for a list of { site }. */
export const silent = l => {
  const names = [...new Set(l.map(f => f.site))];
  return `No answer from ${names.join(', ')}, so ${names.length > 1 ? 'they were' : 'it was'} not searched.`;
};
/** "Still waiting for A and B", with a way to stop it. What has arrived is on screen already. */
export const waitingFor = (names, stop) =>
  h(
    'div',
    { class: 'row waiting' },
    spinner(
      names.length > 3
        ? `Asking ${names.length} more sources…`
        : `Still waiting for ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' : ''}${names.at(-1)}…`,
    ),
    btn('Stop waiting', stop, 'sm ghost'),
  );
/** On small screens the results lie below the form: puts the keyboard away and brings them into view. */
export function reveal(el) {
  if (!compact()) return;
  document.activeElement?.blur();
  const p = el.closest('.panel') || el;
  p.classList.add('landing'); // tall enough to reach the top of the screen while it is still empty
  p.scrollIntoView({ block: 'start' }); // at once: a smooth ride stops halfway when results arrive meanwhile
}
/** A text of several parts in small print: what goes past `most` letters waits behind the start of it. */
function small(parts, most, sep = ' ') {
  let k = 1;
  while (k < parts.length && parts.slice(0, k + 1).join(sep).length <= most) k++;
  const start = parts.slice(0, k).join(sep);
  return k < parts.length
    ? h('details', { class: 'fine more' }, h('summary', start), h('div', parts.slice(k).join(sep)))
    : h('p', { class: 'fine' }, start);
}
const sentences = s => s.split(/(?<=[.!?”])\s+(?=[\p{Lu}“"\d])/u);
const web = v => /^https?:\/\//.test(v);
const filled = o => Object.entries(o || {}).filter(([, v]) => given(v));
/** Keeps what is being read in its place while something is put in above it. */
function still(list, change) {
  const box = [list.closest('.body'), document.querySelector('#view'), document.scrollingElement].find(
      x => x && x.scrollTop > 0 && x.scrollHeight > x.clientHeight,
    ),
    top = box && Math.max(0, box.getBoundingClientRect().top),
    mark = box && [...list.children].find(x => x.getBoundingClientRect().bottom > top),
    was = mark?.getBoundingClientRect().top;
  // only when its beginning has been scrolled past: results that land on top are news to somebody who is still at the top
  if (!mark || was >= top) return change();
  change();
  const now = (mark.isConnected ? mark : list.querySelector(`[data-id="${mark.dataset.id}"]`))?.getBoundingClientRect().top;
  if (now != null) box.scrollTop += now - was;
}

/** title: the screen it belongs to, which is named as the source of what the person typed. */
export function results(title) {
  let root = null, // { kind, label, given: details that came with a chosen entry, lat, lon }
    ids = [], // the lookups of this search, in the order they are listed
    chosen = null, // { label, facts, id, src }: the entry that the person said is the right one
    unfold = false, // the list of further sources was opened
    view = 0, // 0 all, or only the results that are this sure
    turn = {}; // the search on screen; the answers to an earlier one are dropped
  /* id -> { rows, facts, note, deeper, failed, error, how, el, on }
     how: 'full', 'none' (no answer), 'half' (it gave nothing while some of its sites were silent), or 'skip' (nobody was asked,
     because the lookup is not for this kind of address or name: that is no fault, and asking again would not help) */
  const found = new Map(),
    waiting = new Set(); // lookups that have not answered yet
  const head = h('div'),
    brief = h('div'), // the short answer, for kinds that have one
    top = h('div'),
    list = h('div'),
    end = h('div'),
    start = h('p', { class: 'note' }, 'Results land here first. You choose what goes on the graph.'),
    el = panel('Results', [head, brief, top, list, end, start], { hide: false });
  const all = () => ids.map(id => found.get(id)).filter(Boolean),
    rows = () => all().flatMap(g => g.rows),
    count = how => all().filter(g => g.how === how).length,
    skipped = id => found.get(id)?.how === 'skip',
    seen = r => !view || r.sure === view,
    has = g => g.rows.length > 0 || g.facts.length > 0;
  /** What is known about the thing itself, for the next lookup: the first source in the list wins. */
  /** Who says a detail: the lookup's source, or the one of its offices that it comes from. */
  const saidBy = (id, k) => found.get(id)?.from[k] || byId(id).src;
  const known = () => Object.fromEntries([...all().flatMap(g => g.facts), ...filled(root.given)].reverse());
  /** Which addresses must not be pressed: what the case calls phishing, and what was searched when a list names it. */
  const bad = () => risky(G.M.c, phished(known()) ? [root.label] : []);
  const asked = () => ({ kind: root.kind, label: root.label, facts: known(), lat: root.lat, lon: root.lon });

  function add(l) {
    G.step();
    const had = new Set(G.M.c.nodes.map(x => x.id)),
      // what is known about it decides which one of this name in the case is meant, or that it is none of them
      n = G.add(root.kind, root.label, { lat: root.lat, lon: root.lon, zoomTo: root.zoomTo, by: title, like: known(), far: 30 }),
      of = new Map(); // lookup -> the item that its answer is about
    for (const [k, v] of filled(root.given)) G.putFact(n, k, v, chosen?.src || title);
    for (const id of ids) {
      const facts = Object.fromEntries(found.get(id)?.facts || []),
        other = differ(n, { kind: n.kind, facts }); // two sources can mean two of one name
      if (other && l.length && !l.some(r => r.id === id)) continue;
      const m = other ? G.add(root.kind, root.label, { by: title, like: facts }) : n;
      // every detail keeps its source, and two sources that disagree both keep theirs
      for (const [k, v] of Object.entries(facts)) G.putFact(m, k, v, saidBy(id, k));
      G.dropTwins(m);
      of.set(id, m);
    }
    const touched = new Set();
    for (const r of l) {
      put2graph(of.get(r.id) || n, { items: [r.i] }, { src: r.src, id: r.id }, { asked: true });
      r.g.on.add(r.key);
      touched.add(r.id);
    }
    G.changed();
    // a search may find details of the thing itself and nothing linked to it
    G.log(`${title}: ${l.length ? plural(l.length, 'result') + ' for ' : ''}${n.label} put on the graph`);
    const twin = !had.has(n.id) && G.namesakes(n).find(x => had.has(x.id)),
      said = l.length ? `${plural(l.length, 'item')} added to the graph` : `${n.label} added to the graph, with its details`;
    toast(
      twin
        ? `${said}. Another item of this name is in the case already: ${G.nameOf(twin)}. If both are one, join them on the graph.`
        : said,
    );
    drawHead();
    for (const id of touched) drawGroup(id);
  }
  const rowEl = r => {
    const { i } = r,
      details = [...filled(i.facts).filter(([k]) => k !== 'Title'), ...filled(i.about)]
        .filter(([, v]) => String(v) !== i.label)
        .map(
          ([k, v]) =>
            `${k}: ${short(String(v))
              .trim()
              .replace(/(?<!\.)\.$/, '')}`,
        ),
      [word, look] = SURE[r.sure],
      name = i.facts?.Title || i.label,
      to = i.url || (web(i.label) ? i.label : ''),
      on = r.g.on.has(r.key),
      // a few old entries have no number by which their register could be asked again
      pick = i.rel === 'may be' && filled(i.facts).length > 0 && !i.noNumber;
    return h(
      'div',
      { class: pick ? 'hit two' : 'hit' },
      h(
        'div',
        { class: 'grow' },
        to && !bad()(to)
          ? link(name, to, { class: 'name' })
          : [h('b', { class: 'name' }, name), to && [' ', pageLink('', to, {}, () => true)]],
        h(
          'div',
          { class: 'fine' },
          h('span', { class: 'tag ' + look }, word),
          ` ${kindName(i.kind)}, ${i.rel === 'may be' ? 'may be this one' : i.rel}${r.over ? `, of ${r.over}` : ''}. ${r.src}`,
        ),
        details.length > 0 && small(details, 150, '. '),
      ),
      h(
        'div',
        { class: 'does' },
        pick && btn('This is the one', () => take(r), 'sm hot'),
        on
          ? h('span', { class: 'fine' }, 'On the graph')
          : btn(
              'Add',
              e => {
                // the button goes away: the keyboard moves on to the next one
                const next = [...list.querySelectorAll('.hit .add')],
                  at = next.indexOf(e.currentTarget);
                add([r]);
                [...list.querySelectorAll('.hit .add')][Math.min(at, next.length - 2)]?.focus({ preventScroll: true });
              },
              'sm add',
              { 'aria-label': `Add ${name}` },
            ),
      ),
    );
  };
  const tryAgain = (id, itself, word = 'Try again') =>
    btn(word, () => (forget(id), ask(id, { fresh: true, itself }), draw()), 'sm ghost', {
      'aria-label': `${word}: ${byId(id).name}`,
    });
  /** What went wrong with one lookup, with another try. */
  const fault = (id, g) => h('p', { class: 'err' }, `${byId(id).name}: ${g.error || silent(g.failed)} `, tryAgain(id));
  const noteOf = g =>
    g.note.replace(PICK, 'Press “This is the one” beside the right one, and the search is done again with its number.');
  function drawGroup(id) {
    const g = found.get(id),
      l = g ? g.rows.filter(seen) : [],
      show = g && (l.length || (!view && g.facts.length)),
      L = byId(id),
      old = list.querySelector(`:scope > [data-id="${id}"]`);
    if (!show) return old?.remove();
    const x = h(
      'section',
      { class: 'finds', 'data-id': id, 'aria-label': L.name },
      h('h3', h('span', L.name), h('span', { class: 'fine' }, L.src), l.length > 1 && h('span', { class: 'cnt' }, l.length)),
      g.note && small(sentences(noteOf(g)), 130),
      !view &&
        g.facts.length > 0 &&
        h(
          'dl',
          { class: 'said' },
          g.facts.map(([k, v]) =>
            h(
              'div',
              h('dt', k),
              ' ',
              h(
                'dd',
                { class: phished({ [k]: v }) ? 'bad' : '' },
                web(v) ? pageLink('Open', v, { 'aria-label': `Open: ${k}` }, bad()) : String(v),
              ),
              g.from[k] && h('span', { class: 'fine' }, ` ${g.from[k]}`),
            ),
          ),
        ),
      l.map(rowEl),
      (g.deeper || g.failed.length > 0) &&
        !waiting.has(id) &&
        h('div', { class: 'row' }, g.failed.length > 0 && fault(id, g), g.deeper && tryAgain(id, true, g.deeper)),
    );
    if (old) return old.replaceWith(x);
    const after = ids.slice(ids.indexOf(id) + 1),
      next = [...list.children].find(c => after.includes(c.dataset.id));
    next ? next.before(x) : list.append(x);
  }
  function drawHead() {
    const l = rows(),
      left = l.filter(r => !r.g.on.has(r.key) && seen(r));
    set(
      head,
      root &&
        h(
          'div',
          { class: 'row', style: { marginBottom: '6px' } },
          h(
            'b',
            { class: 'grow', style: { minWidth: '120px', overflowWrap: 'anywhere' } },
            `${root.label} `,
            h('span', { class: 'tag' }, kindName(root.kind)),
          ),
          left.length > 0 && btn(view ? `Add these ${left.length} to graph` : 'Add all to graph', () => add(left), 'sm hot'),
          all().some(g => g.route?.length > 1) &&
            btn(
              'Show on the map',
              async () => (await import('./desk.js')).wayToMap(root.label, all().find(g => g.route).route),
              'sm',
            ),
          !l.length && all().some(has) && btn('Add to graph', () => add([]), 'sm hot'),
          (l.length > 0 || all().some(has)) && btn('Export', save, 'sm'),
        ),
      root?.why && h('p', { class: 'note' }, root.why),
      chosen &&
        h(
          'p',
          { class: 'note' },
          `Taken as ${chosen.label}. `,
          btn('Undo', () => run(root.kind, root.label, ids), 'sm ghost', {
            'aria-label': 'Undo: search by the name alone again',
          }),
        ),
    );
  }
  function drawTop() {
    const l = rows(),
      kinds = [3, 2, 1].map(c => [c, l.filter(r => r.sure === c).length]).filter(x => x[1]),
      good = all().filter(has).length,
      bad = ids.filter(id => found.get(id)?.how === 'none' || found.get(id)?.failed.length),
      none = ids.filter(
        id => !waiting.has(id) && found.get(id) && !has(found.get(id)) && !bad.includes(id) && !skipped(id),
      ).length,
      unfit = count('skip');
    if (view && !kinds.some(x => x[0] === view)) view = 0;
    const bar =
      kinds.length > 1 &&
      tabs(
        [[0, `All ${l.length}`], ...kinds.map(([c, n]) => [c, `${SURE[c][0]} ${n}`])],
        view,
        c => {
          view = c;
          ids.forEach(drawGroup);
          drawHead();
        },
        { 'aria-label': 'How sure' },
      );
    set(
      top,
      waiting.size > 0 &&
        waitingFor(
          ids.filter(id => waiting.has(id)).map(id => byId(id).src),
          giveUp,
        ),
      good > 0 &&
        ids.length > 1 &&
        h(
          'p',
          { class: 'fine' },
          [
            l.length
              ? `${plural(l.length, 'result')} from ${good} of ${plural(ids.length, 'lookup')}`
              : `Details from ${plural(good, 'lookup')}`,
            none && `${none} found nothing`,
            unfit && `${unfit} ${unfit > 1 ? 'do' : 'does'} not fit`,
          ]
            .filter(Boolean)
            .join(', ') + '.',
          bad.length > 0 && h('span', { class: 'warn' }, ` ${plural(bad.length, 'lookup')} got no full answer, see below.`),
        ),
      bar,
    );
  }
  function drawEnd() {
    const quiet = ids.filter(id => found.get(id) && !waiting.has(id) && !has(found.get(id))),
      failed = quiet.filter(id => found.get(id).how === 'none' || found.get(id).failed.length),
      unfit = quiet.filter(skipped),
      empty = quiet.filter(id => !failed.includes(id) && !unfit.includes(id)),
      able = ids.length - unfit.length,
      nothing = !waiting.size && ids.length > 0 && !all().some(has),
      told = found.get(empty[0]),
      hand = root?.kind === 'username' && ids.includes('sweep'),
      // what else can be asked about this, once the first answers are in
      more = root && !waiting.size ? forKind(root.kind).filter(L => !ids.includes(L.id) && L.fits(asked())) : [];
    set(
      end,
      nothing &&
        h(
          'p',
          { class: 'note' },
          !able
            ? 'Nothing was asked, so this says nothing about it.'
            : count('none') >= able
              ? 'No source answered, so nothing was checked. Try again later.'
              : count('none') + count('half') >= able
                ? 'Nothing found, but no source answered in full. Try again later.'
                : count('none') + count('half')
                  ? 'Nothing found in the sources that answered.'
                  : 'Nothing found.',
        ),
      failed.length > 0 &&
        h(
          'div',
          { class: 'noanswer' },
          failed.map(id => {
            const g = found.get(id);
            return [fault(id, g), g.note && small(sentences(noteOf(g)), 130)];
          }),
          failed.length > 1 &&
            btn('Ask all of these again', () => failed.forEach(id => (forget(id), ask(id, { fresh: true }))) || draw(), 'sm'),
        ),
      unfit.map(id =>
        h(
          'p',
          { class: 'fine' },
          'Not asked: ',
          h('b', byId(id).name),
          ` ${found.get(id).note.replace(/ Nothing was asked\.$/, '')}`,
        ),
      ),
      // one lookup says why it found nothing; many of them would fill the screen with it
      empty.length === 1 && ids.length < 3
        ? [told.note && h('p', { class: 'fine' }, noteOf(told)), told.deeper && tryAgain(empty[0], true, told.deeper)]
        : empty.length > 0 &&
            h(
              'details',
              { class: 'grp' },
              h('summary', nothing ? 'What each lookup said' : `Nothing found in ${plural(empty.length, 'more lookup')}`),
              empty.map(id => {
                const g = found.get(id);
                return h(
                  'p',
                  { class: 'fine' },
                  h('b', byId(id).name),
                  ` (${byId(id).src})${g.note ? `: ${noteOf(g)}` : ': nothing.'} `,
                  g.deeper && tryAgain(id, true, g.deeper),
                );
              }),
            ),
      more.length > 0 &&
        h(
          'details',
          { class: 'grp more', open: nothing || unfold, ontoggle: e => e.target.isConnected && (unfold = e.target.open) },
          h('summary', `More sources: ${plural(more.length, 'lookup')} not asked yet`),
          h(
            'div',
            { class: 'row' },
            more.map(L => btn(L.name, () => also([L.id]), 'sm', { 'data-tip': `Asks ${L.src}` })),
            more.length > 1 && btn('Ask them all', () => also(more.map(L => L.id)), 'sm hot'),
          ),
        ),
      hand && byHand(),
      root &&
        h(
          'div',
          { class: 'row', style: { marginTop: '10px', gap: '3px 12px' } },
          h('span', { class: 'fine' }, 'On other sites:'),
          outs(root)
            .filter(([t]) => !hand || !BYHAND.some(x => x[0] === t))
            .map(([t, u]) => link(t, u)),
        ),
    );
  }
  function drawBrief() {
    const l = shortAnswer(root.kind, root.label, id =>
      !ids.includes(id) ? undefined : waiting.has(id) ? 'waiting' : found.get(id),
    );
    set(
      brief,
      l.length > 0 &&
        h(
          'dl',
          { class: 'brief', 'aria-label': 'Short answer' },
          l.map(([q, a, known]) => h('div', h('dt', q), h('dd', { class: known ? '' : 'unknown' }, a))),
        ),
    );
  }
  const draw = id => {
    el.classList.add('fill');
    start.remove();
    drawHead();
    drawBrief();
    drawTop();
    still(list, () => (id ? drawGroup(id) : ids.forEach(drawGroup)));
    drawEnd();
  };
  function save() {
    const from = r =>
      (r.i.facts?.Title ? [['Title', r.i.facts.Title]] : []).concat(
        filled(r.i.facts).filter(([k]) => k !== 'Title'),
        filled(r.i.about),
      );
    download(
      fileName(root.label, '.csv'),
      csv([
        ['Kind', 'Result', 'Link', 'How sure', 'Source', 'Details', 'Address'],
        ...ids.flatMap(id =>
          (found.get(id)?.facts || []).map(([k, v]) => ['Detail', String(v), k, '', saidBy(id, k), '', web(v) ? v : '']),
        ),
        ...rows().map(r => [
          kindName(r.i.kind),
          r.i.label,
          r.i.rel,
          SURE[r.sure][0],
          r.src,
          from(r)
            .map(x => x.join(': '))
            .join('; '),
          r.i.url,
        ]),
      ]),
      'text/csv',
    );
  }

  /* ---- asking ---- */
  /** Forgets what a lookup said, but not which of its results are on the graph already. */
  const forget = id => {
    const on = found.get(id)?.on;
    found.set(id, { rows: [], facts: [], from: {}, note: '', failed: [], on: on || new Set() });
  };
  const seenAt = site => account(site, root.label, { by: 'You looked', url: BYHAND.find(x => x[0] === site)[1](root.label) });
  /** Writes down that the reader looked on a site: true when the account is there, false when it is not. The same again takes it back. */
  function look(site, there) {
    root.looked.get(site) === there ? root.looked.delete(site) : root.looked.set(site, there);
    const g = found.get('sweep'),
      i = seenAt(site),
      key = [i.kind, i.label, i.rel].join('|');
    g.rows = g.rows.filter(r => r.key !== key);
    if (root.looked.get(site)) g.rows.push({ i, id: 'sweep', g, key, src: 'You looked', sure: 1 });
    draw('sweep');
    end.querySelector(`[data-look="${site}|${there}"]`)?.focus({ preventScroll: true });
  }
  /** The sites that only the reader can look at, in one row, each with "there" and "not there". */
  const byHand = () =>
    h(
      'div',
      { class: 'byhand' },
      h('h4', 'Look yourself'),
      h(
        'p',
        { class: 'fine' },
        `These sites give an app like this one no answer. Open one, and tick whether ${root.label} is there: what you tick as there joins the results.`,
      ),
      h(
        'ul',
        BYHAND.map(([site, at]) => {
          const was = root.looked.get(site),
            tick = (there, sign, words) =>
              btn(sign, () => look(site, there), 'sm ' + (there ? 'yes' : 'no'), {
                'data-look': `${site}|${there}`,
                'aria-pressed': String(was === there),
                'aria-label': `${site}: ${words}`,
                title: words,
              });
          return h(
            'li',
            { class: was === undefined ? '' : was ? 'there' : 'not' },
            link(site, at(root.label)),
            tick(true, '✓', 'the account is there'),
            tick(false, '✕', 'no such account'),
          );
        }),
      ),
    );
  /** Takes down what a lookup has found, or has found so far. */
  function keep(id, r) {
    const g = found.get(id),
      L = byId(id),
      had = new Set(),
      put = i => {
        const key = [i.kind, i.label, i.rel].join('|');
        if (had.has(key)) return;
        had.add(key);
        // the officers of a company that may be this one are no surer than the company
        const over = i.on && g.rows.find(r => r.i.kind === i.on.kind && r.i.label === i.on.label),
          c = i.c in SURE ? i.c : 2;
        g.rows.push({ i, id, g, key, src: i.by || r.by || L.src, over: over?.i.label, sure: Math.min(c, over?.sure ?? c) });
      };
    g.rows = [];
    g.facts = filled(r.facts);
    g.from = r.from || (r.by && r.by !== L.src ? Object.fromEntries(g.facts.map(([k]) => [k, r.by])) : {});
    g.route = r.route;
    g.note = r.note || '';
    g.deeper = r.deeper;
    g.failed = r.failed || [];
    if (r.at) [root.lat, root.lon, root.zoomTo] = [...r.at, r.zoomTo];
    for (const i of r.items || []) {
      const one = { ...i, label: clean(i.kind, i.label) };
      put(one);
      for (const [k, l, rel, c] of i.extra || []) put({ kind: k, label: l, rel, c: c || 1, by: i.by });
    }
    if (id === 'sweep') for (const [site, there] of root.looked) if (there) put(seenAt(site));
    // the surest first, and otherwise in the order that the source gave
    g.rows.sort((a, b) => b.sure - a.sure);
  }
  async function ask(id, how = {}) {
    const me = turn,
      { stop } = me,
      mine = () => turn === me && me.stop === stop;
    if (!found.has(id)) forget(id);
    waiting.add(id);
    try {
      const r = await byId(id).run(asked(), {
        signal: stop.signal,
        ...how,
        // some lookups ask many registers: what the quick ones say is shown while a slow one is still waited for
        part: r => {
          if (!mine() || !waiting.has(id)) return;
          keep(id, r);
          draw(id);
        },
      });
      if (!mine()) return;
      if (r.skipped) Object.assign(found.get(id), { how: 'skip', note: r.note });
      else {
        keep(id, r);
        found.get(id).how = r.failed?.length && !r.items?.length ? 'half' : 'full';
      }
    } catch (e) {
      if (!mine()) return;
      Object.assign(found.get(id), { how: 'none', error: e.message.replace(/([^.!?])$/, '$1.') });
    }
    waiting.delete(id);
    draw(id);
  }
  /** Asks further lookups about the same thing; their answers come below the others. */
  function also(more) {
    ids.push(...more);
    more.forEach(id => ask(id));
    draw();
  }
  function giveUp() {
    turn.stop.abort();
    turn.stop = new AbortController();
    for (const id of waiting)
      Object.assign(found.get(id), {
        how: found.get(id).rows.length ? 'half' : 'none',
        error: `you did not wait for ${byId(id).src}.`,
      });
    waiting.clear();
    draw();
  }
  /** Goes on with one of several entries of the same name: its number is known from here on. */
  const take = r =>
    run(root.kind, root.label, ids, { pick: { label: r.i.label, facts: { ...r.i.facts }, id: r.id, src: r.src } });
  /** why: a word on how the text was understood. given: what is known already, such as the number that was typed. pick: the entry of an earlier search that the person chose. */
  async function run(kind, label, which, { why, pick, given } = {}) {
    turn.stop?.abort();
    const me = (turn = { stop: new AbortController() });
    chosen = pick || null;
    root = { kind, label, why, looked: new Map(), given: pick?.facts || given || {} };
    ids = [...which];
    view = 0;
    unfold = false;
    found.clear();
    waiting.clear();
    list.replaceChildren();
    const rest = ids.filter(id => id !== pick?.id);
    // the source of the chosen entry goes first: what it says about it, such as other numbers, helps the rest
    const first = pick && ask(pick.id);
    if (first) rest.forEach(id => (forget(id), waiting.add(id)));
    const go = () => Promise.all(rest.map(id => ask(id)));
    const asking = first || go();
    draw();
    reveal(el);
    await asking;
    if (first && turn === me) await go();
  }
  return { el, run };
}
