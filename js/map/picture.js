// The map as a picture for a report or as evidence: what is on the screen, and under it when it was, what it shows, how large that is
// and who made it.
import { btn, h, keepFile, modal, set, spinner, when } from '../core/dom.js';
import { km } from '../core/geo.js';
import { imperial } from '../core/units.js';

const FONT = 'Plex, sans-serif',
  INK = '#f1eef6',
  DIM = '#b9b2c9',
  WARN = '#ffc46b',
  GROUND = '#120e1a',
  SPACE = '#0b0910', // what lies around the globe
  MOST = 16e6; // iPhones refuse a picture with more points than that

/** The longest bar that stands for a round number: { px, text }. each: km in one pixel, most: how long it may be. */
export function barOf(each, most, us = imperial()) {
  const km = each * most,
    [size, unit] = us ? (km / 1.609344 >= 0.5 ? [1.609344, 'mi'] : [0.0003048, 'ft']) : km >= 1 ? [1, 'km'] : [0.001, 'm'],
    n = km / size,
    ten = 10 ** Math.floor(Math.log10(n)),
    round = n < 1 ? 0.5 : ten * [5, 3, 2, 1].find(x => x * ten <= n * 1.000001);
  return { px: (round * size) / each, text: `${round.toLocaleString('en-US')} ${unit}` };
}
/**
 * What lies in the middle of the picture: { x, y, lat, lon, each: how many km one pixel is there, from left to right }. That is not the
 * centre of the map: it keeps its own between the panels, and the picture shows what is under them too. With the globe far away and to
 * one side there can be nothing but space, then it is the middle of the globe, and globe is true.
 */
