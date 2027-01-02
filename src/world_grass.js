import * as THREE from 'three';

// One draw call per band. A blade is addressed by gl_InstanceID: tile = id / perTile, blade = id % perTile.
const MAXT = 200, MAXT_M = 96;
export const BANDS = [
  //  r0   r1  tile  n(per side)  segs   w(base half width)
  { r0: 0, r1: 10, tile: 2.5, n: 45, seg: 4, fin: 0, fout: 3.2 },
  { r0: 7, r1: 28, tile: 4, n: 41, seg: 2, fin: 3.2, fout: 8 },
  { r0: 20.5, r1: 84, tile: 10, n: 40, seg: 1, fin: 8, fout: 24 },
  { r0: 61, r1: 320, tile: 30, n: 38, seg: 1, fin: 24, fout: 70 },
];
// phones: nothing past 48 m is a blade, the painted ground takes over; wider blades in looser clumps
export const BANDS_M = [
  { r0: 0, r1: 5.5, tile: 2, n: 23, seg: 3, fin: 0, fout: 2 },
  { r0: 4, r1: 16, tile: 3.5, n: 21, seg: 2, fin: 2, fout: 5 },
  { r0: 11.5, r1: 50, tile: 9, n: 20, seg: 1, fin: 5, fout: 18 },
];
export const QUALITY_M = [{ n: .8, r: .86 }, { n: .9, r: .94 }, { n: 1, r: 1 }, { n: 1.12, r: 1.06 }];
export const QUALITY = [
  { n: .46, r: .55, f: .6 }, { n: .74, r: .8, f: .8 }, { n: 1, r: 1 }, { n: 1.22, r: 1.15 },
];

const MOTION = /* glsl */`
struct Move{ vec2 lean; float burn,heat,tramp,gust,frost,bloom; };
vec2 shockOne(vec4 s,vec2 p){ vec2 d=p-s.xy; float r=length(d), e=(r-s.z*24.)/2.6; return d/max(r,.1)*(exp(-e*e)*max(s.w,0.)*exp(-s.z*1.1)); }
Move moveAt(vec2 p,float h1,bool near){
  Move m; m.gust=gustAt(p);
  m.lean=WIND*(.10+m.gust*.62);
  float fl=sin(uTime*(2.6+h1*2.2)+h1*40.+dot(p,WIND)*.9)*(.05+.10*m.gust); m.lean+=vec2(WIND.y,-WIND.x)*fl+WIND*fl*.6;
  m.burn=0.;m.heat=0.;m.tramp=0.;m.frost=0.;m.bloom=0.;
  vec2 u=(p-uWin.xy)*uWin.z; vec2 e=min(u,1.-u); float in_=clamp(min(e.x,e.y)*14.,0.,1.);
  if(in_>0.){ vec4 b=textureLod(uSimB,u,0.); m.burn=b.x*in_;m.heat=max(b.y,0.)*in_;m.frost=max(-b.y,0.)*in_;m.tramp=max(b.z,0.)*in_;m.bloom=max(-b.z,0.)*in_;
    vec4 a=textureLod(uSimA,u,0.); m.lean+=a.xy*in_*1.25; }
  if(in_<1.) m.lean+=(shockOne(uShock[0],p)+shockOne(uShock[1],p)+shockOne(uShock[2],p))*(1.-in_);
  return m;
}
vec3 shadeGrass(vec3 alb,vec3 N,vec3 wp,float t,float ao,float thin,float sh){
  vec3 V=normalize(wp-uCam); float nl=dot(N,uSunDir);
  float front=max(nl*.62+.38,0.); float back=pow(max(dot(V,uSunDir),0.),5.);
  vec3 c=alb*(uAmb*ao*(.55+.45*N.y)+uSunCol*sh*ao*front*.62);
  c+=alb*vec3(1.15,1.12,.55)*uSunCol*sh*(back*1.55+.24)*thin*ao;
  c+=alb*(spellLight(wp,N)*2.2+lampLight(wp,N,.8)*1.2)*ao+alb*uFlash*vec3(3.2,3.9,5.6)*ao;
  return c;
}`;

