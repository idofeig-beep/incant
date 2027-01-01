// How everything on the map is shaped and lit on the graphics card.
// Colours per material, in the order of M in tools/map/kit.mjs: two ends of a range, surface layer, texture size, roughness, how well it burns
const MATS = [
  ['.235,.205,.150', '.430,.385,.290', 0, .62, .9, 0],   // 0 castle stone
  ['.100,.112,.140', '.225,.235,.262', 7, .9, .7, 0],   // 1 slate and tower stone
  ['.085,.072,.052', '.140,.120,.088', 0, .9, 1., 0],   // 2 filling
  ['.150,.085,.040', '.300,.185,.095', 1, .8, .8, 1],   // 3 beams
  ['.016,.013,.012', '.060,.046,.038', 1, .9, .75, 1],  // 4 charred wood
  ['.200,.125,.065', '.360,.245,.135', 1, .9, .8, 1],   // 5 planks
  ['.270,.185,.070', '.520,.390,.165', 2, 1.1, 1., 1],  // 6 thatch
  ['.380,.265,.090', '.620,.470,.185', 2, 1.3, 1., 1],  // 7 hay
  ['.420,.350,.235', '.660,.580,.430', 3, .55, .95, 0],  // 8 plaster
  ['.060,.050,.175', '.145,.105,.330', 7, 1.4, .55, 1], // 9 roof shingles, dyed like a wizard's hat
  ['.060,.060,.066', '.140,.135,.130', 5, 2.2, .38, 0], // 10 iron
  ['.420,.235,.050', '.860,.560,.160', 5, 2.4, .28, 0], // 11 brass
  ['.100,.160,.200', '.900,.480,.120', 5, 1., .12, 0],  // 12 glass
  ['.050,.082,.018', '.150,.175,.045', 4, 1.2, 1., 1],  // 13 moss
  ['.300,.050,.045', '.640,.560,.440', 6, 2.2, .95, 1], // 14 cloth, from red over blue to linen
  ['.170,.150,.118', '.360,.325,.255', 0, .75, .85, 0], // 15 paving
  ['.900,.500,.180', '1.00,.800,.450', 5, 1., 1., 0],   // 16 glowing
  ['.500,.500,.500', '.500,.500,.500', 6, 3., .6, 1],   // 17 painted things, colour from a row of sixteen
  ['.090,.066,.045', '.210,.160,.110', 4, .9, .95, 1],  // 18 bark
  ['.560,.480,.350', '.860,.790,.640', 3, 1.8, .5, 0],  // 19 bone, wax, paper
  ['.100,.300,.420', '.420,.220,.640', 5, .7, .1, 0],   // 20 crystal
  ['.330,.150,.075', '.560,.330,.190', 3, 1.6, .6, 0],  // 21 clay
  ['.300,.170,.110', '.520,.325,.215', 0, .62, .9, 0],  // 22 the second castle's stone, baked red by the fire
  ['.230,.062,.028', '.470,.170,.070', 7, .9, .75, 0],  // 23 its roof tiles
  ['.190,.130,.095', '.380,.275,.205', 0, .75, .85, 0], // 24 its paving
];
const PAINT = ['.42,.055,.045', '.050,.10,.30', '.055,.20,.085', '.70,.44,.10', '.40,.19,.07', '.145,.055,.185', '.10,.27,.30', '.62,.55,.42', '.09,.06,.05', '.55,.20,.05', '.16,.22,.10', '.48,.32,.30', '.03,.045,.12', '.72,.62,.30', '.26,.12,.05', '.55,.55,.52'];
const list = (n, t, f) => `const ${t} ${n}[${MATS.length}]=${t}[](${MATS.map(f).join(',')});`, v3 = s => `vec3(${s})`, fl = v => Number(v).toFixed(3);
export const TABLES = `${list('MA', 'vec3', m => v3(m[0]))}\n${list('MB', 'vec3', m => v3(m[1]))}\n${list('MS', 'vec4', m => `vec4(${fl(m[2])},${fl(m[3])},${fl(m[4])},${fl(m[5])})`)}\nconst vec3 PAINT[16]=vec3[](${PAINT.map(v3).join(',')});`;

