// Night sky: catalogue stars, moon, thin cloud, and aurora curtains found by
// intersecting the view ray with folded vertical sheets 95-300 km up.
import * as THREE from "three";
import { COMP, HASH, Pass, rt, U } from "./gfx.js";

export const MOON = new THREE.Vector3(-.684, .656, .319).normalize(); // Inari, 28 Jan 2026, 00:00
const SKY = HASH + /* glsl */ `
uniform float uTime,uAur,uCloud,uDay; uniform vec3 uMoonDir;
float n1(float x){float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return textureLod(uNoise,vec2((i+f+.5)*.00390625,.001953125),0.).g;}
float sheet(float x,float k){ // north-south position of curtain k (units of 100 km)
  float t=uTime*.011;
  return (k<.5?-1.9:k<1.5?-.42:3.05) + .42*sin(x*.62+k*2.1+t*1.3) + .20*sin(x*1.55-t*2.1+k) + .085*sin(x*4.1+t*4.+k*3.) + .10*(n1(x*2.7+k*9.+t*2.)-.5);
}
vec3 prof(float a,float x,float k,float act){ // colour with altitude (a: 0 at the lower border)
  float reach=.18+.42*n1(x*3.1+k*7.-uTime*.03)*(.55+.45*act);
  float low=smoothstep(-.03,.045,a);
  float g=low*exp(-max(a,0.)/reach);
  float r=smoothstep(.12,.75,a)*exp(-max(a-.3,0.)/(.55+.3*act))*.16;
  float m=smoothstep(-.05,-.005,a)*(1.-smoothstep(0.,.07,a))*.55*act*act;
  return vec3(.215,1.,.40)*g + vec3(.95,.20,.42)*r + vec3(.9,.28,.75)*m;
}
float erfA(float x){ return tanh(1.2*x); }
vec3 aurora(vec3 d,int steps){
  if(d.y<.012||uAur<=.001) return vec3(0);
  vec3 sum=vec3(0); float jj=0.; float act=uAur, hz=d.y+.06; vec2 dir=d.xz/hz; float k0=1./float(steps), path=min(1./hz,5.);
  for(int k=0;k<3;k++){
    float fk=float(k), amp=(k==1?1.:.7)*smoothstep(fk*.17,fk*.17+.35,act+.12); if(amp<=0.) continue;
    float pf=0.,pa=0.; vec2 pp=vec2(0);
    for(int i=0;i<=steps;i++){
      float t=clamp((float(i)+jj)*k0,0.,1.), al=.93+1.6*t*t+.35*t; vec2 p=dir*al; float f=p.y-sheet(p.x,fk);
      if(i>0&&(f*pf<0.||min(abs(f),abs(pf))<1.1)){ // away from the curtain nothing glows
        float da=al-pa, am=.5*(al+pa), x=.5*(p.x+pp.x), df=f-pf;
        float env=smoothstep(-.05,.62,n1(x*.42+fk*5.3+uTime*.006)*.75+.25*n1(x*1.3-uTime*.02+fk));
        float drift=uTime*.035*(fk-.8), foot=length(p-pp);                       // fine rays fade out where they cannot be resolved
        float ray=mix(1.,.45+1.1*n1(x*6.+drift*4.+fk*31.),.8)*mix(1.,.55+.9*n1(x*21.-drift*9.),.55*exp(-foot*1.5));
        float J=0.;
        for(int w=0;w<2;w++){ // bright curtain core + broad diffuse glow
          float W=w==0?.075:.42, I;
          if(abs(df)<1e-3) I=exp(-f*f/(W*W)); else I=.886*W*(erfA(f/W)-erfA(pf/W))/df;
          J+=I*(w==0?ray*.105:.0125);
        }
        sum+=prof(am-1.,x,fk,act)*J*da*path*env*amp;
      }
      pf=f;pa=al;pp=p;
    }
  }
  return sum*act*(1.-uDay)*(1.-exp(-d.y*9.))*vec3(.92,.93,1.0);
}
float cloud(vec3 d){ vec2 p=d.xz/(d.y+.16)*1.35+uTime*vec2(.004,.002); float n=fbm2(p*1.2+fbm2(p*.7)*1.4); return smoothstep(1.02-uCloud*.95,1.42-uCloud*.85,n+.30); }
vec3 night(vec3 d){ // moonlit clear sky, brighter toward the horizon
  float h=max(d.y,0.); vec3 c=mix(vec3(.0066,.0092,.0142),vec3(.0012,.0025,.0062),pow(h,.40));
  float m=max(dot(d,uMoonDir),0.); c+=vec3(.0085,.0100,.0125)*(pow(m,7.)*.5+pow(m,120.)*1.2);
  c+=vec3(.0002,.0007,.0004); if(uDay<=0.) return c;
  // blue hour: in midwinter the sun stays just under the southern horizon (+z)
  float s=d.z/max(length(d.xz),1e-4), S=pow(.5+.5*s,3.), N=pow(.5-.5*s,2.);
  vec3 t=mix(vec3(.118,.128,.185),vec3(.030,.062,.135),pow(h,.45));
  t+=S*(vec3(.50,.23,.09)*exp(-h*11.)+vec3(.17,.135,.085)*exp(-h*3.6))+N*vec3(.070,.026,.045)*exp(-pow((h-.15)/.10,2.))-N*vec3(.030,.028,.020)*exp(-h*16.);
  return mix(c,t,uDay*uDay);
}
vec3 cloudCol(){ return mix(vec3(.0085,.0105,.0138),vec3(.150,.150,.190),uDay*uDay); }
`;

