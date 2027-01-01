import * as THREE from 'three';
import { common, FOG, SKY_K, SKY_V, SUN_AZ, SKY_SUN_U } from './world_glsl.js';
import { createGrass } from './world_grass.js';
import { createSim } from './world_sim.js';
import { createCycle } from './world_cycle.js';

const SIZE = 1024, GLSL3 = THREE.GLSL3, rad = Math.PI / 180;
const fs3 = new THREE.BufferGeometry(); fs3.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

// ---- noise -----------------------------------------------------------------
function rng(s) { return () => { s = Math.imul(s ^ s >>> 15, 1 | s); s ^= s + Math.imul(s ^ s >>> 7, 61 | s); return ((s ^ s >>> 14) >>> 0) / 4294967296; }; }
function lattice(n, seed) { const r = rng(seed), g = new Float32Array(n * n * 2); for (let i = 0; i < n * n; i++) { const a = r() * 6.28318; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); } return g; }
function perlin(g, n, x, y) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, x0 = ((xi % n) + n) % n, y0 = ((yi % n) + n) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
  const d = (ix, iy, dx, dy) => { const k = (iy * n + ix) * 2; return g[k] * dx + g[k + 1] * dy; }; const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = d(x0, y0, fx, fy), b = d(x1, y0, fx - 1, fy), c = d(x0, y1, fx, fy - 1), e = d(x1, y1, fx - 1, fy - 1); return (a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v; }
