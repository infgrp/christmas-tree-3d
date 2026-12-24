// 모든 모듈을 엮는 지휘자
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import gsap from 'gsap';
import winterBytes from '../gen/winter.wasm';
import lightBytes from '../gen/lights.wasm';
import starBytes from '../gen/stars.wasm';
import musicURL from '../gen/music.mp3';
import snowVert from './glsl/snow.vert.glsl';
import snowFrag from './glsl/snow.frag.glsl';
import trailVert from './glsl/points.vert.glsl';
import trailFrag from './glsl/points.frag.glsl';
import gradeFrag from './glsl/grade.frag.glsl';
import { wasm, rng, halo, put, TAU } from './util.js';
import { makeSky, makeTerrain, makeForest, makeCabin, foliage, MOON } from './land.js';
import { makeTree, candyCane, TREE } from './tree.js';
import { makeSnowman, makeLamp, Gifts } from './figures.js';
import { makeRig } from './sleigh.js';
import { combLOD } from './sculpt.js';
import { Choreo, intro } from './choreo.ts';
import { makeLetters, MAX_TEXT } from './letters.js';
import { Plate, LAYER } from './plate.js';
import gradeFn from './glsl/grade.glsl';

const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tick = (p, msg) => new Promise(r => { $('bar').style.transform = `scaleX(${p})`; $('msg').textContent = msg; setTimeout(r, 16); });

