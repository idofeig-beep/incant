import * as THREE from 'three';
import { createWorld } from './world.js';
import { createMap } from './map.js';
import { createPost } from './post.js';
import { createView } from './view.js';
import { createPlayer } from './player.js';
import { createSolid } from './solid.js';
import { createSpells } from './spells.js';
import { createAudio } from './audio.js';
import { createVoice } from './voice.js';
import { createPerf } from './perf.js';
import { createAvatars } from './avatar.js';
import { createPlayers, safeLook, F } from './players.js';
import { createNet, clean } from './net.js';
import { createCombat } from './combat.js';
import { createBodies, GAP } from './bodies.js';
import { createTest } from './playtest.js';
import { createHorde } from './horde.js';
import { createCrystals } from './crystals.js';
import { createMatch, MODE_INFO } from './match.js';
import { createProgress } from './progress.js';
import { createTouch, isTouch } from './touch.js';
import { createMenu } from './menu.js';
import { SPELLS, SPELL_INFO, SPELL } from './spell-list.js';
import { P } from './particles.js';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), TEST = Q.has('test');
const canvas = $('c'), say = $('say'), dot = $('dot'), go = $('go');
const store = { get: (k, d) => { try { return localStorage['incant.' + k] ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage['incant.' + k] = v; } catch { } } };
addEventListener('unhandledrejection', e => { if (!window.__game) go.textContent = 'This could not start: ' + (e.reason?.message || e.reason); });

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.info.autoReset = false; renderer.toneMapping = THREE.NoToneMapping;
const gl = renderer.getContext();
const camera = new THREE.PerspectiveCamera(58, 1, .08, 9500);
const TOUCH = isTouch(); document.documentElement.classList.toggle('touch', TOUCH);
const perf = createPerf(gl, { mobile: TOUCH, choice: TEST ? Q.get('q') || '2' : store.get('gfx', 'auto') });

// Start-up order: the land and your wizard first, then the menu. Hands, sounds, monsters and the spell listener follow behind it.
const mark = (() => { window.__load = {}; return k => { window.__load[k] = Math.round(performance.now()); }; })(), refresh = perf.measureRefresh();
const audio = createAudio(), voice = createVoice({ spells: SPELLS, onSpell: (l, second) => heard(l, second), onSaid: m => { if (menu.screen === 'prac' && menu.teaching) menu.taught(m); else if (menu.screen === 'prac') menu.heard({ ...m, ok: m.type === 'heard' }); else if (playing && !me.down && !getToKnow(m) && m.type === 'said' && castMode !== 'open') message(m.label && m.sure > .3 ? `Was that “${SPELL_INFO[SPELL[m.label].i].name || m.label}”? Say it again` : 'I did not catch that', 1.6); } }); go.textContent = 'Loading'; mark('scripts');
const world = await createWorld({ renderer, camera, quality: perf.quality, mobile: TOUCH }); mark('world'); go.textContent = 'Loading 50%';
const mapRoot = new THREE.Group(), before = new Set(world.scene.children), map = Q.has('nomap') ? null : await createMap({ world, renderer, camera, quality: perf.quality, mobile: TOUCH }); for (const o of [...world.scene.children]) if (!before.has(o)) mapRoot.add(o); mapRoot.matrixAutoUpdate = false; world.scene.add(mapRoot); mark('map'); go.textContent = 'Loading 75%';
const avatars = await createAvatars({ renderer, envMap: world.envMap, sunDir: world.sunDir, sunColor: world.sunColor }); avatars.lights = world.lights; mark('wizard'); go.textContent = 'Loading 85%';
const view = { ready: false, scene: new THREE.Scene(), fxScene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(50, 1, .01, 10), palm: new THREE.Object3D(), light: { pos: new THREE.Vector3(), color: new THREE.Color() }, bookGlow: {}, update() { }, cast() { }, setRest() { }, castPoint(c, o) { return o.set(.25, -.2, -.8).applyMatrix4(c.matrixWorld); } };   // stands in until the real hands arrive
const post = createPost({ renderer, quality: perf.quality, mobile: TOUCH });
const net = createNet({ local: Q.has('local') }), players = createPlayers({ world, avatars, audio, net, camera }), me = players.me = players.body(net.me, { own: true, name: 'You' });
const solid = createSolid({ world, map }); players.solid = solid;
const hitK = {}, floorKind = () => { if (!map) return 'grass'; if (player.wet > .12) return 'water'; const p = me.pos; return p.y - world.height(p.x, p.z) > .06 || map.ray(p.x, p.y + .6, p.z, 0, -1, 0, .75, hitK) >= 0 ? (map.ray(p.x, p.y + .6, p.z, 0, -1, 0, .9, hitK) >= 0 ? (hitK.kind === 'wood' || hitK.kind === 'thatch' || hitK.kind === 'hay' ? 'wood' : 'stone') : 'grass') : 'grass'; };
const player = createPlayer({ camera, world, me, onStep: (k, land) => { if (!audio.ready) return; const g = floorKind(); if (g === 'water') { map.splash(me.pos.x, me.pos.z, land ? .7 : .22); audio.step('grass', k * .4, land); } else audio.step(g, k, land); } }); player.solid = solid; player.map = map;
const sunYaw = Math.atan2(-world.sunDir.x, -world.sunDir.z); player.yaw = sunYaw + .42;   // face the sun, a little to one side: the best first look

// ---- everything the parts need to know about each other
const G = { world, map, solid, net, players, player, avatars, audio, view, camera, message, playing: () => playing, now: () => time };
G.shadeAt = b => map ? shadeAt(b) : 1; G.spells = createSpells(G); const spells = G.spells; G.combat = createCombat(G); const combat = G.combat; G.bodies = createBodies(G); const bodies = G.bodies; G.copies = bodies;
G.crystals = solid.crystals = createCrystals(G); const progress = G.progress = createProgress(store); G.match = createMatch(G); const match = G.match, test = createTest(G); G.horde = createHorde(G, null);
match.hitFlagAt = null; const wireHorde = () => { const F0 = map?.spawns.flag || { x: 25, z: 17 }; G.horde.flag = { x: F0.x, z: F0.z, y: world.height(F0.x, F0.z) }; G.horde.onFlag = d => match.hitFlag(d); G.horde.onKill = (b, by) => { const k = players.get(by), root = k ? (k.copy ? k.of : k.id) : by; if (root === me.id) match.stats.kills++; else if (root) net.to(String(root).split(':')[0], { k: 'mk', b: root }); }; }; wireHorde();
players.onDown = (b, down) => { if (!down) spells.vanish(b.pos, false); };

