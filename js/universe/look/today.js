// The Earth as it is on the day that is shown. Clouds: NASA's satellites photograph all of it every day, and where such a picture is white and
// the ground is not, there are clouds. Snow and green: how the month differs from August, the month of the large map of the ground.
// Without a picture (before 2000, in the future, without a network, where it is polar night) the built-in clouds stay.
import * as THREE from '../../../vendor/three.mjs';
import * as E from '../../astro/ephem.js';
import { flat } from './maps.js';

const DAY = 864e5,
  WMS =
    'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&STYLES=&CRS=EPSG:4326&BBOX=-90,-180,90,180&FORMAT=image/jpeg',
  // [first day, the satellite's pictures in NASA's service]
  EYES = [
    ['2018-01-05', 'VIIRS_NOAA20'],
    ['2015-11-24', 'VIIRS_SNPP'],
    ['2000-02-24', 'MODIS_Terra'],
  ];
/** The day ("2026-12-31") whose picture shows the clouds of a moment, or '' when there is none. A day's picture is whole some hours after it. */
export function cloudDay(t, now = Date.now()) {
  if (t > now + DAY) return '';
  const last = Math.floor((now - 30 * 36e5) / DAY),
    day = new Date(Math.min(Math.floor(t / DAY), last) * DAY).toISOString().slice(0, 10);
  return day >= EYES.at(-1)[0] && day.length === 10 ? day : '';
}
/** Address of that picture, w texels wide. */
export const cloudPicture = (day, w) =>
  `${WMS}&LAYERS=${EYES.find(e => day >= e[0])[1]}_CorrectedReflectance_TrueColor&WIDTH=${w}&HEIGHT=${w / 2}&TIME=${day}`;

const BAKE = /* glsl */ `
uniform sampler2D pic, land, old; uniform float turn; varying vec2 vUv;
/** Whether a satellite has seen a place: the rest is black. */
float seen(vec2 p){ vec3 c = textureLod(pic, p, 1.5).rgb; return smoothstep(.012, .03, max(c.r, max(c.g, c.b))); }
void main(){
  vec3 c = texture2D(pic, vUv).rgb, g = texture2D(land, vUv).rgb;
  float top = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b)), before = texture2D(old, vec2(vUv.x - turn, vUv.y)).r;
  // clouds are bright and have no colour
  float d = .82 * smoothstep(.25, 1.06, low * (1. - smoothstep(.18, .45, (top - low) / max(top, .01))));
  // white on white: over the ice sheets nobody can tell, and black is where nothing was seen
  d = mix(d, before * .8, smoothstep(.45, .68, min(g.r, min(g.g, g.b))));
  float all = seen(vUv);
  for (int i = 0; i < 12; i++) { float w = float(i) * 2.399, r = .011 * sqrt(float(i) + 1.) * .29; all += seen(vUv + vec2(cos(w), sin(w) * 2.) * r); }
  d = mix(before, d, smoothstep(.55, 1., all / 13.)); // a soft edge, so that no border shows
  gl_FragColor = vec4(d, 0., 0., 1.);
}`;

