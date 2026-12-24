// 옻칠한 빅토리아풍 눈썰매. 옆면은 배가 부른 곡면이고 금박 무늬를 그려 넣는다 (+x가 앞)
import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, std, put, bake, halo, softGlow, TAU, lerp, smooth } from './util.js';
import { Clay, mat, furry, flesh } from './sculpt.js';
import { candyCane } from './tree.js';
import { branchCard } from './land.js';
import { Gifts } from './figures.js';
import { makeSanta } from './santa.js';
import { makeDeer } from './deer.js';

const V = (...a) => new THREE.Vector3(...a), W = 1.65;
const tube = (pts, r, seg = 40, rad = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, rad);
const ball = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
/** 납작한 도면을 배부른 차체로 휜다 */
const bend = (x, y, z) => { const t = 1 - .17 * smooth(1.4, 4.2, x) - .07 * smooth(2.4, 4.4, -x), b = .30 * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - .95) / 2.7))); return z / W * (W * t * .90 + b * t); };
const curve = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, bend(p.getX(i), p.getY(i), p.getZ(i))); return g; };

function lacquer() { // 옻칠 바탕 + 금박 덩굴무늬: 색과 금속성을 같은 그림에서
  const w = 2048, h = 840, make = (bg, ink, tone) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), r = rng(12); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (tone) { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#c01022'); q.addColorStop(.55, '#a30a1a'); q.addColorStop(1, '#6e0612'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < .5 ? '20,0,4' : '255,90,80'},${.012 + r() * .02})`; g.beginPath(); g.ellipse(r() * w, r() * h, 60 + r() * 220, 4 + r() * 14, r() * .2 - .1, 0, 7); g.fill(); } }
    g.strokeStyle = g.fillStyle = ink; g.lineCap = 'round';
    const leaf = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * .3, -s * .42, s * .8, -s * .3, s, 0); g.bezierCurveTo(s * .7, s * .12, s * .3, s * .16, 0, 0); g.fill(); g.restore(); };
    const scroll = (x, y, a, R, d, depth) => { // 안으로 말리는 덩굴과 잎
      const n = 70; let px = x, py = y, th = a; const step = R * 5.2 / n;
      for (let i = 0; i < n; i++) { const t = i / n, nx = px + Math.cos(th) * step * (1 - t * .75), ny = py + Math.sin(th) * step * (1 - t * .75); g.lineWidth = lerp(R * .11, R * .035, t); g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); px = nx; py = ny; th += d * lerp(.03, .21, t); if (i % 9 === 5 && t < .8) leaf(px, py, th - d * 1.0, R * lerp(.42, .2, t)); if (depth && i === 16) scroll(px, py, th - d * .9, R * .56, -d, depth - 1); }
      g.beginPath(); g.arc(px, py, R * .085, 0, 7); g.fill();
    };
    scroll(560, 640, -.5, 170, -1, 2); scroll(600, 640, -2.6, 170, 1, 2); scroll(1180, 660, -.35, 125, -1, 2); scroll(1210, 660, -2.8, 125, 1, 2); scroll(1590, 640, -.7, 100, -1, 1); scroll(250, 400, -1.2, 100, -1, 1);
    for (const x of [580, 1195]) { for (let i = -3; i <= 3; i++) leaf(x, 650, -Math.PI / 2 + i * .3, 100 - Math.abs(i) * 14); g.beginPath(); g.arc(x, 655, 15, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
  };
  const map = make('#8a0714', '#ffcf62', true); map.colorSpace = THREE.SRGBColorSpace; return { map, metal: make('rgb(0,64,20)', 'rgb(0,72,235)', false) };
}

function tufted(w, h, nx, ny) { // 단추를 박아 누빈 벨벳
  const g = new THREE.PlaneGeometry(w, h, nx * 9, ny * 9), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / w + .5) * nx, v = (p.getY(i) / h + .5) * ny, a = Math.abs(Math.sin((u + v) * Math.PI / 2 * 1)), b = Math.abs(Math.sin((u - v) * Math.PI / 2)); p.setZ(i, .15 * Math.pow(a * b, .45) * Math.min(1, 6 * Math.min(u, nx - u, v, ny - v) + .1)); }
  g.computeVertexNormals(); return g;
}

