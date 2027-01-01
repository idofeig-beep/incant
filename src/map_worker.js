import { unpack } from './map_unpack.js?47406ae7';
self.onmessage = async (e) => { try { const r = await unpack(e.data); self.postMessage(r, [...new Set(Object.values(r.a).map(a => a.buffer))]); } catch (err) { self.postMessage({ error: String(err) }); } };
