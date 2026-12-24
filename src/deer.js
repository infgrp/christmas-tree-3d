// 순록: 근육과 뼈대를 한 덩어리로 빚고 털을 심는다 (+x가 앞)
import * as THREE from 'three';
import { std, put, bake, halo } from './util.js';
import { Clay, mat, furry, flesh, rigged } from './sculpt.js';

const ball = (r, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h);
const BONES = [
  ['몸', -1, [0, 2.0, 0]], ['목', 0, [.78, 2.25, 0]], ['머리', 1, [1.34, 3.0, 0]],
  ['앞오', 0, [.6, 1.95, .22]], ['앞오무릎', 3, [.66, 1.1, .22]], ['앞왼', 0, [.6, 1.95, -.22]], ['앞왼무릎', 5, [.66, 1.1, -.22]],
  ['뒤오', 0, [-.82, 2.0, .2]], ['뒤오무릎', 7, [-1.02, 1.03, .2]], ['뒤왼', 0, [-.82, 2.0, -.2]], ['뒤왼무릎', 9, [-1.02, 1.03, -.2]],
];
let shared;
function sculptDeer(land, layers) {
  const w = new Clay(), coat = mat(0x6d4a30, .85, .045), back = mat(0x4c3220, .85, .045), belly = mat(0xa58a6c, .88, .06), mane = mat(0xd9cbb4, .9, .115), leg = mat(0x3f2a1c, .8, .02), sock = mat(0x8d745a, .85, .025), face = mat(0x5a3d29, .82, .022), muzzle = mat(0xb9a58c, .85, .02), nose = mat(0x1c1512, .4), hoof = mat(0x17110e, .35), horn = mat(0x8a6a48, .62), hornTip = mat(0xd8c4a0, .5), rump = mat(0xe4d9c6, .9, .07);
  // 몸통: 갈비, 배, 엉덩이, 가슴, 등성마루
  w.limb([.42, 2.04, 0], [-.3, 2.0, 0], .47, .44, coat, { k: .2 }).limb([-.3, 2.02, 0], [-.8, 2.1, 0], .42, .39, coat, { k: .2 }).blob([-.92, 2.14, 0], [.4, .4, .37], coat, { k: .16 });
  w.limb([.3, 1.78, 0], [-.45, 1.8, 0], .3, .26, belly, { k: .16 }).limb([.76, 2.05, 0], [.86, 1.84, 0], .38, .24, coat, { k: .2 }).limb([.55, 2.42, 0], [-.55, 2.38, 0], .13, .15, back, { k: .22 });
  w.blob([-1.22, 2.12, 0], [.13, .24, .2], rump, { k: .1 }).limb([-1.27, 2.36, 0], [-1.43, 2.1, 0], .08, .055, rump, { k: .06 });
  // 목과 갈기
  w.limb([.8, 2.24, 0], [1.33, 2.96, 0], .33, .19, coat, { k: .16, bone: 1 }).limb([.98, 2.06, 0], [1.36, 2.68, 0], .25, .13, mane, { k: .14, bone: 1 }).limb([.92, 2.0, 0], [1.0, 1.72, 0], .2, .1, mane, { k: .12, bone: 1 });
  // 머리: 두개골, 주둥이, 턱, 광대, 눈두덩
  const H = { bone: 2 };
  w.blob([1.44, 3.09, 0], [.235, .2, .175], face, { k: .1, ...H }).limb([1.52, 3.07, 0], [1.95, 2.84, 0], .165, .1, face, { k: .1, ...H }).limb([1.5, 2.96, 0], [1.9, 2.765, 0], .12, .065, muzzle, { k: .06, ...H });
  w.blob([1.97, 2.83, 0], [.1, .095, .105], muzzle, { k: .05, ...H }).blob([2.045, 2.85, 0], [.05, .06, .075], nose, { k: .03, ...H });
  for (const s of [1, -1]) {
    w.blob([1.56, 3.03, s * .11], [.12, .075, .05], face, { k: .06, ...H }).blob([1.6, 3.155, s * .115], [.085, .035, .05], face, { k: .04, ...H }).blob([1.615, 3.1, s * .158], [.05, .042, .03], nose, { k: .02, cut: true, ...H });
    w.blob([2.055, 2.865, s * .05], [.022, .02, .016], nose, { k: .012, cut: true, ...H });
    w.limb([1.33, 3.2, s * .13], [1.25, 3.27, s * .27], .045, .072, face, { k: .04, ...H }).limb([1.25, 3.27, s * .27], [1.17, 3.31, s * .42], .072, .018, face, { k: .04, ...H }).limb([1.29, 3.255, s * .24], [1.21, 3.31, s * .37], .035, .012, face, { k: .03, cut: true, ...H });
    // 뿔: 뒤로 갔다가 앞으로 휘는 큰 줄기와 가지
    const z = v => s * v, A = { k: .045, ...H, fold: .012, grain: 2 };
    w.path([[1.38, 3.22, z(.08)], [1.29, 3.5, z(.18)], [1.1, 3.86, z(.38)], [1.0, 4.24, z(.56)], [1.08, 4.6, z(.62)], [1.32, 4.88, z(.56)]], [.062, .052, .05, .046, .04, .018], horn, A);
    w.path([[1.34, 3.36, z(.13)], [1.62, 3.5, z(.13)], [1.85, 3.72, z(.09)]], [.044, .036, .014], horn, A).path([[1.7, 3.57, z(.12)], [1.9, 3.56, z(.16)]], [.03, .012], hornTip, A);
    w.path([[1.18, 3.72, z(.3)], [1.46, 3.86, z(.42)], [1.6, 4.1, z(.44)]], [.04, .034, .013], horn, A).path([[1.48, 3.88, z(.42)], [1.7, 3.95, z(.46)]], [.028, .011], hornTip, A);
    w.path([[1.0, 4.2, z(.55)], [.8, 4.42, z(.63)]], [.036, .012], horn, A).path([[1.04, 4.46, z(.61)], [.92, 4.78, z(.7)]], [.034, .012], horn, A).path([[1.14, 4.68, z(.61)], [1.16, 4.98, z(.66)]], [.032, .011], horn, A).path([[1.2, 4.74, z(.59)], [1.48, 4.78, z(.62)]], [.03, .011], hornTip, A);
    // 앞다리: 어깨, 위팔, 앞무릎, 정강이, 발목, 발굽
    const f = s > 0 ? 3 : 5, F = { k: .1, bone: f }, G = { k: .05, bone: f + 1 }, a = .22 * s;
    w.limb([.62, 2.12, s * .2], [.52, 1.78, s * .25], .26, .2, coat, { k: .16 }).limb([.54, 1.72, a], [.66, 1.14, a], .165, .088, leg, F).blob([.675, 1.1, a], [.092, .11, .085], leg, { k: .05, bone: f + 1 });
    w.limb([.665, 1.05, a], [.65, .44, a], .068, .054, leg, G).blob([.64, .4, a], [.075, .08, .07], sock, G).limb([.65, .38, a], [.72, .2, a], .058, .07, sock, G);
    for (const t of [-1, 1]) w.limb([.735, .17, a + t * .036], [.79, .06, a + t * .042], .058, .062, hoof, { k: .012, bone: f + 1 });
    // 뒷다리: 허벅지, 무릎, 비절
    const b = s > 0 ? 7 : 9, T = { k: .14, bone: b }, L = { k: .05, bone: b + 1 }, h = .2 * s;
    w.limb([-.86, 2.12, s * .18], [-.68, 1.62, s * .22], .31, .19, coat, T).limb([-.68, 1.6, h], [-.98, 1.1, h], .165, .082, leg, T).blob([-1.04, 1.05, h], [.09, .1, .066], leg, { k: .05, bone: b + 1 });
    w.limb([-1.03, 1.02, h], [-.95, .44, h], .07, .056, leg, L).blob([-.95, .4, h], [.077, .08, .07], sock, L).limb([-.94, .38, h], [-.87, .2, h], .058, .07, sock, L);
    for (const t of [-1, 1]) w.limb([-.855, .17, h + t * .036], [-.8, .06, h + t * .042], .058, .062, hoof, { k: .012, bone: b + 1 });
  }
  const lo = [-1.6, -.08, -.86], hi = [2.22, 5.12, .86]; return [furry(w.bake(land, lo, hi, .038), layers), furry(w.bake(land, lo, hi, .054), 4)];
}

