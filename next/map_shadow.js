// One shadow picture of the whole map. Drawn into a spare copy over several frames and swapped in when it is ready, so nobody ever pays for it at once.
import * as THREE from 'three';
export function createShadow({ renderer, shared, mobile, quality }) {
  const W = mobile ? 2048 : 4096, H = mobile ? 1024 : 2048, mk = () => { const d = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; d.format = THREE.DepthFormat; const t = new THREE.WebGLRenderTarget(W, H, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); return { t, m: new THREE.Matrix4(), s: new THREE.Vector3() }; };
  const maps = mobile ? [mk()] : [mk(), mk()]; let live = 0, job = null, want = false, wait = 0; const sun = new THREE.Vector3(9, 9, 9);
  const scene = new THREE.Scene(), cam = new THREE.Camera(), uVP = { value: new THREE.Matrix4() }, parts = []; scene.matrixWorldAutoUpdate = false;
  const r = new THREE.Vector3(), u = new THREE.Vector3(), B = new THREE.Matrix4(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  // a box around the map as the sun sees it
  const aim = (q, s) => { r.set(s.z, 0, -s.x).normalize(); u.crossVectors(s, r).normalize(); const R = 158, lo = -R * s.y - 14 * u.y, hi = R * s.y + 24 * u.y, D = R * 1.05 + 26, cx = 0, cy = (lo + hi) / 2, hy = (hi - lo) / 2; const m = uVP.value; m.set(r.x / R, r.y / R, r.z / R, -cx / R, u.x / hy, u.y / hy, u.z / hy, -cy / hy, -s.x / D, -s.y / D, -s.z / D, 0, 0, 0, 0, 1); q.m.multiplyMatrices(bias, m); q.s.copy(s); q.ky = 1 / H; };
  const start = () => { want = false; const k = maps.length > 1 ? 1 - live : 0; job = { k, i: 0 }; sun.copy(shared.uSunDir.value); };
  const step = (n) => { const q = maps[job.k], o = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(q.t); if (!job.i) { aim(q, sun); renderer.clear(); } else aim(q, q.s.copy(sun)); for (const p of parts) p.visible = false; for (let c = 0; c < n && job.i < parts.length; c++) parts[job.i++].visible = true; renderer.render(scene, cam); renderer.setRenderTarget(o); renderer.autoClear = ac; if (job.i >= parts.length) { live = job.k; job = null; shared.uShadow.value = maps[live].t.depthTexture; shared.uShM.value.copy(maps[live].m); } };
  return {
    uVP, scene, cam, add(mesh) { mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; scene.add(mesh); parts.push(mesh); },
    // the drivers build the programs side by side while the page goes on
    async compile() { const o = renderer.getRenderTarget(); renderer.setRenderTarget(maps[0].t); const j = renderer.compileAsync(scene, cam); renderer.setRenderTarget(o); await j; },
    // draws it all now: only before the game starts
    now() { start(); step(1e9); shared.uShP.value.set(1, 1 / W, 1 / H, 0); },
    dirty(delay = 0) { want = true; wait = Math.max(wait, delay); },
    update(dt) { if (job) { step(mobile ? 2 : 3); return; } wait -= dt; const d = sun.dot(shared.uSunDir.value), turned = d < (mobile ? .9993 : .99998) && d > -.5; if (turned || (want && wait <= 0)) { start(); wait = 0; } },
    ready: () => !job && !want,
  };
}
