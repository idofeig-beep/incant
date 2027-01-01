// What being hit looks like from the inside: a flash of flame or electricity around the edges of the screen, gone in about half a second.
import * as THREE from 'three';
import { getNoise, FIRE_GLSL } from './particles.js';
export function createHitFx() {
  const u = { uN: { value: getNoise() }, uT: { value: 0 }, uF: { value: 0 }, uB: { value: 0 }, uD: { value: new THREE.Vector2() }, uA: { value: 1.7 }, uDown: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D uN; uniform float uT,uF,uB,uA,uDown; uniform vec2 uD; varying vec2 v; ${FIRE_GLSL}
      void main(){ vec2 p=v*vec2(uA,1.); float e=max(abs(v.x),abs(v.y)); float r=length(v*vec2(.86,1.)); vec4 o=vec4(0.); float side=.55+.45*dot(normalize(v+1e-4),uD);
        if(uF>0.){ float n=texture2D(uN,p*.22+vec2(uT*.1,-uT*.9)).r*.65+texture2D(uN,p*.55+vec2(-uT*.2,-uT*1.5)).g*.4; float d=(r-1.28+uF*.62*side)+(n-.5)*.75; float h=smoothstep(0.,.55,d); float a=smoothstep(0.,.16,d)*uF; o+=vec4(fireCol(h*.9)*a*.5,a*.6); float soot=smoothstep(.55,1.4,r)*uF*.55; o.a=max(o.a,soot); }
        if(uB>0.){ float a=0.; for(int i=0;i<3;i++){ float f=float(i); float n=texture2D(uN,p*(.16+.09*f)+vec2(floor(uT*22.)*.137+f*.3,floor(uT*22.)*.071)).b; a+=pow(max(0.,1.-abs(n-.5)*(26.-5.*f)),3.); } float w=smoothstep(.42,1.15,r)*uB*side; o+=vec4(vec3(.62,.78,1.5)*a*w*5.+vec3(.25,.34,.7)*w*.55,w*.25); }
        if(uDown>0.) o=vec4(o.rgb*(1.-uDown),max(o.a,uDown*(.35+.65*smoothstep(.1,1.2,r))));
        gl_FragColor=o; }` })); m.frustumCulled = false; m.renderOrder = 999; m.visible = false;
  return { mesh: m, hit(kind, k, dx, dy) { u.uD.value.set(dx, dy); if (kind === 'fire') u.uF.value = Math.max(u.uF.value, .45 + k * .55); else u.uB.value = Math.max(u.uB.value, .5 + k * .5); }, update(dt, t, down, aspect) { u.uT.value = t; u.uA.value = aspect; u.uF.value = Math.max(0, u.uF.value - dt * 1.7); u.uB.value = Math.max(0, u.uB.value - dt * 2.1); u.uDown.value = down; m.visible = u.uF.value + u.uB.value + down > 0; } };
}
