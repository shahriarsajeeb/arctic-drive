// Hand tracking runs here, off the main thread. Frames stay on this computer: everything it needs is in this folder.
// The library also posts usage statistics to Google once a minute. Nothing here may talk to another server, so those calls are refused.
const localFetch = self.fetch.bind(self), here = u => { const x = new URL(u && u.url || u, self.location.href); return x.origin === self.location.origin || x.protocol === 'blob:' || x.protocol === 'data:'; };
self.fetch = (u, o) => here(u) ? localFetch(u, o) : Promise.resolve(new Response(null, { status: 403 }));
self.exports = {}; self.module = { exports: self.exports }; importScripts('vision_bundle.js');
const { HandLandmarker } = self.module.exports.HandLandmarker ? self.module.exports : self.exports, url = f => new URL(f, self.location.href).href; let lm;
onmessage = async e => {
  const m = e.data;
  if (m.type === 'init') {
    const make = delegate => HandLandmarker.createFromOptions({ wasmLoaderPath: url('vision_wasm_internal.js'), wasmBinaryPath: url('vision_wasm_internal.wasm') }, { baseOptions: { modelAssetPath: url('hand_landmarker.task'), delegate }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minTrackingConfidence: .5 });
    try { lm = await make('GPU').catch(() => make('CPU')); postMessage({ type: 'ready' }); } catch (err) { postMessage({ type: 'error', message: String(err && err.message || err) }); }
  } else if (m.type === 'frame') {
    let hands = []; try { hands = lm.detectForVideo(m.image, m.t).landmarks.map(h => h.map(p => [p.x, p.y, p.z])); } catch (err) { postMessage({ type: 'error', message: String(err && err.message || err) }); }
    m.image.close(); postMessage({ type: 'hands', hands, t: m.t });
  }
};
