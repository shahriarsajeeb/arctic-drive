import * as THREE from 'three';
import { U, beamTexture } from './gfx.js';
import { Sky, MOON } from './sky.js';
import { groundMaterials, buildCorridor, buildTerrain, detail } from './terrain.js';
import { Forest } from './forest.js';
import { loadCar, COLUMN } from './car.js';
import { Hands } from './hands.js';
import { Menu } from './ui.js';
import { PAINTS } from './paint.js';
import { Post } from './post.js';
import { Pace } from './pace.js';
import { Snow } from './snow.js';
import { Glass } from './glass.js';
import { Places } from './places.js';
import { Traffic, shell } from './traffic.js';
import { Herd } from './herd.js';
import { Props } from './props.js';
import { Sound } from './audio.js';
import { Mouse } from './mouse.js';
import { TouchControls } from './touch.js';
import { title } from './title.js'; import { theme } from './theme.js'; import { fetchDeer } from './deer.js';
import { road, nearRoad, corridorH, terrainH, mix, clamp, noise, atI, iu, along, bridge, roam, padHere, openAt, limitAt, regionOf, REGIONS, BRIDGES, SPOT, STOPS, mireK, CUT } from './world.js';

const $ = s => document.querySelector(s), canvas = $('#c'), Q = new URLSearchParams(location.search);
const quality = { aurSteps: 72, forestReach: 26, scale: +(Q.get('scale') || Math.min(devicePixelRatio, 1.5)) };
const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .06, 14000);

const tick = (a, b) => async p => { title.progress(mix(a, b, p)); await new Promise(k => setTimeout(k, 0)); };
const sky = new Sky(quality), post = new Post(), forest = new Forest(quality), snow = new Snow(), places = new Places(), props = new Props(), herd = new Herd(), sound = new Sound(); let glass, traffic; const wx = { mode: 'auto', now: .35 };
// settings survive a reload
const opt = { time: 'night', paint: 'white', assist: true, snow: 'auto', beam: false, wipers: 'auto', sound: .9, music: .6, sharp: 'auto', rate: 'steady' }; try { Object.assign(opt, JSON.parse(localStorage.getItem('lapland') || '{}')); } catch { /* private window */ } if (Q.get('time')) opt.time = Q.get('time'); if (Q.get('paint')) opt.paint = Q.get('paint'); if (!PAINTS[opt.paint]) opt.paint = 'white';
const hands = new Hands($('#handbox')); let live = false, paused = false, day = opt.time === 'blue' ? 1 : 0;

// headlamps
const head = new THREE.SpotLight(0xffffff, 9, 0, 28 * Math.PI / 180, 0, 2); const HIGH = beamTexture(1), LOW = beamTexture(0); head.map = opt.beam ? HIGH : LOW; head.castShadow = true;
head.shadow.mapSize.set(2048, 1024); head.shadow.camera.near = .5; head.shadow.camera.far = 220; head.shadow.bias = -.0006; head.shadow.normalBias = .03;
U.uHeadM.value = head.shadow.matrix; U.uHeadMap.value = head.map; scene.add(head, head.target);
const moon = new THREE.DirectionalLight(0xc3d3ea, .034); moon.position.copy(MOON).multiplyScalar(100); scene.add(moon, moon.target);

let car;
const st = { x: 0, z: 0, h: 0, v: 13, steer: 0, y: 0, pitch: 0, roll: 0, spin: 0, brake: 0, auto: true, i: 0, d: 1.78, view: Q.get('view') || 'cockpit', yaw: 0, look: 0, high: opt.beam, high_: opt.beam, in: 0, idle: 0 }; let maxScale = quality.scale;
const place = f => { const i = road.w(Math.round(f * road.N)), d = 1.78; st.x = road.x[i] - road.tz[i] * d; st.z = road.z[i] + road.tx[i] * d; st.h = Math.atan2(-road.tx[i], -road.tz[i]); st.y = NaN; st.turn = 0; st.i = i; st.d = d; st.steer = st.in = 0; };
// places to start from in the menu, a little before each sight
const START = { village: road.N - 400, shore: 2600, strait: BRIDGES[0].i - 210, heath: iu(7.4), cafe: SPOT.cafe - 190, mire: iu(11.9), river: iu(15.2), church: SPOT.church - 320, birch: iu(20.9), fell: iu(24.2), igloos: SPOT.lodge - 180, hills: iu(32) };
function lastStart() { const back = id => (st.i + 4 - START[id] + road.N) % road.N; return Object.keys(START).reduce((a, b) => back(b) < back(a) ? b : a); }   // the starting point most recently passed
function where() { let id = REGIONS[regionOf(st.i)].id; if (Math.abs(st.i - BRIDGES[0].i) < 340) id = 'strait'; if (Math.abs(st.i - SPOT.church) < 440) id = 'church'; return id; }
let lastPlace = ''; /** the name of a new stretch, once, quietly */
function arrive(show = true) { const id = where(); if (id === lastPlace) return; const first = !lastPlace; lastPlace = id; if (!show || first) return; const q = REGIONS.find(x => x.id === id), [n, t] = id === 'strait' ? ['Salmen silta', 'Bridge over the strait'] : id === 'church' ? ['Outajoki', 'Church village'] : [q.name, q.note], h = $('#hud'); h.innerHTML = `<b>${n}</b><br>${t}`; h.style.opacity = 1; clearTimeout(hudT); hudT = setTimeout(() => h.style.opacity = 0, 5000); }

