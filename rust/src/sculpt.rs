//! 조각 엔진: 부드럽게 이어 붙인 거리장(SDF)을 매끈한 메시로 굳힌다.
//! 산타와 순록의 몸, 색, 털 길이, 뼈대 가중치를 한 번에 만든다.

/// 조각 하나에 쓰는 실수 개수 (JS의 sculpt.js와 순서가 같다)
pub const STRIDE: usize = 24;
const MAX_PRIMS: usize = 160;

type V = [f32; 3];
fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn dot(a: V, b: V) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn len(a: V) -> f32 { dot(a, a).sqrt() }

#[derive(Clone, Copy)]
struct Prim { kind: u8, a: V, b: V, r1: f32, r2: f32, k: f32, cut: bool, color: V, mat: V, bone: usize, fold: f32, grain: u8, cs: [f32; 6], turned: bool }

impl Prim {
    fn read(f: &[f32]) -> Prim {
        let (x, y, z) = (f[19], f[20], f[21]);
        Prim {
            kind: f[0] as u8, a: [f[1], f[2], f[3]], b: [f[4], f[5], f[6]], r1: f[7], r2: f[8], k: f[9].max(1e-4), cut: f[10] > 0.5,
            color: [f[11], f[12], f[13]], mat: [f[14], f[15], f[16]], bone: f[17] as usize, fold: f[18], grain: f[22] as u8,
            cs: [x.cos(), x.sin(), y.cos(), y.sin(), z.cos(), z.sin()], turned: x != 0.0 || y != 0.0 || z != 0.0,
        }
    }
    /// 조각의 중심으로 옮기고 회전(X→Y→Z)을 되돌린다
    fn local(&self, p: V) -> V {
        let q = sub(p, self.a);
        if !self.turned { return q; }
        let c = &self.cs;
        let q = [c[4] * q[0] + c[5] * q[1], -c[5] * q[0] + c[4] * q[1], q[2]];
        let q = [c[2] * q[0] - c[3] * q[2], q[1], c[3] * q[0] + c[2] * q[2]];
        [q[0], c[0] * q[1] + c[1] * q[2], -c[1] * q[1] + c[0] * q[2]]
    }
    fn shape(&self, p: V) -> f32 {
        match self.kind {
            0 => { // 양 끝 굵기가 다른 둥근 기둥
                let (ba, pa) = (sub(self.b, self.a), sub(p, self.a));
                let l2 = dot(ba, ba).max(1e-8);
                let rr = self.r1 - self.r2;
                let a2 = (l2 - rr * rr).max(1e-8);
                let y = dot(pa, ba);
                let z = y - l2;
                let q = [pa[0] * l2 - ba[0] * y, pa[1] * l2 - ba[1] * y, pa[2] * l2 - ba[2] * y];
                let x2 = dot(q, q);
                let (y2, z2) = (y * y * l2, z * z * l2);
                let k = rr.signum() * rr * rr * x2;
                if z.signum() * a2 * z2 > k { return (x2 + z2).sqrt() / l2 - self.r2; }
                if y.signum() * a2 * y2 < k { return (x2 + y2).sqrt() / l2 - self.r1; }
                ((x2 * a2 / l2).sqrt() + y * rr) / l2 - self.r1
            }
            1 => { // 타원체
                let (q, r) = (self.local(p), self.b);
                let k0 = len([q[0] / r[0], q[1] / r[1], q[2] / r[2]]);
                let k1 = len([q[0] / (r[0] * r[0]), q[1] / (r[1] * r[1]), q[2] / (r[2] * r[2])]);
                if k1 < 1e-6 { -r[0].min(r[1]).min(r[2]) } else { k0 * (k0 - 1.0) / k1 }
            }
            2 | 3 => { // 타원 고리(털 단)와 납작한 띠(허리띠)
                let q = self.local(p);
                let (rx, rz) = (self.b[0], self.b[1]);
                let k0 = (q[0] / rx).hypot(q[2] / rz);
                let k1 = (q[0] / (rx * rx)).hypot(q[2] / (rz * rz));
                let e = if k1 < 1e-6 { -rx.min(rz) } else { k0 * (k0 - 1.0) / k1 };
                if self.kind == 2 { e.hypot(q[1]) - self.b[2] } else {
                    let (dx, dy) = (e.abs() - self.r1 + 0.02, q[1].abs() - self.b[2] + 0.02);
                    dx.max(0.0).hypot(dy.max(0.0)) + dx.max(dy).min(0.0) - 0.02
                }
            }
            _ => { // 모서리가 둥근 상자
                let q = self.local(p);
                let d = [q[0].abs() - self.b[0] + self.r1, q[1].abs() - self.b[1] + self.r1, q[2].abs() - self.b[2] + self.r1];
                len([d[0].max(0.0), d[1].max(0.0), d[2].max(0.0)]) + d[0].max(d[1]).max(d[2]).min(0.0) - self.r1
            }
        }
    }
    fn dist(&self, p: V) -> f32 {
        let d = self.shape(p);
        if self.fold == 0.0 || d.abs() > 0.25 { return d; }
        d + self.fold * match self.grain {
            1 => { // 수염과 머리카락: 아래로 흐르는 가닥
                let a = p[0].atan2(p[2] + 0.12) * 9.0;
                noise([a + 0.8 * noise([a * 0.3, p[1] * 3.0, 4.0]), p[1] * 2.6, 1.0]) + 0.5 * noise([a * 2.3, p[1] * 4.0, 7.0])
            }
            2 => { let n = noise([p[0] * 5.0, p[1] * 5.0, p[2] * 5.0]); n } // 근육의 잔 굴곡
            _ => { // 옷 주름: 휘어진 능선
                let w = noise([p[0] * 1.7, p[1] * 1.7, p[2] * 1.7]);
                let r = 1.0 - (noise([p[0] * 2.6 + w, p[1] * 4.6 + w * 1.6, p[2] * 2.6 - w]) * 1.6).abs();
                r * r * -1.0 + 0.35 * noise([p[0] * 7.0, p[1] * 7.0, p[2] * 7.0])
            }
        }
    }
}

