import { h, set, btn, num, plural } from '../core/dom.js';
import { KINDS, kindName } from './kinds.js';
import { spanOf } from './timeline.js';
// The drawn timeline of the Case desk: a row for every kind of item, dots and bars where its dates are, and a part of time that can be
// made larger and moved with the mouse, the fingers or the keyboard. The list below it says the same in words.
const MIN = 6e4,
  HOUR = 60 * MIN,
  DAY = 24 * HOUR,
  MONTH = 30.44 * DAY,
  YEAR = 365.25 * DAY;
/* how far the lines of the scale may be apart: [unit, how many of them, length] */
const STEPS = [
  ...[1, 5, 15, 30].map(n => ['m', n, n * MIN]),
  ...[1, 3, 6, 12].map(n => ['h', n, n * HOUR]),
  ...[1, 2, 7].map(n => ['d', n, n * DAY]),
  ...[1, 3, 6].map(n => ['mo', n, n * MONTH]),
  ...[1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].map(n => ['y', n, n * YEAR]),
];
const day = (y, m, d, hour = 0, min = 0) => {
  const x = new Date(2000, 0, 1);
  x.setFullYear(y, m, d); // new Date(50, …) would be 1950
  x.setHours(hour, min, 0, 0);
  return x;
};
const word = (x, o) => new Date(x).toLocaleDateString('en-GB', o),
  clock = x => new Date(x).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/** The lines of the scale between two times: [{ at, text, main: whether a larger unit begins here }]. px: how wide it is drawn. */
export function scale(from, to, px, room = 78) {
  const per = (to - from) / px,
    [unit, n, long] = STEPS.find(s => s[2] / per >= room) || STEPS.at(-1),
    out = [],
    a = new Date(from);
  let x =
    unit === 'y'
      ? day(Math.floor(a.getFullYear() / n) * n, 0, 1)
      : unit === 'mo'
        ? day(a.getFullYear(), Math.floor(a.getMonth() / n) * n, 1)
        : day(
            a.getFullYear(),
            a.getMonth(),
            a.getDate(),
            unit === 'd' ? 0 : unit === 'h' ? Math.floor(a.getHours() / n) * n : a.getHours(),
            unit === 'm' ? Math.floor(a.getMinutes() / n) * n : 0,
          );
  // weeks begin on the same days wherever the part that is shown begins
  if (unit === 'd' && n > 1) x.setDate(x.getDate() - (Math.round(x.getTime() / DAY) % n));
  for (let i = 0; i < 400 && +x <= to; i++) {
    const t = +x,
      first = x.getHours() === 0 && x.getMinutes() === 0;
    if (t >= from)
      out.push({
        at: t,
        text:
          unit === 'y'
            ? String(x.getFullYear())
            : unit === 'mo'
              ? x.getMonth()
                ? word(x, { month: 'short' })
                : String(x.getFullYear())
              : unit === 'd' || first
                ? word(x, { day: 'numeric', month: 'short' })
                : clock(x),
        main: unit === 'mo' ? !x.getMonth() : (unit === 'h' || unit === 'm') && first,
      });
    x =
      unit === 'y'
        ? day(x.getFullYear() + n, 0, 1)
        : unit === 'mo'
          ? day(x.getFullYear(), x.getMonth() + n, 1)
          : unit === 'd'
            ? day(x.getFullYear(), x.getMonth(), x.getDate() + n)
            : unit === 'h'
              ? day(x.getFullYear(), x.getMonth(), x.getDate(), x.getHours() + n) // the clock is put forward and back on some days
              : new Date(t + long);
  }
  return out;
}
/** From when to when an entry lasts. vague: only the year or the month is known, so it is somewhere in there. */
export function extent(x) {
  if (x.to) return { a: x.at, b: x.to.at, vague: false };
  const d = new Date(x.at);
  if (x.iso.length === 4) return { a: x.at, b: +day(d.getFullYear() + 1, 0, 1) - 1, vague: true };
  if (x.iso.length === 7) return { a: x.at, b: +day(d.getFullYear(), d.getMonth() + 1, 1) - 1, vague: true };
  return { a: x.at, b: x.at, vague: false };
}
const S = (tag, a, ...k) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [n, v] of Object.entries(a || {})) if (v != null) e.setAttribute(n, v);
  e.append(...k.flat().filter(x => x != null && x !== false));
  return e;
};
const DOT = 5,
  NEAR = 26; // px: how far from a dot a finger may come down
