// Body colours. Each is a full physical finish: base colour, how metallic the base coat is, its gloss, metal flake, and how deep the tinted lacquer over it is.
import * as THREE from 'three';
import { patch } from './gfx.js';

export const PAINTS = { // ui: the colour as the display shows it
  white: { name: 'White', ui: '#eceff1', hex: 0xe9ecee, metal: 0, rough: .42, coat: .035, flake: 0, depth: 0 },
  silver: { name: 'Silver', ui: '#9da2a6', hex: 0xa6abaf, metal: .85, rough: .35, coat: .035, flake: .55, depth: 0 },
  black: { name: 'Black', ui: '#15171a', hex: 0x0a0b0d, metal: 0, rough: .30, coat: .025, flake: 0, depth: 0 },
  blue: { name: 'Deep blue', ui: '#1b3c6b', hex: 0x1c4673, metal: .60, rough: .33, coat: .03, flake: .75, depth: .45 },
  red: { name: 'Ultra red', ui: '#a8131f', hex: 0xb9101f, metal: .55, rough: .33, coat: .025, flake: .65, depth: 1 },
};

/** One material for the whole body. A change of colour only moves its uniforms, so nothing is recompiled while driving. */
export class Paint {
  constructor() {
    this.id = 'white'; this.t = 1; this.uFin = { value: new THREE.Vector2() };
    this.mat = patch(new THREE.MeshPhysicalMaterial({ clearcoat: 1 }), { mask: 0, body: true, uniforms: { uFin: this.uFin }, fragHead: 'uniform vec2 uFin;', frag: {
      // light crosses a tinted lacquer twice, and further at a slant: the colour deepens towards the edges
      '#include <color_fragment>': 'if(uFin.y>0.){ float nv=abs(dot(normalize(vNormal),normalize(vViewPosition))); diffuseColor.rgb=pow(diffuseColor.rgb,vec3(1.+uFin.y*1.9*(1./sqrt(1.-(1.-nv*nv)/2.25)-1.))); }',
      // aluminium flakes tilt the base coat only, under a smooth lacquer; they melt together beyond a few metres
      '#include <normal_fragment_maps>': `if(uFin.x>0.){ vec3 cn=abs(mat3(uCarInv)*inverseTransformDirection(normal,viewMatrix)); vec2 fp=(cn.y>.6?vL.xz:cn.x>.6?vL.zy:vL.xy)*1150.; float fw=max(fwidth(fp.x),fwidth(fp.y)), ff=uFin.x*(1.-smoothstep(.5,2.4,fw)); if(ff>.003){ vec2 r=h22(floor(fp)+31.)*2.-1.; normal=normalize(normal+(viewMatrix*vec4(r.x,r.y,r.x*r.y,0.)).xyz*.17*ff); } }` } });
    this.a = this.values('white'); this.b = this.a; this.apply(1);
  }
  values(id) { const p = PAINTS[id]; return { c: new THREE.Color(p.hex), n: [p.metal, p.rough, p.coat, p.flake, p.depth] }; }
  set(id, now) { if (!PAINTS[id]) id = 'white'; if (id === this.id && !now) return; const m = this.mat; this.a = { c: m.color.clone(), n: [m.metalness, m.roughness, m.clearcoatRoughness, this.uFin.value.x, this.uFin.value.y] }; this.b = this.values(id); this.id = id; this.t = now ? 1 : 0; this.apply(now ? 1 : 0); }
  update(dt) { if (this.t >= 1) return; this.t = Math.min(1, this.t + dt / .8); this.apply(this.t * this.t * (3 - 2 * this.t)); }
  apply(k) { const m = this.mat, n = this.a.n.map((v, i) => v + (this.b.n[i] - v) * k); m.color.lerpColors(this.a.c, this.b.c, k); [m.metalness, m.roughness, m.clearcoatRoughness] = n; this.uFin.value.set(n[3], n[4]); }
}

/** The display's pictures show a white car; this repaints the body and leaves glass, lamps and number plate alone. */
export function repaint(img, id, plate) {
  const w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); if (id === 'white') return c;
  const im = x.getImageData(0, 0, w, h), d = im.data, n = w * h, lum = new Float32Array(n), m = new Float32Array(n), col = [1, 3, 5].map(i => parseInt(PAINTS[id].ui.slice(i, i + 2), 16)), st = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
  for (let i = 0; i < n; i++) { const o = i * 4, hi = Math.max(d[o], d[o + 1], d[o + 2]), lo = Math.min(d[o], d[o + 1], d[o + 2]), u = i % w / w, v = i / n; lum[i] = (d[o] + d[o + 1] + d[o + 2]) / 3; m[i] = plate && u > .355 && u < .645 && v > .728 && v < .792 ? 0 : st(145, 156, lum[i]) * (1 - st(26, 60, hi - lo)); }
  for (let i = 0; i < n; i++) { const o = i * 4; let k = m[i]; if (k < 1 && lum[i] > 40) for (const q of [-1, 1, -w, w]) k = Math.max(k, (m[i + q] || 0) * Math.min(1, lum[i] / 170) * (Math.abs(d[o] - d[o + 2]) < 40 ? 1 : 0)); if (!k) continue; const s = lum[i] / 245, f = .24 + .66 * Math.pow(s, 1.7), g = 16 * st(.84, 1.02, s); for (let q = 0; q < 3; q++) d[o + q] += (col[q] * f + g - d[o + q]) * k; }
  x.putImageData(im, 0, 0); return c;
}
