import { FILE } from './map_data.js';
// the baked map, opened off the main thread when possible
let early = null; export const loadMap = () => early ||= open();   // asked for as soon as this file is read, long before anybody needs it
async function open() {
  const url = new URL('../assets/map/' + FILE, import.meta.url).href;
  try { return await new Promise((ok, no) => { const w = new Worker(new URL('./map_worker.js?a87d7238', import.meta.url), { type: 'module' }); const end = (f, v) => { w.terminate(); f(v); }; w.onmessage = (e) => e.data.error ? end(no, e.data.error) : end(ok, e.data); w.onerror = (e) => end(no, e); w.postMessage(url); }); }
  catch { const { unpack } = await import('./map_unpack.js?47406ae7'); return unpack(url); }
}
if (typeof Worker !== 'undefined' && typeof document !== 'undefined') loadMap().catch(() => { });
