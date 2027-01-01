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
import { loader } from './files.js';
import { letGo } from './kept.js';
import { LEVEL, beside, chipOf, guess, learn, mayRise, room as enoughRoom, saving } from './level.js';
import { memory } from './memory.js';
import { hopeless, makePace } from './pace.js';
import { makePost } from './post.js';
import { makeFly } from './fly.js';

const UNIT = { far: MPC, mid: PC, near: 1 };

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
    chip = chipOf(gl),
    name = LEVEL[asked] ? asked : guess(chip),
    save = saving();

  const on = new Map(),
    U = {
      THREE,
      S,
      canvas,
      renderer,
      say,
      /** Level of detail, see level.js. auto: whether it follows the speed of the device. save: spare the connection. */
      q: {
        name,
        auto: asked === 'auto',
        phone: compact(),
        save,
        ...LEVEL[name],
        tex: Math.min(save ? 2048 : LEVEL[name].tex, renderer.capabilities.maxTextureSize),
        lots: save ? LEVEL.low.lots : LEVEL[name].lots,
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
      kept: new Map(), // see kept.js
      /** Ends when this universe is closed. Whatever listens to the window or runs beside it has to end with it. */
      life: new AbortController(),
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
  /** A file under data/universe/: U.load(path, as, rank), see files.js. */
  U.files = loader(() => {
    U.emit('load');
    U.wake(1500); // what it brought has to be seen, also while time is stopped
  });
  U.load = U.files.load;
  /** What lies on the graphics chip, see memory.js. */
  U.memory = memory(gl, (U.q.phone ? 250 : LEVEL[name].room) * 1e6);
  /** How long something that nobody looks at any more may stay. ms: the usual time. When memory is short it goes almost at once. */
  U.keep = ms => (U.memory.tight ? ms / 40 : ms);
  const passing = [],
    hidden = new WeakMap(); // shapes: since when nobody has seen them, 0 once they are off the chip
  /**
   * For something large that is only seen now and then. Gives a function to be called in every picture that shows it.
   * drop: gives its memory back, and is called when it has not been seen for ms milliseconds.
   */
  U.passing = (ms, drop) => {
    const x = { ms, drop, at: 0 };
    passing.push(x);
    return () => (x.at = performance.now());
  };
  function tidy(now) {
    for (const x of passing)
      if (x.at && now - x.at > U.keep(x.ms)) {
        x.at = 0;
        x.drop();
      }
    if (!U.memory.tight) return;
    // shapes that are hidden leave the graphics chip. The next picture that shows one sends it again
    const shown = new Set(),
      all = f => Object.values(U.scenes).forEach(f);
    all(s => s.traverseVisible(o => o.geometry && shown.add(o.geometry)));
    all(s =>
      s.traverse(({ geometry: g }) => {
        if (!g || shown.has(g)) return void hidden.delete(g);
        if (!hidden.has(g)) hidden.set(g, now);
        else if (now - hidden.get(g) > 1500 && hidden.get(g)) {
          g.dispose();
          hidden.set(g, 0);
        }
      }),
    );
  }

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
  /** Turns a direction (any length) into the way the camera looks. up: what is up in the picture (any length). */
  U.facing = (dir, up = [0, 0, 1]) => {
    const n = length(dir) || 1,
      z = new THREE.Vector3(-dir[0] / n, -dir[1] / n, -dir[2] / n);
    let y = new THREE.Vector3(...up).normalize();
    if (Math.abs(z.dot(y)) > 0.9995) y = new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(y, z).normalize();
    y.crossVectors(z, x);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  };
  /** How far away something is looked at from, in km from its middle. */
  U.viewing = item => (typeof item.view === 'function' ? item.view() : item.view || (item.r || 1) * 4);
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
    smooth = 0;
  function size() {
    const box = canvas.parentElement?.getBoundingClientRect(),
      cw = Math.round(box?.width || 0),
      ch = Math.round(box?.height || 0);
    if (!cw || !ch) return false;
    const dpr = Math.min(devicePixelRatio || 1, U.q.dpr) * pace.sharp,
      nw = Math.max(2, Math.round(cw * dpr)),
      nh = Math.max(2, Math.round(ch * dpr)),
      many = dpr > 1.7 ? Math.min(2, U.q.msaa) : U.q.msaa; // where the dots are that small, two samples for each are plenty
    if (nw === w && nh === h && many === smooth) return true;
    smooth = many;
    w = nw;
    h = nh;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    sky?.dispose();
    main?.dispose();
    sky = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false });
    main = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: true, samples: many });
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
  const pace = (U.pace = makePace());
  let last = 0,
    raf = 0,
    timer = 0,
    playing = false,
    awake = 0,
    frames = 0,
    stirred = 0, // pixels a second that something moves by itself
    flow = 1, // 0 while time is stopped: then nothing moves by itself
    drawnAt = 0; // the time that the last picture shows
  const next = () => (raf ||= requestAnimationFrame(tick));
  /** Something changed: draws at full speed for a while. */
  U.wake = (ms = 3000) => {
    awake = Math.max(awake, performance.now() + ms);
    if (playing) next();
  };
  /**
   * Called by whoever draws something that moves by itself (a boiling star, a turning disc), in every picture in which it can be seen.
   * speed: pixels a second. With nobody at the controls there are only as many pictures as the quickest movement needs.
   */
  U.stir = (speed = 25) => (stirred = Math.max(stirred, speed));
  /** Pictures a second that are enough when nobody touches anything. With time stopped the eye still gets used to the light for a while. */
  const enough = now =>
    !S.play && flow < 0.01 && now > awake + 5000 ? 0 : Math.min(60, Math.max(8, 2.5 * Math.max(flow * stirred, drift)));
  let drift = 0, // pixels a second that what is close moves past the camera
    seenAt = new Map();
  function watch(f, s) {
    const now = new Map(),
      near = [f.room.item, U.chosen].filter(Boolean);
    drift = 0;
    for (const it of new Set([...near, ...near.map(x => U.items.find(x.parent))])) {
      const pl = it?.at?.(f.d);
      if (!pl) continue;
      const r = U.rel(pl),
        d = length(r),
        old = seenAt.get(it);
      now.set(it, r);
      if (old && s < 1)
        drift = Math.max(
          drift,
          (Math.hypot(r[0] - old[0], r[1] - old[1], r[2] - old[2]) / Math.max(d - (it.r || 0), d * 1e-3, 1e-3) / s) * f.px,
        );
    }
    seenAt = now;
  }
  /** One picture. Tests call it to be sure that what they changed can be seen. */
  U.draw = (now = performance.now()) => {
    if (!size()) return;
    const past = Math.max(0.001, (now - last) / 1000), // seconds since the last picture
      dt = Math.min(0.1, past),
      cam = U.cam;
    last = now;
    clock?.();
    // while time is stopped nothing moves by itself, except the lights that one flies past
    flow += ((S.play || U.u.uWarp.value > 0 ? 1 : 0) - flow) * Math.min(1, dt * 4);
    U.u.uTime.value = (U.u.uTime.value + Math.min(0.25, past) * flow) % 3600;
    stirred = 0;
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
    watch(f, past);
    drawnAt = S.t;
    if (frames % 16 === 0) tidy(now);
    U.emit('draw', f);
  };
  function tick(now) {
    raf = 0;
    if (!playing || document.hidden || !canvas.isConnected) return;
    // little moves by itself, so a few pictures are enough and spare the battery; with time stopped nothing does, and none is needed
    if (S.t !== drawnAt && !S.play) awake = Math.max(awake, now + 300); // another date was chosen
    const quick = now < awake || (S.play && Math.abs(S.rate) > 60),
      few = quick ? 60 : enough(now),
      full = few > 40, // at each beat of the screen
      due = !pace.counting && (full || (few && now - last > 1000 / few - (few > 24 ? 6 : 18)));
    if (U.q.auto) {
      pace.tick(now, due, full, U.whole && !U.files.hurry);
      if (!calm(now)) pace.excuse();
      else if (pace.poor) lighter();
      else if (!full && !tried && now > awake + 1500 && !U.files.hurry) time();
    }
    if (due) U.draw(now);
    else if (!few) U.emit('still');
    if (full || pace.counting || few > 24) next();
    else {
      clearTimeout(timer);
      timer = setTimeout(next, few ? 1000 / few - 14 : 200); // with time stopped this only looks whether that has changed
    }
  }
  const { signal } = U.life;
  document.addEventListener('visibilitychange', () => (pace.rest(), U.wake()), { signal });
  addEventListener('resize', () => U.wake(), { signal });
  /** The first moments, when everything is unpacked and drawn for the first time, say nothing about the device. */
  let calmAt = 0;
  function calm(now) {
    if (!U.whole) return false;
    calmAt ||= now + 20e3; // on a slow line not all files are waited for
    if (U.files.due === U.files.done) calmAt = Math.min(calmAt, now + 3000);
    return now > calmAt;
  }
  // a phone stays at medium: more would cost its owner data and power
  const higher = name !== 'high' && !(U.q.phone && name === 'medium') && mayRise(chip);
  let tried = !higher && name === 'low', // nothing to find out
    settled = false;
  /** Another level suits this device better. What can change at once does; the rest counts from the next opening. */
  function settle(by) {
    const to = beside(name, by);
    if (settled || to === name) return false;
    settled = tried = true;
    learn(chip, to, by < 0);
    U.q.next = to;
    U.q.msaa = LEVEL[to].msaa;
    if (by > 0) U.q.dpr = LEVEL[to].dpr;
    return true;
  }
  /** This device cannot hold it: a lower level from the next opening on, if the choice is left to us. */
  U.easier = () => U.q.auto && settle(-1);
  /** The same while somebody is looking, who need not go on with pictures that jerk. */
  function lighter() {
    if (settle(-1) && U.again)
      say('The Universe moves slowly on this device. From the next time on it is drawn with less detail.', null, {
        t: 'Do it now',
        run: () => U.life.signal.aborted || U.again(),
      });
  }
  /** Once, while nobody touches anything: how long the chip takes for a picture. Reading a dot back makes it finish. */
  function time() {
    tried = true;
    const dot = new Uint8Array(4),
      one = () => {
        U.draw();
        renderer.setRenderTarget(null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
        return performance.now();
      };
    // the quickest of three, as anything else that the device does makes one of them slow
    let ms = Infinity;
    for (let i = 0, from = one(); i < 3; i++) {
      const to = one();
      ms = Math.min(ms, to - from);
      from = to;
    }
    if (hopeless(ms, pace.sharp)) lighter();
    else if (higher && enoughRoom(ms / pace.sharp ** 2, name, beside(name, 1))) settle(1);
  }
  /** Whether the picture is on screen. */
  U.play = yes => {
    playing = yes;
    pace.rest();
    last = performance.now();
    fly.active?.(yes);
    if (yes) U.wake();
    else (cancelAnimationFrame(raf), clearTimeout(timer), (raf = 0));
  };
  /** Lets go of everything: the graphics chip, the files that are on their way, the workers, and whoever listens. */
  U.close = () => {
    U.play(false);
    U.life.abort();
    U.files.close();
    on.clear();
    letGo();
    renderer.dispose();
    if (!gl.isContextLost()) renderer.forceContextLoss();
    canvas.remove();
    delete canvas.universe;
  };
  canvas.universe = U; // for the tests
  return U;
}
