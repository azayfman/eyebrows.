import { h, set, panel, btn, facts, link, num, when, toast, download, pickFile, copy, table, plural, csv } from '../core/dom.js';
import { idb, persist, saveError } from '../core/store.js';
import * as G from './model.js';
import { M, bus } from './model.js';
import { evidenceOf, listCsv, pack, sha256 } from './evidence.js';
import { PICTURE, alike, boxedCameraData, contains, errorLevels, gist, kindOf, pdfInfo, shrink } from './picture.js';
// Media forensics and the evidence room. Files are read on this device only.
const size = n =>
    n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' kB',
  percent = (n, all) => Math.floor((n / (all || 1)) * 100) + '%';
export function dropZone(text, accept, on, many) {
  const z = h(
    'div',
    {
      class: 'drop',
      role: 'button',
      tabindex: 0,
      onclick: async () => {
        const f = await pickFile(accept, many);
        if (f && (!many || f.length)) on(f);
      },
      onkeydown: e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          z.click();
        }
      },
    },
    text,
  );
  z.ondragover = e => {
    e.preventDefault();
    z.classList.add('over');
  };
  z.ondragleave = () => z.classList.remove('over');
  z.ondrop = e => {
    e.preventDefault();
    z.classList.remove('over');
    const f = [...e.dataTransfer.files];
    if (f.length) on(many ? f : f[0]);
  };
  return z;
}

/* ---- what a picture says about itself ---- */
const AI_WHOLE = 'trainedAlgorithmicMedia',
  AI_PART = 'compositeWithTrainedAlgorithmicMedia';
/** Hints from the data inside a picture: [strong, sentence]. Each says what was seen and what it does not prove. */
function hints(ex, marks) {
  const out = [],
    soft = String(ex?.Software || ex?.CreatorTool || ''),
    took = ex?.DateTimeOriginal,
    saved = ex?.ModifyDate;
  if (marks.has(AI_PART))
    out.push([
      1,
      'A label in the file says that parts of the picture were made or changed with AI. It does not say which parts, and a picture taken with a camera can carry it after a small touch-up.',
    ]);
  else if (marks.has(AI_WHOLE))
    out.push([1, 'A label in the file says that the picture was made by AI. Labels can be added or removed by anyone.']);
  if (marks.has('c2pa'))
    out.push([
      1,
      h(
        'span',
        'The file carries Content Credentials, a signed record of how it was made and changed. This page does not check the signature. ',
        link('Check it there', 'https://contentcredentials.org/verify'),
        ' (you upload the picture to that site).',
      ),
    ]);
  if (/photoshop|gimp|lightroom|snapseed|canva|affinity|firefly|midjourney|dall|pixelmator|facetune|picsart/i.test(soft))
    out.push([
      1,
      `The file names “${soft.slice(0, 80)}” as the program that saved it, which can edit or make pictures. Many photographers use such programs only to sort or crop.`,
    ]);
  if (took instanceof Date && saved instanceof Date && saved - took > 6e4)
    out.push([
      0,
      `The data gives a later date for the last change (${when(saved)}) than for the photo (${when(took)}). Turning or exporting a picture does that too.`,
    ]);
  if (ex?.latitude === 0 && ex?.longitude === 0)
    out.push([0, 'The position is exactly 0, 0. That usually means the camera had none.']);
  if (!marks.size)
    out.push([
      0,
      'No label about AI or editing was found. That proves nothing: most programs add none, and most sites remove them.',
    ]);
  return out;
}
const shotAt = ex =>
  ex.DateTimeOriginal instanceof Date &&
  `${when(ex.DateTimeOriginal)} on the camera’s own clock${ex.OffsetTimeOriginal ? `, UTC${ex.OffsetTimeOriginal}` : ', time zone not given'}`;

