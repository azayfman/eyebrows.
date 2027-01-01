// A picture as large as the screen: closer, moved about, and with a second view of it faded in over the same place.
import { h, set, btn, modal } from '../core/dom.js';
import { shrink } from './picture.js';

const MOST = 16, // dots of the screen for one of the picture
  clamp = (v, a, b) => Math.min(Math.max(v, a), b);
/**
 * Opens it. img: the picture, a canvas or an opened file. over: [{ name, img }]: other views of the same picture, such as its error
 * levels, of any size. start: the number of the view that is asked for, or -1 for the picture itself.
 */
export function enlarge(title, img, over = [], start = -1) {
  const c = h('canvas'),
    stage = h('div', { class: 'viewstage', tabindex: 0, role: 'img' }, c),
    fade = h('input', { type: 'range', min: 0, max: 100, step: 1, 'aria-label': 'How much of the other view is seen' }),
    size = h('span', { class: 'fine viewsize', role: 'status' }),
    which =
      over.length > 1 &&
      h(
        'select',
        {
          'aria-label': 'Other view',
          onchange: () => {
            top = +which.value;
            if (+fade.value < 50) fade.value = 100;
            say();
            draw();
          },
        },
        over.map((o, i) => h('option', { value: i, selected: i === start }, o.name)),
      );
  let top = Math.max(0, start), // the other view
    scale = 1, // dots of the page for one of the picture
    x = 0, // the dot of the picture in the middle of the window
    y = 0,
    // drawing 60 million dots again at every move is slow, so a smaller copy serves until one is closer
    small = null,
    due = 0;
  fade.value = start < 0 ? 0 : 100;
  const box = () => [Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight)],
    whole = () => Math.min(box()[0] / img.width, box()[1] / img.height),
    sharp = () => devicePixelRatio || 1;
  function draw() {
    due ||= requestAnimationFrame(() => {
      due = 0;
      const [w, k] = box(),
        d = Math.min(sharp(), 2),
        p = c.getContext('2d');
      if (c.width !== Math.round(w * d) || c.height !== Math.round(k * d)) {
        c.width = Math.round(w * d);
        c.height = Math.round(k * d);
      }
      // the whole picture cannot leave the window
      const [fx, fy] = [w / scale / 2, k / scale / 2];
      x = fx * 2 >= img.width ? img.width / 2 : clamp(x, fx, img.width - fx);
      y = fy * 2 >= img.height ? img.height / 2 : clamp(y, fy, img.height - fy);
      const f = scale * d,
        at = [c.width / 2 - x * f, c.height / 2 - y * f, img.width * f, img.height * f];
      p.setTransform(1, 0, 0, 1, 0, 0);
      p.globalAlpha = 1;
      p.fillStyle = '#000';
      p.fillRect(0, 0, c.width, c.height);
      const put = s => {
        p.imageSmoothingEnabled = (img.width / s.width) * f < 3; // from there on single dots are to be seen
        p.imageSmoothingQuality = 'high';
        p.drawImage(s, ...at);
      };
      if (!small && Math.max(img.width, img.height) > 2600) {
        const s = 2400 / Math.max(img.width, img.height);
        small = shrink(img, img.width * s, img.height * s);
      }
      if (+fade.value < 100 || !over[top]) put(small && small.width >= at[2] ? small : img);
      if (over[top] && +fade.value) {
        p.globalAlpha = fade.value / 100;
        put(over[top].img);
      }
      size.textContent = `${Math.round(scale * sharp() * 100)}% of its size`;
    });
  }
  /** The dot of the picture that lies under (u, v) of the window. */
  const under = (u, v) => [x + (u - box()[0] / 2) / scale, y + (v - box()[1] / 2) / scale];
  /** Shows it at another size, with that dot under (u, v). */
  function place(to, dot, u, v) {
    scale = clamp(to, whole(), Math.max(MOST / sharp(), whole()));
    x = dot[0] - (u - box()[0] / 2) / scale;
    y = dot[1] - (v - box()[1] / 2) / scale;
    draw();
  }
  /** Closer or further, with what is in the middle staying there. */
  const zoom = by => place(scale * by, [x, y], box()[0] / 2, box()[1] / 2);
  function all() {
    scale = whole();
    draw();
  }
  function say() {
    const o = over[top]?.name.toLowerCase(),
      n = +fade.value;
    stage.setAttribute(
      'aria-label',
      `${!o || !n ? 'The picture' : n === 100 ? over[top].name : `The picture with the ${o} at ${n}%`}. The arrow keys move it, plus and minus go closer and further, 0 shows all of it.`,
    );
    if (which) which.value = top;
  }

  /* one finger or the mouse moves it, two fingers go closer */
  const down = new Map();
  let tapped = 0, // when it was pressed last
    moved = 0; // how far the fingers went since they came down
  const at = e => {
    const r = c.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const middle = () => {
    const l = [...down.values()];
    return [
      l.reduce((s, p) => s + p[0], 0) / l.length,
      l.reduce((s, p) => s + p[1], 0) / l.length,
      l.length > 1 ? Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) : 0,
    ];
  };
  // what the fingers hold: the dot between them when the last one came or went, how far apart they were, and the size then
  let held = null;
  const grasp = () => {
    const [u, v, gap] = middle();
    held = down.size ? { dot: under(u, v), gap, scale } : null;
    stage.classList.toggle('held', !!held);
  };
  stage.onpointerdown = e => {
    if (e.button) return;
    stage.setPointerCapture?.(e.pointerId);
    down.set(e.pointerId, at(e));
    if (down.size === 1) moved = 0;
    grasp();
  };
  stage.onpointermove = e => {
    if (!down.has(e.pointerId)) return;
    const was = down.get(e.pointerId),
      now = at(e);
    moved += Math.hypot(now[0] - was[0], now[1] - was[1]);
    down.set(e.pointerId, now);
    const [u, v, gap] = middle();
    place(held.gap && gap ? (held.scale * gap) / held.gap : scale, held.dot, u, v);
  };
  stage.onpointerup = stage.onpointercancel = e => {
    if (down.delete(e.pointerId)) grasp();
  };
  // twice in the same place: closer, or back to all of it
  stage.onclick = e => {
    if (moved > 8)
      tapped = 0; // the end of a pull is no press
    else if (e.timeStamp - tapped < 350) {
      tapped = 0;
      const [u, v] = at(e);
      if (scale > whole() * 1.5) all();
      else place(scale * 4, under(u, v), u, v);
    } else tapped = e.timeStamp;
  };
  let wheel = null; // the dot that is kept under the mouse while the wheel turns
  stage.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      const [u, v] = at(e);
      if (!wheel || e.timeStamp - wheel.at > 600 || Math.hypot(u - wheel.u, v - wheel.v) > 4) wheel = { dot: under(u, v), u, v };
      wheel.at = e.timeStamp;
      place(scale * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.002)), wheel.dot, u, v);
    },
    { passive: false },
  );
  stage.onkeydown = e => {
    const step = 80 / scale,
      go = {
        ArrowLeft: () => (x -= step),
        ArrowRight: () => (x += step),
        ArrowUp: () => (y -= step),
        ArrowDown: () => (y += step),
        '+': () => zoom(1.5),
        '=': () => zoom(1.5),
        '-': () => zoom(1 / 1.5),
        0: all,
      }[e.key];
    if (!go || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    go();
    draw();
  };
  fade.oninput = () => (say(), draw());

  const d = modal(
    title,
    stage,
    h(
      'div',
      { class: 'row viewkeys' },
      btn('−', () => zoom(1 / 1.5), 'sm', { 'aria-label': 'Further away' }),
      btn('+', () => zoom(1.5), 'sm', { 'aria-label': 'Closer' }),
      btn('All of it', all, 'sm'),
      btn('Real size', () => zoom(1 / sharp() / scale), 'sm', { title: 'One dot of the picture for one of the screen' }),
      size,
    ),
    over.length > 0 &&
      h('div', { class: 'row nowrap viewfade' }, h('span', 'The picture'), fade, which || h('span', over[0].name)),
  );
  d.classList.add('viewer');
  const fit = new ResizeObserver(() => {
    if (scale < whole() || scale === first) scale = first = whole();
    draw();
  });
  let first = (scale = whole());
  x = img.width / 2;
  y = img.height / 2;
  fit.observe(stage);
  d.addEventListener('close', () => {
    fit.disconnect();
    cancelAnimationFrame(due);
    set(stage);
  });
  say();
  draw();
  stage.focus({ preventScroll: true });
  return d;
}
