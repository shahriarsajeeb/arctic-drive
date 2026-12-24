// The reindeer and what they are up to: digging for lichen, wandering, resting, watching the car, crossing the road in file.
// One herd is alive at a time, at the next of its places along the road.
import * as THREE from 'three';
import { U, HEAD, HASH, DOME, COMP } from './gfx.js';
import { Deer, loadDeer, wrapA } from './deer.js';
import { road, nearRoad, corridorH, terrainH, atI, iu, rng, mix, clamp, smooth, openAt, bankHeight, CUT } from './world.js';

const TAU = Math.PI * 2, N = road.N, ahead = (a, b, dir) => ((a - b) * dir % N + N * 1.5) % N - N / 2;
/** where they are met: [control point, side of the road, distance of the nearest, spread, how many, how many cross] */
const SPOTS = [[2.75, 1, 7.5, 9, 9, 0], [9.2, -1, 7.4, 10, 11, 5], [12.5, -1, 7.2, 13, 14, 0], [13.35, 1, 8, 12, 13, 6], [15.4, 1, 10, 18, 9, 0], [21.6, 1, 7.4, 10, 10, 4], [24.35, 1, 7.2, 15, 14, 7], [26.9, -1, 8, 16, 12, 0], [32.7, 1, 7.4, 8, 7, 3]];
const g0 = { y: 0, sink: 0 };
/** the snow under a hoof, and how far it gives way */
function ground(x, z) {
  const n = nearRoad(x, z), i = n.i, f = n.f, d = n.d, a = Math.abs(d); g0.y = a >= CUT ? terrainH(x, z) : mix(corridorH(i, d, x, z), corridorH(road.w(i + 1), d, x, z), f);
  g0.sink = .012 + .035 * smooth(4.1, 4.9, a) + .085 * smooth(6, 9, a) * (1 - openAt(i, Math.sign(d))); if (a > 4.3 && a < 8.5) g0.sink += clamp((bankHeight(i, d < 0 ? -1 : 1) - .35) * .55, 0, .48) * smooth(4.3, 5.2, a) * (1 - smooth(6.2, 8.5, a)) * (1 - openAt(i, Math.sign(d)));   // the ploughed edge gives way under them
  return g0;
}
const COATS = [ // antlers (0 none), size, back light or dark, how white
  [2, .97, .34, .30], [1, 1.02, .16, .22], [2, .94, .62, .42], [0, .70, .45, .30], [3, 1.09, .22, .34], [1, .98, .48, .58], [4, .95, .10, .12], [0, .72, .22, .20], [2, 1.0, .80, .97], [1, .93, .30, .36], [2, 1.03, .05, .08], [0, .69, .60, .45], [4, .96, .55, .30], [1, 1.0, .26, .48]];

export class Herd {
  constructor() { this.group = new THREE.Group(); this.at = 1e9; this.near = 99; this.list = []; this.spot = -1; this.time = 0; this.puffs = []; this.clicks = 0; }
  async load(forest, solids = []) {
    this.forest = forest; const kit = await loadDeer(), R = rng(9); this.all = COATS.map(([antler, scale, tone, white], k) => { const d = new Deer(kit, { antler, scale: scale * (.98 + R() * .04), tone, white, seed: R() }); d.k = k; d.calf = scale < .8; d.g.visible = false; d.onstep = (a, f, i) => this.step(a, f, i); this.group.add(d.g); return d; });
    this.spots = SPOTS.map(([u, s, d, w, n, cross]) => ({ i: iu(u), s, d, w, n, cross })); this.decals(); this.breath(); return this;
  }
  mirror(on) { for (const a of this.list) a.pelt.visible = !on && a.mats[1].emissive.r > .02; this.vapour.visible = !on; }