// ---- who you are
let look; try { look = safeLook(JSON.parse(store.get('look', 'null')), avatars); } catch { look = avatars.defaultLook(net.me); } if (store.get('look', null) === null) look = safeLook(avatars.defaultLook(net.me), avatars);
if (store.get('xp', null) === null) { store.set('kept', JSON.stringify(look)); store.set('xp', 0); } look = progress.allowed(look);
const self = avatars.make(look), selfSt = { speed: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, onGround: true, listening: 0, talk: 0, flying: 0, channel: 0 }; world.scene.add(self.group);
net.profile = { name: clean(store.get('name', ''), 16), look: { ...look } };

// ---- input: one button. Hold it, speak. Or let the game listen all the time.
let holding = false, listenAmt = 0, casts = 0, playing = false, entered = false, time = 0, sayT = 0, loops = null, pressAt = 0, selfTurn = .35, chat = store.get('chat', store.get('mic', '1') === '1' ? 'on' : 'off'), talking = false, castMode = store.get('cast', 'hold') === 'open' ? 'open' : 'hold';
// Any two spells are 2.5 s apart, and every spell has its own rest on top. One spoken just before it is ready is kept and goes off the moment it can.
let gapAt = 0, queued = null; const readyAt = Object.fromEntries(SPELL_INFO.map(s => [s.id, 0]));
G.readyAll = () => { for (const k in readyAt) readyAt[k] = 0; gapAt = 0; queued = null; };
// The book gets to know its reader. Unsure, and the same word comes again within a few seconds: that settles it. It counts, and the way it was said is remembered
let unsure = null; function getToKnow(m) {
  const now = performance.now(), before = unsure && now - unsure.at < 9000 ? unsure : null; unsure = null;
  if (m.type === 'heard') { if (before?.label === m.label) menu.remember(m.label, before.ways); return false; }
  if (!m.label || m.d > .54 || m.gap < .035) return false; const same = before?.label === m.label;
  if (same && castMode !== 'open') { menu.remember(m.label, [...before.ways, ...m.ways]); heard(m.label); return true; } unsure = { label: m.label, ways: m.ways || [], at: now }; return false;
}
function heard(label, second = null) {
  if (menu.screen === 'prac' || !playing || !SPELL[label]) return; if (me.down || !match.canCast()) return; if (me.frozen > 0) return message('You are frozen', 1.2); if (me.muted > 0) return message('You are silenced', 1.2);
  if (second && SPELL[second] && readyAt[label] - time > 1.1 && readyAt[second] <= time) { label = second; second = null; }   // it sounded like two spells, and only one of them is ready: that one
  const wait = Math.max(gapAt, readyAt[label]) - time; if (wait > 0) { if (wait < 1.1) queued = { label, second, t: time + 1.3 }; else { view.nudge?.(SPELL[label].i); if (audio.ready) audio.play('fizzle', { gain: audio.MIX.fizzle * .5, rate: 1.25 }); } return; } queued = null;
  // some spells need somebody to be there. Blink and link sound alike, so without a target "link" means blink
  let A = null; if (SPELL[label].aim === 'foe' || SPELL[label].aim === 'any' || SPELL[label].aim === 'friend') A = spells.aim(me, label); if (label === 'link' && !A.t && second === 'blink' && readyAt.blink <= time) { label = 'blink'; A = null; } if (label === 'link' && !A.t) return miss('Look at the wizard you want to link'); if (label === 'silence' && !A.t) return miss('Look at the one you want to silence'); if (label === 'arise' && !spells.soulNear(me)) return miss('Look at a fallen friend’s soul, close by');
  if (me.rising) { me.rising = null; me.channel = 0; } gapAt = time + GAP; readyAt[label] = time + SPELL[label].rest; casts++; A = spells.cast(me, label, A); bodies.copyCast(me, label, A); message('');
}
const miss = t => { message(t, 2.2); if (audio.ready) audio.play('fizzle', { gain: audio.MIX.fizzle }); };
function message(t, secs = 3.5) { if (t) say.textContent = t; say.classList.toggle('on', !!t); sayT = t ? time + secs : 0; }
const listening = on => { if (castMode === 'open') voice.listen(playing || menu.screen === 'prac'); else voice.listen(on); };
function hold(on) {
  if (castMode === 'open' && on) return; if (on === holding || (on && !playing && menu.screen !== 'prac')) return; holding = on; listening(on); dot.classList.toggle('hear', on); if (menu.screen === 'prac') { $('bHold').classList.toggle('on', on); return; }
  if (on) { pressAt = time; if (voice.mic !== 'on' && voice.mic !== 'asking') message(micHelp(), 6); else if (!voice.ready) message(voice.error ? 'The spell listener could not load. Reload the page to try again.' : 'Still learning to hear you, one moment…', 3); }
  else { const n = casts; if (time - pressAt > .5 && !me.down) setTimeout(() => { if (casts === n && !holding && playing && !queued && audio.ready) audio.play('fizzle', { gain: audio.MIX.fizzle }); }, 950); }
}
// voice chat: on, only while V is held, or off. Spells hear you either way.
function setChat(c) { chat = ['on', 'key', 'off'].includes(c) ? c : 'on'; store.set('chat', chat); for (const id of ['chat', 'chat2']) $(id).value = chat; applyChat(); }
const applyChat = () => { const on = chat === 'on' || (chat === 'key' && talking); voice.setMuted(!on); $('mic').textContent = chat === 'off' ? 'Voice chat off' : chat === 'key' ? (talking ? 'Talking' : TOUCH ? 'Voice chat off' : 'Hold V to talk') : ''; };
for (const id of ['chat', 'chat2']) { for (const [v, t] of [['on', 'Always on'], ...(TOUCH ? [] : [['key', 'Hold V to talk']]), ['off', 'Off']]) { const o = document.createElement('option'); o.value = v; o.textContent = t; $(id).append(o); } $(id).onchange = e => setChat(e.target.value); }
const micHelp = () => (voice.mic === 'denied' ? 'The microphone is blocked. Allow it in the address bar' : 'No microphone found') + '. Spells only work when you say them.';
addEventListener('mousedown', e => { if (playing && e.button === 0) hold(true); else if (menu.screen === 'prac' && e.button === 0 && !e.target.closest('input,select,button')) hold(true); else if (entered && !playing && menu.screen === 'enter') lock(); }); addEventListener('mouseup', e => { if (e.button === 0) hold(false); }); addEventListener('blur', () => { hold(false); talking = false; applyChat(); }); addEventListener('contextmenu', e => e.preventDefault());
$('bHold').addEventListener('pointerdown', e => { e.preventDefault(); hold(true); }); addEventListener('pointerup', () => { if (menu.screen === 'prac') hold(false); });
addEventListener('mousemove', e => { if (playing && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) player.look(e.movementX, e.movementY); });
// the pages: wheel down or 2 is one on, wheel up or 1 is one back
const page = d => { if (view.flip?.(d) && audio.ready) audio.play('page', { gain: audio.MIX.page * .8, rate: 1.15, vary: .12 }); };
let wheel = 0, wheelAt = 0; addEventListener('wheel', e => { if (!playing) return; e.preventDefault(); const n = performance.now(), d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1); if (n - wheelAt > 250 || d * wheel < 0) wheel = 0; wheelAt = n; wheel += d; if (Math.abs(wheel) >= 50) { page(Math.sign(wheel)); wheel = 0; } }, { passive: false });
addEventListener('keydown', e => {
  if (e.code === 'Tab' && entered && (playing || menu.tab)) { e.preventDefault(); if (e.repeat) return; toggleTab(); return; }
  if (!playing || e.repeat || e.altKey || e.metaKey) return; if (e.code === 'Digit2' || e.code === 'Numpad2') page(1); if (e.code === 'Digit1' || e.code === 'Numpad1') page(-1); if (e.code === 'KeyM') setChat(chat === 'off' ? 'on' : 'off'); if (e.code === 'KeyV' && chat === 'key') { talking = true; applyChat(); } if (e.code === 'KeyR') match.back();
}); addEventListener('keyup', e => { if (e.code === 'KeyV' && talking) { talking = false; applyChat(); } });
async function lock() { if (TOUCH) { touch.fullscreen(); setPlaying(true); return; } try { const r = canvas.requestPointerLock({ unadjustedMovement: true }); if (r?.catch) await r.catch(() => canvas.requestPointerLock()); } catch { } setTimeout(() => { if (!playing && entered && !menu.tab && menu.screen !== 'pause') { menu.screen = 'enter'; menu.show(false); message('Click to enter', 999); } }, 250); }
const startLoops = () => { if (!loops) loops = { listen: audio.loop('listen', { gain: 0 }), fly: null, soul: null }; };
function toggleTab() { if (menu.tab) { menu.setTab(false); lock(); } else { menu.setTab(true); if (TOUCH) setPlaying(false); else document.exitPointerLock(); } }
// stepping out of the menu into the field
let allReady = false, waiting = false, loaded = 0; const loadNote = () => { const t = `Getting everything ready… ${Math.min(99, Math.round(loaded * 100))}%`; if (waiting) menu.note(t); $('ready').textContent = allReady ? '' : t; }, step = k => { loaded = Math.max(loaded, k); loadNote(); };
async function enter() {
  entered = true; audio.ctx.resume();
  await mic(); if (!allReady) { waiting = true; loadNote(); await Promise.all([handsReady, soundReady]); waiting = false; } if (!entered) return; menu.note(''); startLoops(); lock();
}
const mic = async () => { if (voice.mic === 'off') { menu.note('Allow the microphone so the field can hear your spells.'); await Promise.race([voice.startMic(audio.ctx), new Promise(r => setTimeout(r, 20000))]); menu.note(''); } };
voice.onTrack = t => net.setTrack(t);
document.addEventListener('pointerlockchange', () => setPlaying(document.pointerLockElement === canvas));
function setPlaying(on) {
  playing = on; player.enabled = on && match.phase !== 'end'; dot.classList.toggle('on', on); if (on) { menu.setTab(false); menu.show(false); menu.screen = 'play'; message(''); self.group.visible = false; touch?.show(true); listening(false); if (!casts) setTimeout(() => { if (!casts && playing && !test.on && voice.mic === 'on' && match.mode === 'free') message(castMode === 'open' ? 'Say “Fireball”' : TOUCH ? 'Hold the round button and say “Fireball”' : 'Hold left click and say “Fireball”', 9); }, 1500); return; }
  holding && hold(false); listening(false); touch?.show(false); if (entered && !menu.tab) { message(''); menu.show(true); menu.pause(); }
}
const touch = TOUCH ? createTouch({ player, hold, jump: on => { player.keys.Space = on ? 1 : 0; }, tab: toggleTab, pause: () => setPlaying(false) }) : null; if (touch) { player.stick = touch; $('tab').addEventListener('click', e => { if (!e.target.closest('button,input,select')) toggleTab(); }); }

