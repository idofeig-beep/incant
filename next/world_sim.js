import * as THREE from 'three';
// Two-texture simulation that follows the player.  A: blade displacement xz + its velocity.  B: burn, heat, trample, held-down.
const VS = `precision highp float; in vec3 position; out vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const FS = /* glsl */`precision highp float; precision highp sampler2D;
in vec2 vU; layout(location=0) out vec4 oA; layout(location=1) out vec4 oB;
uniform sampler2D uA,uB,uNoise; uniform vec2 uShift; uniform vec4 uWin; uniform float uDt,uSlow,uTime; uniform vec4 uFoot; uniform vec2 uFootV;
uniform vec4 uShock[3]; uniform vec4 uPush[8]; uniform vec4 uPushD[8]; uniform vec4 uBurn[8]; uniform int uNP,uNB,uNW,uNK; uniform vec4 uWalk[7],uWake[4],uWakeD[4];
void walker(vec2 p,vec2 c,vec2 fv,float R,vec2 x,inout vec2 F,inout vec4 b){ vec2 d=p-c; float r=dot(d,d); if(r>1.44) return; r=sqrt(r); float k=smoothstep(R,R*.25,r); vec2 dir=normalize(d+fv*.10+1e-4); F+=(dir*.95+fv*.16-x)*k*900.; b.z=max(b.z,smoothstep(.46,.16,r)); }
void main(){
  vec2 u=vU+uShift; vec4 a=vec4(0.),b=vec4(0.);
  if(all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))){ a=texture(uA,u); b=texture(uB,u); }
  vec2 p=uWin.xy+vU*uWin.w, x=a.xy, v=a.zw, F=vec2(0.);
  // spring, a little softer when charred
  F-=x*150.*(1.-.93*smoothstep(.1,.7,b.z))*(1.-.97*smoothstep(.0,.3,b.w))+v*(4.2+9.*max(b.z,0.)+12.*smoothstep(0.,.3,b.w));
  // the walker: parts the grass and presses it down
  if(uFoot.w>0.) walker(p,uFoot.xy,uFootV,uFoot.z,x,F,b);
  for(int i=0;i<uNW;i++) walker(p,uWalk[i].xy,uWalk[i].zw,.62,x,F,b);
  // air torn along by something flying over: blown apart at the front, dragged and churned behind
  for(int i=0;i<uNK;i++){ vec4 w=uWake[i],e=uWakeD[i]; vec2 q=p-w.xy; if(dot(q,q)>100.) continue; float al=dot(q,e.xy), sd=dot(q,vec2(-e.y,e.x)), back=clamp(-al/6.,0.,1.);
    float R=w.z*(1.+.35*back), lat=al>0.?length(q):max(abs(sd),max(-al-6.,0.)); float k=smoothstep(R,R*.12,lat)*(1.-back*.85)*w.w; if(k<.004) continue;
    vec2 n=textureLod(uNoise,p/3.7-e.xy*uTime*2.3,0.).rg-.5; vec2 T=normalize(q+e.xy*.3+1e-4)*(al>-1.2?1.:.55)*1.5+vec2(-e.y,e.x)*sign(sd)*.5+e.xy*(.35+1.1*smoothstep(0.,.25,back))+n*5.*(.35+back);
    F+=(T-x)*k*520.; }
  for(int i=0;i<3;i++){ vec4 s=uShock[i]; if(s.w<=0.) continue; vec2 q=p-s.xy; float l=length(q), f=s.z*24.; float g=exp(-pow((l-f)/1.5,2.)); F+=q/max(l,.15)*g*s.w*900.*exp(-s.z*1.2); }
  v+=F*uDt;
  for(int i=0;i<uNP;i++){ vec2 q=p-uPush[i].xy; float l=length(q)/uPush[i].z; if(l<1.){ float k=(1.-l*l); v+=(normalize(q+1e-4)*uPush[i].w+uPushD[i].xy)*k*k; b.w=max(b.w,uPushD[i].z*smoothstep(.72,.30,l)); } }
  b.w=max(0.,b.w-uDt/1.55);
  float vl=length(v); v*=min(1.,26./max(vl,1e-3)); x+=v*uDt; float xl=length(x); if(xl>1.7){ x*=1.7/xl; v*=.6; }
  if(uNB>0){ // torn outline: the place is warped by turned noise, so neither circles nor straight runs survive
    mat2 M=mat2(.80,.60,-.60,.80); vec2 w=texture(uNoise,M*p/4.1).gb*1.5+texture(uNoise,M*p/1.27+.4).ar*.75-1.125; float gr=texture(uNoise,M*p/.61).r-.5;
    for(int i=0;i<uNB;i++){ float R=uBurn[i].z; vec2 q=p+w*min(1.5,.35+R*.55)-uBurn[i].xy; float l=length(q)/R+gr*.5; float k=smoothstep(1.22,.50,l); if(uBurn[i].w<-1.5){ b.y=min(b.y,0.)-0.; b.y=min(b.y,-k); continue; } if(uBurn[i].w<0.){ b.x=max(0.,b.x+uBurn[i].w*k); b.y=mix(b.y,0.,k*.5); b.z=min(b.z,0.)*step(b.z,0.)+max(b.z,0.)*(1.-k*.2); if(b.z<=.02) b.z=min(b.z,-k*uPushD[i].w); continue; } b.x=max(b.x,k*uBurn[i].w); b.y=max(b.y,smoothstep(1.,.55,l)*uPushD[i].w); } }
  if(uSlow>0.){ // ten times a second: fire creeps outward through the blades, then dies from the middle
    vec2 e=vec2(1.4/float(textureSize(uB,0).x),0.); vec4 b1=texture(uB,u+e.xy),b2=texture(uB,u-e.xy),b3=texture(uB,u+e.yx),b4=texture(uB,u-e.yx);
    float hn=max(max(b1.y,b2.y),max(b3.y,b4.y)), inner=min(min(b1.x,b2.x),min(b3.x,b4.x)); float nz=texture(uNoise,p/1.1).a;
    if(b.x<.6&&hn>.42) b.y=max(b.y,hn-.045-.16*nz);
    b.x=max(b.x,min(smoothstep(.20,.5,b.y),max(max(b1.x,b2.x),max(b3.x,b4.x))-.05-.10*nz));
    b.y=b.y>0.?b.y*exp(-uSlow*mix(.30,1.05,smoothstep(.75,.98,inner))):min(0.,b.y+uSlow/15.); b.x=max(0.,b.x-uSlow/110.*step(b.y,.05)); b.z=b.z>0.?max(0.,b.z-uSlow*(.012+.016*b.z)):min(0.,b.z+uSlow/70.); }
  oA=vec4(x,v); oB=b;
}`;
export function createSim({ renderer, noise, shared, mobile }) {
  let size = 1024; const WORLD = mobile ? 40 : 80, HALF = WORLD / 2 + 1;
  const scene = new THREE.Scene(), cam = new THREE.Camera(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const U = { uA: { value: null }, uB: { value: null }, uNoise: { value: noise }, uShift: { value: new THREE.Vector2() }, uWin: shared.uWin, uDt: { value: 0 }, uSlow: { value: 0 }, uTime: shared.uTime, uFoot: { value: new THREE.Vector4() }, uFootV: { value: new THREE.Vector2() }, uShock: shared.uShock, uPush: { value: V4(8) }, uPushD: { value: V4(8) }, uBurn: { value: V4(8) }, uNP: { value: 0 }, uNB: { value: 0 }, uNW: { value: 0 }, uNK: { value: 0 }, uWalk: { value: V4(7) }, uWake: { value: V4(4) }, uWakeD: { value: V4(4) } };
  const walkers = Array.from({ length: 7 }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), on: false, ground: true })); let nk = 0;
  const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: U, depthTest: false, depthWrite: false })); m.frustumCulled = false; scene.add(m);
  let rt = [];
  function alloc(s) { size = s; rt.forEach(r => r.dispose()); rt = [0, 1].map(() => new THREE.WebGLRenderTarget(s, s, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }));
    const o = renderer.getRenderTarget(); for (const r of rt) { renderer.setRenderTarget(r); renderer.setClearColor(0, 0); renderer.clear(); } renderer.setRenderTarget(o); cur = 0; first = true; }
  let cur = 0, first = true, slow = 0, gx = 0, gz = 0; alloc(mobile ? 384 : 1024);
  const pushes = V4(32), dirs = V4(32), burns = V4(64), heats = new Float32Array(64); let np = 0, nb = 0, si = 0;
  return {
    alloc,
    walkers,
    wake(x, z, h, dx, dz, r, s) { if (nk >= 4) return; const l = Math.hypot(dx, dz) || 1, k = s * Math.exp(-Math.max(0, h - .4) / 1.5); U.uWake.value[nk].set(x, z, r, Math.min(k, 2)); U.uWakeD.value[nk].set(dx / l, dz / l, 0, 0); nk++; },
    push(x, z, r, s, dx, dz, hold) { if (np < 32) { pushes[np].set(x, z, r, s); dirs[np].set(dx, dz, hold, 0); np++; } },
    shock(x, z, s) { const v = shared.uShock.value[si]; si = (si + 1) % 3; v.set(x, z, 0, s); },
    burn(x, z, r, a, h) { if (nb < 64) { burns[nb].set(x, z, r, a); heats[nb] = h; nb++; } },
    step(dt, pos, vel, ground) {
      const texel = WORLD / size, nx = Math.round(pos.x / texel), nz = Math.round(pos.z / texel);
      U.uShift.value.set(first ? 0 : (nx - gx) / size, first ? 0 : (nz - gz) / size); gx = nx; gz = nz; first = false;
      const ox = nx * texel - WORLD / 2, oz = nz * texel - WORLD / 2; shared.uWin.value.set(ox, oz, 1 / WORLD, WORLD);
      for (const s of shared.uShock.value) if (s.w > 0) { s.z += dt; if (s.z > 2.6) s.w = 0; }
      slow += dt; U.uSlow.value = 0; if (slow > .1) { U.uSlow.value = slow; slow = 0; }
      U.uDt.value = Math.min(dt, 1 / 40); U.uFoot.value.set(pos.x, pos.z, .62, ground ? 1 : 0); U.uFootV.value.set(vel.x, vel.z);
      const a = Math.min(np, 8), b = Math.min(nb, 8);
      for (let i = 0; i < a; i++) { U.uPush.value[i].copy(pushes[i]); U.uPushD.value[i].copy(dirs[i]); }
      for (let i = 0; i < b; i++) { U.uBurn.value[i].copy(burns[i]); U.uPushD.value[i].w = heats[i]; }
      for (let i = a; i < np; i++) { pushes[i - a].copy(pushes[i]); dirs[i - a].copy(dirs[i]); } np -= a;
      for (let i = b; i < nb; i++) { burns[i - b].copy(burns[i]); heats[i - b] = heats[i]; } nb -= b;
      U.uNP.value = a; U.uNB.value = b; U.uNK.value = nk; nk = 0; let w = 0; for (const o of walkers) if (o.on && o.ground && Math.abs(o.pos.x - pos.x) < HALF && Math.abs(o.pos.z - pos.z) < HALF) U.uWalk.value[w++].set(o.pos.x, o.pos.z, o.vel.x, o.vel.z); U.uNW.value = w; const src = rt[cur], dst = rt[cur ^= 1]; U.uA.value = src.textures[0]; U.uB.value = src.textures[1];
      const o = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(dst); renderer.render(scene, cam); renderer.setRenderTarget(o); renderer.autoClear = ac;
      shared.uSimA.value = dst.textures[0]; shared.uSimB.value = dst.textures[1];
    },
  };
}