const VERT = (b, C, mt) => /* glsl */`
${C}
#define SEG ${b.seg}
#define BAND ${b.i}
uniform vec4 uTiles[${mt}]; uniform vec4 uBand; uniform vec4 uFade; uniform vec3 uCamR; uniform mat4 uVP;
centroid out vec3 vC; centroid out vec2 vS;
${MOTION}
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 rnd(uvec3 v){ return vec3(pcg(v)>>8u)/16777216.; }
void main(){
  int n=int(uBand.x), per=n*n, ti=gl_InstanceID/per, bi=gl_InstanceID-ti*per; vec4 T=uTiles[ti];
  uvec3 key=uvec3(uint(bi),uint(int(floor(T.x/uBand.y+.5))+4096),uint(int(floor(T.y/uBand.y+.5))+4096)+uint(BAND)*8192u);
  vec3 h=rnd(key), g=rnd(key+uvec3(91u,17u,5u));
  vec2 p=T.xy+(vec2(float(bi%n),float(bi/n))+.5+(h.xy-.5)*1.5)*(uBand.y/uBand.x);
#if BAND<2
  // clumps: blades lean in to a shared centre and share height and facing
  vec2 cq=p/.62; ivec2 ci=ivec2(floor(cq)); vec3 ch=rnd(uvec3(uint(ci.x+8192),uint(ci.y+8192),77u)); vec2 cc=(vec2(ci)+.25+.5*ch.xy)*.62;
  p=mix(p,cc,.20*g.z);
#else
  vec3 ch=h.zxy; vec2 cc=p;
#endif
  vec2 dc=p-uCam.xz; float d=length(dc);
  float vis=(uFade.y>0.?smoothstep(uFade.x,uFade.x+uFade.y,d+(h.z-.5)*uFade.y*.6):1.)*(1.-smoothstep(uFade.z-uFade.w,uFade.z,d+(g.x-.5)*uFade.w*.5));
  vC=vec3(0.); vS=vec2(0.);
  if(vis<=.02){ gl_Position=vec4(0.,0.,2.,1.); return; }
  vec4 te=terrain(p); float soil=te.w; if(soil>.34+.5*fract(h.z*5.7+g.z*3.1)){ gl_Position=vec4(0.,0.,2.,1.); return; } vec3 root=vec3(p.x,te.x,p.y); vec3 Ng=normalize(vec3(-te.y,1.,-te.z));
#if BAND<2
  const float l1=0., l2=0.;
#elif BAND==2
  const float l1=1., l2=3.;
#else
  const float l1=2., l2=4.5;
#endif
  vec4 N1=textureLod(uNoise,p/74.,l1), N2=textureLod(uNoise,p/19.,l2);
  float sh=cloudShade(p)*sunHard(root+vec3(0.,.16+.3*h.z,0.)), gao=groundAt(p).x;
  Move m=moveAt(p,h.z,BAND<2); m.lean*=1.-.75*m.frost;
  float tall=mix(.34,.80,smoothstep(.3,.7,N1.b))*mix(.72,1.18,ch.z)*mix(.70,1.16,g.y);
  float seed=step(.955,g.z)*float(BAND<2)*step(.25,N2.b);
  tall*=1.+seed*.42;
  float hb=fract(h.z*7.31+g.x*3.17), charred=smoothstep(hb*.72+.04,hb*.72+.26,m.burn), singe=smoothstep(.02,.45,m.burn)*(1.-charred);
  tall*=mix(1.,.17+.34*g.x*g.x,charred)*(1.-singe*.45*h.y);
  tall*=mix(1.,.62,m.tramp*(1.-charred));
#if BAND==2
  tall*=1.06;
#elif BAND==3
  tall*=1.12;
#endif
  tall*=sqrt(vis)*(1.-.75*soil)*(1.+.22*m.bloom);
  float fa=(h.x*2.+ch.x*1.2)*6.2832; vec2 face=vec2(cos(fa),sin(fa));
  vec2 lean=face*mix(.16,.62,g.x)*(1.-seed*.6)+(p-cc)*.5+m.lean;
  float la=length(lean); vec2 ld=lean/max(la,1e-3);
  float a=min(la*1.05,2.0), th0=clamp(a*.22+m.tramp*(1.-charred)*(.75+.5*h.x),0.,1.35); a=max(a*(1.-.35*m.tramp)+charred*(.5+1.3*g.y),.06);
  int row=gl_VertexID>>1; float sd=(gl_VertexID&1)==0?-1.:1.; float t=float(row)/float(SEG);
  if(row==SEG) sd=0.;
#if SEG==4
  t=pow(t,.9); if(seed>.5) t=row==1?.42:row==2?.78:row==3?.88:t;
#elif SEG==2
  if(seed>.5&&row==1) t=.86;
#endif
  float an=th0+a*t, x=(cos(th0)-cos(an))/a, y=(sin(an)-sin(th0))/a;
  vec3 pos=root+vec3(ld.x*x,y,ld.y*x)*tall; pos.y-=.02;
  // width: widened in the distance so blades never fall under a pixel
  vec2 sf=normalize(mix(vec2(-face.y,face.x),vec2(-ld.y,ld.x),.55)+1e-4);
  float w=mix(.0042,.0082,h.y)*uBand.z*(.4+.6*vis);
  w=max(w,d*uBand.w);
  float prof=seed>.5?.20+step(.8,t)*.42:(1.-.45*t*t)*(.72+.28*smoothstep(0.,.25,t));
  vec3 side=vec3(sf.x,0.,sf.y); float cs=dot(side,uCamR); side=normalize(side+uCamR*(cs<0.?-1.:1.)*.75);
  pos+=side*sd*w*prof;
  // light
  vec3 tang=normalize(vec3(ld.x*sin(an),cos(an)+.001,ld.y*sin(an)));
  vec3 nb=normalize(cross(tang,vec3(sf.x,0.,sf.y))); if(dot(nb,pos-uCam)>0.) nb=-nb;
  vec3 N=normalize(mix(nb,Ng,clamp(.45+d*.02,0.,.92)));
  vec3 pc=patchColor(N1.r,N2.r);
  pc*=mix(.78,1.28,g.y)*mix(vec3(1.),vec3(1.20,1.04,.74),h.y*.9);
  vec3 tipc=pc*vec3(1.75,1.55,1.25)+vec3(.030,.022,.006), rootc=pc*vec3(.30,.42,.34);
  vec3 alb=mix(rootc,mix(pc,tipc,t*t),smoothstep(-.05,.62,t));
  if(seed>.5) alb=mix(alb,vec3(.30,.215,.10)*mix(.7,1.2,h.x),smoothstep(.45,.72,t));
  alb*=1.+m.gust*.42*t;
  alb=mix(alb,mix(vec3(.13,.085,.030),vec3(.022,.016,.010),smoothstep(.55,1.,t)),singe*smoothstep(.05,.7,t)*.92);
  alb=mix(alb,vec3(.013,.0105,.009)*(1.+h.x),charred*.97);
  alb=mix(alb,alb*vec3(1.05,1.5,.9),m.bloom*.55); alb=mix(alb,vec3(.42,.50,.58)*(.55+.45*t)*(.85+.3*h.x),m.frost*(1.-charred)*smoothstep(-.1,.5,t+h.y*.3-.1)*.9);
  float dens=smoothstep(3.,40.,d);
  float ao=mix(mix(.10,1.,smoothstep(0.,.85,t)),mix(.42,1.,t),dens); ao=mix(ao,.95,max(m.tramp*.75,charred*.8))*gao;
  vec3 c=shadeGrass(alb,N,pos,t,ao,mix(t,.7,m.tramp)*(1.-charred),sh);
  // glossy sheen along bent blades
  vec3 V=normalize(uCam-pos), H=normalize(V+uSunDir); float sp=pow(max(dot(nb,H),0.),22.)*(1.-charred); c+=uSunCol*sh*sp*.09*t*(1.-dens*.7);
  // embers
  float em=m.heat*smoothstep(.15,1.,t)*smoothstep(h.x*.7,h.x*.7+.35,m.heat+.12); float ep=smoothstep(.30,.75,textureLod(uNoise,p/2.3+uTime*.03,0.).a*.8+.1+(g.y-.5)*1.0); c+=mix(vec3(2.2,.26,.012),vec3(11.,2.9,.24),ep*ep*m.heat)*em*(.25+ep)*(.65+.35*sin(uTime*(7.+h.y*9.)+h.x*50.));
#if BAND>=2
  // far blades give up their own colour for the field's: only their outline is left, so nothing can sparkle
#ifdef LITE
  float fd=smoothstep(12.,36.,d);
#else
  float fd=smoothstep(38.,92.,d);
#endif
  if(fd>0.){ vec3 cc=canopyLit(canopy(textureLod(uNoise,p/74.,2.),textureLod(uNoise,p/19.,4.5),textureLod(uNoise,p/330.,0.).r,smoothstep(160.,520.,d),.5,m.gust)*mix(.80+.40*t,1.,smoothstep(50.,140.,d)),Ng,(root-uCam)/max(length(root-uCam),.01),sh);
    cc=mix(cc,c,smoothstep(.05,.3,m.burn+m.heat+m.frost+m.bloom)); c=mix(c,cc+spellLight(pos,Ng)*alb*2.,fd); }
#endif
  vC=applyFog(c,pos); vS=vec2(sd,smoothstep(.0018,.0070,w/max(d,.3)));   // the rib only shows on blades a few pixels wide
  gl_Position=uVP*vec4(pos,1.);
}`;
const FRAG = (b) => `precision highp float; centroid in vec3 vC; centroid in vec2 vS; layout(location=0) out vec4 o;
void main(){ ${b.seg > 1 ? 'float r=abs(vS.x); o=vec4(vC*mix(.97,.86+.30*r*r,vS.y),1.);' : 'o=vec4(vC,1.);'} }`;

