// The panel "Selected": the card of the thing or place that was chosen last, and what one can do with it.
import { h, set, panel, btn, facts, link, copy, toast, ago, compact, spinner, steady } from '../core/dom.js';
import { frugal } from '../core/saver.js';
import { geoLink } from '../core/coords.js';
import { STREET } from '../core/geo.js';
import { goHere } from '../core/here.js';
import { lineChart } from '../core/charts.js';
import { keep, keepBtn } from '../core/keep.js';
import { camera } from '../cams/camera.js';
import { LAYERS, nearness } from './layers.js';
import { hasDate, nearHere, photoWords, weatherOf } from './spot.js';
import { tracer } from './trace.js';

/** Where a thing of a layer is. Areas and lines have no such place. */
export const spotOf = (d, i) => (d.spot ? d.spot(i) : d.lon && [d.lon[i], d.lat[i]]);

/** S: the map view; what is chosen stands in S.sel, S.at and S.from. P: its parts, see map.js. */
export function cardOf(S, P) {
  const { map, el } = S,
    { D, ready, shown } = P,
    trace = tracer(D);
  const selB = h('div'),
    selP = panel('Selected', selB, {
      actions: btn('Close', () => select(null), 'sm ghost', {
        title: 'Closes this and lets go of what was chosen. Escape does the same.',
      }),
      hide: false,
    });
  steady(selP.body); // the weather and what is near arrive above the buttons
  /* Moves until all of it is in view, or as much as one side of the Earth shows. */
  function whole(l) {
    const rest = P.travel.fitAll(l);
    if (rest.length)
      toast('The rest of it lies on the other side of the Earth.', null, { t: 'Show that part', run: () => whole(rest) });
  }
  /** Where the chosen thing is, as { lat, lon, name, own }. */
  const spotNow = name => {
      const [lon, lat] = S.sel.pos || S.at;
      return { lat, lon, name, own: S.sel.mine };
    },
    /* Where the reader is never stands in an address. Then the other part begins with the shared place or offers it. */
    lead = (p, hash, whole) => {
      goHere(p, 'map');
      location.hash = p.own ? hash : whole;
    },
    onward = (label, hash) =>
      btn(
        label,
        () => {
          const p = spotNow(S.sel.here || S.sel.placeName);
          lead(p, hash, `${hash}/${p.lat.toFixed(4)},${p.lon.toFixed(4)},${encodeURIComponent(p.name)}`);
        },
        'sm',
      ),
    geoint = (name, label = 'Open in Geolocation', older) =>
      btn(
        label,
        () => lead(spotNow(name), '#/investigate/geoint', geoLink({ ...spotNow(name), older, near: S.sel.zoomTo })),
        'sm',
        {
          title: older
            ? 'How this place looked in earlier years'
            : 'Older satellite pictures, Sun and shadow, and what is near it',
        },
      );
  /* A layer with things near the chosen place, pressed in the list of what is near. Crimes have a section of their own. */
  async function putOn(r, place) {
    if (/^crime/.test(r.id))
      return lead(
        place,
        '#/map/crime',
        `#/map/crime/${place.lat.toFixed(4)},${place.lon.toFixed(4)},${encodeURIComponent(place.name)}`,
      );
    if (S.on.has(r.id)) return P.load.turn(r.id, false);
    // so far out that the nearest ones are on the screen
    const k = Math.max(1, (r.near.slice(0, 3).at(-1)?.k || 0) * 1.25),
      up = k / 110.57,
      side = up / Math.max(0.1, Math.cos((place.lat * Math.PI) / 180)),
      b = map.getBounds(),
      far = r.near[0] && !(b.contains([place.lon - side, place.lat - up]) && b.contains([place.lon + side, place.lat + up]));
    if (far) P.travel.fit([place.lon - side, place.lat - up, place.lon + side, place.lat + up]);
    await S.show(r.id);
  }
  /* The photo under a chosen place: when it was taken. Another one is shown from another height, so it is asked for again then. */
  async function photoDate(d = S.sel) {
    const z = map.getZoom(),
      step = Math.round(z);
    if (!d?.photo || d !== S.sel || !S.at || d.photo.step === step) return;
    const near = hasDate(z) && S.looks.sat;
    d.photo = { ...d.photo, step, words: near ? d.photo.words || 'Asking when it was taken…' : '' };
    select(d, S.at, { quiet: true });
    if (!near) return;
    const words = await photoWords(S.at[1], S.at[0], z).catch(() => 'When it was taken could not be asked');
    if (S.sel !== d || d.photo.step !== step) return;
    d.photo = { ...d.photo, words };
    select(d, S.at, { quiet: true });
  }
  /* Weather, clock and the date of the photo for a place whose card is open. Where the reader is goes to these sources only when a
     button is pressed for it. */
  async function enrich(d, lat, lon) {
    const again = () => S.sel === d && select(d, S.at, { quiet: true }),
      ask = async () => {
        d.extra = spinner('Looking up the weather…');
        d.photo = {};
        again();
        await new Promise(r => setTimeout(r, 400)); // who only came past it, or pressed twice to get closer, does not ask for it
        if (S.sel !== d) return;
        photoDate(d);
        d.facts.push(...(await weatherOf(lat, lon)));
        d.extra = null;
        again();
      };
    if (!d.mine) return ask();
    d.extra = btn('Weather and date of the photo', ask, 'sm', { title: 'Asks Open-Meteo and Esri about this place' });
    again();
  }
  let stopPicture,
    turns = 0, // how often something was chosen or let go of
    parts, // the pieces of the panel that change while an item stays selected
    around; // the list of what is near a place
  /**
   * Shows one item. at: [lon, lat]. quiet: the same item with newer facts, so nothing opens, scrolls or loses the keyboard.
   * from: { layer, key } so that a moving thing can be found again. spot: everything at the same place, to pick from.
   */
  function select(d, at, { quiet, from, spot } = {}) {
    const again = quiet || (d && d.title === S.sel?.title && String(at) === String(S.at)); // the same one, written anew
    S.sel = d;
    S.at = at;
    ready.then(() => S.sel === d && (trace.pin(at), trace.flight(d, at)));
    if (d && quiet && parts) return parts.fill(d);
    turns++;
    stopPicture?.();
    around?.stop();
    stopPicture = parts = around = null;
    S.from = from;
    P.bar.soon();
    ready.then(() => S.sel === d && trace.trail(typeof d?.track === 'function' ? d.track() : d?.track));
    ready.then(() => S.sel === d && (trace.reach(at, d?.reach), trace.light(d?.lit)));
    selP.hidden = !d;
    el.classList.toggle('chosen', !!d);
    if (!d) {
      set(selB);
      if (el.dataset.sheet === 'item') P.sheets.sheet('');
      return;
    }
    const title = h('h3', { class: 'seltitle' }),
      sub = h('p', { class: 'note' }),
      list = h('div'),
      extra = h('div');
    parts = {
      fill(x) {
        const p = x.pos || S.at;
        title.textContent = x.title;
        sub.textContent = x.sub || '';
        set(
          list,
          facts([
            ...(x.facts || []),
            x.photo?.words && ['Satellite photo', x.photo.words],
            ['Source', x.source || x.layer],
            p && ['Position', p[1].toFixed(5) + ', ' + p[0].toFixed(5)],
          ]),
        );
        set(extra, x.extra);
      },
    };
    parts.fill(d);
    // what came from a copy may be a few days old: the rest arrives when its source answers
    d.newest?.().then(
      x => S.sel === d && select({ ...d, ...x, newest: null }, S.at, { quiet: true }),
      () => {},
    );
    const isPlace = at && d.placeName && d.here !== false; // the middle of a country or a sea is no place one looks at
    const picture = d.own ? d.own() : (d.img || d.video || d.yt) && camera(d);
    stopPicture = picture?.stop;
    if (!frugal()) picture?.peek?.(); // a camera that only sends video shows a picture out of it
    set(
      selB,
      title,
      sub,
      // it came from another part: the way back stands where it is seen first
      d.back &&
        h(
          'div',
          { class: 'row', style: { margin: '8px 0' } },
          btn(d.back[0], () => (location.hash = d.back[1]), 'sm'),
        ),
      d.others?.length > 0 && namesakes(d),
      // what is around it comes first: who asks for a place wants to know that, and the rest of the card is long
      (around =
        (isPlace &&
          nearHere(spotNow(d.here || d.placeName), {
            auto: d.look,
            show: r => putOn(r, spotNow(S.sel.here || S.sel.placeName)),
            isOn: id => S.on.has(id),
          })) ||
        null)?.el,
      picture,
      d.embed &&
        h('iframe', {
          src: d.embed,
          title: d.title,
          allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
          allowfullscreen: true,
          class: 'selvideo',
          referrerpolicy: 'strict-origin-when-cross-origin', // YouTube refuses pages that do not say who they are
        }),
      list,
      d.spark &&
        lineChart({ series: [{ name: 'Ships a day', color: 'var(--c1)', points: d.spark }], height: 120, label: 'Ships a day' }),
      d.text && h('p', { class: 'note', style: { whiteSpace: 'pre-line', margin: '6px 0' } }, d.text),
      extra,
      h(
        'div',
        { class: 'row', style: { marginTop: '9px' } },
        // down to the street only where there is something at an address. Of a country or a storm two steps nearer say more
        at &&
          btn(
            'Go closer',
            () => P.travel.leave(() => P.travel.fly(S.at, Math.min(19, Math.max(map.getZoom() + 2, d.zoomTo ?? STREET)))),
            'sm',
          ),
        d.board && btn(d.board[2] || 'Show readings', () => S.openBoard(d.board[0], d.board[1]), 'sm'),
        // what is from the open case is there already
        d.inCase
          ? btn('Show on the graph', () => onGraph(d.inCase), 'sm')
          : [
              keepBtn(parcel),
              btn('Save and open the graph', investigate, 'sm', { title: 'Adds it to the open investigation and goes there' }),
            ],
        btn('What you saved', async () => (await import('../inv/savedlist.js')).showSaved(), 'sm ghost', {
          title: 'The list of all you saved from the map and other parts, with your notes',
        }),
        d.lit?.length > 0 &&
          btn('See all of it', () => P.travel.leave(() => whole(d.lit.flat().map(([lon, lat]) => ({ lat, lon })))), 'sm'),
        at &&
          btn(
            'Copy position',
            () => {
              const [x, y] = S.sel.pos || S.at;
              copy(y.toFixed(6) + ', ' + x.toFixed(6));
            },
            'sm',
          ),
        // on a phone this card covers the button on the map that does the same
        at &&
          !d.inCase &&
          S.module !== 'crime' &&
          btn('Link to this', P.showViews, 'sm', {
            title: 'An address that opens the map here with this chosen, and your saved views',
          }),
        at && !isPlace && geoint(d.title),
      ),
      // for a place: straight on to what the other parts of the app know about it
      isPlace &&
        h(
          'div',
          { class: 'row', style: { marginTop: '9px' }, role: 'group', 'aria-label': 'More about this place' },
          h('span', { class: 'fine' }, 'More about this place:'),
          onward('Crimes', '#/map/crime'),
          onward('Cameras', '#/cameras'),
          onward('Night sky', '#/astro/sky'),
          geoint(d.placeName),
          geoint(d.placeName, 'Older photos', true),
        ),
      d.links?.length &&
        h(
          'div',
          { class: 'col', style: { marginTop: '9px', gap: '3px' } },
          d.links.map(l => l[1] && link(l[0], l[1])),
        ),
      d.members && parted(d.members),
      others(spot, from, d.members),
    );
    if (!again) selP.body.scrollTop = P.right.scrollTop = 0; // the next thing begins at its name, however far the last one was read
    if (!compact()) return;
    if (el.dataset.sheet !== 'details') P.sheets.sheet('item');
    // the card lies over the lower part of the map, so the map moves until the spot is in the middle of what is left
    if (at && !P.travel.going())
      ready.then(
        () => S.sel === d && !P.travel.going() && map.easeTo({ center: at, padding: P.travel.padding(), duration: 350 }),
      );
  }
  /* After a search the reader may have meant another place of this name. Two stand there at once, so that a phone keeps its room. */
  function namesakes(d) {
    const line = all =>
      set(
        el,
        h('span', { class: 'note' }, 'Meant another one?'),
        (all ? d.others : d.others.slice(0, 2)).map(o =>
          btn(
            o.name === d.title && o.sub ? o.sub : [o.name, o.sub].filter(Boolean).join(', '),
            () => S.go({ ...o, others: [{ ...d.place, others: null }, ...d.others.filter(x => x !== o)] }),
            'sm',
          ),
        ),
        !all && d.others.length > 2 && btn(`${d.others.length - 2} more`, () => line(true), 'ghost sm'),
      );
    const el = h('div', { class: 'row namesakes', role: 'group', 'aria-label': 'Other places of this name' });
    line(d.others.length < 4);
    return el;
  }
  /* What belongs to the chosen thing, such as the cables of a landing point. A press goes there. */
  function parted({ title, l }) {
    const few = 8,
      list = h('ul', { class: 'list' }),
      draw = n =>
        set(
          list,
          l
            .slice(0, n)
            .map(x =>
              h(
                'li',
                h(
                  'button',
                  { type: 'button', class: 'item', onclick: () => select(...x.open()) },
                  h('span', { class: 't' }, x.title),
                  x.sub && h('span', { class: 's' }, x.sub),
                ),
              ),
            ),
          l.length > n &&
            h(
              'li',
              btn(`Show all ${l.length}`, () => draw(l.length), 'sm ghost'),
            ),
        );
    draw(l.length > few + 2 ? few : l.length);
    return h('div', { class: 'atspot' }, h('h3', title), list);
  }
  /* Things on top of each other can only be clicked one at a time, so the rest are listed, without those that are listed already. */
  function others(spot, from, members) {
    const listed = new Set(members?.l.map(x => x.title)),
      rest = (spot || [])
        .filter(o => !(o.id === from?.layer && o.i === from.i))
        .map(o => ({ o, x: o.d.get(o.i) }))
        .filter(({ x }) => !listed.has(x.title));
    if (!rest.length) return null;
    return h(
      'div',
      { class: 'atspot' },
      h('h3', `${rest.length} more at this spot`),
      h(
        'ul',
        { class: 'list' },
        rest.map(({ o, x }) =>
          h(
            'li',
            h(
              'button',
              { type: 'button', class: 'item', onclick: () => choose(o, S.at, spot) },
              h('span', { class: 't' }, x.title),
              h('span', { class: 's' }, x.brief || [LAYERS[o.id].name, x.kind !== x.title && x.kind].filter(Boolean).join(', ')),
            ),
          ),
        ),
      ),
    );
  }
  const described = (id, d, i) => {
    const x = d.get(i);
    return {
      ...x,
      // for a case: who published it, and when a moving thing was there. A layer of many publishers names them all: then it is the one
      // who runs this very thing
      by:
        x.source ||
        (x.run && d.source?.includes(x.run) ? x.run : d.mode === 'yours' ? '' : d.source) ||
        x.layer ||
        LAYERS[id].name,
      home: d.url,
      moves: d.moves,
      moment: x.seen || (d.moves && ((d.mode === 'copy' && d.asOf) || d.updated)),
      zoomTo: nearness(id, d, i, x),
      layer: x.layer || `${d.source || LAYERS[id].name}${d.updated && d.mode === 'copy' ? ', copy from ' + ago(d.updated) : ''}`,
    };
  };
  /* Everything the publisher put at the same point is added to what was found under the pointer. */
  const atSpot = ({ id, d, i }, spot = []) => {
    const more = d.same?.(i).filter(k => !spot.some(o => o.id === id && o.i === k)) || [];
    return [...spot, ...more.map(i => ({ id, d, i }))];
  };
  const choose = (o, at = spotOf(o.d, o.i), spot) => {
    const { id, d, i } = o;
    select(described(id, d, i), at, { from: { layer: id, i, key: d.id?.(i) }, spot: atSpot(o, spot) });
  };
  /* After a refresh: a satellite, ship or aircraft that is selected moves on, and the panel with it. */
  function follow(id) {
    const f = S.from,
      d = shown(id);
    if (!S.sel || f?.layer !== id || f.key == null || !d?.moves) return;
    for (let i = 0; i < d.n; i++) if (d.id(i) === f.key) return select(described(id, d, i), spotOf(d, i), { quiet: true });
    select({ ...S.sel, sub: 'Not in the newest data. This is where it was last.' }, S.at, { quiet: true });
  }
  const parcel = async () => (await import('./send.js')).forCase(S.sel, S.at);
  async function investigate() {
    if (await keep(parcel)) location.hash = '#/investigate/graph';
  }
  async function onGraph(id) {
    (await import('../inv/model.js')).pick([id]);
    location.hash = '#/investigate/graph';
  }
  /* After aircraft flew on: the chosen one takes its ring and its way along. */
  function passed(id, d) {
    const f = S.from,
      i = S.sel && f?.layer === id ? d.lat.findIndex((_, i) => d.id(i) === f.key) : -1;
    if (i < 0 || !d.course[i]) return;
    trace.pin((S.at = spotOf(d, i)));
    trace.flight(S.sel, S.at);
  }
  /* The same thing with new words, such as in other units. */
  function again() {
    const { layer, i } = S.from || {},
      d = layer && shown(layer);
    if (S.sel && d && i < d.n) select(described(layer, d, i), S.at, { quiet: true });
  }
  return {
    panel: selP,
    select,
    choose,
    follow,
    passed,
    again,
    enrich,
    photoDate,
    /** The list of what is near the chosen place, while there is one. */
    around: () => around,
    /** How often something was chosen or let go of so far. */
    turns: () => turns,
  };
}
