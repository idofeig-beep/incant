// Opens the baked map file (see tools/map/bake.mjs). Runs in a worker, or right here where workers are not to be had.
import { WL } from './map_land.js?2cce4f61';
const KIND = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Float32Array };
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const half = (v) => { f32[0] = v; const b = u32[0], e = (b >>> 23 & 255) - 112; return e <= 0 ? 0 : (b >>> 16 & 32768) | e << 10 | (b >>> 13 & 1023); };
export async function unpack(url) {
  const res = await fetch(url); if (!res.ok) throw new Error('map file ' + res.status); const gz = await res.arrayBuffer();
  const raw = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 8, n))), start = 8 + n + (4 - n % 4) % 4, out = {};
  for (const [name, type, per, off, len] of head.table) { const K = KIND[type], st = per * K.BYTES_PER_ELEMENT, m = len / st, src = new Uint8Array(raw, start + off, len), b = new Uint8Array(len); for (let s = 0, k = 0; s < st; s++) for (let i = 0, o = s; i < m; i++, o += st) b[o] = src[k++]; out[name] = new K(b.buffer); }
  for (const k of ['mI', 'gI']) { const a = out[k]; for (let i = 0, p = 0; i < a.length; i++) { const v = a[i]; a[i] = p = p + (v >>> 1 ^ -(v & 1)) | 0; } }
  for (const k of ['bPos', 'mP']) { const q = out[k], box = out[k + 'X'], n = q.length / 3, P = out[k] = new Float32Array(n * 3); for (let i = 0, x = 0, y = 0, z = 0; i < n; i++) { const b = (i >> 8) * 6, o = i * 3; if (!(i & 255)) x = y = z = 0; x = x + (q[o] >>> 1 ^ -(q[o] & 1)) & 65535; y = y + (q[o + 1] >>> 1 ^ -(q[o + 1] & 1)) & 65535; z = z + (q[o + 2] >>> 1 ^ -(q[o + 2] & 1)) & 65535; P[o] = box[b] + x * box[b + 3]; P[o + 1] = box[b + 1] + y * box[b + 4]; P[o + 2] = box[b + 2] + z * box[b + 5]; } delete out[k + 'X']; }
  // heights: every sample was stored as the difference to what its neighbours suggest
  const h = out.H, N = Math.sqrt(h.length), H = new Float32Array(N * N), bare = out.bare, tex = new Uint16Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; h[k] += i && j ? h[k - 1] + h[k - N] - h[k - N - 1] : i ? h[k - 1] : j ? h[k - N] : 0; H[k] = h[k] / 200; }
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { tex[k * 4] = half(H[k]); tex[k * 4 + 1] = half((H[i < N - 1 ? k + 1 : k] - H[i ? k - 1 : k]) * .5); tex[k * 4 + 2] = half((H[j < N - 1 ? k + N : k] - H[j ? k - N : k]) * .5); const b = i > 255 && i < 768 && j > 255 && j < 768 ? bare[(j - 256) * 512 + i - 256] : 0; if (b) tex[k * 4 + 3] = half(b / 255); }
  const v = out.gV, gp = new Float32Array(v.length / 2 * 3); for (let i = 0; i < v.length / 2; i++) { gp[i * 3] = v[i * 2] - N / 2; gp[i * 3 + 2] = v[i * 2 + 1] - N / 2; }
  { const n = out.bAO.length / 8, a = out.bA = new Uint8Array(n * 4), b = out.bB = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { a[i * 4 + k] = out.bAO[i * 8 + k]; b[i * 4 + k] = out.bAO[i * 8 + 4 + k]; } delete out.bAO; }
  out.H = H; out.hTex = tex; out.gP = gp; delete out.gV; delete out.bare; delete head.table; return finish({ ...head, a: out }, WL);
}
// trees and bushes: every trunk planted where it stands, in one mesh
function plantTrunks(info, a) {
  const R = info.trunks, V = a.trunkV, I = a.trunkI, O = a.trunkA; let nv = 0, ni = 0; for (const q of info.plant) { nv += R[q[5]][1]; ni += R[q[5]][3]; }
  const N = new Float32Array(V.length); for (const [v0, vn, i0, n] of R) { for (let i = i0; i < i0 + n; i += 3) { const p = (v0 + I[i]) * 3, q = (v0 + I[i + 1]) * 3, r = (v0 + I[i + 2]) * 3, ax = V[q] - V[p], ay = V[q + 1] - V[p + 1], az = V[q + 2] - V[p + 2], bx = V[r] - V[p], by = V[r + 1] - V[p + 1], bz = V[r + 2] - V[p + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; for (const k of [p, q, r]) { N[k] += x; N[k + 1] += y; N[k + 2] += z; } } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  const P = new Float32Array(nv * 3), A = new Int8Array(nv * 4), B = new Uint8Array(nv * 4), C = new Uint16Array(nv * 4), J = new Uint32Array(ni); let v = 0, w = 0; for (const [x, y, z, yaw, s, k, hue, id] of info.plant) { const [v0, vn, i0, n, nb] = R[k], c = Math.cos(yaw), d = Math.sin(yaw), b = v; for (let i = 0; i < n; i++) J[w++] = b + I[i0 + i]; for (let i = 0; i < vn; i++, v++) { const o = (v0 + i) * 3, px = V[o], pz = V[o + 2], nx = N[o], nz = N[o + 2]; P[v * 3] = x + (px * c + pz * d) * s; P[v * 3 + 1] = y + V[o + 1] * s; P[v * 3 + 2] = z + (-px * d + pz * c) * s; A[v * 4] = (nx * c + nz * d) * 127; A[v * 4 + 1] = N[o + 1] * 127; A[v * 4 + 2] = (-nx * d + nz * c) * 127; B[v * 4] = i < nb ? 18 : 13; B[v * 4 + 1] = i < nb ? (k > 5 ? 210 : 90) : hue * 255; B[v * 4 + 2] = O[v0 + i] * (i < nb ? 1 : .8); C[v * 4] = id; C[v * 4 + 3] = i < nb ? 0 : 1; } } return { tP: P, tA: A, tB: B, tC: C, tI: J };
}
// water: a quad wherever the land dips below the surface
function pool(H, N, WL) { const P = [], I = [], S = 2; for (let z = -72; z < 72; z += S) for (let x = -150; x < 150; x += S) { let lo = 1e9; for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) lo = Math.min(lo, H[(z + j + N / 2) * N + x + i + N / 2]); if (lo > WL + .03) continue; const o = P.length / 3; P.push(x, WL, z, x + S, WL, z, x, WL, z + S, x + S, WL, z + S); I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } return { wP: new Float32Array(P), wI: new Uint16Array(I) }; }
export function finish(r, WL) { Object.assign(r.a, plantTrunks(r.info, r.a), pool(r.a.H, 1024, WL)); return r; }
