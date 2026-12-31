// The notes that picture programs with AI leave in a file: the words somebody typed, the model, the settings.
// Reads the text pieces of PNG, JPEG, WebP and GIF files itself, because the bundled reader skips most of them.
const latin = b => new TextDecoder('latin1').decode(b),
  bytes = async (f, a, b) => new Uint8Array(await f.slice(a, b).arrayBuffer()),
  MOST = 4e6; // a single note longer than this is not read
const unpack = async b =>
  new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());

/** A camera's user comment: eight bytes name the alphabet, then comes the text. */
export function comment(v) {
  if (typeof v === 'string') return v.replace(/\0+$/, '').trim();
  if (!(v?.length > 8)) return '';
  const b = v instanceof Uint8Array ? v : Uint8Array.from(v),
    kind = latin(b.subarray(0, 8)),
    rest = b.subarray(8);
  let t;
  if (/^UNICODE/.test(kind)) {
    // two bytes a letter, in either order; plain letters show which half is empty
    let even = 0,
      odd = 0;
    for (let i = 0; i + 1 < Math.min(rest.length, 400); i += 2) {
      even += !rest[i];
      odd += !rest[i + 1];
    }
    t = new TextDecoder(even >= odd ? 'utf-16be' : 'utf-16le').decode(rest);
  } else t = new TextDecoder().decode(/^(ASCII|JIS|\0)/.test(kind) ? rest : b);
  return t
    .replace(/\0+$/, '')
    .replace(/^\ufeff/, '')
    .trim();
}

async function png(f) {
  const out = [];
  for (let at = 8; at + 12 <= f.size;) {
    const head = await bytes(f, at, at + 8),
      len = new DataView(head.buffer).getUint32(0),
      kind = latin(head.subarray(4));
    if (kind === 'IEND' || at + 12 + len > f.size + 4) break;
    if (/^(tEXt|zTXt|iTXt)$/.test(kind) && len < MOST)
      try {
        const d = await bytes(f, at + 8, at + 8 + len),
          z = d.indexOf(0),
          key = latin(d.subarray(0, z));
        let text;
        if (kind === 'tEXt') {
          // the rules ask for latin letters, but these programs write UTF-8
          const raw = d.subarray(z + 1);
          try {
            text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
          } catch {
            text = latin(raw);
          }
        } else if (kind === 'zTXt') text = new TextDecoder().decode(await unpack(d.subarray(z + 2)));
        else {
          const lang = d.indexOf(0, z + 3),
            word = d.indexOf(0, lang + 1),
            raw = d.subarray(word + 1);
          text = new TextDecoder().decode(d[z + 1] ? await unpack(raw) : raw);
        }
        if (z > 0) out.push([key, text]);
      } catch {
        /* one damaged note: the others can still be read */
      }
    at += 12 + len;
  }
  return out;
}
/** The remarks of a JPEG file, which stand between its parts before the picture itself. */
async function jpeg(f) {
  const out = [],
    b = await bytes(f, 0, Math.min(f.size, 1e6));
  for (let at = 2; at + 4 < b.length && b[at] === 0xff;) {
    const kind = b[at + 1],
      len = b[at + 2] * 256 + b[at + 3];
    if (kind === 0xda || len < 2) break;
    if (kind === 0xfe) out.push(['Comment', new TextDecoder().decode(b.subarray(at + 4, at + 2 + len)).replace(/\0+$/, '')]);
    at += 2 + len;
  }
  return out;
}
/** The pieces of a WebP file by name: { 'EXIF': Blob, 'XMP ': Blob }. */
export async function webpParts(f) {
  const out = {};
  for (let at = 12; at + 8 <= f.size;) {
    const head = await bytes(f, at, at + 8),
      len = new DataView(head.buffer).getUint32(4, true),
      kind = latin(head.subarray(0, 4));
    if (kind === 'EXIF' || kind === 'XMP ') out[kind] = f.slice(at + 8, at + 8 + len);
    at += 8 + len + (len % 2);
  }
  return out;
}
/** Every text piece of a picture as [name, text]. */
export async function textsOf(f, kind) {
  if (kind === 'PNG') return png(f);
  if (kind === 'JPEG') return jpeg(f);
  return [];
}

/** The names and texts in a block of labels (XMP) that can say something about AI. */
export function labelNotes(xml) {
  const out = [],
    plain = t =>
      t
        .replace(/<[^>]*>/g, ' ')
        .replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[n])
        .replace(/\s+/g, ' ')
        .trim();
  for (const n of [
    'CreatorTool',
    'Software',
    'UserComment',
    'Credit',
    'AISystemUsed',
    'AIPromptInformation',
    'AIGC',
    'parameters',
  ]) {
    const m = new RegExp(`:${n}\\s*=\\s*"([^"]*)"|:${n}\\b[^>]*>([\\s\\S]*?)</[\\w-]+:${n}>`).exec(xml),
      t = m && plain(m[1] ?? m[2]);
    if (t) out.push([n, t]);
  }
  return out;
}

