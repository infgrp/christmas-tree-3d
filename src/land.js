// 땅과 하늘: 산등성이, 푸른 침엽수 숲, 오두막, 별, 오로라
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, std, put, bake, halo, plain, TAU, lerp } from './util.js';
import noise from './glsl/noise.glsl';
import skyFrag from './glsl/sky.frag.glsl';
import pVert from './glsl/points.vert.glsl';
import pFrag from './glsl/points.frag.glsl';
import branchURL from '../gen/branch.webp';

export const MOON = new THREE.Vector3(-.245, .385, -.89).normalize();

export function makeSky(stars, uniforms) {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: uniforms.uTime, uMoon: { value: MOON } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: noise + skyFrag,
  }));
  dome.renderOrder = 10; g.add(dome);
  const n = 2600; stars.fill(n, 20251225);
  const raw = new Float32Array(stars.memory.buffer, 0, n * 4), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const m = raw[i * 4 + 3], near = raw[i * 4] * MOON.x + raw[i * 4 + 1] * MOON.y + raw[i * 4 + 2] * MOON.z;
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = raw[i * 4 + k] * 1400;
    const b = (near > .9988 ? 0 : 1) * (.16 + m * 1.1) * Math.min(1, raw[i * 4 + 1] * 5), c = i % 5;
    col.set([b * (c === 0 ? 1 : .8), b * .88, b * (c === 1 ? .75 : 1)], i * 3); size[i] = 2 + m * 4.5;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('aColor', new THREE.BufferAttribute(col, 3)); pg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const pts = new THREE.Points(pg, new THREE.ShaderMaterial({ defines: { SKY: 1 }, uniforms: { uScale: uniforms.uDpr }, vertexShader: pVert, fragmentShader: pFrag, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  pts.renderOrder = -9; g.add(pts);
  g.traverse(o => o.frustumCulled = false);
  return g;
}

export function makeTerrain(land, uniforms) {
  const n = land.grid_n(), size = land.grid_size(), H = new Float32Array(land.memory.buffer, land.height_ptr(), n * n);
  const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), cell = size / (n - 1);
  const v = new THREE.Vector3();
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    pos.set([i * cell - size / 2, H[k], j * cell - size / 2], k * 3);
    v.set(H[i ? k - 1 : k] - H[i < n - 1 ? k + 1 : k], 2 * cell, H[j ? k - n : k] - H[j < n - 1 ? k + n : k]).normalize();
    nor.set([v.x, v.y, v.z], k * 3);
  }
  const RN = land.relief_n(), relief = new THREE.DataTexture(new Uint8Array(land.memory.buffer, land.relief_ptr(), RN * RN * 4).slice(), RN, RN);
  relief.magFilter = THREE.LinearFilter; relief.minFilter = THREE.LinearMipmapLinearFilter; relief.generateMipmaps = true; relief.anisotropy = 8; relief.needsUpdate = true;
  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = s => {
    s.uniforms.uTime = uniforms.uTime; s.uniforms.uRig = uniforms.uRig; s.uniforms.uPool = uniforms.uPool; s.uniforms.tN = { value: detail }; s.uniforms.tR = { value: relief }; s.uniforms.uSky = uniforms.uSky; s.uniforms.uSpan = { value: new THREE.Vector2(size, (RN - 2) / RN) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN; uniform float uTime; uniform vec3 uPool; uniform sampler2D tN, tR; uniform vec4 uRig; uniform vec2 uSpan; uniform float uSky; vec4 gR; vec3 gN; float gSnow, gTrack, gRock; float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }')
      .replace('#include <color_fragment>', `
        float far=length(vW-cameraPosition);
        gR=texture2D(tR,(vW.xz/uSpan.x+.5)*uSpan.y+.25/1024.);
        { vec2 q=gR.rg*2.-1.; float away=smoothstep(92.,135.,length(vW.xz)); gN=normalize(mix(normalize(vN),vec3(q.x,sqrt(max(.01,1.-dot(q,q))),q.y),away)); gR.ba=mix(vec2(1.),gR.ba,away); }
        float br=texture2D(tN,vW.xz*.013+vW.y*.008).r, st=texture2D(tN,vec2(vW.x*.006+vW.z*.006,vW.y*.07)).r;
        float br2=texture2D(tN,vW.xz*.057+.3).r, st2=texture2D(tN,vec2((vW.x-vW.z)*.023,vW.y*.031+vW.x*.012)).r, st3=texture2D(tN,vec2((vW.x+vW.z)*.09,vW.y*.13)).r;
        gRock=st*.45+st2*.75+st3*.45;
        gSnow=smoothstep(.36,.50,gN.y+(br-.5)*.22+(br2-.5)*.16+(st3-.5)*.14);
        vec3 rock=mix(vec3(.085,.080,.085),vec3(.44,.39,.35),smoothstep(.45,1.15,gRock)*(.45+.9*br));
        rock*=.55+.75*smoothstep(.35,.62,st3)*smoothstep(.3,.55,st2);
        vec3 snowC=mix(vec3(.66,.78,.96),vec3(.93,.96,1.),smoothstep(.55,1.,gN.y));
        diffuseColor.rgb=mix(rock,snowC,gSnow);
        // 썰매 날과 발굽이 눈에 남긴 자국
        vec2 off=vW.xz-uRig.xy, lp=vec2(off.x*uRig.z-off.y*uRig.w,off.x*uRig.w+off.y*uRig.z)/1.3;
        lp.y+=.0035*max(0.,-lp.x)*lp.x+(br-.5)*.25*smoothstep(-4.,-12.,lp.x);
        float lane=smoothstep(-62.,-34.,lp.x)*(1.-smoothstep(-4.6,-3.2,lp.x)), rut=abs(abs(lp.y)-1.32);
        vec2 hc=vec2(fract(lp.x*.9+step(0.,lp.y)*.5)-.5,abs(abs(lp.y)-1.0)-.16); float hoof=1.-smoothstep(.09,.17,length(hc*vec2(.9,1.2)));
        gTrack=lane*max((1.-smoothstep(.07,.17,rut)),hoof*.8);
        diffuseColor.rgb*=1.-gTrack*vec3(.46,.38,.24); diffuseColor.rgb*=1.+lane*.10*(smoothstep(.15,.2,rut)-smoothstep(.2,.34,rut));`)
      .replace('#include <normal_fragment_maps>', `normal=normalize((viewMatrix*vec4(gN,0.)).xyz);
        { vec2 gr=(texture2D(tN,vW.xz*.05).gb-.5)*.9+(texture2D(tN,vW.xz*.013).gb-.5)*.9+(texture2D(tN,vW.zx*.21).gb-.5)*.55*exp(-far*.02)+(texture2D(tN,vW.xz*.83).gb-.5)*.34*exp(-far*.03)+vec2(dFdx(gTrack),dFdy(gTrack))*.6;
          vec2 cr=(texture2D(tN,vec2((vW.x-vW.z)*.023,vW.y*.031+vW.x*.012)).gb-.5)*2.2+(texture2D(tN,vec2((vW.x+vW.z)*.09,vW.y*.13)).gb-.5)*1.5;
          normal=normalize(normal-(viewMatrix*vec4(cr.x*.7,cr.y,-cr.x*.7,0.)).xyz*(1.-gSnow)*.75);
          normal=normalize(normal-(viewMatrix*vec4(gr.x,0.,gr.y,0.)).xyz*(.25+.75*exp(-far*.012))); }`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse*=.35+.75*gR.a; reflectedLight.directDiffuse*=mix(.30*gR.a+.80*gR.b,.2+.85*gR.a,uSky);`)
      .replace('#include <emissivemap_fragment>', `
        { float d=length(vW.xz);
          vec3 pool=uPool*(exp(-d*d/1700.)*.20+exp(-d*d/500.)*.10);
          float an=atan(vW.z,vW.x);
          vec3 tint=.62+.38*cos(vec3(0.,2.1,4.2)+an*5.+texture2D(tN,vW.xz*.018+uTime*.006).r*9.);
          totalEmissiveRadiance+=diffuseColor.rgb*pool*mix(vec3(1.),tint,.55*smoothstep(12.,30.,d));
          vec2 c=vW.xz*7.; float h=h21(floor(c));
          float sp=step(.982,h)*(1.-smoothstep(.1,.45,length(fract(c)-.5)))*(1.-smoothstep(8.,75.,far));
          sp*=pow(.5+.5*sin(h*7000.+uTime*1.7+dot(normalize(vW-cameraPosition),vec3(90.,60.,75.))),14.);
          totalEmissiveRadiance+=gSnow*sp*vec3(1.6,1.75,2.1); }`);
  };
  const root = new THREE.Group(), P = new THREE.BufferAttribute(pos, 3), NN = new THREE.BufferAttribute(nor, 3), C = 10, w = Math.ceil((n - 1) / C);
  for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {
    const x0 = ci * w, z0 = cj * w, x1 = Math.min(n - 1, x0 + w), z1 = Math.min(n - 1, z0 + w), idx = [], box = new THREE.Box3();
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); box.expandByPoint(v.fromArray(pos, a * 3)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', NN); g.setIndex(idx);
    g.boundingBox = box.expandByScalar(4); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 2; m.layers.set(3); root.add(m);
  }
  { // 원판용 정밀 지형: 점이 네 배
    const n = land.fine_n(), F = new Float32Array(land.memory.buffer, land.fine_ptr(), n * n), step = size / (n - 1), rows = Math.min(n, Math.ceil((250 / size + .5) * (n - 1))), p = new Float32Array(n * rows * 3), q = new Int8Array(n * rows * 4);
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < n; i++, k++) {
      p[k * 3] = i * step - size / 2; p[k * 3 + 1] = F[k]; p[k * 3 + 2] = j * step - size / 2;
      const x = F[i ? k - 1 : k] - F[i < n - 1 ? k + 1 : k], z = F[j ? k - n : k] - F[k + n < n * n ? k + n : k], l = 127 / Math.hypot(x, 2 * step, z); q[k * 4] = x * l; q[k * 4 + 1] = 2 * step * l; q[k * 4 + 2] = z * l;
    }
    const P = new THREE.BufferAttribute(p, 3), Q = new THREE.BufferAttribute(q, 4, true), w = 86;
    for (let z0 = 0; z0 < rows - 1; z0 += w) for (let x0 = 0; x0 < n - 1; x0 += w) {
      const x1 = Math.min(n - 1, x0 + w), z1 = Math.min(rows - 1, z0 + w), idx = new Uint32Array((x1 - x0) * (z1 - z0) * 6), box = new THREE.Box3(); let c = 0;
      for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) { const a = j * n + i; idx.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], c); c += 6; box.expandByPoint(v.fromArray(p, a * 3)); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', Q); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingBox = box.expandByScalar(3); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 2; m.layers.set(2); root.add(m);
    }
  }
  return root;
}

/** 이어 붙일 수 있는 노이즈 텍스처: R=높낮이, GB=기울기 */
export const detail = (() => {
  const N = 512, h = new Float32Array(N * N), r = rng(99);
  for (let o = 0, f = 4, a = .5; o < 7; o++, f *= 2, a *= .56) {
    const g = Array.from({ length: f * f }, () => r());
    for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
      const u = x / N * f, v = y / N * f, i = u | 0, j = v | 0, p = u - i, q = v - j, P = p * p * (3 - 2 * p), Q = q * q * (3 - 2 * q), i1 = (i + 1) % f, j1 = (j + 1) % f;
      h[k] += a * lerp(lerp(g[j * f + i], g[j * f + i1], P), lerp(g[j1 * f + i], g[j1 * f + i1], P), Q);
    }
  }
  const d = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + (x + N) % N];
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k += 4) d.set([Math.min(255, at(x, y) * 226), 127 + (at(x + 1, y) - at(x - 1, y)) * 1500, 127 + (at(x, y + 1) - at(x, y - 1)) * 1500, 255].map(q => Math.max(0, Math.min(255, q))), k);
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 12; t.needsUpdate = true; return t;
})();

export const branchMap = new THREE.TextureLoader().load(branchURL);
branchMap.anisotropy = 16;

/** 바늘잎 재질. 같은 가지 그림에 색만 바꿔 입힌다 */
export function foliage({ dark, light, snow, glow = 0, base = .35 }) {
  const mat = new THREE.MeshLambertMaterial({ map: branchMap, alphaTest: .42, side: THREE.DoubleSide });
  const u = { cDark: { value: new THREE.Color(dark) }, cLight: { value: new THREE.Color(light) }, uSnow: { value: snow }, uGlow: { value: glow }, uBase: { value: base } };
  mat.userData.u = u;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 cDark,cLight; uniform float uSnow,uGlow,uBase;')
      .replace('#include <map_fragment>', `
        vec4 t=texture2D(map,vMapUv); float tip=smoothstep(.0,.85,vMapUv.x);
        float lit=clamp((t.r-.12)*1.35,0.,1.); diffuseColor.rgb=mix(cDark,cLight,lit*lit*(.3+.95*tip));
        diffuseColor.rgb*=uBase+(1.-uBase)*tip;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.89,1.)*(.50+.62*t.b),smoothstep(1.-uSnow,1.25-uSnow,t.g)*(.3+.7*tip));
        diffuseColor.a=t.a;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.72,.40)*uGlow*tip;')
      // 뒤집힌 면도 하늘을 보는 면처럼 밝혀 잎이 얇아 보이게
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(!gl_FrontFacing) normal=normalize(mix(normal,-normal,.55));');
  };
  return mat;
}

