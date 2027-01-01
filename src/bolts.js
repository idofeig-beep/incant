// Lightning as camera-facing ribbons, rebuilt in place. Each bolt is a wandering main channel with forks.
import * as THREE from 'three';
export function createBolts(maxSeg = 900) {
  const V = maxSeg * 4, pa = new Float32Array(V * 3), pb = new Float32Array(V * 3), inf = new Float32Array(V * 3), idx = new Uint16Array(maxSeg * 6);
  for (let i = 0; i < maxSeg; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  const g = new THREE.BufferGeometry(), A = new THREE.BufferAttribute(pa, 3), B = new THREE.BufferAttribute(pb, 3), I = new THREE.BufferAttribute(inf, 3);
  g.setAttribute('position', A); g.setAttribute('b', B); g.setAttribute('k', I); g.setIndex(new THREE.BufferAttribute(idx, 1)); for (const x of [A, B, I]) x.setUsage(THREE.DynamicDrawUsage);
  // uHead: how far the channel has grown from the cloud (0..1). uHeat: 1 white hot, 0 a dying ember-violet trace.
  const u = { uI: { value: 1 }, uW: { value: 1 }, uHead: { value: 1 }, uHeat: { value: 1 }, uC: { value: new THREE.Color(.46, .52, 1) } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `attribute vec3 b,k; uniform float uW; varying float vX,vI,vT,vP; const float G=7.;
      void main(){ vec4 p0=modelViewMatrix*vec4(position,1.), p1=modelViewMatrix*vec4(b,1.); float c=floor(k.x); vP=fract(k.x)/.98; bool e=c>1.5; vec4 p=e?p1:p0; vec2 d=p1.xy/-p1.z-p0.xy/-p0.z; float l=length(d); d=l>1e-6?d/l:vec2(0.,1.); float s=mod(c,2.)>.5?1.:-1.;
        float w=k.y*uW, px=-p.z*.001; vT=min(1.,w/px); w=max(w,px)*G; p.xy+=vec2(-d.y,d.x)*s*w+d*(e?1.:-1.)*w*.06; vX=s*G; vI=k.z; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform float uI,uHead,uHeat; uniform vec3 uC; varying float vX,vI,vT,vP; void main(){ if(vP>uHead) discard; float x=abs(vX); float core=smoothstep(1.15,.35,x), sheath=exp(-x*x*.42), halo=max(0.,1.-x/7.); halo*=halo*halo;
      float tip=uHead<1.?1.+2.5*smoothstep(uHead-.06,uHead,vP):1.; vec3 hot=mix(vec3(1.5,.55,.95),vec3(7.,7.4,9.),uHeat); gl_FragColor=vec4((hot*core+uC*sheath*mix(.5,2.1,uHeat)+uC*halo*.22)*uI*vI*vT*tip,0.); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; let n = 0;
  const seg = (ax, ay, az, bx, by, bz, w, i, p0 = 0, p1 = 0) => { if (n >= maxSeg) return; for (let c = 0; c < 4; c++) { const o = (n * 4 + c) * 3; pa[o] = ax; pa[o + 1] = ay; pa[o + 2] = az; pb[o] = bx; pb[o + 1] = by; pb[o + 2] = bz; inf[o] = c + Math.min(.979, c > 1 ? p1 : p0) * .98; inf[o + 1] = w; inf[o + 2] = i; } n++; };
  const R = () => Math.random() * 2 - 1, line = Array.from({ length: 5 }, () => new Float32Array(257 * 3));
  // midpoint displacement gives the kinks at every scale; forks leave downward and outward, and fork again, thinner each time
  function path(ax, ay, az, bx, by, bz, levels, rough, w, inten, forks = 0, depth = 0, p0 = 0, p1 = 1) {
    const N = 1 << levels, P = line[depth], L = Math.hypot(bx - ax, by - ay, bz - az); P[0] = ax; P[1] = ay; P[2] = az; P[N * 3] = bx; P[N * 3 + 1] = by; P[N * 3 + 2] = bz; let amp = L * rough;
    for (let s = N; s > 1; s >>= 1, amp *= .56) for (let i = s >> 1; i < N; i += s) for (let c = 0; c < 3; c++) P[i * 3 + c] = (P[(i - (s >> 1)) * 3 + c] + P[(i + (s >> 1)) * 3 + c]) / 2 + R() * amp * (c === 1 ? .45 : 1);
    for (let i = 0; i < N; i++) { const t = i / N, k = depth ? 1 - t * .85 : 1; seg(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], P[i * 3 + 3], P[i * 3 + 4], P[i * 3 + 5], w * k * (.85 + Math.random() * .3), inten * (depth ? 1 - t * .8 : 1), p0 + (p1 - p0) * t, p0 + (p1 - p0) * (i + 1) / N); }
    if (depth >= 3) return;
    for (let f = 0; f < forks; f++) { const t = (f + .25 + Math.random() * .6) / forks * .9, i = (N * t) | 0, l = L * (depth ? .28 + Math.random() * .3 : .16 + Math.random() * .24 * (1.25 - t)), x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = Math.random() * 6.283, out = l * (.45 + Math.random() * .4); path(x, y, z, x + Math.cos(a) * out, y - l * (.5 + Math.random() * .45), z + Math.sin(a) * out, Math.max(3, levels - 2), rough * 1.25, w * .5, inten * (.5 + Math.random() * .35), depth ? 1 + (Math.random() * 2 | 0) : 3, depth + 1, p0 + (p1 - p0) * t, Math.min(1, p0 + (p1 - p0) * t + .22)); }
  }
  return { mesh, u, clear() { n = 0; }, path, commit() { g.setDrawRange(0, n * 6); for (const x of [A, B, I]) { x.clearUpdateRanges(); x.addUpdateRange(0, n * 12); x.needsUpdate = true; } mesh.visible = n > 0; } };
}