fn hash(x: i32, y: i32, z: i32) -> f32 {
    let mut h = (x as u32).wrapping_mul(0x8da6_b343) ^ (y as u32).wrapping_mul(0xd816_3841) ^ (z as u32).wrapping_mul(0xcb1a_b31f);
    h = (h ^ (h >> 13)).wrapping_mul(0x5bd1_e995);
    (h ^ (h >> 15)) as f32 / u32::MAX as f32 * 2.0 - 1.0
}
fn noise(p: V) -> f32 {
    let i = [p[0].floor(), p[1].floor(), p[2].floor()];
    let s = |t: f32| t * t * (3.0 - 2.0 * t);
    let (u, v, w) = (s(p[0] - i[0]), s(p[1] - i[1]), s(p[2] - i[2]));
    let h = |a: i32, b: i32, c: i32| hash(i[0] as i32 + a, i[1] as i32 + b, i[2] as i32 + c);
    let m = |a: f32, b: f32, t: f32| a + (b - a) * t;
    m(m(m(h(0, 0, 0), h(1, 0, 0), u), m(h(0, 1, 0), h(1, 1, 0), u), v), m(m(h(0, 0, 1), h(1, 0, 1), u), m(h(0, 1, 1), h(1, 1, 1), u), v), w)
}

fn blend(d: f32, e: f32, k: f32) -> f32 {
    let h = (k - (d - e).abs()).max(0.0) / k;
    d.min(e) - h * h * k * 0.25
}
fn field<'a>(prims: impl Iterator<Item = &'a Prim>, p: V) -> f32 {
    let mut d = 1e3f32;
    for q in prims {
        let e = q.dist(p);
        d = if q.cut { -blend(-d, e, q.k) } else { blend(d, e, q.k) };
    }
    d
}

pub struct Mesh { pub pos: Vec<f32>, pub nor: Vec<f32>, pub col: Vec<f32>, pub mat: Vec<f32>, pub bone: Vec<f32>, pub wei: Vec<f32>, pub idx: Vec<u32> }

