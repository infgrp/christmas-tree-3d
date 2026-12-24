// AssemblyScript: 트리 꼬마전구 수천 개의 색과 밝기를 프레임마다 계산한다.
const MAX: i32 = 9000;
const IN: usize = memory.data(MAX * 16);  // 높이(0..1), 각도, 난수, 색 번호
const OUT: usize = memory.data(MAX * 12); // r g b

export function inPtr(): usize { return IN; }
export function outPtr(): usize { return OUT; }

// @ts-ignore: decorator
@inline function fract(x: f32): f32 { return x - floorf(x); }
// @ts-ignore: decorator
@inline function floorf(x: f32): f32 { return Mathf.floor(x); }
// @ts-ignore: decorator
@inline function tri(x: f32): f32 { return Mathf.abs(fract(x) * 2.0 - 1.0); }
// @ts-ignore: decorator
@inline function clamp01(x: f32): f32 { return Mathf.min(1.0, Mathf.max(0.0, x)); }
// @ts-ignore: decorator
@inline function hue(h: f32, k: f32): f32 { return clamp01(Mathf.abs(fract(h + k) * 6.0 - 3.0) - 1.0); }

// 고전적인 전구 색: 노랑, 빨강, 초록, 파랑, 분홍, 흰빛
const PAL: StaticArray<f32> = [
  1.0, 0.66, 0.2,   1.0, 0.1, 0.07,   0.12, 0.95, 0.25,
  0.12, 0.42, 1.0,  1.0, 0.22, 0.62,  1.0, 0.88, 0.66,
];

export function update(n: i32, t: f32, mode: i32): void {
  for (let i = 0; i < n; i++) {
    const p = IN + (<usize>i << 4);
    const h = load<f32>(p), a = load<f32>(p, 4), r = load<f32>(p, 8);
    const c = <i32>load<f32>(p, 12);
    let R: f32 = PAL[c * 3], G: f32 = PAL[c * 3 + 1], B: f32 = PAL[c * 3 + 2];
    let k: f32 = 1.0;
    const tw = tri(t * (0.25 + r * 0.5) + r * 17.0); // 저마다 다른 깜빡임
    if (mode == 0) {            // 색색 반짝임
      k = 0.35 + 1.5 * tw * tw;
    } else if (mode == 1) {     // 나선으로 감아 오르는 빛
      const s = tri(a * 0.31831 + h * 3.0 - t * 0.32);
      k = 0.18 + 2.1 * s * s * s;
    } else if (mode == 2) {     // 무지개 물결
      const u = h * 1.1 + a * 0.0796 - t * 0.12;
      R = hue(u, 0.0); G = hue(u, 0.6667); B = hue(u, 0.3333);
      k = 0.6 + 0.9 * tw;
    } else if (mode == 3) {     // 황금빛
      R = 1.0; G = 0.62 + 0.16 * r; B = 0.2 + 0.22 * r;
      k = 0.4 + 1.5 * tw * tw;
    } else {                    // 얼음빛에 쏟아지는 별똥
      R = 0.42 + 0.4 * r; G = 0.7 + 0.2 * r; B = 1.0;
      const s = fract(h + t * 0.3 + floorf(a * 3.8197) * 0.377);
      k = 0.28 + 2.4 * s * s * s * s * s * s;
    }
    const o = OUT + <usize>i * 12;
    store<f32>(o, R * k); store<f32>(o, G * k, 4); store<f32>(o, B * k, 8);
  }
}
