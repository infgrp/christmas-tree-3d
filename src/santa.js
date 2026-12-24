// 산타클로스: 벨벳 옷, 가죽 장화, 북슬북슬한 털단, 결이 살아 있는 수염 (+z가 앞)
import * as THREE from 'three';
import { std, put, bake } from './util.js';
import { Clay, mat, furry, flesh, rigged, twin } from './sculpt.js';

const ball = (r, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h);
const BONES = [
  ['몸', -1, [0, 2.1, 0]], ['머리', 0, [0, 3.72, 0]],
  ['오른팔', 0, [.66, 3.3, -.03]], ['오른팔꿈치', 2, [1.02, 2.6, .0]], ['왼팔', 0, [-.66, 3.3, -.03]], ['왼팔꿈치', 4, [-1.02, 2.6, .0]],
  ['오른다리', 0, [.36, 1.95, 0]], ['오른무릎', 6, [.38, 1.12, .02]], ['왼다리', 0, [-.36, 1.95, 0]], ['왼무릎', 8, [-.38, 1.12, .02]],
];
const SPREAD = .62;
const RED = mat(0x9c0a16, .82, 0, 1), WHITE = mat(0xf1eee8, .95, .085), LEATHER = mat(0x17110f, .34), GLOVE = mat(0x2a1a13, .45);

function sculptBody(land, layers) {
  const w = new Clay(), S = { fold: .02 };
  // 배와 가슴, 어깨, 자락
  w.blob([0, 2.46, .13], [.84, .7, .76], RED, { k: .2, fold: .012 }).blob([0, 3.03, .02], [.7, .56, .53], RED, { k: .24, ...S }).limb([-.52, 3.33, -.04], [.52, 3.33, -.04], .27, .27, RED, { k: .18, ...S }).blob([0, 1.98, .06], [.84, .56, .76], RED, { k: .18, fold: .03 });
  for (const s of [1, -1]) {
    const a = s > 0 ? 2 : 4, l = s > 0 ? 6 : 8, x = v => v * s;
    // 다리와 장화
    w.limb([x(.36), 1.9, .02], [x(.38), 1.12, .04], .36, .27, RED, { k: .12, bone: l, fold: .035 }).limb([x(.38), 1.14, .04], [x(.4), .84, .01], .27, .25, RED, { k: .12, bone: l + 1, fold: .04 });
    w.limb([x(.4), .82, 0], [x(.41), .3, -.03], .245, .185, LEATHER, { k: .04, bone: l + 1, fold: .012 }).limb([x(.41), .2, -.06], [x(.45), .17, .4], .19, .165, LEATHER, { k: .12, bone: l + 1 }).blob([x(.45), .17, .47], [.165, .15, .17], LEATHER, { k: .06, bone: l + 1 });
    w.box([x(.43), .045, .19], [.18, .05, .46], .045, mat(0x0c0908, .6), { k: .015, bone: l + 1, rot: [0, s * .08, 0] }).box([x(.41), .1, -.14], [.15, .1, .13], .04, mat(0x0c0908, .55), { k: .015, bone: l + 1 });
    w.ring([x(.4), .86, .01], .235, .235, .075, WHITE, { k: .03, bone: l + 1 });
    // 팔, 소매 털단, 장갑. 겨드랑이가 몸에 붙지 않게 팔을 벌린 채 빚는다
    const c = Math.cos(SPREAD), q = Math.sin(SPREAD), at = (X, y, z) => { const dx = X - .66, dy = y - 3.3; return [s * (.66 + dx * c - dy * q), 3.3 + dx * q + dy * c, z]; }, tilt = [0, 0, s * SPREAD];
    w.limb(at(.62, 3.28, -.03), at(1.02, 2.6, 0), .275, .225, RED, { k: .12, bone: a, fold: .035 }).limb(at(1.02, 2.6, 0), at(1.24, 2.06, .06), .225, .19, RED, { k: .1, bone: a + 1, fold: .035 });
    w.limb(at(1.225, 2.09, .055), at(1.265, 1.99, .07), .205, .205, WHITE, { k: .03, bone: a + 1 });
    const G = { k: .035, bone: a + 1 };
    w.limb(at(1.27, 1.95, .07), at(1.31, 1.82, .085), .105, .12, GLOVE, G).blob(at(1.325, 1.74, .09), [.075, .135, .13], GLOVE, { ...G, rot: tilt });
    for (let f = 0; f < 4; f++) { const z = .195 - f * .07, L = [.14, .17, .16, .12][f]; w.path([at(1.33, 1.66, z), at(1.345, 1.6 - L * .4, z * 1.12), at(1.325, 1.6 - L, z * 1.18)], [.036, .034, .029], GLOVE, { k: .012, bone: a + 1 }); }
    w.path([at(1.31, 1.8, .18), at(1.3, 1.72, .285), at(1.295, 1.64, .32)], [.045, .042, .034], GLOVE, { k: .03, bone: a + 1 });
  }
  // 앞섶과 자락, 깃의 흰 털
  w.path([[0, 3.42, .41], [0, 3.1, .55], [0, 2.8, .80], [0, 2.46, .90], [0, 2.1, .875], [0, 1.7, .80]], [.1, .1, .1, .1, .1, .1], WHITE, { k: .02 }).ring([0, 1.6, .07], .79, .72, .125, WHITE, { k: .03 }).ring([0, 3.52, .0], .36, .35, .125, WHITE, { k: .04, rot: [.16, 0, 0] });
  w.band([0, 2.2, .11], .885, .81, .125, .05, LEATHER, { k: .012, rot: [.05, 0, 0] });
  const lo = [-2.45, -.06, -.95], hi = [2.45, 3.86, 1.16]; return [furry(w.bake(land, lo, hi, .036), layers), furry(w.bake(land, lo, hi, .05), 4)];
}