// ---- lobbies
const reset = (mode = 'free', o = {}) => { test.stop(); match.stop(); spells.clear(); combat.reset(me); player.ghost = false; G.readyAll(); map?.reset(); match.start(mode, o); match.spot(); menu.endOff(); };
let lookT = 0; const shareLook = ms => { clearTimeout(lookT); lookT = setTimeout(() => net.setProfile(net.profile), ms); };
const menu = createMenu({ store, net, avatars, look, progress, touch: TOUCH, bots: () => test.on ? test.casters() : null, actions: {
  quick: async (mode, size) => { audio.ctx.resume(); await mic(); menu.search(true); net.quick(mode, size); }, cancelQuick: () => { net.cancelQuick(); net.leave(); menu.search(false); menu.note(''); },
  playtest, solo: (mode, size, fill) => { net.cancelQuick(); net.leave(); reset(mode, { fill, size }); enter(); }, create: async o => { audio.ctx.resume(); await mic(); net.create(o); }, join: async (id, host) => { await mic(); menu.note('Joining…'); const e = await net.join(id, host); if (e) menu.note(e === 'cancelled' ? '' : e); },
  resume: () => lock(), leave: () => { entered = false; net.cancelQuick(); net.leave(); reset(); menu.search(false); menu.go('home'); }, screen: () => { }, turn: d => { selfTurn += d; }, back: () => match.back(),
  look: tryOn => { self.setLook(look); view.setLook?.(look); if (tryOn) return; store.set('look', JSON.stringify(look)); net.profile.look = { ...look }; shareLook(200); }, name: v => { const n = clean(v, 16); store.set('name', n); net.profile.name = n; shareLook(400); },
  learn: w => voice.learn(w), practice: async on => { if (on) { audio.ctx.resume(); menu.how(castMode, voice.mic); if (voice.mic === 'off') { await voice.startMic(audio.ctx); } menu.how(castMode, voice.mic); if (!voice.ready) $('how').textContent = 'Still learning to hear you, one moment…'; listening(false); } else { holding && hold(false); voice.listen(false); } }, volume: p => { const b = players.get(p.id); if (b) { b.vol = p.vol; b.off = p.muted; } }, levelUp: () => audio.play('level', { gain: audio.MIX.level }) } });
function playtest() { net.cancelQuick(); net.leave(); reset(); me.pos.set(0, world.height(0, 0), 0); player.yaw = sunYaw + .42; player.pitch = -.05; test.start(0, 0, player.yaw); enter().then(() => setTimeout(() => { if (playing && test.on) message(`Step into a glowing ring to get hit. ${TOUCH ? 'Spells' : 'Tab'} lets you choose what they cast.`, 8); }, 700)); }
G.onEnd = r => { menu.end(r); }; G.onStageEnd = () => menu?.endOff();

