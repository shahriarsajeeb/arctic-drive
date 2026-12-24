// Steering with your hands in the air: hold an imaginary wheel in front of the camera and turn it.
//   two fists: drive and steer     open palms: brake     hands down: autopilot takes over
const LINKS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
const dist = (a, b, r) => Math.hypot((a[0] - b[0]) * r, a[1] - b[1]);
/** One hand: mirrored centre of the palm and how open it is (0 fist, 1 flat). r = image aspect ratio. */
export function readHand(h, r) {
  const palm = [0, 5, 9, 13, 17].reduce((s, i) => [s[0] + h[i][0] / 5, s[1] + h[i][1] / 5], [0, 0]), size = dist(h[0], h[9], r) + 1e-6;
  const reach = [8, 12, 16, 20].reduce((s, i) => s + dist(h[i], h[0], r), 0) / 4 / size, curl = [8, 12, 16, 20].reduce((s, i) => s + (dist(h[i], h[0], r) > dist(h[i - 2], h[0], r) * 1.05 ? .25 : 0), 0);
  return { x: 1 - palm[0], y: palm[1], open: Math.min(1, Math.max(0, (reach - 1.15) / .45)) * .5 + curl * .5 };
}
/** Two hands to a wheel angle in degrees, clockwise positive as the driver sees it. */
export function wheelAngle(a, b, r) { const [l, q] = a.x < b.x ? [a, b] : [b, a]; return Math.atan2(q.y - l.y, (q.x - l.x) * r) * 180 / Math.PI; }

export class Hands {
  constructor(box) { this.box = box; this.cv = box.querySelector('canvas'); this.x = this.cv.getContext('2d'); this.note = box.querySelector('p'); this.on = false; this.reset(); }
  reset() { this.steer = 0; this.brake = 0; this.live = false; this.seen = 0; this.ang = 0; this.open = 0; }
  say(t) { if (this.note.textContent !== t) this.note.textContent = t; }
  async start() {
    if (this.on) return true; this.on = true; this.reset(); this.box.hidden = false; this.say('Starting the camera');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'Unsupported' });
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false });
      if (!this.on) return this.stop(), false; const v = this.v = document.createElement('video'); v.muted = v.playsInline = true; v.srcObject = this.stream; await v.play(); this.say('Loading hand tracking');
      const w = this.w = new Worker('hands/worker.js'); await new Promise((ok, no) => { w.onmessage = e => e.data.type === 'ready' ? ok() : no(new Error(e.data.message)); w.onerror = e => no(new Error(e.message)); w.postMessage({ type: 'init' }); });
      if (!this.on) return false; w.onmessage = e => { this.busy = false; if (e.data.type === 'hands') this.read(e.data.hands); else console.warn('hand tracking:', e.data.message); }; this.loop(); return true;
    } catch (e) {
      const why = { NotAllowedError: 'Camera access is blocked. Allow it in the browser, then try again.', NotFoundError: 'No camera found.', NotReadableError: 'The camera is in use by another app.', Unsupported: 'This window has no camera access. Open the page in Chrome or Safari.' }[e.name] || 'Hand tracking could not start.';
      console.warn('hand control:', e.name, e.message); this.stop(true); this.say(why); clearTimeout(this.tm); this.tm = setTimeout(() => { if (!this.on) this.box.hidden = true; }, 7000); return false;
    }
  }
  stop(keep) { this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.w?.terminate(); this.w = this.v = this.stream = null; this.busy = false; this.reset(); this.x.clearRect(0, 0, this.cv.width, this.cv.height); if (!keep) this.box.hidden = true; }
  loop() {
    if (!this.on) return; const v = this.v; requestAnimationFrame(() => this.loop());
    if (this.busy || v.readyState < 2 || v.currentTime === this.vt) return; this.vt = v.currentTime; this.busy = true; const t = performance.now(); createImageBitmap(v).then(image => { if (this.w) this.w.postMessage({ type: 'frame', image, t }, [image]); else image.close(); }, () => this.busy = false);
  }
  read(hs) {
    const now = performance.now(), dt = Math.min(.2, (now - (this.t || now)) / 1000), r = this.v ? this.v.videoWidth / this.v.videoHeight : 4 / 3, q = hs.map(h => readHand(h, r)); this.t = now; this.raw = hs; this.count = q.length;
    if (q.length === 2 && Math.abs(q[0].x - q[1].x) > .08) {
      this.seen = now; this.live = true; const a = wheelAngle(q[0], q[1], r), k = 1 - Math.exp(-dt * (Math.abs(a - this.ang) > 14 ? 16 : 8)); this.ang += (a - this.ang) * k; this.open += (Math.min(q[0].open, q[1].open) - this.open) * (1 - Math.exp(-dt * 9));
      const d = Math.max(0, Math.abs(this.ang) - 4) / 46; this.steer = -Math.sign(this.ang) * Math.min(1, d) ** 1.25; this.brake = Math.min(1, Math.max(0, (this.open - .55) / .3));
    } else if (now - this.seen > 1200) { this.live = false; this.steer = 0; this.brake = 0; }
    this.say(this.live ? (this.brake > .3 ? 'Braking' : Math.abs(this.steer) > .04 ? (this.steer > 0 ? 'Turning left' : 'Turning right') : 'Driving') : q.length === 1 ? 'Show both hands' : 'Hold an imaginary wheel'); this.draw(q);
  }
  draw(q) {
    const x = this.x, W = this.cv.width, H = this.cv.height; x.clearRect(0, 0, W, H); x.save(); x.translate(W, 0); x.scale(-1, 1); x.globalAlpha = .5; if (this.v) x.drawImage(this.v, 0, 0, W, H); x.globalAlpha = 1; x.lineWidth = 3; x.lineJoin = x.lineCap = 'round';
    for (const h of this.raw) { x.strokeStyle = '#dfe7ec'; for (const l of LINKS) { x.beginPath(); l.forEach((i, k) => x[k ? 'lineTo' : 'moveTo'](h[i][0] * W, h[i][1] * H)); x.stroke(); } } x.restore();
    if (q.length === 2) { const cx = (q[0].x + q[1].x) / 2 * W, cy = (q[0].y + q[1].y) / 2 * H, R = Math.hypot((q[0].x - q[1].x) * W, (q[0].y - q[1].y) * H) / 2; x.strokeStyle = this.brake > .3 ? '#e2674f' : '#7fb2e6'; x.lineWidth = 4; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke(); }
  }
}
