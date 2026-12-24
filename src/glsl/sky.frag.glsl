// 해 진 뒤의 푸른 하늘, 오로라, 달
varying vec3 vDir;
uniform float uTime;
uniform vec3 uMoon;
void main(){
  vec3 d=normalize(vDir);
  float y=d.y;
  vec3 col=mix(vec3(.075,.17,.42),vec3(.022,.052,.19),smoothstep(.05,.42,y));
  col=mix(col,vec3(.006,.012,.055),smoothstep(.35,.95,y));
  float side=.5+.5*dot(normalize(d.xz+1e-4),normalize(vec2(.55,-.8)));
  vec3 dusk=mix(vec3(.12,.24,.52),vec3(.78,.36,.42),side*side*side);
  col=mix(dusk,col,smoothstep(-.02,.30,y));

  float ang=atan(d.x,-d.z);
  for(int i=0;i<3;i++){
    float f=float(i);
    float w=fbm2(vec2(ang*1.6+f*7.3+uTime*.02,uTime*.035+f));
    float base=.20+.115*f+.26*(w-.5)+.05*sin(ang*2.3+f*2.+uTime*.06);
    float h=y-base;
    float body=smoothstep(-.012,.03,h)*exp(-max(h,0.)*(7.5-f));
    float rays=.35+.9*vnoise(vec2(ang*34.+w*14.,uTime*.22+f*9.))*vnoise(vec2(ang*9.-uTime*.05,f*5.));
    float patchy=smoothstep(.28,.72,vnoise(vec2(ang*1.9+f*3.7-uTime*.03,f*11.)));
    vec3 c=mix(vec3(.10,.95,.58),vec3(.50,.22,.95),smoothstep(.0,.24,h));
    col+=c*body*rays*patchy*(.52-.12*f);
  }

  float m=dot(d,uMoon);
  float disc=smoothstep(.99905,.99922,m);
  vec3 u=normalize(cross(vec3(0,1,0),uMoon)), v=cross(uMoon,u);
  vec2 q=vec2(dot(d,u),dot(d,v))*36.;
  vec3 moon=vec3(1.05,1.0,.9)*(1.25-.55*smoothstep(.42,.68,fbm2(q*2.2+4.)));
  col+=vec3(.42,.55,.95)*(pow(max(m,0.),900.)*.55+pow(max(m,0.),60.)*.16);
  col=mix(col,moon,disc);
  gl_FragColor=vec4(col,0.); // 알파 0 = 하늘이 보이는 자리
}
