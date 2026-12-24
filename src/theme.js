// Music for the opening film. It is written for the film's cuts: two rounds of the film are one round of the music, and the
// end runs into the beginning. tools/theme.py holds the score.
// Browsers keep a page silent until the first click or key press, so where that applies the corner of the picture asks for one.

import { resumePlayback } from "./playback.js";

const $ = s => document.querySelector(s), root = $("#load"), film = $("#film"), button = $("#tune"), label = $("#tune span");
/** seconds: one round of the film, one round of the music, and the lead-in before the music's first beat in the file */
const FILM = 25.8, ROUND = FILM * 2, LEAD = .5;
const saved = (() => { try { return JSON.parse(localStorage.getItem("lapland")) || {}; } catch { return {}; } })();
/** the volumes chosen on the pause screen count here too */
const level = Math.min(1, saved.sound ?? .9) * Math.min(1, (saved.music ?? .6) / .6);
const touch = matchMedia("(pointer: coarse)").matches;

let c, out, music, voice, on = true, over = false, jumped = 0;
const running = () => c?.state === "running";

function show() {
  if (!c || over) return;
  button.hidden = false;
  button.classList.toggle("on", running() && on);
  button.setAttribute("aria-pressed", running() && on);
  label.textContent = !running() ? `${touch ? "Tap" : "Click"} for sound` : on ? "Sound on" : "Sound off";
}
/** start the music at `at` seconds, fading over from whatever plays now */
function play(at, fade) {
  const t = c.currentTime + .03, s = c.createBufferSource(), g = c.createGain();
  s.buffer = music; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + ROUND;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + fade);
  s.connect(g); g.connect(out); s.start(t, LEAD + at % ROUND);
  if (voice) { voice.g.gain.cancelScheduledValues(t); voice.g.gain.setValueAtTime(1, t); voice.g.gain.linearRampToValueAtTime(0, t + fade); voice.s.stop(t + fade + .05); }
  voice = { s, g, t, at }; jumped = performance.now();
}
/** begins as soon as the music has arrived and the browser allows it, in whichever order that happens */
function begin() { if (music && !voice && !over && running()) play(film.paused ? 0 : film.currentTime, 1.2); }
/** a slow line can hold the film up; the music then moves back under the picture */
function follow() {
  if (!voice || over || film.paused || !running() || performance.now() - jumped < 4000) return;
  const now = voice.at + c.currentTime - voice.t, late = ((now - film.currentTime + FILM * 1.5) % FILM + FILM) % FILM - FILM / 2;
  if (Math.abs(late) > .35) play(((now - late) % ROUND + ROUND) % ROUND, .6);
}
/** needs a click or key press */
function wake() { if (c) resumePlayback(c).then(() => { show(); begin(); }).catch(() => {}); }
function toggle() {
  if (!running()) {
    if (c && !on) { on = true; out.gain.setTargetAtTime(level, c.currentTime, .12); }
    return wake();
  }
  if (!on) wake();
  on = !on; out.gain.setTargetAtTime(on ? level : 0, c.currentTime, .12); show();
}
const press = e => {
  if (!c || over || root.classList.contains("ready")) return; // from then on the first press starts the drive, see title.js
  if (e.type === "click") {
    // The sound button handles its own tap. Resuming here as well can cause
    // its click handler to see a running context and immediately mute it.
    if (!button.contains(e.target)) wake();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey || /^(Escape|Tab|Shift|Control|Alt|Meta|CapsLock|F\d+)$/.test(e.key) || e.target === button) return;
  if (e.code === "KeyM" && running()) toggle(); else wake();
};
const away = () => { if (!c || over) return; if (document.hidden) { c.held = running(); c.suspend(); } else if (c.held) c.resume(); };

async function load(shown) {
  if (!level || !(window.AudioContext || window.webkitAudioContext)) return;
  try {
    c = new (window.AudioContext || window.webkitAudioContext)();
    out = c.createGain(); out.gain.value = level; out.connect(c.destination);
    c.addEventListener("statechange", () => { show(); begin(); });
    addEventListener("click", press, true); addEventListener("keydown", press, true); document.addEventListener("visibilitychange", away);
    button.addEventListener("click", e => {
      e.stopPropagation();
      if (e.detail) button.blur();
      toggle();
    });
    film.addEventListener("timeupdate", follow);
    setTimeout(show, 350); // a site the visitor often plays sound on may start by itself; ask only if it did not
    // Register gesture handlers before waiting for the file, especially on slow connections.
    await shown;
    if (over) return;
    const file = await fetch("assets/film/theme.m4a").then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(`theme ${r.status}`)));
    if (over) return;
    music = await c.decodeAudioData(file);
    if (over && !voice) return; begin();
  } catch (e) { console.warn("The opening plays without music:", e.message); if (c) { c.close(); c = null; } button.hidden = true; }
}
function close(after) {
  removeEventListener("click", press, true); removeEventListener("keydown", press, true); document.removeEventListener("visibilitychange", away); film.removeEventListener("timeupdate", follow);
  clearTimeout(close.t); close.t = setTimeout(() => { c?.close().catch(() => {}); c = music = voice = null; }, after * 1000);
}
/** The drive begins (inside the first key press or click): the music carries over the dark title and dies away under the first kilometre, before the car's own music sets in. */
function leave() {
  if (over) return; if (!c) { over = true; return; }
  resumePlayback(c).then(() => {
    if (!c) return; if (!voice && music && on) play(20.6, .25);
    const t = c.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(on ? level : 0, t); out.gain.setTargetAtTime(0, t + 2, 3);
  }).catch(() => {});
  over = true; close(18);
}
/** silence at once, when the game is paused or muted during those first seconds */
function end() { if (!c) return; over = true; out.gain.cancelScheduledValues(c.currentTime); out.gain.setTargetAtTime(0, c.currentTime, .05); close(.4); }

export const theme = { load, leave, end, wake, toggle, /** switched off by the visitor */ get muted() { return !on; }, get waiting() { return !!c && !running(); }, get now() { return { c, voice, music, on, over, at: voice && c ? voice.at + c.currentTime - voice.t : null }; } };
