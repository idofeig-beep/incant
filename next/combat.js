// Health and everything that can happen to a wizard. Each client decides only about the wizards it runs (you, your copy, bots you host),
// so nobody gets hurt by something their own screen never showed.
import { createHitFx } from './hitfx.js';
export const SHIELD = 60;
export function createCombat(G) {
  const { view, camera, player, spells, net, audio, players, message } = G, fx = createHitFx(), el = document.getElementById('hp'), fill = el.firstElementChild, dot = document.getElementById('dot'); let show = 0, drawn = -1, marker = 0; view.fxScene.add(fx.mesh);
  const me = players.me, c = { fx, hurt, heal, kill, rise, reset, update, onHurt, apply, near: 0 }, name = id => players.get(id)?.name || 'A wizard', num = b => b === me ? undefined : b.id.slice(b.owner.length + 1);
  const draw = () => { const v = Math.round(me.hp); if (v === drawn) return; drawn = v; fill.style.transform = `scaleX(${Math.max(0, v) / 100})`; fill.style.background = v > 50 ? '#9fd05a' : v > 25 ? '#f0b03c' : '#e5482e'; };
  const local = (dx, dz) => { const s = Math.sin(player.yaw), k = Math.cos(player.yaw), rx = dx * k - dz * s, fz = -dx * s - dz * k, l = Math.hypot(rx, fz) || 1; return [rx / l, fz / l]; };
  // amount of harm to a wizard run here. from = where it came from (for the screen effect), by = who did it
  function hurt(b, amount, { kind, by = null, x = b.pos.x, z = b.pos.z, near = 1, shared = false } = {}) {
    if (!b.own || b.down || b.safe) return; const a = by && players.get(by), friendly = a && !players.foes(a, b), own = !by || by === b.id || friendly;
    if (own) { if (b === me && near > .45 && !shared) { const [u, v] = local(x - b.pos.x, z - b.pos.z); fx.hit(kind, (near - .45) * .5, u, v * .4); } return; }   // your own magic and your friends' throws you about but does not wound you
    if (b.shield > 0 && !shared) { const take = Math.min(b.shield, amount); b.shield -= take; amount -= take; spells.shieldHit(b, x, z, b.shield <= 0); net.send({ k: 'sh', o: num(b), x: +x.toFixed(1), z: +z.toFixed(1), d: b.shield <= 0 ? 1 : 0 }); if (b.shield <= 0) b.shieldT = 0; if (amount <= 0) { if (b === me) player.shake(.2); return; } }
    if (b.link && !shared) { const p = players.get(b.link.id); if (p && !p.down) { const ally = !players.foes(b, p); if (ally) amount *= .5; const d = ally ? amount : amount * .5; if (p.own) hurt(p, d, { kind, by: ally ? by : b.id, shared: true }); else net.send({ k: 'pass', t: p.id, d: Math.round(d), s: kind, b: ally ? by : b.id }); } }
    b.hp = Math.max(0, b.hp - amount); b.calm = 0; b.fx.hurt = 1; if (kind === 'freeze' && !shared) b.frozen = 4.5; if (kind === 'lightning' && !shared) b.slow = .7;
    net.send({ k: 'hurt', o: num(b), s: kind, b: by, h: Math.round(b.hp), d: Math.round(amount), c: kind === 'freeze' ? 1 : 0 }); spells.cling(b, kind);
    if (b === me) { const [u, v] = local(x - b.pos.x, z - b.pos.z); fx.hit(kind, near, u, v * .4); player.shake(.35 + near * .4); player.kick((v > 0 ? 1 : -1) * (.5 + near), 0); show = 3.6; draw(); el.classList.add('on'); if (kind === 'freeze') { audio.play('frost_hit', { gain: audio.MIX.frost_hit }); player.vel.multiplyScalar(.1); } }
    else if (by === me.id || a?.of === me.id) onHurt(b, { b: by, h: b.hp, s: kind });
    if (b.hp <= 0) kill(b, by, kind);
  }
  function kill(b, by, kind = '') {
    if (b.down) return; b.hp = 0; b.down = true; b.downT = 0; b.by = by; b.shield = b.cloaked = b.frozen = b.muted = b.fly = b.channel = 0; b.link = null; (b.soul ||= b.pos.clone()).copy(b.pos); const f = G.solid.floor(b.pos.x, b.pos.z, b.pos.y + .1); b.soul.y = Math.max(f, b.pos.y - 30 > f ? f : f); spells.vanish(b.pos, true);
    net.send({ k: 'die', o: num(b), b: by, p: [b.soul.x, b.soul.y, b.soul.z].map(v => +v.toFixed(2)), s: kind }); if (b === me) { el.classList.remove('on'); show = 0; audio.play('fizzle', { gain: .5 }); } G.match?.onDeath(b, by, kind);
  }
  // back to life, at the soul (arise) or somewhere safe
  function rise(b, hp = 100, at = null, how = '') { b.hp = hp; b.down = false; b.downT = 0; b.calm = 3; b.safe = 1.6; if (at) b.pos.copy(at); b.vel.set(0, 0, 0); if (b === me) { player.ghost = false; player.vel.set(0, 0, 0); if (at) player.pos.copy(at); drawn = -1; draw(); } spells.vanish(b.pos, false); net.send({ k: 'rise', o: num(b), p: [b.pos.x, b.pos.y, b.pos.z].map(v => +v.toFixed(2)), s: how }); G.match?.onRise?.(b, how); }
  function heal(b, n) { if (!b.own || b.down) return; const was = b.hp; b.hp = Math.min(b.max, b.hp + n); if (b === me) { fx.hit('heal', 1, 0, 0); if (was < b.max) { show = Math.max(show, 2.2); el.classList.add('on'); draw(); } } }
  // somebody else was hit: a small mark if it was you who did it
  function onHurt(b, m) { const mine = m.b === me.id || players.get(m.b)?.of === me.id; if (mine) { marker = .22; dot.classList.add('hit'); } }
  // effects that arrive by name from other players, for a wizard run here
  function apply(b, kind, from, v = {}) { if (!b?.own || b.down) return; if (kind === 'heal') heal(b, 30); else if (kind === 'silence') { b.muted = 5; if (b === me) message(`${name(from)} silenced you`, 2.5); } else if (kind === 'cloak') { b.cloaked = 12; b.shown = 0; } else if (kind === 'link') b.link = { id: v.to, t: 10 }; }
  function reset(b = me) { Object.assign(b, { hp: 100, down: false, downT: 0, frozen: 0, muted: 0, cloaked: 0, shown: 0, shield: 0, shieldT: 0, fly: 0, slow: 0, channel: 0, link: null, calm: 99, safe: 0 }); if (b === me) { player.ghost = false; show = 0; draw(); el.classList.remove('on'); } }
  function update(dt, t) {
    if (marker > 0 && (marker -= dt) <= 0) dot.classList.remove('hit');
    for (const b of players.list) { if (!b.own) { for (const k of ['frozen', 'muted', 'cloaked', 'fly']) b[k] = Math.max(0, b[k] - dt); continue; }
      b.calm += dt; for (const k of ['frozen', 'muted', 'cloaked', 'shown', 'fly', 'slow', 'safe', 'shieldT']) if (b[k] > 0) b[k] = Math.max(0, b[k] - dt); if (b.shield > 0 && b.shieldT <= 0) { b.shield = 0; } if (b.link && ((b.link.t -= dt) <= 0 || !players.get(b.link.id) || players.get(b.link.id).down)) b.link = null;
      if (b.down) b.downT += dt; else if (b.calm > 7 && b.hp < b.max && !b.copy) { b.hp = Math.min(b.max, b.hp + 12 * dt); if (b === me) draw(); } }
    if (show > 0 && (show -= dt) <= 0) el.classList.remove('on');
    const g = me.down ? Math.max(0, 1 - me.downT * 1.6) : 0; fx.update(dt, t, g, camera.aspect, { ice: me.frozen > 0 ? 1 : 0, hush: me.muted > 0 ? 1 : 0, veil: me.cloaked > 0 ? 1 : 0, ward: me.shield > 0 ? .4 + .6 * me.shield / SHIELD : 0 });
  }
  draw(); return c;
}
