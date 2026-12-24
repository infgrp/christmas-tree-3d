import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function rng(seed) { // mulberry32
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const std = (color, roughness = .6, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });

export function plain(geo) { // 합칠 수 있게 속성을 통일
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  g.morphAttributes = {};
  return g;
}
export function put(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos); m.rotation.set(...rot);
  Array.isArray(scale) ? m.scale.set(...scale) : m.scale.setScalar(scale);
  parent.add(m); return m;
}
export function joint(parent, pos) { const g = new THREE.Group(); g.userData.joint = true; g.position.set(...pos); parent.add(g); return g; }

/** 관절 사이의 조각들을 재질별로 한 덩어리로 합쳐 그리기 호출을 줄인다 */
export function bake(root) {
  const bins = new Map(), dead = [], joints = [];
  const walk = (o, m) => {
    for (const c of o.children) {
      if (c.userData.joint) { joints.push(c); continue; }
      if (c.isInstancedMesh || c.isSprite || c.isPoints) continue;
      c.updateMatrix(); const mm = m.clone().multiply(c.matrix);
      if (c.isMesh) { const g = plain(c.geometry).applyMatrix4(mm); (bins.get(c.material) ?? bins.set(c.material, []).get(c.material)).push(g); dead.push(c); }
      walk(c, mm);
    }
  };
  walk(root, new THREE.Matrix4());
  dead.forEach(d => d.removeFromParent());
  for (const [mat, gs] of bins) { const m = new THREE.Mesh(mergeGeometries(gs), mat); m.castShadow = m.receiveShadow = true; root.add(m); }
  joints.forEach(bake);
  return root;
}

export function glowTexture(draw, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const softGlow = glowTexture((g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.18, 'rgba(255,255,255,.42)'); r.addColorStop(.5, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
}, 128);
export function halo(color, size, opacity = 1, map = softGlow) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size); return s;
}
export async function wasm(bytes, env = {}) {
  const { instance } = await WebAssembly.instantiate(bytes, { env: { abort() { throw Error('wasm abort'); }, ...env } });
  return instance.exports;
}
