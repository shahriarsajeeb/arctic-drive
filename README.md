# Arctic Drive

**[Play Arctic Drive at arcticdrive.becodemy.com](https://arcticdrive.becodemy.com/)**

**[Watch the cinematic intro with sound · 1440p · 26 seconds](https://arcticdrive.becodemy.com/assets/film/arctic-drive-intro.mp4)**

[![Silent preview of Arctic Drive. Click to watch the full cinematic with sound.](docs/arctic-drive-intro.webp)](https://arcticdrive.becodemy.com/assets/film/arctic-drive-intro.mp4)

## Play on a phone

Choose **Tap for sound** during the intro, then tap the title screen when the game is ready. Hold **Drive** with your right thumb and steer with the left or right arrow. Hold **Brake** to stop and keep holding to reverse. Swipe the road to look around.

The top buttons open settings, toggle **Auto**, switch cameras and control sound. If a call interrupts the audio, tap the speaker to resume it.

## Run locally

    npm ci
    npm run dev      # preview
    npm run build    # static site in dist/

## Controls

| Key | Action |
| --- | --- |
| Esc | Pause and settings (time of day, steering help, snow, lights, wipers, paint, sound, picture, frame rate) |
| C | Cockpit, third person, scenic autopilot |
| W A S D / arrows, Space | Drive, brake. Hold S from a standstill to reverse |
| T | Midnight or blue hour |
| H | Hand control through the webcam |
| P | Autopilot |
| L | High beam (off by default, dips automatically for oncoming cars when enabled) |
| V | Wipers: auto, on, off |
| N | Snow: auto, heavy, clear |
| M | Sound |
| F | Show or hide the frames per second |
| Click and drag on a mouse or touchpad | Look around |
| Shift + hold the left mouse button | Drive. Move sideways to steer |
| Right button (two fingers on a touchpad) | Brake. Keep holding from a standstill to reverse |

The cursor is visible only in the Esc menu. Moving the mouse without pressing a button leaves the camera alone. The code is in `src/mouse.js`.

## The opening

While the game loads, a 26 second film plays that was shot inside the game itself. The name is the progress bar: it starts dark and is lit from left to right. When everything is loaded, the first key press or click starts the drive.

**Music.** Browsers keep a page silent until the visitor clicks or presses a key. The corner therefore says "Click for sound" while the game loads, and any click or key then starts the music in step with the picture. It carries over the start and fades out before the music in the car begins. The volumes from the Esc menu apply, and 0 means the opening stays silent. `src/theme.js` plays it, `tools/theme.py` holds the score.

**Three versions of the film.** `index.html` lists the same 774 pictures as AV1 (4.8 MB), HEVC (5.9 MB) and H.264 (8.4 MB). Each browser downloads only the first one it can play.

`src/title.js` holds the opening and `index.html` its captions. `tools/film.mjs` shoots the film again, for example after the scenery has changed.

## The route

One 22 km loop, about 20 minutes on autopilot. The place is invented, but each stretch follows the real geography around Inari and Utsjoki. The tree line, for example, sits where birch gives way to bare fell.

| Stretch | What you pass |
| --- | --- |
| Rantakylä | Lake village: red cottages, saunas, boat sheds, fishing shelters on the ice |
| Lake shore and Salmen silta | Open ice beside the road, then a cable-stayed bridge over the strait |
| Pine heath | Tall old pine forest |
| Kahvila Outa | Café with seven chargers. Turn in, park by a post and the car charges |
| Outa mire | Open bog, reindeer fences, stunted trees |
| Outajoki | River valley, church village with a shop, bridge over open rapids |
| Birch slopes and Susitunturi | Mountain birch, then bare windswept fell with a viewpoint |
| Tunturilampi | Lodge and 22 glass igloos above a small lake |
| Spruce hills | Rolling forest with snow-loaded spruces |

Jump to any of them with **Esc, Drive from**. The autopilot keeps to local speed limits, stops for reindeer and finds its own way out of a parking area.

## Reindeer

Herds of 7 to 14 live at nine places along the loop. They dig for lichen, wander, rest, look up when a car comes and make room for it. At five of the places part of the herd crosses the road in file. The autopilot and the other cars wait for them, and the car also brakes by itself when you drive.

The animal is built by `tools/build_reindeer.py` (Blender), `src/deer.js` moves its body and `src/herd.js` decides what each one does. The places, herd sizes and crossings are the `SPOTS` list at the top of `src/herd.js`.

## Smoothness

On fast screens the game draws every second refresh, which gives a steady 60 pictures a second on a 120 Hz display. **Esc, Frame rate, Screen maximum** draws every refresh instead (the row only appears on screens faster than 75 Hz). If the graphics chip cannot keep up, the resolution drops a little and comes back later. If even that is not enough, it draws a steady 30 for a while and soon tries 60 again. Set Picture to Sharp or Fast to keep it fixed. The logic is in `src/pace.js`.

## Paint

White, silver, black, deep blue and ultra red, in the Paint row of the Esc menu. The choice is kept in the browser and used again next time.

The colours are defined in `src/paint.js`. All five share one physically based material, so a change only blends its values and never reloads or recompiles anything.

**Hand control.** Hold two fists up as if on a steering wheel to drive, and tilt them to steer. Open palms brake. Lower your hands and the autopilot takes over. The tracking runs on your own computer: the model is served from `public/hands/` and no video leaves the browser. The library's own usage statistics (sent to Google by default) are blocked in `public/hands/worker.js`. The camera needs `localhost` or https.

URL options: `?from=village|shore|strait|heath|cafe|mire|river|church|birch|fell|igloos|hills`, `?at=0..1` start point on the loop, `?view=cockpit|chase|scenic`, `?time=night|blue`, `?paint=white|silver|black|blue|red`, `?scale=` fixed render scale.
Asset credits are in `public/CREDITS.md`, and for visitors in `public/credits.html` (linked from the Esc menu). The car model and the star data require that credit, so keep both when you publish. `tools/` holds the Blender and Python scripts that built the assets.

**Rebuilding the car.** `tools/cabin_uv.py` groups the parts and unwraps the cabin, `cabin_bake.py` path-traces the seven light maps, `pack_lightmaps.py` cleans and packs them, `export_car.py` writes the model. `pack_body.mjs` packs the painted panels separately and at higher quality, because reflections show every bump. It needs `@gltf-transform/core`, `/extensions`, `/functions` and `meshoptimizer`, which the game itself does not.

## Publishing

The public site is [arcticdrive.becodemy.com](https://arcticdrive.becodemy.com/). Cloudflare Pages uses Direct Upload. A push to GitHub alone does not release a new version.

From a clean checkout of the latest GitHub `master`, with Node 22.12+ and a Cloudflare login with Pages access, run these commands from the repository root so Wrangler includes the film Function.

    npm ci
    node --test
    npm run build
    npx wrangler pages deploy dist --project-name arctic-drive --branch master

The build reports the size of `dist/` and checks the Pages Free plan limits of 20,000 files and 25 MiB per file. The printout includes the routing and header files. No R2 bucket is needed. After rebuilding a large model, run `node tools/pack.mjs` to restore its lossless compression.

- The HTML revalidates on every visit. Vite gives JavaScript bundles content hashes and a one-year cache lifetime. Static assets and hand tracking files cache for one day. Change the URL when replacing a stable asset that must update immediately.
- The browser selects one full-resolution film. The Pages Function in `functions/assets/film/` handles single byte ranges for video playback. Keep `public/_routes.json` in sync with the three game videos and the standalone README video. Only those MP4 requests count toward the Functions quota.
- Verify a release with `curl --range 0-1 https://arcticdrive.becodemy.com/assets/film/arctic-drive.mp4 -o /dev/null -D -`. Expect HTTP 206 and a two-byte response. Test the actual Pages deployment because Vite preview does not run Pages Functions or apply `_headers`.
- Use HTTPS for the camera. The hand model, worker and WebAssembly load only after hand control is enabled.
