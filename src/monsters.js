// The five monsters of the field. Models are baked (assets/monsters/monsters.bin, made by tools/monster_build.py);
// every frame each of them gets a fresh pose from springs and planted feet, written as matrices into ONE small texture.
// Drawn instanced: one call per kind and detail level, one for shadows, glints and health bars, one for flying bits.
import * as THREE from 'three';
import { FOG } from './world_glsl.js';

const MAX = 64, ZERO = MAX - 1, NB = 24, HEAD = 8, TW = HEAD + NB * 3, ROW = TW * 4, TAU = Math.PI * 2, { sin, cos, sqrt, abs, min, max, hypot, exp, floor, PI } = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const MOSS = 0, BARK = 1, STONE = 2, BONE = 3, CLOTH = 4, CAP = 5, VOID = 6, EYE = 7, LEAF = 8, STRAW = 9, FLESH = 10, EMBER = 11, THORN = 12, RED = 13, ROPE = 14, METAL = 15, SPOT = 16;
// what each is made of (linear colours are made from these), its eyes, its inner fire, where that fire sits, how coarse its grain is
const KIND = {
  mossling: { r: .38, h: .95, hit: .32, far: 11, halo: [.15, .11, .8], blob: [.62, .62], bits: [MOSS, CAP, LEAF, BARK], grain: 1.5, eye: [5.2, 3.6, .55], core: [0, 0, 0], at: [0, 0, 0, 0], mat: { [MOSS]: '#566b2c', [BARK]: '#6b4b31', [BONE]: '#e9dcb8', [CAP]: '#8c3d26', [VOID]: '#170d0a', [LEAF]: '#7fa136', [FLESH]: '#b8956a', [RED]: '#8a5a34', [SPOT]: '#eadcbc' } },
  husk: { r: .42, h: 1.9, hit: .5, far: 16, halo: [.15, .11, .8], blob: [.62, .62], bits: [CLOTH, STRAW, BARK, EMBER], grain: 1, eye: [9.5, 3.1, .45], core: [3.2, .75, .10], at: [0, 1.62, -.06, .085], mat: { [BARK]: '#2b211c', [BONE]: '#cdbf9b', [CLOTH]: '#57463a', [SPOT]: '#a07e52', [VOID]: '#0c0705', [STRAW]: '#c79b48', [EMBER]: '#3a1208', [RED]: '#682a20', [ROPE]: '#a98a58' } },
  wisp: { r: .45, h: 1.5, hit: .55, far: 15, halo: [.16, .12, .8], blob: [.55, .45], bits: [CLOTH, CLOTH, EYE], grain: 1, eye: [1.3, 7.2, 4.9], core: [.42, 2.5, 1.65], at: [0, .74, -.02, .30], mat: { [BONE]: '#b9d6c4', [CLOTH]: '#76858a', [VOID]: '#040807', [EMBER]: '#20604c', [METAL]: '#5d5148' } },
  brute: { r: .85, h: 3.0, hit: .8, far: 24, halo: [.26, .17, .95], blob: [1.30, 1.05], bits: [STONE, STONE, MOSS, STONE], grain: .62, eye: [8.5, 4.6, .65], core: [0, 0, 0], at: [0, 0, 0, 0], mat: { [MOSS]: '#50652c', [BARK]: '#4a3728', [STONE]: '#8b8578', [BONE]: '#cfc4a4', [CAP]: '#b0502c', [LEAF]: '#a8a03c', [FLESH]: '#d3c19a', [ROPE]: '#5f3e26', [METAL]: '#8a7f76' } },
  'bramble king': { r: 1.3, h: 4.6, hit: .75, far: 60, halo: [.24, .18, .7], blob: [1.75, 1.65], bits: [LEAF, BARK, RED, THORN], grain: .55, eye: [11, 1.9, .9], core: [3.6, .42, .16], at: [0, 2.57, -.18, .24], mat: { [MOSS]: '#6b7a3a', [BARK]: '#57402f', [BONE]: '#d8cba6', [VOID]: '#0b0606', [LEAF]: '#4f6a26', [EMBER]: '#5a0f0a', [THORN]: '#8e5a3c', [RED]: '#7a1a20' } },
};
const NAMES = Object.keys(KIND), ANIM = { idle: 0, walk: 1, attack: 2, cast: 3, hurt: 4, stunned: 5, die: 6, spawn: 7 }, WIND = [.86, .51];

// ------------------------------------------------------------------------------------------------ shaders
const NOISE = `float h3(vec3 p){ p=fract(p*.3183+vec3(.1,.2,.3)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 nz(vec3 v){ return v/max(length(v),1e-5); }`;
const LIGHT = `uniform vec3 uSunDir,uSunCol,uAmb; uniform vec2 uTune; uniform float uFlash; uniform vec4 uLPos[4]; uniform vec3 uLCol[4];
vec3 sky(vec3 d,vec3 S,vec3 A){ float s=clamp(dot(d,uSunDir),0.,1.); vec3 c=mix(vec3(.86,.80,.74),vec3(.30,.44,.70),smoothstep(.0,.65,d.y))*A*1.5; c+=S*(pow(s,6.)*.16+pow(s,60.)*.9); return mix(vec3(.17,.20,.07)*A*1.5,c,smoothstep(-.10,.06,d.y)); }
vec3 spells(vec3 w,vec3 N){ vec3 l=vec3(0.); for(int i=0;i<4;i++){ vec3 d=uLPos[i].xyz-w; float R=max(uLPos[i].w,.01),q=dot(d,d)/(R*R); if(q<1.){ float a=1.-q; l+=uLCol[i]*a*a*clamp((dot(N,d/max(length(d),.01))+.25)/1.25,0.,1.); } } return l; }`;

