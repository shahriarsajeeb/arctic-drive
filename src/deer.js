// One reindeer. The body comes from tools/build_reindeer.py; everything it does is worked out here, frame by frame:
// hooves stay where they were put down, legs fold like a deer's to reach them, and the trunk, neck and head follow.
import * as THREE from 'three';
import { U, HEAD, patch } from './gfx.js';
import { raw } from './load.js';

const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const LAYERS = 10, EYE = [.071, 1.0852, .9142], NOSTRIL = [.027, .953, 1.158];

// ---- coat ------------------------------------------------------------------
/** a small block of random values; read along the lie of the hair it gives streaks, read in layers it gives strands */
function hairNoise(n = 48) {
  const d = new Uint8Array(n ** 3); let s = 9176; for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = s >> 16 & 255; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
// colour carries (back light or dark, how white, seed); emissive.r how much of the long fur is drawn as layers
const VERT = HEAD + 'varying vec3 vBn; attribute vec4 flow,coat,hard; uniform vec3 emissive; varying vec3 vO,vFl,vW; varying vec4 vCo,vHa; varying float vLay; uniform float uTime,uGust;';
const coatMaterial = (fur, tex) => patch(new THREE.MeshStandardMaterial({ roughness: .86, alphaToCoverage: fur }), {
  wrap: fur ? .35 : .22, defines: { SNOW: '', ...(fur ? { FUR: '' } : {}) }, uniforms: { uFur: { value: tex } }, vertHead: VERT,
  vert: { '#include <begin_vertex>': /* glsl */`
      vec3 transformed=position; vO=position; vFl=flow.xyz; vCo=coat; vHa=hard; vLay=0.; float fl=emissive.r, ln=coat.a*.07;
      transformed+=normal*ln*.45*(1.-fl);
      #ifdef FUR
        vLay=1.-float(gl_InstanceID)/${LAYERS}.; float sway=sin(uTime*2.3+position.z*5.+position.y*3.)*uGust*.22;
        transformed+=fl*ln*(normal*vLay*1.02+(flow.xyz*.95+vec3(sway,0.,0.))*vLay*vLay);
      #endif`,
    '#include <project_vertex>': '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;\n{ vec3 g=vec3(vW.x,modelMatrix[3].y+.06,vW.z), t=uHeadPos-g; t.y=0.; t/=max(length(t),.5); vBn=headBeam(g+t*.8)*.40+headBeam(g+t*2.5)*.35+headBeam(g+t*5.5)*.25; }' },
  fragHead: HEAD + `precision highp sampler3D; uniform sampler3D uFur; uniform float uSnowfall; varying vec3 vO,vFl,vW,vBn; varying vec4 vCo,vHa; varying float vLay; float fn(vec3 p){ return texture(uFur,p*3.3333).r; }`,
  frag: {
    '#include <color_fragment>': /* glsl */`
      vec3 par=diffuse; float seed=par.b*7.3;
      #ifdef FUR
        { float n=fn(vO*1.02+.13), w=max(fwidth(n),.02), a=clamp((n-vLay*.80-.04)/w+.5,0.,1.); if(a<.06) discard; diffuseColor.a=a; }
      #endif
      vec3 fd=normalize(vFl+1e-4); float str=(fn(vO)+fn(vO+fd*.009)+fn(vO+fd*.018)+fn(vO-fd*.009))*.25, mid=fn(vO*.23+seed), big=fn(vO*.085+seed*1.7);
      float white=smoothstep(.80,.95,par.g), pale=vCo.x+(big-.5)*.55+(mid-.5)*.28+(par.g-.5)*.45; pale=smoothstep(.22,.80,pale);
      vec3 back=mix(vec3(.128,.106,.090),vec3(.300,.268,.235),par.r); back=mix(back,vec3(.47,.45,.42),white); vec3 lite=mix(vec3(.42,.40,.37),vec3(.54,.525,.50),par.g), deep=mix(back*.40,back*.8,white);
      vec3 cc=mix(mix(back,deep,clamp(vCo.y+(big-.5)*.25,0.,1.)),lite,pale)*(.55+.90*str);
      // eyelids, nostrils and the line of the mouth
      vec3 hp=vec3(abs(vO.x),vO.yz); float lid=smoothstep(.029,.018,length((hp-vec3(${EYE}))*vec3(.6,1.25,.85))), nos=smoothstep(.0125,.0075,length((hp-vec3(${NOSTRIL}))*vec3(1.,.8,1.))); cc=mix(cc,vec3(.022,.018,.016),max(lid*.80,nos*.9));
      float hoof=vHa.x, ant=step(.5,vHa.z), eye=step(.5,vHa.w); cc=mix(cc,vec3(.030,.026,.024),hoof);
      if(ant>.5){ float t=smoothstep(1.13,1.75,vO.y+(mid-.5)*.2); cc=mix(vec3(.105,.074,.050),vec3(.34,.285,.215),t)*(.75+.5*fn(vO*.8)); }
      float occ=(.38+.62*vCo.z)*(1.-ant)+ant; if(eye>.5){ cc=vec3(.004); occ=1.; }
      #ifdef FUR
        cc*=mix(.42,1.22,vLay);
      #else
        cc*=mix(1.,.50,emissive.r*(1.-ant)*(1.-eye)*step(.004,vCo.w*.07)*(1.-hoof));
      #endif
      // winter coats are such good insulation that snow lies on them
      float up=normalize(vNormal*mat3(viewMatrix)).y, dust=smoothstep(.55,.98,up)*smoothstep(.34,.66,mid*.5+big*.5+.12*uSnowfall)*(1.-eye)*smoothstep(.70,.86,vO.y); cc=mix(cc,vec3(.74,.79,.86),dust*(.30+.35*uSnowfall)
      #ifdef FUR
        *vLay
      #endif
      ); diffuseColor.rgb=cc*occ;`,
    // headlit snow shines back up at bellies and flanks
    '#include <lights_fragment_maps>': `#include <lights_fragment_maps>
      { vec3 wn=inverseTransformDirection(geometryNormal,viewMatrix), t=normalize(vec3(uHeadPos.x-vW.x,-1.2,uHeadPos.z-vW.z)); irradiance+=vBn*vec3(.92,.95,1.)*.55*(.065+.935*clamp(dot(wn,t)*.6+.4,0.,1.)); }`,
    '#include <roughnessmap_fragment>': 'float roughnessFactor=mix(mix(.88,.42,hoof*.8+ant*.45),.07,eye);',
    '#include <normal_fragment_maps>': `#include <normal_fragment_maps>
      { vec3 fv=normalize((viewMatrix*vec4(vFl,0.)).xyz+1e-4); normal=normalize(normal+fv*(str-.5)*1.1*(1.-ant)*(1.-eye)*(1.-hoof)); }`,
    // the mirror behind the retina sends the headlamps straight back; in winter it turns from gold to deep blue
    '#include <emissivemap_fragment>': `totalEmissiveRadiance=vec3(0.); if(eye>.5){ vec3 V=normalize(cameraPosition-vW), L=normalize(uHeadPos-vW), N=normalize(vNormal*mat3(viewMatrix)); float f=pow(clamp(dot(N,V),0.,1.),3.)*smoothstep(.9985,.99995,dot(V,L)); totalEmissiveRadiance=vec3(.34,.62,.74)*f*min(headBeam(vW)+vBn*.05,vec3(.30))*1.5; }`,
  },
});

// ---- geometry ----------------------------------------------------------------
let files; /** can be called early, see forest.js */
export const fetchDeer = () => files ??= Promise.all([fetch('assets/deer/reindeer.json').then(r => r.json()), raw('assets/deer/reindeer.bin')]);
export async function loadDeer() {
  const [H, bin] = await fetchDeer();
  const F = a => new Float32Array(bin, ...a), I8 = a => new Int8Array(bin, ...a), U8 = a => new Uint8Array(bin, ...a), U16 = a => new Uint16Array(bin, ...a);
  const skin = H.lod.map(l => ({ n: l.n, position: F(l.pos), normal: I8(l.nor), skinIndex: U8(l.joint), skinWeight: U8(l.weight), flow: I8(l.flow), coat: U8(l.coat), hard: U8(l.hard), idx: U16(l.idx) }));
  const rigid = (q, flag) => { const fill = (...v) => { const a = new Uint8Array(q.n * 4); for (let i = 0; i < a.length; i++) a[i] = v[i % 4]; return a; }; return { n: q.n, position: F(q.pos), normal: I8(q.nor), skinIndex: fill(4, 0, 0, 0), skinWeight: fill(255, 0, 0, 0), flow: new Int8Array(q.n * 4), coat: fill(0, 0, 255, 0), hard: fill(0, 0, flag === 'antler' ? 255 : 0, flag === 'eye' ? 255 : 0), idx: U16(q.idx) }; };
  const horns = H.antlers.map(a => rigid(a, 'antler')), eyes = rigid(H.eyes, 'eye');
  const join = (parts, G = THREE.BufferGeometry) => { const g = new G(), n = parts.reduce((s, p) => s + p.n, 0); for (const [k, w, norm] of [['position', 3, 0], ['normal', 4, 1], ['skinIndex', 4, 0], ['skinWeight', 4, 1], ['flow', 4, 1], ['coat', 4, 1], ['hard', 4, 1]]) { const a = new parts[0][k].constructor(n * w); let o = 0; for (const p of parts) { a.set(p[k], o); o += p[k].length; } g.setAttribute(k, new THREE.BufferAttribute(a, w, !!norm)); }
    const ix = new Uint16Array(parts.reduce((s, p) => s + p.idx.length, 0)); let o = 0, b = 0; for (const p of parts) { for (let i = 0; i < p.idx.length; i++) ix[o + i] = p.idx[i] + b; o += p.idx.length; b += p.n; } g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; };
  const geo = skin.map(s => [join([s, eyes]), ...horns.map(h => join([s, eyes, h]))]), pelt = join([skin[0]], THREE.InstancedBufferGeometry); pelt.instanceCount = LAYERS;
  const tex = hairNoise(); return { rest: H.bones, geo, pelt, body: coatMaterial(false, tex), fur: coatMaterial(true, tex) };
}
const recolour = (m, c, k) => { const n = m.clone(); n.defines = { ...m.defines }; n.onBeforeCompile = m.onBeforeCompile; n.customProgramCacheKey = m.customProgramCacheKey; n.color.setRGB(...c); n.emissive.setRGB(k, 0, 0); return n; };

// ---- skeleton, in the animal's own space: +z forward, +y up, +x left ------------
const B = { hips: 0, chest: 1, neck1: 2, neck2: 3, head: 4, earL: 5, earR: 6, tail: 7 }, LEG = [8, 13, 18, 22];   // first bone of each leg: fore left, fore right, hind left, hind right
const SEG = [[[.105, -.24], [-.11, -.125], [.02, -.22], [0, -.24]], [[.11, -.20], [-.205, -.175], [.017, -.315]]];
const HOME = [[.088, .305], [-.088, .305], [.094, -.548], [-.094, -.548]], FET = .108;
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1), th = [0, 0, 0, 0];
const E = { z: 0, y: 0, l: 0 };
/** where the leg ends when folded by f (with c: the extra bend of the knee in the air); angles land in th */
function fold(hind, f, c) {
  if (hind) { th[0] = -.6 * f; th[1] = .55 * f; th[2] = -.55 * f; } else { th[0] = -.55 * f; th[1] = .8 * f; th[2] = -.35 * f - .55 * c; th[3] = c; }
  const S = SEG[hind ? 1 : 0]; E.z = E.y = 0; for (let i = 0; i < S.length; i++) { const s = Math.sin(th[i]), k = Math.cos(th[i]); E.z += S[i][1] * s + S[i][0] * k; E.y += S[i][1] * k - S[i][0] * s; } return E.l = Math.hypot(E.z, E.y);
}
// folded away under a resting animal
const LIE = [[-.35, .75, -1.35, 1.55], [-.55, .42, -1.42]];
const WALK = [.25, .75, 0, .5], TROT = [.5, 1, 0, .5];

