// What a press on the map means, with a mouse, a finger or the keyboard, and the words beside the mouse.
import { h, set, compact } from '../core/dom.js';
import { fresh } from '../cams/camera.js';
import { groupWords } from './draw.js';
import { eyeAt, onGlobe } from './room.js';
import { spotOf } from './card.js';

/** S: the map view. P: its parts, see map.js. hint: where the words beside the mouse stand. */
export function pointer(S, P, hint) {
  const { map, el } = S,
    { box } = P;
  function under(pt, pad) {
    const ls = map
      .getStyle()
      .layers.filter(l => /^[LV]-/.test(l.id) && !/^(raster|heatmap)$/.test(l.type))
      .map(l => l.id);
    if (!ls.length) return [];
    const seen = new Set(),
      flat = f => (f.geometry.type === 'Point' ? 0 : 1);
    return map
      .queryRenderedFeatures(
        [
          [pt.x - pad, pt.y - pad],
          [pt.x + pad, pt.y + pad],
        ],
        { layers: ls },
      )
      .filter(f => f.properties.part !== 'rim') // the edge of what is known is no thing
      .sort((a, b) => flat(a) - flat(b))
      .filter(f => !seen.has(keyOf(f)) && seen.add(keyOf(f)));
  }
  const keyOf = f => f.layer.source.replace('~', '') + (f.properties.i ?? f.properties.id ?? 'c' + f.properties.cluster_id);
  const itemOf = f => {
    const id = f.layer.source.slice(2).replace('~', ''), // the path of a storm belongs to the storm
      d = f.layer.source[0] === 'V' ? S.viewData[id] : S.data[id];
    return { id, d, i: d?.take ? d.take(f) : f.properties.i };
  };
  async function openCluster(f) {
    const src = map.getSource(f.layer.source),
      { cluster_id: c, point_count: n } = f.properties,
      { id, d } = itemOf(f);
    if (n <= 1500 && !d?.weight) {
      // records placed in the middle of the same town never come apart, however close one moves
      const l = await src.getClusterLeaves(c, n, 0),
        [x, y] = l[0].geometry.coordinates;
      if (l.every(p => Math.abs(p.geometry.coordinates[0] - x) < 1e-5 && Math.abs(p.geometry.coordinates[1] - y) < 1e-5)) {
        const spot = l.map(p => ({ id, d, i: p.properties.i }));
        return P.card.choose(spot[0], undefined, spot);
      }
    }
    // a town that was one group from far away comes apart with one press
    if (d?.group) {
      const l = (await src.getClusterLeaves(c, n, 0)).map(p => p.geometry.coordinates),
        side = k => [Math.min(...l.map(p => p[k])), Math.max(...l.map(p => p[k]))],
        [[w, e], [s, t]] = [side(0), side(1)],
        zoom = d.group + 1.2,
        across = ((e - w) * 512 * 2 ** zoom) / 360;
      if (across < box.clientWidth && t - s < ((e - w) * box.clientHeight) / box.clientWidth + 1)
        return P.travel.fly([(w + e) / 2, (s + t) / 2], zoom);
    }
    const z = await src.getClusterExpansionZoom(c);
    map.easeTo({ center: f.geometry.coordinates, zoom: Math.max(z, map.getZoom() + 1.5) });
  }
  /* Whether a spot of the screen is beside the globe: the way back from the place there leads somewhere else, and nothing is in sight. */
  function offGlobe(pt, at) {
    const back = map.project(at),
      { left = 0, right = 0, top = 0, bottom = 0 } = map.getPadding(),
      { clientWidth: w, clientHeight: t } = box,
      view = { zoom: map.getZoom(), lat: map.getCenter().lat, pitch: map.getPitch(), eye: eyeAt(map, t) };
    return (
      !(Math.hypot(back.x - pt.x, back.y - pt.y) <= 3) &&
      !onGlobe(pt.x - (w + left - right) / 2, pt.y - (t + top - bottom) / 2, view)
    );
  }
  /* Two presses at once only bring the map closer. So a press on the bare map waits for a moment whether another one follows, before it
     is taken for a question. What lies under the pointer is chosen at once. */
  const WAIT = 250;
  let first = null, // the last press, if it was on the bare map: { t, timer, done }
    onGroup = false; // the last press was on a group, and the map is on its way into it
  /* keys: pressed with the keyboard, which has Escape to let go and always asks about the middle */
  function press(pt, at, pad, keys) {
    if (P.tool.on) return P.tool.click(at, pt);
    const beside = offGlobe(pt, at);
    if (P.asker.on) return beside || P.asker.click(at);
    const found = under(pt, pad),
      f = found[0];
    onGroup = !!f?.properties.cluster;
    first = null;
    if (!f) {
      if (keys) return P.ground.place(at.wrap().lng, at.lat);
      const mine = (first = { done: false });
      mine.timer = setTimeout(() => {
        mine.done = true;
        // beside the globe, or a second press while something is chosen: that lets go of it
        S.sel || beside ? P.card.select(null) : P.ground.place(at.wrap().lng, at.lat);
      }, WAIT);
      return;
    }
    if (onGroup) return openCluster(f);
    const spot = found
        .filter(x => !x.properties.cluster)
        .slice(0, 60)
        .map(itemOf)
        .filter(o => o.d),
      o = spot[0];
    if (!o) return;
    if (!keys && S.from?.layer === o.id && S.from.i === o.i) return P.card.select(null);
    P.card.choose(o, spotOf(o.d, o.i) || [at.lng, at.lat], spot);
    P.say(`Selected: ${S.sel.title}. ${S.sel.sub || ''}${spot.length > 1 ? `. ${spot.length - 1} more at this spot.` : ''}`);
  }
  map.on('click', e => {
    if (e.originalEvent.detail > 1) return; // the second press of a double click
    press(e.point, e.lngLat, matchMedia('(pointer: coarse)').matches ? 12 : 6);
    if (first) first.t = e.originalEvent.timeStamp;
  });
  // a finger's second press never comes as a click: then the map only says that it starts to move closer
  map.on('zoomstart', e => {
    const { type, timeStamp: t } = e.originalEvent || {};
    if (!first || !(type === 'dblclick' || (type === 'touchend' && t - first.t < 800))) return;
    clearTimeout(first.timer);
    if (first.done) P.card.select(null); // the two came so slowly that the first one was answered already
    first = null;
  });
  map.on('dblclick', e => onGroup && e.preventDefault());
  const canvas = map.getCanvas();
  canvas.setAttribute(
    'aria-label',
    'World map. Arrow keys move it, plus and minus change the distance, Enter tells what is in the middle, N lists what is nearest to the middle.',
  );
  // an open board pushes the map's middle up, so the mark goes where Enter really asks
  const cross = el.querySelector('.cross');
  const aim = () => {
    const { x, y } = map.project(map.getCenter());
    cross.style.left = x + 'px';
    cross.style.top = y + 'px';
  };
  map.on('move', aim);
  canvas.addEventListener('focus', aim);
  canvas.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const c = map.getCenter();
    if (e.key === 'Enter') {
      e.preventDefault();
      press(map.project(c), c, 18, true);
    } else if (e.key.toLowerCase() === 'n') {
      e.preventDefault();
      P.areaPanel.show();
      if (compact()) P.sheets.sheet('details');
      P.area.list();
    }
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !(S.sel || P.tool.on || P.asker.on) || !el.isConnected || document.querySelector('dialog[open]'))
      return;
    if (!el.contains(e.target) && e.target !== document.body) return;
    // the ruler first: with it on the map nothing can be chosen
    P.tool.on ? P.tool.toggle(false) : P.asker.on ? P.asker.end() : P.card.select(null);
  });
  let last;
  map.on('mousemove', e => {
    if (matchMedia('(hover:none)').matches || P.tool.on || P.asker.on) return void (hint.hidden = true);
    const f = under(e.point, 3)[0];
    canvas.style.cursor = f ? 'pointer' : '';
    if (!f) {
      hint.hidden = true;
      last = null;
      return;
    }
    const k = keyOf(f);
    if (k !== last) {
      last = k;
      const { id, d, i } = itemOf(f);
      if (f.properties.cluster) set(hint, `${groupWords(id, d, f.properties)}. Click to move closer.`);
      else if (d) {
        const x = d.get(i);
        set(
          hint,
          h('b', x.title),
          x.sub && h('div', { class: 'fine' }, x.sub),
          x.liveImg && h('img', { src: fresh(x), alt: '', referrerpolicy: 'no-referrer' }),
        );
      }
    }
    hint.hidden = false;
    const r = box.getBoundingClientRect();
    hint.style.left = Math.min(e.point.x + 14, r.width - 260) + 'px';
    hint.style.top = (e.point.y > r.height * 0.6 ? e.point.y - hint.offsetHeight - 10 : e.point.y + 14) + 'px';
  });
  map.on('mouseout', () => {
    hint.hidden = true;
  });
}
