// Everything that bodies and spells can bump into: the ground, the buildings of the map, and walls raised by spells.
// Players, clones and bots all move through step(), so nobody can go where another could not.
export const R = .34, H = 1.78;
export function createSolid({ world, map, walls }) {
  const hit = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, id: -1, kind: '' }, hit2 = { ...hit }, EDGE = 165;
  const s = { hit,
    floor: (x, z, y) => Math.max(map ? map.floor(x, z, y) : world.height(x, z), walls.floor(x, z, y)),
    water: (x, z) => map ? map.water(x, z) : -Infinity,
    fits: (x, y, z) => (!map || map.fits(x, y, z, R, H)) && walls.fits(x, y, z, R, H),
    // first solid thing along a ray, ground included. Returns the distance or -1 and fills s.hit
    ray(ox, oy, oz, dx, dy, dz, max, ground = true) {
      let d = map ? map.ray(ox, oy, oz, dx, dy, dz, max, hit) : -1; const w = walls.ray(ox, oy, oz, dx, dy, dz, d >= 0 ? d : max, hit2); if (w >= 0) { d = w; Object.assign(hit, hit2); } if (s.crystals) { const k = s.crystals.ray(ox, oy, oz, dx, dy, dz, d >= 0 ? d : max, hit2); if (k >= 0) { d = k; Object.assign(hit, hit2); } }
      if (ground) { const lim = d >= 0 ? d : max; let t = 0, st = .35, pv = 0; for (; t < lim; pv = t, st = Math.min(1.5, st * 1.07), t += st) { const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t; if (y < world.height(x, z)) { let a = pv, b = t; for (let i = 0; i < 8; i++) { const m = (a + b) / 2; oy + dy * m < world.height(ox + dx * m, oz + dz * m) ? b = m : a = m; } hit.x = ox + dx * b; hit.y = oy + dy * b; hit.z = oz + dz * b; hit.nx = hit.nz = 0; hit.ny = 1; hit.id = -1; hit.kind = 'ground'; return b; } } }
      return d;
    },
    clear(a, ay, b, by) { const dx = b.x - a.x, dy = b.y + by - a.y - ay, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); if (l < .1) return true; return (!map || map.clear(a.x, a.y + ay, a.z, b.x, b.y + by, b.z)) && walls.ray(a.x, a.y + ay, a.z, dx / l, dy / l, dz / l, l, hit2) < 0; },
    // moves a body for dt. st = { onGround, slam (landing speed this step) }
    step(p, v, dt, st, grav = 14.5) {
      let left = dt, n = 0; st.slam = 0; v.y -= grav * dt;
      while (left > 1e-5 && n++ < 14) {
        const sp = Math.hypot(v.x, v.y, v.z), h = Math.min(left, sp > .01 ? R * .78 / sp : left); left = n === 14 ? 0 : left - h; p.x += v.x * h; p.y += v.y * h; p.z += v.z * h;
        if (map) map.collide(p, R, H, v); walls.collide(p, R, H, v); s.crystals?.collide(p, R, H, v);
        const e = Math.hypot(p.x, p.z); if (e > EDGE) { p.x *= EDGE / e; p.z *= EDGE / e; }
        const f = s.floor(p.x, p.z, p.y); if (p.y <= f || (st.onGround && p.y - f < .35 && v.y <= 0)) { if (!st.onGround) st.slam = Math.max(st.slam, -v.y); p.y = f; if (v.y < 0) v.y = 0; st.onGround = true; } else if (p.y - f > .05) st.onGround = false;
      }
      if (p.y < world.height(p.x, p.z) - .4) p.y = world.height(p.x, p.z);   // can never end up under the ground
      return st.onGround;
    } };
  return s;
}
