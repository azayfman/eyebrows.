import {
  h,
  set,
  panel,
  btn,
  facts,
  link,
  num,
  big,
  when,
  toast,
  download,
  pickFile,
  copy,
  table,
  plural,
  spinner,
} from '../core/dom.js';
import { idb, persist, saveError } from '../core/store.js';
import * as G from './model.js';
import { M, bus } from './model.js';
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''),
  sha = async f => hex(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())),
  kb = n => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' kB');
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
const canvas = (src, w, hh) => {
  const c = h('canvas');
  c.width = w;
  c.height = hh;
  c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, w, hh);
  return c;
};
function dhash(img) {
  const p = canvas(img, 9, 8).getContext('2d').getImageData(0, 0, 9, 8).data,
    g = i => p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11;
  let s = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) s += g(y * 9 + x) > g(y * 9 + x + 1) ? 1 : 0;
  return s;
}
async function ela(img, q = 0.9, gain = 18) {
  const s = Math.min(1, 1100 / Math.max(img.width, img.height)),
    w = Math.round(img.width * s),
    k = Math.round(img.height * s),
    a = canvas(img, w, k),
    blob = await new Promise(r => a.toBlob(r, 'image/jpeg', q)),
    b = canvas(await createImageBitmap(blob), w, k),
    A = a.getContext('2d').getImageData(0, 0, w, k),
    B = b.getContext('2d').getImageData(0, 0, w, k).data;
  for (let i = 0; i < A.data.length; i++) A.data[i] = i % 4 === 3 ? 255 : Math.min(255, Math.abs(A.data[i] - B[i]) * gain);
  a.getContext('2d').putImageData(A, 0, 0);
  return a;
}
export function mediaTab() {
  const out = h('div'),
    cmp = h('div');
  let one = null;
  async function look(f) {
    set(out, spinner('Reading the file…'));
    const hash = await sha(f),
      isImg = f.type.startsWith('image/'),
      F = [
        ['File', f.name],
        ['Size', kb(f.size)],
        ['Type', f.type || 'Unknown'],
        ['Last changed', when(f.lastModified)],
        ['SHA-256', h('span', { class: 'mono' }, hash)],
      ];
    let ex = null,
      img = null,
      warn = [];
    if (isImg) {
      try {
        img = await createImageBitmap(f);
        F.push(['Picture', `${num(img.width)} × ${num(img.height)} pixels`]);
      } catch {
        warn.push('This browser cannot show this kind of picture.');
      }
      try {
        const { exifr } = await import('../../vendor/exifr.js');
        ex = await exifr.parse(f, {
          tiff: true,
          xmp: true,
          iptc: true,
          gps: true,
          icc: false,
          jfif: true,
          translateValues: true,
          reviveValues: true,
        });
      } catch {
        /* none */
      }
    }
    if (/pdf$/i.test(f.type)) {
      const t = new TextDecoder('latin1').decode(await f.arrayBuffer());
      for (const [k, n] of [
        ['Title', 'Title'],
        ['Author', 'Author'],
        ['Creator', 'Made with'],
        ['Producer', 'PDF software'],
        ['CreationDate', 'Created'],
        ['ModDate', 'Changed'],
      ]) {
        const m =
          t.match(new RegExp(`/${k}\\s*\\(([^)]{1,200})\\)`)) ||
          t.match(new RegExp(`<(?:dc|xmp|pdf):${k}[^>]*>([^<]{1,200})`, 'i'));
        if (m) F.push([n, m[1].replace(/^D:(\d{4})(\d\d)(\d\d).*/, '$1-$2-$3')]);
      }
      F.push(['Saved versions inside', (t.match(/%%EOF/g) || []).length]);
    }
    const g = ex?.latitude != null ? [ex.latitude, ex.longitude] : null;
    if (ex) {
      F.push(
        ['Taken', ex.DateTimeOriginal && when(ex.DateTimeOriginal)],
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
        ['Position', g && g.map(x => x.toFixed(6)).join(', ')],
      );
      if (/photoshop|gimp|lightroom|snapseed|canva|affinity|firefly|midjourney|dall/i.test(ex.Software || ex.CreatorTool || ''))
        warn.push('The file says it was saved by editing or image-making software.');
      if (ex.ModifyDate && ex.DateTimeOriginal && ex.ModifyDate - ex.DateTimeOriginal > 6e4)
        warn.push('The file was changed after the picture was taken.');
      if (/trainedAlgorithmicMedia/i.test(JSON.stringify(ex))) warn.push('The file carries a label saying it was made by AI.');
    } else if (isImg) warn.push('No camera data. Most social sites remove it, so this is common and proves nothing.');
    const raw =
        ex &&
        Object.entries(ex)
          .filter(([, v]) => (v != null && typeof v !== 'object') || v instanceof Date)
          .map(([k, v]) => [k, v instanceof Date ? when(v) : String(v).slice(0, 300)]),
      pics = h('div', { class: 'imgbox' });
    const save = async () => {
      await keep(f, hash);
    };
    set(
      out,
      h(
        'div',
        { class: 'row', style: { marginBottom: '8px' } },
        btn('Keep as evidence', save, 'sm hot'),
        btn(
          'Add to graph',
          () => {
            G.step();
            const n = G.add('document', f.name, {
              by: 'Media forensics',
              facts: {
                'SHA-256': hash,
                Size: kb(f.size),
                Taken: ex?.DateTimeOriginal && when(ex.DateTimeOriginal),
                Camera: ex && [ex.Make, ex.Model].filter(Boolean).join(' '),
                Software: ex?.Software,
              },
            });
            if (g)
              G.add(
                'place',
                g.map(x => x.toFixed(5)).join(', '),
                { lat: g[0], lon: g[1], by: 'Camera data' },
                { node: n, rel: 'taken at' },
              );
            G.changed();
            toast('Added to the graph');
          },
          'sm',
        ),
        g && link('See the place', `https://www.openstreetmap.org/?mlat=${g[0]}&mlon=${g[1]}#map=16/${g[0]}/${g[1]}`),
      ),
      warn.map(w => h('p', { class: 'err' }, w)),
      facts(F),
      pics,
      raw?.length > 0 &&
        h(
          'details',
          { class: 'grp', style: { marginTop: '10px' } },
          h('summary', `All ${raw.length} data fields`),
          table(
            [
              { t: 'Field', f: r => r[0] },
              { t: 'Value', f: r => r[1] },
            ],
            raw,
          ),
        ),
    );
    if (img) {
      one = one || img;
      const s = Math.min(1, 1100 / Math.max(img.width, img.height)),
        q = h('input', { type: 'range', min: 60, max: 98, value: 90, 'aria-label': 'Quality used for the check' }),
        ef = h('figure'),
        run = async () =>
          set(
            ef,
            await ela(img, q.value / 100),
            h(
              'figcaption',
              'Error levels. Parts that light up differently from similar parts nearby may have been pasted in or saved at another time. Edges and text always light up. This hints, it does not prove.',
            ),
          );
      q.onchange = run;
      pics.append(h('figure', canvas(img, img.width * s, img.height * s), h('figcaption', 'The picture')), ef);
      await run();
      pics.after(
        h('label', { class: 'f', style: { maxWidth: '300px', margin: '8px 0' } }, 'Quality used for the check', q),
        h('h3', 'Find where else it appears'),
        h('p', { class: 'fine' }, 'These sites ask you to upload the picture there. Nothing is sent from here.'),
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
    }
  }
  async function compare(fs) {
    if (fs.length < 2) return toast('Choose two or more pictures');
    set(cmp, spinner());
    const l = [];
    for (const f of fs.slice(0, 12))
      try {
        const i = await createImageBitmap(f);
        l.push({ f, i, d: dhash(i), s: await sha(f) });
      } catch {
        /* not a picture */
      }
    const [a, ...r] = l;
    if (!a) return set(cmp, h('p', { class: 'err' }, 'None of the files is a picture this browser can read.'));
    set(
      cmp,
      h('p', { class: 'note' }, `Compared with ${a.f.name}:`),
      table(
        [
          { t: 'File', f: x => x.f.name },
          {
            t: 'Verdict',
            f: x => {
              if (x.s === a.s) return h('span', { class: 'tag good' }, 'Same file');
              const n = [...x.d].filter((c, i) => c !== a.d[i]).length;
              return h(
                'span',
                { class: 'tag ' + (n <= 6 ? 'good' : n <= 14 ? 'warn' : '') },
                n <= 6 ? 'Same picture' : n <= 14 ? 'Similar' : 'Different',
              );
            },
          },
          { t: 'Difference', n: 1, f: x => [...x.d].filter((c, i) => c !== a.d[i]).length + ' of 64' },
          { t: 'Size', f: x => `${x.i.width} × ${x.i.height}` },
        ],
        r,
      ),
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
          dropZone('Drop a picture or PDF here, or click to choose', 'image/*,application/pdf', look),
        ),
        { hide: false },
      ),
      panel(
        'Compare pictures',
        h(
          'div',
          { class: 'col' },
          h('p', { class: 'note' }, 'Is it the same picture, even after resizing or saving again?'),
          dropZone('Drop two or more pictures', 'image/*', compare, true),
          cmp,
        ),
        { hide: false },
      ),
    ),
    h('div', { class: 'stack' }, pr),
  );
}
async function keep(f, hash, note = '') {
  try {
    await idb.put('files', {
      id: crypto.randomUUID(),
      case: M.c.id,
      name: f.name,
      type: f.type,
      size: f.size,
      sha: hash || (await sha(f)),
      at: Date.now(),
      note,
      blob: f,
    });
    G.touch();
    G.log(`Evidence kept: ${f.name}`);
    toast('Kept in the evidence room');
    bus.dispatchEvent(new Event('files'));
    persist();
    return true;
  } catch (e) {
    toast(`“${f.name}” was NOT kept. ${saveError(e)}`, 'bad');
    return false;
  }
}
export function evidenceTab() {
  const out = h('div'),
    show = h('div'),
    urlI = h('input', { type: 'url', placeholder: 'https://…', 'aria-label': 'Address of a page' }),
    txt = h('textarea', { placeholder: 'What it shows, or the text you copied', 'aria-label': 'What it shows' });
  const pv = panel('Preview', show, { id: 'evp' });
  async function draw() {
    const l = (await idb.all('files')).filter(f => f.case === M.c.id).sort((a, b) => b.at - a.at);
    set(
      out,
      l.length
        ? [
            h(
              'div',
              { class: 'row', style: { marginBottom: '6px' } },
              h('span', { class: 'note grow' }, `${plural(l.length, 'file')}, ${kb(l.reduce((s, f) => s + f.size, 0))}`),
              btn(
                'Check all fingerprints',
                async () => {
                  let bad = [];
                  for (const f of l) if ((await sha(f.blob)) !== f.sha) bad.push(f.name);
                  toast(bad.length ? 'Changed: ' + bad.join(', ') : 'Every file matches its fingerprint');
                  G.log(
                    bad.length
                      ? 'Fingerprints that no longer match: ' + bad.join(', ')
                      : `${plural(l.length, 'fingerprint')} checked, all match`,
                    bad.length > 0,
                  );
                },
                'sm',
              ),
              btn(
                'Export the list',
                () =>
                  download(
                    M.c.id + '-evidence.csv',
                    '\ufeff' +
                      [
                        ['Name', 'Size', 'SHA-256', 'Kept', 'Note'],
                        ...l.map(f => [f.name, f.size, f.sha, new Date(f.at).toISOString(), f.note]),
                      ]
                        .map(r =>
                          r
                            .map(
                              c =>
                                `"${String(c)
                                  .replace(/^([=+@-])/, "'$1")
                                  .replace(/"/g, '""')}"`,
                            )
                            .join(','),
                        )
                        .join('\r\n'),
                    'text/csv',
                  ),
                'sm',
              ),
            ),
            table(
              [
                { t: 'File', f: f => h('div', h('b', f.name), h('div', { class: 'fine mono' }, f.sha.slice(0, 24) + '…')) },
                { t: 'Size', n: 1, f: f => kb(f.size) },
                { t: 'Kept', f: f => when(f.at) },
                {
                  t: 'Note',
                  f: f =>
                    h('input', {
                      value: f.note,
                      'aria-label': 'Note',
                      onclick: e => e.stopPropagation(),
                      onchange: e => {
                        f.note = e.target.value;
                        idb.put('files', f).catch(x => toast('The note was not saved. ' + saveError(x), 'bad'));
                      },
                    }),
                },
                {
                  t: '',
                  f: f =>
                    h(
                      'div',
                      { class: 'row nowrap' },
                      btn(
                        'Save',
                        e => {
                          e.stopPropagation();
                          download(f.name, f.blob);
                        },
                        'sm',
                      ),
                      btn(
                        'Delete',
                        async e => {
                          e.stopPropagation();
                          if (confirm(`Delete “${f.name}” from this browser?`)) {
                            await idb.del('files', f.id);
                            draw();
                          }
                        },
                        'sm bad',
                      ),
                    ),
                },
              ],
              l,
              { onpick: view },
            ),
          ]
        : h('p', { class: 'note' }, 'No evidence in this case yet.'),
    );
  }
  function view(f) {
    pv.show();
    const u = URL.createObjectURL(f.blob);
    set(
      show,
      h('b', f.name),
      facts([
        ['SHA-256', h('span', { class: 'mono' }, f.sha)],
        ['Kept', when(f.at)],
      ]),
      f.type.startsWith('image/') && f.type !== 'image/svg+xml'
        ? h('img', { src: u, alt: f.name, style: { maxWidth: '100%', borderRadius: '4px' } })
        : f.type.startsWith('video/')
          ? h('video', { src: u, controls: true, style: { maxWidth: '100%' } })
          : f.type.startsWith('text/') || /json$/.test(f.type)
            ? (() => {
                const p = h('pre', { class: 'mono', style: { whiteSpace: 'pre-wrap' } });
                f.blob.text().then(t => {
                  p.textContent = t.slice(0, 20000);
                });
                return p;
              })()
            : h('p', { class: 'note' }, 'No preview for this kind of file.'),
    );
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  const ep = panel('Evidence in this case', out, { hide: false });
  ep.classList.add('fill');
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
          h(
            'p',
            { class: 'note' },
            'Files stay in this browser. Each gets a fingerprint (SHA-256), so you can show later that it was not changed.',
          ),
          dropZone(
            'Drop files here, or click to choose',
            '',
            async fs => {
              for (const f of fs) await keep(f);
            },
            true,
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
            onsubmit: async e => {
              e.preventDefault();
              if (!urlI.value) return;
              const t = `Address: ${urlI.value}\nKept: ${new Date().toISOString()}\n\n${txt.value}`;
              await keep(
                new File(
                  [t],
                  urlI.value
                    .replace(/^https?:\/\//, '')
                    .replace(/[^\w.-]+/g, '_')
                    .slice(0, 60) + '.txt',
                  { type: 'text/plain' },
                ),
              );
              G.step();
              G.add('url', urlI.value, { by: 'Evidence room', note: txt.value });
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
            btn(
              'Archive it publicly',
              () => {
                if (/^https?:/.test(urlI.value)) open('https://web.archive.org/save/' + urlI.value, '_blank', 'noopener');
              },
              '',
              { title: 'Opens the Internet Archive, which saves its own copy' },
            ),
          ),
          h(
            'p',
            { class: 'fine' },
            'A web page cannot copy other sites by itself. Paste the text, or let the Internet Archive save the page.',
          ),
        ),
        { hide: false },
      ),
    ),
    h('div', { class: 'stack' }, ep, pv),
  );
  for (const e of ['files', 'open']) bus.addEventListener(e, () => el.isConnected && draw());
  el.shown = draw;
  return el;
}