function blanketMap() { // 붉은 안장 담요: 눈꽃과 금빛 가장자리
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#8e0c18'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#e0b050'; g.lineWidth = 9; g.strokeRect(16, 16, 480, 224); g.lineWidth = 3; g.strokeRect(32, 32, 448, 192);
  g.strokeStyle = '#f3dfae'; g.lineCap = 'round';
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const x = 76 + i * 72, y = 88 + j * 80; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 24, y + Math.sin(a) * 24); for (const s of [-.5, .5]) { g.moveTo(x + Math.cos(a) * 13, y + Math.sin(a) * 13); g.lineTo(x + Math.cos(a + s) * 22, y + Math.sin(a + s) * 22); } g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 12; return t;
}

export function makeDeer(land, layers, rudolph, tone) {
  shared ??= { geo: sculptDeer(land, layers), skin: flesh({ comb: [-1, -.55, 0], density: 104, strand: [.30, .62, 1] }), map: blanketMap(), leather: std(0x5a1016, .48, .05), brass: std(0xd9a441, .24, 1, { envMapIntensity: 1.6 }), eye: new THREE.MeshPhysicalMaterial({ color: 0x120a06, roughness: .06, clearcoat: 1 }) };
  const skin = shared.skin.clone(); skin.onBeforeCompile = shared.skin.onBeforeCompile; skin.color.setScalar(tone);
  const { frame, bones, hang } = rigged(shared.geo, skin, BONES), root = new THREE.Group(); root.add(frame);
  const body = hang(0), neck = hang(1), head = hang(2), { leather, brass, eye } = shared;
  // 담요: 등을 덮는 반원통. 끝단에 금빛 술
  const bl = new THREE.CylinderGeometry(.535, .56, .92, 40, 8, true, -Math.PI * .58, Math.PI * 1.16), p = bl.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.abs(Math.atan2(x, z)); const f = 1 + .02 * Math.sin(y * 21) * a; p.setXYZ(i, y, z * f, x * .93 * f); }
  bl.computeVertexNormals(); put(body, bl, std(0xffffff, .9, 0, { map: shared.map, side: THREE.DoubleSide }), [-.12, 2.05, 0]);
  for (const s of [-1, 1]) for (let i = 0; i < 24; i++) put(body, new THREE.CylinderGeometry(.007, .016, .1, 5), brass, [-.56 + i * .038, 1.87, s * .5], [s * .1, 0, 0]);
  // 가죽 멍에와 뱃대끈, 놋쇠 방울
  put(neck, new THREE.TorusGeometry(.4, .06, 12, 44), leather, [.93, 2.2, 0], [0, Math.PI / 2, .62], [.92, 1.12, 1]); put(neck, new THREE.TorusGeometry(.43, .018, 8, 44), brass, [.95, 2.21, 0], [0, Math.PI / 2, .62], [.92, 1.12, 1]);
  put(body, new THREE.TorusGeometry(.545, .026, 8, 48), leather, [.43, 2.0, 0], [0, Math.PI / 2, 0], [.9, 1.03, 1.6]);
  for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * .36, y = Math.sin(a) * .47, z = Math.cos(a) * .4; put(neck, ball(.052, 14, 10), brass, [1.0 - y * .58, 2.16 + y * .9, z]); put(neck, new THREE.BoxGeometry(.02, .05, .07), std(0x2a1a08, .6), [1.035 - y * .58, 2.13 + y * .9, z]); }
  // 굴레와 눈
  put(head, new THREE.TorusGeometry(.135, .014, 6, 28), leather, [1.74, 2.93, 0], [0, Math.PI / 2, .5], [.92, 1.0, 1]); put(head, new THREE.TorusGeometry(.215, .014, 6, 32), leather, [1.4, 3.05, 0], [0, Math.PI / 2, .25], [.84, 1.0, 1]);
  for (const s of [-1, 1]) { put(head, ball(.043), eye, [1.605, 3.1, s * .138]); put(head, new THREE.CylinderGeometry(.011, .011, .4, 6), leather, [1.57, 2.98, s * .16], [0, s * .12, 1.2]); }
  if (rudolph) put(head, ball(.075), std(0xff2010, .25, 0, { emissive: 0xff1505, emissiveIntensity: 3 }), [2.07, 2.86, 0]);
  [body, neck, head].forEach(bake); if (rudolph) { const h = halo(0xff2a14, 1.8, .6); h.position.set(2.15, 2.86, 0); head.add(h); }
  return { root, legs: [3, 5, 7, 9].map(i => ({ hip: bones[i], knee: bones[i + 1] })), neck: bones[1], head: bones[2] };
}
