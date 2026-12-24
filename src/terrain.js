// Ground meshes: road corridor (true ploughed cross-section) + LOD terrain, and their materials.
import * as THREE from 'three';
import { U, patch, tex } from './gfx.js';
import { road, corridorH, terrainH, nearRoad, lakeE, forest, CUT, HALF, TREELINE, BIO, fieldL, along, bridge, padAt, pad, smooth, clamp } from './world.js';

const SNOWLIB = /* glsl */`
uniform sampler2D tCrust,tDrift,tGrain; uniform float uTime,uGust; uniform vec3 uCam,uWind,uTailPos,uTailDir; uniform vec4 uCar; uniform float uTail;
varying vec3 vW;
mat2 rot2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec2 nmap(sampler2D t,vec2 p){return texture2D(t,p).xy*2.-1.;}
vec2 snowSlope(vec2 p,float dist,float drift,float crust){
  float v=vn(p*.043), w=vn(p*.017+7.);
  vec2 a=nmap(tDrift,p/9.7), a2=nmap(tDrift,(rot2(.5)*p)/23.);           // wind-carved sastrugi
  vec2 b=mix(nmap(tCrust,(rot2(1.1)*p)/3.1),nmap(tCrust,(rot2(-.7)*p)/4.7),v);
  vec2 g=nmap(tGrain,p/.62)*(1.-smoothstep(3.,22.,dist));
  float fade=1.-.75*smoothstep(40.,260.,dist);
  return (a*(.35+.5*w)*drift+a2*.5*drift+b*(.30+.35*v)*crust)*fade+g*.42;
}
float sparkle(vec3 wp,vec3 V,float dist){ // single ice facets that flash as the eye moves
  float o=floor(log2(max(dist,1.5))), sz=exp2(o)*.0021; vec2 p=wp.xz/sz+wp.y*3., id=floor(p), f=fract(p)-.5; vec2 r=h22(id+o*17.);
  float facing=sin(r.x*6.2831+dot(V,vec3(97.,61.,83.))*(1.+r.y));
  return smoothstep(.93,1.,facing)*step(.90,r.y)*smoothstep(.42,.08,length(f+(r-.5)*.4))*(1.-smoothstep(9.,26.,dist));
}`;
const CAR = /* glsl */`{ vec2 cp=vW.xz-uCar.xy; float ch=cos(uCar.z), sh=sin(uCar.z); vec2 lp=vec2(dot(cp,vec2(ch,-sh)),dot(cp,vec2(sh,ch)));
          vec2 q=max(abs(lp)-vec2(.62,1.95),0.); float occ=1.-.93*exp(-dot(q,q)*3.2)*step(length(cp),9.); reflectedLight.directDiffuse*=occ; reflectedLight.indirectDiffuse*=occ; reflectedLight.indirectSpecular*=occ; reflectedLight.directSpecular*=occ;
          vec3 tv=vW-uTailPos; float tl=length(tv); tv/=tl; reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.045,.018)*uTail*(.25+.75*max(dot(normal,normalize((viewMatrix*vec4(-tv,0.)).xyz)),0.))*smoothstep(-.25,.7,dot(tv,uTailDir))/(1.2+tl*tl); }`;
const VERT = { '#include <begin_vertex>': '#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz; vS=aS;' };