// ---- flowers -------------------------------------------------------------
const FLOWER_V = (C, mt) => /* glsl */`
${C}
uniform vec4 uTiles[${mt}]; uniform vec4 uBand; uniform vec4 uFade; uniform mat4 uVP; in vec3 position; in float part; centroid out vec3 vC;
${MOTION}
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 rnd(uvec3 v){ return vec3(pcg(v)>>8u)/16777216.; }
void main(){
  int n=int(uBand.x), per=n*n, ti=gl_InstanceID/per, bi=gl_InstanceID-ti*per; vec4 T=uTiles[ti];
  uvec3 key=uvec3(uint(bi),uint(int(floor(T.x/uBand.y+.5))+4096),uint(int(floor(T.y/uBand.y+.5))+4096)+99u*8192u);
  vec3 h=rnd(key), g=rnd(key+uvec3(9u,1u,5u));
  vec2 p=T.xy+(vec2(float(bi%n),float(bi/n))+h.xy)*(uBand.y/uBand.x);
  vec4 N1=textureLod(uNoise,p/74.,0.), N2=textureLod(uNoise,p/31.+.37,0.);
  float d=length(p-uCam.xz);
  float keep=step(h.z,smoothstep(.50,.72,N2.g)*.95+.03), far=1.-smoothstep(uFade.z-uFade.w,uFade.z,d);
  Move m=moveAt(p,h.z,true);
  keep=max(keep,step(h.z,m.bloom*.9)); keep*=step(m.burn,.25);
  vC=vec3(0.);
  if(keep*far<=.02){ gl_Position=vec4(0.,0.,2.,1.); return; }
  vec4 te=terrain(p); if(te.w>.3){ gl_Position=vec4(0.,0.,2.,1.); return; } float tall=mix(.34,.80,smoothstep(.3,.7,N1.b))*mix(.82,1.14,g.y)*mix(1.,.3,m.tramp);
  vec2 lean=m.lean+(g.xz-.5)*.5; float la=length(lean); vec2 ld=lean/max(la,1e-3); float a=clamp(la,.05,1.9);
  float th=part<0.?a*position.y:a; float x=(1.-cos(th))/a,y=sin(th)/a;
  vec3 pos=vec3(p.x,te.x,p.y)+vec3(ld.x*x,y,ld.y*x)*tall;
  vec3 up=normalize(vec3(ld.x*sin(th),cos(th),ld.y*sin(th))+(g-.5)*.9), rt=normalize(cross(up,vec3(.3,.1,1.))), fw=cross(rt,up);
  float s=mix(.016,.027,g.x)*sqrt(far)*(1.+d*.022); vec3 col;
  float kind=textureLod(uNoise,p/47.+.11,0.).r+(h.x-.5)*.12;
  vec3 pet=kind>.55?vec3(.82,.80,.72):kind>.46?vec3(.86,.55,.06):vec3(.30,.20,.66);
  if(part<0.){ pos+=rt*position.x*.0035*(1.+d*.12); col=vec3(.07,.10,.03); }
  else { float ca=cos(h.y*6.28),sa=sin(h.y*6.28); vec2 q=vec2(position.x*ca-position.z*sa,position.x*sa+position.z*ca); pos+=(rt*q.x+fw*q.y+up*position.y)*s; col=part>.5?(kind>.55?vec3(.75,.42,.03):vec3(.35,.18,.03)):pet*(.75+.25*length(position.xz)); }
  float sh=cloudShade(p)*sunHard(pos+vec3(0.,.05,0.));
  vec3 c=shadeGrass(col,up,pos,1.,1.,part<0.?.3:.55,sh);
  vC=applyFog(c,pos); gl_Position=uVP*vec4(pos,1.);
}`;

