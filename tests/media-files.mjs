// Very small files made for the tests of Media forensics, as text, and what puts others together.
import { deflateRawSync } from 'node:zlib';
/** a picture of 64 × 48, the left half red and the right half blue */
export const HEIC = Buffer.from(
  'AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAX1tZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAABoQABAAAAAAAAAGUAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAA5waXRtAAAAAAABAAAA/WlwcnAAAADdaXBjbwAAAHZodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQAqQgEBA3AAAAMAkAAAAwAAAwAeoCCBBZbq5Ka5uAhoMCAAAAMDIAAAAwAhYgABAAZEAcFzwIkAAAATY29scm5jbHgAAQANAAaAAAAAFGlzcGUAAAAAAAAAQAAAAEAAAAAoY2xhcAAAAEAAAAABAAAAMAAAAAEAAAAAAAAAAv////AAAAACAAAAEHBpeGkAAAAAAwgICAAAABhpcG1hAAAAAAAAAAEAAQWBAgMFhAAAAG1tZGF0AAAAYSgBrwngOSMkv//6Mb//+EaeQ/a5hcF/+8JF9/fx5//7scK1w3PJhxHxos1tPLQOT8V4iXFP0xr6/VRVnhJ8mqqkKq2kOLIrmNw0cT1jcSva+dDZflzRsPNZQSpUBPEa+Pw=',
  'base64',
);
/** ten grey pictures, with the notes that a phone writes: place, model and time */
export const MOV = Buffer.from(
  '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',
  'base64',
);
/** ten pictures in one second, each brighter than the one before */
export const WEBM = Buffer.from(
  'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAQSEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHiTbuMU6uEElTDZ1OsggEvTbuMU6uEHFO7a1OsggNY7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmvCrXsYMPQkB7qYdIYXJib3VyTYCNTGF2ZjYwLjE2LjEwMVdBjUxhdmY2MC4xNi4xMDFEiYhAj0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIxMl7FWrDm0ecgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QF9eEA4JCwgUC6gTCagQJVsIRVuYEBElTDZ/xzc6BjwIBnyJpFo4dFTkNPREVSRIeNTGF2ZjYwLjE2LjEwMXNz1mPAi2PFiMTJexVqw5tHZ8ihRaOHRU5DT0RFUkSHlExhdmM2MC4zMS4xMDIgbGlidnB4Z8ihRaOIRFVSQVRJT05Eh5MwMDowMDowMS4wMDAwMDAwMDAAH0O2dUGi54EAo6iBAACAsAIAnQEqQAAwAABHCIWFiIWEiAICAAaOT8zHm/FYAP7/iYIAo6iBAGSAsAIAnQEqQAAwAABHCIWFiIWEiAICAAaOT8zHm/FYAP7/BdQAo6iBAMiAsAIAnQEqQAAwAABHCIWFiIWEiAICAAaOT8zHm/FYAP7+pTYAo6iBASyAsAIAnQEqQAAwAABHCIWFiIWEiAICAAaOT8zHm/FYAP79bkgAo6eBAZCAsAIAnQEqQAAwAABHCIWFiIWEiAICAAaOT8zHm/FYAP755ICjp4EB9ICwAgCdASpAADAAAEcIhYWIhYSIAgIABo5PzMeb8VgA/u9MQKOngQJYgLACAJ0BKkAAMAAARwiFhYiFhIgCAgAGjk/Mx5vxWAD+41QAo6eBAryAsAIAnQEqQAAwAABHCIWFiIWEiAICAAaOT8zHm/FYAP7194Cjp4EDIICwAgCdASpAADAAAEcIhYWIhYSIAgIABo5PzMeb8VgA/vxWoKOogQOEgLACAJ0BKkAAMAAARwiFhYiFhIgCAgAGjk/Mx5vxWAD+/kVgABxTu2tAtLuPs4EAt4r3gQHxggGw8IEDu4+zgWS3iveBAfGCAbDwgS27j7OByLeK94EB8YIBsPCBV7uQs4IBLLeK94EB8YIBsPCBgbuQs4IBkLeK94EB8YIBsPCBq7uQs4IB9LeK94EB8YIBsPCB1LuQs4ICWLeK94EB8YIBsPCB/buRs4ICvLeL94EB8YIBsPCCASa7kbOCAyC3i/eBAfGCAbDwggFPu5GzggOEt4v3gQHxggGw8IIBeA==',
  'base64',
);

/** A ZIP of compressed files: [path, bytes or text, the size it gives]. */
export function packed(files) {
  const out = [],
    index = [];
  let at = 0;
  for (const [path, data, says] of files) {
    const name = Buffer.from(path),
      b = deflateRawSync(data),
      size = says ?? Buffer.byteLength(data),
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

/** A Word file with everything that it says about itself, as Word writes it. */
export const word = () =>
  packed([
    [
      '[Content_Types].xml',
      '<?xml version="1.0"?><Types><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ],
    ['word/document.xml', '<w:document/>'],
    [
      'docProps/core.xml',
      '<?xml version="1.0"?><cp:coreProperties><dc:title>Plan &quot;B&quot;</dc:title><dc:subject/><dc:creator>Ann Example &amp; Co</dc:creator><cp:lastModifiedBy>Bob Sample</cp:lastModifiedBy><cp:revision>7</cp:revision><dcterms:created xsi:type="dcterms:W3CDTF">2026-05-01T10:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-05-02T11:30:00Z</dcterms:modified></cp:coreProperties>',
    ],
    [
      'docProps/app.xml',
      '<Properties><Template>Normal.dotm</Template><TotalTime>125</TotalTime><Application>Microsoft Office Word</Application><Company>Example Ltd</Company><AppVersion>16.0000</AppVersion></Properties>',
    ],
  ]);
/**
 * A JPEG with camera data put into it: jpeg, { tag: text } for the first list (271 make, 272 model, 305 software, 306 last change) and
 * for the list of the photo (36867 taken).
 */
export function withData(jpeg, tags, photo = {}) {
  const list = (o, at, more = []) => {
      const l = [...Object.entries(o).map(([t, s]) => [+t, 2, Buffer.from(s + '\0')]), ...more].sort((a, b) => a[0] - b[0]);
      let free = at + 2 + l.length * 12 + 4;
      const head = Buffer.alloc(free - at),
        rest = [];
      head.writeUInt16BE(l.length, 0);
      l.forEach(([tag, type, v], i) => {
        const o = 2 + i * 12;
        head.writeUInt16BE(tag, o);
        head.writeUInt16BE(type, o + 2);
        head.writeUInt32BE(type === 2 ? v.length : 1, o + 4);
        if (type === 4) head.writeUInt32BE(v, o + 8);
        else if (v.length <= 4) v.copy(head, o + 8);
        else {
          head.writeUInt32BE(free, o + 8);
          rest.push(v, Buffer.alloc(v.length % 2));
          free += v.length + (v.length % 2);
        }
      });
      return Buffer.concat([head, ...rest]);
    },
    has = Object.keys(photo).length > 0,
    size = list(tags, 8, has ? [[34665, 4, 0]] : []).length,
    data = Buffer.concat([
      Buffer.from('Exif\0\0MM\0*\0\0\0\x08', 'latin1'),
      list(tags, 8, has ? [[34665, 4, 8 + size]] : []),
      ...(has ? [list(photo, 8 + size)] : []),
    ]),
    mark = Buffer.from([0xff, 0xe1, (data.length + 2) >> 8, (data.length + 2) & 255]);
  return Buffer.concat([jpeg.subarray(0, 2), mark, data, jpeg.subarray(2)]);
}