export async function groundMaterials() {
  const [crust, drift, grain, ac, an, ar, ic, inn] = await Promise.all([
    tex('assets/tex/snow_crust_n.webp'), tex('assets/tex/snow_drift_n.webp'), tex('assets/tex/snow_grain_n.webp'),
    tex('assets/tex/asphalt_c.webp', { srgb: true, aniso: 4 }), tex('assets/tex/asphalt_n.webp', { aniso: 4 }), tex('assets/tex/asphalt_r.webp', { aniso: 4 }),
    tex('assets/tex/ice_c.webp', { srgb: true }), tex('assets/tex/ice_n.webp')]);
  const uni = { tCrust: { value: crust }, tDrift: { value: drift }, tGrain: { value: grain }, tAsC: { value: ac }, tAsN: { value: an }, tAsR: { value: ar }, tIceC: { value: ic }, tIceN: { value: inn } };
  const glint = `reflectedLight.directSpecular+=glint*reflectedLight.directDiffuse*7.;${CAR}`;

  const snow = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .82 }), {
    defines: { SNOW: '' }, uniforms: uni, wrap: .38,
    vertHead: 'attribute vec2 aS; varying vec2 vS; varying vec3 vW;', vert: VERT,
    fragHead: `#define TL ${TREELINE.toFixed(1)}\n` + SNOWLIB + 'varying vec2 vS; uniform sampler2D tIceC,tIceN;',
    frag: {
      '#include <color_fragment>': /* glsl */`
        vec3 toC=uCam-vW; float dist=length(toC); vec3 V=toC/dist;
        vec3 alb=vec3(.80,.835,.885)*(.94+.10*vn(vW.xz*.31));
        // lake: wind-scoured black ice showing through streaks of snow
        float ice=0.; if(vS.x>.985){ float str=fbm2((rot2(.42)*vW.xz)*vec2(.012,.055)+3.), str2=fbm2((rot2(.42)*vW.xz)*vec2(.09,.45)); ice=smoothstep(.985,1.,vS.x)*smoothstep(.50,.62,str+(str2-.5)*.42); }
        vec3 iceC=texture2D(tIceC,vW.xz/5.3).rgb; iceC=mix(vec3(.012,.018,.022),iceC*vec3(.30,.36,.40),.75);
        alb=mix(alb,iceC,ice);
        // wind-scoured heath and stones on the fell tops
        float sc=max(-vS.y,0.), heath=0.; if(sc>0.){ float hn=fbm2(vW.xz*.085+3.); heath=sc*smoothstep(.50,.66,hn+(vn(vW.xz*1.1)-.5)*.34+(vn(vW.xz*4.3)-.5)*.16)*(1.-smoothstep(500.,1400.,dist)*.7); alb=mix(alb,mix(vec3(.060,.050,.040),vec3(.13,.13,.135),vn(vW.xz*.7+9.)),heath*.82); }
        // yards: packed and ploughed, with wheel marks
        float yard=clamp(-vS.x*1.4,0.,1.); if(yard>0.){ float ym=fbm2((rot2(.3)*vW.xz)*vec2(.10,1.1)); alb=mix(alb,mix(vec3(.50,.52,.545),vec3(.70,.735,.78),smoothstep(.3,.7,ym)),yard*.9); }
        // rapids that never freeze: black water, broken by foam
        float open_=0., foam=0.; if(vS.x>1.2){ open_=smoothstep(1.38,1.52,vS.x+(vn(vW.xz*.55)-.5)*.30); foam=open_*smoothstep(.60,.78,fbm2(vec2(vW.x*.55+uTime*.9,vW.z*1.7))+(vn(vW.xz*3.1+vec2(uTime*2.6,0.))-.5)*.22); alb=mix(alb,mix(vec3(.012,.017,.021),vec3(.50,.55,.59),foam),open_); ice*=1.-open_; }
        // unresolved forest beyond the billboards
        float far=smoothstep(420.,900.,dist)*max(vS.y,0.); alb=mix(alb,vec3(.085,.10,.115),far*.86);
        // far fells: birch scrub thinning out above the tree line, wind-bared ground and drift-filled hollows
        float fr=smoothstep(380.,1000.,dist)*step(vS.x,1.)*step(.0,vS.x); if(fr>0.){ float fn=fbm2(vW.xz*.0085+5.), fm=fbm2((rot2(.7)*vW.xz)*vec2(.011,.034)+11.), up=vW.y-TL+(fn-.5)*130.;
        alb=mix(alb,vec3(.15,.17,.195),fr*(1.-smoothstep(-20.,55.,up))*smoothstep(.40,.60,vn(vW.xz*.045)*.45+fm*.6)*.72);
        alb=mix(alb,vec3(.13,.14,.15),fr*smoothstep(0.,60.,up)*smoothstep(.50,.66,fm)*.62); alb*=1.-fr*.16*smoothstep(.35,.7,fn); }
        diffuseColor.rgb=alb; float glint=dist>26.?0.:sparkle(vW,V,dist)*(1.-ice)*(1.-open_)*(1.-yard*.6)*(1.-heath);`,
      '#include <roughnessmap_fragment>': 'float roughnessFactor=mix(mix(.80,.16+.22*vn(vW.xz*1.3),ice),mix(.10,.75,foam),open_);',
      '#include <normal_fragment_maps>': /* glsl */`
        { vec3 wn=inverseTransformDirection(normal,viewMatrix); vec2 s=snowSlope(vW.xz,dist,1.,.7)*(1.-ice)*(1.-yard*.62)*(1.-open_)+nmap(tIceN,vW.xz/5.3)*.25*ice+open_*(nmap(tDrift,vW.xz/2.7+vec2(uTime*.42,uTime*.05))+nmap(tCrust,vW.xz/1.3+vec2(uTime*.75,-uTime*.08)))*.30;
          vec2 gx=dFdx(vW.xz), gy=dFdy(vW.xz); if(dist>380.) s+=((textureGrad(tDrift,vW.xz/310.,gx/310.,gy/310.).xy*2.-1.)*.55+(textureGrad(tDrift,(rot2(.9)*vW.xz)/118.,(rot2(.9)*gx)/118.,(rot2(.9)*gy)/118.).xy*2.-1.)*.32)*smoothstep(380.,1000.,dist)*(1.-ice); wn=normalize(wn+vec3(s.x,0.,s.y)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`,
      '#include <lights_fragment_end>': '#include <lights_fragment_end>\n' + glint,
    },
  });

  const roadMat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff }), {
    defines: { SNOW: '' }, uniforms: uni, wrap: .30,
    vertHead: 'attribute vec2 aS; attribute vec2 aT; attribute vec2 aR; varying vec2 vS; varying vec2 vT; varying vec2 vR; varying vec3 vW;',
    vert: { '#include <begin_vertex>': VERT['#include <begin_vertex>'] + ' vT=aT; vR=aR;' },
    fragHead: SNOWLIB + 'varying vec2 vS; varying vec2 vT; varying vec2 vR; uniform sampler2D tAsC,tAsN,tAsR;',
    frag: {
      '#include <color_fragment>': /* glsl */`
        vec3 toC=uCam-vW; float dist=length(toC); vec3 V=toC/dist; float d=vS.x,s=vS.y,a=abs(d);
        float on=1.-smoothstep(3.75,4.15,a+.25*(vn(vec2(s*.7,d))-.5));
        // --- how the road wears: polished wheel tracks, packed ridges between them
        float wear=smoothstep(.30,.68,fbm2(vec2(s*.0043,2.7))), lane=a-1.78;
        float wob=.10*(fbm2(vec2(s*.013,sign(d)*3.+11.))-.5)*2.; float track=exp(-pow((abs(lane+wob)-.76)/.25,2.)), mid=exp(-pow(lane/.36,2.)), crown=exp(-pow(d/.42,2.));
        float nA=fbm2(vec2(d*1.7,s*.045)), nB=fbm2(vec2(d*7.,s*.22+9.)), nC=vn(vec2(d*23.,s*2.3));
        float bare=track*(.62+.42*wear)+(1.-smoothstep(2.6,3.55,a))*(.12+.50*wear)-mid*(.40-.30*wear)-crown*(.30-.26*wear)+(nA-.5)*1.25+(nB-.5)*1.05+(nC-.5)*.34+(fbm2(vec2(d*.6,s*.021+5.))-.5)*1.5-.13-vR.x*.42;
        bare=smoothstep(.30,.84,bare)*on*(.80+.20*vn(vec2(d*38.,s*9.)));
        // loose snow snaking across in the wind
        vec2 wd=normalize(uWind.xz), q=vec2(dot(vW.xz,wd),dot(vW.xz,vec2(-wd.y,wd.x)));
        float sn=fbm2(vec2(q.x*.16-uTime*1.15,q.y*.75+.9*vn(q*.10-vec2(uTime*.35,0.)))), sn2=vn(vec2(q.x*1.4-uTime*6.5,q.y*7.));
        float veil=smoothstep(.50,.80,sn+(sn2-.5)*.16)*uGust*(1.-smoothstep(70.,130.,dist));
        vec2 ruv=vec2(d,s)/2.4; vec3 asp=texture2D(tAsC,ruv).rgb; float gr=dot(asp,vec3(.333));
        asp=mix(vec3(gr),asp,.35)*vec3(.80,.84,.90)*(.70+.40*nA); asp+=vec3(.052,.056,.062)*smoothstep(.35,.75,nB*.6+nC*.45);  // dried salt and frost
        // Finnish markings: white edge lines, 3 m dashes on a 12 m module
        float wn1=vn(vec2(d*31.,s*3.7)), el=smoothstep(.075,.045,abs(a-3.42)), cl=smoothstep(.07,.045,abs(d))*step(fract(s/12.),.25);
        asp=mix(asp,vec3(.50,.51,.50),max(el,cl)*smoothstep(.18,.5,wn1)*.85);
        vec3 pack=mix(vec3(.66,.70,.755),vec3(.76,.80,.85),nB)*(1.-.20*track*on); pack=mix(pack,vec3(.47,.475,.48),.42*on*smoothstep(.45,.75,fbm2(vec2(d*3.,s*.11+40.))));
        float cover=clamp(1.-bare+veil*.62,0.,1.); vec3 fresh=vec3(.80,.835,.885);
        float face=smoothstep(3.9,4.4,a)*(1.-smoothstep(5.2,6.0,a)); vec3 bk=mix(fresh,vec3(.56,.555,.54),face*.55*smoothstep(.35,.75,fbm2(vec2(s*.8,vW.y*5.))));
        diffuseColor.rgb=mix(mix(asp,pack,cover),bk,1.-on); float yd=vR.y*(1.-on); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.50,.52,.545),vec3(.70,.735,.78),smoothstep(.3,.7,fbm2((rot2(.3)*vW.xz)*vec2(.10,1.1)))),yd*.9); float glint=sparkle(vW,V,dist)*max((1.-on)*(1.-yd*.6),cover*.35);`,
      '#include <roughnessmap_fragment>': 'float roughnessFactor=mix(mix(.44+.38*texture2D(tAsR,ruv).g*(.5+.8*nA),.60+.18*nB,cover),.84,1.-on);',
      '#include <normal_fragment_maps>': /* glsl */`
        { vec3 wn=inverseTransformDirection(normal,viewMatrix); vec3 R=vec3(-vT.y,0.,vT.x), T=vec3(vT.x,0.,vT.y);
          vec2 an=nmap(tAsN,ruv)*.7; vec2 pk=nmap(tCrust,vec2(d,s*.42)/1.25)*.42+nmap(tGrain,vec2(d,s)/.5)*.30*(1.-smoothstep(3.,20.,dist));
          float ridge=(-2.*(abs(lane)-.76)/.09*track*sign(lane)*sign(d))*.010*(1.-wear*.6); pk.x-=ridge*4.;
          vec2 rs=mix(an,pk,cover); vec2 bs=snowSlope(vW.xz,dist,.8,1.5+1.2*face);
          vec3 off=mix(vec3(bs.x,0.,bs.y),R*rs.x+T*rs.y,on); wn=normalize(wn+off); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`,
      '#include <lights_fragment_end>': '#include <lights_fragment_end>\n' + glint,
    },
  });
  return { snow, roadMat, uni };
}

