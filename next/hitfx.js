// What being hit looks like from the inside: a flash of flame or electricity around the edges of the screen, gone in about half a second.
import * as THREE from 'three';
import { getNoise, FIRE_GLSL } from './particles.js';
export function createHitFx() {
  const u = { uN: { value: getNoise() }, uT: { value: 0 }, uF: { value: 0 }, uB: { value: 0 }, uD: { value: new THREE.Vector2() }, uA: { value: 1.7 }, uDown: { value: 0 }, uIce: { value: 0 }, uHush: { value: 0 }, uHeal: { value: 0 }, uVeil: { value: 0 }, uWard: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D uN; uniform float uT,uF,uB,uA,uDown,uIce,uHush,uHeal,uVeil,uWard; uniform vec2 uD; varying vec2 v; ${FIRE_GLSL}
      void main(){ vec2 p=v*vec2(uA,1.); float e=max(abs(v.x),abs(v.y)); float r=length(v*vec2(.86,1.)); vec4 o=vec4(0.); float side=.55+.45*dot(normalize(v+1e-4),uD);
        if(uF>0.){ float n=texture2D(uN,p*.22+vec2(uT*.1,-uT*.9)).r*.65+texture2D(uN,p*.55+vec2(-uT*.2,-uT*1.5)).g*.4; float d=(r-1.28+uF*.62*side)+(n-.5)*.75; float h=smoothstep(0.,.55,d); float a=smoothstep(0.,.16,d)*uF; o+=vec4(fireCol(h*.9)*a*.5,a*.6); float soot=smoothstep(.55,1.4,r)*uF*.55; o.a=max(o.a,soot); }
        if(uB>0.){ float a=0.; for(int i=0;i<3;i++){ float f=float(i); float n=texture2D(uN,p*(.16+.09*f)+vec2(floor(uT*22.)*.137+f*.3,floor(uT*22.)*.071)).b; a+=pow(max(0.,1.-abs(n-.5)*(26.-5.*f)),3.); } float w=smoothstep(.42,1.15,r)*uB*side; o+=vec4(vec3(.62,.78,1.5)*a*w*5.+vec3(.25,.34,.7)*w*.55,w*.25); }
        if(uIce>0.){ float n=texture2D(uN,p*.9).r*.6+texture2D(uN,p*2.3+3.).b*.4, rim=e+ (n-.5)*.42; float k=smoothstep(1.22-uIce*.62,1.28-uIce*.30,rim+.18*r); float v1=abs(texture2D(uN,p*.55+1.7).b-.5), vein=clamp(1.-v1*16.,0.,1.); vec3 c=mix(vec3(.30,.50,.72),vec3(.95,1.25,1.5),clamp(n*.7+vein*.6,0.,1.)); o=mix(o,vec4(c*(.55+.5*vein),.82),k*.92*min(uIce*1.5,1.)); }
        if(uHush>0.){ float n=texture2D(uN,p*.25+vec2(uT*.03,uT*.05)).r; float k=smoothstep(.35,1.3,r+n*.35)*uHush; o=vec4(mix(o.rgb,vec3(.035,.012,.06),k*.9),max(o.a,k*.88)); }
        if(uHeal>0.){ float n=texture2D(uN,p*.3+vec2(0.,-uT*.5)).r; float k=smoothstep(.75,1.35,r+n*.3)*uHeal; o.rgb+=vec3(.45,1.1,.35)*k*.30; }
        if(uWard>0.){ float k=clamp(r-.72,0.,1.); o.rgb+=vec3(.25,.55,1.15)*k*k*uWard*.9; }
        if(uVeil>0.){ float n=texture2D(uN,p*.35+vec2(uT*.06,uT*.04)).g; float k=smoothstep(.5,1.3,r+n*.25)*uVeil; o=vec4(mix(o.rgb,vec3(.10,.16,.22),k*.55),max(o.a,k*.5)); }
        if(uDown>0.) o=vec4(o.rgb*(1.-uDown),max(o.a,uDown*(.35+.65*smoothstep(.1,1.2,r))));
        gl_FragColor=o; }` })); m.frustumCulled = false; m.renderOrder = 999; m.visible = false;
  const ease = (k, to, dt, up, down) => { const q = u[k]; q.value += (to - q.value) * (1 - Math.exp(-(to > q.value ? up : down) * dt)); if (q.value < .004 && !to) q.value = 0; };
  return { mesh: m, hit(kind, k, dx, dy) { u.uD.value.set(dx, dy); if (kind === 'fire' || kind === 'meteor') u.uF.value = Math.max(u.uF.value, .45 + k * .55); else if (kind === 'freeze') u.uIce.value = Math.max(u.uIce.value, .5); else if (kind === 'heal') u.uHeal.value = 1; else if (kind === 'monster') u.uF.value = Math.max(u.uF.value, .3 + k * .3); else u.uB.value = Math.max(u.uB.value, .5 + k * .5); },
    // me: how you are right now, 0..1 each
    update(dt, t, down, aspect, me = {}) { u.uT.value = t; u.uA.value = aspect; u.uF.value = Math.max(0, u.uF.value - dt * 1.7); u.uB.value = Math.max(0, u.uB.value - dt * 2.1); u.uHeal.value = Math.max(0, u.uHeal.value - dt * .9); u.uDown.value = down; ease('uIce', me.ice || 0, dt, 12, 3); ease('uHush', me.hush || 0, dt, 9, 2.5); ease('uVeil', me.veil || 0, dt, 4, 4); ease('uWard', me.ward || 0, dt, 8, 4); m.visible = u.uF.value + u.uB.value + down + u.uIce.value + u.uHush.value + u.uHeal.value + u.uVeil.value + u.uWard.value > 0; } };
}
