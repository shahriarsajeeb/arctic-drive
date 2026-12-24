// Separate pointer IDs let a thumb steer while the other works the pedals.
export class TouchControls {
  pointers = new Map();
  held = new Set();

  constructor(root, { takeOver, action, wake }) {
    this.root = root;
    this.auto = root.querySelector('[data-action="auto"]');
    this.audio = root.querySelector('[data-action="audio"]');
    this.coarse = matchMedia('(any-pointer: coarse)');
    this.coarse.addEventListener('change', () => this.reset());
    root.addEventListener('contextmenu', e => e.preventDefault());
    root.addEventListener('pointerdown', e => {
      const button = e.target.closest('[data-hold]');
      if (!button || e.button !== 0) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, button);
      button.classList.add('held');
      this.held.add(button.dataset.hold);
      takeOver();
    });
    const release = e => {
      const button = this.pointers.get(e.pointerId);
      if (!button) return;
      this.pointers.delete(e.pointerId);
      if ([...this.pointers.values()].includes(button)) return;
      button.classList.remove('held');
      this.held.delete(button.dataset.hold);
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(event, release);
    root.addEventListener('click', e => {
      const button = e.target.closest('[data-action]');
      if (button) action(button.dataset.action);
    });
    // Touch activation is granted on release. Retry after interruptions even
    // when the only interaction is a thumb on a pedal or a swipe on the road.
    addEventListener('touchend', e => {
      if (!root.hidden && !e.target.closest('[data-action]')) wake();
    }, { passive: true });
    addEventListener('blur', () => this.reset());
    addEventListener('pagehide', () => this.reset());
  }

  reset() {
    for (const button of this.pointers.values()) button.classList.remove('held');
    this.pointers.clear();
    this.held.clear();
  }

  show(visible) {
    if (!visible) this.reset();
    this.root.hidden = !visible;
  }

  update(auto, audible) {
    this.auto.setAttribute('aria-pressed', auto);
    this.audio.setAttribute('aria-pressed', audible);
    this.audio.setAttribute('aria-label', audible ? 'Mute sound' : 'Enable sound');
  }
}