async function start() {
  gsap.ticker.lagSmoothing(2000, 60);
  await tick(.08, '산을 깎는 중');
  const [land, lights, stars] = await Promise.all([wasm(winterBytes), wasm(lightBytes), wasm(starBytes)]);
  land.build_terrain(70000); await tick(.16, '바위에 결을 새기는 중'); land.refine(-62, 92, 66);
  const ground = (x, z) => land.height_at(x, z);

  const renderer = new THREE.WebGLRenderer({ canvas: $('three'), antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.14;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x3c5a94, .00125);
  // 내장 그래픽이면 그릴 픽셀 수부터 줄여 잡는다
  const gl = renderer.getContext(), gpu = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
  const onTV = /SMART-?TV|SmartTV|Tizen|Web0S|webOS|GoogleTV|Android TV|BRAVIA|HbbTV|AFT[A-Z]|CrKey/i.test(navigator.userAgent);
  const weak = onTV || /Intel|UHD|Iris|SwiftShader|Basic Render|llvmpipe|Mali|Adreno|PowerVR/i.test(gpu) && !/Arc/i.test(gpu);
  const budget = weak ? .9e6 : 5e6, FULL = 3840 * 2160 * 1.02; // 카메라가 움직일 때의 화소 수와 멈췄을 때(4K)의 화소 수
  const camera = new THREE.PerspectiveCamera(46, 1, .5, 3200);
  const U = { uTime: { value: 0 }, uScale: { value: 800 }, uDpr: { value: 1 }, uPool: { value: new THREE.Color(1, .6, .28) }, uSky: { value: 0 }, uRig: { value: new THREE.Vector4(19, 40, Math.cos(Math.PI + .2), Math.sin(Math.PI + .2)) } };

  // 반사에 쓸 환경: 푸른 밤과 따뜻한 등불들
  { const env = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), r = rng(4);
    env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying float y; void main(){ y=normalize(position).y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float y; void main(){ gl_FragColor=vec4(mix(vec3(.20,.30,.52),mix(vec3(.16,.28,.62),vec3(.02,.05,.2),smoothstep(0.,.8,y)),step(0.,y)),1.); }' })));
    for (let i = 0; i < 46; i++) { const a = r() * TAU, y = r() * 34 - 9, c = new THREE.Color([0xffb050, 0xffd9a0, 0xff5a4a, 0x7fb4ff][i % 4]).multiplyScalar(7 + r() * 9); put(env, new THREE.SphereGeometry(.9 + r() * 1.7, 10, 8), new THREE.MeshBasicMaterial({ color: c }), [Math.cos(a) * 36, y, Math.sin(a) * 36]); }
    scene.environment = pm.fromScene(env, .02).texture; scene.environmentIntensity = .62; pm.dispose(); }

  const hemi = new THREE.HemisphereLight(0x8fb2ee, 0x9db4dc, .72); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xc0d2ff, 1.95); key.position.set(-62, 92, 66); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -85, right: 85, top: 85, bottom: -70, near: 10, far: 260 }); key.shadow.bias = -.0006; key.shadow.normalBias = .12; scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc0ff, 1.1); rim.position.copy(MOON).multiplyScalar(200); scene.add(rim);
  const lamp = new THREE.PointLight(0xffb050, 150, 90, 1.7); lamp.position.set(-2, 15, 30); scene.add(lamp); // 트리 빛의 대부분은 재질 셰이더에서 싸게 흉내 낸다
  const spot = new THREE.SpotLight(0xffdcb0, 640, 80, .5, .9, 1.7); spot.position.set(-2, 22, 66); spot.target.position.set(13, 2, 38); scene.add(spot, spot.target);

  await tick(.3, '별을 뿌리고 숲을 심는 중');
  const sky = makeSky(stars, U); scene.add(sky, makeTerrain(land, U));
  const cabins = [[-60, -34, .95], [63, -40, -.85], [-84, 14, 1.35]].map(([x, z, ry], i) => { const c = makeCabin(i + 2); c.position.set(x, ground(x, z) - .5, z); c.rotation.y = ry; scene.add(c); return [x, z, 14]; });
  const forest = makeForest(land, cabins, renderer); scene.add(forest);

  await tick(.5, '트리를 세우고 장식을 다는 중');
  const tree = makeTree(U); scene.add(tree.root);
  new Float32Array(lights.memory.buffer, lights.inPtr(), tree.bulbs.count * 4).set(tree.bulbs.info);

  // 트리 아래 선물 더미
  const pile = new Gifts(190, 12), pr = rng(40), piles = [];
  for (let i = 0; i < 150; i++) {
    const a = i / 150 * TAU + pr() * .3, d = 16.5 + pr() * 11, k = 1.3 + pr() * pr() * 2.6, s = [k * (.8 + pr() * .5), k * (.6 + pr() * .6), k * (.8 + pr() * .5)], x = Math.cos(a) * d, z = Math.sin(a) * d, yaw = pr() * TAU, y = ground(x, z) + s[1] / 2 - .12;
    if (piles.some(q => Math.hypot(q.p[0] - x, q.p[2] - z) < (q.s[0] + s[0]) * .5)) continue;
    pile.add([x, y, z], s, yaw); piles.push({ p: [x, y, z], s, yaw });
    if (pr() < .5 && k > 1.7) { const u = s.map(v => v * (.5 + pr() * .2)), yy = y + s[1] / 2 + u[1] / 2; pile.add([x, yy, z], u, yaw + .6); piles.push({ p: [x, yy, z], s: u, yaw: yaw + .6 }); }
  }
  scene.add(pile.mesh);

  const letters = makeLetters(land, scene);

  await tick(.72, '산타와 순록을 부르는 중');
  const rig = makeRig(land, foliage({ dark: 0x0b3a1c, light: 0x57a052, snow: .3, glow: .18 }), weak); rig.root.position.set(19, ground(19, 40) + .02, 40); rig.root.rotation.y = Math.PI + .2; rig.root.scale.setScalar(1.3); scene.add(rig.root);
  const man = makeSnowman(); man.position.set(-21, ground(-21, 41) - .2, 41); man.rotation.y = .35; scene.add(man);
  for (const a of [.12, .48, .84, 2.3, 2.66, 3.02]) { const l = makeLamp(), x = Math.cos(a) * 52, z = Math.sin(a) * 52; l.position.set(x, ground(x, z) - .2, z); l.rotation.y = Math.PI / 2 - a; scene.add(l); }
  const cane = candyCane(.2); for (const [x, z, ry] of [[-31, 28, .5], [-34.5, 25, .2], [37, 24, 2.7]]) { const c = put(scene, cane.geo, cane.mat, [x, ground(x, z) - .4, z], [0, ry, 0], 2.7); c.castShadow = true; }

  // 썰매 뒤로 흩날리는 금가루
  const T = 1700, tp = new Float32Array(T * 3), tv = new Float32Array(T * 3), tb = new Float32Array(T).fill(-99), tc = new Float32Array(T * 3), ts = new Float32Array(T), tg = new THREE.BufferGeometry(); let ti = 0;
  for (let i = 0; i < T; i++) { tc.set([[1, .75, .3], [1, .9, .65], [.65, .85, 1]][i % 3], i * 3); ts[i] = .35 + Math.random() * .6; }
  const ta = { position: new THREE.BufferAttribute(tp, 3), aVel: new THREE.BufferAttribute(tv, 3), aBirth: new THREE.BufferAttribute(tb, 1) };
  for (const k in ta) tg.setAttribute(k, ta[k].setUsage(THREE.DynamicDrawUsage)); tg.setAttribute('aColor', new THREE.BufferAttribute(tc, 3)); tg.setAttribute('aSize', new THREE.BufferAttribute(ts, 1));
  const trail = new THREE.Points(tg, new THREE.ShaderMaterial({ defines: { TRAIL: 1 }, uniforms: { uTime: U.uTime, uScale: U.uScale }, vertexShader: trailVert, fragmentShader: trailFrag, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); trail.frustumCulled = false; scene.add(trail);
  const spark = (p, v) => { tp.set([p.x, p.y, p.z], ti * 3); tv.set([v.x, v.y, v.z], ti * 3); tb[ti] = U.uTime.value; ti = (ti + 1) % T; };

  // 눈: Rust 메모리를 그대로 GPU로
  const MAXS = 60000; const CALMS = weak ? 32000 : 46000, STORM = weak ? 42000 : MAXS; let flakes = CALMS, wind = 1, windTo = 1;
  const sg = new THREE.BufferGeometry(), sa = new THREE.BufferAttribute(new Float32Array(MAXS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  sg.setAttribute('aFlake', sa); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXS * 3), 3));
  const snow = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: { uScale: U.uScale }, vertexShader: snowVert, fragmentShader: snowFrag, transparent: true, depthWrite: false })); snow.frustumCulled = false; snow.renderOrder = 5; scene.add(snow);

  // 후처리
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: weak ? 2 : 4 }), comp = new EffectComposer(renderer, rt);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .30, .55, 1.0), grade = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: gradeFn + gradeFrag }));
  bloom.setSize = (w, h) => UnrealBloomPass.prototype.setSize.call(bloom, w / 2, h / 2); // 번짐은 절반 해상도로 충분
  const fxaa = new ShaderPass(FXAAShader); // 계단 현상을 지운다
  [new RenderPass(scene, camera), bloom, new OutputPass(), fxaa, grade].forEach(p => comp.addPass(p));

  const comb = p => combLOD(weak && ride ? 999 : p.distanceTo(rig.root.position));
  const plate = new Plate({ renderer, scene, sky, skyLight: hemi, key, uniforms: U, exposure: renderer.toneMappingExposure, comb: p => comb(p), passes: weak ? 13 : 25 });
  scene.traverse(o => { if (o.isLight) o.layers.enableAll(); }); camera.layers.enable(LAYER.MOVE); camera.layers.enable(LAYER.LIGHT);
  for (const o of [snow, trail]) o.layers.set(LAYER.MOVE);

  const ctl = new OrbitControls(camera, $('three')); Object.assign(ctl, { enableDamping: true, dampingFactor: .05, enablePan: false, minDistance: 22, maxDistance: 118, minAzimuthAngle: -1.62, maxAzimuthAngle: 1.62, minPolarAngle: .75, maxPolarAngle: 1.83, rotateSpeed: .55, zoomSpeed: .7, autoRotateSpeed: .22 });
  const hero = { pos: new THREE.Vector3(), look: new THREE.Vector3(0, 26, 0) };
  let quality = 1, dpr = 1, full = 1, crystals = null, physics = null, W = 0, Hh = 0, idle = 0, free = false;
  function resize() {
    W = innerWidth; Hh = innerHeight; const asp = W / Hh; full = Math.min(devicePixelRatio || 1, Math.sqrt(FULL / (W * Hh))); dpr = Math.min(full, Math.sqrt(budget / (W * Hh)) * quality);
    camera.aspect = asp; camera.fov = asp < .8 ? 60 : asp < 1.2 ? 54 : 52; camera.updateProjectionMatrix();
    asp < .8 ? hero.pos.set(4, 11, 100) : asp > 1.5 ? hero.pos.set(-6.6, 11.6, 104) : hero.pos.set(-6, 11, 95); // 16:9에서는 꼭대기 별과 산타의 발이 모두 안전 영역에 든다
    if (asp < .8) hero.look.set(4, 23, 0);
    renderer.setPixelRatio(full); renderer.setSize(W, Hh, false); plate.resize(renderer.domElement.width, renderer.domElement.height); comp.setPixelRatio(dpr); comp.setSize(W, Hh); fxaa.uniforms.resolution.value.set(1 / (W * dpr), 1 / (Hh * dpr));
    crystals?.resize(W, Hh, weak ? Math.min(full, 1.25) : full);
  }
  addEventListener('resize', resize); resize();
  land.init_snow(0, 40, 40);
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; // 그림자는 바뀔 때만 다시 그린다

  /* ---------- 조작 ---------- */
  // 썰매는 서 있을 때 원판에 함께 그리고, 떠날 때는 썰매 없는 원판이 준비된 뒤에 움직인다
  const parked = [rig.sleigh, rig.reins], layer = (list, l, on) => list.forEach(g => g.traverse(o => on ? o.layers.enable(l) : o.layers.disable(l)));
  layer([rig.root], LAYER.STILL, false); layer([rig.root], LAYER.MOVE, true); layer(parked, LAYER.STILL, true); layer(parked, LAYER.MOVE, false); layer(rig.pools, LAYER.STILL, true); layer(rig.pools, LAYER.MOVE, false);
  function park(on, then) {
    layer(parked, LAYER.STILL, on); layer(parked, LAYER.MOVE, true); rig.shade.visible = on;
    rig.root.traverse(o => { if (o.isMesh && o.material !== rig.shade) o.castShadow = on; }); renderer.shadowMap.needsUpdate = true;
    const done = () => { if (on) layer(parked, LAYER.MOVE, false); then?.(); };
    plate.covers(camera) ? plate.begin(camera, done) : (plate.shown = plate.pose = null, done());
  }
  const choreo = new Choreo(rig, spark, s => { $('near').disabled = s !== 'rest' && s !== 'flying'; $('fly').disabled = s !== 'rest'; $('fly').textContent = s === 'rest' ? '썰매 출발' : s === 'landing' ? '착륙 중' : '비행 중'; if (s === 'flying') sign(); if (s === 'rest') { park(true); ride ? board(false) : sign(); } });
  const deer = rig.deer.map(d => d.root), herd = on => { layer(deer, LAYER.STILL, on); layer(deer, LAYER.MOVE, !on); choreo.statue = on; };
  let leaving = false;
  // 썰매를 타면 산타의 눈으로 본다. 끌면 둘러보고, 놓으면 다시 앞과 트리를 바라본다
  let ride = false; const stay = { pos: new THREE.Vector3(), look: new THREE.Vector3() }, gaze = { yaw: 0, pitch: 0, held: false, rest: 0 };
  const eye = new THREE.Vector3(), fwd = new THREE.Vector3(), up = new THREE.Vector3(), toTree = new THREE.Vector3(), aim = new THREE.Matrix4(), want = new THREE.Quaternion(), sky1 = new THREE.Vector3(0, 1, 0), zero = new THREE.Vector3();
  const sign = () => { const air = choreo.state !== 'rest'; $('near').textContent = air ? (ride ? '밖에서 보기' : '썰매에서 보기') : close ? '전체 보기' : '가까이 보기'; $('near').setAttribute('aria-pressed', !air && close); };
  const until = async (ok, ms) => { const t0 = performance.now(); while (!ok() && performance.now() - t0 < ms) await new Promise(f => setTimeout(f, 50)); };
  async function board(on, then) {
    if (on === ride) return then?.(); $('near').disabled = true; $('veil').classList.add('on'); await new Promise(f => setTimeout(f, 380));
    ride = on; rig.santa.root.visible = !on; ctl.enabled = !on; plate.shown = plate.pose = null;
    if (on) { stay.pos.copy(camera.position); stay.look.copy(ctl.target); Object.assign(gaze, { yaw: 0, pitch: 0, held: false }); camera.near = .12; then?.(); seat(1, true); }
    else { camera.near = .5; camera.up.copy(sky1); resize(); camera.position.copy(stay.pos); ctl.target.copy(stay.look); camera.lookAt(ctl.target); hold = true; then?.(); await until(() => plate.covers(camera), 4000); }
    $('veil').classList.remove('on'); $('near').disabled = choreo.state !== 'rest' && choreo.state !== 'flying'; sign();
  }
  function seat(dt, snap) {
    const g = rig.root; g.updateMatrixWorld(); eye.set(1.75, 5.05, 0).applyMatrix4(g.matrixWorld); fwd.set(1, -.13, 0).transformDirection(g.matrixWorld); up.set(0, 1, 0).transformDirection(g.matrixWorld).lerp(sky1, .55).normalize();
    toTree.set(-eye.x, 0, -eye.z).normalize(); const side = Math.atan2(fwd.z * toTree.x - fwd.x * toTree.z, fwd.x * toTree.x + fwd.z * toTree.z), air = choreo.state === 'flying' ? 1 : 0; // 트리가 있는 쪽으로 고개를 조금 돌린다
    if (!gaze.held && (gaze.rest += dt) > 1.6) { const k = Math.exp(-dt * 2); gaze.yaw *= k; gaze.pitch *= k; }
    fwd.applyAxisAngle(up, THREE.MathUtils.clamp(side * .42, -.62, .62) * air + gaze.yaw); toTree.crossVectors(fwd, up).normalize(); fwd.applyAxisAngle(toTree, gaze.pitch);
    want.setFromRotationMatrix(aim.lookAt(zero, fwd, up)); camera.position.copy(eye); snap ? camera.quaternion.copy(want) : camera.quaternion.slerp(want, 1 - Math.exp(-dt * 4.5));
    const fov = W / Hh < .8 ? 78 : 64; if (camera.fov !== fov) { camera.fov = fov; } camera.updateProjectionMatrix();
  }
  { const el = $('three'); let x = 0, y = 0;
    el.addEventListener('pointerdown', e => { if (ride) { gaze.held = true; x = e.clientX; y = e.clientY; } });
    addEventListener('pointermove', e => { if (!ride || !gaze.held) return; gaze.yaw = THREE.MathUtils.clamp(gaze.yaw + (e.clientX - x) * 2.2 / Hh, -2.6, 2.6); gaze.pitch = THREE.MathUtils.clamp(gaze.pitch + (e.clientY - y) * 1.6 / Hh, -.9, .9); x = e.clientX; y = e.clientY; });
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { gaze.held = false; gaze.rest = 0; }); }
  function depart() {
    if (choreo.state !== 'rest' || leaving) return; leaving = true; $('fly').disabled = $('near').disabled = true; $('fly').textContent = '출발 준비 중'; bound = null;
    if (!free) { show?.kill(); settle(); camera.position.copy(hero.pos); ctl.target.copy(hero.look); }
    const go = () => park(false, () => { leaving = false; choreo.fly(); });
    if (close) { close = false; herd(false); Object.assign(ctl, far); camera.position.copy(hero.pos); ctl.target.copy(hero.look); }
    board(true, go);
  }
  const modes = ['색색', '나선', '무지개', '황금', '얼음'], pools = [[1, .6, .28], [1, .5, .3], [.8, .55, .75], [1, .64, .24], [.4, .68, 1.1]]; let mode = 0;
  function setMode(m) { mode = m; $('light').textContent = `전구: ${modes[m]}`; const [r, g, b] = pools[m]; U.uPool.value.setRGB(r, g, b); refresh(); }
  const refresh = () => { if (plate.covers(camera)) plate.begin(camera); else plate.shown = null; }; // 같은 자리에서 풍경이 바뀌었을 때
  $('light').onclick = () => setMode((mode + 1) % modes.length);
  $('fly').onclick = depart;
  $('gift').onclick = () => physics?.drop(14);
  $('storm').onclick = () => { const on = windTo === 1; windTo = on ? 4.2 : 1; flakes = on ? STORM : CALMS; $('storm').setAttribute('aria-pressed', on); };
  // 산타 곁으로 다가가기: 새 자리의 원판을 뒤에서 그려 놓고, 눈보라가 스치듯 장면을 바꾼다
  let close = false, bound = null; const far = { minDistance: 22, maxDistance: 118, minPolarAngle: .75, maxPolarAngle: 1.83 };
  const places = on => { const wide = W / Hh > 1; return on ? (wide ? [[13.6, 5.4, 58.5], [14.6, 4.3, 41]] : [[13.5, 7.5, 68], [13.4, 4.4, 41]]) : [hero.pos.toArray(), hero.look.toArray()]; };
  function near(on, then) {
    if (on === close) return then?.(); if (!free) { show?.kill(); settle(); } close = on; $('near').textContent = on ? '전체 보기' : '가까이 보기'; $('near').setAttribute('aria-pressed', on);
    const [p, l] = places(on), next = camera.clone(); next.position.set(...p); next.lookAt(...l); const me = bound = {};
    layer(deer, LAYER.STILL, on); if (on) choreo.statue = true;
    plate.begin(next, () => { if (bound !== me) return; $('veil').classList.add('on'); setTimeout(() => {
      if (bound !== me) return $('veil').classList.remove('on'); bound = null; herd(on); camera.position.set(...p); ctl.target.set(...l); Object.assign(ctl, on ? { minDistance: 7, maxDistance: 34, minPolarAngle: .9, maxPolarAngle: 1.6 } : far);
      camera.lookAt(ctl.target); hold = true; plate.hush = false; $('veil').classList.remove('on'); then?.(); }, 380); });
  }
  $('near').onclick = () => choreo.state === 'rest' ? near(!close) : board(!ride);
  const audio = new Audio(musicURL); audio.loop = true; audio.volume = .55;
  $('music').onclick = async () => { try { audio.paused ? await audio.play() : audio.pause(); } catch { $('music').textContent = '음악 재생 불가'; return; } $('music').textContent = audio.paused ? '음악 켜기' : '음악 끄기'; $('music').setAttribute('aria-pressed', !audio.paused); };
  const hide = v => document.body.classList.toggle('bare', v); $('hide').onclick = e => { e.stopPropagation(); hide(!document.body.classList.contains('bare')); };
  const store = { get: () => { try { return localStorage.getItem('xmas-text'); } catch { return null; } }, set: v => { try { localStorage.setItem('xmas-text', v); } catch { /* 저장 없이도 된다 */ } } };
  const field = $('text'); field.maxLength = MAX_TEXT; field.value = store.get() ?? '메리 크리스마스';
  $('write').onsubmit = e => { e.preventDefault(); field.blur(); store.set(field.value); letters.set(field.value); };
  addEventListener('keydown', e => { if (e.target === field) return; if (e.key === 'h' || e.key === 'H' || e.key === 'ㅗ') hide(!document.body.classList.contains('bare')); if (e.key === 'Escape') hide(false); });

  // TV: 전체 화면, 리모컨 방향키, 가만히 두면 버튼 숨기기
  const root = document.documentElement, isFull = () => !!document.fullscreenElement;
  if (!document.fullscreenEnabled) $('full').remove(); else {
    $('full').onclick = () => (isFull() ? document.exitFullscreen() : root.requestFullscreen({ navigationUI: 'hide' })).catch(() => {});
    addEventListener('fullscreenchange', () => { $('full').textContent = isFull() ? '전체 화면 끝내기' : '전체 화면'; $('full').setAttribute('aria-pressed', isFull()); awake(); });
  }
  let nap = 0; const awake = () => { document.body.classList.remove('away'); clearTimeout(nap); if (isFull() || onTV) nap = setTimeout(() => document.activeElement !== field && document.body.classList.add('away'), 9000); };
  for (const k of ['pointermove', 'pointerdown', 'keydown']) addEventListener(k, awake, true); awake();
  addEventListener('keydown', e => {
    const way = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 'up', ArrowDown: 'down' }[e.key], at = document.activeElement; if (!way || (at === field && typeof way === 'number')) return;
    const row = [...document.querySelectorAll('nav button:not(:disabled)')], i = row.indexOf(at); e.preventDefault(); hide(false);
    if (way === 'up') field.focus(); else if (way === 'down') (i < 0 ? row[0] : at).focus(); else if (at?.closest?.('form')) field.focus(); else row[i < 0 ? 0 : (i + way + row.length) % row.length].focus();
  });

  let hold = true, calmFor = 0; const settle = () => { free = true; ctl.enabled = true; idle = 0; hold = true; };
  ctl.addEventListener('start', () => { hold = false; calmFor = 0; if (bound) { bound = null; close = !close; herd(close); $('near').textContent = close ? '전체 보기' : '가까이 보기'; $('near').setAttribute('aria-pressed', close); plate.shown = null; } });
  ctl.enabled = false; let show = null;
  if (calm || weak) { camera.position.copy(hero.pos); ctl.target.copy(hero.look); camera.lookAt(ctl.target); settle(); }
  else show = intro(camera, ctl.target, hero, settle);
  $('three').addEventListener('pointerdown', () => { idle = 0; hide(false); if (!free) { show?.kill(); gsap.to(ctl.target, { x: hero.look.x, y: hero.look.y, z: hero.look.z, duration: .9 }); gsap.to(camera.position, { x: hero.pos.x, y: hero.pos.y, z: hero.pos.z, duration: .9, onComplete: settle }); free = true; } });

  /* ---------- 매 프레임 ---------- */
  let last = performance.now(), slow = 0, frames = 0, lag = 0; const dir = new THREE.Vector3(), stat = { ms: 16 }; let testing = false;
  function frame(now) {
    const raw = (now - last) / 1000, dt = Math.min(raw, .1); last = now; const t = U.uTime.value += dt; frames++;
    // 느린 컴퓨터에서는 해상도와 눈송이 수를 스스로 낮춘다
    if (!testing) stat.ms += (raw * 1000 - stat.ms) * .05;
    if (frames > 90 && raw < .5 && !plate.busy) { if (stat.ms > 45) slow++; else slow = 0; if (slow > 40) { slow = 0; flakes = Math.max(16000, flakes - 5000); } }

    choreo.update(t, dt); physics?.step(dt); tree.update(t); letters.update(t, dt);
    lights.update(tree.bulbs.count, t, mode); tree.bulbs.color.array.set(new Float32Array(lights.memory.buffer, lights.outPtr(), tree.bulbs.count * 3)); tree.bulbs.color.needsUpdate = true;
    lamp.intensity = 150 + 25 * Math.sin(t * 1.3); lamp.color.copy(U.uPool.value);
    if (choreo.state === 'flying') for (const a of Object.values(ta)) a.needsUpdate = true;

    const px = camera.position.x, py = camera.position.y, pz = camera.position.z;
    if (ride) seat(dt); else if (free && ctl.enabled) { ctl.dampingFactor = 1 - Math.pow(.9, dt * 60); if (!hold) ctl.update(dt); } else camera.lookAt(ctl.target);
    const floor = ground(camera.position.x, camera.position.z) + 2.2; if (!ride && camera.position.y < floor) { camera.position.y = floor; camera.lookAt(ctl.target); }
    calmFor = Math.hypot(camera.position.x - px, camera.position.y - py, camera.position.z - pz) < .03 ? calmFor + 1 : 0;
    if (free && calmFor > 1) hold = true;
    sky.position.copy(camera.position); camera.getWorldDirection(dir);

    comb(camera.position);
    wind += (windTo - wind) * dt * .8;
    land.step_snow(flakes, dt, t, wind, camera.position.x + dir.x * 62, 47, camera.position.z + dir.z * 62, TREE.base + TREE.h, TREE.r);
    sa.array.set(new Float32Array(land.memory.buffer, land.flakes_ptr(), flakes * 4)); sa.clearUpdateRanges(); sa.addUpdateRange(0, flakes * 4); sa.needsUpdate = true; sg.setDrawRange(0, flakes);

    const sharp = plate.covers(camera), wide = sharp ? full : dpr; U.uDpr.value = wide; U.uScale.value = Hh * wide / 2 / Math.tan(camera.fov * Math.PI / 360);
    letters.lens.uClear.value = sharp ? 1 : 0; if (sharp) { letters.lens.tBack.value = plate.color[plate.front].texture; letters.lens.uRes.value.set(plate.w, plate.h); }
    if (sharp) { plate.show(camera, dt, frames); if (plate.busy && document.body.classList.contains('ready') && frames % (weak ? 3 : 1) === 0) plate.step(); }
    else if (hold && free && !testing && !ride) { // 카메라가 멈췄다: 화면을 잠깐 붙들고 첫 원판부터 서둘러 그린다
      if (!plate.aims(camera)) { plate.begin(camera); comp.render(dt); }
      for (let i = weak ? 2 : 8; i-- && !plate.covers(camera);) plate.step();
    } else comp.render(dt);
    lag += dt; if (!weak || frames % 2) { crystals?.render(t, lag, wind, camera.fov * Math.PI / 180, Math.atan2(dir.x, -dir.z), Math.asin(dir.y)); lag = 0; } // 약한 GPU에서는 두 프레임에 한 번
  }
  await tick(.9, '눈을 내리는 중');
  await renderer.compileAsync(scene, camera); frame(performance.now());
  if (free) { plate.begin(camera); while (plate.pass < 7) { plate.step(); if (plate.tile === 0) await tick(.88 + plate.pass * .016, '4K로 현상하는 중'); } }
  await tick(1, '메리 크리스마스'); document.body.classList.add('ready');
  show?.restart(); renderer.setAnimationLoop(frame); letters.set(field.value);
  window.xmas = { camera, ctl, choreo, renderer, scene, stat, comp, bloom, land, letters, plate, park, depart, near, board, seat, U, get ride() { return ride; }, get crystals() { return crystals; },
    /** 점검용: 지금 자리의 원판을 n겹까지 그리고 한 장 보여 준다 */
    develop(pos, look, n = 25) { this.still(pos, look, 1); plate.begin(camera); while (plate.pass < n) plate.step(); plate.fade = 1; frame(last + 33); plate.fade = 1; frame(last + 33); return plate.info(); }, go() { testing = false; last = performance.now(); free = true; settle(); renderer.setAnimationLoop(frame); }, setMode, forest, info: () => ({ ms: +stat.ms.toFixed(1), dpr: +dpr.toFixed(2), weak, flakes, trees: forest.userData.count, calls: renderer.info.render.calls, dropped: physics?.count(), babylon: crystals?.info() }), skip() { show?.progress(1); },
    /** 점검용: 도입부의 t초 장면 */
    introAt(t) { this.still(null, null, 0); intro(camera, ctl.target, hero, () => {}).pause().time(t); this.still(null, null, 3); },
    /** 점검용: 반복을 멈추고 몇 프레임만 그린다 */
    still(pos, look, n = 3, step = 1 / 30) { testing = true; renderer.setAnimationLoop(null); show?.kill(); free = false; ctl.enabled = false; if (pos) { camera.position.set(...pos); ctl.target.set(...look); } for (let i = 0; i < n; i++) frame(last + step * 1000); } };

  // 나머지 두 엔진은 첫 화면이 뜬 뒤에
  try { crystals = (await import('./crystals.js')).makeCrystals($('babylon'), weak); resize(); } catch (e) { console.warn('Babylon.js 층을 켜지 못했습니다', e); }
  try { physics = await (await import('./physics.js')).makePhysics(ground, piles, () => { renderer.shadowMap.needsUpdate = true; refresh(); }); physics.mesh.layers.set(LAYER.MOVE); scene.add(physics.mesh); $('gift').disabled = false; } catch (e) { console.warn('물리 엔진을 켜지 못했습니다', e); $('gift').remove(); }
}
start().catch(e => { console.error(e); document.body.classList.add('failed'); $('msg').textContent = 'WebGL 2를 쓸 수 있는 최신 브라우저에서 열어 주세요. (' + e.message + ')'; });
