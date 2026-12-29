import { h, set, panel, btn, tabs, facts, link, num, day, when, toast, spinner, table, debounce } from '../core/dom.js';
import { get as pref, put } from '../core/store.js';
import { get, snap } from '../core/net.js';
import { findPlaces } from '../core/geo.js';
import * as E from './ephem.js';

const R = E.RAD,
  KIND = {
    gc: 'Globular cluster',
    oc: 'Open cluster',
    pn: 'Planetary nebula',
    snr: 'Supernova remnant',
    en: 'Glowing gas cloud',
    bn: 'Bright nebula',
    sfr: 'Star-forming cloud',
    rn: 'Reflection nebula',
    s: 'Spiral galaxy',
    e: 'Elliptical galaxy',
    s0: 'Lens-shaped galaxy',
    i: 'Irregular galaxy',
    sd: 'Dwarf galaxy',
    pos: 'Star pattern',
  };
const EXTRA = [
  [
    'Milky Way centre',
    'Sagittarius A*',
    266.417,
    -29.008,
    1.2,
    'The black hole at the centre of our galaxy, hidden behind dust.',
  ],
  ['Large Magellanic Cloud', '', 80.894, -69.756, 7, 'A small galaxy beside our own.'],
  ['Small Magellanic Cloud', '', 13.187, -72.829, 4, 'A small galaxy beside our own.'],
  ['Centaurus A', 'NGC 5128', 201.365, -43.019, 0.5, 'A galaxy with a dark lane of dust across it.'],
  ['Carina Nebula', 'NGC 3372', 161.265, -59.866, 2, 'A cloud where very heavy stars are forming.'],
  ['Horsehead Nebula', 'Barnard 33', 85.246, -2.458, 0.4, 'A pillar of dark dust in Orion.'],
  ['Helix Nebula', 'NGC 7293', 337.411, -20.837, 0.5, 'The outer layers of a dying star.'],
  ['Omega Centauri', 'NGC 5139', 201.697, -47.48, 0.8, 'The largest star cluster around our galaxy.'],
  ['Rosette Nebula', 'NGC 2237', 97.98, 4.95, 2, 'Gas lit by the young stars in its middle.'],
  ['Veil Nebula', 'NGC 6960', 312.75, 30.72, 2.5, 'The remains of a star that exploded thousands of years ago.'],
  ['Sculptor Galaxy', 'NGC 253', 11.888, -25.288, 0.5, 'A dusty spiral galaxy seen almost from the side.'],
  ['Double Cluster', 'NGC 869 and 884', 34.75, 57.13, 1.4, 'Two young star clusters side by side.'],
  ['Needle Galaxy', 'NGC 4565', 189.087, 25.988, 0.35, 'A spiral galaxy seen exactly from the side.'],
  ['Antennae Galaxies', 'NGC 4038 and 4039', 180.47, -18.88, 0.25, 'Two galaxies colliding.'],
];
const cut = (ra, dec, fov, w = 640, hh = 480) =>
  `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=CDS%2FP%2FDSS2%2Fcolor&width=${w}&height=${hh}&fov=${fov}&projection=TAN&coordsys=icrs&ra=${((ra % 360) + 360) % 360}&dec=${dec}&format=jpg`;
const au = v =>
  v < 0.02
    ? num(Math.round((v * E.AU) / 1e3) * 1e3) + ' km'
    : `${v.toFixed(3)} AU (${num(Math.round((v * E.AU) / 1e6))} million km)`;

