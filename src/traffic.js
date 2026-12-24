// Other people on the road: someone's tail lamps far ahead, and now and then a car coming the other way.
import * as THREE from 'three';
import { patch } from './gfx.js';
import { road, corridorH, limitAt, mix, noise } from './world.js';
let dark, front, tail;
/** Our own car's outer shell, merged into a few pieces that every other car shares. */
let kit; function pieces(car) {
  if (kit) return kit; const V = new THREE.Vector3(), rel = new THREE.Matrix4(), N3 = new THREE.Matrix3(); car.root.updateMatrixWorld(true);
  const merge = (list, inv) => { // [mesh, kind] -> one geometry per kind
    const by = new Map(); for (const [o, kind] of list) { const k = typeof kind === 'string' ? kind : kind.uuid; if (!by.has(k)) by.set(k, { kind, P: [], N: [], U: [], C: [], I: [] }); const q = by.get(k), g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, b = q.P.length / 3; rel.multiplyMatrices(inv, o.matrixWorld); N3.getNormalMatrix(rel);
      for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(rel); q.P.push(V.x, V.y, V.z); V.fromBufferAttribute(n, i).applyMatrix3(N3).normalize(); q.N.push(V.x, V.y, V.z); q.U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); q.C.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1); }
      const ix = g.index, flip = rel.determinant() < 0, m = ix ? ix.count : p.count; for (let i = 0; i < m; i += 3) { const a = [0, 1, 2].map(r => b + (ix ? ix.getX(i + r) : i + r)); q.I.push(a[0], a[flip ? 2 : 1], a[flip ? 1 : 2]); } }
    return [...by.values()].map(q => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(q.C, 3)); g.setIndex(q.I); return [q.kind, g]; });
  };
  const body = [], wheels = [];
  for (const c of car.root.children) {
    const b = c.name.replace(/\.?00\d$/, ''); if (['interior', 'steering', 'screen', 'mirror_mid', 'l_ind', 'l_lens', 'paintwork', ''].includes(b)) continue; const list = [];
    c.traverse(o => { if (o.isMesh) list.push([o, o.material === car.M.paint ? 'paint' : b === 'l_front' ? 'front' : b === 'l_tail' || b === 'l_brake' ? 'tail' : b === 'glass' || b === 'windscreen' || b.startsWith('l_') ? 'dark' : o.material]); });
    if (b.startsWith('wheel')) wheels.push([c, merge(list, c.matrixWorld.clone().invert())]); else body.push(...list);
  }
  // from a distance: points closer than a hand's width melt together, which leaves a few thousand triangles
  const all = [...body]; for (const c of car.root.children) if (c.name.startsWith('wheel')) c.traverse(o => { if (o.isMesh) all.push([o, 'dark']); }); const far = merge(all.map(([o, k]) => [o, typeof k === 'string' ? k : 'dark']), car.root.matrixWorld.clone().invert()).map(([k, g]) => {
    const s = .075, p = g.attributes.position, n = g.attributes.normal, id = new Map(), at = new Uint32Array(p.count), A = [], ix = g.index, I = [], seen = new Set(); for (let i = 0; i < p.count; i++) { const key = Math.round(p.getX(i) / s) + ',' + Math.round(p.getY(i) / s) + ',' + Math.round(p.getZ(i) / s); let q = id.get(key); if (q === undefined) { id.set(key, q = A.length); A.push([0, 0, 0, 0, 0, 0, 0]); } at[i] = q; const a = A[q]; a[0] += p.getX(i); a[1] += p.getY(i); a[2] += p.getZ(i); a[3] += n.getX(i); a[4] += n.getY(i); a[5] += n.getZ(i); a[6]++; }
    for (let i = 0; i < ix.count; i += 3) { const a = at[ix.getX(i)], b = at[ix.getX(i + 1)], c = at[ix.getX(i + 2)]; if (a === b || b === c || a === c) continue; const key = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(key)) continue; seen.add(key); I.push(a, b, c); }
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(A.flatMap(a => [a[0] / a[6], a[1] / a[6], a[2] / a[6]]), 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(A.flatMap(a => { const l = Math.hypot(a[3], a[4], a[5]) || 1; return [a[3] / l, a[4] / l, a[5] / l]; }), 3)); f.setIndex(I); return [k, f]; });
  return kit = { body: merge(body, car.root.matrixWorld.clone().invert()), wheels, far };
}
/** other cars share one paint shader; only the colour differs */
let coat0; function coat(col) { coat0 ||= patch(new THREE.MeshPhysicalMaterial({ metalness: .35, roughness: .4, clearcoat: 1, clearcoatRoughness: .08 })); const m = coat0.clone(); m.defines = { ...coat0.defines }; m.onBeforeCompile = coat0.onBeforeCompile; m.customProgramCacheKey = coat0.customProgramCacheKey; m.color.set(col); return m; }
/** a light copy of our own car's body in another colour, with or without its lamps lit */
export function shell(car, col, lit = true) {
  dark ||= patch(new THREE.MeshStandardMaterial({ color: 0x040506, roughness: .08 })); const E = (c, k) => patch(new THREE.MeshStandardMaterial({ color: 0x100606, emissive: c, emissiveIntensity: k, roughness: .3 })); front ||= E(0xfff6e8, 7); tail ||= E(0xff1408, .8);
  const paint = coat(col), g = new THREE.Group(), K = pieces(car), look = k => k === 'paint' ? paint : k === 'front' ? (lit ? front : dark) : k === 'tail' ? (lit ? tail : dark) : k === 'dark' ? dark : k, put = (list, to) => { for (const [k, geo] of list) to.add(new THREE.Mesh(geo, look(k))); };
  const lod = new THREE.LOD(), low = new THREE.Group(); lod.userData.wheels = []; put(K.far, low); lod.addLevel(g, 0); lod.addLevel(low, 55); put(K.body, g); for (const [c, list] of K.wheels) { const w = new THREE.Group(); w.name = c.name; w.position.copy(c.position); w.quaternion.copy(c.quaternion); w.scale.copy(c.scale); put(list, w); g.add(w); lod.userData.wheels.push(w); } return lod;
}
export class Traffic {
  constructor(car, glow, beam) {
    this.glow = glow; this.group = new THREE.Group();
    this.cars = [[0x7b1a14, -1, 20], [0xb9bec2, -1, 23], [0x1d3247, 1, 19]].map(([col, dir, v], n) => {
      const g = shell(car, col);
      this.group.add(g); return { g, dir, v, base: v, s: 0, rel: 0, wheels: g.userData.wheels, ids: [0, 1].map(() => glow.k++), y: NaN, n };
    });
    this.light = new THREE.SpotLight(0xfff4e2, 0, 0, 28 * Math.PI / 180, 0, 2); this.light.map = beam; this.light.shadow.mapSize.set(1024, 512); this.light.shadow.camera.far = 200; this.ready = false; this.onc = new THREE.Vector4(); this.pass = 0; this.gap = 1e9; this.lead = 0; this.list = [];
  }
  spawn(c, i, dir, first) { c.s = i + dir * (c.dir > 0 ? 230 : (first ? 420 + c.n * 900 : 900 + Math.random() * 1500)); c.v = c.base * (.92 + Math.random() * .16); }
  update(dt, t, st, dir, herd) {
    const N = road.N; if (!this.ready) { this.ready = true; for (const c of this.cars) this.spawn(c, st.i, dir, true); } this.list.length = 0; this.gap = 1e9; let near = null, nd = 420; this.pass = 0;
    for (const c of this.cars) {
      const way = c.dir * dir; let rel = ((c.s - st.i) * dir % N + N * 1.5) % N - N / 2; const pr = c.rel; c.rel = rel;
      if (c.dir > 0) { const want = 210 + 110 * noise(t * .011, 3); c.v = mix(c.v, Math.min(25, Math.max(2, st.v + (want - rel) * .05)), 1 - Math.exp(-dt * .6)); if (rel < -60 || rel > 900) this.spawn(c, st.i, dir); this.gap = rel > 0 ? rel : 1e9; this.lead = c.v; }
      else { if (rel < -180 || rel > 3200) this.spawn(c, st.i, dir); c.v = mix(c.v, Math.min(c.base, limitAt(Math.round(c.s)) / 3.6), 1 - Math.exp(-dt * .6)); if (pr > 0 && rel <= 0 && pr < 30) this.pass = 1; }
      { const g = herd.block(Math.floor(c.s), way, 90) - 12; if (g < 80) c.v = Math.min(c.v, Math.sqrt(Math.max(0, 2 * 2.6 * g))); }   // everybody stops for reindeer
      c.s = (c.s + way * c.v * dt + N) % N; const i = Math.floor(c.s), f = c.s - i, j = road.w(i + 1), tx = mix(road.tx[i], road.tx[j], f) * way, tz = mix(road.tz[i], road.tz[j], f) * way, d = 1.8 * way, x = mix(road.x[i], road.x[j], f) - tz * 1.8, z = mix(road.z[i], road.z[j], f) + tx * 1.8;
      const y = mix(corridorH(i, d, x, z), corridorH(j, d, x, z), f), h = Math.atan2(-tx, -tz), a = road.w(i + 2), b = road.w(i - 2); c.y = y; c.g.position.set(x, y, z); c.g.rotation.set(Math.atan((road.y[a] - road.y[b]) * way / (4 * road.ds)), h, 0, 'YXZ'); for (const w of c.wheels) w.rotation.x -= c.v * dt / .335; const D = Math.hypot(x - st.x, z - st.z); c.g.visible = D < 700;
      const R = [-tz, tx]; for (const s of [0, 1]) { const o = s ? .68 : -.68, F = c.dir > 0 ? -2.3 : 2.16, cs = c.dir > 0 ? [1, .05, .02] : [1, .95, .86]; this.glow.set(c.ids[s], x + tx * F + R[0] * o, y + (c.dir > 0 ? .84 : .66), z + tz * F + R[1] * o, cs, c.dir > 0 ? 1.8 : 9, c.dir > 0 ? .10 : .13); }
      if (c.dir < 0 && rel > -8 && D < nd) { nd = D; near = c; } if (rel > -6 && rel < 75) this.list.push({ d: c.dir > 0 ? 1.8 : -1.8, z: rel });
    }
    if (near) { near.g.updateMatrixWorld(); this.light.position.set(0, .66, -2.1).applyMatrix4(near.g.matrixWorld); this.light.target.position.set(0, .30, -22).applyMatrix4(near.g.matrixWorld); this.light.intensity = 9 * Math.min(1, (430 - nd) / 60); this.light.updateMatrixWorld(); this.light.target.updateMatrixWorld(); } else this.light.intensity = 0;
    this.near = near ? nd : 1e9; this.onc.set(0, 0, 0, 0); if (near && nd < 160) { this.onc.copy(new THREE.Vector4(this.light.position.x, this.light.position.y + .1, this.light.position.z, 1)); }
  }
}
