varying float vA; varying vec3 vC;
void main(){
  float r=length(gl_PointCoord-.5)*2.;
  float a=(1.-smoothstep(.25,1.,r))*vA*.9;
  if(a<.01) discard;
  gl_FragColor=vec4(vC*.82,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
