// Third-person wizards. One shared set of vertex data; each wizard owns a skeleton, its colours and an index list
// that picks the hat, beard and hair it wears. Three draw calls up close, one beyond 20 m.
import * as THREE from 'three';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, DEG = Math.PI / 180;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const OPTIONS = {
  hat: ['Pointed hat', 'Wide brim', 'Hood', 'No hat'], beard: ['Long beard', 'Short beard', 'Clean shaven'], hair: ['Long hair', 'Short hair', 'Bald'], face: ['Weathered', 'Young', 'Stern'],
  robe: ['#20294a', '#3a1722', '#1d3a30', '#3b2a4e', '#5a4630', '#2b2d31', '#6b2f1d', '#7d7a70'],
  trim: ['#d9a54a', '#c9ccd4', '#b5683a', '#8f2f2a', '#5f8f86', '#e3d3a6', '#7a6bb0', '#3b3f46'],
  skin: ['#e0b394', '#c98f70', '#b57a56', '#99633f', '#7b4b2f', '#5a3623', '#d6a382', '#3f271b'],
  hairColor: ['#d9d6cf', '#8d8a86', '#3a3634', '#5b3a22', '#8a5a2e', '#a3401f', '#c9a567', '#1c1a1a'],
};
export function defaultLook(seed = 0) {
  let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); const r = n => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) % n; }; const pick = k => OPTIONS[k][r(OPTIONS[k].length)];
  const hat = [0, 0, 0, 1, 1, 2][r(6)]; return { hat, beard: [0, 0, 1, 2][r(4)], hair: r(2), face: r(3), robe: pick('robe'), trim: OPTIONS.trim[r(5)], skin: OPTIONS.skin[r(7)], hairColor: OPTIONS.hairColor[r(7)] };
}

// wrist position, finger direction, back-of-hand direction in chest space (chest rest frame), elbow hint; fingers as in view.js
const ARM = {
  idle:   { p: [.315, .965, -.13], f: [-.10, -.88, -.45], u: [.88, .05, -.25], e: [.55, 1.10, .25], g: [[4, 6, 14, 12], [3, 6, 14, 8], [0, 10, 18, 10], [-2, 14, 22, 12], [-5, 16, 24, 14]] },
  listen: { p: [.285, 1.300, -.385], f: [-.02, .50, -.86], u: [.18, -.84, -.48], e: [.52, .95, .05], g: [[14, -12, 6, 6], [12, -10, 4, 2], [3, -6, 8, 4], [-7, -3, 10, 6], [-17, 0, 10, 6]] },
  back:   { p: [.370, 1.420, .020], f: [.05, .95, -.12], u: [.10, .10, .99], e: [.66, 1.10, .25], g: [[6, 4, 16, 14], [6, 4, 14, 8], [1, 8, 18, 10], [-3, 12, 20, 12], [-10, 14, 20, 12]] },
  push:   { p: [.120, 1.395, -.480], f: [-.06, .92, -.35], u: [.05, .36, .93], e: [.48, 1.02, -.10], g: [[16, -16, 2, 2], [14, -14, -6, -2], [3, -12, -4, 0], [-9, -10, -2, 0], [-22, -8, -2, 0]] },
  raise:  { p: [.275, 1.800, -.170], f: [-.05, .99, -.10], u: [.25, .08, .96], e: [.60, 1.45, .12], g: [[12, -6, 8, 6], [10, -10, 0, 0], [2, -4, 6, 4], [-6, 2, 10, 6], [-14, 4, 12, 8]] },
  strike: { p: [.150, 1.180, -.450], f: [-.08, -.18, -.98], u: [.16, .97, -.17], e: [.50, .98, .02], g: [[2, 10, 26, 24], [3, -18, -12, -6], [0, 24, 46, 26], [-2, 32, 52, 30], [-4, 34, 50, 30]] },
};
const PN = Object.keys(ARM);
const TL = { fire: [[.13, 'back', 26, .95], [.38, 'push', 38, .62], [.70, 'push', 14, .8], [9, null, 8, .86]], lightning: [[.17, 'raise', 24, .8], [.48, 'strike', 42, .58], [.80, 'strike', 14, .8], [9, null, 7.5, .86]] };