export function makeSleigh(land, leaf, layers, weak) {
  const root = new THREE.Group(), hull = new THREE.Group(), r = rng(31), art = lacquer(); root.add(hull);
  const paint = new THREE.MeshPhysicalMaterial({ map: art.map, metalnessMap: art.metal, roughnessMap: art.metal, metalness: 1, roughness: 1, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.7, side: THREE.DoubleSide });
  const red = new THREE.MeshPhysicalMaterial({ color: 0x7d0814, roughness: .3, clearcoat: 1, clearcoatRoughness: .08, side: THREE.DoubleSide }), gold = std(0xdca640, .24, 1, { envMapIntensity: 1.6 }), iron = std(0x2b2c33, .38, .9), plush = std(0x5d0e1a, .92, 0, { side: THREE.DoubleSide }), wood = std(0x5b3820, .62), dark = std(0x24130c, .8);
  const s = new THREE.Shape(); s.moveTo(2.4, 1.0); s.bezierCurveTo(3.6, 1.05, 4.3, 1.9, 4.05, 2.9); s.bezierCurveTo(3.9, 3.55, 3.1, 3.35, 3.2, 2.85); s.bezierCurveTo(3.3, 2.35, 2.7, 2.1, 1.9, 2.15); s.bezierCurveTo(.6, 2.2, .3, 2.9, -.6, 3.05); s.bezierCurveTo(-1.8, 3.2, -2.8, 3.1, -3.5, 3.9); s.bezierCurveTo(-3.9, 4.4, -4.6, 4.1, -4.35, 3.4); s.bezierCurveTo(-4.0, 2.3, -4.0, 1.1, -2.9, 1.0); s.lineTo(2.4, 1.0);
  const outline = s.getPoints(22), rim = outline.slice(0, -1).filter((_, i) => i % 3 === 0);
  let slab = new TessellateModifier(.32, 7).modify(new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 3, curveSegments: 22 }).translate(0, 0, -.05));
  for (const z of [-W, W]) {
    const g = slab.clone().translate(0, 0, z), p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) uv.set([(p.getX(i) + 4.6) / 8.9, (p.getY(i) - .9) / 3.5], i * 2);
    curve(g); g.deleteAttribute('normal'); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); put(hull, toCreasedNormals(g, .7), paint);
    const loop = new THREE.CatmullRomCurve3(rim.map(q => V(q.x, q.y, z)), true); put(hull, curve(new THREE.TubeGeometry(loop, 260, .07, 10, true)), gold);
    const cx = -.4, cy = 2.1, inset = new THREE.CatmullRomCurve3(rim.map(q => V(lerp(q.x, cx, .075), lerp(q.y, cy, .13), z + Math.sign(z) * .105)), true); put(hull, curve(new THREE.TubeGeometry(inset, 220, .016, 6, true)), gold);
  }
  const strip = pts => { const n = 14, pos = [], idx = [], uv = []; pts.forEach((p, i) => { for (let k = 0; k <= n; k++) { pos.push(p.x, p.y, lerp(-W, W, k / n)); uv.push(.02, .5); if (i && k) { const a = i * (n + 1) + k; idx.push(a - n - 2, a - n - 1, a, a - n - 2, a, a - 1); } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); curve(g).computeVertexNormals(); return g; };
  put(hull, strip(outline.slice(0, 34)), red); put(hull, strip(outline.slice(110)), red);
  for (let i = 0; i < 9; i++) put(hull, new THREE.BoxGeometry(5.5, .1, .31), i % 2 ? wood : std(0x4b2d19, .7), [-.25, 1.06, (i - 4) * .325]);
  // 누빈 의자와 놋쇠 단추
  const back = tufted(2.7, 1.55, 6, 3); put(hull, back, plush, [.27, 2.35, 0], [0, Math.PI / 2, -.16]); put(hull, tufted(2.7, 1.35, 6, 3), plush, [.95, 1.76, 0], [-Math.PI / 2, 0, Math.PI / 2]);
  put(hull, new THREE.BoxGeometry(1.4, .5, 2.72), plush, [.93, 1.5, 0]); put(hull, new THREE.BoxGeometry(.24, 1.75, 2.8), red, [.13, 2.28, 0], [0, 0, .16]); put(hull, tube([[.02, 3.12, -1.42], [-.03, 3.27, -.7], [-.05, 3.33, 0], [-.03, 3.27, .7], [.02, 3.12, 1.42]], .085, 40, 10), gold);
  // 쇠 날과 나무 받침, 덩굴 모양 버팀
  for (const z of [-1.32, 1.32]) {
    const run = [[-4.6, .3, z], [-4.3, .1, z], [-2.5, .06, z], [1, .06, z], [3.3, .08, z], [4.5, .4, z], [5.2, 1.2, z], [5.05, 2.0, z], [4.5, 2.05, z], [4.45, 1.62, z], [4.72, 1.6, z]];
    put(hull, tube(run, .06, 150, 10), iron); put(hull, tube(run.slice(1, 8).map(([x, y, q]) => [x - (y > .3 ? .1 : 0), y + .11, q]), .075, 110, 8), wood);
    for (const x of [-3, -.7, 1.8]) for (const d of [-1, 1]) { put(hull, tube([[x + d * .85, .18, z], [x + d * .55, .28, z], [x + d * .2, .6, z], [x + d * .12, 1.02, z * 1.02]], .05, 28, 8), iron); const sp = []; for (let i = 0; i < 20; i++) { const a = i / 19 * 8, q = .17 * (1 - i / 24); sp.push([x + d * (.5 + Math.cos(a) * q), .62 + Math.sin(a) * q, z]); } put(hull, tube(sp, .022, 60, 6), gold); }
    put(hull, new THREE.CapsuleGeometry(.055, 2.5, 6, 10), iron, [z > 0 ? 3.0 : -3.0, .2, 0], [Math.PI / 2, 0, 0]);
  }
  // 앞쪽 등불: 유리 안에 불꽃
  const glass = std(0xffe3b0, .12, 0, { emissive: 0xff9a35, emissiveIntensity: 1.7, transparent: false });
  for (const z of [-1, 1]) { const x = 4.05, y = 3.72, q = z * 1.3; put(hull, new THREE.CylinderGeometry(.13, .13, .32, 16), glass, [x, y, q]); for (const t of [-.19, .19]) put(hull, new THREE.CylinderGeometry(.19, .19, .045, 20), gold, [x, y + t, q]); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78; put(hull, new THREE.CylinderGeometry(.013, .013, .38, 6), gold, [x + Math.cos(a) * .165, y, q + Math.sin(a) * .165]); } put(hull, new THREE.ConeGeometry(.17, .2, 20), gold, [x, y + .31, q]); put(hull, new THREE.TorusGeometry(.05, .012, 6, 16), gold, [x, y + .45, q]); put(hull, new THREE.CylinderGeometry(.03, .045, .3, 8), gold, [x, y - .33, q]); }
  // 눈이 얹힌 앞머리와 뒤 난간
  const snow = std(0xeaf2ff, .9); for (let i = 0; i < 16; i++) { const z = lerp(-1.15, 1.15, i / 15); put(hull, ball(.17, 10, 8), snow, [3.7 + r() * .06, 3.36, z], [0, 0, 0], [1.5, .42 + r() * .25, .95]); }

  // 선물 더미
  const gifts = new Gifts(90, 8);
  for (let l = 0; l < 7; l++) for (let i = 0; i < 13 - l; i++) { const w = lerp(1.35, .8, l / 6), h = .75 + r() * .6, spread = 1.12 - l * .13; gifts.add([-2.05 + (r() - .5) * 2.9 * spread, 1.5 + l * .68 + r() * .15, (r() - .5) * (l < 3 ? 1.3 : 2.6 * spread)], [w * (.7 + r() * .5), h, w * (.7 + r() * .5)], r() * TAU, (r() - .5) * .5 * (l / 4)); }
  // 벨벳 자루: 끈으로 조인 주름
  const prof = [[.02, 0], [.7, .03], [1.02, .35], [1.12, .8], [1.0, 1.3], [.7, 1.68], [.4, 1.88], [.33, 1.98], [.44, 2.14], [.62, 2.34], [.66, 2.42]].map(p => new THREE.Vector2(...p)), sack = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(46), 84), sp = sack.attributes.position;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), a = Math.atan2(z, x), t = smooth(.7, 1.9, y), f = 1 + t * .13 * Math.sin(a * 13 + Math.sin(a * 3) * 1.5) + .05 * Math.sin(a * 3 + y * 3.2) * (1 - t) + .02 * Math.sin(a * 7 - y * 6); sp.setXYZ(i, x * f, y, z * f); }
  sack.computeVertexNormals(); put(hull, sack, std(0x7a1320, .95, 0, { side: THREE.DoubleSide }), [-2.5, 5.0, .55], [.12, 0, .22]); for (const t of [0, .06]) put(hull, new THREE.TorusGeometry(.37, .03, 8, 34), gold, [-2.92 - t * .2, 6.88 + t, .8], [Math.PI / 2 + .12, .22, 0]);
  gifts.add([-3.0, 7.35, .8], [.62, .62, .62], .4, .35); gifts.add([-3.3, 7.25, .4], [.42, .5, .42], 1.1, -.4);
  const cane = candyCane(.13); for (const [x, z, a, k] of [[-3.5, .9, .35, .8], [-3.35, -1.1, .5, .7], [-1.0, 1.15, -.2, .75]]) put(hull, cane.geo, cane.mat, [x, 3.2, z], [a * .3, z > 0 ? 0 : 2, a], k);
  bake(root); root.add(gifts.mesh);

  // 곰 인형도 털을 심는다
  const w = new Clay(), f = mat(0x9a6431, .9, .05), pale = mat(0xd9b585, .9, .035), nose = mat(0x1a100b, .3);
  w.blob([0, 0, 0], [.42, .5, .42], f, { k: .06 }).blob([.12, -.02, 0], [.33, .4, .3], pale, { k: .05 }).blob([.03, .72, 0], [.36, .35, .38], f, { k: .06 }).blob([.31, .64, 0], [.17, .14, .16], pale, { k: .04 }).blob([.46, .69, 0], [.05, .04, .06], nose, { k: .01 });
  for (const q of [-1, 1]) w.blob([0, 1.02, q * .28], [.08, .14, .14], f, { k: .04 }).blob([.06, 1.02, q * .28], [.05, .08, .08], pale, { k: .02 }).limb([.05, .25, q * .4], [.42, -.02, q * .5], .15, .13, f, { k: .06 }).limb([.12, -.36, q * .24], [.62, -.42, q * .34], .17, .16, f, { k: .06 }).blob([.77, -.4, q * .35], [.04, .1, .1], pale, { k: .02 }).blob([.35, .8, q * .13], [.035, .04, .035], nose, { k: .008 });
  w.ring([.02, .42, 0], .27, .27, .06, mat(0xb01020, .6, 0, 1), { k: .01 });
  const bear = new THREE.Mesh(furry(w.bake(land, [-.6, -.75, -.8], [.95, 1.3, .8], .04), Math.max(4, layers - 2)), flesh({ comb: [0, -1, 0], density: 70 })); bear.position.set(-.85, 5.0, -.8); bear.rotation.y = .3; bear.scale.setScalar(.8); bear.castShadow = true; root.add(bear);

  // 난간을 따라 두른 전나무 화환, 붉은 열매, 꼬마전구
  const top = []; for (let i = 44; i < 97; i++) top.push(outline[i]); const N = weak ? 300 : 460, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), line = new THREE.CatmullRomCurve3(top.map(p => V(p.x, p.y, 0)));
  const green = new THREE.InstancedMesh(branchCard(2, .35, .2), leaf, N * 2), berry = new THREE.InstancedMesh(ball(.05, 10, 8), std(0xc40d1c, .25), 90), bulb = new THREE.InstancedMesh(ball(.042, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, .8) }), 60);
  let gi = 0, bi = 0, li = 0;
  for (const side of [-1, 1]) {
    const spot = (t, a, d) => { const p = line.getPointAt(t), sag = Math.abs(Math.sin(t * Math.PI * 4)) * .16; return V(p.x, p.y - .06 + sag * -.6 + Math.sin(a) * d, bend(p.x, p.y, side * W) + side * .03 + Math.cos(a) * d); };
    for (let i = 0; i < N; i++) { const t = (i + r()) / N, a = r() * TAU, L = .34 + r() * .2; e4.set(a, (r() < .5 ? 0 : Math.PI) + (r() - .5) * 1.5, -.35 + r() * .9); green.setMatrixAt(gi++, m4.compose(spot(t, a, .05), q4.setFromEuler(e4), V(L, L, L * .9))); }
    for (let i = 0; i < 45; i++) berry.setMatrixAt(bi++, m4.makeTranslation(spot((Math.floor(i / 3) + .5 + (r() - .5) * .25) / 15, r() * TAU, .15)));
    for (let i = 0; i < 30; i++) bulb.setMatrixAt(li++, m4.makeTranslation(spot((i + .5) / 30, side * .5 + Math.PI * (side < 0 ? 1 : 0) + r(), .17)));
  }
  green.castShadow = true; for (const o of [green, berry, bulb]) { o.frustumCulled = false; root.add(o); }
  for (const z of [-1, 1]) { const h = halo(0xffab4c, 2.6, .5); h.position.set(4.05, 3.72, bend(4.05, 3.7, z * 1.3)); root.add(h); }
  return root;
}

