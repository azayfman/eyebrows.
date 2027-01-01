// Files that are not what they say: ZIP files that unpack to far more than they announce, pictures with a wrong ending, empty files.
// And what Word, Excel and PowerPoint files say about themselves. Without a browser.
import { caseText, unzip, unpack, zip } from '../js/inv/evidence.js';
import { wrongName } from '../js/inv/filename.js';
import { officeInfo } from '../js/inv/office.js';
import { kindOf } from '../js/inv/picture.js';
import { checks } from './lib.mjs';
import { HEIC, MOV, WEBM, packed, word } from './media-files.mjs';
const { check, done } = checks('media-kinds');

const why = f => f.then(x => x, e => e.message); // prettier-ignore

/* ---- ZIP files that unpack to more than they say ---- */
{
  const text = Buffer.from('a case '.repeat(1000)),
    z = await unzip(packed([['a.txt', text], ['dir/b.txt', Buffer.alloc(0)]])); // prettier-ignore
  check('an honest compressed ZIP opens', z.size === 2 && (await z.get('a.txt').text()) === String(text), [...z.keys()]);
  const nothing = Buffer.alloc(40e6),
    was = process.memoryUsage().arrayBuffers;
  let peak = 0;
  const watch = setInterval(() => (peak = Math.max(peak, process.memoryUsage().arrayBuffers - was)), 1),
    lie = packed([['case.json', nothing, 1000]]);
  check('the made-up file is small', lie.size < 60e3, lie.size);
  check('a file that grows past the size it gives is not opened', /There is more in “case\.json”/.test(await why(unzip(lie))));
  check('nor as the copy of a case', /There is more in “case\.json”/.test(await why(unpack(lie))));
  clearInterval(watch);
  check('and is not unpacked as a whole first', peak < 30e6, peak);
  check(
    'a ZIP that says so itself is refused at the limit',
    /too large to open/.test(await why(unzip(packed([['a.kml', nothing]]), { most: 1e6 }))),
  );
  const some = packed([['big.png', nothing], ['doc.kml', Buffer.from('<kml/>')]]); // prettier-ignore
  check(
    'files that are not asked for do not count',
    [...(await unzip(some, { only: /\.kml$/, most: 1e6 })).keys()].join() === 'doc.kml',
  );
  check(
    'several together count',
    /too large to open/.test(await why(unzip(packed([1, 2, 3].map(i => [i + '.kml', Buffer.alloc(4e5)])), { most: 1e6 }))),
  );
  // 60 files of 40 MB each, all of them honest: more than a case may unpack to
  const many = packed(Array.from({ length: 60 }, (_, i) => [`evidence/files/${i}`, Buffer.alloc(0), 40e6]));
  check('so does a whole case', /too large to open here\. Save the ZIP again without compression/.test(await why(unzip(many))));
  check('a case of 101 MB is no case', /too large to open/.test(await why(caseText({ size: 101e6, text: () => 'read' }))));
  const own = await unpack(await zip([['case.json', '{"a":1}']]));
  check('the app opens what it saved itself', own.text === '{"a":1}' && !own.bad.length, own);
}

/* ---- what a file is, by what is in it and not by its name ---- */
{
  const bin = s => Buffer.from(s + '\0'.repeat(40), 'latin1'),
    PNG = bin('\x89PNG\r\n\x1a\n'),
    WEBP = bin('RIFF\x10\0\0\0WEBPVP8 '),
    of = (name, b, type = '') => kindOf(new File([b], name, { type }));
  for (const [what, name, b, type, want] of [
    ['a text that calls itself a photo', 'fake.jpg', 'just words, and ümlauts', 'image/jpeg', 'Text'],
    ['a web page', 'a.jpg', '<!DOCTYPE html><html>', 'image/jpeg', 'Web page'],
    ['a drawing', 'a.svg', '<?xml version="1.0"?><svg xmlns="x"/>', '', 'SVG'],
    ['numbers without a meaning', 'a.jpg', Buffer.from([200, 1, 2, 3, 250, 0, 9]), 'image/jpeg', ''],
    ['an empty file', 'a.jpg', '', 'image/jpeg', ''],
    ['a PNG called .jpg', 'a.jpg', PNG, 'image/jpeg', 'PNG'],
    ['an iPhone photo called .jpg', 'a.jpg', HEIC, 'image/jpeg', 'HEIC'],
    ['a WebP picture', 'a.webp', WEBP, '', 'WebP'],
    ['a video', 'a.mov', MOV, '', 'Video'],
    ['a WebM video', 'a.webm', WEBM, '', 'Video'],
    ['an MP3 without a title', 'a.mp3', bin('\xff\xfb\x90\x64'), '', 'Audio'],
    ['a recording that begins anywhere', 'a.mp3', bin('\x80\x90'), 'audio/mpeg', 'Audio'],
    ['a program for Windows', 'a.jpg', bin('MZ\x90\0\x03'), 'image/jpeg', 'Windows program'],
    ['words that begin like one', 'a.txt', 'MZ is how it begins', '', 'Text'],
    ['a bitmap', 'a.bmp', bin('BM\x46\0\0\0\0\0\0\0\x36\0\0\0\x28\0\0\0'), '', 'BMP'],
    ['words that begin like one', 'a.txt', 'BMW is a car', '', 'Text'],
    ['two bytes for each letter', 'a.txt', Buffer.from('\ufeffwords', 'utf16le'), '', 'Text'],
  ])
    check(`${what} is ${want || 'not known'}`, (await of(name, b, type)) === want, await of(name, b, type));
  for (const [name, kind, want] of [
    [
      'fake.jpg',
      '',
      'The name ends in .jpg, but the contents are not a JPEG picture. Somebody gave it another name, or it is damaged.',
    ],
    ['fake.jpg', 'Text', 'The name ends in .jpg, but the contents are text. Somebody gave it another name, or it is damaged.'],
    ['a.JPG', 'PNG', 'The name ends in .jpg, but the contents are a PNG picture. Sites and programs that save a picture in another form often keep the old ending.'], // prettier-ignore
    ['a.jpeg', 'HEIC', 'The name ends in .jpeg, but the contents are an HEIC picture. Sites and programs that save a picture in another form often keep the old ending.'], // prettier-ignore
    ['a.pdf', 'Word document', 'The name ends in .pdf, but the contents are a Word document. Somebody gave it another name, or it is damaged.'], // prettier-ignore
    ['a.mp3', '', 'The name ends in .mp3, but the contents do not look like a recording. Somebody gave it another name, or it is damaged.'], // prettier-ignore
    [
      'a.docx',
      'ZIP',
      'The name ends in .docx, but the contents are a ZIP file. Somebody gave it another name, or it is damaged.',
    ],
    ['a.jpg', 'JPEG'],
    ['a.tif', 'Raw photo (Nikon NEF)'],
    ['a.nef', 'Raw photo (Nikon NEF)'],
    ['a.mp4', 'Audio'],
    ['a.docx', 'Word document with macros'],
    ['a.docx', 'Older Office file, or one locked with a password'],
    ['notes.xyz', ''],
    ['no ending', 'PNG'],
    ['.jpg.png', 'PNG'],
  ]) {
    const [, said] = wrongName(name, kind) || [];
    check(`${name} that is ${kind || 'unknown'}: ${want ? 'said' : 'nothing to say'}`, said === want, said);
  }
}

