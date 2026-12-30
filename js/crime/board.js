// The board "Crimes and incidents near a place": type a place, and see what officials there have published around it.
import { h, set, btn, link, table, num, plural, toast, compact, COMPACT, whileShown } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { nearestCity } from '../core/geo.js';
import { placeBox } from '../core/placebox.js';
import { drawer } from '../map/draw.js';
import { GROUPS, LIVE } from './groups.js';
import { KIND, far, kindOf } from './layer.js';
import {
  RADII,
  SPANS,
  again,
  calls,
  halt,
  hoursOf,
  listen,
  nearest,
  now,
  reachOf,
  refresh,
  reports,
  resume,
  search,
  shown,
} from './search.js';
import { SOURCES } from './sources.js';
import { dated } from './time.js';

const EVERY = 12e4, // ms between looks at the live calls; the feeds themselves change every few minutes
  RING = 'crime-ring',
  live = p => p.s.kind === 'live',
  round = n => (n < 1 ? `${n * 1000} m` : `${n} km`),
  names = l => [...new Set(l.map(p => p.s.name))].join(', '),
  top = (l, f) => Math.max(...l.map(f)),
  are = n => `${num(n)} ${n === 1 ? 'is' : 'are'}`,
  spanName = () => SPANS.find(s => s[0] === now.days)[1],
  /* The clock of the reader, with seconds, so that one sees it move on. */
  clock = t => new Date(t).toLocaleTimeString('en-GB');

/* ---- the place in the address: #/map/crime/41.8781,-87.6298,Chicago ---- */
function inAddress() {
  const m = /^#\/map\/crime\/([^/]+)/.exec(location.hash);
  if (!m) return null;
  try {
    const [la, lo, ...name] = m[1].split(',');
    if (la === '' || lo === '' || !(Math.abs(+la) <= 90) || !(Math.abs(+lo) <= 180)) return null;
    return { lat: +la, lon: +lo, name: decodeURIComponent(name.join(',')).slice(0, 80) || 'the place in the address' };
  } catch {
    return null; // an address that cannot be read is no place
  }
}
const same = (a, b) => !!a && !!b && Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lon - b.lon) < 1e-4;

/* What belongs to the section and not to one board: the dots, the ring, and looking again at the live calls. Set up once a visit. */
const visits = new WeakSet();
function visit(ctx) {
  if (visits.has(ctx.signal)) return;
  visits.add(ctx.signal);
  const { S, map, signal } = ctx,
    end = whileShown(S.el, EVERY, refresh);
  // an address opened by hand while the section is already on screen
  addEventListener(
    'hashchange',
    () => {
      const p = inAddress();
      if (p && !same(p, now.at)) S.openBoard('near', p);
    },
    { signal },
  );
  signal.addEventListener('abort', () => {
    end();
    halt();
    if (map.getSource(RING)) drawer(map).drop(RING);
  });
}
/* Forgets the search, for when there is nothing to look for. */
function clear({ S, map }) {
  halt();
  Object.assign(now, { at: null, parts: [], busy: false });
  dots(S, ['crime', 'crimelive']);
  if (map.getSource(RING)) drawer(map).drop(RING);
}
/* Gives the map what the search holds now. on: also when the reader has hidden the layer. */
const dots = (S, which, on) => {
  for (const id of which) if (on || S.on.has(id)) S.redraw(id);
};
async function ring(ctx) {
  await ctx.S.ready;
  if (ctx.signal.aborted || !now.at) return;
  const { lat, lon } = now.at,
    line = Array.from({ length: 73 }, (_, i) => {
      const a = (i / 36) * Math.PI,
        d = now.km / 111.2;
      return [lon + (d * Math.sin(a)) / Math.cos((lat * Math.PI) / 180), lat + d * Math.cos(a)];
    });
  drawer(ctx.map).single(
    RING,
    [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }],
    // not dashed: over mountains dashes are not drawn
    { type: 'line', paint: { 'line-color': '#fffaf0', 'line-width': 2.5, 'line-opacity': 0.85 } },
    'slot-top',
  );
}

