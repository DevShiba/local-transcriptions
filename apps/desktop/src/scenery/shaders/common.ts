export const GW = 1024;
export const GH = 768;
export const MW = 512;
export const HIST = 48;

export const NOISE = `
uint hu(uvec2 q){ q=q*uvec2(1597334673u,3812015801u); uint n=(q.x^q.y)*1597334673u; return n^(n>>15); }
float h2(vec2 p){ return float(hu(uvec2(ivec2(floor(p))+ivec2(40000))))/4294967295.; }
float h1(float a,float b){ return h2(vec2(a,b)); }
vec3 nd(vec2 p){ vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.); float a=h2(i),b=h2(i+vec2(1,0)),c=h2(i+vec2(0,1)),d=h2(i+vec2(1,1)); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx)); }
float n2(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
const mat2 RT=mat2(1.6,1.2,-1.2,1.6);
float fbm(vec2 p,int o){ float a=0.,b=.5; for(int i=0;i<o;i++){ a+=b*n2(p); b*=.5; p=RT*p; } return a/(1.-b*2.+1e-4); }`;

export const WORLD = `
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

export const GRID = `
const float ZN=1.2, ZF=5200., ZA=20., ZK=5.5645;
float gz(float v){ return ZN+ZA*(exp(ZK*v)-1.); } float gv(float z){ return log(max(z-ZN,0.)/ZA+1.)/ZK; }
float gx(float u,float z){ return (u*2.-1.)*(z*1.32+3.); } float gu(float x,float z){ return x/(z*1.32+3.)*.5+.5; }`;

export const VIEW = `
uniform vec3 uEye; uniform vec2 uF, uShift; uniform float uMirror;
vec4 seen(vec3 p){ vec3 q=p-uEye; return vec4(uF.x*q.x+uShift.x*q.z,uF.y*q.y+uShift.y*q.z,1.0001*q.z-.5,q.z); }`;

export const WIND = `
uniform float uTime, uWind, uHist[${HIST}];
float said(float d){ float k=clamp(d*.115,0.,${HIST - 2}.); int i=int(k); return mix(uHist[i],uHist[i+1],fract(k)); }
float gust(vec2 p){ float d=length(p), a=n2(p*.045-vec2(uTime*.55,uTime*.22)), v=said(d); return uWind*(.35+.9*a)+abs(v)*(1.05+.75*sin(d*.22-uTime*6.+3.*a)); }
/* The same gust with a direction: each voice blows from its own side. */
float lean(vec2 p){ float d=length(p), a=n2(p*.045-vec2(uTime*.55,uTime*.22)), v=said(d); return uWind*(.35+.9*a)*(1.-min(abs(v)*1.6,1.))+v*(1.05+.75*sin(d*.22-uTime*6.+3.*a)); }`;

export const AIR = `
uniform vec3 uSun, uSunCol, uZenith, uHorizon, uFog, uGlow, uAmb, uBounce; uniform float uFogK, uFogH, uMist, uNight, uClouds, uDusk; uniform vec2 uRes;
vec3 skyBase(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uHorizon,uZenith,1.-exp(-y*4.6)); float s=max(dot(d,uSun),0.); c+=uGlow*(.34*pow(s,5.)+.55*pow(s,38.)+.8*pow(s,320.))*(1.-uNight); return c; }
vec3 hazed(vec3 c,vec3 p){
  vec3 r=p-uEye; float l=length(r); vec3 d=r/l; float dy=r.y*uFogH, base=uFogK*exp(-max(uEye.y-uWater*step(-900.,uWater),0.)*uFogH*.2);
  float a=base*l*(abs(dy)<1e-3?1.:(1.-exp(-dy))/dy); a*=.72+.56*n2(p.xz*.006+vec2(uTime*.02,0.)); float f=1.-exp(-min(a,9.)); f=mix(f,1.,uMist*smoothstep(-.4,1.,.3+l*.02));
  float s=max(dot(d,uSun),0.); return mix(c,mix(uFog,uHorizon,.35)+uGlow*(.30*pow(s,5.)+.30*pow(s,24.))*(1.-uNight),f);
}`;

export const TRACK = `
uniform vec3 uTrack, uTrackEnd;
/* Metres from the middle of the track: uTrack is from, to, wave; uTrackEnd is where it ends, turns. */
float trackAway(vec2 p){ float s=smoothstep(3.,uTrackEnd.x,p.y); float x=mix(uTrack.x,uTrack.y,s)+uTrack.z*sin(p.y*uTrackEnd.y); return p.y>uTrackEnd.x+2.?99.:p.x-x; }`;

export const LOOK = `
uniform vec3 uGrassA,uGrassB,uRock,uSoil,uTreeA,uTreeB,uCropA,uCropB; uniform float uSnow, uWet;
uniform float uShade;
float sunny(float up,vec2 p){ float t=uSun.y/max(length(uSun.xz),.05); vec2 q=p/(110.+.16*length(p))+vec2(-uTime*.013,uTime*.004); float c=smoothstep(.36,.60,n2(q)*.68+n2(q*2.7)*.32); return smoothstep(-.012,.05,t-up)*mix(1.,c,uShade*smoothstep(3.,16.,length(p))); }`;

export const HEAD =
  "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n";

export const FULL = `${HEAD}out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1); uv=p; gl_Position=vec4(p*2.-1.,.99999,1.); }`;
