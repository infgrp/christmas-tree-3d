// 산타클로스, 순록, 썰매, 선물, 눈사람, 가로등
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, std, put, joint, bake, halo, plain, TAU, lerp } from './util.js';
import { candyCane } from './tree.js';
import papersURL from '../gen/papers.png';

const V = (...a) => new THREE.Vector3(...a);
const tube = (pts, r, seg = 40, rad = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, rad);
const ball = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);

/* ---------- 선물 상자 ---------- */
const papers = new THREE.TextureLoader().load(papersURL); papers.colorSpace = THREE.SRGBColorSpace; papers.anisotropy = 4;
const RIBBON = [0xffd45e, 0xfff4e0, 0xe51a2c, 0x23b35a, 0xf0f6ff, 0xff5c9a];
function giftGeometry() {
  const parts = [], add = (g, part) => { g = plain(g); g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1)); parts.push(g); };
  add(new THREE.BoxGeometry(1, 1, 1), 0); add(new THREE.BoxGeometry(1.06, .16, 1.06).translate(0, .44, 0), 0);
  add(new THREE.BoxGeometry(1.085, 1.05, .15).translate(0, .015, 0), 1); add(new THREE.BoxGeometry(.15, 1.05, 1.085).translate(0, .015, 0), 1);
  for (let i = 0; i < 6; i++) { const l = new THREE.TorusGeometry(.13, .042, 4, 9); l.scale(1, .75, 1.5); l.translate(.15, 0, 0); l.rotateZ(.5); l.rotateY(i / 6 * TAU); l.translate(0, .57, 0); add(l, 1); }
  add(ball(.07, 8, 6).translate(0, .62, 0), 1);
  return mergeGeometries(parts);
}
const giftGeo = giftGeometry();
const giftMat = std(0xffffff, .38, .05, { map: papers });
giftMat.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; attribute float iPaper; attribute vec3 iRibbon; varying float vPart; varying float vPaper; varying vec3 vRib;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart=aPart; vPaper=iPaper; vRib=iRibbon;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart; varying float vPaper; varying vec3 vRib;')
    .replace('#include <map_fragment>', 'float pid=floor(vPaper+.5); vec2 cell=vec2(mod(pid,4.),1.-floor(pid/4.)); diffuseColor.rgb=mix(texture2D(map,(vMapUv*.97+.015+cell)*vec2(.25,.5)).rgb,vRib,step(.5,vPart));')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(metalness,.35,step(.5,vPart));')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*.10;');
};
export class Gifts {
  constructor(max, seed = 3) {
    this.r = rng(seed); this.n = 0; const g = giftGeo.clone();
    this.paper = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); this.rib = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    g.setAttribute('iPaper', this.paper); g.setAttribute('iRibbon', this.rib);
    this.mesh = new THREE.InstancedMesh(g, giftMat, max); this.mesh.count = 0; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  add(pos, size, yaw = 0, tilt = 0) {
    const i = this.n++, p = Math.floor(this.r() * 8), c = new THREE.Color(RIBBON[p === 0 || p === 4 ? (p ? 3 : 0) : p === 3 ? 2 : Math.floor(this.r() * 6)]);
    this.paper.setX(i, p); this.rib.setXYZ(i, c.r, c.g, c.b); this.paper.needsUpdate = this.rib.needsUpdate = true;
    this.set(i, V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, tilt * .7)), V(...size)); this.mesh.count = this.n; return i;
  }
  set(i, p, q, s) { this.mesh.setMatrixAt(i, _m.compose(p, q, s)); this.mesh.instanceMatrix.needsUpdate = true; }
}
const _m = new THREE.Matrix4();

