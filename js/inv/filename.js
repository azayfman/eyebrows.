// Whether the name of a file fits what is in it. A picture that is no picture, or another kind of one, is worth a look.
import { isRaw } from './raw.js';

const AN = kind => (/^[AEIOU]|^HEIC/.test(kind) && !/^Un/.test(kind) ? 'an' : 'a');
/* The endings, what they promise, and the kinds that keep it. */
const SAYS = [
  [/^(jpe?g|jpe|jfif)$/, 'JPEG picture', /^JPEG$/],
  [/^png$/, 'PNG picture', /^PNG$/],
  [/^gif$/, 'GIF picture', /^GIF$/],
  [/^webp$/, 'WebP picture', /^WebP$/],
  [/^bmp$/, 'BMP picture', /^BMP$/],
  [/^hei[cf]$/, 'HEIC picture', /^HEIC$/],
  [/^avif$/, 'AVIF picture', /^AVIF$/],
  [/^tiff?$/, 'TIFF picture', /^TIFF$|^Raw/],
  [/^(dng|cr[23w]|nef|arw|raf|rw2|orf|pef|srw|x3f|iiq|3fr)$/, 'raw photo', /^TIFF$|^Raw/],
  [/^pdf$/, 'PDF', /^PDF$/],
  [/^(mp4|m4v|mov|3gp|webm|mkv|avi|wmv|flv|mpe?g)$/, 'video', /^(Video|Audio)$/],
  [/^(mp3|m4a|wav|ogg|oga|opus|flac|aac|amr|aiff?|wma)$/, 'recording', /^(Video|Audio)$/],
  [/^do[ct][xm]$/, 'Word file', /^Word|^Older/],
  [/^xl[st][xm]$/, 'Excel file', /^Excel|^Older/],
  [/^(pp[ts]|pot)[xm]$/, 'PowerPoint file', /^PowerPoint|^Older/],
  [/^(do[ct]|xl[st]|pp[ts])$/, 'Office file', /^(Word|Excel|PowerPoint|Older|Text|Web)/],
  [/^od[tspg]$/, 'OpenDocument file', /^OpenDocument/],
  [/^(zip|kmz)$/, 'ZIP file', /^ZIP$/],
];
const PICTURE = /^(JPEG|PNG|GIF|WebP|BMP|HEIC|AVIF|TIFF|JPEG XL)$/;
/** [strong, sentence] when the ending of the name promises something else than kind, or null. kind: '' when nobody knows. */
export function wrongName(name, kind) {
  const end = /\.(\w{2,5})$/.exec(name)?.[1].toLowerCase(),
    [, says, fits] = SAYS.find(([re]) => re.test(end || '')) || [];
  if (!says || fits.test(kind)) return null;
  const is = PICTURE.test(kind) ? `${kind} picture` : isRaw(kind) ? 'raw photo' : kind === 'ZIP' ? 'ZIP file' : /^(Video|Audio|Text)$/.test(kind) ? kind.toLowerCase() : kind, // prettier-ignore
    start = `The name ends in .${end}, but the contents are `,
    // recordings and videos can begin in many ways, the others cannot
    not = /^(video|recording)$/.test(says) ? start.replace('are ', 'do not look like ') : `${start}not `;
  if (PICTURE.test(kind) && / picture$| photo$/.test(says))
    return [0, `${start}${AN(kind)} ${is}. Sites and programs that save a picture in another form often keep the old ending.`];
  return [
    1,
    `${kind ? `${start}${/^(Text|Audio)$/.test(kind) ? is : `${AN(is)} ${is}`}` : `${not}${AN(says)} ${says}`}. Somebody gave it another name, or it is damaged.`,
  ];
}