export function near(ctx, wish) {
  const { S } = ctx,
    head = h('p', { class: 'crimesum', role: 'status' }),
    words = h('div', { class: 'col crimesay' }),
    kinds = h('div', { class: 'row crimekinds', role: 'group', 'aria-label': 'Show only one kind' }),
    liveBox = h('section', { 'aria-label': KIND.live }),
    list = h('section', { 'aria-label': KIND.crime }),
    from = h('section', { 'aria-label': 'Who publishes this' }),
    lists = h('div', { class: 'crimelists' }, liveBox, list),
    out = h('div', { class: 'col' });
  /* On a computer the lists stand beside the map, where they are in sight; on a phone, or with the panels hidden, on the board. */
  let where = '';
  function arrange() {
    const beside = !compact() && !S.el.classList.contains('sidehid');
    ctx.aside(`Near ${now.at.name}`, beside && reports().length + calls().length > 0 && lists);
    // moved only when it has to be, so that nobody loses the place in the list
    if (where !== (where = beside ? 'beside' : 'here')) set(out, words, kinds, !beside && lists, from);
  }
  let most = { crime: 40, live: 6 }, // lines shown before "Show more"
    bring = false; // on a phone the search fills the sheet, so the results are brought into view once they are there

  /* ---- what to look for ---- */
  function go(at, { keep } = {}) {
    // a whole country has a middle, but nobody wants the crimes there
    if (at.country) return country(at);
    most = { crime: 40, live: 6 };
    now.only = where = '';
    // the address holds the place, so that it can be kept or sent to somebody; never the reader's own position
    history.replaceState(
      null,
      '',
      '#/map/crime' + (keep === false ? '' : `/${at.lat.toFixed(4)},${at.lon.toFixed(4)},${encodeURIComponent(at.name)}`),
    );
    start({ at: { name: at.name, lat: at.lat, lon: at.lon } });
    ctx.circle([at.lon, at.lat], now.km);
    if (compact()) {
      ctx.sheet('board');
      box.input.blur();
      bring = true;
    }
  }
  function start(next) {
    search(next);
    dots(S, ['crime', 'crimelive'], true);
    ring(ctx);
    if (S.sel) S.select(null);
  }
  function country(at) {
    clear(ctx);
    ctx.aside();
    set(head);
    const [w, s, e, n] = at.box || [0, 0, 0, 0],
      l = [...new Map(SOURCES.map(x => [x.area, x])).values()].filter(x => x.lat >= s && x.lat <= n && x.lon >= w && x.lon <= e);
    set(
      out,
      h('p', { role: 'status' }, `${at.name} is a whole country. Type a city or an address in it.`),
      l.length
        ? [h('p', { class: 'note' }, 'Open data is known for:'), places(l.map(s => ({ s })))]
        : h('p', { class: 'note' }, `No open data about crimes in ${at.name} is known to this page.`),
    );
  }
  const places = l =>
    h(
      'div',
      { class: 'row' },
      l.map(({ s, k }) =>
        btn(
          [s.area, k != null && h('small', `${num(Math.round(k))} km`)],
          () => go({ name: s.area, lat: s.lat, lon: s.lon }),
          'sm',
        ),
      ),
    );

  const box = placeBox(p => go(p), {
      label: 'City, address or area',
      placeholder: 'City, address or area…',
      go: 'Search',
      cls: 'wide',
    }),
    me = btn('Near me', () => {
      if (!navigator.geolocation) return toast('This browser cannot tell your location. Type a place instead.');
      me.disabled = true;
      navigator.geolocation.getCurrentPosition(
        x => {
          me.disabled = false;
          // the publishers are asked about a spot within some hundred metres, not about the reader's door
          go({ name: 'your location', lat: +x.coords.latitude.toFixed(3), lon: +x.coords.longitude.toFixed(3) }, { keep: false });
        },
        e => {
          me.disabled = false;
          toast(
            e.code === 1
              ? 'The browser did not allow it. Allow location for this page in its settings, or type a place.'
              : 'Your location could not be found. Type a place instead.',
            'bad',
          );
        },
        { maximumAge: 6e5, timeout: 15e3 },
      );
    }),
    middle = btn('Use the middle of the map', async () => {
      const c = ctx.map.getCenter().wrap(),
        city = await nearestCity(c.lat, c.lng).catch(() => null);
      go({
        name: city && city.d < 25 ? `the middle of the map, near ${city.name}` : 'the middle of the map',
        lat: c.lat,
        lon: c.lng,
      });
    }),
    choice = (label, key, l) => {
      const el = h(
        'select',
        {
          'aria-label': label,
          title: label,
          onchange: () => {
            now[key] = +el.value;
            put('crime.' + key, now[key]);
            if (!now.at) return;
            start({});
            if (key === 'km') ctx.circle([now.at.lon, now.at.lat], now.km);
          },
        },
        l.map(([v, t]) => h('option', { value: v, selected: v === now[key] }, t)),
      );
      return el;
    };
  // kept from the last visit, as long as they are still among the choices
  if (!now.at) {
    now.km = RADII.find(r => r === pref('crime.km', 1)) || 1;
    now.days = SPANS.find(s => s[0] === pref('crime.days', 30))?.[0] || 30;
  }

  /* ---- what was found ---- */
  const waiting = () => now.parts.filter(p => p.busy && !p.at && !p.err);
  function draw() {
    if (!now.at) return;
    arrange();
    const all = reports(),
      ringing = calls(),
      parts = now.parts.filter(p => !live(p)),
      feeds = now.parts.filter(live),
      wait = waiting(),
      bad = now.parts.filter(p => p.err),
      // The feeds that the sentence about calls is about. One without any calls only counts when there is nothing else to tell: a
      // neighbouring town that was not called says nothing about this place.
      heard = feeds.filter(p => p.rows.length || (!ringing.length && !all.length && p.at)),
      place = `within ${round(now.km)} of ${now.at.name}`;
    /* one paragraph that says it all. It is read out when it changes, so it is left alone when it does not. */
    const l = now.busy
      ? [`Looking up who publishes reports for ${now.at.name}…`]
      : !now.parts.length
        ? [h('b', `This page knows no official open data about crimes for ${now.at.name}.`)]
        : [
            all.length > 0 && [h('b', counted(all)), ` ${place}, ${dates(all)}. `],
            !all.length &&
              parts.some(p => p.at) &&
              `No reported crimes ${place} in what ${names(parts.filter(p => p.at))} published. The place may lie at the edge of the area. `,
            heard.length > 0 && [
              ringing.length ? h('b', plural(ringing.length, 'emergency call')) : 'No emergency calls',
              ` in the last ${top(heard, p => hoursOf(p.s))} hours`,
              heard.some(p => reachOf(p.s) > now.km)
                ? ` within ${top(heard, p => reachOf(p.s))} km. `
                : all.length
                  ? '. '
                  : ` ${place}${ringing.length ? '' : ` in what ${names(heard)} published`}. `,
            ],
            bad.length > 0 && `${names(bad)} did not answer. `,
            wait.length > 0 && `Still waiting for ${names(wait)}…`,
          ];
    const text = h('p', l).textContent;
    if (text !== head.textContent) set(head, l);
    set(
      words,
      !now.busy && !now.parts.length && nobody(),
      bad.map(p =>
        h(
          'p',
          { class: 'err' },
          `${p.s.name}: ${p.err}. ${p.at ? 'What it sent before may be out of date' : `Its ${live(p) ? 'calls' : 'reports'} are missing here`}. `,
          retry(p),
        ),
      ),
      now.parts
        .filter(p => p.partly && !p.err)
        .map(p =>
          h('p', { class: 'err' }, `${p.s.name}: a part of its answer did not arrive, so reports are missing here. `, retry(p)),
        ),
      parts.filter(p => p.moved && p.rows.length).map(p => h('p', { class: 'note' }, moved(p))),
      now.parts
        .filter(p => p.cut)
        .map(p =>
          h(
            'p',
            { class: 'note' },
            `${p.s.name} has more than this. Only the newest ${num(p.rows.length)} are shown; choose a smaller circle or a shorter time to see all.`,
          ),
        ),
      !now.busy &&
        feeds.length > 0 &&
        !parts.length &&
        h('p', { class: 'note' }, 'No list of reported crimes is known for this place, only emergency calls.'),
    );
    drawKinds(all, ringing);
    drawList(liveBox, 'live', ringing, feeds);
    drawList(list, 'crime', all, parts);
    drawFrom();
    if (bring && !now.busy && (!now.parts.length || wait.length < now.parts.length)) {
      bring = false;
      requestAnimationFrame(() => head.scrollIntoView({ block: 'start' }));
    }
  }
  const retry = p => btn('Try again', () => again(p), 'sm', { 'aria-label': `Try again: ${p.s.name}`, disabled: p.busy });
  /* A call is not a crime, so the two are not counted under the wrong name. */
  const counted = l => {
    const n = l.filter(r => r.s.calls).length;
    return !n
      ? plural(l.length, 'reported crime')
      : n < l.length
        ? `${num(l.length)} reported crimes and calls to the police`
        : plural(n, 'call to the police', 'calls to the police');
  };
  const dates = l => {
    const a = l.reduce((x, y) => (y.when < x.when ? y : x)),
      b = l.reduce((x, y) => (y.when > x.when ? y : x)),
      [x, y] = [a, b].map(r => dated({ ...r, only: r.only || 'day' }, r.s.tz));
    return x === y ? `all from ${x}` : `from ${x} to ${y}`;
  };
  const moved = p =>
    p.moved === 'quiet'
      ? `${p.s.name} has nothing from the last ${spanName()} inside this circle. Shown are its newest reports here, ${dates(p.rows)}.`
      : p.s.coarse === 'month'
        ? `${p.s.name} publishes once a month, about ${Math.round(p.s.lag / 30)} months late. Shown is the newest there is, ${dates(p.rows)}.`
        : `Nothing from the last ${spanName()} is out yet, because ${p.s.name} publishes its reports ${p.s.late}. Shown is the newest there is, ${dates(p.rows)}.`;
  const nobody = () => [
    h(
      'p',
      { class: 'note' },
      'That is no sign of a safe place. It only means that no reports were found for it in a form this page can read. The nearest places with open data:',
    ),
    places(nearest(now.at)),
  ];
  function drawKinds(all, ringing) {
    const n = {};
    for (const r of all) n[r.group] = (n[r.group] || 0) + 1;
    const one = (id, name, color, count) =>
      (count > 0 || now.only === id) &&
      h(
        'button',
        {
          type: 'button',
          class: 'pill' + (id === 'live' ? ' ringed' : ''),
          'aria-pressed': now.only === id,
          style: { '--lc': color },
          'data-id': id,
          onclick: () => {
            now.only = now.only === id ? '' : id;
            most = { crime: 40, live: 6 };
            dots(S, ['crime', 'crimelive']);
            draw();
          },
        },
        id && h('i'),
        name,
        h('span', { class: 'c' }, num(count)),
      );
    const had = kinds.contains(document.activeElement) && document.activeElement.dataset.id;
    set(
      kinds,
      all.length + ringing.length > 0 && [
        one('', 'All', '', all.length + ringing.length),
        GROUPS.map(([id, name, color]) => one(id, name, color, n[id])),
        one('live', KIND.live, LIVE, ringing.length),
      ],
    );
    // the buttons are made anew, and the keyboard keeps its place on them
    if (had != null && had !== false) kinds.querySelector(`[data-id="${had}"]`)?.focus();
  }
  const drawn = {}; // what the two lists show now
  function drawList(el, which, all, parts) {
    const rows = shown(which),
      looks = [now.only, now.at, most[which], rows.length, all.length, ...parts.map(p => p.at), ...rows.slice(0, most[which])];
    // left alone when nothing in it has changed, so that no press on a line is lost
    if (drawn[which]?.length === looks.length && looks.every((x, i) => x === drawn[which][i])) return;
    drawn[which] = looks;
    const had = el.contains(document.activeElement) && document.activeElement.dataset.id;
    if (!rows.length)
      return set(
        el,
        which === 'crime' && all.length > 0 && now.only !== 'live' && h('p', { class: 'note' }, 'None of this kind here.'),
      );
    const quick = parts.filter(p => !p.s.hours),
      slow = parts.filter(p => p.s.hours && p.rows.length);
    set(
      el,
      h('h3', which === 'crime' ? KIND.crime : slow.length ? 'Calls of the last two days' : 'Latest emergency calls'),
      which === 'live' &&
        h(
          'p',
          { class: 'fine' },
          quick.length > 0 &&
            `${slow.length ? `${names(quick)}: calls` : 'Calls'} of the last 24 hours, looked up at ${clock(top(quick, p => p.at || 0))} your time and again every ${top(quick, p => p.s.every || EVERY / 6e4)} minutes. `,
          slow.map(p => `${p.s.name} publishes its calls ${p.s.late}. `),
        ),
      h(
        'ul',
        { class: 'list' },
        rows
          .slice(0, most[which])
          .map(r =>
            h(
              'li',
              h(
                'button',
                { type: 'button', class: 'item crimeitem', 'data-id': r.id, onclick: () => open(r) },
                h('i', { class: which === 'live' ? 'ringed' : '', style: { '--lc': which === 'live' ? LIVE : colour(r) } }),
                h('span', { class: 't' }, r.what, r.detail && h('span', { class: 'more' }, ` ${r.detail}`)),
                h('span', { class: 's' }, [dated(r, r.s.tz), `${far(r.k)} away`, r.where].filter(Boolean).join(', ')),
              ),
            ),
          ),
      ),
      rows.length > most[which] &&
        btn(
          `Show more, ${num(rows.length - most[which])} left`,
          () => {
            const at = most[which];
            most[which] += 100;
            draw();
            el.querySelectorAll('.item')[at]?.focus();
          },
          'sm',
        ),
    );
    if (had) [...el.querySelectorAll('.item')].find(b => b.dataset.id === had)?.focus({ preventScroll: true });
  }
  const colour = r => GROUPS.find(g => g[0] === r.group)[2];
  async function open(r) {
    ctx.go([r.lon, r.lat], 16);
    await S.choose(r.s.kind === 'live' ? 'crimelive' : 'crime', r);
  }
  function drawFrom() {
    // of a neighbouring town that had nothing to say, only the name is of interest
    const nothing = p => p.at && !p.busy && !p.err && !p.rows.length && !p.lost && !p.kept,
      heard = now.parts.some(p => p.rows.length) ? now.parts.filter(p => !nothing(p)) : now.parts,
      others = now.parts.filter(p => !heard.includes(p));
    set(
      from,
      now.parts.length > 0 && [
        h('h3', 'Who publishes this'),
        h(
          'ul',
          { class: 'list' },
          heard.map(p =>
            h(
              'li',
              link(p.s.name, p.s.page),
              h(
                'div',
                { class: 's note' },
                `${kindOf(p.s)} for ${p.s.area}, published ${p.s.late}. `,
                p.busy && !p.at
                  ? 'Still answering…'
                  : p.err
                    ? 'Did not answer.'
                    : `${plural(p.rows.length, 'report')} ${reachOf(p.s) > now.km ? `within ${reachOf(p.s)} km, because a smaller circle would seldom hold any` : 'in this circle'}. `,
                p.lost > 0 && `${are(p.lost)} missing for want of a usable position or date. `,
                p.kept > 0 &&
                  `${are(p.kept)} left out here: calls about somebody’s health, lost things, daily work such as patrols${p.s.exact ? ', and domestic, sexual and juvenile cases, because it gives exact addresses' : ''}. `,
                p.s.exact && 'Its addresses are rounded to the block here. ',
                p.s.note,
              ),
            ),
          ),
        ),
        others.length > 0 &&
          h(
            'p',
            { class: 's note' },
            `Also asked, because their area is near, but they have nothing in this circle: ${names(others)}.`,
          ),
      ],
      now.parts.length > 0 &&
        h(
          'p',
          { class: 'fine' },
          'These are reports, not convictions, and many things are never reported. Places are rounded to a block or street. How many dots there are says how much is reported and published, not how safe a street is: no dots does not mean safe.',
          h('br'),
          'This is no emergency service. In danger, call the emergency number of the place you are in.',
          h('br'),
          'The place you look for is sent to the publishers named here. Cities are found in a built-in list; to find anything else, what you type is sent to photon.komoot.io, or to nominatim.openstreetmap.org if that fails.',
        ),
    );
  }

  /* ---- put together ---- */
  visit(ctx);
  listen(p => {
    dots(S, p ? [live(p) ? 'crimelive' : 'crime'] : ['crime', 'crimelive']);
    draw();
  });
  const el = h(
    'div',
    { class: 'crimeboard' },
    h('div', { class: 'row crimefind' }, box, me, middle),
    h(
      'div',
      { class: 'row' },
      choice(
        'How far around',
        'km',
        RADII.map(r => [r, `Within ${round(r)}`]),
      ),
      choice(
        'How far back',
        'days',
        SPANS.map(([d, t]) => [d, `Last ${t}`]),
      ),
      head,
    ),
    out,
  );
  /* a phone was turned, a window made smaller, or the panels were hidden */
  const turned = () => el.isConnected && now.at && draw();
  matchMedia(COMPACT).addEventListener('change', turned, { signal: ctx.signal });
  addEventListener('hb:sides', turned, { signal: ctx.signal });
  const first = wish || inAddress();
  if (first && !same(first, now.at)) go(first);
  else if (now.at) {
    ring(ctx);
    resume();
    draw();
  } else
    set(
      out,
      h(
        'p',
        { class: 'note' },
        `Type a place to see the crimes and emergency calls that its police or city has published. ${plural(new Set(SOURCES.map(s => s.area)).size, 'area')} have such data today; everywhere else this page says so instead of showing an empty map.`,
      ),
    );
  return el;
}

/** The tab with every place that has open data. */
export function areas(ctx) {
  visit(ctx);
  return h(
    'div',
    { class: 'col' },
    h(
      'p',
      { class: 'note' },
      'Official open data that this page can read by itself. Many places publish only yearly totals, or a map that other pages may not read.',
    ),
    table(
      [
        { t: 'Place', f: s => s.area, sort: s => s.area },
        { t: 'What', f: kindOf, sort: kindOf },
        { t: 'Published by', f: s => s.name, sort: s => s.name },
        { t: 'How late', f: s => s.late, sort: s => s.lag * 24 + (s.hours || 0) },
        { t: 'Data and terms', f: s => [link('Data', s.page), ', ', s.terms[1] ? link(s.terms[0], s.terms[1]) : s.terms[0]] },
      ],
      [...SOURCES].sort((a, b) => a.area.localeCompare(b.area) || a.kind.localeCompare(b.kind)),
      { label: 'Places with open data', onpick: s => ctx.S.openBoard('near', { name: s.area, lat: s.lat, lon: s.lon }) },
    ),
  );
}
