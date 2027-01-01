import { csv, day, download, keepFile, modal, h, plural, toast } from '../core/dom.js';
import { idb, casesOpen } from '../core/store.js';
import { proofText } from './proof.js';
import * as G from './model.js';
import { KINDS, kindName } from './model.js';
import { detailKey, given } from './kinds.js';
import { evidenceOf, pack, unpack } from './evidence.js';
import { addEvidence, askOne, copied, isAll, openAll } from './copies.js';
import { kml } from './onmap.js';
import { isMore, load } from '../backup.js';
// The case in files: a full copy with its evidence, spreadsheets, and formats other graph programs read.
const file = c =>
  c.id +
  (c.name
    ? '-' +
      c.name
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40)
    : '');
/** The case as it goes into a file of its own: what was deleted and what was still running stay here. */
const clean = c => JSON.stringify({ ...c, bin: [], jobs: [] }, null, 1);
/* Details in one cell or text: “Founded: 2009; Country: Malta”. What would look like the next detail is written with signs that look the
   same and are not, so that the same details come out again. */
const SIGN = cut => (cut === '\n' ? '\u2028' : ';\u00a0');
const details = (facts, cut) =>
  Object.entries(facts || {})
    .map(([k, v]) => `${k.replaceAll(':', ':\u2060')}: ${String(v).replaceAll(cut, SIGN(cut))}`)
    .join(cut);
/** The same as { Founded, Country } again. In files from before there were such signs, what has no name goes on with the one before. */
export function detailsIn(t, cut) {
  const out = {},
    plain = s => s.replaceAll(SIGN(cut), cut);
  let k;
  for (const p of String(t || '').split(cut)) {
    const m = /^((?:[^:\n]|:\u2060){1,200}): ?([^]*)$/.exec(p);
    if (m && m[1].trim()) out[(k = detailKey(m[1].trim().replaceAll(':\u2060', ':')))] = plain(m[2]);
    else if (k) out[k] += cut + plain(p);
  }
  return out;
}
const iso = t => (t ? new Date(t).toISOString().slice(0, 19) + 'Z' : '');

/* ---- spreadsheets ---- */
/** Every item as a row. Each detail gets a column of its own; the rarest are put together in one. */
export function itemRows(c) {
  const many = new Map();
  for (const n of c.nodes) for (const k of Object.keys(n.facts)) many.set(k, (many.get(k) || 0) + 1);
  const keys = [...many].sort((a, b) => b[1] - a[1]).map(x => x[0]),
    own = keys.slice(0, 60),
    rest = new Set(keys.slice(60)),
    links = new Map(),
    odd = G.unsure(c);
  for (const e of c.edges) for (const i of [e.a, e.b]) links.set(i, (links.get(i) || 0) + 1);
  return [
    [
      'ID',
      'Kind',
      'Name',
      'Links',
      'Sources',
      'Added (UTC)',
      'Latitude',
      'Longitude',
      'Watched',
      'Hidden',
      'Page',
      'Note',
      'Evidence',
      ...own,
      ...(rest.size ? ['Other details'] : []),
      'Shares only a name',
    ],
    ...c.nodes.map(n => [
      n.id,
      kindName(n.kind),
      n.label,
      links.get(n.id) || 0,
      G.sources(n).join('; '),
      iso(n.at),
      n.lat ?? '',
      n.lon ?? '',
      c.targets.includes(n.id) ? 'Yes' : '',
      n.hide ? 'Yes' : '',
      n.url || '',
      n.note || '',
      proofText(n),
      ...own.map(k => n.facts[k] ?? ''),
      ...(rest.size ? [details(Object.fromEntries(Object.entries(n.facts).filter(([k]) => rest.has(k))), '; ')] : []),
      odd.has(n.id) ? 'Yes, not confirmed' : '',
    ]),
  ];
}
export function linkRows(c) {
  const by = new Map(c.nodes.map(n => [n.id, n]));
  return [
    [
      'From',
      'Link',
      'To',
      'How sure',
      'Sources',
      'Details',
      'Evidence',
      'Added (UTC)',
      'No longer listed since (UTC)',
      'From ID',
      'To ID',
    ],
    ...c.edges.map(e => [
      by.has(e.a) ? G.nameOf(by.get(e.a)) : '',
      e.label,
      by.has(e.b) ? G.nameOf(by.get(e.b)) : '',
      G.sureOf(e),
      G.sources(e).join('; '),
      details({ ...e.facts, ...(e.note && { Note: [e.note, e.facts?.Note].filter(Boolean).join('\n') }) }, '; '),
      proofText(e),
      iso(e.at),
      iso(e.gone),
      e.a,
      e.b,
    ]),
  ];
}

