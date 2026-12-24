// Shoots the opening film inside the running game, picture by picture, with motion blur.
//   npm run dev
//   node tools/film.mjs            shoots every shot and joins them into public/assets/film
//   node tools/film.mjs --sheet    only the first, middle and last picture of each shot, on one page
//   node tools/film.mjs --join     only joins what has been shot
// Needs playwright-core, a Chromium and ffmpeg, which the game itself does not.
// SEED=number of the take (reindeer never cross the same way twice)
// CHROME=path of the browser, URL=address of the game, FFMPEG=path, OUT=work folder, ONLY=mire,deer
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { chromium } from "playwright-core";

const env = process.env, sheet = process.argv.includes("--sheet"), join = process.argv.includes("--join"), OUT = env.OUT || "film_work", FPS = 30, SUB = 6;
const W = sheet ? 960 : 2560, H = sheet ? 540 : 1440, FF = env.FFMPEG || "ffmpeg", ORDER = ["mire", "deer", "cottage", "igloo", "cabin"];

/** Everything below runs in the page. A shot has a length in seconds, a set-up and a camera: u = 0..1 -> [position, target, field of view]. */
const inPage = () => {
  const L = lapland, st = L.st, R = L.road, mix = (a, b, t) => a + (b - a) * t;
  L.pace.tick = () => 0; // the game no longer draws by itself
  L.post.fu.uFade.value = 1;
  const pt = (i, d, y = 0) => {
    const k = ((Math.round(i) % R.N) + R.N) % R.N, n = (k + 1) % R.N, f = i - Math.round(i);
    const x = mix(R.x[k], R.x[n], f), z = mix(R.z[k], R.z[n], f);
    return [x - R.tz[k] * d, R.y[k] + y, z + R.tx[k] * d];
  };
  const flat = (i, d, y) => { const p = pt(i, d); p[1] = y; return p; };
  const car = (f, s, y) => { const a = st.h; return [st.x - Math.sin(a) * f + Math.cos(a) * s, st.y + y, st.z - Math.cos(a) * f - Math.sin(a) * s]; };
  const run = (s, dt = 1 / 30) => { for (let t = 0; t < s; t += dt) L.step(dt); };
  const start = (i, view, snow, now, v = 16) => { L.set("time", "night"); L.set("snow", snow); L.eye = null; L.set("view", view); L.place(i / R.N); st.auto = true; st.v = v; L.snap(); run(5, .1); L.wx.now = now; run(1.5); };
  const m = (a, b, u) => a.map((v, k) => mix(v, b[k], u));
  let c0 = 0;
  window.SHOTS = {
    mire: { len: 5.2, set: () => { start(9000, "chase", "clear", .05); c0 = st.i; }, cam: u => [pt(c0 + 133, 12.5, mix(1.8, 3.8, u)), pt(c0 + mix(78, 74, u), 1, mix(4.6, 4.9, u)), 38] },
    deer: { len: 5.6, set: () => { start(16040, "chase", "clear", .05, 14); for (let k = 0; k < 900 && st.v > .35; k++) L.step(1 / 30); run(.5); c0 = st.i; }, cam: u => [pt(c0 + mix(34, 31.5, u), mix(3.1, 2.1, u), 1.0), pt(c0 + 4, mix(.2, .7, u), 1.75), 33] },
    cottage: { len: 4.8, still: 3, set: () => start(22336 - 260, "chase", "auto", .34, 8), cam: u => [pt(46 - u * 3.4, -13 - u * 1.5, 1.7), pt(24.5, -33, 3.1), 29] },
    igloo: { len: 5, still: 3, set: () => start(20021 - 250, "chase", "clear", .04, 8), cam: u => [flat(20083 - 2 + u * 2.6, -105 - u * .6, 114.5 + u * .25), flat(20105 + u * 1, -85.2, 117.1), 43] },
    cabin: { len: 5.2, set: () => { start(21120, "cockpit", "heavy", .8, 18); run(1.4); }, cam: u => [car(mix(-.84, -.36, u), .005, mix(1.20, 1.16, u)), car(3, -.07, mix(.93, .97, u)), mix(56, 52, u)] },
  };
  const ease = t => { const e = .12, k = 1 / (1 - e); return t < e ? k * t * t / (2 * e) : t > 1 - e ? 1 - k * (1 - t) * (1 - t) / (2 * e) : k * (t - e / 2); };
  window.aim = (s, t) => { const [a, b, f] = s.cam(ease(Math.min(1, t / s.len))); L.eye = [...a, ...b, f]; };
  const cv = document.querySelector("#c");
  window.picture = async (s, t, sub, w, h, type) => { // the average of `sub` moments between two pictures
    const o = window.o ??= new OffscreenCanvas(w, h), x = window.ox ??= o.getContext("2d", { colorType: "float16" });
    x.imageSmoothingQuality = "high";
    for (let k = 0; k < sub; k++) { aim(s, t + k / sub / 30); L.step(1 / 30 / sub); x.globalAlpha = 1 / (k + 1); x.drawImage(cv, 0, 0, w, h); }
    const b = await o.convertToBlob({ type, quality: .97 }), r = new FileReader(); await new Promise(k => { r.onload = k; r.readAsDataURL(b); }); return r.result.split(",")[1];
  };
};

