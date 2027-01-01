// Walking, flying, floating as a ghost, and the camera: weighty steps, leaning, breathing, landings, shake.
// The body itself (position, speed, health) is players.me; this file only moves it and looks through its eyes.
import * as THREE from 'three';
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export function createPlayer({ camera, world, me, onStep }) {
  const p = { me, pos: me.pos, vel: me.vel, yaw: 0, pitch: -.04, onGround: true, slam: 0, landing: 0, speed: 0, bob: 0, lookX: 0, lookY: 0, sens: 1, trauma: 0, fovKick: 0, enabled: false, ghost: false, eye: new THREE.Vector3(), solid: null, map: null, wet: 0, fast: 1 };
  const keys = {}, EYE = 1.68; p.pos.y = world.height(0, 0);
  let roll = 0, dip = 0, dipV = 0, fov = 58, step = 0, sway = 0, kickP = 0, kickV = 0, smoothY = p.pos.y, t = 0, splashT = 0; const gv = new THREE.Vector3(), d3 = new THREE.Vector3(), seat = { onGround: false, slam: 0 };
  // a key only counts from a fresh press in a focused window, and everything lets go when you leave it (Alt+Tab used to leave keys stuck)
  p.release = () => { for (const k in keys) keys[k] = 0; };
  addEventListener('keydown', e => { if (e.altKey || e.metaKey || e.key === 'Alt' || !document.hasFocus()) { p.release(); return; } if (!e.repeat) keys[e.code] = 1; if (p.enabled && e.code === 'Space') e.preventDefault(); });
  addEventListener('keyup', e => { keys[e.code] = 0; if (e.key === 'Alt') p.release(); });
  for (const ev of ['blur', 'focus', 'pagehide']) addEventListener(ev, p.release); for (const ev of ['visibilitychange', 'pointerlockchange']) document.addEventListener(ev, p.release);
  p.look = (dx, dy) => { const s = .0021 * p.sens; p.yaw -= dx * s; p.pitch = clamp(p.pitch - dy * s, -1.45, 1.45); p.lookX += dx * s; p.lookY += dy * s; };
  p.shake = a => { p.trauma = Math.min(1, p.trauma + a); }; p.kick = (pitch, f = 0) => { kickV += pitch; p.fovKick += f; };
  p.push = (x, y, z) => { p.vel.x += x; p.vel.y = Math.max(p.vel.y, 0) + y; p.vel.z += z; p.onGround = false; p.pos.y += .03; };
  p.blinked = () => { smoothY = p.pos.y; p.fovKick += 13; p.shake(.12); p.vel.multiplyScalar(.35); p.onGround = false; };
  p.startGhost = () => { p.ghost = true; p.eye.copy(camera.position); gv.set(0, 2.4, 0); };
  p.keys = keys;
  const E = new THREE.Euler(0, 0, 0, 'YXZ');
  const n1 = x => Math.sin(x) * .6 + Math.sin(x * 2.13 + 1.3) * .3 + Math.sin(x * 4.7 + 4.1) * .1;
  function turnCamera(dt, q, extraP, extraR) { E.set(p.pitch + kickP + dip * .1 + n1(t * .55) * .0022 + extraP + n1(t * 31) * q * .05, p.yaw + n1(t * .41 + 9) * .0022 + Math.sin(p.bob) * .0025 * sway + n1(t * 27 + 5) * q * .05, clamp(roll, -.07, .07) + extraR + n1(t * 23 + 3) * q * .05); camera.quaternion.setFromEuler(E); camera.updateMatrixWorld(); }
  p.update = dt => {
    t += dt; const on = p.enabled, st0 = p.stick, r = st0?.x ? st0.x : on ? (keys.KeyD | 0 || keys.ArrowRight | 0) - (keys.KeyA | 0 || keys.ArrowLeft | 0) : 0, f = st0?.y ? st0.y : on ? (keys.KeyW | 0 || keys.ArrowUp | 0) - (keys.KeyS | 0 || keys.ArrowDown | 0) : 0;
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), l = Math.hypot(r, f) || 1, up = on && keys.Space ? 1 : 0, down = on && (keys.ControlLeft || keys.KeyC) ? 1 : 0; kickV += (-kickP * 150 - kickV * 17) * dt; kickP += kickV * dt; p.trauma = Math.max(0, p.trauma - dt * 1.25); p.fovKick = damp(p.fovKick, 0, 6, dt); const q = p.trauma * p.trauma;
    if (p.ghost) { // dead: a pair of eyes that floats where it likes, but never through walls or under the ground
      const sp = keys.ShiftLeft || keys.ShiftRight ? 17 : 9, cp = Math.cos(p.pitch), sy = Math.sin(p.pitch); d3.set((r * c - f * s * cp) / l * sp, (f * sy / l + up - down) * sp, (-r * s - f * c * cp) / l * sp); gv.x = damp(gv.x, d3.x, 4, dt); gv.y = damp(gv.y, d3.y, 4, dt); gv.z = damp(gv.z, d3.z, 4, dt);
      let left = dt; for (let i = 0; i < 12 && left > 1e-5; i++) { const v = gv.length(), h = Math.min(left, v > .01 ? .18 / v : left); left -= h; p.eye.addScaledVector(gv, h); p.eye.y -= .3; if (p.map) p.map.collide(p.eye, .28, .6, gv); p.solid?.walls?.collide(p.eye, .28, .6, gv); p.eye.y += .3; }
      const e = Math.hypot(p.eye.x, p.eye.z); if (e > 168) { p.eye.x *= 168 / e; p.eye.z *= 168 / e; } p.eye.y = clamp(p.eye.y, Math.max(world.height(p.eye.x, p.eye.z), p.solid ? p.solid.water(p.eye.x, p.eye.z) : -99) + .45, 70);
      roll = damp(roll, -p.lookX / Math.max(dt, .002) * .004, 4, dt); sway = damp(sway, 0, 7, dt); fov = damp(fov, 64, 2, dt); camera.fov = fov + p.fovKick; camera.updateProjectionMatrix(); camera.position.set(p.eye.x, p.eye.y + Math.sin(t * .9) * .05, p.eye.z); turnCamera(dt, q, 0, Math.sin(t * .6) * .006); p.speed = 0; me.onGround = true; me.yaw = p.yaw; me.pitch = p.pitch; return;
    }
    const ice = me.frozen > 0, fly = me.fly > 0, run = ((keys.ShiftLeft || keys.ShiftRight) && f > 0) || (st0?.on && f > .93), push = st0?.on ? Math.min(1, Math.hypot(r, f)) : 1, water = p.solid ? p.solid.water(p.pos.x, p.pos.z) - p.pos.y : -9; p.wet = clamp(water / 1.1, 0, 1);
    const max = (run ? 7.4 : 4.1) * push * (me.slow > 0 ? .45 : 1) * (1 - .5 * p.wet) * p.fast; let wx = (r * c - f * s) / l * max, wz = (-r * s - f * c) / l * max; if ((!r && !f) || ice) wx = wz = 0;
    if (fly && !ice) { const cp = Math.cos(p.pitch), sy = Math.sin(p.pitch), sp = run ? 13 : 9.5, k = 3.2; p.vel.x = damp(p.vel.x, (r * c - f * s * cp) / l * sp, k, dt); p.vel.z = damp(p.vel.z, (-r * s - f * c * cp) / l * sp, k, dt); p.vel.y = damp(p.vel.y, (f * sy / l + up * .8 - down * .8) * sp + Math.sin(t * 1.9) * .25, k, dt); if (p.pos.y > world.height(p.pos.x, p.pos.z) + 26) p.vel.y = Math.min(p.vel.y, 0); if (p.pos.y - p.solid.floor(p.pos.x, p.pos.z, p.pos.y) < .5 && !down && p.vel.y < 1.2) p.vel.y = Math.max(p.vel.y, 1.2); p.onGround = false; }
    else { const k = p.onGround ? (ice ? 3 : r || f ? 9 : 11) : .9; p.vel.x = damp(p.vel.x, wx, k, dt); p.vel.z = damp(p.vel.z, wz, k, dt); if (p.onGround && on && keys.Space && !ice) { p.vel.y = 5; p.onGround = false; dipV -= .6; me.jumped = (me.jumped | 0) + 1; } }
    p.solid.step(p.pos, p.vel, dt, p, fly && !ice ? 0 : 14.5); p.landing = damp(p.landing, 0, 6, dt); if (p.slam > .6) { const h = Math.min(1, p.slam / 9); dipV -= 1.9 * h; p.landing = h; onStep(1 + h, true); }
    p.speed = Math.hypot(p.vel.x, p.vel.z); const mv = p.onGround ? Math.min(1, p.speed / 4.1) : 0; sway = damp(sway, mv, 7, dt);
    p.bob += dt * (p.onGround ? Math.min(10.4, p.speed * .74 + 4.7 * Math.min(1, p.speed / 1.2)) : 0);          // one step per PI: about 2.5 a second walking, 3.3 running
    const st = Math.floor(p.bob / Math.PI + .5); if (st !== step) { step = st; if (mv > .25) onStep(Math.min(1.5, p.speed / 4.1), false); }
    dipV += (-dip * 130 - dipV * 15) * dt; dip += dipV * dt;
    roll = damp(roll, -(p.vel.x * c - p.vel.z * s) * (fly ? .008 : .0052) - p.lookX / Math.max(dt, .002) * .0035, 7, dt);
    fov = damp(fov, 58 + (run && p.speed > 5 ? 7 : 0) + (fly ? 5 : 0), 4, dt); camera.fov = fov + p.fovKick; camera.updateProjectionMatrix();
    smoothY = p.onGround ? (Math.abs(smoothY - p.pos.y) > .7 ? p.pos.y : damp(smoothY, p.pos.y, 15, dt)) : p.pos.y;   // stairs become a ramp for the eyes
    const bx = Math.sin(p.bob) * .028 * sway, by = -Math.abs(Math.cos(p.bob)) * .045 * sway + .022 * sway;
    camera.position.set(p.pos.x + bx * c, smoothY + EYE + by + dip * .55 + Math.sin(t * 1.25) * .006, p.pos.z - bx * s); turnCamera(dt, q, Math.cos(p.bob * 2) * .0022 * sway, Math.sin(p.bob) * .0035 * sway);
    me.onGround = p.onGround; me.yaw = p.yaw; me.pitch = p.pitch;
  };
  p.endFrame = () => { p.lookX = p.lookY = 0; };
  return p;
}
