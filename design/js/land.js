// Draws a landscape: ground, water, trees, grass, sky and air. One wind and one sun; everything answers to them.
"use strict";
{
  const GW = 1024, GH = 768, MW = 512, TREES = 26000, BLADES = 52000, FLOWERS = 5200, HIST = 48;

  /* ---------- Shared GLSL ---------- */
  const NOISE = `
uint hu(uvec2 q){ q=q*uvec2(1597334673u,3812015801u); uint n=(q.x^q.y)*1597334673u; return n^(n>>15); }
float h2(vec2 p){ return float(hu(uvec2(ivec2(floor(p))+ivec2(40000))))/4294967295.; }
float h1(float a,float b){ return h2(vec2(a,b)); }
vec3 nd(vec2 p){ vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.); float a=h2(i),b=h2(i+vec2(1,0)),c=h2(i+vec2(0,1)),d=h2(i+vec2(1,1)); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx)); }
float n2(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
const mat2 RT=mat2(1.6,1.2,-1.2,1.6);
float fbm(vec2 p,int o){ float a=0.,b=.5; for(int i=0;i<o;i++){ a+=b*n2(p); b*=.5; p=RT*p; } return a/(1.-b*2.+1e-4); }`;

  const WORLD = `
uniform int uKind; uniform float uSeed, uWater;
float cliffLine(float z){ return -13.+z*.05+.55*z*(n2(vec2(z*.0052+uSeed,3.))-.42)*smoothstep(20.,240.,z); }
/* Worn by water: each finer layer counts less where the slope is already steep. */
float worn(vec2 p,int o){ float a=0.,b=1.; vec2 d=vec2(0); for(int i=0;i<o;i++){ vec3 n=nd(p); d+=n.yz; a+=b*n.x/(1.+dot(d,d)); b*=.5; p=RT*p; } return a; }
float blob(vec2 p,vec2 c,vec2 r){ vec2 q=(p-c)/r; return exp(-dot(q,q)); }
float ground(vec2 p,int o){
  float z=p.y, x=p.x, s=uSeed*17.3, h, near=.55*(fbm(p*.16+s,3)-.5)+1.5*(n2(p*.05+s)-.5)*smoothstep(4.,18.,z);
  if(uKind==0){ // a lake under mountains
    float shore=50.+26.*(n2(vec2(x*.022+s,1.))-.5), zf=640.+300.*(n2(vec2(x*.0021+s,7.))-.5);
    float front=-6.*smoothstep(3.,shore,z+x*.55)-8.*smoothstep(shore,shore+45.,z)+3.2*smoothstep(6.,34.,x-z*.10)*smoothstep(90.,30.,z);
    float back=smoothstep(zf-70.,zf+25.,z), t=max(z-zf,0.);
    h=front+back*(8.4+t*.05)+42.*smoothstep(0.,700.,t)*fbm(p*.0036+s,min(o,5))+18.*blob(p,vec2(230.,330.),vec2(115.,48.))+15.*blob(p,vec2(-330.,430.),vec2(110.,40.));
    float mask=.86*blob(p,vec2(720.,2900.),vec2(800.,760.))+.62*blob(p,vec2(-250.,3500.),vec2(900.,700.))+.5*blob(p,vec2(2100.,3300.),vec2(900.,800.))+.42*blob(p,vec2(-2100.,3500.),vec2(1000.,900.));
    h+=1080.*(worn(p*.00098+s,o)*.8+.12)*mask*smoothstep(0.,1300.,t);
    h+=near*smoothstep(3.,14.,z)*(1.-back);
  } else if(uKind==1){ // cliffs and sea
    float d=x-cliffLine(z)+(8.+z*.05)*(fbm(p*(.35/(6.+z*.05))+s,4)-.5), top=z*.012+near+(10.+110.*smoothstep(0.,520.,d))*(fbm(p*.006+s,min(o,6))-.22)*smoothstep(12.,170.,z);
    float edge=smoothstep(-2.-z*.012,3.+z*.02,d); h=mix(-34.+5.*smoothstep(-40.-z*.05,0.,d),top,edge);
    for(int i=0;i<3;i++){ float k=float(i); vec2 c=vec2(cliffLine(250.+k*130.)-26.-k*16.,250.+k*130.); float r=length((p-c)*vec2(1.,.8))+9.*(n2(p*.12+k)-.5); h=max(h,-27.+(34.-k*5.)*smoothstep(15.+k*2.,8.,r)); }
  } else if(uKind==2){ // forest hills
    float far=smoothstep(60.,900.,z); h=-58.*smoothstep(10.,170.,z)+near;
    h+=(30.+.17*z)*(fbm(vec2(p.x*.0024,p.y*.0046)+s,min(o,6))-.30)*smoothstep(40.,260.,z)*1.35+far*z*.035;
    h+=620.*worn(p*.0010+s,o)*(blob(p,vec2(1050.,2900.),vec2(900.,800.))+.45*blob(p,vec2(-1200.,3300.),vec2(1200.,800.)));
  } else if(uKind==3){ // rolling fields
    h=near-5.*smoothstep(4.,60.,z)+(15.+.045*z)*(n2(p*.0072+s)+.45*n2(p*.017+s)-.62)*smoothstep(10.,120.,z)+z*.014;
    h+=250.*fbm(p*.0011+s,min(o,6))*smoothstep(700.,3000.,z);
  } else { // dunes
    vec2 q=p*vec2(.0105,.0135)+s; q+=.55*vec2(n2(q*.8),n2(q*.8+9.)); float a=1.-abs(2.*n2(q)-1.), b=1.-abs(2.*n2(p*vec2(.0036,.0042)+s*2.)-1.);
    h=-7.*smoothstep(4.,60.,z)+17.*pow(a,1.25)*smoothstep(9.,95.,z)+95.*pow(b,1.35)*smoothstep(160.,900.,z)+.10*near;
  }
  return mix(0.,h,smoothstep(1.5,9.,length(p)));
}`;

  /* The ground is a grid that is fine near the eye and coarse far away. */
  const GRID = `
const float ZN=1.2, ZF=5200., ZA=20., ZK=5.5645;
float gz(float v){ return ZN+ZA*(exp(ZK*v)-1.); } float gv(float z){ return log(max(z-ZN,0.)/ZA+1.)/ZK; }
float gx(float u,float z){ return (u*2.-1.)*(z*1.32+3.); } float gu(float x,float z){ return x/(z*1.32+3.)*.5+.5; }`;

  const VIEW = `
uniform vec3 uEye; uniform vec2 uF, uShift; uniform float uMirror;
vec4 seen(vec3 p){ vec3 q=p-uEye; return vec4(uF.x*q.x+uShift.x*q.z,uF.y*q.y+uShift.y*q.z,1.0001*q.z-.5,q.z); }`;

  /* A gust runs away from you across the land; the voice decides how strong it was when it left. */
  const WIND = `
uniform float uTime, uWind, uHist[${HIST}];
float said(float d){ float k=clamp(d*.115,0.,${HIST - 2}.); int i=int(k); return mix(uHist[i],uHist[i+1],fract(k)); }
float gust(vec2 p){ float d=length(p), a=n2(p*.045-vec2(uTime*.55,uTime*.22)), v=said(d); return uWind*(.35+.9*a)+abs(v)*(1.05+.75*sin(d*.22-uTime*6.+3.*a)); }
/* The same gust with a direction: each voice blows from its own side. */
float lean(vec2 p){ float d=length(p), a=n2(p*.045-vec2(uTime*.55,uTime*.22)), v=said(d); return uWind*(.35+.9*a)*(1.-min(abs(v)*1.6,1.))+v*(1.05+.75*sin(d*.22-uTime*6.+3.*a)); }`;

  const AIR = `
uniform vec3 uSun, uSunCol, uZenith, uHorizon, uFog, uGlow, uAmb, uBounce; uniform float uFogK, uFogH, uMist, uNight, uClouds, uDusk; uniform vec2 uRes;
vec3 skyBase(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uHorizon,uZenith,1.-exp(-y*4.6)); float s=max(dot(d,uSun),0.); c+=uGlow*(.34*pow(s,5.)+.55*pow(s,38.)+.8*pow(s,320.))*(1.-uNight); return c; }
vec3 hazed(vec3 c,vec3 p){
  vec3 r=p-uEye; float l=length(r); vec3 d=r/l; float dy=r.y*uFogH, base=uFogK*exp(-max(uEye.y-uWater*step(-900.,uWater),0.)*uFogH*.2);
  float a=base*l*(abs(dy)<1e-3?1.:(1.-exp(-dy))/dy); a*=.72+.56*n2(p.xz*.006+vec2(uTime*.02,0.)); float f=1.-exp(-min(a,9.)); f=mix(f,1.,uMist*smoothstep(-.4,1.,.3+l*.02));
  float s=max(dot(d,uSun),0.); return mix(c,mix(uFog,uHorizon,.35)+uGlow*(.30*pow(s,5.)+.30*pow(s,24.))*(1.-uNight),f);
}`;

  const HEAD = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n";

  /* ---------- Baking the ground into textures ---------- */
  const FULL = `${HEAD}out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1); uv=p; gl_Position=vec4(p*2.-1.,.99999,1.); }`;
  /* First the shape, then what follows from it (shadow, hollows, where trees grow), read back from the first texture. */
  const SHAPE = `${HEAD}${NOISE}${WORLD}${GRID}
in vec2 uv; out vec4 o; void main(){ vec2 g=(gl_FragCoord.xy-.5)/vec2(${GW - 1},${GH - 1}); float z=gz(g.y); vec2 p=vec2(gx(g.x,z),z); float e=max(.12,z*.0045); vec3 q[3]=vec3[3](vec3(p,0.),vec3(p+vec2(e,0),0.),vec3(p+vec2(0,e),0.)); for(int i=0;i<3;i++) q[i].z=ground(q[i].xy,9); vec3 n=normalize(vec3(q[0].z-q[1].z,e,q[0].z-q[2].z)); o=vec4(q[0].z,n.x,n.z,0.); }`;
  const BAKE = `${HEAD}${NOISE}${GRID}
uniform int uKind; uniform float uSeed,uWater; float cliffLine(float z){ return -13.+z*.05+.55*z*(n2(vec2(z*.0052+uSeed,3.))-.42)*smoothstep(20.,240.,z); }
in vec2 uv; layout(location=0) out vec4 A; layout(location=1) out vec4 B; uniform sampler2D uT; uniform vec2 uAz; uniform float uTrees;
float land(vec2 p){ vec2 g=clamp(vec2(gu(p.x,max(p.y,ZN)),gv(p.y)),0.,1.); return textureLod(uT,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.).x; }
void main(){ vec2 g=(gl_FragCoord.xy-.5)/vec2(${GW - 1},${GH - 1}); float z=gz(g.y); vec2 p=vec2(gx(g.x,z),z); vec4 t0=texelFetch(uT,ivec2(gl_FragCoord.xy),0); float h=t0.x; vec3 n=vec3(t0.y,sqrt(max(1.-t0.y*t0.y-t0.z*t0.z,0.)),t0.z);
  float up=-1., t=2.+z*.012; for(int i=0;i<26;i++){ up=max(up,(land(p+uAz*t)-h-t*.004)/t); t*=1.27; }
  float r=3.+z*.035, av=0.; for(int i=0;i<6;i++){ float a=float(i)*1.0472; av+=land(p+r*vec2(cos(a),sin(a))); } float ao=clamp(.72+(h-av/6.)/r*1.7,.18,1.);
  float slope=1.-n.y, dry=smoothstep(uWater+.7,uWater+2.4,h), tree=0., c=fbm(p*.011+uSeed*5.,4), k=fbm(p*.0031+uSeed*3.,4);
  if(uKind==0){ tree=dry*smoothstep(.52,.24,slope)*smoothstep(330.,190.,h+90.*(c-.5))*smoothstep(.34,.50,c*.55+k*.45+.10*smoothstep(400.,900.,z)); tree*=smoothstep(40.,60.,z)*mix(smoothstep(12.,26.,p.x+10.*(c-.5)),1.,smoothstep(120.,220.,z)); }
  if(uKind==1) tree=dry*smoothstep(.3,.1,slope)*smoothstep(.56,.70,c)*smoothstep(120.,260.,z)*.55*smoothstep(10.,60.,p.x-cliffLine(z));
  if(uKind==2) tree=smoothstep(.62,.35,slope)*smoothstep(420.,250.,h+80.*(c-.5))*mix(max(smoothstep(.40,.52,c),smoothstep(12.,34.,p.x)*.8),1.,smoothstep(90.,200.,z))*smoothstep(48.,110.,z)*mix(smoothstep(-4.,22.,p.x+14.*(c-.5)-z*.05),1.,smoothstep(230.,420.,z));
  if(uKind==3){ float line=smoothstep(.045,.02,abs(k-.5)); tree=smoothstep(.2,.08,slope)*max(smoothstep(.66,.74,c)*.8,line*.5)*smoothstep(55.,120.,z)*(z>900.?.6:1.)*mix(smoothstep(.36,.62,n2(p*.021+uSeed)),1.,smoothstep(260.,500.,z)); }
  A=vec4(h,n.x,n.z,up); B=vec4(ao,tree*uTrees,c,k); }`;

  /* ---------- Ground ---------- */
  const GROUND_V = `${HEAD}${GRID}${VIEW}uniform sampler2D uA,uB; uniform float uWater; out vec3 vP; out vec2 vG; out vec4 vA,vB;
void main(){ ivec2 i=ivec2(min((gl_VertexID%${MW})*2,${GW - 1}),gl_VertexID/${MW}); vA=texelFetch(uA,i,0); vB=texelFetch(uB,i,0); vec2 g=vec2(i)/vec2(${GW - 1},${GH - 1}); float z=gz(g.y); vP=vec3(gx(g.x,z),vA.x,z); vG=(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}); vec3 p=vP; if(uMirror>.5) p.y=2.*uWater-p.y; gl_Position=seen(p); }`;
  const LOOK = `
uniform vec3 uGrassA,uGrassB,uRock,uSoil,uTreeA,uTreeB,uCropA,uCropB; uniform float uSnow, uWet;
uniform float uShade;
float sunny(float up,vec2 p){ float t=uSun.y/max(length(uSun.xz),.05); vec2 q=p/(110.+.16*length(p))+vec2(-uTime*.013,uTime*.004); float c=smoothstep(.36,.60,n2(q)*.68+n2(q*2.7)*.32); return smoothstep(-.012,.05,t-up)*mix(1.,c,uShade*smoothstep(3.,16.,length(p))); }`;
  const GROUND_F = `${HEAD}${NOISE}uniform int uKind; uniform float uSeed,uWater;${VIEW}${WIND}${AIR}${LOOK}
uniform sampler2D uA,uB; in vec3 vP; in vec2 vG; out vec4 o;
float bump(vec2 p,float px){ float a=0.,b=.5,f=1.; for(int i=0;i<5;i++){ float w=1.-smoothstep(.25,.7,px*f); if(w<=0.) break; a+=b*w*(n2(p*f)-.5); f*=2.13; b*=.55; } return a; }
void main(){
  if(uMirror>.5&&vP.y<uWater) discard; vec4 vA=texture(uA,vG), vB=texture(uB,vG); vec2 p=vP.xz; float z=length(vP-uEye), px=z*.0024; vec3 n=normalize(vec3(vA.y,sqrt(max(1.-vA.y*vA.y-vA.z*vA.z,.01)),vA.z));
  float slope=1.-n.y, ao=vB.x, c=vB.z, k=vB.w, rocky=smoothstep(.20,.42,slope+.16*(c-.5)); vec3 q=vP; float s1=uKind==4?.55:.9;
  float e=max(px*1.2,.03), b0=bump(p*s1,px*s1), bx=bump((p+vec2(e,0))*s1,px*s1), bz=bump((p+vec2(0,e))*s1,px*s1); float amt=(uKind==4?.10:mix(.35,1.1,rocky));
  float cr=bump(vec2(p.x*.09+vP.y*.05,vP.y*.21+p.y*.05),px*.2); n=normalize(n+vec3(b0-bx,0.,b0-bz)/e*amt*.9+rocky*vec3(cr*.8,cr*.3,0.));
  vec3 grass=mix(uGrassA,uGrassB,clamp(1.6*n2(p*.09+3.)-.3+b0*.8+.5*(c-.5),0.,1.))*.82, col=grass; float w=gust(p);
  if(uKind==3){ vec2 g=p*vec2(.0125,.0095)+.35*vec2(n2(p*.01),n2(p*.01+5.)), i=floor(g); float id=h2(i+uSeed), a=h2(i+3.7)*3.1, near=smoothstep(48.,110.,z); vec2 f=abs(fract(g)-.5); float row=sin(dot(p,vec2(cos(a),sin(a)))*2.1), far=1.-smoothstep(.16,.5,px*1.4); vec3 crop=id<.36?uCropA:id<.66?uCropB:mix(grass,uGrassB,id); crop*=1.-.34*far*(.5-.5*row)*step(id,.72); col=mix(grass,crop,near*smoothstep(.49,.455,max(f.x,f.y))); }
  if(uKind!=4){ col*=1.+.30*clamp(w-.5,-.5,1.3)*(1.-rocky)*smoothstep(14.,40.,z); vec3 rock=uRock*(.72+.75*(c*.6+cr+.15)); col=mix(col,rock,rocky); float forest=smoothstep(.2,.8,vB.y)*smoothstep(260.,1100.,z); col=mix(col,mix(uTreeA,uTreeB,n2(p*.03))*(.50+.7*n2(p*.09)),forest*(1.-rocky*.6)); }
  else { float rip=sin(dot(p,vec2(.35,1.))*7.+6.*n2(p*.35)); col=mix(uSoil,uGrassA,c*.6)*(1.+.05*rip*(1.-smoothstep(.1,.4,px*2.))); n=normalize(n+vec3(.02,0.,.09)*rip*(1.-smoothstep(.1,.4,px*2.))); }
  float snow=smoothstep(uSnow,uSnow+170.,vP.y+130.*(c-.5)+60.*cr)*smoothstep(.66,.36,slope+.25*cr); if(uSnow<-50.) snow=smoothstep(.62,.30,slope)*smoothstep(uWater+.2,uWater+1.,vP.y); col=mix(col,vec3(.86,.89,.95),snow);
  float beach=smoothstep(uWater+1.7,uWater+.25,vP.y)*step(-900.,uWater); col=mix(col,uSoil*(.62+.5*n2(p*1.7)),beach*(1.-snow*.8)*(uSnow<-50.?.15:1.)*(1.-rocky*.7)); if(vP.y<uWater+.5) col*=.62;
  float sh=sunny(vA.w,p), nl=max(dot(n,uSun),0.), back=pow(max(dot(normalize(vP-uEye),uSun),0.),3.); vec3 light=uSunCol*sh*(nl+.22*back*(1.-rocky)*(1.-snow))+uAmb*ao*(.62+.38*n.y)+uBounce*(1.-n.y)*.5*ao+uBounce*.10;
  o=vec4(hazed(col*light,vP),1.); }`;

  /* ---------- Trees: painted cards that stand on the ground ---------- */
  const TREE_V = `${HEAD}${NOISE}${GRID}${VIEW}${WIND}uniform int uKind; uniform sampler2D uA,uB; uniform vec3 uSun; uniform float uWater,uTall,uLeaf; out vec2 vUV; out vec3 vP; out vec4 vK;
void main(){ float id=float(gl_InstanceID); float r1=h1(id,1.),r2=h1(id,2.),r3=h1(id,3.),r4=h1(id,4.),r5=h1(id,5.); float z=40.*pow(2300./40.,pow(r1,.82)); vec2 g=vec2(r2,gv(z)); vec4 a=textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.), b=textureLod(uB,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.);
  if(r3>b.y||a.x<uWater+.6){ gl_Position=vec4(2,2,2,1); return; }
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); float tall=uTall*(.55+.8*r4*r4+.25*r5)*(1.+.25*smoothstep(500.,1800.,z)), cell=r5<uLeaf?4.+floor(r4*2.99):floor(r4*3.99); if(uLeaf>1.5) cell=r5<.55?7.:4.+floor(r4*2.99); float wide=cell>6.5?.24:cell>3.5?.92:.62; if(cell>3.5&&cell<6.5) tall*=.72;
  vec3 p=vec3(gx(g.x,z),a.x-.25,z); float w=gust(p.xz); p.x+=(c.x-.5)*tall*wide; p.y+=c.y*tall; p.x+=c.y*c.y*tall*(.004+.050*lean(p.xz))*(.6+.4*sin(uTime*(1.6+r4)+id)); vP=p; vUV=vec2((cell+.5+(uSun.x<0.?1.:-1.)*(c.x-.5)*.94)/8.,1.-c.y); vK=vec4(r4,r5,a.w,b.x); if(uMirror>.5) p.y=2.*uWater-p.y; gl_Position=seen(p); }`;
  const TREE_F = `${HEAD}${NOISE}uniform float uWater;${VIEW}${WIND}${AIR}${LOOK}uniform sampler2D uCards; uniform float uLeaf; in vec2 vUV; in vec3 vP; in vec4 vK; out vec4 o;
void main(){ vec4 t=texture(uCards,vUV); float a=clamp((t.a-.42)/max(fwidth(t.a),.001)+.5,0.,1.); if(uMirror>.5) a=step(.5,t.a); if(a<.03) discard; t.rgb/=max(t.a,.2);
  vec3 c=mix(uTreeA,uTreeB,clamp(vK.x*.8+t.g*.5-.15,0.,1.)); float side=clamp(t.r*1.25-.12,0.,1.), sh=sunny(vK.z,vP.xz), back=pow(max(dot(normalize(vP-uEye),uSun),0.),4.); if(uSnow<-50.) c=mix(c,vec3(.84,.88,.95),smoothstep(.45,.8,t.r)*.8);
  vec3 l=uSunCol*sh*(side*side*.95+back*(.25+.9*(1.-t.a*t.b))*.55)+uAmb*(.35+.75*t.r)*(.5+.5*vK.w); o=vec4(hazed(c*l,vP),a); }`;

  /* ---------- Grass and flowers ---------- */
  const GRASS_V = `${HEAD}${NOISE}${GRID}${VIEW}${WIND}uniform int uKind; uniform sampler2D uA,uB; uniform float uWater,uGrassH; out vec4 vK; out vec3 vP;
void main(){ float id=float(gl_InstanceID), r1=h1(id,11.),r2=h1(id,12.),r3=h1(id,13.),r4=h1(id,14.),r5=h1(id,15.); float z=1.25*pow(52./1.25,pow(r1,.74)); vec2 g=vec2(r2,gv(z)); vec4 a=textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.), b=textureLod(uB,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.);
  float tuft=smoothstep(.25,.75,n2(vec2(gx(g.x,z),z)*.55)); if(a.x<uWater+.5||a.y*a.y+a.z*a.z>.35||uGrassH<=0.){ gl_Position=vec4(2,2,2,1); return; }
  float t=float(gl_VertexID>>1)/4., sd=float(gl_VertexID&1)*2.-1., H=uGrassH*(.45+.75*r3)*(.55+.75*tuft)*smoothstep(60.,22.,z), wd=(.0042+.0019*z)*(1.-t*t)*(.7+.6*r5); vec3 p=vec3(gx(g.x,z),a.x-.03,z); float w=gust(p.xz), an=(r4-.5)*1.9;
  float bend=(.16*an+.05+.80*lean(p.xz)+.10*sin(uTime*(2.5+2.*r4)+id)*(.3+w)); bend=clamp(bend,-1.4,1.5); p.x+=H*bend*t*t*.9+sd*wd; p.y+=H*t*(1.-.24*bend*bend*t); p.z+=H*(r5-.5)*.5*t*t; vP=p; vK=vec4(t,clamp(.35*r3+1.6*n2(vP.xz*.09+3.)-.45+.5*(b.z-.5),0.,1.),a.w,tuft+.6*w); gl_Position=seen(p); }`;
  const GRASS_F = `${HEAD}${NOISE}uniform float uWater;${VIEW}${WIND}${AIR}${LOOK}in vec4 vK; in vec3 vP; out vec4 o;
void main(){ vec3 c=mix(uGrassA,uGrassB,vK.y); float t=vK.x, sh=sunny(vK.z,vP.xz), back=pow(max(dot(normalize(vP-uEye),uSun),0.),3.); if(uSnow<-50.) c=mix(c,vec3(.8,.84,.92),smoothstep(.3,.9,t));
  vec3 l=uSunCol*sh*(.10+.46*t*t+.95*back*t)*(.62+.38*vK.w)+uAmb*(.16+.62*t); o=vec4(hazed(c*l*(.42+.58*t)*mix(.62,1.,smoothstep(1.5,9.,vP.z)),vP),1.); }`;
  const FLOWER_V = `${HEAD}${NOISE}${GRID}${VIEW}${WIND}uniform sampler2D uA,uB; uniform float uWater,uGrassH,uBloom; out vec2 vC; out vec4 vK; out vec3 vP;
void main(){ float id=float(gl_InstanceID), r1=h1(id,21.),r2=h1(id,22.),r3=h1(id,23.),r4=h1(id,24.); float z=1.7*pow(46./1.7,pow(r1,.8)); vec2 g=vec2(r2,gv(z)); vec4 a=textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.); vec2 at=vec2(gx(g.x,z),z); float patchy=smoothstep(.42,.66,n2(at*.13+7.)+.35*(n2(at*.5)-.5));
  if(r3>patchy*uBloom||a.x<uWater+.6){ gl_Position=vec4(2,2,2,1); return; } vC=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; float H=uGrassH*(.75+.5*r4), w=gust(at), bend=clamp(.04+.80*lean(at),-1.3,1.4), R=.022+.0021*z; vec3 p=vec3(at.x+H*bend*.8,a.x+H*(1.-.22*bend*bend),z); p.xy+=vC*R*(.7+.6*r3/max(patchy,.1)); vP=p; vK=vec4(r4,h1(id,25.),a.w,h1(id,26.)*6.3); gl_Position=seen(p); }`;
  const FLOWER_F = `${HEAD}${NOISE}uniform float uWater;${VIEW}${WIND}${AIR}${LOOK}uniform vec3 uFlowerA,uFlowerB; in vec2 vC; in vec4 vK; in vec3 vP; out vec4 o;
void main(){ float r=length(vC), a=atan(vC.y,vC.x)+vK.w, e=.62+.30*abs(sin(a*2.5)); if(r>e) discard; vec3 c=vK.y<.62?uFlowerA:uFlowerB; c=mix(c*(.65+.5*r),c*.32,smoothstep(.26,.18,r)); float back=pow(max(dot(normalize(vP-uEye),uSun),0.),3.); o=vec4(hazed(c*(uSunCol*sunny(vK.z,vP.xz)*(.55+.9*back)+uAmb*.9),vP),1.); }`;

  /* ---------- Water ---------- */
  const WATER_V = `${HEAD}${VIEW}uniform float uWater; out vec3 vP; void main(){ int i=gl_VertexID; float z=.6*pow(8000./.6,float(i>>1)/15.), x=(float(i&1)*2.-1.)*(z*1.5+5.); vP=vec3(x,uWater,z); gl_Position=seen(vP); }`;
  const WATER_F = `${HEAD}${NOISE}uniform int uKind; uniform float uWater;${GRID}${VIEW}${WIND}${AIR}uniform sampler2D uA,uRefl; uniform vec3 uDeep,uShallow; uniform float uChop,uIce; in vec3 vP; out vec4 o;
float wave(vec2 p,float px){ float a=0.; vec2 t=vec2(uTime*.32,uTime*.55); a+=.50*(1.-smoothstep(.2,.8,px*.35))*n2(p*vec2(.22,.42)+t*.6); a+=.28*(1.-smoothstep(.2,.8,px*.9))*n2(p*vec2(.6,1.15)-t*1.1+3.); a+=.16*(1.-smoothstep(.2,.8,px*2.2))*n2(p*vec2(1.7,2.7)+t.yx*1.9); return a; }
void main(){ vec2 p=vP.xz; float z=length(vP-uEye), px=z*.006, w=gust(p), chop=uChop*(.35+.9*w); float e=max(.05,px*.6), a=wave(p,px), ax=wave(p+vec2(e,0),px), az=wave(p+vec2(0,e),px); vec3 n=normalize(vec3((a-ax)/e*chop,1.,(a-az)/e*chop)); if(uIce>.5) n=normalize(vec3(.02*(n2(p*.3)-.5),1.,.02*(n2(p*.4)-.5)));
  vec3 d=normalize(vP-uEye); float f=.03+.97*pow(1.-max(dot(-d,n),0.),5.); f=mix(f,1.,smoothstep(300.,2500.,z)*.35); vec2 uv=gl_FragCoord.xy/uRes; vec2 off=vec2(n.x*.16,(n.z*.42-abs(n.z)*.12))*smoothstep(0.,30.,z); vec3 r=textureLod(uRefl,clamp(uv+off,.001,.999),smoothstep(0.,1.4,chop*.5)*2.).rgb;
  vec2 g=vec2(gu(p.x,p.y),gv(p.y)); float bed=textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.).x, dep=max(uWater-bed,0.); vec3 body=mix(uShallow,uDeep,1.-exp(-dep*(uKind==1?.16:.35)))*(uAmb+uSunCol*.18);
  vec3 c=mix(body,r,clamp(f*1.05+.06,0.,1.)); vec3 h=normalize(uSun-d); float spread=mix(900.,90.,clamp(chop*.8,0.,1.)); float gl=pow(max(dot(normalize(n+vec3(0.,.0,0.)),h),0.),spread); c+=uSunCol*gl*(uNight>.5?.5:2.2)*step(uIce,.5);
  c=mix(c,c*1.18+uAmb*.03,smoothstep(.75,1.4,w)*.5); if(uKind==1){ float surf=sin(dep*1.15-uTime*1.1+4.*n2(p*.05))*.5+.5, foam=smoothstep(3.4,.2,dep)*smoothstep(.35,.9,surf*.7+.5*n2(p*.9+uTime*.2))+smoothstep(.70,.82,n2(p*vec2(.05,.16)-uTime*.12))*smoothstep(.55,.8,n2(p*1.1))*.45*uChop; c=mix(c,(uAmb+uSunCol*.6)*.85,clamp(foam,0.,.92)*(1.-smoothstep(500.,1500.,z))); } else c=mix(c,(uAmb+uSunCol*.3)*.5,smoothstep(.22,.02,dep)*.35);
  if(uIce>.5) c=mix(c,vec3(.78,.84,.92)*(uAmb+uSunCol*.45),.45+.25*fbm(p*.08,4)); o=vec4(hazed(c,vP),1.); }`;

  /* ---------- Sky ---------- */
  const SKY_F = `${HEAD}${NOISE}uniform float uWater;${VIEW}${WIND}${AIR}uniform vec3 uCloudA,uCloudB,uMoon; uniform float uCalm; in vec2 uv; out vec4 o;
float cl(vec2 p){ vec2 q=p+.55*vec2(n2(p*.9+2.),n2(p*.9+7.)); return fbm(q,6); }
uniform float uSeedS;
float heap(vec2 a){ vec2 q=vec2(a.x*3.4-uTime*.0035+uSeedS*5.3,a.y*8.5); vec2 w=vec2(n2(q*2.3+3.),n2(q*2.3+8.)); float big=n2(vec2(q.x*.72+1.7,2.))*.62+n2(vec2(q.x*1.9,6.))*.38; float base=.045+.03*n2(vec2(q.x*.9,9.)); return (fbm(q*1.25+.5*w,6)-.5)*.95+(big-.60+uClouds*.44)-max(a.y-base,0.)*1.55-smoothstep(base+.018,base-.012,a.y)*.9; }
void main(){ vec2 nd2=uv*2.-1.; if(uMirror>.5){ nd2.y=2.*uShift.y-nd2.y; } vec3 d=normalize(vec3((nd2.x-uShift.x)/uF.x,(nd2.y-uShift.y)/uF.y,1.)); vec3 c=skyBase(d); float y=max(d.y,0.);
  if(uNight>.02){ vec2 g=vec2(atan(d.x,d.z)*150.,d.y*150.); vec2 i=floor(g); float r=h2(i+17.); vec2 f=fract(g)-.5-.3*(vec2(h2(i+3.),h2(i+5.))-.5); float s=smoothstep(.985,1.,r)*exp(-dot(f,f)*mix(60.,24.,h2(i+9.)))*(.55+.45*sin(uTime*(1.+3.*h2(i+1.))+r*400.)); float band=exp(-pow((d.y-.32-.45*d.x)*5.,2.)); s+=smoothstep(.955,1.,h2(floor(g*2.3)+31.))*band*.28*exp(-dot(fract(g*2.3)-.5,fract(g*2.3)-.5)*18.); c+=uNight*(vec3(.8,.88,1.)*s*1.5*smoothstep(.01,.12,y)+vec3(.05,.07,.13)*band*fbm(g*.03,4));
    float m=length(cross(d,uMoon)); if(dot(d,uMoon)>0.) c+=uNight*(vec3(.95,.93,.85)*smoothstep(.0195,.0175,m)*(.82+.3*n2(d.xy*170.))+vec3(.20,.25,.38)*exp(-m*13.)*.55); }
  float keep=uMirror>.5?0.:uCalm*smoothstep(1.,.25,length((uv-vec2(.13,.80))*vec2(1.5,1.7))), dn=0.; vec2 p=d.xz/(d.y+.10)*.9+vec2(uTime*.0045,uTime*.0016)+uSeedS*3.7; float hi=smoothstep(.50,.86,cl(p*vec2(.7,1.9)))*smoothstep(.03,.16,d.y)*uClouds*.55*(1.-keep*.7); c=mix(c,mix(uCloudB,uCloudA,.8)+uGlow*.25*(1.-uNight),hi);
  vec2 a=vec2(atan(d.x,d.z),d.y), to=normalize(vec2(atan(uSun.x,uSun.z),uSun.y+.10)-a+vec2(0.,.06)); float f=heap(a)-keep*.5; dn=smoothstep(0.,.075,f); if(dn>.001){ float g=heap(a+to*.018)-keep*.5, g2=heap(a+to*.05)-keep*.5, lit=clamp(.62-(g-f)*3.2-g2*.85,0.,1.), s=max(dot(d,uSun),0.); vec3 cc=mix(uCloudB,uCloudA,lit)+uGlow*(1.-uNight)*(pow(s,6.)*(.25+.9*(1.-dn)+.35*lit)); cc=mix(cc,skyBase(d),exp(-d.y*9.)*.62); c=mix(c,cc,dn*.96); }
  float sd=length(d-uSun); c+=uSunCol*(1.-uNight)*smoothstep(.021,.016,sd)*1.6*(1.-dn*.8); float s=max(dot(d,uSun),0.); vec3 fog=mix(uFog,uHorizon,.35)+uGlow*(.30*pow(s,5.)+.30*pow(s,24.))*(1.-uNight); c=mix(c,fog,max(clamp(1.-exp(-uFogK*900./(1.+y*55.)),0.,1.)*exp(-y*9.),uMist)); o=vec4(c,1.); }`;

  /* ---------- Birds ---------- */
  const BIRD_V = `${HEAD}${NOISE}${VIEW}uniform float uTime,uFlock; out float vD; void main(){ float id=float(gl_InstanceID), a=h1(id,41.), b=h1(id,42.); int v=gl_VertexID; float flap=sin(uTime*(6.5+2.*a)+id*2.)*smoothstep(-.4,.5,sin(uTime*.55+id)); vec3 q=v==0?vec3(0,0,-.25):v==1?vec3(-1.,.55*flap+.18,.12):v==2?vec3(0,0,.22):v==3?vec3(0,0,-.25):v==4?vec3(1.,.55*flap+.18,.12):vec3(0,0,.22); float t=uFlock; vec3 at=vec3(-190.+t*430.+id*7.-b*16.,44.+14.*a+6.*sin(uTime*.35+id)+t*16.,300.+30.*b+id*5.); vD=a; gl_Position=seen(at+q*2.5); }`;
  const BIRD_F = `${HEAD}${NOISE}uniform float uWater,uTime;${VIEW}${AIR}in float vD; out vec4 o; void main(){ o=vec4(mix(uAmb*.10,uHorizon,.22),1.); }`;

  /* ---------- Things people made: small, for scale ---------- */
  const PROP_V = `${HEAD}${GRID}${VIEW}uniform sampler2D uA; uniform float uWater,uTime,uWind; layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec4 aAt; layout(location=4) in vec4 aHow; out vec3 vP,vN,vC; out vec2 vH;
void main(){ vec3 p=aP,n=aN; if(aHow.x>.5&&aHow.x<1.5){ float a=uTime*(.25+.9*uWind)+aHow.y, c=cos(a), s=sin(a); p.xy=mat2(c,s,-s,c)*p.xy; n.xy=mat2(c,s,-s,c)*n.xy; p.y+=aHow.z; } float c=cos(aAt.z), s=sin(aAt.z); p.xz=mat2(c,s,-s,c)*p.xz; n.xz=mat2(c,s,-s,c)*n.xz;
  float z=aAt.y; vec2 g=vec2(gu(aAt.x+p.x*step(1.5,aHow.x),z),gv(z)); float y=textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.).x; if(aAt.w>.5){ y=uWater; float r=.05*sin(uTime*1.1+aAt.x); p.xy=mat2(cos(r),sin(r),-sin(r),cos(r))*p.xy; y+=.06*sin(uTime*1.4+aAt.y); } vP=vec3(aAt.x,y,z)+p; vN=n; vC=aC; vH=vec2(aHow.w,textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.).w); vec3 q=vP; if(uMirror>.5) q.y=2.*uWater-q.y; gl_Position=seen(q); }`;
  const PROP_F = `${HEAD}${NOISE}uniform float uWater;${VIEW}${WIND}${AIR}${LOOK}in vec3 vP,vN,vC; in vec2 vH; out vec4 o; void main(){ if(uMirror>.5&&vP.y<uWater) discard; vec3 n=normalize(vN); float sh=sunny(vH.y,vP.xz); vec3 c=vC*(.86+.28*n2(vP.xy*2.3+vP.z)); vec3 l=uSunCol*sh*max(dot(n,uSun),0.)*.8+uAmb*(.55+.45*n.y)+uBounce*.18; vec3 k=c*l+vH.x*vec3(1.,.55,.16)*mix(.35,1.6,max(uNight,1.-smoothstep(.06,.30,uSun.y))); o=vec4(hazed(k,vP),1.); }`;

  /** Builds one place's things: [name, x, z, turn]. */
  function things(list) {
    const out = []; let at, how = [0, 0, 0, 0]; const C = (h) => rgb(h), tri = (a, b, c, col, glow = how[3]) => { const u = a.map((v, i) => b[i] - v), w = a.map((v, i) => c[i] - v), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c]) out.push(...p, ...n.map((v) => v / l), ...col, ...at, how[0], how[1], how[2], glow); }, quad = (a, b, c, d, col, g) => { tri(a, b, c, col, g); tri(a, c, d, col, g); };
    const box = (x0, y0, z0, x1, y1, z1, col, g) => { col = C(col); const p = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0]; quad(p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), col, g); quad(p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), p(0, 0, 1), col, g); quad(p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), p(0, 0, 0), col, g); quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), col, g); quad(p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), col, g); };
    const round = (r0, y0, r1, y1, col, g, n = 14) => { col = C(col); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, p = (r, y, t) => [Math.cos(t) * r, y, Math.sin(t) * r]; quad(p(r0, y0, a), p(r1, y1, a), p(r1, y1, b), p(r0, y0, b), col, g); } };
    const roof = (x0, x1, z0, z1, y, h, col, wall) => { const m = (z0 + z1) / 2, o = 0.5; quad([x0 - o, y - 0.25, z0 - o], [x0 - o, y + h, m], [x1 + o, y + h, m], [x1 + o, y - 0.25, z0 - o], C(col)); quad([x1 + o, y - 0.25, z1 + o], [x1 + o, y + h, m], [x0 - o, y + h, m], [x0 - o, y - 0.25, z1 + o], C(col)); tri([x0, y, z1], [x0, y + h - 0.2, m], [x0, y, z0], C(wall)); tri([x1, y, z0], [x1, y + h - 0.2, m], [x1, y, z1], C(wall)); };
    const house = (w, h, d, wall, top, ox = 0, oz = 0) => { const X = ox - w / 2, Z = oz - d / 2; box(X, -2, Z, X + w, h, Z + d, wall); roof(X, X + w, Z, Z + d, h, d * 0.42, top, wall); const n = Math.max(2, Math.round(w / 3)); for (let i = 0; i < n; i++) { const c = X + ((i + 0.5) * w) / n; box(c - 0.45, h * 0.42, Z - 0.06, c + 0.45, h * 0.42 + 1.15, Z, "#3b3532", i % 2 ? 0.25 : 1); } };
    const make = {
      cabin() { house(8, 3, 6, "#6b4a33", "#3c3a40"); box(2, 3.4, 0.4, 2.9, 6.6, 1.3, "#7b7470"); }, farm() { house(12, 5.4, 8, "#d9b98c", "#a5512f"); house(7, 3.6, 6, "#cfa877", "#96482b", 9, 1); box(-3.5, 5.5, 0.4, -2.5, 9.6, 1.4, "#c9a273"); }, white() { house(9, 4.6, 7, "#efe9dd", "#b55d38"); }, chapel() { house(8, 5.5, 14, "#f2ede2", "#a9563a"); box(-6.4, -2, -7, -2.6, 13, -3.2, "#f2ede2"); at = at.slice(); roof(-6.4, -2.6, -7, -3.2, 13, 3.4, "#a9563a", "#f2ede2"); },
      mill() { round(3.6, -2, 2.7, 9.2, "#f1ece0"); round(3.2, 9, 0, 12.6, "#3a3431"); box(-0.6, -2, -3.62, 0.6, 2.2, -3.4, "#4a3527"); how = [1, at[0], 9.6, 0]; for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, R = (x, y) => [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, -3.7]; const bar = (x0, y0, x1, y1, c) => quad(R(x0, y0), R(x0, y1), R(x1, y1), R(x1, y0), C(c)); bar(-0.14, 0, 0.14, 8.6, "#3f3028"); bar(0.14, 1.8, 1.7, 8.5, "#e4d6bb"); for (let j = 0; j < 7; j++) bar(0.1, 1.8 + j * 1.08, 1.8, 1.95 + j * 1.08, "#5a4638"); } how = [0, 0, 0, 0]; },
      light() { round(2.9, -3, 2, 7, "#f4f0e8"); round(2.42, 3.6, 2.2, 5.8, "#c4412f"); round(2, 7, 1.6, 13, "#f4f0e8"); round(1.92, 8.4, 1.8, 10.6, "#c4412f"); round(2.3, 13, 2.3, 13.4, "#33312f"); round(1.15, 13.4, 1.15, 15.4, "#fff2c9", 1.5); round(1.5, 15.4, 0, 17, "#33312f"); house(6, 2.8, 5, "#f4f0e8", "#8d4a38", 7, 1); },
      boat() { const p = (x, y, z) => [x, y, z], H = C("#7c3f2a"), I = C("#3e2a20"); for (const s of [-1, 1]) { quad(p(-2.1, 0.5, s * 0.5), p(-1.5, -0.2, s * 0.35), p(1.4, -0.2, s * 0.35), p(1.7, 0.5, s * 0.62), H); quad(p(1.7, 0.5, s * 0.62), p(1.4, -0.2, s * 0.35), p(1.4, -0.2, 0), p(2.7, 0.75, 0), H); } quad(p(-2.1, 0.42, -0.5), p(-2.1, 0.42, 0.5), p(1.9, 0.42, 0.55), p(1.9, 0.42, -0.55), I); }, sail() { make.boat(); box(0.1, 0.4, -0.05, 0.2, 6.6, 0.05, "#4c372a"); tri([0.3, 1, 0], [0.3, 6.4, 0], [-2.3, 1.1, 0.2], C("#f6efe0")); tri([0.1, 6, 0], [0.1, 1, 0], [2.3, 0.9, 0], C("#efe2cc")); },
      bale() { const n = 12, c = C("#d9b45c"), e = C("#b98f43"); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, p = (t, z) => [Math.cos(t) * 0.8, 0.72 + Math.sin(t) * 0.8, z]; quad(p(b, -0.65), p(b, 0.65), p(a, 0.65), p(a, -0.65), c); tri([0, 0.72, -0.65], p(b, -0.65), p(a, -0.65), e); } },
      fence() { how = [2, 0, 0, 0]; for (let i = 0; i < 16; i++) { const x = i * 2.4; box(x - 0.06, -0.5, -0.06, x + 0.06, 1.12 + 0.1 * Math.sin(i * 2.3), 0.06, "#7c6a57"); if (i < 15) for (const y of [0.45, 0.86]) for (let k = 0; k < 3; k++) box(x + k * 0.8, y - 0.045, -0.03, x + k * 0.8 + 0.81, y + 0.045, 0.03, "#8d7a65"); } },
      tent() { const c = C("#efe0c4"), d = C("#d9c3a0"), n = 5; for (let i = 0; i < n; i++) { const x0 = -3 + i * 1.2, x1 = x0 + 1.2, sag = (i) => 2.3 - 0.28 * Math.sin((i / n) * Math.PI), q = i % 2 ? c : d; quad([x0, 0.2, -2.6], [x0, sag(i), 0], [x1, sag(i + 1), 0], [x1, 0.2, -2.6], q); quad([x1, 0.2, 2.6], [x1, sag(i + 1), 0], [x0, sag(i), 0], [x0, 0.2, 2.6], q); } tri([-3, 0.1, 2.4], [-3, 2.2, 0], [-3, 0.1, -2.4], C("#5b3d2a"), 0.9); },
    };
    for (const [name, x, z, turn = 0] of list) { at = [x, z, turn, name === "boat" || name === "sail" ? 1 : 0]; how = [0, 0, 0, 0]; make[name](); }
    return new Float32Array(out);
  }

  /* ---------- Finishing: soft light, brush, tone ---------- */
  const DOWN_F = `${HEAD}in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uStep; uniform float uKnee; void main(){ vec3 c=vec3(0); float w=0.; for(int i=-5;i<=5;i++){ float g=exp(-float(i*i)*.11); vec3 s=textureLod(uT,uv+uStep*float(i),0.).rgb; s=max(s-uKnee,0.); c+=min(s,vec3(9.))*g; w+=g; } o=vec4(c/w,1.); }`;
  const TONE_F = `${HEAD}${NOISE}in vec2 uv; out vec4 o; uniform sampler2D uT,uB1; uniform float uExp,uTime; vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec3 c=textureLod(uT,uv,0.).rgb+textureLod(uB1,uv,0.).rgb*.42; c=film(c*uExp); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.10); o=vec4(pow(c,vec3(1./2.2)),1.); }`;
  /* Picks, for each point, the calmest of the patches around it: edges stay, small noise becomes strokes. */
  const BRUSH_F = `${HEAD}${NOISE}in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uBrush,uR; void main(){ vec3 mid=textureLod(uT,uv,0.).rgb, best=mid; float low=1e9; if(uBrush>0.) for(int q=0;q<4;q++){ vec2 s=vec2(q&1,q>>1)*2.-1.; vec3 m=vec3(0),v=vec3(0); for(int j=0;j<=3;j++) for(int i=0;i<=3;i++){ vec3 c=textureLod(uT,uv+uPx*uR*s*vec2(i,j),0.).rgb; m+=c; v+=c*c; } m/=16.; v=abs(v/16.-m*m); float e=v.r+v.g+v.b; if(e<low){ low=e; best=m; } } vec3 c=mix(mid,best,uBrush); float g=h2(gl_FragCoord.xy)-.5; o=vec4(c+g*.012,1.); }`;

  /* ---------- Plumbing ---------- */
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), rgb = (h) => (Array.isArray(h) ? h : [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16))));
  const mix = (a, b, t) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * t) : a + (b - a) * t), smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /** Eight trees painted with many small strokes. Red: how much light a stroke catches; green: its own shade; alpha: shape. */
  function cards() {
    const c = document.createElement("canvas"), W = 256, H = 512; c.width = W * 8; c.height = H; const x = c.getContext("2d"); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; x.lineCap = "round";
    const ink = (l, v) => `rgb(${Math.round(l * 255)} ${Math.round(v * 255)} ${Math.round(255 * l)})`;
    for (let k = 0; k < 8; k++) {
      const cx = k * W + W / 2; x.save(); x.beginPath(); x.rect(k * W + 3, 2, W - 6, H - 4); x.clip();
      if (k < 4) { // spruce: tiers of drooping boughs, dark inside, light only on the tips that face the sun
        x.fillStyle = ink(0.08, 0.3); x.fillRect(cx - 3, 60, 6, H); x.beginPath(); x.moveTo(cx - 1, 3); x.lineTo(cx + 5, 80); x.lineTo(cx - 5, 80); x.fill(); const thin = [0.92, 0.74, 1, 0.62][k], lean = (r() - 0.5) * 10; let y = 14;
        while (y < H - 30) { const t = y / H, half = (3 + 112 * t ** 1.05 * thin), gap = 10 + 24 * t; for (const pass of [0, 1, 2]) for (const side of r() < 0.5 ? [-1, 1] : [1, -1]) { const reach = half * (0.5 + 0.62 * r()) * [1, 0.94, 0.8][pass], n = [9, 11, 9][pass] + Math.round(t * [14, 16, 12][pass]);
          for (let i = 0; i < n; i++) { const u = r() ** 0.8, px = cx + lean * (1 - t) + side * reach * u, py = y + gap * (0.9 * u + 0.5 * r()) + 10 * t * u * u - pass * 3 * t, facing = side < 0 ? 0.30 : 0.02, lit = [0.03 + 0.10 * r(), 0.12 + facing * u + 0.14 * r(), 0.24 + facing * (0.5 + 0.9 * u) + 0.2 * r()][pass]; if (pass === 2 && r() < (side < 0 ? 0.15 : 0.55)) continue;
            x.strokeStyle = ink(Math.min(1, lit), r()); x.lineWidth = [3.4, 2.6, 1.7][pass] * (0.6 + 0.8 * t); x.beginPath(); x.moveTo(px - side * (1 + 13 * t), py - 2 - 6 * t); x.quadraticCurveTo(px, py - 1, px + side * (1 + 12 * t) * (0.5 + r()), py + (3 + 11 * t) * (0.4 + r())); x.stroke(); } }
          y += gap * (0.62 + 0.3 * r()); }
      } else if (k < 7) {
        x.strokeStyle = ink(0.14, 0.4); x.lineWidth = 15; x.beginPath(); x.moveTo(cx, H); x.quadraticCurveTo(cx + 5, H * 0.75, cx - 4, H * 0.45); x.stroke(); const lumps = []; for (let i = 0; i < 17; i++) { const a = r() * 6.28, d = Math.sqrt(r()); lumps.push([cx + Math.cos(a) * d * 72, H * 0.40 + Math.sin(a) * d * H * (0.21 + k * 0.012), 32 + r() * 26]); } lumps.sort((a, b) => b[1] - a[1]);
        for (const [lx, ly, lr] of lumps) for (let i = 0; i < 330; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * lr, dx = Math.cos(a) * d, dy = Math.sin(a) * d * 0.86, up = -dy / lr, left = -dx / lr; x.fillStyle = ink(Math.max(0.04, Math.min(1, 0.34 + 0.34 * up + 0.27 * left + r() * 0.2 - 0.1)), r()); x.beginPath(); x.ellipse(lx + dx, ly + dy, 3 + r() * 4, 2 + r() * 2.6, r() * 3, 0, 6.3); x.fill(); }
      } else for (let i = 0; i < 3800; i++) { const t = r(), y = 10 + t * (H - 24), w = 74 * Math.sin(Math.min(1, 0.06 + t * 1.12) * Math.PI) ** 0.62 + 6, u = (r() + r() - 1) * w; x.fillStyle = ink(Math.max(0.05, Math.min(1, 0.36 - (u / w) * 0.42 + r() * 0.26 - 0.12)), r()); x.beginPath(); x.ellipse(cx + u, y, 3 + r() * 3, 7 + r() * 9, (u / w) * 0.25, 0, 6.3); x.fill(); }
      x.restore();
    }
    return c;
  }

  window.Land = class {
    constructor(canvas) {
      const gl = (this.gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" })); this.canvas = canvas; if (!gl) throw Error("WebGL 2 is off"); if (!gl.getExtension("EXT_color_buffer_float")) throw Error("no float buffers");
      const jobs = [], P = (v, f) => { const o = gl.createProgram(), sh = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(o, h); return h; }); gl.linkProgram(o); const p = { o, u: [] }; jobs.push([p, sh]); return p; };
      this.p = { shape: P(FULL, SHAPE), bake: P(FULL, BAKE), ground: P(GROUND_V, GROUND_F), tree: P(TREE_V, TREE_F), grass: P(GRASS_V, GRASS_F), flower: P(FLOWER_V, FLOWER_F), water: P(WATER_V, WATER_F), sky: P(FULL, SKY_F), bird: P(BIRD_V, BIRD_F), prop: P(PROP_V, PROP_F), down: P(FULL, DOWN_F), tone: P(FULL, TONE_F), brush: P(FULL, BRUSH_F) };
      this.jobs = jobs; this.wait = gl.getExtension("KHR_parallel_shader_compile");
    }
    /** Resolves when the drawing code is compiled; until then the page stays usable. */
    async ready() {
      const gl = this.gl, jobs = this.jobs; if (this.wait) while (jobs.some(([p]) => !gl.getProgramParameter(p.o, this.wait.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 25));
      for (const [p, sh] of jobs) { if (!this.wait) await new Promise((r) => setTimeout(r)); if (!gl.getProgramParameter(p.o, gl.LINK_STATUS)) throw Error(sh.map((h) => gl.getShaderInfoLog(h)).join("") + gl.getProgramInfoLog(p.o)); for (let i = 0; i < gl.getProgramParameter(p.o, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p.o, i); p.u.push([a.name.replace("[0]", ""), a.type, gl.getUniformLocation(p.o, a.name)]); } }
      this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); const ix = new Uint32Array((MW - 1) * (GH - 1) * 6); let k = 0; for (let y = 0; y < GH - 1; y++) for (let x = 0; x < MW - 1; x++) { const a = y * MW + x; ix[k++] = a; ix[k++] = a + 1; ix[k++] = a + MW; ix[k++] = a + 1; ix[k++] = a + MW + 1; ix[k++] = a + MW; } this.count = k;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); this.none = gl.createVertexArray();
      this.props = gl.createVertexArray(); gl.bindVertexArray(this.props); this.pbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pbo); [3, 3, 3, 4, 4].reduce((o, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 68, o * 4); return o + n; }, 0); gl.bindVertexArray(this.none);
      this.cards = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.cards); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cards()); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 5); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      this.A = this.tex(GW, GH, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT); this.B = this.tex(GW, GH, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT); this.shape = this.target(GW, GH); this.bakeFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.bakeFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.A, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.B, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    }
    tex(w, h, i, f, t) { const gl = this.gl, x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, null); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return x; }
    target(w, h, mode) { // mode: depth, plain or 8-bit
      const gl = this.gl, t = { w, h, fb: gl.createFramebuffer(), t: mode === "byte" ? this.tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE) : this.tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT) }; gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0); if (mode === "depth") { t.d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.d); } return t;
    }
    drop(t) { const gl = this.gl; if (!t) return; gl.deleteFramebuffer(t.fb); if (t.t) gl.deleteTexture(t.t); if (t.d) gl.deleteRenderbuffer(t.d); if (t.c) gl.deleteRenderbuffer(t.c); }
    size(cw, ch, over = 1) {
      const gl = this.gl, w = Math.max(2, Math.round(cw * over)), h = Math.max(2, Math.round(ch * over)); if (this.w === w && this.h === h && this.cw === cw && this.ch === ch) return; Object.assign(this, { w, h, cw, ch }); this.canvas.width = cw; this.canvas.height = ch; for (const k of ["ms", "pic", "refl", "b0", "b1", "ldr"]) this.drop(this[k]);
      const m = (this.ms = { w, h, fb: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() }), n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)); gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb); gl.bindRenderbuffer(gl.RENDERBUFFER, m.c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, m.c); gl.bindRenderbuffer(gl.RENDERBUFFER, m.d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, m.d);
      this.pic = this.target(w, h); this.refl = this.target(w >> 1, h >> 1, "depth"); gl.bindTexture(gl.TEXTURE_2D, this.refl.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); this.b0 = this.target(w >> 2, h >> 2); this.b1 = this.target(w >> 2, h >> 2); this.ldr = this.target(cw, ch, "byte");
    }
    use(P, v, tex = {}) {
      const gl = this.gl; gl.useProgram(P.o); let n = 0;
      for (const [k, t, l] of P.u) {
        if (t === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, tex[k] || null); gl.uniform1i(l, n++); continue; }
        const x = v[k]; if (x === undefined) throw Error(`missing ${k}`); if (t === gl.INT) gl.uniform1i(l, x); else if (t === gl.FLOAT) typeof x === "number" ? gl.uniform1f(l, x) : gl.uniform1fv(l, x); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, x); else gl.uniform3fv(l, x);
      }
    }
    quad(P, v, tex, to) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : this.cw, to ? to.h : this.ch); this.use(P, v, tex); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }

    /** o: {place, day 0..1, time, hist[], wind, eye[x,y], shift, horizon, mist, flock, brush, calm} */
    draw(o) {
      const gl = this.gl, L = o.place, asp = this.w / this.h, day = o.day ?? 1, rad = Math.PI / 180, up = smooth(0.3, 1, day), dawn = smooth(0.12, 0.42, day) * (1 - smooth(0.5, 0.95, day)), night = 1 - smooth(0.16, 0.5, day), az = L.sun[0] * rad;
      const el = night > 0.5 ? 34 * rad : mix(1.5, L.sun[1], up) * rad, sun = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], C = (k) => rgb(L[k]), low = Math.min(1, smooth(0.2, 0.42, day)), tone = (d, n, m) => mix(mix(rgb(n), rgb(m), Math.min(1, dawn * 1.25)), C(d), up);
      const bright = night > 0.5 ? 0.34 * smooth(0.5, 0.8, night) : smooth(0.5, 0, night) * mix(0.75, 1, up), v = {
        uKind: L.kind, uSeed: L.seed, uWater: L.water ?? -999, uTrees: L.trees ?? 1, uAz: [Math.sin(az), Math.cos(az)], uTall: L.tall ?? 15, uLeaf: L.leaf ?? 0, uGrassH: L.grass ?? 0.5, uBloom: L.bloom ?? 0.5, uSnow: L.snow ?? 520, uChop: L.chop ?? 0.5, uIce: L.ice ?? 0, uWet: 0,
        uSun: sun, uSunCol: (night > 0.5 ? [0.42, 0.56, 0.95] : mix(rgb("#ff9a5c"), C("sunlight"), up)).map((x) => x * bright * (night > 0.5 ? 1 : (L.power ?? 3.1))), uZenith: tone("zenith", "#0a1230", "#3a4c86"), uHorizon: tone("horizon", "#1d2c55", "#f0a58c"), uFog: tone("fog", "#182548", "#b99aa8"), uGlow: mix([0.5, 0.2, 0.12], C("glow"), up).map((x) => x * low * (L.shine ?? 1)), uAmb: tone("ambient", "#1b2a55", "#6d6f9c").map((x) => x * mix(0.62, 1, up)), uBounce: C("grassB").map((x) => x * mix(0.05, 0.5, up)),
        uCloudA: tone("cloudA", "#26345f", "#ffc0a0"), uCloudB: tone("cloudB", "#121b3c", "#7c6f9c"), uMoon: [-0.10, 0.47, 0.877], uFogK: (L.haze ?? 0.00022) * mix(1.5, 1, up), uFogH: L.fogH ?? 0.012, uMist: o.mist ?? 0, uNight: night, uClouds: L.clouds ?? 0.5, uDusk: 0, uSeedS: L.seed, uShade: (L.shade ?? 0.72) * mix(0.3, 1, up), uCalm: o.calm ?? 0.8, uTime: o.time ?? 0, uWind: o.wind ?? 0.25, uHist: o.hist || new Float32Array(HIST), uFlock: o.flock ?? -1,
        uEye: [(o.eye?.[0] || 0) * 0.55, 1.75 + (o.eye?.[1] || 0) * 0.22, -0.4], uF: [(o.zoom ?? 3) / asp, o.zoom ?? 3], uShift: [o.shift ?? 0, o.horizon ?? -0.26], uMirror: 0, uRes: [this.w, this.h], uExp: L.exposure ?? 0.74, uBrush: o.brush ?? 0.75, uR: (o.stroke ?? 1) * Math.max(1, this.ch / 760), uPx: [1 / this.cw, 1 / this.ch], uKnee: 0, uStep: [0, 0],
      };
      for (const [u, k] of [["uGrassA", "grassA"], ["uGrassB", "grassB"], ["uRock", "rock"], ["uSoil", "soil"], ["uTreeA", "treeA"], ["uTreeB", "treeB"], ["uCropA", "cropA"], ["uCropB", "cropB"], ["uFlowerA", "flowerA"], ["uFlowerB", "flowerB"], ["uDeep", "deep"], ["uShallow", "shallow"]]) v[u] = L[k] ? C(k) : [0.2, 0.2, 0.2];
      const T = { uA: this.A, uB: this.B, uCards: this.cards }; gl.disable(gl.BLEND); gl.bindVertexArray(this.none);
      if (this.baked !== L) { this.baked = L; const m = things(L.things || []); this.pn = m.length / 17; gl.bindBuffer(gl.ARRAY_BUFFER, this.pbo); gl.bufferData(gl.ARRAY_BUFFER, m, gl.STATIC_DRAW); gl.disable(gl.DEPTH_TEST); this.quad(this.p.shape, v, {}, this.shape); this.quad(this.p.bake, v, { uT: this.shape.t }, { fb: this.bakeFb, w: GW, h: GH }); }
      const scene = (to) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.viewport(0, 0, to.w, to.h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
        gl.bindVertexArray(this.vao); this.use(this.p.ground, v, T); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0); gl.bindVertexArray(this.none);
        if (this.pn) { gl.bindVertexArray(this.props); this.use(this.p.prop, v, T); gl.drawArrays(gl.TRIANGLES, 0, this.pn); gl.bindVertexArray(this.none); }
        const main = !v.uMirror; if (main) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); if (v.uTrees > 0) { this.use(this.p.tree, v, T); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, main ? TREES : TREES >> 1); } gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        if (main && v.uGrassH > 0) { this.use(this.p.grass, v, T); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 10, o.small ? BLADES >> 2 : BLADES); if (v.uBloom > 0) { this.use(this.p.flower, v, T); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, FLOWERS); } }
        if (main && v.uFlock >= 0) { this.use(this.p.bird, v, T); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 9); }
        if (main && v.uWater > -900) { this.use(this.p.water, v, { ...T, uRefl: this.refl.t }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 32); }
        this.use(this.p.sky, v, T); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      if (v.uWater > -900) { v.uMirror = 1; scene(this.refl); v.uMirror = 0; gl.bindTexture(gl.TEXTURE_2D, this.refl.t); gl.generateMipmap(gl.TEXTURE_2D); }
      scene(this.ms); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.pic.fb); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.disable(gl.DEPTH_TEST);
      this.quad(this.p.down, { uStep: [3 / this.w, 0], uKnee: 0.95 }, { uT: this.pic.t }, this.b0); this.quad(this.p.down, { uStep: [0, 6 / this.h], uKnee: 0 }, { uT: this.b0.t }, this.b1);
      this.quad(this.p.tone, v, { uT: this.pic.t, uB1: this.b1.t }, this.ldr); this.quad(this.p.brush, v, { uT: this.ldr.t }, null);
    }
  };
}