/* ---------- 산타 ---------- */
export function makeSanta() {
  const root = new THREE.Group(), r = rng(77);
  const red = std(0xc40d1c, .72, 0, { emissive: 0x3a0004, emissiveIntensity: .6 }), fur = std(0xf7f8ff, .95, 0, { emissive: 0x8fa0c0, emissiveIntensity: .12 }), black = std(0x14110f, .42), gold = std(0xffc64a, .22, .95), skin = std(0xf2b08c, .62), pink = std(0xe8745f, .65), eye = std(0x1a1210, .15), glove = std(0x155c33, .8);
  const furry = (parent, path, thick, n, closed = true) => { // 작은 공을 촘촘히 엮어 복슬복슬한 털 띠로
    const c = new THREE.CatmullRomCurve3(path.map(p => V(...p)), closed);
    for (let i = 0; i < n; i++) { const p = c.getPointAt(i / (closed ? n : n - 1)); put(parent, new THREE.IcosahedronGeometry(thick * (.92 + r() * .28), 1), fur, [p.x + (r() - .5) * thick * .3, p.y + (r() - .5) * thick * .3, p.z + (r() - .5) * thick * .3]); }
  };
  const ring = (y, rx, rz = rx, x = 0, z = 0) => [...Array(12)].map((_, i) => [x + Math.cos(i / 12 * TAU) * rx, y, z + Math.sin(i / 12 * TAU) * rz]);

  const leg = s => {
    const g = joint(root, [s * .42, 1.45, 0]);
    put(g, new THREE.CapsuleGeometry(.36, .55, 6, 16), red, [0, -.35, 0]);
    put(g, new THREE.CylinderGeometry(.33, .3, .62, 16), black, [0, -1.02, 0]); put(g, ball(.36), black, [0, -1.25, .16], [0, 0, 0], [.95, .62, 1.45]); put(g, new THREE.BoxGeometry(.62, .1, 1.05), black, [0, -1.41, .16]);
    furry(g, ring(-.74, .34), .12, 16); return g;
  };
  const legL = leg(-1), legR = leg(1);

  const body = joint(root, [0, 0, 0]);
  const prof = [[.02, 1.05], [.95, 1.08], [1.06, 1.35], [1.12, 1.75], [1.08, 2.12], [.95, 2.5], [.72, 2.85], [.45, 3.08], [.02, 3.14]].map(p => new THREE.Vector2(...p));
  put(body, new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(28), 36), red, [0, 0, 0], [0, 0, 0], [1, 1, .94]);
  furry(body, ring(1.1, .98, .92), .17, 38); furry(body, ring(3.0, .47, .45), .17, 20);
  furry(body, [[0, 1.2, 1.0], [0, 1.6, 1.08], [0, 2.1, 1.04], [0, 2.5, .9], [0, 2.85, .68]], .13, 15, false);
  put(body, new THREE.CylinderGeometry(1.145, 1.15, .26, 40, 1), black, [0, 1.72, 0], [0, 0, 0], [1, 1, .945]);
  for (const [x, y, w, h] of [[0, .17, .56, .09], [0, -.17, .56, .09], [-.24, 0, .09, .4], [.24, 0, .09, .4]]) put(body, new THREE.BoxGeometry(w, h, .1), gold, [x, 1.72 + y, 1.17]);
  put(body, new THREE.BoxGeometry(.3, .06, .08), gold, [.07, 1.72, 1.19]);

  const head = joint(body, [0, 3.2, 0]);
  put(head, ball(.53, 28, 20), skin, [0, .32, 0], [0, 0, 0], [1, 1.04, .97]);
  put(head, ball(.125), pink, [0, .3, .57]); for (const s of [-1, 1]) {
    put(head, ball(.15), pink, [s * .29, .24, .39], [0, 0, 0], [1, .8, .6]); put(head, ball(.066), eye, [s * .185, .46, .475]); put(head, ball(.02, 8, 6), fur, [s * .165, .485, .535]);
    put(head, new THREE.CapsuleGeometry(.045, .14, 4, 8), fur, [s * .2, .6, .47], [.2, 0, Math.PI / 2 - s * .25]);
    put(head, new THREE.CapsuleGeometry(.085, .24, 6, 10), fur, [s * .17, .17, .57], [0, s * .35, Math.PI / 2 + s * .38]); put(head, ball(.12), skin, [s * .52, .32, 0]);
  }
  for (let i = 0; i < 95; i++) { // 풍성한 수염
    const u = r(), a = (r() - .5) * 2.5 * (1 - u * .55), y = .14 - u * .95, rr = .5 - u * u * .1; put(head, new THREE.IcosahedronGeometry(lerp(.17, .1, u) * (.85 + r() * .4), 1), fur, [Math.sin(a) * rr, y, Math.cos(a) * rr * .9 + .04 + u * .24]);
  }
  for (let i = 0; i < 26; i++) { const a = Math.PI / 2 + r() * Math.PI; put(head, new THREE.IcosahedronGeometry(.15, 1), fur, [Math.cos(a + Math.PI / 2 + Math.PI) * .43, .05 + r() * .4, -Math.abs(Math.sin(a + Math.PI / 2)) * .4]); }
  furry(head, ring(.72, .47, .46), .145, 22);
  const hat = new THREE.ConeGeometry(.49, 1.35, 24, 10, true), hp = hat.attributes.position; // 옆으로 꺾인 모자
  for (let i = 0; i < hp.count; i++) { const h = hp.getY(i) / 1.35 + .5, b = Math.max(0, h - .3); hp.setXYZ(i, hp.getX(i) + b * b * 1.5, h * 1.35 - b * b * 1.15, hp.getZ(i) - b * .25); }
  hat.computeVertexNormals(); put(head, hat, std(0xc40d1c, .72, 0, { side: THREE.DoubleSide, emissive: 0x3a0004, emissiveIntensity: .6 }), [0, .74, 0]);
  put(head, new THREE.IcosahedronGeometry(.19, 2), fur, [.76, 1.42, -.18]);

  const arm = s => {
    const g = joint(body, [s * .78, 2.68, 0]);
    put(g, ball(.36), red); put(g, new THREE.CapsuleGeometry(.29, .78, 6, 16), red, [0, -.55, 0]); furry(g, ring(-1.06, .27), .12, 14);
    put(g, ball(.25), glove, [0, -1.32, .02], [0, 0, 0], [.9, 1.1, .7]); put(g, new THREE.CapsuleGeometry(.08, .16, 4, 8), glove, [-s * .2, -1.22, .1], [0, 0, -s * .7]); return g;
  };
  const armL = arm(-1), armR = arm(1);
  bake(root);
  return { root, legL, legR, armL, armR, head, body };
}

