import * as THREE from 'three';
import { COMMON, FOG, SKY_K, SKY_V, SUN_AZ, SKY_SUN_U } from './world_glsl.js';
import { createGrass } from './world_grass.js';
import { createSim } from './world_sim.js';

const SIZE = 1024, GLSL3 = THREE.GLSL3, rad = Math.PI / 180;
const fs3 = new THREE.BufferGeometry(); fs3.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

// ---- noise -----------------------------------------------------------------
function rng(s) { return () => { s = Math.imul(s ^ s >>> 15, 1 | s); s ^= s + Math.imul(s ^ s >>> 7, 61 | s); return ((s ^ s >>> 14) >>> 0) / 4294967296; }; }
function lattice(n, seed) { const r = rng(seed), g = new Float32Array(n * n * 2); for (let i = 0; i < n * n; i++) { const a = r() * 6.28318; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); } return g; }
function perlin(g, n, x, y) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, x0 = ((xi % n) + n) % n, y0 = ((yi % n) + n) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
  const d = (ix, iy, dx, dy) => { const k = (iy * n + ix) * 2; return g[k] * dx + g[k + 1] * dy; }; const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = d(x0, y0, fx, fy), b = d(x1, y0, fx - 1, fy), c = d(x0, y1, fx, fy - 1), e = d(x1, y1, fx - 1, fy - 1); return (a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v; }
function makeNoise(renderer) { // tileable, 4 independent channels, mean .5
  const N = 512, out = new Uint8Array(N * N * 4), base = [3, 5, 4, 8], oct = [6, 4, 5, 6];
  for (let c = 0; c < 4; c++) { const f = new Float32Array(N * N); let mx = 0;
    for (let o = 0; o < oct[c]; o++) { const n = base[c] << o, g = lattice(n, 11 + c * 37 + o * 101), a = Math.pow(.52, o); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f[y * N + x] += perlin(g, n, x / N * n, y / N * n) * a; }
    let s2 = 0; for (const v of f) s2 += v * v; const k = .19 / Math.sqrt(s2 / f.length); for (let i = 0; i < f.length; i++) out[i * 4 + c] = Math.max(0, Math.min(255, (f[i] * k + .5) * 255)); }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// ---- heights ---------------------------------------------------------------
function makeHeights() {
  const g = [lattice(64, 5), lattice(64, 77), lattice(64, 303)], H = new Float32Array(SIZE * SIZE);
  const sx = Math.sin(SUN_AZ * rad), sz = -Math.cos(SUN_AZ * rad);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const x = i - SIZE / 2, z = j - SIZE / 2, r = Math.hypot(x, z);
    let h = perlin(g[0], 64, x / 150 + 20.52, z / 150 + 53.32) * 15 + perlin(g[1], 64, x / 62 + 23.31, z / 62 + 41.49) * 4.6 + perlin(g[2], 64, x / 27, z / 27) * .75;
    const along = (x * sx + z * sz) / Math.max(r, 1); // the land opens up towards the sun and rises to the sides
    const s = Math.max(0, Math.min(1, (r - 170) / 300)); h += s * s * (3 - 2 * s) * (30 - 22 * Math.max(0, along) + perlin(g[0], 64, x / 210 + 31, z / 210 + 17) * 46);
    const k = Math.exp(-r * r / 1800); h += k * 1.2; // start on a gentle rise
    H[j * SIZE + i] = h;
  }
  const o = H[SIZE / 2 * SIZE + SIZE / 2]; for (let i = 0; i < H.length; i++) H[i] -= o; return H;
}

