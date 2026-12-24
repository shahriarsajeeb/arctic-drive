// The opening: a short film shot inside the game plays while the world is built. The name of the game is
// the progress bar. It starts dark and is lit from left to right, like a road sign in approaching headlights.
// Film, captions and light all run on the compositor, so they keep moving while the page itself is busy.

import { theme } from "./theme.js";

const $ = s => document.querySelector(s), root = $("#load"), film = $("#film"), north = $("#north"), story = [...document.querySelectorAll("#story span")];
/** where each shot of the film begins, and where the film ends (seconds) */
const CUTS = [0, 5.2, 10.8, 15.6, 20.6, 25.8], LAST = CUTS[CUTS.length - 1];

// ---------- captions, one per shot -------------------------------------
const lines = story.map((el, i) => {
  const at = s => Math.min(1, s / LAST), a = CUTS[i], b = CUTS[i + 1];
  const k = [[0, 0], [at(a + .5), 0], [at(a + 1.3), 1], [at(b - .7), 1], [at(b - .1), 0], [1, 0]];
  const run = el.animate(k.map(([offset, opacity]) => ({ offset, opacity })), { duration: LAST * 1000, iterations: Infinity });
  run.pause();
  return run;
});
const follow = () => {
  const t = film.currentTime * 1000;
  for (const l of lines) if (Math.abs((l.currentTime % (LAST * 1000)) - t) > 120) l.currentTime = t;
};

// ---------- the light on the name, and the way north --------------------
const rad = Math.PI / 180;
/** hours between sunrise and sunset at midwinter */
const daylight = lat => {
  const d = -23.44 * rad, f = lat * rad, c = (Math.sin(-.833 * rad) - Math.sin(f) * Math.sin(d)) / (Math.cos(f) * Math.cos(d));
  return c >= 1 ? 0 : Math.acos(c) * 24 / Math.PI;
};
let reached = 0;
/** p = 0..1 of the loading work; `over` = seconds the light takes to get there */
function progress(p, over = .35) {
  if (p <= reached) return;
  reached = p;
  root.style.setProperty("--dark", `${(100 * (1 - p)).toFixed(2)}%`);
  root.style.setProperty("--over", `${over}s`);
  const lat = 60.2 + 8.7 * p, h = daylight(lat), min = Math.round(h * 60);
  north.innerHTML = `${lat.toFixed(1)}° N<br>${min ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min of daylight` : "No daylight"}`;
  north.setAttribute("aria-valuenow", Math.round(p * 100));
}

/** stops the film and its download */
function drop() { film.pause(); film.replaceChildren(); film.removeAttribute("src"); film.load(); }

/** resolves when the film is on the screen, or after a moment if it cannot play */
const shown = new Promise(done => {
  const go = () => {
    root.classList.add("on");
    lines.forEach(l => l.play());
    requestAnimationFrame(() => setTimeout(done, 60));
  };
  let once = () => { once = () => {}; go(); };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { film.removeAttribute("autoplay"); drop(); once(); return; } // the poster stays
  if (!film.paused && film.readyState > 2) once();
  film.addEventListener("waiting", () => lines.forEach(l => l.pause()));
  film.addEventListener("playing", () => { once(); follow(); lines.forEach(l => l.play()); });
  film.addEventListener("error", () => { once(); lines.forEach(l => l.play()); });
  film.addEventListener("timeupdate", follow);
  setTimeout(() => once(), 900);
});

/**
 * Resolves when the film is far enough ahead of the picture not to stop any more. On a quick line that is `need` seconds of
 * it. A slow line gets up to `most` seconds of priority before the scene starts loading.
 */
async function ahead(need, most = 15) {
  const t0 = performance.now(), past = () => (performance.now() - t0) / 1000;
  for (; past() < most; await new Promise(k => setTimeout(k, 80))) {
    if (film.error || film.networkState === 3 || !film.currentSrc) return; // no film
    // A blocked autoplay or metadata-only preload must not hold up the game.
    if (film.paused && film.networkState === film.NETWORK_IDLE) return;
    const b = film.buffered, at = film.currentTime, all = film.duration || Infinity;
    let to = 0;
    for (let i = 0; i < b.length; i++) {
      if (b.start(i) <= at + .05 && b.end(i) >= at) { to = b.end(i); break; }
    }
    if (to >= all - .1 || (to > 3 && film.networkState === 1)) return; // 1: the browser has as much as it wants for now
    if (to >= at + need) return;
    if (past() > 3.5) progress(.16 + .08 * to / all, .4);
  }
}

/** Offers to start, and calls `go` inside the first key press, click or tap (browsers only allow sound and a hidden cursor from there). */
function ready(go) {
  progress(1, .5);
  const touch = matchMedia("(pointer: coarse)").matches, since = performance.now();
  $("#begin").textContent = touch ? "Tap to drive" : "Press any key to drive";
  root.classList.add("ready");
  const key = e => { if (e.metaKey || e.ctrlKey || e.altKey || /^(Escape|Tab|Shift|Control|Alt|Meta|CapsLock|F\d+|Audio.*|Media.*)/.test(e.key) || e.target.id === "tune") return; e.preventDefault(); e.stopImmediatePropagation(); start(); };
  const start = () => {
    if (theme.waiting && performance.now() - since < 600) return theme.wake(); // that press was still meant for the sound
    removeEventListener("keydown", key, true); root.removeEventListener("click", start);
    root.classList.add("leave"); // the film goes dark and the name stands alone for a moment
    setTimeout(() => root.classList.add("gone"), 1300);
    setTimeout(() => { drop(); root.remove(); }, 3000);
    go();
  };
  addEventListener("keydown", key, true); root.addEventListener("click", start);
}
function fail(text) { root.classList.remove("ready"); north.textContent = text; }

export const title = { shown, ahead, progress, ready, fail, get at() { return reached; } };
