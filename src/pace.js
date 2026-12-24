// Even frames. A picture that alternates between 8 and 17 ms looks jerky even though it is "fast", so on quick screens
// every second refresh is drawn (a steady 60), time advances in whole refreshes, and when the graphics chip is busy
// the resolution gives way a little instead of the rhythm.
const RATES = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 200, 240];
export class Pace {
  constructor() { this.hz = 60; this.step = 1000 / 60; this.t = 0; this.last = 0; this.every = 1; this.extra = 0; this.late = []; this.raw = []; this.k = 1; this.hold = 1.5; this.up = 6; this.raised = 1e9; this.calm = 0; this.wait = 8; this.tried = -1e9; this.fps = 60; this.probe(); }
  /** the screen's own rhythm can only be heard while nothing is being drawn: listen for a few refreshes */
  probe() { this.need = this.idle === undefined ? 14 : 8; /* while driving the picture stands still meanwhile, so only briefly */ this.idle = []; this.asked = this.t; }
  heard() {
    const a = this.idle.slice(2).sort((x, y) => x - y), m = a[a.length >> 1], near = a.filter(d => Math.abs(d - m) < m * .3); let hz = 1000 * near.length / near.reduce((s, d) => s + d, 0); for (const r of RATES) if (Math.abs(hz - r) < r * .03) hz = r;
    if (Math.abs(hz - this.hz) > 2) { this.extra = 0; this.k = 1; this.late.length = 0; this.hold = 1; } this.idle = null; this.hz = clamp(hz, 24, 360); this.step = 1000 / this.hz; this.raw.length = 0; this.last = this.t;
  }
  /** returns the seconds to advance, or 0 when this refresh should pass undrawn */
  tick(ms, steady) {
    const d = ms - this.t; this.t = ms; if (this.idle) { if (d > 2 && d < 100) this.idle.push(d); if (this.idle.length >= this.need) this.heard(); return 0; }
    // moved to another screen, or refreshes arrive faster than believed
    if (d > 1 && d < 100) { this.raw.push(d); if (this.raw.length > 60) { const a = this.raw.sort((x, y) => x - y); if (a[30] < this.step * .8 && ms - this.asked > 3000) { this.probe(); return 0; } this.raw = []; } }
    const s = globalThis.screen, where = s ? s.width + ',' + s.height + ',' + (s.availLeft | 0) + ',' + globalThis.devicePixelRatio : ''; if (this.where !== where) { const first = this.where === undefined; this.where = where; if (!first) { this.probe(); return 0; } }
    this.every = (steady ? Math.max(1, Math.floor(this.hz / 55)) : 1) + this.extra; const gone = ms - this.last; if (this.every > 1 && gone < (this.every - .5) * this.step) return 0; this.last = ms; this.fps += (1000 / Math.max(gone, 1) - this.fps) * .05;
    const slots = Math.max(1, Math.round(gone / this.step)); this.missed = slots > this.every; const whole = Math.abs(gone - slots * this.step) < this.step * .45 ? slots * this.step : gone; return Math.min(.05, whole / 1000);
  }
  /** share of the full resolution to draw at (each side) */
  scale(dt, min) {
    this.hold -= dt; this.raised += dt; this.late.push(this.missed ? 1 : 0); if (this.late.length > 60) this.late.shift(); const n = this.late.reduce((a, b) => a + b, 0);
    if (n) this.clean = this.calm = 0; else { this.clean = (this.clean || 0) + dt; this.calm += dt; }
    if (n > 6 && this.hold <= 0) {
      if (this.k > min) { if (this.raised < 4) this.up = Math.min(120, this.up * 2.5); this.k = Math.max(min, this.k - (n > 20 ? .125 : .0625)); this.hold = .8; this.late.length = 0; }
      else if (n > 24) { // still too much: perhaps the screen itself has slowed down (saving power); otherwise fewer pictures, but evenly spaced
        const failed = this.t - this.tried < 20000; if (this.t - this.asked > 20000 && !failed) this.probe(); else if ((this.every + 1) * this.step < 35) { this.extra++; this.k = Math.min(1, min + .125); this.wait = failed ? Math.min(120, this.wait * 2.5) : 8; this.calm = 0; } this.hold = 2.5; this.late.length = 0; }
    } else if (this.extra && this.calm > this.wait) { // a heavy moment may be over: try the full rhythm again, less often each time that turns out wrong
      this.extra--; this.k = min; this.clean = this.calm = 0; this.hold = 1; this.late.length = 0; this.tried = this.t;
    } else if (this.clean > this.up && this.k < 1) { this.k = Math.min(1, this.k + .0625); this.clean = 0; this.raised = 0; this.hold = .5; }
    return this.k;
  }
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
