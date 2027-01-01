import {
  h,
  set,
  panel,
  btn,
  facts,
  link,
  num,
  when,
  toast,
  download,
  pickFile,
  copy,
  table,
  plural,
  csv,
  compact,
  spinner,
} from '../core/dom.js';
import { idb, persist, saveError } from '../core/store.js';
import { geoLink } from '../core/coords.js';
import { height } from '../core/units.js';
import * as G from './model.js';
import { M, bus } from './model.js';
import { bytes as size, evidenceOf, listCsv, pack, sha256, wanted } from './evidence.js';
import { belongs, ownersOf } from './proof.js';
import { boxedCameraData, contains, errorLevels, isPicture, kindOf, openPicture, pdfInfo, shrink } from './picture.js';
import { isCut, isRaw, rawData } from './raw.js';
import { enlarge } from './viewer.js';
import {
  ahead,
  cameraWords,
  clocks,
  farZone,
  magnetic,
  placeWords,
  pointed,
  pointedWords,
  saidTime,
  satTime,
  shotAt,
  shotTime,
  wall,
} from './shot.js';
import { aiNotes, comment, labelNotes, textsOf, webpParts } from './aimarks.js';
import { comparePanel, previewOf } from './comparing.js';
import { clock, player, videoInfo } from './video.js';
import { officeInfo } from './office.js';
import { readingOf } from './reading.js';
import { wrongName } from './filename.js';
// Media forensics and the evidence room. Files are read on this device only.
const percent = (n, all) => Math.floor((n / (all || 1)) * 100) + '%';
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
/** The camera data of a WebP file without the six letters that some programs put before it. */
async function bare(b) {
  return (await b.slice(0, 4).text()) === 'Exif' ? b.slice(6) : b;
}
/** A copy that every site and program can open. It has another fingerprint and no camera data. */
async function jpegCopy(img, name) {
  const b = await new Promise(r => shrink(img, img.width, img.height).toBlob(r, 'image/jpeg', 0.95));
  download(name.replace(/\.[^.]+$/, '') + '.jpg', b);
}

/* ---- and a video ---- */
/** When a video was made, for a link to Geoint: in ms, or the clock time there as the camera wrote it. */
function filmTime(v) {
  const w = wall(v.taken);
  if (w) return w.z === null ? new Date(w.t).toISOString().slice(0, 19) : w.t - w.z * 6e4;
  return v.made;
}
/** ai: what aiNotes() found. Such a note can be as long as a book and stands below in full. */
function filmFacts(v, ai) {
  const w = wall(v.taken);
  return [
    ['Taken', w && `${saidTime(w.t)} on the camera’s own clock${w.z === null ? ', time zone not given' : ', ' + ahead(w.z)}`],
    ['File made', v.made && `${when(v.made, 'UTC')}, by the file. Some cameras write their own clock here`],
    ['Camera', [v.make, v.model].filter(Boolean).join(' ')],
    [
      'Position',
      v.place &&
        `${v.place.lat.toFixed(5)}, ${v.place.lon.toFixed(5)}${v.place.up != null ? `, ${height(v.place.up)} above sea level` : ''}${v.place.near ? `, good to about ${height(v.place.near)}` : ''}`,
    ],
    [
      'Length',
      v.seconds > 0 &&
        (v.seconds < 60
          ? plural(+v.seconds.toFixed(1), 'second')
          : `${clock(v.seconds)} ${v.seconds < 3600 ? 'minutes' : 'hours'}`),
    ],
    [
      'Video',
      [
        v.w && `${num(v.w)} × ${num(v.k)} pixels`,
        v.fps && `${plural(Math.round(v.fps * 100) / 100, 'picture')} a second`,
        v.codec,
        v.turn && `held sideways, turned by ${v.turn}°`,
      ]
        .filter(Boolean)
        .join(', '),
    ],
    ['Sound', v.sound ? v.sound : 'None'],
    ['Software', [v.software, v.android && `Android ${v.android}`].filter(Boolean).join(', ')],
    ['Title', v.title],
    ['Author', v.author],
    ['Description', v.text && !ai?.raw.some(r => r[1] === v.text.trim()) && short(v.text, 600)],
  ];
}
/* Programs that can change pictures or videos, as whole words: “Dallmeier” makes cameras, and “Canvas” is not Canva. */
const EDITORS =
  /(?<!\p{L})(?:photoshop|gimp|lightroom|snapseed|canva|affinity|firefly|pixelmator|facetune|picsart|photoroom|remini|capcut|faceapp|meitu|beautyplus|youcam|lensa|vsco(?:cam)?|photopea|pixlr|fotor|polarr|luminar|topaz|pixelcut|befunky|photoscape|paintshop|paint\.net|krita|capture one|darktable|rawtherapee|adobe express|premiere|after effects|davinci|resolve|final cut|imovie|vegas|filmora|handbrake|inshot|kinemaster)(?!\p{L})/iu;
