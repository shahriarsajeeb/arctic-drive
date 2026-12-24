// Building kit. Everything is assembled from a few primitives with vertex colours and merged per place, so a whole village is a handful of draws.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, tex } from './gfx.js';

const col = (() => { const m = new Map(); return h => { let c = m.get(h); if (!c) m.set(h, c = new THREE.Color(h)); return c; }; })();
export const mat4 = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
export const TRIM = 0xc9c6bd, DARK = 0x24211e, STEEL = 0x8c9196, CONC = 0x8a8985, WOOD = 0x6b5238;
const canvasTex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const roomTex = () => canvasTex(256, 256, x => {
  let g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#c98a45'); g.addColorStop(.55, '#a4642c'); g.addColorStop(1, '#5a3216'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); g = x.createRadialGradient(150, 70, 4, 150, 70, 130); g.addColorStop(0, '#ffe9b8'); g.addColorStop(.18, '#ffc873cc'); g.addColorStop(1, '#ffb25000'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#4a2a14'; x.fillRect(24, 170, 90, 86); x.fillRect(170, 190, 60, 66); x.fillStyle = '#e8c79a'; for (const s of [0, 1]) { x.beginPath(); const X = s ? 256 : 0, d = s ? -1 : 1; x.moveTo(X, 0); x.lineTo(X + d * 74, 0); x.quadraticCurveTo(X + d * 60, 130, X + d * 30, 256); x.lineTo(X, 256); x.fill(); } });
const hallTex = () => canvasTex(512, 256, (x, w, h) => { // a public room: ceiling lamps, shelves or tables, a counter
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d9b98c'); g.addColorStop(.5, '#c39a66'); g.addColorStop(1, '#6d4c2d'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { const X = 40 + i * 108, r = x.createRadialGradient(X, 46, 2, X, 46, 70); r.addColorStop(0, '#fff7e0'); r.addColorStop(.15, '#ffe3ad'); r.addColorStop(1, '#ffd79000'); x.fillStyle = r; x.fillRect(X - 70, 0, 140, 130); }
  x.fillStyle = '#7a532f'; x.fillRect(0, 96, w, 7); for (let i = 0; i < 26; i++) { x.fillStyle = ['#8a5a34', '#6e7c6a', '#a88455', '#59493a', '#93684a'][i % 5]; const X = i * 20 + 2; x.fillRect(X, 74 + (i * 7 % 9), 13, 22 - (i * 7 % 9)); } x.fillStyle = '#3d2817'; for (const [a, b] of [[30, 86], [170, 70], [290, 96], [430, 60]]) { x.fillRect(a, 188, b, 8); x.fillRect(a + 8, 196, 6, 60); x.fillRect(a + b - 14, 196, 6, 60); } });

export class Kit {
  async load() {
    const [pc, pn] = await Promise.all([tex('assets/tex/planks_c.webp', { srgb: true, aniso: 6 }), tex('assets/tex/planks_n.webp', { aniso: 6 })]), V = { vertexColors: true };
    const wall = k => patch(new THREE.MeshStandardMaterial({ ...V, map: pc, normalMap: pn, roughness: .86 }), { frag: { '#include <map_fragment>': `vec4 mt=texture2D(map,vMapUv); float lm=dot(mt.rgb,vec3(.333)); diffuseColor.rgb*=mix(vec3(lm)*2.4,mt.rgb*2.2,${k});` } });
    const pane = (t, k) => patch(new THREE.MeshStandardMaterial({ ...V, color: 0x050505, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: k, roughness: .25 }), { frag: { '#include <emissivemap_fragment>': '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vColor.rgb;' } });
    this.M = {
      paint: wall('.15'), log: wall('.75'), plain: patch(new THREE.MeshStandardMaterial({ ...V, roughness: .75 })), metal: patch(new THREE.MeshStandardMaterial({ ...V, roughness: .42, metalness: .35 })),
      snow: patch(new THREE.MeshStandardMaterial({ color: 0xd3dbe6, roughness: .85 }), { defines: { SNOW: '' }, wrap: .4 }),
      warm: patch(new THREE.MeshStandardMaterial({ ...V, roughness: .85 }), { defines: { SNOW: '' }, wrap: .4, frag: { '#include <color_fragment>': 'diffuseColor.rgb=vec3(.67,.74,.83);', '#include <emissivemap_fragment>': 'totalEmissiveRadiance+=vColor.rgb;' } }),   // snow lit from inside a room
      win: pane(roomTex(), .42), hall: pane(hallTex(), .46),
      lit: patch(new THREE.MeshStandardMaterial({ ...V, color: 0x111111, roughness: .6 }), { frag: { '#include <emissivemap_fragment>': 'totalEmissiveRadiance+=vColor.rgb;' } }),
      glass: patch(new THREE.MeshStandardMaterial({ ...V, roughness: .06, transparent: true, opacity: .20, depthWrite: false, side: THREE.DoubleSide }), { frag: { '#include <opaque_fragment>': 'vec3 gV=normalize(vViewPosition); float gF=.07+.80*pow(1.-abs(dot(normal,gV)),3.); outgoingLight=domeRad(inverseTransformDirection(reflect(-gV,normal),viewMatrix),.04)+.004; diffuseColor.a=gF;\n#include <opaque_fragment>' } }),
    };
    this.B = new THREE.Matrix4(); this.clear(); return this;
  }
  clear() { this.G = {}; }
  base(x, y, z, ry = 0) { this.B = mat4(x, y, z, ry); return this; }
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.B); }
  add(k, g, m, c = 0xffffff) {
    g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m); g.applyMatrix4(this.B); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) g.deleteAttribute(a);
    const n = g.attributes.position.count; if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.attributes.color) { const a = new Float32Array(n * 3), q = Array.isArray(c) ? c : col(c).toArray(); for (let i = 0; i < n; i++) a.set(q, i * 3); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); } (this.G[k] ||= []).push(g);
  }
  box(k, c, w, h, d, x, y, z, ry, rx, rz) { this.add(k, new THREE.BoxGeometry(w, h, d), mat4(x, y, z, ry, rx, rz), c); }
  cyl(k, c, r0, r1, h, x, y, z, n = 8, rx, rz) { this.add(k, new THREE.CylinderGeometry(r0, r1, h, n), mat4(x, y, z, 0, rx, rz), c); }
  /** straight bar between two points (in the current base) */
  bar(k, c, a, b, r, n = 5) { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), l = d.length(), m = new THREE.Matrix4().compose(p.add(q).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)), new THREE.Vector3(1, 1, 1)); this.add(k, new THREE.CylinderGeometry(r, r, l, n), m, c); }
  /** box with plank texture running along (or up) the wall */
  planks(k, c, w, h, d, x, y, z, ry = 0, s = 1.9, up = false) { const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)) > .5 ? p.getZ(i) : p.getX(i), b = Math.abs(n.getY(i)) > .5 ? p.getZ(i) : p.getY(i); u.setXY(i, (up ? a : b) / s, (up ? b : a) / s); } this.add(k, g, mat4(x, y, z, ry), c); }
  /** rounded slab of settled snow */
  slab(w, d, t, x, y, z, ry = 0) { const r = Math.min(t * .8, .35), s = new THREE.Shape(), a = w / 2 - r, b = d / 2 - r; s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.02, t - r), bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 3 }); g.rotateX(-Math.PI / 2); this.add('snow', g, mat4(x, y, z, ry)); }
  /** gabled volume: ridge along x, front toward +z; walls, roof boards and a thick rounded layer of snow */
  gable({ w, d, h, p, k = 'paint', c, up = k === 'paint', foot = 1.4, snow = .5, m = new THREE.Matrix4(), eave = .55, over = .5, z0 = 0 }) {
    const keep = this.B; this.B = keep.clone().multiply(m); const rise = d / 2 * p, e = d / 2 + eave, sl = Math.hypot(e, e * p), ang = Math.atan(p);
    this.planks(k, c, w, h + foot, d, 0, h / 2 - foot / 2, z0, 0, 1.9, up);
    for (const s of [-1, 1]) {
      const t = new THREE.BufferGeometry(), X = s * w / 2; t.setAttribute('position', new THREE.Float32BufferAttribute(s > 0 ? [X, h, d / 2 + z0, X, h, -d / 2 + z0, X, h + rise, z0] : [X, h, -d / 2 + z0, X, h, d / 2 + z0, X, h + rise, z0], 3)); t.setAttribute('normal', new THREE.Float32BufferAttribute([s, 0, 0, s, 0, 0, s, 0, 0], 3)); t.setAttribute('uv', new THREE.Float32BufferAttribute(up ? [0, 0, d / 1.9, 0, d / 3.8, rise / 1.9] : [0, 0, 0, d / 1.9, rise / 1.9, d / 3.8], 2)); this.add(k, t, null, c);
      this.box('plain', DARK, w + over * 2, .10, sl, 0, h + rise - e * p / 2 + .06, s * e / 2 + z0, 0, s * ang);
    }
    const t = snow, q = e + .17, top = h + rise + .10, sh = new THREE.Shape(); sh.moveTo(-q, top - q * p); sh.bezierCurveTo(-q - .16, top - q * p + t * .5, -q + .05, top - q * p + t * 1.02, -q + .45, top - (q - .45) * p + t); sh.quadraticCurveTo(-.3, top + t * .98, 0, top + t * .92); sh.quadraticCurveTo(.3, top + t * .98, q - .45, top - (q - .45) * p + t); sh.bezierCurveTo(q - .05, top - q * p + t * 1.02, q + .16, top - q * p + t * .5, q, top - q * p); sh.lineTo(0, top); sh.closePath();
    const W = w + over * 1.5, ex = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: true, bevelSize: .14, bevelThickness: .16, bevelSegments: 4, curveSegments: 8 }); this.add('snow', ex, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(W / 2, 0, z0)); this.B = keep; return { rise, top: h + rise };
  }
  /** window on a wall: side 0 front, 1 right, -1 left, 2 back. lit = brightness, 0 for a dark house */
  window(x, y, z, w, h, side = 0, lit = 1, k = 'win', trim = TRIM, bars = 1) {
    const m = mat4(x, y, z, side === 2 ? Math.PI : side * Math.PI / 2), T = (a, b, c) => m.clone().multiply(mat4(a, b, c)), f = .09, B = (c, W, H, D, a, b, e) => this.add('plain', new THREE.BoxGeometry(W, H, D), T(a, b, e), c), L = [lit, lit, lit]; if (lit) this.add(k, new THREE.PlaneGeometry(w, h), T(0, 0, .015), L); else this.add('metal', new THREE.PlaneGeometry(w, h), T(0, 0, .015), 0x0b0d10);
    B(trim, w + 2 * f, f, .07, 0, h / 2 + f / 2, .03); B(trim, w + 2 * f, f, .07, 0, -h / 2 - f / 2, .03); B(trim, f, h, .07, -w / 2 - f / 2, 0, .03); B(trim, f, h, .07, w / 2 + f / 2, 0, .03); for (let i = 1; i <= bars; i++) B(trim, .04, h, .06, -w / 2 + w * i / (bars + 1), 0, .03); if (h < 1.5) B(trim, w, .035, .06, 0, h * .12, .03); this.add('snow', new THREE.BoxGeometry(w + .16, .07, .13), T(0, -h / 2 - f + .06, .08));
  }
  door(x, z, c = DARK, trim = TRIM) { this.box('plain', c, .95, 2, .08, x, 1, z + .02); for (const s of [-1, 1]) this.box('plain', trim, .09, 2.1, .1, x + s * .52, 1.05, z + .03); this.box('plain', trim, 1.14, .09, .1, x, 2.1, z + .03); this.add('snow', new THREE.BoxGeometry(1.5, .16, 1.3), mat4(x, -.02, z + .7)); }
  flush(group, far = 1700) { const out = []; for (const [k, a] of Object.entries(this.G)) { const m = new THREE.Mesh(mergeGeometries(a), this.M[k]); m.geometry.computeBoundingSphere(); m.receiveShadow = true; m.castShadow = !['win', 'hall', 'lit', 'glass'].includes(k); if (k === 'glass') m.renderOrder = 920; m.userData.far = far; group.add(m); out.push(m); } this.clear(); return out; }
  /** same, as instances: list of matrices */
  instance(group, at, far = 1200) { const out = []; for (const [k, a] of Object.entries(this.G)) { const m = new THREE.InstancedMesh(mergeGeometries(a), this.M[k], at.length); at.forEach((x, i) => m.setMatrixAt(i, x)); m.computeBoundingSphere(); m.receiveShadow = true; m.castShadow = !['win', 'hall', 'lit', 'glass'].includes(k); if (k === 'glass') m.renderOrder = 920; m.userData.far = far; group.add(m); out.push(m); } this.clear(); return out; }
}

