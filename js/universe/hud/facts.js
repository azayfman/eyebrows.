// What is known about the chosen thing: beside the picture on a computer, a sheet from below on a phone.
import { btn, copy, facts, h, link, set, spinner, tabs } from '../../core/dom.js';
import { get as pref, put } from '../../core/store.js';
import { write } from '../../astro/address.js';
import { local, told } from '../../astro/lengths.js';
import * as O from '../../astro/objects.js';
import { pictures, skyPicture } from '../../astro/pictures.js';
import { LY, PC, parsecs, toEq } from '../space.js';
import { gap, say, solid } from './words.js';
import { makeSheet } from './sheet.js';
import { comparable, compare } from './compare.js';
import { famous, hasFamous } from './photos.js';

const DEG = 180 / Math.PI;
/** The address that opens the universe at something, at the moment that is shown when that is not now. S: the clock of Astro. */
export const address = (id, S) => location.origin + location.pathname + write(id, S && !S.live ? S.t : null);

/** Where something far away is in our sky, in the form that skyPicture() reads, or null when a photograph would show nothing. */
function inSky(item, d) {
  const pl = item.at(d);
  if (!pl) return null;
  const [x, y, z] = toEq(parsecs(pl)),
    far = Math.hypot(x, y, z),
    width = ((2 * (item.r || 0)) / PC / far) * DEG * 1.8;
  if (far * PC < LY || width > 12) return null;
  return {
    type: 'extra',
    x: [item.name, '', Math.atan2(y, x) * DEG, Math.asin(z / far) * DEG, Math.min(8, Math.max(solid(item) ? 0.4 : 0.12, width))],
  };
}