/** What a document says about who made it, for its item on the graph. */
const toldBy = rows =>
  Object.fromEntries(
    rows.filter(([k, v]) => v && /^(Title|Author|Last changed by|Company|Made|Created|Made with|Program)$/.test(k)),
  );
const short = (t, n) => (t.length > n ? t.slice(0, n) + '…' : t);
function filmHints(v, it) {
  const out = [];
  if (v.cut) out.push([1, `This ${it} is cut off or damaged: a part that the file announces is missing.`]);
  if (/^lav[fc]/i.test(v.software || ''))
    out.push([
      0,
      'The file was written by FFmpeg, a program that many sites and editors use to save videos again. So it is probably not the original file from the camera.',
    ]);
  else if (EDITORS.test(v.software || ''))
    out.push([1, `The file names “${v.software.slice(0, 80)}” as the program that saved it, which can edit videos.`]);
  if (!v.place && !v.make && !v.model)
    out.push([0, 'No camera and no place. Most social sites and chat apps remove them, so this is common and proves nothing.']);
  if (v.place && v.place.lat === 0 && v.place.lon === 0)
    out.push([0, 'The position is exactly 0, 0. That usually means the camera had none.']);
  return out;
}
const AI_WHOLE = 'trainedAlgorithmicMedia',
  AI_PART = 'compositeWithTrainedAlgorithmicMedia';
/**
 * Hints from the data inside a picture or a video: [strong, sentence]. Each says what was seen and what it does not prove. other: whether
 * something was found already that speaks for a change.
 */
