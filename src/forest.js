// ~200k trees. Near: branch-card meshes built from ray-traced snowy fir sprays. Far: 8-view impostors.
import * as THREE from 'three';
import { patch, tex, U } from './gfx.js';
import { road, nearRoad, terrainH, forest, rng, smooth, noise, TREELINE, CONIFER, BIO, fieldL, bridge, mireK, clamp } from './world.js';
import { raw } from './load.js';

const NEAR = 74, L0 = 30, L1 = 50, CELL = 128;
const V = { spruce: [0, 1, 2], young: 3, pine: [4, 5], birch: 6, bush: 7 };

const XF = /* glsl */`
attribute vec4 iA; attribute vec4 iB; uniform vec3 uCam; uniform float uTime; uniform vec4 uFade; varying float vFade; varying vec3 vCol2;
vec3 rotY(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}`;
const FADEF = /* glsl */`
varying float vFade;
void ditherFade(){ float n=h21(gl_FragCoord.xy); if(vFade>=0.?n>vFade:n<1.+vFade) discard; }
float cover(float a,float lod){ float s=clamp((a-.5)/max(fwidth(a),.08)+.5,0.,1.); return clamp(mix(s,smoothstep(.12,.62,a),smoothstep(1.,3.,lod))+(h21(gl_FragCoord.xy+17.)-.5)*.16,0.,1.); }`;
// vFade: 1 = opaque, 0..1 fading, negative = complementary pattern so the two LODs never overlap

function meshMaterial(t) {
  const uni = { tCol: { value: t.bc }, tNor: { value: t.bn }, tBark: { value: t.bark }, uFade: { value: new THREE.Vector4() }, uBark: { value: new THREE.Color() } };
  const vHead = XF + 'attribute vec4 aTan; attribute vec3 aC; varying vec3 vT; varying vec3 vC; varying vec2 vU; varying vec3 vOut; varying float vW1; varying float vRime;';
  const place = /* glsl */`
    float ds=distance(iA.xyz,uCam); vFade = ds<uFade.x?0.:ds<uFade.y?-(1.-(ds-uFade.x)/max(uFade.y-uFade.x,.01))-.0001:ds<uFade.z?1.:ds<uFade.w?1.-(ds-uFade.z)/(uFade.w-uFade.z):0.;
    if(ds<uFade.y&&ds>=uFade.x) vFade=-(ds-uFade.x)/max(uFade.y-uFade.x,.01);
    float sway=(sin(uTime*.9+iA.x*.3+iA.z*.2)*.6+sin(uTime*2.1+iA.z))*.006*aC.z*aC.z*position.y;
    transformed=rotY(position*vec3(1.,1.,1.),iB.x)*iA.w+vec3(sway,position.y<.12?-.55:0.,sway*.6)+iA.xyz;`;
  const m = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .85, alphaToCoverage: true, color: 0xffffff }), {
    defines: { SNOW: '' }, wrap: .45, uniforms: uni, vertHead: vHead,
    vert: {
      '#include <beginnormal_vertex>': 'vec3 objectNormal=rotY(normal,iB.x);',
      '#include <begin_vertex>': 'vec3 transformed; ' + place + ' vT=normalMatrix*rotY(aTan.xyz,iB.x); vW1=aTan.w; vC=vec3(aC.xy,iB.z); vRime=iB.w; vU=uv; vOut=normalMatrix*normalize(vec3(transformed.x-iA.x,.35*length(transformed.xz-iA.xz)+.05,transformed.z-iA.z));',
    },
    fragHead: FADEF + 'varying vec3 vT; varying vec3 vC; varying vec2 vU; varying vec3 vOut; varying float vW1; varying float vRime; uniform sampler2D tCol,tNor,tBark; uniform vec3 uBark;',
    frag: {
      '#include <color_fragment>': /* glsl */`
        ditherFade(); bool wood=vC.y>.5; vec4 tx;
        if(wood){ tx=vec4(texture2D(tBark,vU).rgb*uBark,1.); }
        else { vec2 sz=vU*vec2(2048.,1536.); vec2 dx=dFdx(sz),dy=dFdy(sz); float lod=max(.5*log2(max(dot(dx,dx),dot(dy,dy))),0.); tx=texture2D(tCol,vU,min(0.,4.-lod)); tx.a=cover(tx.a,lod); if(tx.a<.08) discard;
          float sn=smoothstep(.30,.62,dot(tx.rgb,vec3(.333))); tx.rgb=mix(tx.rgb*vec3(.34,.40,.36),tx.rgb*vec3(.86,.895,.94),sn); tx.rgb=mix(tx.rgb,vec3(.50,.56,.65),vRime*.85); }
        diffuseColor=vec4(tx.rgb*mix(1.,vC.x,.85)*vC.z,tx.a);`,
      '#include <normal_fragment_maps>': /* glsl */`
        { vec3 N0=normalize(vNormal), Tg=normalize(vT), Bg=cross(N0,Tg)*vW1; vec3 Vw=normalize(vViewPosition); if(dot(N0,Vw)<0.) N0=-N0;
          if(wood) normal=N0; else { vec3 tn=texture2D(tNor,vU).xyz*2.-1.; normal=normalize(Tg*tn.x+Bg*tn.y+N0*max(tn.z,.15)+normalize(vOut)*.40); } }`,
    },
  });
  m.userData.uni = uni;
  // shadow caster
  const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: .4 });
  d.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + XF + 'attribute vec3 aC; varying vec2 vU; varying float vWd;').replace('#include <begin_vertex>', 'vec3 transformed; ' + place + ' vU=uv; vWd=aC.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; varying float vWd; uniform sampler2D tCol;').replace('#include <alphatest_fragment>', 'if(vWd<.5&&texture2D(tCol,vU).a<.35) discard;');
  };
  return { m, d };
}

