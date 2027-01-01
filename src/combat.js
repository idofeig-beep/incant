// Health. Each player decides what hit them, so nobody gets hurt by something their own screen never showed.
import { createHitFx } from './hitfx.js';
export function createCombat({ view, camera, player, spells, net, audio, message, respawn, nameOf }) {
  const fx = createHitFx(), c = { hp: 100, down: 0, slow: 0 }, el = document.getElementById('hp'), fill = el.firstElementChild, dot = document.getElementById('dot'); let calm = 99, show = 0, drawn = -1, marker = 0; view.fxScene.add(fx.mesh);
  const draw = () => { const v = Math.round(c.hp); if (v === drawn) return; drawn = v; fill.style.transform = `scaleX(${v / 100})`; fill.style.background = v > 50 ? '#9fd05a' : v > 25 ? '#f0b03c' : '#e5482e'; };
  spells.onHit = (kind, near, by, dx, dz) => {
    const s = Math.sin(player.yaw), k = Math.cos(player.yaw), rx = dx * k - dz * s, fz = -dx * s - dz * k, l = Math.hypot(rx, fz) || 1; if (c.down) return;
    if (!by) { if (near > .45) fx.hit(kind, (near - .45) * .5, rx / l, fz / l * .4); return; }           // your own spells throw you about but do not wound you
    fx.hit(kind, near, rx / l, fz / l * .4); player.shake(.35 + near * .4); player.kick((fz > 0 ? 1 : -1) * (.5 + near), 0); if (kind === 'lightning') c.slow = .7;
    c.hp = Math.max(0, c.hp - (kind === 'fire' ? 12 + 30 * near : 14 + 36 * near)); calm = 0; show = 3.6; draw(); el.classList.add('on'); net.send({ k: 'hurt', s: kind, b: by, h: Math.round(c.hp) });
    if (c.hp <= 0) { c.down = .001; message(`${nameOf(by)} struck you down`, 2.6); audio.play('fizzle', { gain: .5 }); }
  };
  // somebody else was hit: a small mark if it was you who did it
  c.onHurt = (p, m) => { if (m.b === net.me) { marker = .22; dot.classList.add('hit'); if (m.h <= 0) message(`You struck down ${p.name}`, 2.6); } };
  c.reset = () => { c.hp = 100; c.down = c.slow = show = 0; draw(); el.classList.remove('on'); };
  c.update = (dt, t) => {
    calm += dt; c.slow = Math.max(0, c.slow - dt); if (marker > 0 && (marker -= dt) <= 0) dot.classList.remove('hit');
    if (c.down) { c.down += dt; if (c.down > 2.8) { c.reset(); respawn(); } } else if (calm > 7 && c.hp < 100) { c.hp = Math.min(100, c.hp + 12 * dt); draw(); }
    if (show > 0 && (show -= dt) <= 0) el.classList.remove('on');
    fx.update(dt, t, c.down ? Math.min(1, c.down * 2.2, (2.8 - c.down) * 4) : 0, camera.aspect);
  };
  draw(); return c;
}