  /** drawn once behind the loading screen, so that meeting the first herd costs nothing extra */
  warm(st) {
    if (!st) { this.warming = false; for (const a of this.all) { a.g.visible = false; a.body.frustumCulled = a.pelt.frustumCulled = true; } this.spot = -1; return; }
    this.warming = true; const s = -Math.sin(st.h), c = -Math.cos(st.h); this.all.forEach((a, k) => { const f = 12 + k * 3; a.put(st.x + s * f, st.z + c * f, k, ground, 0); a.g.visible = true; a.detail(k < 4 ? 5 : k < 8 ? 30 : 90); a.body.frustumCulled = a.pelt.frustumCulled = false; });
    const M = new THREE.Matrix4().makeTranslation(st.x + s * 8, st.y, st.z + c * 8); for (const m of [this.blobs, this.tracks, this.pitsM]) { m.visible = true; m.count = 1; m.setMatrixAt(0, M); m.instanceMatrix.needsUpdate = true; } this.vapour.visible = true; this.vapour.geometry.instanceCount = 1;
  }
  // ---- a new place ----
  settle(k) {
    this.spot = k; const S = this.spots[k], R = rng(k * 31 + 7 + (this.visits = (this.visits || 0) + 1) * 977), W = (i, d) => atI(Math.round(i), d); this.list = this.all.slice(0, S.n); this.all.forEach((a, q) => { a.g.visible = false; }); this.S = S; this.trees = []; this.file = null; this.crossed = !S.cross; this.calm = 1;
    const c = W(S.i, S.s * 14); for (const cell of this.forest.cells.values()) if (Math.abs(cell.cx - c.x) < 120 && Math.abs(cell.cz - c.z) < 120) for (let t = 0; t < cell.n; t++) { const x = cell.A[t * 4], z = cell.A[t * 4 + 2]; if ((x - c.x) ** 2 + (z - c.z) ** 2 < 70 ** 2) this.trees.push([x, z, (cell.B[t * 4 + 1] === 5 ? 1.15 : .55) * cell.A[t * 4 + 3] + .35]); } for (const [x, , z, s] of this.forest.tykky) if ((x - c.x) ** 2 + (z - c.z) ** 2 < 70 ** 2) this.trees.push([x, z, 1.5 * s + .4]);
    this.marks = 0; this.pits = 0; const free = (x, z, r) => this.trees.every(t => (t[0] - x) ** 2 + (t[1] - z) ** 2 > (t[2] + r) ** 2) && this.list.every(a => !a.set || (a.x - x) ** 2 + (a.z - z) ** 2 > (a.calf ? 1.5 : 2.3) ** 2);
    for (const a of this.list) a.set = false;
    this.list.forEach((a, n) => { // small groups, calves beside a cow
      const before = a.calf && this.list[n - 1], mum = before && before.set ? before : null; let p = null, i, d, room = false; for (let q = 0; q < 240; q++) { const more = 1 + q / 60; if (mum) { i = mum.i + (R() - .5) * 5 * more; d = mum.d + (R() - .5) * 5 * more; } else { i = S.i + (R() + R() + R() - 1.5) * 30 * more; d = S.s * (S.d + (n === 0 ? 0 : R() ** 1.3 * S.w)); } if (Math.abs(d) < 7) continue; p = W(i, d); if (free(p.x, p.z, .5)) { room = true; break; } }
      if (!room) return;   // too crowded here: one fewer
      const far = Math.abs(d) > 9.5, lie = !a.calf && n !== 0 && far && R() < (S.cross ? .12 : .30) ? 1 : 0; a.i = i; a.d = d; a.put(p.x, p.z, R() * TAU, ground, lie); a.set = true; a.mode = lie ? 'rest' : R() < .72 ? 'graze' : 'look'; a.clock = 2 + R() * 9; a.bite = R() * 6; a.goal = null; a.side = S.s; a.nerve = R(); a.puff = R() * 4; a.seen = 0; a.hold = 0; if (a.mode === 'graze') { a.neckT = a.neck = 1; a.solve(); }
      // what they have been doing here all evening
      for (let q = 0; q < 2; q++) this.pit(a.x + (R() - .5) * 6, a.z + (R() - .5) * 6, .32 + R() * .36, R); if (lie) this.pit(a.x, a.z, .85, R, .5); else if (a.mode === 'graze') this.pit(a.x + Math.sin(a.h) * .95, a.z + Math.cos(a.h) * .95, .5, R);
      let x = a.x, z = a.z, h = a.h + Math.PI + (R() - .5); for (let q = 0; q < 26; q++) { h += (R() - .5) * .5; x += Math.sin(h) * .5; z += Math.cos(h) * .5; const s = q % 2 ? .1 : -.1, nr = nearRoad(x, z); if (Math.abs(nr.d) < 6.4) break; this.print(x + Math.cos(h) * s, z - Math.sin(h) * s, h, 1); }
    });
    this.list = this.list.filter(a => a.set); if (S.cross) { this.file = this.list.filter(a => a.mode !== 'rest').sort((a, b) => Math.abs(a.d) - Math.abs(b.d)).slice(0, S.cross); this.file.forEach((a, q) => { a.turn = q; }); }
    this.decalsDone();
  }

