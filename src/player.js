// Walking and the camera: weighty steps, leaning, breathing, landings, shake.
import * as THREE from 'three';
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export function createPlayer({ camera, height, onStep }) {
  const p = { pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(), yaw: 0, pitch: -.04, onGround: true, landing: 0, speed: 0, bob: 0, lookX: 0, lookY: 0, sens: 1, trauma: 0, fovKick: 0, enabled: false };
  const keys = {}, EYE = 1.68; p.pos.y = height(0, 0);
  let roll = 0, dip = 0, dipV = 0, fov = 58, step = 0, sway = 0, kickP = 0, kickV = 0, smoothY = p.pos.y, t = 0;
  // a key only counts from a fresh press in a focused window, and everything lets go when you leave it (Alt+Tab used to leave keys stuck)
  p.release = () => { for (const k in keys) keys[k] = 0; };
  addEventListener('keydown', e => { if (e.altKey || e.metaKey || e.key === 'Alt' || !document.hasFocus()) { p.release(); return; } if (!e.repeat) keys[e.code] = 1; if (p.enabled && e.code === 'Space') e.preventDefault(); });
  addEventListener('keyup', e => { keys[e.code] = 0; if (e.key === 'Alt') p.release(); });
  for (const ev of ['blur', 'focus', 'pagehide']) addEventListener(ev, p.release); for (const ev of ['visibilitychange', 'pointerlockchange']) document.addEventListener(ev, p.release);
  p.look = (dx, dy) => { const s = .0021 * p.sens; p.yaw -= dx * s; p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch - dy * s)); p.lookX += dx * s; p.lookY += dy * s; };
  p.shake = a => { p.trauma = Math.min(1, p.trauma + a); }; p.kick = (pitch, f = 0) => { kickV += pitch; p.fovKick += f; };
  p.push = (x, y, z) => { p.vel.x += x; p.vel.y = Math.max(p.vel.y, 0) + y; p.vel.z += z; p.onGround = false; p.pos.y += .03; };
  p.keys = keys;
  const E = new THREE.Euler(0, 0, 0, 'YXZ');
  const n1 = x => Math.sin(x) * .6 + Math.sin(x * 2.13 + 1.3) * .3 + Math.sin(x * 4.7 + 4.1) * .1;
  p.update = dt => {
    t += dt; const on = p.enabled, st0 = p.stick, r = st0?.x ? st0.x : on ? (keys.KeyD | 0 || keys.ArrowRight | 0) - (keys.KeyA | 0 || keys.ArrowLeft | 0) : 0, f = st0?.y ? st0.y : on ? (keys.KeyW | 0 || keys.ArrowUp | 0) - (keys.KeyS | 0 || keys.ArrowDown | 0) : 0;
    const run = ((keys.ShiftLeft || keys.ShiftRight) && f > 0) || (st0?.on && f > .93), push = st0?.on ? Math.min(1, Math.hypot(r, f)) : 1, max = (run ? 7.4 : 4.1) * push * (p.slow ? .45 : 1), l = Math.hypot(r, f) || 1, s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    let wx = (r * c - f * s) / l * max, wz = (-r * s - f * c) / l * max; if (!r && !f) wx = wz = 0;
    const d = Math.hypot(p.pos.x, p.pos.z); if (d > 330) { const k = (d - 330) * .25; wx -= p.pos.x / d * k; wz -= p.pos.z / d * k; }   // the field gently turns you back
    const k = p.onGround ? (r || f ? 9 : 11) : .9; p.vel.x = damp(p.vel.x, wx, k, dt); p.vel.z = damp(p.vel.z, wz, k, dt);
    if (p.onGround && on && keys.Space) { p.vel.y = 5; p.onGround = false; dipV -= .6; }
    p.vel.y -= 14.5 * dt; p.pos.addScaledVector(p.vel, dt);
    const g = height(p.pos.x, p.pos.z); p.landing = damp(p.landing, 0, 6, dt);
    if (p.pos.y <= g || (p.onGround && p.pos.y - g < .25 && p.vel.y <= 0)) { if (!p.onGround) { const h = Math.min(1, -p.vel.y / 9); dipV -= 1.9 * h; p.landing = h; onStep(1 + h, true); } p.pos.y = g; p.vel.y = 0; p.onGround = true; } else if (p.pos.y - g > .25) p.onGround = false;
    p.speed = Math.hypot(p.vel.x, p.vel.z); const mv = p.onGround ? Math.min(1, p.speed / 4.1) : 0; sway = damp(sway, mv, 7, dt);
    p.bob += dt * (p.onGround ? Math.min(10.4, p.speed * .74 + 4.7 * Math.min(1, p.speed / 1.2)) : 0);          // one step per PI: about 2.5 a second walking, 3.3 running
    const st = Math.floor(p.bob / Math.PI + .5); if (st !== step) { step = st; if (mv > .25) onStep(Math.min(1.5, p.speed / 4.1), false); }
    dipV += (-dip * 130 - dipV * 15) * dt; dip += dipV * dt; kickV += (-kickP * 150 - kickV * 17) * dt; kickP += kickV * dt;
    roll = damp(roll, -(p.vel.x * c - p.vel.z * s) * .0052 - p.lookX / Math.max(dt, .002) * .0035, 7, dt);
    p.trauma = Math.max(0, p.trauma - dt * 1.25); p.fovKick = damp(p.fovKick, 0, 6, dt); const q = p.trauma * p.trauma;
    fov = damp(fov, 58 + (run && p.speed > 5 ? 7 : 0), 4, dt); camera.fov = fov + p.fovKick; camera.updateProjectionMatrix();
    smoothY = p.onGround ? damp(smoothY, p.pos.y, 24, dt) : p.pos.y;
    const bx = Math.sin(p.bob) * .028 * sway, by = -Math.abs(Math.cos(p.bob)) * .045 * sway + .022 * sway;
    camera.position.set(p.pos.x + bx * c, smoothY + EYE + by + dip * .55 + Math.sin(t * 1.25) * .006, p.pos.z - bx * s);
    E.set(p.pitch + kickP + dip * .1 + n1(t * .55) * .0022 + Math.cos(p.bob * 2) * .0022 * sway + n1(t * 31) * q * .05, p.yaw + n1(t * .41 + 9) * .0022 + Math.sin(p.bob) * .0025 * sway + n1(t * 27 + 5) * q * .05, Math.max(-.07, Math.min(.07, roll)) + Math.sin(p.bob) * .0035 * sway + n1(t * 23 + 3) * q * .05);
    camera.quaternion.setFromEuler(E); camera.updateMatrixWorld();
  };
  p.endFrame = () => { p.lookX = p.lookY = 0; };
  return p;
}
