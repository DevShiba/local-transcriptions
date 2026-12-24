import { HEAD, NOISE } from "./common";

export const DOWN_F = `${HEAD}in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uStep; uniform float uKnee; void main(){ vec3 c=vec3(0); float w=0.; for(int i=-5;i<=5;i++){ float g=exp(-float(i*i)*.11); vec3 s=textureLod(uT,uv+uStep*float(i),0.).rgb; s=max(s-uKnee,0.); c+=min(s,vec3(9.))*g; w+=g; } o=vec4(c/w,1.); }`;

export const TONE_F = `${HEAD}${NOISE}in vec2 uv; out vec4 o; uniform sampler2D uT,uB1; uniform float uExp,uTime; vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec3 c=textureLod(uT,uv,0.).rgb+textureLod(uB1,uv,0.).rgb*.42; c=film(c*uExp); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.10); o=vec4(pow(c,vec3(1./2.2)),1.); }`;

export const BRUSH_F = `${HEAD}${NOISE}in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uBrush,uR; void main(){ vec3 mid=textureLod(uT,uv,0.).rgb, best=mid; float low=1e9; if(uBrush>0.) for(int q=0;q<4;q++){ vec2 s=vec2(q&1,q>>1)*2.-1.; vec3 m=vec3(0),v=vec3(0); for(int j=0;j<=3;j++) for(int i=0;i<=3;i++){ vec3 c=textureLod(uT,uv+uPx*uR*s*vec2(i,j),0.).rgb; m+=c; v+=c*c; } m/=16.; v=abs(v/16.-m*m); float e=v.r+v.g+v.b; if(e<low){ low=e; best=m; } } vec3 c=mix(mid,best,uBrush*mix(.45,1.,smoothstep(.05,.5,uv.y))); float g=h2(gl_FragCoord.xy)-.5; o=vec4(c+g*.012,1.); }`;