// ---- messages. Everything is checked before it touches the world
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3(), v3 = (a, lim = 400) => Array.isArray(a) && a.length === 3 && a.every(x => Number.isFinite(x) && Math.abs(x) < lim), MAXD = { fire: 42, lightning: 50, freeze: 14, meteor: 80, monster: 60 };
const bodyOf = (p, n) => players.get(n ? p.id + ':' + (n | 0) : p.id), addPeer = p => { const b = players.add(p.id, { name: p.name, look: p.look ? safeLook(p.look, avatars) : null }); b.vol = p.vol; b.off = p.muted; const A = p.actors?.get(0); if (A) b.buf = A.buf; if (p.stream && !b.voice) b.voice = audio.voice(p.stream); return b; };
Object.assign(net.on, {
  lobbies: () => menu.lobbies(), relay: () => menu.lobbies(), search: s => { if (!s) menu.search(false); },
  room: () => menu.room(),
  lobby: L => { if (!L.started) { entered = false; reset(); menu.note(''); menu.show(true); menu.go('room'); return; } if (menu.screen === 'room') menu.go('home'); reset(L.mode, { fill: L.fill, size: L.size }); if (!entered) enter(); setTimeout(() => { if (net.lobby === L && playing && net.peers.size === 0) message(L.private ? `Your private lobby is open. Code ${L.id}` : `Your lobby is open. Code ${L.id}`, 7); }, 900); },
  join: p => { addPeer(p); menu.room(); net.tellPlan(p.id); if (net.isHost() && net.lobby.started) { net.to(p.id, { k: 'map', s: map ? map.state() : '' }); match.sync(p.id); } bodies.tell(p.id); if (me.down) net.to(p.id, { k: 'die', p: me.soul.toArray(), b: null }); match.joined(); if (menu.tab) menu.people(); },
  leave: p => { for (const b of [...players.list]) if (b.owner === p.id) players.remove(b.id); match.joined(); menu.room(); if (menu.tab) menu.people(); }, host: mine => { menu.room(); if (mine) { for (const b of G.horde.list) b.own = true; match.joined(); } },
  profile: p => { menu.room(); const b = players.get(p.id); if (b) { b.name = p.name; if (p.look) b.look = safeLook(p.look, avatars); players.rename(b); } if (menu.tab) menu.people(); if (playing && !p.greeted) { p.greeted = true; match.feed(`${p.name} is here`); } },
  dropped: (p, why) => { if (playing) match.feed(why === 'could not connect' ? 'A player could not connect to you' : `${p.name} left`); }, voice: p => { const o = players.get(p.id); if (o && !o.voice) o.voice = audio.voice(p.stream); },
  state: (p, a) => { const b = bodyOf(p, a.i); if (b && !b.own) b.buf = a.buf; }, horde: (p, d) => G.horde.net(d),
  event: (p, m) => {
    const o = players.get(p.id); if (!o) return; const k = m.k, n = Number.isInteger(m.o) && m.o > 0 && m.o < 17 ? m.o : 0, b = bodyOf(p, n), isHost = p.id === net.lobby?.host;
    // rules and bookkeeping first: these are never dropped
    if (k === 'go' || k === 'room') { if (isHost) net.plan(m); return; }
    if (k === 'ms') { if (isHost) match.read(m); return; } if (k === 'wiped') { if (isHost) match.wipe(m.t === 2 ? 2 : 1); return; } if (k === 'wave') { if (isHost) match.waveStarts(Math.min(99, m.w | 0)); return; } if (k === 'calm') { if (isHost) message(`Wave ${m.w | 0} is over. Breathe`, 3); return; } if (k === 'mk') { if (isHost) match.stats.kills++; return; }
    if (k === 'map') { if (isHost && typeof m.s === 'string' && m.s.length < 80000) map?.load(m.s); return; } if (k === 'mh' || k === 'ma' || k === 'orb') { G.horde.event(m, p.id); return; }
    if (k === 'ch') { if (net.isHost()) match.hitCrystal(m.t === 2 ? 2 : 1, +m.d || 0); return; }
    if (k === 'bot') { const i = m.n | 0; if (i > 1 && i < 9) { const q = players.add(p.id + ':' + i, { bot: true, name: clean(m.name, 16) || 'Bot', team: m.team === 2 ? 2 : m.team === 1 ? 1 : 0, look: safeLook(m.look, avatars) }); players.rename(q); q.buf = p.actors?.get(i)?.buf || null; } return; }
    if (k === 'cpy') { const i = m.n | 0, of = bodyOf(p, n); if (i > 0 && i < 17 && of && v3(m.p)) { const id = p.id + ':' + i; if (players.get(id)) players.remove(id); const q = players.add(id, { copy: true, of: of.id, name: of.name, team: of.team, look: of.look, max: 60, hp: 60 }); const A = p.actors?.get(i); if (A) A.buf.length = 0; q.buf = A?.buf || null; q.pos.set(...m.p); q.fx.ghost = 1; bodies.copyFx(q.pos); } return; }
    if (k === 'gone') { const q = bodyOf(p, m.n | 0); if (q && (q.copy || q.bot)) { if (q.copy && !q.down) spells.vanish(q.pos, false); players.remove(q.id); } return; }
    if (!b) return; if (k === 'hurt') { combat.onHurt(b, m); if (['fire', 'lightning', 'freeze', 'meteor'].includes(m.s)) spells.cling(b, m.s); b.fx.hurt = 1; return; }
    if (k === 'die' && v3(m.p)) { (b.soul ||= new THREE.Vector3()).set(...m.p); b.down = true; b.downT = .001; spells.vanish(b.pos, true); match.died(b, m.b, m.s); return; } if (k === 'rise' && v3(m.p)) { b.down = false; b.hidden = false; if (b.buf) b.buf.length = 0; b.pos.set(...m.p); if (m.s !== 'start' && m.s !== 'end') spells.vanish(b.pos, false); return; }
    if (k === 'up') { const t = players.get(m.t); if (t?.own && t.down && !t.copy && match.phase !== 'end' && o.pos.distanceTo(t.soul) < 20 && (!t.team || o.team === t.team)) { combat.rise(t, t.max * .5, t.soul, 'arise'); } return; } if (k === 'risx') { b.channel = 0; return; }
    if (k === 'pass') { const t = players.get(m.t); if (t?.own && !t.down) combat.hurt(t, Math.max(0, Math.min(45, +m.d || 0)), { kind: m.s in MAXD ? m.s : 'fire', by: typeof m.b === 'string' ? m.b : p.id, shared: true }); return; }
    if (o.tokens < 1) return; o.tokens--; const near = (a, d) => Math.hypot(a[0] - b.pos.x, a[2] - b.pos.z) < d, V = {};
    if (k === 'hit') { if (v3(m.p)) spells.hit(String(m.i).slice(0, 20), tv.set(...m.p)); return; }
    if (k === 'dmg') { o.tokens += .5; const ok = a => Array.isArray(a) && a.length <= 340; if (ok(m.d) && v3(m.p) && m.d.every((x, i) => Number.isFinite(x) && (i % 2 === 0 || x <= 900))) spells.broken(m); return; }
    if (k === 'cast') { if (!SPELL[m.s]) return; } else if (k === 'ball') { if (!v3(m.p) || !v3(m.v, 45) || !near(m.p, 12)) return; V.p = tv.set(...m.p); V.v = tv2.set(...m.v); m.i = String(m.i).slice(0, 20); } else if (k === 'bolt' || k === 'met') { if (!v3(m.p) || !near(m.p, 80)) return; V.p = tv.set(...m.p); } else if (k === 'blk') { if (!v3(m.a) || !v3(m.p)) return; V.a = tv3.set(...m.a); V.p = tv.set(...m.p); } else if (!['heal', 'ris', 'lnk', 'clk', 'sil', 'sh'].includes(k)) return;
    spells.event(b, m, V); } });