export class Deer {
  constructor(kit, o) {
    this.kit = kit; this.o = o; this.s = o.scale; this.g = new THREE.Group(); this.g.scale.setScalar(o.scale);
    const n = kit.rest.length; this.pos = Array.from({ length: n }, () => new THREE.Vector3()); this.rot = Array.from({ length: n }, () => new THREE.Quaternion());
    const sk = this.sk = new THREE.Skeleton(kit.rest.map(() => new THREE.Bone())); sk.computeBoneTexture(); sk.update = () => {};
    const mesh = (geo, mat) => { const m = new THREE.SkinnedMesh(geo, mat); m.bindMode = THREE.DetachedBindMode; m.bind(sk, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .85, .1), 1.55); this.g.add(m); return m; };
    const c = [o.tone, o.white, o.seed]; this.mats = [recolour(kit.body, c, 0), recolour(kit.fur, c, 0)]; this.body = mesh(kit.geo[1][o.antler], this.mats[0]); this.body.castShadow = this.body.receiveShadow = true; this.pelt = mesh(kit.pelt, this.mats[1]); this.pelt.receiveShadow = true; this.pelt.visible = false; this.pelt.renderOrder = 1;
    this.feet = HOME.map(() => ({ x: 0, z: 0, y: 0, g: 0, h: 0, sw: -1, dur: .4, ax: 0, az: 0, ay: 0, ah: 0, ox: 0, oz: 0, armed: true, curl: 0, sink: 0 }));
    this.x = this.z = this.h = this.v = this.w = this.ph = 0; this.vt = 0; this.ht = 0; this.y = 0; this.pitch = 0; this.roll = 0; this.t = o.seed * 50;
    this.neck = 0; this.face = 0; this.yaw = 0; this.neckT = 0; this.faceT = 0; this.yawT = 0; this.lie = [0, 0]; this.lieT = 0; this.shake = 0; this.dig = 0; this.ear = [0, 0]; this.earT = 0; this.tail = 0; this.give = [0, 0]; this.want = [0, 0]; this.muzzle = new THREE.Vector3(); this.onstep = null;
  }
  /** stand here, at once */
  put(x, z, h, ground, lie = 0) {
    this.x = x; this.z = z; this.h = this.ht = h; this.v = this.vt = this.w = 0; this.lie = [lie, lie]; this.lieT = lie; this.neck = this.neckT = 0; this.yaw = this.yawT = 0; this.dig = 0; this.shake = 0; this.ph = this.o.seed;
    this.feet.forEach((f, i) => { this.stance(f, i); const [a, b] = this.home(i, x, z, h, 0); f.x = a; f.z = b; f.h = h; f.sw = -1; f.armed = true; f.curl = 0; const g = ground(a, b); f.g = g.y; f.sink = g.sink; f.y = g.y - g.sink; });
    const Y = this.level(); this.y = Y[0]; this.pitch = Y[1]; this.roll = Y[2]; this.solve();
  }
  stance(f, i) { const r = () => Math.random() - .5; f.ox = r() * .05; f.oz = r() * (i < 2 ? .16 : .20); }
  home(i, x, z, h, ahead) { const f = this.feet[i], tight = 1 - .30 * smooth(.3, 1.2, this.v), k = this.s, a = (HOME[i][0] * tight + f.ox) * k, b = (HOME[i][1] + f.oz * (1 - smooth(.1, .5, this.v))) * k + ahead, s = Math.sin(h), c = Math.cos(h); return [x + a * c + b * s, z - a * s + b * c]; }
  level() { const F = this.feet, g = i => F[i].y, a = (g(0) + g(1)) / 2, b = (g(2) + g(3)) / 2, k = this.s; return [mix(b, a, .55), Math.atan2(b - a, .853 * k), clamp(Math.atan2((g(0) + g(2) - g(1) - g(3)) / 2, .36 * k), -.10, .10)]; }

  move(dt, ground) {
    this.t += dt; const k = this.s, still = Math.max(this.lie[0], this.lie[1]) > .02;
    // speed and heading follow the wish, no faster than legs allow
    const vt = still ? 0 : this.vt * (1 - .9 * clamp(Math.abs(this.pitch) - .08, 0, .5)), a = vt > this.v ? (vt > 2 ? 2.6 : .8) : (this.v > 2 ? 2.4 : 1.3); this.v += clamp(vt - this.v, -a * dt, a * dt); const e = wrapA(this.ht - this.h), lim = this.v > .15 ? .55 + .32 * Math.min(this.v, 2) : (Math.abs(e) > .45 || this.turning ? .75 : 0); this.turning = Math.abs(e) > .12 && lim > 0 && !still; this.w += clamp((still ? 0 : clamp(e * 1.8, -lim, lim)) - this.w, -2.5 * dt, 2.5 * dt); this.h += this.w * dt;
    this.x += Math.sin(this.h) * this.v * dt; this.z += Math.cos(this.h) * this.v * dt;
    const v = this.v, trot = this.trot = smooth(1.9, 2.5, v), L = mix(.52 + .56 * v, 1.05 + .29 * v, trot) * k, T = L / Math.max(v, .1), duty = mix(mix(.72, .62, smooth(.3, 1.3, v)), .38, trot); if (v > .08) this.ph += v * dt / L; const air = f => f.sw >= 0, F = this.feet;
    for (let i = 0; i < 4; i++) {
      const f = F[i], p = ((this.ph - mix(WALK[i], TROT[i], trot)) % 1 + 1) % 1, half = v * duty * T / 2, mate = F[i ^ 1], other = F[i < 2 ? 3 - i : 3 - i];
      if (f.sw < 0) {
        if (p < duty * .7) f.armed = true; let go = v > .12 && f.armed && p >= duty && !(air(mate) && trot < .5); const [hx, hz] = this.home(i, this.x, this.z, this.h, 0), dx = f.x - hx, dz = f.z - hz, off = Math.hypot(dx, dz);
        const crowd = F.reduce((n, q) => n + (air(q) ? 1 : 0), 0); if (v > .12) { if (off > mix(.42, .48, trot) * k && dx * Math.sin(this.h) + dz * Math.cos(this.h) < 0 && !air(mate) && crowd < 2) go = true; } else if (!still && crowd < 1 && (off > .15 * k || (off > .07 * k && Math.abs(wrapA(f.h - this.h)) > .5))) go = true;
        if (off > .60 * k && !still) go = true; if (go) { f.sw = 0; f.armed = false; f.ax = f.x; f.az = f.z; f.ay = f.y; f.ah = f.h; f.ac = f.curl; f.dur = v > .12 ? clamp((1 - p) * T, .20, .70) : .42;   // land on this leg's own beat, however it came to be lifted
          f.next = 0; if (v < .3) this.stance(f, i); }
        // the heel comes up before the toe leaves
        f.curl += ((v > .12 ? .55 * smooth(duty * .70, duty, p) * smooth(.12, .7, v) : 0) - f.curl) * (1 - Math.exp(-dt * (v > .12 ? 16 : 6)));
      }
      if (f.sw >= 0) {
        f.sw += dt / f.dur; const t = Math.min(f.sw, 1), left = (1 - t) * f.dur, H = this.h + this.w * left, [bx, bz] = this.home(i, this.x + Math.sin(H) * v * left, this.z + Math.cos(H) * v * left, H, half * .94);
        if (t < .8 || !f.next) { f.next = 1; f.bx = bx; f.bz = bz; const g = ground(bx, bz); f.g = g.y; f.sink = g.sink; } const s = mix(t, t * t * (3 - 2 * t), .8), by = f.g - f.sink, lift = ((.055 + .05 * smooth(.3, 1.2, v) + .07 * trot) * k + .75 * Math.min(f.sink, .13)) * Math.pow(Math.sin(Math.PI * Math.pow(t, .9)), 1.4); f.x = mix(f.ax, f.bx, s); f.z = mix(f.az, f.bz, s); f.y = mix(f.ay, by, by > f.ay ? smooth(0, .7, t) : smooth(.35, 1, t)) + lift; f.h = f.ah + wrapA(H - f.ah) * s;
        f.curl = mix(f.ac || 0, 0, smooth(0, .3, t)) + (.55 + .5 * trot) * smooth(0, .25, t) * (1 - smooth(.45, .92, t)) - .14 * smooth(.7, .95, t) * (1 - smooth(.97, 1, t));
        if (f.sw >= 1) { f.sw = -1; f.x = f.bx; f.z = f.bz; f.y = by; f.h = H; f.curl = 0; f.ac = 0; this.onstep?.(this, f, i); }
      }
    }
    // trunk height and slope from the hooves on the ground
    const pl = F.map(f => f.sw < 0 ? f.y : mix(f.ay, f.g - f.sink, smooth(0, 1, f.sw))), m = (pl[0] + pl[1]) / 2, n = (pl[2] + pl[3]) / 2, r = 1 - Math.exp(-dt * (4 + 4.5 * v + 9 * Math.abs(this.pitch))); this.y = mix(this.y, mix(n, m, .55), r); this.pitch = mix(this.pitch, Math.atan2(n - m, .853 * k), r); this.roll = mix(this.roll, clamp(Math.atan2((pl[0] + pl[2] - pl[1] - pl[3]) / 2, .36 * k), -.10, .10), r);
    for (const e of [0, 1]) this.give[e] = this.want[e] > 0 ? Math.min(.20, this.give[e] + this.want[e] * Math.min(1, dt * 26)) : this.give[e] * Math.exp(-dt * 3);
    // neck, face, ears: heavy things on a supple stalk
    const ease = (a, b, s) => a + (b - a) * (1 - Math.exp(-dt * s)); this.nv = (this.nv || 0) + ((this.neckT - this.neck) * 16 - (this.nv || 0) * 7.5) * dt; this.neck += this.nv * dt; this.yv = (this.yv || 0) + ((this.yawT - this.yaw) * 20 - (this.yv || 0) * 8.5) * dt; this.yaw += this.yv * dt; this.face = ease(this.face, this.faceT, 4);
    // getting up: hindquarters first, going down: knees first
    const up = this.lieT < .5; this.lie[1] = clamp(this.lie[1] + (up ? -dt / 1.1 : this.lie[0] > .55 ? dt / 1.3 : 0)); this.lie[0] = clamp(this.lie[0] + (up ? (this.lie[1] < .45 ? -dt / 1.0 : 0) : dt / 1.2)); this.shake = Math.max(0, this.shake - dt); this.dig = Math.max(0, this.dig - dt);
    for (const s of [0, 1]) this.ear[s] = ease(this.ear[s], this.earT + (Math.sin(this.t * 1.7 + s * 2 + this.o.seed * 9) > .97 ? .7 : 0), 14); this.tail = ease(this.tail, Math.sin(this.t * .9 + this.o.seed * 30) > .93 ? Math.sin(this.t * 24) * .5 : trot * 1.1, 12);
  }

  /** joints for the present moment */
  solve() {
    const { pos, rot, kit, s: k } = this, R = kit.rest, t = this.t, v = this.v, walk = smooth(.1, .8, v) * (1 - this.trot || 0), trot = this.trot || 0, P = this.ph * TAU, lf = smooth(0, 1, this.lie[0]), lh = smooth(0, 1, this.lie[1]), sd = this.o.seed;
    this.g.position.set(this.x, this.y, this.z); this.g.rotation.y = this.h;
    const child = (i, q) => { const p = R[i][1]; rot[i].copy(q); pos[i].set(R[i][2][0] - R[p][2][0], R[i][2][1] - R[p][2][1], R[i][2][2] - R[p][2][2]).applyQuaternion(rot[p]).add(pos[p]); }, eul = (y, x, z, q = q1) => q.setFromAxisAngle(AY, y).multiply(q2.setFromAxisAngle(AX, x)).multiply(q2.setFromAxisAngle(AZ, z));
    const n = this.neck, graze = clamp(n), bend = clamp(this.w * .22 + this.yaw * .10, -.22, .22), breathe = Math.sin(t * 1.9 + sd * 7), sh = this.shake > 0 ? Math.sin(t * 38) * Math.min(1, this.shake * 2.4) : 0;
    // each hind foot in turn carries the hips; the trot springs from pair to pair
    const bob = walk * .011 * Math.cos(2 * P + .6) + trot * .030 * Math.cos(2 * P - 1.1), sway = walk * .012 * Math.sin(P + .5) + Math.sin(t * .23 + sd * 20) * .012 * (1 - walk) * (1 - trot), nod = walk * .020 * Math.sin(2 * P) + trot * .012 * Math.sin(2 * P);
    const drop = .010 + walk * .016 + trot * .03, fore = -(.40 * lf + (.035 * graze + this.give[0]) * (1 - lf)), aft = -.42 * lh - this.give[1] * (1 - lh), tilt = Math.atan2(aft - fore, .45) * .8;
    pos[0].set(sway + .02 * lh, R[0][2][1] - drop + bob + aft + this.pitch * .28 + breathe * .0015, R[0][2][2]); eul(-bend * .5 + walk * .035 * Math.sin(P), this.pitch * .86 + nod * .5 + tilt, this.roll * .5 + walk * .030 * Math.sin(P + .4) + sh * .05 + lh * .10); rot[0].copy(q1);
    eul(bend - walk * .055 * Math.sin(P), -nod * .4, sh * .06 - walk * .02 * Math.sin(P)); child(1, q3.copy(rot[0]).multiply(q1)); const qc = this.qc ||= new THREE.Quaternion(); qc.copy(rot[1]);
    // neck: -1 on the alert, 0 at ease, 1 nose in the snow
    const nb = walk * .045 * Math.sin(2 * P + 1.8) + trot * .02 * Math.sin(2 * P) + breathe * .006, up = clamp(-n), a1 = 1.36 * graze - .52 * up + nb - this.pitch * (1 - graze) * .6 - tilt * .8, a2 = 1.66 * graze - .56 * up + nb * .6 - this.pitch * (1 - graze) * .7 - tilt * .8, a3 = 1.02 * graze + .16 * up + this.face - nb * .5 - this.pitch * (1 - graze) * .8 - tilt * .8, y = this.yaw - bend * .5;
    eul(y * .30, a1, 0); child(2, q3.copy(qc).multiply(q1)); eul(y * .66, a2, sh * .10); child(3, q3.copy(qc).multiply(q1)); eul(y, a3, sh * .42 - y * .10 * up); child(4, q3.copy(qc).multiply(q1)); this.muzzle.set(0, -.13, .36).applyQuaternion(rot[4]).add(pos[4]);
    eul(-.55 * this.ear[0], .15 * this.ear[0], .25 * this.ear[0] + sh * .3); child(5, q3.copy(rot[4]).multiply(q1)); eul(.55 * this.ear[1], .15 * this.ear[1], -.25 * this.ear[1] + sh * .3); child(6, q3.copy(rot[4]).multiply(q1)); eul(0, -this.tail * .8, 0); child(7, q3.copy(rot[0]).multiply(q1));
    const sn = Math.sin(this.h), cs = Math.cos(this.h); this.want[0] = this.want[1] = 0;
    for (let i = 0; i < 4; i++) {
      const f = this.feet[i], hind = i > 1, b = LEG[i], root = hind ? 0 : 1, qb = rot[root], away = hind ? lh : lf; let dx = f.x - this.x, dz = f.z - this.z, lx = (dx * cs - dz * sn) / k, lz = (dx * sn + dz * cs) / k, ly = (f.y - this.y) / k, curl = f.curl, c = 0;
      if (f.sw >= 0 && !hind) c = (.55 * smooth(.1, .7, v) + .45 * trot + .12) * Math.pow(Math.sin(Math.PI * Math.min(1, f.sw * 1.05)), 1.4); if (!hind && i === (sd > .5 ? 0 : 1) && this.dig > 0) { const q = this.dig * 1.55 % 1, u = Math.min(1, this.dig * 2) * Math.min(1, (this.digN - this.dig) * 2); lz += u * (.20 * Math.cos(TAU * q) + .05); ly += u * (.13 * Math.max(0, Math.sin(TAU * q)) - .02); c = u * .7 * Math.max(0, Math.sin(TAU * q)); curl += u * .5 * Math.max(0, -Math.cos(TAU * q)); }
      // hoof first, then the leg that has to reach it
      child(b, qb); if (away < .02) ly = Math.min(ly, pos[b].y - FET - .34); const span = u => Math.hypot(lx - pos[b].x, ly + FET * Math.cos(u) - pos[b].y, lz + FET * Math.sin(u) - pos[b].z), top = hind ? .815 : .905; if (f.sw < 0 && away < .02 && span(curl) > top) { // stretched: up on the toe first, then the trunk comes down a little
        if (lz < pos[b].z) { let a = curl, z = 1.05; if (span(z) < top) for (let j = 0; j < 7; j++) { const m = (a + z) / 2; span(m) > top ? a = m : z = m; } curl = z; } this.want[hind ? 1 : 0] = Math.max(this.want[hind ? 1 : 0], span(curl) - top + .002); }
      v1.set(lx, ly + FET * Math.cos(curl), lz + FET * Math.sin(curl)); v2.copy(v1).sub(pos[b]).applyQuaternion(q2.copy(qb).invert()); let D = v2.length(); const soft = .045, from = (hind ? .790 : .874) - soft;
      if (D > from && away < .9) { const d = from + soft * (1 - Math.exp((from - D) / soft)), slip = Math.min(.09, (D - d) * (1 - away)); pos[b].add(v3.copy(v1).sub(pos[b]).multiplyScalar(slip / D)); v2.multiplyScalar((D - slip) / D); D -= slip; }   // never quite straight: the shoulder blade glides after the leg
      let lo = hind ? -.72 : -.46, hi = hind ? 1.4 : 1.2; if (fold(hind, lo, c) <= D) hi = lo; else if (fold(hind, hi, c) >= D) lo = hi; else for (let j = 0; j < 8; j++) { const m = (lo + hi) / 2; fold(hind, m, c) > D ? lo = m : hi = m; } fold(hind, (lo + hi) / 2, c);
      const ex = R[b + (hind ? 3 : 4)][2][0] - R[b][2][0], dl = D || 1, tz = v2.z / dl * E.l, ty = -Math.sqrt(Math.max(E.l * E.l - tz * tz, 1e-5)), al = Math.atan2(tz, -ty) - Math.atan2(E.z, -E.y), hh = Math.hypot(v2.x, v2.y), ga = Math.atan2(v2.x, -v2.y) - Math.asin(clamp(ex / Math.max(hh, .1), -.5, .5)), nS = hind ? 3 : 4;
      for (let j = 0; j < nS; j++) { const free = -al + th[j], a = mix(free, LIE[hind ? 1 : 0][j], away); q1.setFromAxisAngle(AZ, mix(ga, (i % 2 ? -1 : 1) * .10, away)).multiply(q2.setFromAxisAngle(AX, a)); if (j) child(b + j, q3.copy(qb).multiply(q1)); else rot[b].copy(qb).multiply(q1); }
      const hy = wrapA(f.h - this.h) * (1 - away); q1.setFromAxisAngle(AY, hy).multiply(q2.setFromAxisAngle(AX, mix(curl, hind ? -1.2 : 1.4, away))); child(b + nS, q1);
    }
    const M = this.sk.boneMatrices; for (let i = 0; i < R.length; i++) { // T(pos) R(rot) T(-rest)
      const q = rot[i], p = pos[i], r = R[i][2], x2 = q.x + q.x, y2 = q.y + q.y, z2 = q.z + q.z, xx = q.x * x2, xy = q.x * y2, xz = q.x * z2, yy = q.y * y2, yz = q.y * z2, zz = q.z * z2, wx = q.w * x2, wy = q.w * y2, wz = q.w * z2, o = i * 16, a = 1 - yy - zz, b = xy + wz, c = xz - wy, d = xy - wz, e = 1 - xx - zz, f = yz + wx, g = xz + wy, h = yz - wx, j = 1 - xx - yy;
      M[o] = a; M[o + 1] = b; M[o + 2] = c; M[o + 3] = 0; M[o + 4] = d; M[o + 5] = e; M[o + 6] = f; M[o + 7] = 0; M[o + 8] = g; M[o + 9] = h; M[o + 10] = j; M[o + 11] = 0; M[o + 12] = p.x - a * r[0] - d * r[1] - g * r[2]; M[o + 13] = p.y - b * r[0] - e * r[1] - h * r[2]; M[o + 14] = p.z - c * r[0] - f * r[1] - j * r[2]; M[o + 15] = 1;
    }
    this.sk.boneTexture.needsUpdate = true;
  }
  /** how much of it is drawn, by distance; q lowers the detail on slow machines */
  detail(D) { const l = D < 15 ? 0 : D < 42 ? 1 : 2, f = 1 - smooth(11, 15.5, D), g = this.kit.geo[l][this.o.antler]; if (this.body.geometry !== g) this.body.geometry = g; this.pelt.visible = f > .02; this.mats[0].emissive.r = this.mats[1].emissive.r = f; }
}
