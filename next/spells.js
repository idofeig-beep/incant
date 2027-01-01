// The spells. cast() is called for any wizard run on this computer (you, your copy, bots you host); everything else here is how the
// spells fly, land and look. Other players' spells arrive as small messages and go through the same functions.
import * as THREE from 'three';
import { createParticles, P, getNoise, FIRE_GLSL } from './particles.js';
import { createBolts } from './bolts.js';
import { createWonders } from './wonders.js';
import { SPELL } from './spell-list.js';
const { random, sin, cos, PI } = Math, R = (a, b) => a + random() * (b - a), clamp = (x, a, b) => x < a ? a : x > b ? b : x;
// how much a hit hurts; near is 1 in the middle and 0 at the edge
export const HARM = { fire: n => 12 + 30 * n, lightning: n => 14 + 36 * n, freeze: () => 14, meteor: n => 20 + 60 * n }, REACH = { fire: 5.5, lightning: 5, freeze: 2.1, meteor: 9.5 }, PUSH = { fire: 11, lightning: 7.5, freeze: 2.5, meteor: 17 }, MIGHT = { fire: 100, lightning: 85, freeze: 30, meteor: 520 };
export function createSpells(G) {
  const { world, view, camera, audio, player, players, solid, walls, net } = G, map = G.map, M = audio.MIX;
  const H = world.height, px = createParticles(7000, world.sunDir, world.sunColor), hx = createParticles(700, world.sunDir, new THREE.Color(2, 1.8, 1.6), true);
  world.scene.add(px.mesh); view.fxScene.add(hx.mesh);
  const palmB = createBolts(160); view.fxScene.add(palmB.mesh);
  // up to three strikes at once, so a whole lobby can call lightning together
  const strikes = Array.from({ length: 3 }, () => { const o = { sky: createBolts(1500), ground: createBolts(300), at: new THREE.Vector3(), t: 9, jit: -1, arcs: 0, arcJit: 0, sx: 0, sz: 0 }; o.sky.mesh.renderOrder = o.ground.mesh.renderOrder = 26; world.scene.add(o.sky.mesh, o.ground.mesh); return o; });
  px.mesh.renderOrder = 25; palmB.u.uC.value.setRGB(.5, .65, 1);
  let T = 0, palmFire = 0, palmIce = 0, palmVolt = 0, palmGlow = null, palmV = new THREE.Vector3(), dir = new THREE.Vector3(), acc = 0, accH = 0, flickT = 0, shock = 0;
  let storm = 0, gloom = 0; const later = [], after = (t, f) => later.push({ t: T + t, f });
  const s = { shock: 0, cast, event, update, active: 0, ball, strike, hit, blast, explode, particles: px, meshes: [], after, leaves, aim, pickAt, lit, vanish, cling, shieldHit, handOf, burn: (...a) => burn(...a), fireAt, H };
  const num = b => b === players.me ? undefined : +b.id.slice(b.owner.length + 1), say = (b, o) => net.send({ o: num(b), ...o }), r2 = v => +v.toFixed(2), arr = v => [r2(v.x), r2(v.y), r2(v.z)], mine = id => { const b = id && players.get(id); return !!b && b.own; };
  // ---- four lights are shared by everything that glows; each frame the four that matter most get them
  const lights = world.lights, want = Array.from({ length: 24 }, () => ({ x: 0, y: 0, z: 0, rad: 0, r: 0, g: 0, b: 0, w: 0 })); let nw = 0;
  function lit(x, y, z, rad, r, gg, b) { if (nw >= 24) return; const o = want[nw++], c = camera.position; o.x = x; o.y = y; o.z = z; o.rad = rad; o.r = r; o.g = gg; o.b = b; o.w = (r + gg + b) * rad / (20 + Math.hypot(x - c.x, y - c.y, z - c.z)); }
  function shine() { for (let i = 0; i < 4; i++) { let best = -1; for (let j = 0; j < nw; j++) if (want[j].w > 0 && (best < 0 || want[j].w > want[best].w)) best = j; const q = lights[i]; if (best < 0) { q.color.setRGB(0, 0, 0); continue; } const o = want[best]; q.pos.set(o.x, o.y, o.z); q.radius = o.rad; q.color.setRGB(o.r, o.g, o.b); o.w = 0; } nw = 0; }

  // the field takes a few scorch marks per frame, so big scars are fed in over several frames
  const marks = []; const burn = (x, z, radius, amount = 1, heat = 1) => { if (marks.length < 90) marks.push({ x, z, radius, amount, heat }); };
  const ballGeo = new THREE.PlaneGeometry(2, 2), mkBall = () => { const m = new THREE.Mesh(ballGeo, new THREE.ShaderMaterial({ uniforms: { uN: { value: getNoise() }, uT: { value: 0 }, uV: { value: new THREE.Vector3() }, uS: { value: .5 }, uA: { value: 1 }, uI: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `uniform vec3 uV; uniform float uS; varying vec2 q; varying float vK; void main(){ vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); vec3 v=(viewMatrix*vec4(uV,0.)).xyz; vec3 t=normalize(c.xyz); vec2 d=(v-t*dot(v,t)).xy; float l=length(d); d=l>.001?d/l:vec2(0.,1.); vK=min(l*.055,1.6); q=position.xy; vec2 o=d*(position.y-(1.-position.y)*.5*vK)+vec2(d.y,-d.x)*position.x; c.xy+=o*uS; gl_Position=projectionMatrix*c; }`,
    fragmentShader: `uniform sampler2D uN; uniform float uT,uA,uI; varying vec2 q; varying float vK; ${FIRE_GLSL} void main(){ vec2 p=q; float back=max(-p.y,0.); p.x*=1.+back*.8; float r=length(p*vec2(1.,p.y<0.?.62+.2/(.3+vK):1.)); vec4 a=texture2D(uN,q*.22+vec2(uT*.13,uT*1.15)); vec4 b=texture2D(uN,q*.5+vec2(-uT*.21,uT*1.9)); float n=a.r*.65+b.g*.45; float d=.78-r*1.25+(n-.52)*(.55+back*1.3); float h=smoothstep(0.,.62,d); float al=smoothstep(0.,.12,d); vec3 c=mix(fireCol(h*(.82+.3*b.b))*1.25,mix(vec3(.10,.42,1.1),vec3(1.5,2.3,3.1),clamp(h*1.1+b.b*.25-.1,0.,1.))*(.55+1.1*h),uI)*al; float halo=pow(max(0.,1.-length(q)),2.)*.55; gl_FragColor=vec4((c+mix(vec3(1.9,.55,.1),vec3(.25,.75,1.7),uI)*halo)*uA,al*.85*uA); }` })); m.frustumCulled = false; m.visible = false; m.renderOrder = 27; return m; };
  const balls = Array.from({ length: 14 }, () => { const o = { mesh: mkBall(), id: '', kind: 'fire', by: null, on: false, pos: new THREE.Vector3(), prev: new THREE.Vector3(), mark: new THREE.Vector3(), vel: new THREE.Vector3(), t: 0, snd: null, acc: 0 }; world.scene.add(o.mesh); return o; });
  const rocks = Array.from({ length: 4 }, () => { const o = { mesh: mkBall(), on: false, t: 0, at: new THREE.Vector3(), from: new THREE.Vector3(), pos: new THREE.Vector3(), by: null, acc: 0 }; world.scene.add(o.mesh); return o; }), FALL = 1.55;
  const palmBall = mkBall(); view.fxScene.add(palmBall);
  const W = createWonders({ ...G, px, hx, lit, after, leaves, burn: (...a) => burn(...a), handOf: (b, o) => handOf(b, o) }); s.W = W;
  s.meshes.push(...strikes.flatMap(k => [k.sky.mesh, k.ground.mesh]), ...balls.map(b => b.mesh), ...rocks.map(b => b.mesh), ...W.meshes);
  const fires = []; for (const l of lights) l.color.setRGB(0, 0, 0);

  // ---- aiming. You do not have to be exact: an enemy near the crosshair is locked when the spell leaves your hand. They can still step aside.
  const eye = new THREE.Vector3(), to = new THREE.Vector3(), look = new THREE.Vector3();
  function pickAt(from, dirv, test, range, cone) {
    let best = null, bs = 1e9; const all = G.crystals?.on ? G.crystals.list : G.horde?.list, n = players.list.length + (all ? all.length : 0);
    for (let i = 0; i < n; i++) { const b = i < players.list.length ? players.list[i] : all[i - players.list.length]; if (!test(b)) continue; to.set(b.pos.x - from.x, b.pos.y + b.h * .55 - from.y, b.pos.z - from.z); const d = to.length(); if (d > range || d < .2) continue; const an = Math.acos(clamp(to.dot(dirv) / d, -1, 1)), lim = Math.max(cone, Math.atan(1.35 / d)); if (an > lim) continue; const q = an + d * .0015; if (q < bs && solid.clear(from, 0, b.pos, b.h * .6)) { bs = q; best = b; } }
    return best;
  }
  const foeOf = (b, k = '') => c => c.kind === 'crystal' ? !!b.team && c.team !== b.team && c.hp > 0 && k !== 'silence' && k !== 'freeze' : c.hp > 0 && !c.down && (c.kind === 'monster' || (players.foes(b, c) && !(c.cloaked > 0 && !(c.shown > 0) && c.pos.distanceTo(b.pos) > 5))), friendOf = b => c => c.kind !== 'monster' && c.kind !== 'crystal' && c !== b && !c.down && (!b.team || !players.foes(b, c));
  // where a spell of this kind, cast now by b, should go: { t: who, x, y, z: the spot, wall: hit something solid }
  function aim(b, kind, max = 70) {
    const S = SPELL[kind], o = { t: null, x: 0, y: 0, z: 0, d: max, kind: '' }; if (b === players.me) { eye.copy(camera.position); camera.getWorldDirection(look); } else { eye.set(b.pos.x, b.pos.y + 1.6, b.pos.z); look.set(-sin(b.yaw) * cos(b.pitch), sin(b.pitch), -cos(b.yaw) * cos(b.pitch)); }
    if (b.aimAt) { look.set(b.aimAt.x - eye.x, b.aimAt.y - eye.y, b.aimAt.z - eye.z).normalize(); }
    if (S.aim === 'foe') o.t = pickAt(eye, look, foeOf(b, kind), kind === 'meteor' ? 60 : 70, .15); else if (S.aim === 'friend') o.t = pickAt(eye, look, friendOf(b), 30, .2); else if (S.aim === 'any') o.t = pickAt(eye, look, c => c.kind !== 'monster' && c.kind !== 'crystal' && c !== b && !c.down && !(c.cloaked > 0 && players.foes(b, c)), 30, .2); else if (S.aim === 'soul') o.t = soulNear(b, eye, look);
    const d = solid.ray(eye.x, eye.y, eye.z, look.x, look.y, look.z, max); o.d = d < 0 ? max : d; o.x = eye.x + look.x * o.d; o.y = eye.y + look.y * o.d; o.z = eye.z + look.z * o.d; o.kind = d < 0 ? 'sky' : solid.hit.kind; o.lx = look.x; o.ly = look.y; o.lz = look.z; o.nx = d < 0 ? 0 : solid.hit.nx; o.ny = d < 0 ? 0 : solid.hit.ny; o.nz = d < 0 ? 0 : solid.hit.nz; return o;
  }
  function soulNear(b, from, l) { let best = null, bs = .42; for (const c of players.list) { if (!c.down || !c.soul || c === b || c.copy || (b.team && players.foes(b, c))) continue; const d = c.soul.distanceTo(b.pos); if (d > 12) continue; to.set(c.soul.x - from.x, c.soul.y + .9 - from.y, c.soul.z - from.z).normalize(); const an = d < 2.2 ? 0 : Math.acos(clamp(to.dot(l), -1, 1)); if (an < bs) { bs = an; best = c; } } return best; }
  s.soulNear = b => { eye.copy(camera.position); camera.getWorldDirection(look); return soulNear(b, eye, look); };

  // ---- casting
  let ballN = 0; const lp = new THREE.Vector3(), lv = new THREE.Vector3(), hv = new THREE.Vector3();
  function handOf(b, out) { if (b === players.me && !b.seenFromOutside) { view.castPoint(camera, out); return out; } if (b.av && b.av.group.visible) b.av.palm(out); if (!b.av?.group.visible || !(out.distanceToSquared(b.pos) < 16)) { if (b.av?.group.visible) s.odd = { id: b.id, st: { ...b.st }, out: out.toArray(), yaw: b.yaw }; out.set(b.pos.x - sin(b.yaw) * .5, b.pos.y + 1.25, b.pos.z - cos(b.yaw) * .5); } return out; }
  function cast(b, kind, A = null) {
    const S = SPELL[kind], self = b === players.me; A ||= aim(b, kind, kind === 'blink' ? 16 : kind === 'stonewall' ? 20 : 70); say(b, { k: 'cast', s: kind }); s.active++; if (b.cloaked > 0) b.shown = 1.3;
    if (self) { view.cast(kind, S.pose); audio.play('page', { gain: M.page, when: .25 }); player.kick(.1, .6); } else gesture(b, kind);
    hand(b, kind); const go = (t, f) => after(t, () => { if (!b.down && players.get(b.id) === b) f(); });
    if (kind === 'fire' || kind === 'freeze') go(.2, () => { palmFire = self ? 0 : palmFire; palmIce = self ? 0 : palmIce; handOf(b, lp); const ice = kind === 'freeze', sp = ice ? 25 : 33; if (A.t && (A.t.hp > 0)) { const q = A.t, d = Math.hypot(q.pos.x - lp.x, q.pos.z - lp.z), lead = Math.min(.45, d / sp) * .5; lv.set(q.pos.x + q.vel.x * lead - lp.x, q.pos.y + q.h * .55 - lp.y, q.pos.z + q.vel.z * lead - lp.z); if (!ice) lv.y += d * d / (sp * sp) * 1.7; } else lv.set(A.x - lp.x, A.y - lp.y, A.z - lp.z); if (self && lv.length() < 1.2) lv.set(A.lx, A.ly, A.lz); lv.normalize().multiplyScalar(sp); if (!ice && !A.t) lv.y += 1.1; const id = net.me.slice(0, 5) + (num(b) || 0) + '.' + (ballN++ % 1000); ball(lp, lv, id, b.id, kind); say(b, { k: 'ball', i: id, s: kind, p: arr(lp), v: arr(lv) }); if (self) { player.kick(.35, 3.2); player.shake(.22); } });
    else if (kind === 'lightning') { const at = new THREE.Vector3(); storm = 1; go(.14, () => { if (A.t && A.t.hp > 0) at.copy(A.t.pos); else { at.set(A.x, A.y, A.z); const q = b.pos, d = Math.hypot(at.x - q.x, at.z - q.z); if (d < 5) { at.x = q.x + A.lx * 5 / Math.max(.2, Math.hypot(A.lx, A.lz)); at.z = q.z + A.lz * 5 / Math.max(.2, Math.hypot(A.lx, A.lz)); at.y = solid.floor(at.x, at.z, q.y + 3); } } const up = solid.ray(at.x, at.y + 46, at.z, 0, -1, 0, 45); if (up >= 0) at.y = Math.max(at.y, at.y + 46 - up); strike(at, b.id); say(b, { k: 'bolt', p: arr(at) }); }); }
    else if (kind === 'meteor') go(.5, () => { const at = new THREE.Vector3(A.x, A.y, A.z); if (A.t && A.t.hp > 0) at.copy(A.t.pos); const q = b.pos, d = Math.hypot(at.x - q.x, at.z - q.z); if (d > 62) { at.x = q.x + (at.x - q.x) / d * 62; at.z = q.z + (at.z - q.z) / d * 62; at.y = solid.floor(at.x, at.z, at.y + 2); } meteor(at, b.id); say(b, { k: 'met', p: arr(at) }); });
    else if (kind === 'shield') go(.16, () => { b.shield = 60; b.shieldT = 7; W.ward(b); W.gust(b.pos, 3.4, 1.1); });
    else if (kind === 'stonewall') go(.22, () => { const yaw = self ? player.yaw : b.yaw; const far = Math.hypot(A.x - b.pos.x, A.z - b.pos.z); let d = A.kind === 'sky' ? 4.5 : Math.max(2.6, Math.min(8, far - (A.kind === 'ground' ? 0 : 1))); if (A.kind === 'ground' && far > 9) d = 4.5; const x = b.pos.x - sin(yaw) * d, z = b.pos.z - cos(yaw) * d, y = solid.floor(x, z, b.pos.y + 1.5), id = net.me.slice(0, 5) + (num(b) || 0) + 'w' + (ballN++ % 1000); walls.raise(id, x, y, z, yaw, b.id, b.team); say(b, { k: 'wal', i: id, p: arr({ x, y, z }), a: r2(yaw) }); });
    else if (kind === 'blink') go(.1, () => blink(b, A));
    else if (kind === 'fly') go(.15, () => { b.fly = 6; if (self) { player.vel.y = Math.max(player.vel.y, 5.5); player.onGround = false; } else { b.vel.y = 5; b.onGround = false; } W.takeoff(b); });
    else if (kind === 'heal') go(.2, () => { const t = A.t && !A.t.down ? A.t : b; W.heal(b, t); say(b, { k: 'heal', t: t.id }); after(.35, () => G.combat.apply(t, 'heal', b.id)); });
    else if (kind === 'arise') { if (A.t) { b.channel = 1; b.rising = { t: A.t, left: 2, x: b.pos.x, z: b.pos.z }; say(b, { k: 'ris', t: A.t.id }); W.arise(b, A.t); } else if (self) { G.message('Look at a fallen friend’s soul', 2); } }
    else if (kind === 'link') go(.2, () => { const t = A.t; if (!t) { if (self) G.message('Look at the wizard you want to link', 2); return; } b.link = { id: t.id, t: 10 }; G.combat.apply(t, 'link', b.id, { to: b.id }); W.link(b, t, 10); say(b, { k: 'lnk', t: t.id }); });
    else if (kind === 'copy') go(.2, () => G.copies?.make(b));
    else if (kind === 'cloak') go(.25, () => { const t = A.t || b; say(b, { k: 'clk', t: t.id }); G.combat.apply(t, 'cloak', b.id); W.cloak(t); });
    else if (kind === 'silence') go(.2, () => { const t = A.t; W.silence(b, t); if (!t) { if (self) G.message('Nobody there to silence', 2); return; } if (t.kind === 'monster') G.horde.stun(t, 5, b.id); else G.combat.apply(t, 'silence', b.id); say(b, { k: 'sil', t: t.id }); });
    return A;
  }
  function blink(b, A) {   // as far as you look, up to 16 m, never into something solid
    const self = b === players.me, from = b.pos.clone(), p = new THREE.Vector3(); let ok = false; const top = A.kind !== 'sky' && A.kind !== 'ground' && A.ny < .5;
    if (top) { for (const up of [.3, .6, .9]) { const x = A.x - A.nx * up, z = A.z - A.nz * up, y = solid.floor(x, z, A.y + 3.4); if (y > A.y - .6 && y < A.y + 3.4 && solid.fits(x, y + .02, z)) { p.set(x, y + .02, z); ok = true; break; } } }   // looking near the top of a wall puts you on it
    for (let d = Math.min(16, A.d) - .5; !ok && d > .8; d -= .6) { const x = eye.x + A.lx * d, z = eye.z + A.lz * d, yy = eye.y + A.ly * d, f = solid.floor(x, z, Math.max(yy, H(x, z)) + .2), y = A.ly > .12 && yy - f > 1.7 ? yy - 1.6 : f; if (solid.fits(x, y + .02, z) && y >= H(x, z) - .01) { p.set(x, y + .02, z); ok = true; } }
    if (!ok) { if (self) G.message('No room to blink there', 1.5); return; } W.blink(from, p); say(b, { k: 'blk', a: arr(from), p: arr(p) }); b.pos.copy(p); if (self) { player.blinked(p); } else { b.vel.multiplyScalar(.3); b.onGround = false; }
  }
  // ---- messages from the wizards other people run. Already checked for sane numbers and distance in main.js
  function event(b, m, v) {
    const k = m.k, t = m.t && players.get(m.t);
    if (k === 'cast') { gesture(b, m.s); hand(b, m.s); } else if (k === 'ball') ball(v.p, v.v, m.i, b.id, m.s === 'freeze' ? 'freeze' : 'fire'); else if (k === 'bolt') strike(v.p, b.id); else if (k === 'met') meteor(v.p.clone(), b.id); else if (k === 'wal') walls.raise(m.i, v.p.x, v.p.y, v.p.z, +m.a || 0, b.id, b.team);
    else if (k === 'blk') { W.blink(v.a, v.p); if (b.buf) b.buf.length = 0; b.pos.copy(v.p); } else if (k === 'heal' && t) { W.heal(b, t); after(.35, () => G.combat.apply(t, 'heal', b.id)); } else if (k === 'ris' && t) W.arise(b, t); else if (k === 'lnk' && t) { b.link = { id: t.id, t: 10 }; G.combat.apply(t, 'link', b.id, { to: b.id }); W.link(b, t, 10); }
    else if (k === 'clk' && t) { G.combat.apply(t, 'cloak', b.id); W.cloak(t); } else if (k === 'sil') { const q = t || G.horde?.get(m.t); W.silence(b, q); if (t) G.combat.apply(t, 'silence', b.id); else if (q && net.isHost()) G.horde.stun(q, 5, b.id); } else if (k === 'sh') shieldHit(b, +m.x || b.pos.x, +m.z || b.pos.z, !!m.d);
  }
  const rp = new THREE.Vector3(), CASTSND = { fire: 'cast', meteor: 'cast', freeze: 'frost_cast', lightning: 'arc' };
  function gesture(b, kind) { b.av?.cast(SPELL[kind]?.pose || 'fire'); }
  // the hand gathers the spell: seen on your own hand from close by, on others at theirs
  function hand(b, kind) {
    const self = b === players.me, n = CASTSND[kind]; if (self) { if (kind === 'fire' || kind === 'meteor') palmFire = 1; else if (kind === 'freeze') palmIce = palmFire = 1; else if (kind === 'lightning') palmVolt = 1; else palmGlow = { c: W.HUE[kind] || [1, 1, 1], t: 1 }; if (kind === 'meteor') after(.5, () => { palmFire = 0; }); }
    else { handOf(b, rp); } if (n) audio.play(n, { gain: M[n], vary: .08, wet: .2, ...(self ? {} : { pos: rp, ref: 5 }) });
    if (self) return; const c = W.HUE[kind]; for (let i = 0; i < 12; i++) after(i * .016, () => { if (b.cloaked > 0 && !(b.shown > 0)) return; handOf(b, rp); if (kind === 'fire' || kind === 'meteor') { px.add(P.FLAME, rp.x, rp.y, rp.z, R(-.3, .3), R(.1, .8), R(-.3, .3), R(.12, .3), R(.06, .14), 2, -2, .9, .8, .7); px.add(P.GLOW, rp.x, rp.y, rp.z, 0, 0, 0, .06, .5, 0, 0, 2.5, 1, .25); } else if (kind === 'lightning') { px.add(P.SPARK, rp.x, rp.y, rp.z, R(-3, 3), R(-1, 4), R(-3, 3), R(.08, .25), .005, 2, 6, 7, 9, 15); px.add(P.GLOW, rp.x, rp.y, rp.z, 0, 0, 0, .05, R(.2, .6), 0, 0, 1.2, 1.7, 3.2); } else { px.add(P.EMBER, rp.x, rp.y, rp.z, R(-.9, .9), R(-.2, 1.2), R(-.9, .9), R(.3, .8), R(.005, .01), 2, -.5, c[0] * 4, c[1] * 4, c[2] * 4); px.add(P.GLOW, rp.x, rp.y, rp.z, 0, 0, 0, .06, R(.25, .5), 0, 0, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5); } });
  }

  // ---- things that fly
  function ball(pos, vel, id, by = null, kind = 'fire') {
    const b = balls.find(b => !b.on) || balls[0]; b.snd?.stop(.05); b.pos.copy(pos); b.prev.copy(pos); b.mark.copy(pos); b.vel.copy(vel); b.id = id; b.by = by; b.kind = kind; b.on = true; b.t = 0; b.acc = 0; b.mesh.visible = true; const ice = kind === 'freeze'; b.mesh.material.uniforms.uI.value = ice ? 1 : 0; b.snd = audio.loop('fly', { pos: b.pos, ref: 5, gain: M.fly * (ice ? .6 : 1), rate: ice ? 1.6 : 1.05 });
    for (let i = 0; i < 14; i++) px.add(P.EMBER, b.pos.x, b.pos.y, b.pos.z, b.vel.x * R(.1, .5) + R(-3, 3), b.vel.y * .3 + R(-1, 3), b.vel.z * R(.1, .5) + R(-3, 3), R(.3, .8), R(.006, .014), 2.5, 3, ...(ice ? [2, 5, 9] : [9, 3.6, .7]));
  }
  function finish(b) { b.on = false; b.mesh.visible = false; b.snd?.stop(.04); b.snd = null; if (b.kind === 'freeze') shatter(b.pos, b.by); else explode(b.pos, b.by); }
  function hit(id, pos) { const b = balls.find(b => b.on && b.id === id); if (b) { if (pos) b.pos.copy(pos); finish(b); } }
  // torn grass: thrown out, then drifting down on the wind
  function leaves(x, y, z, n, out, up, sx = 0, sz = 0) { for (let i = 0; i < n; i++) { const a = R(0, 6.283), v = out * R(.3, 1), g = R(.55, 1.15), dry = random() < .3; px.add(P.LEAF, x + cos(a) * R(0, .6), y + R(.05, .4), z + sin(a) * R(0, .6), cos(a) * v + sx, up * R(.35, 1), sin(a) * v + sz, R(1.3, 3.2), R(.035, .1), 2.1, 2.6, g * (dry ? .5 : .2), g * (dry ? .4 : .34), g * .07); } }
  function vanish(p, gone) { const c = gone ? 1 : .5; for (let i = 0; i < 50 * c; i++) { const a = R(0, 6.283), y = p.y + R(.1, 1.8); px.add(P.EMBER, p.x + cos(a) * .3, y, p.z + sin(a) * .3, cos(a) * R(.3, 2.4), R(.4, 3), sin(a) * R(.3, 2.4), R(.8, 2.4), R(.006, .014), 1, -.6, 5, 4.4, 8); } for (let i = 0; i < 9 * c; i++) px.add(P.SMOKE, p.x + R(-.3, .3), p.y + R(.2, 1.5), p.z + R(-.3, .3), R(-.8, .8), R(.2, 1), R(-.8, .8), R(.9, 2), R(.4, .8), 1.5, -.4, .7, .68, .8); }
  // what stays on a wizard or a monster for a moment after a hit: small flames, sparks running over the robes, or frost
  function cling(o, kind) { if (o === players.me) return; const hh = o.h || 1.7, rr = o.r || .3; for (let i = 0; i < 16; i++) after(i * .055, () => { if (o.down || o.gone) return; const p = o.pos, k = 1 - i / 16; for (let j = 0; j < 3; j++) { const a = R(0, 6.283), q = R(.5, 1.05) * rr, y = p.y + R(.2, .88) * hh, x = p.x + cos(a) * q, z = p.z + sin(a) * q; if (kind === 'fire' || kind === 'meteor') { px.add(P.FLAME, x, y, z, R(-.2, .2), R(.5, 1.4), R(-.2, .2), R(.18, .4), R(.07, .17) * (.5 + k * .6), 1, -2, .85, .76, .68); if (j === 0) px.add(P.EMBER, x, y, z, R(-.8, .8), R(.6, 2), R(-.8, .8), R(.5, 1.3), R(.005, .01), 1, -.3, 9, 3.3, .6); } else if (kind === 'freeze') { px.add(P.EMBER, x, y, z, R(-.4, .4), R(-.3, .3), R(-.4, .4), R(.4, 1.1), R(.004, .009), 1, .4, 3, 5, 8); if (j === 0) px.add(P.SMOKE, x, y, z, 0, -.2, 0, R(.5, 1), R(.15, .3), 1, .1, 1.3, 1.5, 1.7); } else if (kind === 'lightning') px.add(P.SPARK, x, y, z, R(-2.4, 2.4), R(-1, 2.6), R(-2.4, 2.4), R(.08, .26), R(.003, .006), 2, 6, 6, 8, 14); } if (kind === 'lightning' && i % 3 === 0) px.add(P.GLOW, p.x, p.y + R(.35, .75) * hh, p.z, 0, 0, 0, .05, R(.35, .6) * k, 0, 0, .8, 1.1, 2.2); }); }
  function shieldHit(b, x, z, broke) { W.wardHit(b, x, z, broke); audio.play(broke ? 'shield_break' : 'shield_hit', { gain: broke ? M.shield_break : M.shield_hit, pos: b.pos, ref: 6 }); }

  // ---- everything in reach of an explosion: wizards run here, monsters, buildings, raised walls. Solid things in between protect you.
  const q0 = { x: 0, y: 0, z: 0 };
  function blast(kind, x, y, z, by, scale = 1) {
    const rad = REACH[kind] * scale, a = by && players.get(by), own = a ? a.own : false; q0.x = x; q0.y = y + .15; q0.z = z;
    for (const b of players.list) { if (!b.own || b.down || b.hidden) continue; const dx = b.pos.x - x, dz = b.pos.z - z, dy = clamp(y, b.pos.y, b.pos.y + b.h) - y, d = Math.max(0, Math.hypot(dx, dy, dz) - .3); if (d > rad) continue; if (d > 1 && !solid.clear(q0, 0, b.pos, 1.2) && !solid.clear(q0, .6, b.pos, .5)) continue;
      const near = 1 - d / rad, h = Math.max(.3, Math.hypot(dx, dz)), mate = a && !players.foes(a, b) && a !== b, k = near ** .7 * PUSH[kind] * scale * (mate ? .35 : 1) * (b.frozen > 0 ? .25 : 1); if (kind !== 'freeze' || (a && players.foes(a, b))) { const vx = dx / h * k, vz = dz / h * k, vy = k * (kind === 'meteor' ? .55 : .62); if (b === players.me) { if (!b.down) player.push(vx, vy, vz); } else { b.vel.x += vx; b.vel.z += vz; b.vel.y = Math.max(b.vel.y, 0) + vy; b.onGround = false; b.pos.y += .03; } }
      G.combat.hurt(b, HARM[kind](near) * scale, { kind, by, x, z, near }); }
    if (own) { G.crystals?.blast(kind, x, y, z, rad, n => HARM[kind](n) * scale, by); G.horde?.blast(kind, x, y, z, rad, n => HARM[kind](n) * scale, by); wreck(kind, x, y, z, rad, MIGHT[kind] * scale); }
    map?.spell(kind === 'meteor' ? 'fire' : kind, x, y, z, rad * .8);
  }
  // damage to things that stand still is worked out by whoever cast the spell and sent to everybody, so every ruin looks the same
  function wreck(kind, x, y, z, rad, power) { const d = []; map?.hit({ x, y, z, radius: rad * .9, power, kind }, (id, n) => { if (n >= 1 && d.length < 160) d.push(id, Math.round(n)); }); const w = []; walls.blast(x, y, z, rad * .8, power * (kind === 'meteor' ? .6 : 1), (id, n) => w.push(id, Math.round(n))); if (!d.length && !w.length) return; const m = { k: 'dmg', s: kind, p: [r2(x), r2(y), r2(z)], d, w }; broken(m); net.send(m); }
  function broken(m) { for (let i = 0; i + 1 < m.d.length; i += 2) map?.damage(m.d[i], m.d[i + 1], m.s, m.p[0], m.p[1], m.p[2]); for (let i = 0; i + 1 < m.w.length; i += 2) walls.hurt(m.w[i], m.w[i + 1]); }
  s.broken = broken; s.wreck = wreck;
  function explode(p, by = null, big = 1) {
    const gy = solid.floor(p.x, p.z, p.y + .5), y = Math.max(p.y, gy + .25), air = y - gy > 2.2, soil = Math.abs(gy - H(p.x, p.z)) < .6 && solid.water(p.x, p.z) < gy; if (big === 1) audio.play('boom', { gain: M.boom, pos: { x: p.x, y, z: p.z }, ref: 15, vary: .07, wet: .6 });
    px.add(P.GLOW, p.x, y + .6, p.z, 0, 0, 0, .22, 6.5, 0, 0, 5, 2, .5); px.add(P.GLOW, p.x, y + .4, p.z, 0, 0, 0, .07, 3.4, 0, 0, 22, 17, 10); if (!air) px.add(P.RING, p.x, gy + .35, p.z, 0, 0, 0, .55, 8.5, 0, 0, 1.3, .75, .36);
    for (let i = 0; i < 62; i++) { const a = R(0, 6.283), e = air ? R(-1, 1) : random() ** .7, v = R(4, 15) * (1 - e * .2), c = Math.sqrt(1 - e * e); px.add(P.FLAME, p.x + cos(a) * c * .3, y + e * .2, p.z + sin(a) * c * .3, cos(a) * c * v, e * v * .9 + 1, sin(a) * c * v, R(.45, 1.25), R(.55, 1.35), 4.4, -3.2, 1.05, .95, .85, R(0, .07)); }
    for (let i = 0; i < 26; i++) { const a = R(0, 6.283), v = R(1.5, 7), b = R(.25, .55); px.add(P.SMOKE, p.x, y + .3, p.z, cos(a) * v, R(1, 6), sin(a) * v, R(1.8, 4.2), R(.9, 1.9), 2.4, -.9, b * 1.5, b * 1.32, b * 1.18, R(.12, .5)); }
    for (let i = 0; i < 130; i++) { const a = R(0, 6.283), v = R(2, 17), e = R(.15, 1); px.add(P.EMBER, p.x, y + .2, p.z, cos(a) * v * (1 - e * .5), e * v * .9, sin(a) * v * (1 - e * .5), R(.7, 2.8), R(.008, .022), 1.5, 3.5, 11, R(2.6, 4.6), .7); }
    if (!air && soil) for (let i = 0; i < 46; i++) { const a = R(0, 6.283), v = R(2, 9), c = R(.03, .09); px.add(P.DIRT, p.x, gy + .1, p.z, cos(a) * v * .7, R(3, 10), sin(a) * v * .7, R(.7, 1.5), R(.02, .07), .5, 14, c * 1.2, c, c * .6); }
    world.impulse({ x: p.x, z: p.z, radius: 10, strength: air ? .6 : 1.5 }); if (big === 1) blast('fire', p.x, y, p.z, by); if (soil && y - gy < 3) leaves(p.x, gy, p.z, 90, 9, 9); boomAt.set(p.x, y + 1.1, p.z); boomLight = Math.max(boomLight, 1);
    if (!air && soil) { burn(p.x, p.z, 2.1); fireAt(p.x, gy, p.z); }
    const d = camera.position.distanceTo(p); after(d / 343, () => { player.shake(Math.min(.85, 9 / (d + 4))); player.kick(Math.min(.5, 4 / (d + 3))); shock = Math.max(shock, Math.min(1, 7 / (d + 4))); });
  }
  function fireAt(x, y, z, life = R(6, 8)) { fires.push({ x, z, y, t: 0, life, r: 1.5, spread: 0, acc: 0, snd: audio.loop('fire', { pos: { x, y: y + .4, z }, ref: 4, gain: 0 }) }); if (fires.length > 7) end(fires.shift()); }
  // ice: a burst of shards, a ring of frost over the field
  function shatter(p, by) {
    const gy = solid.floor(p.x, p.z, p.y + .5), y = Math.max(p.y, gy + .12); audio.play('frost_hit', { gain: M.frost_hit, pos: { x: p.x, y, z: p.z }, ref: 9, wet: .3, rate: 1.1 }); px.add(P.GLOW, p.x, y, p.z, 0, 0, 0, .2, 2.6, 0, 0, 1.2, 3, 6); px.add(P.RING, p.x, gy + .2, p.z, 0, 0, 0, .5, 3.6, 0, 0, .7, 1.3, 1.8);
    for (let i = 0; i < 44; i++) { const a = R(0, 6.283), v = R(2, 9), c = R(.5, 1); px.add(P.DIRT, p.x, y + .1, p.z, cos(a) * v * .7, R(1, 7), sin(a) * v * .7, R(.5, 1.1), R(.015, .06), .6, 13, c * .75, c * 1.05, c * 1.35); } for (let i = 0; i < 40; i++) { const a = R(0, 6.283), v = R(1, 7); px.add(P.EMBER, p.x, y + .2, p.z, cos(a) * v, R(.4, 5), sin(a) * v, R(.6, 1.8), R(.005, .012), 2, 1.5, 3, 5.5, 9); } for (let i = 0; i < 12; i++) { const a = R(0, 6.283), v = R(.6, 3.4); px.add(P.SMOKE, p.x, y + .1, p.z, cos(a) * v, R(.1, .8), sin(a) * v, R(1.2, 2.6), R(.6, 1.2), 2, .1, 1.5, 1.7, 1.9); }
    if (y - gy < 2.5) { world.frost?.({ x: p.x, z: p.z, radius: 3.4 }); world.impulse({ x: p.x, z: p.z, radius: 3.5, strength: .35 }); } iceLight = 1; iceAt.set(p.x, y + .6, p.z); blast('freeze', p.x, y, p.z, by);
  }
  // meteor: the ground glows, the sky darkens, and a second and a half later it is there
  function meteor(at, by) {
    const k = rocks.find(r => !r.on) || rocks[0]; k.at.copy(at); k.on = true; k.t = 0; k.by = by; k.acc = 0; const a = R(0, 6.283); k.from.set(at.x + cos(a) * 46, at.y + 82, at.z + sin(a) * 46); k.mesh.visible = true; k.mesh.material.uniforms.uI.value = 0; storm = 1; W.omen(at, FALL + .1, REACH.meteor * .62); audio.play('meteor_fall', { gain: M.meteor_fall, pos: at, ref: 26, vary: .03, wet: .4 });
  }
  function crash(k) {
    const p = k.at; k.on = false; k.mesh.visible = false; const soil = Math.abs(p.y - H(p.x, p.z)) < .6 && solid.water(p.x, p.z) < p.y; audio.play('meteor_hit', { gain: M.meteor_hit, pos: p, ref: 30, vary: .04, wet: .6 }); rp.set(p.x, p.y + .3, p.z); explode(rp, k.by, 2); px.add(P.GLOW, p.x, p.y + 1.5, p.z, 0, 0, 0, .35, 13, 0, 0, 7, 3, .8); px.add(P.RING, p.x, p.y + .5, p.z, 0, 0, 0, .8, 15, 0, 0, 1.6, .9, .4);
    for (let i = 0; i < 90; i++) { const a = R(0, 6.283), v = R(4, 20), e = R(.2, 1); px.add(P.FLAME, p.x + cos(a) * .8, p.y + .4, p.z + sin(a) * .8, cos(a) * v, e * v * .8 + 2, sin(a) * v, R(.6, 1.6), R(.9, 2.3), 3.6, -3, 1.05, .95, .85, R(0, .1)); } for (let i = 0; i < 40; i++) { const a = R(0, 6.283), v = R(2, 9), b = R(.22, .5); px.add(P.SMOKE, p.x, p.y + .5, p.z, cos(a) * v, R(2, 9), sin(a) * v, R(2.5, 5.5), R(1.6, 3.2), 1.9, -.8, b * 1.5, b * 1.32, b * 1.18, R(.1, .6)); } for (let i = 0; i < 90; i++) { const a = R(0, 6.283), v = R(4, 15), c = R(.03, .09); px.add(P.DIRT, p.x, p.y + .2, p.z, cos(a) * v * .7, R(5, 17), sin(a) * v * .7, R(1, 2.4), R(.04, .16), .4, 14, c * 1.2, c, c * .6); }
    world.impulse({ x: p.x, z: p.z, radius: 16, strength: 2.4 }); if (soil) { leaves(p.x, p.y, p.z, 160, 15, 15); burn(p.x, p.z, 3.4, 1, 1); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + R(-.2, .2), d = R(2.4, 4.6); burn(p.x + cos(a) * d, p.z + sin(a) * d, R(.9, 1.9), .95, 1); } for (let i = 0; i < 3; i++) { const a = R(0, 6.283), d = R(1.5, 3.8), x = p.x + cos(a) * d, z = p.z + sin(a) * d; after(R(0, .2), () => fireAt(x, H(x, z), z, R(7, 10))); } } else map?.splash(p.x, p.z, 3);
    boomLight = 1.35; boomAt.set(p.x, p.y + 2, p.z); blast('meteor', p.x, p.y + .4, p.z, k.by); const d = camera.position.distanceTo(p); after(d / 343, () => { player.shake(Math.min(1, 22 / (d + 8))); player.kick(Math.min(.9, 9 / (d + 6)), 2); shock = Math.max(shock, Math.min(1, 16 / (d + 8))); });
  }
  const end = f => f.snd.stop(.3), boomAt = new THREE.Vector3(), iceAt = new THREE.Vector3(); let boomLight = 0, iceLight = 0, last = strikes[0];
  const LEAD = .11;   // seconds the faint leader takes to feel its way down before the strike lands
  function strike(p, by = null) {
    const k = strikes.reduce((a, b) => b.t > a.t ? b : a); k.at.copy(p); k.by = by; k.t = -LEAD; k.jit = -1; k.arcs = 0; k.arcJit = 0; const a = R(0, 6.283), q = R(6, 26); k.sx = cos(a) * q; k.sz = sin(a) * q; storm = 1; after(LEAD, () => land(k));
  }
  function land(k) {
    last = k; const at = k.at; k.arcs = 1; const soil = Math.abs(at.y - H(at.x, at.z)) < .6 && solid.water(at.x, at.z) < at.y; blast('lightning', at.x, at.y + .2, at.z, k.by); if (soil) leaves(at.x, at.y, at.z, 80, 11, 10);
    audio.play('bolt', { gain: M.bolt, pos: at, ref: 24, vary: .06, wet: .45 });
    world.impulse({ x: at.x, z: at.z, radius: 13, strength: 2 }); if (soil) burn(at.x, at.z, 1.3);
    // the scorch branches outward the way real strikes scar a field
    if (soil) for (let b = 0; b < 7; b++) { let a = b / 7 * 6.283 + R(-.35, .35), x = at.x, z = at.z; const n = 5 + random() * 7 | 0; for (let i = 0; i < n; i++) { a += R(-.55, .55); x += cos(a) * .36; z += sin(a) * .36; burn(x, z, .5 * (1 - i / n * .5), .95); } }
    px.add(P.GLOW, at.x, at.y + .25, at.z, 0, 0, 0, .16, 2.6, 0, 0, 5, 5.6, 9);
    for (let i = 0; i < 110; i++) { const a = R(0, 6.283), v = R(2, 17), e = random() ** .6, h = random(); px.add(P.SPARK, at.x, at.y + .15, at.z, cos(a) * v * (1 - e * .6), e * v * .85, sin(a) * v * (1 - e * .6), R(.25, 1.15), R(.004, .011), 1.6, 13, 12, 6 + h * 5, 2 + h * 12); }   // molten orange to blue-white
    for (let i = 0; i < 50; i++) { const a = R(0, 6.283), v = R(2, 8), c = R(.03, .08); px.add(P.DIRT, at.x, at.y + .1, at.z, cos(a) * v * .6, R(4, 11), sin(a) * v * .6, R(.7, 1.5), R(.015, .05), .4, 14, c * 1.2, c, c * .6); }
    for (let i = 0; i < 18; i++) { const a = R(0, 6.283), v = R(.5, 5); px.add(P.SMOKE, at.x, at.y + .2, at.z, cos(a) * v, R(.4, 2.6), sin(a) * v, R(1.6, 4), R(.5, 1.2), 2.4, -.6, .6, .6, .66, R(0, .35)); }
    for (let i = 0; i < 30; i++) px.add(P.EMBER, at.x + R(-1.5, 1.5), at.y + R(.1, .5), at.z + R(-1.5, 1.5), R(-.6, .6), R(.6, 2.2), R(-.6, .6), R(1, 3), R(.005, .011), .6, -.2, 8, 3, .6, R(0, 1));
    const d = camera.position.distanceTo(at); player.shake(Math.min(.9, 13 / (d + 6))); player.kick(Math.min(.5, 6 / (d + 5)), 2); shock = Math.max(shock, Math.min(1, 10 / (d + 8)));
  }
  function update(dt, time, listening, mic) {
    T = time; px.update(time); for (let i = later.length; i--;) if (later[i].t <= T) { const f = later[i].f; later.splice(i, 1); f(); }
    for (let i = 0; i < 7 && marks.length; i++) world.burn(marks.shift());
    for (const b of balls) { if (!b.on) continue; b.t += dt; const ice = b.kind === 'freeze', a = players.get(b.by);
      if (ice) { // bends toward whoever is close to its path
        const q = b.goal && b.goal.hp > 0 && !b.goal.down ? b.goal : null; if (!q && a) { hv.copy(b.vel).normalize(); b.goal = pickAt(b.pos, hv, foeOf(a, 'freeze'), 17, .5); } else if (q) { to.set(q.pos.x - b.pos.x, q.pos.y + q.h * .55 - b.pos.y, q.pos.z - b.pos.z); const d = to.length(), sp = b.vel.length(); to.multiplyScalar(1 / Math.max(.01, d)); hv.copy(b.vel).multiplyScalar(1 / sp); const an = Math.acos(clamp(hv.dot(to), -1, 1)); if (an > 1.3) b.goal = null; else if (an > .001) { const k = Math.min(1, 1.9 * dt / an); hv.lerp(to, k).normalize(); b.vel.copy(hv).multiplyScalar(sp); } } } else b.vel.y -= 3.4 * dt;
      b.prev.copy(b.pos); b.pos.addScaledVector(b.vel, dt); const sp = b.vel.length(), stepL = sp * dt, hitD = stepL > 1e-4 ? solid.ray(b.prev.x, b.prev.y, b.prev.z, b.vel.x / sp, b.vel.y / sp, b.vel.z / sp, stepL + .22, false) : -1; const g = Math.max(H(b.pos.x, b.pos.z), solid.water(b.pos.x, b.pos.z)); b.mesh.position.copy(b.pos); const u = b.mesh.material.uniforms; u.uT.value = time; u.uV.value.copy(b.vel); u.uS.value = Math.min(1, .35 + b.t * 7) * (ice ? .36 : .62); b.snd?.move(b.pos);
      if (ice) for (b.acc += dt * 120; b.acc > 1; b.acc--) { const k = random() * dt, x = b.pos.x - b.vel.x * k, y = b.pos.y - b.vel.y * k, z = b.pos.z - b.vel.z * k; px.add(P.EMBER, x + R(-.1, .1), y + R(-.1, .1), z + R(-.1, .1), b.vel.x * .1 + R(-.8, .8), R(-.6, .6), b.vel.z * .1 + R(-.8, .8), R(.4, 1.1), R(.004, .011), 1.5, .6, 2.5, 5, 9); if (random() < .35) px.add(P.SMOKE, x, y, z, b.vel.x * .05, 0, b.vel.z * .05, R(.5, 1.1), R(.16, .34), 2, .05, 1.1, 1.35, 1.6); }
      else for (b.acc += dt * 150; b.acc > 1; b.acc--) { const k = random() * dt; px.add(P.FLAME, b.pos.x - b.vel.x * k + R(-.1, .1), b.pos.y - b.vel.y * k + R(-.1, .1), b.pos.z - b.vel.z * k + R(-.1, .1), b.vel.x * .22 + R(-.9, .9), b.vel.y * .22 + R(-.5, 1), b.vel.z * .22 + R(-.9, .9), R(.16, .42), R(.16, .36), 3, -3, .9, .85, .8); if (random() < .4) px.add(P.EMBER, b.pos.x, b.pos.y, b.pos.z, b.vel.x * .3 + R(-2, 2), R(-1, 2), b.vel.z * .3 + R(-2, 2), R(.4, 1.3), R(.006, .013), 2, 3, 10, 3.6, .6); if (random() < .12) px.add(P.SMOKE, b.pos.x, b.pos.y, b.pos.z, b.vel.x * .1, .3, b.vel.z * .1, R(.7, 1.5), R(.2, .4), 2, -.6, .4, .35, .3); }
      if (b.pos.y - g < 2.6) { const h = b.pos.y - g, near = 1 - h / 2.6; if (world.wake) world.wake({ x: b.pos.x, z: b.pos.z, height: h, dx: b.vel.x, dz: b.vel.z, radius: 2.4, strength: 1 });
        const moved = Math.hypot(b.pos.x - b.mark.x, b.pos.z - b.mark.z); if (moved > .5) { b.mark.copy(b.pos); leaves(b.pos.x, g + .25, b.pos.z, Math.ceil(near * (ice ? 2 : 4)), 3.2, 3, b.vel.x * .2, b.vel.z * .2); if (h < .95) { if (ice) world.frost?.({ x: b.pos.x, z: b.pos.z, radius: .8 }); else burn(b.pos.x + R(-.1, .1), b.pos.z + R(-.1, .1), R(.24, .5) * (1.25 - h * .6), .9, .9); } } }   // rips loose blades into the slipstream, and scorches or frosts a line if it skims low
      { const f = .85 + .15 * sin(time * 47) * sin(time * 31); if (ice) lit(b.pos.x, b.pos.y, b.pos.z, 9, 2.2 * f, 5 * f, 10 * f); else lit(b.pos.x, b.pos.y, b.pos.z, 13, 15 * f, 5.4 * f, 1.3 * f); }
      if (hitD >= 0) { b.pos.copy(b.prev).addScaledVector(b.vel, Math.max(0, hitD - .18) / sp); finish(b); continue; } if (b.pos.y < g + (ice ? .2 : .32) || b.t > 3.4) { finish(b); continue; }
      let done = false; for (const q of players.list) { if (!q.own || q.down || q.hidden || !a || !players.foes(a, q)) continue; const rr = q.shield > 0 ? 1.15 : .72; if (touch(b, q.pos, rr, q.h)) { say(q, { k: 'hit', i: b.id, p: arr(b.pos) }); finish(b); done = true; break; } }
      if (!done && a && a.own && G.horde) for (const q of G.horde.list) { if (q.hp > 0 && touch(b, q.pos, q.r + .3, q.h)) { net.send({ k: 'hit', i: b.id, p: arr(b.pos) }); finish(b); break; } } }
    for (const k of rocks) { if (!k.on) continue; k.t += dt; const u = Math.min(1, k.t / FALL), q = u * (.55 + .45 * u); k.pos.lerpVectors(k.from, k.at, q); k.mesh.position.copy(k.pos); hv.subVectors(k.at, k.from).multiplyScalar(1 / FALL); const m = k.mesh.material.uniforms; m.uT.value = time * .6; m.uV.value.copy(hv); m.uS.value = 2.5; lit(k.pos.x, k.pos.y, k.pos.z, 60, 26, 10, 2.6);
      for (k.acc += dt * 170; k.acc > 1; k.acc--) { const e = random() * dt; px.add(P.FLAME, k.pos.x - hv.x * e + R(-.7, .7), k.pos.y - hv.y * e + R(-.7, .7), k.pos.z - hv.z * e + R(-.7, .7), hv.x * .1 + R(-2, 2), hv.y * .1 + R(-1, 2), hv.z * .1 + R(-2, 2), R(.3, .8), R(.7, 1.6), 2, -3, 1, .9, .82); if (random() < .35) px.add(P.SMOKE, k.pos.x, k.pos.y, k.pos.z, R(-1, 1), 1, R(-1, 1), R(1.5, 3.2), R(1, 2.2), 1, -.6, .42, .36, .3); } if (k.t >= FALL) crash(k); }
    for (let i = fires.length; i--;) { const f = fires[i]; f.t += dt; const k = Math.min(1, f.t * 2) * Math.max(0, 1 - Math.max(0, f.t - f.life * .45) / (f.life * .55)); f.snd.set(k * (audio.MIX?.fire ?? .6)); f.r = 1.4 + Math.min(f.t, 3.5) * .42;
      f.spread += dt; if (f.spread > .22 && f.t < 4) { f.spread = 0; const a = R(0, 6.283); burn(f.x + cos(a) * f.r * .92, f.z + sin(a) * f.r * .92, R(.35, .75), .8); }
      for (f.acc += dt * 85 * k; f.acc > 1; f.acc--) { const a = R(0, 6.283), q = f.t < 1 ? Math.sqrt(random()) * f.r : f.r * R(.72, 1.02), x = f.x + cos(a) * q, z = f.z + sin(a) * q, y = H(x, z); px.add(P.FLAME, x, y + R(.02, .2), z, R(-.15, .15), R(.5, 1.5), R(-.15, .15), R(.35, .85), R(.18, .46) * (.6 + k * .6), 1, -1.9, .8, .72, .66); if (random() < .28) px.add(P.EMBER, x, y + .3, z, R(-.4, .4), R(.8, 2.6), R(-.4, .4), R(.8, 2.4), R(.005, .011), .5, -.4, 9, 3.3, .6); if (random() < .2) px.add(P.SMOKE, x, y + .6, z, 0, R(.6, 1.3), 0, R(1.8, 3.6), R(.35, .8), .5, -.25, .5, .44, .4); }
      { const v = k * (.75 + .25 * sin(time * 19 + i) * sin(time * 13.3 + 1)); lit(f.x, f.y + .8, f.z, 9, 5.5 * v, 2 * v, .45 * v); }
      if (f.t > f.life) { end(f); fires.splice(i, 1); } }
    if (boomLight > 0) { boomLight = Math.max(0, boomLight - dt * 1.7); const v = boomLight ** 2.2 * 36; lit(boomAt.x, boomAt.y, boomAt.z, 26, v, v * .4, v * .1); } if (iceLight > 0) { iceLight = Math.max(0, iceLight - dt * 2); const v = iceLight ** 2 * 12; lit(iceAt.x, iceAt.y, iceAt.z, 12, v * .3, v * .7, v * 1.3); }
    // lightning: three return strokes in under half a second, each along a slightly different path
    let I = 0; for (const k of strikes) { k.t += dt; const a = k.at; let v = 0; const U = k.sky.u;
      if (k.t < .9) { const st = k.t < .1 ? 0 : k.t < .22 ? 1 : 2, t0 = [0, .1, .22][st];
        if (k.jit < 0) { k.jit = 0; k.sky.clear(); k.sky.path(a.x + k.sx, a.y + 95, a.z + k.sz, a.x, a.y, a.z, 8, .078, .085, 1, 11); k.sky.commit(); }   // one channel, reused by every stroke, as in nature
        if (k.t < 0) { U.uHead.value = Math.max(.02, 1 + k.t / LEAD); U.uI.value = .16; U.uHeat.value = .75; U.uW.value = .7; v = .03; }
        else { U.uHead.value = 1; v = Math.exp(-(k.t - t0) * [15, 15, 6.5][st]) * [1, .7, .95][st]; U.uHeat.value = Math.min(1, v * 2.2); U.uI.value = Math.max(v * 1.7, .3 * Math.exp(-k.t * 4.5)); U.uW.value = .75 + v * .6; } } else k.sky.mesh.visible = false;
      if (k.arcs > 0) { k.arcs = Math.max(0, k.arcs - dt * .85); k.arcJit -= dt; if (k.arcJit <= 0) { k.arcJit = R(.03, .07); k.ground.clear(); const n = Math.ceil(k.arcs * 9), gy = a.y - H(a.x, a.z); for (let i = 0; i < n; i++) { const q = R(0, 6.283), r0 = R(0, 1.2), r1 = r0 + R(.5, 2.6), q1 = q + R(-.8, .8), x0 = a.x + cos(q) * r0, z0 = a.z + sin(q) * r0, x1 = a.x + cos(q1) * r1, z1 = a.z + sin(q1) * r1; k.ground.path(x0, H(x0, z0) + gy + R(.05, .5), z0, x1, H(x1, z1) + gy + R(.05, .6), z1, 4, .2, .006, k.arcs * .8, 1); } k.ground.commit(); } } else k.ground.mesh.visible = false;
      I = Math.max(I, v * Math.min(1, 60 / (camera.position.distanceTo(a) + 20))); if (v > .02 || k.arcs > 0) { const q = Math.max(0, v) * 20 + k.arcs * k.arcs * 2 * (random() < .7 ? 1 : .2); lit(a.x, a.y + 2.6, a.z, 11 + 9 * v, q * .56, q * .64, q); } }
    world.flash = I * .42;
    // the light goes out of the sky just before the strike, and seeps back afterwards
    storm = Math.max(0, storm - dt * .62); gloom += ((storm > 0 ? Math.min(1, storm * 1.5) : 0) - gloom) * (1 - Math.exp(-(storm > .9 ? 16 : 5) * dt)); s.gloom = gloom; s.flash = I;
    // in the hand
    // (these particles live in the palm's own space, so they travel with the hand)
    view.palm.getWorldPosition(palmV); hx.origin.copy(palmV); hx.update(time); const pv = palmV; let r = 0, gC = 0, bC = 0;
    if (listening) { accH += dt * (26 + mic * 90); for (; accH > 1; accH--) { const a = R(0, 6.283), e = R(-1, 1), q = R(.1, .24), c = Math.sqrt(1 - e * e), x = cos(a) * c * q, y = e * q, z = sin(a) * c * q, w = random() < .5; hx.add(P.MOTE, x, y, z, -x, -y, -z, R(.45, 1), R(.0011, .0024), 0, 0, w ? 7 : 3, w ? 4.4 : 4.4, w ? 1.7 : 8); } const m = .25 + mic * .9; r += .5 * m; gC += .42 * m; bC += .42 * m; }
    palmBall.material.uniforms.uI.value = palmIce; palmBall.visible = palmFire > 0; if (palmFire > 0) { palmFire = Math.min(2, palmFire + dt * 6); palmBall.position.set(pv.x, pv.y + .01, pv.z - .05); const u = palmBall.material.uniforms; u.uT.value = time * 1.3; u.uS.value = .03 + (palmFire - 1) * .075; u.uV.value.set(0, .1, 0); for (acc += dt * 110; acc > 1; acc--) { if (palmIce) hx.add(P.EMBER, R(-.03, .03), R(-.02, .03), R(-.08, -.03), R(-.12, .12), R(-.05, .25), R(-.25, .05), R(.15, .4), R(.0012, .003), 2, 0, 2.5, 5, 9); else hx.add(P.FLAME, R(-.025, .025), R(-.02, .03), R(-.075, -.035), R(-.07, .07), R(.12, .45), R(-.3, -.05), R(.1, .24), R(.018, .038), 2, -.8, .8, .75, .7); } if (palmIce) { r += .7; gC += 1.8; bC += 3.4; } else { r += 3.4; gC += 1.25; bC += .3; } }
    if (palmGlow) { palmGlow.t -= dt * 1.6; const c = palmGlow.c, k = Math.max(0, palmGlow.t); r += c[0] * k * .8; gC += c[1] * k * .8; bC += c[2] * k * .8; if (random() < dt * 90 * k) { const a = R(0, 6.283); hx.add(P.MOTE, cos(a) * .09, R(-.03, .06), sin(a) * .09 - .03, -cos(a) * .08, R(.02, .12), -sin(a) * .08, R(.3, .8), R(.0015, .0032), 0, 0, c[0] * 8, c[1] * 8, c[2] * 8); } if (k <= 0) palmGlow = null; }
    if (palmVolt > 0) { palmVolt = Math.max(0, palmVolt - dt * 1.7); flickT -= dt; if (flickT <= 0) { flickT = R(.025, .05); palmB.clear(); for (let i = 0; i < 6; i++) { const a = R(0, 6.283), q = R(.03, .1), b = R(0, 6.283); palmB.path(pv.x + R(-.02, .02), pv.y + R(-.02, .02), pv.z + R(-.02, .02), pv.x + cos(a) * q, pv.y + sin(b) * q, pv.z + sin(a) * q * .7, 4, .22, .0003, palmVolt * .8, 1); } palmB.commit(); palmFl = random() < .75 ? 1 : .3; } const q = palmVolt * palmFl * 3; r += q * .5; gC += q * .7; bC += q * 1.15; } else palmB.mesh.visible = false;
    r += I * .7; gC += I * .85; bC += I * 1.3; view.light.pos.copy(pv); view.light.color.setRGB(r, gC, bC);
    W.update(dt, time); shine();
    shock = Math.max(0, shock - dt * 2.4); s.shock = shock * .22;
  }
  function touch(b, p, r, h) { // did the flying thing pass through a standing body since the last frame
    const ax = b.prev.x - p.x, az = b.prev.z - p.z, bx = b.pos.x - b.prev.x, bz = b.pos.z - b.prev.z, l = bx * bx + bz * bz, t = l > 1e-8 ? clamp(-(ax * bx + az * bz) / l, 0, 1) : 0, y = b.prev.y + (b.pos.y - b.prev.y) * t; if (Math.hypot(ax + bx * t, az + bz * t) > r || y < p.y - .15 || y > p.y + h + .25) return false; b.pos.lerpVectors(b.prev, b.pos, t); return true; }
  s.clear = () => { for (const b of balls) if (b.on) { b.on = false; b.mesh.visible = false; b.snd?.stop(.05); } for (const k of rocks) { k.on = false; k.mesh.visible = false; } while (fires.length) end(fires.pop()); later.length = 0; walls.clear(); W.clear(); };
  let palmFl = 1; return s;
}
