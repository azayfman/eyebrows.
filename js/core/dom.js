// Small DOM and formatting helpers. Remote text always goes in as text nodes, never as HTML.
import { landName } from './lands.js';
export function h(tag, attrs, ...kids) {
  const el = tag.startsWith('svg:')
    ? document.createElementNS('http://www.w3.org/2000/svg', tag.slice(4))
    : document.createElement(tag);
  if (attrs != null && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) {
    kids.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('aria-') && v != null) {
      el.setAttribute(k, String(v));
      continue;
    }
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object')
      for (const [p, q] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, q) : (el.style[p] = q);
    else if (k === 'class') el.setAttribute('class', v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'open' || k === 'selected') el[k] = v;
    else if (k === 'href' || k === 'src') {
      const u = safeUrl(v);
      if (u) el.setAttribute(k, u);
    } else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
export function add(el, kids) {
  for (const k of [kids].flat(9)) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
}
export function set(el, ...kids) {
  el.replaceChildren();
  return add(el, kids);
}
const rolled = new WeakMap(); // a screen -> how far it and what is in it had been scrolled when it was last taken out of the page
/**
 * Shows el in box, in place of what is there. An element that leaves the page forgets how far it was scrolled, so that is noted
 * here and set again when it returns. Only once: what moves later is up to the reader and to the screen.
 */
export function swapIn(box, el) {
  const old = box.childElementCount === 1 && box.firstElementChild;
  if (old === el) return;
  const shared = [box, document.scrollingElement]; // these stay, and belong to whichever screen is shown
  if (old)
    rolled.set(
      old,
      [...shared, old, ...old.querySelectorAll('*')]
        .filter(x => x.scrollTop || x.scrollLeft)
        .map(x => [x, x.scrollTop, x.scrollLeft]),
    );
  box.replaceChildren(el);
  for (const x of shared) x.scrollTop = 0;
  rollBack(el);
}
/** For a screen that fills itself again after it was shown: puts back what jumped to the start meanwhile. */
export function rollBack(el) {
  for (const [x, top, left] of rolled.get(el) || []) {
    if (!x.isConnected) continue;
    if (top && !x.scrollTop) x.scrollTop = top;
    if (left && !x.scrollLeft) x.scrollLeft = left;
  }
}
export function safeUrl(u) {
  try {
    const x = new URL(u, location.href);
    if (x.protocol === 'data:') return /^data:image\/(png|jpe?g|gif|webp|avif|bmp)[;,]/i.test(x.href) ? x.href : '';
    return ['http:', 'https:', 'blob:', 'mailto:'].includes(x.protocol) ? String(u) : '';
  } catch {
    return '';
  }
}
export const link = (label, url, a = {}) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', ...a }, label);
export const btn = (label, onclick, cls = '', a = {}) =>
  h('button', { type: 'button', class: 'btn ' + cls, onclick, ...a }, label);
export const $ = (s, r = document) => r.querySelector(s);

/** True where the phone layout is used: narrow screens, and phones held sideways. The same rule stands in the style sheets. */
export const COMPACT = '(max-width: 860px), (max-height: 500px) and (pointer: coarse)';
export const compact = () => matchMedia(COMPACT).matches;
let ids = 0;
export const nextId = () => 'e' + ++ids;
export function panel(title, body, { actions = [], cls = '', id, shut = false, hide = true } = {}) {
  const key = id && 'hb.shut.' + id;
  try {
    if (key && localStorage[key]) shut = localStorage[key] === '1';
  } catch {
    /* storage blocked */
  }
  const b = h('div', { class: 'body', id: nextId() }, body),
    t = h('span', title);
  const p = h('section', { class: 'panel ' + cls + (shut ? ' shut' : '') });
  const tog =
    hide &&
    btn(
      '', // an arrow: the word “Hide” is for what takes something away
      () => {
        const s = p.classList.toggle('shut');
        tog.setAttribute('aria-expanded', !s);
        tog.setAttribute('aria-label', `${s ? 'Show' : 'Hide'} ${t.textContent}`);
        try {
          if (key) localStorage[key] = s ? '1' : '0';
        } catch {
          /* ignore */
        }
      },
      'sm ghost fold',
      { 'aria-expanded': !shut, 'aria-controls': b.id, 'aria-label': `${shut ? 'Show' : 'Hide'} ${title.textContent ?? title}` },
    );
  p.append(h('header', h('h2', t), actions, tog), b);
  p.body = b;
  p.titleEl = t;
  p.show = () => {
    if (p.classList.contains('shut')) tog.click();
  };
  return p;
}
/**
 * Keeps what the reader sees in a box that scrolls at its place while something above it grows, as Chrome and Firefox do by themselves.
 * Safari does not: there a button moved away under the finger when the weather above it arrived. always: also where the browser can.
 */
export function steady(box, always) {
  if (!always && CSS.supports('overflow-anchor', 'auto')) return;
  let seen = null, // the first piece that begins in the part one sees: { el, at: how far below the upper edge, scroll }
    last = 0, // when the reader scrolled it: a box that is still rolling stops when it is moved
    mine = -1; // where it was moved to here
  const top = el => el.getBoundingClientRect().top,
    first = (el, edge) => {
      for (const c of el.children) {
        const r = c.getBoundingClientRect();
        if (r.height && r.bottom > edge + 1) return r.top >= edge - 1 ? c : first(c, edge) || c;
      }
      return null;
    },
    note = () => {
      const edge = top(box),
        el = box.scrollTop > 0 && first(box, edge);
      seen = el ? { el, at: top(el) - edge, scroll: box.scrollTop } : null;
    };
  box.addEventListener(
    'scroll',
    () => {
      if (Math.abs(box.scrollTop - mine) > 1) last = Date.now();
      note();
    },
    { passive: true, capture: true }, // also of what scrolls by itself in it
  );
  new MutationObserver(() => {
    if (!seen) return;
    const now = box.scrollTop,
      // the browser itself has taken it back because the content ends earlier now
      cut = now > 0 && now < seen.scroll && now >= box.scrollHeight - box.clientHeight - 1;
    // where the app has put it meanwhile, such as back to the top for the next thing, it stays
    const stands = now > 0 && (cut || Math.abs(now - seen.scroll) <= 1);
    if (stands && Date.now() - last > 60 && box.contains(seen.el) && seen.el.getClientRects().length) {
      const by = top(seen.el) - top(box) - seen.at;
      if (Math.abs(by) > 1) {
        box.scrollTop += by;
        mine = box.scrollTop;
      }
    }
    note();
  }).observe(box, { childList: true, subtree: true, characterData: true });
}
/**
 * A press counts for the button it began on, also where the page moved it away before the finger was lifted: the weather of a place arrived
 * above it, say. Browsers give such a press to whatever lies around both places, so that nothing happened. Once for the whole page.
 */
export function sure() {
  let down; // what the press began on: { el, x, y, t }
  const BOXES = '[type=checkbox], [type=radio], [type=file], [type=color]',
    PRESSED = `button, a[href], label, summary, input:is(${BOXES})`,
    FIELD = `input:not(${BOXES}), select, textarea`,
    opts = { capture: true, passive: true };
  addEventListener(
    'pointerdown',
    e => {
      // (not for a field one writes in: the label around it would put the cursor into its first one)
      const el = e.isPrimary && !e.button && !e.target.matches?.(FIELD) && e.target.closest?.(PRESSED);
      down = el ? { el, x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    },
    opts,
  );
  addEventListener('pointercancel', () => (down = null), opts); // it became a scroll
  addEventListener(
    'click',
    e => {
      if (!e.isTrusted || !e.detail || !down) return; // (keys have no place, and the click of a label is followed by that of its box)
      const { el, x, y, t } = down;
      down = null;
      if (el.contains(e.target) || !el.isConnected || !el.getClientRects().length || el.matches(':disabled')) return;
      // who slides off a button wants to take the press back
      if (Math.hypot(e.clientX - x, e.clientY - y) > 6 || e.timeStamp - t > 1000) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (el.control) {
        // Firefox passes no such press on from a label to its box
        el.control.focus({ preventScroll: true });
        return el.control.click();
      }
      const { ctrlKey, metaKey, shiftKey, altKey, clientX, clientY } = e;
      el.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          detail: 1,
          ...{ ctrlKey, metaKey, shiftKey, altKey, clientX, clientY },
        }),
      );
    },
    true,
  );
}
/** A row of tabs. list: [id, label]. Arrow keys, Home and End move between them. of: the element the tabs change, if there is one. */
export function tabs(list, cur, pick, { of, ...a } = {}) {
  const el = h('div', { class: 'tabs', role: 'tablist', ...a });
  const bs = list.map(([id, label]) =>
    h(
      'button',
      {
        type: 'button',
        role: 'tab',
        onclick: () => {
          el.pick(id);
          pick(id);
        },
      },
      label,
    ),
  );
  el.pick = id =>
    bs.forEach((b, i) => {
      const on = list[i][0] === id;
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
      // in a strip that is wider than the screen the open one comes into view. Only the strip may move, never the page
      const see = () => {
        if (el.scrollWidth > el.clientWidth) el.scrollLeft = b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2;
      };
      if (on) el.isConnected ? see() : requestAnimationFrame(see);
    });
  el.addEventListener('keydown', e => {
    const i = bs.indexOf(e.target),
      to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: bs.length - 1 }[e.key];
    if (i < 0 || to == null) return;
    e.preventDefault();
    const b = bs[(to + bs.length) % bs.length];
    b.click();
    b.focus();
  });
  if (of) {
    of.id ||= nextId();
    bs.forEach(b => b.setAttribute('aria-controls', of.id));
  }
  el.append(...bs);
  el.pick(cur);
  if (!bs.some(b => b.tabIndex === 0) && bs[0]) bs[0].tabIndex = 0;
  return el;
}
/* What h() draws nothing for. */
const nothing = v => v == null || v === false || v === '' || (Array.isArray(v) && v.every(nothing));
/** [name, value] in two columns. A value that would show nothing, such as the false of "n > 0 && ...", is left out with its name. */
export const facts = rows =>
  h(
    'dl',
    { class: 'facts' },
    rows.filter(r => r && !nothing(r[1])).map(([k, v]) => [h('dt', k), h('dd', v)]),
  );
