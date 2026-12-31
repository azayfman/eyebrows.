#!/usr/bin/env node
// Bakes the small pictures of all nebulae as one sees them from the Sun, with the same shader that draws them close up, so that a cloud can
// go over from its picture to its volume without a jump. Usage: node scripts/universe/milkyway-sprites.mjs [folder for a preview]
// Writes data/universe/milkyway/nebulae.webp (light above, dust below) and core/milkyway-looks.json (how strongly each generated look is lit).
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright'); // finds a global one too

const PAGE = `<!doctype html><script type="module">
import * as THREE from '/vendor/three.mjs';
import { cloudBox, cloudRoom, fog, paint } from '/js/universe/look/cloud.js';
import { LOOKS, GREATS, TILES, BRIGHT } from '/js/universe/layers/nebulae-kinds.js';
const [cols, rows, n] = TILES, wait = () => new Promise(r => setTimeout(r, 1)),
  renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas') });
renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const FAR = 40, U = { q: { name: 'high' }, renderer, THREE, cam: { q: new THREE.Quaternion(), fov: (2 * Math.atan(1 / FAR) * 180) / Math.PI }, f: { w: n, h: n } },
  sheet = document.createElement('canvas'), T = new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType }), buf = new Float32Array(n * n * 4),
  copy = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { a: { value: null } }, vertexShader: 'out vec2 u; void main(){ u = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D a; in vec2 u; out vec4 o; void main(){ o = texture(a, u); }', depthTest: false, depthWrite: false });
sheet.width = cols * n; sheet.height = 2 * rows * n;
const g = sheet.getContext('2d'); g.fillRect(0, 0, sheet.width, sheet.height);
const gains = [];
window.bake = async i => {
  const o = LOOKS[i]; if (!o) return false;
  const box = cloudBox(U, { ...o, points: 96 }); while (!box.step(8)) await wait();
  const mist = fog(U, { part: 1 }), room = cloudRoom(U, mist), c = room.add(box, { ...o, axes: new THREE.Matrix3() }); c.fade = 1; while (!c.ready) await wait();
  c.place([0, 0, -FAR]); c.steps = 64;
  for (let k = 0; k < 20; k++) { mist.start(U.f, k ? [0, 0, 0] : [1e9, 0, 0], FAR); room.draw(); mist.finish(); }
  copy.uniforms.a.value = mist.full; paint(U, copy, T); renderer.readRenderTargetPixels(T, 0, 0, n, n, buf);
  let gain = 1;
  if (i >= GREATS.length) { // all generated ones about equally bright
    const l = []; for (let k = 0; k < buf.length; k += 4) { const y = Math.max(buf[k], buf[k + 1], buf[k + 2]); if (y > .004) l.push(y); }
    l.sort((a, b) => a - b); if (l.length > 50) gain = Math.min(.4 / l[Math.floor(l.length * .9)], 1 / l[Math.floor(l.length * .99)]); gains.push(+gain.toFixed(3));
  }
  const d = g.createImageData(n, n), e = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (y * n + x) * 4, b = ((n - 1 - y) * n + x) * 4;
    for (let k = 0; k < 3; k++) { d.data[b + k] = 255 * Math.sqrt(Math.min(1, (buf[a + k] * gain) / BRIGHT)); e.data[b + k] = 255 * (1 - Math.min(1, buf[a + 3])); } d.data[b + 3] = e.data[b + 3] = 255; }
  const x = (i % cols) * n, y = Math.floor(i / cols) * n; g.putImageData(d, x, y); g.putImageData(e, x, y + rows * n);
  c.remove(); box.dispose(); mist.low.dispose(); return true;
};
window.done = q => [sheet.toDataURL('image/webp', q), sheet.toDataURL('image/png'), gains];
window.ready = true;
</script>`;
const srv = http.createServer((q, s) => {
  if (q.url === '/') return s.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
  fs.readFile(path.join(process.cwd(), path.normalize(q.url)), (e, b) =>
    e ? s.writeHead(404).end() : s.writeHead(200, { 'content-type': 'text/javascript' }).end(b),
  );
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  }),
  p = await b.newPage();
p.on('pageerror', e => console.log('PAGE ERROR', e.message));
p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 600)));
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
await p.waitForFunction(() => window.ready);
let i = 0;
while (await p.evaluate(k => window.bake(k), i)) i++;
const [webp, png, gains] = await p.evaluate(q => window.done(q), 0.9),
  bytes = s => Buffer.from(s.split(',')[1], 'base64');
fs.writeFileSync('data/universe/milkyway/nebulae.webp', bytes(webp));
fs.writeFileSync('data/universe/core/milkyway-looks.json', JSON.stringify(gains));
if (process.argv[2]) fs.writeFileSync(path.join(process.argv[2], 'nebulae.png'), bytes(png));
console.log(
  i,
  'pictures',
  fs.statSync('data/universe/milkyway/nebulae.webp').size,
  'bytes; gains',
  Math.min(...gains),
  Math.max(...gains),
);
await b.close();
srv.close();
