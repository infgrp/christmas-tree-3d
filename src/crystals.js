// Babylon.js: 카메라 바로 앞을 스치는 커다란 눈 결정. 투명한 두 번째 캔버스에 그린다.
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { rng } from './util.js';

function crystal(scene, spec, name) { // 육각 대칭 결정: 가지와 곁가지를 상자로 엮는다
  const parts = [], bar = (len, w, x, y, a) => { const b = CreateBox('b', { width: len, height: w, depth: .05 }, scene); b.position.set(x, y, 0); b.rotation.z = a; b.bakeCurrentTransformIntoVertices(); return b; };
  for (let k = 0; k < 6; k++) {
    const arm = [bar(1, .07, .5, 0, 0)];
    for (const [at, len, ang] of spec) for (const s of [-1, 1]) arm.push(bar(len, .055, at + Math.cos(ang) * len / 2, s * Math.sin(ang) * len / 2, s * ang));
    for (const p of arm) { p.rotation.z = k * Math.PI / 3; p.bakeCurrentTransformIntoVertices(); parts.push(p); }
  }
  const m = Mesh.MergeMeshes(parts, true); m.name = name; return m;
}

export function makeCrystals(canvas, weak) {
  const count = weak ? 72 : 150, engine = new Engine(canvas, !weak, { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false, stencil: false, audioEngine: false }, false);
  const scene = new Scene(engine); scene.clearColor = new Color4(0, 0, 0, 0); scene.skipPointerMovePicking = true; scene.detachControl();
  const cam = new FreeCamera('c', Vector3.Zero(), scene); cam.minZ = .1; cam.maxZ = 60;
  const key = new DirectionalLight('k', new Vector3(.4, -.5, 1), scene); key.intensity = .55; key.specular = new Color3(1, .85, .6);
  new HemisphericLight('h', new Vector3(0, 1, 0), scene).intensity = .5;
  const mat = new StandardMaterial('ice', scene); mat.diffuseColor = new Color3(.62, .8, 1); mat.emissiveColor = new Color3(.16, .26, .42); mat.specularPower = 40; mat.alpha = .72; mat.backFaceCulling = false;
  const r = rng(6), B = [16, 10, 15], kinds = [[[.35, .3, 1.05], [.62, .24, 1.05]], [[.5, .42, .9], [.78, .16, .9]], [[.25, .2, 1.05], [.45, .32, 1.05], [.68, .22, 1.05]]].map((s, i) => { const m = crystal(scene, s, 'x' + i); m.material = mat; m.alwaysSelectAsActiveMesh = true; return { m, buf: new Float32Array(count / 3 * 16) }; });
  const F = [...Array(count)].map(() => ({ p: [(r() - .5) * B[0], (r() - .5) * B[1], r() * B[2]], v: .7 + r() * .9, s: .035 + r() * .05, ax: new Vector3(r() - .5, r() - .5, r() - .5).normalize(), w: (r() - .5) * 2.6, ph: r() * 6.28 }));
  kinds.forEach(k => k.m.thinInstanceSetBuffer('matrix', k.buf, 16, false));
  const q = new Quaternion(), S = new Vector3(), P = new Vector3(), M = new Matrix();
  let yaw0 = null, pitch0 = 0;
  return {
    resize(w, h, dpr) { engine.setSize(Math.round(w * dpr), Math.round(h * dpr)); },
    render(t, dt, wind, fov, yaw, pitch) {
      cam.fov = fov;
      const dy = yaw0 === null ? 0 : Math.atan2(Math.sin(yaw - yaw0), Math.cos(yaw - yaw0)), dp = yaw0 === null ? 0 : pitch - pitch0; yaw0 = yaw; pitch0 = pitch;
      F.forEach((f, i) => {
        const p = f.p; p[0] += dt * (wind * .75 + Math.sin(t * .9 + f.ph) * .4) + dy * (p[2] + 2); p[1] -= dt * f.v - dp * (p[2] + 2); p[2] += Math.sin(t * .5 + f.ph * 2) * dt * .2;
        for (let a = 0; a < 2; a++) { const h = B[a] / 2; if (p[a] > h) p[a] -= B[a]; else if (p[a] < -h) p[a] += B[a]; } // 화면을 벗어나면 반대쪽에서
        Quaternion.RotationAxisToRef(f.ax, t * f.w + f.ph, q); S.setAll(f.s); P.set(p[0], p[1], 2.2 + Math.max(0, p[2]));
        Matrix.ComposeToRef(S, q, P, M); M.copyToArray(kinds[i % 3].buf, Math.floor(i / 3) * 16);
      });
      kinds.forEach(k => k.m.thinInstanceBufferUpdated('matrix'));
      engine.beginFrame(); scene.render(); engine.endFrame();
    },
    info: () => `Babylon.js ${Engine.Version}`,
  };
}
