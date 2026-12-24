import { AIR, GH, GRID, GW, HEAD, LOOK, NOISE, VIEW, WIND } from "./common";

export const PROP_V = `${HEAD}${GRID}${VIEW}uniform sampler2D uA; uniform float uWater,uTime,uWind;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec4 aAt; layout(location=4) in vec4 aHow; out vec3 vP,vN,vC; out vec2 vH;
/* aAt: where it stands and its turn. aHow: what moves (1 sails, 2 afloat, 3 a grazing head, 4 a bird circling, 5 flame,
   6 hung cloth), its phase, its pivot (for a bird, the width of its circle; for cloth, the line it hangs from), its glow. */
void main(){ vec3 p=aP,n=aN;
  if(aHow.x>.5&&aHow.x<1.5){ float a=uTime*(.25+.9*uWind)+aHow.y, c=cos(a), s=sin(a); p.xy=mat2(c,s,-s,c)*p.xy; n.xy=mat2(c,s,-s,c)*n.xy; p.y+=aHow.z; }
  if(aHow.x>2.5&&aHow.x<3.5){ float a=-.95*smoothstep(.15,.75,sin(uTime*.37+aHow.y)), c=cos(a), s=sin(a); vec2 neck=vec2(.5,1.05); p.xy=mat2(c,s,-s,c)*(p.xy-neck)+neck; n.xy=mat2(c,s,-s,c)*n.xy; }
  if(aHow.x>1.5&&aHow.x<2.5){ float r=.05*sin(uTime*1.1+aAt.x); p.xy=mat2(cos(r),sin(r),-sin(r),cos(r))*p.xy; p.y+=.06*sin(uTime*1.4+aAt.z); }
  if(aHow.x>3.5&&aHow.x<4.5){ float a=uTime*(.16+.02*sin(aHow.y*5.))+aHow.y, c=cos(a), s=sin(a); p.y+=abs(p.z)*.55*sin(uTime*4.2+aHow.y*9.)*smoothstep(-.2,.6,sin(uTime*.5+aHow.y*3.));
    p.xz=mat2(-s,c,-c,-s)*p.xz; n.xz=mat2(-s,c,-c,-s)*n.xz; p.xz+=vec2(c,s)*aHow.z; p.y+=.6*sin(uTime*.33+aHow.y*4.); }
  if(aHow.x>4.5&&aHow.x<5.5){ float f=sin(uTime*9.+p.x*11.+aHow.y)*.5+sin(uTime*14.+p.z*13.)*.5; p.y*=1.+.22*f; p.x+=.07*p.y*sin(uTime*6.+aHow.y)+.3*uWind*p.y*p.y; }
  if(aHow.x>5.5){ float h=max(aHow.z-p.y,0.); p.z+=h*(.12+.55*uWind)*sin(uTime*2.3+p.x*2.4+aHow.y)+h*uWind*.35; }
  float c=cos(aAt.w), s=sin(aAt.w); p.xz=mat2(c,s,-s,c)*p.xz; n.xz=mat2(c,s,-s,c)*n.xz;
  vec2 g=vec2(gu(aAt.x,aAt.z),gv(aAt.z)); vP=aAt.xyz+p; vN=n; vC=aC; vH=vec2(aHow.w,textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.).w); vec3 q=vP; if(uMirror>.5) q.y=2.*uWater-q.y; gl_Position=seen(q); }`;

export const PROP_F = `${HEAD}${NOISE}uniform float uWater;${VIEW}${WIND}${AIR}${LOOK}in vec3 vP,vN,vC; in vec2 vH; out vec4 o; void main(){ if(uMirror>.5&&vP.y<uWater) discard; vec3 n=normalize(vN); float sh=sunny(vH.y,vP.xz); vec3 c=vC*(.86+.28*n2(vP.xy*2.3+vP.z)); vec3 l=uSunCol*sh*max(dot(n,uSun),0.)*.8+uAmb*(.55+.45*n.y)+uBounce*.18; vec3 k=c*l+vH.x*vec3(1.,.55,.16)*mix(.35,1.6,max(uNight,1.-smoothstep(.06,.30,uSun.y))); o=vec4(hazed(k,vP),1.); }`;
