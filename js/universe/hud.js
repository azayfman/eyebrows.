// What lies over the picture: names, search, facts, lists, tours and the line at the bottom. The parts are in hud/.
// The frame steps back after a few seconds without input, so that the picture is alone.
import { COMPACT, btn, compact, fold, h, toast } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import * as O from '../astro/objects.js';
import { makeLabels } from './hud/labels.js';
import { makeFind } from './hud/find.js';
import { makeFacts } from './hud/facts.js';
import { under } from './hud/pick.js';
import { makeSide } from './hud/side.js';
import { lists } from './hud/lists.js';
import { layers } from './hud/layers.js';
import { makeLine } from './hud/line.js';
import { makeTours } from './hud/tours.js';
import { makeIntro } from './hud/intro.js';
import { makeFull, makeRounds, makeStick } from './hud/touch.js';
import { makeComing } from './hud/coming.js';
import { gap, one, say, the } from './hud/words.js';

const REST = 5000, // after this long without input the buttons fade
  REST2 = 30000, // and after this long the panels too
  KEYS =
    'Picture of the universe. W, A, S and D fly, Q and E go down and up, Shift goes faster, dragging looks around. ' +
    'Slash opens the search, F flies to what is chosen, B goes back, Home flies to the Earth, Escape lets go, question mark shows all keys. ' +
    'Everything in the picture can also be found with the search and the lists.';

/**
 * el: the box of the tab. back(id, part): opens something in another part of Astro. time(box): puts the controls of Astro's clock into a box
 * of the frame, and without a box back to where they were.
 */
