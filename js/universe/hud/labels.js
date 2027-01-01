// The names in the picture. Layers offer what may be named; the most important ones that do not cover each other are shown.
// A name keeps its place beside its thing for as long as it can, and fades when it has to go somewhere else.
import { h } from '../../core/dom.js';
import { length } from '../space.js';
import { dark, say, skin, solid } from './words.js';

const FONT = 'Saira, "Arial Narrow", sans-serif',
  EDGE = 14,
  // of small and many things only a few get a name at a time, or the picture would be a list
  MOST = {
    small: 6,
    sat: 6,
    craft: 6,
    field: 4,
    lens: 4,
    early: 4,
    quasar: 6,
    void: 2,
    structure: 3,
    light: 2,
    world: 8,
    constellation: 16,
    star: 14,
    moon: 9,
    cluster: 7,
    nebula: 7,
    pulsar: 5,
    galaxy: 11,
  },
  // what has no edge to look at, or is all around: other names may stand in front of it
  LOOSE = ['constellation', 'area', 'void', 'structure', 'field', 'light', 'part'],
  /** Only a number in a catalogue, like "Sharpless 54" or "Remnant G025.1-02.3". The Messier numbers are names by now (M31), and so is 47 Tucanae. */
  bare = name => /\d\d|[A-Z]\d|\d[+-]\d| \d+$/.test(name) && !/^M ?\d+\*?$|^\d+ [A-Z][a-z]/.test(name),
  SMALL = ['asteroid', 'neo', 'trojan', 'centaur', 'tno', 'comet', 'meteor', 'dwarf'],
  group = kind => (SMALL.includes(kind) ? 'small' : String(kind).split('-')[0]),
  smooth = (a, b, x) => {
    x = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };

