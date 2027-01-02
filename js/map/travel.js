// Moves the map: to a place, to a box, to places far apart, to the whole globe and back to what it showed. It keeps free what panels,
// boards and cards cover, and starts a flight again when they change on the way.
import { compact } from '../core/dom.js';
import { km } from '../core/geo.js';
import * as maplibregl from '../../vendor/maplibre-gl.mjs';
import { ahead } from './near.js';
import { boxOf, boxOn, isWide, bestSide, zoomOn } from './side.js';
import { eyeAt, FILL, globeZoom, sizeAt } from './room.js';

/** The whole globe over the Atlantic. Its zoom is only about right: it is worked out anew as soon as the map has its size, see wholeZoom(). */
export const start = () => ({
  center: [-32, 28],
  zoom: globeZoom(FILL * Math.min(innerWidth - (compact() ? 0 : 600), innerHeight - 180), 28, 1.5 * innerHeight),
  pitch: 0,
  bearing: 0,
});
/** S: the map view. P: its parts, see map.js. */
export function travels(S, P) {
  const { map, el } = S,
    { box } = P,
    soon = ahead(map, () => S.looks, P.tilt.at);
  const NONE = { top: 0, left: 0, right: 0, bottom: 0 },
    share = () => parseFloat(getComputedStyle(el).getPropertyValue('--board')) / 100 || 0.46;
  /* The whole globe as large as fits between the panels and the board. It stays whole when a board opens or the window changes, until
     the reader comes closer. */
  const sizeNow = () => sizeAt(map.getZoom(), map.getCenter().lat);
  let fitted = P.stayWhole ? sizeNow() : null, // how large it was when it was made to fit
    placed = false; // whether the map has had its real size yet
  const wholeZoom = (p, lat = map.getCenter().lat) => {
      const c = P.cover.covered(),
        [w, t] = [box.clientWidth, box.clientHeight],
        // what is open on a phone comes and goes, so the globe does not change its size with it
        room = compact() ? Math.min(w, t - c.top) : Math.min(w - c.left - c.right, t - c.top - p.bottom);
      return globeZoom(Math.max(150, room * FILL), lat, eyeAt(map, t));
    },
    isWhole = () => fitted != null && Math.abs(sizeNow() - fitted) < 0.05;
  /* The room the map keeps free, so that its middle is the middle of what can be seen. */
  const padding = () => {
      const t = box.clientHeight;
      // the board takes up to this much of the height, see --board in css/map.css
      if (!compact()) return { ...NONE, bottom: el.classList.contains('boardopen') ? t * (share() - 0.02) : 0 };
      const list = el.dataset.sheet === 'board';
      // places far apart stand in what this sheet leaves free, and stay there as long as it is open
      if (!S.sel && beside?.sheet === el.dataset.sheet) return free(NONE);
      if (!list && (!S.sel || !/item|details/.test(el.dataset.sheet))) return NONE;
      const c = P.cover.covered();
      if (list && !round && !peeps(c)) return NONE; // nobody sees where the middle is
      return { ...c, bottom: Math.min(c.bottom, t * (list ? 0.75 : 0.62)) };
    },
    /* Whether a phone shows some of the map beside or above what covers it. Most boards fill its screen. */
    peeps = (c = P.cover.covered()) => box.clientHeight - c.bottom > 80,
    // on a phone the map stays where it is when a list grows a little, but a flight that has only begun can still aim better
    alike = (a, b) => Object.keys(b).every(k => Math.abs((a[k] || 0) - b[k]) <= (!compact() ? 1 : trip ? 4 : 24)),
    pad = () => {
      if (!box.clientWidth) return;
      if (beside?.sheet !== el.dataset.sheet) beside = null;
      const p = padding(),
        now = (trip && making) || map.getPadding(),
        to = !trip && !map.isMoving() && isWhole() ? wholeZoom(p) : null,
        zoom = to != null && Math.abs(to - map.getZoom()) > 0.04 && to;
      P.colours.foldLegend();
      P.cover.tidy();
      if (zoom === false && alike(now, p)) return;
      // the circle of a board is fitted anew when there is more or less room for it, unless the reader has moved the map since
      if (round && compact() && /^(board)?$/.test(el.dataset.sheet)) return circled();
      // and so are places far apart, beside a sheet that has grown while its words came in
      if (beside?.again && !S.sel) return beside.again();
      // making room must not end a flight: the flight starts again and makes room on its way. Only the card of a phone waits for its end
      if (trip && (!compact() || el.dataset.sheet === 'board')) trip();
      else if (map.isMoving()) map.once('moveend', () => setTimeout(pad));
      else {
        if (zoom !== false) fitted = sizeAt(zoom, map.getCenter().lat);
        map.easeTo({ padding: p, duration: !placed ? 0 : compact() ? 250 : 400, ...(zoom !== false && { zoom }) });
      }
      placed = true;
    };
  // the circle that a board shows, { at, km }, or what it looks at, { at, zoom() }, as long as nothing else has moved the map: also while the board is hidden for a while
  let round = null,
    making = null, // on a phone, the room that the flight under way makes
    beside = null, // on a phone, { sheet: beside which several places were shown, again(): shows them anew }
    before = null; // leads back to what the map showed with the list of a board, after one of its lines was opened
  /* The map shows something else now, maybe a circle, and there is no way back to what it showed. */
  const shows = c => {
    round = c;
    before = null;
  };
  /* Moves to a thing, or closer to it. On a phone the list gives way to its card, and what the map showed comes back with the list.
     view: the way back where the board shows no circle. */
  const leave = (move, view) => {
    const c = round,
      back = before || (c ? () => circled(c) : view);
    shows(null);
    move();
    before = back;
  };
  /* The way back to what the map shows now, or to where it is flying. */
  const thisView = () => {
    if (trip) return trip.again;
    const { lng, lat } = map.getCenter(),
      [zoom, bearing] = [map.getZoom(), map.getBearing()];
    return () => fly([lng, lat], zoom, null, { bearing });
  };
  /* Shows that circle as large as fits. On a phone the board covers most of the map, so it goes into the strip that stays in sight. */
  function circled(c = round) {
    shows(c);
    if (!compact()) map.setPadding(padding());
    const zoom = () => {
      const { clientWidth: w, clientHeight: t } = box,
        p = padding(),
        room = compact()
          ? Math.max(90, Math.min((w - p.left - p.right) * 0.88, (t - p.top - p.bottom) * (p.bottom ? 0.92 : 0.8)))
          : Math.max(180, Math.min(w - 700, t * 0.7)), // the panels cover the rest, and the map leans
        across = room / (2 * c.km * 1e3); // pixels in a metre
      return Math.log2((across * 40075016 * Math.cos((c.at[1] * Math.PI) / 180)) / 512);
    };
    fly(c.at, c.zoom || zoom, c);
  }
  map.on('movestart', e => {
    if (!e.originalEvent) return;
    shows(null);
    if (beside) beside.again = null;
  });
  /* The address follows at once, before the map is there. */
  const goingTo = (at, zoom, bearing = map.getBearing()) => {
    const { lat, lng } = maplibregl.LngLat.convert(at).wrap();
    P.bar.going({ lat, lon: lng, zoom: Math.min(zoom, map.getMaxZoom()), bearing });
  };
  /* Close to the ground the map is flat: it turns into a globe between step 12 and 11. */
  const isPlane = () => map.getZoom() > 11;
  /* What the panels leave of the map, as the pixels they cover on each side. p: see padding(). */
  function free(p) {
    const c = P.cover.covered(),
      w = box.clientWidth,
      t = box.clientHeight,
      few = compact() ? 80 : 120, // pixels that are enough
      // on a phone a strip above the sheet is all there is, and it holds the whole of it
      most = compact() ? Math.max(t * 0.62, t - c.top - few) : t * 0.62,
      room = { top: c.top, left: c.left, right: c.right, bottom: Math.min(most, Math.max(c.bottom, p.bottom)) };
    // a small window whose panels leave hardly any room: then what lies under them counts too
    if (w - room.left - room.right < 200) room.left = room.right = 0;
    if (t - room.top - room.bottom < few) room.top = 0;
    return room;
  }
  /** Shows a box, [west, south, east, north], as large as fits between the panels. */
  function fit(b) {
    // the flat map does not know how a large part of the Earth looks on the globe, and would leave some of it under a panel
    if (isPlane() && isWide(b)) return facing((room, eye) => boxOn(b, room, eye), compact() ? 14 : 40);
    P.tilt.free();
    shows(null);
    travel(() => {
      const p = padding(),
        room = free(p),
        edge = compact() ? 14 : Math.min(40, box.clientWidth * 0.05);
      if (compact()) making = room;
      else map.setPadding(p);
      const corners = [
          [b[0], b[1]],
          [b[2], b[3]],
        ],
        how = {
          padding: Object.fromEntries(Object.keys(room).map(k => [k, room[k] - (compact() ? 0 : p[k]) + edge])),
          absolutePadding: compact(), // there the map keeps this room free from then on
          maxZoom: 16,
          pitch: 0,
          duration: 1600,
        },
        to = map.cameraForBounds(corners, how);
      takeOff(() => map.fitBounds(corners, how));
      if (to) goingTo(to.center, to.zoom, 0);
    }, true);
  }
  /* Shows places that can be far apart, [{ lat, lon }], as large as they fit between the panels. Gives those that are behind the globe
     then, because no side of it shows them all. */
  function fitAll(places) {
    const { at, reach, seen, behind } = bestSide(places),
      most = behind.length ? 4 : 16; // it says that this is not all
    if (reach < 12 && !behind.length) fit(boxOf(seen));
    else
      facing(
        (room, eye) => ({ at, zoom: Math.min(zoomOn(seen, at, room, eye), most) }),
        compact() ? 26 : 60, // with a little room for the names
        parseInt(el.style.getPropertyValue('--ctls')) || 46, // the buttons of the map itself stand in this much of the right side
      );
    return behind;
  }
  /* Turns the globe to one of its sides. how(room, eye): gives { at, zoom }, see zoomOn(). edge: pixels to keep free all around, right:
     and some more there. */
  function facing(how, edge, right = 0) {
    P.tilt.free();
    shows(null);
    travel(() => {
      const phone = compact(),
        // on a phone the middle of the globe stands in the middle of what the sheet leaves, also of one that was opened by hand
        p = phone ? free(padding()) : padding(),
        c = phone ? p : P.cover.covered(),
        [w, t] = [box.clientWidth, box.clientHeight],
        [x, y] = [(w + p.left - p.right) / 2, (t + p.top - p.bottom) / 2], // where the middle of the globe stands
        room = {
          left: x - c.left,
          right: w - c.right - right - x,
          top: y - c.top,
          bottom: t - Math.max(c.bottom, p.bottom) - y,
        },
        air = phone ? edge : Math.min(edge, w * 0.05),
        clear = Object.fromEntries(Object.entries(room).map(([k, n]) => [k, Math.max(phone ? 24 : 70, n - air)])),
        { at, zoom } = how(clear, eyeAt(map, t)),
        center = [at.lon, at.lat];
      if (compact()) making = p;
      takeOff(() => map.flyTo({ center, zoom, bearing: 0, padding: p, duration: 1600 }));
      goingTo(center, zoom, 0);
    }, true);
  }
  /* The flight under way, so that it can be started again. A map whose screen is not shown yet, as right after it was built, has
     no size: a flight would lead to the wrong place or end when the size comes. And until its style is there it does not know that the
     Earth is round. So a flight waits for both. */
  let trip = null,
    held = false, // it waits
    styled = false,
    starting = false;
  map.once('style.load', () => {
    styled = true;
    if (held) trip?.();
  });
  /* several: it shows more than one thing, and all of them stay in what the sheet of a phone leaves free. */
  function travel(run, several = false) {
    beside = null;
    const again = () => travel(run, several);
    trip = () => {
      held = !box.clientWidth || !styled;
      if (held) return;
      // the list of a board has rules of its own, see padding()
      if (several && compact() && !/^(board)?$/.test(el.dataset.sheet)) beside = { sheet: el.dataset.sheet, again };
      starting = true;
      making = null;
      // shown again just now, the map still has the size it had while it was hidden, and would find no way to fit anything in
      const { clientWidth: w, clientHeight: t } = map.getCanvas();
      if (w !== box.clientWidth || t !== box.clientHeight) map.resize();
      run();
      starting = false;
      if (!map.isMoving()) trip = null; // it was there already, or the reader asked for less movement
    };
    trip.again = again;
    trip();
    // a list that is still being put together covers less than it will: what counts is how much it covers once it has been painted
    if (compact() && el.dataset.sheet === 'board') requestAnimationFrame(() => setTimeout(pad));
  }
  map.on('moveend', () => {
    if (!held && !starting) trip = null; // it has arrived, or somebody has taken hold of the map
  });
  /* Sets out: go() starts the flight. Up close the map is flat, and there it would bend the goal to what a flat map can show: who leaves
     a street to see the Earth from the north would arrive over the equator. So the limits of the flat map are off during such a flight. */
  function takeOff(go) {
    map.stop();
    if (!isPlane()) return go();
    map.setTransformConstrain((center, zoom) => ({ center, zoom }));
    map.once('moveend', () => map.setTransformConstrain(null)); // it has arrived, or somebody has taken hold of the map
    go();
    // who asked for less movement is there already, as well as the flat map could tell. Now it is a globe, and can do it exactly
    if (!map.isMoving() && !isPlane()) go();
  }
  /** A short flight. What will be on screen at the end is fetched at the start. zoom: a number, or a function that says it when the
   *  flight begins. circle: the one it goes to, see circled(). */
  function fly([lon, lat], zoom = map.getZoom(), circle = null, more = {}) {
    // every way from a pole leads to the south, and the map would stop somewhere beside it
    const at = [lon, Math.max(-89.9, Math.min(89.9, lat))];
    P.tilt.free();
    shows(circle);
    const to = () => (typeof zoom === 'function' ? zoom() : zoom);
    soon.go(at, to());
    travel(() => {
      const p = padding(),
        z = to(),
        from = map.getCenter(),
        far = Math.hypot(((at[0] - from.lng + 540) % 360) - 180, at[1] - from.lat);
      if (compact()) making = p;
      const how = {
        center: at,
        zoom: z,
        padding: p,
        duration: Math.min(2400, 700 + 90 * Math.abs(z - map.getZoom()) + 8 * far),
        ...more,
      };
      takeOff(() => map.flyTo(how));
    });
    goingTo(at, to(), more.bearing);
  }
  /** The whole globe, over the Atlantic or over another place, { lng, lat }. */
  function wholeGlobe(over) {
    P.bar.leap();
    P.tilt.free(true);
    shows(null);
    travel(() => {
      const p = padding(),
        to = { ...start(), ...(over && { center: [over.lng, Math.max(-60, Math.min(60, over.lat))] }) },
        lat = to.center[1];
      to.zoom = wholeZoom(p, lat);
      if (compact()) making = p;
      fitted = sizeAt(to.zoom, lat);
      takeOff(() => map.flyTo({ ...to, padding: p, duration: 1500 }));
      goingTo(to.center, to.zoom, 0);
    });
  }
  /* Goes to a view that an address describes, unless the map shows it already. A map that has only just set out for somewhere else still
     looks as if it did. */
  function see({ lat, lon, zoom, bearing }) {
    const c = map.getCenter(),
      turned = Math.abs(((((map.getBearing() - bearing) % 360) + 540) % 360) - 180);
    if (!trip && Math.abs(zoom - map.getZoom()) < 0.06 && km(c.lat, c.lng, lat, lon) < 400 / 2 ** zoom && turned < 1) return;
    fly([lon, lat], zoom, null, { bearing });
  }
  return {
    fly,
    fit,
    fitAll,
    wholeGlobe,
    see,
    circled,
    shows,
    leave,
    thisView,
    pad,
    padding,
    isWhole,
    /** Whether several places stand beside the sheet that is open on a phone. */
    beside: () => !!beside,
    /** Whether the map is on its way somewhere. */
    going: () => !!trip,
    /** A phone goes back to its list: the map shows again what it showed with it. */
    listAgain() {
      const back = (peeps() && before) || (round && circled);
      before = null;
      back ? back() : pad();
    },
    /** This is another list, so there is no way back. */
    anotherList: () => (before = null),
    /** The map has another size. */
    resized: () => (held ? trip?.() : pad()),
    /** The map is on screen again. Who was away for a moment only comes back to a map of the same size, and nobody hears of a new one. */
    shown: () => held && box.clientWidth && trip?.(),
  };
}
