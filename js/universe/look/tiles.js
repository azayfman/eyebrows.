// Maps that sharpen while one approaches. NASA offers the maps of many bodies cut into tiles, each level twice as fine as the one before.
// Around the place one is above, every level keeps a window of its map in one layer of a texture. The window rolls: when one moves on, new
// tiles take the place of those that were left behind. The surface shader lays the levels over each other, so there are no edges between
// tiles, a missing one shows the coarser level below, and a new one fades in.
import * as THREE from '../../../vendor/three.mjs';
import { lasting } from '../kept.js';

/** For the fragment shader: tiled(colour, lon, lat, du) lays the levels over a colour. du: size of a drawn pixel, in turns round the body. */
export const TILED = /* glsl */ `
uniform highp sampler2DArray uTiles;
uniform vec4 uWin[TILE_LEVELS];   // middle of the window in texels, texels round the body, how much of the level is wanted (0: nothing there)
uniform vec4 uTileSize;           // width of a window in texels, half of what it surely holds, first level that only holds light and dark, 0
float gTile;                      // how large a texel of the finest level is that is there, in turns
vec3 tiled(vec3 c, float u, float v, float du){
  for (int i = 0; i < TILE_LEVELS; i++) {
    vec4 w = uWin[i]; if (w.w <= 0.) continue;
    float px = du * w.z, k = w.w * (1. - smoothstep(1.3, 2.6, px)); if (k <= 0.) break;
    vec2 d = vec2((fract(u - w.x / w.z + .5) - .5) * w.z, v * w.z - w.y), e = abs(d);
    k *= 1. - smoothstep(.8, 1., max(e.x, e.y) / uTileSize.y); if (k <= 0.) continue;
    vec4 t = textureLod(uTiles, vec3((w.xy + d) / uTileSize.x, float(i)), 0.);
    float a = t.a * k;
    if (float(i) >= uTileSize.z) c *= mix(1., clamp(t.r / max(t.a, .001) * 2., .2, 1.9), a * .8);
    else c = mix(c, tileTone(t.rgb / max(t.a, .001), c), a);
    gTile = mix(gTile, 1. / w.z, a);
  }
  return c;
}
`;

const cam = new THREE.Camera(),
  scene = new THREE.Scene(),
  quad = new THREE.Mesh(
    lasting(new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0)),
    lasting(
      new THREE.ShaderMaterial({
        uniforms: { a: { value: null }, box: { value: new THREE.Vector4() }, k: { value: 1 }, grey: { value: 0 } },
        vertexShader:
          'uniform vec4 box; varying vec2 vUv; void main(){ vUv = position.xy; gl_Position = vec4((box.xy + position.xy * box.zw) * 2. - 1., 0., 1.); }',
        fragmentShader:
          'uniform sampler2D a; uniform float k; varying vec2 vUv; void main(){ vec4 c = texture2D(a, vUv); gl_FragColor = vec4(c.rgb, 1.) * c.a * k; }',
        depthTest: false,
        depthWrite: false,
      }),
    ),
  );
quad.frustumCulled = false;
scene.add(quad);
const none = lasting(new THREE.DataTexture(new Uint8Array(4), 1, 1));
none.needsUpdate = true;

/**
 * o.levels: list from coarse to fine of { url(x, y), nx (tiles round the body), size (texels), grey, cut }.
 * grey: the level only holds light and dark, to be laid over the colour below. Only the last levels may be grey.
 * cut: the server's pictures are so many tiles wide and high (2: one picture is four tiles). x and y of url count its pictures.
 */
