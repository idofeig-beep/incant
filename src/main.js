import * as THREE from 'three';
import { createWorld } from './world.js';
import { createPost } from './post.js';
import { createView } from './view.js';
import { createPlayer } from './player.js';
import { createSpells } from './spells.js';
import { createAudio } from './audio.js';
import { createVoice } from './voice.js';
import { createPerf } from './perf.js';
import { createAvatars } from './avatar.js';
import { createPlayers, safeLook } from './players.js';
import { createNet, clean } from './net.js';
import { createCombat } from './combat.js';
import { createBots } from './bots.js';
import { createTouch, isTouch } from './touch.js';
import { createMenu } from './menu.js';
import { SPELLS } from './spell-list.js';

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

// Start-up order: the field and your wizard first, then the menu. Hands, spells, sounds and the spell listener follow behind it.
const mark = (n => (window.__load = {}, k => { window.__load[k] = Math.round(performance.now()); }))(), refresh = perf.measureRefresh();
const audio = createAudio(), voice = createVoice({ spells: SPELLS, onSpell: heard }); go.textContent = 'Loading'; mark('scripts');
const world = await createWorld({ renderer, camera, quality: perf.quality, mobile: TOUCH }); mark('world'); go.textContent = 'Loading 60%';
const avatars = await createAvatars({ renderer, envMap: world.envMap, sunDir: world.sunDir, sunColor: world.sunColor }); avatars.lights = world.lights; mark('wizard'); go.textContent = 'Loading 80%';
const view = { ready: false, scene: new THREE.Scene(), fxScene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(50, 1, .01, 10), palm: new THREE.Object3D(), light: { pos: new THREE.Vector3(), color: new THREE.Color() }, bookGlow: { fire: 0, lightning: 0 }, update() { }, cast() { }, castPoint(c, o) { return o.set(.25, -.2, -.8).applyMatrix4(c.matrixWorld); } };   // stands in until the real hands arrive
const post = createPost({ renderer, quality: perf.quality, mobile: TOUCH });
const net = createNet({ local: Q.has('local') }), players = createPlayers({ world, avatars, audio, net, camera });
let stepN = 0;
const player = createPlayer({ camera, height: world.height, onStep: (k, land) => { if (!audio.ready || (!land && ++stepN % 2)) return; audio.play('step', { gain: (land ? audio.MIX.land : audio.MIX.step) * Math.min(1.1, k), rate: land ? .8 : 1, vary: .12 }); } });
// face the sun, a little to one side: the best first look
player.yaw = Math.atan2(-world.sunDir.x, -world.sunDir.z) + .42;
const spells = createSpells({ world, view, camera, audio, player, post });

// ---- who you are
let look; try { look = safeLook(JSON.parse(store.get('look', 'null')), avatars); } catch { look = avatars.defaultLook(net.me); } if (store.get('look', null) === null) look = safeLook(avatars.defaultLook(net.me), avatars);
const self = avatars.make(look), selfSt = { speed: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, onGround: true, listening: 0, talk: 0 }; world.scene.add(self.group); 
net.profile = { name: clean(store.get('name', ''), 16), look }; spells.me = net.me;