export class Sky {
  constructor(q) {
    this.u = {
      uNoise: U.uNoise,
      uTime: U.uTime,
      uAur: { value: .82 },
      uCloud: { value: .1 },
      uMoonDir: { value: MOON },
      uInv: { value: new THREE.Matrix4() },
      uPrev: { value: null },
      uAurT: { value: null },
      uDay: U.uDay,
    };
    // the aurora lives in a panorama (azimuth x sqrt elevation) refreshed one slice per frame: it moves slowly, the camera does not
    this.aur = rt(2304, 512, { wrapS: THREE.RepeatWrapping });
    this.aur.scissorTest = true;
    this.slice = 0;
    this.u.uAurT.value = this.aur.texture;
    this.aurPass = new Pass(
      SKY
        + `void main(){ float ph=(vUv.x-.5)*6.2831853, el=vUv.y*vUv.y*1.5707963; o=vec4(aurora(vec3(sin(ph)*cos(el),sin(el),-cos(ph)*cos(el)),${q.aurSteps}),1.); }`,
      this.u,
    );
    // image-based light: equirect dome (sky above, snow-covered ground below)
    const mk = () =>
      rt(256, 128, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        wrapS: THREE.RepeatWrapping,
      });
    this.dome = [mk(), mk()];
    this.flip = 0;
    this.tick = 0;
    this.domePass = new Pass(
      SKY + `uniform sampler2D uPrev; void main(){
      float ph=(vUv.x-.5)*6.2831853, th=vUv.y*3.14159265; vec3 d=vec3(sin(ph)*sin(th),cos(th),-cos(ph)*sin(th));
      vec3 up=max(d,vec3(-1,.02,-1)); vec3 c=night(normalize(up))+aurora(normalize(up),14); float cl=cloud(normalize(up)); c=mix(c,cloudCol(),cl*.85);
      vec3 sky=(textureLod(uPrev,vec2(.25,.25),6.).rgb+textureLod(uPrev,vec2(.75,.25),6.).rgb)*.5;
      vec3 g=.80*(sky+vec3(.0105,.0125,.0160)*(1.-.6*uCloud)*(1.-uDay));
      c=mix(c,g,smoothstep(.015,-.03,d.y)); o=vec4(min(c,vec3(1.)),1.); }`,
      this.u,
    );
    this.mesh = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
      ),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        depthWrite: false,
        glslVersion: THREE.GLSL3,
        vertexShader:
          "out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,.99999,1.); }",
        fragmentShader: "precision highp float; in vec2 vUv; out vec4 o;\n" + COMP + SKY
          + `uniform mat4 uInv; uniform sampler2D uAurT; void main(){
        vec4 a=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(a.xyz/a.w); vec3 c=night(d); if(d.y>0.) c+=textureLod(uAurT,vec2(atan(d.x,-d.z)*.15915494+.5,sqrt(asin(min(d.y,1.))*.63661977)),0.).rgb;
        float md=dot(d,uMoonDir), r=acos(clamp(md,-1.,1.));                      // 81% lit gibbous disc
        vec3 mx=normalize(cross(vec3(0,1,0),uMoonDir)), my=cross(uMoonDir,mx); vec2 mp=vec2(dot(d,mx),dot(d,my))/.0062;
        float disc=smoothstep(1.02,.96,length(mp)); float z=sqrt(max(0.,1.-dot(mp,mp))); float lit=smoothstep(-.05,.22,dot(vec3(mp,z),normalize(vec3(.62,-.12,.78))));
        c+=disc*lit*vec3(1.,.97,.90)*(1.5+.55*(fbm2(mp*2.6+4.)-.5)) + vec3(.05,.055,.062)*exp(-r*26.);
        float cl=d.y>-.05?cloud(vec3(d.x,max(d.y,0.),d.z)):0.; c=mix(c,cloudCol()*.86*(1.+.8*pow(max(md,0.),6.)),cl*.88); o=vec4(comp(c),1.); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 900;
  }
  async loadStars() {
    const b = await (await fetch("assets/stars.bin")).arrayBuffer(),
      n = b.byteLength / 8,
      dv = new DataView(b);
    const p = new Float32Array(n * 3), a = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) p[i * 3 + k] = dv.getInt16(i * 8 + k * 2, true) / 32767;
      a[i * 2] = dv.getUint8(i * 8 + 6) / 255 * 8 - 1.6;
      a[i * 2 + 1] = dv.getUint8(i * 8 + 7) / 255;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("aMag", new THREE.BufferAttribute(a, 2));
    this.starU = { ...this.u, uPx: { value: 1 } };
    this.stars = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.starU,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        vertexShader: SKY.replace(/vec3 aurora[\s\S]*?\n}\n/, "")
          + `uniform float uPx; attribute vec2 aMag; varying vec4 vC; void main(){
        vec4 q=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=vec4(q.xy,q.w*.99998,q.w);
        float f=pow(10.,-.4*(aMag.x-1.)); float ext=exp(-.22/max(position.y,.03)); float tw=1.+.22*sin(uTime*(5.+7.*h11(aMag.y*91.+position.x*77.))+position.z*900.)*(1.-position.y);
        float cl=cloud(vec3(position.x,max(position.y,0.),position.z)); float b=f*ext*tw*(1.-cl);
        float s=clamp(1.7+1.1*log2(1.+b*3.),1.7,4.8)*uPx; gl_PointSize=s; float t=aMag.y;
        vec3 c=t<.3?mix(vec3(.72,.82,1.),vec3(.97,.98,1.),t/.3):mix(vec3(1.,.98,.95),vec3(1.,.74,.50),(t-.3)/.7);
        vC=vec4(c*pow(b,.62)*.60*(1.-uDay*.985),1.); }`,
        fragmentShader:
          "varying vec4 vC; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); gl_FragColor=vec4(vC.rgb*exp(-r*3.2)*step(r,1.),0.); }",
      }),
    );
    this.stars.frustumCulled = false;
    this.stars.renderOrder = 901;
  }
  resize(w, h, px) {
    if (this.starU) this.starU.uPx.value = px;
  }
  update(r, cam, force, mirror) {
    this.u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    this.u.uInv.value.setPosition(0, 0, 0);
    // directions only: strip translation before unprojecting
    const m = new THREE.Matrix4().extractRotation(cam.matrixWorld);
    this.u.uInv.value.multiplyMatrices(m, cam.projectionMatrixInverse);
    if (mirror) return;
    const S = 24, W = 2304 / S;
    for (let k = force ? S : 1; k--;) {
      this.aur.scissor.set(this.slice * W, 0, W, 512);
      this.aurPass.render(r, this.aur);
      this.slice = (this.slice + 7) % S;
    }
    if (force || this.tick++ % 6 === 0) {
      this.u.uPrev.value = this.dome[this.flip].texture;
      this.flip ^= 1;
      this.domePass.render(r, this.dome[this.flip]);
      U.uDome.value = this.dome[this.flip].texture;
    }
  }
}