/// lo..hi 상자 안의 표면을 cell 간격으로 뜬다 (서피스 넷)
fn build(prims: &[Prim], lo: V, hi: V, cell: f32) -> Mesh {
    const B: usize = 8;
    let n: Vec<usize> = (0..3).map(|a| ((hi[a] - lo[a]) / cell).ceil() as usize + 2).collect();
    let (nx, ny, nz) = (n[0], n[1], n[2]);
    let at = |i: usize, j: usize, k: usize| (k * ny + j) * nx + i;
    let pt = |i: usize, j: usize, k: usize| [lo[0] + i as f32 * cell, lo[1] + j as f32 * cell, lo[2] + k as f32 * cell];
    let mut grid = vec![1.0f32; nx * ny * nz];
    let half = B as f32 * cell * 0.5;
    let reach = half * 1.7321 + cell;
    let mut near: Vec<Prim> = Vec::new();
    for bk in (0..nz).step_by(B) { for bj in (0..ny).step_by(B) { for bi in (0..nx).step_by(B) {
        let c0 = pt(bi, bj, bk);
        let c = [c0[0] + half, c0[1] + half, c0[2] + half];
        let d = field(prims.iter(), c);
        let (ei, ej, ek) = ((bi + B).min(nx), (bj + B).min(ny), (bk + B).min(nz));
        if d.abs() > reach * 1.6 + 0.12 { // 표면에서 먼 덩어리는 부호만 채운다
            for k in bk..ek { for j in bj..ej { for i in bi..ei { grid[at(i, j, k)] = d; } } }
            continue;
        }
        near.clear();
        near.extend(prims.iter().filter(|q| q.shape(c) - q.k - q.fold.abs() * 2.0 < d.max(0.0) + reach * 2.6));
        for k in bk..ek { for j in bj..ej { for i in bi..ei { grid[at(i, j, k)] = field(near.iter(), pt(i, j, k)); } } }
    } } }

    let mut out = Mesh { pos: vec![], nor: vec![], col: vec![], mat: vec![], bone: vec![], wei: vec![], idx: vec![] };
    let mut id = vec![u32::MAX; nx * ny * nz];
    for k in 0..nz - 1 { for j in 0..ny - 1 { for i in 0..nx - 1 {
        let v = |q: usize| grid[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))];
        let (mut s, mut cnt) = ([0.0f32; 3], 0.0);
        for q in 0..8 { for a in 0..3 {
            if q >> a & 1 == 1 { continue; }
            let (d0, d1) = (v(q), v(q | 1 << a));
            if (d0 < 0.0) == (d1 < 0.0) { continue; }
            for b in 0..3 { s[b] += (q >> b & 1) as f32; }
            s[a] += d0 / (d0 - d1);
            cnt += 1.0;
        } }
        if cnt == 0.0 { continue; }
        let o = pt(i, j, k);
        let p = [o[0] + s[0] / cnt * cell, o[1] + s[1] / cnt * cell, o[2] + s[2] / cnt * cell];
        id[at(i, j, k)] = (out.pos.len() / 3) as u32;
        let near: Vec<&Prim> = prims.iter().filter(|q| q.shape(p) < 0.55 + q.k).collect();
        vertex(&near, p, cell, &mut out);
    } } }
    for k in 1..nz - 1 { for j in 1..ny - 1 { for i in 1..nx - 1 {
        let inside = grid[at(i, j, k)] < 0.0;
        let mut quad = |other: usize, c: [usize; 4]| {
            if inside == (grid[other] < 0.0) { return; }
            let q: Vec<u32> = c.iter().map(|&x| id[x]).collect();
            if q.contains(&u32::MAX) { return; }
            if inside { out.idx.extend([q[0], q[1], q[2], q[0], q[2], q[3]]); } else { out.idx.extend([q[0], q[2], q[1], q[0], q[3], q[2]]); }
        };
        quad(at(i + 1, j, k), [at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k)]);
        quad(at(i, j + 1, k), [at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1)]);
        quad(at(i, j, k + 1), [at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k)]);
    } } }
    out
}

/// 꼭짓점을 표면에 붙이고 법선, 색, 재질, 뼈 가중치를 매긴다
fn vertex(prims: &[&Prim], mut p: V, cell: f32, out: &mut Mesh) {
    let f = |q: V| field(prims.iter().copied(), q);
    let grad = |q: V, h: f32| [f([q[0] + h, q[1], q[2]]) - f([q[0] - h, q[1], q[2]]), f([q[0], q[1] + h, q[2]]) - f([q[0], q[1] - h, q[2]]), f([q[0], q[1], q[2] + h]) - f([q[0], q[1], q[2] - h])];
    let mut g = grad(p, cell * 0.5);
    let l = len(g).max(1e-6);
    let d = f(p).clamp(-cell, cell) * 0.8;
    for a in 0..3 { p[a] -= g[a] / l * d; }
    g = grad(p, cell * 0.5);
    let l = len(g).max(1e-6);
    let ds: Vec<f32> = prims.iter().map(|q| if q.cut { 1e3 } else { q.dist(p) }).collect();
    let dm = ds.iter().cloned().fold(1e3, f32::min);
    let (mut c, mut m, mut sum, mut bones) = ([0.0f32; 3], [0.0f32; 3], 0.0, [0.0f32; 32]);
    for (q, &d) in prims.iter().zip(&ds) {
        let w = (-(d - dm) / 0.014).exp();
        if w > 1e-4 { for a in 0..3 { c[a] += q.color[a] * w; m[a] += q.mat[a] * w; } sum += w; }
        bones[q.bone.min(31)] += (-(d - dm) / 0.07).exp();
    }
    let sum = sum.max(1e-6);
    let mut order: Vec<usize> = (0..32).filter(|&i| bones[i] > 1e-3).collect();
    order.sort_by(|&a, &b| bones[b].total_cmp(&bones[a]));
    order.truncate(4);
    let bs: f32 = order.iter().map(|&i| bones[i]).sum::<f32>().max(1e-6);
    for a in 0..3 {
        out.pos.push(p[a]);
        out.nor.push(g[a] / l);
        out.col.push(c[a] / sum);
        out.mat.push(m[a] / sum);
    }
    for a in 0..4 {
        out.bone.push(order.get(a).map_or(0.0, |&i| i as f32));
        out.wei.push(order.get(a).map_or(0.0, |&i| bones[i] / bs));
    }
}

