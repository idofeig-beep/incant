// The lay of the land: where things stand, and how the ground is shaped for them. Pure data and maths, no engine.
export const WL = -11.6;                                           // level of the lake and the river
export const LAKE = { x: 112, z: 38, rx: 30, rz: 25 }, POND = { x: -127, z: -33, rx: 14, rz: 12 };
export const CASTLE = { x: -38, z: -102, y: -7.4 }, CASTLE2 = { x: -10, z: 60, y: 1 }, VILLAGE = { x: -92, z: 24, y: -7.6, r: 29 }, TOWER = { x: 72.5, z: -84, y: -6.0 }, WOOD = { x: 6, z: 112, r: 36 }, STONES = { x: -54, z: -16, r: 7.5 }, FLAG = { x: 25, z: 17 };
export const BRIDGE = { x: -32, z: -56.2, yaw: 0, half: 9.5 }, FOOT = { x: 58, z: -44.6, yaw: -.38, half: 8 }, JETTY = { x: 82.5, z: 36, len: 11 };
const RIVER_K = [[96, 20], [99, 2], [95, -16], [82, -33], [58, -44.5], [26, -52], [-4, -57], [-32, -56], [-60, -50], [-88, -41], [-112, -36], [-127, -33]];
export const PATHS = [
  [[-4, -24], [-12, -36], [-26, -44], [-31, -50]], [[-32, -63], [-33, -72], [-36, -82], [-37, -96]],     // to the castle
  [[22, -14], [38, -26], [52, -36], [55, -38.5]], [[61, -51], [67, -62], [72.5, -72], [72.5, -78]],           // to the wizard's tower
  [[-22, 4], [-44, 4], [-62, 12], [-74, 20], [-92, 24]], [[-92, 24], [-100, 12]], [[-92, 24], [-88, 40]],  // to the village
  [[24, 6], [46, 20], [66, 32], [81, 36]], [[5, 25], [13, 35], [20.5, 47], [23.5, 62], [20.5, 78], [9, 93]], [[-58, 8], [-56, -4], [-54, -12]],
  [[-3, 23], [-5.5, 30], [-9, 39], [-10, 47], [-9, 54]],                                              // to the second castle
];
function smooth(pts, step) { const o = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)], n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3); o.push([f(0), f(1)]); } } o.push(pts[pts.length - 1].slice()); return o; }
export const RIVER = smooth(RIVER_K, 5), HW = 4.6;
const PATHL = PATHS.map(p => smooth(p, 4));
const ss = (a, b, x) => { x = (x - a) / (b - a); return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); };
const segD = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1))), x = px - a[0] - dx * t, z = pz - a[1] - dz * t; return x * x + z * z; };
const lineD = (px, pz, L) => { let m = 1e9; for (let i = 0; i < L.length - 1; i++) { const d = segD(px, pz, L[i], L[i + 1]); if (d < m) m = d; } return Math.sqrt(m); };
const wob = (x, z) => Math.sin(x * .31 + z * .17) * .5 + Math.sin(z * .43 - x * .21 + 1.7) * .5;
const ell = (x, z, e, k) => { const dx = (x - e.x) / e.rx, dz = (z - e.z) / e.rz, r = Math.sqrt(dx * dx + dz * dz); return (r - 1) * Math.min(e.rx, e.rz) + wob(x * k, z * k) * 1.1; };   // metres outside the shore
// how deep or high the ground is at a distance d outside the water's edge
const bank = d => d < 0 ? WL - 1.12 * (1 - Math.pow(1 - Math.min(1, -d / 4.2), 2)) : WL + .9 * (1 - Math.exp(-d / 2.4));
const PADS = [{ ...CASTLE, hx: 26, hz: 22.5, f: 17 }, { ...CASTLE2, hx: 26, hz: 22.5, f: 17 }, { ...VILLAGE, hx: 0, hz: 0, r: VILLAGE.r, f: 20 }, { ...TOWER, hx: 0, hz: 0, r: 9, f: 15 }];
const padD = (p, x, z) => { const dx = Math.max(0, Math.abs(x - p.x) - p.hx), dz = Math.max(0, Math.abs(z - p.z) - p.hz); return Math.max(0, Math.sqrt(dx * dx + dz * dz) - (p.r || 0)); };
// runs f(x, z, index) over the samples inside a rectangle
const boxer = (n, tx) => (x0, z0, x1, z1, f) => { const i0 = Math.max(0, Math.ceil((x0 + 512) / tx)), i1 = Math.min(n - 1, Math.floor((x1 + 512) / tx)), j0 = Math.max(0, Math.ceil((z0 + 512) / tx)), j1 = Math.min(n - 1, Math.floor((z1 + 512) / tx)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(i * tx - 512, j * tx - 512, j * n + i); };
// shapes an already computed height map in place. H is n by n, one sample every tx metres, starting at -512. Returns how bare the ground is (0 grass .. 1 soil)
export function shapeLand(H, n, tx) {
  const bare = new Float32Array(n * n), box = boxer(n, tx);
  // nothing near the map lies below the water
  box(-320, -320, 320, 320, (x, z, k) => { const r = Math.sqrt(x * x + z * z), w = 1 - ss(230, 318, r); if (w <= 0) return; const h = H[k], lo = WL + 1.15, d = h - lo, s = lo + (d > 3 ? d : d < -3 ? 0 : (d + 3) * (d + 3) / 12); H[k] = h + (s - h) * w; });
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (const p of RIVER) { bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); bz0 = Math.min(bz0, p[1]); bz1 = Math.max(bz1, p[1]); }
  const W = 30; box(Math.min(bx0 - W, POND.x - POND.rx - W), bz0 - W, LAKE.x + LAKE.rx + W, LAKE.z + LAKE.rz + W, (x, z, k) => {
    let d = 1e9; if (z < 60) d = lineD(x, z, RIVER) - HW + wob(x, z) * .55; d = Math.min(d, ell(x, z, LAKE, .9), ell(x, z, POND, 1.3)); if (d > W) return;
    const t = ss(2.5, W, d); H[k] = bank(d) * (1 - t) + H[k] * t; bare[k] = Math.max(bare[k], 1 - ss(.15, 1.5, d)); });
  for (const p of PADS) { const m = (p.r || 0) + p.f; box(p.x - p.hx - m, p.z - p.hz - m, p.x + p.hx + m, p.z + p.hz + m, (x, z, k) => { const t = ss(0, p.f, padD(p, x, z)); if (t < 1) H[k] = p.y * (1 - t) + H[k] * t; }); }
  // paths: worn into the ground
  for (const L of PATHL) for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1]; box(Math.min(a[0], b[0]) - 3, Math.min(a[1], b[1]) - 3, Math.max(a[0], b[0]) + 3, Math.max(a[1], b[1]) + 3, (x, z, k) => { const d = Math.sqrt(segD(x, z, a, b)) + wob(x * 2.1, z * 2.1) * .28, v = (1 - ss(.75, 1.9, d)) * .86; if (v > bare[k]) bare[k] = v; }); }
  // yards
  for (const [x0, z0, r, v] of [[VILLAGE.x, VILLAGE.z, 9, .8], [CASTLE.x, CASTLE.z, 17, .55], [CASTLE.x + 2, CASTLE.z + 27, 6, .6], [CASTLE2.x, CASTLE2.z, 17, .55], [CASTLE2.x + 2, CASTLE2.z - 27, 6, .6], [TOWER.x, TOWER.z, 8, .55], [STONES.x, STONES.z, 5, .5], [FLAG.x, FLAG.z, 2.6, .7]]) box(x0 - r * 1.6, z0 - r * 1.6, x0 + r * 1.6, z0 + r * 1.6, (x, z, k) => { const d = Math.hypot(x - x0, z - z0) / r + wob(x * 1.3, z * 1.3) * .22, w = (1 - ss(.45, 1.25, d)) * v; if (w > bare[k]) bare[k] = w; });
  return bare;
}
export function stampFeet(bare, n, tx, feet) { const box = boxer(n, tx);
  // under floors and along walls nothing grows
  for (const f of feet) { const R = Math.hypot(f.hx, f.hz) + 2.2, c = Math.cos(f.yaw || 0), s = Math.sin(f.yaw || 0); box(f.x - R, f.z - R, f.x + R, f.z + R, (x, z, k) => { const dx = x - f.x, dz = z - f.z, lx = Math.abs(dx * c - dz * s) - f.hx, lz = Math.abs(dx * s + dz * c) - f.hz, d = f.round ? Math.hypot(dx, dz) - f.hx : Math.max(lx, lz), v = 1 - ss(.35, 1.9, d + wob(x * 2, z * 2) * .25); if (v > bare[k]) bare[k] = v; }); }
}
export const isWater = (h) => h < WL - .02;
