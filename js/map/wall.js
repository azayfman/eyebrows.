// The board "Watch cameras": the public cameras nearest to the middle of the map, side by side.
import { h, btn, link, plural, ago, debounce } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { km, viewFor } from '../core/geo.js';
import { keepBtn } from '../core/keep.js';
import { bigView, kept, ownLink } from '../cams/big.js';
import { near } from '../cams/camera.js';
import { allCameras, away, mix, named, useful, wallOf } from '../cams/wall.js';

const SHOW = [
    ['all', 'All cameras'],
    ['video', 'Only with video'],
    ['views', 'Parks, volcanoes and sea'],
  ],
  FAR = 5; // from further out than this zoom, "near the middle of the map" means nothing

export async function wall(ctx) {
  const all = await allCameras(),
    { map } = ctx,
    found = h('p', { class: 'note', role: 'status' }),
    kind = h(
      'select',
      { 'aria-label': 'Which cameras', style: { width: 'auto' }, onchange: () => (put('wall', kind.value), start()) },
      SHOW.map(([v, t]) => h('option', { value: v, selected: v === pref('wall', 'all') }, t)),
    ),
    q = h('input', {
      type: 'search',
      placeholder: 'Name, park or road',
      'aria-label': 'Search the cameras by name',
      style: { maxWidth: '240px' },
      oninput: debounce(() => start(), 250),
    }),
    here = btn('Show the ones near the map’s middle', () => start(), 'sm', { hidden: true }),
    show = (d, x) => {
      ctx.go([x.lo, x.la], viewFor(d.zoomTo, 13));
      ctx.S.select(d, [x.lo, x.la]);
    },
    tiles = wallOf({
      onpicture: x => {
        const l = tiles.all();
        tiles.pause();
        bigView(
          l,
          l.findIndex(t => t.x === x),
          { onMap: show },
        );
      },
      foot: (d, x, _, k) => {
        const where = h('span', { class: 's' });
        where.write = () => {
          where.textContent = d.sub + away(k);
          near(d).then(t => t && (where.textContent = `${d.sub}${away(k)}, ${t}`));
        };
        where.write();
        return [
          h(
            'button',
            {
              type: 'button',
              class: 'item',
              title: 'Show it on the map',
              onclick: () => show(d, x),
            },
            h('span', { class: 't' }, d.title),
            where,
          ),
          h(
            'div',
            { class: 'row' },
            keepBtn(() => kept(d, x), { cls: 'sm ghost' }),
            ownLink(d),
          ),
        ];
      },
    });
  let mixed = false;
  function start() {
    const c = map.getCenter().wrap(),
      has = named(q.value),
      some = all.cams.filter(x => useful(x) && (kind.value === 'all' || (kind.value === 'video' ? x.video : x.view)) && has(x));
    here.hidden = true;
    mixed = map.getZoom() < FAR && !q.value.trim();
    tiles.show(
      mixed ? mix(some, { still: true }) : some.map(x => ({ x, k: km(x.la, x.lo, c.lat, c.lng) })).sort((a, b) => a.k - b.k),
    );
    found.textContent = !some.length
      ? 'No camera has these words.'
      : plural(some.length, 'camera') +
        (mixed
          ? '. Here is a mix from everywhere. Move closer on the map to see the ones near a place.'
          : ', the nearest to the middle of the map first.');
  }
  const moved = debounce(() => {
    if (!tiles.el.isConnected) return end(); // another tab of the board was opened
    if (!(tiles.el.checkVisibility?.() ?? true)) return;
    if (mixed && map.getZoom() < FAR) return;
    // whoever is watching a video keeps it
    if (tiles.playing()) here.hidden = false;
    else start();
  }, 900);
  function end() {
    map.off('moveend', moved);
    tiles.end();
  }
  map.on('moveend', moved);
  ctx.signal.addEventListener('abort', end);
  // kilometres or miles, chosen anew: only the words change, so that a video goes on
  addEventListener('hb:units', () => tiles.el.querySelectorAll('.s').forEach(e => e.write?.()), { signal: ctx.signal });
  start();
  return h(
    'div',
    { class: 'col' },
    h('div', { class: 'row' }, kind, q, here, h('a', { href: '#/cameras' }, 'Search by place, with live video')),
    found,
    tiles.el,
    sources(all),
  );
}
/** Where the cameras come from, as a line under a wall. */
export const sources = all =>
  h(
    'p',
    { class: 'fine' },
    `Only cameras that their owners publish for everyone: road authorities, cities, parks, volcano observatories and ocean buoys. List copied ${ago(all.updated)}. `,
    all.late.length ? `No newer list from ${all.late.join(', ')}. ` : '',
    link('Where they come from', 'https://github.com/azayfman/eyebrows./blob/main/docs/SOURCES.md'),
  );
