console.log = () => {};
// Runs the spell listener off the main thread so it can never cost a frame.
import { initKWSModule, createKeywordSpotter } from '../vendor/kws/kws.js';
import { loadData } from '../vendor/kws/preloader.js';
let spotter = null, rate = 48000, live = false;
const silence = new Float32Array(1920);

self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') {
      const [gz, bin, meta] = await Promise.all([parts('../vendor/kws/wasm.gz.', 1), parts('../assets/voice/model.', 4), fetch(new URL('../assets/voice/model.json', import.meta.url)).then(r => r.json())]);
      const wasm = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), mod = await initKWSModule(wasm);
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
// the two big files ship in pieces; fetch them side by side and glue them back together
let got = 0; const TOTAL = 16447159;
async function parts(base, n) {
  const all = await Promise.all(Array.from({ length: n }, async (_, i) => {
    const r = await fetch(new URL(base + i, import.meta.url)); if (!r.ok) throw new Error('voice file ' + r.status);
    const b = new Uint8Array(await r.arrayBuffer()); got += b.length; postMessage({ type: 'progress', v: got / TOTAL }); return b; }));
  const out = new Uint8Array(all.reduce((s, b) => s + b.length, 0)); let o = 0; for (const b of all) { out.set(b, o); o += b.length; } return out;
}
