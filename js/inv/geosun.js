// Sun and shadow in Geoint, on the clock of the place.
import { h, set, btn, facts, link, day, plural, regionName, spinner } from '../core/dom.js';
import { get } from '../core/net.js';
import { compass, km, nearestCity, partOf, sun } from '../core/geo.js';
import * as U from '../core/units.js';
import { moment, there } from '../crime/time.js';
import { draft } from './drafts.js';
import { drawnShadow } from './drawshadow.js';
import { mapLine, sunDay } from './geotools.js';
import { declination, offBy } from './magnetic.js';
import { weatherAt, weatherKnown } from './pastweather.js';
import { EDGE, citiesFit, daysFit, placesFit, seen, shadow, timesFit } from './shadows.js';

const HOUR = 36e5,
  ALONE = ' Only the direction was used, for a length needs a height.',
  own = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  known = z => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: z });
      return true;
    } catch {
      return false; // a zone that is newer than this browser
    }
  };
/** The time zone of a place, worked out on this device. Close to a border it can be the one of the neighbour. */
export async function zoneNear(lat, lon) {
  const z = (await import('../../vendor/tz-lookup.js')).default(lat, ((((lon + 180) % 360) + 360) % 360) - 180);
  return known(z) ? z : 'UTC';
}
/** The same from Open-Meteo, which knows the borders exactly, or null. */
async function zoneAt(lat, lon, signal) {
  const j = await get(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&timezone=auto&forecast_days=1`,
      { src: 'Open-Meteo', ttl: 864e5, signal },
    ).catch(() => null),
    z = j?.timezone;
  return z && z.includes('/') && !z.startsWith('Etc/') && known(z) ? z : null;
}
/** "UTC+2", as it was at that moment. */
export function ahead(t, zone) {
  const m = Math.round((Date.parse(there(t, zone) + 'Z') - Math.floor(t / 1e3) * 1e3) / 6e4),
    a = Math.abs(m);
  return m ? `UTC${m < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''}` : 'UTC';
}
/** Two moments at which a clock there shows the same time, once before and once after it is set back, or null. */
function twice(t, zone) {
  const shows = there(t, zone);
  for (const d of [0.5, 1, 2]) {
    if (there(t + d * HOUR, zone) === shows) return [t, t + d * HOUR];
    if (there(t - d * HOUR, zone) === shows) return [t - d * HOUR, t];
  }
  return null;
}
const next = d => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10),
  turn = d => (((d % 360) + 540) % 360) - 180, // -180 to 180
  words = a => (Math.abs(a) < 20 ? 'straight' : Math.abs(a) > 160 ? 'straight' : a < 0 ? 'to the left' : 'to the right');
/** Where the Sun stood for somebody who looked through the camera. */
const seenFrom = (az, dir) => {
  const a = turn(az - dir),
    back = Math.abs(a) > 90;
  return back
    ? `behind the camera${words(a) === 'straight' ? '' : ', ' + words(a)}, so it lit what the picture shows`
    : `in front of the camera${words(a) === 'straight' ? '' : ', ' + words(a)}, so shadows come towards it`;
};

/**
 * How long the lines at the pin are, in pixels: together about two thirds of the map, but longer than the pin is high, which hides
 * a line to the north.
 */
const reach = ([w, h]) => Math.min(Math.max(Math.min(w, h) / 3, 80), 260);
/** Brings an answer below the buttons into view, as far as there is room. */
const bring = x => x.scrollIntoView({ block: x.offsetHeight > innerHeight / 2 ? 'start' : 'nearest' });
/** The length of a shadow in words. alt: the true height of the Sun. */
function lengthOf(alt) {
  const n = shadow(alt);
  return seen(alt) < 0.5 ? 'More than 100 × the height' : `${n < 10 ? n.toFixed(2) : n.toFixed(0)} × the height`;
}
/**
 * X: the desk, with { draw(features), area(cells), size(), zoom(), goTo(place), back() }. Gives { tab, take, state, zoomed, off, hide }.
 */
export function sunTool(X) {
  let rays = [], // the lines at the pin: [direction in degrees, colour]
    pinned = null;
  const where = h('div', { role: 'status' }); // where a shadow could have been: it stays while the pin is moved
  /** Draws them for the present zoom, so that they are as long on the screen from every height. */
  const draw = () =>
    X.draw(
      rays.map(([az, c]) => ({
        type: 'Feature',
        // along a shadow that was drawn, or else from the pin
        geometry: { type: 'LineString', coordinates: mapLine(...(drawn.foot || pinned), az, reach(X.size()), X.zoom()) },
        properties: { c, az },
      })),
    );
  // The reader's time is kept when the pin moves. clock: what a clock showed; at: a moment; neither: now.
  const S = { clock: null, at: null, by: 'place', dir: null, mag: false, from: '', timed: false, spot: null };
  let onDrawn = () => {}; // what the open form does with a shadow that was drawn
  const drawn = drawnShadow(X, x => onDrawn(x));
  /** A time and a direction that came with a photo taken at lat, lon. at: ms, or clock time there as text. */
  function take({ lat, lon, at, dir, mag, name }) {
    Object.assign(S, {
      at: typeof at === 'number' ? at : null,
      clock: typeof at === 'string' ? at.slice(0, 16) : null,
      by: 'place',
      dir: dir ?? null,
      mag: !!mag,
      from: name || '',
      timed: at != null && !!name, // the time above is still that of the photo
      spot: [lat, lon],
    });
  }
  /** What a link has to hold to show the same again: { at, dir, mag, name }. A time on another clock than that of the place goes as a moment. */
  const state = () => ({
    at: S.at ?? (!S.clock ? null : S.by === 'place' ? S.clock + ':00' : moment(S.clock, S.by === 'utc' ? 'UTC' : own()) || null),
    dir: S.dir,
    mag: S.mag,
    name: S.dir != null || S.timed ? S.from : '',
  });
  const noPlaces = () => {
    where.replaceChildren();
    X.area([]);
  };
  /** lat and lon are null while there is no pin: then only the place of a shadow can be worked out. */
  function tab(sideB, lat, lon, signal) {
    const pin = lat !== null;
    // where a camera pointed says nothing about a pin that is far from the photo
    if (pin && S.spot && km(...S.spot, lat, lon) > 5) Object.assign(S, { dir: null, from: '', timed: false, spot: null });
    if (drawn.foot && !(pin && km(...drawn.foot, lat, lon) < 5)) drawn.forget();
    drawn.show();
    let zone = null, // of the place
      sure = false;
    const d = h('input', { type: 'datetime-local', 'aria-label': 'Date and time' }),
      by = h('select', { 'aria-label': 'Which clock' }),
      say = h('div', { class: 'fine', role: 'status' }),
      o = h('div', { role: 'status' }),
      so = h('div', { role: 'status' }),
      dir = h('input', {
        type: 'number',
        min: 0,
        max: 360,
        step: 'any',
        placeholder: 'Direction, 0 to 360°',
        'aria-label': 'Direction the shadow points in degrees',
      }),
      unit = U.imperial() ? 'ft' : 'm',
      size = label => h('input', { type: 'number', min: 0, step: 'any', 'aria-label': label }),
      long = size('Length of the shadow'),
      high = size('Height of the object'),
      ratio = h('p', { class: 'fine', role: 'status' }),
      whose = h('div'),
      tz = () => (S.by === 'utc' ? 'UTC' : S.by === 'own' || !pin ? own() : zone),
      now = () => {
        if (S.at !== null) return S.at;
        if (S.clock === null) return Date.now();
        const t = S.clock ? moment(S.clock, tz()) : NaN;
        return (!isNaN(t) && twice(t, tz())?.[0]) || t; // of a time that came twice, the first
      };
    draft('geoint|shadow', { dir, long, high }); // they stay when the pin moves, and after a reload
    /** Fills a box, as if it had been typed. */
    const fill = (box, v) => {
      box.value = v;
      box.dispatchEvent(new Event('input'));
    };
    // feet or metres were chosen anew in Settings
    if (S.unit && S.unit !== unit)
      for (const x of [long, high]) if (x.value) fill(x, +(x.value * (unit === 'ft' ? 3.28084 : 0.3048)).toFixed(1));
    S.unit = unit;
    /** A time on the chosen clock, with world time beside it. base: the day that needs no mention. */
    const time = (t, base) => {
      const z = tz(),
        r = Math.round(t / 6e4) * 6e4,
        [l, u] = [there(r, z), there(r, 'UTC')],
        date = (x, b) => (x.slice(0, 10) === b ? '' : ' on ' + day(x.slice(0, 10)));
      return h(
        'span',
        l.slice(11, 16) + date(l, base),
        z === 'UTC' ? ' UTC' : h('small', { class: 'dim' }, ` (${u.slice(11, 16)} UTC${date(u, l.slice(0, 10))})`),
      );
    };
    const origin = () => {
      const what = [S.timed && 'Time', S.dir != null && 'direction'].filter(Boolean).join(' and ');
      set(
        whose,
        S.from &&
          what &&
          h(
            'p',
            { class: 'note', style: { marginTop: '8px' } },
            what[0].toUpperCase() + what.slice(1) + ' from ',
            h('b', S.from),
            '.',
          ),
      );
    };
    /** The weather at that moment, asked for once the reader stops changing it. */
    let waiting;
    const weather = t => {
      const o = h('span', '…');
      clearTimeout(waiting);
      const ask = async () => {
        o.textContent = '…';
        const text = await weatherAt(
          lat,
          lon,
          t,
          at => there(Math.round(at / 6e4) * 6e4, tz()).slice(11, 16) + (tz() === 'UTC' ? ' UTC' : ''),
          signal,
        ).catch(() => '');
        if (signal.aborted) return;
        if (text) o.textContent = text[0].toUpperCase() + text.slice(1);
        else if (text === null) o.textContent = 'Not known';
        else set(o, 'No answer from the source. ', btn('Try again', ask, 'sm'));
      };
      waiting = setTimeout(() => !signal.aborted && ask(), 600);
      return o;
    };
    const span = date => [moment(date, tz()), moment(next(date), tz())];
    /** stay: the moment is one of the answers below, which stay then. */
    function go(stay) {
      const t = now(),
        z = tz();
      if (!stay) so.replaceChildren(); // an answer for another day would mislead
      alt = null;
      if (isNaN(t)) {
        off();
        set(say);
        sizes();
        return set(o, h('p', { class: 'note' }, 'Choose a date and a time.'));
      }
      if (!pin) {
        if (S.clock === null) d.value = there(t, z).slice(0, 16);
        return set(say, z !== 'UTC' && `That is ${there(t, 'UTC').slice(11, 16)} UTC on ${day(there(t, 'UTC').slice(0, 10))}.`);
      }
      const shows = there(t, z),
        date = shows.slice(0, 10),
        s = sun(t, lat, lon),
        up = s.alt > EDGE, // from sunrise to sunset
        high = up ? seen(s.alt) : s.alt,
        off1 = declination(lat, lon, t),
        dir = S.dir === null ? null : S.mag && off1 !== null ? (S.dir + off1 + 360) % 360 : S.dir, // from true north
        y = sunDay(t, lat, lon, span(date)),
        two = twice(t, z),
        never =
          y.low > EDGE
            ? 'None, the Sun stays up all day'
            : y.high <= EDGE
              ? 'None, the Sun stays down all day'
              : 'None on this day';
      if (S.clock === null) d.value = shows.slice(0, 16);
      set(
        say,
        z !== 'UTC' && `That is ${there(t, 'UTC').slice(11, 16)} UTC on ${day(there(t, 'UTC').slice(0, 10))}. `,
        S.clock && shows.slice(0, 16) !== S.clock
          ? h(
              'b',
              `Clocks were set forward that night, so ${S.clock.slice(11)} did not exist there. ${shows.slice(11, 16)} is used.`,
            )
          : two &&
              h(
                'span',
                h('b', 'Clocks were set back that night, so they showed this time twice. '),
                `This is the ${t === two[0] ? 'first' : 'second'} time. `,
                btn(
                  `Use the ${t === two[0] ? 'second' : 'first'}`,
                  () => {
                    S.at = t === two[0] ? two[1] : two[0];
                    S.clock = null;
                    go();
                  },
                  'sm',
                ),
              ),
        S.by === 'place' && !sure && ' The time zone is worked out on this device; close to a border it can be the neighbour’s.',
      );
      set(
        o,
        facts([
          [
            'Sun height',
            `${high.toFixed(1)}°${!up ? ', below the horizon' : high < 0.27 ? ', only a part of it above the horizon' : ''}`,
          ],
          ['Sun direction', `${s.az.toFixed(1)}° (${compass(s.az)})`],
          [
            'Shadow points',
            up ? `${((s.az + 180) % 360).toFixed(1)}° (${compass((s.az + 180) % 360)})` : 'No shadow, the Sun is down',
          ],
          up && ['Shadow length', lengthOf(s.alt)],
          ['Sunrise', y.rise ? time(y.rise, date) : never],
          ['Highest', h('span', time(y.top, date), `, ${(y.high > EDGE ? seen(y.high) : y.high).toFixed(0)}°`)],
          ['Sunset', y.set ? time(y.set, date) : never],
          dir != null && [
            'Camera pointed',
            `${dir.toFixed(0)}° (${compass(dir)})${!S.mag ? '' : off1 === null ? ', from magnetic north' : `, which is ${S.dir.toFixed(0)}° from magnetic north`}`,
          ],
          weatherKnown(t) && [t > Date.now() + HOUR ? 'Weather forecast' : 'Weather then', weather(t)],
        ]),
        dir != null && up && h('p', { class: 'note' }, `The Sun was ${seenFrom(s.az, dir)}. Does the photo agree?`),
        (up || dir != null) &&
          h(
            'p',
            { class: 'fine' },
            'On the map: ',
            [
              up && 'the yellow line points to the Sun, the dark one along the shadow',
              drawn.foot && 'the green one is the shadow you drew',
              dir != null && 'the violet one where the camera pointed',
            ]
              .filter(Boolean)
              .join(', '),
            '.',
          ),
      );
      pinned = [lat, lon];
      rays = [
        ...(up
          ? [
              [s.az, '#ffd873'],
              [(s.az + 180) % 360, '#0b0910'],
            ]
          : []),
        ...(dir != null ? [[dir, '#b98cff']] : []),
      ];
      draw();
      alt = up ? s.alt : null;
      sizes();
      // what a compass shows there, for a direction that is measured and not read from a map
      const year = new Date(t).getUTCFullYear();
      set(
        needle,
        'Directions count from true north, as on a map. ',
        off1 === null
          ? 'This close to a magnetic pole a compass is of no use. '
          : year < 1998 || year > 2031
            ? 'A compass can be many degrees off. '
            : Math.abs(off1) < 0.05
              ? 'Compass north here is the same. '
              : `Compass north here is ${offBy(off1)} of true north, so ${off1 > 0 ? 'add' : 'take away'} ${Math.abs(off1).toFixed(1)}° ${off1 > 0 ? 'to' : 'from'} what a compass shows. `,
        link('Check this', 'https://www.ngdc.noaa.gov/geomag/calculators/magcalc.shtml'),
      );
    }
    /** What the two lengths say together. One of them alone gives the other, as long as the Sun is up. */
    let alt = null; // how high the Sun stands at the time above
    function sizes() {
      const [l, k] = [+long.value, +high.value],
        about = n => `${n < 10 ? +n.toFixed(1) : Math.round(n)} ${unit}`;
      set(
        ratio,
        l > 0 && k > 0
          ? `The shadow is ${+(l / k).toFixed(2)} times as long as the object is high.`
          : alt === null || seen(alt) < 2
            ? ''
            : l > 0
              ? `At the time above, an object with a shadow of ${about(l)} is ${about(l / shadow(alt))} high.`
              : k > 0 && `At the time above, its shadow is ${about(k * shadow(alt))} long.`,
      );
    }
    long.oninput = high.oninput = sizes;
    onDrawn = x => {
      fill(dir, x ? x.dir.toFixed(1) : '');
      fill(long, x ? +(x.m * (unit === 'ft' ? 3.28084 : 1)).toFixed(1) : '');
      go();
      if (x) bring(form);
    };
    /** Makes an answer the time above, so that the lines on the map show it. */
    const show = to => {
      Object.assign(S, { at: null, clock: null, timed: false }, to);
      if (S.clock) d.value = S.clock;
      origin();
      noPlaces();
      clocks();
      go(true);
      X.changed();
    };
    /** l: the answers as [[from, to]]. f: one as text. pick: the part of S that stands for one. */
    const answers = (l, f, pick) => {
      const say = ([a, b]) => (a === b ? ['About ', f(a)] : ['Between ', f(a), ' and ', f(b)]),
        choose = i => {
          all.forEach((b, j) => b.setAttribute('aria-pressed', i === j));
          show(pick(l[i]));
        },
        all = l.map((_, i) => btn('Show this', () => choose(i), 'sm'));
      choose(0);
      return [
        l.map((r, i) => h('p', h('b', say(r)), l.length > 1 && [' ', all[i]])),
        h(
          'p',
          { class: 'note' },
          `The time above is now in the middle of ${l.length > 1 ? 'the one that is marked' : 'it'}, so the lines on the map show it.`,
        ),
      ];
    };
    const fine = (...more) =>
      h('p', { class: 'fine' }, 'Fits within 2.5° and 8% of the length. Assumes level ground and an upright object.', more);
    /** ask: 'time', 'day' or 'place', which is worked out from the two others. */
    const solve = ask => {
      const a = dir.value === '' ? null : +dir.value,
        [l, k] = [long, high].map(x => (x.value === '' ? null : +x.value)),
        b = l !== null && k !== null ? l / k : null,
        // one length alone says nothing; with a direction it is left out
        alone = (l === null) !== (k === null),
        t = now(),
        no = x => set(so, h('p', { class: 'err' }, x));
      so.replaceChildren();
      if (ask === 'place') noPlaces();
      if (pin && !zone) return no('The time zone of this place is still being looked up. Press again in a moment.');
      if ((l !== null && !(l > 0)) || (k !== null && !(k > 0))) return no('The length and the height must be more than 0.');
      if (a === null && alone)
        return no(
          l === null
            ? 'Give the length of the shadow too, or a direction.'
            : 'Give the height of the object too, or a direction.',
        );
      if (a === null && b === null) return no('Give a direction, or a length and a height, or all three.');
      if (a !== null && !(a >= 0 && a <= 360)) return no('The direction must be between 0 and 360 degrees.');
      if (isNaN(t)) return no('Choose the date above first.');
      if (ask === 'place') return places(t, a, b, alone);
      if (ask === 'day') return days(t, a, b, alone);
      const date = there(t, tz()).slice(0, 10),
        [from, to] = span(date),
        fit = timesFit({ from, to, lat, lon, dir: a, len: b });
      set(
        so,
        fit.length
          ? [
              h('p', `On ${day(date)}:`),
              answers(
                fit,
                t => time(t, date),
                ([x, y]) => ({ at: Math.round((x + y) / 12e4) * 6e4 }),
              ),
            ]
          : h('p', { class: 'note' }, `No time on ${day(date)} fits. Check the date above and the measurements.`),
        fine(alone && ALONE),
      );
      bring(so);
    };
    function days(t, dir, len, alone) {
      const at = there(t, tz()),
        year = +at.slice(0, 4),
        l = daysFit({ year, at: d => moment(d + at.slice(10, 16), tz()), lat, lon, dir, len }),
        hour = `${at.slice(11, 16)}${tz() === 'UTC' ? ' UTC' : ''}`;
      set(
        so,
        l.length
          ? [
              h('p', `At ${hour} in ${year}:`),
              answers(l, day, ([x, y]) => {
                // a stretch over New Year ends on an earlier day than it begins
                const n = (Date.parse(y) - Date.parse(x)) / 864e5,
                  mid = new Date(Date.parse(x) + Math.round((n < 0 ? n + 365 : n) / 2) * 864e5).toISOString().slice(0, 10);
                return { clock: year + mid.slice(4) + at.slice(10, 16) };
              }),
            ]
          : h('p', { class: 'note' }, `No day at ${hour} fits. Check the time above and the measurements.`),
        fine(' In another year the days are nearly the same.', alone && ALONE),
      );
      bring(so);
    }
    async function places(t, dir, len, alone) {
      const { cells, middles } = placesFit({ t, dir, len }),
        when = `${there(t, 'UTC').slice(11, 16)} UTC on ${day(there(t, 'UTC').slice(0, 10))}`,
        clear = btn('Take it off the map', () => (noPlaces(), X.back()), 'sm');
      // the moment counts, also after the pin has moved to another time zone
      S.at = t;
      S.clock = null;
      if (!cells.length)
        return set(
          where,
          h('p', { class: 'note' }, `Nowhere on Earth did a shadow look like that at ${when}.`),
          fine(alone && ALONE),
        );
      X.area(cells);
      set(where, spinner('Looking which cities lie in it…'));
      const [l, near] = await Promise.all([
        // the parts of a large city stand in the list under names of their own: "Paris 15 Vaugirard"
        Promise.all([citiesFit({ t, dir, len }), partOf()]).then(
          ([l, part]) => l.filter(c => !part(c)),
          () => [],
        ),
        Promise.all(middles.map(async m => [m, await nearestCity(...m).catch(() => null)])),
      ]);
      if (!where.isConnected) return;
      set(
        where,
        h('h3', 'Where it could be'),
        h(
          'p',
          `At ${when}, a shadow like that was possible only in the violet ${dir === null ? 'ring' : 'part'} of the map, if the time is right.`,
        ),
        near.map(([m, c]) =>
          h(
            'p',
            'Its middle is ',
            c ? `${c.d < 20 ? 'near' : U.dist(c.d) + ' from'} ${c.name}, ${regionName(c.cc) || c.cc}. ` : 'here: ',
            btn('Put the pin there', () => X.goTo({ lat: m[0], lon: m[1], zoom: 7 }), 'sm'),
          ),
        ),
        h(
          'p',
          l.length
            ? `${plural(l.length, 'city', 'cities')} of 15,000 people or more ${l.length === 1 ? 'lies' : 'lie'} in it${l.length > 10 ? '. The largest' : ''}: `
            : 'No city of 15,000 people or more lies in it.',
        ),
        l.length > 0 &&
          h(
            'div',
            { class: 'row' },
            l
              .slice(0, 10)
              .map(c =>
                btn(
                  `${c[0]}, ${regionName(c[1]) || c[1]}`,
                  () => X.goTo({ lat: c[3], lon: c[4], name: `${c[0]}, ${regionName(c[1]) || c[1]}`, zoom: 11 }),
                  'sm',
                ),
              ),
          ),
        fine(alone && ALONE),
        clear,
      );
      bring(where);
    }
    const clocks = () => {
      if (!pin) {
        const mine = own();
        set(
          by,
          mine !== 'UTC' &&
            h('option', { value: 'own' }, `My own clock, ${ahead(Date.now(), mine)} (${mine.replace(/_/g, ' ')})`),
          h('option', { value: 'utc', selected: S.by === 'utc' }, 'World time (UTC)'),
        );
        return;
      }
      const t = now(),
        at = isNaN(t) ? Date.now() : t,
        mine = own();
      set(
        by,
        [
          ['place', `Local time, ${ahead(at, zone)} (${zone.startsWith('Etc/') ? 'at sea' : zone.replace(/_/g, ' ')})`],
          ['utc', 'World time (UTC)'],
          mine !== zone && mine !== 'UTC' && ['own', `My own clock, ${ahead(at, mine)} (${mine.replace(/_/g, ' ')})`],
        ]
          .filter(Boolean)
          .map(([v, n]) => h('option', { value: v, selected: v === S.by }, n)),
      );
      S.by = by.value;
    };
    d.onchange = () => {
      S.clock = d.value;
      S.at = null;
      S.timed = false;
      origin();
      noPlaces();
      X.changed();
      if (pin && !zone) return; // typed before the zone was found, which goes on from here by itself
      clocks();
      go();
    };
    by.onchange = () => {
      // the same moment, read from another clock
      const t = now();
      if (!isNaN(t) && (S.clock || S.at)) {
        S.at = t;
        S.clock = null;
      }
      S.by = by.value;
      go();
    };
    const needle = h('p', { class: 'fine' });
    let form;
    set(
      sideB,
      !pin &&
        h(
          'p',
          { class: 'note' },
          'Drop a pin to see where the Sun stood at a place. Without one, a shadow in a photo can show where the photo could have been taken.',
        ),
      whose,
      h('label', { class: 'f', style: { marginTop: '8px' } }, 'Date and time', d),
      h('label', { class: 'f' }, 'On which clock', by),
      say,
      o,
      needle,
      h('h3', 'Work it out from a shadow'),
      (form = h(
        'form',
        {
          class: 'col',
          novalidate: true,
          onsubmit: e => {
            e.preventDefault();
            solve(pin ? 'time' : 'place');
          },
        },
        pin && !X.map().blank && drawn.el,
        h('label', { class: 'f' }, 'Direction the shadow points', dir),
        h(
          'div',
          { class: 'halves' },
          h('label', { class: 'f' }, `Shadow length (${unit})`, long),
          h('label', { class: 'f' }, `Object height (${unit})`, high),
        ),
        ratio,
        h(
          'p',
          { class: 'note' },
          'In a photo, measure both on the picture in the same way. Then any unit will do. ',
          pin
            ? 'The time, the day or the place can be worked out. The other two are taken from above.'
            : 'The day and the time are taken from above.',
        ),
        h(
          'div',
          { class: 'row' },
          pin && btn('What time was it?', null, 'hot', { type: 'submit' }),
          pin && btn('Which days fit?', () => solve('day')),
          pin ? btn('Where could this be?', () => solve('place')) : btn('Where could this be?', null, 'hot', { type: 'submit' }),
        ),
      )),
      so,
      where,
    );
    origin();
    if (S.clock !== null) d.value = S.clock;
    const start = z => {
      zone = z;
      clocks();
      go();
    };
    if (!pin) return start('UTC');
    zoneNear(lat, lon)
      .catch(() => 'UTC')
      .then(z => {
        if (signal.aborted) return;
        start(z);
        return zoneAt(lat, lon, signal).then(z2 => {
          if (signal.aborted || !z2) return;
          sure = true;
          // written again only when that changes something, for the reader may be typing
          if (z2 !== zone) start(z2);
          else go();
        });
      });
  }
  /** Another place or another tab: the lines go. */
  function off() {
    rays = [];
    X.draw([]);
  }
  /** Another part of the desk is open: what was drawn for this one goes. */
  const hide = () => {
    off();
    noPlaces();
    drawn.hide();
  };
  return { tab, take, state, off, hide, still: drawn.still, zoomed: () => rays.length && draw() };
}
