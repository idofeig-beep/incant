// The lake and the river: colour by depth, the sky and the banks mirrored in moving ripples, foam where it touches land, rings, lightning and ice.
export function createWater({ THREE, scene, world, U, C, WL, baked, mobile }) {
  const V4 = n => Array.from({ length: n }, () => new THREE.Vector4(0, 0, -99, 0)), rings = V4(8), ice = V4(8), bolt = new THREE.Vector4(0, 0, -99, 1); let rn = 0, time = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(baked.a.wP, 3)); g.setIndex(new THREE.BufferAttribute(baked.a.wI, 1)); g.computeBoundingSphere();
  const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, ...world.skyU, uRing: { value: rings }, uIce: { value: ice }, uBolt: { value: bolt } },
    vertexShader: `${C} uniform mat4 viewMatrix,projectionMatrix; in vec3 position; out vec3 vP; void main(){ vP=position; vP.y+=sin(uTime*1.1+vP.x*.21+vP.z*.13)*.012-.006; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${C} uniform sampler2D uSky,uSky2; uniform vec4 uSkyA,uSkyB,uRing[8],uIce[8],uBolt; in vec3 vP; layout(location=0) out vec4 o;
vec3 dec(vec3 c){ c=clamp(c,0.,1.); c*=c*pow(c+1e-5,vec3(.2)); return 2.5*c/(1.0005-c); }
vec3 skyAt(vec3 d){ float az=atan(d.x,-d.z), e=asin(clamp(d.y,0.,1.)); vec2 u=vec2(${(218.63 / 360).toFixed(6)}+(az-uSkyA.x)/6.2831853,(.5-max(e,.006)/3.14159265)/${(94 / 180).toFixed(6)}); vec3 c=dec(textureLod(uSky,u,0.).rgb)*uSkyA.y;
#ifndef LITE
  if(uSkyA.w>0.) c=mix(c,dec(textureLod(uSky2,vec2(u.x+(uSkyA.x-uSkyB.x)/6.2831853,u.y),0.).rgb)*uSkyB.y,uSkyA.w);
#endif
  return mix(hazeColor(d),c,smoothstep(.0,.085,d.y)*.92)*.84; }
void main(){ vec2 p=vP.xz; vec3 V=vP-uCam; float d=length(V); V/=max(d,1e-4); vec4 gr=groundAt(p); vec2 fl=(gr.yz-.502)*2.; float dep=max(${WL.toFixed(2)}-terrain(p).x,0.);
  if(uCam.y<vP.y-.02){ vec3 c=mix(vec3(.03,.07,.065)*uAmb*2.,skyAt(normalize(vec3(V.x,abs(V.y)+.3,V.z))),.35); o=vec4(applyFog(c,vP)*.8,.8); return; }
  // two layers of ripples carried by the current, each fading before it stretches
  float t=uTime*.45, a=fract(t), b=fract(t+.5), k=abs(a*2.-1.); vec2 f=fl*2.0; vec2 q=p+vec2(.13,.07)*uTime; vec2 n1=mix(texture(uNoise,(q-f*a)/3.3).rg,texture(uNoise,(q-f*b)/3.3+.37).rg,k)-.5, n2=mix(texture(uNoise,(p-vec2(-.09,.16)*uTime-f*a)/1.15).ga,texture(uNoise,(p-vec2(-.09,.16)*uTime-f*b)/1.15+.61).ga,k)-.5; float calm=texture(uNoise,p/41.+uTime*.004).b; float far=smoothstep(8.,90.,d), g=gustAt(p); vec2 w=(n1*.30+n2*.13*(1.-far))*mix(.16,.90,smoothstep(.35,.65,calm)*.6+g*.4+length(fl)*.4)*(1.-far*.55);
  for(int i=0;i<8;i++){ vec4 r=uRing[i]; float T=uTime-r.z; if(T<0.||T>3.5) continue; vec2 e=p-r.xy; float l=length(e), R=T*1.7, z=l-R; if(abs(z)>1.4) continue; w+=e/max(l,.05)*sin(z*9.)*exp(-z*z*5.)*r.w*exp(-T*1.3)*.9; }
  vec3 N=normalize(vec3(-w.x,1.,-w.y)); float sh=cloudShade(p), sn=sunHard(vP+vec3(0.,.1,0.)); vec3 R=reflect(V,N); R.y=abs(R.y)+.01; R=normalize(R); float F=.025+.975*pow(clamp(1.-max(dot(-V,N),0.),0.,1.),5.);
  vec3 refl=skyAt(R);
#ifndef LITE
  { // the banks stand in the water too
    vec3 Rb=reflect(V,normalize(vec3(-w.x*.35,1.,-w.y*.35))); Rb.y=abs(Rb.y)+.01; vec3 s=vP; float st=.7; float hit=0.; for(int i=0;i<9;i++){ s+=Rb*st; st*=1.55; float h=terrain(s.xz).x+.45-s.y; if(h>0.&&h<9.){ hit=smoothstep(0.,.5,h); break; } } if(hit>0.){ vec3 gc=patchColor(texture(uNoise,s.xz/74.).r,texture(uNoise,s.xz/19.).r)*.9; refl=mix(refl,applyFog(gc*(uAmb*.8+uSunCol*sh*.38),s),.9*hit); } }
#endif
  vec3 deep=mix(vec3(.018,.062,.055),vec3(.010,.032,.042),smoothstep(.3,1.15,dep)); vec3 body=deep*(uAmb*1.1+uSunCol*sh*sn*(.16+.34*pow(clamp(dot(V,uSunDir),0.,1.),3.)))+deep*(spellLight(vP,N)*3.+lampLight(vP,N,.6)*2.+uFlash*vec3(3.,3.6,5.)); float al=1.-exp(-dep*2.6); al=clamp(al,.0,.93);
  vec3 c=body*al*(1.-F)+refl*F; float A=al*(1.-F)+F;
  // the sun breaks into sparks
  float sp=pow(clamp(dot(R,uSunDir),0.,1.),220.)*.9+pow(clamp(dot(R,uSunDir),0.,1.),1800.)*5.; c+=min(uSunCol*sh*sn*sp*1.3,vec3(14.)); for(int i=0;i<4;i++){ float r=uLPos[i].w; if(r<=0.) continue; vec3 L=uLPos[i].xyz-vP; float l=length(L); c+=uLCol[i]*pow(clamp(dot(R,L/max(l,.01)),0.,1.),60.)*.8/(1.+l*l*.02); }
  // foam at the edge, torn by noise, breathing in and out
  float fn=texture(uNoise,(p-f*a*.5)/.9+vec2(uTime*.03,0.)).g, fm=texture(uNoise,p/2.7).a; float e=dep+(.5-fm)*.10+sin(uTime*.8+fm*9.)*.015; float foam=smoothstep(.085,.02,e)*smoothstep(.40,.60,fn)*.8+smoothstep(.012,.0,abs(e-.13-.02*sin(uTime*.6+fm*7.)))*smoothstep(.5,.66,fn)*.5; foam+=smoothstep(.70,.84,fn+length(fl)*.08)*smoothstep(.5,.9,length(fl))*.10; foam*=smoothstep(.0,.015,dep); vec3 fc=vec3(.78,.80,.74)*(uAmb*.9+uSunCol*sh*sn*.42); c=mix(c,fc,foam); A=mix(A,1.,foam*.85);
  A*=smoothstep(.0,.03,dep); c*=smoothstep(.0,.03,dep);
  // lightning runs over the surface
  { float T=uTime-uBolt.z; if(T>=0.&&T<1.2){ float l=length(p-uBolt.xy), R=uBolt.w*(1.-exp(-T*9.)); vec2 j=p+vec2(floor(uTime*24.)*.37); float v=abs(texture(uNoise,j/3.1).r-.5)+.5*abs(texture(uNoise,j/1.2).b-.5); float z=smoothstep(.055,.0,v)*smoothstep(R,R*.3,l)*exp(-T*3.); c+=vec3(3.,5.,11.)*z+vec3(.25,.4,.9)*smoothstep(R,0.,l)*exp(-T*5.); A=max(A,min(1.,z)); } }
  // ice
  float ic=0.; for(int i=0;i<8;i++){ vec4 q=uIce[i]; float T=uTime-q.z; if(T<0.||T>20.) continue; float R=q.w*(1.-exp(-T*3.5)), l=length(p-q.xy)+(fm-.5)*1.1+(fn-.5)*.3; float melt=smoothstep(17.,20.,T); ic=max(ic,smoothstep(R,R-.22,l)*smoothstep(melt-.25,melt,fm*.6+fn*.4+.0001+.3*(1.-melt))); }
  if(ic>0.){ float cr=min(abs(texture(uNoise,p/2.6+.2).r-.5),abs(texture(uNoise,p/1.3+.7).b-.5)*1.4), ln=smoothstep(.016,.0,cr), pu=texture(uNoise,p/.7).a; vec3 In=normalize(vec3((fm-.5)*.14,1.,(pu-.5)*.14)); vec3 ia=mix(vec3(.28,.46,.55),vec3(.72,.82,.88),clamp(ln*.9+smoothstep(.45,.75,pu)*.5+.15,0.,1.)); vec3 icol=ia*(uAmb*.85+uSunCol*sh*sn*max(dot(In,uSunDir),0.)*.9)+ia*(spellLight(vP,In)*2.+lampLight(vP,In,.4)+uFlash*vec3(3.,3.6,5.))+skyAt(normalize(reflect(V,In)*vec3(1.,1.,1.)+vec3(0.,.02,0.)))*(.05+.6*F)+min(uSunCol*sh*sn*pow(clamp(dot(reflect(V,In),uSunDir),0.,1.),120.)*1.5,vec3(8.)); c=mix(c,icol,ic); A=mix(A,1.,ic*.96); }
  c=mix(c,hazeColor(V)*A,clamp(1.-exp(-d*.00125*uHaze[0].w),0.,1.)); o=vec4(max(c,vec3(0.)),clamp(A,0.,1.)); }` });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 22; mesh.matrixAutoUpdate = false; scene.add(mesh);
  return { mesh, ring(x, z, s) { rings[rn++ & 7].set(x, z, time, Math.min(1.2, .25 + s)); }, ice(q) { let o = ice[0]; for (const i of ice) if (i.z < o.z) o = i; o.set(q.x, q.z, time, q.r); }, spell(k, x, y, z, r) { if (k === 'lightning' && y < WL + 3) bolt.set(x, z, time, Math.max(5, r * 1.6)); }, reset() { for (const q of ice) q.z = -99; }, update(dt, t) { time = t; } };
}