  // ---- minds ----
  wander(a, near, far) { // somewhere else to eat, not on top of anybody, not by the road
    const S = this.S; for (let q = 0; q < 14; q++) { const an = a.h + (Math.random() - .5) * (q < 7 ? 2 : 6), r = near + Math.random() * (far - near), x = a.x + Math.sin(an) * r, z = a.z + Math.cos(an) * r, n = nearRoad(x, z), d = n.d * a.side; if (d < 7.4 || d > S.d + S.w + 5 || Math.abs(ahead(n.i, S.i, 1)) > 42) continue; if (this.trees.some(t => (t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + .8) ** 2) || this.list.some(b => b !== a && ((b.goal ? b.goal[0] : b.x) - x) ** 2 + ((b.goal ? b.goal[1] : b.z) - z) ** 2 < 2.4 ** 2)) continue; return [x, z]; } return null;
  }
  think(a, dt, car) {
    const n = nearRoad(a.x, a.z); a.i = n.i; a.d = n.d; a.clock -= dt; a.vt = 0; a.earT = 0; const dx = car.x - a.x, dz = car.z - a.z, D = Math.hypot(dx, dz), toCar = Math.atan2(dx, dz), gone = car.rel - ahead(a.i, this.S.i, car.dir) > 6, quick = Math.abs(car.v);
    const face = (x, z) => { a.ht = Math.atan2(x - a.x, z - a.z); }, gaze = (h, lim = 1.75) => { a.yawT = clamp(wrapA(h - a.h), -lim, lim); }, go = (m, t) => { a.mode = m; a.clock = t; a.goal = m === 'walk' || m === 'trot' ? a.goal : null; };
    // one after another they notice the car; those beside the road make room
    if (a.mode !== 'cross' && a.mode !== 'trot') {
      if (!gone && D < 62 && quick > 1.5) { a.seen += dt * (.5 + 1.6 * a.nerve) * (D < 30 ? 2.2 : 1); if (a.seen > 1 && a.mode !== 'alert' && a.mode !== 'rest') go('alert', 4 + a.nerve * 4); } else a.seen = Math.max(0, a.seen - dt * .15);
      if (!gone && a.mode !== 'rest' && D < 9 + 9 * a.nerve && quick > 6 + 5 * (1 - a.nerve) && Math.abs(a.d) < 12) { const p = atI(a.i + Math.round((a.nerve - .5) * 14), a.side * (Math.abs(a.d) + 6 + a.nerve * 7)); a.goal = [p.x, p.z]; go('trot', 7); }
      if (a.mode === 'rest' && !gone && D < 15 && quick > 5 && a.nerve > .55) { a.lieT = 0; go('alert', 6); }
    }
    switch (a.mode) {
      case 'graze': { // eat, take a step or two, eat again; now and then clear the snow with a forefoot
        a.bite -= dt; a.neckT = 1; a.faceT = .05 + .10 * Math.sin(a.t * 1.3) * Math.sin(a.t * .37); a.yawT = .34 * Math.sin(a.t * .41 + a.o.seed * 9) + .10 * Math.sin(a.t * 1.9);
        if (a.bite < 0) { if (a.goal || Math.random() < .62) { if (!a.goal) a.goal = this.wander(a, 1.2, 4) || [a.x + Math.sin(a.h) * .6, a.z + Math.cos(a.h) * .6]; a.stroll = .9 + Math.random() * 1.6; a.bite = a.stroll + 3 + Math.random() * 7; } else { a.dig = a.digN = 2.2 + Math.random() * 2.4; a.bite = a.dig + 3 + Math.random() * 5; this.pit(a.x + Math.sin(a.h) * .85 * a.s, a.z + Math.cos(a.h) * .85 * a.s, .34 + Math.random() * .2); } }
        if ((a.stroll || 0) > 0 && a.goal) { a.stroll -= dt; a.neckT = .86; face(...a.goal); a.vt = .36; if ((a.goal[0] - a.x) ** 2 + (a.goal[1] - a.z) ** 2 < .5) a.goal = null; }
        if (a.clock < 0) { const q = Math.random(); if (q < .45) go('look', 2.5 + Math.random() * 4); else { a.goal = this.wander(a, 4, 11); go(a.goal ? 'walk' : 'look', 25); } if (Math.random() < .3) a.shake = .9; } break; }
      case 'look': a.neckT = -.35 - .4 * a.nerve; a.faceT = .06 * Math.sin(a.t * 5.5) * (a.nerve > .4 ? 1 : 0); a.yawT = .9 * Math.sin(a.t * .33 + a.o.seed * 20); a.earT = .25 * Math.sin(a.t * .8); if (a.clock < 0) go('graze', 10 + Math.random() * 22); break;
      case 'alert': a.neckT = -.75 - .25 * a.nerve; a.faceT = -.05; a.earT = -.6; gaze(toCar); if (Math.abs(wrapA(toCar - a.h)) > 2.0 && D < 40 && Math.abs(a.d) > 6.5) a.ht = toCar - Math.sign(wrapA(toCar - a.h)) * 1.0; if ((gone && a.clock < 2) || a.clock < 0) { a.seen = -2 - a.nerve * 3; go(Math.random() < .5 ? 'graze' : 'look', 4 + Math.random() * 8); } break;
      case 'rest': a.lieT = 1; a.neckT = -.12 + .10 * Math.sin(a.t * .21 + a.nerve * 9); a.faceT = .10 + .045 * Math.sin(a.t * 6.4) * smooth(-.2, .3, Math.sin(a.t * .5 + a.nerve * 5)); if (!gone && D < 60 && quick > 1.5) { gaze(toCar, 1.5); a.neckT = -.45; a.earT = -.5; } else a.yawT = .7 * Math.sin(a.t * .17 + a.o.seed * 11); break;
      case 'walk': case 'trot': { const run = a.mode === 'trot'; if (!a.goal) { go('look', 3); break; } face(...a.goal); const r = Math.hypot(a.goal[0] - a.x, a.goal[1] - a.z); a.vt = run ? Math.min(3.0, .8 + r * .7) : Math.min(1.02, .3 + r * .4); a.neckT = run ? -.42 : .10; a.faceT = 0; a.yawT = clamp(wrapA(a.ht - a.h) * .6, -.5, .5); if (r < .7 || a.clock < 0) { a.goal = null; run ? go('alert', 3 + Math.random() * 4) : go('graze', 12 + Math.random() * 25); } break; }
      case 'cross': { const w = a.way[0]; if (!w) { a.side = Math.sign(a.d); a.goal = this.wander(a, 2, 6); go(a.goal ? 'walk' : 'graze', 14); break; } const p = atI(Math.round(w[0]), w[1]), on = Math.abs(a.d) < 5.2, edge = Math.abs(a.d) < 7.6 && Math.abs(a.d) > 4.6 && Math.sign(a.d) === a.side; face(p.x, p.z);
        if (this.wait > 9 && !on && Math.sign(a.d) === a.side) { a.seen = 0; go('alert', 5 + a.nerve * 5); break; }   // somebody has been waiting long enough
        // wait at the edge while something fast is about to pass; once on the road, keep going
        if (edge && (this.rush(a) || Math.abs(ahead(a.i, car.i, 1)) < 6.5)) { a.vt = 0; a.neckT = -.8; a.earT = -.6; gaze(toCar); break; } if (a.hold > 0 && on && Math.abs(a.d) < 2.2) { a.hold -= dt; a.vt = 0; a.neckT = -.8; a.earT = -.6; gaze(toCar); break; }
        const hurry = on && !gone && D < 24 && quick > 2.5; a.vt = hurry ? 2.7 : 1.12 + .22 * a.nerve; a.neckT = hurry ? -.4 : -.02 - .3 * a.nerve; a.faceT = 0; if (on && D < 60) gaze(toCar, .8); else a.yawT = 0; if (Math.hypot(p.x - a.x, p.z - a.z) < 1.3) a.way.shift(); break; }
    }
    if (a.lieT && a.mode !== 'rest') a.lieT = 0; if (a.vt > 0) this.steer(a); if (a.mode !== 'cross' && a.vt > 0 && Math.abs(a.d) < 6.6) { const p = atI(a.i, a.side * 12); a.ht = Math.atan2(p.x - a.x, p.z - a.z); a.goal = a.goal && [p.x, p.z]; }   // the road is for crossing only
  }
  /** round trees and each other */
  steer(a) {
    const s = Math.sin(a.ht), c = Math.cos(a.ht); let push = 0, slow = 1; const dodge = (x, z, r, live) => { const dx = x - a.x, dz = z - a.z, f = dx * s + dz * c, l = dx * c - dz * s; if (f < -.4 || f > 2.6 || Math.abs(l) > r) return; push += (l > 0 ? -1 : 1) * (1 - Math.abs(l) / r) * (1.15 - f / 3); if (live && f > 0 && f < 1.5 && Math.abs(l) < .7) slow = Math.min(slow, Math.max(0, (f - .75) / .75)); };
    for (const t of this.trees) dodge(t[0], t[1], t[2] + .55); for (const b of this.list) if (b !== a) dodge(b.x, b.z, 1.05, true); const k = this.car, fx = -Math.sin(k.h), fz = -Math.cos(k.h); for (const o of [-1.6, 0, 1.6]) dodge(k.x + fx * o, k.z + fz * o, 1.9, true); a.ht += clamp(push, -1, 1) * .95; a.vt *= slow;
  }
  /** nobody stands in anybody else, in a tree or in the car: two circles each, shoulders and hips */
  apart(dt) {
    const L = this.list, move = (a, x, z) => { a.x += x; a.z += z; }, c = this.car, fx = -Math.sin(c.h), fz = -Math.cos(c.h), ends = a => { const s = Math.sin(a.h) * .46 * a.s, k = Math.cos(a.h) * .46 * a.s; return [[a.x + s, a.z + k], [a.x - s, a.z - k]]; }; const E = L.map(ends), k = Math.min(1, dt * 5);
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.lie[1] > .02) continue;
      for (let j = 0; j < L.length; j++) { if (i === j) continue; const b = L[j], share = b.lie[1] > .02 ? 1 : .5; if (Math.abs(a.x - b.x) > 2.4 || Math.abs(a.z - b.z) > 2.4) continue; for (const p of E[i]) for (const q of E[j]) { const dx = p[0] - q[0], dz = p[1] - q[1], d = Math.hypot(dx, dz) || .01, g = .39 * (a.s + b.s) - d; if (g > 0) move(a, dx / d * g * share * k, dz / d * g * share * k); } }
      if (Math.abs(a.x - c.x) < 5 && Math.abs(a.z - c.z) < 5) for (const p of E[i]) for (const o of [-1.7, -.6, .6, 1.7]) { const dx = p[0] - c.x - fx * o, dz = p[1] - c.z - fz * o, d = Math.hypot(dx, dz) || .01, g = 1.0 + .42 * a.s - d; if (g > 0) move(a, dx / d * g * Math.min(1, dt * 12), dz / d * g * Math.min(1, dt * 12)); }
      if (a.v > .1) for (const t of this.trees) { const dx = a.x - t[0], dz = a.z - t[1], d = Math.hypot(dx, dz) || .01, g = t[2] * .6 + .35 - d; if (g > 0) move(a, dx / d * g * k, dz / d * g * k); } }
  }
  /** is anything about to rush past where this animal wants to step out? */
  rush(a) { const c = this.car, r = ahead(a.i, c.i, c.dir); if (Math.abs(c.v) > 3 && r > -3 && r < c.v * c.v / 5 + 6) return true; for (const o of this.others) { const q = ahead(a.i, Math.round(o.s), o.way); if (o.v > 3 && q > -4 && q < o.v * o.v / 5 + 6) return true; } return false; }
  /** metres of clear road ahead of someone at road index i heading dir */
  block(i, dir, reach = 170) {
    if (Math.abs(ahead(this.S ? this.S.i : 0, i, dir)) > reach + 70) return 1e9; let g = 1e9; for (const a of this.list) { if (a.mode !== 'cross' && Math.abs(a.d) > 5) continue; const m = Math.abs(a.d); if (m > 7.8 || (m > 5 && (a.vt < .2 || Math.sign(a.d) !== a.side))) continue; const r = ahead(a.i, i, dir); if (r > .5 && r < g) g = r; } return g < reach ? g : 1e9;
  }

  update(dt, T, st, dir, cam, traffic) {
    if (!this.spots || this.warming) return; let best = 0, bd = 1e9; this.spots.forEach((q, k) => { const a = (ahead(q.i, st.i, dir) + 150 + N) % N - 150; if (a < bd) { bd = a; best = k; } }); this.at = bd; if (best !== this.spot) this.settle(best);
    const S = this.S, c = this.car = { x: st.x, z: st.z, h: st.h, v: st.v, i: st.i, dir, rel: ahead(st.i, S.i, dir) }; this.others = traffic ? traffic.cars.map(o => ({ s: o.s, v: o.v, way: o.dir * dir })) : []; this.clicks = 0;
    const live = Math.abs(ahead(S.i, st.i, dir)) < 330; this.near = 99; this.blobs.visible = this.tracks.visible = this.pitsM.visible = live; this.vapour.visible = live; for (const a of this.list) a.g.visible = live; if (!live) return;
    if (!this.crossed && this.file && -c.rel < 290 && -c.rel > 20) { // the leader has made up its mind; the others string along
      this.crossed = true; const to = -S.s; let x0 = S.i, low = 9; for (let q = -16; q <= 16; q++) { const h = bankHeight(road.w(S.i + q), 1) + bankHeight(road.w(S.i + q), -1) + Math.abs(q) * .01; if (h < low) { low = h; x0 = S.i + q; } } this.file.forEach((a, q) => { a.wait = q * 1.5 + Math.random() * .7; const j = () => (Math.random() - .5) * 1.3; a.way = [[x0 + j(), S.s * 6.6], [x0 + j() + 1, to * 5.8], [x0 + (q - this.file.length / 2) * 3.4 + j(), to * (9.5 + Math.random() * 6)]]; a.hold = q === 0 ? 2 : 0; });
    }
    if (this.file) for (const a of this.file) if (a.wait !== undefined && (a.wait -= dt) < 0) { a.wait = undefined; a.mode = 'cross'; a.lieT = 0; a.goal = null; a.clock = 99; }
    this.wait = Math.abs(st.v) < .6 && c.rel < 0 && c.rel > -45 ? (this.wait || 0) + dt : Math.max(0, (this.wait || 0) - dt * .3); if (dt > 0) this.apart(dt); let q = 0; const p = cam.position, w = new THREE.Vector3(); this.frame = (this.frame || 0) + 1; for (const a of this.list) {
      const D = Math.hypot(a.x - p.x, a.y + 1 - p.y, a.z - p.z); a.late = (a.late || 0) + dt; this.near = Math.min(this.near, ahead(a.i, st.i, dir) > -6 && ahead(a.i, st.i, dir) < 130 ? Math.abs(a.d) : 99);
      if (dt > 0 && (D < 90 || (this.frame + a.k) % 3 === 0)) { const h = Math.min(a.late, .1); a.late = 0; this.think(a, h, c); a.move(h, ground); a.solve(); } a.detail(D);
      if ((a.puff -= dt * (a.v > 2 ? 3 : 1)) < 0) { a.puff = 2.6 + Math.random() * 1.6; if (D < 45) { w.copy(a.muzzle).applyMatrix4(a.g.matrixWorld); this.puffs[this.puffN = ((this.puffN ?? -1) + 1) % 40] = [w.x, w.y, w.z, T, Math.sin(a.h + a.yaw) * .35, Math.cos(a.h + a.yaw) * .35, a.s]; } }
      const M = this.m4 ||= new THREE.Matrix4(), low = Math.max(a.lie[0], a.lie[1]), sn = Math.sin(a.h), cs = Math.cos(a.h), snow = (a.feet[0].g + a.feet[1].g + a.feet[2].g + a.feet[3].g) / 4; const lay = (n, x, y, z, w, l, s, c, sl) => { M.set(c * w, 0, s * l, x, 0, 1, sl * l, y, -s * w, 0, c * l, z, 0, 0, 0, 1); this.blobs.setMatrixAt(n, M); };
      lay(q * 5, a.x - sn * .1, snow + .03, a.z - cs * .1, mix(1.05, 1.2, low) * a.s, 1.75 * a.s, sn, cs, -Math.tan(a.pitch)); a.feet.forEach((f, i) => { const k = f.sw < 0 ? 1 : Math.max(0, 1 - (f.y - f.g) * 7); lay(q * 5 + 1 + i, f.x, f.g + .025, f.z, .34 * k * (1 - low), .36 * k * (1 - low), sn, cs, 0); }); q++;
    }
    this.blobs.count = q * 5; this.blobs.instanceMatrix.needsUpdate = true; if (this.newMark) this.decalsDone(); { const A = this.vapour.geometry.attributes, n = this.puffs.length; if (this.puffN !== this.lastPuff) { this.lastPuff = this.puffN; this.puffs.forEach((v, k) => { A.iA.setXYZW(k, v[0], v[1], v[2], v[3]); A.iB.setXYZ(k, v[4], v[5], v[6]); }); A.iA.needsUpdate = A.iB.needsUpdate = true; } this.vapour.geometry.instanceCount = n; }
  }

  // ---- traces in the snow ----
  step(a, f) { this.print(f.x, f.z, f.h, Math.abs(nearRoad(f.x, f.z).d) < 4.6 ? .25 : 1); if (a.D < 30) this.clicks++; }
  print(x, z, h, k) { const n = this.marks++ % 700, g = ground(x, z), s = Math.sin(h), c = Math.cos(h), y = (e, q) => ground(x + e, z + q).y, sx = (y(.12, 0) - y(-.12, 0)) / .24, sz = (y(0, .12) - y(0, -.12)) / .24, w = .24 * (.8 + .2 * k); const M = new THREE.Matrix4().set(c * w, 0, s * w * 1.25, x, (c * sx - s * sz) * w, 1, (s * sx + c * sz) * w * 1.25, ground(x, z).y + .012, -s * w, 0, c * w * 1.25, z, 0, 0, 0, 1); this.tracks.setMatrixAt(n, M); this.tracks.geometry.attributes.iK.setX(n, k); this.newMark = true; }
  pit(x, z, r, R = Math.random, k = 1) { if (Math.abs(nearRoad(x, z).d) < 7) return; const n = this.pits++ % 60, y = (e, q) => ground(x + e, z + q).y, sx = (y(.4, 0) - y(-.4, 0)) / .8, sz = (y(0, .4) - y(0, -.4)) / .8, a = R() * TAU, s = Math.sin(a), c = Math.cos(a), w = r * 2.0, l = r * 2.0 * (.75 + R() * .5); this.pitsM.setMatrixAt(n, new THREE.Matrix4().set(c * w, 0, s * l, x, (c * sx - s * sz) * w, 1, (s * sx + c * sz) * l, ground(x, z).y + .02, -s * w, 0, c * l, z, 0, 0, 0, 1)); this.pitsM.geometry.attributes.iK.setX(n, k + Math.floor(R() * 50) * 2); this.newMark = true; }
  decalsDone() { this.newMark = false; this.tracks.count = Math.min(this.marks, 700); this.pitsM.count = Math.min(this.pits, 60); for (const m of [this.tracks, this.pitsM]) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.iK.needsUpdate = true; } }
  decals() {
    const quad = n => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.setAttribute('iK', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1)); return g; }, mk = (n, body, off) => { const m = new THREE.InstancedMesh(quad(n), new THREE.ShaderMaterial({ uniforms: { ...U, uDomeK: { value: 1 } }, transparent: true, depthWrite: false, vertexShader: DOME + HEAD + 'attribute float iK; varying vec2 q; varying float k; varying vec3 vE; void main(){ q=vec2(uv.x,1.-uv.y)*2.-1.; k=iK; vec3 p=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz; vE=(textureLod(uDome,vec2(.25,.25),6.).rgb+textureLod(uDome,vec2(.75,.25),6.).rgb)*.5+headBeam(p+vec3(0.,.1,0.))*.05; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); vec4 c=projectionMatrix*viewMatrix*vec4(p+normalize(cameraPosition-p)*' + (-off * .02).toFixed(3) + ',1.); gl_Position.z=c.z/c.w*gl_Position.w; }', fragmentShader: HASH + COMP + `varying vec2 q; varying float k; varying vec3 vE; void main(){ ${body} }` }), n); m.frustumCulled = false; m.renderOrder = 5; m.count = 0; this.group.add(m); return m; };
    this.blobs = mk(this.all.length * 5, 'float r=length(q); gl_FragColor=vec4(0.,0.,0.,.55*exp(-r*r*2.8)*smoothstep(1.,.45,r));', -8);
    // two half-moons side by side, pressed into the snow, with a softer hollow around them
    this.tracks = mk(700, 'vec2 p=vec2(abs(q.x)-.27,q.y+.05); float moon=smoothstep(.30,.20,length(p*vec2(1.,.62)))*smoothstep(.0,.10,length((p+vec2(.24,.0))*vec2(1.,.55))-.10), hollow=smoothstep(.95,.35,length(q)); gl_FragColor=vec4(0.,0.,0.,k*(.42*hollow+.38*moon)*(.75+.25*q.y));', -4);
    // dug down towards the lichen: ragged edge, dark bottom, clods thrown about
    this.pitsM = mk(60, 'float s=floor(k*.5)*3.7, kk=mod(k,2.), r=length(q)+.60*(fbm2(q*2.6+s)-.47), in_=smoothstep(.60,.22,r), rim=smoothstep(.92,.50,r), clod=smoothstep(.58,.76,vn(q*11.+s))*smoothstep(1.,.45,length(q)), g=fbm2(q*9.+s); float a=kk*(.16*rim+.50*in_*smoothstep(.30,.62,g+.12*in_)+.13*clod); gl_FragColor=vec4(comp(vE*mix(vec3(.10,.085,.060),vec3(.22,.21,.16),g)*in_),clamp(a,0.,.75)*smoothstep(1.,.80,length(q)));', -4);
  }
  breath() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(160), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(120), 3)); g.instanceCount = 0;
    const m = this.vapour = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uDomeK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: DOME + HEAD + 'uniform float uTime; uniform vec3 uCam,uWind; attribute vec4 iA; attribute vec3 iB; varying vec2 vQ; varying vec4 vC; varying float vS; void main(){ float t=(uTime-iA.w)/2.4; if(t<0.||t>1.){ gl_Position=vec4(2.,2.,2.,1.); return; } vec3 p=iA.xyz+vec3(iB.x,.10,iB.y)*(1.-exp(-t*3.))+uWind*vec3(.12,0.,.12)*t*t+vec3(0.,.16*t,0.); vec3 V=normalize(p-uCam),X=normalize(cross(vec3(0,1,0),V)),Y=cross(V,X); float s=(.05+.30*sqrt(t))*iB.z, a=.20*smoothstep(0.,.08,t)*pow(1.-t,1.6)*smoothstep(.8,3.,distance(p,uCam)); vec3 l=(textureLod(uDome,vec2(.25,.25),6.).rgb+textureLod(uDome,vec2(.75,.25),6.).rgb)*1.3+headBeam(p)*.10; vC=vec4(comp(l)*a,a); vQ=position.xy; vS=fract(iA.w)*50.; gl_Position=projectionMatrix*viewMatrix*vec4(p+(X*position.x+Y*position.y)*s,1.); }',
      fragmentShader: HASH + 'uniform float uTime; varying vec2 vQ; varying vec4 vC; varying float vS; void main(){ float r=dot(vQ,vQ); gl_FragColor=vC*smoothstep(1.,.1,r)*smoothstep(.15,.8,fbm2(vQ*1.6+vS+uTime*.2)+.2); }' })); m.frustumCulled = false; m.renderOrder = 930; this.group.add(m);
  }
}
