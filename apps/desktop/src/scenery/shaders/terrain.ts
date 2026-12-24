import { AIR, GH, GRID, GW, HEAD, LOOK, MW, NOISE, TRACK, VIEW, WIND, WORLD } from "./common";

export const SHAPE = `${HEAD}${NOISE}${WORLD}${GRID}
in vec2 uv; out vec4 o; void main(){ vec2 g=(gl_FragCoord.xy-.5)/vec2(${GW - 1},${GH - 1}); float z=gz(g.y); vec2 p=vec2(gx(g.x,z),z); float e=max(.12,z*.0045); vec3 q[3]=vec3[3](vec3(p,0.),vec3(p+vec2(e,0),0.),vec3(p+vec2(0,e),0.)); for(int i=0;i<3;i++) q[i].z=ground(q[i].xy,9); vec3 n=normalize(vec3(q[0].z-q[1].z,e,q[0].z-q[2].z)); o=vec4(q[0].z,n.x,n.z,0.); }`;

export const BAKE = `${HEAD}${NOISE}${GRID}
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

export const GROUND_V = `${HEAD}${GRID}${VIEW}uniform sampler2D uA,uB; uniform float uWater; out vec3 vP; out vec2 vG; out vec4 vA,vB;
void main(){ ivec2 i=ivec2(min((gl_VertexID%${MW})*2,${GW - 1}),gl_VertexID/${MW}); vA=texelFetch(uA,i,0); vB=texelFetch(uB,i,0); vec2 g=vec2(i)/vec2(${GW - 1},${GH - 1}); float z=gz(g.y); vP=vec3(gx(g.x,z),vA.x,z); vG=(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}); vec3 p=vP; if(uMirror>.5) p.y=2.*uWater-p.y; gl_Position=seen(p); }`;

export const GROUND_F = `${HEAD}${NOISE}uniform int uKind; uniform float uSeed,uWater;${VIEW}${WIND}${AIR}${LOOK}${TRACK}
uniform vec4 uShadows[32];
uniform sampler2D uA,uB; in vec3 vP; in vec2 vG; out vec4 o;
float bump(vec2 p,float px){ float a=0.,b=.5,f=1.; for(int i=0;i<5;i++){ float w=1.-smoothstep(.25,.7,px*f); if(w<=0.) break; a+=b*w*(n2(p*f)-.5); f*=2.13; b*=.55; } return a; }
void main(){
  if(uMirror>.5&&vP.y<uWater) discard; vec4 vA=texture(uA,vG), vB=texture(uB,vG); vec2 p=vP.xz; float z=length(vP-uEye), px=z*.0024; vec3 n=normalize(vec3(vA.y,sqrt(max(1.-vA.y*vA.y-vA.z*vA.z,.01)),vA.z));
  float slope=1.-n.y, ao=vB.x, c=vB.z, k=vB.w, rocky=smoothstep(.20,.42,slope+.16*(c-.5)); vec3 q=vP; float s1=uKind==4?.55:.9;
  float e=max(px*1.2,.03), b0=bump(p*s1,px*s1), bx=bump((p+vec2(e,0))*s1,px*s1), bz=bump((p+vec2(0,e))*s1,px*s1); float amt=(uKind==4?.10:mix(.35,1.1,rocky));
  float cr=bump(vec2(p.x*.09+vP.y*.05,vP.y*.21+p.y*.05),px*.2); n=normalize(n+vec3(b0-bx,0.,b0-bz)/e*amt*.9+rocky*vec3(cr*.8,cr*.3,0.));
  vec3 grass=mix(uGrassA,uGrassB,clamp(1.6*n2(p*.09+3.)-.3+b0*.8+.5*(c-.5),0.,1.))*.82, col=grass; float w=gust(p);
  if(uKind==3){ vec2 g=p*vec2(.0125,.0095)+.35*vec2(n2(p*.01),n2(p*.01+5.)), i=floor(g); float id=h2(i+uSeed), a=h2(i+3.7)*3.1, near=smoothstep(48.,110.,z); vec2 f=abs(fract(g)-.5); float row=sin(dot(p,vec2(cos(a),sin(a)))*2.1), far=1.-smoothstep(.16,.5,px*1.4); vec3 crop=id<.36?uCropA:id<.66?uCropB:mix(grass,uGrassB,id); crop*=1.-.34*far*(.5-.5*row)*step(id,.72); col=mix(grass,crop,near*smoothstep(.49,.455,max(f.x,f.y))); }
  if(uKind!=4){ col*=1.+.24*(n2(p*.55)-.5)*(1.-smoothstep(30.,90.,z))+.30*clamp(w-.5,-.5,1.3)*(1.-rocky)*smoothstep(14.,40.,z); vec3 rock=uRock*(.72+.75*(c*.6+cr+.15)); float band=n2(vec2(vP.y*.085+3.*n2(p*.004),(p.x+p.y)*.0017)), thin=n2(vec2(vP.y*.34+2.*n2(p*.011),p.x*.004)); float far=smoothstep(90.,500.,z); rock*=1.-.34*far*smoothstep(.54,.60,band)*smoothstep(.74,.66,band)+.22*far*smoothstep(.72,.80,band)-.20*far*smoothstep(.62,.70,thin)*(1.-smoothstep(1500.,3200.,z)); col=mix(col,rock,rocky); float forest=smoothstep(.2,.8,vB.y)*smoothstep(260.,1100.,z); col=mix(col,mix(uTreeA,uTreeB,n2(p*.03))*(.50+.7*n2(p*.09)),forest*(1.-rocky*.6)); }
  else { float rip=sin(dot(p,vec2(.35,1.))*7.+6.*n2(p*.35)); float fine=1.-smoothstep(.1,.5,px*2.); col=mix(uSoil,uGrassA,c*.6)*(1.+.11*rip*fine+.14*(n2(p*.06+7.)-.5)); n=normalize(n+vec3(.05,0.,.24)*rip*fine*smoothstep(.3,.6,n2(p*.045))); }
  float hollow=clamp((.86-ao)*2.2,0.,1.), snow=smoothstep(uSnow-260.*hollow,uSnow+170.-260.*hollow,vP.y+130.*(c-.5)+60.*cr)*smoothstep(.66+.2*hollow,.36+.1*hollow,slope+.25*cr); if(uSnow<-50.) snow=smoothstep(.62,.30,slope)*smoothstep(uWater+.2,uWater+1.,vP.y); col=mix(col,vec3(.86,.89,.95),snow);
  float beach=smoothstep(uWater+1.7,uWater+.25,vP.y)*step(-900.,uWater); col=mix(col,uSoil*(.62+.5*n2(p*1.7)),beach*(1.-snow*.8)*(uSnow<-50.?.15:1.)*(1.-rocky*.7)); if(vP.y<uWater+.5) col*=.62;
  float off=trackAway(p), along=1.-smoothstep(.12,.55,px);
  if(abs(off)<2.&&vP.y>uWater+.15){ float edge=.72+.5*(n2(p*.8)-.5), path=smoothstep(edge+.28,edge-.22,abs(off))*(1.-.6*smoothstep(60.,160.,z));
    if(uKind==4||uSnow<-50.){ float step_=fract(p.y*1.5), side=step(.5,fract(p.y*.75))*2.-1.; float print=smoothstep(1.,.45,length(vec2((off-side*.17)/.11,(step_-.5)/.26)))*along; col*=1.-(uKind==4?.34:.2)*print-.04*path; n=normalize(n+vec3(0.,0.,-.3)*print); }
    else { float ruts=smoothstep(.2,.04,abs(abs(off)-.4))*along, grit=n2(p*7.)*along; vec3 earth=uSoil*(.72+.3*n2(p*2.3)+.22*grit); col=mix(col,earth*(1.-.3*ruts),path*(1.-.55*smoothstep(.22,.05,abs(off))*smoothstep(.45,.65,n2(p*1.6)))); n=normalize(mix(n,vec3(0.,1.,0.),path*.6)); } }
  for(int i=0;i<32;i++){ vec4 s=uShadows[i]; if(s.z>0.) col*=1.-s.w*smoothstep(s.z*1.3,s.z*.3,length(p-s.xy)); }
  float sh=sunny(vA.w,p), nl=max(dot(n,uSun),0.), back=pow(max(dot(normalize(vP-uEye),uSun),0.),3.); vec3 light=uSunCol*sh*(nl+.22*back*(1.-rocky)*(1.-snow))+uAmb*ao*(.62+.38*n.y)+uBounce*(1.-n.y)*.5*ao+uBounce*.10;
  o=vec4(hazed(col*light,vP),1.); }`;
