// Synthesised in the browser: tyres on packed snow, wind, a faint motor, wiper sweeps, passing cars, and a slow generative score on the car stereo.
import { resumePlayback } from './playback.js';

export class Sound {
  vol = .9; music = .6; hush = false;
  level() { if (!this.c) return; const g = this.out.gain, t = this.c.currentTime, v = g.value; g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.setTargetAtTime(this.on && !this.hush ? this.vol : 0, t, .12); }   // also while the sound is still coming up
  start() {
    if (this.c) return this.resume();
    try { this.prepare(); } catch (error) { this.made = null; console.warn('Audio unavailable', error); return; }
    const c = this.c = this.made;
    this.resume();
    this.on = true;
    this.out.gain.setValueAtTime(0, c.currentTime); this.out.gain.linearRampToValueAtTime(this.hush ? 0 : this.vol, c.currentTime + 2.5); this.play();
  }
  resume() {
    if (this.c) resumePlayback(this.c).catch(error => console.warn('Audio resume failed', error));
  }
  /** Opening the sound device and building the reverb hold the page for about .2 s, so it is done behind the loading picture. Nothing plays until start(). */
  prepare() {
    if (this.made) return; const c = this.made = new (window.AudioContext || window.webkitAudioContext)(), G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }; c.suspend(); this.out = G(0, c.destination);
    const len = c.sampleRate * 4, nb = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const d = nb.getChannelData(k); let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = .97 * b + .03 * w; d[i] = b * 3 * .6 + w * .16; } const f = c.sampleRate * .1; for (let i = 0; i < f; i++) { const a = i / f; d[i] = d[i] * a + d[len - f + i] * (1 - a); } }
    this.cabin = c.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 900; this.cabin.connect(this.out);
    const noise = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.loopEnd = 3.9; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; const g = G(0, this.cabin); s.connect(l); l.connect(g); s.start(0, Math.random() * 3); return { l, g }; };
    this.tyre = noise('lowpass', 260, .5); this.crunch = noise('bandpass', 1500, .7); this.wind = noise('bandpass', 420, .4); this.gust = noise('bandpass', 700, .6); this.wipe = noise('bandpass', 1100, 1.4); this.whistle = noise('bandpass', 880, 14); this.water = noise('bandpass', 760, .35); this.deck = noise('lowpass', 105, .8);
    this.hum = G(0, this.cabin); for (const [f, v] of [[100, .7], [200, .4], [400, .12]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.value = v; o.connect(g); g.connect(this.hum); o.start(); }
    this.mo = c.createOscillator(); this.mo.type = 'sine'; this.mg = G(0, this.cabin); this.mo.connect(this.mg); this.mo.start(); this.mo2 = c.createOscillator(); this.mo2.type = 'sine'; this.mg2 = G(0, this.cabin); this.mo2.connect(this.mg2); this.mo2.start();
    // stereo: long felt-piano-like tones over a warm pad
    const ir = c.createBuffer(2, c.sampleRate * 5, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); } const rv = c.createConvolver(); rv.buffer = ir; this.mus = G(.30, this.out); const wet = G(.5, this.mus); rv.connect(wet); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.connect(this.mus); lp.connect(rv); this.lp = lp;
    this.far = c.createGain(); this.far.gain.value = 1; const rf = c.createConvolver(), dry = G(.35, this.cabin), rw = G(.9, this.cabin); rf.buffer = ir; this.far.connect(dry); this.far.connect(rf); rf.connect(rw); this.next = { owl: 6, ice: 5, bell: 0 };   // things heard across open country
    const CH = [[45, 52, 57, 60, 64], [41, 48, 57, 60, 67], [48, 55, 60, 64, 67], [43, 50, 59, 62, 67], [38, 50, 57, 60, 65], [41, 53, 57, 60, 64]]; let k = 0; const hz = n => 440 * 2 ** ((n - 69) / 12);
    const tone = (n, t, a, r, v, ty) => { const o = c.createOscillator(), g = c.createGain(); o.type = ty; o.frequency.value = hz(n); o.detune.value = (Math.random() - .5) * 9; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0004, t + a + r); o.connect(g); g.connect(lp); o.start(t); o.stop(t + a + r + .1); };
    const bar = () => { if (c.state === 'running') { const t = c.currentTime + .1, h = CH[k++ % CH.length]; h.slice(0, 4).forEach(n => { tone(n, t, 3.5, 7, .040, 'triangle'); tone(n + .06, t, 4, 7, .022, 'sine'); }); tone(h[0] - 12, t, 1.5, 8, .07, 'sine'); for (let i = 0; i < 8; i++) if (Math.random() < .42) { const n = h[1 + (Math.random() * 4 | 0)] + 12 * (Math.random() < .55 ? 1 : 2), T = t + i * 1.05 + Math.random() * .08; tone(n, T, .012, 3.2, .055 * (.5 + Math.random() * .5), 'sine'); tone(n + 12, T, .006, .9, .010, 'sine'); } } setTimeout(bar, 8400); }; this.play = bar;
  }
  toggle() { if (!this.c) return this.start(); this.on = !this.on; this.level(); }
  whoosh() { if (!this.c) return; const t = this.c.currentTime, g = this.gust.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(.0001, t); g.linearRampToValueAtTime(.5, t + .22); g.exponentialRampToValueAtTime(.001, t + 1.5); }
  /** one short tone in the distance, gliding from f0 to f1 */
  ping(t, f0, f1, len, vol, type = 'sine', a = .006) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(.0003, t + len); o.connect(g); g.connect(this.far); o.start(t); o.stop(t + len + .05); }
  thump() { if (!this.c) return; const t = this.c.currentTime; this.ping(t, 92, 48, .16, .5, 'sine', .004); this.ping(t + .11, 88, 46, .16, .42, 'sine', .004); }   // two axles over a bridge joint
  /** the land around: Tengmalm's owl in old forest, singing lake ice, reindeer bells, rapids, wind in the fence wires */
  place(e, inside) {
    if (!this.c || this.c.state !== 'running') return; const t = this.c.currentTime, S = (p, x, k = .6) => p.setTargetAtTime(x, t, k), n = this.next, near = inside ? .5 : 1, r = Math.random;
    S(this.whistle.g.gain, Math.max(0, e.wind - .45) * .085 * (.6 + .4 * Math.sin(t * .7) * Math.sin(t * .23 + 1))); S(this.whistle.l.frequency, 760 + 210 * Math.sin(t * .31) + 120 * Math.sin(t * .83)); S(this.water.g.gain, e.water * .42); S(this.deck.g.gain, e.deck * .9, .1); S(this.hum.gain, e.hum * .016);
    if (t > n.owl) { n.owl = t + 22 + r() * 34; if (e.forest > .45) { const v = .10 * near * (.4 + .6 * r()), m = 11 + (r() * 4 | 0); for (let i = 0; i < m; i++) this.ping(t + .1 + i * .135, 700 + 130 * i / m, 690 + 130 * i / m, .10, v * (.35 + .65 * i / m), 'sine', .02); } }
    if (t > n.ice) { n.ice = t + 9 + r() * 24; if (e.ice > .35) { const v = .16 * near * e.ice; this.ping(t + .05, 2300 + r() * 900, 150 + r() * 80, .30 + r() * .25, v, 'sine', .002); this.ping(t + .07, 170, 58, 1.5, v * 1.3, 'sine', .03); if (r() < .5) this.ping(t + .35 + r() * .5, 1700, 170, .3, v * .5); } }
    if (e.bells > .02 && t > n.bell) { n.bell = t + .25 + r() * 1.5; const f = 560 + (r() * 3 | 0) * 95, v = .07 * near * e.bells; for (const [k, a, d] of [[1, 1, .5], [2.32, .6, .32], [3.9, .35, .2]]) this.ping(t + .02, f * k, f * k * .995, d, v * a, 'sine', .002); }
    for (let i = 0; i < Math.min(3, e.clicks || 0); i++) if (r() < .5) this.ping(t + .02 + r() * .05, 2900 + r() * 900, 2100, .018, .020 * near, 'triangle', .001);   // the tendon in a reindeer's foot clicks at every step
  }
  update(v, acc, bare, inside, wiping, snow, wild = 0) { if (!this.c) return; const t = this.c.currentTime, S = (p, x, k = .15) => p.setTargetAtTime(x, t, k), k = v / 25; S(this.cabin.frequency, inside ? 850 : 5200, .25); S(this.lp.frequency, inside ? 1500 : 420, .3); S(this.mus.gain, (inside ? .50 : .27) * this.music, .4); S(this.tyre.g.gain, Math.min(1, k) * (.40 + .18 * bare)); S(this.tyre.l.frequency, 150 + 320 * k); S(this.crunch.g.gain, Math.min(1, k * 1.4) * .10 * (1 - bare * .7)); S(this.wind.g.gain, (.03 + .02 * snow) * (1 + 1.9 * wild) + k * k * .16); S(this.wind.l.frequency, 300 + 420 * k); S(this.mo.frequency, 60 + v * 23); S(this.mg.gain, .010 * Math.min(1, k * 2) + Math.max(0, acc) * .006); S(this.mo2.frequency, 60 + v * 46.4); S(this.mg2.gain, .003 * Math.min(1, k * 2) + Math.max(0, acc) * .002); S(this.wipe.g.gain, wiping * (inside ? .14 : .05), .05); }
}
