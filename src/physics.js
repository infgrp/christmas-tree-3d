// Rapier (Rust로 만든 물리 엔진): 하늘에서 떨어진 선물이 트리에 부딪혀 굴러 내려 쌓인다
import * as THREE from 'three';
import { Gifts } from './figures.js';
import { TREE } from './tree.js';
import { rng } from './util.js';

export async function makePhysics(heightAt, piles, onSettle, max = 90) {
  const R = (await import('@dimforge/rapier3d-compat')).default; await R.init();
  const world = new R.World({ x: 0, y: -22, z: 0 }), n = 56, size = 170, H = new Float32Array((n + 1) ** 2);
  for (let c = 0; c <= n; c++) for (let r = 0; r <= n; r++) H[c * (n + 1) + r] = heightAt((c / n - .5) * size, (r / n - .5) * size);
  world.createCollider(R.ColliderDesc.heightfield(n, n, H, { x: size, y: 1, z: size }).setFriction(1.1));
  world.createCollider(R.ColliderDesc.cone(TREE.h / 2, TREE.r * .93).setTranslation(0, TREE.base + TREE.h / 2, 0).setRestitution(.35).setFriction(.25));
  for (const p of piles) world.createCollider(R.ColliderDesc.cuboid(p.s[0] / 2, p.s[1] / 2, p.s[2] / 2).setTranslation(...p.p).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw, 0))));
  const gifts = new Gifts(max, 21), items = [], rnd = rng(Date.now() & 0xffff); let acc = 0, next = 0;
  let moving = false; const pos = new THREE.Vector3(), q = new THREE.Quaternion();
  return {
    mesh: gifts.mesh, count: () => items.length, world,
    drop(k = 12) {
      moving = true; gifts.mesh.castShadow = false;
      for (let i = 0; i < k; i++) setTimeout(() => {
        const s = [1.3 + rnd() * 1.3, 1.1 + rnd() * 1.2, 1.3 + rnd() * 1.3], a = Math.PI / 2 + (rnd() - .5) * 3.4, d = 5 + rnd() * 20; let it;
        if (items.length < max) {
          const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setAngularDamping(.4)); body.col = world.createCollider(R.ColliderDesc.cuboid(s[0] / 2, s[1] / 2, s[2] / 2).setRestitution(.3).setFriction(.8), body);
          it = { body, i: gifts.add([0, -99, 0], s), s: new THREE.Vector3(...s) }; items.push(it);
        } else it = items[next++ % max];
        it.body.setTranslation({ x: Math.cos(a) * d, y: 62 + rnd() * 14, z: Math.sin(a) * d }, true); it.body.setLinvel({ x: 0, y: -8, z: 0 }, true); it.body.setAngvel({ x: rnd() * 6 - 3, y: rnd() * 6 - 3, z: rnd() * 6 - 3 }, true);
      }, i * 110);
    },
    step(dt) {
      if (!items.length) return; acc = Math.min(acc + dt, .06);
      while (acc >= 1 / 60) { world.step(); acc -= 1 / 60; }
      let awake = 0;
      for (const it of items) if (!it.body.isSleeping()) { awake++; const p = it.body.translation(), r = it.body.rotation(); gifts.set(it.i, pos.set(p.x, p.y, p.z), q.set(r.x, r.y, r.z, r.w), it.s); }
      if (moving && !awake) { moving = false; gifts.mesh.castShadow = true; onSettle(); } // 다 멈춘 뒤에 그림자를 굳힌다
    },
  };
}