/** 휘어진 가지 카드 한 장: +x로 뻗고 끝이 처진다 */
export function branchCard(seg = 4, bend = .22, fold = .1) {
  const g = new THREE.PlaneGeometry(1, 1, seg, 2), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i) - .5;
    p.setXYZ(i, u, -bend * u * u - Math.abs(v) * fold * 2 + .05 * u, -v);
    uv.setY(i, .5 + v * .58);
  }
  g.computeVertexNormals(); return g;
}

function nearSpruce(seed = 5, count = 84, seg = 1) { // 가문비나무: 가지가 나선을 따라 불규칙하게 돋고, 아래로 갈수록 길고 처진다
  const r = rng(seed), parts = [], lean = .10 + r() * .16;
  for (let i = 0; i < count; i++) {
    const t = Math.min(.985, (i + r() * .9) / count), gap = .82 + .3 * Math.sin(t * 31 + seed) * r(), L = (.245 * Math.pow(1 - t, .82) + .014) * (.62 + r() * .55) * gap + .012, g = branchCard(seg, .16 + (1 - t) * .16, .2);
    g.scale(L, L, L * (.95 + r() * .25)); g.rotateX((r() - .5) * .9); g.rotateZ(-lean - .22 * (1 - t) + .55 * t * t + (r() - .5) * .3);
    g.translate(0, .045 + t * .925, 0); g.rotateY(i * 2.39996 + r() * .5); parts.push(plain(g));
  }
  for (const a of [0, TAU / 4]) { const g = branchCard(1, 0, .1); g.scale(.075, .075, .026); g.rotateZ(TAU / 4); g.translate(0, .935, 0); g.rotateY(a); parts.push(plain(g)); }
  const g = mergeGeometries(parts), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i) * 2.6, .55, p.getZ(i) * 2.6).normalize(); n.setXYZ(i, n.getX(i) * .45 + v.x * .55, n.getY(i) * .45 + v.y * .55, n.getZ(i) * .45 + v.z * .55); } // 나무 전체가 둥근 덩어리로 빛을 받게
  return g;
}

