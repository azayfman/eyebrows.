// Draws the universe. Three pictures lie over each other, each in a unit that suits it, with the camera always at the origin:
//   far  - megaparsecs: galaxies and what is beyond (light is added, nothing hides anything)
//   mid  - parsecs: stars, the Milky Way, nebulae (light is added; a material may also darken)
//   near - kilometres: things with a surface, with real depth
import * as THREE from '../../vendor/three.mjs';
import { get as pref, put } from '../core/store.js';
import { compact } from '../core/dom.js';
import * as E from '../astro/ephem.js';
import { AU, MPC, PC, SOL, anchor, between, length, place, rebased } from './space.js';
import { registry } from './items.js';
import { makePost } from './post.js';
import { makeFly } from './fly.js';

const UNIT = { far: MPC, mid: PC, near: 1 },
  // what a level of detail means. steps: samples of a ray through a cloud. seg: rings of a ball. tex: widest map. lots: share of the catalogues
  LEVEL = {
    low: { dpr: 1, steps: 24, seg: 64, tex: 2048, lots: 0.25, msaa: 0 },
    medium: { dpr: 1.5, steps: 40, seg: 96, tex: 4096, lots: 0.5, msaa: 2 },
    high: { dpr: 2, steps: 64, seg: 160, tex: 8192, lots: 1, msaa: 4 },
  };

