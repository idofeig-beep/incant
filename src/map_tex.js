// Surface textures, painted by the graphics card when the game starts: nothing to download. rg normal, b shade, a height.
import * as THREE from 'three';
export const LAYERS = 9;
// two steps: first the height and shade of each layer, then the slopes from its neighbours. One step did the same work five times over and took Windows seconds to prepare
const SLOPE = `precision highp float; precision highp sampler2D; in vec2 v; layout(location=0) out vec4 o; uniform sampler2D tH; uniform int uL; uniform float uRes;
void main(){ float e=1./uRes; vec2 a=texture(tH,v).rg; vec2 g=clamp(vec2(texture(tH,v+vec2(e,0.)).r-texture(tH,v-vec2(e,0.)).r,texture(tH,v+vec2(0.,e)).r-texture(tH,v-vec2(0.,e)).r)*uRes*.030,-1.6,1.6); vec3 N=normalize(vec3(-g,1.)); o=vec4(N.xy*.5+.5,clamp(a.y,0.,1.),clamp(a.x*(uL==8?1.:.8),0.,1.)); }`;
const FS = /* glsl */`precision highp float; precision highp sampler2D; in vec2 v; layout(location=0) out vec4 o; uniform sampler2D uNoise; uniform int uL; uniform float uRes;
float n(vec2 p,int c){ return textureLod(uNoise,p,0.)[c]; }
vec2 h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.xx+p.yx)*p.xy); }
// distance to the nearest and second nearest of scattered points, tiling every k cells
vec3 cells(vec2 u,float k,float j){ u*=k; vec2 c=floor(u),f=u-c; float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), q=mod(c+g,k), r=g+.5+(h2(q+k*3.1)-.5)*j-f; float d=dot(r,r); if(d<a){b=a;a=d;id=h2(q+7.7).x;} else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b),id); }
vec2 H(vec2 u){ float h=0.,s=.5; // height, shade
  if(uL==0){ // stone: broad chisel marks, chips and grain
    vec2 w=u+(vec2(n(u*1.,0),n(u*1.+.37,1))-.5)*.12; vec3 c=cells(w,5.,.9), d=cells(w+.3,13.,1.); float e=c.y-c.x, big=n(u,0), g=n(u*3.,3);
    h=.55*big+.22*c.z*smoothstep(.0,.25,e)+.25*n(u*2.,1)+.10*g-.10*smoothstep(.22,.0,d.x)*step(.55,d.z); s=.34+.34*big+.20*(c.z-.5)+.34*(g-.5)-.14*smoothstep(.20,.0,d.x)*step(.55,d.z); }
  else if(uL==1){ // wood, grain along u
    float warp=(n(u*vec2(1.,1.),0)-.5)*.16; vec3 k=cells(u*vec2(1.,1.)+.13,3.,.9); float knot=smoothstep(.20,.02,k.x)*step(.62,k.z); warp+=knot*.05; float r=u.y+warp; float a=n(vec2(u.x*1.,r*9.),1), b=n(vec2(u.x*2.,r*26.),3), crack=smoothstep(.10,.0,abs(n(vec2(u.x*1.+.4,r*7.),2)-.5))*smoothstep(.45,.62,n(u*2.+.2,0));
    h=.60*a+.30*b-.45*crack-.1*knot; s=.20+.42*a+.34*b-.34*crack-.16*knot; }
  else if(uL==2){ // straw: layers of fibres along u
    h=0.; s=0.; for(int i=0;i<4;i++){ float f=float(i); vec2 q=u*vec2(1.,1.)+vec2(f*.23,f*.41); float sl=(n(q,0)-.5)*.10; float y=(q.y+sl+ (i%2==0?q.x:-q.x)*0.)*(34.+0.*f); float id=floor(y), e=abs(fract(y)-.5)*2.; vec2 r=h2(vec2(mod(id,34.),f+3.)); float seg=n(vec2(q.x+r.x,r.y),3); float z=(1.-e*e)*.5+seg*.6+f*.10; if(z>h){ h=z; s=.25+.5*r.y+.25*(1.-e*e)+.25*(seg-.5); } } h*=.75; }
  else if(uL==3){ // plaster: trowel sweeps, hair cracks, pocks
    float a=n(u*vec2(2.,1.)+.1,0), b=n(u*vec2(4.,3.),1), c=n(u,2); vec3 k=cells(u+(vec2(n(u*2.,0),n(u*2.+.5,0))-.5)*.10,4.,1.); float cr=smoothstep(.045,.0,k.y-k.x)*smoothstep(.5,.66,c); h=.45*a+.3*b-.55*cr; s=.36+.34*a+.20*b+.2*(c-.5)-.40*cr; }
  else if(uL==4){ // bark and moss: knobbly
    vec3 k=cells(u*vec2(1.,1.)+(vec2(n(u*2.,0),n(u*2.+.3,1))-.5)*.14,7.,1.); float r=abs(n(u*vec2(1.,5.),1)-.5)*2.; h=.5*(1.-k.x)+.5*r+.2*n(u*4.,3); s=.24+.34*r+.30*(1.-k.x)+.2*(n(u*6.,3)-.5); }
  else if(uL==5){ // hammered metal
    vec3 k=cells(u,9.,.8); h=.5*smoothstep(.0,.55,k.x)+.2*n(u*2.,0); s=.42+.20*n(u,1)+.16*(k.z-.5)+.14*(n(u*7.,3)-.5); }
  else if(uL==6){ // woven cloth
    vec2 q=u*48.; float a=sin(q.x*6.28318)*.5+.5, b=sin(q.y*6.28318)*.5+.5, ck=mod(floor(q.x)+floor(q.y),2.); h=mix(a,b,ck)*.30+.45*n(u,0); s=.40+.14*mix(a,b,ck)+.22*(n(u*2.,1)-.5)+.2*n(u,0); }
  else if(uL==8){ // cracks: edges between jagged cells, wide near some corners, hair thin elsewhere; a: a finer net for the second stage
    vec2 w=u+(vec2(n(u*4.,3),n(u*4.+.37,3))-.5)*.05; vec3 k=cells(w,4.,1.), f=cells(w+.3,9.,1.); float d=k.y-k.x, e=f.y-f.x; h=clamp(1.-e*3.2+(n(u*2.,1)-.5)*.34,0.,1.); s=clamp(1.-d*2.6+(n(u*2.,0)-.5)*.34,0.,1.); }
  else { // split slate and shingles: flakes that run along u
    float a=n(u*vec2(1.,2.),0), t=fract(a*5.+n(u*vec2(2.,5.),1)*.6); h=.5*smoothstep(0.,.9,t)*.5+.3*n(u*vec2(2.,8.),3)+.3*a; s=.30+.20*t+.30*n(u*vec2(1.,7.),1)+.22*(n(u*5.,3)-.5); }
  return vec2(h,s); }
void main(){ o=vec4(H(v),0.,1.); }`;
export async function createTextures(renderer, noise, mobile) {
  const S = mobile ? 256 : 512, rt = new THREE.WebGLArrayRenderTarget(S, S, LAYERS, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); const t = rt.texture; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = mobile ? 2 : 8; t.colorSpace = THREE.NoColorSpace;
  const fine = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'), rh = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false, generateMipmaps: false, type: fine ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const V = `precision highp float; in vec3 position; out vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`, U = { uNoise: { value: noise }, uL: { value: 0 }, uRes: { value: S }, tH: { value: rh.texture } };
  const make = fs => { const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: U, vertexShader: V, fragmentShader: fs })), q = new THREE.Scene(); m.frustumCulled = false; q.add(m); return { m, q }; }, A = make(FS), B = make(SLOPE), cam = new THREE.Camera();
  { const o = renderer.getRenderTarget(); renderer.setRenderTarget(rh); const a = renderer.compileAsync(A.q, cam); renderer.setRenderTarget(rt, 0); const b = renderer.compileAsync(B.q, cam); renderer.setRenderTarget(o); await Promise.all([a, b]); }
  const o = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false; for (let i = 0; i < LAYERS; i++) { U.uL.value = i; renderer.setRenderTarget(rh); renderer.render(A.q, cam); renderer.setRenderTarget(rt, i); renderer.render(B.q, cam); } renderer.setRenderTarget(o); renderer.autoClear = ac; A.m.material.dispose(); B.m.material.dispose(); rh.dispose(); g.dispose(); return t;
}
