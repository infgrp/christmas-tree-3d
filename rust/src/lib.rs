//! 겨울 산의 계산을 맡는 Rust 모듈 (WebAssembly).
//!  1) 산등성이 지형: 능선 노이즈 + 물방울 침식
//!  2) 침엽수 숲 배치: 경사와 고도를 보고 심는다
//!  3) 눈보라: 눈송이 수만 개의 바람·낙하·착지를 프레임마다 계산
//!  4) 글자 윤곽선 따기, 5) 산타와 순록을 빚는 조각 엔진(sculpt.rs)
#![allow(static_mut_refs)]

mod relief;
mod sculpt;

pub fn height_grid() -> &'static [f32] { unsafe { &HEIGHT } }

const N: usize = 512; // 지형 격자 한 변
const SIZE: f32 = 1100.0; // 지형 한 변의 길이
const MAX_FLAKES: usize = 60_000;
const MAX_TREES: usize = 7_000;
const BOX: [f32; 3] = [190.0, 105.0, 190.0]; // 눈이 내리는 상자

static mut HEIGHT: [f32; N * N] = [0.0; N * N];
static mut FLAKES: [f32; MAX_FLAKES * 4] = [0.0; MAX_FLAKES * 4]; // x y z 크기
static mut DRIFT: [f32; MAX_FLAKES * 2] = [0.0; MAX_FLAKES * 2]; // 낙하 속도, 위상
static mut TREES: [f32; MAX_TREES * 6] = [0.0; MAX_TREES * 6]; // x y z 크기 회전 색조
static mut RNG: u32 = 0x2512_2025;

fn rnd() -> f32 {
    unsafe {
        RNG ^= RNG << 13;
        RNG ^= RNG >> 17;
        RNG ^= RNG << 5;
        (RNG >> 8) as f32 / 16_777_216.0
    }
}

