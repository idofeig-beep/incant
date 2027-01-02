console.log = () => {};
// Runs the spell listener off the main thread so it can never cost a frame.
import { initEars, createOnlineRecognizer, OnlineRecognizerTypes, createOnlineRecognizerConfig } from '../vendor/ears/ears.js';
import { loadData } from '../vendor/ears/preloader.js';
import { createEar } from './ear.js?c558b5aa';
let ear = null, lean = null, ways = [], open = 0, rate = 48000, mode = 'hold', bar = 1;
self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') {
      const [wasm, bin] = await Promise.all([parts('../vendor/ears/engine.gz.', 1), parts('../assets/voice/listen.gz.', 2)]);
      const mod = await initEars(wasm), meta = { files: [{ filename: '/encoder.onnx', start: 0, end: 4600657 }, { filename: '/decoder.onnx', start: 4600657, end: 5360486 }, { filename: '/joiner.onnx', start: 5360486, end: 5447115 }, { filename: '/tokens.txt', start: 5447115, end: 5449043 }], remote_package_size: 5449043 };
      loadData({ module: mod, data: bin, metadata: meta });
      const c = createOnlineRecognizerConfig(OnlineRecognizerTypes.Transducer); c.modelConfig.debug = 0; c.enableEndpoint = 0;
      // the words to expect: when a sound could be two things, the one that belongs to a spell wins
      c.decodingMethod = 'modified_beam_search'; c.maxActivePaths = 4; c.hotwordsScore = 1.5; c.hotwordsBuf = 'F AY1 ER0 B AO2 L|F AY1 R B AO2 L|L AY1 T N IH0 NG|M IY1 T IY0 ER0|SH IY1 L D|SH IH1 L D|B L IH1 NG K|F L AY1|HH IY1 L|ER0 AY1 Z|AH0 R AY1 Z|CH EY1 N|S AY1 L AH0 N S|K AA1 P IY0|K L OW1 K|K L AO1 K|K L OW1 AH0 K|IH2 N V IH1 Z AH0 B AH0 L|F R IY1 Z'.split('|').join('\n'); c.hotwordsBufSize = c.hotwordsBuf.length;
      ear = createEar({ recognizer: createOnlineRecognizer(mod, c), spells: m.spells, rate, emit: o => postMessage(o) }); ear.learn(ways); ear.lean(lean); ear.warm(); ear.mode = mode; ear.bar = bar; if (open) ear.start(open); postMessage({ type: 'ready' });
    } else if (m.type === 'rate') { rate = m.rate; if (ear) ear.rate = rate; }
    else if (m.type === 'lean') { lean = m.label; ear?.lean(lean); } else if (m.type === 'learn') { ways = m.ways; ear?.learn(ways); } else if (m.type === 'mode') { mode = m.mode; bar = m.bar; if (ear) { ear.mode = mode; ear.bar = bar; } }
    else if (m.type === 'start') { open = m.press; ear?.start(m.press); } else if (m.type === 'stop') { open = 0; ear?.stop(); }
    else if (m.type === 'audio' && ear) { const n = m.pcm.length / 2; ear.feed(m.pcm.subarray(0, n), m.pcm.subarray(n)); }
  } catch (e) { postMessage({ type: 'error', message: String(e && e.message || e) }); }
};
// The engine and the model ship compressed, in pieces. The browser keeps them, so only the first visit downloads them.
let got = 0; const TOTAL = 7765762, STORE = 'incant-voice-3'; caches?.delete?.('incant-voice-2').catch(() => {});
async function piece(url) {
  let c = null; try { c = await caches.open(STORE); const h = await c.match(url); if (h) return h.arrayBuffer(); } catch { }
  const r = await fetch(url); if (!r.ok) throw new Error('voice file ' + r.status); try { await c?.put(url, r.clone()); } catch { } return r.arrayBuffer();
}
async function parts(base, n) {
  const all = await Promise.all(Array.from({ length: n }, (_, i) => piece(new URL(base + i, import.meta.url).href).then(b => { got += b.byteLength; postMessage({ type: 'progress', v: got / TOTAL }); return b; })));
  return new Response(new Blob(all).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
