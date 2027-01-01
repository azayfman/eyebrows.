// The notes that picture programs with AI leave in a file: the words somebody typed, the model, the settings.
// Reads the text pieces of PNG, JPEG, WebP and GIF files itself, because the bundled reader skips most of them.
import { inflate } from './inflate.js';
const latin = b => new TextDecoder('latin1').decode(b),
  bytes = async (f, a, b) => new Uint8Array(await f.slice(a, b).arrayBuffer()),
  MOST = 4e6; // a single note longer than this is not read
const unpack = async b => {
  const t = await inflate(new Blob([b]), 'deflate', 8 * MOST);
  if (!t) throw new Error('too large');
  return t.arrayBuffer();
};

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

/** The note pieces of a PNG file. "comf" is no part of the format: ComfyUI writes its plan so into moving pictures, behind them. */
async function png(f) {
  const out = [];
  for (let at = 8; at + 12 <= f.size;) {
    const head = await bytes(f, at, at + 8),
      len = new DataView(head.buffer).getUint32(0),
      kind = latin(head.subarray(4));
    if (kind === 'IEND' || at + 12 + len > f.size + 4) break;
    if (/^(tEXt|zTXt|iTXt|comf)$/.test(kind) && len < MOST)
      try {
        const d = await bytes(f, at + 8, at + 8 + len),
          z = d.indexOf(0),
          key = latin(d.subarray(0, z));
        let text;
        if (kind === 'tEXt' || kind === 'comf') {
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
/** The remarks of a GIF file, which stand between its pictures. */
async function gif(f) {
  const out = [],
    b = await bytes(f, 0, Math.min(f.size, 8e6)),
    table = v => (v & 0x80 ? 3 * 2 ** ((v & 7) + 1) : 0),
    /** The small pieces from here on, each with its length in front: [their text, where they end]. */
    pieces = (at, keep) => {
      let t = [];
      while (b[at]) {
        if (keep) t.push(b.subarray(at + 1, at + 1 + b[at]));
        at += b[at] + 1;
      }
      return [t, at + 1];
    };
  for (let at = 13 + table(b[10]); at < b.length;) {
    if (b[at] === 0x2c) at = pieces(at + 11 + table(b[at + 9]))[1];
    else if (b[at] === 0x21) {
      const [t, end] = pieces(at + 2, b[at + 1] === 0xfe);
      if (t.length) out.push(['Comment', new TextDecoder().decode(await new Blob(t).arrayBuffer())]);
      at = end;
    } else break;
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
  if (kind === 'GIF') return gif(f);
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
  // these programs write NaN for "no number", which the rules of JSON do not know
  for (const x of [t, String(t).replace(/([[,:]\s*)(?:NaN|-?Infinity)(?=\s*[,\]}])/g, '$1null')])
    try {
      const v = JSON.parse(x);
      if (v && typeof v === 'object') return v;
    } catch {
      /* not JSON, or not yet */
    }
  return null;
};
/* ---- ComfyUI, which keeps its whole plan as a list of steps ---- */
const isPlan = j =>
    (Array.isArray(j.nodes) && ('links' in j || 'last_node_id' in j)) ||
    Object.values(j).some(x => typeof x?.class_type === 'string'),
  /** Whether a name says that what it leads to is wanted in the picture ('+') or unwanted ('-'). */
  side = k => (/negative|(^|_)neg(_|$)/i.test(k) ? (/positive/i.test(k) ? '' : '-') : /positive/i.test(k) ? '+' : ''),
  WORDS = /(^|_)(text|string|value|caption|clip_[gl]|t5xxl|llama)(_[a-z\d])?$/i, // words, when the step is one for text
  ASKED = /(^|_)(prompt|positive|negative)(_[a-z\d])?$/i; // words in any step
/** Its steps in one form: { kind, title, words: [[name, text]], from: [[name, number of the step before]], files }. */
function stepsOf(j) {
  const out = new Map(),
    ways = new Map((Array.isArray(j.links) ? j.links : []).map(l => (Array.isArray(l) ? [l[0], l[1]] : [l?.id, l?.origin_id])));
  for (const [n, s] of Array.isArray(j.nodes) ? j.nodes.map(x => [x?.id, x]) : Object.entries(j)) {
    if (!s || typeof s !== 'object') continue;
    const kind = String(s.class_type || s.type || ''),
      step = { kind, title: String(s._meta?.title || s.title || ''), words: [], from: [], files: [] },
      list = Array.isArray(s.inputs);
    // as it is sent to the machine the values have names, as it is drawn on the screen they have none
    const values = [
      ...(list || !s.inputs ? [] : Object.entries(s.inputs)),
      ...(Array.isArray(s.widgets_values) ? s.widgets_values.map(x => ['text', x]) : Object.entries(s.widgets_values || {})),
    ];
    for (const [k, x] of values) {
      if (Array.isArray(x) && x.length === 2 && typeof x[1] === 'number') step.from.push([k, String(x[0])]);
      if (typeof x !== 'string' || !x.trim()) continue;
      if (ASKED.test(k) || (WORDS.test(k) && /text|prompt|string|encode|positive|negative/i.test(kind)))
        step.words.push([k, x.trim()]);
      if (
        !/vae|clip|lora|control|style|upscale|vision/i.test(kind) &&
        (/ckpt|unet|model_name/i.test(k) || (/loader/i.test(kind) && /\.(safetensors|ckpt|gguf|sft)$/i.test(x)))
      )
        step.files.push(x.trim());
    }
    if (list) for (const i of s.inputs) if (ways.has(i?.link)) step.from.push([String(i.name), String(ways.get(i.link))]);
    out.set(String(n), step);
  }
  return out;
}
/**
 * The words in a plan: { words, not, other, model }. What was asked for and what was to be kept out of the picture looks the same
 * in it. Only the links "positive" and "negative" of the step that draws tell them apart, so these are followed back to the words.
 * other: words that no such link leads to.
 */
function plan(j) {
  const steps = stepsOf(j),
    found = { '+': new Set(), '-': new Set() },
    SKIP = /^(clip|model|vae|images?|pixels|mask|latent.*|samples|control_net|clip_vision.*)$/i;
  for (const way of ['+', '-']) {
    const seen = new Set(),
      follow = n => {
        const s = steps.get(n);
        // "zero out" stands for no words at all, whatever leads to it
        if (!s || seen.has(n) || /zero_?out/i.test(s.kind)) return;
        seen.add(n);
        for (const [k, x] of s.words) if (!side(k) || side(k) === way) found[way].add(x);
        // a step that both pass through goes on with its own side only
        const own = s.from.filter(l => side(l[0]));
        for (const [k, to] of own.length ? own.filter(l => side(l[0]) === way) : s.from) if (!SKIP.test(k)) follow(to);
      };
    for (const s of steps.values()) {
      for (const [k, to] of s.from)
        if (side(k) === way || (way === '+' && /guider/i.test(s.kind) && /^cond/i.test(k))) follow(to);
      for (const [k, x] of s.words) if (side(k) === way) found[way].add(x);
    }
  }
  const other = new Set();
  for (const s of steps.values())
    for (const [, x] of s.words)
      if (!found['+'].has(x) && !found['-'].has(x)) (found[side(s.title) || side(s.kind)] || other).add(x);
  const say = l => [...l].join('\n\n'),
    wanted = say(found['+']);
  return {
    // nothing leads to words: then it is not known which were wanted
    words: wanted || (found['-'].size ? '' : say(other)),
    not: say([...found['-']].filter(x => !found['+'].has(x))),
    other: wanted || found['-'].size ? say(other) : '',
    model: [...new Set([...steps.values()].flatMap(s => s.files))].join(', '),
  };
}
/** The plan in a note, also when it is packed once more, as the steps that save videos do it. Or null. */
function comfy(text, j) {
  const open = v => (typeof v === 'string' ? parse(v) : v && typeof v === 'object' ? v : null),
    l = j ? [j, open(j.prompt), open(j.workflow)].filter(x => x && isPlan(x)).map(plan) : [];
  if (l.length) return l.find(x => x.words) || { ...l[0], model: l.find(x => x.model)?.model || '' };
  // cut off or damaged, but plainly one
  return /\\*"class_type\\*"\s*:\s*\\*"/.test(text) ? {} : null;
}

const PROGRAMS =
    /\b(novelai|midjourney|stable diffusion|dall[·.\- ]?e|comfyui|swarmui|invokeai|fooocus|easy diffusion|diffusionbee|leonardo\.ai|ideogram|draw things|black forest labs|adobe firefly|bing image creator)\b/i,
  // names that other things have too, so they count only where the name of a program stands
  ALSO = /\b(chatgpt|openai|(?:google )?gemini|nano banana|firefly|grok|recraft|krea|imagen \d|flux\.?[12])\b/i;
const SOME = 'a program that makes pictures with AI';
const cut = (t, re) => re.exec(t)?.[1]?.trim() || '',
  text1 = (...l) => l.find(x => typeof x === 'string' && x.trim()) || '',
  /** "negative_prompt", "Negative-Prompt" and "negative prompt" are one name. */
  plainName = k => k.toLowerCase().replace(/[\s_-]+/g, ' ');
/** What a program writes beside a note called "prompt", each in a note of its own. */
const BESIDE =
  /^(negative prompt|seed|steps|num inference steps|cfg|cfg scale|guidance scale|scale|sampler|sampler name|scheduler|use stable diffusion model)$/;
/**
 * What the notes in a file say about an AI program, or null: { by, prompt, not, other, model, raw: [[name, text]] }. by is empty
 * when only the name of a note points to such a program. prompt: the words it was asked for. not: what was to be kept out of the
 * picture. other: words in the notes of which that is not known.
 * notes: [[name, text]], from the text pieces, the camera data and the labels of the file.
 */
export function aiNotes(notes) {
  const raw = [],
    o = { by: '', prompt: '', not: '', other: '', model: '' },
    named = re => notes.find(x => re.test(plainName(String(x[0]))))?.[1];
  const say = (program, note, more = {}) => {
    if (!raw.some(r => r[1] === note[1])) raw.push(note);
    // the first that knows a program by its name wins over "a program"
    o.by ||= program;
    // what is wanted and what is not belong together, so they come from the same note
    if (!o.prompt && !o.not) for (const k of ['not', 'other']) o[k] = String(more[k] || '').trim();
    o.prompt ||= String(more.words || '').trim();
    o.model ||= String(more.model || '').trim();
  };
  for (const note of notes) {
    const [key, text] = [String(note[0]), String(note[1] ?? '').trim()],
      k = plainName(key);
    if (!text) continue;
    const n = [key, text],
      // ComfyUI writes "workflow:{…}" into WebP files, where the name of the camera should stand
      body = text.replace(/^(workflow|prompt):\s*(?=\{)/i, ''),
      j = /^[[{]/.test(body) ? parse(body) : null,
      its = comfy(text, j);
    // Automatic1111, Forge, Fooocus and all that copy their way of writing
    if (/\bSteps: ?\d+/.test(text) && /\b(Sampler|CFG scale|Seed): ?\S/.test(text)) {
      const m = /^([\s\S]*?)(?:(?:^|\s)Negative prompt:([\s\S]*?))?(?:^|\s)Steps: ?\d/.exec(text);
      say(/fooocus/i.test(text) ? 'Fooocus' : 'Stable Diffusion or a program like it', n, {
        words: m?.[1],
        not: m?.[2],
        model: cut(text, /\bModel: ?([^,\n]+)/),
      });
    } else if (its) say('ComfyUI', n, its);
    else if (/^(invokeai|sd metadata$|dream$)/.test(k)) {
      const all = j
        ? text1(j.positive_prompt, j.image?.prompt?.[0]?.prompt, j.image?.prompt)
        : cut(text, /^"([^"]+)/) || cut(text, /^([^"]+?)(?:\s-\w|$)/);
      say('InvokeAI', n, {
        // its older versions put what is not wanted in square brackets
        words: all.replace(/\s*\[[^\]]*\]/g, ''),
        not: text1(j?.negative_prompt) || [...all.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]).join(', '),
        model: text1(j?.model?.name, j?.model?.model_name, j?.model_weights),
      });
    } else if (j?.sui_image_params)
      say('SwarmUI', n, {
        words: j.sui_image_params.prompt,
        not: j.sui_image_params.negativeprompt,
        model: j.sui_image_params.model,
      });
    else if (
      j &&
      text1(j.prompt, j.positive_prompt, j.c) &&
      ['seed', 'steps', 'sampler', 'uc', 'negative_prompt'].some(x => x in j)
    ) {
      const novel = /novelai/i.test(notes.map(x => x[1]).join(' ')),
        fooocus = notes.some(x => /^fooocus/i.test(x[0]));
      say(novel ? 'NovelAI' : fooocus ? 'Fooocus' : SOME, n, {
        words: text1(j.prompt, j.positive_prompt, j.c),
        not: text1(j.negative_prompt, j.negativePrompt, j.uc),
        model: text1(j.model, j.base_model),
      });
    } else if (/\bJob ID: ?[0-9a-f]{8}-[0-9a-f-]{20,}/i.test(text))
      say('Midjourney', n, {
        words: text.split(/\s+--[a-z]|\s*Job ID:/i)[0],
        not: cut(text, /--no (.+?)\s*(?:--\w|Job ID:)/s),
        model: cut(text, /--v (\S+)/) && `version ${cut(text, /--v (\S+)/)}`,
      });
    else if (/\bmade with google ai\b|\bedited with google ai\b/i.test(text)) say('Google’s AI', n);
    else if (/^(aigc|tc260:aigc)$/.test(k) || (j && 'AIGC' in j)) say('an AI service that must label its work in China', n);
    else if (/^(aisystemused|aipromptinformation|aipromptwritername|aisystemversionused)$/.test(k))
      say(k === 'aisystemused' ? text.slice(0, 80) : SOME, n, { words: k === 'aipromptinformation' ? text : '' });
    else if (/^(software|creatortool|source|credit|artist|author|creator|make|encoder|writer)$/.test(k) && PROGRAMS.test(text))
      say(PROGRAMS.exec(text)[0], n);
    else if (/^(software|creatortool|encoder|writer)$/.test(k) && ALSO.test(text)) say(ALSO.exec(text)[0], n);
    else if (k === 'software' && /^ai[- ]generated\b/i.test(text)) say(SOME, n);
    else if (/^(title|description|comment)$/.test(k) && /^\W*ai[- ]generated( image| picture| video)?\W*$/i.test(text))
      say(SOME, n);
    else if (k === 'prompt' || k === 'parameters' || k === 'workflow' || (k === 'negative prompt' && named(/^prompt$/)))
      say(k === 'prompt' && notes.some(x => BESIDE.test(plainName(String(x[0])))) ? SOME : '', n, {
        words: j || k === 'workflow' || k === 'negative prompt' ? '' : text,
        not: k === 'prompt' && named(/^negative prompt$/),
        // the name of a camera is called "Model" too, but with a capital letter
        model: k === 'prompt' && (notes.find(x => x[0] === 'model')?.[1] || named(/^use stable diffusion model$/)),
      });
  }
  if (!raw.length) return null;
  // these write the words into a note of their own
  if (!o.prompt && /^(novelai|midjourney|black forest labs)$/i.test(o.by))
    o.prompt = String(named(/^(image ?)?description$/) || '').trim();
  if (/^black forest labs$/i.test(o.by)) o.model ||= String(named(/^model$/) || '');
  return { ...o, raw };
}
