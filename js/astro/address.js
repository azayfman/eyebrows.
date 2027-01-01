// The address of something in the Universe: #/astro/universe/<id>, and after that the moment when it is not simply now, as in
// #/astro/universe/1P%2FHalley/2061-07-28T12:00Z. Times there are world time, or the same link would show two people two skies.
const HASH = /^#\/astro\/universe(?:\/(.*))?$/,
  MOMENT = /^(\d{4}-\d\d-\d\d)(?:T(\d\d:\d\d)Z?)?$/,
  plain = s => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
/** id: of a thing, or nothing. t: a moment in milliseconds, or nothing for now. */
export const write = (id, t) =>
  '#/astro/universe' +
  (id ? '/' + encodeURIComponent(id) : '') +
  (t != null && id ? `/${new Date(t).toISOString().slice(0, 16)}Z` : '');
/** What an address says: { id, t }, both null when it does not say it. An address of something else gives null. */
export function read(hash) {
  const m = HASH.exec(hash);
  if (!m) return null;
  const parts = (m[1] || '').split('/').map(plain),
    when = parts.length > 1 && MOMENT.exec(parts.at(-1)),
    t = when ? Date.parse(`${when[1]}T${when[2] || '12:00'}Z`) : NaN,
    good = Number.isFinite(t);
  // a slash in a name is normally written as %2F, but links made by hand may have it as it is
  return { id: (good ? parts.slice(0, -1) : parts).join('/') || null, t: good ? t : null };
}
