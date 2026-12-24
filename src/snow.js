// Falling snow, lit by the same headlight beam as everything else, plus the powder dragged along behind the car.
import * as THREE from 'three';
import { U, HEAD, DOME, HASH } from './gfx.js';
const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const inst = (n, f) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('iR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; };
export class Snow {
  constructor(n = 15000) {
    this.u = { ...U, uDomeK: { value: 1 }, uFwd: { value: new THREE.Vector3() }, uCamV: { value: new THREE.Vector3() }, uPx: { value: .001 }, uDrift: { value: new THREE.Vector3() }, uSpd: { value: 0 }, uIn: { value: 1 } };
    const local = 'vec3 lc(vec3 p){ vec2 q=p.xz-uCar.xy; float c=cos(uCar.z),s=sin(uCar.z); return vec3(dot(q,vec2(c,-s)),p.y-uCar.w,dot(q,vec2(s,c))); }';
    this.flakes = new THREE.Mesh(inst(n), new THREE.ShaderMaterial({ uniforms: this.u, ...blend,
      vertexShader: HEAD + DOME + /* glsl */`uniform vec3 uCam,uFwd,uCamV,uWind,uDrift; uniform vec4 uCar,uOnc; uniform float uTime,uSnowfall,uPx; attribute vec4 iR; varying vec2 vQ; varying vec4 vC; ${local}
      void main(){ vec3 box=vec3(46.,18.,46.), c=uCam+uFwd*16.; float w=iR.w; vec3 p=iR.xyz*box+uDrift*(.75+.5*w)+vec3(sin(uTime*1.1+iR.x*60.),sin(uTime*.7+iR.z*40.)*.4,cos(uTime*.9+iR.y*50.))*.22;
        vec3 rel=mod(p-c+box*.5,box)-box*.5, wp=c+rel; float d=distance(wp,uCam); vec3 V=(wp-uCam)/d; vec3 L=lc(wp);
        float keep=step(fract(iR.x*91.7+iR.y*37.3),uSnowfall*1.05)*step(.9,max(max(abs(L.x)-.05,(L.y>1.42?1.:0.)),abs(L.z)>2.35?1.:0.)*1.);
        vec3 vel=uWind*(.75+.5*w)+vec3(0.,-(.8+.6*w),0.)-uCamV, s=vel*.013; s-=V*dot(s,V); float sl=length(s); vec3 ax=sl>1e-4?s/sl:vec3(0.,1.,0.), sd=normalize(cross(ax,V));
        float size=.0032+.0040*iR.z*iR.z, minw=uPx*d*.75, W=max(size,minw); vec3 pos=wp+sd*position.x*W+ax*position.y*(W+sl*.5);
        float a=clamp(size*size/(W*W),0.,1.)*clamp(W/(W+sl*.32),.10,1.)*1.6; a*=smoothstep(.35,1.3,d)*(1.-smoothstep(.72,1.,max(abs(rel.x),abs(rel.z))/23.))*keep;
        vec3 li=headBeam(wp)*.34+textureLod(uDome,vec2(.25,.25),6.).rgb*1.1+textureLod(uDome,vec2(.75,.25),6.).rgb*1.1;
        a=min(a,.85); vC=vec4(comp(li)*a,a); vQ=position.xy; gl_Position=a<.004?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(pos,1.); }`,
      fragmentShader: 'varying vec2 vQ; varying vec4 vC; void main(){ float r=dot(vQ,vQ); float a=exp(-r*2.2)*step(r,1.); gl_FragColor=vC*a; }' }));
    this.wake = new THREE.Mesh(inst(260), new THREE.ShaderMaterial({ uniforms: this.u, ...blend,
      vertexShader: HEAD + DOME + /* glsl */`uniform vec3 uCam; uniform vec4 uCar; uniform float uTime,uSpd,uTail; attribute vec4 iR; varying vec2 vQ; varying vec4 vC; varying float vS;
      void main(){ float life=1.7+iR.y, q=iR.x+uTime/life, age=fract(q)*life, k=age/life; float id=floor(q); float sd=iR.z<.5?-1.:1.; float back=1.55+uSpd*age*.62; float sp=.18+age*.55;
        vec3 l=vec3(sd*.78+(fract(iR.w*7.+id*.37)-.5)*2.4*k, .10+(.25+.9*iR.w)*k+.12*sin(q*9.), back); float c=cos(uCar.z),s=sin(uCar.z); vec3 wp=vec3(uCar.x+c*l.x+s*l.z,uCar.w+l.y,uCar.y-s*l.x+c*l.z);
        vec3 V=normalize(wp-uCam), X=normalize(cross(vec3(0.,1.,0.),V)), Y=cross(V,X); float a=.085*smoothstep(4.,20.,uSpd)*smoothstep(0.,.12,k)*pow(1.-k,1.6)*smoothstep(.8,3.,distance(wp,uCam));
        vec3 amb=(textureLod(uDome,vec2(.25,.25),6.).rgb+textureLod(uDome,vec2(.75,.25),6.).rgb)*1.3; vec3 red=vec3(1.,.05,.02)*uTail*1.4/(1.+pow(l.z-2.3,2.)*1.6);
        vC=vec4(comp(amb+red)*a,a); vQ=position.xy; vS=iR.w*40.; gl_Position=projectionMatrix*viewMatrix*vec4(wp+(X*position.x+Y*position.y)*sp,1.); }`,
      fragmentShader: HASH + 'varying vec2 vQ; varying vec4 vC; varying float vS; void main(){ float r=dot(vQ,vQ); float n=fbm2(vQ*1.6+vS); gl_FragColor=vC*smoothstep(1.,.0,r)*smoothstep(.15,.75,n+.15); }' }));
    for (const m of [this.flakes, this.wake]) { m.frustumCulled = false; m.renderOrder = 950; } this.group = new THREE.Group(); this.group.add(this.flakes, this.wake); this.prev = new THREE.Vector3();
  }
  update(dt, cam, h, v) { this.u.uFwd.value.set(0, 0, -1).applyQuaternion(cam.quaternion).setY(0).normalize(); if (dt > 0) { const s = this.prev.distanceTo(cam.position) / dt; if (s < 60) this.u.uCamV.value.copy(cam.position).sub(this.prev).divideScalar(dt); else this.u.uCamV.value.set(0, 0, 0); } this.prev.copy(cam.position); const w = U.uWind.value; this.u.uDrift.value.x += w.x * dt; this.u.uDrift.value.y -= 1.05 * dt; this.u.uDrift.value.z += w.z * dt; this.u.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / innerHeight; this.u.uSpd.value = v; }
}
