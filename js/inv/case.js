import {
  h,
  set,
  panel,
  btn,
  tabs,
  table,
  num,
  day,
  when,
  ago,
  toast,
  copy,
  download,
  plural,
  debounce,
  fold,
  spinner,
} from '../core/dom.js';
import { tiles, bars, countBy } from '../core/charts.js';
import * as G from './model.js';
import { M, bus, kindName, node } from './model.js';
import { RECIPES } from './lookups.js';
import { backwards, keyOf, onOwnClock, readDate, readSpan } from './kinds.js';
import { evidenceOf } from './evidence.js';
import { brief, briefCut } from './questions.js';
import { events, spanOf } from './timeline.js';
import { drawn } from './drawn.js';
import { anew, caseList } from './caselist.js';
import { showCase } from './onmap.js';
import { PARTS, originText, pictures, report, reportPage } from './report.js';
import { check, checksFor, isChecking, saw, show as showWatched, unseen, unseenCases, EVERY } from './watch.js';
import { hasClaude, into, needKey, price } from '../core/claude.js';
import { linkForm } from './linkform.js';
import { copyBox } from './copies.js';
import { jobBar } from './jobbar.js';
import { showBin } from './bin.js';
import { draft, drafted } from './drafts.js';
const go = n => {
  G.pick([n.id]);
  location.hash = '#/investigate/graph';
};
/** A tag that says how sure a link is, in words and with a colour. */
export const sureTag = e =>
  h('span', { class: 'tag ' + (e.by === 'You' ? '' : e.c === 3 ? 'good' : e.c === 1 ? 'warn' : '') }, G.sureOf(e));