function ground(x, z) { const n = nearRoad(x, z), i = n.i, f = n.f, d = n.d; if (Math.abs(d) >= CUT) return terrainH(x, z); return mix(corridorH(i, d, x, z), corridorH(road.w(i + 1), d, x, z), f); }

const key = {}, mouse = new Mouse(canvas, () => pause(true));   // Esc gives the cursor back, and that pauses
const nextCamera = () => set('view', { cockpit: 'chase', chase: 'scenic', scenic: 'cockpit' }[st.view]);
const audible = () => !!(sound.on && sound.vol && sound.c?.state === 'running');
const syncButtons = () => touch.update(st.auto, audible());
function toggleAudio() {
  // A suspended device needs a fresh user gesture, not another mute.
  const wasPlaying = audible();
  sound.start();
  if (sound.c) {
    if (!sound.vol) set('sound', .9);
    if (wasPlaying || !sound.on) sound.toggle();
    if (!sound.on) theme.end();
  }
  syncButtons();
}
const touch = new TouchControls($('#touch'), {
  takeOver() {
    if (hands.on) set('hands', false);
    if (st.view === 'scenic') set('view', 'chase');
    if (st.auto) set('auto', false);
  },
  action(name) {
    if (name === 'pause') return pause(true);
    if (name === 'audio') return toggleAudio();
    sound.resume();
    if (name === 'camera') nextCamera();
    if (name === 'auto') {
      if (st.view === 'scenic') set('view', 'chase');
      touch.reset();
      set('auto', !st.auto);
    }
  },
  wake() { if (sound.on && sound.c?.state !== 'running') sound.resume(); },
});
addEventListener('keydown', e => {
  if (!live) return; if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat && performance.now() - mouse.lost > 400) pause(!paused); return; } if (paused || e.metaKey || e.ctrlKey || e.altKey) return; mouse.ask();
  key[e.code] = 1; if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); if (e.repeat) return;
  if (e.code === 'KeyC') nextCamera(); if (e.code === 'KeyT') set('time', opt.time === 'blue' ? 'night' : 'blue'); if (e.code === 'KeyH') set('hands', !hands.on);
  if (e.code === 'KeyM') toggleAudio(); else sound.start();
  if (e.code === 'KeyV') set('wipers', { auto: 'on', on: 'off', off: 'auto' }[opt.wipers]); if (e.code === 'KeyL') set('beam', !opt.beam); if (e.code === 'KeyN') set('snow', { auto: 'heavy', heavy: 'clear', clear: 'auto' }[opt.snow]);
  if (e.code === 'KeyP') set('auto', !st.auto); if (e.code === 'KeyF') meter.show(!meter.on);
});
addEventListener('keyup', e => key[e.code] = 0); addEventListener('blur', () => { for (const k in key) key[k] = 0; });
let hudT;
function hud() {
  syncButtons();
  const h = $('#hud'), mobile = touch.coarse.matches;
  const view = { cockpit: 'Cockpit', chase: 'Outside', scenic: 'Scenic' }[st.view];
  const hint = mobile
    ? st.auto ? 'Autopilot · Hold a driving control to take over' : hands.on ? 'You are steering by hand' : 'Hold Brake to reverse · Swipe to look around'
    : (st.auto ? st.view === 'scenic' ? 'Autopilot is driving. Lean back' : 'Autopilot is driving. Drag to look around · W A S D to take over' : hands.on ? 'You are steering by hand' : 'You are driving. P for autopilot') + ' · Esc for settings';
  h.innerHTML = `<b>${view}</b><br>${hint}`;
  h.style.opacity = 1;
  clearTimeout(hudT);
  hudT = setTimeout(() => h.style.opacity = 0, 5000);
}