function flowerGeometry() {
  const P = [], K = [], I = [];
  P.push(-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0); K.push(-1, -1, -1, -1); I.push(0, 1, 2, 2, 1, 3);
  const petals = 6;
  for (let i = 0; i < petals; i++) {
    const a = i / petals * 6.283, b = .42, o = P.length / 3; const f = (r, e, y) => P.push(Math.cos(a + e) * r, y, Math.sin(a + e) * r);
    f(.12, 0, .04); f(.72, -b, .22); f(.72, b, .22); f(1.06, 0, .30); K.push(0, 0, 0, 0); I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  }
  const o = P.length / 3; P.push(0, .3, 0); K.push(1); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; P.push(Math.cos(a) * .3, .12, Math.sin(a) * .3); K.push(1); I.push(o, o + 1 + i, o + 1 + (i + 1) % 5); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); return g;
}

export function createGrass({ scene, shared, height, quality, C, mobile }) {
  const MT = mobile ? MAXT_M : MAXT, bands = mobile ? BANDS_M : BANDS, QS = mobile ? QUALITY_M : QUALITY;
  const frustum = new THREE.Frustum(), sphere = new THREE.Sphere(), vp = new THREE.Matrix4(), camR = new THREE.Vector3();
  const list = [], stats = { blades: 0, verts: 0, draws: 0, tiles: [] };
  const order = new Float32Array(MT);
  const mk = (b, i, flower) => {
    const tiles = new Float32Array(MT * 4);
    let geo;
    if (flower) geo = flowerGeometry();
    else { geo = new THREE.InstancedBufferGeometry(); const I = []; for (let s = 0; s < b.seg; s++) { const a = s * 2; I.push(a, a + 1, a + 2); if (s < b.seg - 1) I.push(a + 2, a + 1, a + 3); } geo.setIndex(I); }
    geo.instanceCount = 0;
    const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: flower ? FLOWER_V(C, MT) : VERT({ ...b, i }, C, MT), fragmentShader: flower ? 'precision highp float; centroid in vec3 vC; layout(location=0) out vec4 o; void main(){o=vec4(vC,1.);}' : FRAG(b),
      uniforms: { ...shared, uTiles: { value: tiles }, uBand: { value: new THREE.Vector4() }, uFade: { value: new THREE.Vector4() }, uCamR: { value: camR }, uVP: { value: vp } } });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = flower ? 0 : i + 1; m.matrixAutoUpdate = false; scene.add(m);
    list.push({ b, geo, mat, tiles, flower, n: 0, r0: 0, r1: 0, vpb: flower ? 33 : b.seg * 2 + 1 });
  };
  bands.forEach((b, i) => mk(b, i, false));
  mk(mobile ? { r0: 0, r1: 24, tile: 7, n: 9, fin: 0, fout: 9 } : { r0: 0, r1: 42, tile: 8, n: 12, fin: 0, fout: 16 }, 0, true);

  function setQuality(q) {
    const Q = QS[q];
    for (const L of list) {
      const b = L.b, i = list.indexOf(L); L.n = Math.round(b.n * (L.flower ? Q.f || 1 : Q.n)); const k = L.flower ? 1 : Q.r;
      L.r0 = b.r0 * k; L.r1 = b.r1 * k; const pitch = b.tile / L.n;
      // widths compensate for density so coverage stays the same
      const base = (mobile ? [1.45, 2.5, 6.8] : [1.0, 1.55, 2.7, 6.0])[i] || 1, minW = (mobile ? [0, .0009, .0012] : [0, .00052, .00066, .00082])[i] || 0;
      L.mat.uniforms.uBand.value.set(L.n, b.tile, base / (L.flower ? 1 : Q.n), minW);
      L.mat.uniforms.uFade.value.set(b.r0 * k, b.fin * k, b.r1 * k, b.fout * k);
      L.tile = b.tile; L.pitch = pitch;
    }
  }
  setQuality(quality);

  function update(camera) {
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(vp);
    const e = camera.matrixWorld.elements; camR.set(e[0], e[1], e[2]); const cx = e[12], cz = e[14];
    stats.blades = stats.verts = stats.draws = 0;
    for (let li = 0; li < list.length; li++) {
      const L = list[li], s = L.tile, r1 = L.r1, T = L.tiles; let c = 0; const diag = s * .7072;
      const i0 = Math.floor((cx - r1) / s), i1 = Math.floor((cx + r1) / s), j0 = Math.floor((cz - r1) / s), j1 = Math.floor((cz + r1) / s);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const x = i * s, z = j * s, mx = x + s / 2, mz = z + s / 2, dx = mx - cx, dz = mz - cz, d = Math.sqrt(dx * dx + dz * dz);
        if (d - diag > r1 || d + diag < L.r0 || Math.abs(mx) > 505 || Math.abs(mz) > 505) continue;
        sphere.center.set(mx, height(mx, mz) + .4, mz); sphere.radius = diag + .8 + s * .04; if (!frustum.intersectsSphere(sphere)) continue;
        if (c >= MT && d >= order[c - 1]) continue;
        let k = c < MT ? c++ : c - 1; // insertion, nearest first
        while (k > 0 && order[k - 1] > d) { order[k] = order[k - 1]; const q = k * 4; T[q] = T[q - 4]; T[q + 1] = T[q - 3]; k--; }
        order[k] = d; T[k * 4] = x; T[k * 4 + 1] = z;
      }
      const per = L.n * L.n; L.geo.instanceCount = c * per; stats.tiles[li] = c;
      stats.blades += c * per; stats.verts += c * per * L.vpb; stats.draws += c ? 1 : 0;
    }
  }
  return { update, setQuality, stats };
}
