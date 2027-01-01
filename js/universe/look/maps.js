// Pictures of whole bodies in several sizes: a small one at once, larger ones when one gets close, and back again when one has left.
import * as THREE from '../../../vendor/three.mjs';
import { lasting } from '../kept.js';

const pieces = { 1: [1, 1], 2: [1, 1], 4: [2, 1], 8: [4, 2] };

/** An empty texture for a picture of the whole body, to be filled piece by piece. */
export function blank(U, w, h, format = THREE.RGBAFormat) {
  const t = new THREE.DataTexture(null, w, h, format, THREE.UnsignedByteType);
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = Math.min(U.q.phone ? 4 : 8, U.renderer.capabilities.getMaxAnisotropy());
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.source.dataReady = false; // three.js makes room for it but has nothing to send yet
  t.needsUpdate = true;
  U.renderer.initTexture(t);
  t.source.dataReady = true;
  return t;
}
const grey1 = new Map();
/** One flat colour, for as long as there is no picture. */
export function flat(rgb) {
  const k = rgb.join();
  if (!grey1.has(k)) {
    const t = lasting(new THREE.DataTexture(new Uint8Array([...rgb, 255]), 1, 1));
    t.needsUpdate = true;
    grey1.set(k, t);
  }
  return grey1.get(k);
}
const nextPicture = U => new Promise(r => (U.wake(200), setTimeout(r, U.f?.settle ? 0 : 12)));

/**
 * o: { name, top: widest picture in 1024 texels, grey: only light and dark, colour: before anything is there, v: version of the file }.
 * uniforms: { [as + 0], [as + 1], [as + 'Mix'] }: the picture before, the picture now, and how far the change has come.
 */
export function mapSet(U, o, as = 'uMap') {
  const uniforms = { [as + 0]: { value: flat(o.colour) }, [as + 1]: { value: flat(o.colour) }, [as + 'Mix']: { value: 1 } },
    A = uniforms[as + 0],
    B = uniforms[as + 1],
    mix = uniforms[as + 'Mix'],
    limit = Math.min(o.top || 8, U.q.tex / 1024),
    drop = t => t && t !== small && t.image.width > 1 && t.dispose();
  let have = 0, // the size that is shown
    due = 0, // the size that is on its way
    small = null,
    bored = 0,
    again = 0,
    dead = false;
  async function get(k, rank) {
    due = k;
    const [nx, ny] = pieces[k],
      w = k * 1024,
      size = w / nx;
    let t;
    try {
      for (let i = 0; i < nx * ny; i++) {
        const file =
            k === 1 ? `${o.core === false ? 'planets/' : 'core/planets-'}${o.name}-1.webp` : `planets/${o.name}-${k}-${i}.webp`,
          bitmap = await createImageBitmap(new Blob([await U.load(file + (o.v ? '?v=' + o.v : ''), 'buffer', rank)]), {
            colorSpaceConversion: 'none',
            premultiplyAlpha: 'none',
          });
        // each piece goes to the graphics chip in a picture of its own, so that nothing stutters
        await nextPicture(U);
        if (dead) return t?.dispose();
        t ??= blank(U, w, w / 2, o.grey ? THREE.RedFormat : THREE.RGBAFormat);
        const src = new THREE.Texture(bitmap);
        src.colorSpace = THREE.NoColorSpace;
        t.generateMipmaps = i === nx * ny - 1;
        U.renderer.copyTextureToTexture(src, t, null, new THREE.Vector2((i % nx) * size, Math.floor(i / nx) * size));
        t.generateMipmaps = true;
        bitmap.close();
      }
      show(t, k);
      if (k === 1) small = t;
    } catch (e) {
      again = performance.now() + 15000;
      t?.dispose();
      if (U.f) console.warn('universe map', o.name, k, e.message);
    } finally {
      due = 0;
    }
  }
  function show(t, k) {
    if (A.value !== B.value) drop(A.value);
    A.value = B.value;
    B.value = t;
    mix.value = have ? 0 : 1;
    have = k;
    U.wake(900);
  }
  return {
    uniforms,
    /** px: how many drawn pixels one turn round the body is long. 0: nothing is needed now. */
    update(px, f) {
      if (mix.value < 1) {
        mix.value = Math.min(1, mix.value + f.dt * 1.6);
        if (mix.value === 1) {
          drop(A.value);
          A.value = B.value;
        }
        U.wake(300);
      }
      if (due || performance.now() < again || (px < 6 && have < 2)) return;
      const rank = px > 60 ? 'now' : 'next'; // what one looks at goes before everything else
      if (!have) return void get(1, rank);
      let k = 1;
      while (k < limit && k * 1024 < px * 0.75) k *= 2;
      if (k > have) {
        bored = 0;
        // from the small one straight to what is needed
        get(k, rank);
      } else if (k < have / 2 || (k === 1 && have > 1)) {
        // no longer close: gives the room back after a while
        if ((bored += f.dt) > U.keep(12) && small) (show(small, 1), (bored = 0));
      } else bored = 0;
    },
    /** Width of what is shown now, in texels. */
    width: () => Math.max(1, have) * 1024,
    ready: () => have > 0,
    settled: () => !due && mix.value === 1,
    dispose() {
      dead = true;
      if (A.value !== B.value) drop(A.value);
      drop(B.value);
      small?.dispose();
    },
  };
}

/** Heights and slopes of a body: { v: heights in steps, s: slopes, w, h }. */
export const loadRelief = (U, o) =>
  U.files.beside(
    new Promise((ok, no) => {
      const w = new Worker(new URL('./relief-worker.js', import.meta.url));
      U.life.signal.addEventListener('abort', () => w.terminate());
      w.onmessage = e => (w.terminate(), e.data.error ? no(new Error(e.data.error)) : ok({ ...e.data, w: o.w, h: o.w / 2 }));
      w.onerror = e => (w.terminate(), no(new Error(e.message || 'heights')));
      w.postMessage({
        url: new URL(`../../../data/universe/planets/${o.file}`, import.meta.url).href,
        w: o.w,
        h: o.w / 2,
        step: o.step,
        r: o.r,
        reach: o.reach,
      });
    }),
  );
/** Height in km at a direction on the map, smooth between the points of the map. */
export function heightAt({ v, w, h }, step, n) {
  const x = (Math.atan2(n[1], n[0]) / (2 * Math.PI) + 0.5) * w - 0.5,
    y = (0.5 - Math.atan2(n[2], Math.hypot(n[0], n[1])) / Math.PI) * h - 0.5,
    ix = Math.floor(x),
    iy = Math.floor(y),
    c = t => [
      ((2 - t) * t - 1) * t * 0.5,
      ((3 * t - 5) * t * t + 2) * 0.5,
      ((4 - 3 * t) * t + 1) * t * 0.5,
      (t - 1) * t * t * 0.5,
    ],
    a = c(x - ix),
    b = c(y - iy);
  let s = 0;
  for (let j = 0; j < 4; j++) {
    const row = Math.min(h - 1, Math.max(0, iy + j - 1)) * w;
    s +=
      b[j] *
      (a[0] * v[row + ((ix - 1 + w) % w)] +
        a[1] * v[row + ((ix + w) % w)] +
        a[2] * v[row + ((ix + 1 + w) % w)] +
        a[3] * v[row + ((ix + 2 + w) % w)]);
  }
  return (s * step) / 1000;
}