function sculptHead(land, layers) {
  const w = new Clay(), skin = mat(0xd99a78, .5), rosy = mat(0xd0685a, .48), noseC = mat(0xd2705f, .42), lip = mat(0xa8443f, .4), hair = mat(0xf2efe9, .9, .06), beard = mat(0xf4f1ec, .92, .10), brow = mat(0xf0ece6, .92, .055), hat = mat(0x9c0a16, .82, 0, 1);
  w.blob([0, 4.18, 0], [.335, .4, .36], skin, { k: .1 }).blob([0, 3.96, .09], [.27, .24, .27], skin, { k: .12 }).limb([0, 3.8, -.05], [0, 3.6, -.05], .22, .24, skin, { k: .1 });
  w.limb([-.15, 4.285, .30], [.15, 4.285, .30], .058, .058, skin, { k: .09 });                      // 눈썹뼈
  w.limb([0, 4.24, .345], [0, 4.09, .435], .042, .062, noseC, { k: .05 }).blob([0, 4.075, .445], [.072, .062, .062], noseC, { k: .03 });
  for (const s of [1, -1]) {
    const x = v => v * s;
    w.blob([x(.05), 4.058, .405], [.04, .035, .045], noseC, { k: .03 }).blob([x(.195), 4.075, .285], [.12, .1, .09], rosy, { k: .09 }).blob([x(.335), 4.13, -.02], [.045, .095, .07], rosy, { k: .03, rot: [0, x(.3), 0] });
    w.blob([x(.13), 4.195, .40], [.086, .062, .085], skin, { k: .04, cut: true });                    // 눈구멍
    w.path([[x(.205), 4.185, .31], [x(.135), 4.252, .352], [x(.06), 4.196, .355]], [.015, .018, .013], skin, { k: .025 }); // 윗눈꺼풀
    w.path([[x(.2), 4.172, .315], [x(.13), 4.135, .352], [x(.065), 4.172, .355]], [.012, .018, .011], skin, { k: .025 });
    w.path([[x(.06), 4.318, .368], [x(.14), 4.352, .35], [x(.24), 4.298, .275]], [.02, .026, .014], brow, { k: .02 });
    w.path([[x(.02), 4.005, .435], [x(.13), 3.965, .43], [x(.25), 3.90, .345], [x(.34), 3.90, .25]], [.045, .066, .052, .016], beard, { k: .035, fold: .012, grain: 1 });      // 콧수염
    w.path([[x(.325), 4.3, .06], [x(.33), 4.08, .1], [x(.27), 3.86, .19]], [.055, .095, .15], beard, { k: .07, fold: .014, grain: 1 });
  }
  w.blob([0, 3.925, .385], [.075, .024, .035], lip, { k: .015 });
  // 턱수염: 가닥이 갈라지며 가슴까지
  w.blob([0, 3.72, .24], [.33, .27, .2], beard, { k: .08, fold: .024, grain: 1 }).limb([0, 3.66, .3], [0, 3.3, .47], .25, .15, beard, { k: .1, fold: .03, grain: 1 }).limb([0, 3.3, .47], [.03, 3.02, .55], .14, .035, beard, { k: .08, fold: .026, grain: 1 });
  for (const s of [1, -1]) w.limb([s * .16, 3.6, .33], [s * .15, 3.2, .5], .13, .035, beard, { k: .06, fold: .024, grain: 1 });
  w.blob([0, 4.02, -.17], [.35, .36, .25], hair, { k: .06, fold: .02, grain: 1 });
  // 모자: 접혀 옆으로 늘어진 벨벳
  w.path([[0, 4.46, -.02], [.05, 4.72, -.06], [.2, 4.93, -.12], [.43, 4.93, -.17], [.6, 4.72, -.18]], [.375, .275, .18, .115, .06], hat, { k: .09, fold: .035 });
  w.ring([0, 4.475, -.01], .335, .36, .088, mat(0xf4f1ec, .95, .085), { k: .02, rot: [-.12, 0, 0] }).blob([.65, 4.58, -.18], [.115, .115, .115], mat(0xf6f3ee, .95, .10), { k: .02 });
  const lo = [-.56, 2.9, -.56], hi = [.9, 5.2, .76]; return [furry(w.bake(land, lo, hi, .024), layers), furry(w.bake(land, lo, hi, .034), 4)];
}

