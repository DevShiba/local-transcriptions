import { AIR, GH, GRID, GW, HEAD, LOOK, NOISE, TRACK, VIEW, WIND } from "./common";

export const TREE_V = `${HEAD}${NOISE}${GRID}${VIEW}${WIND}uniform int uKind; uniform sampler2D uA,uB; uniform vec3 uSun; uniform float uWater,uTall,uLeaf; out vec2 vUV; out vec3 vP; out vec4 vK;
void main(){ float id=float(gl_InstanceID); float r1=h1(id,1.),r2=h1(id,2.),r3=h1(id,3.),r4=h1(id,4.),r5=h1(id,5.); float z=40.*pow(2300./40.,pow(r1,.82)); vec2 g=vec2(r2,gv(z)); vec4 a=textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.), b=textureLod(uB,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.);
  if(r3>b.y||a.x<uWater+.6){ gl_Position=vec4(2,2,2,1); return; }
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); float tall=uTall*(.55+.8*r4*r4+.25*r5)*(1.+.25*smoothstep(500.,1800.,z)), cell=r5<uLeaf?4.+floor(r4*2.99):floor(r4*3.99); if(uLeaf>1.5) cell=r5<.55?7.:4.+floor(r4*2.99); float wide=cell>6.5?.24:cell>3.5?.92:.62; if(cell>3.5&&cell<6.5) tall*=.72;
  vec3 p=vec3(gx(g.x,z),a.x-.25,z); float w=gust(p.xz); p.x+=(c.x-.5)*tall*wide; p.y+=c.y*tall; p.x+=c.y*c.y*tall*(.004+.050*lean(p.xz))*(.6+.4*sin(uTime*(1.6+r4)+id)); vP=p; vUV=vec2((cell+.5+(uSun.x<0.?1.:-1.)*(c.x-.5)*.94)/12.,1.-c.y); vK=vec4(r4,r5,a.w,b.x); if(uMirror>.5) p.y=2.*uWater-p.y; gl_Position=seen(p); }`;

export const TREE_F = `${HEAD}${NOISE}uniform float uWater;${VIEW}${WIND}${AIR}${LOOK}uniform sampler2D uCards; uniform float uLeaf; in vec2 vUV; in vec3 vP; in vec4 vK; out vec4 o;
void main(){ vec4 t=texture(uCards,vUV); float a=clamp((t.a-.42)/max(fwidth(t.a),.001)+.5,0.,1.); if(uMirror>.5) a=step(.5,t.a); if(a<.03) discard; t.rgb/=max(t.a,.2);
  vec3 c=mix(uTreeA,uTreeB,clamp(vK.x*.8+t.g*.5-.15,0.,1.)); float side=clamp(t.r*1.25-.12,0.,1.), sh=sunny(vK.z,vP.xz), back=pow(max(dot(normalize(vP-uEye),uSun),0.),4.); if(uSnow<-50.) c=mix(c,vec3(.84,.88,.95),smoothstep(.45,.8,t.r)*.8);
  vec3 l=uSunCol*sh*(side*side*.95+back*(.25+.9*(1.-t.a*t.b))*.55)+uAmb*(.35+.75*t.r)*(.5+.5*vK.w); o=vec4(hazed(c*l,vP),a); }`;

/* Grass stands short round what was set down, so it is not lost in the meadow. */
const CLEARED = `uniform vec4 uShadows[48]; float cleared(vec2 p){ float k=1.; for(int i=0;i<20;i++){ vec4 s=uShadows[i]; if(s.z>0.) k*=mix(.3,1.,smoothstep(s.z*.7,s.z*1.5,distance(p,s.xy))); } return k; }`;

