// Painted panels at high quality: node pack_body.mjs car_grouped.glb body.glb [largest error in metres]
// Reflections show every bump, so the panels keep their authored normals (12 bit) and are thinned with the normals as a constraint.
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
const [src, out, err = '.0004'] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), doc = await io.read(src);
const V = [], I = [], seen = new Map();
for (const node of doc.getRoot().listNodes()) { const me = node.getMesh(); if (!me) continue; const M = node.getWorldMatrix(); for (const p of me.listPrimitives()) {
  if (!p.getMaterial()?.getName().startsWith('primary')) continue; const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), X = p.getIndices(), a = [], b = [];
  for (let t = 0; t < X.getCount(); t++) { const i = X.getScalar(t); P.getElement(i, a); N.getElement(i, b); const q = [0, 1, 2].map(r => M[r] * a[0] + M[4 + r] * a[1] + M[8 + r] * a[2] + M[12 + r]), n = [0, 1, 2].map(r => M[r] * b[0] + M[4 + r] * b[1] + M[8 + r] * b[2]), l = Math.hypot(...n) || 1; for (let r = 0; r < 3; r++) n[r] /= l;
    const k = q.map(v => Math.round(v * 2e4)) + '|' + n.map(v => Math.round(v * 60)); let j = seen.get(k); if (j === undefined) { seen.set(k, j = V.length); V.push([...q, ...n]); } I.push(j); } } }
const n = V.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); V.forEach((v, i) => { pos.set(v.slice(0, 3), i * 3); nor.set(v.slice(3), i * 3); });
const idx = new Uint32Array(I), ext = MeshoptSimplifier.getScale(pos, 3), [thin, e] = +err ? MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, nor, 3, [.35, .35, .35], null, 0, +err / ext, []) : [idx, 0];
const [remap, count] = MeshoptEncoder.reorderMesh(thin, true, true), P2 = new Float32Array(count * 3), N2 = new Float32Array(count * 3); for (let i = 0; i < n; i++) if (remap[i] !== 0xffffffff) for (let r = 0; r < 3; r++) { P2[remap[i] * 3 + r] = pos[i * 3 + r]; N2[remap[i] * 3 + r] = nor[i * 3 + r]; }
const d = new Document(), buf = d.createBuffer(), acc = (t, a) => d.createAccessor().setType(t).setArray(a).setBuffer(buf), prim = d.createPrimitive().setIndices(acc('SCALAR', thin)).setAttribute('POSITION', acc('VEC3', P2)).setAttribute('NORMAL', acc('VEC3', N2)).setMaterial(d.createMaterial('primary'));
d.createScene().addChild(d.createNode('paintwork').setMesh(d.createMesh('paintwork').addPrimitive(prim)));
await d.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12 })); await io.write(out, d);
console.log(`${idx.length / 3} triangles, ${n} vertices -> ${thin.length / 3}, ${count}; deviation ${(e * ext * 1000).toFixed(2)} mm`);
