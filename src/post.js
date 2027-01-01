import * as THREE from 'three';
const VS = `precision highp float; in vec3 position; out vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const HEAD = `precision highp float; precision highp sampler2D; in vec2 v; layout(location=0) out vec4 o; uniform sampler2D tA; uniform vec2 uT;\n`;
const DOWN = HEAD + `uniform float uFirst; vec3 s(float x,float y){ vec3 c=texture(tA,v+vec2(x,y)*uT).rgb; if(uFirst>.5&&!(c.r+c.g+c.b>=0.)) c=vec3(0.); return uFirst>.5?min(max(c,vec3(0.)),vec3(60.))/(1.+max(c.r,max(c.g,c.b))*.10):c; }
void main(){ vec3 c=s(0.,0.)*.5+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125; if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,2.6,l)*.92+.08; } o=vec4(c,1.); }`;
const UP = HEAD + `uniform sampler2D tB; uniform float uK; void main(){ vec2 d=uT; vec3 c=texture(tA,v).rgb*4.; c+=(texture(tA,v+vec2(d.x,0.)).rgb+texture(tA,v-vec2(d.x,0.)).rgb+texture(tA,v+vec2(0.,d.y)).rgb+texture(tA,v-vec2(0.,d.y)).rgb)*2.; c+=texture(tA,v+d).rgb+texture(tA,v-d).rgb+texture(tA,v+vec2(d.x,-d.y)).rgb+texture(tA,v+vec2(-d.x,d.y)).rgb; o=vec4(c/16.*uK+texture(tB,v).rgb,1.); }`;
const FINAL = (lite) => HEAD + (lite ? '#define LITE\n' : '') + `uniform sampler2D tBloom,tSoft; uniform float uTime,uShock,uFlash,uListen,uExp,uSharp,uAspect,uGloom;
vec3 agx(vec3 c){ const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  c=A*max(c,vec3(1e-10)); c=clamp((log2(c)+12.47393)/(4.026069+12.47393),0.,1.); vec3 x2=c*c,x4=x2*x2; return 15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232; }
vec3 agxOut(vec3 c){ const mat3 I=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return I*c; }
void main(){ vec2 q=v-.5; float r2=dot(q*vec2(uAspect,1.)*.9,q*vec2(uAspect,1.)*.9); vec3 c;
  float ca=.0009+uShock*.0045; vec2 cd=q*ca*(.4+r2*3.);
  c=texture(tA,v).rgb; if(ca>.0012){ c.r=textureLod(tA,v+cd,0.).r; c.b=textureLod(tA,v-cd,0.).b; }
#ifndef LITE
  if(uSharp>0.){ vec3 m=(texture(tA,v+vec2(uT.x,0.)).rgb+texture(tA,v-vec2(uT.x,0.)).rgb+texture(tA,v+vec2(0.,uT.y)).rgb+texture(tA,v-vec2(0.,uT.y)).rgb)*.25; vec3 d=c-m; c=max(c+d*uSharp/(1.+abs(d)*4.),0.); }
#endif
  c=max(c,vec3(0.)); c+=max(texture(tBloom,v).rgb,vec3(0.))*.085;   // one bad pixel must never grow into a black square
#ifndef LITE
  // faint ghosts from the brightest light
  vec2 g=-q; vec3 gh=texture(tSoft,.5+g*.55).rgb*vec3(.5,.9,.6)+texture(tSoft,.5+g*1.35).rgb*vec3(.9,.45,.3)*.6; c+=gh*.0045*smoothstep(1.,.3,length(q)*1.2);
#endif
  c*=uExp; c*=mix(1.,.50,smoothstep(.16,1.05,r2)); c*=1.-uListen*.22*smoothstep(.10,.75,r2); c+=uFlash*vec3(.05,.06,.09);
  { float g=dot(c,vec3(.2126,.7152,.0722)); vec3 st=mix(vec3(g),c,.55)*vec3(.80,.92,1.18); c=mix(c,st,uGloom*.8*(1.-smoothstep(1.5,5.,g))); }   // storm light: cooler and greyer, but the bolt keeps its brilliance
  c=agx(c);
  // grade: gentle contrast, rich colour, cool shadows against warm light
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.34); c=pow(max(c,0.),vec3(1.22)); l=dot(c,vec3(.2126,.7152,.0722));
  c*=mix(vec3(.94,1.0,1.08),vec3(1.055,1.005,.94),smoothstep(.05,.62,l));
  c=agxOut(c);
  float n=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*vec2(531.,277.),vec2(12.9898,78.233)))*43758.5453); c+=(n-.5)*.018*(1.-l*.6);
  o=vec4(c,1.); }`;
export function createPost({ renderer, quality = 2, mobile = false }) {
  const gl = renderer.getContext(), canHalf = !!(renderer.extensions.get('EXT_color_buffer_float') || renderer.extensions.get('EXT_color_buffer_half_float')), TYPE = canHalf ? THREE.HalfFloatType : THREE.UnsignedByteType;
  // ask the driver what it can really multisample in this format, instead of trusting the global maximum
  const list = gl.getInternalformatParameter(gl.RENDERBUFFER, canHalf ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES) || [], msaa = (want) => { let b = 0; for (const n of list) if (n <= want && n > b) b = n; if (!b) for (const n of list) if (n > 0 && (!b || n < b)) b = n; return b; };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const scene = new THREE.Scene(), cam = new THREE.Camera(), mesh = new THREE.Mesh(g); mesh.frustumCulled = false; scene.add(mesh);
  const M = (fs, u) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tA: { value: null }, uT: { value: new THREE.Vector2() }, ...u } });
  const down = M(DOWN, { uFirst: { value: 0 } }), up = M(UP, { tB: { value: null }, uK: { value: 1 } }), fin = M(FINAL(mobile), { tBloom: { value: null }, tSoft: { value: null }, uTime: { value: 0 }, uShock: { value: 0 }, uFlash: { value: 0 }, uListen: { value: 0 }, uExp: { value: 1 }, uSharp: { value: .35 }, uAspect: { value: 1.7 }, uGloom: { value: 0 } });
  let samples = msaa(mobile || quality === 0 ? 2 : 4), W = 1, H = 1, levels = mobile ? 4 : 6; const k0 = mobile ? 4 : 2; let d = [], u = [];
  const post = {
    target: null,
    setSize(w, h, scale = 1) {
      W = Math.max(2, Math.round(w * scale)); H = Math.max(2, Math.round(h * scale)); post.target?.dispose(); d.forEach(t => t.dispose()); u.forEach(t => t.dispose()); d = []; u = [];
      post.target = new THREE.WebGLRenderTarget(W, H, { type: TYPE, samples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      for (let i = 0; i < levels; i++) { const k = k0 << i, o = { type: TYPE, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }; d.push(new THREE.WebGLRenderTarget(Math.max(2, W / k | 0), Math.max(2, H / k | 0), o)); if (i < levels - 1) u.push(new THREE.WebGLRenderTarget(Math.max(2, W / k | 0), Math.max(2, H / k | 0), o)); }
      fin.uniforms.uAspect.value = W / H;
    },
    begin() { renderer.setRenderTarget(post.target); renderer.clear(); },
    render({ time = 0, shock = 0, flash = 0, listen = 0, exposure = 1, gloom = 0 }) {
      const ac = renderer.autoClear; renderer.autoClear = false; let src = post.target;
      const pass = (m, t) => { mesh.material = m; renderer.setRenderTarget(t); renderer.render(scene, cam); };
      for (let i = 0; i < levels; i++) { down.uniforms.tA.value = src.texture; { const k = mobile && i === 0 ? 1.6 : 1; down.uniforms.uT.value.set(k / src.width, k / src.height); } down.uniforms.uFirst.value = i === 0 ? 1 : 0; pass(down, d[i]); src = d[i]; }
      let low = d[levels - 1]; for (let i = levels - 2; i >= 0; i--) { up.uniforms.tA.value = low.texture; up.uniforms.tB.value = d[i].texture; up.uniforms.uT.value.set(1 / low.width, 1 / low.height); up.uniforms.uK.value = 1.0; pass(up, u[i]); low = u[i]; }
      const F = fin.uniforms; F.tA.value = post.target.texture; F.tBloom.value = u[0].texture; F.tSoft.value = d[levels - 1 < 3 ? levels - 1 : 3].texture; F.uT.value.set(1 / W, 1 / H); F.uTime.value = time; F.uShock.value = shock; F.uFlash.value = flash; F.uListen.value = listen; F.uExp.value = exposure; F.uGloom.value = gloom; pass(fin, null); renderer.autoClear = ac;
    },
    setQuality(q) { samples = msaa(mobile || q === 0 ? 2 : 4); fin.uniforms.uSharp.value = q === 0 ? .2 : .35; },
  };
  return post;
}
