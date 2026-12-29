import { snap } from '../core/net.js';
import { LAYERS } from './layers.js';
// The "Happening now" lists: one common shape { title, at, source, lat, lon, links, kind }.
const fromLayer = async (id, source, keep = () => true) => {
  const d = await LAYERS[id].load();
  return Array.from({ length: Math.min(d.n, 1500) }, (_, i) => ({ ...d.get(i), lat: d.lat[i], lon: d.lon[i], source })).filter(
    x => x.at && keep(x),
  );
};
const news = async k =>
  (await snap('news')).data
    .filter(x => !k || k.includes(x.k))
    .map(x => ({ title: x.t, at: x.at, source: x.s, kind: 'News', text: x.d, links: [['Read', x.u]] }));
export const FEEDS = {
  gdacs: () => fromLayer('gdacs', 'GDACS'),
  quakes: (min = 5) => fromLayer('quakes', 'USGS', x => +x.title.slice(2, 5) >= min),
  who: () =>
    fromLayer('who', 'WHO').then(l =>
      l.map(x => ({
        ...x,
        title: x.text
          .split('\n')[0]
          .slice(2)
          .replace(/ \(.*?\)$/, ''),
      })),
    ),
  news: () => news(['world']),
  aid: () => news(['aid']),
  cyber: () => news(['cyber']),
  gdelt: () => fromLayer('gdelt', 'GDELT').then(l => l.slice(0, 80)),
  ransom: async () =>
    (await snap('ransomware')).data.map(r => ({
      title: `${r[0]} named by ${r[1]}`,
      at: r[4],
      source: 'ransomware.live',
      kind: 'Ransomware',
      links: [['ransomware.live', 'https://www.ransomware.live/']],
    })),
  ooni: async () =>
    (await snap('ooni')).data.map(r => ({
      title: r.t,
      at: r.s,
      source: 'OONI',
      kind: 'Censorship',
      links: [['Report', 'https://explorer.ooni.org/findings/' + (r.slug || r.id)]],
    })),
  launches: () => fromLayer('launches', 'Launch Library').then(l => l),
  volcanoes: async () => {
    const s = await snap('volcanoes');
    return s.data.map(v => ({
      title: `${v.n}, ${v.c}`,
      at: Date.parse((v.w || '').split('-').pop().trim() + ' UTC') || s.updated,
      source: 'Smithsonian',
      lat: v.lat,
      lon: v.lon,
      text: v.d,
      kind: 'Volcano',
      links: [['Report', v.u]],
    }));
  },
};
const MIX = {
  world: ['gdacs', 'quakes', 'news'],
  surveillance: ['cyber'],
  internet: ['ransom', 'ooni', 'cyber'],
  earth: ['quakes', 'gdacs', 'volcanoes'],
  economy: ['news'],
  environment: ['gdacs', 'quakes'],
  government: ['gdelt', 'news'],
  humanitarian: ['who', 'aid', 'gdacs'],
};
export async function feed(module) {
  const parts = await Promise.allSettled(MIX[module].map(k => FEEDS[k]())),
    ok = parts.filter(p => p.value);
  if (!ok.length) throw new Error('None of the sources answered.');
  const lists = ok.map(p => p.value.sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 30));
  return lists.flat().sort((a, b) => new Date(b.at) - new Date(a.at));
}