const parse = t => {
  try {
    const v = JSON.parse(t);
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
};
/** ComfyUI keeps its whole plan as a list of steps. The words stand in the steps that read text, the model in the loader. */
function plan(j) {
  const steps = Object.values(j.nodes || j).filter(x => x && typeof x === 'object'),
    words = [],
    models = [];
  for (const s of steps) {
    const kind = String(s.class_type || s.type || ''),
      v = s.inputs && !Array.isArray(s.inputs) ? Object.entries(s.inputs) : (s.widgets_values || []).map(x => ['text', x]);
    for (const [k, x] of v) {
      if (typeof x !== 'string' || !x.trim()) continue;
      if (/^(text|prompt|positive|text_[gl]|clip_l|t5xxl|string)$/i.test(k) && /text|prompt|string|encode/i.test(kind))
        words.push(x.trim());
      if (/ckpt|unet|model_name/i.test(k) || (/loader/i.test(kind) && /\.(safetensors|ckpt|gguf|sft)$/i.test(x)))
        models.push(x.trim());
    }
  }
  return { words: [...new Set(words)], model: [...new Set(models)].join(', ') };
}
const PROGRAMS =
  /\b(novelai|midjourney|stable diffusion|dall[·.\- ]?e|comfyui|invokeai|fooocus|leonardo\.ai|ideogram|draw things|adobe firefly|bing image creator)\b/i;
const SOME = 'a picture program with AI';
const cut = (t, re) => re.exec(t)?.[1]?.trim() || '';
/**
 * What the notes in a file say about an AI program, or null: { by, prompt, model, raw: [[name, text]] }. by is empty when only
 * the name of a note points to such a program.
 * notes: [[name, text]], from the text pieces, the camera data and the labels of the file.
 */
export function aiNotes(notes) {
  const raw = [];
  let by = '',
    prompt = '',
    model = '';
  const say = (program, note, words, m) => {
    if (!raw.some(r => r[1] === note[1])) raw.push(note);
    // the first that knows a program by its name wins over "a program"
    by ||= program;
    prompt ||= words || '';
    model ||= m || '';
  };
  for (const note of notes) {
    const [key, text] = [String(note[0]), String(note[1] ?? '').trim()],
      k = key.toLowerCase();
    if (!text) continue;
    const n = [key, text],
      j = /^[[{]/.test(text) ? parse(text) : null;
    // Automatic1111, Forge, Fooocus and all that copy their way of writing
    if (/\bSteps: ?\d+/.test(text) && /\b(Sampler|CFG scale|Seed): ?\S/.test(text))
      say(
        /fooocus/i.test(text) ? 'Fooocus' : 'Stable Diffusion or a program like it',
        n,
        text.split(/\n(?:Negative prompt:|Steps: ?\d)|(?:^|\s)Steps: ?\d/)[0],
        cut(text, /\bModel: ?([^,\n]+)/),
      );
    else if (j && (text.includes('"class_type"') || (Array.isArray(j.nodes) && ('links' in j || 'last_node_id' in j)))) {
      const p = plan(j);
      say('ComfyUI', n, p.words.join('\n\n'), p.model);
    } else if (/^(workflow|prompt):\s*\{/i.test(text) && parse(text.replace(/^\w+:\s*/, ''))) {
      // ComfyUI writes it like this into WebP files, where the name of the camera should stand
      const p = plan(parse(text.replace(/^\w+:\s*/, '')));
      say('ComfyUI', n, p.words.join('\n\n'), p.model);
    } else if (/^(invokeai|sd-metadata$|dream$)/.test(k))
      say(
        'InvokeAI',
        n,
        j ? j.positive_prompt || j.image?.prompt?.[0]?.prompt || j.image?.prompt || '' : cut(text, /^"?([^"]+)/),
        j?.model?.name || j?.model?.model_name || j?.model_weights,
      );
    else if (j && 'seed' in j && ('steps' in j || 'sampler' in j || 'scale' in j || 'c' in j)) {
      const novel = /novelai/i.test(notes.map(x => x[1]).join(' '));
      say(novel ? 'NovelAI' : SOME, n, j.prompt || j.c || '', j.model);
    } else if (/\bJob ID: ?[0-9a-f]{8}-[0-9a-f-]{20,}/i.test(text))
      say('Midjourney', n, text.replace(/\s*(--\w+ \S+\s*)*Job ID:.*$/s, ''), cut(text, /--v (\S+)/));
    else if (/\bmade with google ai\b|\bedited with google ai\b/i.test(text)) say('Google’s AI', n);
    else if (/^(aigc|tc260:aigc)$/.test(k) || (j && 'AIGC' in j)) say('an AI service that must label its pictures in China', n);
    else if (/^(aisystemused|aipromptinformation|aipromptwritername|aisystemversionused)$/.test(k))
      say(k === 'aisystemused' ? text.slice(0, 80) : SOME, n, k === 'aipromptinformation' ? text : '');
    else if (/^(software|creatortool|source|credit|artist|author|creator)$/.test(k) && PROGRAMS.test(text))
      say(PROGRAMS.exec(text)[0], n);
    else if (/^(title|description|comment)$/.test(k) && /^\W*ai[- ]generated( image| picture)?\W*$/i.test(text)) say(SOME, n);
    else if (k === 'parameters' || k === 'workflow') say('', n, k === 'parameters' ? text : '');
  }
  if (!raw.length) return null;
  // NovelAI writes the words into a note of their own
  if (!prompt) prompt = notes.find(x => String(x[0]).toLowerCase() === 'description')?.[1] || '';
  return { by, prompt: String(prompt).trim(), model: String(model || '').trim(), raw };
}
