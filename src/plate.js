// 4K 원판: 움직이지 않는 풍경을 화면 해상도 그대로 여러 번 겹쳐 그려 둔다.
// 매번 화소의 위치와 빛의 방향을 조금씩 바꾸므로 계단이 사라지고, 그림자가 부드러워지고, 구석에 그늘이 고인다.
// 움직이는 것들은 매 프레임 이 원판 위에 깊이를 맞춰 그린다.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import grade from './glsl/grade.glsl';

/** 0 풍경, 1 움직이는 것, 2 원판에만 그리는 정밀한 것, 3 카메라가 움직일 때만 그리는 가벼운 것 */
export const LAYER = { STILL: 0, MOVE: 1, FINE: 2, LIGHT: 3 };
const SHOW = new Set([1, 4, 7, 13, 25]);
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const quadVert = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (uniforms, fragmentShader, more = {}) => { const m = new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), vertexShader: quadVert, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more }); return { m, u: m.uniforms, q: new FullScreenQuad(m) }; };
const tone = '#include <tonemapping_pars_fragment>\nvec3 film(vec3 c){ return sRGBTransferOETF(vec4(ACESFilmicToneMapping(c),1.)).rgb; }\n';

export class Plate {
  constructor({ renderer, scene, sky, skyLight, key, uniforms, exposure, comb, passes }) {
    Object.assign(this, { renderer, scene, sky, skyLight, key, uniforms, comb, passes });
    this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(LAYER.STILL); this.cam.layers.enable(LAYER.FINE);
    this.pose = null; this.shown = null; this.pass = passes; this.tile = 0; this.fade = 1; this.front = 0; this.deep = 0; this.waiting = []; this.sun = { p: key.position.clone(), i: key.intensity, c: key.color.clone() };
    this.skyTone = skyLight.color.clone(); this.skyI = skyLight.intensity;
    this.add = quad({ t: null }, 'uniform sampler2D t; varying vec2 vUv; void main(){ vec4 c=texture2D(t,vUv); gl_FragColor=vec4(min(c.rgb,vec3(24.)),clamp(c.a,0.,1.)); }', { blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.depth = quad({ t: null }, 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(t,vUv).r,0.,0.,1.); }', { blending: THREE.NoBlending });
    this.shrink = quad({ t: null, px: new THREE.Vector2() }, 'uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 s=vec3(0.); for(int i=0;i<4;i++) s+=texture2D(t,vUv+px*vec2(i%2==0?-1.:1.,i<2?-1.:1.)).rgb; gl_FragColor=vec4(s*.25,1.); }', { blending: THREE.NoBlending });
    this.develop = quad({ t: null, b: null, toneMappingExposure: exposure }, tone + grade + 'uniform sampler2D t,b; varying vec2 vUv; void main(){ vec4 c=texture2D(t,vUv); gl_FragColor=vec4(finish(film(c.rgb+texture2D(b,vUv).rgb),vUv,gl_FragCoord.xy),c.a); }', { blending: THREE.NoBlending });
    // 원판을 화면에 옮기고, 하늘이 보이는 곳에는 지금의 오로라를 얹는다
    this.paste = quad({ a: null, b: null, d: null, s0: null, s1: null, k: 1, toneMappingExposure: exposure }, tone + `uniform sampler2D a,b,s0,s1; uniform highp sampler2D d; uniform float k; varying vec2 vUv;
      void main(){ vec4 c=texture2D(b,vUv); if(k<1.) c=mix(texture2D(a,vUv),c,k);
        if(c.a<.99) c.rgb+=(1.-c.a)*(film(texture2D(s1,vUv).rgb)-film(texture2D(s0,vUv).rgb));
        gl_FragColor=vec4(c.rgb,1.); gl_FragDepth=texture2D(d,vUv).r; }`, { blending: THREE.NoBlending, depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .30, .55, 1.0);
    // 그림자는 어느 원판을 그리든 산타와 순록까지 모두 드리운다
    const sm = renderer.shadowMap, draw = sm.render; sm.render = (l, s, c) => { const keep = c.layers.mask; c.layers.mask = 1 | 2 | 8; draw.call(sm, l, s, c); c.layers.mask = keep; };
  }

  resize(w, h) {
    if (this.w === w && this.h === h) return; this.free(); this.w = w; this.h = h; this.shown = null; this.pose = null; this.pass = this.passes;
    this.cols = Math.max(1, Math.ceil(w / 1300)); this.rows = Math.max(1, Math.ceil(h / 1100)); this.tw = Math.ceil(w / this.cols); this.th = Math.ceil(h / this.rows);
    const rt = (x, y, o) => new THREE.WebGLRenderTarget(x, y, { depthBuffer: false, ...o }), half = { type: THREE.HalfFloatType };
    this.raw = rt(this.tw, this.th, { ...half, depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(this.tw, this.th, THREE.UnsignedIntType) });
    this.sum = rt(w, h, half); this.small = rt(w >> 1, h >> 1, half); this.bloom.setSize(w >> 1, h >> 1);
    this.color = [0, 1].map(() => rt(w, h, {})); this.z = [0, 1].map(() => rt(w, h, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this.air = [0, 1, 2].map(() => rt(Math.ceil(w / 6), Math.ceil(h / 6), half));
  }
  free() { for (const t of [this.raw, this.sum, this.small, ...(this.color ?? []), ...(this.z ?? []), ...(this.air ?? [])]) { t?.depthTexture?.dispose(); t?.dispose(); } }

  /** 이 자리에서 본 원판을 새로 그리기 시작한다. ready는 처음 볼 만해졌을 때 불린다 */
  begin(camera, ready) {
    const c = this.cam; c.position.copy(camera.position); c.quaternion.copy(camera.quaternion); c.fov = camera.fov; c.aspect = camera.aspect; c.near = camera.near; c.far = camera.far; c.clearViewOffset(); c.updateProjectionMatrix();
    this.pose = { p: c.position.clone(), q: c.quaternion.clone(), fov: c.fov }; this.pass = 0; this.tile = 0; this.first = true; this.waiting = ready ? [ready] : [];
  }
  same(pose, c) { return !!pose && pose.p.distanceToSquared(c.position) < 1e-8 && 1 - Math.abs(pose.q.dot(c.quaternion)) < 1e-10 && pose.fov === c.fov; }
  covers(camera) { return this.same(this.shown, camera); }
  aims(camera) { return this.same(this.pose, camera); }
  get busy() { return this.pass < this.passes; }

  /** 한 조각을 그린다. 화면을 나눠 그려서 움직임이 끊기지 않게 한다 */
  step() {
    if (!this.busy) return; const { renderer: r, cam: c, key, skyLight: hemi, pass: n, tile, w, h, tw, th } = this, i = tile % this.cols, j = Math.floor(tile / this.cols);
    const jx = n ? halton(n, 2) - .5 : 0, jy = n ? halton(n, 3) - .5 : 0, kind = n === 0 ? 0 : n % 3 === 1 ? 1 : 2, m = n - Math.floor((n + 2) / 3), s = this.sun;
    if (kind === 1) { key.position.copy(s.p).add(new THREE.Vector3(halton(n, 5) - .5, halton(n, 7) - .5, halton(n, 3) - .5).multiplyScalar(9)); key.intensity = s.i * 3; }
    if (kind === 2) { // 하늘 전체에서 고르게 오는 빛을 한 방향씩 나누어 비춘다 → 그늘이 고인다
      const y = .12 + .86 * halton(m, 2), a = halton(m, 3) * Math.PI * 2, q = Math.sqrt(1 - y * y); key.position.set(Math.cos(a) * q, y, Math.sin(a) * q).multiplyScalar(135); key.intensity = this.skyI * .62 * 2 * 1.5; key.color.copy(this.skyTone);
    }
    this.uniforms.uSky.value = kind === 2 ? 1 : 0; if (kind) hemi.intensity = this.skyI * .38;
    const { uDpr, uScale } = this.uniforms, keep = [uDpr.value, uScale.value, r.getRenderTarget(), r.autoClear, this.sky.position.clone()];
    uDpr.value = h / innerHeight; uScale.value = h / 2 / Math.tan(c.fov * Math.PI / 360); this.sky.position.copy(c.position);
    this.comb(c.position); if (tile === 0) r.shadowMap.needsUpdate = true;
    c.setViewOffset(w, h, i * tw + jx, (this.rows - 1 - j) * th + (h - this.rows * th) + jy, tw, th);
    r.autoClear = true; r.setClearColor(0x000000, 0); r.setRenderTarget(this.raw); r.render(this.scene, c);
    r.autoClear = false; const part = (t, k) => { t.viewport.set(i * tw, j * th, tw, th); t.scissor.set(i * tw, j * th, tw, th); t.scissorTest = true; r.setRenderTarget(t); k.q.render(r); t.viewport.set(0, 0, w, h); t.scissorTest = false; };
    this.add.u.t.value = this.raw.texture; this.add.m.blendAlpha = 1 / (n + 1); part(this.sum, this.add);
    if (n === 0) { this.depth.u.t.value = this.raw.depthTexture; part(this.z[1 - this.deep], this.depth); if (tile === 0) this.breathe(this.air[2], c); }
    this.uniforms.uSky.value = 0; key.intensity = s.i; key.position.copy(s.p); key.color.copy(s.c); hemi.intensity = this.skyI;
    [uDpr.value, uScale.value] = keep; r.setRenderTarget(keep[2]); r.autoClear = keep[3]; this.sky.position.copy(keep[4]);
    if (++this.tile < this.cols * this.rows) return; this.tile = 0; this.pass++;
    if (SHOW.has(this.pass)) this.publish(); if (!this.busy) r.shadowMap.needsUpdate = true;
  }

  publish() {
    const r = this.renderer, back = 1 - this.front, still = this.same(this.shown, this.cam);
    this.shrink.u.t.value = this.sum.texture; this.shrink.u.px.value.set(.5 / this.w, .5 / this.h); r.setRenderTarget(this.small); this.shrink.q.render(r);
    this.bloom.render(r, null, this.small, 0, false);
    this.develop.u.t.value = this.sum.texture; this.develop.u.b.value = this.bloom.renderTargetsHorizontal[0].texture; r.setRenderTarget(this.color[back]); this.develop.q.render(r); r.setRenderTarget(null);
    if (this.first) { this.deep = 1 - this.deep; this.air = [this.air[2], this.air[1], this.air[0]]; }
    this.front = back; this.fade = still ? 0 : 1; this.shown = this.pose; this.first = false; const w = this.waiting; this.waiting = []; w.forEach(f => f());
  }

  /** 하늘만 작게 그린다. 오로라는 흐릿해서 작아도 표가 나지 않는다 */
  breathe(target, camera) {
    const r = this.renderer, dome = this.sky.children[0], keep = [r.autoClear, r.getRenderTarget()];
    if (!this.air0) { this.air0 = new THREE.Scene(); this.twin = new THREE.Mesh(dome.geometry, dome.material); this.twin.frustumCulled = false; this.air0.add(this.twin); this.eye = new THREE.PerspectiveCamera(); }
    const e = this.eye; e.position.copy(camera.position); e.quaternion.copy(camera.quaternion); e.fov = camera.fov; e.aspect = camera.aspect; e.near = camera.near; e.far = camera.far; e.updateProjectionMatrix(); this.twin.position.copy(e.position);
    r.autoClear = true; r.setRenderTarget(target); r.render(this.air0, e); r.autoClear = keep[0]; r.setRenderTarget(keep[1]);
  }

  /** 원판을 화면에 깔고 그 위에 움직이는 것만 그린다 */
  show(camera, dt, frame) {
    const r = this.renderer, u = this.paste.u; if (frame % 3 === 0) this.breathe(this.air[1], camera);
    this.fade = Math.min(1, this.fade + dt / .7);
    u.a.value = this.color[1 - this.front].texture; u.b.value = this.color[this.front].texture; u.d.value = this.z[this.deep].texture; u.s0.value = this.air[0].texture; u.s1.value = this.air[1].texture; u.k.value = this.fade;
    r.setRenderTarget(null); r.autoClear = false; r.clear(); this.paste.q.render(r);
    camera.layers.set(LAYER.MOVE); r.render(this.scene, camera); camera.layers.enable(LAYER.STILL); camera.layers.enable(LAYER.LIGHT); r.autoClear = true;
  }
  info() { return { pass: this.pass, size: [this.w, this.h], tiles: this.cols * this.rows, fade: +this.fade.toFixed(2) }; }
}
