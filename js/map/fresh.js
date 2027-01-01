import { get } from '../core/net.js';
// Pictures of the last days from the two Sentinel satellites of the European Union, up to 10 metres a dot: photos, and radar,
// which also sees at night and through clouds. Microsoft's Planetary Computer finds them and cuts them into map tiles.
const PC = 'https://planetarycomputer.microsoft.com/api/',
  MOSAIC = PC + 'data/v1/mosaic/',
  SRC = 'Microsoft Planetary Computer',
  CLEAR = 15; // a photo counts as clear up to this share of clouds, in per cent
export const FRESH = {
  photo: {
    set: 'sentinel-2-l2a',
    days: 120, // where winters are grey, it takes this long to find a clear one
    minzoom: 9, // the service draws nothing from further away
    look: 'assets=visual&asset_bidx=visual%7C1,2,3&nodata=0',
  },
  radar: {
    set: 'sentinel-1-rtc',
    days: 30,
    minzoom: 8,
    look: 'assets=vv&rescale=0,0.6&color_formula=gamma%20R%201.8',
  },
};
const since = days => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10) + 'T00:00:00Z',
  sharp = () => (devicePixelRatio > 1.3 ? '@2x' : '@1x'),
  tile = (path, K, more = '') =>
    `${PC}data/v1/${path}/tiles/WebMercatorQuad/{z}/{x}/{y}${sharp()}?collection=${K.set}${more}&${K.look}&format=webp`,
  credit = () => `Contains modified Copernicus Sentinel data ${new Date().getUTCFullYear()}, ${SRC}`;

/** The number of a map put together from the newest pictures everywhere. Asked for once in some hours. */
async function mosaic(K) {
  const is = (op, property, value) => ({ op, args: [{ property }, value] }),
    j = await get(MOSAIC + 'register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        collections: [K.set],
        'filter-lang': 'cql2-json',
        filter: {
          op: 'and',
          args: [
            is('=', 'collection', K.set),
            is('>=', 'datetime', since(K.days)),
            ...(K === FRESH.photo ? [is('<=', 'eo:cloud_cover', CLEAR)] : []),
          ],
        },
        sortby: [{ field: 'datetime', direction: 'desc' }],
      }),
      ttl: 6 * 36e5,
      src: SRC,
    });
  if (!/^[\w.-]+$/.test(j.searchid || '')) throw new Error('The picture service gave no map');
  return j.searchid;
}
/**
 * The newest pictures of one spot, the newest first: [{ id, at, cloud, box }]. cloud: how much of the whole picture is clouds, in
 * per cent. clear: only those with few. around: a moment in ms; then those of so many days before and after it.
 */
export async function picturesOf(kind, lat, lon, { signal, days = 60, most = 30, clear, around } = {}) {
  const K = FRESH[kind],
    j = await get(
      `${PC}stac/v1/search?` +
        new URLSearchParams({
          collections: K.set,
          intersects: JSON.stringify({ type: 'Point', coordinates: [+lon.toFixed(4), +lat.toFixed(4)] }),
          datetime: around
            ? [around - days * 864e5, around + (days + 1) * 864e5]
                .map(t => new Date(t).toISOString().slice(0, 19) + 'Z')
                .join('/')
            : since(days) + '/..',
          sortby: '-datetime',
          limit: most,
          fields: 'id,bbox,properties.datetime,properties.eo:cloud_cover,-links,-assets,-geometry',
          ...(clear && { query: JSON.stringify({ 'eo:cloud_cover': { lte: CLEAR } }) }),
        }),
      { signal, ttl: 6e5, src: SRC },
    );
  return j.features.map(f => ({
    kind,
    id: f.id,
    at: Date.parse(f.properties.datetime),
    cloud: f.properties['eo:cloud_cover'],
    box: f.bbox,
  }));
}
/* What the makers of the photos found at each dot of 20 metres, by the numbers of their own map of it (the "SCL" layer). */
const GROUND = { 0: 'nothing', 3: 'shadow', 8: 'cloud', 9: 'cloud', 10: 'thin' };
/** What one photo shows at a spot: 'clear', 'cloud', 'thin' (a veil of cloud), 'shadow' (of a cloud) or 'nothing' (outside of it). */
export async function groundAt(x, lat, lon, { signal } = {}) {
  const j = await get(
    `${PC}data/v1/item/point/${lon.toFixed(5)},${lat.toFixed(5)}?collection=${FRESH.photo.set}&item=${encodeURIComponent(x.id)}&assets=SCL`,
    { signal, ttl: 864e5, src: SRC },
  );
  if (!Number.isFinite(j.values?.[0])) throw new Error('No answer about this spot');
  return GROUND[j.values[0]] || 'clear';
}
/** One of those pictures, as a source for a map. */
export const pictureSource = x => ({
  type: 'raster',
  tiles: [tile('item', FRESH[x.kind], '&item=' + encodeURIComponent(x.id))],
  tileSize: 256,
  minzoom: FRESH[x.kind].minzoom,
  maxzoom: 14,
  attribution: credit(),
});
/** For the map: the newest pictures everywhere, with the date of the newest one in the middle of the view. */
export async function freshView(kind, bounds, zoom, { signal } = {}) {
  const K = FRESH[kind],
    c = bounds.getCenter().wrap(),
    [id, l] = await Promise.all([
      mosaic(K),
      picturesOf(kind, c.lat, c.lng, { signal, days: K.days, most: 1, clear: kind === 'photo' }).catch(e => {
        if (e.name === 'AbortError') throw e;
        return null;
      }),
    ]);
  return {
    type: 'raster',
    tiles: [tile('mosaic/' + id, K)],
    frame: id,
    minzoom: K.minzoom,
    maxzoom: 14,
    opacity: 1,
    attribution: credit(),
    mode: 'live',
    updated: Date.now(),
    source: SRC,
    url: 'https://planetarycomputer.microsoft.com/dataset/' + K.set,
    taken: l?.[0]?.at,
    lost: !l, // the date could not be asked
    days: K.days,
  };
}