// ---------- houses --------------------------------------------------------
/** builds one house in the kit's current base and returns its lights and chimney (local coordinates) */
export function house(K, kind, R, c) {
  const L = [], out = { lamps: L, smoke: null }, porch = (x, z) => { K.box('plain', TRIM, .13, .2, .13, x, 1.95, z + .1); K.box('lit', [1.1, .62, .28], .09, .12, .02, x, 1.95, z + .175); L.push([x, 1.95, z + .35, 'porch']); }, glow = (x, y, z, k) => L.push([x, y, z, 'room', k]);
  const chimney = (x, y, z) => { K.box('plain', 0x4a3f38, .6, 1.5, .6, x, y, z); K.slab(.72, .72, .2, x, y + .75, z); out.smoke = [x, y + 1.05, z]; }, wood = (x, z) => { K.planks('log', 0x8a6b4c, 1.8, 1.1, .55, x, .45, z, 0, .7); K.slab(1.95, .7, .28, x, 1, z); }, t = () => .42 + R() * .25;
  if (kind === 'red' || kind === 'log' || kind === 'sauna' || kind === 'hut' || kind === 'shed') {
    const [w, d, h, p] = { red: [8.6, 5.8, 2.7, .72], log: [7.4, 5.4, 2.45, .60], sauna: [4.6, 3.6, 2.15, .55], hut: [3.6, 3.2, 2, .8], shed: [5.2, 4, 2, .7] }[kind], red = kind === 'red' || kind === 'shed', q = K.gable({ w, d, h, p, k: red ? 'paint' : 'log', c: red ? 0x6e1c14 : 0x7d5e42, snow: t() }), f = d / 2, dx = kind === 'red' ? 0 : kind === 'log' ? .4 : -.8;
    if (kind === 'red') { K.window(-2.5, 1.45, f, 1.15, 1.15); K.window(2.45, 1.45, f, 1.15, 1.15, 0, .8); K.window(w / 2, 1.45, .5, 1.05, 1.1, 1, .7); K.window(-w / 2, 1.45, .3, 1.05, 1.1, -1); glow(-2.5, 1.4, f + 1.1, .8); glow(2.4, 1.4, f + 1.1, .7); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box('plain', TRIM, .16, h, .16, a * w / 2, h / 2, b * f); }
    else if (kind === 'log') { K.window(-1.9, 1.3, f, 1.3, 1); K.window(2.2, 1.3, f, .8, .9, 0, .8); K.window(w / 2, 1.3, 0, .9, .9, 1); glow(-1.8, 1.3, f + 1.1, .85); } else if (kind !== 'shed') { K.window(.9, 1.25, f, .7, .6); glow(.9, 1.2, f + .9, .5); }
    if (kind === 'shed') { K.box('plain', 0x3a1c16, 1.9, 1.8, .08, .6, .9, f + .03); for (const s of [-1, 1]) { const g = new THREE.SphereGeometry(1, 14, 8, 0, 6.3, 0, 1.57); K.add('plain', g.clone(), mat4(-w / 2 - 1.5 - (s > 0 ? 1.7 : 0), -.1, .4 * s, .12 * s).multiply(new THREE.Matrix4().makeScale(.72, .55, 2.3)), 0x5a4a3a); K.add('snow', g, mat4(-w / 2 - 1.5 - (s > 0 ? 1.7 : 0), .02, .4 * s, .12 * s).multiply(new THREE.Matrix4().makeScale(.68, .72, 2.2))); } return out; }   // two boats, keel up under the snow
    K.door(dx, f); porch(dx + .85, f); chimney(w * .22, q.top + .15, -.5); if (kind !== 'hut') wood(-w / 2 - 1.3, -.4); else out.smoke = null; return out;
  }
  if (kind === 'house') { // post-war standard house: tall, square, steep roof
    const w = 8.4, d = 7.6, h = 3.1, q = K.gable({ w, d, h, p: 1, k: 'paint', c, snow: t() * .75, eave: .42, over: .32 }), f = d / 2, on = () => R() < .72 ? .65 + R() * .5 : 0, a = on() || .8, b = on(); K.box('plain', CONC, w + .1, 1.6, d + .1, 0, -.68, 0);
    K.window(-2.4, 1.7, f, 1.5, 1.25, 0, a); K.window(2.6, 1.7, f, 1.1, 1.25, 0, b); for (const s of [-1, 1]) { K.window(s * w / 2, 1.7, 1.3, 1.2, 1.25, s, on()); K.window(s * w / 2, 1.7, -1.9, 1.2, 1.25, s, on()); K.window(s * w / 2, h + 1.25, 0, 1.15, 1.2, s, on()); } glow(-2.4, 1.6, f + 1.1, a * .8); if (b) glow(2.5, 1.6, f + 1.1, b * .6);
    for (const x of [-1, 1]) for (const z of [-1, 1]) K.box('plain', TRIM, .15, h, .15, x * w / 2, h / 2, z * f); K.gable({ w: 1.7, d: 2, h: 2.25, p: .8, k: 'paint', c, foot: .6, snow: .28, eave: .22, over: .22, m: mat4(.55, 0, f + .8, Math.PI / 2) }); K.door(.55, f + 1.65); porch(1.25, f + 1.68); chimney(-.6, q.top - .1, -.3); if (R() < .5) wood(-w / 2 - 1.2, -1.2); return out;
  }
  if (kind === 'barn') { K.gable({ w: 7.2, d: 5.6, h: 2.8, p: .62, k: 'log', c: 0x6f6a62, snow: t() * 1.1, eave: .5 }); K.box('plain', 0x2a2622, 1.7, 2, .06, .4, 1.1, 2.83); K.box('plain', 0x4c463f, .12, 2.2, .1, -.55, 1.1, 2.86); K.box('plain', 0x4c463f, .12, 2.2, .1, 1.35, 1.1, 2.86); return out; }
  if (kind === 'church') { // small wooden parish church with a detached bell tower
    const w = 17, d = 8.6, h = 5, c1 = 0xb5b2a6, f = d / 2, q = K.gable({ w, d, h, p: 1.12, k: 'paint', c: c1, snow: .34, eave: .35, over: .3, foot: 2 }); K.box('plain', CONC, w + .2, 1.8, d + .2, 0, -.6, 0); for (let i = 0; i < 4; i++) for (const s of [0, 2]) { K.window(-6 + i * 3.6, 2.5, s ? -f : f, .85, 2.7, s, .62, 'win', TRIM, 1); } for (let i = 0; i < 2; i++) glow(-4 + i * 7, 2.2, f + 1.2, .75);
    K.gable({ w: 2.2, d: 3, h: 2.8, p: .9, k: 'paint', c: c1, snow: .25, eave: .2, over: .2, foot: 1, m: mat4(w / 2 + 1, 0, 0) }); K.box('plain', 0x3a2a1e, .08, 2.2, 1.5, w / 2 + 2.14, 1.1, 0); L.push([w / 2 + 2.6, 2.4, 0, 'porch']); K.box('plain', 0x2b2d30, .07, 1.5, .07, w / 2 - .2, q.top + 1.1, 0); K.box('plain', 0x2b2d30, .07, .07, .8, w / 2 - .2, q.top + 1.35, 0);
    const X = w / 2 + 7, Z = -1; K.planks('paint', c1, 3.6, 9.5, 3.6, X, 3.75, Z, 0, 1.9, true); for (const s of [0, 1, -1, 2]) { const m = mat4(X, 7.2, Z, s === 2 ? Math.PI : s * Math.PI / 2).multiply(mat4(0, 0, 1.82)); K.add('plain', new THREE.BoxGeometry(1.5, 1.7, .05), m, 0x16171a); for (let i = 0; i < 6; i++) K.add('plain', new THREE.BoxGeometry(1.5, .05, .12), m.clone().multiply(mat4(0, -.7 + i * .28, .04, 0, .5)), TRIM); }
    K.add('plain', new THREE.ConeGeometry(3.05, 5.6, 4), mat4(X, 11.3, Z, Math.PI / 4), 0x2e2b2a); K.add('snow', new THREE.ConeGeometry(2.85, 4.6, 4), mat4(X, 11.15, Z, Math.PI / 4)); K.add('plain', new THREE.ConeGeometry(1.5, 3.2, 4), mat4(X, 12.75, Z, Math.PI / 4), 0x2e2b2a); K.box('plain', 0x2b2d30, .07, 1.3, .07, X, 14.6, Z); K.box('plain', 0x2b2d30, .6, .07, .07, X, 14.85, Z); return out;
  }
  if (kind === 'cafe') { // long log café with a covered porch
    const w = 19, d = 9, h = 3, f = d / 2, q = K.gable({ w, d, h, p: .52, k: 'log', c: 0x86664a, snow: .55, eave: .5 }); for (let i = 0; i < 5; i++) if (i !== 3) K.window(-7.3 + i * 3.5, 1.55, f, 2.3, 1.55, 0, 1, 'hall', 0x3c2b1d, 2); K.door(3.2, f, 0x3c2b1d, 0x3c2b1d); K.window(3.2, 1.35, f + .06, .6, .9, 0, .8, 'hall', 0x3c2b1d, 0); K.window(w / 2, 1.6, 0, 1.8, 1.3, 1, 1, 'hall', 0x3c2b1d); K.window(-w / 2, 1.6, 0, 1.8, 1.3, -1, 1, 'hall', 0x3c2b1d);
    K.box('plain', 0x4a3524, w, .12, 2.6, 0, 2.86, f + 1.3, 0, .12); K.slab(w + .2, 2.7, .42, 0, 2.92, f + 1.35); K.box('log', 0x7a5c40, w, .18, 2.7, 0, -.02, f + 1.35); for (let i = 0; i < 6; i++) K.cyl('log', 0x7a5c40, .11, .12, 2.8, -w / 2 + .4 + i * (w - .8) / 5, 1.4, f + 2.5); for (let i = 0; i < 4; i++) { const x = -7.3 + i * 4.6; K.cyl('lit', [1.9, 1.15, .55], .07, .10, .14, x, 2.5, f + 1.5); L.push([x, 2.4, f + 1.5, 'porch', 1.5]); } for (let i = 0; i < 3; i++) glow(-7 + i * 5.5, 1.4, f + 3, 1.7);
    chimney(-w * .28, q.top + .1, -.6); for (const [x, z] of [[-12.5, 6.5], [-13.5, 10]]) { K.box('log', 0x7a5c40, 2, .08, .8, x, .74, z, .3); K.slab(2, .8, .3, x, .78, z, .3); for (const s of [-1, 1]) { K.box('log', 0x7a5c40, 2, .07, .3, x + s * .2, .45, z + s * .7, .3); K.slab(2, .32, .2, x + s * .2, .48, z + s * .7, .3); } } wood(w / 2 + 2, 1); return out;
  }
  if (kind === 'shop') { // village shop and post, a low flat-roofed box
    const w = 23, d = 12, h = 4, f = d / 2; K.planks('paint', 0x8b8377, w, h + 1.2, d, 0, h / 2 - .6, 0, 0, 1.9, true); K.box('plain', 0x3b3d40, w + .5, .5, d + .5, 0, h, 0); K.slab(w + .3, d + .3, .55, 0, h + .24, 0); for (let i = 0; i < 4; i++) K.window(-8.4 + i * 3.4, 1.65, f, 3.2, 2.2, 0, 1.05, 'hall', 0x3b3d40, 1); K.window(5.6, 1.4, f, 2.2, 2.4, 0, 1.2, 'hall', 0x3b3d40, 1); K.box('plain', 0x3b3d40, 5, .18, 1.8, 5.6, 3, f + .9); K.slab(5, 1.8, .4, 5.6, 3.08, f + .9); for (let i = 0; i < 3; i++) glow(-7 + i * 6, 1.6, f + 3, 2.2); L.push([5.6, 2.8, f + 1.4, 'white', 2.2]); K.box('metal', STEEL, 2.6, .9, .7, 9.6, .45, f + 1.2); K.box('plain', 0x5b5f63, 1.4, 1.1, .7, -2, h + .9, -2); return out;
  }
  if (kind === 'lodge') { // resort main building: long log hall, tall glazed cross gable toward the igloos and the road
    const w = 27, d = 11, h = 3.8, f = d / 2, q = K.gable({ w, d, h, p: .74, k: 'log', c: 0x6d5038, snow: .55, foot: 3 }), z = 2.2, gh = 4.6, gw = 9.4, gd = 14; K.gable({ w: gd, d: gw, h: gh, p: .95, k: 'log', c: 0x6d5038, snow: .5, foot: 3, over: .9, m: mat4(0, 0, z, -Math.PI / 2) });
    const F = z + gd / 2, tri = (x0, x1) => { const y = x => gh + (gw / 2 - Math.abs(x)) * .95 - .55, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, .5, 0, x1, .5, 0, x1, y(x1), 0, x0, .5, 0, x1, y(x1), 0, x0, y(x0), 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); const u = x => (x + 4.4) / 8.8, v = y_ => (y_ - .5) / 8; g.setAttribute('uv', new THREE.Float32BufferAttribute([u(x0), 0, u(x1), 0, u(x1), v(y(x1)), u(x0), 0, u(x1), v(y(x1)), u(x0), v(y(x0))], 2)); K.add('hall', g, mat4(0, 0, F + .03), [.95, .95, .95]); K.box('plain', 0x2c2018, .14, y(x0), .14, x0, y(x0) / 2, F + .06); };
    for (let i = 0; i < 6; i++) tri(-4.1 + i * 8.2 / 6, -4.1 + (i + 1) * 8.2 / 6); K.box('plain', 0x2c2018, .14, 4.8, .14, 4.1, 2.4, F + .06); K.box('plain', 0x2c2018, 8.3, .16, .14, 0, 2.7, F + .06); K.box('plain', 0x2c2018, 8.3, .16, .14, 0, .5, F + .06); for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) K.window(s * (6.9 + i * 3.9), 1.6, f, 2.2, 1.5, 0, .9, 'hall', 0x2c2018, 2); K.window(s * w / 2, 1.6, 0, 1.8, 1.4, s, .9, 'hall', 0x2c2018); }
    K.box('log', 0x5d4430, 16, .2, 4.4, 0, .05, F + 2.2); for (let i = 0; i < 5; i++) { K.box('plain', 0x2c2018, .16, .9, .16, -7.4 + i * 3.7, .55, F + 4.2); K.box('lit', [1.5, .85, .38], .13, .16, .13, -7.4 + i * 3.7, 1.05, F + 4.2); L.push([-7.4 + i * 3.7, 1.15, F + 4.4, 'porch', .9]); } glow(-2.5, 2, F + 2.5, 3); glow(2.5, 2, F + 2.5, 3); glow(-9, 1.5, f + 2, 1.2); glow(9, 1.5, f + 2, 1.2); chimney(8, q.top + .2, -.4); return out;
  }
  return out;
}

