// The spells. Each one is a cast() plus an update(); add new spells here and their sounds in spell-list.js.
import * as THREE from 'three';
import { createParticles, P, getNoise, FIRE_GLSL } from './particles.js';
import { createBolts } from './bolts.js';
const { random, sin, cos, PI } = Math, R = (a, b) => a + random() * (b - a);
export function createSpells({ world, view, camera, audio, player, post }) {
  const H = world.height, px = createParticles(5000, world.sunDir, world.sunColor), hx = createParticles(700, world.sunDir, new THREE.Color(2, 1.8, 1.6), true);
  world.scene.add(px.mesh); view.fxScene.add(hx.mesh);
  const palmB = createBolts(160); view.fxScene.add(palmB.mesh);
  // up to three strikes at once, so a whole lobby can call lightning together
  const strikes = Array.from({ length: 3 }, () => { const o = { sky: createBolts(1500), ground: createBolts(300), at: new THREE.Vector3(), t: 9, jit: -1, arcs: 0, arcJit: 0, sx: 0, sz: 0 }; o.sky.mesh.renderOrder = o.ground.mesh.renderOrder = 26; world.scene.add(o.sky.mesh, o.ground.mesh); return o; });
  px.mesh.renderOrder = 25; palmB.u.uC.value.setRGB(.5, .65, 1);
  let T = 0, palmFire = 0, palmVolt = 0, palmV = new THREE.Vector3(), aiming = new THREE.Vector3(), dir = new THREE.Vector3(), acc = 0, accH = 0, flickT = 0, shock = 0;
  let storm = 0, gloom = 0; const later = []; const after = (t, f) => later.push({ t: T + t, f });
  const s = { shock: 0, cast, update, active: 0, onEvent: null, ball, strike, hit, remoteCast, particles: px, meshes: [] };

  // the field takes a few scorch marks per frame, so big scars are fed in over several frames
  const marks = []; const burn = (x, z, radius, amount = 1, heat = 1) => marks.push({ x, z, radius, amount, heat });

  // ---- fireball: a burning sphere drawn as one turbulent sprite, shedding flame behind it
  const ballGeo = new THREE.PlaneGeometry(2, 2), mkBall = () => { const m = new THREE.Mesh(ballGeo, new THREE.ShaderMaterial({ uniforms: { uN: { value: getNoise() }, uT: { value: 0 }, uV: { value: new THREE.Vector3() }, uS: { value: .5 }, uA: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `uniform vec3 uV; uniform float uS; varying vec2 q; varying float vK; void main(){ vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); vec3 v=(viewMatrix*vec4(uV,0.)).xyz; vec3 t=normalize(c.xyz); vec2 d=(v-t*dot(v,t)).xy; float l=length(d); d=l>.001?d/l:vec2(0.,1.); vK=min(l*.055,1.6); q=position.xy; vec2 o=d*(position.y-(1.-position.y)*.5*vK)+vec2(d.y,-d.x)*position.x; c.xy+=o*uS; gl_Position=projectionMatrix*c; }`,
    fragmentShader: `uniform sampler2D uN; uniform float uT,uA; varying vec2 q; varying float vK; ${FIRE_GLSL} void main(){ vec2 p=q; float back=max(-p.y,0.); p.x*=1.+back*.8; float r=length(p*vec2(1.,p.y<0.?.62+.2/(.3+vK):1.)); vec4 a=texture2D(uN,q*.22+vec2(uT*.13,uT*1.15)); vec4 b=texture2D(uN,q*.5+vec2(-uT*.21,uT*1.9)); float n=a.r*.65+b.g*.45; float d=.78-r*1.25+(n-.52)*(.55+back*1.3); float h=smoothstep(0.,.62,d); float al=smoothstep(0.,.12,d); vec3 c=fireCol(h*(.82+.3*b.b))*1.25*al; float halo=pow(max(0.,1.-length(q)),2.)*.55; gl_FragColor=vec4((c+vec3(1.9,.55,.1)*halo)*uA,al*.85*uA); }` })); m.frustumCulled = false; m.visible = false; m.renderOrder = 27; return m; };
  const balls = Array.from({ length: 10 }, () => { const o = { mesh: mkBall(), id: '', mine: false, trail: 0, prev: new THREE.Vector3(), on: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: 0, snd: null, acc: 0 }; world.scene.add(o.mesh); return o; });
  const palmBall = mkBall(); view.fxScene.add(palmBall);
  s.meshes.push(...strikes.flatMap(k => [k.sky.mesh, k.ground.mesh]), ...balls.map(b => b.mesh));
  const fires = [], lights = world.lights; // lights 0,1 fireballs; 2 explosion/fire; 3 lightning
  for (const l of lights) l.color.setRGB(0, 0, 0);

  function aim(max, out) { camera.getWorldDirection(dir); const c = camera.position; let t = .5, st = .4; for (; t < max; t += st, st = Math.min(1.5, st * 1.06)) { const x = c.x + dir.x * t, y = c.y + dir.y * t, z = c.z + dir.z * t; if (y < H(x, z)) { let a = t - st, b = t; for (let i = 0; i < 8; i++) { const m = (a + b) / 2; c.y + dir.y * m < H(c.x + dir.x * m, c.z + dir.z * m) ? b = m : a = m; } t = b; break; } } out.set(c.x + dir.x * t, 0, c.z + dir.z * t); return t; }

  function cast(kind) {
    view.cast(kind); audio.play('page', { gain: audio.MIX?.page ?? .3, when: .25 }); s.onEvent?.({ k: 'cast', s: kind });
    if (kind === 'fire') { palmFire = 1; audio.play('cast', { gain: audio.MIX?.cast ?? .6, vary: .08, wet: .2 }); after(.2, launch); }
    else { palmVolt = 1; audio.play('arc', { gain: audio.MIX?.arc ?? .6, vary: .12 }); const at = new THREE.Vector3(); const d = aim(48, at); if (d < 5) { at.set(camera.position.x + dir.x * 5 / Math.max(.2, Math.hypot(dir.x, dir.z)), 0, camera.position.z + dir.z * 5 / Math.max(.2, Math.hypot(dir.x, dir.z))); } at.y = H(at.x, at.z); storm = 1; after(.14, () => { strike(at); s.onEvent?.({ k: 'bolt', x: +at.x.toFixed(2), z: +at.z.toFixed(2) }); }); }
    s.active++;
  }
  let ballN = 0; const lp = new THREE.Vector3(), lv = new THREE.Vector3();
  function launch() {
    palmFire = 0; view.castPoint(camera, lp); camera.getWorldDirection(dir); const a = aim(70, aiming), c = camera.position; aiming.set(c.x + dir.x * a, c.y + dir.y * a, c.z + dir.z * a);
    lv.copy(aiming).sub(lp).normalize().multiplyScalar(33); lv.y += 1.1; const id = s.me + (ballN++ % 1000); ball(lp, lv, id, true); s.onEvent?.({ k: 'ball', i: id, p: [lp.x, lp.y, lp.z].map(v => +v.toFixed(2)), v: [lv.x, lv.y, lv.z].map(v => +v.toFixed(2)) });
    player.kick(.35, 3.2); player.shake(.22);
  }
  s.me = 'L';
  function ball(pos, vel, id, mine = false, by = null) {
    const b = balls.find(b => !b.on) || balls[0]; b.snd?.stop(.05); b.pos.copy(pos); b.prev.copy(pos); b.vel.copy(vel); b.id = id; b.mine = mine; b.by = by; b.on = true; b.t = 0; b.acc = 0; b.trail = 0; b.mesh.visible = true; b.snd = audio.loop('fly', { pos: b.pos, ref: 5, gain: audio.MIX?.fly ?? .6, rate: 1.05 });
    for (let i = 0; i < 14; i++) px.add(P.EMBER, b.pos.x, b.pos.y, b.pos.z, b.vel.x * R(.1, .5) + R(-3, 3), b.vel.y * .3 + R(-1, 3), b.vel.z * R(.1, .5) + R(-3, 3), R(.3, .8), R(.006, .014), 2.5, 3, 9, 3.6, .7);
  }
  function finish(b) { b.on = false; b.mesh.visible = false; b.snd.stop(.04); explode(b.pos, b.by); }
  function hit(id, pos) { const b = balls.find(b => b.on && b.id === id); if (b) { if (pos) b.pos.copy(pos); finish(b); } }
  // another wizard is casting: show it at their hand
  const rp = new THREE.Vector3();
  function remoteCast(av, kind) { av.cast(kind); av.palm(rp); audio.play(kind === 'fire' ? 'cast' : 'arc', { gain: audio.MIX?.cast ?? .6, pos: rp, ref: 5 }); for (let i = 0; i < 12; i++) after(i * .016, () => { av.palm(rp); if (kind === 'fire') { px.add(P.FLAME, rp.x, rp.y, rp.z, R(-.3, .3), R(.1, .8), R(-.3, .3), R(.12, .3), R(.06, .14), 2, -2, .9, .8, .7); px.add(P.GLOW, rp.x, rp.y, rp.z, 0, 0, 0, .06, .5, 0, 0, 2.5, 1, .25); } else { px.add(P.SPARK, rp.x, rp.y, rp.z, R(-3, 3), R(-1, 4), R(-3, 3), R(.08, .25), .005, 2, 6, 7, 9, 15); px.add(P.GLOW, rp.x, rp.y, rp.z, 0, 0, 0, .05, R(.2, .6), 0, 0, 1.2, 1.7, 3.2); } }); }
  // torn grass: thrown out, then drifting down on the wind
  function leaves(x, y, z, n, out, up, sx = 0, sz = 0) { for (let i = 0; i < n; i++) { const a = R(0, 6.283), v = out * R(.3, 1), g = R(.55, 1.15), dry = random() < .3; px.add(P.LEAF, x + cos(a) * R(0, .6), y + R(.05, .4), z + sin(a) * R(0, .6), cos(a) * v + sx, up * R(.35, 1), sin(a) * v + sz, R(1.3, 3.2), R(.035, .1), 2.1, 2.6, g * (dry ? .5 : .2), g * (dry ? .4 : .34), g * .07); } }
  s.vanish = (p, gone) => { const c = gone ? 1 : .5; for (let i = 0; i < 50 * c; i++) { const a = R(0, 6.283), y = p.y + R(.1, 1.8); px.add(P.EMBER, p.x + cos(a) * .3, y, p.z + sin(a) * .3, cos(a) * R(.3, 2.4), R(.4, 3), sin(a) * R(.3, 2.4), R(.8, 2.4), R(.006, .014), 1, -.6, 5, 4.4, 8); } for (let i = 0; i < 9 * c; i++) px.add(P.SMOKE, p.x + R(-.3, .3), p.y + R(.2, 1.5), p.z + R(-.3, .3), R(-.8, .8), R(.2, 1), R(-.8, .8), R(.9, 2), R(.4, .8), 1.5, -.4, .7, .68, .8); };
  // what stays on a wizard for a moment after a hit: small flames, or sparks running over the robes
  s.cling = (o, kind) => { for (let i = 0; i < 16; i++) after(i * .055, () => { if (o.down) return; const p = o.pos, k = 1 - i / 16; for (let j = 0; j < 3; j++) { const a = R(0, 6.283), q = R(.16, .34), y = p.y + R(.35, 1.55), x = p.x + cos(a) * q, z = p.z + sin(a) * q; if (kind === 'fire') { px.add(P.FLAME, x, y, z, R(-.2, .2), R(.5, 1.4), R(-.2, .2), R(.18, .4), R(.07, .17) * (.5 + k * .6), 1, -2, .85, .76, .68); if (j === 0) px.add(P.EMBER, x, y, z, R(-.8, .8), R(.6, 2), R(-.8, .8), R(.5, 1.3), R(.005, .01), 1, -.3, 9, 3.3, .6); } else px.add(P.SPARK, x, y, z, R(-2.4, 2.4), R(-1, 2.6), R(-2.4, 2.4), R(.08, .26), R(.003, .006), 2, 6, 6, 8, 14); } if (kind === 'lightning' && i % 3 === 0) px.add(P.GLOW, p.x, p.y + R(.6, 1.3), p.z, 0, 0, 0, .05, R(.35, .6) * k, 0, 0, .8, 1.1, 2.2); }); };
  // standing too close throws you
  function shove(x, y, z, radius, power, kind, by) { s.onBlast?.(kind, x, y, z, radius, power, by); const p = player.pos, dx = p.x - x, dy = p.y + .9 - y, dz = p.z - z, d = Math.hypot(dx, dy, dz); if (d > radius || !player.push) return; const near = 1 - d / radius, k = near ** .7 * power, h = Math.max(.3, Math.hypot(dx, dz)); player.push(dx / h * k, k * .62, dz / h * k); s.onHit?.(kind, near, by, x - p.x, z - p.z); }
  function explode(p, by = null) {
    const gy = H(p.x, p.z), y = Math.max(p.y, gy + .25), air = y - gy > 2.2; audio.play('boom', { gain: audio.MIX?.boom ?? 1, pos: { x: p.x, y, z: p.z }, ref: 15, vary: .07, wet: .6 });
    px.add(P.GLOW, p.x, y + .6, p.z, 0, 0, 0, .22, 6.5, 0, 0, 5, 2, .5); px.add(P.GLOW, p.x, y + .4, p.z, 0, 0, 0, .07, 3.4, 0, 0, 22, 17, 10); if (!air) px.add(P.RING, p.x, gy + .35, p.z, 0, 0, 0, .55, 8.5, 0, 0, 1.3, .75, .36);
    for (let i = 0; i < 62; i++) { const a = R(0, 6.283), e = air ? R(-1, 1) : random() ** .7, v = R(4, 15) * (1 - e * .2), c = Math.sqrt(1 - e * e); px.add(P.FLAME, p.x + cos(a) * c * .3, y + e * .2, p.z + sin(a) * c * .3, cos(a) * c * v, e * v * .9 + 1, sin(a) * c * v, R(.45, 1.25), R(.55, 1.35), 4.4, -3.2, 1.05, .95, .85, R(0, .07)); }
    for (let i = 0; i < 26; i++) { const a = R(0, 6.283), v = R(1.5, 7), b = R(.25, .55); px.add(P.SMOKE, p.x, y + .3, p.z, cos(a) * v, R(1, 6), sin(a) * v, R(1.8, 4.2), R(.9, 1.9), 2.4, -.9, b * 1.5, b * 1.32, b * 1.18, R(.12, .5)); }
    for (let i = 0; i < 130; i++) { const a = R(0, 6.283), v = R(2, 17), e = R(.15, 1); px.add(P.EMBER, p.x, y + .2, p.z, cos(a) * v * (1 - e * .5), e * v * .9, sin(a) * v * (1 - e * .5), R(.7, 2.8), R(.008, .022), 1.5, 3.5, 11, R(2.6, 4.6), .7); }
    if (!air) for (let i = 0; i < 46; i++) { const a = R(0, 6.283), v = R(2, 9), c = R(.03, .09); px.add(P.DIRT, p.x, gy + .1, p.z, cos(a) * v * .7, R(3, 10), sin(a) * v * .7, R(.7, 1.5), R(.02, .07), .5, 14, c * 1.2, c, c * .6); }
    world.impulse({ x: p.x, z: p.z, radius: 10, strength: air ? .6 : 1.5 }); shove(p.x, y, p.z, 5.5, 11, 'fire', by); if (y - gy < 3) leaves(p.x, gy, p.z, 90, 9, 9); const L = lights[2]; L.pos.set(p.x, y + 1.1, p.z); L.radius = 26; boomLight = 1;
    if (!air) { burn(p.x, p.z, 2.1); fires.push({ x: p.x, z: p.z, y: gy, t: 0, life: R(6, 8), r: 1.5, spread: 0, acc: 0, snd: audio.loop('fire', { pos: { x: p.x, y: gy + .4, z: p.z }, ref: 4, gain: 0 }) }); if (fires.length > 6) end(fires.shift()); }
    const d = camera.position.distanceTo(p); after(d / 343, () => { player.shake(Math.min(.85, 9 / (d + 4))); player.kick(Math.min(.5, 4 / (d + 3))); shock = Math.max(shock, Math.min(1, 7 / (d + 4))); });
  }
  const end = f => f.snd.stop(.3); let boomLight = 0, last = strikes[0];
  const LEAD = .11;   // seconds the faint leader takes to feel its way down before the strike lands
  function strike(p, by = null) {
    const k = strikes.reduce((a, b) => b.t > a.t ? b : a); k.at.copy(p); k.by = by; k.t = -LEAD; k.jit = -1; k.arcs = 0; k.arcJit = 0; const a = R(0, 6.283), q = R(6, 26); k.sx = cos(a) * q; k.sz = sin(a) * q; storm = 1; after(LEAD, () => land(k));
  }
  function land(k) {
    last = k; const at = k.at; k.arcs = 1; shove(at.x, at.y, at.z, 5, 7.5, 'lightning', k.by); leaves(at.x, at.y, at.z, 80, 11, 10);
    audio.play('bolt', { gain: audio.MIX?.bolt ?? 1, pos: at, ref: 24, vary: .06, wet: .45 });
    world.impulse({ x: at.x, z: at.z, radius: 13, strength: 2 }); burn(at.x, at.z, 1.3);
    // the scorch branches outward the way real strikes scar a field
    for (let b = 0; b < 7; b++) { let a = b / 7 * 6.283 + R(-.35, .35), x = at.x, z = at.z; const n = 5 + random() * 7 | 0; for (let i = 0; i < n; i++) { a += R(-.55, .55); x += cos(a) * .36; z += sin(a) * .36; burn(x, z, .5 * (1 - i / n * .5), .95); } }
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
    lights[0].color.setRGB(0, 0, 0); lights[1].color.setRGB(0, 0, 0); let li = 0;
    for (const b of balls) { if (!b.on) continue; b.t += dt; b.vel.y -= 3.4 * dt; b.pos.addScaledVector(b.vel, dt); const g = H(b.pos.x, b.pos.z); b.mesh.position.copy(b.pos); const u = b.mesh.material.uniforms; u.uT.value = time; u.uV.value.copy(b.vel); u.uS.value = Math.min(1, .35 + b.t * 7) * .62; b.snd.move(b.pos);
      for (b.acc += dt * 150; b.acc > 1; b.acc--) { const k = random() * dt; px.add(P.FLAME, b.pos.x - b.vel.x * k + R(-.1, .1), b.pos.y - b.vel.y * k + R(-.1, .1), b.pos.z - b.vel.z * k + R(-.1, .1), b.vel.x * .22 + R(-.9, .9), b.vel.y * .22 + R(-.5, 1), b.vel.z * .22 + R(-.9, .9), R(.16, .42), R(.16, .36), 3, -3, .9, .85, .8); if (random() < .4) px.add(P.EMBER, b.pos.x, b.pos.y, b.pos.z, b.vel.x * .3 + R(-2, 2), R(-1, 2), b.vel.z * .3 + R(-2, 2), R(.4, 1.3), R(.006, .013), 2, 3, 10, 3.6, .6); if (random() < .12) px.add(P.SMOKE, b.pos.x, b.pos.y, b.pos.z, b.vel.x * .1, .3, b.vel.z * .1, R(.7, 1.5), R(.2, .4), 2, -.6, .4, .35, .3); }
      if (b.pos.y - g < 2.6) { const h = b.pos.y - g, near = 1 - h / 2.6; if (world.wake) world.wake({ x: b.pos.x, z: b.pos.z, height: h, dx: b.vel.x, dz: b.vel.z, radius: 2.4, strength: 1 }); else world.impulse({ x: b.pos.x, z: b.pos.z, radius: 1.7, strength: 7 * dt, dx: b.vel.x * .16 * dt, dz: b.vel.z * .16 * dt });
        // every half metre of flight: rip loose blades into the slipstream, and scorch a line if it skims low
        const moved = Math.hypot(b.pos.x - b.prev.x, b.pos.z - b.prev.z); if (moved > .5) { b.prev.copy(b.pos); leaves(b.pos.x, g + .25, b.pos.z, Math.ceil(near * 4), 3.2, 3, b.vel.x * .2, b.vel.z * .2); if (h < .95) burn(b.pos.x + R(-.1, .1), b.pos.z + R(-.1, .1), R(.24, .5) * (1.25 - h * .6), .9, .9); } }
      if (li < 2) { const L = lights[li++], f = .85 + .15 * sin(time * 47) * sin(time * 31); L.pos.copy(b.pos); L.radius = 13; L.color.setRGB(15 * f, 5.4 * f, 1.3 * f); }
      if (b.pos.y < g + .32 || b.t > 3.2) finish(b);
      else if (b.mine) { if (s.targets) for (const o of s.targets) { const q = o.pos; if (!o.down && Math.hypot(b.pos.x - q.x, b.pos.z - q.z) < .75 && b.pos.y > q.y - .1 && b.pos.y < q.y + 2) { finish(b); break; } } }
      else { const q = player.pos; if (Math.hypot(b.pos.x - q.x, b.pos.z - q.z) < .75 && b.pos.y > q.y - .1 && b.pos.y < q.y + 2) { s.onEvent?.({ k: 'hit', i: b.id, p: [b.pos.x, b.pos.y, b.pos.z].map(v => +v.toFixed(2)) }); finish(b); } } }
    for (let i = fires.length; i--;) { const f = fires[i]; f.t += dt; const k = Math.min(1, f.t * 2) * Math.max(0, 1 - Math.max(0, f.t - f.life * .45) / (f.life * .55)); f.snd.set(k * (audio.MIX?.fire ?? .6)); f.r = 1.4 + Math.min(f.t, 3.5) * .42;
      f.spread += dt; if (f.spread > .22 && f.t < 4) { f.spread = 0; const a = R(0, 6.283); burn(f.x + cos(a) * f.r * .92, f.z + sin(a) * f.r * .92, R(.35, .75), .8); }
      for (f.acc += dt * 85 * k; f.acc > 1; f.acc--) { const a = R(0, 6.283), q = f.t < 1 ? Math.sqrt(random()) * f.r : f.r * R(.72, 1.02), x = f.x + cos(a) * q, z = f.z + sin(a) * q, y = H(x, z); px.add(P.FLAME, x, y + R(.02, .2), z, R(-.15, .15), R(.5, 1.5), R(-.15, .15), R(.35, .85), R(.18, .46) * (.6 + k * .6), 1, -1.9, .8, .72, .66); if (random() < .28) px.add(P.EMBER, x, y + .3, z, R(-.4, .4), R(.8, 2.6), R(-.4, .4), R(.8, 2.4), R(.005, .011), .5, -.4, 9, 3.3, .6); if (random() < .2) px.add(P.SMOKE, x, y + .6, z, 0, R(.6, 1.3), 0, R(1.8, 3.6), R(.35, .8), .5, -.25, .5, .44, .4); }
      if (boomLight < .12 && i === fires.length - 1) { const L = lights[2], v = k * (.75 + .25 * sin(time * 19) * sin(time * 13.3 + 1)); L.pos.set(f.x, f.y + .8, f.z); L.radius = 9; L.color.setRGB(5.5 * v, 2 * v, .45 * v); }
      if (f.t > f.life) { end(f); fires.splice(i, 1); } }
    if (boomLight > 0) { boomLight = Math.max(0, boomLight - dt * 1.7); if (boomLight > .12) { const v = boomLight ** 2.2 * 36; lights[2].color.setRGB(v, v * .4, v * .1); } } else if (!fires.length) lights[2].color.setRGB(0, 0, 0);
    // lightning: three return strokes in under half a second, each along a slightly different path
    let I = 0; for (const k of strikes) { k.t += dt; const a = k.at; let v = 0; const U = k.sky.u;
      if (k.t < .9) { const st = k.t < .1 ? 0 : k.t < .22 ? 1 : 2, t0 = [0, .1, .22][st];
        if (k.jit < 0) { k.jit = 0; k.sky.clear(); k.sky.path(a.x + k.sx, a.y + 95, a.z + k.sz, a.x, a.y, a.z, 8, .078, .085, 1, 11); k.sky.commit(); }   // one channel, reused by every stroke, as in nature
        if (k.t < 0) { U.uHead.value = Math.max(.02, 1 + k.t / LEAD); U.uI.value = .16; U.uHeat.value = .75; U.uW.value = .7; v = .03; }
        else { U.uHead.value = 1; v = Math.exp(-(k.t - t0) * [15, 15, 6.5][st]) * [1, .7, .95][st]; U.uHeat.value = Math.min(1, v * 2.2); U.uI.value = Math.max(v * 1.7, .3 * Math.exp(-k.t * 4.5)); U.uW.value = .75 + v * .6; } } else k.sky.mesh.visible = false;
      if (k.arcs > 0) { k.arcs = Math.max(0, k.arcs - dt * .85); k.arcJit -= dt; if (k.arcJit <= 0) { k.arcJit = R(.03, .07); k.ground.clear(); const n = Math.ceil(k.arcs * 9); for (let i = 0; i < n; i++) { const q = R(0, 6.283), r0 = R(0, 1.2), r1 = r0 + R(.5, 2.6), q1 = q + R(-.8, .8), x0 = a.x + cos(q) * r0, z0 = a.z + sin(q) * r0, x1 = a.x + cos(q1) * r1, z1 = a.z + sin(q1) * r1; k.ground.path(x0, H(x0, z0) + R(.05, .5), z0, x1, H(x1, z1) + R(.05, .6), z1, 4, .2, .006, k.arcs * .8, 1); } k.ground.commit(); } } else k.ground.mesh.visible = false;
      I = Math.max(I, v * Math.min(1, 60 / (camera.position.distanceTo(a) + 20))); if (k === last) { const V = lights[3]; if (v > .02 || k.arcs > 0) { const q = Math.max(0, v) * 20 + k.arcs * k.arcs * 2 * (random() < .7 ? 1 : .2); V.pos.set(a.x, a.y + 2.6, a.z); V.radius = 11 + 9 * v; V.color.setRGB(q * .56, q * .64, q); } else V.color.setRGB(0, 0, 0); } }
    world.flash = I * .42;
    // the light goes out of the sky just before the strike, and seeps back afterwards
    storm = Math.max(0, storm - dt * .62); gloom += ((storm > 0 ? Math.min(1, storm * 1.5) : 0) - gloom) * (1 - Math.exp(-(storm > .9 ? 16 : 5) * dt)); s.gloom = gloom; s.flash = I;
    // in the hand
    // (these particles live in the palm's own space, so they travel with the hand)
    view.palm.getWorldPosition(palmV); hx.origin.copy(palmV); hx.update(time); const pv = palmV; let r = 0, gC = 0, bC = 0;
    if (listening) { accH += dt * (26 + mic * 90); for (; accH > 1; accH--) { const a = R(0, 6.283), e = R(-1, 1), q = R(.1, .24), c = Math.sqrt(1 - e * e), x = cos(a) * c * q, y = e * q, z = sin(a) * c * q, w = random() < .5; hx.add(P.MOTE, x, y, z, -x, -y, -z, R(.45, 1), R(.0011, .0024), 0, 0, w ? 7 : 3, w ? 4.4 : 4.4, w ? 1.7 : 8); } const m = .25 + mic * .9; r += .5 * m; gC += .42 * m; bC += .42 * m; }
    palmBall.visible = palmFire > 0; if (palmFire > 0) { palmFire = Math.min(2, palmFire + dt * 6); palmBall.position.set(pv.x, pv.y + .01, pv.z - .05); const u = palmBall.material.uniforms; u.uT.value = time * 1.3; u.uS.value = .03 + (palmFire - 1) * .075; u.uV.value.set(0, .1, 0); for (acc += dt * 110; acc > 1; acc--) hx.add(P.FLAME, R(-.025, .025), R(-.02, .03), R(-.075, -.035), R(-.07, .07), R(.12, .45), R(-.3, -.05), R(.1, .24), R(.018, .038), 2, -.8, .8, .75, .7); r += 3.4; gC += 1.25; bC += .3; }
    if (palmVolt > 0) { palmVolt = Math.max(0, palmVolt - dt * 1.7); flickT -= dt; if (flickT <= 0) { flickT = R(.025, .05); palmB.clear(); for (let i = 0; i < 6; i++) { const a = R(0, 6.283), q = R(.03, .1), b = R(0, 6.283); palmB.path(pv.x + R(-.02, .02), pv.y + R(-.02, .02), pv.z + R(-.02, .02), pv.x + cos(a) * q, pv.y + sin(b) * q, pv.z + sin(a) * q * .7, 4, .22, .0003, palmVolt * .8, 1); } palmB.commit(); palmFl = random() < .75 ? 1 : .3; } const q = palmVolt * palmFl * 3; r += q * .5; gC += q * .7; bC += q * 1.15; } else palmB.mesh.visible = false;
    r += I * .7; gC += I * .85; bC += I * 1.3; view.light.pos.copy(pv); view.light.color.setRGB(r, gC, bC);
    view.bookGlow.fire += ((palmFire > 0 ? 1 : 0) - view.bookGlow.fire) * Math.min(1, dt * (palmFire > 0 ? 30 : 1.6)); view.bookGlow.lightning += ((palmVolt > .3 ? 1 : 0) - view.bookGlow.lightning) * Math.min(1, dt * (palmVolt > .3 ? 30 : 1.6));
    shock = Math.max(0, shock - dt * 2.4); s.shock = shock * .22;
  }
  let palmFl = 1; return s;
}
