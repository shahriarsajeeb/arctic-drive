// The car: CC-BY Model 3 by Ameer Studio, regrouped by tools/car_parts.py and lit by tools/cabin_bake.py. Forward is -Z, origin on the ground between the axles.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { patch, tex, rt, Pass, U } from './gfx.js';
import { Display } from './display.js';
import { Paint } from './paint.js';
import { raw } from './load.js';

const base = n => n.replace(/\.?00\d$/, '');
/** Seven greyscale light maps packed into two RGBA textures. */
async function lightMaps(r) {
  const n = ['front', 'left', 'right', 'back', 'road', 'warm', 'screen'], t = await Promise.all(n.map(k => tex(`assets/car/lm_${k}.webp`, { clamp: true })));
  const pack = a => { const o = rt(2048, 2048, { type: THREE.UnsignedByteType }), u = {}; for (let i = 0; i < 4; i++) u['t' + i] = { value: a[i] || a[0] }; new Pass('uniform sampler2D t0,t1,t2,t3; void main(){ o=vec4(textureLod(t0,vUv,0.).r,textureLod(t1,vUv,0.).r,textureLod(t2,vUv,0.).r,textureLod(t3,vUv,0.).r); }', u).render(r, o); return o.texture; };
  U.uLmA.value = pack(t.slice(0, 4)); U.uLmB.value = pack(t.slice(4)); r.setRenderTarget(null); t.forEach(q => q.dispose());
}
export const COLUMN = new THREE.Vector3(0, .3241, .9460);   // steering column, towards the driver
export async function loadCar(r) {
  const l = new GLTFLoader(), glb = async n => l.parseAsync(await raw(`assets/car/${n}.glb`), 'assets/car/'); l.setMeshoptDecoder(MeshoptDecoder);
  const [gl, panels, wood] = await Promise.all([glb('model3'), glb('body'), tex('assets/tex/walnut_c.webp', { srgb: true }), lightMaps(r)]);
  const g = gl.scene, part = {}, cache = new Map(); for (const n of [...g.children]) part[base(n.name)] = n;
  const inside = new Set(['interior', 'steering', 'screen', 'mirror_mid']);
  const lamp = (c, k) => patch(new THREE.MeshStandardMaterial({ color: 0x120506, emissive: c, emissiveIntensity: k, roughness: .3 }), { mask: 0 });
  const paint = new Paint(), M = {
    paint: paint.mat,
    l_tail: lamp(0xff1408, .55), l_brake: lamp(0xff1206, 0), l_front: lamp(0xf4f8ff, 5), l_ind: lamp(0xff7a10, 0),
    lens: patch(new THREE.MeshPhysicalMaterial({ color: 0x0a0a0c, roughness: .08, transparent: true, opacity: .35, clearcoat: 1 })),
    glassOut: patch(new THREE.MeshPhysicalMaterial({ color: 0x020304, roughness: .03, transparent: true, opacity: .80, clearcoat: 1, side: THREE.DoubleSide })),
  };
  // --- cabin surfaces: colour / roughness per source material, occlusion baked in vertex colours
  const GRAIN = /* glsl */`{ vec3 q=vL*GR; vec2 a=abs(n0.y)>.6?q.xz:abs(n0.x)>.6?q.zy:q.xy; float e=.35; float h0=vn(a)+.5*vn(a*2.3+7.); vec2 gd=vec2(vn(a+vec2(e,0.))+.5*vn((a+vec2(e,0.))*2.3+7.)-h0,vn(a+vec2(0.,e))+.5*vn((a+vec2(0.,e))*2.3+7.)-h0); float ft=fwidth(a.x)+fwidth(a.y); gd*=GS*exp(-ft*ft*1.5); vec3 tx0=normalize(abs(n0.y)>.6?vec3(1.,0.,0.):abs(n0.x)>.6?vec3(0.,0.,1.):vec3(1.,0.,0.)); vec3 ty0=abs(n0.y)>.6?vec3(0.,0.,1.):vec3(0.,1.,0.); normal=normalize(normal-(viewMatrix*vec4(transpose(mat3(uCarInv))*(tx0*gd.x+ty0*gd.y),0.)).xyz); }`;
  const CAB = { // name: [colour | null keeps texture, tint, roughness, metal, grain scale, grain strength]
    'JUST_BLACK.0': [0x232527, 0, .75, 0, 0, 0], 'movsteer_1.0.0': [0x2e2f30, 0, .58, 0, 900, .30], 'movsteer_1.0.1': [0x8f9498, 0, .34, 1, 0, 0], 'Putih.0': [0xb4b1ab, 0, .72, 0, 620, .20],
    'Seat_Leather_white.0': [0xc6c3bd, 0, .50, 0, 430, .30], 'Carpet_Light.0': [0x2b2c2e, 0, .95, 0, 500, .7], 'Carpet.0': [0x1c1d1f, 0, .96, 0, 500, .8], 'Plastic.0': [0x222426, 0, .66, 0, 1100, .30], 'black_lights.0': [0x1a1b1d, 0, .5, 0, 0, 0],
    'dvorright.0': [0x202224, 0, .7, 0, 1100, .28], 'hitam.0': [0x17181a, 0, .7, 0, 0, 0], 'belt.0': [0x1d1e20, 0, .8, 0, 0, 0], 'aluminium2.0': [0x9b9fa2, 0, .38, 1, 0, 0], 'satin_red.0': [0x5a1210, 0, .5, 0, 0, 0], 'door_lf.0': [0x242628, 0, .8, 0, 900, .4], 'door_lf.5': [0x17181a, 0, .4, 0, 0, 0],
  };
  const PUTIH = /* glsl */`
    { float ax=abs(vL.x); float zone=step(ax,.765)*step(vL.z,-.50-.07*step(.70,ax)), trim=step(.745,vL.y)*step(vL.y,.866)*zone, lip=step(.69,vL.y)*step(vL.y,.745)*step(ax,.775)*step(vL.z,-.40), con=step(ax,.20)*step(vL.y,.74)*step(vL.z,.45)*step(-.75,vL.z);
      float across=vL.y*1.0-vL.z*.9; vec3 wd=texture2D(tWood,vec2(across*2.3+.31,vL.x*.62+.2).yx).rgb*vec3(.98,.76,.60);   // grain runs along the dash
      float pore=smoothstep(.58,.92,vn(vec2(vL.x*26.,across*820.)))*.5+smoothstep(.60,.95,vn(vec2(vL.x*9.+3.,across*330.)))*.35; wd*=1.-pore*.55;
      diffuseColor.rgb=mix(mix(diffuseColor.rgb,vec3(.085,.088,.092)*aoC,lip),wd*aoC,trim); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.021,.022,.024)*aoC,con); }`;
  const cabinMat = m => {
    const id = 'i' + m.name; if (cache.has(id)) return cache.get(id); const s = CAB[m.name], c = new THREE.MeshStandardMaterial({ name: m.name, map: s ? null : m.map, color: s ? s[0] : 0xffffff, roughness: s ? s[2] : .6, metalness: s ? s[3] : 0, vertexColors: true, side: THREE.DoubleSide });
    const frag = { '#include <color_fragment>': 'float aoC=clamp(vColor.r,.002,1.); diffuseColor.rgb*=vLm.x<0.?aoC:1.;' + (m.name === 'Putih.0' ? PUTIH : ''), '#include <lights_fragment_end>': '#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=mix(aoC*aoC,1.,.25);' };
    if (s && s[4]) frag['#include <normal_fragment_maps>'] = `vec3 n0=normalize(mat3(uCarInv)*inverseTransformDirection(normal,viewMatrix)); ${GRAIN.replace('GR', s[4].toFixed(1)).replace('GS', s[5].toFixed(2))}`;
    cache.set(id, patch(c, { mask: 0, cabin: true, lmap: true, ao: 'clamp(vColor.r,.002,1.)', frag, uniforms: { tWood: { value: wood } }, fragHead: 'uniform sampler2D tWood;' })); return cache.get(id);
  };
  // --- mirrors show a live rear view
  const rear = rt(512, 168, { depthBuffer: true, samples: 2 }), planar = (o, f) => { const G = o.geometry; G.computeBoundingBox(); const b = G.boundingBox, p = G.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const q = f((p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y)); uv[i * 2] = q[0]; uv[i * 2 + 1] = q[1]; } G.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); };
  M.mirror = new THREE.MeshBasicMaterial({ map: rear.texture, color: 0xd6dcdf }); const glassOut = patch(new THREE.MeshStandardMaterial({ color: 0xaab2b8, metalness: 1, roughness: .12 }), {}), sides = [];
  const display = new Display();
  for (const [name, node] of Object.entries(part)) node.traverse(o => {
    if (!o.isMesh) return; const m = o.material, k = m.name;
    if (name === 'screen') { planar(o, (u, v) => [u, v]); o.material = M.screen = patch(new THREE.MeshStandardMaterial({ color: 0x040505, roughness: .22, emissive: 0xffffff, emissiveMap: display.tex, emissiveIntensity: .16 }), { mask: 0, cabin: true, ao: '.6' }); }
    else if (name.startsWith('mirror')) { planar(o, name === 'mirror_mid' ? (u, v) => [1 - u, v] : name === 'mirror_l' ? (u, v) => [.98 - u * .42, .05 + v * .9] : (u, v) => [.44 - u * .42, .05 + v * .9]); o.material = M.mirror; if (name !== 'mirror_mid') sides.push(o); }
    else if (inside.has(name)) o.material = cabinMat(m);
    else if (M[name]) o.material = M[name];
    else if (name === 'glass' || name === 'windscreen') o.material = M.glassOut;
    else if (name === 'l_lens') o.material = M.lens;
    else if (k.startsWith('primary')) { o.material = M.paint; o.visible = false; }   // light panels, for cars seen from afar; our own come from body.glb
    else { const id = 'o' + k; if (!cache.has(id)) { const c = m.clone(); c.emissive?.setScalar(0); if (k.startsWith('platnomor')) c.color.setScalar(.12); c.roughness = Math.min(c.roughness, .82); cache.set(id, patch(c, { mask: 0 })); } o.material = cache.get(id); }
  });
  const paintwork = new THREE.Group(); paintwork.name = 'paintwork'; panels.scene.traverse(o => { if (o.isMesh) o.material = M.paint; }); paintwork.add(...panels.scene.children); g.add(paintwork);
  g.traverse(o => { if (o.isMesh && !o.material.transparent) o.renderOrder = -10; });   // nearest first: the cabin hides half the world
  const wheels = ['fl', 'fr', 'rl', 'rr'].map(k => { const n = part['wheel_' + k]; n.rotation.order = 'YXZ'; return n; });
  // knurled scroll wheels on the spokes
  { const S = part.steering, N = COLUMN, Y = new THREE.Vector3(0, N.z, -N.y), ray = new THREE.Raycaster(), q = 1 / S.scale.x; g.updateMatrixWorld(true);
    const px = new Uint8Array(256 * 4); for (let i = 0; i < 256; i++) { const a = i / 256 * Math.PI * 2, ridge = Math.sin(a * 32) > -.35 ? 1 : .42; px.fill(255 * ridge * (.25 + .75 * Math.max(0, Math.cos(a) * .72 + Math.sin(a) * .5)), i * 4, i * 4 + 3); px[i * 4 + 3] = 255; }
    const map = new THREE.DataTexture(px, 256, 1); map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
    const met = patch(new THREE.MeshStandardMaterial({ map, color: 0xb4b9bd, metalness: .25, roughness: .36 }), { mask: 0, cabin: true, ao: '.8' }), rub = patch(new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: .5 }), { mask: 0, cabin: true, ao: '.7' });
    for (const s of [-1, 1]) { const o = new THREE.Vector3(s * .122, 0, 0).addScaledVector(Y, -.006).add(S.position); ray.set(o.clone().addScaledVector(N, .3), N.clone().negate()); const h = ray.intersectObject(S, true)[0]; if (!h) continue;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(N) < 0) n.negate(); const k = new THREE.Group(); k.position.copy(h.point).sub(S.position).addScaledVector(n, -.003).multiplyScalar(q); k.scale.setScalar(q);
      const X = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize(); k.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, n.clone().cross(X), n));
      const w = new THREE.Mesh(new THREE.CylinderGeometry(.0085, .0085, .012, 40), met); w.rotation.z = Math.PI / 2; const b = new THREE.Mesh(new THREE.CylinderGeometry(.0128, .0128, .0008, 36), rub); b.rotation.x = Math.PI / 2; b.position.z = .0036; b.scale.z = 1.1; w.renderOrder = b.renderOrder = -10; k.add(w, b); S.add(k); } }
  return { root: g, part, wheels, M, paint, display, rear, cabinMat, outside: on => { for (const o of sides) o.material = on ? glassOut : M.mirror; } };
}
