// 주인공: 거대한 크리스마스 트리와 장식
import * as THREE from 'three';
import { rng, std, put, bake, halo, glowTexture, TAU, lerp, smooth, plain } from './util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { foliage, branchCard } from './land.js';
import pVert from './glsl/points.vert.glsl';
import pFrag from './glsl/points.frag.glsl';

export const TREE = { base: 5.2, h: 62, r: 23.5 };
/** 높이 t(0..1)에서 나무 겉면까지의 반지름. 아홉 단으로 층이 진다 */
export const radius = t => TREE.r * Math.pow(1 - t, .93) * (.90 + .14 * (1 - (t * 9 % 1))) + .25;
const surf = (t, a, k = 1) => { const r = radius(t) * k; return [Math.cos(a) * r, TREE.base + t * TREE.h, Math.sin(a) * r]; };
const GOLD = Math.PI * (3 - Math.sqrt(5));

export function candyCane(tube = .16) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff6ee'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#d3101f';
  for (const o of [-64, 0, 64]) { g.beginPath(); g.moveTo(o, 0); g.lineTo(o + 30, 0); g.lineTo(o + 94, 64); g.lineTo(o + 64, 64); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(9, 1);
  const pts = [[0, 0], [0, .8], [0, 1.6], [0, 2.3]]; for (let i = 1; i <= 8; i++) { const a = Math.PI - i / 8 * Math.PI * 1.05; pts.push([.55 + Math.cos(a) * .55, 2.3 + Math.sin(a) * .55]); }
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)));
  const parts = [new THREE.TubeGeometry(curve, 36, tube, 10)];
  for (const u of [0, 1]) { const s = new THREE.SphereGeometry(tube, 10, 6); const p = curve.getPoint(u); s.translate(p.x, p.y, p.z); parts.push(s); }
  return { geo: mergeGeometries(parts.map(plain)), mat: new THREE.MeshStandardMaterial({ map, roughness: .25, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .12 }) };
}
export function starGeo(R = 1, inner = .42, thick = .28) {
  const pos = [], rim = [...Array(10)].map((_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * inner : R; return [Math.cos(a) * r, Math.sin(a) * r, 0]; });
  for (let i = 0; i < 10; i++) { const a = rim[i], b = rim[(i + 1) % 10]; pos.push(0, 0, thick * R, ...a, ...b, 0, 0, -thick * R, ...b, ...a); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
}
function bowGeo() {
  const parts = [];
  for (const s of [-1, 1]) {
    const l = new THREE.TorusGeometry(.5, .17, 14, 36); l.scale(1, .68, 1.5); l.rotateZ(s * .3); l.translate(s * .56, .12, 0); parts.push(l);
    const t = new THREE.BoxGeometry(.3, 1.5, .08, 1, 5); t.translate(0, -.75, 0); t.rotateZ(s * .35); t.translate(s * .1, 0, 0); parts.push(t);
  }
  parts.push(new THREE.SphereGeometry(.24, 10, 8)); return mergeGeometries(parts.map(plain));
}
function bellGeo() {
  const g = new THREE.LatheGeometry([[0, .62], [.16, .6], [.3, .45], [.36, .1], [.46, -.2], [.62, -.38], [.6, -.44], [.4, -.3]].map(p => new THREE.Vector2(...p)), 36);
  const b = new THREE.SphereGeometry(.15, 16, 12); b.translate(0, -.45, 0); return mergeGeometries([plain(g), plain(b)]);
}

export function makeTree(uniforms) {
  const root = new THREE.Group(), rand = rng(1224), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();

  // 줄기와 속을 채우는 어두운 원뿔
  put(root, new THREE.CylinderGeometry(1.5, 3.1, 12, 14), std(0x3a2114, .95), [0, 3.5, 0]).castShadow = true;
  put(root, new THREE.ConeGeometry(TREE.r * .66, TREE.h * .93, 28, 1), std(0x03170c, 1), [0, TREE.base + 1 + TREE.h * .465, 0]).castShadow = true;

  // 가지 2,700개
  const N = 2700, leaf = foliage({ dark: 0x04240f, light: 0x2f9a45, snow: .50, glow: .14 });
  const br = new THREE.InstancedMesh(branchCard(3, .24, .12), leaf, N);
  for (let i = 0; i < N; i++) {
    const u = (i + rand()) / N, t = Math.min(.985, lerp(1 - Math.sqrt(1 - u), u, .22)), a = i * GOLD + rand() * .4;
    const inner = i % 4 === 0 ? .82 : 1, R = radius(t) * inner * (.95 + rand() * .1), droop = lerp(.62, .28, t) + (rand() - .5) * .3;
    const L = Math.min(lerp(9.2, 1.9, Math.pow(t, .8)) * (.92 + rand() * .42), R / Math.cos(droop) + .3), r0 = R - L * Math.cos(droop);
    e.set((rand() - .5) * .9, 0, -droop); q.setFromEuler(e); q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a));
    br.setMatrixAt(i, m.compose(new THREE.Vector3(Math.cos(a) * r0, TREE.base + t * TREE.h + L * Math.sin(droop) * .8, Math.sin(a) * r0), q, new THREE.Vector3(L, L, L * .82)));
    const k = .72 + rand() * .5; br.setColorAt(i, col.setRGB(k * (.9 + rand() * .25), k, k * (.85 + rand() * .3)));
  }
  br.castShadow = br.receiveShadow = true; br.frustumCulled = false; root.add(br);

  /** 원판에만 쓰는 정밀한 쌍둥이. 원래 것은 카메라가 움직일 때와 그림자에만 쓴다 */
  const fine = (im, geo) => { const f = new THREE.InstancedMesh(geo, im.material, im.count); f.instanceMatrix = im.instanceMatrix; f.instanceColor = im.instanceColor; f.receiveShadow = true; f.frustumCulled = false; f.layers.set(2); im.layers.set(3); root.add(f); };
  fine(br, branchCard(8, .24, .12));
  // 원판에는 사이사이를 메우는 잔가지를 더 심는다
  const N2 = 4200, twig = new THREE.InstancedMesh(branchCard(5, .3, .14), leaf, N2);
  for (let i = 0; i < N2; i++) {
    const u = (i + rand()) / N2, t = Math.min(.985, lerp(1 - Math.sqrt(1 - u), u, .18)), a = i * GOLD + 1.1 + rand() * .6, R = radius(t) * (.90 + rand() * .13), droop = lerp(.5, .1, t) + (rand() - .5) * .6, L = Math.min(lerp(4.6, 1.2, Math.pow(t, .8)) * (.75 + rand() * .5), R * .9), r0 = R - L * Math.cos(droop);
    e.set((rand() - .5) * 1.7, (rand() - .5) * .9, -droop); q.setFromEuler(e); q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a));
    twig.setMatrixAt(i, m.compose(new THREE.Vector3(Math.cos(a) * r0, TREE.base + t * TREE.h + L * Math.sin(droop) * .8, Math.sin(a) * r0), q, new THREE.Vector3(L, L, L * .9)));
    const k = .7 + rand() * .55; twig.setColorAt(i, col.setRGB(k * (.9 + rand() * .25), k, k * (.85 + rand() * .3)));
  }
  twig.receiveShadow = true; twig.frustumCulled = false; twig.layers.set(2); root.add(twig);

  // 장식 배치 도우미
  const scatter = (geo, mat, n, size, colors, place) => {
    const im = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) {
      const u = (i + rand()) / n, t = Math.min(.95, .02 + lerp(1 - Math.sqrt(1 - u), u, .25)), a = (place ?? 0) + i * GOLD + rand() * .5, s = size(rand(), t);
      e.set((rand() - .5) * .3, Math.PI / 2 - a, (rand() - .5) * .5); q.setFromEuler(e);
      im.setMatrixAt(i, m.compose(new THREE.Vector3(...surf(t, a, 1.005)), q, new THREE.Vector3(s, s, s)));
      if (colors) im.setColorAt(i, col.set(colors[Math.floor(rand() * colors.length)]));
    }
    im.castShadow = true; im.frustumCulled = false; root.add(im); return im;
  };
  const ball = mergeGeometries([plain(new THREE.SphereGeometry(1, 16, 11)), plain(new THREE.CylinderGeometry(.2, .24, .28, 10).translate(0, 1.05, 0))]);
  const orb = mergeGeometries([plain(new THREE.SphereGeometry(1, 40, 28)), plain(new THREE.CylinderGeometry(.2, .24, .28, 20).translate(0, 1.05, 0)), plain(new THREE.TorusGeometry(.13, .03, 8, 18).translate(0, 1.28, 0))]);
  const gem = [0xe01224, 0xe01224, 0xffb521, 0xffb521, 0x1c63ff, 0xd9e6f5, 0xe02a8a, 0x19b563, 0x8a35e8];
  fine(scatter(ball, std(0xffffff, .10, .82, { envMapIntensity: 1.7 }), 420, (r, t) => lerp(1.05, .42, t) * (.65 + r * .6), gem), orb);
  fine(scatter(ball, std(0xffffff, .42, .55, { envMapIntensity: 1.3 }), 240, (r, t) => lerp(.85, .38, t) * (.65 + r * .5), gem, 1.3), orb);
  const cane = candyCane(); scatter(cane.geo, cane.mat, 70, (r, t) => lerp(1.15, .6, t), null, 2.1);
  scatter(starGeo(), std(0xffc53a, .25, .85, { emissive: 0xff9a14, emissiveIntensity: .55, flatShading: true }), 95, (r, t) => lerp(1.35, .6, t) * (.8 + r * .4), null, .7);
  scatter(bowGeo(), std(0xd30d22, .42, .1, { emissive: 0x5c0008, emissiveIntensity: .5 }), 75, (r, t) => lerp(1.5, .7, t), null, 3.3);
  scatter(bellGeo(), std(0xffcf5a, .2, .95, { envMapIntensity: 1.8 }), 60, (r, t) => lerp(1.5, .7, t), null, 4.4);

  // 비단 리본: 금테를 두른 붉은 띠가 물결치며 감아 오른다
  const pos = [], uv = [], idx = [], S = 1500, turns = 6.5;
  for (let i = 0; i <= S; i++) {
    const t = .025 + i / S * .92, a = t * turns * TAU + .6, sag = Math.sin(a * 6.5), w = lerp(1.25, .5, t) * smooth(0, .035, i / S) * (1 - smooth(.97, 1, i / S)), k = 1.03 + .018 * sag;
    for (const s of [-1, 1]) { const p = surf(t, a, k), y = p[1] + sag * lerp(.75, .2, t) + s * w * .75, f = 1 - s * w * .30 / (radius(t) + 1); pos.push(p[0] * f, y, p[2] * f); uv.push(i / S * 60, (s + 1) / 2); }
    if (i < S) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); rg.computeVertexNormals();
  const satin = glowTexture((g, s) => { g.fillStyle = '#c80f22'; g.fillRect(0, 0, s, s); g.fillStyle = '#ffce55'; g.fillRect(0, 0, s, s * .16); g.fillRect(0, s * .84, s, s * .16); }, 256); satin.anisotropy = 8; satin.wrapS = THREE.RepeatWrapping;
  const ribbon = put(root, rg, std(0xffffff, .52, .12, { map: satin, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: satin, emissiveIntensity: .28 })); ribbon.castShadow = true;

  // 금구슬 줄
  const beads = 2400, bm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5), std(0xffc648, .18, .95, { envMapIntensity: 2, emissive: 0xff8c1a, emissiveIntensity: .18 }), beads);
  for (let i = 0; i < beads; i++) {
    const t = .015 + Math.pow(i / beads, 1.18) * .94, a = -t * 8 * TAU, p = surf(t, a, 1.02), s = lerp(.27, .12, t);
    p[1] -= Math.abs(Math.sin(a * 5)) * lerp(1.5, .3, t); bm.setMatrixAt(i, m.makeScale(s, s, s).setPosition(...p));
  }
  bm.frustumCulled = false; root.add(bm); fine(bm, new THREE.SphereGeometry(1, 16, 12));

  // 꼬마전구: 색은 AssemblyScript가 매 프레임 채운다
  const B = 7600, bp = new Float32Array(B * 3), bs = new Float32Array(B), info = new Float32Array(B * 4);
  for (let i = 0; i < B; i++) {
    const strand = i < B * .55; let t, a;
    if (strand) { const u = i / (B * .55); t = .01 + (1 - Math.sqrt(1 - u * .995)) * .97; a = t * 21 * TAU + Math.sin(t * 300) * .03; }
    else { const u = rand(); t = .01 + Math.min(.98, 1 - Math.sqrt(1 - u)) * .98; a = rand() * TAU; }
    const p = surf(t, a, 1.0 + rand() * .045); p[1] += Math.sin(a * 9) * .25; bp.set(p, i * 3);
    bs[i] = lerp(.92, .62, t) * (strand ? .85 : .7 + rand() * .75); info.set([t, ((a % TAU) + TAU) % TAU, rand(), Math.floor(rand() * 6)], i * 4);
  }
  const bg = new THREE.BufferGeometry(), bc = new THREE.BufferAttribute(new Float32Array(B * 3), 3); bc.setUsage(THREE.DynamicDrawUsage);
  bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bg.setAttribute('aColor', bc); bg.setAttribute('aSize', new THREE.BufferAttribute(bs, 1));
  const ptMat = defines => new THREE.ShaderMaterial({ defines, uniforms: { uScale: uniforms.uScale, uTime: uniforms.uTime }, vertexShader: pVert, fragmentShader: pFrag, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const bulbs = new THREE.Points(bg, ptMat({})); bulbs.frustumCulled = false; root.add(bulbs);

  // 나무를 감도는 마법 가루 (움직임은 전부 GLSL)
  const D = 900, dg = new THREE.BufferGeometry(), seed = new Float32Array(D * 4).map(() => rand()), dc = new Float32Array(D * 3), ds = new Float32Array(D);
  for (let i = 0; i < D; i++) { dc.set(rand() < .7 ? [1, .72, .32] : [.6, .8, 1], i * 3); ds[i] = .3 + rand() * .6; }
  dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(D * 3), 3)); dg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); dg.setAttribute('aColor', new THREE.BufferAttribute(dc, 3)); dg.setAttribute('aSize', new THREE.BufferAttribute(ds, 1));
  const dust = new THREE.Points(dg, ptMat({ DUST: 1 })); dust.frustumCulled = false; root.add(dust);

  // 꼭대기 별
  const top = new THREE.Group(); top.position.y = TREE.base + TREE.h + 3.4;
  const star = put(top, starGeo(4.6, .43, .24), std(0xffd35c, .2, .7, { emissive: 0xffa31f, emissiveIntensity: 1.5, flatShading: true }));
  put(top, starGeo(2.9, .43, .5), star.material, [0, 0, 0], [0, 0, Math.PI]);
  const rays = glowTexture((g, s) => {
    g.translate(s / 2, s / 2); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) { const l = s * (i % 4 === 0 ? .5 : i % 2 ? .2 : .32), w = i % 4 === 0 ? s * .012 : s * .008, gr = g.createLinearGradient(0, 0, l, 0); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -w); g.lineTo(l, 0); g.lineTo(0, w); g.fill(); g.rotate(Math.PI / 8); }
  }, 512);
  const burst = halo(0xffc25e, 38, .75, rays), aura = halo(0xffa53a, 30, .55); top.add(burst, aura); root.add(top);

  for (const o of [bulbs, dust, burst, aura]) o.layers.set(1);
  return {
    root, bulbs: { count: B, info, color: bc }, leaf,
    update(t) { burst.material.rotation = Math.sin(t * .2) * .12; const k = 1 + .08 * Math.sin(t * 2.1) + .05 * Math.sin(t * 5.3); burst.scale.setScalar(38 * k); aura.scale.setScalar(30 * k); },
  };
}
