// The part of Photos and files that reads out text, QR codes and barcodes. The reader marks where they are, with a mouse or a finger.
import { h, set, btn, copy, link, spinner } from '../core/dom.js';
import { findPlaces, nearTo } from '../core/geo.js';
import { geoLink } from '../core/coords.js';
import { clean, ways } from './kinds.js';
import { canvas } from './picture.js';
import { readCodes, readText, WRITINGS } from './letters.js';

const FORMS = {
  QRCode: 'QR code',
  MicroQRCode: 'QR code',
  RMQRCode: 'QR code',
  PDF417: 'Barcode (PDF417)',
  DataMatrix: 'Data Matrix code',
  Aztec: 'Aztec code',
};
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
let writing = ''; // the last one that was chosen
/** What a text can be looked up as when its form leaves no doubt: { kind, label }, or null. Of a page its website. */
const plain = text => {
  const w = ways(text.trim()),
    k = w.kinds[0];
  return !w.sure ? null : k === 'url' ? { kind: 'domain', label: clean('domain', w.label) } : { kind: k, label: w.label };
};

/**
 * img: the opened picture. add(kind, label, facts) puts something that was read on the graph, with a link to the picture. Gives the
 * element. Nothing is fetched before the button is pressed.
 */
export function readingOf(img, add) {
  const el = h('div', { class: 'reading' }),
    first = btn('Read text or a code', () => open(), 'sm');
  set(
    el,
    h('h3', 'Text and codes in the picture'),
    h('p', { class: 'note' }, 'Signs, number plates, papers, QR codes and barcodes.'),
    first,
  );

  async function open() {
    first.disabled = true;
    const { DESK } = await import('../find.js'); // which search is for which kind of thing
    let turn = 0, // quarter turns to the right
      view, // the part that is shown, in dots of the turned picture: { x, y, w, h }
      box = null, // the part that is marked
      round = 0;
    const size = () => (turn % 2 ? [img.height, img.width] : [img.width, img.height]),
      all = () => ({ x: 0, y: 0, w: size()[0], h: size()[1] }),
      c = h('canvas'),
      mark = h('div', { class: 'markbox', hidden: true }),
      stage = h(
        'div',
        {
          class: 'marking',
          tabindex: 0,
          role: 'group',
          'aria-label':
            'The picture. Draw a box round the text. With the keyboard: the arrows move the box, with Shift they change its size.',
        },
        c,
        mark,
      ),
      closer = btn('Closer', () => zoom(), 'sm', { disabled: true }),
      whole = btn('Whole picture', () => ((box = null), (view = all()), draw()), 'sm', { disabled: true }),
      state = h('p', { class: 'note', role: 'status', hidden: true }), // how it goes, also for those who hear the page
      found = h('div'),
      out = h('div', { class: 'readout' }, state, found),
      go = btn('Read it', () => read(), 'hot'),
      kinds = h(
        'select',
        { 'aria-label': 'Writing', onchange: () => ((writing = kinds.value), cost()) },
        h('option', { value: '' }, 'Latin letters (English)'),
        WRITINGS.map(([code, name]) => h('option', { value: code, selected: code === writing }, name)),
      ),
      price = h('p', { class: 'fine' }),
      cost = () => {
        const w = WRITINGS.find(x => x[0] === writing);
        set(
          price,
          'The picture stays on this device. ',
          w
            ? `The letters for ${w[1]} come from jsdelivr.net the first time (${w[2]} MB).`
            : 'The reader is fetched the first time (5 MB).',
        );
      };
    /** A part of the picture as a canvas. k: dots of the canvas for one of the picture. */
    function cut(r, k) {
      const o = canvas(r.w * k, r.h * k),
        p = o.getContext('2d', { willReadFrequently: true }),
        [w, t] = size();
      p.fillStyle = '#fff'; // see-through parts count as paper
      p.fillRect(0, 0, o.width, o.height);
      p.imageSmoothingQuality = 'high';
      p.scale(k, k);
      p.translate(-r.x, -r.y);
      if (turn) {
        p.translate(turn === 3 ? 0 : w, turn === 1 ? 0 : t);
        p.rotate((turn * Math.PI) / 2);
      }
      p.drawImage(img, 0, 0);
      return o;
    }
    function draw() {
      const o = cut(view, Math.min(1400 / Math.max(view.w, view.h), 4));
      c.width = o.width;
      c.height = o.height;
      c.getContext('2d').drawImage(o, 0, 0);
      outline();
    }
    function outline() {
      mark.hidden = !box;
      closer.disabled = !box;
      whole.disabled = !box && view.w === size()[0] && view.h === size()[1];
      if (!box) return;
      const pc = (v, of) => `${(v / of) * 100}%`;
      Object.assign(mark.style, {
        left: pc(box.x - view.x, view.w),
        top: pc(box.y - view.y, view.h),
        width: pc(box.w, view.w),
        height: pc(box.h, view.h),
      });
    }
    /** The marked part with a little room round it fills the frame, so that it can be marked more exactly. */
    function zoom() {
      const [w, t] = size(),
        x = Math.max(0, box.x - box.w * 0.3),
        y = Math.max(0, box.y - box.h * 0.5);
      view = { x, y, w: Math.min(w, box.x + box.w * 1.3) - x, h: Math.min(t, box.y + box.h * 1.5) - y };
      draw();
    }
    /* ---- marking ---- */
    const spot = e => {
      const r = c.getBoundingClientRect();
      return [
        view.x + clamp((e.clientX - r.left) / r.width, 0, 1) * view.w,
        view.y + clamp((e.clientY - r.top) / r.height, 0, 1) * view.h,
      ];
    };
    let from = null;
    stage.onpointerdown = e => {
      if (e.button) return;
      e.preventDefault();
      stage.focus({ preventScroll: true });
      stage.setPointerCapture(e.pointerId);
      from = spot(e);
      box = null;
      outline();
    };
    stage.onpointermove = e => {
      if (!from) return;
      const [x, y] = spot(e),
        least = view.w / 100;
      box = { x: Math.min(x, from[0]), y: Math.min(y, from[1]), w: Math.abs(x - from[0]), h: Math.abs(y - from[1]) };
      if (box.w < least && box.h < least) box = null; // only a press
      outline();
    };
    stage.onpointerup = stage.onpointercancel = () => {
      from = null;
      if (box && (box.w < 8 || box.h < 8)) box = null;
      outline();
    };
    stage.onkeydown = e => {
      const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] || [];
      if (dx === undefined) return;
      e.preventDefault();
      const u = view.w / 40,
        v = view.h / 40;
      box ||= { x: view.x + view.w * 0.25, y: view.y + view.h * 0.35, w: view.w * 0.5, h: view.h * 0.3 };
      if (e.shiftKey) {
        box.w = clamp(box.w + dx * u, u, view.x + view.w - box.x);
        box.h = clamp(box.h + dy * v, v, view.y + view.h - box.y);
      } else {
        box.x = clamp(box.x + dx * u, view.x, view.x + view.w - box.w);
        box.y = clamp(box.y + dy * v, view.y, view.y + view.h - box.h);
      }
      outline();
    };
    /* ---- reading ---- */
    async function read() {
      const me = ++round,
        mine = () => me === round && el.isConnected,
        part = box || view,
        marked = !!box || view.w < size()[0] || view.h < size()[1],
        long = Math.max(part.w, part.h),
        say = (...l) => ((state.hidden = false), set(state, ...l)),
        far = h('span', { 'aria-hidden': 'true' });
      set(found);
      say(h('span', { class: 'spin' }), ' Getting the reader ready…');
      go.disabled = true;
      // letters are read best when they are neither tiny nor huge, so a marked part is tried in several sizes
      const sizes = !marked
        ? [Math.min(2, 2200 / long)]
        : (long > 1600
            ? [1100, 1600, Math.min(long, 2600)]
            : long > 500
              ? [long * 0.6, long, long * 1.5]
              : [long, long * 2, long * 3]
          ).map(n => n / long);
      try {
        const codes = await readCodes(cut(part, Math.min(1, 2400 / long)));
        if (!mine()) return;
        set(found, codes.map(codeRow));
        say(h('span', { class: 'spin' }), ' Reading… ', far);
        const t = await readText(
          sizes.map(k => cut(part, k)),
          { writing, whole: !marked, seen: n => mine() && (far.textContent = `${n}%`) },
        );
        if (!mine()) return;
        if (t.text) {
          say(
            `Read with ${t.sure}% certainty. `,
            t.sure < 75 ? 'Check each letter against the picture, and correct it here. ' : 'Check it against the picture. ',
            t.missed.length
              ? `Words may be missing: another try also read ${t.missed
                  .slice(0, 6)
                  .map(w => `“${w}”`)
                  .join(', ')}. `
              : '',
            'Select a part of it to use only that part.',
            marked ? '' : ' In a whole picture words are easily left out: draw a box close round a sign to read all of it.',
          );
          found.append(textRow(t));
        } else
          say(
            codes.length
              ? 'No text was found besides the code.'
              : marked
                ? 'Nothing could be read there. Draw the box close round one line of text, press Turn if the text lies on its side, or choose another writing.'
                : 'Nothing could be read for sure. Draw a box close round the text and read again.',
          );
        out.scrollIntoView({ block: 'nearest' });
      } catch (e) {
        if (mine()) say(h('span', { class: 'err' }, e.message));
      } finally {
        if (me === round) go.disabled = false;
      }
    }
    /** What can be done with something that was read. now(): the text of this moment. */
    const use = (now, what, more) => {
      const look = btn(
          'Look it up',
          async () => {
            const { kind, label } = plain(now());
            location.hash = '#/investigate/' + DESK[kind][0]; // so that "back" leads to the picture again
            (await import('./desk.js')).ask(DESK[kind][0], kind, label);
          },
          'sm',
        ),
        row = h(
          'div',
          { class: 'row' },
          btn('Copy', () => copy(now()), 'sm'),
          more,
          look,
          btn(
            'Add to graph',
            () => {
              const t = now().replace(/\s+/g, ' ').trim(),
                w = ways(t);
              add(w.sure ? w.kinds[0] : 'topic', w.sure ? w.label : t.slice(0, 120), what());
            },
            'sm',
          ),
        ),
        fresh = () => {
          look.hidden = !DESK[plain(now())?.kind];
        };
      fresh();
      return { row, fresh };
    };
    const codeRow = ({ text, form }) => {
      const { row } = use(
        () => text,
        () => ({ 'Read from': FORMS[form] || `Barcode (${form})` }),
      );
      return h(
        'div',
        { class: 'readcode' },
        h('b', FORMS[form] || `Barcode (${form})`),
        h('pre', { class: 'mono evtext' }, text),
        /^https?:/i.test(text) && h('p', { class: 'fine' }, 'Look at the address before you open it. A code can lead anywhere.'),
        row,
      );
    };
    const textRow = ({ text, sure }) => {
      const t = h('textarea', {
        'aria-label': 'The text that was read',
        rows: clamp(text.split('\n').length + 1, 2, 12),
        spellcheck: false,
      });
      t.value = text;
      const now = () => (t.value.slice(t.selectionStart, t.selectionEnd).trim() || t.value).trim(),
        say = h('div', { role: 'status' }),
        foreign = h('span'),
        { row, fresh } = use(now, () => ({ 'Read from': `Text, ${sure}% sure` }), [
          btn(
            'Search this place',
            async () => {
              const lines = now()
                  .split('\n')
                  .map(l => l.trim())
                  .filter(Boolean),
                name = lines.join(', ');
              let l = [],
                silent = false;
              set(say, spinner('Looking for the place…'));
              // all of it, or else the longest lines: a sign says more than the name
              for (const x of new Set([name, ...lines.sort((a, b) => b.length - a.length).slice(0, 2)]))
                if (x && !l.length) {
                  l = await findPlaces(x).catch(() => []);
                  silent ||= !!l.silent;
                }
              set(
                say,
                l.length
                  ? [
                      h(
                        'p',
                        { class: 'note' },
                        l.silent
                          ? 'The place search gave no answer, so these are only guesses from the list in the app, which has cities and little else. Try again later, or press one to see it in Geolocation:'
                          : 'Press a place to see it in Geolocation:',
                      ),
                      h(
                        'ul',
                        { class: 'found' },
                        l.slice(0, 5).map(x => {
                          const full = [x.name, x.sub].filter(Boolean).join(', ');
                          return h(
                            'li',
                            h('a', { href: geoLink({ lat: x.lat, lon: x.lon, name: full, near: nearTo(x) }) }, full),
                          );
                        }),
                      ),
                    ]
                  : h(
                      'p',
                      { class: 'err' },
                      silent
                        ? 'The place search gave no answer. Try again later.'
                        : `No place called “${name.slice(0, 80)}” was found. Correct the text, or select only the name of the place in it.`,
                    ),
              );
            },
            'sm',
          ),
          foreign,
        ]),
        // opens another site only when it is pressed
        other = () =>
          set(
            foreign,
            link(
              'Translate',
              `https://translate.google.com/?sl=auto&tl=en&op=translate&text=${encodeURIComponent(now().slice(0, 2000))}`,
            ),
          );
      for (const e of ['input', 'select', 'keyup', 'pointerup']) t.addEventListener(e, () => (fresh(), other()));
      other();
      return h('div', { class: 'readtext' }, t, row, say);
    };
    view = all();
    set(
      el,
      h('h3', 'Text and codes in the picture'),
      h(
        'p',
        { class: 'note' },
        'Draw a box close round the text or the code. Without a box the whole picture is read, which works for papers and screenshots.',
      ),
      stage,
      h(
        'div',
        { class: 'row' },
        go,
        closer,
        whole,
        btn(
          'Turn',
          () => {
            turn = (turn + 1) % 4;
            box = null;
            view = all();
            draw();
          },
          'sm',
          { title: 'Turn the picture by a quarter' },
        ),
      ),
      h('label', { class: 'f writing' }, 'Writing', kinds),
      price,
      out,
    );
    cost();
    draw();
    go.focus({ preventScroll: true });
  }
  return el;
}
