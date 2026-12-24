// 입력한 글을 입체 글자로 세워 트리 둘레를 돌게 한다.
// 글자를 캔버스에 그리고 → Rust가 윤곽을 따고 → Three.js가 두께를 준다. 글꼴 파일이 없어도 어떤 문자든 된다.
import * as THREE from 'three';
import gsap from 'gsap';
import { TAU } from './util.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { starGeo, TREE, radius } from './tree.js';

const EM = 256, PAD = 40, LOCAL = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR",sans-serif';
const WEB = `500 ${EM}px "Noto Sans KR",${LOCAL}`, HOME = `500 ${EM}px ${LOCAL}`; // 웹 글꼴이 막히면 컴퓨터에 있는 글꼴
export const MAX_TEXT = 60;
const SIZE = 2 / 3; // 글자 크기 배율
const split = s => typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter('ko').segment(s)].map(x => x.segment) : [...s];

export function makeLetters(land, scene) {
  const size = land.glyph_size(), cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g2 = cv.getContext('2d', { willReadFrequently: true }), cache = new Map();
  // 유리: 뒤에 있는 풍경(4K 원판)을 법선만큼 휘어 비추고, 빛깔마다 조금씩 다르게 꺾는다. 둘레에는 하늘과 등불이 맺힌다
  const lens = { tBack: { value: null }, uClear: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } };
  const glass = new THREE.MeshStandardMaterial({ color: 0x1c2a34, roughness: .06, metalness: 0, envMapIntensity: 1.9, transparent: true });
  glass.onBeforeCompile = s => {
    Object.assign(s.uniforms, lens);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tBack; uniform float uClear; uniform vec2 uRes; varying vec3 vCut;')
      .replace('#include <emissivemap_fragment>', `
        float cut=smoothstep(.02,.75,1.-abs(normalize(vCut).z)), rimLight=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.4);
        totalEmissiveRadiance+=vec3(.62,.86,1.)*(rimLight*.55+cut*.16+max(0.,normalize(vCut).y)*cut*.95)+vec3(.30,.40,.50)*(1.-uClear);`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if(uClear>.5){
          vec2 uv=gl_FragCoord.xy/uRes, bend=-normal.xy*vec2(uRes.y/uRes.x,1.)*(.016+.045*cut), px=7./uRes*(1.-cut*.6); vec3 back=vec3(0.);
          for(int i=0;i<6;i++){ float a=float(i)*2.4; vec2 o=uv+vec2(cos(a),sin(a))*px*sqrt((float(i)+.5)/6.);
            back+=vec3(texture2D(tBack,o+bend).r,texture2D(tBack,o+bend*1.14).g,texture2D(tBack,o+bend*1.28).b); }
          back/=6.; back=mix(back*vec3(.86,.97,1.04),vec3(.84,.95,1.),.50-.36*cut);
          gl_FragColor=vec4(1.-(1.-min(back,1.))*(1.-min(gl_FragColor.rgb,1.)),1.);
        } else gl_FragColor.a=.72;`);
  };
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc94d, roughness: .22, metalness: .8, emissive: 0xffa01f, emissiveIntensity: 1.1, flatShading: true });
  const star = starGeo(.42, .43, .3), root = new THREE.Group(); scene.add(root);

  let font = WEB;

  /** 글자 하나 → { geo, w }. 높이 1em이 길이 1이 된다 */
  function glyph(ch) {
    if (cache.has(ch)) return cache.get(ch);
    g2.font = font; g2.textBaseline = 'alphabetic';
    const m = g2.measureText(ch), adv = m.width / EM, wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, fit = Math.min(1, (size - PAD * 2) / Math.max(1, wide));
    g2.clearRect(0, 0, size, size); g2.save(); g2.fillStyle = '#fff'; g2.translate(PAD + m.actualBoundingBoxLeft * fit, PAD + EM * .9); g2.scale(fit, fit); g2.fillText(ch, 0, 0); g2.restore();
    const px = g2.getImageData(0, 0, size, size).data, mask = new Uint8Array(land.memory.buffer, land.mask_ptr(), size * size);
    for (let i = 0; i < mask.length; i++) mask[i] = px[i * 4 + 3];
    const n = land.trace_glyph(size, size, 1, .12), len = new Uint32Array(land.memory.buffer, land.loops_ptr(), n).slice(), all = new Float32Array(land.memory.buffer, land.outline_ptr(), len.reduce((a, b) => a + b, 0) * 2).slice();
    const x0 = PAD + m.actualBoundingBoxLeft * fit + m.width * fit / 2, y0 = PAD + EM * .9 - EM * .36, outer = [], holes = [];
    for (let i = 0, o = 0; i < n; o += len[i++]) {
      const p = []; for (let k = 0; k < len[i]; k++) p.push(new THREE.Vector2((all[(o + k) * 2] - x0) / EM / fit, (y0 - all[(o + k) * 2 + 1]) / EM / fit));
      const area = THREE.ShapeUtils.area(p); area > 0 ? outer.push({ p, area, s: new THREE.Shape(p) }) : holes.push(p);
    }
    outer.sort((a, b) => a.area - b.area);
    for (const h of holes) outer.find(o => inside(h[0], o.p))?.s.holes.push(new THREE.Path(h)); // 구멍은 자신을 감싸는 가장 작은 획에
    // 앞면은 원래 윤곽 그대로 메운다(안쪽으로 밀면 윤곽이 엇갈려 빈 곳까지 메워진다). 모서리는 바깥으로만 둥글린다
    const geo = outer.length ? round(new THREE.ExtrudeGeometry(outer.map(o => o.s), { depth: .11, bevelEnabled: true, bevelThickness: .045, bevelSize: .026, bevelOffset: 0, bevelSegments: 5, curveSegments: 1 }).translate(0, 0, -.055)) : null;
    const r = { geo, w: Math.max(.3, adv) }; cache.set(ch, r); return r;
  }

  let items = [], ticket = 0; const gone = new Set();
  async function set(text) {
    const mine = ++ticket, clean = text.replace(/\s+/g, ' ').trim(), chars = split(clean).slice(0, MAX_TEXT);
    let faces = []; try { faces = await Promise.race([document.fonts.load(WEB, clean || '가'), new Promise(r => setTimeout(r, 2500, []))]); } catch { /* 아래에서 처리 */ }
    if (mine !== ticket) return null;
    const use = faces.length ? WEB : HOME; if (use !== font) { font = use; cache.clear(); }

    for (const it of items) { gsap.killTweensOf(it.pop); gone.add(it); gsap.to(it.pop, { k: 0, duration: .45, ease: 'back.in(2)', onComplete: () => { it.node.removeFromParent(); gone.delete(it); } }); }
    items = []; if (!chars.length) return { chars: 0 };

    const word = chars.map(c => c === ' ' ? { w: .42 } : glyph(c)), W = word.reduce((a, g) => a + g.w, 0), gap = 1.5;
    // 한 바퀴에 들어가면 고리로 되풀이하고, 길면 위에서 아래로 나선을 그린다
    const R = 23.5, turn = TAU * R, one = turn / (W + gap), more = one / Math.ceil(one / 6.8), fit = more > 5.4 ? more : Math.min(6.8, one), S = Math.max(4.7, fit) * SIZE, spiral = one < S;
    const copies = spiral ? 1 : Math.max(1, Math.floor(turn / ((W + gap) * S) + 1e-6)), rest = spiral ? gap : turn / copies / S - W; // 남는 자리는 별이 차지한다
    const pitch = S * 1.5, top = spiral ? 31 + W * S / (TAU * 20) * pitch / 2 : 33;
    let a = 0;
    const place = (geo, mat, w, spin = false) => {
      const y = spiral ? top - a / TAU * pitch : top, r = spiral ? Math.max(17, radius(Math.max(0, Math.min(1, (y - S / 2 - TREE.base) / TREE.h))) + 5.5) : R, da = w * S / r;
      if (geo) {
        const node = new THREE.Group(), mesh = new THREE.Mesh(geo, mat), it = { node, mesh, a: a + da / 2, r, y, s: S, pop: { k: 0 }, spin }; mesh.layers.set(1); node.add(mesh); root.add(node);
        gsap.to(it.pop, { k: 1, duration: .9, delay: .25 + items.length * .035, ease: 'back.out(2.2)' }); items.push(it);
      }
      a += da;
    };
    for (let c = 0; c < copies; c++) { word.forEach(g => place(g.geo, glass, g.w)); place(star, gold, rest, true); }
    return { chars: chars.length, copies, spiral, size: +S.toFixed(2), turns: +(a / TAU).toFixed(2), triangles: items.reduce((n, it) => n + it.mesh.geometry.attributes.position.count / 3, 0) };
  }

  let phase = -.75;
  function pose(it, t) {
    const a = it.a + phase, n = it.node, w = Math.sin(t * 1.5 + it.a * 3);
    n.position.set(Math.sin(a) * it.r, it.y + w * .5 + Math.sin(a + .6) * 2, Math.cos(a) * it.r);
    n.rotation.set(0, a, w * .05); n.scale.setScalar(Math.max(1e-4, it.s * it.pop.k)); if (it.spin) it.mesh.rotation.y = t * 1.6;
  }
  return {
    set, lens,
    update(t, dt) {
      phase -= dt * .16; // 앞에서 보면 오른쪽에서 왼쪽으로 흘러 첫 글자부터 읽힌다
      for (const it of items) pose(it, t);
      for (const it of gone) pose(it, t);
    },
    finish() { for (const it of items) { gsap.killTweensOf(it.pop); it.pop.k = 1; } }, // 점검용: 등장 효과를 끝낸다
    get phase() { return phase; }, set phase(v) { phase = v; },
  };
}
/** 모서리의 법선을 이어 붙여 각진 면이 보이지 않게 한다. 앞뒤 판은 평평하게 둔다 */
function round(geo) {
  const g = toCreasedNormals(geo, 1.0), lid = g.groups.filter(q => q.materialIndex === 0), n = g.attributes.normal, p = g.attributes.position;
  for (const { start, count } of lid) for (let i = start; i < start + count; i++) n.setXYZ(i, 0, 0, Math.sign(p.getZ(i)));
  return g;
}
function inside(p, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; }
