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

const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tick = (p, msg) => new Promise(r => { $('bar').style.transform = `scaleX(${p})`; $('msg').textContent = msg; setTimeout(r, 16); });

async function start() {
  gsap.ticker.lagSmoothing(2000, 60);
  await tick(.08, '산을 깎는 중');
  const [land, lights, stars] = await Promise.all([wasm(winterBytes), wasm(lightBytes), wasm(starBytes)]);
  land.build_terrain(70000);
  const ground = (x, z) => land.height_at(x, z);

  const renderer = new THREE.WebGLRenderer({ canvas: $('three'), antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.14;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x2c4c8c, .00165);
  // 내장 그래픽이면 그릴 픽셀 수부터 줄여 잡는다
  const gl = renderer.getContext(), gpu = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
  const weak = /Intel|UHD|Iris|SwiftShader|Basic Render|llvmpipe|Mali|Adreno|PowerVR/i.test(gpu) && !/Arc/i.test(gpu);
  const budget = weak ? .8e6 : 3.2e6;
  const camera = new THREE.PerspectiveCamera(46, 1, .5, 3200);
  const U = { uTime: { value: 0 }, uScale: { value: 800 }, uDpr: { value: 1 }, uPool: { value: new THREE.Color(1, .6, .28) }, uRig: { value: new THREE.Vector4(19, 40, Math.cos(Math.PI + .2), Math.sin(Math.PI + .2)) } };

  // 반사에 쓸 환경: 푸른 밤과 따뜻한 등불들
  { const env = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), r = rng(4);
    env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying float y; void main(){ y=normalize(position).y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float y; void main(){ gl_FragColor=vec4(mix(vec3(.20,.30,.52),mix(vec3(.16,.28,.62),vec3(.02,.05,.2),smoothstep(0.,.8,y)),step(0.,y)),1.); }' })));
    for (let i = 0; i < 46; i++) { const a = r() * TAU, y = r() * 34 - 9, c = new THREE.Color([0xffb050, 0xffd9a0, 0xff5a4a, 0x7fb4ff][i % 4]).multiplyScalar(7 + r() * 9); put(env, new THREE.SphereGeometry(.9 + r() * 1.7, 10, 8), new THREE.MeshBasicMaterial({ color: c }), [Math.cos(a) * 36, y, Math.sin(a) * 36]); }
    scene.environment = pm.fromScene(env, .02).texture; scene.environmentIntensity = .62; pm.dispose(); }

  scene.add(new THREE.HemisphereLight(0x8fb2ee, 0x9db4dc, .72));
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
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .30, .55, 1.0), grade = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uTime: U.uTime }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: gradeFrag }));
  bloom.setSize = (w, h) => UnrealBloomPass.prototype.setSize.call(bloom, w / 2, h / 2); // 번짐은 절반 해상도로 충분
  const fxaa = new ShaderPass(FXAAShader); // 계단 현상을 지운다
  [new RenderPass(scene, camera), bloom, new OutputPass(), fxaa, grade].forEach(p => comp.addPass(p));

  const ctl = new OrbitControls(camera, $('three')); Object.assign(ctl, { enableDamping: true, dampingFactor: .05, enablePan: false, minDistance: 22, maxDistance: 118, minAzimuthAngle: -1.62, maxAzimuthAngle: 1.62, minPolarAngle: .75, maxPolarAngle: 1.83, rotateSpeed: .55, zoomSpeed: .7, autoRotateSpeed: .22 });
  const hero = { pos: new THREE.Vector3(), look: new THREE.Vector3(0, 26, 0) };
  let quality = 1, dpr = 1, crystals = null, physics = null, W = 0, Hh = 0, idle = 0, free = false;
  function resize() {
    W = innerWidth; Hh = innerHeight; const asp = W / Hh; dpr = Math.min(devicePixelRatio || 1, weak ? 1.25 : 2, Math.sqrt(budget / (W * Hh))) * quality;
    camera.aspect = asp; camera.fov = asp < .8 ? 60 : asp < 1.2 ? 54 : 52; camera.updateProjectionMatrix();
    asp < .8 ? hero.pos.set(4, 11, 100) : hero.pos.set(-6, 11, 95); if (asp < .8) hero.look.set(4, 23, 0);
    renderer.setPixelRatio(dpr); renderer.setSize(W, Hh, false); comp.setPixelRatio(dpr); comp.setSize(W, Hh); fxaa.uniforms.resolution.value.set(1 / (W * dpr), 1 / (Hh * dpr));
    U.uScale.value = Hh * dpr / 2 / Math.tan(camera.fov * Math.PI / 360); U.uDpr.value = dpr; crystals?.resize(W, Hh, Math.min(dpr, weak ? .8 : 1.25));
  }
  addEventListener('resize', resize); resize();
  land.init_snow(0, 40, 40);
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; // 그림자는 바뀔 때만 다시 그린다

  /* ---------- 조작 ---------- */
  const choreo = new Choreo(rig, spark, s => { gsap.to(rig.shade, { opacity: s === 'rest' || s === 'landing' ? .8 : 0, duration: s === 'landing' ? .5 : .25 }); if (s === 'boarding') near(false); $('near').disabled = s !== 'rest'; if (s !== 'boarding') { rig.root.traverse(o => { if (o.isMesh && o.material !== rig.shade) o.castShadow = s === 'rest' || s === 'landing'; }); renderer.shadowMap.needsUpdate = true; } $('fly').disabled = s !== 'rest'; $('fly').textContent = s === 'rest' ? '썰매 출발' : s === 'landing' ? '착륙 중' : '비행 중'; });
  const modes = ['색색', '나선', '무지개', '황금', '얼음'], pools = [[1, .6, .28], [1, .5, .3], [.8, .55, .75], [1, .64, .24], [.4, .68, 1.1]]; let mode = 0;
  function setMode(m) { mode = m; $('light').textContent = `전구: ${modes[m]}`; const [r, g, b] = pools[m]; gsap.to(U.uPool.value, { r, g, b, duration: 1.2 }); }
  $('light').onclick = () => setMode((mode + 1) % modes.length);
  $('fly').onclick = () => choreo.fly();
  $('gift').onclick = () => physics?.drop(14);
  $('storm').onclick = () => { const on = windTo === 1; windTo = on ? 4.2 : 1; flakes = on ? STORM : CALMS; $('storm').setAttribute('aria-pressed', on); };
  // 산타 곁으로 다가가기
  let close = false; const far = { minDistance: 22, maxDistance: 118, minPolarAngle: .75, maxPolarAngle: 1.83 };
  function near(on) {
    if (on === close) return; if (!free) { show?.kill(); free = true; } close = on; $('near').textContent = on ? '전체 보기' : '가까이 보기'; $('near').setAttribute('aria-pressed', on);
    const wide = W / Hh > 1, pos = on ? (wide ? [13.6, 5.4, 58.5] : [13.5, 7.5, 68]) : hero.pos.toArray(), look = on ? (wide ? [14.6, 4.3, 41] : [13.4, 4.4, 41]) : hero.look.toArray(), k = { k: 0 }, p0 = camera.position.clone(), l0 = ctl.target.clone(), p1 = new THREE.Vector3(...pos), l1 = new THREE.Vector3(...look);
    const reach = () => { ctl.enabled = true; idle = 0; Object.assign(ctl, on ? { minDistance: 7, maxDistance: 34, minPolarAngle: .9, maxPolarAngle: 1.6 } : far); };
    const move = () => { camera.position.lerpVectors(p0, p1, k.k); ctl.target.lerpVectors(l0, l1, k.k); };
    ctl.enabled = false; ctl.autoRotate = false; if (calm) { k.k = 1; move(); reach(); } else gsap.to(k, { k: 1, duration: 2.4, ease: 'power2.inOut', onUpdate: move, onComplete: reach });
  }
  $('near').onclick = () => near(!close);
  const audio = new Audio(musicURL); audio.loop = true; audio.volume = .55;
  $('music').onclick = async () => { try { audio.paused ? await audio.play() : audio.pause(); } catch { $('music').textContent = '음악 재생 불가'; return; } $('music').textContent = audio.paused ? '음악 켜기' : '음악 끄기'; $('music').setAttribute('aria-pressed', !audio.paused); };
  const hide = v => document.body.classList.toggle('bare', v); $('hide').onclick = e => { e.stopPropagation(); hide(!document.body.classList.contains('bare')); };
  const store = { get: () => { try { return localStorage.getItem('xmas-text'); } catch { return null; } }, set: v => { try { localStorage.setItem('xmas-text', v); } catch { /* 저장 없이도 된다 */ } } };
  const field = $('text'); field.maxLength = MAX_TEXT; field.value = store.get() ?? '메리 크리스마스';
  $('write').onsubmit = e => { e.preventDefault(); field.blur(); store.set(field.value); letters.set(field.value); };
  addEventListener('keydown', e => { if (e.target === field) return; if (e.key === 'h' || e.key === 'H' || e.key === 'ㅗ') hide(!document.body.classList.contains('bare')); if (e.key === 'Escape') hide(false); });

  const settle = () => { free = true; ctl.enabled = true; idle = 0; };
  ctl.enabled = false; let show = null;
  if (calm) { camera.position.copy(hero.pos); ctl.target.copy(hero.look); settle(); }
  else show = intro(camera, ctl.target, hero, settle);
  $('three').addEventListener('pointerdown', () => { idle = 0; ctl.autoRotate = false; hide(false); if (!free) { show?.kill(); gsap.to(ctl.target, { x: hero.look.x, y: hero.look.y, z: hero.look.z, duration: .9 }); gsap.to(camera.position, { x: hero.pos.x, y: hero.pos.y, z: hero.pos.z, duration: .9, onComplete: settle }); free = true; } });
  $('three').addEventListener('wheel', () => { idle = 0; ctl.autoRotate = false; }, { passive: true });

  /* ---------- 매 프레임 ---------- */
  let last = performance.now(), slow = 0, frames = 0, lag = 0; const dir = new THREE.Vector3(), stat = { ms: 16 }; let testing = false;
  function frame(now) {
    const raw = (now - last) / 1000, dt = Math.min(raw, .1); last = now; const t = U.uTime.value += dt; frames++;
    // 느린 컴퓨터에서는 해상도와 눈송이 수를 스스로 낮춘다
    if (!testing) stat.ms += (raw * 1000 - stat.ms) * .05;
    if (frames > 90 && raw < .5) { if (stat.ms > 34) slow++; else slow = 0; if (slow > 24) { slow = 0; if (quality > .72) { quality -= .1; resize(); } else flakes = Math.max(14000, flakes - 5000); } }

    choreo.update(t, dt); physics?.step(dt); tree.update(t); letters.update(t, dt);
    lights.update(tree.bulbs.count, t, mode); tree.bulbs.color.array.set(new Float32Array(lights.memory.buffer, lights.outPtr(), tree.bulbs.count * 3)); tree.bulbs.color.needsUpdate = true;
    lamp.intensity = 150 + 25 * Math.sin(t * 1.3); lamp.color.copy(U.uPool.value);
    if (choreo.state === 'flying') for (const a of Object.values(ta)) a.needsUpdate = true;

    if (free && ctl.enabled) {
      idle += dt; if (!calm && !close && idle > 5) { ctl.autoRotate = true; const az = ctl.getAzimuthalAngle(); if (az > .75) ctl.autoRotateSpeed = Math.abs(ctl.autoRotateSpeed); if (az < -.75) ctl.autoRotateSpeed = -Math.abs(ctl.autoRotateSpeed); }
      ctl.update(dt);
    } else camera.lookAt(ctl.target);
    const floor = ground(camera.position.x, camera.position.z) + 2.2; if (camera.position.y < floor) { camera.position.y = floor; camera.lookAt(ctl.target); }
    sky.position.copy(camera.position); camera.getWorldDirection(dir);

    combLOD(camera.position.distanceTo(rig.root.position)); rig.shade.visible = rig.shade.opacity > .02;
    wind += (windTo - wind) * dt * .8;
    land.step_snow(flakes, dt, t, wind, camera.position.x + dir.x * 62, 47, camera.position.z + dir.z * 62, TREE.base + TREE.h, TREE.r);
    sa.array.set(new Float32Array(land.memory.buffer, land.flakes_ptr(), flakes * 4)); sa.clearUpdateRanges(); sa.addUpdateRange(0, flakes * 4); sa.needsUpdate = true; sg.setDrawRange(0, flakes);

    comp.render(dt);
    lag += dt; if (!weak || frames % 2) { crystals?.render(t, lag, wind, camera.fov * Math.PI / 180, Math.atan2(dir.x, -dir.z), Math.asin(dir.y)); lag = 0; } // 약한 GPU에서는 두 프레임에 한 번
  }
  await tick(.9, '눈을 내리는 중');
  await renderer.compileAsync(scene, camera); frame(performance.now());
  await tick(1, '메리 크리스마스'); document.body.classList.add('ready');
  show?.restart(); renderer.setAnimationLoop(frame); letters.set(field.value);
  window.xmas = { camera, ctl, choreo, renderer, scene, stat, comp, bloom, land, letters, get crystals() { return crystals; }, go() { testing = false; last = performance.now(); free = true; settle(); renderer.setAnimationLoop(frame); }, setMode, forest, info: () => ({ ms: +stat.ms.toFixed(1), dpr: +dpr.toFixed(2), weak, flakes, trees: forest.userData.count, calls: renderer.info.render.calls, dropped: physics?.count(), babylon: crystals?.info() }), skip() { show?.progress(1); },
    /** 점검용: 도입부의 t초 장면 */
    introAt(t) { this.still(null, null, 0); intro(camera, ctl.target, hero, () => {}).pause().time(t); this.still(null, null, 3); },
    /** 점검용: 반복을 멈추고 몇 프레임만 그린다 */
    still(pos, look, n = 3, step = 1 / 30) { testing = true; renderer.setAnimationLoop(null); show?.kill(); free = false; ctl.enabled = false; if (pos) { camera.position.set(...pos); ctl.target.set(...look); } for (let i = 0; i < n; i++) frame(last + step * 1000); } };

  // 나머지 두 엔진은 첫 화면이 뜬 뒤에
  try { crystals = (await import('./crystals.js')).makeCrystals($('babylon'), weak); resize(); } catch (e) { console.warn('Babylon.js 층을 켜지 못했습니다', e); }
  try { physics = await (await import('./physics.js')).makePhysics(ground, piles, () => { renderer.shadowMap.needsUpdate = true; }); scene.add(physics.mesh); $('gift').disabled = false; } catch (e) { console.warn('물리 엔진을 켜지 못했습니다', e); $('gift').remove(); }
}
start().catch(e => { console.error(e); document.body.classList.add('failed'); $('msg').textContent = 'WebGL 2를 쓸 수 있는 최신 브라우저에서 열어 주세요. (' + e.message + ')'; });