// ---- settings
const cyc = $('cyc'); cyc.checked = store.get('cycle', '0') === '1'; let cycling = false; const setCycle = on => world.setCycle(on).then(() => { cycling = on; }).catch(e => { cyc.checked = false; console.warn('cycle', e); }); cyc.onchange = () => { store.set('cycle', cyc.checked ? 1 : 0); setCycle(cyc.checked); };
const vol = $('vol'), sens = $('sens'), gfx = $('gfx'), sf = $('showfps'), vv = $('vvol'), castSel = $('cast'), bar = $('bar'), bar2 = $('bar2'); vv.value = store.get('voices', 1);
vol.value = store.get('vol', .9); sens.value = store.get('sens', 1); gfx.value = store.get('gfx', 'auto'); sf.checked = store.get('fps', '1') === '1'; castSel.value = castMode; bar.value = bar2.value = store.get('bar', 1);
const applyVoice = () => { voice.setMode(castMode, +bar.value); menu.how(castMode, voice.mic); document.documentElement.classList.toggle('open', castMode === 'open'); }, apply = () => { audio.setVolume(+vol.value); audio.setVoices(+vv.value); player.sens = +sens.value; $('fps').style.display = sf.checked ? '' : 'none'; }; apply(); applyVoice(); setChat(chat); menu.loadWays();
vol.oninput = () => { store.set('vol', vol.value); apply(); }; vv.oninput = () => { store.set('voices', vv.value); apply(); }; sens.oninput = () => { store.set('sens', sens.value); apply(); }; sf.onchange = () => { store.set('fps', sf.checked ? 1 : 0); apply(); };
castSel.onchange = () => { voice.listen(false); castMode = castSel.value === 'open' ? 'open' : 'hold'; store.set('cast', castMode); applyVoice(); }; for (const b of [bar, bar2]) b.oninput = () => { bar.value = bar2.value = b.value; store.set('bar', b.value); applyVoice(); };
gfx.onchange = () => { store.set('gfx', gfx.value); perf.choose(gfx.value); };
perf.onChange = q => { world.setQuality(q); map?.setQuality(q); post.setQuality(q); size(); };

function size() { const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, TOUCH ? 1.75 : 2); renderer.setPixelRatio(1); renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false); post.setSize(Math.round(w * dpr), Math.round(h * dpr), perf.scale); camera.aspect = view.camera.aspect = w / h; camera.updateProjectionMatrix(); view.camera.updateProjectionMatrix(); }
addEventListener('resize', size); size();

// ---- the map talks back: cracks, splashes, dust
if (map) {
  let heardN = 0, heardAt = 0; map.onSound = (n, x, y, z, k) => { if (time - heardAt > .1) { heardAt = time; heardN = 0; } if (++heardN > 5) return; audio.play(n, { gain: (audio.MIX[n] || .6) * (.35 + .65 * k), pos: { x, y, z }, ref: n === 'fall_stone' || n === 'tree_fall' ? 14 : n === 'bell' ? 18 : 7, vary: .1, wet: .2 }); };
  const r = (a, b) => a + Math.random() * (b - a); map.onSmoke = (x, y, z, n, kind) => { const px = spells.particles; n = Math.min(n, 30); for (let i = 0; i < n; i++) { if (kind === 'splash') px.add(P.DIRT, x + r(-.2, .2), y + .05, z + r(-.2, .2), r(-1.6, 1.6), r(1.2, 4.2), r(-1.6, 1.6), r(.35, .9), r(.012, .04), .4, 11, .42, .52, .55); else if (kind === 'leaves') px.add(P.LEAF, x + r(-2.4, 2.4), y + r(-1, 3), z + r(-2.4, 2.4), r(-1.5, 1.5), r(-.5, 2.5), r(-1.5, 1.5), r(2, 4.5), r(.05, .1), 1.6, 1.6, r(.14, .3), r(.24, .42), .06); else if (kind === 'fire') { px.add(P.FLAME, x + r(-.3, .3), y + r(-.1, .3), z + r(-.3, .3), r(-.3, .3), r(.8, 2), r(-.3, .3), r(.4, .9), r(.2, .45), 1, -2.2, 1, .9, .8); if (i % 3 === 0) px.add(P.EMBER, x, y, z, r(-.8, .8), r(1, 3), r(-.8, .8), r(.8, 2), r(.006, .012), .8, -.4, 9, 3.4, .6); } else { const c = r(.34, .5); px.add(P.SMOKE, x + r(-.9, .9), y + r(-.9, .9), z + r(-.9, .9), r(-1.8, 1.8), r(-.1, 1.8), r(-1.8, 1.8), r(1.2, 3), r(.7, 1.5), 1.8, -.06, c, c * .93, c * .82); } } };
}
// ---- how the place sounds: echo where you stand, echo where the speaker stands, walls in between
const room = { size: 0, wet: 0, lowpass: 0, id: 'field' }, room2 = { ...room }, here = { night: 0, wood: 0, water: 0, ruin: 0, indoor: 0 }; let roomT = 0, blockN = 0;
audio.block = pos => map && blockN++ < 14 ? map.muffle(camera.position.x, camera.position.y, camera.position.z, pos.x, pos.y + .8, pos.z) : 0;
function acoustics(dt) {
  blockN = 0; if (!map || (roomT -= dt) > 0) return; roomT = .12; const c = camera.position; map.room(c.x, c.y, c.z, room); audio.room(room); const ruin = Math.max(0, 1 - Math.hypot(c.x + 38, c.z + 102) / 55, 1 - Math.hypot(c.x + 92, c.z - 24) / 48); const ind = ['hall', 'gatehouse', 'tower', 'spire', 'observatory', 'house'].includes(room.id) ? 1 : 0; let w = 0; for (const r of [0, 9, 18]) for (let a = 0; a < 6.2; a += 1.05) if (map.water(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r) > -99) w = Math.max(w, 1 - r / 27);
  const k = .2; here.ruin += (Math.min(1, ruin * 1.4) - here.ruin) * k; here.indoor += (ind - here.indoor) * k; here.water += (w - here.water) * k; here.wood += ((room.id === 'wood' ? 1 : 0) - here.wood) * k; here.night = cycling ? Math.max(0, Math.min(1, (.1 - world.sunDir.y) * 6)) : 0; if (cycling && world.night !== undefined) here.night = world.night;
  for (const b of players.list) { if (!b.voice) continue; const q = b.down && b.soul ? b.soul : b.pos; map.room(q.x, q.y + 1.5, q.z, room2); b.echo = Math.max(room2.wet, room.wet * .8); b.muffle = map.muffle(c.x, c.y, c.z, q.x, q.y + 1.5, q.z); }
}
const shadeAt = b => { b.shadeT = (b.shadeT || 0) - 1; if (b.shadeT <= 0) { b.shadeT = 9 + Math.random() * 4; b.shadeTo = map.shade(b.pos.x, b.pos.y, b.pos.z); } b.shade = (b.shade ?? 1) + ((b.shadeTo ?? 1) - (b.shade ?? 1)) * .12; b.glow ||= { r: 0, g: 0, b: 0 }; if (map.glow && (b.glowT = (b.glowT || 0) - 1) <= 0) { b.glowT = 7; b.glow.r = b.glow.g = b.glow.b = 0; map.glow(b.pos.x, b.pos.y + 1, b.pos.z, b.glow); } return b.shade; };

