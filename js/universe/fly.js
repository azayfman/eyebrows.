// How it feels to fly: keys, mouse, fingers, joystick and game controller, a speed that suits the surroundings,
// and flights to things. The reasons are in docs/universe/flight.md, the way of a flight is in route.js.
import { AU, C, PC, between, length, parsecs, place } from './space.js';
import { the } from './hud/words.js';
import { cross, dot, plus, route, smooth, unit } from './route.js';

const NORTH = [0, 0, 1],
  RATE = 1, // how much of the free space ahead one flies through in a second, at the ordinary speed
  FAR = 3e23, // km a second; the oldest light is some seconds away at this speed
  EDGE = 1.5e11, // parsecs from the Sun; the oldest light is a ball of 1.4e10, and one can stand well outside of it
  HEAD = 2.3, // radians a second: never a whip, the head turns and rolls no faster than one would like to look
  COAST = 0.22, // seconds in which an earlier movement fades when a flight begins
  SOFT = 1e10, // km; what is larger is no ball with a surface (a galaxy, a nebula, a cluster), so one may fly into it
  MOVE = { KeyW: [0, 0, -1], KeyS: [0, 0, 1], KeyA: [-1, 0, 0], KeyD: [1, 0, 0], KeyE: [0, 1, 0], KeyQ: [0, -1, 0] },
  LOOK = {
    ArrowLeft: [1, 0, 0],
    ArrowRight: [-1, 0, 0],
    ArrowUp: [0, 1, 0],
    ArrowDown: [0, -1, 0],
    KeyZ: [0, 0, 1],
    KeyC: [0, 0, -1],
  },
  NEARER = { Equal: 1, NumpadAdd: 1, Minus: -1, NumpadSubtract: -1 },
  FIELDS = 'input, select, textarea, dialog, [contenteditable], [role=listbox], [role=menu], [role=slider], [role=tablist]',
  WRITE =
    'input:not([type=checkbox], [type=radio], [type=range]), select, textarea, dialog, [contenteditable], [role=listbox], [role=menu]',
  ease = (dt, tau) => 1 - Math.exp(-dt / tau),
  limit = (v, a, b) => Math.min(b, Math.max(a, v)),
  solid = item => !!item && item.r > 0 && item.r < SOFT;

/** A speed in words. */
export function speedText(kms) {
  const c = kms / C,
    n = v => (v >= 1000 ? Math.round(+v.toPrecision(3)).toLocaleString('en-US') : String(+v.toPrecision(v >= 100 ? 3 : 2)));
  if (kms < 5e-4) return '0 km/s';
  if (kms < 1) return `${n(kms * 1000)} m/s`;
  if (c < 0.01) return `${n(kms)} km/s`;
  if (c < 0.97) return `${n(c * 100)}% of the speed of light`;
  if (c < 1.05) return 'the speed of light';
  const words = [
    [1e18, 'quintillion '],
    [1e15, 'quadrillion '],
    [1e12, 'trillion '],
    [1e9, 'billion '],
    [1e6, 'million '],
    [1, ''],
  ].find(([v]) => c >= v * 0.9995);
  return `${n(c / words[0])} ${words[1]}times the speed of light`;
}