function eyeMap() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#efe6df'; g.fillRect(0, 0, 256, 128);
  const r = g.createRadialGradient(0, 0, 4, 0, 0, 21); r.addColorStop(0, '#071018'); r.addColorStop(.36, '#0a1a28'); r.addColorStop(.42, '#5a9ac4'); r.addColorStop(.8, '#2f6690'); r.addColorStop(1, '#16324a');
  g.translate(64, 64); g.scale(.86, 1.12); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 21, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeSanta(land, layers) {
  const skin = flesh({ comb: [0, -1, .1], density: 64, strand: [1, .26, 1] }), { frame, bones, hang } = rigged(sculptBody(land, layers), skin, BONES, { 2: SPREAD, 4: -SPREAD }), root = new THREE.Group(); root.add(frame);
  const body = hang(0), head = hang(1), gold = std(0xe2b04a, .2, 1, { envMapIntensity: 1.7 });
  const [fine, rough] = sculptHead(land, layers + 2), face = new THREE.Mesh(fine, flesh({ comb: [0, -1, .15], density: 96, strand: [1, .22, 1], lie: 1.15 })), face2 = new THREE.Mesh(rough, face.material); face.castShadow = face.receiveShadow = true; twin(face, face2);
  const eye = new THREE.MeshPhysicalMaterial({ map: eyeMap(), roughness: .12, clearcoat: 1, clearcoatRoughness: .04 });
  for (const s of [-1, 1]) put(head, ball(.064), eye, [s * .128, 4.192, .314], [0, s * .03, 0]);
  for (const s of [-1, 1]) put(head, ball(.0085, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), [s * .128 - .016, 4.215, .374]);
  // 금 안경
  for (const s of [-1, 1]) { put(head, new THREE.TorusGeometry(.088, .0075, 8, 36), gold, [s * .125, 4.135, .435], [-.12, s * .16, 0], [1, .78, 1]); put(head, new THREE.CylinderGeometry(.006, .006, .42, 6), gold, [s * .275, 4.15, .23], [Math.PI / 2, 0, s * .30]); }
  put(head, new THREE.TorusGeometry(.036, .0075, 6, 14, Math.PI), gold, [0, 4.145, .452], [-.1, 0, 0]);
  // 허리띠 버클
  const bar = (x, y, a, b) => put(body, new THREE.CapsuleGeometry(.03, a > b ? a : b, 6, 12), gold, [x, 2.165 + y, .985], [-.05, 0, a > b ? Math.PI / 2 : 0]);
  bar(0, .15, .36, 0); bar(0, -.15, .36, 0); bar(-.18, 0, 0, .3); bar(.18, 0, 0, .3); put(body, new THREE.CapsuleGeometry(.016, .2, 4, 8), gold, [.05, 2.165, 1.0], [0, 0, Math.PI / 2]);
  bake(body); bake(head); head.add(face, face2);
  return { root, body: bones[0], head: bones[1], armR: bones[2], elbowR: bones[3], armL: bones[4], elbowL: bones[5], legR: bones[6], kneeR: bones[7], legL: bones[8], kneeL: bones[9] };
}