const baseTune = { env: 1, sun: 1 }; let netT = 0, flyK = 0; const fwd = new THREE.Vector3(), look3 = new THREE.Vector3(), rest = new Float32Array(14), left = new Float32Array(14), vs = { time: 0, mainCamera: camera, speed: 0, bob: 0, lookX: 0, lookY: 0, onGround: true, landing: 0, listening: 0, mic: 0, frozen: 0, channel: 0 }, ps = { time: 0, dt: 0, shock: 0, flash: 0, listen: 0, exposure: 1 };
const flagsOf = b => (b.onGround ? F.GROUND : 0) | (b === me && (holding || (castMode === 'open' && voice.level > .25)) ? F.LISTEN : 0) | (b.frozen > 0 ? F.FROZEN : 0) | (b.muted > 0 ? F.MUTE : 0) | (b.cloaked > 0 ? F.CLOAK : 0) | (b.shown > 0 ? F.SHOWN : 0) | (b.shield > 0 ? F.SHIELD : 0) | (b.fly > 0 ? F.FLY : 0) | (b.down ? F.DOWN : 0) | (b.channel ? F.CHANNEL : 0) | (b.copy ? F.COPY : 0);
// hidden spare parts (spells waiting for their turn) need no positions worked out
world.scene.updateMatrixWorld = function (force) { if (this.matrixWorldNeedsUpdate) force = true; this.matrixWorldNeedsUpdate = false; const C = this.children; for (let i = 0; i < C.length; i++) { const o = C[i]; if (o.visible || o.children.length) o.updateMatrixWorld(force); } };
let castT = 1;   // the small shadow of hands and book, 120 times a second at most
function simulate(dt) {
  // the hour comes from the real clock, so everyone in a lobby shares the same sky. One full day is 12 minutes.
  if (cycling) { world.timeOfDay = (Date.now() / 720000 + .18) % 1; if (avatars.tune) avatars.tune.amb = .12 + .88 * world.envIntensity; }
  time += dt; if (queued) { if (time > queued.t || me.down) queued = null; else if (time >= Math.max(gapAt, readyAt[queued.label])) heard(queued.label, queued.second); }
  const open = castMode === 'open', hear = holding || (open && playing && voice.level > .2); player.update(dt); combat.update(dt, time); bodies.update(dt, time); test.update(dt, time, playing); G.horde.update(dt, time); G.crystals.update(dt, time); match.update(dt); audio.duck(holding); acoustics(dt); if (playing) audio.weather(time, here); const inMenu = (!entered || (!playing && (menu.screen === 'look' || menu.screen === 'prac'))) && !match.staged, stage = match.staged && entered;
  me.seenFromOutside = inMenu || stage || player.ghost; if (stage) stageCamera(dt); else if (inMenu) menuCamera(dt); else self.group.visible = false; view.scene.visible = view.fxScene.visible = !inMenu && !stage && !player.ghost; if (player.ghost) view.fxScene.visible = false;
  players.stage = stage ? match.stagePos : null; players.update(dt, playing && !stage); avatars.flash = world.flash; if (map) for (const b of players.list) if (b.av?.group.visible && b.av.fx) { b.av.fx.shade = shadeAt(b); const q = b.av.fx.glow ||= [0, 0, 0]; q[0] = b.glow.r; q[1] = b.glow.g; q[2] = b.glow.b; }
  if ((netT += dt) > 1 / 30 && net.peers.size) { netT %= 1 / 30; for (const b of players.list) if (b.own) net.sendState(b === me ? 0 : +b.id.slice(b.owner.length + 1), b, flagsOf(b), b === me ? (voice.muted ? 0 : voice.level) : 0); }
  listenAmt += ((holding ? 1 : 0) - listenAmt) * (1 - Math.exp(-9 * dt));
  const sh = map ? shadeAt(me) : 1; if (view.tune) { view.tune.env = baseTune.env * (cycling ? world.envIntensity : 1) * (.55 + .45 * sh) * (1 - .35 * here.indoor); view.tune.sun = baseTune.sun * sh; }
  for (let i = 0; i < SPELL_INFO.length; i++) { const s = SPELL_INFO[i], l = Math.max(0, readyAt[s.id] - time); left[i] = l; rest[i] = l / s.rest; } view.setRest(left, rest);
  vs.time = time; vs.speed = player.speed; vs.bob = player.bob; vs.lookX = player.lookX; vs.lookY = player.lookY; vs.onGround = player.onGround || me.fly > 0; vs.landing = player.landing; vs.listening = hear ? 1 : 0; vs.mic = hear ? voice.level : 0; vs.frozen = me.frozen > 0 ? 1 : 0; vs.channel = me.channel; vs.muted = me.muted > 0 ? 1 : 0; vs.cloaked = me.cloaked > 0 ? 1 : 0;
  view.update(dt, vs); spells.update(dt, time, hear, voice.level); world.update(dt, time, player.ghost ? camera.position : me.pos, me.vel, player.onGround && !player.ghost); map?.update(dt, time);
  if (loops) { loops.listen.set(holding ? audio.MIX.listen * (.6 + voice.level * .6) : 0, holding ? .15 : .25); loops.listen.rate(1 + voice.level * .1); flyK += ((me.fly > 0 && !me.down ? 1 : 0) - flyK) * (1 - Math.exp(-5 * dt)); if (flyK > .02 && !loops.fly) loops.fly = audio.loop('flyloop', { gain: 0 }); loops.fly?.set(flyK * audio.MIX.flyloop * (.45 + .55 * Math.min(1, me.vel.length() / 10)), .1); if (me.down && !loops.soul) loops.soul = audio.loop('soul', { gain: 0 }); loops.soul?.set(me.down && !stage ? audio.MIX.soul : 0, .5); }
  if (me.fly > 0 && !me.down) { const g = solid.floor(me.pos.x, me.pos.z, me.pos.y), h = me.pos.y - g; if (h < 7 && Math.random() < dt * 22) world.impulse({ x: me.pos.x, z: me.pos.z, radius: 2 + h * .35, strength: .16 * (1 - h / 7) }); }
  camera.getWorldDirection(fwd); audio.listener(camera.position, fwd); player.endFrame(); if (sayT && time > sayT) message(''); if (menu.screen === 'prac') menu.level(voice.level);
}
// in the menu you stand in the field yourself, lit by the evening
let mcx = 0, mcd = 3.6; const mp = new THREE.Vector3(); function menuCamera(dt) {
  const close = menu.screen === 'look' ? 1 : 0; mcd += ((close ? 4.15 : 4.1) - mcd) * (1 - Math.exp(-4 * dt)); mcx += ((close ? .8 : 1.05) - mcx) * (1 - Math.exp(-4 * dt)); if (entered) mp.copy(me.pos); else mp.set(0, world.height(0, 0), 0); const p = mp, a = sunYaw + 2.15 + Math.sin(time * .13) * .05, nx = Math.sin(a), nz = Math.cos(a);
  const ox = -nz * mcx, oz = nx * mcx; let d = mcd; if (map && entered) { const r = map.ray(p.x, p.y + 1.45, p.z, nx, 0, nz, mcd + .3, hitK); if (r >= 0) d = Math.max(1, r - .3); } camera.position.set(p.x + nx * d + ox, p.y + 1.45 + Math.sin(time * .5) * .012, p.z + nz * d + oz); camera.position.y = Math.max(camera.position.y, world.height(camera.position.x, camera.position.z) + .9); look3.set(p.x + ox, p.y + (close ? 1.42 : 1.3), p.z + oz); camera.fov = 44; camera.updateProjectionMatrix(); camera.lookAt(look3); camera.updateMatrixWorld();
  self.group.visible = true; self.group.position.copy(p); selfSt.yaw = a + Math.PI + selfTurn; selfSt.talk = voice.level; self.emote?.('none'); self.update(dt, selfSt);
}
function stageCamera(dt) { const c = match.stageCam, a = Math.sin(time * .2) * .5, at = match.stagePos.get(me.id); camera.position.set(c.x + a, c.y + Math.sin(time * .37) * .05, c.z); camera.fov = innerWidth < innerHeight ? 62 : 44; camera.updateProjectionMatrix(); camera.lookAt(match.stageLook); camera.updateMatrixWorld(); self.group.visible = !!at; if (at) { self.group.position.set(at.x, at.y, at.z); selfSt.yaw = at.yaw; selfSt.talk = voice.level; self.emote?.(at.mood); self.update(dt, selfSt); match.myTag.position.set(at.x, (self.top?.() ?? at.y + 2.3) + .16, at.z); } }
function draw(dt) {
  renderer.info.reset(); perf.begin(); post.begin(); if (view.scene.visible) { renderer.shadowMap.autoUpdate = !allReady; if ((castT += dt) > 1 / 126) { castT = 0; renderer.shadowMap.needsUpdate = true; } gl.depthRange(0, .05); renderer.render(view.scene, view.camera); } gl.depthRange(.05, 1); renderer.render(world.scene, camera); if (view.fxScene.visible) { gl.depthRange(0, .05); renderer.render(view.fxScene, view.camera); } gl.depthRange(0, 1);
  ps.time = time; ps.dt = dt; ps.shock = spells.shock; ps.flash = world.flash * .5; ps.gloom = spells.gloom || 0; ps.exposure = 1 - .6 * ps.gloom; ps.listen = listenAmt; ps.ghost = player.ghost ? Math.min(1, me.downT) : 0; post.render(ps); perf.end();
}
let stillTo = 0, drew = false;   // while loading, a slow computer paints the menu only now and then, so the loading gets most of its time
let last = performance.now(), fpsN = 0, fpsT = last;
let leanT = 0; function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; if (!allReady) { if (now < stillTo) return; if (raw > .05 && drew) { stillTo = now + Math.min(2500, raw * 5000); drew = false; last = now; return; } drew = true; } last = now; const dt = Math.min(.05, Math.max(.0005, raw)); simulate(dt); draw(dt); perf.tick(raw); if (playing && now > leanT) { leanT = now + 150; voice.lean(spells.soulNear(me) ? 'arise' : null); }   // looking at a fallen friend: Arise is what you mean
  fpsN++; if (now - fpsT > 500) { if (sf.checked) $('fps').textContent = `${Math.round(fpsN * 1000 / (now - fpsT))} fps` + (perf.gpuMs ? `\nGPU ${perf.gpuMs.toFixed(1)} ms` : ''); fpsN = 0; fpsT = now; }
}
// a tab in the background gets no frames, but if you are the host the others still need their match to go on
let bgT = performance.now(); setInterval(() => { const n = performance.now(); if (!document.hidden || !entered || n - last < 400) { bgT = n; return; } let d = Math.min(.6, (n - bgT) / 1000); bgT = n; if (!net.peers.size) return; while (d > .001) { const h = Math.min(.05, d); d -= h; simulate(h); } }, 200);
// ---- prepare graphics for the exact target they are drawn into, in parallel, with everything switched on once
async function warm(pairs) {
  const hidden = []; for (const [sc] of pairs) sc.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  const old = renderer.getRenderTarget(); renderer.setRenderTarget(post.target); const jobs = pairs.map(([sc, c]) => renderer.compileAsync(sc, c)); for (const o of hidden) o.visible = false; renderer.setRenderTarget(old); await Promise.all(jobs); return hidden;
}
const frameGap = () => new Promise(r => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); });
// lets a frame through now and then. The slower the computer draws, the more gets done in between, so waiting for pictures never takes the larger part
let airAt = 0, air = 0; const breathe = async () => { const n = performance.now(); if (n - airAt < air) return; await frameGap(); const e = performance.now(); air = e - n > 45 ? Math.min(1500, (e - n) * 2.5) : 0; airAt = e; };
// The same, a few at a time, so the menu keeps moving while the rest gets ready
async function warmSlow(pairs, from, to) {
  const all = []; for (const [sc, c] of pairs) { const seen = new Set(); sc.traverse(o => { if (!o.material) return; const k = [o.material].flat().map(m => m.uuid).join() + (o.isSkinnedMesh ? 's' : '') + (o.isInstancedMesh ? 'i' : ''); if (!seen.has(k)) { seen.add(k); all.push([o, c, sc]); } }); }
  const N = perf.soft ? 12 : 2; for (let i = 0; i < all.length; i += N) { const old = renderer.getRenderTarget(), jobs = []; renderer.setRenderTarget(post.target); for (const [o, c, sc] of all.slice(i, i + N)) { const kids = o.children.slice(), was = o.visible; o.visible = true; o.children.length = 0; try { jobs.push(renderer.compileAsync(o, c, sc.isScene ? sc : world.scene)); } finally { o.children.push(...kids); o.visible = was; } } renderer.setRenderTarget(old); await Promise.all(jobs); step(from + (to - from) * Math.min(1, (i + N) / all.length)); await breathe(); }
}
async function firstDrawSlow(pairs, from, to) {
  const groups = []; for (const [sc, c] of pairs) { const L = []; sc.traverse(o => { if (o.geometry) L.push(o); }); for (let i = 0; i < L.length; i += 4) groups.push([sc, c, new Set(L.slice(i, i + 4))]); }
  for (let i = 0; i < groups.length; i++) {
    const [sc, c, set] = groups[i], undo = [], put = (o, k, v) => { undo.push([o, k, o[k]]); o[k] = v; }; sc.traverse(o => { if (!o.visible) put(o, 'visible', true); if (o.isLOD) put(o, 'autoUpdate', false); const g = o.geometry; if (!g) return; if (!set.has(o)) { put(o.layers, 'mask', 0); return; } put(o, 'frustumCulled', false); if (o.isInstancedMesh && !o.count) put(o, 'count', 1); if (g.isInstancedBufferGeometry && g.instanceCount === 0) put(g, 'instanceCount', 1); if (g.drawRange.count === 0) put(g.drawRange, 'count', 3); });
    const old = renderer.getRenderTarget(); renderer.setRenderTarget(warmRT); try { renderer.render(sc, c); } finally { renderer.setRenderTarget(old); for (const [o, k, v] of undo.reverse()) o[k] = v; } step(from + (to - from) * (i + 1) / groups.length); await breathe();
  }
}
// Every mesh is really drawn once, even those that start empty: Windows builds the last piece of a shader only at its first draw, and that must not happen in a fight. A tiny off-screen picture is enough
const warmRT = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
window.__game = { said: m => voice.said?.(m), G, me, combat, bodies, match, test, playtest, touch, net, players, avatars, menu, self, look, enter, world, map, solid, view, post, player, spells, audio, voice, camera, renderer, perf, progress, simulate, draw, heard, readyAt, reset, set playing(v) { playing = v; }, hold(v) { playing = true; hold(v); playing = false; }, setPlaying, get time() { return time; } };
go.textContent = 'Loading 95%'; if (perf.soft) { $('softnote').hidden = false; document.documentElement.classList.add('slow'); }
// First visit: every shader takes the driver a moment, so the menu only waits for the field and the wizards. The buildings follow right behind it
const mapReady = (async () => { mapRoot.visible = false; const fx = [spells.particles.mesh, ...spells.meshes, ...G.crystals.meshes, mapRoot]; for (const m of fx) world.scene.remove(m); await warm([[world.scene, camera]]); for (const m of fx) world.scene.add(m); return async () => { await warmSlow([[mapRoot, camera]], .02, .3); mapRoot.visible = true; mark('land'); }; })(), showMap = await mapReady;
await refresh; if (map) match.spot(); simulate(.004); draw(.004); mark('menu');
const handsReady = (async () => {
  await showMap();
  const real = await createView({ renderer, envMap: world.envMap, sunDir: world.sunDir, sunColor: world.sunColor }); real.fxScene.add(...view.fxScene.children); Object.assign(view, real); view.camera.aspect = innerWidth / innerHeight; view.camera.updateProjectionMatrix(); view.setLook?.(look); baseTune.env = view.tune?.env ?? 1; baseTune.sun = view.tune?.sun ?? 1; mark('hands');
  players.warm(look); { const a = avatars.make(look); a.fx.ghost = .4; a.fx.frozen = .5; a.fx.cloak = .3; a.group.visible = false; world.scene.add(a.group); a.update(.001, { speed: 0, yaw: 0, pitch: 0, onGround: true }); G.rehearse = a; } const pairs = [[view.scene, view.camera], [view.fxScene, view.camera], [world.scene, camera]]; await warmSlow(pairs, .36, .62); await firstDrawSlow(pairs, .62, .8); world.scene.remove(G.rehearse.group); G.rehearse.dispose?.(); mark('spells');
  try { const { createMonsters } = await import('./monsters.js'), before = new Set(world.scene.children), mon = await createMonsters({ scene: world.scene, renderer, sunDir: world.sunDir, sunColor: world.sunColor, envMap: world.envMap, height: world.height, quality: perf.quality, mobile: TOUCH, lights: world.lights }); const q = new THREE.Scene(), added = world.scene.children.filter(o => !before.has(o)); void q; void added; await warmSlow([[mon.group || world.scene, camera]], .84, .93); await firstDrawSlow([[world.scene, camera]], .93, 1); G.horde = createHorde(G, mon); G.mon = mon; wireHorde(); mark('monsters'); } catch (e) { console.warn('monsters', e.message); }
  view.ready = true;
})(), soundReady = audio.load().catch(e => console.warn('sound', e)).then(() => mark('sound'));
if (TEST) { await Promise.all([handsReady, soundReady]); allReady = true; loadNote(); voice.load(); $('menu').style.display = Q.has('menu') ? '' : 'none'; entered = !Q.has('menu'); menu.screen = entered ? 'play' : 'home'; menu.ready(); window.__ready = true; }
else {
  menu.ready(); menu.note((net.profile.name ? '' : 'Open “Your wizard” to pick your name and robes. ') + 'Headphones work best. Lightning makes bright flashes.'); const j = Q.get('join'); if (j) { menu.go('find'); $('jcode').value = j.slice(0, 5); }
  requestAnimationFrame(t => { last = t; frame(t); }); Promise.all([handsReady, soundReady]).then(() => { allReady = true; loadNote(); voice.load(); if (cyc.checked) setCycle(true); });
}
