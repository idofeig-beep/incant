// A very small MQTT client over WebSocket, connected to several free public relays at once.
// It only carries the lobby list and the handshake between players. The game itself is player to player.
const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://broker-cn.emqx.io:8084/mqtt'];
const enc = new TextEncoder(), dec = new TextDecoder();
const str = s => { const b = enc.encode(s), o = new Uint8Array(b.length + 2); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; };
function packet(h, ...parts) { let n = 0; for (const p of parts) n += p.length; const len = []; let l = n; do { let b = l & 127; l >>= 7; if (l) b |= 128; len.push(b); } while (l); const o = new Uint8Array(1 + len.length + n); o[0] = h; o.set(len, 1); let i = 1 + len.length; for (const p of parts) { o.set(p, i); i += p.length; } return o; }
export function createRelay({ local = false } = {}) {
  const r = { connected: 0, onState: null }, subs = new Map(), socks = []; let pid = 1;
  const seen = new Map();
  const deliver = (topic, text) => {
    // the same message arrives once per relay: keep the first copy
    const k = topic + text, now = Date.now(); if (seen.has(k)) return; seen.set(k, now); if (seen.size > 400) for (const [a, t] of seen) if (now - t > 8000) seen.delete(a);
    let m; try { m = JSON.parse(text); } catch { return; } if (!m || typeof m !== 'object') return;
    for (const [f, fn] of subs) if (f === topic || (f.endsWith('/+') && topic.startsWith(f.slice(0, -1)) && !topic.slice(f.length - 1).includes('/'))) fn(m, topic);
  };
  if (local) { const bc = new BroadcastChannel('incant-test'); bc.onmessage = e => deliver(e.data[0], e.data[1]); socks.push({ send: (t, s) => bc.postMessage([t, s]), sub() {}, unsub() {} }); r.connected = 1; }
  else for (const url of RELAYS) open(url);
  function open(url) {
    let ws, alive, ping, wait = 800, buf = new Uint8Array(0); const s = { ok: false, send(t, m) { if (s.ok) ws.send(packet(0x30, str(t), enc.encode(m))); }, sub(f) { if (s.ok) { const id = pid = pid % 60000 + 1; ws.send(packet(0x82, new Uint8Array([id >> 8, id & 255]), str(f), new Uint8Array([0]))); } }, unsub(f) { if (s.ok) { const id = pid = pid % 60000 + 1; ws.send(packet(0xa2, new Uint8Array([id >> 8, id & 255]), str(f))); } } }; socks.push(s);
    const state = ok => { if (ok === s.ok) return; s.ok = ok; r.connected += ok ? 1 : -1; r.onState?.(r.connected); };
    const go = () => {
      try { ws = new WebSocket(url, 'mqtt'); } catch { return; } ws.binaryType = 'arraybuffer'; const give = setTimeout(() => ws.close(), 9000);
      ws.onopen = () => ws.send(packet(0x10, str('MQTT'), new Uint8Array([4, 2, 0, 30]), str('inc' + Math.random().toString(36).slice(2, 14))));
      ws.onmessage = e => {
        const a = new Uint8Array(e.data), j = new Uint8Array(buf.length + a.length); j.set(buf); j.set(a, buf.length); buf = j; alive = Date.now();
        for (;;) { let i = 1, n = 0, sh = 0, b; if (buf.length < 2) return; do { if (i >= buf.length) return; b = buf[i++]; n |= (b & 127) << sh; sh += 7; } while (b & 128); if (buf.length < i + n) return; const t = buf[0] >> 4, q = buf[0] >> 1 & 3, p = buf.subarray(i, i + n); buf = buf.slice(i + n);
          if (t === 2 && p[1] === 0) { clearTimeout(give); wait = 800; state(true); for (const f of subs.keys()) s.sub(f); ping = setInterval(() => { if (Date.now() - alive > 50000) ws.close(); else ws.send(new Uint8Array([0xc0, 0])); }, 20000); }
          else if (t === 3) { const tl = p[0] << 8 | p[1]; if (n < 24000) deliver(dec.decode(p.subarray(2, 2 + tl)), dec.decode(p.subarray(2 + tl + (q ? 2 : 0)))); } }
      };
      ws.onclose = () => { clearTimeout(give); clearInterval(ping); buf = new Uint8Array(0); state(false); setTimeout(go, wait + Math.random() * 400); wait = Math.min(15000, wait * 1.8); };
    }; go();
  }
  r.publish = (topic, obj) => { const t = JSON.stringify(obj); for (const s of socks) s.send(topic, t); };
  r.subscribe = (f, fn) => { subs.set(f, fn); for (const s of socks) s.sub(f); }; r.unsubscribe = f => { subs.delete(f); for (const s of socks) s.unsub(f); };
  return r;
}