/** 멀리 있는 나무: 진짜 나무를 네 그루 찍어 둔 사진을 카메라 쪽으로 세운다 */
function distantSpruce(renderer) {
  const N = 4, rt = new THREE.WebGLRenderTarget(2048, 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, samples: 4 });
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-.32 * N, .32 * N, 1.02, -.02, -5, 5), mat = foliage({ dark: 0x0b2c12, light: 0x5f9a3a, snow: .60, base: .16 });
  sc.add(new THREE.HemisphereLight(0xffffff, 0x50606a, 2.3)); const d = new THREE.DirectionalLight(0xffffff, 2.0); d.position.set(-1.4, 1.7, 1.2); sc.add(d);
  for (let i = 0; i < N; i++) { const m = new THREE.Mesh(nearSpruce(21 + i * 7, 150 + i * 16, 3), mat); m.position.x = (i - (N - 1) / 2) * .64; m.scale.set(1.0 + (i % 2) * .15, 1, 1.0); sc.add(m); }
  const keep = [renderer.toneMapping, renderer.getRenderTarget(), renderer.getClearAlpha()], cc = renderer.getClearColor(new THREE.Color());
  renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(rt); renderer.setClearColor(0x16331d, 0); renderer.clear(); renderer.render(sc, cam);
  renderer.toneMapping = keep[0]; renderer.setRenderTarget(keep[1]); renderer.setClearColor(cc, keep[2]);
  const out = new THREE.MeshLambertMaterial({ color: new THREE.Color(1.22, 1.10, .80), map: rt.texture, alphaTest: .3, side: THREE.DoubleSide });
  out.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      float pick=floor(fract(instanceMatrix[3].x*.371+instanceMatrix[3].z*.173)*4.);
      float flip=fract(instanceMatrix[3].x*.77)<.5?1.:-1.; vMapUv.x=(pick+.5+(uv.x-.5)*flip)*.25;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal=normalize((viewMatrix*vec4(position.x*1.1,.6,.55,0.)).xyz);')
      .replace('#include <project_vertex>', `
        vec3 foot=instanceMatrix[3].xyz; float tall=length(instanceMatrix[1].xyz); vec2 to=normalize(cameraPosition.xz-foot.xz);
        vec4 mvPosition=viewMatrix*vec4(foot+vec3(to.y,0.,-to.x)*position.x*.64*tall+vec3(0.,position.y*tall*1.04-.02*tall,0.),1.);
        gl_Position=projectionMatrix*mvPosition;`);
    // 멀어질수록 잎이 사라지지 않게 알파를 되살린다
    s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a*=1.+min(3.,.5*log2(max(1.,length(fwidth(vMapUv*vec2(2048.,1024.)))))); if(diffuseColor.a<.3) discard;');
  };
  return out;
}

