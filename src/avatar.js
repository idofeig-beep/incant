// Stylised wizards. One block of vertex data, one cloth shader and one glow shader for everybody.
// Each wizard owns a skeleton, its colours and an index list with the parts it wears.
// All body garments share one weight field and one sway field, so layers of cloth can never cross each other.
import * as THREE from 'three';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, DEG = Math.PI / 180;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const OPTIONS = {
  // new choices go at the END of a list: saved looks store the position
  hat: ['Crooked hat', 'Giant brim', 'Horned hood', 'Star cap', 'Antler crown', 'Toadstool', 'Jester', 'Candle hat', 'Bunny hood', 'Moon hood'],
  cloak: ['Mantle', 'Feathers', 'Tattered cape', 'Fur ruff', 'Moth wings', 'Swallowtail'],
  beard: ['Swooping', 'Braided', 'Curly', 'None', 'Forked', 'Walrus', 'Wild'],
  eyes: ['Round', 'Drowsy', 'Sharp', 'Starry', 'Hearts', 'Happy', 'One big eye'],
  pattern: ['Plain', 'Stars', 'Runes', 'Stripes', 'Patchwork', 'Flames'],
  extra: ['None', 'Potion belt', 'Lantern', 'Scarf', 'Owl', 'Frog', 'Mushrooms'],
  charm: ['None', 'Floating stones', 'Little moons', 'Fireflies', 'Paper birds'],
  book: ['Leather tome', 'Scroll', 'Stone tablet', 'Watching grimoire'],
  shape: ['Classic', 'Tall', 'Round', 'Tiny'],
  robe: ['#3b4a86', '#7b2f3b', '#2f6b57', '#5b3b82', '#8a6236', '#3c4350', '#a5502c', '#b3a888'],
  trim: ['#e3a83c', '#d6dbe4', '#c9703a', '#c8443c', '#58b3a0', '#f0dca0', '#9a86e0', '#4a4f5c'],
  hatColor: ['#2a3160', '#571f33', '#1f4d48', '#43275f', '#5f4226', '#262b36', '#7c3520', '#8d8467'],
  beardColor: ['#efe8da', '#b9b4ae', '#4a4245', '#8a5230', '#c98a3c', '#b9482a', '#7fa9b8', '#a98bc4'],
  eyeColor: ['#ffc24a', '#6fe3ff', '#8dff7a', '#ff7a4a', '#c79bff', '#ff6fa8', '#f4f2d8', '#4fa0ff'],
  patternColor: ['#f0cf7a', '#e9e4d6', '#6fd0e0', '#e8683c', '#b98cf0', '#7ccf6a', '#e57aa6', '#22263a'],
  charmColor: ['#ffb347', '#7fe0ff', '#a6ff8a', '#ff7d6b', '#c9a2ff', '#ff9ad0', '#fff1c4', '#6f9bff'],
  skin: ['#e0b394', '#c98f70', '#b57a56', '#99633f', '#7b4b2f', '#5a3623', '#d6a382', '#3f271b'],
};
// robe, trim, hat, beard, eyes: pairings that work
const SETS = [[0, 0, 0, 0, 0], [1, 5, 1, 1, 3], [2, 1, 2, 0, 2], [3, 0, 3, 7, 4], [4, 4, 4, 3, 1], [5, 1, 5, 2, 1], [6, 5, 5, 0, 0], [7, 2, 6, 5, 0], [0, 1, 3, 6, 1], [2, 0, 4, 4, 0], [1, 0, 5, 2, 5], [3, 1, 0, 1, 6]];
const PLAIN = { hat: 0, cloak: 0, beard: 0, eyes: 0, pattern: 0, extra: 0, charm: 0, book: 0, shape: 0 };
// what a look saved by an older version gets for keys it does not have
const OLD = { ...PLAIN, robe: OPTIONS.robe[0], trim: OPTIONS.trim[0], hatColor: OPTIONS.hatColor[0], beardColor: OPTIONS.beardColor[0], eyeColor: OPTIONS.eyeColor[0], patternColor: OPTIONS.patternColor[0], charmColor: OPTIONS.charmColor[0], skin: OPTIONS.skin[1] };
export function defaultLook(seed = 0) {
  if (seed === 'x') return { ...OLD }; // safeLook() fills gaps from this one
  let h = 2166136261; for (const c of 'w' + seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); const r = n => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) % n; }, s = SETS[r(SETS.length)], O = OPTIONS, of = a => a[r(a.length)];
  const l = { hat: r(10), cloak: r(6), beard: of([0, 0, 1, 2, 3, 3, 4, 5, 6]), eyes: of([0, 0, 1, 2, 3, 4, 5, 6]), pattern: of([0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 5]), extra: of([0, 0, 0, 0, 1, 2, 3, 4, 5, 6]), charm: of([0, 0, 0, 0, 0, 1, 2, 3, 4]), book: of([0, 0, 0, 1, 2, 3]), shape: of([0, 0, 0, 0, 0, 1, 2, 3]), robe: O.robe[s[0]], trim: O.trim[s[1]], hatColor: O.hatColor[s[2]], beardColor: O.beardColor[s[3]], eyeColor: O.eyeColor[s[4]], skin: O.skin[r(7)], patternColor: O.patternColor[[0, 0, 1, 2, 0, 3, 0, 4][r(8)]], charmColor: O.charmColor[r(8)] };
  if (l.pattern && l.extra && l.charm) l[of(['pattern', 'extra', 'charm'])] = 0; return l; // two statements are enough for one wizard
}

// right arm poses in chest rest space: wrist, finger direction, back of hand, elbow (segments stretch a little, like a cartoon); fingers [spread, knuckle, tip]
const ARM = {
  idle:   { p: [.600, .875, -.160], f: [.34, -.74, -.58], u: [.80, .55, -.24], e: [.435, 1.085, -.010], g: [[0, 16, 20], [0, 20, 24], [0, 24, 28], [0, 10, 12]] },
  listen: { p: [.690, 1.170, -.430], f: [.14, .80, -.58], u: [.34, -.50, -.80], e: [.490, 1.070, -.090], g: [[10, -8, 4], [0, -4, 6], [-12, -2, 8], [10, -12, 2]] },
  back:   { p: [.790, 1.165, .040], f: [.45, .88, .10], u: [-.10, .05, .99], e: [.540, 1.090, .000], g: [[6, 8, 16], [0, 12, 18], [-6, 16, 20], [4, 2, 8]] },
  push:   { p: [.560, 1.190, -.560], f: [.02, .93, -.36], u: [-.05, .36, .93], e: [.525, 1.090, -.160], g: [[14, -14, -4], [0, -12, -2], [-16, -8, 0], [16, -14, 0]] },
  raise:  { p: [.850, 1.565, -.220], f: [.40, .90, -.16], u: [-.45, .15, .88], e: [.605, 1.180, -.100], g: [[12, -10, 0], [0, -6, 2], [-14, 0, 6], [14, -10, 2]] },
  strike: { p: [.500, .900, -.520], f: [.02, -.40, -.92], u: [.15, .90, -.40], e: [.490, 1.070, -.160], g: [[3, -10, -4], [0, 26, 34], [0, 32, 38], [0, 18, 20]] },
};
Object.assign(ARM, {
  throwB: { p: [.810, 1.235, -.070], f: [.30, .92, .25], u: [-.10, -.22, .97], e: [.560, 1.105, -.045], g: [[6, 20, 30], [0, 24, 34], [-6, 28, 36], [6, 20, 24]] },
  throw:  { p: [.590, 1.140, -.620], f: [-.04, .02, -1.], u: [.30, .95, .02], e: [.505, 1.085, -.190], g: [[14, -6, 0], [0, -4, 0], [-14, -2, 2], [16, -8, 0]] },
  slam:   { p: [.545, .905, -.560], f: [.02, -.10, -.99], u: [.14, .98, -.12], e: [.490, 1.068, -.160], g: [[16, -14, -4], [0, -12, -2], [-16, -10, 0], [18, -12, 0]] },
  lowW:   { p: [.590, .890, -.500], f: [-.04, -.55, -.83], u: [.10, -.83, .55], e: [.495, 1.055, -.150], g: [[10, 8, 10], [0, 8, 12], [-10, 10, 14], [12, 0, 6]] },
  ward:   { p: [.650, 1.290, -.650], f: [-.03, .97, -.24], u: [-.06, .24, .97], e: [.560, 1.105, -.190], g: [[15, -12, -4], [0, -10, -2], [-15, -8, 0], [18, -14, 0]] },
  wide:   { p: [.830, 1.110, -.260], f: [.80, .10, -.58], u: [.15, .92, .35], e: [.560, 1.100, -.020], g: [[10, 6, 10], [0, 8, 12], [-10, 10, 14], [10, 4, 8]] },
  wrap:   { p: [.640, 1.130, -.660], f: [-.80, .32, -.50], u: [-.20, .42, -.88], e: [.550, 1.070, -.230], g: [[4, 16, 22], [0, 18, 24], [-4, 22, 28], [6, 14, 16]] },
  give:   { p: [.580, 1.090, -.640], f: [.06, .14, -.99], u: [.16, -.97, -.14], e: [.505, 1.065, -.200], g: [[14, 2, 6], [0, 4, 8], [-12, 8, 12], [16, -4, 4]] },
  hush:   { p: [.545, 1.300, -.660], f: [-.52, .84, .10], u: [.62, .46, -.62], e: [.565, 1.090, -.250], g: [[0, -2, 0], [0, 62, 74], [0, 66, 76], [0, 34, 40]] },
  cut:    { p: [.700, 1.050, -.500], f: [.42, -.04, -.90], u: [.14, .98, .04], e: [.535, 1.075, -.130], g: [[5, -2, 2], [0, 0, 2], [-5, 2, 4], [10, 0, 2]] },
  low:    { p: [.600, .840, -.520], f: [.05, -.38, -.92], u: [.12, -.90, .40], e: [.490, 1.040, -.150], g: [[12, 4, 10], [0, 6, 12], [-12, 10, 16], [14, 0, 6]] },
  risen:  { p: [.700, 1.350, -.560], f: [.06, .52, -.85], u: [.14, -.84, -.52], e: [.545, 1.110, -.180], g: [[14, 0, 4], [0, 2, 6], [-14, 6, 10], [16, -6, 2]] },
  cheer:  { p: [.890, 1.580, -.190], f: [.24, .96, -.12], u: [-.30, .10, .95], e: [.605, 1.190, -.080], g: [[16, -8, 0], [0, -4, 2], [-16, 0, 4], [20, -10, 0]] },
  skyUp:  { p: [.920, 1.600, -.280], f: [.34, .92, -.20], u: [-.45, .15, .88], e: [.625, 1.160, -.130], g: [[14, -12, -2], [0, -8, 0], [-16, -2, 4], [16, -12, 0]] },
  fist:   { p: [.920, 1.620, -.270], f: [.02, .99, -.12], u: [-.20, .12, .97], e: [.625, 1.165, -.130], g: [[0, 72, 80], [0, 74, 82], [0, 76, 84], [0, 40, 46]] },
  sad:    { p: [.560, .830, -.190], f: [.10, -.96, -.26], u: [.90, .15, -.40], e: [.420, 1.060, -.020], g: [[0, 10, 14], [0, 12, 18], [0, 16, 22], [0, 8, 10]] },
  stream: { p: [.690, .895, -.130], f: [.42, -.80, .22], u: [.78, .58, .10], e: [.462, 1.088, -.012], g: [[8, 6, 10], [0, 8, 12], [-8, 10, 14], [8, 4, 8]] },
});
// left hand, written as its mirror image: 'conduct' keeps the book in the air
const ARML = { conduct: { p: [.610, .945, -.270], f: [.30, .25, -.90], u: [.25, -.92, -.22], e: [.455, 1.075, -.040], g: [[8, 4, 10], [0, 4, 10], [-10, 4, 10], [8, 4, 10]] } };
for (const k of ['raise', 'skyUp', 'slam', 'lowW', 'ward', 'wide', 'wrap', 'cheer', 'sad', 'low', 'risen']) ARML[k] = ARM[k];
ARML.cheer = { ...ARM.cheer, p: [.890, 1.540, -.210] }; ARML.sad = { ...ARM.sad, p: [.600, .895, -.335], f: [.12, -.90, -.42], e: [.455, 1.078, -.050] };
const PN = Object.keys(ARM), PNL = Object.keys(ARML);
// casts: [until, right pose, left pose or 0, spring speed, damping]
const TL = {
  fire: [[.15, 'back', 0, 24, .95], [.42, 'push', 0, 36, .58], [.76, 'push', 0, 13, .8], [9, 0, 0, 7.5, .8]], lightning: [[.22, 'raise', 0, 22, .72], [.52, 'strike', 0, 40, .55], [.86, 'strike', 0, 13, .8], [9, 0, 0, 7, .8]],
  throw: [[.16, 'throwB', 0, 26, .9], [.44, 'throw', 0, 40, .55], [.72, 'throw', 0, 13, .8], [9, 0, 0, 7.5, .8]], sky: [[.46, 'skyUp', 'skyUp', 19, .8], [.78, 'slam', 'slam', 40, .55], [1.1, 'slam', 'slam', 13, .8], [9, 0, 0, 6.5, .85]],
  ward: [[.20, 'lowW', 'lowW', 24, .85], [.60, 'ward', 'ward', 27, .55], [1.0, 'ward', 'ward', 13, .8], [9, 0, 0, 7, .85]], self: [[.18, 'wide', 'wide', 22, .8], [.56, 'wrap', 'wrap', 24, .62], [.78, 'wrap', 'wrap', 13, .8], [9, 0, 0, 7, .8]],
  give: [[.12, 'lowW', 0, 20, .9], [.50, 'give', 0, 24, .6], [1.0, 'give', 0, 12, .8], [9, 0, 0, 6.5, .85]], hush: [[.36, 'hush', 0, 22, .8], [.66, 'cut', 0, 34, .6], [.95, 'cut', 0, 13, .8], [9, 0, 0, 7, .85]], rise: [[2.05, 0, 0, 10, .85], [9, 0, 0, 6.5, .85]],
};
// what the body does with it: wind-up time, then [wind-up, release] of lean, twist, roll and squash
const BODY = { fire: [.17, .13, -.15, -.30, .26, 0, 0, -.05, -.05], lightning: [.22, .10, -.20, 0, .13, .14, 0, .05, -.05], throw: [.16, .11, -.17, -.32, .30, .05, 0, -.04, -.05], sky: [.44, .10, -.20, 0, 0, 0, 0, .06, -.08], ward: [.20, -.17, .07, 0, 0, 0, 0, -.10, .07], self: [.18, .03, -.06, .32, -.32, .04, -.04, -.03, .04], give: [.13, .05, -.12, -.10, .13, 0, 0, 0, 0], hush: [.36, -.05, -.03, -.06, .20, 0, 0, 0, -.02], rise: [.10, 0, 0, 0, 0, 0, 0, 0, 0] };

