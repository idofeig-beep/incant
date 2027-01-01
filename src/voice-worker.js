console.log = () => {};
// Runs the spell listener off the main thread so it can never cost a frame.
import { initKWSModule, createKeywordSpotter } from '../vendor/kws/kws.js';
import { loadData } from '../vendor/kws/preloader.js';
let spotter = null, rate = 48000, live = false;
const silence = new Float32Array(1920);

self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') {
      const [wasm, bin] = await Promise.all([parts('../vendor/kws/engine.gz.', 1), parts('../assets/voice/listen.gz.', 2)]);
      const mod = await initKWSModule(wasm), meta = {"files": [{"filename": "/encoder.onnx", "start": 0, "end": 4600657}, {"filename": "/decoder.onnx", "start": 4600657, "end": 5360486}, {"filename": "/joiner.onnx", "start": 5360486, "end": 5447115}, {"filename": "/tokens.txt", "start": 5447115, "end": 5449043}], "remote_package_size": 5449043};
      loadData({ module: mod, data: bin, metadata: meta });
      spotter = createKeywordSpotter(mod, {
        model: { encoder: 'encoder.onnx', decoder: 'decoder.onnx', joiner: 'joiner.onnx', tokens: 'tokens.txt' },
        keywords: m.spells, maxActivePaths: 6 });
      // warm up, so the first real word is not slow
      for (let i = 0; i < 20; i++) spotter.processAudio(silence, 48000);
      spotter.reset();
      postMessage({ type: 'ready' });
    } else if (m.type === 'rate') rate = m.rate;
    else if (m.type === 'start') { spotter?.reset(); live = true; }
    else if (m.type === 'stop') { live = false; }
    else if (m.type === 'audio' && spotter && live) {
      const p = m.pcm; for (let i = 0; i < p.length; i++) { const x = p[i]; p[i] = x > 1 ? 1 : x < -1 ? -1 : x || 0; }   // shouting clips the mic
      for (const h of spotter.processAudio(m.pcm, rate)) postMessage({ type: 'heard', label: h.label, press: m.press });
    }
  } catch (e) { postMessage({ type: 'error', message: String(e && e.message || e) }); }
};
// The engine and the model ship compressed, in pieces. The browser keeps them, so only the first visit downloads them.
let got = 0; const TOTAL = 7527709, STORE = 'incant-voice-2';
async function piece(url) {
  let c = null; try { c = await caches.open(STORE); const h = await c.match(url); if (h) return h.arrayBuffer(); } catch { }
  const r = await fetch(url); if (!r.ok) throw new Error('voice file ' + r.status); try { await c?.put(url, r.clone()); } catch { } return r.arrayBuffer();
}
async function parts(base, n) {
  const all = await Promise.all(Array.from({ length: n }, (_, i) => piece(new URL(base + i, import.meta.url).href).then(b => { got += b.byteLength; postMessage({ type: 'progress', v: got / TOTAL }); return b; })));
  return new Response(new Blob(all).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