/** A list that shows its first entries and offers the rest. */
function longList(rows, line, first = 200) {
  const ul = h('ul', { class: 'list' }),
    foot = h('div'),
    more = to => {
      rows.slice(ul.childElementCount, to).forEach(r => ul.append(line(r)));
      const left = rows.length - ul.childElementCount;
      set(
        foot,
        left > 0 &&
          h(
            'div',
            { class: 'row', style: { marginTop: '8px' } },
            btn(`Show ${Math.min(left, first)} more`, () => more(ul.childElementCount + first), 'sm'),
            h('span', { class: 'fine' }, `${num(ul.childElementCount)} of ${num(rows.length)} shown`),
          ),
      );
    };
  more(first);
  return h('div', ul, foot);
}
/** A field of the open case. It is saved while you type, and one Undo takes a whole visit to the field back. */
function field(k, label, tag = 'textarea', a = {}) {
  const i = h(tag, { value: M.c[k] || '', 'aria-label': label, ...a });
  G.typed(i, `editing the ${label.toLowerCase()}`, v => (M.c[k] = v));
  i.fresh = () => {
    if (document.activeElement !== i && i.value !== (M.c[k] || '')) i.value = M.c[k] || '';
  };
  return i;
}
export function caseTab() {
  let tab = 'all',
    live = []; // functions that bring what is on screen up to date
  const out = h('div', { class: 'caseout' }),
    t = tabs(
      [
        ['all', 'Cases'],
        ['over', 'Overview'],
        ['conn', 'Connections'],
        ['time', 'Timeline'],
        ['report', 'Report'],
        ['groups', 'Collections'],
        ['search', 'Search all cases'],
        ['hist', 'History'],
      ],
      tab,
      x => {
        tab = x;
        draw();
      },
      { of: out },
    );
  const turnTo = x => {
      if (tab !== x) out.scrollTop = 0;
      tab = x;
      t.pick(x);
      return draw();
    },
    every = caseList(async () => {
      await turnTo('over');
      if (!M.c.name) out.querySelector('input')?.focus();
    }),
    all = () => (every.draw(), every),
    V = { all, over, conn, time, report: reportTab, groups, search, hist };
  let turn = 0;
  const draw = async () => {
    const mine = ++turn,
      was = live;
    live = [];
    try {
      const x = await V[tab]();
      if (mine === turn) set(out, x);
    } catch (e) {
      live = was;
      if (mine === turn) set(out, h('p', { class: 'note bad' }, `This could not be shown. ${e.message}`));
    }
  };

  /* ---- overview ---- */
  async function over() {
    const c = M.c,
      files = await evidenceOf(c.id).catch(() => null),
      st = h(
        'select',
        {
          'aria-label': 'State',
          onchange: () => {
            G.step('changing the state');
            c.status = st.value;
            G.touch();
          },
          style: { width: 'auto' },
        },
        ['Open', 'On hold', 'Closed'].map(x => h('option', { selected: c.status === x }, x)),
      ),
      names = [...new Set((await G.cases()).map(x => x.group).filter(Boolean))],
      sb = h('div'),
      name = field('name', 'Name', 'input', { placeholder: 'Unnamed investigation' }),
      aim = field('objective', 'Question', 'textarea', { placeholder: 'The question this case should answer' }),
      sum = field('summary', 'Summary', 'textarea', { placeholder: 'What you know so far', rows: 6 }),
      grp = field('group', 'Collection', 'input', { placeholder: 'None', list: 'groups' });
    const count = h('div'),
      drawCount = () =>
        set(
          count,
          tiles([
            [num(c.nodes.length), 'items'],
            [num(c.edges.length), 'links'],
            [num(c.edges.filter(e => e.c < 2).length), 'name matches only'],
            [files ? num(files.length) : 'Not known', 'evidence files'],
          ]),
          h(
            'p',
            { class: 'fine', style: { marginTop: '8px' } },
            `${c.id}. Started ${when(c.created)}, last changed ${ago(c.updated)}.`,
          ),
          c.nodes.length > 0 &&
            bars(
              countBy(c.nodes, n => kindName(n.kind)),
              { max: 8 },
            ),
        );
    const fromB = h('div'),
      drawFrom = () => {
        const o = G.origin(c);
        set(fromB, o && h('p', { class: 'note origin' + (o.asked ? '' : ' warn') }, originText(o)));
      };
    drawFrom();
    let lately = [];
    const watchB = h('div', { class: 'watchbox' }),
      drawWatch = () => {
        lately = [...new Set([...lately, ...unseen(c.id)])];
        anew(watchB, () => {
          set(watchB, otherB, watched(lately));
          look.disconnect();
          onView.clear();
          const rows = watchB.querySelectorAll('li.new');
          for (const r of rows) look.observe(r);
          // what changed is watched no more, so there is nothing left to look at
          if (!rows.length) saw(c.id);
        });
      },
      otherB = h('div'),
      /* Once somebody has had what changed in front of them for a moment, it no longer counts as new on the button of this section.
         One line of it is enough, and it goes by the line: a long list as a whole never fits on a phone. */
      onView = new Set(),
      seen = () => {
        if (!onView.size || !unseen(c.id).length) soon = clearTimeout(soon);
        else
          soon ||= setTimeout(() => {
            soon = 0;
            if (document.hidden) seen();
            else if (watchB.isConnected) saw(c.id);
          }, 1500);
      },
      look = new IntersectionObserver(
        l => {
          for (const x of l)
            onView[x.isIntersecting && (x.intersectionRatio > 0.6 || x.intersectionRect.height > 70) ? 'add' : 'delete'](
              x.target,
            );
          seen();
        },
        { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
      );
    let soon = 0;
    others(otherB);
    drawCount();
    drawWatch();
    live = [name.fresh, aim.fresh, sum.fresh, grp.fresh, drawCount, drawFrom, drawWatch, () => (st.value = c.status)];
    return h(
      'div',
      { class: 'cols2', style: { alignItems: 'start' } },
      panel(
        'This case',
        h(
          'div',
          { class: 'col' },
          fromB,
          h('label', { class: 'f' }, 'Name', name),
          h('label', { class: 'f' }, 'What you want to find out', aim),
          h('label', { class: 'f' }, 'Summary', sum),
          h(
            'div',
            { class: 'row', style: { alignItems: 'end' } },
            h('label', { class: 'f' }, 'State', st),
            h(
              'label',
              { class: 'f grow' },
              'Collection of cases it belongs to',
              grp,
              h(
                'datalist',
                { id: 'groups' },
                names.map(x => h('option', { value: x })),
              ),
            ),
          ),
          h(
            'div',
            { class: 'row' },
            btn(
              `Write a summary with Claude${hasClaude() ? `, ${price(brief().length, { written: 1200 })}` : ''}`,
              async () => {
                if (!hasClaude()) return set(sb, needKey('Writes the summary from what is on the graph.'));
                const letGo = G.hold(c);
                const x = await into(sb, {
                  task: 'Write a case summary of at most 180 words: what is confirmed, what is only possible, and what is still open.',
                  data: brief(),
                }).finally(letGo);
                // the answer goes to the case it was asked for, also when another one is open by now
                if (x)
                  G.within(c, () => {
                    G.step('the summary by Claude');
                    c.summary = x;
                    G.touch();
                  });
              },
              'sm',
            ),
            briefCut() && h('span', { class: 'fine' }, briefCut()),
          ),
          sb,
        ),
        { hide: false },
      ),
      h(
        'div',
        { class: 'col' },
        panel(
          'In numbers',
          [
            count,
            c.nodes.some(n => n.lat != null) &&
              h(
                'div',
                { class: 'row', style: { marginTop: '8px' } },
                btn('Show its places on the map', () => showCase(), 'sm'),
              ),
          ],
          { hide: false },
        ),
        panel(
          'Copies and bin',
          [copyBox(), h('div', { class: 'row', style: { marginTop: '8px' } }, btn('Open the bin', showBin, 'sm'))],
          {
            hide: false,
          },
        ),
        panel('Watched items', watchB, { hide: false }),
        panel(
          'Start something',
          h(
            'div',
            { class: 'row' },
            RECIPES.map(r => btn(r.name, () => startRecipe(r), 'sm', { title: r.about })),
          ),
          { hide: false },
        ),
      ),
    );
  }
  async function startRecipe(r) {
    location.hash = '#/investigate/graph';
    (await import('./desk.js')).ask('graph', r.id);
  }
  /** Other cases in which something changed that nobody has looked at. */
  async function others(box) {
    const ids = unseenCases().filter(id => id !== M.c.id),
      l = ids.length ? (await G.cases()).filter(x => ids.includes(x.id)) : [];
    set(
      box,
      l.map(x =>
        h(
          'p',
          { class: 'row nowrap' },
          h('span', { class: 'grow' }, `${plural(unseen(x.id).length, 'watched item')} changed in “${x.name || x.id}”.`),
          btn('Show', () => showWatched(x.id), 'sm', { 'aria-label': `Show what changed in ${x.name || x.id}` }),
        ),
      ),
    );
  }
  /** lately: the items whose change is new to the reader. */
  function watched(lately) {
    const c = M.c,
      isNew = n => lately.includes(n.id),
      all = c.targets.map(node).filter(Boolean),
      tg = [...all.filter(isNew), ...all.filter(n => !isNew(n))], // what changed comes first
      busy = isChecking(c),
      auto = h('input', {
        type: 'checkbox',
        checked: c.auto,
        onchange: () => {
          G.step('the automatic checks');
          c.auto = auto.checked;
          c.asks = false;
          every.disabled = !c.auto;
          G.touch();
          G.flush();
        },
      }),
      every = h(
        'select',
        {
          'aria-label': 'How often',
          disabled: !c.auto,
          style: { width: 'auto' },
          onchange: () => {
            G.step('how often the items are checked');
            c.every = +every.value;
            G.touch();
          },
        },
        Object.entries(EVERY).map(([k, v]) => h('option', { value: k, selected: +k === c.every }, v)),
      );
    if (!tg.length)
      return h('p', { class: 'note' }, 'Choose “Watch” on an item in the graph, and it is looked up again to see what changed.');
    return [
      h(
        'p',
        { class: 'note' },
        `Every lookup that fits is run again, except posts, web pages and nearby cameras: ${plural(
          tg.reduce((k, n) => k + checksFor(n).length, 0),
          'lookup',
        )} for ${plural(tg.length, 'item')}. The names go to the sources each time.`,
      ),
      h(
        'div',
        { class: 'row', style: { margin: '7px 0' } },
        h('label', { class: 'ck' }, auto, 'Check them by themselves'),
        every,
      ),
      h(
        'p',
        { class: 'fine' },
        `${c.checked ? `Last checked ${when(c.checked)}.` : 'Not checked again yet.'} Automatic checks run for every case that has them switched on, whichever part of this site is open, but only while it is open in a tab.`,
      ),
      btn(busy ? 'Checking…' : 'Check now', () => check(M.c), 'sm hot', { disabled: busy }),
      h(
        'ul',
        { class: 'list' },
        tg.map(n => {
          const [last, ...old] = n.changes || [];
          return h(
            'li',
            { class: isNew(n) && 'new' },
            h(
              'div',
              { class: 'row nowrap' },
              h(
                'button',
                { class: 'item grow', onclick: () => go(n) },
                h('span', { class: 't' }, n.label, isNew(n) && h('b', { class: 'tag newtag' }, 'New')),
                h('span', { class: 's' }, kindName(n.kind)),
              ),
              btn(
                'Remove',
                () => {
                  G.step(`the watch on “${n.label}”`);
                  c.targets = c.targets.filter(x => x !== n.id);
                  G.touch();
                },
                'sm ghost',
                { 'aria-label': `Stop watching ${n.label}` },
              ),
            ),
            h('p', { class: last?.bad ? 'fine warn' : 'fine' }, last ? `${when(last.t)}: ${last.what}` : 'No check yet'),
            old.length > 0 &&
              h(
                'details',
                h('summary', { class: 'fine' }, `Earlier checks (${old.length})`),
                old.map(x => h('p', { class: 'fine' }, `${when(x.t)}: ${x.what}`)),
              ),
          );
        }),
      ),
    ];
  }

  /* ---- connections ---- */
  function conn() {
    if (!M.c.nodes.length) return h('p', { class: 'note' }, 'The graph is empty.');
    const tb = h('div'),
      name = i => (node(i) ? G.nameOf(node(i)) : ''),
      f = h(
        'select',
        { 'aria-label': 'Which links', style: { width: 'auto' } },
        [
          ['', 'All links'],
          ['3', 'Certain'],
          ['2', 'Likely'],
          ['1', 'Name match only'],
          ['you', 'Your own links'],
          ['gone', 'No longer listed'],
        ].map(([v, t]) => h('option', { value: v, selected: v === which }, t)),
      ),
      list = () => {
        const l = M.c.edges.filter(e =>
            !f.value
              ? true
              : f.value === 'you'
                ? e.by === 'You'
                : f.value === 'gone'
                  ? e.gone
                  : e.by !== 'You' && e.c === +f.value,
          ),
          off = l.filter(e => node(e.a)?.hide || node(e.b)?.hide).length;
        set(
          tb,
          h(
            'p',
            { class: 'fine' },
            `${plural(l.length, 'link')}${off ? `, ${off} with an item that is hidden on the graph` : ''}.`,
          ),
          table(
            [
              { t: 'From', f: e => name(e.a), sort: e => name(e.a) },
              { t: 'Link', f: e => e.label, sort: e => e.label },
              { t: 'To', f: e => name(e.b), sort: e => name(e.b) },
              { t: 'How sure', f: e => [sureTag(e), e.gone && ' no longer listed'], sort: e => e.c },
              { t: 'Source', f: e => G.sources(e).join(', '), sort: e => e.by },
              {
                t: 'Details',
                f: e =>
                  [...Object.entries(e.facts || {}).map(([k, v]) => `${k}: ${v}`), e.note && `Note: ${e.note}`]
                    .filter(Boolean)
                    .join(', '),
              },
              {
                t: '',
                f: e =>
                  btn(
                    'Change',
                    ev => {
                      ev.stopPropagation();
                      linkForm(e);
                    },
                    'sm ghost',
                    { 'aria-label': `Change the link: ${name(e.a)} ${e.label} ${name(e.b)}` },
                  ),
              },
            ],
            l,
            { onpick: e => go(node(e.a)), label: 'Links' },
          ),
        );
      };
    f.onchange = () => {
      which = f.value;
      list();
    };
    list();
    live = [() => anew(tb, list)];
    return h(
      'div',
      { class: 'cols2', style: { alignItems: 'start' } },
      panel(
        'Most linked',
        bars(
          G.byLinks()
            .slice(0, 20)
            .map(n => [G.nameOf(n), G.linked(n.id).size, null, n])
            .filter(x => x[1]),
          { onpick: r => go(r[3]), max: 20 },
        ),
        { hide: false },
      ),
      panel('Every link', [f, tb], { hide: false }),
    );
  }

  /* ---- timeline ---- */
  const HINT = 'Such as 2020, 2020-03, 2020-03-05 or 2020-03-05 14:30';
  /** The form for an event of your own. n: the event to change, or none for a new one. */
  function eventForm(n, done) {
    const d = h('input', { value: n?.facts.Date || '', placeholder: HINT, 'aria-label': 'Date' }),
      until = h('input', { value: n?.facts.Until || '', placeholder: 'Only when it lasted longer', 'aria-label': 'Until' }),
      w = h('input', { value: n?.label || '', placeholder: 'What happened', 'aria-label': 'What happened' }),
      note = h('textarea', { value: n?.note || '', placeholder: 'Note (you can leave this empty)', 'aria-label': 'Note' }),
      no = h('p', { class: 'fine bad', role: 'alert' }),
      kept = draft(eventKey(n), { d, until, w, note }),
      say = (text, at) => {
        no.textContent = text;
        at.focus();
      },
      unread = v =>
        /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(v)
          ? `Day and month cannot be told apart in “${v}”. Write it as year-month-day, such as 2020-03-05.`
          : `“${v}” cannot be read as a date. Write it ${HINT[0].toLowerCase() + HINT.slice(1)}.`;
    return h(
      'form',
      {
        class: 'col',
        onsubmit: ev => {
          ev.preventDefault();
          const what = w.value.trim(),
            [typed, ends] = [d, until].map(i => i.value.trim()),
            span = readSpan(typed),
            end = ends ? readDate(ends) : span?.to;
          if (!what) return say('Write what happened.', w);
          if (!span) return say(typed ? unread(typed) : `Write when it happened. ${HINT}.`, d);
          if (ends && !end) return say(unread(ends), until);
          if (ends && span.to && span.to.iso !== end.iso)
            return say('The first field has an end of its own. Write the end in one of the two fields only.', until);
          if (end && backwards(span.from, end)) return say('It ends before it begins. Look at the two dates again.', until);
          const [date, last] = [span.from, end].map(x => (x ? onOwnClock(x).iso.replace('T', ' ') : '')),
            lasts = last && last !== date ? last : '';
          if (!n && G.find('event', what, { Date: date })?.facts.Date === date)
            return say('This event is already in the case. Press Edit beside it to change it.', w);
          G.step(n ? `changing “${n.label}”` : `adding “${what}”`);
          if (n) {
            const m = node(n.id);
            G.rename(m, what);
            m.facts.Date = date;
            (m.said ||= {}).Date = ['You'];
            if (lasts) {
              m.facts.Until = lasts;
              m.said.Until = ['You'];
            } else {
              delete m.facts.Until;
              delete m.said.Until;
            }
            m.note = note.value.trim();
          } else G.add('event', what, { facts: { Date: date, ...(lasts && { Until: lasts }) }, note: note.value.trim() });
          G.changed();
          kept.drop();
          done();
        },
      },
      h('div', { class: 'fromto' }, h('label', { class: 'f' }, 'Date', d), h('label', { class: 'f' }, 'Until', until)),
      h('label', { class: 'f' }, 'What happened', w),
      note,
      no,
      h(
        'div',
        { class: 'row' },
        btn(n ? 'Save' : 'Add event', null, 'hot', { type: 'submit' }),
        n && btn('Cancel', () => (kept.drop(), done()), '', { type: 'button' }),
      ),
    );
  }
  const eventKey = n => `${M.c.id}|event|${n?.id || ''}`;
  let onlyPicked = false, // only the items that are chosen on the graph
    seenPart = {}, // the part of time that the drawn timeline shows, and of which case
    withNames = false, // dates of items that only share a name are listed too
    ownOnly = false,
    sought = '', // what was typed under “Find in the timeline”
    which = '', // the links that are listed under Connections
    asked = ''; // what was typed under “Search all cases”
  function time() {
    let e = events().reverse(); // newest first
    const box = h('div'),
      undo = h('div'),
      find = h('input', {
        type: 'search',
        placeholder: 'Find in the timeline',
        'aria-label': 'Find in the timeline',
        value: sought,
      }),
      mine = h('input', { type: 'checkbox', checked: ownOnly }),
      odd = h('input', { type: 'checkbox', checked: withNames }),
      oddL = h('label', { class: 'ck' }, odd, h('span')),
      some = h('input', { type: 'checkbox', checked: onlyPicked }),
      someL = h('label', { class: 'ck' }, some, h('span'));
    if (seenPart.id !== M.c.id) seenPart = { id: M.c.id };
    const pic = drawn({ open: x => go(x.n), moved: () => listSoon(), view: seenPart });
    /** part: only another part of time is shown, so the picture is up to date already. */
    const list = part => {
      e = events().reverse();
      const q = fold(find.value),
        sel = [...M.sel].filter(node),
        few = onlyPicked && sel.length,
        fits = e.filter(x => (!ownOnly || x.own) && (!few || M.sel.has(x.n.id)) && (!q || fold(x.what).includes(q))),
        drawnL = fits.filter(x => withNames || !x.unsure),
        k = fits.filter(x => x.unsure).length;
      if (part !== true) pic.show(drawnL);
      const l = pic.el.hidden ? drawnL : drawnL.filter(pic.shown),
        rest = drawnL.length - l.length;
      someL.hidden = !sel.length;
      someL.lastChild.textContent = `Only the ${plural(sel.length, 'item')} chosen on the graph`;
      oddL.hidden = !k;
      oddL.lastChild.textContent = `Also ${plural(k, 'date')} of items that only share a name`;
      set(undo, G.nextUndo() && btn(`Undo ${G.nextUndo()}`, () => G.back(), 'sm'));
      set(
        box,
        h(
          'p',
          { class: 'fine' },
          `${plural(l.length, 'date')}, the newest first.${rest ? ` ${num(rest)} more ${rest > 1 ? 'lie' : 'lies'} outside the part of time that is drawn above.` : ''}${fits.length > drawnL.length ? ` ${num(fits.length - drawnL.length)} more ${fits.length - drawnL.length > 1 ? 'hang on a name match only and are' : 'hangs on a name match only and is'} left out.` : ''}`,
          rest > 0 && [' ', btn('Show the whole time', () => pic.fit(), 'sm')],
        ),
        l.length
          ? longList(
              l,
              x => {
                // one that was being changed is still open, with what was typed
                if (x.own && drafted(eventKey(x.n)))
                  return h(
                    'li',
                    eventForm(x.n, () => list()),
                  );
                const li = h(
                  'li',
                  h(
                    'div',
                    { class: 'row nowrap' },
                    h(
                      'button',
                      { class: 'item grow', onclick: () => go(x.n) },
                      h('span', { class: 's mono' }, x.at == null ? 'No date' : spanOf(x)),
                      h('span', { class: 't' }, x.what, x.unsure && [' ', h('span', { class: 'tag warn' }, 'Not confirmed')]),
                      x.own && x.n.note && h('span', { class: 's' }, x.n.note),
                    ),
                    x.own &&
                      btn(
                        'Edit',
                        () =>
                          set(
                            li,
                            eventForm(x.n, () => list()),
                          ),
                        'sm ghost',
                        { 'aria-label': `Edit ${x.what}` },
                      ),
                    x.own && btn('Delete', () => G.remove([x.n.id]), 'sm ghost bad', { 'aria-label': `Delete ${x.what}` }),
                  ),
                );
                return li;
              },
              250,
            )
          : h(
              'p',
              { class: 'note' },
              q || ownOnly || k ? 'No date fits.' : 'No dates yet. Registrations, filings, breaches and articles bring them.',
            ),
      );
    };
    const soon = debounce(() => list(), 200),
      listSoon = debounce(() => list(true), 120);
    some.onchange = () => {
      onlyPicked = some.checked;
      list();
    };
    find.oninput = () => {
      sought = find.value;
      soon();
    };
    odd.onchange = () => {
      withNames = odd.checked;
      list();
    };
    mine.onchange = () => {
      ownOnly = mine.checked;
      list();
    };
    const add = h('div'),
      drawAdd = () => set(add, eventForm(null, drawAdd));
    drawAdd();
    list();
    live = [() => (box.contains(document.activeElement) && document.activeElement.matches('input, textarea') ? null : list())];
    return [
      panel(
        'When things happened',
        [
          h(
            'div',
            { class: 'row' },
            h('div', { class: 'grow' }, find),
            h('label', { class: 'ck' }, mine, 'Only your own events'),
            undo,
          ),
          someL,
          oddL,
          pic.el,
        ],
        { hide: false },
      ),
      h(
        'div',
        { class: 'cols2', style: { alignItems: 'start' } },
        panel('Dates found in the material', box, { hide: false }),
        panel('Add an event of your own', add, { hide: false }),
      ),
    ];
  }

  /* ---- report ---- */
  let full = null,
    odd = false,
    picked = false, // only the items that are chosen on the graph
    everyKind = false, // with the kinds that are switched off on the graph
    partsOpen = false;
  const without = new Set(); // parts that are left out
  async function reportTab() {
    const c = M.c;
    let files = [],
      no = '';
    try {
      files = await evidenceOf(c.id);
    } catch (e) {
      no = `The evidence files could not be read (${e.message}), so they are missing below.`;
    }
    const all = full ?? c.nodes.length <= 150,
      only = G.unsure(c).size,
      sel = [...M.sel].filter(i => node(i)),
      some = picked && sel.length ? new Set(sel) : null,
      off = c.kindsOff.filter(k => c.nodes.some(n => n.kind === k)),
      doc = report(c, files, all, odd, { without, some, off: everyKind ? [] : off }),
      names = h('input', {
        type: 'checkbox',
        checked: odd,
        onchange: () => {
          odd = names.checked;
          draw();
        },
      }),
      chosen = h('input', {
        type: 'checkbox',
        checked: !!some,
        disabled: !sel.length,
        onchange: () => {
          picked = chosen.checked;
          draw();
        },
      }),
      s = h(
        'select',
        {
          'aria-label': 'Length of the report',
          style: { width: 'auto' },
          onchange: () => {
            full = s.value === 'all';
            draw();
          },
        },
        h('option', { value: 'main', selected: !all }, 'Main points'),
        h('option', { value: 'all', selected: all }, 'Everything'),
      ),
      // the pictures come a moment later; what is saved or printed waits for them
      ready = pictures(doc, c, files, some, everyKind),
      when_ = f => async () => {
        await ready;
        f();
      };
    return h(
      'div',
      h(
        'div',
        { class: 'row noprint', style: { justifyContent: 'center', marginBottom: '10px' } },
        s,
        only > 0 &&
          h(
            'label',
            { class: 'ck', title: 'Also lists items and dates that only share a name with something in this case' },
            names,
            `With name matches (${num(only)})`,
          ),
        off.length > 0 &&
          !some &&
          h(
            'label',
            { class: 'ck', title: 'These kinds are switched off with the buttons under the graph' },
            h('input', {
              type: 'checkbox',
              checked: everyKind,
              onchange: e => {
                everyKind = e.target.checked;
                draw();
              },
            }),
            `With the kinds switched off on the graph (${off.map(kindName).join(', ')})`,
          ),
        btn(
          'Print or save as PDF',
          when_(() => print()),
          'hot',
        ),
        btn('Copy text', () => copy(doc.innerText)),
        btn(
          'Download page',
          when_(() => download(c.id + '-report.html', reportPage(c, doc), 'text/html')),
        ),
      ),
      h(
        'details',
        { class: 'grp noprint parts', open: partsOpen, ontoggle: e => (partsOpen = e.target.open) },
        h('summary', `What goes into the report${without.size || some ? ' (not everything)' : ''}`),
        h(
          'div',
          { class: 'ticks' },
          Object.entries(PARTS).map(([k, t]) =>
            h(
              'label',
              { class: 'ck' },
              h('input', {
                type: 'checkbox',
                checked: !without.has(k),
                onchange: e => {
                  e.target.checked ? without.delete(k) : without.add(k);
                  draw();
                },
              }),
              t,
            ),
          ),
        ),
        h(
          'label',
          { class: 'ck' },
          chosen,
          sel.length
            ? `Only the ${plural(sel.length, 'item')} chosen on the graph`
            : 'Only the items chosen on the graph (none are chosen now)',
        ),
      ),
      no && h('p', { class: 'note bad' }, no),
      doc,
    );
  }

  /* ---- collections ---- */
  /** Changes something about a saved case that may not be open. */
  const change = async (id, f) => {
    const c = await G.grab(id);
    if (!c) return;
    G.within(c, () => {
      f(c);
      G.touch();
    });
    await G.flush();
  };
  /** Items that stand in more than one of these cases. */
  const shared = l => {
    const m = new Map();
    for (const c of l)
      for (const n of c.nodes) {
        const k = n.kind + '|' + keyOf(n.kind, n.label);
        (m.get(k) || m.set(k, new Map()).get(k)).set(c.id, { c, n });
      }
    return [...m.values()]
      .filter(x => x.size > 1)
      .map(x => [...x.values()])
      .sort((a, b) => b.length - a.length);
  };
  const openAt = async x => {
    if (await G.open(x.c.id)) {
      const n = node(x.n?.id);
      n ? go(n) : (location.hash = '#/investigate/graph');
    }
  };
  async function groups() {
    const l = await G.cases(),
      by = new Map(),
      name = h('input', { placeholder: 'Name of the new collection', 'aria-label': 'Name of the new collection' }),
      kept = draft('group', { name }),
      loose = l.filter(c => !c.group),
      pickB = loose.map(c => [c, h('input', { type: 'checkbox', checked: c.id === M.c.id })]);
    for (const c of l) if (c.group) (by.get(c.group) || by.set(c.group, []).get(c.group)).push(c);
    return h(
      'div',
      { class: 'cols2', style: { alignItems: 'start' } },
      h(
        'div',
        { class: 'col' },
        !by.size &&
          h(
            'p',
            { class: 'note' },
            'A collection holds cases that belong together, and shows which items stand in several of them.',
          ),
        [...by].map(([g, cs]) => {
          const s = shared(cs),
            w = cs.filter(c => c.targets?.length);
          return panel(
            g,
            [
              h(
                'p',
                { class: 'fine' },
                `${plural(cs.length, 'case')}, ${plural(
                  cs.reduce((k, c) => k + c.nodes.length, 0),
                  'item',
                )}.`,
              ),
              h(
                'ul',
                { class: 'list' },
                cs.map(c =>
                  h(
                    'li',
                    { class: 'row nowrap' },
                    h(
                      'button',
                      { class: 'item grow', onclick: () => openAt({ c }) },
                      h('span', { class: 't' }, c.name || 'Unnamed investigation', c.id === M.c.id && ' (open)'),
                      h(
                        'span',
                        { class: 's' },
                        `${plural(c.nodes.length, 'item')}, ${plural(c.targets?.length || 0, 'watched item')}, ${ago(c.updated)}`,
                      ),
                    ),
                    btn('Take out', () => change(c.id, x => (x.group = '')).then(draw), 'sm ghost'),
                  ),
                ),
              ),
              w.length > 0 &&
                h(
                  'div',
                  { class: 'row' },
                  btn(
                    'Check all watched items now',
                    async () => {
                      for (const x of w) {
                        const c = await G.grab(x.id);
                        if (c) await check(c);
                      }
                      if (tab === 'groups') draw();
                    },
                    'sm',
                  ),
                  btn(
                    w.every(c => c.auto) ? 'Stop checking them by themselves' : 'Check them by themselves, once a day',
                    async () => {
                      const on = !w.every(c => c.auto);
                      for (const x of w)
                        await change(x.id, c => {
                          c.auto = on;
                          if (on) c.every = 24;
                        });
                      draw();
                    },
                    'sm',
                  ),
                ),
              h('h3', 'Items in several of these cases'),
              s.length
                ? longList(
                    s,
                    x =>
                      h(
                        'li',
                        h('b', x[0].n.label),
                        ' ',
                        h('span', { class: 'fine' }, kindName(x[0].n.kind)),
                        h(
                          'div',
                          { class: 'row' },
                          x.map(y => btn(y.c.name || y.c.id, () => openAt(y), 'sm ghost')),
                        ),
                      ),
                    20,
                  )
                : h('p', { class: 'note' }, 'None so far.'),
            ],
            { hide: false },
          );
        }),
      ),
      panel(
        'New collection',
        loose.length
          ? h(
              'form',
              {
                class: 'col',
                onsubmit: async e => {
                  e.preventDefault();
                  const g = name.value.trim(),
                    on = pickB.filter(x => x[1].checked);
                  if (!g || !on.length) return toast(g ? 'Choose at least one case.' : 'Give the collection a name.');
                  for (const [c] of on) await change(c.id, x => (x.group = g));
                  kept.drop();
                  draw();
                },
              },
              name,
              pickB.map(([c, i]) =>
                h('label', { class: 'ck' }, i, `${c.name || 'Unnamed investigation'} (${plural(c.nodes.length, 'item')})`),
              ),
              btn('Make collection', null, 'hot', { type: 'submit' }),
              h('p', { class: 'fine' }, 'Using the name of a collection that exists adds the cases to it.'),
            )
          : h(
              'p',
              { class: 'note' },
              l.length ? 'Every saved case is in a collection already.' : 'There are no saved cases yet.',
            ),
        { hide: false },
      ),
    );
  }

  /* ---- search ---- */
  async function search() {
    const q = h('input', {
        type: 'search',
        placeholder: 'Names, notes, details, summaries and answers in every saved case',
        'aria-label': 'Search all cases',
        value: asked,
      }),
      o = h('div'),
      all = [...new Set((await G.cases()).map(c => c.group).filter(Boolean))],
      g = h(
        'select',
        { 'aria-label': 'Which cases', style: { width: 'auto' } },
        h('option', { value: '' }, 'All cases'),
        all.map(x => h('option', { value: x }, x)),
      );
    let turn = 0;
    const run = debounce(async () => {
      const s = fold(q.value),
        mine = ++turn;
      if (s.length < 2) return set(o, h('p', { class: 'fine' }, 'Type at least two letters.'));
      set(o, spinner('Searching…'));
      const cs = (await G.cases()).filter(c => !g.value || c.group === g.value);
      if (mine !== turn) return; // something else was typed meanwhile
      const r = [];
      for (const c of cs) {
        for (const [what, t] of [
          ['Name', c.name],
          ['Question', c.objective],
          ['Summary', c.summary],
          ...(c.qa || []).map(x => ['Answer', `${x.q} ${x.a}`]),
        ])
          if (t && fold(t).includes(s)) r.push({ c, what, text: t, rank: what === 'Name' ? 1 : 4 });
        for (const n of c.nodes) {
          const l = fold(n.label),
            f = Object.entries(n.facts || {}).find(([, v]) => fold(String(v)).includes(s));
          const rank = l === s ? 0 : l.startsWith(s) ? 2 : l.includes(s) ? 3 : f || fold(n.note || '').includes(s) ? 5 : null;
          if (rank != null)
            r.push({
              c,
              n,
              rank,
              what: kindName(n.kind),
              text: n.label,
              why: rank === 5 ? (f ? `${f[0]}: ${String(f[1]).slice(0, 120)}` : 'In your note') : '',
            });
        }
      }
      r.sort((a, b) => a.rank - b.rank);
      const key = x => x.n.kind + '|' + keyOf(x.n.kind, x.n.label),
        inCases = new Map();
      for (const x of r) if (x.n) (inCases.get(key(x)) || inCases.set(key(x), new Set()).get(key(x))).add(x.c.id);
      set(
        o,
        h(
          'p',
          { class: 'fine' },
          `${plural(r.length, 'match', 'matches')} in ${plural(cs.length, 'case')}. Evidence files are not searched.`,
        ),
        table(
          [
            {
              t: 'Found',
              f: x =>
                h(
                  'div',
                  x.text.length > 160 ? around(x.text, s) : x.text,
                  x.n &&
                    inCases.get(key(x)).size > 1 && [
                      ' ',
                      h('span', { class: 'tag good' }, `In ${inCases.get(key(x)).size} cases`),
                    ],
                  x.why && h('div', { class: 'fine' }, x.why),
                ),
            },
            { t: 'What it is', f: x => x.what },
            { t: 'Case', f: x => x.c.name || x.c.id },
          ],
          r,
          { onpick: openAt, label: 'Matches' },
        ),
      );
    }, 250);
    q.oninput = g.onchange = () => {
      asked = q.value;
      run();
    };
    if (asked) run();
    return panel(
      'Search all cases',
      [h('div', { class: 'row nowrap' }, h('div', { class: 'grow' }, q), all.length > 0 && g), o],
      { hide: false },
    );
  }
  // the part of a long text where the words are
  const around = (t, s) => {
    const i = Math.max(0, fold(t).indexOf(s) - 60);
    return (i ? '…' : '') + t.slice(i, i + 160) + '…';
  };

  /* ---- history ---- */
  function hist() {
    const box = h('div'),
      only = h('input', { type: 'checkbox', onchange: () => list() }),
      list = () => {
        const l = M.c.log.filter(x => !only.checked || x.bad).reverse();
        set(
          box,
          l.length
            ? longList(l, x => h('li', { class: x.bad ? 'bad' : '' }, h('span', { class: 'mono' }, when(x.t)), '  ', x.text))
            : h(
                'p',
                { class: 'note' },
                only.checked ? 'Everything that was asked was answered.' : 'Nothing has been looked up in this case.',
              ),
        );
        box.querySelector('ul')?.classList.add('log');
      };
    list();
    live = [list];
    return panel(
      'History',
      [
        h('label', { class: 'ck' }, only, 'Only what did not work'),
        h(
          'p',
          { class: 'fine' },
          `A case keeps its newest 5,000 lines.${M.c.cut ? ` ${num(M.c.cut)} older ones were dropped, the last of them before ${day(M.c.log[0]?.t)}.` : ''}`,
        ),
        box,
      ],
      { hide: false },
    );
  }

  /* Undo is at hand here too, with the name of what it takes back. */
  const un = btn('Undo', () => G.back(), 'sm'),
    drawUndo = () => {
      un.disabled = !G.canUndo();
      un.title = G.canUndo() ? `Undo ${G.nextUndo()}` : 'Nothing to undo';
      un.setAttribute('aria-label', un.title);
    };
  for (const e of ['undo', 'open', 'case', 'graph']) bus.addEventListener(e, drawUndo);
  drawUndo();
  const el = h('div', { class: 'casetab' }, h('div', { class: 'row nowrap casehead' }, t, un), jobBar(), out);
  // what is on screen follows the case, without disturbing somebody who is typing
  const follow = debounce(() => el.isConnected && live.forEach(f => f()), 150);
  for (const e of ['graph', 'case', 'watch', 'log']) bus.addEventListener(e, follow);
  bus.addEventListener('open', () => el.isConnected && draw());
  el.shown = draw;
  /** Shows one of its pages. */
  el.ask = x => V[x] && turnTo(x);
  return el;
}
