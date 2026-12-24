// Pause screen: the picture stays visible behind it, so every setting shows its effect at once.
const KEYS = [['W A S D', 'Drive (arrows work too)'], ['Space', 'Brake'], ['Hold S', 'Reverse, when stopped'], ['P', 'Autopilot'], ['H', 'Hand control'], ['C', 'Camera'], ['T', 'Time of day'], ['L', 'High beam'], ['V', 'Wipers'], ['N', 'Snowfall'], ['M', 'Sound'], ['F', 'Frames per second'], ['Drag', 'Look around'], ['Shift + click', 'Hold to drive. Move sideways to steer'], ['Right click', 'Brake'], ['Esc', 'Pause and resume']];
import { PAINTS } from './paint.js';
const ROWS = [
  ['go', 'Drive from', [['village', 'Lake village'], ['shore', 'Lake shore'], ['strait', 'Strait bridge'], ['heath', 'Pine heath'], ['cafe', 'Café and chargers'], ['mire', 'Open mire'], ['river', 'River valley'], ['church', 'Church village'], ['birch', 'Birch slopes'], ['fell', 'Open fell'], ['igloos', 'Glass igloos'], ['hills', 'Spruce hills']]],
  ['time', 'Time of day', [['night', 'Midnight'], ['blue', 'Blue hour']]],
  ['view', 'Camera', [['cockpit', 'Cockpit'], ['chase', 'Outside'], ['scenic', 'Scenic']]],
  ['paint', 'Paint', Object.entries(PAINTS).map(([k, p]) => [k, p.name])],
  ['auto', 'Driving', [[true, 'Autopilot'], [false, 'Manual']]],
  ['assist', 'Steering assist', [[true, 'On'], [false, 'Off']]],
  ['hands', 'Hand control', [[false, 'Off'], [true, 'On']], 'Uses your camera. Two fists steer, open palms brake, hands down returns to autopilot. The picture never leaves this computer.'],
  ['snow', 'Snowfall', [['auto', 'Changing'], ['heavy', 'Heavy'], ['clear', 'Clear']]],
  ['beam', 'High beam', [[true, 'Automatic'], [false, 'Off']]],
  ['wipers', 'Wipers', [['auto', 'Automatic'], ['on', 'On'], ['off', 'Off']]],
  ['sound', 'Sound', 0], ['music', 'Music', 0],
  ['sharp', 'Picture', [['auto', 'Automatic'], ['high', 'Sharp'], ['low', 'Fast']]],
  ['rate', 'Frame rate', [['steady', 'Steady 60'], ['max', 'Screen maximum']]],   // only offered on screens faster than 60 Hz
];
export class Menu {
  constructor(root, get, set, toggle) {
    this.root = root; this.get = get; this.open = false; this.toggle = toggle; const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
    const main = el('div', 'main'), h = el('h2', '', 'Paused'); h.id = 'ph'; this.go = el('button', 'go', 'Continue driving'); this.go.onclick = () => toggle(false); main.append(h, this.go); this.sync = [];
    for (const [k, label, opts, note] of ROWS) {
      const row = el('div', 'row'), l = el('span', 'lab', label), v = el('div', 'val'); l.id = 'l_' + k; v.setAttribute('role', 'group'); v.setAttribute('aria-labelledby', l.id);
      if (opts) { const bs = opts.map(([val, t]) => { const b = el('button', '', t); b.onclick = () => { set(k, val); this.refresh(); }; v.append(b); return [val, b]; }); this.sync.push(() => bs.forEach(([val, b]) => b.setAttribute('aria-pressed', get(k) === val))); }
      else { const s = el('input'); s.type = 'range'; s.min = 0; s.max = 100; s.setAttribute('aria-labelledby', l.id); s.oninput = () => { set(k, s.value / 100); s.style.setProperty('--p', s.value + '%'); }; v.append(s); this.sync.push(() => { s.value = Math.round(get(k) * 100); s.style.setProperty('--p', s.value + '%'); }); }
      if (k === 'go') row.classList.add('many'); if (k === 'rate') this.sync.push(() => row.style.display = get('hz') > 75 ? '' : 'none'); row.append(l, v); if (note) row.append(el('p', '', note)); main.append(row);
    }
    const side = el('div', 'side'), dl = el('dl'); side.append(el('h3', '', 'Controls')); for (const [k, t] of KEYS) dl.append(el('dt', '', k), el('dd', '', t)); side.append(dl); const a = el('a', 'credits', 'Credits'); a.href = 'credits.html'; a.target = '_blank'; a.rel = 'noopener'; side.append(a); root.append(main, side);
  }
  refresh() { this.sync.forEach(f => f()); }
  show(on) { this.open = on; this.root.hidden = !on; if (on) { this.refresh(); this.root.scrollTop = 0; this.go.focus({ preventScroll: true }); } }
}
