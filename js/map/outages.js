const region = new Intl.DisplayNames('en', { type: 'region' }),
  // where the browser's name is not the one used on the map
  OWN = {
    CD: 'DR Congo',
    CG: 'Republic of the Congo',
    CI: 'Ivory Coast',
    HK: 'Hong Kong',
    MM: 'Myanmar',
    MO: 'Macau',
    PS: 'Palestine',
    TR: 'Turkey',
  };
/**
 * Internet outages of whole countries, from the drops IODA measured. Only what shows in the routes of the networks or in their
 * answers to test signals counts, and only when it lasted an hour or shows in both. When many countries drop at the same moment
 * the fault is with the measuring.
 */
export function cuts(rows, now = Date.now() / 1e3) {
  const l = rows
      .filter(x => ['bgp', 'ping-slash24'].includes(x.datasource) && /^country\/[A-Z]{2}$/.test(x.location))
      .sort((a, b) => a.start - b.start),
    many = new Map(),
    out = [];
  for (const x of l) {
    const k = x.datasource + Math.floor(x.start / 1800);
    many.set(k, (many.get(k) || new Set()).add(x.location));
  }
  for (const x of l) {
    if (many.get(x.datasource + Math.floor(x.start / 1800)).size > 5) continue;
    const cc = x.location.slice(8),
      end = x.start + x.duration,
      same = out.find(o => o.cc === cc && x.start < o.end + 3 * 3600);
    if (same) {
      same.end = Math.max(same.end, end);
      same.by.add(x.datasource);
    } else out.push({ cc, start: x.start, end, by: new Set([x.datasource]) });
  }
  return out
    .filter(o => o.start > now - 7 * 86400 && (o.end - o.start >= 3600 || o.by.size > 1))
    .map(o => {
      const h = Math.round((o.end - o.start) / 3600),
        going = o.end > now - 1800;
      return {
        id: `${o.cc}${o.start}`,
        title: `Internet outage measured in ${OWN[o.cc] || region.of(o.cc)}`,
        at: o.start * 1e3,
        cc: [o.cc],
        source: 'IODA',
        kind: 'Internet outage',
        text: `${o.by.size > 1 ? 'Routes of its networks disappeared and fewer computers answered' : o.by.has('bgp') ? 'Routes of its networks disappeared' : 'Fewer computers answered test signals'}, ${going ? 'still going on after' : 'for'} ${h > 48 ? `${Math.round(h / 24)} days` : h > 1 ? `${h} hours` : 'about an hour'}. The measurement does not say why, and part of the country may be affected.`,
        links: [['IODA', `https://ioda.inetintel.cc.gatech.edu/country/${o.cc}`]],
      };
    });
}
