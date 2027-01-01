// Loads the layers of the map: the whole world of one or the part in view, again when it has grown old, and what is shown of it.
import { whileShown } from '../core/dom.js';
import { put } from '../core/store.js';
import { LAYERS } from './layers.js';
import { onlyKind } from './only.js';
import { flownOn } from './aloft.js';

/** S: the map view, whose data and state this fills. P: its parts, see map.js. */
export function loader(S, P) {
  const { map, el } = S,
    { D, ready, settled, shown } = P;
  const note = (id, st) => {
    S.state[id] = { ...S.state[id], ...st };
    P.list.row(id);
    P.buttons.update();
  };
  /* The next run of a layer. An answer that comes after a newer run began is thrown away. */
  const nextRun = (id, k) => {
    const n = (S.state[id]?.[k] || 0) + 1;
    note(id, { [k]: n });
    return () => S.on.has(id) && S.state[id][k] === n;
  };
  /** How long a layer may stand before it is loaded again. Copies change once an hour at best, and checking for a newer one is cheap. */
  const age = id => {
    const { err } = S.state[id] || {};
    return err ? 12e4 : LAYERS[id].every || { copy: 6e5, live: 36e5 }[S.data[id]?.mode] || Infinity;
  };
  const unchanged = (a, b) =>
    a &&
    a.type === b.type &&
    a.kind === b.kind &&
    !a.less === !b.less &&
    (b.frame ? a.frame === b.frame : b.mode === 'copy' && a.updated === b.updated);
  /** Whether an answer is still to come without which one cannot say what a layer has here. */
  const lacks = id => {
    const s = S.state[id] || {};
    return !!(s.asking && s.blank) || (!!s.busy && !shown(id));
  };
  /* Then its button and its row do not show a number, unless some of it is in view already. */
  const unread = id => lacks(id) && !(S.viewData[id] && howMany(S.viewData[id], id));
  /** What of a layer's data is shown: the one kind that somebody chose, and nothing that another layer on the map shows already. */
  function narrowed(id, d) {
    const all = d.all || d,
      twin = all.twin && S.on.has(all.twin.of) && S.data[all.twin.of] ? all.twin.is : null;
    // the counts of a square say nothing about kinds, so those stay as they are
    return (S.kind[id] || twin) && all.type === 'points' && !all.weight ? onlyKind(all, S.kind[id], twin) : all;
  }
  /* Draws what is loaded of a layer again, after what is to be shown of it has changed. */
  function renarrow(id) {
    for (const [of, sid] of [
      [S.data, 'L-'],
      [S.viewData, 'V-'],
    ]) {
      if (!of[id]) continue;
      of[id] = narrowed(id, of[id]);
      D.draw(id, of[id], sid + id);
    }
    if (S.viewData[id]) D.show('L-' + id, false);
    P.list.row(id);
    P.buttons.update();
  }
  /* After a layer came or went: those that leave something to it. */
  function twins(id) {
    for (const k of S.on) {
      const d = S.data[k]?.all || S.data[k];
      if (d?.twin?.of === id && !!S.data[k].less !== !!(S.on.has(id) && S.data[id])) renarrow(k);
    }
  }
  /** Of these layers shows only one kind of things, or everything again. */
  function showKind(ids, kind) {
    for (const id of ids) {
      if (kind) S.kind[id] = kind;
      else delete S.kind[id];
      renarrow(id);
    }
    P.cones();
    P.area.now();
  }
  async function refresh(id) {
    const valid = nextRun(id, 'run');
    note(id, { busy: true });
    try {
      const all = await LAYERS[id].load();
      if (!valid()) return;
      const d = narrowed(id, all),
        same = unchanged(S.data[id], d);
      S.data[id] = d;
      if (!same) {
        D.draw(id, d);
        P.buttons.film.renew(id, d);
      }
      if (S.viewData[id]) D.show('L-' + id, false);
      note(id, { busy: false, err: null, stale: null, at: Date.now() });
      twins(id);
      P.card.follow(id);
      P.area.draw();
    } catch (e) {
      if (!valid()) return;
      console.warn(id, e);
      // what is already on the map stays, with a word about it
      note(id, {
        busy: false,
        at: Date.now(),
        ...(S.data[id] ? { stale: e.message, since: S.state[id].since || S.state[id].at } : { err: e.message }),
      });
    }
    if (!S.state[id].stale) delete S.state[id].since;
  }
  const saveOn = () => {
    put('on.' + S.module, [...S.on]);
    P.bar.now();
  };
  /** Switches a layer on or off. quiet: the section does it by itself, so it is not noted as the reader's choice. */
  async function turn(id, on, quiet) {
    if (!LAYERS[id]) return;
    on ? S.on.add(id) : S.on.delete(id);
    if (!quiet) saveOn();
    if (on) P.buttons.came(id);
    if (on && !quiet) P.buttons.keepAway(null);
    P.list.row(id);
    P.buttons.update();
    P.card.around()?.again();
    await ready;
    if (S.on.has(id) !== on) return; // switched back in the meantime
    if (!on) {
      S.state[id]?.stop?.abort();
      P.buttons.film.stop(id);
      D.drop('L-' + id);
      D.drop('V-' + id);
      delete S.viewData[id];
      delete S.data[id];
      delete S.kind[id];
      P.lost.forget('L-' + id);
      const { run, viewRun } = S.state[id] || {};
      S.state[id] = { run, viewRun };
      P.list.row(id);
      twins(id);
      if (S.from?.layer === id) P.card.select(null); // what was chosen from it is gone too
    } else {
      if (LAYERS[id].load) await refresh(id);
      if (LAYERS[id].view && S.on.has(id)) await inView(id);
    }
    P.cones();
    P.area.draw();
  }
  /* Whether what was loaded for a smaller or larger view still covers this one. */
  const covers = (d, b) =>
    d?.whole ||
    (d?.box &&
      !d.cut &&
      !d.part &&
      b.getSouth() >= d.box[0] &&
      b.getWest() >= d.box[1] &&
      b.getNorth() <= d.box[2] &&
      b.getEast() <= d.box[3]);
  async function inView(id, again) {
    await settled;
    if (!S.on.has(id)) return;
    const L = LAYERS[id],
      z = map.getZoom(),
      needs = L.needs?.() || '';
    if (needs) return note(id, { needs, far: false, asking: '' });
    if (S.state[id]?.needs) note(id, { needs: '' });
    if (z < L.view.from || S.data[id]?.whole) {
      S.state[id]?.stop?.abort();
      D.drop('V-' + id);
      delete S.viewData[id];
      if (L.load) D.show('L-' + id, true);
      nextRun(id, 'viewRun');
      note(id, { asking: '', near: false, far: !L.load, viewErr: null });
      return P.cones();
    }
    const b = map.getBounds(),
      part = [b.toArray(), map.getPitch()].join(); // in short which part of the map this is about
    if (S.state[id]?.asking === part) return; // the answer is on its way
    const had = covers(S.viewData[id], b);
    if (!again && had && !S.state[id]?.asking) return;
    S.state[id]?.stop?.abort(); // the last question is about a part of the map we have left
    const valid = nextRun(id, 'viewRun');
    if (!again && had) return note(id, { asking: '' });
    const stop = new AbortController(),
      tell = st => valid() && (note(id, st), P.area.draw()); // what is in view says so too
    // far out an answer never reaches the edges of the screen. What came for this very part is still here while it is asked for again
    tell({ stop, asking: part, blank: !had && !(S.viewData[id] && S.state[id]?.got === part), far: false, wait: '' });
    try {
      const all = await L.view.load(b, z, { signal: stop.signal, say: wait => tell({ wait }) });
      if (!valid()) return;
      const d = narrowed(id, all),
        old = S.viewData[id],
        same = old && (d.frame || (d.whole && old.whole)) && unchanged(old, d);
      S.viewData[id] = d;
      if (!same) D.draw(id, d, 'V-' + id);
      if (L.load) D.show('L-' + id, false);
      S.state[id].near = true;
      P.area.count(id);
      note(id, { asking: '', got: part, near: true, viewErr: null, stale: null, viewAt: Date.now() });
      P.card.follow(id);
    } catch (e) {
      if (!valid() || e.name === 'AbortError') return;
      console.warn(id, e);
      // the old part may not be the part on screen, so it is not left standing as if it were
      const keep = again && S.viewData[id];
      if (!keep) {
        D.drop('V-' + id);
        delete S.viewData[id];
        if (L.load) D.show('L-' + id, true);
      }
      note(id, {
        asking: '',
        viewAt: Date.now(),
        near: !!keep,
        ...(keep ? { stale: e.message } : { viewErr: e.message }),
      });
    }
    P.cones();
    P.area.draw();
  }
  let minute = Date.now();
  whileShown(el, 5000, () => {
    const now = Date.now();
    for (const id of S.on) {
      const L = LAYERS[id],
        s = S.state[id] || {};
      if (s.busy || s.asking) continue;
      if (s.needs && !L.needs()) inView(id);
      else if (L.load && s.at && now - s.at > age(id)) refresh(id);
      else if (L.view && s.viewAt && now - s.viewAt > (s.viewErr ? 12e4 : L.view.every || Infinity)) inView(id, true);
    }
    if (now - minute > 6e4) {
      minute = now;
      for (const id of S.on) P.list.row(id); // "2 minutes ago" should not stand still
      P.look.night();
    }
  });

  /* Aircraft fly on between two answers. From far away a few seconds of that are less than a pixel. */
  let flown = 0;
  whileShown(el, 1000, () => {
    if (!map.isMoving()) D.words();
    const now = Date.now(),
      z = map.getZoom();
    if (now - flown < (z > 9 ? 900 : z > 6 ? 2900 : 9900) || map.isMoving()) return;
    flown = now;
    for (const id of S.on) {
      const near = S.viewData[id],
        d = near || S.data[id];
      if (!d?.course) continue;
      d.course.forEach((c, i) => c && ([d.lat[i], d.lon[i]] = flownOn(c, now)));
      D.draw(id, d, (near ? 'V-' : 'L-') + id);
      P.card.passed(id, d);
    }
  });

  /* Of the whole world all there are; of what is only loaded from close up, those in view. */
  const howMany = (d, id) => P.area.seen(id) ?? d.total ?? d.n;
  /** It is on its way, as far as anybody is told: the section loads it in a moment. */
  const comes = id => note(id, LAYERS[id].load ? { busy: true } : { asking: 'soon', blank: true });
  return { turn, refresh, inView, showKind, comes, lacks, unread, howMany };
}