/** blocks(): boxes [x0, y0, x1, y1] that names must keep out of. calm(): whether the person wants less motion. */
export function makeLabels(U, { blocks, calm }) {
  const cv = h('canvas', { class: 'unames', 'aria-hidden': 'true' }),
    g = cv.getContext('2d'),
    tags = new Map(),
    sprites = new Map();
  let w = 0,
    ht = 0,
    dpr = 1,
    names = U.show.names !== false,
    hover = null,
    compare = null,
    chosen = null, // the tag of the chosen thing
    arrow = null, // where the arrow at the edge is, for clicks
    next = 0,
    drawn = '';

  /* ---- words, drawn once and kept as small pictures ---- */
  function sprite(text, size, { weight = 500, colour = '#f1eef6', space = 0.35 } = {}) {
    const key = [text, size, weight, colour, space].join('|');
    let s = sprites.get(key);
    if (s) {
      s.used = next;
      return s;
    }
    const c = document.createElement('canvas'),
      q = c.getContext('2d'),
      font = `${weight} ${size}px ${FONT}`,
      pad = 7,
      style = () => {
        q.font = font;
        if ('letterSpacing' in q) q.letterSpacing = space + 'px';
        q.textBaseline = 'alphabetic';
      };
    style();
    const tw = Math.ceil(q.measureText(text).width),
      th = Math.ceil(size * 1.05);
    c.width = Math.ceil((tw + pad * 2) * dpr);
    c.height = Math.ceil((th + pad * 2) * dpr);
    q.scale(dpr, dpr);
    style();
    // the shadow is part of the picture, so that it costs nothing later
    q.shadowColor = '#000000e0';
    q.shadowBlur = 5 * dpr;
    q.fillStyle = '#05030a';
    const base = pad + size * 0.83;
    q.fillText(text, pad, base);
    q.fillText(text, pad, base);
    q.shadowBlur = 0;
    q.fillStyle = colour;
    q.fillText(text, pad, base);
    s = { c, w: tw, h: th, pad, used: next };
    sprites.set(key, s);
    if (sprites.size > 260) for (const [k, v] of sprites) if (v.used < next - 4000) sprites.delete(k);
    return s;
  }
  const paint = (s, x, y, a) => {
    if (a < 0.01) return;
    g.globalAlpha = a;
    // whole pixels while still, so that letters stay sharp
    g.drawImage(s.c, Math.round((x - s.pad) * dpr) / dpr, Math.round((y - s.pad) * dpr) / dpr, s.c.width / dpr, s.c.height / dpr);
  };
  document.fonts?.load?.(`500 13px Saira`).then(
    () => (sprites.clear(), tags.forEach(t => (t.s = null)), (drawn = '')),
    () => {},
  );

  /* ---- from space to the picture ---- */
  const view = { r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1], F: 500 };
  function look() {
    const { x, y, z, w: s } = U.cam.q;
    view.r = [1 - 2 * (y * y + z * z), 2 * (x * y + z * s), 2 * (x * z - y * s)];
    view.u = [2 * (x * y - z * s), 1 - 2 * (x * x + z * z), 2 * (y * z + x * s)];
    view.f = [-2 * (x * z + y * s), -2 * (y * z - x * s), -(1 - 2 * (x * x + y * y))];
    view.F = U.h / 2 / Math.tan((U.cam.fov * Math.PI) / 360);
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** Fills t.x, t.y (CSS pixels), t.r (radius in the picture), t.km and t.front. */
  function put(t) {
    const v = t.rel,
      km = (t.km = length(v)) || 1,
      z = dot(v, view.f) / km,
      x = dot(v, view.r) / km,
      y = dot(v, view.u) / km;
    t.z = z;
    t.front = z > 0.05;
    const k = view.F / Math.max(z, 0.05);
    t.x = w / 2 + x * k;
    t.y = ht / 2 - y * k;
    t.dx = x;
    t.dy = -y;
    // the name of a constellation stands between its lines; how large the figure is does not matter for that
    const s = t.item.sign ? 0 : Math.min(0.9999, (t.item.r || 0) / km);
    t.r = (s / Math.sqrt(1 - s * s)) * k;
    // away from the middle a ball is seen as an ellipse that points outwards
    t.long = t.r;
    t.turn = 0;
    if (t.r > 5 && t.front) {
      const off = Math.acos(Math.min(1, z)),
        half = Math.asin(s),
        a = Math.tan(Math.max(-1.45, off - half)),
        b = Math.tan(Math.min(1.45, off + half)),
        n = Math.hypot(x, y) || 1,
        mid = ((a + b) / 2) * view.F;
      t.whole = off + half < 1.4;
      t.long = ((b - a) / 2) * view.F;
      t.r = (s / Math.sqrt(Math.max(1e-4, z * z - s * s))) * view.F;
      t.turn = Math.atan2(-y, x);
      t.x = w / 2 + (x / n) * mid;
      t.y = ht / 2 - (y / n) * mid;
    } else t.whole = true;
  }
  /** From the middle of a thing to its edge in a direction of the picture (a unit vector). */
  function reach(t, x, y) {
    if (t.long - t.r < 1) return t.r;
    const c = Math.cos(t.turn) * x + Math.sin(t.turn) * y,
      s = -Math.sin(t.turn) * x + Math.cos(t.turn) * y;
    return (t.long * t.r) / Math.hypot(t.r * c, t.long * s);
  }
  /** The direction under a point of the picture. */
  function ray(px, py) {
    look();
    const a = (px - w / 2) / view.F,
      b = -(py - ht / 2) / view.F,
      n = Math.hypot(1, a, b);
    return [0, 1, 2].map(i => (view.f[i] + view.r[i] * a + view.u[i] * b) / n);
  }

  /* ---- what gets a name ---- */
  const wants = new Map(),
    add = (item, weight, rel) => {
      if (!item?.name) return;
      const p = weight ?? item.rank ?? 10,
        had = wants.get(item.id);
      if (had && had.p >= p) return;
      wants.set(item.id, { item, p, rel: rel ? [rel[0], rel[1], rel[2]] : null });
    },
    broken = new Set();
  const LARGE = ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
  function solids(f) {
    const out = [],
      done = new Set(),
      see = (item, rel) => {
        if (!item || done.has(item.id) || !solid(item)) return;
        done.add(item.id);
        rel ||= at(item, f.d);
        if (!rel) return;
        const km = length(rel);
        if (item.r / km > 0.012)
          out.push({ item, id: item.id, v: rel.map(x => x / km), km, s: Math.asin(Math.min(1, item.r / km)) });
      };
    // at a satellite the Earth is not the closest thing, and too large to be named, but it hides half of the sky
    for (let x of [f.room?.item, U.chosen]) for (let n = 0; x && n < 4; n++, x = x.parent && U.items.find(x.parent)) see(x);
    for (const id of LARGE) see(U.items.find(id));
    for (const c of wants.values()) see(c.item, c.rel);
    return out;
  }
  const at = (item, d, out) => {
      const pl = item.sign ? item.sign() : item.at(d);
      return pl ? U.rel(pl, out) : null;
    },
    hidden = (t, list) =>
      list.some(b => b.id !== t.item.id && b.km < t.km && dot(b.v, t.rel) / t.km > Math.cos(Math.max(0, b.s - 0.002)));
  /** The box of a name on one side of its thing. */
  function box(t, side) {
    const { w: sw, h: sh } = t.s;
    let r = t.r;
    const tilt = smooth(9, 34, r) * 0.78;
    r = side === 2 ? reach(t, 0, -1) : side === 3 ? reach(t, 0, 1) : reach(t, Math.cos(tilt) * (side ? -1 : 1), -Math.sin(tilt));
    const o = r + 11;
    if (t.mark === 'none') return [t.x - sw / 2, t.y - sh / 2, t.x + sw / 2, t.y + sh / 2];
    if (side === 2) return [t.x - sw / 2, t.y - r - 9 - sh, t.x + sw / 2, t.y - r - 9];
    if (side === 3) return [t.x - sw / 2, t.y + r + 8, t.x + sw / 2, t.y + r + 8 + sh];
    const x = Math.cos(tilt) * o,
      // beside a large ball the lower corner of the name is next to it, so that the name keeps off the ball
      y = t.y - Math.sin(tilt) * o - (sh / 2) * (1 + tilt / 0.78);
    return side ? [t.x - x - sw, y, t.x - x, y + sh] : [t.x + x, y, t.x + x + sw, y + sh];
  }
  /**
   * The chosen nebula, galaxy, cluster, black hole or Saturn with its rings, when one looks at it from outside: { x, y, r } in the picture, or null. Names of
   * what is far behind it stay out of it. The bright gas of a black hole is much wider than its edge.
   */
  function frame() {
    const t = chosen,
      item = t?.item;
    if (!item || !t.rel || !t.front || LOOSE.includes(item.kind) || item.area || item.whole || item.sign) return null;
    const hole = dark(item),
      rings = item.id === 'saturn' ? 2.27 : 0; // one sees through them, so stage does not count them
    if (!hole && !rings && solid(item)) return null; // that one is a ball, see stage
    const wide = hole ? Math.max(item.r, U.viewing(item) * 0.3) : item.r * (rings || 1);
    if (!(t.km > wide * 1.05)) return null;
    const s = wide / t.km,
      r = Math.max((s / Math.sqrt(1 - s * s)) * view.F, hole ? 0 : t.r);
    return r > 0.05 * ht ? { x: t.x, y: t.y, r, wide, item, rel: t.rel } : null;
  }
  /** Whether a thing belongs into that picture: a part of it, what it is a part of, or right beside it in space. */
  const belongs = (t, c) =>
    !t.item.sign &&
    (t.item.parent === c.item.id ||
      c.item.parent === t.item.id ||
      Math.hypot(t.rel[0] - c.rel[0], t.rel[1] - c.rel[1], t.rel[2] - c.rel[2]) < 1.5 * Math.max(c.wide, t.item.r || 0));
  const meets = (a, b, m) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;
  function choose(f) {
    wants.clear();
    if (names)
      for (const [id, l] of U.layers)
        if (l.shown && l.labels)
          try {
            l.labels(f, add);
          } catch (e) {
            if (!broken.has(id)) console.error('names of ' + id, e);
            broken.add(id);
          }
    const cid = U.chosen?.id;
    wants.delete(cid);
    const block = solids(f),
      balls = block.map(b => {
        const t = { item: b.item, rel: b.v.map(x => x * b.km) };
        put(t);
        return t;
      }),
      // names of what is further away keep off a ball in front of them
      onBall = (t, b) =>
        balls.some(
          o =>
            o.front &&
            (o.item === t.item || o.km < t.km) &&
            Math.hypot(o.x - Math.min(b[2], Math.max(b[0], o.x)), o.y - Math.min(b[3], Math.max(b[1], o.y))) < o.r + 3,
        ),
      // something large and close by has the picture for itself: behind it only what everybody knows is named
      stage = balls
        .filter(b => b.front && b.r > 0.07 * ht && b.x > 0 && b.x < w && b.y > 0 && b.y < ht)
        .sort((a, b) => a.km - b.km)[0],
      whose = frame(),
      /** Whether a point or a box lies in that picture. */
      inside = (x0, y0, x1, y1) =>
        Math.hypot(whose.x - Math.min(x1, Math.max(x0, whose.x)), whose.y - Math.min(y1, Math.max(y0, whose.y))) < whose.r,
      sums = new Map(),
      few = Math.round(Math.min(34, Math.max(9, (w * ht) / 26000))),
      list = [];
    for (const [id, c] of wants) {
      if (!(c.p > 0)) continue;
      let t = tags.get(id);
      const rel = c.rel || at(c.item, f.d);
      if (!rel) continue;
      if (!t) t = { item: c.item, a: 0, side: 0 };
      t.item = c.item;
      t.rel = rel;
      t.p = c.p;
      put(t);
      const m = t.r;
      if (!t.front || t.x < -m * 0.7 || t.x > w + m * 0.7 || t.y < -m * 0.7 || t.y > ht + m * 0.7) continue;
      if (t.r > Math.min(w, ht) * 0.55) continue; // one is there; it fills the picture
      // a cluster or a cloud that is lost in its galaxy has no name of its own any more
      if (c.item.r > 1e10 && c.item.kind !== 'galaxy' && t.km > 6e3 * c.item.r) continue;
      if (stage && c.p < 55 && t.km > 1e5 * stage.km) continue;
      if (hidden(t, block)) continue;
      t.alien = !!whose && !belongs(t, whose);
      if (t.alien && (bare(c.item.name) || inside(t.x, t.y, t.x, t.y))) continue;
      list.push([c.p + (t.on ? 7 : 0) + Math.min(8, t.r / 8), id, t]);
    }
    list.sort((a, b) => b[0] - a[0]);
    const taken = blocks(),
      shown = new Set();
    if (compare && chosen?.mate) taken.push(chosen.mate);
    // from far away the chosen thing is lost in something much larger, like the Sun in the Milky Way. Then the larger one is named first
    const over =
      chosen && !chosen.away
        ? list.find(
            ([, , t]) =>
              t.item.r > 1000 * (chosen.item.r || 1) &&
              t.km < 600 * t.item.r &&
              Math.hypot(t.x - chosen.x, t.y - chosen.y) < 90 + t.r,
          )
        : null;
    if (chosen) chosen.over = over ? over[2] : null;
    if (over) {
      list.splice(list.indexOf(over), 1);
      list.unshift(over);
    } else if (chosen?.box && chosen.near > 0.1) taken.push(chosen.box);
    for (const [, id, t] of list.slice(0, few * 3)) {
      if (shown.size >= few) break;
      const kind = group(t.item.kind),
        most = MOST[kind] || 12;
      if ((sums.get(kind) || 0) >= most) continue;
      dress(t);
      const sides = t.mark === 'none' ? [0] : [t.on || t.a > 0.02 ? t.side : 0, 0, 1, 2, 3];
      const fits = sides.find(s => {
        const b = box(t, s);
        return (
          b[0] > 4 &&
          b[2] < w - 4 &&
          b[1] > 4 &&
          b[3] < ht - 4 &&
          !taken.some(o => meets(b, o, 5)) &&
          !onBall(t, b) &&
          !(t.alien && inside(...b))
        );
      });
      if (fits === undefined) continue;
      t.next = fits;
      if (t.a < 0.03) t.side = fits;
      taken.push(box(t, fits));
      if (chosen?.over === t && chosen.box && chosen.near > 0.1) taken.push(chosen.box);
      sums.set(kind, (sums.get(kind) || 0) + 1);
      // the thing itself must stay free of names as well
      if (t.r < 40 && t.mark !== 'none') taken.push([t.x - t.r - 3, t.y - t.r - 3, t.x + t.r + 3, t.y + t.r + 3]);
      shown.add(id);
      tags.set(id, t);
    }
    for (const [id, t] of tags) t.on = shown.has(id);
  }
  /** How a name looks: larger for what matters more, wide pale capitals for constellations. */
  function dress(t) {
    const k = t.item.kind,
      sign = k === 'constellation',
      size = sign ? 12.5 : Math.round((11.5 + Math.min(100, t.p) * 0.03 + smooth(8, 60, t.r) * 2) * 2) / 2;
    // a change of half a step is not worth a new picture
    if (t.s && t.item.name === t.text && Math.abs(size - t.size) < 0.9) return;
    t.text = t.item.name;
    t.size = size;
    t.mark = sign || k === 'area' ? 'none' : ['star', 'galaxy', 'planet', 'moon', 'nebula'].includes(k) ? 'tick' : 'ring';
    t.s = sign
      ? sprite(t.text.toUpperCase(), size, { colour: '#a99cc8', space: 2.6 })
      : sprite(t.text, size, { colour: t.p > 60 ? '#f6f2fd' : '#d9d2e6' });
    t.bright = sign ? 0.62 : 0.66 + Math.min(100, t.p) * 0.0032;
  }

  /* ---- drawing ---- */
  function size() {
    const d = Math.min(devicePixelRatio || 1, 2);
    if (w === U.w && ht === U.h && d === dpr) return;
    if (d !== dpr) {
      sprites.clear();
      tags.forEach(t => (t.s = null));
    }
    w = U.w;
    ht = U.h;
    dpr = d;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(ht * dpr);
    drawn = '';
  }
  const line = (t, a) => {
    const c = t.item.colour || '#cbb8ee',
      r = t.r;
    g.strokeStyle = c;
    if (t.mark === 'ring' && r < 6) {
      g.globalAlpha = a * 0.75;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(t.x, t.y, Math.max(3.6, r + 2.4), 0, 7);
      g.stroke();
      return;
    }
    if (t.side > 1) return;
    const tilt = smooth(9, 34, r) * 0.78,
      s = t.side ? -1 : 1,
      cx = Math.cos(tilt) * s,
      cy = -Math.sin(tilt),
      o = reach(t, cx, cy);
    g.globalAlpha = a * 0.6;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(t.x + cx * (o + 3.5), t.y + cy * (o + 3.5));
    g.lineTo(t.x + cx * (o + 7.5), t.y + cy * (o + 7.5));
    g.stroke();
  };
  function draw(f) {
    size();
    if (!w || !ht) return;
    look();
    if (f.now >= next) {
      next = f.now + 220;
      choose(f);
    }
    const quick = calm() ? 1 : 1 - Math.exp(-f.dt * 8),
      warp = 1 - smooth(0.12, 0.5, U.u.uWarp.value),
      todo = [];
    for (const [id, t] of tags) {
      // while it is seen it follows its thing in every picture, not only when names are chosen
      const rel = at(t.item, f.d, t.rel);
      if (!rel) {
        tags.delete(id);
        continue;
      }
      put(t);
      const goal = t.on && t.front && t.side === t.next && names ? warp * (hover === id ? 1 : t.bright) : 0;
      t.a += (goal - t.a) * quick;
      if (t.a < 0.02 && goal === 0) {
        if (t.on) t.side = t.next;
        else tags.delete(id);
        continue;
      }
      if (!t.front || t.a < 0.01) continue;
      const b = box(t, t.side);
      t.box = b;
      todo.push(t);
    }
    pickOut(f, quick);
    // nothing is drawn again when nothing has moved
    const key = [
      w,
      ht,
      hover,
      ...todo.map(t => `${t.item.id}${t.box[0].toFixed(1)},${t.box[1].toFixed(1)},${t.a.toFixed(2)},${t.r.toFixed(1)}`),
      chosen &&
        `${chosen.item.id}${chosen.x.toFixed(1)},${chosen.y.toFixed(1)},${chosen.a.toFixed(2)},${chosen.ring?.toFixed(1)},${chosen.far},${chosen.out?.toFixed(2)},${chosen.box?.map(v => v.toFixed(1))}`, // the box: a panel may have opened on it
      compare?.name,
    ].join();
    if (key === drawn) return;
    drawn = key;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, ht);
    for (const t of todo) {
      if (t.mark !== 'none') line(t, t.a);
      paint(t.s, t.box[0], t.box[1], t.a);
    }
    if (chosen) mark(chosen);
    g.globalAlpha = 1;
  }

  /* ---- the chosen thing ---- */
  function pickOut(f, quick) {
    const item = U.chosen;
    if (!item) {
      if (chosen && (chosen.a *= 1 - quick) < 0.02) chosen = null;
      arrow = null;
      return;
    }
    if (chosen?.item !== item) chosen = { item, a: 0, born: f.now, side: 0, out: 0, p: 100 };
    const t = chosen,
      rel = at(item, f.d, t.rel);
    if (!rel) {
      t.a *= 1 - quick;
      return;
    }
    t.rel = rel;
    put(t);
    t.a += (1 - t.a) * quick;
    t.far = say(Math.max(0, t.km - skin(item)));
    t.s = t.over
      ? sprite(item.name, 13, { colour: '#d9d2e6' })
      : sprite(item.name, 16, { weight: 600, colour: '#ffffff', space: 0.4 });
    t.s2 = sprite(t.far, 12.5, { colour: '#c9bfdc' });
    // the ring glides to its size and lets go when the thing fills the picture
    const small = Math.min(w, ht);
    t.ring = Math.max(13, t.r + 7);
    // around something that one is at, a ring and a name would only be in the way; the panel names it
    // the way to it ends at U.viewing; a black hole is small in the picture even then, but what is around it is not
    // a void, a wall or an arm of the galaxy has no edge to be seen: nothing but the ring and the name shows which part of the picture is meant
    t.near = !t.whole ? 0 : item.area ? 1 : (1 - smooth(0.12, 0.25, (t.r * 2) / ht)) * smooth(1.9, 3.5, t.km / U.viewing(item));
    t.fade = item.kind === 'constellation' || item.area === 'line' ? 0 : t.near;
    const m = Math.min(t.r, small * 0.6),
      away = !t.front || t.x < -m || t.x > w + m || t.y < -m || t.y > ht + m;
    t.away = away;
    t.low = (t.low || 0) + ((t.over ? 1 : 0) - (t.low || 0)) * quick;
    t.out += ((away ? 1 : 0) - t.out) * quick;
    if (t.out > 0.02) edge(t);
    else arrow = null;
    const tilt = smooth(9, 34, t.r) * 0.78 + 0.0001,
      wide = item.area === 'line' ? 8 : t.r, // beside a line the name stands close to it
      bw = Math.max(t.s.w, t.s2.w),
      bh = t.s.h + t.s2.h + 2,
      o = Math.max(13, (wide < t.r ? wide : reach(t, Math.cos(tilt), -Math.sin(tilt))) + 7) + 10,
      [x, y] = free(
        t.x + Math.cos(tilt) * o,
        t.y - Math.sin(tilt) * o - (bh / 2) * (1 + tilt / 0.78) + 2,
        bw,
        bh,
        t.over?.on ? t.over.box : null,
      );
    t.box = [x, y, x + bw, y + bh];
  }
  /** Moves a box out of the panels and into the picture, by as little as possible. */
  function free(x, y, bw, bh, more) {
    const walls = blocks();
    if (more) walls.push(more);
    for (let i = 0; i < 4; i++) {
      x = Math.min(w - EDGE - bw, Math.max(EDGE, x));
      y = Math.min(ht - EDGE - bh, Math.max(EDGE, y));
      const o = walls.find(o => meets([x, y, x + bw, y + bh], o, 6));
      if (!o) break;
      const ways = [
        [o[0] - 8 - bw, y],
        [o[2] + 8, y],
        [x, o[1] - 8 - bh],
        [x, o[3] + 8],
      ].filter(([a, b]) => a >= EDGE && b >= EDGE && a + bw <= w - EDGE && b + bh <= ht - EDGE);
      if (!ways.length) break;
      [x, y] = ways.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0];
    }
    return [x, y];
  }
  function edge(t) {
    const l = EDGE + 4,
      r = w - l,
      top = 60,
      low = ht - 60,
      cx = w / 2,
      cy = ht / 2;
    // behind us the picture is mirrored, but left stays left
    let x = t.dx,
      y = t.dy;
    const n = Math.hypot(x, y) || 1;
    x /= n;
    y /= n;
    if (n < 1e-6) y = 1;
    const k = Math.min((r - l) / 2 / Math.max(1e-6, Math.abs(x)), (low - top) / 2 / Math.max(1e-6, Math.abs(y)));
    arrow = { x: cx + x * k, y: cy + y * k, dx: x, dy: y };
    const bw = Math.max(t.s.w, t.s2.w),
      bh = t.s.h + t.s2.h + 2,
      [ax, ay] = free(arrow.x - x * (16 + bw / 2) - bw / 2, arrow.y - y * (18 + bh / 2) - bh / 2, bw, bh);
    arrow.box = [ax, ay, ax + bw, ay + bh];
  }
  const circle = (x, y, r) => (g.beginPath(), g.arc(x, y, Math.max(0.1, r), 0, 7));
  function mark(t) {
    const here = t.a * (1 - t.out),
      // it closes in on the thing when it has just been chosen
      open = calm() ? 0 : (1 - smooth(0, 420, performance.now() - t.born)) * 14;
    if (t.front && here > 0.02) {
      const a = here * t.fade * (1 - 0.6 * t.low);
      if (a > 0.01) {
        g.strokeStyle = '#d9c6ff';
        g.lineWidth = 5;
        g.globalAlpha = a * 0.13;
        g.beginPath();
        g.ellipse(t.x, t.y, Math.max(t.ring, t.long + 7) + open, t.ring + open, t.turn, 0, 7);
        g.stroke();
        g.lineWidth = 1.15;
        g.globalAlpha = a * 0.88;
        g.stroke();
      }
      const b = here * smooth(0.25, 0.75, t.near); // half gone it would only be a smudge
      paint(t.s, t.box[0], t.box[1], b);
      paint(t.s2, t.box[0], t.box[1] + t.s.h + 3, b * 0.95);
      if (compare && solid(t.item)) beside(t, here);
    }
    if (arrow && t.a * t.out > 0.02) {
      const a = t.a * t.out,
        { x, y, dx, dy, box: b } = arrow;
      g.globalAlpha = a * 0.95;
      g.strokeStyle = '#d9c6ff';
      g.lineWidth = 2;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(x - dx * 9 - dy * 7, y - dy * 9 + dx * 7);
      g.lineTo(x, y);
      g.lineTo(x - dx * 9 + dy * 7, y - dy * 9 - dx * 7);
      g.stroke();
      paint(t.s, (b[0] + b[2] - t.s.w) / 2, b[1], a);
      paint(t.s2, (b[0] + b[2] - t.s2.w) / 2, b[1] + t.s.h + 3, a * 0.95);
    }
  }
  /** Another thing in its true size next to the chosen one, as an outline. */
  function beside(t, a) {
    const r = (compare.r / t.item.r) * t.r,
      s = sprite(`${compare.name} at the same scale`, 12.5, { colour: '#c9bfdc' }),
      side = t.x + t.r + Math.max(26, r + 26),
      // on a narrow picture there is no room beside it, so it stands in front
      room = side + Math.max(r, s.w / 2) < w - EDGE,
      x = room ? side : t.x;
    if (r > Math.min(w, ht)) return;
    t.mate = room && [side - Math.max(r, s.w / 2), t.y - r - 28, side + Math.max(r, s.w / 2), t.y + r];
    g.strokeStyle = '#8fc7ff';
    g.fillStyle = '#8fc7ff';
    circle(x, t.y, Math.max(1.2, r));
    g.globalAlpha = a * (r < 2 ? 0.95 : 0.14);
    g.fill();
    if (r >= 2) {
      // a dark line below the light one, else it is lost in front of a white star
      if (!room) {
        g.globalAlpha = a * 0.5;
        g.lineWidth = 4;
        g.strokeStyle = '#0b0814';
        g.stroke();
        g.strokeStyle = '#d5eaff';
      }
      g.globalAlpha = a * 0.9;
      g.lineWidth = room ? 1.1 : 1.6;
      g.stroke();
    }
    if (room) paint(s, Math.max(x - s.w / 2, t.x + t.r + 14), t.y - Math.max(8, r + 7) - s.h, a);
    else paint(s, t.x - s.w / 2, Math.max(64, t.y - Math.max(r, t.r) - 12 - s.h), a);
  }

  U.on('draw', draw);
  return {
    el: cv,
    ray,
    /** The thing whose name or mark is under a point: { item, off } with off in pixels, or null. */
    at(px, py, pad = 4) {
      const inside = (b, m) => b && px > b[0] - m && px < b[2] + m && py > b[1] - m && py < b[3] + m;
      if (
        chosen &&
        ((chosen.out < 0.5 && chosen.near > 0.3 && inside(chosen.box, pad)) ||
          (arrow && chosen.out > 0.5 && inside(arrow.box, pad + 8)))
      )
        return { item: chosen.item, off: 0, arrow: chosen.out > 0.5 };
      let best = null;
      for (const t of tags.values()) {
        if (t.a < 0.25) continue;
        const off = inside(t.box, pad) ? 0 : Math.max(0, Math.hypot(px - t.x, py - t.y) - t.r);
        if (off <= pad + 7 && (!best || off < best.off)) best = { item: t.item, off };
      }
      return best;
    },
    hover(id) {
      if (id === hover) return;
      hover = id;
      U.wake(400);
    },
    /** Names on or off. What is chosen keeps its name. */
    names(yes) {
      names = yes;
      next = 0;
      U.wake(800);
    },
    compare(x) {
      compare = x;
      drawn = '';
      U.wake(600);
    },
    /** For the tests and the screen reader: what is named now. */
    shown: () => [...tags.values()].filter(t => t.on).map(t => t.item.name),
    placed: () => chosen && { x: chosen.x, y: chosen.y, r: chosen.r, front: chosen.front, out: chosen.out },
    again: () => ((drawn = ''), (next = 0)),
  };
}
