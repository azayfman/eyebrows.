// The picture: the solar system from outside, or the night sky from a place. Draws only when something changed and can be seen.
import { shortName, seen, where, find, D } from './objects.js';
import * as E from './ephem.js';

const R = E.RAD,
  HOT = '#c99bff',
  clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  // the calendar that the positions were checked for
  FIRST = Date.UTC(1000, 0, 2),
  LAST = Date.UTC(3000, 11, 30);
export const RANGE = [FIRST, LAST];

/**
 * S is the shared state (see astro.js). onpick(id or null) is called for a click, onend when time runs into the end of the calendar.
 * Returns { cv, redraw, step, zoom, aim, overview }.
 */
export function view(S, { onpick, onend }) {
  const cv = document.createElement('canvas'),
    g = cv.getContext('2d');
  cv.tabIndex = 0;
  cv.setAttribute('role', 'application');
  let W = 0,
    H = 0,
    dpr = 1,
    hits = [], // everything that can be clicked: [x, y, radius, id, whether its name is written, radius of the mark]
    boxes = [], // where names already stand
    hover = null;

  /* ---- shared drawing ---- */
  /** A line through screen points; null lifts the pen. Pieces far outside are cut off, because a canvas cannot take huge numbers. */
  function stroke(pts, color, w = 1) {
    const M = 60;
    g.beginPath();
    let a = null,
      pen = null;
    for (const b of pts) {
      if (a && b) {
        // Liang-Barsky: the share of the piece from a to b that lies in the picture
        let t0 = 0,
          t1 = 1;
        const dx = b[0] - a[0],
          dy = b[1] - a[1];
        for (const [p, q] of [
          [-dx, a[0] + M],
          [dx, W + M - a[0]],
          [-dy, a[1] + M],
          [dy, H + M - a[1]],
        ])
          if (p === 0) {
            if (q < 0) t1 = -1;
          } else if (p < 0) t0 = Math.max(t0, q / p);
          else t1 = Math.min(t1, q / p);
        if (t0 < t1) {
          if (pen !== a || t0 > 0) g.moveTo(a[0] + dx * t0, a[1] + dy * t0);
          g.lineTo(a[0] + dx * t1, a[1] + dy * t1);
          pen = t1 === 1 ? b : null;
        } else pen = null;
      }
      a = b;
    }
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  }
  const disc = (x, y, r, fill) => {
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fillStyle = fill;
    g.fill();
  };
  /** Text beside a point. must: also where it covers another name. */
  function label(t, x, y, c = '#d5cee2', { big, must, mid } = {}) {
    const w = t.length * (big ? 7.6 : 6.4),
      x0 = mid ? x - w / 2 : x,
      b = [x0, y - 11, x0 + w, y + 3];
    if (!must && boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return;
    boxes.push(b);
    g.font = (big ? '600 14px' : '12px') + ' Plex, sans-serif';
    g.textAlign = mid ? 'center' : 'left';
    g.fillStyle = c;
    g.shadowColor = '#000';
    g.shadowBlur = 4;
    g.fillText(t, x, y);
    g.shadowBlur = 0;
  }
  function ball(x, y, r, c, sun) {
    if (r < 2.2) return disc(x, y, Math.max(1.6, r), c);
    const [lx, ly] = sun || [0, 0],
      gr = g.createRadialGradient(x + lx * r * 0.55, y + ly * r * 0.55, r * 0.05, x + lx * r * 0.3, y + ly * r * 0.3, r * 1.35);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.25, c);
    gr.addColorStop(1, sun ? '#0c0814' : c);
    disc(x, y, r, gr);
  }
  /** Rings around what is selected and what the pointer is on, with their names. */
  function marks() {
    for (const [id, c, w] of [
      [hover, '#ffffff', 1.2],
      [S.sel, HOT, 2],
    ]) {
      const q = id && hits.find(q => q[3] === id);
      if (!q) continue;
      g.beginPath();
      g.arc(q[0], q[1], q[5] || q[2] + 2, 0, 7);
      g.strokeStyle = '#0009'; // a dark edge, so that it also shows against a bright sky
      g.lineWidth = w + 2.4;
      g.stroke();
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke();
      if (!q[4]) label(shortName(id), q[0] + q[2] + 5, q[1] + 4, c === HOT ? '#e3d0ff' : '#fff', { must: true });
    }
  }

  /* ---- solar system ---- */
  /** "Easy to see" pulls the far planets in: distances from the Sun are raised to this power. */
  const EASY = 0.42,
    put3 = v => {
      const m = S.easy ? Math.hypot(...v) : 0;
      return m ? v.map(x => (x / m) * m ** EASY) : v;
    };
  let cam = [0, 0, 0],
    turnTo; // the picture's own axes: right, up and into the screen
  const reach = () => (S.easy ? (S.show.pluto ? 40 : 31) ** EASY : 31),
    unit = () => ((Math.min(W, H) * 0.43) / reach()) * S.zoom;
  function axes() {
    const [cy, sy, cp, sp] = [Math.cos(S.yaw), Math.sin(S.yaw), Math.cos(S.pitch), Math.sin(S.pitch)];
    turnTo = ([x, y, z]) => {
      const b = x * sy + y * cy;
      return [x * cy - y * sy, b * sp + z * cp, b * cp - z * sp];
    };
  }
  const project = v => {
    const [a, b, c] = turnTo([v[0] - cam[0], v[1] - cam[1], v[2] - cam[2]]),
      u = unit();
    return [W / 2 + S.pan[0] + a * u, H / 2 + S.pan[1] - b * u, c];
  };
  const size = b =>
    S.easy
      ? (b.id === 'sun' ? 15 : 3 + 9 * (b.r / 69911) ** 0.38) * clamp(S.zoom ** 0.35, 1, 3.2)
      : Math.max(b.id === 'sun' ? 3 : 1.8, (b.r / E.AU) * unit());

  const laps = new Map();
  /** One lap of a planet or an asteroid as points. Kept until the day has moved on by a fifth of the lap. */
  function lap(id, d, years, make) {
    let l = laps.get(id);
    if (!l || Math.abs(d - l.d) > years * 73) {
      if (laps.size > 40) laps.clear();
      laps.set(id, (l = { d, p: make(d) }));
    }
    return l.p;
  }
  /** The line has corners between its points, so the body's own position is put into it: then the line meets the body at any zoom. */
  function orbit(points, d, now, color, w) {
    const k = points.findIndex(p => p[0] > d);
    stroke(
      [...points.slice(0, k < 0 ? undefined : k), [d, now], ...(k < 0 ? [] : points.slice(k))].map(p => project(put3(p[1]))),
      color,
      w,
    );
  }
  /** A path as points about every four degrees of its way around the Sun, and closer together where it falls inwards. */
  function walk(p, from, to) {
    const out = [];
    for (let t = from; t < to;) {
      const a = E.follow(p, t),
        b = E.follow(p, t + 0.02),
        way = Math.hypot(...a.map((x, i) => b[i] - x));
      out.push([t, a]);
      t += 0.02 * Math.max(3, Math.min(4 / (E.angle(a, b) || 1e-9), (0.08 * Math.hypot(...a)) / (way || 1e-12)));
    }
    out.push([to, E.follow(p, to)]);
    return out;
  }
  const trails = new Map();
  /** The whole path of a craft. Every stored point is on it, because those stand close together near a planet. */
  function trail(c) {
    if (!trails.has(c))
      trails.set(
        c,
        c.p.slice(1).flatMap((q, k) => walk(c.p, c.p[k][0], q[0])),
      );
    return trails.get(c);
  }
  /** How far out moons stand in "Easy to see", in the order of their real distances. */
  const step = () => Math.min(4, Math.sqrt(S.zoom));

  const back = Array.from({ length: 260 }, (_, i) => {
    const r = k => Math.abs((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1);
    return [r(1), r(2), 0.15 + r(3) * 0.5, r(4) > 0.85 ? 2 : 1];
  });
  /** Saturn's rings, half behind and half in front of the globe, tilted as they are in space. Radii in units of Saturn's. */
  function rings(x, y, r, front) {
    const [px, py, pz] = turnTo(E.RING),
      flat = Math.abs(pz),
      near = pz < 0 === front;
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(-py, px) + Math.PI / 2);
    for (const [a, b, alpha] of [
      [1.28, 1.56, '55'],
      [1.56, 2.02, 'cc'],
      [2.1, 2.35, '99'],
    ]) {
      const [from, to] = near ? [0, Math.PI] : [Math.PI, 2 * Math.PI];
      g.beginPath();
      g.ellipse(0, 0, r * b, r * b * flat, 0, from, to);
      g.ellipse(0, 0, r * a, r * a * flat, 0, to, from, true);
      g.closePath();
      g.fillStyle = '#d9c79a' + alpha;
      g.fill();
      if (flat < 0.03) {
        // edge on there is nothing left to fill
        g.strokeStyle = '#d9c79a' + alpha;
        g.lineWidth = 0.8;
        g.stroke();
      }
    }
    g.restore();
  }
  function drawSolar(d) {
    axes();
    const planets = E.PLANETS.filter(p => S.show.pluto || !p.dwarf || S.sel === p.id),
      at = where(S.focus, d);
    // a craft that is not in space on this day: keep the picture where it was
    if (at) cam = put3(at);
    for (const s of back) {
      g.globalAlpha = s[2];
      g.fillStyle = '#fff';
      g.fillRect((((s[0] * W + S.yaw * 40) % W) + W) % W, s[1] * H, s[3], s[3]);
    }
    g.globalAlpha = 1;
    if (S.show.orbits)
      for (const p of planets)
        orbit(
          lap(p.id, d, p.y / 365.25, d => E.path(p, d)),
          d,
          E.helio(p, d),
          p.c + (S.sel === p.id ? 'ee' : '66'),
          S.sel === p.id ? 1.8 : 1,
        );
    if (S.show.rocks) {
      g.fillStyle = '#b8a58a';
      for (const o of D.rocks.orbits) {
        const q = project(put3(E.follow(o[12], d)));
        if (q[0] < 0 || q[0] > W || q[1] < 0 || q[1] > H) continue;
        g.fillRect(q[0] - 1, q[1] - 1, 2.4, 2.4);
        hits.push([q[0], q[1], 5, o[0]]);
      }
    }
    const pick = find(S.sel);
    if (pick?.type === 'rock') {
      const o = pick.x,
        years = o[2] ** 1.5,
        now = E.follow(o[12], d);
      orbit(
        lap(o[0], d, years, d => walk(o[12], d - years * 182.6, d + years * 182.6)),
        d,
        now,
        HOT,
        1.6,
      );
      const q = project(put3(now));
      ball(q[0], q[1], 4, HOT);
      hits = hits.filter(h => h[3] !== o[0]);
      hits.push([q[0], q[1], 6, o[0]]);
    }
    const [sx, sy] = project([0, 0, 0]);
    {
      const r = size(E.SUN),
        glow = g.createRadialGradient(sx, sy, r * 0.5, sx, sy, r * 3.4);
      glow.addColorStop(0, '#ffd76bcc');
      glow.addColorStop(1, '#ffd76b00');
      disc(sx, sy, r * 3.4, glow);
      ball(sx, sy, r, E.SUN.c);
      hits.push([sx, sy, r + 4, 'sun', S.show.names]);
      if (S.show.names) label('Sun', sx + r + 7, sy + 4, '#ffe7a6', { must: true });
    }
    const drawn = [];
    for (const { p, q, v } of planets
      .map(p => ({ p, v: put3(E.helio(p, d)) }))
      .map(o => ({ ...o, q: project(o.v) }))
      .sort((a, b) => b.q[2] - a.q[2])) {
      const [x, y] = q,
        r = size(p),
        far = Math.hypot(sx - x, sy - y) || 1,
        sun = [(sx - x) / far, (sy - y) / far];
      if (x < -300 - r || x > W + 300 + r || y < -300 - r || y > H + 300 + r) continue;
      drawn.push([x, y, r]);
      const ring = p.ring && r > 3;
      if (ring) rings(x, y, r, false);
      ball(x, y, r, p.c, sun);
      if (ring) rings(x, y, r, true);
      hits.push([x, y, r + 5, p.id, S.show.names, ring && r * 2.5]);
      if (S.show.names)
        label(p.n, x + r + 9, y + 4, S.sel === p.id ? '#e3d0ff' : '#f1eef6', { big: W > 520, must: W > 520 || S.sel === p.id });
      if (S.show.moons) moons(p, v, d, x, y, r, sun);
    }
    for (const [i, c] of D.craft.entries()) {
      if (!S.show.craft && S.sel !== c.id) continue;
      const now = where(c.id, d);
      if (!now) continue;
      const on = S.sel === c.id;
      if (S.show.paths || on)
        stroke(
          [...trail(c).filter(p => p[0] < d), ...(d <= c.p.at(-1)[0] || c.free ? [[d, now]] : [])].map(p => project(put3(p[1]))),
          on ? HOT : '#57e0a566',
          1.3,
        );
      let [x, y] = project(put3(now));
      // a craft at a planet stands beside it, not behind it
      const by = drawn.find(b => Math.hypot(b[0] - x, b[1] - y) < b[2] + 4);
      if (by) {
        const a = Math.hypot(by[0] - x, by[1] - y) > 1 ? Math.atan2(y - by[1], x - by[0]) : i * 0.9;
        x = by[0] + Math.cos(a) * (by[2] + 8);
        y = by[1] + Math.sin(a) * (by[2] + 8);
      }
      if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
      g.save();
      g.translate(x, y);
      g.rotate(Math.PI / 4);
      g.fillStyle = on ? HOT : '#57e0a5';
      g.fillRect(-3.2, -3.2, 6.4, 6.4);
      g.restore();
      hits.push([x, y, 8, c.id, S.show.names && on]);
      // on a narrow screen the planets need the room for names
      if (S.show.names && (on || W > 520 || S.zoom > 2)) label(c.n, x + 10, y - 5, on ? '#e3d0ff' : '#8fe8c4', { must: on });
    }
  }
  function moons(p, v, d, x, y, r, sun) {
    const list = p.id === 'earth' ? [['moon', 'earth', E.LUNA.r]] : E.MOONS.filter(m => m[1] === p.id),
      close = S.focus === p.id || S.zoom > 6 || list.some(m => m[0] === S.focus || m[0] === S.sel);
    if (p.id !== 'earth' && !close) return;
    list.forEach((m, i) => {
      const s = p.id === 'earth' ? E.moonVec(d) : E.satellite(m, d),
        [a, b] = turnTo(s),
        k = Math.hypot(...s);
      let X, Y;
      if (S.easy) {
        const far = r + (p.ring ? r * 1.35 : 0) + 7 + (i + 1) * (p.id === 'earth' ? 5 : 7) * step();
        X = x + (a / k) * far;
        Y = y - (b / k) * far;
      } else {
        X = x + a * unit();
        Y = y - b * unit();
        if (Math.hypot(X - x, Y - y) < r) return;
      }
      ball(X, Y, S.easy ? 2.4 + m[2] / 1500 : Math.max(1.4, (m[2] / E.AU) * unit()), '#d2d5d8', sun);
      const named = S.show.names && close;
      hits.push([X, Y, 7, m[0], named && S.sel === m[0]]);
      if (named)
        label(m[0] === 'moon' ? 'Moon' : m[0], X + 9, Y + 4, S.sel === m[0] ? '#e3d0ff' : '#c4bcd1', { must: S.sel === m[0] });
    });
  }

  /* ---- night sky ---- */
  /** East, north and up for a height and a direction. */
  const vec = (alt, az) => [Math.cos(alt * R) * Math.sin(az * R), Math.cos(alt * R) * Math.cos(az * R), Math.sin(alt * R)];
  let eye;
  function aimEye() {
    const [sa, ca, sh, ch] = [Math.sin(S.az * R), Math.cos(S.az * R), Math.sin(S.alt * R), Math.cos(S.alt * R)];
    eye = {
      f: [ch * sa, ch * ca, sh],
      r: [ca, -sa, 0],
      u: [-sh * sa, -sh * ca, ch],
      s: Math.min(W, H) / 4 / Math.tan((S.fov * R) / 4), // pixels for one radian in the middle
    };
  }
  /** Stereographic: shapes stay right all over the picture. null for what is behind the viewer. */
  function onSky([e, n, u]) {
    const z = e * eye.f[0] + n * eye.f[1] + u * eye.f[2];
    if (z < -0.35) return null;
    const k = (2 / (1 + z)) * eye.s;
    return [W / 2 + (e * eye.r[0] + n * eye.r[1]) * k, H / 2 - (e * eye.u[0] + n * eye.u[1] + u * eye.u[2]) * k];
  }
  /** Height and direction under a point of the picture. */
  function under(x, y) {
    const a = (x - W / 2) / eye.s / 2,
      b = (H / 2 - y) / eye.s / 2,
      m = a * a + b * b,
      v = [0, 1, 2].map(i => ((1 - m) * eye.f[i] + 2 * a * eye.r[i] + 2 * b * eye.u[i]) / (1 + m));
    return [Math.asin(clamp(v[2], -1, 1)) / R, Math.atan2(v[0], v[1]) / R];
  }
  const inView = q => q && q[0] > -60 && q[0] < W + 60 && q[1] > -60 && q[1] < H + 60;
  function drawSky(d) {
    aimEye();
    const K = E.sky(d, S.place),
      /** A fixed direction: turned with the sky and lifted by the bending of light, which only shows near the horizon. */
      star = v => {
        const t = K.turn(v);
        if (t[2] < 0.35 && t[2] > -0.05) {
          const h = Math.asin(t[2]) / R,
            up = h + E.lift(h),
            k = Math.cos(up * R) / Math.cos(h * R);
          return [t[0] * k, t[1] * k, Math.sin(up * R)];
        }
        return t;
      },
      body = id => {
        const s = seen(id, d);
        return s && vec(...K.look(s.v, s.far));
      },
      sunAt = body('sun'),
      glow = clamp((Math.asin(sunAt[2]) / R + 14) / 20, 0, 1),
      gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, `rgb(${5 + glow * 40},${7 + glow * 90},${15 + glow * 150})`);
    gr.addColorStop(1, `rgb(${10 + glow * 110},${14 + glow * 120},${28 + glow * 150})`);
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    if (S.sky.grid) {
      for (let a = 0; a <= 80; a += 20)
        stroke(
          Array.from({ length: 73 }, (_, i) => onSky(vec(a, i * 5))),
          '#8b7bab44',
        );
      for (let z = 0; z < 360; z += 30)
        stroke(
          Array.from({ length: 19 }, (_, i) => onSky(vec(i * 5, z))),
          '#8b7bab44',
        );
    }
    if (S.sky.lines)
      for (const l of D.sky.paths || [])
        stroke(
          l.map(v => onSky(star(v))),
          '#a992d666',
          1.1,
        );
    const faint = 6.6 - Math.max(0, (S.fov - 60) / 90) - glow * 5,
      grow = S.fov < 50 ? 1.35 : 1,
      names = []; // written after the planets, which come first where there is little room
    for (const [i, s] of D.sky.stars.entries()) {
      if (s[2] > faint) break; // brightest first
      const v = star(D.sky.dirs[i]),
        q = onSky(v);
      if (!inView(q)) continue;
      const b = s[3] ?? 0.6;
      g.globalAlpha = Math.min(1, 0.35 + (6.5 - s[2]) / 5);
      disc(
        q[0],
        q[1],
        Math.max(0.6, (6.3 - s[2]) * 0.55) * grow,
        b < 0 ? '#b7ccff' : b < 0.4 ? '#eef3ff' : b < 0.9 ? '#fff4dc' : b < 1.4 ? '#ffdcae' : '#ffbf92',
      );
      if (!s[4]) continue;
      const named = S.sky.names && s[2] < (S.fov < 60 ? 4 : 1.7) && v[2] > -0.03;
      hits.push([q[0], q[1], 9, 'star:' + s[6], named]);
      if (named) names.push([s[4], q[0] + 6, q[1] - 4, '#d9dde0', { must: S.sel === 'star:' + s[6] }]);
    }
    g.globalAlpha = 1;
    if (S.sky.names)
      for (const [i, n] of D.sky.names.entries()) {
        if (n[4] > (S.fov < 60 ? 3 : 2)) continue;
        const v = star(D.sky.nameDirs[i]),
          q = onSky(v);
        if (inView(q) && v[2] > 0) names.push([(n[5] || n[1]).toUpperCase(), q[0], q[1], '#b3a0d6', { mid: true }]);
      }
    const spot = (id, v, name) => {
      const q = onSky(v);
      if (!inView(q)) return;
      g.strokeStyle = '#57e0a5bb';
      g.lineWidth = 1.2;
      g.strokeRect(q[0] - 4, q[1] - 4, 8, 8);
      hits.push([q[0], q[1], 9, id, !!name]);
      if (name) label(name, q[0] + 9, q[1] + 3, '#8fe8c4');
    };
    if (S.sky.deep)
      for (const m of D.sky.messier) {
        const v = star(E.dir(m[6], m[7]));
        if (v[2] > 0 || S.sel === m[0]) spot(m[0], v, S.fov < 45 && (m[2] || m[0]));
      }
    for (const id of ['pluto', 'neptune', 'uranus', 'saturn', 'jupiter', 'mars', 'venus', 'mercury', 'sun', 'moon']) {
      const v = body(id),
        q = onSky(v);
      if (!inView(q)) continue;
      const b = E.byId(id);
      if (id === 'moon') moonFace(d, v, q, sunAt);
      else {
        const r =
          id === 'sun' ? Math.max(9, 0.2666 * R * eye.s) : id === 'venus' || id === 'jupiter' ? 5 : id === 'pluto' ? 2 : 3.6;
        ball(q[0], q[1], r, b.c);
        hits.push([q[0], q[1], r + 6, id, true]);
        label(b.n, q[0] + r + 6, q[1] + 4, S.sel === id ? '#e3d0ff' : b.c, { big: id !== 'pluto', must: id !== 'pluto' });
      }
    }
    for (const n of names) label(...n);
    // a spacecraft, an asteroid, a moon or a deep-sky object that is not drawn otherwise
    if (S.sel && !hits.some(q => q[3] === S.sel)) {
      const v = body(S.sel);
      if (v) spot(S.sel, v);
    }
    ground();
    for (const [t, z] of [
      ['N', 0],
      ['NE', 45],
      ['E', 90],
      ['SE', 135],
      ['S', 180],
      ['SW', 225],
      ['W', 270],
      ['NW', 315],
    ]) {
      const q = onSky(vec(-2, z));
      if (inView(q)) label(t, q[0], q[1] + 14, '#e3d0ff', { big: true, must: true, mid: true });
    }
  }
  /** The Moon with its lit part turned towards the Sun, along the shortest way across the sky. */
  function moonFace(d, v, q, sun) {
    const r = Math.max(8, 0.26 * R * eye.s),
      lit = E.moonPhase(d).lit,
      along = v[0] * sun[0] + v[1] * sun[1] + v[2] * sun[2],
      next = onSky(v.map((x, i) => x + (sun[i] - x * along) * 0.01)) || [q[0] + 1, q[1]],
      k = 1 - 2 * lit;
    disc(q[0], q[1], r, '#2b2d30');
    g.save();
    g.translate(q[0], q[1]);
    g.rotate(Math.atan2(next[1] - q[1], next[0] - q[0]));
    g.fillStyle = '#f2efe4';
    g.beginPath();
    g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    g.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
    g.fill();
    g.restore();
    hits.push([q[0], q[1], r + 4, 'moon', true]);
    label('Moon', q[0] + r + 6, q[1] + 4, S.sel === 'moon' ? '#e3d0ff' : '#fff', { big: true, must: true });
  }
  /** The horizon is a circle in this picture. The ground lies outside it, or inside when looking down. */
  function ground() {
    const a = S.alt * R;
    g.fillStyle = '#070a10e6';
    g.strokeStyle = '#c99bff99';
    g.lineWidth = 1.5;
    if (Math.abs(S.alt) < 3) {
      // almost a straight line: the circle would be too large to draw
      const edge = Array.from({ length: 51 }, (_, i) => onSky(vec(0, S.az - 100 + i * 4))).filter(Boolean);
      g.beginPath();
      edge.forEach(q => g.lineTo(...q));
      g.stroke();
      g.lineTo(edge.at(-1)[0] + W, H * 3);
      g.lineTo(edge[0][0] - W, H * 3);
      g.fill();
      return;
    }
    const low = 2 * eye.s * Math.tan(a / 2),
      high = 2 * eye.s * Math.tan((Math.PI - a) / 2),
      y = H / 2 - (high - low) / 2,
      r = Math.abs(high + low) / 2;
    g.beginPath();
    if (S.alt > 0) g.rect(0, 0, W, H);
    g.arc(W / 2, y, r, 0, 2 * Math.PI);
    g.fill('evenodd');
    g.beginPath();
    g.arc(W / 2, y, r, 0, 2 * Math.PI);
    g.stroke();
  }

  /* ---- time and frames ---- */
  let raf = 0,
    last = performance.now(),
    drawnAt = 0,
    onScreen = true;
  /** Moves the clock on by the time that has passed since the last call. */
  function tick() {
    const now = performance.now(),
      dt = Math.min(1000, now - last);
    last = now;
    if (!S.play) return;
    if (S.live) S.t = Date.now();
    else S.t += dt * S.rate;
    if (S.t < FIRST || S.t > LAST) {
      S.t = clamp(S.t, FIRST, LAST);
      S.play = false;
      onend?.();
    }
  }
  const visible = () => onScreen && !document.hidden && cv.isConnected && S.mode !== 'deep' && S.mode !== 'universe' && W > 0;
  function frame() {
    raf = 0; // first, so that a mistake in one picture cannot stop the next
    if (!visible()) return;
    const now = performance.now();
    // at slow speeds nothing moves by a pixel in a tenth of a second
    const every = Math.abs(S.rate) <= 60 ? 100 : 0;
    if (S.play && !S.live) raf = requestAnimationFrame(frame);
    if (!dirty && now - drawnAt < every) return;
    dirty = false;
    drawnAt = now;
    tick();
    const d = E.days(S.t);
    hits = [];
    boxes = [];
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#08060d';
    g.fillRect(0, 0, W, H);
    S.mode === 'solar' ? drawSolar(d) : drawSky(d);
    marks();
    cv.dataset.frames = ++frames;
  }
  let dirty = true,
    frames = 0;
  const redraw = () => {
    dirty = true;
    raf ||= requestAnimationFrame(frame);
  };
  new IntersectionObserver(l => {
    onScreen = l.at(-1).isIntersecting;
    if (onScreen) redraw();
  }).observe(cv);
  document.addEventListener('visibilitychange', () => !document.hidden && redraw());
  new ResizeObserver(() => {
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    W = r.width;
    H = r.height;
    dpr = clamp(devicePixelRatio || 1, 1, 3);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    redraw();
  }).observe(cv);

  /* ---- pointer and keys ---- */
  const turn = (dx, dy) => {
    if (S.mode === 'solar') {
      S.yaw += dx * 0.006;
      S.pitch = clamp(S.pitch + dy * 0.006, 0.02, Math.PI / 2);
    } else {
      S.az = (S.az - ((dx * S.fov) / W) * 1.3 + 360) % 360;
      S.alt = clamp(S.alt + ((dy * S.fov) / W) * 1.3, -10, 89);
    }
    redraw();
  };
  /** Closer (f above 1) or further. What is under the point at stays there. */
  function zoom(f, at) {
    if (S.mode === 'solar') {
      const z = clamp(S.zoom * f, 0.4, S.easy ? 60 : 5e6),
        k = z / S.zoom;
      if (at) S.pan = S.pan.map((p, i) => p * k + (at[i] - [W, H][i] / 2) * (1 - k));
      else S.pan = S.pan.map(p => p * k);
      S.zoom = z;
    } else {
      const was = at && eye && under(...at);
      S.fov = clamp(S.fov / f, 2, 150);
      if (was && S.alt < 70) {
        aimEye();
        const is = under(...at);
        S.az = (S.az + ((was[1] - is[1] + 540) % 360) - 180 + 360) % 360;
        S.alt = clamp(S.alt + was[0] - is[0], -10, 89);
      }
    }
    redraw();
  }
  const spotOf = e => {
      const r = cv.getBoundingClientRect();
      return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
    },
    hitAt = ([x, y], slack) =>
      hits
        .map(q => [Math.hypot(q[0] - x, q[1] - y) - q[2], q[3]])
        .filter(q => q[0] < slack)
        .sort((a, b) => a[0] - b[0])[0]?.[1] || null;
  const fingers = new Map();
  let moved = 0;
  cv.onpointerdown = e => {
    cv.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, spotOf(e));
    if (fingers.size === 1) moved = 0;
  };
  cv.onpointermove = e => {
    const now = spotOf(e),
      was = fingers.get(e.pointerId);
    if (!was) {
      if (e.pointerType === 'touch') return;
      const id = hitAt(now, 3);
      if (id !== hover) {
        hover = id;
        cv.style.cursor = id ? 'pointer' : '';
        redraw();
      }
      return;
    }
    if (fingers.size > 1) {
      const other = [...fingers].find(([k]) => k !== e.pointerId)[1],
        middle = [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2];
      moved = 99;
      zoom(Math.hypot(now[0] - other[0], now[1] - other[1]) / (Math.hypot(was[0] - other[0], was[1] - other[1]) || 1), middle);
      if (S.mode === 'solar') S.pan = S.pan.map((p, i) => p + (now[i] - was[i]) / 2);
    } else {
      moved += Math.abs(now[0] - was[0]) + Math.abs(now[1] - was[1]);
      turn(now[0] - was[0], now[1] - was[1]);
    }
    fingers.set(e.pointerId, now);
  };
  cv.onpointerup = e => {
    if (fingers.delete(e.pointerId) && !fingers.size && moved < 6) onpick(hitAt(spotOf(e), e.pointerType === 'touch' ? 14 : 4));
  };
  cv.onpointercancel = e => fingers.delete(e.pointerId);
  cv.onpointerleave = () => {
    if (hover) redraw();
    hover = null;
  };
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      // some mice count in lines, others in pixels
      zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.03 : 0.0015)), spotOf(e));
    },
    { passive: false },
  );
  cv.onkeydown = e => {
    const move = { ArrowLeft: [17, 0], ArrowRight: [-17, 0], ArrowUp: [0, 17], ArrowDown: [0, -17] }[e.key];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') zoom(1.25);
    else if (e.key === '-') zoom(0.8);
    else if (e.key === 'Home') overview();
    else if (e.key === 'Escape' && S.sel) onpick(null);
    else if (move) turn(...(S.mode === 'solar' ? move : move.map(x => (x * W) / 390)));
    else return;
    e.preventDefault();
  };

  function overview() {
    if (S.mode === 'solar') Object.assign(S, { focus: 'sun', zoom: 1, pan: [0, 0], pitch: 0.62 });
    else Object.assign(S, { az: 180, alt: 28, fov: 95 });
    redraw();
  }
  /** Turns the picture to something. Gives the height above the horizon in the night sky. */
  function aim(id) {
    const d = E.days(S.t);
    if (S.mode === 'solar') {
      const o = find(id),
        r = o.x.r || (o.type === 'sat' && o.x[2]);
      S.focus = id;
      S.pan = [0, 0];
      if (o.type === 'sun') S.zoom = 1;
      else if (S.easy) S.zoom = 7;
      else if (!r) S.zoom = 40;
      else {
        // wide enough for the main moons
        const list = id === 'earth' ? [384400] : E.MOONS.filter(m => m[1] === id).map(m => m[3]),
          wide = Math.max(r * 8, ...list.filter(x => x < r * 40));
        S.zoom = clamp((0.4 / 0.43) * 31 * (E.AU / wide), 1, 5e6);
      }
      redraw();
      return 90;
    }
    const s = seen(id, d),
      [h, z] = E.sky(d, S.place).look(s.v, s.far);
    S.az = z;
    S.alt = clamp(h, 5, 88);
    S.fov = 55;
    redraw();
    return h;
  }
  return { cv, redraw, tick, zoom, aim, overview };
}