const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _q = new Q4(), _q1 = new Q4(), _q2 = new Q4(), _m = new THREE.Matrix4(), _x = new V3(), _y = new V3(), _z = new V3();
function frame(dir, up, out) { _z.copy(dir).normalize().negate(); _y.copy(up).addScaledVector(_z, -up.dot(_z)).normalize(); _x.crossVectors(_y, _z); _m.makeBasis(_x, _y, _z); return out.setFromRotationMatrix(_m); }
function logQ(q, out) { const s = q.w < 0 ? -1 : 1, w = clamp(q.w * s, -1, 1), a = 2 * Math.acos(w), d = Math.sqrt(1 - w * w), k = d < 1e-5 ? 2 : a / d; return out.set(q.x * s * k, q.y * s * k, q.z * s * k); }
function expQ(v, out) { const a = v.length(); if (a < 1e-6) return out.set(v.x / 2, v.y / 2, v.z / 2, 1).normalize(); const s = Math.sin(a / 2) / a; return out.set(v.x * s, v.y * s, v.z * s, Math.cos(a / 2)); }
function rotv(x, y, z, out) { return expQ(_e.set(x, y, z), out); }
class Spring { constructor(n, w, z) { this.x = new Float64Array(n); this.v = new Float64Array(n); this.t = new Float64Array(n); this.w = w; this.z = z; }
  step(dt) { const n = Math.max(1, Math.ceil(dt * 200)), h = dt / n, k = this.w * this.w, c = 2 * this.z * this.w; for (let s = 0; s < n; s++) for (let i = 0; i < this.x.length; i++) { this.v[i] += (k * (this.t[i] - this.x[i]) - c * this.v[i]) * h; this.x[i] += this.v[i] * h; } } }

const MORPH_V = `attribute vec3 d1,d2,n1,n2; uniform vec2 uFace;`, MORPH = `transformed+=(uFace.x*d1+uFace.y*d2)*16.3835;`, MORPH_N = `objectNormal=normalize(objectNormal*(1.-uFace.x-uFace.y)+n1*uFace.x+n2*uFace.y);`;
const LIGHT_P = `uniform vec3 uSunV,uSunC; uniform vec3 uLP[4]; uniform vec3 uLC[4]; uniform float uLR[4]; uniform float uFlash; varying vec3 vWP; varying float vAO; varying vec3 vRest;
  void wLights(vec3 n,vec3 alb,float sss,inout vec3 dif){ vec3 N=inverseTransformDirection(n,viewMatrix); for(int i=0;i<4;i++){ vec3 d=uLP[i]-vWP; float l=length(d); float a=clamp(1.-l/max(uLR[i],.01),0.,1.); a*=a; dif+=alb*uLC[i]*a*clamp((dot(N,d/max(l,.01))+sss)/(1.+sss),0.,1.); } dif+=alb*vec3(.9,1.05,1.5)*uFlash*(.35+.65*clamp(N.y*.6+.4,0.,1.))*vAO; }`;
const SUN = `IncidentLight sunL; sunL.direction=uSunV; sunL.color=uSunC*PI*mix(vAO,1.,.45); sunL.visible=true; RE_Direct(sunL,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);`;

