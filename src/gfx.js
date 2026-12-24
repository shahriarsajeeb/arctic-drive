// Shared lighting model. Everything in the exterior is lit by the same four sources:
//   headlights (measured-style beam pattern + shadow), the sky dome (aurora, stars, snow bounce),
//   a low moon, and two small practicals (cabin window, bounce off the lit road).
import * as THREE from "three";

export const U = {
  uTime: { value: 0 },
  uDome: { value: null },
  uCam: { value: new THREE.Vector3() },
  uCar: { value: new THREE.Vector4() },
  uWind: { value: new THREE.Vector3(1.6, 0, .7) },
  uSnowfall: { value: .4 },
  uGust: { value: .5 },
  uHeadM: { value: new THREE.Matrix4() },
  uHeadMap: { value: null },
  uHeadSh: { value: null },
  uHeadPos: { value: new THREE.Vector3() },
  uHeadCol: { value: new THREE.Color() },
  uTailPos: { value: new THREE.Vector3() },
  uTailDir: { value: new THREE.Vector3(0, 0, 1) },
  uTail: { value: 1 },
  uCarInv: { value: new THREE.Matrix4() },
  uBounce: { value: 1 },
  uTrees: { value: 0 },
  uDay: { value: 0 },
  uLmA: { value: null },
  uLmB: { value: null },
  uOnc: { value: new THREE.Vector4() },
  uLampV: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
  uLampC: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
};