export const GRASS_V = `${HEAD}${NOISE}${GRID}${VIEW}${WIND}${TRACK}${CLEARED}uniform int uKind; uniform sampler2D uA,uB; uniform float uWater,uGrassH; out vec4 vK; out vec3 vP;
void main(){ float id=float(gl_InstanceID), r1=h1(id,11.),r2=h1(id,12.),r3=h1(id,13.),r4=h1(id,14.),r5=h1(id,15.); float z=1.25*pow(52./1.25,pow(r1,.74)); vec2 g=vec2(r2,gv(z)); vec4 a=textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.), b=textureLod(uB,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.);
  float tuft=smoothstep(.25,.75,n2(vec2(gx(g.x,z),z)*.55)); if(a.x<uWater+.5||a.y*a.y+a.z*a.z>.35||uGrassH<=0.){ gl_Position=vec4(2,2,2,1); return; }
  float t=float(gl_VertexID>>1)/4., sd=float(gl_VertexID&1)*2.-1., seeds=step(.982,r5), H=uGrassH*(.45+.75*r3)*(.55+.75*tuft)*smoothstep(60.,22.,z)*mix(.55,1.,smoothstep(.2,.45,n2(vec2(gx(g.x,z),z)*.19+4.)))*(1.+.9*seeds)*smoothstep(.45,1.5,abs(trackAway(vec2(gx(g.x,z),z)))), wd=(.0042+.0019*z)*(1.-t*t)*(.7+.6*r5)*mix(1.,.45+1.5*smoothstep(.68,.95,t),seeds); vec3 p=vec3(gx(g.x,z),a.x-.03,z); H*=cleared(p.xz); float w=gust(p.xz), an=(r4-.5)*1.9;
  float bend=(.16*an+.05+.80*lean(p.xz)+.10*sin(uTime*(2.5+2.*r4)+id)*(.3+w)); bend=clamp(bend,-1.4,1.5); p.x+=H*bend*t*t*.9+sd*wd; p.y+=H*t*(1.-.24*bend*bend*t); p.z+=H*(r5-.5)*.5*t*t; vP=p; vK=vec4(t,clamp(.35*r3+1.6*n2(vP.xz*.09+3.)-.45+.5*(b.z-.5)+seeds*smoothstep(.6,.9,t),0.,1.),a.w,tuft+.6*w+seeds*t); gl_Position=seen(p); }`;

export const GRASS_F = `${HEAD}${NOISE}uniform float uWater;${VIEW}${WIND}${AIR}${LOOK}in vec4 vK; in vec3 vP; out vec4 o;
void main(){ vec3 c=mix(uGrassA,uGrassB,vK.y); float t=vK.x, sh=sunny(vK.z,vP.xz), back=pow(max(dot(normalize(vP-uEye),uSun),0.),3.); if(uSnow<-50.) c=mix(c,vec3(.8,.84,.92),smoothstep(.3,.9,t));
  vec3 l=uSunCol*sh*(.10+.46*t*t+.95*back*t)*(.62+.38*vK.w)+uAmb*(.16+.62*t); o=vec4(hazed(c*l*(.42+.58*t)*mix(.62,1.,smoothstep(1.5,9.,vP.z)),vP),1.); }`;

export const FLOWER_V = `${HEAD}${NOISE}${GRID}${VIEW}${WIND}${TRACK}${CLEARED}uniform sampler2D uA,uB; uniform float uWater,uGrassH,uBloom; out vec2 vC; out vec4 vK; out vec3 vP;
void main(){ float id=float(gl_InstanceID), r1=h1(id,21.),r2=h1(id,22.),r3=h1(id,23.),r4=h1(id,24.); float z=1.7*pow(46./1.7,pow(r1,.8)); vec2 g=vec2(r2,gv(z)); vec4 a=textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.); vec2 at=vec2(gx(g.x,z),z); float patchy=smoothstep(.42,.66,n2(at*.13+7.)+.35*(n2(at*.5)-.5));
  if(r3>patchy*uBloom||a.x<uWater+.6||abs(trackAway(at))<.9){ gl_Position=vec4(2,2,2,1); return; } vC=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; float H=uGrassH*(.75+.5*r4)*cleared(at), w=gust(at), bend=clamp(.04+.80*lean(at),-1.3,1.4), R=.022+.0021*z; vec3 p=vec3(at.x+H*bend*.8,a.x+H*(1.-.22*bend*bend),z); p.xy+=vC*R*(.7+.6*r3/max(patchy,.1)); vP=p; vK=vec4(r4,h1(id,25.),a.w,h1(id,26.)*6.3); gl_Position=seen(p); }`;