export async function createWorld({ renderer, camera, quality = 2 }) {
  renderer.extensions.get('OES_texture_float_linear'); renderer.extensions.get('EXT_color_buffer_float'); renderer.extensions.get('EXT_color_buffer_half_float');
  const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = true;
  const base = new URL('../assets/world/', import.meta.url).href, TL = new THREE.TextureLoader();
  const noise = makeNoise(renderer), H = makeHeights();
  const hd = new Float32Array(SIZE * SIZE * 4);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) { const k = j * SIZE + i, a = H[j * SIZE + Math.min(SIZE - 1, i + 1)], b = H[j * SIZE + Math.max(0, i - 1)], c = H[Math.min(SIZE - 1, j + 1) * SIZE + i], d = H[Math.max(0, j - 1) * SIZE + i]; hd[k * 4] = H[k]; hd[k * 4 + 1] = (a - b) / 2; hd[k * 4 + 2] = (c - d) / 2; hd[k * 4 + 3] = Math.max(-1, Math.min(1, (a + b + c + d - 4 * H[k]) * 8)); }
  const ht = new THREE.DataTexture(hd, SIZE, SIZE, THREE.RGBAFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.needsUpdate = true;
  const height = (x, z) => { let u = x + SIZE / 2, v = z + SIZE / 2; u = u < 0 ? 0 : u > SIZE - 1.001 ? SIZE - 1.001 : u; v = v < 0 ? 0 : v > SIZE - 1.001 ? SIZE - 1.001 : v; const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * SIZE + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + SIZE] * (1 - a) + H[k + SIZE + 1] * a) * b; };

  const el = 11.5 * rad, sunDir = new THREE.Vector3(Math.sin(SUN_AZ * rad) * Math.cos(el), Math.sin(el), -Math.cos(SUN_AZ * rad) * Math.cos(el));
  const sunColor = new THREE.Color(4.5, 3.05, 1.50);
  const V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const lights = Array.from({ length: 4 }, () => ({ pos: new THREE.Vector3(), color: new THREE.Color(0, 0, 0), radius: 12 }));
  const shared = { uTime: { value: 0 }, uFlash: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSunDir: { value: sunDir }, uSunCol: { value: sunColor }, uAmb: { value: new THREE.Color(.54, .62, .76) }, uHeight: { value: ht }, uNoise: { value: noise }, uSimA: { value: null }, uSimB: { value: null }, uWin: { value: new THREE.Vector4(0, 0, 1 / 80, 80) }, uLPos: { value: V4(4) }, uLCol: { value: lights.map(l => l.color) }, uShock: { value: V4(3) } };
  const sim = createSim({ renderer, noise, shared });
  const grass = createGrass({ scene, shared, height, quality });

  // ---- ground: chunked, culled by three --------------------------------------
  const ground = new THREE.RawShaderMaterial({ glslVersion: GLSL3, uniforms: { ...shared }, vertexShader: `${COMMON}
    uniform mat4 viewMatrix,projectionMatrix; in vec3 position; out vec3 vP; out vec3 vN;
    void main(){ vec2 p=position.xz; vec4 t=terrain(p); vP=vec3(p.x,t.x-.05+position.y,p.y); vN=vec3(-t.y,1.,-t.z); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${COMMON} in vec3 vP; in vec3 vN; layout(location=0) out vec4 o;
    void main(){ vec2 p=vP.xz; vec3 N=normalize(vN); vec3 V=vP-uCam; float d=length(V); V/=d;
      vec4 n1=texture(uNoise,p/74.), n2=texture(uNoise,p/19.); float far=smoothstep(12.,120.,d), vf=smoothstep(160.,520.,d);
      vec3 pc=mix(patchColor(n1.r,n2.r),patchColor(texture(uNoise,p/330.).r*.9,.45)*vec3(.92,1.02,1.),vf*.75); float tuft=texture(uNoise,p/3.1).a, fine=texture(uNoise,p/vec2(11.,11.)).a;
      float gust=gustAt(p), sh=cloudShade(p);
      vec3 near=pc*vec3(.34,.40,.34)*(.6+.7*tuft)*.85, canopy=pc*1.16*(.74+.52*mix(tuft,mix(fine,.5,vf*.5),.6))*(1.+gust*.34);
      vec3 alb=mix(near,canopy,far); float burn=0.,heat=0.;
      vec2 u=(p-uWin.xy)*uWin.z; if(all(greaterThan(u,vec2(.01)))&&all(lessThan(u,vec2(.99)))){ vec4 b=texture(uSimB,u); burn=b.x; heat=b.y; alb=mix(alb,alb*.8+vec3(.01,.008,.003),b.z*.5); }
      alb=mix(alb,vec3(.013,.0105,.009)*(.4+tuft),smoothstep(.05,.75,burn+(tuft-.5)*.5*step(.01,burn))*.97);
      float nl=max(dot(N,uSunDir)*.62+.38,0.), back=pow(max(dot(V,uSunDir),0.),5.);
      vec3 c=alb*(uAmb*(.55+.45*N.y)*mix(.7,.86,far)+uSunCol*sh*nl*.62)+alb*vec3(1.15,1.12,.55)*uSunCol*sh*(back*1.0+.10)*far*(1.-burn);
      c+=alb*spellLight(vP,N)*2.6+alb*uFlash*vec3(3.2,3.9,5.6);
      if(burn>.02||heat>.01){ vec2 pr=mat2(.77,.64,-.64,.77)*p; float e1=texture(uNoise,pr/1.63).a, e2=texture(uNoise,pr/.47+.3).g, e3=texture(uNoise,pr/5.9).b; c+=uAmb*burn*.045*smoothstep(.50,.78,e2)*smoothstep(.40,.62,e3); float vein=smoothstep(.10,.0,abs(e1-.5)-.03*e2)*smoothstep(.38,.64,e3*.6+e2*.4); c+=mix(vec3(1.5,.13,.006),vec3(8.5,2.,.16),vein*vein)*(vein*.95+.05)*heat*smoothstep(.2,.7,burn); }
      o=vec4(applyFog(c,vP),1.); }` });
  const C = 8, S = 128, cells = 32;
  for (let a = 0; a < C; a++) for (let b = 0; b < C; b++) {
    const P = [], I = [], x0 = a * S - 512, z0 = b * S - 512; let lo = 1e9, hi = -1e9;
    for (let j = 0; j <= cells; j++) for (let i = 0; i <= cells; i++) { const x = x0 + i * S / cells, z = z0 + j * S / cells; P.push(x, 0, z); const h = height(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const k = j * (cells + 1) + i; I.push(k, k + cells + 1, k + 1, k + 1, k + cells + 1, k + cells + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + S / 2, (lo + hi) / 2, z0 + S / 2), Math.hypot(S * .71, (hi - lo) / 2 + 2));
    const m = new THREE.Mesh(g, ground); m.renderOrder = 10; m.matrixAutoUpdate = false; scene.add(m);
  }
  // ---- far ridges: one ring mesh, several layers fading into the haze ----------
  { const P = [], K = [], I = [], seg = 420, L = [[560, 20, 26, 9], [900, 46, 34, 7], [1600, 74, 90, 6], [2600, 130, 190, 5], [4200, 190, 400, 4]]; const gs = [];
    L.forEach(([R, b, amp, f], li) => { const rows = 6, seg = li < 2 ? 300 : 1300; const o = P.length / 3; for (let i = 0; i <= seg; i++) { const a = i / seg * 6.28318, s = Math.sin(a), c = -Math.cos(a); let d = ((a / rad - SUN_AZ + 540) % 360) - 180; const open = .30 + .70 * Math.min(1, Math.abs(d) / 75); // keep the sun's gap low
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
  const skyTex = await TL.loadAsync(base + 'sky.jpg'); skyTex.colorSpace = THREE.NoColorSpace; skyTex.wrapS = THREE.RepeatWrapping; skyTex.minFilter = skyTex.magFilter = THREE.LinearFilter; skyTex.generateMipmaps = false;
  const inv = new THREE.Matrix4();
  const sky = new THREE.Mesh(fs3, new THREE.RawShaderMaterial({ glslVersion: GLSL3, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: { ...shared, uSky: { value: skyTex }, uInv: { value: inv } },
    vertexShader: `precision highp float; in vec3 position; uniform mat4 uInv; uniform vec3 uCam; out vec3 vD; void main(){ gl_Position=vec4(position.xy,1.,1.); vec4 a=uInv*vec4(position.xy,1.,1.); vD=a.xyz/a.w-uCam; }`,
    fragmentShader: `precision highp float; precision highp sampler2D; in vec3 vD; layout(location=0) out vec4 o; uniform sampler2D uSky,uNoise; uniform vec3 uSunDir,uCam; uniform float uTime,uFlash;
    ${FOG}
    vec3 tap(vec2 u){ vec3 c=texture(uSky,u).rgb; c*=c*pow(c,vec3(.2)); return ${SKY_K.toFixed(1)}*c/(1.0005-c); }
    void main(){ vec3 d=normalize(vD); float az=atan(d.x,-d.z), e=asin(clamp(d.y,-1.,1.));
      vec2 u=vec2(${SKY_SUN_U.toFixed(6)}+(az-${(SUN_AZ * rad).toFixed(6)})/6.2831853, (.5-max(e,.006)/3.14159265)/${SKY_V.toFixed(6)}); u.y=1.-u.y;
      float mu=dot(d,uSunDir); vec2 w=textureLod(uNoise,d.xz/(d.y+.35)*.22+.3,0.).rg-.5;
      float k=smoothstep(.05,.45,e)*(1.-smoothstep(.95,.995,mu)); vec2 fl=(vec2(.022,.0)+w*vec2(.014,.02))*k/max(cos(e),.25);
      float t=uTime/46., a=fract(t), b=fract(t+.5); vec3 c=mix(tap(u-fl*(a-.5)),tap(u-fl*(b-.5)),abs(a*2.-1.));
      c=mix(hazeColor(d),c,smoothstep(-.005,.085,d.y)*.92+.08*step(.0,d.y));
      // warm glow around the hidden sun
      float g=max(mu,0.); float g8=pow(g,24.); c+=vec3(.55,.28,.07)*g8+vec3(2.6,1.35,.42)*pow(g,420.);
      c=mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.12)*.84; float cl=dot(c,vec3(.33)); c+=uFlash*vec3(1.5,1.9,3.1)*(.25+smoothstep(.3,1.6,cl))*(.35+.65*smoothstep(.0,.5,d.y));
      float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); c*=1.+(n-.5)*.014;
      o=vec4(c,1.); }` }));
  sky.renderOrder = 20; sky.frustumCulled = false; sky.matrixAutoUpdate = false; scene.add(sky);

  // ---- environment for the viewmodel ---------------------------------------------
  const envImg = await TL.loadAsync(base + 'env.png'); const cv = document.createElement('canvas'); cv.width = envImg.image.width; cv.height = envImg.image.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(envImg.image, 0, 0); const px = cx.getImageData(0, 0, cv.width, cv.height).data, ew = cv.width, eh = cv.height, ed = new Float32Array(ew * eh * 4);
  const off = ((SKY_SUN_U * 360 - SUN_AZ) / 360 - .25 + 1) % 1; // three's equirect: u=.25 looks down -Z... (atan(z,x)/2pi+.5)
  for (let y = 0; y < eh; y++) for (let x = 0; x < ew; x++) { const s = (Math.round(x + off * ew) % ew), k = (y * ew + s) * 4, q = ((eh - 1 - y) * ew + x) * 4; for (let c = 0; c < 3; c++) { const v = Math.pow(px[k + c] / 255, 2.2); ed[q + c] = Math.min(SKY_K * v / (1.001 - v), 30); } ed[q + 3] = 1; }
  const et = new THREE.DataTexture(ed, ew, eh, THREE.RGBAFormat, THREE.FloatType); et.mapping = THREE.EquirectangularReflectionMapping; et.minFilter = et.magFilter = THREE.LinearFilter; et.colorSpace = THREE.LinearSRGBColorSpace; et.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(renderer), envMap = pm.fromEquirectangular(et).texture; et.dispose(); envImg.dispose();

  // ---- drifting seeds and dust ------------------------------------------------------
  const MN = 420, mp = new Float32Array(MN * 4); { const r = rng(4242); for (let i = 0; i < MN * 4; i++) mp[i] = r(); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 4));
  const motes = new THREE.Points(mg, new THREE.RawShaderMaterial({ glslVersion: GLSL3, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...shared, uPx: { value: 1000 } }, vertexShader: `${COMMON} uniform mat4 viewMatrix,projectionMatrix; uniform float uPx; in vec4 position; out vec4 vK; out float vT;
    void main(){ vec3 B=vec3(26.,5.5,26.); vec3 p=position.xyz*B; p.xz+=WIND*uTime*(.9+position.w*1.1); p.y+=sin(uTime*(.3+position.w*.5)+position.x*40.)*.6+uTime*.05; p.x+=sin(uTime*.6+position.z*50.)*.35;
      vec3 c=uCam-B*.5; c.y=uCam.y-1.8; vec3 q=mod(p-c,B)+c; float d=length(q-uCam); vec3 V=(q-uCam)/d; float back=pow(max(dot(V,uSunDir),0.),3.);
      float big=step(.86,position.w); float s=mix(.007,.022,big); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); gl_PointSize=clamp(s*uPx/gl_Position.w,1.6,26.);
      float edge=smoothstep(.5,1.4,d)*(1.-smoothstep(9.,13.,d)); vec3 col=(uSunCol*(.10+back*1.5)+uAmb*.25+spellLight(q,-V)*.6)*cloudShade(q.xz); vK=vec4(col,mix(.55,.8,big))*edge; vT=big; }`,
    fragmentShader: `precision highp float; in vec4 vK; in float vT; layout(location=0) out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; float a=atan(q.y,q.x); float f=mix(exp(-r*3.5),exp(-r*16.)+.34*(1.-r)*(.5+.5*cos(a*9.)),vT); o=vec4(vK.rgb*f*vK.a,vK.a*f*.35); }` }));
  motes.renderOrder = 30; motes.frustumCulled = false; scene.add(motes);

  const world = {
    scene, height, sunDir, sunColor, envMap, lights, flash: 0, fogGLSL: FOG, shared, stats: grass.stats,
    fogUniforms: { uSunDir: shared.uSunDir, uCam: shared.uCam },
    impulse({ x, z, radius = 3, strength = 1, dx = 0, dz = 0 }) { if (radius >= 3) { sim.shock(x, z, strength); sim.push(x, z, radius * .8, strength * 14, dx, dz, Math.max(0, Math.min(1, strength - 1))); } else sim.push(x, z, radius, strength * 6, dx, dz, 0); },
    walkers: sim.walkers,
    wake(w) { sim.wake(w.x, w.z, w.height, w.dx, w.dz, w.radius, w.strength); },
    burn({ x, z, radius = 2, amount = 1, heat = 1 }) { sim.burn(x, z, radius, amount, heat); },
    update(dt, time, pos, vel, onGround = true) {
      shared.uTime.value = time; shared.uFlash.value = world.flash; for (let i = 0; i < 4; i++) { const l = lights[i], c = l.color; shared.uLPos.value[i].set(l.pos.x, l.pos.y, l.pos.z, c.r + c.g + c.b > .001 ? l.radius : 0); }
      sim.step(dt, pos, vel, onGround);
      camera.updateMatrixWorld(); const e = camera.matrixWorld.elements; shared.uCam.value.set(e[12], e[13], e[14]); inv.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
      renderer.getDrawingBufferSize(tmp2); motes.material.uniforms.uPx.value = tmp2.y * camera.projectionMatrix.elements[5] * .5; grass.update(camera);
    },
    setQuality(q) { grass.setQuality(q); sim.alloc(q === 0 ? 512 : q === 1 ? 768 : 1024); mg.setDrawRange(0, [120, 240, 420, 420][q]); },
  };
  const tmp2 = new THREE.Vector2(); if (quality < 2) world.setQuality(quality);
  return world;
}