// ---- global chunk patches (must run before any material compiles) -------
const C = THREE.ShaderChunk;
const rep = (chunk, a, b) => {
  if (!C[chunk].includes(a)) throw new Error(`three.js chunk changed: ${chunk}`);
  C[chunk] = C[chunk].replace(a, b);
};
// the beam texture defines the whole headlight distribution, so no circular cone
rep(
  "lights_pars_begin",
  "float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );",
  "float spotAttenuation = angleCos > 0.0 ? 1.0 : 0.0;",
);
rep(
  "lights_fragment_begin",
  "directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;",
  "directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : vec3( 0.0 ); directLight.visible = directLight.visible && directLight.color.r + directLight.color.g + directLight.color.b > 1e-5;",
);
{ // nothing to shade where no headlight reaches, nor for an oncoming lamp that is switched off
  const s = C.lights_fragment_begin,
    a = "RE_Direct( directLight,",
    i = s.indexOf(a, s.indexOf("getSpotLightInfo("));
  if (i < 0) throw new Error("three.js chunk changed: spot light");
  C.lights_fragment_begin = s.slice(0, i) + "if ( directLight.visible ) " + s.slice(i);
}
// snow scatters light under its surface: soften the terminator
{
  const s = C.lights_physical_pars_fragment,
    i = s.indexOf("void RE_Direct_Physical"),
    j = s.indexOf("float dotNL = saturate( dot( geometryNormal, directLight.direction ) );", i);
  if (i < 0 || j < 0) throw new Error("three.js chunk changed: RE_Direct_Physical");
  C.lights_physical_pars_fragment = s.slice(0, j) + `
	#ifdef SNOW
		float wrapAmt = uSnowWrap;
		float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + wrapAmt ) / ( ( 1.0 + wrapAmt ) * ( 1.0 + wrapAmt ) ) );
	#else
		float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	#endif
` + s.slice(j + "float dotNL = saturate( dot( geometryNormal, directLight.direction ) );".length);
  // ...but the specular lobe keeps the true N.L: its visibility term diverges below the horizon
  rep(
    "lights_physical_pars_fragment",
    "reflectedLight.directSpecular += irradiance * specularBRDF",
    "reflectedLight.directSpecular += saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * specularBRDF",
  );
}
C.lights_fragment_maps += /* glsl */ `
#if defined( USE_DOME ) && defined( RE_IndirectDiffuse )
{
	vec3 wN = inverseTransformDirection( geometryNormal, viewMatrix );
	vec3 wR = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix );
	#ifndef CABIN
	for (int i=0;i<8;i++){ // cottage windows, porch and street lamps
		vec3 lv=uLampV[i].xyz-geometryPosition; float l2=dot(lv,lv); if(uLampV[i].w<=0.) break; if(l2>6400.) continue;
		irradiance+=uLampC[i]*uLampV[i].w*saturate(dot(geometryNormal,lv/sqrt(l2))*.72+.28)/(l2+1.2)*(1.-l2/6400.);
		#ifdef BODY
		{ // the lamp itself, mirrored: broad in the metallic base, a small clear point in the lacquer
			vec3 E=uLampC[i]*uLampV[i].w/(l2+1.2)*(1.-l2/6400.), ld=lv/sqrt(l2), rv=reflect(-geometryViewDir,geometryNormal), rc=reflect(-geometryViewDir,geometryClearcoatNormal); float up=smoothstep(-.05,.15,dot(geometryClearcoatNormal,ld)), n=2./max(pow(material.roughness,4.),.004);
			radiance+=E*(n+1.)*.159*pow(saturate(dot(rv,ld)),n)*up; clearcoatRadiance+=min(E*70.*pow(saturate(dot(rc,ld)),440.),vec3(14.))*up; }
		#endif
	}
	#endif
	#ifdef CABIN
		cabinLight( wN, wR, material.roughness, CABIN_AO, irradiance, radiance );
	#else
		irradiance += domeIrr( wN ) * uDomeK;
		#ifdef BODY
		{ vec3 cn=normalize(mat3(uCarInv)*wN); irradiance+=vec3(.90,.95,1.)*uBounce*.42*saturate(dot(cn,vec3(0.,-.35,-.937))*.6+.4)*smoothstep(.2,-2.4,vL.z); }
		#endif
		radiance += domeRad( wR, material.roughness ) * uDomeK;
		#ifdef USE_CLEARCOAT
			vec3 wC = inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix );
			#ifdef BODY
			{ // the dark edge of the forest, about 14 m to either side, slides along the flanks as the car moves
				vec3 cr=mat3(uCarInv)*wC; float hz=max(length(cr.xz),.05); vec2 tp=(inverse(viewMatrix)*vec4(-vViewPosition,1.)).xz+wC.xz/hz*14.; float tree=vn(tp*.42)*.65+vn(tp*1.3+9.)*.35, top=uTrees*.70*abs(cr.x)/hz*(.35+1.1*tree);
				float e=cr.y/hz, dk=smoothstep(top+.03,top-.05,e)*smoothstep(-.05,.02,e)*smoothstep(0.,.12,top); clearcoatRadiance+=domeRad(wC,material.clearcoatRoughness)*uDomeK*(1.-.80*dk);
				float db=smoothstep(top+.22,top-.18,e)*smoothstep(-.25,.10,e)*smoothstep(0.,.12,top); radiance*=1.-.55*db; }
			#else
			clearcoatRadiance += domeRad( wC, material.clearcoatRoughness ) * uDomeK;
			#endif
		#endif
	#endif
}
#endif
`;

/** The random lattice behind every noise in the shaders, worked out once: one texture read instead of four hashes. r: two-dimensional, g: one-dimensional */
U.uNoise = {
  value: (() => {
    const n = 256,
      d = new Uint8Array(n * n * 2),
      fr = x => x - Math.floor(x),
      at = i => i < 128 ? i : i - 256;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        let x = fr(at(i) * .1031), y = fr(at(j) * .1031), z = x;
        const q = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
        x += q;
        y += q;
        z += q;
        d[(j * n + i) * 2] = 255.99 * fr((x + y) * z);
        let p = fr(at(i) * .1031);
        p *= p + 33.33;
        p *= p + p;
        d[(j * n + i) * 2 + 1] = 255.99 * fr(p);
      }
    }
    const t = new THREE.DataTexture(d, n, n, THREE.RGFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  })(),
};
export const HASH = /* glsl */ `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
uniform sampler2D uNoise; float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)*.00390625,0.).r;}
float fbm2(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.3;a*=.5;}return s;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
// Highlights are compressed before MSAA resolves them and expanded again in post, so edges against headlit snow stay smooth.
export const COMP =
  "vec3 comp(vec3 c){ c=max(c,vec3(0)); return c/(1.+max(c.r,max(c.g,c.b))*4.); }\nvec3 expd(vec3 c){ c=max(c,vec3(0)); return c/max(1.-max(c.r,max(c.g,c.b))*4.,.025); }\n";
export const DOME = COMP + /* glsl */ `
uniform sampler2D uDome; uniform float uDomeK;
vec2 domeUv(vec3 d){ return vec2(atan(d.x,-d.z)*.15915494+.5, acos(clamp(d.y,-1.,1.))*.31830989); }
vec3 domeRad(vec3 d,float r){ return textureLod(uDome, domeUv(d), sqrt(r)*6.2).rgb; }
vec3 domeIrr(vec3 n){ // cosine-ish gather from the coarse mips
  return 3.14159*(textureLod(uDome,domeUv(normalize(n+vec3(0,.25,0))),5.).rgb*.5+textureLod(uDome,vec2(.25,n.y>0.?.25:.75),6.).rgb*.25+textureLod(uDome,vec2(.75,n.y>0.?.25:.75),6.).rgb*.25); }
