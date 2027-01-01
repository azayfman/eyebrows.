// Files that are not what they say: ZIP files that unpack to far more than they announce, pictures with a wrong ending, empty files.
// And what Word, Excel and PowerPoint files say about themselves. Without a browser.
import { deflateRawSync } from 'node:zlib';
import { caseText, unzip, unpack, zip } from '../js/inv/evidence.js';
import { checks } from './lib.mjs';
const { check, done } = checks('media-kinds');

/** A ZIP of compressed files: [path, bytes, the size it gives]. */
function packed(files) {
  const out = [],
    index = [];
  let at = 0;
  for (const [path, data, says] of files) {
    const name = Buffer.from(path),
      b = deflateRawSync(data),
      size = says ?? data.length,
      local = Buffer.alloc(30),
      head = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(b.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    head.writeUInt32LE(0x02014b50);
    head.writeUInt16LE(8, 10);
    head.writeUInt32LE(b.length, 20);
    head.writeUInt32LE(size, 24);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE(at, 42);
    out.push(local, name, b);
    index.push(head, name);
    at += 30 + name.length + b.length;
  }
  const end = Buffer.alloc(22),
    list = Buffer.concat(index);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return new Blob([...out, list, end]);
}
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

done();