export function mediaTab() {
  const out = h('div'),
    cmp = h('div');
  let turn = null, // the file on screen; an answer for an earlier one is dropped
    shown = null;
  async function look(f) {
    const me = (turn = Symbol()),
      mine = () => turn === me,
      step = h('span', 'Reading the file…');
    shown?.close?.(); // a decoded phone photo takes some 50 MB
    shown = null;
    set(out, h('p', { class: 'note', role: 'status' }, h('span', { class: 'spin' }), ' ', step));
    let kind, hash;
    try {
      kind = await kindOf(f);
      hash = await sha256(
        f,
        n => mine() && f.size > 64e6 && (step.textContent = `Working out the fingerprint, ${percent(n, f.size)}…`),
      );
    } catch {
      return (
        mine() &&
        set(out, h('p', { class: 'err' }, 'This file could not be read. It may have been moved or changed. Choose it again.'))
      );
    }
    if (!mine()) return;
    const pic = PICTURE.has(kind),
      F = [
        ['File', f.name],
        ['Size', `${size(f.size)} (${num(f.size)} bytes)`],
        ['Kind', kind || f.type || 'Unknown'],
        ['Last changed', when(f.lastModified) + ', as this device has it'],
        ['SHA-256', h('span', { class: 'mono' }, hash)],
      ],
      warn = []; // [strong, text]
    let ex = null,
      img = null;
    if (pic) {
      step.textContent = 'Opening the picture…';
      try {
        img = await createImageBitmap(f);
        F.push(['Picture', `${num(img.width)} × ${num(img.height)} pixels`]);
      } catch {
        warn.push([
          1,
          kind === 'HEIC'
            ? 'This is an iPhone photo (HEIC). This browser cannot show it, Safari can. The camera data can be read without showing it. If you turn it into a JPEG to see it, keep this file too: the copy has another fingerprint and may lose data.'
            : `This browser cannot show this ${kind} file. It may be damaged, or too large to open.`,
        ]);
      }
      let whole = true, // false when a photo's own list of contents is broken
        from = f;
      if (kind === 'HEIC' || kind === 'AVIF')
        try {
          from = await boxedCameraData(f);
        } catch {
          whole = false;
          from = null;
          warn.push([1, 'This file is damaged or cut off, so its camera data could not be read.']);
        }
      try {
        if (from) {
          const { exifr } = await import('../../vendor/exifr.js');
          ex = await exifr.parse(from, {
            tiff: true,
            xmp: true,
            iptc: true,
            gps: true,
            icc: false,
            jfif: true,
            translateValues: true,
            reviveValues: true,
          });
        }
        if (ex?.errors) {
          // the reader hands its own errors over as if they were data
          delete ex.errors;
          if (!Object.keys(ex).length) ex = null;
        }
      } catch {
        /* no data inside, or none that can be read: said below */
      }
      const marks = await contains(f.size > 64e6 ? f.slice(0, 64e6) : f, [AI_PART, AI_WHOLE, 'c2pa']).catch(() => new Set());
      if (!mine()) return img?.close();
      if (ex) {
        F.push(
          ['Taken', shotAt(ex)],
          ['Camera', [ex.Make, ex.Model].filter(Boolean).join(' ')],
          ['Lens', ex.LensModel],
          [
            'Settings',
            [
              ex.FNumber && 'f/' + ex.FNumber,
              ex.ExposureTime && (ex.ExposureTime < 1 ? '1/' + Math.round(1 / ex.ExposureTime) : ex.ExposureTime) + ' s',
              ex.ISO && 'ISO ' + ex.ISO,
            ]
              .filter(Boolean)
              .join(', '),
          ],
          ['Software', ex.Software || ex.CreatorTool],
          ['Author', ex.Artist || ex.creator],
          ['Position', ex.latitude != null && `${ex.latitude.toFixed(6)}, ${ex.longitude.toFixed(6)}`],
          ['Camera pointed', ex.GPSImgDirection != null && !isNaN(ex.GPSImgDirection) && `${(+ex.GPSImgDirection).toFixed(0)}°`],
        );
      }
      if (whole && !ex?.Make && !ex?.DateTimeOriginal)
        warn.push([0, 'No camera data. Most social sites and chat apps remove it, so this is common and proves nothing.']);
      warn.push(...hints(ex, marks));
    } else if (kind === 'PDF') {
      const { rows, notes } = await pdfInfo(f).catch(() => ({ rows: [], notes: ['The details of this PDF could not be read.'] }));
      if (!mine()) return;
      F.push(...rows);
      warn.push(...notes.map(n => [1, n]));
      if (!rows.some(r => /Title|Author|Made/.test(r[0])) && !notes.length)
        warn.push([0, 'The PDF gives no title, author or program.']);
    } else
      warn.push([0, 'For this kind of file only the size and the fingerprint are shown. Pictures and PDFs are looked into.']);
    const g = ex?.latitude != null && !(ex.latitude === 0 && ex.longitude === 0) ? [ex.latitude, ex.longitude] : null,
      raw =
        ex &&
        Object.entries(ex)
          .filter(([, v]) => (v != null && typeof v !== 'object') || v instanceof Date)
          .map(([k, v]) => [
            k,
            v instanceof Date ? when(v) : String(v).length > 300 ? String(v).slice(0, 300) + '… (cut)' : String(v),
          ]),
      pics = h('div', { class: 'imgbox' });
    set(
      out,
      h(
        'div',
        { class: 'row', style: { marginBottom: '8px' } },
        btn('Keep as evidence', () => keep(f, hash), 'sm hot'),
        btn(
          'Add to graph',
          () => {
            G.step();
            const n = G.add('document', f.name, {
              by: 'Media forensics',
              facts: {
                'SHA-256': hash,
                Size: size(f.size),
                Taken: ex && shotAt(ex),
                Camera: ex && [ex.Make, ex.Model].filter(Boolean).join(' '),
                Software: ex?.Software,
              },
            });
            if (g)
              G.add(
                'place',
                g.map(x => x.toFixed(5)).join(', '),
                { lat: g[0], lon: g[1], by: 'Camera data' },
                // the camera data can be changed by anyone, so this is likely and not certain
                { node: n, rel: 'taken at, by its camera data', c: 2 },
              );
            G.changed();
            toast('Added to the graph');
          },
          'sm',
        ),
        btn('Copy the fingerprint', () => copy(hash), 'sm'),
        g && link('See the place', `https://www.openstreetmap.org/?mlat=${g[0]}&mlon=${g[1]}#map=16/${g[0]}/${g[1]}`),
      ),
      facts(F.filter(r => r[1])),
      warn.length > 0 && [
        h('h3', 'What stands out'),
        h(
          'ul',
          { class: 'hints' },
          warn.sort((a, b) => b[0] - a[0]).map(([strong, t]) => h('li', { class: strong ? 'strong' : null }, t)),
        ),
      ],
      pics,
      raw?.length > 0 &&
        h(
          'details',
          { class: 'grp', style: { marginTop: '10px' } },
          h('summary', `All ${plural(raw.length, 'data field')}`),
          table(
            [
              { t: 'Field', f: r => r[0] },
              { t: 'Value', f: r => r[1] },
            ],
            raw,
          ),
        ),
    );
    if (!img) return;
    shown = img;
    const s = Math.min(1, 1100 / Math.max(img.width, img.height)),
      q = h('input', { type: 'range', min: 60, max: 98, value: 90, 'aria-label': 'Quality used for the check' }),
      qv = h('span', { class: 'mono' }, '90'),
      ef = h('figure', { 'aria-live': 'polite' }),
      note =
        kind === 'JPEG'
          ? 'Error levels: how much each part changes when the picture is saved once more, worked out at full size. Parts that differ from similar parts nearby may come from another picture or were saved at another time. Edges, text and noise always differ. A hint, not proof, and an even picture is no proof either.'
          : `This is a ${kind} file. Error levels tell little about it, because they need the traces of earlier JPEG saves.`;
    let round = 0;
    const run = async () => {
      const now = ++round,
        going = () => mine() && now === round,
        p = h('span', 'Checking the picture…');
      set(ef, h('p', { class: 'note' }, h('span', { class: 'spin' }), ' ', p));
      try {
        const c = await errorLevels(img, {
          quality: q.value / 100,
          goOn: going,
          seen: (n, all) => (p.textContent = `Checking the picture, ${percent(n, all)}…`),
        });
        if (c && going()) set(ef, c, h('figcaption', note));
      } catch {
        if (going()) set(ef, h('p', { class: 'err' }, 'The picture is too large for this check on this device.'));
      }
    };
    q.oninput = () => {
      qv.textContent = q.value;
    };
    q.onchange = run;
    pics.append(h('figure', shrink(img, img.width * s, img.height * s), h('figcaption', 'The picture')), ef);
    pics.after(
      h('label', { class: 'f', style: { maxWidth: '300px', margin: '8px 0' } }, h('span', 'Quality used for the check: ', qv), q),
      h('h3', 'Find where else it appears'),
      h(
        'p',
        { class: 'fine' },
        'These sites ask you to upload the picture there. Nothing is sent from here. They show look-alikes too, so compare each result yourself.',
      ),
      h(
        'div',
        { class: 'row', style: { gap: '4px 12px' } },
        [
          ['Google Lens', 'https://lens.google.com/'],
          ['TinEye', 'https://tineye.com/'],
          ['Yandex Images', 'https://yandex.com/images/'],
          ['Bing Visual Search', 'https://www.bing.com/visualsearch'],
        ].map(x => link(...x)),
      ),
    );
    await run();
  }
  const SAID = {
    file: ['good', 'Same file'],
    same: ['good', 'Same picture'],
    recoloured: ['good', 'Same picture, other colours'],
    similar: ['warn', 'Similar, look yourself'],
    different: ['', 'Different'],
    plain: ['warn', 'Too little detail to compare'],
  };
  let comparing = null;
  async function compare(fs) {
    if (fs.length < 2) return toast('Choose two or more pictures.');
    const me = (comparing = Symbol()),
      step = h('span', 'Reading the pictures…'),
      l = [],
      bad = [];
    set(cmp, h('p', { class: 'note', role: 'status' }, h('span', { class: 'spin' }), ' ', step));
    for (const [i, f] of fs.entries()) {
      step.textContent = `Reading picture ${i + 1} of ${fs.length}…`;
      try {
        const img = await createImageBitmap(f);
        l.push({
          f,
          w: img.width,
          k: img.height,
          gist: gist(img),
          small: shrink(img, 56, Math.min(80, (56 * img.height) / img.width)),
          sha: await sha256(f),
        });
        img.close(); // only the small copy stays, so many pictures can be compared
      } catch {
        bad.push(f.name);
      }
      if (comparing !== me) return;
    }
    const [a, ...r] = l;
    set(
      cmp,
      bad.length > 0 &&
        h(
          'p',
          { class: 'err' },
          `Not compared, because this browser cannot open ${bad.length > 1 ? 'them' : 'it'}: ${bad.join(', ')}.`,
        ),
      r.length > 0 && [
        h('p', { class: 'note' }, `Compared with ${a.f.name}:`),
        table(
          [
            { t: '', f: x => x.small },
            {
              t: 'File',
              f: x => [
                h('span', { class: 'tag ' + SAID[x.v][0] }, SAID[x.v][1]),
                h('div', { class: 'name' }, x.f.name),
                h('div', { class: 'fine' }, `${num(x.w)} × ${num(x.k)}`),
              ],
            },
            { t: 'Likeness', n: 1, f: x => (x.like == null ? '–' : Math.round(x.like * 100) + '%') },
          ],
          r.map(x => {
            if (x.sha === a.sha) return { ...x, v: 'file', like: 1 };
            const { like, verdict } = alike(a.gist, x.gist);
            return { ...x, v: verdict, like };
          }),
          { label: 'Result of the comparison' },
        ),
        h(
          'p',
          { class: 'fine' },
          'Finds copies that were made smaller, saved again or recoloured. Cut, turned or mirrored copies count as different. Two pages with the same layout can look similar.',
        ),
      ],
    );
  }
  const pr = panel('Result', out, { hide: false });
  pr.classList.add('fill');
  set(out, h('p', { class: 'note' }, 'What the file says about itself appears here.'));
  return h(
    'div',
    { class: 'desk two' },
    h(
      'div',
      { class: 'stack' },
      panel(
        'Media forensics',
        h(
          'div',
          { class: 'col' },
          h(
            'p',
            { class: 'note' },
            'Camera data, position, fingerprint and signs of editing. Files are read on this device and never uploaded.',
          ),
          dropZone('Drop a picture or PDF here, or press to choose', 'image/*,.heic,.heif,.avif,application/pdf', look),
          h(
            'p',
            { class: 'fine' },
            'On an iPhone the photo picker may hand over a converted copy without all data. For the original, save the photo to Files and choose it there.',
          ),
        ),
        { hide: false },
      ),
      panel(
        'Compare pictures',
        h(
          'div',
          { class: 'col' },
          h('p', { class: 'note' }, 'Is it the same picture, even after resizing or saving again?'),
          dropZone('Drop two or more pictures, or press to choose', 'image/*,.heic,.heif,.avif', compare, true),
          cmp,
        ),
        { hide: false },
      ),
    ),
    h('div', { class: 'stack' }, pr),
  );
}

