// 선물 상자, 눈사람, 가로등
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, std, put, bake, halo, plain, TAU } from './util.js';
import { detail } from './land.js';
import papersURL from '../gen/papers.webp';

const V = (...a) => new THREE.Vector3(...a);
const tube = (pts, r, seg = 40, rad = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, rad);
const ball = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);

/* ---------- 선물 상자 ---------- */
const papers = new THREE.TextureLoader().load(papersURL); papers.colorSpace = THREE.SRGBColorSpace; papers.anisotropy = 12;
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

export function makeSnowman() {
  const g = new THREE.Group(), snow = std(0xeef4ff, .9, 0, { bumpMap: detail, bumpScale: 3.2 }), coal = std(0x14141a, .5), wood = std(0x4a2f1d, .9), scarf = std(0x168a4a, .85);
  put(g, ball(1.6, 64, 44), snow, [0, 1.35, 0], [0, 0, 0], [1, .92, 1]); put(g, ball(1.15, 56, 38), snow, [0, 3.35, 0]); put(g, ball(.82, 48, 32), snow, [0, 4.95, 0]);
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
