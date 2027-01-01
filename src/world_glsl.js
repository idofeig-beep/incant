// Shared GLSL for everything that lives in the field.
export const SKY_K = 2.5, SKY_V = 94 / 180;        // sky.jpg curve and the share of the sphere it keeps
export const SUN_AZ = 18;                          // degrees to the right of yaw 0
export const SKY_SUN_U = 218.63 / 360;

// expects uniforms uSunDir, uCam, uHaze. Colour of the haze in a direction, and the haze itself.
// uHaze: all round, away from the sun, wide glow, tight glow (w of the first = density)
export const FOG = /* glsl */`
uniform vec4 uHaze[4];
vec3 hazeColor(vec3 d){
  vec2 a=normalize(d.xz+1e-5), s=normalize(uSunDir.xz);
  float c=clamp(dot(a,s)*.5+.5,0.,1.), c2=c*c, c4=c2*c2, c12=c4*c4*c4; float g=c12*c12; g*=g; g*=c12*c12;
  return uHaze[0].rgb+uHaze[1].rgb*pow(1.-c,3.)+uHaze[2].rgb*c12+uHaze[3].rgb*g;
}
vec3 applyFog(vec3 col, vec3 wp){
  vec3 d=wp-uCam; float r=length(d); d/=max(r,1e-4);
  float f=1.-exp((-r*.00125-r*r*1.1e-6)*uHaze[0].w);
  f*=clamp(1.-d.y*1.6,.15,1.);
  return mix(col,hazeColor(d),f);
}`;

