// Mouse and touchpad while driving. The cursor is hidden and held by the page (pointer lock), so movement never runs
// out at the edge of the window. Drag to look, Shift + drag to drive, right button to brake.
const HOLD = .22; // a short click must not take the wheel from the autopilot
const limit = v => Math.max(-160, Math.min(160, v || 0)); // ignore large jumps from pointer lock
export class Mouse {
  on = false; locked = false; lost = -1e9; steer = 0; x = 0; y = 0; drag = null; held = 0;
  /** `released` is called when the browser gives the cursor back, which is what Esc does first */
  constructor(canvas, released) {
    this.canvas = canvas;
    canvas.addEventListener("pointerdown", e => {
      if (!this.on || this.drag) return;
      const touch = e.pointerType === "touch";
      if (!touch && e.button !== 0 && e.button !== 2) return;
      // Decide once per press so a long look never takes over from autopilot.
      const mode = touch ? "look" : e.button === 2 ? "brake" : e.shiftKey ? "drive" : "look";
      this.drag = { id: e.pointerId, mode, touch, x: e.clientX, y: e.clientY };
      this.held = 0;
      if (!this.locked) canvas.setPointerCapture(e.pointerId);
      if (!touch) this.ask();
    });
    canvas.addEventListener("pointermove", e => {
      const drag = this.drag;
      if (!drag || drag.id !== e.pointerId) return;
      if (drag.touch) {
        this.x += (e.clientX - drag.x) * 1.4; this.y += (e.clientY - drag.y) * 1.4;
        drag.x = e.clientX; drag.y = e.clientY;
        return;
      }
      if (!(e.buttons & (drag.mode === "brake" ? 2 : 1))) { this.drag = null; return; }
      const dx = limit(e.movementX);
      if (drag.mode === "look") { this.x += dx; this.y += limit(e.movementY); }
      else this.steer = Math.max(-1, Math.min(1, this.steer - dx * .004));
    });
    const release = e => {
      if (this.drag?.id === e.pointerId) this.drag = null;
    };
    addEventListener("pointerup", release);
    addEventListener("pointercancel", release);
    // Acquiring pointer lock also drops capture, but the drag continues there.
    canvas.addEventListener("lostpointercapture", e => {
      if (document.pointerLockElement !== canvas) release(e);
    });
    addEventListener("blur", () => this.reset());
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    addEventListener("wheel", e => { if (this.on || e.ctrlKey) e.preventDefault(); }, { passive: false }); // no pinch zoom, no swipe back to the previous page
    document.addEventListener("pointerlockchange", () => {
      const now = document.pointerLockElement === canvas, was = this.locked; this.locked = now;
      if (now && !this.on) document.exitPointerLock();
      if (!now && was && this.on) { this.lost = performance.now(); released(); }
    });
  }
  reset() { this.drag = null; this.x = this.y = this.steer = this.held = 0; }
  /** hide the cursor and hold it; call from a click or key press where possible */
  take() { this.on = true; this.reset(); this.ask(); }
  /** hand the cursor back */
  give() { this.on = false; this.reset(); if (document.pointerLockElement) document.exitPointerLock(); }
  ask() { // right after Esc browsers refuse for about a second; the cursor stays invisible through CSS meanwhile
    if (this.locked || !this.on || !this.canvas.requestPointerLock || matchMedia("(pointer: coarse)").matches) return;
    const again = () => { clearTimeout(this.retry); if (!this.tried) { this.tried = true; this.retry = setTimeout(() => this.ask(), 1500); } else this.tried = false; };
    try { this.canvas.requestPointerLock()?.catch?.(again); } catch { /* the next click asks again */ }
  }
  /** once per picture: how far to turn the head, in radians; also counts how long the button is held */
  look(dt) {
    if (this.drag && this.drag.mode !== "look") { this.held += dt; this.steer *= Math.exp(-dt * .5); } else this.steer *= Math.exp(-dt * 6);
    const { x, y } = this;
    this.x = this.y = 0;
    return [x * .0022, y * .0016];
  }
  get looking() { return this.drag?.mode === "look"; }
  get go() { return this.held > HOLD && this.drag?.mode === "drive"; }
  get stop() { return this.held > .08 && this.drag?.mode === "brake"; }
}