/* ---- other graph programs ---- */
// characters that are not allowed in XML at all
const NOXML =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
const x = s =>
  String(s ?? '')
    .replace(NOXML, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/[\n\t]/g, c => `&#${c.charCodeAt(0)};`); // else a reader makes blanks of them inside an attribute
const NODE = [
    ['kind', 'string', n => kindName(n.kind)],
    ['sources', 'string', n => G.sources(n).join('; ')],
    ['details', 'string', n => details(n.facts, '\n')],
    ['note', 'string', n => n.note],
    ['page', 'string', n => n.url],
    ['latitude', 'double', n => n.lat],
    ['longitude', 'double', n => n.lon],
    ['added', 'string', n => iso(n.at)],
  ],
  EDGE = [
    ['sure', 'string', e => G.sureOf(e)],
    ['sources', 'string', e => G.sources(e).join('; ')],
    ['details', 'string', e => details(e.facts, '; ')],
    ['note', 'string', e => e.note],
    ['no_longer_listed', 'string', e => iso(e.gone)],
  ];
/** GEXF 1.3, for Gephi and others. */
export function gexf(c) {
  const vals = (l, o) => {
      const t = l.map(([, , f], i) => (given(f(o)) ? `<attvalue for="${i}" value="${x(f(o))}"/>` : '')).join('');
      return t && `<attvalues>${t}</attvalues>`;
    },
    attrs = (cls, l) =>
      `<attributes class="${cls}">${l.map(([k, t], i) => `<attribute id="${i}" title="${k}" type="${t}"/>`).join('')}</attributes>`,
    rgb = s => {
      const v = /^#([\da-f]{6})/i.exec(s)?.[1] || 'a7b4cf';
      return `<viz:color r="${parseInt(v.slice(0, 2), 16)}" g="${parseInt(v.slice(2, 4), 16)}" b="${parseInt(v.slice(4, 6), 16)}"/>`;
    };
  return `<?xml version="1.0" encoding="UTF-8"?>
<gexf xmlns="http://gexf.net/1.3" xmlns:viz="http://gexf.net/1.3/viz" version="1.3">
<meta lastmodifieddate="${new Date().toISOString().slice(0, 10)}"><creator>Highbrow</creator><description>${x(c.name || c.id)}</description></meta>
<graph defaultedgetype="directed">
${attrs('node', NODE)}
${attrs('edge', EDGE)}
<nodes>
${c.nodes
  .map(
    n =>
      `<node id="${x(n.id)}" label="${x(n.label)}">${vals(NODE, n)}${rgb(n.color || KINDS[n.kind][1])}<viz:position x="${n.x.toFixed(1)}" y="${(-n.y).toFixed(1)}"/></node>`,
  )
  .join('\n')}
</nodes>
<edges>
${c.edges
  .map(
    e =>
      `<edge id="${x(e.id)}" source="${x(e.a)}" target="${x(e.b)}" label="${x(e.label)}" weight="${e.c}">${vals(EDGE, e)}</edge>`,
  )
  .join('\n')}
</edges>
</graph>
</gexf>
`;
}
/** GraphML, for yEd, Cytoscape, Maltego and others. */
export function graphml(c) {
  const N = [['label', 'string', n => n.label], ...NODE],
    E = [['label', 'string', e => e.label], ...EDGE],
    keys = (p, l) => l.map(([k, t]) => `<key id="${p}_${k}" for="${p}" attr.name="${k}" attr.type="${t}"/>`).join('\n'),
    vals = (p, l, o) => l.map(([k, , f]) => (given(f(o)) ? `<data key="${p}_${k}">${x(f(o))}</data>` : '')).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<graphml xmlns="http://graphml.graphdrawing.org/xmlns">
${keys('node', N)}
${keys('edge', E)}
<graph id="${x(c.id)}" edgedefault="directed">
${c.nodes.map(n => `<node id="${x(n.id)}">${vals('node', N, n)}</node>`).join('\n')}
${c.edges.map(e => `<edge id="${x(e.id)}" source="${x(e.a)}" target="${x(e.b)}">${vals('edge', E, e)}</edge>`).join('\n')}
</graph>
</graphml>
`;
}

/* ---- saving ---- */
/** What can be saved, as entries for a menu. picture: gives the graph as an image. */
export async function saveMenu(c, picture) {
  const n = (await evidenceOf(c.id).catch(() => [])).length,
    save = (name, data, type) => download(name, data, type),
    guard = f => () =>
      Promise.resolve()
        .then(f)
        .catch(e => toast(e.message, 'bad'));
  return [
    { head: 'The whole case' },
    {
      t: n ? 'Full copy with evidence' : 'Full copy',
      s: n ? `ZIP, ${plural(n, 'file')}` : 'ZIP',
      run: guard(async () => {
        toast('Preparing the copy…');
        await G.flush(); // so that the file says when the case last changed
        const blob = await pack(c.id, [
          ['case.json', clean(c)],
          ['items.csv', csv(itemRows(c))],
          ['links.csv', csv(linkRows(c))],
        ]);
        if (!(await keepFile(file(c) + '.zip', blob))) return toast('Nothing was saved.');
        copied(c);
        toast('Saved. “Open a file” puts this copy back, evidence included.');
      }),
    },
    {
      t: 'Case without evidence files',
      s: 'JSON',
      run: guard(async () => {
        await G.flush();
        if (!(await keepFile(file(c) + '.json', new Blob([clean(c)], { type: 'application/json' }))))
          return toast('Nothing was saved.');
        if (!n) copied(c);
        toast(n ? `Saved without the ${plural(n, 'evidence file')} of this case. The full copy has them.` : 'Saved');
      }),
    },
    { head: 'For other programs' },
    { t: 'Items as a spreadsheet', s: 'CSV', run: guard(() => save(file(c) + '-items.csv', csv(itemRows(c)), 'text/csv')) },
    { t: 'Links as a spreadsheet', s: 'CSV', run: guard(() => save(file(c) + '-links.csv', csv(linkRows(c)), 'text/csv')) },
    {
      t: 'Places for Google Earth',
      s: 'KML',
      run: guard(() => save(file(c) + '.kml', kml(c), 'application/vnd.google-earth.kml+xml')),
    },
    { t: 'Graph for Gephi', s: 'GEXF', run: guard(() => save(file(c) + '.gexf', gexf(c), 'application/xml')) },
    { t: 'Graph for yEd, Cytoscape', s: 'GraphML', run: guard(() => save(file(c) + '.graphml', graphml(c), 'application/xml')) },
    picture && {
      t: 'Picture of the graph',
      s: 'PNG',
      run: guard(async () => save(file(c) + '.png', await picture(), 'image/png')),
    },
  ].filter(Boolean);
}

/** A name that tells a second copy of a case from the first. */
export async function copyName(c) {
  const names = new Set((await G.cases()).map(x => x.name)),
    own = c.name || 'Unnamed investigation';
  let name = `${own} (copy)`;
  for (let i = 2; names.has(name); i++) name = `${own} (copy ${i})`;
  return name;
}

/* ---- opening ---- */
const isTable = f => /\.(csv|tsv|tab|txt|graphml|gexf|xml|xlsx?|ods|numbers)$/i.test(f.name);
/** What can be chosen. A phone does not know most of these endings and would not let anybody press such a file. */
export const OPENS = matchMedia('(pointer: coarse)').matches
  ? ''
  : '.json,.zip,.csv,.tsv,.tab,.txt,.graphml,.gexf,.xml,.xlsx,.ods';
const NOTCASE = 'This file is not a saved investigation.';
/**
 * Opens a case from a .json file or from a full copy (.zip) with its evidence, or brings a table or a graph file into a case. Gives
 * false when the person kept the open case. f: a file, or several tables that belong together.
 */
export async function openFile(f) {
  const l = [f].flat();
  if (l.length && l.every(isTable)) {
    await casesOpen();
    return (await import('./intake.js')).intake(l);
  }
  if (l.length > 1) throw new Error('Open one case at a time. Only tables and graph files can be chosen together.');
  [f] = l;
  const zipped = /\.zip$/i.test(f.name) || f.type.includes('zip');
  let files = [],
    bad = [],
    text;
  if (zipped) {
    const z = await unpack(f);
    if (isMore(z.all)) return load(z.all, (all, tell) => openAll(all, tell, f.name));
    if (isAll(z.all)) return openAll(z.all, undefined, f.name);
    ({ files, bad } = z);
    text = z.text;
    if (!text) throw new Error('This ZIP file holds no saved investigation. Evidence alone can be opened in the Evidence room.');
  } else text = await f.text();
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error(NOTCASE);
  }
  if (!Array.isArray(o?.nodes) || !Array.isArray(o?.edges)) throw new Error(NOTCASE);
  await casesOpen();
  // the same copy opened twice must not make look-alike cases
  await G.flush();
  const was = typeof o.id === 'string' && o.id ? await idb.get('cases', o.id) : null,
    here = was && !was.dropped ? was : null,
    same = !!here && G.alike(here, o),
    how = here && !same ? await askOne(o, here) : 'new';
  if (!how) return false;
  if (same || how === 'instead') {
    if (how === 'instead') await G.putCase(o, how, f.name);
    if (G.M.c.id !== here.id && !(await G.open(here.id))) return false;
  } else if (!(await G.load(how === 'both' ? { ...o, name: await copyName(o) } : o, f.name))) return false;
  await G.flush();
  const id = G.M.c.id,
    lost = await addEvidence(files, id),
    kept = files.length - lost.length;
  // a copy without its evidence, of a case whose files are in this browser, also when that one is in the bin: they belong to both
  if (was && id !== was.id) lost.push(...(await G.copyFiles(was.id, id, { only: G.shasIn(G.M.c) })));
  if (!same || bad.length)
    G.log(
      `Opened from ${f.name}: ${plural(G.M.c.nodes.length, 'item')}${zipped ? `, ${plural(kept, 'evidence file')}` : ''}${bad.length ? `. Not intact: ${bad.join(', ')}` : ''}`,
      bad.length > 0,
      true,
    );
  if (bad.length || lost.length)
    modal(
      'Not everything came through',
      bad.length > 0 && [
        h(
          'p',
          'These files do not match the fingerprint that was written down when they were saved, so they were changed or damaged since:',
        ),
        h(
          'ul',
          bad.map(b => h('li', b)),
        ),
      ],
      lost.length > 0 && [
        h('p', 'These files did not fit in this browser’s storage:'),
        h(
          'ul',
          lost.map(b => h('li', b)),
        ),
      ],
    );
  else
    toast(
      same
        ? `“${G.M.c.name || id}” is here already, and the file says the same. This is the one you have.`
        : `Opened “${G.M.c.name || id}”${zipped ? ` with ${plural(files.length, 'evidence file')}. All fingerprints fit.` : `, saved ${day(o.updated)}.`}`,
    );
  return true;
}
