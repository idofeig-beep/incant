// The other wizards in the lobby: smooth movement, name above the head, voice from where they stand.
import * as THREE from 'three';
const DELAY = 110, lerp = (a, b, t) => a + (b - a) * t, turn = (a, b, t) => { let d = (b - a) % 6.28318; if (d > Math.PI) d -= 6.28318; if (d < -Math.PI) d += 6.28318; return a + d * t; };
export function nameplate(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.font = '64px Fell, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#000c'; g.shadowBlur = 10; g.fillStyle = '#fff'; g.fillText(text, 256, 50, 490); g.fillText(text, 256, 50, 490); g.shadowBlur = 0; g.lineWidth = 9; g.strokeStyle = '#0c0703'; g.lineJoin = 'round'; g.strokeText(text, 256, 50, 490); g.fillText(text, 256, 50, 490);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.scale.set(1.5, .28, 1); s.renderOrder = 28; return s;
}
export function createPlayers({ world, avatars, audio, net, camera }) {
  const all = new Map(), h = new THREE.Vector3(), s = { all, add, remove, update, rename };
  function add(p) { if (all.has(p.id)) return all.get(p.id); const av = avatars.make(avatars.defaultLook(p.id)); av.group.visible = false; world.scene.add(av.group); const o = { p, av, tag: null, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, flags: 1, talk: 0, voice: null, st: { speed: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, onGround: true, listening: 0, talk: 0 }, tokens: 8 }; all.set(p.id, o); rename(p); if (p.stream) o.voice = audio.voice(p.stream); return o; }
  function rename(p) { const o = all.get(p.id); if (!o) return; if (o.tag) { world.scene.remove(o.tag); o.tag.material.map.dispose(); o.tag.material.dispose(); } o.tag = nameplate(p.name); o.tag.visible = false; world.scene.add(o.tag); if (p.look) o.av.setLook(safeLook(p.look, avatars)); }
  function remove(p) { const o = all.get(p.id); if (!o) return; all.delete(p.id); world.scene.remove(o.av.group, o.tag); o.av.dispose(); o.tag.material.map.dispose(); o.tag.material.dispose(); o.voice?.stop(); }
  function update(dt) {
    const now = performance.now() - DELAY; let w = 0;
    for (const o of all.values()) {
      const b = o.p.buf; o.tokens = Math.min(8, o.tokens + dt * 5); if (!b.length) continue; let i = b.length - 1; while (i > 0 && b[i].t > now) i--; const a = b[i], c = b[i + 1];
      if (c && a.t <= now) { const k = Math.min(1, (now - a.t) / Math.max(1, c.t - a.t)); h.set(lerp(a.x, c.x, k), lerp(a.y, c.y, k), lerp(a.z, c.z, k)); o.yaw = turn(a.yaw, c.yaw, k); o.pitch = lerp(a.pitch, c.pitch, k); o.vel.set(lerp(a.vx, c.vx, k), lerp(a.vy, c.vy, k), lerp(a.vz, c.vz, k)); } else { const e = Math.min(.2, Math.max(0, now - a.t) / 1000); h.set(a.x + a.vx * e, a.y, a.z + a.vz * e); o.yaw = a.yaw; o.pitch = a.pitch; o.vel.set(a.vx, a.vy, a.vz); }
      o.flags = a.flags; const first = !o.av.group.visible; if (first || o.pos.distanceToSquared(h) > 64) o.pos.copy(h); else o.pos.lerp(h, 1 - Math.exp(-30 * dt)); if (o.flags & 1) o.pos.y = lerp(o.pos.y, world.height(o.pos.x, o.pos.z), 1 - Math.exp(-20 * dt));
      const t = o.st, sn = Math.sin(o.yaw), cs = Math.cos(o.yaw); t.speed = Math.hypot(o.vel.x, o.vel.z); t.vx = o.vel.x * cs - o.vel.z * sn; t.vz = -o.vel.x * sn - o.vel.z * cs; t.yaw = o.yaw; t.pitch = o.pitch; t.onGround = !!(o.flags & 1); t.listening = o.flags & 2 ? 1 : 0;
      o.av.group.visible = true; o.av.group.position.copy(o.pos); o.av.head(h); o.voice?.update(h, o.p.muted); o.talk = o.voice ? o.voice.level : a.talk; t.talk = o.p.muted ? 0 : o.talk; o.av.update(dt, t);
      const D = camera.position.distanceTo(h); o.tag.visible = D > 1 && D < 70; if (o.tag.visible) { o.tag.position.set(o.pos.x, Math.max(h.y, o.pos.y + 1.6) + .55 + D * .006, o.pos.z); const k = 1 + D * .055; o.tag.scale.set(1.9 * k, .356 * k, 1); const q = t.talk; o.tag.material.color.setRGB(7 + q * 9, 6.8 + q * 3, 6.4); o.tag.material.opacity = Math.min(1, (70 - D) / 15) * (.9 + q * .1); }
      if (w < world.walkers.length) { const k = world.walkers[w++]; k.on = true; k.ground = t.onGround; k.pos.copy(o.pos); k.vel.copy(o.vel); }
    }
    for (; w < world.walkers.length; w++) world.walkers[w].on = false;
  }
  return s;
}
export function safeLook(l, A) { const O = A.OPTIONS, d = A.defaultLook('x'), o = {}; for (const k in O) { if (!Array.isArray(O[k])) continue; const hex = typeof O[k][0] === 'string' && O[k][0][0] === '#'; o[k] = hex ? (/^#[0-9a-f]{6}$/i.test(l?.[k]) ? l[k] : d[k]) : Number.isInteger(l?.[k]) && l[k] >= 0 && l[k] < O[k].length ? l[k] : d[k]; } return o; }
