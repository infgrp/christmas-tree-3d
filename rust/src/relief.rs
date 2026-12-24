//! 고해상도 지형: 거친 격자를 매끈하게 늘린 뒤 바위 골과 턱을 새기고,
//! 법선·해그림자·그늘을 텍스처 한 장에 담는다.
use crate::{height_grid, smooth, N, SIZE};

pub const T: usize = 2048; // 텍스처 한 변 (마지막 줄은 앞줄을 되풀이)
const M: usize = T - 1; // 정밀 격자의 점 수
pub const FINE: usize = T / 2; // 정밀 메시의 점 수

static mut FINE_H: Vec<f32> = Vec::new();
static mut MAP: Vec<u8> = Vec::new();

const GRAD: [(f32, f32); 8] = [(1.0, 0.0), (0.7071, 0.7071), (0.0, 1.0), (-0.7071, 0.7071), (-1.0, 0.0), (-0.7071, -0.7071), (0.0, -1.0), (0.7071, -0.7071)];
fn hash(x: i32, y: i32) -> u32 {
    let h = (x as u32).wrapping_mul(0x27d4_eb2d) ^ (y as u32).wrapping_mul(0x1656_67b1);
    let h = (h ^ (h >> 15)).wrapping_mul(0x85eb_ca77);
    h ^ (h >> 13)
}
/// 삼각함수 없는 빠른 기울기 노이즈, 대략 -1..1
pub fn noise(x: f32, y: f32) -> f32 {
    let (xi, yi) = (x.floor(), y.floor());
    let (fx, fy, i, j) = (x - xi, y - yi, xi as i32, yi as i32);
    let g = |a: i32, b: i32| { let (gx, gy) = GRAD[(hash(i + a, j + b) >> 7 & 7) as usize]; gx * (fx - a as f32) + gy * (fy - b as f32) };
    let q = |t: f32| t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    let (u, v) = (q(fx), q(fy));
    let (a, b) = (g(0, 0) * (1.0 - u) + g(1, 0) * u, g(0, 1) * (1.0 - u) + g(1, 1) * u);
    (a * (1.0 - v) + b * v) * 1.5
}
fn crags(mut x: f32, mut y: f32, oct: u32) -> f32 {
    let (mut s, mut a, mut w) = (0.0, 0.5, 1.0f32);
    for _ in 0..oct {
        let n = 1.0 - noise(x, y).abs() * 1.4;
        let n = n * n * w;
        s += n * a;
        w = (n * 1.8).clamp(0.0, 1.0);
        a *= 0.52;
        let nx = 1.62 * x + 1.21 * y;
        y = -1.21 * x + 1.62 * y + 5.3;
        x = nx + 1.7;
    }
    s
}

fn cubic(h: &[f32], gx: f32, gz: f32) -> (f32, f32) {
    let (i, j) = ((gx as i32).clamp(0, N as i32 - 2), (gz as i32).clamp(0, N as i32 - 2));
    let (u, v) = (gx - i as f32, gz - j as f32);
    // B-스플라인: 격자 자국이 남지 않는다
    let w = |t: f32| { let s = 1.0 - t; [s * s * s / 6.0, (3.0 * t * t * t - 6.0 * t * t + 4.0) / 6.0, (3.0 * s * s * s - 6.0 * s * s + 4.0) / 6.0, t * t * t / 6.0] };
    let (wu, wv) = (w(u), w(v));
    let at = |a: i32, b: i32| h[(b.clamp(0, N as i32 - 1) * N as i32 + a.clamp(0, N as i32 - 1)) as usize];
    let mut s = 0.0;
    for b in 0..4 { let mut r = 0.0; for a in 0..4 { r += at(i - 1 + a as i32, j - 1 + b as i32) * wu[a]; } s += r * wv[b]; }
    let cell = SIZE / (N - 1) as f32;
    let (dx, dz) = (at(i + 1, j) - at(i, j), at(i, j + 1) - at(i, j));
    (s, (dx * dx + dz * dz).sqrt() / cell)
}

