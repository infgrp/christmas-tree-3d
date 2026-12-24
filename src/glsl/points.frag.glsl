varying vec3 vC;
void main(){
  float r=length(gl_PointCoord-.5)*2.;
  if(r>1.) discard;
  float core=1.-smoothstep(.12,.42,r), glow=pow(1.-r,2.6);
  gl_FragColor=vec4(vC*(core*2.2+glow*.5)+vec3(core*core)*.35*max(vC.r,max(vC.g,vC.b)),1.);
}