export function makeRig(land, leaf, weak) { // 썰매 + 순록 네 마리 + 고삐 + 산타
  const root = new THREE.Group(), layers = weak ? 10 : 16, sleigh = makeSleigh(land, leaf, layers, weak), santa = makeSanta(land, layers), deer = [], leather = std(0x4a0e14, .5), brass = std(0xd9a441, .24, 1);
  root.add(sleigh, santa.root);
  [[8.0, 1.05, 0, 1], [8.0, -1.05, 0, .86], [12.0, 1.05, 0, .92], [12.0, -1.05, 1, 1.06]].forEach(([x, z, rud, tone], i) => { const d = makeDeer(land, layers, !!rud, tone); d.root.position.set(x, 0, z); d.phase = i * 1.3; root.add(d.root); deer.push(d); });
  const reins = new THREE.Group();
  for (const s of [-1, 1]) {
    for (const o of [-.4, .4]) put(reins, tube([[4.5, 1.25, s * .75], [6.4, 1.6, s * 1.05 + o * 1.1], [8.0, 1.95, s * 1.05 + o * 1.28], [8.86, 2.08, s * 1.05 + o * 1.05], [10.4, 1.72, s * 1.05 + o * 1.15], [12.0, 1.95, s * 1.05 + o * 1.28], [12.88, 2.08, s * 1.05 + o * 1.05]], .022, 90, 6), leather); // 끌줄
    put(reins, tube([[2.05, 2.35, s * .45], [4.1, 2.75, s * .7], [6.5, 2.62, s * .95], [8.3, 2.58, s * 1.05], [8.95, 2.62, s * 1.05], [10.5, 2.5, s * 1.05], [12.3, 2.58, s * 1.05], [12.95, 2.62, s * 1.05]], .018, 90, 6), leather); // 고삐
  }
  put(reins, new THREE.CylinderGeometry(.055, .055, 8.4, 10), std(0x5b3820, .6), [8.4, 1.42, 0], [0, 0, Math.PI / 2 + .03]); for (const x of [6.6, 10.6]) { put(reins, new THREE.CylinderGeometry(.045, .045, 2.1, 10), std(0x5b3820, .6), [x, 1.45, 0], [Math.PI / 2, 0, 0]); for (const z of [-1.05, 0, 1.05]) put(reins, ball(.075, 12, 8), brass, [x, 1.45, z]); }
  bake(reins); root.add(reins);
  // 발밑에 고이는 부드러운 그늘
  const shade = new THREE.MeshBasicMaterial({ map: softGlow, color: 0x0a1a40, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), under = new THREE.Group(), flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const pool = (parent, x, z, w, d) => { const m = put(parent, flat, shade, [x, .05, z], [0, 0, 0], [w, 1, d]); m.renderOrder = 3; };
  for (let i = 0; i < 3; i++) { pool(under, -2.6 + i * 2.6, 0, 7, 5.4); for (const z of [-1.32, 1.32]) pool(under, -2.6 + i * 2.4, z, 5, .9); }
  for (const d of deer) { const { x, z } = d.root.position; pool(under, x - .1, z, 4.4, 2.2); for (const [a, b] of [[.72, .22], [.72, -.22], [-.86, .2], [-.86, -.2]]) pool(under, x + a, z + b, .9, .7); }
  const foot = new THREE.Group(); pool(foot, 0, .1, 3.4, 2.6); for (const s of [-1, 1]) pool(foot, s * .43, .15, 1, 1.5); santa.root.add(foot); root.add(under);
  return { root, sleigh, reins, santa, deer, shade, pools: [under, foot] };
}