export const FLOWER_F = `${HEAD}${NOISE}uniform float uWater;${VIEW}${WIND}${AIR}${LOOK}uniform vec3 uFlowerA,uFlowerB; in vec2 vC; in vec4 vK; in vec3 vP; out vec4 o;
void main(){ float r=length(vC), a=atan(vC.y,vC.x)+vK.w, e=.62+.30*abs(sin(a*2.5)); if(r>e) discard; vec3 c=vK.y<.62?uFlowerA:uFlowerB; c=mix(c*(.65+.5*r),c*.32,smoothstep(.26,.18,r)); float back=pow(max(dot(normalize(vP-uEye),uSun),0.),3.); o=vec4(hazed(c*(uSunCol*sunny(vK.z,vP.xz)*(.55+.9*back)+uAmb*.9),vP),1.); }`;

/* Plants the layout rooted one by one: bushes, reeds, stands of flowers, birches. */
export const PLACED_V = `${HEAD}${NOISE}${GRID}${VIEW}${WIND}uniform sampler2D uA; uniform vec3 uSun; uniform float uWater;
layout(location=0) in vec3 aFoot; layout(location=1) in vec4 aShape; layout(location=2) in vec3 aLeaf; layout(location=3) in vec3 aBloom;
out vec2 vUV; out vec3 vP, vLeaf, vBloom; out vec2 vK;
void main(){ float id=float(gl_InstanceID); vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); vec3 p=aFoot; vec2 g=vec2(gu(p.x,p.z),gv(p.z)); float lit=textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.).w;
  float tall=aShape.x, sway=(.012+.13*lean(p.xz))*aShape.w*(.7+.3*sin(uTime*(1.7+fract(id*.37))+id)); p.x+=(c.x-.5)*aShape.y+c.y*c.y*tall*sway; p.y+=c.y*tall; vP=p; vLeaf=aLeaf; vBloom=aBloom;
  vUV=vec2((aShape.z+.5+(uSun.x<0.?1.:-1.)*(c.x-.5)*.96)/12.,1.-c.y); vK=vec2(lit,fract(id*.618)); if(uMirror>.5) p.y=2.*uWater-p.y; gl_Position=seen(p); }`;
export const PLACED_F = `${HEAD}${NOISE}uniform float uWater;${VIEW}${WIND}${AIR}${LOOK}uniform sampler2D uCards; in vec2 vUV; in vec3 vP, vLeaf, vBloom; in vec2 vK; out vec4 o;
void main(){ vec4 t=texture(uCards,vUV); float a=clamp((t.a-.42)/max(fwidth(t.a),.001)+.5,0.,1.); if(uMirror>.5) a=step(.5,t.a); if(a<.03) discard; t.rgb/=max(t.a,.2);
  float bloom=step(t.b,t.r*.55), bark=step(t.r*1.55,t.b);
  vec3 c=mix(vLeaf*(.6+.8*t.g)*(.85+.45*vK.y), vBloom*(.3+.42*t.g), bloom); c=mix(c,mix(vec3(.68,.66,.6),vec3(.035),step(.56,t.g)),bark);
  float side=clamp(mix(t.r,t.b,bark)*1.25-.1,0.,1.), sh=sunny(vK.x,vP.xz), back=pow(max(dot(normalize(vP-uEye),uSun),0.),3.); if(uSnow<-50.) c=mix(c,vec3(.84,.88,.95),smoothstep(.42,.75,side)*.75*(1.-bark));
  vec3 l=uSunCol*sh*(side*side*mix(1.05,.55,bloom)+back*.55*(1.-bark))+uAmb*(.42+.8*side); o=vec4(hazed(c*l,vP),a); }`;