export function makeForest(land, avoid, renderer) {
  const n = land.plant_forest(), T = new Float32Array(land.memory.buffer, land.trees_ptr(), n * 6), near = [], far = [];
  for (let i = 0; i < n; i++) {
    const t = T.subarray(i * 6, i * 6 + 6);
    if (avoid.some(([x, z, r]) => Math.hypot(t[0] - x, t[2] - z) < r)) continue;
    (Math.hypot(t[0], t[2]) < 140 ? near : far).push(t);
  }
  const g = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  // 구역별로 묶어 화면 밖의 숲은 통째로 건너뛴다
  const lay = (list, geo, mat, wide, shadow, layer = 0) => {
    const cells = new Map();
    for (const t of list) { const k = Math.floor(t[0] / 130) + ',' + Math.floor(t[2] / 130); (cells.get(k) ?? cells.set(k, []).get(k)).push(t); }
    for (const c of cells.values()) { const im = plant(c, geo, mat, wide); im.castShadow = !!shadow; im.layers.set(layer); }
  };
  const plant = (list, geo, mat, wide) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => {
      q.setFromAxisAngle(up, t[4]); const w = t[3] * wide * (.9 + t[5] * .25);
      im.setMatrixAt(i, m.compose(new THREE.Vector3(t[0], t[1], t[2]), q, new THREE.Vector3(w, t[3], w)));
      im.setColorAt(i, c.setRGB(.70 + t[5] * .45, .78 + t[5] * .34, .72 + t[5] * .3));
    });
    im.computeBoundingSphere(); im.renderOrder = 1; g.add(im); return im;
  };
  const spruce = nearSpruce(), leaf = foliage({ dark: 0x0b2c12, light: 0x63a23e, snow: .60, base: .20 });
  lay(near, spruce, leaf, 1.12, true, 3); // 움직일 때와 그림자용
  for (const s of [0, 1, 2]) lay(near.filter((_, i) => i % 3 === s), nearSpruce(5 + s * 9, 170 + s * 20, 2), leaf, 1.12, false, 2); // 원판용
  lay(far, new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), distantSpruce(renderer), 1);
  g.userData.count = near.length + far.length;
  return g;
}