/// sx, sy, sz: 햇빛(달빛)이 오는 쪽
#[no_mangle]
pub extern "C" fn refine(sx: f32, sy: f32, sz: f32) {
    let src = height_grid();
    let step = SIZE / (M - 1) as f32;
    let mut h = vec![0.0f32; M * M];
    for j in 0..M {
        let z = j as f32 * step - SIZE * 0.5;
        for i in 0..M {
            let x = i as f32 * step - SIZE * 0.5;
            let (mut y, slope) = cubic(src, i as f32 / (M - 1) as f32 * (N - 1) as f32, j as f32 / (M - 1) as f32 * (N - 1) as f32);
            let r = (x * x + z * z).sqrt();
            let away = smooth(95.0, 170.0, r);
            if away > 0.0 && z < 260.0 {
                let steep = smooth(0.80, 1.55, slope) * away;
                let soft = away * (1.0 - steep);
                if steep > 0.01 {
                    let c = crags(x * 0.034 + 3.0, z * 0.034, 6);
                    y += steep * (c - 0.42) * 13.0;
                    // 비스듬히 누운 지층이 만드는 턱: 여기에 눈이 걸린다
                    let s = (y + x * 0.22 - z * 0.10 + 5.0 * noise(x * 0.021, z * 0.021)) * 0.165;
                    let f = s - s.floor();
                    y += steep * (smooth(0.0, 1.0, f) - f) * 3.4;
                }
                y += soft * (noise(x * 0.055, z * 0.055 + 9.0) * 1.0 + noise(x * 0.17, z * 0.12) * 0.28); // 바람이 빚은 눈 물결
            }
            h[j * M + i] = y;
        }
    }
    let l = (sx * sx + sy * sy + sz * sz).sqrt();
    let (sx, sy, sz) = (sx / l, sy / l, sz / l);
    let flat = (sx * sx + sz * sz).sqrt();
    let (dx, dz, rise) = (sx / flat, sz / flat, sy / flat); // 한 걸음 갈 때 햇빛이 오르는 높이
    let near = |x: f32, z: f32| h[(z.clamp(0.0, (M - 1) as f32) as usize) * M + x.clamp(0.0, (M - 1) as f32) as usize];
    // 그늘은 절반 해상도로 셈한다
    let q = T / 2;
    let mut shade = vec![[1.0f32; 2]; q * q];
    for j in 0..q { for i in 0..q {
        let (x, z) = ((i * 2) as f32, (j * 2) as f32);
        if z * step - SIZE * 0.5 > 270.0 { continue; }
        let y = near(x, z);
        let mut sun = 1.0f32;
        let mut d = 3.0f32;
        while d < 190.0 {
            let c = (y + 0.6 + d * step * rise - near(x + dx * d, z + dz * d)) / (d * step);
            sun = sun.min(0.5 + c * 9.0);
            if sun <= 0.0 { sun = 0.0; break; }
            d *= 1.22;
        }
        let mut open = 0.0;
        for &(ax, az) in GRAD.iter() {
            let mut top = 0.0f32;
            for d in [2.0f32, 5.0, 11.0, 24.0, 52.0] { top = top.max((near(x + ax * d, z + az * d) - y) / (d * step)); }
            open += 1.0 - top / (1.0 + top * top).sqrt();
        }
        shade[j * q + i] = [sun, (open / 8.0).powf(1.25)];
    } }
    let mut map = vec![0u8; T * T * 4];
    let mut seed = 1u32;
    for j in 0..T { for i in 0..T {
        let (a, b) = (i.min(M - 1), j.min(M - 1));
        let at = |x: usize, z: usize| h[z.min(M - 1) * M + x.min(M - 1)];
        let n = [at(a.saturating_sub(1), b) - at(a + 1, b), 2.0 * step, at(a, b.saturating_sub(1)) - at(a, b + 1)];
        let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
        seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        let dither = |k: u32| ((seed >> k & 255) as f32) / 256.0; // 완만한 눈밭에 등고선 같은 띠가 생기지 않게
        // 이웃 네 칸을 섞어 그늘의 가장자리를 부드럽게
        let (p, r) = ((i as f32 * 0.5 - 0.25).max(0.0), (j as f32 * 0.5 - 0.25).max(0.0));
        let (p0, r0) = (p as usize, r as usize);
        let (p1, r1, u, v) = ((p0 + 1).min(q - 1), (r0 + 1).min(q - 1), p - p0 as f32, r - r0 as f32);
        let s = |k: usize| (shade[r0 * q + p0][k] * (1.0 - u) + shade[r0 * q + p1][k] * u) * (1.0 - v) + (shade[r1 * q + p0][k] * (1.0 - u) + shade[r1 * q + p1][k] * u) * v;
        map[(j * T + i) * 4..(j * T + i) * 4 + 4].copy_from_slice(&[((n[0] / l * 0.5 + 0.5) * 254.0 + dither(8)) as u8, ((n[2] / l * 0.5 + 0.5) * 254.0 + dither(16)) as u8, (s(0) * 255.0) as u8, (s(1) * 255.0) as u8]);
    } }
    let fine = (0..FINE * FINE).map(|k| h[(k / FINE * 2).min(M - 1) * M + (k % FINE * 2).min(M - 1)]).collect();
    unsafe { FINE_H = fine; MAP = map; }
}
/// 정밀 지형의 높이 (나무를 심을 때 쓴다)
pub fn fine_at(x: f32, z: f32) -> f32 {
    let s = (FINE - 1) as f32;
    let (gx, gz) = (((x / SIZE + 0.5) * s).clamp(0.0, s - 1.001), ((z / SIZE + 0.5) * s).clamp(0.0, s - 1.001));
    let (i, j) = (gx as usize, gz as usize);
    let (u, v) = (gx - i as f32, gz - j as f32);
    let h = unsafe { &FINE_H };
    let at = |a: usize, b: usize| h[b * FINE + a];
    (at(i, j) * (1.0 - u) + at(i + 1, j) * u) * (1.0 - v) + (at(i, j + 1) * (1.0 - u) + at(i + 1, j + 1) * u) * v
}
#[no_mangle]
pub extern "C" fn fine_n() -> usize { FINE }
#[no_mangle]
pub extern "C" fn fine_ptr() -> *const f32 { unsafe { FINE_H.as_ptr() } }
#[no_mangle]
pub extern "C" fn relief_n() -> usize { T }
#[no_mangle]
pub extern "C" fn relief_ptr() -> *const u8 { unsafe { MAP.as_ptr() } }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fine_terrain_follows_the_coarse_one() {
        crate::build_terrain(2000);
        let t = std::time::Instant::now();
        refine(-62.0, 92.0, 66.0);
        println!("정밀 지형 {:?}", t.elapsed());
        let (mut worst_flat, mut worst) = (0.0f32, 0.0f32);
        for k in 0..4000 {
            let (x, z) = ((k % 63) as f32 * 14.0 - 430.0, (k / 63) as f32 * 10.0 - 430.0);
            let d = (fine_at(x, z) - crate::height_at(x, z)).abs();
            if (x * x + z * z).sqrt() < 90.0 { worst_flat = worst_flat.max(d); } else { worst = worst.max(d); }
        }
        assert!(worst_flat < 0.35, "마당이 달라졌다: {worst_flat}");
        assert!(worst < 14.0, "산이 너무 달라졌다: {worst}");
        let map = unsafe { &MAP };
        let c = (T / 2 * T + T / 2) * 4; // 마당 한가운데: 위를 보고, 그늘지지 않는다
        assert!((map[c] as i32 - 127).abs() < 16 && (map[c + 1] as i32 - 127).abs() < 16 && map[c + 3] > 200, "{:?}", &map[c..c + 4]);
        assert!(map.chunks(4).any(|p| p[2] < 40), "산그늘이 없다");
    }
}
