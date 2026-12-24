// The centre display: live speed, a driving view with the real car, and a map drawn from the land itself: water, open fell, roads, houses, places to stop. Dark at night, light in the blue hour.
import * as THREE from 'three';
import { repaint } from './paint.js';
import { road, LAKES, HOUSES, PADS, STOPS, SPOT, BRIDGES, HALF, atI, iu, lakeE, terrainH, mireK, smooth, TREELINE } from './world.js';
const W = 1360, H = 1040, F = 'Familjen, system-ui, sans-serif', X0 = 500, BAR = 100;
const DARK = { bg: '#0d1012', road0: '#0d1012', road1: '#20272b', land: '#15191c', water: '#17303f', wtext: '#6f9cb8', case: '#0b0e10', road: '#5b666d', minor: '#262d31', text: '#f4f6f7', dim: '#8c989f', off: '#475157', card: '#1b2124', bar: '#070809', lane: '#7d888e', route: '#3f83e8', house: '#c9a06a', halo: '#3f83e830', fell: '#2b3034', mire: '#1d2320' };
const LIGHT = { bg: '#f3f4f5', road0: '#f3f4f5', road1: '#d5dadd', land: '#e9ecec', water: '#b9d3e2', wtext: '#4d7f9e', case: '#c3cacf', road: '#ffffff', minor: '#dadfe1', text: '#14181a', dim: '#4c565c', off: '#a3acb1', card: '#ffffff', bar: '#101315', lane: '#9aa4aa', route: '#2f6fd6', house: '#a87b3f', halo: '#2f6fd626', fell: '#ffffff', mire: '#dbe2d6' };
const pic = n => { const i = new Image(); i.src = `assets/car/ui_${n}.webp`; return i; };
/** small white symbols for stops, centred on 0,0 in about 30 px */
function glyph(x, k, col) {
  x.fillStyle = x.strokeStyle = col; x.lineWidth = 3; x.lineCap = x.lineJoin = 'round'; x.beginPath();
  if (k === 'charge') { x.moveTo(3, -15); x.lineTo(-9, 3); x.lineTo(-1, 3); x.lineTo(-3, 15); x.lineTo(9, -4); x.lineTo(1, -4); x.closePath(); x.fill(); }
  else if (k === 'cup') { x.moveTo(-11, -6); x.lineTo(7, -6); x.lineTo(5, 9); x.lineTo(-9, 9); x.closePath(); x.fill(); x.beginPath(); x.arc(8, 0, 5, -1.4, 1.5); x.stroke(); }
  else if (k === 'igloo') { x.arc(0, 7, 14, Math.PI, 0); x.closePath(); x.moveTo(-8, -4); x.lineTo(0, 7); x.lineTo(8, -4); x.moveTo(0, -7); x.lineTo(0, 7); x.stroke(); }
  else if (k === 'bridge') { x.moveTo(-14, 6); x.lineTo(14, 6); x.moveTo(-14, 5); x.lineTo(-5, -10); x.lineTo(-5, 11); x.moveTo(-5, -10); x.lineTo(5, 5); x.moveTo(14, 5); x.lineTo(6, -10); x.lineTo(6, 11); x.stroke(); }
  else if (k === 'view') { x.moveTo(-14, 9); x.lineTo(-4, -8); x.lineTo(2, 1); x.lineTo(6, -4); x.lineTo(14, 9); x.closePath(); x.fill(); }
  else { x.moveTo(-12, 0); x.lineTo(0, -12); x.lineTo(12, 0); x.lineTo(8, 0); x.lineTo(8, 11); x.lineTo(-8, 11); x.lineTo(-8, 0); x.closePath(); x.fill(); }
}
// one pass over the land, coloured for each theme
const MAPN = 1024, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function landMaps() {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = MAPN; return c; }, out = [DARK, LIGHT].map(t => { const c = mk(), x = c.getContext('2d'); return { c, x, im: x.createImageData(MAPN, MAPN), k: [t.land, t.water, t.fell, t.mire].map(rgb) }; }), S = 2 * HALF / MAPN;
  for (let j = 0; j < MAPN; j++) for (let i = 0; i < MAPN; i++) { const x = (i + .5) * S - HALF, z = (j + .5) * S - HALF, e = lakeE(x, z)[0], w = 1 - smooth(.94, 1.06, e), o = (j * MAPN + i) * 4, f = w < 1 ? smooth(TREELINE - 22, TREELINE + 10, terrainH(x, z)) : 0, m = mireK(x, z); for (const { im, k } of out) { for (let q = 0; q < 3; q++) { let v = k[0][q]; v += (k[2][q] - v) * f; v += (k[3][q] - v) * m; v += (k[1][q] - v) * w; im.data[o + q] = v; } im.data[o + 3] = 255; } }
  return out.map(({ c, x, im }) => { x.putImageData(im, 0, 0); return c; });
}
const LANES = PADS.filter(p => p.id === 'lane').map(p => { const i = Math.round((p.a + p.b) / 2), a = atI(i, 0), b = atI(i, p.side * p.d1); return [a, b, { x: b.x + (b.x - a.x) * 3 + 260 * a.tx, z: b.z + (b.z - a.z) * 3 + 260 * a.tz }]; });
const POI = [['charge', atI(SPOT.cafe - 25, 44)], ['cup', atI(SPOT.cafe + 24, 74)], ['view', atI(SPOT.view, -34)], ['igloo', atI(SPOT.lodge + 120, -90)]];
export class Display {
  constructor() { this.c = document.createElement('canvas'); this.c.width = W; this.c.height = H; this.x = this.c.getContext('2d'); this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 16; this.t = -1; this.rear = pic('rear'); this.front = pic('front'); this.top = pic('top'); this.maps = landMaps(); this.own = {}; this.ready = Promise.all([this.rear, this.front, this.top].map(i => i.decode())); }
  /** own car in its present colour; each colour is worked out once */
  car() { const id = this.paint || 'white'; return this.own[id] ||= { rear: repaint(this.rear, id, true), top: repaint(this.top, id) }; }
  draw(s, time, force) {
    if (!force && time - this.t < .066 && time >= this.t) return; this.t = time; const own = this.car(), x = this.x, C = s.day > .5 ? LIGHT : DARK, mapW = W - X0, mapH = H - BAR;
    const text = (t, a, b, size, col = C.text, al = 'left', w = 500) => { x.font = `${w} ${size}px ${F}`; x.fillStyle = col; x.textAlign = al; x.fillText(t, a, b); }, card = (a, b, w, h) => { x.save(); x.shadowColor = '#0006'; x.shadowBlur = 22; x.shadowOffsetY = 5; x.fillStyle = C.card; x.beginPath(); x.roundRect(a, b, w, h, 16); x.fill(); x.restore(); };
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
    // --- map, heading up
    x.save(); x.beginPath(); x.rect(X0, 0, mapW, mapH); x.clip(); x.fillStyle = C.land; x.fillRect(X0, 0, mapW, mapH);
    const cx = X0 + mapW * .5, cy = 640, k = .62, c = Math.cos(s.h), n = Math.sin(s.h), P = (a, b) => { const dx = a - s.x, dz = b - s.z; return [cx + (dx * c - dz * n) * k, cy + (dx * n + dz * c) * k]; };
    x.save(); x.transform(c * k, n * k, -n * k, c * k, cx, cy); x.imageSmoothingQuality = 'high'; x.drawImage(this.maps[C === LIGHT ? 1 : 0], -HALF - s.x, -HALF - s.z, 2 * HALF, 2 * HALF); x.restore();
    x.lineCap = x.lineJoin = 'round'; x.strokeStyle = C.minor; x.lineWidth = 6; for (const [a, b, e] of LANES) { x.beginPath(); x.moveTo(...P(a.x, a.z)); x.quadraticCurveTo(...P(b.x, b.z), ...P(e.x, e.z)); x.stroke(); }
    const line = (w, col, a = 0, b = road.N, st = 12) => { x.beginPath(); const g = b < a ? -1 : 1; for (let i = a; (b - i) * g >= 0; i += st * g) { const j = road.w(i), q = P(road.x[j], road.z[j]); i === a ? x.moveTo(...q) : x.lineTo(...q); } x.strokeStyle = col; x.lineWidth = w; x.stroke(); };
    { const near = Math.round(1100 / road.ds); line(20, C.case, s.i - near, s.i + near); line(13, C.road, s.i - near, s.i + near); } if (s.auto) line(13, C.route, s.i, s.i + (s.dir || 1) * 1100, 8);
    x.fillStyle = C.house; for (const p of HOUSES) { if (Math.abs(p.x - s.x) + Math.abs(p.z - s.z) > 1900) continue; const [a, b] = P(p.x, p.z); if (a < X0 || b < -9 || b > H) continue; x.beginPath(); x.moveTo(a - 9, b - 1); x.lineTo(a, b - 10); x.lineTo(a + 9, b - 1); x.lineTo(a + 6, b - 1); x.lineTo(a + 6, b + 8); x.lineTo(a - 6, b + 8); x.lineTo(a - 6, b - 1); x.fill(); }
    for (const l of LAKES) { const q = P(l.x, l.z); text(l.name, q[0], q[1], 28, C.wtext, 'center'); }
    for (const [i, t, k] of STOPS) if (k === 'village') { const q = atI(i, 95), v = P(q.x, q.z); text(t, v[0], v[1], 28, C.dim, 'center'); }
    for (const [k, p] of POI) { const [a, b] = P(p.x, p.z); if (a < X0 - 30 || a > W + 30 || b < -30 || b > mapH + 30) continue; x.fillStyle = { charge: '#c8343a', cup: '#8a6a45', view: '#5b6f7c', igloo: '#4a78b8' }[k]; x.beginPath(); x.arc(a, b, 24, 0, 7); x.fill(); x.save(); x.translate(a, b); glyph(x, k, '#fff'); x.restore(); }
    // the car itself, seen from above
    x.fillStyle = C.halo; x.beginPath(); x.arc(cx, cy, 92, 0, 7); x.fill(); x.save(); x.shadowColor = '#000a'; x.shadowBlur = 16; x.shadowOffsetY = 4; x.drawImage(own.top, cx - 33, cy - 74, 66, 148); x.restore();
    if (s.stop) { card(X0 + 26, 26, 398, 112); x.save(); x.translate(X0 + 78, 82); x.fillStyle = C.route; x.beginPath(); x.arc(0, 0, 32, 0, 7); x.fill(); x.scale(1.25, 1.25); glyph(x, s.stop.kind, '#fff'); x.restore(); text(s.stop.name, X0 + 128, 76, 35); text(`${s.stop.km < 1 ? Math.max(50, Math.round(s.stop.km * 20) * 50) + ' m' : s.stop.km.toFixed(1) + ' km'} · ${s.region.road}`, X0 + 128, 113, 26, C.dim, 'left', 400); }
    const mins = 12 + Math.floor(time / 60), clock = s.day > .5 ? `${11 + Math.floor((mins + 28) / 60)}:${String((mins + 28) % 60).padStart(2, '0')}` : `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`; text(`${s.day > .5 ? '−19' : '−24'}°C   ${clock}`, W - 30, 58, 30, C.text, 'right'); x.restore();
    // --- status and speed
    'PRND'.split('').forEach((g, i) => text(g, 34 + i * 34, 56, 31, g === s.gear ? C.text : C.off, 'center'));
    const bat = Math.min(1, (s.km || 412) / 470); text(`${Math.round(s.km || 412)} km`, X0 - 92, 55, 27, C.dim, 'right', 400); x.strokeStyle = C.dim; x.lineWidth = 3; x.beginPath(); x.roundRect(X0 - 80, 33, 48, 24, 6); x.stroke(); x.fillStyle = s.day > .5 ? '#2f9d57' : '#57b87a'; x.beginPath(); x.roundRect(X0 - 76, 37, 40 * bat, 16, 3); x.fill(); x.fillStyle = C.dim; x.fillRect(X0 - 30, 40, 4, 10);
    text(s.kmh, X0 / 2, 208, 156, C.text, 'center'); text(s.charging ? 'Charging · 96 kW' : 'km/h', X0 / 2, 248, 28, s.charging ? (C === LIGHT ? '#2f9d57' : '#57b87a') : C.dim, 'center', s.charging ? 500 : 400);
    x.fillStyle = '#d02a2e'; x.beginPath(); x.arc(X0 - 78, 158, 41, 0, 7); x.fill(); x.fillStyle = '#f7cf3a'; x.beginPath(); x.arc(X0 - 78, 158, 31, 0, 7); x.fill(); text(s.lim || 80, X0 - 78, 170, 35, '#111', 'center');
    { const a = 78, b = 158, on = s.auto || s.hands; x.fillStyle = on ? C.route : C.card; x.beginPath(); x.arc(a, b, 36, 0, 7); x.fill(); x.strokeStyle = on ? '#fff' : C.dim; x.lineWidth = 5; x.save(); x.translate(a, b); x.rotate(-s.wheel * .5); x.beginPath(); x.arc(0, 0, 20, 0, 7); x.moveTo(-19, 1); x.quadraticCurveTo(0, -7, 19, 1); x.moveTo(0, 2); x.lineTo(0, 19); x.stroke(); x.restore(); }
    // --- driving view
    const top = 274, bot = H - BAR - 118; x.save(); x.beginPath(); x.rect(0, top, X0, bot - top); x.clip(); const g = x.createLinearGradient(0, top, 0, bot); g.addColorStop(0, C.road0); g.addColorStop(.45, C.road1); g.addColorStop(1, C.road1); const pr = (d, z) => { const f = 1 / (z * .075 + .74); return [X0 / 2 + (d + s.k * z * z * .5) * 78 * f, top + 6 + 345 * f]; };
    x.fillStyle = g; x.beginPath(); for (let z = -3; z < 90; z += 3) { const q = pr(-5.4 - s.off, z); z === -3 ? x.moveTo(...q) : x.lineTo(...q); } for (let z = 87; z >= -3; z -= 3) x.lineTo(...pr(1.75 - s.off, z)); x.fill();
    for (const [d, w, dash] of [[-5.4, 5, 0], [-1.8, 5, 1], [1.75, 6, 0]]) { x.strokeStyle = s.auto && d > -5 ? C.route : C.lane; x.lineWidth = w; x.setLineDash(dash ? [20, 18] : []); x.lineDashOffset = -(time * s.kmh * 4) % 38; x.beginPath(); for (let z = -3; z < 80; z += 2) { const q = pr(d - s.off, z); z === -3 ? x.moveTo(...q) : x.lineTo(...q); } x.stroke(); } x.setLineDash([]);
    const veh = (im, d, z, a) => { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height; if (z < -5 || z > 95 || !iw) return; const [u, v] = pr(d - s.off, z), f = 1 / (Math.max(z, -4) * .075 + .74), w = 2.12 * 78 * f, h = w * ih / iw; x.globalAlpha = .45; x.fillStyle = '#000'; x.beginPath(); x.ellipse(u, v - h * .03, w * .47, h * .07, 0, 0, 7); x.fill(); x.globalAlpha = a; x.drawImage(im, u - w / 2, v - h, w, h); x.globalAlpha = 1; };
    for (const t of [...s.cars].sort((a, b) => b.z - a.z)) veh(t.d > 0 ? this.rear : this.front, t.d, t.z, .72); veh(own.rear, s.off, 0, 1); x.restore();
    // --- media
    { const y = H - BAR - 112; card(22, y, X0 - 44, 96); x.save(); x.beginPath(); x.roundRect(34, y + 12, 72, 72, 8); x.clip(); const a = x.createLinearGradient(0, y + 12, 0, y + 84); a.addColorStop(0, '#0a1726'); a.addColorStop(.6, '#1d5a52'); a.addColorStop(1, '#0b1013'); x.fillStyle = a; x.fillRect(34, y + 12, 72, 72); x.strokeStyle = '#8fd6b0'; x.lineWidth = 7; x.globalAlpha = .8; x.beginPath(); x.moveTo(30, y + 56); x.bezierCurveTo(56, y + 20, 76, y + 66, 112, y + 30); x.stroke(); x.restore();
      text('Revontulet', 124, y + 46, 29); text(s.sound ? 'Night drive' : 'Muted, press M', 124, y + 77, 24, C.dim, 'left', 400); if (s.sound) { x.fillStyle = C.route; for (let i = 0; i < 4; i++) { const h = 8 + 20 * Math.abs(Math.sin(time * (2.1 + i * .7) + i)); x.fillRect(X0 - 78 + i * 11, y + 62 - h, 6, h); } } }
    // --- bottom bar: icons, temperatures
    const y = H - BAR / 2, on = '#f4f6f7', dim = '#7d888f'; x.fillStyle = C.bar; x.fillRect(0, H - BAR, W, BAR); const icon = (a, col, f) => { x.save(); x.translate(a, y); x.strokeStyle = x.fillStyle = col; x.lineWidth = 4.5; x.lineCap = x.lineJoin = 'round'; x.beginPath(); f(); x.stroke(); x.restore(); };
    icon(70, on, () => { x.moveTo(-30, 12); x.lineTo(-30, 1); x.quadraticCurveTo(-24, -4, -16, -5); x.quadraticCurveTo(-4, -17, 10, -16); x.quadraticCurveTo(20, -14, 24, -4); x.quadraticCurveTo(31, -3, 31, 4); x.lineTo(31, 12); x.closePath(); });
    text('21.0°', 236, y + 16, 46, on, 'center'); text('21.0°', W - 236, y + 16, 46, on, 'center');
    icon(400, s.high ? '#5b9bf0' : '#57b87a', () => { x.moveTo(2, -17); x.quadraticCurveTo(26, -14, 26, 0); x.quadraticCurveTo(26, 14, 2, 17); x.closePath(); for (const q of [-11, 0, 11]) { x.moveTo(-9, q); x.lineTo(-27, q + (s.high ? 0 : 7)); } });
    icon(530, s.wipers === 'off' ? dim : on, () => { x.moveTo(-28, -8); x.quadraticCurveTo(0, -24, 28, -8); x.lineTo(19, 14); x.quadraticCurveTo(0, 4, -19, 14); x.closePath(); x.moveTo(0, 18); x.lineTo(14, -10); }); if (s.wipers === 'auto') text('A', 574, y + 9, 24, on);
    icon(680, on, () => { for (let i = 0; i < 3; i++) { const q = i * 2.094 + time * 1.2; x.moveTo(0, 0); x.quadraticCurveTo(15 * Math.cos(q + .9), 15 * Math.sin(q + .9), 22 * Math.cos(q), 22 * Math.sin(q)); } x.moveTo(4, 0); x.arc(0, 0, 4, 0, 7); }); text('2', 716, y + 9, 24, on);
    icon(830, '#e08a4c', () => { x.moveTo(-14, -20); x.lineTo(-8, 8); x.lineTo(16, 10); x.moveTo(-8, 8); x.lineTo(-14, 20); for (const q of [4, 14]) { x.moveTo(q, -18); x.quadraticCurveTo(q + 6, -12, q, -6); x.quadraticCurveTo(q - 5, -1, q, 3); } });
    icon(960, s.sound ? on : dim, () => { x.moveTo(-20, -7); x.lineTo(-10, -7); x.lineTo(2, -17); x.lineTo(2, 17); x.lineTo(-10, 7); x.lineTo(-20, 7); x.closePath(); if (s.sound) { x.moveTo(12, -8); x.quadraticCurveTo(18, 0, 12, 8); x.moveTo(20, -14); x.quadraticCurveTo(30, 0, 20, 14); } else { x.moveTo(12, -8); x.lineTo(26, 8); x.moveTo(26, -8); x.lineTo(12, 8); } });
    this.tex.needsUpdate = true;
  }
}
