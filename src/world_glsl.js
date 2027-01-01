// Shared GLSL for everything that lives in the field.
export const SKY_K = 2.5, SKY_V = 94 / 180;        // sky.jpg curve and the share of the sphere it keeps
export const SUN_AZ = 18;                          // degrees to the right of yaw 0
export const SKY_SUN_U = 218.63 / 360;

// expects uniforms uSunDir, uCam. Colour of the haze in a direction, and the haze itself.
export const FOG = /* glsl */`
vec3 hazeColor(vec3 d){
  vec2 a=normalize(d.xz+1e-5), s=normalize(uSunDir.xz);
  float c=dot(a,s)*.5+.5, c2=c*c, c4=c2*c2, c12=c4*c4*c4; float g=c12*c12; g*=g; g*=c12*c12;
  vec3 h=vec3(.44,.50,.62)+vec3(.30,.27,.20)*pow(1.-c,3.)+vec3(1.15,.62,.20)*c12+vec3(2.3,.95,.15)*g;
  return h;
}
vec3 applyFog(vec3 col, vec3 wp){
  vec3 d=wp-uCam; float r=length(d); d/=max(r,1e-4);
  float f=1.-exp(-r*.00125-r*r*1.1e-6);
  f*=clamp(1.-d.y*1.6,.15,1.);
  return mix(col,hazeColor(d),f);
}`;

export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform float uTime,uFlash; uniform vec3 uCam,uSunDir,uSunCol,uAmb;
uniform sampler2D uHeight,uNoise,uSimA,uSimB; uniform vec4 uWin;   // window origin xz, 1/size, size
uniform vec4 uLPos[4]; uniform vec3 uLCol[4]; uniform vec4 uShock[3];
const vec2 WIND=vec2(.86,.51);
${FOG}
vec4 terrain(vec2 p){ return textureLod(uHeight,p/1024.+.5+.5/1024.,0.); }
float cloudShade(vec2 p){ float n=textureLod(uNoise,(p-WIND*uTime*5.)/520.,0.).r; return mix(.34,1.,smoothstep(.36,.56,n)); }
float gustAt(vec2 p){ vec2 q=p-WIND*uTime*8.5; float a=textureLod(uNoise,vec2(dot(q,WIND)*1.7,dot(q,vec2(-WIND.y,WIND.x))*.75)/105.,0.).g; return smoothstep(.40,.72,a); }
vec3 patchColor(float n,float m){ // overall colour of the meadow at a place
  vec3 green=vec3(.060,.118,.022), olive=vec3(.104,.142,.032), straw=vec3(.196,.182,.062);
  vec3 c=mix(green,olive,smoothstep(.34,.56,n)); return mix(c,straw,smoothstep(.52,.90,n*.66+m*.40)*.72);
}
vec3 spellLight(vec3 wp,vec3 n){
  vec3 s=vec3(0.);
  for(int i=0;i<4;i++){ float R=uLPos[i].w; if(R<=0.) continue; vec3 d=uLPos[i].xyz-wp; float q=dot(d,d)/(R*R); if(q>=1.) continue;
    float a=1.-q; s+=uLCol[i]*(a*a/(1.+q*18.))*(.45+.55*max(dot(n,normalize(d)),0.)); }
  return s;
}
`;