// adds one octave of tileable gradient noise; the per-column work is done once
function octave(f, N, n, g, amp) {
  const X0 = new Int32Array(N), X1 = new Int32Array(N), FX = new Float32Array(N), UX = new Float32Array(N);
  for (let x = 0; x < N; x++) { const t = x / N * n, i = Math.floor(t), q = t - i; X0[x] = i % n * 2; X1[x] = (i + 1) % n * 2; FX[x] = q; UX[x] = q * q * q * (q * (q * 6 - 15) + 10); }
  for (let y = 0, o = 0; y < N; y++) { const t = y / N * n, i = Math.floor(t), q = t - i, q1 = q - 1, v = q * q * q * (q * (q * 6 - 15) + 10), a = i % n * n * 2, b = (i + 1) % n * n * 2;
    for (let x = 0; x < N; x++, o++) { const x0 = X0[x], x1 = X1[x], fx = FX[x], gx = fx - 1, u = UX[x];
      const p = g[a + x0] * fx + g[a + x0 + 1] * q, r = g[a + x1] * gx + g[a + x1 + 1] * q, s = g[b + x0] * fx + g[b + x0 + 1] * q1, w = g[b + x1] * gx + g[b + x1 + 1] * q1, k = p + (r - p) * u; f[o] += (k + (s + (w - s) * u - k) * v) * amp; } }
}
function makeNoise(mobile) { // tileable, 4 independent channels, mean .5
  const N = 512, out = new Uint8Array(N * N * 4), base = [3, 5, 4, 8], oct = [6, 4, 5, 6], f = new Float32Array(N * N);
  for (let c = 0; c < 4; c++) { f.fill(0); for (let o = 0; o < oct[c]; o++) { const n = base[c] << o; octave(f, N, n, lattice(n, 11 + c * 37 + o * 101), Math.pow(.52, o)); }
    let s2 = 0; for (let i = 0; i < f.length; i++) s2 += f[i] * f[i]; const k = .19 * 255 / Math.sqrt(s2 / f.length); for (let i = 0; i < f.length; i++) { const v = f[i] * k + 127.5; out[i * 4 + c] = v < 0 ? 0 : v > 255 ? 255 : v; } }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = mobile ? 2 : 4; t.needsUpdate = true; return t;
}
// ---- heights ---------------------------------------------------------------
// The land is smooth, so it is worked out every 4 m and filled in with a cubic curve.
function makeHeights(RES) {
  const g = [lattice(64, 5), lattice(64, 77), lattice(64, 303)], G = 4, M = SIZE / G + 3, A = new Float32Array(M * M), F = RES / (SIZE / G);
  const sx = Math.sin(SUN_AZ * rad), sz = -Math.cos(SUN_AZ * rad);
  const at = (x, z) => { const r = Math.sqrt(x * x + z * z);
    let h = perlin(g[0], 64, x / 150 + 20.52, z / 150 + 53.32) * 15 + perlin(g[1], 64, x / 62 + 23.31, z / 62 + 41.49) * 4.6 + perlin(g[2], 64, x / 27, z / 27) * .75;
    const s = Math.max(0, Math.min(1, (r - 170) / 300)); if (s > 0) { const along = (x * sx + z * sz) / Math.max(r, 1); h += s * s * (3 - 2 * s) * (30 - 22 * Math.max(0, along) + perlin(g[0], 64, x / 210 + 31, z / 210 + 17) * 46); } // the land opens up towards the sun and rises to the sides
    return h + Math.exp(-r * r / 1800) * 1.2; }; // start on a gentle rise
  const o = at(0, 0); for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++) A[k++] = at((i - 1) * G - SIZE / 2, (j - 1) * G - SIZE / 2) - o;
  const W = []; for (let p = 0; p < F; p++) { const t = p / F, t2 = t * t, t3 = t2 * t; W.push([(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2]); }
  const B = new Float32Array(M * RES), H = new Float32Array(RES * RES);
  for (let j = 0; j < M; j++) for (let i = 0; i < RES; i++) { const c = (i / F | 0) + j * M, w = W[i % F]; B[j * RES + i] = A[c] * w[0] + A[c + 1] * w[1] + A[c + 2] * w[2] + (c + 3 < A.length ? A[c + 3] : A[c + 2]) * w[3]; }
  for (let j = 0; j < RES; j++) { const c = (j / F | 0) * RES, w = W[j % F], w0 = w[0], w1 = w[1], w2 = w[2], w3 = w[3], e = Math.min(c + 3 * RES, (M - 1) * RES), q = j * RES; for (let i = 0; i < RES; i++) H[q + i] = B[c + i] * w0 + B[c + RES + i] * w1 + B[c + 2 * RES + i] * w2 + B[e + i] * w3; }
  return H;
}
// half floats: they filter and work everywhere, phones included
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
function half(v) { f32[0] = v; const b = u32[0], e = (b >>> 23 & 255) - 112; return e <= 0 ? 0 : (b >>> 16 & 32768) | e << 10 | (b >>> 13 & 1023); }
// decoded off the main thread where the browser can
const loadImage = async (url) => { try { const b = await (await fetch(url)).blob(), m = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(m); t.flipY = false; t.needsUpdate = true; return t; } catch { const t = await new THREE.TextureLoader().loadAsync(url); t.flipY = false; t.needsUpdate = true; return t; } };

