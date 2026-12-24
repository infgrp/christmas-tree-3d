// Rust 조각 엔진을 부르는 도구와 털·천·가죽 재질
import * as THREE from 'three';
import noise3 from './glsl/fur.glsl';

const STRIDE = 24, c = new THREE.Color();
/** 재질: 색, 거칠기, 털 길이, 천의 윤기 */
export const mat = (hex, rough = .8, fur = 0, sheen = 0) => { c.set(hex); return [c.r, c.g, c.b, rough, fur, sheen]; };

/** 조각을 차례로 쌓는 붓 */
export class Clay {
  constructor() { this.list = []; }
  add(kind, a, b, r1, r2, m, { k = .08, cut = false, bone = 0, fold = 0, grain = 0, rot = [0, 0, 0] } = {}) {
    this.list.push([kind, ...a, ...b, r1, r2, k, cut ? 1 : 0, ...m, bone, fold, ...rot, grain, 0]); return this;
  }
  limb(a, b, r1, r2, m, o) { return this.add(0, a, b, r1, r2, m, o); }
  blob(a, r, m, o) { return this.add(1, a, r, 0, 0, m, o); }
  ring(a, rx, rz, tube, m, o) { return this.add(2, a, [rx, rz, tube], 0, 0, m, o); }
  band(a, rx, rz, h, thick, m, o) { return this.add(3, a, [rx, rz, h], thick, 0, m, o); }
  box(a, half, round, m, o) { return this.add(4, a, half, round, 0, m, o); }
  path(pts, radii, m, o) { for (let i = 1; i < pts.length; i++) this.limb(pts[i - 1], pts[i], radii[i - 1], radii[i], m, o); return this; }

  bake(land, lo, hi, cell) {
    if (this.list.some(p => p.length !== STRIDE)) throw Error('조각 형식 오류');
    new Float32Array(land.memory.buffer, land.prims_ptr(), this.list.length * STRIDE).set(this.list.flat());
    const n = land.sculpt(this.list.length, ...lo, ...hi, cell), take = (k, size) => new THREE.BufferAttribute(new Float32Array(land.memory.buffer, land.mesh_ptr(k), n * size).slice(), size);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', take(0, 3)); g.setAttribute('normal', take(1, 3)); g.setAttribute('color', take(2, 3)); g.setAttribute('aMat', take(3, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(take(4, 4).array), 4)); g.setAttribute('skinWeight', take(5, 4));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(land.memory.buffer, land.mesh_ptr(6), land.mesh_index_count()).slice(), 1));
    return g;
  }
}

