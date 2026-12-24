import { AIR, GH, GRID, GW, HEAD, NOISE, VIEW, WIND } from "./common";

/* What the air carries: 0 chimney smoke, 1 snow, 2 autumn leaves, 3 petals, 4 fireflies. */
export const DRIFT_V = `${HEAD}${NOISE}${GRID}${VIEW}uniform float uWater;${WIND}${AIR}uniform int uMode; uniform vec4 uChimney[4]; uniform vec3 uLeafA,uLeafB; uniform sampler2D uA;
out vec2 vC; out vec4 vCol; out vec3 vP;
void main(){ float id=float(gl_InstanceID), r1=h1(id,51.), r2=h1(id,52.), r3=h1(id,53.), r4=h1(id,54.); vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vC=c;
  vec3 p; float size=.05, spin=0., squash=1.; vec4 col=vec4(1.);
  vec3 lit=uAmb*.62+uSunCol*.26;
  if(uMode==0){ vec4 ch=uChimney[gl_InstanceID%4]; if(ch.w<.5){ gl_Position=vec4(2,2,2,1); return; }
    float age=fract(uTime*.075+r1); float push=.35+7.5*lean(ch.xz)+2.2*uWind;
    p=ch.xyz+vec3(age*age*push+.5*age*sin(uTime*.9+r2*6.28+age*7.), age*(6.5-2.5*uWind), (r3-.5)*age*1.6); size=.26+1.5*age*(.7+.6*r4);
    col=vec4(mix(lit,mix(uFog,uHorizon,.5),.45)*(.8+.3*r2), smoothstep(0.,.08,age)*pow(1.-age,1.25)*.5); }
  else { float z=(uMode==1?3.5:8.)+52.*r3*r3+2.*r4; float wide=z*.75+4.;
    float fall=uMode==1?.8+.5*r2:uMode==2?.55+.35*r2:.3+.25*r2;
    float x=mod(r1*wide*2.+uTime*(.25+2.6*uWind)*(.6+r4)+.7*sin(uTime*(.5+r2)+id),wide*2.)-wide;
    float y=mod(r2*11.-uTime*fall,11.)-1.; p=vec3(x,y+1.2,z); spin=uTime*(1.+2.*r4)+id;
    if(uMode==1){ size=.018+.022*r4; col=vec4(lit*.7+vec3(.3-.24*uNight),.82-.25*uNight); }
    else if(uMode==2){ size=.055+.035*r4; squash=.25+.75*abs(sin(spin*1.3)); col=vec4(mix(uLeafA,uLeafB,r2)*(uAmb*.7+uSunCol*.45),.95); }
    else if(uMode==3){ size=.035+.02*r4; squash=.35+.65*abs(sin(spin)); col=vec4(mix(uLeafA,uLeafB,step(.6,r2))*(uAmb*.8+uSunCol*.4),.9); }
    else { z=4.+34.*r3; x=(r1-.5)*z*1.1; vec2 at=vec2(x,z)+1.6*vec2(sin(uTime*.23*(1.+r2)+id),cos(uTime*.19+id*1.7)); vec2 g=vec2(gu(at.x,at.y),gv(at.y)); float ground=textureLod(uA,(g*vec2(${GW - 1},${GH - 1})+.5)/vec2(${GW},${GH}),0.).x;
      p=vec3(at.x,max(ground,-40.)+.35+1.3*r4+.25*sin(uTime*.8+id),at.y); float blink=pow(max(0.,sin(uTime*(.8+r2)+id*2.3)),5.); size=.11; spin=0.; col=vec4(vec3(1.5,1.9,.55)*(.4+2.2*blink),blink*smoothstep(.25,.6,uNight)); } }
  float cs=cos(spin), sn=sin(spin); vec2 q=mat2(cs,sn,-sn,cs)*vec2(c.x,c.y*squash); p.xy+=q*size; vP=p; vCol=col; gl_Position=seen(p); }`;

export const DRIFT_F = `${HEAD}${NOISE}uniform int uMode; uniform float uWater;${VIEW}${WIND}${AIR}in vec2 vC; in vec4 vCol; in vec3 vP; out vec4 o;
void main(){ float d=length(vC); float a=uMode==0?smoothstep(1.,.1,d+.45*(n2(vC*2.3+vP.xy*3.)-.5)):uMode==4?exp(-d*d*4.):uMode==2?smoothstep(1.,.75,abs(vC.x)+abs(vC.y)*(1.3+.6*vC.y*vC.y)):smoothstep(1.,.6,d); a*=vCol.a; if(a<.01) discard; o=vec4(uMode==4?vCol.rgb:hazed(vCol.rgb,vP),a); }`;
