import { h, num, table, btn, when } from './dom.js';
// Line chart with a crosshair, one axis, and a table view behind a button.
export function lineChart(o) {
  // drawn again at its real width, so the text keeps its size
  const box = h('div');
  let w0 = 0;
  const ro = new ResizeObserver(e => {
    const w = Math.round(e[0].contentRect.width);
    if (w > 60 && Math.abs(w - w0) > 24) {
      w0 = w;
      // not at once: a change of size inside this call makes Safari report an error
      requestAnimationFrame(() => box.replaceChildren(draw(o, Math.min(w, 820))));
    }
  });
  box.append(draw(o, 640));
  ro.observe(box);
  return box;
}
const DAY = 864e5;
/**
 * How the times of a chart are written: axis(t) under the line, exact(t) for one reading. Years where it covers years, months with
 * their year where it covers months, days, and hours where it covers a few days. times: all of them, in milliseconds.
 */
export function timeWords(times) {
  const l = [...new Set(times)].sort((a, b) => a - b),
    span = l.at(-1) - l[0],
    // figures of whole years or days are set at one moment, world time: they must not move to the day before for people in the west
    world = l.every(t => t % DAY === 0),
    days = world || l.every(t => new Date(t).setHours(0, 0, 0, 0) === t),
    yearly = days && l.length > 1 && l.every((t, i) => !i || t - l[i - 1] > 300 * DAY),
    say = (t, o) => new Date(t).toLocaleDateString('en-GB', { ...o, ...(world && { timeZone: 'UTC' }) }),
    year = t => say(t, { year: 'numeric' }),
    short = t => say(t, { day: 'numeric', month: 'short' });
  return {
    axis: t =>
      yearly || span > 730 * DAY
        ? year(t)
        : span > 100 * DAY
          ? say(t, { month: 'short', year: 'numeric' })
          : short(t) + (span < 3 * DAY && !days ? ' ' + new Date(t).toTimeString().slice(0, 5) : ''),
    exact: t => (yearly ? year(t) : days ? say(t, { day: 'numeric', month: 'short', year: 'numeric' }) : when(t)),
  };
}
function draw({ series, height = 150, fmt = num, time = true, label = '' }, W) {
  series = series.filter(s => s.points.some(p => p[1] != null));
  const all = series.flatMap(s => s.points.filter(p => p[1] != null));
  if (!all.length) return h('p', { class: 'note' }, 'No readings for this period.');
  const H = height,
    L = 46,
    R = 8,
    T = 8,
    B = 20,
    xs = all.map(p => p[0]),
    ys = all.map(p => p[1]);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs) || 1;
  let y0 = Math.min(0, ...ys),
    y1 = Math.max(...ys);
  if (Math.min(...ys) > y1 * 0.6 && y0 === 0) {
    y0 = Math.min(...ys) * 0.96;
    if (y1 > 20) y0 = Math.floor(y0); // a whole number is easier to read
  }
  if (y1 === y0) y1 = y0 + 1;
  const cut = y0 > 0; // the lines sit high above zero, so the axis starts further up and says so
  const X = v => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R),
    Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const s = (t, a, ...k) => h('svg:' + t, a, ...k),
    ticks = y1 - y0 < 2 || (y0 + y1) % 2 === 0 || fmt !== num ? [y0, (y0 + y1) / 2, y1] : [y0, Math.round((y0 + y1) / 2), y1];
  const cross = s('line', { y1: T, y2: H - B, stroke: 'var(--faint)', 'stroke-width': 1, visibility: 'hidden' });
  const dots = series.map(q =>
    s('circle', { r: 4, fill: q.color, stroke: 'var(--panel)', 'stroke-width': 2, visibility: 'hidden' }),
  );
  const words = time ? timeWords(xs) : { axis: num, exact: num };
  const path = p => {
    let d = '',
      up = true;
    for (const [a, b] of p) {
      if (b == null) {
        up = true;
        continue;
      }
      d += (up ? 'M' : 'L') + X(a).toFixed(1) + ' ' + Y(b).toFixed(1);
      up = false;
    }
    return d;
  };
  const svg = s(
    'svg',
    { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label || series.map(q => q.name).join(', ') },
    ticks.map(t => [
      s('line', { x1: L, x2: W - R, y1: Y(t), y2: Y(t), stroke: 'var(--line)', 'stroke-width': 1 }),
      s('text', { x: L - 6, y: Y(t) + 4, 'text-anchor': 'end', fill: 'var(--faint)', 'font-size': 12 }, fmt(t)),
    ]),
    [0, 0.5, 1].map(f =>
      s(
        'text',
        {
          x: X(x0 + (x1 - x0) * f),
          y: H - 5,
          'text-anchor': f === 0 ? 'start' : f === 1 ? 'end' : 'middle',
          fill: 'var(--faint)',
          'font-size': 12,
        },
        words.axis(x0 + (x1 - x0) * f),
      ),
    ),
    // a reading with nothing on either side would draw no line at all
    series.map(q =>
      q.points
        .filter((p, i, l) => p[1] != null && l[i - 1]?.[1] == null && l[i + 1]?.[1] == null)
        .map(p => s('circle', { cx: X(p[0]), cy: Y(p[1]), r: 3, fill: q.color })),
    ),
    series.map(q =>
      s('path', { d: path(q.points), fill: 'none', stroke: q.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    ),
    cross,
    dots,
  );
  const tip = h('div', { class: 'tip', hidden: true });
  const el = h(
    'div',
    { class: 'chart' },
    series.length > 1 &&
      h(
        'div',
        { class: 'legend' },
        series.map(q => h('span', h('i', { style: { background: q.color } }), q.name)),
      ),
    svg,
    cut && h('p', { class: 'fine' }, `The scale starts at ${fmt(y0)}, not zero.`),
    tip,
  );
  const move = e => {
    const r = svg.getBoundingClientRect(),
      fx = ((e.clientX - r.left) / r.width) * W,
      at = x0 + ((fx - L) / (W - L - R)) * (x1 - x0);
    if (fx < L - 10) return leave();
    const hit = series.map(q =>
      q.points.reduce((a, p) => (p[1] != null && (!a || Math.abs(p[0] - at) < Math.abs(a[0] - at)) ? p : a), null),
    );
    cross.setAttribute('visibility', 'visible');
    cross.setAttribute('x1', X(hit[0][0]));
    cross.setAttribute('x2', X(hit[0][0]));
    hit.forEach((p, i) => {
      dots[i].setAttribute('visibility', 'visible');
      dots[i].setAttribute('cx', X(p[0]));
      dots[i].setAttribute('cy', Y(p[1]));
    });
    tip.hidden = false;
    tip.replaceChildren(
      h('div', { class: 'fine' }, words.exact(hit[0][0])),
      ...hit.map((p, i) => h('div', series.length > 1 ? series[i].name + ': ' : '', h('b', fmt(p[1])))),
    );
    const px = (X(hit[0][0]) / W) * r.width;
    tip.style.left = (px > r.width * 0.6 ? px - tip.offsetWidth - 10 : px + 10) + 'px';
    tip.style.top = '20px';
  };
  const leave = () => {
    tip.hidden = true;
    cross.setAttribute('visibility', 'hidden');
    dots.forEach(d => d.setAttribute('visibility', 'hidden'));
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerleave', leave);
  const tw = h('div', { hidden: true, style: { maxHeight: '180px', overflow: 'auto' } });
  const tb = btn(
    'Show as table',
    () => {
      if (!tw.firstChild)
        tw.append(
          table(
            [
              { t: time ? 'Time' : 'X', f: r => words.exact(r[0]) },
              ...series.map((q, i) => ({ t: q.name, n: 1, f: r => fmt(r[i + 1]) })),
            ],
            // matched by time, as the lines may not have readings at the same moments
            (() => {
              const by = series.map(q => new Map(q.points));
              return [...new Set(series.flatMap(q => q.points.map(p => p[0])))]
                .sort((a, b) => b - a)
                .map(x => [x, ...by.map(m => m.get(x))]);
            })(),
          ),
        );
      tw.hidden = !tw.hidden;
      tb.textContent = tw.hidden ? 'Show as table' : 'Hide table';
    },
    'sm ghost',
  );
  return h('div', el, tb, tw);
}
// Horizontal bars, always labelled with their value. len(value): how long a bar is, 0 to 1, where plain proportion would hide most.
export function bars(rows, { fmt = num, color = 'var(--c1)', onpick, max = 12, len } = {}) {
  const rest = rows.length - max;
  const top = Math.max(...rows.map(r => r[1]), 0) || 1;
  if (!rows.length) return h('p', { class: 'note' }, 'Nothing to show.');
  return h(
    'div',
    { class: 'bars' },
    rows.slice(0, max).map(r => [
      onpick
        ? h('button', { type: 'button', class: 'k', title: r[0], onclick: () => onpick(r) }, r[0])
        : h('span', { class: 'k', title: r[0] }, r[0]),
      h(
        'span',
        { title: `${r[0]}: ${fmt(r[1], r)}` },
        h('span', {
          class: 'b',
          style: { display: 'block', width: Math.max(1, (len ? len(r[1]) : r[1] / top) * 100) + '%', background: r[2] || color },
        }),
      ),
      h('span', { class: 'v' }, fmt(r[1], r)),
    ]),
    rest > 0 && h('p', { class: 'fine', style: { gridColumn: '1 / -1' } }, `and ${num(rest)} more`),
  );
}
export const tiles = list =>
  h(
    'div',
    { class: 'tiles' },
    list.map(([v, l]) => h('div', { class: 'tile' }, h('b', v), h('span', l))),
  );
export const countBy = (rows, f) => {
  const m = new Map();
  for (const r of rows) {
    const k = f(r);
    if (k) m.set(k, (m.get(k) || 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1]);
};
