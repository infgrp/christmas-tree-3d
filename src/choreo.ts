// TypeScript: 산타의 이륙·비행·착륙과 카메라 도입부 안무
import * as THREE from 'three';
import gsap from 'gsap';

interface Leg { hip: THREE.Object3D; knee: THREE.Object3D }
interface Deer { root: THREE.Object3D; legs: Leg[]; head: THREE.Object3D; phase: number }
interface Santa { elbowL: THREE.Object3D; elbowR: THREE.Object3D; kneeL: THREE.Object3D; kneeR: THREE.Object3D; root: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; head: THREE.Object3D; body: THREE.Object3D }
interface Rig { root: THREE.Group; santa: Santa; deer: Deer[] }
type Spark = (p: THREE.Vector3, v: THREE.Vector3) => void;
type State = 'rest' | 'boarding' | 'flying' | 'landing';

const STAND = { x: 5.1, y: 0, z: -3.3, ry: Math.PI - .3 };
const SEAT = { x: .95, y: .42, z: 0, ry: Math.PI / 2 };
const ROUTE: [number, number, number][] = [
  [-1, 4, 44], [-25, 13, 36], [-41, 21, 6], [-31, 29, -29], [4, 36, -42], [35, 42, -20], [36, 47, 15], [10, 52, 38],
  [-22, 50, 31], [-37, 44, -2], [-22, 36, -33], [18, 27, -44], [46, 17, -14], [50, 7, 22], [36, .8, 33],
];
const ease = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Choreo {
  state: State = 'rest';
  private u = 0;
  private gallop = 0;
  private hop = { k: 0 };                    // 0 서 있음 → 1 썰매에 앉음
  private readonly curve: THREE.CatmullRomCurve3;
  private readonly home: THREE.Vector3;
  private readonly homeQ: THREE.Quaternion;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();

  constructor(private readonly rig: Rig, private readonly spark: Spark, private readonly onState: (s: State) => void) {
    this.home = rig.root.position.clone();
    this.homeQ = rig.root.quaternion.clone();
    this.curve = new THREE.CatmullRomCurve3([this.home, ...ROUTE.map(p => new THREE.Vector3(...p))], true, 'centripetal');
    this.curve.arcLengthDivisions = 600;
  }

  private go(s: State): void { this.state = s; this.onState(s); }

  fly(seconds = 27): void {
    if (this.state !== 'rest') return;
    this.go('boarding');
    gsap.timeline()
      .to(this.hop, { k: 1, duration: 1.5, ease: 'power2.inOut' })
      .to(this, { gallop: 1, duration: .8 } as gsap.TweenVars, '-=.3')
      .add(() => this.go('flying'))
      .fromTo(this, { u: 0 } as gsap.TweenVars, { u: 1, duration: seconds, ease: 'sine.inOut' } as gsap.TweenVars)
      .add(() => { this.u = 0; this.go('landing'); })
      .to(this, { gallop: 0, duration: .8 } as gsap.TweenVars)
      .to(this.hop, { k: 0, duration: 1.4, ease: 'power2.inOut' })
      .add(() => this.go('rest'));
  }

  statue = false;
  update(t: number, dt: number): void {
    const { root, santa: s, deer } = this.rig, k = this.hop.k, sit = ease(.35, 1, k);
    // 산타: 옆에 서서 손을 흔들다가, 폴짝 뛰어 썰매에 앉는다
    s.root.position.set(
      THREE.MathUtils.lerp(STAND.x, SEAT.x, k),
      THREE.MathUtils.lerp(STAND.y, SEAT.y, k) + Math.sin(k * Math.PI) * 3.2,
      THREE.MathUtils.lerp(STAND.z, SEAT.z, k));
    s.root.rotation.y = THREE.MathUtils.lerp(STAND.ry, SEAT.ry, k);
    const breathe = Math.sin(t * 1.9);
    s.body.scale.set(1 + breathe * .008, 1 + breathe * .006, 1 + breathe * .012);
    s.legL.rotation.x = s.legR.rotation.x = -1.45 * sit;
    s.kneeL.rotation.x = s.kneeR.rotation.x = 1.25 * sit;
    const wave = Math.sin(t * 5.2);
    s.elbowR.rotation.set(-.55 * sit, 0, (.55 + wave * .28) * (1 - sit));
    s.elbowL.rotation.set(THREE.MathUtils.lerp(-.35, -.55, sit), 0, .12 * (1 - sit));
    s.armR.rotation.set(-1.15 * sit, 0, THREE.MathUtils.lerp(1.95 + wave * .1, .12, sit));
    s.armL.rotation.set(THREE.MathUtils.lerp(-.12, -1.15, sit), 0, THREE.MathUtils.lerp(-.38, -.12, sit));
    s.head.rotation.set(-.05 + breathe * .02, Math.sin(t * .6) * .16 * (1 - sit), wave * .025 * (1 - sit));

    if (!this.statue) deer.forEach((d, i) => { // 가까이 볼 때는 사슴도 원판에 그려 두므로 가만히 선다
      const g = this.gallop, w = t * 9.5 + d.phase;
      d.legs.forEach((l, j) => {
        const f = j < 2 ? 0 : Math.PI * .85, side = j % 2 ? .5 : 0;
        l.hip.rotation.z = g * (Math.sin(w + f + side) * .75 + (j < 2 ? .25 : -.2));
        l.knee.rotation.z = -g * Math.max(0, Math.cos(w + f + side)) * 1.1;
      });
      const paw = i === 3 && g < .1 ? Math.max(0, Math.sin(t * .7)) ** 12 : 0;   // 루돌프는 가끔 발을 구른다
      d.legs[0].hip.rotation.z += paw * .6; d.legs[0].knee.rotation.z -= paw * 1.1;
      d.root.position.y = g * Math.sin(w) * .16;
      d.head.rotation.z = Math.sin(t * .9 + d.phase * 2) * .07 + g * Math.sin(w + 1) * .06;
      d.head.rotation.y = Math.sin(t * .45 + d.phase * 3) * .2 * (1 - g);
    });

    if (this.state === 'flying') {
      const u = this.u % 1, x = this.curve.getTangentAt(u).normalize();
      this.curve.getPointAt(u, root.position);
      const ahead = this.curve.getTangentAt((u + .012) % 1), turn = x.x * ahead.z - x.z * ahead.x;
      const up = this.v.set(0, 1, 0).add(new THREE.Vector3(-x.z, 0, x.x).multiplyScalar(turn * 2));
      const z = new THREE.Vector3().crossVectors(x, up).normalize(), y = new THREE.Vector3().crossVectors(z, x);
      this.q.setFromRotationMatrix(this.m.makeBasis(x, y, z));
      root.quaternion.slerpQuaternions(this.homeQ, this.q, ease(0, .05, u) * (1 - ease(.95, 1, u)));
      root.position.y += Math.sin(t * 2.4) * .3 * ease(.03, .1, u) * (1 - ease(.9, .97, u));
      root.updateMatrixWorld();
      for (let n = Math.ceil(dt * 420); n--;) {
        const p = new THREE.Vector3(-4 + Math.random() * 2, .2 + Math.random() * 2.4, (Math.random() - .5) * 3).applyMatrix4(root.matrixWorld);
        this.spark(p, new THREE.Vector3((Math.random() - .5) * 1.8, (Math.random() - .3) * 1.4, (Math.random() - .5) * 1.8));
      }
    } else { root.position.copy(this.home); root.quaternion.copy(this.homeQ); }
  }
}

/** 썰매 곁의 낮은 시점에서 별까지 훑고 전체 모습으로 물러나는 도입부 */
export function intro(camera: THREE.PerspectiveCamera, target: THREE.Vector3, hero: { pos: THREE.Vector3; look: THREE.Vector3 }, done: () => void): gsap.core.Timeline {
  const a = { pos: new THREE.Vector3(3, 4.2, 57), look: new THREE.Vector3(12, 3.6, 37) };
  camera.position.copy(a.pos); target.copy(a.look);
  return gsap.timeline({ onComplete: done })
    .to(camera.position, { x: -7, y: 6, z: 62, duration: 4.2, ease: 'sine.inOut' }, .5)
    .to(target, { x: 0, y: 46, z: 0, duration: 4.4, ease: 'sine.inOut' }, 1.0)
    .to(camera.position, { x: hero.pos.x, y: hero.pos.y, z: hero.pos.z, duration: 4.2, ease: 'power2.inOut' }, 4.9)
    .to(target, { x: hero.look.x, y: hero.look.y, z: hero.look.z, duration: 4.2, ease: 'power2.inOut' }, 5.0);
}
