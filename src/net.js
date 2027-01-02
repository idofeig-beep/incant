// Lobbies, matchmaking and the player-to-player mesh (up to 8). Each pair of players has a direct WebRTC link carrying
// movement (fast, may drop), events (reliable) and voice. Everything that arrives from others is checked before use.
import { createRelay } from './mqtt.js';
const V = 'incant1', MAX = 8, ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }];
export const MODES = ['free', 'soul', 'waves'];
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b & 31]).join('');
export const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g, '').trim().slice(0, n);
const num = (x, a, b, d = 0) => Number.isFinite(x = +x) ? Math.max(a, Math.min(b, x)) : d, isId = s => typeof s === 'string' && /^[A-Z2-9]{4,12}$/.test(s);

export function createNet({ local = false } = {}) {
  const me = rid(10), relay = createRelay({ local }), n = { me, relay, lobby: null, peers: new Map(), lobbies: new Map(), status: '', on: {}, profile: {}, track: null };
  const emit = (e, ...a) => n.on[e]?.(...a); let members = [], beat = 0, lastOut = 0, searching = false, joining = null, watching = false, version = 5;
  relay.onState = c => emit('relay', c);
  relay.subscribe(`${V}/p/${me}`, signal);

  // ---- the live lobby list
  const onLobby = m => { if (!isId(m.id) || !isId(m.host) || m.v !== version) return; if (m.gone) { if (n.lobbies.get(m.id)?.host === m.host) { n.lobbies.delete(m.id); emit('lobbies'); } return; } const o = n.lobbies.get(m.id), l = { id: m.id, host: m.host, name: clean(m.name, 24) || 'Unnamed', n: num(m.n, 1, MAX, 1) | 0, max: num(m.max, 2, MAX, MAX) | 0, quick: !!m.quick, mode: MODES.includes(m.mode) ? m.mode : 'free', size: num(m.size, 1, 4, 2) | 0, on: !!m.on, seen: performance.now() }; n.lobbies.set(m.id, l); if (n.lobbies.size > 200) n.lobbies.delete(n.lobbies.keys().next().value); if (!o || o.n !== l.n || o.name !== l.name || o.mode !== l.mode || o.on !== l.on) emit('lobbies'); };
  n.watch = on => { if (on === watching) return; watching = on; if (on) { relay.subscribe(`${V}/lobbies/+`, onLobby); relay.publish(`${V}/who`, { t: Date.now(), r: rid(4) }); } else if (!searching) relay.unsubscribe(`${V}/lobbies/+`); };
  const announce = (gone = false) => { const L = n.lobby; if (L && L.host === me && !L.private) relay.publish(`${V}/lobbies/${L.id}`, gone ? { v: version, id: L.id, host: me, gone: 1, t: Date.now() } : { v: version, id: L.id, host: me, name: L.name, n: members.length, max: L.max, quick: L.quick ? 1 : 0, mode: L.mode, size: L.size, on: L.on ? 1 : 0, t: Date.now() }); };
  // hosts answer at once when someone opens the list, and repeat twice a second
  relay.subscribe(`${V}/who`, () => setTimeout(announce, Math.random() * 60));
  setInterval(() => {   // matchmaking heart: four checks a second
    const now = performance.now(); let ch = false; for (const [k, l] of n.lobbies) if (now - l.seen > 2600) { n.lobbies.delete(k); ch = true; } if (ch) emit('lobbies');
    if (++beat % 2 === 0) announce(); if (searching) matchmake(now);
    if (now - lastOut > 1500) { lastOut = now; send({ k: 'hi' }); }   // still here, even with the tab in the background
    for (const p of n.peers.values()) { if (!p.open && now - p.born > 14000) { drop(p, 'could not connect'); } else if (p.open && now - p.heard > 12000) drop(p, 'lost'); }
  }, 250);

  // ---- create / join / quick join
  n.create = ({ name, isPrivate = false, max = MAX, quick = false, mode = 'free', fill = false, size = 2 } = {}) => { if (mode === 'soul') max = size * 2; n.leave(true); n.lobby = { id: rid(5), host: me, name: clean(name, 24) || `${n.profile.name || 'Wizard'}'s field`, private: isPrivate, max: num(max, 2, MAX, MAX) | 0, quick, mode, fill, size, started: quick }; members = [me]; announce(); emit('lobby', n.lobby); return n.lobby; };
  n.join = (id, host) => new Promise(res => {
    id = String(id || '').toUpperCase().trim(); if (!isId(id)) return res('That code does not look right.'); n.leave(true);
    const done = r => { if (!joining) return; clearInterval(joining.iv); joining = null; res(r); }; let tries = 0; const ask = () => { if (++tries > 12) return done('Nobody answered. That lobby may have closed.'); relay.publish(host ? `${V}/p/${host}` : `${V}/code/${id}`, { k: 'join', id, from: me, t: Date.now(), r: tries }); }; joining = { id, done, iv: setInterval(ask, 400) }; ask();
  });
  // the room before the game: the owner sets it up and decides when it begins
  const plan = k => ({ k, m: n.lobby.mode, z: n.lobby.size, f: n.lobby.fill ? 1 : 0 });
  n.setRoom = o => { const L = n.lobby; if (!L || L.host !== me || L.started) return; if (o.size) { const z = num(o.size, 1, 4, 2) | 0; if (L.mode === 'soul' && z * 2 >= members.length) { L.size = z; L.max = z * 2; } } if ('fill' in o) L.fill = !!o.fill; send(plan('room')); announce(); emit('room'); };
  n.begin = () => { const L = n.lobby; if (!L || L.host !== me || L.started) return; L.started = true; send(plan('go')); announce(); emit('lobby', L); };
  n.tellPlan = id => { if (n.lobby?.host === me) n.to(id, plan(n.lobby.started ? 'go' : 'room')); };
  n.plan = m => { const L = n.lobby; if (!L || L.started) return; if (MODES.includes(m.m)) L.mode = m.m; L.size = num(m.z, 1, 4, 2) | 0; if (L.mode === 'soul') L.max = L.size * 2; L.fill = !!m.f; if (m.k === 'go') { L.started = true; emit('lobby', L); } else emit('room'); };
  let quickT = 0, tried = new Map(), want = null, wantSize = 2;
  n.quick = (mode = null, size = 2) => { wantSize = size; n.leave(true); searching = true; want = mode; tried = new Map(); relay.subscribe(`${V}/lobbies/+`, onLobby); relay.publish(`${V}/who`, { t: Date.now(), r: rid(4) }); quickT = performance.now(); emit('search', true); };
  n.cancelQuick = () => { searching = false; emit('search', false); if (!watching) relay.unsubscribe(`${V}/lobbies/+`); };
  function matchmake(now) {
    if (joining) return; const alone = n.lobby && n.peers.size === 0; if (n.lobby && !alone) return n.cancelQuick();
    let best = null; for (const l of n.lobbies.values()) { if (l.n >= l.max || (want && l.mode !== want) || (want === 'soul' && l.size !== wantSize) || l.host === me || now - l.seen > 1500 || now - (tried.get(l.id) || -1e9) < 6000) continue; if (n.lobby && !(l.n > 1 || !l.quick || l.id < n.lobby.id)) continue; if (!best || l.n > best.n || (l.n === best.n && l.id < best.id)) best = l; }
    if (best && now - quickT > 250) { tried.set(best.id, now); const keep = searching; const old = n.lobby; n.join(best.id, best.host).then(e => { if (e && keep && !n.lobby) { searching = true; quickT = performance.now(); } else if (!e) n.cancelQuick(); }); searching = keep; return; }
    if (!n.lobby && now - quickT > 1400) { const s = searching; n.create({ name: `${n.profile.name || 'Wizard'}'s field`, quick: true, mode: want || 'free', fill: want === 'soul', size: wantSize }); searching = s; }   // nobody waiting: open one and keep looking
  }
  n.leave = silent => { if (joining) joining.done('cancelled'); if (!n.lobby) return; const L = n.lobby; if (L.host === me && members.length < 2) announce(true); send({ k: 'bye' }); for (const p of [...n.peers.values()]) close(p); n.peers.clear(); relay.unsubscribe(`${V}/code/${L.id}`); if (L.host === me) announce(true); n.lobby = null; members = []; if (!silent) { searching = false; emit('left'); } };
  addEventListener('pagehide', () => n.leave(true));

  // ---- handshake
  function signal(m) {
    if (!isId(m.from) || m.from === me) return;
    if (m.k === 'join') {
      const L = n.lobby; if (!L || L.id !== m.id || L.host !== me) return; const isNew = !members.includes(m.from);
      if (isNew && members.length >= L.max) return relay.publish(`${V}/p/${m.from}`, { k: 'full', from: me, id: L.id });
      const others = members.filter(x => x !== m.from); if (isNew) members.push(m.from); relay.publish(`${V}/p/${m.from}`, { k: 'welcome', from: me, id: L.id, name: L.name, max: L.max, private: L.private, mode: L.mode, size: L.size, fill: L.fill ? 1 : 0, st: L.started ? 1 : 0, peers: others, r: rid(3) }); if (isNew) { send({ k: 'members', list: members }); announce(); }
    } else if (m.k === 'welcome' && joining && joining.id === m.id && Array.isArray(m.peers)) {
      const d = joining.done; n.lobby = { id: m.id, host: m.from, name: clean(m.name, 24), max: num(m.max, 2, MAX, MAX) | 0, private: !!m.private, mode: MODES.includes(m.mode) ? m.mode : 'free', size: num(m.size, 1, 4, 2) | 0, fill: !!m.fill, started: !!m.st }; const ps = m.peers.filter(isId).slice(0, MAX - 1); members = [...ps, me]; d(''); emit('lobby', n.lobby); for (const id of ps) connect(id, true);
    } else if (m.k === 'full' && joining?.id === m.id) joining.done('That lobby is full.');
    else if (n.lobby && m.lobby === n.lobby.id) {
      let p = n.peers.get(m.from);
      if (m.k === 'offer' && m.sdp) { if (!p) { if (n.peers.size >= MAX - 1) return; p = connect(m.from, false); } p.pc.setRemoteDescription(m.sdp).then(() => { flush(p); return attach(p); }).then(() => p.pc.setLocalDescription()).then(() => tell(p, { k: 'answer', sdp: p.pc.localDescription })).catch(bad); }
      else if (m.k === 'answer' && p && m.sdp) p.pc.setRemoteDescription(m.sdp).then(() => flush(p)).catch(bad);
      else if (m.k === 'ice' && p && m.c) { if (p.pc.remoteDescription) p.pc.addIceCandidate(m.c).catch(() => {}); else p.ice.push(m.c); }
    }
  }
  const bad = e => console.warn('link:', e.message), tell = (p, o) => relay.publish(`${V}/p/${p.id}`, { ...o, from: me, lobby: n.lobby?.id, r: rid(3) }), flush = p => { for (const c of p.ice.splice(0)) p.pc.addIceCandidate(c).catch(() => {}); };
  // the host also listens on the lobby's code, so friends can join private lobbies
  const codeWatch = () => { if (n.lobby?.host === me && codeWatch.id !== n.lobby.id) { if (codeWatch.id) relay.unsubscribe(`${V}/code/${codeWatch.id}`); codeWatch.id = n.lobby.id; relay.subscribe(`${V}/code/${n.lobby.id}`, signal); } else if (!n.lobby) codeWatch.id = null; }; setInterval(codeWatch, 100);
  async function attach(p) { const t = p.pc.getTransceivers().find(t => t.receiver.track?.kind === 'audio'); if (t) { p.audio = t.sender; if (t.direction !== 'sendrecv') t.direction = 'sendrecv'; if (n.track) await t.sender.replaceTrack(n.track); } }
  n.setTrack = t => { n.track = t; for (const p of n.peers.values()) p.audio?.replaceTrack(t).catch(() => {}); };
  function connect(id, offer) {
    const pc = new RTCPeerConnection({ iceServers: ICE }), p = { id, pc, ice: [], open: false, born: performance.now(), heard: performance.now(), name: 'Wizard', look: null, muted: false, vol: 1, seq: -1, buf: [] }; n.peers.set(id, p);
    p.fast = pc.createDataChannel('f', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }); p.fast.binaryType = 'arraybuffer'; p.sure = pc.createDataChannel('s', { negotiated: true, id: 2 });
    pc.onicecandidate = e => { if (e.candidate) tell(p, { k: 'ice', c: e.candidate.toJSON() }); }; pc.ontrack = e => { p.stream = new MediaStream([e.track]); emit('voice', p); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') { if (offer && !p.again) { p.again = 1; pc.restartIce(); pc.createOffer({ iceRestart: true }).then(o => pc.setLocalDescription(o)).then(() => tell(p, { k: 'offer', sdp: pc.localDescription })).catch(bad); } else if (p.again || !offer) setTimeout(() => { if (pc.connectionState === 'failed') drop(p, 'lost'); }, offer ? 0 : 5000); } };
    p.sure.onopen = () => { p.open = true; p.heard = performance.now(); raw(p, { k: 'hello', ...n.profile }); emit('join', p); };
    p.sure.onmessage = e => { p.heard = performance.now(); if (typeof e.data !== 'string' || e.data.length > 90000) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m && typeof m === 'object') event(p, m); };
    p.fast.onmessage = e => { p.heard = performance.now(); const d = new DataView(e.data); if (e.data.byteLength === 32) state(p, d); else if (e.data.byteLength > 2 && d.getUint8(0) === 77 && p.id === n.lobby?.host) emit('horde', p, d); };
    if (offer) { pc.addTransceiver('audio', { direction: 'sendrecv' }); attach(p).then(() => pc.setLocalDescription()).then(() => tell(p, { k: 'offer', sdp: pc.localDescription })).catch(bad); }
    return p;
  }
  const close = p => { try { p.pc.close(); } catch { } emit('leave', p); };
  function drop(p, why) { if (n.peers.get(p.id) !== p) return; n.peers.delete(p.id); close(p); members = members.filter(x => x !== p.id); const L = n.lobby; if (L && L.host === p.id) { L.host = members.slice().sort()[0] || me; emit('host', L.host === me); } announce(); emit('dropped', p, why); }
  const raw = (p, o) => { if (p.sure.readyState === 'open') p.sure.send(JSON.stringify(o)); }, send = o => { for (const p of n.peers.values()) raw(p, o); }; n.send = send;
  n.setProfile = o => { n.profile = o; send({ k: 'hello', ...o }); };
  function event(p, m) {
    if (m.k === 'hi') return; if (m.k === 'hello') { p.name = clean(m.name, 16) || 'Wizard'; p.look = m.look && typeof m.look === 'object' ? m.look : null; emit('profile', p); }
    else if (m.k === 'members') { if (Array.isArray(m.list) && p.id === n.lobby?.host) { members = m.list.filter(isId).slice(0, MAX); if (!members.includes(me)) members.push(me); } }
    else if (m.k === 'bye') drop(p, 'left'); else emit('event', p, m);
  }
  // ---- movement: 32 bytes per wizard, 30 times a second. Number 0 is the player, the others are copies and bots they run.
  const out = new DataView(new ArrayBuffer(32)); let seq = 0; const open = p => p.fast.readyState === 'open' && p.fast.bufferedAmount < 6000;
  n.sendState = (i, b, flags, talk) => { seq = seq + 1 & 65535; lastOut = performance.now(); out.setUint16(0, seq); out.setUint8(2, i); out.setUint8(3, Math.min(255, Math.ceil(b.shield))); out.setFloat32(4, b.pos.x); out.setFloat32(8, b.pos.y); out.setFloat32(12, b.pos.z); out.setInt16(16, ((b.yaw / Math.PI % 2 + 3) % 2 - 1) * 32767); out.setInt16(18, Math.max(-1.6, Math.min(1.6, b.pitch)) * 20000); const v = q => Math.max(-64, Math.min(64, q)) * 500; out.setInt16(20, v(b.vel.x)); out.setInt16(22, v(b.vel.y)); out.setInt16(24, v(b.vel.z)); out.setUint16(26, flags); out.setUint8(28, talk * 255); out.setUint8(29, b.down ? 0 : Math.max(1, Math.min(100, Math.round(b.hp)))); out.setUint16(30, 0); for (const p of n.peers.values()) if (open(p)) p.fast.send(out.buffer); };
  n.sendRaw = buf => { for (const p of n.peers.values()) if (open(p)) p.fast.send(buf); };
  const fin = (x, a, b) => Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : 0;
  function state(p, d) { const i = d.getUint8(2); if (i > 16) return; const A = (p.actors ||= new Map()); let a = A.get(i); if (!a) A.set(i, a = { i, seq: -1, buf: [] }); const q = d.getUint16(0); if (a.seq >= 0 && (q - a.seq & 65535) > 32768) return; a.seq = q; const o = a.buf.length > 20 ? a.buf.shift() : {}; o.t = a.at = performance.now(); o.shield = d.getUint8(3); o.x = fin(d.getFloat32(4), -900, 900); o.y = fin(d.getFloat32(8), -200, 500); o.z = fin(d.getFloat32(12), -900, 900); o.yaw = d.getInt16(16) / 32767 * Math.PI; o.pitch = fin(d.getInt16(18) / 20000, -1.6, 1.6); o.vx = d.getInt16(20) / 500; o.vy = d.getInt16(22) / 500; o.vz = d.getInt16(24) / 500; o.flags = d.getUint16(26); o.talk = d.getUint8(28) / 255; o.hp = Math.min(100, d.getUint8(29)); a.buf.push(o); emit('state', p, a); }
  n.to = (id, o) => { const p = n.peers.get(id); if (p) raw(p, o); }; n.isHost = () => !n.lobby || n.lobby.host === me; n.announce = announce;
  return n;
}
