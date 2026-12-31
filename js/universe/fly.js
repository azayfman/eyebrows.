// Flying. A first version; see docs/universe.md for what it will become.
import { between, length } from './space.js';

export function makeFly(U) {
  const keys = new Set(),
    { THREE } = U;
  U.u.uStep = { value: 0 }; // parsecs flown in one picture
  let active = false;
  addEventListener('keydown', e => {
    if (!active || e.target.closest?.('input, select, textarea, dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!/^Key[WASDQE]$|^Shift/.test(e.code)) return;
    keys.add(e.code);
    U.wake();
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  const step = f => {
    const go = new THREE.Vector3(
      keys.has('KeyD') - keys.has('KeyA'),
      keys.has('KeyE') - keys.has('KeyQ'),
      keys.has('KeyS') - keys.has('KeyW'),
    );
    if (!go.lengthSq()) return;
    const v = f.room.km * (keys.has('ShiftLeft') ? 3 : 0.7) * f.dt;
    go.normalize().applyQuaternion(U.cam.q);
    U.cam.at.p = U.cam.at.p.map((x, i) => x + go.getComponent(i) * v);
    U.wake();
  };
  return {
    step,
    active: yes => ((active = yes), yes || keys.clear()),
    /** Flies to an item and gives back a promise: true when it got there, false when the person took over. */
    async to(item, opts) {
      return U.jump(item, opts);
    },
    distance: pl => length(between(U.cam.at, pl)),
  };
}