export function makeHud(U, { el, back, time } = {}) {
  const live = h('div', { class: 'vh', role: 'status', 'aria-live': 'polite' }),
    root = h('div', { class: 'uhud' }),
    still = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = false,
    used = performance.now(),
    boxes = null,
    boxesAt = 0,
    told;

  /** What the parts of the frame share. */
  const H = {
    U,
    root,
    back,
    calm: () => still.matches,
    phone: compact,
    say: t => (U.say || toast)(t),
    /** For screen readers. The same words twice are said twice. */
    tell(t) {
      clearTimeout(told);
      live.textContent = '';
      told = setTimeout(() => (live.textContent = t), 60);
    },
    kindOf: item => one(U.items.kinds().find(k => k.id === item.kind)?.name, item.kind, item.name) || '',
    /** Some things cannot be found yet, because their catalogue is still on its way. */
    loading: () => !U.whole || U.items.coming > 0,
    /** Something is still on its way, if only finer detail. */
    more: () => H.loading() || U.files.due > U.files.done,
    /** An item for an id, also for the ids that other parts of Astro use for the same thing. */
    resolve(id) {
      return U.items.find(id) || byName(id);
    },
    /** The id under which the rest of Astro knows a thing, or null. */
    astroId(item) {
      if (O.find(item.id)) return item.id;
      const names = [item.name, ...(item.also || [])];
      return names.find(n => O.EXTRA.some(x => x[0] === n) || (/^M ?\d+$/.test(n) && O.find(n.replace(' ', '')))) || null;
    },
    /** Flies to something and remembers it. opts: far, from, up as in U.jump. Resolves to true when it got there. */
    async go(x, opts) {
      const item = typeof x === 'string' ? H.resolve(x) : x;
      if (!item) return (H.say('That is not in the universe here.'), false);
      if (!item.at(U.days())) return (H.say(`Nobody knows where ${the(item.name)} is on this date.`), false);
      U.choose(item);
      const ok = await (U.fly.to ? U.fly.to(item, opts) : U.jump(item, opts));
      if (ok) visit(item);
      return ok;
    },
    /** Back to where one was before the last flight. */
    async before() {
      if (!U.fly.canBack) return false;
      if (tours.now()) tours.end();
      return U.fly.back();
    },
    choose: x => U.choose(typeof x === 'string' ? H.resolve(x) : x),
    look(item) {
      const pl = item.at(U.days());
      if (!pl) return H.say(`Nobody knows where ${the(item.name)} is on this date.`);
      if (U.fly.look) U.fly.look(item);
      else {
        U.cam.q.copy(U.facing(U.rel(pl)));
        U.wake();
      }
    },
    /** The same list as in the rest of Astro. */
    saved: () => pref('astro.saved', []),
    kept: item => H.saved().some(id => id === item.id || id === H.astroId(item)),
    keep(item) {
      const l = H.saved(),
        a = H.astroId(item),
        rest = l.filter(id => id !== item.id && id !== a);
      put('astro.saved', rest.length < l.length ? rest : [...l, a || item.id]);
      named(item);
    },
    visited: () => pref('universe.visited', []),
    /** Names of what was saved or visited, for when its catalogue is not loaded. */
    nameOf: id => H.resolve(id)?.name || pref('universe.called', {})[id] || O.nameOf(id),
    /** Closes the panel behind the buttons. Gives false when none was open. back: the keyboard returns to its button. */
    shut: back => side.shut(back),
    /** The same, but only where it would lie over the picture. */
    away: () => side.away(),
    open: id => side.open(id),
    /** The panel Places: with the list of one kind, or from its beginning. */
    list(id) {
      side.open('places');
      const part = side.part('places');
      id ? part.open(id, U.items.kinds().find(k => k.id === id)?.name) : part.kinds();
    },
    help: () => intro.toggle(),
    /** Something in the frame changed its size or place. */
    changed: () => (boxes = null),
  };
  function named(item) {
    const all = pref('universe.called', {}),
      need = new Set([...H.saved(), ...H.visited()]);
    all[H.astroId(item) || item.id] = all[item.id] = item.name;
    put('universe.called', Object.fromEntries(Object.entries(all).filter(([id]) => need.has(id))));
  }
  function visit(item) {
    put('universe.visited', [item.id, ...H.visited().filter(x => x !== item.id)].slice(0, 40));
    named(item);
  }
  let index = null,
    indexAt = -1e9;
  function byName(id) {
    if (!id) return null;
    if (performance.now() - indexAt > 2000) {
      index = new Map();
      for (const x of U.items.all()) for (const n of [x.name, ...(x.also || [])]) index.has(fold(n)) || index.set(fold(n), x);
      indexAt = performance.now();
    }
    return index.get(fold(id)) || null;
  }

  /* ---- the pieces ---- */
  const names = makeLabels(U, { blocks, calm: H.calm }),
    find = makeFind(U, H),
    facts = makeFacts(U, H),
    tours = makeTours(U, H),
    intro = makeIntro(U, H),
    line = makeLine(U, H),
    coming = makeComing(U, H),
    stick = makeStick(U, H),
    full = makeFull(U, H, el),
    side = makeSide(U, H, {
      places: { name: 'Places', build: (body, panel) => lists(U, H, body, panel) },
      tours: { name: 'Tours', build: tours.build },
      layers: { name: 'Layers', title: 'What is shown', build: body => (H.layers = layers(U, H, body)) },
      // on a phone the bar below the picture would be outside of the screen
      ...(time && { time: { name: 'Time', cls: 'uround', build: body => ({ opened: () => time(body) }) } }),
    }),
    rounds = makeRounds(U, H, side.buttons(['time'])[0]),
    beforeB = btn('Back', () => H.before(), 'sm ubtn wideonly', { title: 'Back to where you were (B)', disabled: true }),
    top = h(
      'div',
      { class: 'utop bar' },
      find.el,
      h(
        'div',
        { class: 'ubuttons', role: 'group', 'aria-label': 'Universe' },
        beforeB,
        side.buttons(['places', 'tours', 'layers']),
        btn('Surprise me', () => tours.surprise(), 'sm ubtn wideonly'),
        btn('?', () => intro.toggle(), 'sm ubtn wideonly', { 'aria-label': 'How to fly', title: 'How to fly' }),
        full.button,
      ),
    );
  H.names = names;
  U.named = names.shown; // for the tests
  H.facts = facts;
  root.append(top, coming.el, ...side.els, facts.el, line.el, stick.el, rounds.el, tours.el, intro.el, live);
  el.append(names.el, root);
  Object.entries({ tabindex: 0, role: 'application', 'aria-label': KEYS }).forEach(([k, v]) => U.canvas.setAttribute(k, v));

  /** A phone's sheet covers the lower part of the picture, so the picture moves up, and what one looks at stays in the middle of the rest. */
  let up = 0;
  el.style.removeProperty('--lift');
  function lift() {
    const sheet = !root.matches('.asleep') && [...root.querySelectorAll('.usheet')].find(x => x.offsetWidth),
      wide = sheet && sheet.offsetWidth > el.clientWidth * 0.95,
      // the buttons take some space above
      by = wide ? Math.max(0, Math.round((Math.min(sheet.offsetHeight, el.clientHeight * 0.56) - top.offsetHeight - 8) / 2)) : 0;
    if (by === up) return;
    up = by;
    el.style.setProperty('--lift', `${-by}px`);
    boxes = null;
  }
  const sized = new ResizeObserver(lift);
  root.querySelectorAll('.usheet').forEach(x => sized.observe(x));
  /** The boxes of the panels, measured now and then: names keep out of them. */
  function blocks() {
    const now = performance.now();
    if (!boxes || now - boxesAt > 900) {
      boxesAt = now;
      const o = el.getBoundingClientRect();
      // also while the frame is out of sight, or names would jump away each time the mouse moves
      boxes = [...root.querySelectorAll('.bar > *, .ug, .uwhen')]
        .filter(x => x.offsetWidth)
        .map(x => x.getBoundingClientRect())
        .map(r => [r.left - o.left, r.top - o.top + up, r.right - o.left, r.bottom - o.top + up])
        .filter(b => b[2] > b[0]);
      if (up) boxes.push([0, -20, o.width, up]); // this part of the picture is out of sight
    }
    return boxes.map(b => [...b]);
  }

  /* ---- stepping back ---- */
  const busy = () => {
    const a = document.activeElement;
    return (
      (root.contains(a) && (a.matches('input, select') || a.matches(':focus-visible'))) ||
      (matchMedia('(hover: hover)').matches && root.querySelector('.bar:hover, .ug:hover'))
    );
  };
  function awake() {
    used = performance.now();
    if (!root.classList.contains('quiet') && !root.classList.contains('asleep')) return;
    root.classList.remove('quiet', 'asleep');
    boxes = null;
    lift();
  }
  function rest() {
    const t = performance.now() - used;
    if (t < REST) return;
    // nor while the first card is read: it speaks of what is around it
    if (busy() || intro.now()) return void (used = performance.now());
    if (!root.classList.contains('quiet')) {
      root.classList.add('quiet');
      boxes = null;
    }
    // a sheet pulled up on a phone is being read; no mouse says so
    const read = root.querySelector(".usheet:not([hidden]):is([data-at='half'], [data-at='full']) .ugrip")?.offsetWidth,
      off = t > REST2 && !read;
    if (off === root.classList.contains('asleep')) return;
    root.classList.toggle('asleep', off);
    lift();
  }
  let mx = 0,
    my = 0;
  el.addEventListener(
    'pointermove',
    e => {
      if (e.pointerType === 'mouse' && Math.abs(e.clientX - mx) + Math.abs(e.clientY - my) > 3 && !U.fly.locked) awake();
      mx = e.clientX;
      my = e.clientY;
    },
    { signal: U.life.signal },
  );
  root.addEventListener('pointerdown', awake);
  root.addEventListener('focusin', awake);
  root.addEventListener('input', awake);

  /* ---- choosing in the picture ---- */
  const spot = e => {
    const r = U.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  /** The thing under a point: its name first, then the thing itself. */
  function what([x, y], finger) {
    const tag = names.at(x, y, finger ? 12 : 4);
    if (tag && tag.off < 1) return tag;
    const F = U.h / 2 / Math.tan((U.cam.fov * Math.PI) / 360),
      item = under(U, names.ray(x, y), (finger ? 26 : 13) / F, tag ? [tag.item] : []);
    return item ? { item } : tag;
  }
  let down = null,
    lastTap = null;
  U.canvas.addEventListener('pointerdown', e => {
    // two fingers are a pinch, not a press
    down =
      down || !e.isPrimary
        ? null
        : { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, quiet: root.classList.contains('quiet') };
    U.canvas.focus({ preventScroll: true });
    if (side.now() !== 'time') H.shut(); // the time goes on being set while one looks around
  });
  U.canvas.addEventListener('pointercancel', () => (down = null));
  U.canvas.addEventListener('pointerup', e => {
    const d = down;
    down = null;
    if (!d || e.pointerId !== d.id || e.button > 0) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || e.timeStamp - d.t > 450) return;
    const p = spot(e),
      finger = e.pointerType !== 'mouse',
      got = what(p, finger),
      twice = lastTap && e.timeStamp - lastTap.t < 380 && Math.hypot(p[0] - lastTap.p[0], p[1] - lastTap.p[1]) < 30;
    awake();
    if (twice) {
      const item = lastTap.item || got?.item;
      lastTap = null;
      if (item) H.go(item);
      else U.fly.nearer?.(...p);
      return;
    }
    lastTap = { t: e.timeStamp, p, item: got?.item };
    if (got?.arrow) return H.look(got.item);
    if (got) {
      if (got.item === U.chosen) facts.show();
      else U.choose(got.item);
    } else if (!(finger && d.quiet)) U.choose(null); // on a phone the first press brings the buttons back
  });
  let over = 0;
  U.canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons || e.timeStamp - over < 60) return;
    over = e.timeStamp;
    const t = names.at(...spot(e), 3);
    names.hover(t ? t.item.id : null);
    U.canvas.classList.toggle('over', !!t);
  });
  U.canvas.addEventListener('pointerleave', () => names.hover(null));

  /* ---- keys ---- */
  const asleep = () => !playing || document.querySelector('dialog[open]'),
    writing = e => e.target.closest?.('input, select, textarea, [contenteditable]'),
    plain = e => !e.ctrlKey && !e.metaKey && !e.altKey;
  // these mean something in the whole app too; here the Universe comes first
  addEventListener(
    'keydown',
    e => {
      if (asleep()) return;
      const k = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k',
        act = k || e.key === '/' ? () => find.focus() : e.key === '?' && (() => intro.toggle());
      if (!act || (!k && (writing(e) || !plain(e)))) return;
      e.preventDefault();
      awake();
      act();
    },
    { signal: U.life.signal, capture: true },
  );
  addEventListener(
    'keydown',
    e => {
      if (asleep() || e.defaultPrevented || writing(e) || !plain(e)) return;
      const mine = !e.target.closest || e.target === document.body || el.contains(e.target) || e.target.id === 'view';
      const act = {
        f: () => U.chosen && H.go(U.chosen),
        F: () => U.chosen && H.go(U.chosen),
        b: () => mine && H.before(),
        B: () => mine && H.before(),
        Backspace: () => mine && H.before(),
        Home: () => mine && H.go('earth'),
        Enter: () => e.target === U.canvas && U.chosen && H.go(U.chosen),
        Escape: () => mine && escape(),
      }[e.key];
      if (!act) return;
      if (e.key !== 'Enter') e.preventDefault();
      awake();
      act();
    },
    { signal: U.life.signal },
  );
  /** One thing at a time: what is open, then the facts, then the choice. */
  function escape() {
    if (intro.close(true) || H.shut(true)) return;
    if (tours.now()) return tours.end(true);
    if (facts.open()) return facts.shut(root.contains(document.activeElement));
    if (U.chosen) return U.choose(null);
    if (full.on()) full.set(false);
  }

  /* ---- telling ---- */
  U.on('choose', item => {
    awake();
    if (!item) return;
    const pl = item.at(U.days());
    H.tell([item.name, H.kindOf(item), pl && `${say(gap(U.cam.at, item, U.days()))} away`].filter(Boolean).join(', ') + '.');
  });
  U.on('arrive', item => {
    if (!item?.name) return;
    visit(item);
    H.tell(`Arrived at ${the(item.name)}.`);
  });

  let tick = 0;
  /** What changes with the flight and with the clock of Astro. */
  function now() {
    rounds.follow();
    if (beforeB.disabled === U.fly.canBack) beforeB.disabled = !U.fly.canBack;
  }
  // turned to a computer's width the panel for the time has no button any more: the bar below the picture is back
  matchMedia(COMPACT).addEventListener('change', e => !e.matches && side.now() === 'time' && H.shut(), {
    signal: U.life.signal,
  });
  full.flat.addEventListener('change', () => playing && full.turned(), { signal: U.life.signal });
  U.on('draw', f => {
    if (f.now - tick < 250) return;
    tick = f.now;
    rest();
    now();
    line.follow(f);
    facts.follow();
    tours.follow();
  });
  U.on('still', () => (rest(), now())); // no picture is drawn while time is stopped, but the buttons fade all the same
  if (!pref('universe.steady', true)) U.fly.level?.(false);
  return {
    H,
    play(yes) {
      playing = yes;
      awake();
      H.layers?.sound.pause(!yes);
      full.turned(yes);
      if (yes) return intro.first();
      if (side.now() === 'time') H.shut(); // its controls are needed elsewhere
      stick.stop();
      tours.rest();
      if (full.on()) full.set(false);
    },
  };
}