/**
 * cols: { t: heading, f: row => cell, n: number column, sort: row => value } (sort makes the heading a button).
 * Rows past max stay behind a button, so nothing is left out without a word.
 * cards: on a phone each row becomes a card. Its title is the column with head: true, or the first; the others follow with their headings.
 * now: the row whose chart or details stand beside the table. It is marked, and a press on another row marks that one.
 */
export function table(cols, rows, { onpick, max = 400, label, cards, now } = {}) {
  const title = cols.find(c => c.head) || cols[0],
    press = (r, i, tr) => {
      if (now !== undefined) {
        now = r;
        for (const x of body.children) x === tr ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current');
      }
      onpick(r, i);
    };
  let shown = max,
    by = null,
    up = false;
  const list = () => {
    if (!by) return rows;
    const v = r => by.sort(r) ?? '';
    return [...rows].sort((a, b) => {
      const x = v(a),
        y = v(b),
        d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true });
      return up ? d : -d;
    });
  };
  const line = (r, i) =>
    h(
      'tr',
      onpick
        ? {
            tabindex: 0,
            class: 'pick',
            // a button or a link in the row does its own thing
            onclick: e => e.target.closest('a, button, summary') || press(r, i, e.currentTarget),
            onkeydown: e => {
              if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                press(r, i, e.currentTarget);
              }
            },
            role: cards ? 'row' : null,
            'aria-current': now !== undefined && r === now ? 'true' : null,
          }
        : cards
          ? { role: 'row' }
          : null,
      cols.map(c => {
        const td = h('td', { class: c.n ? 'n' : null }, c.f(r, i));
        if (cards) {
          td.setAttribute('role', 'cell'); // a card no longer looks like a row of a table, but it still is one to a screen reader
          if (c === title) td.classList.add('head');
          else if (c.t) td.dataset.t = c.t;
        }
        if (/\S{26}/.test(td.textContent)) td.classList.add('long');
        return td;
      }),
    );
  const head = cols.map(c =>
    h(
      'th',
      { class: c.n ? 'n' : null, scope: 'col' },
      c.sort
        ? h(
            'button',
            {
              type: 'button',
              class: 'sort',
              onclick: () => {
                up = by === c ? !up : !c.n;
                by = c;
                head.forEach((x, i) =>
                  cols[i] === c ? x.setAttribute('aria-sort', up ? 'ascending' : 'descending') : x.removeAttribute('aria-sort'),
                );
                draw();
              },
            },
            c.t,
          )
        : c.t,
    ),
  );
  const body = h('tbody'),
    more = h('div'),
    draw = () => {
      const l = list();
      set(body, l.slice(0, shown).map(line));
      set(
        more,
        l.length > shown &&
          h(
            'p',
            { class: 'fine' },
            `Showing ${num(shown)} of ${num(l.length)}. `,
            btn(
              'Show more',
              () => {
                shown += Math.max(200, max);
                draw();
              },
              'sm',
            ),
          ),
      );
    };
  draw();
  const role = cards ? { role: 'row' } : null;
  return h(
    'div',
    { class: 'wrap' },
    h(
      'table',
      { class: cards ? 'tbl cards' : 'tbl', role: cards ? 'table' : null, 'aria-label': label },
      h('thead', h('tr', role, head)),
      body,
    ),
    more,
  );
}
export const spinner = (t = 'Loading…') => h('p', { class: 'note' }, h('span', { class: 'spin' }), ' ', t);
/* Messages stand at the foot of the page, and so do fields, bars of buttons and answers. A message goes to the lowest place where nothing
   lies under it that can be pressed, or that is marked with data-clear. Where everything can be pressed, as in a long list, only what
   cannot be scrolled out from under it counts. When the page under it changes or has been scrolled, it looks for a place again. */