/** Triangles for a grid of w x h points that keep only every s-th line; first and last lines always stay. Shared by all pieces of the same shape. */
const grids = new Map();
function grid(w, h, sx, sy, flip, skirt = 0) {
  const key = [w, h, sx, sy, flip, skirt].join(); if (grids.has(key)) return grids.get(key);
  const line = (n, s) => { const a = []; for (let i = skirt; i < n - skirt; i += s) a.push(i); if (a.at(-1) !== n - 1 - skirt) a.push(n - 1 - skirt); return skirt ? [0, ...a, n - 1] : a; }, X = line(w, sx), Y = line(h, sy), I = [];
  for (let j = 0; j + 1 < Y.length; j++) for (let i = 0; i + 1 < X.length; i++) { const a = Y[j] * w + X[i], b = Y[j] * w + X[i + 1], c = Y[j + 1] * w + X[i], d = Y[j + 1] * w + X[i + 1]; flip ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); }
  const b = new THREE.BufferAttribute(w * h > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1); grids.set(key, b); return b;
}
/** Distant ground needs fewer triangles: a level is chosen per piece from its distance to the eye. */
export class Detail {
  constructor() { this.list = []; this.blocks = []; this.last = new THREE.Vector3(1e9, 0, 0); }
  add(me, levels) { me.geometry.computeBoundingSphere(); this.list.push({ me, levels, at: 0 }); }   // levels: [[from distance, index], ...]
  /** far away one coarse piece stands in for four finer ones */
  block(coarse, fine) { coarse.visible = false; this.blocks.push({ coarse, fine }); }
  update(p) {
    if (this.last.distanceToSquared(p) < 100) return; this.last.copy(p); for (const { coarse, fine } of this.blocks) { const s = coarse.geometry.boundingSphere, far = Math.hypot(s.center.x - p.x, s.center.y - p.y, s.center.z - p.z) - s.radius > 720; if (far !== coarse.visible) { coarse.visible = far; for (const m of fine) m.visible = !far; } }
    for (const q of this.list) { const s = q.me.geometry.boundingSphere, d = Math.hypot(s.center.x - p.x, s.center.y - p.y, s.center.z - p.z) - s.radius; let k = 0; while (k + 1 < q.levels.length && d > q.levels[k + 1][0]) k++; if (k !== q.at) { q.at = k; q.me.geometry.setIndex(q.levels[k][1]); } }
  }
}
export const detail = new Detail();
const COLS = (() => { const h = [.5, 1.3, 2.2, 3.0, 3.6, 3.95, 4.2, 4.42, 4.62, 4.82, 5.02, 5.25, 5.55, 5.95, 6.5, 7.1, 7.9, 8.9, 10.2, 12, 14.6, CUT]; return [...h.slice().reverse().map(v => -v), 0, ...h]; })();
export async function buildCorridor(mat, tick) {
  const g = new THREE.Group(), R = 96, nC = COLS.length;
  for (let c = 0; c < road.N; c += R) {
    const rows = Math.min(R, road.N - c) + 1, P = new Float32Array(rows * nC * 3), S = new Float32Array(rows * nC * 2), T = new Float32Array(rows * nC * 2), Rr2 = new Float32Array(rows * nC * 2), N = new Float32Array(rows * nC * 3);
    const pt = (i, d, o, k) => { const j = road.w(i); if (bridge[j] > .5) d = clamp(d, -5.7, 5.7); const x = road.x[j] - road.tz[j] * d, z = road.z[j] + road.tx[j] * d; o[k] = x; o[k + 1] = corridorH(j, d, x, z); o[k + 2] = z; };
    const a = [0, 0, 0], b = [0, 0, 0];
    for (let r = 0; r < rows; r++) for (let q = 0; q < nC; q++) {
      const k = r * nC + q, j = road.w(c + r); pt(c + r, COLS[q], P, k * 3); S[k * 2] = COLS[q]; S[k * 2 + 1] = (c + r) * road.ds; T[k * 2] = road.tx[j]; T[k * 2 + 1] = road.tz[j]; Rr2[k * 2] = along.pack[j]; Rr2[k * 2 + 1] = Math.abs(COLS[q]) > 3.9 ? padAt(j, COLS[q]) : 0;
    }
    for (let r = 0; r < rows; r++) for (let q = 0; q < nC; q++) {
      const k = r * nC + q, L = q ? k - 1 : k, Rr = q < nC - 1 ? k + 1 : k;
      const ux = P[Rr * 3] - P[L * 3], uy = P[Rr * 3 + 1] - P[L * 3 + 1], uz = P[Rr * 3 + 2] - P[L * 3 + 2];
      pt(c + r - 1, COLS[q], a, 0); pt(c + r + 1, COLS[q], b, 0); const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const s = (ny < 0 ? -1 : 1) / Math.max(1e-6, Math.hypot(nx, ny, nz)); if (Math.abs(nx) + Math.abs(ny) + Math.abs(nz) < 1e-6) ny = 1e-6; N[k * 3] = nx * s; N[k * 3 + 1] = ny * s; N[k * 3 + 2] = nz * s;
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('aS', new THREE.BufferAttribute(S, 2)); G.setAttribute('aT', new THREE.BufferAttribute(T, 2)); G.setAttribute('aR', new THREE.BufferAttribute(Rr2, 2)); const lv = [[0, 1], [150, 2], [420, 4], [1000, 8]].map(([d, s]) => [d, grid(nC, rows, d > 900 ? 2 : 1, s, false)]); G.setIndex(lv[0][1]);
    const m = new THREE.Mesh(G, mat); m.receiveShadow = true; m.castShadow = false; g.add(m); detail.add(m, lv);
    if (tick && c % (R * 16) === 0) await tick(c / road.N);
  }
  return g;
}

function chunk(x0, z0, size, n) {
  const m = n + 3, P = new Float32Array(m * m * 3), N = new Float32Array(m * m * 3), S = new Float32Array(m * m * 2), c = size / n, H = new Float32Array((n + 3) * (n + 3));
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) H[j * m + i] = terrainH(x0 + (i - 1) * c, z0 + (j - 1) * c);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const k = j * m + i, edge = i === 0 || j === 0 || i === m - 1 || j === m - 1, ii = clamp(i, 1, m - 2), jj = clamp(j, 1, m - 2), x = x0 + (ii - 1) * c, z = z0 + (jj - 1) * c, h = H[jj * m + ii];
    const nr = nearRoad(x, z), a = Math.abs(nr.d), sink = (1 - smooth(CUT - 7.5, CUT - 2.5, a)) * 1.6 * (1 - bridge[nr.i]), yard = a < 200 ? padAt(nr.i, nr.d) : 0;
    P[k * 3] = x; P[k * 3 + 1] = h - sink - (edge ? c * .4 : 0); P[k * 3 + 2] = z;
    const dx = (H[jj * m + ii + 1] - H[jj * m + ii - 1]) / (2 * c), dz = (H[(jj + 1) * m + ii] - H[(jj - 1) * m + ii]) / (2 * c), l = Math.hypot(dx, 1, dz); N[k * 3] = -dx / l; N[k * 3 + 1] = 1 / l; N[k * 3 + 2] = -dz / l;
    const [e, wl] = lakeE(x, z), rap = wl ? wl.k : 0; S[k * 2] = 1 - smooth(.955, 1.0, e) * .5 + rap * (1 - smooth(.90, .97, e)); if (e > 1.05) S[k * 2] = -yard; const bare = smooth(TREELINE - 12, TREELINE + 26, h); S[k * 2 + 1] = bare > 0 ? -bare * clamp(.25 + .6 * fieldL(BIO.wind, x, z)) : a > 60 ? forest(x, z, h) : 0;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 2)); g.setIndex(grid(m, m, 1, 1, true, 1)); return g;
}
export async function buildTerrain(mat, tick) {
  const g = new THREE.Group(), B = 512, R = HALF; let k = 0; const total = (2 * R / B) ** 2, dist = (x, z, C) => { let d = 1e9; for (const [a, b] of [[.5, .5], [0, 0], [1, 0], [0, 1], [1, 1], [.5, 0], [0, .5], [1, .5], [.5, 1]]) d = Math.min(d, Math.abs(nearRoad(x + a * C, z + b * C).d)); return d; };
  const put = (x, z, C, n, near) => { const m = new THREE.Mesh(chunk(x, z, C, n), mat); m.receiveShadow = near; g.add(m); const lv = [[0, m.geometry.index]]; for (let s = 2; s <= n / 4 && s <= 16; s *= 2) lv.push([C / n * s * 48, grid(n + 3, n + 3, s, s, true, 1)]); detail.add(m, lv); return m; };
  for (let z = -R; z < R; z += B) for (let x = -R; x < R; x += B) {
    if (dist(x, z, B) > 520) put(x, z, B, 32, false); else detail.block(put(x, z, B, 32, false), [[0, 0], [256, 0], [0, 256], [256, 256]].map(([a, b]) => { const d = dist(x + a, z + b, 256); return put(x + a, z + b, 256, d < 150 ? 64 : d < 420 ? 32 : 16, d < 150); }));
    if (tick && ++k % 8 === 0) await tick(k / total);
  }
  for (let z = -13312; z < 13312; z += 2048) for (let x = -13312; x < 13312; x += 2048) if (x < -R || x >= R || z < -R || z >= R) put(x, z, 2048, 20, false);
  return g;
}