// state of every piece, one column each. rows: 0 times of the first crack, the second crack, the end, damage | 1 where the last blow came from, its strength | 2 fire: where, how far | 3 when it caught fire, char, frost, bloom | 4 frost and bloom: where, how far | 5 when it was last hit, how hard, -, kind of the last effect | 6 foot and how it goes down
export const STATE = /* glsl */`
uniform highp sampler2D uPS; uniform vec4 uMov[16]; uniform vec4 uMovA[16];
vec4 ps(int id,int row){ return texelFetch(uPS,ivec2(id,row),0); }
vec3 qrot(vec4 q,vec3 v){ vec3 t=2.*cross(q.xyz,v); return v+q.w*t+cross(q.xyz,t); }
vec4 qmul(vec4 a,vec4 b){ return vec4(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz)); }
vec4 qax(vec3 a,float t){ return vec4(a*sin(t*.5),cos(t*.5)); }
float h11(float n){ return fract(sin(n*12.9898)*43758.5453); }
vec3 h31(float n){ return fract(sin(vec3(n,n+1.37,n+2.91)*vec3(12.9898,78.233,37.719))*43758.5453); }
// something tall goes over: away from the blow, faster and faster, one small bounce, and sinks when it is over
void topple(int id,vec4 foot,inout vec3 p,inout vec3 n,out float gone){ gone=0.; vec4 s0=ps(id,0); float T=uTime-s0.z; if(s0.z<=0.||T<0.) return; vec4 b=ps(id,1); vec2 d=foot.xz-b.xy; d=dot(d,d)<1e-4?vec2(1.,0.):normalize(d); vec3 ax=vec3(d.y,0.,-d.x); float k=clamp(T/foot.w,0.,1.), a=1.52*pow(k,2.6); float t2=T-foot.w; if(t2>0.) a-=.10*abs(sin(t2*7.))*exp(-t2*4.); vec4 q=qax(ax,a); p=foot.xyz+qrot(q,p-foot.xyz); n=qrot(q,n); float sink=smoothstep(5.,9.,T); p.y-=sink*1.6; gone=sink; if(T>9.) gone=2.; }
void mover(int m,inout vec3 p,inout vec3 n,inout vec4 q){ vec4 a=uMov[m]; vec4 r=qax(uMovA[m].xyz,a.w); p=a.xyz+qrot(r,p-a.xyz); n=qrot(r,n); q=qmul(r,q); }
`;
// fragment side: one surface for stone, wood, straw, cloth and metal
export const SURFACE = (lite) => /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uTex; uniform vec4 uSkyK;
${TABLES}
vec3 tangentTex(int layer,float size,vec3 L,vec3 Nl,float seed,out vec4 tx){ // projects along the strongest local axis; the slopes are taken before choosing, so edges do not smear
  vec3 a=abs(Nl); vec3 dx=dFdx(L)*size, dy=dFdy(L)*size; vec3 p=L*size; vec2 uv,gx,gy; vec3 N; vec2 off=vec2(fract(seed*7.13),fract(seed*3.71));
  if(a.z>=a.x&&a.z>=a.y){ uv=p.xy; gx=dx.xy; gy=dy.xy; } else if(a.y>=a.x){ uv=p.xz; gx=dx.xz; gy=dy.xz; } else { uv=p.zy; gx=dx.zy; gy=dy.zy; }
  tx=textureGrad(uTex,vec3(uv+off,float(layer)),gx,gy); vec2 t=(tx.rg-.5)*(layer==0?1.15:layer==5?.7:layer==1?1.15:layer==3?.75:1.6); float fl=a.z>=a.x&&a.z>=a.y?0.:a.y>=a.x?1.:2.; N=Nl; if(fl<.5) N.xy+=t; else if(fl<1.5) N.xz+=t; else N.zy+=t; return normalize(N); }
vec3 skyLook(vec3 r){ return mix(hazeColor(r),uAmb*1.15,smoothstep(.0,.5,r.y)); }
// everything a surface gives back. wet darkens and shines
vec3 lit(vec3 alb,vec3 N,vec3 V,vec3 P,float ao,float rough,float metal,float thin,float sun){
  float nl=dot(N,uSunDir); vec3 sunC=uSunCol*sun; float up=N.y*.5+.5; vec3 amb=uAmb*(.50+.50*up)*ao+uSunCol*(.050+.035*(1.-up))*min(1.,ao*1.3)*(1.-uNight*.6)+uAmb*(.115+.20*uNight);
  vec3 c=alb*(amb+sunC*max(nl,0.)*.86); if(thin>0.) c+=alb*sunC*thin*(max(-nl,0.)*.75+.12);
  vec3 H=normalize(uSunDir-V+1e-4); float pw=mix(90.,6.,rough); float sp=pow(clamp(dot(N,H),0.,1.),pw)*(1.-rough)*(1.1-rough); float fr=pow(clamp(1.+dot(V,N),0.,1.),4.);
  vec3 sc=mix(vec3(.05),alb*1.3,metal); c=mix(c,c*.35,metal); c+=sc*sunC*sp*(nl>0.?4.:0.)+skyLook(reflect(V,N))*sc*(1.-rough*.85)*ao*(metal+.5*fr)*1.1; c+=alb*uAmb*fr*.22*ao;
  c+=alb*(spellLight(P,N)*2.4+uFlash*vec3(3.,3.6,5.)*(.25+.75*ao)); c+=alb*lampLight(P,N,.25)*(metal>.5?1.6:1.); return c; }