const names = env.ONLY ? env.ONLY.split(",") : ORDER;
async function shoot() {
  const b = await chromium.launch({ executablePath: env.CHROME, headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const page = await b.newPage({ viewport: { width: W, height: H } });
  // the same seed gives the same take
  await page.addInitScript(s => { Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, +(env.SEED || 1));
  page.on("pageerror", e => console.log("[page]", e.message));
  await page.goto(`${env.URL || "http://localhost:5173"}/?scale=${sheet ? 1 : 1.5}`);
  await page.waitForFunction(() => window.lapland, null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.evaluate(inPage);
  fs.mkdirSync(OUT, { recursive: true });
  for (const n of names) {
    const len = await page.evaluate(n => { const s = SHOTS[n]; s.set(); aim(s, 0); for (let k = 0; k < (s.still || .1) * 30; k++) lapland.step(1 / 30); /* lamps fade up where the camera arrives */ return SHOTS[n].len; }, n), count = Math.round(len * FPS), t0 = Date.now();
    for (let k = 0; k < count; k++) {
      const keep = !sheet || k === 0 || k === count >> 1 || k === count - 1;
      if (!keep) { await page.evaluate(([n, t, s]) => { for (let q = 0; q < s; q++) { aim(SHOTS[n], t + q / s / 30); lapland.step(1 / 30 / s); } }, [n, k / FPS, SUB]); continue; }
      const d = await page.evaluate(([n, t, s, w, h]) => picture(SHOTS[n], t, s, w, h, "image/jpeg"), [n, k / FPS, SUB, W, H]);
      fs.writeFileSync(`${OUT}/${n}_${sheet ? "s" + (k === 0 ? 0 : k === count - 1 ? 2 : 1) : String(k).padStart(4, "0")}.jpg`, Buffer.from(d, "base64"));
    }
    console.log(n, count, "pictures,", ((Date.now() - t0) / 1000).toFixed(0), "s");
  }
  await b.close();
}
/** Each shot fades up from black and down again, so the film loops without a seam. */
function edit(dir) {
  const input = [], parts = [], lens = [];
  ORDER.forEach((n, i) => {
    const len = fs.readdirSync(OUT).filter(f => new RegExp(`^${n}_\\d{4}\\.jpg$`).test(f)).length / FPS;
    lens.push(len); input.push("-framerate", `${FPS}`, "-i", `${OUT}/${n}_%04d.jpg`);
    parts.push(`[${i}]scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv444p10le,fade=t=in:st=0:d=0.42,fade=t=out:st=${(len - .42).toFixed(3)}:d=0.4[v${i}]`);
  });
  const chain = `${parts.join(";")};${ORDER.map((_, i) => `[v${i}]`).join("")}concat=n=${ORDER.length}:v=1`;
  const color = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
  fs.mkdirSync(dir, { recursive: true });
  const make = (file, end, ...codec) => spawnSync(FF, ["-loglevel", "error", "-y", ...input, "-filter_complex", `${chain},${end}[o]`, "-map", "[o]", ...codec, ...color, "-movflags", "+faststart", `${dir}/${file}`], { stdio: "inherit" });
  // The same pictures three times; index.html lists them in this order and the browser takes the first one it can play.
  // AV1 and HEVC have ten bits, which keeps dark skies smooth without grain and makes the files smaller.
  let t = 0; const cuts = lens.map(l => (t += l) - l).map(x => x.toFixed(3)).join(",");
  make("arctic-drive.av1.mp4", "format=yuv420p10le", "-c:v", "libsvtav1", "-preset", "2", "-crf", "34", "-g", "900", "-force_key_frames", cuts, "-svtav1-params", "tune=0");
  make("arctic-drive.hevc.mp4", "format=yuv420p10le", "-c:v", "libx265", "-preset", "slow", "-crf", "27", "-tag:v", "hvc1", "-x265-params", "log-level=error:aq-mode=3:keyint=150");
  make("arctic-drive.mp4", "noise=alls=3:allf=t,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-profile:v", "high", "-crf", "27", "-x264-params", "aq-mode=3:aq-strength=1.0");
  spawnSync(FF, ["-loglevel", "error", "-y", "-ss", "2.6", "-i", `${dir}/arctic-drive.mp4`, "-frames:v", "1", "-vf", "scale=1920:-1", "-q:v", "5", `${dir}/arctic-drive.jpg`], { stdio: "inherit" });
}

if (!join) await shoot();
if (!sheet && !env.ONLY) edit(env.FILM || "public/assets/film"); // the cuts in src/title.js have to match the lengths of the shots
if (sheet) { const f = names.flatMap(n => [0, 1, 2].map(k => `${OUT}/${n}_s${k}.jpg`)); spawnSync(FF, ["-loglevel", "error", "-y", ...f.flatMap(x => ["-i", x]), "-filter_complex", f.map((_, i) => `[${i}]scale=800:-1[v${i}]`).join(";") + ";" + f.map((_, i) => `[v${i}]`).join("") + `xstack=inputs=${f.length}:layout=` + f.map((_, i) => `${["0", "w0", "w0+w0"][i % 3]}_${i < 3 ? 0 : Array(Math.floor(i / 3)).fill("h0").join("+")}`).join("|"), `${OUT}/sheet.jpg`], { stdio: "inherit" }); }