export function makeFacts(U, H) {
  const name = h('h2', { class: 'uname', tabindex: -1 }),
    line = h('p', { class: 'note uline' }),
    text = h('p', { class: 'utext' }),
    made = h('p', { class: 'fine umade' }),
    grid = h('div', { class: 'ufactlist' }),
    around = h('div', { class: 'uaround' }),
    links = h('p', { class: 'row ulinks' }),
    pane = h('div', { class: 'upane' }),
    more = h('div', { class: 'row uelse' }),
    act = h('div', { class: 'row uact' }),
    body = h('div', { class: 'ubody', tabindex: -1 }),
    // on a computer the panel folds to its title; the picture matters more where there is little room
    foldB = btn(
      '',
      () => (fold(!el.classList.contains('folded')), put('universe.folded', el.classList.contains('folded'))),
      'sm ghost ufold',
    ),
    shutB = btn('Close', () => shut(true), 'sm ghost', { 'aria-label': 'Close the facts' }),
    el = h('section', { class: 'ufacts ug usheet', 'aria-label': 'What is chosen', hidden: true }, [
      h('header', h('div', { class: 'uwide' }, name, line), foldB, shutB),
      act,
      body,
    ]),
    sheet = makeSheet(U, el, { onshut: () => shut(), start: 'peek' });
  let item = null,
    turn = 0,
    rows = '',
    sub = 'facts',
    old = -1,
    orbitB,
    saveB;

  function fold(yes) {
    el.classList.toggle('folded', yes);
    foldB.textContent = yes ? 'Show' : 'Hide'; // as on every other panel
    foldB.setAttribute('aria-expanded', !yes);
    foldB.setAttribute('aria-label', yes ? 'Show the facts' : 'Hide the facts');
    H.changed();
  }
  fold(pref('universe.folded', innerWidth < 1150 || innerHeight < 720));
  const still = () => item === U.chosen && el.isConnected;
  function shut(back) {
    el.hidden = true;
    H.changed();
    if (back) U.canvas.focus({ preventScroll: true });
  }
  /** what: 'peek' or 'half', how far a phone's sheet comes up. */
  function show(what) {
    if (!item) return;
    el.hidden = false;
    sheet.to(what || 'peek');
    H.changed();
  }
  const press = (name, f, cls = '', a = {}) =>
    btn(name, () => Promise.resolve(f()).catch(e => (console.error(e), H.say('That did not work.'))), 'sm ' + cls, a);
  function build() {
    const mine = ++turn,
      aid = H.astroId(item),
      d = U.days();
    rows = '';
    old = -1;
    sub = 'facts';
    set(name, item.name);
    set(text, local(item.text));
    text.hidden = !item.text;
    set(made, local(item.made));
    made.hidden = !item.made;
    set(grid);
    orbitB =
      U.fly.orbit &&
      press('Orbit', () => {
        U.fly.orbit(!U.fly.orbiting);
        follow();
      });
    saveB = press('Save', () => {
      H.keep(item);
      follow();
    });
    set(
      act,
      press('Fly there', () => H.go(item), 'hot'),
      press('Look at', () => H.look(item)),
      orbitB,
      saveB,
    );
    set(
      links,
      [item.links || []].flat(1).map(l => Array.isArray(l) && link(l[0], l[1])),
    );
    links.hidden = !links.childElementCount;
    const known = aid && O.find(aid),
      up = known && O.seen(aid, d),
      sky = !known && inSky(item, d),
      inSolar = known && ['sun', 'moon', 'planet', 'sat', 'craft', 'rock', 'comet'].includes(known.type);
    set(
      more,
      press('Copy link', () => copy(address(item.id, U.S))),
      H.back && inSolar && press('Show in the solar system', () => H.back(aid, 'solar')),
      H.back && up && press('Show in the night sky', () => H.back(aid, 'sky')),
    );
    near();
    const open = t => {
      sub = t;
      body.scrollTop = 0;
      if (t === 'facts') return void set(pane, text, grid, made, around, links, more);
      if (t === 'size') return void set(pane, compare(item));
      const best = famous(item);
      if (known) {
        const box = h('div');
        set(pane, best, box);
        pictures(box, aid, () => still() && turn === mine && sub === 'pics');
      } else
        set(
          pane,
          best,
          sky && skyPicture(sky, { alt: `${item.name}, photographed from the ground` }),
          sky &&
            h(
              'p',
              { class: 'fine' },
              solid(item) ? 'The star is in the middle. ' : '',
              'Photographed from the ground: Digitized Sky Survey, served by CDS Strasbourg.',
            ),
        );
    };
    const views = [
      ['facts', 'Facts'],
      (known || sky || hasFamous(item)) && ['pics', 'Photos'],
      comparable(item) && ['size', 'Compare'],
    ].filter(Boolean);
    set(body, views.length > 1 && tabs(views, sub, open, { of: pane, 'aria-label': 'About ' + item.name }), pane);
    open('facts');
    follow();
    fill();
  }
  /** What it goes round, and what goes round it. */
  function near() {
    const up = item.parent && U.items.find(item.parent),
      kids = [];
    for (const x of U.items.all()) if (x.parent === item.id && x !== item) kids.push(x);
    kids.sort((a, b) => (b.rank || 0) - (a.rank || 0));
    const chip = x => btn(x.name, () => H.choose(x), 'sm', { 'data-id': x.id });
    let n = 8;
    const list = h('div', { class: 'row' }),
      draw = () =>
        set(
          list,
          kids.slice(0, n).map(chip),
          kids.length > n && btn(`${kids.length - n} more`, () => ((n += 40), draw()), 'sm ghost'),
        );
    draw();
    set(
      around,
      up && [h('h3', 'Belongs to'), h('div', { class: 'row' }, chip(up))],
      kids.length > 0 && [h('h3', solid(item) ? 'Around it' : 'In it'), list],
    );
  }
  /** Facts may take a moment, and change with the time. What stays the same is not touched, so that it can be read and copied. */
  async function fill() {
    const mine = turn,
      d = U.days();
    old = U.S.t;
    let f = item.facts;
    try {
      if (typeof f === 'function') f = f(d);
      if (f?.then) {
        if (!rows) set(grid, spinner('Looking it up…'));
        f = await f;
      }
    } catch (e) {
      console.error('universe facts ' + item.id, e);
      f = null;
    }
    if (mine !== turn) return;
    f = told((f || []).filter(r => r && r[1] != null && r[1] !== ''));
    const key = JSON.stringify(f.map(r => [r[0], r[1].textContent ?? r[1]]));
    if (key === rows) return;
    const first = !rows;
    rows = key;
    const dds = grid.querySelectorAll('dd'),
      same = !first && dds.length === f.length && [...grid.querySelectorAll('dt')].every((x, i) => x.textContent === f[i][0]);
    if (same) f.forEach((r, i) => dds[i].textContent !== String(r[1].textContent ?? r[1]) && set(dds[i], r[1]));
    else set(grid, facts(f));
  }
  /** Everything that follows the flight: the distance, and which buttons are on. */
  function follow() {
    if (!item || el.hidden) return;
    const pl = item.at(U.days()),
      km = pl && gap(U.cam.at, item, U.days()),
      t = [H.kindOf(item), pl ? `${say(km)} away` : 'nobody knows where it is on this date'].filter(Boolean).join(', ');
    if (line.textContent !== t) line.textContent = t;
    orbitB?.setAttribute('aria-pressed', !!U.fly.orbiting);
    const kept = H.kept(item);
    if (saveB.textContent !== (kept ? 'Saved' : 'Save')) saveB.textContent = kept ? 'Saved' : 'Save';
    saveB.setAttribute('aria-pressed', kept);
    if (Math.abs(U.S.t - old) > 900) fill();
  }
  // kilometres or miles: chosen in Settings while this stands there
  addEventListener(
    'hb:units',
    () => {
      if (!item) return;
      set(text, local(item.text));
      set(made, local(item.made));
      fill();
      follow();
      U.wake();
    },
    { signal: U.life.signal },
  );
  U.on('choose', x => {
    item = x;
    turn++;
    if (!x) return shut();
    build();
    if (!H.touring) show();
    follow();
  });
  return {
    el,
    follow,
    show,
    shut,
    open: () => !el.hidden,
    sheet,
  };
}