export function makeFly(U) {
  const { THREE, canvas, cam } = U,
    V = (x, y, z) => new THREE.Vector3(x, y, z),
    turnBy = new THREE.Quaternion(),
    calm = matchMedia('(prefers-reduced-motion: reduce)');
  U.u.uStep = { value: 0 }; // parsecs flown in one picture

  let active = false,
    up = NORTH, // what stays upright in the picture
    rolled = false, // the person tilted the picture on purpose, so nothing straightens it
    level = true,
    gear = 1,
    held = 0, // seconds that one has been flying in one go
    lv = 0, // logarithm of the speed
    push = [0, 0, 0], // direction of the own movement on the axes of the camera, length 0 to 1
    ride = null, // { item, a, p, d, out }: what carries the camera along
    trip = null, // the flight that is under way
    turning = null, // the item that fly.look turns to
    righting = 0, // seconds for getting calmly upright again, after a flight that did not end as it was meant to
    circling = 0, // 0 to 1: how much of the slow circle around the chosen thing is on
    circle = false,
    warp = 0,
    fast = 0, // km a second of flying, without turning around things and without being carried
    way = [0, 0, -1], // where that goes
    last = null, // where the camera was left, to notice when somebody else moved it
    busy = 0;
  const speed = {
    kms: 0,
    c: 0,
    text: '0 km/s',
    valueOf() {
      return this.kms;
    },
  };
  U.speed = speed;

  /* ---- the camera ---- */
  const axis = n => {
      const v = V(n === 0 ? 1 : 0, n === 1 ? 1 : 0, n === 2 ? 1 : 0).applyQuaternion(cam.q);
      return [v.x, v.y, v.z];
    },
    ahead = () => axis(2).map(v => -v),
    world = v => {
      const w = V(...v).applyQuaternion(cam.q);
      return [w.x, w.y, w.z];
    },
    rel = pl => between(cam.at, pl),
    shift = v => (cam.at = place(cam.at.a, plus(cam.at.p, v))),
    /** Unit vector on our axes that goes through a point of the picture, given in CSS pixels. */
    ray = (x, y) => {
      const t = Math.tan((cam.fov * Math.PI) / 360) / ((U.h || 1) / 2);
      return unit(world([(x - U.w / 2) * t, (U.h / 2 - y) * t, -1]));
    };
  /** Turns the camera about an axis of space. about: a place that it moves around, or null to turn on the spot. */
  function rotate(ax, angle, about) {
    if (!angle) return;
    turnBy.setFromAxisAngle(V(...ax), angle);
    cam.q.premultiply(turnBy).normalize();
    if (!about) return;
    const v = V(...rel(about)).negate(),
      w = v.clone().applyQuaternion(turnBy);
    shift([w.x - v.x, w.y - v.y, w.z - v.z]);
  }
  /** Left and right goes about what is up, except where one looks nearly straight up or down: there it follows the picture. */
  function turn(yaw, pitch, about) {
    const z = axis(2),
      y = axis(1),
      k = smooth(0.12, 0.45, Math.sqrt(Math.max(0, 1 - dot(z, up) ** 2))),
      s = dot(y, up) < 0 ? -1 : 1;
    rotate(
      unit(
        plus(
          y.map(v => v * (1 - k)),
          up,
          s * k,
        ),
        y,
      ),
      yaw,
      about,
    );
    rotate(axis(0), pitch, about);
    if (!rolled) straighten((Math.abs(yaw) + Math.abs(pitch)) * 1.5);
  }
  /** Rolls the picture a little towards upright. k: how much, 1 is most of it, most: radians at most. Gives back the angle that was missing. */
  function straighten(k, most = 9) {
    const z = axis(2),
      y = axis(1),
      want = plus(up, z, -dot(up, z)),
      s = length(want);
    if (s < 0.05) return 0;
    const angle = Math.atan2(dot(cross(y, want), z), dot(y, want));
    rotate(z, limit(angle * (1 - Math.exp(-k * s * s)), -most, most));
    return angle;
  }
  /** Turns the view towards a direction. k: share of the way, most: radians at most. Gives back the angle that was missing. */
  function aim(dir, k, most = 9) {
    const v = ahead(),
      ax = cross(v, dir),
      s = length(ax),
      angle = Math.atan2(s, dot(v, dir));
    if (angle > 1e-12) rotate(s > 1e-9 ? unit(ax) : axis(1), Math.min(angle * k, most));
    return angle;
  }

  /* ---- what is around ---- */
  /** An item seen from here: { item, at, c: vector to its middle, D, gap: free space to its surface }, or null. */
  function seen(item, f) {
    const at = item?.at?.(f.d);
    if (!at) return null;
    const c = rel(at),
      D = length(c),
      r = item.r || 0;
    return { item, at, c, D, r, gap: solid(item) ? D - r : Math.max(D - r, 0) + Math.min(D, r) * 0.4 };
  }
  const reach = item => 25 * Math.max(U.viewing(item), item.r || 0, 1e-3);
  /** What one follows has no place any more, because time ran on: one stays with what it went around and is told why. */
  function alone(f) {
    const { item, a, p, d } = ride,
      here = { a, p },
      near = x => solid(x) && x.r > 20 * item.r && x.at(d) && length(between(here, x.at(d))) < reach(x),
      host = [item.parent && U.items.find(item.parent), f.room.item].find(x => x && x !== item && near(x));
    ride = null;
    if (host) board(host, { d }, true);
    if (!trip) {
      U.say(
        `${item.lost || `Nobody knows where ${the(item.name)} is on this date.`}${host ? ` You are beside ${the(host.name)} now.` : ''}`,
      );
      // and far enough away from it to see what it is
      if (host && (!U.chosen || U.chosen === item)) queueMicrotask(() => active && !trip && F.to(host));
    }
  }
  /** Stays beside something that moves. Beside a satellite or a low moon the ground stays below. */
  function carry(f) {
    if (ride && !ride.item.at(f.d)) alone(f);
    if (ride) {
      const pl = ride.item.at(f.d);
      if (!pl) ride = null;
      else if (f.d !== ride.d) {
        const by = pl.a === ride.a ? plus(pl.p, ride.p, -1) : between({ a: ride.a, p: ride.p }, pl);
        shift(by.map(v => v * ride.k));
        for (const w of ride.old) w.k > 0 && shift(moved(w, f).map(v => v * w.k * (1 - ride.k)));
        const p = ride.over && ride.over.at(f.d);
        if (p) {
          const out = unit(between(p, pl)),
            ax = cross(ride.out, out),
            s = length(ax);
          if (s > 1e-12) {
            rotate(unit(ax), Math.atan2(s, dot(ride.out, out)), pl);
            const u = V(...up).applyQuaternion(turnBy);
            up = [u.x, u.y, u.z];
          }
          ride.out = out;
        }
        Object.assign(ride, { a: pl.a, p: pl.p.slice(), d: f.d });
      }
      if (ride) {
        ride.k = Math.min(1, ride.k + f.dt / 0.7); // a soft change from one to the next
        ride.old = ride.old.filter(w => ride.k < 1 && moved(w, f, true));
      }
    }
    if (trip) return;
    const fits = item => item && item.at && length(rel(item.at(f.d) || FARAWAY)) < reach(item),
      best =
        U.chosen && solid(U.chosen) && fits(U.chosen)
          ? U.chosen
          : solid(f.room.item) && fits(f.room.item)
            ? f.room.item
            : ride && length(rel({ a: ride.a, p: ride.p })) < reach(ride.item) * 1.4
              ? ride.item
              : null;
    if (best !== (ride?.item || null)) board(best, f);
  }
  const FARAWAY = place({ id: 'none', at: [1e12, 0, 0] });
  /** How far a former companion moved since the last picture. */
  function moved(w, f, note) {
    const pl = w.item.at(f.d);
    if (!pl) return note ? false : [0, 0, 0];
    if (!note) return between({ a: w.a, p: w.p }, pl);
    return Object.assign(w, { a: pl.a, p: pl.p.slice(), d: f.d });
  }
  function board(item, f, now) {
    const pl = item?.at(f.d),
      old = now || !ride ? [] : [{ ...ride, old: null }];
    if (!pl) return void (ride = null);
    // small things that go around a large one close by keep it below them
    const over = item.parent && U.items.find(item.parent),
      op = over && over !== item && over.r > 20 * item.r && over.at(f.d),
      low = op && length(between(op, pl)) < over.r * 3;
    ride = {
      item,
      a: pl.a,
      p: pl.p.slice(),
      d: f.d,
      k: now ? 1 : 0,
      old,
      over: low ? over : null,
      out: low ? unit(between(op, pl)) : null,
    };
  }
  let ground = { item: null, r: 0 },
    stuck = 0, // seconds of flying against the ground
    landed = null;
  /** The height of the ground below, as the layer of the closest thing knows it. Worked out before anything moves. */
  function sound(f) {
    const s = seen(f.room.item, f);
    if (!s || !solid(s.item)) return void (ground = { item: null, r: 0 });
    const rough = s.r < 500 ? [0.4, 1.8] : [0.97, 1.03]; // small bodies are lumps
    ground = { item: s.item, r: limit(s.D - f.room.km, s.r * rough[0], s.r * rough[1]) };
  }
  /** Never inside anything: moves the camera out of a ball, and says whether that was needed. */
  function keepOut(s) {
    if (!s || !solid(s.item)) return false;
    const room = limit(s.r * 0.002, 0.0005, 3),
      // where the ground is, when the layer knows it better than the radius does
      floor = ground.item === s.item ? ground.r : s.r;
    if (s.D >= floor + room) return false;
    const out = s.D > 0 ? s.c.map(v => -v / s.D) : axis(2);
    shift(out.map(v => v * (floor + room - s.D)));
    return true;
  }

  /* ---- input: keys ---- */
  const keys = new Set(),
    { signal } = U.life;
  // Who comes to a button with Tab wants to press it with the space bar. Who pressed it with the mouse or a finger goes on flying:
  // then only fields to write in keep the keys, and nothing is pressed a second time.
  let tabbed = false;
  addEventListener('keydown', e => e.key === 'Tab' && (tabbed = true), { signal, capture: true });
  addEventListener('pointerdown', () => (tabbed = false), { signal, capture: true });
  const typed = e =>
    e.defaultPrevented ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target?.closest?.(tabbed ? FIELDS : WRITE) ||
    (LOOK[e.code] && e.target?.matches?.('input[type=range], [role=slider]'));
  addEventListener(
    'keydown',
    e => {
      if (!active || typed(e)) return;
      const c = e.code,
        press = tabbed && e.target?.closest?.('button, a, summary');
      if (c === 'Space' ? press : !(MOVE[c] || LOOK[c] || NEARER[c] || c.startsWith('Shift'))) return;
      if (c === 'Space' || c.startsWith('Arrow')) e.preventDefault(); // the page would scroll
      if (!tabbed && e.target !== canvas) canvas.focus({ preventScroll: true });
      if (NEARER[c]) zoom(NEARER[c] * 0.35, null);
      keys.add(c);
      if (MOVE[c] || LOOK[c] || c === 'Space') taken();
      U.wake();
    },
    { signal },
  );
  addEventListener(
    'keyup',
    e => {
      keys.delete(e.code);
      if (e.key === 'Meta') keys.clear(); // a Mac tells nothing about the keys that were let go meanwhile
    },
    { signal },
  );
  const drop = () => {
    keys.clear();
    stick = [0, 0];
    for (const id of [...fingers.keys()]) lift(id);
  };
  addEventListener('blur', () => drop(), { signal });
  document.addEventListener('visibilitychange', () => document.hidden && drop(), { signal });
  let stick = [0, 0];
  /** What the keys, the joystick and a game controller ask for. */
  function wish() {
    const go = [stick[0], 0, -stick[1]],
      look = [0, 0, 0];
    let quick = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0,
      brake = keys.has('Space');
    for (const k of keys) {
      MOVE[k]?.forEach((v, i) => (go[i] += v));
      LOOK[k]?.forEach((v, i) => (look[i] += v));
    }
    for (const p of pads ? navigator.getGamepads() : []) {
      if (!p?.connected || p.mapping !== 'standard') continue;
      const a = i => (Math.abs(p.axes[i]) > 0.12 ? (p.axes[i] - Math.sign(p.axes[i]) * 0.12) / 0.88 : 0),
        b = i => p.buttons[i]?.value || 0;
      go[0] += a(0);
      go[2] += a(1);
      go[1] += b(5) - b(4);
      look[0] -= a(2) * Math.abs(a(2)) * 1.4;
      look[1] -= a(3) * Math.abs(a(3)) * 1.4;
      look[2] += b(14) - b(15);
      quick = Math.max(quick, b(7), b(0));
      brake ||= b(6) > 0.5 || b(1) > 0.5;
    }
    const n = length(go);
    if (n > 1) go.forEach((v, i) => (go[i] = v / n));
    if (n > 0.05 || length(look) > 0.02 || brake) {
      if (trip) taken();
      circle = false;
      turning = null;
    }
    return { go, n: Math.min(1, n), look, quick, brake };
  }
  let pads = false;
  addEventListener('gamepadconnected', () => ((pads = true), U.wake()), { signal });

  /* ---- input: mouse and fingers ---- */
  // what a drag still has to do, and how it glides on afterwards. In pixels, except zoom (logarithm) and roll (radians)
  const todo = { x: 0, y: 0, px: 0, py: 0, zoom: 0, roll: 0 },
    glide = { x: 0, y: 0, px: 0, py: 0, zoom: 0, roll: 0 },
    look = [0, 0, 0], // turning speed from the keys
    fingers = new Map(); // id -> { x, y, sx, sy, b }
  let hold = null, // what a drag turns around: { item } or null for one's own head
    grip = null, // where a zoom goes to, in CSS pixels
    dragging = false,
    twist = 0,
    pace = []; // the last movements, for the glide: [time, what, amount]
  const add = (what, v) => {
    todo[what] += v;
    pace.push([performance.now(), what, v]);
    if (pace.length > 60) pace.splice(0, 30);
    U.wake();
  };
  function letGo() {
    const now = performance.now();
    for (const [t, what, v] of pace) if (now - t < 90) glide[what] += v / 0.09;
    pace = [];
  }
  const still = () => Object.keys(glide).forEach(k => (glide[k] = todo[k] = 0)),
    zoom = (v, at) => {
      grip = at;
      todo.zoom += v;
      hold = null;
      taken();
      U.wake();
    },
    where = e => {
      const b = canvas.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top];
    };
  /**
   * What a drag that begins now turns around: the chosen thing, or else the closest one, when it is near and in the picture.
   * Close above the ground and looking along it, one turns one's head instead.
   */
  function pivot() {
    const f = U.f;
    if (!f) return null;
    const v = ahead(),
      edge = Math.atan(Math.hypot(1, U.w / U.h) * Math.tan((cam.fov * Math.PI) / 360));
    for (const item of [U.chosen, f.room.item]) {
      const s = seen(item, f);
      if (!s || !s.D) continue;
      const wide = Math.asin(Math.min(1, s.r / s.D)),
        off = Math.acos(limit(dot(v, s.c) / s.D, -1, 1)),
        near = item === U.chosen ? 7 : 2.5;
      if (s.D > near * U.viewing(item) * fit(item) || off > edge + wide * 0.5) continue;
      if (solid(item) && s.gap < s.r * 0.3 && off > wide - 0.45) continue;
      return item;
    }
    return null;
  }
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', e => {
    if (!active || locked()) return;
    const [x, y] = where(e);
    fingers.set(e.pointerId, { x, y, sx: x, sy: y, b: e.button, shift: e.shiftKey });
    still(); // a finger on the picture stops its glide
    pace = [];
    twist = 0;
    if (fingers.size === 1) {
      dragging = false;
      hold = e.button === 2 ? null : pivot();
    } else dragging = true;
  });
  canvas.addEventListener('pointermove', e => {
    if (locked()) {
      add('x', -e.movementX * 0.9);
      add('y', -e.movementY * 0.9);
      hold = null;
      if (e.movementX || e.movementY) taken();
      return;
    }
    const p = fingers.get(e.pointerId);
    if (!p) return;
    const [x, y] = where(e),
      dx = x - p.x,
      dy = y - p.y;
    if (!dragging) {
      if (Math.hypot(x - p.sx, y - p.sy) < 6) return;
      dragging = true;
      taken();
    }
    if (!p.caught) {
      p.caught = true;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
    }
    const [a, b] = [...fingers.values()];
    if (fingers.size >= 2 && (p === a || p === b)) {
      taken();
      const o = p === a ? b : a,
        l0 = Math.hypot(p.x - o.x, p.y - o.y),
        l1 = Math.hypot(x - o.x, y - o.y),
        a0 = Math.atan2(p.y - o.y, p.x - o.x),
        a1 = Math.atan2(y - o.y, x - o.x),
        da = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
      if (l0 > 12 && l1 > 12) {
        add('zoom', Math.log(l1 / l0) * 1.25);
        // a pinch is never quite straight, so a twist counts only when it is meant
        const was = twist;
        twist += da;
        if (Math.abs(twist) > 0.16) add('roll', Math.abs(was) > 0.16 ? da : twist - Math.sign(twist) * 0.16);
      }
      grip = [(x + o.x) / 2, (y + o.y) / 2];
      add('px', dx / 2);
      add('py', dy / 2);
    } else if (fingers.size === 1) {
      const pan = p.b === 1 || p.shift;
      add(pan ? 'px' : 'x', dx);
      add(pan ? 'py' : 'y', dy);
    }
    p.x = x;
    p.y = y;
  });
  function lift(id) {
    if (!fingers.delete(id)) return;
    if (dragging && fingers.size !== 1) letGo();
    pace = [];
    // the finger that stays goes on with a drag of its own
    if (fingers.size === 1) hold = pivot();
    if (!fingers.size) dragging = false;
  }
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => lift(e.pointerId));
  canvas.addEventListener('contextmenu', e => e.preventDefault()); // the right button turns the head
  canvas.addEventListener(
    'wheel',
    e => {
      if (!active) return;
      e.preventDefault();
      const d = limit(e.deltaY * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 400 : 1), -240, 240);
      // while one flies the wheel sets the speed; otherwise it brings closer what is under the pointer
      if (length(push) > 0.05 && !e.ctrlKey) F.gear = gear * Math.exp(-d / 260);
      else zoom(-d / (e.ctrlKey ? 60 : 330), locked() ? null : where(e));
      U.wake();
    },
    { passive: false },
  );
  const locked = () => document.pointerLockElement === canvas;

  /* ---- flights ---- */
  const been = [], // where one was before each flight
    chose = [null, null]; // what is chosen, and what was chosen before that
  let spot = null; // what one flew to last, and how far from it that ended: { item, D }
  U.on('choose', x => {
    if (x?.id !== chose[0]?.id) chose[1] = chose[0];
    chose[0] = x;
  });
  /** What is chosen belongs to where one is from now on, and not to a flight that is about to begin: one has come here with it. */
  const settle = () => (chose[1] = chose[0]);
  const distance = (x, d) => {
      const pl = x?.at(d);
      return pl ? length(rel(pl)) : Infinity;
    },
    /** So close that one is at it, and not only sees it. */
    close = (x, d) => !!x && distance(x, d) < 6 * Math.max(U.viewing(x), x.r || 0),
    /** One has come to a thing, or to where nothing is. */
    stand = (item, d) => {
      settle();
      spot = item ? { item, D: distance(item, d) } : null;
    },
    stands = d => !!spot && Math.abs(distance(spot.item, d) / spot.D - 1) < 0.25;
  /** What moves the camera along, or will do so with the next picture. */
  function carrier(d) {
    const x = U.f?.room.item;
    return ride?.item || (solid(x) && distance(x, d) < reach(x) ? x : null);
  }
  /**
   * Writes down where one is, before a flight to something. What was chosen there belongs to it, or else what one is at: not what one
   * flies to, although a press or the search has chosen that already.
   */
  function note(to, d) {
    if (trip) return; // who changes his mind on the way has stood nowhere since the last note
    const item = carrier(d),
      pl = item?.at(d),
      here = stands(d) ? spot : null,
      was = U.chosen?.id === to.id ? chose[1] : U.chosen;
    been.push({
      item: pl ? item : null,
      off: pl && between(pl, cam.at),
      at: cam.at,
      q: cam.q.clone(),
      up,
      spot: here,
      chosen: close(was, d) ? was : here?.item || item || was,
    });
    if (been.length > 40) been.shift();
  }
  /** The person takes over: a flight, a turn or a circle ends where it is, and what is left of the movement fades. */
  function taken() {
    U.emit('taken');
    circle = false;
    turning = null;
    if (trip) finish(false);
  }
  function finish(ok) {
    const t = trip;
    trip = null;
    U.target = null;
    if (!t) return;
    settle();
    if (!ok && t.back) been.push(t.back); // he did not get there, so that is still where he was before
    righting = ok && !turning ? 0 : 4;
    if (!ok && fast > 0) {
      // go on in the same direction and slow down softly
      const v = V(...way).applyQuaternion(cam.q.clone().invert());
      push = [v.x, v.y, v.z];
      lv = Math.log(fast);
    }
    if (ok) {
      push = [0, 0, 0];
      up = t.up || up;
      rolled = false;
      if (t.back) spot = t.back.spot;
      else stand(t.item, U.f?.d ?? U.days());
      if (t.item) U.emit('arrive', t.item);
    }
    t.done(ok);
  }
  /** On a narrow screen things need more distance to be seen whole. still: only right from one place, like a constellation. */
  const fit = item => (item?.still ? 1 : limit((0.8 * (U.h || 1)) / (U.w || 1), 1, 1.8));
  /** The star that lights an item: the one it belongs to, or the one that is near. */
  function lamp(item, d) {
    for (let x = item, i = 0; x && i < 5; i++) {
      if (x.kind === 'star' && x !== item) return x.at(d);
      x = x.parent && U.items.find(x.parent);
    }
    const at = item.at(d);
    return item.id !== U.sun.id && item.kind !== 'star' && length(between(at, U.sun.place)) < 0.05 * PC ? U.sun.place : null;
  }
  const parent = item => {
    const p = item?.parent && U.items.find(item.parent);
    return p && p !== item && solid(p) ? p : null;
  };
  /** Where the camera stands at the end of a flight: { off: from the middle of the item, up }. */
  function view(item, d, { far, from, up: u } = {}) {
    const at = item.at(d),
      here = unit(between(at, cam.at), [0.25, -1, 0.35]),
      sun = lamp(item, d),
      big = parent(item),
      bp = big?.at(d),
      low = bp && length(between(bp, at)) < big.r * 3,
      out = low && unit(between(bp, at)),
      // a constellation is seen from the Sun, but not from inside of it
      dist = far || U.viewing(item) * fit(item) - (item.still ? 3 * AU : 0);
    let v = from || (typeof item.from === 'function' ? item.from(d) : item.from);
    if (v) v = unit(v);
    else {
      v = here;
      if (sun) {
        // the lit side, turned towards where one comes from, so that light and shade give it a shape
        const s = unit(between(at, sun)),
          off = Math.acos(limit(dot(s, here), -1, 1)),
          most = 0.8;
        if (off > most) {
          const across = unit(plus(here, s, -dot(here, s)), unit(cross(s, NORTH), [1, 0, 0]));
          v = unit(
            plus(
              s.map(x => x * Math.cos(most)),
              across,
              Math.sin(most),
            ),
          );
        }
      }
      if (low)
        v = unit(plus(v, out, 0.9)); // from above, with the large one behind it
      else if (Math.abs(v[2]) < 0.24) v = unit([v[0], v[1], (v[2] < -0.02 ? -1 : 1) * 0.24]); // not exactly from the side: rings, orbits
    }
    let off = v.map(x => x * dist);
    if (big) {
      // not inside the large one, nor behind it
      const b = between(bp, at),
        p = plus(b, off),
        n = length(p),
        min = big.r * 1.02 + Math.min(dist, big.r) * 0.1;
      if (n < min)
        off = plus(
          p.map(x => (x / n) * min),
          b,
          -1,
        );
    }
    return { off, up: unit(u || (typeof item.up === 'function' ? item.up(d) : item.up) || (low ? out : NORTH)) };
  }
  /**
   * Starts a flight. goal: { item, at(d): place of the camera on a day, up, b: free space there }, and on the way back also { q: the way
   * to look, beside: what stays below, back: the note of it }.
   */
  function set(goal) {
    if (trip) finish(false);
    const f = U.f,
      d = f?.d ?? U.days(),
      S = carrier(d),
      sp = S?.at(d),
      off = sp ? between(sp, cam.at) : null,
      coast = way.map(v => v * fast),
      drift = [0, 0, 0],
      fixed = cam.at,
      start = day => {
        const p = S?.at(day);
        return p ? place(p.a, plus(plus(p.p, off), drift)) : place(fixed.a, plus(fixed.p, drift));
      },
      T = goal.item,
      a = Math.max(f?.room.km && f.room.km < 1e23 ? f.room.km : AU, 0.001);
    // what one goes around: what one is at, what that belongs to, what the goal belongs to, the goal
    const chain = [],
      put = (item, how) => {
        if (item && solid(item) && item.at(d) && !chain.some(m => m.item === item))
          chain.push({ item, r: item.r, at: item.at.bind(item), how });
        else if (item && how && chain.length && chain.at(-1).item === item) chain.at(-1).how = how;
      },
      e = goal.at(d),
      s = start(d),
      hugs = (p, pl) => p && p.at(d) && length(between(p.at(d), pl)) < p.r * 12,
      ps = parent(S),
      pt = parent(T),
      walls = [];
    put(S, ps && (ps === T || hugs(ps, s)) ? 'x' : pt === S && S ? 'y' : 'm');
    if (hugs(ps, s)) put(ps, pt === ps ? 'y' : 'm');
    if (hugs(pt, e) && pt !== S) put(pt, 'y');
    put(T);
    for (const w of [ps, pt, parent(ps), parent(pt), U.items.find('sun'), f?.room.item])
      if (w && solid(w) && !chain.some(m => m.item === w) && !walls.some(m => m.item === w)) {
        const keep = Math.min(
          w.kind === 'star' ? w.r * 25 : w.r * 2.5,
          ...[s, e].map(p => 0.8 * length(between(w.at(d) || FARAWAY, p))),
        );
        walls.push({ item: w, r: w.r, keep, at: w.at.bind(w) });
      }
    const way_ = route({ d, start, end: goal.at, mids: chain, walls, a, b: goal.b });
    drift.splice(0, 3, ...coast.map(v => v * COAST)); // where the rest of the earlier movement will lead
    const head = heads(way_, goal, d);
    drift.fill(0);
    trip = { ...goal, route: way_, t: 0, drift, coast, chain, head };
    trip.promise = new Promise(r => (trip.done = r));
    U.target = T || null;
    turning = null;
    circle = false;
    still();
    held = 0;
    U.emit('leave', T || null);
    U.wake(way_.T * 1000 + 500);
    return trip.promise;
  }
  /**
   * How the head turns on a flight, worked out as it begins, and from its end: there the goal is in the middle and stands upright.
   * From that picture backwards the look follows the goal, and it only rolls along gently. Nobody can say what is upright while the
   * goal passes straight above, and who tries to stay so is whirled around there. What is missing at the start, the turn towards the
   * goal and the roll in one, is made up with what the other movement leaves of HEAD.
   * Gives { d: the day it is for, h: seconds from one to the next, q: the ways to look }.
   */
  function heads(way, goal, d) {
    const { T } = way,
      n = Math.ceil(T / 0.05),
      h = T / n,
      soft = t => smooth(-0.1, 0.7, t), // nothing begins with a jerk
      now = cam.q.clone(),
      was = up,
      q = [],
      by = [0],
      to = goal.item ? t => unit(between(way.at(t, d).at, goal.item.at(d))) : homeward(goal, d, T);
    if (goal.up) up = goal.up;
    cam.q.copy(goal.q || U.facing(to(T), up));
    q[n] = cam.q.clone();
    for (let i = n - 1, pace = 0; i >= 0; i--) {
      // at first most of it belongs to the turn of the head, later it may all be for the goal
      pace = Math.min(pace + 9 * h, (i < n / 2 ? 0.7 : 0.92) * HEAD * soft(i * h));
      pace = Math.min(pace, (aim(to(i * h), ease(h, 0.1), pace * h) * ease(h, 0.1)) / h);
      straighten(h, 0.2 * HEAD * h * Math.min(soft(i * h), soft((n - i) * h)));
      q[i] = cam.q.clone();
      by[i + 1] = q[i].angleTo(q[i + 1]);
    }
    cam.q.copy(now);
    up = was;
    const miss = q[0].clone().invert().multiply(now),
      ax = V(miss.x, miss.y, miss.z).multiplyScalar(miss.w < 0 ? -1 : 1);
    let left = 2 * Math.atan2(ax.length(), Math.abs(miss.w));
    ax.normalize();
    for (let i = 0; i <= n; i++) {
      const t = i * h;
      if (i) left -= limit(HEAD * h * soft(t) - by[i], 0, left * ease(h, Math.min(0.18, (T - t) / 3 + 1e-3)));
      q[i].multiply(turnBy.setFromAxisAngle(ax, left));
    }
    // no corners, where the goal sways to one side and then to the other
    for (let k = 0; k < 4; k++) for (let i = 1; i < n; i++) q[i].slerp(q[i - 1].clone().slerp(q[i + 1], 0.5), 0.5);
    return { d, h, q };
  }
  /** Where one looks on the way back: first where one flies, and then as one looked there. In a short time not all that far around. */
  function homeward(goal, d, T) {
    const end = V(0, 0, -1).applyQuaternion(goal.q),
      go = V(...unit(rel(goal.at(d)), [end.x, end.y, end.z])),
      a = end.angleTo(go),
      most = Math.min(a, 1.2 * Math.max(0, T - 1.5)),
      ax = a > 3.1 ? V(...up) : end.clone().cross(go).normalize(),
      from = Math.max(0, Math.min(0.45 * T, T - 0.9 * most));
    return t => {
      const v = end.clone().applyAxisAngle(ax, most * (1 - smooth(from, T, t)));
      return [v.x, v.y, v.z];
    };
  }
  function travel(f) {
    const t = trip;
    // what was left of an earlier movement fades while the new one begins
    if (length(t.coast) > 0) {
      for (let i = 0; i < 3; i++) t.drift[i] += t.coast[i] * f.dt;
      const k = Math.exp(-f.dt / COAST);
      t.coast = t.coast.map(v => (Math.abs(v * k) > 1e-6 ? v * k : 0));
    }
    t.t += f.dt;
    if (t.item && !t.item.at(f.d)) {
      U.say(t.item.lost || `Nobody knows where ${the(t.item.name)} is on this date.`);
      return finish(false);
    }
    const T = t.route.T,
      g = t.route.at(t.t, f.d),
      was = t.now;
    cam.at = g.at;
    t.now = g;
    if (length(t.coast) > 0) t.chain.forEach(m => keepOut(seen(m.item, f)));
    const D = t.route.way,
      step = was ? (was.X < 0.5 ? (g.X - was.X) * D : (was.Y - g.Y) * D) : 0;
    fast = Math.max(0, step) / f.dt;
    // where the way leads: from the last picture to this one, without what the things themselves moved
    const line = between(t.route.at(Math.max(0, t.t - Math.max(f.dt, 0.02)), f.d).at, t.route.at(t.t, f.d).at);
    if (length(line) > 0) way = unit(line);
    // how much of a rush it is, seen from both ends, and whether one looks where one flies
    const here = Math.min(g.X * D + t.route.a, g.Y * D + t.route.b);
    if (t.up)
      up = unit(
        plus(
          up.map(v => v * (1 - ease(f.dt, 0.9))),
          t.up,
          ease(f.dt, 0.9),
        ),
        t.up,
      );
    const { d, h, q } = t.head,
      i = Math.min(Math.floor(t.t / h), q.length - 2),
      look = q[i].clone().slerp(q[i + 1], Math.min(1, t.t / h - i));
    // what the things themselves have moved since that day
    if (t.item && f.d !== d) {
      const then = unit(between(t.route.at(t.t, d).at, t.item.at(d)));
      look.premultiply(turnBy.setFromUnitVectors(V(...then), V(...unit(rel(t.item.at(f.d))))));
    }
    cam.q.rotateTowards(look, HEAD * f.dt);
    t.rush = smooth(0.2, 0.9, fast / here) * smooth(0.5, 0.95, dot(way, ahead()));
    if (t.t >= T) {
      // while time runs fast the goal may have whirled around so quickly that the head comes after it
      if (t.item && cam.q.angleTo(look) > 0.01) turning = t.item;
      else cam.q.copy(look);
      fast = 0;
      if (t.item) board(t.item, f, true);
      else if (t.beside) board(t.beside, f, true);
      finish(true);
    }
  }

  /* ---- one step ---- */
  /** How fast one flies: the free space ahead, times what keys and wheel ask for. */
  function wanted(f, w, dir) {
    const k = limit(RATE * gear * (1 + 1.1 * smooth(0.4, 4, held)) * (1 + 2.6 * w.quick) * (w.brake ? 0.06 : 1), 1e-4, 6),
      // the longer one holds the key, the faster it gets, unless something is ahead
      free = w.brake ? 0 : limit((w.quick ? 1.5 : 0.7) * Math.max(0, held - (w.quick ? 0.6 : 1.4)), 0, 18);
    let v = Math.log(limit(f.room.km, 1e-3, 3e22) * k) + free;
    for (const item of [f.room.item, U.chosen !== f.room.item ? U.chosen : null]) {
      const s = item && seen(item, f);
      if (!s || !s.D) continue;
      const near = item === f.room.item ? f.room.km : s.gap,
        off = Math.acos(limit(dot(dir, s.c) / s.D, -1, 1)) - Math.asin(Math.min(1, s.r / s.D)),
        open = smooth(0.1, item === f.room.item ? 0.8 : 0.35, off);
      v = Math.min(v, Math.log(Math.max(near, 1e-3) * k) + (open < 1 ? free * open : 60));
    }
    // the edge of all that can be seen, with room to look at it from outside
    const out = parsecs(cam.at),
      r = length(out);
    if (r > EDGE / 9 && dot(out, dir) > 0) v = Math.min(v, Math.log(Math.max(EDGE - r, 1) * PC * k));
    return Math.min(v, Math.log(FAR));
  }
  function manual(f) {
    const w = wish(),
      dt = f.dt,
      pull = length(push);
    // turning by keys
    for (let i = 0; i < 3; i++) look[i] += (w.look[i] * (i === 2 ? 1 : 1.15) - look[i]) * ease(dt, 0.1);
    if (Math.abs(look[0]) + Math.abs(look[1]) > 1e-3) turn(look[0] * dt, look[1] * dt);
    if (Math.abs(look[2]) > 1e-3) roll(look[2] * dt);
    // flying
    for (let i = 0; i < 3; i++) push[i] += (w.go[i] - push[i]) * ease(dt, w.n > 0.02 ? 0.16 : w.brake ? 0.1 : 0.26);
    held = w.n > 0.02 && !w.brake ? held + dt : Math.max(0, held - dt * 5);
    if (w.n > 0.02) settle(); // by hand one takes along what is chosen
    if (length(push) > 1e-4) {
      const dir = unit(world(push)),
        to = wanted(f, w, dir);
      if (pull < 0.02) lv = to - 1.2;
      // it may get faster only so quickly, and less so among the stars, or one would be out of the galaxy before one has seen it;
      // but it gives way at once when something comes close
      const by = (to - lv) * ease(dt, to > lv ? 0.3 : 0.07);
      lv += w.n > 0.02 ? Math.min(by, (6.5 - 3.3 * smooth(27, 32, lv)) * dt) : Math.min(by, 0);
      fast = Math.exp(lv) * Math.min(1, length(push));
      way = dir;
      // among planets no picture may be so far from the last one that something in between is missed on a slow device
      if (f.room.km < 1e11) fast = Math.min(fast, Math.max(f.room.km, 1e-3) / 2 / dt);
      const go = dir.map(v => v * fast * dt);
      // no single step may lead through something
      const s = seen(f.room.item, f);
      if (s && solid(s.item)) {
        const h = Math.max(f.room.km, 0),
          into = dot(go, s.c) / s.D;
        if (into > h * 0.6) go.forEach((v, i) => (go[i] = v * Math.max(0.05, (h * 0.6) / into)));
        // who keeps flying at the ground is told what it is and how to go on, once for each visit
        stuck = h < limit(s.r * 0.002, 0.0005, 3) * 1.6 && into > 0.6 * length(go) ? stuck + dt : 0;
        if (h > s.r) landed = null;
        if (stuck > 1.2 && landed !== s.item.id) {
          landed = s.item.id;
          U.say(`This is the surface of ${the(s.item.name)}. Fly backwards to leave it, or look up and fly on.`);
        }
      }
      shift(go);
      busy = 1;
    } else {
      push = [0, 0, 0];
      fast = 0;
    }
    drags(f);
  }
  function roll(a) {
    rolled = true;
    rotate(axis(2), a);
    up = axis(1);
  }
  function drags(f) {
    const dt = f.dt,
      k = ease(dt, 0.045),
      get = what => {
        const v = todo[what] * k + glide[what] * dt;
        todo[what] *= 1 - k;
        glide[what] *= Math.exp(-dt / 0.3);
        if (Math.abs(todo[what]) < 1e-5) todo[what] = 0;
        if (Math.abs(glide[what]) < 1e-3) glide[what] = 0;
        return v;
      },
      x = get('x'),
      y = get('y'),
      px = get('px'),
      py = get('py'),
      z = get('zoom'),
      r = get('roll'),
      css = f.px * (U.h / f.h); // CSS pixels in a radian
    if (x || y || px || py || z || r) busy = 1;
    if (x || y) {
      const s = hold && seen(hold, f);
      if (s) {
        // the ground stays under the finger; further away half a turn is a drag across the picture
        const g = Math.min(Math.max(s.gap, s.r * 1e-4) / (Math.max(s.r, 1e-9) * css), 3.6 / Math.min(U.w, U.h));
        turn(-x * g, -y * g, s.at);
      } else turn(x / css, y / css);
    }
    if (r) roll(r);
    if (px || py || z) {
      const item = fingers.size || glide.zoom || glide.px || glide.py ? hold || pivot() : pivot(),
        s = item && seen(item, f),
        space = limit(s ? s.gap : f.room.km, 1e-4, 3e22);
      if (px || py) {
        const low = s && solid(item) && s.gap < s.r * 0.35 ? smooth(0.35, 0.1, s.gap / s.r) : 0;
        shift(world([(-px / css) * space, (py / css) * space * (1 - low), 0]));
        if (low) turn(0, (-py / css) * 1.3 * low); // near the ground two fingers tilt the view up to the horizon, as on maps
      }
      if (z) {
        const to = grip ? ray(...grip) : ahead(),
          by = z > 0 ? 1 - Math.exp(-z) : Math.exp(-z) - 1;
        shift(to.map(v => v * space * by * Math.sign(z)));
      }
    }
  }
  /** Near a planet what is up turns slowly to straight up from the ground, as long as one moves. */
  function horizon(f) {
    if (rolled || !busy) return;
    const s = level && !trip && seen(f.room.item, f),
      low = s && solid(s.item) && s.r > 100 ? 1 - smooth(0.12, 0.7, f.room.km / s.r) : 0,
      out = low ? unit(s.c.map(v => -v)) : NORTH;
    up = unit(plus(up, out, (low ? 1.6 * low : 0.25) * f.dt), out);
    if (low) straighten(f.dt * 1.6 * low);
  }
  function step(f) {
    // somebody else moved the camera: begin anew from there
    if (last && (last.p !== cam.at.p || last.a !== cam.at.a) && !same(cam.at, last)) fresh(f.d);
    busy = 0;
    carry(f);
    sound(f);
    const flew = !!trip;
    if (flew) {
      // a look with the controller may have ended it just now
      if (length(wish().go) < 0.02 && trip) travel(f);
      busy = 1;
    }
    if (!trip) {
      manual(f);
      if (turning && !flew) {
        const pl = turning.at(f.d);
        busy = 1;
        straighten(f.dt * 2, 0.35 * HEAD * f.dt);
        if (!pl || aim(unit(rel(pl)), ease(f.dt, 0.22), 0.9 * HEAD * f.dt) < 1e-3) turning = null;
      }
      if (righting > 0 && !flew) {
        righting = rolled || Math.abs(straighten(f.dt * 2, 0.35 * HEAD * f.dt)) < 1e-3 ? 0 : righting - f.dt;
        busy = 1;
      }
      const round = circle && U.chosen && seen(U.chosen, f);
      circling += ((round ? 1 : 0) - circling) * ease(f.dt, 1.2);
      if (round && round.D < 60 * U.viewing(U.chosen)) {
        rotate(up, 0.055 * circling * f.dt, round.at);
        U.wake();
      }
      if (!flew) horizon(f); // a flight ends with exactly the picture it was meant to end with
      // never inside anything, also when a planet comes along while time runs fast
      keepOut(seen(f.room.item, f));
      if (U.chosen && U.chosen !== f.room.item) keepOut(seen(U.chosen, f));
    }
    if (busy) U.wake(1200);
    last = cam.at;
    motion(f);
  }
  const same = (a, b) => length(between(a, b)) <= 1e-9 * (length(a.p) + length(b.p) + length(plus(a.a.at, b.a.at, -1)) * PC);
  function fresh(d) {
    if (trip) finish(false);
    still();
    push = [0, 0, 0];
    fast = 0;
    held = 0;
    warp = 0;
    righting = 0;
    rolled = false;
    up = NORTH;
    ride = null;
    if (U.chosen && solid(U.chosen)) board(U.chosen, { d }, true);
    stand(close(U.chosen, d) ? U.chosen : null, d);
    U.post.settle?.();
    last = cam.at;
  }
  // a jump ends where a flight would, if the item says from where it looks best;
  // and time may run fast: what one jumped to must not be gone by the next picture
  const jump = U.jump;
  U.jump = (id, opts = {}) => {
    if (trip) finish(false);
    const item = typeof id === 'string' ? U.items.find(id) : id,
      d = U.days(),
      best = v => (typeof v === 'function' ? v(d) : v),
      to = { ...opts, from: opts.from || best(item?.from), up: opts.up || best(item?.up) };
    if (item?.still) to.far ||= item.view - 3 * AU;
    const ok = jump(item, to);
    if (ok) {
      fresh(U.days());
      stand(U.chosen, U.days());
      up = unit(to.up || NORTH);
    }
    return ok;
  };
  /** What the pictures need to know about the movement. */
  function motion(f) {
    const c = fast / C,
      rush = trip ? trip.rush || 0 : smooth(0.35, 1.6, fast / Math.max(f.room.km, 1e-3)),
      to = calm.matches || c < 1 ? 0 : smooth(1.4, 6.2, Math.log10(c)) * rush;
    warp += (to - warp) * ease(f.dt, to > warp ? 0.28 : 0.22);
    if (warp < 1e-4 && !to) warp = 0;
    U.u.uWarp.value = warp;
    const v = V(...way).applyQuaternion(cam.q.clone().invert());
    if (fast > 0 || warp > 0) U.u.uFlow.value.copy(v);
    else U.u.uFlow.value.set(0, 0, 0);
    U.u.uStep.value = fast / 60 / PC; // always as if in a sixtieth of a second, or what one flies to would fade on slow devices
    cam.v = way.map(x => x * fast);
    F.move = { dir: way, kms: fast, rush: fast / Math.max(f.room.km, 1e-3), warp };
    speed.kms = fast;
    speed.c = c;
    speed.text = speedText(fast);
    // a wider view at high speed, and a taller one on a narrow screen
    const wide = limit((0.72 * U.h) / U.w, 1, 1.35),
      base = (Math.atan(Math.tan((55 * Math.PI) / 360) * wide) * 360) / Math.PI;
    cam.fov = base + 9 * smooth(0, 1, warp);
    if (warp > 0) U.wake(600);
  }

  /* ---- for the others ---- */
  const find = x => (typeof x === 'string' ? U.items.find(x) : x);
  const F = {
    step,
    move: { dir: way, kms: 0, rush: 0, warp: 0 },
    active(yes) {
      active = yes;
      if (yes) return;
      drop();
      still();
      push = [0, 0, 0];
      if (locked()) document.exitPointerLock();
    },
    /**
     * Flies to an item and gives back a promise: true when it got there, false when the person took over or it has no place now.
     * opts: far (km from its middle), from (direction from the thing to the camera), up.
     */
    async to(id, opts = {}) {
      const item = find(id),
        d = U.f?.d ?? U.days();
      if (!item?.at(d)) return false;
      const v = view(item, d, opts);
      note(item, d);
      if (trip) finish(false);
      U.choose(item);
      const goal = {
        item,
        up: v.up,
        at: day => {
          const p = item.at(day) || item.at(d);
          return place(p.a, plus(p.p, v.off));
        },
        b: solid(item) ? Math.max(length(v.off) - item.r, item.r * 0.05) : length(v.off) * 0.3,
      };
      if (calm.matches) return there(goal, d);
      return set(goal);
    },
    /** Back to where one was before the last flight. */
    async back() {
      const b = been.pop(),
        d = U.f?.d ?? U.days();
      if (!b) return false;
      if (trip) trip.back = null; // twice quickly is two places back
      const at = day => {
        const p = b.item?.at(day);
        return p ? place(p.a, plus(p.p, b.off)) : b.at;
      };
      const goal = {
        at,
        q: b.q,
        up: b.up,
        beside: b.item,
        back: b,
        b: b.item ? Math.max(length(b.off) - b.item.r, 1e-3) : AU,
      };
      if (calm.matches) return there(goal, d);
      U.choose(b.chosen); // from now on all words are about where one is going
      return set(goal);
    },
    get canBack() {
      return been.length > 0;
    },
    stop() {
      taken();
      still();
    },
    get flying() {
      return !!trip;
    },
    /** Turns towards an item without moving. */
    look(id) {
      taken();
      turning = find(id) || null;
      rolled = false;
      U.wake();
    },
    /** Circles the chosen thing slowly until the person takes over. */
    orbit(yes) {
      circle = !!yes;
      U.wake();
    },
    get orbiting() {
      return circle;
    },
    /** A joystick on the screen: -1 to 1, x to the right and y forward. */
    stick(x, y) {
      stick = [limit(x || 0, -1, 1), limit(y || 0, -1, 1)];
      if (x || y) taken();
      U.wake();
    },
    /** Closer to what is at a point of the picture (CSS pixels on the canvas). */
    nearer(x, y) {
      taken();
      grip = x === undefined ? null : [x, y];
      hold = null;
      glide.zoom = 1.3 / 0.3;
      U.wake();
    },
    /** Looks around with the mouse without holding a button. Escape ends it. */
    free(yes) {
      if (yes)
        return void canvas
          .requestPointerLock?.()
          ?.catch?.(() => U.say('This browser does not let the mouse look around freely right now.'));
      if (locked()) document.exitPointerLock();
    },
    get locked() {
      return locked();
    },
    level: yes => (yes === undefined ? level : ((level = !!yes), (rolled &&= !yes), U.wake())),
    get gear() {
      return gear;
    },
    set gear(v) {
      gear = limit(+v || 1, 1 / 64, 64);
      U.emit('gear', gear);
    },
    distance: pl => length(rel(pl)),
    close,
    /** For tests: what is going on inside. */
    get state() {
      return {
        warp,
        held,
        ride: ride?.item?.id || null,
        trip: trip && { t: trip.t, T: trip.route.T, id: trip.item?.id },
        up,
        rolled,
      };
    },
  };
  /** For people who asked their device for less movement: the new place appears through the old one. */
  async function there(goal, d) {
    U.emit('leave', goal.item || null);
    U.post.through?.(500);
    cam.at = goal.at(d);
    if (goal.back) U.choose(goal.back.chosen);
    const see = goal.item && rel(goal.item.at(d));
    if (goal.q) cam.q.copy(goal.q);
    else cam.q.copy(U.facing(see, goal.up));
    push = [0, 0, 0];
    fast = 0;
    up = goal.up || NORTH;
    rolled = false;
    last = cam.at;
    board(goal.item || goal.beside, { d }, true);
    stand(goal.item, d);
    if (goal.back) spot = goal.back.spot;
    U.post.settle?.();
    U.wake();
    if (goal.item) U.emit('arrive', goal.item);
    return true;
  }
  U.goTo = (id, opts) => F.to(id, opts);
  return F;
}