function get(k) { return k === 'view' ? st.view : k === 'auto' ? st.auto : k === 'hands' ? hands.on : k === 'go' ? lastStart() : k === 'hz' ? pace.hz : opt[k]; }
function set(k, v) {
  if (k === 'view') { st.view = v; st.yaw = st.look = 0; if (v === 'scenic') st.auto = true; snap = true; if (!paused) hud(); return; }
  if (k === 'go') { place(START[v] / road.N); st.v = st.auto ? 13 : Math.min(st.v, 13); st.yaw = st.look = 0; snap = true; props.last = null; places.sort = 0; lastPlace = where(); return; }
  if (k === 'auto') { st.auto = v || st.view === 'scenic'; if (v) set('hands', false); if (!paused) hud(); return; }
  if (k === 'hands') { if (v === hands.on) return; if (v) { sound.start(); if (st.view === 'scenic') set('view', 'cockpit'); if (!paused) lend(); hands.start().then(ok => { if (!paused) mouse.take(); if (menu.open) menu.refresh(); if (ok && !paused) hud(); }); } else { hands.stop(); st.auto = true; } return; }
  opt[k] = v; try { localStorage.setItem('lapland', JSON.stringify(opt)); } catch { /* private window */ } apply(k);
}
function apply(k) {
  if (!k || k === 'paint') { car.paint.set(opt.paint, !k); car.display.paint = opt.paint; }
  if (!k || k === 'snow') wx.mode = opt.snow; if (!k || k === 'wipers') glass.mode = opt.wipers; if (!k || k === 'beam') st.high_ = opt.beam;
  if (!k || k === 'sound') { sound.vol = opt.sound; sound.level(); } if (!k || k === 'music') { sound.music = opt.music; if (paused) sound.update(0, 0, 0, true, 0, 0); }
  if (!k || k === 'sharp') { maxScale = Q.get('scale') ? +Q.get('scale') : opt.sharp === 'low' ? 1 : Math.min(devicePixelRatio, opt.sharp === 'high' ? 2 : 1.5); if (quality.scale !== maxScale) { quality.scale = maxScale; if (k) resize(); } }
}
/** the browser's question about the camera needs a cursor */
function lend() { navigator.permissions?.query({ name: 'camera' }).then(p => p.state === 'granted').catch(() => false).then(known => { if (!known && !hands.live && !paused) mouse.give(); }); }
const menu = new Menu($('#pause'), get, set, on => pause(on));
function pause(on) {
  if (paused === on) return;
  paused = on;
  touch.show(live && !on);
  for (const k in key) key[k] = 0;
  menu.show(on);
  if (on) theme.end(); else sound.resume();
  sound.hush = on;
  sound.level();
  $('#hud').style.opacity = 0;
  if (on) mouse.give(); else { mouse.take(); canvas.focus(); hud(); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && live) pause(true); });
/** Time of day fades over a few seconds, also while paused. */
function mood(dt) {
  car.paint.update(dt);
  const to = opt.time === 'blue' ? 1 : 0; day += clamp(to - day, -dt / 4, dt / 4); const e = day * day * (3 - 2 * day); U.uDay.value = e; post.fu.uExp.value = 6.5 * Math.pow(2.5 / 6.5, e); moon.intensity = .034 * (1 - e) * (1 - .92 * clamp((wx.now - .15) / .5)); car.M.screen.emissiveIntensity = mix(.15, .25, e);
}

/** how hard to brake for something ahead that moves at speed vl: not at all until a comfortable stop is due, then as much as it takes */
function brakeFor(g, vl, rate) { if (g > 160) return 9; if (g < .5) return st.v > vl + .05 ? -Math.min(8, 2 + (st.v - vl) * 2) : 0; const need = Math.max(0, st.v * st.v - vl * vl) / (2 * g); return need > rate * .8 ? -Math.min(8, need * 1.08) : g < 14 ? Math.min(1, (vl + g * .35 - st.v) * .8) : 9; }
const giveWay = (rate, room) => Math.min(brakeFor(herd.block(st.i, st.dir || 1) - room, 0, rate), st.d * (st.dir || 1) > 0 ? brakeFor(traffic.gap - room - 1, traffic.lead, rate) : 9);   // reindeer on the road, and whoever drives in front