`;

// Light inside the car. tools/cabin_bake.py path-traced how much each source reaches every visible surface;
// here those maps are multiplied by what each source is doing right now.
//   A: sky and snow from the front, left, right, back     B: headlit road, ambient strips + map lamp, display
export const LM_A = [.50, .50, .50, .50], LM_B = [.14, 1.6, .22, 1.];
const v4 = a => `vec4(${a.map(x => x.toFixed(3)).join(",")})`;
const CABIN = /* glsl */ `
varying vec3 vL; uniform mat4 uCarInv; uniform float uBounce,uDay; uniform vec4 uOnc;
#ifdef LMAP
varying vec2 vLm; uniform sampler2D uLmA,uLmB;
#endif
vec3 skyFrom(vec3 d){ return textureLod(uDome,domeUv(normalize(transpose(mat3(uCarInv))*d)),4.6).rgb; }
void cabinLight(vec3 wN,vec3 wR,float rough,float ao,inout vec3 irr,inout vec3 rad){
  vec3 n=normalize(mat3(uCarInv)*wN), r=normalize(mat3(uCarInv)*wR);
  vec4 A=vec4(.035)*ao*ao, B=vec4(.004,.020,.004,0.)*ao*ao;
  #ifdef LMAP
    if(vLm.x>=0.){ A=texture2D(uLmA,vLm); B=texture2D(uLmB,vLm); A*=A*${v4(LM_A)}; B*=B*${
      v4(LM_B)
    }; }
  #endif
  float k=mix(6.5,3.4,uDay), open_=saturate(dot(A,vec4(1.))*3.);
  vec3 sF=skyFrom(vec3(0.,.22,-1.)), sL=skyFrom(vec3(-1.,.22,0.)), sR=skyFrom(vec3(1.,.22,0.)), sB=skyFrom(vec3(0.,.30,1.));
  irr+=3.14159*(k*(A.r*sF+A.g*sL+A.b*sR+A.a*sB)+B.r*vec3(.90,.95,1.)*uBounce*mix(3.4,1.4,uDay)+B.g*vec3(1.,.80,.58)*mix(.34,.16,uDay)+B.b*vec3(.80,.91,1.)*mix(.20,.36,uDay));
  vec3 o=uOnc.xyz-vL; float d2=dot(o,o); irr+=vec3(1.,.98,.94)*uOnc.w*saturate(dot(n,o/sqrt(d2)))/(d2+4.)*smoothstep(.004,.05,A.r+A.g*.6);
  // reflections: windows, headlit snow through the windscreen, the display and the map lamp
  float win=smoothstep(-.10,.14,r.y+.10*smoothstep(.3,-.6,r.z)); rad+=domeRad(wR,max(rough,.22))*min(k,3.)*.42*win*(.25+.75*open_);
  float rr=.05+rough*rough*.8; rad+=vec3(.9,.95,1.)*.30*uBounce*smoothstep(0.,-.6,r.z)*exp(-pow((r.y-.02)/(.10+rr),2.))/(1.+rr*5.)*(.2+.8*open_);
  if(r.z<-.02&&vL.z>-.44){ vec2 h=vL.xy+r.xy*((-.45-vL.z)/r.z); vec2 q=max(abs(h-vec2(0.,.83))-vec2(.16,.12),0.); rad+=vec3(.8,.9,1.)*.05*exp(-dot(q,q)/(rr*rr*.35))/(1.+rr*8.); }
  vec3 p=vec3(0.,1.26,-.05)-vL; float hl=saturate(dot(r,normalize(p))); rad+=vec3(1.,.88,.72)*.16*pow(hl,2./max(rough*rough*rough,.004))*(1.-rough*.6);
}`;

let uid = 0;
/** Adds the shared sky lighting (and optional custom code) to a three material. */
export function patch(mat, o = {}) {
  if (o.cabin || o.body) {
    o = {
      ...o,
      defines: {
        ...(o.defines || {}),
        ...(o.cabin ? { CABIN: "", CABIN_AO: o.ao || "1." } : { BODY: "" }),
        ...(o.lmap ? { LMAP: "" } : {}),
      },
      fragHead:
        (o.body ? "varying vec3 vL; uniform mat4 uCarInv; uniform float uBounce,uTrees;" : "")
        + (o.fragHead || ""),
      vertHead: (o.vertHead || "") + "varying vec3 vL; uniform mat4 uCarInv;"
        + (o.lmap ? "attribute vec2 uv1; varying vec2 vLm;" : ""),
      vert: {
        "#include <begin_vertex>":
          "#include <begin_vertex>\nvL=(uCarInv*modelMatrix*vec4(transformed,1.)).xyz;"
          + (o.lmap ? "vLm=uv1.x<.001?vec2(-1.):vec2(uv1.x,1.-uv1.y);" : ""),
        ...(o.vert || {}),
      },
    };
  }
  const defs = { USE_DOME: "", ...(o.defines || {}) }, uni = o.uniforms || {}, key = "p" + uid++;
  mat.defines = { ...(mat.defines || {}), ...defs };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, {
      uDomeK: { value: o.dome ?? 1 },
      uSnowWrap: { value: o.wrap ?? .35 },
    }, uni);
    let f = sh.fragmentShader, v = sh.vertexShader;
    f = f.replace(
      "#include <common>",
      `#include <common>\n#ifdef SNOW\nuniform float uSnowWrap;\n#endif\nuniform vec4 uLampV[8]; uniform vec3 uLampC[8];\n${DOME}${HASH}${
        o.cabin ? CABIN : ""
      }${o.fragHead || ""}`,
    );
    v = v.replace(
      "#include <common>",
      `#include <common>\n${o.vertHash ? HASH : ""}${o.vertHead || ""}`,
    );
    for (const [a, b] of Object.entries(o.frag || {})) {
      if (!f.includes(a)) throw new Error("no anchor " + a);
      f = f.replace(a, b);
    }
    for (const [a, b] of Object.entries(o.vert || {})) {
      if (!v.includes(a)) throw new Error("no anchor " + a);
      v = v.replace(a, b);
    }
    if (!f.includes("#include <opaque_fragment>")) throw new Error("no opaque_fragment");
    f = f.replace(
      "#include <opaque_fragment>",
      "#include <opaque_fragment>\ngl_FragColor.rgb=comp(gl_FragColor.rgb);",
    );
    // alpha channel = motion-blur weight (1 world, 0 the car itself)
    if (o.mask !== undefined) {
      f = f.replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>\ngl_FragColor.a = ${o.mask.toFixed(1)};`,
      );
    }
    sh.fragmentShader = f;
    sh.vertexShader = v;
    mat.userData.shader = sh;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// ---- headlamps -----------------------------------------------------------
/** Angular beam pattern of a modern matrix LED lamp (low + high), as a projective light map. */
export function beamTexture(high = 1, W = 512, HH = 256, tanV = Math.tan(28 * Math.PI / 180)) {
  const d = new Uint16Array(W * HH * 4),
    tanH = tanV * W / HH,
    D = 180 / Math.PI,
    h2 = THREE.DataUtils.toHalfFloat;
  const g = (x, s) => Math.exp(-(x * x) / (2 * s * s)),
    sm = (a, b, x) => {
      x = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return x * x * (3 - 2 * x);
    };
  for (let j = 0; j < HH; j++) {
    for (let i = 0; i < W; i++) {
      const X = ((i + .5) / W * 2 - 1) * tanH, Y = ((j + .5) / HH * 2 - 1) * tanV;
      const h = Math.atan(X) * D, v = Math.atan(Y / Math.hypot(1, X)) * D;
      const cut = -.6 + .0 * h + Math.min(3.2, Math.max(0, h * .27)) * sm(-.5, 1.5, h); // right-hand-traffic kink
      const under = 1 - sm(-.35, .25, v - cut);
      let c = under
        * (22 * g(h - 2.5, 7) * g(v + 1.6, 1.5) + 6.5 * g(h, 17) * g(v + 3.6, 3.0)
          + 1.5 * g(h, 27) * g(v + 7, 4) + .30 * g(h, 34) * g(v + 13, 6));
      c += .16 * g(h, 24) * g(v - 3, 7); // glare above the cutoff
      c += high
        * (62 * g(h, 5) * g(v - .7, 1.9) + 20 * g(h, 12) * g(v - .9, 3.4)
          + 3.6 * g(h, 22) * g(v - 2.5, 7.0));
      c *= sm(tanH, tanH * .5, Math.abs(X)) * sm(tanV, tanV * .55, Math.abs(Y));
      c *= 1 + .035 * Math.sin(h * 2.1 + Math.sin(v * 1.3)) + .025 * Math.sin(v * 3.1 + h * .7); // faint reflector structure
      const o = (j * W + i) * 4, warm = .5 + .5 * under;
      d[o] = h2(c * (.965 + .03 * warm));
      d[o + 1] = h2(c * .985);
      d[o + 2] = h2(c * (1.045 - .035 * warm));
      d[o + 3] = h2(1);
    }
  }
  const t = new THREE.DataTexture(d, W, HH, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
/** GLSL for anything that needs the beam outside the standard material path (fog, snow). */
export const HEAD = /* glsl */ `
uniform mat4 uHeadM; uniform sampler2D uHeadMap; uniform vec3 uHeadPos; uniform vec3 uHeadCol;
vec3 headBeam(vec3 p){
  vec4 c=uHeadM*vec4(p,1.); if(c.w<=0.) return vec3(0); vec3 q=c.xyz/c.w;
  if(q.x<0.||q.x>1.||q.y<0.||q.y>1.||q.z>1.) return vec3(0);
  vec3 d=p-uHeadPos; return textureLod(uHeadMap,q.xy,0.).rgb*uHeadCol/max(dot(d,d),1.);
}`;

// ---- small helpers ---------------------------------------------------------
const quadG = new THREE.BufferGeometry();
quadG.setAttribute(
  "position",
  new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
);
const quadCam = new THREE.Camera(), quadScene = new THREE.Scene(), quad = new THREE.Mesh(quadG);
quad.frustumCulled = false;
quadScene.add(quad);
export class Pass {
  constructor(frag, uniforms = {}, o = {}) {
    this.m = new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      glslVersion: THREE.GLSL3,
      vertexShader:
        "out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader:
        "precision highp float; precision highp sampler2DShadow; in vec2 vUv; out vec4 o;\n" + frag,
      ...o,
    });
    this.u = uniforms;
  }
  render(r, target) {
    quad.material = this.m;
    r.setRenderTarget(target || null);
    r.render(quadScene, quadCam);
  }
}
export const rt = (w, h, o = {}) =>
  new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    ...o,
  });
const texL = new THREE.TextureLoader();
export function tex(url, o = {}) {
  return new Promise((ok, no) =>
    texL.load(
      url,
      t => {
        t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        t.anisotropy = o.aniso ?? 3;
        if (o.srgb) t.colorSpace = THREE.SRGBColorSpace;
        if (o.flipY === false) t.flipY = false;
        ok(t);
      },
      undefined,
      () => no(new Error("texture " + url)),
    )
  );
}
