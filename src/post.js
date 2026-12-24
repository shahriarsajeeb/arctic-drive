// Air and film: depth fog, headlight in-scatter, restrained bloom, filmic tone curve, grain.
import * as THREE from 'three';
import { U, Pass, rt, HASH, HEAD, DOME, COMP } from './gfx.js';

export class Post {
  constructor() {
    const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.main = rt(4, 4, { depthBuffer: true, depthTexture: depth, samples: 4 });
    this.air = rt(4, 4); this.a = [0, 1, 2, 3].map(() => rt(4, 4)); this.b = [0, 1, 2, 3].map(() => rt(4, 4));
    this.u = { ...U, uDomeK: { value: 1 }, tC: { value: this.main.texture }, tD: { value: depth }, uIVP: { value: new THREE.Matrix4() }, uFog: { value: .0011 }, uFrame: { value: 0 }, uS: { value: new THREE.Vector2(1, 1) } };
    const FOG = `uniform vec2 uS; uniform sampler2D tD; uniform mat4 uIVP; uniform vec3 uCam; uniform float uFog,uFrame,uSnowfall;
      vec3 ray(out float d,out bool sky){ float z=textureLod(tD,vUv*uS,0.).r; vec4 w=uIVP*vec4(vec3(vUv,z)*2.-1.,1.); vec3 r=w.xyz/w.w-uCam; d=length(r); sky=z>=.99999; return r/d; }`;
    this.airPass = new Pass(HASH + HEAD + FOG + `void main(){ float d; bool sky; vec3 r=ray(d,sky); if(sky) d=3500.; if(d<2.){ o=vec4(0.,0.,0.,d); return; }   // the cabin itself
        // sample where the light is: equi-angular around the lamp
        vec3 L=vec3(0), h=uHeadPos-uCam; float tc=dot(h,r), D=max(length(h-r*tc),.35), far=min(d,150.), a0=atan(-tc/D), a1=atan((far-tc)/D), j=ign(gl_FragCoord.xy+5.588238*mod(uFrame,8.)); const int N=16;
        for(int i=0;i<N;i++){ float t=tc+D*tan(mix(a0,a1,(float(i)+j)/float(N))), pdf=D/((a1-a0)*(D*D+(t-tc)*(t-tc))); vec3 q=uCam+r*t; vec3 b=headBeam(q); float mu=dot(-r,normalize(q-uHeadPos)); float ph=.05+.10*pow(max(mu,0.),4.)+.16*pow(max(-mu,0.),6.);
          L+=b*ph*smoothstep(.6,9.,distance(q,uHeadPos))/(pdf*float(N)); }
        o=vec4(min(L*uFog*2.0*(.6+1.1*uSnowfall),vec3(.35)),min(d,400.)); }`, this.u);
    this.air2 = rt(4, 4); this.blur = new Pass(`uniform sampler2D tS; uniform vec2 uT,uS; void main(){ vec2 u0=vUv*uS; vec4 c=textureLod(tS,u0,0.); if(c.a<2.){ o=vec4(0.,0.,0.,1.); return; } vec3 s=vec3(0); float w=0.; for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){ vec4 q=textureLod(tS,min(u0+vec2(i,j)*uT,uS-uT*.5),0.); float k=exp(-abs(q.a-c.a)/(1.+.15*c.a))*exp(-.18*float(i*i+j*j)); s+=q.rgb*k; w+=k; } o=vec4(s/w,1.); }`, { tS: { value: this.air.texture }, uT: { value: new THREE.Vector2() }, uS: this.u.uS });
    this.down = new Pass(COMP + 'uniform sampler2D tS; uniform vec2 uT,uS; uniform float uK; void main(){ vec2 u0=vUv*uS; vec3 c=vec3(0); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ vec3 s=textureLod(tS,min(u0+vec2(i,j)*uT,uS-uT*.5),0.).rgb; if(!(s.r+s.g+s.b<1e5)) s=vec3(0); if(uK>.5) s=expd(s); c+=min(s,vec3(24.))*(i==0?2.:1.)*(j==0?2.:1.);} o=vec4(c/16.,1.); }', { tS: { value: null }, uT: { value: new THREE.Vector2() }, uK: { value: 0 }, uS: this.u.uS });
    this.up = new Pass('uniform sampler2D tS,tL; uniform vec2 uT,uS; void main(){ vec2 u0=vUv*uS; vec3 c=vec3(0); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) c+=textureLod(tL,min(u0+vec2(i,j)*uT,uS-uT*.5),0.).rgb*(i==0?2.:1.)*(j==0?2.:1.); o=vec4(mix(textureLod(tS,u0,0.).rgb,c/16.,.62),1.); }', { tS: { value: null }, tL: { value: null }, uT: { value: new THREE.Vector2() }, uS: this.u.uS });
    this.fu = { ...this.u, tC: { value: this.main.texture }, tA: { value: this.air2.texture }, tB: { value: this.b[0].texture }, uExp: { value: 6.5 }, uFrame: this.u.uFrame, uFade: { value: 0 }, uAsp: { value: 1 }, uPx: { value: new THREE.Vector2() } };
    this.final = new Pass(HASH + DOME + FOG + `uniform sampler2D tC,tA,tB; uniform float uExp,uFade,uAsp; uniform vec2 uPx;
      vec3 cl(vec2 u){ vec3 c=textureLod(tC,u,0.).rgb; return c.r+c.g+c.b<1e4?c:vec3(0); }
      vec3 film(vec3 x){ x=max(x,vec3(0)); vec3 c=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); return clamp(c,0.,1.); }
      void main(){ vec2 u0=min(vUv*uS,uS-uPx); vec3 c=cl(u0)*.36+(cl(u0+uPx*vec2(.5,.5))+cl(u0+uPx*vec2(-.5,.5))+cl(u0+uPx*vec2(.5,-.5))+cl(u0-uPx*.5))*.16; c=expd(c);
        float d; bool sky; vec3 r=ray(d,sky); if(sky) d=3500.; float hf=exp(-max(uCam.y+r.y*min(d,400.)*.5,0.)*.012), T=exp(-uFog*d*(.8*hf+1.6*uSnowfall*mix(hf,1.,.62*uSnowfall*smoothstep(300.,1500.,d)))); if(sky) T=mix(1.,T,exp(-max(r.y,0.)*22.));
        c=c*T+mix(domeRad(normalize(vec3(r.x,.06,r.z)),.35)*1.05,domeRad(normalize(vec3(r.x,max(r.y,0.)+.05,r.z)),.12),smoothstep(300.,1500.,d))*(1.-T)+textureLod(tA,u0,0.).rgb; c=mix(c,textureLod(tB,u0,0.).rgb,.045);
        vec2 q=(vUv-.5)*vec2(uAsp,1.); c*=mix(1.,.58,smoothstep(.25,1.05,length(q)));
        c*=uExp; float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l)*vec3(.86,.98,1.16),c,smoothstep(-.02,.10,l)*.65+.35);   // night vision loses colour in the dark
        c=film(c*.72); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
        float n=h21(gl_FragCoord.xy+mod(uFrame,97.)*vec2(7.13,3.71))-.5; c+=n*.028*(1.-.6*c); o=vec4(c*uFade,1.); }`, this.fu);
  }
  resize(w, h) { this.W = w; this.H = h; this.main.setSize(w, h); this.air.setSize(w >> 1, h >> 1); this.air2.setSize(w >> 1, h >> 1); this.blur.u.uT.value.set(2 / w, 2 / h); this.fu.uPx.value.set(1 / w, 1 / h); let a = w, b = h; for (let i = 0; i < 4; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.a[i].setSize(a, b); this.b[i].setSize(a, b); } this.fu.uAsp.value = w / h; this.k = 0; this.zoom(1); }
  /** draws into part of the targets, k = 0.5..1 of each side: the resolution can move every frame without allocating anything */
  zoom(k) { k = Math.round(k * 32) / 32; if (k === this.k) return; this.k = k; this.vw = Math.round(this.W * k); this.vh = Math.round(this.H * k); this.u.uS.value.set(this.vw / this.W, this.vh / this.H); this.main.viewport.set(0, 0, this.vw, this.vh); }
  render(r, scene, cam) {
    const part = t => t.viewport.set(0, 0, Math.ceil(t.width * this.u.uS.value.x), Math.ceil(t.height * this.u.uS.value.y));
    this.u.uIVP.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); this.u.uFrame.value++;
    r.setRenderTarget(this.main); r.render(scene, cam); part(this.air); this.airPass.render(r, this.air); part(this.air2); this.blur.render(r, this.air2);
    let s = this.main; for (let i = 0; i < 4; i++) { this.down.u.tS.value = s.texture; this.down.u.uK.value = i ? 0 : 1; this.down.u.uT.value.set(1 / s.width, 1 / s.height); part(this.a[i]); this.down.render(r, this.a[i]); s = this.a[i]; }
    let low = this.a[3]; for (let i = 2; i >= 0; i--) { this.up.u.tS.value = this.a[i].texture; this.up.u.tL.value = low.texture; this.up.u.uT.value.set(1 / low.width, 1 / low.height); part(this.b[i]); this.up.render(r, this.b[i]); low = this.b[i]; }
    this.final.render(r, null);
  }
}