function drive(dt) {
  const held = touch.held, grip = !hands.on && mouse.go;
  const back = key.KeyS || key.ArrowDown || held.has('brake') || (!hands.on && mouse.stop);
  const up = (key.KeyW || key.ArrowUp || grip || held.has('drive')) && !held.has('brake'), dn = back || key.Space;
  const lr = (key.KeyA || key.ArrowLeft || held.has('left') ? 1 : 0) - (key.KeyD || key.ArrowRight || held.has('right') ? 1 : 0);
  if ((up || dn || lr) && st.view !== 'scenic' && st.auto) { st.auto = false; hud(); }
  const n = nearRoad(st.x, st.z); st.i = n.i; st.d = n.d; let acc = 0, want = 0; const yard = padHere(st.i, st.d), gap = openAt(st.i, Math.sign(st.d)), lim = limitAt(st.i) / 3.6; const L_ = 2.875; const fx = -Math.sin(st.h), fz = -Math.cos(st.h), dir = fx * road.tx[st.i] + fz * road.tz[st.i] >= 0 ? 1 : -1;
  // hands in front of the camera drive; hands down hands over to the autopilot
  if (hands.on && st.view !== 'scenic') { if (hands.live === st.auto) { st.auto = !hands.live; hud(); } }
  const pursue = () => { const la = 7 + st.v * .75, j = road.w(st.i + Math.round(dir * la / road.ds)), tx = road.x[j] - road.tz[j] * 1.78 * dir - st.x, tz = road.z[j] + road.tx[j] * 1.78 * dir - st.z; return Math.atan(-2 * L_ * (fx * tz - fz * tx) / (tx * tx + tz * tz)); };
  st.back = st.auto && yard ? st.back : 0; st.out = st.auto && yard ? st.out || dir : 0;
  if (st.auto && yard) { // leaving a yard: line up with the nearest gap, backing out first if the car faces the wrong way
    let g = null; for (const [a, b] of yard.open) { const m = (a + b) / 2; if (g === null || Math.abs(m - st.i) < Math.abs(g - st.i)) g = m; } const wide = yard.open[0][1] - yard.open[0][0] > 30, p = wide ? atI(Math.round(clamp(st.i + st.out * 15, yard.a + 4, yard.b - 4)), yard.side * 2.5) : atI(Math.round(g), Math.abs(st.i - g) > 5 && Math.abs(st.d) > 13 ? yard.side * 13 : yard.side * 3), w = Math.atan2(st.x - p.x, st.z - p.z) - st.h, e = Math.atan2(Math.sin(w), Math.cos(w)); if (!st.back && Math.abs(e) > 1.7) st.back = 1; if (st.back && Math.abs(e) < .8) st.back = 0;
    want = st.back ? -Math.sign(e) * .5 : clamp(e * 1.3, -.5, .5); acc = clamp(((st.back ? -1.7 : 3) - st.v) * 1.2, -2.5, 1);
  } else if (st.auto) {
    const la = 7 + st.v * .75, j = road.w(st.i + Math.round(dir * la / road.ds)), tx = road.x[j] - road.tz[j] * 1.78 * dir - st.x, tz = road.z[j] + road.tx[j] * 1.78 * dir - st.z;
    const side = fx * tz - fz * tx, l2 = tx * tx + tz * tz; want = clamp(Math.atan(-2 * 2.875 * side / l2), -.5, .5); let kk = 0; for (let q = 0; q < 90; q += 6) kk = Math.max(kk, Math.abs(road.k[road.w(st.i + dir * q)]));
    let zone = 99; for (let q = 0; q <= 150; q += 15) zone = Math.min(zone, limitAt(st.i + dir * q) / 3.6 * .98 + Math.max(0, q - 25) * .04); if (herd.near < 9.5 && herd.at > -25 && herd.at < 150) zone = Math.min(zone, 10.5 + Math.max(0, herd.at - 45) * .09);   // local limits, and patience with reindeer
    acc = clamp((Math.min(19.5, zone, Math.sqrt(1.5 / Math.max(kk, 1e-4)), traffic.gap < 60 ? Math.max(0, (traffic.gap - 9) * .5) : 99) - st.v) * .5, -1.8, 1.1); acc = Math.min(acc, giveWay(1.6, 13));
  } else {
    // steering input ramps like a wheel being turned, and its reach is limited by grip on snow
    const by = hands.on && hands.live, wheel = by || (!lr && (grip || (!hands.on && mouse.stop))), aim = by ? hands.steer : wheel ? mouse.steer : lr, amp = Math.min(.50, Math.atan(L_ * 4.4 / Math.max(st.v * st.v, 9))); st.in += clamp(aim - st.in, -dt * (wheel ? 6 : lr ? 2.4 : 3.6), dt * (wheel ? 6 : lr ? 2.4 : 3.6)); want = st.in * amp;
    if (opt.assist && !yard && Math.abs(st.d) < 5.6) { const a = road.w(st.i + Math.round(dir * 4)), b = road.w(st.i + Math.round(dir * 12)), ha = Math.atan2(-road.tx[a] * dir, -road.tz[a] * dir), hb = Math.atan2(-road.tx[b] * dir, -road.tz[b] * dir), bend = Math.atan(L_ * Math.atan2(Math.sin(hb - ha), Math.cos(hb - ha)) / (8 * road.ds)), hold = .75 * (1 - Math.min(1, Math.abs(st.in) * 1.6)), along = clamp(fx * road.tx[st.i] * dir + fz * road.tz[st.i] * dir); want = mix(want + bend * along, clamp(pursue(), -.5, .5), st.v < 0 ? 0 : hold * Math.max(along, .5)); }
    if (by) acc = hands.brake > .05 ? -5 * hands.brake : clamp((Math.min(18.5, yard ? 3 : lim) - st.v) * .4, -1, 1.8); else acc = up ? (st.v < 0 ? 5 : 2.6 * (1 - st.v / 33)) : dn ? (st.v > .05 ? -5 : 0) : -Math.sign(st.v) * (.35 + Math.abs(st.v) * .012);
    st.rev = !by && !up && back && !key.Space && (st.rev || (st.v < .05 && (st.wait = (st.wait || 0) + dt) > .35)); if (!back) st.wait = 0; if (st.rev) acc = st.v > -3 ? -1.4 : 0; else if (key.Space && st.v < 0) acc = 5;   // hold S from a standstill to back up
    if (Math.abs(st.d) > 4 && st.v > 0 && !yard) acc -= st.v * Math.min(1.4, Math.abs(st.d) - 4) * .24 * (1 - gap); if (yard && st.v > 5.5) acc -= (st.v - 5.5) * 1.5; if (traffic.gap < 30 && st.d * dir > 0) acc = Math.min(acc, (traffic.gap - 10) * .5); if (st.v > 0) acc = Math.min(acc, giveWay(3.2, 7));   // the car brakes for animals even when the driver does not
  }
  st.brake = mix(st.brake, acc < -.9 && st.v > .3 ? 1 : 0, 1 - Math.exp(-dt * 12)); { const v0 = st.v; st.v += acc * dt; if (st.v < 0 && !st.rev && !st.back && (v0 >= 0 || st.v > -.05 || (key.Space && acc > 0 && v0 > -.1))) st.v = 0; if (v0 < 0 && st.v > 0 && !up) st.v = 0; if (st.auto && st.v < 0 && !st.back) st.v = 0; } st.steer = mix(st.steer, want, 1 - Math.exp(-dt * (st.auto ? 6 : 4)));
  st.h += st.v / 2.875 * Math.tan(st.steer) * dt; st.x -= Math.sin(st.h) * st.v * dt; st.z -= Math.cos(st.h) * st.v * dt; st.spin += st.v * dt / .335;
  if (yard) { // stay between the ploughed heaps, and clear of chargers and parked cars
    const m = nearRoad(st.x, st.z), a = m.i + m.f, b = clamp(a, yard.a + 2, yard.b - 2); if (a !== b) { st.x += road.tx[m.i] * (b - a) * road.ds; st.z += road.tz[m.i] * (b - a) * road.ds; st.v *= Math.exp(-dt * 3); }
    for (const [x, z, r] of places.solids) for (const o of [-1.25, 1.25]) { const cx = st.x + Math.sin(st.h) * o, cz = st.z + Math.cos(st.h) * o, dx = cx - x, dz = cz - z, q = Math.hypot(dx, dz), g = r + .95 - q; if (g > 0 && q > .01) { st.x += dx / q * g; st.z += dz / q * g; st.v *= Math.exp(-dt * 14); } }
  }
  { const m = nearRoad(st.x, st.z), keep = roam(m.i, m.d, st.d), over = Math.abs(m.d) - Math.abs(keep); let turn = 0;
    if (padHere(m.i, keep) || (openAt(m.i, Math.sign(m.d)) > .5 && over <= 0)) { if (over > 0) { const k = m.d - keep; st.x += road.tz[m.i] * k; st.z -= road.tx[m.i] * k; st.v *= Math.exp(-dt * 4); } }
    else if (over > 0 || Math.abs(m.d) > mix(5.14, 4.19, bridge[m.i])) { const w = Math.atan2(-road.tx[m.i] * dir, -road.tz[m.i] * dir) - st.h, e = Math.atan2(Math.sin(w), Math.cos(w)), out = Math.sign(m.d) * dir * e > 0 ? 1 : 0; if (over > 0) { const k = Math.sign(m.d) * over; st.x += road.tz[m.i] * k; st.z -= road.tx[m.i] * k; } st.v *= Math.exp(-dt * 2.2 * Math.abs(Math.sin(e)) * out); if (st.v > 0) turn = clamp(e * (.9 + Math.min(1.4, st.v * .4)), -.9, .9) * out; }
    st.turn = mix(st.turn || 0, turn, 1 - Math.exp(-dt * 3)); st.h += st.turn * dt; }   // the ploughed bank turns you back
  const s = Math.sin(st.h), c = Math.cos(st.h), at = (a, b) => ground(st.x + c * a - s * b, st.z - s * a - c * b), f1 = at(-.8, 1.44), f2 = at(.8, 1.44), r1 = at(-.8, -1.44), r2 = at(.8, -1.44);
  const y = (f1 + f2 + r1 + r2) / 4, p = Math.atan((f1 + f2 - r1 - r2) / 2 / 2.88) + acc * .004, ro = Math.atan((f2 + r2 - f1 - r1) / 2 / 1.6) + clamp(st.v * st.v * Math.tan(st.steer) / 2.875, -4, 4) * -.006, k = isNaN(st.y) ? 1 : 1 - Math.exp(-dt * 9);
  if (isNaN(st.y)) { st.y = y; st.pitch = p; st.roll = ro; } st.y = mix(st.y, y, 1 - Math.exp(-dt * 22)); st.pitch = mix(st.pitch, p, k); st.roll = mix(st.roll, ro, k);
  traffic.update(dt, U.uTime.value, st, dir, herd); if (traffic.pass) sound.whoosh(); st.dir = dir; st.high = st.high_ && traffic.near > 330; head.map = st.high ? HIGH : LOW; U.uHeadMap.value = head.map;
  sound.update(Math.abs(st.v), acc, .5, st.view === 'cockpit', glass.phase > 0 ? Math.abs(Math.sin(glass.phase * 6.283)) : 0, wx.now, Math.max(0, along.wind[st.i]));
  { const far = (i, r) => Math.exp(-(((st.i - i) * road.ds / r) ** 2)), B = bridge[st.i], R = REGIONS[regionOf(st.i)].id, L = st.onB; st.onB = B > .5; if (L !== undefined && L !== st.onB && Math.abs(st.v) > 2) sound.thump(); if (st.onB && Math.floor((st.spin * .335) / 24) !== st.joint) { st.joint = Math.floor((st.spin * .335) / 24); if (Math.abs(st.v) > 2) sound.thump(); }
    sound.place({ wind: along.wind[st.i], water: far(BRIDGES[1].i, 75) * (st.view === 'cockpit' ? .5 : 1), ice: R === 'shore' || R === 'village' ? 1 : 0, forest: R === 'heath' || R === 'hills' ? 1 : R === 'cafe' ? .5 : 0, bells: Math.max(0, 1 - Math.abs(herd.at) / 130), clicks: herd.clicks, hum: Math.exp(-(((st.i - SPOT.cafe + 25) / 22) ** 2)) * (yard ? 1 : .35), deck: B * Math.min(1, Math.abs(st.v) / 15) }, st.view === 'cockpit'); }
  car.root.position.set(st.x, st.y, st.z); car.root.rotation.set(st.pitch, st.h, st.roll, 'YXZ'); car.root.updateMatrixWorld(true);
  car.wheels.forEach((w, i) => w.rotation.set(-st.spin % 6.2832, i < 2 ? st.steer : 0, 0)); car.part.steering.quaternion.setFromAxisAngle(COLUMN, st.steer * 10); car.M.l_brake.emissiveIntensity = st.brake * 1.6; U.uCarInv.value.copy(car.root.matrixWorld).invert();
  // range, charging and the next name on the route
  st.km = Math.max(60, (st.km ?? 412) - Math.abs(st.v) * dt / 1000 * 1.3); st.charge = Math.abs(st.v) < .05 && !!yard && places.bays.some(b => Math.hypot(b.x - st.x, b.z - st.z) < 3.2); if (st.charge) st.km = Math.min(468, st.km + dt * 1.6);
  { let b = 1e9; for (const s of STOPS) { const q = ((s[0] - st.i) * dir % road.N + road.N) % road.N; if (q > 25 && q < b) { b = q; st.stop = { name: s[1], kind: s[2], km: q * road.ds / 1000 }; } } }
  car.display.draw({ x: st.x, z: st.z, h: st.h, i: st.i, kmh: Math.round(Math.abs(st.v) * 3.6), gear: st.v < -.02 || st.rev ? 'R' : st.v < .1 ? 'P' : 'D', auto: st.auto, k: road.k[st.i] * dir, off: st.d * dir, cars: traffic.list, sound: !!sound.on, high: st.high, wipers: glass.mode, wheel: st.steer * 10, hands: hands.on && hands.live, day: U.uDay.value, lim: limitAt(st.i), dir, km: st.km, charging: st.charge, stop: st.stop, region: REGIONS[regionOf(st.i)] }, U.uTime.value, paused);
}