export async function astro() {
  const S = {
    mode: pref('astro.mode', 'solar'),
    t: Date.now(),
    live: true,
    rate: 1,
    play: true,
    sel: null,
    focus: 'sun',
    yaw: 0.6,
    pitch: 0.62,
    zoom: 1,
    easy: pref('astro.easy', true),
    show: {
      orbits: true,
      names: true,
      moons: true,
      pluto: true,
      craft: true,
      paths: false,
      rocks: false,
      ...pref('astro.show', {}),
    },
    tab: 'planets',
    az: 180,
    alt: 28,
    fov: 95,
    place: pref('home', { name: 'Greenwich', lat: 51.48, lon: 0 }),
    sky: { lines: true, names: true, deep: true, grid: false, ...pref('astro.sky', {}) },
  };
  const [craft, rocks, sky] = await Promise.all([
    snap('craft')
      .then(x => x.data)
      .catch(() => []),
    snap('asteroids')
      .then(x => x.data)
      .catch(() => ({ orbits: [], near: [] })),
    snap('sky').then(x => x.data),
  ]);
  const cv = h('canvas', { tabindex: 0, 'aria-label': 'Drag to turn, scroll to zoom, click to select' }),
    g = cv.getContext('2d'),
    clock = h('span', { class: 'mono' }),
    tools = h('div', { class: 'skytools' }),
    viewTabs = h('div', {
      class: 'row viewtabs',
      style: { position: 'absolute', left: '8px', top: '8px', right: '8px', zIndex: 2 },
    }),
    deep = h('div', { hidden: true, class: 'gall' });
  const box = h('div', { class: 'sky' }, cv, deep, viewTabs, tools),
    left = h('div', { class: 'col', style: { minHeight: 0 } }),
    selB = h('div'),
    dateB = h('div'),
    selP = panel('Selected', selB, { id: 'asel' }),
    dateP = panel('Dates', dateB, { id: 'adates' }),
    right = h('div', { class: 'col scrollcol' }, selP, dateP),
    el = h('div', { class: 'astro' }, left, box, right);

  /* positions: everything as { id, n, c, r (km), v (AU, ecliptic, Sun at the origin) } */
  const PL = E.PLANETS;
  let trails = new Map();
  function craftAt(c, d) {
    const p = c.p;
    if (d < p[0][0] || d > p.at(-1)[0]) return null;
    let a = 0,
      b = p.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      p[m][0] <= d ? (a = m) : (b = m);
    }
    const f = (d - p[a][0]) / (p[b][0] - p[a][0] || 1);
    return [1, 2, 3].map(k => p[a][k] + (p[b][k] - p[a][k]) * f);
  }
  function where(id, d) {
    if (id === 'sun') return [0, 0, 0];
    if (id === 'moon') {
      const e = E.earthAt(d),
        m = E.moonVec(d);
      return e.map((x, i) => x + m[i]);
    }
    const p = PL.find(x => x.id === id);
    if (p) return E.helio(p, d);
    const m = E.MOONS.find(x => x[0] === id);
    if (m) {
      const q = E.helio(
          PL.find(x => x.id === m[1]),
          d,
        ),
        s = E.satellite(m, d);
      return q.map((x, i) => x + s[i]);
    }
    const c = craft.find(x => x.id === id);
    if (c) return craftAt(c, d);
    const o = rocks.orbits.find(x => x[0] === id);
    return o ? E.asteroid(o, d) : null;
  }

  /* ---- solar system ---- */
  const squash = v => {
      const m = Math.hypot(...v);
      return m ? v.map(x => (x / m) * Math.pow(m, 0.42)) : v;
    },
    put3 = v => (S.easy ? squash(v) : v);
  let W = 0,
    H = 0,
    dpr = 1,
    hits = [],
    cam = [0, 0, 0];
  const unit = () => ((Math.min(W, H) * 0.43) / (S.easy ? Math.pow(S.show.pluto ? 40 : 31, 0.42) : 31)) * S.zoom;
  function project(v) {
    const [x, y, z] = [v[0] - cam[0], v[1] - cam[1], v[2] - cam[2]],
      cy = Math.cos(S.yaw),
      sy = Math.sin(S.yaw),
      a = x * cy - y * sy,
      b = x * sy + y * cy,
      u = unit();
    return [W / 2 + a * u, H / 2 - (b * Math.sin(S.pitch) + z * Math.cos(S.pitch)) * u, b];
  }
  function line(pts, color, w = 1, close) {
    g.beginPath();
    let up = true;
    for (const p of pts) {
      if (!p) {
        up = true;
        continue;
      }
      const q = project(p);
      up ? g.moveTo(q[0], q[1]) : g.lineTo(q[0], q[1]);
      up = false;
    }
    if (close) g.closePath();
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  }
  let boxes = [];
  const free = (t, x, y) => {
    const b = [x, y - 11, x + t.length * 6.4, y + 3];
    if (boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) return false;
    boxes.push(b);
    return true;
  };
  const label = (t, x, y, c = '#c9cfde', big, must = true) => {
    if (!free(t, x, y) && !must) return;
    g.font = (big ? '600 14px' : '12px') + ' Plex, sans-serif';
    g.fillStyle = c;
    g.shadowColor = '#000';
    g.shadowBlur = 4;
    g.fillText(t, x, y);
    g.shadowBlur = 0;
  };
  const size = b =>
    S.easy
      ? (b.id === 'sun' ? 15 : 3 + 9 * Math.pow(b.r / 69911, 0.38)) * Math.min(3.2, Math.max(1, Math.pow(S.zoom, 0.35)))
      : Math.max(b.id === 'sun' ? 3 : 1.8, (b.r / E.AU) * unit());
  const moonAt = (pv, m, d, R0) => {
    const s = E.satellite(m, d),
      k = Math.hypot(...s),
      c = project(pv);
    if (S.easy) {
      const list = E.MOONS.filter(x => x[1] === m[1]),
        rank = list.indexOf(m) + 1,
        f = (R0 + 7 + rank * 7 * Math.min(4, Math.sqrt(S.zoom))) / k,
        q = project(pv.map((x, i) => x + s[i])),
        o = project(pv),
        dx = q[0] - o[0],
        dy = q[1] - o[1],
        l = k * unit();
      return [c[0] + (dx / l) * f * k, c[1] + (dy / l) * f * k];
    }
    return project(pv.map((x, i) => x + s[i]));
  };
  function ball(x, y, r, c, sunDir) {
    if (r < 2.2) {
      g.beginPath();
      g.arc(x, y, Math.max(1.6, r), 0, 7);
      g.fillStyle = c;
      g.fill();
      return;
    }
    const lx = sunDir ? sunDir[0] : 0,
      ly = sunDir ? sunDir[1] : 0,
      gr = g.createRadialGradient(x + lx * r * 0.55, y + ly * r * 0.55, r * 0.05, x + lx * r * 0.3, y + ly * r * 0.3, r * 1.35);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.25, c);
    gr.addColorStop(1, sunDir ? '#0a0d18' : c);
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fillStyle = gr;
    g.fill();
  }
  function drawSolar(d) {
    hits = [];
    boxes = [];
    const pl = PL.filter(p => S.show.pluto || !p.dwarf);
    const f = where(S.focus, d);
    cam = f ? put3(f) : [0, 0, 0];
    for (const s of bg) {
      g.globalAlpha = s[2];
      g.fillStyle = '#fff';
      g.fillRect((s[0] * W + S.yaw * 40) % W, s[1] * H, s[3], s[3]);
    }
    g.globalAlpha = 1;
    if (S.show.orbits)
      for (const p of pl) {
        const y = Math.round(d / 3650);
        if (!trails.has(p.id + y)) trails.set(p.id + y, E.path(p, d));
        line(trails.get(p.id + y).map(put3), p.c + (S.sel === p.id ? 'ee' : '66'), S.sel === p.id ? 1.8 : 1);
      }
    if (S.show.rocks) {
      g.fillStyle = '#b8a58a';
      for (const o of rocks.orbits) {
        const v = E.asteroid(o, d),
          q = project(put3(v));
        if (q[0] < 0 || q[0] > W || q[1] < 0 || q[1] > H) continue;
        g.fillRect(q[0] - 1, q[1] - 1, 2.4, 2.4);
        hits.push([q[0], q[1], 5, o[0]]);
      }
    }
    const ro = rocks.orbits.find(o => o[0] === S.sel);
    if (ro) {
      line(E.ellipse(ro[2], ro[1], ro[3], ro[4], ro[5]).map(put3), '#ff8552', 1.6);
      const q = project(put3(E.asteroid(ro, d)));
      ball(q[0], q[1], 4, '#ff8552');
      label(ro[0].replace(/ \(.*/, ''), q[0] + 8, q[1] + 4, '#ffb08c');
    }
    const s0 = project([0, 0, 0]);
    {
      const r = size(E.SUN),
        gl = g.createRadialGradient(s0[0], s0[1], r * 0.5, s0[0], s0[1], r * 3.4);
      gl.addColorStop(0, '#ffd76bcc');
      gl.addColorStop(1, '#ffd76b00');
      g.fillStyle = gl;
      g.beginPath();
      g.arc(s0[0], s0[1], r * 3.4, 0, 7);
      g.fill();
      ball(s0[0], s0[1], r, '#ffd76b');
      hits.push([s0[0], s0[1], r + 4, 'sun']);
      if (S.show.names) label('Sun', s0[0] + r + 5, s0[1] + 4, '#ffe7a6');
    }
    for (const p of pl
      .map(p => ({ p, v: put3(E.helio(p, d)) }))
      .map(o => ({ ...o, q: project(o.v) }))
      .sort((a, b) => b.q[2] - a.q[2])) {
      const [x, y] = p.q,
        r = size(p.p),
        dl = Math.hypot(s0[0] - x, s0[1] - y) || 1,
        sd = [(s0[0] - x) / dl, (s0[1] - y) / dl];
      if (x < -300 || x > W + 300 || y < -300 || y > H + 300) continue;
      const ring = front => {
        if (!p.p.ring || r < 3) return;
        g.save();
        g.translate(x, y);
        g.rotate(-0.35);
        g.strokeStyle = '#d9c79acc';
        g.lineWidth = r * 0.55;
        g.beginPath();
        g.ellipse(0, 0, r * 1.8, r * 1.8 * 0.36, 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI);
        g.stroke();
        g.restore();
      };
      ring(false);
      ball(x, y, r, p.p.c, sd);
      ring(true);
      hits.push([x, y, r + 5, p.p.id]);
      if (S.sel === p.p.id) {
        g.strokeStyle = '#ff8552';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, y, r + 6, 0, 7);
        g.stroke();
      }
      if (S.show.names) label(p.p.n, x + r + 7, y + 4, '#e9e4d8', true, W > 520 || S.sel === p.p.id);
      if (S.show.moons) {
        const close = S.focus === p.p.id || S.zoom > 6 || E.MOONS.some(m => m[0] === S.focus && m[1] === p.p.id);
        if (p.p.id === 'earth') {
          const mv = E.moonVec(d),
            k = Math.hypot(...mv),
            pr = project(p.v.map((c, i) => c + mv[i])),
            o = project(p.v),
            l = k * unit(),
            rr = S.easy ? r + 11 * Math.min(4, Math.sqrt(S.zoom)) : l,
            X = x + ((pr[0] - o[0]) / l) * rr,
            Y = y + ((pr[1] - o[1]) / l) * rr;
          if (rr > r) {
            ball(X, Y, S.easy ? Math.max(2, r * 0.3) : Math.max(1.5, (1737 / E.AU) * unit()), '#d6d6d2', sd);
            hits.push([X, Y, 7, 'moon']);
            if (S.show.names && close) label('Moon', X + 7, Y + 4);
          }
        } else if (close)
          for (const m of E.MOONS.filter(m => m[1] === p.p.id)) {
            const q = moonAt(p.v, m, d, r);
            if (!S.easy && Math.hypot(q[0] - x, q[1] - y) < r) continue;
            ball(q[0], q[1], S.easy ? 2.4 + m[2] / 1500 : Math.max(1.4, (m[2] / E.AU) * unit()), '#cfd3dc', sd);
            hits.push([q[0], q[1], 7, m[0]]);
            if (S.show.names) label(m[0], q[0] + 6, q[1] + 4, S.sel === m[0] ? '#ffb08c' : '#a3abbf', false, S.sel === m[0]);
          }
      }
    }
    if (S.show.craft)
      for (const c of craft) {
        const v = craftAt(c, d);
        if (!v) continue;
        if (S.show.paths || S.sel === c.id)
          line(
            c.p.filter(p => p[0] <= d).map(p => put3(p.slice(1))),
            S.sel === c.id ? '#ff8552' : '#57e0a566',
            1.3,
          );
        const q = project(put3(v));
        g.save();
        g.translate(q[0], q[1]);
        g.rotate(Math.PI / 4);
        g.fillStyle = S.sel === c.id ? '#ff8552' : '#57e0a5';
        g.fillRect(-3.2, -3.2, 6.4, 6.4);
        g.restore();
        hits.push([q[0], q[1], 8, c.id]);
        if (S.show.names) label(c.n, q[0] + 7, q[1] - 5, S.sel === c.id ? '#ffb08c' : '#8fe8c4', false, S.sel === c.id);
      }
  }
  const bg = Array.from({ length: 260 }, (_, i) => {
    const r = k => (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
    return [Math.abs(r(1)), Math.abs(r(2)), 0.15 + Math.abs(r(3)) * 0.5, Math.abs(r(4)) > 0.85 ? 2 : 1];
  });

  /* ---- night sky ---- */
  const vec = (alt, az) => [Math.cos(alt * R) * Math.sin(az * R), Math.cos(alt * R) * Math.cos(az * R), Math.sin(alt * R)];
  let basis;
  function skyProj(alt, az) {
    const v = vec(alt, az),
      z = v[0] * basis.f[0] + v[1] * basis.f[1] + v[2] * basis.f[2];
    if (z < -0.35) return null;
    const k = (2 / (1 + z)) * basis.s;
    return [
      W / 2 + (v[0] * basis.r[0] + v[1] * basis.r[1]) * k,
      H / 2 - (v[0] * basis.u[0] + v[1] * basis.u[1] + v[2] * basis.u[2]) * k,
    ];
  }
  function drawSky(d) {
    hits = [];
    const { lat, lon } = S.place,
      lst = E.sidereal(d, lon),
      f = vec(S.alt, S.az);
    basis = {
      f,
      r: [Math.cos(S.az * R), -Math.sin(S.az * R), 0],
      u: [-Math.sin(S.alt * R) * Math.sin(S.az * R), -Math.sin(S.alt * R) * Math.cos(S.az * R), Math.cos(S.alt * R)],
      s: Math.min(W, H) / 4 / Math.tan((S.fov * R) / 4),
    };
    const P = (ra, dec) => {
        const [a, z] = E.altaz(ra, dec, lst, lat);
        return [skyProj(a, z), a];
      },
      on = q => q && q[0] > -60 && q[0] < W + 60 && q[1] > -60 && q[1] < H + 60,
      sunA = E.altaz(...E.radec(E.fromEarth('sun', d)), lst, lat)[0],
      glow = Math.max(0, Math.min(1, (sunA + 14) / 20));
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, `rgb(${5 + glow * 40},${7 + glow * 90},${15 + glow * 150})`);
    gr.addColorStop(1, `rgb(${10 + glow * 110},${14 + glow * 120},${28 + glow * 150})`);
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    if (S.sky.grid) {
      g.strokeStyle = '#6a7cab44';
      g.lineWidth = 1;
      for (let a = 0; a <= 80; a += 20) poly(Array.from({ length: 73 }, (_, i) => skyProj(a, i * 5)));
      for (let z = 0; z < 360; z += 30) poly(Array.from({ length: 19 }, (_, i) => skyProj(i * 5, z)));
    }
    if (S.sky.lines) {
      g.strokeStyle = '#7f95cf66';
      g.lineWidth = 1.1;
      for (const c of sky.lines) for (const s of c.g) poly(s.map(([ra, dec]) => P(ra, dec)[0]));
    }
    const lim = 6.6 - Math.max(0, (S.fov - 60) / 90) - glow * 5;
    for (const s of sky.stars) {
      if (s[2] > lim) continue;
      const [q, a] = P(s[0], s[1]);
      if (!on(q)) continue;
      const r = Math.max(0.6, (6.3 - s[2]) * 0.55) * (S.fov < 50 ? 1.35 : 1),
        b = s[3];
      g.globalAlpha = Math.min(1, 0.35 + (6.5 - s[2]) / 5);
      g.fillStyle = b < 0 ? '#b7ccff' : b < 0.4 ? '#eef3ff' : b < 0.9 ? '#fff4dc' : b < 1.4 ? '#ffdcae' : '#ffbf92';
      g.beginPath();
      g.arc(q[0], q[1], r, 0, 7);
      g.fill();
      if (s[4]) {
        hits.push([q[0], q[1], 9, 'star:' + s[4]]);
        if (S.sky.names && s[2] < (S.fov < 60 ? 4 : 1.7) && a > -2) {
          g.globalAlpha = 0.85;
          label(s[4], q[0] + 6, q[1] - 4, '#d5dbea');
        }
      }
    }
    g.globalAlpha = 1;
    if (S.sky.names) {
      g.textAlign = 'center';
      for (const n of sky.names) {
        if (n[4] > (S.fov < 60 ? 3 : 2)) continue;
        const [q, a] = P(n[2], n[3]);
        if (on(q) && a > 0) label(n[1].toUpperCase(), q[0], q[1], '#8296cc');
      }
      g.textAlign = 'left';
    }
    if (S.sky.deep)
      for (const m of sky.messier) {
        const [q, a] = P(m[6], m[7]);
        if (!on(q) || a < 0) continue;
        g.strokeStyle = '#57e0a5bb';
        g.lineWidth = 1.2;
        g.strokeRect(q[0] - 4, q[1] - 4, 8, 8);
        hits.push([q[0], q[1], 9, m[0]]);
        if (S.fov < 45) label(m[2] || m[0], q[0] + 7, q[1] + 3, '#8fe8c4');
      }
    for (const id of ['neptune', 'uranus', 'saturn', 'jupiter', 'mars', 'venus', 'mercury', 'sun', 'moon']) {
      let v = E.fromEarth(id, d);
      if (id === 'moon') {
        const o = [6371 / E.AU, 0, 0],
          [ra0] = [lst];
        const e = 23.43928 * R,
          x = o[0] * Math.cos(lat * R) * Math.cos(ra0 * R),
          y = o[0] * Math.cos(lat * R) * Math.sin(ra0 * R),
          z = o[0] * Math.sin(lat * R);
        v = [v[0] - x, v[1] - (y * Math.cos(e) + z * Math.sin(e)), v[2] - (-y * Math.sin(e) + z * Math.cos(e))];
      }
      const [q, a] = P(...E.radec(v));
      if (!on(q)) continue;
      const b = E.byId(id);
      if (id === 'moon') {
        const r = Math.max(8, 0.26 * R * basis.s * 1),
          ph = E.moonPhase(d);
        g.fillStyle = '#2a2f3d';
        g.beginPath();
        g.arc(q[0], q[1], r, 0, 7);
        g.fill();
        const sq = P(...E.radec(E.fromEarth('sun', d)))[0],
          an = sq ? Math.atan2(sq[1] - q[1], sq[0] - q[0]) : 0;
        g.save();
        g.translate(q[0], q[1]);
        g.rotate(an);
        g.fillStyle = '#f2efe4';
        g.beginPath();
        g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
        const k = 1 - 2 * ph.lit;
        g.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
        g.fill();
        g.restore();
        hits.push([q[0], q[1], r + 4, id]);
        label('Moon', q[0] + r + 5, q[1] + 4, '#fff', true);
      } else {
        ball(q[0], q[1], id === 'sun' ? 12 : id === 'venus' || id === 'jupiter' ? 5 : 3.6, b.c);
        hits.push([q[0], q[1], 11, id]);
        label(b.n, q[0] + 9, q[1] + 4, b.c, true);
      }
      if (S.sel === id) {
        g.strokeStyle = '#ff8552';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(q[0], q[1], 15, 0, 7);
        g.stroke();
      }
    }
    // the ground
    g.fillStyle = '#070a10e6';
    const edge = [];
    for (let z = S.az - 100; z <= S.az + 100; z += 4) {
      const q = skyProj(0, z);
      if (q) edge.push(q);
    }
    if (edge.length > 2 && S.alt < 75) {
      g.beginPath();
      edge.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)));
      g.lineTo(edge.at(-1)[0] + W, H * 3);
      g.lineTo(edge[0][0] - W, H * 3);
      g.closePath();
      g.fill();
      g.strokeStyle = '#ff855299';
      g.lineWidth = 1.5;
      poly(edge);
    }
    g.textAlign = 'center';
    [
      ['N', 0],
      ['NE', 45],
      ['E', 90],
      ['SE', 135],
      ['S', 180],
      ['SW', 225],
      ['W', 270],
      ['NW', 315],
    ].forEach(([t, z]) => {
      const q = skyProj(-2, z);
      if (on(q)) label(t, q[0], q[1] + 14, '#ffb08c', true);
    });
    g.textAlign = 'left';
    const t = S.sel && target(S.sel, d);
    if (t && !E.byId(S.sel)) {
      const [q] = P(...t);
      if (on(q)) {
        g.strokeStyle = '#ff8552';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(q[0], q[1], 13, 0, 7);
        g.stroke();
      }
    }
  }
  function poly(p) {
    g.beginPath();
    let up = true,
      last;
    for (const q of p) {
      if (!q || (last && Math.hypot(q[0] - last[0], q[1] - last[1]) > W)) {
        up = true;
        last = q;
        continue;
      }
      up ? g.moveTo(...q) : g.lineTo(...q);
      up = false;
      last = q;
    }
    g.stroke();
  }
  function target(id, d) {
    if (E.byId(id)) return E.radec(E.fromEarth(id, d));
    const m = sky.messier.find(x => x[0] === id);
    if (m) return [m[6], m[7]];
    if (id.startsWith?.('star:')) {
      const s = sky.stars.find(x => x[4] === id.slice(5));
      return s && [s[0], s[1]];
    }
    const x = EXTRA.find(x => x[0] === id);
    if (x) return [x[2], x[3]];
    const v = where(id, d);
    if (v) {
      const e = E.earthAt(d);
      return E.radec(v.map((c, i) => c - e[i]));
    }
  }

  /* ---- frame ---- */
  let lastT = performance.now(),
    dirty = true,
    lastC = 0;
  function frame(now) {
    if (el.isConnected) {
      const dt = Math.min(200, now - lastT);
      if (S.play && !drag) {
        if (S.live) S.t = Date.now();
        else S.t += dt * S.rate;
        dirty ||= Math.abs(S.rate) > 60 || now - lastC > 1000;
      }
      if (Math.abs(E.days(S.t)) > 54000) S.play = false;
      if (dirty && S.mode !== 'deep') {
        dirty = false;
        const d = E.days(S.t);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = '#05070d';
        g.fillRect(0, 0, W, H);
        S.mode === 'solar' ? drawSolar(d) : drawSky(d);
      }
      if (now - lastC > 250) {
        if (now - lastC > 1000 || !S.live) {
          clock.textContent = when(S.t);
          if (range && document.activeElement !== range) range.value = (S.t - Date.now()) / 864e5;
        }
        lastC = now;
      }
    }
    lastT = now;
    requestAnimationFrame(frame);
  }
  new ResizeObserver(() => {
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    W = r.width;
    H = r.height;
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = W * dpr;
    cv.height = H * dpr;
    dirty = true;
  }).observe(cv);
  const redraw = () => {
    dirty = true;
  };

  /* ---- pointer and keys ---- */
  let drag = null;
  const ptr = new Map();
  cv.onpointerdown = e => {
    cv.setPointerCapture(e.pointerId);
    ptr.set(e.pointerId, e);
    drag = { x: e.clientX, y: e.clientY, m: 0 };
  };
  cv.onpointermove = e => {
    if (!drag) return;
    const o = ptr.get(e.pointerId);
    if (ptr.size === 2) {
      const [a, b] = [...ptr.values()],
        was = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      ptr.set(e.pointerId, e);
      const [c, f] = [...ptr.values()];
      zoom(Math.hypot(c.clientX - f.clientX, c.clientY - f.clientY) / was);
      drag.m = 99;
      return;
    }
    const dx = e.clientX - o.clientX,
      dy = e.clientY - o.clientY;
    ptr.set(e.pointerId, e);
    drag.m += Math.abs(dx) + Math.abs(dy);
    if (S.mode === 'solar') {
      S.yaw += dx * 0.006;
      S.pitch = Math.max(0.02, Math.min(1.57, S.pitch + dy * 0.006));
    } else {
      S.az = (S.az - ((dx * S.fov) / W) * 1.3 + 360) % 360;
      S.alt = Math.max(-10, Math.min(89, S.alt + ((dy * S.fov) / W) * 1.3));
    }
    redraw();
  };
  cv.onpointerup = cv.onpointercancel = e => {
    ptr.delete(e.pointerId);
    if (drag && drag.m < 6) {
      const r = cv.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top,
        hit = hits
          .map(q => [Math.hypot(q[0] - x, q[1] - y) - q[2], q[3]])
          .filter(q => q[0] < 4)
          .sort((a, b) => a[0] - b[0])[0];
      if (hit) select(hit[1]);
    }
    if (!ptr.size) drag = null;
  };
  const zoom = f => {
    if (S.mode === 'solar') S.zoom = Math.max(0.4, Math.min(S.easy ? 60 : 2e5, S.zoom * f));
    else S.fov = Math.max(6, Math.min(150, S.fov / f));
    redraw();
  };
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );
  cv.onkeydown = e => {
    const k = e.key;
    if (k === '+' || k === '=') zoom(1.25);
    else if (k === '-') zoom(0.8);
    else if (k.startsWith('Arrow')) {
      const dx = k === 'ArrowLeft' ? 1 : k === 'ArrowRight' ? -1 : 0,
        dy = k === 'ArrowUp' ? 1 : k === 'ArrowDown' ? -1 : 0;
      if (S.mode === 'solar') {
        S.yaw += dx * 0.1;
        S.pitch = Math.max(0.02, Math.min(1.57, S.pitch + dy * 0.1));
      } else {
        S.az = (S.az - dx * 6 + 360) % 360;
        S.alt = Math.max(-10, Math.min(89, S.alt + dy * 6));
      }
    } else return;
    e.preventDefault();
    redraw();
  };

  /* ---- time controls ---- */
  const SP = [
    [1, 'Real time'],
    [60, '1 min a second'],
    [3600, '1 hour a second'],
    [86400, '1 day a second'],
    [604800, '1 week a second'],
    [2629800, '1 month a second'],
    [31557600, '1 year a second'],
  ];
  let range, playB, dt;
  const setT = t => {
    S.t = +t;
    S.live = false;
    redraw();
    if (S.sel) detail();
    dates();
  };
  function toolsBar() {
    if (S.mode === 'deep') {
      tools.hidden = true;
      return;
    }
    tools.hidden = false;
    playB = btn(
      S.play ? 'Pause' : 'Play',
      () => {
        S.play = !S.play;
        if (S.live) S.live = false;
        playB.textContent = S.play ? 'Pause' : 'Play';
      },
      'sm',
    );
    const sp = h(
        'select',
        {
          style: { width: 'auto' },
          'aria-label': 'Speed',
          onchange: () => {
            S.rate = Math.sign(S.rate) * sp.value;
            S.live = false;
            S.play = true;
            playB.textContent = 'Pause';
          },
        },
        SP.map(([v, n]) => h('option', { value: v, selected: Math.abs(S.rate) === v }, n)),
      ),
      back = btn(
        'Backwards',
        () => {
          S.rate = -S.rate;
          S.live = false;
          S.play = true;
          if (Math.abs(S.rate) === 1) {
            S.rate = Math.sign(S.rate) * 86400;
            sp.value = 86400;
          }
          back.setAttribute('aria-pressed', S.rate < 0);
          playB.textContent = 'Pause';
        },
        'sm',
        { 'aria-pressed': S.rate < 0 },
      );
    range = h('input', {
      type: 'range',
      min: -3653,
      max: 3653,
      step: 1,
      value: (S.t - Date.now()) / 864e5,
      'aria-label': 'Move up to ten years either way',
      style: { flex: '1 1 120px', minWidth: '90px' },
      oninput: () => setT(Date.now() + range.value * 864e5),
    });
    dt = h('input', { type: 'datetime-local', 'aria-label': 'Date and time', style: { width: 'auto' } });
    set(
      tools,
      back,
      playB,
      sp,
      h('span', { class: 'fine' }, '−10 y'),
      range,
      h('span', { class: 'fine' }, '+10 y'),
      dt,
      btn('Go', () => dt.value && setT(new Date(dt.value)), 'sm'),
      btn(
        'Now',
        () => {
          S.live = true;
          S.play = true;
          S.rate = 1;
          S.t = Date.now();
          toolsBar();
          redraw();
          dates();
          if (S.sel) detail();
        },
        'sm',
      ),
      clock,
    );
  }
  function viewBar() {
    const m = (id, n) => btn(n, () => mode(id), 'sm', { 'aria-pressed': S.mode === id });
    set(
      viewTabs,
      m('solar', 'Solar system'),
      m('sky', 'Night sky'),
      m('deep', 'Deep space'),
      h('span', { class: 'grow' }),
      S.mode === 'solar' &&
        btn(
          'Overview',
          () => {
            S.focus = 'sun';
            S.zoom = 1;
            S.pitch = 0.62;
            redraw();
          },
          'sm',
        ),
      S.mode === 'solar' &&
        btn(
          'From above',
          () => {
            S.pitch = 1.57;
            redraw();
          },
          'sm',
        ),
      S.mode !== 'deep' && btn('+', () => zoom(1.4), 'sm', { 'aria-label': 'Closer' }),
      S.mode !== 'deep' && btn('−', () => zoom(0.7), 'sm', { 'aria-label': 'Further' }),
      document.fullscreenEnabled &&
        btn('Full screen', () => (document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen?.()), 'sm'),
    );
  }
  function mode(m) {
    S.mode = m;
    put('astro.mode', m);
    deep.hidden = m !== 'deep';
    cv.hidden = m === 'deep';
    viewBar();
    toolsBar();
    sideBar();
    if (m === 'deep') gallery();
    redraw();
  }

  /* ---- left ---- */
  const saved = () => pref('astro.saved', []),
    nameOf = id =>
      E.byId(id)?.n ||
      craft.find(c => c.id === id)?.n ||
      sky.messier.find(m => m[0] === id)?.[2] ||
      String(id).replace(/^star:/, '');
  const chk = (o, k, n, key) => {
    const i = h('input', {
      type: 'checkbox',
      checked: o[k],
      onchange: () => {
        o[k] = i.checked;
        put(key, o);
        redraw();
      },
    });
    return h('label', { class: 'ck', style: { padding: '3px 0' } }, i, n);
  };
  function sideBar() {
    const q = h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search the list' }),
      list = h('ul', { class: 'list' }),
      item = (id, t, s) =>
        h(
          'li',
          h(
            'button',
            {
              class: 'item',
              onclick: () => {
                select(id);
                go(id);
              },
            },
            h('span', { class: 't' }, t),
            s && h('span', { class: 's' }, s),
          ),
        );
    const T =
      S.mode === 'solar'
        ? [
            ['planets', 'Planets'],
            ['missions', 'Missions'],
            ['rocks', 'Asteroids'],
            ['saved', 'Saved'],
          ]
        : [
            ['bodies', 'Planets'],
            ['stars', 'Stars'],
            ['deep', 'Deep sky'],
            ['saved', 'Saved'],
          ];
    if (S.mode === 'deep') T.splice(0, 2);
    if (!T.some(t => t[0] === S.tab)) S.tab = T[0][0];
    const fill = () => {
      const s = q.value.toLowerCase(),
        f = l => l.filter(x => !s || (x[1] + ' ' + (x[2] || '')).toLowerCase().includes(s));
      let l;
      if (S.tab === 'planets')
        l = [E.SUN, ...PL.slice(0, 3), E.LUNA, ...PL.slice(3)]
          .map(p => [p.id, p.n, p.dwarf ? 'Dwarf planet' : p.note])
          .concat(s ? E.MOONS.map(m => [m[0], m[0], 'Moon of ' + E.byId(m[1]).n]) : []);
      else if (S.tab === 'missions') l = craft.map(c => [c.id, c.n, c.who + '. ' + c.note]);
      else if (S.tab === 'rocks')
        l = rocks.orbits.map(o => [o[0], o[0], o[9] ? `${(+o[9]).toFixed(o[9] < 10 ? 2 : 0)} km across` : '']);
      else if (S.tab === 'bodies')
        l = [E.SUN, E.LUNA, ...PL.filter(p => p.id !== 'earth' && !p.dwarf)].map(p => {
          const [a] = E.altaz(...target(p.id, E.days(S.t)), E.sidereal(E.days(S.t), S.place.lon), S.place.lat);
          return [p.id, p.n, a > 0 ? `Up now, ${a.toFixed(0)}° high` : 'Below the horizon'];
        });
      else if (S.tab === 'stars')
        l = sky.stars
          .filter(x => x[4])
          .sort((a, b) => a[2] - b[2])
          .map(x => ['star:' + x[4], x[4], 'Magnitude ' + x[2]]);
      else if (S.tab === 'deep')
        l = [
          ...EXTRA.map(x => [x[0], x[0], x[5]]),
          ...sky.messier.map(m => [m[0], m[2] ? `${m[2]} (${m[0]})` : m[0], KIND[m[3]] || 'Deep sky object']),
        ];
      else l = saved().map(i => [i, nameOf(i)]);
      set(
        list,
        f(l)
          .slice(0, 340)
          .map(x => item(...x)),
        !l.length && h('li', { class: 'note' }, 'Select something and press Save to keep it here.'),
      );
    };
    q.oninput = fill;
    fill();
    const lp = panel(S.mode === 'solar' ? 'Solar system' : S.mode === 'sky' ? 'Night sky' : 'Deep space', [q, list], {
      hide: false,
    });
    lp.style.flex = '1 1 200px';
    lp.insertBefore(
      tabs(T, S.tab, id => {
        S.tab = id;
        if (id === 'rocks') {
          S.show.rocks = true;
          redraw();
        }
        fill();
      }),
      lp.body,
    );
    let opt;
    if (S.mode === 'solar') {
      const e = btn(
          'Easy to see',
          () => {
            S.easy = true;
            again();
          },
          'sm',
          { 'aria-pressed': S.easy },
        ),
        t = btn(
          'True scale',
          () => {
            S.easy = false;
            again();
          },
          'sm',
          { 'aria-pressed': !S.easy },
        ),
        again = () => {
          put('astro.easy', S.easy);
          S.zoom = 1;
          e.setAttribute('aria-pressed', S.easy);
          t.setAttribute('aria-pressed', !S.easy);
          redraw();
        };
      opt = panel(
        'Show',
        [
          h('div', { class: 'row' }, e, t),
          h(
            'p',
            { class: 'fine', style: { margin: '4px 0' } },
            'Easy to see pulls far planets in and draws bodies larger than they are.',
          ),
          [
            ['orbits', 'Orbits'],
            ['names', 'Names'],
            ['moons', 'Moons'],
            ['pluto', 'Pluto'],
            ['craft', 'Spacecraft'],
            ['paths', 'Where they have been'],
            ['rocks', 'Asteroids'],
          ].map(([k, n]) => chk(S.show, k, n, 'astro.show')),
        ],
        { id: 'ashow' },
      );
    } else if (S.mode === 'sky') {
      const p = h('input', { value: S.place.name, 'aria-label': 'Where you are' }),
        setP = x => {
          S.place = x;
          put('home', x);
          p.value = x.name;
          redraw();
          fill();
          if (S.sel) detail();
        };
      opt = panel(
        'Your sky',
        [
          h(
            'form',
            {
              class: 'row nowrap',
              onsubmit: async e => {
                e.preventDefault();
                const [r] = await findPlaces(p.value);
                r ? setP({ name: r.name, lat: r.lat, lon: r.lon }) : toast('Place not found');
              },
            },
            p,
            btn('Set', null, '', { type: 'submit' }),
          ),
          h(
            'div',
            { class: 'row', style: { margin: '7px 0' } },
            btn(
              'Use my location',
              () =>
                navigator.geolocation?.getCurrentPosition(
                  x => setP({ name: 'My location', lat: x.coords.latitude, lon: x.coords.longitude }),
                  () => toast('Location not available'),
                ),
              'sm',
            ),
          ),
          h('p', { class: 'fine' }, 'Your place stays in this browser.'),
          [
            ['lines', 'Constellation lines'],
            ['names', 'Names'],
            ['deep', 'Deep-sky objects'],
            ['grid', 'Height and direction grid'],
          ].map(([k, n]) => chk(S.sky, k, n, 'astro.sky')),
        ],
        { id: 'asky' },
      );
    }
    set(left, lp, opt);
  }
  function go(id) {
    if (S.mode === 'solar') {
      if (!where(id, E.days(S.t))) return;
      S.focus = id;
      const m = E.MOONS.find(x => x[0] === id),
        p = m ? E.byId(m[1]) : E.byId(id === 'moon' ? 'earth' : id);
      if (S.easy) S.zoom = id === 'sun' ? 1 : 7;
      else S.zoom = p ? Math.min(2e5, (60 * E.AU) / (p.r * 60) / 10) : 40;
    } else if (S.mode === 'sky') {
      const t = target(id, E.days(S.t));
      if (!t) return;
      const [a, z] = E.altaz(...t, E.sidereal(E.days(S.t), S.place.lon), S.place.lat);
      if (a < 0) toast(nameOf(id) + ' is below the horizon at this time');
      S.az = z;
      S.alt = Math.max(5, Math.min(88, a));
      S.fov = 55;
    }
    redraw();
  }

  /* ---- right ---- */
  let sub = 'facts';
  function select(id) {
    S.sel = id;
    sub = 'facts';
    detail();
    selP.show();
    redraw();
  }
  function detail() {
    const id = S.sel,
      d = E.days(S.t);
    if (!id) return set(selB, h('p', { class: 'note' }, 'Click a planet, a spacecraft or a star, or pick one from the list.'));
    const b = E.byId(id),
      m = E.MOONS.find(x => x[0] === id),
      c = craft.find(x => x.id === id),
      o = rocks.orbits.find(x => x[0] === id),
      ms = sky.messier.find(x => x[0] === id),
      st = id.startsWith('star:') && sky.stars.find(x => x[4] === id.slice(5)),
      ex = EXTRA.find(x => x[0] === id),
      f = [],
      v = where(id, d),
      e = E.earthAt(d);
    let note = b?.note || c?.note || ex?.[5];
    if (b)
      f.push(
        ['Radius', num(Math.round(b.r)) + ' km'],
        ['Mass', b.mass],
        ['Temperature', b.temp],
        b.day && [
          'Turns once in',
          Math.abs(b.day) < 3 ? (Math.abs(b.day) * 24).toFixed(1) + ' hours' : Math.abs(b.day).toFixed(1) + ' days',
        ],
        b.y && ['Year', b.y < 800 ? b.y.toFixed(0) + ' days' : (b.y / 365.25).toFixed(1) + ' years'],
        b.moons != null && ['Known moons', b.moons],
      );
    if (id === 'moon') {
      const p = E.moonPhase(d);
      f.unshift(['Phase', `${p.name}, ${(p.lit * 100).toFixed(0)}% lit`]);
    }
    if (m) {
      note = 'Moon of ' + E.byId(m[1]).n;
      f.push(
        ['Radius', num(m[2]) + ' km'],
        ['Distance from ' + E.byId(m[1]).n, num(m[3]) + ' km'],
        ['Goes round in', m[4].toFixed(2) + ' days'],
        ['Position', 'Approximate, circular orbit'],
      );
    }
    if (c) f.push(['Launched', day(c.launch)], ['Run by', c.who], !v && ['Position', 'Not known for this date']);
    if (o)
      f.push(
        ['Size', o[9] ? (+o[9]).toFixed(2) + ' km across' : 'Not measured'],
        ['Goes round in', Math.pow(o[2], 1.5).toFixed(2) + ' years'],
        ['Closest its path comes to Earth’s', o[10] != null && au(+o[10])],
        ['Brightness (H)', o[8]],
      );
    if (ms) {
      note = KIND[ms[3]] || 'Deep sky object';
      f.push(
        ['Also called', [ms[0], ms[1]].filter(Boolean).join(', ')],
        ['Magnitude', ms[4]],
        ['Size in the sky', ms[5] + ' arc minutes'],
      );
    }
    if (st) {
      note = 'Star';
      f.push(
        ['Magnitude', st[2]],
        [
          'Colour',
          st[3] < 0 ? 'Blue-white' : st[3] < 0.4 ? 'White' : st[3] < 0.9 ? 'Yellow-white' : st[3] < 1.4 ? 'Orange' : 'Red',
        ],
        ['Constellation', sky.names.find(n => n[0] === st[5])?.[1]],
      );
    }
    if (ex) f.push(['Also called', ex[1]]);
    if (v && id !== 'sun') f.push(['From the Sun', au(Math.hypot(...v))]);
    if (v && id !== 'earth') {
      const k = Math.hypot(...v.map((x, i) => x - e[i]));
      f.push(
        ['From Earth', au(k)],
        [
          'Light takes',
          k * 8.3167 < 1.5
            ? (k * 499).toFixed(1) + ' s'
            : k * 8.3167 < 90
              ? (k * 8.3167).toFixed(0) + ' minutes'
              : ((k * 8.3167) / 60).toFixed(1) + ' hours',
        ],
      );
    }
    const t = id !== 'earth' && target(id, d);
    if (t) {
      const [a, z] = E.altaz(...t, E.sidereal(d, S.place.lon), S.place.lat);
      f.push([`From ${S.place.name}`, a > 0 ? `${a.toFixed(0)}° high, direction ${z.toFixed(0)}°` : 'Below the horizon']);
    }
    const nm = nameOf(id),
      has = saved().includes(id),
      body = h('div');
    const pics = async () => {
      set(body, spinner('Loading pictures…'));
      if (ms || ex || st) {
        const [ra, dec] = target(id, d),
          fov = ex ? ex[4] : ms ? Math.max(0.25, (parseFloat(ms[5]) / 60) * 1.8) : 0.5;
        set(
          body,
          h('img', { src: cut(ra, dec, fov), alt: nm, style: { width: '100%', borderRadius: '4px' } }),
          h('p', { class: 'fine' }, 'Digitized Sky Survey, served by CDS Strasbourg.'),
        );
        if (st) return;
      }
      const q = m
        ? nm + ' moon'
        : id === 'sun'
          ? 'Sun solar dynamics observatory'
          : id === 'earth'
            ? 'Earth from space blue marble'
            : b
              ? nm + ' planet'
              : nm.replace(/^\d+ | \(.*/g, '');
      try {
        const j = await get('https://images-api.nasa.gov/search?media_type=image&page_size=24&q=' + encodeURIComponent(q), {
            src: 'NASA image library',
            ttl: 36e5,
          }),
          l = j.collection.items.filter(x => x.links?.[0]);
        const gr = h(
          'div',
          { class: 'pics', style: { marginTop: '8px' } },
          l
            .slice(0, 24)
            .map(x =>
              h(
                'a',
                {
                  href: 'https://images.nasa.gov/details/' + encodeURIComponent(x.data[0].nasa_id),
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  title: x.data[0].title,
                },
                h('img', { src: x.links[0].href, alt: x.data[0].title, loading: 'lazy' }),
              ),
            ),
        );
        if (!ms && !ex) set(body);
        if (l.length) body.append(gr, h('p', { class: 'fine' }, 'NASA Image and Video Library'));
        else if (!ms && !ex) set(body, h('p', { class: 'note' }, 'NASA has no pictures under this name.'));
      } catch (err) {
        body.append(h('p', { class: 'err' }, err.message));
      }
    };
    const show = () =>
      sub === 'pics'
        ? pics()
        : set(
            body,
            facts(f),
            c && link('Mission page', 'https://science.nasa.gov/?s=' + encodeURIComponent(c.n)),
            o &&
              link(
                'JPL record',
                'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=' + encodeURIComponent(o[0].split(' ')[0]),
              ),
          );
    set(
      selB,
      h('h3', { style: { fontSize: '21px', color: 'var(--text)', margin: '2px 0' } }, nm),
      h('p', { class: 'note' }, note),
      h(
        'div',
        { class: 'row', style: { margin: '8px 0' } },
        btn(
          'Go to it',
          () => {
            if (S.mode === 'deep' || (S.mode === 'solar' && !v)) mode('sky');
            go(id);
          },
          'sm hot',
        ),
        btn(
          has ? 'Saved' : 'Save',
          () => {
            const l = saved();
            put('astro.saved', has ? l.filter(x => x !== id) : [...l, id]);
            detail();
            if (S.tab === 'saved') sideBar();
          },
          'sm',
          { 'aria-pressed': has },
        ),
      ),
      tabs(
        [
          ['facts', 'Facts'],
          ['pics', 'Pictures'],
        ],
        sub,
        x => {
          sub = x;
          show();
        },
      ),
      body,
    );
    show();
  }
  let other = null;
  const evs = new Map();
  function dates() {
    const key = Math.floor(S.t / (20 * 864e5));
    if (!evs.has(key)) evs.set(key, E.events(key * 20 * 864e5, 395));
    const l = evs
      .get(key)
      .filter(e => e.t > S.t - 864e5)
      .slice(0, 26);
    const inp = h('input', {
      type: 'date',
      'aria-label': 'Second date',
      value: other ? new Date(other).toISOString().slice(0, 10) : '',
      onchange: () => {
        other = inp.value ? Date.parse(inp.value) : null;
        dates();
      },
    });
    let cmp = null;
    if (other) {
      const a = E.days(S.t),
        b = E.days(other);
      cmp = table(
        [
          { t: 'From Earth', f: p => p.n },
          { t: day(S.t), n: 1, f: p => Math.hypot(...E.fromEarth(p.id, a)).toFixed(2) + ' AU' },
          { t: day(other), n: 1, f: p => Math.hypot(...E.fromEarth(p.id, b)).toFixed(2) + ' AU' },
        ],
        [E.SUN, ...PL.filter(p => p.id !== 'earth')],
      );
    }
    set(
      dateB,
      h('label', { class: 'f' }, 'Compare with another date', inp),
      cmp,
      h('h3', 'Coming up'),
      h(
        'ul',
        { class: 'list' },
        l.map(e =>
          h(
            'li',
            h(
              'button',
              {
                class: 'item',
                onclick: () => {
                  setT(e.t);
                  select(e.id);
                },
              },
              h('span', { class: 't' }, e.title),
              h('span', { class: 's' }, when(e.t)),
            ),
          ),
        ),
      ),
      rocks.near.length > 0 && [
        h('h3', 'Asteroids passing close by'),
        table(
          [
            { t: 'Name', f: x => x[0] },
            { t: 'When', f: x => x[1].slice(0, 11) },
            { t: 'Distance', n: 1, f: x => ((x[2] * E.AU) / 384400).toFixed(1) + ' × Moon' },
          ],
          rocks.near,
          { max: 14 },
        ),
      ],
    );
  }
  function gallery() {
    if (deep.firstChild) return;
    const all = [
      ...EXTRA.map(x => [x[0], x[0], x[2], x[3], x[4]]),
      ...sky.messier.map(m => [
        m[0],
        m[2] ? `${m[2]} (${m[0]})` : m[0],
        m[6],
        m[7],
        Math.max(0.2, (parseFloat(m[5]) / 60) * 1.6),
      ]),
    ];
    set(
      deep,
      h(
        'div',
        { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: '8px' } },
        all.map(x =>
          h(
            'button',
            {
              class: 'item',
              style: { background: 'var(--panel)', borderRadius: '5px', overflow: 'hidden' },
              onclick: () => select(x[0]),
            },
            h('img', {
              src: cut(x[2], x[3], x[4], 300, 225),
              alt: '',
              loading: 'lazy',
              width: 300,
              height: 225,
              style: { width: '100%', height: 'auto', display: 'block', background: '#0d1220' },
            }),
            h('span', { class: 't', style: { padding: '6px 8px', fontSize: '13px' } }, x[1]),
          ),
        ),
      ),
    );
  }
  mode(S.mode);
  detail();
  dates();
  requestAnimationFrame(frame);
  return {
    el,
    open() {
      redraw();
    },
  };
}