/* ---- what Office files say about themselves ---- */
{
  const told = async b => {
      const o = await officeInfo(b);
      return o && `${o.kind} | ${o.rows.filter(r => r[1]).map(r => r.join(': ')).join(' | ')} | ${o.notes.map(n => n[1].slice(0, 22)).join(' ')}`; // prettier-ignore
    },
    is = async (what, b, want) => {
      const t = await told(b);
      check(what, t === want, t);
    };
  await is(
    'a Word file names its author, its last editor, the company and the time spent on it',
    word(),
    'Word document | Title: Plan "B" | Author: Ann Example & Co | Last changed by: Bob Sample | Company: Example Ltd | Made: 1 May 2026, 10:00 UTC | Last saved: 2 May 2026, 11:30 UTC | Time spent on it: 2 hours, 5 minutes | Times saved: 7 | Program: Microsoft Office Word 16 | The names come from th',
  );
  const types = t => ['[Content_Types].xml', `<Types><Override ContentType="application/vnd.${t}.main+xml"/></Types>`];
  await is(
    'an Excel file with macros and without names',
    packed([types('ms-excel.sheet.macroEnabled')]),
    'Excel workbook with macros |  | The file names no auth There are macros insid',
  );
  await is(
    'dates that cannot be are pointed out',
    packed([
      types('openxmlformats-officedocument.presentationml.presentation'),
      ['docProps/core.xml', '<cp:coreProperties><dcterms:created xsi:type="dcterms:W3CDTF">2026-05-02T10:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-05-01T10:00:00Z</dcterms:modified></cp:coreProperties>'], // prettier-ignore
    ]),
    'PowerPoint presentation | Made: 2 May 2026, 10:00 UTC | Last saved: 1 May 2026, 10:00 UTC | The file names no auth By its own dates the f',
  );
  await is(
    'a file of LibreOffice, whose times have no zone',
    packed([
      ['mimetype', 'application/vnd.oasis.opendocument.text'],
      ['meta.xml', '<office:meta><meta:initial-creator>Ann Example</meta:initial-creator><meta:creation-date>2026-05-01T10:00:00.123</meta:creation-date><dc:date>2026-05-01T11:45:00</dc:date><meta:editing-duration>PT1H5M9S</meta:editing-duration><meta:generator>LibreOffice/24.2.7.2$Linux_X86_64 LibreOffice_project/420</meta:generator><dc:creator>Bob Sample</dc:creator></office:meta>'], // prettier-ignore
    ]),
    'OpenDocument text | Author: Ann Example | Last changed by: Bob Sample | Made: 1 May 2026, 10:00 (no time zone given) | Last saved: 1 May 2026, 11:45 (no time zone given) | Time spent on it: 65 minutes | Program: LibreOffice 24.2.7.2 | The names come from th',
  );
  check('another ZIP is no Office file', (await officeInfo(packed([['a.txt', 'x']]))) === null);
  check(
    'a bomb in such a file is refused',
    /too large to open/.test(await why(officeInfo(packed([types('x'), ['docProps/app.xml', Buffer.alloc(40e6)]])))),
  );
}

done();