/** The third level: the same sprays as single flat cards, a third fewer and a little larger, on the thicker wood only. */
function thin(l, bin, seed) {
  const P = new Float32Array(new Float32Array(bin, l.p[0], l.p[1])), U = new Float32Array(bin, l.u[0], l.u[1]), C = new Uint8Array(bin, l.c[0], l.c[1]), I = new Uint16Array(bin, l.i[0], l.i[1]), n = P.length / 3, up = Array.from({ length: n }, (_, i) => i), top = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, parts = new Map(), out = [], R = rng(seed);
  for (let k = 0; k < I.length; k += 3) { const a = top(I[k]); up[top(I[k + 1])] = a; up[top(I[k + 2])] = a; } for (let k = 0; k < I.length; k += 3) { const a = top(I[k]); if (!parts.has(a)) parts.set(a, []); parts.get(a).push(I[k], I[k + 1], I[k + 2]); }
  const wood = [...parts.values()].filter(t => C[t[0] * 4 + 1] > 127).map(t => { let r = 0; for (const i of t) r = Math.max(r, Math.hypot(P[i * 3] - P[t[0] * 3], P[i * 3 + 1] - P[t[0] * 3 + 1], P[i * 3 + 2] - P[t[0] * 3 + 2])); return [r, t]; }).sort((a, b) => b[0] - a[0]); wood.slice(0, Math.ceil(wood.length * .4)).forEach(([, t]) => out.push(...t));
  for (const t of parts.values()) { if (C[t[0] * 4 + 1] > 127 || (R() < .33 && parts.size > 120)) continue; const v = [...new Set(t)], c = [0, 0, 0]; for (const i of v) for (let q = 0; q < 3; q++) c[q] += P[i * 3 + q] / v.length;
    if (parts.size > 120) for (const i of v) for (let q = 0; q < 3; q++) P[i * 3 + q] = c[q] + (P[i * 3 + q] - c[q]) * 1.2; if (v.length <= 4) { out.push(...t); continue; } const far = (a, b) => v.reduce((m, i) => a * U[i * 2] + b * U[i * 2 + 1] > a * U[m * 2] + b * U[m * 2 + 1] ? i : m), q = [far(-1, -1), far(1, -1), far(1, 1), far(-1, 1)]; out.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  return { P, I: new Uint16Array(out) };
}
export class Forest {
  constructor(quality) { this.q = quality; this.group = new THREE.Group(); this.cells = new Map(); this.last = new THREE.Vector3(1e9, 0, 0); this.tykky = []; }

  /** can be called early, so that the download runs while the ground is being built */
  fetch() {
    return this.files ??= Promise.all([fetch('assets/trees/trees.json').then(r => r.json()), raw('assets/trees/trees.bin'),
      tex('assets/trees/branch_col.webp', { srgb: true, clamp: true, aniso: 4 }), tex('assets/trees/branch_nor.webp', { clamp: true, aniso: 4 }),
      tex('assets/trees/imp_col.webp', { srgb: true, clamp: true, aniso: 4 }), tex('assets/trees/imp_nor.webp', { clamp: true, aniso: 4 }), tex('assets/tex/bark_c.webp', { srgb: true })]);
  }
  async load(tick) {
    const [meta, bin, bc, bn, ic, inn, bark] = await this.fetch();
    this.meta = meta; this.sets = [];
    const barkCol = { spruce: [.55, .5, .47], pine: [1.15, .72, .46], birch: [1.5, 1.48, 1.46] };
    meta.forEach((t, ti) => [...t.lod, t.lod[1]].forEach((l, li) => {
      const g = new THREE.InstancedBufferGeometry(), low = li === 2 && thin(l, bin, ti + 5);
      g.setAttribute('position', new THREE.BufferAttribute(low ? low.P : new Float32Array(bin, l.p[0], l.p[1]), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, l.n[0], l.n[1]), 4, true));
      g.setAttribute('aTan', new THREE.BufferAttribute(new Int8Array(bin, l.t[0], l.t[1]), 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, l.u[0], l.u[1]), 2));
      g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(bin, l.c[0], l.c[1]), 4, true));
      g.setIndex(new THREE.BufferAttribute(low ? low.I : new Uint16Array(bin, l.i[0], l.i[1]), 1));
      const cap = li ? 900 : 90, A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', A); g.setAttribute('iB', B); g.instanceCount = 0;
      const { m, d } = meshMaterial({ bc, bn, bark }); m.userData.uni.uBark.value.setRGB(...barkCol[t.kind]);
      m.userData.uni.uFade.value.set(...[[-2, -1, L0 - 4, L0], [L0 - 4, L0, L1 - 4, L1], [L1 - 4, L1, NEAR - 8, NEAR]][li]);
      const me = new THREE.Mesh(g, m); me.customDepthMaterial = d; me.castShadow = true; me.receiveShadow = true; me.frustumCulled = false;
      this.group.add(me); this.sets.push({ g, A, B, cap, me });
    }));
    await tick(.05);
    // --- scatter
    const R = rng(4242), out = new Map(), cellOf = (x, z) => ((Math.floor(x / CELL) + 512) << 11) | (Math.floor(z / CELL) + 512);
    const seen = new Uint8Array(1024 * 1024), blocks = [];
    for (let i = 0; i < road.N; i += 8) { const cx = Math.floor(road.x[i] / 16) + 512, cz = Math.floor(road.z[i] / 16) + 512, r = this.q.forestReach; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const k = (cz + b) * 1024 + cx + a; if (!seen[k]) { seen[k] = 1; blocks.push(k); } } }
    let count = 0, done = 0;
    for (const k of blocks) {
      const bx = (k % 1024 - 512) * 16, bz = (Math.floor(k / 1024) - 512) * 16;
      for (let q = 0; q < 16; q++) {
        const x = bx + (q % 4 + R()) * 4, z = bz + ((q >> 2) + R()) * 4, r1 = R(), r2 = R(), r3 = R(), r4 = R();
        const nr = nearRoad(x, z), d = Math.abs(nr.d); if (d < 10.2 + 5 * bridge[nr.i] || d > this.q.forestReach * 16) continue;
        const thin = 1 - .70 * smooth(45, 190, d); if (r1 > thin) continue;
        const h = terrainH(x, z), f = forest(x, z, h);
        const edge = smooth(10.2, 15, d) * .75 + .25;
        if (r2 > f * .92 * edge) continue; const bog = mireK(x, z) > .45;
        // who grows here: region first, then height; conifers give way to birch, birch to bare fell
        const high = smooth(CONIFER - 26, CONIFER + 8, h + 8 * noise(x / 70, z / 70)), top = smooth(TREELINE - 40, TREELINE, h), grove = .55 + .9 * smooth(-.35, .35, noise(x / 95 + 40, z / 95)), stand = noise(x / 240 - 9, z / 240 + 4);
        let pine = fieldL(BIO.pine, x, z) * (1 - high) * (1 + .7 * stand), spruce = fieldL(BIO.spruce, x, z) * (1 - .9 * high) * (1 - .7 * stand), birch = fieldL(BIO.birch, x, z) * grove + high * 1.2 + (d < 17 ? .08 : 0), sum = pine + spruce + birch; pine /= sum; spruce /= sum;
        const sz = fieldL(BIO.size, x, z), tyk = fieldL(BIO.tykky, x, z); let v, s;
        if (r3 < pine) { if (bog || r4 < .10) { v = r4 < .6 ? V.young : V.pine[r4 < .8 ? 0 : 1]; s = (bog ? .34 : .5) + r1 * .5; if (v !== V.young) s *= .72; } else { v = V.pine[r4 < .55 ? 0 : 1]; s = .72 + (r4 * 9 % 1) * .42; } }
        else if (r3 < pine + spruce) { const loaded = tyk * smooth(52, 84, h) + tyk * .12; if (r1 < loaded / Math.max(thin, .3)) { this.tykky.push([x, h, z, (.62 + r4 * .62) * (1 - .30 * top)]); continue; } if (r4 < .24 || bog) { v = V.young; s = .45 + r4 * 2; } else { v = V.spruce[(r4 * 91 | 0) % 3]; s = .68 + (r4 * 7 % 1) * .46; } }
        else { v = (r4 < .34 + .30 * top || d < 15) ? V.bush : V.birch; s = v === V.bush ? .5 + r1 * .6 : .72 + r4 * .42; }
        s *= sz * (1 - .34 * top) * (1 + .06 * smooth(60, 200, d)); if (d < 13) s = Math.min(s, .8);
        const key = cellOf(x, z); let c = out.get(key); if (!c) out.set(key, c = []);
        c.push(x, h - .06, z, s, R() * 6.283, v, .84 + R() * .2, v > 5 ? clamp(.10 + .75 * smooth(48, 104, h) + .35 * noise(x / 60 + 7, z / 60) + (R() - .5) * .2) : 0); count++;   // last value: hoarfrost on birch twigs
      }
      if (++done % 1200 === 0) await tick(.05 + .95 * done / blocks.length);
    }
    this.count = count;
    // --- impostors, one draw per cell
    const uni = { tIC: { value: ic }, tIN: { value: inn }, uFade: { value: new THREE.Vector4(NEAR - 8, NEAR, 860, 1000) }, uSz: { value: meta.map(t => t.size) } };
    const im = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .9, alphaToCoverage: true }), {
      defines: { SNOW: '' }, wrap: .45, uniforms: uni,
      vertHead: XF + 'uniform float uSz[8]; varying vec4 vUV; varying float vMix; varying vec3 vRt; varying float vTint; varying float vH; varying vec2 vBi;',
      vert: {
        '#include <beginnormal_vertex>': 'vec3 toC=uCam-iA.xyz; toC.y=0.; toC=normalize(toC+vec3(1e-4,0.,0.)); vec3 rt0=vec3(toC.z,0.,-toC.x); vec3 objectNormal=toC;',
        '#include <begin_vertex>': /* glsl */`
          float sz=uSz[int(iB.y+.5)]*iA.w; vec3 transformed=iA.xyz+rt0*position.x*sz*.5+vec3(0.,position.y*sz-.02*sz,0.);
          float ds=distance(iA.xyz,uCam); vFade=ds<uFade.x?0.:ds<uFade.y?-(ds-uFade.x)/(uFade.y-uFade.x):ds<uFade.z?1.:ds<uFade.w?1.-(ds-uFade.z)/(uFade.w-uFade.z):0.;
          if(vFade==0.) transformed=vec3(0.,-9999.,0.);
          vec3 l=rotY(toC,-iB.x); float az=atan(l.x,l.z)/6.2831853*8.; az=mod(az+8.,8.); float i0=floor(az), i1=mod(i0+1.,8.); vMix=az-i0;
          float row=(7.-iB.y+position.y*.992+.004)/8., cu=(position.x+.5)*.98+.01; vUV=vec4((i0+cu)/8.,row,(i1+cu)/8.,row); vRt=normalMatrix*rt0; vTint=iB.z; vH=position.y; vBi=vec2(step(5.5,iB.y)+step(6.5,iB.y),iB.w);`,
      },
      fragHead: FADEF + 'varying vec4 vUV; varying float vMix; varying vec3 vRt; varying float vTint; varying float vH; varying vec2 vBi; uniform sampler2D tIC,tIN; float sn0(vec2 u){ return vn(u*vec2(190.,420.)); }',
      frag: {
        '#include <color_fragment>': /* glsl */`
          ditherFade(); vec2 iu=ign(gl_FragCoord.yx+31.)<vMix?vUV.zw:vUV.xy; vec2 gx=dFdx(vUV.xy), gy=dFdy(vUV.xy), dx=gx*vec2(2048.,4096.), dy=gy*vec2(2048.,4096.); float lod=max(.5*log2(max(dot(dx,dx),dot(dy,dy))),0.), gs=min(1.,exp2(3.5-lod)); vec4 tx=textureGrad(tIC,iu,gx*gs,gy*gs); float bush=step(1.5,vBi.x), stem=1.-smoothstep(mix(.20,.09,bush),mix(.30,.19,bush),vH); tx.a=mix(cover(tx.a,lod),clamp(tx.a*mix(mix(.66,.36+.12*sn0(iu),bush),3.,stem)+(h21(gl_FragCoord.xy+17.)-.5)*.16,0.,1.),min(vBi.x,1.)*max(bush,smoothstep(.6,2.2,lod)));   // bare twigs: let the land show through if(tx.a<.08) discard;
          float sn=smoothstep(.26,.60,dot(tx.rgb,vec3(.333))); tx.rgb=mix(tx.rgb*vec3(.34,.40,.36),tx.rgb*vec3(.84,.875,.925),sn); tx.rgb=mix(tx.rgb,vec3(.44,.50,.59),vBi.y*.85);
          diffuseColor=vec4(tx.rgb*vTint*(.80+.20*smoothstep(0.,.25,vH)),tx.a);`,
        '#include <normal_fragment_maps>': 'vec3 tn=textureGrad(tIN,iu,gx*gs,gy*gs).xyz*2.-1.; normal=normalize(normalize(vRt)*tn.x+normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)*tn.y+normalize(vNormal)*max(tn.z,.12));',
      },
    });
    this.impMat = im; this.impFade = uni.uFade.value;
    const qp = new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, -.5, 1, 0, .5, 1, 0]), 3), qn = new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3), qi = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1);
    this.imp = new THREE.Group();
    for (const [key, a] of out) {
      const n = a.length / 8, A = new Float32Array(n * 4), B = new Float32Array(n * 4); let y0 = 1e9, y1 = -1e9, cx = ((key >> 11) - 512 + .5) * CELL, cz = ((key & 2047) - 512 + .5) * CELL;
      for (let i = 0; i < n; i++) { A.set(a.slice(i * 8, i * 8 + 4), i * 4); B.set(a.slice(i * 8 + 4, i * 8 + 8), i * 4); y0 = Math.min(y0, A[i * 4 + 1]); y1 = Math.max(y1, A[i * 4 + 1] + 16); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', qp); g.setAttribute('normal', qn); g.setIndex(qi); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (y0 + y1) / 2, cz), Math.hypot(CELL * .71 + 4, (y1 - y0) / 2)); g.boundingBox = new THREE.Box3(new THREE.Vector3(cx - CELL / 2, y0, cz - CELL / 2), new THREE.Vector3(cx + CELL / 2, y1, cz + CELL / 2));
      const me = new THREE.Mesh(g, im); me.receiveShadow = false; this.imp.add(me); this.cells.set(key, { A, B, n, me, cx, cz });
    }
    this.group.add(this.imp);
  }

  /** the rear-view mirror is a small picture: billboards stand in for the detailed trees */
  mirror(on) { for (const s of this.sets) s.me.visible = !on && s.g.instanceCount > 0; on ? this.impFade.set(3, 6, 520, 640) : this.impFade.set(NEAR - 8, NEAR, 860, 1000); }
  update(cam, h) {
    const p = cam.position, F = this.f ||= new THREE.Vector3(); F.set(0, 0, -1).applyQuaternion(cam.quaternion); const yaw = Math.atan2(F.x, -F.z), half = Math.min(1.45, Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + .10);
    for (const c of this.cells.values()) c.me.visible = (c.cx - p.x) ** 2 + (c.cz - p.z) ** 2 < 1090 ** 2;
    if (p.distanceToSquared(this.last) < 2.2 * 2.2 && Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw))) < .05 && this.fov === cam.fov) return; this.last.copy(p); this.yaw = yaw; this.fov = cam.fov;
    // only trees that the eye, the mirrors or the headlamps can reach
    const cone = (a, w) => { const l = a - w, r = a + w; return [Math.cos(l), Math.sin(l), -Math.cos(r), -Math.sin(r)]; }, inC = (c, x, z) => x * c[0] + z * c[1] > -5 && x * c[2] + z * c[3] > -5;
    const eye = cone(yaw, half), lamp = cone(-h, .92), car = U.uCar.value;
    const n = this.sets.map(() => 0), i0 = Math.floor((p.x - NEAR - 3) / CELL) + 512, i1 = Math.floor((p.x + NEAR + 3) / CELL) + 512, j0 = Math.floor((p.z - NEAR - 3) / CELL) + 512, j1 = Math.floor((p.z + NEAR + 3) / CELL) + 512;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const c = this.cells.get((i << 11) | j); if (!c) continue;
      for (let t = 0; t < c.n; t++) {
        const dx = c.A[t * 4] - p.x, dy = c.A[t * 4 + 1] - p.y, dz = c.A[t * 4 + 2] - p.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > (NEAR + 3) ** 2 || !(d2 < 64 || inC(eye, dx, dz) || inC(lamp, c.A[t * 4] - car.x, c.A[t * 4 + 2] - car.y))) continue;
        const v = c.B[t * 4 + 1], put = l => { const s = this.sets[v * 3 + l]; if (n[v * 3 + l] >= s.cap) return; const k = n[v * 3 + l]++ * 4; for (let q = 0; q < 4; q++) { s.A.array[k + q] = c.A[t * 4 + q]; s.B.array[k + q] = c.B[t * 4 + q]; } };
        if (d2 < (L0 + 3) ** 2) put(0); if (d2 > (L0 - 7) ** 2 && d2 < (L1 + 3) ** 2) put(1); if (d2 > (L1 - 7) ** 2) put(2);
      }
    }
    this.sets.forEach((s, i) => { s.g.instanceCount = n[i]; s.me.visible = n[i] > 0; if (n[i]) { for (const a of [s.A, s.B]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[i] * 4); a.needsUpdate = true; } } });
  }
}