export async function createWorld({ renderer, camera, quality = 2, mobile = false }) {
  renderer.extensions.get('EXT_color_buffer_float'); renderer.extensions.get('EXT_color_buffer_half_float');
  const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = true;
  const base = new URL('../assets/world/', import.meta.url).href, small = mobile || renderer.capabilities.maxTextureSize < 8192, skyFile = loadImage(base + (small ? 'sky_m.jpg' : 'sky.jpg')), envFile = fetch(base + 'env.bin').then(r => r.arrayBuffer());
  const t0 = performance.now(), RES = mobile ? 512 : 1024, TX = SIZE / RES, COMMON = common({ hres: RES, lite: mobile });
  const noise = makeNoise(mobile), H = makeHeights(RES), hd = new Uint16Array(RES * RES * 4), sc = .5 / TX;
  for (let j = 0, k = 0; j < RES; j++) { const up = j > 0 ? -RES : 0, dn = j < RES - 1 ? RES : 0; for (let i = 0; i < RES; i++, k++) { hd[k * 4] = half(H[k]); hd[k * 4 + 1] = half((H[i < RES - 1 ? k + 1 : k] - H[i > 0 ? k - 1 : k]) * sc); hd[k * 4 + 2] = half((H[k + dn] - H[k + up]) * sc); } }
  const ht = new THREE.DataTexture(hd, RES, RES, THREE.RGBAFormat, THREE.HalfFloatType); ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.needsUpdate = true;
  const lim = RES - 1.001, height = (x, z) => { let u = (x + SIZE / 2) / TX, v = (z + SIZE / 2) / TX; u = u < 0 ? 0 : u > lim ? lim : u; v = v < 0 ? 0 : v > lim ? lim : v; const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * RES + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + RES] * (1 - a) + H[k + RES + 1] * a) * b; };

  const el = 11.5 * rad, sunDir = new THREE.Vector3(Math.sin(SUN_AZ * rad) * Math.cos(el), Math.sin(el), -Math.cos(SUN_AZ * rad) * Math.cos(el));
  const sunColor = new THREE.Color(4.5, 3.05, 1.50);
  const V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const lights = Array.from({ length: 4 }, () => ({ pos: new THREE.Vector3(), color: new THREE.Color(0, 0, 0), radius: 12 }));
  const shared = { uTime: { value: 0 }, uFlash: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSunDir: { value: sunDir }, uSunCol: { value: sunColor }, uAmb: { value: new THREE.Color(.54, .62, .76) }, uHeight: { value: ht }, uNoise: { value: noise }, uSimA: { value: null }, uSimB: { value: null }, uWin: { value: new THREE.Vector4(0, 0, 1 / (mobile ? 40 : 80), mobile ? 40 : 80) }, uLPos: { value: V4(4) }, uLCol: { value: lights.map(l => l.color) }, uShock: { value: V4(3) }, uNight: { value: 0 }, uHaze: { value: [new THREE.Vector4(.44, .50, .62, 1), new THREE.Vector4(.30, .27, .20, 0), new THREE.Vector4(1.15, .62, .20, 0), new THREE.Vector4(2.3, .95, .15, 0)] } };
  const setupMs = performance.now() - t0;
  const sim = createSim({ renderer, noise, shared, mobile });
  const grass = createGrass({ scene, shared, height, quality, C: COMMON, mobile });

  // ---- ground: chunked, culled by three --------------------------------------
  const ground = new THREE.RawShaderMaterial({ glslVersion: GLSL3, uniforms: { ...shared }, vertexShader: `${COMMON}
    uniform mat4 viewMatrix,projectionMatrix; in vec3 position; out vec3 vP; out vec3 vN;
    void main(){ vec2 p=position.xz; vec4 t=terrain(p); vP=vec3(p.x,t.x-.05+position.y,p.y); vN=vec3(-t.y,1.,-t.z); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${COMMON} in vec3 vP; in vec3 vN; layout(location=0) out vec4 o;
    void main(){ vec2 p=vP.xz; vec3 N=normalize(vN); vec3 V=vP-uCam; float d=length(V); V/=d;
      vec4 n1=texture(uNoise,p/74.), n2=texture(uNoise,p/19.);
#ifdef LITE
      const float NEAR=1.5; float far=smoothstep(7.,38.,d), vf=smoothstep(160.,520.,d); float tuft=texture(uNoise,p/3.1).a, tex=mix(tuft,.5,smoothstep(18.,70.,d)*.75);
#else
      const float NEAR=.85; float far=smoothstep(12.,105.,d), vf=smoothstep(160.,520.,d); float tuft=texture(uNoise,p/3.1).a, tex=mix(mix(tuft,texture(uNoise,p/11.).a,.6),.5,smoothstep(40.,150.,d)*.9);
#endif
      // mip-mapped versions of the wind and cloud fields: at a grazing angle the raw ones sparkle
      vec2 gq=p-WIND*uTime*8.5; float gust=smoothstep(.40,.72,texture(uNoise,vec2(dot(gq,WIND)*1.7,dot(gq,vec2(-WIND.y,WIND.x))*.75)/105.).g), sh=mix(.34,1.,smoothstep(.36,.56,texture(uNoise,(p-WIND*uTime*5.)/520.).r));
      vec3 near=patchColor(n1.r,n2.r)*vec3(.34,.40,.34)*(.6+.7*tuft)*NEAR, alb=mix(near,canopy(n1,n2,texture(uNoise,p/330.).r,vf,tex,gust),far); float burn=0.,heat=0.;
      vec2 u=(p-uWin.xy)*uWin.z; if(all(greaterThan(u,vec2(.01)))&&all(lessThan(u,vec2(.99)))){ vec4 b=texture(uSimB,u); burn=b.x; heat=b.y; alb=mix(alb,alb*.8+vec3(.01,.008,.003),b.z*.5); }
      alb=mix(alb,vec3(.013,.0105,.009)*(.4+tuft),smoothstep(.05,.75,burn+(tuft-.5)*.5*step(.01,burn))*.97);
      float nl=max(dot(N,uSunDir)*.62+.38,0.), back=pow(max(dot(V,uSunDir),0.),5.);
      vec3 c=alb*(uAmb*(.55+.45*N.y)*mix(.7,.86,far)+uSunCol*sh*nl*.62)+alb*vec3(1.15,1.12,.55)*uSunCol*sh*(back*1.0+.10)*far*(1.-burn);
      c+=alb*spellLight(vP,N)*2.6+alb*uFlash*vec3(3.2,3.9,5.6);
      if(burn>.02||heat>.01){ vec2 pr=mat2(.77,.64,-.64,.77)*p; float e1=texture(uNoise,pr/1.63).a, e2=texture(uNoise,pr/.47+.3).g, e3=texture(uNoise,pr/5.9).b; c+=uAmb*burn*.045*smoothstep(.50,.78,e2)*smoothstep(.40,.62,e3); float vein=smoothstep(.10,.0,abs(e1-.5)-.03*e2)*smoothstep(.38,.64,e3*.6+e2*.4); c+=mix(vec3(1.5,.13,.006),vec3(8.5,2.,.16),vein*vein)*(vein*.95+.05)*heat*smoothstep(.2,.7,burn); }
      o=vec4(applyFog(c,vP),1.); }` });
  const C = 8, S = 128, cells = mobile ? 24 : 32;
  for (let a = 0; a < C; a++) for (let b = 0; b < C; b++) {
    const P = [], I = [], x0 = a * S - 512, z0 = b * S - 512; let lo = 1e9, hi = -1e9;
    for (let j = 0; j <= cells; j++) for (let i = 0; i <= cells; i++) { const x = x0 + i * S / cells, z = z0 + j * S / cells; P.push(x, 0, z); const h = height(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const k = j * (cells + 1) + i; I.push(k, k + cells + 1, k + 1, k + 1, k + cells + 1, k + cells + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + S / 2, (lo + hi) / 2, z0 + S / 2), Math.hypot(S * .71, (hi - lo) / 2 + 2));
    const m = new THREE.Mesh(g, ground); m.renderOrder = 10; m.matrixAutoUpdate = false; scene.add(m);
  }
  // ---- far ridges: one ring mesh, several layers fading into the haze ----------
  { const P = [], K = [], I = [], seg = 420, L = [[560, 20, 26, 9], [900, 46, 34, 7], [1600, 74, 90, 6], [2600, 130, 190, 5], [4200, 190, 400, 4]]; const gs = [];
    L.forEach(([R, b, amp, f], li) => { const rows = 6, seg = li < 2 ? 300 : mobile ? 600 : 1300; const o = P.length / 3; for (let i = 0; i <= seg; i++) { const a = i / seg * 6.28318, s = Math.sin(a), c = -Math.cos(a); let d = ((a / rad - SUN_AZ + 540) % 360) - 180; const open = .30 + .70 * Math.min(1, Math.abs(d) / 75); // keep the sun's gap low
        let n = 0, am = 1, q = f; const cx = a / 6.28318; for (let k = 0; k < (li < 2 ? 3 : 6); k++) { const m = q * 4, w = perlin(gs[li * 6 + k] ||= lattice(m, 900 + li * 31 + k), m, cx * m, .5); n += (li > 1 ? .42 - Math.abs(w) * 1.7 : w) * am; am *= .54; q *= 2; }
        const h = Math.max(4, (b + n * amp) * open);
        for (let r = 0; r < rows; r++) { const t = r / (rows - 1), rr = R - h * 2.2 * (1 - t); P.push(s * rr, -22 + (h + 22) * t * (2 - t), c * rr); K.push(li); } }
      for (let i = 0; i < seg; i++) for (let r = 0; r < rows - 1; r++) { const k = o + i * rows + r; I.push(k, k + 1, k + rows, k + rows, k + 1, k + rows + 1); } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('layer', new THREE.Float32BufferAttribute(K, 1)); geo.setIndex(I); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.RawShaderMaterial({ glslVersion: GLSL3, side: THREE.DoubleSide, uniforms: { ...shared }, vertexShader: `${COMMON} uniform mat4 viewMatrix,projectionMatrix; in vec3 position,normal; in float layer; out vec3 vP,vN; out float vL; void main(){ vP=position; vN=normal; vL=layer; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: `${COMMON} in vec3 vP,vN; in float vL; layout(location=0) out vec4 o; void main(){ vec3 N=normalize(vN); if(N.y<0.)N=-N; float n=texture(uNoise,vP.xz/260.+vP.y/90.).r, f=texture(uNoise,vP.xz/60.+vP.y/30.).a;
        vec3 alb=mix(patchColor(n,f)*1.1,vec3(.055,.065,.050),clamp(vL*.35,0.,.8))*(.75+.5*f); vec3 c=alb*(uAmb*.8+uSunCol*max(dot(N,uSunDir)*.6+.4,0.)*.6)+alb*uFlash*vec3(1.6,2.,2.8); o=vec4(applyFog(c,vP),1.); }` }));
    m.renderOrder = 11; m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); }

  // ---- sky ---------------------------------------------------------------------
  const skyTex = await skyFile; skyTex.colorSpace = THREE.NoColorSpace; skyTex.wrapS = THREE.RepeatWrapping; skyTex.minFilter = skyTex.magFilter = THREE.LinearFilter; skyTex.generateMipmaps = false;
  const inv = new THREE.Matrix4();
  const moon = new THREE.Vector3(0, .5, -1).normalize(), skyU = { uSky: { value: skyTex }, uSky2: { value: skyTex }, uInv: { value: inv }, uMoon: { value: moon }, uSkyA: { value: new THREE.Vector4(SUN_AZ * rad, 1, 1, 0) }, uSkyB: { value: new THREE.Vector4(SUN_AZ * rad, 1, 1, 0) }, uGlowA: { value: new THREE.Color(.55, .28, .07) }, uGlowB: { value: new THREE.Color(2.6, 1.35, .42) } };
  const sky = new THREE.Mesh(fs3, new THREE.RawShaderMaterial({ glslVersion: GLSL3, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: { ...shared, ...skyU },
    vertexShader: `precision highp float; in vec3 position; uniform mat4 uInv; uniform vec3 uCam; out vec3 vD; void main(){ gl_Position=vec4(position.xy,1.,1.); vec4 a=uInv*vec4(position.xy,1.,1.); vD=a.xyz/a.w-uCam; }`,
    fragmentShader: `precision highp float; precision highp int; precision highp sampler2D; in vec3 vD; layout(location=0) out vec4 o; uniform sampler2D uSky,uSky2,uNoise; uniform vec3 uSunDir,uCam,uMoon,uGlowA,uGlowB; uniform vec4 uSkyA,uSkyB; uniform float uTime,uFlash,uNight;
    ${FOG}
    vec3 dec(vec3 c){ c*=c*pow(c,vec3(.2)); return ${SKY_K.toFixed(1)}*c/(1.0005-c); }
    vec3 hash3(vec2 p){ uvec3 v=uvec3(uint(int(p.x)+9000),uint(int(p.y)+9000),7u); v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return vec3(v>>8u)/16777216.; }
    void main(){ vec3 d=normalize(vD); float az=atan(d.x,-d.z), e=asin(clamp(d.y,-1.,1.));
      vec2 u=vec2(${SKY_SUN_U.toFixed(6)}+(az-uSkyA.x)/6.2831853, (.5-max(e,.006)/3.14159265)/${SKY_V.toFixed(6)});
      float mu=dot(d,uSunDir); vec2 w=textureLod(uNoise,d.xz/(d.y+.35)*.22+.3,0.).rg-.5;
      float k=smoothstep(.05,.45,e)*(1.-smoothstep(.95,.995,mu)); vec2 fl=(vec2(.022,.0)+w*vec2(.014,.02))*k/max(cos(e),.25);
      float t=uTime/46., a=fract(t), b=fract(t+.5), m=abs(a*2.-1.); vec2 f1=fl*(a-.5), f2=fl*(b-.5);
      vec3 c=mix(dec(texture(uSky,u-f1*uSkyA.z).rgb),dec(texture(uSky,u-f2*uSkyA.z).rgb),m)*uSkyA.y;
      if(uSkyA.w>0.){ vec2 u2=vec2(u.x+(uSkyA.x-uSkyB.x)/6.2831853,u.y); vec3 c2=mix(dec(textureLod(uSky2,u2-f1*uSkyB.z,0.).rgb),dec(textureLod(uSky2,u2-f2*uSkyB.z,0.).rgb),m)*uSkyB.y; c=mix(c,c2,uSkyA.w); }
      c=mix(hazeColor(d),c,smoothstep(-.005,.085,d.y)*.92+.08*step(.0,d.y));
      // warm glow around the hidden sun
      float g=max(mu,0.); float g8=pow(g,24.); c+=uGlowA*g8+uGlowB*pow(g,420.);
      if(uNight>.3){ // stars that stay sharp at any resolution, and the moon
        float nk=smoothstep(.45,1.,uNight), mm=dot(d,uMoon); vec3 ad=abs(d); vec2 q=ad.y>.62?d.xz/d.y:ad.x>ad.z?d.zy/d.x+7.:d.xy/d.z+19.; q*=58.; vec2 id=floor(q); vec3 h=hash3(id);
        if(h.z>.60){ vec2 r=q-id-.2-.6*h.xy; float px=length(fwidth(vD/length(vD)))*58., s=max(.030,px*.55), br=pow((h.z-.6)*2.5,7.)*5.+.16; float tw=.72+.28*sin(uTime*(2.+h.x*5.)+h.y*60.); c+=vec3(.85+.3*h.x,.95,1.15-.3*h.x)*br*tw*exp(-dot(r,r)/(s*s))*min(1.,.0016/(s*s))*nk*smoothstep(.03,.30,d.y)*(1.-smoothstep(.97,.995,mm)); }
        vec3 mr=normalize(cross(vec3(0.,1.,0.),uMoon)), mv=cross(uMoon,mr); vec2 mp=vec2(dot(d,mr),dot(d,mv))/.0235; float r2=dot(mp,mp);
        if(mm>0.&&r2<1.35){ float disc=smoothstep(1.,.93,r2), z=sqrt(max(0.,1.-r2)); float mar=textureLod(uNoise,mp*.085+.37,1.).r*.75+textureLod(uNoise,mp*.24+.11,1.).b*.25, cr=textureLod(uNoise,mp*.46,1.).a; vec3 mc=vec3(1.,.97,.90)*(1.25+.55*z)*mix(.50,1.,smoothstep(.42,.58,mar))*(.86+.28*cr); c=mix(c,mc*1.35,disc*nk); }
        float mg=max(mm,0.); c+=vec3(.10,.15,.25)*(pow(mg,60.)*.35+pow(mg,900.)*1.1)*nk; }
      c=mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.12)*.84; float cl=dot(c,vec3(.33)); c+=uFlash*vec3(1.5,1.9,3.1)*(.25+smoothstep(.3,1.6,cl))*(.35+.65*smoothstep(.0,.5,d.y));
      float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); c*=1.+(n-.5)*.014; c+=(n-.5)*.0012*uNight;
      o=vec4(c,1.); }` }));
  sky.renderOrder = 20; sky.frustumCulled = false; sky.matrixAutoUpdate = false; scene.add(sky);

  // ---- environment for the viewmodel ---------------------------------------------
  // filtered ahead of time (tools/env_bake.html), which saves half a second of start-up
  const envMap = new THREE.DataTexture(new Uint16Array(await envFile), 336, 256, THREE.RGBAFormat, THREE.HalfFloatType, THREE.CubeUVReflectionMapping); envMap.minFilter = envMap.magFilter = THREE.LinearFilter; envMap.colorSpace = THREE.LinearSRGBColorSpace; envMap.needsUpdate = true;

  // ---- drifting seeds and dust ------------------------------------------------------
  const MN = mobile ? 140 : 420, mp = new Float32Array(MN * 4); { const r = rng(4242); for (let i = 0; i < MN * 4; i++) mp[i] = r(); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 4));
  const motes = new THREE.Points(mg, new THREE.RawShaderMaterial({ glslVersion: GLSL3, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...shared, uPx: { value: 1000 } }, vertexShader: `${COMMON} uniform mat4 viewMatrix,projectionMatrix; uniform float uPx; in vec4 position; out vec4 vK; out float vT;
    void main(){ vec3 B=vec3(26.,5.5,26.); vec3 p=position.xyz*B; p.xz+=WIND*uTime*(.9+position.w*1.1); p.y+=sin(uTime*(.3+position.w*.5)+position.x*40.)*.6+uTime*.05; p.x+=sin(uTime*.6+position.z*50.)*.35;
      vec3 c=uCam-B*.5; c.y=uCam.y-1.8; vec3 q=mod(p-c,B)+c; float d=length(q-uCam); vec3 V=(q-uCam)/d; float back=pow(max(dot(V,uSunDir),0.),3.);
      float big=step(.86,position.w); float s=mix(.007,.022,big); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); gl_PointSize=clamp(s*uPx/gl_Position.w,1.6,26.);
      float edge=smoothstep(.5,1.4,d)*(1.-smoothstep(9.,13.,d)); vec3 col=(uSunCol*(.10+back*1.5)+uAmb*.25+spellLight(q,-V)*.6)*cloudShade(q.xz); vK=vec4(col,mix(.55,.8,big))*edge; vT=big;
      if(uNight>.35&&position.w<.52){ float ph=uTime*(.55+position.w*2.)+position.x*60.; float on=smoothstep(.0,.65,sin(ph)*.5+.5*sin(ph*.37+position.z*30.))*smoothstep(.35,.8,uNight); vec3 fq=q; fq.y=mix(q.y,terrain(q.xz).x+.25+1.1*fract(position.y*7.),.75); gl_Position=projectionMatrix*viewMatrix*vec4(fq,1.); gl_PointSize=clamp(.085*uPx/gl_Position.w,2.5,46.); vK=vec4(vec3(1.5,1.9,.35)*on*edge*2.2,0.); vT=-1.; } }`,
    fragmentShader: `precision highp float; in vec4 vK; in float vT; layout(location=0) out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; if(vT<-.5){ float core=exp(-r*40.)*1.6+exp(-r*5.)*.16*(1.-r); o=vec4(vK.rgb*core,0.); return; } float a=atan(q.y,q.x); float f=mix(exp(-r*3.5),exp(-r*16.)+.34*(1.-r)*(.5+.5*cos(a*9.)),vT); o=vec4(vK.rgb*f*vK.a,vK.a*f*.35); }` }));
  motes.renderOrder = 30; motes.frustumCulled = false; scene.add(motes);

  const skies = [skyTex], golden = sunDir.clone(); let wanted = null, ready = false, asked = 0;
  const world = {
    scene, height, sunDir, sunColor, envMap, lights, flash: 0, fogGLSL: FOG, shared, stats: grass.stats, setupMs, simRadius: mobile ? 20 : 40,
    fogUniforms: { uSunDir: shared.uSunDir, uCam: shared.uCam, uHaze: shared.uHaze },
    timeOfDay: .65, night: 0, envTint: new THREE.Color(1, 1, 1), envIntensity: 1, cycling: false,
    // switches the day and night cycle; the extra skies are fetched, decoded and uploaded before it starts
    setCycle(on) {
      if (!on) { asked++; world.cycling = false; if (ready) { cycle.apply(cycle.GOLDEN, skies); sunDir.copy(golden); } return Promise.resolve(); }
      wanted ||= (async () => { const end = small ? '_m.jpg' : '.jpg'; for (const n of ['day', 'dusk', 'night']) { const t = await loadImage(base + 'sky_' + n + end); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; renderer.initTexture(t); skies.push(t); await new Promise(r => requestAnimationFrame(r)); } ready = true; })().catch(e => { wanted = null; skies.length = 1; throw e; });
      const mine = ++asked; return wanted.then(() => { if (mine === asked) world.cycling = true; });
    },
    impulse({ x, z, radius = 3, strength = 1, dx = 0, dz = 0 }) { if (radius >= 3) { sim.shock(x, z, strength); sim.push(x, z, radius * .8, strength * 14, dx, dz, Math.max(0, Math.min(1, strength - 1))); } else sim.push(x, z, radius, strength * 6, dx, dz, 0); },
    walkers: sim.walkers,
    wake(w) { sim.wake(w.x, w.z, w.height, w.dx, w.dz, w.radius, w.strength); },
    burn({ x, z, radius = 2, amount = 1, heat = 1 }) { sim.burn(x, z, radius, amount, heat); },
    update(dt, time, pos, vel, onGround = true) {
      if (world.cycling) cycle.apply(world.timeOfDay, skies);
      shared.uTime.value = time; shared.uFlash.value = world.flash; for (let i = 0; i < 4; i++) { const l = lights[i], c = l.color; shared.uLPos.value[i].set(l.pos.x, l.pos.y, l.pos.z, c.r + c.g + c.b > .001 ? l.radius : 0); }
      sim.step(dt, pos, vel, onGround);
      camera.updateMatrixWorld(); const e = camera.matrixWorld.elements; shared.uCam.value.set(e[12], e[13], e[14]); inv.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
      renderer.getDrawingBufferSize(tmp2); motes.material.uniforms.uPx.value = tmp2.y * camera.projectionMatrix.elements[5] * .5; grass.update(camera);
    },
    setQuality(q) { grass.setQuality(q); if (mobile) { sim.alloc(q < 2 ? 256 : 384); mg.setDrawRange(0, [60, 90, 140, 140][q]); } else { sim.alloc(q === 0 ? 512 : q === 1 ? 768 : 1024); mg.setDrawRange(0, [120, 240, 420, 420][q]); } },
  };
  const cycle = createCycle({ shared, skyU, world, moon });
  const tmp2 = new THREE.Vector2(); if (quality < 2) world.setQuality(quality);
  return world;
}