export function makeCabin(seed) {
  const g = new THREE.Group(), r = rng(seed), log = std(0x5a3420, .9, 0, { bumpMap: detail, bumpScale: 5 }), snow = std(0xe6f0ff, .9, 0, { bumpMap: detail, bumpScale: 4 }), dark = std(0x2c1a12, .9), win = std(0xffb45a, .5, 0, { emissive: 0xff9a3c, emissiveIntensity: 2.6 });
  for (let i = 0; i < 9; i++) {
    put(g, new THREE.CylinderGeometry(.36, .36, 10.6, 18), log, [0, .5 + i * .62, 3.6], [0, 0, Math.PI / 2]); put(g, new THREE.CylinderGeometry(.36, .36, 10.6, 18), log, [0, .5 + i * .62, -3.6], [0, 0, Math.PI / 2]);
    put(g, new THREE.CylinderGeometry(.36, .36, 8.2, 18), log, [-4.8, .5 + i * .62, 0], [Math.PI / 2, 0, 0]); put(g, new THREE.CylinderGeometry(.36, .36, 8.2, 18), log, [4.8, .5 + i * .62, 0], [Math.PI / 2, 0, 0]);
  }
  const gable = new THREE.Shape([[-4, 0], [4, 0], [0, 3.9]].map(p => new THREE.Vector2(...p)));
  put(g, new THREE.ExtrudeGeometry(gable, { depth: 9.8, bevelEnabled: false }), dark, [-4.9, 5.5, 0], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) {
    put(g, new THREE.BoxGeometry(12, .35, 6.6), dark, [0, 7.3, s * 2.35], [s * .775, 0, 0]);
    put(g, new THREE.CapsuleGeometry(.5, 11.2, 14, 32), snow, [0, 7.95, s * 2.35], [0, 0, Math.PI / 2], [1, 1, 5.4]).rotation.set(s * .775, 0, Math.PI / 2);
  }
  put(g, new THREE.CapsuleGeometry(.75, 11, 14, 32), snow, [0, 9.8, 0], [0, 0, Math.PI / 2]);
  put(g, new THREE.BoxGeometry(1.5, 4, 1.5), std(0x6b5a5a, .95), [3, 9.6, -1.6]); put(g, new THREE.SphereGeometry(1, 12, 8), snow, [3, 11.7, -1.6], [0, 0, 0], [1.05, .4, 1.05]);
  put(g, new THREE.BoxGeometry(1.7, 3.2, .3), dark, [0, 1.8, 3.95]);
  for (const x of [-3, 3]) { put(g, new THREE.BoxGeometry(1.8, 1.8, .2), win, [x, 3.1, 3.95]); put(g, new THREE.BoxGeometry(.14, 1.9, .3), dark, [x, 3.1, 4]); put(g, new THREE.BoxGeometry(1.9, .14, .3), dark, [x, 3.1, 4]); }
  put(g, new THREE.BoxGeometry(.2, 1.8, 1.8), win, [5.2, 3.1, 0]); put(g, new THREE.BoxGeometry(.2, 1.8, 1.8), win, [-5.2, 3.1, 0]);
  bake(g);
  const h = halo(0xff9a45, 17, .55); h.position.set(0, 3.2, 5); g.add(h);
  g.scale.setScalar(1 + r() * .15); return g;
}