fn smooth(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

fn hash(x: i32, y: i32) -> f32 {
    let mut h = (x as u32).wrapping_mul(0x27d4_eb2d) ^ (y as u32).wrapping_mul(0x1656_67b1);
    h = (h ^ (h >> 15)).wrapping_mul(0x85eb_ca77);
    h = (h ^ (h >> 13)).wrapping_mul(0xc2b2_ae3d);
    (h ^ (h >> 16)) as f32 / u32::MAX as f32 * std::f32::consts::TAU
}

/// 기울기 노이즈, 대략 -1..1
fn noise(x: f32, y: f32) -> f32 {
    let (xi, yi) = (x.floor(), y.floor());
    let (fx, fy) = (x - xi, y - yi);
    let g = |ix: i32, iy: i32, dx: f32, dy: f32| {
        let a = hash(ix, iy);
        a.cos() * dx + a.sin() * dy
    };
    let (i, j) = (xi as i32, yi as i32);
    let q = |t: f32| t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    let (u, v) = (q(fx), q(fy));
    let a = g(i, j, fx, fy) * (1.0 - u) + g(i + 1, j, fx - 1.0, fy) * u;
    let b = g(i, j + 1, fx, fy - 1.0) * (1.0 - u) + g(i + 1, j + 1, fx - 1.0, fy - 1.0) * u;
    (a * (1.0 - v) + b * v) * 1.5
}

fn fbm(mut x: f32, mut y: f32, oct: u32) -> f32 {
    let (mut s, mut a) = (0.0, 0.5);
    for _ in 0..oct {
        s += a * noise(x, y);
        let nx = 1.6 * x + 1.2 * y;
        y = -1.2 * x + 1.6 * y + 7.3;
        x = nx + 3.1;
        a *= 0.5;
    }
    s
}

/// 날카로운 능선을 만드는 다중 프랙털
fn ridged(mut x: f32, mut y: f32) -> f32 {
    let (mut s, mut a, mut w) = (0.0, 0.55, 1.0);
    for _ in 0..7 {
        let n = (1.0 - noise(x, y).abs()).max(0.0);
        let n = n * n * w;
        s += n * a;
        w = (n * 1.7).clamp(0.0, 1.0);
        a *= 0.48;
        let nx = 1.6 * x + 1.2 * y;
        y = -1.2 * x + 1.6 * y - 2.7;
        x = nx + 5.9;
    }
    s
}

fn raw_height(x: f32, z: f32) -> f32 {
    let r = (x * x + z * z).sqrt();
    let wx = x + 38.0 * fbm(x * 0.006, z * 0.006 + 9.0, 3);
    let wz = z + 38.0 * fbm(x * 0.006 + 31.0, z * 0.006, 3);
    let mask = smooth(105.0, 390.0, r);
    let front = 1.0 - 0.6 * smooth(-60.0, 260.0, z); // 카메라 쪽은 낮게
    let ridge = ridged(wx * 0.0046 + 4.2, wz * 0.0046 + 1.7);
    let roll = fbm(x * 0.013, z * 0.013, 4) * 15.0 * smooth(55.0, 170.0, r);
    let dunes = fbm(x * 0.045, z * 0.045, 3) * 1.1 * smooth(16.0, 60.0, r);
    let mound = 2.4 * (-(r / 19.0).powi(2)).exp(); // 트리 밑 눈 둔덕
    roll + dunes + mound + mask * front * (14.0 + 168.0 * ridge.powf(1.25))
}

unsafe fn sample(gx: f32, gy: f32) -> (f32, f32, f32) {
    let gx = gx.clamp(0.0, N as f32 - 1.002);
    let gy = gy.clamp(0.0, N as f32 - 1.002);
    let (i, j) = (gx as usize, gy as usize);
    let (u, v) = (gx - i as f32, gy - j as f32);
    let k = j * N + i;
    let (a, b, c, d) = (HEIGHT[k], HEIGHT[k + 1], HEIGHT[k + N], HEIGHT[k + N + 1]);
    (
        (a * (1.0 - u) + b * u) * (1.0 - v) + (c * (1.0 - u) + d * u) * v,
        (b - a) * (1.0 - v) + (d - c) * v,
        (c - a) * (1.0 - u) + (d - b) * u,
    )
}

/// 물방울을 굴려 골짜기를 깎고 흙(눈)을 쌓는다
unsafe fn erode(drops: u32) {
    for _ in 0..drops {
        let (mut x, mut y) = (rnd() * (N as f32 - 3.0) + 1.0, rnd() * (N as f32 - 3.0) + 1.0);
        let (mut dx, mut dy, mut speed, mut water, mut load) = (0.0f32, 0.0f32, 1.0f32, 1.0f32, 0.0f32);
        for _ in 0..42 {
            let (h, gx, gy) = sample(x, y);
            dx = dx * 0.08 - gx * 0.92;
            dy = dy * 0.08 - gy * 0.92;
            let l = (dx * dx + dy * dy).sqrt();
            if l < 1e-4 { break; }
            dx /= l;
            dy /= l;
            let (nx, ny) = (x + dx, y + dy);
            if nx < 1.0 || ny < 1.0 || nx > N as f32 - 3.0 || ny > N as f32 - 3.0 { break; }
            let dh = sample(nx, ny).0 - h;
            let cap = (-dh).max(0.02) * speed * water * 1.6;
            let (i, j) = (x as usize, y as usize);
            let (u, v) = (x - i as f32, y - j as f32);
            let w = [(1.0 - u) * (1.0 - v), u * (1.0 - v), (1.0 - u) * v, u * v];
            let k = [j * N + i, j * N + i + 1, (j + 1) * N + i, (j + 1) * N + i + 1];
            let (cx, cy) = ((x / (N - 1) as f32 - 0.5) * SIZE, (y / (N - 1) as f32 - 0.5) * SIZE);
            let m = smooth(110.0, 190.0, (cx * cx + cy * cy).sqrt());
            if load > cap || dh > 0.0 {
                let dep = if dh > 0.0 { dh.min(load) } else { (load - cap) * 0.3 };
                load -= dep;
                for q in 0..4 { HEIGHT[k[q]] += dep * w[q] * m; }
            } else {
                let er = ((cap - load) * 0.3).min(-dh);
                load += er;
                for q in 0..4 { HEIGHT[k[q]] -= er * w[q] * m; }
            }
            speed = (speed * speed - dh * 0.4).max(0.05).sqrt().min(5.0);
            water *= 0.97;
            x = nx;
            y = ny;
        }
    }
}

#[no_mangle]
pub extern "C" fn grid_n() -> usize { N }
#[no_mangle]
pub extern "C" fn grid_size() -> f32 { SIZE }
#[no_mangle]
pub extern "C" fn height_ptr() -> *const f32 { unsafe { HEIGHT.as_ptr() } }
#[no_mangle]
pub extern "C" fn flakes_ptr() -> *const f32 { unsafe { FLAKES.as_ptr() } }
#[no_mangle]
pub extern "C" fn trees_ptr() -> *const f32 { unsafe { TREES.as_ptr() } }

#[no_mangle]
pub extern "C" fn height_at(x: f32, z: f32) -> f32 {
    let s = (N - 1) as f32;
    unsafe { sample((x / SIZE + 0.5) * s, (z / SIZE + 0.5) * s).0 }
}

#[no_mangle]
pub extern "C" fn build_terrain(drops: u32) {
    unsafe {
        for j in 0..N {
            for i in 0..N {
                let x = (i as f32 / (N - 1) as f32 - 0.5) * SIZE;
                let z = (j as f32 / (N - 1) as f32 - 0.5) * SIZE;
                HEIGHT[j * N + i] = raw_height(x, z);
            }
        }
        erode(drops);
        // 쌓인 눈처럼 한 번 부드럽게 (가파른 능선은 살린다)
        for j in 1..N - 1 {
            for i in 1..N - 1 {
                let k = j * N + i;
                let avg = (HEIGHT[k - 1] + HEIGHT[k + 1] + HEIGHT[k - N] + HEIGHT[k + N]) * 0.25;
                let d = avg - HEIGHT[k];
                HEIGHT[k] += d * if d > 0.0 { 0.7 } else { 0.3 };
            }
        }
    }
}

/// 숲을 심고 나무 수를 돌려준다
#[no_mangle]
pub extern "C" fn plant_forest() -> usize {
    let step = 9.2f32;
    let half = (SIZE * 0.47 / step) as i32;
    let mut n = 0;
    for j in -half..=half {
        for i in -half..=half {
            let x = (i as f32 + rnd() * 0.95) * step;
            let z = (j as f32 + rnd() * 0.95) * step;
            let r = (x * x + z * z).sqrt();
            // 뒤쪽은 트리 가까이까지, 카메라가 도는 앞쪽은 멀리서부터
            let inner = 62.0 + 58.0 * smooth(-45.0, 5.0, z);
            if r < inner + 9.0 * noise(x * 0.05, z * 0.05) { continue; }
            let y = relief::fine_at(x, z);
            let sx = height_at(x + 3.0, z) - height_at(x - 3.0, z);
            let sz = height_at(x, z + 3.0) - height_at(x, z - 3.0);
            let slope = (sx * sx + sz * sz).sqrt() / 6.0;
            let line = 92.0 + 30.0 * noise(x * 0.012, z * 0.012);
            let dens = 0.62 + 0.75 * fbm(x * 0.011 + 50.0, z * 0.011, 3) - 0.35 * smooth(40.0, 120.0, y);
            if slope > 0.95 || y > line || rnd() > dens { continue; }
            if n >= MAX_TREES { return n; }
            let size = (11.0 + 13.0 * rnd() * rnd() + 4.0 * rnd()) * (1.0 - 0.4 * smooth(50.0, 120.0, y));
            unsafe {
                TREES[n * 6..n * 6 + 6].copy_from_slice(&[x, y - 0.4, z, size, rnd() * 6.283, rnd()]);
            }
            n += 1;
        }
    }
    n
}

#[no_mangle]
pub extern "C" fn init_snow(cx: f32, cy: f32, cz: f32) {
    for i in 0..MAX_FLAKES {
        let big = rnd();
        unsafe {
            FLAKES[i * 4] = cx + (rnd() - 0.5) * BOX[0];
            FLAKES[i * 4 + 1] = cy + (rnd() - 0.5) * BOX[1];
            FLAKES[i * 4 + 2] = cz + (rnd() - 0.5) * BOX[2];
            FLAKES[i * 4 + 3] = 0.12 + 0.3 * big * big;
            DRIFT[i * 2] = 3.4 + 3.6 * big + rnd();
            DRIFT[i * 2 + 1] = rnd() * 6.283;
        }
    }
}

/// 빠른 사인 근사 (눈송이마다 여러 번 쓰므로)
#[inline(always)]
fn fsin(x: f32) -> f32 {
    let t = x * 0.159_154_94;
    let t = t - (t + 0.5).floor();
    let y = t * (8.0 - 16.0 * t.abs());
    y * (0.775 + 0.225 * y.abs())
}

/// 눈보라 한 걸음. (cx,cy,cz)는 눈 상자의 중심, tree_h/tree_r 은 트리 크기
#[no_mangle]
pub extern "C" fn step_snow(count: usize, dt: f32, t: f32, wind: f32, cx: f32, cy: f32, cz: f32, tree_h: f32, tree_r: f32) {
    let gust = wind * (1.0 + 0.6 * fsin(t * 0.23) + 0.35 * fsin(t * 0.61 + 1.0));
    let c = [cx, cy, cz];
    unsafe {
        for i in 0..count.min(MAX_FLAKES) {
            let p = &mut FLAKES[i * 4..i * 4 + 3];
            let (fall, ph) = (DRIFT[i * 2], DRIFT[i * 2 + 1]);
            let sx = fsin(p[1] * 0.07 + p[2] * 0.045 + t * 0.7);
            let sz = fsin(p[0] * 0.05 - p[1] * 0.06 + t * 0.55);
            p[0] += dt * (gust * (2.6 + sx * 1.8) + 1.5 * fsin(t * 1.7 + ph));
            p[1] -= dt * fall * (1.0 + 0.25 * sx * sz);
            p[2] += dt * (gust * (0.6 + sz * 1.6) + 1.5 * fsin(t * 1.4 + ph * 1.7));
            for a in 0..3 {
                let h = BOX[a] * 0.5;
                if p[a] < c[a] - h { p[a] += BOX[a]; } else if p[a] > c[a] + h { p[a] -= BOX[a]; }
                if (p[a] - c[a]).abs() > h { p[a] = c[a] + (rnd() - 0.5) * BOX[a]; }
            }
            // 땅이나 트리에 닿으면 하늘에서 다시 내린다
            let r2 = p[0] * p[0] + p[2] * p[2];
            let cone = tree_r * (1.0 - p[1] / tree_h).max(0.0);
            if r2 < cone * cone || (p[1] < 70.0 && p[1] < height_at(p[0], p[2])) {
                p[0] = cx + (rnd() - 0.5) * BOX[0];
                p[1] = cy + BOX[1] * (0.5 - 0.08 * rnd());
                p[2] = cz + (rnd() - 0.5) * BOX[2];
            }
        }
    }
}

/* ---------- 글자 윤곽선: 캔버스에 그린 글자를 입체로 세우기 위한 벡터로 ---------- */

pub const GLYPH: usize = 384; // 글자를 그리는 캔버스 한 변의 최대 크기
const MAX_POINTS: usize = 16_384;
static mut MASK: [u8; GLYPH * GLYPH] = [0; GLYPH * GLYPH];
static mut OUTLINE: [f32; MAX_POINTS * 2] = [0.0; MAX_POINTS * 2];
static mut LOOPS: [u32; 512] = [0; 512];

#[no_mangle]
pub extern "C" fn glyph_size() -> usize { GLYPH }
#[no_mangle]
pub extern "C" fn mask_ptr() -> *const u8 { unsafe { MASK.as_ptr() } }
#[no_mangle]
pub extern "C" fn outline_ptr() -> *const f32 { unsafe { OUTLINE.as_ptr() } }
#[no_mangle]
pub extern "C" fn loops_ptr() -> *const u32 { unsafe { LOOPS.as_ptr() } }

/// 마칭 스퀘어로 윤곽을 잇고 더글러스-포이커로 점을 줄인다.
/// 고리 수를 돌려주고, 고리마다 점 개수는 LOOPS, 좌표는 OUTLINE에 차례로 담는다.
/// 바깥 고리와 구멍은 도는 방향이 서로 반대다.
#[no_mangle]
pub extern "C" fn trace_glyph(w: usize, h: usize, soften: usize, tolerance: f32) -> usize {
    if w < 2 || h < 2 || w > GLYPH || h > GLYPH { return 0; }
    let mut mask = unsafe { MASK[..w * h].to_vec() };
    for _ in 0..3 { blur(&mut mask, w, h, soften); } // 상자 흐림 세 번 = 가우스 흐림. 뾰족한 모서리가 둥글어진다
    let (loops, pts) = trace(&mask, w, h, tolerance);
    let mut k = 0;
    unsafe {
        for (i, p) in pts.iter().enumerate() {
            OUTLINE[i * 2] = p.0;
            OUTLINE[i * 2 + 1] = p.1;
        }
        for n in &loops { LOOPS[k] = *n as u32; k += 1; }
    }
    k
}

type P = (f32, f32);

fn blur(m: &mut [u8], w: usize, h: usize, r: usize) {
    if r == 0 { return; }
    let mut line = |start: usize, step: usize, n: usize| {
        let src: Vec<u32> = (0..n).map(|i| m[start + i * step] as u32).collect();
        let mut sum: u32 = src[..r.min(n)].iter().sum();
        let size = 2 * r as u32 + 1;
        for i in 0..n {
            if i + r < n { sum += src[i + r]; }
            if i > r { sum -= src[i - r - 1]; }
            m[start + i * step] = ((sum + size / 2) / size) as u8;
        }
    };
    for y in 0..h { line(y * w, 1, w); }
    for x in 0..w { line(x, w, h); }
}

fn trace(mask: &[u8], w: usize, h: usize, tolerance: f32) -> (Vec<usize>, Vec<P>) {
    const ISO: f32 = 127.5;
    let at = |x: usize, y: usize| if x == 0 || y == 0 || x == w - 1 || y == h - 1 { 0.0 } else { mask[y * w + x] as f32 };
    // 격자 변마다 번호: 가로 변 2k, 세로 변 2k+1
    let mut next = vec![u32::MAX; w * h * 2];
    for y in 0..h - 1 {
        for x in 0..w - 1 {
            let c = (at(x, y) > ISO) as u8 | ((at(x + 1, y) > ISO) as u8) << 1 | ((at(x + 1, y + 1) > ISO) as u8) << 2 | ((at(x, y + 1) > ISO) as u8) << 3;
            if c == 0 || c == 15 { continue; }
            let k = y * w + x;
            let (t, r, b, l) = (2 * k, 2 * (k + 1) + 1, 2 * (k + w), 2 * k + 1);
            let mut go = |from: usize, to: usize| next[from] = to as u32;
            match c { // 언제나 글자 안쪽을 왼쪽에 두고 걷는다
                1 => go(l, t), 2 => go(t, r), 4 => go(r, b), 8 => go(b, l),
                3 => go(l, r), 6 => go(t, b), 12 => go(r, l), 9 => go(b, t),
                5 => { go(l, t); go(r, b) }
                10 => { go(t, r); go(b, l) }
                14 => go(t, l), 13 => go(r, t), 11 => go(b, r), _ => go(l, b),
            }
        }
    }
    let point = |e: usize| -> P {
        let (x, y) = (e / 2 % w, e / 2 / w);
        let a = at(x, y);
        if e % 2 == 0 { (x as f32 + (ISO - a) / (at(x + 1, y) - a), y as f32) } else { (x as f32, y as f32 + (ISO - a) / (at(x, y + 1) - a)) }
    };
    let (mut loops, mut out) = (Vec::new(), Vec::new());
    for s in 0..next.len() {
        if next[s] == u32::MAX { continue; }
        let (mut ring, mut e) = (Vec::new(), s);
        while next[e] != u32::MAX {
            ring.push(point(e));
            let n = next[e] as usize;
            next[e] = u32::MAX;
            e = n;
        }
        let area: f32 = (0..ring.len()).map(|i| { let (a, b) = (ring[i], ring[(i + 1) % ring.len()]); a.0 * b.1 - b.0 * a.1 }).sum::<f32>() * 0.5;
        if area.abs() < 12.0 { continue; } // 티끌은 버린다
        let slim = simplify(&ring, tolerance);
        if slim.len() < 3 || loops.len() >= 512 || out.len() + slim.len() > MAX_POINTS { continue; }
        loops.push(slim.len());
        out.extend(slim);
    }
    (loops, out)
}

fn simplify(ring: &[P], tol: f32) -> Vec<P> {
    let n = ring.len();
    let d2 = |a: P, b: P| (a.0 - b.0).powi(2) + (a.1 - b.1).powi(2);
    let far = |from: usize| (0..n).max_by(|&i, &j| d2(ring[i], ring[from]).total_cmp(&d2(ring[j], ring[from]))).unwrap();
    let a = far(0); // 고리를 가장 먼 두 점에서 끊는다
    let b = far(a);
    let (a, b) = (a.min(b), a.max(b));
    let mut keep = vec![false; n];
    keep[a] = true;
    keep[b] = true;
    let mut stack = vec![(a, b), (b, a + n)];
    while let Some((i, j)) = stack.pop() {
        if j <= i + 1 { continue; }
        let (p, q) = (ring[i % n], ring[j % n]);
        let len = d2(p, q).sqrt().max(1e-6);
        let (mut best, mut at) = (0.0, i);
        for k in i + 1..j {
            let r = ring[k % n];
            let d = ((q.0 - p.0) * (p.1 - r.1) - (p.0 - r.0) * (q.1 - p.1)).abs() / len;
            if d > best { best = d; at = k; }
        }
        if best > tol { keep[at % n] = true; stack.push((i, at)); stack.push((at, j)); }
    }
    (0..n).filter(|&i| keep[i]).map(|i| ring[i]).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn areas(f: impl Fn(f32, f32) -> bool) -> Vec<(usize, f32)> {
        let m: Vec<u8> = (0..100 * 100).map(|k| if f((k % 100) as f32, (k / 100) as f32) { 255 } else { 0 }).collect();
        let (loops, pts) = trace(&m, 100, 100, 0.35);
        let mut o = 0;
        loops.iter().map(|&n| {
            let r = &pts[o..o + n];
            o += n;
            (n, (0..n).map(|i| r[i].0 * r[(i + 1) % n].1 - r[(i + 1) % n].0 * r[i].1).sum::<f32>() * 0.5)
        }).collect()
    }
    #[test]
    fn square_is_one_simple_loop() {
        let a = areas(|x, y| x >= 20.0 && x < 60.0 && y >= 30.0 && y < 70.0);
        assert_eq!(a.len(), 1);
        assert!(a[0].0 <= 8 && (a[0].1.abs() - 1600.0).abs() < 5.0, "{a:?}");
    }
    #[test]
    fn ring_has_hole_with_opposite_direction() {
        let a = areas(|x, y| { let r = (x - 50.0).hypot(y - 50.0); r < 40.0 && r > 20.0 });
        assert_eq!(a.len(), 2);
        assert!(a[0].1 * a[1].1 < 0.0 && a[0].1 < 0.0, "{a:?}");
        assert!((a[0].1.abs() - 5026.0).abs() < 90.0 && (a[1].1.abs() - 1256.0).abs() < 60.0, "{a:?}");
    }
    #[test]
    fn blur_rounds_corners_but_keeps_edges() {
        let mut m: Vec<u8> = (0..100 * 100).map(|k| if (20..80).contains(&(k % 100)) && (20..80).contains(&(k / 100)) { 255 } else { 0 }).collect();
        for _ in 0..3 { blur(&mut m, 100, 100, 3); }
        let (loops, pts) = trace(&m, 100, 100, 0.2);
        assert_eq!(loops.len(), 1);
        let left = pts.iter().map(|p| p.0).fold(1e3, f32::min);
        let corner = pts.iter().map(|p| p.0 + p.1).fold(1e3, f32::min);
        assert!((left - 19.5).abs() < 0.3, "곧은 변이 밀렸다: {left}");
        assert!(corner > 40.5, "모서리가 그대로다: {corner}");
    }
    #[test]
    fn diagonal_touch_and_border_stay_closed() {
        let a = areas(|x, y| (x < 50.0) == (y < 50.0));
        assert!(!a.is_empty() && a.iter().all(|q| q.0 >= 3), "{a:?}");
    }
}