// ---- input: one button. Hold it, speak.
let holding = false, listenAmt = 0, casts = 0, playing = false, entered = false, time = 0, sayT = 0, loops = null, pressAt = 0, micMuted = false, selfTurn = .35;
// A new spell can follow 2.5 s after the last. One spoken just before that is kept and goes off the moment it can.
let readyAt = 0, queued = null;
function heard(label) { if (combat.down) return; if (time < readyAt) { if (readyAt - time < 1) queued = label; return; } queued = null; readyAt = time + 2.5; casts++; spells.cast(label); message(''); }
function message(t, secs = 3.5) { if (t) say.textContent = t; say.classList.toggle('on', !!t); sayT = t ? time + secs : 0; }
function hold(on) {
  if (on === holding || (on && !playing)) return; holding = on; voice.listen(on); dot.classList.toggle('hear', on);
  if (on) { pressAt = time; if (voice.mic !== 'on' && voice.mic !== 'asking') message(micHelp(), 6);  else if (!voice.ready) message(voice.error ? 'The spell listener could not load. Press 1 or 2 to cast.' : 'Still learning to hear you, one moment…', 3); }
  else { const n = casts; if (time - pressAt > .5) setTimeout(() => { if (casts === n && !holding && playing && audio.ready) audio.play('fizzle', { gain: .5 }); }, 950); }
}
function setMic(on) { micMuted = !on; voice.setMuted(micMuted); $('mic').textContent = micMuted ? 'Voice chat off' : ''; store.set('mic', on ? 1 : 0); menu.mic(on); }
const micHelp = () => voice.mic === 'denied' ? 'The microphone is blocked. Allow it in the address bar, or press 1 and 2 to cast.' : 'No microphone found. Press 1 for Fireball, 2 for Lightning.';
addEventListener('mousedown', e => { if (playing && e.button === 0) hold(true); else if (entered && !playing && menu.screen === 'enter') lock(); }); addEventListener('mouseup', e => { if (e.button === 0) hold(false); }); addEventListener('blur', () => hold(false)); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (playing && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) player.look(e.movementX, e.movementY); });
addEventListener('keydown', e => {
  if (e.code === 'Tab' && entered && (playing || menu.tab)) { e.preventDefault(); if (e.repeat) return; toggleTab(); return; }
  if (!playing || e.repeat) return; if (e.code === 'Digit1') heard('fire'); if (e.code === 'Digit2') heard('lightning');
  if (e.code === 'KeyM') setMic(micMuted);
});
async function lock() { if (TOUCH) { touch.fullscreen(); setPlaying(true); return; } try { const r = canvas.requestPointerLock({ unadjustedMovement: true }); if (r?.catch) await r.catch(() => canvas.requestPointerLock()); } catch { } setTimeout(() => { if (!playing && entered && !menu.tab && menu.screen !== 'pause') { menu.screen = 'enter'; menu.show(false); message('Click to enter', 999); } }, 250); }
const startLoops = () => { if (!loops) loops = { listen: audio.loop('listen', { gain: 0 }) }; };
function toggleTab() { if (menu.tab) { menu.setTab(false); lock(); } else { menu.setTab(true); if (TOUCH) setPlaying(false); else document.exitPointerLock(); } }
// stepping out of the menu into the field
async function enter() {
  entered = true; audio.ctx.resume();
  await mic(); if (!view.ready || !audio.ready) { menu.note('Opening your spellbook…'); await Promise.all([handsReady, soundReady]); } if (!entered) return; menu.note(''); startLoops(); lock();
}
const mic = async () => { if (voice.mic === 'off') { menu.note('Allow the microphone so the field can hear your spells.'); await Promise.race([voice.startMic(audio.ctx), new Promise(r => setTimeout(r, 20000))]); menu.note(''); } };
voice.onTrack = t => net.setTrack(t);
document.addEventListener('pointerlockchange', () => setPlaying(document.pointerLockElement === canvas));
function setPlaying(on) {
  playing = on; player.enabled = on && !combat.down; dot.classList.toggle('on', on); if (on) { menu.setTab(false); menu.show(false); menu.screen = 'play'; message(''); self.group.visible = false; touch?.show(true); if (!casts) setTimeout(() => { if (!casts && playing && !bots.on && voice.mic === 'on') message(TOUCH ? 'Hold the round button and say “Fireball”' : 'Hold left click and say “Fireball”', 9); }, 1500); return; }
  hold(false); touch?.show(false); if (entered && !menu.tab) { message(''); menu.show(true); menu.pause(); }
}
function place() { const a = Math.random() * 6.283, r = net.peers.size ? 4 + Math.random() * 5 : 0; player.pos.set(Math.cos(a) * r, 0, Math.sin(a) * r); player.pos.y = world.height(player.pos.x, player.pos.z); player.vel.set(0, 0, 0); player.yaw = sunYaw + .42; player.pitch = -.05; }
const sunYaw = Math.atan2(-world.sunDir.x, -world.sunDir.z);

const touch = TOUCH ? createTouch({ player, hold, jump: on => { player.keys.Space = on ? 1 : 0; }, tab: toggleTab, pause: () => setPlaying(false) }) : null; if (touch) { player.stick = touch; $('tab').addEventListener('click', e => { if (!e.target.closest('button,input')) toggleTab(); }); }
const nameOf = id => net.peers.get(id)?.name || bots.nameOf(id) || 'A wizard';

// ---- lobbies
const menu = createMenu({ store, net, avatars, look, actions: {
  quick: async () => { audio.ctx.resume(); await mic(); menu.search(true); net.quick(); }, cancelQuick: () => { net.cancelQuick(); net.leave(); menu.search(false); menu.note(''); },
  playtest, solo: () => { bots.stop(); net.cancelQuick(); net.leave(); place(); enter(); }, create: async (name, isPrivate) => { await mic(); net.create({ name, isPrivate }); }, join: async (id, host) => { await mic(); menu.note('Joining…'); const e = await net.join(id, host); if (e) menu.note(e === 'cancelled' ? '' : e); },
  resume: () => lock(), leave: () => { entered = false; bots.stop(); combat.reset(); net.cancelQuick(); net.leave(); menu.search(false); menu.go('home'); }, screen: () => { }, turn: d => { selfTurn += d; },
  look: () => { self.setLook(look); view.setLook?.(look); store.set('look', JSON.stringify(look)); clearTimeout(lookT); lookT = setTimeout(() => net.setProfile(net.profile), 200); }, mic: on => setMic(on), name: v => { const n = clean(v, 16); store.set('name', n); net.profile.name = n; clearTimeout(lookT); lookT = setTimeout(() => net.setProfile(net.profile), 400); } } }); let lookT = 0;