export async function createMonsters({ scene, renderer, sunDir, sunColor, envMap, height, quality = 2, mobile = false, lights = null, base = './assets/monsters/' }) {
  const raw = await fetch(base + 'monsters.bin'); if (!raw.ok) throw new Error('monsters.bin ' + raw.status);
  const buf = await new Response(raw.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(), t00 = performance.now(), jl = new DataView(buf).getUint32(0, true), DATA = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, jl))), OFF = 4 + jl;

  // the field's own haze, light and hour of the day, if this scene has them
  let W = null; scene.traverse(o => { const u = o.material && o.material.uniforms; if (!W && u && u.uHaze && u.uAmb && u.uCam) W = u; });
  const amb0 = new THREE.Color(.54, .62, .76), U = { uBones: { value: null }, uT: { value: 0 }, uWind: { value: new THREE.Vector4(...WIND, .5, 0) }, uSunDir: { value: sunDir }, uSunCol: { value: sunColor }, uAmb: W ? W.uAmb : { value: amb0 }, uTune: { value: new THREE.Vector2(1, 1) }, uFlash: { value: 0 }, uLPos: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uLCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uCam: W ? W.uCam : { value: new THREE.Vector3() }, uHaze: W ? W.uHaze : { value: [new THREE.Vector4(.44, .5, .62, 0), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] } };
  const tex = new THREE.DataTexture(new Float32Array(ROW * MAX), TW, MAX, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true; U.uBones.value = tex; const TD = tex.image.data;
  const FOGS = FOG.replace('uniform vec4', 'uniform vec3 uCam; uniform vec4');

  const bodyMat = (K, lite) => new THREE.ShaderMaterial({
    name: 'monster', side: THREE.DoubleSide, defines: lite ? { LITE: 1 } : {},
    uniforms: Object.assign({}, U, { uPal: { value: Array.from({ length: 18 }, (_, i) => new THREE.Color(...(K.mat[i] ? lin(K.mat[i]) : [.2, .2, .2]))) }, uEye: { value: new THREE.Vector3(...K.eye) }, uCore: { value: new THREE.Vector3(...K.core) }, uCoreAt: { value: new THREE.Vector4(...K.at) }, uS: { value: 1 }, uGrain: { value: K.grain }, uTall: { value: K.h }, uWho: { value: NAMES.indexOf(K.name) } }),
    vertexShader: `precision highp sampler2D; uniform sampler2D uBones; uniform float uS,uT,uTall,uGrain; uniform vec4 uWind; attribute vec4 ids,mot,bone; attribute float slot;
flat varying int vI; flat varying vec4 vX,vG,vE; varying vec3 vN,vW,vR; varying vec4 vC;
vec4 T(int x,int y){ return texelFetch(uBones,ivec2(x,y),0); }
void main(){ int s=int(slot+.5); vec4 A=T(0,s),B=T(1,s),C=T(2,s),G=T(3,s),D=T(4,s),E=T(5,s); vec3 r=position*uS; vI=int(ids.x+.5); vec4 m=mot/255.;
  int a=${HEAD}+int(bone.x+.5)*3,b=${HEAD}+int(bone.y+.5)*3; float w=bone.z/255.; vec4 p0=T(a,s),p1=T(a+1,s),p2=T(a+2,s); if(w<.998){ float v=1.-w; p0=p0*w+T(b,s)*v; p1=p1*w+T(b+1,s)*v; p2=p2*w+T(b+2,s)*v; }
  vec4 q=vec4(r,1.); vec3 p=vec3(dot(p0,q),dot(p1,q),dot(p2,q)),n=vec3(dot(p0.xyz,normal),dot(p1.xyz,normal),dot(p2.xyz,normal));
  // loose things: they swing behind the body, lean with the wind and shiver at their ends
  float live=(1.-C.x)*step(vI==${EMBER}?9.:0.,1.),gu=D.w,t=uT+B.w; vec2 wd=vec2(uWind.x*B.x-uWind.y*B.y,uWind.x*B.y+uWind.y*B.x); float ph=m.z*6.283+dot(r.xz,wd)*4.*uGrain-t*3.1;
  p+=(D.xyz+vec3(wd.x,0.,wd.y)*(gu*.10+.035*gu*sin(ph)+.02*sin(ph*1.7+r.y*6.))*uTall*.55)*m.x*live;
  p+=(n*sin(t*(9.+4.*m.z)+m.z*40.+r.y*9.)*(.008+.020*gu)+vec3(wd.x,.35,wd.y)*.022*gu*(.5+.5*sin(t*6.3+m.z*21.)))*m.y*sqrt(uTall)*live;
  float ice=C.x; if(ice>0.){ float h=fract(sin(dot(floor(r*26.*uGrain),vec3(12.9898,78.233,37.719)))*43758.5453); p+=n*ice*(.004+.014*h)/uGrain; p.y-=ice*h*h*h*.12/uGrain*clamp(-n.y*1.6,0.,1.); }
  p*=A.w; vec3 P=vec3(p.x*B.x+p.z*B.y,p.y,-p.x*B.y+p.z*B.x); n=vec3(n.x*B.x+n.z*B.y,n.y,-n.x*B.y+n.z*B.x);
  vW=P+A.xyz; vN=n; vR=r; vC=vec4(ids.yz/255.,m.w,p.y); vX=C; vG=G; vE=vec4(E.xyz,B.z); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `flat varying int vI; flat varying vec4 vX,vG,vE; varying vec3 vN,vW,vR; varying vec4 vC; uniform vec3 uPal[18],uEye,uCore; uniform vec4 uCoreAt; uniform float uT,uGrain,uTall,uWho; ${NOISE}
${LIGHT}
${FOGS}
void main(){ vec3 N=nz(vN),V=nz(cameraPosition-vW); bool thin=vI==${LEAF}||vI==${RED}; if(!gl_FrontFacing) N=-N;
  vec3 S=uSunCol*vX.z*uTune.x,A=uAmb*uTune.y*(.72+.28*vX.z); float nv=clamp(dot(N,V),0.,1.),ao=clamp(vC.x,0.,1.),cv=clamp(vC.y,0.,1.),ed=clamp(vC.z,0.,1.); vec3 c=uPal[vI],r=vR*uGrain,em=vec3(0.); float D=length(cameraPosition-vW),near=smoothstep(34.,9.,D*uGrain);
#ifdef LITE
  near=0.;
#endif
 
  bool clo=vI==${CLOTH}||(uWho==1.&&vI==${SPOT}); float n1=vn(r*9.+vE.w*7.),n2=near>0.?mix(.5,vn(r*vec3(54.,44.,54.)),near):.5,n3=vn(r*3.3+vE.w*3.); float soft=0.,spec=.05,gl=18.,trans=0.;
  // a hand-painted look: cool and deep in the folds and near the ground, warm and light on the edges that face the sky
  if(vI==${MOSS}){ float up=clamp(N.y*.5+.5,0.,1.),tip=n2*.65+n1*.35; c=mix(c*vec3(.30,.40,.46),c*vec3(1.32,1.24,.90),clamp(up*.45+tip*.95-.34,0.,1.)); c=mix(c,vec3(.30,.235,.085)*(.6+.6*n2),smoothstep(.54,.86,n3)*.5); ao*=mix(1.,.66+.5*n2,.8); soft=.55; spec=0.; trans=.25; }
  else if(vI==${BARK}||vI==${THORN}){ float s=.5,fs=.5; if(near>0.){ s=vn(r*vec3(34.,7.,34.)); fs=abs(vn(r*vec3(19.,3.2,19.)+n3)-.5); } c*=1.-.50*smoothstep(.07,.0,fs)*near; c*=mix(vec3(.50,.50,.58),vec3(1.38,1.26,1.10),clamp(.45*n1+.55*mix(.5,s,near*.8+.2),0.,1.)); if(uWho==1.){ float ch=smoothstep(.46,.72,vn(r*13.)); c=mix(c,c*.35,ch); float cr=smoothstep(.055,.0,abs(vn(r*vec3(11.,6.,11.))-.5))*smoothstep(.55,.72,n3); em+=uCore*cr*(.45+.55*sin(uT*2.3+r.y*9.+vE.w*9.))*.55; } else if(vI==${BARK}) c=mix(c,vec3(.085,.125,.030)*(.6+.9*n2),smoothstep(.55,.80,n3+.22*N.y)*.55); if(vI==${THORN}) c=mix(c,vec3(.62,.50,.34),.35*cv); spec=.06; }
  else if(vI==${STONE}){ c*=mix(vec3(.66,.68,.76),vec3(1.22,1.17,1.05),n3)*(.80+.28*n1+.18*(n2-.5)); float li=smoothstep(.60,.70,vn(r*7.5+4.))*smoothstep(-.35,.45,N.y); c=mix(c,vec3(.44,.43,.22)*(.75+.5*n2),li*.55); c=mix(c,vec3(.085,.120,.032)*(.55+.9*n2),smoothstep(.40,.18,ao+.25*(n1-.5))*.75); float st=near>0.?abs(vn(r*vec3(5.,13.,5.)+n3*1.5)-.5):.5; c*=1.-.38*smoothstep(.045,.0,st)*near*smoothstep(.35,.6,n1); float k=0.; if(ed>.5&&vR.z<-.05&&uWho==3.){ vec2 q=vec2(vR.x-.06,vR.y-1.80); float l=max(length(q),1e-4),an=atan(q.y,q.x),sp=abs(fract((l-.0115*an)/.072+.5)-.5)*.072,d=max(sp-.0115,l-.20); for(int i=-1;i<2;i++) d=min(d,max(abs(q.x-.30-.045*float(i)-q.y*.12)-.0115,abs(q.y-.02+.025*float(i))-.085)); d+=.007*(n2-.5)+.008*(vn(r*40.)-.5); float w=.002+D*.0009; k=smoothstep(w,-w,d); c*=1.-.35*smoothstep(.016+w,.0,d); k*=.45+.55*smoothstep(.25,.55,vn(r*5.+3.)); } c*=1.-.72*k; em+=uEye*k*(.030+.30*vE.x+.022*sin(uT*1.7+r.y*8.)); spec=.035; }
  else if(vI==${BONE}){ c*=mix(vec3(.46,.36,.27),vec3(1.10,1.07,1.),smoothstep(.10,.62,cv+.35*(ao-.5)+.25*(n1-.5)))*(.88+.24*n2); spec=.09; if(uWho==2.) em+=uCore*.16*(1.-nv*.6); }
  else if(clo||vI==${ROPE}){ float wv=clo?mix(.5,.5+.25*(sin(r.x*330.)*sin(r.y*330.)+sin(r.z*330.)*sin(r.y*330.)),smoothstep(3.4,1.6,D*uGrain)):n2; c*=mix(vec3(.60,.58,.66),vec3(1.20,1.15,1.06),smoothstep(0.,1.,vR.y/uTall))*(.72+.34*n1+.20*(wv-.5)+.16*(n2-.5)); c=mix(c,c*vec3(.50,.40,.36),smoothstep(.56,.80,n3)*.55); soft=.25; trans=.22; }
  else if(vI==${CAP}||vI==${SPOT}){ float q=length(vR.xz); if(vI==${CAP}){ c=mix(c*vec3(1.35,1.25,1.05),c*vec3(.60,.46,.55),smoothstep(.05,.36,q*uGrain/1.5)); c*=.80+.34*n1+.16*(n2-.5); } else c*=mix(vec3(.62,.54,.46),vec3(1.06),smoothstep(.25,.7,cv))*(.84+.3*n2); spec=.10; gl=14.; trans=.12; }
  else if(vI==${FLESH}){ c*=mix(vec3(.42,.30,.26),vec3(1.10,1.04,.94),smoothstep(.15,.62,cv+.3*(ao-.6)))*(.74+.42*n1+.16*(n2-.5)); c=mix(c,c*vec3(.60,.40,.30),smoothstep(.62,.74,vn(r*31.))*.5*near); trans=.25; soft=.2; }
  else if(vI==${LEAF}||vI==${RED}){ c*=mix(vec3(.62,.66,.60),vec3(1.42,1.30,.95),n1)*(.86+.28*n2); if(vI==${LEAF}&&uWho>1.) c=mix(c,vec3(.34,.15,.035),smoothstep(.58,.80,vn(r*6.1+9.))*.7); trans=.55; spec=.05; }
  else if(vI==${STRAW}){ c*=mix(vec3(.50,.42,.36),vec3(1.30,1.20,1.05),n1); c=mix(c,vec3(.035,.022,.018),smoothstep(.35,.8,ed+.6*(n3-.5))); trans=.3; }
  else if(vI==${METAL}) { c*=mix(vec3(.45,.24,.14),vec3(1.05),smoothstep(.35,.70,n1+.3*(n2-.5))); spec=.45; gl=30.; }
  if(uWho==1.&&(clo||vI==${RED}||vI==${STRAW}||vI==${ROPE})){ float b=ed+.55*(vn(r*12.+2.)-.5)+.30*(n3-.5),k=smoothstep(.30,.62,b); c=mix(c,vec3(.020,.015,.014)*(.6+.9*n2),k); float g=smoothstep(.085,.0,abs(b-.66))*smoothstep(.30,.7,ed); g*=.45+.55*sin(uT*3.1+r.x*17.+r.y*13.+vE.w*20.); em+=uCore*max(g,0.)*.85; } // it is still burning
  float gv=smoothstep(.50,.20,cv),hi=smoothstep(.54,.88,cv); c*=1.-.42*gv; c+=(c*.50+.010)*hi*(vI==${MOSS}?.35:.8);
  c*=mix(.62,1.,smoothstep(-.02,.30*min(uTall,2.),vC.w+.10)); // the ground takes the light away
  float ice=clamp(vX.x,0.,1.); c=mix(c,vec3(.40,.64,.86)*(.72+.5*vn(r*13.)),ice*.74); em*=1.-ice*.9;
  float sl=dot(N,uSunDir),sh=mix(ao,1.,.30); vec3 amb=A*(.55+.45*N.y)+vec3(.15,.17,.05)*A*1.5*clamp(.3-N.y,0.,1.);
  vec3 wr=vec3(.34,.20,.15)*(.55+soft); vec3 d=clamp((sl+wr)/(1.+wr),0.,1.); d*=d; vec3 col=c*(amb*ao+S*d*sh*.66);
  float fz=1.-nv; fz*=fz*fz; float bk=clamp(dot(-V,uSunDir)*.5+.5,0.,1.),back=bk*bk*bk; col+=(c*.9+.03)*fz*ao*(A*.55*(.5+.5*N.y)+S*(.07+.42*back)*clamp(sl+.45,0.,1.))*(1.+soft);
  if(trans>0.){ float tr=clamp(dot(V,-nz(uSunDir+N*.5)),0.,1.); col+=c*vec3(1.1,.95,.45)*S*tr*tr*tr*trans*ao; if(thin) col+=c*vec3(1.15,1.1,.5)*S*clamp(-sl,0.,1.)*.34*ao; }
  if(spec>0.){ float h=pow(clamp(dot(N,nz(V+uSunDir)),0.,1.),gl); col+=S*h*sh*spec; if(vI==${METAL}) col+=c*sky(nz(reflect(-V,N)),S,A)*ao*.8; }
  col+=c*ao*vG.rgb*(.78-.34*N.y+.22*(1.-abs(N.y))); col+=c*ao*(spells(vW,N)+uFlash*vec3(1.8,2.1,2.9)*(.5+.5*N.y));
  float on=vG.w,pu=vE.x; // on: is there still life in it. pu: power gathered for a blow
  if(uCoreAt.w>0.&&vI!=${EMBER}&&vI!=${EYE}){ vec3 q=uCoreAt.xyz-vR; float d2=dot(q,q)/(uCoreAt.w*uCoreAt.w),f=1./(1.+d2*d2*.9+d2); float in_=clamp(dot(N,q/max(length(q),1e-3))*.75+.30,0.,1.); float fl=.86+.14*sin(uT*7.+vE.w*30.)*sin(uT*4.3); col+=(c*.85+.02)*uCore*f*(in_*2.6*(vI==${CLOTH}&&gl_FrontFacing&&dot(N,q)<0.?.4:1.)+(vI==${CLOTH}?.30:.04))*fl*(1.+2.2*pu)*on*(1.-.8*ice); }
  if(vI==${VOID}) col=c*(A*ao*.3)+uCore*.02*on;
  if(vI==${EYE}){ float k=nv*nv; col=uEye*(.34+.95*k*k)*(1.+1.1*pu)*on*(1.-.75*ice)+vec3(.012)+vec3(.30,.55,.80)*ice*A; }
  if(vI==${EMBER}){ float q=vn(r*11.+vec3(0.,-uT*(uWho==2.?1.8:.5),0.)),k=uWho==2.?.55+.75*nv*nv:uWho==4.?(.40+.9*smoothstep(.35,.7,q))*(.72+.28*sin(uT*3.2+vE.w*9.)):.10+1.7*smoothstep(.40,.75,q); col=(uCore*k*(uWho==2.?1.5:1.6)+(uWho==2.?vec3(.5,.9,.75)*nv*nv*nv:vec3(0.)))*(1.+1.6*pu)*on*(1.-.7*ice)+c*A*.3; }
  col+=em*on*(1.+1.4*pu);
  if(ice>0.){ float fq=fz*(1.-nv),hs=pow(clamp(dot(N,nz(V+uSunDir)),0.,1.),70.); col+=ice*(S*hs*1.3+sky(nz(reflect(-V,N)),S,A)*(.06+.55*fq)+vec3(.45,.60,.72)*A*smoothstep(.35,.0,ice)*2.); }
  col=mix(col,vec3(1.9,.62,.34)*(.35+.9*nv)*max(.5,A.b*1.3),clamp(vX.y,0.,1.)*.60);
  gl_FragColor=vec4(applyFog(clamp(col,0.,64.),vW),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });

  // ---------------------------------------------------------------------------------------------- meshes
  const big = new THREE.Sphere(new THREE.Vector3(), 1e5), rigs = {}, meshes = [], own = o => { o.frustumCulled = false; o.matrixAutoUpdate = false; scene.add(o); meshes.push(o); return o; };
  for (const d of DATA) {
    const K = KIND[d.name]; K.name = d.name; const mats = [bodyMat(K, mobile)], lod = d.lod.map(l => {
      const g = new THREE.InstancedBufferGeometry(), A = (T, o, n, norm) => { const b = new THREE.InterleavedBuffer(new T(buf, OFF + o, l.n * 4), 4); void norm; return new THREE.InterleavedBufferAttribute(b, n, 0, norm); };
      g.setAttribute('position', A(Int16Array, l.pos, 3, false)); g.setAttribute('normal', A(Int8Array, l.nor, 3, true)); for (const k of ['ids', 'mot', 'bone']) g.setAttribute(k, A(Uint8Array, l[k], 4, false)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, OFF + l.idx, l.ni), 1)); g.boundingSphere = big;
      const slot = new THREE.InstancedBufferAttribute(new Float32Array(MAX).fill(ZERO), 1); slot.setUsage(THREE.DynamicDrawUsage); g.setAttribute('slot', slot); g.instanceCount = 1; const mesh = own(new THREE.Mesh(g, mats[0])); mesh.renderOrder = -2.5; mesh.name = 'monster ' + d.name; return { mesh, g, slot, n: 0, s: l.s };
    });
    mats[0].uniforms.uS.value = lod[0].s; lod.forEach(l => { l.mesh.onBeforeRender = () => { mats[0].uniforms.uS.value = l.s; mats[0].uniformsNeedUpdate = true; }; });
    const B = {}; d.bones.forEach((b, i) => B[b.n] = i); const nb = d.bones.length, H = new Float32Array(nb * 3), par = new Int8Array(nb), grp = new Uint8Array(nb); d.bones.forEach((b, i) => { H.set(b.h, i * 3); par[i] = b.p; grp[i] = b.g; });
    rigs[d.name] = { K, B, nb, H, par, grp, groups: d.groups, lod, mat: mats[0] };
  }

  // shadows, glints, bars and smoke: one quad each
  const SPR = 400, spr = new Float32Array(SPR * 12), sg = new THREE.InstancedBufferGeometry(), sib = new THREE.InstancedInterleavedBuffer(spr, 12, 1); sib.setUsage(THREE.DynamicDrawUsage); let ns = 0;
  sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); sg.setIndex([0, 1, 2, 0, 2, 3]); sg.setAttribute('a0', new THREE.InterleavedBufferAttribute(sib, 4, 0)); sg.setAttribute('a1', new THREE.InterleavedBufferAttribute(sib, 4, 4)); sg.setAttribute('a2', new THREE.InterleavedBufferAttribute(sib, 4, 8)); sg.boundingSphere = big; sg.instanceCount = 1;
  const sprites = own(new THREE.Mesh(sg, new THREE.ShaderMaterial({ name: 'monsterSprites', side: THREE.DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uAmb: U.uAmb },
    vertexShader: `attribute vec4 a0,a1,a2; varying vec2 v; flat varying vec4 f,g; flat varying vec2 h; void main(){ v=position.xy; f=a1; g=a2; h=vec2(a0.w,a1.x/max(a1.y,1e-4)); vec3 w=a0.xyz; if(a0.w<.5){ float c=cos(a1.w),s=sin(a1.w); vec2 q=position.xy*a1.xy; q=vec2(q.x*c+q.y*s,-q.x*s+q.y*c); w+=vec3(q.x,q.x*a2.x+q.y*a2.y,q.y); } else { vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),U=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); w+=R*position.x*a1.x+U*position.y*a1.y; } gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `varying vec2 v; flat varying vec4 f,g; flat varying vec2 h; uniform vec3 uAmb; float rr(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void main(){ float d=length(v); if(h.x<.5){ float a=smoothstep(1.,.12,d); gl_FragColor=vec4(0.,0.,0.,clamp(a*(.35+.65*a)*f.z,0.,1.)); }
 else if(h.x<1.5){ float e=max(1.-d,0.),k=e*e*(.55+.45*e*e); gl_FragColor=vec4(g.rgb*k*f.z,0.); }
 else if(h.x<2.5){ vec2 p=vec2(v.x*h.y,v.y); float w=max(fwidth(p.y),.02),o=rr(p,vec2(h.y,.95),.8),i=rr(p,vec2(h.y-.28,.62),.5),k=clamp(f.w,0.,1.),x=(p.x+h.y-.28)/max(2.*h.y-.56,.01),fill=smoothstep(w,-w,max(i,(x-k)*(2.*h.y-.56))); vec3 c=vec3(.0075,.0035,.0019); float al=smoothstep(w,-w,o)*.82; c=mix(c*al,g.rgb*(.82+.36*smoothstep(-.6,.6,p.y)),fill); al=max(al,fill); if(g.w>.5){ float l=smoothstep(w,-w,abs(o+.06)-.07); c=mix(c,vec3(.55,.36,.10),l); al=max(al,l); } gl_FragColor=vec4(c*f.z,al*f.z); }
 else { float a=max(1.-d,0.); a=a*a*f.z*(.75+.25*sin(v.x*4.+f.w*9.)*sin(v.y*5.+f.w*7.)); gl_FragColor=vec4(g.rgb*uAmb*a,a); }
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }))); sprites.renderOrder = 2.5;
  function sprite(kind, x, y, z, sx, sy, a, b, r, g, bl, k) { if (ns >= SPR) return; const o = ns++ * 12; spr[o] = x; spr[o + 1] = y; spr[o + 2] = z; spr[o + 3] = kind; spr[o + 4] = sx; spr[o + 5] = sy; spr[o + 6] = a; spr[o + 7] = b; spr[o + 8] = r; spr[o + 9] = g; spr[o + 10] = bl; spr[o + 11] = k; }

  // bits that fly: written once, the graphics card does the rest
  const BITS = mobile ? 120 : 360, bi = new Float32Array(BITS * 20), bib = new THREE.InstancedInterleavedBuffer(bi, 20, 1), bg = new THREE.InstancedBufferGeometry(); let bn = 0, bitsEnd = 0; bib.setUsage(THREE.DynamicDrawUsage);
  { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, seen = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(x => x.toFixed(3)).join(); let s = seen.get(k); if (s === undefined) seen.set(k, s = .74 + .42 * abs(sin(seen.size * 12.9898) * 43758.5453 % 1)); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); } g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < p.count; i++) { const l = hypot(p.getX(i), p.getY(i), p.getZ(i)); nn.setXYZ(i, (nn.getX(i) + p.getX(i) / l) / 2, (nn.getY(i) + p.getY(i) / l) / 2, (nn.getZ(i) + p.getZ(i) / l) / 2); } bg.setAttribute('position', p); bg.setAttribute('normal', nn); }
  ['b0', 'b1', 'b2', 'b3', 'b4'].forEach((k, i) => bg.setAttribute(k, new THREE.InterleavedBufferAttribute(bib, 4, i * 4))); bg.boundingSphere = big; bg.instanceCount = 1;
  const bits = own(new THREE.Mesh(bg, new THREE.ShaderMaterial({ name: 'monsterBits', uniforms: U, vertexShader: `uniform float uT; attribute vec4 b0,b1,b2,b3,b4; varying vec3 vN,vW; flat varying vec4 vC;
// b0 start, when. b1 speed, seconds until it lies. b2 size, life. b3 axis*spin, gravity. b4 colour, shine
void main(){ float t=max(uT-b0.w,0.),f=min(t,b1.w),s=smoothstep(b2.w,b2.w*.72,t)*smoothstep(0.,.05,t)*step(.001,b2.w)*smoothstep(.5,2.2,length(cameraPosition-b0.xyz-b1.xyz*f)); vec3 ax=b3.xyz/max(length(b3.xyz),1e-4); float a=length(b3.xyz)*f,c=cos(a),n=sin(a); vec3 p=position*b2.xyz*s,q=normal/max(b2.xyz,vec3(1e-4)); q/=max(length(q),1e-4);
  p=p*c+cross(ax,p)*n+ax*dot(ax,p)*(1.-c); q=q*c+cross(ax,q)*n+ax*dot(ax,q)*(1.-c); vec3 o=b0.xyz+b1.xyz*f; o.y-=.5*b3.w*f*f; if(b3.w<5.) o.xz+=vec2(sin(f*5.+b0.x*9.),cos(f*4.3+b0.z*9.))*.10*f; vW=o+p; vN=q; vC=b4; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `varying vec3 vN,vW; flat varying vec4 vC; uniform float uT; ${NOISE}
${LIGHT}
${FOGS}
void main(){ vec3 N=nz(vN); vec3 S=uSunCol*uTune.x,A=uAmb*uTune.y; float d=clamp((dot(N,uSunDir)+.25)/1.25,0.,1.); vec3 c=vC.rgb*(.7+.5*vn(vW*23.)); vec3 col=c*(A*(.55+.45*N.y)+S*d*d*.66+spells(vW,N)+uFlash*vec3(1.8,2.1,2.9)*.5)+vC.rgb*max(vC.w,0.); gl_FragColor=vec4(applyFog(clamp(col,0.,64.),vW),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }))); bits.renderOrder = -2.4;

  // ---------------------------------------------------------------------------------------------- poses
  const all = [], free = []; for (let i = ZERO; i--;) free.push(i); let time = 0;
  const R_ = new Float32Array(NB * 3), T_ = new Float32Array(NB * 3), MR = new Float32Array(NB * 9), MT = new Float32Array(NB * 3), L9 = new Float32Array(9);
  const rot = (b, x, y, z) => { b *= 3; R_[b] += x; R_[b + 1] += y; R_[b + 2] += z; }, mov = (b, x, y, z) => { b *= 3; T_[b] += x; T_[b + 1] += y; T_[b + 2] += z; };
  const euler = (x, y, z, o) => { const cx = cos(x), sx = sin(x), cy = cos(y), sy = sin(y), cz = cos(z), sz = sin(z); o[0] = cy * cz + sy * sx * sz; o[1] = -cy * sz + sy * sx * cz; o[2] = sy * cx; o[3] = cx * sz; o[4] = cx * cz; o[5] = -sx; o[6] = -sy * cz + cy * sx * sz; o[7] = sy * sz + cy * sx * cz; o[8] = cy * cx; };
  const mul = (P, p, L, O, o) => { for (let r = 0; r < 3; r++) { const a = P[p + r * 3], b = P[p + r * 3 + 1], c = P[p + r * 3 + 2]; O[o + r * 3] = a * L[0] + b * L[3] + c * L[6]; O[o + r * 3 + 1] = a * L[1] + b * L[4] + c * L[7]; O[o + r * 3 + 2] = a * L[2] + b * L[5] + c * L[8]; } };
  // from the root outwards
  function fk(rig, from, to) { const { H, par } = rig; for (let b = from; b < to; b++) { const p = par[b], i = b * 3; euler(R_[i], R_[i + 1], R_[i + 2], L9); if (p < 0) { MR.set(L9, b * 9); MT[i] = H[i] + T_[i]; MT[i + 1] = H[i + 1] + T_[i + 1]; MT[i + 2] = H[i + 2] + T_[i + 2]; continue; } const j = p * 3, k = p * 9, x = H[i] - H[j] + T_[i], y = H[i + 1] - H[j + 1] + T_[i + 1], z = H[i + 2] - H[j + 2] + T_[i + 2]; MT[i] = MR[k] * x + MR[k + 1] * y + MR[k + 2] * z + MT[j]; MT[i + 1] = MR[k + 3] * x + MR[k + 4] * y + MR[k + 5] * z + MT[j + 1]; MT[i + 2] = MR[k + 6] * x + MR[k + 7] * y + MR[k + 8] * z + MT[j + 2]; mul(MR, k, L9, MR, b * 9); } }
  // a bone laid along a direction (d) with a hint where its knee looks (k); s = stretch along it. rest frame F0 is precomputed
  const frame = (dx, dy, dz, kx, ky, kz, O, o) => { let l = 1 / (hypot(dx, dy, dz) || 1); dx *= l; dy *= l; dz *= l; const q = kx * dx + ky * dy + kz * dz; kx -= q * dx; ky -= q * dy; kz -= q * dz; l = hypot(kx, ky, kz); if (l < 1e-4) { kx = abs(dy) < .9 ? -dy * dx : 1 - dx * dx; ky = abs(dy) < .9 ? 1 - dy * dy : -dx * dy; kz = abs(dy) < .9 ? -dy * dz : -dx * dz; l = hypot(kx, ky, kz) || 1; } kx /= l; ky /= l; kz /= l; O[o] = dx; O[o + 1] = dy; O[o + 2] = dz; O[o + 3] = kx; O[o + 4] = ky; O[o + 5] = kz; O[o + 6] = dy * kz - dz * ky; O[o + 7] = dz * kx - dx * kz; O[o + 8] = dx * ky - dy * kx; };
  const F1 = new Float32Array(9); function lay(b, F0, dx, dy, dz, kx, ky, kz, s) { frame(dx, dy, dz, kx, ky, kz, F1, 0); const o = b * 9; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) MR[o + r * 3 + c] = F1[r] * s * F0[c] + F1[3 + r] * F0[3 + c] + F1[6 + r] * F0[6 + c]; }
  const limb = (rig, hip, knee, tip, pole) => { const H = rig.H, h = hip * 3, k = knee * 3, t = tip.length ? tip : [H[tip * 3], H[tip * 3 + 1], H[tip * 3 + 2]], a = [H[k] - H[h], H[k + 1] - H[h + 1], H[k + 2] - H[h + 2]], b = [t[0] - H[k], t[1] - H[k + 1], t[2] - H[k + 2]], A0 = new Float32Array(9), B0 = new Float32Array(9); frame(...a, ...pole, A0, 0); frame(...b, ...pole, B0, 0); return { hip, knee, foot: tip.length ? -1 : tip, home: t, l1: hypot(...a), l2: hypot(...b), A0, B0, pole }; };
  function ik(rig, L, tx, ty, tz, px, py, pz) { // hip stands where fk put it
    const h = L.hip * 3, hx = MT[h], hy = MT[h + 1], hz = MT[h + 2]; let dx = tx - hx, dy = ty - hy, dz = tz - hz; const d = max(hypot(dx, dy, dz), 1e-3), sum = L.l1 + L.l2, k = d > sum * .995 ? d / (sum * .995) : 1, l1 = L.l1 * k, l2 = L.l2 * k, a = clamp((d * d + l1 * l1 - l2 * l2) / (2 * d), -l1, l1), r = sqrt(max(l1 * l1 - a * a, 0)); dx /= d; dy /= d; dz /= d; const q = px * dx + py * dy + pz * dz; let ox = px - q * dx, oy = py - q * dy, oz = pz - q * dz; const ol = hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol; const kx = hx + dx * a + ox * r, ky = hy + dy * a + oy * r, kz = hz + dz * a + oz * r, n = L.knee * 3;
    lay(L.hip, L.A0, kx - hx, ky - hy, kz - hz, ox, oy, oz, k); MT[n] = kx; MT[n + 1] = ky; MT[n + 2] = kz; lay(L.knee, L.B0, tx - kx, ty - ky, tz - kz, ox, oy, oz, hypot(tx - kx, ty - ky, tz - kz) / L.l2); if (L.foot >= 0) { const f = L.foot * 3; MT[f] = tx; MT[f + 1] = ty; MT[f + 2] = tz; } }

  // ---- loose parts: a pendulum per bone. [bone, speed of its swing, damping, how much it lags, how much the wind has of it]
  const hangers = (rig, l) => l.map(([n, w, z, g, wi]) => [rig.B[n], w * w, 2 * z * w, g, wi]);

  // the feet. They stand on a point of the WORLD and only leave it for a step, so they cannot glide
  const feetOf = (m, n) => { m.feet = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, yaw: 0, fyaw: 0, s: 1, down: true, X: 0, Y: 0, Z: 0, A: 0, lift: 0 })); m.fresh = true; };
  const groundAt = (m, x, z) => { const h0 = height(m.pos.x, m.pos.z), d = h0 - m.pos.y; return d < .25 && d > -.25 ? m.pos.y + clamp(height(x, z) - h0, -.4, .4) : m.pos.y; };
  function feet(m, rig, g, dt) { // g: {stride, duty, lift, off[]}
    const c = cos(m.yaw), s = sin(m.yaw), S = m.scale, sp = m.gs, going = m.w[1] > .25 && sp > .25 && !m.air, per = going ? g.stride(sp) / sp : 1, D = g.duty(sp); if (going) m.ph = (m.ph + dt / per) % 1; m.per = per;
    for (let i = 0; i < m.feet.length; i++) {
      const F = m.feet[i], L = rig.legs[i], hx = L.home[0] * g.wide * S, hz = L.home[2] * S, wx = m.pos.x + hx * c + hz * s, wz = m.pos.z - hx * s + hz * c; // where this foot would stand now
      if (m.fresh || hypot(F.x - wx, F.z - wz) > L.reach * S * 2.6) { F.x = F.fx = wx; F.z = F.fz = wz; F.y = F.fy = m.pos.y; F.yaw = m.yaw; F.down = true; F.s = 1; F.lift = 0; }
      if (m.air) { const k = 1 - exp(-14 * dt); F.x += (wx + m.vx * .03 - F.x) * k; F.z += (wz + m.vz * .03 - F.z) * k; F.y += (m.pos.y + .10 * L.reach * S - F.y) * k; F.yaw = m.yaw; F.down = false; F.s = 2; F.lift = .2; F.fx = F.x; F.fy = F.y; F.fz = F.z; continue; }
      if (F.s === 2) { F.s = 0; F.fx = F.x; F.fy = F.y; F.fz = F.z; F.fyaw = F.yaw; F.quick = true; F.down = false; }
      if (going && !F.quick) {
        const ph = (m.ph + g.off[i]) % 1; if (ph < D) { if (!F.down) { F.down = true; F.y = groundAt(m, F.x, F.z); F.lift = 0; m.step?.(i); } } else { if (F.down) { F.down = false; F.fx = F.x; F.fy = F.y; F.fz = F.z; F.fyaw = F.yaw; } const u = (ph - D) / (1 - D), e = u * u * (3 - 2 * u), left = (1 - u) * (1 - D) * per + D * per * .5, tx = wx + m.vx * left, tz = wz + m.vz * left; F.x = F.fx + (tx - F.fx) * e; F.z = F.fz + (tz - F.fz) * e; F.yaw = F.fyaw + turn(m.yaw - F.fyaw) * e; F.lift = max(0, sin(PI * min(1, u * 1.08))) ** .85 * g.lift(sp); F.y = F.fy + (m.pos.y - F.fy) * e + F.lift * S; }
        if (F.down) { const dx = F.x - wx, dz = F.z - wz, d = hypot(dx, dz), R = L.reach * 1.55 * S; if (d > R) { F.x = wx + dx / d * R; F.z = wz + dz / d * R; } }
      } else { // standing: a quick little step when the body has moved on
        if (F.down) { let busy = false; for (const o of m.feet) if (o !== F && !o.down) busy = true; const d = hypot(F.x - wx, F.z - wz), t = abs(turn(m.yaw - F.yaw)); if (d > L.reach * S * 1.25 || (!busy && (d > L.reach * S * .30 || t > .55))) { F.down = false; F.s = 0; F.fx = F.x; F.fy = F.y; F.fz = F.z; F.fyaw = F.yaw; } }
        if (!F.down) { if (F.s >= 1) F.s = 0; F.s = min(1, F.s + dt / g.quick); const e = sm(0, 1, F.s), tx = wx + m.vx * .05, tz = wz + m.vz * .05; F.x = F.fx + (tx - F.fx) * e; F.z = F.fz + (tz - F.fz) * e; F.yaw = F.fyaw + turn(m.yaw - F.fyaw) * e; F.lift = sin(PI * F.s) * g.lift(1) * .7; F.y = F.fy + (m.pos.y - F.fy) * e + F.lift * S; if (F.s >= 1) { F.down = true; F.quick = false; F.y = groundAt(m, F.x, F.z); F.lift = 0; } }
      }
      const X = F.x - m.pos.x, Z = F.z - m.pos.z; F.X = (X * c - Z * s) / S; F.Z = (X * s + Z * c) / S; F.Y = (F.y - m.pos.y) / S; F.A = turn(F.yaw - m.yaw);
    } m.fresh = false; }
  const turn = a => { a %= TAU; return a > PI ? a - TAU : a < -PI ? a + TAU : a; };

  // ---- a blow: winding up, the strike that lands at t0, and coming back
  const blow = (m, t0) => { const t = m.at; m.up = sm(0, t0 * .62, t) * (1 - sm(t0 - .10, t0 + .005, t)); m.hit_ = sm(t0 - .10, t0 + .005, t) * (1 - sm(t0 + .14, t0 + .46, t)); };
  const A = ANIM, legsOf = { };
  const MOVES = {
    mossling(m, rig, B, dt) {
      const g_ = rig.K, w = m.w, t = m.t, a = m.act, wk = w[A.walk] * min(1, m.gs / 2.5), st = w[A.stunned], ph = m.ph * TAU, k = m.sp / 4.9; feet(m, rig, rig.gait, dt);
      const hop = abs(sin(ph)), up = m.up * a, hit = m.hit_ * a, leap = sin(PI * clamp((m.at - g_.hit * .62) / .24, 0, 1)) * a, br = sin(t * 3.1), id = w[A.idle];
      mov(B.root, 0, .050 * wk * (hop * 1.6 - .55) - .055 * up + .07 * leap - .035 * hit - .045 * st + br * .004, -.15 * hit + .05 * up);
      rot(B.root, -.20 * wk * k - .26 * hit + .12 * up, .10 * sin(ph) * wk, .11 * cos(ph) * wk + st * .10 * sin(t * 5));
      rot(B.body, -.10 * wk + .12 * up - .30 * hit + br * .02, -.12 * sin(ph) * wk + .30 * up - .22 * hit, .05 * cos(ph) * wk);
      rot(B.head, .22 * wk * k + .02 * up + .30 * hit + st * (.20 * sin(t * 3.1)) + m.look[1] * id, m.look[0] * id - .22 * up + .15 * hit + st * .35 * sin(t * 4.1), -.06 * cos(ph) * wk + m.look[2] * id + st * .22 * cos(t * 4.1));
      // both claws high, a small leap, and down they come
      const sw = sin(ph) * wk; for (let s = 1; s >= -1; s -= 2) { const q = s > 0, f = q ? 1 : .8, U_ = q ? B.upR : B.upL, F_ = q ? B.foR : B.foL; rot(U_, .10 + .70 * sw * s + up * 1.9 * f + hit * 1.45 * f - st * .2 + .10 * wk + (m.air ? 1.2 : 0), s * (.25 * wk - .2 * up + .35 * hit), s * (.10 + .30 * wk + up * .75 + br * .03 + .5 * st * sin(t * 6 + s) + (m.air ? .8 : 0) + .12 * hit)); rot(F_, .20 + .30 * wk + .7 * up + .10 * hit, 0, s * (.2 + .25 * up)); }
      m.pu = up * .8 + hit * .5; },
    husk(m, rig, B, dt) {
      const w = m.w, t = m.t, a = m.act, st = w[A.stunned], up = m.up * a, hit = m.hit_ * a, id = w[A.idle], P = pole(m, rig, dt), wk = m.hopK, br = sin(t * 1.9), cr = sin(t * .83);
      mov(B.root, P.x, P.y, P.z); rot(B.root, P.p * .35 - .16 * wk - .30 * hit + .16 * up + st * .12 * sin(t * 2.6), .35 * up - .55 * hit, P.r * .35 + cr * .03 * id + st * .16 * sin(t * 3.3));
      rot(B.body, -.05 * wk + .10 * up - .22 * hit + br * .015, .30 * up - .45 * hit + .05 * cr * id, .02 * cr); rot(B.chest, .08 * up - .18 * hit + .10 * P.v, .25 * up - .35 * hit, -P.r * .3 + .03 * sin(t * 1.3) * id);
      rot(B.head, -.10 + .14 * wk - .10 * up + .22 * hit - .18 * P.v + m.look[1] * id + st * .25, -.55 * up + .9 * hit + m.look[0] * id * 1.2 + st * .4 * sin(t * 2.9), .10 * sin(t * .7) + m.look[2] * id * 1.6 + st * .35 * sin(t * 2.3)); // the head stays on you
      for (let s = 1; s >= -1; s -= 2) { const q = s > 0, U_ = q ? B.upR : B.upL, F_ = q ? B.foR : B.foL, H_ = q ? B.haR : B.haL, f = q ? 1 : .35, fl = P.v * .35 + m.arm[q ? 0 : 1]; rot(U_, 0, s * (.18 * wk - 1.05 * up * f + 1.35 * hit * (q ? 1 : .6)), s * (.02 + .10 * br * id + fl + .85 * up * f + .02 * hit - .28 * st)); rot(F_, 0, s * (.10 * wk - .3 * up * f + .55 * hit * f), s * (-.05 + .06 * sin(t * 1.9 + .8 + s) + fl * .8 + .35 * up * f + .12 * hit - .5 * st)); rot(H_, .2 * sin(t * 2.4 + s), s * .2 * hit, s * (-.1 + fl * .9 + .1 * sin(t * 3.1 + s * 2))); }
      m.pu = up * .9 + hit * .6; },
    wisp(m, rig, B, dt) {
      const w = m.w, t = m.t, a = m.act, st = w[A.stunned], up = m.up * a, hit = m.hit_ * a, b = sin(t * 1.7), c = cos(t * 1.1), v = clamp(-m.lz * .05, -.1, .34);
      mov(B.root, .05 * c, .07 * b + .10 * up - .05 * hit - .25 * st, -.20 * hit + .10 * up); rot(B.root, -v * .9 + .18 * up - .30 * hit + .03 * b, .10 * sin(t * .9) + st * sin(t * 3) * .5, clamp(-m.lx * .05, -.25, .25) + .05 * c + st * .2 * sin(t * 2.7));
      rot(B.head, .10 * v - .20 * up + .18 * hit + .05 * sin(t * 1.3) + m.look[1] - st * .35, m.look[0] * .8, .07 * sin(t * .9 + 1) + m.look[2] + st * .25 * sin(t * 2)); mov(B.core, .02 * sin(t * 2.3), .03 * sin(t * 2.9) + .06 * up, -.03 * sin(t * 1.9) - .10 * hit);
      for (let s = 1; s >= -1; s -= 2) { const q = s > 0, U_ = q ? B.upR : B.upL, F_ = q ? B.foR : B.foL; rot(U_, .12 * sin(t * 1.5 + s) + .95 * up + 1.05 * hit - v * .9, s * (-.15 * up + .25 * hit), s * (.10 + .08 * sin(t * 1.3 + s * .7) + .60 * up - .22 * hit - .25 * st)); rot(F_, .10 * sin(t * 1.5 + s - .8) + .75 * up + .10 * hit - .4 * st, s * (.35 * up - .2 * hit), s * .12 * up); }
      m.pu = up * 1.1 + hit * .6; },
    brute(m, rig, B, dt) {
      const w = m.w, t = m.t, a = m.act, wk = w[A.walk] * min(1, m.gs / 1.4), st = w[A.stunned], ph = m.ph * TAU, up = m.up * a, hit = m.hit_ * a, id = w[A.idle], br = sin(t * 1.25); feet(m, rig, rig.gait, dt); const b2 = .5 - .5 * cos(ph * 2 - .9), s1 = sin(ph + .5), c1 = cos(ph + .5);
      mov(B.root, -.13 * s1 * wk, -.035 - .075 * b2 * wk + .012 * br * id - .05 * up - .22 * hit - .10 * st - m.dip, .10 * up - .22 * hit); rot(B.root, -.06 * wk + .10 * up - .20 * hit, .13 * c1 * wk, .055 * s1 * wk);
      rot(B.belly, -.03 * wk + .12 * up - .26 * hit - .10 * st + .012 * br, -.10 * c1 * wk, .03 * s1 * wk); rot(B.chest, -.04 * wk + .20 * up - .34 * hit + .018 * br - .14 * st, -.17 * c1 * wk, -.07 * s1 * wk + st * .07 * sin(t * 2));
      rot(B.head, .07 * wk - .10 * up + .45 * hit + m.look[1] * id - .25 * st, .12 * c1 * wk + m.look[0] * id * .8 + st * .2 * sin(t * 2.3), m.look[2] * id + .05 * s1 * wk); rot(B.jaw, -.08 - .05 * br - .38 * (up * .6 + hit) - .12 * st, 0, 0);
      // both fists go over the head and come down on what stands in front
      for (let s = 1; s >= -1; s -= 2) { const q = s > 0, U_ = q ? B.upR : B.upL, F_ = q ? B.foR : B.foL, H_ = q ? B.haR : B.haL, g = s * c1 * wk; rot(U_, -.05 - .30 * g + 2.35 * up + 1.05 * hit + .02 * br, s * (.15 * hit), s * (.05 + .02 * br + .10 * b2 * wk + .22 * up - .24 * hit)); rot(F_, .10 - .20 * g + .55 * up + .18 * hit + .05 * wk, 0, s * (-.10 * up - .12 * hit)); rot(H_, .10 + .12 * g + .25 * up - .05 * hit, 0, 0); }
      m.pu = up * .9 + hit * .7; },
    'bramble king'(m, rig, B, dt) {
      const w = m.w, t = m.t, a = m.act, wk = w[A.walk] * min(1, m.gs / 1.4), st = w[A.stunned], ph = m.ph * TAU, up = m.up * a, hit = m.hit_ * a, id = w[A.idle], br = sin(t * 1.05), b2 = sin(ph * 2); feet(m, rig, rig.gait, dt);
      mov(B.root, .05 * sin(ph) * wk, .05 * b2 * wk + .03 * br + .16 * up - .34 * hit - .22 * st - m.dip, .18 * up - .40 * hit); rot(B.root, -.05 * wk + .07 * up - .16 * hit, .06 * sin(ph) * wk + .14 * up - .2 * hit, .03 * cos(ph) * wk);
      rot(B.sp, -.02 * wk + .10 * up - .20 * hit + .012 * br - .1 * st, .08 * up - .12 * hit, .02 * sin(t * .8)); rot(B.chest, .03 * br + .14 * up - .24 * hit - .12 * st, .10 * up - .16 * hit - .05 * sin(ph) * wk, .025 * sin(t * .9 + 1));
      rot(B.head, .04 * sin(t * 1.05 - .6) + .12 * up + .28 * hit + m.look[1] * id - .25 * st, m.look[0] * id + .05 * sin(ph + 1) * wk - .1 * up + st * .2 * sin(t * 2), .05 * sin(t * .7) + m.look[2] * id + st * .1 * sin(t * 1.6)); rot(B.jaw, -.05 - .04 * br - .42 * (up * .7 + hit) - .1 * st, 0, 0);
      // the right arm comes round and down like a falling tree, the left holds the balance
      for (let s = 1; s >= -1; s -= 2) { const q = s > 0, U_ = q ? B.upR : B.upL, F_ = q ? B.foR : B.foL, H_ = q ? B.haR : B.haL, g = s * sin(ph) * wk, f = q ? 1 : .42, l = .05 * sin(t * 1.05 + s * .8); rot(U_, .05 + .22 * g + l + 2.15 * up * f + .95 * hit * f, s * (.20 * hit * f), s * (.06 + l * .6 + .45 * up * f - .40 * hit * f - .1 * st)); rot(F_, .10 + .16 * g + l + .55 * up * f + .10 * hit * f - .2 * st, s * .2 * hit * f, s * (.05 - .10 * up * f - .25 * hit * f)); rot(H_, -.05 + l * 1.5 + .40 * up * f - .30 * hit * f, 0, s * .05); }
      mov(B.heart, 0, .012 * sin(t * 3.2), 0); m.pu = up + hit * .7; },
  };
  // the scarecrow's single leg: the point of the stake stays where it is, the body rides over it and jumps
  const PO = { x: 0, y: 0, z: 0, p: 0, r: 0, v: 0, tx: 0, ty: 0, tz: 0 };
  function pole(m, rig, dt) {
    const S = m.scale, L = rig.H[rig.B.pole * 3 + 1], sp = m.gs, c = cos(m.yaw), s = sin(m.yaw), go = m.w[1] > .25 && sp > .3 && !m.air, T = clamp(.50 - sp * .012, .36, .5), D = .40, q = m.po; if (m.fresh || hypot(q.x - m.pos.x, q.z - m.pos.z) > 1.3 * S) { q.x = m.pos.x; q.z = m.pos.z; q.fx = q.x; q.fz = q.z; m.fresh = false; q.h = 0; }
    let H = 0; const far = hypot(q.x - m.pos.x, q.z - m.pos.z); if (!go && q.down && far > .16 * S) q.extra = true; const act = go || q.extra || !q.down; m.hopK += ((go ? 1 : 0) - m.hopK) * (1 - exp(-7 * dt));
    if (m.air) { q.down = false; q.x += (m.pos.x - q.x) * (1 - exp(-10 * dt)); q.z += (m.pos.z - q.z) * (1 - exp(-10 * dt)); q.fx = q.x; q.fz = q.z; q.u = .9; }
    else if (act) { m.ph = (m.ph + dt / T) % 1; if (q.extra && q.down && !go && m.ph < D) m.ph = D; if (m.ph < D) { if (!q.down) { q.down = true; q.extra = false; m.hopv -= 2.1; } } else { if (q.down) { q.down = false; q.fx = q.x; q.fz = q.z; m.hopv += .8; } const u = (m.ph - D) / (1 - D), e = sm(0, 1, u), left = (1 - u) * (1 - D) * T + (go ? D * T * .5 : 0); q.x = q.fx + (m.pos.x + m.vx * left - q.fx) * e; q.z = q.fz + (m.pos.z + m.vz * left - q.fz) * e; H = 4 * u * (1 - u) * (go ? .20 : .10); } }
    const X = (q.x - m.pos.x) / S, Z = (q.z - m.pos.z) / S; let tx = X * c - Z * s, tz = X * s + Z * c; const d = hypot(tx, tz), mx = .62 * L; if (d > mx) { tx *= mx / d; tz *= mx / d; } const dd = min(d, mx), hy = sqrt(L * L - dd * dd), sq = clamp(m.hop, -.10, .06); // model space: the tip, and how high the hip is above it
    PO.x = -0; PO.z = -0; PO.y = hy + H - L + sq * .8; PO.p = Math.atan2(-tz, hy) * -1; PO.r = Math.atan2(tx, hy); PO.v = clamp(-m.hopv * .25, -.6, .6); PO.tx = tx; PO.ty = H; PO.tz = tz; PO.sink = sq * .8; return PO; }

  const tuneRig = {
    mossling: { hang: [['cap', 15, .30, .26, .05], ['sprout', 11, .16, 1.6, .5], ['beard', 12, .22, 1.3, .35]], swing: .16, legs: [['thR', 'shR', 'ftR'], ['thL', 'shL', 'ftL']], pole: [0, 0, -1], reach: .24, gait: { stride: v => .50 + v * .155, duty: v => clamp(.56 - v * .055, .30, .56), lift: v => min(.055 + v * .016, .12), off: [0, .5], wide: 1, quick: .13 } },
    husk: { hang: [['hoR', 11, .2, .9, .25], ['hoL', 10, .2, .9, .25], ['tail1', 7, .25, .9, .35], ['tail2', 8, .22, 1.2, .6], ['sc1', 8, .25, .9, .5], ['sc2', 9, .2, 1.4, .9]], swing: .30 },
    wisp: { hang: [['peak', 7, .25, 1.3, .35], ['sk1', 5.5, .35, .8, .16], ['sk2', 5, .3, 1.0, .25], ['sk3', 5, .28, 1.1, .32]], swing: .34 },
    brute: { hang: [['tree', 9, .2, .5, .10], ['tree2', 8, .2, .8, .28]], swing: .20, legs: [['thR', 'shR', 'ftR'], ['thL', 'shL', 'ftL']], pole: [0, 0, -1], reach: .72, gait: { stride: v => 1.25 + v * .50, duty: () => .62, lift: v => .16 + .05 * min(v, 2), off: [0, .5], wide: 1, quick: .42 } },
    'bramble king': { hang: [['crown', 10, .25, .22, .03], ['cp1', 5, .4, .25, .05], ['cp2', 5, .35, .5, .13], ['cp3', 5, .3, .7, .2]], swing: .34, legs: [['thR', 'shR', [.92, .0, -.86]], ['thL', 'shL', [-.92, 0, -.86]], ['th2R', 'sh2R', [.92, 0, .92]], ['th2L', 'sh2L', [-.92, 0, .92]]], reach: 1.0, gait: { stride: v => 1.35 + v * .42, duty: () => .58, lift: v => .24 + .05 * min(v, 2.5), off: [0, .5, .56, .06], wide: 1, quick: .34 } },
  };
  for (const n in rigs) { const g = rigs[n], q = tuneRig[n]; g.hang = hangers(g, q.hang); g.swing = q.swing; g.gait = q.gait; g.legs = (q.legs || []).map(([a, b, c]) => { const t = c.length && typeof c !== 'string' ? c : g.B[c], h = g.B[a] * 3, k = g.B[b] * 3, L = limb(g, g.B[a], g.B[b], t, q.pole || [g.H[k] - g.H[h], .9, g.H[k + 2] - g.H[h + 2]]); L.reach = q.reach; return L; }); g.pole = n === 'husk' ? (() => { const F = new Float32Array(9); frame(0, -1, 0, 0, 0, -1, F, 0); return F; })() : null; g.head = g.B.head; g.moves = MOVES[n]; g.eyeAt = { mossling: [0, .545, -.16], husk: [0, 1.69, -.19], wisp: [0, 1.18, -.18], brute: [0, 2.15, -.68], 'bramble king': [0, 3.44, -.60] }[n]; }

  function pose(m, dt) {
    const g = m.rig, B = g.B, nb = g.nb; R_.fill(0); T_.fill(0); m.up = m.hit_ = 0; m.act = max(m.w[A.attack], m.w[A.cast]); if (m.act > .01) blow(m, g.K.hit); else m.at = 9;
    g.moves(m, g, B, dt); const hu = m.hurt; if (hu > .001) { const q = m.type === 'bramble king' || m.type === 'brute' ? .35 : 1; rot(B.root, .22 * hu * q, 0, .16 * hu * m.hside * q); rot(B.head, -.35 * hu * q, .3 * hu * m.hside * q, -.2 * hu * m.hside * q); mov(B.root, 0, -.03 * hu * g.K.h * q, 0); }
    // loose parts
    const n = max(1, Math.ceil(dt / .012)), h = dt / n; for (let i = 0; i < g.hang.length; i++) { const [b, k, z, gain, wi] = g.hang[i], o = i * 4, H = m.hangs, tx = clamp(gain * (-m.lz * .045 - m.az * .010 + m.bob * .05) * -1 - wi * m.wz * (.35 + .25 * sin(m.t * 2.3 - i * .8)) * -1, -.75, .75), tz = clamp(gain * (m.lx * .045 + m.ax * .010 - m.tr * .035) - wi * m.wx * (.35 + .25 * sin(m.t * 2.1 - i * .9)), -.75, .75); let a = H[o], va = H[o + 1], c = H[o + 2], vc = H[o + 3]; for (let s = 0; s < n; s++) { va += (k * (tx - a) - z * va) * h; a += va * h; vc += (k * (tz - c) - z * vc) * h; c += vc * h; } H[o] = clamp(a, -1, 1); H[o + 1] = va; H[o + 2] = clamp(c, -1, 1); H[o + 3] = vc; const up = m.dn[i]; rot(b, H[o] * up, 0, H[o + 2] * up); }
    fk(g, 0, nb);
    if (m.feet) for (let i = 0; i < m.feet.length; i++) { const L = g.legs[i], F = m.feet[i]; let y = F.Y, a = 0; if (L.foot >= 0) { a = F.down ? 0 : m.air ? -.7 : -.95 * F.lift / max(.05, g.gait.lift(m.gs)) * (F.s < 1 || true ? cos(PI * footU(m, g, i)) : 1); y += L.home[1]; }
      const pi = L.pole, sgn = L.home[0] > 0 ? 1 : -1; ik(g, L, F.X, y, F.Z, L.foot >= 0 ? sgn * .18 + sin(F.A) * -.6 : pi[0], L.foot >= 0 ? .0 : pi[1], pi[2]); if (L.foot >= 0) { euler(a, F.A, 0, L9); MR.set(L9, L.foot * 9); } else if (F.lift > 0) { /* roots curl under while they travel */ } }
    if (g.pole) { const b = B.pole, r = B.root * 3, hx = MT[b * 3], hy = MT[b * 3 + 1], hz = MT[b * 3 + 2], L = g.H[b * 3 + 1], dx = PO.tx - hx, dy = PO.ty - hy, dz = PO.tz - hz; void r; lay(b, g.pole, dx, dy, dz, 0, 0, -1, hypot(dx, dy, dz) / L); }
    store(m, g); }
  const footU = (m, g, i) => { const F = m.feet[i]; if (F.quick || m.w[1] <= .25) return F.s; const D = g.gait.duty(m.gs), ph = (m.ph + g.gait.off[i]) % 1; return clamp((ph - D) / (1 - D), 0, 1); };
  function store(m, g) { const H = g.H; let o = m.slot * ROW + HEAD * 4; for (let b = 0; b < g.nb; b++) { const i = b * 3, r = b * 9, x = H[i], y = H[i + 1], z = H[i + 2]; for (let k = 0; k < 3; k++) { const a = MR[r + k * 3], c = MR[r + k * 3 + 1], d = MR[r + k * 3 + 2]; TD[o] = a; TD[o + 1] = c; TD[o + 2] = d; TD[o + 3] = MT[i + k] - (a * x + c * y + d * z); o += 4; } } }

  // ---- falling apart: every piece that was one thing flies as one thing
  const D9 = new Float32Array(9), Q9 = new Float32Array(9);
  function fallApart(m) {
    const g = m.rig, base = m.slot * ROW + HEAD * 4, big_ = g.K.h > 2.5, V = g.K.h; m.dead = .0001; m.save ||= new Float32Array(NB * 12); m.save.set(TD.subarray(base, base + g.nb * 12)); const S = m.save; m.parts ||= g.groups.map(() => new Float32Array(24));
    g.groups.forEach((q, j) => { const P = m.parts[j]; let b = 0; while (b < g.nb && g.grp[b] !== j) b++; const o = b * 12, [x, y, z, rx, ry, rz] = q, cx = S[o] * x + S[o + 1] * y + S[o + 2] * z + S[o + 3], cy = S[o + 4] * x + S[o + 5] * y + S[o + 6] * z + S[o + 7], cz = S[o + 8] * x + S[o + 9] * y + S[o + 10] * z + S[o + 11], l = hypot(cx, cz) + .05, k = (big_ ? .9 : 1.5) * (.6 + .8 * Math.random()), soft = m.type === 'wisp' && j === 0; P[0] = P[3] = cx; P[1] = P[4] = cy; P[2] = P[5] = cz; P[6] = cx / l * k + (Math.random() - .5) * k + m.lx * .35; P[7] = soft ? .5 : (big_ ? 1.0 : 2.0) + Math.random() * 1.6; P[8] = cz / l * k + (Math.random() - .5) * k + m.lz * .35; P.set([1, 0, 0, 0, 1, 0, 0, 0, 1], 9); const sp = soft ? .6 : big_ ? 1.7 : 5; P[18] = (Math.random() - .5) * sp * 2; P[19] = (Math.random() - .5) * sp; P[20] = (Math.random() - .5) * sp * 2; P[21] = min(rx, ry, rz) * .8 + .15 * max(rx, ry, rz); P[22] = soft ? 1 : 0; P[23] = 0; });
    m.floor = m.type === 'wisp' ? min(0, (height(m.pos.x, m.pos.z) - m.pos.y) / m.scale) : 0; void V;
    const n = mobile ? 7 : big_ ? 34 : 15; for (let i = 0; i < n; i++) bit(m, g.K.bits[i % g.K.bits.length], g.K); }
  function decay(m, dt) {
    const g = m.rig, S = m.save, base = m.slot * ROW + HEAD * 4, t = m.dead, gone = sm(1.35, 2.45, t); dt = min(dt, .05);
    for (let j = 0; j < m.parts.length; j++) { const P = m.parts[j], soft = P[22], G = soft ? 3.2 : 13, fl = m.floor + P[21] * (1 - gone); P[7] -= G * dt; if (soft) { const d = exp(-2.2 * dt); P[6] *= d; P[7] *= d; P[8] *= d; } P[3] += P[6] * dt; P[4] += P[7] * dt; P[5] += P[8] * dt; if (P[4] < fl) { P[4] = fl; if (P[7] < 0) { P[7] *= P[7] < -1.2 ? -.28 : 0; P[23] = 1; } const d = exp(-7 * dt); P[6] *= d; P[8] *= d; P[18] *= d; P[19] *= d; P[20] *= d; }
      euler(P[18] * dt, P[19] * dt, P[20] * dt, L9); for (let c = 0; c < 9; c++) Q9[c] = P[9 + c]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) D9[r * 3 + c] = L9[r * 3] * Q9[c] + L9[r * 3 + 1] * Q9[3 + c] + L9[r * 3 + 2] * Q9[6 + c]; for (let r = 0; r < 3; r++) { const a = D9[r * 3], b = D9[r * 3 + 1], c = D9[r * 3 + 2], l = 1 / (hypot(a, b, c) || 1); P[9 + r * 3] = a * l; P[10 + r * 3] = b * l; P[11 + r * 3] = c * l; } }
    for (let b = 0; b < g.nb; b++) { const P = m.parts[g.grp[b]], o = b * 12, s = b === g.B.core ? 1 - sm(.05, .45, t) : 1 - gone, q = P[22] ? 1 - .80 * sm(.1, 1.3, t) : 1, wd = P[22] ? 1 + .25 * sm(.2, 1.2, t) : 1; for (let r = 0; r < 3; r++) { const y = r === 1 ? q * s : wd * s, a = P[9 + r * 3] * y, c = P[10 + r * 3] * y, d = P[11 + r * 3] * y; for (let k = 0; k < 4; k++) { const e = k === 3 ? 1 : 0; TD[base + o + r * 4 + k] = a * (S[o + k] - e * P[0]) + c * (S[o + 4 + k] - e * P[1]) + d * (S[o + 8 + k] - e * P[2]) + e * (P[3 + r] - (r === 1 ? gone * P[21] * .8 : 0)); } } } }
  function bit(m, kind, K) {
    const o = bn++ % BITS * 20, R = Math.random, a = R() * TAU, h = K.h * m.scale, x = m.pos.x + cos(a) * K.r * R() * .8, z = m.pos.z + sin(a) * K.r * R() * .8, y = m.pos.y + h * (.15 + .75 * R()), v = .6 + 2.6 * R(), vy = 1 + 3.2 * R(), light = kind === LEAF || kind === CLOTH || kind === STRAW, G = light ? 3.6 : 12.5, c = K.mat[kind] ? lin(K.mat[kind]) : [.3, .3, .3], s = (light ? .045 : .05) * (K.h > 2.5 ? 1.9 : 1) * (.6 + R()), fl = height(x, z), hh = max(.05, y - fl - s * .4), f = (vy + sqrt(vy * vy + 2 * G * hh)) / G, sh = .7 + .6 * R();
    const S = kind === LEAF ? [s * 1.5, s * .12, s * .8] : kind === CLOTH ? [s * 1.5, s * .16, s * 1.3] : kind === STRAW || kind === BARK || kind === THORN ? [s * .32, s * .32, s * 2.2] : [s, s * .8, s * .95], glow = kind === EMBER || kind === EYE; if (glow) { const q = kind === EYE ? K.eye : K.core; c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; S[0] = S[1] = S[2] = s * .5; }
    bi.set([x, y, z, time, cos(a) * v, vy, sin(a) * v, f, ...S, min(2.5, f + .8 + R() * .9), (R() - .5) * 14, (R() - .5) * 14, (R() - .5) * 14, G, c[0] * sh, c[1] * sh, c[2] * sh, glow ? .8 : 0], o); bib.addUpdateRange(o, 20); bib.needsUpdate = true; bitsEnd = max(bitsEnd, time + 2.6); }

  // ---------------------------------------------------------------------------------------------- the monsters themselves
  const wind = { x: WIND[0], z: WIND[1], gust: 0 }, gustAt = (x, z, t) => { const p = (x * WIND[0] + z * WIND[1] - t * 8.5) / 13, q = (x * -WIND[1] + z * WIND[0]) / 21, a = sin(p + 1.7 * sin(q)) * .5 + sin(p * 2.3 + q * 2 + 1.1) * .3 + sin(p * .41 - q + 2) * .35; return .22 + .78 * sm(-.35, .75, a); };
  let serial = 0;
  function spawn(type) {
    const rig = rigs[type]; if (!rig) throw new Error('no such monster: ' + type); const slot = free.length ? free.pop() : -1, K = rig.K, seed = (serial++ * .61803 + .17) % 1, big_ = K.h > 2.5;
    const m = { type, pos: new THREE.Vector3(), yaw: 0, scale: 1, frozen: 0, flash: 0, hp: 1, shade: 1, glow: null, height: K.h, radius: K.r, rig, slot, seed, tint: seed, t: seed * 50, w: new Float32Array(8), state: -1, speed: 0, at: 9, born: 0, dead: 0, ph: seed, sh: 1, px: NaN, py: 0, pz: 0, pyaw: 0, vx: 0, vz: 0, vy: 0, lx: 0, lz: 0, ax: 0, az: 0, tr: 0, gs: 0, sp: 0, wx: 0, wz: 0, gust: .3, air: false, airT: 0, look: [0, 0, 0], lk: [0, 0, 0], lookT: seed * 2, hop: 0, hopv: 0, bob: 0, dip: 0, hurt: 0, hside: 1, was: 0, arm: [0, 0], hopK: 0, pu: 0, act: 0, up: 0, hit_: 0, hangs: new Float32Array(rig.hang.length * 4), dn: rig.hang.map(h => rig.H[h[0] * 3 + 1] > K.h * .5 && !/sk|cp|tail|sc|beard/.test(DATA.find(d => d.name === type).bones[h[0]].n) ? -1 : 1), swx: 0, swz: 0, sway: [0, 0, 0, 0], fresh: true, feet: null, po: null, acc: 0, D: 10, nx: 0, nz: 0, ny: 0, slopeT: 0, grow: 0, size: big_ ? 1 : .95 + .10 * ((seed * 7.3) % 1), gone: false, top, set, remove };
    if (rig.legs.length) feetOf(m, rig.legs.length); if (type === 'husk') m.po = { x: 0, z: 0, fx: 0, fz: 0, down: true, extra: false, u: 0 }; m.w[0] = 1; if (slot >= 0) { TD.fill(0, slot * ROW, slot * ROW + ROW); all.push(m); } return m; }
  // repeating the same word changes nothing: only a new one starts an action
  function set(anim, speed = 1) { const s = ANIM[anim] ?? 0; if (this.dead) return; this.speed = +speed || 0; if (s === ANIM.spawn) { if (this.state !== s) this.born = 0; this.state = s; return; } if (s === this.state) return; if (s === ANIM.attack || s === ANIM.cast) this.at = 0; if (s === ANIM.hurt) kick(this); if (s === ANIM.die) { this.die = true; } this.state = s; }
  const kick = m => { m.hurt = 1; m.hside = Math.random() < .5 ? -1 : 1; m.hopv -= 1.2; };
  function top() { return this.pos.y + (this.height * 1.04 + (this.type === 'bramble king' ? .05 : 0)) * this.scale * max(.2, this.grow || 1); }
  function remove() { if (this.gone) return; this.gone = true; const i = all.indexOf(this); if (i >= 0) { all[i] = all[all.length - 1]; all.pop(); free.push(this.slot); } }

  const CAM = new THREE.Vector3(), PM = new THREE.Matrix4(), FR = new THREE.Frustum(), SPH = new THREE.Sphere(); let frameNo = 0, tPose = 0;
  function update(dt, now, camera) {
    dt = dt > 0 ? min(dt, .1) : 0; time = now; frameNo++; U.uT.value = now; CAM.setFromMatrixPosition(camera.matrixWorld); if (!W) U.uCam.value.copy(CAM); PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert()); FR.setFromProjectionMatrix(PM); U.uTune.value.set(mon.tune.sun, mon.tune.amb); U.uFlash.value = mon.flash || (W && W.uFlash ? W.uFlash.value : 0);
    const LL = mon.lights || lights; for (let i = 0; i < 4; i++) { const l = LL && LL[i]; if (l) { U.uLPos.value[i].set(l.pos.x, l.pos.y, l.pos.z, l.radius); U.uLCol.value[i].set(l.color.r, l.color.g, l.color.b); } else U.uLCol.value[i].set(0, 0, 0); }
    const w = mon.wind, wl = w ? hypot(w.x, w.z) || 1 : 1; wind.x = w ? w.x / wl : WIND[0]; wind.z = w ? w.z / wl : WIND[1]; U.uWind.value.x = wind.x; U.uWind.value.y = wind.z;
    for (const n of NAMES) for (const l of rigs[n].lod) l.n = 0; ns = 0;
    for (let i = 0; i < all.length; i++) {
      const m = all[i], g = m.rig, K = g.K, o = m.slot * ROW, dx = m.pos.x - CAM.x, dy = m.pos.y + K.h * .5 - CAM.y, dz = m.pos.z - CAM.z, D = m.D = sqrt(dx * dx + dy * dy + dz * dz), ice = clamp(m.frozen, 0, 1), live = ice > .02 ? max(0, 1 - ice * 3) : 1; m.born += dt; const b = m.born, sz = m.scale * m.size; let grow = 1;
      if (m.die && !m.dead) { if (b < .05) { m.acc = 0; pose(m, 0); } fallApart(m); }
      // how it really moves, whatever anybody says
      if (!(m.px === m.px)) { m.px = m.pos.x; m.py = m.pos.y; m.pz = m.pos.z; m.pyaw = m.yaw; } if (dt > 1e-5) { let ux = (m.pos.x - m.px) / dt, uz = (m.pos.z - m.pz) / dt, uy = (m.pos.y - m.py) / dt; if (ux * ux + uz * uz > 2500) { ux = uz = uy = 0; m.fresh = true; } const k = 1 - exp(-16 * dt), ox = m.lx, oz = m.lz, c = cos(m.yaw), s = sin(m.yaw); m.vx += (ux - m.vx) * k; m.vz += (uz - m.vz) * k; m.vy += (uy - m.vy) * k; m.lx = m.vx * c - m.vz * s; m.lz = m.vx * s + m.vz * c; const q = 1 - exp(-10 * dt); m.ax += (clamp((m.lx - ox) / dt, -30, 30) - m.ax) * q; m.az += (clamp((m.lz - oz) / dt, -30, 30) - m.az) * q; m.tr += (clamp(turn(m.yaw - m.pyaw) / dt, -7, 7) - m.tr) * q; m.sp = hypot(m.vx, m.vz); m.px = m.pos.x; m.py = m.pos.y; m.pz = m.pos.z; m.pyaw = m.yaw; }
      m.air = K.name !== 'wisp' && abs(m.vy) > 1.5 + m.sp * .75; m.gs = m.sp;
      if (m.flash > m.was + .3 && !m.dead) kick(m); m.was = m.flash;
      if (!m.dead) {
        m.acc += dt * live; const far_ = mobile ? 38 : 65, every = D > far_ * 1.5 ? 3 : D > far_ ? 2 : 1;
        if (live > 0 && (every === 1 || (frameNo + m.slot) % every === 0 || b < .1)) {
          const h = min(m.acc, .12); m.acc = 0; m.t += h; m.at += h; m.hurt *= exp(-7 * h); const sc = m.scale; m.scale = sz; // the small ones differ a little in size
          const s = m.state < 0 || m.state > 5 || m.state === A.hurt ? 0 : m.state; for (let k = 0; k < 6; k++) { const to = k === s ? 1 : 0; m.w[k] += (to - m.w[k]) * (1 - exp(-(s === A.attack || s === A.cast ? 26 : m.w[A.attack] + m.w[A.cast] > .1 ? 7 : 10) * h)); }
          const gu = m.gust = w && w.gust !== undefined ? .22 + .78 * clamp(w.gust, 0, 1) : gustAt(m.pos.x, m.pos.z, now), c = cos(m.yaw), q = sin(m.yaw); m.wx = (wind.x * c - wind.z * q) * gu; m.wz = (wind.x * q + wind.z * c) * gu;
          if ((m.lookT -= h) < 0) { m.lookT = 1 + Math.random() * 3; const z = Math.random() < .35 ? 0 : 1; m.lk[0] = (Math.random() - .5) * .9 * z; m.lk[1] = (Math.random() - .5) * .28 * z; m.lk[2] = (Math.random() - .5) * .4 * z; } for (let k = 0; k < 3; k++) m.look[k] += (m.lk[k] - m.look[k]) * (1 - exp(-6 * h));
          const hv = m.hopv; m.hopv += (-190 * m.hop - 17 * m.hopv) * h; m.hop += m.hopv * h; m.bob = (m.hopv - hv) / max(h, .004) * .05; for (let k = 0; k < 2; k++) m.arm[k] += (clamp(-m.hopv * .28, -.6, .6) - m.arm[k]) * (1 - exp(-(9 - k * 2) * h));
          m.dip = clamp(-m.hop * .6, 0, .2) * K.h * .3; // hanging cloth and moss follow late
          const sk = 42, sd = 5.2, W_ = m.sway, tx = -m.lx * .045 * g.swing / .16 * .35 - m.ax * .004, tz = -m.lz * .045 * g.swing / .16 * .35 - m.az * .004; W_[2] += (sk * (tx - W_[0]) - sd * W_[2]) * h; W_[0] = clamp(W_[0] + W_[2] * h, -.4 * K.h * .4, .4 * K.h * .4); W_[3] += (sk * (tz - W_[1]) - sd * W_[3]) * h; W_[1] = clamp(W_[1] + W_[3] * h, -.4 * K.h * .4, .4 * K.h * .4);
          pose(m, h); m.scale = sc; }
      } else { m.dead += dt; decay(m, dt); m.pu = 0; }
      const T = b / (K.h > 2.5 ? 1.25 : .55); if (T < 1) { const e = 1 - (1 - T) ** 3; grow = e * (1 + .22 * sin(T * PI)); } m.grow = grow; const S = sz * grow, sink = K.name === 'wisp' ? 0 : (1 - min(1, T)) * -K.h * .10;
      m.sh += (clamp(m.shade ?? 1, 0, 1) - m.sh) * (1 - exp(-10 * dt)); const on = m.dead ? max(0, 1 - m.dead * 3.2) : min(1, T * 1.2) * (1 - .55 * m.w[A.stunned] * (.5 + .5 * sin(m.t * 9))), cy = cos(m.yaw), sy = sin(m.yaw), shiver = ice > .02 && ice < .97 ? sin(now * 47 + m.seed * 9) * .012 * (1 - ice) * K.h : 0, G = m.glow;
      TD[o] = m.pos.x + shiver; TD[o + 1] = m.pos.y + sink; TD[o + 2] = m.pos.z; TD[o + 3] = S; TD[o + 4] = cy; TD[o + 5] = sy; TD[o + 6] = m.seed; TD[o + 7] = m.seed * 30 - (ice > .5 ? 0 : 0); TD[o + 8] = ice; TD[o + 9] = m.dead ? 0 : clamp(m.flash, 0, 1); TD[o + 10] = m.sh; TD[o + 11] = m.dead; if (G) { TD[o + 12] = G[0] || 0; TD[o + 13] = G[1] || 0; TD[o + 14] = G[2] || 0; } else TD[o + 12] = TD[o + 13] = TD[o + 14] = 0; TD[o + 15] = on; TD[o + 16] = m.sway[0]; TD[o + 17] = 0; TD[o + 18] = m.sway[1]; TD[o + 19] = m.gust; TD[o + 20] = m.pu * on;
      SPH.center.set(m.pos.x, m.pos.y + K.h * .5 * m.scale, m.pos.z); SPH.radius = K.h * .85 * m.scale + (m.dead ? 1.5 : 0); if (!FR.intersectsSphere(SPH)) continue;
      const far = mobile ? (K.h > 2.5 && D < 9 && quality > 1 ? 0 : 1) : D > K.far * (quality < 1 ? .5 : 1) ? 1 : 0, l = g.lod[far]; l.slot.array[l.n++] = m.slot;
      // what lies under it, its glinting eyes, its bar
      if (D < 46) { const fly = K.name === 'wisp'; if (--m.slopeT < 0) { m.slopeT = 7 + (m.slot & 3); const x = m.pos.x, z = m.pos.z, h = height(x, z), q = fly || abs(h - m.pos.y) < .3; m.ny = fly ? h : 0; m.nx = q ? clamp((height(x + .4, z) - height(x - .4, z)) / .8, -.8, .8) : 0; m.nz = q ? clamp((height(x, z + .4) - height(x, z - .4)) / .8, -.8, .8) : 0; } const y = fly ? m.ny : m.air && m.ny ? m.pos.y : m.pos.y, a = (fly ? .34 : .74) * min(1, grow) * (m.dead ? 1 - sm(.1, 1.2, m.dead) : 1) * sm(46, 34, D) * (m.air ? .4 : 1); if (a > .01) sprite(0, m.pos.x, y + .035, m.pos.z, K.blob[0] * m.scale * 1.15, K.blob[1] * m.scale * 1.15, a, m.yaw, m.nx, m.nz, 0, 0); if (K.h > 2.5 && !m.dead && D < 32 && !m.air && grow > .9) for (let k = 0; k < m.feet.length; k++) { const F = m.feet[k], q = K.h > 4 ? .36 : .52; sprite(0, F.x, F.y - F.lift * S + .03, F.z, q * S, q * S, .62 * sm(32, 22, D) * (1 - min(.7, F.lift * 2)), 0, m.nx, m.nz, 0, 0); } }
      if (on > .03 && ice < .9 && D < 120) { eyes(m, g, D, on * (1 - ice), cy, sy, S); }
      if (K.name === 'husk' && D < 40 && !m.dead && ice < .3) for (let k = 0; k < (mobile ? 1 : 3); k++) { const u = (now * .30 + k / 3 + m.seed) % 1, a = .26 * sm(0, .25, u) * (1 - u) * sm(40, 25, D), q = k * 2.1 + floor(now * .30 + k / 3 + m.seed) * 1.7 + m.seed * 9; sprite(3, m.pos.x + sin(q) * .14 + wind.x * u * u * 1.1 * (.4 + m.gust), m.pos.y + (1.35 + .5 * (k & 1)) * m.scale + u * 1.25, m.pos.z + cos(q) * .14 + wind.z * u * u * 1.1 * (.4 + m.gust), .12 + u * .42, .12 + u * .42, a, q, .34, .31, .30, 0); }
      if (m.hp < .999 && m.hp > 0 && !m.dead && D < 70) { const boss = K.h > 4, k = (1 + D * .045) * (boss ? 1 : .9), hp = m.hp, y = m.top() + (boss ? .28 : .13) + D * .002, C = hp > .5 ? GREEN : hp > .25 ? AMBER : CRIMSON; sprite(2, m.pos.x, y, m.pos.z, (boss ? 1.15 : K.h > 2.5 ? .5 : .33) * k, (boss ? .075 : .05) * k, sm(70, 50, D), hp, C[0], C[1], C[2], boss ? 1 : 0); }
    }
    for (const n of NAMES) for (const l of rigs[n].lod) { const on = l.n > 0; l.mesh.visible = on; if (on) { l.g.instanceCount = l.n; l.slot.needsUpdate = true; l.slot.clearUpdateRanges(); l.slot.addUpdateRange(0, l.n); } }
    sprites.visible = ns > 0; if (ns) { sg.instanceCount = ns; sib.clearUpdateRanges(); sib.addUpdateRange(0, ns * 12); sib.needsUpdate = true; } bits.visible = now < bitsEnd; if (bits.visible) bg.instanceCount = min(bn, BITS); if (all.length) tex.needsUpdate = true;
  }
  const GREEN = lin('#9fd05a'), AMBER = lin('#f0b03c'), CRIMSON = lin('#e5482e');
  function eyes(m, g, D, a, cy, sy, S) { const e = g.eyeAt, o = m.slot * ROW + HEAD * 4 + g.head * 12, x = TD[o] * e[0] + TD[o + 1] * e[1] + TD[o + 2] * e[2] + TD[o + 3], y = TD[o + 4] * e[0] + TD[o + 5] * e[1] + TD[o + 6] * e[2] + TD[o + 7], z = TD[o + 8] * e[0] + TD[o + 9] * e[1] + TD[o + 10] * e[2] + TD[o + 11], fx = -TD[o + 2], fz = -TD[o + 10], X = (x * cy + z * sy) * S + m.pos.x, Y = y * S + m.pos.y, Z = (-x * sy + z * cy) * S + m.pos.z, FX = fx * cy + fz * sy, FZ = -fx * sy + fz * cy, dx = CAM.x - X, dy = CAM.y - Y, dz = CAM.z - Z, d = hypot(dx, dy, dz) || 1, f = (FX * dx + FZ * dz) / d, k = a * (.4 + .6 * sm(3, 11, D)) * sm(0, .5, f) * sm(.93, .62, abs(dy) / d) * g.K.halo[2]; if (k < .01) return; const q = min((g.K.h > 2.5 ? .30 : .26) * S, d * .3) / d, s = (1 + D * .030) * S, E = g.K.eye, b = .045 * (1 + 1.2 * m.pu) * (1 + min(D, 60) * .055); sprite(1, X + dx * q, Y + dy * q, Z + dz * q, g.K.halo[0] * 1.5 * s, g.K.halo[1] * 1.6 * s, k, 0, E[0] * b, E[1] * b, E[2] * b, 0); }

  const mon = { spawn, update, tune: { sun: 1, amb: 1 }, lights, flash: 0, wind: null, list: all, types: NAMES, setQuality(q) { quality = q; }, setupMs: 0, _rigs: rigs, _TD: TD, get draws() { return meshes.filter(o => o.visible).length; }, get tris() { return NAMES.reduce((s, n) => s + rigs[n].lod.reduce((q, l) => q + l.n * l.g.index.count / 3, 0), 0); }, dispose() { for (const o of meshes) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } tex.dispose(); } };
  mon.setupMs = performance.now() - t00; return mon;
}
