// What Word, Excel and PowerPoint files say about themselves, and those of LibreOffice. Each is a ZIP with a few small lists inside.
import { day, plural, when } from '../core/dom.js';
import { unzip } from './evidence.js';

const KINDS = [
    [/wordprocessingml\.template|word\.template/, 'Word template'],
    [/wordprocessingml|ms-word\.document/, 'Word document'],
    [/spreadsheetml\.template|excel\.template/, 'Excel template'],
    [/spreadsheetml|ms-excel\.(?:sheet|addin)/, 'Excel workbook'],
    [/presentationml\.template|powerpoint\.template/, 'PowerPoint template'],
    [/presentationml\.slideshow|powerpoint\.slideshow/, 'PowerPoint slide show'],
    [/presentationml|ms-powerpoint\.presentation/, 'PowerPoint presentation'],
    [/visio/, 'Visio drawing'],
  ],
  OPEN = [
    [/opendocument\.text/, 'OpenDocument text'],
    [/opendocument\.spreadsheet/, 'OpenDocument spreadsheet'],
    [/opendocument\.presentation/, 'OpenDocument presentation'],
    [/opendocument\.graphics/, 'OpenDocument drawing'],
    [/epub\+zip/, 'E-book (EPUB)'],
  ];
const named = (l, t) => l.find(([re]) => re.test(t))?.[1];
/** The words between <dc:title> and its end, whatever stands before the colon. */
const word = (xml, tag) => {
  const m = new RegExp(`<(?:[\\w-]+:)?${tag}(?:\\s[^>]*)?>([^<]*)<`).exec(xml || '');
  return (m?.[1] || '')
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, ten, hex, n) =>
      n
        ? ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[n] ?? all)
        : (c => (c < 0x110000 ? String.fromCodePoint(c) : ''))(ten ? +ten : parseInt(hex, 16)),
    )
    .trim()
    .slice(0, 300);
};
/** "Microsoft Office Word 16", and "LibreOffice 24.2" for "LibreOffice/24.2$Linux_X86_64 …" */
const program = (name, version = '') =>
  /\d/.test(name) ? name.replace(/^([^/]+)\/([\d.]+)\$.*$/, '$1 $2') : [name, version.replace(/^(\d+)\.0+$/, '$1')].filter(Boolean).join(' '); // prettier-ignore
/** "2026-05-01T10:00:00Z" as a moment; LibreOffice writes the clock of its computer, without a zone. */
const moment = t =>
    /(?:Z|[+-]\d\d:?\d\d)$/.test(t)
      ? when(Date.parse(t), 'UTC')
      : /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(t)
        ? `${day(t.slice(0, 10))}, ${t.slice(11, 16)} (no time zone given)`
        : day(t),
  lasting = min =>
    !(min >= 1) ? '' : min < 90 ? plural(Math.round(min), 'minute') : `${plural(Math.floor(min / 60), 'hour')}, ${plural(Math.round(min % 60), 'minute')}`; // prettier-ignore

/**
 * { kind, rows: [[name, text]], notes: [[strong, sentence]] } for a file that is a ZIP, or null when it is some other kind of ZIP.
 * Rows without a text are left in, as facts() leaves them out.
 */
export async function officeInfo(f) {
  const z = await unzip(f, { only: /^(?:\[Content_Types\]|docProps\/(?:core|app)|meta)\.xml$|^mimetype$/, most: 8e6 }),
    read = async n => (z.has(n) ? z.get(n).text() : ''),
    types = await read('[Content_Types].xml'),
    sort = await read('mimetype'),
    kind = named(KINDS, types) || named(OPEN, sort);
  if (!kind) return null;
  const core = await read('docProps/core.xml'),
    app = await read('docProps/app.xml'),
    meta = await read('meta.xml'),
    notes = [],
    macros = /macroEnabled|vbaProject/i.test(types);
  let x;
  if (meta && !core) {
    const spent = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(word(meta, 'editing-duration')) || [];
    x = {
      title: word(meta, 'title'),
      subject: word(meta, 'subject'),
      author: word(meta, 'initial-creator'),
      last: word(meta, 'creator'),
      made: word(meta, 'creation-date'),
      saved: word(meta, 'date'),
      printed: word(meta, 'print-date'),
      spent: (+spent[1] || 0) * 1440 + (+spent[2] || 0) * 60 + (+spent[3] || 0),
      times: +word(meta, 'editing-cycles'),
      by: program(word(meta, 'generator')),
      text: word(meta, 'description'),
    };
  } else
    x = {
      title: word(core, 'title'),
      subject: word(core, 'subject'),
      author: word(core, 'creator'),
      last: word(core, 'lastModifiedBy'),
      company: word(app, 'Company'),
      boss: word(app, 'Manager'),
      made: word(core, 'created'),
      saved: word(core, 'modified'),
      printed: word(core, 'lastPrinted'),
      spent: +word(app, 'TotalTime'),
      times: +word(core, 'revision'),
      by: program(word(app, 'Application'), word(app, 'AppVersion')),
      from: word(app, 'Template').replace(/^Normal(?:\.dotm?)?$/i, ''),
      text: word(core, 'description'),
      keys: word(core, 'keywords'),
    };
  if (x.author || x.last)
    notes.push([0, 'The names come from the settings of the program that saved the file. Anyone can type another name there.']);
  else if (!/EPUB/.test(kind))
    notes.push([0, 'The file names no author and no last editor. Some programs leave them out, and they can be taken out before a file is passed on.']); // prettier-ignore
  if (Date.parse(x.saved) < Date.parse(x.made) - 6e4)
    notes.push([
      1,
      'By its own dates the file was last saved before it was made. A clock was wrong, or somebody changed the dates.',
    ]);
  if (macros)
    notes.push([
      1,
      'There are macros inside, small programs that run when somebody allows them. Do not allow them in a file that you did not expect.',
    ]);
  return {
    kind: kind + (macros ? ' with macros' : ''),
    rows: [
      ['Title', x.title],
      ['Subject', x.subject],
      ['Author', x.author],
      ['Last changed by', x.last],
      ['Company', x.company],
      ['Manager', x.boss],
      ['Made', moment(x.made)],
      ['Last saved', moment(x.saved)],
      ['Last printed', moment(x.printed)],
      ['Time spent on it', lasting(x.spent)],
      ['Times saved', x.times > 0 ? String(x.times) : ''],
      ['Program', x.by],
      ['Template', x.from],
      ['Description', x.text],
      ['Keywords', x.keys],
    ],
    notes,
  };
}
