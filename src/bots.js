// Playtest: wizards who stand still and cast the same spell at the same ring every four seconds.
// They are ordinary wizards to the rest of the game, fed from here instead of from the network.
import * as THREE from 'three';
const EVERY = 4, CAST = [   // side and distance from where you start (metres); a ring is where that bot always aims
  { name: 'Fireball bot', kind: 'fire', at: [-5, 20], ring: [-5, 6], color: [3.2, 1.05, .22], t: 2 },
  { name: 'Lightning bot', kind: 'lightning', at: [5, 20], ring: [5, 6], color: [1.1, 1.8, 5.2], t: 4 },
  { name: 'Target', at: [1.3, 11] }, { name: 'Far target', at: [-1.6, 32] }];
export function createBots({ world, players, spells, combat, net }) {
  const H = world.height, bots = [], s = { on: false, start, stop, update, nameOf: id => bots.find(b => b.p.id === id)?.p.name, bots }, v = new THREE.Vector3(), q = new THREE.Vector3();
  const mkRing = color => {   // a low curtain of light, so it can be seen over the grass
    const n = 72, g = new THREE.BufferGeometry(), P = new Float32Array(n * 2 * 3 + 6), U = new Float32Array(n * 2 * 2 + 4), I = []; for (let i = 0; i <= n; i++) { U[i * 4] = U[i * 4 + 2] = i / n; U[i * 4 + 3] = 1; if (i < n) { const a = i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Vector3(...color) }, uT: { value: 0 }, uP: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 uC; uniform float uT,uP; varying vec2 q; void main(){ float h=clamp(1.-q.y,0.,1.), w=.75+.25*sin(q.x*50.3+uT*1.4)*sin(q.x*31.4-uT*.9); gl_FragColor=vec4(uC*(pow(h,2.6)*.42*w+smoothstep(.9,1.,h)*.5)*(.55+uP*1.2),0.); }' })); m.frustumCulled = false; m.visible = false; m.renderOrder = 24; world.scene.add(m);
    m.userData.put = (x, z) => { for (let i = 0; i <= n; i++) { const a = i / n * 6.28318, px = x + Math.cos(a) * 1.15, pz = z + Math.sin(a) * 1.15, y = H(px, pz); P.set([px, y + .12, pz, px, y + .95, pz], i * 6); } g.attributes.position.needsUpdate = true; }; return m; };
  for (const c of CAST) if (c.kind) c.mesh = mkRing(c.color);

  function start(x, z, yaw) {
    stop(); s.on = true; const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx, put = a => [x + rx * a[0] + fx * a[1], z + rz * a[0] + fz * a[1]];
    CAST.forEach((c, i) => { const [hx, hz] = put(c.at), b = { c, home: [hx, hz], pos: new THREE.Vector3(hx, H(hx, hz), hz), vel: new THREE.Vector3(), yaw: 0, face: yaw + Math.PI, hp: 100, calm: 99, down: 0, ground: true, t: c.t, wind: -1, seq: 0, p: { id: 'bot' + i, name: c.name, buf: [], open: true, muted: false, vol: 1, talk: 0, look: null } };
      if (c.kind) { const r = put(c.ring); b.ring = r; b.face = Math.atan2(-(r[0] - hx), -(r[1] - hz)); c.mesh.userData.put(r[0], r[1]); c.mesh.visible = true; } b.yaw = b.face; bots.push(b); players.add(b.p); players.rename(b.p); });
    spells.targets = bots;
  }
  function stop() { s.on = false; for (const b of bots) players.remove(b.p); bots.length = 0; spells.targets = null; for (const c of CAST) if (c.mesh) c.mesh.visible = false; }
  // the same reach, push and damage a real player would get
  spells.onBlast = (kind, x, y, z, radius, power, by) => { if (by || !s.on) return; for (const b of bots) { if (b.down) continue; const dx = b.pos.x - x, dy = b.pos.y + .9 - y, dz = b.pos.z - z, d = Math.hypot(dx, dy, dz); if (d > radius) continue; const near = 1 - d / radius, k = near ** .7 * power, h = Math.max(.3, Math.hypot(dx, dz)); b.vel.x += dx / h * k; b.vel.z += dz / h * k; b.vel.y += k * .62; b.ground = false; b.calm = 0;
    b.hp = Math.max(0, b.hp - (kind === 'fire' ? 12 + 30 * near : 14 + 36 * near)); combat.onHurt(b.p, { b: net.me, h: Math.round(b.hp), s: kind }); if (b.hp <= 0) b.down = .001; } };
  const face = (b, to, dt) => { let d = (to - b.yaw) % 6.28318; if (d > Math.PI) d -= 6.28318; if (d < -Math.PI) d += 6.28318; b.yaw += d * (1 - Math.exp(-7 * dt)); return Math.abs(d); };
  function update(dt, time, live) {
    if (!s.on) return; const now = performance.now();
    for (const b of bots) {
      b.calm += dt; if (b.down) { b.down += dt; if (b.down > 2.8) { b.down = 0; b.hp = 100; b.calm = 99; b.vel.set(0, 0, 0); b.pos.set(b.home[0], H(...b.home), b.home[1]); b.yaw = b.face; b.p.buf.length = 0; } } else if (b.calm > 7 && b.hp < 100) b.hp = Math.min(100, b.hp + 12 * dt);
      const dx = b.home[0] - b.pos.x, dz = b.home[1] - b.pos.z, d = Math.hypot(dx, dz); let set = false;
      if (b.ground && !b.down) { const k = Math.exp(-7 * dt); b.vel.x *= k; b.vel.z *= k; if (b.calm > 1.1 && d > .06) { const w = Math.min(2.4, d * 4); b.vel.x = dx / d * w; b.vel.z = dz / d * w; face(b, d > .5 ? Math.atan2(-dx, -dz) : b.face, dt); } else { set = face(b, b.face, dt) < .15 && d < .3; } } else b.vel.y -= 16 * dt;
      b.pos.addScaledVector(b.vel, dt); const g = H(b.pos.x, b.pos.z); if (b.pos.y <= g || b.ground) { b.pos.y = g; if (b.vel.y <= 0) { b.ground = true; b.vel.y = 0; } }
      if (b.c.kind && live) { b.t -= dt; if (b.t <= 0) { b.t += EVERY; if (set) { const o = players.all.get(b.p.id); if (o && !o.down) { spells.remoteCast(o.av, b.c.kind); b.wind = b.c.kind === 'fire' ? .28 : .2; } } } b.c.mesh.material.uniforms.uT.value = time; b.c.mesh.material.uniforms.uP.value = Math.max(0, 1 - b.t / 1.1) ** 2; }
      if (b.wind > 0 && (b.wind -= dt) <= 0 && !b.down) { const [x, z] = b.ring, y = H(x, z); if (b.c.kind === 'lightning') spells.strike(v.set(x, y, z), b.p.id); else { const o = players.all.get(b.p.id); if (o) { o.av.palm(v); const t = Math.hypot(x - v.x, z - v.z) / 26; q.set((x - v.x) / t, (y + .25 - v.y) / t + 1.7 * t, (z - v.z) / t); spells.ball(v, q, 'B' + b.seq++, false, b.p.id); } } }
      const buf = b.p.buf; buf.push({ t: now, x: b.pos.x, y: b.pos.y, z: b.pos.z, yaw: b.yaw, pitch: 0, vx: b.vel.x, vy: b.vel.y, vz: b.vel.z, flags: b.ground ? 1 : 0, talk: 0, hp: b.down ? 0 : Math.max(1, Math.round(b.hp)) }); while (buf.length > 60) buf.shift();
    }
  }
  return s;
}
