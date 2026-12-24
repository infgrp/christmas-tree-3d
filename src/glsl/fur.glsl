uniform highp sampler3D tGrain; // 서로 다른 난수 네 벌을 담은 64칸 입체 노이즈
float h13(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
vec3 grain(vec3 p){ return textureLod(tGrain,(p+.5)/64.,0.).rgb; }
float n3(vec3 p){ return grain(p).r; }
