// A shadow drawn on the map of Geoint, from the foot of an object to the tip of its shadow. Both points can be moved afterwards.
import { h, set, btn } from '../core/dom.js';
import { leg, movable } from '../map/measure.js';

/**
 * X: the desk. changed({ dir, m }) is told when the shadow is drawn or moved: where it points, in degrees from true north, and how
 * long it is in metres. Gives { el: the buttons, foot: [lat, lon] or null, show, hide, still, forget }.
 */
export function drawnShadow(X, changed) {
  let pts = [], // [lon, lat] of the foot and of the tip
    on = false, // waits for a press on the map
    ours = null; // the map on which the points can be moved
  const el = h('div', { class: 'row' }),
    done = () => pts.length === 2;
  function paint(points = pts) {
    const shape = (type, coordinates) => ({ type: 'Feature', properties: {}, geometry: { type, coordinates } });
    X.src(
      'drawn',
      [...(points.length > 1 ? [shape('LineString', points)] : []), ...points.map(p => shape('Point', p))],
      points.length > 0 && [
        // thin, so that the worked out shadow can be seen under it
        { id: 'drawn-edge', type: 'line', paint: { 'line-color': '#0b0910', 'line-width': 4 } },
        { id: 'drawn', type: 'line', paint: { 'line-color': '#7df0c9', 'line-width': 2 } },
        {
          id: 'drawnp',
          type: 'circle',
          filter: ['==', ['geometry-type'], 'Point'],
          paint: { 'circle-color': '#7df0c9', 'circle-radius': 5, 'circle-stroke-color': '#0b0910', 'circle-stroke-width': 2 },
        },
      ],
    );
  }
  const tell = () => {
    const { km, az } = leg(...pts);
    if (km > 0) changed({ dir: az, m: km * 1e3 });
  };
  const buttons = () =>
    set(
      el,
      btn(on ? 'Stop drawing' : done() ? 'Draw it again' : 'Draw the shadow on the map', () => (on ? stop() : start()), 'sm'),
      done() && btn('Take it off the map', () => (forget(), changed(null)), 'sm'),
    );
  function start() {
    pts = [];
    paint();
    if (ours !== X.map()) {
      ours = X.map();
      X.movable(
        movable(
          ours,
          () => shown && !X.measuring() && pts, // or nobody could measure from the foot of the object
          () => {
            paint();
            if (done()) tell();
          },
        ),
      );
    }
    on = true;
    buttons();
    ask();
  }
  const ask = () =>
    X.press(
      (lat, lon) => {
        pts.push([lon, lat]);
        paint();
        if (!done()) return ask();
        stop();
        tell();
      },
      pts.length ? 'Now the tip of its shadow.' : 'Zoom in, then press where the object stands on the ground.',
      stop,
    );
  /** Ends the drawing. Half a shadow goes. */
  function stop() {
    if (!on) return;
    on = false;
    X.press(null);
    if (!done()) {
      pts = [];
      paint();
    }
    buttons();
  }
  let shown = false; // the part of the desk it belongs to is open
  function forget() {
    stop();
    pts = [];
    paint();
    buttons();
  }
  buttons();
  return {
    el,
    forget,
    still: stop,
    get foot() {
      return done() ? [pts[0][1], pts[0][0]] : null;
    },
    show() {
      shown = true;
      if (done()) paint();
    },
    hide() {
      stop();
      shown = false;
      if (pts.length) paint([]);
    },
  };
}
