// What is drawn around the chosen thing: a ring, the way it came and where it may be by now, or the whole of a long one.
import { dest } from '../core/geo.js';

/** D: what draws on the map. */
export function tracer(D) {
  const pin = at =>
    D.single('pin', at ? [D.point(at, {})] : [], {
      type: 'circle',
      paint: { 'circle-radius': 15, 'circle-color': '#0000', 'circle-stroke-color': '#c99bff', 'circle-stroke-width': 3 },
    });
  /* A line in pieces that do not cross the edge of the map. */
  const cut = t => {
    const seg = [[]];
    (t || []).forEach((p, i) => {
      if (i && Math.abs(p[0] - t[i - 1][0]) > 180) seg.push([]);
      seg.at(-1).push(p);
    });
    return seg.filter(s => s.length > 1);
  };
  function trail(t) {
    const coordinates = cut(t);
    D.single(
      'track',
      coordinates.length ? [{ type: 'Feature', geometry: { type: 'MultiLineString', coordinates }, properties: {} }] : [],
      { type: 'line', paint: { 'line-color': '#e6d9ff', 'line-width': 1.6, 'line-dasharray': [2, 2] } },
    );
  }
  /* An aircraft: where it was heard so far, up to where it is now, and dashed where its flight usually goes. */
  function flight(d, at) {
    const { seen = [], usual = [] } = d?.way?.() || {},
      shape = l => cut(l).map(s => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: s }, properties: {} })),
      paint = { 'line-color': '#f4ecff', 'line-opacity': 0.9 };
    D.single('usual', shape(usual), { type: 'line', paint: { ...paint, 'line-width': 1.4, 'line-dasharray': [3, 3] } });
    D.single('flown', shape(seen.length && at ? [...seen, at] : []), {
      type: 'line',
      paint: { ...paint, 'line-width': 2.6 },
    });
  }
  /* The whole of a long thing, such as a cable, in a light line with a dark edge. */
  function light(l) {
    const f = l?.length ? [{ type: 'Feature', geometry: { type: 'MultiLineString', coordinates: l }, properties: {} }] : [],
      layout = { 'line-cap': 'round', 'line-join': 'round' };
    D.single('lit-edge', f, { type: 'line', layout, paint: { 'line-color': '#1b0f2e', 'line-width': 8, 'line-opacity': 0.8 } });
    D.single('lit', f, { type: 'line', layout, paint: { 'line-color': '#f4ecff', 'line-width': 3.6 } });
  }
  /* How far a thing can have moved since it was seen. Around the poles a circle is no circle on the map, so none is drawn there. */
  function reach(at, km) {
    const ok = at && km && Math.abs(at[1]) + km / 111 < 85,
      ring = Array.from({ length: 73 }, (_, i) => dest(at?.[1], at?.[0], i * 5, km)),
      f = ok ? [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} }] : [];
    D.single('reach', f, { type: 'fill', paint: { 'fill-color': '#e6d9ff', 'fill-opacity': 0.09 } }, 'slot-area');
    D.single(
      'reach-l',
      f,
      { type: 'line', paint: { 'line-color': '#e6d9ff', 'line-width': 1, 'line-opacity': 0.5, 'line-dasharray': [3, 3] } },
      'slot-area',
    );
  }
  return { pin, trail, flight, light, reach };
}