// hres: texels across the height map. lite: phone profile.
export const common = ({ hres, lite }) => /* glsl */`
${lite ? '#define LITE\n' : ''}precision highp float; precision highp int; precision highp sampler2D;
uniform float uTime,uFlash,uNight; uniform vec3 uCam,uSunDir,uSunCol,uAmb;
uniform sampler2D uHeight,uNoise,uSimA,uSimB; uniform vec4 uWin;   // window origin xz, 1/size, size
uniform vec4 uLPos[4]; uniform vec3 uLCol[4]; uniform vec4 uShock[3];
uniform highp sampler2DShadow uShadow; uniform mat4 uShM; uniform vec4 uShP;   // the map's own shadows: on, texel, reach of the blur, -
uniform sampler2D uGround; uniform sampler2D uLampT; uniform highp sampler2D uLampD; uniform vec4 uLampK;  // light and flow on the ground, lamps by cell, lamps, how much they matter
const vec2 WIND=vec2(.86,.51);
${FOG}
vec4 terrain(vec2 p){ return textureLod(uHeight,p/1024.+.5+.5/${hres}.,0.); }
float cloudShade(vec2 p){ float n=textureLod(uNoise,(p-WIND*uTime*5.)/520.,0.).r; return mix(.34,1.,smoothstep(.36,.56,n)); }
// sun on a point of the map. hard: one look, for blades and leaves. soft: four, each already smoothed by the card
vec3 shadowAt(vec3 wp){ return (uShM*vec4(wp,1.)).xyz; }
float sunHard(vec3 wp){ vec3 q=shadowAt(wp); vec2 e=min(q.xy,1.-q.xy); float s=texture(uShadow,vec3(clamp(q.xy,0.,1.),min(q.z,1.))), k=uShP.x*step(.001,min(e.x,e.y))*step(q.z,.9999); return mix(1.,s,clamp(k,0.,1.)); }
float sunSoft(vec3 wp){ vec3 q=shadowAt(wp); vec2 e=min(q.xy,1.-q.xy); vec2 t=uShP.yz; float k=clamp(uShP.x*step(.001,min(e.x,e.y))*step(q.z,.9999),0.,1.); q=vec3(clamp(q.xy,0.,1.),min(q.z,1.));
#ifdef LITE
  return mix(1.,texture(uShadow,q),k);
#else
  float s=texture(uShadow,q+vec3(-.9*t.x,.4*t.y,0.))+texture(uShadow,q+vec3(.4*t.x,.9*t.y,0.))+texture(uShadow,q+vec3(.9*t.x,-.4*t.y,0.))+texture(uShadow,q+vec3(-.4*t.x,-.9*t.y,0.)); return mix(1.,s*.25,k);
#endif
}
vec4 groundAt(vec2 p){ vec2 u=p/344.+.5, e=min(u,1.-u); return mix(vec4(1.,.5,.5,0.),textureLod(uGround,clamp(u,0.,1.),0.),step(.002,min(e.x,e.y))); }
// torches, hearths and lanterns: every 4 m cell knows its nearest four. No loops and no early exits: Windows drivers take seconds to compile those
vec3 lampOne(float id,vec3 wp,vec3 n,float wrap){ int k=max(int(id+.5)-1,0); vec4 a=texelFetch(uLampD,ivec2(k,0),0), b=texelFetch(uLampD,ivec2(k,1),0); float on=mix(uLampK.z,uLampK.y,step(.5,b.w))*step(.5,id); vec3 d=a.xyz-wp; float r2=dot(d,d), w=clamp(1.-r2/max(a.w*a.w,1e-3),0.,1.), f=float(k);
  return b.rgb*(on*w*w/(1.+r2*.42)*clamp((dot(n,d)*inversesqrt(r2+1e-4)+wrap)/(1.+wrap),0.,1.)*(.88+.12*sin(uTime*(9.+mod(f,5.))+f*4.)*sin(uTime*5.3+f))); }
vec3 lampLight(vec3 wp,vec3 n,float wrap){ vec3 s=vec3(0.); vec4 ids=texelFetch(uLampT,clamp(ivec2(floor(wp.xz/4.))+43,ivec2(0),ivec2(85)),0)*255.*step(1e-4,uLampK.x); if(ids.x>.5){ s=lampOne(ids.x,wp,n,wrap)+lampOne(ids.y,wp,n,wrap); if(ids.z>.5) s+=lampOne(ids.z,wp,n,wrap)+lampOne(ids.w,wp,n,wrap); } return s; }
float gustAt(vec2 p){ vec2 q=p-WIND*uTime*8.5; float a=textureLod(uNoise,vec2(dot(q,WIND)*1.7,dot(q,vec2(-WIND.y,WIND.x))*.75)/105.,0.).g; return smoothstep(.40,.72,a); }
vec3 patchColor(float n,float m){ // overall colour of the meadow at a place
  vec3 green=vec3(.060,.118,.022), olive=vec3(.104,.142,.032), straw=vec3(.196,.182,.062);
  vec3 c=mix(green,olive,smoothstep(.34,.56,n)); c=mix(c,straw,smoothstep(.52,.90,n*.66+m*.40)*.72); return mix(c,dot(c,vec3(.3,.6,.1))*vec3(.74,1.02,1.26),uNight*.72); // moonlight takes the colour out
}
// the field seen from afar: one smooth colour shared by the ground and by far blades, so the two melt together
vec3 canopy(vec4 n1,vec4 n2,float n3,float vf,float tex,float gust){ return mix(patchColor(n1.r,n2.r),patchColor(n3*.9,.45)*vec3(.92,1.02,1.),vf*.75)*1.16*(.74+.52*tex)*(1.+gust*.34); }
vec3 canopyLit(vec3 alb,vec3 N,vec3 V,float sh){ float nl=max(dot(N,uSunDir)*.62+.38,0.), back=pow(max(dot(V,uSunDir),0.),5.);
  return alb*(uAmb*(.55+.45*N.y)*.86+uSunCol*sh*nl*.62)+alb*vec3(1.15,1.12,.55)*uSunCol*sh*(back+.10)+alb*uFlash*vec3(3.2,3.9,5.6); }
vec3 spellOne(vec4 L,vec3 C,vec3 wp,vec3 n){ vec3 d=L.xyz-wp; float r2=dot(d,d), q=r2/max(L.w*L.w,1e-4), a=clamp(1.-q,0.,1.)*step(1e-4,L.w); return C*(a*a/(1.+q*18.)*(.45+.55*max(dot(n,d)*inversesqrt(r2+1e-6),0.))); }
vec3 spellLight(vec3 wp,vec3 n){ return spellOne(uLPos[0],uLCol[0],wp,n)+spellOne(uLPos[1],uLCol[1],wp,n)+spellOne(uLPos[2],uLCol[2],wp,n)+spellOne(uLPos[3],uLCol[3],wp,n); }
`;