const combat = createCombat({ view, camera, player, spells, net, audio, message, nameOf, respawn: () => { place(); player.enabled = playing; spells.vanish(player.pos, false); } });
const bots = createBots({ world, players, spells, combat, net }); { const f = combat.onHurt; combat.onHurt = (p, m) => { f(p, m); const o = players.all.get(p.id); if (o && m.h > 0 && (m.s === 'fire' || m.s === 'lightning')) spells.cling(o, m.s); }; }
function playtest() { net.cancelQuick(); net.leave(); combat.reset(); place(); player.yaw = sunYaw + .42; bots.start(player.pos.x, player.pos.z, player.yaw); enter().then(() => setTimeout(() => { if (playing && bots.on) message('Step into a glowing ring to get hit. Cast at the wizards to hit them.', 8); }, 700)); }
players.onVanish = (p, gone) => spells.vanish(p, gone);
Object.assign(net.on, {
  lobbies: menu.lobbies, relay: menu.lobbies, search: s => { if (!s) menu.search(false); },
  lobby: L => { bots.stop(); combat.reset(); place(); if (!entered) enter(); setTimeout(() => { if (net.lobby === L && playing && net.peers.size === 0) message(L.private ? `Your private lobby is open. Code ${L.id}` : `Your lobby is open. Code ${L.id}`, 7); }, 900); },
  join: p => { players.add(p); if (menu.tab) menu.people(); }, leave: p => { players.remove(p); if (menu.tab) menu.people(); }, profile: p => { players.rename(p); if (menu.tab) menu.people(); if (playing && !p.greeted) { p.greeted = true; message(`${p.name} is here`, 3); } },
  dropped: (p, why) => { if (playing) message(why === 'could not connect' ? 'A player could not connect to you.' : `${p.name} left`, 3); }, voice: p => { const o = players.all.get(p.id); if (o && !o.voice) o.voice = audio.voice(p.stream); },
  event: (p, m) => { // spells from other players, checked before they touch the world
    const o = players.all.get(p.id); if (!o || o.tokens < 1) return; o.tokens--; const v3 = (a, lim) => Array.isArray(a) && a.length === 3 && a.every(x => Number.isFinite(x) && Math.abs(x) < lim), near = (x, z, d) => Math.hypot(x - o.pos.x, z - o.pos.z) < d, id = typeof m.i === 'string' ? m.i.slice(0, 16) : '';
    if (m.k === 'hurt') { o.tokens++; combat.onHurt(p, m); return; }
    if (m.k === 'cast' && (m.s === 'fire' || m.s === 'lightning')) spells.remoteCast(o.av, m.s); else if (m.k === 'ball' && v3(m.p, 600) && v3(m.v, 45) && near(m.p[0], m.p[2], 12)) spells.ball(tv.set(...m.p), tv2.set(...m.v), id, false, p.id);
    else if (m.k === 'bolt' && Number.isFinite(m.x) && Number.isFinite(m.z) && near(m.x, m.z, 70)) spells.strike(tv.set(m.x, world.height(m.x, m.z), m.z), p.id); else if (m.k === 'hit' && v3(m.p, 600)) { o.tokens++; spells.hit(id, tv.set(...m.p)); } } });
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3(); spells.onEvent = m => { if (net.peers.size) net.send(m); };

// ---- settings
const cyc = $('cyc'); cyc.checked = store.get('cycle', '0') === '1'; let cycling = false; const setCycle = on => world.setCycle(on).then(() => { cycling = on; }).catch(e => { cyc.checked = false; console.warn('cycle', e); }); cyc.onchange = () => { store.set('cycle', cyc.checked ? 1 : 0); setCycle(cyc.checked); };
const vol = $('vol'), sens = $('sens'), gfx = $('gfx'), sf = $('showfps'), vv = $('vvol'); vv.value = store.get('voices', 1);
vol.value = store.get('vol', .9); sens.value = store.get('sens', 1); gfx.value = store.get('gfx', 'auto'); sf.checked = store.get('fps', '1') === '1';
const apply = () => { audio.setVolume(+vol.value); audio.setVoices(+vv.value); player.sens = +sens.value; $('fps').style.display = sf.checked ? '' : 'none'; }; apply();
vol.oninput = () => { store.set('vol', vol.value); apply(); }; vv.oninput = () => { store.set('voices', vv.value); apply(); }; sens.oninput = () => { store.set('sens', sens.value); apply(); }; sf.onchange = () => { store.set('fps', sf.checked ? 1 : 0); apply(); };
gfx.onchange = () => { store.set('gfx', gfx.value); perf.choose(gfx.value); };
perf.onChange = (q, scale) => { world.setQuality(q); post.setQuality(q); size(); };

