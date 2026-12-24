uniform sampler2D tDiffuse; varying vec2 vUv;
void main(){ gl_FragColor=vec4(finish(texture2D(tDiffuse,vUv).rgb,vUv,gl_FragCoord.xy),1.); }
