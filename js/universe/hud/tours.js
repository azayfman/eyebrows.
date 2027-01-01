// Guided trips. Each stop is flown to, then read, then left again after a while. Whoever takes over the controls pauses the trip.
import { btn, h, plural, set, spinner } from '../../core/dom.js';
import { local } from '../../astro/lengths.js';
import { STOPS, MORE } from './stops.js';
import { solid } from './words.js';

export function makeTours(U, H) {
  const name = h('p', { class: 'fine utourname' }),
    title = h('h2', { class: 'uname' }),
    text = h('p', { class: 'utext' }),
    wait = h('div', { role: 'status' }),
    fill = h('i'),
    pauseB = btn('Pause', () => (t.paused ? go(t.i) : pause()), 'sm'),
    backB = btn('Back', () => step(-1), 'sm'),
    nextB = btn('Next', () => step(1), 'sm hot'),
    el = h(
      'section',
      { class: 'utour ug', 'aria-label': 'Tour', hidden: true },
      h('div', { class: 'ulong', 'aria-hidden': 'true' }, fill),
      h(
        'div',
        { class: 'row nowrap' },
        h('div', { class: 'uwide' }, name, title),
        btn('Close', () => end(true), 'sm ghost', { 'aria-label': 'Close the tour' }),
      ),
      text,
      wait,
      h('div', { class: 'row' }, backB, pauseB, nextB),
    );
  let t = null, // the tour under way: { tour, i, paused, over, token }
    timer = 0,
    clock = null; // the time as it was before a stop that is in the past
  /** Sets the clock to the moment of a stop, or back. */
  function moment(on) {
    const { S } = U;
    if (on) {
      clock ??= { t: S.t, live: S.live, play: S.play, rate: S.rate };
      Object.assign(S, { t: Date.parse(on), live: false, play: true, rate: 1 });
    } else if (clock) {
      Object.assign(S, clock, clock.live && { t: Date.now() });
      clock = null;
    }
  }

  /** The first of several ids or names that exists. Waits while catalogues are still on their way. */
  async function seek(ids, alive) {
    const all = [ids].flat();
    for (;;) {
      for (const id of all) {
        const x = H.resolve(id);
        if (x) return x;
      }
      for (const id of all) {
        const l = await U.items.search(id, 5).catch(() => []),
          same = l.find(x => [x.name, ...(x.also || [])].some(n => n.toLowerCase() === id.toLowerCase()));
        if (same) return same;
      }
      if (!H.loading() || !alive()) return null;
      set(wait, spinner('This part is still loading…'));
      await new Promise(r => {
        const off = ['layer', 'more', 'complete'].map(e =>
          U.on(e, () => {
            off.forEach(f => f());
            r();
          }),
        );
      });
    }
  }
  function start(tour) {
    H.shut();
    // someone who wants less motion decides when it goes on
    t = { tour, i: 0, paused: H.calm() };
    H.touring = true;
    el.hidden = false;
    H.facts.shut();
    H.changed();
    go(0);
    nextB.focus({ preventScroll: true });
  }
  async function go(i, dir = 1) {
    const { tour } = t,
      stop = tour.stops[i],
      token = (t.token = Symbol()),
      alive = () => t?.token === token;
    clearTimeout(timer);
    fill.style.cssText = '';
    if (!stop) return finish();
    t.paused = H.calm();
    t.over = t.reading = false;
    t.i = i;
    show();
    set(name, `${tour.name}, ${i + 1} of ${tour.stops.length}`);
    const item = await seek(stop[0], alive);
    if (!alive()) return;
    set(wait);
    moment(stop[2]?.on);
    if (!item?.at(U.days())) return go(i + dir < 0 ? 1 : i + dir, i + dir < 0 ? 1 : dir); // not in the catalogues: on to the next one
    const mate = stop[2]?.with && H.resolve(stop[2].with);
    H.names.compare(mate && solid(mate) ? mate : null);
    set(title, item.name);
    set(text, local(stop[1]));
    H.tell(`${item.name}. ${local(stop[1])}`);
    const there = await H.go(item);
    if (!alive()) return;
    if (!there) return pause(true);
    if (H.calm()) return;
    U.fly.orbit?.(true);
    if (t.paused) return;
    const ms = Math.max(8000, 4000 + stop[1].split(' ').length * 330);
    fill.style.cssText = `transition: transform ${ms}ms linear; transform: scaleX(1)`;
    t.reading = true;
    timer = setTimeout(() => alive() && !t.paused && go(t.i + 1), ms);
  }
  addEventListener('hb:units', () => t && !t.over && text.textContent && set(text, local(t.tour.stops[t.i][1])), {
    signal: U.life.signal,
  });
  /** Whoever starts to fly during a stop wants to look around, so nothing carries them away. */
  function follow() {
    if (t?.reading && !t.paused && U.fly.orbiting === false) pause(true);
  }
  function show() {
    pauseB.hidden = !!t.over || H.calm(); // with less motion it only goes on when asked
    pauseB.textContent = t.paused ? 'Go on' : 'Pause';
    backB.disabled = t.i === 0 && !t.over;
    backB.textContent = t.over ? 'Once more' : 'Back';
    nextB.textContent = t.over ? 'Done' : t.i === t.tour.stops.length - 1 ? 'Finish' : 'Next';
  }
  function step(by) {
    if (t.over) return by > 0 ? end(true) : go(0);
    go(Math.max(0, t.i + by), by);
  }
  /** taken: the person has begun to fly. */
  function pause(taken) {
    t.paused = true;
    clearTimeout(timer);
    fill.style.cssText = '';
    show();
    if (taken) set(wait, h('p', { class: 'fine' }, 'Paused while you look around.'));
  }
  function finish() {
    t.over = t.paused = true;
    moment();
    show();
    set(name, t.tour.name);
    set(title, 'That was the last stop');
    set(text, 'Everything you have seen can be found again with the search.');
    H.tell('That was the last stop of the tour.');
    H.names.compare(null);
  }
  function end(back) {
    if (!t) return;
    t = null;
    moment();
    clearTimeout(timer);
    U.fly.orbit?.(false);
    H.touring = false;
    H.names.compare(null);
    el.hidden = true;
    H.changed();
    if (back) U.canvas.focus({ preventScroll: true });
  }

  /* ---- somewhere else ---- */
  const been = [];
  async function surprise() {
    H.away();
    if (t) end();
    // nor a town: who wants a surprise here does not think of Springfield
    const kinds = U.items.kinds().filter(k => k.n && !['constellation', 'craft', 'home', 'land', 'town'].includes(k.id)),
      any = l => l[Math.floor(Math.random() * l.length)],
      known = [...STOPS.flatMap(t => t.stops.map(s => [s[0]].flat()[0])), ...MORE];
    for (let n = 0; n < 24; n++) {
      // half of the time something notable of any kind, so that rare kinds have their turn too
      const x =
        n > 12 || Math.random() < 0.5 || !kinds.length
          ? H.resolve(any(known))
          : any(await U.items.list(any(kinds).id, 0, 40).catch(() => []));
      if (!x || x === U.chosen || been.includes(x.id) || !x.at(U.days())) continue;
      been.push(x.id);
      if (been.length > 25) been.shift();
      return H.go(x);
    }
    return H.go('saturn');
  }

  /** The panel behind the button "Tours". */
  const build = body => {
    set(
      body,
      btn('Surprise me', surprise, 'hot usurprise'),
      h(
        'ul',
        { class: 'uplain' },
        STOPS.map(x =>
          h(
            'li',
            h(
              'button',
              { type: 'button', class: 'urow', 'data-tour': x.id, onclick: () => start(x) },
              h('span', { class: 't' }, x.name, h('small', x.text)),
              h('span', { class: 's' }, plural(x.stops.length, 'stop')),
            ),
          ),
        ),
      ),
    );
  };
  return { el, build, surprise, start, end, follow, rest: () => t && !t.paused && pause(), now: () => t };
}
