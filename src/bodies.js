// Wizards that this computer moves besides you: your magic copy, and the bots you host. They use the same legs, spells and rules as you.
import * as THREE from 'three';
import { SPELL, SPELL_INFO } from './spell-list.js';
const R = (a, b) => a + Math.random() * (b - a), turn = (a, b, k) => { let d = (b - a) % 6.28318; if (d > Math.PI) d -= 6.28318; if (d < -Math.PI) d += 6.28318; return a + d * k; }, NAMES = ['Aldous', 'Bramwen', 'Corvin', 'Dwim', 'Elspeth', 'Fennick', 'Grimble', 'Hesper', 'Isolde', 'Jorund', 'Mirabel', 'Osric'];
export const COPY_TIME = 6, GAP = 2.5;
export function createBodies(G) {
  const { world, players, spells, combat, net, solid } = G, map = G.map, me = players.me, s = { make, drop, update, addBot, clearBots, copyCast, bots: [], nameOf: id => players.get(id)?.name }, P = new THREE.Vector3(), D = { x: 0, z: 0 };
  const idx = b => b === me ? 0 : +b.id.slice(b.owner.length + 1), copyId = b => b.owner + ':' + (b === me ? 1 : idx(b) + 7);

  // ---- copies: appear beside you, walk as you walk, cast what you cast
  function make(b) {
    const id = copyId(b); if (players.get(id)) drop(players.get(id)); const yaw = b === me ? G.player.yaw : b.yaw, rx = Math.cos(yaw), rz = -Math.sin(yaw); let side = Math.random() < .5 ? -1 : 1, d = 0;
    outer: for (const q of [2.6, 2, 1.5]) for (const sd of [side, -side]) { const x = b.pos.x + rx * sd * q - Math.sin(yaw) * 1.7, z = b.pos.z + rz * sd * q - Math.cos(yaw) * 1.7, y = solid.floor(x, z, b.pos.y + .6); P.set(x, y + .02, z); if (Math.abs(y - b.pos.y) < 1.6 && solid.fits(x, y + .02, z) && solid.clear(b.pos, 1, P, 1)) { side = sd; d = q; break outer; } } if (!d) P.copy(b.pos);
    const c = players.add(id, { own: true, copy: true, of: b.id, name: b.name, team: b.team, look: b === me ? net.profile.look : b.look, hp: 60, max: 60, life: COPY_TIME, yaw, pitch: b.pitch, onGround: true }); players.rename(c); c.pos.copy(P); c.vel.copy(b.vel); c.off = [side * (d || .1), d ? 1.7 : 0]; c.hops = b.jumped | 0; combat.reset(c); c.hp = c.max = 60; c.fx.ghost = 1; G.spells.W && copyFx(c.pos); net.send({ k: 'cpy', n: idx(c), o: idx(b) || undefined, p: [P.x, P.y, P.z].map(v => +v.toFixed(2)) }); return c;
  }
  const copyFx = s.copyFx = p => { spells.vanish(p, false); G.audio.play('copy', { gain: G.audio.MIX.copy, pos: p, ref: 6 }); world.impulse({ x: p.x, z: p.z, radius: 2.6, strength: .7 }); };
  function drop(c) { if (!players.get(c.id)) return; if (!c.down) { spells.vanish(c.pos, false); G.audio.play('copy', { gain: G.audio.MIX.copy * .6, rate: .75, pos: c.pos, ref: 6 }); } net.send({ k: 'gone', n: idx(c) }); players.remove(c.id); }
  const ownCopy = b => players.get(copyId(b));
  // the copy repeats a spell a blink later, at the same target. Healing goes to its maker
  function copyCast(b, kind, A) {
    const c = ownCopy(b); if (!c || c.down || c.frozen > 0 || c.muted > 0 || kind === 'copy' || kind === 'arise') return; spells.after(.12, () => { if (c.down || !players.get(c.id) || b.down) return; const S = SPELL[kind]; let a = { ...A }; c.yaw = Math.atan2(c.pos.x - A.x, c.pos.z - A.z); c.pitch = b.pitch; c.face = 1;
      if (kind === 'heal') a.t = b; else if (S.aim === 'self' || a.t === c) a.t = null; if (kind === 'cloak') a.t = c; if (kind === 'link' && a.t === null) return; if (kind === 'blink') { c.yaw = b === me ? G.player.yaw : b.yaw; a = null; c.aimAt = { x: c.pos.x + A.lx * 20, y: c.pos.y + 1.6 + A.ly * 20, z: c.pos.z + A.lz * 20 }; }
      spells.cast(c, kind, a); c.aimAt = null; });
  }

  // ---- bots
  function addBot(team = 0, o = {}) {
    let i = 2; while (players.get(me.owner + ':' + i)) i++; if (i > 8) return null; const used = new Set(players.list.map(b => b.name)), name = o.name || NAMES.filter(n => !used.has(n))[Math.random() * (NAMES.length - used.size) | 0] || 'Bot';
    const A = G.avatars, look = o.look || A.defaultLook(name + i), b = players.add(me.owner + ':' + i, { own: true, bot: true, name, team, look, onGround: true, ready: {}, next: R(1, 3), ...o }); players.rename(b); combat.reset(b); b.brain = { t: 0, strafe: 1, want: null, goal: 0, jump: R(2, 6), role: '' }; s.bots.push(b); net.send({ k: 'bot', n: i, name, team, look }); return b;
  }
  s.tell = id => { for (const b of s.bots) net.to(id, { k: 'bot', n: idx(b), name: b.name, team: b.team, look: b.look }); for (const b of players.list) if (b.own && b.copy) net.to(id, { k: 'cpy', n: idx(b), o: idx(players.get(b.of)) || undefined, p: [b.pos.x, b.pos.y, b.pos.z] }); };
  function clearBots() { for (const b of s.bots) { const c = ownCopy(b); if (c) drop(c); net.send({ k: 'gone', n: idx(b) }); players.remove(b.id); } s.bots.length = 0; const c = ownCopy(me); if (c) drop(c); }

  // ---- what a bot does. want: where to walk; cast: what and at whom. Slots of the path finder: 0 the flag, 1.. wizards, in the order of the list
  const slotOf = s.slotOf = b => b.kind === 'crystal' ? (b.team === 1 ? 0 : 9) : 1 + real().indexOf(b), real = () => players.list.filter(b => !b.copy).slice(0, 8);
  const OUT = { x: 0, z: 0, k: null };
  const see = (b, t) => solid.clear(b.pos, 1.55, t.pos, t.h * .55), err = k => R(-k, k);
  function think(b, dt) {
    const m = b.brain, M = G.match; m.t -= dt; b.next -= dt; if (b.frozen > 0) { b.want = null; return; } const C = G.crystals?.on ? G.crystals : null, mineC = C && b.team ? C.of(b.team) : null, guard = mineC && m.role === 'guard'; const foesL = [...players.list, ...(G.horde?.list || []), ...(C ? C.list : [])].filter(c => c.kind === 'crystal' ? c.team !== b.team && c.hp > 0 && b.team : c.hp > 0 && !c.down && (c.kind === 'monster' || (players.foes(b, c) && !(c.cloaked > 0 && !(c.shown > 0)))));
    if (m.t <= 0) { m.t = R(.35, .6); let best = null, bs = 1e9; for (const c of foesL) { const d = c.pos.distanceTo(b.pos), v = d < 70 && see(b, c); let q = d * (v ? .5 : 1) + (c === m.foe ? -4 : 0); if (C) { if (c.kind === 'crystal') q += guard ? 200 : d < 28 && v ? (b.calm < 1.5 ? 0 : -26) : 4; else if (guard) q += c.pos.distanceTo(mineC.pos) > 42 ? 400 : -20; else if (!v || d > 30) q += 45; else if (mineC.flash > 0) q -= 6; if (m.alarm > 0 && c.kind !== 'crystal' && c.pos.distanceTo(mineC.pos) < 40) q -= 70; } if (q < bs) { bs = q; best = c; m.sees = v; } } if (guard && bs > 150) { best = null; m.sees = false; } m.foe = best; if (Math.random() < .25) m.strafe = -m.strafe; m.soul = null; for (const c of players.list) if (c.down && c.soul && !c.copy && !c.bot2 && c !== b && !players.foes(b, c) && (c.team || M?.mode === 'free') && c.soul.distanceTo(b.pos) < 45) m.soul = c; }
    if (mineC) { if (mineC.flash > 0 && b.pos.distanceTo(mineC.pos) < 95) m.alarm = 7; else m.alarm = Math.max(0, (m.alarm || 0) - dt); }   // the own crystal is being hit: whoever is near enough turns back
    const f = m.foe, d = f ? Math.max(.05, f.pos.distanceTo(b.pos)) : 99; let gx = 0, gz = 0, sp = 4.1;
    if (b.channel) { b.want = null; return; }
    if (m.soul && m.soul.down && d > 9) { const q = m.soul.soul, e = Math.hypot(q.x - b.pos.x, q.z - b.pos.z) || .01; if (e < 1.9) { if (can(b, 'arise')) fire(b, 'arise', { t: m.soul, x: q.x, y: q.y, z: q.z, lx: 0, ly: 0, lz: -1, kind: 'ground' }); } else { map?.nav.setTarget(slotOf(m.soul), q.x, q.z); const w = map ? map.nav.dir(slotOf(m.soul), b.pos.x, b.pos.z, D) : -1; if (w < 0 || e < 5) { gx = (q.x - b.pos.x) / e; gz = (q.z - b.pos.z) / e; } else { gx = D.x; gz = D.z; } sp = 7; } }
    else if (f) { const range = f.kind === 'monster' ? 11 : f.kind === 'crystal' ? 12 : 15, slot = f.kind === 'monster' ? -1 : slotOf(f); let w = -1; if (!m.sees || d > 32) { if (slot >= 0 && map) { map.nav.setTarget(slot, f.pos.x, f.pos.z); w = map.nav.dir(slot, b.pos.x, b.pos.z, D); } if (w < 0) { D.x = (f.pos.x - b.pos.x) / d; D.z = (f.pos.z - b.pos.z) / d; } gx = D.x; gz = D.z; sp = d > 24 ? 7 : 4.6; } else { const nx = (f.pos.x - b.pos.x) / d, nz = (f.pos.z - b.pos.z) / d, weak = b.hp < 38 && f.kind !== 'crystal', k = weak ? -1 : d > range + 4 ? 1 : d < range - 5 ? -1 : 0; gx = nx * k - nz * m.strafe * .8; gz = nz * k + nx * m.strafe * .8; sp = weak || (f.kind === 'monster' && d < 6) ? 6.6 : 5; } m.yaw = Math.atan2(b.pos.x - f.pos.x, b.pos.z - f.pos.z); }
    else if (G.match?.home) { const h = G.match.home(b), hs = G.match.homeSlot(b), e = h && Math.hypot(h.x - b.pos.x, h.z - b.pos.z); if (h && e > 7) { map?.nav.setTarget(hs, h.x, h.z); const w = map ? map.nav.dir(hs, b.pos.x, b.pos.z, D) : -1; if (w < 0) { D.x = (h.x - b.pos.x) / e; D.z = (h.z - b.pos.z) / e; } gx = D.x; gz = D.z; sp = 4.6; } else if (h && guard && e > .5) { const k = (e - 5) * .4; gx = (-(h.z - b.pos.z) * m.strafe + (h.x - b.pos.x) * k) / e; gz = ((h.x - b.pos.x) * m.strafe + (h.z - b.pos.z) * k) / e; sp = 1.7; } }
    // stuck: try sideways, then hop
    const moved = Math.hypot(b.vel.x, b.vel.z); if ((gx || gz) && moved < .5) { m.stuck = (m.stuck || 0) + dt; if (m.stuck > .5) { b.hop = true; m.strafe = -m.strafe; m.stuck = 0; m.side = .6; } } else m.stuck = 0; if (m.side > 0) { m.side -= dt; const t = gx; gx = gx * .3 - gz * m.strafe; gz = gz * .3 + t * m.strafe; } if ((m.jump -= dt) < 0) { m.jump = R(2.5, 8); if (d < 30) b.hop = true; }
    // something is coming: step out of its way, if it was noticed in time
    if (spells.threat(b, OUT)) { if (m.saw !== OUT.k) { m.saw = OUT.k; m.dodge = Math.random() < .6; m.late = R(.12, .4); } if (m.dodge && (m.late -= dt) < 0) { gx = OUT.x; gz = OUT.z; sp = 7; } } else m.saw = null;
    b.want = { x: gx * sp, z: gz * sp }; b.lookYaw = f && m.sees ? m.yaw : gx || gz ? Math.atan2(-gx, -gz) : b.yaw;
    // eyes before hands: a new face takes a moment, and so does one that just stepped into view
    if (f && m.sees) { if (m.eye !== f || G.now() - m.eyeAt > 1.2) { m.eye = f; b.next = Math.max(b.next, R(.35, .85)); } m.eyeAt = G.now(); }
    if (b.next > 0 || b.muted > 0 || !G.match?.live?.()) return; b.next = .2;
    if (b.hp < 62 && can(b, 'heal') && (!m.sees || b.hp < 40 || Math.random() < .5)) return fire(b, 'heal', self(b)); const hurtMate = players.list.find(c => c !== b && !c.copy && !c.down && !players.foes(b, c) && c.team && c.hp < 55 && c.pos.distanceTo(b.pos) < 28 && see(b, c)); if (hurtMate && can(b, 'heal') && Math.random() < .6) return fire(b, 'heal', { ...self(b), t: hurtMate });
    if (!f || !m.sees || d > 62) return; const person = f.kind !== 'monster' && f.kind !== 'crystal';
    if ((b.calm < 1 || (person && d < 14 && b.hp < 80)) && !(b.shield > 0) && can(b, 'shield') && Math.random() < .7) return fire(b, 'shield', self(b));
    if (b.hp < 45 && b.calm < 1.2 && can(b, 'blink') && Math.random() < .7) { const a = m.yaw + (Math.random() < .5 ? 2.2 : -2.2); return fire(b, 'blink', null, { x: b.pos.x - Math.sin(a) * 20, y: b.pos.y + 2, z: b.pos.z - Math.cos(a) * 20 }); }
    // the best of what is ready, with some whim in it
    const W = f.frozen > .8 ? { meteor: 9, fire: 5, lightning: 4 } : f.kind === 'crystal' ? { meteor: 7, fire: 4, lightning: 4, copy: 2 } : f.kind === 'monster' ? { meteor: 6, fire: 4, lightning: 4, freeze: 1 } : { fire: d < 34 ? 5 : 1.5, lightning: f.hp < 50 ? 8 : 5, freeze: d < 34 ? 4 : 1, meteor: d > 10 ? 2 : .5, silence: d < 30 && !f.copy ? 1.2 : 0, copy: 1.2, cloak: b.hp < 60 ? 1.5 : .4, link: d < 25 ? .8 : 0 };
    let k = '', top = 0; for (const n in W) if (can(b, n)) { const q = W[n] * R(.35, 1); if (q > top) { top = q; k = n; } } if (!k) return;
    fire(b, k, SPELL[k].aim === 'foe' || k === 'link' ? point(b, f, k) : self(b));
  }
  const can = (b, k) => !((b.ready[k] || 0) > 0), self = b => ({ t: null, x: b.pos.x, y: b.pos.y, z: b.pos.z, d: 1, lx: -Math.sin(b.yaw), ly: 0, lz: -Math.cos(b.yaw), nx: 0, ny: 1, nz: 0, kind: 'ground' });
  // a bot aims like a person: fair up close, poor far away, worse at somebody who keeps moving or while it runs itself. A miss goes wide, mostly behind a runner
  function point(b, f, k) {
    const d0 = f.pos.distanceTo(b.pos), run = f.vel ? Math.hypot(f.vel.x, f.vel.z) : 0, own = Math.hypot(b.vel.x, b.vel.z), still = f.kind === 'crystal';
    const hit = still ? .92 : Math.max(.2, .84 - d0 * .009 - Math.min(7, run) * .03 - own * .008 + (f.frozen > 0 ? .2 : 0)), bad = Math.random() > hit, slowBall = (k === 'fire' || k === 'meteor') && run > 1.5 && !still;
    let x = f.pos.x, z = f.pos.z; if (bad) { const a = R(0, 6.283), r = R(1.3, 2.8) + d0 * .035; x += Math.cos(a) * r; z += Math.sin(a) * r; }
    if (slowBall) { const t = (k === 'fire' ? .2 + d0 / 33 : 1.3) * R(.55, 1.05); x += f.vel.x * t; z += f.vel.z * t; }   // ahead of a runner
    const y = bad || (slowBall && k === 'meteor') ? solid.floor(x, z, f.pos.y + 1) + .3 : f.pos.y + f.h * .5, dx = x - b.pos.x, dy = y - b.pos.y - 1.6, dz = z - b.pos.z, l = Math.hypot(dx, dy, dz) || 1; return { t: bad || slowBall ? null : f, x, y, z, d: l, lx: dx / l, ly: dy / l, lz: dz / l, nx: 0, ny: 1, nz: 0, kind: 'ground' };
  }
  function fire(b, k, A, aimAt = null) { b.ready[k] = SPELL[k].rest * 1.1; b.next = R(2.5, 3.7); if (A && !aimAt && (A.t !== b)) { b.yaw = Math.atan2(-A.lx, -A.lz); b.lookYaw = b.yaw; } b.aimAt = aimAt; const a = spells.cast(b, k, A); b.aimAt = null; copyCast(b, k, a); }
  s.fire = fire;

  function update(dt, time) {
    for (const b of players.list) {
      if (!b.own || b === me) continue; if (b.ready) for (const k in b.ready) if (b.ready[k] > 0) b.ready[k] -= dt;
      if (b.copy) { b.life -= dt; const o = players.get(b.of); if (b.life <= 0 || !o || o.down || b.down) { drop(b); continue; }
        const yaw = o === me ? G.player.yaw : o.yaw; if (b.frozen > 0) b.want = null; else { const rx = Math.cos(yaw), rz = -Math.sin(yaw), tx = o.pos.x + rx * b.off[0] - Math.sin(yaw) * b.off[1], tz = o.pos.z + rz * b.off[0] - Math.cos(yaw) * b.off[1], ex = tx - b.pos.x, ez = tz - b.pos.z, e = Math.hypot(ex, ez), k = e > .8 ? Math.min(3, (e - .8) * 1.6) / e : 0; b.want = { x: o.vel.x + ex * k, z: o.vel.z + ez * k }; if ((o.jumped | 0) !== b.hops) { b.hops = o.jumped | 0; b.hop = true; } } b.face = Math.max(0, (b.face || 0) - dt * 1.2); if (!b.face) { b.lookYaw = yaw; } else b.lookYaw = b.yaw; b.pitch = o.pitch; if (o.fly > 0) b.fly = Math.max(b.fly, .1), b.flyY = o.pos.y; }
      else if (b.down && b.drive) { b.vel.set(0, 0, 0); continue; } else if (b.down) { G.match?.botDown?.(b, dt); if (!b.down) { b.vel.set(0, 0, 0); } continue; } else if (b.drive) b.drive(b, dt, time); else think(b, dt);
      const w = b.want, ice = b.frozen > 0, slow = b.slow > 0 ? .45 : 1, wet = Math.min(1, Math.max(0, (solid.water(b.pos.x, b.pos.z) - b.pos.y) / 1.1)), k = b.onGround || b.fly > 0 ? (w && (w.x || w.z) ? 8 : 10) : .9, q = 1 - Math.exp(-k * dt), m = slow * (1 - .5 * wet); b.vel.x += ((w ? w.x * m : 0) - b.vel.x) * q; b.vel.z += ((w ? w.z * m : 0) - b.vel.z) * q;
      if (b.hop && b.onGround && !ice) { b.vel.y = 5; b.onGround = false; b.jumped = (b.jumped | 0) + 1; } b.hop = false; if (b.fly > 0 && !ice) { const ty = b.flyY ?? solid.floor(b.pos.x, b.pos.z, b.pos.y) + 7; b.vel.y += (Math.max(-6, Math.min(7, (ty - b.pos.y) * 2)) - b.vel.y) * (1 - Math.exp(-4 * dt)); b.onGround = false; } else b.flyY = undefined;
      if (b.lookYaw !== undefined && !ice) b.yaw = turn(b.yaw, b.lookYaw, 1 - Math.exp(-9 * dt)); solid.step(b.pos, b.vel, dt, b, b.fly > 0 && !ice ? 0 : 14.5);
      if (b.rising) channel(b, dt);
    }
    if (me.rising) channel(me, dt);
  }
  // two seconds of standing still for Arise
  function channel(b, dt) { const r = b.rising, t = r.t; if (b.down || b.frozen > 0 || b.muted > 0 || !t.down || !players.get(t.id) || Math.hypot(b.pos.x - r.x, b.pos.z - r.z) > .7 || b.hurtNow) { b.rising = null; b.channel = 0; net.send({ k: 'risx', o: idx(b) || undefined }); if (b === me && t.down) G.message('The spell broke. Stand still for two seconds', 2.5); return; } if ((r.left -= dt) <= 0) { b.rising = null; b.channel = 0; const at = t.soul; G.match?.onRevive?.(b, t); if (t.own) combat.rise(t, t.max * .5, at, 'arise'); else net.to(t.owner, { k: 'up', t: t.id, b: b.id }); } }
  return s;
}
