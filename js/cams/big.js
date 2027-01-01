// One camera over the whole screen, with the others one swipe or arrow key away. Works sideways on a phone.
import { h, set, btn, link, num } from '../core/dom.js';
import { keepBtn } from '../core/keep.js';
import { camera, near } from './camera.js';
import { LONG, away, idle, star } from './wall.js';

/** What a case keeps of a camera. */
export const kept = (d, x) => ({
  kind: 'place',
  label: d.title,
  facts: { Kind: d.kind, 'Run by': d.run },
  url: d.links?.[0]?.[1] || d.video || '',
  lat: x.la,
  lon: x.lo,
  zoomTo: d.zoomTo,
  note: d.rough ? `A public camera; ${d.rough}` : 'A public camera',
  from: d.run,
});
/** The way to the page of a camera, or to its picture where it has none. Not for one that is watched there anyway. */
export const ownLink = d => {
  const l = (d.img || d.video || d.yt) && d.links?.[0];
  return l && link(l[0], l[1], { class: 'btn sm ghost', 'aria-label': `${l[0]}: ${d.title}` });
};
/**
 * list: [{ x: camera, k: distance or nothing }], i: which one is shown first. onMap(details, camera) shows it on the map.
 * Videos that start by themselves here are those of the camera the reader has just asked for.
 */
export function bigView(list, i, { onMap }) {
  const stage = h('div', { class: 'stage' }),
    name = h('h2', { class: 'grow' }),
    sub = h('p', { class: 'note' }),
    tools = h('div', { class: 'row tools' }),
    count = h('span', { class: 'fine', role: 'status' }),
    back = btn('‹', () => step(-1), 'turn prev', { 'aria-label': 'The camera before' }),
    on = btn('›', () => step(1), 'turn next', { 'aria-label': 'The next camera' }),
    box = h(
      'dialog',
      { class: 'bigcam', 'aria-label': 'One camera' },
      h(
        'div',
        { class: 'row nowrap head' },
        name,
        count,
        btn('Close', () => box.close(), 'sm'),
      ),
      stage,
      back,
      on,
      h('div', { class: 'foot' }, sub, tools),
    ),
    from = document.activeElement;
  let cam;
  function show() {
    const { x, k } = list[i],
      d = x.make(x.by, x.r);
    cam?.stop();
    cam = camera(d, { words: false });
    set(stage, cam);
    name.textContent = d.title;
    sub.textContent = d.sub + away(k);
    near(d).then(t => t && list[i].x === x && sub.append(`, ${t}`));
    count.textContent = `${num(i + 1)} of ${num(list.length)}`;
    back.disabled = !i;
    on.disabled = i === list.length - 1;
    set(
      tools,
      star(x, d.title),
      btn(
        'On the map',
        () => {
          box.close();
          onMap(d, x);
        },
        'sm',
      ),
      keepBtn(() => kept(d, x)),
      d.links.map(l => link(l[0], l[1], { class: 'btn sm ghost' })),
    );
    if (x.video && !x.view) cam.play();
  }
  function step(by) {
    if (!list[i + by]) return;
    i += by;
    show();
  }
  box.addEventListener('keydown', e => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    // in the video these keys go back and forward in time
    if (!by || e.target.matches('video')) return;
    e.preventDefault();
    step(by);
  });
  /* A swipe to the side: mostly sideways, long enough, with one finger */
  let start = null;
  box.addEventListener(
    'touchstart',
    e => (start = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null),
    { passive: true },
  );
  box.addEventListener(
    'touchend',
    e => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start[0],
        dy = e.changedTouches[0].clientY - start[1];
      start = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
    },
    { passive: true },
  );
  const rest = setInterval(() => idle() > LONG && cam.pause(), 5000);
  box.addEventListener('close', () => {
    clearInterval(rest);
    cam.stop();
    box.remove();
    if (from?.isConnected) from.focus?.({ preventScroll: true });
  });
  show();
  document.body.append(box);
  box.showModal();
  return box;
}