let snap = true, shot = { t: 0, p: new THREE.Vector3(), kind: 0 }; const vA = new THREE.Vector3(), vB = new THREE.Vector3(), camP = new THREE.Vector3(), camL = new THREE.Vector3();
function camera(dt, t) {
  { const [x, y] = mouse.look(dt); if (mouse.looking || x || y) { st.yaw = clamp(st.yaw - x, -2.6, 2.6); st.look = clamp(st.look - y, -.6, .7); st.idle = 0; } }
  if ((st.idle = (st.idle || 0) + dt) > 3.5 && st.v > 2) { const k = Math.exp(-dt * 1.6); st.yaw *= k; st.look *= k; }   // eyes drift back to the road
  const R = car.root, set = (f, near) => { f = Math.min(f, 2 * Math.atan(1.33 / cam.aspect) * 180 / Math.PI); /* very wide windows: crop, never stretch */ if (cam.fov !== f || cam.near !== near) { cam.fov = f; cam.near = near; cam.updateProjectionMatrix(); } };
  const cock = st.view === 'cockpit'; car.part.windscreen.visible = car.part.glass.visible = !cock; glass.group.children.forEach(c => { if (c !== glass.blades) c.visible = cock; });
  if (cock) { set(60, .05); const j = .0014 * st.v / 20; cam.position.set(-.385 + j * Math.sin(t * 13), 1.125 + j * Math.sin(t * 17.3), .21).applyMatrix4(R.matrixWorld); cam.quaternion.copy(R.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.115 + st.look, st.yaw + st.steer * .5 - .13, 0, 'YXZ'))); }
  else if (st.view === 'chase') { set(42, .25); const a = st.h + st.yaw; vA.set(st.x + Math.sin(a) * 6.9, st.y + 1.95 - st.look * 3, st.z + Math.cos(a) * 6.9); vA.y = Math.max(vA.y, ground(vA.x, vA.z) + .4); vB.set(st.x - Math.sin(st.h) * 3, st.y + 1.05, st.z - Math.cos(st.h) * 3); const k = snap ? 1 : 1 - Math.exp(-dt * 7); camP.sub(vB).lerp(vA.clone().sub(vB), k).add(vB); if (snap) camP.copy(vA); cam.position.copy(camP); cam.lookAt(vB); }
  else { set(34, .25); shot.t -= dt; if (shot.t < 0 || snap || shot.p.distanceTo(R.position) > 130) { shot.t = 13; shot.kind = (shot.kind + 1) % 4; let ah = [70, 46, 85, 60][shot.kind], d = [6.6, -7.2, 9.5, -5.6][shot.kind], j = road.w(st.i + ah * (st.dir || 1)); const over = Math.max(bridge[j], bridge[st.i], bridge[road.w(j + 40)]); if (over > 0) d = 34 * Math.sign(d); shot.p.set(road.x[j] - road.tz[j] * d, 0, road.z[j] + road.tx[j] * d); shot.p.y = ground(shot.p.x, shot.p.z) + [1.3, 2.4, 3.4, .8][shot.kind]; if (over > 0) shot.p.y = Math.max(shot.p.y, road.y[j] + 3.2); } cam.position.copy(shot.p); vB.set(st.x, st.y + 2.4, st.z); cam.lookAt(vB); }
  const E = window.lapland?.eye; if (E) { cam.position.set(E[0], E[1], E[2]); cam.up.set(0, 1, 0); cam.lookAt(E[3], E[4], E[5]); cam.fov = E[6] || 45; cam.updateProjectionMatrix(); }   // free camera for test photographs
  snap = false; cam.updateMatrixWorld(); U.uCam.value.copy(cam.position);
  vA.set(0, .66, -2.12).applyMatrix4(R.matrixWorld); head.position.copy(vA); vB.set(0, .66 - .012 * 20, -22).applyMatrix4(R.matrixWorld); head.target.position.copy(vB); head.updateMatrixWorld(); head.target.updateMatrixWorld(); U.uHeadPos.value.copy(vA); U.uCar.value.set(st.x, st.z, st.h, st.y); U.uTailPos.value.set(0, .82, 2.32).applyMatrix4(R.matrixWorld); U.uTailDir.value.set(0, -.15, 1).transformDirection(R.matrixWorld); U.uTail.value = .035 + .075 * st.brake;
  U.uHeadCol.value.copy(head.color).multiplyScalar(head.intensity);
}

