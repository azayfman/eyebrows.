// The picture: the solar system from outside, or the night sky from a place. Draws only when something changed and can be seen.
import { brightComets, shortName, seen, where, find, D } from './objects.js';
import { cometWay, lapOf } from './comets.js';
import { after, how, round } from './craft.js';
import * as E from './ephem.js';
import { milkyWay, moonPicture } from './night.js';

const R = E.RAD,
  HOT = '#c99bff',
  clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  // the calendar that the positions were checked for
  FIRST = Date.UTC(1000, 0, 2),
  LAST = Date.UTC(3000, 11, 30);
export const RANGE = [FIRST, LAST];

/**
 * S is the shared state (see astro.js). onpick(id or null) is called for a click, onend when time runs into the end of the calendar.
 * Returns { cv, redraw, tick, zoom, aim, overview, above }.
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
    tags = [], // names that wait for a place
    boxes = [], // what a name must not cover: other names, planets, the Sun
    dots = [], // and what it should not cover if there is room: the marks of spacecraft
    names = [], // the names that stand: [left, top, right, bottom, id, text]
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
  /**
   * A name for something at x, y with the radius r. All names are written together at the end (write), the most important first,
   * so that none covers another. rank: who comes first. must: it moves aside with a thin line rather than being left out.
   * mid: written in the middle of the point, and only there.
   */
  const label = (t, x, y, c = '#d5cee2', { id, r = 0, rank = 0, big, must, mid } = {}) =>
    tags.push({ t, x, y, c, id, r, rank, big, must, mid });
  const solid = (x, y, r) => boxes.push([x - r, y - r, x + r, y + r]);
  /** Places around a point: to the right first, then around it, then further and further out. */
  const SIDES = [
      [1, 0],
      [-1, 0],
      [0.8, -0.8],
      [0.8, 0.8],
      [-0.8, -0.8],
      [-0.8, 0.8],
      [0, -1],
      [0, 1],
    ],
    FAR = [6, 16, 28, 42, 58, 76, 96, 120, 150, 190],
    stood = new Map(); // id -> where its name stood last, so that names do not jump about while time runs
  function write() {
    g.textBaseline = 'alphabetic';
    for (const n of tags.sort((a, b) => b.rank - a.rank)) {
      g.font = (n.big ? '600 14px' : '12px') + ' Plex, sans-serif';
      const w = g.measureText(n.t).width,
        h = n.big ? 16 : 14,
        /** The box in one of the places. */
        spot = k => {
          if (n.mid) return [n.x - w / 2, n.y - 11, n.x + w / 2, n.y + 3];
          const [a, b] = SIDES[k % 8],
            far = n.r + FAR[k >> 3],
            x = n.x + a * far - (a > 0 ? 0 : a < 0 ? w : w / 2),
            y = n.y + b * (far + (a ? 0 : 3)) - (b < 0 && !a ? h : b > 0 && !a ? 0 : h / 2);
          return [x, y, x + w, y + h];
        },
        inside = q => q[0] > 2 && q[2] < W - 2 && q[1] > 2 && q[3] < H - 2,
        clear = (q, list) => !list.some(b => q[0] < b[2] + 2 && q[2] > b[0] - 2 && q[1] < b[3] + 1 && q[3] > b[1] - 1),
        free = q => (n.mid || inside(q)) && clear(q, boxes),
        last = stood.get(n.id || n.t),
        most = n.mid ? 1 : n.must ? 80 : 8;
      let k = last < most && free(spot(last)) && clear(spot(last), dots) ? last : -1;
      for (let i = 0; k < 0 && i < Math.min(16, most); i++) if (free(spot(i)) && clear(spot(i), dots)) k = i;
      for (let i = 0; k < 0 && i < most; i++) if (free(spot(i))) k = i;
      // in the middle of nowhere it may stand at the edge or cover something, but only what has to be named
      if (k < 0) {
        if (!n.must) continue;
        k = 0;
      }
      stood.set(n.id || n.t, k);
      const q = spot(k);
      boxes.push(q);
      names.push([...q, n.id, n.t]);
      if (k > 7) {
        // from the edge of the body to the nearest point of the name
        const x = clamp(n.x, q[0] - 2, q[2] + 2),
          y = clamp(n.y, q[1] + 2, q[3] - 2),
          l = Math.hypot(x - n.x, y - n.y) || 1;
        g.beginPath();
        g.moveTo(n.x + ((x - n.x) / l) * (n.r + 1), n.y + ((y - n.y) / l) * (n.r + 1));
        g.lineTo(x, y);
        g.strokeStyle = n.c;
        g.globalAlpha = 0.55;
        g.lineWidth = 1;
        g.stroke();
        g.globalAlpha = 1;
      }
      g.textAlign = 'left';
      g.fillStyle = n.c;
      g.shadowColor = '#000';
      g.shadowBlur = 4;
      g.fillText(n.t, q[0], q[3] - (n.big ? 3.5 : 3));
      g.shadowBlur = 0;
    }
    tags = [];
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
      if (!q[4])
        label(shortName(id), q[0], q[1], c === HOT ? '#e3d0ff' : '#fff', { id, r: q[5] || q[2] + 2, rank: 9, must: true });
    }
  }

  /* ---- solar system ---- */
  /**
   * "Easy to see" pulls the far planets in and spreads the near ones, so that all of them stand at about the same distance from
   * each other. The first part keeps what almost touches the Sun outside its disc.
   */
  const easy = m => 0.3 * (1 - Math.exp(-m / 0.01)) + Math.log(1 + m / 0.25),
    put3 = v => {
      const m = S.easy ? Math.hypot(...v) : 0;
      return m ? v.map(x => (x / m) * easy(m)) : v;
    };
  let cam = [0, 0, 0],
    turnTo; // the picture's own axes: right, up and into the screen
  const reach = () => (S.easy ? easy(S.show.pluto ? 40 : 31) : 31),
    unit = () => ((Math.min(W, H) * 0.43) / reach()) * S.zoom;
  /** The zoom at which all of it fits: seen from the side the orbits are flat, so a wide picture has room for more. */
  const fit = () => clamp(Math.min(W * 0.47, (H * 0.43) / (Math.sin(S.pitch) + 0.08)) / (Math.min(W, H) * 0.43), 1, 2.2);
  let fitted = 1; // the zoom that fit() gave last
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
  /** The line behind a craft on the day d, as points in space. null lifts the pen. */
  function wake(c, d, now) {
    const r = round(c, d);
    if (c.by) {
      // a flight near the Earth is drawn around the Earth of this day. "Easy to see" has no room for it
      const e = E.earthAt(d);
      return r && !S.easy ? [...c.p.map(p => p[0]).filter(t => t < d), d].map(t => r.at(t).map((x, i) => x + e[i])) : [];
    }
    const more = after(c, d),
      end = c.p.at(-1)[0],
      out = trail(c)
        .filter(p => p[0] < d)
        .map(p => p[1]);
    if (more.length) out.push(...(more[0] > end + 1 ? [null] : []), ...more.map(t => where(c.id, t)), now);
    else if (d <= end) out.push(now);
    // one lap around the planet or the Moon
    if (r && !S.easy) {
      const at = r.at(d);
      out.push(
        null,
        ...Array.from({ length: 181 }, (_, i) => r.at(d - (r.days * (180 - i)) / 180).map((x, k) => now[k] + x - at[k])),
      );
    }
    return out;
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
    if (S.show.comets)
      for (const [c] of brightComets(d)) {
        const q = project(put3(where(c.id, d)));
        if (c.id === S.sel || q[0] < 0 || q[0] > W || q[1] < 0 || q[1] > H) continue;
        const [x0, y0] = project([0, 0, 0]),
          far = Math.hypot(q[0] - x0, q[1] - y0) || 1;
        coma(q[0], q[1], (q[0] - x0) / far, (q[1] - y0) / far, 3.4, 16);
        hits.push([q[0], q[1], 7, c.id]);
        dots.push([q[0] - 4, q[1] - 4, q[0] + 4, q[1] + 4]);
        if (S.show.names && (W > 520 || S.zoom > 2)) label(shortName(c.id), q[0], q[1], '#bfe6ff', { id: c.id, r: 4, rank: 1.5 });
      }
    const pick = find(S.sel);
    if (pick?.type === 'rock' || pick?.type === 'comet') {
      const o = pick.x,
        rock = pick.type === 'rock',
        years = rock ? o[2] ** 1.5 : Math.min(8, lapOf(o, d) / 365.25),
        now = where(S.sel, d);
      orbit(
        lap(S.sel, d, years, d => (rock ? walk(o[12], d - years * 182.6, d + years * 182.6) : cometWay(o, d))),
        d,
        now,
        HOT,
        1.6,
      );
      const q = project(put3(now));
      ball(q[0], q[1], 4, HOT);
      hits = hits.filter(h => h[3] !== S.sel);
      hits.push([q[0], q[1], 6, S.sel]);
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
      solid(sx, sy, r);
      if (S.show.names) label('Sun', sx, sy, '#ffe7a6', { id: 'sun', r, rank: 5, must: true });
    }
    const drawn = [];
    for (const { p, q } of planets
      .map(p => ({ p, v: put3(E.helio(p, d)) }))
      .map(o => ({ ...o, q: project(o.v) }))
      .sort((a, b) => b.q[2] - a.q[2])) {
      const [x, y] = q,
        r = size(p),
        far = Math.hypot(sx - x, sy - y) || 1,
        sun = [(sx - x) / far, (sy - y) / far];
      if (x < -300 - r || x > W + 300 + r || y < -300 - r || y > H + 300 + r) continue;
      drawn.push([x, y, r, p.id]);
      const ring = p.ring && r > 3;
      solid(x, y, ring ? r * 1.8 : r);
      if (ring) rings(x, y, r, false);
      ball(x, y, r, p.c, sun);
      if (ring) rings(x, y, r, true);
      hits.push([x, y, r + 5, p.id, S.show.names, ring && r * 2.5]);
      if (S.show.names)
        label(p.n, x, y, S.sel === p.id ? '#e3d0ff' : '#f1eef6', {
          id: p.id,
          r: ring ? r * 1.8 : r,
          rank: S.sel === p.id ? 8 : p.dwarf ? 5 : 6,
          big: W > 520,
          // a planet beyond the edge of the picture does not send its name in
          must: x > -r && x < W + r && y > -r && y < H + r,
        });
      if (S.show.moons) moons(p, d, x, y, r, sun, drawn);
    }
    for (const [i, c] of D.craft.entries()) {
      const on = S.sel === c.id;
      if (!on && !(S.show.craft && inPicture(c, d))) continue;
      const now = where(c.id, d);
      if (!now) continue;
      if (S.show.paths || on)
        stroke(
          wake(c, d, now).map(p => p && project(put3(p))),
          on ? HOT : '#57e0a566',
          1.3,
        );
      let [x, y] = project(put3(now));
      // a craft at a planet or at the Moon stands beside it, not behind it
      const by =
        (S.easy && host(c, d) === 'moon' && drawn.find(b => b[3] === 'moon')) ||
        drawn.find(b => Math.hypot(b[0] - x, b[1] - y) < b[2] + 4);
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
      dots.push([x - 4, y - 4, x + 4, y + 4]);
      // on a narrow screen the planets need the room for names
      if (S.show.names && (on || W > 520 || S.zoom > 2))
        label(c.n, x, y, on ? '#e3d0ff' : '#8fe8c4', { id: c.id, r: 4, rank: on ? 8 : 1, must: on });
    }
  }
  /** A comet: a small cloud with a tail towards (u, v). */
  function coma(x, y, u, v, r, long) {
    const gr = g.createLinearGradient(x, y, x + u * long, y + v * long);
    gr.addColorStop(0, '#bfe6ffcc');
    gr.addColorStop(1, '#bfe6ff00');
    g.beginPath();
    g.moveTo(x - v * r * 0.8, y + u * r * 0.8);
    g.lineTo(x + u * long - v * r * 1.6, y + v * long + u * r * 1.6);
    g.lineTo(x + u * long + v * r * 1.6, y + v * long - u * r * 1.6);
    g.lineTo(x + v * r * 0.8, y - u * r * 0.8);
    g.closePath();
    g.fillStyle = gr;
    g.fill();
    const cloud = g.createRadialGradient(x, y, 0, x, y, r * 1.7);
    cloud.addColorStop(0, '#f2fbff');
    cloud.addColorStop(0.45, '#bfe6ffcc');
    cloud.addColorStop(1, '#bfe6ff00');
    disc(x, y, r * 1.7, cloud);
  }
  /** The planet or the Moon that a craft has arrived at, or ''. */
  const host = (c, d) => (['orbit', 'there'].includes(how(c, d)) && E.byId(c.then) ? c.then : '');
  /** Finished missions, and the many craft around Mars and the Moon, only show when one asks for them or looks at that planet. */
  function inPicture(c, d) {
    if (S.focus === c.id) return true;
    const h = host(c, d);
    if (h) return S.focus === h || (h === 'moon' && S.focus === 'earth');
    return !c.done;
  }
  function moons(p, d, x, y, r, sun, drawn) {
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
      const size = S.easy ? 2.4 + m[2] / 1500 : Math.max(1.4, (m[2] / E.AU) * unit());
      ball(X, Y, size, '#d2d5d8', sun);
      if (m[0] === 'moon') drawn.push([X, Y, size, 'moon']);
      const named = S.show.names && close;
      hits.push([X, Y, 7, m[0], named && S.sel === m[0]]);
      if (named)
        label(m[0] === 'moon' ? 'Moon' : m[0], X, Y, S.sel === m[0] ? '#e3d0ff' : '#c4bcd1', {
          id: m[0],
          r: size + 1,
          rank: S.sel === m[0] ? 8 : 3,
          must: S.sel === m[0],
        });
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
    // it comes out when the Sun is about 9 degrees down, and is all there from 14
    if (S.sky.way) milkyWay(g, W, H, eye, K.turn, clamp(1 - glow * 4, 0, 1), redraw);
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
      grow = S.fov < 50 ? 1.35 : 1;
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
      if (named)
        label(s[4], q[0], q[1], '#d9dde0', {
          id: 'star:' + s[6],
          r: 2,
          rank: S.sel === 'star:' + s[6] ? 8 : 3 - s[2] / 10,
          must: S.sel === 'star:' + s[6],
        });
    }
    g.globalAlpha = 1;
    if (S.sky.names)
      for (const [i, n] of D.sky.names.entries()) {
        if (n[4] > (S.fov < 60 ? 3 : 2)) continue;
        const v = star(D.sky.nameDirs[i]),
          q = onSky(v);
        if (inView(q) && v[2] > 0) label((n[5] || n[1]).toUpperCase(), q[0], q[1], '#b3a0d6', { mid: true, rank: 1 });
      }
    const spot = (id, v, name, faint) => {
      const q = onSky(v);
      if (!inView(q)) return;
      const a = faint ? 2.5 : 4;
      g.strokeStyle = faint ? '#57e0a577' : '#57e0a5bb';
      g.lineWidth = 1.2;
      g.strokeRect(q[0] - a, q[1] - a, 2 * a, 2 * a);
      hits.push([q[0], q[1], 9, id, !!name]);
      if (name) label(name, q[0], q[1], '#8fe8c4', { id, r: 4, rank: 2 - (faint ? 1 : 0) });
    };
    if (S.sky.deep)
      for (const m of D.sky.messier) {
        const v = star(E.dir(m[6], m[7]));
        // in the wide view only those that one can find without a telescope have room for a name
        const easy = m[4] < 4.8 && m[2],
          near = S.fov < 45;
        if (v[2] > 0 || S.sel === m[0]) spot(m[0], v, near ? m[2] || m[0] : S.sky.names && easy, !near && !easy);
      }
    for (const id of ['pluto', 'neptune', 'uranus', 'saturn', 'jupiter', 'mars', 'venus', 'mercury', 'sun', 'moon']) {
      const v = body(id),
        q = onSky(v);
      if (!inView(q)) continue;
      const b = E.byId(id);
      if (id === 'moon') moonFace(d, v, q, sunAt, K, glow);
      else {
        // a planet is drawn like a star of the same brightness, so Venus is large and Mars changes from year to year
        const mag = id === 'sun' ? 0 : E.bright(id, d),
          r = id === 'sun' ? Math.max(9, 0.2666 * R * eye.s) : clamp((6.3 - mag) * 0.55 * grow, 1.4, 9);
        if (id !== 'sun' && mag < 1.5) {
          const light = g.createRadialGradient(q[0], q[1], r * 0.8, q[0], q[1], r * 3);
          light.addColorStop(0, b.c + '66');
          light.addColorStop(1, b.c + '00');
          disc(q[0], q[1], r * 3, light);
        }
        ball(q[0], q[1], r, b.c);
        hits.push([q[0], q[1], r + 6, id, true]);
        solid(q[0], q[1], r);
        label(b.n, q[0], q[1], S.sel === id ? '#e3d0ff' : b.c, {
          id,
          r,
          rank: S.sel === id ? 8 : 6,
          big: id !== 'pluto',
          must: id !== 'pluto' && q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < H,
        });
      }
    }
    if (S.sky.comets)
      for (const [c, m] of brightComets(d)) {
        const v = body(c.id),
          q = onSky(v);
        if (!inView(q)) continue;
        // the tail points away from the Sun, along the shortest way across the sky
        const [x, y] = away(v, q, sunAt),
          r = clamp(6 - m / 3, 2.6, 7);
        coma(q[0], q[1], x, y, r, r * 5);
        hits.push([q[0], q[1], 9, c.id, true]);
        label(shortName(c.id), q[0], q[1], S.sel === c.id ? '#e3d0ff' : '#bfe6ff', {
          id: c.id,
          r: r + 1,
          rank: S.sel === c.id ? 8 : 4,
          must: S.sel === c.id,
        });
      }
    if (S.sky.stations)
      for (const s of D.stations) {
        const p = D.passes.look(s, d, S.place, K),
          q = p && onSky(vec(p.high, p.to)),
          on = S.sel === s.id;
        if (!inView(q) || (p.high < 0 && !on)) continue;
        // bright while the Sun shines on it, a ring while it is in the shadow of the Earth
        const r = clamp(4.5 - p.mag * 0.7, 2.5, 7);
        if (p.lit) {
          const light = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], r * 2);
          light.addColorStop(0, '#fff');
          light.addColorStop(0.4, '#ffe9b8');
          light.addColorStop(1, '#ffe9b800');
          disc(q[0], q[1], r * 2, light);
        } else {
          g.beginPath();
          g.arc(q[0], q[1], 4, 0, 7);
          g.strokeStyle = '#ffe9b8aa';
          g.lineWidth = 1.2;
          g.stroke();
        }
        hits.push([q[0], q[1], 12, s.id, true]);
        label(p.lit ? s.short : `${s.short}, in the shadow`, q[0], q[1], on ? '#e3d0ff' : '#ffe9b8', {
          id: s.id,
          r: on ? 13 : p.lit ? 1.6 * r : 6,
          rank: on ? 8 : 5,
          must: true,
        });
      }
    // a spacecraft, an asteroid, a moon or a deep-sky object that is not drawn otherwise
    if (S.sel && !hits.some(q => q[3] === S.sel)) {
      const v = body(S.sel);
      if (v) spot(S.sel, v);
    }
    // the ground covers what is below the horizon, with its name
    write();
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
      if (inView(q)) label(t, q[0], q[1] + 14, '#e3d0ff', { big: true, must: true, mid: true, rank: 10 });
    }
  }
  /** The way away from the Sun in the picture, for something that stands at v and is drawn at q. */
  function away(v, q, sun) {
    const along = v[0] * sun[0] + v[1] * sun[1] + v[2] * sun[2],
      next = onSky(v.map((x, i) => x + (sun[i] - x * along) * 0.01)) || [q[0] + 1, q[1]],
      n = Math.hypot(next[0] - q[0], next[1] - q[1]) || 1;
    return [(q[0] - next[0]) / n, (q[1] - next[1]) / n];
  }
  /** The Moon as it stands in the sky, a little larger than it is while one sees much of the sky. */
  function moonFace(d, v, q, sun, K, glow) {
    const r = Math.max(11, 0.26 * R * eye.s),
      // what is right and up of it in the picture
      [o, x, y] = [q, [q[0] + 1, q[1]], [q[0], q[1] - 1]].map(p => vec(...under(...p))),
      px = Math.min(480, 2 * Math.round(r * dpr) + 2),
      R1 = (r * px) / (px - 2),
      pic =
        r < 4 * (W + H) &&
        moonPicture(
          d,
          px,
          K,
          x.map((c, i) => c - o[i]),
          y.map((c, i) => c - o[i]),
          glow,
          redraw,
        );
    if (pic) {
      g.imageSmoothingQuality = 'high';
      g.drawImage(pic, q[0] - R1, q[1] - R1, 2 * R1, 2 * R1);
    } else plainMoon(d, v, q, sun, r);
    hits.push([q[0], q[1], r + 4, 'moon', true]);
    solid(q[0], q[1], r);
    label('Moon', q[0], q[1], S.sel === 'moon' ? '#e3d0ff' : '#fff', { id: 'moon', r, rank: 7, big: true, must: true });
  }
  /** While there is no map: a disc with its lit part turned towards the Sun, along the shortest way across the sky. */
  function plainMoon(d, v, q, sun, r) {
    const lit = E.moonPhase(d).lit,
      back = away(v, q, sun),
      k = 1 - 2 * lit;
    disc(q[0], q[1], r, '#2b2d30');
    g.save();
    g.translate(q[0], q[1]);
    g.rotate(Math.atan2(-back[1], -back[0]));
    g.fillStyle = '#f2efe4';
    g.beginPath();
    g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    g.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
    g.fill();
    g.restore();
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
  const visible = () =>
    onScreen && !document.hidden && cv.isConnected && S.mode !== 'deep' && S.mode !== 'universe' && W > 0 && H > 0;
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
    dots = [];
    names = [];
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#08060d';
    g.fillRect(0, 0, W, H);
    S.mode === 'solar' ? drawSolar(d) : drawSky(d);
    marks();
    write();
    cv.names = names; // tests/astro.test.mjs looks at where they stand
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
    // also when a phone is turned. Without any height there is nothing to fit, and the zoom would be lost for good
    if (S.zoom === fitted && W > 0 && H > 0) S.zoom = fitted = fit();
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    redraw();
  }).observe(cv);

  /* ---- pointer and keys ---- */
  /** While all of it is in the picture, it stays so when one looks at it from higher up. */
  const tilt = to => {
      S.pitch = clamp(to, 0.02, Math.PI / 2);
      if (S.zoom === fitted) S.zoom = fitted = fit();
    },
    above = () => {
      tilt(Math.PI / 2);
      redraw();
    };
  const turn = (dx, dy) => {
    if (S.mode === 'solar') {
      S.yaw += dx * 0.006;
      tilt(S.pitch + dy * 0.006);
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
        .sort((a, b) => a[0] - b[0])[0]?.[1] ||
      // a name that had to move aside can be clicked too
      names.find(q => q[4] && x > q[0] - 2 && x < q[2] + 2 && y > q[1] - slack && y < q[3] + slack)?.[4] ||
      null;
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
    if (S.mode === 'solar') {
      Object.assign(S, { focus: 'sun', pan: [0, 0], pitch: 0.62 });
      S.zoom = fitted = fit();
    } else Object.assign(S, { az: 180, alt: 28, fov: 95 });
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
      if (o.type === 'sun') S.zoom = fitted = fit();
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
  return { cv, redraw, tick, zoom, aim, overview, above };
}
