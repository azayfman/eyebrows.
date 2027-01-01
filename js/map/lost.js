// Says it when pictures of the map do not arrive.
import { set } from '../core/dom.js';
import { LAYERS } from './layers.js';

const WHAT = {
  sat: 'the satellite photo',
  osm: 'roads, borders and names',
  dem: 'the mountains',
  relief: 'the elevation shading',
};
/** notice: where it says so. */
export function lostPictures(map, notice) {
  const lost = {},
    names = () =>
      Object.keys(lost)
        .filter(k => lost[k] > 3)
        .map(k => WHAT[k] || LAYERS[k.slice(2)]?.name || k);
  const tell = () => {
    const l = names();
    notice.hidden = !l.length;
    if (l.length)
      set(notice, `Part of the map is not arriving: ${l.join('; ')}. Check your connection, or move the map to try again.`);
  };
  map.on('error', e => {
    console.debug('map:', e.error?.message);
    // 404 only means that there is no picture of that spot
    if (!e.sourceId || e.sourceId.startsWith('P-') || e.error?.status === 404 || e.error?.name === 'AbortError') return;
    // one lost square is no news, unless it is so large that it covers the screen
    lost[e.sourceId] = (lost[e.sourceId] || 0) + (e.tile && map.getZoom() - e.tile.tileID.canonical.z < 1 ? 1 : 4);
    tell();
  });
  map.on('sourcedata', e => {
    if (!lost[e.sourceId] || !e.tile || e.tile.state !== 'loaded') return;
    delete lost[e.sourceId];
    tell();
  });
  return {
    /** What is missing now, in words. */
    names,
    /** This source was taken off the map. */
    forget(id) {
      delete lost[id];
      tell();
    },
  };
}
