// One draw call for every spark, flame, puff of smoke and clod of earth. The CPU only writes a particle once, when it is born.
import * as THREE from 'three';
export const P = { FLAME: 0, SMOKE: 1, EMBER: 2, DIRT: 3, MOTE: 4, GLOW: 5, SPARK: 6, RING: 7, LEAF: 8, SHARD: 9 };
let noiseTex;
export function getNoise() {
  if (noiseTex) return noiseTex;
  const N = 256, d = new Uint8Array(N * N * 4);
  for (let ch = 0; ch < 4; ch++) {
    const out = new Float32Array(N * N); let amp = 1;
    for (let o = 0, f = 4 << (ch >> 1); o < 5; o++, f *= 2, amp *= .55) {
      const g = new Float32Array(f * f).map(() => Math.random());
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * f, v = y / N * f, i = u | 0, j = v | 0, a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = (i + 1) % f, j1 = (j + 1) % f; out[y * N + x] += amp * ((g[j * f + i] * (1 - s) + g[j * f + i1] * s) * (1 - t) + (g[j1 * f + i] * (1 - s) + g[j1 * f + i1] * s) * t); }
    }
    let lo = 1e9, hi = -1e9; for (const x of out) { lo = Math.min(lo, x); hi = Math.max(hi, x); } for (let i = 0; i < N * N; i++) d[i * 4 + ch] = (out[i] - lo) / (hi - lo) * 255;
  }
  noiseTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true; return noiseTex;
}
export const FIRE_GLSL = `vec3 fireCol(float h){ h=clamp(h,0.,1.); return vec3(3.4,.62,.07)*smoothstep(0.,.45,h)+vec3(5.5,2.5,.35)*smoothstep(.35,.8,h)+vec3(7.,5.6,3.)*smoothstep(.75,1.,h); }`;
export function createParticles(cap, sunDir, sunColor, attached = false) {
  const S = 16, data = new Float32Array(cap * S), ib = new THREE.InstancedInterleavedBuffer(data, S, 1); ib.setUsage(THREE.DynamicDrawUsage);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('a', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('b', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.setAttribute('c', new THREE.InterleavedBufferAttribute(ib, 4, 8)); g.setAttribute('e', new THREE.InterleavedBufferAttribute(ib, 4, 12)); g.instanceCount = 0;
  const u = { uT: { value: 0 }, uN: { value: getNoise() }, uSun: { value: sunColor }, uSunV: { value: sunDir }, uWind: { value: attached ? new THREE.Vector3() : new THREE.Vector3(1.1, 0, .5) }, uO: { value: new THREE.Vector3() }, uB: { value: attached ? 0 : .35 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 a,b,c,e; uniform float uT,uB; uniform vec3 uWind,uO; varying vec2 q; varying float vL,vS,vK; varying vec3 vCol; flat varying int vT; uniform vec3 uSunV; varying vec2 vSunD;
      void main(){ float age=uT-a.w, L=age/b.w; vT=int(c.x+.5); q=position.xy; vL=L; vS=e.w; vCol=e.xyz; vK=1.;
        if(age<0.||L>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        float drag=c.z, k=(1.-exp(-drag*age))/max(drag,.001); vec3 v0=b.xyz, p, v;
        if(vT==4){ float s=L*L*(3.-2.*L); s=mix(s,L*L*L,.5); p=a.xyz+v0*s; float w=e.w*40.+L*5.; vec3 r=vec3(cos(w),sin(w*1.3),sin(w))*length(v0)*.16*sin(L*3.14159); p+=r; v=v0*max(L,.1)*3.; }
        else { p=a.xyz+v0*k; v=v0*exp(-drag*age); p.y-=.5*c.w*age*age; v.y-=c.w*age; if(vT<=2) { float w=(vT==1?1.:.35)*(age-k*.5); p+=uWind*w*w/(w+.6); } if(vT==8){ float f=smoothstep(0.,.8,age); p+=vec3(sin(age*5.+vS*40.),sin(age*9.+vS*20.)*.4,cos(age*4.3+vS*70.))*.16*f; p+=uWind*.5*age*f; } if(vT==2) p+=vec3(sin(age*7.+vS*50.),cos(age*6.+vS*31.),sin(age*8.+vS*17.))*.12*age; }
        p+=uO; float s=c.y; if(vT==0) s*=.45+1.5*sqrt(L); else if(vT==1) s*=.5+2.2*sqrt(L); else if(vT==5) s*=.6+.6*L; else if(vT==7) s*=pow(L,.45);
        vec4 mv; vSunD=vec2(0.,1.);
        if(vT==7){ mv=viewMatrix*vec4(p+vec3(position.x*s,0.,position.y*s),1.); }
        else if(vT>=8){ float w=age*(7.+vS*9.)+vS*60.; vec3 d=normalize(vec3(sin(w),cos(w*.7),cos(w*.83+2.))), e=normalize(cross(d,vec3(.3,1.,.2))); mv=viewMatrix*vec4(p+d*position.y*s+e*position.x*s*(vT==9?.42:.13),1.); }
        else { mv=viewMatrix*vec4(p,1.); vec2 o=position.xy*s;
          if(vT==2||vT==6||vT==4){ vec3 vv=(viewMatrix*vec4(v,0.)).xyz; float sp=length(vv.xy); vec2 d=sp>.01?vv.xy/sp:vec2(0.,1.); float st=vT==6?1.+sp*.45:1.+sp*.12; float px=max(1.,-mv.z*.0011/s); vK=1./(px*px)*(px>1.?px:1.); o=(d*position.y*st+vec2(d.y,-d.x)*position.x)*s*px; }
          else { float r=vS*6.283+(vS-.5)*L*2.5; mat2 ro=mat2(cos(r),sin(r),-sin(r),cos(r)); o=ro*o; vSunD=(normalize((viewMatrix*vec4(uSunV,0.)).xy+vec2(0.,.4)))*ro; }
          mv.xy+=o; mv.z+=vT<=1?s*uB:0.; }
        if(uB>0.&&vT<=5) vK*=smoothstep(.5,2.6,-mv.z);   // nothing burns right on your eyes
        gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `precision highp float; uniform sampler2D uN; uniform vec3 uSun; varying vec2 q,vSunD; varying float vL,vS,vK; varying vec3 vCol; flat varying int vT; ${FIRE_GLSL}
      void main(){ float r=length(q); if(vK<.01) discard; if(vT!=3&&vT<8&&r>1.) discard; vec4 o=vec4(0.);
        if(vT==0){ vec4 n=texture2D(uN,q*.27+vec2(vS*7.3,vS*3.1-vL*.35)); vec4 n2=texture2D(uN,q*.5-vec2(vS*2.,vL*.5)); float d=(1.-r)*1.5+(n.r*.9+n2.g*.5-.75)-vL*1.25; float h=smoothstep(0.,.9,d); float al=smoothstep(0.,.25,d); o=vec4(fireCol(h*(1.05-vL*.75))*vCol*al*(1.-vL*.6),al*.55*(.4+vL))*min(vK,1.); }
        else if(vT==1){ vec4 n=texture2D(uN,q*.24+vec2(vS*5.,vS*9.-vL*.12)); vec4 n2=texture2D(uN,q*.55+vec2(vS*3.,-vL*.2)); float f=n.r*.75+n2.g*.5; float d=(1.-r)*1.35+f*1.5-1.35-vL*.5; float al=smoothstep(0.,.75,d)*(1.-vL)*(1.-vL*.4)*smoothstep(0.,.1,vL); float e=texture2D(uN,q*.24+vec2(vS*5.,vS*9.-vL*.12)+vSunD*.035).r; float lit=clamp(.5+(n.r-e)*2.6+dot(q,vSunD)*.28,0.,1.); vec3 c=vCol*(vec3(.30,.34,.42)+lit*normalize(uSun+.001)*1.15); o=vec4(c*al,al)*.5*min(vK,1.); }
        else if(vT==2){ float g=exp(-r*r*5.)*(1.-smoothstep(.55,1.,vL)); g*=.65+.35*sin(vL*60.+vS*90.); o=vec4(vCol*g*vK,0.); }
        else if(vT==6||vT==4){ float g=exp(-r*r*5.)*(vT==4?sin(min(vL*1.02,1.)*3.1416):1.-vL*vL); o=vec4(vCol*g*vK,0.); }
        else if(vT==3){ float n=texture2D(uN,q*.15+vS*3.).r; if(r>.55+n*.45) discard; o=vec4(vCol*(.5+.7*n+q.y*.2),1.)*(1.-smoothstep(.8,1.,vL)); }
        else if(vT==8){ if(abs(q.x)>1.-q.y*q.y) discard; o=vec4(vCol*(.55+.5*uSun*.25)*(1.1-.3*q.x),1.)*(1.-smoothstep(.85,1.,vL)); }
        else if(vT==9){ float w=abs(q.x)+abs(q.y)*.8; if(w>.8) discard; float e=step(.0,q.x+q.y*.25); o=vec4(vCol*(.35+.65*e+smoothstep(.55,.8,w)*.9),1.)*(1.-smoothstep(.85,1.,vL)); }
        else if(vT==5){ float g=pow(1.-r,2.4)*(1.-vL)*(1.-vL)*min(vK,1.); o=vec4(vCol*g,0.); }
        else { float w=smoothstep(.55,.93,r)*(1.-smoothstep(.93,1.,r)); o=vec4(vCol*w*(1.-vL)*(1.-vL),w*(1.-vL)*.25); }
        gl_FragColor=o; }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; let head = 0, lo = cap, hi = 0, last = 0, T = 0;
  return { mesh, origin: u.uO.value,
    // type, position, velocity, life, size, drag, gravity (negative floats up), colour
    add(type, x, y, z, vx, vy, vz, life, size, drag, grav, r = 1, gg = 1, bl = 1, delay = 0) {
      const o = head * S; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = T + delay; data[o + 4] = vx; data[o + 5] = vy; data[o + 6] = vz; data[o + 7] = life; data[o + 8] = type; data[o + 9] = size; data[o + 10] = drag; data[o + 11] = grav; data[o + 12] = r; data[o + 13] = gg; data[o + 14] = bl; data[o + 15] = Math.random();
      lo = Math.min(lo, head); hi = Math.max(hi, head + 1); g.instanceCount = Math.max(g.instanceCount, hi); head = (head + 1) % cap; last = Math.max(last, T + delay + life);
    },
    update(t) { T = t; u.uT.value = t; if (hi > lo) { ib.clearUpdateRanges(); ib.addUpdateRange(lo * S, (hi - lo) * S); ib.needsUpdate = true; lo = cap; hi = 0; } mesh.visible = t < last; if (!mesh.visible) { g.instanceCount = 0; head = 0; } } };
}
