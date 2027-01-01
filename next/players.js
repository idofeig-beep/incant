// Every wizard in the world: you, the others in the lobby, magic copies and bots. One list, one kind of object, so spells never care who is who.
// A body is either run here (own: true; you, your copy, bots you host) or follows what its owner sends.
import * as THREE from 'three';
const DELAY = 110, lerp = (a, b, t) => a + (b - a) * t, turn = (a, b, t) => { let d = (b - a) % 6.28318; if (d > Math.PI) d -= 6.28318; if (d < -Math.PI) d += 6.28318; return a + d * t; };
export const F = { GROUND: 1, LISTEN: 2, FROZEN: 4, MUTE: 8, CLOAK: 16, SHIELD: 32, FLY: 64, DOWN: 128, CHANNEL: 256, COPY: 512, SHOWN: 1024 };
export const TEAM = ['#fff', '#8fd0ff', '#ffb08a'];
export function nameplate(text, color = '#fff') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.font = '64px Fell, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#000'; g.shadowBlur = 8; g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#1a100ae0'; g.strokeText(text, 256, 50, 490); g.fillStyle = color; g.fillText(text, 256, 50, 490); g.shadowBlur = 0; g.fillText(text, 256, 50, 490);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.scale.set(1.5, .28, 1); s.renderOrder = 28; return s;
}
// the word over a team when a match is over
export function banner(text, color) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); g.font = '150px Fell, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#1a0c04'; g.shadowBlur = 26; g.fillStyle = color; for (let i = 0; i < 3; i++) g.fillText(text, 512, 118, 980); g.shadowBlur = 0; g.fillText(text, 512, 118, 980); const w = g.measureText(text).width / 2; g.strokeStyle = color; g.lineWidth = 3; g.globalAlpha = .7; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(512 + d * 26, 222); g.lineTo(512 + d * Math.max(110, w * .8), 222); g.stroke(); } g.save(); g.translate(512, 222); g.rotate(Math.PI / 4); g.fillStyle = color; g.fillRect(-8, -8, 16, 16); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false })); s.scale.set(3.9, .975, 1); s.renderOrder = 31; return s;
}
// small bar above the head, drawn only when the number changes
function healthbar() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 16; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.renderOrder = 29; s.visible = false;
  s.userData.draw = k => { g.clearRect(0, 0, 128, 16); g.fillStyle = '#150b06d0'; g.beginPath(); g.roundRect(0, 2, 128, 12, 6); g.fill(); g.fillStyle = k > .5 ? '#9fd05a' : k > .25 ? '#f0b03c' : '#e5482e'; g.beginPath(); g.roundRect(2, 4, Math.max(8, 124 * k), 8, 4); g.fill(); t.needsUpdate = true; }; return s;
}
const wipe = s => { s.material.map.dispose(); s.material.dispose(); };
export function createPlayers({ world, avatars, audio, net, camera }) {
  const all = new Map(), h = new THREE.Vector3(), spare = [], s = { all, me: null, add, remove, rename, update, body, get: id => all.get(id), foes, list: [], solid: null, map: null, stage: null, still: { speed: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, onGround: true, listening: 0, talk: 0, flying: 0, channel: 0 } }; let tick = 0;
  // ---- a body
  function body(id, o = {}) {
    const b = { id, owner: id.split(':')[0], own: false, kind: 'wizard', name: 'Wizard', team: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, h: 1.78, hp: 100, max: 100, flags: 1, talk: 0, down: false, soul: null, downT: 0, frozen: 0, muted: 0, cloaked: 0, shown: 0, shield: 0, shieldT: 0, fly: 0, slow: 0, link: null, channel: 0, calm: 99, copy: false, bot: false,
      av: null, tag: null, bar: null, drawn: -1, seen: 1, st: { speed: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, onGround: true, listening: 0, talk: 0, flying: 0, channel: 0 }, fx: { cloak: 0, frozen: 0, hurt: 0, ghost: 0 }, buf: null, tokens: 8, ...o };
    all.set(id, b); s.list = [...all.values()]; return b;
  }
  const chest = b => b.pos.y + b.h * .6;
  // enemies of `b`, and friends of `b`
  const root = b => b.copy ? b.of : b.id;
  function foes(b, c) { return c !== b && !(b.team && b.team === c.team) && root(b) !== root(c); }
  function add(id, o = {}) { let b = all.get(id); if (!b) b = body(id, o); else Object.assign(b, o); if (!b.av && b !== s.me) { b.av = spare.pop() || avatars.make(b.look || avatars.defaultLook(id)); if (b.look) b.av.setLook(b.look); b.av.group.visible = false; if (!b.av.group.parent) world.scene.add(b.av.group); b.bar = healthbar(); world.scene.add(b.bar); rename(b); } return b; }
  function rename(b) { if (b === s.me) return; if (b.tag) { world.scene.remove(b.tag); wipe(b.tag); } b.tag = nameplate(b.name, TEAM[b.team] || '#fff'); b.tag.visible = false; world.scene.add(b.tag); b.tagKey = b.name + b.team; if (b.look && b.av) b.av.setLook(b.look); }
  function remove(id) { const b = all.get(id); if (!b) return; all.delete(id); s.list = [...all.values()]; b.voice?.stop(); if (b.av) { b.av.group.visible = false; if (b.copy || b.bot) { if (b.av.fx) Object.assign(b.av.fx, { cloak: 0, frozen: 0, hurt: 0, ghost: 0 }); b.av.emote?.('none'); spare.push(b.av); } else { world.scene.remove(b.av.group); b.av.dispose(); } b.av = null; } for (const k of ['tag', 'bar']) if (b[k]) { world.scene.remove(b[k]); wipe(b[k]); b[k] = null; } s.onGone?.(b); }
  s.warm = look => { while (spare.length < 2) { const a = avatars.make(look); a.group.visible = false; world.scene.add(a.group); spare.push(a); } };   // ready before the first copy is cast
  s.chest = chest; s.top = b => b.av?.top && b.av.group.visible ? b.av.top() : b.pos.y + 2.3;
  function update(dt, live) {
    const now = performance.now() - DELAY; let w = 0; tick++;
    for (const b of s.list) {
      if (b.hurtT > 0) b.hurtT -= dt; if (b === s.me) continue;
      const at = s.stage?.get(b.id); if (at) { // standing in the line after a match
        const st = s.still; b.av.group.visible = true; if (b.av.fx) Object.assign(b.av.fx, { cloak: 0, frozen: 0, hurt: 0, ghost: 0 }); Object.assign(b.fx, { cloak: 0, frozen: 0, hurt: 0, ghost: 0 }); b.av.emote?.(at.mood); b.av.group.position.set(at.x, at.y, at.z); st.yaw = at.yaw; st.talk = b.voice ? b.voice.level : 0; b.av.head(h); b.av.update(dt, st); b.voice?.update(h, b.off, b.vol ?? 1, b); b.bar.visible = false; const top = b.av.top?.() ?? at.y + 2.3; b.tag.visible = true; b.tag.material.opacity = 1; b.tag.scale.set(1.75, .33, 1); b.tag.position.set(at.x, top + .16, at.z); if (!b.own && b.buf?.length) { const q = b.buf[b.buf.length - 1]; b.pos.set(q.x, q.y, q.z); } continue; }
      if (!b.own) {
        b.tokens = Math.min(12, b.tokens + dt * 8); const q = b.buf; if (!q || !q.length) { b.av.group.visible = false; continue; } let i = q.length - 1; while (i > 0 && q[i].t > now) i--; const a = q[i], c = q[i + 1];
        if (c && a.t <= now) { const k = Math.min(1, (now - a.t) / Math.max(1, c.t - a.t)); h.set(lerp(a.x, c.x, k), lerp(a.y, c.y, k), lerp(a.z, c.z, k)); b.yaw = turn(a.yaw, c.yaw, k); b.pitch = lerp(a.pitch, c.pitch, k); b.vel.set(lerp(a.vx, c.vx, k), lerp(a.vy, c.vy, k), lerp(a.vz, c.vz, k)); } else { const e = Math.min(.2, Math.max(0, now - a.t) / 1000); h.set(a.x + a.vx * e, a.y + a.vy * e, a.z + a.vz * e); b.yaw = turn(b.yaw, a.yaw, 1 - Math.exp(-14 * dt)); b.pitch = a.pitch; b.vel.set(a.vx, a.vy, a.vz); }
        b.hp = a.hp; b.flags = a.flags; b.shield = a.shield; const f = a.flags, was = b.down; b.frozen = f & F.FROZEN ? Math.max(b.frozen, .15) : 0; b.muted = f & F.MUTE ? Math.max(b.muted, .15) : 0; b.cloaked = f & F.CLOAK ? Math.max(b.cloaked, .15) : 0; b.shown = f & F.SHOWN ? .2 : 0; b.fly = f & F.FLY ? Math.max(b.fly, .15) : 0; b.channel = f & F.CHANNEL ? 1 : 0; b.down = !!(f & F.DOWN); if (b.down !== was) s.onDown?.(b, b.down);
        const first = !b.av.group.visible && !b.down; if (first || b.pos.distanceToSquared(h) > 64) b.pos.copy(h); else b.pos.lerp(h, 1 - Math.exp(-30 * dt)); b.talk = b.voice ? b.voice.level : a.talk;
      } else b.flags = (b.onGround ? F.GROUND : 0) | (b.frozen > 0 ? F.FROZEN : 0) | (b.channel ? F.CHANNEL : 0);
      const t = b.st, sn = Math.sin(b.yaw), cs = Math.cos(b.yaw), ice = b.frozen > 0; t.speed = ice ? 0 : Math.hypot(b.vel.x, b.vel.z); t.vx = ice ? 0 : b.vel.x * cs - b.vel.z * sn; t.vz = ice ? 0 : -b.vel.x * sn - b.vel.z * cs; t.yaw = b.yaw; t.pitch = b.pitch; t.onGround = !!(b.flags & F.GROUND); t.listening = b.flags & F.LISTEN ? 1 : 0; t.flying = b.fly > 0 ? 1 : 0; t.channel = b.channel; t.talk = b.talk;
      const fx = b.fx, hide = b.cloaked > 0 && !(b.shown > 0) ? 1 : 0, mate = b.team && b.team === s.me?.team; fx.cloak += ((hide ? (mate ? .72 : 1) : 0) - fx.cloak) * (1 - Math.exp(-7 * dt)); fx.frozen += ((ice ? 1 : 0) - fx.frozen) * (1 - Math.exp(-(ice ? 14 : 7) * dt)); fx.hurt = Math.max(0, fx.hurt - dt * 4); fx.ghost += ((b.copy ? .28 : 0) - fx.ghost) * (1 - Math.exp(-8 * dt)); if (b.av.fx) Object.assign(b.av.fx, fx);
      const vis = !b.down && !b.hidden; b.av.group.visible = vis; b.av.group.position.copy(b.pos); if (vis) { b.av.head(h); b.av.update(dt, t); } else h.set(b.pos.x, b.pos.y + 1.6, b.pos.z);
      if (b.voice) { const src = b.down && b.soul ? b.soul : h; b.voice.update(src === h ? h : { x: src.x, y: src.y + 1.2, z: src.z }, b.off, b.vol ?? 1, b); }
      // name and health: hidden when the wizard is, and for enemies behind walls
      if ((tick + w) % 12 === 0) b.seen = mate || !s.solid ? 1 : s.solid.clear(camera.position, 0, b.pos, 1.5) ? 1 : 0; const D = camera.position.distanceTo(h); b.tag.visible = live && vis && D > 1 && D < 70 && fx.cloak < .5 && !!b.seen && !b.copy; b.bar.visible = live && vis && D < 70 && fx.cloak < .5 && !!b.seen && b.hp < b.max && b.hp > 0; if (b.hp !== b.drawn) { b.drawn = b.hp; b.bar.userData.draw(Math.max(0, b.hp) / b.max); }
      if (b.bar.visible || b.tag.visible) { const top = s.top(b), k = 1 + D * .045; b.bar.scale.set(.66 * k, .1 * k, 1); b.bar.position.set(b.pos.x, top + .08 + D * .002, b.pos.z); const a = Math.min(1, (70 - D) / 20); b.tag.material.opacity = a; const q = 1 + D * .055; b.tag.scale.set(1.5 * q, .28 * q, 1); b.tag.position.set(b.pos.x, top + .3 + D * .012, b.pos.z); }
      if (!b.down && w < world.walkers.length) { const k = world.walkers[w++]; k.on = true; k.ground = t.onGround; k.pos.copy(b.pos); k.vel.copy(b.vel); }
    }
    for (; w < world.walkers.length; w++) world.walkers[w].on = false;
  }
  return s;
}
export function safeLook(l, A) { const O = A.OPTIONS, d = A.defaultLook('x'), o = {}; for (const k in O) { if (!Array.isArray(O[k])) continue; const hex = typeof O[k][0] === 'string' && O[k][0][0] === '#'; o[k] = hex ? (/^#[0-9a-f]{6}$/i.test(l?.[k]) ? l[k] : d[k]) : Number.isInteger(l?.[k]) && l[k] >= 0 && l[k] < O[k].length ? l[k] : d[k]; } return o; }