export async function createAvatars({ renderer, envMap, sunDir, sunColor, base = './assets/' }) {
  const tl = new THREE.TextureLoader(), tex = (u, srgb, rep) => new Promise((ok, no) => tl.load(base + u, t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; renderer.initTexture(t); ok(t); }, undefined, no));
  const [meta, buf, skC, skN, skR, hairT, woolN, hemN, hemM, leC, pageC] = await Promise.all([fetch(base + 'avatar/avatar.json').then(r => r.json()), fetch(base + 'avatar/avatar.bin').then(r => r.arrayBuffer()), tex('avatar/skin_c.jpg', 1), tex('avatar/skin_n.jpg'), tex('avatar/skin_r.jpg'), tex('avatar/hair.png', 0), tex('view/wool_n.jpg', 0, 1), tex('view/hem_n.jpg', 0, 1), tex('view/hem_m.jpg', 0, 1), tex('view/leather_c.jpg', 1, 1), tex('view/pages_c.jpg', 1)]);

  // ---- shared geometry
  const SPHERE = new THREE.Sphere(new V3(0, 1, 0), 1.6), GEO = {};
  for (const [k, g] of Object.entries(meta.geo)) { const at = {}, n = g.n; const F = (o, s) => new THREE.BufferAttribute(new Float32Array(buf, o, n * s), s), B8 = o => new THREE.BufferAttribute(new Int8Array(buf, o, n * 4), 4, true), U8 = (o, nm) => new THREE.BufferAttribute(new Uint8Array(buf, o, n * 4), 4, nm), I16 = o => new THREE.BufferAttribute(new Int16Array(buf, o, n * 4), 4, true);
    at.position = F(g.pos, 3); at.normal = B8(g.nor); at.uv = F(g.uv, 2); at.ids = U8(g.ids, false); at.skinIndex = U8(g.si, false); at.skinWeight = U8(g.sw, true); if (g.d1 !== undefined) { at.d1 = I16(g.d1); at.d2 = I16(g.d2); at.n1 = B8(g.n1); at.n2 = B8(g.n2); }
    GEO[k] = { at, idx: g.u32 ? new Uint32Array(buf, g.idx, g.ni) : new Uint16Array(buf, g.idx, g.ni), parts: g.parts }; }
  const cache = new Map();
  function geometry(k, parts) { const key = k + parts.join(); let g = cache.get(key); if (g) return g; const S = GEO[k], n = parts.reduce((s, p) => s + S.parts[p][1], 0), I = new S.idx.constructor(n); let o = 0; for (const p of parts) { const [a, c] = S.parts[p]; I.set(S.idx.subarray(a, a + c), o); o += c; }
    g = new THREE.BufferGeometry(); for (const a in S.at) g.setAttribute(a, S.at[a]); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = SPHERE; cache.set(key, g); return g; }

  // ---- shared light uniforms
  const Z = () => new V3(), U = { uSunV: { value: new V3() }, uSunC: { value: new THREE.Color() }, uLP: { value: [Z(), Z(), Z(), Z()] }, uLC: { value: [Z(), Z(), Z(), Z()] }, uLR: { value: new Float32Array(4).fill(1) }, uFlash: { value: 0 }, uT: { value: 0 }, tHemN: { value: hemN }, tHemM: { value: hemM }, tLea: { value: leC }, tPage: { value: pageC } };
  const api = { make, OPTIONS, defaultLook, lights: null, flash: 0, tune: { sun: 1, env: 1 } };
  let stamp = -1; // once per rendered frame: sun into view space, spell lights
  function perFrame(r, s, cam) { if (stamp === r.info.render.frame) return; stamp = r.info.render.frame; U.uSunV.value.copy(sunDir).transformDirection(cam.matrixWorldInverse); U.uSunC.value.copy(sunColor).multiplyScalar(api.tune.sun); U.uFlash.value = api.flash; U.uT.value = performance.now() / 1000;
    for (let i = 0; i < 4; i++) { const l = api.lights && api.lights[i]; if (l) { U.uLP.value[i].copy(l.pos); U.uLC.value[i].set(l.color.r, l.color.g, l.color.b); U.uLR.value[i] = l.radius; } else U.uLC.value[i].set(0, 0, 0); } }

  const vCommon = v => v.replace('#include <common>', '#include <common>\nattribute vec4 ids; varying vec3 vWP; varying float vAO; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest=position; vAO=ids.y/255.;').replace('#include <project_vertex>', '#include <project_vertex>\n vWP=(modelMatrix*vec4(transformed,1.)).xyz;');

  function clothMat(own) {
    const m = new THREE.MeshStandardMaterial({ name: 'avCloth', envMap, normalMap: woolN, roughness: 1 });
    m.customProgramCacheKey = () => 'avCloth'; m.onBeforeCompile = s => { Object.assign(s.uniforms, U, own);
      s.vertexShader = vCommon(s.vertexShader).replace('#include <common>', '#include <common>\nvarying float vId; uniform vec3 uSway; uniform vec4 uKick; uniform float uDroop; uniform float uT; uniform float uGust;')
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
          vId=ids.x; if(ids.z<128.){ float w=ids.z/127., w2=w*w; // skirt: trails behind, knees and feet push it out, hem ripples
            transformed.xz+=uSway.xz*w2; float fr=smoothstep(.12,-.16,position.z);
            vec2 kr=vec2(position.x-.10,position.x+.10); float R=exp(-kr.x*kr.x/.016),Lf=exp(-kr.y*kr.y/.016);
            transformed.z+=w2*(min(uKick.x,0.)*R+min(uKick.y,0.)*Lf)*fr*1.15+w2*(max(uKick.x,0.)*R+max(uKick.y,0.)*Lf)*(1.-fr)*.9;
            transformed.y+=w2*(uKick.z*R+uKick.w*Lf)*fr*.5;
            float rp=sin(uT*2.3+position.x*9.+position.z*7.)*.012+sin(uT*3.9-position.x*14.+position.z*11.)*.006; transformed.xz+=normalize(position.xz+.001)*rp*w2*(1.+uGust*2.5);
          } else { float w=(ids.z-128.)/127.; transformed.y-=w*uDroop; transformed.xz+=uSway.xz*w*.35; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vId; uniform vec3 uPal[11]; uniform sampler2D tHemN,tHemM,tLea,tPage;\n`)
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LIGHT_P)
        .replace('#include <map_fragment>', `int id=int(vId+.5); vec2 tuv=vNormalMapUv; float gold=texture2D(tHemM,tuv).r; vec3 lea=texture2D(tLea,tuv*.9).rgb; vec3 pag=texture2D(tPage,tuv).rgb; vec3 col=uPal[id];
          float rgh=.93,met=0.,nk=1.; if(id==1){ col=mix(uPal[0]*.34+.004,uPal[1],gold); rgh=mix(.9,.38,gold); met=gold*.9; } else if(id==3){ col=lea*uPal[3]*3.; rgh=.52; nk=.25; } else if(id==4){ rgh=.34; met=1.; nk=.1; } else if(id==7){ col=pag; rgh=.85; nk=0.; } else if(id==8){ rgh=.5; nk=0.; } else if(id==9){ rgh=.7; nk=1.5; } else if(id==10){ col*=.72+.28*sin(tuv.y*130.)*sin(tuv.y*57.+tuv.x*3.); nk=0.; } else if(id==5){ nk=.35; rgh=.6; }
          diffuseColor.rgb=col;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met;')
        .replace('#include <normal_fragment_maps>', `vec3 mapN=texture2D(normalMap,vNormalMapUv).xyz*2.-1.; vec3 hN=texture2D(tHemN,vNormalMapUv).xyz*2.-1.; if(id==1)mapN=hN; mapN.xy*=nk*1.1; normal=normalize(tbn*mapN);`)
        .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n' + SUN)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float fz=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),3.)*(id==0||id==6?1.:0.); reflectedLight.indirectDiffuse*=vAO*(1.+fz*1.3); reflectedLight.indirectSpecular*=vAO; reflectedLight.directDiffuse*=1.+fz*.8;
          vec3 wd=vec3(0.); wLights(normal,diffuseColor.rgb,id==8?.4:.1,wd); reflectedLight.directDiffuse+=wd;`); };
    return m;
  }
  function skinMat(own) {
    const m = new THREE.MeshStandardMaterial({ name: 'avSkin', envMap, map: skC, normalMap: skN, roughnessMap: skR, roughness: 1 });
    m.customProgramCacheKey = () => 'avSkin'; m.onBeforeCompile = s => { Object.assign(s.uniforms, U, own);
      s.vertexShader = vCommon(s.vertexShader).replace('#include <common>', '#include <common>\nvarying vec3 vMsk;' + MORPH_V).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + MORPH_N).replace('vRest=position;', `vRest=position; vMsk=vec3(ids.w/255.,ids.z/127.,ids.x); ${MORPH}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMsk; uniform vec3 uTint,uHair; uniform vec4 uCover;\n').replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LIGHT_P)
        .replace('#include <map_fragment>', `#include <map_fragment>\n float eye=step(.5,vMsk.z); diffuseColor.rgb*=mix(uTint,vec3(1.),eye); float hm=clamp(max(vMsk.x*uCover.x,vMsk.y*uCover.y),0.,1.)*(1.-eye); diffuseColor.rgb=mix(diffuseColor.rgb,uHair*.75,hm);`)
        .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
          float shade=1.-uCover.z*smoothstep(1.575,1.665,vRest.y)*step(1.42,vRest.y)*.62; vec3 sc0=uSunC;\n` + SUN.replace('uSunC*PI', 'uSunC*PI*mix(shade,1.,.55)'))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float ao=mix(vAO*shade,max(vAO*shade,.75),eye); reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=mix(ao*ao,1.,eye);
          vec3 Ng=normalize(vNormal); float d=dot(Ng,uSunV); vec3 wk=vec3(.42,.16,.09); vec3 wr=clamp((d+wk)/(1.+wk),0.,1.); wr=max(wr*wr-clamp(d,0.,1.)*clamp(d,0.,1.),0.);
          reflectedLight.directDiffuse+=diffuseColor.rgb*uSunC*ao*wr*.55*(1.-eye); vec3 wd=vec3(0.); wLights(normal,diffuseColor.rgb,.35,wd); reflectedLight.directDiffuse+=wd;`); };
    return m;
  }
  function hairMat(own) {
    const m = new THREE.MeshStandardMaterial({ name: 'avHair', envMap, map: hairT, roughness: .58, side: THREE.DoubleSide, alphaTest: .38 }); m.alphaToCoverage = true;
    m.customProgramCacheKey = () => 'avHair'; m.onBeforeCompile = s => { Object.assign(s.uniforms, U, own);
      s.vertexShader = vCommon(s.vertexShader).replace('#include <common>', '#include <common>\nvarying float vTn; uniform float uT; uniform float uGust;' + MORPH_V).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + MORPH_N).replace('vRest=position;', `vRest=position; vTn=ids.w/255.; ${MORPH} float tp=1.-uv.y; transformed.xz+=vec2(sin(uT*2.1+position.x*40.+vTn*6.),cos(uT*1.7+vTn*9.))*.0035*tp*tp*(1.+uGust*2.);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTn; uniform vec3 uHair; uniform vec4 uCover;\n').replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LIGHT_P)
        .replace('#include <map_fragment>', `if(uCover.w>.5&&vRest.y+.10*vRest.z>1.676)discard; vec4 hx=texture2D(map,vMapUv); float dxA=fwidth(vMapUv.y)*512.; diffuseColor.a=clamp(hx.a*(1.+.25*max(0.,log2(max(dxA,1.)))),0.,1.); float root=vMapUv.y; diffuseColor.rgb=uHair*(.26+.95*hx.r)*(.82+.36*vTn)*mix(1.12,.62,root*root);`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);')
        .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n float shade=1.-uCover.z*smoothstep(1.575,1.665,vRest.y)*.55;\n' + SUN.replace('uSunC*PI', 'uSunC*PI*shade'))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float ao=vAO*shade; reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao*.6;
          vec3 T=normalize(dFdx(-vViewPosition)*dFdy(vMapUv.x)-dFdy(-vViewPosition)*dFdx(vMapUv.x)+1e-9); vec3 Hh=normalize(uSunV+geometryViewDir); float th=dot(T,Hh+normal*(hx.r-.5)*.35); float sp=pow(sqrt(max(0.,1.-th*th)),60.);
          reflectedLight.directSpecular+=uSunC*(uHair*.5+.02)*sp*.30*ao*clamp(dot(normal,uSunV)*.6+.5,0.,1.); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunC*pow(clamp(dot(geometryViewDir,-uSunV),0.,1.),4.)*.25*ao;
          vec3 wd=vec3(0.); wLights(normal,diffuseColor.rgb,.4,wd); reflectedLight.directDiffuse+=wd;`); };
    return m;
  }
  // soft contact shadow
  const blobG = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), blobM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){float d=length(v);float a=smoothstep(1.,.1,d);gl_FragColor=vec4(0.,0.,0.,a*a*.62);}' });

  // ---- rest data
  const BI = {}; meta.bones.forEach((b, i) => BI[b.n] = i); const H = meta.bones.map(b => new V3().fromArray(b.h)), flex = {}; for (const k in meta.flex) flex[k] = [new V3().fromArray(meta.flex[k][0]), new V3().fromArray(meta.flex[k][1])];
  const mat3q = a => { const m = new THREE.Matrix4().set(a[0][0], a[1][0], a[2][0], 0, a[0][1], a[1][1], a[2][1], 0, a[0][2], a[1][2], a[2][2], 0, 0, 0, 0, 1); return new Q4().setFromRotationMatrix(m); };
  const restInv = { R: mat3q(meta.handR).invert(), L: mat3q(meta.handL).invert() }, arr = a => new V3().fromArray(a);
  const P = PN.map(n => { const a = ARM[n]; return { p: arr(a.p), q: frame(arr(a.f), arr(a.u), new Q4()), e: arr(a.e), g: a.g.flat() }; }), P0 = P[0]; for (const r of P) { r.dp = r.p.clone().sub(P0.p); r.de = r.e.clone().sub(P0.e); r.dr = logQ(P0.q.clone().invert().multiply(r.q), new V3()); }
  const limb = (s, e, w) => { const a = H[BI[s]], b = H[BI[e]], c = H[BI[w]], u = b.clone().sub(a), f = c.clone().sub(b), n = new V3().crossVectors(u, f).normalize(); return { s: a, e: b, w: c, lu: u.length(), lf: f.length(), qu: frame(u, n, new Q4()).invert(), qf: frame(f, n, new Q4()).invert() }; };
  const LR = limb('upR', 'foR', 'haR'), LL = limb('upL', 'foL', 'haL');
  const BOOK = { p: new V3(-.100, 1.215, -.335), q: frame(new V3(.10, -.80, -.62).normalize(), new V3(.05, .62, -.80), new Q4()) }; // book space: y up the page, z out of it
  const HOLDQ = frame(new V3(-.04, 1, .02), new V3(.06, .02, -1), new Q4()), HOLDP = new V3(.046, -.193, -.0535);

  function make(look) {
    const group = new THREE.Group(), bones = meta.bones.map(b => { const o = new THREE.Bone(); o.name = b.n; return o; }); meta.bones.forEach((b, i) => { if (b.p >= 0) { bones[b.p].add(bones[i]); bones[i].position.copy(H[i]).sub(H[b.p]); } else { group.add(bones[i]); bones[i].position.copy(H[i]); } });
    const B = {}; meta.bones.forEach((b, i) => B[b.n] = bones[i]); const sk = new THREE.Skeleton(bones, H.map(h => new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z)));
    const own = { uPal: { value: Array.from({ length: 11 }, () => new THREE.Color()) }, uSway: { value: new V3() }, uKick: { value: new THREE.Vector4() }, uDroop: { value: .035 }, uGust: { value: 0 }, uFace: { value: new THREE.Vector2() }, uTint: { value: new THREE.Color(1, 1, 1) }, uHair: { value: new THREE.Color() }, uCover: { value: new THREE.Vector4() } };
    const cm = clothMat(own), sm = skinMat(own), hm = hairMat(own), lod = new THREE.LOD(), near = new THREE.Group(); const mk = (g, m) => { const o = new THREE.SkinnedMesh(g, m); o.bind(sk, new THREE.Matrix4()); o.boundingSphere = SPHERE; o.onBeforeRender = perFrame; return o; };
    const e0 = geometry('cloth', ['base']), mc = mk(e0, cm), ms = mk(geometry('skin', ['head', 'eyer', 'eyel', 'handR', 'handL']), sm), mh = mk(geometry('hair', ['brow']), hm), mf = mk(geometry('cloth', ['lod_base']), cm); near.add(mc, ms, mh); lod.addLevel(near, 0); lod.addLevel(mf, 18, .08); group.add(lod);
    const blob = new THREE.Mesh(blobG, blobM); blob.position.y = .03; blob.renderOrder = -1; group.add(blob);

    function setLook(l) { l = Object.assign(defaultLook(1), l); const hat = clamp(l.hat | 0, 0, 3), bd = clamp(l.beard | 0, 0, 2), hr = clamp(l.hair | 0, 0, 2), fc = clamp(l.face | 0, 0, 2), hood = hat === 2;
      const hp = hat === 3 ? ['cowl'] : hood ? ['hat2'] : ['hat' + hat, 'cowl']; mc.geometry = geometry('cloth', ['base', ...hp]); const hx = ['brow']; if (bd < 2) hx.push('beard' + bd); if (hr < 2 && !hood) hx.push('hair' + hr); mh.geometry = geometry('hair', hx); mf.geometry = geometry('cloth', ['lod_base', 'lod_skin', ...hp.map(p => 'lod_' + p), ...hx.slice(1).map(p => 'lod_' + p)]);
      own.uFace.value.set(fc === 1 ? 1 : 0, fc === 2 ? 1 : 0); own.uCover.value.set(bd === 0 ? .95 : bd === 1 ? .9 : .10, hr === 2 ? .10 : 1, hat === 0 ? .8 : hat === 1 ? 1 : hood ? .75 : 0, hat < 2 ? 1 : 0);
      const C = own.uPal.value, c = C[0].set(l.robe); C[1].set(l.trim); C[2].setRGB(.48, .37, .24); C[3].setRGB(.36, .40, .42); C[4].setRGB(.78, .50, .20); C[5].copy(c).multiplyScalar(.45).lerp(_col.setRGB(.10, .03, .03), .35); const lum = (c.r + c.g + c.b) / 3; C[6].copy(c).lerp(_col.setRGB(lum, lum, lum), .35).multiplyScalar(.50); C[10].setRGB(.62, .50, .34);
      const sk0 = C[8].set(l.skin), r = sk0.r / SK0.r, g = sk0.g / SK0.g, b = sk0.b / SK0.b, m = (r + g + b) / 3; own.uTint.value.setRGB(m + (r - m) * .7, m + (g - m) * .7, m + (b - m) * .7); own.uHair.value.set(l.hairColor); C[9].copy(own.uHair.value).multiplyScalar(.8); return l; }

    // ---- motion
    const arms = new Spring(PN.length, 9, .8), fings = [0, 1, 2, 3, 4].map(() => new Spring(PN.length, 9, .8)), body = new Spring(6, 9, .8), sway = new Spring(3, 7, .38), lag = new Spring(2, 8, .45), walk = new Spring(1, 7, 1), soft = new Spring(3, 12, .5);
    let t = Math.random() * 50, ph = Math.random() * 6, act = null, actT = 9, yaw = null, pvx = 0, pvz = 0; const seed = t, fing = new Float64Array(20), T = { chest: new Q4(), root: new Q4() }, chestP = new V3();

    function solve(L, W, hint, bu, bf, bh, qh, qChest) { // two-bone arm in model space; chest moved rigidly by (qChest, chestP)
      _a.copy(L.s).sub(H[BI.chest]).applyQuaternion(qChest).add(chestP); _b.copy(W).sub(_a); let d = _b.length(); const mx = (L.lu + L.lf) * .985; if (d > mx) { _b.multiplyScalar(mx / d); d = mx; W.copy(_a).add(_b); } if (d < .12) d = .12;
      const ca = clamp((L.lu * L.lu + d * d - L.lf * L.lf) / (2 * L.lu * d), -1, 1), h = L.lu * Math.sqrt(1 - ca * ca); _b.normalize(); _c.copy(hint).sub(_a); _c.addScaledVector(_b, -_c.dot(_b)).normalize(); _d.copy(_a).addScaledVector(_b, L.lu * ca).addScaledVector(_c, h); // elbow
      _c.copy(_d).sub(_a); _b.copy(W).sub(_d); _a.crossVectors(_c, _b).normalize(); // bend axis
      frame(_c, _a, _q1).multiply(L.qu); frame(_b, _a, _q2).multiply(L.qf); _q.copy(qChest).invert(); bu.quaternion.copy(_q).multiply(_q1); _q1.invert(); bf.quaternion.copy(_q1).multiply(_q2); _q2.invert(); bh.quaternion.copy(_q2).multiply(qh); }

    function update(dt, s) {
      dt = clamp(dt, 0, .1); t += dt; actT += dt; const sp = s.speed || 0, on = s.listening ? 1 : 0, talk = s.talk || 0; if (yaw === null) yaw = s.yaw || 0; let dy = (s.yaw || 0) - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw = s.yaw || 0; group.rotation.y = yaw; const turn = dt > 0 ? clamp(dy / dt, -6, 6) : 0;
      walk.t[0] = s.onGround === false ? .15 : clamp(sp / 4.5, 0, 1.5); walk.step(dt); const wk = walk.x[0], vx = s.vx || 0, vz = s.vz || 0, fw = sp > .2 ? clamp(vz / sp, -1, 1) : 1; ph += dt * (sp > .15 ? 2.2 + sp * 1.25 : 0);
      const br = Math.sin(t * 1.5 + seed), sl = Math.sin(t * .6 + seed), st = Math.sin(ph), ct = Math.cos(ph), stride = .24 * Math.min(wk, 1.15);
      // body springs: lean with velocity and acceleration
      const ax = dt > 0 ? (vx - pvx) / dt : 0, az = dt > 0 ? (vz - pvz) / dt : 0; pvx += (vx - pvx) * Math.min(1, dt * 10); pvz += (vz - pvz) * Math.min(1, dt * 10);
      const castK = act ? Math.exp(-Math.max(0, actT - .18) * 4) * smooth(.08, .2, actT) : 0, wind = act && actT < .16 ? 1 : 0;
      body.t[0] = -vz * .020 - clamp(az, -20, 20) * .003 - castK * .16 + wind * .10; body.t[1] = -vx * .016 - clamp(ax, -20, 20) * .002; body.t[2] = turn * .03 + castK * .30 - wind * .32 + on * -.06; body.t[3] = on * .03 + talk * .03; body.t[4] = s.onGround === false ? .05 : 0; body.step(dt);
      const lean = body.x[0], roll = body.x[1], twist = body.x[2];
      // root and legs
      const bob = -Math.abs(ct) * .030 * wk + .012 * wk, R = B.root; R.position.set(st * .012 * wk, H[BI.root].y + bob + body.x[4], H[BI.root].z); rotv(lean * .35, st * .07 * wk, roll * .35 - ct * .020 * wk, R.quaternion); rotv(lean * .35 + br * .006, twist * .4 - st * .05 * wk, roll * .35 + ct * .02 * wk, B.spine.quaternion); rotv(lean * .30 + br * .012 + body.x[3], twist * .6 - st * .07 * wk + sl * .015, roll * .3 + ct * .015 * wk, B.chest.quaternion);
      T.root.copy(R.quaternion); T.chest.copy(R.quaternion).multiply(B.spine.quaternion); chestP.copy(H[BI.chest]).sub(H[BI.spine]).applyQuaternion(T.chest); _a.copy(H[BI.spine]).sub(H[BI.root]).applyQuaternion(T.root); chestP.add(_a).add(R.position); T.chest.multiply(B.chest.quaternion);
      const pitch = clamp(s.pitch || 0, -1.1, 1.0), hx = -lean * .7 + Math.sin(t * .9 + seed) * .012 + talk * .05 * Math.sin(t * 7.3), hy = -twist * .7 - turn * .02 + sl * .03; rotv(pitch * .35 + hx * .4, hy * .4, 0, B.neck.quaternion); rotv(pitch * .55 + hx * .6, hy * .6, -roll * .5 + Math.sin(t * .47) * .012, B.head.quaternion); rotv(-clamp(talk * 1.5, 0, 1) * (.07 + .06 * Math.sin(t * 21)) - .005, 0, 0, B.jaw.quaternion);
      for (let i = 0; i < 2; i++) { const a = ph + i * Math.PI, f = i ? B.ftL : B.ftR, h = H[i ? BI.ftL : BI.ftR], z = -Math.sin(a) * stride, l = Math.max(0, Math.cos(a)) * .11 * Math.min(wk, 1); _a.set(h.x + Math.sign(h.x) * .0 + Math.sin(a) * stride * clamp(vx / Math.max(sp, .3), -1, 1) * -.8, h.y + l, h.z + z * fw).sub(R.position); _q.copy(R.quaternion).invert(); f.position.copy(_a).applyQuaternion(_q); rotv(-Math.sin(a) * .35 * fw * wk - l * 2, h.x > 0 ? -.12 : .12, 0, f.quaternion); if (i) { own.uKick.value.y = z * fw * 1.0; own.uKick.value.w = l; } else { own.uKick.value.x = z * fw * 1.0; own.uKick.value.z = l; } }
      // right arm
      let want = on, w = 8.5, z = .76; if (act) { let k = null; for (const e of TL[act]) if (actT < e[0]) { k = e; break; } if (!k || (!k[1] && actT > 1.8)) act = null; else { if (k[1]) want = PN.indexOf(k[1]); w = k[2]; z = k[3]; } }
      for (let i = 0; i < PN.length; i++) arms.t[i] = i === want ? 1 : 0; arms.w = w; arms.z = z; arms.step(dt); for (let f = 0; f < 5; f++) { const F = fings[f]; F.t.set(arms.t); F.w = w * [1.1, 1.02, .94, .86, .78][f]; F.z = Math.min(1, z + .04); F.step(dt); }
      const W = _pw.copy(P0.p), E = _pe.copy(P0.e); _pr.set(0, 0, 0); for (let i = 1; i < PN.length; i++) { const k = arms.x[i]; W.addScaledVector(P[i].dp, k); E.addScaledVector(P[i].de, k); _pr.addScaledVector(P[i].dr, k); } const rest = clamp(1 - arms.x[1] - arms.x[2] - arms.x[3] - arms.x[4] - arms.x[5], 0, 1);
      W.z += st * .13 * wk * rest * fw; W.y += Math.abs(st) * .03 * wk * rest + br * .004 + on * Math.sin(t * 2.1) * .006; W.x += sl * .006; _pr.x += st * .25 * wk * rest * fw + br * .02; _pr.y += Math.sin(t * .8) * .04;
      _qh.copy(P0.q).multiply(expQ(_pr, _q)); _qh.premultiply(T.chest).multiply(restInv.R); W.sub(H[BI.chest]).applyQuaternion(T.chest).add(chestP); E.sub(H[BI.chest]).applyQuaternion(T.chest).add(chestP); solve(LR, W, E, B.upR, B.foR, B.haR, _qh, T.chest);
      for (let a = 1; a <= 5; a++) { for (let k = 0; k < 4; k++) { const i = (a - 1) * 4 + k; let g = P0.g[i]; for (let n = 1; n < PN.length; n++) g += (P[n].g[i] - P0.g[i]) * fings[a - 1].x[n]; fing[i] = g + (k ? Math.sin(t * (1.1 + a * .13) + a * 2.1 + k * .6) * 2 * (1 + on) : 0); }
        for (let k = 1; k < 4; k++) { const n = FN[a * 4 + k], f = flex[n]; _q.setFromAxisAngle(f[0], -fing[(a - 1) * 4 + k] * DEG); if (k === 1) { _q1.setFromAxisAngle(f[1], fing[(a - 1) * 4] * DEG); _q.premultiply(_q1); } B[n].quaternion.copy(_q); } }
      // left arm follows the book
      _q2.copy(BOOK.q); _qb.copy(T.chest).multiply(_q2); rotv(br * .015 - castK * .12 + st * .02 * wk, sl * .02, ct * .03 * wk, _q); _qb.multiply(_q); W.copy(BOOK.p); W.y += br * .004 - on * .02 + ct * .008 * wk - castK * .03; W.sub(H[BI.chest]).applyQuaternion(T.chest).add(chestP); _a.copy(HOLDP).applyQuaternion(_qb); W.add(_a); _qh.copy(_qb).multiply(HOLDQ).multiply(restInv.L); E.set(-.55, 1.0, .05).sub(H[BI.chest]).applyQuaternion(T.chest).add(chestP); solve(LL, W, E, B.upL, B.foL, B.haL, _qh, T.chest);
      // cloth, hat tip, beard and hair trail behind
      const gust = smooth(.3, 1, .5 + .5 * Math.sin(t * .47) * Math.sin(t * .31 + 1.3)); own.uGust.value = gust; sway.t[0] = clamp(-vx * .030 - ax * .002 + turn * .0, -.16, .16) + .02 * gust; sway.t[2] = clamp(vz * .026 + az * .002, -.16, .16); sway.t[1] = 0; sway.step(dt); own.uSway.value.set(sway.x[0] - lean * 0, 0, sway.x[2]);
      soft.t[0] = clamp(vz * .05 + az * .004, -.5, .5) + gust * .05 * Math.sin(t * 2.2); soft.t[1] = clamp(-vx * .05 - ax * .004 + turn * -.05, -.5, .5) + gust * .06 * Math.sin(t * 1.7); soft.t[2] = bob * 2; soft.step(dt); rotv(soft.x[0] * .5 + soft.x[2] * 1.5, 0, soft.x[1] * .5, B.hat.quaternion); rotv(-clamp(soft.x[0], -.1, .5) * .8 - pitch * .55 * smooth(0, -1, pitch) + .0, 0, soft.x[1] * .7, B.beard.quaternion); rotv(-soft.x[0] * .6 - Math.max(0, pitch) * .5, 0, soft.x[1] * .6, B.hair.quaternion);
      own.uDroop.value = .030 + .025 * (arms.x[1] + arms.x[3] + arms.x[4]);
    }
    const FN = []; for (let a = 1; a <= 5; a++) for (let k = 1; k < 4; k++) FN[a * 4 + k] = `f${a}${k}`;
    setLook(look); update(1 / 60, {});
    return { group, setLook, update, bones: B, cast(kind) { act = kind === 'lightning' ? 'lightning' : 'fire'; actT = 0; },
      palm(out) { B.haR.updateWorldMatrix(true, false); return out.copy(PALM).applyMatrix4(B.haR.matrixWorld); }, head(out) { B.head.updateWorldMatrix(true, false); return out.set(0, .06, -.04).applyMatrix4(B.head.matrixWorld); },
      dispose() { cm.dispose(); sm.dispose(); hm.dispose(); sk.dispose(); } };
  }
  const SK0 = new THREE.Color().setRGB(194 / 255, 140 / 255, 110 / 255, THREE.SRGBColorSpace), _col = new THREE.Color(), _pw = new V3(), _pe = new V3(), _pr = new V3(), _qh = new Q4(), _qb = new Q4(), PALM = new V3(-.004, -.045, -.085).applyQuaternion(mat3q(meta.handR));
  return api;
}