const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _q = new Q4(), _q1 = new Q4(), _q2 = new Q4(), _m = new THREE.Matrix4(), _x = new V3(), _y = new V3(), _z = new V3();
function frame(dir, up, out) { _z.copy(dir).normalize().negate(); _y.copy(up).addScaledVector(_z, -up.dot(_z)).normalize(); _x.crossVectors(_y, _z); _m.makeBasis(_x, _y, _z); return out.setFromRotationMatrix(_m); }
function logQ(q, out) { const s = q.w < 0 ? -1 : 1, w = clamp(q.w * s, -1, 1), a = 2 * Math.acos(w), d = Math.sqrt(1 - w * w), k = d < 1e-5 ? 2 : a / d; return out.set(q.x * s * k, q.y * s * k, q.z * s * k); }
function expQ(v, out) { const a = v.length(); if (a < 1e-6) return out.set(v.x / 2, v.y / 2, v.z / 2, 1).normalize(); const s = Math.sin(a / 2) / a; return out.set(v.x * s, v.y * s, v.z * s, Math.cos(a / 2)); }
const rotv = (x, y, z, out) => expQ(_e.set(x, y, z), out);
let SUB = 200;
class Spring { constructor(n, w, z) { this.x = new Float64Array(n); this.v = new Float64Array(n); this.t = new Float64Array(n); this.w = w; this.z = z; }
  step(dt) { const n = Math.max(1, Math.ceil(dt * SUB)), h = dt / n, k = this.w * this.w, c = 2 * this.z * this.w; for (let s = 0; s < n; s++) for (let i = 0; i < this.x.length; i++) { this.v[i] += (k * (this.t[i] - this.x[i]) - c * this.v[i]) * h; this.x[i] += this.v[i] * h; } } }

// The sway field. field() in JS below is the same maths, used by the automatic intersection test.
const FIELD = `
uniform vec3 uSway,uSwing; uniform vec4 uKick,uWind; uniform float uT,uLiftK,uDroop;
vec3 field(vec3 r,vec4 m){ vec3 o=vec3(0.); vec2 wd=uWind.xy; float g=uWind.z;
  if(m.x>.5){ float w=clamp((.96-r.y)/.95,0.,1.),w2=w*w; vec2 od=normalize(r.xz+vec2(1e-4,0.)); o.xz+=uSway.xz*w2;
    float fr=smoothstep(-.35,.75,-od.y),R=exp(-(r.x-.13)*(r.x-.13)/.03),L=exp(-(r.x+.13)*(r.x+.13)/.03);
    o.z+=w2*((min(uKick.x,0.)*R+min(uKick.y,0.)*L)*fr+(max(uKick.x,0.)*R+max(uKick.y,0.)*L)*(1.-fr)*.8);
    float ph=dot(r.xz,wd)*5.-uT*3.2; o.xz+=wd*(sin(ph)*.016+sin(ph*1.7+r.y*5.)*.008+.05*g)*w2*(.35+g);
    float lee=.30+.70*clamp(dot(od,wd)*.6+.5,0.,1.), pu=.5+.5*sin(uT*4.1-dot(r.xz,wd)*3.5+r.y*2.); float l=m.y*m.y*(uLiftK+lee*(.012+.075*g*(.45+.55*pu))); o+=vec3(od.x,.50,od.y)*l;
    float fl=m.w*(.006+.022*g)*(.5+.5*sin(uT*11.+r.x*23.+r.z*19.)); o+=vec3(od.x,.3,od.y)*fl;
    vec2 sw=uSwing.xz+wd*(.018+.05*g)*(1.+.7*sin(uT*3.1+r.x*6.)); float in_=min(0.,dot(sw,od)); sw-=od*in_; o.xz+=(sw+od*.022)*m.z; o.y-=uDroop*m.z;
  } else { float a=atan(r.x,-r.z),d=dot(normalize(r.xz+1e-4),wd); o.y+=m.w*m.w*(.014*sin(a*2.-uT*2.3)+(.004+.045*g)*(.55-.45*d)+.010*g*sin(a*5.+uT*9.));
    float ph=r.y*7.-uT*3.4; o.x+=m.w*wd.x*(.010+.030*g)*(.6+sin(ph)); o.z+=m.w*min(0.,wd.y*(.010+.030*g)*(sin(ph)-.3)); }
  return o; }
// capes rest on the arms and the torso: whatever the pose, a cape vertex is kept outside them
uniform vec3 uArm[6]; uniform vec3 uTor[2]; uniform vec4 uShp; uniform float uShk;
// body shape: a smooth stretch of space itself, so it cannot make anything touch
float S_(float y){ float a=(y-.72)/.42; return uShp.x+uShp.y*exp(-a*a)+uShp.z*smoothstep(1.3,1.7,y); } float Y_(float y){ float d=max(0.,y-1.35); return y*uShp.w+uShk*d*d/(d+.35); }
// cloth and fur tuck in under the leather shoulder guard
uniform float uPad; float tk=0.; vec3 tuck(vec3 r){ vec3 q=r-PAC; float n=dot(q,PAN),e=length(q/PAR); float k=uPad*smoothstep(-.085,-.035,n)*smoothstep(1.65,1.40,e)*step(.84,e)*smoothstep(.17,.12,q.x); tk=uPad*smoothstep(-.085,-.035,n)*smoothstep(1.65,1.40,e)*smoothstep(.17,.12,q.x); return mix(r,PAC+q*(.84/max(e,.1)),k); }
vec3 flap(vec3 r,vec4 m,int k){ if(k==3) return vec3(0.,m.w*.085*sin(uT*(7.5+6.*step(m.w,.52))+floor(r.x*2.8)*1.7),0.); float f=m.w*m.w; return vec3(uSwing.x*.5*f+.010*f*sin(uT*9.+r.x*20.),.014*m.w*sin(uT*13.+r.z*30.),uSwing.z*.5*f+.010*f*cos(uT*7.+r.x*16.)); }
vec3 offArm(vec3 p,vec3 a,vec3 b,float r0,float r1){ vec3 ab=b-a; float t=clamp(dot(p-a,ab)/dot(ab,ab),0.,1.); vec3 q=p-a-ab*t; float d=length(q); return p+q/max(d,1e-3)*max(0.,mix(r0,r1,t)-d); }
vec3 rest_(vec3 p,vec3 r){ vec3 ab=uTor[1]-uTor[0]; float t=clamp(dot(p-uTor[0],ab)/dot(ab,ab),0.,1.); vec3 q=p-uTor[0]-ab*t; float d=length(q),R=mix(.345,.300,t)*smoothstep(1.42,1.34,r.y)*step(.80,r.y); p+=q/max(d,1e-3)*max(0.,R-d);
  for(int i=0;i<2;i++){ p=offArm(p,uArm[i*3],uArm[i*3+1],.126,.208); p=offArm(p,uArm[i*3+1],uArm[i*3+2],.208,.372); } t=clamp(dot(p-uTor[0],ab)/dot(ab,ab),0.,1.); q=p-uTor[0]-ab*t; d=length(q); R=mix(.345,.300,t)*smoothstep(1.42,1.34,r.y)*step(.80,r.y); p+=q/max(d,1e-3)*max(0.,R-d); return p; }`;
function offArm(p, a, b, r0, r1) { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, t = clamp(((p[0] - a.x) * x + (p[1] - a.y) * y + (p[2] - a.z) * z) / (x * x + y * y + z * z), 0, 1), u = p[0] - a.x - x * t, v = p[1] - a.y - y * t, w = p[2] - a.z - z * t, d = Math.hypot(u, v, w), k = Math.max(0, r0 + (r1 - r0) * t - d) / Math.max(d, 1e-3); p[0] += u * k; p[1] += v * k; p[2] += w * k; }
const sS = (q, y) => { const a = (y - .72) / .42; return q.x + q.y * Math.exp(-a * a) + q.z * smooth(1.3, 1.7, y); }, sY = (q, k, y) => { const d = Math.max(0, y - 1.35); return y * q.w + k * d * d / (d + .35); };
const SHAPES = [[1, 0, 0, 1, 0], [.91, 0, .05, 1.17, 0], [1.05, .30, .03, .92, .06], [.70, .05, .24, .62, .26]];
function restOn(p, ry, own) { const T = own.uTor.value, A = own.uArm.value, R = smooth(1.42, 1.34, ry) * (ry >= .8 ? 1 : 0); offArm(p, T[0], T[1], .345 * R, .300 * R); for (let i = 0; i < 2; i++) { offArm(p, A[i * 3], A[i * 3 + 1], .126, .208); offArm(p, A[i * 3 + 1], A[i * 3 + 2], .208, .372); } offArm(p, T[0], T[1], .345 * R, .300 * R); }
function field(x, y, z, mx, my, mz, mw, u, o) {
  const T = u.uT.value, wx = u.uWind.value.x, wz = u.uWind.value.y, g = u.uWind.value.z, K = u.uKick.value, S = u.uSway.value, N = u.uSwing.value; let ox = 0, oy = 0, oz = 0;
  if (mx > .5) { const w = clamp((.96 - y) / .95, 0, 1), w2 = w * w, r = Math.hypot(x + 1e-4, z), dx = (x + 1e-4) / r, dz = z / r; ox += S.x * w2; oz += S.z * w2; const fr = smooth(-.35, .75, -dz), R = Math.exp(-((x - .13) ** 2) / .03), L = Math.exp(-((x + .13) ** 2) / .03);
    oz += w2 * ((Math.min(K.x, 0) * R + Math.min(K.y, 0) * L) * fr + (Math.max(K.x, 0) * R + Math.max(K.y, 0) * L) * (1 - fr) * .8); const ph = (x * wx + z * wz) * 5 - T * 3.2, k = (Math.sin(ph) * .016 + Math.sin(ph * 1.7 + y * 5) * .008 + .05 * g) * w2 * (.35 + g); ox += wx * k; oz += wz * k;
    const lee = .3 + .7 * clamp((dx * wx + dz * wz) * .6 + .5, 0, 1), pu = .5 + .5 * Math.sin(T * 4.1 - (x * wx + z * wz) * 3.5 + y * 2), l = my * my * (u.uLiftK.value + lee * (.012 + .075 * g * (.45 + .55 * pu))); ox += dx * l; oy += .5 * l; oz += dz * l;
    const fl = mw * (.006 + .022 * g) * (.5 + .5 * Math.sin(T * 11 + x * 23 + z * 19)); ox += dx * fl; oy += .3 * fl; oz += dz * fl; const q = (.018 + .05 * g) * (1 + .7 * Math.sin(T * 3.1 + x * 6)); let sx = N.x + wx * q, sz = N.z + wz * q; const n = Math.min(0, sx * dx + sz * dz); sx -= dx * n; sz -= dz * n; ox += (sx + dx * .022) * mz; oz += (sz + dz * .022) * mz; oy -= u.uDroop.value * mz;
  } else { const a = Math.atan2(x, -z), r = Math.hypot(x + 1e-4, z + 1e-4), d = ((x + 1e-4) * wx + (z + 1e-4) * wz) / r; oy += mw * mw * (.014 * Math.sin(a * 2 - T * 2.3) + (.004 + .045 * g) * (.55 - .45 * d) + .010 * g * Math.sin(a * 5 + T * 9)); const ph = y * 7 - T * 3.4; ox += mw * wx * (.010 + .030 * g) * (.6 + Math.sin(ph)); oz += mw * Math.min(0, wz * (.010 + .030 * g) * (Math.sin(ph) - .3)); }
  o[0] = ox; o[1] = oy; o[2] = oz;
}

