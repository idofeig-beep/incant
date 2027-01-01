// First-person viewmodel: wizard hands, robe sleeves and the spellbook.
// Everything lives in camera space and is drawn with its own narrower lens.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4;
const DEG = Math.PI / 180;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- poses
// p wrist position, f direction the fingers point, u direction the back of the hand faces, e elbow anchor.
// fingers: [spread, knuckle, middle, tip] in degrees, thumb first. Positive bends toward the palm.
const POSES_R = {
  idle:   { p: [.196, -.128, -.440], f: [-.36, .30, -.88], u: [.46, .84, .22], e: [.37, -.36, -.13],
            g: [[4, 6, 14, 12], [3, 20, 30, 16], [0, 27, 36, 20], [-2, 33, 40, 22], [-5, 36, 42, 24]] },
  listen: { p: [.172, -.142, -.415], f: [-.30, .62, -.72], u: [.20, -.72, -.62], e: [.33, -.42, -.15],
            g: [[14, -12, 8, 8], [11, 4, 24, 14], [2, 10, 29, 16], [-7, 15, 31, 18], [-16, 18, 32, 18]] },
  back:   { p: [.235, -.085, -.335], f: [.05, .92, -.20], u: [.10, .12, .99], e: [.36, -.38, -.12],
            g: [[4, 4, 16, 14], [4, 24, 36, 22], [1, 28, 40, 24], [-3, 32, 42, 26], [-8, 34, 42, 26]] },
  push:   { p: [.088, -.088, -.560], f: [-.10, .93, -.30], u: [.10, .30, .95], e: [.30, -.40, -.20],
            g: [[16, -16, 2, 2], [13, -6, 8, 5], [3, -5, 9, 6], [-8, -3, 10, 6], [-20, -1, 11, 7]] },
  raise:  { p: [.190, .005, -.430], f: [-.12, .97, -.14], u: [.42, .10, .90], e: [.34, -.33, -.14],
            g: [[12, -6, 8, 6], [8, 4, 14, 8], [2, 12, 24, 14], [-5, 20, 32, 18], [-12, 22, 32, 18]] },
  strike: { p: [.112, -.150, -.530], f: [-.20, .10, -.97], u: [.26, .95, .10], e: [.33, -.36, -.17],
            g: [[2, 10, 26, 24], [3, -6, 5, 3], [0, 38, 62, 34], [-2, 48, 68, 38], [-4, 52, 66, 38]] },
  // for the newer spells
  coil:   { p: [.215, -.060, -.350], f: [-.35, .86, -.36], u: [.35, .30, .88], e: [.37, -.38, -.12],     // ice gathered beside the cheek
            g: [[10, 18, 26, 20], [6, 26, 40, 24], [2, 30, 42, 24], [-3, 34, 42, 26], [-9, 36, 42, 26]] },
  flick:  { p: [.082, -.112, -.555], f: [-.24, .34, -.91], u: [.30, .90, .28], e: [.31, -.39, -.18],     // and thrown, fingers out
            g: [[16, -10, 4, 4], [10, -8, 4, 3], [2, -6, 5, 3], [-7, -2, 8, 5], [-16, 2, 10, 6]] },
  sky:    { p: [.165, .055, -.440], f: [-.16, .95, -.27], u: [.22, -.24, .94], e: [.35, -.30, -.15],      // reaching up to grab something very far away
            g: [[22, -8, 10, 8], [14, 2, 20, 14], [4, 6, 24, 16], [-7, 10, 26, 18], [-18, 14, 28, 18]] },
  slam:   { p: [.100, -.180, -.515], f: [-.16, -.12, -.98], u: [.16, .98, -.10], e: [.32, -.34, -.17],    // and pulling it down
            g: [[20, -10, 6, 4], [14, 2, 8, 6], [3, 3, 9, 6], [-8, 5, 10, 6], [-20, 8, 12, 8]] },
  ward:   { p: [.095, -.075, -.525], f: [-.05, .98, -.14], u: [.05, .14, .99], e: [.30, -.40, -.18],      // palm flat against something nobody else can see
            g: [[26, -18, 2, 2], [6, -8, 4, 3], [2, -8, 4, 3], [-2, -8, 4, 3], [-7, -6, 5, 3]] },
  self:   { p: [.090, -.150, -.395], f: [-.72, .58, -.34], u: [-.18, .26, -.95], e: [.36, -.40, -.14],    // palm drawn in to the chest
            g: [[14, 0, 12, 10], [8, 10, 22, 14], [2, 14, 26, 16], [-4, 18, 28, 18], [-10, 22, 30, 18]] },
  give:   { p: [.105, -.140, -.530], f: [-.14, .22, -.97], u: [.08, -.97, -.20], e: [.32, -.40, -.17],    // open hand, palm up
            g: [[22, -8, 4, 4], [12, 4, 12, 8], [3, 6, 14, 9], [-6, 9, 16, 10], [-15, 13, 18, 11]] },
  lift:   { p: [.100, -.040, -.520], f: [-.16, .46, -.87], u: [.06, -.86, -.50], e: [.32, -.36, -.17],    // and raising what lies in it
            g: [[20, -4, 8, 6], [13, 10, 22, 14], [4, 14, 26, 16], [-7, 18, 28, 18], [-17, 22, 30, 18]] },
  hush:   { p: [.120, -.085, -.500], f: [-.30, .88, -.36], u: [.10, .40, .91], e: [.33, -.38, -.16],      // five fingers closing like a mouth
            g: [[8, 30, 34, 20], [4, 62, 74, 40], [1, 68, 80, 44], [-3, 72, 82, 46], [-7, 74, 80, 46]] },
};
const RN = Object.keys(POSES_R), THUMB_UP = [30, -26, 6, 4];
// Left hand, in the book's own space (x right, y up the page, z out of the page).
const HOLD_L = { p: [.037, -.1672, -.0388], f: [-.1179, 1, -.1037], u: [.0128, .02, -1], e: [-.16, -.52, -.16],
  g: [[24.5, 14.5, 28.7, 20.7], [22.3, -11, 2, 7], [6.2, -11, 2, 7], [-9.9, -11, 2, 7], [-27.3, -11, 2, 7]] }; // fingers spread under the covers, thumb holding the book open in the gutter

// ---------------------------------------------------------------- small maths, no allocation
const _x = new V3(), _y = new V3(), _z = new V3(), _m = new M4(), _q = new Q4(), _q2 = new Q4(), _q3 = new Q4(), _v = new V3(), _v2 = new V3(), _v3 = new V3(), _v4 = new V3();
function basis(f, u, out) { // canonical hand: -Z fingers, +Y back of hand
  _z.copy(f).normalize().negate(); _y.copy(u).addScaledVector(_z, -u.dot(_z)).normalize(); _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z); return out.setFromRotationMatrix(_m);
}
function logQ(q, out) { let s = q.w < 0 ? -1 : 1; const w = clamp(q.w * s, -1, 1), a = 2 * Math.acos(w), d = Math.sqrt(1 - w * w); const k = d < 1e-5 ? 2 : a / d; return out.set(q.x * s * k, q.y * s * k, q.z * s * k); }
function expQ(v, out) { const a = v.length(); if (a < 1e-6) return out.set(v.x / 2, v.y / 2, v.z / 2, 1).normalize(); const s = Math.sin(a / 2) / a; return out.set(v.x * s, v.y * s, v.z * s, Math.cos(a / 2)); }
class Spring { // semi-implicit, sub-stepped so it behaves the same at 30 and 240 fps
  constructor(n, w, z) { this.x = new Float64Array(n); this.v = new Float64Array(n); this.t = new Float64Array(n); this.w = w; this.z = z; }
  step(dt) { const n = Math.max(1, Math.ceil(dt * 250)), h = dt / n, w = this.w, c = 2 * this.z * w, k = w * w;
    for (let s = 0; s < n; s++) for (let i = 0; i < this.x.length; i++) { this.v[i] += (k * (this.t[i] - this.x[i]) - c * this.v[i]) * h; this.x[i] += this.v[i] * h; } }
}

