// The map: ruins, village, tower, water and wood. This file ties the parts together and owns their state.
import * as THREE from 'three';
import { createPhys } from './map_phys.js';
import { createNav } from './map_nav.js';
import { WL, WOOD } from './map_land.js';
import { createMapArt } from './map_art.js';
const BY = { fire: { stone: .7, wood: 1.2, thatch: 1.5, hay: 2, tree: 1, glass: 1.5, metal: .7, bell: .8 }, lightning: { stone: .7, wood: 1.1, thatch: 1.2, hay: 1.4, tree: 1.5, glass: 2, metal: 1.4, bell: 1 } };
const MUFFLE = { stone: .42, wood: .2, thatch: .14, hay: .12, tree: .06, glass: .08, metal: .1, bell: .1 };
export async function createMap({ world, renderer, camera, quality = 2, mobile = false }) {
  const t0 = performance.now(), { pieces, rooms, spawns } = world.mapDef, N = pieces.length, height = world.height, dead = new Uint8Array(N), dmg = new Float64Array(N), stage = new Uint8Array(N);
  const phys = createPhys({ pieces, height, dead }), nav = createNav({ phys, height, WL, baked: world.baked.a.nav }); const above = Array.from({ length: N }, () => []); for (const p of pieces) for (const [i] of p.sup) above[i].push(p.id);
  const ice = Array.from({ length: 8 }, () => ({ x: 0, z: 0, r: 0, t: -1 })); let iceOn = false, time = 0, quiet = false;
  const tm = { nav: performance.now() - t0 }; const dirty = []; const map = { timing: tm, onSound: null, onSmoke: null, pieces, phys, dead, dmg, WL, spawns, nav };
  map.sound = () => {}; const art = await createMapArt({ world, renderer, camera, quality, mobile, pieces, dead, map, baked: world.baked }); map.art = art;
  const sound = (n, x, y, z, s) => { if (!quiet) map.onSound?.(n, x, y, z, s); }; map.sound = sound; map.smoke = (x, y, z, n, k) => { if (!quiet) map.onSmoke?.(x, y, z, n, k); };
  const iced = (x, z) => { for (let i = 0; i < 8; i++) { const q = ice[i]; if (q.t > 0 && (x - q.x) * (x - q.x) + (z - q.z) * (z - q.z) < q.r * q.r) return true; } return false; };
  const H0 = phys.floor; map.floor = (x, z, y) => { const f = H0(x, z, y); return iceOn && f < WL - .05 && y > WL - 1.35 && iced(x, z) ? WL + .03 : f; };
  map.collide = phys.collide; map.ray = phys.ray; map.clear = phys.clear; map.fits = phys.fits; map.touch = phys.hit;
  map.water = (x, z) => height(x, z) < WL - .03 && !(iceOn && iced(x, z)) ? WL : -Infinity;
  map.splash = (x, z, s) => { if (map.water(x, z) > -1e9) { art.splash(x, z, s); sound('splash', x, WL, z, s); map.smoke(x, WL, z, Math.ceil(4 + s * 14), 'splash'); } };

  // ---- breaking
  const centre = p => { const c = p.cols[0]; if (c.t === 0) return [c.x, (c.y0 + c.y1) / 2, c.z]; const a = (c.a0 + Math.min(c.a1, c.a0 + 6.2831)) / 2, r = c.a1 - c.a0 > 6.2 ? 0 : (c.r0 + c.r1) / 2; return [c.x + Math.cos(a) * r, (c.y0 + c.y1) / 2, c.z + Math.sin(a) * r]; }; for (const p of pieces) p.at = centre(p);
  const fall = (id, kind, x, y, z, direct) => { if (dead[id]) return; dead[id] = 1; const p = pieces[id]; if (!quiet) { dirty.push(id); art.broke(p, kind, x, y, z, direct); const [a, b, c] = p.at, big = Math.min(1, p.hp / 900); sound(p.k === 'glass' ? 'glass' : p.k === 'tree' ? 'tree_fall' : p.k === 'bell' ? 'bell' : p.k === 'stone' ? 'fall_stone' : 'fall_wood', a, b, c, .35 + big * .65); map.smoke(a, b, c, 6 + big * 22 | 0, p.k === 'tree' ? 'leaves' : 'dust'); }
    for (const q of above[id]) { const o = pieces[q]; if (dead[q] || !o.need) continue; let s = 0; for (const [i, w] of o.sup) if (!dead[i]) s += w; if (s < o.need - 1e-6) fall(q, kind, x, y, z, false); } };
  map.damage = (id, amount, kind, x = 0, y = 0, z = 0) => { const p = pieces[id]; if (!p || !(amount > 0) || p.hp > 1e8) return false; dmg[id] += Math.round(amount); if (dead[id]) return false; const f = dmg[id] / p.hp, s = f >= 1 ? 3 : f >= .66 ? 2 : f >= .33 ? 1 : 0; art.hurt(p, Math.min(1, f), kind, x, y, z); if (f >= 1) { stage[id] = 3; fall(id, kind, x, y, z, true); return true; } if (s > stage[id]) { stage[id] = s; sound(p.k === 'stone' ? 'crack_stone' : p.k === 'bell' ? 'bell' : 'crack_wood', p.at[0], p.at[1], p.at[2], .3 + s * .25); } else if (p.k === 'bell') sound('bell', p.at[0], p.at[1], p.at[2], .5); return false; };
  map.hit = ({ x, y, z, radius, power, kind }, sink) => { const by = BY[kind]; phys.around(x, y, z, radius, (p, d) => { if (p.hp > 1e8) return; const k = 1 - d / radius, a = Math.round(power * (by?.[p.k] ?? 1) * Math.min(1, k * 1.6) * (.4 + .6 * k)); if (a > 0) sink(p.id, a); }); };
  map.state = () => { let s = ''; for (let i = 0; i < N; i++) if (dmg[i]) s += i.toString(36) + '.' + dmg[i].toString(36) + ';'; return s; };
  const wipe = () => { dead.fill(0); dmg.fill(0); stage.fill(0); dirty.length = 0; for (const q of ice) q.t = -1; iceOn = false; };
  map.reset = () => { const was = dead.some(v => v); wipe(); art.reset(); if (was) nav.retest(); };
  map.load = str => { quiet = true; wipe(); for (const e of String(str || '').split(';')) { const [a, b] = e.split('.'), id = parseInt(a, 36), v = parseInt(b, 36); if (id >= 0 && id < N && v > 0 && v < 1e7) dmg[id] = v; } for (let i = 0; i < N; i++) if (dmg[i]) { const f = dmg[i] / pieces[i].hp; stage[i] = f >= 1 ? 3 : f >= .66 ? 2 : f >= .33 ? 1 : 0; if (f >= 1) fall(i, '', 0, 0, 0, false); } quiet = false; art.reset(); for (let i = 0; i < N; i++) if (dmg[i] && !dead[i]) art.hurt(pieces[i], Math.min(1, dmg[i] / pieces[i].hp), ''); nav.retest(pieces.filter(p => dead[p.id] && p.at[1] - height(p.at[0], p.at[2]) < 4).map(p => p.at)); };

  // ---- soft reactions
  map.spell = (kind, x, y, z, r = 3) => { if (kind === 'freeze' && y < WL + 2.5 && height(x, z) < WL + .6) { let b = ice[0]; for (const q of ice) if (q.t < b.t) b = q; b.x = x; b.z = z; b.r = Math.max(2.5, r); b.t = 20; iceOn = true; art.ice?.(b); } art.spell(kind, x, y, z, r); };
  map.setFlag = hp => art.flag(hp);

  // ---- how places sound
  const inRoom = (q, x, y, z) => { if (y < q.y0 || y > q.y1) return 0; const dx = x - q.x, dz = z - q.z; if (q.t === 0) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw); return Math.abs(dx * c - dz * s) < q.hx && Math.abs(dx * s + dz * c) < q.hz ? 1 : 0; } const d = q.r - Math.hypot(dx, dz); return d <= 0 ? 0 : q.soft ? Math.min(1, d / q.soft) : 1; };
  map.room = (x, y, z, out) => { out.size = 0; out.wet = 0; out.lowpass = 0; out.id = 'field'; for (const q of rooms) { const k = inRoom(q, x, y, z); if (k > 0) { out.size = q.size * k; out.wet = q.wet * k; out.lowpass = q.lowpass * k; out.id = q.id; if (!q.soft) return out; } } if (out.id === 'field') { const h = height(x, z); if (h < WL + 1.4) { const k = Math.min(1, (WL + 1.4 - h) / 1.2); out.size = .25 * k; out.wet = .16 * k; out.id = 'water'; } } return out; };
  const mr = {}; map.muffle = (ax, ay, az, bx, by, bz) => { let dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.sqrt(dx * dx + dy * dy + dz * dz), s = 0, last = -1; if (l < .01) return 0; dx /= l; dy /= l; dz /= l; for (let i = 0; i < 6 && s < 1; i++) { const d = phys.ray(ax, ay, az, dx, dy, dz, l, mr, last); if (d < 0) break; s += MUFFLE[mr.kind] ?? .2; last = mr.id; ax += dx * (d + .06); ay += dy * (d + .06); az += dz * (d + .06); l -= d + .06; if (l <= 0) break; } return Math.min(1, s); };
  map.shade = (x, y, z) => { const s = world.sunDir; let v = 0; if (phys.ray(x, y + .6, z, s.x, s.y, s.z, 70, null) < 0) v += .5; if (phys.ray(x, y + 1.5, z, s.x, s.y, s.z, 70, null) < 0) v += .5; return v * art.canopy(x, y + 1.2, z); };
  map.setQuality = q => art.setQuality(q);
  map.update = (dt, t) => { time = t; if (iceOn) { let on = false; for (const q of ice) if (q.t > 0) { q.t -= dt; if (q.t > 0) on = true; } iceOn = on; } for (let n = 0; n < 2 && dirty.length; n++) { const p = pieces[dirty.shift()]; if (p.at[1] - height(p.at[0], p.at[2]) < 4) nav.dirty(p.at[0], p.at[2], 3.5); } nav.update(dt); art.update(dt, t); };
  // light of lamps, hearths and torches on a body: adds to out.r g b
  map.glow = (x, y, z, out) => { const n = world.night; for (const o of art.fires.lamps) { const a = o.a, k = a.night ? Math.min(1, n * 1.8) : .42 + .58 * n; if (!o.on || k < .01) continue; const dx = a.p[0] - x, dy = a.p[1] - y, dz = a.p[2] - z, q = (dx * dx + dy * dy + dz * dz) / (a.lamp * a.lamp); if (q >= 1) continue; const w = (1 - q) * (1 - q) / (1 + q * a.lamp * a.lamp * .9) * k, c = o.k === 5 || o.k === 6; out.r += w * (c ? .35 : 2.6); out.g += w * (c ? .75 : 1.25); out.b += w * (c ? 1.5 : .4); } return out; };
  { quiet = true; for (const i of [3, 60, 200, 300]) { const c = pieces[i].at; for (let k = 0; k < 6; k++) map.hit({ x: c[0], y: c[1], z: c[2], radius: 6, power: 300, kind: 'fire' }, (id, a) => map.damage(id, a, '')); } wipe(); art.reset(); quiet = false; } // once through the motions, so that the first real hit is as quick as the tenth
  map.ices = ice; map.setupMs = performance.now() - t0; map.timing.total = map.setupMs; return map;
}