export async function createAvatars({ renderer, sunDir, sunColor, base = './assets/wizards/' }) {
  const [meta, buf] = await Promise.all([fetch(base + 'avatar.json').then(r => r.json()), fetch(base + 'avatar.bin').then(r => r.arrayBuffer())]);
  const g = meta.geo, n = g.n, AT = { position: new THREE.BufferAttribute(new Int16Array(buf, g.pos, n * 4), 4), normal: new THREE.BufferAttribute(new Int8Array(buf, g.nor, n * 4), 4, true), ids: new THREE.BufferAttribute(new Uint8Array(buf, g.ids, n * 4), 4), mot: new THREE.BufferAttribute(new Uint8Array(buf, g.mot, n * 4), 4, true), skinIndex: new THREE.BufferAttribute(new Uint8Array(buf, g.si, n * 4), 4), skinWeight: new THREE.BufferAttribute(new Uint8Array(buf, g.sw, n * 4), 4, true) }, IDX = g.u32 ? new Uint32Array(buf, g.idx, g.ni) : new Uint16Array(buf, g.idx, g.ni);
  const SPHERE = new THREE.Sphere(new V3(0, 1.3, 0), 2), cache = new Map();
  function geometry(parts) { const key = parts.join(); let o = cache.get(key); if (o) return o; const I = new IDX.constructor(parts.reduce((s, p) => s + g.parts[p][1], 0)); let c = 0; for (const p of parts) { const [a, k] = g.parts[p]; I.set(IDX.subarray(a, a + k), c); c += k; } o = new THREE.BufferGeometry(); for (const a in AT) o.setAttribute(a, AT[a]); o.setIndex(new THREE.BufferAttribute(I, 1)); o.boundingSphere = SPHERE; cache.set(key, o); return o; }

  const Z = () => new V3(), U = { uSunV: { value: sunDir }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color(.54, .62, .76) }, uLP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uLC: { value: [Z(), Z(), Z(), Z()] }, uFlash: { value: 0 } };
  const api = { make, OPTIONS, defaultLook, lights: null, flash: 0, wind: null, tune: { sun: 1, amb: 1 }, _test: null };
  let stamp = -1, camOk = false, warm = null; const CAM = new V3();
  function perFrame(r, scene, camera) { if (stamp === r.info.render.frame) return; stamp = r.info.render.frame; CAM.setFromMatrixPosition(camera.matrixWorld); camOk = true; if (warm) { const h = warm, rt = r.getRenderTarget(); warm = null; setTimeout(() => { const o = r.getRenderTarget(); r.setRenderTarget(rt); r.compileAsync(h, camera, scene).catch(() => {}); r.setRenderTarget(o); }, 0); } U.uSunC.value.copy(sunColor).multiplyScalar(api.tune.sun); U.uAmb.value.setRGB(.54, .62, .76).multiplyScalar(api.tune.amb); U.uFlash.value = api.flash; for (let i = 0; i < 4; i++) { const l = api.lights && api.lights[i]; if (l) { U.uLP.value[i].set(l.pos.x, l.pos.y, l.pos.z, l.radius); U.uLC.value[i].set(l.color.r, l.color.g, l.color.b); } else U.uLC.value[i].set(0, 0, 0); } }

  const SLV = (() => { const h = n => new V3().fromArray(meta.bones.find(b => b.n === n).h), w = h('haR'), x = w.clone().sub(h('foR')).normalize(), u = new V3(0, 1, 0).addScaledVector(x, -x.y).normalize(), d = new V3().crossVectors(x, u), c = x.clone().add(new V3(0, .5, 0)).normalize(), g = v => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`; return { SWR: g(w), SAX: g(x), SSD: g(d), SUP: g(u), SCU: g(c) }; })();
  const PAD = { c: meta.pad.c, r: meta.pad.r, n: meta.pad.n }, v3s = a => `vec3(${a.map(x => x.toFixed(5)).join()})`, PADV = { PAC: v3s(PAD.c), PAR: v3s(PAD.r), PAN: v3s(PAD.n) };
  const tuck = (p, on) => { if (!on) return 0; const c = PAD.c, a = p.x - c[0], b = p.y - c[1], d = p.z - c[2], n = a * PAD.n[0] + b * PAD.n[1] + d * PAD.n[2], e = Math.hypot(a / PAD.r[0], b / PAD.r[1], d / PAD.r[2]); const k = smooth(-.085, -.035, n) * smooth(1.65, 1.40, e) * smooth(.17, .12, a), s = .84 / e; if (e < .84) return k; p.set(p.x + (c[0] + a * s - p.x) * k, p.y + (c[1] + b * s - p.y) * k, p.z + (c[2] + d * s - p.z) * k); return k; };
  function clothMat(own, fxOn) {
    return new THREE.ShaderMaterial({ name: fxOn ? 'wizardFx' : 'wizard', defines: fxOn ? { FX: 1 } : {}, uniforms: Object.assign({}, U, own), vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      ${FIELD.replace(/PAC|PAR|PAN/g, k => PADV[k])} attribute vec4 ids,mot; flat varying int vI,vK; varying vec3 vN,vW,vR; varying vec2 vC;
#ifdef FX
      varying float vG; uniform vec4 uFx;
#endif
      void main(){ vec3 rest=position*1e-4; vec3 objectNormal=normal; vI=int(ids.x+.5); vK=int(ids.w+.5); vC=ids.yz/255.; vR=rest;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        vec3 transformed=vK==1?tuck(rest):rest;
        #include <skinning_vertex>
        transformed+=vK==3||vK==4?flap(rest,mot,vK):field(rest,mot)*(1.-tk); if(vK==1) transformed=mix(rest_(transformed,rest),transformed,tk);
#ifdef FX
        vG=clamp(uFx.y*3.7-max(rest.y,0.)*.95,0.,1.); if(vK==7){ vG=smoothstep(0.,1.,uFx.y); transformed=mix(vec3(rest.x*.45,rest.y*.12,rest.z*.45),rest,vG); }
        else { float hs=fract(sin(dot(floor(rest*26.),vec3(12.9898,78.233,37.719)))*43758.5453); transformed+=objectNormal*vG*(.005+.017*hs); transformed.y-=vG*hs*hs*hs*.15*clamp(-objectNormal.y*1.6,0.,1.); }
#endif
        float y0=transformed.y,sc=S_(y0),ds=(S_(y0+.01)-S_(y0-.01))*50.,dy=(Y_(y0+.01)-Y_(y0-.01))*50.; objectNormal=vec3(objectNormal.x/sc,(objectNormal.y-ds*dot(objectNormal.xz,transformed.xz)/sc)/dy,objectNormal.z/sc); transformed=vec3(transformed.x*sc,Y_(y0),transformed.z*sc);
        vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `flat varying int vI,vK; varying vec3 vN,vW,vR; varying vec2 vC;
#ifdef FX
      varying float vG; uniform vec4 uFx;
#endif
 uniform vec3 uPal[23]; uniform vec3 uEye,uPatC,uChC; uniform int uPat; uniform float uT,uBlink; uniform vec3 uSunV,uSunC,uAmb; uniform vec4 uLP[4]; uniform vec3 uLC[4]; uniform float uFlash,uGlow,uPage;
      uniform float uShade; uniform vec3 uGlw;
#define SUN (uSunC*uShade)
#define AMB (uAmb*(.75+.25*uShade))
      vec3 nz(vec3 v){ return v/max(length(v),1e-5); } // never divides by nothing: one broken pixel grows into a black square in the glow pass
      float h3(vec3 p){ p=fract(p*.3183+vec3(.1,.2,.3)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      vec3 sky(vec3 d){ float s=clamp(dot(d,uSunV),0.,1.); vec3 c=mix(vec3(.86,.80,.74),vec3(.30,.44,.70),smoothstep(.0,.65,d.y)); c+=SUN*(pow(s,6.)*.16+pow(s,60.)*.9); return mix(vec3(.17,.20,.07),c,smoothstep(-.10,.06,d.y)); }
      float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
      float star5(vec2 p,float r){ const vec2 k1=vec2(.809017,-.587785),k2=vec2(-.809017,-.587785); p.x=abs(p.x); p-=2.*max(dot(k1,p),0.)*k1; p-=2.*max(dot(k2,p),0.)*k2; p.x=abs(p.x); p.y-=r; vec2 ba=.46*vec2(.587785,.809017)-vec2(0.,1.); float h=clamp(dot(p,ba)/dot(ba,ba),0.,r); return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
      float rune(vec2 p,vec2 id){ float a=h2(id+3.1),b=h2(id+7.7),e=h2(id+1.3); p.x*=a<.5?1.:-1.; float d=seg(p,vec2(-.012,-.040),vec2(-.012,.040)); d=min(d,b<.5?seg(p,vec2(-.012,.040),vec2(.020,.012)):seg(p,vec2(-.012,.012),vec2(.022,.040))); d=min(d,e<.35?seg(p,vec2(.020,.012),vec2(-.012,-.008)):e<.7?seg(p,vec2(-.012,-.006),vec2(.022,-.036)):length(p-vec2(.016,-.022))-.004); return d-.0048; }
      // patterns woven into the cloth: th,r = round the body (or the sleeve), v = height above the hem
      void weave(inout vec3 c,out vec3 em){ em=vec3(0.); if(uPat==0||!(vI==0&&vK!=1||vI==2&&vK==1)) return; float th,r,v,hv,aa=.0022+length(cameraPosition-vW)*.0011; bool sl=vK==2; 
        if(sl){ vec3 q=vec3(abs(vR.x),vR.yz)-SWR; float al=dot(q,SAX); vec3 d=q-SAX*al; r=length(d); th=atan(dot(d,SSD),dot(d,SUP)); v=.55-al; hv=-dot(q,SCU); } else { th=atan(vR.x,-vR.z); r=length(vR.xz); v=vR.y; hv=v; }
        float side=vK==1?31.:sl?sign(vR.x)*17.:0.,k=0.; vec3 pc=uPatC;
        if(uPat==1){ float n=sl?7.:15.; vec2 g=vec2((th/6.28318+.5)*n,v/.155),i=floor(g); float w=6.28318*r/n,q=h2(vec2(mod(i.x,n),i.y+side)),q2=h2(vec2(i.y+side,i.x+4.)); vec2 o=vec2(q-.5,q2-.5)*.42; float z=mix(.022,.046,q2*q2)*min(1.,w/.13)*step(.22,q); vec2 p=(fract(g)-.5-o)*vec2(w,.155); float a=(q-.5)*1.6; p=mat2(cos(a),-sin(a),sin(a),cos(a))*p; k=z>0.?smoothstep(aa,-aa,star5(p,z)):0.; em=pc*k*(.10+.55*uGlow)*(.6+.4*sin(uT*2.+q*40.)); }
        else if(uPat==2){ float n=sl?9.:20.; float row=sl?.135:.150; vec2 g=vec2((th/6.28318+.5)*n,(hv-(sl?.045:.145))/row),i=floor(g); float w=6.28318*r/n,q=h2(vec2(mod(i.x,n)+side,i.y)); float pr=i.y<0.?0.:i.y<.5?1.:sl?.0:step(q,.62-.17*i.y); vec2 p=(fract(g)-.5)*vec2(w,row); k=pr*smoothstep(aa,-aa,rune(p/clamp(w/.06,.02,1.),vec2(mod(i.x,n),i.y+side))); float bl=i.y<1.5&&i.y>=-1.?smoothstep(aa,-aa,abs(hv-(sl?.045:.145)-row*clamp(floor(g.y+.5),0.,1.))-.0035):0.; k=max(k,bl*.8); em=pc*k*(.16+.25*pow(clamp(.5+.5*sin(uT*1.5-i.x*.63+i.y),0.,1.),4.)+1.1*uGlow); }
        else if(uPat==3){ float e=sl?abs(fract(v*9.)-.5)-.25:(abs(fract((th/6.28318+.5)*(vK==1?14.:18.))-.5)-.25); float m=sl?1./9.:6.28318*r/18.; k=smoothstep(aa,-aa,e*m)*.92; }
        else if(uPat==4){ float n=sl?5.:11.,row=.185; float y=v/row+.25*sin(th*2.),j=floor(y); vec2 g=vec2((th/6.28318+.5)*n+.5*mod(j,2.)+.12*sin(v*9.),y),i=vec2(floor(g.x),j); float w=6.28318*r/n,q=h2(vec2(mod(i.x,n)+side,j)),q2=h2(vec2(j+side,mod(i.x,n)+9.)); vec2 f=fract(g); vec3 b=q<.24?pc*.85:q<.44?mix(c,pc,.5):q<.62?c*.58:q<.78?mix(c*1.35,uPal[1],.18):c; c=b*(.9+.2*q2); vec2 e=min(f,1.-f)*vec2(w,row); float ed=min(e.x,e.y),al=e.x<e.y?f.y*row:f.x*w; c*=1.-.45*smoothstep(.006+aa,.002,ed); float st=smoothstep(aa,-aa,abs(fract(al*26.)-.5)/26.-.0038)*smoothstep(.017+aa,.017-aa,ed); c=mix(c,uPal[8]*.95,st*.9); if(q>.9){ float d=length((f-.5)*vec2(w,row)); } return; }
        else { float n=sl?6.:13.,u=(th/6.28318+.5)*n+.10*sin(hv*21.-uT*2.6)+.05*sin(hv*43.-uT*4.1); float i=mod(floor(u),n),q=h2(vec2(i+side,2.)),t=1.-abs(2.*fract(u)-1.); float H=(sl?.05:.13)+(sl?.15:.34)*pow(clamp(t,0.,1.),1.5)*(.45+.75*q)*(.94+.06*sin(uT*3.+q*9.)),d=H-hv; k=smoothstep(-aa,aa,d); float in_=smoothstep(.055,.115,d); pc=mix(pc,min(pc*1.5+vec3(.22,.15,.02),vec3(1.)),in_); em=pc*k*(.10+.18*in_+.5*uGlow); }
        c=mix(c,pc,k); }
      void main(){ vec3 N=nz(vN),V=nz(cameraPosition-vW);
#ifdef FX
        float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),rim=0.,nv0=clamp(abs(dot(N,V)),0.,1.);
        if(uFx.x>0.){ float q=vn(vR*6.5)*.55+vn(vR*19.)*.20+ign*.25-uFx.x*1.02; if(q<0.){ float d=length(cameraPosition-vW),e=(1.-nv0)*(1.-nv0)*smoothstep(6.,3.2,d)*(.34+.22*sin(vR.y*26.-uT*4.+6.*vn(vR*4.+uT*.6))); if(ign>e) discard; gl_FragColor=vec4(sky(nz(N*.45-V))*1.06+uChC*.05,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
          return; } rim=smoothstep(.09,0.,q)*smoothstep(0.,.05,uFx.x); }
        if(uFx.w>0.){ float a=mix(1.,clamp(.20+.85*(1.-nv0)*(1.-nv0),0.,1.)*smoothstep(-.05,.75,vR.y),uFx.w); if(ign>a) discard; }
        if(vG>0.){ vec3 f=cross(dFdx(vW),dFdy(vW)); float l=length(f); if(l>1e-9) N=nz(mix(N,f/l,.62*vG)); }
#endif
        float ao=vC.x,cv=vC.y; vec3 c=uPal[vI]; bool cloth=vI==0||vI==2||vI==4||vI==12||vI==8||vI==19||vI==17||vI==15&&vK!=6; float nv=clamp(dot(N,V),0.,1.);
        vec3 em; weave(c,em);
#ifdef FX
        if(vI==22) c=vec3(.46,.70,.90); c=mix(c,vec3(.40,.64,.86)*(.72+.5*vn(vR*13.)),vG*(vI==22?.3:.74));
#endif
        float gr=vI==4||vI==12?smoothstep(1.75,2.65,vR.y):smoothstep(.02,1.45,vR.y); // painted: deep at the hem and brim, lifted towards the light
        float n1=vn(vR*9.),n2=vn(vR*vec3(60.,46.,60.)); 
        if(cloth) c*=mix(vec3(.58,.56,.66),vec3(1.20,1.16,1.10),gr)*(.86+.22*n1+.10*(n2-.5));
        if(vI==17) c*=mix(vec3(.66,.62,.66),vec3(1.12),smoothstep(.25,.80,cv))*(.90+.2*n2);
        if(vI==20||vI==21) c*=.72+.34*n1+.22*n2; if(vI==15||vI==13||vI==19) c*=.90+.20*n1;
        if(vI==5) c*=mix(vec3(1.04),vec3(.72,.66,.72),smoothstep(1.55,1.0,vR.y))*(.94+.12*n1);
        if(vI==11) c*=mix(.55,1.25,smoothstep(1.9,2.6,vR.y))*(.9+.2*n1);
        float gv=vI==6?0.:smoothstep(.50,.22,cv),hi=vI==6?0.:smoothstep(.54,.86,cv); c*=1.-.45*gv; c+=(c*.55+.012)*hi*(vI==1?.4:.8);
        vec3 col; float sl=dot(N,uSunV),sh=mix(ao,1.,.30); vec3 amb=AMB*(.55+.45*N.y)+vec3(.15,.17,.05)*clamp(.3-N.y,0.,1.);
        if(vI==1){ vec3 R=reflect(-V,N); float h=pow(clamp(dot(N,nz(V+uSunV)),0.,1.),42.); vec3 f=c+(1.-c)*pow(1.-nv,5.); col=f*sky(nz(R+N*.18))*mix(.25,1.05,ao)+c*(amb*.25*ao+SUN*clamp(sl,0.,1.)*.20*sh)+f*SUN*h*1.1*sh; }
        else { vec3 wr=vec3(.34,.20,.15)*(cloth||vI==5?1.:.6); vec3 d=clamp((sl+wr)/(1.+wr),0.,1.); d*=d; col=c*(amb*ao+SUN*d*sh*.66);
          float fz=pow(1.-nv,3.); float back=pow(clamp(dot(-V,uSunV)*.5+.5,0.,1.),3.); col+=(c*.9+.03)*fz*ao*(AMB*.55*(.5+.5*N.y)+SUN*(.07+.42*back)*clamp(sl+.45,0.,1.)); // rim
          if(cloth||vI==5) col+=c*vec3(1.1,.75,.45)*SUN*pow(clamp(dot(V,-nz(uSunV+N*.5)),0.,1.),3.)*.22*ao; // light through cloth
          if(vI==3||vI==11||vI==7){ float h=pow(clamp(dot(N,nz(V+uSunV)),0.,1.),vI==7?10.:24.); col+=SUN*h*sh*(vI==7?.025:.07); } }
        col+=(vI==1?c*(.35+.65*ao):c*ao)*uGlw*(.78-.34*N.y+.22*(1.-abs(N.y))); // torches and lanterns nearby: soft, more from below and the side
        vec3 l=vec3(0.); for(int i=0;i<4;i++){ vec3 d=uLP[i].xyz-vW; float R=max(uLP[i].w,.01),q=dot(d,d)/(R*R); if(q<1.){ float a=(1.-q); l+=uLC[i]*a*a*clamp((dot(N,d/max(length(d),.01))+.25)/1.25,0.,1.); } } col+=c*(l*ao+uFlash*vec3(1.8,2.1,2.9)*ao*(.5+.5*N.y));
        if(vI==6) col=c*(amb*ao*.3)+uEye*cv*cv*(.10+.90*uGlow)*1.1;
        if(vI==10){ float f=pow(1.-nv,2.); col=uEye*(.55+1.9*uGlow+1.6*f)+SUN*pow(clamp(dot(reflect(-V,N),uSunV),0.,1.),50.)*.8+c*.02; }
        if(vI==9){ float ln=step(.35,fract(vR.y*58.))*step(abs(abs(vR.x+.90)-.095),.062+.018*h3(vec3(floor(vR.y*58.),vR.x>-.90?1.:0.,3.)))*step(abs(vR.y-1.38),.105)*step(-.455,vR.z); col=mix(col,col*.35,ln*.8)+(uEye*(.10+1.5*ln)+vec3(.10,.08,.05))*uPage; }
        if(vI==14){ float f=1.-nv; col=vK==4?uChC*mix(2.6,.9,f)*(.86+.14*sin(uT*17.+vR.x*50.)*sin(uT*11.+vR.z*40.))+vec3(.5,.42,.25)*(1.-f):uChC*(.50+.55*nv+.6*uGlow)*(.8+.2*ao)+col*.35; if(vK==0) col=uChC*(.28+.7*uGlow+.9*f*f)+SUN*pow(clamp(dot(reflect(-V,N),uSunV),0.,1.),50.)*.8+col*.25; }
        if(vI==13) col+=uChC*(vK==5?.30:.05)*(.5+.5*nv)*(1.+1.5*uGlow);
        if(vI==21){ vec2 g=vec2(vR.x+.90,vR.y-1.37)/vec2(.056,.094),i=floor(g+.5); float k=smoothstep(.003,-.003,rune((g-i)*vec2(.056,.094)/.84,i+9.))*step(abs(i.x),1.5)*step(abs(i.y),1.); col=mix(col,col*.4,k)+uChC*k*(.35+1.6*uPage); }
        if(vK==6){ vec3 b=uPal[vI==10||vI==18?15:0]*(amb*ao+SUN*.25*sh); if(vI==10) col=uEye*(.55+.8*uGlow)*(.45+.55*nv)+SUN*pow(clamp(dot(reflect(-V,N),uSunV),0.,1.),40.)*.8; col=mix(col,b,uBlink); }
        col+=em;
#ifdef FX
        if(vG>0.){ float fq=pow(1.-nv,4.),hs=pow(clamp(dot(N,nz(V+uSunV)),0.,1.),70.); col=mix(col,c*(amb*ao*1.1+SUN*(.10+.45*clamp(sl*.6+.4,0.,1.))),vI==6||vI==10||vI==14?vG*.8:0.); col+=vG*(SUN*hs*1.3+sky(reflect(-V,N))*(.06+.55*fq)+vec3(.9,1.1,1.3)*step(.988,h3(floor(vR*70.)))*(.25+.75*hs)*max(AMB.b,.15)+vec3(.45,.60,.72)*AMB*smoothstep(.35,.0,vG)*2.); }
        if(uFx.w>0.) col=mix(col,(vec3(.42,.66,1.)*(.22+1.5*pow(1.-nv,2.))+dot(col,vec3(.3,.5,.2))*vec3(.55,.7,.9))*max(.35,AMB.b*1.25),uFx.w*.88);
        col+=uChC*rim*2.2; col=mix(col,vec3(1.9,.62,.34)*(.35+.9*nv)*max(.5,AMB.b*1.3),clamp(uFx.z,0.,1.)*.66);
#endif
        gl_FragColor=vec4(clamp(col,0.,64.),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`.replace(/SWR|SAX|SSD|SUP|SCU/g, k => SLV[k]) });
  }
  // eyes and ground shadow: one program, blended as premultiplied light
  const glowMat = (mode, own) => new THREE.ShaderMaterial({ name: 'wizardGlow', transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: Object.assign({ uMode: { value: mode } }, own), defines: {},
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 v; uniform float uMode; uniform vec3 uEye; uniform vec4 uLid; uniform vec4 uLook; uniform float uShape,uBright;
      float eye(vec2 p,float s){ p.x*=s; vec2 q=p/vec2(.0335,.0500); float op=max(uLid.x,.03); q.y=(q.y-(1.-op)*.10)/op; float e=length(q)-1.;
        if(uShape>5.5) e=max(length(q*vec2(.80,1.02))-1.,q.y-.72); else if(uShape>4.5) e=max(abs(length(q*vec2(.95,.80)+vec2(0.,.50))-1.02)-.27,-q.y-.42); else if(uShape>3.5){ vec2 a=vec2(abs(q.x)*1.02,q.y*.98+.10); e=length(vec2(a.x,a.y*1.08-.62*sqrt(max(a.x,0.)+.002)+.10))-.98; } else if(uShape>2.5){ vec2 a=abs(q)*.86; e=(pow(max(a.x,1e-5),.62)+pow(max(a.y,1e-5),.62)-1.05)*.75; } else if(uShape>1.5) e=max(length(q*vec2(.86,1.05))-1.,dot(q,normalize(vec2(-.52,1.)))-.30); else if(uShape>.5) e=max(length(q*vec2(.84,1.))-1.,q.y-.10);
        e=max(e,dot(q,normalize(vec2(-.55,1.)))-mix(1.2,.12,uLid.y)); e=max(e,-q.y-mix(1.2,.25,uLid.z)); return e; }
      void main(){ if(uMode>.5){ float d=length(v*2.-1.),a=smoothstep(1.,.12,d); gl_FragColor=vec4(0.,0.,0.,a*a*.60*uBright); return; }
        vec2 p=(v-.5)*vec2(.34,.24)-uLook.xy; float e=uShape>5.5?eye(p/1.62,1.):min(eye(p-vec2(.066,0.),1.),eye(p+vec2(.066,0.),-1.)); float aa=fwidth(e)+.02; float in_=smoothstep(aa,-aa,e), core=smoothstep(-.05,-.85,e), halo=exp(-max(e,0.)*2.1);
        float ed=smoothstep(.5,.34,abs(v.x-.5))*smoothstep(.5,.34,abs(v.y-.5)); vec3 c=mix(uEye,mix(uEye,vec3(1.,.97,.90),.72),core); gl_FragColor=vec4((c*in_*(2.6+3.4*core)+uEye*halo*.34*ed)*uBright,0.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const blobG = new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), eyeG = new THREE.PlaneGeometry(.34, .24, 8, 1), ep = eyeG.attributes.position; for (let i = 0; i < ep.count; i++) ep.setZ(i, ep.getX(i) ** 2 * -1.3); eyeG.rotateY(Math.PI); // faces -Z


  // ---- rest data
  const BI = {}; meta.bones.forEach((b, i) => BI[b.n] = i); const H = meta.bones.map(b => new V3().fromArray(b.h)), flex = {}; for (const k in meta.flex) { const a = new V3().fromArray(meta.flex[k][0]), b = new V3().fromArray(meta.flex[k][1]); flex[k + 'R'] = [a, b]; flex[k + 'L'] = [new V3(a.x, -a.y, -a.z), new V3(b.x, -b.y, -b.z)]; }
  const mat3q = a => { const m = new THREE.Matrix4().set(a[0][0], a[1][0], a[2][0], 0, a[0][1], a[1][1], a[2][1], 0, a[0][2], a[1][2], a[2][2], 0, 0, 0, 0, 1); return new Q4().setFromRotationMatrix(m); }, restInv = { R: mat3q(meta.handR).invert(), L: mat3q(meta.handL).invert() }, arr = a => new V3().fromArray(a), PALM = new V3(0, -.07, -.09).applyQuaternion(mat3q(meta.handR));
  const poses = (A, L) => { const P = L.map(k => { const a = A[k]; return { p: arr(a.p), q: frame(arr(a.f), arr(a.u), new Q4()), e: arr(a.e), g: a.g.flat() }; }), P0 = P[0]; for (const r of P) { r.dp = r.p.clone().sub(P0.p); r.de = r.e.clone().sub(P0.e); r.dr = logQ(P0.q.clone().invert().multiply(r.q), new V3()); } return P; };
  const mir = a => { const m = {}; for (const k in a) m[k] = { ...a[k], p: [-a[k].p[0], a[k].p[1], a[k].p[2]], f: [-a[k].f[0], a[k].f[1], a[k].f[2]], u: [-a[k].u[0], a[k].u[1], a[k].u[2]], e: [-a[k].e[0], a[k].e[1], a[k].e[2]] }; return m; }, P = poses(ARM, PN), P0 = P[0], PL = poses(mir(ARML), PNL), PL0 = PL[0], iR = {}, iL = {}; PN.forEach((k, i) => iR[k] = i); PNL.forEach((k, i) => iL[k] = i);
  const limb = (s, e, w) => { const a = H[BI[s]], b = H[BI[e]], c = H[BI[w]], u = b.clone().sub(a), f = c.clone().sub(b), n = new V3().crossVectors(u, f).normalize(); return { s: a, ou: u, of: f, lu: u.length(), lf: f.length(), qu: frame(u, n, new Q4()).invert(), qf: frame(f, n, new Q4()).invert() }; }, LR = limb('upR', 'foR', 'haR'), LL = limb('upL', 'foL', 'haL');
  const LQ2 = frame(new V3(-.15, .55, -.82), new V3(-.2, -.78, -.55), new Q4()), WIND = new THREE.Vector2(1, .45).normalize(), _w3 = new V3(), _wd = new V3();
  const gustAt = (x, z, t) => { const p = (x * WIND.x + z * WIND.y - t * 8.5) / 13, q = (x * -WIND.y + z * WIND.x) / 21; const a = Math.sin(p + 1.7 * Math.sin(q)) * .5 + Math.sin(p * 2.3 + q * 2 + 1.1) * .3 + Math.sin(p * .41 - q + 2) * .35; return .22 + .78 * smooth(-.35, .75, a); };

  function make(look) {
    const group = new THREE.Group(), inner = new THREE.Group(), rig = new THREE.Object3D(), bones = meta.bones.map(b => { const o = new THREE.Bone(); o.name = b.n; return o; }); meta.bones.forEach((b, i) => { if (b.p >= 0) { bones[b.p].add(bones[i]); bones[i].position.copy(H[i]).sub(H[b.p]); } else { rig.add(bones[i]); bones[i].position.copy(H[i]); } });
    const B = {}; meta.bones.forEach((b, i) => B[b.n] = bones[i]); const sk = new THREE.Skeleton(bones, H.map(h => new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z))), skUp = sk.update.bind(sk), rest = meta.bones.map((b, i) => bones[i].position.clone());
    const own = { uPal: { value: Array.from({ length: 23 }, () => new THREE.Color()) }, uEye: { value: new THREE.Color() }, uPatC: { value: new THREE.Color() }, uChC: { value: new THREE.Color() }, uPat: { value: 0 }, uBlink: { value: 0 }, uShp: { value: new THREE.Vector4(1, 0, 0, 1) }, uShk: { value: 0 }, uFx: { value: new THREE.Vector4() }, uShade: { value: 1 }, uGlw: { value: new V3() }, uPad: { value: 0 }, uSway: { value: Z() }, uSwing: { value: Z() }, uKick: { value: new THREE.Vector4() }, uWind: { value: new THREE.Vector4(1, 0, .4, 0) }, uT: { value: 0 }, uLiftK: { value: 0 }, uDroop: { value: .02 }, uGlow: { value: 0 }, uPage: { value: .2 }, uArm: { value: [0, 1, 2, 3, 4, 5].map(Z) }, uTor: { value: [Z(), Z()] } }, eo = { uEye: own.uEye, uLid: { value: new THREE.Vector4(1, 0, 0, 0) }, uLook: { value: new THREE.Vector4() }, uShape: { value: 0 }, uBright: { value: 1 } };
    let moved = true; sk.update = () => { if (moved) { moved = false; skUp(); } }; const cm = clothMat(own), cx = clothMat(own, true), em = glowMat(0, eo), lod = new THREE.LOD(), mk = (o, mt = cm) => { const m = new THREE.SkinnedMesh(o, mt); m.bindMode = 'detached'; m.bind(sk, new THREE.Matrix4()); m.boundingSphere = SPHERE; m.onBeforeRender = perFrame; return m; }, near = mk(geometry(['base'])), far = mk(geometry(['lod_base'])); lod.addLevel(near, 0); lod.addLevel(far, 18, .08); group.add(inner); inner.add(lod);
    const ice = mk(geometry(['ice']), cx); ice.visible = false; inner.add(ice); const eyes = new THREE.Mesh(eyeG, em); eyes.matrixAutoUpdate = false; eyes.frustumCulled = false; eyes.renderOrder = 3; inner.add(eyes); const blobM = glowMat(1, { uEye: own.uEye, uLid: eo.uLid, uLook: eo.uLook, uShape: eo.uShape, uBright: { value: 1 } }), blob = new THREE.Mesh(blobG, blobM); blob.position.y = .03; blob.renderOrder = -1; group.add(blob); const fx = { cloak: 0, frozen: 0, hurt: 0, ghost: 0, shade: 1, glow: null };
    let hatI = 0, extra_ = 0, charm_ = 0; const k_ = new THREE.Color(), lum = c => c.r * .3 + c.g * .6 + c.b * .1;
    function setLook(l) { l = Object.assign({}, OLD, l); const I = k => { l[k] = clamp(l[k] | 0, 0, OPTIONS[k].length - 1); return l[k]; }, hat = hatI = I('hat'), hood = hat === 2 || hat === 4 || hat > 7, bd = I('beard'), cl = I('cloak'), parts = ['base', 'cloak' + cl, 'hat' + hat, 'book' + I('book')]; const extra = extra_ = I('extra'), charm = charm_ = I('charm');
      if (!hood) parts.push('neck'); if (bd !== 3) parts.push('beard' + bd); if (extra !== 3) parts.push('clasp'); if (extra) parts.push('extra' + extra); if (charm) parts.push('charm' + charm); near.geometry = geometry(parts); far.geometry = geometry(parts.map(p => 'lod_' + p)); const sh = SHAPES[I('shape')]; own.uShp.value.fromArray(sh); own.uShk.value = sh[4]; own.uPat.value = I('pattern'); blob.scale.setScalar(sh[0] + sh[1] * .5);
      const C = own.uPal.value, r = C[0].set(l.robe), h = C[4].set(l.hatColor); C[1].set(l.trim); C[2].copy(h).lerp(r, .22).multiplyScalar(1.12); C[3].setRGB(.155, .070, .032); C[5].set(l.beardColor).multiplyScalar(.86); C[6].copy(h).multiplyScalar(.10); C[7].copy(r).lerp(k_.setRGB(.30, .16, .08), .55).multiplyScalar(.85); C[8].setRGB(.62, .52, .36); C[9].setRGB(.72, .60, .40); C[10].set(l.eyeColor); C[11].setRGB(.46, .36, .24); C[12].copy(r).lerp(k_.set(l.trim), .14).multiplyScalar(1.05);
      const pc = own.uPatC.value.set(l.patternColor), ch = own.uChC.value.set(l.charmColor); C[13].copy(ch).lerp(k_.setRGB(.42, .40, .38), charm === 1 ? .80 : charm === 4 ? .30 : .25).multiplyScalar(charm === 1 ? .62 : .95); if (charm === 4) C[13].lerp(k_.setRGB(.82, .78, .68), .55); C[14].copy(ch); C[15].setRGB(...(extra === 5 ? [.12, .30, .055] : extra === 6 ? [.46, .045, .030] : [.23, .125, .060])); C[16].setRGB(.70, .60, .44); C[17].copy(r).lerp(k_.setRGB(.62, .56, .48), .80); C[18].setRGB(.012, .010, .014); C[19].copy(pc).multiplyScalar(.80); C[20].setRGB(.20, .21, .23); C[21].setRGB(.27, .28, .30);
      const e = own.uEye.value.set(l.eyeColor); e.multiplyScalar(1 / Math.max(.35, lum(e) * .55 + .45)); eo.uShape.value = I('eyes'); return l; }

    // ---- motion state
    const arms = new Spring(PN.length, 9, .8), armsL = new Spring(PNL.length, 8, .8), fly = new Spring(1, 5, 1), tilt = new Spring(2, 7, .8), kneel = new Spring(1, 7, .9), fings = [0, 1, 2, 3].map(() => new Spring(PN.length, 9, .8)), body = new Spring(6, 9, .7), hop = new Spring(1, 15, .45), sway = new Spring(2, 6.5, .34), swing = new Spring(2, 7.5, .22), chain = [0, 1, 2].map(i => new Spring(2, 9 - i * 1.6, .26)), bd = [0, 1].map(i => new Spring(2, 8 - i * 1.5, .30)), tail = [0, 1].map(i => new Spring(2, 7.5 - i, .28)), walk = new Spring(1, 7, 1), lidS = new Spring(3, 16, .6), lift = new Spring(1, 8, .35), bookS = new Spring(3, 5, .45), glow = new Spring(1, 7, 1), ear = [0, 1, 2, 3].map(i => new Spring(2, i % 2 ? 8 : 10.5, .22)), sc = [0, 1, 2].map(i => new Spring(2, 7 - i * 1.1, .30)), pet = new Spring(4, 13, .38), petHop = new Spring(1, 14, .30), orb = new Spring(5, 6, .8), trail = new Spring(3, 4, .7);
    let t = Math.random() * 60, ph = Math.random() * 6, act = null, actT = 9, yaw = null, pvx = 0, pvz = 0, blink = 2, air = false, lookX = 0, lookY = 0, lookT = 0, castGlow = 0; let bkA = 0, acc = Math.random() * .05, posed = false, rt = Math.random() * 9, hurt0 = 0, eyeB = 1, emo = 'none', emT = 0, beat = -1, mood = 0, petT = 1, petB = 2, petY = 0, petR = 0, orbA = Math.random() * 6; const seed = t, T = { root: new Q4(), chest: new Q4() }, chestP = new V3(), fg = new Float64Array(12);

    function solve(L, W, E, bu, bf, bh, qh) { // shoulder, elbow and wrist are all given; the segments turn and stretch to reach them
      _a.copy(L.s).sub(H[BI.chest]).applyQuaternion(T.chest).add(chestP); _c.copy(E).sub(_a); _b.copy(W).sub(E); const k = clamp(_c.length() / L.lu, .8, 1.45), m = clamp(_b.length() / L.lf, .8, 1.5); _d.crossVectors(_c, _b); if (_d.lengthSq() < 1e-6) _d.set(0, 0, 1); _d.normalize();
      frame(_c, _d, _q1).multiply(L.qu); frame(_b, _d, _q2).multiply(L.qf); _q.copy(T.chest).invert(); bu.quaternion.copy(_q).multiply(_q1); _q1.invert(); bf.quaternion.copy(_q1).multiply(_q2); _q2.invert(); bh.quaternion.copy(_q2).multiply(qh); bf.position.copy(L.ou).multiplyScalar(k); bh.position.copy(L.of).multiplyScalar(m); const A = own.uArm.value, o = L === LR ? 0 : 3, rs = B.root, sc = (v, s) => v.copy(s).sub(rs.position).applyQuaternion(_q3.copy(rs.quaternion).invert()).multiply(rs.scale).applyQuaternion(rs.quaternion).add(rs.position); sc(A[o], _a); sc(A[o + 1], E); sc(A[o + 2], _d.copy(E).addScaledVector(_b, 1.22)); }
    const _q3 = new Q4(), toModel = v => v.sub(H[BI.chest]).applyQuaternion(T.chest).add(chestP);

    // effects are only switches and uniforms: they run every frame, also for wizards that are far away
    function showFx(D) { const c = clamp(+fx.cloak || 0, 0, 1), z = clamp(+fx.frozen || 0, 0, 1), h = clamp(+fx.hurt || 0, 0, 1), g = clamp(+fx.ghost || 0, 0, 1), on = c > .003 || z > .003 || h > .003 || g > .003, m = on ? cx : cm; if (near.material !== m) near.material = far.material = m; if (on) own.uFx.value.set(c, z, h, g); own.uShade.value = fx.shade >= 0 ? Math.min(1, fx.shade) : 1; if (fx.glow) own.uGlw.value.set(fx.glow[0] || 0, fx.glow[1] || 0, fx.glow[2] || 0); else own.uGlw.value.set(0, 0, 0); ice.visible = z > .003; inner.visible = !(c > .985 && D > 6.2);
      eyes.visible = D < 70 && c < .97; eo.uBright.value = eyeB * (1 - c) * (1 - c) * (1 - .82 * z) * (1 + .3 * g); blob.visible = D < 36 && c < .97; blobM.uniforms.uBright.value = (1 - c) * (1 - .85 * g) * (1 - .8 * clamp(fly.x[0], 0, 1)); if (h > .5 && hurt0 <= .5) { body.v[0] += 2.0; body.v[2] += (Math.random() - .5) * 3; hop.v[0] -= 1.5; blink = -.02; } hurt0 = h; return z; }
    function update(dt, s) {
      dt = dt > 0 ? Math.min(dt, .25) : 0; rt += dt; const D = camOk ? CAM.distanceTo(group.position) : 0, fz = showFx(D); group.rotation.y = s.yaw || 0; if (!group.visible && posed) { yaw = s.yaw || 0; return; }
      if (fz > 0 && posed) { inner.rotation.y = fz < .97 ? Math.sin(rt * 47) * .012 * (1 - fz) : 0; dt *= Math.max(0, 1 - fz * 4); if (dt <= 0) { yaw = s.yaw || 0; pvx = s.vx || 0; pvz = s.vz || 0; acc = 0; return; } } // a block of ice; it trembles while it thaws
      acc += dt; if (posed && acc < (D < 18 ? 0 : D < 40 ? .030 : D < 80 ? .062 : .115)) return; dt = acc; acc = 0; SUB = D < 18 ? 200 : 90; posed = true;
      const extra = api._test ? api._test[0] : extra_, charm = api._test ? api._test[1] : charm_, scarf = extra === 3 || api._test;
      dt = Math.min(dt, .13); t += dt; actT += dt; emT += dt; const idt = dt > 0 ? 1 / dt : 0, sp = s.speed || 0, on = s.listening ? 1 : 0, talk = clamp(s.talk || 0, 0, 1), fl_ = clamp(+s.flying || 0, 0, 1), ch = clamp(+s.channel || 0, 0, 1), cheer = emo === 'cheer', sad = emo === 'sad', var_ = api._test ? api._test[2] : Math.floor(seed * 7) % 4; fly.t[0] = fl_; fly.step(dt); const fly_ = clamp(fly.x[0], 0, 1), gnd = s.onGround !== false || fl_ > .5; mood += ((sad ? 1 : 0) - mood) * Math.min(1, dt * 3); if (yaw === null) yaw = s.yaw || 0; let dy = (s.yaw || 0) - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw = s.yaw || 0; const turn = clamp(dy * idt, -7, 7);
      // wind, the same gusts that cross the grass, turned into the wizard's own space
      const w = api.wind, gx = w ? w.x : WIND.x, gz = w ? w.z : WIND.y, gl = Math.hypot(gx, gz) || 1, gu = w && w.gust !== undefined ? .22 + .78 * clamp(w.gust, 0, 1) : gustAt(group.position.x, group.position.z, t - seed + performance.now() * 0), cy = Math.cos(yaw), sy = Math.sin(yaw), wx = (gx * cy - gz * sy) / gl, wz = (gx * sy + gz * cy) / gl; own.uWind.value.set(wx, wz + fly_ * .6, Math.min(1, gu + fly_ * .5), 0); own.uT.value = t;
      walk.t[0] = gnd ? clamp(sp / 4.5, 0, 1.5) * (1 - fl_) : .1; walk.step(dt); const wk = walk.x[0], wc = Math.min(wk, 1.15), vx = s.vx || 0, vz = s.vz || 0, fw = sp > .2 ? clamp(vz / sp, -1, 1) : 1; ph += dt * (sp > .15 ? 2.4 + sp * 1.15 : 0); const st = Math.sin(ph), ct = Math.cos(ph), br = Math.sin(t * 1.7 + seed), sl = Math.sin(t * .63 + seed), ax = clamp((vx - pvx) * idt, -25, 25), az = clamp((vz - pvz) * idt, -25, 25); pvx += (vx - pvx) * Math.min(1, dt * 10); pvz += (vz - pvz) * Math.min(1, dt * 10);
      const BY = act ? BODY[act] : null, t0 = BY ? BY[0] : 0, wind = act && actT < t0 ? 1 : 0, cK = act && act !== 'rise' ? Math.exp(-Math.max(0, actT - t0 - .03) * 3.6) * smooth(t0 - .05, t0 + .07, actT) : 0, up = act === 'lightning' || act === 'sky' ? 1 : 0, bl_ = i => BY ? wind * BY[i] + cK * BY[i + 1] : 0;
      // rise: down on a knee, then slowly up with the hand
      const rs_ = ch > 0 || act === 'rise', ru = ch > 0 ? ch : act === 'rise' ? smooth(.45, 1.95, actT) : 0; kneel.t[0] = rs_ ? 1 - ru * .8 : 0; kneel.step(dt); const kn = clamp(kneel.x[0], 0, 1.1);
      // after a match: everybody celebrates in a way of their own
      let jump = 0, spin = 0, bow = 0; if (cheer) { const sp_ = 2.05 + (seed % 1) * .5, b = Math.floor(emT * sp_), f = emT * sp_ - b; if (var_ === 0 || var_ === 1 || b % 4 < 2) jump = Math.sin(Math.PI * clamp(f * 1.35, 0, 1)) * (var_ === 1 ? .05 : .13); if (b !== beat) { beat = b; hop.v[0] -= .7; } if (var_ === 2) spin = smooth(0, 1, (emT % 3.1) / 1.15) * Math.PI * 2; if (var_ === 3) bow = smooth(0, .35, emT % 4.4 - 1.6) * smooth(0, .35, 2.9 - emT % 4.4); }
      // hop-waddle: springy squash on each landing
      if (air && gnd) hop.v[0] -= 2.6; air = !gnd; hop.t[0] = br * .010 + (gnd ? 0 : .05) + bl_(7) - kn * .17 - bow * .05 - mood * .035 + talk * .012 * Math.sin(t * 17); hop.step(dt); const hh = Math.abs(st), sq = clamp(1 + hop.x[0] + (hh - .55) * .085 * wc, .79, 1.16), R = B.root; R.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      body.t[0] = -vz * .022 - az * .003 + bl_(1) - on * .055 - kn * .17 - bow * .19 - mood * .15; body.t[1] = -vx * .018 - ax * .002 + bl_(5) + (cheer ? Math.sin(emT * 4.3 + seed) * .07 : 0); body.t[2] = turn * .035 + bl_(3) + on * .06; body.t[3] = on * -.03; body.step(dt); const lean = clamp(body.x[0], -.24, .16), roll = clamp(body.x[1], -.14, .16), tw = clamp(body.x[2], -.32, .32);
      R.position.set(st * .030 * wc, H[BI.root].y + hh * .075 * wc + jump, 0); rotv(lean * .30, st * .05 * wc, roll * .35 + ct * .085 * wc, R.quaternion); rotv(lean * .40 + br * .006, tw * .4, roll * .35 - ct * .045 * wc, B.spine.quaternion); rotv(lean * .30 + br * .010 + body.x[3], tw * .6 - st * .05 * wc + sl * .012, roll * .30 - ct * .030 * wc, B.chest.quaternion);
      T.root.copy(R.quaternion); T.chest.copy(T.root).multiply(B.spine.quaternion); _a.copy(H[BI.spine]).sub(H[BI.root]).applyQuaternion(T.root); chestP.copy(H[BI.chest]).sub(H[BI.spine]).applyQuaternion(T.chest).add(_a).add(R.position); T.chest.multiply(B.chest.quaternion); // (scale is applied by the root bone afterwards)
      // head: little curious looks when nothing happens
      if ((lookT -= dt) < 0) { lookT = 1.6 + Math.random() * 3.5; const q = Math.random() < .35; lookX = q ? 0 : (Math.random() - .5) * .48; lookY = q ? 0 : (Math.random() - .5) * .16; } const calm = (1 - on) * (1 - Math.min(1, wk * 1.5)) * (act ? 0 : 1); body.t[4] = lookX * calm; body.t[5] = lookY * calm; const pitch = clamp(s.pitch || 0, -1.2, 1.2), hp = clamp(pitch * .42 - lean * .6 + body.x[5] + talk * .035 * Math.sin(t * 8.3) + wind * up * .05, -.14, .24) * (1 - mood) - .135 * mood, hy = clamp(body.x[4] - tw * .6, -.20, .20), hr = clamp(-roll * .45 + ct * .05 * wc + on * .05 - (act && up ? .10 * smooth(.5, .15, actT) : 0) + sl * .012, -.16, .16); rotv(hp, hy, hr, B.head.quaternion);
      // feet
      const stride = .20 * wc; for (let i = 0; i < 2; i++) { const a = ph + i * Math.PI, f = i ? B.ftL : B.ftR, h = H[i ? BI.ftL : BI.ftR], z = -Math.sin(a) * stride, l = Math.max(0, Math.cos(a)) * .09 * Math.min(wk, 1); _a.set(h.x, h.y + l, h.z + z * fw).sub(R.position); _q.copy(R.quaternion).invert(); f.position.copy(_a).applyQuaternion(_q); f.position.z += fly_ * .15; f.position.y += fly_ * .03; rotv(-Math.sin(a) * .3 * fw * wc - fly_ * (.75 + .12 * Math.sin(t * 2.1 + i * 2)), 0, 0, f.quaternion); if (i) own.uKick.value.y = z * fw * .9; else own.uKick.value.x = z * fw * .9; }
      // right arm
      let want = on, wl = 0, aw = 8, azt = .68; if (fly_ > .35 && !on) { want = iR.stream; aw = 6; } if (sad) { want = iR.sad; wl = iL.sad; aw = 4.5; azt = .9; }
      if (cheer) { const b = beat % 2, c = emT % 4.4; aw = 13; azt = .6; if (var_ === 0) { want = b ? iR.cheer : iR.raise; wl = b ? iL.raise : iL.cheer; } else if (var_ === 1) { want = b ? iR.fist : iR.skyUp; wl = 0; azt = .85; } else if (var_ === 2) { want = iR.cheer; wl = iL.cheer; } else { want = c < 1.5 ? iR.wide : c < 3 ? iR.wrap : iR.cheer; wl = c < 3 ? iL.wide : iL.cheer; aw = 9; } }
      if (act) { let k = null; for (const e of TL[act]) if (actT < e[0]) { k = e; break; } if (!k || (!k[1] && act !== 'rise' && actT > 2.1) || (act === 'rise' && actT > 2.6)) act = null; else { if (k[1]) want = iR[k[1]]; if (k[2]) wl = iL[k[2]]; aw = k[3]; azt = k[4]; } } for (let i = 0; i < PN.length; i++) arms.t[i] = i === want ? 1 : 0; for (let i = 0; i < PNL.length; i++) armsL.t[i] = i === wl ? 1 : 0;
      if (rs_ && (ch > 0 || actT < 2.05)) { arms.t.fill(0); arms.t[iR.low] = 1 - ru; arms.t[iR.risen] = ru; armsL.t.fill(0); armsL.t[iL.low] = (1 - ru) * .8; armsL.t[iL.risen] = ru * .6; armsL.t[0] = .2 + ru * .2; aw = 9; azt = .85; }
      arms.w = aw; arms.z = azt; arms.step(dt); armsL.w = aw; armsL.z = azt; armsL.step(dt); for (let f = 0; f < 4; f++) { const F = fings[f]; F.t.set(arms.t); F.w = aw * [1.05, .95, .85, 1.1][f]; F.z = azt; F.step(dt); }
      const W = _pw.copy(P0.p), E = _pe.copy(P0.e); _pr.set(0, 0, 0); for (let i = 1; i < PN.length; i++) { const k = clamp(arms.x[i], -.08, 1.05); W.addScaledVector(P[i].dp, k); E.addScaledVector(P[i].de, k); _pr.addScaledVector(P[i].dr, k); } const idle = clamp(arms.x[0], 0, 1);
      W.z -= (.5 + .5 * st) * .13 * wc * idle; W.x += hh * .03 * wc * idle; W.y += hh * .05 * wc * idle + br * .008 + arms.x[1] * (Math.sin(t * 2.3) * .012 + talk * .03); _pr.x += st * .2 * wc * idle * fw + br * .03; _pr.z += Math.sin(t * 1.9) * .05 * arms.x[1]; _qh.copy(P0.q).multiply(expQ(_pr, _q)).premultiply(T.chest); _hd.set(0, 0, -1).applyQuaternion(_qh); _qh.multiply(restInv.R); solve(LR, toModel(W), toModel(E), B.upR, B.foR, B.haR, _qh);
      for (let f = 0; f < 4; f++) { for (let k = 0; k < 3; k++) { let q = P0.g[f * 3 + k]; for (let n = 1; n < PN.length; n++) q += (P[n].g[f * 3 + k] - P0.g[f * 3 + k]) * clamp(fings[f].x[n], -.1, 1.1); fg[f * 3 + k] = q + (k ? Math.sin(t * (1.3 + f * .2) + f * 1.9 + k) * 3 * (1 + on) : 0); } bend('R', f, fg[f * 3], fg[f * 3 + 1], fg[f * 3 + 2]); }
      { const V = own.uTor.value, rs = B.root, sc = v => v.sub(rs.position).applyQuaternion(_q3.copy(rs.quaternion).invert()).multiply(rs.scale).applyQuaternion(rs.quaternion).add(rs.position); V[0].set(0, .90, 0); toModel(V[0]); sc(V[0]); V[1].set(0, 1.28, 0); toModel(V[1]); sc(V[1]); }
      // left hand conducts the floating book
      const lk = clamp(armsL.x[0], 0, 1), lb = 1 - lk, lf = lis(on * .8 + cK) * lk; W.set(-.610 - lf * .01, .945 + lf * .05 + (Math.sin(t * 1.3) * .016 + hh * .03 * wc) * lk, -.270 - lf * .03); E.copy(PL0.e); const care = extra === 4 || extra === 5 ? .20 : 1; _pr.set(0, 0, 0); // do not shake off the guest
      for (let i = 1; i < PNL.length; i++) { const k = clamp(armsL.x[i], -.08, 1.05) * care; W.addScaledVector(PL[i].dp, k); E.addScaledVector(PL[i].de, k); _pr.addScaledVector(PL[i].dr, k); } _qh.copy(PL0.q).multiply(expQ(_pr, _q)); if (lf > 0) _qh.slerp(LQ2, clamp(lf, 0, 1)); rotv(Math.sin(t * 1.3 + .8) * .08, 0, Math.sin(t * .9) * .06, _q); _qh.multiply(_q).premultiply(T.chest); _hl.set(0, 0, -1).applyQuaternion(_qh); _qh.multiply(restInv.L); solve(LL, toModel(W), toModel(E), B.upL, B.foL, B.haL, _qh);
      for (let f = 0; f < 4; f++) { let a = 0, b = 0, c = 0; for (let n = 0; n < PNL.length; n++) { const k = clamp(armsL.x[n], -.05, 1.05), g_ = PL[n].g; a += g_[f * 3] * k; b += g_[f * 3 + 1] * k; c += g_[f * 3 + 2] * k; } bend('L', f, a, b + 6 * Math.sin(t * 1.6 + f * .7) - lf * 10, c - lf * 6); }
      bookS.t[0] = clamp(-vx * .020 - ax * .006 + turn * .018, -.10, .10); bookS.t[1] = Math.sin(t * 1.25) * .028 - cK * .04 * lk - mood * .26 + jump * .5; bookS.t[2] = clamp(vz * .020 + az * .006, -.06, .14); bookS.step(dt); B.book.position.copy(rest[BI.book]); B.book.position.x += Math.min(.04, bookS.x[0]) - .035; B.book.position.y += bookS.x[1] + .03; B.book.position.z += bookS.x[2]; bkA += ((wl > 0 && care === 1 || lb > .2 ? 1 : 0) - bkA) * Math.min(1, dt * (wl > 0 ? 24 : 5)); B.book.position.x -= .40 * bkA; B.book.position.y += .05 * bkA; B.book.position.z += .56 * bkA; // the book floats out of the way of a busy hand
      _q1.setFromAxisAngle(_y.set(0, 1, 0), .82 + Math.sin(t * .7) * .06 + bookS.v[0] * .12); _q2.setFromAxisAngle(_x.set(1, 0, 0), -.52 + Math.sin(t * 1.1) * .05 + cK * .2); B.book.quaternion.copy(_q1).multiply(_q2); rotv(0, 0, Math.sin(t * .9 + 1) * .05, _q); B.book.quaternion.multiply(_q);
      // trailing things: every chain leans with the wind, lags behind speed, turns and hops
      const gs = gu * (.75 + .25 * Math.sin(t * 2.7)), dz = vz * .030 + az * .004, dx = -vx * .030 - ax * .004, vy = hop.v[0]; // dz>0: pushed backwards
      for (let i = 0; i < 3; i++) { const c = chain[i], k = [.045, .11, .22][i]; c.t[0] = (wz * gs * .9 + dz * 1.6) * k * 1.3 + Math.sin(t * 2.1 - i * .9) * .012 * (1 + i) * (.5 + gu) - vy * .03 * (i + 1) - hp * .25 * i * .5 - mood * [.06, .16, .34][i] + fly_ * [.03, .10, .20][i]; c.t[1] = -(wx * gs * .9 + dx * 1.6 - turn * .10) * k * 1.3 + Math.sin(t * 1.6 - i * 1.1 + 2) * .014 * (1 + i) * (.5 + gu); c.step(dt); const m = [.10, .24, .48][i]; rotv(clamp(c.x[0], -m, m), 0, clamp(c.x[1], -m, m), B['hat' + (i + 1)].quaternion); }
      for (let i = 0; i < 2; i++) { const b = bd[i]; b.t[0] = Math.max(0, -wz * gs * .10 - dz * .9 + .01) + Math.sin(t * 1.9 - i) * .012 + (i ? 0 : talk * .07 * (.6 + .4 * Math.sin(t * 15))) + vy * .02; b.t[1] = (wx * gs * .10 + dx * .8 - turn * .05) * (1 + i * .5) + Math.sin(t * 1.4 - i * .8) * .015; b.step(dt); rotv(clamp(b.x[0], i ? -.03 : -.015, .30) - (i ? 0 : Math.min(hp, 0) * 1.7 + Math.max(hp, 0) * .70), 0, clamp(b.x[1], -.045, .045) - (i ? 0 : hr * .7), i ? B.beard2.quaternion : B.beard1.quaternion); }
      for (let i = 0; i < 2; i++) { const b = tail[i]; b.t[0] = -(Math.max(0, wz) * gs * .30 + Math.max(0, dz) * 1.2) - Math.sin(t * 2. - i) * .035 * (.5 + gu) - vy * .05 + Math.max(0, hp) * .3; b.t[1] = (wx * gs * .30 + dx - turn * .10) + Math.sin(t * 1.5 - i) * .04; b.step(dt); rotv(clamp(b.x[0], -.45, .05), clamp(b.x[1], -.35, .35), 0, i ? B.tail2.quaternion : B.tail1.quaternion); }
      // ears and jester tails
      for (let i = 0; i < 4; i++) { const e = ear[i], tip = i % 2, sd = i < 2 ? 1 : -1, k = tip ? .24 : .10, q = t * 2.2 + sd * .8 - tip * 1.1; e.t[0] = (wz * gs * .9 + dz * 1.8) * k * 1.2 + Math.sin(q) * .016 * (1 + tip) * (.5 + gu) - vy * .035 * (1 + tip) - hp * .2 * tip; e.t[1] = -(wx * gs * .9 + dx * 1.8 - turn * .10) * k * 1.2 + Math.sin(q * .8 + 2) * .018 * (1 + tip) * (.5 + gu) + sd * vy * .03 - sd * on * .05 - sd * mood * [.07, .24][tip]; e.t[0] += fly_ * [.05, .18][tip] - mood * .05; if (Math.sin(t * .9 + sd * 2 + seed) > .985) e.v[1] += sd * 7 * dt; e.step(dt); const m = tip ? .30 : .11; rotv(clamp(e.x[0], -m, m), 0, clamp(e.x[1], -m, m), B['ear' + (tip + 1) + (sd > 0 ? 'R' : 'L')].quaternion); }
      // scarf tails fly behind: they rise with speed and wind and follow every turn
      if (scarf) for (let i = 0; i < 3; i++) { const c = sc[i], k = [.35, .7, 1][i]; c.t[0] = .05 - (Math.max(0, wz) * gs * .26 + Math.max(0, vz) * .030 + gu * .04) * k + Math.sin(t * 3.1 - i * 1.2) * .050 * k * (.5 + gu) + vy * .05; c.t[1] = (wx * gs * .30 - vx * .030 - turn * .07) * k + Math.sin(t * 2.3 - i * 1.1 + 1) * .060 * k * (.5 + gu); c.step(dt); rotv(clamp(c.x[0], [-.12, -.18, -.25][i], [-.01, .02, .05][i]), clamp(c.x[1], -[.14, .24, .34][i], [.14, .24, .34][i]), 0, B['sc' + (i + 1)].quaternion); }
      // the guest on the shoulder keeps its balance, looks around and hops
      own.uPad.value = extra === 4 || extra === 5 ? 1 : 0;
      if (extra > 3) { const P_ = B.pet, H_ = B.petH; if ((petT -= dt) < 0) { petT = extra === 4 ? .7 + Math.random() * 2.6 : 1.2 + Math.random() * 3; petY = extra === 4 ? (Math.random() < .25 ? 0 : (Math.random() - .5) * 2.5) : (Math.random() - .5) * .5; petR = extra === 4 ? (Math.random() - .5) * .55 : 0; if (Math.random() < (extra === 5 ? .45 : .18) && extra < 6) petHop.v[0] += .55; } if (on && extra < 6) petY = .35 * Math.sin(t * .8); if (vy < -1.5) petHop.v[0] += dt * 9; petHop.step(dt); const hop_ = Math.max(0, petHop.x[0]), sq_ = clamp(1 - petHop.v[0] * .05 - Math.max(0, -petHop.x[0]) * 1.5, .86, 1.10);
        if (extra < 6) { pet.t[0] = clamp(-lean * .5, -.10, .10); pet.t[1] = clamp(-roll * .5 - turn * .012, -.10, .10) + .03; pet.t[2] = petY; pet.t[3] = petR; pet.step(dt); P_.position.set(PETP.x, PETP.y + hop_, PETP.z); rotv(clamp(pet.x[0], -.13, .13), 0, clamp(pet.x[1], -.10, .13), P_.quaternion); P_.scale.set(2 - sq_, sq_ + Math.sin(t * 2.6) * .012, 2 - sq_);
          if (extra === 4) { _q1.setFromAxisAngle(_y.set(0, 1, 0), clamp(pet.x[2], -1.45, 1.45)); rotv(Math.sin(t * 5.1) * .02, 0, clamp(pet.x[3], -.30, .30), _q2); H_.quaternion.copy(_q1).multiply(_q2); H_.scale.setScalar(1); } else { H_.quaternion.identity(); const c = .5 + .5 * Math.sin(t * 7.5) * smooth(-.2, .5, Math.sin(t * .8 + seed)); H_.scale.set(.92 + .20 * c, .96 + .10 * c, .96 + .22 * c); } H_.position.copy(rest[BI.petH]); if (extra === 5) { H_.position.y += (H_.scale.y - 1) * .088; H_.position.z += (H_.scale.z - 1) * .054; } }
        else { pet.t[0] = (wz * gs * .9 + dz * 1.6) * .10 - vy * .05; pet.t[1] = -(wx * gs * .9 + dx * 1.6 - turn * .1) * .10; pet.step(dt); P_.position.set(PETP.x, PETP.y, PETP.z); P_.quaternion.identity(); P_.scale.setScalar(1); rotv(clamp(pet.x[0] + Math.sin(t * 2.1) * .03, -.14, .14), 0, clamp(pet.x[1] + Math.sin(t * 1.7 + 1) * .03, -.14, .14), H_.quaternion); H_.position.copy(rest[BI.petH]); H_.scale.setScalar(1); } }
      if ((petB -= dt) < -.12) petB = Math.random() < .25 ? .1 : 1.2 + Math.random() * 4; own.uBlink.value = petB < 0 ? 1 : 0;
      // charms circle the wizard, trail behind when he runs and climb over his hand and his book
      if (charm) { trail.t[0] = -vx * .05 - ax * .01; trail.t[1] = -vz * .05 - az * .01; trail.t[2] = -hop.v[0] * .03; trail.step(dt); orbA += dt * (.34 + .9 * on + 1.5 * cK) * (charm === 4 ? 1.7 : 1); _a.set(0, .34, 0).applyQuaternion(T.chest).add(chestP); const hx = clamp(_a.x + trail.x[0], -.4, .4), hz = clamp(_a.z + trail.x[1], -.4, .4), ox = _a.x, oz = _a.z, A = own.uArm.value;
        _ob[0].copy(A[2]).addScaledVector(_hd, .11); _ob[1].copy(A[5]).addScaledVector(_hl, .11); _ob[2].copy(B.book.position).applyQuaternion(R.quaternion).multiply(R.scale).add(R.position);
        for (let i = 0; i < 5; i++) { const b = B['c' + i], a = orbA + i * 1.2566 + .22 * Math.sin(t * .5 + i * 2), rr = 1.20 + .09 * Math.sin(t * .7 + i * 1.9); let x = hx + Math.sin(a) * rr, z = hz - Math.cos(a) * rr; const d = Math.hypot(x - ox, z - oz), f = Math.max(1, 1.12 / d); x = ox + (x - ox) * f; z = oz + (z - oz) * f; let y = 1.78 + .25 * Math.sin(t * .55 + i * 2.5) + .10 * on + trail.x[2], lo = 0; const y0 = y; for (const o of _ob) { const h = Math.hypot(x - o.x, z - o.z); if (h < .56 && o.y + .9 > y) { y = Math.max(y, o.y + Math.sqrt(.3136 - h * h)); } if (h < .36) lo = Math.max(lo, o.y + Math.sqrt(.1296 - h * h)); } if (ob0) orb.x[i] = y; orb.t[i] = y; _oy[i] = lo; b.position.set(x, 0, z); const fc = charm === 4 || charm === 3 ? Math.PI / 2 : 0; _e.set(0, 0, 0); _q1.setFromAxisAngle(_y.set(0, 1, 0), fc ? -a - fc + Math.sin(t * .9 + i) * .2 : charm === 2 ? Math.sin(t * .8 + i * 2) * .9 + (i ? 0 : 0) : t * (.5 + i * .13) + i); rotv(Math.sin(t * .8 + i * 1.3) * (fc ? .18 : .30), 0, fc ? -.25 + Math.sin(t * 1.1 + i) * .15 : Math.sin(t * .7 + i) * .25, _q2); b.quaternion.copy(_q1).multiply(_q2); const s_ = charm === 3 ? .85 + .25 * Math.sin(t * 3.3 + i * 2.1) : 1; b.scale.setScalar(s_); }
        orb.step(dt); ob0 = false; for (let i = 0; i < 5; i++) { const p = B['c' + i].position; p.y = Math.max(orb.x[i], _oy[i]); p.sub(R.position).divide(_d.copy(R.scale)).applyQuaternion(_q3.copy(R.quaternion).invert()); B['c' + i].quaternion.premultiply(_q3); } } else ob0 = true;
      sway.t[0] = clamp(dx * 1.1, -.15, .15); sway.t[1] = clamp(dz * 1.0, -.15, .15) + fly_ * (.17 + .03 * Math.sin(t * 3.3)); sway.step(dt); own.uSway.value.set(clamp(sway.x[0], -.2, .2), 0, clamp(sway.x[1], -.2, .26)); swing.t[0] = clamp(dx * .8 - turn * .01, -.09, .09); swing.t[1] = clamp(dz * .8, -.09, .09); swing.step(dt); own.uSwing.value.set(clamp(swing.x[0], -.11, .11), 0, clamp(swing.x[1], -.11, .11)); lift.t[0] = fly_ * .05 + (act === 'self' ? cK * .03 : 0) + .05 * Math.max(0, wk - .6) + (gnd ? 0 : .07) + cK * .05 + .07 * clamp(arms.x[4] + arms.x[2] + arms.x[iR.throwB] + arms.x[iR.cheer] + arms.x[iR.fist] + arms.x[iR.wide] * .5, 0, 1) - .03 * clamp(arms.x[iR.skyUp], 0, 1); lift.v[0] += Math.max(0, -vy) * dt * .25; lift.step(dt); own.uLiftK.value = clamp(lift.x[0], 0, .14); own.uDroop.value = .018 + clamp(vy, -1, 1) * .006;
      // eyes: drawn on the head, carried through the body shape
      _m.identity(); for (const k of HEADCH) { const b = B[k]; b.updateMatrix(); _m.multiply(b.matrix); } _m.multiply(EYEM); shaped(_m, eyes.matrix); eyes.matrixWorldNeedsUpdate = true;
      if ((blink -= dt) < -.14) blink = Math.random() < .2 ? .12 : 1.8 + Math.random() * 3.2; const bl = blink < 0 ? Math.abs(blink + .07) / .07 : 1; lidS.t[0] = 1 - mood * .45 + on * .22 + (act && actT < .25 ? .1 : 0) - cK * .25 + talk * .10 * Math.sin(t * 13); lidS.t[1] = act ? .85 : 0; lidS.t[2] = act ? .55 : talk * .35; lidS.step(dt); eo.uLid.value.set(Math.max(.04, lidS.x[0] * clamp(bl, .05, 1)), clamp(lidS.x[1], 0, 1), clamp(lidS.x[2], 0, 1), 0); eo.uLook.value.set(-clamp(hy * .05 + tw * .03, -.016, .016) * 1, clamp((pitch - hp) * .030, -.024, .024), 0, 0);
      glow.t[0] = on * (.45 + .75 * talk) + .10 + .05 * Math.sin(t * 1.9); glow.step(dt); castGlow *= Math.exp(-dt * 2.4); own.uGlow.value = glow.x[0] + castGlow; own.uPage.value = .16 + .8 * glow.x[0] + castGlow * 1.2; eyeB = (.85 + .5 * glow.x[0] + castGlow * .8) * (1 - .35 * mood); own.uGlow.value = Math.max(0, own.uGlow.value);
      // flying tips the whole figure round its belt, so nothing can slide into anything else
      tilt.t[0] = -fly_ * clamp(.20 + Math.max(0, vz) * .050, .12, .86) + fly_ * clamp(-vz * .03, 0, .25); tilt.t[1] = fly_ * clamp(-vx * .045 - turn * .05, -.5, .5); tilt.step(dt); inner.rotation.set(clamp(tilt.x[0], -1, .4), spin, clamp(tilt.x[1], -.6, .6)); inner.position.set(0, 1, 0).sub(_a.set(0, 1, 0).applyEuler(inner.rotation)); if (fly_ > 0) inner.position.y += fly_ * .05 * Math.sin(t * 1.9 + seed);
      showFx(D); rig.updateMatrixWorld(true); moved = true;
    }
    let ob0 = true; const _ob = [Z(), Z(), Z()], _oy = [0, 0, 0, 0, 0], _hd = Z(), _hl = Z(), PETP = rest[BI.pet].clone(), lis = x => clamp(x, 0, 1); function bend(sd, f, sp, a, b) { let n = FN[f * 2] + sd, x = flex[n]; _q.setFromAxisAngle(x[0], -a * DEG); _q1.setFromAxisAngle(x[1], sp * DEG * (sd === 'R' ? 1 : 1)); B[n].quaternion.copy(_q1).multiply(_q); n = FN[f * 2 + 1] + sd; B[n].quaternion.setFromAxisAngle(flex[n][0], -b * DEG); }
    const shape3 = v => { const q = own.uShp.value, k = sS(q, v.y); v.set(v.x * k, sY(q, own.uShk.value, v.y), v.z * k); return v; };
    function shaped(m, out) { const q = own.uShp.value, K = own.uShk.value, e = m.elements, x = e[12], y = e[13], z = e[14], k = sS(q, y), dk = (sS(q, y + .01) - sS(q, y - .01)) * 50, dy = (sY(q, K, y + .01) - sY(q, K, y - .01)) * 50; _j.set(k, dk * x, 0, 0, 0, dy, 0, 0, 0, dk * z, k, 0, 0, 0, 0, 1); out.multiplyMatrices(_j, m); const o = out.elements; o[12] = x * k; o[13] = sY(q, K, y); o[14] = z * k; return out; }
    const world_ = v => { inner.updateWorldMatrix(true, false); return shape3(v).applyMatrix4(inner.matrixWorld); };
    setLook(look); update(1 / 60, {});
    return { group, setLook, update, bones: B, own, sk, fx, cast(kind) { act = TL[kind] ? kind : 'fire'; actT = 0; castGlow = 1.3; }, emote(name) { name = name === 'cheer' || name === 'sad' ? name : 'none'; if (name !== emo) { emo = name; emT = Math.random() * .4; beat = -1; } },
      palm(out) { return world_(out.copy(PALM).applyMatrix4(B.haR.matrixWorld)); }, head(out) { return world_(out.set(0, .17, -.15).applyMatrix4(B.head.matrixWorld)); },
      top() { inner.updateWorldMatrix(true, false); const P = AT.position.array, S = AT.skinIndex.array, W = AT.skinWeight.array; let y = -9; for (const v of TOPV[hatI]) { _w3.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = W[v * 4 + k] / 255; if (w) { const b = S[v * 4 + k]; _w3.addScaledVector(_wd.set(P[v * 4] * 1e-4 - H[b].x, P[v * 4 + 1] * 1e-4 - H[b].y, P[v * 4 + 2] * 1e-4 - H[b].z).applyMatrix4(bones[b].matrixWorld), w); } } y = Math.max(y, shape3(_w3).applyMatrix4(inner.matrixWorld).y); } return y; }, dispose() { cm.dispose(); cx.dispose(); em.dispose(); blobM.dispose(); sk.dispose(); } };
  }
  const HEADCH = ['root', 'spine', 'chest', 'head'], EYEM = new THREE.Matrix4().makeTranslation(0, 1.672 - H[BI.head].y, -.178), _j = new THREE.Matrix4();
  // highest points of each hat, one per bone that carries it, found in the mesh itself
  const TOPV = OPTIONS.hat.map((_, h) => { const [a, k] = g.parts['hat' + h], m = new Map(), P = AT.position.array, S = AT.skinIndex.array; let hi = 0; for (let i = a; i < a + k; i++) hi = Math.max(hi, P[IDX[i] * 4 + 1]); for (let i = a; i < a + k; i++) { const v = IDX[i], y = P[v * 4 + 1], b = S[v * 4]; if (y > hi - 4500 && (!m.has(b) || y > P[m.get(b) * 4 + 1])) m.set(b, v); } return [...m.values()]; });
  const FN = []; for (let f = 0; f < 4; f++) for (let j = 0; j < 2; j++) FN.push(`g${f}${j}`); const _pw = new V3(), _pe = new V3(), _pr = new V3(), _qh = new Q4();
  // posed vertices on the CPU, for the intersection test
  const _rp = new V3();
  api._posed = (a, ranges) => { const M = a.sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, a.sk.boneInverses[i])), P = AT.position.array, mo = AT.mot.array, si = AT.skinIndex.array, sw = AT.skinWeight.array, id = AT.ids.array, o = new Float32Array(n * 3), f = [0, 0, 0], p = new V3(), q = new V3(), u = a.own, sh = u.uShp.value, N = u.uSwing.value, T = u.uT.value;
    for (const [lo, hi] of ranges || [[0, n]]) for (let i = lo; i < hi; i++) { const x = P[i * 4] * 1e-4, y = P[i * 4 + 1] * 1e-4, z = P[i * 4 + 2] * 1e-4, k4 = id[i * 4 + 3]; q.set(0, 0, 0); _rp.set(x, y, z); const tk = k4 === 1 ? tuck(_rp, u.uPad.value) : 0; for (let k = 0; k < 4; k++) { const w = sw[i * 4 + k] / 255; if (w) q.addScaledVector(p.copy(_rp).applyMatrix4(M[si[i * 4 + k]]), w); }
      if (k4 === 3) { const m = mo[i * 4 + 3] / 255; f[0] = f[2] = 0; f[1] = m * .085 * Math.sin(T * (7.5 + (m <= .52 ? 6 : 0)) + Math.floor(x * 2.8) * 1.7); } else if (k4 === 4) { const m = mo[i * 4 + 3] / 255, g2 = m * m; f[0] = N.x * .5 * g2 + .01 * g2 * Math.sin(T * 9 + x * 20); f[1] = .014 * m * Math.sin(T * 13 + z * 30); f[2] = N.z * .5 * g2 + .01 * g2 * Math.cos(T * 7 + x * 16); } else field(x, y, z, mo[i * 4] / 255, mo[i * 4 + 1] / 255, mo[i * 4 + 2] / 255, mo[i * 4 + 3] / 255, u, f);
      f[0] = f[0] * (1 - tk) + q.x; f[1] = f[1] * (1 - tk) + q.y; f[2] = f[2] * (1 - tk) + q.z; if (k4 === 1) { const a0 = f[0], a1 = f[1], a2 = f[2]; restOn(f, y, u); f[0] += (a0 - f[0]) * tk; f[1] += (a1 - f[1]) * tk; f[2] += (a2 - f[2]) * tk; } const k = sS(sh, f[1]); o[i * 3] = f[0] * k; o[i * 3 + 1] = sY(sh, u.uShk.value, f[1]); o[i * 3 + 2] = f[2] * k; } return o; };
  { const w = make(OLD); w.fx.ghost = .5; w.update(1e-3, {}); warm = w.group; } // the effects shader compiles in the background after the first drawn frame
  api._parts = g.parts; api._idx = IDX;
  return api;
}