const pairs = [];
/** 가까이서 볼 촘촘한 몸과 멀리서 볼 성긴 몸을 짝지어 거리에 따라 바꿔 보인다 */
export function twin(near, far) { far.visible = false; far.castShadow = far.receiveShadow = true; pairs.push([near, far]); }
export function combLOD(dist) { for (const [n, f] of pairs) { n.visible = dist < 40; f.visible = !n.visible; } }
/** 털이 난 곳에만 얇은 껍질을 여러 겹 덧씌운다 */
export function furry(g, layers) {
  const n = g.attributes.position.count, src = g.index.array, m = g.attributes.aMat.array, hairy = [];
  for (let i = 0; i < src.length; i += 3) if (Math.max(m[src[i] * 3 + 1], m[src[i + 1] * 3 + 1], m[src[i + 2] * 3 + 1]) > .008) hairy.push(src[i], src[i + 1], src[i + 2]);
  const map = new Int32Array(n).fill(-1), used = []; for (const i of hairy) if (map[i] < 0) { map[i] = used.length; used.push(i); }
  const total = n + used.length * layers, out = new THREE.BufferGeometry(), idx = new Uint32Array(src.length + hairy.length * layers);
  for (const [k, a] of Object.entries(g.attributes)) {
    const s = a.itemSize, arr = new a.array.constructor(total * s); arr.set(a.array);
    for (let l = 0; l < layers; l++) used.forEach((v, j) => { for (let q = 0; q < s; q++) arr[(n + l * used.length + j) * s + q] = a.array[v * s + q]; });
    out.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  const sh = new Float32Array(total); idx.set(src);
  for (let l = 0; l < layers; l++) { const o = n + l * used.length; sh.fill((l + 1) / layers, o, o + used.length); for (let i = 0; i < hairy.length; i++) idx[src.length + l * hairy.length + i] = map[hairy[i]] + o; }
  out.setAttribute('aShell', new THREE.BufferAttribute(sh, 1)); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}

const grain = (() => { // 화소마다 난수를 셈하는 대신 미리 만들어 둔 입체 노이즈를 읽는다
  const N = 64, d = new Uint8Array(N * N * N * 4); let s = 20251224; for (let i = 0; i < d.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; d[i] = s >>> 16; }
  const t = new THREE.Data3DTexture(d, N, N, N); t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();
/** 한 재질로 털, 살, 천, 가죽을 모두 그린다. comb은 털이 눕는 방향 */
export function flesh({ comb = [0, -1, 0], density = 34, lie = .9, strand = [1, .34, 1] } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: .8, alphaToCoverage: true });
  m.onBeforeCompile = s => {
    s.uniforms.tGrain = { value: grain }; s.uniforms.uComb = { value: new THREE.Vector3(...comb).normalize() }; s.uniforms.uDens = { value: new THREE.Vector3(...strand).multiplyScalar(density) }; s.uniforms.uFine = { value: density * .9 }; s.uniforms.uLie = { value: lie };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aShell; attribute vec3 aMat; uniform vec3 uComb; uniform float uLie; varying vec3 vBase; varying vec3 vMat; varying float vSh;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBase=position; vMat=aMat; vSh=aShell;
        vec3 cmb=uComb-normal*dot(uComb,normal);
        transformed+=(normal*aShell*(1.-.35*aShell*uLie)+cmb*aShell*aShell*uLie)*aMat.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uDens; uniform float uFine; varying vec3 vBase; varying vec3 vMat; varying float vSh;\n' + noise3)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float hairy=smoothstep(.006,.02,vMat.y), clump=n3(vBase*9.), fine=n3(vBase*uFine);
        if(vSh>0.){
          vec3 q=vBase*uDens; q+=1.6*grain(q*.31)+.7*grain(q*.9);
          vec3 id=floor(q); float r=h13(id), tall=.45+.55*r;
          float edge=.66*(1.-vSh*.62)-length(fract(q)-.5), aa=fwidth(edge)*.8+.02;
          float cover=smoothstep(-aa,aa,edge)*step(vSh,tall*(.72+.45*clump))*step(.4,hairy); if(cover<.1) discard; diffuseColor.a=cover;
          diffuseColor.rgb*=mix(.50,1.20,vSh)*(.80+.34*r)*(.86+.28*n3(vBase*3.1));
        } else diffuseColor.rgb*=mix(.93+.14*fine,.55+.2*fine,hairy);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMat.x+(fine-.5)*.12,.06,1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float b=vSh>0.?0.:(n3(vBase*16.)*.010+n3(vBase*46.)*.0035)*smoothstep(.35,.75,vMat.x)*(1.-hairy*.4)+(vMat.x<.35?n3(vBase*30.)*.0012:0.);
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1);
          vec3 gr=sign(det)*(dFdx(b)*r1+dFdy(b)*r2); normal=normalize(abs(det)*normal-gr); }`)
      .replace('#include <emissivemap_fragment>', `
        { float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.6);
          totalEmissiveRadiance+=diffuseColor.rgb*(fr*vMat.z*.55+hairy*(fr*.30+vSh*.06)); }`);
  };
  return m;
}

/** 뼈대를 세우고 메시에 묶는다. spec: [이름, 부모 번호, 위치] */
export function rigged([geo, coarse], material, spec, turn = {}) { // turn: 빚을 때 벌려 둔 관절 {번호: z각}
  const frame = new THREE.Group(), mesh = new THREE.SkinnedMesh(geo, material), bones = spec.map(([name, parent, p]) => { const b = new THREE.Bone(); b.name = name; const q = parent < 0 ? [0, 0, 0] : spec[parent][2]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); return b; });
  spec.forEach(([, parent], i) => (parent < 0 ? frame : bones[parent]).add(bones[i]));
  for (const i in turn) bones[i].rotation.z = turn[i];
  frame.add(mesh); frame.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  const far = new THREE.SkinnedMesh(coarse, material); far.bind(mesh.skeleton, mesh.bindMatrix); far.frustumCulled = false; frame.add(far); twin(mesh, far);
  /** 뼈에 딱딱한 부품을 단다 (좌표는 몸 전체 기준) */
  const hang = i => { const g = new THREE.Group(), p = spec[i][2]; g.userData.joint = true; g.position.set(-p[0], -p[1], -p[2]); bones[i].add(g); return g; };
  return { frame, bones, hang };
}
