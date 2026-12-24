// Rust가 움직인 눈송이 (xyz, 크기)
attribute vec4 aFlake;
uniform float uScale;
varying float vA; varying vec3 vC;
void main(){
  vec4 mv=viewMatrix*vec4(aFlake.xyz,1.);
  gl_Position=projectionMatrix*mv;
  float px=aFlake.w*1.35*uScale/max(.1,-mv.z);
  gl_PointSize=clamp(px,1.6,uScale*.067);
  vA=min(1.,px/1.6)*smoothstep(1.2,6.,-mv.z)*(1.-smoothstep(80.,150.,-mv.z));
  vA*=mix(1.,.5,smoothstep(.015,.058,px/uScale));
  float d=length(aFlake.xz);
  float warm=exp(-d*d/1500.)*(1.-smoothstep(10.,75.,aFlake.y));
  vC=mix(vec3(.62,.75,1.),vec3(1.15,.86,.55),warm);
}
