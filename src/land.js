// 땅과 하늘: 산등성이, 푸른 침엽수 숲, 오두막, 별, 오로라
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, std, put, bake, halo, plain, TAU, lerp } from './util.js';
import noise from './glsl/noise.glsl';
import skyFrag from './glsl/sky.frag.glsl';
import pVert from './glsl/points.vert.glsl';
import pFrag from './glsl/points.frag.glsl';
import branchURL from '../gen/branch.png';

export const MOON = new THREE.Vector3(-.40, .40, -.82).normalize();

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
  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = s => {
    s.uniforms.uTime = uniforms.uTime; s.uniforms.uPool = uniforms.uPool; s.uniforms.tN = { value: detail };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN; uniform float uTime; uniform vec3 uPool; uniform sampler2D tN; float gSnow; float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }')
      .replace('#include <color_fragment>', `
        float far=length(vW-cameraPosition);
        float br=texture2D(tN,vW.xz*.013+vW.y*.008).r, st=texture2D(tN,vec2(vW.x*.006+vW.z*.006,vW.y*.07)).r;
        gSnow=smoothstep(.24,.44,normalize(vN).y+(br-.5)*.40+(st-.5)*.22);
        vec3 rock=mix(vec3(.028,.055,.13),vec3(.11,.17,.31),st*br*2.4);
        vec3 snowC=mix(vec3(.66,.78,.96),vec3(.93,.96,1.),smoothstep(.55,1.,normalize(vN).y));
        diffuseColor.rgb=mix(rock,snowC,gSnow);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 gr=(texture2D(tN,vW.xz*.05).gb-.5)*.9+(texture2D(tN,vW.xz*.013).gb-.5)*.8;
          normal=normalize(normal-(viewMatrix*vec4(gr.x,0.,gr.y,0.)).xyz*(.25+.75*exp(-far*.012))); }`)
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
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 2; root.add(m);
  }
  return root;
}

/** 이어 붙일 수 있는 노이즈 텍스처: R=높낮이, GB=기울기 */
const detail = (() => {
  const N = 256, h = new Float32Array(N * N), r = rng(99);
  for (let o = 0, f = 4, a = .5; o < 6; o++, f *= 2, a *= .55) {
    const g = Array.from({ length: f * f }, () => r());
    for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
      const u = x / N * f, v = y / N * f, i = u | 0, j = v | 0, p = u - i, q = v - j, P = p * p * (3 - 2 * p), Q = q * q * (3 - 2 * q), i1 = (i + 1) % f, j1 = (j + 1) % f;
      h[k] += a * lerp(lerp(g[j * f + i], g[j * f + i1], P), lerp(g[j1 * f + i], g[j1 * f + i1], P), Q);
    }
  }
  const d = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + (x + N) % N];
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k += 4) d.set([Math.min(255, at(x, y) * 230), 127 + (at(x + 1, y) - at(x - 1, y)) * 900, 127 + (at(x, y + 1) - at(x, y - 1)) * 900, 255].map(q => Math.max(0, Math.min(255, q))), k);
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
})();

export const branchMap = new THREE.TextureLoader().load(branchURL);
branchMap.anisotropy = 8;