export function tileWindow(U, o) {
  const { levels, patience = 20000 } = o, // patience: ms until a tile that did not come is asked for again
    size = levels[0].size,
    // a phone keeps smaller windows
    slots = Math.max(3, Math.round((U.q.tex > 4096 ? (levels.length > 5 ? 1536 : 2048) : U.q.tex > 2048 ? 1024 : 768) / size)),
    S = slots * size,
    rt = new THREE.WebGLArrayRenderTarget(S, S, levels.length, {
      depthBuffer: false,
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
    });
  rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping;
  rt.texture.generateMipmaps = false;
  rt.texture.colorSpace = THREE.NoColorSpace;
  const uniforms = {
      uTiles: { value: rt.texture },
      uWin: { value: levels.map(() => new THREE.Vector4()) },
      uTileSize: {
        value: new THREE.Vector4(S, S / 2 - size / 2, levels.findIndex(l => l.grey) < 0 ? 99 : levels.findIndex(l => l.grey), 0),
      },
    },
    held = levels.map(() => new Array(slots * slots).fill(null)), // per level: the tile that holds each slot
    /** Tiles that did not come: how often, and when they may be asked for again. */
    failed = new Map(),
    /** Per level: whether anything has come, and how many different tiles have failed. A map that has moved away is not asked for ever. */
    luck = levels.map(() => ({ came: false, bad: 0 })),
    shared = new Map(), // pictures that hold several tiles, by address
    closed = i => !luck[i].came && luck[i].bad >= 9,
    forgive = () => {
      failed.clear();
      luck.forEach(l => (l.bad = 0));
    };
  addEventListener('online', forgive, { signal: U.life.signal });
  let busy = 0,
    dead = false,
    cleared = false,
    lon = 0;
  const resting = key => (failed.get(key)?.until || 0) > performance.now(),
    draw = (level, slot, tex, k) => {
      const m = quad.material.uniforms,
        r = U.renderer;
      m.a.value = tex;
      m.k.value = k;
      m.box.value.set((slot % slots) / slots, Math.floor(slot / slots) / slots, 1 / slots, 1 / slots);
      r.setRenderTarget(rt, level);
      r.render(scene, cam);
    },
    drop = t => {
      if (!t) return;
      t.gone = true;
      t.stop?.abort();
      t.tex?.image?.close?.();
      t.tex?.dispose();
    };
  async function picture(url, signal) {
    const res = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error(res.status);
    return res.blob();
  }
  /** A picture that holds several tiles comes over the network once. The last ones are kept until all their tiles are cut out. */
  function sharedPicture(url) {
    let p = shared.get(url);
    if (!p) {
      shared.set(url, (p = picture(url)));
      p.catch(() => shared.delete(url));
      if (shared.size > 24) shared.delete(shared.keys().next().value);
    }
    return p;
  }
  async function fetchTile(t) {
    busy++;
    t.stop = new AbortController();
    try {
      const l = levels[t.level],
        cut = l.cut || 1,
        x = ((t.x % l.nx) + l.nx) % l.nx,
        url = l.url(Math.floor(x / cut), Math.floor(t.y / cut)),
        plain = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' },
        img =
          cut > 1
            ? await createImageBitmap(await sharedPicture(url), (x % cut) * size, (t.y % cut) * size, size, size, plain)
            : await createImageBitmap(await picture(url, t.stop.signal), plain);
      luck[t.level].came = true;
      failed.delete(t.key);
      if (t.gone || dead) return img.close();
      const tex = new THREE.Texture(img);
      tex.generateMipmaps = false;
      tex.minFilter = tex.magFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.NoColorSpace;
      tex.flipY = false;
      tex.needsUpdate = true;
      t.tex = tex;
      t.k = 0;
      U.wake(700);
    } catch (e) {
      if (e.name !== 'AbortError') {
        // a server that says no without leave for other sites looks like a broken line, so nothing is asked for more than three times
        const n = (failed.get(t.key)?.n || 0) + 1;
        if (n === 1) luck[t.level].bad++;
        failed.set(t.key, { n, until: performance.now() + (e.message === '404' || n > 2 ? 1e9 : patience * n) });
      }
      t.bad = true;
    } finally {
      busy--;
    }
  }
  return {
    uniforms,
    size: S,
    /** The finest level that is wanted now, for tests. */
    want: 0,
    /**
     * Before every picture. u, v: where one is above (turns to the east of the left edge, turns to the south of the top edge; half a turn is the
     * height of the map). texel: how fine the map should be there, in turns.
     */
    update(u, v, texel, f) {
      const gl = U.renderer;
      if (!cleared) {
        // three.js does not promise that a new texture is empty
        for (let i = 0; i < levels.length; i++) {
          gl.setRenderTarget(rt, i);
          gl.setClearColor(0, 0);
          gl.clear(true, false, false);
        }
        gl.setClearColor(0, 1);
        cleared = true;
      }
      lon += u - lon - Math.round(u - lon); // keeps counting on across the edge of the map
      const wish = [];
      this.want = 0;
      levels.forEach((l, i) => {
        const X = l.nx * size,
          Y = X / 2,
          win = uniforms.uWin.value[i],
          use = 1 / X > texel * 0.45; // finer than what can be seen: not needed
        if (!use) {
          win.w = Math.max(0, win.w - f.dt * 3);
          return;
        }
        this.want = i + 1;
        const cx = lon * X,
          cy = Math.min(Math.max(v * X, Math.min(S, Y) / 2), Y - Math.min(S, Y) / 2),
          x0 = Math.round((cx - S / 2) / size),
          y0 = Math.round((cy - S / 2) / size),
          got = held[i];
        win.set(cx, cy, X, Math.min(1, win.w + f.dt * 3));
        for (let y = y0; y < y0 + slots; y++)
          for (let x = x0; x < x0 + slots; x++) {
            const slot = (((y % slots) + slots) % slots) * slots + (((x % slots) + slots) % slots),
              was = got[slot];
            if (was && was.x === x && was.y === y) {
              if (was.tex) {
                // fades in; once it is there, its own copy is not needed any more
                was.k = Math.min(1, was.k + f.dt * 2.2);
                draw(i, slot, was.tex, was.k * was.k * (3 - 2 * was.k));
                U.wake(300);
                if (was.k === 1) {
                  was.tex.image.close?.();
                  was.tex.dispose();
                  was.tex = null;
                }
              } else if (was.bad && !resting(was.key)) got[slot] = null;
              continue;
            }
            if (was) {
              drop(was);
              draw(i, slot, none, 0);
              got[slot] = null;
            }
            if (y < 0 || y * size >= Y || closed(i)) continue;
            const key = `${i}/${y}/${((x % l.nx) + l.nx) % l.nx}`;
            if (resting(key)) continue;
            const dx = ((x + 0.5) * size - cx) / S,
              dy = ((y + 0.5) * size - cy) / S;
            wish.push([Math.hypot(dx, dy) + i * 0.35, i, slot, x, y, key]);
          }
      });
      if (wish.length && busy < 6) {
        wish.sort((a, b) => a[0] - b[0]);
        for (const [, level, slot, x, y, key] of wish.slice(0, 6 - busy)) fetchTile((held[level][slot] = { level, x, y, key }));
      }
      if (wish.length || busy) U.wake(400);
    },
    /** How much is on its way, for tests. */
    busy: () => busy,
    /** Per level, for tests: whether anything has come and how many tiles have failed. */
    luck,
    dispose() {
      dead = true;
      removeEventListener('online', forgive);
      shared.clear();
      held.flat().forEach(drop);
      rt.dispose();
    },
  };
}