/* ---------- 순록 ---------- */
export function makeDeer(rudolph) {
  const root = new THREE.Group(), fur = std(0x7a4a2a, .85), pale = std(0xcfae88, .9), dark = std(0x2a1a12, .6), horn = std(0xb78d5c, .7), red = std(0xb80f1e, .55), gold = std(0xffc64a, .22, .95);
  put(root, new THREE.CapsuleGeometry(.5, 1.25, 10, 20), fur, [0, 1.95, 0], [0, 0, Math.PI / 2], [1.05, 1, .88]); put(root, ball(.46), pale, [.05, 1.72, 0], [0, 0, 0], [1.9, .72, .85]);
  put(root, ball(.17), pale, [-1.2, 2.22, 0], [0, 0, .6], [1.5, .8, .8]);
  for (const x of [.52, -.35]) { put(root, new THREE.TorusGeometry(.5, .055, 8, 30), red, [x, 1.95, 0], [0, Math.PI / 2, 0], [.94, 1.1, 1]); }
  for (const s of [-1, 1]) { put(root, new THREE.CylinderGeometry(.03, .03, 2, 6), red, [-.3, 2.05, s * .47], [0, 0, Math.PI / 2]); for (let i = 0; i < 4; i++) put(root, ball(.075, 10, 8), gold, [.35 - i * .25, 1.98, s * .5]); }
  const head = joint(root, [.85, 2.2, 0]);
  put(head, new THREE.CapsuleGeometry(.27, .75, 8, 14), fur, [.28, .35, 0], [0, 0, -.62], [1, 1, .85]); put(head, new THREE.TorusGeometry(.31, .06, 8, 22), red, [.2, .24, 0], [Math.PI / 2, .0, 0], [1, .9, 1]); put(head, ball(.11, 10, 8), gold, [.43, .02, 0]);
  put(head, ball(.33), fur, [.68, .92, 0], [0, 0, -.2], [1.2, .95, .85]); put(head, new THREE.CapsuleGeometry(.185, .34, 6, 14), pale, [1.05, .78, 0], [0, 0, Math.PI / 2 - .25]);
  const nose = put(head, ball(rudolph ? .15 : .1), rudolph ? std(0xff2010, .2, 0, { emissive: 0xff1505, emissiveIntensity: 4 }) : dark, [1.35, .76, 0]);
  for (const s of [-1, 1]) {
    put(head, ball(.055, 10, 8), dark, [.86, 1.02, s * .235]); put(head, ball(.13), fur, [.5, 1.12, s * .36], [s * .5, 0, .2], [.6, .5, 1.6]);
    const a = [[.56, 1.18, s * .13], [.42, 1.6, s * .4], [.32, 2.05, s * .62], [.52, 2.5, s * .66]]; put(head, tube(a, .05, 20, 7), horn);
    for (const [p, q] of [[[.46, 1.5, s * .33], [.86, 1.86, s * .42]], [[.33, 1.95, s * .58], [.05, 2.32, s * .78]], [[.38, 2.2, s * .65], [.8, 2.42, s * .84]], [[.4, 1.65, s * .42], [.1, 1.85, s * .5]]]) put(head, tube([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - .06, (p[2] + q[2]) / 2], q], .036, 8, 6), horn);
  }
  const legs = [[.68, 1], [.68, -1], [-.72, 1], [-.72, -1]].map(([x, s], i) => {
    const g = joint(root, [x, 1.7, s * .27]); put(g, new THREE.CapsuleGeometry(i < 2 ? .15 : .2, .45, 6, 12), fur, [0, -.25, 0]);
    const k = joint(g, [0, -.68, 0]); put(k, new THREE.CylinderGeometry(.095, .075, .85, 10), fur, [0, -.4, 0]); put(k, new THREE.CylinderGeometry(.085, .125, .2, 10), dark, [.02, -.9, 0]); return { hip: g, knee: k };
  });
  bake(root); if (rudolph) { const h = halo(0xff2a14, 3.4, .8); h.position.set(1.42, .76, 0); head.add(h); }
  return { root, legs, head };
}