static mut PRIMS: [f32; MAX_PRIMS * STRIDE] = [0.0; MAX_PRIMS * STRIDE];
static mut MESH: Mesh = Mesh { pos: vec![], nor: vec![], col: vec![], mat: vec![], bone: vec![], wei: vec![], idx: vec![] };

#[no_mangle]
pub extern "C" fn prims_ptr() -> *const f32 { unsafe { PRIMS.as_ptr() } }
/// 조각들을 메시로 굳히고 꼭짓점 수를 돌려준다
#[no_mangle]
pub extern "C" fn sculpt(count: usize, x0: f32, y0: f32, z0: f32, x1: f32, y1: f32, z1: f32, cell: f32) -> usize {
    let raw = unsafe { &PRIMS[..count.min(MAX_PRIMS) * STRIDE] };
    let prims: Vec<Prim> = raw.chunks(STRIDE).map(Prim::read).collect();
    let m = build(&prims, [x0, y0, z0], [x1, y1, z1], cell);
    let n = m.pos.len() / 3;
    unsafe { MESH = m; }
    n
}
#[no_mangle]
pub extern "C" fn mesh_index_count() -> usize { unsafe { MESH.idx.len() } }
/// 0 위치, 1 법선, 2 색, 3 재질(거칠기·털 길이·윤기), 4 뼈, 5 가중치, 6 삼각형
#[no_mangle]
pub extern "C" fn mesh_ptr(what: usize) -> *const f32 {
    unsafe { match what { 0 => MESH.pos.as_ptr(), 1 => MESH.nor.as_ptr(), 2 => MESH.col.as_ptr(), 3 => MESH.mat.as_ptr(), 4 => MESH.bone.as_ptr(), 5 => MESH.wei.as_ptr(), _ => MESH.idx.as_ptr() as *const f32 } }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn prim(kind: f32, a: V, b: V, r: f32, bone: f32) -> Prim {
        let mut f = [0.0; STRIDE];
        f[0] = kind; f[1..4].copy_from_slice(&a); f[4..7].copy_from_slice(&b); f[7] = r; f[8] = r; f[9] = 0.1; f[17] = bone;
        Prim::read(&f)
    }
    #[test]
    fn sphere_is_closed_and_faces_outward() {
        let m = build(&[prim(1.0, [0.0; 3], [0.5; 3], 0.0, 0.0)], [-0.7; 3], [0.7; 3], 0.05);
        let p = |i: u32| [m.pos[i as usize * 3], m.pos[i as usize * 3 + 1], m.pos[i as usize * 3 + 2]];
        let mut vol = 0.0;
        let mut edges = std::collections::HashMap::new();
        for t in m.idx.chunks(3) {
            let (a, b, c) = (p(t[0]), p(t[1]), p(t[2]));
            vol += dot(a, [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]]) / 6.0;
            for e in 0..3 { *edges.entry((t[e], t[(e + 1) % 3])).or_insert(0) += 1; }
        }
        assert!((vol - 0.5236).abs() < 0.01, "부피 {vol}");
        assert!(edges.iter().all(|(&(a, b), &n)| n == 1 && edges.get(&(b, a)) == Some(&1)), "구멍이 있다");
        for i in 0..m.pos.len() / 3 { assert!(dot(p(i as u32), [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]]) > 0.45); }
    }
    #[test]
    fn round_cone_distance_matches_ends() {
        let q = prim(0.0, [0.0; 3], [0.0, 1.0, 0.0], 0.2, 0.0);
        assert!((q.shape([0.5, 0.5, 0.0]) - 0.3).abs() < 1e-3 && (q.shape([0.0, 1.5, 0.0]) - 0.3).abs() < 1e-3 && (q.shape([0.0, -0.6, 0.0]) - 0.4).abs() < 1e-3);
    }
    #[test]
    fn weights_sum_to_one_and_follow_bones() {
        let m = build(&[prim(0.0, [0.0; 3], [0.0, 1.0, 0.0], 0.2, 0.0), prim(0.0, [0.0, 1.0, 0.0], [0.0, 2.0, 0.0], 0.2, 1.0)], [-0.4, -0.4, -0.4], [0.4, 2.4, 0.4], 0.06);
        for i in 0..m.pos.len() / 3 {
            assert!((m.wei[i * 4..i * 4 + 4].iter().sum::<f32>() - 1.0).abs() < 1e-3);
            let y = m.pos[i * 3 + 1];
            if y < 0.4 { assert_eq!(m.bone[i * 4], 0.0); }
            if y > 1.6 { assert_eq!(m.bone[i * 4], 1.0); }
        }
    }
}