/* ---- evidence room ---- */
const said = t => (t ? `“${String(t).slice(0, 200)}”` : 'nothing');
let warned = false; // said once
/** Gives 'kept', 'twin' (the same file is there already) or false. quiet: the caller says how it went, except when it failed. */
async function keep(f, hash, note = '', quiet = false) {
  try {
    const sha = hash || (await sha256(f)),
      twin = (await evidenceOf(M.c.id)).find(x => x.sha === sha);
    if (twin) {
      if (!quiet)
        toast(`Already kept${twin.name === f.name ? '' : ` as “${twin.name}”`} on ${when(twin.at)}. Nothing was added.`);
      return 'twin';
    }
    await idb.put('files', {
      id: crypto.randomUUID(),
      case: M.c.id,
      name: f.name,
      type: f.type || ((await kindOf(f)) === 'HEIC' ? 'image/heic' : ''),
      size: f.size,
      sha,
      at: Date.now(),
      note,
      blob: f,
    });
    G.touch();
    G.log(`Evidence kept: ${f.name}, SHA-256 ${sha}`);
    if (!quiet) toast('Kept in the evidence room');
    bus.dispatchEvent(new Event('files'));
    // Without this promise the browser may clear everything when space runs low. Firefox asks the person first, so nothing waits for it.
    persist().then(ok => {
      if (ok || warned) return;
      warned = true;
      toast('This browser does not promise to keep stored files. Export the evidence now and then.');
    });
    return 'kept';
  } catch (e) {
    toast(`“${f.name}” was NOT kept. ${saveError(e)}`, 'bad');
    return false;
  }
}
export function evidenceTab() {
  const out = h('div'),
    show = h('div'),
    work = h('p', { class: 'note', role: 'status' }),
    checked = new Map(), // file id -> [does it still match, when]
    urlI = h('input', { type: 'url', placeholder: 'https://…', 'aria-label': 'Address of a page' }),
    txt = h('textarea', {
      placeholder: 'The text you copied, or what the page shows',
      'aria-label': 'Text of the page or what it shows',
    });
  const pv = panel('Preview', show, { id: 'evp' });
  let viewing = null; // { id, url } of the file in the preview
  const unview = () => {
    if (viewing) URL.revokeObjectURL(viewing.url);
    viewing = null;
    set(show, h('p', { class: 'note' }, 'Press a file to see it here.'));
  };
  unview();
  /** Runs something long with its progress on screen and the buttons switched off. */
  async function busy(f) {
    out.querySelectorAll('button').forEach(b => (b.disabled = true));
    try {
      await f();
    } catch (e) {
      toast(e.message, 'bad');
    }
    work.textContent = '';
    draw();
  }
  const check = l =>
    busy(async () => {
      const bad = [];
      for (const [i, f] of l.entries()) {
        const at = n => (work.textContent = `Checking ${i + 1} of ${l.length}: ${f.name}, ${percent(n, f.size)}`);
        at(0);
        const ok = (await sha256(f.blob, at).catch(() => null)) === f.sha;
        checked.set(f.id, [ok, Date.now()]);
        if (!ok) bad.push(f.name);
      }
      toast(
        bad.length ? `Changed or unreadable: ${bad.join(', ')}` : 'Every file still has the fingerprint it got here.',
        bad.length ? 'bad' : '',
      );
      G.log(
        bad.length
          ? 'Fingerprints that no longer match: ' + bad.join(', ')
          : `${plural(l.length, 'fingerprint')} checked, all match`,
        bad.length > 0,
      );
    });
  const exportAll = l =>
    busy(async () => {
      const log = csv([['Time (UTC)', 'What'], ...M.c.log.map(x => [new Date(x.t || x.at).toISOString(), x.text])]),
        z = await pack(
          M.c.id,
          [['evidence/log.csv', log]],
          (n, all) => (work.textContent = `Packing the files, ${percent(n, all)}…`),
        );
      download(`${M.c.id}-evidence.zip`, z);
      G.log(`Evidence exported: ${plural(l.length, 'file')}`);
    });
  async function draw() {
    let l;
    try {
      l = await evidenceOf(M.c.id);
    } catch (e) {
      return set(out, h('p', { class: 'err' }, `The evidence could not be read. ${e.message || ''}`));
    }
    if (viewing && !l.some(f => f.id === viewing.id)) unview();
    if (!l.length) return set(out, h('p', { class: 'note' }, 'No evidence in this case yet.'), work);
    const remove = async f => {
      if (!confirm(`Delete “${f.name}” from this browser? The case log keeps its name and fingerprint, but not the file.`))
        return;
      try {
        await idb.del('files', f.id);
        G.log(`Evidence deleted: ${f.name}, SHA-256 ${f.sha}, kept ${when(f.at)}`);
        G.touch();
        draw();
      } catch (e) {
        toast(`“${f.name}” was not deleted. ${e.message || ''}`, 'bad');
      }
    };
    set(
      out,
      h(
        'div',
        { class: 'row', style: { marginBottom: '6px' } },
        h('span', { class: 'note grow' }, `${plural(l.length, 'file')}, ${size(l.reduce((s, f) => s + f.size, 0))}`),
        btn('Check all fingerprints', () => check(l), 'sm'),
        btn('Export the list', () => download(M.c.id + '-evidence.csv', listCsv(l), 'text/csv'), 'sm'),
        btn('Export everything', () => exportAll(l), 'sm hot', {
          title: 'One ZIP file with all files, the list and the case log',
        }),
      ),
      work,
      table(
        [
          {
            t: 'File',
            f: f => {
              const c = checked.get(f.id);
              return h(
                'div',
                h('b', { class: 'name' }, f.name),
                h('div', { class: 'fine' }, `${size(f.size)}, kept ${when(f.at)}`),
                h('div', { class: 'fine mono' }, f.sha.slice(0, 16) + '…'),
                c &&
                  h(
                    'div',
                    { class: c[0] ? 'fine' : 'err' },
                    c[0] ? `Unchanged, checked ${when(c[1])}` : `CHANGED since it was kept, checked ${when(c[1])}`,
                  ),
              );
            },
          },
          {
            t: 'Note',
            f: f =>
              h('input', {
                value: f.note,
                'aria-label': `Note on ${f.name}`,
                onclick: e => e.stopPropagation(),
                onchange: async e => {
                  const was = f.note;
                  try {
                    await idb.put('files', { ...f, note: e.target.value });
                    f.note = e.target.value;
                    G.log(`Note on “${f.name}” changed from ${said(was)} to ${said(f.note)}`);
                    G.touch();
                  } catch (x) {
                    e.target.value = was;
                    toast('The note was not saved. ' + saveError(x), 'bad');
                  }
                },
              }),
          },
          {
            t: '',
            f: f => {
              const act = go => e => {
                e.stopPropagation();
                go(f);
              };
              return h(
                'div',
                { class: 'row nowrap' },
                btn(
                  'Save',
                  act(x => download(x.name, x.blob)),
                  'sm',
                  { 'aria-label': `Save ${f.name} to this device` },
                ),
                btn('Delete', act(remove), 'sm bad', { 'aria-label': `Delete ${f.name}` }),
              );
            },
          },
        ],
        l,
        { onpick: view, label: 'Evidence in this case' },
      ),
    );
  }
  function view(f) {
    pv.show();
    unview();
    const url = URL.createObjectURL(f.blob),
      t = f.type || '',
      none = why => h('p', { class: 'note' }, why);
    viewing = { id: f.id, url }; // stays readable until another file is shown, so a long video plays to its end
    let body = none('No preview for this kind of file. Save it to open it with another program.');
    if (t.startsWith('image/') && t !== 'image/svg+xml') {
      body = h('img', { src: url, alt: f.name, class: 'evpic' });
      body.onerror = () =>
        body.replaceWith(none('This browser cannot show this picture. Save it to open it with another program.'));
    } else if (t.startsWith('video/')) body = h('video', { src: url, controls: true, playsinline: true, class: 'evpic' });
    else if (t.startsWith('audio/')) body = h('audio', { src: url, controls: true, style: { width: '100%' } });
    else if (t === 'application/pdf') body = h('p', link('Open the PDF in a new tab', url));
    else if (t.startsWith('text/') || /json$|xml$/.test(t)) {
      body = h('pre', { class: 'mono evtext' }, 'Reading…');
      const most = 20000;
      f.blob
        .slice(0, most * 4)
        .text()
        .then(x => {
          body.textContent = x.slice(0, most);
          if (x.length > most || f.size > most * 4)
            body.after(h('p', { class: 'fine' }, `Only the first ${num(most)} characters are shown.`));
        })
        .catch(() => (body.textContent = 'This file could not be read.'));
    }
    set(
      show,
      h('b', f.name),
      facts([
        ['SHA-256', h('span', { class: 'mono' }, f.sha)],
        ['Kept', when(f.at)],
        ['Size', `${num(f.size)} bytes`],
      ]),
      body,
    );
  }
  const ep = panel('Evidence in this case', out, { hide: false });
  ep.classList.add('fill', 'evlist');
  const address = () => {
    const v = urlI.value.trim();
    try {
      const u = new URL(/^[a-z]+:/i.test(v) ? v : 'https://' + v);
      if (/^https?:$/.test(u.protocol) && u.hostname.includes('.')) return u.href;
    } catch {
      /* said below */
    }
    toast('Type the address of the page first, as in https://example.org/page.', 'bad');
    urlI.focus();
    return null;
  };
  const el = h(
    'div',
    { class: 'desk two' },
    h(
      'div',
      { class: 'stack' },
      panel(
        'Keep a file',
        h(
          'div',
          { class: 'col' },
          h('p', { class: 'note' }, 'Files stay in this browser. Each gets a fingerprint (SHA-256) when it is kept.'),
          dropZone(
            'Drop files here, or press to choose',
            '',
            async fs => {
              if (fs.length === 1) return keep(fs[0]);
              const n = { kept: 0, twin: 0, false: 0 };
              for (const [i, f] of fs.entries()) {
                work.textContent = `Keeping ${i + 1} of ${fs.length}: ${f.name}`;
                n[await keep(f, null, '', true)]++;
              }
              work.textContent = '';
              toast(
                `${plural(n.kept, 'file')} kept${n.twin ? `, ${n.twin} already here` : ''}${n.false ? `, ${n.false} NOT kept` : ''}.`,
              );
            },
            true,
          ),
          h(
            'details',
            { class: 'grp' },
            h('summary', 'What the fingerprint shows'),
            h(
              'p',
              { class: 'fine' },
              'It shows that a file is still the one kept here. It does not show when, where or by whom the file was made, or that nobody changed it before. Whoever can use this browser could also replace a file and its fingerprint. If others must be able to rely on it, send the list of fingerprints to someone you both trust, or have it time-stamped, on the day you keep the files.',
            ),
          ),
        ),
        { hide: false },
      ),
      panel(
        'Keep a page',
        h(
          'form',
          {
            class: 'col',
            novalidate: true,
            onsubmit: async e => {
              e.preventDefault();
              const url = address(),
                text = txt.value.trim();
              if (!url) return;
              if (!text) {
                toast('Paste the text of the page or say what it shows. The address alone does not keep the page.', 'bad');
                return txt.focus();
              }
              const t = `Address: ${url}\nKept: ${new Date().toISOString()}\nText entered by hand, not a copy made by the website:\n\n${text}`,
                name =
                  url
                    .replace(/^https?:\/\//, '')
                    .replace(/%[0-9A-F]{2}|[^\p{L}\p{N}.-]+/giu, '_')
                    .replace(/_+/g, '_')
                    .replace(/_$/, '')
                    .slice(0, 60) + '.txt';
              if (!(await keep(new File([t], name, { type: 'text/plain' }), null, 'Page: ' + url))) return;
              G.step();
              G.add('url', url, { by: 'Evidence room', note: text.slice(0, 2000) });
              G.changed();
              urlI.value = txt.value = '';
            },
          },
          urlI,
          txt,
          h(
            'div',
            { class: 'row' },
            btn('Keep', null, 'hot', { type: 'submit' }),
            btn('Archive it publicly', () => {
              const url = address();
              if (!url) return;
              open('https://web.archive.org/save/' + url, '_blank', 'noopener');
              G.log('Opened the Internet Archive to save ' + url);
            }),
          ),
          h(
            'p',
            { class: 'fine' },
            'A web page cannot copy other sites by itself. Paste the text here, or let the Internet Archive save the page: that sends it the address, and its copy is public for everyone.',
          ),
        ),
        { hide: false },
      ),
    ),
    h('div', { class: 'stack' }, ep, pv),
  );
  bus.addEventListener('files', () => el.isConnected && draw());
  bus.addEventListener('open', () => {
    unview();
    if (el.isConnected) draw();
  });
  el.shown = draw;
  return el;
}