/* ---------- 선물을 가득 실은 썰매 (+x가 앞) ---------- */
export function makeSleigh() {
  const root = new THREE.Group(), r = rng(31), W = 1.65;
  const red = std(0xb30a1a, .22, .25, { side: THREE.DoubleSide, envMapIntensity: 1.4, emissive: 0x300004, emissiveIntensity: .8 }), gold = std(0xffc64a, .2, .95, { envMapIntensity: 1.8, emissive: 0x7a3c00, emissiveIntensity: .3 }), plush = std(0x5a0d1c, .9), wood = std(0x4a2a18, .8);
  const s = new THREE.Shape(); s.moveTo(2.4, 1.0); s.bezierCurveTo(3.6, 1.05, 4.3, 1.9, 4.05, 2.9); s.bezierCurveTo(3.9, 3.55, 3.1, 3.35, 3.2, 2.85); s.bezierCurveTo(3.3, 2.35, 2.7, 2.1, 1.9, 2.15); s.bezierCurveTo(.6, 2.2, .3, 2.9, -.6, 3.05); s.bezierCurveTo(-1.8, 3.2, -2.8, 3.1, -3.5, 3.9); s.bezierCurveTo(-3.9, 4.4, -4.6, 4.1, -4.35, 3.4); s.bezierCurveTo(-4.0, 2.3, -4.0, 1.1, -2.9, 1.0); s.lineTo(2.4, 1.0);
  const outline = s.getPoints(22);
  for (const z of [-W, W]) {
    put(root, new THREE.ExtrudeGeometry(s, { depth: .14, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2, curveSegments: 22 }), red, [0, 0, z - .07]);
    put(root, tube(outline.slice(0, -1).filter((_, i) => i % 3 === 0).map(p => [p.x, p.y, z]), .085, 160, 8), gold);
    const so = Math.sign(z); // 옆면의 금빛 소용돌이
    for (const [cx, cy, k, d] of [[-2.6, 2.1, .62, 1], [2.5, 1.62, .36, -1], [-.4, 1.95, .5, -1]]) { const p = []; for (let i = 0; i < 26; i++) { const a = i / 25 * 9, q = k * (1 - i / 29); p.push([cx + Math.cos(a * d) * q * 1.35, cy + Math.sin(a * d) * q, z + so * .13]); } put(root, tube(p, .04, 90, 6), gold); }
  }
  const strip = (pts) => { const pos = [], idx = []; pts.forEach((p, i) => { pos.push(p.x, p.y, -W, p.x, p.y, W); if (i) { const b = i * 2; idx.push(b - 2, b - 1, b, b, b - 1, b + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  put(root, strip(outline.slice(0, 34)), red); put(root, strip(outline.slice(110)), red); put(root, new THREE.BoxGeometry(5.4, .12, W * 2), wood, [-.25, 1.05, 0]);
  put(root, new THREE.BoxGeometry(1.5, .55, W * 1.9), plush, [.95, 1.5, 0]); put(root, new THREE.CapsuleGeometry(.24, 2.6, 6, 12), plush, [1.62, 1.72, 0], [Math.PI / 2, 0, 0]);
  put(root, new THREE.BoxGeometry(.35, 1.7, W * 1.95), plush, [.12, 2.2, 0], [0, 0, .18]); put(root, tube([[-.02, 3.05, -W], [-.05, 3.25, 0], [-.02, 3.05, W]], .1, 24), gold);
  for (const z of [-1.35, 1.35]) { // 미끄럼 날
    put(root, tube([[-4.5, .14, z], [-2.5, .1, z], [1, .1, z], [3.4, .12, z], [4.7, .5, z], [5.3, 1.35, z], [4.9, 2.0, z], [4.35, 1.75, z]], .095, 90, 8), gold);
    for (const x of [-3, -.6, 1.9]) { put(root, tube([[x - .5, .1, z], [x, .55, z], [x + .1, 1.05, z]], .065, 14), gold); put(root, tube([[x + .7, .1, z], [x + .2, .55, z], [x + .1, 1.05, z]], .065, 14), gold); }
  }
  // 넘치도록 쌓은 선물
  const gifts = new Gifts(90, 8);
  for (let l = 0; l < 7; l++) for (let i = 0; i < 13 - l; i++) {
    const w = lerp(1.35, .8, l / 6), h = .75 + r() * .6, spread = 1.12 - l * .13, cx = -2.05;
    gifts.add([cx + (r() - .5) * 2.9 * spread, 1.5 + l * .68 + r() * .15, (r() - .5) * (l < 3 ? 1.3 : 2.6 * spread)], [w * (.7 + r() * .5), h, w * (.7 + r() * .5)], r() * TAU, (r() - .5) * .5 * (l / 4));
  }
  // 산타의 선물 자루
  const sp = [[.02, 0], [.85, .05], [1.12, .6], [1.02, 1.25], [.6, 1.75], [.34, 1.95], [.5, 2.2], [.62, 2.38]].map(p => new THREE.Vector2(...p));
  put(root, new THREE.LatheGeometry(new THREE.SplineCurve(sp).getPoints(22), 22), std(0x9c1a28, .9, 0, { side: THREE.DoubleSide }), [-2.5, 5.0, .55], [.12, 0, .22]); put(root, new THREE.TorusGeometry(.38, .07, 8, 20), gold, [-2.92, 6.9, .8], [Math.PI / 2, .2, 0]);
  gifts.add([-3.0, 7.45, .8], [.62, .62, .62], .4, .35); gifts.add([-3.3, 7.3, .4], [.42, .5, .42], 1.1, -.4);
  const bear = std(0xa8713d, .95), eye = std(0x140e0a, .2); // 곰 인형
  const b = new THREE.Group(); b.position.set(-.85, 5.0, -.8); b.rotation.set(0, .3, 0); b.scale.setScalar(.8); root.add(b);
  put(b, ball(.5), bear, [0, 0, 0], [0, 0, 0], [.9, 1.05, .9]); put(b, ball(.42), bear, [0, .72, 0]); for (const q of [-1, 1]) { put(b, ball(.15), bear, [0, 1.05, q * .3]); put(b, ball(.17), bear, [.25, .1, q * .45], [0, 0, 0], [1.6, 1, 1]); put(b, ball(.19), bear, [.4, -.4, q * .28], [0, 0, 0], [1.5, 1, 1]); put(b, ball(.045, 8, 6), eye, [.38, .82, q * .15]); } put(b, ball(.15), std(0xe0b98a, .9), [.37, .65, 0]); put(b, ball(.05, 8, 6), eye, [.51, .7, 0]);
  const cane = candyCane(.13); for (const [x, z, a, k] of [[-3.5, .9, .35, .8], [-3.35, -1.1, .5, .7], [-1.0, 1.15, -.2, .75]]) put(root, cane.geo, cane.mat, [x, 3.2, z], [a * .3, z > 0 ? 0 : 2, a], k);
  for (const z of [-1.45, 1.45]) { put(root, ball(.2), std(0xfff0c8, .4, 0, { emissive: 0xffb048, emissiveIntensity: 5 }), [4.1, 3.55, z]); put(root, new THREE.ConeGeometry(.3, .25, 12), gold, [4.1, 3.82, z]); }
  bake(root); root.add(gifts.mesh);
  for (const z of [-1.45, 1.45]) { const h = halo(0xffb455, 3.6, .7); h.position.set(4.15, 3.55, z); root.add(h); }
  return root;
}

export function makeRig() { // 썰매 + 순록 네 마리 + 고삐 + 산타
  const root = new THREE.Group(), sleigh = makeSleigh(), santa = makeSanta(), deer = [], strap = std(0x8a1420, .6), gold = std(0xffc64a, .25, .9);
  root.add(sleigh, santa.root);
  [[8.3, 1.05, 0], [8.3, -1.05, 0], [12.3, 1.05, 0], [12.3, -1.05, 1]].forEach(([x, z, rud], i) => { const d = makeDeer(!!rud); d.root.position.set(x, 0, z); d.phase = i * 1.3; root.add(d.root); deer.push(d); });
  const reins = new THREE.Group();
  for (const s of [-1, 1]) { put(reins, tube([[2.2, 2.7, s * .5], [4.5, 2.15, s * .9], [7.2, 2.2, s * .56], [9.4, 2.35, s * .56], [11.4, 2.2, s * .56], [13.3, 2.4, s * .56]], .035, 60, 6), strap); put(reins, tube([[4.4, 1.2, s * .8], [6.8, 1.75, s * .56], [11, 1.8, s * .5]], .045, 40, 6), strap); }
  put(reins, new THREE.CylinderGeometry(.06, .06, 8.6, 8), gold, [7.6, 1.35, 0], [0, 0, Math.PI / 2 + .02]); bake(reins); root.add(reins);
  return { root, sleigh, santa, deer };
}

export function makeSnowman() {
  const g = new THREE.Group(), snow = std(0xeef4ff, .85), coal = std(0x14141a, .5), wood = std(0x4a2f1d, .9), scarf = std(0x168a4a, .85);
  put(g, ball(1.6, 30, 22), snow, [0, 1.35, 0], [0, 0, 0], [1, .92, 1]); put(g, ball(1.15, 28, 20), snow, [0, 3.35, 0]); put(g, ball(.82, 26, 18), snow, [0, 4.95, 0]);
  put(g, new THREE.ConeGeometry(.13, .95, 12), std(0xff7a1f, .6), [0, 4.92, 1.15], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) { put(g, ball(.1), coal, [s * .28, 5.2, .72]); put(g, tube([[s * .95, 3.6, 0], [s * 1.8, 4.1, .1], [s * 2.5, 4.7, .1]], .07, 14, 6), wood); put(g, tube([[s * 2.1, 4.35, .1], [s * 2.55, 4.3, .3]], .05, 6, 6), wood); }
  for (let i = -2; i <= 2; i++) put(g, ball(.055, 8, 6), coal, [i * .14, 4.63 + i * i * .035, .77]); for (const y of [2.95, 3.4, 3.85]) put(g, ball(.1), coal, [0, y, 1.1 - Math.abs(y - 3.35) * .25]);
  put(g, new THREE.TorusGeometry(.72, .2, 10, 28), scarf, [0, 4.28, 0], [Math.PI / 2, 0, 0]); put(g, new THREE.BoxGeometry(.42, 1.4, .14), scarf, [.5, 3.6, .98], [-.15, .4, .12]);
  put(g, new THREE.CylinderGeometry(1.05, 1.05, .1, 28), coal, [0, 5.55, 0], [.0, 0, .08]); put(g, new THREE.CylinderGeometry(.62, .68, 1.05, 26), coal, [-.04, 6.05, 0], [0, 0, .08]); put(g, new THREE.CylinderGeometry(.69, .69, .2, 26), std(0xc41424, .6), [0, 5.72, 0], [0, 0, .08]);
  return bake(g);
}
export function makeLamp() {
  const g = new THREE.Group(), iron = std(0x10141f, .45, .6), lit = std(0xffe0a8, .4, 0, { emissive: 0xffa640, emissiveIntensity: 4 });
  put(g, new THREE.CylinderGeometry(.12, .2, 5.6, 10), iron, [0, 2.8, 0]); put(g, new THREE.CylinderGeometry(.42, .5, .5, 10), iron, [0, .25, 0]); put(g, new THREE.CylinderGeometry(.42, .3, .9, 6), lit, [0, 6.05, 0]); put(g, new THREE.ConeGeometry(.68, .5, 6), iron, [0, 6.75, 0]); put(g, ball(.62, 14, 8), std(0xeef4ff, .85), [0, 6.86, 0], [0, 0, 0], [1, .38, 1]);
  put(g, new THREE.TorusGeometry(.5, .13, 8, 22), std(0x145c30, .8), [0, 5.0, .16]); put(g, ball(.13, 10, 8), std(0xd01020, .3), [0, 4.55, .3]);
  bake(g); const h = halo(0xffa94f, 9, .6); h.position.y = 6.05; g.add(h); return g;
}
