// Lightning as camera-facing ribbons, rebuilt in place. Each bolt is a wandering main channel with forks.
import * as THREE from 'three';
export function createBolts(maxSeg = 900) {
  const V = maxSeg * 4, pa = new Float32Array(V * 3), pb = new Float32Array(V * 3), inf = new Float32Array(V * 3), idx = new Uint16Array(maxSeg * 6);
  for (let i = 0; i < maxSeg; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  const g = new THREE.BufferGeometry(), A = new THREE.BufferAttribute(pa, 3), B = new THREE.BufferAttribute(pb, 3), I = new THREE.BufferAttribute(inf, 3);
  g.setAttribute('position', A); g.setAttribute('b', B); g.setAttribute('k', I); g.setIndex(new THREE.BufferAttribute(idx, 1)); for (const x of [A, B, I]) x.setUsage(THREE.DynamicDrawUsage);
  const u = { uI: { value: 1 }, uW: { value: 1 }, uC: { value: new THREE.Color(.55, .72, 1) } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `attribute vec3 b,k; uniform float uW; varying vec2 q; varying float vI,vT;
      void main(){ vec4 p0=modelViewMatrix*vec4(position,1.), p1=modelViewMatrix*vec4(b,1.); bool e=mod(k.x,4.)>1.5; vec4 p=e?p1:p0; vec2 d=normalize(p1.xy/-p1.z-p0.xy/-p0.z+1e-6); float s=mod(k.x,2.)>.5?1.:-1.;
        float w=k.y*uW; float px=-p.z*.0016; vT=w/max(w,px); w=max(w,px)*9.; p.xy+=vec2(-d.y,d.x)*s*w+d*(e?1.:-1.)*w*.12; q=vec2(s,0.); vI=k.z; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform float uI; uniform vec3 uC; varying vec2 q; varying float vI,vT; void main(){ float x=abs(q.x); float core=exp(-x*x*420.)*14., mid=exp(-x*x*50.)*2.2, glow=pow(1.-x,3.)*.22; gl_FragColor=vec4((vec3(1.,1.02,1.1)*core+uC*(mid+glow))*uI*vI*mix(.5,1.,vT),0.); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; let n = 0;
  const seg = (ax, ay, az, bx, by, bz, w, i) => { if (n >= maxSeg) return; for (let c = 0; c < 4; c++) { const o = (n * 4 + c) * 3; pa[o] = ax; pa[o + 1] = ay; pa[o + 2] = az; pb[o] = bx; pb[o + 1] = by; pb[o + 2] = bz; inf[o] = c; inf[o + 1] = w; inf[o + 2] = i; } n++; };
  const R = () => Math.random() * 2 - 1, tmp = new Float32Array(129 * 3);
  function path(ax, ay, az, bx, by, bz, levels, rough, w, inten, forks) {
    const N = 1 << levels, P = forks ? tmp : new Float32Array((N + 1) * 3); P[0] = ax; P[1] = ay; P[2] = az; P[N * 3] = bx; P[N * 3 + 1] = by; P[N * 3 + 2] = bz; let amp = Math.hypot(bx - ax, by - ay, bz - az) * rough;
    for (let s = N; s > 1; s >>= 1, amp *= .54) for (let i = s >> 1; i < N; i += s) for (let c = 0; c < 3; c++) P[i * 3 + c] = (P[(i - (s >> 1)) * 3 + c] + P[(i + (s >> 1)) * 3 + c]) / 2 + R() * amp * (c === 1 ? .5 : 1);
    for (let i = 0; i < N; i++) { const t = i / N, k = forks ? 1 : 1 - t * .8; seg(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], P[i * 3 + 3], P[i * 3 + 4], P[i * 3 + 5], w * k, inten * (forks ? 1 : 1 - t * .7)); }
    for (let f = 0; f < forks; f++) { const i = (N * (.12 + .78 * Math.random())) | 0, L = Math.hypot(bx - ax, by - ay, bz - az) * (.1 + Math.random() * .2), x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = Math.random() * 6.283; path(x, y, z, x + Math.cos(a) * L * .8, Math.max(y - L * (.5 + Math.random() * .6), by), z + Math.sin(a) * L * .8, 4, .16, w * .45, inten * .5, 0); }
  }
  return { mesh, u, clear() { n = 0; }, path, commit() { g.setDrawRange(0, n * 6); for (const x of [A, B, I]) { x.clearUpdateRanges(); x.addUpdateRange(0, n * 12); x.needsUpdate = true; } mesh.visible = n > 0; } };
}