function resize() { const w = innerWidth, h = innerHeight; r.setPixelRatio(quality.scale); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); const W = Math.round(w * quality.scale), H = Math.round(h * quality.scale); post.resize(W, H); sky.resize(W, H, quality.scale); snap = true; }
const pace = new Pace(); let still = 0;
/** F: how many pictures were really drawn in the last half second */
const meter = { on: false, n: 0, t: 0, el: $('#fps'), show(on) { this.on = on; this.t = 0; this.el.textContent = ''; this.el.hidden = !on; },
  count(ms) { if (!this.on) return; if (!this.t || ms - this.t > 2000) { this.t = ms; this.n = 0; return; } this.n++; if (ms - this.t >= 500) { this.el.textContent = Math.round(this.n * 1000 / (ms - this.t)) + ' FPS'; this.t = ms; this.n = 0; } } };
function frame(ms) {
  requestAnimationFrame(frame); const dt = pace.tick(ms, opt.rate !== 'max'); if (!dt) return; mood(dt); if (paused) { if (still++ % 3 === 0) step(0); meter.t = 0; return; } meter.count(ms);
  if (!Q.get('scale') && opt.sharp === 'auto') post.zoom(pace.scale(dt, .8 / quality.scale)); else post.zoom(1); step(dt);
}
function step(dt) {
  const T = U.uTime.value += dt; r.info.reset(); drive(dt); camera(dt, T); const O = traffic.onc; if (O.w) { vA.set(O.x, O.y, O.z).applyMatrix4(U.uCarInv.value); U.uOnc.value.set(vA.x, vA.y, vA.z, 9 * (vA.z < -.5 ? 1 : 0)); } else U.uOnc.value.w = 0;
  const aim = wx.mode === 'heavy' ? .95 : wx.mode === 'clear' ? 0 : clamp(.30 + .62 * noise(T * .009 + .4, 2.2)); wx.now = mix(wx.now, aim, 1 - Math.exp(-dt * .25)); U.uSnowfall.value = wx.now; const wild = along.wind[st.i]; U.uTrees.value = Math.min(1, along.dens[st.i] * along.size[st.i] * (1 - .35 * along.birch[st.i])) * (1 - bridge[st.i]); U.uGust.value = clamp((.35 + .5 * wx.now) * (1 + .75 * wild), .08, 1.5); post.u.uFog.value = .0011 * along.mist[st.i]; sky.u.uCloud.value = .04 + .62 * wx.now * wx.now + .16 * U.uDay.value;
  arrive(); forest.update(cam, st.h); props.update(cam); detail.update(cam.position); places.update(T, cam); herd.update(dt, T, st, st.dir, cam, traffic); shine(); places.glow.flush(); snow.update(dt, cam, st.h, st.v); glass.update(r, dt, wx.now, st.v, st.view === 'cockpit'); mirror(); places.lampsTo(cam); places.glow.u.uK.value = innerHeight * quality.scale * post.k / Math.tan(cam.fov * Math.PI / 360); snow.wake.visible = st.view !== 'cockpit'; sky.resize(0, 0, quality.scale * post.k); sky.update(r, cam); post.render(r, scene, cam);
}
/** the lamps of your own car, seen from outside: blinding from the front, faint from the side */
let lamps = null; function shine() {
  lamps ??= [places.glow.k++, places.glow.k++]; vB.copy(cam.position).applyMatrix4(U.uCarInv.value); const front = st.view === 'cockpit' ? 0 : clamp(-vB.z / Math.max(vB.length(), 1)), k = front * (.5 + 9 * front ** 6);
  lamps.forEach((id, n) => { vA.set(n ? .69 : -.69, .665, -2.13).applyMatrix4(car.root.matrixWorld); places.glow.set(id, vA.x, vA.y, vA.z, [1, .96, .89], k, .13); });
}
const rearCam = new THREE.PerspectiveCamera(17, 512 / 168, .3, 4000); let rearN = 0;
function mirror() { // rear view, every other frame, only when someone can see it
  car.outside(st.view !== 'cockpit');
  if (st.view !== 'cockpit' || rearN++ % 3) return; rearCam.position.set(0, 1.12, 2.42).applyMatrix4(car.root.matrixWorld); rearCam.quaternion.copy(car.root.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.02, Math.PI, 0, 'YXZ'))); rearCam.updateMatrixWorld();
  const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; sky.update(r, rearCam, false, true); car.root.visible = false; places.lampsTo(rearCam); const q = snow.group.visible; snow.group.visible = false; forest.mirror(true); props.mirror(true); herd.mirror(true); r.setRenderTarget(car.rear); r.render(scene, rearCam); forest.mirror(false); props.mirror(false); herd.mirror(false); snow.group.visible = q; car.root.visible = true; r.shadowMap.autoUpdate = sh;
}