/** S: the uniforms of the Earth's surface (see surface.js), to which those of the day are added. */
export function today(U, S) {
  const grey = flat([128, 128, 128]),
    cam = new THREE.Camera(),
    scene = new THREE.Scene(),
    bake = new THREE.ShaderMaterial({
      uniforms: { pic: { value: null }, land: S.uMap1, old: S.uCloud1, turn: S.uCloudTurn },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: BAKE,
      depthTest: false,
      depthWrite: false,
    }),
    sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bake),
    full = U.q.tex > 4096 ? 3072 : U.q.tex > 2048 ? 2048 : 1024,
    kept = new Map(), // the last pictures as they came
    bad = new Map(); // day: [how often it did not come, when it may be asked for again]
  Object.assign(S, {
    uMonth0: { value: grey },
    uMonth1: { value: grey },
    uMonthMix: { value: 1 },
    uCloudDay: { value: flat([0, 0, 0]) },
    uCloudDayMix: { value: 0 },
  });
  sheet.frustumCulled = false;
  scene.add(sheet);
  let rt = null,
    shown = '', // the day of the clouds that are drawn
    want = '',
    since = 0,
    busy = false,
    month = 8,
    due = 8,
    monthDue = 0,
    monthAgain = 0,
    dead = false;
  const plain = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  async function picture(day, w) {
    const res = await fetch(cloudPicture(day, w), { credentials: 'omit', referrerPolicy: 'no-referrer' }),
      blob = await res.blob();
    // the server tells of a mistake in a text, also when it says that all is well
    if (res.ok && blob.type.startsWith('image/')) return blob;
    throw new Error('no picture');
  }
  async function clouds(day) {
    busy = true;
    try {
      const blob = kept.get(day) || (await picture(day, full).catch(() => picture(day, 1024))),
        bitmap = await createImageBitmap(blob, plain);
      kept.delete(day);
      kept.set(day, blob);
      if (kept.size > 5) kept.delete(kept.keys().next().value);
      if (dead || day !== want) return bitmap.close();
      draw(bitmap);
      shown = day;
      bad.delete(day);
      U.wake(1500);
    } catch {
      const n = (bad.get(day)?.[0] || 0) + 1,
        pause = n > 2 ? 6e5 : 15000 * n;
      bad.set(day, [n, performance.now() + pause]);
      // nothing may be drawn by then, and without a picture of the sky nobody would ask again
      setTimeout(() => !dead && day === want && U.wake(300), pause + 100);
    } finally {
      busy = false;
      if (day !== want && !dead) U.wake(300);
    }
  }
  function draw(bitmap) {
    const pic = new THREE.Texture(bitmap),
      r = U.renderer;
    pic.colorSpace = THREE.NoColorSpace;
    pic.wrapS = THREE.RepeatWrapping;
    pic.minFilter = THREE.LinearMipmapLinearFilter;
    pic.flipY = false;
    pic.needsUpdate = true;
    if (rt?.width !== bitmap.width) {
      rt?.dispose();
      rt = new THREE.WebGLRenderTarget(bitmap.width, bitmap.height, {
        format: THREE.RedFormat,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.RepeatWrapping,
        anisotropy: Math.min(U.q.phone ? 4 : 8, r.capabilities.getMaxAnisotropy()),
      });
      rt.texture.colorSpace = THREE.NoColorSpace;
    }
    bake.uniforms.pic.value = pic;
    const was = r.getRenderTarget();
    r.setRenderTarget(rt);
    r.render(scene, cam);
    r.setRenderTarget(was);
    S.uCloudDay.value = rt.texture;
    bake.uniforms.pic.value = null;
    pic.dispose();
    bitmap.close();
  }
  async function season(m) {
    monthDue = m;
    let t = grey;
    try {
      if (m !== 8) {
        const b = await createImageBitmap(new Blob([await U.load(`planets/earth-month-${m}.webp`, 'buffer', 'next')]), plain);
        if (dead) return b.close();
        t = new THREE.Texture(b);
        t.colorSpace = THREE.NoColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.flipY = false;
        t.needsUpdate = true;
        t.onUpdate = () => (b.close(), (t.onUpdate = null));
      }
      gone(S.uMonth0.value);
      S.uMonth0.value = S.uMonth1.value;
      S.uMonth1.value = t;
      S.uMonthMix.value = 0;
      month = m;
      U.wake(900);
    } catch {
      monthAgain = performance.now() + 15000;
    } finally {
      monthDue = 0;
    }
  }
  const gone = t => t !== grey && t !== S.uMonth1.value && t.dispose();
  return {
    /** Before every picture. around: drawn pixels of one turn round the Earth. ready: the large maps are there. */
    update(around, f, ready) {
      const t = E.time(f.d),
        now = performance.now(),
        date = new Date(t),
        m = date.getUTCMonth() + 1 || 8;
      due = m;
      if (S.uMonthMix.value < 1) {
        S.uMonthMix.value = Math.min(1, S.uMonthMix.value + f.dt * 1.2);
        U.wake(300);
      } else if (around > 150 && m !== month && !monthDue && now > monthAgain) season(m);
      const day = navigator.connection?.saveData ? '' : cloudDay(t);
      if (day !== want) {
        want = day;
        since = now;
      }
      // while time runs fast nothing is asked for: each picture is half a megabyte or more
      if (want && want !== shown && !busy && ready && around > 150 && !(now < bad.get(want)?.[1])) {
        if (now - since > 900) clouds(want);
        else U.wake(1200); // only until then: a wake for every picture would never let the device rest
      }
      // the clouds of the day before will do until those of the day have come
      const near = shown && want && Math.abs(Date.parse(shown) - Date.parse(want)) <= DAY,
        k = S.uCloudDayMix.value,
        to = near ? 1 : 0;
      if (k !== to) {
        S.uCloudDayMix.value = to > k ? Math.min(1, k + f.dt * 0.8) : Math.max(0, k - f.dt * 1.5);
        U.wake(300);
      }
    },
    /** The day of the clouds that one sees ("2026-12-31"), or '' for the built-in ones. */
    day: () => (S.uCloudDayMix.value > 0.5 ? shown : ''),
    /** Number of the month whose snow and green one sees. */
    month: () => month,
    width: () => rt?.width || full,
    /** Nothing is on its way, for tests. */
    settled: () => !busy && !monthDue && S.uMonthMix.value === 1 && month === due,
    dispose() {
      dead = true;
      rt?.dispose();
      bake.dispose();
      sheet.geometry.dispose();
      for (const t of [S.uMonth0.value, S.uMonth1.value]) if (t !== grey) t.dispose();
    },
  };
}
