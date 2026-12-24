// 마지막 색 보정: 비네트, 따뜻한 하이라이트, 띠 방지용 미세 입자
uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
void main(){
  vec3 c=texture2D(tDiffuse,vUv).rgb;
  float l=dot(c,vec3(.299,.587,.114));
  c=mix(vec3(l),c,1.14);
  c=mix(c,c*c*(3.-2.*c),.28);
  c+=vec3(.018,.004,-.012)*smoothstep(.5,1.,l)+vec3(-.004,0.,.014)*(1.-smoothstep(0.,.4,l));
  vec2 q=vUv-.5; c*=1.-dot(q,q)*.62;
  c+=(fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;
  gl_FragColor=vec4(c,1.);
}