/**
 * o: { open(entry) shows its item on the graph, moved() is called when another part of time is shown, view: { from, to } of last time }.
 * Gives { el, show(entries), shown(entry): whether it lies in the part that is drawn, whole(): whether that is all of it, fit() }.
 */
export function drawn({ open, moved, view = {} }) {
  const svg = S('svg', { 'aria-hidden': 'true' }),
    tip = h('div', { class: 'tltip', hidden: true }),
    plot = h('div', { class: 'tlplot', tabindex: 0, role: 'group' }, svg, tip),
    card = h('div', { class: 'tlcard', role: 'status', 'aria-live': 'polite' }),
    range = h('span', { class: 'fine grow' }),
    out = btn('−', () => zoom(1.8), 'sm', { 'aria-label': 'Show more time' }),
    into = btn('+', () => zoom(1 / 1.8), 'sm', { 'aria-label': 'Show less time, closer' }),
    all = btn('Whole time', () => fit(), 'sm'),
    key = h('p', { class: 'fine' });
  let list = [], // what is drawn
    lanes = [],
    marks = [], // [{ x, y, l: entries, kind }] of the dots on the screen
    width = 0,
    left = 0,
    high = 0,
    full = null, // from the first date to the last
    picked = null; // the first entry of the dot that was chosen
  const X = t => left + ((t - view.from) / (view.to - view.from)) * (width - left - 12),
    T = x => view.from + ((x - left) / (width - left - 12)) * (view.to - view.from),
    whole = () => view.all !== false,
    inside = x => {
      if (x.at == null) return whole();
      const { a, b } = extent(x);
      return b >= view.from && a <= view.to;
    };
  /** Shows this part of time. Never more than there is, and no less than ten minutes. */
  function look(from, to, quiet) {
    const least = 10 * MIN,
      most = full.to - full.from;
    let long = Math.min(most, Math.max(least, to - from)),
      a = (from + to) / 2 - long / 2;
    a = Math.max(full.from, Math.min(full.to - long, a));
    view.from = a;
    view.to = a + long;
    view.all = long >= most;
    paint();
    if (!quiet) moved();
  }
  const fit = () => look(full.from, full.to);
  /** What a button or a key comes closer to: the dot that is chosen, or the date nearest to the middle, so that it ends at one. */
  const aim = () => {
    const mid = (view.from + view.to) / 2,
      l = (picked && inside(picked) ? [picked] : list.filter(inside)).map(x => {
        const { a, b } = extent(x);
        return Math.max(view.from, Math.min(view.to, (a + b) / 2));
      });
    return l.reduce((a, b) => (a == null || Math.abs(b - mid) < Math.abs(a - mid) ? b : a), null) ?? mid;
  };
  function zoom(k, at = aim()) {
    const p = (at - view.from) / (view.to - view.from),
      long = (view.to - view.from) * k;
    look(at - p * long, at + (1 - p) * long);
  }
  /* ---- drawing ---- */
  function paint() {
    if (!width) return;
    const narrow = width < 560,
      row = narrow ? 46 : 32,
      top = 8;
    left = narrow ? 8 : 138;
    high = top + lanes.length * row + 26;
    marks = [];
    const ticks = scale(view.from, view.to, width - left - 12, narrow ? 62 : 84),
      bottom = high - 24,
      parts = [];
    for (const t of ticks) {
      const x = X(t.at);
      parts.push(
        S('line', { class: t.main ? 'grid main' : 'grid', x1: x, x2: x, y1: top, y2: bottom }),
        S('text', { class: t.main ? 'main' : null, x: Math.min(x, width - 18), y: high - 8, 'text-anchor': x < left + 14 ? 'start' : 'middle' }, t.text), // prettier-ignore
      );
    }
    const now = Date.now();
    if (now > view.from && now < view.to) parts.push(S('line', { class: 'now', x1: X(now), x2: X(now), y1: top, y2: bottom }));
    lanes.forEach((lane, i) => {
      const y0 = top + i * row,
        y = y0 + (narrow ? 31 : row / 2),
        col = lane.col,
        seen = lane.l.filter(inside);
      parts.push(
        S('line', { class: 'lane', x1: 0, x2: width, y1: y0 + row, y2: y0 + row }),
        S('circle', { class: 'mark', cx: 8, cy: narrow ? y0 + 11 : y, r: 4.5, fill: col }),
        S('text', { class: 'name', x: 19, y: (narrow ? y0 + 11 : y) + 4 }, `${lane.name} ${num(lane.l.length)}`),
      );
      const dots = [];
      for (const e of seen) {
        const { a, b, vague } = extent(e),
          [x1, x2] = [Math.max(left - 6, X(a)), Math.min(width, X(b))];
        // what lasts is a bar; a year that is all one knows is a pale one, and a dot once it is as small as one
        if (x2 - x1 > DOT * 2.4)
          parts.push(
            S('rect', { class: vague ? 'bar vague' : 'bar', x: x1, y: y - 4, width: x2 - x1, height: 8, rx: 4, fill: col }),
          );
        dots.push({ x: vague ? Math.max(left, Math.min(width - 12, (x1 + x2) / 2)) : Math.max(left, x1), e });
      }
      dots.sort((a, b) => a.x - b.x);
      // what would lie on each other is one dot with a number, which is larger the more it holds
      const size = l => (l.length > 1 ? Math.min(12, 7 + Math.log2(l.length)) : DOT),
        row2 = [];
      for (const d of dots) {
        let m = { x0: d.x, x1: d.x, l: [d.e] };
        const on = () => {
          const o = row2.at(-1);
          return o && (m.x0 + m.x1) / 2 - (o.x0 + o.x1) / 2 < size(o.l) + size(m.l) + 2 && o;
        };
        for (let o; (o = on()); row2.pop()) m = { x0: o.x0, x1: m.x1, l: [...o.l, ...m.l] };
        row2.push(m);
      }
      for (const m of row2) marks.push({ x: (m.x0 + m.x1) / 2, y, r: size(m.l), l: m.l, col, name: lane.name });
    });
    for (const m of marks) {
      const many = m.l.length > 1,
        odd = m.l.every(e => e.unsure);
      m.el = S(
        'g',
        { class: `dotg${m.l[0] === picked || (picked && m.l.includes(picked)) ? ' on' : ''}` },
        S('circle', { class: odd ? 'mark odd' : 'mark', cx: m.x, cy: m.y, r: m.r, fill: odd ? 'none' : m.col, ...(odd && { style: `stroke:${m.col}` }) }), // prettier-ignore
        many && S('text', { class: odd ? 'count odd' : 'count', x: m.x, y: m.y + 4, 'text-anchor': 'middle' }, m.l.length > 99 ? '99+' : String(m.l.length)), // prettier-ignore
      );
      parts.push(m.el);
    }
    svg.setAttribute('viewBox', `0 0 ${width} ${high}`);
    svg.setAttribute('width', width);
    svg.setAttribute('height', high);
    svg.replaceChildren(...parts);
    const long = view.to - view.from,
      say = t => (long < 3 * DAY ? `${word(t, { day: 'numeric', month: 'short', year: 'numeric' })}, ${clock(t)}` : word(t, { day: 'numeric', month: 'short', year: 'numeric' })); // prettier-ignore
    range.textContent = `${say(view.from)} to ${say(view.to)}`;
    plot.setAttribute(
      'aria-label',
      `Drawn timeline, ${range.textContent}, ${plural(marks.reduce((n, m) => n + m.l.length, 0), 'date')}. Left and right go from date to date, plus and minus show less or more time, Enter opens the one that is chosen.`, // prettier-ignore
    );
    all.disabled = out.disabled = whole();
    tip.hidden = true;
  }
  /* ---- the dot that is pointed at ---- */
  const nearest = (x, y, far = NEAR) => {
    let best = null,
      d0 = far;
    for (const m of marks) {
      const d = Math.hypot(m.x - x, (m.y - y) * 0.8) - m.r;
      if (d < d0) [best, d0] = [m, d];
    }
    return best;
  };
  const when = e => (e.at == null ? 'No date' : spanOf(e, true));
  function hint(m) {
    for (const o of marks) o.el.classList.toggle('over', o === m);
    plot.classList.toggle('on', !!m);
    tip.hidden = !m;
    if (!m) return;
    set(
      tip,
      m.l.slice(0, 4).map(e => h('p', h('b', when(e)), ' ', e.what)),
      m.l.length > 4 && h('p', { class: 'fine' }, `and ${m.l.length - 4} more`),
    );
    const w = tip.offsetWidth,
      t = tip.offsetHeight;
    tip.style.left = Math.max(4, Math.min(width - w - 4, m.x - w / 2)) + 'px';
    tip.style.top = (m.y - t - 16 < 0 ? m.y + 16 : m.y - t - 16) + 'px';
  }
  /** Chooses a dot: what it stands for is written below, with the way to the graph. */
  function choose(m) {
    picked = m?.l[0] || null;
    for (const o of marks) o.el.classList.toggle('on', o === m);
    set(
      card,
      m && [
        h(
          'ul',
          { class: 'list' },
          m.l
            .slice(0, 6)
            .map(e =>
              h(
                'li',
                h(
                  'button',
                  { class: 'item', onclick: () => open(e), title: 'Show it on the graph' },
                  h('span', { class: 's' }, `${when(e)}. ${m.name}${e.unsure ? ', not confirmed' : ''}`),
                  h('span', { class: 't' }, e.what),
                ),
              ),
            ),
        ),
        m.l.length > 1 &&
          h(
            'div',
            { class: 'row' },
            m.l.length > 6 && h('span', { class: 'fine' }, `and ${num(m.l.length - 6)} more here.`),
            spread(m) && btn('Look closer', () => closer(m), 'sm'),
          ),
      ],
    );
  }
  const ends = m => {
      const l = m.l.map(extent);
      return [Math.min(...l.map(e => e.a)), Math.max(...l.map(e => e.b))];
    },
    spread = m => ends(m)[1] - ends(m)[0] > 20 * MIN && view.to - view.from > 20 * MIN,
    closer = m => {
      const [a, b] = ends(m),
        pad = Math.max((b - a) * 0.2, 10 * MIN);
      // at least twice as close, or nothing would seem to happen
      const long = Math.min(b - a + 2 * pad, (view.to - view.from) / 2);
      choose(null);
      look((a + b) / 2 - long / 2, (a + b) / 2 + long / 2);
      plot.scrollIntoView({ block: 'nearest' }); // the button was below it
    };
  /* ---- mouse and fingers ---- */
  const held = new Map(); // pointer -> x
  let went = 0,
    pinch = 0;
  const at = e => {
    const r = plot.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  plot.addEventListener('pointerdown', e => {
    if (e.button) return;
    held.set(e.pointerId, at(e)[0]);
    went = held.size > 1 ? 99 : 0;
    pinch = 0;
  });
  plot.addEventListener('pointermove', e => {
    const [x, y] = at(e);
    if (!held.has(e.pointerId)) return e.pointerType === 'mouse' && hint(nearest(x, y));
    const dx = x - held.get(e.pointerId);
    went += Math.abs(dx);
    if (held.size === 2) {
      held.set(e.pointerId, x);
      const [a, b] = [...held.values()],
        d = Math.max(20, Math.abs(a - b));
      if (pinch) zoom(pinch / d, T((a + b) / 2));
      pinch = d;
      return;
    }
    if (went < 5) return;
    if (!plot.hasPointerCapture(e.pointerId)) plot.setPointerCapture(e.pointerId);
    held.set(e.pointerId, x);
    const by = ((view.to - view.from) * dx) / (width - left - 12);
    look(view.from - by, view.to - by);
  });
  const off = e => {
    if (!held.delete(e.pointerId)) return;
    if (e.type !== 'pointerup' || went >= 5) return;
    const m = nearest(...at(e));
    choose(m);
    hint(m); // a finger points at nothing before it presses
  };
  for (const t of ['pointerup', 'pointercancel']) plot.addEventListener(t, off);
  plot.addEventListener('pointerleave', e => e.pointerType === 'mouse' && !held.size && hint(null));
  plot.addEventListener('dblclick', e => zoom(0.4, T(at(e)[0])));
  // the wheel moves the page. With Ctrl, or two fingers put together on a touchpad, it makes the picture larger
  plot.addEventListener(
    'wheel',
    e => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.012), T(at(e)[0]));
      } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !whole()) {
        e.preventDefault();
        const by = ((view.to - view.from) * e.deltaX) / width;
        look(view.from + by, view.to + by);
      }
    },
    { passive: false },
  );
  plot.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const go = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (go) {
      const l = [...marks].sort((a, b) => a.x - b.x || a.y - b.y),
        i = l.findIndex(m => picked && m.l.includes(picked)),
        m = l[i < 0 ? (go > 0 ? 0 : l.length - 1) : Math.max(0, Math.min(l.length - 1, i + go))];
      if (m) {
        choose(m);
        hint(m);
      }
    } else if (e.key === '+' || e.key === '=') zoom(1 / 1.8);
    else if (e.key === '-') zoom(1.8);
    else if (e.key === '0' || e.key === 'Home') fit();
    else if (e.key === 'Enter' && picked) card.querySelector('.item')?.click();
    else if (e.key === 'Escape' && picked) choose(null);
    else return;
    e.preventDefault();
  });
  plot.addEventListener('blur', () => hint(null));
  // in the next frame: drawing makes the element higher, and Safari calls that a loop when it happens in here
  new ResizeObserver(([x]) => {
    const w = Math.round(x.contentRect.width);
    if (!w || w === width) return;
    requestAnimationFrame(() => {
      width = w;
      paint();
    });
  }).observe(plot);
  const el = h('div', { class: 'tl' }, h('div', { class: 'row' }, range, out, into, all), plot, key, card);
  return {
    el,
    fit,
    whole,
    shown: inside,
    /** l: entries of events(). */
    show(l) {
      list = l.filter(x => x.at != null);
      el.hidden = list.length < 2;
      if (el.hidden) {
        delete view.all;
        return;
      }
      const e = list.map(extent),
        [a, b] = [Math.min(...e.map(x => x.a)), Math.max(...e.map(x => x.b))],
        pad = Math.max((b - a) * 0.03, 12 * HOUR);
      full = { from: a - pad, to: b + pad };
      const by = new Map();
      for (const x of list) {
        const k = x.kind === 'Link' ? '' : x.n.kind;
        (by.get(k) || by.set(k, []).get(k)).push(x);
      }
      // in the order of the kinds, so that a filter does not move the rows about
      lanes = [...Object.keys(KINDS), '']
        .filter(k => by.has(k))
        .map(k => ({ l: by.get(k), name: k ? kindName(k) : 'Link', col: k ? KINDS[k][1] : '#a7b4cf' }));
      if (picked) picked = list.find(x => x.n === picked.n && x.what === picked.what && x.iso === picked.iso) || null;
      if (!picked) set(card);
      const bars = list.some(x => x.to),
        pale = e.some(x => x.vague);
      key.textContent = [
        'Press a dot to read what it is. Drag to move, pinch or use + and − to come closer.',
        bars && 'A bar lasts from one date to another.',
        pale && 'A pale bar means that only the year or the month is known.',
        list.some(x => x.unsure) && 'A ring hangs on a name match only.',
      ]
        .filter(Boolean)
        .join(' ');
      if (whole()) look(full.from, full.to, true);
      else look(view.from, view.to, true);
    },
  };
}