/** glass igloo: heated dome of triangular panes on a low ring, a timber entrance, a made bed under the sky */
export function igloo(K) {
  const r = 2.45, y = .55, dome = new THREE.IcosahedronGeometry(r, 2), P = dome.attributes.position, seen = new Set(), key = v => v.toArray().map(q => Math.round(q * 50)).join(), tri = [], V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], sq = v => { v.y = Math.max(v.y, 0) * .98; return v; };
  for (let i = 0; i < P.count; i += 3) { V.forEach((v, q) => v.fromBufferAttribute(P, i + q)); if (Math.max(V[0].y, V[1].y, V[2].y) < .25) continue; V.forEach(sq); if (V.reduce((a, v) => a + v.z, 0) / 3 > 1.75 && V.reduce((a, v) => a + v.y, 0) / 3 < 1.35) continue; for (const v of V) tri.push(v.x, v.y + y, v.z); for (let q = 0; q < 3; q++) { const a = V[q], b = V[(q + 1) % 3], k = [key(a), key(b)].sort().join('|'); if (seen.has(k)) continue; seen.add(k); K.bar('metal', 0x3a3d40, [a.x, a.y + y, a.z], [b.x, b.y + y, b.z], .028, 4); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); g.computeVertexNormals(); K.add('glass', g, null, 0x9fb0b8); K.cyl('plain', 0x4b3c30, r + .06, r + .10, .75, 0, y - .32, 0, 40);
  // timber entrance
  K.gable({ w: 1.7, d: 1.9, h: 1.75, p: .55, k: 'log', c: 0x6d5038, foot: .6, snow: .30, eave: .18, over: .15, m: mat4(0, .1, 2.75, Math.PI / 2) }); K.box('plain', 0x2c2018, .85, 1.75, .06, 0, .98, 3.62); K.box('lit', [1.3, .75, .34], .10, .13, .03, .62, 1.75, 3.63);
  // room: floor, bed, bedside lamp, all lit by the lamp
  const L = (c, w, h, d, x, y_, z) => K.box('lit', c, w, h, d, x, y_, z); K.cyl('lit', [.050, .026, .012], r - .05, r - .05, .04, 0, y - .05, 0, 32); L([.16, .098, .056], 2, .34, 1.9, 0, y + .22, -.7); L([.27, .18, .115], 2, .08, 1.5, 0, y + .43, -.5); L([.36, .25, .165], .8, .14, .42, -.45, y + .48, -1.35); L([.36, .25, .165], .8, .14, .42, .45, y + .48, -1.35); L([.095, .048, .02], 2.2, .7, .08, 0, y + .5, -1.72); L([.08, .042, .018], .4, .42, .4, 1.35, y + .2, -1.1); K.cyl('lit', [2.1, 1.25, .58], .08, .12, .18, 1.35, y + .56, -1.1, 12); L([.10, .055, .025], .55, .5, .55, -1.35, y + .25, .6);
  // snow banked against the ring, warm near the glass
  const n = 40, pos = [], cl = [], nor = [], ring = [[r + .02, y + .02, .085], [r + .32, y - .02, .055], [r + .9, y - .28, .026], [r + 1.8, -.12, .009], [r + 3, -.55, 0]]; for (let i = 0; i < n; i++) for (let q = 0; q < ring.length - 1; q++) { const at = (j, w) => { const a = j / n * 6.2832, [R, Y, c] = ring[w], b = R + .10 * Math.sin(a * 3 + 1) * w * .5; return [Math.sin(a) * b, Y + .04 * Math.sin(a * 5) * w * .4, Math.cos(a) * b, c, a]; }; for (const [j, w] of [[i, q], [i, q + 1], [i + 1, q], [i + 1, q], [i, q + 1], [i + 1, q + 1]]) { const p = at(j, w); pos.push(p[0], p[1], p[2]); cl.push(p[3], p[3] * .56, p[3] * .25); const s = w < 1 ? .1 : .45; nor.push(Math.sin(p[4]) * s, 1, Math.cos(p[4]) * s); } }
  const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); s.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); K.add('warm', s);
}