const PRESS =
    'button, a[href], input, select, textarea, summary, label, [role=button], [role=slider], [role=tab], [role=option], [data-clear]',
  APART = 8; // pixels between a message and what stands there
/** What could lie under a message that is b wide: { top, bottom, stays: it is there however one scrolls }. */
function inTheWay(box, b) {
  const styles = new Map(),
    look = el => {
      let x = styles.get(el);
      if (!x) {
        const s = getComputedStyle(el),
          roll = /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1;
        styles.set(el, (x = {
          fixed: /fixed|sticky/.test(s.position),
          cut: s.overflow !== 'visible' && el.getBoundingClientRect(),
          rolls: roll && el.scrollTop + el.clientHeight < el.scrollHeight - 4,
          dead: s.visibility !== 'visible' || s.pointerEvents === 'none' || s.opacity === '0',
        })); // prettier-ignore
      }
      return x;
    },
    page = document.scrollingElement,
    pageRolls = page.scrollTop + innerHeight < page.scrollHeight - 4,
    out = [];
  // behind an open window nothing can be pressed
  for (const el of ([...document.querySelectorAll('dialog[open]')].at(-1) || document).querySelectorAll(PRESS)) {
    const r = el.getBoundingClientRect();
    if (!r.height || r.left >= b.right || r.right <= b.left || r.bottom <= 0 || r.top >= innerHeight || box.contains(el))
      continue;
    if (look(el).dead) continue;
    let { top, bottom, left, right } = r,
      stays = true,
      held = false; // nothing that scrolls further out moves it
    for (let x = el; x && x !== document.body; x = x.parentElement) {
      const { fixed, cut, rolls } = look(x);
      if (x !== el && cut) {
        [top, bottom] = [Math.max(top, cut.top), Math.min(bottom, cut.bottom)];
        [left, right] = [Math.max(left, cut.left), Math.min(right, cut.right)];
        if (rolls) stays &&= held;
      }
      if (fixed) held = true;
    }
    if (!held && pageRolls) stays = false;
    [top, bottom, left, right] = [
      Math.max(top, 0),
      Math.min(bottom, innerHeight),
      Math.max(left, 0),
      Math.min(right, innerWidth),
    ];
    if (bottom - top < 4 || right - left < 4 || left >= b.right || right <= b.left) continue;
    const clear = el.hasAttribute('data-clear');
    // what lies under something else cannot be pressed anyway
    if (!clear) {
      const on = document.elementsFromPoint((left + right) / 2, (top + bottom) / 2).find(x => !box.contains(x));
      if (!on || !(el.contains(on) || on.contains(el))) continue;
    }
    out.push({ top, bottom, stays: stays || clear });
  }
  return out;
}
const keepClear = () => {
  const box = $('#toasts'),
    at = () => box.getBoundingClientRect(),
    now = at();
  if (!now.height || document.hidden || box.matches(':hover')) return; // it does not move away from under a finger
  const was = box.style.bottom,
    // it is looked at once more where it stays: until the next picture, whoever asks for its place from outside (a helper, a test) would
    // be told the one it had in between
    put = s => ((box.style.bottom = s), void at());
  box.style.bottom = '100px'; // what a pixel is here: the box can be zoomed
  const up = at().bottom;
  box.style.bottom = '';
  const b = at(),
    px = (innerHeight - up) / 100 || 1,
    ways = inTheWay(box, b),
    stay = ways.filter(w => w.stays),
    lies = (y, l) => l.filter(w => w.top < y + APART - 1 && w.bottom > y - b.height).length;
  // as long as its place is good it stays there
  if (was && !lies(now.bottom, ways)) return put(was);
  const places = [b.bottom, ...ways.map(w => w.top - APART)].filter(y => y <= b.bottom && y - b.height > 0).sort((p, q) => q - p),
    y =
      places.find(y => y - b.height > innerHeight * 0.4 && !lies(y, ways)) ??
      places.find(y => !lies(y, stay)) ??
      [...places].sort((p, q) => lies(p, stay) - lies(q, stay))[0] ??
      b.bottom;
  if (y < b.bottom) put(`${(innerHeight - y) / px}px`);
};
/* Messages stand above an open window, but never above a menu, where they would lie on what is to be pressed. */
const rise = () => {
  const box = $('#toasts');
  if (!box?.showPopover) return;
  if (box.matches(':popover-open')) box.hidePopover();
  if (box.childElementCount && !document.querySelector('.menu')) box.showPopover();
};
let sizes = null,
  moved = 0,
  looks = 0;
