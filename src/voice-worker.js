console.log = () => {};
// Runs the spell listener off the main thread so it can never cost a frame.
import { initKWSModule, createKeywordSpotter } from '../vendor/kws/kws.js';
import { loadData } from '../vendor/kws/preloader.js';
// Two listeners run side by side. `sure` takes the cleaned signal and only speaks up for a clear match: that casts at once.
// `maybe` takes the raw signal and is generous: it is used when somebody held the button, said something short, and nothing clear was heard.
let sure = null, maybe = null, rate = 48000, live = false, press = 0, guess = null, done = false, quiet = 0, spoke = 0, peakA = .02, peakB = .02;
const silence = new Float32Array(1920);
const level = (p, pk) => { let m = 0; for (let i = 0; i < p.length; i++) { const x = p[i]; if (x !== x) p[i] = 0; else if (x > m) m = x; else if (-x > m) m = -x; } pk = Math.max(m, pk * .985, .012); const g = Math.min(12, .5 / pk); for (let i = 0; i < p.length; i++) { const v = p[i] * g; p[i] = v > 1 ? 1 : v < -1 ? -1 : v; } return [pk, m]; };   // quiet talkers up, shouting down
const flushGuess = () => { if (guess && !done && spoke < 2.6) { postMessage({ type: 'heard', label: guess, press }); done = true; } guess = null; };
self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') {
      const [wasm, bin] = await Promise.all([parts('../vendor/kws/engine.gz.', 1), parts('../assets/voice/listen.gz.', 2)]);
      const mod = await initKWSModule(wasm), meta = {"files": [{"filename": "/encoder.onnx", "start": 0, "end": 4600657}, {"filename": "/decoder.onnx", "start": 4600657, "end": 5360486}, {"filename": "/joiner.onnx", "start": 5360486, "end": 5447115}, {"filename": "/tokens.txt", "start": 5447115, "end": 5449043}], "remote_package_size": 5449043};
      loadData({ module: mod, data: bin, metadata: meta });
      const model = { encoder: 'encoder.onnx', decoder: 'decoder.onnx', joiner: 'joiner.onnx', tokens: 'tokens.txt' };
      sure = createKeywordSpotter(mod, { model, keywords: m.spells, maxActivePaths: 8 });
      maybe = createKeywordSpotter(mod, { model, keywords: m.spells.map(s => ({ ...s, matches: s.matches.map(k => ({ tokens: k.tokens, score: k.score + .7, threshold: k.threshold * .5 })) })), maxActivePaths: 12 });
      for (let i = 0; i < 16; i++) { sure.processAudio(silence, 48000); maybe.processAudio(silence, 48000); }   // warm up
      sure.reset(); maybe.reset(); postMessage({ type: 'ready' });
    } else if (m.type === 'rate') rate = m.rate;
    else if (m.type === 'start') { sure?.reset(); maybe?.reset(); live = true; press = m.press; guess = null; done = false; quiet = spoke = 0; }
    else if (m.type === 'stop') { flushGuess(); live = false; }
    else if (m.type === 'audio' && sure && live) {
      const n = m.pcm.length / 2, a = m.pcm.subarray(0, n), b = m.pcm.subarray(n), dt = n / rate; let lv; [peakA] = level(a, peakA); [peakB, lv] = level(b, peakB);
      if (lv > peakB * .25 && lv > .006) { spoke += dt; quiet = 0; } else quiet += dt;
      let hit = null; for (const h of sure.processAudio(a, rate)) hit = h.label; for (const h of maybe.processAudio(b, rate)) guess = h.label;
      if (hit) { postMessage({ type: 'heard', label: hit, press }); sure.reset(); maybe.reset(); guess = null; spoke = 0; done = false; }
      else if (guess && quiet > .28) { flushGuess(); done = false; spoke = 0; sure.reset(); maybe.reset(); }
      else if (quiet > 1.2) spoke = 0;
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