/** 바늘잎 재질. 같은 가지 그림에 색만 바꿔 입힌다 */
export function foliage({ dark, light, snow, glow = 0 }) {
  const mat = new THREE.MeshLambertMaterial({ map: branchMap, alphaTest: .42, side: THREE.DoubleSide });
  const u = { cDark: { value: new THREE.Color(dark) }, cLight: { value: new THREE.Color(light) }, uSnow: { value: snow }, uGlow: { value: glow } };
  mat.userData.u = u;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 cDark,cLight; uniform float uSnow,uGlow;')
      .replace('#include <map_fragment>', `
        vec4 t=texture2D(map,vMapUv); float tip=smoothstep(.0,.85,vMapUv.x);
        diffuseColor.rgb=mix(cDark,cLight,t.r*(.25+.75*tip));
        diffuseColor.rgb*=.35+.65*tip;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.89,1.),smoothstep(1.-uSnow,1.25-uSnow,t.g)*(.3+.7*tip));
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

function nearSpruce() {
  const r = rng(5), parts = [];
  for (let w = 0; w < 11; w++) {
    const t = w / 11, k = Math.max(4, Math.round(8 - t * 4)), len = .27 * Math.pow(1 - t, .85) + .025;
    for (let i = 0; i < k; i++) {
      const g = branchCard(2, .3, .12), m = new THREE.Matrix4();
      const L = len * (.85 + r() * .3);
      g.scale(L, L, L * .95); g.rotateX((r() - .5) * .5); g.rotateZ(-.22 - .35 * (1 - t));
      g.translate(0, .1 + t * .87 + r() * .02, 0); g.rotateY(i / k * TAU + w * 2.4 + r() * .3);
      parts.push(plain(g));
    }
  }
  return mergeGeometries(parts);
}
function farSpruce() { // 멀리 있는 나무: 톱니 모양 원뿔 다섯 단
  const pos = [], col = [], r = rng(9), blue = [.07, .20, .52], tip = [.20, .44, .88], snow = [.72, .85, 1];
  for (let w = 0; w < 5; w++) {
    const t = w / 5, y0 = .07 + t * .80, y1 = y0 + .30 * (1 - t * .45), R = .24 * (1 - t) + .035, k = 8;
    for (let i = 0; i < k; i++) {
      const p = (q, rr, y) => { const a = (i + q) / k * TAU + w * .6; return [Math.cos(a) * rr, y, Math.sin(a) * rr]; };
      const a = p(0, R * .62, y0 + .035), b = p(.5, R * (.9 + r() * .25), y0 - .02), c = p(1, R * .62, y0 + .035), top = [0, Math.min(1, y1), 0];
      const m = p(.5, R * .45, lerp(y0, y1, .42));
      pos.push(...a, ...m, ...b, ...b, ...m, ...c, ...a, ...top, ...m, ...m, ...top, ...c);
      const s = r() < .5 ? snow : tip;
      col.push(...blue, ...s, ...tip, ...tip, ...s, ...blue, ...blue, ...snow, ...s, ...s, ...snow, ...blue);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals(); return g;
}

export function makeForest(land, avoid) {
  const n = land.plant_forest(), T = new Float32Array(land.memory.buffer, land.trees_ptr(), n * 6), near = [], far = [];
  for (let i = 0; i < n; i++) {
    const t = T.subarray(i * 6, i * 6 + 6);
    if (avoid.some(([x, z, r]) => Math.hypot(t[0] - x, t[2] - z) < r)) continue;
    (Math.hypot(t[0], t[2]) < 140 ? near : far).push(t);
  }
  const g = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  // 구역별로 묶어 화면 밖의 숲은 통째로 건너뛴다
  const lay = (list, geo, mat, wide, shadow) => {
    const cells = new Map();
    for (const t of list) { const k = Math.floor(t[0] / 130) + ',' + Math.floor(t[2] / 130); (cells.get(k) ?? cells.set(k, []).get(k)).push(t); }
    for (const c of cells.values()) plant(c, geo, mat, wide).castShadow = !!shadow;
  };
  const plant = (list, geo, mat, wide) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => {
      q.setFromAxisAngle(up, t[4]); const w = t[3] * wide * (.9 + t[5] * .25);
      im.setMatrixAt(i, m.compose(new THREE.Vector3(t[0], t[1], t[2]), q, new THREE.Vector3(w, t[3], w)));
      im.setColorAt(i, c.setRGB(.72 + t[5] * .4, .82 + t[5] * .3, .95 + t[5] * .2));
    });
    im.computeBoundingSphere(); im.renderOrder = 1; g.add(im); return im;
  };
  lay(near, nearSpruce(), foliage({ dark: 0x0b2a6b, light: 0x4f9bff, snow: .62 }), 1.12, true);
  lay(far, farSpruce(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 1);
  g.userData.count = near.length + far.length;
  return g;
}

export function makeCabin(seed) {
  const g = new THREE.Group(), r = rng(seed), log = std(0x5a3420, .9), snow = std(0xe6f0ff, .85), dark = std(0x2c1a12, .9), win = std(0xffb45a, .5, 0, { emissive: 0xff9a3c, emissiveIntensity: 2.6 });
  for (let i = 0; i < 9; i++) {
    put(g, new THREE.CylinderGeometry(.36, .36, 10.6, 8), log, [0, .5 + i * .62, 3.6], [0, 0, Math.PI / 2]); put(g, new THREE.CylinderGeometry(.36, .36, 10.6, 8), log, [0, .5 + i * .62, -3.6], [0, 0, Math.PI / 2]);
    put(g, new THREE.CylinderGeometry(.36, .36, 8.2, 8), log, [-4.8, .5 + i * .62, 0], [Math.PI / 2, 0, 0]); put(g, new THREE.CylinderGeometry(.36, .36, 8.2, 8), log, [4.8, .5 + i * .62, 0], [Math.PI / 2, 0, 0]);
  }
  const gable = new THREE.Shape([[-4, 0], [4, 0], [0, 3.9]].map(p => new THREE.Vector2(...p)));
  put(g, new THREE.ExtrudeGeometry(gable, { depth: 9.8, bevelEnabled: false }), dark, [-4.9, 5.5, 0], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) {
    put(g, new THREE.BoxGeometry(12, .35, 6.6), dark, [0, 7.3, s * 2.35], [s * .775, 0, 0]);
    put(g, new THREE.CapsuleGeometry(.5, 11.2, 6, 12), snow, [0, 7.95, s * 2.35], [0, 0, Math.PI / 2], [1, 1, 5.4]).rotation.set(s * .775, 0, Math.PI / 2);
  }
  put(g, new THREE.CapsuleGeometry(.75, 11, 6, 12), snow, [0, 9.8, 0], [0, 0, Math.PI / 2]);
  put(g, new THREE.BoxGeometry(1.5, 4, 1.5), std(0x6b5a5a, .95), [3, 9.6, -1.6]); put(g, new THREE.SphereGeometry(1, 12, 8), snow, [3, 11.7, -1.6], [0, 0, 0], [1.05, .4, 1.05]);
  put(g, new THREE.BoxGeometry(1.7, 3.2, .3), dark, [0, 1.8, 3.95]);
  for (const x of [-3, 3]) { put(g, new THREE.BoxGeometry(1.8, 1.8, .2), win, [x, 3.1, 3.95]); put(g, new THREE.BoxGeometry(.14, 1.9, .3), dark, [x, 3.1, 4]); put(g, new THREE.BoxGeometry(1.9, .14, .3), dark, [x, 3.1, 4]); }
  put(g, new THREE.BoxGeometry(.2, 1.8, 1.8), win, [5.2, 3.1, 0]); put(g, new THREE.BoxGeometry(.2, 1.8, 1.8), win, [-5.2, 3.1, 0]);
  bake(g);
  const h = halo(0xff9a45, 17, .55); h.position.set(0, 3.2, 5); g.add(h);
  g.scale.setScalar(1 + r() * .15); return g;
}