const onMove = () => {
  clearTimeout(moved);
  moved = setTimeout(keepClear, 120);
};
/**
 * A short message. kind 'bad' stays longer and is announced at once, 'stay' waits until it is closed, and is given back. It is shown
 * above any open window. act: { t: word, run } puts a button into it, such as Undo, and gives time to reach it.
 * Where the page draws only a few pictures a second, pressing takes longer, and so a button stays longer there.
 * One message stands there at a time: the next one takes its place, and so does the same one said again. Only one with a button that
 * could still be wanted, or one that says what went wrong, stays above the next.
 */
export function toast(t, kind, act) {
  const stay = kind === 'stay',
    d = h(
      'div',
      { class: kind || null, role: kind === 'bad' ? 'alert' : null },
      t,
      act && [' ', btn(act.t, () => (drop(), act.run()), 'sm')],
      stay && btn('×', () => drop(), 'ghost sm', { 'aria-label': 'Close' }),
    ),
    box = $('#toasts');
  const there = [...box.children].filter(x => !x.classList.contains('stay')),
    dear = x => x.matches('.bad, :has(button)');
  for (const x of there) if (x.textContent === d.textContent || !dear(x)) x.remove();
  const left = there.filter(x => x.isConnected);
  if (left.length > 1) left[0].remove();
  box.append(d);
  rise(); // through the top layer again, which puts it above a dialog that opened later
  sizes ||= new ResizeObserver(() => keepClear());
  for (const x of [box, ...document.querySelectorAll('[data-clear]')]) sizes.observe(x);
  addEventListener('scroll', onMove, { capture: true, passive: true });
  box.style.bottom = ''; // a place of its own
  keepClear();
  looks ||= setInterval(keepClear, 600); // what opens, loads or slides in meanwhile
  const drop = () => {
    d.remove();
    if (box.childElementCount) return;
    sizes.disconnect();
    looks = clearInterval(looks);
    box.style.bottom = '';
    removeEventListener('scroll', onMove, { capture: true });
    if (box.matches?.(':popover-open')) box.hidePopover();
  };
  if (stay) return d; // a tap beside its button must not lose it
  d.addEventListener('click', drop);
  let more = act ? 2 : 0;
  const end = () => {
    if (!more-- || !d.isConnected || document.hidden) return drop();
    // at fewer than five pictures a second it stays twelve seconds more, twice at most
    const from = performance.now();
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => (performance.now() - from > 600 ? setTimeout(end, 12000) : drop())),
      ),
    );
  };
  setTimeout(end, act ? 12000 : Math.min(12000, (kind === 'bad' ? 6000 : 3000) + String(t).length * 40));
}
export async function copy(t) {
  try {
    await navigator.clipboard.writeText(t);
    toast('Copied');
  } catch {
    prompt('Copy this:', t);
  }
}
export function modal(title, ...body) {
  const d = h(
    'dialog',
    { 'aria-label': title },
    h(
      'div',
      { class: 'in' },
      h(
        'div',
        { class: 'row nowrap' },
        h('h2', { class: 'grow' }, title),
        btn('Close', () => d.close(), 'sm'),
      ),
      body,
    ),
  );
  const from = document.activeElement;
  d.addEventListener('close', () => {
    const now = document.activeElement;
    d.remove();
    // unless a button in it has led on to another place
    if (from?.isConnected && (!now || now === document.body || d.contains(now))) from.focus?.();
  });
  // only a press that both starts and ends outside closes it, so selecting text and letting go outside does not
  let down = false;
  d.addEventListener('pointerdown', e => {
    down = e.target === d;
  });
  d.addEventListener('click', e => {
    if (e.target === d && down) d.close();
  });
  document.body.append(d);
  d.showModal();
  return d;
}
/** A small menu at a point. Arrow keys move, Escape closes, and focus goes back to where it was. */
export function menu(x, y, items) {
  document.querySelectorAll('.menu').forEach(m => m.shut?.() ?? m.remove());
  const from = document.activeElement,
    m = h(
      'div',
      { class: 'menu', role: 'menu' },
      items.filter(Boolean).map(i =>
        i.head
          ? h('div', { class: 'mh', role: 'presentation' }, i.head)
          : h(
              'button',
              {
                type: 'button',
                role: 'menuitem',
                tabindex: -1,
                onclick: () => {
                  m.shut();
                  i.run();
                },
              },
              i.t,
              i.s && h('small', i.s),
            ),
      ),
    ),
    bs = [...m.querySelectorAll('button')];
  const off = e => {
    if (e.type === 'pointerdown') {
      if (!m.contains(e.target)) m.shut(false);
      return;
    }
    const i = bs.indexOf(document.activeElement),
      to = { ArrowDown: i + 1, ArrowUp: i < 0 ? bs.length - 1 : i - 1, Home: 0, End: bs.length - 1 }[e.key];
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      m.shut();
    } else if (to != null && bs.length) {
      e.preventDefault();
      e.stopPropagation();
      bs[(to + bs.length) % bs.length].focus();
    }
  };
  m.shut = (back = true) => {
    m.remove();
    rise();
    removeEventListener('pointerdown', off, true);
    removeEventListener('keydown', off, true);
    if (back && from?.isConnected) from.focus?.({ preventScroll: true });
  };
  (document.querySelector('dialog[open]') || document.body).append(m);
  rise();
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 6)) + 'px';
  m.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 6)) + 'px';
  bs[0]?.focus({ preventScroll: true });
  m.addEventListener('keydown', off); // a quick key counts from the start
  // the press that opened the menu does not close it at once
  setTimeout(() => {
    if (!m.isConnected) return;
    addEventListener('pointerdown', off, true);
    addEventListener('keydown', off, true);
  });
  return m;
}
export function download(name, data, type = 'application/json') {
  const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = h('a', { href: u, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  // a phone first asks whether to load it, and nobody has to answer quickly
  setTimeout(() => URL.revokeObjectURL(u), 6e5);
}
/**
 * Gives a file that must not get lost to the reader. On a phone that can hand files on it asks how, since “Save to Files” is the sure
 * way there. Resolves to whether it was taken.
 */
export function keepFile(name, blob) {
  const f = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (!matchMedia('(pointer: coarse)').matches || !navigator.canShare?.({ files: [f] })) {
    download(name, blob);
    return Promise.resolve(true);
  }
  return new Promise(ok => {
    let took = false;
    const no = h('p', { class: 'fine bad', role: 'alert' }),
      d = modal(
        'Your file is ready',
        h('p', { style: { overflowWrap: 'anywhere' } }, name),
        h('p', { class: 'note' }, 'Press “Save or send” and then “Save to Files” to keep it on this device.'),
        no,
        h(
          'div',
          { class: 'row', style: { marginTop: '10px' } },
          btn(
            'Save or send',
            async () => {
              try {
                await navigator.share({ files: [f] });
                took = true;
                d.close();
              } catch (e) {
                // closing that sheet without choosing anything is no fault
                if (e.name !== 'AbortError') no.textContent = 'This device did not take it. “Download” works as well.';
              }
            },
            'hot',
          ),
          btn('Download', () => {
            download(name, blob);
            took = true;
            d.close();
          }),
        ),
      );
    d.addEventListener('close', () => ok(took));
  });
}
export const pickFile = (accept, multiple) =>
  new Promise(res => {
    const i = h('input', { type: 'file', accept, multiple });
    i.onchange = () => res(multiple ? [...i.files] : i.files[0]);
    i.click();
  });

/** Rows as CSV text. A cell that a spreadsheet would run as a formula gets an apostrophe in front; plain numbers and +phone numbers do not. */
export const csv = rows =>
  '\ufeff' +
  rows
    .map(r =>
      r
        .map(c => {
          let t = c == null ? '' : String(c);
          if (/^[\t\r\n ]*[=+\-@]/.test(t) && !/^[+-]?[\d\s().,-]+$/.test(t)) t = "'" + t;
          return `"${t.replace(/"/g, '""')}"`;
        })
        .join(','),
    )
    .join('\r\n');

const none = n => n == null || n === '' || isNaN(n);
export const num = n => (none(n) ? '–' : Number(n).toLocaleString('en-US'));
export const big = n => (none(n) ? '–' : Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n));
export const usd = n => (none(n) ? '–' : n < 0 ? '-$' + big(-n) : '$' + big(n));
/* "2026-12-22" is that day everywhere: it must not turn into the evening before for people west of London. */
const DATE_ONLY = /^\d{4}-\d\d-\d\d$/;
/* Many sources write a mere day as "midnight, world time". That is a day as well, or it would turn into the evening before. */
const MIDNIGHT = /^(\d{4}-\d\d-\d\d)[T ]00:00(:00(\.0+)?)?(Z|[+-]00:?00)?$/,
  plain = t => (typeof t === 'string' && MIDNIGHT.exec(t.trim())?.[1]) || t;
export const toDate = t => {
  if (t == null || t === '') return new Date(NaN);
  if (typeof t === 'string' && DATE_ONLY.test(t.trim())) {
    const [y, m, d] = t.trim().split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(t);
};
/** For sources that write UTC without saying so: "2026-12-29 14:05:00", "2026-12-29T14:05". Returns milliseconds. */
export const utc = t => {
  const s = String(t ?? '')
    .trim()
    .replace(' ', 'T');
  return Date.parse(/T[\d:.]+$/.test(s) ? s + 'Z' : s);
};
export function ago(t) {
  t = plain(t);
  const d = toDate(t);
  let s = (Date.now() - d) / 1e3;
  if (typeof t === 'string' && DATE_ONLY.test(t.trim()) && !isNaN(d)) {
    // whole days, counted by the calendar
    const n = Math.round((new Date().setHours(0, 0, 0, 0) - d) / 864e5);
    if (Math.abs(n) < 2) return n === 0 ? 'today' : n > 0 ? 'yesterday' : 'tomorrow';
    s = n * 86400;
  }
  if (isNaN(s)) return '';
  const a = Math.abs(s),
    f = s < 0 ? x => 'in ' + x : x => x + ' ago';
  return a < 90
    ? s < 0
      ? 'in a moment'
      : 'just now'
    : a < 5400
      ? f(Math.round(a / 60) + ' min')
      : a < 129600
        ? f(Math.round(a / 3600) + ' h')
        : a < 5184000
          ? f(Math.round(a / 86400) + ' days')
          : a < 63115200
            ? f(Math.round(a / 2629800) + ' months')
            : f(Math.round(a / 31557600) + ' years');
}
/* Making a formatter takes far longer than using it, and lists show hundreds of dates. So each kind is made once. */
const DAY = { day: 'numeric', month: 'short', year: 'numeric' },
  TIME = { ...DAY, hour: '2-digit', minute: '2-digit' },
  clocks = new Map();
function clock(o) {
  const k = JSON.stringify(o);
  return clocks.get(k) || clocks.set(k, new Intl.DateTimeFormat('en-GB', o)).get(k);
}
export const day = t => {
  const d = toDate(plain(t));
  return isNaN(d) ? '' : clock(DAY).format(d);
};
/**
 * How a server in a copied list is doing. "online" is what was so on the day it was last seen, and after a few days that is no news
 * any more.
 */
export const serverState = (said, seen) =>
  !/online/i.test(said) ? 'Offline' : Date.parse(seen) > Date.now() - 4 * 864e5 ? 'Online' : 'Not known now';
/** Date and time on the viewer's own clock. zone: true adds which clock that is ("GMT-5"); a zone name shows another place's clock. */
export const when = (t, zone) => {
  t = plain(t);
  const d = toDate(t);
  if (isNaN(d)) return '';
  if (typeof t === 'string' && DATE_ONLY.test(t.trim())) return day(t);
  return clock({
    ...TIME,
    ...(zone && { timeZoneName: 'short' }),
    ...(typeof zone === 'string' && { timeZone: zone }),
  }).format(d);
};
/** Name of the viewer's own clock, for headings: "your time, GMT-5". */
export const zoneName = (t = Date.now()) =>
  new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(t).find(p => p.type === 'timeZoneName')?.value || '';
/** Runs f every ms while el is on screen and the page is in front. Catches up at once when it comes back. Returns a stop function. */
export function whileShown(el, ms, f) {
  let last = Date.now();
  const go = () => {
      if (document.hidden || !el.isConnected || Date.now() - last < ms) return;
      last = Date.now();
      f();
    },
    t = setInterval(go, Math.min(ms, 5000));
  document.addEventListener('visibilitychange', go);
  return () => {
    clearInterval(t);
    document.removeEventListener('visibilitychange', go);
  };
}
/** Lower case without accents, for comparing names. */
export const fold = s => {
  s = String(s ?? '');
  // nearly all words are plain letters, which need none of the rest
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7f]*$/.test(s)) return s.toLowerCase().trim();
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/[đð]/g, 'd')
    .replace(/æ/g, 'ae')
    .replace(/ı/g, 'i')
    .trim();
};
export const debounce = (f, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => f(...a), ms);
  };
};
export const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
/** The name of a country by its two letters, as on the cards of the map. What is no such code comes back as it is. */
export const regionName = c => (c ? landName(c) || c : '');
