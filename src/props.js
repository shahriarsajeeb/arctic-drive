// Snow-loaded treeline spruces ("tykky") and glacial boulders, instanced per block of land.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from './gfx.js';
import { road, atI, nearRoad, terrainH, lakeE, padAt, BIO, fieldL, bridge, mireK, TREELINE, rng, noise, smooth, clamp } from './world.js';
/** a spruce buried in packed rime and snow: every branch carries its own drooping cushion, the top leans over, dark twigs only in the hollows */
function tykkyGeometry(seed, rings, segs) {
  const P = [], C = [], I = [], R = rng(seed * 7 + 3), bend = .2 + R() * .7, ba = R() * 6.28, n0 = R() * 50, fat = .82 + R() * .3, L = [];
  for (let k = 0, t = .05; t < .93; k++) { const n = Math.max(2, Math.round(6.5 * (1 - t) + 1)), o = R() * 6.28; for (let i = 0; i < n; i++) L.push([t + (R() - .5) * .045, o + (i + (R() - .5) * .7) / n * Math.PI * 2, .55 + R() * .75, .8 + R() * .5]); t += .056 + R() * .03; }   // height, bearing, reach, size
  for (let j = 0; j <= rings; j++) { const t = j / rings, y = 6.4 * t, core = 1.02 * Math.pow(1 - t, .74) + .10; for (let i = 0; i < segs; i++) {
    const a = i / segs * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); let m = 0;
    for (const [lt, la, lr, ls] of L) { const v = (t - lt) / (.040 * ls); if (v > 2.6 || v < -3.4) continue; let u = Math.atan2(Math.sin(a - la), Math.cos(a - la)) / (.29 * ls * (1 + 1.7 * lt)); const w = v > 0 ? v * v * .9 : v * v * .42; m = Math.max(m, lr * Math.exp(-u * u - w)); }   // steep underneath, rounded above
    const big = noise(ca * 1.4 + n0, t * 5 + sa * 1.4), fine = noise(ca * 4 + n0, t * 22 + sa * 4);
    const r = core * fat * (.60 + .50 * m + .16 * big + .05 * fine) * (t > .94 ? Math.sqrt(Math.max(0, (1 - t) / .06)) : 1) * (.70 + .30 * smooth(0, .08, t)), o = bend * Math.pow(t, 2.8);
    P.push(ca * r + Math.cos(ba) * o, y - .5 * Math.pow(t, 6) * bend - .16 * m * (1 - t), sa * r + Math.sin(ba) * o); const dk = clamp((.34 - m) * 2.6 - big * .5) * (1 - t * .55) * .8; C.push(.67 * (1 - dk) + .035 * dk, .74 * (1 - dk) + .05 * dk, .83 * (1 - dk) + .045 * dk);
    if (j < rings) { const k = j * segs + i, l = j * segs + (i + 1) % segs; I.push(k, k + segs, l, l, k + segs, l + segs); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function boulder(seed, detail) { const o = new THREE.IcosahedronGeometry(1, detail); o.deleteAttribute('uv'); o.deleteAttribute('normal'); const g = mergeVertices(o, 1e-3), p = g.attributes.position, n = seed * 13.7; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = .82 + .30 * noise(x * 1.1 + n, z * 1.1 + y * .8) + .12 * noise(x * 3 + n, y * 3 - z * 2); p.setXYZ(i, x * r, y * r * .72, z * r); } g.computeVertexNormals(); return g; }
export class Props {
  constructor() { this.group = new THREE.Group(); this.cells = []; this.near = []; }
  build(tykky) {
    const cell = (list, size, make) => { const m = new Map(); for (const q of list) { const k = Math.floor(q[0] / size) + '|' + Math.floor(q[2] / size); let c = m.get(k); if (!c) m.set(k, c = []); c.push(q); } let n = 0; for (const c of m.values()) make(c, n++); }, Q = new THREE.Object3D(), R = rng(31);
    const tm = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), { defines: { SNOW: '' }, wrap: .42 }), T = [1, 2, 3, 4].map(s => [tykkyGeometry(s, 66, 26), tykkyGeometry(s, 30, 13), tykkyGeometry(s, 13, 7), tykkyGeometry(s, 7, 5)]);
    cell(tykky, 64, (c, n) => { const kind = n % 4, me = new THREE.InstancedMesh(T[kind][2], tm, c.length); c.forEach(([x, y, z, s], i) => { Q.position.set(x, y - .15, z); Q.rotation.set((R() - .5) * .10, R() * 6.28, (R() - .5) * .10); const w = s * (.85 + R() * .3); Q.scale.set(w, s * (.8 + R() * .45), w); Q.updateMatrix(); me.setMatrixAt(i, Q.matrix); }); me.computeBoundingSphere(); this.cells.push({ me, far: 950, kind, lod: T[kind] }); this.group.add(me); });
    // close to the eye every tree picks its own level of detail
    for (let k = 0; k < 4; k++) this.near.push(T[k].slice(0, 3).map((g, l) => { const me = new THREE.InstancedMesh(g, tm, 420); me.count = 0; me.instanceMatrix.setUsage(THREE.DynamicDrawUsage); me.frustumCulled = false; me.castShadow = l < 2; this.group.add(me); return me; })); for (const k of this.near) k.reach = [14 ** 2, 78 ** 2];
    // boulders: thick along the lake shore and on the fell, rare in the woods, none on the mire
    const rocks = [], r2 = rng(8); for (let i = 0; i < road.N; i += 3) for (let k = 0; k < 2; k++) { const d = (r2() < .5 ? -1 : 1) * (10.5 + 95 * r2() ** 1.5), a = r2(), b = r2(), c = r2(), p = atI(i, d); if (Math.abs(Math.abs(nearRoad(p.x, p.z).d) - Math.abs(d)) > 3) continue; const [e] = lakeE(p.x, p.z), shore = e > .965 && e < 1.22 ? 1 : 0; if (e < .965 || a > fieldL(BIO.rock, p.x, p.z) * (shore ? .85 : .16) || bridge[i] || padAt(i, d) > 0 || mireK(p.x, p.z) > .2) continue; rocks.push([p.x, terrainH(p.x, p.z), p.z, .22 + 1.0 * b * b * b + (shore ? .15 : 0), c]); }
    const rm = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 }), { defines: { SNOW: '' }, wrap: .3, vertHead: 'varying vec3 vWn; varying vec3 vWp;', vert: { '#include <begin_vertex>': '#include <begin_vertex>\nvWn=mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal; vWp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;' }, fragHead: 'varying vec3 vWn; varying vec3 vWp;', frag: { '#include <color_fragment>': 'float up=normalize(vWn).y+(vn(vWp.xz*4.)-.5)*.35+(vn(vWp.zy*7.)-.5)*.2; diffuseColor.rgb=mix(vec3(.105,.10,.098)*(.6+.8*vn(vWp.xy*9.+vWp.z*5.)),vec3(.70,.76,.84),smoothstep(.28,.46,up));' } }), B = [1, 2, 3].map(s => [5, 2, 1].map(l => boulder(s, l)));
    for (const b of B) { const k = b.map(g => { const me = new THREE.InstancedMesh(g, rm, 900); me.count = 0; me.instanceMatrix.setUsage(THREE.DynamicDrawUsage); me.frustumCulled = false; this.group.add(me); return me; }); k.reach = [24 ** 2, 78 ** 2]; this.near.push(k); }
    cell(rocks, 96, (c, n) => { const kind = 4 + n % 3, me = new THREE.InstancedMesh(B[n % 3][2], rm, c.length); c.forEach(([x, y, z, s, a], i) => { Q.position.set(x, y + s * .12, z); Q.rotation.set(0, a * 6.28, 0); Q.scale.set(s * (1 + a * .5), s, s); Q.updateMatrix(); me.setMatrixAt(i, Q.matrix); }); me.computeBoundingSphere(); this.cells.push({ me, far: 420, kind }); this.group.add(me); }); this.count = [tykky.length, rocks.length];
  }
  update(cam) {
    const p = cam.position; if (this.last && this.last.distanceToSquared(p) < 9) return; (this.last ||= new THREE.Vector3()).copy(p); for (const k of this.near) for (const m of k) m.count = 0;
    for (const c of this.cells) {
      const s = c.me.boundingSphere, d = Math.hypot(s.center.x - p.x, s.center.z - p.z) - s.radius; c.close = d < 78; c.me.visible = d < c.far && !c.close; if (c.lod) { const g = c.lod[d > 230 ? 3 : 2]; if (c.me.geometry !== g) c.me.geometry = g; } c.d = d; if (!c.close) continue;
      const a = c.me.instanceMatrix.array, L = this.near[c.kind]; for (let i = 0; i < c.me.count; i++) { const q = (a[i * 16 + 12] - p.x) ** 2 + (a[i * 16 + 14] - p.z) ** 2, m = L[q < L.reach[0] ? 0 : q < L.reach[1] ? 1 : 2]; if (m.count < m.instanceMatrix.count) m.instanceMatrix.array.set(a.subarray(i * 16, i * 16 + 16), m.count++ * 16); }
    }
    for (const k of this.near) for (const m of k) { m.visible = m.count > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; }
  }
  /** plain versions only, for the small picture in the rear-view mirror */
  mirror(on) { for (const c of this.cells) c.me.visible = on ? c.d < 320 : c.d < c.far && !c.close; for (const k of this.near) for (const m of k) m.visible = !on && m.count > 0; }
}