const TEX = (r, url, srgb, rep) => new Promise((ok, no) => new THREE.TextureLoader().load(url, t => {
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; r.initTexture(t); ok(t); }, undefined, no));

// ---------------------------------------------------------------- book shape (metres)
const PW = .150, PH = .105; // page width, half page height
const prof = x => .003 + .0215 * (1 - Math.exp(-x / .0115)) - .0105 * Math.pow(x / PW, 1.7);
const under = x => -.0195 + .0065 * x / PW;
const PROF_GLSL = `float prof(float x){return .003+.0215*(1.-exp(-x/.0115))-.0105*pow(max(x,0.)/${PW.toFixed(3)},1.7);}`;

function grid(nu, nv, fn) { // fn(u,v,i) writes pos, uv, col
  const n = (nu + 1) * (nv + 1), P = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3), I = []; const o = { p: [0, 0, 0], uv: [0, 0], c: 1 };
  for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) { o.c = 1; fn(i / nu, j / nv, o); P.set(o.p, k * 3); U.set(o.uv, k * 2); C[k * 3] = C[k * 3 + 1] = C[k * 3 + 2] = o.c; if (i < nu && j < nv) { const a = k, b = k + 1, c = k + nu + 1, d = c + 1; I.push(a, b, d, a, d, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function flip(g) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } g.computeVertexNormals(); return g; }

export async function createView({ renderer, envMap, sunDir, sunColor, base = './assets/view/' }) {
  const gl = renderer.getContext();
  const scene = new THREE.Scene(), fxScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, .03, 4); scene.add(camera);
  const L = (n, s, r) => TEX(renderer, base + n + '.jpg', s, r);
  // one picture of ink for each pair of pages; the first is needed to start, the rest follow behind it
  const inks = []; async function loadInk(i) { const b = await createImageBitmap(await (await fetch(`${base}ink${i}.webp`)).blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = new THREE.Texture(b); t.format = THREE.RedFormat; t.flipY = false; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; renderer.initTexture(t); return inks[i] = t; }
  const digits = (() => { const c = document.createElement('canvas'); c.width = 1280; c.height = 192; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 192); g.fillStyle = '#fff'; g.font = '176px Fell, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 10; i++) g.fillText(i, i * 128 + 64, 100); const t = new THREE.CanvasTexture(c); t.format = THREE.RedFormat; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; renderer.initTexture(t); return t; })();
  const [skinC, skinN, skinO, pageC, pageG, pageP, edgeT, leC, leN, leR, woolN, linenN, hemM, hemN, glb] = await Promise.all([
    L('skin_c', 1), L('skin_n'), L('skin_orm'), L('pages_b', 1), loadInk(0), L('pages_plain', 1), L('edge', 1, 1), L('leather_c', 1, 1), L('leather_n', 0, 1), L('leather_r', 0, 1), L('wool_n', 0, 1), L('linen_n', 0, 1), L('hem_m', 0, 1), L('hem_n', 0, 1),
    new GLTFLoader().loadAsync(base + 'hands.glb')]);
  for (const t of [skinC, skinN, skinO]) { t.flipY = false; t.needsUpdate = true; }

  // ---- lights. sunColor is treated as "albedo * n.l * colour", hence the PI.
  const tune = { sun: 1, env: 1 };
  scene.environment = envMap;
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const sc = sun.shadow.camera; sc.left = sc.bottom = -.40; sc.right = sc.top = .40; sc.near = .1; sc.far = 1.9; sun.shadow.bias = -.0006; sun.shadow.normalBias = .0022; sun.shadow.radius = 2.2; sun.target.position.set(0, -.14, -.46);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const spell = new THREE.PointLight(0xffffff, 1, 0, 2); scene.add(spell);
  const light = { pos: new V3(.15, -.05, -.45), color: new THREE.Color(0, 0, 0) };
  const bounce = new THREE.HemisphereLight(0x000000, 0x6f7a34, .55); scene.add(bounce); // light coming back up off the grass

  const sunV = { value: new V3(0, 1, 0) }, sunC = { value: new THREE.Color() }, tU = { value: 0 };
  const shared = { uSunV: sunV, uSunC: sunC, uT: tU };

  // ---- materials
  const patch = (m, vert, frag) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, shared, m.userData.u || {}); if (vert) s.vertexShader = vert(s.vertexShader); if (frag) s.fragmentShader = frag(s.fragmentShader); }; m.customProgramCacheKey = () => m.name; return m; };
  const skin = new THREE.MeshStandardMaterial({ name: 'vmSkin', map: skinC, normalMap: skinN, normalScale: new THREE.Vector2(1, 1), roughnessMap: skinO, aoMap: skinO, roughness: 1, metalness: 0 });
  patch(skin, null, f => f.replace('#include <common>', '#include <common>\nuniform vec3 uSunV,uSunC;')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    { // blood under the skin: light wraps past the edge of shadow and turns red, thin parts glow when backlit
      vec3 Ng=normalize(vNormal); float d=dot(Ng,uSunV), ao=texture2D(aoMap,vAoMapUv).r;
      vec3 wrap=clamp((d+vec3(.42,.16,.09))/(1.+vec3(.42,.16,.09)),0.,1.); wrap=wrap*wrap-clamp(d,0.,1.)*clamp(d,0.,1.);
      float back=pow(clamp(dot(normalize(vViewPosition),-normalize(uSunV+Ng*.35)),0.,1.),3.)*.35;
      reflectedLight.directDiffuse+=diffuseColor.rgb*uSunC*ao*(max(wrap,0.)*.55+vec3(1.,.22,.08)*back*.5);
      float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.); reflectedLight.indirectSpecular*=1.-.35*fr;
    }`));

  const wool = new THREE.MeshStandardMaterial({ name: 'vmWool', color: new THREE.Color(.0150, .0195, .0440), normalMap: woolN, normalScale: new THREE.Vector2(1.1, 1.1), roughness: .92, vertexColors: true, side: THREE.DoubleSide });
  const fuzz = (col, k) => f => f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    { float fz=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.); reflectedLight.indirectDiffuse*=1.+fz*${k}; }`);
  const lookU = { uTrim: { value: new THREE.Color(.83, .52, .17) }, uBand: { value: new THREE.Color(.030, .018, .040) } }, wools = [];
  const sway = { uSag: { value: new V3() } };
  const swayV = v => v.replace('#include <common>', '#include <common>\nuniform vec3 uSag; attribute float aSag;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed+=uSag*aSag;');
  const mkCloth = (m, side) => { const c = m.clone(); c.name = m.name; c.userData.u = { uSag: side }; if (m === wool) wools.push(c); return patch(c, swayV, fuzz('', '3.')); };
  const lining = new THREE.MeshStandardMaterial({ name: 'vmLining', color: new THREE.Color(.105, .026, .030), roughness: .62, vertexColors: true, side: THREE.DoubleSide, normalMap: woolN, normalScale: new THREE.Vector2(.3, .3) });
  const linen = new THREE.MeshStandardMaterial({ name: 'vmLinen', color: new THREE.Color(.50, .385, .245), normalMap: linenN, normalScale: new THREE.Vector2(.9, .9), roughness: .95, vertexColors: true, side: THREE.DoubleSide });
  const hem = new THREE.MeshStandardMaterial({ name: 'vmHem', color: 0xffffff, normalMap: hemN, normalScale: new THREE.Vector2(.9, .9), roughness: .9, metalness: 0, vertexColors: true, side: THREE.DoubleSide, map: hemM });
  const hemPatch = side => { const c = hem.clone(); c.name = 'vmHem'; c.userData.u = { uSag: side }; Object.assign(c.userData.u, lookU); return patch(c, swayV, f => f.replace('#include <common>', '#include <common>\nuniform vec3 uTrim,uBand;').replace('#include <map_fragment>', `float gold=texture2D(map,vMapUv).r; diffuseColor.rgb*=mix(uBand,uTrim,gold);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.9,.36,gold);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gold*.92;')); };

  const leather = new THREE.MeshStandardMaterial({ name: 'vmLeather', map: leC, normalMap: leN, normalScale: new THREE.Vector2(1, 1), roughnessMap: leR, roughness: 1.0, vertexColors: true });
  const brass = new THREE.MeshStandardMaterial({ name: 'vmBrass', color: new THREE.Color(.78, .50, .20), metalness: 1, roughness: .34, roughnessMap: leR });
  const edgeM = new THREE.MeshStandardMaterial({ name: 'vmEdge', map: edgeT, roughness: .95, vertexColors: true, side: THREE.DoubleSide });
  const ribbonM = new THREE.MeshStandardMaterial({ name: 'vmRibbon', color: new THREE.Color(.16, .008, .012), roughness: .5, side: THREE.DoubleSide });
  const HUES = [[3.2, .62, .06], [.34, .70, 3.1], [.25, 1.25, 2.9], [3.1, .95, .10], [.30, .95, 2.8], [1.55, .62, .16], [1.7, .70, 3.0], [.10, 1.15, 2.1], [.30, 1.9, .16], [2.3, 1.05, .06], [2.1, .78, .04], [.6, 1.3, 2.9], [.22, 1.0, 1.25], [1.9, .55, 2.6]].map(a => new V3(...a)), zero = () => ({ value: new Float32Array(14) });
  const glowU = { uInkO: { value: pageG }, uInkN: { value: pageG }, uDig: { value: digits }, uBO: { value: 0 }, uBN: { value: 0 }, uSelL: { value: 0 }, uSelR: { value: 0 }, uLeft: zero(), uFrac: zero(), uGl: zero(), uHue: { value: HUES }, uThA: { value: new V3() }, uThB: { value: new V3() }, uLift: { value: new THREE.Vector2() }, uText: { value: pageP }, uMid: { value: 0 }, uOne: { value: 0 }, uBack: { value: 0 } };
  const pageAO = `float capAO(vec3 p,vec3 a,vec3 b){vec3 ab=b-a;float h=clamp(dot(p-a,ab)/dot(ab,ab),0.,1.);return 1.-.62*(1.-smoothstep(.004,.030,length(p-a-ab*h)));}`;
  // ink, glow and the countdowns. A page shows its own spell large and seven small signs at the foot; the ring around a sign fills while the spell rests.
  const BOOK = `uniform sampler2D uInkO,uInkN,uDig; uniform float uBO,uBN,uLeft[14],uFrac[14],uGl[14]; uniform vec3 uHue[14];
    float digit(vec2 p,float n){ vec2 q=clamp(p+.5,0.01,.99); return texture2D(uDig,vec2((n+q.x)/10.,q.y)).r*step(abs(p.x),.5)*step(abs(p.y),.5); }
    float number(vec2 p,float v){ float n=floor(v+.5),t=floor(n/10.+.01),two=step(9.5,n),o=n-10.*t,l=step(p.x,0.); return digit(vec2((p.x+two*mix(-.25,.25,l))/.62,p.y),mix(o,t,two*l)); }
    void book(vec2 uv,float sel,inout vec3 col,out vec3 em){ float side=step(.5,uv.x); vec2 P=vec2(clamp((uv.x-side*.5)*2.,0.,1.)*1024.,(1.-uv.y)*1434.); int i=int(mix(uBO,uBN,sel)*2.+side+.5); float k=min(mix(texture2D(uInkO,uv).r,texture2D(uInkN,uv).r,sel)*1.35,1.);
      vec3 hu=uHue[i]; float reg=smoothstep(1016.,1004.,P.y)*smoothstep(112.,124.,P.y)*step(104.,P.x)*step(P.x,920.); vec2 d=P-vec2(512.,700.); float r=length(d),f=uFrac[i],on=smoothstep(0.,.012,f),a=fract(atan(d.x,-d.y+1e-4)/6.28318+1.),fill=smoothstep(.004,-.004,a-(1.-f)),ring=smoothstep(238.,243.,r)*smoothstep(301.,297.,r),in_=smoothstep(236.,226.,r);
      k*=1.-on*(in_*.80+ring*(1.-fill)*.55); float nb=number(vec2(d.x,-d.y)/300.,ceil(uLeft[i]))*on*in_; float rf=on*ring*fill; em=hu*(rf*(.20+k*.55)+nb*.62); float dk=max(nb,rf*.94);
      float id=clamp(floor((P.x-160.)/117.33+.5),0.,6.); vec2 c=P-vec2(160.+id*117.33,1216.); float q=length(c); int j=int(id+side*7.+.5); float g=uFrac[j],o2=smoothstep(0.,.012,g),b=fract(atan(c.x,-c.y+1e-4)/6.28318+1.),fl=smoothstep(.01,-.01,b-(1.-g)),rs=smoothstep(39.,42.,q)*smoothstep(52.,49.,q),is=smoothstep(40.,37.,q); k*=1.-o2*is*.86; float ns=number(vec2(c.x,-c.y)/60.,ceil(uLeft[j]))*o2*is; em+=uHue[j]*(o2*rs*(.02+fl*.55)+ns*.62); dk=max(dk,max(ns,o2*rs*(.35+.6*fl))); em+=vec3(0.)+uHue[j]*k*smoothstep(54.,50.,q)*max(uGl[j]-.3,0.)*1.4; 
      float am=uGl[i],fk=.86+.14*sin(uT*11.+P.y*.021)*sin(uT*17.-P.x*.017); em+=hu*(k*k*.95+k*.16)*reg*am*fk*(1.-on*.6*in_); vec3 ink=mix(vec3(.030,.0125,.0065),hu*.030+vec3(.012,.008,.008),reg*.65); col=mix(col,ink,clamp(k*.97,0.,1.)); col=mix(col,ink*.5,clamp(dk,0.,1.)); col*=1.-.30*min(am*reg,1.); }`;
  const mkPage = (name, tex, glow) => patch(Object.assign(new THREE.MeshStandardMaterial({ name, map: tex, color: new THREE.Color(.70, .69, .67), roughness: .9, side: THREE.DoubleSide, vertexColors: true }), { userData: { u: glowU } }),
    v => v.replace('#include <common>', `#include <common>
      uniform vec2 uLift; uniform float uT; varying vec3 vBk; ${PROF_GLSL}
      vec3 sheet(vec2 q,float s){ float x=q.x/${PW}; float y=q.y/${PH}; 
        float n=sin(uT*9.1+y*2.3+s)*.35+sin(uT*14.7-y*4.1+x*3.)*.22+sin(uT*3.3+s*2.)*.43; float l=(s>0.?uLift.y:uLift.x)*pow(x,2.4)*(.58-.42*y)*(.62+.38*n);
        return vec3(s*(q.x-l*l*3.2-l*.12),q.y,prof(q.x)+.0007+max(l,0.)); }`)
      .replace('#include <beginnormal_vertex>', `float sd=sign(uv.x-.5+1e-6*position.x); vec2 pq=vec2(abs(position.x),position.y); vec3 P0=sheet(pq,sd),Pa=sheet(pq+vec2(.002,0.),sd),Pb=sheet(pq+vec2(0.,.002),sd); vec3 objectNormal=normalize(cross(Pa-P0,Pb-P0))*sd; vBk=P0;`)
      .replace('#include <begin_vertex>', 'vec3 transformed=P0;'),
    f => f.replace('#include <common>', `#include <common>\nuniform sampler2D uText; uniform float uMid,uSelL,uSelR,uT; uniform vec3 uThA,uThB; varying vec3 vBk; ${pageAO} ${glow ? BOOK : ''}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n float cao=capAO(vBk,uThA,uThB);')
      .replace('#include <map_fragment>', glow ? 'float isText=uMid*step(.5,vMapUv.x); diffuseColor*=texture2D(map,vMapUv); vec3 bem; book(vMapUv,vMapUv.x<.5?uSelL:uSelR,diffuseColor.rgb,bem); diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(uText,vMapUv).rgb*.69,isText); bem*=1.-isText;' : '#include <map_fragment>')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=cao; reflectedLight.directDiffuse*=mix(1.,cao,.45);')
      .replace('#include <emissivemap_fragment>', glow ? 'totalEmissiveRadiance+=bem;' : ''));
  const pageTop = mkPage('vmPage', pageC, true), pagePlain = mkPage('vmPlain', pageP, false);

  // ---- book
  const rig = new THREE.Group(), book = new THREE.Group(); scene.add(rig); rig.add(book); const BS = .86; book.scale.setScalar(BS);
  const shadowed = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; m.frustumCulled = false; return m; };
  for (const s of [-1, 1]) {
    // flat grid; the vertex shader bends it into the page curve and lifts the corner in the wind
    const g = grid(30, 12, (u, v, o) => { const uu = Math.pow(u, 1.5); o.p = [s * PW * uu, (v * 2 - 1) * PH, 0]; o.uv = [.5 + s * (.0005 + .4995 * uu), v]; o.c = .42 + .58 * smooth(0, .13, uu); });
    if (s < 0) flip(g); const m = shadowed(new THREE.Mesh(g, pageTop), false); book.add(m);
    const g2 = grid(24, 4, (u, v, o) => { const uu = Math.pow(u, 1.5); o.p = [s * PW * uu, (v * 2 - 1) * PH, 0]; o.uv = [.5 + s * (.0005 + .4995 * uu), v]; o.c = .42 + .58 * smooth(0, .13, uu); });
    if (s < 0) flip(g2); const m2 = shadowed(new THREE.Mesh(g2, pagePlain.clone())); m2.material.name = 'vmPlain2'; m2.material.userData.u = { ...glowU, uLift: { value: new THREE.Vector2(0, 0) } }; patchLike(m2.material, pagePlain); m2.position.z = -.0006; book.add(m2);
    // page block sides: fore-edge, head and tail
    const fe = grid(6, 10, (u, v, o) => { const z = under(PW) + (prof(PW) - under(PW)) * u; o.p = [s * (PW - .0016 * Math.sin(u * Math.PI) - .0035 * (1 - u)), (v * 2 - 1) * (PH - .0004), z]; o.uv = [v * 1.6, u]; o.c = .55 + .45 * u; }); if (s < 0) flip(fe); book.add(shadowed(new THREE.Mesh(fe, edgeM)));
    for (const e of [-1, 1]) { const hd = grid(24, 4, (u, v, o) => { const x = PW * Math.pow(u, 1.5) * (1 - .004 * (1 - v)), a = under(x), b = prof(x); o.p = [s * x, e * PH, a + (b - a) * v]; o.uv = [u * 1.2, v]; o.c = (.45 + .55 * v) * (.55 + .45 * smooth(0, .1, u)); }); book.add(shadowed(new THREE.Mesh(hd, edgeM))); }
    // board
    const bw = PW + .0015, bh = PH + .0065, r = .004, sh = new THREE.Shape(); sh.moveTo(0, -bh); sh.lineTo(bw - r, -bh); sh.quadraticCurveTo(bw, -bh, bw, -bh + r); sh.lineTo(bw, bh - r); sh.quadraticCurveTo(bw, bh, bw - r, bh); sh.lineTo(0, bh); sh.closePath();
    const bg = new THREE.ExtrudeGeometry(sh, { depth: .0026, bevelEnabled: true, bevelThickness: .0011, bevelSize: .0011, bevelSegments: 3, curveSegments: 5 }); const bp = bg.attributes.position, bu = bg.attributes.uv, bc = new Float32Array(bp.count * 3).fill(1);
    for (let i = 0; i < bp.count; i++) { bu.setXY(i, bp.getX(i) * 5.2 + s, bp.getY(i) * 5.2); const inn = smooth(.004, -.002, Math.min(PW - bp.getX(i), PH - Math.abs(bp.getY(i))) * -1); bc.fill(bp.getZ(i) > .002 ? .55 + .45 * (1 - inn) : 1, i * 3, i * 3 + 3); } bg.setAttribute('color', new THREE.BufferAttribute(bc, 3));
    const bm = shadowed(new THREE.Mesh(bg, leather)); const hold = new THREE.Group(); hold.position.set(s * .0065, 0, -.0237); hold.rotation.y = s > 0 ? -.043 : Math.PI + .043; if (s < 0) { hold.scale.z = -1; } hold.add(bm); book.add(hold); if (s < 0) { bm.material = leatherFlip(leather); }
    // brass corners with a rivet
    for (const e of [-1, 1]) { const cs = new THREE.Shape(), c = .024, k = .0019; cs.moveTo(bw + k, e * (bh + k)); cs.lineTo(bw - c, e * (bh + k)); cs.quadraticCurveTo(bw - c * .55, e * (bh - c * .55), bw + k, e * (bh - c)); cs.closePath();
      const cg = new THREE.ExtrudeGeometry(cs, { depth: .0046, bevelEnabled: true, bevelThickness: .0006, bevelSize: .0006, bevelSegments: 2, curveSegments: 8 }); cg.translate(0, 0, -.0011); const cm = shadowed(new THREE.Mesh(cg, s < 0 ? leatherFlip(brass) : brass)); hold.add(cm);
      const rv = new THREE.Mesh(new THREE.SphereGeometry(.0019, 10, 6), brass); rv.position.set(bw - .0035, e * (bh - .0035), .0042); hold.add(shadowed(rv)); }
  }
  function leatherFlip(m) { return m.userData.flip || (m.userData.flip = Object.assign(m.clone(), { side: THREE.BackSide, name: m.name + 'F' })); }
  function patchLike(m, src) { m.onBeforeCompile = s => { src.onBeforeCompile(s); s.uniforms.uLift = m.userData.u.uLift; }; m.customProgramCacheKey = () => 'vmPlain'; }
  // spine with raised bands
  book.add(shadowed(new THREE.Mesh(grid(12, 48, (u, v, o) => { const a = (u - .5) * 2.5, y = (v * 2 - 1) * (PH + .006), bd = Math.max(0, ...[-.075, -.03, .03, .075].map(b => 1 - Math.abs(y - b) / .004)); const r = .0135 + .0018 * smooth(0, 1, bd); o.p = [-Math.sin(a) * r, y, -.0165 - Math.cos(a) * r]; o.uv = [u * .2, y * 5]; }), leather)));
  // ribbon bookmark lying in the gutter and hanging out below
  const rbU = { uSw: { value: new THREE.Vector2() } };
  patch(Object.assign(ribbonM, { userData: { u: rbU } }), v => v.replace('#include <common>', '#include <common>\nuniform vec2 uSw;').replace('#include <begin_vertex>', '#include <begin_vertex>\n float hg=max(0.,uv.y-.72)/.28; transformed.xz+=uSw*hg*hg;'), null);
  const rb = shadowed(new THREE.Mesh(grid(2, 30, (u, v, o) => { const y = PH + .004 - v * .285, t = smooth(-PH + .004, -PH - .012, y), x = .0075 + .0035 * Math.sin(v * 7) + .010 * t; o.p = [x + (u - .5) * .0042, y, prof(x) * (1 - t) + .0013 + t * (.016 - .02 * v)]; o.uv = [u, v]; }), ribbonM)); book.add(rb);
  // pages that riffle across on a cast
  const NR = 7, PAGES = 3, rifU = { uA: { value: new Float32Array(NR).fill(-1) }, uB: { value: new Float32Array(NR) } };
  const rg = new THREE.InstancedBufferGeometry(), pg = new THREE.PlaneGeometry(1, 1, 30, 8); rg.index = pg.index; rg.setAttribute('position', pg.attributes.position); rg.setAttribute('uv', pg.attributes.uv); rg.setAttribute('normal', pg.attributes.normal); rg.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(NR).map((_, i) => i), 1)); rg.instanceCount = PAGES;
  const rifM = new THREE.MeshStandardMaterial({ name: 'vmRiffle', map: pageC, color: new THREE.Color(.70, .69, .67), roughness: .9, side: THREE.DoubleSide }); rifM.userData.u = { ...glowU, ...rifU };
  patch(rifM, v => v.replace('#include <common>', `#include <common>\nattribute float aI; varying float vI; varying vec3 vBk; uniform vec2 uLift; uniform float uT; uniform float uA[${NR}]; uniform float uB[${NR}];
      ${PROF_GLSL}
      vec3 rif(float u,float y,float A,float B){ float b=abs(B)<.02?.02:B; vec3 r=vec3(${PW}/b*(sin(A)-sin(A-b*u)),y*(1.-.0*u),.0115+${PW}/b*(cos(A-b*u)-cos(A))); float x=min(abs(r.x)/${PW},1.),n=sin(uT*9.1+y/${PH}*2.3+sign(r.x))*.35+sin(uT*14.7-y/${PH}*4.1+x*3.)*.22+sin(uT*3.3+sign(r.x)*2.)*.43; float l=(r.x>0.?uLift.y:uLift.x)*pow(x,2.4)*(.58-.42*y/${PH})*(.62+.38*n); r.z=max(r.z,prof(abs(r.x))+.0019+.0007*mix(aI,${(PAGES - 1).toFixed(1)}-aI,smoothstep(-.012,.012,r.x))+max(l,0.)*1.04); return r; }`)
    .replace('#include <beginnormal_vertex>', `float A=uA[int(aI)],B=uB[int(aI)]+.25*position.y; vec2 rq=vec2(pow(uv.x,1.5),(uv.y*2.-1.)*${PH}); vec3 r0=rif(rq.x,rq.y,A,B); vec3 dr=rif(rq.x+.01,rq.y,A,B)-r0; vec3 objectNormal=normalize(cross(dr,vec3(0.,1.,0.))); if(A<0.)r0=vec3(0.,0.,-.01);`)
    .replace('#include <begin_vertex>', 'vec3 transformed=r0; vBk=r0;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vI=aI; vMapUv.x=pow(uv.x,1.5);'),
    // a leaf carries the right-hand page away on its face and brings the left-hand page back on its last back, so nothing ever pops
    f => f.replace('#include <common>', `#include <common>\nuniform sampler2D uText; uniform float uT,uOne,uBack; varying float vI; varying vec3 vBk; ${BOOK}`)
      .replace('#include <map_fragment>', `vec2 pv=vec2(gl_FrontFacing?.5+.5*vMapUv.x:.5-.5*vMapUv.x,vMapUv.y); float isText=(gl_FrontFacing?vI<.5:vI>${(PAGES - 1.5).toFixed(1)})?0.:1.-uOne;
        diffuseColor*=texture2D(map,pv); vec3 bem; book(pv,gl_FrontFacing?uBack:1.-uBack,diffuseColor.rgb,bem); diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(uText,pv).rgb*.69,isText); bem*=1.-isText; diffuseColor.rgb*=.42+.58*smoothstep(0.,.13,vMapUv.x);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=bem;'));
  const riffle = new THREE.Mesh(rg, rifM); riffle.frustumCulled = false; riffle.receiveShadow = true; riffle.visible = false; book.add(riffle);

  // ---- hands
  const hands = {};
  glb.scene.updateMatrixWorld(true);
  for (const sd of ['R', 'L']) {
    let mesh; glb.scene.traverse(o => { if (o.isSkinnedMesh && (o.name.endsWith(sd) || o.parent.name.endsWith(sd)) && !mesh) mesh = o; });
    const root = new THREE.Group(); scene.add(root); const B = {}; for (const b of mesh.skeleton.bones) B[b.name.slice(0, -1)] = b;
    const arm = B.arm, hand = B.hand; arm.updateWorldMatrix(true, false); hand.updateWorldMatrix(true, false);
    const armQ = arm.getWorldQuaternion(new Q4()), armP = arm.getWorldPosition(new V3()), hQ = hand.getWorldQuaternion(new Q4()), hP = hand.getWorldPosition(new V3());
    const restDir = hP.clone().sub(armP).normalize(); // elbow to wrist, canonical
    root.add(arm, mesh); mesh.material = skin; mesh.bindMode = 'detached'; mesh.bindMatrixInverse.copy(mesh.bindMatrix).invert(); mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.scale.set(1, 1, 1); shadowed(mesh);
    const F = []; for (let a = 1; a <= 5; a++) { const r = []; for (let b = 1; b <= 3; b++) { const o = B[`f${a}${b}`]; r.push({ o, q: o.quaternion.clone() }); } F.push(r); }
    // sleeve group: origin at the wrist, +Z back along the forearm, +Y back of the hand
    const slv = new THREE.Group(); root.add(slv); const sag = { value: new V3() };
    hands[sd] = { s: sd === 'R' ? 1 : -1, root, mesh, arm, hand, F, armQ, armLen: hP.distanceTo(armP), hQ, restDir, slv, sag, alignQ: new Q4().setFromUnitVectors(new V3(0, 0, -1), restDir), pos: new V3(), quat: new Q4(), elbow: new V3(), fing: new Float64Array(20), lag: new Spring(3, 11, .42), lagP: new V3(), first: true };
    buildSleeve(hands[sd], sd === 'R' ? 3 : 8);
  }
  function buildSleeve(h, seed) {
    const H = (i) => { const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5; return x - Math.floor(x); };
    const sagAttr = (g, k) => { const p = g.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = k(p.getZ(i), i); g.setAttribute('aSag', new THREE.BufferAttribute(a, 1)); return g; };
    const z0 = .046, z1 = .56, open = z => Math.exp(-(z - z0) / .085);
    const fold = (th, z) => { // soft vertical folds at the cuff turning into crossing creases up the arm
      const o = open(z); let f = 0; f += .085 * o * Math.sin(th * 5 + H(1) * 6 + z * 9) + .05 * o * Math.sin(th * 8 + H(2) * 6 - z * 14) + .03 * o * Math.sin(th * 13 + H(5) * 6);
      const w = smooth(z0 + .03, z0 + .12, z); f += w * (.055 * Math.pow(.5 + .5 * Math.sin(z * 58 + Math.sin(th + H(3) * 6) * 3.2 + H(6) * 5), 2.2) + .035 * Math.sin(z * 103 - Math.sin(th * 2 + H(4) * 6) * 2.1)) - w * .03; return f; };
    const ring = (th, z, off) => { const o = open(z), f = fold(th, z); const rx = (.058 + .026 * o + .03 * smooth(.2, .5, z)) * (1 + f) + off, ry = (.054 + .034 * o + .03 * smooth(.2, .5, z)) * (1 + f) + off; return [Math.cos(th) * rx, Math.sin(th) * ry - .012 * o, z + .010 * o * Math.sin(th) + .004 * o * Math.sin(th * 3 + seed)]; };
    const cm = mkCloth(wool, h.sag), hm = hemPatch(h.sag), lm = (() => { const c = lining.clone(); c.name = 'vmLining'; c.userData.u = { uSag: h.sag }; return patch(c, swayV, null); })();
    const NT = 84, add = (g, m, k) => { h.slv.add(shadowed(new THREE.Mesh(sagAttr(g, k), m))); };
    const S = z => open(Math.max(z, z0));
    const outer = grid(NT, 46, (u, v, o) => { const z = z0 + .034 + (z1 - z0 - .034) * Math.pow(v, 1.35), th = u * Math.PI * 2; o.p = ring(th, z, 0); o.uv = [u * 7, z * 15]; o.c = clamp(.78 + fold(th, z) * 3.6, .28, 1.15); }); add(seam(flip(outer), NT), cm, S);
    const band = grid(NT, 5, (u, v, o) => { const z = z0 + .035 * v, th = u * Math.PI * 2; o.p = ring(th, z, .0012 + .0008 * Math.sin(v * Math.PI)); o.uv = [u * 6, v]; o.c = clamp(.85 + fold(th, z) * 3, .35, 1.15); }); add(seam(flip(band), NT), hm, S);
    const inner = grid(NT, 14, (u, v, o) => { const z = z0 + .14 * v, th = u * Math.PI * 2; o.p = ring(th, z, -.0022 * smooth(0, .15, v)); o.uv = [u * 7, z * 15]; o.c = .75 * Math.exp(-v * 3.2) + .03; }); add(seam(inner, NT), lm, S);
    // fitted linen under-sleeve with a gathered cuff
    const ls = grid(56, 34, (u, v, o) => { const z = .004 + .20 * Math.pow(v, 1.3), th = u * Math.PI * 2, cuff = smooth(.030, .026, z), g = (1 - cuff) * (.0016 * Math.sin(z * 260 + Math.sin(th * 2 + seed) * 2.4) + .0022 * Math.exp(-Math.abs(z - .036) / .008) * (1 + .5 * Math.sin(th * 14))) + cuff * .0006 * Math.sin(th * 22), puff = (1 - cuff) * .005 * smooth(.028, .05, z), e = .0022 * smooth(.006, .004, z);
      o.p = [Math.cos(th) * (.0338 + z * .055 + g + puff - e), Math.sin(th) * (.0272 + z * .085 + g + puff - e) - .001, z]; o.uv = [u * 5, z * 22]; o.c = clamp(.86 + g * 90, .5, 1.05) * (1 - .75 * smooth(.035, .10, z)); });
    const li = linen.clone(); li.name = 'vmLinen'; li.userData.u = { uSag: { value: new V3() } }; patch(li, swayV, null); add(seam(flip(ls), 56), li, () => 0);
  }
  function seam(g, nu) { const n = g.attributes.normal, w = nu + 1; for (let j = 0; j < n.count / w; j++) { const a = j * w, b = a + nu; _v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, _v.x, _v.y, _v.z); n.setXYZ(b, _v.x, _v.y, _v.z); } return g; }

  const palm = new THREE.Object3D(); fxScene.add(palm); // also where the caller hangs palm effects

  // depthRange: the shadow pass must write full-range depth, the visible pass must sit in front of the world.
  const near = () => gl.depthRange(0, .05); scene.onBeforeRender = () => gl.depthRange(0, 1); scene.traverse(o => { if (o.isMesh) o.onBeforeRender = near; });

  // ---- pose data to numbers
  const A3 = a => new V3().fromArray(a), R = RN.map(n => { const P = POSES_R[n]; return { p: A3(P.p), q: basis(A3(P.f), A3(P.u), new Q4()), e: A3(P.e), g: P.g.flat() }; }), base0 = R[0];
  for (const r of R) { r.dp = r.p.clone().sub(base0.p); r.de = r.e.clone().sub(base0.e); r.dr = logQ(base0.q.clone().invert().multiply(r.q), new V3()); }
  const LP = { p: A3(HOLD_L.p), q: basis(A3(HOLD_L.f), A3(HOLD_L.u), new Q4()), e: A3(HOLD_L.e), g: HOLD_L.g.flat() };
  const nP = R.length, arms = new Spring(nP, 11, .82), fings = []; for (let i = 0; i < 5; i++) fings.push(new Spring(nP, 11, .8));
  const bk = new Spring(6, 9, .7), look = new Spring(2, 13, .62), landS = new Spring(1, 14, .5), walk = new Spring(1, 7, 1), lis = new Spring(1, 9, 1), air = new Spring(1, 8, .8), lift = new Spring(2, 16, .35);

  // cast timelines: [until, pose, stiffness, damping]
const end = [9, null, 9, .86], TL = { fire: [[.10, 'back', 34, .95], [.34, 'push', 46, .62], [.62, 'push', 16, .8], end], lightning: [[.14, 'raise', 30, .8], [.44, 'strike', 52, .58], [.74, 'strike', 16, .8], [9, null, 8.5, .86]],
    throw: [[.12, 'coil', 32, .92], [.36, 'flick', 50, .6], [.64, 'flick', 15, .8], end], sky: [[.46, 'sky', 17, .78], [.80, 'slam', 34, .66], [1.15, 'slam', 13, .85], [9, null, 7.5, .88]], ward: [[.62, 'ward', 27, .62], [.92, 'ward', 12, .9], end], self: [[.16, 'give', 24, .9], [.58, 'self', 22, .78], [.86, 'self', 12, .9], end],
    give: [[.66, 'give', 21, .74], [.92, 'give', 11, .9], end], hush: [[.14, 'ward', 30, .85], [.60, 'hush', 34, .72], [.92, 'hush', 12, .9], end], rise: [[.22, 'give', 24, .85], [.9, 'lift', 9, .9], [1.2, 'lift', 7, 1], end] };
  let act = null, actT = 99, frozen = 0, spread = 0, target = 0, next = -1; const bookGlow = {}, castGlow = new Float32Array(14), was = new Float32Array(14);
  let lastPx = 0;

  function applyHand(h, W, Qh, E, dt) { // W wrist, Qh hand orientation, E elbow anchor
    const dir = _v.copy(W).sub(E).normalize(); // where the forearm should point
    _v2.copy(h.restDir).applyQuaternion(Qh); _q2.setFromUnitVectors(_v2, dir).multiply(Qh); // forearm orientation as a delta from rest
    h.arm.quaternion.copy(_q2).multiply(h.armQ); h.arm.position.copy(h.restDir).applyQuaternion(_q2).multiplyScalar(-h.armLen).add(W);
    _q3.copy(h.arm.quaternion).invert(); h.hand.quaternion.copy(_q3).multiply(Qh).multiply(h.hQ);
    h.slv.position.copy(W); h.slv.quaternion.copy(_q2).multiply(h.alignQ);
    // cloth hangs down and trails behind movement
    if (h.first) { h.lagP.copy(W); h.first = false; }
    const l = h.lag, k = dt > 0 ? 1 / dt : 0; l.t[0] = clamp((h.lagP.x - W.x) * k * .035, -.03, .03); l.t[1] = clamp((h.lagP.y - W.y) * k * .035, -.03, .03); l.t[2] = clamp((h.lagP.z - W.z) * k * .03, -.03, .03); l.step(dt); h.lagP.copy(W);
    _q3.copy(h.slv.quaternion).invert(); h.sag.value.set(l.x[0], -.020 + l.x[1], l.x[2]).applyQuaternion(_q3);
  }
  function applyFingers(h, g) { for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) { const j = h.F[a][b], fl = -g[a * 4 + 1 + b] * DEG, sp = b === 0 ? g[a * 4] * DEG * h.s : 0; _q.set(Math.sin(fl / 2), 0, 0, Math.cos(fl / 2)); if (b === 0) { _q2.set(0, 0, Math.sin(sp / 2), Math.cos(sp / 2)); _q.premultiply(_q2); } j.o.quaternion.copy(j.q).multiply(_q); } }

  const env = new THREE.Euler();
  let clock = 0, thumbUp = 0, turning = false, turnT = 0, turnAgain = false;
  function update(dt, s) {
    dt = Math.min(dt, .1); tU.value = s.time; const real = dt; dt *= 1 - .97 * frozen; clock += dt; const t = clock, mc = s.mainCamera;
    if (camera.aspect !== mc.aspect) { camera.aspect = mc.aspect; camera.updateProjectionMatrix(); }
    // lighting into camera space
    mc.getWorldQuaternion(_q3); _q2.copy(_q3).invert(); sunV.value.copy(sunDir).applyQuaternion(_q2).normalize(); sunC.value.copy(sunColor).multiplyScalar(tune.sun); sun.color.copy(sunC.value); sun.position.copy(sun.target.position).addScaledVector(sunV.value, .95);
    env.setFromQuaternion(_q2); scene.environmentRotation.copy(env); scene.environmentIntensity = tune.env; bounce.position.set(0, 1, 0).applyQuaternion(_q2);
    spell.position.copy(light.pos); spell.color.copy(light.color); spell.visible = true;

    const on = s.listening ? 1 : 0, mic = s.mic || 0; lis.t[0] = on; lis.step(dt); const lk = lis.x[0];
    // which pose are we heading for
    if (act === 'rise' && s.channel && actT > .8) actT = .8; actT += dt; let want = on ? 1 : 0, w = 10.5, z = .74;
    if (act) { let q = null; for (const k of TL[act]) if (actT < k[0]) { q = k; break; } if (!q || (q[1] === null && actT > 2)) act = null; else { if (q[1]) want = RN.indexOf(q[1]); w = q[2]; z = q[3]; } }
    for (let i = 0; i < nP; i++) arms.t[i] = i === want ? 1 : 0; arms.w = w; arms.z = z; arms.step(dt);
    for (let f = 0; f < 5; f++) { const F = fings[f]; for (let i = 0; i < nP; i++) F.t[i] = arms.t[i]; F.w = w * [1.1, 1.02, .94, .86, .78][f]; F.z = Math.min(1, z + .04); F.step(dt); }
    // shared body motion
    const idt = dt > 0 ? 1 / dt : 0; look.t[0] = clamp((s.lookX || 0) * idt * .011, -.055, .055); look.t[1] = clamp((s.lookY || 0) * idt * .011, -.045, .045); look.step(dt);
    walk.t[0] = clamp((s.speed || 0) / 5, 0, 1.4) * (s.onGround === false ? .15 : 1); walk.step(dt); if (s.landing) landS.v[0] -= Math.min(s.landing, 1) * 1.1; landS.step(dt); air.t[0] = s.onGround === false ? 1 : 0; air.step(dt);
    const wk = walk.x[0], b = s.bob || 0, sx = look.x[0], sy = look.x[1];
    const br = Math.sin(t * 1.45), br2 = Math.sin(t * .83 + 1.1), bx = Math.sin(b) * .0085 * wk, by = -Math.abs(Math.cos(b)) * .0125 * wk + .005 * wk, drop = landS.x[0] * .5 + air.x[0] * .010;

    // ---- right hand
    const H = hands.R, P = H.pos.copy(base0.p), E = H.elbow.copy(base0.e); _v4.set(0, 0, 0);
    for (let i = 1; i < nP; i++) { const k = arms.x[i], r = R[i]; P.addScaledVector(r.dp, k); E.addScaledVector(r.de, k); _v4.addScaledVector(r.dr, k); }
    const ten = lk * (1 - clamp(1 - Math.max(0, arms.x[0]) - Math.max(0, arms.x[1]), 0, 1)); // gathering tension
    const tr = ten * (.0008 + mic * .0022);
    P.x += bx * 1.15 - sx * .55 + br2 * .0018 + Math.sin(t * 31) * tr; P.y += by * 1.1 + sy * .5 + br * .0030 + drop + Math.sin(t * 37 + 1) * tr + mic * ten * .006; P.z += Math.cos(b) * .010 * wk + Math.sin(t * .61) * .0015;
    _v4.x += sy * .9 + Math.sin(b * 2) * .018 * wk + br * .012; _v4.y += -sx * 1.1 + Math.sin(t * .7) * .012 + Math.sin(b) * .02 * wk; _v4.z += -sx * .8 + Math.sin(t * .93 + 2) * .015 + bx * 2;
    H.quat.copy(base0.q).multiply(expQ(_v4, _q)); E.x -= sx * .2;
    applyHand(H, P, H.quat, E, dt);
    for (let a = 0; a < 5; a++) for (let c = 0; c < 4; c++) { const i = a * 4 + c; let g = base0.g[i]; for (let k = 1; k < nP; k++) g += (R[k].g[i] - base0.g[i]) * fings[a].x[k];
      g += c === 0 ? Math.sin(t * .9 + a * 1.7) * .8 : Math.sin(t * (1.1 + a * .13) + a * 2.1 + c * .6) * (c === 1 ? 1.6 : 2.2) * (1 + ten * 1.2) + ten * mic * (Math.sin(t * 19 + a * 1.9) * 1.6 - 5); H.fing[i] = g; }
    applyFingers(H, H.fing);

    // ---- book and left hand
    const cast = act ? Math.exp(-Math.max(0, actT - .12) * 5) * smooth(.08, .16, actT) : 0;
    bk.t[0] = lk * -.006 - cast * .012; bk.t[1] = lk * .014 - cast * .016; bk.t[2] = lk * .006 + cast * .022; bk.t[3] = lk * .05 - cast * .10; bk.t[4] = lk * .05 + cast * .05; bk.t[5] = cast * .05; bk.step(dt); const B = bk.x;
    rig.position.set(-.142 + bx * .9 - sx * .42 + br2 * .0016 + B[0], -.106 + by * .9 + sy * .40 + Math.sin(t * 1.45 - .5) * .0028 + drop * .9 + B[1], -.500 + Math.cos(b + .6) * .006 * wk + B[2]);
    env.set(-.74 + sy * .7 + br * .008 + Math.sin(b * 2 + .5) * .012 * wk + B[3], .17 - sx * .8 + Math.sin(t * .55) * .010 + B[4], .035 - sx * .7 + Math.sin(b) * .014 * wk + br2 * .006 + B[5]); rig.quaternion.setFromEuler(env);
    const G = hands.L; G.pos.copy(LP.p).multiplyScalar(1).applyQuaternion(rig.quaternion).add(rig.position); G.quat.copy(rig.quaternion).multiply(LP.q); G.elbow.copy(LP.e); G.elbow.x += bx * .4; applyHand(G, G.pos, G.quat, G.elbow, dt);
    for (let i = 0; i < 20; i++) G.fing[i] = LP.g[i] + Math.sin(t * .8 + i) * .4 + cast * (i % 4 ? -1.5 : 0); 
    thumbUp += ((riffle.visible ? 1 : 0) - thumbUp) * (1 - Math.exp(-dt * (riffle.visible ? 11 : 4.5))); for (let i = 0; i < 4; i++) G.fing[i] += (THUMB_UP[i] - LP.g[i]) * thumbUp; // the thumb lets go while leaves pass under it, then settles again
    applyFingers(G, G.fing);
    // thumb capsule for the soft contact shadow on the page
    const th = G.F[0]; th[1].o.updateWorldMatrix(true, false); th[2].o.updateWorldMatrix(false, false); book.updateWorldMatrix(true, false); _v.setFromMatrixPosition(th[1].o.matrixWorld); book.worldToLocal(_v); glowU.uThA.value.copy(_v); _v2.set(0, .026, 0).applyMatrix4(th[2].o.matrixWorld); book.worldToLocal(_v2); glowU.uThB.value.copy(_v2);

    // pages: gusts lift the corners, a cast riffles the book
    const gust = smooth(.25, 1, .5 + .5 * Math.sin(t * .47) * Math.sin(t * .31 + 1.3)) * .020 + .0035; lift.t[0] = gust + cast * .012 + lk * .004; lift.t[1] = gust * .9 * (1 - cast) + .001 + lk * .004 + wk * .006; lift.step(dt); glowU.uLift.value.set(Math.max(0, lift.x[0]), Math.max(0, lift.x[1]));
    rbU.uSw.value.set(Math.sin(t * 1.7) * .006 - sx * .25 + bx * 1.5, Math.sin(t * 2.3 + 1) * .005 + gust * .3 + cast * .03);
    if (one) { // a single leaf, turned by hand: forward or back
      turnT += dt / (wish !== target || next >= 0 ? .30 : .62); const u = Math.min(1, turnT), e = u * u * (3 - 2 * u), b = Math.sin(Math.min(1, u * 1.25) * Math.PI) * 1.05 - Math.sin(Math.max(0, u - .6) / .4 * Math.PI) * .4, back = one < 0;
      rifU.uA.value[0] = (back ? 1 - e : e) * Math.PI; rifU.uB.value[0] = back ? -b : b; glowU.uSelR.value = back ? 0 : 1; glowU.uSelL.value = back ? 1 : 0;
      if (u >= 1) { one = 0; glowU.uOne.value = glowU.uBack.value = 0; rifU.uA.value.fill(-1); open(target, true); if (next >= 0) { const n = next; next = -1; wish = n; turnTo(n); } else if (wish !== spread) leaf(Math.sign(wish - spread)); } }
    else if (turning) { turnT += dt * 1.3; const start = i => .12 + i * .36, D = 1.5, last = PAGES - 1; // a leaf is picked up gently, hangs for a moment near the top, floats down and stays until the last one covers it
      for (let i = 0; i < PAGES; i++) { const u = clamp((turnT - start(i)) / D, 0, 1), q = u * u * u * (u * (6 * u - 15) + 10), e = clamp(q * .82 + u * .18 - .05 * Math.sin(u * 6.283), 0, 1), m = Math.sin(u * Math.PI);
        rifU.uA.value[i] = turnT < start(i) ? -1 : e * Math.PI; rifU.uB.value[i] = (Math.sin(Math.min(1, u * 1.35) * Math.PI) * .95 - Math.sin(Math.max(0, u - .55) / .45 * Math.PI) * .55) + Math.sin(t * 5.1 + i * 2) * .07 * m; }
      glowU.uMid.value = turnT >= start(0) && turnT < start(last) ? 1 : 0; glowU.uSelR.value = turnT >= start(0) ? 1 : 0;
      if (turnT >= start(last) + D) { turning = false; rifU.uA.value.fill(-1); open(target, true); if (next >= 0) { const n = next; next = -1; turnTo(n); } else if (wish !== spread) leaf(Math.sign(wish - spread)); } }
    riffle.visible = turning || one !== 0;

    // ink glow: soft while listening, bright for the spell that was spoken
    const dec = Math.exp(-dt * 1.7), soft = lk * (.16 + mic * .30 + .04 * Math.sin(t * 3.1)); for (let i = 0; i < 14; i++) { const l = glowU.uLeft.value[i]; if (was[i] > 0 && l <= 0) castGlow[i] = Math.max(castGlow[i], .95); was[i] = l; castGlow[i] *= dec; glowU.uGl.value[i] = Math.max(soft, castGlow[i]); }   // soft while listening, bright for the spell that was spoken, a wink when one is ready again
    frozen += ((s.frozen ? 1 : 0) - frozen) * (1 - Math.exp(-(s.frozen ? 12 : 5) * real)); if (frozen > .002) { skin.emissive.setRGB(.035 * frozen, .085 * frozen, .14 * frozen); for (const w of wools) w.emissive.setRGB(.02 * frozen, .05 * frozen, .09 * frozen); } else if (skin.emissive.b) { skin.emissive.setRGB(0, 0, 0); for (const w of wools) w.emissive.setRGB(0, 0, 0); }

    // palm centre, in front of the palm
    _v.set(-.004, -.045, -.085).applyQuaternion(H.quat).add(H.pos); palm.position.copy(_v); palm.quaternion.copy(H.quat); palm.updateMatrixWorld();
  }
  // ---- the open pages
  let one = 0, wish = 0; const leaf = d => { const k = spread + d; if (!inks[k]) { wish = spread; return; } one = d; turnT = 0; target = k; glowU.uInkN.value = inks[k]; glowU.uBN.value = k; glowU.uOne.value = 1; glowU.uBack.value = d < 0 ? 1 : 0; };
  // the reader's own hand: one page on or back. Turning on quickly is fine, the pages hurry along
  function browse(d) { const k = clamp(wish + d, 0, 6); if (k === wish) return false; wish = k; if (!one && !turning) leaf(Math.sign(wish - spread)); return true; }
  function open(k, hand) { spread = target = k; if (!hand) wish = k; glowU.uInkO.value = inks[k] || inks[0]; glowU.uInkN.value = glowU.uInkO.value; glowU.uBO.value = glowU.uBN.value = inks[k] ? k : 0; glowU.uSelL.value = glowU.uSelR.value = 0; glowU.uMid.value = 0; }
  function turnTo(k) { if (!inks[k]) return; wish = k; if (turning || one) { if (k !== target) next = k; else next = -1; return; } if (k === spread) return; target = k; glowU.uInkN.value = inks[k]; glowU.uBN.value = k; turning = true; turnT = 0; }
  const IDS = ['fire', 'lightning', 'freeze', 'meteor', 'shield', 'stonewall', 'blink', 'fly', 'heal', 'arise', 'link', 'copy', 'cloak', 'silence'];
  function cast(kind, pose = kind) { act = TL[pose] ? pose : 'fire'; actT = 0; const i = Math.max(0, IDS.indexOf(kind)); castGlow[i] = 1.25; turnTo(i >> 1); }
  function nudge(i) { castGlow[i] = Math.max(castGlow[i], .5); turnTo(i >> 1); }   // asked for a spell that still rests: show it
  function setRest(left, frac) { glowU.uLeft.value.set(left); glowU.uFrac.value.set(frac); }
  (async () => { for (let i = 1; i < 7; i++) try { await loadInk(i); } catch (e) { console.warn('page', i, e.message); } })();
  function castPoint(mc, out) { out.copy(palm.position).project(camera); const d = .8, h = Math.tan(mc.fov * DEG / 2) / (mc.zoom || 1); return out.set(out.x * h * mc.aspect * d, out.y * h * d, -d).applyMatrix4(mc.matrixWorld); }
  // look = {robe:'#hex', trim:'#hex', skin:'#hex'}; any may be missing
  const SKIN0 = new THREE.Color().setRGB(194 / 255, 140 / 255, 110 / 255, THREE.SRGBColorSpace), _c = new THREE.Color();
  function setLook(l) {
    if (l.robe) { _c.set(l.robe); for (const w of wools) w.color.copy(_c); lookU.uBand.value.setRGB(_c.r * .38 + .006, _c.g * .30 + .004, _c.b * .36 + .006); }
    if (l.trim) lookU.uTrim.value.set(l.trim);
    if (l.skin) { _c.set(l.skin); const r = _c.r / SKIN0.r, g = _c.g / SKIN0.g, b = _c.b / SKIN0.b, m = (r + g + b) / 3; skin.color.setRGB(m + (r - m) * .7, m + (g - m) * .7, m + (b - m) * .7); }
  }
  return { scene, fxScene, camera, update, cast, nudge, setRest, turnTo, flip: browse, page: () => spread, castPoint, setLook, palm, light, bookGlow, tune, sun, hands, _book: book, _poses: { POSES_R, HOLD_L, LP } };
}
