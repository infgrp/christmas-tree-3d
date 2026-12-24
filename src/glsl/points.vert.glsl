// 꼬마전구·별·마법 가루가 함께 쓰는 점 셰이더
attribute float aSize;
attribute vec3 aColor;
uniform float uScale;
varying vec3 vC;
#ifdef DUST
attribute vec4 aSeed;
uniform float uTime;
#endif
#ifdef TRAIL
attribute float aBirth;
attribute vec3 aVel;
uniform float uTime;
#endif
void main(){
  vec3 p=position; vC=aColor; float s=aSize;
#ifdef DUST
  float h=fract(aSeed.x+uTime*.02*(.6+aSeed.y));
  float a=aSeed.z*6.283+h*22.+uTime*.12;
  float r=(1.-h)*25.5+1.6+2.4*aSeed.w;
  p=vec3(cos(a)*r,4.+h*70.,sin(a)*r);
  float tw=.5+.5*sin(uTime*(2.+3.*aSeed.y)+aSeed.w*40.);
  vC*=tw*tw*smoothstep(0.,.08,h)*(1.-smoothstep(.93,1.,h));
#endif
#ifdef TRAIL
  float age=uTime-aBirth;
  p+=aVel*age+vec3(0.,-.55*age*age,0.);
  float k=clamp(1.-age/3.6,0.,1.);
  vC*=k*k*(.6+.6*sin(uTime*18.+aBirth*90.)); s*=.5+k;
#endif
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
#ifdef SKY
  gl_PointSize=s*uScale;
#else
  float px=s*uScale/max(.1,-mv.z);
  vC*=min(1.,px/2.2);            // 멀어서 한 점보다 작아지면 밝기로 줄인다
  gl_PointSize=clamp(px,2.2,uScale*.2);
#endif
}