/** S: the shared state of Astro (S.t is the time in milliseconds). say: tells the person something. tick: moves the clock on. */
export function engine(S, { say = () => {}, tick: clock } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'space';
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    logarithmicDepthBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // post.js does the step to screen colours
  renderer.toneMapping = THREE.NoToneMapping;
  const gl = renderer.getContext(),
    type =
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType,
    asked = pref('universe.level', 'auto'),
    name = LEVEL[asked] ? asked : compact() || (navigator.hardwareConcurrency || 4) < 4 ? 'medium' : 'high';

  const on = new Map(),
    U = {
      THREE,
      S,
      canvas,
      renderer,
      say,
      /** Level of detail. auto: whether the sharpness follows the speed of the device. */
      q: {
        name,
        auto: asked === 'auto',
        phone: compact(),
        ...LEVEL[name],
        tex: Math.min(LEVEL[name].tex, renderer.capabilities.maxTextureSize),
      },
      items: registry(),
      layers: new Map(),
      scenes: { far: new THREE.Scene(), mid: new THREE.Scene(), near: new THREE.Scene() },
      /** Where we are. at: a place (see space.js). q: which way we look. fov: height of the picture in degrees. v: km a second. */
      cam: { at: place(SOL, [0, -3 * AU, 1.2 * AU]), q: new THREE.Quaternion(), fov: 55, v: [0, 0, 0] },
      /** What has been chosen, and where a flight goes to: items or null. */
      chosen: null,
      target: null,
      /** The star that lights things here. A layer that knows a nearer one replaces it. */
      sun: { id: 'sun', place: place(SOL), colour: [1, 0.96, 0.9], lum: 1, r: 695700 },
      /** Shared uniforms, see COMMON and LAMP in glsl.js. */
      u: {
        uTime: { value: 0 },
        uPx: { value: 800 },
        uDpr: { value: 1 },
        uWarp: { value: 0 },
        uFlow: { value: new THREE.Vector3() },
        uRes: { value: new THREE.Vector2(1, 1) },
        uFaint: { value: 7.5 },
        /** Everything behind the near picture, for things that bend light. */
        uBack: { value: null },
      },
      show: pref('universe.show', {}),
      on(what, f) {
        on.set(what, [...(on.get(what) || []), f]);
        return () =>
          on.set(
            what,
            on.get(what).filter(x => x !== f),
          );
      },
      /** Events: choose(item), arrive(item), leave, layer(id), resize(w, h), draw(f) */
      emit: (what, ...a) => (on.get(what) || []).forEach(f => f(...a)),
    };

  /* ---- files ---- */
  const files = { due: 0, done: 0 };
  U.files = files;
  /**
   * A file under data/universe/. Names that end in .gz are unpacked. as: 'json', 'buffer' or 'text'.
   * Files under core/ are kept for use without a connection, so only small ones belong there.
   */
  U.load = async (path, as = 'buffer') => {
    files.due++;
    U.emit('load');
    try {
      const r = await fetch(new URL('../../data/universe/' + path, import.meta.url));
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      const zipped = /\.gz(\?|$)/.test(path),
        b = zipped
          ? await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
          : await r.arrayBuffer();
      return as === 'buffer' ? b : as === 'text' ? new TextDecoder().decode(b) : JSON.parse(new TextDecoder().decode(b));
    } finally {
      files.done++;
      U.emit('load');
    }
  };

  /* ---- places ---- */
  const anchors = new Map([['sun', SOL]]);
  /** The one anchor of a star, cluster or galaxy. Layers that share an id share the anchor, so their things fit together exactly. */
  U.anchor = (id, at) => {
    if (!anchors.has(id) && at) anchors.set(id, anchor(id, at));
    return anchors.get(id);
  };
  /** From the camera to a place, in km. */
  U.rel = (pl, out) => between(U.cam.at, pl, out);
  U.away = pl => length(U.rel(pl));
  /** Puts a 3D object of one of the pictures where a place is. */
  const tmp = [0, 0, 0];
  U.put = (obj, pl, pic = 'near') => {
    U.rel(pl, tmp);
    obj.position.set(tmp[0] / UNIT[pic], tmp[1] / UNIT[pic], tmp[2] / UNIT[pic]);
  };
  U.days = () => E.days(S.t);
  U.where = (item, d = U.days()) => (typeof item === 'string' ? U.items.find(item) : item)?.at(d) || null;
  /** Turns a direction (any length) into the way the camera looks. up: what is up in the picture. */
  U.facing = (dir, up = [0, 0, 1]) => {
    const n = length(dir) || 1,
      z = new THREE.Vector3(-dir[0] / n, -dir[1] / n, -dir[2] / n);
    let y = new THREE.Vector3(...up);
    if (Math.abs(z.dot(y)) > 0.9995) y = new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(y, z).normalize();
    y.crossVectors(z, x);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  };
  /** How far away something is looked at from, in km from its middle. */
  U.viewing = item => (item.view ? item.view : (item.r || 1) * 4);
  /**
   * Is there at once. id: an item or its id. far: distance in km (default: a good view). from: direction from the thing to the camera;
   * without it a side that is lit. Returns false when the thing has no place at this time.
   */
  U.jump = (id, { far, from, up } = {}) => {
    const item = typeof id === 'string' ? U.items.find(id) : id,
      pl = item && item.at(U.days());
    if (!pl) return false;
    if (!from) {
      const s = between(pl, U.sun.place),
        n = length(s);
      from =
        n > 1 && n < 1e12 && item.id !== U.sun.id
          ? [s[0] / n + (s[1] / n) * 0.75, s[1] / n - (s[0] / n) * 0.75, s[2] / n + 0.35]
          : [0.25, -1, 0.35];
    }
    const n = length(from),
      dist = far || U.viewing(item);
    U.cam.at = place(
      pl.a,
      pl.p.map((v, i) => v + (from[i] / n) * dist),
    );
    U.cam.q.copy(
      U.facing(
        from.map(v => -v),
        up,
      ),
    );
    U.cam.v = [0, 0, 0];
    U.target = null;
    U.choose(item);
    U.wake();
    return true;
  };
  U.choose = item => {
    item = typeof item === 'string' ? U.items.find(item) : item || null;
    if (U.chosen === item) return;
    U.chosen = item;
    U.emit('choose', item);
    U.wake();
  };

  /* ---- layers ---- */
  const live = []; // [layer, parts]
  U.addLayer = async layer => {
    const got = await layer.make(U);
    if (!got) return;
    for (const pic of ['far', 'mid', 'near']) if (got[pic]) U.scenes[pic].add(got[pic]);
    live.push([layer, got]);
    U.layers.set(layer.id, { ...layer, ...got });
    U.setLayer(layer.id, U.show[layer.id] ?? layer.on !== false, true);
    U.emit('layer', layer.id);
    U.wake();
  };
  /** Switches a layer on or off and remembers it. */
  U.setLayer = (id, yes, quiet) => {
    const l = U.layers.get(id);
    if (!l) return;
    l.shown = yes;
    for (const pic of ['far', 'mid', 'near']) if (l[pic]) l[pic].visible = yes;
    if (!quiet) {
      U.show[id] = yes;
      put('universe.show', U.show);
      U.emit('layer', id);
    }
    U.wake();
  };

  /* ---- the picture ---- */
  const cams = Object.fromEntries(
      [
        ['far', 1e-9, 1e6],
        ['mid', 1e-10, 1e9],
        ['near', 1e-4, 1e15],
      ].map(([k, a, b]) => [k, new THREE.PerspectiveCamera(55, 1, a, b)]),
    ),
    post = (U.post = makePost(U, type));
  let sky,
    main,
    w = 0,
    h = 0,
    sharp = 1;
  function size() {
    const box = canvas.parentElement?.getBoundingClientRect(),
      cw = Math.round(box?.width || 0),
      ch = Math.round(box?.height || 0);
    if (!cw || !ch) return false;
    const dpr = Math.min(devicePixelRatio || 1, U.q.dpr) * sharp,
      nw = Math.max(2, Math.round(cw * dpr)),
      nh = Math.max(2, Math.round(ch * dpr));
    if (nw === w && nh === h) return true;
    w = nw;
    h = nh;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    sky?.dispose();
    main?.dispose();
    sky = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false });
    main = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: true, samples: U.q.msaa });
    post.size(w, h);
    U.u.uRes.value.set(w, h);
    U.u.uDpr.value = w / cw;
    U.u.uBack.value = sky.texture;
    U.w = cw;
    U.h = ch;
    U.emit('resize', cw, ch);
    return true;
  }
  const fly = (U.fly = makeFly(U));
  let last = 0,
    raf = 0,
    playing = false,
    awake = 0,
    frames = 0,
    slow = [];
  /** Something changed: draws at full speed for a while. */
  U.wake = (ms = 3000) => {
    awake = Math.max(awake, performance.now() + ms);
    if (playing && !raf) raf = requestAnimationFrame(tick);
  };
  /** One picture. Tests call it to be sure that what they changed can be seen. */
  U.draw = (now = performance.now()) => {
    if (!size()) return;
    const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)),
      cam = U.cam;
    last = now;
    clock?.();
    U.u.uTime.value = (now / 1000) % 3600;
    const f = {
      now,
      dt,
      t: S.t,
      d: U.days(),
      w,
      h,
      q: U.q,
      px: h / 2 / Math.tan((cam.fov * Math.PI) / 360),
      room: U.f?.room || { km: 1e8, item: null },
    };
    U.f = f;
    fly.step(f);
    // the camera counts from the anchor of what is closest, so that what is close stays exact
    for (const it of [U.target, f.room.item]) {
      const pl = it?.at(f.d);
      if (pl && pl.a !== cam.at.a && length(U.rel(pl)) < length(cam.at.p)) cam.at = rebased(cam.at, pl.a);
    }
    U.u.uPx.value = f.px;
    let room = { km: 1e24, item: null };
    for (const [layer, l] of live) {
      const s = U.layers.get(layer.id);
      if (!s.shown && !l.always) continue;
      try {
        l.update?.(f);
        const r = l.room?.(f);
        if (r && r.km < room.km) room = r;
      } catch (e) {
        // one broken part must not take the picture with it
        console.error('universe layer ' + layer.id, e);
        U.setLayer(layer.id, false, true);
      }
    }
    f.room = room;
    for (const c of Object.values(cams)) {
      c.fov = cam.fov;
      c.aspect = w / h;
      c.quaternion.copy(cam.q);
      c.updateProjectionMatrix();
    }
    renderer.setRenderTarget(sky);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, false, false);
    renderer.render(U.scenes.far, cams.far);
    renderer.render(U.scenes.mid, cams.mid);
    post.copy(sky.texture, main);
    renderer.setRenderTarget(main);
    renderer.clearDepth();
    renderer.render(U.scenes.near, cams.near);
    post.show(main);
    canvas.dataset.frames = ++frames;
    U.emit('draw', f);
  };
  function tick(now) {
    raf = 0;
    if (!playing || document.hidden || !canvas.isConnected) return;
    // little moves by itself: half the pictures are enough and spare the battery
    if (now < awake || (S.play && Math.abs(S.rate) > 60) || now - last > 30) {
      const gap = now - last;
      U.draw(now);
      if (U.q.auto && gap < 400) pace(gap);
    }
    raf ||= requestAnimationFrame(tick); // a part may have asked for it while it was drawn
  }
  /** Fewer pixels on a device that cannot keep up, and more again when it can. */
  function pace(gap) {
    if (performance.now() > awake) return;
    slow.push(gap);
    if (slow.length < 40) return;
    const mid = slow.sort((a, b) => a - b)[20];
    slow = [];
    const to = mid > 28 ? sharp * 0.85 : mid < 14 ? sharp * 1.08 : sharp;
    sharp = Math.min(1, Math.max(0.5, to));
  }
  document.addEventListener('visibilitychange', () => U.wake());
  addEventListener('resize', () => U.wake());
  /** Whether the picture is on screen. */
  U.play = yes => {
    playing = yes;
    last = performance.now();
    fly.active?.(yes);
    if (yes) U.wake();
    else (cancelAnimationFrame(raf), (raf = 0));
  };
  // another tab may take the graphics chip away for a while; three.js builds everything again when it comes back
  canvas.addEventListener('webglcontextrestored', () => U.wake());
  canvas.universe = U; // for the tests
  return U;
}