function hints(ex, marks, ai, it = 'picture', other = false) {
  const out = [],
    soft = [ex?.Software, ex?.CreatorTool].map(x => String(x || '')).find(x => EDITORS.test(x)),
    took = wall(ex?.DateTimeOriginal),
    saved = wall(ex?.ModifyDate);
  if (ai)
    out.push([
      2,
      h(
        'div',
        ai.by
          ? `The file carries the notes of ${ai.by}. That is a strong sign that this ${it} was made or changed by AI, although anyone can write such notes into a file.`
          : `The file has a note called “${ai.raw[0][0]}”, as programs write it that make pictures with AI. Read it below.`,
        ai.prompt && h('blockquote', { class: 'typed' }, short(ai.prompt, 600)),
        ai.not && h('p', { class: 'typed' }, h('b', `Not wanted in the ${it}: `), short(ai.not, 400)),
        ai.other && h('p', { class: 'typed' }, h('b', 'Also in the notes, but perhaps not used: '), short(ai.other, 400)),
        ai.model && h('p', { class: 'typed' }, `Model: ${short(ai.model, 200)}.`),
      ),
    ]);
  if (marks.has(AI_PART))
    out.push([
      1,
      `A label in the file says that parts of the ${it} were made or changed with AI. It does not say which parts, and a ${it} taken with a camera can carry it after a small touch-up.`,
    ]);
  else if (marks.has(AI_WHOLE))
    out.push([1, `A label in the file says that the ${it} was made by AI. Labels can be added or removed by anyone.`]);
  if (marks.has('c2pa'))
    out.push([
      1,
      h(
        'span',
        'The file carries Content Credentials, a signed record of how it was made and changed. This page does not check the signature. ',
        link('Check it there', 'https://contentcredentials.org/verify'),
        ` (you upload the ${it} to that site).`,
      ),
    ]);
  if (soft)
    out.push([
      1,
      `The file names “${soft.slice(0, 80)}” as the program that saved it, which can edit or make pictures. Many photographers use such programs only to sort or crop.`,
    ]);
  if (took && saved) {
    // two clocks with a known zone are compared as moments, else by what they showed
    const [a, b] = [took, saved].map(x => x.t - (took.z !== null && saved.z !== null ? x.z * 6e4 : 0));
    if (b - a > 6e4)
      out.push([
        0,
        `The data gives a later date for the last change (${saidTime(saved.t)}) than for the photo (${saidTime(took.t)}). Turning or exporting a picture does that too.`,
      ]);
  }
  if (!marks.size && !ai)
    out.push([
      0,
      `No label about ${other || out.length ? 'AI' : 'AI or editing'} was found. That proves nothing: most programs add none, and most sites remove them.`,
    ]);
  if (ex?.latitude === 0 && ex?.longitude === 0)
    out.push([0, 'The position is exactly 0, 0. That usually means the camera had none.']);
  return out;
}
export function mediaTab() {
  const out = h('div');
  let turn = null, // the file on screen; an answer for an earlier one is dropped
    shown = null, // its opened picture
    playing = null; // or its video
  /** Makes the field free for something new: { box, mine }. mine() is false once something else came after it. */
  function stage() {
    const me = (turn = Symbol());
    shown?.close?.(); // a decoded phone photo takes some 50 MB
    playing?.stop();
    shown = playing = null;
    // on a phone the answer lies below what was pressed
    if (compact()) {
      const p = out.closest('.panel');
      p.classList.add('landing'); // tall enough to reach the top of the screen while it is still empty
      p.scrollIntoView({ block: 'start' });
    }
    return { box: out, mine: () => turn === me };
  }
  /** from: { file, name, at, hash } when f is a picture taken out of a video. */
  async function look(f, from) {
    const step = h('span', 'Reading the file…');
    set(out, h('p', { class: 'note', role: 'status' }, h('span', { class: 'spin' }), ' ', step));
    const { mine } = stage();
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
    const pic = isPicture(kind),
      F = [
        ['File', f.name],
        from && ['Taken from', `${from.name}, at ${clock(from.at, 3)}`],
        ['Size', f.size < 1000 ? plural(f.size, 'byte') : `${size(f.size)} (${num(f.size)} bytes)`],
        ['Kind', !f.size ? '' : kind || 'Not known here'],
        !from && ['Last changed', when(f.lastModified) + ', as this device has it'],
        ['SHA-256', h('span', { class: 'mono' }, hash)],
      ].filter(Boolean),
      warn = []; // [strong, text]
    let ex = null,
      ai = null,
      img = null,
      film = null,
      small = null, // the preview hidden inside
      shot = null,
      said = {}; // what goes to the graph with it
    const odd = f.size > 0 && !from && kind !== 'ZIP' ? wrongName(f.name, kind) : null;
    if (odd) warn.push(odd);
    if (!f.size) warn.push([1, 'This file is empty. There is nothing in it that could be looked at.']);
    else if (pic) {
      step.textContent = 'Opening the picture…';
      try {
        img = await openPicture(f, kind);
        F.push([
          'Picture',
          `${num(img.width)} × ${num(img.height)} pixels${img.inside ? ', the preview inside the raw photo' : ''}`,
        ]);
        if (img.inside) warn.push([0, 'Browsers do not show raw photos. You see the preview that the camera put into the file.']);
        if (img.inside && (await isCut(f, kind)))
          warn.push([1, 'This file is cut off or damaged: a part that it announces is missing.']);
      } catch (e) {
        if (isRaw(kind) || kind === 'TIFF') {
          const cut = await isCut(f, kind);
          if (cut) warn.push([1, 'This file is cut off or damaged: a part that it announces is missing.']);
          else
            warn.push([
              0,
              `This kind of file is not shown by this browser. That says nothing against the file${/X3F|CRW/.test(kind) ? '' : ', and its camera data is still read'}. To see the picture, open it with another program.`,
            ]);
        } else
          warn.push([
            1,
            kind !== 'HEIC'
              ? `This browser cannot show this ${kind} file. It may be damaged, or too large to open.`
              : e?.message === 'damaged'
                ? 'This is an iPhone photo (HEIC), but it cannot be opened. It is damaged or cut off.'
                : 'This is an iPhone photo (HEIC). The part that opens such photos did not arrive. Check the connection and choose the photo again.',
          ]);
      }
      let whole = true, // false when a photo's own list of contents is broken
        source = f,
        labels = '';
      if (kind === 'HEIC' || kind === 'AVIF')
        try {
          source = await boxedCameraData(f);
        } catch {
          whole = false;
          source = null;
          warn.push([1, 'This file is damaged or cut off, so its camera data could not be read.']);
        }
      if (kind === 'WebP') {
        const p = await webpParts(f).catch(() => ({}));
        source = p.EXIF ? await bare(p.EXIF) : null;
        labels = p['XMP '] ? await p['XMP '].text() : '';
      }
      // of a Blob the reader sees the first 64 kB only, and notes of AI programs and camera makers are longer
      if (source && source !== f) source = await source.arrayBuffer();
      if (isRaw(kind)) {
        const d = await rawData(f, kind).catch(() => ({}));
        source = d.source || null;
        ex = d.ex || null;
      }
      let exifr = null;
      try {
        if (source) {
          ({ exifr } = await import('../../vendor/exifr.js'));
          const reading = iptc =>
            exifr.parse(source, {
              tiff: true,
              xmp: true,
              iptc,
              gps: true,
              icc: false,
              jfif: true,
              userComment: true,
              translateValues: true,
              // dates stay as they are written: they are the camera's clock, not that of this device
              reviveValues: false,
            });
          ex = await reading(true);
          // captions of agencies inside a TIFF make the reader give up on everything else
          if (ex?.errors) ex = await reading(false);
          // some raw photos keep the time beside the camera's name, where the reader has no word for it
          if (ex?.[36867]) ex.DateTimeOriginal ??= ex[36867];
        }
        if (ex?.errors) {
          // the reader hands its own errors over as if they were data
          delete ex.errors;
          if (!Object.keys(ex).length) ex = null;
        }
      } catch {
        /* no data inside, or none that can be read: said below */
      }
      if (ex?.UserComment ?? ex?.userComment) {
        ex.UserComment = comment(ex.UserComment ?? ex.userComment);
        delete ex.userComment;
      }
      const texts = await textsOf(f, kind).catch(() => []),
        xmp = labels || texts.find(x => /^XML:com\.adobe\.xmp$/i.test(x[0]))?.[1] || '';
      ai = aiNotes([
        ...texts.filter(x => !/^XML:/i.test(x[0])),
        ...(xmp ? labelNotes(xmp) : []),
        ...Object.entries(ex || {}).filter(([, v]) => typeof v === 'string'),
      ]);
      const marks = await contains(f.size > 64e6 ? f.slice(0, 64e6) : f, [AI_PART, AI_WHOLE, 'c2pa']).catch(() => new Set());
      if (source && exifr && img && !isRaw(kind)) small = await previewOf(source, exifr, img).catch(() => null);
      if (!mine()) return img?.close();
      shot = shotTime(ex);
      if (ex) {
        F.push(
          ['Taken', shotAt(shot)],
          ['Satellite time', clocks(ex, shot).said],
          ['Camera', ai && /^\w+:\s*\{/.test(ex.Make || ex.Model || '') ? '' : cameraWords(ex)],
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
          ['Position', placeWords(ex)],
          ['Camera pointed', pointedWords(ex, shot ? shot.t : f.lastModified)],
        );
        const { warn: odd } = clocks(ex, shot),
          far = farZone(ex, shot);
        if (odd) warn.push([1, odd]);
        if (far) warn.push([0, far]);
      }
      if (from)
        warn.push([
          0,
          'This picture was taken out of a video here, so it carries no data of its own. Keep the video too: it is the original.',
        ]);
      else if (whole && !ai && !ex?.Make && !ex?.DateTimeOriginal)
        warn.push([0, 'No camera data. Most social sites and chat apps remove it, so this is common and proves nothing.']);
      if (small?.said) warn.push(small.said);
      if (!from) warn.push(...hints(ex, marks, ai));
    } else if (kind === 'PDF') {
      const { rows, notes } = await pdfInfo(f).catch(() => ({ rows: [], notes: ['The details of this PDF could not be read.'] }));
      if (!mine()) return;
      F.push(...rows);
      said = toldBy(rows);
      warn.push(...notes.map(n => [1, n]));
      if (!rows.some(r => /Title|Author|Made/.test(r[0])) && !notes.length)
        warn.push([0, 'The PDF gives no title, author or program.']);
    } else if (kind === 'ZIP') {
      const o = await officeInfo(f).catch(e => ({ kind, rows: [], notes: [[1, e.message]] }));
      if (!mine()) return;
      const name = wrongName(f.name, o?.kind || kind);
      if (name) warn.push(name);
      if (o) {
        F.find(r => r[0] === 'Kind')[1] = o.kind;
        F.push(...o.rows);
        said = toldBy(o.rows);
        warn.push(...o.notes);
      } else warn.push([0, 'This is a ZIP file. Unpack it and look at the files inside one by one.']);
    } else if (kind === 'Video' || kind === 'Audio') {
      film = await videoInfo(f).catch(() => null);
      // a recording of sound alone is often kept in the same kind of file as a video
      if (film && !film.w && film.sound) kind = 'Audio';
      F.find(r => r[0] === 'Kind')[1] = kind;
      const marks = await contains(f.size > 64e6 ? f.slice(0, 64e6) : f, [AI_PART, AI_WHOLE, 'c2pa']).catch(() => new Set());
      if (!mine()) return;
      if (film) {
        ai = aiNotes([...film.notes, ...labelNotes(film.xmp)]);
        // a large file can have its labels behind the pictures
        for (const m of [AI_PART, AI_WHOLE]) if (film.xmp.includes(m)) marks.add(m);
        if (film.ids.has('d8fec3d6')) marks.add('c2pa');
        F.push(...filmFacts(film, ai));
        ex = Object.fromEntries(film.raw);
        warn.push(...filmHints(film, kind === 'Audio' ? 'recording' : 'video'));
      } else if (kind === 'Video')
        warn.push([1, 'What this video says about itself could not be read. MP4, MOV, 3GP, WebM and MKV files can.']);
      else
        warn.push([
          0,
          'For this kind of recording only the size and the fingerprint are shown. M4A files say more about themselves.',
        ]);
      if (film || kind === 'Video')
        warn.push(...hints(null, marks, ai, kind === 'Audio' ? 'recording' : 'video', EDITORS.test(film?.software || '')));
    } else if (/^Older/.test(kind))
      warn.push([
        0,
        'Files of Word, Excel and PowerPoint from before 2007, and files locked with a password, are not looked into here. Open it there and save it in the new form to see who wrote it.',
      ]);
    else
      warn.push([
        0,
        'For this kind of file only the size and the fingerprint are shown. Pictures, videos, recordings, PDFs and Office files are looked into.',
      ]);
    const spot = film ? film.place : ex?.latitude != null ? { lat: ex.latitude, lon: ex.longitude } : null,
      g = spot && !(spot.lat === 0 && spot.lon === 0) ? [spot.lat, spot.lon] : null,
      time = film ? filmTime(film) : (shot?.at ?? (satTime(ex)?.day ? satTime(ex).t : null)),
      raw =
        ex &&
        Object.entries(ex)
          .filter(([, v]) => v != null && typeof v !== 'object' && v !== '')
          .map(([k, v]) => [k, String(v).length > 300 ? String(v).slice(0, 300) + '… (cut)' : String(v)]),
      pics = h('div', { class: 'imgbox' }),
      /** The file as an item of the graph. */
      onGraph = () =>
        G.add('document', f.name, {
          by: 'Photos and files',
          facts: {
            'SHA-256': hash,
            Size: size(f.size),
            Taken: film ? film.taken || (film.made && when(film.made, 'UTC')) : shotAt(shot),
            Camera: film ? [film.make, film.model].filter(Boolean).join(' ') : ex && cameraWords(ex),
            Software: film ? film.software : ex?.Software,
            ...said,
            'Made with AI':
              ai && (ai.by ? `Probably, by its notes (${ai.by})` : `Perhaps, it has a note called “${ai.raw[0][0]}”`),
          },
        });
    set(
      out,
      h(
        'div',
        { class: 'row', style: { marginBottom: '8px' } },
        from && btn('‹ Back to the video', () => look(from.file), 'sm'),
        btn(
          'Keep as evidence',
          () =>
            keep(f, hash, from ? `Picture from the video “${from.name}” at ${clock(from.at, 3)}. Its SHA-256: ${from.hash}` : ''),
          'sm hot',
        ),
        from && btn('Save this picture', () => download(f.name, f), 'sm'),
        btn(
          'Add to graph',
          () => {
            G.step();
            const n = onGraph();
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
        g &&
          h(
            'a',
            {
              class: 'btn sm',
              href: geoLink({
                lat: g[0],
                lon: g[1],
                at: time,
                dir: film ? undefined : pointed(ex),
                mag: !film && magnetic(ex),
                name: f.name,
              }),
              title: 'The place on a satellite map, with the Sun and the shadows at that time',
            },
            'Open in Geolocation',
          ),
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
      ai &&
        h(
          'details',
          { class: 'grp' },
          h('summary', 'The whole note of the AI program'),
          ai.raw.map(([k, t]) => [
            h('h4', k),
            h('pre', { class: 'mono evtext notetext' }, t.slice(0, 20000)),
            btn('Copy', () => copy(t), 'sm'),
          ]),
        ),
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
    if (kind === 'Audio') {
      const url = URL.createObjectURL(f);
      playing = { stop: () => URL.revokeObjectURL(url) };
      pics.replaceWith(h('audio', { src: url, controls: true, class: 'sound', 'aria-label': `Recording ${f.name}` }));
      return;
    }
    if (kind === 'Video') {
      playing = player(f, {
        fps: film?.fps,
        still: (file, at) => look(file, { file: f, name: f.name, at, hash }),
      });
      pics.replaceWith(playing.el);
      return;
    }
    if (!img) return;
    shown = img;
    const s = Math.min(1, 1100 / Math.max(img.width, img.height)),
      q = h('input', { type: 'range', min: 60, max: 98, value: 90, 'aria-label': 'Quality used for the check' }),
      qv = h('span', { class: 'mono' }, '90'),
      ef = h('figure', { 'aria-live': 'polite' }),
      other = kind === 'HEIC' || kind === 'TIFF' || isRaw(kind), // kinds that few sites take
      levels = [], // the last finished check
      large = start => enlarge(f.name, img, levels, start),
      // a picture that opens large when it is pressed
      press = (c, start, what) =>
        h('button', { class: 'larger', onclick: () => large(start), 'aria-label': `${what}, large` }, c),
      steps = n => (n < 10 ? n.toFixed(1) : String(Math.round(n))),
      example = (name, text) =>
        h(
          'figure',
          h('img', { src: `assets/levels-${name}.webp`, alt: '', loading: 'lazy', width: 600, height: 198 }),
          h('figcaption', text),
        ),
      examples = h(
        'details',
        { class: 'grp' },
        h('summary', 'How to read this, with two examples'),
        h(
          'p',
          { class: 'fine' },
          'The brightness is relative: the strongest changes of a picture are always shown bright, even when they are tiny. So look for a part that differs from others like it, not for brightness. The number under the picture says how strong the changes are.',
        ),
        h(
          'div',
          { class: 'imgbox' },
          example('untouched', 'A photo as it was saved. Edges and noise light up everywhere in the same way.'),
          example('pasted', 'The same photo with a second, small lighthouse pasted in. The new part stands out as a whole.'),
        ),
        h('p', { class: 'fine' }, 'Photo: NASA.'),
      ),
      note =
        kind === 'JPEG'
          ? 'Error levels: how much each part changes when the picture is saved once more, worked out at full size. Parts that differ from similar parts nearby may come from another picture or were saved at another time. Edges, text and noise always differ. A hint, not proof, and an even picture is no proof either.'
          : img.inside
            ? 'This is the preview inside a raw photo. Its error levels tell little, because the camera saved it only once.'
            : `This is a ${kind} file. Error levels tell little about it, because they need the traces of earlier JPEG saves.`;
    let round = 0,
      top = 0; // the scale of the first check, which the others keep
    const run = async () => {
      const now = ++round,
        going = () => mine() && now === round,
        p = h('span', 'Checking the picture…');
      set(ef, h('p', { class: 'note' }, h('span', { class: 'spin' }), ' ', p));
      try {
        const c = await errorLevels(img, {
          quality: q.value / 100,
          top,
          goOn: going,
          seen: (n, all) => (p.textContent = `Checking the picture, ${percent(n, all)}…`),
        });
        if (c && going()) {
          const first = !top;
          top = c.top;
          levels.splice(0, 1, { name: 'Error levels', img: c.canvas });
          set(
            ef,
            press(c.canvas, 0, 'Error levels'),
            h(
              'figcaption',
              h(
                'b',
                `The colours change by ${steps(c.mean)} of 255 steps on average. ${first ? 'The strongest changes, shown nearly white, are' : 'Nearly white still stands for'} ${steps(c.top)} steps${first ? ' and more' : ', so the checks can be compared'}.`,
              ),
              ' ',
              note,
            ),
          );
        }
      } catch {
        if (going()) set(ef, h('p', { class: 'err' }, 'The picture is too large for this check on this device.'));
      }
    };
    q.oninput = () => {
      qv.textContent = q.value;
    };
    q.onchange = run;
    pics.append(
      h(
        'figure',
        press(shrink(img, img.width * s, img.height * s), -1, 'The picture'),
        h('figcaption', img.inside ? 'The preview inside' : 'The picture', '. Press it to see it large.'),
      ),
      small ? h('figure', { class: 'inside' }, small.canvas, h('figcaption', small.text)) : '',
      ef,
    );
    pics.after(
      h('label', { class: 'f', style: { maxWidth: '300px', margin: '8px 0' } }, h('span', 'Quality used for the check: ', qv), q),
      examples,
      readingOf(img, (kind, label, facts) => {
        G.step();
        const n = G.add(kind, label, { facts, by: 'Photos and files' }, { node: onGraph(), rel: 'shows', c: 2 });
        G.changed();
        G.pick([n.id]);
        toast('Added to the graph');
      }),
      h('h3', 'Find where else it appears'),
      h(
        'p',
        { class: 'fine' },
        'These sites ask you to upload the picture there. Nothing is sent from here. They show look-alikes too, so compare each result yourself.',
        (from || other) && ' Save it as a file first:',
      ),
      h(
        'div',
        { class: 'row', style: { gap: '4px 12px' } },
        from && btn('Save this picture', () => download(f.name, f), 'sm'),
        other && btn('Save a JPEG copy', () => jpegCopy(img, f.name), 'sm'),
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
  const pr = panel('Result', out, { hide: false });
  pr.classList.add('fill');
  set(out, h('p', { class: 'note' }, 'What the file says about itself, or how the pictures compare, appears here.'));
  return h(
    'div',
    { class: 'desk two roomy' },
    h(
      'div',
      { class: 'stack' },
      panel(
        'Photos and files',
        h(
          'div',
          { class: 'col' },
          h(
            'p',
            { class: 'note' },
            'Camera data, position, fingerprint and signs of editing. Files are read on this device and never uploaded.',
          ),
          dropZone(
            'Drop a picture, video, PDF or Office file here, or press to choose',
            'image/*,video/*,audio/*,.heic,.heif,.avif,.mov,.mp4,.m4v,.m4a,.3gp,.webm,.mkv,.tif,.tiff,.dng,.cr2,.cr3,.crw,.nef,.arw,.raf,.rw2,.orf,.pef,.srw,.x3f,.iiq,.3fr,application/pdf,.docx,.docm,.dotx,.xlsx,.xlsm,.xltx,.pptx,.pptm,.ppsx,.potx,.odt,.ods,.odp',
            f => look(f),
          ),
          h(
            'p',
            { class: 'fine' },
            'On an iPhone the photo picker may hand over a converted copy without all data. For the original, save the photo to Files and choose it there.',
          ),
        ),
        { hide: false },
      ),
      comparePanel(dropZone, stage),
    ),
    h('div', { class: 'stack' }, pr),
  );
}

/* ---- evidence room ---- */
const said = t => (t ? `“${String(t).slice(0, 200)}”` : 'nothing');
let warned = false; // said once
/** Gives the fingerprint of the file, or false when it was not kept. quiet: the caller says how it went, except when it failed.
    twin() is called when the same file is there already. */
export async function keep(f, hash, note = '', quiet = false, twinned) {
  try {
    const sha = hash || (await sha256(f)),
      twin = (await evidenceOf(M.c.id)).find(x => x.sha === sha);
    if (twin) {
      if (!quiet)
        toast(`Already kept${twin.name === f.name ? '' : ` as “${twin.name}”`} on ${when(twin.at)}. Nothing was added.`);
      twinned?.();
      return sha;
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
    return sha;
  } catch (e) {
    toast(`“${f.name}” was NOT kept. ${saveError(e)}`, 'bad');
    return false;
  }
}
export function evidenceTab() {
  const out = h('div'),
    show = h('div', { class: 'evshow' }),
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
  /** The items a file belongs to and the links it proves, each one press away, and a button to choose them. */
  const owners = f => {
    const { items, links } = ownersOf(f.sha),
      go = ids => e => {
        e.stopPropagation();
        G.pick(ids);
        location.hash = '#/investigate/graph';
      },
      name = i => G.nameOf(G.node(i)).slice(0, 40);
    return h(
      'div',
      { class: 'owners' },
      (items.length > 0 || links.length > 0) && h('span', { class: 'fine' }, 'Belongs to'),
      items.map(n => btn(G.nameOf(n).slice(0, 60), go([n.id]), 'sm')),
      links.map(e => btn(`${name(e.a)} ${e.label.slice(0, 40)} ${name(e.b)}`, go([e.a, e.b]), 'sm')),
      btn(
        items.length ? 'Change' : 'Belongs to…',
        e => {
          e.stopPropagation();
          belongs(f, draw);
        },
        'sm ghost',
        { 'aria-label': `Choose what ${f.name} belongs to` },
      ),
    );
  };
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
    // a file that was pressed on an item or a link
    const want = wanted.sha && l.find(f => f.sha === wanted.sha);
    wanted.sha = '';
    if (want) view(want).then(() => pv.scrollIntoView({ block: 'nearest' }));
    if (!l.length) return set(out, h('p', { class: 'note' }, 'No evidence in this case yet.'), work);
    const remove = async f => {
      if (!confirm(`Delete “${f.name}” from this browser? The case log keeps its name and fingerprint, but not the file.`))
        return;
      try {
        await idb.del('files', f.id);
        for (const x of Object.values(ownersOf(f.sha)).flat()) {
          x.files = x.files.filter(y => y.sha !== f.sha);
          if (!x.files.length) delete x.files;
        }
        bus.dispatchEvent(new Event('files'));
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
                owners(f),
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
        { onpick: view, label: 'Evidence in this case', cards: true },
      ),
    );
  }
  async function view(f) {
    pv.show();
    unview();
    const url = URL.createObjectURL(f.blob),
      mine = (viewing = { id: f.id, url }), // stays readable until another file is shown, so a long video plays to its end
      gone = () => viewing !== mine,
      none = why => h('p', { class: 'note' }, why),
      // photos and videos often come without a type, so their first bytes decide
      kind = /^(text|audio)\/|json$|xml$/.test(f.type || '') ? '' : await kindOf(f.blob).catch(() => ''),
      t =
        f.type ||
        (kind === 'Video'
          ? 'video/'
          : kind === 'Audio'
            ? 'audio/'
            : kind === 'PDF'
              ? 'application/pdf'
              : kind === 'Text'
                ? 'text/'
                : '');
    if (gone()) return;
    let body = none('No preview for this kind of file. Save it to open it with another program.');
    if ((isPicture(kind) || t.startsWith('image/')) && t !== 'image/svg+xml') {
      const cannot = () => none('This browser cannot show this picture. Save it to open it with another program.');
      // a press opens it large
      const large = async () => {
          const img = await openPicture(f.blob, kind).catch(() => null);
          if (!img) return toast('This picture could not be opened large.', 'bad');
          enlarge(f.name, img).addEventListener('close', () => img.close?.());
        },
        larger = pic => h('button', { class: 'larger', onclick: large, 'aria-label': `${f.name}, large` }, pic),
        first = h('img', { src: url, alt: f.name, class: 'evpic' });
      body = larger(first);
      first.onerror = async () => {
        if (kind !== 'HEIC' && !isRaw(kind)) return body.replaceWith(cannot());
        // iPhone photos are opened by the decoder in this app where the browser cannot, and raw photos have a preview inside
        const wait = spinner('Opening the photo…');
        body.replaceWith(wait);
        const img = await openPicture(f.blob, kind).catch(() => null);
        if (gone() || !img) return img ? img.close() : wait.replaceWith(cannot());
        const s = Math.min(1, 1600 / Math.max(img.width, img.height)),
          c = shrink(img, img.width * s, img.height * s);
        c.className = 'evpic';
        wait.replaceWith(larger(c));
        img.close();
      };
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
    { class: 'desk two roomy' },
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
              const n = { kept: 0, twin: 0, lost: 0 };
              for (const [i, f] of fs.entries()) {
                work.textContent = `Keeping ${i + 1} of ${fs.length}: ${f.name}`;
                const ok = await keep(f, null, '', true, () => {
                  n.twin++;
                  n.kept--;
                });
                n[ok ? 'kept' : 'lost']++;
              }
              work.textContent = '';
              toast(
                `${plural(n.kept, 'file')} kept${n.twin ? `, ${n.twin} already here` : ''}${n.lost ? `, ${n.lost} NOT kept` : ''}.`,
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