function size() { const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, TOUCH ? 1.75 : 2); renderer.setPixelRatio(1); renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false); post.setSize(Math.round(w * dpr), Math.round(h * dpr), perf.scale); camera.aspect = view.camera.aspect = w / h; camera.updateProjectionMatrix(); view.camera.updateProjectionMatrix(); }
addEventListener('resize', size); size();

const baseTune = { env: 1, sun: 1 }; let netT = 0; const fwd = new THREE.Vector3(), look3 = new THREE.Vector3(), vs = { time: 0, mainCamera: camera, speed: 0, bob: 0, lookX: 0, lookY: 0, onGround: true, landing: 0, listening: 0, mic: 0 }, ps = { time: 0, dt: 0, shock: 0, flash: 0, listen: 0, exposure: 1 };
function simulate(dt) {
  // the hour comes from the real clock, so everyone in a lobby shares the same sky. One full day is 12 minutes.
  if (cycling) { world.timeOfDay = (Date.now() / 720000 + .18) % 1; if (view.tune) { view.tune.env = baseTune.env * world.envIntensity; view.tune.sun = baseTune.sun; } if (avatars.tune) avatars.tune.amb = .12 + .88 * world.envIntensity; }
  time += dt; if (queued && time >= readyAt) heard(queued); player.slow = combat.slow > 0; if (combat.down) player.enabled = false; player.update(dt); combat.update(dt, time); audio.duck(holding); if (playing) audio.weather(time); const inMenu = !entered || (!playing && menu.screen === 'look');
  if (inMenu) menuCamera(dt); else self.group.visible = false; view.scene.visible = view.fxScene.visible = !inMenu;
  bots.update(dt, time, playing); players.update(dt); avatars.flash = world.flash; if ((netT += dt) > 1 / 30 && net.peers.size) { netT %= 1 / 30; const p = player; net.sendState(p.pos.x, p.pos.y, p.pos.z, p.yaw, p.pitch, p.vel.x, p.vel.y, p.vel.z, (p.onGround ? 1 : 0) | (holding ? 2 : 0), micMuted ? 0 : voice.level, combat.down ? 0 : Math.max(1, Math.round(combat.hp))); } listenAmt += ((holding ? 1 : 0) - listenAmt) * (1 - Math.exp(-9 * dt));
  vs.time = time; vs.speed = player.speed; vs.bob = player.bob; vs.lookX = player.lookX; vs.lookY = player.lookY; vs.onGround = player.onGround; vs.landing = player.landing; vs.listening = holding ? 1 : 0; vs.mic = holding ? voice.level : 0;
  view.update(dt, vs); spells.update(dt, time, holding, voice.level); world.update(dt, time, player.pos, player.vel, player.onGround);
  if (loops) { loops.listen.set(holding ? audio.MIX.listen * (.6 + voice.level * .6) : 0, holding ? .15 : .25); loops.listen.rate(1 + voice.level * .1); }
  camera.getWorldDirection(fwd); audio.listener(camera.position, fwd); player.endFrame(); if (sayT && time > sayT) message('');
}
// in the menu you stand in the field yourself, lit by the evening
let mcx = 0, mcd = 3.6; function menuCamera(dt) {
  const close = menu.screen === 'look' ? 1 : 0; mcd += ((close ? 4.15 : 4.1) - mcd) * (1 - Math.exp(-4 * dt)); mcx += ((close ? .8 : 1.05) - mcx) * (1 - Math.exp(-4 * dt)); const p = player.pos, a = sunYaw + 2.15 + Math.sin(time * .13) * .05, nx = Math.sin(a), nz = Math.cos(a);
  const ox = -nz * mcx, oz = nx * mcx; camera.position.set(p.x + nx * mcd + ox, p.y + 1.45 + Math.sin(time * .5) * .012, p.z + nz * mcd + oz); camera.position.y = Math.max(camera.position.y, world.height(camera.position.x, camera.position.z) + .9); look3.set(p.x + ox, p.y + (close ? 1.42 : 1.3), p.z + oz); camera.fov = 44; camera.updateProjectionMatrix(); camera.lookAt(look3); camera.updateMatrixWorld();
  self.group.visible = true; self.group.position.copy(p); selfSt.yaw = a + Math.PI + selfTurn; selfSt.talk = voice.level; self.update(dt, selfSt);
}
function draw(dt) {
  renderer.info.reset(); perf.begin(); post.begin(); gl.depthRange(0, .05); renderer.render(view.scene, view.camera); gl.depthRange(.05, 1); renderer.render(world.scene, camera); gl.depthRange(0, .05); renderer.render(view.fxScene, view.camera); gl.depthRange(0, 1);
  ps.time = time; ps.dt = dt; ps.shock = spells.shock; ps.flash = world.flash * .5; ps.gloom = spells.gloom || 0; ps.exposure = 1 - .6 * ps.gloom; ps.listen = listenAmt; post.render(ps); perf.end();
}
let last = performance.now(), fpsN = 0, fpsT = last, worst = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; const dt = Math.min(.05, Math.max(.0005, raw)); worst = Math.max(worst, raw); simulate(dt); draw(dt); perf.tick(raw);
  fpsN++; if (now - fpsT > 500) { if (sf.checked) $('fps').textContent = `${Math.round(fpsN * 1000 / (now - fpsT))} fps` + (perf.gpuMs ? `\nGPU ${perf.gpuMs.toFixed(1)} ms` : ''); fpsN = 0; fpsT = now; worst = 0; }
}
// ---- prepare graphics for the exact target they are drawn into, in parallel, with everything switched on once
async function warm(pairs) {
  const hidden = []; for (const [sc] of pairs) sc.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  const old = renderer.getRenderTarget(); renderer.setRenderTarget(post.target); const jobs = pairs.map(([sc, c]) => renderer.compileAsync(sc, c)); for (const o of hidden) o.visible = false; renderer.setRenderTarget(old); await Promise.all(jobs); return hidden;
}
const firstDraw = (pairs, hidden) => { for (const o of hidden) o.visible = true; const ac = renderer.autoClear; renderer.setRenderTarget(warmRT); for (const [sc, c] of pairs) renderer.render(sc, c); renderer.setRenderTarget(null); for (const o of hidden) o.visible = false; };   // a tiny off-screen draw, so the driver finishes its own work too
const warmRT = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
setMic(store.get('mic', '1') === '1');
window.__game = { combat, bots, playtest, touch, net, players, avatars, menu, self, look, enter, place, setPlaying, world, view, post, player, spells, audio, voice, camera, renderer, perf, simulate, draw, heard, hold(v) { playing = true; hold(v); playing = false; }, get time() { return time; } };
go.textContent = 'Loading 90%';
{ const fx = [spells.particles.mesh, ...spells.meshes]; for (const m of fx) world.scene.remove(m); await warm([[world.scene, camera]]); for (const m of fx) world.scene.add(m); }
await refresh; simulate(.004); draw(.004); mark('menu');
const handsReady = (async () => {
  const real = await createView({ renderer, envMap: world.envMap, sunDir: world.sunDir, sunColor: world.sunColor }); real.fxScene.add(...view.fxScene.children); const b = view.bookGlow; Object.assign(view, real); view.camera.aspect = innerWidth / innerHeight; view.camera.updateProjectionMatrix(); view.setLook?.(look); baseTune.env = view.tune?.env ?? 1; baseTune.sun = view.tune?.sun ?? 1; void b; mark('hands');
  const pairs = [[view.scene, view.camera], [view.fxScene, view.camera], [world.scene, camera]]; const hidden = await warm(pairs); firstDraw(pairs, hidden); view.ready = true; mark('spells');
})(), soundReady = audio.load().catch(e => console.warn('sound', e)).then(() => mark('sound'));
if (TEST) { await Promise.all([handsReady, soundReady]); voice.load(); $('menu').style.display = Q.has('menu') ? '' : 'none'; entered = !Q.has('menu'); menu.screen = entered ? 'play' : 'home'; menu.ready(); window.__ready = true; }
else {
  menu.ready(); menu.note((net.profile.name ? '' : 'Open “Your wizard” to pick your name and robes. ') + 'Headphones work best. Lightning makes bright flashes.'); const j = Q.get('join'); if (j) { menu.go('find'); $('jcode').value = j.slice(0, 5); }
  requestAnimationFrame(t => { last = t; frame(t); }); Promise.all([handsReady, soundReady]).then(() => { voice.load(); if (cyc.checked) setCycle(true); });
}