(async () => {
  try {
    const first = Promise.all([groundMaterials(), loadCar(r), sky.loadStars()]); forest.fetch(); fetchDeer(); places.fetch(); const [mats, c] = await first; car = c; scene.add(car.root, sky.mesh, sky.stars);
    scene.add(await buildCorridor(mats.roadMat, tick(.17, .30))); scene.add(await buildTerrain(mats.snow, tick(.30, .47))); await forest.load(tick(.47, .61)); scene.add(forest.group); props.build(forest.tykky); scene.add(props.group); await tick(.61, .64)(1); await places.load(); await herd.load(forest); traffic = new Traffic(car, places.glow, LOW); places.park(c => shell(car, c, false)); glass = new Glass(car); scene.add(places.group, herd.group, traffic.group, traffic.light, traffic.light.target, snow.group);
    place(Q.get('at') ? +Q.get('at') : (START[Q.get('from')] ?? START.village) / road.N); apply(); mood(0); try { sound.prepare(); } catch { sound.made = null; /* start() retries on the first gesture */ } await car.display.ready.catch(() => {}); await tick(.64, .68)(1); resize(); addEventListener('resize', resize);
    // Everything is drawn once behind the opening film, so no view has to be prepared later. The graphics driver prepares the
    // materials on its own threads first; drawing without that would hold film and page for two seconds.
    { for (let i = 0; i < 8; i++) { cam.updateMatrixWorld(); sky.update(r, cam, true); if (i % 3 === 2) await tick(.68, .72)(i / 8); }
    const v = st.view; herd.warm(st); r.setRenderTarget(post.main); await Promise.race([r.compileAsync(scene, cam), new Promise(k => setTimeout(k, 6000))]).catch(() => {}); r.setRenderTarget(null); await tick(.72, .86)(1);
    let n = 0; for (const w of [v, 'chase', 'scenic', 'cockpit', v]) { st.view = w; snap = true; for (let i = 0; i < 3; i++) { step(i ? .001 : .016); await tick(.86, .99)(++n / 15); } } herd.warm(null); snap = true; step(.016); }
    window.lapland = { mouse, title, theme, st, car, place, step, drive, key, sound, set, get, opt, pause, hands, menu, r, glass, traffic, places, herd, snow, wx, sound, scene, cam, post, sky, forest, props, SPOT, START, road, head, moon, U, pace, get fps() { return pace.fps; }, snap: () => snap = true };
    title.ready(() => { // the first key or click: sound, a hidden cursor, and the picture comes up out of the dark
      theme.leave(); sound.start();
      if (theme.muted && sound.on) sound.toggle();
      sound.c?.addEventListener('statechange', syncButtons);
      syncButtons(); mouse.take(); canvas.focus(); requestAnimationFrame(frame); const t0 = performance.now() + 1300;
      (function f() { const k = clamp((performance.now() - t0) / 2200); post.fu.uFade.value = k; if (k < 1) requestAnimationFrame(f); })(); setTimeout(() => { live = true; if (document.hidden) pause(true); else touch.show(true); }, 1300); setTimeout(() => { if (!paused) hud(); }, 2700);
    });
  } catch (e) { console.error(e); title.fail('Could not start: ' + e.message); }
})();