export function middleOf(map) {
  const { clientWidth, clientHeight } = map.getCanvas();
  let [x, y, globe] = [clientWidth / 2, clientHeight / 2, false],
    at = map.unproject([x, y]);
  const back = map.project(at);
  if (Math.hypot(back.x - x, back.y - y) > 3) {
    at = map.getCenter();
    ({ x, y } = map.project(at));
    globe = true;
  }
  const [a, b] = [-20, 20].map(d => map.unproject([x + d, y])),
    { lat, lng } = at.wrap();
  return { x, y, lat, lon: lng, globe, each: km(a.lat, a.lng, b.lat, b.lng) / 40 };
}
/** Which way is up, and from where one looks. */
export function looksFrom(bearing, pitch) {
  const turn = Math.round(((((bearing + 180) % 360) + 360) % 360) - 180);
  return [
    Math.abs(turn) < 2
      ? 'North is up.'
      : Math.abs(turn) > 178
        ? 'South is up.'
        : `North is ${Math.abs(turn)}° to the ${turn > 0 ? 'left' : 'right'}.`,
    pitch > 3 && 'The map is seen at an angle, so things further up are further away.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** A moment on the reader's own clock, and as world time where that is another one. */
function clockOf(t) {
  const [own, world] = [when(t, true), when(t, 'UTC')],
    day = world.slice(0, world.lastIndexOf(',') + 2);
  return own === world || /GMT$/.test(own) ? world : `${own} (${own.startsWith(day) ? world.slice(day.length) : world})`;
}

/* ---- the picture of the map itself ---- */
/* Waits until all parts have arrived, but not for ever. Gives whether they have. */
const arrived = (map, ms = 9000) =>
  new Promise(ok => {
    if (map.loaded() && !map.isMoving()) return ok(true);
    const end = v => {
        clearTimeout(timer);
        map.off('idle', yes);
        ok(v);
      },
      yes = () => end(true),
      timer = setTimeout(() => end(map.loaded()), ms);
    map.on('idle', yes);
  });
/* Whether nothing at all is on it. */
function empty(c) {
  const t = h('canvas', { width: 24, height: 24 }),
    g = t.getContext('2d');
  g.drawImage(c, 0, 0, 24, 24);
  return g.getImageData(0, 0, 24, 24).data.every((x, i) => i % 4 !== 3 || !x);
}
/* A browser empties the map's own picture as soon as it has been shown, so it is drawn anew and copied in the same breath. */
async function copied(map) {
  const from = map.getCanvas(),
    k = Math.min(1, Math.sqrt((MOST * 0.7) / (from.width * from.height))),
    c = h('canvas', { width: Math.round(from.width * k), height: Math.round(from.height * k) }),
    g = c.getContext('2d'),
    take = () => g.drawImage(from, 0, 0, c.width, c.height);
  map.redraw();
  take();
  if (empty(c)) {
    await new Promise(ok => {
      const last = setTimeout(ok, 3000);
      map.once('render', () => (take(), clearTimeout(last), ok()));
      map.triggerRepaint();
    });
    if (empty(c))
      throw new Error('This browser does not hand out the picture of the map. A screenshot of your device works instead.');
  }
  return c;
}

/* ---- what stands under it ---- */
/** Writes, or only measures. Words go on in the next line where there is no room. */
const writer = (c, dry) => ({
  /* parts: [{ t, dot, shape, color, font }]. dot: a colour, shape: in place of a round dot, see marks.js. Gives how far down it came. */
  flow(parts, x, y, wide, line) {
    let at = x;
    for (const { t, dot, shape, color = INK, font = '13px' } of parts) {
      c.font = `${font} ${FONT}`;
      const gap = c.measureText(' ').width;
      String(t)
        .split(' ')
        .forEach((w, i) => {
          const dotted = dot && !i ? 13 : 0,
            n = Math.min(wide, c.measureText(w).width + dotted);
          if (at > x && at + n > x + wide + 0.5) [at, y] = [x, y + line];
          if (!dry) {
            if (dotted) {
              c.beginPath();
              if (shape) for (const [dx, dy] of shape) c.lineTo(at + 4.5 + dx * 0.3, y + line / 2 - 0.5 + dy * 0.3);
              else c.arc(at + 4.5, y + line / 2 - 0.5, 4.5, 0, 7);
              c.fillStyle = dot;
              c.fill();
            }
            c.fillStyle = color;
            c.fillText(w, at + dotted, y + line / 2, wide);
          }
          at += n + gap;
        });
    }
    return y + line;
  },
  bar({ px, text }, said, x, y) {
    if (dry) return;
    c.strokeStyle = c.fillStyle = INK;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x, y + 2);
    c.lineTo(x, y + 9);
    c.lineTo(x + px, y + 9);
    c.lineTo(x + px, y + 2);
    c.stroke();
    c.font = `600 13px ${FONT}`;
    c.fillText(text, x, y + 21);
    c.font = `11px ${FONT}`;
    c.fillStyle = DIM;
    c.fillText(said, x, y + 37);
  },
  rule(x, y, wide) {
    if (dry) return;
    c.fillStyle = '#b9a2e840';
    c.fillRect(x, y, wide, 1);
  },
});
/* Everything under the map, W wide. Gives how high it is. */
function write(c, W, top, a, dry) {
  const P = 16,
    w = writer(c, dry),
    wide = W - 2 * P,
    roomy = W > 620,
    small = { font: '12px', color: DIM },
    bar = barOf(a.each, roomy ? 150 : 110);
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  let y = top + P;
  const beside = roomy ? wide - 190 : wide;
  if (roomy) w.bar(bar, a.scaled, W - P - 160, y);
  const up = y;
  y = w.flow([{ t: a.title, font: '600 17px' }], P, y, beside, 23);
  y = w.flow([{ t: a.time }], P, y + 1, beside, 19);
  y = w.flow([{ t: a.where, ...small }], P, y, beside, 17);
  if (roomy) y = Math.max(y, up + 46);
  else {
    w.bar(bar, a.scaled, P, y + 7);
    y += 52;
  }
  /* The layers, side by side where there is room for it. */
  const columns = W > 980 ? 3 : W > 680 ? 2 : 1,
    each = (wide - 24 * (columns - 1)) / columns,
    entry = (l, x, y, dry) => {
      const v = dry ? writer(c, true) : w;
      y = v.flow([{ t: l.name, dot: l.color, font: '600 13px' }, ...(l.from ? [{ t: l.from, ...small }] : [])], x, y, each, 17);
      if (l.key?.length)
        y = v.flow(
          l.key.map(([dot, t, shape]) => ({ t: t.replaceAll(' ', '\u00a0') + ' ', dot, shape, ...small })),
          x + 13,
          y,
          each - 13,
          17,
        );
      return y + 4;
    };
  y += 9;
  w.rule(P, y, wide);
  y += 9;
  if (a.layers.length) {
    const feet = Array(columns).fill(y);
    for (const l of a.layers) {
      const i = feet.indexOf(Math.min(...feet));
      feet[i] = entry(l, P + i * (each + 24), feet[i]);
    }
    y = Math.max(...feet);
  } else y = w.flow([{ t: 'No layers are switched on.', ...small }], P, y, wide, 17) + 4;
  if (a.missing.length)
    y = w.flow([{ t: `Not in this picture: ${a.missing.join('; ')}.`, font: '12px', color: WARN }], P, y + 2, wide, 17);
  y = w.flow([{ t: a.credits, font: '11px', color: DIM }], P, y + 4, wide, 15);
  return y + P - 4 - top;
}
/**
 * Makes the picture. a: { title, layers: [{ name, color, from, key: [[colour, words, shape]] }], missing: [words] }. Gives { blob, words: what
 * stands on it as one text, at: when it was made }.
 */
export async function pictureOf(map, a) {
  const whole = await arrived(map),
    at = Date.now(),
    mid = middleOf(map),
    pic = await copied(map),
    W = map.getCanvas().clientWidth,
    u = pic.width / W,
    about = {
      ...a,
      each: mid.each,
      scaled: `in the middle of the ${mid.globe ? 'globe' : 'picture'}`,
      time: clockOf(at),
      where: `Middle of the ${mid.globe ? 'globe' : 'picture'}: ${mid.lat.toFixed(5)}, ${mid.lon.toFixed(5)}. ${looksFrom(map.getBearing(), map.getPitch())}`,
      missing: [...(whole ? [] : ['parts of the map that had not arrived yet']), ...a.missing],
      credits: creditsOf(map),
    },
    high = Math.ceil(write(h('canvas').getContext('2d'), W, 0, about, true)),
    k = Math.min(1, Math.sqrt(MOST / (pic.width * (pic.height + high * u)))),
    c = h('canvas', { width: Math.floor(pic.width * k), height: Math.floor((pic.height + high * u) * k) }),
    g = c.getContext('2d'),
    foot = pic.height * k;
  g.fillStyle = SPACE;
  g.fillRect(0, 0, c.width, foot);
  g.drawImage(pic, 0, 0, c.width, foot);
  g.fillStyle = GROUND;
  g.fillRect(0, foot, c.width, c.height - foot);
  g.setTransform(u * k, 0, 0, u * k, 0, foot);
  write(g, W, 0, about, false);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('This picture is too large for this browser. Make the window smaller and try again.');
  const bar = barOf(about.each, W > 620 ? 150 : 110);
  return {
    blob,
    at,
    missing: about.missing,
    words: [
      `${about.title}. ${about.time}. ${about.where} Scale bar: ${bar.text}.`,
      a.layers.length > 0 && `On the map: ${a.layers.map(l => [l.name, l.from].filter(Boolean).join(', ')).join('; ')}.`,
      about.missing.length > 0 && `Not in this picture: ${about.missing.join('; ')}.`,
      about.credits,
    ]
      .filter(Boolean)
      .join(' '),
  };
}
/** All credits that the map itself shows behind its (i) button. */
const creditsOf = map => {
  const t = map.getContainer().querySelector('.maplibregl-ctrl-attrib-inner')?.textContent.trim();
  return t ? `Credits: ${t.replaceAll(' | ', ', ')}` : '';
};

/* ---- the window ---- */
/**
 * Shows the picture before it is saved. about(): see pictureOf(), and link: the address of this view, when it may be written down. home:
 * it shows where the reader is.
 */
export async function pictureWindow(map, about, home) {
  const body = h('div', spinner('Waiting for the last parts of the map…')),
    d = modal('Picture of this map', body);
  let x, a;
  try {
    a = about();
    x = await pictureOf(map, a);
  } catch (e) {
    return set(body, h('p', { class: 'err' }, e.message));
  }
  if (!d.open) return;
  const url = URL.createObjectURL(x.blob),
    name = `map-${new Date(x.at).toISOString().slice(0, 16).replace(/\D/g, '-')}-${a.title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}.png`,
    said = h('p', { class: 'note', role: 'status' }),
    keepB = btn('Keep in the case', async () => {
      keepB.disabled = true;
      await keep();
      keepB.disabled = false;
    });
  d.addEventListener('close', () => URL.revokeObjectURL(url));
  async function keep() {
    let sha, file, M;
    try {
      const [model, { keep }] = await Promise.all([import('../inv/model.js'), import('../inv/media.js')]);
      await model.start();
      M = model.M;
      file = new File([x.blob], name, { type: 'image/png', lastModified: x.at });
      sha = await keep(
        file,
        '',
        [x.words, a.link && !home && `The same view in this app: ${a.link}`].filter(Boolean).join(' '),
        true,
      );
    } catch (e) {
      return void (said.textContent = `It was not kept. ${e.message || ''}`);
    }
    if (!sha) return; // it has said why
    set(
      said,
      `Kept in ${M.c.name ? `“${M.c.name}”` : 'your open case'}. Its fingerprint (SHA-256): `,
      h('span', { class: 'mono', style: { overflowWrap: 'anywhere' } }, sha),
      ' ',
      btn(
        'See it there',
        async () => {
          (await import('../inv/evidence.js')).wanted.sha = sha;
          d.close();
          location.hash = '#/investigate/evidence';
        },
        'sm',
      ),
    );
    keepB.replaceChildren('Kept ', h('span', { 'aria-hidden': 'true' }, '✓'));
  }
  set(
    body,
    h('img', { class: 'mappic', src: url, alt: x.words }),
    h(
      'p',
      { class: 'note' },
      'The time, the layers, the scale and the credits are part of the picture.',
      home && ' It shows where you are.',
    ),
    x.missing.length > 0 && h('p', { class: 'err' }, `Not in this picture: ${x.missing.join('; ')}.`),
    h(
      'div',
      { class: 'row', style: { margin: '10px 0' } },
      btn('Save picture', () => keepFile(name, x.blob), 'hot'),
      keepB,
    ),
    said,
  );
}
