// Playtest: wizards who stand still and cast the same spell at the same place every four seconds, and two who only stand there.
import * as THREE from 'three';
import { SPELL } from './spell-list.js';
import { createWondersRing } from './testring.js';
const EVERY = 4, CAST = [   // side and distance from where you start (metres); a ring is where that bot always aims
  { name: 'Left bot', kind: 'fire', at: [-5, 20], ring: [-5, 6], color: [3.2, 1.05, .22], t: 2 }, { name: 'Right bot', kind: 'lightning', at: [5, 20], ring: [5, 6], color: [1.1, 1.8, 5.2], t: 4 }, { name: 'Target', at: [1.3, 11] }, { name: 'Far target', at: [-1.6, 32] }];
export function createTest(G) {
  const { world, players, spells, combat, bodies, solid } = G, H = world.height, s = { on: false, start, stop, update, casters: () => list.filter(b => b.c.kind).map(b => ({ name: b.c.name, kind: b.kind, set: k => { b.kind = k; b.t = Math.min(b.t, 1.5); } })) }, list = []; for (const c of CAST) if (c.kind) c.mesh = createWondersRing(world, c.color);
  function start(x, z, yaw) {
    stop(); s.on = true; const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx, put = a => [x + rx * a[0] + fx * a[1], z + rz * a[0] + fz * a[1]];
    for (const c of CAST) { const [hx, hz] = put(c.at), b = bodies.addBot(0, { name: c.name, drive }); if (!b) continue; b.c = c; b.home = [hx, hz]; b.pos.set(hx, H(hx, hz), hz); b.face0 = yaw + Math.PI; b.kind = c.kind; b.t = c.t || 0; if (c.kind) { b.ring = put(c.ring); b.face0 = Math.atan2(-(b.ring[0] - hx), -(b.ring[1] - hz)); c.mesh.userData.put(...b.ring); c.mesh.visible = true; } b.yaw = b.lookYaw = b.face0; list.push(b); }
  }
  function stop() { s.on = false; list.length = 0; bodies.clearBots(); for (const c of CAST) if (c.mesh) c.mesh.visible = false; }
  let live = false; function drive(b, dt) {
    const dx = b.home[0] - b.pos.x, dz = b.home[1] - b.pos.z, d = Math.hypot(dx, dz); let set = false; b.want = null; if (b.calm > 1.1 && d > .08) { const w = Math.min(2.4, d * 4); b.want = { x: dx / d * w, z: dz / d * w }; b.lookYaw = d > .5 ? Math.atan2(-dx, -dz) : b.face0; } else { b.lookYaw = b.face0; set = d < .4; }
    if (!b.c.kind || !live) return; b.t -= dt; if (b.t > 0) return; b.t += EVERY; if (!set || b.frozen > 0 || b.muted > 0) return; const [x, z] = b.ring, y = H(x, z) + .25, ex = x - b.pos.x, ey = y - b.pos.y - 1.6, ez = z - b.pos.z, l = Math.hypot(ex, ey, ez), k = b.kind, S = SPELL[k], me = players.me;
    const at = S.aim === 'foe' && k !== 'silence' ? null : k === 'silence' && Math.hypot(me.pos.x - x, me.pos.z - z) < 1.6 && !me.down ? me : null; if (k === 'silence' && !at) { spells.W.silence(b, null); return; } spells.cast(b, k, { t: at, x, y, z, d: l, lx: ex / l, ly: ey / l, lz: ez / l, nx: 0, ny: 1, nz: 0, kind: 'ground' });
  }
  function update(dt, time, on) { live = on; if (!s.on) return; for (const b of list) { if (b.c.mesh) { const u = b.c.mesh.material.uniforms; u.uT.value = time; u.uP.value = Math.max(0, 1 - b.t / 1.1) ** 2; } if (b.down && b.downT > 2.8) { b.pos.set(b.home[0], H(...b.home), b.home[1]); b.yaw = b.lookYaw = b.face0; combat.rise(b, 100, b.pos, 'alone'); } } }
  void THREE; void solid; return s;
}