`;
// bricks: a unit box of 24 corners, everything else per brick
export const BRICK_V = (C, lite) => /* glsl */`
${C}
${STATE}
uniform mat4 viewMatrix,projectionMatrix; uniform vec2 uLod;   // where the bevels melt away
in vec3 position; in vec3 face; in vec3 iPos; in vec4 iQ,iH,iF,iM,iA,iB; in vec2 iId;
out vec3 vP,vL,vN,vW; flat out vec4 vQ,vM,vF1,vF2; out vec2 vA; flat out vec4 vF3; out vec3 vR;
void main(){ int id=int(iId.x+.5), mat=int(iM.x*255.+.5), bits=int(iM.w*255.+.5), flg=bits>>1, mv=int(iB.w*255.+.5); float seed=iId.y/65535.; bool isCore=mat==2;
  vec4 s0=ps(id,0); float lo=iB.z; float ts=lo<.10?s0.x:lo<.24?s0.y:0.; if(ts<=0.) ts=s0.z; if(mat==2||(flg&1)==1) ts=s0.z; bool loose=ts>0.; float T=uTime-ts;
  vP=vL=vN=vW=vR=vec3(0.); vQ=vM=vF1=vF2=vF3=vec4(0.); vA=vec2(0.);
  if((flg&1)==1&&!loose){ gl_Position=vec4(0.,0.,2.,1.); return; } if(loose&&isCore){ gl_Position=vec4(0.,0.,2.,1.); return; }
  vec3 hs=iH.xyz*6.5535; float bev=iH.w*6.5535, bx=iF.x*.255, wob=iM.z*.1275; vec3 h3=h31(seed*91.7+.31); float d=distance(iPos,uCam), k=1.-smoothstep(uLod.x,uLod.y,d); bev*=k; bx*=k; if((bits&1)==1){ bev=iH.w*6.5535; }
  vec3 p=position*(hs-vec3(bx,bev,bev)*(1.-abs(face))); vec3 n=face;
  if(wob>0.) p+=(h31(dot(position,vec3(1.,3.,9.))*.37+seed*57.)-.5)*2.*wob*k;
  if((bits&1)==1&&abs(face.x)<.5) n=normalize(vec3(0.,p.y/hs.y,p.z/hs.z));
  vL=p; float ta=iF.y*3.984, tb=iF.z*3.984, tc=iF.w*3.984; p.yz*=mix(1.,ta,clamp(p.x/hs.x*.5+.5,0.,1.)); p.x*=mix(1.,tb,clamp(p.y/hs.y*.5+.5,0.,1.))*2./(1.+tb); p.x*=mix(1.,tc,clamp(p.z/hs.z*.5+.5,0.,1.))*2./(1.+tc);
  vec4 q=normalize(iQ); vec3 c=iPos; vW=c+qrot(q,p); vR=qrot(q,n); float gone=1., air=0.;
  if(loose){ float r1=fract(seed*13.7+.17), r2=fract(seed*29.3+.53), r3=fract(seed*57.1+.91); vec4 s1=ps(id,1); bool full=ts==s0.z; float st=full?clamp(s1.w,.25,1.6):.3; T-=full?r3*.22+.02*distance(c,s1.xyz):r3*.5; 
    if(T>0.){ vec2 fw=qrot(q,vec3(0.,0.,1.)).xz; vec2 dr=c.xz-s1.xz; dr=full&&dot(dr,dr)>.01?normalize(dr):vec2(0.); dr=normalize(dr+fw*(full?.7:1.3)+(vec2(r1,r2)-.5)*1.1+1e-3); vec3 v=vec3(dr.x,0.,dr.y)*(.7+3.6*r1*r1)*st; v.y=(full?(.4+4.2*r2*r2)*st:.4); const float G=12.5;
      float mh=min(hs.x,min(hs.y,hs.z)), g0=terrain(c.xz).x+groundAt(c.xz).w; float Tl=(v.y+sqrt(v.y*v.y+2.*G*max(c.y-g0,.0)))/G; vec2 e=c.xz+v.xz*Tl*1.18; float yg=terrain(e).x+groundAt(e).w+mh*.75; Tl=(v.y+sqrt(v.y*v.y+2.*G*max(c.y-yg,.0)))/G; float tb_=T-Tl; vec3 o=c;
      if(tb_<0.){ o.xz+=v.xz*T; o.y+=v.y*T-.5*G*T*T; o.y=max(o.y,terrain(o.xz).x+mh*.5); } else { float vb=min(3.2,abs(v.y-G*Tl))*.26; o.xz+=v.xz*Tl+v.xz*Tl*.18*(1.-exp(-tb_*5.)); o.y=yg+max(0.,vb*tb_-.5*G*tb_*tb_); }
      vec3 ax=normalize(vec3(r2-.5,r3-.5,r1-.5)+1e-3); vec4 qt=qmul(qax(ax,(2.+7.*r1)*min(T,Tl)*(.5+st)),q); vec4 qr=qax(vec3(0.,1.,0.),r2*6.28); qr=qmul(qr,qax(normalize(vec3(1.,0.,r3)),(r1-.5)*.5)); if(hs.z<=hs.y&&hs.z<=hs.x) qr=qmul(qr,qax(vec3(1.,0.,0.),1.5708)); if(dot(qr,qt)<0.) qr=-qr; q=normalize(mix(qt,qr,smoothstep(-.12,.22,tb_)));
      float keep=(flg&2)!=0?1.:step(fract(seed*101.3+.07),mat==12||mat==6?.0:full?.34:.55); if(keep<.5){ float w=smoothstep(2.6+r1*2.,5.5+r1*2.,tb_); o.y-=w*mh*2.6; gone=1.-step(.999,w); } c=o; air=1.; if(mat==12) gone=min(gone,1.-step(.9,T*2.)); }
  } else { vec4 s5=ps(id,5); float t=uTime-s5.x; if(t<.35&&s5.y>0.){ c+=(h3-.5)*.05*s5.y*exp(-t*9.)*sin(t*70.+h3.x*9.); } if(s0.w>.33&&lo<.5&&(mat<3||mat>21)) { float z=(s0.w-.33)*(.5-lo); c+=qrot(q,vec3((h3.x-.5)*.05,-.02*h3.y,.07*h3.z))*z*2.; q=normalize(qmul(q,qax(vec3(0.,0.,1.),(h3.y-.5)*.16*z))); } }
  if(gone<.5){ gl_Position=vec4(0.,0.,2.,1.); return; }
  vec3 w=c+qrot(q,p), wn=qrot(q,n); vec4 qq=q; if(mv>0&&!loose) mover(mv,w,wn,qq);
  int fi=face.x>.5?0:face.x<-.5?1:face.y>.5?2:face.y<-.5?3:face.z>.5?4:5; float ao=fi<4?iA[fi]:fi==4?iB.x:iB.y; ao=mix(ao,.75,air);
  vP=w; vN=n; vQ=qq; vM=vec4(float(mat),iM.y,seed,float(flg)); vA=vec2(max(ao,.09),step(1.4*max(hs.y,hs.z),hs.x)); vec4 s2=ps(id,2), s3=ps(id,3); vF1=s2; vF2=s3; vF3=vec4(ps(id,4)); if(s0.w>.0) vM.w+=floor(min(s0.w,1.)*63.)*64.;
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;

// what fire, frost, moss and cracks do to a surface. Shared by bricks and meshes
const WEAR = /* glsl */`
void wear(inout vec3 alb,inout vec3 glow,inout float rough,inout float metal,vec3 P,vec3 N,float burns,int mat,vec4 f1,vec4 f2,vec4 f3,float hurt,float tex,float ao){
  vec2 pq=abs(N.y)>.6?P.xz:abs(N.x)>abs(N.z)?P.zy:P.xy; vec4 nz=texture(uNoise,pq/3.1+.13), nf=texture(uNoise,pq/.83);
  float hg=P.y-terrain(P.xz).x;
  // moss: on top of things, in the damp near the ground, more where a healing passed
  float bl=f2.w>0.&&f3.w<0.?f2.w*smoothstep(-f3.w,-f3.w*.45,distance(P,f3.xyz)):0.; float ms=(mat<3||mat==15||mat==6)?smoothstep(.50,.74,nz.g*.46+nf.a*.20+texture(uNoise,pq/.29).g*.13+clamp(N.y,-.2,1.)*.20+.13*(1.-smoothstep(.0,1.5,hg))+bl*.24+(mat==15?-.16:mat==6?-.12:0.)):mat==14||mat==10||mat==11||mat==17?0.:bl*.7*smoothstep(.42,.66,nz.g); ms*=step(.5,float(mat!=12)); alb=mix(alb,mix(vec3(.062,.082,.026),vec3(.170,.178,.062),nf.a*.8+tex*.3-.1)*(1.+bl*.5),ms*.80); rough=mix(rough,1.,ms); metal*=1.-ms;
  // rain marks and grime at the foot
  if(mat<3||mat==8){ alb*=mix(.72,1.,smoothstep(.0,.9,hg+nz.r*.9-.35)); alb*=mix(.84,1.08,texture(uNoise,vec2((pq.x)*.55,pq.y*.09)).r); }
  // the waterline
  float wet=smoothstep(.30,.02,P.y-(${'WLV'})); if(wet>0.){ alb*=mix(1.,.45,wet); rough=mix(rough,.35,wet); }
  // cracks
  if(hurt>.3&&mat!=12){ vec4 k=texture(uTex,vec3(pq/2.6,8.)); float th=mix(.97,.89,smoothstep(.3,.95,hurt)), cr=smoothstep(th,th+.05,k.b); if(hurt>.6) cr=max(cr,smoothstep(.93,.99,k.a)*.8); alb*=1.-.9*cr; alb*=1.+.22*smoothstep(th-.16,th-.02,k.b)*(1.-cr); }
  // frost: first the edges and the tops, then everything
  float fz=f3.w>0.&&f2.z>0.?f2.z*smoothstep(f3.w,f3.w*.55,distance(P,f3.xyz)+(nz.r-.5)*1.4):0.; if(fz>0.){ float k=smoothstep(.95,.35,nf.a*.55+nz.b*.5-clamp(N.y,0.,1.)*.25+(1.-fz)*.9); alb=mix(alb,vec3(.62,.74,.86)*(.75+.5*nf.g),k*.88); rough=mix(rough,.28,k*.8); metal*=1.-k; glow+=uAmb*k*.05; }
  // fire and what it leaves
  if(f1.w>0.){ float q=distance(P,f1.xyz)+(nz.g-.5)*1.6+(nf.a-.5)*.5, t=uTime-f2.x, ch=smoothstep(f1.w,f1.w*.35,q)*f2.y; float c2=ch*(burns>.5?1.:.62); alb=mix(alb,vec3(.014,.011,.010)*(.5+tex*1.4),clamp(c2*1.15,0.,1.)*.96); metal*=1.-ch; if(burns>.5&&t<16.){ float he=exp(-t*.16)*smoothstep(0.,.6,t)*smoothstep(f1.w*1.15,f1.w*.3,q), vein=smoothstep(.055,.0,abs(nf.a-.5)-.02*he)*smoothstep(.34,.66,nz.b+.15*he)+.16*smoothstep(.45,.8,nz.b); glow+=mix(vec3(1.3,.13,.006),vec3(7.,1.7,.13),vein*vein*he)*vein*he*(.75+.25*sin(uTime*6.+P.x*3.+P.y*5.)); } }
}`;
export const BRICK_F = (C, lite, WL) => /* glsl */`
${C}
${SURFACE(lite)}
in vec3 vP,vL,vN,vW; flat in vec4 vQ,vM,vF1,vF2; in vec2 vA; flat in vec4 vF3; in vec3 vR; layout(location=0) out vec4 o;
vec3 qrot(vec4 q,vec3 v){ vec3 t=2.*cross(q.xyz,v); return v+q.w*t+cross(q.xyz,t); }
${WEAR.replace('WLV', WL.toFixed(2))}
void main(){ int mat=int(vM.x+.5), fb=int(vM.w+.5); float hurt=float(fb>>6)/63.; vec4 S=MS[mat]; vec3 Nl=normalize(vN+vec3(0.,0.,1e-5)), V=vP-uCam; float d=length(V); V/=max(d,1e-4); vec4 tx; vec3 Nt=tangentTex(int(S.x+.5),S.y,vL,Nl,vM.z,tx); vec3 N=normalize(qrot(vQ,Nt)), Ng=normalize(qrot(vQ,Nl)); float sh=tx.b*2.;
  vec3 a=abs(Nl); float edge=smoothstep(.02,.20,1.-max(a.x,max(a.y,a.z))), end=step(a.y,a.x)*step(a.z,a.x);
  float tn=clamp(vM.y,0.,1.); vec3 alb=mix(MA[mat],MB[mat],mat==17||mat==12||mat==14?0.:tn), glow=vec3(0.); bool tile=mat==23; mat=mat==22?0:mat==23?1:mat==24?15:mat; // the second castle's stuff behaves like the first one's
  float rough=S.z, metal=mat==10||mat==11?1.:0., thin=0.;
  if(mat==17){ alb=PAINT[int(vM.y*15.99)]; alb=mix(vec3(dot(alb,vec3(.3,.55,.15))),alb,.86)*.92; } else if(mat==14) alb=tn<.15?vec3(.34,.045,.04):tn<.4?vec3(.085,.11,.26):tn<.7?vec3(.20,.24,.11):vec3(.58,.50,.38);
  else if(mat==0){ float w=texture(uNoise,vW.xz/23.+vW.y/31.).r; alb=mix(alb,alb*vec3(1.16,1.0,.76),smoothstep(.45,.7,w)); alb=mix(alb,alb*vec3(.84,.93,1.10),smoothstep(.50,.28,w)*.8); alb*=mix(1.,fract(vM.z*17.3)>.9?.66:1.,.8); }
  else if(mat==1) alb=mix(alb,alb*(fract(vM.z*17.3)>.72?(tile?vec3(.70,.74,.90):vec3(1.16,.96,1.22)):tile?vec3(1.04,1.,.96):vec3(.94,1.02,1.03)),.9);
  else if(mat==3||mat==5||mat==4){ if(end>.5&&vA.y>.5) alb*=.72+.35*sin(length(vL.yz)*190.); }
  else if(mat==6||mat==7){ alb=mix(alb,alb*vec3(.60,.62,.72),smoothstep(.50,.72,texture(uNoise,vW.xz/5.+vW.y/7.).g)*.65); }
  alb*=mat==6||mat==7?mix(.34,1.62,clamp(tx.b,0.,1.)):mat==3||mat==5?mix(.72,1.26,clamp(tx.b,0.,1.)):mix(.60,1.42,clamp(tx.b,0.,1.)); alb*=1.+edge*(mat<4||mat==5||mat==15?.34:.12);
  // joints: the sides of a stone go dark towards the wall
  float ao=clamp(vA.x,0.,1.); ao*=.86+.14*smoothstep(0.,.5,tx.a+.2);
  wear(alb,glow,rough,metal,vW,normalize(vR+vec3(0.,1e-5,0.)),S.w,mat,vF1,vF2,vF3,hurt,tx.b,ao);
  float sun=dot(Ng,uSunDir)>-.15||thin>0.?cloudShade(vP.xz)*sunSoft(vP+Ng*.07):0.; vec3 c;
  if(mat==12){ // leaded panes: daylight slits, or warm light from inside
    float w=smoothstep(.2,.4,tn); vec2 g=vL.xy*vec2(9.,7.); float id=fract(sin(dot(floor(vec2(g.x+g.y,g.x-g.y)),vec2(12.99,78.2)))*437.5); vec3 tint=id<.34?vec3(1.,.62,.18):id<.6?vec3(1.,.34,.10):id<.8?vec3(.30,.55,.95):vec3(.85,.82,.55); tint=mix(vec3(1.,.66,.26),tint,smoothstep(.5,.9,tn)*.8);
    vec3 day=uAmb*.55+uSunCol*.05; float back=pow(clamp(dot(V,uSunDir),0.,1.),2.)*(1.-uNight); vec3 warm=tint*(.55+1.9*uSkyK.y)*(.75+.35*sh)*(.92+.08*sin(uTime*3.+vM.z*40.)); warm+=tint*uSunCol*back*.35; float fr=pow(clamp(1.+dot(V,N),0.,1.),3.); c=mix(day*(.6+.3*sh),warm,w)+skyLook(reflect(V,N))*(.06+.5*fr)*(.4+.6*ao); c+=spellLight(vP,N)*.25+uFlash*vec3(.5,.6,.9); if(vF3.w>0.&&vF2.z>0.) c=mix(c,vec3(.6,.75,.9)*uAmb*1.4,vF2.z*.6*smoothstep(vF3.w,vF3.w*.5,distance(vW,vF3.xyz))); }
  else if(mat==16) c=alb*mix(.25,2.6,uSkyK.y)*(.9+.1*sin(uTime*5.+vM.z*30.));
  else { if(mat==20){ float p=.5+.5*sin(uTime*1.3+vM.z*20.+vL.y*3.); glow+=alb*(.35+1.5*uSkyK.y)*(.35+.65*p)*(.4+pow(clamp(1.+dot(V,N),0.,1.),2.)); rough=.1; } c=lit(alb,N,V,vP,ao,rough,metal,thin,sun)+glow; }
  o=vec4(applyFog(max(c,vec3(0.)),vP),1.); }`;

// smooth meshes: statues, trunks, boulders, cloth
export const MESH_V = (C) => /* glsl */`
${C}
${STATE}
uniform mat4 viewMatrix,projectionMatrix; in vec3 position; in vec4 mA,mB,mC; out vec3 vP,vW,vN; out vec3 vA; flat out vec4 vM,vF1,vF2,vF3;
void main(){ int id=int(mC.x*65535.+.5), bits=int(mB.w*255.+.5), mv=bits>>4, mat=int(mB.x*255.+.5); vec3 p=position,n=mA.xyz; vec4 s0=ps(id,0), foot=ps(id,6); float gone=0.; vW=p;
  if(s0.z>0.&&uTime>=s0.z&&foot.w<=0.&&id!=1023) gone=2.;
  float fx=max(mA.w,0.); vec4 qd=vec4(0.,0.,0.,1.);
  if(mat==15&&fx>0.){ float g=gustAt(p.xz); float ph=uTime*(3.2+g*2.)-mC.z*5.+p.x*.7+p.z*.7; vec3 N0=normalize(vec3(n.x,0.,n.z)+1e-4); float am=fx*fx*(.10+.34*g); p+=N0*(sin(ph)*.45+.55*g)*am+vec3(WIND.x,0.,WIND.y)*am*.5; p.y+=fx*am*.28; n=normalize(n+vec3(0.,1.,0.)*cos(ph)*.5*fx); vec2 u=(p.xz-uWin.xy)*uWin.z; if(all(greaterThan(u,vec2(.02)))&&all(lessThan(u,vec2(.98)))) p.xz+=textureLod(uSimA,u,0.).xy*fx*.35; }
  if(mv>0) mover(mv,p,n,qd); else if(foot.w>0.) topple(id,foot,p,n,gone); { vec4 s5=ps(id,5); float t=uTime-s5.x; if(t<.5&&s5.y>0.) p+=vec3(sin(t*60.),0.,cos(t*53.))*.02*s5.y*exp(-t*8.)*clamp(p.y-foot.y,0.,3.); }
  vP=p; vN=n; vA=vec3(mB.z,mC.yz); vM=vec4(float(mat),mB.y,s0.w,0.); vF1=ps(id,2); vF2=ps(id,3); vF3=ps(id,4); gl_Position=gone>1.5?vec4(0.,0.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const STAR = `float spark(vec2 q,float r){ q=abs(q)/r+1e-4; return (sqrt(q.x)+sqrt(q.y)-1.)*r; }\n`; // a four-pointed gleam
export const MESH_F = (C, lite, WL) => /* glsl */`
${C}
${STAR}${SURFACE(lite)}
in vec3 vP,vW,vN; in vec3 vA; flat in vec4 vM,vF1,vF2,vF3; layout(location=0) out vec4 o; uniform float uFlagHp;
${WEAR.replace('WLV', WL.toFixed(2))}
void main(){ int mat=int(vM.x+.5); vec4 S=MS[mat]; vec3 Nl=normalize(vN+vec3(0.,0.,1e-5)), V=vP-uCam; float d=length(V); V/=max(d,1e-4); if(mat==15&&dot(Nl,V)>0.) Nl=-Nl; vec4 tx; bool cloth=mat==15&&vA.y+vA.z>0.; if(cloth) S=vec4(6.,2.,.95,1.); vec3 N=tangentTex(int(S.x+.5),S.y,vW,Nl,.37,tx); float tn=clamp(vM.y,0.,1.); vec3 alb=mix(MA[mat],MB[mat],tn),glow=vec3(0.); float rough=S.z, metal=mat==10||mat==11?1.:0., thin=0.;
  if(mat==13){ float u=vM.y; float q=texture(uNoise,vW.xz/1.1+vW.y/1.7).a; alb=mix(vec3(.020,.045,.010),vec3(.050,.080,.016),q); if(vF1.w>0.&&uTime-vF2.x>4.) discard; alb=mix(alb,vec3(.15,.050,.010)*(.5+q),smoothstep(.55,.70,u)); rough=1.; thin=.25; } else if(mat==18){ alb*=vec3(.86,.78,.68); } else if(mat==17){ alb=PAINT[int(vM.y*15.99)]; alb=mix(vec3(dot(alb,vec3(.3,.55,.15))),alb,.86); } else if(mat==0) alb*=mix(vec3(1.),vec3(.86,.92,1.02),smoothstep(.4,.7,texture(uNoise,vW.xz/7.+vW.y/9.).r));
  if(cloth){ vec2 u=vA.yz; int k=int(tn*8.+.5); alb=k==0?vec3(.050,.065,.21):k==1?vec3(.30,.035,.035):k==2?vec3(.045,.16,.075):k==4?vec3(.50,.110,.014):k==5?vec3(.022,.115,.36):vec3(.50,.42,.30); float b=min(u.x,1.-u.x); float gold=smoothstep(.055,.070,b)*smoothstep(.125,.110,b); // the gold band and a star, like the hems of the wizards' robes
    vec2 q=(u-vec2(.5,.40))*vec2(1.,1.9); vec3 thread=vec3(.62,.36,.075); if(k<4){ gold=max(gold,smoothstep(.010,-.006,spark(q,.40))); gold=max(gold,smoothstep(.010,-.006,spark(q*mat2(.7071,.7071,-.7071,.7071),.20))); gold=max(gold,smoothstep(.018,.010,abs(length(q)-.36))); }
    else if(k==4){ thread=vec3(.86,.60,.20); float v=(.38-q.y)/.80, k1=clamp(v,0.,1.), x=q.x-.06*sin(k1*6.5+.4)*k1; float w=mix(.29*sqrt(clamp(k1*2.8,0.,1.)),.004,smoothstep(.30,1.,k1)); float f=smoothstep(.014,-.008,abs(x)-w)*step(0.,v)*step(v,1.); float v2=(.30-q.y)/.34, k2=clamp(v2,0.,1.); w=mix(.15*sqrt(clamp(k2*2.8,0.,1.)),.004,smoothstep(.30,1.,k2)); f*=1.-smoothstep(.014,-.008,abs(q.x-.03*sin(k2*6.))-w)*step(0.,v2)*step(v2,1.)*.92; gold=max(gold,f); }   // a flame
    else { thread=vec3(.60,.66,.72); float r=length(q); float wv=.045*sin(q.x*17.); float m=smoothstep(.014,.004,abs(q.y-wv-.02)-.022); m=max(m,smoothstep(.014,.004,abs(q.y-wv-.13)-.022)); m=max(m,smoothstep(.014,.004,abs(q.y-wv-.24)-.022)); m*=smoothstep(.335,.325,r); float mo=smoothstep(.012,-.004,length(q-vec2(0.,-.15))-.115)*smoothstep(-.006,.010,length(q-vec2(.055,-.185))-.095); gold=max(gold,max(max(m,mo),smoothstep(.018,.010,abs(r-.37)))); }   // three waves under a young moon
    gold=max(gold,smoothstep(.012,.006,abs(u.y-.80))*smoothstep(.10,.12,b)); alb=mix(alb,thread,gold*.9); alb*=mix(1.,.62,smoothstep(.55,.72,texture(uNoise,u*.7+tn).r)); thin=.55*(1.-gold); }
  alb*=mix(.60,1.42,clamp(tx.b,0.,1.)); float ao=clamp(vA.x,0.,1.)*(.86+.14*smoothstep(0.,.5,tx.a+.2)); wear(alb,glow,rough,metal,vP,Nl,S.w,cloth?14:mat,vF1,vF2,vF3,vM.z,tx.b,ao);
  float sun=cloudShade(vP.xz)*sunSoft(vP+Nl*.08); if(mat==20){ float f=clamp(1.+dot(V,N),0.,1.); glow+=mix(alb,vec3(.5,.9,1.),.3)*(.30+1.6*uSkyK.y)*(.25+f*f)*(.8+.2*sin(uTime*1.1+vW.y*2.)); } vec3 c=lit(alb,N,V,vP,ao,rough,metal,thin,sun)+glow; o=vec4(applyFog(max(c,vec3(0.)),vP),1.); }`;
// leaf cards: ivy, tufts, flowers, straw, reeds
export const CARD_V = (C) => /* glsl */`
${C}
${STATE}
uniform mat4 viewMatrix,projectionMatrix; uniform float uCut; in vec2 position; in vec4 cP; in vec4 cD,cN,cC; centroid out vec3 vC;
const vec3 CA[10]=vec3[](vec3(.060,.105,.022),vec3(.030,.072,.018),vec3(.40,.29,.10),vec3(.25,.13,.035),vec3(.12,.15,.045),vec3(.80,.78,.70),vec3(.84,.54,.07),vec3(.34,.20,.62),vec3(.018,.045,.022),vec3(.62,.07,.05));
const vec3 CB[10]=vec3[](vec3(.150,.190,.050),vec3(.095,.140,.030),vec3(.66,.50,.20),vec3(.46,.27,.06),vec3(.26,.27,.09),vec3(.92,.88,.84),vec3(.90,.66,.16),vec3(.52,.32,.78),vec3(.050,.085,.036),vec3(.80,.16,.08));
void main(){ int id=int(cP.w*65535.+.5), ck=int(cC.x*255.+.5), c=ck&15, k=ck>>4; vec3 root=vec3(cP.x*344.-172.,cP.y*64.-20.,cP.z*344.-172.); vC=vec3(0.); vec4 s0=ps(id,0), s3=ps(id,3), s4=ps(id,4), s2=ps(id,2); float d=distance(root,uCam); float h=fract(float(gl_InstanceID)*.61803);
  float far=1.-smoothstep(uCut*(.35+.65*h),uCut*(.35+.65*h)+6.,d); float sc=far; if(s0.z>0.&&uTime>s0.z) sc=0.; if(s0.w>.33&&h<s0.w*.5) sc=0.; float burn=0.; if(s2.w>0.){ burn=smoothstep(s2.w*1.1,s2.w*.4,distance(root,s2.xyz)+(h-.5)*1.5)*s3.y; sc*=1.-smoothstep(.3,1.,burn)*(.35+.6*h); }
  float bl=s3.w>0.&&s4.w<0.?s3.w*smoothstep(-s4.w,-s4.w*.5,distance(root,s4.xyz)):0.; if(k==5) sc*=smoothstep(h*.6,h*.6+.4,bl); else if(k==4) sc*=1.+.35*bl; if(sc<=.02){ gl_Position=vec4(0.,0.,2.,1.); return; }
  float len=float(int((cD.w<0.?cD.w*127.+256.:cD.w*127.)+.5))/85.*sc, wid=float(int((cN.w<0.?cN.w*127.+256.:cN.w*127.)+.5))/1000.*(1.+max(0.,d-14.)*.035); vec3 dir=normalize(cD.xyz+1e-4), n=normalize(cN.xyz+1e-4);
  float t=position.y, g=gustAt(root.xz), ph=uTime*(2.4+2.*h)+h*30.+dot(root.xz,WIND)*.8; vec3 b=vec3(WIND.x,0.,WIND.y)*(.12+.75*g+.14*sin(ph))+vec3(-WIND.y,0.,WIND.x)*.12*sin(ph*1.3); vec2 u=(root.xz-uWin.xy)*uWin.z; if(all(greaterThan(u,vec2(.02)))&&all(lessThan(u,vec2(.98)))) b.xz+=textureLod(uSimA,u,0.).xy*1.1; float fx=cC.z*(1.-.8*(s4.w>0.?s3.z:0.)); dir=normalize(dir+b*fx*t); vec3 sd=normalize(cross(dir,n)+1e-4);
  float pr=k==1||k==3||k==6?(1.-.75*t):sin(3.1416*pow(clamp(t,0.,1.),.72))*.95+.05; vec3 p=root+dir*len*t+sd*position.x*wid*pr; if(k==0||k==4) p-=vec3(0.,1.,0.)*len*t*t*.22; if(k==1||k==6) p+=b*fx*len*t*t*.35;
  vec3 N=normalize(n+vec3(0.,.35,0.)+sd*position.x*.35); vec3 V=normalize(p-uCam); if(dot(N,V)>0.) N=normalize(N-V*1.2*dot(N,V)); float ao=cC.w*mix(.55,1.,t); vec3 a=mix(CA[c],CB[c],cC.y*.75+.25*t); if(k==1) a=mix(a,patchColor(textureLod(uNoise,root.xz/74.,0.).r,textureLod(uNoise,root.xz/19.,0.).r)*mix(.6,1.9,t),.6); a=mix(a,vec3(.016,.012,.010),clamp(burn*1.4,0.,1.)*.95); float fz=s4.w>0.?s3.z*smoothstep(s4.w,s4.w*.6,distance(root,s4.xyz)):0.; a=mix(a,vec3(.50,.60,.70),fz*.8);
  float sun=cloudShade(root.xz)*sunHard(p+n*.10), nl=dot(N,uSunDir), back=pow(clamp(dot(V,uSunDir),0.,1.),4.); vec3 cc=a*(uAmb*ao*(.6+.4*N.y)+uSunCol*.05*ao+uSunCol*sun*(max(nl*.7+.3,0.)*.72+(back*.9+.16)*ao)); cc+=a*(spellLight(p,N)*2.2+lampLight(p,N,.6)+uFlash*vec3(3.,3.6,5.)*ao); vC=max(applyFog(cc,p),vec3(0.)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const CARD_F = `precision highp float; centroid in vec3 vC; layout(location=0) out vec4 o; void main(){ o=vec4(vC,1.); }`;
