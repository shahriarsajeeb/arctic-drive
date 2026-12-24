// Mouse and touchpad while driving. The cursor is hidden and held by the page (pointer lock), so movement never runs
// out at the edge of the window. Move: look around. Hold the button: drive, sideways steers. Right button: brake.
const HOLD = .22; // a short click must not take the wheel from the autopilot
export class Mouse {
  on = false; locked = false; lost = -1e9; steer = 0; x = 0; y = 0; buttons = 0; held = 0;
  /** `released` is called when the browser gives the cursor back, which is what Esc does first */
  constructor(canvas, released) {
    this.canvas = canvas;
    canvas.addEventListener("pointerdown", e => { if (!this.on) return; if (e.pointerType === "touch") { this.finger = e.pointerId; this.touch = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); return; } this.press(e.buttons); this.ask(); });
    canvas.addEventListener("pointermove", e => {
      if (!this.on) return;
      if (e.pointerType === "touch") { if (this.touch && this.finger === e.pointerId) { this.x += (e.clientX - this.touch[0]) * 1.4; this.y += (e.clientY - this.touch[1]) * 1.4; this.touch = [e.clientX, e.clientY]; } return; }
      this.press(e.buttons); const lim = v => Math.max(-160, Math.min(160, v || 0)), dx = lim(e.movementX), dy = lim(e.movementY); // browsers now and then report one enormous step
      if (this.buttons & 3) this.steer = Math.max(-1, Math.min(1, this.steer - dx * .004)); else { this.x += dx; this.y += dy; }
    });
    const release = e => {
      if (e.pointerType !== "touch") this.press(e.type === "pointerup" ? e.buttons : 0);
      else if (e.pointerId === this.finger) this.touch = null;
    };
    addEventListener("pointerup", release);
    addEventListener("pointercancel", release);
    addEventListener("blur", () => this.press(0));
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    addEventListener("wheel", e => { if (this.on || e.ctrlKey) e.preventDefault(); }, { passive: false }); // no pinch zoom, no swipe back to the previous page
    document.addEventListener("pointerlockchange", () => {
      const now = document.pointerLockElement === canvas, was = this.locked; this.locked = now;
      if (now && !this.on) document.exitPointerLock();
      if (!now && was && this.on) { this.lost = performance.now(); released(); }
    });
  }
  press(b) { if ((b & 3) && !(this.buttons & 3)) this.held = 0; this.buttons = b; }
  /** hide the cursor and hold it; call from a click or key press where possible */
  take() { this.on = true; this.x = this.y = this.steer = 0; this.press(0); document.body.classList.add("driving"); this.ask(); }
  /** hand the cursor back */
  give() { this.on = false; this.touch = null; this.press(0); document.body.classList.remove("driving"); if (document.pointerLockElement) document.exitPointerLock(); }
  ask() { // right after Esc browsers refuse for about a second; the cursor stays invisible through CSS meanwhile
    if (this.locked || !this.on || !this.canvas.requestPointerLock || matchMedia("(pointer: coarse)").matches) return;
    const again = () => { clearTimeout(this.retry); if (!this.tried) { this.tried = true; this.retry = setTimeout(() => this.ask(), 1500); } else this.tried = false; };
    try { this.canvas.requestPointerLock()?.catch?.(again); } catch { /* the next click asks again */ }
  }
  /** once per picture: how far to turn the head, in radians; also counts how long the button is held */
  look(dt) {
    if (this.buttons & 3) { this.held += dt; this.steer *= Math.exp(-dt * .5); } else this.steer *= Math.exp(-dt * 6);
    const k = 1 - Math.exp(-dt * 24), x = this.x * k, y = this.y * k; this.x -= x; this.y -= y; return [x * .0022, y * .0016];
  }
  get go() { return this.held > HOLD && (this.buttons & 3) === 1; }
  get stop() { return this.held > .08 && !!(this.buttons & 2); }
}
